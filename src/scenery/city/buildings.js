/**
 * What gets built on a plot.
 *
 * Every design draws into the fabric (fabric.js) in the plot's own frame: x
 * along the street, the front at z 0, the back at z -d. A town is made of a few
 * ways of building repeated in different sizes, so there are a dozen here, each
 * with a base you can walk into, a body, and a top that is not just an edge.
 *
 * `out`, given for the ones along the lap, takes their boards: sign(a, b, c, d,
 * spot) as in signs.js, name(design), a name for the whole building, and
 * mural(), what is painted on the next blind end of a row.
 */
import { BIG_SIGNS, bigSign, posterSign, SHOP_SIGNS, shopSign } from '../signs.js';
import { inset, outline } from './fabric.js';

const { rect, round, cut, notch, oval, bow } = outline;
const pick = (r, list) => list[Math.floor(r() * list.length)];
const between = (r, a, b) => a + r() * (b - a);

const STONES = [0xffffff, 0xf4ead9, 0xe9e6e2, 0xf1dcc4, 0xdfe0dc];
const RENDERS = [0xe8e2d4, 0xd9cfbd, 0xefece4, 0xd8c3a8, 0xcfd4d2, 0xe6d4c2];
const PLASTERS = [0xcfa566, 0x86a7b3, 0xd9c9a8, 0xb3735c, 0x8ca48b, 0xe6decf, 0xc4958b, 0x6d8aa1, 0xccb482, 0xd9d2d8];
const AWNINGS = [0x7d2430, 0x28503f, 0x24456a, 0xb8872f, 0xd8d2c2, 0x5a5d5e];

/** The name of a shop on a board, `high` metres tall, in the middle of x0...x1. */
function shopBoard(f, out, r, x0, x1, y, high, z) {
  if (!out || r() < 0.12) return; const wide = Math.min(x1 - x0 - 0.3, high * 6.1), tall = wide / 6.1, c = (x0 + x1) / 2; f.box(c - wide / 2 - 0.03, y - 0.03, z - 0.07, c + wide / 2 + 0.03, y + tall + 0.03, z, 'plaster', { colour: 0x35312b, under: true });
  out.sign([c - wide / 2, y, z + 0.012], [c + wide / 2, y, z + 0.012], [c + wide / 2, y + tall, z + 0.012], [c - wide / 2, y + tall, z + 0.012], shopSign(Math.floor(r() * SHOP_SIGNS)));
}
/** The name of the building, `high` metres tall with its middle at c. */
function nameBoard(f, out, design, c, y, high, z) {
  const spot = out?.name(design); if (!spot) return; const wide = high * 9.14;
  f.box(c - wide / 2 - 0.05, y - 0.05, z - 0.14, c + wide / 2 + 0.05, y + high + 0.05, z, 'metal', { colour: 0x2b2f33, under: true }); out.sign([c - wide / 2, y, z + 0.012], [c + wide / 2, y, z + 0.012], [c + wide / 2, y + high, z + 0.012], [c - wide / 2, y + high, z + 0.012], spot);
}
/** Names for the larger buildings, each used in turn. */
export function makeNames() {
  const list = { gallery: ['GRAND ARCADE', 'BAYVIEW PLAZA', 'QUAYSIDE'], crate: ['HOTEL MERIDIAN'], civic: ['CITY HALL'], carpark: ['CENTRAL PARKING'], fillet: ['HARBOUR BANK'], ribbed: ['NORTHSTAR'] }, given = {};
  return (design) => { if (!list[design]) return null; given[design] = (given[design] ?? -1) + 1; const name = list[design][given[design]]; return name ? bigSign(BIG_SIGNS[name]) : null; };
}

/** Adverts painted on the ends of the terraces: posters as tall as the house, each one once. */
export function makeMurals() {
  const order = [7, 5, 1, 8, 11, 3]; let next = 0;
  return () => posterSign(order[next++ % order.length]);
}

