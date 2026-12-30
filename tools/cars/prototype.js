import { bell, block, clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix, sideOf } from '../../src/carModels/clay.js';
import { FINISH, mesh } from '../../src/carModels/kit.js';
import { ON_SHEET, patchUv } from '../../src/carModels/livery.js';
import { cockpit, diffuser, exhaust, ring, Shell } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { asSkin, bodywork, glaze } from './body.js';
import { facing, hollow, shaft, sunk, wells, windowIn } from './common.js';
import { outline, panels, Solid } from './kernel.js';

// An endurance prototype: a teardrop of a canopy between four tall wings, deep
// channels either side of a nose that all but touches the road, a fin down the
// spine and a wing the width of the car.
export const AXLE = 1.55, ARCH = 0.388;

const spine = curve([[2.52, -0.185], [2.40, -0.130], [2.2, -0.066], [1.9, 0.014], [1.6, 0.086], [1.3, 0.162], [1.0, 0.232], [0.6, 0.288], [0.1, 0.315], [-0.6, 0.322], [-1.2, 0.315], [-1.8, 0.300], [-2.2, 0.300], [-2.5, 0.318]]);
const crest = curve([[2.52, -0.140], [2.42, -0.020], [2.25, 0.130], [2.05, 0.275], [1.85, 0.375], [1.62, 0.430], [1.38, 0.436], [1.12, 0.405], [0.8, 0.338], [0.5, 0.288], [0.1, 0.262], [-0.4, 0.270], [-0.8, 0.322], [-1.15, 0.398], [-1.45, 0.440], [-1.75, 0.446], [-2.1, 0.418], [-2.5, 0.385]]);
const valley = curve([[2.52, -0.205], [2.3, -0.165], [2.0, -0.120], [1.7, -0.070], [1.4, 0.000], [1.1, 0.090], [0.85, 0.190], [0.55, 0.262], [0.1, 0.285], [-0.6, 0.290], [-1.2, 0.285], [-1.8, 0.275], [-2.2, 0.280], [-2.5, 0.302]]);
const plan = curve([[2.52, 0.955], [2.2, 1.000], [1.55, 1.030], [1.1, 1.015], [0.6, 0.985], [0.0, 0.985], [-0.6, 1.000], [-1.1, 1.025], [-1.55, 1.035], [-2.0, 1.025], [-2.5, 0.985]]);
const lid = panels((z) => {
  const c = crest(z), s = spine(z), v = valley(z), f = ease(0.55, 1.2, z);
  return [[0, s, 0.03], [mix(0.34, 0.235, f), s - 0.010, 0.05], [mix(0.50, 0.405, f), v, 0.06], [mix(0.62, 0.540, f), mix(v, c, mix(0.35, 0.16, f)), 0.05], [mix(0.80, 0.700, f), c - 0.004, 0.05], [0.93, c - 0.002, 0.04], [1.12, c - 0.050, 0.02]];
}, () => [0.004, 0, 0, 0.010, 0.004]);
const side = panels((z) => {
  const p = plan(z), mid = ease(1.15, 0.85, z) * ease(-1.15, -0.8, z);
  return [[-0.32, p - 0.020 - 0.03 * mid, 0.02], [-0.215, p - 0.004 - 0.02 * mid, 0.02], [-0.14, p - 0.090 * mid, 0.03], [0.08, p - 0.055 * mid, 0.05], [0.24, p - 0.006, 0.03], [0.50, p - 0.075, 0.04]];
}, () => [0, 0, -0.004, 0.006, 0.006]);
const face = panels(() => [[-0.32, 2.430, 0.012], [-0.255, 2.500, 0.012], [-0.18, 2.505, 0.02], [-0.05, 2.42, 0.05], [0.20, 2.22, 0.06], [0.42, 1.90, 0.05]], () => [0]);
export const noseAt = (ax, y) => face(y, 0) - 0.075 * (ax / 1.0) ** 2 - 0.16 * clamp01(ax / 1.06) ** 8;
const back = panels(() => [[-0.32, 2.30, 0.02], [-0.02, 2.380, 0.02], [0.10, 2.420, 0.012], [0.33, 2.450, 0.012], [0.45, 2.470, 0.02]], () => []);
export const tailAt = (ax, y) => back(y, 0) - 0.040 * ax ** 2 - 0.05 * clamp01(ax / 1.06) ** 10;
const floor = (ax, z) => -0.280 + 0.21 * ease(-1.75, -2.02, z) * ease(0.70, 0.80, ax) + 0.23 * ease(-1.70, -2.45, z) + 0.02 * ease(2.2, 2.5, z);

