/**
 * The desert round a circuit: buttes (mesas.js), what has fallen off them, and
 * what grows between.
 *
 * Desert plants keep their distance, each holding the ground its roots drink
 * from, so the floor is a scatter of bushes with sand between, never a carpet.
 * One kind has the run of a flat, another of the next. Along the washes, where
 * water lies longest, everything grows thicker and the junipers stand.
 */
import * as THREE from 'three';
import { makeTaken } from './clearing.js';
import { makeForest } from './forest/index.js';
import { addMesas } from './mesas.js';
import { fractalNoise, smoothstep } from './noise.js';
import { beginStream, rand } from './rng.js';
import { layRocks } from './rock.js';
import { distanceField } from './trees.js';
import { shadeCovers } from '../standingShade.js';

const TAU = Math.PI * 2, REACH = 430;
const rnd = (a, b) => a + rand() * (b - a);

/**
 * @param {THREE.Object3D} group
 * @param {Array} frames  centreline frames
 * @param {object} D      circuit dimensions (armco, terrain)
 * @returns the plants, a forest (forest/index.js); its `show` runs before every view
 */
export function addDesert(group, frames, D) {
  const { terrain } = D, height = (x, z) => (terrain ? terrain.height(x, z) : 0);
  const xs = frames.map((f) => f.pos.x), zs = frames.map((f) => f.pos.z);
  const bounds = { minX: Math.min(...xs) - REACH, maxX: Math.max(...xs) + REACH, minZ: Math.min(...zs) - REACH, maxZ: Math.max(...zs) + REACH };
  const near = distanceField(frames, bounds), taken = makeTaken(D.built ?? []);

  beginStream('mesas');
  const formations = addMesas(group, frames, D, (x, z) => { let d = Infinity; for (const f of frames) d = Math.min(d, (f.pos.x - x) ** 2 + (f.pos.z - z) ** 2); return Math.sqrt(d); });
  const under = (x, z) => { for (const F of formations) if (F.over(x, z) > -1e3) return F; return null; };

  // ---- fallen rock ----
  beginStream('rocks');
  const spots = [], lay = (x, z, size) => { if (near(x, z) > D.armco + 4 + 1.8 * size && !under(x, z) && !taken(x, z, 1.5 + 1.8 * size)) spots.push({ x, y: height(x, z), z, size }); };
  // What rolled farthest off each formation.
  for (const F of formations) for (let i = 0, n = 9 + F.reach * 0.22; i < n; i++) {
    const a = rand() * TAU; let r = F.reach; while (r > 1 && F.over(F.x + Math.cos(a) * r, F.z + Math.sin(a) * r) < -1e3) r -= 2;
    r += 1 + 26 * rand() ** 2.2; lay(F.x + Math.cos(a) * r, F.z + Math.sin(a) * r, 0.3 + 2.6 * rand() ** 3);
  }
  // What lies where it stopped, on the slope: small near the wall, big blocks
  // farther down. Nobody sees the far side of a butte.
  const covered = shadeCovers(frames), SHADED = [0.66, 0.62, 0.62];
  const onApron = (F, many, use) => {
    const home = near(F.x, F.z);
    for (let i = 0; i < many; i++) {
      const s = 0.04 + 0.94 * rand() ** 0.62, [x, y, z, sun] = F.lies(rand(), s);
      // Past the edge of the shade picture (standingShade.js) things stand in
      // the shade of the next butte only if they are painted so.
      if (near(x, z) < home + 6 && !taken(x, z, 3)) use(x, y, z, s, covered(x, y, z) ? [1, 1, 1] : SHADED.map((c) => c + (1 - c) * sun));
    }
  };
  for (const F of formations) onApron(F, F.area / 150, (x, y, z, s, tint) => spots.push({ x, y, z, size: 0.35 + (0.5 + 2.4 * s) * rand() ** 3.4, far: true, tint }));
  // Outcrops: one or two big blocks, with their own rubble at their feet.
  for (let i = 0; i < 95; i++) {
    const f = frames[Math.floor(rand() * frames.length)], side = rand() < 0.5 ? 1 : -1, d = side * (D.armco + 7 + 120 * rand() ** 1.7), x = f.pos.x + f.left.x * d, z = f.pos.z + f.left.z * d, big = rnd(0.5, 1) * (0.7 + 1.9 * rand() ** 2);
    lay(x, z, big);
    for (let k = 0, n = 2 + rand() * 7; k < n; k++) { const a = rand() * TAU, r = big * (0.9 + 2.6 * rand()); lay(x + Math.cos(a) * r, z + Math.sin(a) * r, big * rnd(0.1, 0.42)); }
  }
  layRocks(group, 'desertRocks', spots, 'desert');

  // ---- plants ----
  beginStream('tree shapes');
  const forest = makeForest(group, 'desert'), kinds = forest.species.map(({ name }) => name), kind = (name) => kinds.indexOf(name);
  beginStream('scrub');
  const sites = [], up = new THREE.Vector3(0, 1, 0);
  const stand = (x, z, name, size, tint, y = height(x, z)) => sites.push({ x, y: y - 0.03, z, kind: kind(name), size, slim: rnd(0.86, 1.16), yaw: rand() * TAU, up: up.clone().set(rnd(-0.06, 0.06), 1, rnd(-0.06, 0.06)).normalize(), crowd: 0, tint });
  const free = (x, z, margin) => near(x, z) > D.armco + margin && !under(x, z) && !taken(x, z, 1 + margin);
  const TINTS = { sage: [[1, 1, 1], [0.9, 0.98, 0.92], [1.12, 1.08, 0.98]], creosote: [[1, 1, 1], [1.18, 1.08, 0.8]], broom: [[1, 1, 1], [1.24, 1.1, 0.78]], straw: [[1, 1, 1], [1.14, 1.04, 0.86], [0.88, 0.84, 0.8]], dead: [[1, 1, 1], [0.8, 0.78, 0.78]], pear: [[1, 1, 1], [0.94, 1, 1.02]], juniper: [[1, 1, 1], [1.1, 1.02, 0.84], [0.86, 0.94, 0.9]] };
  const tinted = (name) => { const t = TINTS[name][Math.floor(rand() * TINTS[name].length)], b = rnd(0.86, 1.14); return t.map((c) => c * b); };
  const wash = (x, z) => 1 - smoothstep(0.02, 0.085, Math.abs(fractalNoise(x / 150 + 7, z / 150 - 3, 3) - 0.5));

  const CELL = 2.5;
  for (let x0 = bounds.minX; x0 < bounds.maxX; x0 += CELL) for (let z0 = bounds.minZ; z0 < bounds.maxZ; z0 += CELL) {
    // Thick enough to fill a view from the road, thin where nobody looks.
    const d = near(x0, z0) - D.armco;
    if (d < 0 || rand() > (d < 70 ? 0.62 : d < 148 ? 0.62 - 0.0062 * (d - 70) : 0.055)) continue;
    const x = x0 + rand() * CELL, z = z0 + rand() * CELL, wet = wash(x, z), open = fractalNoise(x / 34 - 9, z / 34 + 4, 3);
    if (rand() > 0.12 + 1.5 * smoothstep(0.34, 0.66, open) * (0.6 + 0.5 * wet) || !free(x, z, 1.4)) continue;
    const flat = fractalNoise(x / 62 + 21, z / 62, 2), r = rand();
    const name = wet > 0.4 && r < 0.035 && d > 6 ? 'juniper' : r < 0.52 ? (flat < 0.46 ? 'sage' : flat < 0.55 ? 'broom' : 'creosote') : r < 0.8 ? 'straw' : r < 0.87 ? 'sage' : r < 0.93 ? 'broom' : r < 0.965 ? 'dead' : r < 0.985 ? 'pear' : 'creosote';
    stand(x, z, name, name === 'juniper' ? rnd(0.7, 1.25) : (0.55 + 0.75 * rand() ** 1.6) * (0.9 + 0.22 * wet), tinted(name));
  }
  // On the aprons, thinning out towards the wall.
  for (const F of formations) onApron(F, F.area / 34, (x, y, z, s, shade) => {
    if (rand() > 0.12 + 0.88 * s * s || rand() > 1.7 * fractalNoise(x / 21 + 3, z / 21, 2)) return;
    const name = rand() < 0.5 ? 'sage' : rand() < 0.5 ? 'broom' : 'straw'; stand(x, z, name, 0.5 + 0.6 * rand() ** 1.6, tinted(name).map((c, i) => c * shade[i]), y);
  });
  // Saguaros, never two within arm's reach.
  const tall = [];
  for (let tries = 0; tries < 900 && tall.length < 84; tries++) {
    const f = frames[Math.floor(rand() * frames.length)], d = (rand() < 0.5 ? 1 : -1) * (D.armco + 4 + 128 * rand() ** 1.35), x = f.pos.x + f.left.x * d, z = f.pos.z + f.left.z * d;
    if (!free(x, z, 3.2) || tall.some((t) => Math.hypot(t[0] - x, t[1] - z) < 13) || fractalNoise(x / 90, z / 90, 2) < 0.42) continue;
    tall.push([x, z]);
    const r = rand(), b = rnd(0.84, 1.12); stand(x, z, r < 0.34 ? 'saguaro' : r < 0.54 ? 'candelabra' : r < 0.72 ? 'lopsided' : 'spear', r < 0.72 ? rnd(0.7, 1.12) : rnd(0.55, 1.3), [b * rnd(0.94, 1.08), b, b * rnd(0.88, 1.1)]);
  }
  forest.plant(sites);
  return forest;
}
