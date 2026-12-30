/**
 * The pits: a wall with the teams' stands on it, the lane, a row of garages,
 * and over them whatever the circuit has built there.
 *
 * Its own frame: x along the building, z toward the track, the garage doors at
 * z 0. Everything solid goes into the fabric (city/fabric.js), so the pits are
 * a couple of draws however much stands about in them.
 */
import * as THREE from 'three';
import { outline } from '../city/fabric.js';
import { bannerSign, clockSign, garageSign, standName, wordSign } from '../signs.js';

const { rect } = outline;
const LOW = 4.5, BAY = 6.05, WHITE = 0xe9e7e0, SKIN = 0.03;
// One pair of garages to a team: its colour, and the shirt its people wear (crowd/index.js).
export const TEAMS = [[0xa8211d, 8], [0x1b3259, 2], [0xd9d7cf, 4], [0x0f5b4e, 11], [0xc8961f, 0], [0x3c4249, 5]];
export const LANE = 11.8;                // m from the pit wall to the doors

/** Where they are: which side, metres round the lap to their middle, how long; what is built over them; and how many teams have brought a house (tents.js). */
export const PITS = {
  gp: { side: 1, middle: 27, long: 146, over: 'terrace', high: 12.4, trim: 0x22384f, units: 2 },
  sprint: { side: 1, middle: 27, long: 146, over: 'deck', high: 6.05, trim: 0x7c1d1a, units: 3 },
  parco: { side: 1, middle: 27, long: 134, over: 'galleries', high: 11.2, trim: 0x1f4a38, wall: 0xe8d9b4, units: 3 },
  brands: { side: 1, middle: 18, long: 122, over: 'deck', high: 6.05, trim: 0x23402f, units: 2 },
  zee: { side: 1, middle: 20, long: 134, over: 'terrace', high: 12.4, trim: 0x24506b, units: 2 },
  downtown: { side: -1, middle: -54, long: 146, over: 'terrace', high: 12.4, trim: 0x2b3338, units: 5 },
};

/** Tyres stacked in their blankets, a cabinet on wheels, a jack leaning on it. */
export function clutter(f, r, x, z, colour) {
  const kind = r();
  if (kind < 0.55) { const high = 0.36 * (2 + Math.floor(r() * 3)); for (const [dx, dz] of r() < 0.5 ? [[0, 0], [0.74, 0.05]] : [[0, 0]]) { f.post(x + dx, z + dz, 0.345, 0, high, 'plaster', { colour: 0x1b1b1d, sides: 10, cap: true }); f.post(x + dx, z + dz, 0.2, high, high + 0.012, 'metal', { colour: 0x8b8f92, sides: 8, cap: true }); } }
  else if (kind < 0.85) { f.box(x - 0.55, 0.12, z - 0.32, x + 0.55, 1.02, z + 0.32, 'metal', { colour }); f.box(x - 0.58, 1.02, z - 0.35, x + 0.58, 1.07, z + 0.35, 'metal', { colour: 0x35383b }); }
  else { f.box(x - 0.7, 0.05, z - 0.4, x + 0.7, 0.18, z + 0.4, 'metal', { colour: 0x4a4e52 }); f.box(x - 0.6, 0.18, z - 0.34, x - 0.1, 0.9, z + 0.3, 'metal', { colour: 0x2b2d30 }); f.box(x, 0.18, z - 0.3, x + 0.55, 0.62, z + 0.3, 'plaster', { colour: 0xc9c6bc }); }
}

