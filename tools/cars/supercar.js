import { bell, clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix } from '../../src/carModels/clay.js';
import { FINISH, mesh } from '../../src/carModels/kit.js';
import { patchUv } from '../../src/carModels/livery.js';
import { cockpit, diffuser, exhaust, ring, Shell, slats } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { tucked } from '../../src/carModels/clay.js';
import { asSkin, bodywork, glaze } from './body.js';
import { facing, hollow, mark, shaft, sunk, wells, windowIn } from './common.js';
import { outline, Solid } from './kernel.js';

// A mid-engined hypercar: the cabin a bubble pushed far forward, tall front
// wings, doors scooped out to feed the engine, a wide flat tail.
export const AXLE = 1.40, ARCH = 0.392;

const bonnet = curve([[2.32, -0.07], [2.2, 0.01], [1.95, 0.090], [1.7, 0.142], [1.4, 0.192], [1.15, 0.245], [0.9, 0.300], [0.5, 0.360], [0, 0.400], [-0.5, 0.425], [-1.0, 0.440], [-1.5, 0.446], [-1.9, 0.445], [-2.3, 0.468]]);
const roof = curve([[1.34, 0.205], [1.12, 0.325], [0.86, 0.460], [0.60, 0.578], [0.35, 0.666], [0.12, 0.718], [-0.10, 0.741], [-0.35, 0.738], [-0.7, 0.704], [-1.1, 0.638], [-1.5, 0.556], [-1.9, 0.470], [-2.2, 0.41]]);
const belt = curve([[1.25, 0.50], [0.8, 0.630], [0.4, 0.690], [0, 0.706], [-0.4, 0.678], [-0.9, 0.585], [-1.4, 0.455], [-1.9, 0.33], [-2.2, 0.27]]);
const flank = curve([[2.25, 0.90], [1.9, 0.950], [1.4, 0.978], [0.9, 0.925], [0.4, 0.900], [0, 0.905], [-0.5, 0.948], [-1.0, 0.996], [-1.4, 1.010], [-1.9, 0.998], [-2.3, 0.940]]);
const belly = tucked(curve([[2.35, -0.225], [1.8, -0.25], [0, -0.255], [-1.6, -0.235], [-1.95, -0.14], [-2.3, -0.02]]), 0.15, [0.70, 0.80], [-1.45, -1.72]);
const noseAt = (ax, y) => 2.315 - 0.155 * (ax / 0.92) ** 2 - 0.23 * (ax / 0.98) ** 7 - (y > -0.06 ? 1.55 * (y + 0.06) ** 2 : 0.45 * (y + 0.06) ** 2);

const lid = (ax, z) => bonnet(z) + hump(z - 1.40, 0.95) * 0.305 * ease(0.36, 0.80, ax) + hump(z + 1.35, 1.05) * 0.082 * ease(0.42, 0.84, ax) - 0.02 * (ax / 0.9) ** 2;
function lower(x, y, z) {
  const ax = Math.abs(x), front = hump(z - 1.40, 0.95);
  const top = y - lid(ax, z);
  const rise = y - 0.18;
  let w = flank(z) - (rise > 0 ? 0.46 : 0.26) * rise * rise;
  // The door is scooped out, deeper towards the back, under a sharp shoulder.
  const deep = ease(1.0, -0.35, z) * ease(-0.95, -0.55, z);
  w -= (0.035 + 0.085 * deep) * bell(y - 0.075, 0.115) * hump(z - 0.02, 0.98);
  for (const [hub, out] of [[AXLE, 0.104], [-AXLE, 0.074]]) { const d = Math.hypot(z - hub, y); w += out * (1 - ease(0.44, 0.62, d)) * (1 - 0.55 * clamp01(-y / 0.25)); }
  const tail = -(2.30 - 0.055 * (ax / 0.95) ** 2 - 0.12 * (ax / 0.99) ** 8 - 0.30 * clamp01(0.40 - y) ** 1.3 + 0.03 * ease(0.38, 0.46, y)) - z;
  return { shell: cut(top, ax - w, mix(0.085, 0.080, front)), nose: z - noseAt(ax, y), tail };
}
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.46 * ease(0.0, 0.7, z) - 0.10 * ease(-0.8, -1.5, z), h = y - 0.40;
  const top = (y - (roof(z + wrap * ax * ax) - 0.06 * ax * ax)) * 0.88, side = ax - (belt(z) - 0.40 * h - 0.55 * h * h * Math.sign(h));
  return Math.max(cut(top, side * 0.92, 0.085), mix(0.30, 0.15, ease(0.55, 1.05, z)) - y);
}
export const base = (x, y, z) => { const { shell, nose, tail } = lower(x, y, z); return cut(cut(cut(join(shell, cabin(x, y, z), mix(0.035, 0.12, ease(-0.6, -1.5, z))), nose, 0.085), tail, 0.03), belly(x, z) - y, 0.03); };

