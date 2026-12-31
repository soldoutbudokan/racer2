import { bell, clamp01, curve, cut, ease, heightOf, hump, join, mix, sideOf } from '../../src/carModels/clay.js';
import { fine, FINISH, mesh } from '../../src/carModels/kit.js';
import { ON_SHEET } from '../../src/carModels/livery.js';
import { cockpit, exhaust, LENS, ring, Shell, slats } from '../../src/carModels/shell.js';
import { fitWiper } from '../../src/carModels/wetSkin.js';
import { asSkin, bodywork, glaze, lump } from './body.js';
import { facing, hollow, shaft, sunk, wells, windowIn } from './common.js';
import { outline, panels, Solid } from './kernel.js';

// A rear-engined coupe of the seventies, dressed for long-distance racing:
// upright round lamps at the ends of two straight wings, a bonnet that dips
// between them, one unbroken line from screen to tail, swollen rear arches and
// a flat spoiler like a tea tray.
export const AXLE = 1.18, ARCH = 0.392;

const bonnet = curve([[2.10, 0.050], [2.02, 0.130], [1.9, 0.198], [1.7, 0.268], [1.4, 0.346], [1.1, 0.408], [0.85, 0.455], [0.5, 0.490], [0, 0.515], [-0.6, 0.530], [-1.0, 0.525], [-1.4, 0.470], [-1.75, 0.375], [-2.0, 0.285], [-2.2, 0.19]]);
const crest = curve([[2.10, 0.030], [2.03, 0.160], [1.95, 0.285], [1.86, 0.362], [1.70, 0.402], [1.45, 0.446], [1.18, 0.470], [0.85, 0.480], [0.5, 0.482], [0, 0.502], [-0.5, 0.518], [-0.9, 0.522], [-1.25, 0.500], [-1.6, 0.430], [-1.9, 0.325], [-2.2, 0.17]]);
const roof = curve([[1.02, 0.405], [0.88, 0.505], [0.72, 0.622], [0.54, 0.735], [0.36, 0.822], [0.18, 0.878], [-0.04, 0.906], [-0.30, 0.906], [-0.60, 0.876], [-0.92, 0.806], [-1.22, 0.712], [-1.52, 0.594], [-1.80, 0.462], [-2.05, 0.325], [-2.25, 0.20]]);
const plan = curve([[2.1, 0.730], [1.8, 0.795], [1.18, 0.830], [0.6, 0.838], [0, 0.840], [-0.6, 0.838], [-1.18, 0.835], [-1.7, 0.800], [-2.1, 0.710]]);
const lid = panels((z) => {
  const b = bonnet(z), c = crest(z), f = ease(0.6, 1.1, z);
  return [[0, b, 0.03], [mix(0.42, 0.40, f), b - 0.002, 0.05], [mix(0.56, 0.515, f), mix(b, c, mix(0.6, 0.32, f)), 0.05], [0.665, c, 0.09], [0.84, c - 0.026, 0.08], [1.12, c - 0.088, 0.02]];
}, () => [0.006, 0, 0, 0.012, 0.004]);
// Wings: round-shouldered, the rear ones carried on into the bumper.
const swell = (y, z) => {
  const f = Math.hypot(z - AXLE, y * 0.95), r = Math.hypot((z + AXLE) * (z < -AXLE ? 0.72 : 1), y * 0.92);
  return 0.140 * (1 - ease(0.43, 0.72, f)) + 0.192 * (1 - ease(0.44, 0.80, r)) + 0.010 * (bell(f - 0.402, 0.020) + bell(Math.hypot(z + AXLE, y) - 0.402, 0.020));
};
const flank = panels((z) => {
  const p = plan(z);
  return [[-0.32, p - 0.050, 0.02], [-0.17, p - 0.022, 0.02], [-0.10, p - 0.018, 0.04], [0.16, p + 0.004, 0.06], [0.40, p - 0.022, 0.06], [0.60, p - 0.088, 0.06], [0.95, p - 0.25, 0.05]];
}, () => [0, 0, 0.004, 0.006, 0.004]);
const side = (y, z) => flank(y, z) + swell(y, z) * mix(1, 0.93, clamp01(-y / 0.25));
const face = panels(() => [[-0.32, 2.040, 0.015], [-0.20, 2.120, 0.02], [0.02, 2.128, 0.015], [0.06, 2.098, 0.015], [0.24, 2.055, 0.05], [0.42, 1.94, 0.05]], () => [0.003]);
export const noseAt = (ax, y) => face(y, 0) - 0.120 * (ax / 0.8) ** 2 - 0.12 * clamp01(ax / 0.95) ** 7;
const back = panels(() => [[-0.32, 2.080, 0.02], [-0.16, 2.170, 0.02], [0.06, 2.185, 0.015], [0.10, 2.150, 0.015], [0.24, 2.125, 0.03], [0.36, 2.06, 0.04], [0.55, 1.90, 0.05]], () => [0.003]);
export const tailAt = (ax, y) => back(y, 0) - 0.090 * (ax / 0.8) ** 2 - 0.13 * clamp01(ax / 1.0) ** 7;
const floor = (ax, z) => -0.250 + 0.17 * ease(-1.52, -1.74, z) * ease(0.66, 0.78, ax) + 0.08 * ease(-1.5, -2.1, z) + 0.03 * ease(1.8, 2.1, z);