/** One team's stand on the wall: a desk of screens under a canopy, its people facing the track. */
export function perch(f, out, r, x, z, team, row) {
  const [colour, shirt] = team, w = 1.75;
  f.box(x - w, 0, z - 1.35, x + w, 0.5, z - 0.2, 'metal', { colour: 0x7c8184 }); f.box(x - w, 0.5, z - 0.62, x + w, 1.42, z - 0.34, 'metal', { colour }); { const e = 1.55, h = e * 2 / 5.333; out.sign([x - e, 1.38 - h, z - 0.325], [x + e, 1.38 - h, z - 0.325], [x + e, 1.38, z - 0.325], [x - e, 1.38, z - 0.325], wordSign(row, 0)); }
  f.box(x - w + 0.12, 1.42, z - 0.55, x + w - 0.12, 2.02, z - 0.47, 'metal', { colour: 0x111315 });                      // screens, seen from behind
  for (const e of [-1, 1]) f.box(x + e * (w - 0.05) - 0.04, 0.5, z - 0.5, x + e * (w - 0.05) + 0.04, 2.62, z - 0.42, 'metal', { colour: 0xb9bcbd, top: null });
  f.sheet([x - w - 0.15, 2.52, z - 1.7], [x - w - 0.15, 2.72, z + 0.25], [x + w + 0.15, 2.72, z + 0.25], [x + w + 0.15, 2.52, z - 1.7], 'metal', { colour, both: true }); f.box(x - w - 0.15, 2.6, z + 0.2, x + w + 0.15, 2.86, z + 0.27, 'metal', { colour });
  for (const e of [-1, 0, 1]) if (r() < 0.82) out.person({ x: x + e * 1.02, y: 1.05, z: z - 1.0, yaw: 0, shirt, shade: 0.6 });
}

/**
 * What stands on top of the garages. Each gets the same kit: `x` half the
 * length, `n` garages of `bay` metres, `d` deep, and `S` from the table.
 */
