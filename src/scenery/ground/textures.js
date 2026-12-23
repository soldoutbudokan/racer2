/**
 * What the ground is made of, painted once per page: a tile of cut turf, blade
 * by blade, a tile of wind-blown sand, one texture of grit and noise, and the
 * tufts that stand up out of the turf.
 */
import * as THREE from 'three';
import { makeRandom } from '../rng.js';
import { fillGaps } from '../forest/foliageAtlas.js';

const TAU = Math.PI * 2, clamp = (v) => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Value noise that repeats after `period` cells, summed over octaves; x and y
// run 0 to 1 across the tile. Returns about 0 to 1, 0.5 on average.
export function tiledNoise(name, cells, octaves) {
  const random = makeRandom(name), layers = [];
  for (let o = 0; o < octaves; o++) { const p = cells << o, v = new Float32Array(p * p); for (let i = 0; i < v.length; i++) v[i] = random(); layers.push({ p, v }); }
  return (x, y) => {
    let sum = 0, amp = 0.5, all = 0;
    for (const { p, v } of layers) {
      const fx = x * p, fy = y * p, xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi, u = tx * tx * (3 - 2 * tx), w = ty * ty * (3 - 2 * ty);
      const a = ((xi % p) + p) % p, b = (a + 1) % p, c = (((yi % p) + p) % p) * p, d = (((yi + 1) % p + p) % p) * p;
      sum += amp * ((v[c + a] * (1 - u) + v[c + b] * u) * (1 - w) + (v[d + a] * (1 - u) + v[d + b] * u) * w); all += amp; amp *= 0.5;
    }
    return sum / all;
  };
}

const once = new Map();
const keep = (key, make) => { if (!once.has(key)) once.set(key, make()); return once.get(key); };

// The average colour of a tile, linear: what its smallest mip level shows.
function average({ data }, opaque = false) {
  const linear = Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)), sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < data.length; i += 28) {
    if (opaque && data[i + 3] < 128) continue;
    for (let k = 0; k < 3; k++) sum[k] += linear[data[i + k]];
    n++;
  }
  return sum.map((v) => Math.max(1e-3, v / Math.max(1, n)));
}

// The ground is seen nearly edge on, so each read of it takes several probes
// along the line of sight, and every probe costs what a whole texture does.
// Each graphics preset sets the most that are worth it.
const edgeOn = new Map(); let probes = 2;
export function setGroundProbes(most) {
  if (most === probes) return;
  probes = most;
  for (const [t, wanted] of edgeOn) { t.anisotropy = Math.min(wanted, probes); t.needsUpdate = true; }
}

// Each circuit gets its own texture over the same pixels, because a circuit
// disposes of every texture it finds on its materials.
function texture({ data, width, height }, { colour = false, repeat = true, anisotropy = 8 } = {}) {
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(anisotropy, probes); t.needsUpdate = true;
  edgeOn.set(t, anisotropy); t.addEventListener('dispose', () => edgeOn.delete(t));
  return t;
}

const hsl = (h, s, l) => `hsl(${h.toFixed(0)} ${(s * 100).toFixed(0)}% ${(l * 100).toFixed(1)}%)`;

