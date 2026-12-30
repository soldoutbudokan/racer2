/**
 * The Princes' Gates, 1927: a triumphal arch in cast stone with a colonnade of
 * nine columns either side, one for each province there then was, a curved
 * pylon at each end, and on top Winged Victory holding out a crown.
 *
 * The front straight runs right at them. Everything is drawn in the arch's own
 * frame: x across, z toward the circuit, feet at y 0.
 */
import * as THREE from 'three';
import { inset, outline } from '../city/fabric.js';

const { rect, oval } = outline;
const STONE = 0xe2d6bd, PALE = 0xeadfc9, SHADE = 0xcfc1a5, STATUE = 0xe9e3d4;
export const GATES = { x: 1.1, z: 262.9 };

/** A stack of mouldings: [height, how far it stands out] from the foot up. */
function mould(f, x0, z0, x1, z1, y, rows, colour = STONE) {
  for (const [high, out] of rows) { f.box(x0 - out, y, z0 - out, x1 + out, y + high, z1 + out, 'plaster', { colour, under: true }); y += high; }
  return y;
}

/** A column: base, a shaft that swells and narrows, a capital with a ring of leaves. */
function column(f, x, z, r, y0, y1, { order = 'doric', half = false } = {}) {
  const high = y1 - y0, colour = PALE;
  f.box(x - r * 1.45, y0, z - r * 1.45, x + r * 1.45, y0 + r * 0.5, z + r * 1.45, 'plaster', { colour: STONE });
  f.post(x, z, r * 1.12, y0 + r * 0.5, y0 + r * 0.95, 'plaster', { colour, sides: 16, foot: r * 1.36, cap: true });
  const cap = order === 'corinthian' ? r * 2.2 : r * 0.9, foot = y0 + r * 0.95, top = y1 - cap, ring = (y, rr) => { const row = []; for (let i = 0; i <= 20; i++) { const a = -i / 20 * Math.PI * 2; row.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr]); } return row; }, rows = [];
  for (const [t, k] of [[0, 1], [0.33, 0.985], [0.66, 0.93], [1, 0.85]]) rows.push(ring(foot + (top - foot) * t, r * k));
  if (order === 'corinthian') for (const [t, k] of [[0.02, 0.97], [0.07, 0.88], [0.3, 1.02], [0.36, 0.94], [0.62, 1.1], [0.68, 1.02], [0.94, 1.42]]) rows.push(ring(top + cap * t, r * k));
  else for (const [t, k] of [[0.05, 0.96], [0.2, 0.86], [0.55, 0.92], [0.85, 1.3]]) rows.push(ring(top + cap * t, r * k));
  f.skin(rows, 'plaster', { colour });
  f.box(x - r * 1.4, y1 - cap * 0.12, z - r * 1.4, x + r * 1.4, y1, z + r * 1.4, 'plaster', { colour: STONE, under: true });
}

