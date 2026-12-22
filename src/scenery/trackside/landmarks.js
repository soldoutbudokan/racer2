/**
 * Buildings that belong to one circuit and not to another: the inn on the
 * pass, a station in the desert, the old villa in the park, a clubhouse, the
 * tower that keeps the score at the oval, and what a farm needs.
 *
 * Each is built in its own frame as everything else beside the road
 * (city/fabric.js): x along the road, the front at z 0 and looking at it.
 * `out` puts people and boards there (trackside.js). Each returns its size.
 */
import { outline } from '../city/fabric.js';
import { bannerSign, clockSign, placeName, postSign } from '../signs.js';

const { rect, cut } = outline;
const WOOD = 0x6e4c30, DARK = 0x4a3423, STONE = 0xa7a196, STEEL = 0xb4b8ba;

/** Split logs under the eaves, cut ends out. */
function woodpile(f, r, x0, x1, z0, z1, high) {
  f.dim = 0.35; f.box(x0 + 0.05, 0, z0, x1 - 0.05, high - 0.04, z1, 'plaster', { colour: 0x4a3826 });
  for (let y = 0.1; y < high - 0.05; y += 0.19) for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.21) { const c = [0xb58a58, 0xa67b4b, 0xc49a66, 0x8d6841][Math.floor(r() * 4)], s = 0.075 + r() * 0.02; f.box(x - s, y - s, z1, x + s, y + s, z1 + 0.03 + r() * 0.05, 'plaster', { colour: c }); }
  f.dim = 0;
}
function chimney(f, x, z, y0, y1, w = 0.75) { f.box(x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, 'ashlar', { colour: 0xc4beb2 }); f.box(x - w / 2 - 0.12, y1, z - w / 2 - 0.12, x + w / 2 + 0.12, y1 + 0.14, z + w / 2 + 0.12, 'plaster', { colour: 0x8f8a80, under: true }); f.box(x - 0.2, y1 + 0.14, z - 0.2, x + 0.2, y1 + 0.5, z + 0.2, 'plaster', { colour: 0x7b4b38 }); }
/** A table with a parasol, or without. */
function table(f, out, r, x, z, y, cloth, people = 0.75) {
  f.box(x - 0.8, y + 0.7, z - 0.4, x + 0.8, y + 0.76, z + 0.4, 'planks', { colour: 0x9a7750, under: true }); for (const e of [-0.66, 0.66]) f.box(x + e - 0.05, y, z - 0.3, x + e + 0.05, y + 0.7, z + 0.3, 'plaster', { colour: 0x6d5236, top: null });
  for (const e of [-0.72, 0.72]) f.box(x - 0.8, y + 0.4, z + e - 0.15, x + 0.8, y + 0.46, z + e + 0.15, 'planks', { colour: 0x9a7750, under: true });
  if (cloth) { f.post(x, z, 0.03, y, y + 2.5, 'metal', { colour: 0xcfd2d2, sides: 6 }); const n = 8, ring = (k, h) => Array.from({ length: n + 1 }, (_, i) => { const a = -i / n * Math.PI * 2; return [x + Math.cos(a) * k, h, z + Math.sin(a) * k]; }); f.dim = 0; f.skin([ring(1.35, y + 2.05), ring(1.3, y + 2.2), ring(0.03, y + 2.62)], 'plaster', { colour: cloth }); f.dim = 0.5; f.skin([ring(0.03, y + 2.58), ring(1.3, y + 2.16)], 'plaster', { colour: cloth }); f.dim = 0; }
  for (const e of [-1, 1]) for (const q of [-0.4, 0.4]) if (r() < people) out.person({ x: x + q, y: y + 0.44, z: z + e * 0.72, yaw: e > 0 ? Math.PI : 0, shade: cloth ? 0.6 : 1 });
}

