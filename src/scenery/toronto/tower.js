/**
 * Downtown, two kilometres past the end of the front straight: the CN Tower,
 * and the glass and stone round it, each with its own outline and height.
 */
import { inset, outline } from '../city/fabric.js';
import { makeRandom } from '../rng.js';
import { bounds } from './plan.js';

const { oval } = outline;
export const CN = { x: 182.7, z: 2255.4 };
const RAW = 0xd8d2c4, WHITE = 0xd3d5d3, DARK = 0x33383c;

/** One hollow leg to each third of the round, tapering all the way up. */
export function buildTower(f) {
  f.begin(CN.x, CN.z, 0.35, 930);
  // Its section: a hexagon with three arms that draw in as they rise.
  const section = (h) => { const t = h / 335, arm = 3.6 + 24 * Math.pow(1 - t, 1.75) + 3.4 * (1 - t), core = 7.6 - 1.9 * t, wide = 3.5 - 1.2 * t, pts = []; for (let k = 0; k < 3; k++) { const a = Math.PI * 2 / 3 * k, reach = core + arm, c = Math.cos(a), s = Math.sin(a), p = (r, w) => [c * r - s * w, s * r + c * w]; pts.push(p(core * 0.62, wide * 1.55), p(core + 0.4, wide), p(reach, wide * 0.72), p(reach, -wide * 0.72), p(core + 0.4, -wide), p(core * 0.62, -wide * 1.55)); } return pts.reverse(); };
  for (let i = 0, last = 0; i < 14; i++) { const h = 335 * Math.pow((i + 1) / 14, 1.25); f.walls(section(last), last, h, 'concrete', { to: section(h), colour: 0xe2dace }); last = h; }
  // The lift shafts, glass up the three hollows.
  for (let k = 0; k < 3; k++) { const a = Math.PI * 2 / 3 * k + Math.PI / 3, c = Math.cos(a), s = Math.sin(a); f.rod([c * 6.4, 8, s * 6.4], [c * 5.4, 332, s * 5.4], 1.5, 1.4, 'smoke', { sides: 6 }); }
  // The pod: a white ring slung under seven floors of dark glass, and a crown of steel.
  const lathe = (rows, look, colour, bay = 3) => { for (let i = 0; i + 1 < rows.length; i++) f.walls(oval(0, 0, rows[i][1], rows[i][1], 40), rows[i][0], rows[i + 1][0], look, { to: oval(0, 0, rows[i + 1][1], rows[i + 1][1], 40), colour, bay, floor: Math.max(1, rows[i + 1][0] - rows[i][0]) }); };
  f.lid(oval(0, 0, 12, 12, 40), 330, 'plaster', { colour: WHITE, up: false });
  lathe([[330, 12], [331.6, 17.4], [334.2, 20.2], [337.2, 20.9], [340.2, 20.2], [342.2, 18]], 'plaster', WHITE);
  lathe([[342.2, 17.4], [345.6, 18.2]], 'smoke', 0xffffff); lathe([[345.6, 18.6], [346.5, 18.6]], 'metal', WHITE); lathe([[346.5, 18.1], [350.2, 17.9]], 'smoke', 0xffffff); lathe([[350.2, 18.4], [351.1, 18.2]], 'metal', WHITE); lathe([[351.1, 17.4], [354.6, 16.6]], 'smoke', 0xffffff); lathe([[354.6, 17], [355.4, 16.6], [357, 13.2]], 'metal', WHITE); lathe([[357, 11.6], [361.5, 11.2]], 'louvre', 0xffffff); f.lid(oval(0, 0, 13.2, 13.2, 40), 357, 'roof'); lathe([[361.5, 11.6], [364, 8]], 'metal', 0xc9ccc9); f.lid(oval(0, 0, 8, 8, 40), 364, 'roof');
  // Above it a six-sided shaft, the small pod, and the mast in steps.
  f.walls(oval(0, 0, 5.4, 5.4, 6), 357, 443, 'concrete', { to: oval(0, 0, 3.7, 3.7, 6), colour: 0xe2dace });
  lathe([[443, 4], [445.4, 7], [447.8, 7.2]], 'plaster', WHITE); lathe([[447.8, 6.9], [450.6, 6.9]], 'smoke', 0xffffff); lathe([[450.6, 7.2], [453, 4.6], [456, 3]], 'metal', WHITE); f.lid(oval(0, 0, 4, 4, 40), 443, 'plaster', { colour: WHITE, up: false });
  for (const [a, b, r0, r1, colour] of [[455, 478, 2.6, 2.4, 0xdcdad4], [478, 500, 2.0, 1.8, 0xdcdad4], [500, 520, 1.45, 1.3, 0xdcdad4], [520, 538, 1.0, 0.9, 0xdcdad4], [538, 553, 0.6, 0.35, 0xdcdad4]]) f.post(0, 0, r1, a, b, 'metal', { colour, sides: 8, foot: r0, cap: true });
}

const GLASS = ['blue', 'green', 'smoke', 'blue'], FLATS = ['curve', 'condo', 'curve', 'blue', 'green'];
/** What a tower is made of, from what the map says of it. */
function dress(b, r) {
  const c = b.colour.toLowerCase();
  if (/black|000000/.test(c)) return ['smoke', 0x4a4a4a, 1.6]; if (/ffd700/.test(c)) return ['smoke', 0xc79a45, 1.6]; if (/red|brown|copper/.test(c + b.material)) return ['ribs', 0xb08d7c, 2.4];
  if (/brick/.test(b.material)) return ['brick', 0xd8c4ae, 3]; if (/stone/.test(b.material) || /^#(eed|dbd|fbd|dcd|d9c)/.test(c) || /concrete/.test(b.material)) return [r() < 0.5 ? 'ribs' : 'grid', 0xf3ede2, 2.7]; if (/white/.test(c)) return [r() < 0.5 ? 'condo' : 'curve', 0xffffff, 2.4]; if (/glass/.test(b.material) || c) return [GLASS[Math.floor(r() * 4)], 0xffffff, 1.6];
  return b.z < 2000 || r() < 0.5 ? [FLATS[Math.floor(r() * 5)], 0xffffff, 2.9] : [GLASS[Math.floor(r() * 4)], 0xffffff, 1.6];
}
export function buildDowntown(f, plan) {
  for (const b of plan.skyline) {
    const at = bounds(b.poly), r = makeRandom(`tower ${b.id}`), poly = b.poly.map(([x, z]) => [x - at.x, z - at.z]), [look, colour, bay] = dress({ ...b, z: at.z }, r), small = Math.min(at.w, at.d);
    f.begin(at.x, at.z, 0, b.id); const crown = b.high > 90 && small > 18 ? 5 + r() * 7 : 0, body = b.high - crown;
    f.walls(poly, 0, body, look, { bay, floor: look === 'terrace' || look === 'balcony' ? 3 : 3.7, colour, pier: look === 'balcony' ? 3 : 0, end: 0xd9d5cb }); f.lid(poly, body, 'roof');
    // A band where the machines are, and a top that is not just an edge.
    if (crown) { const top = inset(poly, Math.min(3.2, small * 0.12)); f.walls(top, body, b.high, r() < 0.5 ? 'louvre' : look, { bay, floor: 3.7, colour: 0xd4d6d4 }); f.lid(top, b.high, 'roof'); if (r() < 0.25) f.post(0, 0, 0.3, b.high, b.high + 12 + r() * 16, 'metal', { colour: 0xd8dad8, sides: 5, foot: 0.7 }); }
  }
}
