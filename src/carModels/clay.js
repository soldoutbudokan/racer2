import * as THREE from 'three';

/**
 * Car bodies, modelled the way a studio cuts one from clay: draw the side view,
 * the plan and the section, take away what lies outside each, round the edges,
 * then add wings and scoops. A body is a function of space, below zero inside
 * it, so noses wrap round, flares grow out of flanks and every highlight runs
 * unbroken; nothing has to line up with a grid of sections.
 *
 * Axes: +x is the car's left, +y up, +z forward, metres, wheel centres at y 0.
 * Bodies are symmetric. Only the left half is worked out; the right mirrors it.
 */

// ---------- Lines and joins ----------

/** A curve with no jump in curvature through [at, value] points. */
export function curve(points) {
  const p = [...points].sort((a, b) => a[0] - b[0]), n = p.length;
  const x = p.map((q) => q[0]), y = p.map((q) => q[1]), m = new Array(n).fill(0), c = new Array(n).fill(0), d = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const a = x[i] - x[i - 1], b = x[i + 1] - x[i], w = 2 * (a + b) - a * c[i - 1];
    c[i] = b / w;
    d[i] = (6 * ((y[i + 1] - y[i]) / b - (y[i] - y[i - 1]) / a) - a * d[i - 1]) / w;
  }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  const slope = (i, end) => { const h = x[i + 1] - x[i], s = (y[i + 1] - y[i]) / h; return end ? s + h * (m[i] + 2 * m[i + 1]) / 6 : s - h * (2 * m[i] + m[i + 1]) / 6; };
  const first = slope(0, false), final = slope(n - 2, true);
  let i = 0;
  return (t) => {
    if (t <= x[0]) return y[0] + first * (t - x[0]);
    if (t >= x[n - 1]) return y[n - 1] + final * (t - x[n - 1]);
    while (t < x[i]) i--;
    while (t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], u = (x[i + 1] - t) / h, v = 1 - u;
    return u * y[i] + v * y[i + 1] + h * h / 6 * ((u * u * u - u) * m[i] + (v * v * v - v) * m[i + 1]);
  };
}

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const ease = (a, b, t) => { const s = clamp01((t - a) / (b - a)); return s * s * s * (s * (s * 6 - 15) + 10); };
export const mix = (a, b, t) => a + (b - a) * t;
/** A smooth hump, 1 at the middle and 0 from `wide` outwards. */
export const hump = (t, wide) => { const s = 1 - (t / wide) ** 2; return s > 0 ? s * s * s : 0; };
/** The same with no edge: a bell that is down to a third at `wide`. */
export const bell = (t, wide) => Math.exp(-(t * t) / (wide * wide));
/** Join (min) and cut (max) with the edge rounded over about `k` metres. */
export const join = (a, b, k) => { const h = k - Math.abs(a - b); return (a < b ? a : b) - (h > 0 ? h * h * h / (6 * k * k) : 0); };
export const cut = (a, b, k) => -join(-a, -b, k);
/** An upright rounded box round (0, 0, 0) with half sizes a, b, c. */
export const block = (x, y, z, a, b, c, r) => {
  const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r;
  return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r;
};

/**
 * A closed outline from corners [u, v, radius]. Gives the distance from any
 * point to it, negative inside, and the line itself to paint with.
 */
