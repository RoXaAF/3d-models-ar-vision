// Reference IDs follow the sorted files in WINDOWS and DOORS.
const windowModel = (name, ar, type, typeAr, reference, dimensions = [1200, 1050]) =>
  ({ name: [name, ar], type: [type, typeAr], reference, family: 'window', mount: 'reveal', dimensions });
const doorModel = (name, ar, type, typeAr, reference, width = 950) =>
  ({ name: [name, ar], type: [type, typeAr], reference, family: 'door', mount: 'reveal', dimensions: [width, 2100] });

export const openingDesigns = {
  angle: windowModel('Angle', 'أنغل', 'Grille d’angle bombée', 'شبّاك مقوّس ديال الزاوية', 'download.jpg', [1450, 1150]),
  cadence: windowModel('Cadence', 'كادانس', 'Grille à barreaux et bagues', 'شبّاك بقضبان وحلقات', '37f821ccf4419337271d2fd610513130'),
  perle: windowModel('Perle', 'بيرل', 'Grille à embouts sphériques', 'شبّاك بروس مدوّرين', 'afeeb36e3f5f3169d8a5441702a2f610'),
  aurore: windowModel('Aurore', 'أورور', 'Grille à motif soleil', 'شبّاك بنقشة الشمس', 'd296e7a59d40a91b91f16df684f32df7'),
  losange: doorModel('Losange', 'لوزانج', 'Porte à médaillon losange', 'باب بزواق المعين', '0bd1f00bf81e1b327a7b63565368961d'),
  ondine: doorModel('Ondine', 'أوندين', 'Porte double à courbes croisées', 'باب مزدوج بقوسين متقاطعين', '0d4c61c29825f7d7a6ac9b43d94dd33d', 1450),
  tige: doorModel('Tige', 'تيج', 'Porte à tiges arquées', 'باب بقضبان مقوّسين', '5b4fe2b12ae35bb6c6ef9f004160c7cb'),
  arabesque: doorModel('Arabesque', 'أرابيسك', 'Porte à arabesques florales', 'باب بزواق نباتي', '5f22b1ae07cf3d475aa7d65291cdd792'),
  arcade: doorModel('Arcade', 'أركاد', 'Porte double à fronton arqué', 'باب مزدوج بقوس من الفوق', '056a5c7273357f34a296ec632b32cd7f', 1450),
  sillage: doorModel('Sillage', 'سياج', 'Porte à traverses et volutes', 'باب بعوارض وزواق ملوّي', '369f43c5cd586fc6c2fead2a948294cd'),
  plumes: doorModel('Plumes', 'پلوم', 'Porte à deux éventails courbes', 'باب بجوج نقوش مروحية', '698b8da15b234ce9cf8623b2e5539ccb'),
  quadrille: doorModel('Quadrille', 'كادريي', 'Porte à grille régulière', 'باب بشبكة منتظمة', '7ff753b7df6c60d0a2c2971040131790'),
  fuseau: doorModel('Fuseau', 'فوزو', 'Porte à montants convergents', 'باب بقضبان كيتلاقاو فالوسط', '959da7c16e2c96f5b6cbb7da0c4be81f'),
  soleil: doorModel('Soleil', 'سولاي', 'Porte à rayons et chevrons', 'باب بأشعة ونقشة متعرجة', 'cdd26ea535ec90cef442d0b7f676f33f'),
  constelle: doorModel('Constelle', 'كونستيل', 'Porte à rosaces géométriques', 'باب بزواق هندسي مدوّر', 'porteinoxmaroc')
};

const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i, i / Math.max(1, n - 1)));
const curve = (a, b, c, d) => seq(25, (_, t) => [
  (1-t)**3*a[0]+3*(1-t)**2*t*b[0]+3*(1-t)*t*t*c[0]+t**3*d[0],
  (1-t)**3*a[1]+3*(1-t)**2*t*b[1]+3*(1-t)*t*t*c[1]+t**3*d[1]
]);

