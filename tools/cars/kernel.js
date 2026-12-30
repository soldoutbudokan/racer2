/**
 * Turning a solid, given as a function that is below zero inside it, into
 * triangles whose edges run along its creases (dual contouring), each marked
 * with what it's made of.
 *
 * Axes as in the game: +x the car's left, +y up, +z forward, metres, the wheel
 * centres at y 0.
 */
import { clamp01, curve, cut, ease, join, mix, outline as exactOutline } from '../../src/carModels/clay.js';

export { clamp01, curve, cut, ease, join, mix };

/** Remember what `fn` gave for the last few thousand numbers: the grid asks for the same z over and over. */
export function memo(fn) {
  let known = new Map(), last = NaN, was;
  return (z) => { if (z === last) return was; last = z; was = known.get(z); if (was === undefined) { if (known.size > 6000) known = new Map(); known.set(z, was = fn(z)); } return was; };
}

/** An outline (clay.js) whose distance is looked up in a grid except close to the line, where it is exact. */
export function outline(corners) {
  const o = exactOutline(corners), us = o.path.map((p) => p[0]), vs = o.path.map((p) => p[1]), S = 0.012, m = 0.25;
  const u0 = Math.min(...us) - m, v0 = Math.min(...vs) - m, n = Math.ceil((Math.max(...us) + m - u0) / S) + 1, k = Math.ceil((Math.max(...vs) + m - v0) / S) + 1;
  const g = new Float32Array(n * k); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) g[j * n + i] = o.distance(u0 + i * S, v0 + j * S);
  return { path: o.path, distance(u, v) {
    const a = (u - u0) / S, b = (v - v0) / S; if (!(a >= 0 && b >= 0 && a < n - 1 && b < k - 1)) return o.distance(u, v);
    const i = a | 0, j = b | 0, q = j * n + i, s = a - i, t = b - j, d = (g[q] * (1 - s) + g[q + 1] * s) * (1 - t) + (g[q + n] * (1 - s) + g[q + n + 1] * s) * t;
    return d < 0.02 && d > -0.02 ? o.distance(u, v) : d;
  } };
}

/**
 * A surface drawn as a designer draws it: lines that run the length of the
 * car, and between each two a panel with a little crown. `lines(z)` gives
 * [[at, value, soft], ...] in rising order of `at`; `soft` is how far to either
 * side of the line its crease is rounded. `crown(z)` gives each panel's bulge.
 */
export function panels(lines, crown = () => []) {
  const at = memo((z) => ({ p: lines(z), c: crown(z) }));
  return (v, z) => {
    const { p, c } = at(z), n = p.length;
    const seg = (i, t) => { const a = p[i], b = p[i + 1], u = (t - a[0]) / Math.max(b[0] - a[0], 1e-4), s = u < 0 ? 0 : u > 1 ? 1 : u; return a[1] + (b[1] - a[1]) * u + (c[i] ?? 0) * 4 * (u === s ? s * (1 - s) : (u - s) * (s ? -1 : 1)); };
    let i = 0; while (i < n - 2 && v > p[i + 1][0]) i++;
    let w = seg(i, v);
    if (i > 0) { const r = p[i][2] ?? 0.02, d = (v - p[i][0]) / r; if (d < 1) { const s = 0.5 + d * (0.75 - 0.25 * d * d); w = mix(seg(i - 1, v), w, s); } }
    if (i < n - 2) { const r = p[i + 1][2] ?? 0.02, d = (v - p[i + 1][0]) / r; if (d > -1) { const s = 0.5 + d * (0.75 - 0.25 * d * d); w = mix(w, seg(i + 1, v), s); } }
    return w;
  };
}

/** A solid: a base form, things joined to it, then openings cut out of it, each lined with its own stuff. */
export class Solid {
  constructor(base) { this.base = base; this.cuts = []; this.names = ['skin']; }
  /** Take away where `shape(x, y, z, b)` < 0, `b` being the base form there; the edge is rounded over about `k` metres. `lip` metres of the wall still belong to the skin. */
  open(zone, shape, { k = 0.007, lip = 0.004, box = null } = {}) { this.cuts.push({ shape, k, lip, box, id: this.names.push(zone) - 1 }); return this; }
  at = (x, y, z) => {
    const b = this.base(x, y, z); let f = b;
    for (const { shape, k, box } of this.cuts) {
      if (box && (x < box[0] || x > box[1] || y < box[2] || y > box[3] || z < box[4] || z > box[5])) continue;
      const g = -shape(x, y, z, b);
      if (g > f - k) f = cut(f, g, k);
    }
    return f;
  };
  /** How far a spot on the surface is into each opening's lining, the largest first: [zone, metres]. */
  zone = (x, y, z) => {
    const b = this.base(x, y, z); let f = b, id = 0, far = -1;
    for (const { shape, k, box, lip, id: i } of this.cuts) {
      if (box && (x < box[0] || x > box[1] || y < box[2] || y > box[3] || z < box[4] || z > box[5])) continue;
      const g = -shape(x, y, z, b), d = g - f - lip;
      if (d > 0) { id = i; far = d; } else if (id === 0 && d > far) far = d;
      if (g > f - k) f = cut(f, g, k);
    }
    return [id, far];
  };
}

