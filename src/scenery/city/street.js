/**
 * What stands about in the streets: lamps with banners, signals and direction
 * boards, a footbridge full of flowers, benches along the water, shelters,
 * parasols, cars at the kerb, and people behind the fence.
 *
 * plan.js says where the streets are; this furnishes them, by the metre along
 * the lap. All of it goes into the town's own fabric, boards and crowd.
 */
import { bannerSign, roadSign, wordSign } from '../signs.js';
import { chair } from '../trackside/landmarks.js';
import { makeSites } from '../trackside/site.js';
import { makeCars } from '../trackside/vehicles.js';
import { makeRandom } from '../rng.js';
import { outline } from './fabric.js';
import { IN, OUT } from './plan.js';

const { rect, oval } = outline;
const STEEL = 0x555c60, PALE = 0xb4b9b9, DARK = 0x17191b;

/** A tapered mast with an arm that leans out over the road. */
function lamp(f) {
  const top = 9.4, rise = 1.15, reach = 2.7, y = top - rise;
  f.post(0, 0, 0.15, 0, 0.85, 'metal', { colour: STEEL, sides: 8, foot: 0.17 }); f.post(0, 0, 0.066, 0.85, y, 'metal', { colour: STEEL, sides: 8, foot: 0.105 });
  let last = [0, y, 0]; for (let k = 1; k <= 5; k++) { const a = k / 5 * Math.PI / 2, to = [0, y + Math.sin(a) * rise, (1 - Math.cos(a)) * reach]; f.rod(last, to, 0.066 - k * 0.005, 0.061 - k * 0.005, 'metal', { colour: STEEL, sides: 6 }); last = to; }
  f.box(-0.15, top - 0.05, reach - 0.12, 0.15, top + 0.055, reach + 0.72, 'metal', { colour: 0x7d8487 }); f.lid(rect(-0.12, reach - 0.02, 0.12, reach + 0.68), top - 0.055, 'plaster', { colour: 0xeef0ea, up: false });
}

/** A banner on a lamp post, across the pavement. The words climb it, as there is no room for them any other way. */
function pennant(f, here, word) {
  const y0 = 3.9, y1 = 7.2, z0 = -0.74, z1 = -0.12; for (const h of [y0 - 0.03, y1 + 0.03]) f.rod([0, h, 0], [0, h, z0 - 0.05], 0.018, 0.014, 'metal', { colour: STEEL, sides: 4 });
  here.sign([0, y0, z0], [0, y1, z0], [0, y1, z1], [0, y0, z1], wordSign(word, 1), { both: true });
}

/** A slim post with a lantern on it, for the walk along the water. */
function lantern(f, x, z) {
  f.post(x, z, 0.075, 0, 0.5, 'metal', { colour: STEEL, sides: 8, foot: 0.1 }); f.post(x, z, 0.04, 0.5, 3.7, 'metal', { colour: STEEL, sides: 8, foot: 0.055 });
  f.walls(oval(x, z, 0.11, 0.11, 8), 3.7, 4.12, 'plaster', { colour: 0xe8eae2, to: oval(x, z, 0.17, 0.17, 8) }); f.walls(oval(x, z, 0.3, 0.3, 8), 4.12, 4.26, 'metal', { colour: STEEL, to: oval(x, z, 0.06, 0.06, 8) }); f.lid(oval(x, z, 0.3, 0.3, 8), 4.12, 'metal', { colour: STEEL, up: false }); f.lid(oval(x, z, 0.06, 0.06, 8), 4.26, 'metal', { colour: STEEL });
}

