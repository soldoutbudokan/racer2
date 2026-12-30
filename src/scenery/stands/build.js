/**
 * How a grandstand is built: three kinds.
 *
 *   tribune    concrete steps under a steel roof on columns
 *   terrace    concrete steps in the open, on a frame of concrete
 *   scaffold   aluminium decks on tubes, put up for the weekend
 *
 * Each works in its own frame, x along the front, z toward the track, the
 * front at z 0. Walls, steps and steel go into the fabric (city/fabric.js);
 * `out` takes the rest: signs, seats, people, and the thin things that are
 * drawn by how much of a pixel they cover (fence.js).
 */
import { outline } from '../city/fabric.js';

const { rect } = outline;
const TREAD = 0.8, PITCH = 0.52, SEAT = 0.42, WALK = 1.7, AISLE = 1.15;

/** Paint: walls, steel, rail, the panels under it, the board along the roof, seats from the front row back. */
export const SCHEMES = {
  blue: { wall: 0xe3e0d8, steel: 0x2d6d9e, rail: 0xd2a92f, panel: [0.03, 0.15, 0.28], fascia: 0x18335a, seats: [0x27539c, 0xd9d8d2, 0xa62a24] },
  green: { wall: 0xe0ddd2, steel: 0xdcdcd6, rail: 0xdcdcd6, panel: [0.03, 0.13, 0.08], fascia: 0x17402f, seats: [0x1f5c3f, 0x1f5c3f, 0xcfcdc2] },
  red: { wall: 0xdedad0, steel: 0x8c2420, rail: 0xdedcd5, panel: [0.3, 0.29, 0.27], fascia: 0x8c1f1c, seats: [0xa52a22, 0x3a3e44, 0xb9bbba] },
  white: { wall: 0xefeee9, steel: 0xe9e9e4, rail: 0xe9e9e4, panel: [0.42, 0.43, 0.42], fascia: 0x1c3450, seats: [0xd9b632, 0x6fa6cf, 0x2c4a74] },
  orange: { wall: 0xf0eee8, steel: 0xe8e8e3, rail: 0xe8e8e3, panel: [0.55, 0.16, 0.025], fascia: 0xc9500f, seats: [0xd8621c, 0xd8621c, 0xe4e1d8] },
  grey: { wall: 0xd2cfc6, steel: 0xc8cbcb, rail: 0xc8cbcb, panel: [0.2, 0.21, 0.22], fascia: 0x26292c, seats: [0x4b5560, 0x4b5560, 0xb9bbba] },
};

/** Two things every stand has: rows of seats with people in most, and steps up between them. */
function seating({ f, out, r, S, x0, x1, rows, base, first, rise, tread = TREAD, scheme, dim, steps, gates = [], skip = null }) {
  const long = x1 - x0, blocks = Math.max(1, Math.round(long / 11.5)), aisles = Array.from({ length: blocks + 1 }, (_, i) => x0 + AISLE / 2 + (long - AISLE) * i / blocks), wave = [r() * 9, r() * 9, r() * 9];
  // Friends sit together: where it is full and where it is not comes in patches.
  const busy = (x, i) => S.fill + 0.2 * (Math.sin(x * 0.33 + wave[0]) * Math.sin(i * 0.8 + x * 0.06 + wave[1]) + 0.5 * Math.sin(x * 1.1 + i * 1.9 + wave[2])) - (i > rows - 3 ? 0.1 : 0);
  for (let i = 0; i < rows; i++) {
    const y = base + first + i * rise, z = -WALK - i * tread, hidden = dim(i);
    for (let b = 0; b < blocks; b++) {
      const a0 = aisles[b] + AISLE / 2 + 0.08, a1 = aisles[b + 1] - AISLE / 2 - 0.08, n = Math.floor((a1 - a0) / PITCH), step = (a1 - a0) / n;
      for (let k = 0; k < n; k++) {
        const x = a0 + step * (k + 0.5); if (gates.some((g) => i >= g.from && i <= g.to && Math.abs(x - g.x) < 1.6) || skip?.(x, i)) continue;
        if (r() < busy(x, i)) out.person({ keen: S.keen, x: x + (r() - 0.5) * 0.06, y: y + SEAT, z: z - tread + 0.31, yaw: S.gaze?.(x) ?? 0, shade: 1 - hidden });
        else out.seat(x, y, z - tread + 0.31, scheme.seats[Math.min(2, Math.floor((i + (b % 2) * 0.8) / rows * 3))], hidden);
      }
    }
    if (steps) for (const x of aisles) { const below = i ? y - rise : base; if (gates.some((g) => i >= g.from && i <= g.to + 1 && Math.abs(x - g.x) < 1.9)) continue; f.box(x - AISLE / 2, below, z, x + AISLE / 2, below + (y - below) / 2, z + tread / 2, steps, { colour: 0xd8d5cb, only: (e) => e !== 2 }); }
  }
  return aisles;
}

