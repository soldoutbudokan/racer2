/**
 * Shared procedural-noise and canvas-texture helpers.
 *
 * These were inlined in track.js until the scenery grew into its own modules
 * (terrain, mountains, trees, barriers) — they are pure functions of their
 * arguments with no track state, so they live here and every scenery builder
 * imports the same implementations. Do not fork copies: the tile-seam and
 * override-pass fixes below were each found the hard way.
 */
import * as THREE from 'three';

export function hashFn(x, y) {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export function smoothstep(a, b, t) {
  t = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// A circuit asks for this noise some ten million times, and neighbouring asks
// share a lattice square, so the corners of the last few thousand squares are
// kept: the values are the same to the last bit and most sines are saved.
const SQUARES = 1 << 13;
const squareX = new Int32Array(SQUARES).fill(0x7fffffff), squareY = new Int32Array(SQUARES), corners = new Float64Array(SQUARES * 4);

export function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const slot = (Math.imul(xi, 0x9e3779b1) ^ Math.imul(yi, 0x85ebca77)) >>> 19, o = slot * 4;
  if (squareX[slot] !== xi || squareY[slot] !== yi) {
    squareX[slot] = xi; squareY[slot] = yi;
    corners[o] = hashFn(xi, yi); corners[o + 1] = hashFn(xi + 1, yi);
    corners[o + 2] = hashFn(xi, yi + 1); corners[o + 3] = hashFn(xi + 1, yi + 1);
  }
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return (corners[o] * (1 - u) + corners[o + 1] * u) * (1 - v) + (corners[o + 2] * (1 - u) + corners[o + 3] * u) * v;
}

export function fractalNoise(x, y, oct) {
  let amp = 0.5, freq = 1, sum = 0, max = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    max += amp;
    amp *= 0.5; freq *= 2;
  }
  return sum / max;
}

/**
 * Ridged multifractal: 1-|2n-1| per octave, each octave weighted by the
 * previous one's value. Gives sharp crests and smooth valleys — the signature
 * of eroded rock — where plain fBm only ever gives rounded lumps.
 */
export function ridgedNoise(x, y, oct = 5, lac = 2.03, gain = 0.5) {
  let amp = 0.5, freq = 1, sum = 0, max = 0, prev = 1;
  for (let i = 0; i < oct; i++) {
    let n = valueNoise(x * freq, y * freq);
    n = 1 - Math.abs(n * 2 - 1);
    n *= n;                       // sharpen the crest
    sum += amp * n * prev;
    max += amp;
    prev = 0.4 + n * 0.6;         // crests feed the next octave, valleys damp it
    amp *= gain; freq *= lac;
  }
  return sum / max;
}

/**
 * Wrap a texel-space colour function so the resulting tile repeats without
 * seams: pixels in the last ~15% of each axis cross-fade toward the sample
 * folded back from the opposite edge. Ground textures repeat dozens of times
 * across the terrain, and the raw value-noise doesn't wrap — every tile
 * boundary rendered as a bright straight seam line across the grass.
 */
export function makeTileable(fn, band = 0.15) {
  const mix = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const foldX = (x, y) => {
    if (x < 1 - band) return fn(x, y);
    const t = smoothstep(0, 1, (x - (1 - band)) / band);
    return mix(fn(x, y), fn(x - 1, y), t);
  };
  return (x, y) => {
    if (y < 1 - band) return foldX(x, y);
    const t = smoothstep(0, 1, (y - (1 - band)) / band);
    return mix(foldX(x, y), foldX(x, y - 1), t);
  };
}

/**
 * Painted canvases, kept for the life of the page by name. The ground,
 * verge and barrier tiles are pure functions of the hash noise and their
 * own constants, so repainting them on every circuit switch (the grass alone
 * is a 1024² tile, about 2.5 s) bought nothing. Only the pixels are shared:
 * every call still returns a new texture over the canvas, because track.js
 * disposes every texture it finds when the circuit changes, and a shared
 * texture would come back disposed. A caller passes a key only when its
 * colour function draws nothing from rand() and depends on nothing but what
 * the key names. An entry can be part painted (prepaintNoiseTexture); the
 * first build to need it paints the rest.
 */