/** A wall with a round-headed opening, both faces and the lining of the arch. */
function arched(f, x0, x1, y0, y1, half, spring, z0, z1) {
  const N = 20, arc = []; for (let i = 0; i <= N; i++) { const a = Math.PI - i / N * Math.PI; arc.push([Math.cos(a) * half, spring + Math.sin(a) * half]); }
  for (const [z, way] of [[z1, 1], [z0, -1]]) {
    // Piers either side, then what is above the ring in upright strips.
    const face = (a, b, c, d) => (way > 0 ? f.sheet(a, b, c, d, 'ashlar', { colour: 0xffffff }) : f.sheet(b, a, d, c, 'ashlar', { colour: 0xffffff }));
    face([x0, y0, z], [-half, y0, z], [-half, y1, z], [x0, y1, z]); face([half, y0, z], [x1, y0, z], [x1, y1, z], [half, y1, z]);
    for (let i = 0; i < N; i++) { const [ax, ay] = arc[i], [bx, by] = arc[i + 1]; face([ax, ay, z], [bx, by, z], [bx, y1, z], [ax, y1, z]); }
    // The ring of dressed stones round it, a little proud, and its keystone.
    const out = 0.16 * way; for (let i = 0; i < N; i++) { const a = Math.PI - i / N * Math.PI, b = Math.PI - (i + 1) / N * Math.PI, p = (t, r, d) => [Math.cos(t) * r, spring + Math.sin(t) * r, z + d]; const q = [p(a, half, out), p(b, half, out), p(b, half + 0.62, out), p(a, half + 0.62, out)]; if (way > 0) f.sheet(q[0], q[1], q[2], q[3], 'plaster', { colour: i % 2 ? PALE : STONE }); else f.sheet(q[1], q[0], q[3], q[2], 'plaster', { colour: i % 2 ? PALE : STONE }); f.sheet(...(way > 0 ? [p(a, half + 0.62, out), p(b, half + 0.62, out), p(b, half + 0.62, 0), p(a, half + 0.62, 0)] : [p(b, half + 0.62, out), p(a, half + 0.62, out), p(a, half + 0.62, 0), p(b, half + 0.62, 0)]), 'plaster', { colour: SHADE }); }
    f.box(-0.5, spring + half - 0.1, Math.min(z, z + way * 0.42), 0.5, spring + half + 1.25, Math.max(z, z + way * 0.42), 'plaster', { colour: PALE, under: true });
    // The string the arch springs from.
    for (const e of [-1, 1]) f.box(Math.min(e * half, e * (half + 1.3)), spring - 0.35, Math.min(z, z + way * 0.2), Math.max(e * half, e * (half + 1.3)), spring, Math.max(z, z + way * 0.2), 'plaster', { colour: PALE, under: true });
  }
  f.dim = 0.35;
  const lining = [[-half, y0], ...arc, [half, y0]]; for (let i = 0; i + 1 < lining.length; i++) { const [ax, ay] = lining[i], [bx, by] = lining[i + 1]; if (Math.hypot(bx - ax, by - ay) < 1e-3) continue; f.sheet([bx, by, z1 + 0.16], [ax, ay, z1 + 0.16], [ax, ay, z0 - 0.16], [bx, by, z0 - 0.16], 'ashlar', { colour: 0xffffff }); }
  f.dim = 0;
}

/**
 * Bodies built of rings: each [height, half width, half depth, x aside, z aside].
 * `folds` pleats the cloth, deep at the hem and gone by `waist`; a pleat is a
 * sharp valley between round ridges, which is what makes stone read as cloth.
 */
function figure(f, x, z, y, k, rings, { turn = 0, folds = 0, pleats = 9, waist = 4.4, colour = STATUE } = {}) {
  const N = folds ? 44 : 18, c = Math.cos(turn), s = Math.sin(turn);
  f.skin(rings.map(([h, w, d, ax = 0, az = 0]) => { const row = []; for (let i = 0; i <= N; i++) { const a = -i / N * Math.PI * 2, deep = folds * Math.max(0, 1 - h / waist) ** 0.7, ripple = 1 + deep * (Math.abs(Math.sin(a * pleats / 2 + h * 0.35)) * 1.7 - 1), u = Math.cos(a) * w * ripple + ax, v = Math.sin(a) * d * ripple + az; row.push([x + (u * c + v * s) * k, y + h * k, z + (v * c - u * s) * k]); } return row; }), 'plaster', { colour });
}

