import { clamp01, curve, cut, ease, frontOf, heightOf, hump, mix, tucked } from '../../src/carModels/clay.js';
import { fine, FINISH } from '../../src/carModels/kit.js';
import { driver, exhaust, pipe, Shell } from '../../src/carModels/shell.js';
import { bodywork, glaze } from './body.js';
import { facing, shaft, wells } from './common.js';
import { outline, Solid } from './kernel.js';

// An open sports racer of the fifties: a mouth, two proud wings, a low
// wrap-round screen, and a fairing behind each seat running down to the tail.
export const AXLE = 1.20, ARCH = 0.392;

const bonnet = curve([[1.95, -0.02], [1.84, 0.075], [1.6, 0.160], [1.2, 0.232], [0.85, 0.280], [0.5, 0.312], [0.1, 0.326], [-0.4, 0.332], [-0.9, 0.325], [-1.3, 0.295], [-1.6, 0.245], [-1.9, 0.165]]);
const flank = curve([[1.9, 0.84], [1.6, 0.885], [1.2, 0.905], [0.7, 0.860], [0.2, 0.830], [-0.3, 0.835], [-0.8, 0.880], [-1.2, 0.918], [-1.6, 0.890], [-1.95, 0.80]]);
const belly = tucked(curve([[1.95, -0.17], [1.5, -0.215], [0, -0.225], [-1.4, -0.205], [-1.95, -0.07]]), 0.13, [0.58, 0.72], [-1.25, -1.50]);
const noseAt = (ax, y) => 1.965 - 0.130 * (ax / 0.85) ** 2 - 0.120 * (ax / 0.92) ** 8 - (y > -0.05 ? 1.55 * (y + 0.05) ** 2 : 0.55 * (y + 0.05) ** 2);

function lid(ax, z) {
  const top = bonnet(z) + 0.225 * hump(z - 1.16, 0.88) * ease(0.32, 0.76, ax) + 0.172 * hump(z + 1.20, 0.92) * ease(0.40, 0.78, ax) - 0.03 * (ax / 0.8) ** 2;
  // The fairings: as tall as the seats, cut off square in front.
  return top + 0.200 * hump(ax - 0.295, 0.235) * ease(-0.33, -0.47, z) * ease(-1.85, -0.50, z);
}
export function base(x, y, z) {
  const ax = Math.abs(x), rise = y - 0.07;
  let w = flank(z) - (rise > 0 ? 0.62 : 0.42) * rise * rise;
  w -= 0.030 * hump(z - 0.62, 0.30) * hump(y - 0.06, 0.26);
  for (const [hub, out] of [[AXLE, 0.092], [-AXLE, 0.082]]) { const d = Math.hypot(z - hub, y); w += out * (1 - ease(0.41, 0.60, d)) * (1 - 0.6 * clamp01(-y / 0.25)); }
  const tail = -(1.945 - 0.10 * (ax / 0.85) ** 2 - 0.16 * (ax / 0.92) ** 6 - (y > 0.06 ? 0.9 : 1.6) * (y - 0.06) ** 2) - z;
  const front = hump(z - 1.2, 0.9);
  return cut(cut(cut(cut(y - lid(ax, z), ax - w, mix(0.12, 0.17, front)), z - noseAt(ax, y), 0.11), tail, 0.07), belly(x, z) - y, 0.04);
}

const round = (x, y, r) => outline(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08, r * 0.8]; }));
const COCKPIT = outline([[-0.49, 0.38, 0.14], [0.49, 0.38, 0.14], [0.595, 0.02, 0.18], [0.555, -0.40, 0.07], [-0.555, -0.40, 0.07], [-0.595, 0.02, 0.18]]);
const FRONT = {
  mouth: outline([[-0.29, 0.005, 0.075], [0.29, 0.005, 0.075], [0.335, -0.145, 0.07], [-0.335, -0.145, 0.07]]),
  lamp: round(0.655, 0.190, 0.098),
  spot: round(0.485, -0.055, 0.052),
};
const VENT = outline([[0.775, 0.215, 0.03], [0.665, 0.205, 0.02], [0.70, -0.02, 0.02], [0.79, -0.02, 0.03]]);

