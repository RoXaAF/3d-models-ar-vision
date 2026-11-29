import { openingDesigns, openingGeometry } from './openings.mjs';
import { grades, laserSheet } from './materials.mjs';

export const designs = {
  frame: { name: ['Horizon', 'أوريزون'], type: ['Grille droite', 'شبّاك مستقيم'], mount: 'reveal', dimensions: [1200, 1000] },
  bow: { name: ['Courbe', 'كورب'], type: ['Grille bombée', 'شبّاك مقوّس'], mount: 'reveal', dimensions: [1200, 1000] },
  surface: { name: ['Saillie', 'سايي'], type: ['Grille en applique', 'شبّاك خارجي'], mount: 'surface', dimensions: [1200, 1000] },
  glass: { name: ['Clair', 'كلير'], type: ['Inox et verre', 'اينوكس وزاج'], mount: 'surface', dimensions: [1200, 1000] },
  rail: { name: ['Élan', 'إيلان'], type: ['Garde-corps d’escalier', 'حاجز الدروج'], mount: 'surface', dimensions: [2400, 1500] },
  stairs: { name: ['Escalier complet', 'دروج كامل'], type: ['Sur étude', 'خاصّو دراسة'], mount: 'surface' },
  decor: { name: ['Pièce décorative', 'قطعة ديكور'], type: ['Sur étude', 'خاصّها دراسة'], mount: 'surface' },
  laser: { name: ['Panneau découpé au laser', 'لوح مقطوع بالليزر'], type: ['Tôle décorative ajourée', 'صفيحة مزوّقة ومحلولة'], family: 'decor', mount: 'surface', dimensions: [900,1800] },
  ...openingDesigns
};

export const familyOf = design => designs[design].family || (['rail','stairs'].includes(design)?'rail':design==='decor'?'decor':'window');

export const finishes = {
  brushed: ['Mat brossé · Satiné', 'اينوكس مطفي · ساتيني', '#aabbba'],
  polished: ['Miroir · Poli brillant', 'اينوكس لامع · مراية', '#d7e1e5'],
  graphite: ['Graphite', 'گرافيت', '#626d70']
};

export function initialLine(design = 'frame', room = familyOf(design)==='door' ? 'Entrée' : 'Salon') {
  const [w, h] = designs[design].dimensions || [1200, 1000];
  return { version: 1, designRevision: 1, design, room, w, h, quantity: 1, grade:'304', finish: 'brushed', mount: designs[design].mount,
    ornament: design==='frame', glass: design === 'glass' ? 'clear' : 'none', flights: 1, side: 'left', landing: 0, turns: 'none', notes: '', unknown: false, group: '1' };
}

export function decimal(value) {
  const normalized = String(value).trim().replace(/[٠-٩۰-۹]/g, c => c.charCodeAt(0) & 15)
    .replace(/[٬\s]/g, '').replace(/[٫,]/g, '.');
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}

export function normalizedLine(input) {
  if (!input || !Object.hasOwn(designs, input.design) || !Object.hasOwn(finishes, input.finish)) throw Error('configuration');
  const base = initialLine(input.design);
  const safe = (key, min, max, fallback) => {
    const value = input[key] ?? fallback;
    if (!Number.isInteger(value) || value < min || value > max) throw Error('configuration');
    return value;
  };
  if (input.mount && input.mount !== base.mount) throw Error('configuration');
  const glassOptions = input.design === 'glass' ? ['clear','frosted'] : input.design === 'rail' ? ['none','clear','frosted'] : ['none'];
  if (input.glass && !glassOptions.includes(input.glass)) throw Error('configuration');
  if ((input.version ?? 1) !== 1 || (input.designRevision ?? 1) !== 1) throw Error('configuration');
  const grade=input.grade ?? base.grade;
  if (!grades.includes(grade)) throw Error('configuration');
  if (input.design==='laser' && input.finish==='graphite') throw Error('configuration');
  return { ...base, w: safe('w', 100, 10000, base.w), h: safe('h', 100, 10000, base.h),
    quantity: safe('quantity', 1, 99, 1), flights: safe('flights', 1, 12, 1), landing: safe('landing', 0, 4000, 0),
    room: String(input.room || 'Salon').trim().slice(0, 80), grade, finish: input.finish, glass: input.glass || base.glass,
    side: ['left', 'right', 'both'].includes(input.side) ? input.side : 'left',
    turns: ['left', 'right', 'none'].includes(input.turns) ? input.turns : 'none',
    ornament: input.design === 'frame' && input.ornament === true, notes: String(input.notes || '').slice(0, 1000),
    unknown: input.unknown === true, group: String(input.group || '1').slice(0, 30) };
}

