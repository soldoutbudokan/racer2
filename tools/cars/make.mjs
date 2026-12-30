// node tools/cars/make.mjs <car> <out dir>: model a car and write its raw parts for Blender and for packing.
import { writeFileSync, mkdirSync } from 'node:fs';
import { Shell } from '../../src/carModels/shell.js';
import { frontOf, heightOf } from '../../src/carModels/clay.js';
import { getCarSpec } from '../../src/carSpecs.js';
import { Crew } from './crew.js';
const [key, out = '/tmp/cars'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const url = new URL(`./${key}.js`, import.meta.url).href, module = await import(url), car = new Shell();
car.crew = new Crew(url);
await module.build(car);
car.crew.leave();
// What the livery is painted by: outlines, and the height of the body.
const { paths, base } = module, rows = [24, 126], wide = 1.12, long = 2.5, height = heightOf(base, -0.2), front = frontOf(base, 0.6);
const shape = paths && { paths: Object.fromEntries(Object.entries(paths).map(([k, o]) => [k, o.path.map((p) => p.map((v) => Math.round(v * 1e4) / 1e4))])), rows, wide, long, fronts: Array.from({ length: 24 * 27 }, (_, i) => Math.round(1000 * front((i % 24) / 23 * wide, -0.42 + Math.floor(i / 24) * 0.04))), heights: Array.from({ length: rows[0] * rows[1] }, (_, i) => Math.round(1000 * height((i % rows[0]) / (rows[0] - 1) * wide, (Math.floor(i / rows[0]) / (rows[1] - 1) * 2 - 1) * long))) };
const spec = getCarSpec(key), groups = {}, blobs = []; let at = 0;
const push = (typed) => { const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength); const o = at; blobs.push(b); at += b.length; return o; };
for (const g of ['paint', 'kit', 'glass', 'head', 'tail']) {
  const m = car[g]; if (!m.count) continue;
  const G = groups[g] = { count: m.count, triangles: m.index.length / 3, arrays: {} };
  G.arrays.position = [push(Float32Array.from(m.position)), 3]; G.arrays.normal = [push(Float32Array.from(m.normal)), 3];
  for (const [k, n] of Object.entries(m.sizes)) G.arrays[k] = [push(Float32Array.from(m[k])), n];
  if (m.swell) G.arrays.swell = [push(Float32Array.from(m.swell)), 4];
  G.index = push(Uint32Array.from(m.index));
}
writeFileSync(`${out}/${key}.raw`, Buffer.concat(blobs));
writeFileSync(`${out}/${key}.json`, JSON.stringify({ key, groups, shape, open: module.OPEN ?? false, lift: module.LIFT ?? 0, axle: spec.wheelbase / 2, track: spec.trackWidth / 2 + 0.02, outside: Number.isFinite(car.outside) ? car.outside : null, lamps: car.lamps, wiper: car.wiper ?? null, glazedTo: car.glazedTo ?? null }));
console.log(key, Object.entries(groups).map(([g, m]) => `${g} ${m.triangles}`).join(', '));
