/**
 * BMO Field: two tall stands with sloping white roofs on raking frames, a low
 * one round the end, red seats, charcoal and red panels toward the street.
 */
import { inset } from '../city/fabric.js';
import { bounds } from './plan.js';

const HOMES = ['971275703', '971275707', '971275705', '1550075048', '971664909', '971275701', '971275702', '971275700', '971275706', '971275698', '971275699', '971275697', '971275696'];
/** The map's numbers for its parts, whose walls masses.js leaves to this. */
export const STADIUM = new Set(HOMES);
const STEEL = 0xe4e6e4, CHARCOAL = 0x4a4d51, RED = 0xa81f2b, MID = [92, -480];

/** Its outside: glass doors at the street, then sheet in panels of charcoal with a red one now and then, a rail between floors. */
function clad(f, p, high, { from = 0, seed = 0 } = {}) {
  const base = Math.min(high, from + 4.2), rows = [[from, base, 'doors']]; for (let y = base, k = 0; y < high - 0.6; k++) { const n = high - y < 9 ? high : y + 6.2; rows.push([y, n, 'ribs25', k]); y = n; }
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 7.5)), at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (l < 0.3) continue;
    for (const [y0, y1, look, floor] of rows) for (let k = 0; k < n; k++) { const q0 = at(k / n), q1 = at((k + 1) / n), red = look === 'ribs25' && (k * 3 + i + seed + floor * 2) % 7 === 2; f.sheet([q0[0], y0, q0[1]], [q1[0], y0, q1[1]], [q1[0], y1, q1[1]], [q0[0], y1, q0[1]], look, { colour: look === 'doors' ? 0xc9cbca : red ? RED : (k + i + floor) % 3 ? CHARCOAL : 0x5b5f63, bay: 2.5, floor: 4.2 }); }
    // Seams, and the rail that throws a line of shadow at each floor.
    if (l > 4) { for (let k = 0; k <= n; k++) { const [x, z] = at(k / n); f.post(x, z, 0.17, from, high, 'metal', { colour: 0x33363a, sides: 4 }); } for (const [, y1] of rows) f.beam([a[0], y1 - 0.02, a[1]], [b[0], y1 - 0.02, b[1]], 0.36, 0.5, 0.36, 'metal', { colour: STEEL }); }
  }
}

