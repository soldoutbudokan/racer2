/**
 * The bodies of vehicles that are only parked.
 *
 * Each is a smooth shell with the wheel arches cut into it, built from a few
 * lines drawn along it: its waist, its profile down the middle, and the line
 * where the side windows meet the roof. All that lies flat on it (windows,
 * seals, shut lines, lamps, grilles, wheels) is painted on one sheet
 * (bodyPaint.js), which is laid out along the same lines.
 *
 * Metres: x across, y up from the ground, z ahead.
 */
import * as THREE from 'three';

// Lines are [z, y] from the nose to the tail; a third `1` marks a sharp bend. `glass` is [z, y, x, bend]: from the foot of
// the windscreen, over the doors, to the foot of the rear screen. `round` is how far the corners reach back, nose and tail.
const HATCH = { half: 0.895, nose: 2.14, tail: -2.14, round: [0.74, 0.5], wheel: 0.318, axles: [1.28, -1.34], low: 0.19,
  waist: [[2.14, 0.665], [1.9, 0.735], [1.5, 0.83], [1.15, 0.885], [0.86, 0.915], [0, 0.945], [-1.2, 0.985], [-1.98, 0.995], [-2.14, 0.93]],
  mid: [[2.14, 0.72], [1.95, 0.785], [1.5, 0.885], [1.2, 0.935], [1.04, 0.955, 1], [0.62, 1.2], [0.26, 1.39, 1], [-0.05, 1.445], [-0.5, 1.465], [-1.2, 1.425], [-1.86, 1.335, 1], [-2.02, 1.0, 1], [-2.14, 0.945]],
  glass: [[0.86, 0.915, 0.815, 1], [0.5, 1.135, 0.72], [0.1, 1.34, 0.615], [-0.4, 1.405, 0.6], [-1.1, 1.375, 0.59], [-1.8, 1.275, 0.565, 1], [-1.98, 0.995, 0.75, 1]] };
const SALOON = { half: 0.915, nose: 2.36, tail: -2.36, round: [0.78, 0.6], wheel: 0.33, axles: [1.5, -1.32], low: 0.19,
  waist: [[2.36, 0.65], [2.1, 0.725], [1.6, 0.825], [1.15, 0.885], [0.86, 0.915], [0, 0.94], [-1.2, 0.97], [-1.95, 0.985], [-2.24, 0.98, 1], [-2.36, 0.9]],
  mid: [[2.36, 0.705], [2.1, 0.785], [1.6, 0.88], [1.2, 0.935], [1.05, 0.955, 1], [0.6, 1.185], [0.2, 1.37, 1], [-0.15, 1.42], [-0.55, 1.435], [-0.95, 1.4], [-1.18, 1.35, 1], [-1.55, 1.185], [-1.88, 1.045, 1], [-2.1, 1.05], [-2.27, 1.035, 1], [-2.36, 0.94]],
  glass: [[0.86, 0.915, 0.835, 1], [0.48, 1.125, 0.735], [0.06, 1.32, 0.625], [-0.45, 1.375, 0.61], [-0.9, 1.35, 0.6], [-1.22, 1.275, 0.59], [-1.6, 1.12, 0.665], [-1.95, 0.985, 0.78, 1]] };
const ESTATE = { half: 0.915, nose: 2.36, tail: -2.36, round: [0.78, 0.45], wheel: 0.33, axles: [1.5, -1.32], low: 0.19,
  waist: [[2.36, 0.65], [2.1, 0.725], [1.6, 0.825], [1.15, 0.885], [0.86, 0.915], [0, 0.94], [-1.2, 0.965], [-2.2, 0.98], [-2.36, 0.9]],
  mid: [[2.36, 0.705], [2.1, 0.785], [1.6, 0.88], [1.2, 0.935], [1.05, 0.955, 1], [0.6, 1.185], [0.2, 1.38, 1], [-0.15, 1.44], [-0.6, 1.465], [-1.4, 1.445], [-1.98, 1.385, 1], [-2.24, 0.99, 1], [-2.36, 0.93]],
  glass: [[0.86, 0.915, 0.835, 1], [0.48, 1.13, 0.735], [0.06, 1.33, 0.625], [-0.5, 1.4, 0.615], [-1.3, 1.38, 0.605], [-1.93, 1.31, 0.59, 1], [-2.18, 0.98, 0.76, 1]] };
