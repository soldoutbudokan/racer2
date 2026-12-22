/**
 * What grows in town, and where: old rain trees whose crowns meet over the
 * road, rows of street trees, palms along the water, and lawns with groups of
 * both. Stands on forest/, which draws them.
 */
import * as THREE from 'three';
import { makeForest } from '../forest/index.js';
import { beginStream, rand } from '../rng.js';
import { IN, onGrid, OUT, within } from './plan.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + rand() * (b - a);
// How far each keeps from a wall of a building, and how wide its crown is.
const ROOM = { rain: [6.2, 8.6], street: [2.9, 3.7], young: [1.5, 1.8], palm: [2.4, 3.6], shrub: [0.8, 1], hedge: [0.3, 0.5], bougainvillea: [0.6, 0.8] };
const UP = new THREE.Vector3(0, 1, 0);

/** @param {object} o  farBank: [x, z] of trees across the bay; flowers: [x, y, z] on the footbridge; keepOff: (x, z) => whether it is taken; posts: { s, side } of what hangs beside the lap and wants to be seen; dress: (trees) => plants for tubs, once the trees have their places */
export function plantTown(group, plan, armco, { farBank = [], flowers = [], keepOff = [], posts = [], dress = null } = {}) {
  beginStream('town trees');
  const forest = makeForest(group, 'town'), kinds = forest.species.map(({ name }) => name), sites = [], grid = new Map();
  const cell = (x, z) => Math.floor(x / 12) * 4096 + Math.floor(z / 12);
  const crowded = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of grid.get(cell(x + i * 12, z + j * 12)) ?? []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r) ** 2) return true; return false; };
  // Buildings by 60 m squares, so asking is cheap.
  const near = new Map(), square = (x, z) => Math.floor(x / 60) * 4096 + Math.floor(z / 60);
  for (const b of plan.buildings) { const x = b.x - Math.sin(b.yaw) * b.d / 2, z = b.z - Math.cos(b.yaw) * b.d / 2; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = square(x + i * 60, z + j * 60); if (!near.has(k)) near.set(k, []); near.get(k).push(b); } }
  const built = (x, z, room) => { for (const b of near.get(square(x, z)) ?? []) { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < b.w / 2 + room && v < room && v > -b.d - room) return true; } return false; };
  const onStreet = (x, z, room) => plan.streets.some((s) => { const dx = x - s.x, dz = z - s.z, t = dx * s.dx + dz * s.dz; return t > -room && t < s.length + room && Math.abs(dx * s.dz - dz * s.dx) < s.half + room; });
  const wet = (x, z, room) => plan.quay.some(([ax, az], i) => { if (!i) return false; const [bx, bz] = plan.quay[i - 1], l2 = (bx - ax) ** 2 + (bz - az) ** 2, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)); return (ax + (bx - ax) * t - x) ** 2 + (az + (bz - az) * t - z) ** 2 < room * room; }) || plan.at(x, z) === 2;

  /** Stand one up if it has room; `spread` is the share of its crown that must stay clear of other crowns. */
  function plant(kind, x, z, { size = rnd(0.88, 1.12), spread = 0.7, tint = null, road = 1.6, yaw = rand() * TAU, y = -0.05, slim = rnd(0.92, 1.08), crowd = 0, square } = {}) {
    const [wall, crown] = ROOM[kind], r = crown * size * spread;
    if (plan.near(x, z) < armco + road + 0.5 || built(x, z, wall * size) || onStreet(x, z, 0.9) || wet(x, z, 1.2) || crowded(x, z, r) || keepOff.some((k) => k(x, z))) return false;
    const b = rnd(0.88, 1.12), warm = rnd(-0.06, 0.1), t = tint ?? [b * (1 + warm), b, b * (1 - warm)], key = cell(x, z);
    if (!grid.has(key)) grid.set(key, []); grid.get(key).push({ x, z, r });
    sites.push({ x, y, z, kind: kinds.indexOf(kind), size, slim, yaw, up: kind === 'hedge' ? UP : new THREE.Vector3(rnd(-0.03, 0.03), 1, rnd(-0.03, 0.03)).normalize(), tint: t, crowd, square });
    return true;
  }
  /** Between the posts, not round them. */
  const aside = (s, side, room) => { const post = posts.find((p) => p.side === side && Math.abs(p.s - s) < room); return post ? post.s + (s < post.s ? -room : room) : s; };
  /** A row along the lap, `off` metres beyond the barrier. */
  const row = (kind, side, from, to, off, every, o = {}) => { for (let s = from + every * 0.5; s < to; s += every) { const p = plan.beside(aside(s + rnd(-0.6, 0.6) * (o.loose ?? 1), side, kind === 'street' ? 3.4 : kind === 'young' ? 2 : 0), side, off + rnd(-0.25, 0.25)); if (rand() > (o.miss ?? 0.05)) plant(kind, p.x, p.z, { square: Math.atan2(-p.ox, -p.oz), ...o }); } };
  /** Groups and single trees over an outline, thickest where `where` says. */
  function scatter(edge, tries, pick, where = () => 1, inner = null) {
    const xs = edge.map((p) => p[0]), zs = edge.map((p) => p[1]);
    for (let i = 0; i < tries; i++) { const x = rnd(Math.min(...xs), Math.max(...xs)), z = rnd(Math.min(...zs), Math.max(...zs)); if (within(edge, x, z) && (inner === null || within(plan.loop, x, z) === inner) && rand() < where(x, z)) { const [kind, o] = pick(x, z); plant(kind, x, z, { road: 4.2, ...o }); } }
  }

  // ---- along the lap ----
  // The first corner: a square of old trees, seen from the whole straight.
  row('rain', OUT, 128, 236, 15, 17, { spread: 0.66 }); row('street', OUT, 118, 240, 6, 11);
  row('palm', IN, 150, 208, 7, 8.5, { size: 1.05 });
  // The boulevard: big trees either side, whose crowns lean out over the road.
  row('rain', OUT, 246, 372, 6.6, 16.5, { spread: 0.6, road: 3.2 }); row('street', IN, 214, 372, 4, 10.5);
  row('street', IN, 372, 412, 5.5, 11);
  // The long straight: trees before the offices; young ones before the shops.
  row('street', OUT, 398, 640, 4.6, 10.2); row('young', IN, 410, 646, 3.1, 9.2);
  // Down to the hairpin and out of it again.
  row('rain', OUT, 660, 800, 7, 18, { spread: 0.62 }); row('street', IN, 664, 790, 4.4, 11);
  row('palm', IN, 792, 846, 6, 9, { size: 1.1 });
  row('rain', IN, 850, 1040, 7.4, 17, { spread: 0.6 }); row('street', OUT, 834, 1060, 4.6, 10.6);
  row('street', OUT, 1060, 1300, 5, 11.5); row('rain', IN, 1070, 1290, 9, 19, { spread: 0.6 });
  // Beside the water: palms on the quay, a belt of shade across from them.
  row('palm', OUT, 1296, 1500, 4.4, 9.2, { spread: 0.45, size: 1.04 }); row('rain', IN, 1310, 1490, 10, 19, { spread: 0.62 });
  row('palm', OUT, 1500, 1540, 5, 9, { spread: 0.45 }); row('street', IN, 1545, 1660, 5, 11);
  row('palm', OUT, 1700, 1960, 4.2, 9, { spread: 0.45, size: 1.06 }); row('street', IN, 1690, 2150, 4.6, 11);
  row('rain', OUT, 1985, 2160, 8.5, 18, { spread: 0.6 }); row('palm', OUT, 2160, 2215, 5.5, 8.6, { spread: 0.45 });
  row('street', OUT, 2215, 2420, 5, 11); row('young', IN, 2206, 2400, 5, 10.5);
  row('street', OUT, 2420, 2480, 7, 11);
  // Behind the stands on the pit straight.
  for (let z = -262; z < 150; z += 9.6) plant('street', -38.6 + rnd(-0.3, 0.3), z + rnd(-0.5, 0.5), { spread: 0.6 });

  // ---- streets ----
  for (const s of plan.streets) {
    if (s.length < 24) continue;
    const mx = s.x + s.dx * s.length / 2, mz = s.z + s.dz * s.length / 2;
    if (plan.near(mx, mz) > 330 + s.length / 2) continue;
    const kind = rand() < 0.3 ? 'young' : 'street';
    for (const side of [1, -1]) for (let t = rnd(6, 11); t < s.length - 5; t += 11.5) { const off = side * (s.half + 1.35), x = s.x + s.dx * t - s.dz * off, z = s.z + s.dz * t + s.dx * off; if (plan.near(x, z) < 330 && rand() > 0.2) plant(kind, x, z, { spread: 0.62, size: rnd(0.8, 1.08), square: Math.atan2(s.dx, s.dz) }); }
  }

  // ---- lawns ----
  const [cx, cz] = [716, 92];
  for (const g of plan.greens) {
    const park = (x, z) => { const open = Math.exp(-(((x - cx) / 62) ** 2 + ((z - cz) / 78) ** 2) * 1.2); return 0.9 - 0.86 * open; };
    scatter(g.edge, g.inner ? 420 : 300, () => (rand() < 0.42 ? ['rain', { spread: 0.72, size: rnd(0.8, 1.14) }] : rand() < 0.75 ? ['street', { size: rnd(0.85, 1.25) }] : ['palm', { spread: 0.5 }]), park, g.inner);
    scatter(g.edge, 160, () => ['shrub', { size: rnd(0.8, 1.7), spread: 0.4 }], (x, z) => (crowded(x, z, 2) ? 0.9 : 0.12), g.inner);
  }

  // ---- clipped hedges and tubs before the hotels ----
  const hedge = (side, from, to, off) => { for (let s = from; s < to; s += 1) { const p = plan.beside(s, side, off), q = plan.beside(s + 0.5, side, off); plant('hedge', p.x, p.z, { spread: 0, slim: 1.02, size: 1, yaw: Math.atan2(-(q.z - p.z), q.x - p.x), tint: [1, 1, 1] }); } };
  for (let s = 216; s < 330; s += 19) hedge(OUT, s, s + 9, 11.6);
  for (let s = 1922; s < 2110; s += 23) hedge(IN, s, s + 10, 8.2);
  row('bougainvillea', IN, 670, 780, 2.3, 7, { spread: 0.2, miss: 0.25 }); row('shrub', OUT, 1060, 1300, 2.6, 5, { spread: 0.3, miss: 0.35 });
  const [gx, gz] = onGrid(-279, 90); for (let k = 0; k < 6; k++) plant('palm', gx + k * 9, gz - k * 1.7, { spread: 0.4 });

  // The footbridge's troughs.
  for (const [x, y, z] of flowers) if (rand() > 0.06) sites.push({ x: x + rnd(-0.06, 0.06), y: y - 0.05, z: z + rnd(-0.06, 0.06), kind: kinds.indexOf('bougainvillea'), size: rnd(0.72, 1.12), slim: rnd(0.9, 1.1), yaw: rand() * TAU, up: UP, tint: [1, 1, 1].map((v) => v * rnd(0.88, 1.1)), crowd: 0 });
  // Planters and beds, now that it is known where the trees stand.
  for (const { x, y, z, name, size } of dress?.(sites.map((t) => ({ ...t, name: kinds[t.kind], crown: ['rain', 'street', 'young'].includes(kinds[t.kind]) ? ROOM[kinds[t.kind]][1] * t.size : 0 }))) ?? []) sites.push({ x, y, z, kind: kinds.indexOf(name), size, slim: rnd(0.92, 1.08), yaw: rand() * TAU, up: UP, tint: [1, 1, 1].map((v) => v * rnd(0.86, 1.1)), crowd: 0 });
  // The green edge of the far bank.
  for (const [x, z] of farBank) sites.push({ x, y: -0.05, z, kind: kinds.indexOf(rand() < 0.35 ? 'rain' : 'street'), size: rnd(0.8, 1.35), slim: 1, yaw: rand() * TAU, up: UP, tint: [1, 1, 1].map((v) => v * rnd(0.85, 1.1)), crowd: 0 });
  forest.plant(sites);
  return forest;
}