/** The handrail along the front, with painted panels in it. */
function rail(f, out, x0, x1, y, z, scheme, drop = 0.42) {
  f.beam([x0, y + 1.12, z], [x1, y + 1.12, z], 0.075, 0.075, 0.075, 'metal', { colour: scheme.rail, ends: false });
  f.beam([x0, y + 0.13, z], [x1, y + 0.13, z], 0.05, 0.05, 0.05, 'metal', { colour: scheme.rail, ends: false });
  const n = Math.round((x1 - x0) / 2.1); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; f.box(x - 0.035, y - drop, z + 0.01, x + 0.035, y + 1.06, z + 0.085, 'metal', { colour: scheme.rail, top: null, only: (e) => e !== 2 }); }
  out.veil('panels', scheme.panel, [[x0, y + 0.13, z], [x1, y + 0.13, z], [x1, y + 1.06, z], [x0, y + 1.06, z]], [[0, 0], [x1 - x0, 0], [x1 - x0, 0.93], [0, 0.93]]);
}

/** Banners along a wall, one advertiser after another. */
function banners(out, r, x0, x1, y0, high, z, { run = 5, dim = 0 } = {}) {
  let row = Math.floor(r() * 6); const each = high / 0.8 * 4;
  for (let x = x0; x < x1 - each * 0.5;) { const n = Math.min(Math.floor((x1 - x + 0.01) / each), Math.max(1, Math.round(run * (0.7 + 0.6 * r())))); if (n < 1) break; const to = x + n * each; out.sign([x, y0, z], [to, y0, z], [to, y0 + high, z], [x, y0 + high, z], 'banner', [row, 0, n * each, high], { dim }); x = to; row = (row + 1 + Math.floor(r() * 4)) % 6; }
}

/** The ends of a stand: a wall that climbs with the steps. t: how thick. */
function cheeks(f, x, back, low, high, look, { colour, t = 0.24, over = 1.05, frame = null, front = 0 } = {}) {
  for (const e of [1, -1]) {
    const o = e * x, i = e * (x - t), put = (px, z0, y0, z1, y1, flip, what = look, foot = [0, 0], c = colour, extra = {}) => { const q = [[px, foot[0], z0], [px, foot[1], z1], [px, y1, z1], [px, y0, z0]]; f.sheet(...(flip ? [q[1], q[0], q[3], q[2]] : q), what, { colour: c, ...extra }); };
    const h0 = low + over, h1 = high + over, out = e > 0;
    if (frame) { const band = 1.7, a = Math.max(0.2, h0 - band), b = h1 - band; put(o, front, a, back, b, !out, 'frame', [0, 0], colour, frame); put(o, front, h0, back, h1, !out, look, [a, b]); }
    else put(o, front, h0, back, h1, !out);
    put(i, front, h0, back, h1, out, look, [low - 0.1, high - 0.1]);
    const top = [[i, h0, front], [o, h0, front], [o, h1, back], [i, h1, back]]; f.sheet(...(out ? top : [top[1], top[0], top[3], top[2]]), look, { colour });
    f.box(Math.min(o, i), 0, front - 0.02, Math.max(o, i), h0, front, look, { colour, top: null, only: (k) => k === 0 });
  }
}