/** The inn: stone below, boards above, a balcony right round and a wide shallow roof with its gable to the road. */
export function lodge({ f, out, r }) {
  const x = 7.6, d = 13, base = 0.7, one = base + 3.0, two = one + 2.8, attic = two + 0.5, cream = 0xe9e0cd;
  f.lid(rect(-x - 4, -d - 2, x + 4, 7), 0.03, 'planks', { colour: 0xa59d8c });                                   // flags round it
  f.box(-x - 0.12, 0, -d - 0.12, x + 0.12, base, 0.12, 'ashlar', { colour: 0xb8b2a6 });
  f.walls(rect(-x, -d, x, 0), base, one, 'cottage', { colour: cream, bay: 2.55, floor: 3, only: (i) => i !== 0 }); f.dim = 0.4; f.walls(rect(-x, -d, x, 0), base, one, 'cottage', { colour: cream, bay: 2.55, floor: 3, only: (i) => i === 0 }); f.dim = 0;
  f.dim = 0.3; f.walls(rect(-x, -d, x, 0), one, two, 'chalet', { colour: WOOD, bay: 2.2, floor: 2.8 }); f.dim = 0.35; f.walls(rect(-x, -d, x, 0), two, attic, 'boards', { colour: WOOD });
  // Shutters beside the upper windows, and what grows in the boxes under them.
  for (let i = 0; i < 6; i++) { const c = -x + 2.533 * (i + 0.5); f.dim = 0.35; for (const e of [-1, 1]) { f.box(c + e * 0.78 - 0.21, one + 0.92, 0, c + e * 0.78 + 0.21, one + 2.28, 0.05, 'boards', { colour: 0x3f5a41 }); if (Math.abs(c) > 1.4) f.box(c + e * 0.76 - 0.24, base + 0.9, 0, c + e * 0.76 + 0.24, base + 2.32, 0.05, 'boards', { colour: 0x3f5a41 }); } }
  // The gable: boards, a pair of windows, and the roof over it, its ridge running back from the road.
  const ridge = attic + (x + 0) * 0.42, over = 1.7, front = 2.3, slope = (ridge - attic) / x, low = attic - over * slope, t = 0.2;
  f.dim = 0.4; for (const [z, s] of [[0, 1], [-d, -1]]) { const a = [-x * s, attic, z], b = [x * s, attic, z]; f.sheet(a, b, [0.001 * s, ridge, z], [-0.001 * s, ridge, z], 'boards', { colour: WOOD }); }
  for (const c of [-1.1, 1.1]) { f.box(c - 0.55, attic + 0.35, 0, c + 0.55, attic + 1.55, 0.04, 'plaster', { colour: 0xe4dcc8 }); f.box(c - 0.46, attic + 0.44, 0.03, c + 0.46, attic + 1.46, 0.05, 'plaster', { colour: 0x20292c }); }
  f.dim = 0;
  for (const e of [1, -1]) {
    const foot = e * (x + over), z0 = -d - 1.0, z1 = front, turn = (q) => (e > 0 ? q : [q[1], q[0], q[3], q[2]]);
    f.sheet(...turn([[foot, low + t, z1], [foot, low + t, z0], [0, ridge + t, z0], [0, ridge + t, z1]]), 'tiles', { colour: 0x6b6661 });
    f.dim = 0.5; f.sheet(...turn([[foot, low, z0], [foot, low, z1], [0, ridge, z1], [0, ridge, z0]]), 'boards', { colour: 0x7a5636 }); f.dim = 0;
    f.sheet(...turn([[foot, low, z1], [foot, low, z0], [foot, low + t, z0], [foot, low + t, z1]]), 'plaster', { colour: DARK });
    for (const [z, s] of [[z1, 1], [z0, -1]]) f.sheet(...(e * s > 0 ? [[0, ridge - 0.1, z], [foot, low - 0.1, z], [foot, low + t + 0.06, z], [0, ridge + t + 0.06, z]] : [[foot, low - 0.1, z], [0, ridge - 0.1, z], [0, ridge + t + 0.06, z], [foot, low + t + 0.06, z]]), 'plaster', { colour: DARK });
    // Purlins carry it out over the balcony.
    for (const k of [0.12, 0.5, 0.88]) { const px = e * x * (1 - k) , py = attic + (ridge - attic) * k - 0.02; f.beam([px, py, 0], [px, py, front - 0.15], 0.2, 0.26, 0.2, 'plaster', { colour: DARK }); }
  }
  f.beam([0, ridge + t + 0.08, front], [0, ridge + t + 0.08, -d - 1], 0.34, 0.1, 0.1, 'plaster', { colour: 0x57524d });
  // The balcony: planks, posts to the ground, a front of carved boards.
  const deck = one, z1 = 1.75, side = x + 1.5; f.dim = 0.2;
  f.box(-side, deck - 0.2, 0, side, deck, z1, 'planks', { colour: 0x8a6844, under: true }); for (const e of [-1, 1]) f.box(Math.min(e * x, e * side), deck - 0.2, -d + 2, Math.max(e * x, e * side), deck, 0, 'planks', { colour: 0x8a6844, under: true });
  f.dim = 0; const rail = (a, b) => { f.beam([a[0], deck + 1.02, a[1]], [b[0], deck + 1.02, b[1]], 0.14, 0.07, 0.07, 'plaster', { colour: DARK }); const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.19); for (let i = 0; i < n; i++) { const k0 = (i + 0.1) / n, k1 = (i + 0.82) / n, p = (k, y) => [a[0] + (b[0] - a[0]) * k, y, a[1] + (b[1] - a[1]) * k]; f.sheet(p(k0, deck + 0.08), p(k1, deck + 0.08), p(k1, deck + 0.96), p(k0, deck + 0.96), 'plaster', { colour: i % 2 ? 0x7a5636 : 0x704e31, both: true }); } };
  rail([-side, z1 - 0.06], [side, z1 - 0.06]); rail([side - 0.06, z1], [side - 0.06, -d + 2]); rail([-side + 0.06, -d + 2], [-side + 0.06, z1]);
  for (const k of [-8.5, -6.4, -4.7, 3.2, 4.95, 7.0]) { f.box(k, deck + 0.98, z1 - 0.02, k + 1.5, deck + 1.16, z1 + 0.22, 'plaster', { colour: 0x5d432b }); for (let i = 0; i < 9; i++) { const c = k + 0.08 + i * 0.16, h = 0.1 + r() * 0.1; f.box(c - 0.07, deck + 1.15, z1 + 0.02 + r() * 0.04, c + 0.07, deck + 1.16 + h, z1 + 0.2, 'plaster', { colour: r() < 0.68 ? [0xb7242c, 0xc8343c, 0xa81f35][i % 3] : 0x3c6330 }); } }
  for (const k of [-side + 0.12, -x / 3, x / 3, side - 0.12]) f.box(k - 0.1, 0, z1 - 0.3, k + 0.1, deck - 0.2, z1 - 0.1, 'plaster', { colour: DARK, top: null }); for (const e of [-1, 1]) for (const z of [-4, -d + 2.2]) f.box(e * (side - 0.12) - 0.1, 0, z - 0.1, e * (side - 0.12) + 0.1, deck - 0.2, z + 0.1, 'plaster', { colour: DARK, top: null });
  // The door, its steps, the name over it.
  f.dim = 0.4; f.box(-0.75, base, 0, 0.75, base + 2.25, 0.07, 'plaster', { colour: 0xcfc6b2 }); f.box(-0.58, base, 0.05, 0.58, base + 2.08, 0.1, 'boards', { colour: 0x5b3d25 }); f.dim = 0; for (let i = 0; i < 4; i++) f.box(-1.3, 0, 0, 1.3, base - i * 0.175, 0.4 + i * 0.33, 'ashlar', { colour: 0xb2aca0 });
  f.box(-2.95, deck + 0.12, z1, 2.95, deck + 0.9, z1 + 0.05, 'plaster', { colour: DARK }); out.sign([-2.85, deck + 0.17, z1 + 0.06], [2.85, deck + 0.17, z1 + 0.06], [2.85, deck + 0.85, z1 + 0.06], [-2.85, deck + 0.85, z1 + 0.06], placeName(0));
  chimney(f, -3.1, -d * 0.45, ridge - 2.2, ridge + 1.1); chimney(f, 3.4, -d * 0.7, ridge - 2.4, ridge + 0.8);
  woodpile(f, r, x + 0.1, x + 1.3, -d + 3, -d + 3.01, 1.6);
  for (const [tx, tz, cloth] of [[-5.6, 4.6, 0xb7352c], [-2.4, 5.1, 0xe6dfce], [2.6, 4.7, 0xb7352c], [5.9, 5.2, 0xe6dfce], [-8.8, 3.6, 0]]) table(f, out, r, tx, tz, 0.03, cloth);
  for (const k of [-6.3, -3.4, 1.8, 5.2]) if (r() < 0.8) out.person({ x: k, y: deck, z: z1 - 0.45, yaw: (r() - 0.5) * 0.8, standing: true, shade: 0.55 });
  return { x0: -x - 4, x1: x + 4, z0: -d - 2, z1: 7, top: ridge + 1.6 };
}

