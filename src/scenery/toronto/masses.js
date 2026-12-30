/**
 * The buildings of Exhibition Place, wall for wall on their real plans. The
 * ones people know have a hand of their own here or in gates.js, hall.js and
 * stadium.js; the rest are dressed by what the map says they are made of.
 */
import { inset, outline } from '../city/fabric.js';
import { makeRandom } from '../rng.js';
import { bounds } from './plan.js';
import { STADIUM } from './stadium.js';

const { oval } = outline;
// By the map's own numbers.
export const ID = { gates: '22952678', automotive: '28938494', enercare: '227711309', hotel: '367536575', living: '149476927', queen: '34530513', food: '34530514', horse: '149476923', coliseum: '227711310', harbour: '170349002', liberty: '76536505', round: '189151243', low: '150432299', event: '34530523', barracks: '34530532', press: '43804604', bandshell: '77477141', theatre: '149476922', pods: '149476928', dome: '188989522' };
const TAN = 0xf0dcb4, CREAM = 0xf6eddc;

const local = (m) => m.poly.map(([x, z]) => [x - m.at.x, z - m.at.z]);
/** The wall round a flat roof, and things on it. */
function rooftop(f, r, poly, y, { edge = 0.7, look = 'plaster', colour = 0xffffff, boxes = 3 } = {}) {
  if (edge) f.parapet(poly, y, edge, 0.35, look, { colour }); f.lid(inset(poly, edge ? 0.3 : 0), y + 0.02, 'roof', { colour: 0xffffff });
  const b = bounds(poly); if (Math.min(b.w, b.d) < 14) return;
  for (let k = 0; k < boxes; k++) { const x = b.x + (r() - 0.5) * b.w * 0.55, z = b.z + (r() - 0.5) * b.d * 0.55, w = 1.6 + r() * 3.4, d = 1.4 + r() * 2.6, h = 1.1 + r() * 1.9; f.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r() < 0.5 ? 'louvre' : 'metal', { colour: 0xb9bdbb, floor: 0.3, top: 'roof' }); }
}

/** One barrel or hipped roof over an outline that is more or less a box, its ridge along the longer side. */
function vault(f, poly, y, rise, look, colour) {
  const b = bounds(poly), long = b.d > b.w, N = 10, rows = []; for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1, h = y + rise * Math.sqrt(Math.max(0, 1 - t * t * 0.92)) - rise * 0.28; rows.push(long ? [[b.x + t * b.w / 2, h, b.z1], [b.x + t * b.w / 2, h, b.z0]] : [[b.x0, h, b.z + t * b.d / 2], [b.x1, h, b.z + t * b.d / 2]]); }
  f.skin(long ? rows : rows.reverse(), look, { colour });
  for (const e of [0, 1]) for (let i = 0; i < N; i++) { const p = rows[i][e], q = rows[i + 1][e], foot = (v) => [v[0], y - 0.4, v[2]]; f.sheet(foot(p), foot(q), q, p, 'plaster', { colour: 0xcfcabd, both: true }); }
}

export function buildMasses(f, far, plan) {
  const skip = new Set([ID.gates, ID.dome, ...STADIUM]);
  for (const m of plan.masses) {
    if (m.outline || skip.has(m.id) || skip.has(m.home)) continue; const near = plan.near(m.at.x, m.at.z) < 190 + Math.max(m.at.w, m.at.d) / 2, fab = near ? f : far, r = makeRandom(`mass ${m.id}`);
    if (m.home === ID.enercare && /^95804725[1-9]$|^95804726[1-4]$/.test(m.id)) continue;        // hall.js
    fab.begin(m.at.x + (m.home === ID.harbour || m.home === ID.low ? -9 : 0), m.at.z, 0, +m.id % 4000); const p = local(m), house = BY[m.home] ?? BY[m.id]; (house ?? plain)(fab, r, m, p, near);
  }
}

