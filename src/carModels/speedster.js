import { clamp01, curve, cut, ease, frontOf, heightOf, hump, mix, outline, Skin, tucked } from './clay.js';
import { fine, FINISH } from './kit.js';
import { driver, pipe, Shell } from './shell.js';

// An open sports racer of the fifties: a mouth, two proud wings, a low
// wrap-round screen, and a fairing behind each seat running down to the tail.
const AXLE = 1.20, ARCH = 0.392;

export const LOOK = { colours: { second: '#ece5d0', third: '#e8b51c', dark: '#121315' }, wheel: 'speedster', flake: 0.25 };

const bonnet = curve([[1.95, -0.02], [1.84, 0.075], [1.6, 0.160], [1.2, 0.232], [0.85, 0.280], [0.5, 0.312], [0.1, 0.326], [-0.4, 0.332], [-0.9, 0.325], [-1.3, 0.295], [-1.6, 0.245], [-1.9, 0.165]]);
const flank = curve([[1.9, 0.84], [1.6, 0.885], [1.2, 0.905], [0.7, 0.860], [0.2, 0.830], [-0.3, 0.835], [-0.8, 0.880], [-1.2, 0.918], [-1.6, 0.890], [-1.95, 0.80]]);
const belly = tucked(curve([[1.95, -0.17], [1.5, -0.215], [0, -0.225], [-1.4, -0.205], [-1.95, -0.07]]), 0.13, [0.58, 0.72], [-1.25, -1.50]);
const noseAt = (ax, y) => 1.965 - 0.130 * (ax / 0.85) ** 2 - 0.120 * (ax / 0.92) ** 8 - (y > -0.05 ? 1.55 * (y + 0.05) ** 2 : 0.55 * (y + 0.05) ** 2);

function solid(x, y, z) {
  const ax = Math.abs(x);
  let top = bonnet(z) + 0.225 * hump(z - 1.16, 0.88) * ease(0.32, 0.76, ax) + 0.172 * hump(z + 1.20, 0.92) * ease(0.40, 0.78, ax) - 0.03 * (ax / 0.8) ** 2;
  // The fairings: as tall as the seats, cut off square in front.
  top += 0.200 * hump(ax - 0.295, 0.235) * ease(-0.33, -0.47, z) * ease(-1.85, -0.50, z);
  const rise = y - 0.07;
  let w = flank(z) - (rise > 0 ? 0.62 : 0.42) * rise * rise;
  w -= 0.030 * hump(z - 0.62, 0.30) * hump(y - 0.06, 0.26);
  for (const [hub, out] of [[AXLE, 0.092], [-AXLE, 0.082]]) { const d = Math.hypot(z - hub, y); w += out * (1 - ease(0.41, 0.60, d)) * (1 - 0.6 * clamp01(-y / 0.25)); }
  const tail = -(1.945 - 0.10 * (ax / 0.85) ** 2 - 0.16 * (ax / 0.92) ** 6 - (y > 0.06 ? 0.9 : 1.6) * (y - 0.06) ** 2) - z;
  const front = hump(z - 1.2, 0.9);
  return cut(cut(cut(cut(y - top, ax - w, mix(0.12, 0.17, front)), z - noseAt(ax, y), 0.11), tail, 0.07), belly(x, z) - y, 0.04);
}

const round = (x, y, r) => outline(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08, r * 0.8]; }));
const COCKPIT = outline([[-0.49, 0.38, 0.14], [0.49, 0.38, 0.14], [0.595, 0.02, 0.18], [0.555, -0.40, 0.07], [-0.555, -0.40, 0.07], [-0.595, 0.02, 0.18]]);
const FRONT = {
  mouth: outline([[-0.29, 0.005, 0.075], [0.29, 0.005, 0.075], [0.335, -0.145, 0.07], [-0.335, -0.145, 0.07]]),
  lamp: round(0.655, 0.190, 0.098),
  spot: round(0.485, -0.055, 0.052),
};
const VENT = outline([[0.775, 0.215, 0.03], [0.665, 0.205, 0.02], [0.70, -0.02, 0.02], [0.79, -0.02, 0.03]]);

