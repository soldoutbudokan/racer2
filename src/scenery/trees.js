/**
 * Where the trees stand.
 *
 * Woods, not a field of trees: each stand is a patch with a ragged edge, one
 * main species with a second mixed in, and one tint, so it reads as a single
 * wood with meadow between it and the next. Inside a stand the trees keep the
 * spacing their crowns need. The light that reaches the ground is at the edge,
 * so that is where the undergrowth is, and it hides the trunks behind it as it
 * does along any real treeline. Between the woods run hedges, a row of poplars
 * here and there, and a few trees on their own.
 *
 * What the trees look like, near and far, is forest/index.js.
 */
import * as THREE from 'three';
import { turnedTint } from './autumn.js';
import { makeTaken } from './clearing.js';
import { fractalNoise } from './noise.js';
import { rand, beginStream } from './rng.js';
import { makeForest } from './forest/index.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const rnd = (a, b) => a + rand() * (b - a);
const pick = (list) => list[Math.floor(rand() * list.length)];

// What each kind of wood needs: metres between trunks, the steepest ground it
// grows on, and tints (linear, around 1) that a stand draws one of.
const WOODS = {
  autumn: { spacing: 7.4, steepest: 0.5, hedges: 1, turns: true, tints: [[1, 1, 1], [1.06, 1, 0.9], [0.92, 0.96, 1]] },
  broadleaf: { spacing: 7.4, steepest: 0.5, hedges: 1, tints: [[1, 1, 1], [1.12, 1.03, 0.8], [0.95, 1.02, 0.84], [0.84, 0.97, 1], [0.86, 0.9, 0.86]] },
  // Low, grey green and bent: buckthorn and hawthorn, with birch and oak where it is sheltered.
  dune: { spacing: 6.6, steepest: 0.6, hedges: 0, tints: [[1.0, 1.02, 1.12], [0.92, 0.98, 1.0], [1.12, 1.1, 1.0]] },
  pine: { spacing: 5.4, steepest: 0.95, hedges: 0, tints: [[1, 1, 1], [1.08, 1.03, 0.86], [0.9, 1.0, 0.98], [0.86, 0.9, 0.9]] },
};

function standTint(tints) {
  const t = pick(tints), b = rnd(0.88, 1.12);
  return t.map((c) => c * b);
}

