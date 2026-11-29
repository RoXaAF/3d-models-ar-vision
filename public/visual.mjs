import { geometry, finishes } from './model.mjs';

const shade = (hex, ratio) => {
  const channels=hex.slice(1).match(/../g).map(v=>Math.round(Math.max(0,Math.min(255,parseInt(v,16)*ratio))));
  return 'rgb('+channels.join(',')+')';
};

export function draw(canvas,line,{angle=.4,tilt=.11,zoom=1,spacing=115,mini=false,measure=false,photo=null,corners=null}={}) {
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  const {width:W,height:H}=canvas;
  ctx.clearRect(0,0,W,H); ctx.lineJoin='round'; ctx.lineCap='round';ctx.direction='ltr';
  const model=geometry(line,spacing);
  if (photo) ctx.drawImage(photo,0,0,W,H);
  if (photo && corners?.length!==4) return;
  const angleCos=Math.cos(angle), angleSin=Math.sin(angle), tiltCos=Math.cos(tilt), tiltSin=Math.sin(tilt);
  const w=line.w+(line.design==='rail'?line.landing:0), h=line.h+(line.design==='rail'?950:0);
  const scale=Math.min(W*(mini?.74:.73)/w,H*(mini?.69:.61)/h)*zoom;
  const center=[W*.51,H*.48];
  const photoMap=photo && mapping(corners);
  if (photo && !photoMap) return;
  const project=([x,y,z])=>{
    if (photoMap) {
      const center=photoMap(.5,.5), p=photoMap(x/line.w,1-y/line.h), strength=z/Math.max(line.w,line.h)*.7;
      return [p[0]+(p[0]-center[0])*strength+strength*W*.12,p[1]+(p[1]-center[1])*strength+strength*H*.045,0];
    }
    const px=(x-w/2)*angleCos+z*angleSin, depth=z*angleCos-(x-w/2)*angleSin;
    const py=(y-h/2)*tiltCos-depth*tiltSin;
    const distance=Math.max(w,h)*4.3, perspective=distance/(distance-depth);
    return [center[0]+px*scale*perspective,center[1]-py*scale*perspective,depth];
  };
  function path(points) {
    const p=points.map(project);
    ctx.beginPath(); ctx.moveTo(p[0][0],p[0][1]); p.slice(1).forEach(([x,y])=>ctx.lineTo(x,y)); return p;
  }
  const color=finishes[line.finish][2];
  const polished=line.finish==='polished';
  if(model.sheet){
    const {width,height,thickness,cells}=model.sheet;
    const ring=points=>{
      points.forEach(([x,y],i)=>{
        const p=project([x,y,thickness]);
        if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);
      });
      ctx.closePath();
    };
    ctx.beginPath();
    ring([[0,0],[width,0],[width,height],[0,height]]);
    cells.forEach(({hole})=>ring(hole));
    const metal=ctx.createLinearGradient(W*.2,H*.15,W*.85,H*.85);
    metal.addColorStop(0,shade(color,.65));
    metal.addColorStop(.38,shade(color,polished?1.34:1.02));
    metal.addColorStop(.63,shade(color,polished?.58:.86));
    metal.addColorStop(1,shade(color,1.1));
    ctx.fillStyle=metal;ctx.fill('evenodd');
    ctx.strokeStyle=shade(color,.62);ctx.lineWidth=1;ctx.stroke();
  }
  for (const panel of model.panels) {
    path([...panel,panel[0]]);
    const gradient=ctx.createLinearGradient(0,H*.15,W,H*.88);
    gradient.addColorStop(0,'rgba(203,238,223,'+(line.glass==='frosted'?'.65':'.26')+')');
    gradient.addColorStop(1,'rgba(79,150,140,.18)');
    ctx.fillStyle=gradient; ctx.fill(); ctx.strokeStyle='rgba(183,233,213,.52)'; ctx.lineWidth=2; ctx.stroke();
    for (const point of panel) {
      const [x,y]=project(point); ctx.fillStyle=shade(color,1.25); ctx.fillRect(x-6,y-3,12,6);
    }
  }
  const scaleProfile=photo ? Math.min(W/line.w,H/line.h)*.8 : scale;
  const sorted=[...model.tubes].sort((a,b)=>project(a.points[Math.floor(a.points.length/2)])[2]-project(b.points[Math.floor(b.points.length/2)])[2]);
  for (const {kind,diameter,points} of sorted) {
    path(points);
    const size=Math.max(1,diameter*scaleProfile);
    ctx.lineWidth=size+Math.max(1,2*W/900);
    const material=kind==='frame' && line.design==='frame' ? '#81918e' : color;
    ctx.strokeStyle=shade(material,.31); ctx.stroke();
    ctx.lineWidth=size*.86; ctx.strokeStyle=shade(material,.72); ctx.stroke();
    ctx.save(); ctx.translate(-size*.12,-size*.16);
    path(points); ctx.lineWidth=Math.max(.7,size*(polished?.24:.42)); ctx.strokeStyle=shade(material,polished?1.65:1.14); ctx.stroke(); ctx.restore();
  }
  if (measure && !photo && (model.tubes.length || model.sheet)) {
    const a=project([0,-95,0]),b=project([w,-95,0]),c=project([-100,0,0]),d=project([-100,h,0]);
    ctx.font='22px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.setLineDash([5,7]);
    for(const [p,q,label] of [[a,b,(w/10)+' cm'],[c,d,(h/10)+' cm']]){
      ctx.strokeStyle='#839d90'; ctx.lineWidth=1.4;
      ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.stroke();
      const x=(p[0]+q[0])/2,y=(p[1]+q[1])/2;
      ctx.fillStyle='#182420'; ctx.fillRect(x-48,y-15,96,30);ctx.fillStyle='#c9ddd2';ctx.fillText(label,x,y);
    }
    ctx.setLineDash([]);
  }
}

export function mapping(points) {
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=points;
  const ax=x1-x2,bx=x3-x2,cx=x0-x1+x2-x3,ay=y1-y2,by=y3-y2,cy=y0-y1+y2-y3;
  const det=ax*by-bx*ay;
  if(Math.abs(det)<1) return null;
  const g=(cx*by-bx*cy)/det,f=(ax*cy-cx*ay)/det;
  return (u,v)=>{const den=g*u+f*v+1;return [((x1-x0+g*x1)*u+(x3-x0+f*x3)*v+x0)/den,((y1-y0+g*y1)*u+(y3-y0+f*y3)*v+y0)/den];};
}
