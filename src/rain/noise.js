import * as THREE from 'three';
import { makeRandom } from '../scenery/rng.js';

/**
 * One tiling noise texture, shared by everything the rain draws: cloud base,
 * puddles, spray and mist. Four independent fields, one per channel:
 *
 *   r  soft billows (five octaves)
 *   g  the same recipe from another seed, for warping and breaking up r
 *   b  ridged wisps: thin bright threads on dark, for torn edges of spray
 *   a  white noise, for dithering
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

let texture = null;
export function rainNoise() {
  if (texture) return texture;
  const r = field('billow', { base: 4, octaves: 5 });
  const g = field('warp', { base: 5, octaves: 5 });
  const b = field('wisp', { base: 4, octaves: 4, ridged: true });
  const white = makeRandom('rain white');
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i * 4] = r[i] * 255;
    data[i * 4 + 1] = g[i] * 255;
    data[i * 4 + 2] = b[i] * 255;
    data[i * 4 + 3] = white() * 255;
  }
  texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = 'rain-noise';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
