/**
 * Where everything in town stands.
 *
 * The streets the race runs through are laid out by hand, building by building,
 * because that is what a street circuit is remembered by: towers closing the
 * view at the end of the pit straight, an old terrace under glass on the long
 * one, a green in the crook of the hairpin, the bay all down one side of the
 * run home. What lies behind is filled in block by block. Numbers only: the
 * things themselves are made in buildings.js, street.js and bay.js, and the
 * stands and the pits in ../trackside.
 *
 * A place along the lap is given in metres from the line; OUT is the driver's
 * right, the outside of the loop, and IN the other side.
 */
import { makeRandom } from '../rng.js';

export const OUT = 1, IN = -1;
const CELL = 2, AREA = { x0: -480, z0: -430, x1: 1130, z1: 640 };
const FREE = 0, ROAD = 1, WATER = 2, BUILT = 3, STREET = 4, GREEN = 5;

// Both long runs lie the same way across the map, and the town is built along
// them: u metres east down the long straight from its middle, v metres north
// of it. Streets cross it every 88 m, at u = -7 + 88 k.
const ACROSS = [0.9818, -0.1899], UP = [0.1899, 0.9818], MIDDLE = [313, 84.9], SLANT = Math.atan2(0.1899, 0.9818);
export const onGrid = (u, v) => [MIDDLE[0] + ACROSS[0] * u + UP[0] * v, MIDDLE[1] + ACROSS[1] * u + UP[1] * v];

/** The edge of the quay, from the east end of the run home round to the south-west. */
const QUAY = [[1500, 150], [1180, 118], [960, 128], [838, 122], [800, 104], [811, 74], [811, 36], [793, 12], [742, -56], [690, -124], [672, -146], [640, -162], [560, -168], [486, -169], [456, -156], [400, -112], [338, -65], [300, -48], [262, -41], [247, -58], [236, -118], [228, -186], [196, -252], [120, -292], [20, -306], [-120, -318], [-330, -372], [-700, -430], [-1500, -520]];

/** Middles of the tall parts of town: x, z, metres added there, how far they spread. */
const CORES = [[-170, 270, 128, 150], [40, 330, 150, 120], [330, 300, 112, 140], [-190, 20, 84, 130], [620, 380, 74, 130], [930, 300, 58, 110]];

/** Lawns, before they are trimmed back from the barrier: `inner` ones lie inside the loop. */
const GREENS = [
  { inner: true, edge: [[610, -52], [660, -140], [820, 40], [780, 160], [700, 240], [640, 230], [596, 0]] },
  { inner: false, edge: [[470, 38], [530, -30], [570, -30], [596, 26], [584, 42], [520, 58], [482, 56]] },
  { inner: false, edge: [[92, 0], [250, -36], [233, -58], [222, -120], [214, -184], [184, -240], [110, -278], [30, -290], [44, -190], [90, -190]] },
  { inner: false, edge: [[530, -100], [600, -100], [640, -154], [560, -160], [486, -160], [516, -120]] },
  { inner: true, edge: [[446, -46], [474, -118], [500, -132], [546, -66], [530, -44], [486, 6], [452, 30], [440, 4]] },
];

/** Footpaths over them. */
const PATHS = [[628, 60, 752, 122], [672, -112, 676, 206], [640, 150, 738, 70], [500, 40, 578, 20], [540, -20, 528, 52], [100, -40, 226, -96], [96, -150, 214, -150], [160, -20, 120, -270], [470, -30, 512, -112], [540, -104, 600, -156]];

