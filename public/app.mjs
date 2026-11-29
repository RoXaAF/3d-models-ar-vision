import { designs, finishes, familyOf, initialLine, normalizedLine, decimal } from './model.mjs';
import { gradeFamilies, finishCards, laserCard } from './materials.mjs';
import { draw } from './visual.mjs';
import { androidViewer } from './ar-links.mjs';
import { $, $$, t, lang, pick, escape, icon, api, errorText, modal, field, select, checkbox, button, values, dataURL, notice, formTask, copyText, money, rows, load, save, stateName, nonce } from './ui.mjs';

const main=$('#main');
let catalogue={demo:true,spacing:115,installations:[],policy:{zones:[],fee:0},whatsapp:''};
let draft=load('inox-draft-v1',null) || {lines:[initialLine()],active:0,versions:[],source:'',nonce:nonce()};
let quote=null, quoteError='', calculating=false, inFlight=0, oldPrice=null, uploaded=null, photoView=null, copied=null;
let view={angle:.46,tilt:.13,zoom:1,mode:'orbit'};
const line=()=>draft.lines[draft.active];
const persist=()=>save('inox-draft-v1',draft);
const spacing=()=>quote?.lines[draft.active]?.spacing || catalogue.spacing;
const path=location.pathname;
const studio=path==='/atelier', trade=path==='/pro', shared=path.startsWith('/q/');
let workspaceModule;

function chrome() {
  document.documentElement.lang=lang() === 'ar'?'ar-MA':'fr';
  document.documentElement.dir=t('ltr','rtl');
  $('#language').setAttribute('aria-label',t('الدارجة','Changer en français'));
  $('#footer-note').textContent=catalogue.demo?t('Configurateur de démonstration · Fabrication après prise de mesures','تجربة · الصناعة من بعد القياس'):'';
  $('.skip').textContent=t('Aller au contenu','دوز للمحتوى');
  const nav={configure:t('Configurateur','صايب المشروع'),gallery:t('Réalisations','أمثلة الخدمة'),trade:t('Espace pro','فضاء المهنيين'),studio:t('Atelier','الورشة')};
  for(const a of $$('[data-nav]')){
    a.textContent=nav[a.dataset.nav];
    a.hidden=!!catalogue.preview && ['studio','trade'].includes(a.dataset.nav);
    a.classList.toggle('current',a.dataset.nav===(studio?'studio':trade?'trade':location.hash==='#gallery'?'gallery':'configure'));
  }
}

const selector = (group,value,label,symbol,active,css='family') =>
  button(group,label,symbol,css,'data-value="'+value+'" aria-pressed="'+(active===value)+'"');