/** A herdsman's hut of squared logs on a stone foot, or a hay barn with its door open. */
export function hut({ f, r }, { barn = false, foot = 1.2 } = {}) {
  const x = barn ? 3.6 : 2.7, d = barn ? 5.2 : 4.6, eaves = barn ? 3.1 : 2.6, ridge = eaves + d / 2 * 0.62, wood = [0x6a4a30, 0x755337, 0x5e4430, 0x7d6248][Math.floor(r() * 4)];
  f.box(-x - 0.12, -foot, -d - 0.12, x + 0.12, 0.55, 0.12, 'ashlar', { colour: 0x9d988c }); f.dim = 0.2; f.walls(rect(-x, -d, x, 0), 0.55, eaves + 0.1, 'boards', { colour: wood }); f.dim = 0;
  // Log ends crossed at the corners.
  for (const ex of [-1, 1]) for (const z of [0, -d]) for (let y = 0.6; y < eaves - 0.3; y += 0.38) { f.box(ex * x - 0.16, y, z - 0.1, ex * x + 0.16, y + 0.17, z + 0.1, 'plaster', { colour: 0x7a5c3e }); f.box(ex * x - 0.1, y + 0.19, z - 0.16, ex * x + 0.1, y + 0.36, z + 0.16, 'plaster', { colour: 0x6b4f35 }); }
  f.gable(-x, -d, x, 0, eaves, ridge, { over: 0.85, verge: 0.8, look: 'tiles', colour: 0x625d56, board: 0x5a4431, wall: 'boards', wallColour: wood });
  f.dim = 0.3; if (barn) { f.box(-1.5, 0.55, 0, 1.5, 2.95, 0.05, 'plaster', { colour: 0x16110c }); f.box(1.55, 0.5, 0.04, 3.05, 2.95, 0.14, 'boards', { colour: 0x7b5b3b }); f.box(-1.4, 0.55, 0.0, 1.4, 1.5, 0.12, 'plaster', { colour: 0xa58b4c }); }
  else { f.box(-0.95, 0.5, 0, -0.05, 2.35, 0.08, 'boards', { colour: 0x4c3522 }); for (const c of [1.15, -1.85]) { f.box(c - 0.42, 1.2, 0, c + 0.42, 2.0, 0.05, 'plaster', { colour: 0xd9cfba }); f.box(c - 0.35, 1.27, 0.04, c + 0.35, 1.93, 0.06, 'plaster', { colour: 0x1d2427 }); for (const e of [-1, 1]) f.box(c + e * 0.62 - 0.19, 1.18, 0, c + e * 0.62 + 0.19, 2.02, 0.05, 'boards', { colour: 0x8c2f27 }); } }
  f.dim = 0; if (!barn) { chimney(f, x * 0.45, -d * 0.62, ridge - 1.1, ridge + 0.75, 0.6); woodpile(f, r, 1.75, x - 0.05, 0.05, 0.42, 1.1); } else woodpile(f, r, -x + 0.05, -1.7, 0.05, 0.42, 1.5);
  return { x0: -x - 1.2, x1: x + 1.2, z0: -d - 1.2, z1: 1.2, top: ridge + 0.9 };
}