const over = {
  /** Glass behind a terrace for guests, under a roof that flies out over both. */
  terrace({ f, out, r, S, x, n, d }) {
    const h = S.high, deck = LOW + 1.55, body = rect(-x, -d, x, 0);
    f.walls(body, LOW, h - 0.6, 'ribbon', { bay: 1.6, floor: 3.8, only: (i) => i === 2 });
    // A slab, glass between posts, people at the rail with their drinks.
    f.box(-x, deck - 0.08, -3, x, deck, 1.5, 'plaster', { colour: WHITE, under: true });
    f.beam([-x, deck + 1.1, 1.42], [x, deck + 1.1, 1.42], 0.06, 0.05, 0.05, 'metal', { colour: 0xd4d6d6, ends: false }); out.veil('pane', [0.44, 0.52, 0.52], [[-x, deck + 0.06, 1.42], [x, deck + 0.06, 1.42], [x, deck + 1.04, 1.42], [-x, deck + 1.04, 1.42]], [[0, 0], [S.long, 0], [S.long, 1], [0, 1]]);
    for (let i = 0; i <= n; i++) { const c = -x + 0.03 + (S.long - 0.06) * i / n; f.box(c - 0.03, deck, 1.38, c + 0.03, deck + 1.1, 1.44, 'metal', { colour: 0xd4d6d6, top: null }); }
    for (let c = -x + 1; c < x - 1; c += 0.65 + r() * r() * 5) out.person({ x: c, y: deck, z: 1.02 - (r() < 0.3 ? 0.8 + r() : r() * 0.15), yaw: (r() - 0.5) * (r() < 0.3 ? 3 : 0.8), standing: true, shade: 0.7 });
    f.dim = 0.35; f.walls(rect(-x + 1.2, -d, x - 1.2, -2.8), deck, h - 0.6, 'lobby', { bay: 3.02, floor: h - deck - 0.6, only: (i) => i === 0 }); f.dim = 0;
    for (let i = 0; i <= n; i += 2) f.post(-x + 0.5 + (S.long - 1) * i / n, 0.9, 0.12, deck, h - 0.6, 'metal', { colour: 0xdfe2e1, sides: 8 });
    // White above and boarded below.
    f.box(-x - 1.4, h - 0.6, -d - 0.6, x + 1.4, h - 0.1, 3.1, 'plaster', { colour: WHITE, top: 'roof' }); f.dim = 0.5; f.lid(rect(-x - 1.4, -d - 0.6, x + 1.4, 3.1), h - 0.6, 'ribs25', { colour: 0xd9d3c4, up: false }); f.dim = 0;
    for (let i = 0; i < 6; i++) { const c = -x + S.long * (i + 0.5) / 6; f.box(c - 2.4, h - 0.1, -d + 2, c + 2.4, h + 1.5, -d + 5.4, 'louvre', { floor: 0.3, top: 'roof' }); }
    return { name: [0, h, 2.6], top: h - 0.6, flags: [h - 0.1, -11] };
  },

  /** A flat roof to stand on: rails, awnings over some of it, and a timing cabin at the end of the straight. */
  deck({ f, out, r, S, x, n, d }) {
    const y = S.high, rail = 0xcfd2d2; f.box(-x, LOW, -d, x, y - 0.12, 0, 'concrete', { colour: WHITE, top: null }); f.box(-x - 0.2, y - 0.12, -d - 0.2, x + 0.2, y, 1.1, 'plaster', { colour: 0xb9b6ac, top: 'concrete', under: true });
    for (const z of [1.02, -d - 0.1]) for (const up of [0.4, 0.75, 1.1]) f.rod([-x - 0.12, y + up, z], [x + 0.12, y + up, z], 0.022, 0.022, 'metal', { colour: rail, sides: 4 });
    for (let i = 0; i <= n * 2; i++) for (const z of [1.02, -d - 0.1]) f.post(-x - 0.1 + (S.long + 0.2) * i / (n * 2), z, 0.024, y, y + 1.1, 'metal', { colour: rail, sides: 4 });
    // Awnings: cloth stretched between masts, high at the back.
    const wide = S.long / 6; for (let i = 0; i < 6; i++) {
      if (i === 2) continue; const a = -x + wide * i + 1.6, b = a + wide - 3.2, z0 = -d + 1.5, z1 = -0.8, cloth = [0xefece2, 0xefece2, 0x8f2320][i % 3], rows = [];
      for (let k = 0; k <= 6; k++) { const t = k / 6, row = []; for (let q = 0; q <= 8; q++) { const e = q / 8 * 2 - 1, sag = (1 - e * e) * 0.42 * Math.sin(Math.PI * t); row.push([a + (b - a) * q / 8, y + 2.75 + (1 - t) * 0.9 - sag, z1 + (z0 - z1) * (1 - t)]); } rows.push(row); }
      f.skin(rows.reverse(), 'plaster', { colour: cloth, both: true }); for (const px of [a, b]) for (const [pz, top] of [[z1, 2.8], [z0, 3.7]]) f.post(px, pz, 0.045, y, y + top + 0.12, 'metal', { colour: 0xe2e3e0, sides: 6, foot: 0.06 });
      f.dim = 0.4; for (let k = 0; k < 9; k++) if (r() < 0.8) out.person({ x: a + r() * (b - a), y, z: z0 + 1 + r() * (z1 - z0 - 2), yaw: (r() - 0.5) * 4, standing: true, shade: 0.55 }); f.dim = 0;
    }
    for (let c = -x + 1; c < x - 1; c += 0.5 + r() * r() * 2.6) out.person({ x: c, y, z: 0.62 - r() * 0.2 - (r() < 0.25 ? 0.9 : 0), yaw: (r() - 0.5) * 0.9, standing: true });
    // The cabin, with a stair up to it.
    const a = -S.side * (x - 7); f.box(a - 5, y, -d + 1, a + 5, y + 3.3, -1.4, 'plaster', { colour: WHITE, top: null, only: (k) => k !== 0 }); f.walls(rect(a - 5, -d + 1, a + 5, -1.4), y, y + 3.3, 'smoke', { bay: 1.65, floor: 3.3, only: (k) => k === 0 }); f.box(a - 5.7, y + 3.3, -d + 0.4, a + 5.7, y + 3.66, -0.3, 'plaster', { colour: S.trim, top: 'roof', under: true });
    for (let k = 0; k < 3; k++) f.post(a - 3 + k * 0.7, -d + 3, 0.03, y + 3.66, y + 6 + k * 0.6, 'metal', { colour: 0xc8cccd, sides: 5, foot: 0.05 });
    return { name: [S.side * wide * 0.5, y - 0.1, 1.06], top: y - 0.1, flags: [y, -d + 0.4] };
  },

  /** Two galleries with solid fronts under a thin slab, as they were built before the war, and a clock in the middle. */
  galleries({ f, out, r, S, x, n, d }) {
    const cream = S.wall, body = rect(-x, -d, x, 0), floors = [LOW + 1.4, LOW + 1.4 + (S.high - 0.3 - LOW - 1.4) / 2], each = floors[1] - floors[0];
    f.walls(body, LOW, S.high - 0.3, 'render', { bay: 3, floor: each, colour: cream, only: (i) => i === 2 });
    floors.forEach((y, i) => {
      const out1 = 1.7 - i * 0.5; f.box(-x, y - 0.22, -2.4, x, y, out1, 'plaster', { colour: cream, under: true }); f.box(-x, y, out1 - 0.16, x, y + 0.92, out1, 'plaster', { colour: cream }); f.box(-x - 0.03, y + 0.92, out1 - 0.22, x + 0.03, y + 1.02, out1 + 0.06, 'plaster', { colour: 0xf3ead2, under: true });
      f.dim = 0.45; f.walls(rect(-x + 0.3, -d, x - 0.3, -2.3), y, y + each - 0.22, 'cottage', { bay: S.long / n / 2, floor: each, colour: cream, only: (k) => k === 0 }); f.dim = 0;
      for (let k = 0; k <= n; k++) { const c = -x + 0.2 + (S.long - 0.4) * k / n; f.box(c - 0.17, y + 1.02, out1 - 0.42, c + 0.17, y + each - 0.22, out1 - 0.08, 'plaster', { colour: cream, top: null }); }
      for (let c = -x + 1.2; c < x - 1; c += 0.6 + r() * r() * (i ? 7 : 4)) out.person({ x: c, y, z: out1 - 0.42 - (r() < 0.25 ? 0.7 : 0), yaw: (r() - 0.5) * 0.9, standing: true, shade: 0.6 });
    });
    f.box(-x - 0.9, S.high - 0.3, -d - 0.6, x + 0.9, S.high, 1.9, 'plaster', { colour: cream, top: 'roof', under: true }); f.box(-x - 0.92, S.high - 0.26, 1.86, x + 0.92, S.high - 0.04, 1.93, 'plaster', { colour: S.trim });
    // The clock, on a block that stands up through the roof.
    f.box(-3.4, S.high, -3, 3.4, S.high + 3.1, 1.2, 'plaster', { colour: cream, top: 'roof' }); f.box(-3.7, S.high + 3.1, -3.3, 3.7, S.high + 3.35, 1.5, 'plaster', { colour: 0xf3ead2, under: true }); out.sign([-1.1, S.high + 0.5, 1.22], [1.1, S.high + 0.5, 1.22], [1.1, S.high + 2.7, 1.22], [-1.1, S.high + 2.7, 1.22], clockSign);
    return { name: null, top: S.high - 0.3, flags: [S.high, -d + 0.6] };
  },
};

