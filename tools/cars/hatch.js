import { clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix, outline as exact } from '../../src/carModels/clay.js';
import { FINISH, mesh } from '../../src/carModels/kit.js';
import { patchUv } from '../../src/carModels/livery.js';
import { cockpit, exhaust, LENS, pipe, Shell, towEye, slats } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { asSkin, bodywork, glaze, lump } from './body.js';
import { facing, hollow, mark, shaft, sunk, wells, windowIn } from './common.js';
import { outline, panels, Solid } from './kernel.js';

// A rally hatchback: short, tall and square, the wheels in great flat boxes
// that breathe at the back, lamps bolted to the nose, a wing on the roof.
export const AXLE = 1.25, ARCH = 0.412;

// ---------- Lines ----------
const bonnet = curve([[2.06, 0.225], [1.95, 0.285], [1.75, 0.350], [1.45, 0.414], [1.1, 0.468], [0.8, 0.505], [0.3, 0.532], [-0.6, 0.555], [-1.3, 0.572], [-2.0, 0.578]]);
const roof = curve([[1.16, 0.43], [0.96, 0.555], [0.76, 0.680], [0.56, 0.795], [0.36, 0.888], [0.16, 0.950], [-0.06, 0.985], [-0.40, 0.998], [-0.80, 0.984], [-1.2, 0.950], [-1.6, 0.900], [-2.0, 0.84]]);
const plan = curve([[2.05, 0.800], [1.7, 0.845], [1.25, 0.862], [0.6, 0.868], [-0.2, 0.870], [-0.9, 0.868], [-1.4, 0.862], [-1.75, 0.840], [-2.0, 0.805]]);
const lid = panels((z) => {
  const b = bonnet(z), f = ease(2.1, 1.7, z) * ease(0.7, 0.95, z);
  return [[0, b + 0.010 * f, 0.03], [mix(0.30, 0.37, ease(2.0, 0.9, z)), b + 0.012 * f, 0.020], [mix(0.40, 0.47, ease(2.0, 0.9, z)), b - 0.010 * f, 0.025], [0.70, b - 0.008, 0.05], [0.90, b - 0.014, 0.03], [1.12, b - 0.024, 0.02]];
}, () => [0.004]);

// The boxes: how far they stand out, along the car.
export const wide = (z) => 0.152 * ease(2.16, 1.72, z) * ease(0.715, 0.735, z) + 0.158 * ease(-0.56, -0.86, z) * ease(-2.22, -1.72, z);
const side = panels((z) => {
  const p = plan(z), w = wide(z), door = ease(0.95, 0.75, z) * ease(-0.95, -0.75, z);
  return [[-0.32, p - 0.030 + w * 0.90, 0.02], [-0.13, p - 0.012 - 0.022 * door + w, 0.03], [0.16, p - 0.004 - 0.006 * door + w, 0.03], [0.300, p + 0.004 + w * 0.985, 0.014], [0.432, p - 0.010 + w * 0.88, 0.012], [0.482, p - 0.024 + w * 0.10, 0.014], [0.58, p - 0.048, 0.05], [0.95, p - 0.22, 0.05]];
}, (z) => [0, -0.008 * ease(0.95, 0.75, z) * ease(-0.95, -0.75, z), 0, 0]);

const face = panels(() => [[-0.32, 1.950, 0.02], [-0.18, 2.020, 0.02], [0.08, 2.035, 0.02], [0.125, 2.010, 0.014], [0.27, 1.965, 0.03], [0.42, 1.83, 0.04]], () => [0.004]);
export const noseAt = (ax, y) => face(y, 0) - 0.075 * (ax / 0.8) ** 2 - 0.19 * clamp01(ax / 0.96) ** 6;
const back = panels(() => [[-0.32, 1.86, 0.02], [-0.10, 1.965, 0.02], [0.13, 1.985, 0.014], [0.19, 1.955, 0.014], [0.52, 1.920, 0.03], [0.62, 1.885, 0.03]], () => [0.004]);
export const tailAt = (ax, y) => back(y, 0) - 0.055 * (ax / 0.8) ** 2 - 0.13 * clamp01(ax / 0.98) ** 6;
const floor = (ax, z) => -0.225 + 0.21 * ease(-1.52, -1.72, z) * ease(0.60, 0.72, ax) + 0.10 * ease(-1.45, -1.95, z) + 0.06 * ease(1.75, 2.05, z);