/** Mud walls, small deep windows, a tower that catches the wind, and sails for shade. */
export function station({ f, out, r }) {
  const clay = 0xbf8d66, pale = 0xcf9f77, x = 10.4, d = 7.2, h = 4.1, beamWood = 0x6b4c34;
  f.lid(rect(-x - 2, -d - 1.5, x + 2, 9.4), 0.04, 'planks', { colour: 0xc2a27c });
  // Three blocks of different heights lean together.
  const block = (x0, z0, x1, z1, top, colour, windows) => {
    f.walls(rect(x0, z0, x1, z1), 0, top, windows ? 'adobe' : 'plaster', { colour, bay: 2.7, floor: 4, to: rect(x0 + 0.14, z0 + 0.14, x1 - 0.14, z1 - 0.14) });
    const crown = rect(x0 + 0.14, z0 + 0.14, x1 - 0.14, z1 - 0.14); f.parapet(crown, top, 0.55, 0.36, 'plaster', { colour }); f.lid(rect(x0 + 0.4, z0 + 0.4, x1 - 0.4, z1 - 0.4), top + 0.04, 'plaster', { colour: 0xa98362 });
    for (let c = x0 + 0.9; c < x1 - 0.5; c += 1.15) f.beam([c, top - 0.18, z1 - 0.3], [c, top - 0.18, z1 + 0.5 + r() * 0.12], 0.17, 0.17, 0.17, 'plaster', { colour: beamWood });
  };
  block(-x, -d, -1.4, 0, h, clay, true); block(-1.4, -d - 0.4, 4.2, 0.5, h + 1.2, pale, true); block(4.2, -d + 0.6, x, -0.6, h - 0.5, clay, true);
  // The door in the tall middle one, blue as they are.
  f.dim = 0.3; f.box(0.55, 0, 0.5, 2.25, 2.75, 0.56, 'plaster', { colour: 0xe2c9a4 }); f.box(0.75, 0, 0.55, 2.05, 2.5, 0.62, 'boards', { colour: 0x2f6f8c }); f.dim = 0; out.sign([-0.95, 3.35, 0.62], [3.75, 3.35, 0.62], [3.75, 3.94, 0.56], [-0.95, 3.94, 0.56], placeName(1));
  // The wind tower: tall slots near the top on all four sides.
  const tx = -7.6, tz = -d + 1.6, w = 1.5; f.walls(rect(tx - w - 0.12, tz - w - 0.12, tx + w + 0.12, tz + w + 0.12), h, h + 3.0, 'plaster', { colour: pale, to: rect(tx - w, tz - w, tx + w, tz + w) });
  f.walls(rect(tx - w, tz - w, tx + w, tz + w), h + 3.0, h + 5.6, 'gate', { bay: 1, floor: 2.6, colour: 0xe0b48a }); f.box(tx - w - 0.15, h + 5.6, tz - w - 0.15, tx + w + 0.15, h + 5.95, tz + w + 0.15, 'plaster', { colour: pale, under: true }); for (const y of [h + 1.1, h + 2.5]) for (const e of [-0.8, 0, 0.8]) f.beam([tx + e, y, tz + w - 0.4], [tx + e, y, tz + w + 0.55], 0.12, 0.12, 0.12, 'plaster', { colour: beamWood });
  // Sails: each hangs from two high corners and two low ones.
  const sail = (corner, colour) => { const [a, b, c, e] = corner, n = 7, rows = []; for (let j = 0; j < n; j++) { const v = j / (n - 1), row = []; for (let i = 0; i < n; i++) { const u = i / (n - 1), sag = -0.32 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), pull = (t) => 0.12 * Math.sin(t * Math.PI), uu = u + (0.5 - u) * pull(v) * 0.9, vv = v + (0.5 - v) * pull(u) * 0.9, at = (k) => (a[k] * (1 - uu) + b[k] * uu) * (1 - vv) + (e[k] * (1 - uu) + c[k] * uu) * vv; row.push([at(0), at(1) + sag, at(2)]); } rows.push(row); } f.skin(rows, 'plaster', { colour }); f.dim = 0.35; f.skin(rows.map((q) => q.map(([p, y, z]) => [p, y - 0.02, z]).reverse()), 'plaster', { colour }); f.dim = 0; };
  const mast = (px, pz, y) => { f.post(px, pz, 0.07, 0, y + 0.15, 'metal', { colour: 0x8b8175, sides: 8, foot: 0.09 }); };
  const cloth = [0xe8dcc0, 0xd9b98c, 0xe8dcc0];
  [[-9.8, -4.2], [-3.4, 2.0], [3.0, 9.0]].forEach(([a, b], i) => { const hi = 4.7 + i % 2 * 0.4, lo = 3.0; sail([[a, lo, 7.4], [b, hi, 7.9], [b, h - 0.1 + (i % 2) * 0.2, 0.7], [a, h + 0.4, 0.7]], cloth[i]); mast(a, 7.4, lo); mast(b, 7.9, hi); });
  for (const [px, pz] of [[-8, 4.4], [-5.4, 5.4], [-1.9, 4.6], [0.6, 5.6], [5, 4.4], [7.6, 5.3]]) table(f, out, r, px, pz, 0.04, 0, 0.6);
  for (let i = 0; i < 5; i++) { const px = -9 + r() * 18, pz = 0.9 + r() * 0.6; f.post(px, pz, 0.26, 0, 0.62 + r() * 0.2, 'plaster', { colour: [0xa9603a, 0x8c5134, 0xb87448][i % 3], sides: 10, foot: 0.17 }); }
  // A tank and a mast on the roof.
  f.post(8.2, -d + 2.4, 0.75, h - 0.4, h + 1.0, 'metal', { colour: 0xc9c5ba, sides: 14, cap: true }); f.post(6.2, -d + 1.4, 0.05, h - 0.4, h + 5, 'metal', { colour: 0x9a968c, sides: 5 });
  return { x0: -x - 2, x1: x + 2, z0: -d - 1.5, z1: 9.4, top: h + 6 };
}

