import { mesh } from './ar.mjs';
import { finishes } from './model.mjs';

const shaderSource = {
  vertex: 'attribute vec3 point; uniform mat4 world,view,projection; varying vec3 pos; void main(){pos=(world*vec4(point,1.)).xyz;gl_Position=projection*view*vec4(pos,1.);}',
  fragment: '#extension GL_OES_standard_derivatives : enable\nprecision mediump float; varying vec3 pos; uniform vec4 color; void main(){vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));float light=.54+.43*abs(dot(n,normalize(vec3(.6,.8,.4)))); gl_FragColor=vec4(color.rgb*light,color.a);}'
};

export async function startAR(line,spacing,notify) {
  const t=(fr,ar)=>document.documentElement.dir==='rtl'?ar:fr;
  const container=document.createElement('div'), canvas=document.createElement('canvas');
  const panel=document.createElement('div'), actions=document.createElement('div'), info=document.createElement('p');
  container.className='xr-overlay';
  panel.className='xr-panel';
  actions.className='xr-actions';
  info.setAttribute('role','status');
  function button(label,parent) {
    const control=document.createElement('button');
    control.type='button';
    control.className='button';
    control.textContent=label;
    parent.append(control);
    return control;
  }
  const done=button(t('Quitter','سد'),container);
  const place=button(t('Placer ici','حطّ هنا'),actions);
  const move=button(t('Déplacer','حرّك'),actions);
  const left=button(t('Tourner à gauche','دوّر لليسار'),actions);
  const right=button(t('Tourner à droite','دوّر لليمين'),actions);
  const lock=button(t('Verrouiller','ثبّت'),actions);
  const cancel=button(t('Annuler','لغي'),actions);
  panel.append(info,actions);
  container.append(panel);
  document.body.append(container);
  const gl=canvas.getContext('webgl',{alpha:true,xrCompatible:true});
  if(!gl || !gl.getExtension('OES_standard_derivatives')) {container.remove();throw Error('unsupported');}
  let session, hit, timer, failed=false, position=null, candidate=null;
  let mode='aim', yaw=0, message;
  const world=new Float32Array(16);
  const scan=t('Pointez le centre de l’écran vers le sol ou un mur.','وجّه وسط الشاشة للأرض ولا للحايط.');
  function refresh() {
    const aiming=mode==='aim', editing=mode==='edit';
    place.hidden=!aiming;
    place.disabled=!candidate;
    cancel.hidden=!aiming || !position;
    move.hidden=left.hidden=right.hidden=!editing;
    lock.hidden=aiming;
    lock.textContent=editing?t('Verrouiller','ثبّت'):t('Déverrouiller','حلّ التثبيت');
    const update=aiming
      ? candidate?t('Surface détectée. Touchez « Placer ici ».','بان السطح. مسّ « حطّ هنا ».'):scan
      : editing?t('Déplacez ou tournez le modèle, puis verrouillez-le.','حرّك ولا دوّر الموديل، ومن بعد ثبّتو.')
      : t('Modèle verrouillé. Déplacez-vous pour le voir sous tous les angles.','الموديل ثابت. دور عليه باش تشوفو من كل جهة.');
    if(update!==message){message=update;info.textContent=update;notify(update);}
  }
  refresh();
  try{
    session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test','dom-overlay'],domOverlay:{root:container}});
    await gl.makeXRCompatible();
    const layer=new XRWebGLLayer(session,gl);
    session.updateRenderState({baseLayer:layer});
    const [local,viewer]=await Promise.all([session.requestReferenceSpace('local'),session.requestReferenceSpace('viewer')]);
    hit=await session.requestHitTestSource({space:viewer});
    const program=gl.createProgram();
    for(const [key,type] of [['vertex',gl.VERTEX_SHADER],['fragment',gl.FRAGMENT_SHADER]]){
      const shader=gl.createShader(type);gl.shaderSource(shader,shaderSource[key]);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('shader');
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader');
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    const uniforms=Object.fromEntries(['world','view','projection','color'].map(name=>[name,gl.getUniformLocation(program,name)]));
    const point=gl.getAttribLocation(program,'point');gl.enableVertexAttribArray(point);
    const color=finishes[line.finish][2].slice(1).match(/../g).map(v=>parseInt(v,16)/255);
    const groups=mesh(line,spacing).map((points,i)=>{
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points.flat()),gl.STATIC_DRAW);
      return {buffer,count:points.length,color:i?[.55,.78,.76,line.glass==='frosted'?.62:.26]:[...color,1]};
    });
    const ended=new Promise(resolve=>session.addEventListener('end',resolve,{once:true}));
    done.onclick=()=>session.end();
    container.addEventListener('beforexrselect',e=>{
      if(e.target.closest('button'))e.preventDefault();
    });
    place.onclick=()=>{
      if(mode!=='aim' || !candidate)return;
      if(!position)yaw=candidate.yaw;
      position=candidate;
      candidate=null;
      mode='edit';
      clearTimeout(timer);
      refresh();
    };
    move.onclick=()=>{mode='aim';refresh();};
    cancel.onclick=()=>{candidate=null;mode='edit';refresh();};
    lock.onclick=()=>{mode=mode==='locked'?'edit':'locked';refresh();};
    const rotate=direction=>{
      if(mode==='edit')yaw=(yaw+direction*Math.PI/12)%(2*Math.PI);
    };
    left.onclick=()=>rotate(-1);
    right.onclick=()=>rotate(1);
    timer=setTimeout(()=>{if(!position){failed=true;session.end().catch(()=>{});}},25000);
    function frame(_,xrFrame) {
      session.requestAnimationFrame(frame);
      const pose=xrFrame.getViewerPose(local);
      if(!pose){
        if(candidate){candidate=null;refresh();}
        return;
      }
      if(mode==='aim'){
        const hadCandidate=Boolean(candidate);
        candidate=null;
        for (const result of xrFrame.getHitTestResults(hit)) {
          const hitPose=result.getPose(local);
          if(!hitPose)continue;
          const m=hitPose.transform.matrix;
          const wall=Math.abs(m[5])<=.35;
          if(!wall && m[5]<.9)continue;
          const camera=pose.transform.position;
          const dx=camera.x-m[12], dz=camera.z-m[14];
          let nx=wall?m[4]:dx, nz=wall?m[6]:dz;
          if(dx*nx+dz*nz<0){nx=-nx;nz=-nz;}
          candidate={x:m[12],y:m[13]-(wall?line.h/2000:0),z:m[14],yaw:Math.atan2(nx,nz)};
          break;
        }
        if(Boolean(candidate)!==hadCandidate)refresh();
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const location=candidate||position;
      if(!location)return;
      const angle=position?yaw:location.yaw;
      const cos=Math.cos(angle), sin=Math.sin(angle);
      world.set([cos,0,-sin,0,0,1,0,0,sin,0,cos,0,location.x,location.y,location.z,1]);
      gl.uniformMatrix4fv(uniforms.world,false,world);
      for(const view of pose.views){
        const viewport=layer.getViewport(view);gl.viewport(viewport.x,viewport.y,viewport.width,viewport.height);
        gl.uniformMatrix4fv(uniforms.view,false,view.transform.inverse.matrix);gl.uniformMatrix4fv(uniforms.projection,false,view.projectionMatrix);
        for(const group of groups){
          gl.bindBuffer(gl.ARRAY_BUFFER,group.buffer);gl.vertexAttribPointer(point,3,gl.FLOAT,false,0,0);
          gl.uniform4fv(uniforms.color,group.color);gl.drawArrays(gl.TRIANGLES,0,group.count);
        }
      }
    }
    session.requestAnimationFrame(frame);
    await ended;
    if(failed)throw Error('tracking');
  }finally{
    clearTimeout(timer);hit?.cancel();
    if(session)await session.end().catch(()=>{});
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    container.remove();
  }
}
