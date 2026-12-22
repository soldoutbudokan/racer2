/**
 * Light in a crown, worked out from its own leaves, once, when it is grown.
 *
 * The leaves are counted into a coarse grid. From every place that is to be
 * lit the grid is then walked toward the sun and up to the sky, and what gets
 * through is what the place receives: so the masses of a crown are bright on
 * top, dark beneath and black in the gaps between, as those are actually
 * shaped, and one tree throws no two alike.
 *
 * The sun stands at one height and a tree may be turned any way, so what each
 * place gets of it is kept as a level and a direction, round the compass: three
 * numbers, and what it sees of the sky is the fourth. They are colours to the
 * card, and go into the distant pictures of a tree like any other colour.
 */
import { SUN_DIR } from '../../sun.js';

const BEARINGS = 8, RISE = SUN_DIR.y, FLAT = Math.hypot(SUN_DIR.x, SUN_DIR.z);
const SUNS = Array.from({ length: BEARINGS }, (_, k) => { const a = k / BEARINGS * Math.PI * 2; return [Math.cos(a) * FLAT, RISE, Math.sin(a) * FLAT]; });
const SKY = [[0, 1, 0], ...Array.from({ length: 6 }, (_, k) => { const a = (k + 0.5) / 6 * Math.PI * 2; return [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8]; })];
// A leaf passes light as well as returning it, and light goes round between
// leaves: a crown is not as dark inside as its shadow is.
const HOLDS = 0.3, LEAST = 0.1;

/**
 * @param probes  [{ p: [x, y, z], n: [x, y, z], leaf }], the places to light
 * @param leaves  [[x, y, z, m² of leaf], ...]
 * @param size    of one cell of the grid, m
 * @returns Uint8Array, four per probe: the sun's level, its direction in x and
 *   in z (both about 128), and the sky
 */
export function soak(probes, leaves, size) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const l of leaves) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], l[k]); hi[k] = Math.max(hi[k], l[k]); }
  const n = lo.map((v, k) => Math.max(2, Math.ceil((hi[k] - v) / size) + 3)), grid = new Float32Array(leaves.length ? n[0] * n[1] * n[2] : 0);
  const o = lo.map((v) => v - size * 1.5), at = (i, j, k) => (k * n[1] + j) * n[0] + i;
  // Each leaf is shared among the eight cells round it.
  const near = (x, y, z, visit) => {
    const a = (x - o[0]) / size - 0.5, b = (y - o[1]) / size - 0.5, c = (z - o[2]) / size - 0.5, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c), u = a - i, v = b - j, w = c - k;
    if (i < 0 || j < 0 || k < 0 || i > n[0] - 2 || j > n[1] - 2 || k > n[2] - 2) return;
    for (let q = 0; q < 8; q++) visit(at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2)), (q & 1 ? u : 1 - u) * (q >> 1 & 1 ? v : 1 - v) * (q >> 2 ? w : 1 - w));
  };
  for (const [x, y, z, area] of leaves) near(x, y, z, (cell, share) => { grid[cell] += area * share / size ** 3; });

  const through = (p, d, start) => {
    let depth = 0, step = size;
    for (let t = start; t < 14; t += step) {
      const x = p[0] + d[0] * t, y = p[1] + d[1] * t, z = p[2] + d[2] * t;
      if (x < o[0] || y < o[1] || z < o[2] || x > hi[0] + size || y > hi[1] + size || z > hi[2] + size) break;
      near(x, y, z, (cell, share) => { depth += grid[cell] * share * step; });
      if (depth > 12) break;
    }
    return LEAST + (1 - LEAST) * Math.exp(-depth * HOLDS);
  };
  const out = new Uint8Array(probes.length * 4), put = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  probes.forEach(({ p, n: m, leaf }, i) => {
    const facing = (d) => { const c = m[0] * d[0] + m[1] * d[1] + m[2] * d[2]; return leaf ? 0.34 + 0.66 * Math.max(0, (c + 0.45) / 1.45) : Math.max(0, c); };
    let level = 0, east = 0, south = 0, sky = 0, most = 0;
    for (const d of SUNS) { const s = through(p, d, size * 0.8) * facing(d); level += s; east += s * d[0] / FLAT; south += s * d[2] / FLAT; }
    for (const d of SKY) { const w = 0.5 + 0.5 * (m[0] * d[0] + m[1] * d[1] + m[2] * d[2]); sky += through(p, d, size * 0.8) * w; most += Math.max(w, 0.5); }
    out[i * 4] = put(level / BEARINGS); out[i * 4 + 1] = put(0.5 + east / BEARINGS); out[i * 4 + 2] = put(0.5 + south / BEARINGS); out[i * 4 + 3] = put(1.6 * sky / most);
  });
  return out;
}