function tribune({ f, out, r, S }) {
  const scheme = SCHEMES[S.scheme], x = S.long / 2, { rows } = S, base = S.base ?? 1.5, rise = S.rise ?? 0.42, first = 0.24, deck = WALK + rows * TREAD, top = base + first + (rows - 1) * rise, back = -deck - 0.35;
  const roof = S.roof ?? null, edge = roof ? roof.edge ?? -2.6 : -1e3, yBack = top + 3.5, yEdge = yBack + (roof?.climb ?? 0.05) * (edge - back), hides = (z) => (roof ? (z > edge ? 0.12 + 0.3 * Math.exp((edge - z) / 3) : 0.42 + 0.3 * Math.min(1, (edge - z) / 9)) : 0.06), dim = (i) => hides(-WALK - i * TREAD);
  f.lid(rect(-x - 3, back - 3, x + 3, 3), 0.03, 'concrete', { colour: 0xcfccc2 });
  // The front wall, the walk behind it, and the steps.
  f.dim = 0.1; f.box(-x, 0, -0.22, x, base + 0.14, 0, 'concrete', { colour: scheme.wall });
  f.dim = dim(0); f.sheet([-x, base, -0.22], [x, base, -0.22], [x, base, -WALK], [-x, base, -WALK], 'concrete', { colour: 0xd6d3c9 });
  for (let i = 0; i < rows; i++) {
    const y = base + first + i * rise, below = i ? y - rise : base, z = -WALK - i * TREAD; f.dim = dim(i) + 0.22;
    f.sheet([-x, below, z], [x, below, z], [x, y, z], [-x, y, z], 'concrete', { colour: 0xc6c3b9 }); f.dim = dim(i) + 0.12; f.sheet([-x, y, z], [x, y, z], [x, y, z - TREAD], [-x, y, z - TREAD], 'concrete', { colour: 0xd0cdc3 });
  }
  // Ways up from below, in the middle of every other block.
  const gates = []; if (rows >= 11) { const blocks = Math.max(1, Math.round(S.long / 11.5)), from = 3, tall = 2.55, to = from + Math.ceil(tall / rise) - 1; for (let b = 1; b < blocks; b += 3) { const gx = -x + AISLE / 2 + (S.long - AISLE) * b / blocks, z = -WALK - from * TREAD, y = base + first + (from - 1) * rise; gates.push({ x: gx, from, to }); f.dim = 0.35; f.walls(rect(gx - 1.45, -WALK - (to + 1) * TREAD, gx + 1.45, z + 0.02), y, y + tall, 'gate', { bay: 2.9, floor: tall, colour: 0xd6d3c9, endLook: 'concrete', only: (e) => e === 0 }); f.walls(rect(gx - 1.45, -WALK - (to + 1) * TREAD, gx + 1.45, z + 0.02), y, y + tall, 'concrete', { colour: 0xd0cdc3, only: (e) => e === 1 || e === 3 }); f.lid(rect(gx - 1.45, -WALK - (to + 1) * TREAD, gx + 1.45, z + 0.02), y + tall, 'concrete', { colour: 0xd0cdc3 }); f.dim = 0; rail(f, out, gx - 1.4, gx + 1.4, y + tall, z - 0.08, scheme); } }
  f.dim = 0.15; seating({ f, out, r, S, x0: -x + 0.3, x1: x - 0.3, rows, base, first, rise, scheme, dim, steps: 'concrete', gates });
  cheeks(f, x, back, base, top, 'concrete', { colour: scheme.wall, frame: S.open ? { bay: 5.6, floor: 3.4 } : null });
  f.dim = 0; rail(f, out, -x + 0.25, x - 0.25, base + 0.14, -0.1, scheme);
  if (base > 1.2) banners(out, r, -x + 1, x - 1, base - 1.0, 0.9, 0.03, { run: 6 });
  // Behind: a frame of concrete with the dark of the concourse in it, and a wall over the top row.
  f.walls(rect(-x, back, x, 0), 0, top + 1.25, 'frame', { bay: 7.4, floor: 3.4, colour: scheme.wall, only: (e) => e === 2 });
  f.sheet([-x, top, back + 0.3], [x, top, back + 0.3], [x, top + 1.25, back + 0.3], [-x, top + 1.25, back + 0.3], 'concrete', { colour: 0xcfccc2 }); f.lid(rect(-x, back, x, back + 0.3), top + 1.25, 'concrete', { colour: scheme.wall });
  // Somebody always stands: along the walk, and against the wall at the top.
  for (let k = 0; k < S.long / 7; k++) { const up = r() < 0.6, px = (r() - 0.5) * (S.long - 4); out.person({ x: px, y: up ? top : base, z: up ? back + 0.75 : -0.65 - r() * 0.5, yaw: (r() - 0.5) * 0.9, standing: true, shade: 1 - dim(up ? rows - 1 : 0) }); }
  if (!roof) return { x, back: back - 0.2, front: 0.1, top: top + 1.4 };

  // The roof: frames of painted steel on columns, bars across them, profiled sheet on top.
  const over = roof.over ?? 1.6, tail = back - over, yTail = yBack - 0.05 * over, n = Math.max(2, Math.round(S.long / 8.6)), slope = (z) => yBack + (yEdge - yBack) * (z - back) / (edge - back);
  for (let i = 0; i <= n; i++) {
    const c = -x + 0.45 + (S.long - 0.9) * i / n; f.dim = 0.45;
    f.beam([c, slope(back) - 0.32, back + 0.2], [c, slope(edge) - 0.32, edge - 0.15], 0.24, 0.95, 0.3, 'metal', { colour: scheme.steel }); f.beam([c, yTail - 0.3, tail + 0.1], [c, slope(back) - 0.32, back + 0.2], 0.24, 0.25, 0.95, 'metal', { colour: scheme.steel });
    f.dim = 0.3; f.box(c - 0.17, top, back + 0.02, c + 0.17, slope(back) - 0.9, back + 0.36, 'metal', { colour: scheme.steel, top: null }); if (roof.columns && i % 2 === 0) { const z = edge - 1.7; f.post(c, z, 0.12, base + first + Math.max(0, Math.floor((-WALK - z) / TREAD)) * rise, slope(z) - 0.5, 'metal', { colour: roof.columns, sides: 10 }); }
    if (over > 1) f.box(c - 0.07, top + 1, tail + 0.15, c + 0.07, yTail - 0.5, tail + 0.29, 'metal', { colour: scheme.steel, top: null });
  }
  f.dim = 0.5; const bars = Math.max(3, Math.round((edge - tail) / 2.3)); for (let k = 0; k <= bars; k++) { const z = tail + 0.2 + (edge - tail - 0.4) * k / bars, y = z < back ? yTail + (slope(back) - yTail) * (z - tail) / (back - tail) : slope(z); f.beam([-x - 0.4, y - 0.08, z], [x + 0.4, y - 0.08, z], 0.11, 0.24, 0.24, 'metal', { colour: scheme.steel, ends: false }); }
  const w = x + 0.7, A = [yTail, tail], B = [slope(back), back], C = [slope(edge), edge];
  for (const [[ya, za], [yb, zb]] of [[A, B], [B, C]]) { f.dim = 0; f.sheet([-w, yb + 0.1, zb], [w, yb + 0.1, zb], [w, ya + 0.1, za], [-w, ya + 0.1, za], 'ribs25', { colour: 0xc9cbc8 }); f.dim = 0.58; f.sheet([-w, ya - 0.06, za], [w, ya - 0.06, za], [w, yb - 0.06, zb], [-w, yb - 0.06, zb], 'ribs25', { colour: 0xb9b6ac }); }
  // The board along its edge.
  const high = roof.board ?? 1.35, y0 = slope(edge) - high + 0.32; f.dim = 0; f.box(-w, y0, edge, w, y0 + high, edge + 0.16, 'metal', { colour: scheme.fascia, under: true }); f.box(-w, yTail - 0.3, tail - 0.1, w, yTail + 0.14, tail, 'metal', { colour: scheme.fascia, under: true });
  for (const e of [1, -1]) f.beam([e * w, slope(edge) + 0.14, edge], [e * w, slope(back) + 0.14, back], 0.1, 0.5, 0.5, 'metal', { colour: scheme.fascia });
  const letter = high * 0.72, wide = letter * 8, put = (cx, spot) => out.sign([cx - wide / 2, y0 + (high - letter) / 2, edge + 0.18], [cx + wide / 2, y0 + (high - letter) / 2, edge + 0.18], [cx + wide / 2, y0 + (high + letter) / 2, edge + 0.18], [cx - wide / 2, y0 + (high + letter) / 2, edge + 0.18], 'stand', [spot]);
  out.sign([-w, y0, edge + 0.165], [w, y0, edge + 0.165], [w, y0 + high, edge + 0.165], [-w, y0 + high, edge + 0.165], 'ground', [S.name ?? 0]);
  put(0, S.name ?? 0); const each = letter / 0.8 * 4; let row = Math.floor(r() * 6); for (const e of [1, -1]) for (let k = 0; k < 8; k++) { const from = wide / 2 + 2.4 + k * (each * 2 + 1.4), to = from + each * 2; if (to > w - 0.6) break; const [a, b] = e > 0 ? [from, to] : [-to, -from]; out.sign([a, y0 + (high - letter) / 2, edge + 0.18], [b, y0 + (high - letter) / 2, edge + 0.18], [b, y0 + (high + letter) / 2, edge + 0.18], [a, y0 + (high + letter) / 2, edge + 0.18], 'banner', [row, 0, each * 2, letter], {}); row = (row + 1) % 6; }
  return { x: w, back: tail - 0.2, front: 0.1, top: Math.max(slope(edge), yBack) + 0.5 };
}