/** Machines on a roof: a louvred screen, lift housings, a few boxes. */
function plant(f, r, poly, y, { high = 4.2, set = 3.6, colour = 0xffffff } = {}) {
  const box = bounds(inset(poly, set)), w = box.x1 - box.x0, d = box.z1 - box.z0;
  if (w < 5 || d < 5) return;
  const x0 = box.x0 + w * between(r, 0, 0.18), x1 = box.x1 - w * between(r, 0, 0.18), z0 = box.z0 + d * between(r, 0, 0.15), z1 = box.z1 - d * between(r, 0, 0.15);
  f.box(x0, y, z0, x1, y + high, z1, 'louvre', { colour, top: 'roof', floor: 0.34 });
  const w2 = between(r, 3.2, 5.5), x = between(r, x0 + w2 / 2, Math.max(x0 + w2 / 2, x1 - w2 / 2)), z = (z0 + z1) / 2;
  f.box(x - w2 / 2, y + high, z - 2, x + w2 / 2, y + high + between(r, 1.6, 3), z + 2, 'plaster', { colour: 0xcdcbc4, top: 'roof' });
  for (let i = 0; i < 3; i++) { const a = between(r, box.x0, box.x1 - 2), b = between(r, box.z0, box.z1 - 2); f.box(a, y, b, a + between(r, 1.2, 2.4), y + between(r, 0.9, 1.9), b + between(r, 1.2, 2.2), 'metal', { colour: 0xb4b9ba }); }
}
function bounds(poly) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, x1, z0, z1 }; }
const mast = (f, x, z, y, high) => { f.post(x, z, 0.12, y, y + high * 0.55, 'metal', { colour: 0xc8cccd, sides: 6, foot: 0.24 }); f.post(x, z, 0.03, y + high * 0.55, y + high, 'metal', { colour: 0xc8cccd, sides: 5, foot: 0.12 }); };

/** The ground floor of something tall: glass set back behind columns, and a slab over the door. */
function lobby(f, r, x0, z0, x1, z1, high, { stone = 0xffffff, step = 7.5, porch = 2.6, deep = 2.4 } = {}) {
  const w = x1 - x0;
  f.walls(rect(x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - deep), 0, high, 'lobby', { bay: 3, floor: high });
  const n = Math.max(2, Math.round(w / step));
  for (let i = 0; i <= n; i++) { const x = x0 + 0.45 + (w - 0.9) * i / n; f.box(x - 0.42, 0, z1 - 0.9, x + 0.42, high, z1 - 0.06, 'ashlar', { colour: stone, top: null }); }
  f.lid(rect(x0, z1 - deep, x1, z1), high, 'plaster', { colour: 0xd9d8d2, up: false });
  if (porch) { const c = x0 + w * between(r, 0.3, 0.7), hw = Math.min(6.5, w * 0.28); f.box(c - hw, high * 0.62, z1 - 0.4, c + hw, high * 0.62 + 0.32, z1 + porch, 'metal', { colour: 0xd4d7d6, under: true }); }
}

// ---------- tall ----------

/** Glass, with corners you could roll a ball round. */
function fillet(f, r, { w, d, h }, out) {
  const x = w / 2, base = 6.4, step = base + 7.8, look = pick(r, ['blue', 'blue', 'green']), body = round(-x + 1.5, -d + 1.5, x - 1.5, -3, Math.min(6.5, w * 0.2));
  lobby(f, r, -x, -d, x, 0, base);
  f.walls(rect(-x, -d, x, 0), base, step, 'grid', { bay: 3, floor: 3.9, colour: 0xf2efe8 }); f.lid(rect(-x, -d, x, 0), step); f.parapet(rect(-x, -d, x, 0), step, 1.1);
  f.walls(body, step, h, look, { bay: 1.5, floor: 3.9 });
  nameBoard(f, out, 'fillet', 0, step - 1.75, 1.25, 0.16); const crown = inset(body, 1.6); f.lid(body, h); f.walls(crown, h, h + 7.8, look, { bay: 1.5, floor: 3.9 }); f.lid(crown, h + 7.8); plant(f, r, crown, h + 7.8, { high: 3.4, set: 2.5 });
}

/** Two blades side by side, one taller, with a dark seam between them. */
function blades(f, r, { w, d, h }) {
  const x = w / 2, seam = between(r, -0.12, 0.12) * w, tall = r() < 0.5 ? -1 : 1, base = 7, [a, b] = tall < 0 ? [h, h * between(r, 0.74, 0.86)] : [h * between(r, 0.74, 0.86), h];
  lobby(f, r, -x, -d, x, 0, base, { stone: 0xb9bdbd });
  f.lid(rect(-x, -d, x, 0), base); f.parapet(rect(-x, -d, x, 0), base, 1);
  const left = rect(-x + 1, -d + 3.5, seam - 1, -2), right = rect(seam + 1, -d + 1, x - 1, -4.5), core = rect(seam - 1, -d + 5, seam + 1, -6);
  f.walls(left, base, a, 'smoke', { bay: 1.6, floor: 3.8 }); f.walls(right, base, b, 'blue', { bay: 1.5, floor: 3.9 }); f.walls(core, base, Math.min(a, b) - 2, 'metal', { colour: 0x5b6266 });
  for (const [p, y] of [[left, a], [right, b]]) { f.lid(p, y); f.parapet(p, y, 2.6, 0.3, 'smoke'); plant(f, r, p, y, { high: 3.4 }); }
  mast(f, (tall < 0 ? -x + 1 + seam - 1 : seam + x) / 2, -d / 2, Math.max(a, b) + 3.4, between(r, 14, 26));
}