const TALL = { half: 0.935, nose: 2.22, tail: -2.22, round: [0.66, 0.46], wheel: 0.365, axles: [1.34, -1.33], low: 0.27, clad: 1,
  waist: [[2.22, 0.83], [2.0, 0.905], [1.5, 0.985], [1.15, 1.02], [0.88, 1.045], [0, 1.07], [-1.2, 1.11], [-2.08, 1.12], [-2.22, 1.05]],
  mid: [[2.22, 0.89], [2.0, 0.965], [1.5, 1.04], [1.2, 1.07], [1.06, 1.09, 1], [0.68, 1.35], [0.32, 1.57, 1], [0.0, 1.63], [-0.45, 1.65], [-1.2, 1.62], [-1.92, 1.53, 1], [-2.1, 1.13, 1], [-2.22, 1.07]],
  glass: [[0.88, 1.045, 0.86, 1], [0.54, 1.285, 0.76], [0.16, 1.52, 0.665], [-0.4, 1.585, 0.665], [-1.2, 1.555, 0.65], [-1.87, 1.455, 0.615, 1], [-2.05, 1.12, 0.79, 1]] };
const VAN = { half: 0.95, nose: 2.48, tail: -2.48, round: [0.6, 0.2], wheel: 0.345, axles: [1.55, -1.45], low: 0.24, clad: 0.6,
  waist: [[2.48, 0.86], [2.25, 0.95], [1.95, 1.03], [1.62, 1.075], [0, 1.1], [-2.42, 1.1], [-2.48, 1.09]],
  mid: [[2.48, 0.93], [2.3, 1.0], [2.0, 1.09], [1.84, 1.13, 1], [1.4, 1.52], [1.02, 1.82, 1], [0.7, 1.92], [0.1, 1.965], [-1.6, 1.965], [-2.3, 1.94], [-2.48, 1.885]],
  glass: [[1.62, 1.075, 0.87, 1], [1.24, 1.46, 0.82], [0.84, 1.79, 0.765], [0.2, 1.865, 0.765], [-1.6, 1.865, 0.765], [-2.3, 1.845, 0.755], [-2.48, 1.81, 0.74]] };
// The motorhome's cab is the front of a van, a little larger; its house stands behind and over it.
const CAB = { ...VAN, scale: 1.09, until: 0.72 };
const HOUSE = { half: 1.15, nose: 3.02, tail: -3.45, round: [0.42, 0.24], low: 0.42, ledge: [1.72, 2.02], axles: [-2.05], wheel: 0.36, box: true,
  waist: [[3.02, 2.55], [2.6, 2.62], [1.7, 2.68], [-3.3, 2.68], [-3.45, 2.6]],
  mid: [[3.02, 2.7], [2.85, 2.86], [2.4, 2.98], [1.6, 3.02], [-2.9, 3.0], [-3.3, 2.94], [-3.45, 2.76]],
  glass: [[2.9, 2.62, 1.02, 1], [2.3, 2.9, 1.0], [1.5, 2.94, 1.0], [-3.1, 2.93, 1.0], [-3.36, 2.7, 1.02, 1]] };
const TRAILER = { half: 1.12, nose: 2.85, tail: -2.85, round: [0.34, 0.3], low: 0.4, axles: [-0.25], wheel: 0.325, box: true,
  waist: [[2.85, 1.02], [2.6, 1.55], [2.2, 2.2], [1.8, 2.32], [-2.1, 2.32], [-2.5, 2.1], [-2.72, 1.6], [-2.85, 1.1]],
  mid: [[2.85, 1.12], [2.72, 1.62], [2.46, 2.16], [2.05, 2.5], [1.4, 2.62], [-1.6, 2.62], [-2.2, 2.5], [-2.55, 2.2], [-2.74, 1.7], [-2.85, 1.2]],
  glass: [[2.55, 1.66, 1.01, 1], [2.2, 2.3, 0.96], [1.7, 2.53, 0.95], [-1.9, 2.53, 0.95], [-2.35, 2.28, 0.96], [-2.68, 1.7, 1.01, 1]] };