const belt = curve([[1.0, 0.640], [0.6, 0.694], [0.1, 0.716], [-0.4, 0.712], [-0.9, 0.668], [-1.3, 0.590], [-1.7, 0.48], [-2.1, 0.36]]);
const glassSide = panels((z) => { const b = belt(z); return [[0.42, b + 0.018, 0.02], [0.52, b - 0.002, 0.03], [0.80, b - 0.152, 0.06], [0.98, b - 0.29, 0.04]]; }, () => [0, 0.018, 0]);
export function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.26 * ease(0.0, 0.6, z) - 0.16 * ease(-0.6, -1.4, z);
  return Math.max(cut((y - roof(z + wrap * ax * ax) + 0.060 * ax * ax) * 0.86, (ax - glassSide(y, z)) * 0.94, 0.085), 0.20 - y, -2.10 - z);
}
// The spoiler: a tray that leaves the engine lid and ends in a turned-up lip.
const tray = (z) => 0.545 + 0.040 * ease(-1.45, -2.2, z) + 0.045 * ease(-2.12, -2.27, z);
const tea = (x, y, z) => {
  const ax = Math.abs(x), t = tray(z) + 0.012 * (ax / 0.7) ** 4, half = 0.560 + 0.200 * ease(-1.35, -2.0, z), end = 2.285 - 0.10 * (ax / 0.75) ** 4;
  return cut(cut(cut(y - t, t - 0.034 - 0.05 * ease(-1.75, -1.45, z) - y, 0.012), ax - half, 0.03), cut(-end - z, z + 1.36, 0.02), 0.02);
};
const lower = (x, y, z) => {
  const ax = Math.abs(x);
  let f = cut(y - lid(ax, z), ax - side(y, z), 0.085);
  f = cut(f, z - noseAt(ax, y), 0.040);
  f = cut(f, -tailAt(ax, y) - z, 0.040);
  return cut(f, floor(ax, z) - y, 0.03);
};
const body = (x, y, z) => join(lower(x, y, z), cabin(x, y, z), mix(0.030, 0.090, ease(-0.7, -1.3, z)));
// The lamps look a little up and out; the wing is drawn round each like a sleeve.
const AT = [0.668, 0.236, 1.935], AIM = [0.093, 0.387, 0.917];
const barrel = (x, y, z, r) => { const p = [Math.abs(x) - AT[0], y - AT[1], z - AT[2]], t = p[0] * AIM[0] + p[1] * AIM[1] + p[2] * AIM[2]; return [Math.hypot(p[0] - t * AIM[0], p[1] - t * AIM[1], p[2] - t * AIM[2]) - r, t]; };
const sleeve = (x, y, z) => { const [r, t] = barrel(x, y, z, 0.124); return cut(r, Math.max(t, -0.30 - t), 0.012); };
export const base = (x, y, z) => (z < -1.2 ? join(body(x, y, z), tea(x, y, z), 0.035) : z > 1.5 ? join(body(x, y, z), sleeve(x, y, z), 0.045) : body(x, y, z));