/**
 * @param {object} out    person({x, y, z, yaw, …}) and sign(a, b, c, d, spot, o), in this frame
 * @param {object} S      its row in PITS
 * @returns the way up: `flags` [height, z] for a row of poles on the roof, and `d`, how deep the building is
 */
export function buildPits({ f, out, r, S }) {
  const x = S.long / 2, n = Math.round(S.long / BAY), bay = S.long / n, d = 13, wall = S.wall ?? WHITE;
  // Garages: most doors up, a few down, each pair in its team's colours.
  for (let i = 0; i < n; i++) {
    const x0 = -x + i * bay, x1 = x0 + bay, team = TEAMS[(i >> 1) % TEAMS.length], shut = r() < 0.16, front = rect(x0, -0.6, x1, 0);
    f.begin(...out.at, 40 + i * 3); f.dim = 0.25;
    f.walls(front, 0, LOW, shut ? 'shutters' : 'garage', { bay, floor: LOW, colour: shut ? 0xd3d3ce : team[0], only: (k) => k === 0 });
    out.sign([x0 + 0.35, LOW + 0.24, 0.55], [x1 - 0.35, LOW + 0.24, 0.55], [x1 - 0.35, LOW + 1.24, 0.55], [x0 + 0.35, LOW + 1.24, 0.55], garageSign(i));
    f.dim = 0.2; f.box(x0 - 0.17, 0, -0.1, x0 + 0.17, LOW, 0.35, 'plaster', { colour: team[0], top: null, only: (k) => k !== 2 });
    if (!shut) {
      for (let k = 0; k < 2; k++) if (r() < 0.8) clutter(f, r, x0 + 0.9 + r() * (bay - 1.8), 0.7 + r() * 1.3, team[0]);
      for (let k = 0; k < 3; k++) if (r() < 0.62) out.person({ x: x0 + 0.8 + r() * (bay - 1.6), y: 0.03, z: 0.4 + r() * 2.6, yaw: (r() - 0.5) * 2.6, standing: true, shirt: team[1], shade: 0.72 });
    }
  }
  f.begin(...out.at, 33); const body = rect(-x, -d, x, 0);
  f.box(-x, LOW, -1.2, x, LOW + 1.47, 0.5, 'metal', { colour: S.trim, under: true }); f.box(-x, LOW - 0.3, -d - 1.5, x, LOW, -d, 'metal', { colour: S.trim, under: true });
  f.walls(body, 0, LOW, 'shutters', { bay, floor: LOW, colour: wall, only: (i) => i === 2 });
  const built = over[S.over]({ f, out, r, S, x, n, d }); f.dim = 0;
  // Its two ends: a door and small windows, and the advertiser who bought the whole wall.
  f.walls(body, 0, LOW, 'render', { bay: 3.25, floor: LOW, colour: wall, only: (i) => i === 1 || i === 3 }); 
  // A skin over them, for all that is built between them ends in the same plane.
  for (const e of [-1, 1]) f.box(Math.min(e * x, e * (x + SKIN)), LOW, -d, Math.max(e * x, e * (x + SKIN)), built.top, 0, 'plaster', { colour: wall, top: null });
  for (const e of [-1, 1]) { const w = 5.2, h = w * 2 / 5.333, y = LOW + (built.top - LOW - h) / 2 + 0.1, c = -d / 2, px = e * (x + SKIN + 0.02), q = [[px, y, c + e * w], [px, y, c - e * w], [px, y + h, c - e * w], [px, y + h, c + e * w]]; if (built.top - LOW > h + 0.4) out.sign(...q, wordSign(e > 0 ? 1 : 3, 1)); }
  if (built.name) { const [c, y, z] = built.name, letter = 1.15, wide = letter * 8; f.box(c - wide / 2 - 0.4, y - 0.1, z - 0.1, c + wide / 2 + 0.4, y + 1.5, z + 0.12, 'metal', { colour: 0x18335a }); out.sign([c - wide / 2, y + 0.12, z + 0.14], [c + wide / 2, y + 0.12, z + 0.14], [c + wide / 2, y + 0.12 + letter, z + 0.14], [c - wide / 2, y + 0.12 + letter, z + 0.14], standName(7)); }
  // The wall between lane and track, the teams' stands against it, and boards along the side you see from the road.
  f.box(-x - 5, 0, LANE, x + 5, 1.02, LANE + 0.3, 'concrete', { colour: 0xdad7ce });
  let row = Math.floor(r() * 6); for (let c = -x - 4; c + 16 <= x + 5; c += 16) { out.sign([c, 0.14, LANE + 0.315], [c + 16, 0.14, LANE + 0.315], [c + 16, 0.94, LANE + 0.315], [c, 0.94, LANE + 0.315], bannerSign(row, 0, 16)); row = (row + 1) % 6; }
  for (let i = 0; i + 1 < n; i += 2) perch(f, out, r, -x + (i + 1) * bay, LANE, TEAMS[(i >> 1) % TEAMS.length], [0, 1, 2, 3, 4, 5][(i >> 1) % 6]);
  return { d, flags: built.flags };
}

