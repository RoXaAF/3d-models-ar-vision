import { initialLine, designs, finishes, decimal } from './model.mjs';
import { draw } from './visual.mjs';
import { $, $$, t, pick, escape, api, errorText, field, select, checkbox, button, values, dataURL, notice, formTask, money, rows, stateName, nonce } from './ui.mjs';

let main, env, account, projects=[], selected='', filter={}, tab='inbox', lastRender=0;
const status = () => '<p role="status" class="status"></p>';
const amount = (name,label,value='') => field(name,label,value,'inputmode="decimal"');
const cents = value => value === '' || value===undefined ? undefined : Math.round(decimal(value)*100);
const safe = value=>escape(value);
function translateType(num,kind) {return num===1?t('Estimation originale','التقدير اللول'):(kind==='trade'?t('Révision pro','نسخة مهنية'):t('Devis ferme','دوفي نهائي'))+' '+num;}
const linkQuote=(p,n=1)=>'/q/'+p.readkey+(n===1?'':'?revision='+n);
const visual = items => {
  const index=items.findIndex(item=>designs[item.line.design].dimensions);
  return index<0?'':'<details><summary>'+t('Aperçu du premier modèle','معاينة الموديل اللول')+'</summary><div class="visual workshop-preview"><canvas width="540" height="300" data-preview="'+index+'" role="img" aria-label="'+t('Élévation du modèle','واجهة الموديل')+'"></canvas></div></details>';
};

