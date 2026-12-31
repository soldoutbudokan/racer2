import { block, bell, clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix, sideOf } from '../../src/carModels/clay.js';
import { FINISH, mesh } from '../../src/carModels/kit.js';
import { towEye, cockpit, diffuser, exhaust, Shell, slats } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { outline, panels, Solid } from './kernel.js';
import { facing } from './common.js';
import { asSkin, bodywork, glaze } from './body.js';

// A front-engined GT3 coupe: long bonnet, cabin well back, wings widened into boxes.
export const AXLE = 1.375, ARCH = 0.392;

const six = (t) => t * t * t * t * t * t;
// ---------- Lines ----------
const bonnet = curve([[2.36, 0.10], [2.25, 0.170], [2.0, 0.250], [1.7, 0.315], [1.375, 0.362], [1.0, 0.405], [0.7, 0.440], [0.2, 0.47], [-0.5, 0.49], [-1.2, 0.515], [-1.7, 0.535], [-2.05, 0.548], [-2.36, 0.585]]);
const crest = curve([[2.36, 0.06], [2.2, 0.165], [1.95, 0.305], [1.7, 0.405], [1.45, 0.474], [1.2, 0.488], [0.95, 0.482], [0.6, 0.464], [0.2, 0.455], [-0.3, 0.462], [-0.8, 0.505], [-1.15, 0.550], [-1.45, 0.566], [-1.8, 0.560], [-2.1, 0.550], [-2.36, 0.585]]);
const roof = curve([[1.02, 0.36], [0.86, 0.455], [0.62, 0.590], [0.40, 0.705], [0.20, 0.790], [0.02, 0.842], [-0.18, 0.870], [-0.42, 0.876], [-0.7, 0.852], [-1.0, 0.800], [-1.3, 0.728], [-1.6, 0.648], [-1.9, 0.565], [-2.2, 0.47]]);
const plan = curve([[2.4, 0.905], [2.0, 0.945], [1.4, 0.955], [0.8, 0.945], [0.3, 0.940], [-0.3, 0.945], [-0.9, 0.955], [-1.4, 0.955], [-2.0, 0.945], [-2.4, 0.92]]);

const top = panels((z) => {
  const b = bonnet(z), c = crest(z), dome = 0.018 * ease(2.1, 1.6, z) * ease(0.6, 0.9, z), dip = 0.030 * ease(2.25, 1.8, z) * ease(0.5, 0.95, z) + 0.012 * ease(-0.9, -1.5, z);
  return [[0, b + dome, 0.03], [mix(0.30, 0.40, ease(2.2, 0.9, z)), b + dome * 0.8, 0.022], [mix(0.50, 0.60, ease(2.2, 0.9, z)), mix(b, c, 0.35) - dip, 0.06], [0.80, c, 0.09], [1.12, c - mix(0.075, 0.034, Math.max(hump(z - 1.3, 0.8), hump(z + 1.4, 0.8))), 0.02]];
}, () => [0.004, 0, 0, 0.004]);

// How far the wings stand out from the doors.
const wide = (z) => 0.128 * ease(2.55, 1.95, z) * ease(0.845, 0.90, z) + 0.128 * ease(-0.70, -1.08, z) * ease(-2.75, -1.95, z);
const side = panels((z) => {
  const p = plan(z), door = ease(0.95, 0.7, z) * ease(-1.0, -0.6, z), w = wide(z);
  return [[-0.32, p - 0.02 + w * 0.80, 0.02], [-0.12, p - 0.018 - 0.035 * door + w * 0.98, 0.035], [0.13, p + 0.006 + w, 0.03], [mix(0.265, 0.30, ease(0.5, -0.9, z)), p + 0.004 + w * 0.97, 0.014], [0.52, p - 0.085 + w * 0.72, 0.05], [0.8, p - 0.26, 0.05]];
}, (z) => { const door = ease(0.95, 0.7, z) * ease(-1.0, -0.6, z); return [0, -0.012 * door, 0.004, 0.004]; });

const face = panels(() => [[-0.32, 2.300, 0.01], [-0.20, 2.330, 0.03], [0.02, 2.338, 0.05], [0.16, 2.300, 0.05], [0.40, 2.12, 0.05]], () => [0, 0.004, 0.004, 0.012]);
export const noseAt = (ax, y) => face(y, 0) - 0.075 * (ax / 0.9) ** 2 - 0.30 * six(clamp01(ax / 1.08));
const back = panels(() => [[-0.32, 2.20, 0.02], [0.00, 2.270, 0.02], [0.17, 2.285, 0.012], [0.24, 2.235, 0.012], [0.455, 2.262, 0.02], [0.60, 2.345, 0.02]], () => []);
export const tailAt = (ax, y) => back(y, 0) - 0.045 * (ax / 0.95) ** 2 - 0.12 * six(clamp01(ax / 1.08));
const floor = (ax, z) => -0.262 + 0.02 * ease(1.9, 2.3, z) + 0.235 * ease(-1.62, -1.86, z) * ease(0.60, 0.74, ax) + 0.13 * ease(-1.7, -2.3, z);