/** A team's lorry: a long box with its name along it, and the tractor in front. z along it, the cab toward +z. */
export function lorry(f, sign, k) {
  const [colour] = TEAMS[k % TEAMS.length], dark = 0x25282a, glass = 0x2a363d, w = 1.26, row = k % 6;
  f.box(-w, 1.0, -7.6, w, 3.98, 5.3, 'metal', { colour, under: true }); f.box(-w + 0.05, 0.42, -3.4, w - 0.05, 1.0, 2.6, 'metal', { colour: dark, top: null }); f.box(-w - 0.025, 0.98, -7.625, w + 0.025, 1.1, 5.325, 'metal', { colour: 0xb7babb });
  for (const e of [-1, 1]) { const px = e * (w + 0.02), long = 9.6; sign([px, 1.5, e * long / 2 - 1.1], [px, 1.5, -e * long / 2 - 1.1], [px, 3.3, -e * long / 2 - 1.1], [px, 3.3, e * long / 2 - 1.1], wordSign(row, 2)); }
  // The tractor: a flat-faced cab, its screen, bumper and lamps.
  f.box(-1.2, 1.0, 5.62, 1.2, 3.0, 7.7, 'metal', { colour, under: true, top: null }); f.walls(rect(-1.2, 5.62, 1.2, 7.7), 3.0, 3.72, 'metal', { colour, to: rect(-1.12, 5.7, 1.12, 7.25) }); f.lid(rect(-1.12, 5.7, 1.12, 7.25), 3.72, 'metal', { colour });
  f.sheet([-1.08, 1.92, 7.712], [1.08, 1.92, 7.712], [1.08, 2.84, 7.712], [-1.08, 2.84, 7.712], 'metal', { colour: glass }); f.box(-1.16, 2.84, 7.7, 1.16, 3.02, 7.98, 'metal', { colour, under: true }); for (const e of [-0.5, 0.42]) f.beam([e, 1.98, 7.73], [e + 0.5, 2.04, 7.73], 0.02, 0.03, 0.03, 'metal', { colour: dark }); for (const e of [-1, 1]) { const px = e * 1.212, q = [[px, 1.9, e > 0 ? 7.45 : 6.35], [px, 1.9, e > 0 ? 6.35 : 7.45], [px, 2.85, e > 0 ? 6.35 : 7.45], [px, 2.85, e > 0 ? 7.45 : 6.35]]; f.sheet(...q, 'metal', { colour: glass }); f.box(px - 0.12, 1.85, 7.62, px + 0.12, 2.75, 7.8, 'metal', { colour: dark }); f.box(e * 0.86 - 0.2, 0.86, 7.7, e * 0.86 + 0.2, 1.06, 7.76, 'plaster', { colour: 0xe9ebea }); }
  f.box(-1.22, 0.36, 5.75, 1.22, 1.0, 7.74, 'metal', { colour: dark }); for (let y = 1.12; y < 1.8; y += 0.17) f.box(-1.0, y, 7.7, 1.0, y + 0.1, 7.745, 'metal', { colour: 0x595e61, top: null }); f.box(-0.5, 0.7, 4.0, 0.5, 1.0, 6, 'metal', { colour: dark });
  for (const z of [6.7, 3.75, -4.3, -5.6, -6.9]) for (const e of [-1, 1]) { f.disc(e * (w - 0.17), 0.51, z, 0.51, 0.3, 'metal', { colour: 0x141415, sides: 14 }); f.disc(e * (w - 0.015), 0.51, z, 0.27, 0.02, 'metal', { colour: 0xa9adae, sides: 10 }); }
}

