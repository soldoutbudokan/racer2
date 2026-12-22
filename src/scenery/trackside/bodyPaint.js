/**
 * What is painted on the bodies of parked vehicles (bodies.js): one sheet for
 * all kinds. Each has a strip that runs from the middle of its nose, round the
 * corner and down its side, to the middle of its tail, and a second one over
 * the top; left and right share them.
 *
 * Two pictures: in rgb what has a colour of its own (glass, rubber, plastic,
 * lamps) and in alpha how brightly the paint shines through, which takes the
 * colour the vehicle was ordered in, so that neither bleeds into the other
 * where they meet; and beside it how rough each is.
 */
import * as THREE from 'three';
import { KINDS, linesOf } from './bodies.js';
import { makeRandom } from '../rng.js';

const SIZE = 1024, PAINT = 0.26, TRIM = 0.52, GLASS = 0.06, EDGE = 4;
// Where a kind's two strips lie, in pixels: left, top, width, height; and how high the first one's lower and upper edge are, in metres.
const PLACE = {
  hatch: { wall: [4, 4, 504, 120, 0.13, 1.46], lid: [4, 132, 504, 44] }, saloon: { wall: [4, 184, 504, 120, 0.13, 1.44], lid: [4, 312, 504, 44] }, estate: { wall: [4, 364, 504, 120, 0.13, 1.46], lid: [4, 492, 504, 44] },
  tall: { wall: [4, 544, 504, 126, 0.2, 1.64], lid: [4, 678, 504, 44] }, van: { wall: [4, 730, 504, 142, 0.17, 1.92], lid: [4, 880, 504, 48] },
  camper: { wall: [516, 4, 504, 142, 0.17, 1.92], lid: [516, 154, 504, 48] }, cab: { wall: [516, 210, 504, 142, 0.17, 1.92], lid: [516, 360, 504, 48] },
  motorhome: { wall: [516, 416, 504, 156, 0.36, 2.98], lid: [516, 580, 504, 36] }, caravan: { wall: [516, 624, 504, 146, 0.34, 2.56], lid: [516, 778, 504, 72] },
};
const WHEELS = [512, 858, 126];            // four faces side by side
const SWATCH = { dark: [40, 960], coat: [80, 960], white: [120, 960] };

