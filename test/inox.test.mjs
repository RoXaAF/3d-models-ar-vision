import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { bill, geometry, decimal, initialLine, normalizedLine } from '../public/model.mjs';
import { openingDesigns } from '../public/openings.mjs';
import { androidViewer } from '../public/ar-links.mjs';
import { mesh, glb, usdz } from '../public/ar.mjs';
import { mapping } from '../public/visual.mjs';
import { estimate, sample, sell, outstanding } from '../pricing.mjs';
import { copyDatabase } from '../scripts/database.mjs';

test('stainless grades persist and non-304 selections request workshop pricing',()=>{
  const {grade,...legacy}=initialLine();
  assert.equal(grade,'304');
  assert.equal(normalizedLine(legacy).grade,'304');
  for(const requested of ['304L','316','316L']){
    const result=estimate([{...legacy,grade:requested}],{id:1,rates:sample},true);
    assert.equal(result.lines[0].line.grade,requested);
    assert.equal(result.lines[0].reason,'rates');
  }
  assert.throws(()=>normalizedLine({...legacy,grade:'999'}),/configuration/);
  const panel=initialLine('laser');
  const sheet=geometry(panel).sheet;
  assert.ok(sheet.cells.length>20 && sheet.cells.every(cell=>cell.hole.length===8));
  const [vertices]=mesh(panel,115);
  assert.ok(vertices.length>0 && vertices.every(vertex=>vertex.every(Number.isFinite)));
  assert.equal(Math.max(...vertices.map(vertex=>vertex[2])),.003);
  assert.equal(glb(panel,115).subarray(0,4).toString(),'glTF');
  assert.equal(usdz(panel,115).readUInt32LE(),0x04034b50);
  assert.equal(estimate([panel],{id:1,rates:sample},true).lines[0].reason,'custom');
});

test('profiles and bills agree at the configured spacing threshold',()=>{
  const a={...initialLine('bow'),w:1150},b={...a,w:1151};
  assert.equal(bill(b,115).bars,bill(a,115).bars+1);
  const {tubes}=geometry(b,115);
  const actual=tubes.filter(t=>t.kind==='bar').reduce((sum,{points})=>sum+points.slice(1).reduce((n,p,i)=>n+Math.hypot(...p.map((x,j)=>x-points[i][j])),0),0);
  assert.equal(bill(b,115).bar,Math.round(actual));
  assert.ok(bill(b,115).bar>b.h*bill(b,115).bars);
  const surface=geometry(initialLine('surface'),115);
  assert.equal(surface.tubes.filter(t=>t.kind==='mount').length,4);
  const rail=geometry({...initialLine('rail'),glass:'clear',landing:500},115);
  assert.ok(rail.tubes[0].points[1][1]>rail.tubes[0].points[0][1]);
  assert.equal(rail.panels.length,4);
  assert.ok(bill(initialLine('glass'),115).glass>0);
});

test('geometry and AR use finite metre coordinates and retain transparent panel material',()=>{
  for(const name of ['frame','bow','surface','glass','rail']){
    const line=initialLine(name);
    for(const group of mesh(line,115))assert.ok(group.every(p=>p.every(Number.isFinite)));
    const bytes=glb(line,115);
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);
    const meta=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    if(name==='frame')assert.ok(Math.abs(meta.accessors[0].max[0]-.614)<.002);
    if(name==='glass')assert.equal(meta.materials[meta.meshes[0].primitives[1].material].alphaMode,'BLEND');
    if(name==='rail')assert.equal(meta.meshes[0].primitives.length,1);
    const archive=usdz(line,115);
    assert.equal(archive.readUInt32LE(0),0x04034b50);
    assert.equal(archive.toString('utf8',64,73),'#usda 1.0');
    assert.ok(archive.includes(Buffer.from('metersPerUnit = 1')));
    assert.ok(archive.includes(Buffer.from('preliminary:planeAnchoring:alignment = "vertical"')));
  }
});

test('stair guard selection changes geometry, export and priced bill together',()=>{
  const line=initialLine('rail');
  const primitiveCount=bytes=>JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12))).meshes[0].primitives.length;
  assert.equal(primitiveCount(glb(line,115)),1);
  assert.equal(bill(line,115).glass,0);
  for(const glass of ['clear','frosted']){
    const variant=normalizedLine({...line,glass});
    assert.equal(primitiveCount(glb(variant,115)),2);
    assert.ok(bill(variant,115).glass>0);
    assert.ok(estimate([variant],{id:1,rates:sample},true).total>estimate([line],{id:1,rates:sample},true).total);
  }
  const approval={rail:{enabled:true,minW:500,maxW:3200,minH:450,maxH:2600,finishes:['brushed'],glass:['clear']}};
  assert.equal(estimate([line],{id:1,rates:sample},true,approval).lines[0].reason,null);
  assert.equal(estimate([{...line,glass:'frosted'}],{id:1,rates:sample},true,approval).lines[0].reason,'variant');
  assert.throws(()=>normalizedLine({...initialLine('frame'),glass:'clear'}),/configuration/);
});

