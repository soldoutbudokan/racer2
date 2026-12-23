import { CircleGeometry, CylinderGeometry, RingGeometry, SphereGeometry, TorusGeometry } from 'three';
import { chains, mix } from './clay.js';
import { ON_SHEET, patchUv } from './livery.js';
import { FINISH, Kit } from './kit.js';

/** The moulds a car is poured into, one for each material: a car is a handful of draws. */
export class Shell {
  constructor() {
    this.paint = new Kit({ uv: 2 });         // body colour, with the livery on it
    this.kit = new Kit();
    this.glass = new Kit({ tint: 1 });       // tint: how much the glass hides
    this.head = new Kit({});                 // lamps that shine white
    this.tail = new Kit({});                 // and red, brighter under braking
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

  /** A lamp behind a clear cover: zone `cover` is the glass, and each zone in `lit` shines, sunk below it. */
  lamp(skin, cover, lit, { depth = 0.05, sink = 0.035, kind = 'head', tint = 0.12, floor = FINISH.black } = {}) {
    if (lit.includes(cover)) lit = [cover];
    for (const name of lit) this[kind].skin(skin, name, { sink });
    const all = [...new Set([cover, ...lit])];
    for (const name of all) this.glass.skin(skin, name, { dress: () => ({ tint: [tint] }) });
    // The rim of the whole opening: edges that belong to one of its zones only.
    const edges = new Map();
    for (const name of all) { const t = skin.zones.get(name); for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) edges.set(`${t[i + k]},${t[i + (k + 1) % 3]}`, [t[i + k], t[i + (k + 1) % 3]]); }
    const rims = chains([...edges.values()].filter(([a, b]) => !edges.has(`${b},${a}`) && !(skin.at[a][0] < 1e-4 && skin.at[b][0] < 1e-4)));
    const down = (v) => { const p = skin.at[v], n = skin.normal(v); return [p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth]; };
    for (const rim of rims) this.kit.band(rim.map((v) => [down(v), skin.at[v]]), FINISH.black, { both: true });
    this.floor(skin, rims, depth, floor);
    return this;
  }