/** A smooth line through [z, ...] points that never swings past them, sharp where a point says so. */
function through(points, at, sharp) {
  const P = [...points].sort((a, b) => a[0] - b[0]), n = P.length, d = [], left = [], right = [];
  for (let i = 0; i + 1 < n; i++) d.push((P[i + 1][at] - P[i][at]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) {
    const a = d[i - 1], b = d[i];
    if (a === undefined || b === undefined || P[i][sharp]) { left.push(a ?? b); right.push(b ?? a); continue; }
    const m = a * b <= 0 ? 0 : 2 * a * b / (a + b); left.push(m); right.push(m);
  }
  return (z) => {
    if (z <= P[0][0]) return P[0][at]; if (z >= P[n - 1][0]) return P[n - 1][at];
    let i = 0; while (z > P[i + 1][0]) i++;
    const h = P[i + 1][0] - P[i][0], t = (z - P[i][0]) / h, u = 1 - t;
    return P[i][at] * (1 + 2 * t) * u * u + right[i] * h * t * u * u + P[i + 1][at] * t * t * (3 - 2 * t) - left[i + 1] * h * t * t * u;
  };
}

const POWER = 2.6, FINE = 48;
/** The lines of a body as functions, and the way round it from the middle of the nose to the middle of the tail. */
export function linesOf(K) {
  const { half, nose, tail, round: [a, b] } = K, P = [], q = 2 / POWER;
  for (let i = 0; i <= FINE; i++) { const t = i / FINE * Math.PI / 2; P.push([half * Math.sin(t) ** q, nose - a + a * Math.cos(t) ** q]); }
  for (let i = FINE; i >= 0; i--) { const t = i / FINE * Math.PI / 2; P.push([half * Math.sin(t) ** q, tail + b - b * Math.cos(t) ** q]); }
  const run = [0]; for (let i = 1; i < P.length; i++) run.push(run[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const find = (test) => { let i = 0; while (i < P.length - 2 && !test(i + 1)) i++; return i; };
  const part = (i, t) => run[i] + (run[i + 1] - run[i]) * Math.min(1, Math.max(0, t));
  const mid = through(K.mid, 1, 2), over = [[nose, 0]]; for (let i = 1; i <= 200; i++) { const z = nose + (tail - nose) * i / 200, [z0, t0] = over[i - 1]; over.push([z, t0 + Math.hypot(z - z0, mid(z) - mid(z0))]); }
  return {
    long: run[run.length - 1], over: over[200][1],
    waist: through(K.waist, 1, 2), mid, roofY: through(K.glass, 1, 3), roofX: through(K.glass, 2, 3), glazed: [K.glass[0][0], K.glass[K.glass.length - 1][0]],
    /** Metres round the body to a place on its side, its nose or its tail. */
    side(z) { const i = find((k) => P[k][1] <= z); return part(i, (P[i][1] - z) / (P[i][1] - P[i + 1][1] || 1)); },
    front(x) { const i = find((k) => P[k][0] >= x); return part(i, (x - P[i][0]) / (P[i + 1][0] - P[i][0] || 1)); },
    back(x) { let i = P.length - 2; while (i > 0 && P[i][0] < x) i--; return part(i, (P[i][0] - x) / (P[i][0] - P[i + 1][0] || 1)); },
    /** Metres over the body, down its middle, from the nose. */
    top(z) { const t = Math.min(199.999, Math.max(0, (nose - z) / (nose - tail) * 200)), i = Math.floor(t); return over[i][1] + (over[i + 1][1] - over[i][1]) * (t - i); },
    /** The outline seen from above, `s` metres round it. */
    at(s) { let i = 0; while (i < P.length - 2 && run[i + 1] < s) i++; const t = Math.min(1, Math.max(0, (s - run[i]) / (run[i + 1] - run[i]))), A = P[Math.max(0, i - 1)], B = P[Math.min(P.length - 1, i + 2)], x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t; let nx = A[1] - B[1], nz = B[0] - A[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l; if (s <= 0) { nx = 0; nz = 1; } if (s >= run[run.length - 1]) { nx = 0; nz = -1; } return { x, z, nx, nz }; },
  };
}

// How high a row of the side stands between the sill and the waist, and how far it is drawn in: at the side, the nose, the tail.
const ROWS = [[0, 0.055, 0.075, 0.07], [0.17, 0.006, 0.01, 0.0], [0.55, 0, 0, 0.02], [0.85, 0.02, 0.055, 0.06], [1, 0.075, 0.13, 0.1]];
const PLAIN = [[0, 0.02, 0.02, 0.02], [0.1, 0, 0, 0], [0.55, 0, 0, 0], [0.9, 0, 0, 0], [1, 0.012, 0.012, 0.012]];

/** Triangles by the part, with rounded normals: neighbours share theirs where they meet at less than forty degrees. */
function shellMaker() {
  const at = [], uv = [];
  const tri = (a, b, c, A, B, C) => {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    if (Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) < 1e-5) return;
    at.push(...a, ...b, ...c); uv.push(...A, ...B, ...C);
  };
  /** Corners anticlockwise from outside; `u` where each lies on the sheet, or one place for all four. */
  const quad = (p, u) => { const U = Array.isArray(u[0]) ? u : [u, u, u, u]; tri(p[0], p[1], p[2], U[0], U[1], U[2]); tri(p[0], p[2], p[3], U[0], U[2], U[3]); };
  /** The same on both sides of the car: `p` is given for x > 0. */
  const both = (p, u) => { const U = Array.isArray(u[0]) ? u : [u, u, u, u]; quad(p, U); quad([p[1], p[0], p[3], p[2]].map(([x, y, z]) => [-x, y, z]), [U[1], U[0], U[3], U[2]]); };
  function finish() {
    const n = at.length / 9, face = [], near = new Map(), key = (i) => `${Math.round(at[i * 3] * 500)},${Math.round(at[i * 3 + 1] * 500)},${Math.round(at[i * 3 + 2] * 500)}`;
    for (let t = 0; t < n; t++) {
      const p = at.slice(t * 9, t * 9 + 9), e = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], f = [p[6] - p[0], p[7] - p[1], p[8] - p[2]]; face.push(new THREE.Vector3(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]));
      for (let k = 0; k < 3; k++) { const id = key(t * 3 + k); if (!near.has(id)) near.set(id, []); near.get(id).push(t); }
    }
    const unit = face.map((v) => v.clone().normalize()), seen = new Map(), P = [], N = [], T = [], index = [], sum = new THREE.Vector3();
    for (let i = 0; i < n * 3; i++) {
      const t = Math.floor(i / 3), id = key(i); sum.set(0, 0, 0); for (const o of near.get(id)) if (unit[o].dot(unit[t]) > 0.76) sum.add(face[o]); sum.normalize();
      const whole = `${id} ${Math.round(sum.x * 40)},${Math.round(sum.y * 40)},${Math.round(sum.z * 40)} ${uv[i * 2].toFixed(4)},${uv[i * 2 + 1].toFixed(4)}`; let k = seen.get(whole);
      if (k === undefined) { k = P.length / 3; seen.set(whole, k); P.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]); N.push(sum.x, sum.y, sum.z); T.push(uv[i * 2], uv[i * 2 + 1]); }
      index.push(k);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(index); g.computeBoundingSphere();
    return g;
  }
  return { quad, both, tri, finish };
}

