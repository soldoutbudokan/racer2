import { FINISH } from '../../src/carModels/kit.js';
import { ON_SHEET } from '../../src/carModels/livery.js';
import { mesh, Solid } from './kernel.js';
import { refine } from './refine.js';
import { mirrored, simplify } from './simplify.js';

export const quality = { h: Number(process.env.CELL ?? 0.006), error: Number(process.env.ERROR ?? 0.0009) };

/** Linings that show from outside, made as fine as the skin. */
const SEEN = ['skin', 'frame', 'cowl', 'under', 'bowl', 'lamp', 'lampR'];

/** Add a mesh to a mould, `dress(zone)` giving what its corners carry, or null to leave that zone out. */
export function pour(mould, m, dress) {
  const known = new Map();
  for (let t = 0; t < m.zone.length; t++) {
    const extra = dress(m.zone[t]); if (!extra) continue;
    for (let k = 0; k < 3; k++) {
      const v = m.index[t * 3 + k], id = v * 64 + m.zone[t];
      if (!known.has(id)) known.set(id, mould.corner([m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]], [m.normal[v * 3], m.normal[v * 3 + 1], m.normal[v * 3 + 2]], extra));
      mould.index.push(known.get(id));
    }
  }
}

/**
 * The bodywork: what is `skin` is painted, each opening is lined with
 * `linings[its name]`, a finish, 'paint', or null for nothing at all.
 */
export async function bodywork(car, solid, box, linings, { h = quality.h, error = quality.error, ...more } = {}) {
  const t = Date.now(), dense = car.crew ? await car.crew.mesh('body', box, h) : mesh(solid, box, h), seen = solid.names.flatMap((name, i) => (SEEN.includes(name) ? [i] : [])), less = await simplify(dense, { error, seen, ...more }), m = mirrored(refine(less, solid, { seen }));
  const look = solid.names.map((name, i) => (i === 0 ? 'paint' : name in linings ? linings[name] : FINISH.hole));
  pour(car.paint, m, (z) => (look[z] === 'paint' ? ON_SHEET : null));
  pour(car.kit, m, (z) => (look[z] === 'paint' ? null : look[z]));
  console.log(`  body ${dense.zone.length * 2} -> ${less.zone.length * 2} -> ${m.zone.length} triangles, ${Date.now() - t} ms`);
  return m;
}

/** A sheet lying `under` metres below the surface of `base`, where `inside(x, y, z)` is below zero: glass and lamp covers. */
export async function pane(base, inside, box, { under = 0.004, h = quality.h, error = 0.0006, half = true } = {}) {
  const sheet = { at: (x, y, z) => base(x, y, z) + under, zone: (x, y, z) => { const d = inside(x, y, z); return [d < 0 ? 1 : 0, -d]; } };
  const m = mesh(sheet, box, h, { half }), keep = { ...m, index: [], zone: [] };
  m.zone.forEach((z, t) => { if (z === 1) { keep.index.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]); keep.zone.push(1); } });
  return mirrored(await simplify(keep, { error }));
}
export async function glaze(car, base, inside, box, tint, options) { const m = await pane(base, inside, box, options); pour(car.glass, m, () => ({ tint: [tint] })); return m; }

/** What fitWiper() reads of a windscreen. */
export const asSkin = (m, name) => ({ zones: new Map([[name, m.index]]), at: Array.from({ length: m.position.length / 3 }, (_, i) => m.position.slice(i * 3, i * 3 + 3)) });

/** A solid part of its own, all of one stuff. */
export async function lump(kit, at, box, look, { h = quality.h, error = 0.0008, half = true } = {}) { pour(kit, mirrored(await simplify(mesh(at instanceof Solid ? at : { at }, box, h, { half }), { error })), typeof look === 'function' ? look : () => look); }
