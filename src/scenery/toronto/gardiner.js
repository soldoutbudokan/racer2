/**
 * The Gardiner Expressway, on its viaduct along the north side of the grounds:
 * a deck of concrete on steel girders and bents, both carriageways, with the
 * tall lamps down its middle and the afternoon's traffic standing on it.
 */
import { outline } from '../city/fabric.js';
import { makeRandom } from '../rng.js';

const { rect } = outline, WIDE = 7.4, DECK = 8.2;

/** Even steps along a line: [x, z, dx, dz, metres run]. */
export function steps(line, step) {
  const out = []; let left = 0, run = 0;
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az); if (l < 1e-6) continue; const dx = (bx - ax) / l, dz = (bz - az) / l; let s = left; for (; s < l; s += step) out.push([ax + dx * s, az + dz * s, dx, dz, run + s]); left = s - l; run += l; }
  const [ex, ez] = line[line.length - 1], last = out[out.length - 1]; if (last && Math.hypot(ex - last[0], ez - last[1]) > 0.5) out.push([ex, ez, last[2], last[3], run]);
  return out;
}

export function buildGardiner(f, cars, plan) {
  const r = makeRandom('gardiner');
  // From Dufferin eastwards it is up in the air; it climbs to that from the west.
  const height = (z) => DECK * Math.min(1, Math.max(0, (z + 1130) / 190));
  for (const { line } of plan.gardiner) {
    if (!line.length || !Number.isFinite(line[0][0])) continue;
    const all = steps(line, 6).filter(([, z]) => z > -1500 && z < 1500); if (all.length < 3) continue;
    const mitre = all.map((p, i) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0], p[1], -(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    for (let from = 0; from + 1 < mitre.length; from += 14) {
      const piece = mitre.slice(from, from + 15); if (piece.length < 2) break; const [ox, oz] = piece[piece.length >> 1]; f.begin(ox, oz, 0, 970 + from % 7);
      const at = (p, side, y) => [p[0] + p[2] * side - ox, height(p[1]) + y, p[1] + p[3] * side - oz], row = (side, y) => piece.map((p) => at(p, side, y)), strip = (a, b, look, colour) => f.skin([a, b], look, { colour, both: false });
      const [L, R] = [-WIDE, WIDE];
      // Road, parapets inside and out, the slab's edge, girders, and the underside.
      strip(row(L, 0).slice().reverse(), row(R, 0).slice().reverse(), 'plaster', 0x7c7b77); strip(row(R, 0), row(L, 0), 'plaster', 0x7c7b77);
      for (const [side, e] of [[R, 1], [L, -1]]) { const run = (a, b) => { f.skin(e > 0 ? [a, b] : [a.slice().reverse(), b.slice().reverse()], 'concrete', { colour: 0xe9e5da, both: true }); }; run(row(side, -0.75), row(side, 0.95)); run(row(side - e * 0.35, 0), row(side - e * 0.35, 0.95)); run(row(side, 0.95), row(side - e * 0.35, 0.95)); }
      f.dim = 0.45; for (const g of [-5.2, -1.8, 1.8, 5.2]) f.skin([row(g, -2.3), row(g, -0.7)], 'metal', { colour: 0x64756b, both: true }); f.skin([row(L, -0.72), row(R, -0.72)], 'concrete', { colour: 0xb8b4a8, both: true }); f.dim = 0;
    }
    // Bents every eighteen metres.
    for (const [x, z, dx, dz] of steps(line, 18)) { const h = height(z) - 2.3; if (z < -940 || z > 1300 || h < 3) continue; f.begin(x, z, Math.atan2(dx, dz), 985); f.box(-WIDE + 0.6, h - 1.25, -0.6, WIDE - 0.6, h, 0.6, 'concrete', { colour: 0xe0dccf, under: true }); for (const e of [-4.6, 4.6]) f.box(e - 0.55, 0, -0.5, e + 0.55, h - 1.25, 0.5, 'concrete', { colour: 0xe0dccf, top: null }); }
    for (const [x, z, dx, dz, s] of steps(line, 11)) { if (z < -900 || z > 700) continue; const h = height(z); for (const lane of [-3.8, 0, 3.8]) if (r() < 0.42) cars.add(x - dz * lane + (r() - 0.5) * 0.4, z + dx * lane, Math.atan2(dx, dz) + (r() - 0.5) * 0.02, { y: h + 0.02 }); void s; }
  }
  // Lamps down the middle.
  const spine = plan.gardiner.find((g) => g.up)?.line ?? []; for (const [x, z, dx, dz] of steps(spine, 44)) { if (z < -1000 || z > 900) continue; const h = height(z); f.begin(x + dz * 8.6, z - dx * 8.6, Math.atan2(dx, dz), 986); f.post(0, 0, 0.09, h - 1, h + 12.4, 'metal', { colour: 0xb7bcbb, sides: 8, foot: 0.17 }); for (const e of [-1, 1]) { f.rod([0, h + 12.2, 0], [e * 2.6, h + 13, 0], 0.06, 0.045, 'metal', { colour: 0xb7bcbb, sides: 6 }); f.box(Math.min(e * 2.5, e * 3.3), h + 12.92, -0.16, Math.max(e * 2.5, e * 3.3), h + 13.06, 0.16, 'metal', { colour: 0x8d9391, under: true }); } }
  void rect;
}