export function geometry(line, spacing = 115) {
  const tubes = [], panels = [];
  const add = (kind, diameter, ...points) => tubes.push({ kind, diameter, points });
  const { w, h, design } = line;
  const edges = (x1, x2, y1, y2, z, diameter, kind) => {
    add(kind, diameter, [x1,y1,z], [x2,y1,z], [x2,y2,z], [x1,y2,z], [x1,y1,z]);
  };
  if (Object.hasOwn(openingDesigns,design)) {
    openingGeometry(line,spacing,(kind,diameter,points,profile)=>tubes.push({kind,diameter,points,profile}));
  } else if (design === 'rail') {
    const postCount = Math.ceil(w / 900) + 1;
    const sides = line.side === 'both' ? [0, 900] : [line.side === 'right' ? 900 : 0];
    for (const z of sides) {
      add('frame', 42, [0,950,z], [w,950+h,z], ...(line.landing?[[w+line.landing,950+h,z]]:[]));
      for (let i = 0; i < postCount; i++) {
        const x = w * i / (postCount - 1), y = h * x / w;
        add('bar', 40, [x,y,z], [x,y+950,z]);
        if (i && line.glass !== 'none') {
          const prevX = w * (i - 1) / (postCount - 1), prevY = h * prevX / w;
          panels.push([[prevX+20,prevY+100,z],[x-20,y+100,z],[x-20,y+860,z],[prevX+20,prevY+860,z]]);
        }
      }
      if (line.landing) {
        add('bar',40,[w+line.landing,h,z],[w+line.landing,h+950,z]);
        if (line.glass !== 'none') panels.push([[w+20,h+100,z],[w+line.landing-20,h+100,z],[w+line.landing-20,h+860,z],[w+20,h+860,z]]);
      }
    }
  } else if (design === 'glass') {
    const count = Math.ceil(w / 850);
    for (let i = 0; i <= count; i++) add('bar', 36, [i*w/count,0,36], [i*w/count,h,36]);
    for (let i = 0; i < count; i++) panels.push([[i*w/count+24,35,36],[(i+1)*w/count-24,35,36],[(i+1)*w/count-24,h-55,36],[i*w/count+24,h-55,36]]);
    add('frame', 42, [-24,h,36], [w+24,h,36]);
  } else if (['frame', 'bow', 'surface'].includes(design)) {
    const surface = design === 'surface', bowed = design !== 'frame';
    const depth = t => bowed ? 240 * Math.pow(Math.sin(Math.PI * t), 2) * (1.5 - t) : 0;
    const stand = surface ? 72 : 0;
    if (!surface) edges(0,w,0,h,0,28,'frame');
    const bars = Math.max(2, Math.ceil(w / spacing) - 1);
    for (let i = 1; i <= bars; i++) {
      const x = w * i / (bars + 1);
      add('bar', 16, ...Array.from({ length: bowed ? 25 : 2 }, (_, j) => {
        const t = j / (bowed ? 24 : 1);
        return [x,h*t,stand+depth(t)];
      }));
      if (surface) {
        add('fitting',26,[x,0,stand],[x,29,stand+depth(29/h)]);
        add('fitting',26,[x,h-29,stand+depth(1-29/h)],[x,h,stand]);
      }
    }
    for (const t of [0.25, 0.75]) add('tie', 14, [0,h*t,stand+depth(t)], [w,h*t,stand+depth(t)]);
    if (surface) {
      for (const y of [0,h]) {
        add('frame',32,[-60,y,stand],[w+60,y,stand]);
        for (const x of [-46,w+46]) {
          add('mount',62,[x,y,0],[x,y,8]);
          add('fitting',22,[x,y,8],[x,y,stand]);
        }
      }
    }
    if (line.ornament) add('fitting',10,[w/2,h/2-62,10],[w/2+43,h/2,10],[w/2,h/2+62,10],[w/2-43,h/2,10],[w/2,h/2-62,10]);
  }
  return { tubes, panels, sheet:design==='laser'?laserSheet(w,h):null };
}

export function bill(line, spacing) {
  const { tubes, panels } = geometry(line, spacing);
  const mm = { frame: 0, bar: 0, tie: 0 };
  for (const { kind, points } of tubes) {
    if (!(kind in mm)) continue;
    for (let i = 1; i < points.length; i++) mm[kind] += Math.hypot(...points[i].map((v,j) => v-points[i-1][j]));
  }
  const glass = panels.reduce((sum, p) => sum + Math.abs(p[1][0]-p[0][0])*Math.abs(p[3][1]-p[0][1]), 0);
  return { ...Object.fromEntries(Object.entries(mm).map(([key,value]) => [key, Math.round(value)])), glass,
    clamps: panels.length * 4, bars: tubes.filter(t => t.kind === 'bar').length,
    fittings: tubes.filter(t => ['fitting','mount'].includes(t.kind)).length, operations: tubes.length + panels.length };
}
