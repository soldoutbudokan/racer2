import * as THREE from 'three';
import { makeRandom } from '../scenery/rng.js';

/**
 * One tiling noise texture, shared by everything the rain draws: cloud base,
 * puddles, spray and mist. Four independent fields, one per channel:
 *
 *   r  soft billows (five octaves)
 *   g  the same recipe from another seed, for warping and breaking up r
 *   b  ridged wisps: thin bright threads on dark, for torn edges of spray
 *   a  grit: grains with the same contrast at every size of the picture
 *
 * An ordinary mip chain averages grains away as they get small. Wet stones do
 * not fade like that: however far off, some of them glint and some do not. So
 * the grit is dealt out afresh for every level and stays about a pixel across.
 */
const SIZE = 256;

// Gradient noise that repeats after `period` cells, so the texture tiles.
function periodicNoise(random, period) {
  const gx = new Float32Array(period * period), gy = new Float32Array(period * period);
  for (let i = 0; i < gx.length; i++) {
    const a = random() * Math.PI * 2;
    gx[i] = Math.cos(a); gy[i] = Math.sin(a);
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = xi % period, x1 = (x0 + 1) % period;
    const y0 = (yi % period) * period, y1 = ((yi + 1) % period) * period;
    const a = gx[y0 + x0] * xf + gy[y0 + x0] * yf;
    const b = gx[y0 + x1] * (xf - 1) + gy[y0 + x1] * yf;
    const c = gx[y1 + x0] * xf + gy[y1 + x0] * (yf - 1);
    const d = gx[y1 + x1] * (xf - 1) + gy[y1 + x1] * (yf - 1);
    const u = fade(xf), v = fade(yf);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
}

function field(name, { base, octaves, ridged = false }) {
  const random = makeRandom(`rain ${name}`);
  const layers = [];
  for (let o = 0; o < octaves; o++) layers.push(periodicNoise(random, base << o));
  const out = new Float32Array(SIZE * SIZE);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let v = 0, amp = 1;
      for (let o = 0; o < octaves; o++, amp *= 0.5) {
        const f = (base << o) / SIZE;
        const n = layers[o](x * f, y * f);
        v += (ridged ? 0.5 - Math.abs(n) * 1.6 : n) * amp;
      }
      out[y * SIZE + x] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

/** Grains for a level `size` across: white noise with its own neighbours taken off, so no two bright ones clump. */
function grit(size) {
  const random = makeRandom(`rain grit ${size}`), white = Float32Array.from({ length: size * size }, random), out = new Uint8Array(size * size);
  const at = (x, y) => white[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const round = (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 4;
    out[y * size + x] = 255 * Math.max(0, Math.min(1, 0.5 + (at(x, y) - 0.5) * 0.95 - (round - 0.5) * 0.6));
  }
  return out;
}

let texture = null;
export function rainNoise() {
  if (texture) return texture;
  let soft = [field('billow', { base: 4, octaves: 5 }), field('warp', { base: 5, octaves: 5 }), field('wisp', { base: 4, octaves: 4, ridged: true })];
  const mipmaps = [];
  for (let size = SIZE; ; size >>= 1) {
    const data = new Uint8Array(size * size * 4), grains = grit(size);
    for (let i = 0; i < size * size; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = soft[k][i] * 255; data[i * 4 + 3] = grains[i]; }
    mipmaps.push({ data, width: size, height: size });
    if (size === 1) break;
    const half = size >> 1;
    soft = soft.map((f) => Float32Array.from({ length: half * half }, (_, i) => { const o = (i % half) * 2 + Math.floor(i / half) * 2 * size; return (f[o] + f[o + 1] + f[o + size] + f[o + size + 1]) / 4; }));
  }
  texture = new THREE.DataTexture(mipmaps[0].data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = 'rain-noise';
  texture.mipmaps = mipmaps;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The grit laid on the ground so that a grain is `tall` times as long toward
 * the eye as it is wide, and still about a pixel across at any distance: -1 to 1.
 *
 * Grains may not turn with the camera. So they lie along the nearest of `ways`
 * fixed directions, and their length goes in steps of four, fading from one to
 * the next. The longer the lens, the finer the grains one can make out.
 */
export const GRAIN_GLSL = /* glsl */`
uniform float uPixel;      // how wide a pixel is, a metre from the camera
float grainLaid( sampler2D grit, const in vec2 p, const in vec2 px, const in vec2 py, const in vec2 along, const in float own, const in float low, const in float fine ) {
	float stage = floor( low ), next = smoothstep( 0.25, 0.75, low - stage );
	mat2 turn = 0.195 * exp2( fine ) * mat2( - along.y, along.x, along.x, along.y );
	vec2 q = turn * p, qx = turn * px, qy = turn * py, off = vec2( 0.37, 0.71 ) * ( own + 7.0 * fine );
	vec2 draw = vec2( 1.0, exp2( - 2.0 * stage ) ), more = vec2( 1.0, 0.25 ) * draw;
	float g = 0.0;
	if ( next < 1.0 ) g += ( 1.0 - next ) * ( textureGrad( grit, q * draw + off, qx * draw, qy * draw ).a - 0.5 );
	if ( next > 0.0 ) g += next * ( textureGrad( grit, q * more + off + 0.43, qx * more, qy * more ).a - 0.5 );
	return g * 2.0 / sqrt( next * next + ( 1.0 - next ) * ( 1.0 - next ) );
}
float grainTurned( sampler2D grit, const in vec2 p, const in vec2 px, const in vec2 py, const in float way, const in float ways, const in float low, const in float fine ) {
	float first = floor( way ), next = smoothstep( 0.3, 0.7, way - first ), g = 0.0, a = first * 3.14159265 / ways, b = ( first + 1.0 ) * 3.14159265 / ways;
	if ( next < 1.0 ) g += ( 1.0 - next ) * grainLaid( grit, p, px, py, vec2( cos( a ), sin( a ) ), mod( first, ways ), low, fine );
	if ( next > 0.0 ) g += next * grainLaid( grit, p, px, py, vec2( cos( b ), sin( b ) ), mod( first + 1.0, ways ), low, fine );
	return g / sqrt( next * next + ( 1.0 - next ) * ( 1.0 - next ) );
}
float grain( sampler2D grit, const in vec2 p, const in vec2 toEye, const in float tall, const in float ways ) {
	vec2 px = dFdx( p ), py = dFdy( p );
	float low = clamp( 0.5 * log2( tall ), 0.0, 3.0 ), way = ( atan( toEye.y, toEye.x ) / 3.14159265 + 1.0 ) * ways;
	float lens = clamp( log2( 0.0014 / uPixel ), 0.0, 2.0 ), stage = floor( lens ), next = smoothstep( 0.4, 0.6, lens - stage ), g = 0.0;
	if ( next < 1.0 ) g += ( 1.0 - next ) * grainTurned( grit, p, px, py, way, ways, low, stage );
	if ( next > 0.0 ) g += next * grainTurned( grit, p, px, py, way, ways, low, stage + 1.0 );
	return g / sqrt( next * next + ( 1.0 - next ) * ( 1.0 - next ) );
}
`;

/**
 * Billows with depth to them, for spray: a cube of soft noise that repeats, one
 * number per voxel. Every puff near a spot reads the same billow there, so the
 * lumps of a plume survive a hundred puffs being laid over each other, where
 * each puff's own picture would average out to an even grey.
 */
let cube = null;
export function rainBillows() {
  if (cube) return cube;
  const SIZE = 64, random = makeRandom('rain billows'), wrap = (i, n) => (i + n) % n;
  // Start from a few random blocks; again and again halve them, soften the
  // steps, and add finer ones half as strong.
  let n = 4, v = Float32Array.from({ length: n ** 3 }, () => random() - 0.5);
  for (let amp = 0.62; n < SIZE; amp *= 0.62) {
    const m = n * 2, w = new Float32Array(m ** 3), old = (x, y, z) => v[(wrap(z, n) * n + wrap(y, n)) * n + wrap(x, n)];
    for (let z = 0; z < m; z++) for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const X = x >> 1, Y = y >> 1, Z = z >> 1, dx = x & 1 ? 1 : -1, dy = y & 1 ? 1 : -1, dz = z & 1 ? 1 : -1;
      w[(z * m + y) * m + x] = (27 * old(X, Y, Z) + 9 * (old(X + dx, Y, Z) + old(X, Y + dy, Z) + old(X, Y, Z + dz)) + 3 * (old(X + dx, Y + dy, Z) + old(X + dx, Y, Z + dz) + old(X, Y + dy, Z + dz)) + old(X + dx, Y + dy, Z + dz)) / 64
        + (m < SIZE ? (random() - 0.5) * amp : 0);
    }
    v = w; n = m;
  }
  // Spread evenly from 0 to 1, so a threshold of a third cuts a third away.
  const BINS = 2048, share = new Uint32Array(BINS + 1), binOf = (value) => Math.max(0, Math.min(BINS - 1, Math.floor((value + 1) / 2 * BINS))), data = new Uint8Array(v.length);
  for (const value of v) share[binOf(value) + 1]++;
  for (let i = 0; i < BINS; i++) share[i + 1] += share[i];
  for (let i = 0; i < v.length; i++) data[i] = 255 * share[binOf(v[i])] / v.length;
  cube = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  cube.name = 'rain-billows';
  cube.format = THREE.RedFormat;
  cube.wrapS = cube.wrapT = cube.wrapR = THREE.RepeatWrapping;
  cube.magFilter = THREE.LinearFilter;
  cube.minFilter = THREE.LinearMipmapLinearFilter;
  cube.generateMipmaps = true;
  cube.unpackAlignment = 1;
  cube.needsUpdate = true;
  return cube;
}
