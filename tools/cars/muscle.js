import { bell, clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix, sideOf } from '../../src/carModels/clay.js';
import { fine, FINISH } from '../../src/carModels/kit.js';
import { cockpit, exhaust, gills, LENS, Shell } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { asSkin, bodywork, glaze, lump } from './body.js';
import { hollow, mark, shaft, sunk, wells, windowIn } from './common.js';
import { outline, panels, Solid } from './kernel.js';

// A big-engined coupe of the late sixties, prepared for the track: long flat
// bonnet, a grille set deep behind chrome, a crease that runs from the front
// wheel to the hips, and a roof that falls to a ducktail.
export const AXLE = 1.475, ARCH = 0.392;

// ---------- Lines ----------
const bonnet = curve([[2.50, 0.392], [2.35, 0.408], [2.0, 0.428], [1.5, 0.445], [0.9, 0.462], [0.5, 0.472], [-0.5, 0.482], [-1.2, 0.500], [-1.8, 0.492], [-2.2, 0.476], [-2.36, 0.486], [-2.52, 0.532]]);
const roof = curve([[0.86, 0.37], [0.70, 0.480], [0.50, 0.615], [0.32, 0.728], [0.14, 0.815], [-0.06, 0.862], [-0.32, 0.884], [-0.62, 0.878], [-0.95, 0.836], [-1.30, 0.752], [-1.65, 0.640], [-1.95, 0.53], [-2.3, 0.40]]);
const plan = curve([[2.5, 0.885], [2.2, 0.925], [1.475, 0.950], [0.8, 0.945], [0.2, 0.935], [-0.4, 0.940], [-0.9, 0.960], [-1.4, 0.975], [-2.0, 0.955], [-2.5, 0.905]]);
const hip = (z) => hump(z + 1.45, 1.05);

const lid = panels((z) => {
  const b = bonnet(z), scoop = 0.040 * ease(1.98, 1.90, z) * ease(0.86, 1.08, z), f = ease(2.45, 2.1, z);
  return [[0, b + scoop, 0.03], [mix(0.236, 0.250, ease(1.9, 0.9, z)), b + scoop * 0.92, 0.010], [mix(0.285, 0.305, ease(1.9, 0.9, z)), b, 0.012], [0.60, b - 0.004, 0.04], [0.86, b + 0.012 * f + 0.022 * hip(z), 0.05], [1.12, b - 0.040 + 0.010 * hip(z), 0.02]];
}, (z) => [0.002, 0, 0.003, 0, 0.003]);

const flare = (y, z) => { let w = 0; for (const [hub, out] of [[AXLE, 0.078], [-AXLE, 0.066]]) { const d = Math.hypot(z - hub, y); w += out * (1 - ease(0.415, 0.545, d)) * (1 - 0.4 * clamp01(-y / 0.25)) + 0.010 * bell(d - 0.405, 0.022); } return w; };
const flank = panels((z) => {
  const p = plan(z), line = mix(0.225, 0.262, ease(0.4, -1.3, z)), door = ease(1.05, 0.8, z) * ease(-1.05, -0.8, z);
  return [[-0.32, p - 0.058, 0.02], [-0.06, p - 0.030 - 0.010 * door, 0.05], [line - 0.016, p - 0.016, 0.012], [line, p, 0.010], [0.44, p - 0.026 + 0.012 * hip(z), 0.05], [0.62, p - 0.090, 0.05], [0.9, p - 0.26, 0.05]];
}, (z) => [0, -0.010 * ease(1.05, 0.8, z) * ease(-1.05, -0.8, z), 0, 0.004]);
const side = (y, z) => flank(y, z) + flare(y, z);