/** Timber slats on two castings. Its sitter faces +z. */
export function bench(f, x, z) {
  const wood = 0x8b6a49; for (const e of [-0.78, 0.78]) { f.box(x + e - 0.03, 0, z - 0.24, x + e + 0.03, 0.4, z + 0.2, 'metal', { colour: STEEL }); f.beam([x + e, 0.86, z - 0.36], [x + e, 0.4, z - 0.2], 0.05, 0.05, 0.05, 'metal', { colour: STEEL }); }
  for (const d of [-0.14, 0.0, 0.14]) f.box(x - 0.95, 0.4, z + d - 0.055, x + 0.95, 0.44, z + d + 0.055, 'planks', { colour: wood, under: true }); for (const [y, d] of [[0.55, -0.24], [0.73, -0.3]]) f.box(x - 0.95, y, z + d - 0.03, x + 0.95, y + 0.12, z + d, 'planks', { colour: wood, under: true });
}

/** Three lamps in a dark board, none of them lit: the lap has no use for them. Faces +x or -x. */
function signal(f, x, y, z, e) {
  f.box(x - 0.09, y - 0.1, z - 0.33, x + 0.02, y + 1.24, z + 0.33, 'metal', { colour: DARK, under: true }); for (const k of [0, 1, 2]) { const h = y + 0.06 + k * 0.35, px = x - e * 0.09 + (e < 0 ? 0.02 : 0); f.box(Math.min(px, px - e * 0.13), h, z - 0.16, Math.max(px, px - e * 0.13), h + 0.31, z + 0.16, 'metal', { colour: 0x33383a, under: true }); } const a = e > 0 ? x + 0.021 : x - 0.091; f.box(Math.min(a, a + e * 0.02), y - 0.05, z - 0.28, Math.max(a, a + e * 0.02), y + 1.19, z + 0.28, 'metal', { colour: DARK, under: true });
  for (const [k, colour] of [[0, 0x123a24], [1, 0x4a320c], [2, 0x4c100d]]) { const h = y + 0.22 + k * 0.35, px = a + e * 0.035; f.disc(px, h, z, 0.125, 0.03, 'metal', { colour, sides: 10 }); const x0 = Math.min(px, px + e * 0.24), x1 = Math.max(px, px + e * 0.24); f.box(x0, h + 0.115, z - 0.15, x1, h + 0.145, z + 0.15, 'metal', { colour: DARK, under: true }); for (const d of [-0.15, 0.13]) f.box(x0, h - 0.05, z + d, x1, h + 0.115, z + d + 0.02, 'metal', { colour: DARK, under: true }); }
}

/** Signals on a mast at the corner of a street, with an arm out over the lanes. */
function signals(f, e, arm) {
  f.post(0, 0, 0.08, 0, arm ? 6.3 : 3.6, 'metal', { colour: PALE, sides: 8, foot: 0.13, cap: true }); signal(f, 0.1 * e, 2.4, 0, e);
  if (arm) { f.rod([0, 6.05, 0], [0, 6.35, 5.6], 0.07, 0.045, 'metal', { colour: PALE, sides: 6 }); signal(f, 0.06 * e, 5.75, 5.3, e); }
}

/** Green boards on an arm over the road: what lies ahead when there is no race. */
function directions(f, here, e, rows) {
  const wide = 4.6, high = 0.76, y = 5.75, z1 = 6.2, z0 = z1 - wide, px = e * 0.18; f.post(0, 0, 0.17, 0, y + rows.length * high + 0.1, 'metal', { colour: PALE, sides: 10, foot: 0.24, cap: true });
  for (const h of [y + 0.5, y + rows.length * high - 0.45]) f.rod([0, h, 0], [0, h, z1 - 0.2], 0.1, 0.075, 'metal', { colour: PALE, sides: 6 });
  const box = [Math.min(px, px - e * 0.06), y - 0.05, z0 - 0.05, Math.max(px, px - e * 0.06), y + rows.length * high + 0.05, z1 + 0.05]; f.box(...box, 'metal', { colour: 0x8d9496, under: true });
  rows.forEach((row, k) => { const h = y + (rows.length - 1 - k) * high, x = px + e * 0.012, a = e > 0 ? z1 : z0, b = e > 0 ? z0 : z1; here.sign([x, h, a], [x, h, b], [x, h + high, b], [x, h + high, a], roadSign(row)); });
}

