/**
 * Tents: the white pagodas every race hires by the dozen, and the two-storey
 * units the teams bring with them. Frame as in city/fabric.js, front at +z.
 */
import { outline } from '../city/fabric.js';
import { wordSign } from '../signs.js';

const { rect } = outline;
const WHITE = 0xf0eee7;

/** Posts, a valance, and cloth drawn up in a curve to a peak. `stall` puts a counter across the front. */
export function pagoda(f, r, { size = 5, stall = r() < 0.55 } = {}) {
  const h = size / 2, eaves = 2.45, peak = 2.75, STEPS = 6; f.lid(rect(-h, -h, h, h), 0.03, 'concrete', { colour: 0xa9a390 });
  const reach = (t) => 1.04 * (1 - t) ** 1.9 + 0.012, high = (t) => eaves + 0.3 + peak * t;
  const side = (k, t, e) => { const m = reach(t) * h, sag = (1 - e * e) * 0.05 * (1 - t), c = [[e * m, m], [m, -e * m], [-e * m, -m], [-m, e * m]][k]; return [c[0], high(t) - sag, c[1]]; };
  for (let k = 0; k < 4; k++) {
    const rows = []; for (let i = 0; i <= STEPS; i++) { const t = i / STEPS; rows.push([-1, 0, 1].map((e) => side(k, t, e))); }
    f.skin(rows, 'plaster', { colour: WHITE });
  }
  f.walls(rect(-h * 1.05, -h * 1.05, h * 1.05, h * 1.05), eaves, eaves + 0.31, 'plaster', { colour: WHITE }); f.post(0, 0, 0.02, eaves + 0.3 + peak, eaves + 0.7 + peak, 'metal', { colour: 0xc9cccc, sides: 5 });
  f.dim = 0.5; f.lid(rect(-h, -h, h, h), eaves + 0.02, 'plaster', { colour: 0xd9d4c6, up: false }); const shut = r() < 0.7 ? WHITE : 0xb9c4c9;
  f.dim = 0.25; f.walls(rect(-h, -h, h, h), 0, eaves, 'plaster', { colour: shut, only: (i) => i !== 0 }); f.dim = 0.55; f.walls([...rect(-h * 0.98, -h * 0.98, h * 0.98, h * 0.98)].reverse(), 0, eaves, 'plaster', { colour: 0xd9d4c6, only: (i) => i !== 2 });
  f.dim = 0; for (const x of [-h + 0.05, h - 0.05]) f.box(x - 0.05, 0, h - 0.1, x + 0.05, eaves, h, 'metal', { colour: 0xd4d6d6, top: null });
  if (!stall) return;
  const cloth = [0x8f2a26, 0x24456a, 0x2f5a46, 0xb98a35][Math.floor(r() * 4)]; f.dim = 0.2; f.box(-h + 0.35, 0, h - 0.95, h - 0.35, 0.96, h - 0.3, 'plaster', { colour: cloth, top: null }); f.box(-h + 0.28, 0.96, h - 1.02, h - 0.28, 1.01, h - 0.22, 'planks', { colour: 0xb39a76, under: true });
  f.dim = 0.45; for (let k = 0; k < 4; k++) { const x = -h + 0.8 + k * (size - 1.6) / 3; if (r() < 0.7) f.box(x - 0.2, 1.01, h - 0.85, x + 0.2, 1.2 + r() * 0.35, h - 0.5, 'plaster', { colour: [0xd8c9a4, 0x6f8d8a, 0xb0553d, 0xe2ded2][k] }); } f.dim = 0;
}

/** Glass below, a terrace above, a team's colour round it: 13 m of front, 8 deep. */
export function hospitality(f, out, r, [colour, row]) {
  const w = 6.5, d = 8.2, low = 3.05, y = 3.72, top = 6.35, pale = 0xe4e6e4, body = rect(-w, -d, w, 0);
  f.walls(body, 0, low, 'smoke', { bay: 1.62, floor: low }); f.box(-w - 0.14, low, -d - 0.14, w + 0.14, y, 0.14, 'metal', { colour, under: true });
  f.walls(rect(-w, -d, w, -2.3), y, top, 'smoke', { bay: 1.62, floor: top - y }); f.box(-w - 0.5, top, -d - 0.4, w + 0.5, top + 0.32, 0.9, 'metal', { colour: pale, under: true }); for (const e of [-1, 1]) f.rod([e * (w - 0.4), y, 0.02], [e * (w - 0.1), top, 0.7], 0.06, 0.06, 'metal', { colour: pale });
  for (const h of [0.45, 0.75, 1.05]) f.rod([-w, y + h, 0.04], [w, y + h, 0.04], 0.02, 0.02, 'metal', { colour: 0xd0d3d3, sides: 4 }); for (let k = 0; k <= 8; k++) f.post(-w + k * w / 4, 0.04, 0.022, y, y + 1.05, 'metal', { colour: 0xd0d3d3, sides: 4 });
  const wide = 0.52 * 5.333; for (const c of [-3.6, 3.6]) out.sign([c - wide / 2, low + 0.08, 0.155], [c + wide / 2, low + 0.08, 0.155], [c + wide / 2, low + 0.6, 0.155], [c - wide / 2, low + 0.6, 0.155], wordSign(row, 2));
  // Machines on the roof, an awning over the door, someone on the terrace.
  f.box(-w + 1.2, top + 0.32, -d + 1, -w + 3.8, top + 1.3, -d + 3, 'louvre', { floor: 0.3, top: 'roof' }); f.post(w - 1.4, -d + 1.6, 0.5, top + 0.32, top + 0.5, 'metal', { colour: 0xe6e8e6, sides: 12, cap: true });
  const cloth = [[-w + 1, 2.86, 0.16], [w - 1, 2.86, 0.16]], far = 3.4; f.sheet([-w + 1, 2.36, far], [w - 1, 2.36, far], cloth[1], cloth[0], 'plaster', { colour: 0xefece3, both: true }); f.sheet([-w + 1, 2.12, far], [w - 1, 2.12, far], [w - 1, 2.36, far], [-w + 1, 2.36, far], 'plaster', { colour, both: true }); for (const e of [-1, 0, 1]) f.post(e * (w - 1.05), far - 0.05, 0.035, 0, 2.36, 'metal', { colour: 0xd0d3d3, sides: 6 });
  for (let k = 0; k < 3; k++) if (r() < 0.75) out.person({ x: -4 + k * 3.6 + r(), y, z: -0.45 - r() * 0.8, yaw: (r() - 0.5) * 1.4, standing: true, shade: 0.7 }); for (let k = 0; k < 5; k++) if (r() < 0.6) out.person({ x: (r() - 0.5) * 11, z: 1 + r() * 4.5, yaw: r() * 6.28, standing: true, shade: 0.75 });
}