// A standing woman: a skirt blown back round the legs, one knee forward, hips, a girdle, breast and shoulders; then the neck and head.
const DRESS = [[0, 1.12, 0.98, 0, -0.18], [0.12, 1.08, 0.94, 0, -0.17], [0.7, 0.92, 0.8, 0.01, -0.1], [1.5, 0.76, 0.66, 0.03, 0.02], [2.15, 0.66, 0.56, 0.05, 0.1], [2.75, 0.58, 0.47, 0.04, 0.12], [3.2, 0.47, 0.37, 0.02, 0.12], [3.42, 0.4, 0.31, 0, 0.12]];
const TORSO = [[3.36, 0.42, 0.33, 0, 0.12], [3.44, 0.44, 0.35, 0, 0.12], [3.52, 0.4, 0.31, 0, 0.13], [3.8, 0.45, 0.37, 0, 0.17], [4.02, 0.49, 0.41, 0, 0.19], [4.2, 0.52, 0.36, 0, 0.17], [4.4, 0.54, 0.29, 0, 0.13], [4.54, 0.42, 0.24, 0, 0.12], [4.64, 0.2, 0.17, 0, 0.13], [4.72, 0.145, 0.145, 0, 0.15], [4.86, 0.14, 0.145, 0, 0.17]];
const HEAD = [[4.8, 0.06, 0.08, 0, 0.27], [4.85, 0.13, 0.17, 0, 0.24], [4.95, 0.185, 0.23, 0, 0.22], [5.08, 0.21, 0.26, 0, 0.21], [5.2, 0.225, 0.275, 0, 0.19], [5.24, 0.26, 0.31, 0, 0.17], [5.38, 0.25, 0.31, 0, 0.14], [5.5, 0.18, 0.23, 0, 0.12], [5.57, 0.03, 0.04, 0, 0.12]];
function woman(f, x, z, y, k, turn = 0) {
  figure(f, x, z, y, k, DRESS, { turn, folds: 0.13, pleats: 13, waist: 3.9 }); figure(f, x, z, y, k, TORSO, { turn }); figure(f, x, z, y, k, HEAD, { turn });
  const c = Math.cos(turn), s = Math.sin(turn), at = ([u, h, v]) => [x + (u * c + v * s) * k, y + h * k, z + (v * c - u * s) * k];
  // A nose, the hair gathered behind, and a fold of cloth over the hips.
  f.rod(at([0, 5.18, 0.44]), at([0, 5.03, 0.5]), 0.02 * k, 0.035 * k, 'plaster', { colour: STATUE, sides: 5 }); f.rod(at([0, 5.3, -0.1]), at([0, 5.12, -0.24]), 0.17 * k, 0.1 * k, 'plaster', { colour: STATUE, sides: 8 });
  for (let i = 0; i < 7; i++) { const a = -0.5 + i * 0.32, b = a + 0.34, p = (t, q) => at([Math.cos(t) * -0.62 + 0.03, 3.25 - q * 0.62 - 0.16 * Math.sin(q * 9), 0.1 + Math.sin(t) * 0.52]); f.rod(p(a, i / 7), p(b, (i + 1) / 7), 0.085 * k, 0.085 * k, 'plaster', { colour: STATUE, sides: 6 }); }
  return (a, b, r0, r1) => f.rod(at(a), at(b), r0 * k, r1 * k, 'plaster', { colour: STATUE, sides: 9 });
}

