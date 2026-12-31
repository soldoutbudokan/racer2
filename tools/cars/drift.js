import { clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix, sideOf } from '../../src/carModels/clay.js';
import { fine, FINISH, mesh } from '../../src/carModels/kit.js';
import { patchUv } from '../../src/carModels/livery.js';
import { cockpit, diffuser, exhaust, Shell, slats, towEye } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { asSkin, bodywork, glaze } from './body.js';
import { facing, hollow, shaft, sunk, wells, windowIn } from './common.js';
import { outline, panels, Solid } from './kernel.js';

// A Japanese coupe of the nineties after a hard life sideways: a soft, low body
// under riveted arches, an intercooler filling the nose, four round lamps
// behind and a wing on tall stilts.
export const AXLE = 1.275, ARCH = 0.394;

const bonnet = curve([[2.22, 0.075], [2.12, 0.160], [1.95, 0.232], [1.7, 0.304], [1.35, 0.375], [1.0, 0.428], [0.7, 0.462], [0.2, 0.490], [-0.5, 0.520], [-1.1, 0.550], [-1.6, 0.552], [-1.95, 0.538], [-2.12, 0.545], [-2.3, 0.585]]);
const roof = curve([[1.10, 0.390], [0.94, 0.492], [0.74, 0.612], [0.54, 0.716], [0.34, 0.795], [0.12, 0.848], [-0.12, 0.868], [-0.42, 0.858], [-0.74, 0.812], [-1.04, 0.740], [-1.34, 0.652], [-1.64, 0.560], [-1.95, 0.46], [-2.2, 0.38]]);
const plan = curve([[2.2, 0.780], [1.9, 0.850], [1.275, 0.895], [0.7, 0.892], [0, 0.888], [-0.6, 0.896], [-1.275, 0.915], [-1.8, 0.890], [-2.25, 0.820]]);
const lid = panels((z) => {
  const b = bonnet(z), h = hump(z - 1.30, 1.0), r = hump(z + 1.25, 0.95), f = ease(2.15, 1.8, z) * ease(0.7, 1.0, z);
  return [[0, b + 0.012 * f, 0.04], [mix(0.26, 0.38, ease(2.1, 0.9, z)), b + 0.014 * f, 0.022], [mix(0.36, 0.50, ease(2.1, 0.9, z)), b - 0.012 * f + 0.010 * h, 0.06], [0.76, b + 0.052 * h + 0.012 * r, 0.09], [1.12, b - 0.030 + 0.040 * h, 0.02]];
}, () => [0.004, 0, 0.006, 0.010]);
// Arches cut from flat sheet and riveted on: round, with a hard edge all the way.
const HOOPS = [[AXLE, 0.468], [-AXLE, 0.488]], round = (y, z, hub) => Math.hypot((z - hub) * (z < hub ? 0.94 : 1), y);
const arches = (ax, y, z) => { let f = 9; for (const [hub, r] of HOOPS) f = Math.min(f, cut(round(y, z, hub) - r, ax - 1.054 + 0.15 * clamp01((y - 0.10) / 0.4) ** 2 + 0.03 * clamp01(-y / 0.3), 0.055)); return Math.max(f, 0.70 - ax); };
const flange = (ax, y, z) => { let f = 9; for (const [hub, r] of HOOPS) f = Math.min(f, Math.max(round(y, z, hub) - r - 0.036, ax - flank(y, z) - 0.007 + 0.05 * ease(-0.150, -0.060, y - lid(0.88, z)))); return Math.max(f, 0.70 - ax); };
const flank = panels((z) => {
  const p = plan(z), door = ease(0.95, 0.7, z) * ease(-0.95, -0.65, z);
  return [[-0.32, p - 0.040 + 0.030 * door, 0.02], [-0.19, p - 0.012 + 0.020 * door, 0.02], [-0.13, p - 0.030 - 0.018 * door, 0.03], [0.10, p - 0.008 - 0.016 * door, 0.07], [0.33, p, 0.045], [0.50, p - 0.052, 0.05], [0.9, p - 0.24, 0.05]];
}, () => [0, 0, -0.006, 0.004, 0.006]);
const face = panels(() => [[-0.32, 2.130, 0.015], [-0.20, 2.215, 0.02], [0.00, 2.220, 0.04], [0.14, 2.170, 0.05], [0.40, 1.98, 0.05]], () => [0.003, 0, 0.006]);
export const noseAt = (ax, y) => face(y, 0) - 0.105 * (ax / 0.85) ** 2 - 0.17 * clamp01(ax / 0.98) ** 6;
const back = panels(() => [[-0.32, 2.120, 0.02], [-0.08, 2.230, 0.02], [0.13, 2.245, 0.014], [0.165, 2.210, 0.014], [0.42, 2.170, 0.02], [0.50, 2.200, 0.02], [0.62, 2.260, 0.02]], () => [0.004]);
export const tailAt = (ax, y) => back(y, 0) - 0.085 * (ax / 0.85) ** 2 - 0.14 * clamp01(ax / 1.0) ** 6;
const floor = (ax, z) => -0.258 + 0.20 * ease(-1.62, -1.84, z) * ease(0.66, 0.78, ax) + 0.12 * ease(-1.6, -2.25, z) + 0.02 * ease(1.9, 2.2, z);