export function outline(corners) {
  const n = corners.length, path = [];
  corners.forEach(([u, v, r = 0], i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n];
    if (!r) { path.push([u, v]); return; }
    const la = Math.hypot(a[0] - u, a[1] - v), lb = Math.hypot(b[0] - u, b[1] - v);
    const ua = [(a[0] - u) / la, (a[1] - v) / la], ub = [(b[0] - u) / lb, (b[1] - v) / lb];
    const reach = Math.min(r / Math.tan(Math.acos(Math.max(-0.999, Math.min(0.999, ua[0] * ub[0] + ua[1] * ub[1]))) / 2), la * 0.5, lb * 0.5);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, s = 1 - t, A = s * s * reach, B = t * t * reach;
      path.push([u + ua[0] * A + ub[0] * B, v + ua[1] * A + ub[1] * B]);
    }
  });
  const m = path.length;
  const distance = (u, v) => {
    let best = Infinity, inside = false;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const [ax, ay] = path[j], [bx, by] = path[i], ex = bx - ax, ey = by - ay, px = u - ax, py = v - ay;
      const t = clamp01((px * ex + py * ey) / (ex * ex + ey * ey || 1)), qx = px - ex * t, qy = py - ey * t, d = qx * qx + qy * qy;
      if (d < best) best = d;
      if ((ay > v) !== (by > v) && u < ex * (v - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  };
  return { distance, path };
}

/**
 * The height of a car's underside, given along its middle by `floor(z)`: `rise`
 * metres more behind the back tyres, where racers have the bumper cut away.
 * It rises from x0 to x1 outwards and from z0 to z1 rearwards.
 */
export function tucked(floor, rise, [x0, x1], [z0, z1]) {
  const height = (x, z) => floor(z) + rise * ease(x0, x1, Math.abs(x)) * ease(z0, z1, z), mid = (x0 + x1) / 2, wide = (x1 - x0) * 0.8;
  /** Open a body underneath, all but zone `tuck`, which shows from behind. */
  height.open = (body) => body.carve('tuck', (x, y, z) => Math.max(y - height(x, z) - 0.004 - 0.045 * hump(x - mid, wide), x0 - 0.02 - x, z - (z0 + z1) / 2), { fine: 0.03 }).carve(null, (x, y, z) => y - height(x, z) - 0.004, { fine: 0.05 });
  return height;
}

/** The height of a solid's upper surface over (x, z), or `none` where there is none. */
export function heightOf(solid, none = 0) {
  return (x, z) => {
    let lo = none, hi = 1.4;
    // Behind the rear wheels the underside may lie above that.
    while (lo < hi && solid(x, lo, z) >= 0) lo += 0.04;
    if (lo >= hi) return none;
    for (let i = 0; i < 15; i++) { const m = (lo + hi) / 2; if (solid(x, m, z) < 0) lo = m; else hi = m; }
    return lo;
  };
}

/** The same for its side: how far out it reaches at (y, z). */
export function sideOf(solid, from = 0.3) {
  return (y, z) => {
    let lo = from, hi = 1.3;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (solid(m, y, z) < 0) lo = m; else hi = m; }
    return lo;
  };
}

/** And for the front: how far forward it reaches at (x, y). */
export function frontOf(solid, from = 1.2) {
  return (x, y) => {
    let lo = from, hi = 2.7;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (solid(x, y, m) < 0) lo = m; else hi = m; }
    return lo;
  };
}

// ---------- Skin ----------

const FINE = 0.009;        // m: no edge is split below this
/**
 * How far two skins of one solid run on past the line where they meet, metres.
 * Cut at the line itself, each has its own corners along it, and between them
 * are slits thinner than a pixel: black dots on the finished car.
 */
export const LAP = 0.003;

/** A number for each pair of corners, whichever way round: a Map did this in three times the time. Corners stay below 65536. */
class Edges {
  constructor(bits = 13) { this.bits = bits; this.keys = new Int32Array(1 << bits); this.values = new Int32Array(1 << bits); this.size = 0; }
  // Where the pair is, or the empty place it would go.
  slot(a, b) {
    const { keys, bits } = this, key = a < b ? (a << 16) | b : (b << 16) | a, mask = keys.length - 1;
    let i = Math.imul(key, 0x9e3779b1) >>> (32 - bits);
    while (keys[i] !== 0 && keys[i] !== key) i = (i + 1) & mask;
    return i;
  }
  set(a, b, value) {
    if (this.size * 2 > this.keys.length) {
      const { keys, values } = this;
      Object.assign(this, new Edges(this.bits + 1));
      for (let i = 0; i < keys.length; i++) if (keys[i] !== 0) this.set(keys[i] >>> 16, keys[i] & 0xffff, values[i]);
    }
    const i = this.slot(a, b);
    if (this.keys[i] === 0) { this.keys[i] = a < b ? (a << 16) | b : (b << 16) | a; this.size++; }
    this.values[i] = value;
    return value;
  }
  /** The pair's number, or what `make` gives it the first time. */
  get(a, b, make) { const i = this.slot(a, b); return this.keys[i] !== 0 ? this.values[i] : this.set(a, b, make(a, b)); }
}

/**
 * The left half of a solid's surface as triangles. Rays run from a box round
 * the solid to a core inside it and stop at the surface; each ray's start
 * stays with its corner, so a new corner anywhere between two others can be
 * put exactly on the surface.
 */