test('every supplied opening has its own dimensioned mesh and both AR exports',async()=>{
  const signatures=new Set();
  for(const [family,folder] of [['window','WINDOWS'],['door','DOORS']]){
    const files=await readdir(folder);
    const items=Object.entries(openingDesigns).filter(([,entry])=>entry.family===family);
    assert.equal(items.length,files.length);
    assert.equal(new Set(items.map(([,entry])=>files.find(file=>file.includes(entry.reference)))).size,files.length);
    for(const [design,entry] of items){
      assert.ok(files.some(file=>file.includes(entry.reference)),design);
      const line=initialLine(design);
      const {tubes}=geometry(line,115);
      assert.ok(tubes.some(part=>part.profile==='square'),design);
      signatures.add(JSON.stringify(tubes.map(part=>part.points)));
      const [steel]=mesh(line,115), y=steel.map(p=>p[1]);
      assert.ok(steel.every(p=>p.every(Number.isFinite)),design);
      assert.ok(Math.abs(y.reduce((min,v)=>Math.min(min,v),Infinity))<.025,design);
      assert.ok(Math.abs(y.reduce((max,v)=>Math.max(max,v),-Infinity)-line.h/1000)<.025,design);
      const glbFile=glb(line,115), usdFile=usdz(line,115);
      assert.equal(glbFile.toString('ascii',0,4),'glTF');
      assert.equal(glbFile.readUInt32LE(8),glbFile.length);
      assert.ok(usdFile.includes(Buffer.from('preliminary:planeAnchoring:alignment = "vertical"')));
      assert.ok(steel.length/3<100000,design);
      assert.equal(estimate([line],{id:1,rates:sample},true).lines[0].reason,'rates');
    }
  }
  assert.equal(signatures.size,Object.keys(openingDesigns).length);
  const link=androidViewer('https://example.test/asset.glb','https://example.test/#place=photo','Ondine');
  assert.match(link,/enable_vertical_placement=true&resizable=false/);
  assert.match(link,/package=com.google.ar.core;S.browser_fallback_url=/);
  assert.equal(androidViewer('http://example.test/asset.glb','http://example.test/','Ondine'),'');
});

test('localized decimals and photo mapping',()=>{
  assert.equal(decimal('١٢٠٫٥'),120.5);
  assert.equal(decimal('۱۲۰,۵'),120.5);
  assert.equal(decimal('1 200,5'),1200.5);
  assert.ok(Number.isNaN(decimal('١٢cm')));
  const points=[[14,20],[134,30],[180,170],[10,190]];
  const map=mapping(points);
  for(const [[u,v],[x,y]] of [[[0,0],points[0]],[[1,0],points[1]],[[1,1],points[2]],[[0,1],points[3]]]){
    const result=map(u,v);assert.ok(Math.hypot(x-result[0],y-result[1])<.0001);
  }
});

test('integer centimes, mixed work, shared setup and workshop fixture',()=>{
  assert.equal(sell(4*30000+20000,3000),200000);
  assert.equal(outstanding(200000,10000,true),190000);
  const line=initialLine();
  const q=estimate([line,{...line,quantity:2},initialLine('stairs')],{id:1,rates:sample},true);
  assert.equal(q.groups,1);assert.equal(q.review,1);
  assert.equal(q.total,q.lines[0].amount+q.lines[1].amount+q.setup+q.delivery);
  assert.equal(q.lines[2].amount,null);
  assert.equal(estimate([line,{...line,group:'2'}],{id:1,rates:sample},true).setup,2*q.setup);
  assert.equal(estimate([line],null,false).review,1);
});

async function withServer(t, demo, callback, preview=false) {
  const directory=await mkdtemp(join(tmpdir(),'inox-test-'));
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,DEMO_MODE:demo?'1':'0',PORT:'0',BIND_HOST:'127.0.0.1',DATA_DIR:directory,
    PREVIEW_ONLY:preview?'1':'0',PUBLIC_ORIGIN:demo?'':'https://example.test',ADMIN_PASSWORD:demo?'atelier-demo':'long-test-secret-123'},stdio:['ignore','pipe','pipe']});
  t.after(async()=>{
    if(child.exitCode===null && child.signalCode===null) {const closed=once(child,'close');child.kill();await closed;}
    await rm(directory,{recursive:true});
  });
  let port;
  for await(const buf of child.stdout){const match=/Yassine Inox (\d+)/.exec(buf.toString());if(match){port=match[1];break;}}
  assert.ok(port,'HTTP server started');
  const base='http://127.0.0.1:'+port;
  const call=async (path,data,session,status=200)=>{
    const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(session?{cookie:session}:{}),...(data===undefined?{}:{'content-type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});
    if(r.headers.get('content-type')?.startsWith('application/json')){
      const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));
      return path==='/api/login' && r.ok?r.headers.get('set-cookie').split(';')[0]:value;
    }
    assert.equal(r.status,status);return r;
  };
  await callback(call,directory);
}

