import { geometry, finishes } from './model.mjs';

const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = v => { const n=Math.hypot(...v); return v.map(x=>x/n); };
const sub = (a,b) => a.map((x,i)=>x-b[i]);
const sections = {
  round: Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)]),
  square: [[1,1],[-1,1],[-1,-1],[1,-1]]
};

export function mesh(line,spacing) {
  const {tubes,panels,sheet}=geometry(line,spacing);
  const steel=[],glass=[];
  const triangle=(target,a,b,c) => target.push(a,b,c);
  if(sheet){
    const {width,height,thickness,cells}=sheet;
    const point=(p,z)=>[...p,z];
    const quad=(a,b,c,d)=>{triangle(steel,a,b,c);triangle(steel,a,c,d);};
    const edge=(a,b)=>quad(point(a,0),point(b,0),point(b,thickness),point(a,thickness));
    for(const {outer,hole} of cells){
      for(let i=0;i<outer.length;i++){
        const next=(i+1)%outer.length;
        quad(point(outer[i],thickness),point(outer[next],thickness),point(hole[next],thickness),point(hole[i],thickness));
        quad(point(hole[i],0),point(hole[next],0),point(outer[next],0),point(outer[i],0));
        edge(hole[next],hole[i]);
      }
    }
    const bounds=[[0,0],[width,0],[width,height],[0,height]];
    bounds.forEach((p,i)=>edge(p,bounds[(i+1)%bounds.length]));
  }
  for (const {points,diameter,profile='round'} of tubes) {
    const closed=points.length>2 && points[0].every((v,i)=>Math.abs(v-points.at(-1)[i])<1e-7);
    const section=sections[profile], sides=section.length;
    const ring=points.map((p,i)=>{
      const next=points[closed && i===points.length-1 ? 1 : Math.min(i+1,points.length-1)];
      const previous=points[closed && i===0 ? points.length-2 : Math.max(0,i-1)];
      const t=unit(sub(next,previous));
      const u=unit(cross(t,Math.abs(t[2])>.9?[0,1,0]:[0,0,1])),v=cross(t,u);
      const outgoing=closed?unit(sub(next,p)):null;
      const miter=closed?Math.min(1.8,1/outgoing.reduce((sum,d,k)=>sum+d*t[k],0)):1;
      return section.map(([a,b])=>p.map((x,k)=>x+(u[k]*a*miter+v[k]*b)*diameter/2));
    });
    for(let i=1;i<ring.length;i++) for(let j=0;j<sides;j++) {
      const k=(j+1)%sides;
      triangle(steel,ring[i-1][j],ring[i-1][k],ring[i][k]);
      triangle(steel,ring[i-1][j],ring[i][k],ring[i][j]);
    }
    for(let j=1;!closed && j<sides-1;j++) {
      triangle(steel,ring[0][0],ring[0][j+1],ring[0][j]);
      const end=ring.at(-1); triangle(steel,end[0],end[j],end[j+1]);
    }
  }
  for (const [a,b,c,d] of panels) {
    triangle(glass,a,b,c); triangle(glass,a,c,d);
    for (const [x,y,z] of [a,b,c,d]) {
      const p=[x-19,y-11,z+9], q=[x+19,y-11,z+9], r=[x+19,y+11,z+9], s=[x-19,y+11,z+9];
      triangle(steel,p,q,r); triangle(steel,p,r,s);
    }
  }
  return [steel,glass].map(group=>group.map(([x,y,z])=>[(x-line.w/2)/1000,y/1000,z/1000]));
}