/**
 * One shell. `spot` says where it lies on the sheet: wall(s, y) for its side,
 * lid(t, x) for its top, dark for what is only black.
 * @param {boolean} far  a third of the triangles, all of whose corners are corners of the near one
 */
function addShell(m, K, spot, far, { until = null } = {}) {
  const L = linesOf(K), R = K.wheel + 0.047, rows = K.box ? PLAIN : ROWS, use = far ? [0, 2, 4] : [0, 1, 2, 3, 4], [g0, g1] = L.glazed, stations = [];
  const lowAt = (z) => (K.ledge && z > K.ledge[0] ? K.ledge[1] : K.low), put = (s, low, far_) => { if (!far || far_) stations.push({ s, low }); };
  const arches = K.axles.map((c) => ({ c, from: L.side(c + R), to: L.side(c - R) })), inArch = (s) => arches.find((A) => s > A.from - 0.03 && s < A.to + 0.03);
  for (const [x, f] of K.box ? [[0, 1], [0.6, 0], [0.86, 1], [0.95, 0]] : [[0, 1], [0.32, 0], [0.6, 1], [0.78, 0], [0.9, 1]]) { put(L.front(x * K.half), lowAt(K.nose), f); put(L.back(x * K.half), K.low, f); }
  // Where a line bends, and enough between.
  const zs = new Map(); for (const [list, sharp] of [[K.mid, 2], [K.glass, 3], [K.waist, 2]]) for (const p of list) if (p[0] < K.nose - 0.12 && p[0] > K.tail + 0.05) zs.set(p[0], zs.get(p[0]) || !!p[sharp]);
  for (const c of [K.nose - K.round[0], K.tail + K.round[1]]) zs.set(c, true); if (until !== null) zs.set(until, true);
  if (K.ledge) { put(L.side(K.ledge[0]) - 1e-5, K.ledge[1], true); put(L.side(K.ledge[0]) + 1e-5, K.low, true); zs.delete(K.ledge[0]); }
  const taken = stations.map(({ s }) => s);
  for (const [z, sharp] of [...zs].sort((a, b) => b[1] - a[1])) { const s = L.side(z); if (taken.some((o) => Math.abs(o - s) < (sharp ? 0.03 : 0.1))) continue; const A = inArch(s); if (A) { const dz = Math.abs(z - A.c); if (dz >= R) continue; put(s, K.wheel + Math.sqrt(R * R - dz * dz), sharp); } else put(s, lowAt(z), sharp); taken.push(s); }
  for (const A of arches) {
    put(A.from - 1e-5, K.low, true); put(A.to + 1e-5, K.low, true);
    for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8, s = L.side(A.c + R * Math.cos(a)); if (k > 0 && k < 8 && taken.some((o) => Math.abs(o - s) < 0.045)) continue; put(s, K.wheel + R * Math.sin(a), k % 2 === 0); }
  }
  stations.sort((a, b) => a.s - b.s);
  const shut = (z) => until !== null && z < until - 1e-3;

  const ribs = stations.map(({ s, low }) => {
    const p = L.at(s), up = p.nz > 0 ? p.nz ** 2 : 0, down = p.nz < 0 ? p.nz ** 2 : 0, full = Math.max(0, 1 - (p.x / (0.92 * K.half)) ** 2.4), ends = up + down;
    const w = Math.min(L.waist(p.z), 99), waist = w + (L.mid(p.z) - w) * full * Math.min(1, ends * 1.6), arch = arches.some((A) => s >= A.from - 1e-6 && s <= A.to + 1e-6);
    const side = use.map((r) => { const [f, a, b, c] = rows[r], inset = arch && r < 2 ? -0.012 : a * (1 - ends) + b * up + c * down; return [Math.max(0, p.x - p.nx * inset), low + (waist - low) * f, p.z - p.nz * inset]; });
    const S = side[side.length - 1], glazed = p.z <= g0 + 1e-6 && p.z >= g1 - 1e-6, y = glazed ? Math.max(S[1], L.roofY(p.z)) : S[1], E = glazed ? [Math.min(S[0], L.roofX(p.z)), y, S[2]] : S;
    if (!far) side.push(glazed ? [(S[0] + E[0]) / 2 + 0.022 * Math.min(1, (y - S[1]) * 4), (S[1] + y) / 2, S[2]] : S); side.push(E);
    return { s, side, E, z: p.z, arch };
  });
  const across = far ? [1, 0.6, 0] : [1, 0.82, 0.45, 0], lid = (rib) => across.map((f) => { const [x, y, z] = rib.E, c = Math.max(y, L.mid(z)); return [x * f, y + (c - y) * (1 - f ** 2.3), z]; });
  for (let i = 0; i + 1 < ribs.length; i++) {
    const A = ribs[i], B = ribs[i + 1]; if (shut(B.z)) break;
    for (let r = 0; r + 1 < A.side.length; r++) { const p = [A.side[r], B.side[r], B.side[r + 1], A.side[r + 1]]; m.both(p, [A, B, B, A].map((q, k) => spot.wall(q.s, p[k][1]))); }
    const a = lid(A), b = lid(B); for (let r = 0; r + 1 < a.length; r++) { const p = [b[r], b[r + 1], a[r + 1], a[r]]; m.both(p, p.map((q) => spot.lid(L.top(q[2]), q[0]))); }
    // The inside of the arch.
    if (A.arch && B.arch) { const deep = ([x, y, z]) => [x - 0.27, y, z]; m.both([B.side[0], A.side[0], deep(A.side[0]), deep(B.side[0])], spot.dark); if (!far) for (const c of K.axles) if (Math.abs(A.z - c) <= R + 0.01) m.both([deep(B.side[0]), deep(A.side[0]), [K.half - 0.27, K.low, A.z], [K.half - 0.27, K.low, B.z]], spot.dark); }
  }
  // Its floor.
  const end = until ?? K.tail + 0.12, from = K.ledge ? K.ledge[0] : K.nose - 0.14, w = K.half - 0.16, y = K.low + 0.02; m.quad([[-w, y, from], [w, y, from], [w, y, end], [-w, y, end]].reverse(), spot.dark);
  if (K.ledge) { const [z, h] = K.ledge, x = K.half - 0.03; m.quad([[-x, K.low, z], [x, K.low, z], [x, h, z], [-x, h, z]], spot.white); m.quad([[-x, h + 0.004, K.nose - 0.12], [-x, h + 0.004, z], [x, h + 0.004, z], [x, h + 0.004, K.nose - 0.12]], spot.white); }
}