function rgbOf(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/**
 * Cut turf from above, blade by blade, the lowest first. A mower leaves blades
 * a few centimetres long, so close that no earth shows, but never level: grass
 * grows in clumps a few fingers across, with dark between them. Alpha is how high the
 * turf stands at each point, for land.js to look into it at a slant.
 */
const TURF_M = 2.6;
function paintTurf() {
  const S = 1024, N = 210000, CLUMPS = 34, px = new Float32Array(S * S * 4), random = makeRandom('turf'), rnd = (a, b) => a + random() * (b - a);
  const lean = tiledNoise('turf lean', 8, 2), patch = tiledNoise('turf patches', 3, 3), warp = tiledNoise('turf warp', 46, 2), swell = tiledNoise('turf swell', 5, 2);
  const greens = Array.from({ length: 48 }, () => rgbOf(rnd(57, 78), rnd(0.26, 0.40), 0.5)), straws = Array.from({ length: 16 }, () => rgbOf(rnd(42, 56), rnd(0.24, 0.36), 0.62));
  const clumps = Array.from({ length: CLUMPS * CLUMPS }, () => ({ x: random(), y: random(), r: rnd(0.62, 1.0), h: rnd(0.55, 1), tone: rnd(0.9, 1.1) }));
  // How high the turf stands and which clump a point belongs to.
  const stand = (x, y) => {
    const u = x * CLUMPS + (warp(x, y) - 0.5) * 1.3, v = y * CLUMPS + (warp(y, x) - 0.5) * 1.3, cu = Math.floor(u), cv = Math.floor(v);
    let high = 0, best = null;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const c = clumps[((cv + b + CLUMPS) % CLUMPS) * CLUMPS + (cu + a + CLUMPS) % CLUMPS], d = Math.hypot(cu + a + c.x - u, cv + b + c.y - v) / c.r, h = d < 1 ? c.h * Math.sqrt(1 - d * d) : 0;
      if (h > high) { high = h; best = c; }
    }
    return [high * (0.7 + 0.6 * swell(x, y)), best ? best.tone : 0.9];
  };
  // Roots first, then every blade in order of its height.
  const G = 256, grid = Array.from({ length: G * G }, (_, i) => stand((i % G + 0.5) / G, (Math.floor(i / G) + 0.5) / G));
  const BINS = 96, bins = Array.from({ length: BINS }, () => []);
  for (let i = 0; i < N; i++) {
    const x = random(), y = random(), [c, tone] = grid[Math.floor(y * G) * G + Math.floor(x * G)], h = clamp(0.16 + 0.42 * c + 0.42 * random());
    bins[Math.min(BINS - 1, Math.floor(h * BINS))].push(x, y, h, tone);
  }
  for (let i = 0; i < px.length; i += 4) { px[i] = 44; px[i + 1] = 46; px[i + 2] = 25; px[i + 3] = 0.04; }
  let n = 0;
  for (const bin of bins) for (let i = 0; i < bin.length; i += 4) {
    const x0 = bin[i], y0 = bin[i + 1], h = bin[i + 2], p = patch(x0, y0), len = rnd(8, 17); n++;
    const colour = random() < 0.04 + 0.2 * smooth(0.5, 0.78, p) ? straws[n % 16] : greens[n % 48];
    const light = mix(0.5, 0.82, h) * bin[i + 3] * rnd(0.76, 1.24), bend = rnd(-0.05, 0.05);
    let a = lean(x0, y0) * TAU * 1.5 + rnd(-1.1, 1.1), x = x0 * S, y = y0 * S;
    for (let k = 0; k < len; k++) {
      x += Math.cos(a); y += Math.sin(a); a += bend;
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, t = k / len, v = light * (0.70 + 0.48 * t), up = h * (0.72 + 0.28 * t);
      for (let c = 0; c < 4; c++) {
        const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy), o = ((((yi + (c >> 1)) & 1023) * S) + ((xi + (c & 1)) & 1023)) * 4;
        px[o] += (colour[0] * v - px[o]) * w; px[o + 1] += (colour[1] * v - px[o + 1]) * w; px[o + 2] += (colour[2] * v - px[o + 2]) * w; px[o + 3] += (up - px[o + 3]) * w;
      }
    }
  }
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < px.length; i += 4) { data[i] = px[i]; data[i + 1] = px[i + 1]; data[i + 2] = px[i + 2]; data[i + 3] = 255 * clamp(px[i + 3]); }
  return { data, width: S, height: S };
}