/** One feather: a long leaf with a ridge down it, from root to tip. */
function feather(f, root, tip, wide, lift) {
  const N = 5, d = tip.map((v, i) => v - root[i]), l = Math.hypot(d[0], d[1]) || 1, ax = -d[1] / l, ay = d[0] / l, rows = [];
  for (let i = 0; i <= N; i++) { const t = i / N, w = wide * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.25))) * (t > 0.82 ? Math.sqrt(Math.max(0, 1 - ((t - 0.82) / 0.18) ** 2)) + 0.05 : 1), p = root.map((v, q) => v + d[q] * t), sag = 0.12 * Math.sin(t * Math.PI) * wide; rows.push([-1, -0.35, 0, 0.35, 1].map((e) => [p[0] + ax * w * e, p[1] + ay * w * e, p[2] + sag + lift * (1 - Math.abs(e)) ** 0.6])); }
  f.skin(rows, 'plaster', { colour: STATUE, both: true });
}
/** A wing, half open and lifted: long feathers behind, two ranks of short ones over their roots, and the arm of it in front. */
function wing(f, x, y, z, k, e) {
  const SPINE = [[0.22, 4.15], [0.62, 4.62], [0.98, 5.28], [1.26, 6.05], [1.52, 6.8], [1.86, 7.3]], n = SPINE.length - 1, on = (t) => { const i = Math.min(n - 1, Math.floor(t * n)), q = t * n - i; return [SPINE[i][0] + (SPINE[i + 1][0] - SPINE[i][0]) * q, SPINE[i][1] + (SPINE[i + 1][1] - SPINE[i][1]) * q]; }, at = (u, h, v) => [x + e * u * k, y + h * k, z + v * k];
  for (const [count, scale, wide, depth] of [[15, 1, 0.2, -0.62], [13, 0.62, 0.19, -0.5], [11, 0.34, 0.17, -0.4]]) for (let i = 0; i < count; i++) {
    const t = i / (count - 1), [u, h] = on(t), turn = -1.45 + 2.45 * t ** 1.35, long = (1.75 + 1.35 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62)) * scale;
    feather(f, at(u, h, depth - 0.02 * (i % 2)), at(u + Math.cos(turn) * long, h + Math.sin(turn) * long, depth - 0.3 * scale - 0.02 * (i % 2)), wide * k, 0.045 * k);
  }
  for (let i = 0; i < n; i++) f.rod(at(...SPINE[i], -0.36), at(...SPINE[i + 1], -0.36), (0.19 - i * 0.022) * k, (0.17 - i * 0.022) * k, 'plaster', { colour: STATUE, sides: 9 });
}

function victory(f, x, y, z, k) {
  const limb = woman(f, x, z, y, k); for (const e of [-1, 1]) wing(f, x, y, z, k, e);
  // The right arm up with the crown, the left holding a lamp.
  limb([-0.5, 4.34, 0.14], [-0.8, 5.1, 0.4], 0.15, 0.115); limb([-0.8, 5.1, 0.4], [-0.62, 6.1, 0.58], 0.115, 0.07); limb([-0.62, 6.1, 0.58], [-0.6, 6.34, 0.6], 0.085, 0.07);
  const ring = (j) => { const a = j / 14 * Math.PI * 2; return [-0.6 + Math.cos(a) * 0.33, 6.72 + Math.sin(a) * 0.33, 0.6]; }; for (let i = 0; i < 14; i++) limb(ring(i), ring(i + 1), 0.085, 0.06);
  limb([0.5, 4.32, 0.14], [0.86, 3.62, 0.36], 0.15, 0.11); limb([0.86, 3.62, 0.36], [0.66, 3.86, 1.0], 0.11, 0.075); limb([0.66, 3.78, 1.02], [0.66, 4.02, 1.02], 0.05, 0.13); limb([0.66, 4.02, 1.02], [0.66, 4.34, 1.02], 0.12, 0.02);
}