/** Concrete ribs from the pavement to the sky. */
function ribbed(f, r, { w, d, h }, out) {
  const x = w / 2, base = 9, body = rect(-x, -d, x, 0), tone = pick(r, [0xffffff, 0xf3e9da, 0xdedfdc]);
  f.walls(rect(-x + 2.6, -d + 1, x - 2.6, -2.6), 0, base, 'lobby', { bay: 3.2, floor: base });
  const n = Math.max(3, Math.round(w / 6.4)); for (let i = 0; i <= n; i++) for (const z of [-0.5, -d + 0.5]) { const c = -x + 0.5 + (w - 1) * i / n; f.box(c - 0.5, 0, z - 0.5, c + 0.5, base, z + 0.5, 'concrete', { colour: tone, top: null }); }
  f.lid(body, base, 'plaster', { colour: 0xcfcdc5, up: false });
  f.walls(body, base, h, 'ribs', { bay: 1.6, floor: 3.8, pier: 0.9, colour: tone, end: 0xb3aea2 }); f.lid(body, h); f.parapet(body, h, 3.2, 0.5, 'concrete', { colour: tone }); plant(f, r, body, h, { high: 4.4 }); nameBoard(f, out, 'ribbed', 0, base - 1.35, 1.1, -2.2);
}

/** Stone, stepping back twice on the way up. */
function stepped(f, r, { w, d, h }, out) {
  const tone = pick(r, STONES), x = w / 2, base = 5.2;
  let p = rect(-x, -d, x, 0), y = base;
  shopfront(f, r, -x, -d, x, 0, base, { stone: tone, out });
  f.box(-x - 0.25, base, -d, x + 0.25, base + 0.5, 0.25, 'ashlar', { colour: tone, under: true }); y += 0.5;
  for (const [share, back] of [[0.52, 0], [0.8, 3.2], [1, 3.4]]) {
    if (back) { p = inset(p, back); if (bounds(p).x1 - bounds(p).x0 < 9) break; }
    const top = h * share; f.walls(p, y, top, 'stone', { bay: 2.7, floor: 3.6, pier: 1.1, colour: tone, end: tone, endLook: 'ashlar' }); f.lid(p, top);
    f.parapet(inset(p, -0.25), top - 0.3, 1.5, 0.6, 'ashlar', { colour: tone }); y = top;
  }
  plant(f, r, p, h, { high: 3.6 }); if (r() < 0.4) mast(f, 0, -d / 2, h + 3.6, between(r, 10, 20));
}

/** White bands and window bands, turning the corner without a break. */
function banded(f, r, { w, d, h }) {
  const x = w / 2, base = 5, body = round(-x, -d, x, 0, between(r, 3, 6)), tone = pick(r, [0xffffff, 0xf2ead8, 0xdbe3e6]);
  lobby(f, r, -x + 0.8, -d + 0.8, x - 0.8, -0.6, base, { stone: 0xc9cbc8 });
  f.lid(body, base, 'plaster', { colour: 0xd9d8d2, up: false }); f.walls(body, base, h, 'ribbon', { bay: 1.5, floor: 3.7, colour: tone }); f.lid(body, h); f.parapet(body, h, 1.4, 0.35, 'plaster', { colour: tone }); plant(f, r, body, h);
}

/** An egg-crate of concrete, with an empty frame of it left standing on the roof. */
function crate(f, r, { w, d, h }, out) {
  const x = w / 2, base = 5.4, body = r() < 0.5 ? cut(-x, -d, x, 0, 3.4) : rect(-x, -d, x, 0), tone = pick(r, [0xffffff, 0xefe3cf, 0xe3e6e6]);
  lobby(f, r, -x + 0.4, -d + 0.4, x - 0.4, -0.4, base);
  f.lid(body, base, 'plaster', { colour: 0xd9d8d2, up: false }); f.walls(body, base, h, 'grid', { bay: 3, floor: 3.6, colour: tone, pier: 0.5, end: 0xc9c2b3 }); f.lid(body, h); f.parapet(body, h, 1.2, 0.4, 'plaster', { colour: 0xd8d2c4 });
  plant(f, r, body, h, { set: 5 }); nameBoard(f, out, 'crate', 0, base + 0.25, 1.05, 0.16);
  const n = Math.round(w / 6); for (let i = 0; i <= n; i++) { const c = -x + 0.6 + (w - 1.2) * i / n; f.box(c - 0.25, h + 1.2, -d + 0.4, c + 0.25, h + 5, -d + 0.9, 'plaster', { colour: 0xd8d2c4, top: null }); f.box(c - 0.25, h + 1.2, -0.9, c + 0.25, h + 5, -0.4, 'plaster', { colour: 0xd8d2c4, top: null }); f.box(c - 0.2, h + 5, -d + 0.4, c + 0.2, h + 5.4, -0.4, 'plaster', { colour: 0xd8d2c4, under: true }); }
}

