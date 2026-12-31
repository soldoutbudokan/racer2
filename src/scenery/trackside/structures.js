/**
 * What a race puts up for itself beside and over the road: marshals' posts,
 * towers for the television cameras, a footbridge, the gantry at the line and
 * race control. Each is built in a site's frame (site.js): x along the road, z
 * toward it, y up.
 */
import { outline } from '../city/fabric.js';
import { bannerSign, eventSign, postSign } from '../signs.js';

const { rect, oval } = outline;
const STEEL = 0xb4b8ba, TUBE = 0x8f9599;

/** A marshals' post: a deck behind the barrier with a cabin, a lamp panel, its number, and two people in orange. */
export function marshalPost(f, here, r, i) {
  here.open(50 + i); const deck = 0.85, white = 0xe8e6df;
  f.box(-2.3, 0, -2.6, 2.3, deck, -0.2, 'planks', { colour: 0xa8aaa8 }); f.box(-0.1, deck, -2.5, 2.2, deck + 2.15, -0.9, 'plaster', { colour: white, top: null, only: (k) => k !== 0 }); f.walls(rect(-0.1, -2.5, 2.2, -0.9), deck, deck + 2.15, 'decks', { bay: 2.3, floor: 2.15, colour: white, only: (k) => k === 0 });
  f.box(-0.35, deck + 2.15, -2.7, 2.45, deck + 2.27, -0.5, 'metal', { colour: 0xd9571a, under: true });
  for (const x of [-2.25, -0.2]) f.box(x - 0.03, deck, -0.28, x + 0.03, deck + 1.08, -0.22, 'metal', { colour: 0xd4a72c, top: null }); f.box(-2.28, deck + 1.02, -0.28, -0.17, deck + 1.08, -0.22, 'metal', { colour: 0xd4a72c }); f.box(-2.28, deck + 0.52, -0.27, -0.17, deck + 0.56, -0.23, 'metal', { colour: 0xd4a72c });
  // The lamp panel, dark until it is needed.
  f.box(2.62, 0, -0.62, 2.72, 1.7, -0.52, 'metal', { colour: 0x5a5f63, top: null }); f.box(2.17, 1.7, -0.66, 3.17, 2.7, -0.5, 'metal', { colour: 0x151719, under: true }); f.box(2.13, 2.66, -0.5, 3.21, 2.74, -0.28, 'metal', { colour: 0x151719, under: true });
  here.sign([0.72, deck + 2.32, -0.52], [1.38, deck + 2.32, -0.52], [1.38, deck + 2.98, -0.52], [0.72, deck + 2.98, -0.52], postSign(i), { both: true });
  for (const [x, z] of [[-2.0, -1.7], [-1.72, -1.72]]) { f.post(x, z, 0.085, deck, deck + 0.55, 'metal', { colour: 0xa3211c, sides: 8, cap: true }); }
  here.person({ x: -1.5 + r() * 0.4, y: deck, z: -0.7, yaw: (r() - 0.5) * 0.9, standing: true, marshal: true }); here.person({ x: -0.6, y: deck, z: -1.1 - r() * 0.5, yaw: (r() - 0.5) * 1.8, standing: true, marshal: true });
}