const LAMP = facing(FRONT.lamp, base, [0.30, 0.35, 0.90]);
const solid = new Solid(base);
solid.open('cockpit', shaft(COCKPIT, 'above', -0.185, 1), { box: [-0.75, 0.75, -0.3, 0.8, -0.55, 0.5], k: 0.022, lip: 0.012 });
const front = [-1.2, 1.2, -0.4, 0.45, 1.2, 2.2];
solid.open('mouth', shaft(FRONT.mouth, 'front', 1.72), { box: front, k: 0.030, lip: 0.016 });
solid.open('bowl', LAMP.sunk(0.10), { box: front, k: 0.006, lip: 0 });
solid.open('spot', (x, y, z) => Math.max(FRONT.spot.distance(x, y), 1.80 - z), { box: front, k: 0.006, lip: 0.004 });
solid.open('vent', shaft(VENT, 'side', 0.66), { box: [0.5, 1.2, -0.1, 0.35, 0.5, 0.95], k: 0.014, lip: 0.008 });
wells(solid, [AXLE, -AXLE], ARCH, lid, { inner: 0.58 });

export const forms = { body: solid };

export async function build(car = new Shell()) {
  const { kit, glass } = car, height = heightOf(base, 0), reach = frontOf(base);
  await bodywork(car, solid, [0, 1.12, -0.30, 0.66, -2.05, 2.08], { cockpit: FINISH.black, mouth: FINISH.satin, bowl: FINISH.alloy, spot: FINISH.black, vent: FINISH.satin, well: FINISH.hole });
  await glaze(car, base, (x, y, z) => (z > 1.2 ? LAMP.distance(x, y, z) : 1), [0, 1, 0, 0.4, 1.2, 2.1], 0.05);
  car.round('head', [0.648, 0.182, reach(0.648, 0.182) - 0.068], 0.072, { turn: [-0.05, 0.12, 0], bulb: 0.34, dome: 0.30, bowl: FINISH.alloy, tint: 0.05 });
  car.round('head', [0.485, -0.055, reach(0.485, -0.055) - 0.012], 0.048, { turn: [0, 0.12, 0], bulb: 0.36, dome: 0.35, bowl: FINISH.alloy, tint: 0.05 });
  car.shines('head', [0.65, 0.18, reach(0.65, 0.18)], 0.07).shines('tail', [0.655, 0.105, -1.84], 0.05);
  // Tail lamps on short cans, clear of the curve they stand on.
  const back = frontOf((x, y, z) => base(x, y, -z));
  for (const [x, y, r] of [[0.60, 0.115, 0.042], [0.705, 0.115, 0.036]]) {
    const z = -0.006 - Math.max(...Array.from({ length: 8 }, (_, i) => back(x + Math.cos(i * Math.PI / 4) * r, y + Math.sin(i * Math.PI / 4) * r)));
    car.round('tail', [x, y, z], r, { turn: [0, Math.PI, 0], bulb: 0.92, dome: 0.45, tint: 0.12 }); kit.add(pipe(r * 1.04, 0.06).rotateX(Math.PI / 2), FINISH.chrome, { at: [x, y, z + 0.03], both: true });
  }

  // Mouth: an egg-crate grille set well back.
  for (let i = 0; i < 5; i++) { const y = -0.008 - i * 0.030; kit.tube([-0.31, 0, 0.31].map((x) => [x, y, noseAt(Math.abs(x), y) - 0.060]), 0.0035, fine(FINISH.steel, 7), { sides: 4, steps: 4 }); }
  for (let i = -7; i <= 7; i++) { const x = i * 0.042; kit.tube([[x, 0.0, noseAt(Math.abs(x), 0) - 0.058], [x, -0.14, noseAt(Math.abs(x), -0.14) - 0.058]], 0.003, fine(FINISH.steel, 6), { sides: 4, straight: true }); }

  // Low screen, wrapped round the front of the cockpit.
  const bow = Array.from({ length: 25 }, (_, i) => {
    const a = mix(-78, 78, i / 24) * Math.PI / 180, x = 0.605 * Math.sin(a) / Math.sin(78 * Math.PI / 180), z = -0.02 + 0.475 * Math.cos(a), y = height(Math.abs(x), z) - 0.004, tall = 0.150 * (0.35 + 0.65 * ease(0.02, 0.55, Math.cos(a)));
    return [[x, y, z], [x * 0.955, y + tall, z - tall * 0.62]];
  });
  glass.band(bow.map(([low, high]) => [low, high]), { tint: [0.10] }); glass.band([...bow].reverse(), { tint: [0.10] });
  kit.tube(bow.map(([, high]) => high), 0.0055, FINISH.alloy, { sides: 5, steps: 48 }); kit.tube(bow.map(([low]) => [low[0], low[1] + 0.006, low[2]]), 0.007, FINISH.black, { sides: 5, steps: 48 });

  // Straps over the bonnet, filler cap, twin pipes, skid of dark floor, mirrors.
  kit.rod(0.052, 0.030, FINISH.chrome, { at: [-0.295, height(0.295, -0.92) + 0.006, -0.92], turn: [-0.12, 0, 0] }, 20); kit.box([0.085, 0.012, 0.020], FINISH.chrome, { at: [-0.295, height(0.295, -0.92) + 0.026, -0.92], turn: [-0.12, 0.3, 0] });
  for (const x of [0.10, 0.19]) exhaust(kit, 0.030, 0.22, { at: [x, -0.155, -2.01] });
  kit.plate([[-0.60, -1.40], [0.60, -1.40], [0.50, -1.86], [-0.50, -1.86]], 0.01, (u, v, w) => [u, -0.205 + 0.085 * ease(-1.40, -1.9, v) + w, v], FINISH.satin);
  car.mirrors([0.655, height(0.655, 0.52) + 0.095, 0.52], [0.625, height(0.625, 0.54), 0.54], { solid: base, size: [0.056, 0.046, 0.036], square: 0.85, patch: 'dark' });

  car.inside();
  // The cockpit, open to the sky.
  for (const x of [0.29, -0.29]) {
    kit.pebble([0.205, 0.060, 0.215], 0.45, FINISH.tan, { at: [x, -0.115, -0.13], turn: [-0.10, 0, 0] }, 16);
    kit.pebble([0.205, 0.250, 0.055], 0.45, FINISH.tan, { at: [x, 0.105, -0.345], turn: [-0.16, 0, 0] }, 16);
    for (let i = -2; i <= 2; i++) kit.tube([[x + i * 0.062, -0.08, -0.270], [x + i * 0.062, 0.10, -0.286], [x + i * 0.060, 0.29, -0.325]], 0.012, FINISH.tan, { sides: 6 });
  }
  kit.pebble([0.53, 0.060, 0.070], 0.4, FINISH.dark, { at: [0, 0.235, 0.335] }, 18);
  for (const [x, r] of [[0.20, 0.036], [0.29, 0.046], [0.385, 0.036], [0.0, 0.030], [-0.10, 0.030]]) { kit.add(pipe(r, 0.02).rotateX(Math.PI / 2), fine(FINISH.steel, 2), { at: [x, 0.240, 0.268] }); kit.rod(r * 0.92, 0.01, FINISH.hole, { at: [x, 0.240, 0.268], turn: [Math.PI / 2, 0, 0] }, 14); }
  driver(kit, [0.29, -0.215, -0.120], { helmet: FINISH.white, suit: FINISH.dark, lean: 0.30 });
  kit.tube([[0.290, 0.055, 0.165], [0.290, 0.12, 0.30]], 0.016, FINISH.dark, { sides: 6, straight: true });
  const wheel = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [0.29 + Math.cos(a) * 0.165, 0.115 + Math.sin(a) * 0.150, 0.135 + Math.sin(a) * -0.060]; });
  kit.tube(wheel, 0.013, FINISH.tan, { sides: 6, closed: true, steps: 40 });
  for (const a of [Math.PI / 2 * 3, Math.PI * 0.12, Math.PI * 0.88]) kit.tube([[0.29, 0.11, 0.140], [0.29 + Math.cos(a) * 0.16, 0.115 + Math.sin(a) * 0.145, 0.135 - Math.sin(a) * 0.058]], 0.008, FINISH.alloy, { sides: 5, straight: true });
  // Hoop behind the driver.
  kit.tube([[0.115, 0.36, -0.455], [0.125, 0.60, -0.470], [0.175, 0.655, -0.475], [0.405, 0.655, -0.475], [0.455, 0.60, -0.470], [0.465, 0.36, -0.455]], 0.018, FINISH.steel, { sides: 8 });
  kit.tube([[0.29, 0.652, -0.475], [0.29, height(0.29, -0.86) - 0.01, -0.86]], 0.015, FINISH.steel, { sides: 8, straight: true }); kit.rod(0.034, 0.010, FINISH.steel, { at: [0.29, height(0.29, -0.86) + 0.003, -0.86], turn: [-0.30, 0, 0] }, 16);
  return car;
}

export const paths = { cockpit: COCKPIT, vent: VENT, ...FRONT };
export const OPEN = false;