const roof = curve([[1.42, 0.150], [1.20, 0.275], [0.95, 0.405], [0.70, 0.512], [0.45, 0.592], [0.20, 0.641], [-0.05, 0.660], [-0.35, 0.655], [-0.75, 0.615], [-1.15, 0.550], [-1.55, 0.475], [-1.95, 0.395], [-2.35, 0.31]]);
const belt = curve([[1.35, 0.330], [1.0, 0.440], [0.6, 0.515], [0.2, 0.545], [-0.2, 0.530], [-0.6, 0.460], [-1.0, 0.360], [-1.4, 0.265], [-1.9, 0.170], [-2.4, 0.12]]);
export function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.90 * ease(-0.1, 0.8, z), h = y - 0.34, b = belt(z);
  const flank = ax - (b - (0.26 * h + 0.75 * h * Math.max(h, 0)) * mix(0.8, 1, ease(-1.8, -0.6, z)));
  return Math.max(cut((y - roof(z + wrap * ax * ax) + 0.080 * ax * ax) * 0.86, flank * 0.90, mix(0.055, 0.085, ease(-1.4, 0, z))), 0.05 - y, -2.34 - z);
}
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(y - lid(ax, z), ax - side(y, z), 0.050);
  f = cut(f, z - noseAt(ax, y), 0.040);
  f = cut(f, -tailAt(ax, y) - z, 0.014);
  return cut(f, floor(ax, z) - y, 0.018);
};
export const base = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), mix(0.045, 0.085, ease(0.2, -1.2, z)));

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.660, 0.375, 0.03], ...under(0.575, -0.22, 6, 0.092), [-0.42, 0.500, 0.05], [-0.46, 0.420, 0.04], [-0.30, 0.375, 0.04]]),
  pod: outline([[0.66, 0.165, 0.03], [0.42, 0.185, 0.03], [0.30, 0.060, 0.05], [0.40, -0.120, 0.04], [0.68, -0.130, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.400, 0.285, 0.07], [0.400, 0.285, 0.07], [0.335, 0.592, 0.06], [-0.335, 0.592, 0.06]]),
  lamp: outline([[0.655, 0.065, 0.03], [0.690, 0.235, 0.03], [0.850, 0.275, 0.04], [0.945, 0.215, 0.04], [0.925, 0.075, 0.03], [0.800, 0.040, 0.05]]),
};
const REAR = { panel: outline([[-0.84, 0.325, 0.02], [0.84, 0.325, 0.02], [0.80, 0.120, 0.03], [-0.80, 0.120, 0.03]]), strip: outline([[0.870, 0.350, 0.008], [0.935, 0.350, 0.012], [0.930, 0.205, 0.012], [0.870, 0.205, 0.008]]) };
const ABOVE = {
  front: [0, 1, 2, 3, 4].map((i) => outline([[0.700, 1.700 - i * 0.075, 0.008], [0.905, 1.670 - i * 0.075, 0.008], [0.905, 1.632 - i * 0.075, 0.008], [0.700, 1.662 - i * 0.075, 0.008]])),
  rear: [0, 1, 2, 3, 4].map((i) => outline([[0.720, -1.460 - i * 0.075, 0.008], [0.905, -1.490 - i * 0.075, 0.008], [0.905, -1.528 - i * 0.075, 0.008], [0.720, -1.498 - i * 0.075, 0.008]])),
};

