/**
 * What stands on the pavement: a square of earth round every tree, planters,
 * benches and bins, kiosks, columns pasted with posters, and the cabinets a
 * city keeps its wires in. Fitted in after the trees, so nothing stands in one.
 * All of it goes into the town's own fabric.
 */
import { makeRandom } from '../rng.js';
import { POSTERS, posterSign, shopSign } from '../signs.js';
import { makeSites } from '../trackside/site.js';
import { outline } from './fabric.js';
import { IN, onGrid, OUT } from './plan.js';
import { bench } from './street.js';

const { rect, oval } = outline;
const STEEL = 0x555c60, DARK = 0x17191b, STONE = 0xb5afa2, EARTH = 0x43372b;
const FREE = 0, WATER = 2, BUILT = 3, STREET = 4, GREEN = 5;             // plan.at
const PIT = { rain: 1.2, street: 0.82, young: 0.66, palm: 0.8 };         // m, half of the square each tree stands in
const COVERS = [0xd6d0c0, 0x8f3a2e, 0x25465c, 0xc6bfae, 0xb8923f, 0x3f5d4b, 0x22282c, 0xcfc8b8, 0x55415a, 0x9a6235, 0x7d939a];

/** Earth in the paving, with a stone edge a hand high. */
function pit(f, half) {
  const e = half - 0.12, o = { colour: STONE };
  f.box(-half, 0, -half, half, 0.07, -e, 'plaster', o); f.box(-half, 0, e, half, 0.07, half, 'plaster', o); f.box(-half, 0, -e, -e, 0.07, e, 'plaster', o); f.box(e, 0, -e, half, 0.07, e, 'plaster', o);
  f.lid(rect(-e, -e, e, e), 0.04, 'plaster', { colour: EARTH });
}

/** A trough of something green: `grow(x, y, z)` is told where. */
function planter(f, grow, r, { long = 1.1, deep = 0.42, high = 0.56, colour = 0x8f8a80, rim = 0.06 } = {}) {
  f.walls(rect(-long + 0.05, -deep + 0.05, long - 0.05, deep - 0.05), 0, high, 'plaster', { colour, to: rect(-long, -deep, long, deep) });
  const inner = rect(-long + rim, -deep + rim, long - rim, deep - rim); f.lid(rect(-long, -deep, long, deep), high, 'plaster', { colour }); f.lid(inner, high + 0.004, 'plaster', { colour: EARTH });
  const n = Math.max(1, Math.round(long * 2 / 0.95)), rows = Math.max(1, Math.round(deep * 2 / 1.1));
  for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) grow((i + 0.5 - n / 2) * (long * 2 - 0.3) / n + (r() - 0.5) * 0.1, high - 0.06, (k + 0.5 - rows / 2) * (deep * 2 - 0.2) / rows);
}

function bin(f, x, z) {
  f.post(x, z, 0.23, 0.05, 0.82, 'metal', { colour: 0x34413f, sides: 10, foot: 0.21 }); f.post(x, z, 0.25, 0.82, 0.9, 'metal', { colour: 0x8a9290, sides: 10, cap: true });
}

function cabinet(f, r) {
  const w = 0.42 + r() * 0.3, h = 1.1 + r() * 0.35, colour = [0x68736b, 0x7a7f7d, 0x4e5a57][Math.floor(r() * 3)];
  f.box(-w - 0.03, 0, -0.23, w + 0.03, 0.1, 0.23, 'plaster', { colour: 0x8d8a83 }); f.box(-w, 0.1, -0.2, w, h, 0.2, 'metal', { colour }); f.box(-w - 0.02, h, -0.22, w + 0.02, h + 0.045, 0.23, 'metal', { colour });
  f.box(-0.008, 0.16, 0.2, 0.008, h - 0.06, 0.206, 'metal', { colour: DARK });
}

