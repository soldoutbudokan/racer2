/**
 * The Enercare Centre: a quarter of a kilometre of hall down the left of the
 * front straight. Its face is a low wall of dark green glass under a roof of
 * pale ribbed metal that curves up and back like a breaking wave; four round
 * glass towers stand out of it with crowns of white rings, a tall fin of glass
 * curving down behind each.
 */
import { outline } from '../city/fabric.js';

const { oval } = outline;
const METAL = 0xd9dcd8, WHITE = 0xe9ebe7, EAVE = 6.9, CREST = 15.6;
export const TOWERS = [[37.4, 46.6], [32.8, -8.9], [32.8, -64.3], [36.8, -119.6]];
// The lines the front and the back of the curved roof follow, from the east end: x, z.
const RUNS = [[[37.6, 77.6], [47, 76.9], [35.9, 51.6], [44.8, 51]], [[35.6, 41.5], [44.6, 40.6], [31.4, -3.6], [41.4, -4]], [[31.1, -13.9], [41.0, -14], [30.7, -59], [40.7, -59]], [[31, -69.4], [40.9, -69], [34.7, -114.2], [44.4, -113.6]], [[36, -125], [45.6, -124], [43, -164.8], [52, -163.5]]];

export function buildHall(f) {
  const arc = (a, b, t, lift = 0) => { const q = t * Math.PI / 2; return [a[0] + (b[0] - a[0]) * (1 - Math.cos(q)) , EAVE + (CREST - EAVE) * Math.sin(q) + lift, a[1] + (b[1] - a[1]) * (1 - Math.cos(q))]; };
  RUNS.forEach(([a0, b0, a1, b1], k) => {
    // Its frame: the front faces -x, so it is drawn on the map as it lies.
    f.begin((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, 0, 910 + k); const o = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2], at = (p) => [p[0] - o[0], p[1] - o[1]], A0 = at(a0), B0 = at(b0), A1 = at(a1), B1 = at(b1);
    // Seen from the road its left end is the west one, at the smaller z... which is drawn first.
    f.sheet([A1[0], 0, A1[1]], [A0[0], 0, A0[1]], [A0[0], EAVE, A0[1]], [A1[0], EAVE, A1[1]], 'hall', { bay: 1.5, floor: 2.3 });
    f.box(Math.min(A0[0], A1[0]) - 0.0, 0, 0, Math.min(A0[0], A1[0]), 0, 0, 'plaster');
    // Columns before the glass, and a gutter.
    const n = Math.round(Math.abs(a0[1] - a1[1]) / 6); for (let i = 0; i <= n; i++) { const t = i / n, x = A0[0] + (A1[0] - A0[0]) * t - 0.55, z = A0[1] + (A1[1] - A0[1]) * t; f.post(x, z, 0.17, 0, EAVE, 'metal', { colour: WHITE, sides: 10 }); }
    f.beam([A0[0] - 0.62, EAVE + 0.35, A0[1]], [A1[0] - 0.62, EAVE + 0.35, A1[1]], 0.7, 0.55, 0.55, 'metal', { colour: 0xc4c9c6 });
    const N = 14, rows = []; for (let i = 0; i <= N; i++) rows.push([arc(A1, B1, i / N), arc(A0, B0, i / N)]);
    f.skin(rows, 'ribs25', { colour: METAL });
    // Glass closes each end up to the curve, a white tube along its edge.
    for (const [a, b, e] of [[A0, B0, 1], [A1, B1, -1]]) {
      for (let i = 0; i < N; i++) { const p = arc(a, b, i / N), q = arc(a, b, (i + 1) / N), foot = (v) => [v[0], 0, v[2]]; f.sheet(...(e > 0 ? [foot(p), foot(q), q, p] : [foot(q), foot(p), p, q]), 'hall', { bay: 1.5, floor: 2.3 }); f.rod([p[0], p[1] + 0.05, p[2] + e * 0.15], [q[0], q[1] + 0.05, q[2] + e * 0.15], 0.24, 0.24, 'metal', { colour: WHITE, sides: 6 }); }
    }
  });
  TOWERS.forEach(([x, z], k) => {
    const next = TOWERS[Math.min(3, k + 1)], last = TOWERS[Math.max(0, k - 1)], yaw = 0; f.begin(x, z, yaw, 920 + k); const R = 5.6, TOP = 28;
    f.walls(oval(0, 0, R, R, 32), 0, TOP, 'hall', { bay: 1.1, floor: 2.33 }); f.lid(oval(0, 0, R, R, 32), TOP, 'roof');
    for (const y of [EAVE, 14.2, 21.2, TOP - 0.1]) { f.walls(oval(0, 0, R + 0.14, R + 0.14, 32), y, y + 0.32, 'metal', { colour: WHITE }); f.lid(oval(0, 0, R + 0.14, R + 0.14, 32), y + 0.32, 'metal', { colour: WHITE }); f.lid(oval(0, 0, R + 0.14, R + 0.14, 32), y, 'metal', { colour: WHITE, up: false }); }
    // The crown: rings on slender posts, open to the sky.
    const ring = (y, r, thick) => { const M = 24; for (let i = 0; i < M; i++) { const a = i / M * Math.PI * 2, b = (i + 1) / M * Math.PI * 2; f.rod([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], thick, thick, 'metal', { colour: WHITE, sides: 6 }); } };
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; f.post(Math.cos(a) * (R - 0.1), Math.sin(a) * (R - 0.1), 0.09, TOP, TOP + 6.4, 'metal', { colour: WHITE, sides: 6 }); }
    for (const [y, r] of [[1.5, R + 0.22], [3.1, R + 0.22], [4.7, R + 0.22], [6.3, R + 0.22]]) ring(TOP + y, r, 0.17);
    f.box(-2.3, TOP, -2.3, 2.3, TOP + 2.6, 2.3, 'louvre', { floor: 0.35, top: 'roof' });
    // The fin behind it, highest at the tower, five metres either side.
    const N = 12, HALF = 4.9, x0 = 1.5, x1 = 13.5, high = (t) => 11.6 + (22.6 - 11.6) * Math.cos(t * Math.PI / 2), run = (t) => x0 + (x1 - x0) * Math.sin(t * Math.PI / 2);
    const rows = []; for (let i = 0; i <= N; i++) { const t = i / N; rows.push([[run(t), high(t), HALF], [run(t), high(t), -HALF]]); }
    f.skin([...rows].reverse().map((r) => r.slice().reverse()), 'ribs25', { colour: METAL, both: true });
    for (const e of [1, -1]) for (let i = 0; i < N; i++) { const a = [run(i / N), high(i / N)], b = [run((i + 1) / N), high((i + 1) / N)], q = [[a[0], 0, e * HALF], [b[0], 0, e * HALF], [b[0], b[1], e * HALF], [a[0], a[1], e * HALF]]; f.sheet(...(e > 0 ? q : [q[1], q[0], q[3], q[2]]), 'hall', { bay: 1.35, floor: 2.33 }); f.rod([a[0], a[1], e * (HALF + 0.1)], [b[0], b[1], e * (HALF + 0.1)], 0.26, 0.26, 'metal', { colour: WHITE, sides: 6 }); }
  });
}