const title = (eyebrow,heading,description) => '<div class="intro"><div><div class="overline">'+eyebrow+'</div><h1>'+heading+'</h1><p>'+description+'</p></div>'+(catalogue.demo?'<span class="demo">'+t('Mode démo','وضع التجربة')+'</span>':'')+'</div>';
const cm = (key,label,value) => '<label class="field"><span>'+label+'</span><span class="unit"><input class="plain-number" name="'+key+'" inputmode="decimal" value="'+escape(value/10)+'"><i>cm</i></span></label>';
const info = () => t('La profondeur et l’ajustement restent approximatifs. Les mesures se font sur place.','العُمق والتطابق غير تقريبيين. القياس كيدار فالبلاصة.');
function bootConfig() {
  const slug=path.startsWith('/i/')?path.split('/').pop():null;
  if(slug && slug!==draft.source) {
    const item=catalogue.installations.find(x=>x.slug===slug && !x.archived);
    if(item) draft={lines:[normalizedLine(item.line)],active:0,versions:[],source:slug,nonce:nonce()};
  }
  const code=new URLSearchParams(location.hash.slice(1)).get('config');
  if(code) {
    try {
      const compact=JSON.parse(code);
      const [design,w,h,finish,glass,ornament,side,landing,flights,turns,unknown,source,grade]=compact;
      draft={lines:[normalizedLine({...initialLine(design),w,h,finish,glass,ornament,side,landing,flights,turns,unknown,grade})],active:0,versions:[],source:catalogue.installations.some(i=>i.slug===source&&!i.archived)?source:'',nonce:nonce()};
      history.replaceState(null,'',location.pathname+location.search);
    } catch {}
  }
  persist();
}
function viewer() {
  const l=line(), d=designs[l.design], model=!!d.dimensions;
  return '<div class="visual"><canvas id="model" width="900" height="590" tabindex="0" role="img" aria-label="'+t('Modèle rotatif. Utilisez les flèches pour tourner.','موديل كيدور. استعمل السهام باش تدوّر.')+'"></canvas><div class="visual-tag"><i></i>'+t('APERÇU INTERACTIF','معاينة تفاعلية')+'</div>'+
  (model?'<div class="views" aria-label="'+t('Vues du modèle','زوايا الموديل')+'">'+[['orbit',t('3D','3D')],['front',t('Face','قدّام')],['side',t('Profil','جنب')]].map(([key,label])=>selector('view',key,label,'',view.mode,'')).join('')+'</div>':'')+
  '<div class="visual-label"><strong>'+pick(d.name)+'</strong><small>'+pick(d.type)+(model?' <bdi>· '+l.w/10+' × '+l.h/10+' cm</bdi>':'')+'</small></div>'+
  (model?'<div class="view-tools">'+[['rotate',t('Tourner','دوّر'),'rotate'],['in',t('Agrandir','كبّر'),'plus'],['out',t('Réduire','صغّر'),'minus'],['reset',t('Réinitialiser la vue','رجّع الزاوية'),'reset']].map(([act,label,symbol])=>button(act,'',symbol,'icon-btn','aria-label="'+label+'" title="'+label+'"')).join('')+'</div>':'')+'</div>'+
  '<div class="visual-note">'+button('placement',t('Voir chez moi en AR','شوفو عندك بالواقع المعزز'),'camera','button dark',model?'':'disabled')+button('compare',t('Comparer','قارن'),'compare','secondary',model?'':'disabled')+
  '<span class="tiny">'+t('Dimensions indicatives · Vue de conception','قياسات تقريبية · معاينة ديال التصميم')+'</span></div>';
}
function gradeOptions(selected) {
  return '<div class="grade-options">'+gradeFamilies.map(family=>'<div class="grade-option"><strong>'+pick(family.title)+'</strong><p>'+pick(family.description)+'</p><div class="grade-chips">'+
    family.grades.map(grade=>button('grade','<bdi>'+grade+'</bdi>','','secondary','data-value="'+grade+'" aria-label="Inox '+grade+'" aria-pressed="'+(selected===grade)+'"')).join('')+'</div></div>').join('')+'</div>';
}
const finishPhoto = item => '<img src="'+item.image+'" alt="'+escape(pick(item.alt))+'" width="640" height="380" loading="lazy" decoding="async">';
function finishOptions(line, approval, unavailable) {
  const choices=Object.entries(finishes).filter(([key])=>line.design!=='laser' || key!=='graphite').map(([key,arr])=>{
    const item=finishCards[key], blocked=approval?.enabled && !approval.finishes.includes(key);
    return button('finish',(item.image?finishPhoto(item):'<i style="background:'+arr[2]+'"></i>')+
      '<span class="finish-copy"><strong>'+pick(arr)+'</strong><small>'+pick(item.description)+'</small></span>','','finish texture-option'+(item.image?'':' finish-graphite'),
      'data-value="'+key+'" aria-pressed="'+(key===line.finish)+'" '+(blocked?'disabled title="'+unavailable+'" aria-describedby="choice-help"':''));
  }).join('');
  return '<div class="texture-options">'+choices+'</div>';
}
function laserOption(current) {
  const label=t('Découpe laser · Panneau décoratif','القطع بالليزر · لوح مزوّق');
  return '<div class="laser-option">'+finishPhoto(laserCard)+'<div class="finish-copy"><strong>'+label+'</strong><p>'+pick(laserCard.description)+'</p>'+
    (current==='laser'?'':button('design',t('Essayer ce panneau','جرّب هاد اللوح'),'arrow','secondary','data-value="laser"'))+'</div></div>';
}
function configurator() {
  const l=line(), family=familyOf(l.design), d=designs[l.design], w=family==='window' || family==='door';
  const approval=catalogue.products?.[l.design], unavailable=t('Variante à valider par l’atelier.','خاص الورشة تأكد هاد الاختيار.');
  const opening=w || l.design==='laser';
  const available=Object.keys(designs).filter(key=>familyOf(key)===family);
  const fieldset=(label,body)=>'<fieldset class="line-section"><legend>'+label+'</legend>'+body+'</fieldset>';
  return '<section class="card configure-card"><div class="card-body"><div class="card-heading"><div><h2>'+t('Votre configuration','التصميم ديالك')+'</h2><p>'+t('Personnalisez chaque ouverture de votre projet.','بدّل كل فتحة فالمشروع ديالك.')+'</p></div>'+icon('box')+'</div>'+
  (draft.lines.length>1?'<div class="room-tabs" aria-label="'+t('Pièces','البيوت')+'">'+draft.lines.map((item,i)=>selector('room',i,escape(item.room),'',draft.active===i?i:null,'room-tab')).join('')+'</div>':'')+
  '<form id="line-form">'+fieldset(t('Famille de produit','نوع المنتوج'),'<div class="families">'+[['window',t('Fenêtre','شرجم'),'window'],['door',t('Porte','باب'),'door'],['rail',t('Escalier','دروج'),'stairs'],['decor',t('Décoration','ديكور'),'decor']].map(([id,label,svg])=>selector('family',id,label,svg,family)).join('')+'</div>')+
  fieldset(t('Modèle','الموديل'),'<div class="tiles'+(family==='door'?' door-tiles':'')+'">'+available.map(key=>selector('design',key,'<canvas width="245" height="'+(family==='door'?115:71)+'" data-mini="'+key+'" aria-hidden="true"></canvas><span>'+pick(designs[key].name)+'</span>','',l.design,'tile')).join('')+'</div>')+
  fieldset(d.dimensions?t('Dimensions et quantité','القياسات والعدد'):t('Pièce et quantité','البيت والعدد'),'<div class="fields">'+
  (d.dimensions?cm('w',opening?t('Largeur','العرض'):t('Reculement','الطول الأفقي'),l.w)+cm('h',opening?t('Hauteur','العلو'):t('Dénivelé','فرق العلو'),l.h):'')+
  field('quantity',t('Qté','العدد'),l.quantity,'inputmode="numeric" class="plain-number"')+'</div><div class="fields fitting" style="margin-top:7px">'+field('room',t('Nom de la pièce','سمية البيت'),l.room,'maxlength="80"')+
  (w?field('mount-read',t('Fixation','التثبيت'),d.mount==='surface'?t('En applique','من برا'):t('En tableau','وسط الإطار'),'readonly aria-describedby="mount-help"'):'')+'</div>'+
  (w?'<p class="help" id="mount-help">'+t('Fixation prévue pour ce modèle.','التثبيت مناسب لهاد الموديل.')+' '+button('measure',t('Guide de mesure','دليل القياس'),'ruler','quiet')+'</p>':'')+
  (l.design==='rail'?'<div class="fields fitting">'+field('flights',t('Volées','طلعات'),l.flights,'inputmode="numeric"')+cm('landing',t('Longueur du palier','طول البسطة'),l.landing)+select('side',t('Côté','الجهة'),[['left',t('Gauche','ليسار')],['right',t('Droite','ليمين')],['both',t('Deux côtés','جوج جهات')]],l.side)+select('turns',t('Virage','الدورة'),[['none',t('Aucun','بلا')],['left',t('Gauche','ليسار')],['right',t('Droite','ليمين')]],l.turns)+'</div>':'')+
  (d.dimensions?checkbox('unknown',t('Je souhaite faire vérifier les mesures','بغيت الورشة تأكّد القياسات'),l.unknown):'')+
  (!w?'<label class="field"><span>'+t('Description et accès','الوصف وكيفاش نوصلو')+'</span><textarea name="notes" maxlength="1000">'+escape(l.notes)+'</textarea></label>':'')+
  (draft.lines.length>1?field('group',t('Groupe de visite','مجموعة الزيارة'),l.group,'maxlength="30"'):'')
  )+fieldset(t('Nuance d’inox','نوع الاينوكس'),gradeOptions(l.grade ?? '304'))+
  fieldset(t('Finitions de surface','الفينيصيون ديال السطح'),finishOptions(l,approval,unavailable)+
  (['glass','rail'].includes(l.design)?'<label class="field">'+t('Verre trempé','الزاج المقسّح')+'<select name="glass" aria-describedby="choice-help">'+
    [...(l.design==='rail'?[['none',t('Inox seul','اينوكس بوحدو')]]:[]),['clear',t('Transparent','شفاف')],['frosted',t('Dépoli','مغبّش')]].map(([key,label])=>'<option value="'+key+'" '+(key===l.glass?'selected':'')+' '+(approval?.enabled && key!=='none' && !approval.glass.includes(key)?'disabled':'')+'>'+label+'</option>').join('')+'</select></label>':
    l.design==='frame'?checkbox('ornament',t('Motif central','الزواق فالوسط'),l.ornament):'')+
    (approval?.enabled && (approval.finishes.length<3 || ['glass','rail'].includes(l.design) && approval.glass.length<2)?'<p class="help" id="choice-help">'+unavailable+'</p>':''))+
  fieldset(t('Panneaux décoratifs','ألواح ديكور'),laserOption(l.design))+
  '</form><p class="status error" id="line-error" role="status"></p><div class="room-management">'+button('duplicate',t('Dupliquer la pièce','نسخ البيت'),'plus','quiet')+
  (draft.lines.length>1?button('remove',t('Retirer la pièce','حيّد البيت'),'close','quiet'):'')+'</div></div></section>';
}
function renderEstimate() {
  const node=$('#estimate');
  if(!node) return;
  if(catalogue.preview){
    node.innerHTML='<h2>'+t('Démo client','تجربة للزبون')+'</h2><p class="help">'+t('Ajustez les dimensions et ouvrez l’aperçu AR sur votre téléphone.','بدّل القياسات وحلّ المعاينة فالتيليفون ديالك.')+'</p>';
    return;
  }
  const el=quote;
  node.innerHTML='<div class="estimate-top"><div><h2>'+t('Estimation du projet','التقدير ديال المشروع')+'</h2><small class="tiny">'+(calculating?t('Calcul en cours…','الحساب كيتوجد…'):t('Prix indicatif en dirhams','ثمن تقريبي بالدرهم'))+'</small></div><strong class="price" dir="ltr">'+(el && el.lines.some(i=>i.amount!==null)?money(el.total):'···')+'</strong></div>'+
  (oldPrice!==null && el?'<p class="flash">'+t('Tarif actualisé','التسعيرة تبدلات')+' <bdi>'+money(oldPrice)+' → '+money(el.total)+'</bdi></p>':'')+
  (el?'<details><summary>'+t('Détail de l’estimation','تفاصيل التقدير')+'</summary>'+el.lines.map(i=>'<div>'+escape(i.line.room)+' · '+i.line.quantity+' × '+escape(pick(i.label))+' · <bdi>Inox '+escape(i.line.grade)+'</bdi> · <bdi>'+ (i.reason?escape(stateName(i.reason)):money(i.amount))+'</bdi></div>').join('')+rows(el)+'</details>':'')+
  (el?.review?'<p class="status">'+el.review+' '+t('à chiffrer par l’atelier','خاص الورشة تعطي فيه الثمن')+'</p>':'')+
  (quoteError?'<p class="status error" role="status">'+escape(quoteError)+'</p>'+button('retry',t('Réessayer','عاود جرّب')):'')+
  button('request',t('Demander un devis','طلب دوفي'),'arrow','button full',el && !calculating?'':'disabled');
}
function gallery() {
  const items=catalogue.installations.filter(item=>!item.archived);
  if(!items.length) return '';
  const cards=entries=>'<div class="gallery-cards">'+entries.map(item=>'<a class="gallery-link card" href="/i/'+item.slug+'">'+
    (item.photo?'<img src="'+escape(item.photo)+'" alt="" loading="lazy">':'<canvas width="490" height="245" data-install="'+item.slug+'" aria-hidden="true"></canvas>')+
    '<div><strong>'+escape(item.demo?pick(designs[item.line.design].name):item.title)+'</strong><span class="tiny">'+(item.demo?t('Modèle démo','موديل تجريبي'):t('Personnaliser','بدّل'))+' '+icon('arrow')+'</span></div></a>').join('')+'</div>';
  const groups=[['window',t('Fenêtres','الشراجم')],['door',t('Portes','البيبان')],['rail',t('Escaliers','الدروج')],['decor',t('Décoration','ديكور')]];
  return '<section class="gallery" id="gallery"><h2>'+t('Réalisations et modèles','أمثلة وموديلات')+'</h2>'+groups.map(([key,label])=>{
    const entries=items.filter(item=>familyOf(item.line.design)===key);
    return entries.length?'<div class="gallery-group"><h3>'+label+'</h3>'+cards(entries)+'</div>':'';
  }).join('')+'</section>';
}
function render() {
  chrome();
  if(studio || trade || shared) {
    import('./workspace.mjs').then(module=>{workspaceModule=module;module.renderWorkspace(main, {studio,trade,shared,catalogue,title});});
    return;
  }
  const listed=path.startsWith('/i/') && catalogue.installations.find(item=>item.slug===path.split('/').pop());
  main.innerHTML=title(t('CONFIGURATEUR SUR MESURE','كونفيگيراتور على القياس'),t('L’inox à vos mesures.','الاينوكس على قياسك.'),t('Visualisez vos fenêtres, portes et garde-corps sur mesure.','شوف الشراجم والبيبان والحواجز على قياسك.'))+
  (listed?.archived?'<p class="flash">'+t('Cette réalisation est archivée. Découvrez les modèles actuels.','هاد الخدمة تحفظات فالأرشيف. شوف الموديلات الحالية.')+'</p>':listed?.photo?'<div class="card card-body toolbar"><img class="preview-img" src="'+escape(listed.photo)+'" alt=""><div><h2>'+escape(listed.title)+'</h2>'+button('customize',t('Personnaliser ce modèle','بدّل هاد الموديل'),'arrow','button')+'</div></div>':'')+
  '<div class="workspace"><section class="visual-stack" aria-label="'+t('Aperçu','المعاينة')+'">'+viewer()+'</section><div class="configuration">'+configurator()+'</div><section class="card estimate"><div class="card-body" id="estimate"></div></section></div>'+gallery();
  renderEstimate();
  for(const c of $$('[data-mini]')) draw(c,initialLine(c.dataset.mini),{mini:true,spacing:catalogue.spacing});
  for(const c of $$('[data-install]')){const i=catalogue.installations.find(v=>v.slug===c.dataset.install);draw(c,i.line,{mini:true,spacing:i.spacing});}
  redraw(); connectCanvas();
}
function redraw() {
  const canvas=$('#model');
  if(!canvas) return;
  const l=line(), label=$('.visual-label small');
  label.innerHTML=pick(designs[l.design].type)+(designs[l.design].dimensions?' <bdi>· '+l.w/10+' × '+l.h/10+' cm</bdi>':'');
  draw(canvas,l,{...view,spacing:spacing(),measure:true});
  for(const el of $$('[data-act=view]')) el.setAttribute('aria-pressed',String(el.dataset.value===view.mode));
}
function connectCanvas() {
  const canvas=$('#model'); if(!canvas) return;
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(!drag) return;
    view={...view,mode:'orbit',angle:view.angle+(e.clientX-drag[0])*.012,tilt:Math.max(-1,Math.min(1,view.tilt+(e.clientY-drag[1])*.01))};
    drag=[e.clientX,e.clientY];redraw();
  });
  for(const type of ['pointerup','pointercancel']) canvas.addEventListener(type,()=>drag=null);
  canvas.addEventListener('keydown',e=>{
    const shifts={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};
    if(!shifts[e.key]) return;
    e.preventDefault();view.mode='orbit';view.angle+=shifts[e.key][0];view.tilt+=shifts[e.key][1];redraw();
  });
}
async function price() {
  const request=++inFlight;
  calculating=true;renderEstimate();
  try {
    const result=await api('estimate',{lines:draft.lines,source:draft.source});
    if(request!==inFlight) return;
    const previous=load('inox-last-estimate',null);
    oldPrice=previous && previous.book!==result.book && previous.total!==result.total?previous.total:oldPrice;
    catalogue.spacing=result.spacing;
    quote=result; quoteError='';calculating=false;
    save('inox-last-estimate',{book:result.book,total:result.total});
    renderEstimate();redraw();
  } catch(error) {
    if(request!==inFlight) return;
    quote=null;quoteError=errorText(error.message);calculating=false;renderEstimate();
  }
}
function updateField(el) {
  const {name}=el; if(!name || name==='mount-read') return;
  let value=el.type==='checkbox'?el.checked:el.value;
  if(['w','h','landing','quantity','flights'].includes(name)){
    const cmField=['w','h','landing'].includes(name);
    const num=decimal(value);
    value=cmField?Math.round(num*10):num;
    const limits={w:[100,10000],h:[100,10000],landing:[0,4000],quantity:[1,99],flights:[1,12]};
    if(!Number.isInteger(value)||value<limits[name][0]||value>limits[name][1]){
      el.setAttribute('aria-invalid','true');
      notice($('#line-error'),errorText('configuration'),true);return;
    }
  }
  el.removeAttribute('aria-invalid');notice($('#line-error'),'');
  if(line()[name]===value) return;
  line()[name]=value; persist(); redraw();price();
  if(name==='room') { const tab=$('[data-act=room][aria-pressed=true]');if(tab)tab.textContent=value; }
}
function switchDesign(design) {
  const prior=line(), next=initialLine(design,prior.room);
  if(familyOf(prior.design)===familyOf(design)) {next.w=prior.w;next.h=prior.h;next.unknown=prior.unknown;}
  const finish=design==='laser' && prior.finish==='graphite'?next.finish:prior.finish;
  draft.lines[draft.active]={...next,quantity:prior.quantity,grade:prior.grade ?? next.grade,finish,group:prior.group,notes:prior.notes};
}
function openMeasure() {
  modal(t('Mesurer une ouverture','قياس الفتحة'),'<div class="measure-diagram" aria-hidden="true"><span>↔ cm<br>↕ cm</span></div><ol><li>'+t('Mesurez la largeur intérieure en haut, au milieu et en bas.','قيس العرض من الداخل الفوق، فالوسط والتحت.')+'</li><li>'+t('Mesurez la hauteur intérieure à gauche et à droite.','قيس العلو من الداخل فاليسار وفاليمين.')+'</li><li>'+t('Saisissez les plus petites valeurs en centimètres. L’atelier confirmera les dimensions sur place.','دخل أصغر القياسات بالسنتيمتر. الورشة غادي تأكدهم فالبلاصة.')+'</li></ol>');
}
async function compare() {
  const current=line();
  draft.versions=draft.versions.filter(v=>v.w===current.w && v.h===current.h && v.room===current.room);
  const v=draft.versions;
  const dialog=modal(t('Comparer les versions','قارن الموديلات'),'<p>'+t('Enregistrez deux variantes de la même pièce pour comparer le rendu et le prix.','سجّل جوج نسخ ديال نفس البيت باش تقارن الشكل والثمن.')+'</p><div class="comparison">'+[0,1].map(i=>'<div class="stack"><strong>'+t('Version','النسخة')+' '+(i+1)+'</strong>'+(v[i]?'<div class="visual"><canvas width="450" height="300" data-compare="'+i+'"></canvas></div><p>'+pick(designs[v[i].design].name)+' · '+pick(finishes[v[i].finish])+'</p>':'<p class="tiny">'+t('Emplacement libre','بلاصة خاوية')+'</p>')+button('save-version',t('Enregistrer la version actuelle','سجّل النسخة الحالية'),'plus','secondary','data-value="'+i+'"')+(v[i]?button('use-version',t('Choisir cette version','اختار هاد النسخة'),'check','quiet','data-value="'+i+'"'):'')+'</div>').join('')+'</div><p role="status" id="comparison-price"></p>');
  for(const c of $$('[data-compare]',dialog)) draw(c,v[Number(c.dataset.compare)],{mini:true,spacing:catalogue.spacing});
  if(v[0] && v[1]){
    try {
      const result=await api('estimate',{lines:v.map(item=>({...item,quantity:current.quantity})),source:draft.source});
      for(const c of $$('[data-compare]',dialog)) {
        const compared=result.lines[Number(c.dataset.compare)];
        draw(c,compared.line,{mini:true,spacing:compared.spacing});
      }
      if(result.lines.some(item=>item.amount===null)) return notice($('#comparison-price'),t('Prix à confirmer par l’atelier.','الورشة غادي تأكد الثمن.'));
      const delta=result.lines[1].amount-result.lines[0].amount;
      const display=n=>(n>0?'+':'')+money(n);
      notice($('#comparison-price'),t('Écart B − A','الفرق ٢ − ١')+' · '+display(Math.round(delta/current.quantity))+' / '+t('unité','الوحدة')+' · '+display(delta)+' / '+current.quantity+' '+t('unités','وحدات'));
    }catch(error){if($('#comparison-price'))notice($('#comparison-price'),errorText(error.message),true);}
  }
}

