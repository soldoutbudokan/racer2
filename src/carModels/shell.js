import { BoxGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { mix } from './clay.js';
import { ON_SHEET, patchUv } from './livery.js';
import { FINISH, Kit } from './kit.js';

/** How a lamp's light is spread (lampMaterial in lacquer.js): a bare bulb, a row of LEDs, a ribbed block, a ringed lens, one LED in its cell, a square of many. */
export const LENS = { bulb: 1, strip: 2, block: 3, rings: 4, cell: 5, grid: 6 };

/** The moulds a car is poured into, one for each material: a car is a handful of draws. */
export class Shell {
  constructor() {
    this.paint = new Kit({ uv: 2 });         // body colour, with the livery on it
    this.kit = new Kit();
    this.glass = new Kit({ tint: 1 }, { swells: false });    // tint: how much the glass hides
    // Lamps that shine white, and red, brighter under braking. `lens`: metres
    // along, -1 to 1 across, half its width, and which LENS (tens) and length.
    this.head = new Kit({ lens: 4 });
    this.tail = new Kit({ lens: 4 });
    this.lamps = { head: [], tail: [] };
    this.outside = Infinity;
  }

  /** Body colour, with the livery on it. */
  painted(skin, zone = 'skin') {
    this.paint.skin(skin, zone, { dress: () => ON_SHEET });
    return this;
  }
  glazed(skin, zone, tint = 0.62) { this.glass.skin(skin, zone, { dress: () => ({ tint: [tint] }) }); return this; }

  /** An opening: walls running in from its rim to a floor `depth` below the skin. */
  pocket(skin, zone, depth, { wall = FINISH.black, floor = FINISH.hole, rims = [zone] } = {}) {
    if (floor) this.floor(skin, skin.rims(zone), depth, floor);
    for (const name of rims) for (const rim of skin.rims(name)) {
      this.kit.band(rim.map((v) => { const p = skin.at[v], n = skin.normal(v); return [[p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth], p]; }), wall, { both: true });
    }
    return this;
  }

  // What closes a hole at its bottom: a fan from the middle of each rim.
  floor(skin, rims, depth, look) {
    for (const rim of rims) {
      const low = rim.map((v) => { const p = skin.at[v], n = skin.normal(v); return [p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth]; });
      const mean = (list) => [0, 1, 2].map((k) => list.reduce((sum, p) => sum + p[k], 0) / list.length), middle = mean(low), n = mean(rim.map((v) => skin.normal(v)));
      if (rim[0] !== rim.at(-1)) middle[0] = 0;       // half a hole: the mirror image has the rest
      for (const side of [1, -1]) {
        const put = (p) => this.kit.corner([p[0] * side, p[1], p[2]], [n[0] * side, n[1], n[2]], look), hub = put(middle), on = low.map(put);
        for (let i = 1; i < on.length; i++) this.kit.index.push(hub, on[side > 0 ? i - 1 : i], on[side > 0 ? i : i - 1]);
      }
    }
  }

  /** The turned-in edge of a wheel arch or any other cut, `depth` metres along x. */
  lip(rim, skin, depth, look = FINISH.black) {
    this.kit.band(rim.map((v) => { const p = skin.at[v]; return [[p[0] - depth, p[1], p[2]], p]; }), look, { both: true });
    return this;
  }

  /** The housing of a lamp behind a clear cover, zone `cover`. */
  lamp(skin, cover, { depth = 0.05, tint = 0.12, floor = FINISH.black } = {}) {
    this.glass.skin(skin, cover, { dress: () => ({ tint: [tint] }) });
    const rims = skin.rims(cover);
    const down = (v) => { const p = skin.at[v], n = skin.normal(v); return [p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth]; };
    for (const rim of rims) this.kit.band(rim.map((v) => [down(v), skin.at[v]]), FINISH.black, { both: true });
    this.floor(skin, rims, depth, floor);
    return this;
  }

  /**
   * What shines in there: a band between two chains of [across, up] points,
   * `path` going along one and coming back along the other, `sink` metres
   * under the skin that `reach(x, y)` gives. `both` is off if it runs right
   * across the car.
   */
  shiner(kind, path, reach, { lens = LENS.strip, sink = 0.014, both = true, steps = 16, rows = 4 } = {}) {
    const n = path.length / 2, face = kind === 'head' ? 1 : -1, mould = this[kind], line = (list) => new CatmullRomCurve3(list.map(([x, y]) => new Vector3(x, y, 0)), false, 'centripetal');
    const [low, high] = [path.slice(0, n), path.slice(n).reverse()].map(line), h = 0.01, z = (x, y) => reach(Math.abs(x), y);
    const pairs = Array.from({ length: steps + 1 }, (_, k) => [low.getPoint(k / steps), high.getPoint(k / steps)]);
    let along = 0; const at = pairs.map(([a, b], k) => { if (k) { const [c, d] = pairs[k - 1]; along += Math.hypot(a.x + b.x - c.x - d.x, a.y + b.y - c.y - d.y) / 2; } return along; });
    for (const side of both ? [1, -1] : [1]) {
      const start = mould.count;
      pairs.forEach(([a, b], k) => {
        const half = Math.hypot(b.x - a.x, b.y - a.y) / 2, way = [(b.x - a.x) / 2 / half, (b.y - a.y) / 2 / half];
        for (let j = 0; j <= rows; j++) {
          const t = j / rows * 2 - 1, x = mix(a.x, b.x, (t + 1) / 2), y = mix(a.y, b.y, (t + 1) / 2), g = [(z(x + h, y) - z(x - h, y)) / 2 / h, (z(x, y + h) - z(x, y - h)) / 2 / h], l = Math.hypot(g[0], g[1], 1);
          mould.corner([x * side, y, face * (z(x, y) - sink)], [-g[0] / l * side, -g[1] / l, face / l], { lens: [at[k], t, half, lens * 10 + along] }, [way[0] * t * side, way[1] * t, 0, -half]);
        }
      });
      // Which way round shows it to someone standing off its front.
      const [[a, b], [c]] = pairs, out = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) * side * face > 0;
      for (let k = 0; k < steps; k++) for (let j = 0; j < rows; j++) { const p = start + k * (rows + 1) + j, q = p + rows + 1; if (out) mould.index.push(p, q, p + 1, p + 1, q, q + 1); else mould.index.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    return this;
  }

  /** One flat lit block, [across, up, deep]. */
  panel(kind, [w, h, d], where, lens = LENS.cell) {
    const g = new BoxGeometry(w, h, d), pos = g.getAttribute('position'), r = Math.min(w, h) / 2;
    this[kind].add(g, ([u, v]) => ({ lens: h > w ? [v * h, u * 2 - 1, w / 2, lens * 10 + h] : [u * w, v * 2 - 1, h / 2, lens * 10 + w] }), where, (i) => [Math.sign(pos.getX(i)), Math.sign(pos.getY(i)), 0, -r]);
    return this;
  }

  /** A round lamp of radius r facing along `turn`: bezel, bowl, bulb and a domed glass. */
  round(kind, at, r, { turn = [0, 0, 0], both = true, bezel = FINISH.chrome, bowl = FINISH.black, bulb = 0.55, dome = 0.35, tint = 0.15 } = {}) {
    const to = { at, turn, both };
    this.kit.add(new TorusGeometry(r, r * 0.12, 6, r > 0.05 ? 36 : 24), bezel, to);
    this.kit.add(new SphereGeometry(r, 20, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.7), bowl, to);
    this[kind].add(new CircleGeometry(r * bulb, 24).translate(0, 0, -r * 0.18), ([u, v]) => ({ lens: [u * 2 - 1, v * 2 - 1, r * bulb, (kind === 'head' ? LENS.bulb : LENS.rings) * 10 + 0.1] }), to);
    this.glass.add(new SphereGeometry(r, r > 0.05 ? 32 : 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, dome), { tint: [tint] }, to);
    return this;
  }

  /** What is added to the kit from here on is inside the car: it casts no shadow. */
  inside() { this.outside = this.kit.index.length; return this; }

  /** Where a lamp sits, for the glow and the streaks on a wet road. */
  shines(kind, at, radius) { for (const side of at[0] ? [1, -1] : [1]) this.lamps[kind].push({ at: [at[0] * side, at[1], at[2]], radius }); return this; }

  /** A wing plane with a panel of the livery on its upper face. */
  wing(stations, patch = 'wing', options) {
    this.paint.foil(stations, (s, c, upper) => ({ uv: upper ? patchUv(patch, c, 1 - s) : patchUv('dark') }), options);
    return this;
  }

  /** End plates at x either side, cut to a (z, y) outline, lettered on their outer faces. */
  endPlates(path, x, thick = 0.009) {
    const us = path.map((p) => p[0]), vs = path.map((p) => p[1]), [a, b, c, d] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    for (const s of [1, -1]) this.paint.plate(path, thick, (u, v, w) => [x * s + w, v, u], (u, v, face) => {
      const t = (u - a) / (b - a), left = s > 0;
      return { uv: patchUv(left ? 'plateL' : 'plateR', left === (face * s > 0) ? 1 - t : t, (v - c) / (d - c)) };
    });
    return this;
  }

  /** A door mirror: shell, glass and arm, which goes from `root` on into the bodywork of `solid`. */
  mirrors(at, root, { solid, size = [0.095, 0.052, 0.052], square = 0.55, patch = 'base', turn = [0, 0, 0] } = {}) {
    const uv = patchUv(patch), [x, y, z] = at;
    root = [...root];
    for (let i = 0; i < 80 && solid(...root) > -0.012; i++) { root[0] -= 0.005; root[1] -= 0.0025; }
    this.paint.pebble(size, square, () => ({ uv }), { at, turn, both: true }, 18);
    this.kit.pebble([size[0] * 0.86, size[1] * 0.80, 0.006], 0.45, FINISH.mirror, { at: [x, y, z - size[2] * 0.98], turn, both: true }, 14);
    this.kit.tube([root, [mix(root[0], x, 0.7), mix(root[1], y, 0.5), mix(root[2], z, 0.6)], [x - size[0] * 0.5, y - size[1] * 0.7, z]], 0.013, FINISH.carbon, { sides: 6, both: true });
    return this;
  }

  /** The underside of zone `tuck`: bodywork that is cut away behind a wheel. */
  belly(skin) { this.kit.skin(skin, 'tuck', { dress: () => FINISH.black }); return this; }

  /**
   * The pit a wheel sits in: a drum round the hub, open to the outside, and
   * its inner wall. It stays under the bodywork of `solid`. The drum comes
   * down to angle `from` ahead of the wheel and `to` behind it, in half turns.
   */
  well(hub, solid, { inner = 0.62, outer = 0.98, radius = 0.42, from = -0.12, to = from } = {}) {
    const n = 18, look = FINISH.hole, start = from * Math.PI, end = (1 - to) * Math.PI, ring = Array.from({ length: n + 1 }, (_, i) => mix(start, end, i / n));
    const at = (x, a) => {
      const y = Math.sin(a) * radius, z = hub + Math.cos(a) * radius;
      if (y <= 0 || solid(x, 0, z) >= 0) return [x, y, z];
      let lo = 0, hi = y + 0.03;
      if (solid(x, hi, z) >= 0) for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (solid(x, m, z) < 0) lo = m; else hi = m; } else lo = hi;
      return [x, Math.min(y, lo - 0.03), z];
    };
    this.kit.band(ring.map((a) => [at(outer, a), at(inner, a)]), look, { both: true });
    this.kit.band(ring.map((a) => { const p = at(inner, a); return [p, [inner, Math.min(p[1], 0) - 0.02, p[2]]]; }), look, { both: true });
    return this;
  }
}

/** Open pipe and ring, for bezels and tow eyes. */
export const pipe = (r, l) => new CylinderGeometry(r, r, l, 14, 1, true);
export const ring = (r, t) => new TorusGeometry(r, t, 6, 20);
/** A tow eye on a stub that comes out of the bodywork at [x, y, z], `s` being 1 at the nose and -1 at the tail. */
export function towEye(kit, [x, y, z], s, look = FINISH.red) {
  kit.rod(0.008, 0.070, FINISH.steel, { at: [x, y, z - s * 0.020], turn: [Math.PI / 2, 0, 0] }, 8);
  kit.rod(0.015, 0.012, look, { at: [x, y, z + s * 0.014], turn: [Math.PI / 2, 0, 0] }, 12);
  kit.add(ring(0.027, 0.0075), look, { at: [x, y, z + s * 0.046], turn: [0, Math.PI / 2, 0] });
}
/** An exhaust `l` metres long with its mouth `at` a spot, to the rear unless turned: a thin wall, and soot inside. */
export function exhaust(kit, r, l, where, { look = FINISH.steel, deep = Math.min(l, 1.15 * r) } = {}) {
  const bore = r * 0.86, soot = { color: [0.030, 0.027, 0.025], surface: [0.8, 0.3] };
  // From the bottom of the bore out, over a rolled lip, and back along the
  // wall, which the heat has browned near the mouth.
  const browned = { color: look.color.map((c, k) => c * [0.62, 0.50, 0.42][k]), surface: look.surface };
  const line = [[0, deep], [bore, deep], [bore, Math.min(deep * 0.95, r * 0.9)], [bore, r * 0.25], [mix(bore, r, 0.25), 0.002], [mix(bore, r, 0.7), -0.001], [r * 1.015, r * 0.12], [r, r * 0.3], [r, Math.min(l, r * 1.2)], [r, Math.max(l, r * 1.21)]];
  const looks = [FINISH.hole, FINISH.hole, FINISH.hole, soot, look, look, look, browned, look, look];
  kit.lathe(line, (j) => looks[j], where);
}

/**
 * A diffuser: the floor turned up at the back between two fences, with
 * `strakes` more between them that reach as far down as the fences do.
 *   half   half its width          ramp(z)  the height of its upper side
 *   from   where it starts         low      how far down the fences reach
 *   to     its rear edge
 */
export function diffuser(kit, { half, from, to, ramp, low, strakes = 5, splay = 0.05 }) {
  const rows = Array.from({ length: 9 }, (_, i) => mix(from, to, i / 8)), at = (x, z) => x * (1 + splay * (from - z) / (from - to));
  kit.plate([...rows.map((z) => [at(half, z), z]), ...rows.map((z) => [-at(half, z), z]).reverse()], 0.010, (u, v, w) => [u, ramp(v) + w, v], FINISH.satin);
  // Its rear edge is turned over.
  kit.tube([[-at(half, to), ramp(to), to], [at(half, to), ramp(to), to]], 0.011, FINISH.satin, { sides: 6, straight: true });
  const foot = to + 0.075, line = [...rows.map((z) => [z, ramp(z) + 0.002]), [foot, low], [mix(foot, from, 0.5), low], [from + 0.06, low + 0.012]];
  for (let i = 0; i <= strakes + 1; i++) {
    const x = mix(-half, half, i / (strakes + 1)), fence = i === 0 || i === strakes + 1;
    kit.plate(line, fence ? 0.016 : 0.011, (u, v, w) => [at(x, u) + w, v, u], fence ? FINISH.satin : FINISH.carbon);
  }
}

/** The same stuff with less light on it: `light`, a share, by height. */
const inShade = (look, light) => (light ? (_, p) => { const k = light(p.y); return { ...look, color: look.color.map((c) => c * k) }; } : look);

/**
 * Slats across a vent in the bonnet, `at` metres along the car, cut to follow
 * the sides of the vent, with its rear edge up. They stay just under the
 * skin: standing proud, they cut steps into whatever is painted beside the vent
 * for anyone who sees the car from the side.
 */
export function slats(kit, vent, height, at) {
  const half = 0.025, lift = 0.012, under = 0.004;
  for (const z of at) {
    const ends = [-half, 0, half].map((v) => Array.from({ length: 500 }, (_, i) => i * 0.002).filter((x) => vent.distance(x, z + v) < -0.004)).map((fits) => [fits[0], fits[fits.length - 1]]);
    if (ends.some(([a]) => a === undefined)) continue;
    const [[a, b], [c, d], [e, f]] = ends;
    kit.plate([[a, -half], [b, -half], [d, 0], [f, half], [e, half], [c, 0]], 0.005, (u, v, w) => [u, height(u, z + v) - under - lift * (1 + v / half) + w, z + v], FINISH.slat, { both: true });
  }
}

/**
 * Slats down a side window, `at` metres along the car, each as tall as the
 * window is where it stands. They lie on the glass with their rear edges up;
 * `flank(y, z)` is how far out the glass is.
 */
export function gills(kit, window, flank, at) {
  const half = 0.028, lift = 0.012, over = 0.004;
  for (const z of at) {
    const fits = Array.from({ length: 200 }, (_, i) => i * 0.005).filter((y) => [-half, 0, half].every((v) => window.distance(z + v, y) < -0.008));
    if (!fits.length) continue;
    const rows = Array.from({ length: 6 }, (_, i) => mix(fits[0], fits[fits.length - 1], i / 5));
    kit.plate([...rows.map((y) => [y, -half]), ...rows.reverse().map((y) => [y, half])], 0.005, (u, v, w) => [flank(u, z + v) + over + lift * (0.5 - v / half * 0.5) + w, u, z + v], FINISH.slat, { both: true });
  }
}

/** A driver in helmet and harness, seated with the hips at `at`. `light` as for inShade. */
export function driver(kit, [x, y, z], { helmet = FINISH.white, band = FINISH.dark, suit = FINISH.dark, lean = 0.42, light = null } = {}) {
  const head = { at: [x, y + 0.66, z - 0.20], scale: [0.92, 1.02, 1.12] };
  // Painted: a band round it above the visor, and one over the crown.
  kit.ball(0.135, ([, v], p, side) => {
    const look = (v > 0.63 && v < 0.72) || (v > 0.72 && Math.abs(p.x * side - x) < 0.026) ? band : helmet;
    return light ? inShade(look, light)(null, p) : look;
  }, head, 28);
  suit = inShade(suit, light);
  // The visor, wrapped round the front and narrowing to the hinges.
  const visor = new SphereGeometry(0.1385, 24, 6, Math.PI * 0.10, Math.PI * 0.80, Math.PI * 0.36, Math.PI * 0.20), v = visor.getAttribute('position');
  for (let i = 0; i < v.count; i++) {
    const p = [v.getX(i), v.getY(i), v.getZ(i)], round = Math.abs(Math.atan2(p[0], p[2])) / (Math.PI * 0.40), mid = 0.0174;
    p[1] = mid + (p[1] - mid) * Math.sqrt(Math.max(0, 1 - round ** 4)); const l = 0.1385 / Math.hypot(...p);
    v.setXYZ(i, p[0] * l, p[1] * l, p[2] * l);
  }
  kit.add(visor, FINISH.visor, head);
  kit.add(new TorusGeometry(0.128, 0.010, 6, 20).rotateX(Math.PI / 2), FINISH.black, { at: [x, y + 0.575, z - 0.20], scale: [0.86, 1, 1.0] });
  kit.pebble([0.205, 0.245, 0.115], 0.6, suit, { at: [x, y + 0.30, z - 0.14], turn: [-lean * 0.5, 0, 0] }, 14);
  for (const s of [1, -1]) {
    kit.ball(0.085, suit, { at: [x + s * 0.20, y + 0.48, z - 0.18] }, 8);
    kit.tube([[x + s * 0.21, y + 0.47, z - 0.17], [x + s * 0.25, y + 0.28, z + 0.08], [x + s * 0.13, y + 0.36, z + 0.30]], 0.045, suit, { sides: 6 });
  }
}

/** A racing seat for someone whose hips are at `at`: a shell with wings beside the head, and the harness. */
function bucket(kit, [x, y, z], light) {
  const shell = inShade(FINISH.seat, light), straps = inShade(FINISH.red, light);
  kit.pebble([0.240, 0.350, 0.055], 0.5, shell, { at: [x, y + 0.30, z - 0.37], turn: [-0.12, 0, 0] }, 14);
  kit.pebble([0.235, 0.070, 0.270], 0.5, shell, { at: [x, y - 0.05, z - 0.06] }, 12);
  for (const s of [1, -1]) {
    kit.pebble([0.030, 0.105, 0.095], 0.5, shell, { at: [x + s * 0.195, y + 0.60, z - 0.30], turn: [-0.12, 0, 0] }, 10);
    kit.pebble([0.035, 0.150, 0.150], 0.5, shell, { at: [x + s * 0.225, y + 0.24, z - 0.24], turn: [-0.12, 0, 0] }, 10);
    kit.tube([[x + s * 0.075, y + 0.53, z - 0.30], [x + s * 0.085, y + 0.47, z - 0.10], [x + s * 0.04, y + 0.12, z + 0.0]], 0.024, straps, { sides: 5 });
  }
}

/** Seat, wheel, dash and roll cage: what shows through the glass. Light comes in at the windows only, so the lower the darker. */
export function cockpit(kit, { x = 0.33, floor = -0.18, seat = -0.42, dash = 0.42, sill = 0.40, roof = 0.80, width = 0.60, back = -0.85, helmet, band, cage = true, hoop = back + 0.12, hips = 0.13 } = {}) {
  const light = (y) => 0.16 + 0.54 * Math.min(1, Math.max(0, (y - floor) / (roof - floor))) ** 1.5, cloth = inShade(FINISH.seat, light), pipes = inShade(FINISH.cage, light);
  kit.box([width * 2, 0.04, dash - back], FINISH.hole, { at: [0, floor, (dash + back) / 2] });
  kit.box([width * 2.05, 0.20, 0.30], cloth, { at: [0, sill - 0.10, dash + 0.16], turn: [0.15, 0, 0] });
  kit.box([width * 2, sill - floor, 0.04], FINISH.hole, { at: [0, (sill + floor) / 2, back] });
  bucket(kit, [x, floor + hips, seat], light);
  driver(kit, [x, floor + hips, seat], { helmet, band, light });
  kit.add(new TorusGeometry(0.155, 0.016, 6, 20), FINISH.rubber, { at: [x, sill - 0.02, dash - 0.24], turn: [-0.32, 0, 0] });
  if (!cage) return;
  const w = width * 0.96, top = width * 0.76;
  kit.tube([[-w, floor, hoop], [-w, sill, hoop], [-top, roof - 0.03, hoop], [top, roof - 0.03, hoop], [w, sill, hoop], [w, floor, hoop]], 0.02, pipes, { sides: 6, straight: true });
  kit.tube([[w, floor, dash + 0.1], [w, sill, dash + 0.02], [top, roof - 0.04, hoop + 0.60], [top, roof - 0.03, hoop]], 0.02, pipes, { sides: 6, both: true, straight: true });
  kit.tube([[-top, roof - 0.05, hoop], [w * 0.9, floor + 0.05, hoop]], 0.018, pipes, { sides: 6, straight: true });
  kit.tube([[w * 0.98, floor + 0.05, dash - 0.05], [w * 0.98, sill - 0.05, hoop]], 0.018, pipes, { sides: 6, both: true, straight: true });
}