/** The old members' pavilion: an arcade, shuttered rooms over it, tiles, and a lantern with a clock. */
export function villa({ f, out, r }) {
  const x = 11.2, d = 9.5, one = 4.0, two = 7.4, cream = 0xe6d5ae, white = 0xf0e8d6, tile = 0xa8583a;
  f.lid(rect(-x - 3, -d - 2, x + 3, 5.5), 0.03, 'planks', { colour: 0xc2b79e }); for (let i = 0; i < 3; i++) f.box(-x - 0.5 + i * 0.35, i * 0.15, -0.2, x + 0.5 - i * 0.35, (i + 1) * 0.15, 1.6 - i * 0.35, 'ashlar', { colour: 0xcfc6b2 });
  f.box(-x - 0.1, 0, -d - 0.1, x + 0.1, 0.45, 0.1, 'ashlar', { colour: 0xcfc6b2 });
  const w = rect(-x, -d, x, 0); f.walls(w, 0.45, one, 'arcade', { colour: cream, bay: 2.8, floor: one - 0.45, only: (i) => i === 0 }); f.walls(w, 0.45, one, 'cottage', { colour: cream, bay: 2.9, floor: one - 0.45, only: (i) => i !== 0 });
  f.box(-x - 0.14, one, -d - 0.14, x + 0.14, one + 0.2, 0.14, 'plaster', { colour: white }); f.walls(w, one + 0.2, two, 'shutter', { colour: cream, bay: 2.8, floor: two - one - 0.2 }); f.box(-x - 0.3, two, -d - 0.3, x + 0.3, two + 0.28, 0.3, 'plaster', { colour: white, under: true });
  // Hipped, with the lantern standing on the middle of it.
  const roof = (x0, z0, x1, z1, y, high, run) => { const a = [x0, y, z1], b = [x1, y, z1], c = [x1, y, z0], e = [x0, y, z0], p = [x0 + run, y + high, (z0 + z1) / 2], q = [x1 - run, y + high, (z0 + z1) / 2]; f.sheet(a, b, q, p, 'tiles', { colour: tile }); f.sheet(c, e, p, q, 'tiles', { colour: tile }); const close = (u, v, m) => f.sheet(u, v, [m[0], m[1], m[2] - 0.001], [m[0], m[1], m[2] + 0.001], 'tiles', { colour: tile }); close(b, c, q); close(e, a, p); for (const [u, v] of [[a, p], [b, q], [c, q], [e, p], [p, q]]) f.beam([u[0], u[1] + 0.07, u[2]], [v[0], v[1] + 0.07, v[2]], 0.24, 0.1, 0.1, 'plaster', { colour: 0x94492f }); };
  roof(-x - 0.9, -d - 0.9, x + 0.9, 0.9, two + 0.28, 2.5, 5.6); f.dim = 0.5; f.lid(rect(-x - 0.9, -d - 0.9, x + 0.9, 0.9), two + 0.27, 'plaster', { colour: 0xb9a988, up: false }); f.dim = 0;
  const lz = -d / 2, lw = 1.9, ly = two + 1.6; f.box(-lw, ly, lz - lw, lw, ly + 3.1, lz + lw, 'plaster', { colour: cream }); for (const e of [-1, 1]) f.box(e * lw - 0.16, ly, lz + lw - 0.16, e * lw + 0.16, ly + 3.1, lz + lw + 0.08, 'plaster', { colour: white }); f.box(-lw - 0.25, ly + 3.1, lz - lw - 0.25, lw + 0.25, ly + 3.32, lz + lw + 0.25, 'plaster', { colour: white, under: true });
  out.sign([-0.95, ly + 0.95, lz + lw + 0.02], [0.95, ly + 0.95, lz + lw + 0.02], [0.95, ly + 2.85, lz + lw + 0.02], [-0.95, ly + 2.85, lz + lw + 0.02], clockSign); roof(-lw - 0.55, lz - lw - 0.55, lw + 0.55, lz + lw + 0.55, ly + 3.32, 1.35, lw + 0.54); f.dim = 0.5; f.lid(rect(-lw - 0.55, lz - lw - 0.55, lw + 0.55, lz + lw + 0.55), ly + 3.31, 'plaster', { colour: 0xb9a988, up: false }); f.dim = 0; f.post(0, lz, 0.035, ly + 4.6, ly + 6.6, 'metal', { colour: 0x6f6a5e, sides: 5 });
  // Awnings, and the terrace set for lunch.
  for (let i = 0; i < 8; i++) { const a = -x + i * 2.8 + 0.35, b = a + 2.1; f.sheet([a, one - 0.95, 1.55], [b, one - 0.95, 1.55], [b, one - 0.2, 0.06], [a, one - 0.2, 0.06], 'plaster', { colour: i % 2 ? 0x2f5b45 : 0xe9e2d0, both: true }); f.sheet([a, one - 1.17, 1.56], [b, one - 1.17, 1.56], [b, one - 0.95, 1.55], [a, one - 0.95, 1.55], 'plaster', { colour: i % 2 ? 0x2f5b45 : 0xe9e2d0, both: true }); }
  for (const [px, pz] of [[-9.4, 3.6], [-6.2, 4.2], [-3.0, 3.5], [3.0, 3.6], [6.1, 4.3], [9.3, 3.5]]) table(f, out, r, px, pz, 0.04, r() < 0.6 ? 0xeae4d4 : 0x2f5b45);
  for (const e of [-1, 1]) for (const px of [1.9, x + 1.2]) { f.post(e * px, 1.9, 0.36, 0, 0.62, 'plaster', { colour: 0xa2603f, sides: 10, foot: 0.24, cap: true }); const n = 7, ring = (k, y) => Array.from({ length: n + 1 }, (_, i) => { const a = -i / n * Math.PI * 2; return [e * px + Math.cos(a) * k, y, 1.9 + Math.sin(a) * k]; }); f.skin([ring(0.1, 0.62), ring(0.42, 0.8), ring(0.5, 1.15), ring(0.34, 1.75), ring(0.02, 2.3)], 'plaster', { colour: 0x2f4a24 }); }
  chimney(f, -x + 2.2, -d * 0.7, two + 0.6, two + 3.4, 0.8); chimney(f, x - 2.4, -d * 0.35, two + 0.6, two + 3.2, 0.8);
  return { x0: -x - 3, x1: x + 3, z0: -d - 2, z1: 5.5, top: ly + 6.6 };
}

/** Glass, white decks and timber slats: where the members watch from. */
export function clubhouse({ f, out, r }) {
  const x = 13, d = 11, one = 3.9, two = 7.6, white = 0xeceae3, slat = 0x9b7650;
  f.lid(rect(-x - 3, -d - 3, x + 3, 6.5), 0.03, 'planks', { colour: 0xbdb9ae }); f.box(-x + 1, 0, -d, x - 6.5, one, -2.6, 'lobby', { colour: white, bay: 2.2, floor: one, top: null }); f.walls(rect(x - 6.5, -d - 0.5, x, -1.2), 0, two + 0.9, 'plaster', { colour: 0x6d5239 });
  for (let c = x - 6.42; c < x - 0.1; c += 0.3) f.box(c, 0, -1.2, c + 0.16, two + 0.9, -1.04, 'plaster', { colour: slat, top: null });
  f.lid(rect(x - 6.5, -d - 0.5, x, -1.2), two + 0.9);
  // The upper floor sails out over the terrace, and the roof over that.
  f.box(-x - 1.5, one, -d - 0.6, x - 6.5, one + 0.42, 1.8, 'plaster', { colour: white, under: true }); f.walls(rect(-x, -d, x - 6.5, -1.4), one + 0.42, two, 'smoke', { bay: 1.85, floor: two - one - 0.42 }); f.box(-x - 2.4, two, -d - 1.2, x - 5.4, two + 0.4, 2.5, 'plaster', { colour: white, top: 'roof' }); f.dim = 0.5; f.lid(rect(-x - 2.4, -d - 1.2, x - 5.4, 2.5), two, 'boards', { colour: 0xb08a5e, up: false }); f.dim = 0;
  const deck = one + 0.42, z = 1.72; out.veil('panels', [0.3, 0.38, 0.4], [[-x - 1.45, deck, z], [x - 6.55, deck, z], [x - 6.55, deck + 1.0, z], [-x - 1.45, deck + 1.0, z]], [[0, 0], [20, 0], [20, 1], [0, 1]]); f.beam([-x - 1.45, deck + 1.06, z], [x - 6.55, deck + 1.06, z], 0.06, 0.05, 0.05, 'metal', { colour: 0xd4d6d6, ends: false });
  for (let c = -x - 0.6; c < x - 7; c += 0.7 + r() * r() * 3.4) out.person({ x: c, y: deck, z: 1.2 - (r() < 0.3 ? r() : 0), yaw: (r() - 0.5) * 1.2, standing: true, shade: 0.65 });
  for (const c of [-x - 0.6, -x + 5.4, x - 7.2]) f.post(c, 1.1, 0.11, 0, two, 'metal', { colour: 0xe4e6e4, sides: 10 });
  out.sign([x - 6.1, two - 0.55, -0.98], [x - 0.4, two - 0.55, -0.98], [x - 0.4, two + 0.16, -0.98], [x - 6.1, two + 0.16, -0.98], placeName(2));
  for (const [px, pz, c] of [[-11, 4.2, 0x18335a], [-7.6, 4.8, 0xe6dfce], [-4, 4.1, 0x18335a], [-0.4, 4.9, 0xe6dfce], [3.4, 4.2, 0x18335a]]) table(f, out, r, px, pz, 0.03, c);
  for (let i = 0; i < 3; i++) f.box(-x + 3 + i * 5, two + 0.4, -d + 2, -x + 5.6 + i * 5, two + 1.5, -d + 4.6, 'louvre', { floor: 0.3, top: 'roof' });
  return { x0: -x - 3, x1: x + 3, z0: -d - 3, z1: 6.5, top: two + 1.6 };
}