const belt = curve([[1.1, 0.70], [0.7, 0.765], [0.2, 0.795], [-0.4, 0.802], [-1.0, 0.790], [-1.5, 0.762], [-1.95, 0.71]]);
const glassSide = panels((z) => { const b = belt(z); return [[0.48, b + 0.010, 0.02], [0.575, b - 0.002, 0.03], [0.90, b - 0.130, 0.05], [1.05, b - 0.23, 0.04]]; }, () => [0, 0.012, 0]);
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.24 * ease(0.0, 0.6, z), stern = -(z + 1.80 + (0.90 - Math.max(y, 0.60)) * 0.34 - 0.13 * ax * ax - 0.10 * (ax / 0.8) ** 6);
  return Math.max(cut(cut((y - roof(z + wrap * ax * ax) + 0.050 * ax * ax) * 0.88, (ax - glassSide(y, z)) * 0.95, 0.062), stern * 0.92, 0.035), 0.42 - y);
}
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(y - lid(ax, z), ax - side(y, z), 0.042);
  f = cut(f, z - noseAt(ax, y), 0.030);
  f = cut(f, -tailAt(ax, y) - z, 0.022);
  return cut(f, floor(ax, z) - y, 0.03);
};
export const base = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), 0.026);

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.665, 0.588, 0.03], ...under(0.475, -0.34, 7, 0.090), [-0.36, 0.594, 0.02]]),
  quarter: outline([[-0.425, 0.596, 0.02], ...under(-0.415, -0.98, 3, 0.090), [-1.24, 0.800, 0.05], [-1.34, 0.640, 0.04], [-1.24, 0.600, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.655, 0.560, 0.05], [0.655, 0.560, 0.05], [0.560, 0.925, 0.06], [-0.560, 0.925, 0.06]]),
  grille: outline([[-0.42, 0.262, 0.015], [0.42, 0.262, 0.015], [0.44, 0.205, 0.015], [-0.44, 0.205, 0.015]]),
  mouth: outline([[-0.50, 0.085, 0.03], [0.50, 0.085, 0.03], [0.58, -0.135, 0.04], [0.52, -0.170, 0.03], [-0.52, -0.170, 0.03], [-0.58, -0.135, 0.04]]),
  duct: outline([[0.665, 0.070, 0.025], [0.835, 0.095, 0.025], [0.850, -0.120, 0.025], [0.700, -0.140, 0.025]]),
  lamp: outline([[0.500, 0.200, 0.015], [0.520, 0.262, 0.02], [0.72, 0.322, 0.05], [0.845, 0.345, 0.02], [0.875, 0.290, 0.03], [0.800, 0.200, 0.04], [0.66, 0.182, 0.04]]),
};
const REAR = {
  glass: outline([[-0.575, 0.640, 0.05], [0.575, 0.640, 0.05], [0.515, 0.890, 0.05], [-0.515, 0.890, 0.05]]),
  lamp: outline([[0.560, 0.360, 0.02], [0.800, 0.350, 0.03], [0.815, 0.520, 0.03], [0.720, 0.530, 0.02], [0.690, 0.430, 0.03], [0.560, 0.420, 0.02]]),
  mesh: outline([[-0.46, 0.075, 0.02], [0.46, 0.075, 0.02], [0.52, -0.045, 0.03], [-0.52, -0.045, 0.03]]),
  vent: outline([[0.62, 0.112, 0.015], [0.83, 0.120, 0.015], [0.83, 0.048, 0.015], [0.66, 0.036, 0.015]]),
};
const ABOVE = { cowl: outline([[-0.755, 0.66, 0.02], [-0.74, 0.80, 0.03], [-0.58, 0.930, 0.10], [-0.30, 0.985, 0.2], [0.30, 0.985, 0.2], [0.58, 0.930, 0.10], [0.74, 0.80, 0.03], [0.755, 0.66, 0.02], [0.60, 0.55, 0.02], [-0.60, 0.55, 0.02]]), vent: outline([[0.13, 1.50, 0.025], [0.32, 1.46, 0.025], [0.36, 1.12, 0.025], [0.14, 1.14, 0.025]]) };