/** A wheel at x = `side` * `x`: its face is a picture. */
function addWheel(m, x, z, r, wide, face, dark, far) {
  const N = far ? 10 : 16;
  for (const e of [1, -1]) {
    const ring = (k, off) => Array.from({ length: N }, (_, i) => { const a = (i + 0.5) / N * Math.PI * 2; return [e * (x + off), r + Math.sin(a) * r * k, z + Math.cos(a) * r * k]; }), at = (k) => Array.from({ length: N }, (_, i) => { const a = (i + 0.5) / N * Math.PI * 2; return face(Math.cos(a) * k, Math.sin(a) * k); });
    const rows = far ? [[1, 0]] : [[0.7, -0.028], [0.76, 0], [0.96, 0], [1, -0.025]]; let inner = null, uv = null;
    for (const [k, off] of rows) { const p = ring(k, off), u = at(Math.min(k, 0.985)); for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (!inner) { const c = [e * (x + off - (far ? 0 : 0.012)), r, z]; if (e > 0) m.tri(c, p[j], p[i], face(0, 0), u[j], u[i]); else m.tri(c, p[i], p[j], face(0, 0), u[i], u[j]); } else if (e > 0) m.quad([inner[i], inner[j], p[j], p[i]], [uv[i], uv[j], u[j], u[i]]); else m.quad([inner[j], inner[i], p[i], p[j]], [uv[j], uv[i], u[i], u[j]]); } inner = p; uv = u; }
    const back = ring(1, -wide), c = [e * (x - wide), r, z]; for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (e > 0) { m.quad([inner[i], inner[j], back[j], back[i]], dark); if (!far) m.tri(c, back[i], back[j], dark, dark, dark); } else { m.quad([inner[j], inner[i], back[i], back[j]], dark); if (!far) m.tri(c, back[j], back[i], dark, dark, dark); } }
  }
}