/**
 * The lane's own paint: asphalt for the cars that pass, pale slabs in front of
 * the doors, a box for each team. x along, y from the doors (0) to the wall.
 */
export function pitLane(long, bays, r) {
  const W = 4096, H = 384, V_SILL = 0.055, V_LINE = 0.455, V_LINE2 = 0.485, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), px = W / long; ctx.fillStyle = '#93928b'; ctx.fillRect(0, 0, W, H * V_LINE); ctx.fillStyle = '#7b7a72'; ctx.fillRect(0, 0, W, H * V_SILL); ctx.fillStyle = '#474643'; ctx.fillRect(0, H * V_LINE2, W, H);
  // Slabs, no two poured on the same day.
  for (let i = 0; i * 3 * px < W; i++) for (let k = 0; k < 3; k++) { const v = r(); ctx.fillStyle = `rgba(${v < 0.5 ? '40,38,34' : '232,228,216'},${Math.abs(v - 0.5) * 0.16})`; ctx.fillRect(i * 3 * px, H * V_LINE * k / 3, 3 * px, H * V_LINE / 3); ctx.fillStyle = 'rgba(44,43,40,0.5)'; ctx.fillRect(i * 3 * px, H * V_LINE * k / 3, 2, H * V_LINE / 3); ctx.fillRect(i * 3 * px, H * V_LINE * k / 3, 3 * px, 2); }
  for (let i = 0; i < 2600; i++) { const v = r(); ctx.fillStyle = `rgba(${v < 0.5 ? '20,20,20' : '190,186,178'},0.1)`; ctx.fillRect(r() * W, H * V_LINE2 + r() * H * (1 - V_LINE2), 2, 2); }
  ctx.fillStyle = '#d8d8d2'; ctx.fillRect(0, H * V_LINE, W, H * (V_LINE2 - V_LINE)); ctx.fillRect(0, H * 0.965, W, H * 0.02);
  for (let i = 0; i < bays; i++) {
    const wide = W / bays, x = i * wide + wide * 0.16, w = wide * 0.68; ctx.strokeStyle = i % 2 ? 'rgba(222,220,212,0.8)' : 'rgba(214,178,52,0.8)'; ctx.lineWidth = 4; ctx.strokeRect(x, H * 0.12, w, H * 0.23);
    for (let k = 0; k < 12; k++) { const e = 5 + r() * 26; ctx.fillStyle = `rgba(26,25,23,${0.05 + r() * 0.13})`; ctx.beginPath(); ctx.ellipse(x + r() * w, H * (0.1 + r() * 0.26), e * 1.6, e * 0.7, r(), 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(24,23,22,0.3)'; for (let k = 0; k < 3; k++) { ctx.lineWidth = 4 + r() * 6; const sx = x + w * (0.3 + r() * 0.4); ctx.beginPath(); ctx.moveTo(sx, H * 0.26); ctx.bezierCurveTo(sx - 60, H * 0.5, sx - 170, H * 0.62, sx - 320 - r() * 200, H * 0.72); ctx.stroke(); }
  }
  ctx.strokeStyle = 'rgba(20,20,19,0.2)'; for (let k = 0; k < 26; k++) { ctx.lineWidth = 6 + r() * 10; const y = H * (0.6 + r() * 0.3), x = r() * W; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 300 + r() * 1400, y + (r() - 0.5) * 10); ctx.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