export function planTown(frames, armco) {
  const r = makeRandom('town plan'), n = frames.length, W = Math.round((AREA.x1 - AREA.x0) / CELL), H = Math.round((AREA.z1 - AREA.z0) / CELL);
  const taken = new Uint8Array(W * H), away = new Float32Array(W * H).fill(1e6), buildings = [], streets = [];

  // ---- the lap by metres ----
  const run = [0]; for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(frames[i % n].pos.x - frames[i - 1].pos.x, frames[i % n].pos.z - frames[i - 1].pos.z));
  const lap = run[n];
  /** The point `off` metres beyond the barrier at metre s, and the way from the road to it. */
  function beside(s, side, off) {
    s = ((s % lap) + lap) % lap;
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run[m] <= s) lo = m; else hi = m; }
    const a = frames[lo], b = frames[(lo + 1) % n], t = (s - run[lo]) / (run[lo + 1] - run[lo]), ox = (a.left.x + (b.left.x - a.left.x) * t) * side, oz = (a.left.z + (b.left.z - a.left.z) * t) * side;
    return { x: a.pos.x + (b.pos.x - a.pos.x) * t + ox * (armco + off), z: a.pos.z + (b.pos.z - a.pos.z) * t + oz * (armco + off), ox, oz };
  }

  /** How sharply the road bends at metre s, 1/m, + toward side +1. */
  function bend(s) { const a = beside(s - 4, 1, 0), b = beside(s + 4, 1, 0); return (a.ox * b.oz - a.oz * b.ox) / 8; }

  // ---- what is where ----
  const at = (x, z) => { const i = Math.floor((x - AREA.x0) / CELL), j = Math.floor((z - AREA.z0) / CELL); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  /** Every cell whose middle lies inside an outline. */
  function fill(poly, see) {
    for (let j = 0; j < H; j++) {
      const z = AREA.z0 + (j + 0.5) * CELL, cuts = [];
      for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) { const [xi, zi] = poly[i], [xk, zk] = poly[k]; if ((zi > z) !== (zk > z)) cuts.push((xk - xi) * (z - zi) / (zk - zi) + xi); }
      cuts.sort((p, q) => p - q);
      for (let c = 0; c + 1 < cuts.length; c += 2) for (let i = Math.max(0, Math.ceil((cuts[c] - AREA.x0) / CELL - 0.5)); i < Math.min(W, (cuts[c + 1] - AREA.x0) / CELL - 0.5); i++) see(j * W + i);
    }
  }
  for (let q = 0; q < n; q += 2) {
    const { pos } = frames[q], k = 30, i0 = Math.floor((pos.x - AREA.x0) / CELL), j0 = Math.floor((pos.z - AREA.z0) / CELL);
    for (let j = Math.max(0, j0 - k); j <= Math.min(H - 1, j0 + k); j++) for (let i = Math.max(0, i0 - k); i <= Math.min(W - 1, i0 + k); i++) {
      const dx = AREA.x0 + (i + 0.5) * CELL - pos.x, dz = AREA.z0 + (j + 0.5) * CELL - pos.z, d = dx * dx + dz * dz, o = j * W + i; if (d < away[o]) away[o] = d;
    }
  }
  for (let o = 0; o < away.length; o++) away[o] = Math.sqrt(away[o]);
  const loop = frames.filter((_, i) => i % 3 === 0).map((f) => [f.pos.x, f.pos.z]), inner = new Uint8Array(W * H);
  fill(loop, (o) => { inner[o] = 1; });
  for (const g of GREENS) fill(g.edge, (o) => { if (!!inner[o] === g.inner) taken[o] = GREEN; });
  fill([...QUAY, [-1500, -2600], [1500, -2600]], (o) => { taken[o] = WATER; });
  for (let o = 0; o < away.length; o++) if (away[o] < armco + 0.8) taken[o] = ROAD;
  // Every cell under a turned rectangle, given by the middle of its front.
  function each(x, z, yaw, w, d, grow, see) {
    const c = Math.cos(yaw), s = Math.sin(yaw), step = CELL * 0.75;
    for (let v = grow; ; v -= step) { const vv = Math.max(v, -d - grow); for (let u = -w / 2 - grow; ; u += step) { const uu = Math.min(u, w / 2 + grow); if (see(at(x + c * uu + s * vv, z - s * uu + c * vv)) === false) return false; if (uu === w / 2 + grow) break; } if (vv === -d - grow) break; }
    return true;
  }

  // Whether two turned rectangles come closer than `gap`.
  const corners = (b, grow = 0) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), hw = b.w / 2 + grow; return [[-hw, grow], [hw, grow], [hw, -b.d - grow], [-hw, -b.d - grow]].map(([u, v]) => [b.x + c * u + s * v, b.z - s * u + c * v]); };
  function clash(a, b, gap) {
    const p = corners(a, gap), q = corners(b);
    for (const yaw of [a.yaw, b.yaw]) for (const [ax, az] of [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]]) {
      const on = (list) => { let lo = Infinity, hi = -Infinity; for (const [x, z] of list) { const t = x * ax + z * az; lo = Math.min(lo, t); hi = Math.max(hi, t); } return [lo, hi]; }, [a0, a1] = on(p), [b0, b1] = on(q);
      if (a1 <= b0 + 1e-3 || b1 <= a0 + 1e-3) return false;
    }
    return true;
  }
  /** Put a building up if there is room. By hand it may stand on a lawn, or right on the pavement. */
  function build(design, x, z, yaw, w, d, h, { gap = 0, byHand = true } = {}) {
    const b = { design, x, z, yaw, w, d, h, id: buildings.length + 1 };
    // A cell is two metres wide, so only what lies well inside counts.
    if (!each(x, z, yaw, w, d, byHand ? 0 : -1.6, (o) => o >= 0 && taken[o] !== ROAD && taken[o] !== WATER && (byHand || (taken[o] !== STREET && taken[o] !== GREEN)))) return false;
    for (const other of buildings) if (Math.abs(other.x - x) + Math.abs(other.z - z) < 260 && clash(b, other, gap)) return false;
    each(x, z, yaw, w, d, 0, (o) => { taken[o] = BUILT; });
    buildings.push(b);
    return true;
  }
  /** Keep ground beside the pit straight for what trackside/ builds there: the middle of its front, which faces west, how long and how deep. */
  const hold = (x, z, w, d) => each(x, z, -Math.PI / 2, w, d, 0, (o) => { taken[o] = BUILT; });
  /** A street from (x, z) the way (dx, dz) points, as far as it can go. */
  function street(x, z, dx, dz, length, half = 4.6, walk = 3) {
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    // Closed off at the circuit, and not built out over the water or a lawn.
    let from = null; const cut = (a, b) => { if (b - a > 8) { streets.push({ x: x + dx * a, z: z + dz * a, dx, dz, length: b - a, half }); each(x + dx * a, z + dz * a, Math.atan2(-dx, -dz), (half + walk) * 2, b - a, 0, (o) => { if (o >= 0 && taken[o] === FREE) taken[o] = STREET; }); } };
    for (let t = 0; t <= length + 1; t += 1) {
      const p = at(x + dx * t, z + dz * t), side = [-half, half].map((k) => at(x + dx * t - dz * k, z + dz * t + dx * k)), clear = t <= length && [p, ...side].every((o) => o >= 0 && (taken[o] === FREE || taken[o] === STREET));
      if (clear && from === null) from = t; else if (!clear && from !== null) { cut(from, t); from = null; }
    }
  }
  const lane = (u0, v0, u1, v1, half, walk) => { const [x, z] = onGrid(u0, v0), [x1, z1] = onGrid(u1, v1); street(x, z, x1 - x, z1 - z, Math.hypot(x1 - x, z1 - z), half, walk); };

  const missed = [];
  /**
   * A row of fronts along the lap. Items follow one another by the metre:
   * a building [design, width, depth, height, metres back from the barrier],
   * a number for a gap, or { street: length }, which takes up 18 m.
   */
  function fronts(side, from, back, items) {
    let s = from;
    for (const item of items) {
      if (typeof item === 'number') { s += item; continue; }
      if (item.street) { const p = beside(s + 9, side, 1); street(p.x, p.z, p.ox, p.oz, item.street); s += 18; continue; }
      const [design, w, d, h, b = back] = item, p = beside(s + w / 2, side, b);
      if (!build(design, p.x, p.z, Math.atan2(-p.ox, -p.oz), w, d, h)) missed.push([design, Math.round(s + w / 2), side]);
      s += w;
    }
  }
  /** The same along any line on the map, whose fronts look the way (nx, nz) points; items run to their right. */
  function line([x, z], [nx, nz], items) {
    const yaw = Math.atan2(nx, nz), ux = Math.cos(yaw), uz = -Math.sin(yaw); let s = 0;
    for (const item of items) {
      if (typeof item === 'number') { s += item; continue; }
      const [design, w, d, h, b = 0] = item, px = x + ux * (s + w / 2) - Math.sin(yaw) * b, pz = z + uz * (s + w / 2) - Math.cos(yaw) * b;
      if (!build(design, px, pz, yaw, w, d, h)) missed.push([design, 'line', Math.round(px), Math.round(pz)]);
      s += w;
    }
  }
  const NORTH = UP, SOUTH = [-UP[0], -UP[1]];

  // ---- by hand ----
  // Beside the pit straight: the pit lane and the paddock building on one
  // side; on the other a street behind the stands, with towers along it.
  street(15.3, -136, 0, 1, 182, 5.9, 0.4);
  hold(21.2, -54, 150, 19); hold(20.2, 28.6, 14, 23); hold(18, -146, 27, 16); hold(42, -66, 84, 14);
  street(-46, 214, 0, -1, 500, 5, 3.4);
  for (const z of [174, 96, 18, -60, -138, -216]) street(-51, z, -1, 0, 420, 4.4, 2.2);
  line([-56, 167], [1, 0], [['flats', 40, 20, 62], 3, ['walkup', 21, 20, 26], 14, ['fillet', 33, 30, 136], 2, ['ribbed', 30, 30, 98], 13, ['blades', 36, 30, 148], 2, ['banded', 27, 28, 54], 13, ['stepped', 33, 28, 74], 2, ['crate', 30, 28, 60], 13, ['stepped', 30, 26, 44], 2, ['walkup', 32, 20, 24]]);
  // The first corner: the view up the straight ends in the tallest towers.
  lane(-330, 101, 150, 101, 5, 3.2);
  line(onGrid(-279, 110), SOUTH, [['drum', 30, 24, 118], 5, ['flared', 36, 24, 178]]); line(onGrid(-191, 110), SOUTH, [['stepped', 32, 24, 92], 5, ['fillet', 34, 24, 138]]);
  // The boulevard: hotels on the sunny side, a gallery of shops across from them.
  fronts(OUT, 212, 14, [['crate', 36, 28, 62], 4, ['fillet', 36, 30, 126], { street: 48 }, ['banded', 28, 26, 46]]);
  fronts(IN, 214, 9, [['gallery', 76, 32, 17], { street: 60 }]);
  lane(-262, -15, -96, -15, 4.4, 2.4);
  line(onGrid(-262, -23), NORTH, [['blades', 38, 28, 122], 4, ['ribbed', 30, 28, 88], 5, ['carpark', 42, 28, 18]]);
  // The long straight: old terraces inside, offices and flats opposite, and
  // glass standing behind both.
  fronts(OUT, 416, 10, [['ribbed', 32, 30, 96], 4, ['stepped', 32, 26, 54], { street: 50 }, ['flats', 44, 18, 62], 4, ['walkup', 22, 18, 25], { street: 50 }, ['fillet', 34, 30, 132], 4, ['banded', 26, 22, 40, 9]]);
  lane(-92, 55, 156, 55, 4.4, 2.4);
  line(onGrid(66, 62), SOUTH, [['crate', 32, 30, 66], 5, ['drum', 32, 31, 112]]); line(onGrid(154, 62), SOUTH, [['banded', 28, 28, 52], 4, ['blades', 38, 30, 138]]); line(onGrid(-20, 62), SOUTH, [['stepped', 34, 28, 88], 3, ['banded', 32, 28, 50]]);
  fronts(IN, 416, 6.6, [['shophouses', 48, 16, 12], 0.4, ['deco', 20, 15, 16], { street: 36 }, ['shophouses', 42, 16, 12], 0.4, ['walkup', 27, 17, 20], { street: 36 }, ['shophouses', 48, 16, 12]]);
  lane(-96, -37, 160, -37, 3.6, 1.6);
  // Out of the hairpin: the town hall faces the green in full sun.
  fronts(OUT, 834, 13, [['civic', 66, 30, 20, 17], { street: 70 }, ['deco', 32, 20, 17], 3, ['walkup', 28, 20, 24], 3, ['stepped', 30, 26, 58, 15]]);
  fronts(OUT, 1042, 14, [['banded', 32, 24, 46]]);
  fronts(OUT, 1120, 11, [['flats', 40, 18, 50]]); fronts(OUT, 1192, 12, [['deco', 26, 18, 17]]);
  // The run home: what faces the bay, in the sun all day.
  fronts(IN, 1744, 11, [['flats', 42, 18, 56], 5, ['banded', 28, 24, 34], { street: 40 }, ['walkup', 27, 18, 24]]);
  fronts(IN, 1916, 11, [['drum', 32, 31, 128], 7, ['gallery', 56, 24, 15], { street: 44 }, ['flared', 34, 31, 158], 6, ['crate', 32, 26, 58], 5, ['walkup', 26, 20, 22]]);
  fronts(IN, 664, 8, [['walkup', 26, 18, 21], 3, ['deco', 24, 16, 13]]);

  // Under the wheel on the point.
  build('gallery', 169, -124, Math.PI / 2 - 0.17, 44, 17, 9);

  // ---- block by block ----
  const near = (x, z) => { const o = at(x, z); return o < 0 ? 1e3 : away[o]; }, sparse = frames.filter((_, q) => q % 24 === 0);
  const storeys = (x, z) => { let up = 0; for (const [cx, cz, peak, spread] of CORES) up = Math.max(up, peak * Math.exp(-(((x - cx) ** 2 + (z - cz) ** 2) / spread ** 2))); return 12 + r() * 15 + up * (0.45 + 0.65 * r()); };
  const choose = (h, far) => {
    const some = (list) => list[Math.floor(r() * list.length)];
    if (far) return 'block';
    return h > 92 ? some(['fillet', 'blades', 'ribbed', 'flared', 'drum', 'crate']) : h > 44 ? some(['ribbed', 'stepped', 'banded', 'crate', 'flats', 'block', 'block']) : some(['block', 'block', 'walkup', 'banded', 'block', 'carpark']);
  };
  /** Blocks of two rows, back to back, with a street round each. */
  function blocks(angle, [ox, oz], pu, pv, roadway, [i0, i1], [j0, j1], keep = () => true, paved = true) {
    const c = Math.cos(angle), s = Math.sin(angle), to = (u, v) => [ox + c * u + s * v, oz - s * u + c * v];
    if (paved) {
      for (let i = i0; i <= i1 + 1; i++) { const [x, z] = to((i - 0.5) * pu, (j0 - 0.5) * pv); street(x, z, s, c, (j1 - j0 + 1) * pv, 4, 2.2); }
      for (let j = j0; j <= j1 + 1; j++) { const [x, z] = to((i0 - 0.5) * pu, (j - 0.5) * pv); street(x, z, c, -s, (i1 - i0 + 1) * pu, 4, 2.2); }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [mx, mz] = to(i * pu, j * pv); if (!keep(mx, mz) || at(mx, mz) < 0) continue;
      const wide = pu - roadway, deep = (pv - roadway) / 2, tall = storeys(mx, mz) > 58;
      for (const row of [1, -1]) {
        const parts = tall ? 1 + Math.round(r()) : 2 + Math.floor(r() * 2), w = wide / parts;
        for (let k = 0; k < parts; k++) {
          const u = i * pu - wide / 2 + w * (k + 0.5), h = storeys(mx, mz), [x, z] = to(u, j * pv + row * (deep - 1.6)), far = Math.min(...sparse.map((f) => Math.hypot(f.pos.x - x, f.pos.z - z))) > 230;
          const width = Math.min(w - 1.5, h > 60 ? 38 : 60) - r() * 3, depth = deep - 2.6 - r() * 3, yaw = angle + (row > 0 ? 0 : Math.PI);
          if (!build(choose(h, far), x, z, yaw, width, depth, h, { gap: 0.8, byHand: false })) build('block', x, z, yaw, width * 0.62, depth * 0.8, Math.min(h, 40), { gap: 0.8, byHand: false });
        }
      }
    }
  }
  blocks(0, [-82 - 72, 57 + 0], 72, 78, 14, [-4, 1], [-5, 7], (x) => x < -70);
  blocks(SLANT, onGrid(37, 133), 88, 64, 14, [-5, 9], [0, 7], (x) => x > -80);
  blocks(SLANT, onGrid(37, 78), 88, 46, 14, [1, 8], [0, 0]);

  return { buildings, streets, quay: QUAY, greens: GREENS, paths: PATHS, loop, beside, bend, length: lap, near, at: (x, z) => { const o = at(x, z); return o < 0 ? FREE : taken[o]; }, lap, missed, area: AREA, slant: SLANT };
}

/** Whether a point lies inside an outline. */
export function within(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; }
  return inside;
}