/** Dry sand from above: grains, and in alpha ripples a hand apart that split and join. */
const SAND_M = 5.0;
function paintSand() {
  const S = 1024, data = new Uint8Array(S * S * 4), bend = tiledNoise('sand bend', 3, 3), grain = tiledNoise('sand grain', 200, 2), broad = tiledNoise('sand broad', 5, 3), random = makeRandom('sand');
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = i / S, y = j / S, o = (j * S + i) * 4, phase = (y * 34 + (bend(x, y) - 0.5) * 9 + (bend(y, x) - 0.5) * 3) % 1, w = (phase + 1) % 1;
    // A ripple climbs gently and drops off sharply.
    const ripple = w < 0.72 ? w / 0.72 : (1 - w) / 0.28, strong = smooth(0.3, 0.62, broad(x, y));
    const v = 0.6 + (grain(x, y) - 0.5) * 0.12 + (broad(x + 0.37, y) - 0.5) * 0.1 + (random() - 0.5) * 0.05;
    data[o] = 255 * clamp(v * 1.06); data[o + 1] = 255 * clamp(v * 0.93); data[o + 2] = 255 * clamp(v * 0.72); data[o + 3] = 255 * (0.5 + (ripple - 0.5) * strong);
  }
  return { data, width: S, height: S };
}

/**
 * Four things in one texture: r crumbs of earth, g stones lying against each
 * other, b and a two soft noises for breaking edges and tinting fields.
 */
function paintGrit() {
  const S = 512, data = new Uint8Array(S * S * 4), random = makeRandom('grit');
  const crumbs = tiledNoise('crumbs', 24, 4), one = tiledNoise('grit one', 6, 5), two = tiledNoise('grit two', 5, 5), C = 46;
  const at = Array.from({ length: C * C }, () => ({ x: random(), y: random(), r: 0.36 + random() * 0.3, v: 0.62 + random() ** 1.5 * 0.38, tilt: random() * TAU }));
  const stretch = (v) => clamp((v - 0.5) * 1.75 + 0.5);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = i / S, y = j / S, o = (j * S + i) * 4, fx = x * C, fy = y * C, cx = Math.floor(fx), cy = Math.floor(fy);
    let best = 9, stone = null, sx = 0, sy = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const s = at[((cy + b + C) % C) * C + (cx + a + C) % C], dx = cx + a + s.x - fx, dy = cy + b + s.y - fy, d = Math.hypot(dx, dy) / s.r;
      if (d < best) { best = d; stone = s; sx = dx; sy = dy; }
    }
    const round = clamp(1 - best * best * 0.5), light = 0.5 + 0.5 * (Math.cos(stone.tilt) * sx + Math.sin(stone.tilt) * sy) + sy * 0.25;
    data[o] = 255 * clamp(0.5 + (crumbs(x, y) - 0.5) * 2.1);
    data[o + 1] = 255 * clamp(stone.v * (0.28 + 0.72 * Math.sqrt(round)) * (0.75 + 0.5 * light) * smooth(1.35, 0.9, best) + 0.1);
    data[o + 2] = 255 * stretch(one(x, y));
    data[o + 3] = 255 * stretch(two(x, y));
  }
  return { data, width: S, height: S };
}

/**
 * Pavement, 4.8 m of it: r concrete flags with their joints and stains, g the
 * joints between granite setts, b how dark years of feet and rain have left it.
 */
export const PAVING_M = 4.8;
function paintPaving() {
  const S = 512, data = new Uint8Array(S * S * 4), random = makeRandom('paving'), stain = tiledNoise('paving stain', 4, 4), pores = tiledNoise('paving pores', 90, 2), N = 8, M = 40;
  const flags = Array.from({ length: N * N }, () => random()), tilts = flags.map((v) => (v * 7.31) % 1), setts = Array.from({ length: M * M }, () => random());
  const gum = Array.from({ length: 70 }, () => [random() * S, random() * S, 1 + random() * 2.2, 0.5 + random() * 0.4]);
  // Distance to the nearest joint of a stretcher bond, in cells.
  const bond = (x, y, n) => { const row = Math.floor(y * n), u = (x * n + (row % 2) * 0.5) % n, col = Math.floor(u), fx = u - col, fy = y * n - row; return [Math.min(fx, 1 - fx), Math.min(fy, 1 - fy), row * n + col]; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = i / S, y = j / S, o = (j * S + i) * 4, [fx, fy, f] = bond(x, y, N), [gx, gy, g] = bond(x, y, M), w = stain(x, y), joint = 1 - smooth(0.008, 0.022, Math.min(fx, fy)), worn = 1 - smooth(0.02, 0.16, Math.min(fx, fy));
    let v = 0.62 + (flags[f] - 0.5) * 0.16 + (pores(x, y) - 0.5) * 0.2 + (w - 0.5) * 0.24 - worn * 0.05;
    v = mix(v, 0.26, joint * 0.85);
    data[o] = 255 * clamp(v);
    data[o + 1] = 255 * clamp((0.6 + (setts[g] - 0.5) * 0.34 + (pores(y, x) - 0.5) * 0.2) * mix(1, 0.42, 1 - smooth(0.06, 0.17, Math.min(gx, gy))));
    data[o + 2] = 255 * clamp((stain(y, x) - 0.5) * 1.7 + 0.5); data[o + 3] = 255 * mix(tilts[f], 0.5, joint);
  }
  for (const [x, y, r, k] of gum) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b < r * r) data[(((y + b) & 511) * S + ((x + a) & 511)) * 4] *= k;
  return { data, width: S, height: S };
}