// ---------- Openings ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.570, 0.545, 0.02], ...under(0.420, -0.36, 7, 0.088), [-0.36, 0.555, 0.015]]),
  quarter: outline([[-0.425, 0.558, 0.015], ...under(-0.425, -0.90, 4, 0.088), [-1.10, 0.625, 0.04], [-1.02, 0.572, 0.03]]),
  intake: outline([[-0.640, 0.280, 0.02], [-0.735, 0.300, 0.02], [-0.720, 0.060, 0.02], [-0.645, 0.040, 0.02]]),
};
const ring12 = (x, y, r) => outline(Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return [x + Math.cos(a) * r * 1.035, y + Math.sin(a) * r * 1.035, r * 0.5]; }));
const FRONT = {
  screen: outline([[-0.640, 0.515, 0.06], [0.640, 0.515, 0.06], [0.520, 0.835, 0.07], [-0.520, 0.835, 0.07]]),
  lamp: ring12(0.668, 0.232, 0.112),
  mouth: outline([[-0.34, 0.000, 0.03], [0.34, 0.000, 0.03], [0.36, -0.155, 0.03], [-0.36, -0.155, 0.03]]),
  duct: outline([[0.43, -0.005, 0.03], [0.62, -0.010, 0.03], [0.62, -0.140, 0.03], [0.43, -0.150, 0.03]]),
  marker: outline([[0.640, -0.018, 0.012], [0.724, -0.018, 0.012], [0.720, -0.080, 0.012], [0.640, -0.080, 0.012]]),
};
const REAR = {
  band: outline([[-0.840, 0.225, 0.025], [0.840, 0.225, 0.025], [0.850, 0.125, 0.025], [-0.850, 0.125, 0.025]]),
  vent: outline([[0.52, -0.010, 0.02], [0.80, 0.000, 0.02], [0.80, -0.085, 0.02], [0.54, -0.095, 0.02]]),
};
const ABOVE = {
  rearScreen: outline([[-0.500, -0.700, 0.06], [0.500, -0.700, 0.06], [0.455, -1.270, 0.08], [-0.455, -1.270, 0.08]]),
  engine: outline([[-0.300, -1.560, 0.02], [0.300, -1.560, 0.02], [0.330, -1.900, 0.02], [-0.330, -1.900, 0.02]]),
  bonnet: outline([[-0.220, 1.760, 0.03], [0.220, 1.760, 0.03], [0.260, 1.560, 0.03], [-0.260, 1.560, 0.03]]),
};

