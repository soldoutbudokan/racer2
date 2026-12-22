/**
 * Everything with lettering on it, on one sheet: the banners, and under them
 * the boards over the shops in town, or what else is written at a circuit in
 * the country. All of it invented.
 */
import * as THREE from 'three';
import { makeRandom } from './rng.js';

const W = 2048, H = 1024;
const BANNERS = [
  // ground, letters, mark, words
  ['#b3201f', '#f6f3ee', '#f6f3ee', 'VELOCE'], ['#10233f', '#f3f4f2', '#e2a72c', 'APEX  TYRES'], ['#eceae4', '#17191c', '#b3201f', 'TORQUE'],
  ['#0d5f52', '#f2f3ee', '#f2f3ee', 'NITRO  FUELS'], ['#e0a51d', '#17191c', '#17191c', 'VORTEX'], ['#1c1d20', '#efeee9', '#3f8fc4', 'AERO  LUBRICANTS'],
];
const ROW = 96, SHOPS_FROM = BANNERS.length * ROW, CELL = [W / 6, 56];
export const BANNER = { metres: 16, high: 0.8, count: BANNERS.length };      // four to a row: one for each block of the wall
const SHOPS = ['COFFEE', 'BAKERY', 'BOOKS', 'NOODLES', 'PHARMACY', 'FLOWERS', 'TAILOR', 'OPTICIAN', 'MARKET', 'CAMERAS', 'SHOES', 'TEA ROOM', 'LAUNDRY', 'MUSIC', 'TOYS', 'WATCHES', 'KITCHENS', 'BICYCLES', 'RICE & CO', 'STATIONER', 'FABRICS', 'RADIO', 'JUICE BAR', 'GROCER', 'ART SUPPLY', 'LIGHTING', 'BARBER', 'TRAVEL', 'HARDWARE', 'SEAFOOD', 'PRINTING', 'GALLERY'];
// Where the roads go, and which way: eighths of a turn from straight on.
const ROADS = [['CITY HALL', 0], ['HARBOUR', 1], ['AIRPORT', -2], ['MARINA ROAD', 0]];
const BIG = ['HOTEL MERIDIAN', 'CITY HALL', 'HARBOUR BANK', 'NORTHSTAR', 'BAYVIEW PLAZA', 'CENTRAL PARKING', 'GRAND ARCADE', 'QUAYSIDE'];
// A circuit: names over the stands, numbers over the garages, boards that count down to a corner.
const STANDS = [['MAIN GRANDSTAND', '#18335a'], ['STAND  A', '#17402f'], ['GASTHOF  AM  PASS', '#4a3423'], ['DESERT  STATION', '#2f6f8c'], ['MEMBERS', '#9b7650'], ['TRIBUNA  CENTRALE', '#17402f'], ['SPEEDWAY', '#8c1f1c'], ['PADDOCK CLUB', '#18335a']], GARAGES = 22, COUNT = [150, 100, 50];
const TRACK = { stands: SHOPS_FROM, garages: SHOPS_FROM + 128, count: SHOPS_FROM + 256, posts: SHOPS_FROM + 256 };
const BOARDS = [['#1d3b34', '#ece5d2'], ['#ece6d8', '#2a2723'], ['#7a2027', '#f0e6d2'], ['#1e2b45', '#e9dfc4'], ['#26282a', '#e8e6df'], ['#c48a24', '#23201b'], ['#dfe3e2', '#24506b'], ['#4d3527', '#efe2c6']];