const face = panels(() => [[-0.32, 2.315, 0.02], [-0.14, 2.400, 0.03], [0.02, 2.425, 0.02], [0.05, 2.425, 0.01], [0.30, 2.462, 0.02], [0.385, 2.440, 0.03], [0.47, 2.36, 0.03]], () => [0.006]);
export const noseAt = (ax, y) => face(y, 0) - 0.085 * (ax / 0.9) ** 2 - 0.10 * clamp01(ax / 0.98) ** 10;
const back = panels(() => [[-0.32, 2.285, 0.02], [-0.06, 2.405, 0.03], [0.05, 2.425, 0.02], [0.37, 2.440, 0.012], [0.43, 2.425, 0.012], [0.50, 2.480, 0.02], [0.60, 2.50, 0.02]], () => [0.006]);
export const tailAt = (ax, y) => back(y, 0) - 0.055 * (ax / 0.9) ** 2 - 0.09 * clamp01(ax / 0.98) ** 10;
const floor = (ax, z) => -0.255 + 0.20 * ease(-1.68, -1.95, z) * ease(0.62, 0.76, ax) + 0.12 * ease(-1.75, -2.45, z) + 0.035 * ease(2.05, 2.4, z);

const belt = curve([[0.9, 0.70], [0.5, 0.752], [0.0, 0.780], [-0.5, 0.786], [-1.0, 0.768], [-1.5, 0.712], [-2.0, 0.61], [-2.4, 0.52]]);
const glassSide = panels((z) => { const b = belt(z); return [[0.40, b + 0.010, 0.02], [0.50, b - 0.004, 0.03], [0.79, b - 0.158, 0.06], [0.95, b - 0.30, 0.04]]; }, () => [0, 0.014, 0]);
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.20 * ease(0.0, 0.5, z) - 0.06 * ease(-0.9, -1.6, z);
  return Math.max(cut((y - roof(z + wrap * ax * ax) + 0.050 * ax * ax) * 0.87, (ax - glassSide(y, z)) * 0.94, 0.065), 0.32 - y, -2.20 - z);
}
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(y - lid(ax, z), ax - side(y, z), 0.036);
  f = cut(f, z - noseAt(ax, y), 0.024);
  f = cut(f, -tailAt(ax, y) - z, 0.016);
  return cut(f, floor(ax, z) - y, 0.03);
};
export const base = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), mix(0.025, 0.09, ease(-1.1, -1.8, z)));

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.445, 0.518, 0.03], ...under(0.315, -0.44, 7, 0.086), [-0.47, 0.518, 0.02]]),
  quarter: outline([[-0.525, 0.520, 0.02], ...under(-0.50, -0.80, 3, 0.086), [-1.00, 0.655, 0.06], [-0.94, 0.525, 0.04]]),
  scoop: [0, 1, 2].map((i) => outline([[-0.735 - i * 0.062, 0.385, 0.008], [-0.765 - i * 0.062, 0.385, 0.008], [-0.735 - i * 0.062, 0.275, 0.008], [-0.705 - i * 0.062, 0.275, 0.008]])),
};
const FRONT = {
  screen: outline([[-0.640, 0.482, 0.05], [0.640, 0.482, 0.05], [0.520, 0.818, 0.06], [-0.520, 0.818, 0.06]]),
  grille: outline([[-0.785, 0.318, 0.03], [0.785, 0.318, 0.03], [0.770, 0.085, 0.03], [-0.770, 0.085, 0.03]]),
  slot: outline([[-0.34, -0.105, 0.02], [0.34, -0.105, 0.02], [0.32, -0.175, 0.02], [-0.32, -0.175, 0.02]]),
  marker: outline([[0.47, -0.095, 0.03], [0.70, -0.090, 0.03], [0.68, -0.160, 0.03], [0.48, -0.160, 0.03]]),
};
const REAR = { panel: outline([[-0.80, 0.345, 0.02], [0.80, 0.345, 0.02], [0.78, 0.135, 0.02], [-0.78, 0.135, 0.02]]) };
const ABOVE = {
  rearScreen: outline([[-0.545, -0.98, 0.07], [0.545, -0.98, 0.07], [0.485, -1.74, 0.08], [-0.485, -1.74, 0.08]]),
  cowl: outline([[-0.755, 0.62, 0.02], ...[-0.72, -0.60, -0.45, -0.30, -0.15, 0, 0.15, 0.30, 0.45, 0.60, 0.72].map((x) => [x, 0.800 - 0.20 * x * x - 0.10 * x ** 6, 0.03]), [0.755, 0.62, 0.02], [0.60, 0.45, 0.02], [-0.60, 0.45, 0.02]]),
  scoop: outline([[-0.125, 1.905, 0.01], [0.125, 1.905, 0.01], [0.125, 1.935, 0.01], [-0.125, 1.935, 0.01]]),
};

