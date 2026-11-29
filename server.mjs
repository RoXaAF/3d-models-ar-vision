import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual, createHash, scryptSync } from 'node:crypto';
import { designs, finishes, initialLine, normalizedLine } from './public/model.mjs';
import { openingDesigns } from './public/openings.mjs';
import { estimate, publicEstimate, outstanding, policy, sample, spacingFor } from './pricing.mjs';
import { glb, usdz } from './public/ar.mjs';
import { qrSvg } from './qr.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const demo = process.env.DEMO_MODE !== '0';
const preview = process.env.PREVIEW_ONLY === '1';
if (preview && !demo) throw Error('PREVIEW_ONLY requires demo mode.');
const origin = process.env.PUBLIC_ORIGIN;
const password = process.env.ADMIN_PASSWORD || (demo ? 'atelier-demo' : '');
if (!demo && (!origin?.startsWith('https://') || password.length < 16)) throw Error('Set PUBLIC_ORIGIN (HTTPS) and ADMIN_PASSWORD (at least 16 characters).');
const trade = preview ? [] : JSON.parse(process.env.TRADE_ACCOUNTS_JSON || (demo ? '[{"user":"studio","password":"studio-demo","organization":"Studio Atlas"},{"user":"chantier","password":"chantier-demo","organization":"Chantier Rif"}]' : '[]'));
const dir = resolve(process.env.DATA_DIR || join(root,'data'));
await mkdir(dir,{recursive:true});
const db = new DatabaseSync(join(dir,preview ? 'demo-preview.sqlite' : demo ? 'demo.sqlite' : 'workshop.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
db.exec(await readFile(join(root,'migrations/001.sql'),'utf8'));
const now = () => new Date().toISOString();
const key = () => randomBytes(24).toString('hex');
const parse = JSON.parse, json = JSON.stringify;
const row = (sql,...args) => db.prepare(sql).get(...args);
const all = (sql,...args) => db.prepare(sql).all(...args);
const run = (sql,...args) => db.prepare(sql).run(...args);
const atomic = fn => {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
};
const derive = (password,salt) => scryptSync(password,salt,32).toString('hex');
atomic(()=>{
  run('UPDATE memberships SET active=0');
  for(const member of trade){
    const {user,password,organization}=member;
    if(typeof user!=='string' || !user.trim() || user==='atelier' || typeof organization!=='string' || !organization.trim() ||
      typeof password!=='string' || password.length>256 || (!demo && password.length<16)) throw Error('Invalid trade account configuration.');
    run('INSERT OR IGNORE INTO organizations VALUES(?)',organization);
    const salt=randomBytes(16).toString('hex');
    const old=row('SELECT organization,salt,digest FROM memberships WHERE username=?',user);
    const unchanged=old && old.organization===organization && derive(password,old.salt)===old.digest;
    if(unchanged) run('UPDATE memberships SET active=1 WHERE username=?',user);
    else{
      run('DELETE FROM sessions WHERE key IN (SELECT session FROM trade_session_owners WHERE username=?)',user);
      run('INSERT INTO memberships VALUES(?,?,?,?,1) ON CONFLICT(username) DO UPDATE SET organization=excluded.organization,salt=excluded.salt,digest=excluded.digest,active=1',
        user,organization,salt,derive(password,salt));
    }
  }
  run('DELETE FROM sessions WHERE expires<=? OR key IN (SELECT session FROM trade_session_owners JOIN memberships USING(username) WHERE active=0)',Date.now());
});
if (demo && !row('SELECT id FROM books LIMIT 1')) run('INSERT INTO books(created,active,rates) VALUES(?,1,?)',now(),json(sample));
if (demo) {
  const examples={horizon:'frame',courbe:'bow',saillie:'surface',laser:'laser',...Object.fromEntries(Object.keys(openingDesigns).map(id=>[id,id]))};
  for (const [slug,design] of Object.entries(examples))
    run('INSERT OR IGNORE INTO installations VALUES(?,?)',slug,json({ title: designs[design].name[0], line: initialLine(design), demo: true, spacing: 115 }));
}
const book = () => {
  const value = row('SELECT * FROM books WHERE active=1');
  return value && { ...value, rates:parse(value.rates) };
};
const config = () => parse(row('SELECT value FROM settings WHERE key=?','policy')?.value || json(demo ? policy : {zones:[],fee:0,credit:false,hours:[]}));
const products = () => parse(row('SELECT value FROM settings WHERE key=?','products')?.value || '{}');
const priceProject = (lines,active=book(),source='') => estimate(lines,active,demo,products(),getInstallation(source));
const decoded = value => value && ({ ...value, payload:parse(value.payload) });
const project = id => decoded(row('SELECT * FROM projects WHERE id=?',id));
const revision = (id,number) => parse(row('SELECT snapshot FROM revisions WHERE project=? AND number=?',id,number)?.snapshot || 'null');
const installments = () => all('SELECT * FROM installations').map(({slug,payload})=>({slug,...parse(payload)}));
const getInstallation = slug => slug ? installments().find(item=>item.slug===slug && !item.archived) : null;
const short = (value,n=120) => String(value ?? '').trim().slice(0,n);
const check = (condition,message,status=400) => { if (!condition) throw Object.assign(Error(message),{status}); };
const money = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000000;
const cookie = req => /(?:^|;\s*)inox=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || '';
const session = req => row('SELECT role,organization FROM sessions WHERE key=? AND expires>?',cookie(req),Date.now());
const constant = (left,right) => timingSafeEqual(createHash('sha256').update(left).digest(),createHash('sha256').update(right).digest());
const sameOrigin = req => !req.headers.origin || req.headers.origin === (origin || 'http://'+req.headers.host)
  || (preview && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(req.headers.origin) && req.headers.origin === 'https://'+req.headers.host);
async function body(req) {
  const chunks = []; let length = 0;
  for await (const chunk of req) { length += chunk.length; check(length <= 17500000,'upload',413); chunks.push(chunk); }
  try { return parse(Buffer.concat(chunks).toString()); } catch { throw Object.assign(Error('configuration'),{status:400}); }
}
function photo(value) {
  if (!value) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/=]+)$/.exec(value);
  check(match,'upload');
  const bytes = Buffer.from(match[2],'base64');
  const headers = { 'image/jpeg':'ffd8ff','image/png':'89504e470d0a1a0a','image/webp':'52494646' };
  check(bytes.length <= 4200000 && bytes.toString('hex',0,8).startsWith(headers[match[1]]) &&
    (match[1] !== 'image/webp' || bytes.toString('ascii',8,12) === 'WEBP'),'upload');
  return [key(),match[1],bytes];
}
function receipt(p) { return { ref:p.ref, read:p.readkey, edit:p.editkey }; }
function submit(data, account) {
  const organization = account?.role === 'trade' ? account.organization : null;
  const nonce = short(data.nonce);
  check(/^[\w-]{16,100}$/.test(nonce),'configuration');
  const identity = (organization || 'anonymous')+':'+nonce;
  return atomic(() => {
    const existing = row('SELECT * FROM projects WHERE nonce=?',identity);
    if (existing) return receipt(existing);
    const source = getInstallation(data.source)?.slug || '';
    const result = priceProject(data.lines,book(),source);
    const name = short(data.name), phone = short(data.phone,50), area = short(data.area);
    const method = ['phone','whatsapp','email'].includes(data.method) ? data.method : 'whatsapp';
    check(organization || (name && area && (method === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(phone) : /^[+\d٠-٩۰-۹ ().-]{6,30}$/.test(phone))),'contact');
    const id=key(), ref='YX-'+randomBytes(5).toString('hex').toUpperCase();
    const settings=config(), visit=data.visit === true;
    check(!visit || settings.zones.includes(data.zone),'zone');
    const selectedPhotos = Array.isArray(data.images) ? data.images : data.image ? [data.image] : [];
    check(selectedPhotos.length<=3,'upload');
    const images = data.consent === true ? selectedPhotos.map(photo).filter(Boolean) : [];
    const created = now();
    const payload = { title: short(data.title) || area || 'Projet', name, phone, area, method, source, status:'new', lang:data.lang === 'ar' ? 'ar':'fr',
      photo:images[0]?.[0] || null, photos:images.map(image=>image[0]), specs:Array.isArray(data.specs) ? data.specs.slice(0,2).map(normalizedLine) : [],
      visit:visit ? { status:'requested', zone:data.zone, fee:settings.fee, eligible:settings.credit, paid:0 } : null };
    const p = { ref, readkey:key(), editkey:key() };
    run('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?)',id,ref,p.readkey,p.editkey,identity,organization,created,1,json(payload));
    run('INSERT INTO revisions VALUES(?,?,?)',id,1,json({ ...result, created, lang:payload.lang, kind:'estimate',
      validUntil:new Date(Date.now()+14*86400000).toISOString().slice(0,10) }));
    for(const image of images) run('INSERT INTO media VALUES(?,?,?,?)',image[0],id,image[1],image[2]);
    return receipt(p);
  });
}
const visitTransitions = { requested:['requested','confirmed','cancelled'], confirmed:['confirmed','completed','cancelled'], completed:['completed'], cancelled:['requested','cancelled'] };
function action(id,data) {
  return atomic(() => {
    const p = project(id); check(p,'missing',404);
    const state = p.payload;
    if (data.action === 'accept' && state.accepted === data.number) return { rev:p.rev };
    check(data.rev === p.rev,'stale',409);
    if (data.action === 'visit') {
      const visit = state.visit;
      const { status } = data;
      check(visit && visitTransitions[visit.status]?.includes(status),'visit');
      let slot = short(data.slot,30) || visit.slot || '';
      if (status === 'confirmed') {
        const timestamp=new Date(slot+'Z');
        check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(slot) && config().hours.includes(slot.slice(11)) &&
          Number.isFinite(timestamp.getTime()) && timestamp.toISOString().slice(0,16)===slot && slot.slice(0,10) >= now().slice(0,10),'visit');
        check(!row('SELECT project FROM slots WHERE slot=? AND project<>?',slot,id),'slot',409);
        run('DELETE FROM slots WHERE project=?',id);
        run('INSERT INTO slots VALUES(?,?)',slot,id);
      }
      if (status === 'cancelled') { run('DELETE FROM slots WHERE project=?',id); slot=''; }
      const paid = data.paid ?? visit.paid;
      check(money(paid) && paid<=visit.fee && (!state.accepted || paid===visit.paid),'visit');
      state.visit = { ...visit, status, slot, paid };
    } else if (data.action === 'issue') {
      check(!state.accepted && data.measured === true,'measurement');
      const active = book();
      let result = priceProject(data.lines,active,state.source);
      if (result.review) {
        check(data.manual === true && money(data.cost) && data.cost > 0 && money(data.sell),'rates');
        result = { ...result, cost:data.cost };
      }
      const subtotal = data.sell ?? result.subtotal;
      check(money(subtotal) && subtotal > 0,'rates');
      const margin = Math.floor((subtotal-result.cost)*10000/subtotal);
      check(margin >= (active?.rates.floor ?? sample.floor) || data.approveMargin === true,'margin');
      const tax = Math.round(subtotal*(active?.rates.tax || 0)/10000);
      const number = (row('SELECT MAX(number) AS n FROM revisions WHERE project=?',id).n || 0)+1;
      run('INSERT INTO revisions VALUES(?,?,?)',id,number,json({ ...result, subtotal,tax,total:subtotal+tax,margin, created:now(),
        validUntil:new Date(Date.now()+30*86400000).toISOString().slice(0,10), kind:'firm', lang:state.lang,
        adjustment:subtotal-result.subtotal, measured:true, ...(result.review ? { review:0, manual:true } : {}) }));
      state.status='issued'; state.issued=number;
    } else if (data.action === 'accept') {
      check(state.status === 'issued' && data.number === state.issued,'stale',409);
      const quote = revision(id,data.number);
      check(quote.validUntil >= now().slice(0,10),'expired',409);
      state.accepted=data.number; state.status='accepted';
      const balance=outstanding(quote.total,state.visit?.paid || 0,state.visit?.eligible && state.visit.status === 'completed');
      state.credit=quote.total-balance; state.balance=balance; state.acceptedAt=now();
    } else if (data.action === 'complete') {
      check(['accepted','completed'].includes(state.status) && money(data.actualCost),'cost');
      state.actualCost=data.actualCost; state.status='completed'; state.completedAt ||= now();
    } else if (data.action === 'revoke-photo') {
      run('DELETE FROM media WHERE project=?',id); state.photo=null;state.photos=[];
    } else if (data.action === 'revoke-share') {
      run('UPDATE projects SET readkey=NULL,editkey=NULL WHERE id=?',id);
    } else { check(false,'configuration'); }
    run('UPDATE projects SET rev=?,payload=? WHERE id=?',p.rev+1,json(state),id);
    return {rev:p.rev+1};
  });
}
function saveRates(value) {
  const rates={};
  for (const name of Object.keys(sample)) {
    const field=value?.[name];
    check(money(field) && (name !== 'spacing' || (field>=80 && field<=250))
      && (!['margin','floor','tax','waste'].includes(name) || field<10000),'rates');
    rates[name]=field;
  }
  return rates;
}
const contentTypes = {'.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'};
const models=new Map();
const loginAttempts=new Map();
const safeHTML = str => String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const publicSnapshot = snapshot => {
  const {margin,...value}=publicEstimate(snapshot);
  value.lines=value.lines.map(({line,...item})=>{
    const {notes,...shared}=line;
    return {...item,line:shared};
  });
  return value;
};
const accountOnly = (account,role) => check(account?.role === role,'login',401);
const server=http.createServer(async (req,res) => {
  const send=(payload,status=200,type='application/json; charset=utf-8',extra={})=>{
    res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store',...extra});
    res.end(type.startsWith('application/json') ? json(payload) : payload);
  };
  try {
    const url=new URL(req.url,'http://localhost'), path=url.pathname;
    const get=req.method==='GET', post=req.method==='POST';
    if (preview && /^(?:\/api\/|\/atelier$|\/pro$|\/q\/|\/installation-photo\/)/.test(path))
      check((get && path==='/api/catalogue') || (post && path==='/api/estimate'),'missing',404);
    if (post) check(sameOrigin(req),'origin',403);
    const account=session(req);
    if (path==='/api/catalogue' && get) return send({ demo, preview, products:products(), spacing:book()?.rates.spacing || 115, book:book()?.id || null,
      installations:installments().map(({photo,...item})=>({...item,photo:photo ? '/installation-photo/'+item.slug : null})),
      policy:preview ? {zones:[],fee:0,credit:false,hours:[]} : config(),
      whatsapp:!preview && /^\d{8,15}$/.test(process.env.WHATSAPP_NUMBER || '') ? process.env.WHATSAPP_NUMBER : '' });
    if (path==='/api/estimate' && post) {
      const input=await body(req);return send(publicEstimate(priceProject(input.lines,book(),input.source)));
    }
    if (path==='/api/submit' && post) return send(submit(await body(req),account));
    if (path==='/api/login' && post) {
      const input=await body(req), ip=req.socket.remoteAddress;
      const attempt=loginAttempts.get(ip) || {count:0,until:0};
      check(attempt.until<Date.now() || attempt.count<12,'login',429);
      const pass=short(input.password,256), user=short(input.user);
      const member=row('SELECT * FROM memberships WHERE username=? AND active=1',user);
      const authorized=member && constant(member.digest,derive(pass,member.salt));
      const role=user==='atelier' && constant(password,pass) ? 'admin' : authorized ? 'trade' : null;
      if (!role) loginAttempts.set(ip,{count:attempt.until>Date.now()?attempt.count+1:1,until:Date.now()+600000});
      check(role,'login',401);
      loginAttempts.delete(ip);
      const token=key(), organization=role==='trade' ? member.organization : null;
      atomic(()=>{
        run('INSERT INTO sessions VALUES(?,?,?,?)',token,role,organization,Date.now()+43200000);
        if(role==='trade')run('INSERT INTO trade_session_owners VALUES(?,?)',token,user);
      });
      return send({role,organization},200,undefined,{'Set-Cookie':'inox='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200'+(demo?'':'; Secure')});
    }
    if (path==='/api/logout' && post) {
      run('DELETE FROM sessions WHERE key=?',cookie(req));
      return send({},200,undefined,{'Set-Cookie':'inox=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'});
    }
    if (path==='/api/session' && get) return send(account || {});
    if (path==='/api/specs' && (get || post)) {
      accountOnly(account,'trade');
      if(get) return send(all('SELECT id,title,lines FROM specifications WHERE organization=? ORDER BY title',account.organization)
        .map(item=>({...item,lines:parse(item.lines)})));
      const value=await body(req), title=short(value.title), id=key();
      check(title && Array.isArray(value.lines) && value.lines.length>0 && value.lines.length<=50,'configuration');
      run('INSERT INTO specifications VALUES(?,?,?,?)',id,account.organization,title,json(value.lines.map(normalizedLine)));return send({id});
    }
    const share=/^\/api\/share\/([a-f0-9]{48})$/.exec(path);
    if (share && get) {
      const p=decoded(row('SELECT * FROM projects WHERE readkey=?',share[1])); check(p,'missing',404);
      const n=Number(url.searchParams.get('revision') || 1), snapshot=revision(p.id,n); check(snapshot,'missing',404);
      const accepted=p.payload.accepted===n;
      return send({ ref:p.ref, number:n, snapshot:publicSnapshot(snapshot), status:p.payload.status, issued:p.payload.issued,
        ...(accepted ? {credit:p.payload.credit,balance:p.payload.balance} : {}) });
    }
    const edit=/^\/api\/capability\/([a-f0-9]{48})$/.exec(path);
    if (edit && post) {
      const p=decoded(row('SELECT * FROM projects WHERE editkey=?',edit[1])); check(p,'missing',404);
      const data=await body(req);
      check(['revoke-photo','revoke-share','accept'].includes(data.action),'configuration');
      return send(action(p.id,{...data,rev:p.rev}));
    }
    if (path==='/api/projects' && get) {
      check(account,'login',401);
      const rows=account.role==='admin' ? all('SELECT * FROM projects ORDER BY created DESC') : all('SELECT * FROM projects WHERE organization=? ORDER BY created DESC',account.organization);
      return send(rows.map(p=>{
        const view=decoded(p);
        const snapshots=all('SELECT snapshot FROM revisions WHERE project=? ORDER BY number',p.id).map(r=>parse(r.snapshot));
        delete view.nonce; delete view.editkey;
        return {...view,snapshots:account.role==='admin' ? snapshots : snapshots.map(({margin,...snapshot})=>publicEstimate(snapshot))};
      }));
    }
    const staff=/^\/api\/projects\/([a-f0-9]{48})$/.exec(path);
    if (staff && post) { accountOnly(account,'admin'); return send(action(staff[1],await body(req))); }
    const tradeEdit=/^\/api\/trade-project\/([a-f0-9]{48})$/.exec(path);
    if (tradeEdit && post) {
      accountOnly(account,'trade');
      const data=await body(req);
      return send(atomic(()=>{
        const p=project(tradeEdit[1]);
        check(p?.organization===account.organization,'missing',404);
        check(data.rev===p.rev && p.payload.status==='new','stale',409);
        const calculated=priceProject(data.lines), number=(row('SELECT MAX(number) AS n FROM revisions WHERE project=?',p.id).n || 0)+1;
        run('INSERT INTO revisions VALUES(?,?,?)',p.id,number,json({...calculated,created:now(),lang:data.lang==='ar'?'ar':'fr',kind:'trade'}));
        run('UPDATE projects SET rev=? WHERE id=?',p.rev+1,p.id);
        return {number};
      }));
    }
    const media=/^\/api\/media\/([a-f0-9]{48})$/.exec(path);
    if (media && get) {
      accountOnly(account,'admin');
      const item=row('SELECT * FROM media WHERE key=?',media[1]); check(item,'missing',404);
      return send(item.bytes,200,item.mime);
    }
    if (path==='/api/books' && (get || post)) {
      accountOnly(account,'admin');
      if (get) return send(all('SELECT * FROM books ORDER BY id DESC').map(r=>({...r,rates:parse(r.rates)})));
      const value=await body(req);
      if (value.preview) return send(priceProject(value.lines,{id:null,rates:saveRates(value.rates)}));
      if (value.publish) return send(atomic(()=>{
        check((book()?.id || null)===(value.base || null),'stale',409);
        const draft=row('SELECT * FROM books WHERE id=? AND active=0',value.publish); check(draft,'rates');
        run('UPDATE books SET active=-1 WHERE active=1');
        run('UPDATE books SET active=1 WHERE id=?',draft.id); return {id:draft.id};
      }));
      return send({id:Number(run('INSERT INTO books(created,active,rates) VALUES(?,0,?)',now(),json(saveRates(value.rates))).lastInsertRowid)});
    }
    if (path==='/api/policy' && post) {
      accountOnly(account,'admin');
      const value=await body(req);
      check(Array.isArray(value.zones) && Array.isArray(value.hours) && value.hours.every(hour=>/^([01]\d|2[0-3]):[0-5]\d$/.test(hour)) && money(value.fee),'visit');
      const result={zones:[...new Set(value.zones.map(area=>short(area)).filter(Boolean))],hours:[...new Set(value.hours)],fee:value.fee,credit:value.credit===true};
      run('INSERT OR REPLACE INTO settings VALUES(?,?)','policy',json(result)); return send(result);
    }
    if (path==='/api/products' && post) {
      accountOnly(account,'admin');
      const input=await body(req), {design,minW,maxW,minH,maxH}=input;
      check(Object.hasOwn(designs,design) && designs[design].dimensions && [minW,maxW,minH,maxH].every(Number.isInteger) &&
        minW>=500 && maxW<=3200 && minH>=450 && maxH<=2600 && minW<=maxW && minH<=maxH,'configuration');
      const options=input.finishes, glass=input.glass;
      check(Array.isArray(options) && options.every(f=>Object.hasOwn(finishes,f)) && Array.isArray(glass) && glass.every(g=>['clear','frosted'].includes(g))
        && (!input.enabled || options.length && (design!=='glass'||glass.length)),'configuration');
      const result={...products(),[design]:{enabled:input.enabled===true,minW,maxW,minH,maxH,finishes:[...new Set(options)],glass:[...new Set(glass)]}};
      run('INSERT OR REPLACE INTO settings VALUES(?,?)','products',json(result));return send(result);
    }
    if (path==='/api/installations' && post) {
      accountOnly(account,'admin');
      const value=await body(req), slug=short(value.slug), title=short(value.title);
      check(/^[a-z0-9][a-z0-9-]{1,59}$/.test(slug),'configuration');
      return send(atomic(()=>{
        const previous=installments().find(item=>item.slug===slug);
        if (value.archived === true) {
          check(previous,'missing',404);
          run('UPDATE installations SET payload=? WHERE slug=?',json({...previous,archived:true}),slug);
        } else {
          check(!previous && title && value.consent===true && value.image,'upload');
          const image=photo(value.image), line=normalizedLine(value.line);
          run('INSERT INTO media VALUES(?,NULL,?,?)',...image);
          run('INSERT INTO installations VALUES(?,?)',slug,json({title,line,photo:image[0],spacing:book()?.rates.spacing || 115,demo}));
        }
        return {};
      }));
    }
    const installationPhoto=/^\/installation-photo\/([a-z0-9-]+)$/.exec(path);
    if (installationPhoto && get) {
      const listing=installments().find(item=>item.slug===installationPhoto[1] && !item.archived);
      const item=listing?.photo && row('SELECT * FROM media WHERE key=?',listing.photo);
      check(item,'missing',404); return send(item.bytes,200,item.mime);
    }
    if (path==='/qr' && get) return send(qrSvg(url.searchParams.get('url') || ''),200,'image/svg+xml');
    if (['/asset.glb','/asset.usdz'].includes(path) && get) {
      let options;
      try { options=parse(url.searchParams.get('config') || 'null'); } catch { check(false,'configuration'); }
      const line=normalizedLine(options);
      check(designs[line.design].dimensions,'configuration');
      const spacing=spacingFor(line,book()?.rates.spacing || 115,getInstallation(url.searchParams.get('source')));
      const hash=createHash('sha256').update(json([line.design,line.w,line.h,line.finish,line.glass,line.ornament,line.side,line.landing,spacing])).digest('hex');
      const cacheKey=path+hash, apple=path.endsWith('.usdz');
      if (!models.has(cacheKey)) { if (models.size>=16) models.delete(models.keys().next().value); models.set(cacheKey,(apple?usdz:glb)(line,spacing)); }
      return send(models.get(cacheKey),200,apple?'model/vnd.usdz+zip':'model/gltf-binary',{'Cache-Control':'private, max-age=300','ETag':'"'+hash+'"'});
    }
    const file=path==='/' || /^\/(atelier|pro|q\/[a-f0-9]+|i\/[a-z0-9-]+)$/.test(path) ? 'index.html' : path.slice(1);
    check(get && /^(index\.html|[\w-]+\.(mjs|css|svg)|texture-(brushed|mirror|laser)\.webp)$/.test(file),'missing',404);
    let asset;
    try { asset=await readFile(join(root,'public',file)); } catch { check(false,'missing',404); }
    if (file==='index.html' && path.startsWith('/i/')) {
      const listing=installments().find(item=>item.slug===path.split('/').pop() && !item.archived);
      if (listing) {
        const title=safeHTML('Yassine Inox · '+listing.title);
        const picture=listing.photo ? '<meta property="og:image" content="'+safeHTML((origin || 'http://'+req.headers.host)+'/installation-photo/'+listing.slug)+'">' : '';
        asset=asset.toString().replace('</head>','<meta property="og:title" content="'+title+'"><meta property="og:description" content="Configurez ce modèle et estimez votre projet.">'+picture+'</head>');
      }
    }
    return send(asset,200,contentTypes[extname(file)] || 'application/octet-stream',{'X-Frame-Options':'DENY'});
  } catch (error) {
    if (!error.status && !['configuration','upload'].includes(error.message)) console.error(error);
    if (!res.headersSent) send({error:error.status || ['configuration','upload'].includes(error.message) ? error.message : 'server'},error.status || (['configuration','upload'].includes(error.message)?400:500));
  }
});
server.listen(Number(process.env.PORT || 3210),process.env.BIND_HOST || '127.0.0.1',()=>console.log('Yassine Inox '+server.address().port+' ('+(demo?'demo':'production')+')'));