/** A scaffold with a camera on it, a parasol against the sun, and the man who works it. */
export function cameraTower(f, here, r, cloth = 0xe9e6dd) {
  const w = 1.15, d = 1.05, top = 3.7 + Math.floor(r() * 2) * 0.9, zc = -1.3, tube = (a, b) => f.rod(a, b, 0.026, 0.026, 'metal', { colour: TUBE, sides: 5 });
  for (const e of [-1, 1]) for (const q of [-1, 1]) { f.rod([e * w, 0.06, zc + q * d], [e * w, top + 1.1, zc + q * d], 0.028, 0.028, 'metal', { colour: TUBE, sides: 5 }); f.box(e * w - 0.14, 0, zc + q * d - 0.14, e * w + 0.14, 0.05, zc + q * d + 0.14, 'planks', { colour: 0x8a7152 }); }
  for (let y = 0.5, k = 0; y < top; y += 1.6, k++) {
    const up = Math.min(top, y + 1.6), e = k & 1 ? 1 : -1;
    for (const q of [-1, 1]) { tube([-w, y, zc + q * d], [w, y, zc + q * d]); tube([q * w, y, zc - d], [q * w, y, zc + d]); }
    tube([-w * e, y, zc + d], [w * e, up, zc + d]); tube([w * e, y, zc - d], [-w * e, up, zc - d]); tube([-w, y, zc - d * e], [-w, up, zc + d * e]); tube([w, y, zc + d * e], [w, up, zc - d * e]);
  }
  f.box(-w - 0.1, top - 0.06, zc - d - 0.1, w + 0.1, top, zc + d + 0.1, 'planks', { colour: 0xa8a294, under: true });
  for (const y of [0.55, 1.08]) for (const q of [-1, 1]) { tube([-w, top + y, zc + q * d], [w, top + y, zc + q * d]); tube([q * w, top + y, zc - d], [q * w, top + y, zc + d]); }
  // Weather cloth laced to the front rail, the camera above it.
  f.sheet([-w, top + 0.02, zc + d + 0.03], [w, top + 0.02, zc + d + 0.03], [w, top + 1.0, zc + d + 0.03], [-w, top + 1.0, zc + d + 0.03], 'plaster', { colour: 0x24384c, both: true });
  const y = top + 1.32, z = zc + d * 0.45; f.post(0, z, 0.05, top, y - 0.13, 'metal', { colour: 0x2a2d30, sides: 7, foot: 0.2 }); f.box(-0.15, y - 0.13, z - 0.34, 0.15, y + 0.2, z + 0.12, 'metal', { colour: 0x34383b, under: true }); f.rod([0, y + 0.04, z + 0.1], [0, y + 0.03, z + 0.6], 0.09, 0.125, 'metal', { colour: 0x1d2022, sides: 9 }); f.box(-0.11, y + 0.2, z - 0.3, 0.11, y + 0.36, z - 0.08, 'metal', { colour: 0x1d2022 });
  const px = -w * 0.72, pz = zc - d * 0.55, rim = (k) => oval(px + 0.4, pz + 0.2, k, k, 8); f.post(px, pz, 0.02, top, top + 2.45, 'metal', { colour: 0xdad8d0, sides: 5 }); f.walls(rim(1.12), top + 2.05, top + 2.14, 'plaster', { colour: cloth }); f.walls(rim(1.12), top + 2.14, top + 2.52, 'plaster', { colour: cloth, to: rim(0.03) }); f.dim = 0.5; f.walls([...rim(1.1)].reverse(), top + 2.05, top + 2.5, 'plaster', { colour: cloth, to: [...rim(0.04)].reverse() }); f.dim = 0;
  here.person({ x: 0.04, y: top, z: z - 0.62, yaw: (r() - 0.5) * 0.5, standing: true, shirt: 5, shade: 0.75 });
}

/**
 * A footbridge as they are craned in for a season: two lattice sides with the
 * boards of the deck between them, cloth along both rails, and a stair of open
 * treads down to the grass at each end. `over` is the distance between the
 * barriers, and the site stands on one of them.
 */