/**
 * Tufts from the side, four across: cut turf at the foot of a kerb, grass a
 * few weeks after the mower, long grass gone to seed, and the weeds that come
 * up in it. Root at the bottom.
 */
function paintTufts() {
  const C = 256, W = C * 4, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = C;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }), random = makeRandom('tufts'), rnd = (a, b) => a + random() * (b - a);
  const blade = (x, len, lean, width, colour, droop = 0) => {
    const tx = x + lean * len, ty = C - 1 - len, mx = x + lean * len * 0.3, my = C - len * 0.62;
    const g = ctx.createLinearGradient(x, C, tx, ty); g.addColorStop(0, hsl(colour[0] - 6, colour[1] * 0.8, colour[2] * 0.42)); g.addColorStop(0.45, hsl(...colour)); g.addColorStop(1, hsl(colour[0] - 5, colour[1], Math.min(0.62, colour[2] * 1.32)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - width, C); ctx.quadraticCurveTo(mx - width * 0.8, my, tx, ty + droop); ctx.quadraticCurveTo(mx + width * 0.8, my, x + width, C); ctx.fill();
  };
  const green = (l = 1) => [rnd(60, 80), rnd(0.28, 0.44), rnd(0.25, 0.37) * l], straw = () => [rnd(46, 55), rnd(0.24, 0.36), rnd(0.34, 0.45)];
  const cell = (k, draw) => { ctx.save(); ctx.beginPath(); ctx.rect(k * C + 3, 0, C - 6, C); ctx.clip(); ctx.translate(k * C, 0); draw(); ctx.restore(); };
  // How far up the card grass reaches at x: a ragged hump, never a flat top.
  const humps = tiledNoise('tuft humps', 5, 3), reach = (x, k) => Math.sin(Math.max(0, Math.min(1, x / C)) * Math.PI) ** 0.6 * (0.55 + 0.75 * humps(x / C, k / 4 + 0.1));
  // A stand of blades across the card, those at the back first and darkest.
  const sward = (k, count, low, high, lean, dead) => { for (let i = 0; i < count; i++) { const x = rnd(8, C - 8); blade(x, rnd(low, high) * reach(x, k), rnd(-lean, lean) + (x - C / 2) / C * 0.35, rnd(0.8, 1.9), random() < dead ? straw() : green(0.66 + 0.46 * i / count)); } };
  cell(0, () => sward(0, 420, 60, 235, 0.42, 0.12));
  cell(1, () => sward(1, 380, 90, 250, 0.34, 0.14));
  cell(2, () => {
    sward(2, 330, 60, 205, 0.32, 0.26);
    for (let i = 0; i < 26; i++) {
      const x = rnd(34, C - 34), len = rnd(130, 236) * Math.min(1, reach(x, 2) + 0.25), lean = rnd(-0.2, 0.2) + (x - C / 2) / C * 0.25, c = [rnd(42, 52), rnd(0.22, 0.32), rnd(0.38, 0.5)];
      blade(x, len, lean, 0.9, c);
      ctx.strokeStyle = hsl(...c); ctx.lineWidth = 1.1;
      for (let s = 0; s < 9; s++) { const f = 1 - s * 0.02, px = x + lean * len * f, py = C - len * f, side = s % 2 ? 1 : -1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + side * rnd(2, 4), py - rnd(4, 8)); ctx.stroke(); }
    }
  });
  cell(3, () => {
    sward(3, 300, 50, 180, 0.4, 0.1);
    for (let i = 0; i < 30; i++) { const x = rnd(24, C - 24); blade(x, rnd(30, 84), rnd(-1.1, 1.1), rnd(3.5, 7), [rnd(74, 92), rnd(0.28, 0.4), rnd(0.22, 0.32)]); }
    for (let i = 0; i < 9; i++) {
      const x = rnd(36, C - 36), len = rnd(90, 190), lean = rnd(-0.25, 0.25); blade(x, len, lean, 0.9, green());
      const px = x + lean * len, py = C - len, r = rnd(4, 6.5); ctx.fillStyle = i % 3 ? hsl(48, 0.1, 0.8) : hsl(50, 0.72, 0.5);
      for (let q = 0; q < 9; q++) { ctx.beginPath(); ctx.ellipse(px + Math.cos(q / 9 * TAU) * r * 0.55, py + Math.sin(q / 9 * TAU) * r * 0.3, r * 0.42, r * 0.22, q / 9 * TAU, 0, TAU); ctx.fill(); }
      ctx.fillStyle = hsl(46, 0.7, 0.45); ctx.beginPath(); ctx.ellipse(px, py, r * 0.3, r * 0.2, 0, 0, TAU); ctx.fill();
    }
  });
  // Nor do they all start level: a card that met the ground in a straight line
  // would look like the edge of a mat. Blades further back begin higher up.
  const image = ctx.getImageData(0, 0, W, C), feet = tiledNoise('tuft feet', 11, 4);
  for (let x = 0; x < W; x++) {
    const k = Math.floor(x / C), u = (x % C) / C, side = Math.abs(u * 2 - 1), foot = C * (0.03 + 0.42 * smooth(0.3, 0.78, feet(u, k / 4 + 0.05)) + 0.16 * side * side);
    for (let y = 0; y < C; y++) image.data[(y * W + x) * 4 + 3] *= smooth(foot - 5, foot + 5, C - y + (feet(u * 3, 0.6) - 0.5) * 26);
  }
  return { data: fillGaps(image.data, W, C, C), width: W, height: C };
}