/** A door mirror: a pod that stands out from the door, narrower at the front, its glass behind. */
function addMirror(m, x, y, z, k, coat, dark) {
  const x0 = x - 0.03, x1 = x + 0.16 * k, h = 0.12 * k, b = [[x0, y, z - 0.04 * k], [x1, y + 0.01, z - 0.04 * k], [x1, y + h, z - 0.04 * k], [x0, y + h - 0.01, z - 0.04 * k]], f = [[x0, y + 0.02, z + 0.04 * k], [x1 - 0.05 * k, y + 0.025 * k, z + 0.05 * k], [x1 - 0.05 * k, y + 0.8 * h, z + 0.05 * k], [x0, y + 0.8 * h, z + 0.04 * k]];
  m.both([f[0], f[1], f[2], f[3]], coat); m.both([f[1], b[1], b[2], f[2]], coat); m.both([f[3], f[2], b[2], b[3]], coat); m.both([b[0], b[1], f[1], f[0]], dark); m.both([b[1], b[0], b[3], b[2]], dark);
}

/** A bar with square ends. */
function addBar(m, [x0, y0, z0], [x1, y1, z1], uv) {
  const q = (a, b, c, d) => m.quad([a, b, c, d], uv);
  q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
}

/** What each kind is made of. The order is the number a kind goes by. */
export const KINDS = [
  { name: 'hatch', shell: HATCH, face: 0 }, { name: 'saloon', shell: SALOON, face: 1 }, { name: 'estate', shell: ESTATE, face: 1 }, { name: 'tall', shell: TALL, face: 2 },
  { name: 'van', shell: VAN, face: 3 }, { name: 'camper', shell: VAN, face: 3 }, { name: 'motorhome', shell: HOUSE, cab: CAB, face: 3 }, { name: 'caravan', shell: TRAILER, face: 3 },
];
export const [HATCHBACK, SALOONS, ESTATES, OFFROAD, VANS, CAMPER, MOTORHOME, CARAVAN] = KINDS.map((_, i) => i);