const painted = new Map();

// A tile is square (`size`) or `[width, height]`: a strip that is stretched
// along one axis of its mesh can spend its texels where they are seen.
function paintJob(size, fn) {
  const [w, h] = Array.isArray(size) ? size : [size, size];
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  let y = 0;
  let done = false;
  return {
    canvas,
    // Paints rows while `more()` allows; true once the canvas is finished.
    run(more = () => true) {
      for (; y < h && more(); y++) {
        for (let x = 0; x < w; x++) {
          const [r, g, b] = fn(x / w, y / h);
          const i = (y * w + x) * 4;
          img.data[i] = Math.min(255, Math.max(0, r * 255));
          img.data[i + 1] = Math.min(255, Math.max(0, g * 255));
          img.data[i + 2] = Math.min(255, Math.max(0, b * 255));
          img.data[i + 3] = 255;
        }
      }
      if (y < h) return false;
      if (!done) { ctx.putImageData(img, 0, 0); done = true; }
      return true;
    },
  };
}

function texture(id, makeJob) {
  let job = id && painted.get(id);
  if (!job) {
    job = makeJob();
    if (id) painted.set(id, job);
  }
  job.run();
  const tex = new THREE.CanvasTexture(job.canvas);
  tex.needsUpdate = true;
  return tex;
}

const sizeKey = (size) => (Array.isArray(size) ? size.join('x') : `${size}`);

export function makeNoiseTexture(size, fn, key) {
  return texture(key === undefined ? null : `${key}@${sizeKey(size)}`, () => paintJob(size, fn));
}

/**
 * Paint a keyed tile ahead of need, a few rows per idle slice (or 8 ms per
 * timer tick where the browser has no requestIdleCallback), so the first
 * circuit to use it does not stop for it.
 */
export function prepaintNoiseTexture(size, fn, key) {
  const id = `${key}@${sizeKey(size)}`;
  let job = painted.get(id);
  if (!job) painted.set(id, job = paintJob(size, fn));
  const idle = typeof requestIdleCallback === 'function';
  const step = (deadline) => {
    const start = performance.now();
    const more = idle ? () => deadline.timeRemaining() > 2 : () => performance.now() - start < 8;
    if (!job.run(more)) idle ? requestIdleCallback(step) : setTimeout(step, 50);
  };
  idle ? requestIdleCallback(step) : setTimeout(step, 50);
}

export function makeNormalTexture(size, strength) {
  return texture(`normal-${strength}@${size}`, () => {
    const canvas = paintNormalCanvas(size, strength);
    return { canvas, run: () => true };
  });
}

function paintNormalCanvas(size, strength) {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = fractalNoise(x / size * 8, y / size * 8, 4);
    }
  }
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xl = heights[y * size + ((x - 1 + size) % size)];
      const xr = heights[y * size + ((x + 1) % size)];
      const yl = heights[((y - 1 + size) % size) * size + x];
      const yr = heights[((y + 1) % size) * size + x];
      const dx = (xr - xl) * strength;
      const dy = (yr - yl) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Skip a mesh whenever the scene is drawn with `scene.overrideMaterial`.
 *
 * An override ignores alphaTest and per-mesh billboarding, so cut-out foliage
 * comes out as solid cards and clouds as slabs. High's ambient occlusion was
 * once drawn that way; it now reads the scene's own depth (postfx.js), which
 * leaves the silhouettes in scripts/car-shapes.mjs.
 */
export function hideFromOverridePasses(mesh) {
  const geo = mesh.geometry;
  mesh.onBeforeRender = (renderer, scene) => {
    if (scene.overrideMaterial) geo.setDrawRange(0, 0);
  };
  mesh.onAfterRender = (renderer, scene) => {
    if (scene.overrideMaterial) geo.setDrawRange(0, Infinity);
  };
}