/** Corners sliced off, wider and wider toward the top. */
function flared(f, r, { w, d, h }) {
  const x = w / 2, base = 6, look = pick(r, ['blue', 'green']), low = cut(-x + 1, -d + 1, x - 1, -2, 1.2), high = cut(-x + 2.5, -d + 2.5, x - 2.5, -3.5, Math.min(8.5, w * 0.28));
  lobby(f, r, -x, -d, x, 0, base, { stone: 0xd8d8d2 }); f.lid(rect(-x, -d, x, 0), base); f.parapet(rect(-x, -d, x, 0), base, 1);
  f.walls(low, base, h, look, { bay: 1.5, floor: 3.9, to: high }); f.lid(high, h); f.parapet(high, h, 4, 0.3, 'smoke'); plant(f, r, high, h, { high: 4.6, set: 3 }); mast(f, 0, -d / 2, h + 4, between(r, 18, 34));
}

/** An oval tower with a dark waist two thirds up. */
function drum(f, r, { w, d, h }) {
  const rx = w / 2 - 1, rz = d / 2 - 1, p = oval(0, -d / 2, rx, rz, 32), base = 6, waist = Math.round(h * 0.62 / 3.9) * 3.9 + base, look = pick(r, ['green', 'blue', 'ribbon']);
  f.walls(oval(0, -d / 2, rx - 1.4, rz - 1.4, 24), 0, base, 'lobby', { bay: 3, floor: base }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; f.post(Math.cos(a) * (rx - 0.6), -d / 2 + Math.sin(a) * (rz - 0.6), 0.42, 0, base, 'plaster', { colour: 0xd5d4ce }); }
  f.lid(p, base, 'plaster', { colour: 0xd9d8d2, up: false }); f.walls(p, base, waist, look, { bay: 1.5, floor: 3.9 }); f.walls(inset(p, 1.1), waist, waist + 3.6, 'louvre', { bay: 3, floor: 0.34 }); f.lid(p, waist); f.lid(p, waist + 3.6, 'plaster', { up: false });
  f.walls(p, waist + 3.6, h, look, { bay: 1.5, floor: 3.9 }); f.lid(p, h); f.parapet(p, h, 3.4, 0.3, look === 'ribbon' ? 'plaster' : 'smoke'); plant(f, r, p, h, { set: 5.5 });
}

/** Flats: a balcony to every room that faces the street, stairs at both ends. */
function flats(f, r, { w, d, h }, out) {
  const x = w / 2, base = 4.4, tone = pick(r, RENDERS), accent = pick(r, [0xb98a72, 0x8fa3a8, 0xc9b48a, 0xa3ad9a, 0xd9d3c6]), look = r() < 0.45 ? 'terrace' : 'balcony', end = Math.min(4.2, w * 0.14);
  shopfront(f, r, -x, -d, x, 0, base, { stone: tone, out });
  f.box(-x - 0.2, base, -d, x + 0.2, base + 0.45, 0.9, 'plaster', { colour: tone, under: true });
  const y = base + 0.45, body = rect(-x + end, -d + 0.8, x - end, -0.8);
  f.walls(body, y, h, look, { bay: 4.3, floor: 3.1, colour: tone, only: (i) => i === 0 || i === 2 }); f.lid(body, h);
  for (const s of [-1, 1]) { const a = s < 0 ? -x : x - end, p = rect(a, -d, a + end, 0); f.walls(p, y, h + 2.6, 'render', { bay: 2.8, floor: 3.1, pier: 0.6, colour: accent, end: accent }); f.lid(p, h + 2.6); }
  f.parapet(body, h, 1.2, 0.3, 'plaster', { colour: tone });
  for (let i = 0; i < 2; i++) { const a = between(r, -x + end + 3, x - end - 3); f.box(a - 2, h, -d / 2 - 2, a + 2, h + 3.6, -d / 2 + 2, 'plaster', { colour: tone, top: 'roof' }); }
  for (let i = 0; i < 4; i++) { const a = between(r, -x + end + 2, x - end - 2); f.post(a, between(r, -d + 3, -3), 0.95, h, h + 2.1, 'metal', { colour: 0xc6cbcc, cap: true, sides: 12 }); }
}

// ---------- low ----------