/** At the oval: a pylon of numbers, tall enough to be read from the far turn. */
export function pylon({ f, out }) {
  const w = 1.25, h = 25, step = 1.72; f.box(-2.2, 0, -2.2, 2.2, 0.35, 2.2, 'concrete', { colour: 0xc9c5ba }); f.box(-w, 0.35, -w, w, h, w, 'metal', { colour: 0x15181d });
  for (const [a, b] of [[-w, -w], [w, -w], [w, w], [-w, w]]) f.box(a - 0.1, 0.35, b - 0.1, a + 0.1, h + 0.1, b + 0.1, 'metal', { colour: 0x9b1f1c });
  const faces = [(u, y) => [u, y, w + 0.02], (u, y) => [-u, y, -w - 0.02], (u, y) => [w + 0.02, y, -u], (u, y) => [-w - 0.02, y, u]], order = [4, 11, 0, 7, 2, 14, 9, 5, 12, 3, 8];
  order.forEach((n, i) => { const y = h - 5.0 - i * step; for (const at of faces) { out.sign(at(-0.72, y), at(0.72, y), at(0.72, y + 1.44), at(-0.72, y + 1.44), postSign(n)); } });
  for (const at of faces) out.sign(at(-w + 0.08, h - 2.75), at(w - 0.08, h - 2.75), at(w - 0.08, h - 2.25), at(-w + 0.08, h - 2.25), bannerSign(0, 0, 4));
  f.box(-w - 0.25, h, -w - 0.25, w + 0.25, h + 0.35, w + 0.25, 'metal', { colour: 0x9b1f1c, under: true }); f.post(0, 0, 0.05, h + 0.35, h + 5, 'metal', { colour: 0xd9dbda, sides: 5 });
  return { x0: -2.4, x1: 2.4, z0: -2.4, z1: 2.4, top: h + 5 };
}

/** Where the race is called from: a glass box on steel legs over the crowd's heads. */
export function lookout({ f, r }) {
  const h = 13.4, x = 5.2, z0 = -4.6, white = 0xe9e6de, mid = z0 / 2;
  for (const e of [-1, 1]) {
    for (const z of [0.1, z0 - 0.1]) { const out_ = z > mid ? 0.9 : -0.9, foot = [e * (x + 0.8), 0.2, z + out_], head = [e * (x - 1.3), h, z]; f.rod(foot, head, 0.24, 0.19, 'metal', { colour: STEEL, sides: 10 }); f.box(foot[0] - 0.6, 0, foot[2] - 0.6, foot[0] + 0.6, 0.35, foot[2] + 0.6, 'concrete', { colour: 0xc9c5ba }); }
    // Braced fore and aft in two bays.
    const at = (z, k) => { const o = z > mid ? 0.9 : -0.9; return [e * (x + 0.8 - 2.1 * k), 0.2 + (h - 0.2) * k, z + o * (1 - k)]; }; for (const [k0, k1] of [[0.08, 0.5], [0.5, 0.94]]) { f.rod(at(0.1, k0), at(z0 - 0.1, k1), 0.07, 0.07, 'metal', { colour: STEEL }); f.rod(at(z0 - 0.1, k0), at(0.1, k1), 0.07, 0.07, 'metal', { colour: STEEL }); f.rod(at(0.1, k1), at(z0 - 0.1, k1), 0.09, 0.09, 'metal', { colour: STEEL }); }
  }
  f.box(-1.4, 0, -3.5, 1.4, h, -1.1, 'ribs25', { colour: 0xc9ccca });                                // the lift
  f.box(-x, h, z0, x, h + 0.5, 0.4, 'metal', { colour: 0x9b1f1c, under: true }); f.box(-x - 1.1, h + 0.38, z0 - 0.3, x + 1.1, h + 0.5, 1.6, 'planks', { colour: 0x9ea2a3, under: true });
  f.walls(rect(-x + 0.3, z0 + 0.2, x - 0.3, 0), h + 0.5, h + 3.3, 'smoke', { bay: 1.4, floor: 2.8, to: rect(-x, z0, x, 0.55) }); f.box(-x - 1.2, h + 3.3, z0 - 0.8, x + 1.2, h + 3.75, 2.0, 'plaster', { colour: white, top: 'roof', under: true });
  for (let c = -x - 1; c <= x + 1.01; c += 1.55) f.box(c - 0.03, h + 0.5, 1.5, c + 0.03, h + 1.55, 1.56, 'metal', { colour: 0xd4d6d6, top: null }); for (const y of [0.98, 1.52]) f.box(-x - 1.05, h + y, 1.5, x + 1.05, h + y + 0.05, 1.56, 'metal', { colour: 0xd4d6d6 });
  for (let i = 0; i < 4; i++) f.post(-x + 1.2 + i * 2.6 + r(), z0 + 1, 0.025, h + 3.75, h + 6 + r() * 2, 'metal', { colour: 0xb9bcbc, sides: 4 });
  return { x0: -x - 1.3, x1: x + 1.3, z0: z0 - 1.4, z1: 2, top: h + 8 };
}