function requestForm() {
  if ($('[aria-invalid=true]',main)) return $('[aria-invalid=true]',main).focus();
  const setting=catalogue.policy;
  const dialog=modal(t('Envoyer votre projet','صيفط المشروع ديالك'),'<p>'+t('L’atelier recevra les pièces et votre moyen de contact.','الورشة غادي توصلها لائحة البيوت وطريقة الاتصال.')+'</p><form id="request-form" class="stack">'+
    field('name',t('Votre nom','السّمية ديالك'),'','required maxlength="120" autocomplete="name"')+field('area',t('Quartier','الحي'),'','required maxlength="120"')+
    select('method',t('Contact préféré','طريقة الاتصال'),[['whatsapp','WhatsApp'],['phone',t('Téléphone','التليفون')],['email',t('E-mail','الإيميل')]],'whatsapp')+
    field('phone',t('Téléphone ou e-mail','التليفون ولا الإيميل'),'','required maxlength="50"')+
    (setting.zones.length?checkbox('visit',t('Demander une visite de mesure','طلب زيارة ديال القياس'))+'<p class="help">'+t('Visite','الزيارة')+' <bdi>'+money(setting.fee)+'</bdi> · '+(setting.credit?t('Montant encaissé déduit après visite et acceptation.','المبلغ المخلّص كيتنقص من بعد الزيارة وقبول الدوفي.'):t('Frais de mesure distincts.','مصاريف القياس بوحدها.'))+'</p><div id="visit-zone" hidden>'+select('zone',t('Zone desservie','المنطقة'),setting.zones.map(zone=>[zone,zone]),'')+'</div>':'')+
    '<label class="field">'+t('Joindre des photos de référence (3 au maximum)','زيد حتى لـ ٣ تصاور مرجعية')+'<input type="file" name="image" multiple accept="image/jpeg,image/png,image/webp"></label>'+
    (uploaded?checkbox('use-preview',t('Joindre l’aperçu photo enregistré','زيد المعاينة اللي سجّلتي')):'')+checkbox('consent',t('J’autorise l’atelier à voir la photo sélectionnée','كنوافق الورشة تشوف التصويرة اللي ختاريت'))+
    '<p role="status" class="status"></p><button class="button full" type="submit">'+t('Enregistrer et obtenir ma référence','سجّل وخد الرقم ديال الطلب')+'</button></form>');
  const form=$('#request-form',dialog);
  form.addEventListener('change',()=>{if(form.elements.visit)$('#visit-zone').hidden=!form.elements.visit.checked;});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    formTask(form,async()=>{
      const data=values(form), files=[...form.elements.image.files], consent=form.elements.consent.checked;
      const attachPreview=!!data['use-preview'] && !!uploaded;
      if(files.length+Number(attachPreview)>3 || ((files.length || attachPreview) && !consent)) throw Error('upload');
      const images=await Promise.all(files.map(dataURL));
      if(attachPreview)images.push(uploaded);
      delete data.image;
      const rec=await api('submit',{...data,lines:draft.lines,specs:draft.versions.filter(Boolean),source:draft.source,nonce:draft.nonce,lang:lang(),images,consent,visit:!!data.visit});
      save('inox-receipt-'+rec.read,rec);
      draft.nonce=nonce();persist();
      const link=location.origin+'/q/'+rec.read;
      const summary=draft.lines.map(item=>item.quantity+'× '+item.room+' '+item.w/10+'×'+item.h/10+' cm').join(', ');
      copied=t('Bonjour, voici mon projet Yassine Inox','سلام، هادا هو المشروع ديالي عند ياسين اينوكس')+' '+rec.ref+'\n'+summary+'\n'+link;
      modal(t('Votre demande est enregistrée','الطلب ديالك تسجّل'),'<p>'+t('Référence','رقم الطلب')+' <strong dir="ltr">'+escape(rec.ref)+'</strong></p><p>'+t('Le projet est arrivé à l’atelier. Conservez ce lien pour retrouver votre devis.','المشروع وصل للورشة. احتافظ بهاد الرابط باش تلقى الدوفي.')+'</p><a class="button dark" href="/q/'+rec.read+'">'+t('Ouvrir le récapitulatif','حلّ ملخّص الطلب')+'</a>'+
      (catalogue.whatsapp?'<a class="button" href="https://wa.me/'+catalogue.whatsapp+'?text='+encodeURIComponent(copied)+'" target="_blank" rel="noopener noreferrer">'+t('Ouvrir WhatsApp','حلّ واتساب')+'</a>':'')+
      button('copy',t('Copier le résumé','نسخ الملخّص'))+'<textarea class="entry" id="copy-text" readonly>'+escape(copied)+'</textarea><p role="status" id="copy-message"></p>');
    });
  });
}