/** Shops along the street: piers, big panes, a fascia, some with an awning out. */
function shopfront(f, r, x0, z0, x1, z1, high, { stone = 0xd8d2c4, awnings = 0.45, bay = 5.2, out = null } = {}) {
  const w = x1 - x0, n = Math.max(1, Math.round(w / bay)), unit = w / n;
  f.walls(rect(x0, z0, x1, z1), 0, high, 'shop', { bay: unit, floor: high, colour: stone });
  for (let i = 0; i < n; i++) if (r() < awnings) awning(f, x0 + unit * i + 0.35, x0 + unit * (i + 1) - 0.35, high - 0.95, z1, pick(r, AWNINGS));
  if (out) for (let i = 0; i < n; i++) shopBoard(f, out, r, x0 + unit * i + 0.3, x0 + unit * (i + 1) - 0.3, high - 0.68, 0.54, z1 + 0.09);
}
function awning(f, x0, x1, y, z, colour, out = 1.7) {
  f.sheet([x0, y - 0.62, z + out], [x1, y - 0.62, z + out], [x1, y, z + 0.03], [x0, y, z + 0.03], 'plaster', { colour, both: true });
  f.sheet([x0, y - 0.86, z + out], [x1, y - 0.86, z + out], [x1, y - 0.62, z + out], [x0, y - 0.62, z + out], 'plaster', { colour, both: true });
}

/** A terrace of shophouses: painted plaster, arcade below, shutters above, tiles on top. */
function shophouses(f, r, { w, d }, out) {
  const n = Math.max(1, Math.round(w / 6)), u = w / n, walk = 2.5;
  let last = -1;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + u * i, x1 = x0 + u; let c = Math.floor(r() * PLASTERS.length); if (c === last) c = (c + 1) % PLASTERS.length; last = c;
    const paint = PLASTERS[c], low = 3.9, floors = r() < 0.35 ? 3 : 2, y1 = low + floors * 3.7, eave = y1 + 0.5, ridge = eave + 2.3, white = 0xeee9dd;
    // The five-foot way: the shop stands back behind the columns.
    f.walls(rect(x0, -d, x1, -walk), 0, low, 'shop', { bay: u, floor: low, colour: paint, only: (k) => k === 0 });
    f.lid(rect(x0, -walk, x1, 0), low, 'plaster', { colour: white, up: false });
    for (const x of [x0, x1 - 0.42]) f.box(x, 0, -0.5, x + 0.42, low, 0, 'plaster', { colour: paint, top: null });
    f.box(x0, low - 0.62, -0.32, x1, low, -0.02, 'plaster', { colour: paint, under: true, top: null });
    const front = rect(x0 + 0.24, -d, x1 - 0.24, -0.1), look = r() < 0.55 ? 'shophouse' : 'shutter';
    f.walls(front, low, y1, look, { bay: (u - 0.5) / 3, floor: 3.7, colour: paint, only: (k) => k === 0 });
    for (const x of [x0, x1 - 0.24]) f.box(x, low, -0.3, x + 0.24, y1, 0.04, 'plaster', { colour: white, top: null });
    for (let k = 0; k <= floors; k++) f.box(x0, low + k * 3.7 - 0.12, -0.3, x1, low + k * 3.7 + 0.12, 0.12 + (k === floors ? 0.16 : 0), 'plaster', { colour: white, under: true });
    f.box(x0, y1 + 0.12, -0.4, x1, eave, 0.1, 'plaster', { colour: paint, top: null });
    const half = d / 2, tile = pick(r, [0xb0673f, 0xa65a38, 0xb87650, 0x9a5a40]);
    f.sheet([x0, eave - 0.1, 0.5], [x1, eave - 0.1, 0.5], [x1, ridge, -half], [x0, ridge, -half], 'tiles', { colour: tile }); f.sheet([x1, eave, -d], [x0, eave, -d], [x0, ridge, -half], [x1, ridge, -half], 'tiles', { colour: tile });
    f.box(x0, eave - 0.24, 0.3, x1, eave - 0.1, 0.5, 'plaster', { colour: white, under: true });
    // Party walls stand up between the roofs.
    for (const x of i === n - 1 ? [x0, x1 - 0.2] : [x0]) for (const [za, zb, ya, yb] of [[0.1, -half, eave, ridge], [-half, -d, ridge, eave]]) {
      f.sheet([x, ya, za], [x, yb, zb], [x, yb + 0.4, zb], [x, ya + 0.4, za], 'plaster', { colour: white, both: true }); f.sheet([x + 0.2, ya, za], [x + 0.2, yb, zb], [x + 0.2, yb + 0.4, zb], [x + 0.2, ya + 0.4, za], 'plaster', { colour: white, both: true });
      f.sheet([x, ya + 0.4, za], [x + 0.2, ya + 0.4, za], [x + 0.2, yb + 0.4, zb], [x, yb + 0.4, zb], 'plaster', { colour: white, both: true });
    }
    const rest = rect(x0, -d, x1, -walk), back = { colour: paint, only: (k) => k === 2 };
    f.walls(rest, 0, y1 + 0.5, 'plaster', { colour: paint, only: (k) => k & 1 });
    f.walls(rest, 0, low, 'plaster', back); f.walls(rest, low, y1, 'cottage', { ...back, bay: u / 2, floor: 3.7 }); f.walls(rest, y1, y1 + 0.5, 'plaster', back);
    for (const [a, b, x] of [[-d, 0, x0], [0, -d, x1]]) f.sheet([x, eave, a], [x, eave, b], [x, ridge, -half], [x, ridge, -half], 'plaster', { colour: paint });
    for (const [a, b, x] of [[-walk, -0.3, x0], [-0.3, -walk, x1]]) f.sheet([x, low, a], [x, low, b], [x, y1 + 0.5, b], [x, y1 + 0.5, a], 'plaster', { colour: paint });
    if (r() < 0.55) awning(f, x0 + 0.4, x1 - 0.4, low - 0.4, 0, pick(r, AWNINGS), 1.3);
    shopBoard(f, out, r, x0 + 0.5, x1 - 0.5, low + 0.16, 0.47, 0.06);
    // At the ends of the row the wall is seen: an advert painted up it, and the
    // windows of the stairs and the kitchens on either side.
    for (const side of [-1, 1]) {
      if (i !== (side < 0 ? 0 : n - 1)) continue;
      const x = side < 0 ? x0 : x1, foot = low + 0.3, tall = y1 - foot - 0.3, wide = tall * 2 / 3, across = (z, w, off) => [[x + side * off, z + side * w / 2], [x + side * off, z - side * w / 2]];
      for (const z of [-half - wide / 2 - 1.7, -half + wide / 2 + 1.7]) for (let k = 0; k < floors; k++) {
        const [[xa, a], [, b]] = across(z, 2.4, 0.03), y = low + k * 3.7; f.sheet([xa, y, a], [xa, y, b], [xa, y + 3.7, b], [xa, y + 3.7, a], 'cottage', { colour: paint, bay: 2.4, floor: 3.7 });
      }
      if (out) { const [[xa, a], [, b]] = across(-half, wide, 0.045); out.sign([xa, foot, a], [xa, foot, b], [xa, foot + tall, b], [xa, foot + tall, a], out.mural()); }
    }
  }
}