const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/**
 * The surface of `solid` ({ at, zone? }) in a box, as triangles about `h`
 * metres across. With `half`, only x >= 0 is worked out and the mirror image
 * added. Returns { position, normal, zone (one to a triangle), index }.
 */
export function mesh(solid, box, h, { half = true, steep = 2.6, blocks = null } = {}) {
  const f = solid.at ?? solid, B = 6;
  const [x0, x1, y0, y1, z0, z1] = box, ox = half ? -h : x0;
  const nx = Math.ceil((x1 - ox) / h / B), ny = Math.ceil((y1 - y0) / h / B), nz = Math.ceil((z1 - z0) / h / B);
  const NX = nx * B + 1, NY = ny * B + 1, cellId = (i, j, k) => (k * NY + j) * NX + i;
  const cells = new Map(), P = [], N = [], quads = [];
  const X = (i) => ox + i * h, Y = (j) => y0 + j * h, Z = (k) => z0 + k * h;
  const v = new Float64Array((B + 1) ** 3), at = (i, j, k) => (k * (B + 1) + j) * (B + 1) + i;
  const reach = h * B * 0.5 * Math.sqrt(3) * steep, e = Math.min(0.0008, h * 0.2);
  const grad = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  const [from, to] = blocks ?? [0, nz];
  for (let bk = Math.max(0, from - 1); bk < to; bk++) for (let bj = 0; bj < ny; bj++) for (let bi = 0; bi < nx; bi++) {
    const m = h * B / 2;
    if (Math.abs(f(X(bi * B) + m, Y(bj * B) + m, Z(bk * B) + m)) > reach) continue;
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) { const q = f(X(bi * B + i), Y(bj * B + j), Z(bk * B + k)) || 1e-12; v[at(i, j, k)] = q; if (q < lo) lo = q; if (q > hi) hi = q; }
    if (lo > 0 || hi < 0) continue;
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const c = [v[at(i, j, k)], v[at(i + 1, j, k)], v[at(i, j + 1, k)], v[at(i + 1, j + 1, k)], v[at(i, j, k + 1)], v[at(i + 1, j, k + 1)], v[at(i, j + 1, k + 1)], v[at(i + 1, j + 1, k + 1)]];
      let mask = 0; for (let q = 0; q < 8; q++) if (c[q] < 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue;
      const gi = bi * B + i, gj = bj * B + j, gk = bk * B + k, bx = X(gi), by = Y(gj), bz = Z(gk);
      // Where the surface crosses the cell's edges, and the way it faces there.
      const pts = [], ns = [];
      for (const [a, b] of EDGE) {
        if (c[a] < 0 === c[b] < 0) continue;
        const pa = [bx + (a & 1) * h, by + (a >> 1 & 1) * h, bz + (a >> 2) * h], pb = [bx + (b & 1) * h, by + (b >> 1 & 1) * h, bz + (b >> 2) * h];
        let s = 0, t = 1, fs = c[a], ft = c[b], u = 0.5;
        for (let q = 0; q < 7; q++) {
          u = q < 5 ? s + (t - s) * Math.max(0.05, Math.min(0.95, fs / (fs - ft))) : (s + t) / 2;
          const w = f(mix(pa[0], pb[0], u), mix(pa[1], pb[1], u), mix(pa[2], pb[2], u));
          if (Math.abs(w) < 1e-6) break;
          if (w < 0 === fs < 0) { s = u; fs = w; } else { t = u; ft = w; }
        }
        const p = [mix(pa[0], pb[0], u), mix(pa[1], pb[1], u), mix(pa[2], pb[2], u)];
        pts.push(p); ns.push(grad(...p));
      }
      const mid = [0, 1, 2].map((q) => pts.reduce((a, p) => a + p[q], 0) / pts.length);
      // The spot that lies nearest to all those planes (a few steps of descent are plenty, and cannot blow up).
      const s = [0, 0, 0], w = 0.12;
      for (let it = 0; it < 14; it++) {
        const g = [w * s[0], w * s[1], w * s[2]];
        for (let q = 0; q < pts.length; q++) { const n = ns[q], p = pts[q], d = n[0] * (s[0] + mid[0] - p[0]) + n[1] * (s[1] + mid[1] - p[1]) + n[2] * (s[2] + mid[2] - p[2]); g[0] += n[0] * d; g[1] += n[1] * d; g[2] += n[2] * d; }
        const r = 1.2 / pts.length; s[0] -= g[0] * r; s[1] -= g[1] * r; s[2] -= g[2] * r;
      }
      const o = [bx, by, bz], q = [0, 1, 2].map((a) => Math.max(o[a] - h * 0.1, Math.min(o[a] + h * 1.1, mid[a] + s[a])));
      if (half && gi === 0) q[0] = 0;
      cells.set(cellId(gi, gj, gk), P.length / 3); P.push(...q);
      if (bk < from) continue;
      // One quad for each crossing among the three edges at the cell's low corner.
      const up = (a, b, flip, w1, w2, w3) => quads.push([cellId(gi, gj, gk), cellId(...w1), cellId(...w2), cellId(...w3), flip]);
      if (c[0] < 0 !== c[1] < 0) up(0, 1, c[0] < 0, [gi, gj - 1, gk], [gi, gj - 1, gk - 1], [gi, gj, gk - 1]);
      if (c[0] < 0 !== c[2] < 0) up(0, 2, c[0] < 0, [gi, gj, gk - 1], [gi - 1, gj, gk - 1], [gi - 1, gj, gk]);
      if (c[0] < 0 !== c[4] < 0) up(0, 4, c[0] < 0, [gi - 1, gj, gk], [gi - 1, gj - 1, gk], [gi, gj - 1, gk]);
    }
  }
  let index = [];
  for (const [a, b, c, d, flip] of quads) {
    const q = [a, b, c, d].map((i) => cells.get(i)); if (q.some((i) => i === undefined)) continue;
    const [i, j, k, l] = flip ? q : [q[0], q[3], q[2], q[1]];
    const at3 = (n) => [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]], d2 = (m, n) => { const u = at3(m), w = at3(n); return (u[0] - w[0]) ** 2 + (u[1] - w[1]) ** 2 + (u[2] - w[2]) ** 2; };
    if (d2(i, k) < d2(j, l)) index.push(i, j, k, i, k, l); else index.push(i, j, l, j, k, l);
  }
  // Pull corners back onto the surface where it is smooth, then onto the line between two zones.
  const n = P.length / 3, zoned = !!solid.zone;
  for (let i = 0; i < n; i++) {
    let p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const g = grad(...p), d = f(...p), gl = (f(p[0] + g[0] * e, p[1] + g[1] * e, p[2] + g[2] * e) - f(p[0] - g[0] * e, p[1] - g[1] * e, p[2] - g[2] * e)) / 2 / e;
    if (gl > 0.05 && Math.abs(d / gl) < h * 0.5) p = p.map((q, a) => q - g[a] * d / gl);
    if (zoned) {
      const [, m] = solid.zone(...p);
      if (Math.abs(m) < h * 1.6) {
        const s = 0.0006, dm = [solid.zone(p[0] + s, p[1], p[2])[1] - solid.zone(p[0] - s, p[1], p[2])[1], solid.zone(p[0], p[1] + s, p[2])[1] - solid.zone(p[0], p[1] - s, p[2])[1], solid.zone(p[0], p[1], p[2] + s)[1] - solid.zone(p[0], p[1], p[2] - s)[1]].map((q) => q / 2 / s);
        const k = grad(...p), along = dm[0] * k[0] + dm[1] * k[1] + dm[2] * k[2], t = dm.map((q, a) => q - along * k[a]), l2 = t[0] ** 2 + t[1] ** 2 + t[2] ** 2;
        if (l2 > 0.02) { const step = t.map((q) => -q * m / l2); if (Math.hypot(...step) < h * 0.3) p = p.map((q, a) => q + step[a]); }
      }
    }
    if (half && P[i * 3] === 0) p[0] = 0;
    P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
  }
  let sides = null; if (zoned) [index, sides] = part(P, index, solid, f, grad, e);
  return finish(P, index, solid, grad, { half, h, sides });
}