/** A place to wait for a bus, with an advertiser's panel at one end. */
function shelter(f, here, r, row) {
  const w = 2.3, top = 2.5; for (const x of [-w, 0, w]) f.box(x - 0.045, 0, -1.02, x + 0.045, top, -0.93, 'metal', { colour: STEEL, top: null }); f.box(-w - 0.25, top, -1.25, w + 0.25, top + 0.13, 0.45, 'metal', { colour: 0xdfe1df, under: true }); f.box(-w - 0.26, top - 0.02, 0.44, w + 0.26, top + 0.16, 0.48, 'metal', { colour: 0x24506b });
  f.sheet([-w + 0.05, 0.25, -0.96], [w - 0.05, 0.25, -0.96], [w - 0.05, top - 0.12, -0.96], [-w + 0.05, top - 0.12, -0.96], 'smoke', { colour: 0xffffff, bay: 1.5, floor: 4, both: true }); f.box(-1.5, 0.42, -0.86, 1.1, 0.48, -0.5, 'planks', { colour: 0x8b6a49, under: true }); for (const x of [-1.3, 0.9]) f.box(x - 0.03, 0, -0.82, x + 0.03, 0.42, -0.54, 'metal', { colour: STEEL, top: null });
  f.box(w - 0.02, 0.2, -0.86, w + 0.14, 2.2, 0.3, 'metal', { colour: DARK }); here.sign([w + 0.152, 0.4, -0.68], [w + 0.152, 2.1, -0.68], [w + 0.152, 2.1, -0.36], [w + 0.152, 0.4, -0.36], wordSign(row, 0)); for (let k = 0; k < 3; k++) if (r() < 0.6) here.person(r() < 0.5 ? { x: -1.1 + k * 0.7, y: 0.42, z: -0.62, yaw: (r() - 0.5) * 0.4, shade: 0.6 } : { x: -1.4 + k, z: 0.1, yaw: (r() - 0.5) * 1.2, standing: true, shade: 0.8 });
}

/** A table under a parasol, and whoever is sitting at it. */
function parasol(f, out, r, x, z, cloth) {
  f.post(x, z, 0.022, 0, 2.75, 'metal', { colour: 0xe2e0d8, sides: 5 }); f.post(x, z, 0.4, 0.71, 0.74, 'plaster', { colour: 0xe9e6dd, sides: 10, cap: true }); f.post(x, z, 0.05, 0, 0.7, 'metal', { colour: DARK, sides: 6, foot: 0.22 });
  const rim = (k) => oval(x, z, k, k, 8); f.walls(rim(1.38), 2.12, 2.28, 'plaster', { colour: cloth }); f.walls(rim(1.38), 2.28, 2.8, 'plaster', { colour: cloth, to: rim(0.04) }); f.dim = 0.5; f.walls([...rim(1.36)].reverse(), 2.12, 2.78, 'plaster', { colour: cloth, to: [...rim(0.05)].reverse() }); f.dim = 0;
  for (let k = 0; k < 3; k++) { const a = r() * 0.6 + k * 2.1, px = x + Math.sin(a) * 0.86, pz = z + Math.cos(a) * 0.86; if (r() < 0.75) out.person({ x: px, y: 0.42, z: pz, yaw: a + Math.PI, shade: 0.55 }); f.box(px - 0.2, 0.4, pz - 0.2, px + 0.2, 0.44, pz + 0.2, 'plaster', { colour: 0x3b3f41, under: true }); for (const u of [-0.17, 0.17]) for (const v of [-0.17, 0.17]) f.box(px + u - 0.013, 0, pz + v - 0.013, px + u + 0.013, 0.4, pz + v + 0.013, 'metal', { colour: DARK, top: null }); }
}

/**
 * The footbridge: a slim deck on round piers, planters along both sides, and
 * a stair down to each pavement. Its own frame is the site's on one side of
 * the road; `over` is the distance between the two barriers.
 */