/** A brick walk-up over shops. */
function walkup(f, r, { w, d, h }, out) {
  const x = w / 2, low = 4.5, tone = pick(r, [0xffffff, 0xf0dcc8, 0xe0c4b0, 0xd9d5cc]), trim = 0xd8d1c1;
  shopfront(f, r, -x, -d, x, 0, low, { stone: trim, awnings: 0.6, out });
  f.box(-x - 0.15, low, -d, x + 0.15, low + 0.4, 0.22, 'plaster', { colour: trim, under: true });
  const body = rect(-x, -d, x, 0); f.walls(body, low + 0.4, h, 'brick', { bay: 2.5, floor: 3.4, pier: 0.7, colour: tone, end: 0xb08f7c }); f.lid(body, h);
  f.parapet(inset(body, -0.3), h - 0.25, 1.4, 0.65, 'plaster', { colour: trim }); plant(f, r, body, h, { high: 2.4, set: 2.5 });
  for (let i = 0; i < 2; i++) { const a = between(r, -x + 2, x - 2); f.box(a - 0.6, h, -d + 1.5, a + 0.6, h + 2.6, -d + 2.5, 'bricks', { colour: tone, top: 'roof' }); }
}

/** White, three or four floors, with a corner turned in one long curve. */
function deco(f, r, { w, d, h }, out) {
  const x = w / 2, low = 4.8, tone = pick(r, [0xf1ece0, 0xe9e2d2, 0xf0e4d4]), body = round(-x, -d, x, 0, Math.min(6, d * 0.3), 9);
  f.walls(body, 0, low, 'shop', { bay: 4.8, floor: low, colour: tone }); f.walls(body, low, h, 'ribbon', { bay: 2.4, floor: 3.8, colour: tone });
  for (let y = low; y <= h + 0.1; y += (h - low) / Math.max(1, Math.round((h - low) / 3.8))) { const p = inset(body, y > h - 0.5 ? -0.55 : -0.35); f.walls(p, y - 0.16, y + 0.16, 'plaster', { colour: tone }); f.lid(p, y + 0.16, 'plaster', { colour: tone }); f.lid(p, y - 0.16, 'plaster', { colour: tone, up: false }); }
  f.lid(body, h + 0.17); f.parapet(body, h, 1.5, 0.4, 'plaster', { colour: tone }); plant(f, r, body, h, { high: 2.4, set: 4 });
  for (let i = 0; i < 4; i++) { const a = between(r, -x + 6, x - 9); if (r() < 0.6) awning(f, a, a + 3.6, low - 0.8, 0, pick(r, AWNINGS)); }
  for (let a = -x + 6.2; a + 4.6 < x - 6; a += 5.1) shopBoard(f, out, r, a, a + 4.6, low - 0.72, 0.5, 0.1);
}