export function openingGeometry(line, spacing, add) {
  const { design, w, h } = line;
  const door = openingDesigns[design].family === 'door';
  const motifAspect = Math.min(w/h,door?.47:1.25);
  const path = (points, width = 12, kind = 'bar', profile = 'round') =>
    add(kind, width, points.map(([x,y,z=0]) => [x*w,y*h,z]), profile);
  const ln = (x1,y1,x2,y2) => path([[x1,y1],[x2,y2]]);
  const rect = (left,bottom,right,top,width=24,kind='frame',z=0) =>
    path([[left,bottom,z],[right,bottom,z],[right,top,z],[left,top,z],[left,bottom,z]],width,kind,'square');
  const rail = (y,left=.045,right=.955) => path([[left,y],[right,y]],16,'tie','square');
  const stack = (n,low=.08,high=.92) => seq(n,(_,t)=>rail(low+(high-low)*t));
  const verticals = (n,low=.04,high=.96) => seq(n,(_,t)=>ln(.075+.85*t,low,.075+.85*t,high));
  const swirl = (...points) => path(curve(...points));
  const ring = (x,y,r,ry=r*motifAspect,start=0,end=Math.PI*2) =>
    path(seq(33,(_,t)=>[x+r*Math.cos(start+(end-start)*t),y+ry*Math.sin(start+(end-start)*t)]));
  const sun = (x,y,r,extent,rayCount) => {
    ring(x,y,r,r*motifAspect,0,Math.PI);
    seq(rayCount,(_,t)=>{
      const a=.15+(Math.PI-.3)*t, dx=Math.cos(a), dy=Math.sin(a);
      ln(x+r*dx,y+r*motifAspect*dy,x+extent*dx,y+extent*motifAspect*dy);
    });
  };
  const bead = (x,y,size=26) => path([[x,y,10],[x,y,18]],size,'fitting');
  const grip = (x,y) => path([[x,y-.032,0],[x,y-.026,45],[x,y+.026,45],[x,y+.032,0]],16,'fitting');
  const frameInsetX = Math.min(.055, 38/w), frameInsetY = Math.min(.055,38/h);

  const outer=door?35:27;
  rect(outer/2/w,outer/2/h,1-outer/2/w,1-outer/2/h,outer);
  if (door) {
    rect(frameInsetX,frameInsetY,1-frameInsetX,1-frameInsetY,22);
    const double = ['ondine','arcade'].includes(design);
    if (double) {
      path([[.5,.035],[.5,.965]],26,'frame','square');
      grip(.46,.49);grip(.54,.49);
    } else grip(.84,.48);
    for (const y of [.16,.81]) path([[.055,y-.024,6],[.055,y+.024,6]],20,'fitting');
    if (double) for (const y of [.16,.81]) path([[.945,y-.024,6],[.945,y+.024,6]],20,'fitting');
  }

  switch (design) {
    case 'angle': {
      const bow = t => 235 * Math.sin(Math.PI*t)**3 * (1.45-t);
      seq(Math.max(5,Math.ceil(w/spacing)-1),(_,t)=>{
        const x=.06+.88*t;
        path(seq(29,(_,y)=>[x,y,bow(y)]),15);
      });
      for (const y of [.1,.33,.78]) path([[0,y,bow(y)],[1,y,bow(y)]],14,'tie');
      const depth=Math.min(w*.34,550);
      for(const y of [0,.26,.73,1]) path([[0,y,0],[0,y,-depth]],18,'frame','square');
      for(const z of [.25,.5,.75,1]) path(seq(25,(_,t)=>[bow(t)/w,t,-depth*z]),14);
      break;
    }
    case 'cadence':
      seq(Math.max(5,Math.ceil(w/spacing)-1),(_,t)=>{
        const x=.06+.88*t;
        ln(x,.025,x,.975);
        for(const y of [.32,.65]) bead(x,y,21);
      });
      for(const y of [.12,.43,.76,.92]) rail(y,0,1);
      break;
    case 'perle':
      seq(Math.max(5,Math.ceil(w/spacing)-1), (i,t)=>{
        const x=.045+.91*t;
        path([[x,.02,20],[x,.98,20]],15);
        for(const y of [.025,i%2?.43:.61,.975]) bead(x,y,29);
      });
      for(const y of [.105,.89]) path([[0,y,39],[1,y,39]],18,'tie');
      for(const x of [.015,.985]) for(const y of [.105,.89]) bead(x,y,35);
      break;
    case 'aurore':
      verticals(11,.03,.97);rail(.31);rail(.84);sun(.5,.32,.15,.43,11);
      break;
    case 'losange':
      verticals(7,.06,.42);verticals(7,.59,.94);rail(.44);rail(.58);
      path([[.22,.51],[.5,.66],[.78,.51],[.5,.36],[.22,.51]],16,'tie');
      for(const x of [.36,.5,.64]) ring(x,.51,.045);
      break;
    case 'ondine':
      rail(.48);rail(.84);
      for(const offset of [.06,.14,.22,.30,.38]) for(const mirror of [false,true]) {
        const x=mirror?1-offset:offset, delta=mirror?-.18:.18;
        swirl([x,.05],[x+delta,.27],[x-delta,.38],[x,.48]);
        swirl([x,.48],[x+delta,.61],[x-delta,.73],[x,.84]);
      }
      for(const x of [.05,.5,.95]) ln(x,.85,.5,.96);
      break;
    case 'tige':
      stack(12);
      for(const x of [.24,.4,.6,.76]) swirl([x,.05],[x,.4],[x,.7],[x+(x-.5)*.48,.92]);
      break;
    case 'arabesque':
      for(const y of [.25,.69]) {
        ring(.5,y,.31);
        for(const angle of seq(8,(i)=>i*Math.PI/4)) {
          const dx=Math.cos(angle),dy=Math.sin(angle)*motifAspect;
          path(seq(25,(_,t)=>{const a=Math.PI*2*t,r=.14+.13*Math.cos(a);return [.5+dx*r-.08*Math.sin(angle)*Math.sin(a),y+dy*r+.08*motifAspect*Math.cos(angle)*Math.sin(a)];}));
        }
      }
      rail(.46);rail(.54);
      for(const x of [.23,.5,.77]) ring(x,.5,.04);
      break;
    case 'arcade':
      path(curve([.04,.84],[.3,1.033],[.7,1.033],[.96,.84]),25,'frame','square');
      stack(14,.09,.84);verticals(8,.05,.86);
      rail(.43);rail(.56);
      for(const x of [.14,.26,.38,.62,.74,.86]) ring(x,.495,.052);
      for(const x of [.24,.36,.64,.76]) ring(x,.9,.029);
      break;
    case 'sillage':
      stack(14);
      for(const x of [.35,.46,.57,.68]) swirl([x,.94],[x+.54,.65],[x-.43,.29],[x,.06]);
      break;
    case 'plumes':
      verticals(10);stack(6);
      for(const x of [.12,.22,.32,.42,.52,.62,.72,.82]) {
        swirl([.09,.46],[x,.61],[x,.77],[x,.94]);
        swirl([.44,.06],[.45,.23],[x,.32],[.93,.35]);
      }
      break;
    case 'quadrille':
      verticals(9);stack(24);
      break;
    case 'fuseau':
      stack(15);
      for(const side of [-1,1]) {
        path([[.5+side*.27,.05],[.5+side*.079,.45],[.5+side*.079,.55],[.5+side*.27,.95]],22);
        ln(.5+side*.36,.055,.5+side*.36,.945);
      }
      ring(.5,.5,.088);
      break;
    case 'soleil':
      rail(.45);rail(.56);sun(.5,.49,.11,.44,11);
      for(const y of [.13,.22,.31]) path([[.17,y+.05],[.5,y],[.83,y+.05]],14);
      for(const x of [.24,.76]) ln(x,.075,x,.44);
      break;
    case 'constelle':
      for(const y of [.19,.49,.79]){
        ring(.5,y,.39);
        for(const angle of seq(8,(i)=>i*Math.PI/4)) {
          ring(.5+.17*Math.cos(angle),y+.17*motifAspect*Math.sin(angle),.165);
          const a=angle+Math.PI/4;
          ln(.5+.37*Math.cos(angle),y+.37*motifAspect*Math.sin(angle),.5+.37*Math.cos(a),y+.37*motifAspect*Math.sin(a));
        }
      }
      rail(.34);rail(.64);
      break;
  }
}
