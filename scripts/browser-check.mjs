import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dir=await mkdtemp(join(tmpdir(),'inox-browser-'));
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',DEMO_MODE:'1',PUBLIC_ORIGIN:'',ADMIN_PASSWORD:'atelier-demo',TRADE_ACCOUNTS_JSON:'',DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
let socket;
const debug=process.env.DEVTOOLS_ORIGIN || 'http://127.0.0.1:9331';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try {
  let base;
  for await(const lines of child.stdout){
    const port=/Yassine Inox (\d+)/.exec(lines.toString())?.[1];
    if(port){base='http://127.0.0.1:'+port;break;}
  }
  assert(base);
  const tab=await fetch(debug+'/json/new?about:blank',{method:'PUT'}).then(r=>r.json());
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  await once(socket,'open');
  let seq=0;
  const pending=new Map(), exceptions=[];
  socket.addEventListener('message',({data})=>{
    const msg=JSON.parse(data);
    if(msg.method==='Runtime.exceptionThrown')exceptions.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if(!msg.id)return;
    const callbacks=pending.get(msg.id);pending.delete(msg.id);
    if(msg.error)callbacks[1](Error(msg.error.message));else callbacks[0](msg.result);
  });
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;pending.set(id,[resolve,reject]);socket.send(JSON.stringify({id,method,params}));
  });
  const inspect=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result.value;
  const until=async expression=>{
    for(let n=0;n<65;n++){const result=await inspect(expression);if(result)return result;await delay(75);}
    throw Error('Timed out: '+expression+'; '+(await inspect('document.querySelector("#main")?.innerText?.slice(0,500)')));
  };
  const css=s=>JSON.stringify(s);
  const query=s=>'document.querySelector('+css(s)+')';
  const getNode=async selector=>{
    await until('!!'+query(selector));
    const {root}=await send('DOM.getDocument');
    return (await send('DOM.querySelector',{nodeId:root.nodeId,selector})).nodeId;
  };
  const clickAt=async (x,y)=>{
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
  };
  const click=async selector=>{
    await send('DOM.scrollIntoViewIfNeeded',{nodeId:await getNode(selector)});
    const [x,y]=await inspect('(()=>{const r='+query(selector)+'.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
    await clickAt(x,y);
  };
  const key=async (value,options={})=>{
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:value,...options});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:value,...options});
  };
  const type=async (selector,text)=>{
    await click(selector);
    await key('a',{code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});
    await send('Input.insertText',{text});
    await key('Tab',{code:'Tab',windowsVirtualKeyCode:9});
  };
  const view=async (width,height,mobile)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  const noOverflow=()=>until('document.documentElement.scrollWidth <= innerWidth');
  await send('Runtime.enable');
  await send('Page.enable');
  await view(1440,1000,false);
  await send('Page.navigate',{url:base+'/i/horizon'});
  await until('document.querySelector(".price")?.textContent.includes("DH") || document.querySelector(".price")?.textContent.includes("MAD")');
  await noOverflow();
  const snapshot=async name=>{
    if (!process.env.INOX_BROWSER_OUTPUT)return;
    const result=await send('Page.captureScreenshot',{format:'png'});
    await writeFile(join(process.env.INOX_BROWSER_OUTPUT,name+'.png'),Buffer.from(result.data,'base64'));
  };
  await snapshot('inox-desktop');
  await view(390,844,true);
  await noOverflow();
  await click('[data-act=grade][data-value="316L"]');
  await until(query('[data-act=grade][data-value="316L"]')+'.getAttribute("aria-pressed")==="true"');
  await send('DOM.scrollIntoViewIfNeeded',{nodeId:await getNode('.texture-options')});
  await until('Array.from(document.querySelectorAll(".texture-options img, .laser-option img")).filter(img=>img.complete && img.naturalWidth>0).length===3');
  await noOverflow();
  await snapshot('inox-materials-mobile');
  await click('.laser-option [data-value=laser]');
  await until(query('.visual-label strong')+'.textContent.includes("laser")');
  await until(query('[data-act=grade][data-value="316L"]')+'.getAttribute("aria-pressed")==="true"');
  await click('[data-act=placement]');
  await until(query('#copy-text')+'.value.includes("316L")');
  await key('Escape',{code:'Escape',windowsVirtualKeyCode:27});
  await click('[data-act=family][data-value=door]');
  await until('document.querySelectorAll(".door-tiles [data-mini]").length===11');
  await click('[data-act=design][data-value=constelle]');
  await until(query('.visual-label strong')+'.textContent==="Constelle"');
  await type('#line-form [name=h]','220');
  await until(query('.visual-label small')+'.textContent.includes("220")');
  await noOverflow();
  await snapshot('inox-door-mobile');
  await click('[data-act=placement]');
  await until('!!'+query('#dialog [data-act=photo]'));
  await key('Escape',{code:'Escape',windowsVirtualKeyCode:27});
  await send('Page.navigate',{url:base+'/i/angle'});
  await until(query('.visual-label strong')+'?.textContent==="Angle"');
  await send('Page.navigate',{url:base+'/i/horizon'});
  await until(query('.visual-label strong')+'?.textContent==="Horizon"');
  await click('[data-act=duplicate]');
  await type('#line-form [name=room]','Chambre');
  await click('[data-act=design][data-value=bow]');
  await click('[data-act=view][data-value=side]');
  await until(query('[data-act=view][data-value=side]')+'.getAttribute("aria-pressed")==="true"');
  await click('#model');
  await key('ArrowRight',{code:'ArrowRight',windowsVirtualKeyCode:39});
  await until(query('[data-act=view][data-value=orbit]')+'.getAttribute("aria-pressed")==="true"');
  await click('[data-act=compare]');
  await click('[data-act=save-version][data-value="0"]');
  await key('Escape',{code:'Escape',windowsVirtualKeyCode:27});
  await click('[data-act=finish][data-value=polished]');
  await click('[data-act=compare]');
  await click('[data-act=save-version][data-value="1"]');
  await until(query('#comparison-price')+'.textContent.includes("unité")');
  await key('Escape',{code:'Escape',windowsVirtualKeyCode:27});
  await click('#language');
  await until('document.dir==="rtl"');
  await type('#line-form [name=w]','١٢٥٫٥');
  await until(query('.visual-label small')+'.textContent.includes("125.5")');
  await noOverflow();
  await send('Page.reload');
  await until('document.dir==="rtl" && document.querySelector(".visual-label small")?.textContent.includes("125.5")');
  await snapshot('inox-mobile-ar');
  await click('[data-act=placement]');
  await click('#dialog summary');
  await until(query('#dialog .qr')+'.naturalWidth>0');
  await click('[data-act=photo]');
  await send('DOM.setFileInputFiles',{nodeId:await getNode('#photo-file'),files:[resolve('e7c7b580-22fc-4d24-9c82-6bbaf8c1d66b.png')]});
  await until(query('#photo-stage')+'.hidden===false');
  await send('DOM.scrollIntoViewIfNeeded',{nodeId:await getNode('#photo-canvas')});
  const [a,b,w,h]=await inspect('(()=>{const r='+query('#photo-canvas')+'.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()');
  for(const [u,v] of [[.25,.23],[.73,.18],[.73,.66],[.25,.69]])await clickAt(a+w*u,b+h*v);
  await until(query('[data-act=photo-save]')+'.disabled===false');
  await click('[data-act=photo-save]');
  await key('Escape',{code:'Escape',windowsVirtualKeyCode:27});
  await click('[data-act=request]');
  await type('#request-form [name=name]','Test Local');
  await type('#request-form [name=area]','Centre');
  await type('#request-form [name=phone]','0600000000');
  await click('#request-form [name=visit]');
  await click('#request-form [name=use-preview]');
  await click('#request-form [name=consent]');
  await click('#request-form [type=submit]');
  await until('!!'+query('#dialog a[href^="/q/"]'));
  await click('#dialog a[href^="/q/"]');
  await until('!!document.querySelector(".statement table")');
  await noOverflow();
  const pdf=async language=>{
    const result=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true});
    const bytes=Buffer.from(result.data,'base64');assert.equal(bytes.subarray(0,4).toString(),'%PDF');
    if(process.env.INOX_BROWSER_OUTPUT)await writeFile(join(process.env.INOX_BROWSER_OUTPUT,'inox-'+language+'.pdf'),bytes);
  };
  await pdf('darija');
  await click('#language');
  await until('document.dir==="ltr" && document.querySelector(".statement h1")?.textContent.includes("Estimation")');
  await pdf('fr');
  await send('Page.navigate',{url:base+'/atelier'});
  await type('#login [name=password]','atelier-demo');
  await click('#login [type=submit]');
  await until('!!document.querySelector("#project")');
  assert.match(await inspect('document.querySelector("#project").innerText'),/Chambre/);
  await click('[data-act=logout]');
  await send('Page.navigate',{url:base+'/pro'});
  const login=async (name,password)=>{
    await type('#login [name=user]',name);
    await type('#login [name=password]',password);
    await click('#login [type=submit]');
    await until('!!document.querySelector("#trade-new")');
  };
  await login('studio','studio-demo');
  await type('#trade-new [name=title]','Villa Atlas');
  await click('#trade-new [type=submit]');
  await until(query('#project')+'?.textContent.includes("Villa Atlas")');
  await click('[data-act=save-spec]');
  await until(query('#trade-new [name=preset]')+'.options.length===2');
  await click('[data-act=duplicate-pro]');
  await until('document.querySelectorAll("[data-act=project]").length===2');
  await click('[data-act=logout]');
  await login('chantier','chantier-demo');
  assert.equal(await inspect('document.querySelectorAll("[data-act=project]").length'),0);
  assert.deepEqual(exceptions,[]);
  console.log('Browser passed at 1440 and 390 px: direct link, RTL, keyboard view, comparison, photo placement, consent, receipt, both PDFs, workshop inbox and trade duplication/isolation.');
  await fetch(debug+'/json/close/'+tab.id);
}finally{
  socket?.close();
  if(child.exitCode===null && child.signalCode===null){const closed=once(child,'close');child.kill();await closed;}
  await rm(dir,{recursive:true});
}
