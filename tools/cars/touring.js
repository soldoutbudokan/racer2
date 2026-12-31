import { bell, clamp01, curve, cut, ease, frontOf, heightOf, join, mix, sideOf } from '../../src/carModels/clay.js';
import { fine, FINISH, mesh } from '../../src/carModels/kit.js';
import { cockpit, exhaust, LENS, Shell, towEye } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { asSkin, bodywork, glaze, lump } from './body.js';
import { hollow, shaft, windowIn, wells } from './common.js';
import { outline, panels, Solid } from './kernel.js';

// A compact saloon of about 1990 made into a touring car: three plain boxes, an
// upright grille, square lamps, wheels in squared-off arches that run into the
// skirts, and on the boot a wing out of all proportion.
export const AXLE = 1.33, ARCH = 0.390;

const bonnet = curve([[2.22, 0.375], [2.05, 0.410], [1.7, 0.445], [1.33, 0.470], [0.9, 0.497], [0.5, 0.515], [-0.5, 0.545], [-1.2, 0.575], [-1.7, 0.585], [-2.1, 0.575], [-2.34, 0.560]]);
const roof = curve([[1.02, 0.43], [0.86, 0.545], [0.66, 0.690], [0.50, 0.796], [0.34, 0.872], [0.14, 0.922], [-0.12, 0.946], [-0.50, 0.950], [-0.86, 0.926], [-1.08, 0.878], [-1.28, 0.790], [-1.50, 0.670], [-1.70, 0.555], [-1.9, 0.44]]);
const plan = curve([[2.3, 0.815], [1.9, 0.850], [1.33, 0.862], [0.5, 0.868], [-0.5, 0.868], [-1.33, 0.862], [-1.9, 0.848], [-2.34, 0.810]]);
const lid = panels((z) => {
  const b = bonnet(z), f = ease(2.2, 1.9, z) * ease(0.6, 0.9, z), s = ease(-1.5, -1.8, z);
  return [[0, b + 0.012 * f + 0.004 * s, 0.03], [mix(0.17, 0.29, ease(2.15, 0.8, z)), b + 0.012 * f + 0.003 * s, 0.014], [mix(0.21, 0.335, ease(2.15, 0.8, z)), b, 0.016], [0.66, b - 0.010, 0.05], [0.84, b - 0.020, 0.03], [1.12, b - 0.040, 0.02]];
}, () => [0.003, 0, 0.003]);

// The arches: flat-topped, standing square off the flank and thinning towards the back of each wheel.
const out = (z) => 0.150 * ease(2.02, 1.72, z) * ease(0.80, 0.90, z) + 0.152 * ease(-0.72, -0.96, z) * ease(-2.10, -1.74, z);
const side = panels((z) => {
  const p = plan(z), w = out(z), skirt = 0.040 * ease(1.1, 0.9, z) * ease(-1.1, -0.9, z);
  return [[-0.32, p - 0.012 + skirt + w * 0.94, 0.02], [-0.10, p + 0.002 + skirt + w, 0.02], [-0.045, p + 0.002 + skirt * 0.2 + w, 0.012], [0.20, p + 0.002 + w, 0.03], [0.400, p + 0.002 + w * 0.93, 0.014], [0.452, p - 0.008 + w * 0.10, 0.014], [0.52, p - 0.028, 0.03], [0.62, p - 0.062, 0.05], [0.95, p - 0.23, 0.05]];
}, () => [0, 0, -0.004, 0.003]);

const face = panels(() => [[-0.32, 2.215, 0.015], [-0.18, 2.290, 0.02], [0.00, 2.300, 0.015], [0.055, 2.262, 0.012], [0.10, 2.232, 0.012], [0.345, 2.205, 0.02], [0.45, 2.12, 0.03]], () => [0.003]);
export const noseAt = (ax, y) => face(y, 0) - 0.070 * (ax / 0.85) ** 2 - 0.13 * clamp01(ax / 0.97) ** 9;
const back = panels(() => [[-0.32, 2.215, 0.02], [-0.10, 2.315, 0.02], [0.13, 2.325, 0.012], [0.165, 2.280, 0.012], [0.54, 2.255, 0.02], [0.62, 2.235, 0.03]], () => [0.003]);
export const tailAt = (ax, y) => back(y, 0) - 0.045 * (ax / 0.85) ** 2 - 0.11 * clamp01(ax / 0.97) ** 9;
const floor = (ax, z) => -0.262 + 0.19 * ease(-1.62, -1.84, z) * ease(0.62, 0.74, ax) + 0.09 * ease(-1.7, -2.3, z);