/** Columns two floors high on a stone base, under a deep cornice. */
function civic(f, r, { w, d, h }, out) {
  const x = w / 2, base = 4.2, top = Math.max(13, h - 2.6), tone = 0xf3ecdc, step = 4.6, wing = Math.min(12, w * 0.2);
  f.walls(rect(-x, -d, x, 0), 0, base, 'stone', { bay: step, floor: base, colour: tone, pier: 1.2, end: tone, endLook: 'ashlar' });
  f.box(-x - 0.3, base, -d, x + 0.3, base + 0.45, 0.35, 'ashlar', { colour: tone, under: true });
  const y = base + 0.45, porch = rect(-x + wing, -d, x - wing, -3.4);
  f.walls(porch, y, top, 'stone', { bay: step, floor: (top - y) / 2, colour: tone, only: (i) => i === 0 }); f.lid(rect(-x + wing, -3.4, x - wing, 0), y + 0.01, 'ashlar', { colour: tone }); f.lid(rect(-x + wing, -3.4, x - wing, 0), top, 'plaster', { colour: 0xe5dfd0, up: false });
  for (const s of [-1, 1]) { const a = s < 0 ? -x : x - wing, p = rect(a, -d, a + wing, 0); f.walls(p, y, top, 'stone', { bay: 3.6, floor: (top - y) / 2, colour: tone, pier: 1.4, end: tone, endLook: 'ashlar' }); }
  f.walls(rect(-x + wing, -d, x - wing, 0), y, top, 'stone', { bay: step, floor: (top - y) / 2, colour: tone, only: (i) => i === 2 });
  const n = Math.max(2, Math.round((w - wing * 2) / step));
  for (let i = 0; i < n; i++) { const c = -x + wing + (w - wing * 2) * (i + 0.5) / n; f.box(c - 0.85, y, -1.75, c + 0.85, y + 0.45, -0.05, 'plaster', { colour: 0xe2dac8 }); f.post(c, -0.9, 0.56, y + 0.45, top - 0.75, 'plaster', { colour: 0xe6dfce, sides: 16, foot: 0.68 }); f.box(c - 0.8, top - 0.75, -1.7, c + 0.8, top, -0.1, 'plaster', { colour: 0xe2dac8, under: true }); }
  const body = rect(-x, -d, x, 0); f.walls(inset(body, -0.2), top, top + 1.1, 'ashlar', { colour: tone }); f.box(-x - 0.95, top + 1.1, -d - 0.6, x + 0.95, top + 1.65, 0.95, 'plaster', { colour: 0xe6dfce, under: true, top: 'roof' });
  f.parapet(body, top + 1.65, 1.2, 0.5, 'plaster', { colour: 0xe2dac8 }); nameBoard(f, out, 'civic', 0, top + 1.72, 1.05, 0.12);
  if (w > 44) { // a drum and a dome over the middle
    const c = -d / 2, rr = Math.min(8.5, d * 0.3), y2 = top + 1.65; f.walls(oval(0, c, rr + 1, rr + 1, 28), y2, y2 + 2, 'ashlar', { colour: tone }); f.lid(oval(0, c, rr + 1, rr + 1, 28), y2 + 2);
    f.walls(oval(0, c, rr, rr, 28), y2 + 2, y2 + 8, 'stone', { bay: 3, floor: 6, colour: tone });
    { const lip = oval(0, c, rr + 0.95, rr + 0.95, 28); f.lid(lip, y2 + 7.55, 'plaster', { colour: 0xe6dfce, up: false }); f.walls(lip, y2 + 7.55, y2 + 8.02, 'plaster', { colour: 0xe6dfce }); f.lid(lip, y2 + 8.02, 'plaster', { colour: 0xe6dfce }); }
    let a = oval(0, c, rr + 0.5, rr + 0.5, 28), ya = y2 + 8; for (let i = 1; i <= 7; i++) { const t = i / 7 * Math.PI / 2, rad = Math.max(0.6, Math.cos(t) * (rr + 0.5)), b = oval(0, c, rad, rad, 28), yb = y2 + 8 + Math.sin(t) * rr * 0.95; f.walls(a, ya, yb, 'plaster', { colour: 0x8fa79a, to: b, bay: 3, floor: 3 }); a = b; ya = yb; }
    f.post(0, c, 0.5, ya, ya + 3.2, 'plaster', { colour: 0xe6dfce, sides: 10, foot: 0.8 }); f.post(0, c, 0.05, ya + 3.2, ya + 6, 'metal', { colour: 0xc9a45c, sides: 6, foot: 0.3 });
  }
}