const belt = curve([[1.1, 0.660], [0.7, 0.712], [0.2, 0.735], [-0.3, 0.728], [-0.8, 0.680], [-1.2, 0.600], [-1.6, 0.50], [-2.1, 0.38]]);
const glassSide = panels((z) => { const b = belt(z); return [[0.42, b + 0.016, 0.02], [0.52, b - 0.004, 0.03], [0.79, b - 0.165, 0.06], [0.95, b - 0.30, 0.04]]; }, () => [0, 0.020, 0]);
export function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.32 * ease(0.0, 0.6, z) - 0.20 * ease(-0.6, -1.4, z);
  return Math.max(cut((y - roof(z + wrap * ax * ax) + 0.070 * ax * ax) * 0.86, (ax - glassSide(y, z)) * 0.94, 0.090), 0.34 - y, -2.05 - z);
}
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(ax - flank(y, z), y - lid(ax, z), 0.060);
  if (ax > 0.65) f = join(Math.min(f, cut(flange(ax, y, z), y - lid(ax, z) - 0.004, 0.02)), cut(arches(ax, y, z), y - lid(ax, z) - 0.004, 0.05), 0.014);
  f = cut(f, z - noseAt(ax, y), 0.050);
  f = cut(f, -tailAt(ax, y) - z, 0.024);
  return cut(f, floor(ax, z) - y, 0.03);
};
export const base = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), mix(0.030, 0.090, ease(-0.7, -1.4, z)));

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.610, 0.525, 0.03], ...under(0.440, -0.40, 7, 0.086), [-0.42, 0.548, 0.02]]),
  quarter: outline([[-0.480, 0.552, 0.015], ...under(-0.460, -0.82, 3, 0.086), [-1.06, 0.635, 0.04], [-1.00, 0.575, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.640, 0.490, 0.06], [0.640, 0.490, 0.06], [0.515, 0.795, 0.07], [-0.515, 0.795, 0.07]]),
  mouth: outline([[-0.50, 0.035, 0.04], [0.50, 0.035, 0.04], [0.555, -0.175, 0.04], [-0.555, -0.175, 0.04]]),
  duct: outline([[0.655, 0.000, 0.03], [0.800, 0.020, 0.03], [0.815, -0.150, 0.03], [0.680, -0.170, 0.03]]),
  lamp: outline([[0.475, 0.115, 0.02], [0.500, 0.165, 0.03], [0.68, 0.225, 0.05], [0.825, 0.245, 0.03], [0.850, 0.200, 0.03], [0.76, 0.130, 0.05]]),
};
const REAR = { panel: outline([[-0.820, 0.405, 0.05], [0.820, 0.405, 0.05], [0.800, 0.215, 0.06], [-0.800, 0.215, 0.06]]), vent: outline([[0.60, 0.060, 0.02], [0.82, 0.070, 0.02], [0.80, -0.060, 0.03], [0.66, -0.070, 0.03]]) };
const ABOVE = {
  rearScreen: outline([[-0.520, -0.700, 0.07], [0.520, -0.700, 0.07], [0.450, -1.360, 0.09], [-0.450, -1.360, 0.09]]),
  vent: outline([[-0.250, 1.500, 0.03], [0.250, 1.500, 0.03], [0.330, 1.130, 0.03], [-0.330, 1.130, 0.03]]),
};
const LAMP = facing(FRONT.lamp, base, [0.42, 0.50, 0.90]);
const solid = new Solid(base);
hollow(solid, { floor: 0.02, front: 0.82, back: -1.36 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.35, 1, 0, 1.2]);
for (const n of ['door', 'quarter']) windowIn(solid, SIDE[n], 'side', [0.35, 1, 0.45, 1, -1.2, 0.7]);
windowIn(solid, ABOVE.rearScreen, 'above', [-0.8, 0.8, 0.5, 1, -1.5, -0.6]);
const front = [-1.2, 1.2, -0.4, 0.4, 1.6, 2.4], rear = [-1.2, 1.2, -0.2, 0.5, -2.5, -1.8];
solid.open('mouth', shaft(FRONT.mouth, 'front', 1.98), { box: front, k: 0.022, lip: 0.013 });
solid.open('duct', shaft(FRONT.duct, 'front', 1.88), { box: front, k: 0.016, lip: 0.009 });
solid.open('bowl', LAMP.sunk(0.070), { box: front, k: 0.005, lip: -0.004 });
solid.open('vent', sunk(ABOVE.vent, 'above', 0.075), { box: [-0.5, 0.5, 0.15, 0.55, 1.0, 1.6], k: 0.010, lip: 0.004 });
solid.open('panel', (x, y, z) => Math.max(REAR.panel.distance(x, y), z + tailAt(Math.abs(x), y) - 0.036), { box: rear, k: 0.008, lip: -0.003 });
solid.open('ventR', (x, y, z) => Math.max(REAR.vent.distance(x, y), z + tailAt(Math.abs(x), y) - 0.10), { box: rear, k: 0.012, lip: 0.006 });
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.62 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit, paint } = car, height = heightOf(base, 0), rearAt = (x, y) => tailAt(Math.abs(x), y), front2 = (x, y) => noseAt(Math.abs(x), y);
  await bodywork(car, solid, [0, 1.12, -0.31, 0.91, -2.34, 2.28], { cabin: FINISH.cloth, frame: FINISH.black, mouth: FINISH.satin, duct: FINISH.satin, bowl: FINISH.black, vent: FINISH.satin, panel: FINISH.black, ventR: FINISH.satin, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > 0 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.4, 0.92, 0, 1.2], 0.30);
  for (const n of ['door', 'quarter']) await glaze(car, base, (x, y, z) => (x > 0.35 ? SIDE[n].distance(z, y) : 1), [0, 0.95, 0.45, 0.92, -1.2, 0.7], 0.42);
  await glaze(car, base, (x, y, z) => (y > 0.5 ? ABOVE.rearScreen.distance(x, z) : 1), [0, 0.7, 0.5, 0.92, -1.5, -0.6], 0.36);
  await glaze(car, base, (x, y, z) => (z > 1.6 ? LAMP.distance(x, y, z) : 1), [0, 1.0, 0.05, 0.35, 1.6, 2.3], 0.10);

  // Lamps: two projectors and a strip under them; four round ones behind.
  const reach = frontOf(base);
  for (const [x, y, r] of [[0.610, 0.166, 0.034], [0.722, 0.188, 0.034]]) car.round('head', [x, y, reach(x, y) - 0.044], r, { turn: [-0.14, 0.24, 0], bulb: 0.5, dome: 0.5 });
  car.shiner('head', [[0.495, 0.124], [0.62, 0.124], [0.75, 0.142], [0.832, 0.200], [0.822, 0.212], [0.742, 0.154], [0.62, 0.136], [0.500, 0.136]], reach, { sink: 0.020, steps: 20 });
  car.shines('head', [0.68, 0.18, 2.00], 0.07).shines('tail', [0.60, 0.31, -2.14], 0.09);
  for (const [x, r] of [[0.680, 0.078], [0.500, 0.064]]) {
    const z = -rearAt(x, 0.31) + 0.006, turn = [0.12, Math.PI - 0.40 * x, 0];
    car.round('tail', [x, 0.310, z], r, { turn, bulb: 0.86, dome: 0.28, tint: 0.10, bezel: FINISH.steel });
  }

  // The intercooler: a core of fins between two tanks, right in the mouth.
  kit.plate([[-0.46, 0.010], [0.46, 0.010], [0.50, -0.150], [-0.50, -0.150]], 0.02, (u, v, w) => [u, v, front2(u, v) - 0.085 + w], FINISH.dark);
  for (let i = 0; i < 7; i++) { const y = 0.000 - i * 0.0245; kit.tube([-0.53, -0.27, 0, 0.27, 0.53].map((x) => [x, y, front2(x, y) - 0.070]), 0.0065, fine(FINISH.alloy, 13), { sides: 5 }); }
  for (const s of [1, -1]) kit.plate(FRONT.duct.path.map(([u, v]) => [u * s, v]), 0.002, (u, v, w) => [u, v, front2(u, v) - 0.07 + w], mesh(FINISH.dark, 18));
  for (const s of [1, -1]) kit.plate(REAR.vent.path.map(([u, v]) => [u * s, v]), 0.002, (u, v, w) => [u, v, 0.05 - rearAt(u, v) + w], mesh(FINISH.dark, 18));
  slats(kit, ABOVE.vent, height, [1.43, 1.355, 1.28, 1.205]);

  // Rivets round the arches.
  for (const [hub, hoop] of HOOPS) for (let i = 0; i <= 18; i++) {
    const r = hoop + 0.020, a = mix(-0.12, 1.12, i / 18) * Math.PI, z = hub + Math.cos(a) * r / (Math.cos(a) < 0 ? 0.94 : 1), y = Math.sin(a) * r;
    if (y < -0.17 || y > lid(0.88, z) - 0.130) continue;
    kit.pebble([0.004, 0.0075, 0.0075], 0.8, FINISH.steel, { at: [sideOf(base, 0.6)(y, z) + 0.001, y, z], both: true }, 8);
  }

  // Splitter, dive planes, skirts with fins, diffuser.
  kit.plate([...Array.from({ length: 21 }, (_, i) => { const x = mix(-1.02, 1.02, i / 20); return [x, front2(Math.min(Math.abs(x), 0.93), -0.2) + 0.070 - 0.03 * Math.abs(x) ** 8]; }), [1.02, 1.68], [-1.02, 1.68]], 0.013, (u, v, w) => [u, -0.270 + w, v], FINISH.carbon);
  for (const [y, z, l] of [[-0.100, 1.99, 0.78], [0.040, 1.95, 0.62]]) kit.plate([[0, 0.02], [0.080, -0.04], [0.090, -0.23 * l], [0, -0.24 * l]], 0.006, (u, v, w) => [sideOf(base)(y, z + v) - 0.012 + u, y + w - v * 0.34, z + v], FINISH.carbon, { both: true });
  kit.plate([[0.78, 0.88], [1.040, 0.84], [0.985, 0.5], [0.985, -0.5], [1.040, -0.84], [0.78, -0.88]], 0.013, (u, v, w) => [u, -0.268 + w, v], FINISH.carbon, { both: true });
  kit.plate([[-0.52, -0.262], [-0.60, -0.150], [-0.78, -0.105], [-0.82, -0.262]], 0.007, (u, v, w) => [1.000 + w, v, u], FINISH.carbon, { both: true });
  diffuser(kit, { half: 0.47, from: -1.62, to: -2.25, ramp: (z) => -0.258 + 0.150 * ease(-1.58, -2.36, z), low: -0.275, strakes: 4 });
  exhaust(kit, 0.060, 0.22, { at: [0.60, -0.110, -2.27], turn: [0.14, -0.10, 0] }, { look: { color: [0.36, 0.33, 0.40], surface: [0.25, 1] } });
  towEye(kit, [-0.52, 0.130, 0.002 - rearAt(0.52, 0.13)], -1, FINISH.yellow); towEye(kit, [0.43, 0.075, front2(0.43, 0.075)], 1, FINISH.yellow);

  // The wing, on two tall uprights from the boot.
  const span = (chord, y, z, pitch) => [-1, -0.62, -0.30, 0, 0.30, 0.62, 1].map((s) => ({ at: [s * 0.860, y - 0.020 * Math.max(0, Math.abs(s) - 0.3), z], chord: chord * (1 - 0.18 * Math.max(0, Math.abs(s) - 0.3)), pitch, thick: 0.12, camber: 0.08 }));
  car.wing(span(0.30, 0.905, -1.945, 7), 'wing', { points: 14 });
  kit.tube([-0.85, -0.4, 0, 0.4, 0.85].map((x) => [x, 0.935, -2.235]), 0.006, FINISH.carbon, { sides: 5 });
  car.endPlates([[-1.90, 0.80], [-1.92, 0.955], [-1.97, 0.985], [-2.27, 1.005], [-2.29, 0.80], [-2.20, 0.745], [-2.00, 0.745]], 0.862, 0.008);
  for (const x of [0.36]) {
    kit.plate([[-1.80, 0.52], [-1.96, 0.86], [-2.03, 0.900], [-2.13, 0.900], [-2.13, 0.865], [-2.06, 0.840], [-1.98, 0.52]], 0.012, (u, v, w) => [x + w, v, u], FINISH.alloy, { both: true });
    kit.box([0.06, 0.012, 0.24], FINISH.dark, { at: [x, height(x, -1.89) + 0.004, -1.89], both: true });
  }
  car.mirrors([0.915, 0.590, 0.520], [0.775, 0.505, 0.55], { solid: base, size: [0.090, 0.050, 0.060], square: 0.6 });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0.44, -0.10], y: 0.496, reach: 0.46, inner: 0.10, from: 172, to: 86 });
  for (const [x, z] of [[0.46, 1.86]]) { kit.rod(0.020, 0.006, FINISH.steel, { at: [x, height(x, z) + 0.002, z], turn: [0.2, 0, 0], both: true }, 14); }
  car.inside();
  cockpit(kit, { x: 0.33, floor: -0.11, seat: -0.34, dash: 0.48, sill: 0.43, roof: 0.825, width: 0.60, back: -1.02, hoop: -0.64, helmet: FINISH.yellow, band: FINISH.dark });
  return car;
}

export const paths = { ...SIDE, ...FRONT, panel: REAR.panel, rearScreen: ABOVE.rearScreen, vent: ABOVE.vent };