/** Eight sides of posters under a cap. */
function column(f, here, r) {
  const n = 8, a = 0.62, green = 0x24453a, ring = (k) => oval(0, 0, k, k, n);
  f.walls(ring(0.74), 0, 0.24, 'plaster', { colour: 0x8d8a83 }); f.lid(ring(0.74), 0.24, 'plaster', { colour: 0x8d8a83 });
  f.walls(ring(a / Math.cos(Math.PI / n)), 0.24, 2.72, 'plaster', { colour: 0xcfcabd });
  f.walls(ring(0.8), 2.72, 2.9, 'metal', { colour: green }); f.lid(ring(0.8), 2.72, 'metal', { colour: green, up: false }); f.walls(ring(0.8), 2.9, 3.3, 'metal', { colour: green, to: ring(0.1) }); f.post(0, 0, 0.03, 3.3, 3.62, 'metal', { colour: green, sides: 5, cap: true });
  // oval() starts at half a turn and puts its corners there, so the faces lie
  // between. To the right of face i, seen from the street, is face i + 1.
  const edge = (a + 0.012) * Math.tan(Math.PI / n), paste = (i, from, to, y0, y1, spot) => {
    const t = Math.PI - (i + 0.5) / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), at = (u, y) => [c * (a + 0.012) + s * u, y, s * (a + 0.012) - c * u];
    here.sign(at(from, y0), at(to, y0), at(to, y1), at(from, y1), spot);
  };
  let next = Math.floor(r() * POSTERS);
  for (let i = 0; i < n; i += 2) {
    // A big one round the corner of two faces, or small ones over each other.
    if (r() < 0.55) { const y = 0.44 + r() * 0.16, w = edge + 0.21 + r() * 0.02, high = w * 2 / 0.667, spot = next++; paste(i, edge - w, edge, y, y + high, posterSign(spot, 0, 0.5)); paste(i + 1, -edge, w - edge, y, y + high, posterSign(spot, 0.5, 1)); }
    else for (const k of [0, 1]) for (let q = 0; q < 3; q++) { if (r() < 0.12) continue; const w = 0.2 + r() * 0.02, y = 0.42 + q * 0.7 + r() * 0.03, x = (r() - 0.5) * 0.05; paste(i + k, x - w, x + w, y, y + w * 2 / 0.667, posterSign(next++)); }
  }
}

/** A stall that sells papers, or coffee, or flowers: open at the front, somebody inside. */
function kiosk(f, here, r, grow) {
  const w = 1.25, d = 1.7, h = 2.45, colour = [0x24453a, 0x27364a, 0x6d2a26, 0x3b3d3f][Math.floor(r() * 4)], what = Math.floor(r() * 3), o = { colour };
  f.box(-w, 0, -d, w, 0.98, 0, 'metal', o); f.box(-w, 0.98, -d, w, h, -d + 0.05, 'metal', { ...o, top: null }); for (const e of [-1, 1]) f.box(Math.min(e * w, e * (w - 0.05)), 0.98, -d, Math.max(e * w, e * (w - 0.05)), h, 0, 'metal', { ...o, top: null });
  f.box(-w - 0.16, h, -d - 0.12, w + 0.16, h + 0.42, 0.18, 'metal', { ...o, under: true, top: 'metal' }); here.sign([-w + 0.1, h + 0.05, 0.192], [w - 0.1, h + 0.05, 0.192], [w - 0.1, h + 0.37, 0.192], [-w + 0.1, h + 0.37, 0.192], shopSign([24, 0, 5][what] % 30));
  f.dim = 0.35; f.sheet([-w + 0.06, 1.0, -d + 0.06], [w - 0.06, 1.0, -d + 0.06], [w - 0.06, h, -d + 0.06], [-w + 0.06, h, -d + 0.06], 'plaster', { colour: 0xd9d2c0 });
  for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) f.box(-w + 0.16 + i * 0.32, 1.35 + k * 0.48, -d + 0.07, -w + 0.4 + i * 0.32, 1.35 + k * 0.48 + 0.2 + r() * 0.12, -d + 0.2, 'plaster', { colour: COVERS[Math.floor(r() * COVERS.length)] });
  f.dim = 0;
  // The awning, in stripes, and what is laid out under it.
  const cloth = [0xe9e4d6, colour]; for (let i = 0; i < 8; i++) { const a = -w - 0.1 + i * (2 * w + 0.2) / 8, b = a + (2 * w + 0.2) / 8; f.sheet([a, h - 0.32, 1.0], [b, h - 0.32, 1.0], [b, h, 0.18], [a, h, 0.18], 'plaster', { colour: cloth[i & 1], both: true }); f.sheet([a, h - 0.5, 1.0], [b, h - 0.5, 1.0], [b, h - 0.32, 1.0], [a, h - 0.32, 1.0], 'plaster', { colour: cloth[i & 1], both: true }); }
  if (what === 2) for (let i = 0; i < 6; i++) { const x = -w + 0.2 + i * 0.42, z = 0.36 + (i & 1) * 0.3; f.post(x, z, 0.14, 0, 0.36, 'metal', { colour: 0x8a9290, sides: 8, foot: 0.11 }); grow(x, 0.26, z, 'bougainvillea', 0.42 + r() * 0.14); }
  else { f.box(-w + 0.05, 0.98, -0.16, w - 0.05, 1.02, 0.34, 'planks', { colour: 0xb59a74, under: true }); for (let i = 0; i < 6; i++) f.box(-w + 0.14 + i * 0.4, 1.02, -0.06, -w + 0.44 + i * 0.4, 1.05 + r() * 0.06, 0.28, 'plaster', { colour: COVERS[Math.floor(r() * COVERS.length)] }); }
  here.person({ x: (r() - 0.5) * 0.9, y: 0.12, z: -0.72, yaw: (r() - 0.5) * 0.5, standing: true, shade: 0.5 }); if (r() < 0.75) here.person({ x: (r() - 0.5) * 1.6, z: 1.3 + r() * 0.5, yaw: Math.PI + (r() - 0.5) * 0.7, standing: true });
}