const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.82, 0.430, 0.02], ...under(0.70, -0.22, 8, 0.085), [-0.50, 0.575, 0.06], [-0.56, 0.505, 0.04], [-0.30, 0.455, 0.05]]),
  intake: outline([[-0.45, 0.225, 0.03], [-0.76, 0.300, 0.04], [-0.80, 0.02, 0.05], [-0.62, -0.075, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.56, 0.335, 0.08], [0.56, 0.335, 0.08], [0.475, 0.672, 0.07], [-0.475, 0.672, 0.07]]),
  mouth: outline([[-0.46, -0.075, 0.03], [0.46, -0.075, 0.03], [0.52, -0.195, 0.03], [-0.52, -0.195, 0.03]]),
  duct: outline([[0.60, -0.015, 0.03], [0.865, 0.055, 0.04], [0.88, -0.165, 0.05], [0.64, -0.19, 0.03]]),
  lamp: outline([[0.505, 0.100, 0.02], [0.63, 0.182, 0.05], [0.86, 0.292, 0.05], [0.945, 0.262, 0.03], [0.90, 0.195, 0.05], [0.70, 0.112, 0.05]]),
  led: [[0.545, 0.110], [0.70, 0.124], [0.888, 0.204], [0.925, 0.256], [0.905, 0.258], [0.872, 0.217], [0.70, 0.142], [0.56, 0.126]],
};
const REAR = {
  led: outline([[-0.885, 0.372, 0.006], [0.885, 0.372, 0.006], [0.885, 0.350, 0.006], [-0.885, 0.350, 0.006]]),
  mesh: outline([[-0.80, 0.318, 0.03], [0.80, 0.318, 0.03], [0.70, 0.085, 0.05], [-0.70, 0.085, 0.05]]),
};
const ABOVE = {
  cowl: outline([[-0.640, 0.92, 0.03], [-0.600, 1.050, 0.06], [-0.480, 1.165, 0.10], [-0.24, 1.240, 0.2], [0.24, 1.240, 0.2], [0.480, 1.165, 0.10], [0.600, 1.050, 0.06], [0.640, 0.92, 0.03], [0.52, 0.80, 0.03], [-0.52, 0.80, 0.03]]),
  deck: outline([[-0.285, -0.80, 0.06], [0.285, -0.80, 0.06], [0.215, -1.62, 0.06], [-0.215, -1.62, 0.06]]),
  vent: outline([[0.13, 1.62, 0.04], [0.42, 1.56, 0.05], [0.36, 1.34, 0.05], [0.15, 1.36, 0.04]]),
};