const belt = curve([[1.1, 0.70], [0.7, 0.755], [0.3, 0.792], [-0.1, 0.806], [-0.6, 0.800], [-1.0, 0.770], [-1.4, 0.70], [-1.8, 0.60], [-2.2, 0.50]]);
const glassSide = panels((z) => { const b = belt(z); return [[0.40, b + 0.012, 0.02], [0.50, b - 0.004, 0.03], [0.80, b - 0.178, 0.05], [0.95, b - 0.32, 0.04]]; }, () => [0, 0.016, 0]);
export function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.34 * ease(0.0, 0.6, z) - 0.16 * ease(-0.7, -1.4, z);
  return Math.max(cut((y - roof(z + wrap * ax * ax) + 0.045 * ax * ax) * 0.86, (ax - glassSide(y, z)) * 0.94, 0.07), 0.30 - y, -2.12 - z);
}
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(y - top(ax, z), ax - side(y, z), 0.062);
  f = cut(f, z - noseAt(ax, y), 0.06);
  f = cut(f, -tailAt(ax, y) - z, 0.018);
  return cut(f, floor(ax, z) - y, 0.03);
};
export const base = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), mix(0.03, 0.10, ease(-0.7, -1.5, z)));

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
export const SIDE = {
  door: outline([[0.520, 0.505, 0.03], ...under(0.36, -0.36, 6, 0.090), [-0.40, 0.505, 0.02]]),
  quarter: outline([[-0.455, 0.505, 0.02], ...under(-0.415, -0.86, 4, 0.085), [-1.12, 0.655, 0.04], [-1.02, 0.545, 0.05]]),
};
export const FRONT = {
  screen: outline([[-0.665, 0.462, 0.05], [0.665, 0.462, 0.05], [0.520, 0.815, 0.06], [-0.520, 0.815, 0.06]]),
  mouth: outline([[-0.36, 0.105, 0.05], [0.36, 0.105, 0.05], [0.56, -0.13, 0.05], [0.50, -0.225, 0.04], [-0.50, -0.225, 0.04], [-0.56, -0.13, 0.05]]),
  duct: outline([[0.70, -0.02, 0.03], [0.93, 0.02, 0.04], [0.95, -0.20, 0.03], [0.66, -0.225, 0.03]]),
  lamp: outline([[0.50, 0.120, 0.02], [0.60, 0.205, 0.05], [0.86, 0.275, 0.03], [0.955, 0.265, 0.03], [0.93, 0.185, 0.04], [0.72, 0.105, 0.05]]),
};
export const ABOVE = {
  rearScreen: outline([[-0.52, -0.78, 0.05], [0.52, -0.78, 0.05], [0.43, -1.58, 0.08], [-0.43, -1.58, 0.08]]),
  vent: outline([[0.10, 1.62, 0.04], [0.40, 1.52, 0.04], [0.47, 1.17, 0.04], [0.13, 1.22, 0.04]]),
};
export const REAR = {
  lamp: outline([[0.40, 0.415, 0.01], [0.93, 0.432, 0.03], [0.955, 0.345, 0.03], [0.42, 0.355, 0.01]]),
  mesh: outline([[-0.66, 0.135, 0.03], [0.66, 0.135, 0.03], [0.74, -0.02, 0.04], [-0.74, -0.02, 0.04]]),
};