const belt = curve([[1.0, 0.70], [0.6, 0.748], [0.1, 0.765], [-0.5, 0.768], [-1.0, 0.750], [-1.4, 0.712], [-1.8, 0.66]]);
const glassSide = panels((z) => { const b = belt(z); return [[0.44, b + 0.016, 0.02], [0.555, b - 0.002, 0.02], [0.865, b - 0.142, 0.05], [1.0, b - 0.24, 0.04]]; }, () => [0, 0.010, 0]);
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.14 * ease(0.0, 0.6, z) - 0.10 * ease(-0.9, -1.4, z);
  return Math.max(cut((y - roof(z + wrap * ax * ax) + 0.040 * ax * ax) * 0.86, (ax - glassSide(y, z)) * 0.95, 0.055), 0.40 - y);
}
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(y - lid(ax, z), ax - side(y, z), 0.034);
  f = cut(f, z - noseAt(ax, y), 0.018);
  f = cut(f, -tailAt(ax, y) - z, 0.018);
  return cut(f, floor(ax, z) - y, 0.025);
};
export const base = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), 0.020);

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.545, 0.565, 0.02], ...under(0.385, -0.31, 6, 0.082), [-0.31, 0.568, 0.015]]),
  back: outline([[-0.385, 0.570, 0.015], ...under(-0.385, -0.99, 5, 0.082), [-1.175, 0.700, 0.04], [-1.10, 0.590, 0.03], [-1.03, 0.575, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.660, 0.535, 0.04], [0.660, 0.535, 0.04], [0.550, 0.880, 0.05], [-0.550, 0.880, 0.05]]),
  grille: outline([[-0.255, 0.370, 0.02], [0.255, 0.370, 0.02], [0.235, 0.115, 0.03], [-0.235, 0.115, 0.03]]),
  lamp: outline([[0.300, 0.335, 0.012], [0.640, 0.330, 0.012], [0.640, 0.140, 0.02], [0.290, 0.135, 0.02]]),
  amber: outline([[0.660, 0.328, 0.012], [0.775, 0.322, 0.02], [0.780, 0.155, 0.02], [0.660, 0.142, 0.012]]),
  mouth: outline([[-0.42, -0.030, 0.02], [0.42, -0.030, 0.02], [0.42, -0.170, 0.02], [-0.42, -0.170, 0.02]]),
  duct: outline([[0.52, -0.030, 0.02], [0.80, -0.025, 0.02], [0.80, -0.165, 0.02], [0.52, -0.170, 0.02]]),
};
const REAR = {
  lamp: outline([[0.400, 0.440, 0.012], [0.800, 0.432, 0.02], [0.795, 0.225, 0.02], [0.400, 0.220, 0.012]]),
  plate: outline([[-0.265, 0.395, 0.015], [0.265, 0.395, 0.015], [0.265, 0.235, 0.015], [-0.265, 0.235, 0.015]]),
};
const ABOVE = { rearScreen: outline([[-0.555, -1.045, 0.05], [0.555, -1.045, 0.05], [0.585, -1.560, 0.05], [-0.585, -1.560, 0.05]]) };