/** Three hoops to lock a bicycle to. */
function rack(f) { for (const x of [-0.8, 0, 0.8]) { for (const e of [-0.32, 0.32]) f.post(x, e, 0.024, 0, 0.66, 'metal', { colour: 0x9aa1a1, sides: 5 }); f.rod([x, 0.66, -0.32], [x, 0.8, -0.16], 0.024, 0.024, 'metal', { colour: 0x9aa1a1, sides: 5 }); f.rod([x, 0.8, -0.16], [x, 0.8, 0.16], 0.024, 0.024, 'metal', { colour: 0x9aa1a1, sides: 5 }); f.rod([x, 0.8, 0.16], [x, 0.66, 0.32], 0.024, 0.024, 'metal', { colour: 0x9aa1a1, sides: 5 }); } }

/** A raised bed with a young tree in it and a seat all round. */
function bed(f, grow, r) {
  const half = 1.7, stone = 0xa8a297; f.walls(rect(-half, -half, half, half), 0, 0.46, 'plaster', { colour: stone }); f.lid(rect(-half, -half, half, half), 0.46, 'plaster', { colour: stone }); f.lid(rect(-half + 0.42, -half + 0.42, half - 0.42, half - 0.42), 0.465, 'plaster', { colour: EARTH });
  grow(0, 0.42, 0, 'young', 0.82 + r() * 0.24); for (const [x, z] of [[-0.75, -0.7], [0.72, -0.62], [-0.66, 0.74], [0.7, 0.72]]) if (r() < 0.8) grow(x, 0.42, z, 'shrub', 0.44 + r() * 0.2);
}

/**
 * @param {object} kit      { f, shops: boards with the town's lettering, crowd, group, built: (x, z, room) => whether a stand is there }
 * @param {object} busy     stretches already built on beside the lap, by side
 * @param {Array}  keepOff  [x, z, room] of what stands on the pavement already
 * @param {Array}  trees    { name, x, y, z, square }: `square`, the way its pit is turned
 * @returns {Array}  plants for the planters: { x, y, z, name, size }
 */
