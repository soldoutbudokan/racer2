/**
 * Tyre walls: stacks four high, bolted together behind a painted belt and
 * pushed up against the barrier where a car that has lost it will arrive.
 *
 * The belt hides all but the tops, so the tops are what is built; a stack in
 * full stands only at each end.
 */
import { outline } from '../city/fabric.js';

const { rect, oval } = outline;
const R = 0.325, EACH = 0.245, STACK = 4, HIGH = EACH * STACK, STEP = R * 2.02, PER_BELT = 3;
const TIGHT = 0.0125;          // 1/m: only corners tighter than this get one
const GAP = 3;                 // m between one wall and the next
const OFF = -0.1 - R;          // m from the barrier to the middle of a stack

/** One tyre lying flat with its bottom at y: tread, sidewall and the hole in the middle. */
function tyre(f, x, z, y, colour, open) {
  const ring = (k) => oval(x, z, R * k, R * k, 11), o = { colour };
  f.walls(ring(0.95), y, y + 0.05, 'plaster', { ...o, to: ring(1) }); f.walls(ring(1), y + 0.05, y + EACH - 0.05, 'plaster', o); f.walls(ring(1), y + EACH - 0.05, y + EACH - 0.012, 'plaster', { ...o, to: ring(0.92) });
  if (!open) return;
  f.walls(ring(0.92), y + EACH - 0.012, y + EACH, 'plaster', { ...o, to: ring(0.66) }); f.dim = 0.5; f.walls([...ring(0.6)].reverse(), y + EACH - 0.09, y + EACH, 'plaster', { ...o, to: [...ring(0.66)].reverse() }); f.dim = 0.9; f.lid(ring(0.61), y + EACH - 0.09, 'plaster', { colour: 0x0c0c0d }); f.dim = 0;
}

/**
 * @param {Array} corners  as trackside/index.js finds them, tightest first
 * @param {Array} colours  the two the belts are painted in, by turns
 */
export function addTyreWalls(f, { site, lap, corners, r, colours }) {
  const done = [];
  for (const corner of corners) {
    if (corner.peak < TIGHT || done.length >= 7) continue;
    // Where the straight before the corner points, and on round its outside.
    const long = Math.min(54, 18 + (corner.end - corner.s) * 0.45), at = corner.at + 2, side = corner.outside;
    if (done.some((w) => Math.abs(w.at - at) < 50)) continue;
    // One that would run into the next corner's stops short of it.
    let from = at - long / 2, to = at + long / 2;
    for (const w of done) if (w.side === side && w.from < to + GAP && w.to > from - GAP) { if (w.at > at) to = w.from - GAP; else from = w.to + GAP; }
    // Belt after belt along the barrier, which is longer than the road where it
    // goes round the outside of the corner and no longer where the road is straight.
    const spots = []; let last = null;
    for (let s = from; s < to; s += 0.04) { const p = lap.beside(s, side, OFF); if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= STEP * PER_BELT) { spots.push(s); last = p; } }
    const belts = spots.length; if (belts < 4) continue;
    done.push({ at, side, from, to });
    for (let b = 0; b < belts; b++) {
      const here = site(spots[b], side, OFF).open(120 + b), half = STEP * PER_BELT / 2, colour = colours[b % 2], tone = 1 - r() * 0.13, paint = [16, 8, 0].reduce((v, k) => v | (Math.round(((colour >> k) & 255) * tone) << k), 0);
      f.lid(rect(-half, -R, half, R + 0.12), 0.03, 'plaster', { colour: 0x5d5546 });
      f.box(-half + 0.01, 0.05, R - 0.01, half - 0.01, HIGH + 0.02 + r() * 0.02, R + 0.045, 'plaster', { colour: paint });
      f.box(-half + 0.01, 0.0, R, half - 0.01, 0.11, R + 0.055, 'plaster', { colour: 0x232324, top: null });
      // Road film along the foot, and where a car has been, the paint is dull.
      const dull = (k) => [16, 8, 0].reduce((v, q) => v | (Math.round(((paint >> q) & 255) * k + 0x34 * (1 - k)) << q), 0); f.sheet([-half + 0.02, 0.11, R + 0.047], [half - 0.02, 0.11, R + 0.047], [half - 0.02, 0.2 + r() * 0.05, R + 0.047], [-half + 0.02, 0.2 + r() * 0.05, R + 0.047], 'plaster', { colour: dull(0.62) });
      // Rubber, in thin streaks the way the car went by.
      if (r() < 0.42) for (let k = 2 + Math.floor(r() * 4), x0 = (r() - 0.5) * half, y0 = 0.26 + r() * 0.3; k > 0; k--) {
        const w = 0.15 + r() * r() * 0.75, x = Math.max(w - half + 0.03, Math.min(half - w - 0.03, x0 + (r() - 0.5) * 0.7)), y = y0 + (r() - 0.5) * 0.22, h = 0.008 + r() * r() * 0.05, tilt = (r() - 0.5) * 0.05, e = 0.049 + k * 0.0008;
        f.sheet([x - w, y - tilt, R + e], [x + w * 0.4, y - h * 0.5 + tilt * 0.4, R + e], [x + w, y + tilt, R + e], [x - w * 0.3, y + h * 0.5 - tilt * 0.3, R + e], 'plaster', { colour: dull(0.25 + r() * 0.35) });
      }
      for (let k = 0; k < PER_BELT; k++) {
        const x = (k - (PER_BELT - 1) / 2) * STEP + (r() - 0.5) * 0.03, z = (r() - 0.5) * 0.03, grey = 0x1a + Math.floor(r() * 0x14), black = (grey << 16) | (grey << 8) | (grey + 1), first = b === 0 && k === (side > 0 ? 2 : 0), last = b === belts - 1 && k === (side > 0 ? 0 : 2);
        for (let q = first || last ? 0 : STACK - 1; q < STACK; q++) tyre(f, x, z, q * EACH + (q === STACK - 1 ? r() * 0.02 : 0), black, q === STACK - 1);
      }
    }
  }
  return done;
}