export async function renderWorkspace(node, context) {
  main=node;env=context;
  const count=++lastRender;
  try{
    if(env.shared){await renderShare();return;}
    account=await api('session');
    if(count!==lastRender)return;
    if(account.role!==(env.studio?'admin':'trade')){login();return;}
    projects=await api('projects');
    if(count===lastRender) await renderData();
  }catch(error){if(count===lastRender) main.innerHTML='<section class="card card-body statement slim"><h1>'+errorText(error.message)+'</h1><a href="/">'+t('Retour au configurateur','رجع للكونفيگيراتور')+'</a></section>';}
}
function login() {
  const caption=env.studio?t('Atelier','الورشة'):t('Espace pro','فضاء المهنيين');
  main.innerHTML=env.title('YASSINE INOX',caption,env.studio?t('Demandes, visites et devis.','الطلبات، الزيارات والدوفيات.'):t('Projets, spécifications et devis par organisation.','المشاريع، المواصفات والدوفيات حسب المؤسسة.'))+
    '<section class="card card-body statement slim"><h2>'+t('Connexion','الدخول')+'</h2><form id="login" class="stack">'+field('user',t('Identifiant','اسم المستخدم'),env.studio&&env.catalogue.demo?'atelier':'','required autocomplete="username"')+
    field('password',t('Mot de passe','كلمة السر'),'','type="password" required autocomplete="current-password"')+
    (env.catalogue.demo?'<p class="tiny">'+t('Comptes de démonstration','حسابات تجريبية')+' <bdi>'+ (env.studio?'atelier / atelier-demo':'studio / studio-demo · chantier / chantier-demo')+'</bdi></p>':'')+
    status()+'<button type="submit" class="button dark">'+t('Se connecter','دخل')+'</button></form></section>';
  $('#login').addEventListener('submit',e=>{e.preventDefault();formTask(e.target,async()=>{await api('login',values(e.target));renderWorkspace(main,env);});});
}
function lineSummary(snapshot) {
  return '<div class="manage-data"><table><thead><tr><th>'+t('Pièce','البيت')+'</th><th>'+t('Modèle','الموديل')+'</th><th>'+t('Dimensions','القياسات')+'</th><th>'+t('Qté','العدد')+'</th><th>'+t('Montant','المبلغ')+'</th></tr></thead><tbody>'+
    snapshot.lines.map(({line,label,amount,reason})=>'<tr><td>'+safe(line.room)+'</td><td>'+safe(pick(label))+
      '<small class="quote-material">'+(line.grade?'<bdi>Inox '+safe(line.grade)+'</bdi> · ':'')+safe(pick(finishes[line.finish]))+'</small></td><td dir="ltr">'+line.w/10+' × '+line.h/10+' cm</td><td>'+line.quantity+'</td><td>'+ (reason?snapshot.manual?t('Inclus au chiffrage global','داخل فالثمن الإجمالي'):stateName(reason):'<bdi>'+money(amount)+'</bdi>')+'</td></tr>').join('')+'</tbody></table></div>';
}
async function renderShare() {
  const key=location.pathname.split('/').at(-1);
  const result=await api('share/'+key+location.search);
  const q=result.snapshot;
  let capability;
  try {capability=JSON.parse(localStorage.getItem('inox-receipt-'+key) || 'null')?.edit;}catch {}
  if(location.hash.startsWith('#edit=')) capability=location.hash.slice(6);
  const print=button('print',t('Imprimer / PDF','طبع / PDF'),'','button no-print');
  main.innerHTML='<article class="statement slim"><div class="overline">YASSINE INOX</div><h1>'+translateType(result.number,q.kind)+'</h1><p><strong dir="ltr">'+safe(result.ref)+'</strong> · <bdi>'+safe(q.created.slice(0,10))+'</bdi> · '+stateName(result.status)+'</p>'+
    (q.validUntil?'<p>'+t('Valable jusqu’au','صالح حتى')+' <bdi>'+safe(q.validUntil)+'</bdi></p>':'')+
    (q.demo?'<p class="flash">'+t('Document de démonstration','وثيقة تجريبية')+'</p>':'')+
    lineSummary(q)+rows(q)+(q.review?'<p>'+q.review+' '+t('lignes à chiffrer.','سطور باقين بلا ثمن.')+'</p>':'')+
    (result.balance!==undefined?'<p>'+t('Crédit de visite','تخفيض الزيارة')+' <bdi>'+money(result.credit)+'</bdi> · '+t('Reste à payer','الباقي')+' <strong dir="ltr">'+money(result.balance)+'</strong></p>':'')+
    '<div class="toolbar no-print">'+print+(result.issued && result.issued!==result.number?'<a class="secondary" href="?revision='+result.issued+location.hash+'">'+t('Voir le devis ferme','شوف الدوفي النهائي')+'</a>':'')+
    (capability && result.number===result.issued && result.status==='issued'?button('accept-shared',t('Accepter ce devis','قبل هاد الدوفي'),'check'):'')+
    (capability?button('revoke-photo-shared',t('Retirer ma photo','حيّد التصويرة ديالي')):'')+'</div><p role="status" id="share-message"></p></article>';
  $('[data-act=print]').onclick=()=>printDocument();
  for(const [where,action] of [['accept-shared','accept'],['revoke-photo-shared','revoke-photo']]) {
    const target=$('[data-act='+where+']');if(!target)continue;
    target.onclick=async()=>{try{await api('capability/'+capability,{action,number:result.number});await renderShare();notice($('#share-message'),t('Enregistré.','تسجّل.'));}catch(error){notice($('#share-message'),errorText(error.message),true);}};
  }
}
function printDocument(){window.print();}
function report() {
  const dateIn = date => (!filter.from || (date && date.slice(0,10)>=filter.from)) && (!filter.to || (date && date.slice(0,10)<=filter.to));
  const completed=projects.filter(p=>p.payload.status==='completed' && dateIn(p.payload.completedAt));
  const jobs=completed.filter(p=>p.payload.actualCost!=null);
  const accepted=p=>p.snapshots[p.payload.accepted-1];
  const gross=jobs.reduce((s,p)=>s+accepted(p).subtotal-p.payload.actualCost,0);
  const variance=jobs.reduce((s,p)=>s+p.payload.actualCost-accepted(p).cost,0);
  const opened=projects.filter(p=>dateIn(p.created));
  const bookings=opened.filter(p=>['confirmed','completed'].includes(p.payload.visit?.status)).length;
  const wins=completed.reduce((out,p)=>{
    const source=p.payload.source || t('Direct','مباشر');
    const n=accepted(p).lines.reduce((total,i)=>total+i.line.quantity,0);
    out[source]=(out[source] || 0)+n;
    return out;
  },{});
  const upgrades=completed.reduce((out,p)=>{
    const before=p.snapshots[0].lines, after=accepted(p).lines;
    for(const item of after){
      const original=before.find(x=>x.line.room===item.line.room);
      if(!original || (original.line.design===item.line.design && original.line.finish===item.line.finish && original.line.glass===item.line.glass))continue;
      const k=pick(item.label)+' · '+item.line.finish;out[k]=(out[k] || 0)+item.line.quantity;
    }
    return out;
  },{});
  return '<section class="card card-body stack"><h2>'+t('Rentabilité','الربح')+'</h2><form id="report-filter" class="fields fitting">'+field('from',t('Du','من'),filter.from,'type="date"')+field('to',t('Au','حتى'),filter.to,'type="date"')+'</form><div class="metric-grid">'+[
    [t('Chantiers terminés','الخدمات اللي سالاو'),completed.length],[t('Coûts manquants','تكاليف ناقصة'),completed.length-jobs.length],
    [t('Bénéfice brut','الربح الخام'),money(gross)],[t('Écart coûts réels / estimés','الفرق بين التكلفة الحقيقية والتقدير'),money(variance)],
    [t('Estimations → visites','تقديرات ← زيارات'),(opened.length?Math.round(bookings/opened.length*100):0)+'% ('+bookings+'/'+opened.length+')'],
    [t('Ouvertures par chantier','الفتحات لكل خدمة'),completed.length?(Object.values(wins).reduce((a,b)=>a+b,0)/completed.length).toFixed(1):'0']
  ].map(([label,value])=>'<div><small>'+label+'</small><strong><bdi>'+value+'</bdi></strong></div>').join('')+'</div><p>'+t('Ouvertures par réalisation','الفتحات حسب الخدمة')+' · '+safe(Object.entries(wins).map(([key,v])=>key+' '+v).join(' · ')||'0')+'</p><p>'+t('Variantes choisies','الموديلات المختارة')+' · '+safe(Object.entries(upgrades).map(([key,v])=>key+' '+v).join(' · ')||'0')+'</p></section>';
}
function filters() {
  const blank=[['',t('Tous','الكل')]];
  return '<form id="filters" class="fields fitting">'+select('status',t('Statut','الحالة'),blank.concat(['new','issued','accepted','completed'].map(v=>[v,stateName(v)])),filter.status || '')+
    select('source',t('Origine','المصدر'),blank.concat([['direct',t('Direct','مباشر')]],env.catalogue.installations.map(i=>[i.slug,i.title])),filter.source || '')+
    select('visit',t('Visite','الزيارة'),blank.concat(['requested','confirmed','completed','cancelled'].map(v=>[v,stateName(v)])),filter.visit || '')+
    select('review',t('À vérifier','خاص التأكيد'),blank.concat(['custom','size','measurement','rates','variant'].map(v=>[v,stateName(v)])),filter.review || '')+'</form>';
}
function list() {
  const items=projects.filter(p=>(!filter.status || p.payload.status===filter.status) && (!filter.source || (p.payload.source || 'direct')===filter.source)
    && (!filter.visit || p.payload.visit?.status===filter.visit) && (!filter.review || p.snapshots[0].lines.some(i=>i.reason===filter.review)));
  const p=items.find(item=>item.id===selected) || items[0];
  selected=p?.id || '';
  return '<div class="manage-layout"><section class="card card-body stack"><h2>'+t('Projets','المشاريع')+'</h2><div class="list">'+items.map(item=>
    button('project','<span>'+safe(item.payload.title)+'<br><small dir="ltr">'+item.ref+'</small></span><span class="badge">'+stateName(item.payload.status)+'</span>','','secondary','data-id="'+item.id+'" aria-pressed="'+(selected===item.id)+'"')
  ).join('')+(items.length?'':'<p class="tiny">'+t('Aucun projet à afficher.','ما كاين حتى مشروع دابا.')+'</p>')+'</div></section>'+
  (p?projectPanel(p):'')+'</div>';
}
function projectPanel(p) {
  const s=p.payload,q=p.snapshots.at(-1),staff=env.studio;
  const links=p.readkey?'<div class="toolbar">'+p.snapshots.map((version,i)=>'<a class="secondary" href="'+linkQuote(p,i+1)+'">'+translateType(i+1,version.kind)+'</a>').join('')+'</div>':'';
  const measurements = q.lines.map(({line},i)=>'<tr><td>'+safe(line.room)+'</td><td>'+pick(designs[line.design].name)+'</td>'+[['w',line.w/10],['h',line.h/10],['quantity',line.quantity]].map(([id,v])=>'<td><input class="entry" aria-label="'+safe(line.room)+' '+id+'" name="'+id+i+'" value="'+v+'" required inputmode="decimal"></td>').join('')+'</tr>').join('');
  const visit=s.visit;
  const photos=s.photos || (s.photo?[s.photo]:[]);
  return '<section class="card card-body stack" id="project"><h2>'+safe(s.title)+' <small class="tiny" dir="ltr">'+p.ref+'</small></h2><p>'+stateName(s.status)+(s.source?' · '+safe(s.source):'')+'</p>'+
    (staff?'<p>'+[s.name,s.phone,s.area,s.method].filter(Boolean).map(v=>'<bdi>'+safe(v)+'</bdi>').join(' · ')+'</p>':'')+links+lineSummary(q)+visual(q.lines)+rows(q)+
    (s.accepted?'<p>'+t('Crédit','تخفيض الزيارة')+' <bdi>'+money(s.credit)+'</bdi> · '+t('Reste à payer','الباقي')+' <bdi>'+money(s.balance)+'</bdi></p>':'')+
    (staff?q.lines.map(i=>i.line.notes?'<p class="tiny">'+safe(i.line.room)+' · '+safe(i.line.notes)+'</p>':'').join(''):'')+
    (staff && photos.length?'<div class="toolbar">'+photos.map(id=>'<img class="preview-img" loading="lazy" src="/api/media/'+id+'" alt="'+t('Photo consentie','تصويرة بالموافقة')+'">').join('')+'</div>'+button('revoke-photo',t('Retirer les photos','حيّد التصاور')):'')+
    (staff && visit?'<details open><summary>'+t('Visite de mesure','زيارة القياس')+' · '+stateName(visit.status)+'</summary><form data-form="visit" class="stack"><div class="fields fitting">'+
      select('status',t('Statut','الحالة'),({requested:['requested','confirmed','cancelled'],confirmed:['confirmed','completed','cancelled'],completed:['completed'],cancelled:['requested','cancelled']}[visit.status]).map(v=>[v,stateName(v)]),visit.status)+
      field('slot',t('Créneau local','الوقت المحلي'),visit.slot,'type="datetime-local"')+amount('paid',t('Encaissé (MAD)','المبلغ المخلّص'),visit.paid/100)+
      '</div><p class="tiny">'+safe(visit.zone)+' · '+money(visit.fee)+' · '+safe(env.catalogue.policy.hours.join(', '))+'</p>'+status()+'<button class="secondary" type="submit">'+t('Mettre à jour la visite','جدّد الزيارة')+'</button></form></details>':'')+
    (staff && !s.accepted?'<details open><summary>'+t('Mesures et devis ferme','القياسات والدوفي النهائي')+'</summary><form data-form="issue" class="stack"><div class="manage-data"><table><thead><tr><th>'+t('Pièce','البيت')+'</th><th>'+t('Modèle','الموديل')+'</th><th>'+t('Largeur cm','العرض سم')+'</th><th>'+t('Hauteur cm','العلو سم')+'</th><th>'+t('Qté','العدد')+'</th></tr></thead><tbody>'+measurements+'</tbody></table></div>'+
      checkbox('measured',t('Mesures sur place confirmées','تأكدات القياسات فالبلاصة'))+'<div class="fields fitting">'+amount('sell',t('Prix HT manuel (MAD)','الثمن اليدوي بلا ضريبة'))+amount('cost',t('Coût si sur étude (MAD)','التكلفة ديال الدراسة'))+'</div>'+
      checkbox('manual',t('Chiffrage manuel des lignes sur étude','تسعيرة يدوية للسطور اللي خاصها دراسة'))+checkbox('approveMargin',t('Approuver une marge sous le minimum','وافق على ربح ناقص على الحد'))+
      status()+'<button class="button dark" type="submit">'+t('Émettre une révision ferme','صيفط دوفي نهائي')+'</button></form></details>':'')+
    (staff && s.issued && !s.accepted?'<form data-form="accept" class="stack">'+checkbox('confirmed',t('Le client a accepté précisément cette révision','الزبون قبل هاد النسخة بالضبط'))+status()+
      '<button class="secondary" type="submit">'+t('Enregistrer l’acceptation','سجّل القبول')+' #'+s.issued+'</button></form>':'')+
    (staff && s.accepted?'<form data-form="complete" class="stack">'+amount('actualCost',t('Coût réel total (MAD)','التكلفة الحقيقية'),s.actualCost===undefined?'':s.actualCost/100)+status()+'<button class="secondary" type="submit">'+t('Enregistrer le chantier terminé','سجّل الخدمة سالات')+'</button></form>':'')+
    (staff && p.readkey?button('revoke-share',t('Révoquer le lien du devis','حبس رابط الدوفي')):'')+
    (!staff?'<div class="toolbar">'+button('duplicate-pro',t('Dupliquer et recalculer','نسخ وعاود الحساب'),'plus')+button('save-spec',t('Enregistrer la spécification','سجّل المواصفات'))+'</div>'+
      (s.status==='new'?'<details><summary>'+t('Préparer une révision','وجد نسخة جديدة')+'</summary><form class="stack" data-form="revise"><div class="manage-data"><table><thead><tr><th>'+t('Pièce','البيت')+'</th><th>'+t('Modèle','الموديل')+'</th><th>'+t('Largeur cm','العرض سم')+'</th><th>'+t('Hauteur cm','العلو سم')+'</th><th>'+t('Qté','العدد')+'</th></tr></thead><tbody>'+measurements+'</tbody></table></div>'+status()+'<button type="submit" class="button">'+t('Enregistrer la révision','سجّل النسخة')+'</button></form></details>':''):'')+'</section>';
}