const LAMP = facing(FRONT.lamp, base, [0.55, 0.55, 0.75]);
const solid = new Solid(base);
hollow(solid, { floor: -0.02, front: 1.0, back: -0.72 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.2, 1, 0, 1.5]);
windowIn(solid, SIDE.door, 'side', [0.3, 1.1, 0.35, 1, -0.7, 1]);
const front = [-1.2, 1.2, -0.4, 0.45, 1.3, 2.6], rear = [-1.2, 1.2, -0.4, 0.7, -2.6, -1.9];
solid.open('mouth', shaft(FRONT.mouth, 'front', 2.02), { box: front, k: 0.016, lip: 0.010 });
solid.open('duct', shaft(FRONT.duct, 'front', 1.95), { box: front, k: 0.018, lip: 0.010 });
solid.open('bowl', LAMP.sunk(0.085), { box: front, k: 0.005, lip: -0.004 });
solid.open('intake', shaft(SIDE.intake, 'side', 0.76), { box: [0.6, 1.2, -0.2, 0.45, -1, -0.3], k: 0.016, lip: 0.008 });
solid.open('vent', sunk(ABOVE.vent, 'above', 0.09), { box: [0, 0.7, 0, 0.6, 1.1, 1.8], k: 0.012 });
solid.open('deck', sunk(ABOVE.deck, 'above', 0.07), { box: [-0.5, 0.5, 0.3, 0.9, -1.8, -0.6], k: 0.010, lip: -0.004 });
solid.open('tailLed', sunk(REAR.led, 'front', 0.03), { box: rear, k: 0.003, lip: -0.003 });
solid.open('mesh', sunk(REAR.mesh, 'front', 0.08), { box: rear, k: 0.012, lip: -0.004 });
mark(solid, 'cowl', ABOVE.cowl, 'above', [-0.8, 0.8, 0.15, 0.50, 0.7, 1.35]);
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.66 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit, paint } = car, dark = () => ({ uv: patchUv('second') });
  await bodywork(car, solid, [0, 1.16, -0.33, 0.80, -2.45, 2.45], { cabin: FINISH.cloth, frame: FINISH.black, cowl: FINISH.satin, mouth: FINISH.satin, duct: FINISH.satin, bowl: FINISH.black, intake: FINISH.satin, vent: FINISH.satin, deck: FINISH.black, tailLed: FINISH.black, mesh: FINISH.black, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > 0 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.2, 0.85, 0, 1.5], 0.48);
  await glaze(car, base, (x, y, z) => (x > 0.35 ? SIDE.door.distance(z, y) : 1), [0, 1, 0.35, 0.85, -0.7, 1], 0.58);
  await glaze(car, base, (x, y, z) => (z > 1.2 ? LAMP.distance(x, y, z) : 1), [0, 1.1, 0, 0.45, 1.3, 2.5], 0.12);
  await glaze(car, base, (x, y, z) => (z < -1.9 ? REAR.led.distance(x, y) : 1), [0, 1.1, 0.25, 0.5, -2.5, -1.9], 0.15);
  const bar = [-0.87, -0.60, -0.30, 0, 0.30, 0.60, 0.87], back = frontOf((x, y, z) => base(x, y, -z));
  car.shiner('head', FRONT.led, frontOf(base), { sink: 0.028, steps: 20 });
  car.shiner('tail', [...bar.map((x) => [x, 0.353]), ...[...bar].reverse().map((x) => [x, 0.369])], back, { sink: 0.007, both: false, steps: 56, rows: 2 });
  const reach = frontOf(base);
  for (let i = 0; i < 3; i++) {
    const x = 0.660 + i * 0.082, y = 0.160 + i * 0.034, z = reach(x, y) - 0.045, turn = [-0.30, 0.30, 0.28];
    kit.box([0.056, 0.034, 0.03], FINISH.dark, { at: [x, y, z - 0.012], turn, both: true }); car.panel('head', [0.040, 0.024, 0.004], { at: [x + 0.001, y + 0.001, z + 0.005], turn, both: true });
  }
  car.shines('head', [0.75, 0.20, 2.05], 0.06).shines('tail', [0.60, 0.36, -2.26], 0.07);

  // Slats: engine cover, bonnet vents, tail mesh, and a blade in each intake.
  const height = heightOf(base, 0);
  for (let i = 0; i < 7; i++) { const z = -0.87 - i * 0.108, half = 0.262 - i * 0.0085; paint.box([half * 2, 0.012, 0.072], dark, { at: [0, height(0, z) - 0.024, z], turn: [-0.34, 0, 0] }); }
  // A radiator at the bottom of each intake.
  kit.plate(SIDE.intake.path, 0.002, (u, v, w) => [0.785 + w, v, u], mesh(FINISH.dark, 18), { both: true });
  slats(kit, ABOVE.vent, height, [1.55, 1.485, 1.42]);
  kit.plate(REAR.mesh.path, 0.002, (u, v, w) => [u, v, 0.024 - back(Math.abs(u), v) + w], mesh(FINISH.dark, 21));
  kit.plate([[-0.56, 0.23], [-0.60, 0.235], [-0.70, -0.045], [-0.665, -0.055]], 0.10, (u, v, w) => [0.845 + w, v, u], FINISH.carbon, { both: true });

  // Splitter, dive planes, skirts, diffuser.
  const lead = Array.from({ length: 15 }, (_, i) => { const x = mix(-1.0, 1.0, i / 14); return [x, noseAt(Math.min(Math.abs(x), 0.97), -0.12) + 0.060 - 0.05 * Math.abs(x) ** 6]; });
  kit.plate([...lead, [0.95, 1.82], [-0.95, 1.82]], 0.012, (u, v, w) => [u, -0.258 + w, v], FINISH.satin);
  kit.plate([[0, 0], [0.085, -0.05], [0.09, -0.24], [0, -0.25]], 0.007, (u, v, w) => [0.905 + u + (v < -0.1 ? 0.05 : 0), -0.075 + w - v * 0.30, 1.98 + v], FINISH.carbon, { both: true });
  kit.plate([[0.80, 0.95], [1.02, 0.92], [0.975, 0.10], [1.04, -0.92], [0.80, -0.95]], 0.014, (u, v, w) => [u, -0.258 + w, v], FINISH.satin, { both: true });
  const ramp = (z) => -0.258 + 0.245 * ease(-1.45, -2.38, z);
  diffuser(kit, { half: 0.72, from: -1.55, to: -2.25, ramp, low: -0.268 });
  exhaust(kit, 0.056, 0.14, { at: [0.085, 0.205, -2.305], both: true }, { deep: 0.045 }); kit.add(ring(0.056, 0.007), FINISH.dark, { at: [0.085, 0.205, -2.305], both: true });

  // Wing: low and wide, on two short legs, with turned-down tips.
  const span = [[-0.86, -0.075, 0.05], [-0.72, 0, 0], [-0.36, 0.006, 0], [0, 0.008, 0], [0.36, 0.006, 0], [0.72, 0, 0], [0.86, -0.075, 0.05]].map(([x, dy, dz]) => ({ at: [x, 0.650 + dy, -1.985 - dz], chord: 0.275 - dz, pitch: 7, thick: 0.12, camber: 0.05 }));
  paint.foil(span, dark, { caps: true });
  for (const x of [0.40]) kit.plate([[-1.93, 0.43], [-2.02, 0.655], [-2.17, 0.672], [-2.13, 0.43]], 0.014, (u, v, w) => [x + w, v, u], FINISH.carbon, { both: true });

  car.mirrors([0.955, 0.500, 0.74], [0.665, 0.420, 0.80], { solid: base, size: [0.090, 0.040, 0.050], square: 0.5, patch: 'second' });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0], y: 0.315, reach: 0.60, inner: 0.12, from: 33, to: 147 });
  paint.pebble([0.120, 0.050, 0.24], 0.55, dark, { at: [0, 0.742, -0.46] }, 18); kit.pebble([0.098, 0.032, 0.010], 0.5, FINISH.hole, { at: [0, 0.752, -0.242] }, 12);
  car.inside();
  cockpit(kit, { x: 0.31, floor: -0.20, seat: -0.10, dash: 0.62, sill: 0.33, roof: 0.70, width: 0.58, back: -0.68, hoop: -0.52, helmet: FINISH.gold });
  return car;
}

export const paths = { ...SIDE, screen: FRONT.screen, mouth: FRONT.mouth, duct: FRONT.duct, lamp: FRONT.lamp, ledR: REAR.led, meshR: REAR.mesh, ...ABOVE };