/** A sea horse with somebody astride: one at each side of her plinth, rearing away from it. */
function rider(f, x, y, z, e, k) {
  const at = (a, b, c) => [x + e * a * k, y + b * k, z + c * k], limb = (a, b, r0, r1) => f.rod(at(...a), at(...b), r0 * k, r1 * k, 'plaster', { colour: STATUE, sides: 10 });
  // A line of rounds is a body: [x, y, z, radius].
  const body = (list) => { for (let i = 0; i + 1 < list.length; i++) limb(list[i].slice(0, 3), list[i + 1].slice(0, 3), list[i][3], list[i + 1][3]); };
  // The horse: barrel, chest, an arched neck, a long head; forelegs pawing; behind, a fish's tail in a coil.
  body([[-1.9, 0.42, -0.05, 0.26], [-1.4, 0.45, -0.03, 0.42], [-0.8, 0.62, 0, 0.52], [-0.1, 0.78, 0, 0.54], [0.5, 0.98, 0, 0.54], [0.85, 1.35, 0, 0.42], [1.02, 1.8, 0, 0.32], [1.2, 2.2, 0, 0.26], [1.42, 2.42, 0, 0.22], [1.66, 2.3, 0, 0.19], [1.98, 1.98, 0, 0.12], [2.08, 1.88, 0, 0.09]]);
  for (let i = 0; i < 9; i++) { const t = i / 8; limb([0.62 + 0.7 * t, 1.42 + 1.08 * t, 0], [0.38 + 0.66 * t, 1.5 + 1.2 * t, -0.04], 0.1, 0.05); }                      // mane
  for (const c of [-0.08, 0.08]) limb([1.36, 2.55, c], [1.32, 2.78, c * 1.5], 0.06, 0.015);
  body([[0.7, 1.0, 0.24, 0.24], [1.35, 1.12, 0.3, 0.15], [1.62, 0.72, 0.3, 0.1], [1.6, 0.4, 0.3, 0.12]]); body([[0.7, 1.0, -0.24, 0.24], [1.5, 1.35, -0.28, 0.14], [1.9, 1.05, -0.28, 0.09], [1.95, 0.78, -0.28, 0.12]]);
  body([[-1.9, 0.42, -0.05, 0.26], [-2.35, 0.62, -0.1, 0.2], [-2.55, 1.05, -0.1, 0.16], [-2.3, 1.4, -0.1, 0.12], [-2.0, 1.45, -0.1, 0.1]]); feather(f, at(-2.05, 1.42, -0.1), at(-1.6, 1.95, -0.12), 0.24 * k, 0.05 * k); feather(f, at(-2.05, 1.42, -0.1), at(-1.45, 1.35, -0.12), 0.24 * k, 0.05 * k);
  // The rider: thighs over its back, a leaning trunk, one hand in the mane and the other flung back.
  for (const c of [-1, 1]) body([[-0.35, 1.38, c * 0.2, 0.22], [0.1, 1.1, c * 0.5, 0.19], [-0.12, 0.5, c * 0.56, 0.12], [0.08, 0.3, c * 0.56, 0.1]]);
  body([[-0.38, 1.3, 0, 0.27], [-0.34, 1.62, 0, 0.23], [-0.22, 1.98, 0, 0.31], [-0.16, 2.2, 0, 0.29], [-0.13, 2.34, 0, 0.13], [-0.1, 2.48, 0.01, 0.12], [-0.06, 2.6, 0.01, 0.19], [-0.05, 2.76, 0.01, 0.18], [-0.05, 2.9, 0.01, 0.06]]);
  body([[-0.14, 2.18, 0.28, 0.13], [0.3, 1.98, 0.36, 0.1], [0.8, 1.98, 0.14, 0.07]]); body([[-0.14, 2.18, -0.28, 0.13], [-0.55, 2.3, -0.4, 0.1], [-0.95, 2.62, -0.4, 0.07]]);
}