const rateLabels={
  spacing:['Entraxe indicatif (mm)','المسافة بين القضبان'],frame:['Cadre / m','الإطار / م'],bar:['Barre / m','القضيب / م'],tie:['Traverse / m','الدعامة / م'],
  glass:['Verre / m²','الزاج / م²'],clamps:['Pince','المشبك'],fittings:['Accessoire','الإكسسوار'],labour:['Main-d’œuvre / opération','اليد العاملة'],
  minimum:['Minimum fabrication','الحد الأدنى ديال الصناعة'],waste:['Chutes (%)','الضياع (%)'],install:['Pose / unité','التركيب / وحدة'],
  delivery:['Déplacement / groupe','التنقل للمجموعة'],setup:['Préparation / groupe','التحضير للمجموعة'],
  margin:['Marge cible (%)','الربح المستهدف (%)'],floor:['Marge minimum (%)','الربح الأدنى (%)'],tax:['Taxe (%)','الضريبة (%)'],
  brushed:['Supplément brossé','زيادة المطفي'],polished:['Supplément poli','زيادة اللامع'],graphite:['Supplément graphite','زيادة گرافيت']
};
async function prices() {
  const books=await api('books');
  const active=books.find(book=>book.active===1);
  const latest=books.find(book=>book.active===0) || active;
  return '<section class="card card-body stack"><h2>'+t('Barème de l’atelier','لائحة الأثمنة ديال الورشة')+'</h2><p class="tiny">'+t('Montants en MAD. Les totaux utilisent les centimes.','المبالغ بالدرهم. الحساب بالسنتيم.')+'</p><form id="rates" class="stack" data-active="'+(active?.id || '')+'"><div class="fields fitting">'+
    Object.entries(rateLabels).map(([key,label])=>amount(key,pick(label),latest?.rates ? latest.rates[key]/(key==='spacing'?1:100):'')).join('')+'</div>'+
    (projects.length?select('project',t('Projet à simuler','المشروع اللي بغيت تجرب'),projects.map(p=>[p.id,p.ref+' · '+p.payload.title]),selected):'')+
    '<div class="toolbar">'+(projects.length?'<button class="secondary" type="submit" value="preview">'+t('Simuler sur ce projet','جرّب فهاد المشروع')+'</button>':'')+
    '<button class="button" type="submit" value="save">'+t('Enregistrer un brouillon','سجّل مسودة')+'</button></div>'+status()+'</form><div class="stack">'+
    books.map(book=>'<p><bdi>#'+book.id+' · '+book.created.slice(0,10)+'</bdi> · '+ (book.active===1?t('Publié','تنشر'):book.active===-1?t('Archivé','فالأرشيف'):t('Brouillon','مسودة'))+
      (book.active===0?' '+button('publish',t('Publier','نشر'),'','secondary','data-id="'+book.id+'" data-base="'+(active?.id || '')+'"'):'')+'</p>').join('')+'<p role="status" id="rates-message"></p></div></section>';
}
function installationTools() {
  return '<section class="card card-body stack"><h2>'+t('Liens de réalisations','روابط الخدمة')+'</h2><form id="installation" class="stack"><div class="fields fitting">'+field('title',t('Titre','العنوان'),'','required')+field('slug',t('Identifiant du lien','الاسم ديال الرابط'),'','required pattern="[a-z0-9][a-z0-9\\-]{1,59}"')+
    select('project',t('Configurer d’après','خد الموديل من'),[['',t('Modèle de catalogue','موديل من الكاتالوگ')],...projects.map(p=>[p.id,p.ref])],'')+
    select('design',t('Modèle de catalogue','موديل من الكاتالوگ'),Object.keys(designs).map(k=>[k,pick(designs[k].name)]),'frame')+'</div>'+
    '<label class="field">'+t('Photo de l’atelier','تصويرة الورشة')+'<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required></label>'+checkbox('consent',t('Autorisation de publication obtenue','عندي الإذن بالنشر'))+status()+
    '<button class="button" type="submit">'+t('Publier la réalisation','نشر الخدمة')+'</button></form><div class="stack">'+env.catalogue.installations.map(i=>'<p><a href="/i/'+i.slug+'">'+safe(i.title)+' ↗</a> '+(i.archived?'<span class="badge">'+t('Archivé','فالأرشيف')+'</span>':button('archive',t('Archiver','حط فالأرشيف'),'','quiet','data-id="'+i.slug+'"'))+'</p>').join('')+
    '<p role="status" id="installation-message"></p></div></section>';
}
function policyTools() {
  const p=env.catalogue.policy;
  return '<section class="card card-body stack"><h2>'+t('Zones et créneaux','المناطق والأوقات')+'</h2><form id="policy" class="stack"><div class="fields fitting">'+
    field('zones',t('Zones, séparées par des virgules','المناطق مفرّقين بالفاصلة'),p.zones.join(', '))+
    field('hours',t('Heures HH:MM, séparées par des virgules','الأوقات HH:MM مفرّقين بالفاصلة'),p.hours.join(', '))+
    amount('fee',t('Frais de visite (MAD)','مصاريف الزيارة'),p.fee/100)+'</div>'+checkbox('credit',t('Frais encaissés déductibles','المصاريف المخلّصة كتتنقص'),p.credit)+status()+'<button class="button" type="submit">'+t('Enregistrer la politique','سجّل الإعدادات')+'</button></form></section>';
}
let approvedDesign='frame';
function productTools() {
  const options=Object.keys(designs).filter(key=>designs[key].dimensions);
  const approved=env.catalogue.products[approvedDesign] || {enabled:env.catalogue.demo,minW:500,maxW:3200,minH:450,maxH:2600,finishes:Object.keys(finishes),glass:['clear','frosted']};
  return '<section class="card card-body stack"><h2>'+t('Modèles et variantes approuvés','الموديلات والاختيارات الموافق عليها')+'</h2><form class="stack" id="products" data-design="'+approvedDesign+'">'+
    select('approvedDesign',t('Modèle','الموديل'),options.map(k=>[k,pick(designs[k].name)]),approvedDesign)+
    checkbox('enabled',t('Activer le prix de ce modèle','فعّل ثمن هاد الموديل'),approved.enabled)+'<div class="fields fitting">'+
    amount('minW',t('Largeur min. (cm)','العرض الأدنى (سم)'),approved.minW/10)+amount('maxW',t('Largeur max. (cm)','العرض الأقصى (سم)'),approved.maxW/10)+
    amount('minH',t('Hauteur min. (cm)','العلو الأدنى (سم)'),approved.minH/10)+amount('maxH',t('Hauteur max. (cm)','العلو الأقصى (سم)'),approved.maxH/10)+'</div>'+
    '<div class="toolbar">'+Object.entries(finishes).map(([key,label])=>checkbox(key,pick(label),approved.finishes.includes(key))).join('')+'</div>'+
    (['glass','rail'].includes(approvedDesign)?'<div class="toolbar">'+checkbox('clear',t('Verre transparent','زاج شفاف'),approved.glass.includes('clear'))+checkbox('frosted',t('Verre dépoli','زاج مغبش'),approved.glass.includes('frosted'))+'</div>':'')+
    status()+'<button type="submit" class="button">'+t('Enregistrer les compatibilités','سجّل الاختيارات')+'</button></form></section>';
}
async function tradeTools() {
  const presets=await api('specs');
  return '<section class="card card-body stack"><h2>'+t('Créer un projet','صايب مشروع')+'</h2><form id="trade-new" class="stack"><div class="fields fitting">'+
    field('title',t('Nom de la propriété','سمية الدار'),'','required')+
    select('preset',t('Spécification réutilisable','المواصفات المسجّلة'),[['',t('Standard','عادي')],...presets.map(p=>[p.id,p.title])],'')+
    select('design',t('Modèle standard','الموديل العادي'),Object.keys(designs).map(k=>[k,pick(designs[k].name)]),'frame')+
    field('w',t('Largeur (cm)','العرض (سم)'),120,'inputmode="decimal"')+field('h',t('Hauteur (cm)','العلو (سم)'),100,'inputmode="decimal"')+
    field('qty',t('Quantité','العدد'),1,'inputmode="numeric"')+'</div>'+status()+'<button class="button" type="submit">'+t('Créer et chiffrer','صايب وحسب')+'</button></form></section>';
}
const tabNames=()=>[['inbox',t('Demandes','الطلبات')],['prices',t('Barème','التسعيرة')],['visits',t('Politique de visite','إعدادات الزيارات')],['installations',t('Réalisations','أمثلة الخدمة')],['report',t('Rentabilité','الربح')]];
async function renderData() {
  const caption=env.studio?t('Atelier','الورشة'):safe(account.organization);
  const lead=env.studio?t('Suivez vos demandes et transformez-les en chantiers.','تبع الطلبات وحوّلهم لخدمة.'):t('Retrouvez les propriétés et devis de votre organisation.','لقا الديور والدوفيات ديال المؤسسة ديالك.');
  let contents;
  if(!env.studio) contents=(await tradeTools())+list();
  else if(tab==='prices') contents=(await prices())+productTools();
  else if(tab==='visits') contents=policyTools();
  else if(tab==='installations') contents=installationTools();
  else if(tab==='report') contents=report();
  else contents=filters()+list();
  main.innerHTML=env.title('YASSINE INOX',caption,lead)+'<div class="workspace-panel"><div class="toolbar">'+(env.studio?tabNames().map(([id,label])=>button('tab',label,'','secondary','data-id="'+id+'" aria-current="'+(tab===id?'page':'false')+'"')).join(''):'')+
    button('logout',t('Se déconnecter','خرج'),'','quiet')+'</div>'+contents+'<p role="status" id="workspace-message"></p></div>';
  const canvas=$('[data-preview]');
  if(canvas){
    const item=projects.find(p=>p.id===selected).snapshots.at(-1).lines[Number(canvas.dataset.preview)];
    draw(canvas,item.line,{angle:0,tilt:0,mini:true,spacing:item.spacing || env.catalogue.spacing});
  }
  main.onclick=e=>workspaceClick(e).catch(error=>notice($('#workspace-message'),errorText(error.message),true));
  main.onsubmit=e=>workspaceSubmit(e);
  main.onchange=e=>{
    if(e.target.closest('#filters,#report-filter')){filter={...filter,...values(e.target.form)};renderData();}
    if(e.target.name==='approvedDesign'){approvedDesign=e.target.value;renderData();}
  };
}
async function refresh() {
  [projects,env.catalogue]=await Promise.all([api('projects'),api('catalogue')]);
  await renderData();
}
async function workspaceClick(e) {
  const b=e.target.closest('[data-act]');
  if(!b)return;
  const p=projects.find(p=>p.id===selected);
  const id=b.dataset.id;
  switch(b.dataset.act){
    case 'tab':tab=id;await renderData();break;
    case 'project':selected=id;await renderData();break;
    case 'logout':await api('logout',{});login();break;
    case 'publish':await api('books',{publish:Number(id),base:Number(b.dataset.base)||null});await refresh();break;
    case 'archive':await api('installations',{slug:id,archived:true});await refresh();break;
    case 'revoke-photo':case 'revoke-share':
      await api('projects/'+p.id,{rev:p.rev,action:b.dataset.act});await refresh();break;
    case 'duplicate-pro':
      await api('submit',{title:p.payload.title+' '+t('(copie)','(نسخة)'),nonce:nonce(),lines:p.snapshots.at(-1).lines.map(i=>i.line),lang:document.documentElement.lang==='fr'?'fr':'ar'});
      selected='';await refresh();break;
    case 'save-spec':
      await api('specs',{title:p.payload.title,lines:p.snapshots.at(-1).lines.map(i=>i.line)});await refresh();
      notice($('#workspace-message'),t('Spécification enregistrée.','المواصفات تسجلات.'));break;
  }
}
function workspaceSubmit(e) {
  const form=e.target;
  if(!form.matches('#rates,#policy,#products,#installation,#trade-new,[data-form]'))return;
  e.preventDefault();
  formTask(form,async()=>{
    const inputs=values(form), p=projects.find(p=>p.id===selected);
    if(form.id==='rates'){
      const rates=Object.fromEntries(Object.keys(rateLabels).map(k=>[k,k==='spacing'?decimal(inputs[k]):cents(inputs[k])]));
      if(e.submitter?.value==='preview'){
        const historical=projects.find(x=>x.id===inputs.project).snapshots.at(-1);
        const result=await api('books',{preview:true,rates,lines:historical.lines.map(x=>x.line)});
        notice($('[role=status]',form),t('Historique','القديم')+' '+money(historical.total)+' → '+money(result.total)+' · '+t('Coût simulé','التكلفة فالتجربة')+' '+money(result.cost));return;
      }
      await api('books',{rates});
    } else if(form.id==='policy'){
      const split=value=>value.split(',').map(s=>s.trim()).filter(Boolean);
      await api('policy',{zones:split(inputs.zones),hours:split(inputs.hours),fee:cents(inputs.fee),credit:!!inputs.credit});
    } else if(form.id==='products'){
      await api('products',{design:form.dataset.design,enabled:!!inputs.enabled,
        ...Object.fromEntries(['minW','maxW','minH','maxH'].map(key=>[key,Math.round(decimal(inputs[key])*10)])),
        finishes:Object.keys(finishes).filter(key=>inputs[key]),glass:['clear','frosted'].filter(key=>inputs[key])});
    } else if(form.id==='installation'){
      const source=projects.find(x=>x.id===inputs.project);
      await api('installations',{slug:inputs.slug,title:inputs.title,consent:!!inputs.consent,image:await dataURL(inputs.image),
        line:source?.snapshots.at(-1).lines[0].line || initialLine(inputs.design)});
    } else if(form.id==='trade-new'){
      const defaults={...initialLine(inputs.design),w:Math.round(decimal(inputs.w)*10),h:Math.round(decimal(inputs.h)*10),quantity:decimal(inputs.qty)};
      const preset=inputs.preset && (await api('specs')).find(p=>p.id===inputs.preset);
      await api('submit',{title:inputs.title,nonce:nonce(),lines:preset?.lines || [defaults],lang:document.documentElement.lang==='fr'?'fr':'ar'});selected='';
    } else {
      const action=form.dataset.form;
      const change={rev:p.rev,action};
      if(action==='visit')Object.assign(change,{status:inputs.status,slot:inputs.slot,paid:cents(inputs.paid)});
      if(action==='issue' || action==='revise'){
        const lines=p.snapshots.at(-1).lines.map(({line},i)=>({...line,w:Math.round(decimal(inputs['w'+i])*10),h:Math.round(decimal(inputs['h'+i])*10),quantity:decimal(inputs['quantity'+i]),unknown:action==='issue'?false:line.unknown}));
        Object.assign(change,{lines,measured:!!inputs.measured,manual:!!inputs.manual,approveMargin:!!inputs.approveMargin,sell:cents(inputs.sell),cost:cents(inputs.cost)});
      }
      if(action==='accept'){if(!inputs.confirmed)throw Error('configuration');change.number=p.payload.issued;}
      if(action==='complete')change.actualCost=cents(inputs.actualCost);
      if(action==='revise') await api('trade-project/'+p.id,{...change,lang:document.documentElement.lang==='fr'?'fr':'ar'});
      else await api('projects/'+p.id,change);
    }
    await refresh();notice($('#workspace-message'),t('Enregistré.','تسجّل.'));
  });
}