const LAMP = facing(FRONT.lamp, base, [0.20, 0.72, 0.70]);
const solid = new Solid(base);
hollow(solid, { floor: -0.05, front: 0.95, back: -0.55, shell: 0.035 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.15, 1, 0, 1.6], { deep: 0.040 });
windowIn(solid, SIDE.door, 'side', [0.2, 1, 0.3, 0.8, -0.6, 0.8], { deep: 0.040 });
const rear = [-1.2, 1.2, 0, 0.6, -2.7, -2.2];
solid.open('bowl', LAMP.sunk(0.080), { box: [-1.2, 1.2, -0.1, 0.45, 1.6, 2.6], k: 0.005, lip: -0.004 });
solid.open('pod', shaft(SIDE.pod, 'side', 0.60), { box: [0.5, 1.2, -0.25, 0.3, 0.15, 0.8], k: 0.018, lip: 0.010 });
solid.open('panel', (x, y, z) => Math.max(REAR.panel.distance(x, y), z + tailAt(Math.abs(x), y) - 0.09), { box: rear, k: 0.008, lip: 0.003 });
solid.open('strip', (x, y, z) => Math.max(REAR.strip.distance(x, y), z + tailAt(Math.abs(x), y) - 0.03), { box: rear, k: 0.004, lip: -0.003 });
for (const o of [...ABOVE.front, ...ABOVE.rear]) solid.open('louvre', sunk(o, 'above', 0.030), { box: [0.6, 1, 0.2, 0.6, -2, 1.8], k: 0.005, lip: 0.001 });
// The body stops behind the front wheels, and starts again as the floor's edge.
solid.open('gill', (x, y, z) => Math.max(block(x - 1.0, y - 0.075, z - 1.060, 0.20, 0.225, 0.16, 0.02), 0.80 - x), { k: 0.012, lip: 0.006, box: [0.7, 1.3, -0.25, 0.4, 0.8, 1.3] });
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.60 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit, paint } = car, height = heightOf(base, -0.2), rearAt = (x, y) => tailAt(Math.abs(x), y);
  await bodywork(car, solid, [0, 1.10, -0.32, 0.72, -2.56, 2.56], { cabin: FINISH.cloth, frame: FINISH.black, bowl: FINISH.black, pod: FINISH.satin, panel: FINISH.satin, strip: FINISH.black, louvre: FINISH.hole, gill: FINISH.satin, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > 0 ? FRONT.screen.distance(x, y) : 1), [0, 0.6, 0.2, 0.75, 0, 1.6], 0.46);
  await glaze(car, base, (x, y, z) => (x > 0.2 ? SIDE.door.distance(z, y) : 1), [0, 0.8, 0.3, 0.75, -0.6, 0.8], 0.55);
  await glaze(car, base, (x, y, z) => (z > 1.6 ? LAMP.distance(x, y, z) : 1), [0, 1.1, -0.1, 0.42, 1.6, 2.55], 0.08);
  await glaze(car, base, (x, y, z) => (z < -2.2 ? REAR.strip.distance(x, y) : 1), [0, 1.1, 0.05, 0.42, -2.55, -2.2], 0.20);

  // Lamps: four projectors in a square and a blade of light round their outside.
  const reach = frontOf(base);
  for (const [x, y] of [[0.735, 0.105], [0.735, 0.190], [0.838, 0.115], [0.838, 0.205]]) { const z = reach(x, y) - 0.034; kit.box([0.078, 0.060, 0.03], FINISH.dark, { at: [x, y - 0.014, z - 0.020], turn: [-0.55, 0.12, 0], both: true }); car.panel('head', [0.058, 0.040, 0.004], { at: [x, y - 0.002, z - 0.001], turn: [-0.55, 0.12, 0], both: true }); }
  car.shiner('head', [[0.672, 0.082], [0.704, 0.228], [0.848, 0.264], [0.932, 0.212], [0.916, 0.214], [0.844, 0.250], [0.716, 0.218], [0.688, 0.080]], reach, { sink: 0.018, steps: 26 });
  car.shiner('tail', [[0.884, 0.216], [0.884, 0.338], [0.922, 0.338], [0.918, 0.216]], rearAt, { sink: 0.012, steps: 14 });
  car.shines('head', [0.80, 0.16, 2.12], 0.08).shines('tail', [0.90, 0.24, -2.42], 0.07);
  // The wet-weather lamp, on the crash structure.
  kit.box([0.12, 0.11, 0.09], FINISH.black, { at: [0, 0.015, -2.43] }); car.panel('tail', [0.090, 0.080, 0.008], { at: [0, 0.015, -2.478] }, 6);

  // Nose: a blade right across, held on two pylons over the splitter; dive planes.
  const lead = Array.from({ length: 25 }, (_, i) => { const x = mix(-1.03, 1.03, i / 24); return [x, noseAt(Math.min(Math.abs(x), 1.0), -0.26) + 0.035 - 0.05 * Math.abs(x) ** 10]; });
  kit.plate([...lead, [1.03, 1.98], [-1.03, 1.98]], 0.014, (u, v, w) => [u, -0.292 + w, v], FINISH.satin);
  for (const [y, z, l] of [[-0.115, 2.22, 1], [0.020, 2.13, 0.8]]) kit.plate([[0, 0.02], [0.060, -0.03], [0.070, -0.24 * l], [0, -0.25 * l]], 0.006, (u, v, w) => [sideOf(base)(y, z + v) - 0.012 + u, y + w - v * 0.36, z + v], FINISH.carbon, { both: true });
  // Vanes that stand in the channels behind the front wheels.
  for (const [x, z0, z1, h] of [[0.90, 1.17, 0.94, -0.11], [0.955, 1.14, 0.95, -0.17]]) kit.plate([[z0, -0.270], [z0 - 0.04, h], [z1 - 0.02, h - 0.05], [z1, -0.270]], 0.008, (u, v, w) => [x + w + (z0 - u) * 0.18, v, u], FINISH.carbon, { both: true });
  kit.plate([[0.70, 1.10], [1.005, 1.08], [1.000, 0.55], [1.000, -0.90], [1.030, -1.12], [0.70, -1.14]], 0.012, (u, v, w) => [u, -0.290 + w, v], FINISH.satin, { both: true });
  kit.plate(SIDE.pod.path, 0.002, (u, v, w) => [0.74 + w, v, u], mesh(FINISH.dark, 20), { both: true });

  // Tail: mesh across the panel, twin pipes, a diffuser as tall as the rules let it.
  kit.plate(REAR.panel.path, 0.002, (u, v, w) => [u, v, 0.040 - rearAt(u, v) + w], mesh(FINISH.dark, 20));
  exhaust(kit, 0.044, 0.12, { at: [0.20, 0.225, -2.425], both: true });
  const ramp = (z) => -0.280 + 0.265 * ease(-1.70, -2.56, z);
  diffuser(kit, { half: 0.70, from: -1.78, to: -2.44, ramp, low: -0.285, strakes: 6 });
  kit.add(ring(0.030, 0.007), FINISH.red, { at: [0.42, 0.06, -2.43] });

  // The fin, from the back of the roof to the wing.
  paint.plate([[-0.62, roof(-0.62) - 0.03], [-0.80, 0.640], [-1.10, 0.668], [-1.60, 0.690], [-2.28, 0.694], [-2.30, 0.640], [-2.22, 0.420], [-2.10, 0.300], [-1.6, roof(-1.6) - 0.05], [-1.0, roof(-1.0) - 0.05]], 0.013, (u, v, w) => [w, v, u], () => ON_SHEET);
  // The wing, its flap, and end plates that grow out of the rear wings.
  const span = (chord, y, z, pitch, half) => [-1, -0.6, -0.25, 0, 0.25, 0.6, 1].map((s) => ({ at: [s * half, y, z], chord, pitch, thick: 0.12, camber: 0.08 }));
  car.wing(span(0.255, 0.600, -2.165, 4, 0.940), 'wing', { points: 14 });
  paint.foil(span(0.090, 0.638, -2.410, 24, 0.940), () => ({ uv: patchUv('third') }), { points: 8 });
  car.endPlates([[-2.02, 0.400], [-2.06, 0.560], [-2.12, 0.645], [-2.20, 0.672], [-2.50, 0.672], [-2.515, 0.36], [-2.44, 0.340]], 0.948, 0.012);
  for (const x of [0.30]) kit.plate([[-1.93, 0.28], [-2.05, 0.56], [-2.12, 0.672], [-2.20, 0.685], [-2.28, 0.650], [-2.26, 0.612], [-2.20, 0.640], [-2.15, 0.620], [-2.13, 0.52], [-2.09, 0.28]], 0.012, (u, v, w) => [x + w, v, u], FINISH.carbon, { both: true });

  // Roof: an intake like a snorkel, aerials, the leader lights on the flanks.
  paint.pebble([0.120, 0.060, 0.420], 0.60, () => ({ uv: patchUv('base') }), { at: [0, 0.655, -0.60], turn: [-0.06, 0, 0] }, 28);
  kit.pebble([0.096, 0.036, 0.014], 0.45, FINISH.hole, { at: [0, 0.692, -0.190] }, 16);
  kit.rod(0.0035, 0.13, FINISH.black, { at: [0.14, 0.705, -0.10], turn: [-0.3, 0, 0] }, 5); kit.pebble([0.026, 0.020, 0.036], 0.5, FINISH.black, { at: [-0.14, 0.662, -0.02] }, 10);
  // Mirrors stand on the wings, where the driver can see them.
  car.mirrors([0.700, 0.520, 0.93], [0.78, height(0.78, 0.98) - 0.01, 0.99], { solid: base, size: [0.082, 0.045, 0.060], square: 0.45 });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0], y: 0.268, reach: 0.44, inner: 0.06, from: 92, to: 158 });
  car.inside();
  cockpit(kit, { x: 0.20, floor: -0.24, seat: -0.10, dash: 0.62, sill: 0.28, roof: 0.62, width: 0.42, back: -0.54, hoop: -0.42, hips: 0.015, helmet: FINISH.white, band: FINISH.red });
  return car;
}

export const paths = { ...SIDE, ...FRONT, panel: REAR.panel, strip: REAR.strip };