const LAMP = facing(FRONT.lamp, base, [0.45, 0.45, 0.90]), LED = facing(REAR.lamp, base, [0.45, 0.10, -0.90], { rear: true });
const solid = new Solid(base);
hollow(solid, { floor: 0.06, front: 0.86, back: -1.70 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.4, 1.1, 0, 1.2]);
for (const n of ['door', 'quarter']) windowIn(solid, SIDE[n], 'side', [0.4, 1, 0.5, 1.1, -1.45, 0.75]);
solid.open('frame', (x, y, z, b) => Math.max(-(b + 0.047), REAR.glass.distance(x, y)), { k: 0.004, lip: -0.012, box: [-0.8, 0.8, 0.55, 1, -2.0, -1.5] });
const front = [-1.2, 1.2, -0.4, 0.5, 1.4, 2.3], rear = [-1.2, 1.2, -0.4, 0.6, -2.3, -1.6];
solid.open('grille', (x, y, z) => Math.max(FRONT.grille.distance(x, y), noseAt(Math.abs(x), y) - 0.060 - z), { box: front, k: 0.008, lip: 0.003 });
solid.open('mouth', shaft(FRONT.mouth, 'front', 1.80), { box: front, k: 0.018, lip: 0.010 });
solid.open('duct', shaft(FRONT.duct, 'front', 1.74), { box: front, k: 0.014, lip: 0.008 });
solid.open('bowl', LAMP.sunk(0.075), { box: front, k: 0.005, lip: -0.004 });
solid.open('lampR', LED.sunk(0.040), { box: rear, k: 0.005, lip: -0.003 });
solid.open('mesh', (x, y, z) => Math.max(REAR.mesh.distance(x, y), z + tailAt(Math.abs(x), y) - 0.05), { box: rear, k: 0.010, lip: -0.002 });
solid.open('ventR', (x, y, z) => Math.max(REAR.vent.distance(x, y), z + tailAt(Math.abs(x), y) - 0.10), { box: rear, k: 0.012, lip: 0.006 });
solid.open('vent', sunk(ABOVE.vent, 'above', 0.07), { box: [0, 0.6, 0.2, 0.6, 1, 1.6], k: 0.010, lip: 0.004 });
// The boxes are hollow behind the front wheels, and scoop air in ahead of the rear ones.
solid.open('gill', (x, y, z) => Math.max(Math.abs(y - 0.110) - 0.290, 0.890 - x, z - 0.86), { k: 0.012, lip: 0.006, box: [0.8, 1.2, -0.25, 0.48, 0.60, 0.95] });
mark(solid, 'cowl', ABOVE.cowl, 'above', [-0.8, 0.8, 0.45, 0.64, 0.5, 1.05]);
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.62 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit } = car, height = heightOf(base, 0);
  await bodywork(car, solid, [0, 1.10, -0.28, 1.04, -2.06, 2.10], { cabin: FINISH.cloth, frame: FINISH.black, cowl: FINISH.satin, grille: FINISH.black, mouth: FINISH.satin, duct: FINISH.satin, bowl: FINISH.black, lampR: FINISH.black, mesh: FINISH.black, ventR: FINISH.satin, vent: FINISH.satin, gill: FINISH.satin, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > 0 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.5, 1.05, 0, 1.2], 0.30);
  for (const n of ['door', 'quarter']) await glaze(car, base, (x, y, z) => (x > 0.4 ? SIDE[n].distance(z, y) : 1), [0, 0.95, 0.5, 1.05, -1.45, 0.75], 0.46);
  await glaze(car, base, (x, y, z) => (z < -1.5 ? REAR.glass.distance(x, y) : 1), [0, 0.7, 0.55, 1.0, -2.0, -1.5], 0.42);
  await glaze(car, base, (x, y, z) => (z > 1.4 ? LAMP.distance(x, y, z) : 1), [0, 1.0, 0.1, 0.45, 1.4, 2.1], 0.12);
  await glaze(car, base, (x, y, z) => (z < -1.6 ? LED.distance(x, y, z) : 1), [0, 1.0, 0.28, 0.6, -2.1, -1.6], 0.25);

  // Lamps: a hooked strip and two projectors in front, a block and a hook behind.
  const reach = frontOf(base), rearAt = (x, y) => tailAt(Math.abs(x), y);
  car.shiner('head', [[0.525, 0.214], [0.66, 0.198], [0.79, 0.214], [0.850, 0.290], [0.828, 0.296], [0.778, 0.232], [0.66, 0.216], [0.535, 0.230]], reach, { sink: 0.024, steps: 20 });
  for (const [x, y, r] of [[0.632, 0.252, 0.030], [0.728, 0.276, 0.032]]) car.round('head', [x, y, reach(x, y) - 0.050], r, { turn: [-0.10, 0.28, 0], bulb: 0.5, dome: 0.5 });
  car.shiner('tail', [[0.585, 0.374], [0.740, 0.368], [0.785, 0.400], [0.795, 0.508], [0.745, 0.512], [0.738, 0.430], [0.716, 0.404], [0.585, 0.404]], frontOf((x, y, z) => base(x, y, -z)), { sink: 0.014, steps: 18 });
  car.shines('head', [0.70, 0.25, 1.88], 0.07).shines('tail', [0.71, 0.42, -1.90], 0.07);

  // Mesh in the mouth, blades across it, slats in the slim grille above.
  const across = (y, half, back) => [-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * half, y, noseAt(Math.abs(s * half), y) - back], chord: 0.045, pitch: 8, thick: 0.22, camber: 0 }));
  kit.plate(FRONT.mouth.path, 0.002, (u, v, w) => [u, v, noseAt(Math.abs(u), v) - 0.075 + w], mesh(FINISH.alloy, 20));
  for (const [y, half] of [[0.015, 0.51], [-0.075, 0.545]]) kit.foil(across(y, half, 0.022), FINISH.satin, { points: 5 });
  kit.foil(across(0.234, 0.425, 0.022), FINISH.satin, { points: 5 });
  for (const s of [1, -1]) kit.plate(FRONT.duct.path.map(([u, v]) => [u * s, v]), 0.002, (u, v, w) => [u, v, noseAt(Math.abs(u), v) - 0.09 + w], mesh(FINISH.dark, 20));
  kit.plate(REAR.mesh.path, 0.002, (u, v, w) => [u, v, 0.022 - rearAt(u, v) + w], mesh(FINISH.dark, 17));

  // Four lamps in cans on a bar across the nose, in a cover of their own.
  kit.tube([[-0.44, 0.300, 1.965], [0.44, 0.300, 1.965]], 0.015, FINISH.black, { sides: 8, straight: true });
  for (const x of [0.112, 0.338]) {
    const z = 2.075 - x * 0.09, turn = [-0.03, x * 0.22, 0];
    car.round('head', [x, 0.398, z], 0.094, { turn, bulb: 0.34, dome: 0.26, tint: 0.08, bowl: FINISH.alloy, bezel: FINISH.dark });
  }

  // The cover: four teardrops run together, that come down onto the bonnet.
  const pod = (x, y, z) => {
    const ax = Math.abs(x); let d = 1;
    for (const at of [0.112, 0.338]) { const front = 2.068 - at * 0.09, back = Math.max(0, front - z) / 0.30, u = ax - at, v = y - 0.398 + 0.10 * back * back; d = join(d, Math.hypot(u, v < 0 ? v * 0.72 : v) - 0.106 * Math.sqrt(Math.max(0.02, 1 - back * back)), 0.035); }
    d = cut(d, z - (2.066 - ax * 0.09), 0.006);
    // Hollow in front, for the lamps to sit in.
    for (const at of [0.112, 0.338]) d = cut(d, Math.min(0.093 - Math.hypot(ax - at, y - 0.398), z - 1.985 + at * 0.09), 0.003);
    return d;
  };
  await lump(car.paint, pod, [0, 0.50, 0.20, 0.53, 1.74, 2.10], () => ({ uv: patchUv('second') }), { h: 0.006 });
  kit.box([0.004, 0.10, 0.004], FINISH.dark, { at: [0, 0.36, 2.066] });

  // Splitter, dive planes, sump guard, sills, side fins, flaps, roof scoop.
  kit.plate([...Array.from({ length: 17 }, (_, i) => { const x = mix(-0.95, 0.95, i / 16); return [x, noseAt(Math.min(Math.abs(x), 0.9), -0.2) + 0.040]; }), [0.95, 1.70], [-0.95, 1.70]], 0.013, (u, v, w) => [u, -0.198 + w, v], FINISH.satin);
  for (const [y, z, l] of [[0.020, 1.80, 1], [0.150, 1.74, 0.8]]) kit.plate([[0, 0.02], [0.075, -0.04], [0.085, -0.20 * l], [0, -0.21 * l]], 0.006, (u, v, w) => [side(y, z + v) - 0.012 + u, y + w - v * 0.34, z + v], FINISH.carbon, { both: true });
  kit.plate([[-0.55, 1.90], [0.55, 1.90], [0.52, 1.30], [-0.52, 1.30]], 0.012, (u, v, w) => [u, -0.232 + w + (v - 1.30) * 0.045, v], FINISH.alloy);
  kit.plate([[0.70, 0.86], [1.005, 0.80], [0.94, 0.55], [0.94, -0.55], [1.01, -0.82], [0.70, -0.86]], 0.018, (u, v, w) => [u, -0.236 + w, v], FINISH.satin, { both: true });
  for (const y of [-0.02, 0.105, 0.23]) kit.plate([[0.885, 0.835], [0.995, 0.835], [0.995, 0.775], [0.885, 0.765]], 0.007, (u, v, w) => [u, y + w + (v - 0.80) * 0.25, v], FINISH.carbon, { both: true });
  for (const [z, h] of [[AXLE - 0.47, 0.16], [-AXLE - 0.475, 0.19]]) {
    const y0 = -0.160, flap = exact([[0.740, y0], [1.015, y0], [1.020, y0 - h, 0.045], [0.735, y0 - h, 0.045]]).path;
    car.paint.plate(flap, 0.006, (u, v, w) => [u, v, z + (v - y0) * 0.14 + w], () => ({ uv: patchUv('third') }), { both: true });
    kit.box([0.28, 0.022, 0.014], FINISH.dark, { at: [0.878, y0 - 0.006, z], both: true });
    for (const x of [0.765, 0.86]) kit.strut([x, y0 + 0.004, z], [x - 0.12, z > 0 ? -0.09 : 0.035, z + 0.06], 0.020, 0.010, FINISH.steel, { both: true });
  }
  car.paint.pebble([0.165, 0.050, 0.200], 0.42, () => ({ uv: patchUv('dark') }), { at: [0, 0.998, -0.10], turn: [0.06, 0, 0] }, 24);
  kit.pebble([0.140, 0.032, 0.012], 0.35, FINISH.hole, { at: [0, 1.012, 0.098], turn: [0.06, 0, 0] }, 16);
  slats(kit, ABOVE.vent, height, [1.43, 1.365, 1.30, 1.235, 1.17]);

  // The wing: two planes on two posts, end plates that run down beside the glass.
  const span = (chord, y, z, pitch, half = 0.735) => [-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * half, y, z], chord, pitch, thick: 0.12, camber: 0.07 }));
  car.wing(span(0.28, 1.105, -1.640, 7), 'wing', { points: 14 });
  car.paint.foil(span(0.13, 1.165, -1.925, 28), () => ({ uv: patchUv('third') }), { points: 8 });
  kit.foil(span(0.20, 0.975, -1.800, 10, 0.70), FINISH.carbon, { points: 8 });
  car.endPlates([[-1.56, 0.905], [-1.60, 1.130], [-1.68, 1.160], [-2.04, 1.235], [-2.06, 1.02], [-1.99, 0.90], [-1.88, 0.85]], 0.74);
  kit.plate([[-1.50, 0.90], [-1.62, 1.095], [-1.80, 1.110], [-1.86, 0.98], [-1.80, 0.86]], 0.012, (u, v, w) => [0.27 + w, v, u], FINISH.carbon, { both: true });

  car.mirrors([0.945, 0.655, 0.56], [0.79, 0.580, 0.60], { solid: base, size: [0.085, 0.062, 0.055], square: 0.42 });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0.48, -0.04], y: 0.566, reach: 0.52, inner: 0.12, from: 173, to: 84 });
  kit.rod(0.004, 0.32, FINISH.black, { at: [0.0, 1.10, -1.05], turn: [-0.6, 0, 0] }, 5);
  towEye(kit, [0.34, 0.155, 0.002 - rearAt(0.34, 0.155)], -1); towEye(kit, [-0.60, 0.115, noseAt(0.60, 0.115)], 1);
  exhaust(kit, 0.050, 0.16, { at: [0.0, -0.090, -2.01] });
  kit.plate([[-0.58, -1.45], [0.58, -1.45], [0.56, -2.0], [-0.56, -2.0]], 0.01, (u, v, w) => [u, -0.225 + 0.085 * ease(-1.45, -2.0, v) + w, v], FINISH.satin);
  for (const x of [0.18, 0.38, 0.56]) kit.plate([[-1.50, -0.225], [-1.62, -0.205], [-2.0, -0.135], [-2.03, -0.235], [-1.75, -0.245]], 0.009, (u, v, w) => [x + w, v, u], FINISH.carbon, { both: true });
  car.inside();
  cockpit(kit, { x: 0.34, floor: -0.06, seat: -0.36, dash: 0.54, sill: 0.50, roof: 0.945, width: 0.65, back: -1.36, hoop: -0.64 });
  return car;
}

export const LIFT = 0.04;
export const paths = { ...SIDE, ...FRONT, rearGlass: REAR.glass, lampR: REAR.lamp, vent: ABOVE.vent };