/** Three pictures drawn with one pen: colours, bare paint, and how rough. */
function easel() {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c.getContext('2d', { willReadFrequently: true }); }, ink = make(), coat = make(), rough = make(), all = [ink, coat, rough];
  const grey = (v) => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})`; };
  const trace = (g, p, round) => {
    g.beginPath(); if (!round) { p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); return; }
    const n = p.length, last = p[n - 1]; g.moveTo((last[0] + p[0][0]) / 2, (last[1] + p[0][1]) / 2); for (let i = 0; i < n; i++) { const b = p[(i + 1) % n]; g.arcTo(p[i][0], p[i][1], (p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2, round); g.lineTo((p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2); }
  };
  // Paint is black in the first picture and its own brightness in the second; everything else the other way round. Without a `what`, a shadow on whatever is there.
  const both = (colour, what, alpha, draw) => { for (const [g, style] of [[ink, what === PAINT ? '#000000' : colour], [coat, what === PAINT ? colour : '#000000'], [rough, what === null ? null : grey(what)]]) { if (!style) continue; g.globalAlpha = alpha; g.fillStyle = g.strokeStyle = style; draw(g); g.globalAlpha = 1; } };
  return {
    all,
    fill: (p, colour, what = TRIM, { round = 0, alpha = 1 } = {}) => both(colour, what, alpha, (g) => { trace(g, p, round); g.closePath(); g.fill(); }),
    line: (p, width, colour, what = null, { alpha = 1, closed = false, round = 0 } = {}) => both(colour, what, alpha, (g) => { g.lineWidth = width; g.lineJoin = 'round'; trace(g, p, round); if (closed) g.closePath(); g.stroke(); }),
    dot: ([x, y], rx, ry, colour, what = TRIM, alpha = 1) => both(colour, what, alpha, (g) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }),
    /** Shadow or dirt over a box, thickening down it as `stops` say. */
    fade: ([x, y, w, h], stops, colour = '0,0,0') => { for (const [g, c] of [[ink, colour], [coat, '0,0,0']]) { const t = g.createLinearGradient(0, y, 0, y + h); for (const [k, a] of stops) t.addColorStop(k, `rgba(${c},${a})`); g.fillStyle = t; g.fillRect(x, y, w, h); } },
    /** A strip's middle is where its mirror image begins: carry the picture on past it. */
    mirror: ([x, y, w, h], down) => { for (const g of all) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); if (down) { g.translate(0, y * 2); g.scale(1, -1); g.drawImage(g.canvas, x, y, w, EDGE, x, y, w, EDGE); } else { for (const at of [x, x + w]) { g.save(); g.translate(at * 2, 0); g.scale(-1, 1); const from = at === x ? x : x + w - EDGE; g.drawImage(g.canvas, from, y, EDGE, h, from, y, EDGE, h); g.restore(); } } g.restore(); } },
  };
}

/** Ways to say where on a kind's strips a thing goes: `S(z, y)` on its side, `F(x, y)` its nose, `B(x, y)` its tail, `T(z, x)` on top. All give pixels. */
function placeOf(name, K) {
  const L = linesOf(K), { wall: [x0, y0, w, h, low, high], lid: [a0, b0, a, b] } = PLACE[name], px = w / L.long, py = h / (high - low);
  const wall = (s, y) => [x0 + s * px, y0 + (high - y) * py], lid = (t, x) => [a0 + t / L.over * a, b0 + x / K.half * (b - 2)];
  return { K, L, px, py, wall, lid, box: PLACE[name].wall, top: PLACE[name].lid, S: (z, y) => wall(L.side(z), y), F: (x, y) => wall(L.front(x), y), B: (x, y) => wall(L.back(x), y), T: (z, x) => lid(L.top(z), x) };
}
/** Points along a line of the body, from one place to another. */
const along = (a, b, to, n = 14) => Array.from({ length: n + 1 }, (_, i) => to(a + (b - a) * i / n));

/** Bare paint, darker toward the ground, with the road's dirt low down. */
function primer(e, { box, top, wall, K }, colour = '#ffffff', what = PAINT) {
  for (const [x, y, w, h] of [box, top]) e.fill([[x - 4, y - 4], [x + w + 4, y - 4], [x + w + 4, y + h + 4], [x - 4, y + h + 4]], colour, what);
  const [, a] = wall(0, K.low + 0.42), [, b] = wall(0, K.low), foot = [box[0] - 4, a, box[2] + 8, b - a + 6]; e.fade(foot, [[0, 0], [1, 0.34]]); e.fade(foot, [[0, 0], [0.5, 0.03], [1, 0.16]], '104,88,66');
}

/** A side window between two pillars: `[foot ahead, head ahead, foot behind, head behind]` along the car. */
function pane(e, p, [a, A, b, B], { seat = [], round = 3, light = '#3b4543' } = {}) {
  const { L, S } = p, foot = (z) => S(z, L.waist(z) + 0.02), head = (z) => S(z, L.roofY(z) - 0.05), edge = [...along(b, a, foot), ...along(A, B, head)];
  e.line(edge, 4.2, '#0b0b0c', TRIM, { closed: true }); e.fill(edge, '#0a0c0d', GLASS, { round: 0 });
  // Through it, the far window, and the seats against that.
  const g = e.all; for (const c of g) { c.save(); c.beginPath(); edge.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.clip(); }
  e.fill([...along(b + 0.05, a - 0.03, (z) => S(z, L.waist(z) + 0.07)), ...along(A - 0.03, B + 0.05, (z) => S(z, L.roofY(z) - 0.1))], light, GLASS, { alpha: 0.75 });
  for (const z of seat) { const y = L.waist(z); e.fill([S(z + 0.13, y - 0.1), S(z + 0.02, y + 0.24), S(z - 0.16, y + 0.24), S(z - 0.22, y - 0.1)], '#0c0d0e', GLASS, { round: 3 }); e.fill([S(z - 0.0, y + 0.25), S(z - 0.02, y + 0.39), S(z - 0.13, y + 0.39), S(z - 0.15, y + 0.25)], '#0c0d0e', GLASS, { round: 2.5 }); }
  for (const c of g) c.restore();
}

function plate(e, at, y, colour = '#dfe0da', letters = '8HX') {
  e.fill([at(0, y), at(0.26, y), at(0.26, y + 0.112), at(0, y + 0.112)], colour, TRIM); e.line([at(0, y), at(0.26, y), at(0.26, y + 0.112), at(0, y + 0.112)], 1, '#000000', null, { alpha: 0.5 });
  // One half is the other's mirror image, so its letters are ones that read the same both ways.
  const q = (x, v) => at(x, y + 0.026 + v * 0.06), ink = (...p) => e.line(p, 1.15, '#17181a', TRIM, { alpha: 0.9 }); let x = 0.03;
  for (const c of letters) { const w = 0.042, m = x + w / 2; if (c === 'H') { ink(q(x, 0), q(x, 1)); ink(q(x + w, 0), q(x + w, 1)); ink(q(x, 0.5), q(x + w, 0.5)); } else if (c === 'T') { ink(q(x, 1), q(x + w, 1)); ink(q(m, 0), q(m, 1)); } else if (c === 'V') ink(q(x, 1), q(m, 0), q(x + w, 1)); else if (c === 'X') { ink(q(x, 0), q(x + w, 1)); ink(q(x, 1), q(x + w, 0)); } else if (c === 'A') ink(q(x, 0), q(m, 1), q(x + w, 0)); else { ink(q(x, 0), q(x, 1), q(x + w, 1), q(x + w, 0), q(x, 0)); if (c === '8') ink(q(x, 0.5), q(x + w, 0.5)); } x += 0.07; }
}

/** Windscreen and rear screen, as they lie in the strip over the top: foot and head at the middle, and how far each falls back at the pillars. */
function screen(e, p, [foot, drop, head, dip], { cabin = true } = {}) {
  const { T, L } = p, w = (z) => Math.max(0.1, L.roofX(z) - 0.045), bow = (z0, d, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const f = i / n; const z = z0 - d * f * f; return T(z, w(z0 - d) * f); });
  const shape = [...bow(foot, drop), ...bow(head, dip).reverse()]; e.fill(shape, '#090b0c', GLASS); e.line(shape, 2.4, '#0a0a0b', TRIM, { closed: true });
  const mix = (t) => foot + (head - foot) * t; if (cabin) {
    // The shelf behind the glass, the light from the windows behind, and the heads of the seats.
    e.fill([T(mix(0.1), 0), T(mix(0.1) - drop * 0.6, w(mix(0.1)) * 0.86), T(mix(0.36) - drop * 0.5, w(mix(0.36)) * 0.84), T(mix(0.32), 0)], '#1d2122', GLASS, { alpha: 0.9 });
    e.fill([T(mix(0.42), 0), T(mix(0.44) - dip * 0.5, w(mix(0.44)) * 0.82), T(mix(0.9) - dip * 0.8, w(mix(0.9)) * 0.8), T(mix(0.9), 0)], '#39423f', GLASS, { alpha: 0.6 });
    e.fill([T(mix(0.4), 0.22), T(mix(0.4), 0.5), T(mix(0.74), 0.47), T(mix(0.74), 0.25)], '#0b0c0d', GLASS, { round: 4 });
  }
}

/** A road car. `o` holds what differs: its panes, doors, lamps and trim. */
function car(e, p, o) {
  const { K, L, S, F, B, T } = p, { nose, tail } = K, w0 = L.waist(nose), w1 = L.waist(tail), [g0, g1] = L.glazed;
  primer(e, p, o.body, o.what);
  // ---- plastic along the foot and round the arches ----
  if (K.clad) { const h = 0.12 * K.clad; e.fill([...along(0, L.long, (s) => p.wall(s, K.low - 0.04), 2), ...along(L.long, 0, (s) => p.wall(s, K.low + h), 2)], '#1c1d1e', TRIM); }
  else e.fill([...along(nose - 0.7, tail + 0.7, (z) => S(z, K.low - 0.04), 4), ...along(tail + 0.7, nose - 0.7, (z) => S(z, K.low + 0.035), 4)], '#1c1d1e', TRIM);
  for (const c of K.axles) { const r = K.wheel + 0.047, arc = Array.from({ length: 17 }, (_, i) => { const a = Math.PI * i / 16; return S(c + Math.cos(a) * r, K.wheel + Math.sin(a) * r); }); e.line(arc, K.clad ? 9 * K.clad : 2, K.clad ? '#1c1d1e' : '#000000', K.clad ? TRIM : null, { alpha: K.clad ? 1 : 0.5 }); }
  // ---- doors ----
  const seam = (points, alpha = 0.62) => e.line(points, 1.15, '#000000', null, { alpha }), arch = K.wheel + 0.047 + 0.06, c = K.axles[1];
  for (const [a, b] of o.seams) seam([S(a, L.waist(a) + 0.01), S(a + (b - a) * 0.4, L.waist(a) * 0.72), S(b, K.low + 0.1)]);
  if (o.rear) { const [a] = o.rear, y = L.waist(a), arc = Array.from({ length: 7 }, (_, i) => { const t = Math.PI * (0.32 - 0.32 * i / 6) + 0.12; return S(c + Math.cos(t) * arch, K.wheel + Math.sin(t) * arch); }); seam([S(a, y), S(a - 0.02, y - 0.16), ...arc, S(c + arch + 0.02, K.low + 0.1)]); }
  seam([S(o.seams[0][1], K.low + 0.1), S(c + arch + 0.02, K.low + 0.1)], 0.45);
  for (const z of o.handles) { const y = L.waist(z) - 0.115; e.dot(S(z, y), 0.075 * p.px, 0.028 * p.py, '#000000', null, 0.28); e.line([S(z + 0.075, y + 0.004), S(z - 0.075, y + 0.008)], 1.7, o.body ?? '#ffffff', o.what ?? PAINT, { alpha: 0.9 }); e.line([S(z + 0.075, y - 0.02), S(z - 0.075, y - 0.016)], 1, '#000000', null, { alpha: 0.5 }); }
  if (o.strip) e.fill([...along(nose - 0.95, tail + 0.55, (z) => S(z, o.strip), 4), ...along(tail + 0.55, nose - 0.95, (z) => S(z, o.strip + 0.055), 4)], '#1e1f20', TRIM);
  { const z = tail + 0.52, y = w1 - 0.13; e.line([S(z, y), S(z - 0.16, y), S(z - 0.16, y - 0.15), S(z, y - 0.15)], 1, '#000000', null, { alpha: 0.3, closed: true, round: 2 }); }
  // ---- side windows, the pillars between them black ----
  const ps = o.panes; for (let i = 0; i + 1 < ps.length; i++) { const [, , b, bb] = ps[i], [a, aa] = ps[i + 1]; e.fill([S(b + 0.02, L.waist(b) + 0.01), S(a - 0.02, L.waist(a) + 0.01), S(aa - 0.02, L.roofY(aa) - 0.04), S(bb + 0.02, L.roofY(bb) - 0.04)], '#0c0d0e', TRIM); }
  ps.forEach((q, i) => pane(e, p, q, { seat: o.seats[i] ?? [] }));
  if (o.bright && ps.length) { const a = ps[0][0] + 0.02, b = ps[ps.length - 1][2] - 0.02; e.line(along(a, b, (z) => S(z, L.waist(z) + 0.004)), 1.5, '#a9acae', TRIM); }
  // ---- nose ----
  const wide = o.grille ?? 0.4, lo = w0 - 0.15, hi = w0 - 0.035;
  e.fill([F(0, hi + 0.01), F(wide, hi - 0.005), F(wide * 0.9, lo), F(0, lo - 0.01)], '#0b0c0d', TRIM); for (let k = 1; k < 4; k++) e.line([F(0, lo + (hi - lo) * k / 4), F(wide * 0.93, lo + (hi - lo) * k / 4)], 1, '#3a3d3f', TRIM, { alpha: 0.8 });
  if (o.bright) e.line([F(0, hi + 0.01), F(wide, hi - 0.005), F(wide * 0.9, lo), F(0, lo - 0.01)], 1.3, '#aeb1b3', TRIM); e.dot(F(0, (lo + hi) / 2), 0.05 * p.px, 0.042 * p.py, '#c3c6c8');
  { const y0 = K.low + 0.06, y1 = Math.max(y0 + 0.1, lo - 0.17); e.fill([F(0, y1), F(0.62, y1 - 0.01), F(0.7, y0 + 0.01), F(0, y0)], '#101112', TRIM); for (let k = 1; k < 4; k++) e.line([F(0, y0 + (y1 - y0) * k / 4), F(0.64, y0 + (y1 - y0) * k / 4)], 1, '#2b2d2f', TRIM, { alpha: 0.8 }); plate(e, F, Math.max(y0 + 0.05, y1 - 0.02)); e.dot(F(0.73, (y0 + y1) / 2), 0.04 * p.px, 0.035 * p.py, '#0c0d0e'); e.dot(F(0.73, (y0 + y1) / 2), 0.026 * p.px, 0.024 * p.py, '#8f9698'); }
  { const [near, back, h] = o.lamp, z = nose - back, tip = L.waist(z) - 0.035, lamp = [F(near, hi - 0.012), F(0.68, hi + 0.012), F(0.8, hi + 0.03), S(nose - back * 0.55, L.waist(nose - back * 0.55) - 0.03), S(z, tip), S(z + 0.05, tip - 0.05), F(0.8, hi - h * 0.95), F(0.7, hi - h), F(near + 0.05, hi - h * 0.85)];
    e.fill(lamp, '#555c60', GLASS); e.line(lamp, 1.4, '#0c0d0e', TRIM, { closed: true }); for (const [x, r] of [[near + 0.13, 0.05], [0.72, 0.055]]) { e.dot(F(x, hi - h * 0.5), r * p.px, r * p.py * 0.95, '#1a1d1f', GLASS); e.dot(F(x, hi - h * 0.5), r * 0.72 * p.px, r * 0.7 * p.py, '#d8dcdc', GLASS); }
    e.line([F(near + 0.06, hi - h * 0.8), F(0.7, hi - h * 0.93), F(0.8, hi - h * 0.86)], 1.8, '#f4f5f1', GLASS); e.fill([S(nose - back * 0.62, L.waist(nose - back * 0.62) - 0.045), S(z + 0.03, tip - 0.005), S(z + 0.06, tip - 0.04), S(nose - back * 0.62, L.waist(nose - back * 0.62) - 0.1)], '#c57a2b', GLASS); }
  // ---- tail ----
  seam([B(0, o.bumper), B(0.72, o.bumper), S(tail + 0.42, o.bumper + 0.02)], 0.5); e.fill([B(0, K.low - 0.04), B(0.78, K.low - 0.04), B(0.7, K.low + 0.14), B(0, K.low + 0.14)], '#17181a', TRIM); e.dot(B(0.5, K.low + 0.05), 0.045 * p.px, 0.03 * p.py, '#050505'); for (const x of [0.62]) e.fill([B(x, K.low + 0.18), B(x + 0.14, K.low + 0.18), B(x + 0.14, K.low + 0.215), B(x, K.low + 0.215)], '#8d1510', TRIM);
  if (o.upright) { const [y0, y1] = o.upright, z = tail + 0.12, lamp = (a, b) => [B(0.83, a), B(0.83, b), S(z, b), S(z, a)]; e.fill(lamp(y0, y1), '#7e0f0c', GLASS); e.fill(lamp(y0 + (y1 - y0) * 0.55, y1 - 0.02), '#c9241a', GLASS); e.fill(lamp(y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.48), '#c57a2b', GLASS); e.fill(lamp(y0 + 0.02, y0 + (y1 - y0) * 0.24), '#cfcdc4', GLASS); e.line(lamp(y0, y1), 1.2, '#160605', TRIM, { closed: true }); }
  else { const [near, back, y0, y1] = o.tail, z = tail + back, lamp = [B(near, y0 + 0.02), B(near + 0.02, y1 - 0.02), B(0.8, y1), S(z, y1 + 0.005), S(z - 0.05, y0 + 0.02), B(0.82, y0)]; e.fill(lamp, '#7e0f0c', GLASS); e.line(lamp, 1.2, '#160605', TRIM, { closed: true });
    e.fill([B(near + 0.05, y0 + 0.03), B(near + 0.05, y0 + 0.07), B(0.8, y0 + 0.06), B(0.8, y0 + 0.02)], '#cfcdc4', GLASS); e.fill([B(near + 0.05, y1 - 0.055), B(0.82, y1 - 0.035), S(z - 0.02, y1 - 0.03), S(z - 0.03, y1 - 0.07), B(0.82, y1 - 0.08), B(near + 0.05, y1 - 0.09)], '#d3281d', GLASS); }
  seam([B(o.lidWide, o.bumper), B(o.lidWide, w1)], 0.5); plate(e, B, o.plate, '#d9b93c'); if (o.bright) e.line([B(0, o.plate + 0.15), B(0.34, o.plate + 0.15)], 1.6, '#b4b7b9', TRIM); e.dot(B(0, Math.min(w1 - 0.03, o.plate + 0.2)), 0.04 * p.px, 0.035 * p.py, '#c3c6c8');
  // ---- over the top ----
  const [foot, drop, head, dip] = o.front; seam([T(nose - 0.08, 0), T(nose - 0.11, 0.5), T(nose - 0.28, K.half * 0.8), T(foot - 0.02, K.half * 0.86)], 0.6); e.line([T(nose - 0.3, 0.36), T(foot + 0.1, 0.5)], 3, '#000000', null, { alpha: 0.07 });
  e.fill([T(foot + 0.07, 0), T(foot - drop + 0.1, L.roofX(g0) * 0.98), T(foot - drop, L.roofX(g0) * 0.98), T(foot, 0)], '#141516', TRIM); screen(e, p, o.front);
  for (const [a, b] of [[0.02, 0.5], [0.42, 0.74]]) e.line([T(foot - 0.01 - drop * a * a, a), T(foot - 0.05 - drop * b * b, b)], 1.3, '#050505', TRIM);
  if (o.sunroof) { const [a, b, w] = o.sunroof; e.fill([T(a, 0), T(a, w), T(b, w), T(b, 0)], '#0a0b0c', GLASS); }
  if (o.back) { screen(e, p, o.back, { cabin: false }); const [f, , h] = o.back; for (let k = 1; k < 7; k++) { const z = f + (h - f) * (0.12 + 0.12 * k); e.line([T(z, 0), T(z, L.roofX(z) * 0.8)], 0.6, '#3a2a20', GLASS, { alpha: 0.4 }); } e.line([T(h + 0.05 * Math.sign(h - f), 0), T(h + 0.05 * Math.sign(h - f), 0.13)], 2, '#8d1510', TRIM); }
  if (o.boot) seam([T(o.boot[0], 0), T(o.boot[0], o.lidWide), T(tail + 0.12, o.lidWide)], 0.5);
  if (g1 > tail + 0.35) e.line([T(g1 - 0.02, 0.0), T(g1 - 0.02, 0.6)], 1, '#000000', null, { alpha: 0.3 });
}

/** A van's back: two doors, a window in each. */
function rearDoors(e, { K, B }, windows = true) {
  e.line([B(0, K.low + 0.24), B(0, 1.84)], 2, '#000000', null, { alpha: 0.6 }); for (const y of [0.42, 1.0, 1.66]) e.fill([B(0.8, y), B(0.88, y), B(0.88, y + 0.07), B(0.8, y + 0.07)], '#24262a', TRIM); e.fill([B(0.03, 0.92), B(0.17, 0.92), B(0.17, 0.96), B(0.03, 0.96)], '#1b1c1e', TRIM);
  if (windows) { const w = [B(0.07, 1.2), B(0.68, 1.2), B(0.64, 1.7), B(0.07, 1.72)]; e.fill(w, '#0a0b0c', TRIM, { round: 4 }); e.fill([B(0.1, 1.23), B(0.65, 1.23), B(0.61, 1.67), B(0.1, 1.69)], '#0e1112', GLASS, { round: 3 }); }
}

const VANLIKE = { panes: [[1.4, 1.4, 0.56, 0.62]], seats: [[0.72]], seams: [[1.46, 1.02], [0.47, 0.47]], handles: [0.62], strip: 0.52, grille: 0.46, lamp: [0.5, 0.46, 0.17], bumper: 0.56, upright: [0.66, 1.06], plate: 0.62, lidWide: 0.8, front: [1.82, 0.18, 1.05, 0.16] };
const CARS = {
  hatch: { panes: [[0.6, 0.6, -0.26, -0.24], [-0.36, -0.34, -1.36, -1.16]], seats: [[-0.12], [-0.98]], seams: [[0.7, 0.66], [-0.3, -0.32]], rear: [-1.2], handles: [-0.14, -1.02], lamp: [0.46, 0.44, 0.125], bumper: 0.57, tail: [0.56, 0.2, 0.74, 0.9], plate: 0.68, lidWide: 0.7, front: [1.02, 0.16, 0.28, 0.14], back: [-2.005, -0.13, -1.885, -0.075] },
  saloon: { panes: [[0.6, 0.6, -0.26, -0.22], [-0.36, -0.32, -1.5, -1.12]], seats: [[-0.12], [-1.02]], seams: [[0.7, 0.66], [-0.3, -0.32]], rear: [-1.2], handles: [-0.14, -1.02], bright: true, grille: 0.44, lamp: [0.5, 0.5, 0.12], bumper: 0.56, tail: [0.5, 0.3, 0.75, 0.89], plate: 0.66, lidWide: 0.72, front: [1.03, 0.16, 0.22, 0.14], back: [-1.85, 0.05, -1.22, -0.04], boot: [-1.98] },
  estate: { panes: [[0.6, 0.6, -0.26, -0.22], [-0.36, -0.32, -1.14, -1.08], [-1.24, -1.18, -2.0, -1.8]], seats: [[-0.12], [-1.0]], seams: [[0.7, 0.66], [-0.3, -0.32]], rear: [-1.18], handles: [-0.14, -1.0], bright: true, grille: 0.44, lamp: [0.5, 0.5, 0.12], bumper: 0.56, tail: [0.58, 0.2, 0.72, 0.9], plate: 0.7, lidWide: 0.72, front: [1.03, 0.16, 0.22, 0.14], back: [-2.225, -0.09, -2.0, -0.05] },
  tall: { panes: [[0.62, 0.62, -0.26, -0.22], [-0.36, -0.32, -1.16, -1.1], [-1.25, -1.19, -1.82, -1.66]], seats: [[-0.1], [-1.0]], seams: [[0.72, 0.7], [-0.3, -0.32]], rear: [-1.2], handles: [-0.14, -1.02], grille: 0.46, lamp: [0.5, 0.42, 0.14], bumper: 0.66, tail: [0.62, 0.18, 0.82, 1.04], plate: 0.8, lidWide: 0.74, front: [1.04, 0.16, 0.34, 0.14], back: [-2.085, -0.1, -1.94, -0.06], sunroof: [0.02, -0.9, 0.42] },
  van: VANLIKE, camper: { ...VANLIKE, panes: [[1.4, 1.4, 0.56, 0.62], [0.36, 0.36, -0.62, -0.62], [-0.82, -0.82, -2.1, -2.06]], seats: [[0.72], [], []], strip: 0 }, cab: { ...VANLIKE, body: '#d2d1cb', what: TRIM, strip: 0 },
};

const box = (at, a, b, lo, hi) => [at(a, lo), at(b, lo), at(b, hi), at(a, hi)];
/** A window of a living van: an acrylic pane in a frame, a blind part of the way down. */
function porthole(e, at, a, b, lo, hi, blind = 0) {
  const out = box(at, a, b, lo, hi); e.fill(out, '#0a0b0c', TRIM, { round: 5 }); const k = 0.035 * Math.sign(b - a), inner = box(at, a + k, b - k, lo + 0.035, hi - 0.035); e.fill(inner, '#0e1213', GLASS, { round: 4 });
  if (blind) e.fill(box(at, a + k, b - k, hi - 0.035 - (hi - lo - 0.07) * blind, hi - 0.035), '#8b8678', GLASS, { round: 3 });
}
function streaks(e, { box: [x, y, w, h] }, r, n) { for (let i = 0; i < n; i++) { const l = h * (0.12 + r() * 0.35), a = 0.05 + r() * 0.07; e.fade([x + r() * w, y + r() * h * 0.6, 0.8 + r() * 1.6, l], [[0, 0], [0.15, a], [1, 0]], '70,64,52'); } }
const lineBox = (e, p, alpha = 0.35) => e.line(p, 1, '#000000', null, { alpha, closed: true, round: 3 });

function motorhome(e, p, r) {
  const { K, S, F, B, box: [x, y, w, h], wall } = p, white = '#d2d1cb'; primer(e, p, white, TRIM);
  e.fill([...along(K.nose, K.tail, (z) => S(z, 0.36), 2), ...along(K.tail, K.nose, (z) => S(z, 0.62), 2)], '#b9bab7', TRIM); e.line(along(K.nose, K.tail, (z) => S(z, 0.62), 2), 1, '#000000', null, { alpha: 0.4 });
  e.fill([wall(0, 0.36), wall(p.L.long, 0.36), wall(p.L.long, 0.5), wall(0, 0.5)].map(([a, b]) => [a, b]), '#a7a8a6', TRIM, { alpha: 0.5 });
  // Its stripes run level and sweep up at the back.
  const sweep = (lo, hi, colour, what, z0 = 1.72) => e.fill([S(z0, lo), S(-1.7, lo), S(-2.5, lo + 0.22), S(-3.2, lo + 1.05), S(K.tail + 0.05, lo + 1.35), S(K.tail + 0.05, hi + 1.35), S(-3.12, hi + 1.05), S(-2.42, hi + 0.2), S(-1.66, hi), S(z0, hi)], colour, what);
  sweep(1.16, 1.34, '#ffffff', PAINT); sweep(1.08, 1.12, '#8c9092', TRIM); sweep(1.38, 1.4, '#ffffff', PAINT); e.fill([F(0, 2.12), F(1.1, 2.12), S(2.3, 2.12), S(1.9, 2.3), S(2.4, 2.34), F(1.1, 2.3), F(0, 2.3)], '#ffffff', PAINT);
  porthole(e, S, 1.3, 0.35, 1.56, 2.12, 0.3); porthole(e, S, -1.35, -2.45, 1.6, 2.12, 0); porthole(e, S, 2.62, 2.12, 2.36, 2.58, 0.6);
  // The door, its step, lockers, the vents of the fridge, the filler cap.
  lineBox(e, box(S, 0.05, -0.62, 0.52, 2.38), 0.6); porthole(e, S, -0.08, -0.5, 1.62, 2.16, 0.5); e.fill(box(S, 0.0, -0.07, 1.22, 1.32), '#1a1b1c', TRIM); e.fill(box(S, 0.02, -0.6, 0.36, 0.44), '#25272a', TRIM);
  lineBox(e, box(S, 1.45, 0.6, 0.66, 1.02)); lineBox(e, box(S, -2.75, -3.2, 0.66, 1.06)); for (const y0 of [0.98, 1.62]) { const v = box(S, -2.72, -3.12, y0, y0 + 0.24); e.fill(v, '#cfd0cc', TRIM); for (let k = 1; k < 5; k++) e.line([S(-2.74, y0 + k * 0.048), S(-3.1, y0 + k * 0.048)], 1, '#3a3c3d', TRIM, { alpha: 0.7 }); lineBox(e, v); }
  // The rail its awning rolls out of, and the seam of the roof.
  e.line(along(1.72, K.tail + 0.2, (z) => S(z, 2.6), 3), 1.4, '#000000', null, { alpha: 0.35 }); e.line([S(1.7, 0.62), S(1.7, 2.6)], 1, '#000000', null, { alpha: 0.3 });
  // Behind: a window, lamps one above the other, a plate.
  porthole(e, B, 0, 0.6, 1.62, 2.16, 0.25); for (const [y0, c] of [[0.8, '#d5d4cb'], [0.93, '#c57a2b'], [1.06, '#b81e15'], [1.19, '#b81e15']]) { e.dot(B(0.94, y0 + 0.05), 0.058 * p.px, 0.058 * p.py, '#1a1b1c'); e.dot(B(0.94, y0 + 0.05), 0.046 * p.px, 0.046 * p.py, c, GLASS); } plate(e, B, 0.78, '#d9b93c'); e.fill([B(0, 0.36), B(1.1, 0.36), B(1.1, 0.6), B(0, 0.6)], '#55585a', TRIM);
  streaks(e, p, r, 60); e.fade([x - 4, y - 4, w + 8, h * 0.05], [[0, 0.25], [1, 0]]);
}

function caravan(e, p, r) {
  const { K, L, S, F, B, T, box: [x, y, w, h] } = p; primer(e, p, '#d6d5d0', TRIM);
  e.fill([...along(K.nose, K.tail, (z) => S(z, 0.34), 2), ...along(K.tail, K.nose, (z) => S(z, 0.6), 2)], '#c3c5c4', TRIM); e.fill([F(0, 0.34), F(1.1, 0.34), F(1.1, 0.6), F(0, 0.6)], '#c3c5c4', TRIM); e.line([F(0, 0.6), F(1.0, 0.6), ...along(2.7, -2.7, (z) => S(z, 0.6), 3), B(1.0, 0.6), B(0, 0.6)], 1, '#000000', null, { alpha: 0.35 });
  const band = (lo, hi, colour, what, z0, z1, rise) => e.fill([S(z0, lo), S(z1 + 0.5, lo), S(z1, lo + rise), S(z1, hi + rise), S(z1 + 0.46, hi), S(z0, hi)], colour, what);
  band(0.8, 0.92, '#ffffff', PAINT, 2.75, -2.7, 0.35); band(0.95, 0.975, '#8c9092', TRIM, 2.75, -2.7, 0.35); band(0.72, 0.755, '#8c9092', TRIM, 2.75, -2.7, 0.35); e.fill([F(0, 0.8), F(1.05, 0.8), F(1.05, 0.92), F(0, 0.92)], '#ffffff', PAINT);
  porthole(e, S, 2.02, 1.28, 1.36, 1.92, 0.15); porthole(e, S, -0.95, -2.1, 1.36, 1.92, 0.35); porthole(e, S, 0.22, -0.4, 1.5, 1.92, 0.7);
  lineBox(e, box(S, 1.05, 0.42, 0.52, 2.16), 0.6); porthole(e, S, 0.92, 0.55, 1.45, 1.96, 0.4); e.fill(box(S, 0.52, 0.46, 1.08, 1.17), '#1a1b1c', TRIM); lineBox(e, box(S, -1.3, -2.2, 0.64, 1.08));
  for (const y0 of [1.0]) { const v = box(S, 0.1, -0.34, y0, y0 + 0.26); e.fill(v, '#cfd0cc', TRIM); for (let k = 1; k < 5; k++) e.line([S(0.08, y0 + k * 0.052), S(-0.32, y0 + k * 0.052)], 1, '#3a3c3d', TRIM, { alpha: 0.6 }); }
  e.line(along(2.3, -2.4, (z) => S(z, Math.min(2.34, L.roofY(z) - 0.14)), 8), 1.3, '#000000', null, { alpha: 0.3 });
  // The big window at its nose is three panes; the locker for the gas is under it. At the tail, one, and the lamps low at the corners.
  const bow = (x_) => K.nose - L.at(L.front(x_)).z, nose = (x_, k) => T(2.79 - 0.235 * k - bow(x_) * (1 - 0.35 * k), x_), tail = (x_, k) => T(-2.79 + 0.21 * k + bow(x_) * (1 - 0.35 * k), x_); for (const [a, b] of [[0, 0.38], [0.44, 0.92]]) porthole(e, nose, a, b, 0.1, 1); porthole(e, tail, 0, 0.7, 0.15, 1, 0.4);
  lineBox(e, [F(0, 0.64), F(0.78, 0.64), F(0.78, 1.0), F(0, 1.0)], 0.5); e.fill([B(0, 0.62), B(1.05, 0.62), B(1.05, 0.84), B(0, 0.84)], '#d5d5d0', TRIM); for (const [x0, c] of [[0.68, '#d5d4cb'], [0.8, '#c57a2b'], [0.92, '#b81e15']]) { e.dot(B(x0, 0.73), 0.056 * p.px, 0.056 * p.py, '#1a1b1c'); e.dot(B(x0, 0.73), 0.046 * p.px, 0.046 * p.py, c, GLASS); } plate(e, B, 0.67, '#d9b93c'); plate(e, F, 0.66, '#dfe0da'); e.fill([F(0, 0.64), F(0.27, 0.64), F(0.27, 0.79), F(0, 0.79)], '#e2e1dc', TRIM);
  streaks(e, p, r, 50); e.fade([x - 4, y - 4, w + 8, h * 0.05], [[0, 0.2], [1, 0]]);
}

/** Four wheels: five broad spokes, ten thin ones, dark pairs, and plain steel. */
function wheels(e) {
  const [x0, y0, step] = WHEELS, R = step / 2 - 2;
  for (let f = 0; f < 4; f++) {
    const c = [x0 + step * (f + 0.5), y0 + step / 2], at = (k, a) => [c[0] + Math.cos(a) * k * R, c[1] + Math.sin(a) * k * R], disc = (k, colour, what = TRIM, alpha = 1) => e.dot(c, k * R, k * R, colour, what, alpha);
    e.fill([[c[0] - step / 2, c[1] - step / 2], [c[0] + step / 2, c[1] - step / 2], [c[0] + step / 2, c[1] + step / 2], [c[0] - step / 2, c[1] + step / 2]], '#111112', TRIM); disc(1, '#121213'); disc(0.94, '#1c1c1d'); disc(0.8, '#151516'); disc(0.74, f === 2 ? '#5a5e61' : '#a9adb0'); disc(0.68, '#0b0b0c');
    const metal = ['#b9bdc0', '#aeb2b5', '#6a6e71', '#8f9396'][f];
    if (f === 3) { disc(0.68, '#75797c'); disc(0.6, '#8f9396'); for (let i = 0; i < 8; i++) e.dot(at(0.5, i * Math.PI / 4), 0.055 * R, 0.055 * R, '#101011'); disc(0.34, '#7d8184'); disc(0.3, '#a5a9ab'); disc(0.13, '#5d6163'); continue; }
    disc(0.5, '#1f2021'); const n = [5, 10, 5][f];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 - Math.PI / 2, spoke = (da, w0, w1) => e.fill([at(0.12, a + da - w0 * 4), at(0.7, a + da - w1), at(0.7, a + da + w1), at(0.12, a + da + w0 * 4)], metal, TRIM); if (f === 0) spoke(0, 0.12, 0.2); else if (f === 1) spoke(0, 0.06, 0.075); else { spoke(0.17, 0.05, 0.065); spoke(-0.17, 0.05, 0.065); } }
    disc(0.2, metal); disc(0.105, '#3a3d3f'); if (f !== 1) for (let i = 0; i < 5; i++) e.dot(at(0.155, i / 5 * Math.PI * 2 - 1.2), 0.022 * R, 0.022 * R, '#1c1d1e');
  }
}

let kept = null;             // the pixels, painted once and used for every circuit
function paint() {
  const e = easel(), r = makeRandom('body paint'), shell = Object.fromEntries(KINDS.map((k) => [k.name, k.shell])), put = (name) => placeOf(name, shell[name] ?? shell.van);
  e.fill([[0, 0], [SIZE, 0], [SIZE, SIZE], [0, SIZE]], '#5a5b5c', TRIM);
  for (const name of Object.keys(CARS)) { const p = put(name); car(e, p, CARS[name]); if (p.K === shell.van) rearDoors(e, p); }
  { const { S, B } = put('camper'); for (const [a, b] of [[0.62, 0.7], [0.73, 0.75]]) e.fill([S(1.9, a), S(-2.3, a), B(0.86, a), B(0.86, b), S(-2.3, b), S(1.9, b)], '#e9e8e2', TRIM); }
  motorhome(e, put('motorhome'), r); caravan(e, put('caravan'), r); wheels(e);
  for (const { wall, lid } of Object.values(PLACE)) { e.mirror(wall, false); e.mirror(lid, true); }
  for (const [name, colour, what] of [['dark', '#0f0f10', 0.85], ['coat', '#ffffff', PAINT], ['white', '#d2d1cb', TRIM]]) { const [x, y] = SWATCH[name]; e.fill([[x - 14, y - 14], [x + 14, y - 14], [x + 14, y + 14], [x - 14, y + 14]], colour, what); }
  const [ink, coat, rough] = e.all.map((g) => g.getImageData(0, 0, SIZE, SIZE).data), look = new Uint8Array(ink.length), feel = new Uint8Array(ink.length / 4);
  look.set(ink); for (let i = 0; i < feel.length; i++) { look[i * 4 + 3] = coat[i * 4]; feel[i] = rough[i * 4]; }
  return { look, feel };
}

/** @returns {{ map, rough, spots, cab, wheel }}  the two pictures, and where on them (as uv) the parts of each kind lie */
export function makeBodySheet() {
  kept ??= paint();
  const picture = (data, format) => Object.assign(new THREE.DataTexture(data, SIZE, SIZE, format, THREE.UnsignedByteType), { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4, needsUpdate: true });
  const map = picture(kept.look, THREE.RGBAFormat), rough = picture(kept.feel, THREE.RedFormat); map.colorSpace = THREE.SRGBColorSpace;
  const uv = ([x, y]) => [x / SIZE, y / SIZE], swatch = Object.fromEntries(Object.entries(SWATCH).map(([k, at]) => [k, uv(at)]));
  const spot = (name, K) => { const p = placeOf(name, K), { box: [, top, , high], top: [, , , deep], lid: L } = p; return { ...swatch, wall: (s, y) => { const [a, b] = p.wall(s, y); return uv([a, Math.min(top + high, Math.max(top, b))]); }, lid: (t, x) => uv(L(t, Math.min(x, K.half * (deep - 1) / deep))) }; };
  const [x0, y0, step] = WHEELS, cab = spot('cab', KINDS[4].shell);
  return { map, rough, cab: { wall: cab.wall, lid: cab.lid, coat: swatch.dark }, spots: KINDS.map((k) => spot(k.name, k.shell)), wheel: (face, x, y) => uv([x0 + step * (face + 0.5) + x * (step / 2 - 2), y0 + step / 2 - y * (step / 2 - 2)]) };
}