export function buildGates(f, flags) {
  const Z = [-2.75, 2.75], X = 7.4, SPRING = 7.1, HALF = 3.75, TOP = 13.4;
  f.begin(GATES.x, GATES.z, Math.PI, 901);
  // Steps and the plinth it all stands on.
  f.box(-X - 1.2, 0, Z[0] - 1.6, -HALF, 0.35, Z[1] + 1.6, 'plaster', { colour: SHADE }); f.box(HALF, 0, Z[0] - 1.6, X + 1.2, 0.35, Z[1] + 1.6, 'plaster', { colour: SHADE });
  arched(f, -X, X, 0, TOP, HALF, SPRING, ...Z);
  for (const e of [-1, 1]) { const x = e * X; f.sheet(...(e > 0 ? [[x, 0, Z[1]], [x, 0, Z[0]], [x, TOP, Z[0]], [x, TOP, Z[1]]] : [[x, 0, Z[0]], [x, 0, Z[1]], [x, TOP, Z[1]], [x, TOP, Z[0]]]), 'ashlar', { colour: 0xffffff }); }
  // Pairs of columns before each pier, front and back, on pedestals.
  for (const way of [1, -1]) for (const e of [-1, 1]) {
    const z = way * (Z[1] + 0.95), a = Math.min(e * 4.55, e * 7.55), b = Math.max(e * 4.55, e * 7.55);
    f.box(a, 0.35, Math.min(way * Z[1], way * (Z[1] + 1.75)), b, 1.95, Math.max(way * Z[1], way * (Z[1] + 1.75)), 'ashlar', { colour: 0xffffff }); f.box(a - 0.1, 1.95, Math.min(way * Z[1], way * (Z[1] + 1.87)), b + 0.1, 2.15, Math.max(way * Z[1], way * (Z[1] + 1.87)), 'plaster', { colour: PALE, under: true });
    for (const c of [5.25, 6.9]) column(f, e * c, z, 0.52, 2.15, TOP - 0.05, { order: 'corinthian' });
    // The entablature breaks forward over them.
    mould(f, a + 0.02, Math.min(way * Z[1], z + way * 0.62), b - 0.02, Math.max(way * Z[1], z + way * 0.62), TOP - 0.05, [[0.75, 0], [0.1, 0.1], [0.85, 0.02], [0.18, 0.2], [0.2, 0.42], [0.16, 0.55]]);
    // Something stands on each, against the attic.
    { const turn = way > 0 ? 0 : Math.PI, limb = woman(f, e * 6.08, z - way * 0.1, TOP + 2.2, 0.55, turn); for (const q of [-1, 1]) { limb([q * 0.5, 4.32, 0.14], [q * 0.68, 3.55, 0.3], 0.15, 0.11); limb([q * 0.68, 3.55, 0.3], [q * 0.16, 3.62, 0.62], 0.11, 0.08); } limb([0, 3.1, 0.62], [0, 4.0, 0.6], 0.2, 0.24); }
  }
  let y = mould(f, -X, Z[0], X, Z[1], TOP, [[0.7, 0.02], [0.1, 0.12], [0.85, 0.04], [0.18, 0.22], [0.2, 0.44], [0.16, 0.58]]);
  // Teeth under the cornice.
  for (const way of [1, -1]) for (let x = -X + 0.3; x < X; x += 0.62) f.box(x - 0.16, TOP + 1.68, Math.min(way * (Z[1] + 0.02), way * (Z[1] + 0.3)), x + 0.16, TOP + 1.86, Math.max(way * (Z[1] + 0.02), way * (Z[1] + 0.3)), 'plaster', { colour: PALE, under: true });
  // The attic, with a panel for the inscription.
  const attic = y; f.box(-X + 0.9, y, Z[0] + 0.5, X - 0.9, y + 2.9, Z[1] - 0.5, 'ashlar', { colour: 0xffffff });
  for (const way of [1, -1]) { const z = way * (Z[1] - 0.5); f.box(-4.7, y + 0.5, Math.min(z, z + way * 0.12), 4.7, y + 2.45, Math.max(z, z + way * 0.12), 'plaster', { colour: PALE, under: true }); }
  y = mould(f, -X + 0.9, Z[0] + 0.5, X - 0.9, Z[1] - 0.5, y + 2.9, [[0.14, 0.12], [0.2, 0.34], [0.14, 0.44]]);
  // Steps up to her plinth.
  y = mould(f, -4.2, -1.7, 4.2, 1.7, y, [[0.5, 0]]); y = mould(f, -2.9, -1.4, 2.9, 1.4, y, [[0.55, 0]]); const low = y; y = mould(f, -1.35, -1.15, 1.35, 1.15, y, [[0.25, 0.14], [1.15, 0], [0.16, 0.16]]);
  for (const e of [-1, 1]) { rider(f, e * 2.95, low - 0.55, 0.35, e, 0.85); f.box(-X + 1.5 + (e + 1) * (X - 2.35), low - 1.05, -0.8, -X + 3.2 + (e + 1) * (X - 2.35), low + 0.1, 0.8, 'plaster', { colour: PALE }); }
  victory(f, 0, y, 0, 1.12);
  const boards = [[-4.6, attic + 0.55, 2.38], [4.6, attic + 2.4, 2.38]];

  // ---- the colonnades ----
  for (const e of [-1, 1]) {
    const x0 = X + 0.02, x1 = 35.2, at = (a, b) => [Math.min(e * a, e * b), Math.max(e * a, e * b)], DEEP = 1.15;
    const [a, b] = at(x0, x1); f.box(a, 0, -DEEP - 0.5, b, 0.45, DEEP + 0.5, 'plaster', { colour: SHADE });
    for (let i = 0; i < 9; i++) for (const z of [-0.62, 0.62]) if (i || true) column(f, e * (x0 + 1.75 + i * (x1 - x0 - 2.6) / 8), z, 0.42, 0.45, 8.5);
    mould(f, a, -DEEP, b, DEEP, 8.5, [[0.95, 0], [0.1, 0.1], [0.75, 0], [0.16, 0.16], [0.18, 0.34], [0.14, 0.44]]);
    f.box(a, 10.78, -DEEP + 0.35, b, 11.25, DEEP - 0.35, 'plaster', { colour: STONE });
    // The pylon at the end, bending away from the road.
    const front = [], back = []; for (let k = 0; k <= 8; k++) { const t = k / 8, turn = t * 0.9, r = 11.5, cx = x1 + Math.sin(turn) * r, cz = -(1 - Math.cos(turn)) * r; const nx = Math.sin(turn), nz = Math.cos(turn); front.push([e * (cx + nx * 1.35), cz + nz * 1.35]); back.push([e * (cx - nx * 1.35), cz - nz * 1.35]); }
    let ring = [...front, ...[...back].reverse()]; if (e < 0) ring = ring.reverse(); const wall = (p, y0, y1, look) => { f.walls(p, y0, y1, look, { colour: 0xffffff, bay: 40, floor: 40 }); f.lid(p, y1, 'plaster', { colour: PALE }); };
    wall(ring, 0, 12.2, 'ashlar'); wall(inset(ring, -0.3), 12.2, 12.55, 'plaster'); f.lid(inset(ring, -0.3), 12.2, 'plaster', { colour: SHADE, up: false }); wall(inset(ring, 0.4), 12.55, 13.4, 'plaster');
    // Flags along the top, nine a side.
    for (let i = 0; i < 9; i++) { const x = e * (x0 + 1.75 + i * (x1 - x0 - 2.6) / 8); f.post(x, 0, 0.035, 11.25, 16.4, 'metal', { colour: 0xe6e7e4, sides: 6, foot: 0.06 }); f.post(x, 0, 0.09, 16.4, 16.56, 'metal', { colour: 0xc9a13b, sides: 6, cap: true }); flags(GATES.x - x, 16.2, GATES.z); }
  }
  return { boards, frame: [GATES.x, GATES.z, Math.PI] };
}


/** The words cut in the attic, both faces: dark in the letters, a lit edge below them. */
export function carveNames(group, { boards }) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 208; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [text, y, size] of [["THE PRINCES' GATES", 74, 78], ['MCMXXVII', 154, 50]]) { g.font = `600 ${size}px "Trajan Pro", "Times New Roman", "Liberation Serif", serif`; g.letterSpacing = '10px'; g.fillStyle = 'rgba(255,250,235,0.75)'; g.fillText(text, 512, y + 2.5, 980); g.fillStyle = 'rgba(66,54,36,0.86)'; g.fillText(text, 512, y, 980); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.9, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), [lo, hi] = boards, wide = hi[0] - lo[0], high = hi[1] - lo[1];
  for (const way of [1, -1]) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), material); mesh.name = 'gate-names'; mesh.position.set(GATES.x, (lo[1] + hi[1]) / 2, GATES.z + way * 2.385); if (way < 0) mesh.rotation.y = Math.PI; mesh.receiveShadow = true; group.add(mesh); }
}