/** Cut the triangles that lie across the line between skin and lining along that line. */
function part(P, index, solid, f, grad, e) {
  const far = [], spot = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], on = new Map(), out = [];
  const at = (i) => far[i] ??= (() => { const m = solid.zone(...spot(i))[1]; return Math.abs(m) < 2e-4 ? 0 : m; })();
  // Always worked out from the same end, so that two workers get the same spot to the last digit.
  const split = (i, j) => {
    const a = spot(i), b = spot(j); if (a[0] - b[0] || a[1] - b[1] ? (a[0] - b[0] || a[1] - b[1]) > 0 : a[2] > b[2]) return split(j, i);
    const key = i * 4194304 + j; if (on.has(key)) return on.get(key);
    let s = 0, t = 1; const low = at(i) < 0;
    for (let q = 0; q < 14; q++) { const u = (s + t) / 2; if (solid.zone(...a.map((v, c) => mix(v, b[c], u)))[1] < 0 === low) s = u; else t = u; }
    let p = a.map((v, c) => mix(v, b[c], (s + t) / 2));
    const g = grad(...p), d = f(...p), l = (f(...p.map((v, c) => v + g[c] * e)) - f(...p.map((v, c) => v - g[c] * e))) / 2 / e;
    if (l > 0.3 && Math.abs(d / l) < 0.0015) p = p.map((v, c) => v - g[c] * d / l);
    if (a[0] === 0 && b[0] === 0) p[0] = 0;
    const n = P.length / 3; P.push(...p); far[n] = 0; on.set(key, n); return n;
  };
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], m = v.map(at), up = m.filter((q) => q > 0).length, down = m.filter((q) => q < 0).length;
    if (!up || !down) { out.push(...v); continue; }
    if (up + down === 2) { const k = m.indexOf(0), a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], s = split(b, c); out.push(a, b, s, a, s, c); continue; }
    const k = m.findIndex((q) => (q > 0) === (up === 1)), a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], r = split(a, b), s = split(a, c);
    out.push(a, r, s, r, b, c, r, c, s);
  }
  // Which side of it each one is on: -1 skin, 1 lining, 0 can't tell.
  const sides = new Int8Array(out.length / 3); for (let t = 0; t < sides.length; t++) { let far = 0; for (let k = 0; k < 3; k++) { const m = at(out[t * 3 + k]); if (Math.abs(m) > Math.abs(far)) far = m; } sides[t] = Math.sign(far); }
  return [out, sides];
}