export function glb(line,spacing) {
  const groups=mesh(line,spacing);
  const color=finishes[line.finish][2].slice(1).match(/../g).map(x=>parseInt(x,16)/255);
  if (!groups.some(group=>group.length)) throw Error('configuration');
  const file={asset:{version:'2.0',generator:'Yassine Inox'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[]}],buffers:[{byteLength:0}],bufferViews:[],accessors:[],
    materials:[
      {doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:.83,roughnessFactor:line.finish==='polished'?.17:.38}},
      {doubleSided:true,alphaMode:'BLEND',pbrMetallicRoughness:{baseColorFactor:[.56,.79,.76,line.glass==='frosted'?.64:.28],metallicFactor:0,roughnessFactor:.45}}
    ]};
  const binary=[];
  groups.forEach((group,material)=>{
    if (!group.length) return;
    const norms=[];
    for(let i=0;i<group.length;i+=3) {
      const n=unit(cross(sub(group[i+1],group[i]),sub(group[i+2],group[i])));
      const normal=n.every(Number.isFinite)?n:[0,0,1]; norms.push(normal,normal,normal);
    }
    const attribute=(points,position) => {
      const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      const bytes=Buffer.alloc(points.length*12);
      points.forEach((p,i)=>p.forEach((v,j)=>{ const f=Math.fround(v); bytes.writeFloatLE(f,i*12+j*4); min[j]=Math.min(min[j],f); max[j]=Math.max(max[j],f); }));
      const index=file.accessors.length;
      file.bufferViews.push({buffer:0,byteOffset:file.buffers[0].byteLength,byteLength:bytes.length,target:34962});
      file.accessors.push({bufferView:index,componentType:5126,count:points.length,type:'VEC3',...(position?{min,max}:{})});
      file.buffers[0].byteLength+=bytes.length; binary.push(bytes); return index;
    };
    file.meshes[0].primitives.push({attributes:{POSITION:attribute(group,true),NORMAL:attribute(norms,false)},material});
  });
  let descriptor=Buffer.from(JSON.stringify(file));
  descriptor=Buffer.concat([descriptor,Buffer.alloc((4-descriptor.length%4)%4,32)]);
  const head=Buffer.alloc(20), binHead=Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2,4); head.writeUInt32LE(28+descriptor.length+file.buffers[0].byteLength,8);
  head.writeUInt32LE(descriptor.length,12); head.write('JSON',16);
  binHead.writeUInt32LE(file.buffers[0].byteLength); binHead.write('BIN\0',4);
  return Buffer.concat([head,descriptor,binHead,...binary]);
}

function zipAsset(name,bytes) {
  const entry=Buffer.from(name), local=Buffer.alloc(64);
  if(entry.length>30) throw Error('configuration');
  const extra=64-entry.length-30;
  let crc=0xffffffff;
  for(const byte of bytes){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  crc=(crc^0xffffffff)>>>0;
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(33,12);local.writeUInt32LE(crc,14);
  local.writeUInt32LE(bytes.length,18);local.writeUInt32LE(bytes.length,22);local.writeUInt16LE(entry.length,26);local.writeUInt16LE(extra,28);
  entry.copy(local,30);local.writeUInt16LE(0x1986,30+entry.length);local.writeUInt16LE(extra-4,32+entry.length);
  const directory=Buffer.alloc(46+entry.length);
  directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(33,14);
  directory.writeUInt32LE(crc,16);directory.writeUInt32LE(bytes.length,20);directory.writeUInt32LE(bytes.length,24);directory.writeUInt16LE(entry.length,28);
  entry.copy(directory,46);
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(directory.length,12);end.writeUInt32LE(local.length+bytes.length,16);
  return Buffer.concat([local,bytes,directory,end]);
}

export function usdz(line,spacing) {
  const groups=mesh(line,spacing);
  if (!groups.some(group=>group.length)) throw Error('configuration');
  const color=finishes[line.finish][2].slice(1).match(/../g).map(x=>(parseInt(x,16)/255).toFixed(3));
  const material=(name,rgb,metal,rough,opacity)=>`def Material "${name}" {
    token outputs:surface.connect = </Grille/${name}/Shader.outputs:surface>
    def Shader "Shader" {
      uniform token info:id = "UsdPreviewSurface"
      color3f inputs:diffuseColor = (${rgb})
      float inputs:metallic = ${metal}
      float inputs:roughness = ${rough}
      float inputs:opacity = ${opacity}
      token outputs:surface
    }
  }`;
  const source=`#usda 1.0
(
  defaultPrim = "Grille"
  metersPerUnit = 1
  upAxis = "Y"
)
def Xform "Grille" (
  prepend apiSchemas = ["Preliminary_AnchoringAPI"]
) {
  uniform token preliminary:anchoring:type = "plane"
  uniform token preliminary:planeAnchoring:alignment = "vertical"
  ${material('Steel',color,.83,line.finish==='polished'?.17:.38,1)}
  ${material('Glass',[.56,.79,.76],0,.45,line.glass==='frosted'?.65:.28)}
  ${groups.map((points,i)=>{
    if(!points.length)return '';
    return `def Mesh "Part${i}" (prepend apiSchemas = ["MaterialBindingAPI"]) {
      uniform token subdivisionScheme = "none"
      uniform bool doubleSided = true
      point3f[] points = [${points.map(p=>'('+p.map(v=>v.toFixed(6))+')')}]
      int[] faceVertexCounts = [${Array(points.length/3).fill(3)}]
      int[] faceVertexIndices = [${points.map((_,n)=>n)}]
      rel material:binding = </Grille/${i?'Glass':'Steel'}>
    }`;
  }).join('\n')}
}
`;
  return zipAsset('grille.usda',Buffer.from(source));
}
