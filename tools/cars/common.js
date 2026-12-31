/** What the openings of most cars have in common. Outlines are clay.js's, seen from the front, the side or above. */
import { frontOf } from '../../src/carModels/clay.js';
import { cut, outline } from './kernel.js';

const along = { front: [0, 1], side: [2, 1], above: [0, 2] };
/** The skin inside outline `o` taken away to `deep` metres below it: a window, a lamp bowl, a vent. */
export const sunk = (o, view, deep) => { const [u, v] = along[view]; return (...p) => Math.max(-(p[3] + deep), o.distance(p[u], p[v])); };
/** A shaft inside outline `o`, square to the car, as far in as `to` along the axis it is seen along, from its `s` side. */
export const shaft = (o, view, to, s = Math.sign(to)) => { const [u, v] = along[view], w = 3 - u - v; return (...p) => Math.max(o.distance(p[u], p[v]), (to - p[w]) * s); };

/** Glass let into the skin, with a black band `band` metres wide printed round it. */
export function windowIn(solid, o, view, box, { deep = 0.047, band = 0.012 } = {}) { return solid.open('frame', sunk(o, view, deep), { k: 0.008, lip: -band, box }); }

/** The space inside: walls `shell` thick, from `floor` up and between `back` and `front`. */
export function hollow(solid, { floor = 0.02, front, back, shell = 0.042, wide = 1 }) {
  return solid.open('cabin', (x, y, z, b) => cut(b + shell, cut(floor - y, cut(z - front, back - z, 0.05), 0.05), 0.03), { box: [-wide, wide, floor - 0.12, 1.2, back - 0.18, front + 0.14] });
}

/** The skin inside an outline as a stuff of its own, cut along the line but not into: the black below a windscreen. */
export function mark(solid, zone, o, view, box) { const [u, v] = along[view]; return solid.open(zone, (...p) => o.distance(p[u], p[v]) + 0.5, { k: 0.001, lip: -0.5, box }); }

/** Wheel wells, kept under the bodywork, whose upper side is at `top(ax, z)`. */
export function wells(solid, hubs, arch, top, { inner = 0.62, k = 0.010, squash = 0.75, under = 0.025 } = {}) {
  for (const hub of hubs) solid.open('well', (x, y, z) => Math.max(cut(Math.hypot(z - hub, y > 0 ? y : y * squash) - arch, inner - x, 0.03), y - top(Math.abs(x), z) + under), { k, lip: 0.010, box: [inner - 0.12, 1.35, -0.6, 0.7, hub - arch - 0.2, hub + arch + 0.2] });
  return solid;
}

/**
 * An outline drawn from straight ahead (or behind) on skin that slopes away:
 * the same line on the car, but a hole cut square to `dir`, the way the skin
 * there faces, so that its edges are not knives.
 */
export function facing(o, base, dir, { rear = false } = {}) {
  const l = Math.hypot(...dir), w = dir.map((d) => d / l), n = Math.hypot(w[0], w[2]), u = [w[2] / n, 0, -w[0] / n], v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  const reach = frontOf(rear ? (x, y, z) => base(x, y, -z) : base), flat = (p, a) => p[0] * a[0] + p[1] * a[1] + p[2] * a[2], corners = [];
  o.path.forEach((a, i) => {
    const b = o.path[(i + 1) % o.path.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
    for (let q = 0; q < k; q++) { const x = a[0] + (b[0] - a[0]) * q / k, y = a[1] + (b[1] - a[1]) * q / k, p = [x, y, reach(x, y) * (rear ? -1 : 1)]; corners.push([flat(p, u), flat(p, v)]); }
  });
  const square = outline(corners), distance = (x, y, z) => square.distance(x * u[0] + y * u[1] + z * u[2], x * v[0] + y * v[1] + z * v[2]);
  return { path: o.path, distance, sunk: (deep) => (x, y, z, b) => Math.max(-(b + deep), distance(x, y, z)) };
}