// The tile that covers most of the ground, how many metres it spans and its
// average colour.
export function makeCover(kind) {
  const [key, paint, metres] = kind === 'sand' ? ['sand', paintSand, SAND_M] : ['turf', paintTurf, TURF_M], tile = keep(key, paint);
  tile.mean ??= average(tile);
  return { texture: texture(tile, { colour: true, anisotropy: 16 }), metres, mean: tile.mean };
}
export const makeGritTexture = () => texture(keep('grit', paintGrit), { anisotropy: 4 });
// The same for what drifts over metres: one probe shows all there is to see.
export const makeDriftTexture = () => texture(keep('grit', paintGrit), { anisotropy: 1 });
export const makePavingTexture = () => texture(keep('paving', paintPaving), { anisotropy: 16 });

// The tufts, and what brings their colour to that of the turf they grow in.
export function makeTuftTexture(turfMean) {
  const tile = keep('tufts', paintTufts);
  tile.mean ??= average(tile, true);
  return { texture: texture(tile, { colour: true, repeat: false, anisotropy: 2 }), match: turfMean.map((v, k) => v / tile.mean[k]) };
}

/** Paint ahead of need, one tile per idle slice. */
export function prepaintGround() {
  const jobs = [['turf', paintTurf], ['grit', paintGrit], ['tufts', paintTufts], ['sand', paintSand], ['paving', paintPaving]];
  const next = () => { const job = jobs.shift(); if (!job) return; keep(...job); idle(next); };
  const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 80));
  idle(next);
}
