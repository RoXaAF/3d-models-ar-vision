export const $ = (selector,root=document) => root.querySelector(selector);
export const $$ = (selector,root=document) => [...root.querySelectorAll(selector)];
export const lang = () => localStorage.getItem('inox-language') === 'ar' ? 'ar' : 'fr';
export const t = (fr,ar) => lang() === 'ar' ? ar : fr;
export const pick = pair => pair[lang() === 'ar' ? 1 : 0];
export const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money = c => new Intl.NumberFormat(t('fr-MA','ar-MA'),{style:'currency',currency:'MAD',maximumFractionDigits:c%100?2:0,minimumFractionDigits:c%100?2:0}).format(c/100);
export const icons = {
  box:'M12 2l9 5v10l-9 5-9-5V7l9-5zM12 12l9-5M12 12v10M12 12L3 7',
  window:'M3 3h18v18H3zM8 3v18m8-18v18M3 12h18',
  door:'M4 21h16M6 21V3h12v18m-4-9h.01',
  stairs:'M3 20h18V4h-5v5h-5v5H6v6m-3-4L16 3',
  decor:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',reset:'M3 12a9 9 0 1 1 3 7M3 5v7h7',
  rotate:'M4 9a8 8 0 0 1 13-4l3 3M20 3v5h-5M20 15a8 8 0 0 1-13 4l-3-3m0 5v-5h5',
  compare:'M12 3v18M3 5h6v14H3zm12 0h6v14h-6z',arrow:'M4 12h15m-6-6 6 6-6 6',close:'M6 6l12 12M18 6 6 18',
  ruler:'M3 15L15 3l6 6L9 21zM7 11l3 3m1-7 3 3m1-7 3 3',check:'M4 12l5 5L20 6'
};
export const icon = name => '<svg class="'+(name==='arrow'?'icon-directional':'')+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
export async function api(path,data) {
  const response=await fetch('/api/'+path,data===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await response.json();
  if (!response.ok) throw Error(result.error || 'server');
  return result;
}
export const errorText = code => pick(({
  login:['Identifiants invalides ou session expirée.','المعلومات ديال الدخول غالطة ولا السّيسيون سالات.'],
  missing:['Ce lien est introuvable ou a été révoqué.','هاد الرابط ما بقاش خدام.'],
  configuration:['Vérifiez les champs et les dimensions.','تأكّد من الخانات والقياسات.'],
  contact:['Vérifiez votre nom, votre quartier et votre contact.','تأكّد من السمية، الحي ومعلومات الاتصال.'],
  stale:['Cette fiche a changé. Rechargez-la avant de réessayer.','هاد الفيشة تبدلات. عاود حلها قبل ما تجرّب.'],
  measurement:['Les mesures sur place doivent être confirmées.','خاص تأكيد القياسات فالبلاصة.'],
  rates:['Prix ou coûts manquants. Vérifiez le barème.','ناقص الثمن ولا التكلفة. شوف لائحة الأثمنة.'],
  margin:['Marge sous le minimum de l’atelier.','الربح ناقص على الحد ديال الورشة.'],
  slot:['Ce créneau est déjà réservé.','هاد الوقت محجوز.'],
  visit:['Vérifiez la date, le créneau et le montant encaissé.','تأكّد من التاريخ، الوقت والمبلغ اللي تخلّص.'],
  zone:['Choisissez une zone desservie.','اختار منطقة اللي كتوصل ليها الورشة.'],
  upload:['Choisissez une image JPEG, PNG ou WebP de moins de 4 Mo.','اختار تصويرة JPEG ولا PNG ولا WebP أقل من 4 ميغا.'],
  expired:['Ce devis a expiré.','هاد الدوفي سالات الصلاحية ديالو.'],
  cost:['Saisissez le coût réel du travail.','دخل التكلفة الحقيقية ديال الخدمة.']
})[code] || ['L’enregistrement a échoué. Réessayez.','ما تسجّلش. عاود جرّب.']);
export const stateName = value => pick(({
  new:['Nouveau','جديد'], issued:['Devis envoyé','الدوفي تصيفط'], accepted:['Accepté','تقبل'], completed:['Terminé','سالا'],
  requested:['Demandée','تطلبت'], confirmed:['Confirmée','تأكدات'], cancelled:['Annulée','تلغات'],
  custom:['Sur étude','خاصّو دراسة'], size:['Hors dimensions tarifées','القياسات خارج التسعيرة'],
  variant:['Variante à valider','خاص تأكيد هاد الاختيار'],
  measurement:['Mesures à confirmer','خاص تأكيد القياسات'], rates:['Tarifs en attente','تسعيرة مازال']
})[value] || ['À confirmer','خاص التأكيد']);
export function modal(title,content) {
  const el=$('#dialog');
  el.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+escape(title)+'</h2><form method="dialog"><button class="quiet" aria-label="'+t('Fermer','سد')+'">'+icon('close')+'</button></form></div><div class="dialog-body">'+content+'</div>';
  if (!el.open) el.showModal();
  return el;
}
export const field = (name,label,value='',attrs='') => '<label class="field"><span>'+label+'</span><input name="'+name+'" value="'+escape(value)+'" '+attrs+'></label>';
export const option = (value,label,selected) => '<option value="'+escape(value)+'" '+(value===selected?'selected':'')+'>'+escape(label)+'</option>';
export const checkbox = (name,label,checked=false) => '<label class="check"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'> '+label+'</label>';
export const select = (name,label,options,current) => '<label class="field"><span>'+label+'</span><select name="'+name+'">'+options.map(([key,value])=>option(key,value,current)).join('')+'</select></label>';
export const button = (action,label,symbol='',css='secondary',extra='') => '<button type="button" class="'+css+'" data-act="'+action+'" '+extra+'>'+ (symbol?icon(symbol):'')+label+'</button>';
export const values = form => Object.fromEntries(new FormData(form));
export const load = (key,fallback) => { try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;} };
export const save = (key,value) => { try {localStorage.setItem(key,JSON.stringify(value));} catch {} };
export const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export const dataURL = file => new Promise((resolve,reject)=>{
  if (!file || file.size>4200000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) { reject(Error('upload')); return; }
  const reader=new FileReader(); reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('upload'));reader.readAsDataURL(file);
});
export const notice = (node,message,error=false) => { node.textContent=message;node.classList.toggle('error',error); };
export async function formTask(form,work) {
  const submit=$('[type=submit]',form), msg=$('[role=status]',form);
  if(submit) submit.disabled=true;
  if(msg) notice(msg,t('Enregistrement…','كيتسجّل…'));
  try { await work(); }
  catch(error) { if(msg) notice(msg,errorText(error.message),true); }
  finally { if(submit) submit.disabled=false; }
}
export function rows(quote) {
  const labels={fabrication:t('Fabrication','الصناعة'),installation:t('Pose','التركيب'),delivery:t('Déplacement','التنقل'),setup:t('Préparation commune','التحضير المشترك'),
    adjustment:t('Ajustement du devis','تعديل الدوفي'),tax:t('Taxe appliquée','الضريبة'),total:t('Total MAD','المجموع بالدرهم')};
  return '<dl class="quote-rows">'+Object.entries(labels).filter(([key])=>key!=='adjustment'||quote.adjustment)
    .map(([key,value])=>'<div><dt>'+value+'</dt><dd dir="ltr">'+money(quote[key] || 0)+'</dd></div>').join('')+'</dl>';
}
export function copyText(value) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(value);
  return Promise.reject(Error('clipboard'));
}
