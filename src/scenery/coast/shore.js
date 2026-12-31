/**
 * The lie of the land on a circuit in the dunes: a strip of level ground for
 * the road, hummocks and hollows round it, one long dune along the shore with
 * gaps blown through it, then the beach going down into the sea.
 *
 * The sea is on the driver's left along the start straight and comes round
 * ahead of the first corner, so it is in sight from the one and over the other.
 */
import { fractalNoise, ridgedNoise, smoothstep } from '../noise.js';
import { depthOf, STANDS } from '../stands/plan.js';
import { PLACES } from '../trackside/places.js';
import { LANE, PITS } from '../trackside/pit.js';

export const LEVEL = -3.1;               // m, the sea; the road is at 0
// The water's edge, from the south; the land is on the left of it.
const LINE = [[210, -5200], [196, -2400], [176, -1200], [158, -640], [140, -260], [124, 0], [112, 170], [92, 320], [46, 440], [-50, 545], [-210, 640], [-470, 760], [-1100, 980], [-2400, 1300], [-5200, 1700]];

/** The same with its corners rounded off (Chaikin). */
export const SHORE = (() => {
  let p = LINE;
  for (let k = 0; k < 3; k++) p = p.flatMap(([x, z], i) => { if (i === p.length - 1) return [[x, z]]; const [u, v] = p[i + 1], cut = [[x * 0.75 + u * 0.25, z * 0.75 + v * 0.25], [x * 0.25 + u * 0.75, z * 0.25 + v * 0.75]]; return i ? cut : [[x, z], ...cut]; });
  return p;
})();

const PIECES = (() => { let s = 0; return SHORE.slice(1).map(([bx, bz], i) => { const [ax, az] = SHORE[i], l = Math.hypot(bx - ax, bz - az), piece = { ax, az, ux: bx - ax, uz: bz - az, l, s }; s += l; return piece; }); })();
const CELL = 48, near = new Map();
/** The pieces of it that can be the nearest to anything in the same square: found once per square, for this is asked a million times. */
function nearest(x, z) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = i * 4099 + j; let list = near.get(key);
  if (!list) {
    const mx = (i + 0.5) * CELL, mz = (j + 0.5) * CELL, far = PIECES.map(({ ax, az, ux, uz, l }) => { const t = Math.max(0, Math.min(1, ((mx - ax) * ux + (mz - az) * uz) / (l * l))); return Math.hypot(mx - ax - ux * t, mz - az - uz * t); }), least = Math.min(...far);
    near.set(key, list = far.flatMap((d, k) => (d <= least + CELL * 1.42 ? [k] : [])));
  }
  return list;
}

/** Metres from the water's edge, + on land, and how far along it (from the start of the straight). */
export function fromSea(x, z) {
  let best = Infinity, at = 0, sign = 1;
  for (const i of nearest(x, z)) {
    const { ax, az, ux, uz, l, s } = PIECES[i], t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (l * l))), dx = x - ax - ux * t, dz = z - az - uz * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; at = s + l * t; sign = ux * dz - uz * dx >= 0 ? 1 : -1; }
  }
  return [Math.sqrt(best) * sign, at];
}
/** Points along the water's edge every `step` metres between two values of z on the near coast: [x, z, out x, out z, metres along]. */
export function alongShore(from, to, step) {
  const out = []; let s = 0, next = 0;
  for (let i = 0; i + 1 < SHORE.length; i++) {
    const [ax, az] = SHORE[i], [bx, bz] = SHORE[i + 1], l = Math.hypot(bx - ax, bz - az);
    for (; next < s + l; next += step) { const t = (next - s) / l, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (next >= from && next <= to) out.push([x, z, (bz - az) / l, -(bx - ax) / l, next]); }
    s += l;
  }
  return out;
}
/** Metres along the shore at which z is reached, on the straight part of it. */
export const alongAt = (z) => fromSea(140, z)[1];

const N = (x, z, wide, octaves = 3, off = 0) => fractalNoise(x / wide + off, z / wide - off * 1.7, octaves);

/**
 * @param {string} id
 * @param {object} lap    the circuit, for the ground that has to be level
 * @param {number} armco  metres from the middle of the road to the barrier
 */