test('client preview exposes the new models and AR files with private routes closed',async t=>{
  await withServer(t,true,async call=>{
    const catalogue=await call('/api/catalogue');
    assert.equal(catalogue.preview,true);
    assert.ok(catalogue.installations.some(item=>item.slug==='laser'));
    for(const type of ['brushed','mirror','laser']){
      const photo=await call('/texture-'+type+'.webp');
      assert.equal(photo.headers.get('content-type'),'image/webp');
      assert.equal(Buffer.from(await photo.arrayBuffer()).subarray(8,12).toString(),'WEBP');
    }
    await call('/atelier',undefined,undefined,404);
    await call('/pro',undefined,undefined,404);
    await call('/api/login',{},undefined,404);
    await call('/api/submit',{},undefined,404);
    for(const id of Object.keys(openingDesigns)){
      assert.ok(catalogue.installations.some(item=>item.slug===id));
      assert.match(await (await call('/i/'+id)).text(),/og:title/);
      const query='?'+new URLSearchParams({config:JSON.stringify(initialLine(id)),source:id});
      const formats=await Promise.all(['/asset.glb','/asset.usdz'].map(file=>call(file+query)));
      assert.equal(formats[0].headers.get('content-type'),'model/gltf-binary');
      assert.equal(formats[1].headers.get('content-type'),'model/vnd.usdz+zip');
      assert.ok((await formats[0].arrayBuffer()).byteLength>1024);
      assert.ok((await formats[1].arrayBuffer()).byteLength>1024);
    }
  },true);
});