/** How many blocks of cells deep mesh() would go: what there is to share out between workers. */
export const depth = (box, h) => Math.ceil((box[5] - box[4]) / h / 6);

/** Meshes of neighbouring blocks as one: the corners they share are the same to the last digit. */
export function weld(list) {
  const out = { position: [], normal: [], index: [], zone: [], half: list[0].half }, known = new Map();
  for (const m of list) {
    const map = new Uint32Array(m.position.length / 3), tag = new Uint8Array(map.length);
    for (let t = 0; t < m.zone.length; t++) for (let k = 0; k < 3; k++) tag[m.index[t * 3 + k]] = m.zone[t];
    for (let i = 0; i < map.length; i++) {
      const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], n = [m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]], key = `${p.join()},${tag[i]}`, same = known.get(key) ?? [];
      let v = same.find((c) => out.normal[c * 3] * n[0] + out.normal[c * 3 + 1] * n[1] + out.normal[c * 3 + 2] * n[2] > 0.86);
      if (v === undefined) { v = out.position.length / 3; out.position.push(...p); out.normal.push(...n); same.push(v); known.set(key, same); }
      map[i] = v;
    }
    for (const i of m.index) out.index.push(map[i]);
    for (const z of m.zone) out.zone.push(z);
  }
  return out;
}

/** Normals taken a hair inside each triangle, so that they part along creases; corners there are doubled. */
function finish(P, index, solid, grad, { half, h, sides }) {
  const position = [], normal = [], out = [], zone = [], known = new Map();
  const zoneOf = solid.zone ?? (() => [0, 0]);
  for (let t = 0; t < index.length; t += 3) {
    const v = [0, 1, 2].map((q) => { const i = index[t + q]; return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; });
    const m = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3);
    const u = [0, 1, 2].map((a) => v[1][a] - v[0][a]), w = [0, 1, 2].map((a) => v[2][a] - v[0][a]);
    const fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], area = Math.hypot(...fn);
    if (area < 1e-10) continue;
    const side = sides ? sides[t / 3] : 0, z = side < 0 ? 0 : zoneOf(...m)[0] || (side > 0 ? Math.max(...v.map((p) => zoneOf(...p)[0])) : 0);
    const tri = v.map((p, q) => {
      const s = p.map((a, c) => mix(a, m[c], 0.25)); let k = grad(...s);
      if ((k[0] * fn[0] + k[1] * fn[1] + k[2] * fn[2]) / area < 0.3) k = fn.map((a) => a / area);
      if (half && p[0] < 1e-6 && Math.abs(k[0]) < 0.5) { k[0] = 0; const l = Math.hypot(...k); k = k.map((a) => a / l); }
      const id = index[t + q], list = known.get(id * 64 + z) ?? [];
      for (const c of list) if (normal[c * 3] * k[0] + normal[c * 3 + 1] * k[1] + normal[c * 3 + 2] * k[2] > 0.86) return c;
      const c = position.length / 3; position.push(...p); normal.push(...k); list.push(c); known.set(id * 64 + z, list); return c;
    });
    out.push(...tri); zone.push(z);
  }
  return { position, normal, index: out, zone, half };
}