export function bridge(f, here, r, over, row) {
  const deck = 6.1, rail = 1.1, top = deck + 2.35, half = 1.3, z0 = -3.1, z1 = over + 3.1, n = 2 * Math.round((z1 - z0) / 4.4), bay = (z1 - z0) / n, bar = (a, b, t = 0.045) => f.rod(a, b, t, t, 'metal', { colour: STEEL, sides: 5 });
  for (const e of [-1, 1]) {
    const x = e * half; for (const y of [deck - 0.12, top]) f.beam([x, y + 0.08, z0], [x, y + 0.08, z1], 0.15, 0.16, 0.16, 'metal', { colour: STEEL });
    for (let i = 0; i <= n; i++) { const z = z0 + i * bay; bar([x, deck, z], [x, top, z], 0.05); if (i < n) { const up = i & 1; bar([x, up ? top : deck, z], [x, up ? deck : top, z + bay]); } }
    // Its cloth: whole names, in the middle of the span.
    const high = 1.26, name = 4 * high / 0.8, count = Math.floor((z1 - z0 - 2) / name), long = name * count, mid = over / 2, px = x + e * 0.1, y0 = deck - 0.2, [p, q] = e > 0 ? [mid + long / 2, mid - long / 2] : [mid - long / 2, mid + long / 2];
    // Its back ends at the deck: any lower, and the far one's is a pale thread under it.
    f.sheet([px - e * 0.012, deck - 0.1, p], [px - e * 0.012, deck - 0.1, q], [px - e * 0.012, y0 + high, q], [px - e * 0.012, y0 + high, p], 'plaster', { colour: 0xb9b6ac, both: true }); here.sign([px, y0, p], [px, y0, q], [px, y0 + high, q], [px, y0 + high, p], bannerSign(row, 0, long, high));
  }
  f.box(-half, deck - 0.1, z0, half, deck, z1, 'planks', { colour: 0xa39c8d, top: 'planks' }); f.dim = 0.5; f.lid(rect(-half, z0, half, z1), deck - 0.101, 'planks', { colour: 0x857c6c, up: false }); f.dim = 0;
  for (let i = 0; i <= n; i += 2) { const z = z0 + i * bay; f.beam([-half, deck - 0.1, z], [half, deck - 0.1, z], 0.12, 0.16, 0.16, 'metal', { colour: STEEL }); bar([-half, top, z], [half, top, z]); if (i + 2 <= n) bar([-half, top, z], [half, top, z + 2 * bay], 0.03); }
  // A tower of four legs at each end, standing on blocks.
  for (const [a, b] of [[z0, z0 + 1.9], [z1 - 1.9, z1]]) {
    for (const x of [-half, half]) for (const z of [a, b]) { f.box(x - 0.08, 0.2, z - 0.08, x + 0.08, deck - 0.2, z + 0.08, 'metal', { colour: STEEL, top: null }); f.box(x - 0.4, 0, z - 0.4, x + 0.4, 0.22, z + 0.4, 'concrete', { colour: 0xc6c3b9 }); }
    for (let k = 0; k < 3; k++) { const y = 0.3 + k * 1.9, u = Math.min(deck - 0.25, y + 1.9); for (const x of [-half, half]) { bar([x, y, a], [x, u, b], 0.03); bar([x, y, b], [x, u, a], 0.03); } for (const z of [a, b]) { bar([-half, y, z], [half, u, z], 0.03); bar([half, y, z], [-half, u, z], 0.03); bar([-half, u, z], [half, u, z], 0.03); } }
  }
  // Down to the grass, along the road and away from the bridge.
  for (const [z, e] of [[z0 + 0.95, 1], [z1 - 0.95, -1]]) {
    const w = 0.85, steps = 32, go = 0.27, up = deck / steps, x0 = e * half, end = x0 + e * steps * go, at = (t) => [x0 + (end - x0) * t, deck * (1 - t)];
    for (const d of [-w, w]) {
      const [xb, yb] = at(1); f.beam([x0, deck + 0.02, z + d], [xb, yb + 0.1, z + d], 0.07, 0.26, 0.26, 'metal', { colour: STEEL });
      for (const h of [0.55, 1.02]) bar([x0, deck + h, z + d], [xb, yb + h, z + d], 0.022); for (let k = 0; k <= 8; k++) { const [x, y] = at(k / 8); f.post(x, z + d, 0.02, y, y + 1.02, 'metal', { colour: STEEL, sides: 4 }); }
      for (const t of [0.36, 0.72]) { const [x, y] = at(t); f.box(x - 0.05, 0, z + d - 0.05, x + 0.05, y - 0.1, z + d + 0.05, 'metal', { colour: STEEL, top: null }); }
    }
    for (let k = 1; k < steps; k++) { const x = x0 + e * (k - 0.5) * go, y = deck - k * up; f.box(x - 0.15, y - 0.035, z - w, x + 0.15, y, z + w, 'planks', { colour: 0xa39c8d, under: true }); }
  }
  // Leaning on the rail.
  for (let z = 1; z < over - 1; z += 0.7 + r() * r() * 4.4) { const e = r() < 0.5 ? 1 : -1; here.person({ x: e * (half - 0.42), y: deck, z, yaw: e * Math.PI / 2 + (r() - 0.5) * 0.9, standing: true, shade: 0.85 }); }
  return { deck, reach: half + 32 * 0.27 };
}

