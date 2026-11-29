export const grades = ['304', '304L', '316', '316L'];

export const gradeFamilies = [
  {
    grades: ['304', '304L'],
    title: ['Inox 304 / 304L', 'اينوكس 304 / 304L'],
    description: [
      'Le choix courant pour l’intérieur. Un bon équilibre entre esthétique et résistance à la corrosion pour le mobilier, les rampes, les garde-corps et les profilés.',
      'اختيار معروف للداخل. كيجمع بين المنظر الزوين ومقاومة التآكل فالأثاث والدرابزين والحواجز والبروفيلات.'
    ]
  },
  {
    grades: ['316', '316L'],
    title: ['Inox 316 / 316L', 'اينوكس 316 / 316L'],
    description: [
      'Souvent appelé « inox marin », il contient du molybdène pour mieux résister à la corrosion en présence de sel. À envisager en bord de mer, sur les façades et aux abords des piscines, selon l’exposition.',
      'كيتسمّى حتى « الاينوكس البحري ». فيه الموليبدينوم باش يقاوم التآكل مع الملح. مناسب للدراسة حدا البحر وفالواجهات وحذا البيسين على حساب ظروف البلاصة.'
    ]
  }
];

export const finishCards = {
  brushed: {
    image: '/texture-brushed.webp',
    alt: ['Grain fin et linéaire du métal brossé', 'خطوط رقيقة فالمعدن المبروش'],
    description: ['Grain fin, reflets diffus. Un aspect sobre pour les cuisines et garde-corps.', 'خطوط رقيقة ولمعان خفيف للكوزينات والحواجز.']
  },
  polished: {
    image: '/texture-mirror.webp',
    alt: ['Reflets nets et brillants sur des barres polies', 'انعكاس واضح ولامع فقضبان مصقولة'],
    description: ['Reflets nets et éclat marqué pour le mobilier design et les accents décoratifs.', 'انعكاس واضح ولمعان قوي للأثاث العصري والتزيين.']
  },
  graphite: {
    description: ['Teinte graphite foncée.', 'لون گرافيت غامق.']
  }
};

export const laserCard = {
  image: '/texture-laser.webp',
  alt: ['Tôle inox ajourée avec des motifs découpés au laser', 'صفيحة اينوكس فيها نقوش محلولة بالليزر'],
  description: [
    'Motifs géométriques, orientaux ou contemporains découpés dans la tôle inox. Pour les claustras, grilles et enseignes. Disponible en satiné ou miroir.',
    'زواق هندسي ولا شرقي ولا عصري مقطوع فصفيحة الاينوكس. للفواصل والشبّاك واللافتات. كاين مطفي ولا لامع.'
  ]
};

// Each cell is a ring of solid sheet around an eight-point cutout.
export function laserSheet(width, height) {
  const cells = [];
  const columns = Math.max(1, Math.min(7, Math.round(width / 200)));
  const rows = Math.max(1, Math.min(12, Math.round(height / 200)));
  const dx=width/columns, dy=height/rows;
  const perimeter=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const hole=[[.72,0],[.26,.26],[0,.72],[-.26,.26],[-.72,0],[-.26,-.26],[0,-.72],[.26,-.26]];
  for(let row=0;row<rows;row++){
    for(let column=0;column<columns;column++){
      const toMillimetres=ring=>ring.map(([x,y])=>[(column+.5+x/2)*dx,(row+.5+y/2)*dy]);
      cells.push({outer:toMillimetres(perimeter),hole:toMillimetres(hole)});
    }
  }
  return {width,height,thickness:3,cells};
}
