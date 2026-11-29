import fs from 'node:fs';
import path from 'node:path';
import { designs, geometry, initialLine } from '../public/model.mjs';
import { glb } from '../public/ar.mjs';

const destination = process.argv[2];
if (!destination) throw Error('Usage: node scripts/export-blender-data.mjs OUTPUT.json [finish]');
const finish = process.argv[3] || 'brushed';
if (!['brushed', 'polished', 'graphite'].includes(finish)) throw Error('Invalid finish');
const modelsDir = new URL('../output/models/', import.meta.url);
fs.mkdirSync(modelsDir, { recursive: true });
const entries = [];
for (const [key, design] of Object.entries(designs)) {
  if (!design.dimensions) continue;
  const line = { ...initialLine(key), finish };
  const variants = key === 'rail' ? ['none', 'clear', 'frosted'] : key === 'glass' ? ['clear', 'frosted'] : ['none'];
  for (const glass of variants) {
    const variant = { ...line, glass };
    entries.push({ key, label: design.name[0], family: design.family || (key === 'rail' ? 'guard' : 'window'),
      reference: design.reference || null, dimensions: [line.w, line.h], finish, glass,
      geometry: geometry(variant) });
    fs.writeFileSync(new URL(`${key}-${glass}.glb`, modelsDir), glb(variant));
  }
}
fs.writeFileSync(destination, JSON.stringify(entries));
console.log(`Exported ${entries.length} catalogue models to ${path.resolve(destination)} and output/models/`);