/** Lattice towers and a truss across the road; the lamps hang from it (track.js). `boom`: one tower on the right, and an arm that stops short of the middle, where there is something to see past it. */
export const BOOM = 3.7;               // how far right of the middle its board and lamps hang
export function gantry(f, signs, site, road, armco, boom = false) {
  const here = site(8, -1, -armco), H = 8.6, half = road / 2 + 2.6, steel = 0xb4b8ba, t = 0.4, rod = (a, b) => f.rod(a, b, 0.045, 0.045, 'metal', { colour: steel, sides: 5 });
  // Across the road is z here, along it x; the cars come from the +x end.
  here.open(60);
  const from = boom ? 0.45 : -half - 0.5, first = boom ? 0.5 : -half;
  for (const e of boom ? [1] : [-1, 1]) {
    for (const [dx, dz] of [[-t, -t], [t, -t], [t, t], [-t, t]]) f.box(dx - 0.06, 0, e * half + dz - 0.06, dx + 0.06, H + 0.45, e * half + dz + 0.06, 'metal', { colour: steel });
    f.box(-0.8, 0, e * half - 0.8, 0.8, 0.24, e * half + 0.8, 'concrete', { colour: 0xc6c3b9 });
    for (let y = 0.4, k = 0; y < H - 0.6; y += 1.15, k++) { const q = k & 1 ? 1 : -1; rod([-t * q, y, e * half - t], [t * q, y + 1.15, e * half - t]); rod([-t * q, y, e * half + t], [t * q, y + 1.15, e * half + t]); rod([-t, y, e * half - t * q], [-t, y + 1.15, e * half + t * q]); rod([t, y, e * half - t * q], [t, y + 1.15, e * half + t * q]); }
  }
  for (const x of [-t, t]) for (const y of [H - 0.4, H + 0.45]) f.beam([x, y + 0.06, from], [x, y + 0.06, half + 0.5], 0.12, 0.12, 0.12, 'metal', { colour: steel });
  const n = boom ? 7 : 14; for (let i = 0; i < n; i++) { const a = first + (half - first) * i / n, b = a + (half - first) / n, up = i & 1; for (const x of [-t, t]) rod([x, up ? H + 0.42 : H - 0.36, a], [x, up ? H - 0.36 : H + 0.42, b]); rod([up ? -t : t, H + 0.45, a], [up ? t : -t, H + 0.45, b]); }
  // The board: the race's name between chequers, both sides.
  if (boom) { for (const z of [first]) for (const x of [-t, t]) rod([x, H - 0.36, z], [x, H + 0.42, z]); for (const e of [1, -1]) { const x = e * 0.03, y1 = H - 0.42, y0 = y1 - 0.82, w = 3.05; signs.board([x, y0, BOOM + e * w], [x, y0, BOOM - e * w], [x, y1, BOOM - e * w], [x, y1, BOOM + e * w], eventSign.name); } return; }
  const y0 = H - 1.62, y1 = H - 0.42; for (const e of [1, -1]) { const x = e * 0.03, put = (a, b, spot) => signs.board([x, y0, a], [x, y0, b], [x, y1, b], [x, y1, a], spot), w = 4.4; put(e * w, -e * w, eventSign.name); for (const k of [1, -1]) { const a = k * w, b = k * (half - 0.7), [z0, z1] = e > 0 ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)]; put(z0, z1, eventSign.chequer(Math.abs(b - a) / (y1 - y0))); } }
}

/** Race control: a shaft with a glass cabin leaning out at the top. */
export function control(f, w, d, h, wall = 0xe2e0d9) {
  const { cut } = outline, x = w / 2, neck = h - 7, cabin = h - 5.4, foot = cut(-x + 0.9, -d + 0.9, x - 0.9, -0.9, 1.6), head = cut(-x - 0.5, -d - 0.5, x + 0.5, 0.5, 2.1), lip = cut(-x + 0.2, -d + 0.2, x - 0.2, -0.2, 1.8);
  f.walls(rect(-x + 2, -d + 2, x - 2, -2), 0, neck, 'concrete', { colour: wall }); f.walls(rect(-x + 3.6, -2.05, x - 3.6, -1.9), 0, neck, 'smoke', { bay: 1.2, floor: 3.2, only: (i) => i === 0 });
  f.lid(foot, neck, 'plaster', { colour: wall, up: false }); f.walls(foot, neck, cabin, 'plaster', { colour: wall, to: lip }); f.walls(lip, cabin, h - 1.2, 'smoke', { bay: 1.7, floor: 3.4, to: head });
  // Bars between the panes, and one along under the eaves.
  lip.forEach((a, i) => { const j = (i + 1) % lip.length, b = lip[j], c = head[i], e = head[j], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.7)), at = (p, q, t, y) => [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t]; for (let k = 0; k < n; k++) f.rod(at(a, b, k / n, cabin), at(c, e, k / n, h - 1.2), k ? 0.045 : 0.08, k ? 0.045 : 0.08, 'metal', { colour: 0xc4c8c8, sides: 4 }); f.rod(at(c, e, 0, h - 1.62), at(c, e, 1, h - 1.62), 0.04, 0.04, 'metal', { colour: 0xc4c8c8, sides: 4 }); });
  f.lid(cut(-x - 1.2, -d - 1.2, x + 1.2, 1.2, 2.4), h - 1.2, 'plaster', { colour: wall, up: false }); f.walls(cut(-x - 1.2, -d - 1.2, x + 1.2, 1.2, 2.4), h - 1.2, h - 0.5, 'plaster', { colour: wall }); f.lid(cut(-x - 1.2, -d - 1.2, x + 1.2, 1.2, 2.4), h - 0.5);
  f.post(0, -d / 2, 0.12, h - 0.5, h + 5, 'metal', { colour: 0xc8cccd, sides: 6, foot: 0.24 }); f.post(0, -d / 2, 0.03, h + 5, h + 9, 'metal', { colour: 0xc8cccd, sides: 5, foot: 0.12 });
  f.box(-x, 0, -d - 9, x, 4.2, -d + 2.2, 'render', { colour: wall, top: 'roof', bay: 2.8, floor: 4.2 });
}
