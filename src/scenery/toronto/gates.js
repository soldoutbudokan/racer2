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

/** Bodies built of rings: each [height, half width, half depth, x aside, z aside]. */
function figure(f, x, z, y, k, rings, { turn = 0, folds = 0, colour = STATUE } = {}) {
  const N = 14, c = Math.cos(turn), s = Math.sin(turn);
  f.skin(rings.map(([h, w, d, ax = 0, az = 0], j) => { const row = []; for (let i = 0; i <= N; i++) { const a = -i / N * Math.PI * 2, ripple = 1 + folds * Math.sin(a * 7 + j * 0.7) * Math.max(0, 1 - h / 4.6), u = Math.cos(a) * w * ripple + ax, v = Math.sin(a) * d * ripple + az; row.push([x + (u * c + v * s) * k, y + h * k, z + (v * c - u * s) * k]); } return row; }), 'plaster', { colour });
}

const BODY = [[0, 0.95, 0.8], [0.5, 0.86, 0.74], [1.4, 0.68, 0.6, 0.02, 0.06], [2.4, 0.56, 0.5, 0.03, 0.12], [3.0, 0.5, 0.4, 0.02, 0.16], [3.45, 0.38, 0.3, 0, 0.17], [3.9, 0.46, 0.34, 0, 0.2], [4.3, 0.52, 0.32, 0, 0.18], [4.55, 0.4, 0.24, 0, 0.17], [4.66, 0.15, 0.15, 0, 0.18], [4.8, 0.15, 0.15, 0, 0.2], [4.92, 0.24, 0.26, 0, 0.22], [5.15, 0.27, 0.3, 0, 0.23], [5.4, 0.2, 0.22, 0, 0.22], [5.52, 0.04, 0.05, 0, 0.22]];

/** A wing: feathers in three ranks along a spine that rises, bends and droops. */
function wing(f, x, z, y, k, e) {
  const spine = [[0.2, 4.0], [0.9, 4.9], [1.5, 5.9], [1.9, 6.7], [2.35, 7.0], [2.7, 6.8]], long = [2.6, 3.1, 3.5, 3.3, 2.6, 1.5];
  const rows = [0, 0.35, 0.7, 1].map((t) => spine.map(([a, h], i) => { const back = -0.42 - 0.35 * Math.sin(t * Math.PI) - i * 0.07, fan = 0.2 + i * 0.05; return [x + e * (a + fan * t * long[i] * 0.45) * k, y + (h - (1 - t) * 0 - t * long[i]) * k, z + back * k]; }));
  const list = e > 0 ? [...rows].reverse() : [...rows].reverse().map((r) => [...r].reverse());
  f.skin(list, 'plaster', { colour: STATUE, both: true });
  f.skin(list.map((r) => r.map(([a, b, c]) => [a, b, c + 0.16 * k])), 'plaster', { colour: STATUE, both: true });
  for (let i = 0; i + 1 < spine.length; i++) f.rod([x + e * spine[i][0] * k, y + spine[i][1] * k, z - (0.42 + i * 0.07 - 0.08) * k], [x + e * spine[i + 1][0] * k, y + spine[i + 1][1] * k, z - (0.42 + (i + 1) * 0.07 - 0.08) * k], (0.2 - i * 0.02) * k, (0.18 - i * 0.02) * k, 'plaster', { colour: STATUE, sides: 7 });
  for (let i = 0; i < 6; i++) { const [a, h] = spine[i], fan = 0.2 + i * 0.05, tip = [x + e * (a + fan * long[i] * 0.45) * k, y + (h - long[i]) * k, z - (0.42 + i * 0.07) * k + 0.1 * k]; f.rod([x + e * a * k, y + h * k, z - (0.34 + i * 0.07) * k], tip, 0.12 * k, 0.05 * k, 'plaster', { colour: STATUE, sides: 5 }); }
}

function victory(f, x, y, z, k) {
  figure(f, x, z, y, k, BODY, { folds: 0.1 });
  for (const e of [-1, 1]) wing(f, x, z, y, k, e);
  const limb = (a, b, r0, r1) => f.rod(a.map((v, i) => [x, y, z][i] + v * k), b.map((v, i) => [x, y, z][i] + v * k), r0 * k, r1 * k, 'plaster', { colour: STATUE, sides: 7 });
  // The right arm up with the crown, the left holding a lamp.
  limb([-0.46, 4.4, 0.2], [-0.72, 5.3, 0.42], 0.15, 0.12); limb([-0.72, 5.3, 0.42], [-0.62, 6.4, 0.55], 0.12, 0.08);
  for (let i = 0; i < 10; i++) { const p = (j) => { const a = j / 10 * Math.PI * 2; return [-0.62 + Math.cos(a) * 0.32, 6.62, 0.55 + Math.sin(a) * 0.32]; }; limb(p(i), p(i + 1), 0.07, 0.07); }
  limb([0.46, 4.35, 0.2], [0.78, 3.7, 0.45], 0.15, 0.11); limb([0.78, 3.7, 0.45], [0.66, 3.95, 1.0], 0.11, 0.08);
  limb([0.66, 3.95, 1.0], [0.66, 4.35, 1.02], 0.12, 0.05);
}

/** A sea horse with somebody astride: one at each side of her plinth. */
function rider(f, x, y, z, e, k) {
  const at = (a, b, c) => [x + e * a * k, y + b * k, z + c * k], limb = (a, b, r0, r1) => f.rod(at(...a), at(...b), r0 * k, r1 * k, 'plaster', { colour: STATUE, sides: 8 });
  limb([-1.5, 0.35, -0.1], [0.4, 0.8, 0], 0.32, 0.5); limb([0.4, 0.8, 0], [1.15, 1.55, 0.05], 0.48, 0.3); limb([1.15, 1.5, 0.05], [1.35, 2.15, 0.08], 0.28, 0.2); limb([1.3, 2.2, 0.08], [1.85, 1.85, 0.14], 0.2, 0.11);
  limb([1.0, 1.2, 0.22], [1.75, 1.0, 0.3], 0.13, 0.09); limb([1.75, 1.0, 0.3], [1.85, 0.45, 0.3], 0.09, 0.08); limb([-1.5, 0.35, -0.1], [-2.3, 0.75, -0.2], 0.28, 0.12); limb([-2.3, 0.75, -0.2], [-2.7, 0.35, -0.2], 0.12, 0.2);
  limb([-0.15, 1.0, 0.05], [-0.1, 2.05, 0.1], 0.3, 0.26); limb([-0.1, 2.15, 0.1], [-0.1, 2.55, 0.14], 0.16, 0.17); limb([-0.05, 1.95, 0.3], [0.85, 1.75, 0.3], 0.1, 0.08); limb([-0.1, 1.1, 0.35], [0.4, 0.45, 0.5], 0.16, 0.11);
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
    figure(f, e * 6.08, z - way * 0.1, TOP + 2.2, 0.55, BODY, { folds: 0.08, turn: way > 0 ? 0 : Math.PI });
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
