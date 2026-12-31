/**
 * What grows on the grounds. Every tree on the map stands where it does; the
 * city plants limes, maples and ashes, small ones along the boulevard and old
 * ones over the parks and beside the lake.
 */
import * as THREE from 'three';
import { makeForest } from '../forest/index.js';
import { beginStream, rand } from '../rng.js';
import { bounds, within } from './plan.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + rand() * (b - a), UP = new THREE.Vector3(0, 1, 0);

export function plantGrounds(group, plan, armco, { keepOff, taken }) {
  beginStream('exhibition trees');
  const forest = makeForest(group, 'lakeside'), kinds = forest.species.map(({ name }) => name), sites = [], grid = new Map(), cell = (x, z) => Math.floor(x / 10) * 4096 + Math.floor(z / 10);
  const crowded = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of grid.get(cell(x + i * 10, z + j * 10)) ?? []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r) ** 2) return true; return false; };
  const wet = (x, z) => x < -190 && !within(plan.land, x, z);
  function plant(kind, x, z, { size = 1, r = 2, tint = null, room = 2.2, y = -0.05, yaw = rand() * TAU, slim = rnd(0.9, 1.1), up = null, crowd = 0 } = {}) {
    if (plan.near(x, z) < armco + room || plan.built(x, z, Math.min(r, 3)) || taken(x, z, Math.max(r * 0.8, 11.4 * size)) || crowded(x, z, r) || wet(x, z) || keepOff.some(([a, b, q]) => (x - a) ** 2 + (z - b) ** 2 < (q + 0.4) ** 2)) return false;
    const b = rnd(0.86, 1.12), warm = rnd(-0.06, 0.09), key = cell(x, z); if (!grid.has(key)) grid.set(key, []); grid.get(key).push({ x, z, r });
    sites.push({ x, y, z, kind: kinds.indexOf(kind), size, slim, yaw, up: up ?? new THREE.Vector3(rnd(-0.03, 0.03), 1, rnd(-0.03, 0.03)).normalize(), tint: tint ?? [b * (1 + warm), b, b * (1 - warm)], crowd }); return true;
  }
  // The boulevard's are the same age and one kind to a side; elsewhere they are a mix.
  for (const [x, z] of plan.trees) {
    const near = plan.near(x, z), avenue = Math.abs(x) < 24 && z > -140 && z < 245;
    if (avenue) { plant(x > 0 ? 'lime' : 'maple', x, z, { size: rnd(0.24, 0.36), r: 1.2, room: 2.6 }); continue; }
    const pick = rand(), kind = pick < 0.3 ? 'maple' : pick < 0.55 ? 'lime' : pick < 0.78 ? 'ash' : pick < 0.92 ? 'oak' : 'birch', big = near > 34 ? rnd(0.62, 1.02) : rnd(0.52, 0.8);
    plant(kind, x, z, { size: big, r: 2.2, room: 3.4 });
  }
  // The park along the water: old willows and limes, well apart, with the lake between them.
  { const edge = plan.shore.filter(([x, z]) => z < -490 && z > -1000 && x > -300); for (let i = 1; i < edge.length; i++) { const [ax, az] = edge[i - 1], [bx, bz] = edge[i], l = Math.hypot(bx - ax, bz - az); for (let s = 6; s < l; s += rnd(15, 34)) { const x = ax + (bx - ax) * s / l + rnd(5, 16), z = az + (bz - az) * s / l + rnd(-3, 3); if (!plan.onStreet(x, z, 1.5)) plant(['lime', 'ash', 'maple', 'oak'][Math.floor(rand() * 4)], x, z, { size: rnd(0.5, 0.92), r: 2.4, room: 4 }); } } }
  // Thickets, and shrubs round the feet of some of them.
  for (const edge of plan.woods) { const b = bounds(edge), n = Math.min(260, b.w * b.d / 34); for (let i = 0; i < n; i++) { const x = rnd(b.x0, b.x1), z = rnd(b.z0, b.z1); if (within(edge, x, z)) { const p = rand(); if (p < 0.55) plant(p < 0.2 ? 'ash' : p < 0.4 ? 'maple' : 'birch', x, z, { size: rnd(0.45, 0.85), r: 1.8, room: 4 }); else plant(p < 0.8 ? 'thorn' : 'hazel', x, z, { size: rnd(0.7, 1.3), r: 0.9, room: 4 }); } } }
  // The city's planting beds: low shrubs in drifts.
  for (const edge of plan.beds) { const b = bounds(edge), n = Math.min(60, b.w * b.d / 4); for (let i = 0; i < n; i++) { const x = rnd(b.x0, b.x1), z = rnd(b.z0, b.z1); if (within(edge, x, z)) plant('hazel', x, z, { size: rnd(0.22, 0.4), r: 0.45, room: 1.9, tint: rand() < 0.3 ? [1.5, 0.9, 0.8] : null }); } }
  for (const line of plan.hedges) for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az); for (let s = 0.4; s < l; s += 0.8) plant('hazel', ax + (bx - ax) * s / l, az + (bz - az) * s / l, { size: rnd(0.34, 0.42), r: 0.3, room: 1.8 }); }
  // Beyond the map's edge and across the water: a green line of parks, streets and islands.
  const far = (x, z, y = -0.05) => sites.push({ x, y, z, kind: kinds.indexOf(['maple', 'ash', 'oak', 'lime'][Math.floor(rand() * 4)]), size: rnd(0.75, 1.15), slim: 1, yaw: rand() * TAU, up: UP, tint: [1, 1, 1].map((v) => v * rnd(0.82, 1.05)), crowd: 0 });
  for (let k = 0; k < 900; k++) { const x = rnd(-190, 760), z = rnd(440, 1700); if (x < -140 + (z - 440) * 0.02 && !within(plan.land, x, z)) continue; if (Math.abs(x - 330 - (z > 180 ? -(z - 187) * 0.34 : 0)) < 30 || plan.built(x, z, 5)) continue; far(x, z); }
  for (let k = 0; k < 420; k++) { const z = rnd(-1900, -960), x = rnd(-60, 330); if (within(plan.land, x, z) && !plan.onStreet(x, z, 4)) far(x, z); }
  for (let k = 0; k < 300; k++) far(rnd(410, 800), rnd(-900, 420) ); 
  for (let k = 0; k < 420; k++) { const t = rand(); far(-850 - t * 700 - rand() * 60 + 0, 352 - t * 42 + rand() * 130, 0.35); }
  for (const [x, z] of plan.islands) far(x, z, 0);
  forest.plant(sites);
  return forest;
}