const solid = new Solid(base);
hollow(solid, { floor: 0.04, front: 0.74, back: -1.50 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.35, 1, 0, 1.1]);
for (const n of ['door', 'back']) windowIn(solid, SIDE[n], 'side', [0.4, 1, 0.45, 1, -1.35, 0.65]);
windowIn(solid, ABOVE.rearScreen, 'above', [-0.8, 0.8, 0.5, 1, -1.75, -0.9]);
const front = [-1.2, 1.2, -0.4, 0.5, 1.8, 2.5], rear = [-1.2, 1.2, -0.1, 0.6, -2.6, -2.0];
const inset = (o, deep) => (x, y, z) => Math.max(o.distance(x, y), noseAt(Math.abs(x), y) - deep - z), insetR = (o, deep) => (x, y, z) => Math.max(o.distance(x, y), z + tailAt(Math.abs(x), y) - deep);
solid.open('grille', inset(FRONT.grille, 0.055), { box: front, k: 0.005, lip: -0.003 });
solid.open('lamp', inset(FRONT.lamp, 0.060), { box: front, k: 0.004, lip: -0.003 });
solid.open('amber', inset(FRONT.amber, 0.018), { box: front, k: 0.004, lip: 0 });
solid.open('mouth', shaft(FRONT.mouth, 'front', 2.08), { box: front, k: 0.012, lip: 0.007 });
solid.open('duct', shaft(FRONT.duct, 'front', 2.06), { box: front, k: 0.012, lip: 0.007 });
solid.open('lampR', insetR(REAR.lamp, 0.030), { box: rear, k: 0.004, lip: -0.003 });
solid.open('plate', insetR(REAR.plate, 0.010), { box: rear, k: 0.004, lip: -0.004 });
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.62 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit } = car, height = heightOf(base, 0), rearAt = (x, y) => tailAt(Math.abs(x), y), front2 = (x, y) => noseAt(Math.abs(x), y);
  await bodywork(car, solid, [0, 1.08, -0.31, 0.99, -2.40, 2.36], { cabin: FINISH.cloth, frame: FINISH.black, grille: FINISH.black, lamp: FINISH.alloy, amber: { color: [0.62, 0.20, 0.02], surface: [0.35, 0] }, mouth: FINISH.satin, duct: FINISH.satin, lampR: FINISH.black, plate: FINISH.black, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > 0 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.45, 1.0, 0, 1.1], 0.30);
  for (const n of ['door', 'back']) await glaze(car, base, (x, y, z) => (x > 0.4 ? SIDE[n].distance(z, y) : 1), [0, 0.95, 0.45, 1.0, -1.35, 0.65], 0.42);
  await glaze(car, base, (x, y, z) => (y > 0.5 ? ABOVE.rearScreen.distance(x, z) : 1), [0, 0.7, 0.5, 1.0, -1.75, -0.9], 0.36);
  for (const n of ['lamp', 'amber']) await glaze(car, base, (x, y, z) => (z > 1.8 ? FRONT[n].distance(x, y) : 1), [0, 1.0, 0.05, 0.42, 1.8, 2.36], 0.06);
  await glaze(car, base, (x, y, z) => (z < -2 ? REAR.lamp.distance(x, y) : 1), [0, 1.0, 0.15, 0.5, -2.40, -2.0], 0.20);

  // The grille: a chrome shell round a rib and rows of slats.
  const loop = (o, z, r, look, both = false) => kit.tube(o.path.map(([x, y]) => [x, y, z(x, y)]), r, look, { sides: 8, closed: true, steps: o.path.length * 2, both });
  loop(FRONT.grille, (x, y) => front2(x, y) + 0.006, 0.013, FINISH.chrome);
  for (let i = 0; i < 9; i++) { const y = 0.342 - i * 0.0255, half = mix(0.246, 0.232, i / 8); kit.tube([-half, 0, half].map((x) => [x, y, front2(x, y) - 0.018]), 0.0050, fine(FINISH.steel, 10), { sides: 5 }); }
  kit.tube([[0, 0.366, front2(0, 0.366) + 0.002], [0, 0.120, front2(0, 0.12) + 0.002]], 0.008, FINISH.chrome, { sides: 6, straight: true });
  // Square lamps, each with a dipped and a main beam behind ribbed glass.
  for (const [x, r] of [[0.545, 0.066], [0.385, 0.058]]) car.round('head', [x, 0.236, front2(x, 0.236) - 0.032], r, { turn: [0, 0.05, 0], bulb: 0.42, dome: 0.2, bowl: FINISH.alloy, bezel: FINISH.steel, tint: 0.05 });
  loop(FRONT.lamp, (x, y) => front2(x, y) + 0.001, 0.004, FINISH.black, true);
  car.shines('head', [0.47, 0.24, 2.18], 0.09).shines('tail', [0.60, 0.33, -2.24], 0.09);
  // Ribbed tail lamps in three bands.
  for (const [a, b, lens] of [[0.335, 0.420, LENS.block], [0.240, 0.318, LENS.grid]]) car.shiner('tail', [[0.415, a], [0.60, a], [0.780, a], [0.780, b], [0.60, b], [0.415, b]], rearAt, { lens, sink: 0.012, steps: 14 });

  // Nose: mesh and blades, a splitter on stays, hooks.
  kit.plate(FRONT.mouth.path, 0.002, (u, v, w) => [u, v, front2(u, v) - 0.06 + w], mesh(FINISH.alloy, 18));
  for (const s of [1, -1]) kit.plate(FRONT.duct.path.map(([u, v]) => [u * s, v]), 0.002, (u, v, w) => [u, v, front2(u, v) - 0.07 + w], mesh(FINISH.dark, 18));
  kit.plate([...Array.from({ length: 21 }, (_, i) => { const x = mix(-0.985, 0.985, i / 20); return [x, front2(Math.min(Math.abs(x), 0.93), -0.2) + 0.075 - 0.03 * Math.abs(x) ** 8]; }), [0.985, 1.76], [-0.985, 1.76]], 0.014, (u, v, w) => [u, -0.272 + w, v], FINISH.satin);
  for (const x of [0.46]) kit.rod(0.005, 0.15, FINISH.steel, { at: [x, -0.205, front2(x, -0.2) + 0.035], turn: [0.35, 0, 0], both: true }, 8);
  kit.plate([[0.80, 0.94], [0.955, 0.90], [0.940, 0.4], [0.940, -0.5], [0.960, -0.95], [0.80, -0.98]], 0.012, (u, v, w) => [u, -0.272 + w, v], FINISH.satin, { both: true });
  towEye(kit, [0.60, 0.090, 0.002 - rearAt(0.60, 0.09)], -1); towEye(kit, [-0.50, 0.010, front2(0.50, 0.01)], 1);

  car.paint.plate([[-0.255, 0.385], [0.255, 0.385], [0.255, 0.245], [-0.255, 0.245]], 0.004, (u, v, w) => [u, v, 0.006 - rearAt(u, v) + w], () => ({ uv: [-1, 0] }));

  // The wing: a deep plane between tall end posts that curl in from the boot, a
  // flap above its tail, and a small spoiler along the top of the rear window.
  const span = (chord, y, z, pitch, half) => [-1, -0.94, -0.5, 0, 0.5, 0.94, 1].map((s) => ({ at: [s * half, y - (Math.abs(s) === 1 ? 0.012 : 0), z], chord, pitch, thick: 0.14, camber: 0.05 }));
  car.wing(span(0.30, 0.905, -2.030, 5, 0.790), 'wing', { points: 14 });
  car.paint.foil(span(0.105, 0.958, -2.300, 24, 0.790), () => ({ uv: [-1, 0] }), { points: 8 });
  car.endPlates([[-1.86, 0.520], [-1.95, 0.75], [-2.00, 0.925], [-2.08, 0.955], [-2.38, 1.000], [-2.42, 0.94], [-2.34, 0.72], [-2.28, 0.520]], 0.800, 0.022);
  // Two struts from the boot lid carry its middle.
  for (const x of [0.36]) { kit.plate([[-1.88, 0.56], [-1.96, 0.76], [-1.985, 0.893], [-2.085, 0.885], [-2.075, 0.74], [-2.02, 0.56]], 0.012, (u, v, w) => [x + w, v, u], FINISH.black, { both: true }); kit.box([0.065, 0.012, 0.19], FINISH.dark, { at: [x, height(x, -1.95) + 0.004, -1.95], both: true }); }
  await lump(kit, (x, y, z) => cut(cut(Math.abs(y - (roof(-1.00) - 0.040 * x * x + 0.030 + (z + 1.00) * -0.02)) - 0.010, Math.abs(z + 1.055) - 0.085, 0.01), Math.abs(x) - 0.56 + 0.2 * (z + 1.0), 0.02), [0, 0.62, 0.86, 1.0, -1.18, -0.94], FINISH.black, { h: 0.005 });

  // Trim: gutters, door handles, a rub strip, a filler, wipers, one aerial.
  const wall = sideOf(base, 0.3);
  kit.tube(Array.from({ length: 14 }, (_, i) => { const z = mix(0.40, -1.00, i / 13), y = roof(z) - 0.060; return [wall(y, z) + 0.001, y, z]; }), 0.005, FINISH.black, { sides: 5, both: true });
  for (const z of [-0.22, -0.98]) kit.pebble([0.012, 0.014, 0.062], 0.35, FINISH.black, { at: [side(0.455, z) + 0.008, 0.455, z], both: true }, 14);
  exhaust(kit, 0.044, 0.14, { at: [0.52, -0.180, -2.345] }); exhaust(kit, 0.044, 0.14, { at: [0.42, -0.180, -2.350] });
  kit.plate([[-0.70, -1.65], [0.70, -1.65], [0.68, -2.17], [-0.68, -2.17]], 0.01, (u, v, w) => [u, -0.262 + 0.07 * ease(-1.65, -2.3, v) + w, v], FINISH.satin);
  for (const x of [0.15, 0.32, 0.62]) kit.plate([[-1.80, -0.255], [-2.32, -0.195], [-2.34, -0.275], [-1.90, -0.285]], 0.008, (u, v, w) => [x + w, v, u], FINISH.carbon, { both: true });
  car.mirrors([0.940, 0.625, 0.475], [0.78, 0.545, 0.50], { solid: base, size: [0.082, 0.058, 0.055], square: 0.35 });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0.0], y: 0.540, reach: 0.56, inner: 0.10, from: 14, to: 166 });
  kit.rod(0.0035, 0.28, FINISH.black, { at: [0.0, 1.055, -0.92], turn: [-0.5, 0, 0] }, 5);
  for (const [x, z] of [[0.50, 1.98]]) kit.rod(0.012, 0.018, FINISH.steel, { at: [x, height(x, z) + 0.006, z], both: true }, 10);
  car.inside();
  cockpit(kit, { x: 0.33, floor: -0.08, seat: -0.34, dash: 0.44, sill: 0.47, roof: 0.90, width: 0.62, back: -1.30, hoop: -0.62, helmet: FINISH.white, band: FINISH.red });
  return car;
}

export const paths = { ...SIDE, ...FRONT, lampR: REAR.lamp, plateR: REAR.plate, rearScreen: ABOVE.rearScreen };