test('server persists submissions, revisions, visits, consent and organization boundaries', async t=>{
  await withServer(t,true,async (call,directory)=>{
    assert.match(await (await call('/')).text(),/Yassine Inox/);
    assert.match(await (await call('/i/horizon')).text(),/og:title/);
    assert.match(await (await call('/qr?url=https%3A%2F%2Fexample.test')).text(),/viewBox="0 0 65 65"/);
    await call('/api/projects',undefined,undefined,401);
    const line=initialLine();
    const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
    const input={nonce:randomUUID(),lines:[{...line,notes:'private room note'}],name:'Customer',phone:'0600000000',area:'Quartier privé',visit:true,zone:'Casablanca',source:'horizon',lang:'ar',image,consent:true};
    const receipt=await call('/api/submit',input);
    assert.deepEqual(await call('/api/submit',input),receipt);
    const other=await call('/api/submit',{...input,nonce:randomUUID(),image:null});
    const original=await call('/api/share/'+receipt.read);
    assert.equal(original.snapshot.lang,'ar');assert.equal(original.snapshot.lines[0].line.notes,undefined);
    assert.equal(original.snapshot.cost,undefined);assert.equal(original.snapshot.rates,undefined);
    const admin=await call('/api/login',{user:'atelier',password:'atelier-demo'});
    const studio=await call('/api/login',{user:'studio',password:'studio-demo'});
    const otherOrg=await call('/api/login',{user:'chantier',password:'chantier-demo'});
    const own=await call('/api/submit',{nonce:randomUUID(),title:'Projet privé',lines:[line]},studio);
    assert.equal((await call('/api/projects',undefined,studio))[0].ref,own.ref);
    assert.deepEqual(await call('/api/projects',undefined,otherOrg),[]);
    const tradeProject=(await call('/api/projects',undefined,studio))[0];
    await call('/api/trade-project/'+tradeProject.id,{rev:1,lines:[line]},otherOrg,404);
    await call('/api/trade-project/'+tradeProject.id,{rev:1,lines:[{...line,quantity:4}]},studio);
    assert.equal((await call('/api/projects',undefined,studio))[0].snapshots[1].lines[0].line.quantity,4);
    await call('/api/specs',{title:'Standard',lines:[line]},studio);
    assert.equal((await call('/api/specs',undefined,studio)).length,1);
    assert.deepEqual(await call('/api/specs',undefined,otherOrg),[]);
    const list=()=>call('/api/projects',undefined,admin);
    const p=(await list()).find(p=>p.ref===receipt.ref), p2=(await list()).find(p=>p.ref===other.ref);
    assert.equal(p.payload.source,'horizon');
    const asset='?'+new URLSearchParams({config:JSON.stringify(line),source:'horizon'});
    const transfer=await call('/asset.glb'+asset);
    assert.equal(transfer.headers.get('content-type'),'model/gltf-binary');
    assert.equal(Buffer.from(await transfer.arrayBuffer()).subarray(0,4).toString(),'glTF');
    await call('/api/media/'+p.payload.photo,undefined,undefined,401);
    assert.equal((await call('/api/media/'+p.payload.photo,undefined,admin)).headers.get('content-type'),'image/png');
    await call('/api/capability/'+receipt.edit,{action:'revoke-photo'});
    await call('/api/media/'+p.payload.photo,undefined,admin,404);
    await call('/api/projects/'+p.id,{rev:1,action:'visit'},admin,409);
    const slot='2099-01-01T09:00';
    await call('/api/projects/'+p.id,{rev:2,action:'visit',status:'confirmed',slot,paid:10000},admin);
    await call('/api/projects/'+p2.id,{rev:1,action:'visit',status:'confirmed',slot},admin,409);
    await call('/api/projects/'+p.id,{rev:3,action:'visit',status:'completed',slot,paid:10000},admin);
    const book=await call('/api/books',{rates:{...sample,bar:sample.bar+1000,spacing:130}},admin);
    await call('/api/books',{publish:book.id,base:1},admin);
    const pinned=await call('/api/estimate',{lines:[line],source:'horizon'});
    assert.equal(pinned.lines[0].spacing,115);
    assert.equal((await call('/api/estimate',{lines:[line]})).lines[0].spacing,130);
    const adjusted={...line,w:1201};
    await call('/api/projects/'+p.id,{rev:4,action:'issue',measured:true,lines:[adjusted],sell:1},admin,400);
    await call('/api/projects/'+p.id,{rev:4,action:'issue',measured:false,lines:[adjusted]},admin,400);
    await call('/api/projects/'+p.id,{rev:4,action:'issue',measured:true,lines:[adjusted]},admin);
    await call('/api/capability/'+receipt.edit,{action:'accept',number:2});
    await call('/api/capability/'+receipt.edit,{action:'accept',number:2});
    await call('/api/projects/'+p.id,{rev:6,action:'complete',actualCost:10000},admin);
    const firm=await call('/api/share/'+receipt.read+'?revision=2');
    assert.equal(firm.snapshot.book,book.id);assert.equal(firm.balance,firm.snapshot.total-10000);
    assert.equal(firm.snapshot.lines[0].line.w,1201);
    assert.deepEqual((await call('/api/share/'+receipt.read)).snapshot,original.snapshot);
    const ended=(await list()).find(job=>job.id===p.id);
    assert.equal(ended.payload.actualCost,10000);assert.equal(ended.payload.status,'completed');
    await call('/api/projects/'+p.id,{rev:ended.rev,action:'revoke-share'},admin);
    await call('/api/share/'+receipt.read,undefined,undefined,404);
    const backup=join(directory,'snapshot.sqlite'), restored=join(directory,'restored.sqlite');
    await copyDatabase(join(directory,'demo.sqlite'),backup);
    await copyDatabase(backup,restored);
    const db=new DatabaseSync(restored,{readOnly:true});
    try{
      assert.equal(db.prepare('SELECT count(*) AS n FROM projects').get().n,3);
      assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get().n,5);
      assert.equal(db.prepare('SELECT id FROM books WHERE active=1').get().id,book.id);
    }finally{db.close();}
  });
});

test('production does not publish example prices or users',async t=>{
  await withServer(t,false,async call=>{
    const catalogue=await call('/api/catalogue');
    assert.equal(catalogue.demo,false);assert.equal(catalogue.book,null);assert.deepEqual(catalogue.installations,[]);
    const pricing=await call('/api/estimate',{lines:[initialLine()]});
    assert.equal(pricing.review,1);assert.equal(pricing.total,0);
    await call('/api/login',{user:'atelier',password:'atelier-demo'},undefined,401);
    const admin=await call('/api/login',{user:'atelier',password:'long-test-secret-123'});
    const rates=await call('/api/books',{rates:sample},admin);
    await call('/api/books',{publish:rates.id,base:null},admin);
    assert.equal((await call('/api/estimate',{lines:[initialLine()]})).review,1);
    await call('/api/products',{design:'frame',minW:500,maxW:2000,minH:450,maxH:1700,enabled:true,finishes:['brushed'],glass:[]},admin);
    const allowed=await call('/api/estimate',{lines:[initialLine(),{...initialLine(),finish:'polished'}]});
    assert.ok(allowed.lines[0].amount>0);
    assert.equal(allowed.lines[1].reason,'variant');
  });
});