const size = (m) => m.at.w * m.at.d;
function plain(f, r, m, p) {
  const small = size(m) < 130, high = m.high || (small ? 3.6 : m.kind === 'house' || m.kind === 'detached' || m.kind === 'semidetached_house' ? 8.6 : 7.4), low = m.low, stuff = `${m.material} ${m.colour}`;
  if (m.kind === 'roof' || (m.kind === 'yes' && m.low > 3 && small)) {
    // A canopy: posts and a slab.
    const y = high; f.lid(p, y - 0.35, 'metal', { colour: 0xdfe1df, up: false }); f.walls(p, y - 0.35, y, 'metal', { colour: 0xdfe1df }); if (m.roof === 'round') vault(f, p, y, 1.4, 'metal', 0xe3e5e2); else f.lid(p, y, 'metal', { colour: 0xe3e5e2 });
    const b = bounds(p), long = b.w > b.d, n = Math.max(1, Math.round(Math.max(b.w, b.d) / 7)); for (let i = 0; i <= n; i++) for (const e of [-1, 1]) { const u = -0.5 + i / n; f.post(long ? b.x + u * (b.w - 1) : b.x + e * (b.w / 2 - 0.5), long ? b.z + e * (b.d / 2 - 0.5) : b.z + u * (b.d - 1), 0.09, 0, y - 0.35, 'metal', { colour: 0xc9cccb, sides: 8 }); }
    return;
  }
  let look = 'render', colour = [0xe9e2d2, 0xd9cfbd, 0xefece4, 0xcfd4d2][Math.floor(r() * 4)], bay = 4, floor = 3.6;
  if (/glass/.test(stuff)) { look = m.high > 24 ? 'blue' : 'hall'; colour = 0xffffff; bay = 1.6; }
  else if (/brick/.test(stuff) && high > 40) { look = 'balcony'; colour = /beige/.test(stuff) ? 0xf0e0cc : 0xd8b8a4; bay = 3.6; floor = 2.9; }
  else if (/brick/.test(stuff)) { look = /daa520|beige/.test(stuff) ? 'sash' : 'brick'; colour = /beige/.test(stuff) ? 0xe9d6bd : 0xffffff; bay = 5; floor = high > 7 && look === 'sash' ? 5 : 3.7; }
  else if (/stone|concrete/.test(stuff)) { look = 'stone'; colour = CREAM; }
  else if (m.kind === 'house' || m.kind === 'detached' || m.kind === 'semidetached_house' || (m.at.z > 300 && r() < 0.3) || m.at.x > 380) { look = 'brick'; colour = [0xffffff, 0xe6c8b4, 0xcfae9c, 0xf2ddc6][Math.floor(r() * 4)]; bay = 3.4; floor = 3.2; }
  else if (m.kind === 'apartments' || high > 30) { look = ['balcony', 'terrace', 'ribbon', 'green'][Math.floor(r() * 4)]; colour = 0xffffff; bay = look === 'green' ? 1.6 : 3.4; floor = 3; }
  else if (m.kind === 'shed' || small) look = 'plaster';
  f.walls(p, low, high, look, { bay, floor, colour, pier: look === 'brick' || look === 'render' ? 0.6 : 0, end: colour, endLook: look === 'brick' ? 'bricks' : 'plaster' });
  if (m.roof === 'round') vault(f, p, high, m.rise || 1.5, 'ribs25', 0xe3e4e0); else rooftop(f, r, p, high, { look: look === 'brick' ? 'bricks' : 'plaster', colour: look === 'brick' ? colour : 0xe6e2d8 });
}

/** The flats that stand round the Gates' end of the straight: ribs of pale precast, and glass between them. */
function flats(f, r, m, p, { ribs = false, green = false } = {}) {
  const podium = m.high < 60, high = m.high, look = podium ? 'stone' : ribs ? 'condo' : green ? 'curve' : 'condo';
  f.walls(p, m.low, high - (podium ? 0 : 3.2), look, { bay: ribs ? 3.1 : 2.9, floor: 2.95, colour: ribs ? 0xf3e8d4 : 0xffffff, pier: ribs ? 0.4 : 0 });
  if (podium) { rooftop(f, r, p, high); return; }
  const top = inset(p, 1.1); f.lid(p, high - 3.2, 'roof'); f.walls(top, high - 3.2, high + 1.6, ribs ? 'ribs' : 'louvre', { bay: 2, floor: 1.2, colour: ribs ? 0xf3e8d4 : 0xe4e6e4 }); f.lid(top, high + 1.6, 'roof');
}