function shareConfiguration(l) {
  const packed=[l.design,l.w,l.h,l.finish,l.glass,l.ornament,l.side,l.landing,l.flights,l.turns,l.unknown,draft.source];
  if(l.grade && l.grade!=='304') packed.push(l.grade);
  return location.origin+'/#'+new URLSearchParams({config:JSON.stringify(packed)});
}
function openPlacement() {
  const l=line();
  const link=shareConfiguration(l);
  const { design,w,h,finish,glass,ornament,side,landing }=l;
  const asset='?'+new URLSearchParams({config:JSON.stringify({design,w,h,finish,glass,ornament,side,landing}),source:draft.source});
  const onPhone=navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints>1);
  const secure=window.isSecureContext;
  const quickLook=secure && document.createElement('a').relList.supports('ar');
  const android=secure && /Android/i.test(navigator.userAgent)
    ? androidViewer(location.origin+'/asset.glb'+asset,link+'&place=photo',pick(designs[design].name)) : '';
  const arLabel=t('Ouvrir la caméra AR','حلّ كاميرا الواقع المعزز');
  const guidance=!secure
    ? t('La caméra AR nécessite un lien HTTPS. Utilisez le mode photo sur ce lien local.','كاميرا الواقع المعزز خاصها رابط HTTPS. استعمل وضع التصويرة فهاد الرابط المحلي.')
    : t('Ouvrez le lien dans Safari sur iPhone ou Chrome sur Android. Pointez la caméra vers une surface verticale.','حلّ الرابط فـ Safari فـ iPhone ولا Chrome فـ Android ووجّه الكاميرا للحايط.');
  const dialog=modal(t('Voir chez moi','شوفو عندك'),'<p>'+info()+'</p><div class="toolbar">'+button('photo',t('Mode photo','وضع التصويرة'),'camera','button dark')+
    (quickLook?'<a class="secondary ar-link" data-label="'+arLabel+'" rel="ar" href="/asset.usdz'+escape(asset)+'#allowsContentScaling=0"><img alt="'+arLabel+'" src="/ar-icon.svg" width="18" height="18"></a>':'')+
    (android?'<a id="native-ar" class="secondary" href="'+escape(android)+'">'+icon('box')+arLabel+'</a>':'')+
    '<span id="ar-control"></span></div><p role="status" id="ar-status" class="tiny">'+guidance+'</p>'+
    (onPhone?'':'<details><summary>'+t('Ouvrir cette configuration sur un téléphone','حلّ هاد التصميم فالتيليفون')+'</summary><img class="qr" alt="'+t('QR code de cette configuration','كود QR ديال هاد التصميم')+'" width="165" height="165" src="/qr?url='+encodeURIComponent(link)+'"><textarea id="copy-text" class="entry" readonly>'+escape(link)+'</textarea>'+button('copy',t('Copier le lien','نسخ الرابط'))+'<p role="status" id="copy-message"></p></details>'));
  copied=link;
  if (secure && navigator.xr) navigator.xr.isSessionSupported('immersive-ar').then(async supported=>{
    if(supported && $('#ar-control',dialog)) {
      await import('./xr.mjs');
      const control=$('#ar-control',dialog);
      if(control){
        const native=$('#native-ar',dialog);
        if(native)native.hidden=true;
        control.innerHTML=button('live-ar',arLabel,'box');
      }
    }
  }).catch(()=>{});
}
function openPhoto() {
  const l=structuredClone(line());
  photoView={l,image:null,corners:[],drag:null,spacing:spacing()};
  const dialog=modal(t('Aperçu sur votre photo','المعاينة فالتصويرة ديالك'),'<p>'+info()+'</p><label class="field">'+t('Prendre ou choisir une photo','صوّر ولا اختار تصويرة')+'<input id="photo-file" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    (/Android|iPad|iPhone/i.test(navigator.userAgent)?'<label class="field">'+t('Utiliser l’appareil photo','استعمل الكاميرا')+'<input id="photo-capture" type="file" accept="image/*" capture="environment"></label>':'')+
    '<p id="photo-instructions" class="tiny">'+t('Marquez les coins dans cet ordre : haut gauche, haut droite, bas droite, bas gauche.','عيّن الزوايا بالترتيب: الفوق ليسار، الفوق ليمين، التحت ليمين، التحت ليسار.')+'</p>'+
    '<div class="photo-stage" id="photo-stage" hidden><canvas id="photo-canvas" aria-label="'+t('Photo et aperçu de l’ouverture','التصويرة ومعاينة الفتحة')+'"></canvas><div id="points"></div></div><div id="photo-nudges" class="fields fitting"></div>'+
    '<div class="toolbar">'+button('photo-reset',t('Réinitialiser les coins','رجّع الزوايا'),'reset')+button('photo-save',t('Enregistrer l’aperçu','سجّل المعاينة'),'check','button','disabled')+button('photo-download',t('Télécharger','حمّل'),'','secondary','disabled')+'</div><p role="status" id="photo-status"></p>');
  const canvas=$('#photo-canvas',dialog);
  const at=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.x)*canvas.width/r.width,(e.clientY-r.y)*canvas.height/r.height];};
  const setPhoto=async e=>{
    try {
      const value=await dataURL(e.target.files[0]); const image=new Image();image.src=value;await image.decode();
      photoView.image=image;photoView.corners=[];
      const scale=Math.min(1,1000/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
      $('#photo-stage').hidden=false;paintPhoto();
    } catch(error) {notice($('#photo-status'),errorText(error.message),true);}
  };
  $('#photo-file',dialog).addEventListener('change',setPhoto);
  $('#photo-capture',dialog)?.addEventListener('change',setPhoto);
  canvas.addEventListener('pointerdown',e=>{
    const p=at(e), v=photoView;
    if(v.corners.length<4) v.corners.push(p);
    else {
      v.drag=v.corners.reduce((best,point,i)=>Math.hypot(point[0]-p[0],point[1]-p[1])<Math.hypot(v.corners[best][0]-p[0],v.corners[best][1]-p[1])?i:best,0);
      canvas.setPointerCapture(e.pointerId);
    }
    paintPhoto();
  });
  canvas.addEventListener('pointermove',e=>{
    if(photoView.drag===null)return;
    const [x,y]=at(e);photoView.corners[photoView.drag]=[Math.max(0,Math.min(canvas.width,x)),Math.max(0,Math.min(canvas.height,y))];paintPhoto();
  });
  for(const type of ['pointerup','pointercancel']) canvas.addEventListener(type,()=>photoView.drag=null);
}
function validCorners(points) {
  if(points.length!==4) return false;
  const turns=points.map((a,i)=>{const b=points[(i+1)%4],c=points[(i+2)%4];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);});
  return turns.every(turn=>turn>10);
}
function paintPhoto() {
  const {l,image,corners}=photoView, canvas=$('#photo-canvas');
  if(!image || !canvas) return;
  const valid=validCorners(corners);
  draw(canvas,l,{photo:image,corners:valid?corners:null,spacing:photoView.spacing});
  $('#points').innerHTML=corners.map(([x,y],i)=>'<span class="photo-point" style="left:'+x/canvas.width*100+'%;top:'+y/canvas.height*100+'%">'+(i+1)+'</span>').join('');
  for(const name of ['photo-save','photo-download']) $('[data-act='+name+']').disabled=!valid;
  if(corners.length===4 && !valid) notice($('#photo-status'),t('Ajustez les coins sans croiser les bords.','صلّح الزوايا بلا ما يتقاطعو الجوانب.'),true);
  else notice($('#photo-status'),corners.length+'/4');
  const focus=document.activeElement?.dataset?.axis;
  if(!focus) $('#photo-nudges').innerHTML=corners.map(([x,y],i)=>['x','y'].map((axis,j)=>field('corner',t('Coin','الزاوية')+' '+(i+1)+' · '+axis,Math.round(j?y:x),'type="number" min="0" max="'+(j?canvas.height:canvas.width)+'" data-axis="'+j+'" data-corner="'+i+'"')).join('')).join('');
}
const actions = {
  family: value=>switchDesign({window:'frame',door:'losange',rail:'rail',decor:'decor'}[value]), design:switchDesign,
  room:value=>draft.active=Number(value), finish:value=>line().finish=value, grade:value=>line().grade=value,
  duplicate:()=>{
    if(draft.lines.length>=50) return;
    const current=line(), room=t('Pièce','بيت')+' '+(draft.lines.length+1);
    draft.lines.push({...current,room});draft.active=draft.lines.length-1;
  },
  remove:()=>{if(draft.lines.length>1){draft.lines.splice(draft.active,1);draft.active=Math.max(0,draft.active-1);}},
  customize:()=>$('#line-form')?.scrollIntoView({block:'center'})
};
const viewActions={
  view:value=>Object.assign(view,({orbit:{angle:.46,tilt:.13},front:{angle:0,tilt:0},side:{angle:Math.PI/2,tilt:0}})[value],{mode:value}),
  rotate:()=>{view.mode='orbit';view.angle+=.35;},in:()=>view.zoom=Math.min(2,view.zoom+.15),out:()=>view.zoom=Math.max(.55,view.zoom-.15),
  reset:()=>view={angle:.46,tilt:.13,zoom:1,mode:'orbit'}
};
document.addEventListener('click',async e=>{
  const target=e.target.closest('[data-act]');
  if(!target || target.disabled || (studio||trade||shared) && target.dataset.act!=='copy') return;
  const {act,value}=target.dataset;
  if(act in actions){
    actions[act](value);
    if(act!=='customize'){
      persist();render();price();
      if(act==='duplicate' || act==='remove') $('#line-form [name=room]')?.focus();
      else $('[data-act="'+act+'"][data-value="'+value+'"]')?.focus({preventScroll:true});
    }
    return;
  }
  if(act in viewActions){viewActions[act](value);redraw();return;}
  if(act==='copy') {
    const input=$('#copy-text'); if(!input) return;
    try{await copyText(input.value || copied);notice($('#copy-message'),t('Copié.','تنسخ.'));}
    catch{input.focus();input.select();notice($('#copy-message'),t('Le texte est sélectionné. Copiez-le avec votre appareil.','النص تحدّد. نسخو من الجهاز ديالك.'));}return;
  }
  if(act==='measure') openMeasure();
  if(act==='request') requestForm();
  if(act==='retry') price();
  if(act==='compare') compare();
  if(act==='placement') openPlacement();
  if(act==='photo') openPhoto();
  if(act==='photo-reset'){photoView.corners=[];paintPhoto();}
  if(act==='photo-save' || act==='photo-download'){
    uploaded=$('#photo-canvas').toDataURL('image/jpeg',.88);
    if(act==='photo-download'){const a=document.createElement('a');a.href=uploaded;a.download='yassine-inox-apercu.jpg';a.click();}
    notice($('#photo-status'),t('Aperçu enregistré. Vous pouvez le joindre à la demande.','المعاينة تسجلات. تقدر تزيدها فالطلب.'));
  }
  if(act==='save-version'){draft.versions[Number(value)]=structuredClone(line());persist();compare();}
  if(act==='use-version'){
    draft.lines[draft.active]={...draft.versions[Number(value)],quantity:line().quantity};persist();$('#dialog').close();render();price();
  }
  if(act==='live-ar'){
    try{
      const {startAR}=await import('./xr.mjs');
      await startAR(line(),spacing(),text=>{if($('#ar-status'))notice($('#ar-status'),text);});
    }catch{
      const native=$('#native-ar');
      if(native){
        native.hidden=false;
        $('#ar-control').replaceChildren();
        notice($('#ar-status'),t('Le mode interactif est indisponible. Ouvrez la caméra AR ou utilisez le mode photo.','الوضع التفاعلي ما خدمش. حلّ كاميرا الواقع المعزز ولا استعمل التصويرة.'));
      }else{
        openPhoto();
        notice($('#photo-status'),t('Placement indisponible. Utilisez le mode photo.','الوضع المباشر ما خدمش. استعمل التصويرة.'));
      }
    }
  }
});
document.addEventListener('change',e=>{
  if(e.target.closest('#line-form')) updateField(e.target);
  if(e.target.dataset.corner!==undefined && photoView) {
    const max=Number(e.target.max);
    photoView.corners[Number(e.target.dataset.corner)][Number(e.target.dataset.axis)]=Math.max(0,Math.min(max,Number(e.target.value)||0));
    paintPhoto();
  }
});
document.addEventListener('submit',e=>{if(e.target.id==='line-form')e.preventDefault();});
$('#language').addEventListener('click',()=>{
  localStorage.setItem('inox-language',t('ar','fr'));if($('#dialog').open)$('#dialog').close();render();
});
window.addEventListener('hashchange',()=>{
  chrome();
  if(location.hash==='#gallery')$('#gallery')?.scrollIntoView();
  else if(new URLSearchParams(location.hash.slice(1)).get('place')==='photo' && !studio && !trade && !shared){
    bootConfig();render();price();openPhoto();
  }
});
try {catalogue=await api('catalogue');}catch{}
const photoFallback=new URLSearchParams(location.hash.slice(1)).get('place')==='photo';
if(!studio && !trade && !shared) bootConfig();
render();
if(!studio && !trade && !shared) price();
if(photoFallback && !studio && !trade && !shared) openPhoto();
if(location.hash==='#gallery') requestAnimationFrame(()=>$('#gallery')?.scrollIntoView());
