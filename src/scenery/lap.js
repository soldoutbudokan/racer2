/**
 * The road some way from one frame to the next, `f` from 0 to 1: on the curve
 * that both lie on, not on the straight line between them. In a hairpin that
 * line cuts 8 cm off the outside of the road, and a long lens sees every fold.
 */
export function between(frames, i, f) {
  const a = frames[i], b = frames[(i + 1) % frames.length];
  if (f <= 0) return a;
  const d = a.pos.distanceTo(b.pos), f2 = f * f, f3 = f2 * f, there = 3 * f2 - 2 * f3, out = (f3 - 2 * f2 + f) * d, back = (f3 - f2) * d;
  const pos = a.pos.clone().lerp(b.pos, there).addScaledVector(a.tan, out).addScaledVector(b.tan, back);
  return { pos, left: a.left.clone().lerp(b.left, f).normalize(), tan: a.tan.clone().lerp(b.tan, f).normalize() };
}
/** Into how many pieces the road from frame i to the next is cut to look round. */
export const roundness = (frames, i) => Math.min(6, Math.max(1, Math.ceil(frames[i].left.angleTo(frames[(i + 1) % frames.length].left) / 0.042)));

/**
 * A circuit by the metre: what lies beside the road s metres past the line.
 * Side +1 is the driver's right, -1 the left.
 */
export function makeLap(frames, armco) {
  const n = frames.length, run = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(frames[i % n].pos.x - frames[i - 1].pos.x, frames[i % n].pos.z - frames[i - 1].pos.z));
  const length = run[n];
  /** The point `off` metres beyond the barrier, the way out to it (ox, oz) and the way the road runs (tx, tz). */
  function beside(s, side, off) {
    s = ((s % length) + length) % length;
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run[m] <= s) lo = m; else hi = m; }
    const a = frames[lo], b = frames[(lo + 1) % n], t = (s - run[lo]) / (run[lo + 1] - run[lo]), ox = (a.left.x + (b.left.x - a.left.x) * t) * side, oz = (a.left.z + (b.left.z - a.left.z) * t) * side;
    return { x: a.pos.x + (b.pos.x - a.pos.x) * t + ox * (armco + off), z: a.pos.z + (b.pos.z - a.pos.z) * t + oz * (armco + off), ox, oz, tx: oz * side, tz: -ox * side };
  }
  /** How sharply the road bends, 1/m, + toward side +1. */
  function bend(s) { const a = beside(s - 4, 1, 0), b = beside(s + 4, 1, 0); return (a.ox * b.oz - a.oz * b.ox) / 8; }
  /** Metres from the nearest part of the road to the point, from the middle of the road. */
  function clear(x, z) { let m = Infinity; for (let i = 0; i < n; i += 2) { const p = frames[i].pos; m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); } return Math.sqrt(m); }
  return { length, beside, bend, clear, armco, frames };
}