  /** A round lamp of radius r facing along `turn`: bezel, bowl, bulb and a domed glass. */
  round(kind, at, r, { turn = [0, 0, 0], both = true, bezel = FINISH.chrome, bowl = FINISH.black, bulb = 0.55, dome = 0.35, tint = 0.15 } = {}) {
    const to = { at, turn, both };
    this.kit.add(new TorusGeometry(r, r * 0.12, 5, 18), bezel, to);
    this.kit.add(new SphereGeometry(r, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.7), bowl, to);
    this[kind].add(new CircleGeometry(r * bulb, 14).translate(0, 0, -r * 0.18), {}, to);
    this.glass.add(new SphereGeometry(r, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, dome), { tint: [tint] }, to);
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

  /** A door mirror: shell, glass and arm. */
  mirrors(at, root, { size = [0.095, 0.052, 0.052], square = 0.55, patch = 'base', turn = [0, 0, 0] } = {}) {
    const uv = patchUv(patch), [x, y, z] = at;
    this.paint.pebble(size, square, () => ({ uv }), { at, turn, both: true }, 18);
    this.kit.pebble([size[0] * 0.86, size[1] * 0.80, 0.006], 0.45, FINISH.mirror, { at: [x, y, z - size[2] * 0.98], turn, both: true }, 14);
    this.kit.tube([root, [mix(root[0], x, 0.7), mix(root[1], y, 0.5), mix(root[2], z, 0.6)], [x - size[0] * 0.5, y - size[1] * 0.7, z]], 0.011, FINISH.carbon, { sides: 6, both: true });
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
export const ring = (r, t) => new TorusGeometry(r, t, 6, 16);
/** An exhaust `l` metres long with its mouth `at` a spot, to the rear unless turned: a thin wall, and soot inside. */
export function exhaust(kit, r, l, where, look = FINISH.steel) {
  const bore = r * 0.86, deep = Math.min(l, 3 * r);
  kit.add(new CylinderGeometry(r, r, l, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, l / 2), look, where);
  kit.add(new RingGeometry(bore, r, 16).rotateY(Math.PI), look, where);
  kit.add(new CylinderGeometry(bore, bore, deep, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, deep / 2), FINISH.hole, where);
  kit.add(new CircleGeometry(bore, 16).rotateY(Math.PI).translate(0, 0, deep), FINISH.hole, where);
}

/** The same stuff with less light on it: `light`, a share, by height. */
const inShade = (look, light) => (light ? (_, p) => { const k = light(p.y); return { ...look, color: look.color.map((c) => c * k) }; } : look);

/**
 * Slats across a vent in the bonnet, `at` metres along the car, each as wide as
 * the vent is where it lies, with its rear edge up. They stay just under the
 * skin: standing proud, they cut steps into whatever is painted beside the vent
 * for anyone who sees the car from the side.
 */
export function slats(kit, vent, height, at) {
  const half = 0.025, lift = 0.012, under = 0.004;
  for (const z of at) {
    const fits = Array.from({ length: 200 }, (_, i) => i * 0.005).filter((x) => [-half, 0, half].every((v) => vent.distance(x, z + v) < -0.006));
    if (!fits.length) continue;
    const a = fits[0], b = fits[fits.length - 1];
    kit.plate([[a, -half], [b, -half], [b, half], [a, half]], 0.005, (u, v, w) => [u, height(u, z + v) - under - lift * (1 + v / half) + w, z + v], FINISH.slat, { both: true });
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

/** Seat, wheel, dash and roll cage: what shows through the glass. Light comes in at the windows only, so the lower the darker. */
export function cockpit(kit, { x = 0.33, floor = -0.18, seat = -0.42, dash = 0.42, sill = 0.40, roof = 0.80, width = 0.60, back = -0.85, helmet, band, cage = true, hoop = back + 0.12 } = {}) {
  const light = (y) => 0.16 + 0.44 * Math.min(1, Math.max(0, (y - floor) / (roof - floor))) ** 1.5, cloth = inShade(FINISH.seat, light), pipes = inShade(FINISH.cage, light);
  kit.box([width * 2, 0.04, dash - back], FINISH.hole, { at: [0, floor, (dash + back) / 2] });
  kit.box([width * 2.05, 0.20, 0.30], cloth, { at: [0, sill - 0.10, dash + 0.16], turn: [0.15, 0, 0] });
  kit.box([width * 2, sill - floor, 0.04], FINISH.hole, { at: [0, (sill + floor) / 2, back] });
  kit.box([0.46, 0.14, 0.50], cloth, { at: [x, floor + 0.12, seat + 0.18] });
  kit.box([0.46, 0.72, 0.10], cloth, { at: [x, floor + 0.46, seat - 0.24], turn: [-0.18, 0, 0] });
  for (const s of [1, -1]) kit.box([0.06, 0.24, 0.18], cloth, { at: [x + s * 0.21, floor + 0.74, seat - 0.20] });
  driver(kit, [x, floor + 0.13, seat], { helmet, band, light });
  kit.add(new TorusGeometry(0.155, 0.016, 6, 20), FINISH.rubber, { at: [x, sill - 0.02, dash - 0.24], turn: [-0.32, 0, 0] });
  if (!cage) return;
  const w = width * 0.96, top = width * 0.76;
  kit.tube([[-w, floor, hoop], [-w, sill, hoop], [-top, roof - 0.03, hoop], [top, roof - 0.03, hoop], [w, sill, hoop], [w, floor, hoop]], 0.02, pipes, { sides: 6, straight: true });
  kit.tube([[w, floor, dash + 0.1], [w, sill, dash + 0.02], [top, roof - 0.04, hoop + 0.60], [top, roof - 0.03, hoop]], 0.02, pipes, { sides: 6, both: true, straight: true });
  kit.tube([[-top, roof - 0.05, hoop], [w * 0.9, floor + 0.05, hoop]], 0.018, pipes, { sides: 6, straight: true });
  kit.tube([[w * 0.98, floor + 0.05, dash - 0.05], [w * 0.98, sill - 0.05, hoop]], 0.018, pipes, { sides: 6, both: true, straight: true });
}