export function buildStadium(f, plan) {
  const own = plan.masses.filter((m) => STADIUM.has(m.home) || STADIUM.has(m.id));
  for (const m of own) {
    const p = m.poly.map(([x, z]) => [x - m.at.x, z - m.at.z]), side = Math.abs(m.at.x - MID[0]) > 45 && m.at.z > -520 && m.at.z < -445 ? 'end' : 'long', out = Math.sign(m.at.z - MID[1]) || 1; f.begin(m.at.x, m.at.z, 0, 940 + (+m.id % 50));
    if (m.kind === 'steps' && m.fall !== null) {
      // A block of seats: the roof's own fall is the way they face.
      const dx = Math.sin(m.fall), dz = Math.cos(m.fall), t = p.map(([x, z]) => x * dx + z * dz), lo = Math.min(...t), hi = Math.max(...t), foot = m.high - m.rise;
      f.lid(p, (x, z) => foot + m.rise * (hi - x * dx - z * dz) / (hi - lo), 'seats', { colour: RED });
      if (foot > 7) clad(f, p, foot, { seed: +m.id % 5 }); else f.walls(p, 0, Math.max(0.6, foot), 'concrete', {}); continue;
    }
    if (m.kind === 'roof') {
      // The roof tips up toward the pitch; under it the frames that carry it, and at its back the street front.
      const b = bounds(p), inner = -out, end = b.w < b.d, up = (x, z) => (end ? 24 + 5 * ((x - b.x) / b.w + 0.5) * 1 : 31 + 9 * (inner * (z - b.z) / b.d + 0.5));
      f.lid(p, (x, z) => up(x, z) + 0.7, 'ribs25', { colour: 0xe9ebe8 }); f.lid(p, up, 'ribs25', { colour: 0xcdd1cf, up: false }); for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; f.sheet([a[0], up(...a), a[1]], [c[0], up(...c), c[1]], [c[0], up(...c) + 0.7, c[1]], [a[0], up(...a) + 0.7, a[1]], 'metal', { colour: STEEL }); }
      if (end) { for (let k = 0; k <= 6; k++) { const z = b.z0 + 2 + (b.d - 4) * k / 6; f.beam([b.x0 + 1, up(b.x0, z) - 0.1, z], [b.x1 - 1, up(b.x1, z) - 0.1, z], 0.4, 1.3, 0.7, 'metal', { colour: STEEL }); f.rod([b.x0 + 2, 0, z], [b.x0 + 1.4, up(b.x0, z) - 0.8, z], 0.3, 0.26, 'metal', { colour: STEEL, sides: 8 }); } continue; }
      const n = Math.round(b.w / 11), back = b.z + out * (b.d / 2 - 1), front = b.z - out * (b.d / 2 - 1);
      for (let k = 0; k <= n; k++) {
        const x = b.x0 + 1.5 + (b.w - 3) * k / n, y0 = up(x, back), y1 = up(x, front), knee = b.z + out * (b.d * 0.16), yk = up(x, knee);
        f.beam([x, y0 - 0.1, back], [x, y1 - 0.1, front], 0.45, 1.7, 0.6, 'metal', { colour: STEEL });
        f.rod([x, 0, back - out * 0.4], [x, y0 - 1, back - out * 0.4], 0.32, 0.28, 'metal', { colour: STEEL, sides: 8 }); f.rod([x, 15, back - out * 1.2], [x, yk - 1.2, knee], 0.24, 0.24, 'metal', { colour: STEEL, sides: 8 }); f.rod([x, 6, back - out * 0.6], [x, 22, back - out * 9], 0.24, 0.24, 'metal', { colour: STEEL, sides: 8 });
        if (k < n) { const x2 = b.x0 + 1.5 + (b.w - 3) * (k + 1) / n; f.rod([x, y0 - 1, back], [x2, y0 - 1, back], 0.16, 0.16, 'metal', { colour: STEEL, sides: 6 }); if (k % 3 === 0) { f.rod([x, 12, back - out * 0.4], [x2, y0 - 1, back - out * 0.4], 0.12, 0.12, 'metal', { colour: STEEL, sides: 5 }); f.rod([x2, 12, back - out * 0.4], [x, y0 - 1, back - out * 0.4], 0.12, 0.12, 'metal', { colour: STEEL, sides: 5 }); } }
      }
      // Panels to the street: charcoal, some red, a concourse open between them.
      const wide = b.w - 6, bays = Math.round(wide / 9), z = back - out * 2.4; for (let k = 0; k < bays; k++) {
        const a = b.x0 + 3 + wide * k / bays, c = a + wide / bays - 0.05, red = k % 5 === 2 || k % 7 === 4, face = (y0, y1, look, colour, o = {}) => (out > 0 ? f.sheet([a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z], look, { colour, ...o }) : f.sheet([c, y0, z], [a, y0, z], [a, y1, z], [c, y1, z], look, { colour, ...o }));
        face(0, 4.4, 'doors', 0xd9dbda, { bay: 3, floor: 4.4 }); face(4.4, 12.6, 'ribs25', red ? RED : CHARCOAL); face(12.6, 13.3, 'metal', STEEL); face(13.3, 16.2, 'gate', 0xd0d0cc, { bay: 4.5, floor: 2.9 }); face(16.2, 18, 'ribs25', CHARCOAL);
      }
      continue;
    }
    if (m.outline || m.kind === 'grandstand' || m.id === '971664909') continue;
    const high = m.high || 9; if (high > 7) clad(f, p, high, { from: m.low, seed: +m.id % 7 }); else f.walls(p, m.low, high, 'ribs25', { colour: 0x6a6d70 }); f.lid(p, high, 'roof'); f.walls(inset(p, -0.1), Math.max(0, high - 1.1), high - 0.5, 'metal', { colour: RED });
  }
}
