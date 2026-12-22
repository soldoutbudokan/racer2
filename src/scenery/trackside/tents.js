/**
 * Tents: the white pagodas every race hires by the dozen, the two-storey units
 * the teams bring with them, and what people sleep in at the camp. Frame as in
 * city/fabric.js, front at +z.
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

const LINE = { colour: 0xcfc9b8, sides: 4 }, SEAM = (hex) => [16, 8, 0].reduce((c, k) => c | Math.round((hex >> k & 255) * 0.68) << k, 0);
/** A line from the cloth to a peg, and the peg. */
function guy(f, from, to) { f.rod([to[0], 0, to[1]], from, 0.004, 0.004, 'plaster', LINE); f.rod([to[0], 0, to[1]], [to[0] * 1.02, 0.07, to[1] * 1.02], 0.009, 0.009, 'metal', { colour: 0xb7babb, sides: 4 }); }

/** A tunnel over three hoops: cloth sagging between them, the door rolled aside, the pale sleeping room inside. */
export function tunnelTent(f, r, cloth) {
  const w = 1.45 + r() * 0.3, h = 1.85 + r() * 0.2, bay = 1.45 + r() * 0.2, N = 12, deep = -bay * 2, seam = SEAM(cloth), lean = 0.32;
  const at = (i, k = 1, wide = w) => { const a = Math.PI * (1 - i / N), c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.84 * wide * k, Math.max(0, q) ** 0.84 * h * k]; };
  const ring = (z, k = 1, sag = 0) => Array.from({ length: N + 1 }, (_, i) => { const [x, y] = at(i, k), up = y / h; return [x * (1 - sag * up), y * (1 - sag * up), z - lean * up * Math.max(0, 1 + z / bay)]; });
  const rows = []; for (let b = 0; b < 2; b++) for (let t = b ? 1 : 0; t <= 4; t++) rows.push(ring(-bay * (b + t / 4), 1, t % 4 ? 0.22 * (t / 4) * (1 - t / 4) : 0));
  for (let t = 1; t <= 5; t++) { const a = t / 5 * Math.PI / 2; rows.push(ring(deep - Math.sin(a) * 1.05, Math.max(1e-3, Math.cos(a)) ** 0.8)); }
  f.skin(rows, 'plaster', { colour: cloth });
  // The hoops show through as a sleeve sewn over each.
  for (const b of [0, 1, 2]) { const hoop = ring(-bay * b, 1.004); for (let i = 0; i < N; i++) f.rod(hoop[i], hoop[i + 1], 0.017, 0.017, 'plaster', { colour: seam, sides: 4 }); }
  // The front, with a door as high as it, and through that the inside, bright where the sun comes through the cloth.
  const door = Array.from({ length: N + 1 }, (_, i) => { const [x, y] = at(i, 0.86, w * 0.62); return [x + w * 0.1, y, -lean * y / h + 0.02]; }), front = ring(0);
  f.skin([door, front], 'plaster', { colour: cloth }); const room = ring(-1.35, 0.95); f.dim = 0.62; f.skin([room, ring(-0.7, 0.96), front.map(([x, y, z]) => [x * 0.985, y * 0.985, z - 0.01])], 'plaster', { colour: cloth });
  f.dim = 0.5; f.skin([room.map(([x, , z]) => [x, 0.02, z]), room], 'plaster', { colour: 0xb9b8ae }); f.dim = 0.8; f.sheet([-0.12, 0.05, -1.33], [0.62, 0.05, -1.33], [0.5, h * 0.66, -1.33], [0, h * 0.66, -1.33], 'plaster', { colour: 0x2c2f33 }); f.lid(rect(-w * 0.94, -1.35, w * 0.94, 0), 0.02, 'plaster', { colour: 0x4a4f50 }); f.dim = 0;
  for (let i = 1; i < 6; i++) f.rod(door[i], door[i + 1], 0.05, 0.05, 'plaster', { colour: seam, sides: 5 }); for (const i of [2, 4]) f.rod([door[i][0] - 0.07, door[i][1], door[i][2] + 0.05], [door[i][0] + 0.07, door[i][1] - 0.02, door[i][2] + 0.05], 0.012, 0.012, 'plaster', { colour: 0x1f2123, sides: 4 });
  // A window each side with a cross in it, the mud flap along the ground, and the lines.
  for (const e of [-1, 1]) {
    const pane = (i, z, out) => { const [x, y] = at(i, 1 + out); return [e * Math.abs(x), y, z]; }, box = (lo, hi, a, b, out) => { const q = [pane(lo, a, out), pane(lo, b, out), pane(hi, b, out), pane(hi, a, out)]; return e > 0 ? q : [q[1], q[0], q[3], q[2]]; }, a = -bay * 1.2, b = -bay * 1.8;
    f.sheet(...box(1.75, 3.35, a + 0.05, b - 0.05, 0.004), 'plaster', { colour: 0xcfd1cc }); f.sheet(...box(1.9, 3.2, a, b, 0.008), 'metal', { colour: 0x3d474d }); f.sheet(...box(1.9, 3.2, (a + b) / 2 + 0.018, (a + b) / 2 - 0.018, 0.012), 'plaster', { colour: 0xcfd1cc });
    const foot = [[e * (w + 0.05), 0, 0.02], [e * (w + 0.05), 0, deep], [e * (w - 0.005), 0.11, deep], [e * (w - 0.005), 0.11, 0]]; f.sheet(...(e > 0 ? foot : [foot[1], foot[0], foot[3], foot[2]]), 'plaster', { colour: 0x2b2e2f });
    for (const [k, splay] of [[0, 0.5], [1, 0], [2, -0.4]]) { const [x, y] = at(3.4, 1.005); guy(f, [e * Math.abs(x), y, -bay * k - (k ? 0 : lean * y / h)], [e * (w + 1.0), -bay * k + splay]); }
  }
  return { half: w + 1.05, deep: -deep + 1.4, high: h };
}