const BY = {
  [ID.liberty](f, r, m, p) { flats(f, r, m, p, { ribs: true }); },
  [ID.harbour](f, r, m, p) { flats(f, r, m, p, { green: true }); },
  [ID.round](f, r, m, p) { flats(f, r, m, p, { ribs: true }); },
  [ID.low](f, r, m, p) { flats(f, r, m, p, { green: true }); },
  /** The Automotive Building, 1929: stone, a run of tall bronze windows between pilasters, a porch in the middle of each long side. */
  [ID.automotive](f, r, m, p) {
    const main = size(m) > 2500, inner = m.low > 5;
    if (inner) { f.walls(p, 10, 13.2, 'sash', { bay: 5, floor: 3.2, colour: TAN }); f.lid(p, 13.2, 'roof'); return; }
    if (main) {
      const top = 11.4; f.walls(p, 0, 1.1, 'ashlar', { colour: 0xe9dfcd }); f.walls(p, 1.1, top - 1.6, 'pavilion', { bay: 5.4, floor: top - 2.7, pier: 1.6, end: 0xffffff, endLook: 'ashlar', colour: 0xffffff });
      for (const [a, b, out] of [[top - 1.6, top - 0.75, 0], [top - 0.75, top - 0.45, 0.35], [top - 0.45, top + 0.35, 0.02]]) { const q = inset(p, -out); f.walls(q, a, b, out > 0.1 ? 'plaster' : 'ashlar', { colour: 0xf3e9d7 }); if (out > 0.1) { f.lid(q, b, 'plaster', { colour: 0xe9dfcd }); f.lid(q, a, 'plaster', { colour: 0xcfc4b0, up: false }); } }
      rooftop(f, r, p, top, { edge: 0, boxes: 0 }); return;
    }
    const high = m.high < 9 ? 12.4 : 14; f.walls(p, m.low > 5 ? high - 3 : 0, high - 0.5, 'ashlar', { colour: 0xffffff }); f.walls(inset(p, -0.25), high - 0.5, high, 'plaster', { colour: 0xf3e9d7 }); f.lid(inset(p, -0.25), high, 'roof'); f.lid(inset(p, -0.25), high - 0.5, 'plaster', { colour: 0xcfc4b0, up: false });
  },

  /** What is not the glass front of the Enercare Centre: tan brick halls under low curved roofs, and stone at the east end. */
  [ID.enercare](f, r, m, p) {
    if (m.id === '958047273') { f.walls(p, 0, 15.5, 'bricks', { colour: 0xf6e3bd }); vault(f, p, 15.5, 4.5, 'ribs25', 0xdadcd8); return; }
    if (m.id === '958047260') { f.walls(p, 0, 15.2, 'bricks', { colour: 0xf6e3bd }); f.lid(p, 15.2, 'roof'); return; }
    if (m.id === '958047272') { f.walls(p, 0, 14, 'hall', { bay: 1.5, floor: 2.33 }); vault(f, p, 14, 2.6, 'ribs25', 0xdadcd8); return; }
    if (m.id === '958047267') { f.walls(p, 0, 5.4, 'bricks', { colour: 0xf6e3bd }); f.lid(p, 5.4, 'roof'); f.box(-14, 5.4, -14, 15, 10.4, 16, 'ribs25', { colour: 0x7d868b, top: 'roof' }); return; }
    if (/concrete/.test(m.material)) { const high = m.high + 1.5; f.walls(p, 0, 1, 'ashlar', { colour: 0xe9dfcd }); f.walls(p, 1, high - 1.4, size(m) > 900 ? 'pavilion' : 'ashlar', { bay: 5, floor: high - 2.4, pier: 1.5, end: 0xffffff, endLook: 'ashlar', colour: 0xffffff }); f.walls(inset(p, -0.2), high - 1.4, high, 'plaster', { colour: 0xf3e9d7 }); f.lid(inset(p, -0.2), high, 'roof'); f.lid(inset(p, -0.2), high - 1.4, 'plaster', { colour: 0xcfc4b0, up: false }); return; }
    const high = Math.max(6, m.high || 9); f.walls(p, 0, high, size(m) > 1500 ? 'sash' : 'bricks', { bay: 6, floor: high, colour: size(m) > 1500 ? 0xffffff : 0xf6e3bd }); rooftop(f, r, p, high, { colour: 0xe5d5b5 });
  },

  /** Hotel X: thirty floors, pale panels between corners of blue glass, and a dark box of a crown. */
  [ID.hotel](f, r, m, p) {
    const big = m.high > 90;
    if (!big) { const high = m.high || 9, glass = /glass/.test(m.material) || m.high > 20; f.walls(p, m.low, high, glass ? 'blue' : 'ribbon', { bay: glass ? 1.6 : 3.2, floor: 3.6, colour: glass ? 0xffffff : 0xe6e0d2 }); rooftop(f, r, p, high, { colour: 0xd8d3c6, boxes: 2 }); return; }
    const top = 104, q = inset(p, 0.5); f.walls(q, 0, top, 'suites', { bay: 3.3, floor: 3.35, colour: 0xffffff }); f.lid(q, top, 'roof');
    // Glass bays that wrap the corners, a little proud of the panels.
    const n = q.length; for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v); if (lu < 6 || lv < 6 || Math.abs((u[0] * v[0] + u[1] * v[1]) / lu / lv) > 0.8) continue; const s = Math.min(6.8, lu * 0.3) / lu, t = Math.min(6.8, lv * 0.3) / lv, bay = [[b[0] + u[0] * s, b[1] + u[1] * s], b, [b[0] + v[0] * t, b[1] + v[1] * t], [b[0] + u[0] * s + v[0] * t, b[1] + u[1] * s + v[1] * t]]; for (const [y0, y1, out] of [[14, 58, 0.9], [61.4, top - 3.4, 0.9]]) { const g = inset(bay, -out); f.walls(g, y0, y1, 'blue', { bay: 1.65, floor: 3.35 }); f.lid(g, y1, 'roof'); f.lid(g, y0, 'plaster', { colour: 0xb9bcba, up: false }); } }
    f.walls(inset(q, 1.6), top, top + 7, 'smoke', { bay: 1.65, floor: 3.5 }); f.walls(inset(q, -0.6), top + 7, top + 7.8, 'metal', { colour: 0x4b5257 }); f.lid(inset(q, -0.6), top + 7.8, 'roof'); f.lid(inset(q, -0.6), top + 7, 'metal', { colour: 0x4b5257, up: false }); const b = bounds(q); f.box(b.x - b.w * 0.24, top + 7.8, b.z - b.d * 0.2, b.x + b.w * 0.2, top + 14, b.z + b.d * 0.22, 'metal', { colour: 0x3b4247, top: 'roof' });
  },

  /** The Better Living Centre, 1962: long flat slabs, blue-white panels, a dark band of glass. */
  [ID.living](f, r, m, p) {
    const main = size(m) > 6000, high = main ? 11.6 : 6.4; f.walls(p, 0, main ? 3.6 : high - 1, main ? 'doors' : 'smoke', { bay: 3.2, floor: main ? 3.6 : high - 1, colour: 0xe8ebea }); if (main) f.walls(p, 3.6, high - 0.9, 'concrete', { colour: 0xfdf8ec });
    const q = inset(p, -0.7); f.walls(q, high - (main ? 0.9 : 1), high, 'metal', { colour: 0xe9ebe8 }); f.lid(q, high - (main ? 0.9 : 1), 'plaster', { colour: 0xc9ccca, up: false }); rooftop(f, r, q, high, { edge: 0, boxes: main ? 8 : 0 });
    if (main) { const b = bounds(p), n = 16; for (let i = 0; i <= n; i++) f.box(b.x1 - 0.1, 0, b.z0 + b.d * i / n - 0.22, b.x1 + 0.55, high - 0.9, b.z0 + b.d * i / n + 0.22, 'plaster', { colour: 0xeceae2 }); }
  },
  [ID.queen](f, r, m, p) {
    if (/dome/.test(m.roof)) { f.walls(p, 0, 6.4, 'hall', { bay: 1.4, floor: 3.2 }); const b = bounds(p), R = b.w / 2, rows = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; rows.push(oval(b.x, b.z, R * 1.08 * Math.cos(a) + 0.02, R * 1.08 * Math.cos(a) + 0.02, 24)); } for (let i = 0; i < 6; i++) f.walls(rows[i], 6.4 + 3 * Math.sin(i / 6 * Math.PI / 2), 6.4 + 3 * Math.sin((i + 1) / 6 * Math.PI / 2), 'metal', { to: rows[i + 1], colour: 0xdfe3df }); return; }
    const high = size(m) > 6000 ? 11 : size(m) > 2500 ? 9.4 : 5; f.walls(p, 0, 3.2, 'doors', { bay: 3, floor: 3.2, colour: 0xf0eee6 }); f.walls(p, 3.2, high, 'concrete', { colour: 0xf6efe2 }); if (high > 6) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 6); if (n < 3) continue; const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; for (let k = 0; k <= n; k++) { const x = a[0] + ux * l * k / n, z = a[1] + uz * l * k / n; f.post(x, z, 0.42, 3.1, high, 'plaster', { colour: 0xece5d6, sides: 4 }); } } const q = inset(p, -0.5); f.walls(q, high, high + 0.7, 'metal', { colour: 0x7f9aa0 }); f.lid(q, high, 'plaster', { colour: 0xcfccc2, up: false }); rooftop(f, r, q, high + 0.7, { edge: 0, boxes: 6 });
  },
  /** The Food Building, 1954: glazed tile and a long clerestory. */
  [ID.food](f, r, m, p) {
    const high = 10.2; f.walls(p, 0, 3.8, 'doors', { bay: 3.4, floor: 3.8, colour: 0xf4f1e8, pier: 2, end: 0xe9e4d6 }); f.walls(p, 3.8, 7.6, 'ashlar', { colour: 0xe3eef0 }); f.walls(p, 7.6, high - 0.7, 'ribbon', { bay: 1.7, floor: high - 8.3, colour: 0xf4f1e8 }); const q = inset(p, -0.9); f.walls(q, high - 0.7, high, 'metal', { colour: 0xe4e2d9 }); f.lid(q, high - 0.7, 'plaster', { colour: 0xcfccc2, up: false }); rooftop(f, r, q, high, { edge: 0, boxes: 7 });
    f.lid(inset(p, -2.6), 3.75, 'plaster', { colour: 0xdedbd0, up: false }); f.walls(inset(p, -2.6), 3.75, 4.05, 'metal', { colour: 0xb9452f }); f.lid(inset(p, -2.6), 4.05, 'roof');
  },
  /** The Horse Palace, 1931: buff brick and stone, factory sash in bays, a stepped parapet over the doors. */
  [ID.horse](f, r, m, p) {
    const high = 12.4; f.walls(p, 0, 1.2, 'ashlar', { colour: 0xe9dfcd }); f.walls(p, 1.2, high, 'sash', { bay: 6.1, floor: 5.6, pier: 2.4, endLook: 'bricks', end: 0xf6e3bd, colour: 0xffffff }); for (const y of [6.6, high]) { const q = inset(p, -0.12); f.walls(q, y, y + 0.42, 'plaster', { colour: 0xe2d8c2 }); f.lid(q, y + 0.42, 'plaster', { colour: 0xe2d8c2 }); f.lid(q, y, 'plaster', { colour: 0xb9ae98, up: false }); }
    rooftop(f, r, p, high + 0.42, { edge: 1.1, look: 'bricks', colour: 0xf6e3bd, boxes: 6 }); const b = bounds(p); f.box(b.x - b.w * 0.36, high, b.z - b.d * 0.3, b.x + b.w * 0.36, high + 3.6, b.z + b.d * 0.3, 'sash', { bay: 5, floor: 3.6, top: 'roof' });
  },
  [ID.coliseum](f, r, m, p) {
    const high = m.high || 9; if (m.roof === 'round') { f.walls(p, 0, high - 1, 'bricks', { colour: 0xf6e3bd }); vault(f, p, high - 1, 6.5, 'ribs25', 0xd5d8d4); return; }
    if (/copper/.test(m.material)) { f.walls(p, 0, high, 'bricks', { colour: 0xf6e3bd }); f.lid(p, high, 'metal', { colour: 0x6fa38e }); return; }
    f.walls(p, m.low, high, size(m) > 600 ? 'sash' : 'bricks', { bay: 6, floor: Math.max(4, high / 2), pier: 1.5, endLook: 'bricks', end: 0xf6e3bd, colour: size(m) > 600 ? 0xffffff : 0xf6e3bd }); rooftop(f, r, p, high, { edge: 0.8, look: 'bricks', colour: 0xe6d3ad });
  },
  /** The old Horticulture Building, 1907: red brick, green roofs, white domes at the corners and a glass one over the middle. */
  [ID.event](f, r, m, p) {
    const b = bounds(p), white = /white/.test(m.colour), round = m.poly.length > 12 && Math.abs(b.w - b.d) < 3;
    if (m.roof === 'dome' || (white && round && m.low > 5)) { const R = b.w / 2, y = m.low, rise = m.roof === 'dome' ? 8.5 : 3.2, N = 7, at = (i) => { const a = i / N * Math.PI / 2, k = Math.cos(a) * R * 1.03 + 0.05; return oval(b.x, b.z, k, k, 20); }; if (m.roof !== 'dome') { f.walls(oval(b.x, b.z, R, R, 20), y - 0.5, y + 1.2, 'plaster', { colour: 0xf2eee4 }); } for (let i = 0; i < N; i++) f.walls(at(i), y + (m.roof === 'dome' ? 0 : 1.2) + rise * Math.sin(i / N * Math.PI / 2), y + (m.roof === 'dome' ? 0 : 1.2) + rise * Math.sin((i + 1) / N * Math.PI / 2), m.roof === 'dome' ? 'hall' : 'metal', { to: at(i + 1), colour: 0xf4f2ec, bay: 1.2, floor: 1.4 }); f.post(b.x, b.z, 0.08, y + rise, y + rise + 4, 'metal', { colour: 0xe6e7e4, sides: 6, foot: 0.3 }); return; }
    if (white) { f.walls(p, m.low, m.high, 'plaster', { colour: 0xf2eee4 }); f.lid(p, m.high, 'plaster', { colour: 0xe6e2d8 }); return; }
    const brick = /brick/.test(m.material) || !m.rise, high = m.rise ? 7 : 6.4;
    f.walls(p, 0, high, 'brick', { bay: 3.6, floor: high, colour: 0xf0b7a0, pier: 0.8, endLook: 'bricks', end: 0xf0b7a0 }); f.walls(inset(p, -0.2), high, high + 0.45, 'plaster', { colour: 0xf2eee4 }); f.lid(inset(p, -0.2), high, 'plaster', { colour: 0xcfcabd, up: false });
    if (m.rise && m.fall !== null) { // one slope of a green roof
      const dx = Math.sin(m.fall), dz = Math.cos(m.fall), t = p.map(([x, z]) => x * dx + z * dz), lo = Math.min(...t), hi = Math.max(...t); f.lid(inset(p, -0.3), (x, z) => high + 0.45 + 3.4 * (hi - x * dx - z * dz) / (hi - lo), 'tiles', { colour: 0x5f8a72 });
    } else f.lid(inset(p, -0.2), high + 0.45, brick ? 'metal' : 'roof', { colour: 0x7a9c86 });
  },
  /** Stanley Barracks, 1841: grey limestone, three floors, chimneys. */
  [ID.barracks](f, r, m, p) { const b = bounds(p); f.walls(p, 0, 9.6, 'stone', { bay: 3.6, floor: 3.2, colour: 0xe8e2d4, pier: 0.8, endLook: 'ashlar', end: 0xe8e2d4 }); if (b.w > b.d) f.gable(b.x0 + 0.6, b.z0 + 0.6, b.x1 - 0.6, b.z1 - 0.6, 9.4, 13.2, { colour: 0x6d6a66, board: 0xcfcabd, wall: 'ashlar', wallColour: 0xe8e2d4 }); else { const rows = []; for (const [x, y] of [[b.x0 - 0.3, 9.4], [b.x, 13], [b.x1 + 0.3, 9.4]]) rows.push([[x, y, b.z1 - 0.4], [x, y, b.z0 + 0.4]]); f.skin(rows, 'tiles', { colour: 0x6d6a66, both: true }); for (const e of [b.z0 + 0.4, b.z1 - 0.4]) f.sheet([b.x0, 9.4, e], [b.x1, 9.4, e], [b.x + 0.01, 13, e], [b.x, 13, e], 'ashlar', { colour: 0xe8e2d4, both: true }); } for (const t of [0.1, 0.36, 0.64, 0.9]) f.box(b.x0 + b.w * (b.w > b.d ? t : 0.5) - 0.55, 9, b.z0 + b.d * (b.w > b.d ? 0.5 : t) - 0.55, b.x0 + b.w * (b.w > b.d ? t : 0.5) + 0.55, 15, b.z0 + b.d * (b.w > b.d ? 0.5 : t) + 0.55, 'ashlar', { colour: 0xe8e2d4 }); },
  [ID.press](f, r, m, p) { f.walls(p, 0, 8.6, 'brick', { bay: 3, floor: 4.3, colour: 0xf4dcc0, pier: 0.7, endLook: 'bricks', end: 0xf4dcc0 }); const q = inset(p, -0.55); f.walls(q, 8.6, 9.2, 'plaster', { colour: 0xf2eee4 }); f.lid(q, 8.6, 'plaster', { colour: 0xcfcabd, up: false }); const b = bounds(p); f.walls(q, 9.2, 12.2, 'tiles', { to: q.map(([x, z]) => [b.x + (x - b.x) * 0.45, b.z + (z - b.z) * 0.3]), colour: 0x5d7f72 }); f.lid(q.map(([x, z]) => [b.x + (x - b.x) * 0.45, b.z + (z - b.z) * 0.3]), 12.2, 'metal', { colour: 0x5d7f72 }); },
  /** The amphitheatre across the channel: white canopies in tiers. */
  [ID.theatre](f, r, m, p) { const high = m.high || 14; if (m.kind === 'roof') { f.lid(p, high - 0.5, 'metal', { colour: 0xe7e9e7, up: false }); f.walls(p, high - 0.5, high + 0.6, 'metal', { colour: 0xf4f5f3 }); f.lid(p, high + 0.6, 'metal', { colour: 0xf4f5f3 }); return; } f.walls(p, 0, high, 'concrete', { colour: 0xfdfaf2 }); rooftop(f, r, p, high, {}); },
  /** Ontario Place's pods, 1971: white boxes of three floors hung over the lagoon from four masts each. */
  [ID.pods](f, r, m, p) {
    const pod = m.at.w > 20 && m.at.w < 40 && m.at.d > 20 && m.at.d < 40;
    if (!pod) { f.lid(p, 7.4, 'metal', { colour: 0xdde0dd, up: false }); f.walls(p, 7.4, 10.4, 'smoke', { bay: 2, floor: 3 }); f.lid(p, 10.4, 'metal', { colour: 0xeceeec }); return; }
    const b = bounds(p); f.walls(p, 10.6, 13.2, 'metal', { colour: 0xf0f1ee }); f.walls(inset(p, 0.4), 13.2, 16.4, 'smoke', { bay: 1.6, floor: 3.2 }); f.walls(p, 16.4, 18.6, 'metal', { colour: 0xf0f1ee }); f.lid(p, 18.6, 'roof'); f.lid(p, 10.6, 'metal', { colour: 0xc9ccca, up: false }); f.lid(p, 16.4, 'metal', { colour: 0xc9ccca, up: false }); f.lid(p, 13.2, 'metal', { colour: 0xe3e5e2 });
    for (const [ex, ez] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = b.x + ex * 4.6, z = b.z + ez * 4.6; f.post(x, z, 0.45, -3, 33, 'metal', { colour: 0xf0f1ee, sides: 8, cap: true }); f.rod([x, 32.6, z], [b.x + ex * b.w * 0.27, 18.6, b.z + ez * b.d * 0.27], 0.07, 0.07, 'metal', { colour: 0xe3e5e2, sides: 4 }); f.rod([x, 32.6, z], [b.x + ex * b.w * 0.42, 18.6, b.z + ez * 4], 0.06, 0.06, 'metal', { colour: 0xe3e5e2, sides: 4 }); f.rod([x, 32.6, z], [b.x + ex * 4, 18.6, b.z + ez * b.d * 0.42], 0.06, 0.06, 'metal', { colour: 0xe3e5e2, sides: 4 }); } },
  [ID.bandshell](f, r, m, p) { const b = bounds(p), N = 10; f.walls(p, 0, 5, 'plaster', { colour: 0xf4f1ea }); f.lid(p, 5, 'roof'); for (let k = 0; k < 5; k++) { const R = 9.5 - k * 1.25, z = b.z + 3 - k * 1.7, arc = (t, rr) => [b.x + Math.cos(t) * rr, Math.sin(t) * rr * 1.05, 0]; for (let i = 0; i < N; i++) { const a = Math.PI * i / N, c = Math.PI * (i + 1) / N, p0 = arc(a, R), p1 = arc(c, R), q0 = arc(a, R - 1.25), q1 = arc(c, R - 1.25); f.sheet([p0[0], p0[1], z], [p1[0], p1[1], z], [q1[0], q1[1], z], [q0[0], q0[1], z], 'plaster', { colour: 0xf6f4ee, both: true }); f.sheet([p0[0], p0[1], z], [p1[0], p1[1], z], [p1[0], p1[1], z - 1.7], [p0[0], p0[1], z - 1.7], 'plaster', { colour: 0xe9e6dd, both: true }); } } },
};