export class Skin {
  constructor(solid, { core, box, cells = [7, 8, 44] }) {
    Object.assign(this, { solid, core, box, from: [], at: [], normals: [], zones: new Map([['skin', []]]) });
    const lines = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    const X = lines(0, box.x, cells[0]), Y = lines(box.y0, box.y1, cells[1]), Z = lines(box.z0, box.z1, cells[2]);
    const known = new Map(), tris = this.zones.get('skin');
    const corner = (x, y, z) => { const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`; if (!known.has(key)) known.set(key, this.place([x, y, z])); return known.get(key); };
    const sheet = (U, V, put, flip) => {
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
        const a = corner(...put(U[i], V[j])), b = corner(...put(U[i + 1], V[j])), c = corner(...put(U[i + 1], V[j + 1])), d = corner(...put(U[i], V[j + 1]));
        const q = (i + j) % 2 ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
        for (let k = 0; k < 6; k += 3) tris.push(q[k], q[k + (flip ? 2 : 1)], q[k + (flip ? 1 : 2)]);
      }
    };
    sheet(X, Z, (x, z) => [x, box.y1, z], true);
    sheet(Y, Z, (y, z) => [box.x, y, z], false);
    sheet(X, Y, (x, y) => [x, y, box.z1], false);
    sheet(X, Y, (x, y) => [x, y, box.z0], true);
    for (const [k, t] of this.zones) this.zones.set(k, this.sound(t));
  }

  // The surface where the ray from `p` meets it.
  cast(p) {
    const { core, solid } = this, q = [Math.min(p[0], core.x), Math.max(core.y0, Math.min(core.y1, p[1])), Math.max(core.z0, Math.min(core.z1, p[2]))];
    const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
    let a = 0, b = 1, fa = solid(q[0], q[1], q[2]), fb = solid(p[0], p[1], p[2]), t = 1, side = 0;
    if (fa >= 0) return q;
    if (fb <= 0) return [...p];
    for (let i = 0; i < 24 && b - a > 1e-5; i++) {
      t = (a * fb - b * fa) / (fb - fa);
      if (i > 9) t = (a + b) / 2;
      const f = solid(q[0] + dx * t, q[1] + dy * t, q[2] + dz * t);
      if (Math.abs(f) < 2e-5) break;
      if (f < 0) { a = t; fa = f; if (side < 0) fb *= 0.5; side = -1; } else { b = t; fb = f; if (side > 0) fa *= 0.5; side = 1; }
    }
    return [q[0] + dx * t, q[1] + dy * t, q[2] + dz * t];
  }

  place(p) { this.from.push(p); this.at.push(this.cast(p)); this.normals.push(null); return this.at.length - 1; }
  between(a, b, t = 0.5) { const p = this.from[a], q = this.from[b]; return [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]; }

  normal(i) {
    if (this.normals[i]) return this.normals[i];
    const [x, y, z] = this.at[i], { solid } = this, e = 0.002;
    const n = [solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)];
    if (x < 1e-4) n[0] = 0;
    const l = Math.hypot(...n) || 1;
    return (this.normals[i] = [n[0] / l, n[1] / l, n[2] / l]);
  }

  length(a, b) { const p = this.at[a], q = this.at[b]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
  sound(tris) {
    const out = [];
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
    return out;
  }

  // Split every edge that `want` picks; triangles on both sides follow suit.
  // `leave` picks triangles that need no asking.
  refine(want, { asked = new Edges(), leave = () => false } = {}) {
    const ask = (a, b) => (this.length(a, b) > FINE * 2 && want(a, b) ? this.place(this.between(a, b)) : -1);
    let any = false;
    for (const [name, tris] of this.zones) {
      const out = [];
      for (let i = 0; i < tris.length; i += 3) {
        const a = tris[i], b = tris[i + 1], c = tris[i + 2];
        if (leave(a, b, c)) { out.push(a, b, c); continue; }
        const ab = asked.get(a, b, ask), bc = asked.get(b, c, ask), ca = asked.get(c, a, ask), split = (ab >= 0) + (bc >= 0) + (ca >= 0);
        if (split === 0) { out.push(a, b, c); continue; }
        any = true;
        if (split === 3) { out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); continue; }
        if (split === 1) { if (ab >= 0) out.push(a, ab, c, ab, b, c); else if (bc >= 0) out.push(b, bc, a, bc, c, a); else out.push(c, ca, b, ca, a, b); continue; }
        // Two: a corner comes off, and what is left is cut along its shorter diagonal.
        const [p, q, u, v, w] = ca < 0 ? [ab, bc, a, b, c] : ab < 0 ? [bc, ca, b, c, a] : [ca, ab, c, a, b];
        out.push(p, v, q);
        if (this.length(u, q) < this.length(p, w)) out.push(u, p, q, u, q, w); else out.push(u, p, w, p, q, w);
      }
      this.zones.set(name, out);
    }
    return any;
  }

  /** Add corners until no edge strays more than `error` metres from the surface, or turns more than `turn` degrees. */
  smooth({ error = 0.0025, turn = 16, passes = 4 } = {}) {
    const least = Math.cos(turn * Math.PI / 180), asked = new Edges();
    for (let i = 0; i < passes; i++) if (!this.refine((a, b) => {
      const n = this.normal(a), m = this.normal(b);
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < least) return true;
      if (this.length(a, b) < 0.05) return false;
      const p = this.at[a], q = this.at[b], s = this.cast(this.between(a, b));
      const off = (s[0] - (p[0] + q[0]) / 2) * n[0] + (s[1] - (p[1] + q[1]) / 2) * n[1] + (s[2] - (p[2] + q[2]) / 2) * n[2];
      return Math.abs(off) > error;
    }, { asked })) break;
    return this;
  }

  /**
   * Move the part of zone `from` where `where(x, y, z)` is below zero into zone
   * `name` (null: throw it away). The line between them is found on the surface
   * itself, `fine` metres apart.
   */
  carve(name, where, { from = 'skin', fine = 0.02 } = {}) {
    const IN = 1, OUT = 2, value = [], side = [];         // side: 0 for corners of other zones
    const know = (i) => { value[i] = where(...this.at[i]); side[i] = value[i] < 0 ? IN : OUT; };
    for (const v of this.zones.get(from)) if (!side[v]) know(v);
    // Two corners outside may still have a small shape between them, no nearer
    // to it than their distances say.
    const small = fine < 0.016, apart = (a, b) => side[a] !== side[b] && side[a] > 0 && side[b] > 0;
    const wanted = (a, b) => {
      if (apart(a, b)) return this.length(a, b) > fine;
      if (!small || side[a] !== OUT || side[b] !== OUT || value[a] + value[b] > 0.4) return false;
      const l = this.length(a, b);
      return l > 0.022 && value[a] + value[b] < l * 0.9;
    };
    const leave = (a, b, c) => (side[a] === side[b] && side[b] === side[c] && (!small || side[a] !== OUT || value[a] > 0.4)) || (!wanted(a, b) && !wanted(b, c) && !wanted(c, a));
    for (let i = 0; i < 5; i++) {
      const first = this.at.length, more = this.refine(wanted, { leave });
      for (let v = first; v < this.at.length; v++) know(v);
      if (!more) break;
    }
    const crossings = new Edges(8), cross = (a, b) => {
      let lo = 0, hi = 1, flo = value[a], fhi = value[b], t = 0.5;
      for (let i = 0; i < 12; i++) {
        t = i < 8 ? Math.max(lo + (hi - lo) * 0.02, Math.min(hi - (hi - lo) * 0.02, lo + (hi - lo) * flo / (flo - fhi))) : (lo + hi) / 2;
        const f = where(...this.cast(this.between(a, b, t)));
        if (Math.abs(f) < 1e-4) break;
        if ((f < 0) === (flo < 0)) { lo = t; flo = f; } else { hi = t; fhi = f; }
      }
      return this.place(this.between(a, b, t));
    };
    const kept = [], moved = [], tris = this.zones.get(from);
    for (let i = 0; i < tris.length; i += 3) {
      const v = [tris[i], tris[i + 1], tris[i + 2]], n = (side[v[0]] === IN) + (side[v[1]] === IN) + (side[v[2]] === IN);
      if (n === 0) { kept.push(v[0], v[1], v[2]); continue; }
      if (n === 3) { moved.push(v[0], v[1], v[2]); continue; }
      const odd = n === 1 ? IN : OUT, k = side[v[0]] === odd ? 0 : side[v[1]] === odd ? 1 : 2, a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3];
      const p = crossings.get(a, b, cross), q = crossings.get(a, c, cross), [one, two] = n === 1 ? [moved, kept] : [kept, moved];
      one.push(a, p, q); two.push(p, b, c, p, c, q);
    }
    this.zones.set(from, kept);
    if (name !== null) this.zones.set(name, [...(this.zones.get(name) ?? []), ...moved]);
    return this;
  }

  /** The open edges of a zone as chains of corners, the zone on their left. Edges on the centreline are not open: the mirror image closes them. */
  rims(name) {
    const tris = this.zones.get(name), next = new Map(), all = new Set();
    for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) all.add(tris[i + k] * 1e6 + tris[i + (k + 1) % 3]);
    for (const id of all) {
      const a = Math.floor(id / 1e6), b = id % 1e6;
      if (!all.has(b * 1e6 + a) && !(this.at[a][0] < 1e-4 && this.at[b][0] < 1e-4)) next.set(a, b);
    }
    return chains(next).filter((c) => c.length > 3);
  }
}

/** Edges [from, to] strung into chains; one that closes ends where it began. */
export function chains(edges) {
  const next = new Map(edges), ends = new Set(next.values()), out = [];
  const walk = (a) => { const c = [a]; while (next.has(a)) { const b = next.get(a); next.delete(a); c.push(b); a = b; } return c; };
  for (const a of [...next.keys()]) if (!ends.has(a) && next.has(a)) out.push(walk(a));
  while (next.size) out.push(walk(next.keys().next().value));
  return out;
}

/** Triangles gathered from skins, walls and parts, to be drawn in one call. */
export class Mould {
  /** extras: further attributes and how many numbers each holds, e.g. { uv: 2 } */
  constructor(extras = {}) { this.sizes = extras; this.position = []; this.normal = []; this.index = []; for (const k in extras) this[k] = []; }
  get count() { return this.position.length / 3; }
  corner(p, n, extra) {
    this.position.push(p[0], p[1], p[2]); this.normal.push(n[0], n[1], n[2]);
    for (const k in this.sizes) this[k].push(...extra[k]);
    return this.count - 1;
  }

  /**
   * Both halves of a skin's zone. `dress(p, n, face, side)` gives a corner's
   * extras; `faceOf(n)` sorts triangles into faces that must not share corners
   * (views of a livery). `sink` moves the surface in by so many metres.
   */
  skin(skin, zone, { dress = () => ({}), faceOf = () => 0, sink = 0 } = {}) {
    const tris = skin.zones.get(zone) ?? [];
    for (const side of [1, -1]) {
      const known = new Map();
      for (let i = 0; i < tris.length; i += 3) {
        const ns = [0, 1, 2].map((k) => skin.normal(tris[i + k])), mean = [0, 1, 2].map((k) => (ns[0][k] + ns[1][k] + ns[2][k]) * (k ? 1 / 3 : side / 3)), face = faceOf(mean, side);
        for (const k of side > 0 ? [0, 1, 2] : [0, 2, 1]) {
          const v = tris[i + k], id = v * 8 + face;
          if (!known.has(id)) {
            const n = ns[k], q = skin.at[v], m = [n[0] * side, n[1], n[2]], p = [(q[0] - n[0] * sink) * side, q[1] - n[1] * sink, q[2] - n[2] * sink];
            known.set(id, this.corner(p, m, dress(p, m, face, side)));
          }
          this.index.push(known.get(id));
        }
      }
    }
    return this;
  }

  /** A band between two chains of points, each corner [p, q]; faces the side from which p-to-q runs left when walking the chain. */
  band(pairs, extra, { closed = false, both = false, normalOf = null, outOf = null } = {}) {
    for (const side of both ? [1, -1] : [1]) {
      const start = this.count, n = pairs.length, on = (p) => [p[0] * side, p[1], p[2]];
      pairs.forEach(([p, q], i) => {
        const a = pairs[closed ? (i + n - 1) % n : Math.max(i - 1, 0)][0], b = pairs[closed ? (i + 1) % n : Math.min(i + 1, n - 1)][0];
        const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        let m = normalOf ? normalOf(i) : [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
        const l = Math.hypot(...m) || 1; m = [m[0] / l * side, m[1] / l, m[2] / l];
        const e = typeof extra === 'function' ? extra(i) : extra, [o, u] = outOf ? outOf(i).map(([a, b, c, r]) => [a * side, b, c, r]) : [];
        this.corner(on(p), m, e, o); this.corner(on(q), m, e, u);
      });
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = start + i * 2, b = start + ((i + 1) % n) * 2;
        if (side > 0) this.index.push(a, b, a + 1, b, b + 1, a + 1); else this.index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    for (const k in this.sizes) g.setAttribute(k, new THREE.Float32BufferAttribute(this[k], this.sizes[k]));
    g.setIndex(this.index);
    return g;
  }
}