// Distance to the centreline on a 6 m grid, so asking is cheap: a circuit
// tries tens of thousands of places.
export function distanceField(frames, bounds) {
  const CELL = 6, REACH = 160, x0 = bounds.minX - 40, z0 = bounds.minZ - 40;
  const nx = Math.ceil((bounds.maxX + 40 - x0) / CELL) + 1, nz = Math.ceil((bounds.maxZ + 40 - z0) / CELL) + 1, r = Math.ceil(REACH / CELL);
  const grid = new Float32Array(nx * nz).fill((REACH + 1) ** 2);
  for (let k = 0; k < frames.length; k += 2) {
    const p = frames[k].pos, ci = Math.round((p.x - x0) / CELL), cj = Math.round((p.z - z0) / CELL);
    for (let j = Math.max(0, cj - r); j <= Math.min(nz - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) {
      const d = (i * CELL + x0 - p.x) ** 2 + (j * CELL + z0 - p.z) ** 2;
      if (d < grid[j * nx + i]) grid[j * nx + i] = d;
    }
  }
  return (x, z) => {
    const i = Math.round((x - x0) / CELL), j = Math.round((z - z0) / CELL);
    return i < 0 || j < 0 || i >= nx || j >= nz ? 1e4 : Math.sqrt(grid[j * nx + i]);
  };
}

/**
 * @param {THREE.Object3D} group  track group to add the meshes to
 * @param {Array} frames          centreline frames (pos/tan/left)
 * @param {object} opts
 *   type    - 'broadleaf' | 'pine'
 *   count   - trees in the woods
 *   band    - [nearest, extent] in metres
 *   nearMin - closest to the centreline (overrides band[0])
 *   hedges  - places for a bush along the field lines (groundcover.js)
 *   terrain - from scenery/terrain.js, or null
 *   built   - ground that is taken (clearing.js)
 * @returns the forest (forest/index.js); its `show` runs before every view
 */
export function scatterTrees(group, frames, { type = 'broadleaf', count = 600, band = [35, 800], nearMin = band[0], hedges = [], terrain = null, built = [], grows = null, scrub = null }) {
  const wood = WOODS[type], extent = band[1], S = wood.spacing;
  beginStream('tree shapes');
  const forest = makeForest(group, type), { species } = forest;
  beginStream('trees');

  // The layouts are not centred on the origin: cover the circuit's own bounds
  // and leave at least 220 m of country beyond every corner of it.
  const xs = frames.map((f) => f.pos.x), zs = frames.map((f) => f.pos.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const halfX = Math.max(extent, (maxX - minX) / 2 + 220), halfZ = Math.max(extent, (maxZ - minZ) / 2 + 220);
  const bounds = { minX: (minX + maxX) / 2 - halfX, maxX: (minX + maxX) / 2 + halfX, minZ: (minZ + maxZ) / 2 - halfZ, maxZ: (minZ + maxZ) / 2 + halfZ };
  const fromTrack = distanceField(frames, bounds), onBuilt = makeTaken(built);
  const allowed = (x, z, margin = 0) => x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ
    && fromTrack(x, z) >= nearMin + margin && !onBuilt(x, z, 7) && (!grows || grows(x, z)) && (!terrain || terrain.slope(x, z) <= wood.steepest);

  const trees = species.map((s, i) => ({ ...s, i })).filter((s) => !s.under), bushes = species.map((s, i) => ({ ...s, i })).filter((s) => s.under);
  const choose = (list, by = (s) => s.share) => { let r = rand() * list.reduce((sum, s) => sum + by(s), 0); return (list.find((s) => (r -= by(s)) <= 0) ?? list[0]).i; }, alone = (s) => s.alone ?? s.share;
  const named = (name) => species.findIndex((s) => s.name === name);

  // A wood turns unevenly: whole stands ahead of others, and no two trees alike.
  const turned = (kind, x, z, b) => turnedTint(species[kind].name, Math.min(0.999, Math.max(0, fractalNoise(x / 60, z / 60, 2) * 0.55 + rand() * 0.45)), Math.min(1, 0.6 + 0.8 * fractalNoise(x / 95 + 40, z / 95, 2) * (0.6 + 0.8 * rand())), b);
  const sites = [], normal = new THREE.Vector3();
  function stand(x, z, kind, { size, tint, crowd = 0 }) {
    const under = species[kind].under, d = fromTrack(x, z), y = terrain ? terrain.height(x, z) : 0;
    // The slope is worth two more readings only where its effect can be seen.
    const e = 3, near = terrain && d < 300 && y !== 0, dx = near ? (terrain.height(x + e, z) - y) / e : 0, dz = near ? (terrain.height(x, z + e) - y) / e : 0;
    // Bushes lie on the slope, trees grow straight up from it with a lean of
    // their own; both sink in far enough that no root hangs over the edge.
    const up = under ? normal.set(-dx, 1.4, -dz).normalize().clone() : new THREE.Vector3(rnd(-0.025, 0.025), 1, rnd(-0.025, 0.025)).normalize();
    const sink = under ? 0.12 : d < 300 ? 0.1 + Math.hypot(dx, dz) * 0.7 : 0.4, b = rnd(0.9, 1.1);
    sites.push({ x, y: y - sink, z, d, kind, size, slim: rnd(0.88, 1.12), yaw: rand() * TAU, up, crowd, tint: wood.turns ? turned(kind, x, z, b * tint[1]) : tint.map((c) => c * b) });
    if (crowd < 0.2 && d < 110) terrain?.leave?.(x, z, under ? 0.7 : 1.0);
  }

  // ---- woods ----
  // One square of the planting grid holds one tree, whichever stand asks first.
  const NX = Math.ceil((bounds.maxX - bounds.minX) / S), taken = new Map(), barren = new Set();
  let planted = 0;
  for (let tries = 0; tries < 400 && planted < count; tries++) {
    const turn = rand() * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn), rx = rnd(34, 125), rz = rx * rnd(0.42, 1), cx = rnd(bounds.minX, bounds.maxX), cz = rnd(bounds.minZ, bounds.maxZ);
    const main = choose(trees), second = choose(trees.filter((s) => s.i !== main)), tint = standTint(wood.tints), r = rx * 1.25;
    for (let j = Math.floor((cz - r - bounds.minZ) / S); j <= (cz + r - bounds.minZ) / S && planted < count; j++) for (let i = Math.floor((cx - r - bounds.minX) / S); i <= (cx + r - bounds.minX) / S; i++) {
      if (i < 0 || j < 0 || i >= NX || taken.has(j * NX + i) || barren.has(j * NX + i)) continue;
      const x = bounds.minX + (i + rnd(0.14, 0.86)) * S, z = bounds.minZ + (j + rnd(0.14, 0.86)) * S, lx = (x - cx) * cos + (z - cz) * sin, lz = (z - cz) * cos - (x - cx) * sin;
      if ((lx / rx) ** 2 + (lz / rz) ** 2 > 0.45 + 1.1 * fractalNoise(x / 38, z / 38, 3)) continue;
      if (rand() < 0.07) continue;
      if (!allowed(x, z)) { barren.add(j * NX + i); continue; }
      taken.set(j * NX + i, { x, z, i, j, main, second, tint }); planted++;
    }
  }
  const beside = (i, j) => { let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && taken.has((j + b) * NX + i + a)) n++; return n; };
  for (const t of taken.values()) {
    const n = beside(t.i, t.j), kind = rand() < 0.62 ? t.main : rand() < 0.8 ? t.second : choose(trees);
    // Trees inside a wood are drawn up tall and thin, those outside spread.
    stand(t.x, t.z, kind, { size: rnd(0.74, 1.14) * (0.94 + 0.012 * n), tint: t.tint, crowd: (n / 8) ** 2 });
    // Undergrowth, where light comes in from the side. Far from the track it
    // would only be more to draw.
    const d = fromTrack(t.x, t.z);
    if (d > 150) continue;
    for (let k = 0; k < (n < 7 ? 2 : 1); k++) {
      if (rand() > (n < 7 ? 0.8 : 0.16)) continue;
      const a = rand() * TAU, x = t.x + Math.cos(a) * S * rnd(0.35, 0.8), z = t.z + Math.sin(a) * S * rnd(0.35, 0.8);
      if (allowed(x, z)) stand(x, z, choose(bushes), { size: rnd(0.6, 1.25), tint: t.tint, crowd: Math.min(0.55, (n / 8) ** 2) });
    }
  }

  // ---- hedges, rows and single trees ----
  const wide = Math.sqrt((bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ)) / 1400;
  for (let k = 0; k < 16 * wide * wood.hedges; k++) {
    const row = k % 5 === 4, x0 = rnd(bounds.minX, bounds.maxX), z0 = rnd(bounds.minZ, bounds.maxZ), a = rand() * TAU, long = row ? rnd(70, 190) : rnd(110, 330), tint = standTint(wood.tints), step = row ? 7.5 : 2.7;
    for (let s = 0, tree = rnd(10, 30); s < long; s += step * rnd(0.85, 1.15)) {
      const x = x0 + Math.cos(a) * s + rnd(-0.5, 0.5), z = z0 + Math.sin(a) * s + rnd(-0.5, 0.5);
      if (!allowed(x, z, 6)) continue;
      if (row) { stand(x, z, named('poplar'), { size: rnd(0.8, 1.0), tint, crowd: 0.1 }); continue; }
      stand(x, z, rand() < 0.7 ? named('thorn') : named('hazel'), { size: rnd(0.55, 0.95), tint, crowd: 0.15 });
      if (s > tree) { stand(x, z, choose(trees, alone), { size: rnd(0.6, 0.95), tint }); tree += rnd(24, 60); }
    }
  }
  if (hedges.length) {
    const tint = standTint(wood.tints);
    for (const [x, z] of hedges) if (allowed(x, z)) stand(x + rnd(-0.4, 0.4), z + rnd(-0.4, 0.4), rand() < 0.7 ? named('thorn') : named('hazel'), { size: rnd(0.52, 0.82), tint, crowd: 0.15 });
  }
  for (let k = 0; k < count * 0.022; k++) {
    const x = rnd(bounds.minX, bounds.maxX), z = rnd(bounds.minZ, bounds.maxZ);
    if (allowed(x, z, 4)) stand(x, z, choose(trees, alone), { size: rnd(0.8, 1.2), tint: standTint(wood.tints) });
  }

  // Thickets out on the dunes, where nothing taller grows.
  if (scrub) for (let k = 0; k < scrub.count; k++) {
    const cx = rnd(minX - 150, maxX + 150), cz = rnd(minZ - 150, maxZ + 150), tint = standTint(wood.tints), n = 3 + Math.floor(rand() * rand() * 22), kind = choose(bushes);
    for (let i = 0; i < n; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * (1.5 + n * 0.42), x = cx + Math.cos(a) * d * 1.5, z = cz + Math.sin(a) * d; if (scrub.where(x, z) && fromTrack(x, z) > nearMin && !onBuilt(x, z, 5)) stand(x, z, rand() < 0.75 ? kind : choose(bushes), { size: rnd(0.32, 0.78), tint, crowd: 0.25 }); }
  }

  // Nearest the track first: that is front to back from where the cameras are,
  // so most of a wood is rejected by depth before it is shaded.
  sites.sort((a, b) => a.d - b.d);
  forest.plant(sites);

  // Grass does not grow under a closed wood.
  terrain?.shade?.((x, z) => {
    const i = Math.floor((x - bounds.minX) / S), j = Math.floor((z - bounds.minZ) / S);
    let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (taken.has((j + b) * NX + i + a)) n++;
    return n / 9;
  });
  return forest;
}