export function build() {
  const body = new Skin(solid, { core: { x: 0.30, y0: -0.03, y1: 0.0, z0: -1.45, z1: 1.50 }, box: { x: 1.3, y0: -0.5, y1: 0.9, z0: -2.3, z1: 2.35 }, cells: [8, 8, 40] }).smooth();
  const arch = (hub) => (x, y, z) => (x > 0.70 ? Math.hypot(z - hub, Math.max(y, 0) + Math.min(y, 0) * 0.6) - ARCH : 1);
  for (const hub of [AXLE, -AXLE]) body.carve(null, arch(hub), { fine: 0.025 });
  belly.open(body);
  body.carve('cockpit', (x, y, z) => (y > 0.12 ? COCKPIT.distance(x, z) : 1));
  for (const name of ['mouth', 'lamp', 'spot']) body.carve(name, (x, y, z) => (z > 1.2 ? FRONT[name].distance(x, y) : 1), { fine: 0.015 });
  body.carve('vent', (x, y, z) => (x > 0.55 ? VENT.distance(z, y) : 1));

  const car = new Shell(), { kit, glass } = car, height = heightOf(solid, 0), reach = frontOf(solid);
  car.painted(body).pocket(body, 'mouth', 0.10).pocket(body, 'vent', 0.07).lamp(body, 'lamp', [], { depth: 0.10, floor: FINISH.alloy, tint: 0.05 }).pocket(body, 'spot', 0.03);
  for (const rim of body.rims('skin')) for (const hub of [AXLE, -AXLE]) { const on = rim.filter((v) => Math.abs(arch(hub)(...body.at[v])) < 0.002); if (on.length > 6) car.lip(on, body, 0.05); }
  for (const hub of [AXLE, -AXLE]) car.well(hub, solid, { outer: 0.93, inner: 0.56, radius: 0.415, to: hub > 0 ? -0.12 : 0.04 });
  car.belly(body);
  car.round('head', [0.648, 0.182, reach(0.648, 0.182) - 0.068], 0.072, { turn: [-0.05, 0.12, 0], bulb: 0.34, dome: 0.30, bowl: FINISH.alloy, tint: 0.05 });
  car.round('head', [0.485, -0.055, reach(0.485, -0.055) - 0.012], 0.048, { turn: [0, 0.12, 0], bulb: 0.36, dome: 0.35, bowl: FINISH.alloy, tint: 0.05 });
  car.shines('head', [0.65, 0.18, reach(0.65, 0.18)], 0.07).shines('tail', [0.655, 0.105, -1.84], 0.05);
  // Tail lamps on short cans, clear of the curve they stand on.
  const back = frontOf((x, y, z) => solid(x, y, -z));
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
  for (const x of [0.10, 0.19]) kit.add(pipe(0.030, 0.22).rotateX(Math.PI / 2), FINISH.steel, { at: [x, -0.155, -1.90] });
  kit.plate([[-0.60, -1.40], [0.60, -1.40], [0.50, -1.86], [-0.50, -1.86]], 0.01, (u, v, w) => [u, -0.205 + 0.085 * ease(-1.40, -1.9, v) + w, v], FINISH.satin);
  car.mirrors([0.655, height(0.655, 0.52) + 0.095, 0.52], [0.625, height(0.625, 0.54), 0.54], { size: [0.056, 0.046, 0.036], square: 0.85, patch: 'dark' });

  car.inside();
  // The cockpit, open to the sky.
  const low = -0.185;
  for (const rim of body.rims('cockpit')) kit.band(rim.map((v) => { const p = body.at[v]; return [[p[0] * 0.985, low, p[2]], p]; }), FINISH.black, { both: true });
  kit.box([1.16, 0.02, 0.84], FINISH.hole, { at: [0, low, -0.02] });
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
  kit.tube([[0.29, 0.652, -0.475], [0.29, height(0.29, -0.86), -0.86]], 0.015, FINISH.steel, { sides: 6, straight: true });
  return car;
}

export function livery(ink, { second, third, dark }) {
  const wrap = { height: heightOf(solid), reach: frontOf(solid, 0.6), lean: 0 };
  ink.slash(2.6, 1.66, third, wrap); ink.slash(1.615, 1.575, second, wrap);
  ink.front((pen) => { pen.line([...FRONT.mouth.path, FRONT.mouth.path[0]], 0.014, dark, true); for (const s of [1, -1]) for (const o of [FRONT.lamp, FRONT.spot]) pen.line([...o.path, o.path[0]].map(([x, y]) => [x * s, y]), 0.012, '#9aa0a4', true); });
  ink.sides((pen) => {
    pen.disc([0.04, 0.045], 0.172, second).text('61', [0.04, 0.045], 0.185, dark, { squeeze: 0.88 });
    pen.gap([[0.44, 0.27], [0.45, 0.02], [0.43, -0.17], [-0.40, -0.17], [-0.52, 0.02], [-0.49, 0.29]]).line([[-0.30, 0.20], [-0.41, 0.20]], 0.016, '#c9ccd0');
    pen.line([...VENT.path, VENT.path[0]], 0.014, dark, true).text('TORQUE', [-0.68, 0.055], 0.030, second);
    pen.fill([[2.5, -0.42], [-2.5, -0.42], [-2.5, -0.17], [2.5, -0.19]], dark);
  });
  ink.top((pen) => {
    pen.line([...COCKPIT.path, COCKPIT.path[0]], 0.034, '#2a1d13', true);
    pen.disc([0, 1.17], 0.205, second).text('61', [0, 1.17], 0.215, dark, { angle: -90, squeeze: 0.88 });
    pen.disc([0, -1.42], 0.165, second).text('61', [0, -1.42], 0.170, dark, { angle: 90, squeeze: 0.88 });
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      pen.gap(m([[0, 1.52], [0.36, 1.49], [0.47, 1.36], [0.52, 0.62], [0.42, 0.565], [0, 0.565]]));
      // Leather straps, and a row of louvres.
      pen.line(m([[0.40, 1.575], [0.385, 0.53]]), 0.028, '#5b3a21').disc([0.392 * s, 0.98], 0.020, '#b9bcc0');
      for (let i = 0; i < 8; i++) pen.fill(m([[0.235, 0.90 - i * 0.036], [0.345, 0.90 - i * 0.036], [0.345, 0.888 - i * 0.036], [0.235, 0.888 - i * 0.036]]), 'rgba(8,10,10,0.8)');
      pen.gap(m([[0, -1.74], [0.40, -1.71], [0.49, -1.55], [0.50, -0.62]]));
    }
  });
  ink.rear((pen) => { pen.text('61', [-0.36, 0.10], 0.085, second).text('VELOCE', [0.22, 0.13], 0.042, second, { italic: true }); });
}