const terrace = (o) => tribune({ ...o, S: { open: true, ...o.S, roof: null } });

function scaffold({ f, out, r, S }) {
  const scheme = SCHEMES[S.scheme], x = S.long / 2, { rows } = S, base = S.base ?? 1.35, rise = S.rise ?? 0.36, first = 0.2, tread = 0.76, top = base + first + (rows - 1) * rise, back = -WALK - rows * tread, alloy = 0xb7babb, dim = (i) => 0.06 + 0.02 * i / rows;
  f.lid(rect(-x - 1.5, back - 2, x + 1.5, 2), 0.03, 'concrete', { colour: 0xb7b2a4 });
  f.dim = 0.05; f.sheet([-x, base, 0], [x, base, 0], [x, base, -WALK], [-x, base, -WALK], 'planks', { colour: alloy });
  for (let i = 0; i < rows; i++) {
    const y = base + first + i * rise, below = i ? y - rise : base, z = -WALK - i * tread; f.dim = 0.5;
    f.sheet([-x, below, z], [x, below, z], [x, y - 0.05, z], [-x, y - 0.05, z], 'metal', { colour: 0x4a4d4f }); f.dim = 0.12; f.sheet([-x, y - 0.05, z + 0.02], [x, y - 0.05, z + 0.02], [x, y, z + 0.02], [-x, y, z + 0.02], 'metal', { colour: 0xd4d6d6 }); f.sheet([-x, y, z + 0.02], [x, y, z + 0.02], [x, y, z - tread], [-x, y, z - tread], 'planks', { colour: alloy });
  }
  f.dim = 0.05; seating({ f, out, r, S, x0: -x + 0.1, x1: x - 0.1, rows, base, first, rise, tread, scheme, dim, steps: 'planks' });
  f.dim = 0; rail(f, out, -x + 0.05, x - 0.05, base, -0.05, scheme, 0);
  // A skirt of banners hides the tubes in front.
  f.dim = 0.1; f.sheet([-x, 0.02, -0.02], [x, 0.02, -0.02], [x, base - 0.03, -0.02], [-x, base - 0.03, -0.02], 'plaster', { colour: scheme.fascia }); banners(out, r, -x + 0.1, x - 0.1, 0.18, base - 0.32, 0.01, { run: 3 });
  // The tubes at both ends and behind, with a windbreak above the last row.
  const tube = [0.3, 0.31, 0.315]; for (const e of [1, -1]) { const p = [[e * x, 0, 0], [e * x, 0, back], [e * x, top + 1.1, back], [e * x, base + 1.1, 0]], w = [[0, 0], [-back, 0], [-back, top + 1.1], [0, base + 1.1]]; out.veil('lattice', tube, p, w); f.beam([e * x, base + 1.12, -0.05], [e * x, top + 1.12, back], 0.06, 0.06, 0.06, 'metal', { colour: scheme.rail }); f.beam([e * x, base + 0.05, -0.05], [e * x, top + 0.05, back], 0.08, 0.14, 0.14, 'metal', { colour: 0x9b9fa1 }); }
  out.veil('lattice', tube, [[-x, 0, back], [x, 0, back], [x, top + 1.2, back], [-x, top + 1.2, back]], [[0, 0], [S.long, 0], [S.long, top + 1.2], [0, top + 1.2]]);
  f.sheet([-x, top - 0.4, back - 0.02], [x, top - 0.4, back - 0.02], [x, top + 1.25, back - 0.02], [-x, top + 1.25, back - 0.02], 'plaster', { colour: scheme.fascia, both: true });
  for (let k = 0; k < S.long / 9; k++) out.person({ x: (r() - 0.5) * (S.long - 3), y: base, z: -0.6 - r() * 0.6, yaw: (r() - 0.5) * 0.9, standing: true, shade: 0.94 });
  return { x, back, front: 0.1, top: top + 1.3 };
}

export const kinds = { tribune, terrace, scaffold };
