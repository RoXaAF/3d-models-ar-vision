// QR version 10-L, byte mode, mask 0. The fixed version holds 271 UTF-8 bytes.
export function qrSvg(text) {
  const input=Buffer.from(text);
  if(input.length>271) throw Error('configuration');
  const bits=[];
  const push=(n,length)=>{for(let i=length-1;i>=0;i--)bits.push(n>>>i&1);};
  push(4,4);push(input.length,16);
  for(const b of input)push(b,8);
  push(0,Math.min(4,2192-bits.length));while(bits.length%8)bits.push(0);
  const data=[];
  for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
  while(data.length<274)data.push(data.length%2===bits.length/8%2?236:17);
  const mul=(a,b)=>{let p=0;while(b){if(b&1)p^=a;a=(a<<1)^((a&128)?285:0);b>>=1;}return p;};
  let generator=[1],root=1;
  for(let i=0;i<18;i++){
    const next=Array(generator.length+1).fill(0);
    generator.forEach((x,j)=>{next[j]^=x;next[j+1]^=mul(x,root);}); generator=next;root=mul(root,2);
  }
  const blocks=[data.slice(0,68),data.slice(68,136),data.slice(136,205),data.slice(205)];
  const ecc=blocks.map(block=>{
    const out=[...block,...Array(18).fill(0)];
    for(let i=0;i<block.length;i++){
      const factor=out[i];generator.forEach((g,j)=>out[i+j]^=mul(g,factor));
    }
    return out.slice(-18);
  });
  const words=[];
  for(let i=0;i<69;i++)for(const b of blocks)if(i<b.length)words.push(b[i]);
  for(let i=0;i<18;i++)for(const b of ecc)words.push(b[i]);
  const n=57,m=Array.from({length:n},()=>Array(n).fill(null));
  const cell=(x,y,value)=>{if(x>=0&&x<n&&y>=0&&y<n)m[y][x]=value;};
  for(const [x,y] of [[3,3],[n-4,3],[3,n-4]]){
    for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
      const dist=Math.max(Math.abs(dx),Math.abs(dy));cell(x+dx,y+dy,dist!==2&&dist!==4);
    }
  }
  for(const y of [6,28,50])for(const x of [6,28,50]){
    if((x===6 && y===6)||(x===50 && y===6)||(x===6 && y===50))continue;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)cell(x+dx,y+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
  }
  for(let i=8;i<n-8;i++){if(m[6][i]===null)cell(i,6,i%2===0);if(m[i][6]===null)cell(6,i,i%2===0);}
  const format=0x77c4;
  const f=i=>!!(format>>>i&1);
  for(let i=0;i<=5;i++)cell(8,i,f(i));
  cell(8,7,f(6));cell(8,8,f(7));cell(7,8,f(8));
  for(let i=9;i<15;i++)cell(14-i,8,f(i));
  for(let i=0;i<8;i++)cell(n-1-i,8,f(i));
  for(let i=8;i<15;i++)cell(8,n-15+i,f(i));
  cell(8,n-8,true);
  const version=0x0a4d3;
  for(let i=0;i<18;i++){const a=n-11+i%3,b=Math.floor(i/3), value=!!(version>>>i&1);cell(a,b,value);cell(b,a,value);}
  let bit=0,up=true;
  for(let x=n-1;x>=1;x-=2){
    if(x===6)x--;
    for(let j=0;j<n;j++){
      const y=up?n-1-j:j;
      for(let k=0;k<2;k++){
        const col=x-k;
        if(m[y][col]!==null)continue;
        m[y][col]=!!(((words[bit>>3]||0)>>(7-bit%8)&1)^((col+y)%2===0));bit++;
      }
    }
    up=!up;
  }
  const path=m.map((line,y)=>line.map((bit,x)=>bit?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'').join('')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 65 65" shape-rendering="crispEdges"><path fill="white" d="M0 0h65v65H0z"/><path d="'+path+'"/></svg>';
}