/** A barn of boards under ribbed iron, a lean-to, and two silos. */
export function farm({ f, r }, { house = false, foot = 1.4 } = {}) {
  const x = 8.5, d = 10, eaves = 4.6, ridge = 8.1, red = [0x8a3a2a, 0x7a4a34, 0x6f6a5c][Math.floor(r() * 3)], iron = [0x8e9293, 0x7c5a48, 0x6d7375][Math.floor(r() * 3)];
  f.box(-x - 0.1, -foot, -d - 0.1, x + 0.1, 0.5, 0.1, 'concrete', { colour: 0xb3ada0 }); f.dim = 0.1; f.walls(rect(-x, -d, x, 0), 0.5, eaves + 0.1, 'boards', { colour: red }); f.dim = 0;
  f.gable(-x, -d, x, 0, eaves, ridge, { over: 0.5, verge: 0.45, look: 'ribs25', colour: iron, board: 0x8d8674, wall: 'boards', wallColour: red });
  f.dim = 0.2; f.box(-2.2, 0.3, 0, 2.2, 4.0, 0.05, 'plaster', { colour: 0x14110d }); f.box(-4.7, 0.3, 0.05, -2.15, 4.05, 0.15, 'boards', { colour: red }); f.box(2.3, 0.3, 0.05, 4.8, 4.05, 0.15, 'boards', { colour: red }); for (const c of [-3.42, 3.55]) { f.box(c - 1.27, 0.3, 0.15, c + 1.27, 0.45, 0.18, 'plaster', { colour: 0xe2ddcf }); f.box(c - 1.27, 3.9, 0.15, c + 1.27, 4.05, 0.18, 'plaster', { colour: 0xe2ddcf }); f.beam([c - 1.2, 0.5, 0.17], [c + 1.2, 4.0, 0.17], 0.04, 0.16, 0.16, 'plaster', { colour: 0xe2ddcf }); } f.dim = 0;
  // The lean-to with the machines in it.
  const lx = x + 5; f.dim = 0.55; f.walls(rect(x, -d + 0.6, lx, -0.6), 0, 2.7, 'boards', { colour: 0x5a4a3a, only: (i) => i === 2 || i === 1 }); f.box(x + 0.6, 0, -6.5, x + 3.2, 1.9, -2.6, 'plaster', { colour: 0x2f6b3a }); f.dim = 0; f.sheet([x - 0.05, 4.1, -0.1], [lx + 0.5, 2.75, -0.1], [lx + 0.5, 2.75, -d + 0.1], [x - 0.05, 4.1, -d + 0.1], 'ribs25', { colour: iron, both: true }); for (const z of [-0.7, -d / 2, -d + 0.7]) f.box(lx - 0.1, 0, z - 0.1, lx + 0.1, 2.8, z + 0.1, 'plaster', { colour: 0x5d4a37, top: null });
  for (let i = 0; i < 2; i++) { const cx = -x - 3.2 - i * 4.1, cz = -4 - i * 1.6, h = 9.5 - i * 1.8; f.post(cx, cz, 1.75, 0, h, 'ribs25', { colour: 0xc3c6c5, sides: 18 }); f.post(cx, cz, 0.12, h, h + 1.25, 'metal', { colour: 0xb4b8b8, sides: 18, foot: 1.85 }); f.beam([cx + 1.8, 0, cz + 0.4], [cx + 1.8, 0.01, cz + 0.41], 0.4, -h, -h, 'metal', { colour: 0x8f9494 }); }
  if (house) {
    const hx = 0, hz = -d - 16; const wall = 0xd8cfbb; f.box(hx - 6, -foot, hz - 7.5, hx + 6, 0.4, hz, 'ashlar', { colour: 0xb7ae9c }); f.walls(rect(hx - 6, hz - 7.5, hx + 6, hz), 0.4, 5.9, 'render', { colour: wall, bay: 2.9, floor: 2.75 }); f.gable(hx - 6, hz - 7.5, hx + 6, hz, 5.9, 9.2, { over: 0.45, verge: 0.3, colour: 0x8f5238, board: 0xcfc6b2, wall: 'plaster', wallColour: wall }); chimney(f, hx - 4.6, hz - 3.75, 8.2, 10.4); chimney(f, hx + 4.4, hz - 3.75, 8.2, 10.2);
  }
  return { x0: -x - 9.5, x1: lx + 1, z0: house ? -d - 25 : -d - 1, z1: 2, top: 11 };
}

