import { bill, designs, normalizedLine } from './public/model.mjs';

export const sample = {
  spacing: 115, frame: 5200, bar: 2850, tie: 2500, glass: 45000, clamps: 1700, fittings: 950,
  labour: 500, minimum: 14000, waste: 1000, install: 11500, delivery: 6500, setup: 6500,
  margin: 3000, floor: 2000, tax: 0, brushed: 0, polished: 4500, graphite: 8500
};
export const policy = { zones: ['Casablanca', 'Mohammedia'], fee: 10000, credit: true, hours: ['09:00','11:00','14:00','16:00'] };
export const sell = (cost, margin) => Math.ceil(cost * 10000 / (10000 - margin));
export const outstanding = (total, paid, eligible) => Math.max(0, total - (eligible ? paid : 0));
export const labels = (design) => designs[design].name;
const shapeKeys = ['version','designRevision','design','w','h','mount','ornament','glass','flights','side','landing','turns'];
export const spacingFor = (line,fallback,installation) =>
  installation && shapeKeys.every(key=>line[key]===installation.line[key]) ? installation.spacing : fallback;

export function estimate(inputs, book, demo, products = {}, reference = null) {
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 50) throw Error('configuration');
  const rates = book?.rates;
  const lines = inputs.map(input => {
    const line = normalizedLine(input);
    const spacing=spacingFor(line,rates?.spacing || 115,reference);
    const parts = bill(line,spacing);
    const approval=products[line.design];
    const reason = line.unknown ? 'measurement' : ['stairs','decor','laser'].includes(line.design) || (line.design === 'rail' && (line.flights !== 1 || line.turns !== 'none')) ? 'custom'
      : line.w < 500 || line.w > 3200 || line.h < 450 || line.h > 2600 || (line.landing > 0 && line.landing < 200) ? 'size'
        : line.grade!=='304' || !rates || ((!demo || designs[line.design].reference) && !approval?.enabled) ? 'rates'
          : approval && (!approval.enabled || !approval.finishes.includes(line.finish) || (['glass','rail'].includes(line.design) && line.glass!=='none' && !approval.glass.includes(line.glass))) ? 'variant'
            : approval && (line.w<approval.minW || line.w>approval.maxW || line.h<approval.minH || line.h>approval.maxH) ? 'size' : null;
    const base = { line, parts, label: labels(line.design), reason, spacing };
    if (reason) return { ...base, fabrication: 0, installation: 0, amount: null, cost: null };
    const raw = (parts.frame*rates.frame+parts.bar*rates.bar+parts.tie*rates.tie)/1000 + parts.glass*rates.glass/1e6;
    const material = Math.round(raw * (10000+rates.waste)/10000) + parts.clamps*rates.clamps + parts.fittings*rates.fittings;
    const cost = Math.max(rates.minimum, material + parts.operations*rates.labour + rates[line.finish] + (line.glass === 'frosted' ? 4500 : 0));
    const fabrication = sell(cost, rates.margin) * line.quantity;
    const installation = sell(rates.install, rates.margin) * line.quantity;
    return { ...base, fabrication, installation, amount: fabrication + installation, cost: (cost+rates.install)*line.quantity };
  });
  const priced = lines.filter(line => line.amount !== null);
  const groups = new Set(priced.map(item => item.line.group)).size;
  const sum = key => priced.reduce((total,line) => total+line[key], 0);
  const fabrication = sum('fabrication'), installation = sum('installation');
  const delivery = groups ? sell(rates.delivery, rates.margin)*groups : 0;
  const setup = groups ? sell(rates.setup, rates.margin)*groups : 0;
  const subtotal = fabrication+installation+delivery+setup;
  const tax = Math.round(subtotal*(rates?.tax || 0)/10000);
  return { book: book?.id ?? null, currency: 'MAD', demo, rates, spacing: rates?.spacing || 115, lines,
    groups, fabrication, installation, delivery, setup, subtotal, tax, total: subtotal+tax, review: lines.length-priced.length,
    cost: sum('cost') + groups*((rates?.delivery || 0)+(rates?.setup || 0)) };
}

export function publicEstimate({rates,cost,lines,...fields}) {
  return { ...fields, lines: lines.map(({cost,...line}) => line) };
}