const MARKER = facing(FRONT.marker, base, [0.36, -0.05, 0.93]);
const solid = new Solid(base);
hollow(solid, { floor: 0.04, front: 0.78, back: -1.26 });
windowIn(solid, FRONT.screen, 'front', [-1, 1, 0.35, 1, 0, 1.1]);
for (const n of ['door', 'quarter']) windowIn(solid, SIDE[n], 'side', [0.35, 1, 0.45, 1, -1.25, 0.65]);
windowIn(solid, ABOVE.rearScreen, 'above', [-0.8, 0.8, 0.5, 1, -1.4, -0.6]);
const front = [-1.2, 1.2, -0.4, 0.5, 1.5, 2.3], rear = [-1.2, 1.2, -0.2, 0.4, -2.4, -1.7];
solid.open('bowl', (x, y, z) => { const [r, t] = barrel(x, y, z, 0.110); return Math.max(r, -0.09 - t); }, { box: front, k: 0.006, lip: 0 });
solid.open('mouth', shaft(FRONT.mouth, 'front', 1.88), { box: front, k: 0.016, lip: 0.010 });
solid.open('duct', shaft(FRONT.duct, 'front', 1.88), { box: front, k: 0.014, lip: 0.008 });
solid.open('marker', MARKER.sunk(0.014), { box: front, k: 0.005, lip: 0.002 });
solid.open('band', (x, y, z) => Math.max(REAR.band.distance(x, y), z + tailAt(Math.abs(x), y) - 0.026), { box: rear, k: 0.005, lip: -0.003 });
solid.open('vent', (x, y, z) => Math.max(REAR.vent.distance(x, y), z + tailAt(Math.abs(x), y) - 0.09), { box: rear, k: 0.010, lip: 0.005 });
solid.open('intake', shaft(SIDE.intake, 'side', 0.74), { box: [0.7, 1.2, 0, 0.35, -0.8, -0.6], k: 0.014, lip: 0.007 });
solid.open('grille', sunk(ABOVE.engine, 'above', 0.022), { box: [-0.5, 0.5, 0.5, 0.65, -2, -1.5], k: 0.005, lip: 0.002 });
solid.open('bonnet', sunk(ABOVE.bonnet, 'above', 0.060), { box: [-0.4, 0.4, 0.1, 0.45, 1.5, 1.8], k: 0.010, lip: 0.005 });
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.62 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit } = car, height = heightOf(base, 0), rearAt = (x, y) => tailAt(Math.abs(x), y), front2 = (x, y) => noseAt(Math.abs(x), y);
  await bodywork(car, solid, [0, 1.10, -0.31, 0.95, -2.34, 2.18], { cabin: FINISH.cloth, frame: FINISH.black, bowl: FINISH.black, mouth: FINISH.satin, duct: FINISH.satin, marker: { color: [0.62, 0.20, 0.02], surface: [0.35, 0] }, band: FINISH.black, vent: FINISH.satin, intake: FINISH.satin, grille: FINISH.black, bonnet: FINISH.satin, well: FINISH.hole });
  const screen = await glaze(car, base, (x, y, z) => (z > 0 ? FRONT.screen.distance(x, y) : 1), [0, 0.8, 0.45, 0.95, 0, 1.1], 0.28);
  for (const n of ['door', 'quarter']) await glaze(car, base, (x, y, z) => (x > 0.35 ? SIDE[n].distance(z, y) : 1), [0, 0.95, 0.45, 0.95, -1.25, 0.65], 0.38);
  await glaze(car, base, (x, y, z) => (y > 0.5 ? ABOVE.rearScreen.distance(x, z) : 1), [0, 0.7, 0.5, 0.95, -1.4, -0.6], 0.34);
  await glaze(car, base, (x, y, z) => (z < -1.7 ? REAR.band.distance(x, y) : 1), [0, 1.0, 0.05, 0.30, -2.25, -1.7], 0.15);

  // Lamps: big round glasses in body-coloured rims.
  car.round('head', [AT[0], AT[1], AT[2] + 0.002], 0.108, { turn: [-0.3975, 0.101, 0], bulb: 0.32, dome: 0.30, bowl: FINISH.alloy, bezel: FINISH.chrome, tint: 0.06 });
  for (const x of [0.525]) car.round('head', [x, -0.076, front2(x, -0.07) - 0.045], 0.052, { turn: [0, 0.08, 0], bulb: 0.42, dome: 0.25, bowl: FINISH.alloy });
  car.shines('head', [0.668, 0.234, 1.95], 0.10).shines('tail', [0.66, 0.175, -2.02], 0.08);
  // One red band right across, brighter blocks at its ends.
  car.shiner('tail', [[0.48, 0.140], [0.66, 0.140], [0.820, 0.142], [0.812, 0.210], [0.66, 0.211], [0.48, 0.211]], rearAt, { lens: LENS.block, sink: 0.010, steps: 14 });
  kit.plate([[-0.46, 0.140], [0.46, 0.140], [0.46, 0.211], [-0.46, 0.211]], 0.004, (u, v, w) => [u, v, 0.012 - rearAt(u, v) + w], { color: [0.16, 0.006, 0.008], surface: [0.25, 0] });

  // Oil cooler behind its mesh, blade under it, tow eye.
  kit.plate(FRONT.mouth.path, 0.002, (u, v, w) => [u, v, front2(u, v) - 0.055 + w], mesh(FINISH.alloy, 16));
  kit.plate(ABOVE.bonnet.path, 0.002, (u, v, w) => [u, height(u, v) - 0.022 + w, v], mesh(FINISH.dark, 16));
  for (const s of [1, -1]) kit.plate(REAR.vent.path.map(([u, v]) => [u * s, v]), 0.002, (u, v, w) => [u, v, 0.03 - rearAt(u, v) + w], mesh(FINISH.dark, 16));
  kit.plate([...Array.from({ length: 21 }, (_, i) => { const x = mix(-0.93, 0.93, i / 20); return [x, front2(Math.min(Math.abs(x), 0.88), -0.2) + 0.045 - 0.05 * Math.abs(x) ** 8]; }), [0.93, 1.60], [-0.93, 1.60]], 0.012, (u, v, w) => [u, -0.258 + w, v], FINISH.satin);
  kit.plate([[0.72, 0.80], [0.930, 0.76], [0.860, 0.4], [0.860, -0.35], [0.965, -0.76], [0.72, -0.80]], 0.014, (u, v, w) => [u, -0.262 + w, v], FINISH.satin, { both: true });
  kit.add(ring(0.030, 0.007), FINISH.red, { at: [-0.40, 0.105, 2.055], turn: [0, Math.PI / 2, 0] });

  // Slats in the engine lid, black rubber along the lip of the tray.
  for (let i = 0; i < 8; i++) { const z = -1.590 - i * 0.040, half = 0.285 + i * 0.004; kit.plate([[-half, -0.012], [half, -0.012], [half, 0.012], [-half, 0.012]], 0.004, (u, v, w) => [u, tray(z + v) - 0.010 - v * 0.5 + w, z + v], FINISH.slat); }
  kit.tube(Array.from({ length: 21 }, (_, i) => { const x = mix(-0.725, 0.725, i / 20), z = -(2.268 - 0.10 * (x / 0.75) ** 4); return [x, tray(z) + 0.012 * (x / 0.7) ** 4 - 0.004, z]; }), 0.014, FINISH.rubber, { sides: 8, steps: 40 });
  // Pipes, heat shield, side skirts, trims.
  for (const x of [0.335, 0.440]) exhaust(kit, 0.046, 0.16, { at: [x, -0.190, -2.205] });
  exhaust(kit, 0.046, 0.16, { at: [-0.335, -0.190, -2.205] }); exhaust(kit, 0.046, 0.16, { at: [-0.440, -0.190, -2.200] });
  kit.plate([[-0.62, -1.50], [0.62, -1.50], [0.58, -2.12], [-0.58, -2.12]], 0.01, (u, v, w) => [u, -0.250 + 0.10 * ease(-1.5, -2.1, v) + w, v], FINISH.satin);
  const wall = sideOf(base, 0.3);
  kit.tube(Array.from({ length: 18 }, (_, i) => { const z = mix(0.44, -1.02, i / 17), y = roof(z) - 0.066; return [wall(y, z) + 0.001, y, z]; }), 0.0055, FINISH.chrome, { sides: 6, both: true });
  kit.pebble([0.012, 0.014, 0.060], 0.35, FINISH.chrome, { at: [side(0.430, -0.22) + 0.010, 0.430, -0.22], both: true }, 14);
  for (const x of [0.30]) { kit.rod(0.012, 0.020, FINISH.steel, { at: [x, height(x, 1.90) + 0.006, 1.90], both: true }, 10); }
  // Filler in the middle of the bonnet.
  kit.rod(0.062, 0.022, FINISH.alloy, { at: [0, height(0, 1.30) + 0.004, 1.30], turn: [0.24, 0, 0] }, 26); kit.rod(0.036, 0.012, FINISH.dark, { at: [0, height(0, 1.30) + 0.014, 1.30], turn: [0.24, 0, 0] }, 20);
  car.mirrors([0.880, 0.610, 0.470], [0.765, 0.530, 0.50], { solid: base, size: [0.066, 0.056, 0.080], square: 0.75 });
  fitWiper(car, asSkin(screen, 'screen'), 'screen', { feet: [0.36, -0.20], y: 0.520, reach: 0.44, inner: 0.10, from: 172, to: 96 });
  car.inside();
  cockpit(kit, { x: 0.32, floor: -0.10, seat: -0.32, dash: 0.48, sill: 0.46, roof: 0.855, width: 0.58, back: -0.98, hoop: -0.60, helmet: FINISH.red, band: FINISH.white });
  return car;
}

export const paths = { door: SIDE.door, quarter: SIDE.quarter, ...FRONT, band: REAR.band, rearScreen: ABOVE.rearScreen, engine: ABOVE.engine };