function footbridge(f, here, over, row) {
  const deck = 6.35, thick = 0.62, half = 1.55, back = 2.7, cream = 0xe6e1d3, z0 = -back, z1 = over + back;
  f.box(-half, deck - 0.14, z0, half, deck, z1, 'concrete', { colour: cream }); f.walls(rect(-half + 0.35, z0, half - 0.35, z1), deck - thick, deck - 0.14, 'concrete', { colour: cream }); f.lid(rect(-half + 0.35, z0, half - 0.35, z1), deck - thick, 'concrete', { colour: cream, up: false }); f.lid(rect(-half, z0, half, z1), deck - 0.141, 'plaster', { colour: cream, up: false });
  for (const z of [z0 + 0.75, z1 - 0.75]) { f.post(0, z, 0.36, 0, deck - thick, 'plaster', { colour: cream, sides: 14 }); f.box(-0.6, deck - thick - 0.32, z - 0.42, 0.6, deck - thick, z + 0.42, 'concrete', { colour: cream, under: true, top: null }); }
  // A trough of earth along each side, the advertiser's cloth under it, a rail over it.
  for (const e of [-1, 1]) {
    const a = e * half, b = e * (half + 0.46), x = [Math.min(a, b), Math.max(a, b)]; f.box(x[0], deck + 0.12, z0, x[1], deck + 0.62, z1, 'plaster', { colour: cream, under: true, top: null }); f.lid(rect(x[0] + 0.05, z0 + 0.05, x[1] - 0.05, z1 - 0.05), deck + 0.56, 'plaster', { colour: 0x4a3826 });
    f.box(Math.min(a, a + e * 0.06), deck - 0.1, z0, Math.max(a, a + e * 0.06), deck + 0.6, z1, 'plaster', { colour: cream, top: null }); for (const y of [0.8, 1.02]) f.rod([a - e * 0.05, deck + y, z0], [a - e * 0.05, deck + y, z1], 0.022, 0.022, 'metal', { colour: PALE, sides: 4 }); for (let z = z0 + 0.1; z <= z1; z += (z1 - z0 - 0.2) / 14) f.post(a - e * 0.05, z, 0.02, deck, deck + 1.02, 'metal', { colour: PALE, sides: 4 });
    const px = b + e * 0.02, y0 = deck - 0.92, y1 = deck + 0.1, c = [over / 2 + 7.65, over / 2 - 7.65], [p, q] = e > 0 ? c : [c[1], c[0]]; f.box(Math.min(px - e * 0.05, px - e * 0.02), y0 - 0.03, c[1] - 0.05, Math.max(px - e * 0.05, px - e * 0.02), y1 + 0.03, c[0] + 0.05, 'metal', { colour: STEEL, under: true }); here.sign([px, y0, p], [px, y0, q], [px, y1, q], [px, y1, p], bannerSign(row, 0, 15.3, 1.02));
  }
  // Stairs: forty treads and a landing, running away from the bridge along each pavement.
  for (const [zc, e] of [[z0 - 1.05, 1], [z1 + 1.05, -1]]) {
    const n = 38, go = 0.29, up = deck / n, w = 1.05, far = zc + (zc < over / 2 ? -w : w); f.box(-half, deck - 0.24, zc - w, half, deck, zc + w, 'concrete', { colour: cream, under: true });
    for (const [a, b] of [[[-half, far], [half, far]], [[-e * half, zc - w], [-e * half, zc + w]]]) { for (const y of [0.35, 0.68, 1.02]) f.rod([a[0], deck + y, a[1]], [b[0], deck + y, b[1]], 0.022, 0.022, 'metal', { colour: PALE, sides: 4 }); for (let k = 0; k <= 4; k++) f.post(a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4, 0.02, deck, deck + 1.02, 'metal', { colour: PALE, sides: 4 }); }
    for (let i = 0; i < n - 1; i++) { const x = e * (half + i * go), y = deck - (i + 1) * up, x2 = x + e * go; f.lid(rect(Math.min(x, x2), zc - w, Math.max(x, x2), zc + w), y, 'concrete', { colour: cream }); const q = [[x, y, zc + w * e], [x, y, zc - w * e], [x, y + up, zc - w * e], [x, y + up, zc + w * e]]; f.sheet(...q, 'plaster', { colour: 0xcac4b4 }); }
    const end = e * (half + (n - 1) * go); for (const d of [-1, 1]) { const z = zc + d * w, a = [e * half, deck, z], b = [end, up, z]; f.beam([a[0], a[1] + 0.12, z], [b[0], b[1] + 0.12, z], 0.12, 0.5, 0.5, 'plaster', { colour: cream }); f.rod([a[0], deck + 1.0, z], [b[0], up + 1.0, z], 0.024, 0.024, 'metal', { colour: PALE, sides: 5 }); for (let k = 0; k <= 7; k++) { const t = k / 7; f.post(a[0] + (b[0] - a[0]) * t, z, 0.018, deck + (up - deck) * t, deck + (up - deck) * t + 1.0, 'metal', { colour: PALE, sides: 4 }); } }
    f.dim = 0.4; const u = [[e * half, deck - 0.24], [end, 0.0]]; const s = [[u[0][0], u[0][1], zc - w * e], [u[0][0], u[0][1], zc + w * e], [u[1][0], u[1][1], zc + w * e], [u[1][0], u[1][1], zc - w * e]]; f.sheet(...s, 'plaster', { colour: cream, both: true }); f.dim = 0; f.post(e * (half + go * n * 0.52), zc, 0.2, 0, deck * 0.46, 'plaster', { colour: cream, sides: 10 });
  }
  return { deck, half, z0, z1 };
}