const LAMP = facing(FRONT.lamp, base, [0.40, 0.60, 0.80]);
const solid = new Solid(base);
const within = (o, u, v, deep) => (x, y, z, b) => Math.max(-(b + deep), o.distance(u(x, y, z), v(x, y, z)));
const X = (x) => x, Y = (x, y) => y, Zc = (x, y, z) => z;
solid.open('cabin', (x, y, z, b) => cut(b + 0.042, cut(0.02 - y, cut(z - 0.86, -1.62 - z, 0.05), 0.05), 0.03), { box: [-1, 1, -0.1, 1, -1.8, 1] });
solid.open('frame', within(FRONT.screen, X, Y, 0.047), { k: 0.008, lip: -0.012, box: [-1, 1, 0.3, 1, -0.1, 1.2] });
for (const n of ['door', 'quarter']) solid.open('frame', within(SIDE[n], Zc, Y, 0.047), { k: 0.008, lip: -0.012, box: [0.3, 1, 0.4, 1, -1.3, 0.7] });
solid.open('frame', within(ABOVE.rearScreen, X, Zc, 0.047), { k: 0.008, lip: -0.012, box: [-1, 1, 0.45, 1, -1.8, -0.6] });
// The lining of a hole goes in square to the car, not to the skin.
const front = [-1.2, 1.2, -0.4, 0.45, 1.5, 2.6], rear = [-1.2, 1.2, -0.4, 0.7, -2.6, -1.8];
solid.open('mouth', (x, y, z) => Math.max(FRONT.mouth.distance(x, y), 2.10 - z), { box: front, k: 0.022, lip: 0.012 });
solid.open('duct', (x, y, z) => Math.max(FRONT.duct.distance(x, y), 1.98 - z), { box: front, k: 0.018, lip: 0.012 });
solid.open('bowl', LAMP.sunk(0.085), { box: front, k: 0.005, lip: -0.004 });
solid.open('vent', within(ABOVE.vent, X, Zc, 0.10), { box: [0, 0.7, 0.2, 0.6, 1, 1.8], k: 0.012 });
solid.open('lampR', (x, y, z) => Math.max(REAR.lamp.distance(x, y), z + tailAt(x, y) - 0.045), { box: rear, k: 0.005, lip: -0.004 });
// The hollow over the diffuser is bare all round.
solid.open('under', (x, y, z) => Math.max(y - 0.150, z + 1.5, Math.abs(x) - 0.80) + 0.5, { box: [-0.9, 0.9, -0.35, 0.17, -2.6, -1.45], k: 0.001, lip: -0.5 });
solid.open('mesh', (x, y, z) => Math.max(REAR.mesh.distance(x, y), z + tailAt(x, y) - 0.06), { box: rear, k: 0.010, lip: -0.004 });
for (const hub of [AXLE, -AXLE]) solid.open('well', (x, y, z) => Math.max(cut(Math.hypot(z - hub, y > 0 ? y : y * 0.75) - ARCH, 0.62 - x, 0.03), y - top(x, z) + 0.025), { k: 0.010, lip: 0.010, box: [0.5, 1.3, -0.5, 0.6, hub - 0.6, hub + 0.6] });
// Air let out behind the front wheels, and taken in ahead of the rear ones.
solid.open('gill', (x, y, z) => Math.max(block(x - 1.0, y - 0.05, z - 0.855, 0.14, 0.20 - 0.12 * (z - 0.855), 0.075, 0.02), 0.885 - x), { k: 0.014, box: [0.8, 1.2, -0.3, 0.45, 0.6, 1.05] });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit } = car;
  await bodywork(car, solid, [0, 1.16, -0.33, 0.92, -2.45, 2.45], { cabin: FINISH.cloth, frame: FINISH.black, mouth: FINISH.satin, duct: FINISH.satin, bowl: FINISH.black, lampR: FINISH.black, mesh: FINISH.black, under: FINISH.satin, vent: FINISH.satin, well: FINISH.hole, gill: FINISH.satin });
  const screen = await glaze(car, base, (x, y, z) => (z > -0.1 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.4, 0.95, -0.1, 1.2], 0.42);
  for (const n of ['door', 'quarter']) await glaze(car, base, (x, y, z) => (x > 0.3 ? SIDE[n].distance(z, y) : 1), [0, 0.95, 0.4, 0.95, -1.3, 0.7], 0.5);
  await glaze(car, base, (x, y, z) => (y > 0.4 ? ABOVE.rearScreen.distance(x, z) : 1), [0, 0.7, 0.45, 0.95, -1.8, -0.6], 0.4);
  await glaze(car, base, (x, y, z) => (z > 1.5 ? LAMP.distance(x, y, z) : 1), [0, 1.2, 0, 0.45, 1.4, 2.5], 0.12);
  await glaze(car, base, (x, y, z) => (z < -1.8 ? REAR.lamp.distance(x, y) : 1), [0, 1.2, 0.25, 0.6, -2.5, -1.8], 0.35);

  // Splitter, dive planes, skirts.
  const lead = Array.from({ length: 21 }, (_, i) => { const x = mix(-1.07, 1.07, i / 20); return [x, noseAt(Math.min(Math.abs(x), 1.02), -0.2) + 0.060 - 0.04 * six(Math.abs(x))]; });
  kit.plate([...lead, [1.07, 1.80], [-1.07, 1.80]], 0.014, (u, v, w) => [u, -0.285 + w, v], FINISH.satin);
  for (const [y, z, l] of [[-0.13, 2.02, 0.74], [0.03, 1.96, 0.56]]) kit.plate([[0, 0.02], [0.085, -0.05], [0.09, -0.26 * l], [0, -0.27 * l]], 0.006, (u, v, w) => [sideOf(base)(y, z + v) - 0.01 + u, y + w - v * 0.30, z + v], FINISH.carbon, { both: true });
  kit.plate([[0.80, 0.92], [1.045, 0.86], [1.00, 0.4], [1.00, -0.5], [1.05, -0.96], [0.80, -0.98]], 0.014, (u, v, w) => [u, -0.278 + w, v], FINISH.satin, { both: true });
  slats(kit, ABOVE.vent, heightOf(base), [1.52, 1.45, 1.38, 1.31, 1.24]);
  for (const z of [0.56, 0.45]) exhaust(kit, 0.038, 0.12, { at: [1.0, -0.215, z], turn: [0, -Math.PI / 2, 0], both: true });

  const ramp = (z) => -0.268 + 0.190 * ease(-1.58, -2.36, z), rearAt = (x, y) => tailAt(Math.abs(x), y);
  diffuser(kit, { half: 0.70, from: -1.62, to: -2.31, ramp, low: -0.270, strakes: 6 });
  towEye(kit, [0.52, 0.190, 0.002 - rearAt(0.52, 0.19)], -1); towEye(kit, [-0.66, -0.170, noseAt(0.66, -0.17)], 1);
  kit.plate(REAR.mesh.path, 0.002, (u, v, w) => [u, v, 0.030 - rearAt(u, v) + w], mesh(FINISH.dark, 17));
  kit.plate(FRONT.mouth.path, 0.002, (u, v, w) => [u, v, noseAt(Math.abs(u), v) - 0.085 + w], mesh(FINISH.alloy, 24));
  for (const [y, half] of [[0.040, 0.42], [-0.035, 0.48], [-0.110, 0.55], [-0.180, 0.52]]) kit.foil([-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * half, y, noseAt(Math.abs(s * half), y) - 0.022], chord: 0.055, pitch: 8, thick: 0.2, camber: 0 })), FINISH.satin, { points: 5 });
  for (const s of [1, -1]) kit.plate(FRONT.duct.path.map(([u, v]) => [u * s, v]), 0.002, (u, v, w) => [u, v, noseAt(Math.abs(u), v) - 0.12 + w], mesh(FINISH.dark, 24));
  car.shiner('tail', [[0.44, 0.372], [0.68, 0.372], [0.935, 0.362], [0.915, 0.392], [0.68, 0.398], [0.44, 0.395]], rearAt, { sink: 0.018 });
  car.shiner('head', [[0.545, 0.128], [0.72, 0.124], [0.915, 0.196], [0.935, 0.256], [0.915, 0.258], [0.895, 0.212], [0.72, 0.146], [0.56, 0.146]], frontOf(base), { sink: 0.030, steps: 20 });
  for (const x of [0.70, 0.80]) car.round('head', [x, 0.193 + (x - 0.70) * 0.35, 2.02 - (x - 0.70) * 0.6], 0.036, { turn: [-0.15, 0.25, 0], bulb: 0.42, dome: 0.5 });
  car.shines('head', [0.77, 0.19, 2.08], 0.06).shines('tail', [0.68, 0.385, -2.2], 0.07);

  // Wing on swan necks.
  const span = (chord, y, z, pitch) => [-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * 0.955, y, z], chord, pitch, thick: 0.13, camber: 0.07 }));
  car.wing(span(0.30, 0.862, -2.06, 6), 'wing', { points: 14 });
  kit.foil(span(0.085, 0.905, -2.350, 28), FINISH.carbon, { points: 7 });
  car.endPlates([[-2.00, 0.93], [-2.06, 0.965], [-2.44, 0.985], [-2.45, 0.71], [-2.36, 0.655], [-2.14, 0.67]], 0.96);
  kit.plate([[-1.78, 0.52], [-1.94, 0.80], [-2.04, 0.97], [-2.12, 0.995], [-2.23, 0.955], [-2.25, 0.895], [-2.21, 0.895], [-2.13, 0.930], [-2.07, 0.905], [-2.04, 0.80], [-1.99, 0.52]], 0.012, (u, v, w) => [0.33 + w, v, u], FINISH.carbon, { both: true });

  car.mirrors([1.0, 0.605, 0.50], [0.76, 0.52, 0.52], { solid: base, turn: [0, -0.12, 0.06] });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0], y: 0.470, reach: 0.58, inner: 0.10, from: 12, to: 168 });
  kit.rod(0.004, 0.20, FINISH.black, { at: [0.0, 0.955, -0.72], turn: [-0.35, 0, 0] }, 5);
  car.inside();
  cockpit(kit, { x: 0.33, band: FINISH.red });
  return car;
}

export const paths = { ...SIDE, ...FRONT, lampR: REAR.lamp, mesh: REAR.mesh, ...ABOVE };
