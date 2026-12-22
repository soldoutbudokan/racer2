/**
 * Everything in town with lettering on it, on one sheet: the banners along the
 * wall, and the boards over the shops. All of it invented.
 */
import * as THREE from 'three';

const W = 2048, H = 1024;
const BANNERS = [
  // ground, letters, mark, words
  ['#b3201f', '#f6f3ee', '#f6f3ee', 'VELOCE'], ['#10233f', '#f3f4f2', '#e2a72c', 'APEX  TYRES'], ['#eceae4', '#17191c', '#b3201f', 'TORQUE'],
  ['#0d5f52', '#f2f3ee', '#f2f3ee', 'NITRO  FUELS'], ['#e0a51d', '#17191c', '#17191c', 'VORTEX'], ['#1c1d20', '#efeee9', '#3f8fc4', 'AERO  LUBRICANTS'],
];
const ROW = 96, SHOPS_FROM = BANNERS.length * ROW, CELL = [W / 6, 56];
export const BANNER = { metres: 16, high: 0.8, count: BANNERS.length };      // four to a row: one for each block of the wall
const SHOPS = ['COFFEE', 'BAKERY', 'BOOKS', 'NOODLES', 'PHARMACY', 'FLOWERS', 'TAILOR', 'OPTICIAN', 'MARKET', 'CAMERAS', 'SHOES', 'TEA ROOM', 'LAUNDRY', 'MUSIC', 'TOYS', 'WATCHES', 'KITCHENS', 'BICYCLES', 'RICE & CO', 'STATIONER', 'FABRICS', 'RADIO', 'JUICE BAR', 'GROCER', 'ART SUPPLY', 'LIGHTING', 'BARBER', 'TRAVEL', 'HARDWARE', 'SEAFOOD', 'PRINTING', 'GALLERY'];
const BIG = ['HOTEL MERIDIAN', 'CITY HALL', 'HARBOUR BANK', 'NORTHSTAR', 'BAYVIEW PLAZA', 'CENTRAL PARKING', 'GRAND ARCADE', 'QUAYSIDE'];
const BOARDS = [['#1d3b34', '#ece5d2'], ['#ece6d8', '#2a2723'], ['#7a2027', '#f0e6d2'], ['#1e2b45', '#e9dfc4'], ['#26282a', '#e8e6df'], ['#c48a24', '#23201b'], ['#dfe3e2', '#24506b'], ['#4d3527', '#efe2c6']];

const FONT = (px, weight = 700) => `${weight} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
function word(ctx, text, x, y, px, { width = Infinity, spacing = 0, weight } = {}) {
  ctx.font = FONT(px, weight); if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  const wide = ctx.measureText(text).width; ctx.save(); ctx.translate(x, y); if (wide > width) ctx.scale(width / wide, 1); ctx.fillText(text, 0, 0); ctx.restore();
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
function draw() {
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
  SHOPS.forEach((text, i) => {
    const x = (i % 6) * CELL[0], y = SHOPS_FROM + Math.floor(i / 6) * CELL[1], [ground, ink] = BOARDS[(i * 5 + 3) % BOARDS.length];
    ctx.fillStyle = ground; ctx.fillRect(x, y, CELL[0], CELL[1]); ctx.fillStyle = ink; word(ctx, text, x + CELL[0] / 2, y + CELL[1] / 2 + 2, 34, { width: CELL[0] - 40, spacing: 4, weight: i % 3 ? 700 : 500 });
  });
  BIG.forEach((text, i) => {
    const x = (i % 4) * W / 4, y = SHOPS_FROM + 6 * CELL[1] + Math.floor(i / 4) * CELL[1];
    ctx.fillStyle = ['#2b2f33', '#e9e6de'][i % 2]; ctx.fillRect(x, y, W / 4, CELL[1]); ctx.fillStyle = ['#f1eee6', '#24303a'][i % 2]; word(ctx, text, x + W / 8, y + CELL[1] / 2 + 2, 38, { width: W / 4 - 50, spacing: 5, weight: 600 });
  });
  return canvas;
}

let sheet = null;
export function signSheet() {
  sheet ??= draw();
  const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** Where a board lies on the sheet: [u0, v0, u1, v1]. */
export const shopSign = (i) => { const k = ((i % SHOPS.length) + SHOPS.length) % SHOPS.length, x = (k % 6) * CELL[0], y = SHOPS_FROM + Math.floor(k / 6) * CELL[1]; return [(x + 2) / W, 1 - (y + CELL[1] - 2) / H, (x + CELL[0] - 2) / W, 1 - (y + 2) / H]; };
export const bigSign = (i) => { const k = i % BIG.length, x = (k % 4) * W / 4, y = SHOPS_FROM + (6 + Math.floor(k / 4)) * CELL[1]; return [(x + 2) / W, 1 - (y + CELL[1] - 2) / H, (x + W / 4 - 2) / W, 1 - (y + 2) / H]; };
export const BIG_SIGNS = Object.fromEntries(BIG.map((name, i) => [name, i]));
export const BANNER_GLSL = /* glsl */`vec2 bannerAt( const in float metres, const in float up, const in float row ) { return vec2( metres / ${BANNER.metres.toFixed(1)}, 1.0 - ( row + 1.0 - clamp( up, 0.015, 0.985 ) ) * ${(ROW / H).toFixed(6)} ); }`;