/** Two crossed poles and a sheet over them, with a porch pegged out in front, half of it tied back. */
export function domeTent(f, r, cloth) {
  const b = 1.12 + r() * 0.3, h = 1.22 + r() * 0.25, STEPS = 7, seam = SEAM(cloth), pale = 0xbfc0b8, mid = -b - 0.25;
  const at = (t) => { const a = t * Math.PI / 2; return [Math.cos(a) ** 0.8 * b, 0.05 + Math.sin(a) ** 0.92 * h]; };
  const side = (k, t, e) => { const [m, y] = at(t), d = m * (1 - (1 - e * e) * 0.09), c = [[e * m, d], [d, -e * m], [-e * m, -d], [-d, e * m]][k]; return [c[0], y - (1 - e * e) * 0.02, mid + c[1]]; }, across = [-1, -0.5, 0, 0.5, 1];
  for (let k = 0; k < 4; k++) { const rows = Array.from({ length: STEPS + 1 }, (_, i) => across.map((e) => side(k, i / STEPS * 0.998, e))); f.skin(rows.slice(0, 2), 'plaster', { colour: 0x55595a }); f.skin(rows.slice(1), 'plaster', { colour: cloth }); }
  for (const k of [0, 1, 2, 3]) for (let i = 0; i < STEPS; i++) f.rod(side(k, i / STEPS, 1), side(k, (i + 1) / STEPS, 1), 0.014, 0.014, 'plaster', { colour: seam, sides: 4 });
  // The porch: a ridge line from two thirds of the way up out to a peg.
  const top = side(0, 0.52, 0), peg = [0, 0.03, mid + b + 0.95], left = side(0, 0.03, -1), right = side(0, 0.03, 1), half = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), dip = (p, q) => { const m = half(p, q, 0.5); m[1] -= 0.05; return m; };
  for (const [foot, e] of [[left, -1], [right, 1]]) {
    if (e > 0) { const on = (t, x) => { const p = side(0, t, x); return [p[0], p[1], p[2] + 0.05]; }; f.rod(top, on(0.28, 0.42), 0.04, 0.05, 'plaster', { colour: seam, sides: 5 }); f.rod(on(0.28, 0.42), on(0.05, 0.72), 0.05, 0.045, 'plaster', { colour: seam, sides: 5 }); continue; }
    const outer = [[foot, half(foot, peg, 0.5), peg], [dip(foot, top), half(dip(foot, top), dip(peg, top), 0.5), dip(peg, top)], [top, top, top]]; f.skin(outer, 'plaster', { colour: cloth, both: true });
  }
  f.dim = 0.45; const inner = [0.08, 0.3, 0.48].map((t) => [-0.62, 0, 0.62].map((e) => { const p = side(0, t, e); return [p[0], p[1], p[2] + 0.02]; })); f.skin(inner, 'plaster', { colour: pale }); f.dim = 0;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = side(z > 0 ? 0 : 2, 0.45, z > 0 ? x : -x); guy(f, p, [x * (b + 0.55), mid + z * (b + 0.5)]); }
  return { half: b + 0.6, deep: 2 * b + 0.6, high: h };
}