const solid = new Solid(base);
hollow(solid, { floor: 0.02, front: 0.72, back: -1.72 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.3, 1, -0.2, 1]);
for (const n of ['door', 'quarter']) windowIn(solid, SIDE[n], 'side', [0.35, 1, 0.4, 1, -1.2, 0.6]);
windowIn(solid, ABOVE.rearScreen, 'above', [-0.8, 0.8, 0.45, 1, -1.9, -0.8]);
const front = [-1.2, 1.2, -0.4, 0.45, 2.0, 2.6], rear = [-1.2, 1.2, -0.1, 0.5, -2.6, -2.1];
solid.open('grille', (x, y, z) => Math.max(FRONT.grille.distance(x, y), noseAt(Math.abs(x), y) - 0.095 - z), { box: front, k: 0.010, lip: 0.030 });
solid.open('slot', shaft(FRONT.slot, 'front', 2.24), { box: front, k: 0.012, lip: 0.006 });
solid.open('marker', sunk(FRONT.marker, 'front', 0.022), { box: front, k: 0.006, lip: 0.003 });
solid.open('panel', (x, y, z) => Math.max(REAR.panel.distance(x, y), z + tailAt(Math.abs(x), y) - 0.028), { box: rear, k: 0.006, lip: 0.012 });
for (const o of SIDE.scoop) solid.open('gill', sunk(o, 'side', 0.035), { box: [0.6, 1.2, 0.2, 0.45, -1.0, -0.6], k: 0.006, lip: 0.002 });
mark(solid, 'cowl', ABOVE.cowl, 'above', [-0.8, 0.8, 0.40, 0.56, 0.4, 0.95]);
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.64 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit } = car;
  await bodywork(car, solid, [0, 1.12, -0.31, 0.93, -2.56, 2.52], { cabin: FINISH.cloth, frame: FINISH.black, cowl: FINISH.satin, grille: FINISH.satin, slot: FINISH.satin, marker: FINISH.yellow, panel: FINISH.black, gill: FINISH.hole, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > -0.2 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.4, 0.95, -0.2, 1], 0.26);
  for (const n of ['door', 'quarter']) await glaze(car, base, (x, y, z) => (x > 0.35 ? SIDE[n].distance(z, y) : 1), [0, 0.95, 0.4, 0.95, -1.2, 0.6], 0.36);
  await glaze(car, base, (x, y, z) => (y > 0.45 ? ABOVE.rearScreen.distance(x, z) : 1), [0, 0.7, 0.45, 0.95, -1.9, -0.8], 0.32);

  // Chrome blades front and rear, wrapped round the corners, on black irons.
  const blade = (at, y0, half, r) => (x, y, z) => { const ax = Math.abs(x), e = at(Math.min(ax, 1.0), y0), v = (y - y0) / half; return cut(cut(Math.abs(y - y0) - half, cut(z - e - 0.054 + 0.020 * v * v, e - 0.012 - z, 0.012), 0.010), ax - r, 0.03); };
  await lump(kit, blade(noseAt, 0.022, 0.046, 0.955), [0, 1.0, -0.06, 0.10, 2.10, 2.54], FINISH.chrome, { h: 0.005 });
  const rearBlade = blade(tailAt, 0.045, 0.044, 0.955);
  await lump(kit, (x, y, z) => rearBlade(x, y, -z), [0, 1.0, -0.03, 0.12, -2.54, -2.10], FINISH.chrome, { h: 0.005 });
  for (const s of [0.30]) { kit.pebble([0.022, 0.066, 0.020], 0.4, FINISH.chrome, { at: [s, 0.022, noseAt(s, 0.022) + 0.055], both: true }, 12); kit.pebble([0.022, 0.066, 0.020], 0.4, FINISH.chrome, { at: [s + 0.05, 0.045, -tailAt(s + 0.05, 0.045) - 0.055], both: true }, 12); }

  // Grille: bars across, a bright edge all round, the lamps at its ends.
  const loop = (o, z, r, look) => kit.tube(o.path.map(([x, y]) => [x, y, z(Math.abs(x), y)]), r, look, { sides: 6, closed: true, steps: o.path.length * 3 });
  loop(FRONT.grille, (x, y) => noseAt(x, y) + 0.002, 0.0055, FINISH.chrome);
  // The bars stop at the lamps, which stand in front of them.
  for (let i = 0; i < 8; i++) {
    const y = 0.292 - i * 0.0262, gap = (x, r) => { const d = r * r - (y - 0.202) ** 2; return d > 0 ? [x - Math.sqrt(d), x + Math.sqrt(d)] : null; };
    let from = 0; const bars = [];
    for (const g of [gap(0.435, 0.060), gap(0.655, 0.090)]) if (g) { bars.push([from, g[0]]); from = g[1]; }
    bars.push([from, 0.765]);
    for (const [a, b] of bars) if (b - a > 0.01) for (const s of a ? [1, -1] : [1]) kit.tube((a ? [a, (a + b) / 2, b] : [-b, -b / 2, 0, b / 2, b]).map((x) => [x * s, y, noseAt(Math.abs(x), y) - 0.055]), 0.0042, fine(FINISH.steel, 8), { sides: 4 });
  }
  for (let i = -5; i <= 5; i++) kit.tube([[i * 0.066, 0.30, noseAt(Math.abs(i * 0.066), 0.30) - 0.060], [i * 0.066, 0.10, noseAt(Math.abs(i * 0.066), 0.10) - 0.060]], 0.0035, fine(FINISH.dark, 7), { sides: 4, straight: true });
  for (const x of [0.655]) {
    const z = noseAt(x, 0.2) - 0.045;
    car.round('head', [x, 0.202, z + 0.006], 0.090, { turn: [0.0, 0.09, 0], bulb: 0.36, dome: 0.30, bowl: FINISH.alloy, tint: 0.06 });
  }
  for (const x of [0.435]) car.round('head', [x, 0.202, noseAt(x, 0.2) - 0.040], 0.060, { turn: [0, 0.05, 0], bulb: 0.40, dome: 0.30, bowl: FINISH.alloy, tint: 0.06 });
  car.shines('head', [0.60, 0.20, 2.40], 0.085).shines('tail', [0.60, 0.24, -2.40], 0.09);

  // Three tall lamps a side in the black panel, and the filler cap between them.
  const rearAt = (x, y) => tailAt(Math.abs(x), y);
  loop(REAR.panel, (x, y) => -tailAt(x, y) - 0.001, 0.0045, FINISH.chrome);
  for (let i = 0; i < 3; i++) {
    const a = 0.420 + i * 0.122, b = a + 0.098;
    car.shiner('tail', [[a, 0.162], [a, 0.318], [b, 0.318], [b, 0.162]], rearAt, { lens: LENS.block, sink: 0.012, steps: 8 });
    for (const x of [a - 0.004, b + 0.004]) kit.tube([[x, 0.158, -rearAt(x, 0.158) + 0.006], [x, 0.322, -rearAt(x, 0.322) + 0.006]], 0.0045, FINISH.chrome, { sides: 5, straight: true, both: true });
    for (const y of [0.158, 0.322]) kit.tube([[a - 0.004, y, -rearAt(a, y) + 0.006], [b + 0.004, y, -rearAt(b, y) + 0.006]], 0.0045, FINISH.chrome, { sides: 5, straight: true, both: true });
  }
  kit.rod(0.064, 0.022, FINISH.chrome, { at: [0, 0.240, -tailAt(0, 0.24) + 0.018], turn: [Math.PI / 2, 0, 0] }, 28); kit.rod(0.040, 0.010, FINISH.dark, { at: [0, 0.240, -tailAt(0, 0.24) + 0.004], turn: [Math.PI / 2, 0, 0] }, 24);

  // Chin spoiler, scoop, pins, side pipes.
  kit.plate([...Array.from({ length: 17 }, (_, i) => { const x = mix(-0.92, 0.92, i / 16); return [x, noseAt(Math.abs(x), -0.26) + 0.035]; }), [0.90, 2.02], [-0.90, 2.02]], 0.012, (u, v, w) => [u, -0.262 + w - (v - 2.2) * 0.16, v], FINISH.satin);
  const height = heightOf(base, 0);
  kit.pebble([0.215, 0.014, 0.010], 0.35, FINISH.hole, { at: [0, bonnet(1.92) + 0.020, 1.944] }, 14);
  for (const [x, z] of [[0.52, 2.12]]) { kit.rod(0.011, 0.022, FINISH.chrome, { at: [x, height(x, z) + 0.008, z], both: true }, 10); kit.rod(0.022, 0.003, FINISH.steel, { at: [x, height(x, z) + 0.001, z], both: true }, 14); }
  kit.tube([[0.88, -0.215, 1.02], [0.965, -0.262, 0.86], [0.985, -0.268, 0.3], [0.985, -0.268, -0.58]], 0.042, FINISH.steel, { sides: 14, both: true, steps: 28 });
  exhaust(kit, 0.046, 0.07, { at: [0.985, -0.268, -0.63], both: true });
  for (const z of [0.55, -0.30]) kit.box([0.10, 0.012, 0.035], FINISH.dark, { at: [0.93, -0.232, z], both: true });
  gills(kit, SIDE.quarter, sideOf(base), [-0.575, -0.645, -0.715, -0.785, -0.855]);
  kit.plate([[-0.60, -2.0], [0.60, -2.0], [0.55, -2.36], [-0.55, -2.36]], 0.01, (u, v, w) => [u, -0.215 + 0.09 * ease(-2.0, -2.4, v) + w, v], FINISH.satin);
  // Bright strips along the gutter, and door handles.
  const wall = sideOf(base, 0.3), gutter = Array.from({ length: 12 }, (_, i) => { const z = mix(0.32, -0.86, i / 11), y = roof(z) - 0.066; return [wall(y, z) + 0.002, y, z]; });
  kit.tube(gutter, 0.0055, FINISH.chrome, { sides: 5, both: true });
  kit.pebble([0.010, 0.011, 0.055], 0.35, FINISH.chrome, { at: [side(0.36, -0.40) + 0.012, 0.362, -0.40], both: true }, 12);
  car.mirrors([0.955, 0.610, 0.38], [0.80, 0.510, 0.42], { solid: base, size: [0.066, 0.050, 0.075], square: 0.7 });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0.46, -0.10], y: 0.488, reach: 0.46, inner: 0.10, from: 173, to: 88 });
  car.inside();
  cockpit(kit, { x: 0.34, floor: -0.10, seat: -0.42, dash: 0.36, sill: 0.42, roof: 0.83, width: 0.62, back: -1.10, hoop: -0.90, helmet: FINISH.yellow });
  return car;
}

export const paths = { door: SIDE.door, quarter: SIDE.quarter, screen: FRONT.screen, grille: FRONT.grille, panel: REAR.panel, rearScreen: ABOVE.rearScreen };