const FONT = (px, weight = 700) => `${weight} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
function word(ctx, text, x, y, px, { width = Infinity, spacing = 0, weight } = {}) {
  ctx.font = FONT(px, weight); if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  const wide = ctx.measureText(text).width; ctx.save(); ctx.translate(x, y); if (wide > width) ctx.scale(width / wide, 1); ctx.fillText(text, 0, 0); ctx.restore();
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
function drawTrack(ctx) {
  const Q = W / 4;
  STANDS.forEach(([text, ground], i) => { const x = (i % 4) * Q, y = TRACK.stands + Math.floor(i / 4) * 64; ctx.fillStyle = ground; ctx.fillRect(x, y, Q, 64); ctx.fillStyle = '#f4f2ec'; word(ctx, text, x + Q / 2, y + 34, 44, { width: Q - 40, spacing: 4, weight: 800 }); });
  for (let i = 0; i < GARAGES; i++) {
    const w = W / 12, x = (i % 12) * w, y = TRACK.garages + Math.floor(i / 12) * 64, [ground, ink] = BANNERS[(i >> 1) % BANNERS.length];
    ctx.fillStyle = ground; ctx.fillRect(x, y, w, 64); ctx.fillStyle = ink; word(ctx, String(i + 1).padStart(2, '0'), x + 32, y + 34, 44, { weight: 800 }); word(ctx, BANNERS[(i >> 1) % BANNERS.length][3].split(' ')[0], x + 112, y + 34, 30, { width: w - 74, spacing: 1, weight: 700 });
  }
  // A clock, in the room of the last garages.
  { const x = W * 10 / 12, y = TRACK.garages + 64, h = 64, c = x + 32, m = y + 32; ctx.fillStyle = '#e6d5ae'; ctx.fillRect(x, y, W / 6, h); ctx.fillStyle = '#2b2a28'; ctx.beginPath(); ctx.arc(c, m, 31, 0, 7); ctx.fill(); ctx.fillStyle = '#f3efe4'; ctx.beginPath(); ctx.arc(c, m, 28, 0, 7); ctx.fill(); ctx.strokeStyle = '#24211d'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.lineWidth = i % 3 ? 2 : 4; ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * 21, m + Math.sin(a) * 21); ctx.lineTo(c + Math.cos(a) * 26, m + Math.sin(a) * 26); ctx.stroke(); } for (const [a, l, w] of [[-0.62, 13, 4], [0.85, 20, 3]]) { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(c, m); ctx.lineTo(c + Math.cos(a) * l, m + Math.sin(a) * l); ctx.stroke(); } }
  // White boards with the metres on them, and a stripe for each fifty.
  COUNT.forEach((metres, i) => {
    const x = i * 192, y = TRACK.count, h = 192; ctx.fillStyle = '#eeece5'; ctx.fillRect(x, y, 192, h); ctx.fillStyle = '#17191b'; ctx.fillRect(x + 6, y + 6, 180, h - 12); ctx.fillStyle = '#f1efe8'; ctx.fillRect(x + 12, y + 12, 168, h - 24);
    ctx.fillStyle = '#17191b'; word(ctx, String(metres), x + 96, y + 78, 92, { width: 148, weight: 800 });
    for (let k = 0; k < COUNT.length - i; k++) { ctx.fillStyle = '#b3201f'; ctx.beginPath(); const u = x + 30 + k * 46; ctx.moveTo(u, y + 166); ctx.lineTo(u + 20, y + 130); ctx.lineTo(u + 46, y + 130); ctx.lineTo(u + 26, y + 166); ctx.fill(); }
  });
  // The numbers of the marshals' posts.
  for (let i = 0; i < 16; i++) { const x = 576 + (i % 8) * 96, y = TRACK.posts + Math.floor(i / 8) * 96; ctx.fillStyle = '#d9571a'; ctx.fillRect(x, y, 96, 96); ctx.fillStyle = '#f7f4ec'; ctx.fillRect(x + 7, y + 7, 82, 82); ctx.fillStyle = '#17191b'; word(ctx, String(i + 1), x + 48, y + 52, 60, { width: 66, weight: 800 }); }
  ctx.fillStyle = '#f2f0ea'; ctx.fillRect(1344, TRACK.count, W - 1344, 192); ctx.fillStyle = '#17191b';
  // Chequers, for the edge of a roof.
  for (let i = 0; i < 44; i++) for (let k = 0; k < 6; k++) if ((i + k) & 1) ctx.fillRect(1344 + i * 16, TRACK.count + k * 16, 16, 16);
  ctx.fillStyle = '#15181d'; ctx.fillRect(1344, TRACK.count + 96, 704, 96); ctx.fillStyle = '#f1efe8'; word(ctx, 'RACER  GRAND  PRIX', 1696, TRACK.count + 147, 66, { width: 660, spacing: 5, weight: 800 });
}
function draw(kind) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'); ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  BANNERS.forEach(([ground, ink, accent, text], i) => {
    const y = i * ROW; ctx.fillStyle = ground; ctx.fillRect(0, y, W, ROW);
    for (let k = 0; k < 4; k++) {
      const x = (k + 0.5) * W / 4 + 6;
      ctx.fillStyle = accent;
      // A mark before each name: slanted bars, a ring, a chevron.
      const m = x - 208, c = y + ROW / 2; ctx.beginPath();
      if (i % 3 === 0) for (const d of [0, 17]) { ctx.moveTo(m + d - 8, c + 24); ctx.lineTo(m + d + 8, c - 24); ctx.lineTo(m + d + 18, c - 24); ctx.lineTo(m + d + 2, c + 24); }
      else if (i % 3 === 1) { ctx.arc(m + 8, c, 24, 0, 7); ctx.arc(m + 8, c, 13, 0, 7, true); }
      else { ctx.moveTo(m - 12, c - 24); ctx.lineTo(m + 12, c); ctx.lineTo(m - 12, c + 24); ctx.lineTo(m + 4, c + 24); ctx.lineTo(m + 28, c); ctx.lineTo(m + 4, c - 24); }
      ctx.fill('evenodd'); ctx.fillStyle = ink; word(ctx, text, x + 26, y + ROW / 2 + 3, 64, { width: 350, spacing: 3, weight: 800 });
    }
    // Eyelets and the hem.
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, y, W, 2); ctx.fillRect(0, y + ROW - 2, W, 2);
    for (let x = 0; x < W; x += 512) ctx.fillRect(x, y, 2, ROW);
  });
  if (kind === 'track') { drawTrack(ctx); return canvas; }
  SHOPS.forEach((text, i) => {
    const x = (i % 6) * CELL[0], y = SHOPS_FROM + Math.floor(i / 6) * CELL[1], [ground, ink] = BOARDS[(i * 5 + 3) % BOARDS.length];
    ctx.fillStyle = ground; ctx.fillRect(x, y, CELL[0], CELL[1]); ctx.fillStyle = ink; word(ctx, text, x + CELL[0] / 2, y + CELL[1] / 2 + 2, 34, { width: CELL[0] - 40, spacing: 4, weight: i % 3 ? 700 : 500 });
  });
  ROADS.forEach(([text, turn], i) => {
    const x = (2 + i) * CELL[0], y = SHOPS_FROM + 5 * CELL[1], [w, h] = CELL; ctx.fillStyle = '#0f5a41'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#f0f2ec'; ctx.fillRect(x + 3, y, 3, h); ctx.fillRect(x + w - 6, y, 3, h); if (i === 3) { ctx.fillRect(x, y + 2, w, 3); ctx.fillRect(x, y + h - 5, w, 3); }
    word(ctx, text, x + w / 2 + (i < 3 ? 22 : 0), y + h / 2 + 2, 36, { width: w - 90, spacing: 2, weight: 700 });
    if (i < 3) { ctx.save(); ctx.translate(x + 36, y + h / 2); ctx.rotate(turn * Math.PI / 4); ctx.beginPath(); for (const [a, b] of [[0, -21], [14, -4], [5, -4], [5, 20], [-5, 20], [-5, -4], [-14, -4]]) ctx.lineTo(a, b); ctx.fill(); ctx.restore(); }
  });
  BIG.forEach((text, i) => {
    const x = (i % 4) * W / 4, y = SHOPS_FROM + 6 * CELL[1] + Math.floor(i / 4) * CELL[1];
    ctx.fillStyle = ['#2b2f33', '#e9e6de'][i % 2]; ctx.fillRect(x, y, W / 4, CELL[1]); ctx.fillStyle = ['#f1eee6', '#24303a'][i % 2]; word(ctx, text, x + W / 8, y + CELL[1] / 2 + 2, 38, { width: W / 4 - 50, spacing: 5, weight: 600 });
  });
  return canvas;
}

const sheets = {};
export function signSheet(kind = 'town') {
  sheets[kind] ??= draw(kind);
  const map = new THREE.CanvasTexture(sheets[kind]); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** Where a board lies on the sheet: [u0, v0, u1, v1]. */
const spot = (x, y, w, h, rim = 2) => [(x + rim) / W, 1 - (y + h - rim) / H, (x + w - rim) / W, 1 - (y + rim) / H];
export const standName = (i) => { const k = i % STANDS.length; return spot((k % 4) * W / 4, TRACK.stands + Math.floor(k / 4) * 64, W / 4, 64); };
/** The ground colour of a name, with nothing written on it. */
export const standGround = (i) => { const k = i % STANDS.length, x = ((k % 4) * W / 4 + 8) / W, y = 1 - (TRACK.stands + Math.floor(k / 4) * 64 + 32) / H; return [x, y, x + 1e-4, y + 1e-4]; };
export const garageSign = (i) => { const k = i % GARAGES; return spot((k % 12) * W / 12, TRACK.garages + Math.floor(k / 12) * 64, W / 12, 64); };
export const clockSign = spot(W * 10 / 12, TRACK.garages + 64, 64, 64, 0);
/** The names over the doors: 0 the inn, 1 the desert station, 2 the clubhouse. */
export const placeName = (i) => standName(2 + i);
export const countSign = (metres) => spot(COUNT.indexOf(metres) * 192, TRACK.count, 192, 192, 0);
export const postSign = (i) => { const k = i % 16; return spot(576 + (k % 8) * 96, TRACK.posts + Math.floor(k / 8) * 96, 96, 96, 0); };
/** What hangs over the line: the race's name, and chequers so many times as long as they are high. */
export const eventSign = { name: spot(1344, TRACK.count + 96, 704, 96, 1), chequer: (times) => spot(1344, TRACK.count, Math.min(704, 96 * times), 96, 0) };
/** One advertiser's name on a board by itself, 5.33 times as long as it is high. */
export const wordSign = (row, k = 0) => [(k % 4) / 4 + 2.5 / W, 1 - ((row % BANNERS.length) + 0.975) * ROW / H, (k % 4 + 1) / 4 - 0.5 / W, 1 - ((row % BANNERS.length) + 0.025) * ROW / H];
/** Banner number `row`, from metre `from` to metre `to` of it when it hangs `high` metres tall. */
export const bannerSign = (row, from, to, high = 0.8) => { const k = 0.8 / high / 16; return [from * k, 1 - ((row % BANNERS.length) + 0.985) * ROW / H, to * k, 1 - ((row % BANNERS.length) + 0.015) * ROW / H]; };
export const SHOP_SIGNS = SHOPS.length;
export const shopSign = (k) => { const x = (k % 6) * CELL[0], y = SHOPS_FROM + Math.floor(k / 6) * CELL[1]; return [(x + 2) / W, 1 - (y + CELL[1] - 2) / H, (x + CELL[0] - 2) / W, 1 - (y + 2) / H]; };
/** A strip of a direction board, 6.1 times as long as it is high: 0 City Hall, 1 harbour, 2 airport, 3 the name of the road. */
export const roadSign = (i) => shopSign(SHOPS.length + i);
export const bigSign = (i) => { const k = i % BIG.length, x = (k % 4) * W / 4, y = SHOPS_FROM + (6 + Math.floor(k / 4)) * CELL[1]; return [(x + 2) / W, 1 - (y + CELL[1] - 2) / H, (x + W / 4 - 2) / W, 1 - (y + 2) / H]; };
export const BIG_SIGNS = Object.fromEntries(BIG.map((name, i) => [name, i]));
export const BANNER_GLSL = /* glsl */`vec2 bannerAt( const in float metres, const in float up, const in float row ) { return vec2( metres / ${BANNER.metres.toFixed(1)}, 1.0 - ( row + 1.0 - clamp( up, 0.015, 0.985 ) ) * ${(ROW / H).toFixed(6)} ); }`;

/**
 * Boards, gathered into one mesh for each stretch of the circuit.
 *   begin(x, z, yaw)   as in city/fabric.js
 *   board(a, b, c, d, spot, { dim, both })   corners anticlockwise from the lower left
 */
export function makeSigns(map, { name = 'signs', square = 120, roughness = 0.62 } = {}) {
  const heaps = new Map(), vary = makeRandom(name); let heap = null, cos = 1, sin = 0, ox = 0, oz = 0;
  function begin(x, z, yaw) {
    const key = `${Math.floor(x / square)},${Math.floor(z / square)}`; if (!heaps.has(key)) heaps.set(key, { at: [], turn: [], uv: [], shade: [], index: [] });
    heap = heaps.get(key); cos = Math.cos(yaw); sin = Math.sin(yaw); ox = x; oz = z;
  }
  function board(a, b, c, d, [u0, v0, u1, v1], { dim = 0, both = false } = {}) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, tone = (1 - dim) * (0.94 + vary() * 0.08);
    for (const side of both ? [1, -1] : [1]) {
      const first = heap.at.length / 3, uv = side > 0 ? [u0, v0, u1, v0, u1, v1, u0, v1] : [u1, v0, u0, v0, u0, v1, u1, v1];
      for (const p of [a, b, c, d]) { heap.at.push(ox + cos * p[0] + sin * p[2], p[1], oz - sin * p[0] + cos * p[2]); heap.turn.push(Math.round((cos * n[0] + sin * n[2]) / l * 127 * side), Math.round(n[1] / l * 127 * side), Math.round((cos * n[2] - sin * n[0]) / l * 127 * side), 0); heap.shade.push(tone, tone, tone); }
      heap.uv.push(...uv); heap.index.push(...(side > 0 ? [first, first + 1, first + 2, first, first + 2, first + 3] : [first, first + 2, first + 1, first, first + 3, first + 2]));
    }
  }
  function finish(parent) {
    const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness, metalness: 0, envMapIntensity: 0.5 }); let i = 0;
    for (const h of heaps.values()) {
      if (!h.index.length) continue;
      const g = new THREE.BufferGeometry(), set = (key, array, size, norm) => g.setAttribute(key, new THREE.BufferAttribute(array, size, norm));
      set('position', new Float32Array(h.at), 3); set('normal', new Int8Array(h.turn), 4, true); set('uv', new Float32Array(h.uv), 2); set('color', new Float32Array(h.shade), 3); g.setIndex(h.index); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material); mesh.name = `${name}-${i++}`; mesh.receiveShadow = true; parent.add(mesh);
    }
    if (!i) { material.dispose(); map.dispose(); }
    heaps.clear();
  }
  return { begin, board, finish, map };
}