/** @param {object} sheet  bodyPaint.js: where the parts of each kind lie on it */
export function makeBody(kind, sheet, far = false) {
  const { shell: K, cab, face } = KINDS[kind], m = shellMaker(), spot = sheet.spots[kind], wheel = (x, y) => sheet.wheel(face, x, y);
  addShell(m, K, spot, far);
  for (const z of K.axles) addWheel(m, K.half - 0.03, z, K.wheel, K.box ? 0.22 : 0.2, wheel, spot.dark, far);
  if (kind <= CAMPER) { const L = linesOf(K), z = L.glazed[0] - 0.2; addMirror(m, K.half - 0.05, L.waist(z) + 0.005, z, kind >= VANS ? 1.3 : 1, kind === VANS || kind === CAMPER ? spot.dark : spot.coat, spot.dark); }
  if (cab) {
    // The cab: the van's own front, larger and a little ahead, running back into the house.
    const own = sheet.spots[VANS], k = cab.scale, ahead = 0.72, inner = shellMaker(), move = ([x, y, z]) => [x * k, y * k, z * k + ahead], into = { ...inner, quad: (p, u) => m.quad(p.map(move), u), both: (p, u) => m.both(p.map(move), u), tri: (a, b, c, ...u) => m.tri(move(a), move(b), move(c), ...u) }, white = { ...own, ...sheet.cab };
    addShell(into, VAN, white, far, { until: cab.until }); addWheel(into, VAN.half - 0.03, VAN.axles[0], VAN.wheel, 0.2, wheel, spot.dark, far); addMirror(into, VAN.half - 0.05, 1.09, 1.4, 1.5, spot.dark, spot.dark);
    if (!far) { addBar(m, [1.12, 2.62, -2.2], [1.24, 2.74, 1.3], spot.white); addBar(m, [-0.35, 2.98, -1.6], [0.35, 3.07, -0.9], spot.white); addBar(m, [-0.25, 2.98, 0.2], [0.25, 3.06, 0.75], spot.white); }
  }
  if (kind === CARAVAN) {
    // The bars it is towed by, meeting at the hitch, and the little wheel it stands on.
    for (const e of [1, -1]) { const a = [e * 0.62, 0.36, 2.6], b = [e * 0.05, 0.4, 3.95], t = 0.035; m.quad([[a[0] - t, a[1] + 0.08, a[2]], [b[0] - t, b[1] + 0.08, b[2]], [b[0] + t, b[1] + 0.08, b[2]], [a[0] + t, a[1] + 0.08, a[2]]], spot.dark); for (const s of [1, -1]) { const q = [[a[0] + s * t, a[1], a[2]], [b[0] + s * t, b[1], b[2]], [b[0] + s * t, b[1] + 0.08, b[2]], [a[0] + s * t, a[1] + 0.08, a[2]]]; m.quad(s > 0 ? [q[1], q[0], q[3], q[2]] : q, spot.dark); } }
    addBar(m, [-0.045, 0.38, 3.9], [0.045, 0.54, 4.2], spot.dark); addBar(m, [-0.03, 0.1, 3.62], [0.03, 0.95, 3.69], spot.white); addBar(m, [-0.05, 0, 3.55], [0.05, 0.2, 3.76], spot.dark);
    if (!far) addBar(m, [-0.3, 2.58, -0.4], [0.3, 2.67, 0.3], spot.white);
  }
  return m.finish();
}