export function dressPavement(plan, lap, { f, shops, crowd, group, built }, busy, keepOff, trees) {
  const r = makeRandom('pavement'), town = makeSites({ lap, f, signs: shops, crowd, group }), plants = [], put = [], L = lap.length, { armco } = lap;
  const straight = Math.atan2(0.1899, 0.9818);
  for (const t of trees) {
    const half = PIT[t.name], away = plan.near(t.x, t.z);
    if (!half || t.y > 1 || away > armco + 70 || (plan.at(t.x, t.z) === GREEN && away > armco + 5.2)) continue;
    town.at(t.x, t.z, t.square ?? straight).open(72); pit(f, half * Math.min(1.1, t.size));
  }

  const near = trees.filter((t) => PIT[t.name] && plan.near(t.x, t.z) < armco + 62);
  const full = (x, z, room) => built(x, z, room + 1.2) || near.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (room + PIT[t.name] * 1.05) ** 2) || keepOff.some(([a, b, own]) => (a - x) ** 2 + (b - z) ** 2 < (room + own * 0.7) ** 2) || put.some(([a, b, own]) => (a - x) ** 2 + (b - z) ** 2 < (room + own) ** 2);
  const free = (side, a, b) => !busy[side].some(([c, d]) => [-L, 0, L].some((k) => a < d + k && b > c + k));
  const paved = (x, z, room) => [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([u, v]) => { const k = plan.at(x + u, z + v), away = plan.near(x + u, z + v) - armco; return k !== WATER && k !== BUILT && k !== STREET && away > 1 && (k !== GREEN || away < 5); });
  const grower = (here) => (x, y, z, name = 'shrub', size = 0.42 + r() * 0.16) => { const [px, pz] = here.to(x, z); plants.push({ x: px, y, z: pz, name, size }); };
  const seat = (here) => {
    bench(f, 0, 0); bin(f, 1.5, -0.1); for (const e of [-0.45, 0.45]) if (r() < 0.4) here.person({ x: e, y: 0.42, z: 0.04, yaw: (r() - 0.5) * 0.5 });
  };

  // ---- along the lap, between the fence and the trees ----
  for (const side of [IN, OUT]) for (let s = 8 + r() * 6; s < L - 8; s += 5 + r() * 8) {
    const pick = r(), off = 2.7 + r() * 0.9, p = lap.beside(s, side, off), room = 1.15;
    if (!free(side, s - 1.8, s + 1.8) || !paved(p.x, p.z, 1.6) || full(p.x, p.z, room)) continue;
    const here = town.site(s, side, off).open(73), grow = grower(here); put.push([p.x, p.z, room]);
    if (pick < 0.32) seat(here); else if (pick < 0.62) planter(f, grow, r); else if (pick < 0.76) cabinet(f, r); else if (pick < 0.88) rack(f); else { bin(f, 0, 0); }
  }
  // ---- farther back, where there is room: stalls and columns ----
  for (const side of [IN, OUT]) for (let s = 30 + r() * 40; s < L - 20; s += 34 + r() * 46) {
    const big = r() < 0.5, room = big ? 2.1 : 1.1, off = 6.2 + r() * 2.4, p = lap.beside(s, side, off);
    if (!free(side, s - 3, s + 3) || !paved(p.x, p.z, room + 0.7) || full(p.x, p.z, room)) continue;
    const here = town.site(s, side, off).open(74); put.push([p.x, p.z, room]);
    if (big) kiosk(f, here, r, grower(here)); else column(f, here, r);
  }
  // ---- open squares: beds with a seat round them, and what a stall leaves room for ----
  for (let u = -560; u < 700; u += 12.5) for (let v = -330; v < 420; v += 12.5) {
    const [x, z] = onGrid(u + (r() - 0.5) * 2.4, v + (r() - 0.5) * 2.4), away = plan.near(x, z) - armco, pick = r();
    if (away < 8 || away > 58 || plan.at(x, z) !== FREE || !paved(x, z, 5) || full(x, z, 3.4) || pick > 0.72) continue;
    const here = town.at(x, z, straight + (pick < 0.5 ? 0 : Math.round(r() * 3) * Math.PI / 2)).open(75), grow = grower(here); put.push([x, z, 2.4]);
    if (pick < 0.3) bed(f, grow, r); else if (pick < 0.42) { planter(f, grow, r, { long: 1.9, deep: 0.6 }); } else if (pick < 0.5) kiosk(f, here, r, grow); else if (pick < 0.56) column(f, here, r); else seat(here);
  }
  return plants;
}