export function makeCoast(id, lap, armco) {
  const flat = armco + 13;
  // Level ground under the stands and the pits, and round them.
  const pads = [];
  const pad = (s, side, long, deep) => { const p = lap.beside(s, side, 0); pads.push({ x: p.x, z: p.z, ox: p.ox, oz: p.oz, tx: p.tx, tz: p.tz, half: long / 2, deep }); };
  for (const S of STANDS[id] ?? []) pad(S.s, S.side, S.long + 44, S.gap + depthOf(S) + 7);
  const P = PITS[id]; if (P) pad(P.middle + 14, P.side, P.long + 170, LANE + 48);
  for (const L of PLACES[id] ?? []) if (!L.far) pad(L.s, L.side, (L.long ?? 0) + (L.cols ?? 26) * 2.75 + 16, L.gap + (L.yard ? 34 : 22));
  const beyondPads = (x, z) => { let d = 1e3; for (const p of pads) { const dx = x - p.x, dz = z - p.z, a = Math.abs(dx * p.tx + dz * p.tz) - p.half, b = dx * p.ox + dz * p.oz - p.deep; d = Math.min(d, Math.hypot(Math.max(0, a), Math.max(0, b, -b - p.deep - 24))); } return d; };

  /** Where the shore dune is low enough to see over: along the straight and past its end. */
  const seen = (along) => smoothstep(open[0] - 90, open[0] + 60, along) * (1 - smoothstep(open[1] - 40, open[1] + 160, along)), open = [alongAt(70), alongAt(330) + 210];

  const cache = new Map();
  /** Height, and how bare the sand lies: 0 closed turf, 1 none. */
  function lie(x, z, road) {
    const [sea, along] = fromSea(x, z);
    // Hummocks a stone's throw across on swells of a hundred metres, their tops sharp and leaning from the wind.
    const swell = N(x, z, 150, 3, 3), knoll = ridgedNoise(x / 74 + 5, z / 60 - 3, 4), small = N(x, z, 17, 3, 9) - 0.5, far = smoothstep(170, 420, road);
    let h = 0.6 + 9 * Math.max(0, swell - 0.3) + 9.5 * knoll * knoll + small * 2.4; h = h * (1 - 0.35 * far) + far * 3;
    let bare = 0.37 + 0.55 * smoothstep(0.5, 0.75, knoll) + 0.45 * smoothstep(0.6, 0.72, N(x, z, 63, 3, 21)) - 0.12 * smoothstep(120, 420, sea);
    // The first dune, its foot 40 m from the water; the wind has cut through it here and there.
    const cut = smoothstep(0.50, 0.62, N(along, 0, 52, 2, 31)), low = seen(along), crest = (6.2 + 3.4 * (N(along, 7, 90, 2, 13) - 0.5)) * (1 - 0.85 * cut) * (1 - 0.93 * low), ridge = Math.exp(-(((sea - 58) / (sea < 58 ? 9 : 17)) ** 2));
    const front = smoothstep(95, 62, sea); h = h * (1 - front) * (1 - 0.88 * low * smoothstep(190, 100, sea)) + ridge * (crest + small * 1.8 * (1 - 0.6 * low));
    bare = bare * (1 - front) + front * (0.42 + 0.7 * cut + 0.5 * smoothstep(57, 49, sea));
    // The beach: nearly flat where the tide goes over it, and dry above.
    const beach = LEVEL + 0.034 * Math.max(sea, 0) + 1.25 * smoothstep(14, 46, sea) + 0.4 * small * smoothstep(20, 40, sea), under = LEVEL + sea * 0.16, shoreline = sea > 0 ? beach : Math.max(under, LEVEL - 9);
    const up = smoothstep(43, 55, sea); h = shoreline * (1 - up) + h * up; bare = Math.max(bare, 1.4 * smoothstep(53, 46, sea));
    // Level for the road and what stands beside it.
    const grown = Math.min(smoothstep(flat, flat + 20, road), smoothstep(0, 24, beyondPads(x, z)));
    return [h * grown, bare * (0.55 + 0.45 * grown), sea];
  }
  const at = (x, z, road) => {
    const key = `${Math.round(x * 4)},${Math.round(z * 4)}`; let v = cache.get(key);
    if (!v) { v = lie(x, z, road); if (cache.size < 4e5) cache.set(key, v); }
    return v;
  };
  return {
    flat, fine: 4.6, extent: 5200, pads,
    height: (x, z, road) => (road <= flat ? 0 : at(x, z, road)[0]),
    bare: (x, z, road) => at(x, z, road)[1],
    sea: (x, z) => fromSea(x, z)[0],
    /** Whether a tree can stand there: only behind the second row of dunes, where the salt does not reach. */
    grows: (x, z) => fromSea(x, z)[0] > 260 + 130 * N(x, z, 120, 2, 5),
    done() { cache.clear(); },
  };
}