/** Shops on three floors behind one long front: panels, tall glass, a canopy the length of it. */
function gallery(f, r, { w, d, h }, out) {
  const x = w / 2, low = 5.6, tone = pick(r, [0xe4e0d6, 0xd9d9d4, 0xcfc4b2]), body = bow(-x, -d, x, -1.6, 1.6);
  f.walls(body, 0, low, 'shop', { bay: 5.6, floor: low, colour: 0xc9c6bd });
  f.box(-x, low, -d, x, low + 0.45, 2.6, 'metal', { colour: 0xe3e5e3, under: true });
  // Solid panel, broken by bays of glass the full height.
  const n = Math.max(3, Math.round(w / 13)); let from = -x;
  for (let i = 0; i < n; i++) { const to = -x + w * (i + 1) / n, glass = (i + (w > 60 ? 0 : 1)) % 2 === 0, z = glass ? -1.4 : -0.6; f.walls(rect(from, -d, to, z), low + 0.45, glass ? h + 1.6 : h, glass ? 'smoke' : 'concrete', { bay: glass ? 1.6 : 3.2, floor: glass ? 3.8 : 3, colour: glass ? 0xffffff : tone }); f.lid(rect(from, -d, to, z), glass ? h + 1.6 : h); from = to; }
  plant(f, r, rect(-x, -d, x, 0), h, { high: 3 }); nameBoard(f, out, 'gallery', 0, low + 0.55, 1.15, 2.5);
  if (out) for (let i = 0, m = Math.round(w / 5.6); i < m; i++) shopBoard(f, out, r, -x + w * i / m + 0.4, -x + w * (i + 1) / m - 0.4, low - 0.72, 0.56, 0.14);
}

/** Parking on every floor. */
function carpark(f, r, { w, d, h }, out) {
  const x = w / 2, body = rect(-x, -d, x, 0), n = Math.max(3, Math.round(h / 3));
  f.walls(body, 0, n * 3, 'decks', { bay: 8, floor: 3, pier: 0.5, end: 0xb0aca1 }); f.lid(body, n * 3); f.parapet(body, n * 3, 1.1, 0.2, 'concrete');
  f.box(x - 5.5, 0, -4.6, x - 0.8, n * 3 + 3.4, 0.6, 'plaster', { colour: pick(r, [0xb55a3a, 0x4a6f86, 0xd1a23f]), top: 'roof' }); nameBoard(f, out, 'carpark', -2, 3.05, 0.85, 0.14);
}

/** The one-material block that fills streets nobody drives down. */
function block(f, r, { w, d, h }) {
  const x = w / 2, p = r() < 0.2 ? notch(-x, -d, x, 0, Math.min(3, w * 0.12)) : rect(-x, -d, x, 0), tall = h > 46;
  const look = tall ? pick(r, ['blue', 'green', 'smoke', 'ribbon', 'grid', 'ribs', 'balcony', 'terrace']) : pick(r, ['stone', 'brick', 'ribbon', 'balcony', 'stone', 'grid', 'brick']);
  const size = { blue: [1.5, 3.9], green: [1.5, 3.9], smoke: [1.6, 3.8], ribbon: [1.5, 3.7], grid: [3, 3.6], ribs: [1.6, 3.8], stone: [2.7, 3.6], brick: [2.5, 3.4], balcony: [4.2, 3.1], terrace: [4.4, 3.2] }[look];
  const tone = look === 'brick' ? pick(r, [0xffffff, 0xf0dcc8, 0xe7e2d8]) : pick(r, STONES), base = tall ? 5.5 : 4.4;
  f.walls(p, 0, base, tall ? 'lobby' : 'shop', { bay: tall ? 3 : 5, floor: base, colour: tone });
  f.walls(p, base, h, look, { bay: size[0], floor: size[1], colour: tone }); f.lid(p, h);
  if (look !== 'blue' && look !== 'green') f.parapet(p, h, 1.1, 0.35, 'plaster', { colour: 0xcfcabd });
  if (tall && r() < 0.5) { const q = inset(p, 3); f.walls(q, h, h + 7.2, look, { bay: size[0], floor: size[1], colour: tone }); f.lid(q, h + 7.2); plant(f, r, q, h + 7.2, { high: 3 }); } else plant(f, r, p, h, { high: tall ? 4 : 2.6, set: 2.6 });
}

export const designs = { fillet, blades, ribbed, stepped, banded, crate, flared, drum, flats, shophouses, walkup, deco, civic, gallery, carpark, block };