/**
 * @param {object} kit   { f, signs (the circuit's sheet), shops (the town's), crowd }
 * @param {object} busy  stretches already built on beside the lap, by side
 * @returns {{ keepOff, flowers }}  ground to leave free of trees, and where the footbridge's plants go
 */
export function furnish(group, plan, lap, { f, signs, shops, crowd }, busy) {
  const r = makeRandom('street'), track = makeSites({ lap, f, signs, crowd, group }), town = makeSites({ lap, f, signs: shops, crowd, group }), keepOff = [], flowers = [], L = lap.length;
  const free = (side, a, b = a) => !busy[side].some(([c, d]) => [-L, 0, L].some((k) => a < d + k && b > c + k)), { armco } = lap;
  const clear = (side, s, out) => { const p = lap.beside(s, side, out); return plan.at(p.x, p.z) !== 2 && plan.at(p.x, p.z) !== 3 && plan.near(p.x, p.z) > armco + out - 0.8; };

  // ---- the footbridge over the long straight ----
  { const s = 557, here = track.site(s, IN, 0).open(64), { deck, half, z0, z1 } = footbridge(f, here, armco * 2, 3);
    for (const e of [-1, 1]) for (let z = z0 + 0.5; z < z1; z += 0.74) { const [x, zz] = here.to(e * (half + 0.23), z); flowers.push([x, deck + 0.5, zz]); }
    for (const [side, from, to] of [[IN, -4, 15], [OUT, -4, 15]]) { busy[side].push([s - 5, s + 5]); for (let t = from; t <= to; t += 1.5) { const p = side === IN ? here.to(t, -3.75) : here.to(-t, armco * 2 + 3.75); keepOff.push([p[0], p[1], 2.6]); } } }

  // ---- signals and boards ----
  const mouths = []; for (const st of plan.streets) for (const t of [0, st.length]) { const x = st.x + st.dx * t, z = st.z + st.dz * t; if (plan.near(x, z) < armco + 6) mouths.push({ x, z }); }
  /** Which metre of the lap a point is beside, and on which side. */
  const nearest = (x, z) => { let best = 1e9, at = 0; for (let s = 0; s < L; s += 2) { const p = lap.beside(s, 1, -armco), d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; at = s; } } const p = lap.beside(at, 1, -armco); return [at, (x - p.x) * p.ox + (z - p.z) * p.oz > 0 ? 1 : -1]; };
  // Side +1 has its x against the traffic and side -1 along it, so `side` is also the way to face the drivers.
  for (const m of mouths) { const [s, side] = nearest(m.x, m.z); if (!free(side, s - 7.5, s + 7.5)) continue; track.site(s + 6.2, side, 1.5).open(70); signals(f, side, true); track.site(s - 6.2, side, 1.5).open(71); signals(f, side, false); busy[side].push([s - 7.5, s - 4.9], [s + 4.9, s + 7.5]); }
  for (const [s, side, rows] of [[262, OUT, [0, 1]], [452, OUT, [0, 1, 2]], [1652, IN, [2, 1]], [2090, IN, [2, 0, 1]]]) { const here = town.site(s, side, 1.7); if (!free(side, s - 2, s + 2)) continue; here.open(75); directions(f, here, side, rows); busy[side].push([s - 2.4, s + 2.4]); }

  // ---- lamps ----
  const posts = []; { const step = L / Math.round(L / 27); for (let k = 0; k < Math.round(L / step); k++) for (const side of [1, -1]) { const s = (k + (side > 0 ? 0 : 0.5)) * step; if (!free(side, s - 0.8, s + 0.8) || !clear(side, s, 1.7)) continue; const here = track.site(s, side, 1.7).open(66); lamp(f); if (Math.floor(k / 5) % 3 < 2) posts.push({ s, side, here, word: (Math.floor(k / 5) * 2 + (side > 0 ? 0 : 3)) % 6 }); } }

  // ---- shelters ----
  for (const [s, side] of [[438, IN], [604, OUT], [905, OUT], [1772, IN], [2070, IN]]) if (free(side, s - 3, s + 3)) { shelter(f, track.site(s, side, 3.2).open(67), r, Math.floor(r() * 6)); busy[side].push([s - 3.4, s + 3.4]); for (const x of [-1.6, 0, 1.6]) { const p = lap.beside(s + x, side, 3); keepOff.push([p.x, p.z, 2.2]); } }

  // ---- tables on the pavement ----
  for (const [from, to, side, off, cloth] of [[222, 282, IN, 5.4, 0xefe9da], [216, 246, OUT, 9.2, 0x2c4a3e], [470, 482, IN, 4.6, 0xefe9da], [1968, 2010, IN, 6.8, 0x8f3a30], [1052, 1066, OUT, 9, 0xefe9da]]) for (let s = from; s < to; s += 3.7 + r() * 1.4) { const here = track.site(s, side, off + r() * 1.2).open(68); if (r() < 0.12 || !free(side, s - 1, s + 1)) continue; parasol(f, here, r, 0, 0, cloth); keepOff.push([...here.to(0, 0), 1.8]); }

  // ---- along the water ----
  { const Q = plan.quay; let run = 0, k = 0; for (let i = 0; i + 1 < Q.length; i++) { const [ax, az] = Q[i], [bx, bz] = Q[i + 1], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, yaw = Math.atan2(-dz, dx);
    for (let t = (8.5 - run % 8.5) % 8.5; t < l; t += 8.5, k++) {
      const x = ax + dx * t, z = az + dz * t, room = plan.near(x + dz * 3, z - dx * 3) - armco; if (x < -120 || x > 830 || room < 3.4) continue;
      const here = track.at(x, z, yaw); here.open(69); if (k % 2 === 0) lantern(f, 0, -1.9); else if (r() < 0.7) { bench(f, 0, -2.4); keepOff.push([...here.to(0, -2.4), 1.4]); for (const e of [-0.45, 0.45]) if (r() < 0.45) here.person({ x: e, y: 0.42, z: -2.36, yaw: (r() - 0.5) * 0.4 }); }
      if (r() < 0.2) { f.post(1.9, -1.8, 0.24, 0, 0.92, 'metal', { colour: 0x39484a, sides: 10, cap: true }); }
      for (let n = r() < 0.4 ? 1 + Math.floor(r() * 3) : 0, x0 = (r() - 0.5) * 6; n > 0; n--) { const lean = r() < 0.6; here.person({ x: x0 + n * 0.62, z: lean ? -0.86 : -1.6 - r() * 2.5, yaw: lean ? (r() - 0.5) * 0.5 : r() * 6.28, standing: true }); }
    } run += l; } }

  // ---- people at the fence ----
  for (const [from, to, side, share] of [[226, 300, IN, 0.8], [226, 330, OUT, 0.7], [420, 640, IN, 0.62], [400, 640, OUT, 0.5], [672, 800, OUT, 0.75], [700, 790, IN, 0.5], [846, 1040, IN, 0.5], [836, 1040, OUT, 0.45], [1090, 1280, IN, 0.35], [1302, 1500, OUT, 0.55], [1510, 1650, IN, 0.5], [1704, 1950, OUT, 0.6], [1740, 1940, IN, 0.35], [1960, 2140, IN, 0.55], [2170, 2210, OUT, 0.9], [2230, 2400, OUT, 0.5]]) for (let s = from + r() * 8; s < to; s += 13 + r() * 9) {
    if (r() > share || !free(side, s - 4, s + 4)) continue; const here = track.site(s, side, 1.6).open(0), n = 3 + Math.floor(r() * r() * 14);
    for (let k = 0; k < n; k++) { const x = (r() + r() - 1) * 6.2, z = -r() * r() * 3.4, back = r() < 0.12; const [wx, wz] = here.to(x, z); if (plan.at(wx, wz) === 3 || plan.near(wx, wz) < armco + 1.1) continue; here.person({ x, z, yaw: (r() - 0.5) * (back ? 5 : 0.9), standing: true, shade: 0.9 }); }
  }
  // A few have brought a chair.
  for (const [s, side] of [[866, IN], [884, IN], [1118, IN], [1430, IN], [2244, OUT], [2296, OUT]]) for (let k = 0; k < 5; k++) { const here = track.site(s + k * 0.95, side, 5.6 + r()).open(14); chair(f, r, 0, 0); if (r() < 0.8) here.person({ x: 0, y: 0.42, z: -0.02, yaw: (r() - 0.5) * 0.4 }); keepOff.push([...here.to(0, 0), 1.2]); }

  // ---- cars at the kerb ----
  const cars = makeCars(group, 'parked', 230);
  for (const st of plan.streets) {
    if (st.half < 3.4 || st.length < 26 || st.half > 5.2) continue; const quiet = r();
    for (const e of [1, -1]) for (let t = 9 + r() * 5; t < st.length - 9; t += 5.7 + r() * 0.7) { const off = e * (st.half - 1.15), x = st.x + st.dx * t - st.dz * off, z = st.z + st.dz * t + st.dx * off, near = plan.near(x, z); if (near < armco + 11 || near > 118 || r() > 0.42 + quiet * 0.4) continue; cars.add(x, z, Math.atan2(st.dx, st.dz) + (e > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.04, { y: 0.0, kind: [0, 1, 3, 1, 0, 4][Math.floor(r() * 5.4)] }); }
  }
  cars.finish();
  return { keepOff, flowers, parkStreets: cars.show, posts,
    /** Once the trees have their places: banners on the posts that no crown has grown round. */
    hang(trees) { for (const { here, word } of posts) { const [x, z] = here.to(0, -0.43); if (!trees.some((t) => t.crown > 1.2 && Math.hypot(t.x - x, t.z - z) < t.crown * 0.94 + 0.2)) pennant(f, here.open(66), word); } } };
}