/** A motorhome with its awning out, or a tent beside a car: people who came for the whole weekend. */
export function camper({ f, out, r }, { tent = false } = {}) {
  const CLOTH = [0x2f5f7c, 0x9a4b2c, 0x54703f, 0xb99a3c, 0x7a7d80], cloth = CLOTH[Math.floor(r() * CLOTH.length)];
  if (tent) {
    // A tunnel of cloth over hoops, the door toward the track.
    const w = 1.5 + r() * 0.4, l = 3.6 + r(), n = 9, ring = (z, k) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [Math.cos(a) * w * k, Math.sin(a) * 1.75 * k, z]; });
    f.skin([ring(0, 0.94), ring(-0.4, 1), ring(-l * 0.6, 1), ring(-l, 0.86), ring(-l - 0.7, 0.35)], 'plaster', { colour: cloth });
    const door = ring(-0.02, 0.94); for (let i = 0; i < n; i++) f.sheet([0, 0, -0.02], door[i + 1], door[i], door[i], 'plaster', { colour: 0x23262a });
    chairs(f, out, r, 0, 1.9, 2); return { x0: -w - 0.6, x1: w + 0.6, z0: -l - 0.8, z1: 2.6, top: 2 };
  }
  const white = [0xe9e7df, 0xdedcd3, 0xe3dccb][Math.floor(r() * 3)], band = [0x7d3a2c, 0x2f4c66, 0x5d6a5c, 0xa98a4f, 0x5a5d62][Math.floor(r() * 5)], l = 6.2 + r() * 2.2, w = 2.3, h = 2.95, x0 = -l / 2, x1 = l / 2, z = -0.6, back = z - w, tyre = 0x1b1b1c;
  // It stands along the fence: the living part, the bunk over the cab, the cab itself.
  const cab = x1 - 1.5; f.box(x0, 0.62, back, cab, h, z, 'metal', { colour: white, under: true }); f.box(cab, 1.95, back + 0.06, x1 - 0.35, h - 0.12, z - 0.06, 'metal', { colour: white, under: true });
  f.sheet([cab, 0.5, z - 0.12], [x1, 0.5, z - 0.12], [x1 - 0.1, 1.12, z - 0.12], [cab, 1.95, z - 0.12], 'metal', { colour: white }); f.sheet([x1, 0.5, back + 0.12], [cab, 0.5, back + 0.12], [cab, 1.95, back + 0.12], [x1 - 0.1, 1.12, back + 0.12], 'metal', { colour: white }); f.sheet([x1, 0.5, z - 0.12], [x1, 0.5, back + 0.12], [x1 - 0.1, 1.12, back + 0.12], [x1 - 0.1, 1.12, z - 0.12], 'metal', { colour: white });
  f.dim = 0.3; f.sheet([x1 - 0.1, 1.12, z - 0.12], [x1 - 0.1, 1.12, back + 0.12], [cab + 0.35, 1.95, back + 0.12], [cab + 0.35, 1.95, z - 0.12], 'metal', { colour: 0x1c2327 }); f.sheet([cab + 0.12, 1.14, z - 0.11], [x1 - 0.42, 1.14, z - 0.11], [cab + 0.42, 1.82, z - 0.11], [cab + 0.12, 1.86, z - 0.11], 'metal', { colour: 0x1c2327 }); f.dim = 0;
  for (const s of [1, -1]) { const at = s > 0 ? z + 0.012 : back - 0.012, put = (a, b, y0, y1, colour) => f.sheet(...(s > 0 ? [[a, y0, at], [b, y0, at], [b, y1, at], [a, y1, at]] : [[b, y0, at], [a, y0, at], [a, y1, at], [b, y1, at]]), 'metal', { colour }); put(x0, cab, 1.18, 1.3, band); put(x0, cab, 1.36, 1.4, band); put(x0 + 0.5, x0 + 1.5, 1.62, 2.24, 0x1c2327); put(x0 + 2.0, x0 + 2.8, 1.62, 2.24, 0x1c2327); if (s > 0) put(x0 + 3.2, x0 + 3.86, 0.72, 2.55, 0xcfcdc4); }
  for (const c of [x0 + 1.5, x1 - 0.85]) for (const s of [z - 0.1, back + 0.1]) f.rod([c, 0.34, s - 0.1], [c, 0.34, s + 0.1], 0.34, 0.34, 'plaster', { colour: tyre, sides: 10 }); f.box(x0 + 0.1, 0.3, back + 0.2, x1 - 0.3, 0.64, z - 0.2, 'plaster', { colour: 0x24262a });
  f.box(x0 + 1.4, h, back + 0.6, x0 + 2.2, h + 0.16, back + 1.4, 'metal', { colour: 0xb9bcbc }); if (r() < 0.5) f.box(x0 + 3, h, back + 0.5, x0 + 3.9, h + 0.24, back + 1.2, 'metal', { colour: 0xcfd1d0 });
  // The awning.
  if (r() < 0.8) { const a0 = x0 + 0.5, a1 = a0 + 3.4, reach = 2.4, y0 = 2.62, y1 = 2.2; f.sheet([a0, y1, z + reach], [a1, y1, z + reach], [a1, y0, z], [a0, y0, z], 'plaster', { colour: cloth, both: true }); f.sheet([a0, y1 - 0.22, z + reach], [a1, y1 - 0.22, z + reach], [a1, y1, z + reach], [a0, y1, z + reach], 'plaster', { colour: cloth, both: true }); for (const c of [a0 + 0.05, a1 - 0.05]) f.rod([c, 0, z + reach - 0.05], [c, y1, z + reach - 0.05], 0.022, 0.022, 'metal', { colour: 0xc9cccc, sides: 5 }); chairs(f, out, r, a0 + 1.7, z + 1.5, 3, 0.6); }
  else chairs(f, out, r, 0, 1, 2);
  return { x0: x0 - 0.4, x1: x1 + 0.4, z0: back - 0.6, z1: 2.4, top: h + 0.4 };
}

/** A folding chair, its sitter facing the front. */
export function chair(f, r, c, d) {
  const hue = [0x2c5a4a, 0x7b2a26, 0x27405e, 0x3a3c3f][Math.floor(r() * 4)]; f.box(c - 0.27, 0.4, d - 0.25, c + 0.27, 0.44, d + 0.25, 'plaster', { colour: hue, under: true }); f.sheet([c - 0.27, 0.44, d - 0.25], [c + 0.27, 0.44, d - 0.25], [c + 0.27, 0.92, d - 0.38], [c - 0.27, 0.92, d - 0.38], 'plaster', { colour: hue, both: true }); for (const e of [-0.25, 0.25]) { f.rod([c + e, 0, d + 0.24], [c + e, 0.62, d - 0.2], 0.014, 0.014, 'metal', { colour: 0xb9bcbc, sides: 4 }); f.rod([c + e, 0, d - 0.26], [c + e, 0.62, d + 0.22], 0.014, 0.014, 'metal', { colour: 0xb9bcbc, sides: 4 }); }
}

/** Chairs in a loose row, most of them taken, and a cool box. */
function chairs(f, out, r, x, z, n, shade = 1) {
  for (let i = 0; i < n; i++) { const c = x + (i - (n - 1) / 2) * 0.86 + (r() - 0.5) * 0.12, d = z + (r() - 0.5) * 0.3; chair(f, r, c, d); if (r() < 0.72) out.person({ x: c, y: 0.42, z: d - 0.02, yaw: (r() - 0.5) * 0.5, shade }); }
  f.box(x + n * 0.43 + 0.1, 0, z - 0.2, x + n * 0.43 + 0.55, 0.36, z + 0.14, 'plaster', { colour: 0x3f6f8c }); f.box(x + n * 0.43 + 0.09, 0.36, z - 0.21, x + n * 0.43 + 0.56, 0.42, z + 0.15, 'plaster', { colour: 0xe6e4dd });
}
