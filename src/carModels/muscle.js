import { bell, clamp01, curve, cut, ease, frontOf, hump, join, LAP, mix, outline, sideOf, Skin, tucked } from './clay.js';
import { fine, FINISH } from './kit.js';
import { cockpit, exhaust, gills, LENS, Shell } from './shell.js';
import { fitWiper } from './wetSkin.js';

// A big-engined fastback of the late sixties, prepared for the track: long flat
// bonnet, upright nose, hips over the back wheels, roof running to a ducktail.
const AXLE = 1.475, ARCH = 0.392;

export const LOOK = { colours: { second: '#efe6cf', third: '#1b1c20', dark: '#0d0e10' }, wheel: 'muscle', flake: 0.55 };

const bonnet = curve([[2.42, 0.27], [2.32, 0.360], [2.1, 0.405], [1.7, 0.432], [1.2, 0.442], [0.7, 0.446], [0.3, 0.448], [-0.3, 0.448], [-0.9, 0.455], [-1.4, 0.475], [-1.9, 0.465], [-2.2, 0.46], [-2.5, 0.485]]);
const roof = curve([[0.80, 0.37], [0.62, 0.47], [0.44, 0.585], [0.26, 0.695], [0.10, 0.775], [-0.06, 0.826], [-0.30, 0.852], [-0.60, 0.848], [-0.95, 0.805], [-1.30, 0.728], [-1.65, 0.632], [-2.0, 0.53], [-2.3, 0.44]]);
const belly = tucked(curve([[2.45, -0.16], [2.1, -0.22], [1.4, -0.235], [0, -0.235], [-1.5, -0.225], [-2.0, -0.095], [-2.45, 0.03]]), 0.11, [0.62, 0.74], [-1.52, -1.80]);
const flank = curve([[2.4, 0.86], [2.0, 0.905], [1.475, 0.935], [0.9, 0.915], [0.3, 0.90], [-0.3, 0.905], [-0.8, 0.935], [-1.3, 0.972], [-1.7, 0.972], [-2.1, 0.94], [-2.45, 0.885]]);
const belt = curve([[0.8, 0.66], [0.4, 0.725], [0.0, 0.75], [-0.5, 0.75], [-1.0, 0.715], [-1.5, 0.65], [-2.0, 0.57], [-2.4, 0.50]]);
const noseAt = (ax, y) => 2.385 - 0.075 * (ax / 0.9) ** 2 - 0.10 * (ax / 0.93) ** 10 - 0.24 * clamp01(0.21 - y) ** 1.5 - 0.6 * clamp01(y - 0.21) ** 1.5;

function lower(x, y, z) {
  const ax = Math.abs(x), hip = hump(z + 1.35, 0.95);
  const top = y - (bonnet(z) + (0.050 * hip + 0.030 * hump(z - AXLE, 0.85)) * ease(0.50, 0.85, ax) - 0.026 * (ax / 0.9) ** 4 + 0.026 * hump(ax, 0.44) * ease(0.6, 0.95, z) * ease(2.4, 1.9, z));
  // Flanks: a crease from the nose to the door, falling to the sill, and
  // another rising over the hip.
  const rise = y - 0.20, line = y - (0.265 - 0.10 * ease(0.2, -0.9, z)), kick = y - (0.10 + 0.24 * ease(-0.35, -1.0, z));
  let w = flank(z) - (rise > 0 ? 0.36 : 0.26) * rise * rise;
  w -= 0.026 * ease(0.03, -0.06, line) * ease(-0.75, -0.05, z) * (1 - ease(0.0, -0.30, line));
  w += 0.016 * bell(kick, 0.06) * hump(z + 0.95, 0.8);
  for (const [hub, out] of [[AXLE, 0.088], [-AXLE, 0.062]]) { const d = Math.hypot(z - hub, y); w += out * (1 - ease(0.42, 0.56, d)) * (1 - 0.5 * clamp01(-y / 0.25)); }
  const tail = -(2.455 - 0.05 * (ax / 0.9) ** 2 - 0.09 * (ax / 0.92) ** 10 - 0.42 * clamp01(0.40 - y) ** 1.35 + 0.02 * ease(0.38, 0.47, y)) - z;
  return { shell: cut(top, ax - w, mix(0.055, 0.075, hip)), nose: z - noseAt(ax, y), tail };
}
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.20 * ease(0.0, 0.45, z) - 0.05 * ease(-0.9, -1.6, z), h = y - 0.44;
  const top = (y - (roof(z + wrap * ax * ax) - 0.045 * ax * ax)) * 0.88, side = ax - (belt(z) - 0.36 * h - 0.45 * h * h * Math.sign(h));
  return Math.max(cut(top, side * 0.93, 0.065), 0.33 - y);
}
const solid = (x, y, z) => { const { shell, nose, tail } = lower(x, y, z); return cut(cut(cut(join(shell, cabin(x, y, z), mix(0.04, 0.10, ease(-1.0, -1.8, z))), nose, 0.055), tail, 0.03), belly(x, z) - y, 0.03); };

const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.42, 0.478, 0.02], ...under(0.355, -0.46, 7, 0.080), [-0.475, 0.478, 0.02]]),
  quarter: outline([[-0.545, 0.49, 0.03], [-0.545, 0.745, 0.04], [-0.86, 0.715, 0.05], [-1.02, 0.60, 0.05], [-0.92, 0.49, 0.04]]),
  scoop: outline([[-0.70, 0.30, 0.03], [-0.93, 0.325, 0.03], [-0.93, 0.13, 0.03], [-0.76, 0.12, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.635, 0.455, 0.05], [0.635, 0.455, 0.05], [0.515, 0.785, 0.06], [-0.515, 0.785, 0.06]]),
  grille: outline([[-0.76, 0.265, 0.05], [0.76, 0.265, 0.05], [0.74, 0.03, 0.05], [-0.74, 0.03, 0.05]]),
  valance: outline([[-0.38, -0.055, 0.03], [0.38, -0.055, 0.03], [0.42, -0.155, 0.03], [-0.42, -0.155, 0.03]]),
  marker: outline([[0.55, -0.055, 0.02], [0.72, -0.05, 0.02], [0.71, -0.105, 0.02], [0.55, -0.105, 0.02]]),
};
const REAR_GLASS = outline([[-0.545, -0.92, 0.07], [0.545, -0.92, 0.07], [0.475, -1.72, 0.08], [-0.475, -1.72, 0.08]]);
const tailBar = (i) => outline([[0.47 + i * 0.125, 0.315, 0.018], [0.565 + i * 0.125, 0.315, 0.018], [0.565 + i * 0.125, 0.145, 0.018], [0.47 + i * 0.125, 0.145, 0.018]]);
const TAIL = [0, 1, 2].map(tailBar);

export function build() {
  const body = new Skin(solid, { core: { x: 0.35, y0: 0.05, y1: 0.12, z0: -1.9, z1: 1.9 }, box: { x: 1.35, y0: -0.55, y1: 1.0, z0: -2.85, z1: 2.8 }, cells: [7, 8, 46] });
  const top = new Skin(solid, { core: { x: 0.42, y0: 0.26, y1: 0.30, z0: -1.75, z1: 0.66 }, box: { x: 1.0, y0: 0.26, y1: 1.1, z0: -2.4, z1: 1.1 }, cells: [6, 6, 28] });
  const over = (x, y, z) => cabin(x, y, z) - lower(x, y, z).shell;
  body.carve(null, (x, y, z) => over(x, y, z) + LAP).smooth(); top.carve(null, (x, y, z) => LAP - over(x, y, z)).smooth();
  const arch = (hub) => (x, y, z) => (x > 0.72 ? Math.hypot(z - hub, Math.max(y, 0) + Math.min(y, 0) * 0.6) - ARCH : 1);
  for (const hub of [AXLE, -AXLE]) body.carve(null, arch(hub), { fine: 0.025 });
  belly.open(body);
  const front = (o) => (x, y, z) => (z > 1.9 ? o.distance(x, y) : 1);
  for (const name of ['door', 'quarter']) top.carve('side', (x, y, z) => (x > 0.42 ? SIDE[name].distance(z, y) : 1));
  top.carve('screen', (x, y, z) => (z > -0.2 ? FRONT.screen.distance(x, y) : 1)).carve('back', (x, y, z) => (z < -0.7 ? REAR_GLASS.distance(x, z) : 1));
  body.carve('grille', front(FRONT.grille)).carve('valance', front(FRONT.valance)).carve('marker', front(FRONT.marker));
  body.carve('scoop', (x, y, z) => (x > 0.6 ? SIDE.scoop.distance(z, y) : 1));
  for (const o of TAIL) body.carve('tailLed', (x, y, z) => (z < -2.0 ? o.distance(x, y) : 1), { fine: 0.015 });

  const car = new Shell(), { kit } = car;
  car.painted(body).painted(top).glazed(top, 'screen', 0.30).glazed(top, 'side', 0.45).glazed(top, 'back', 0.38);
  car.pocket(body, 'grille', 0.10).pocket(body, 'valance', 0.06).pocket(body, 'scoop', 0.09).pocket(body, 'marker', 0.02, { floor: FINISH.yellow });
  car.lamp(body, 'tailLed', { depth: 0.03, tint: 0.15 });
  for (let i = 0; i < 3; i++) { const [a, b] = [0.475, 0.560].map((x) => x + i * 0.125); car.shiner('tail', [[a, 0.150], [a, 0.310], [b, 0.310], [b, 0.150]], frontOf((x, y, z) => solid(x, y, -z)), { lens: LENS.block, sink: 0.010, steps: 8 }); }
  for (const rim of body.rims('skin')) for (const hub of [AXLE, -AXLE]) { const on = rim.filter((v) => Math.abs(arch(hub)(...body.at[v])) < 0.002); if (on.length > 6) car.lip(on, body, 0.05); }
  for (const hub of [AXLE, -AXLE]) car.well(hub, solid, { outer: 0.94, inner: 0.60, radius: 0.425, to: hub > 0 ? -0.12 : 0.04 });
  car.belly(body);
  // Four round lamps in the grille, and its bars.
  for (const [x, r] of [[0.625, 0.082], [0.435, 0.066]]) car.round('head', [x, 0.150, noseAt(x, 0.15) - 0.030], r, { turn: [0.03, 0.06, 0], bulb: 0.42, dome: 0.32, bowl: FINISH.alloy });
  for (let i = 0; i < 6; i++) { const y = 0.238 - i * 0.036; kit.tube([-0.70, -0.35, 0, 0.35, 0.70].map((x) => [x, y, noseAt(Math.abs(x), y) - 0.066]), 0.0045, fine(FINISH.dark, 9), { sides: 4 }); }
  car.shines('head', [0.55, 0.15, 2.33], 0.08).shines('tail', [0.64, 0.23, -2.36], 0.09);

  // Chin spoiler, scoop on the bonnet, pins, side pipes, chrome fuel cap.
  kit.plate([...Array.from({ length: 13 }, (_, i) => { const x = mix(-0.90, 0.90, i / 12); return [x, noseAt(Math.abs(x), -0.2) + 0.035]; }), [0.88, 1.97], [-0.88, 1.97]], 0.012, (u, v, w) => [u, -0.235 + w - (v - 2.2) * 0.12, v], FINISH.satin);
  car.paint.pebble([0.21, 0.062, 0.34], 0.5, () => ({ uv: [-1, 0] }), { at: [0, 0.482, 1.14] }, 20);
  kit.pebble([0.175, 0.036, 0.012], 0.45, FINISH.hole, { at: [0, 0.496, 1.468] }, 14);
  for (const s of [0.52]) kit.rod(0.011, 0.02, FINISH.chrome, { at: [s, 0.418, 2.08], both: true }, 8);
  kit.tube([[0.90, -0.20, 1.00], [0.955, -0.235, 0.85], [0.965, -0.238, 0.3], [0.965, -0.238, -0.55]], 0.040, FINISH.steel, { sides: 10, both: true });
  exhaust(kit, 0.044, 0.07, { at: [0.965, -0.238, -0.60], both: true });
  kit.rod(0.062, 0.022, FINISH.chrome, { at: [0, 0.232, -2.40], turn: [Math.PI / 2 - 0.25, 0, 0] }, 20);
  // Louvres over the quarter windows.
  gills(kit, SIDE.quarter, sideOf(solid), [-0.60, -0.685, -0.77, -0.855]);
  car.mirrors([0.895, 0.555, 0.42], [0.755, 0.475, 0.44], { solid, size: [0.062, 0.050, 0.085], square: 0.85 });
  fitWiper(car, top, 'screen', { feet: [0.48, -0.06], y: 0.440, reach: 0.50, inner: 0.12, from: 173, to: 86 });
  kit.plate([[-0.60, -2.0], [0.60, -2.0], [0.55, -2.34], [-0.55, -2.34]], 0.01, (u, v, w) => [u, -0.15 + 0.10 * ease(-2.0, -2.4, v) + w, v], FINISH.satin);
  car.inside();
  cockpit(kit, { x: 0.34, floor: -0.16, seat: -0.45, dash: 0.30, sill: 0.40, roof: 0.80, width: 0.62, back: -1.05, hoop: -0.85, helmet: FINISH.yellow });
  return car;
}

export function livery(ink, { second, dark }) {
  const stripes = [[0.075, 0.245], [0.27, 0.292]];
  ink.sides((pen) => {
    pen.fill([[2.5, -0.42], [-2.5, -0.42], [-2.5, -0.13], [-1.9, -0.18], [2.2, -0.18], [2.5, -0.14]], dark);
    // A pin line under the crease.
    pen.line([[2.36, 0.232], [0.4, 0.228], [-0.62, 0.145]], 0.010, second);
    pen.disc([0.05, 0.10], 0.205, second).disc([0.05, 0.10], 0.205, 'rgba(0,0,0,0)', dark).text('33', [0.05, 0.10], 0.205, '#17181b', { squeeze: 0.86 });
    pen.text('TORQUE', [2.13, 0.165], 0.044, second).text('NITRO', [2.13, 0.095], 0.032, second, { italic: true }).text('VELOCE', [-2.05, 0.10], 0.045, second);
    for (const o of [SIDE.door, SIDE.quarter]) pen.line([...o.path, o.path[0]], 0.034, dark, true);
    pen.gap([[0.62, 0.42], [0.60, 0.20], [0.60, -0.17], [-0.56, -0.17], [-0.60, 0.10], [-0.51, 0.45]]);
    pen.line([[-0.36, 0.335], [-0.49, 0.335]], 0.020, '#c9ccd0').line([...SIDE.scoop.path, SIDE.scoop.path[0]], 0.018, dark, true);
  });
  ink.top((pen) => {
    pen.line([...REAR_GLASS.path, REAR_GLASS.path[0]], 0.045, dark, true);
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      for (const [a, b] of stripes) pen.fill(m([[a, 2.5], [b, 2.5], [b, -2.5], [a, -2.5]]), second);
      pen.gap(m([[0.0, 2.24], [0.66, 2.20], [0.70, 1.7], [0.735, 1.1], [0.755, 0.72]])).gap(m([[0.0, -1.93], [0.58, -1.92], [0.68, -2.0], [0.70, -2.36]]));
    }
    pen.fill([[-0.70, 0.56], [-0.69, 0.68], [-0.56, 0.78], [-0.30, 0.835], [0, 0.85], [0.30, 0.835], [0.56, 0.78], [0.69, 0.68], [0.70, 0.56]], dark);
    pen.disc([0, -0.42], 0.26, second).text('33', [0, -0.42], 0.24, '#17181b', { angle: 90, squeeze: 0.86 });
  });
  ink.front((pen) => {
    for (const s of [1, -1]) { const m = (path) => path.map(([x, y]) => [x * s, y]); for (const [a, b] of stripes) pen.fill(m([[a, 0.62], [b, 0.62], [b, -0.42], [a, -0.42]]), second); }
    pen.line([...FRONT.grille.path, FRONT.grille.path[0]], 0.022, dark, true).line([...FRONT.screen.path, FRONT.screen.path[0]], 0.04, dark, true);
  });
  ink.rear((pen) => {
    for (const s of [1, -1]) { const m = (path) => path.map(([x, y]) => [x * s, y]); for (const [a, b] of stripes) pen.fill(m([[a, 0.62], [b, 0.62], [b, -0.42], [a, -0.42]]), second); }
    pen.fill([[-0.86, 0.355], [0.86, 0.355], [0.84, 0.105], [-0.84, 0.105]], dark).fill([[-1.1, -0.06], [1.1, -0.06], [1.1, -0.42], [-1.1, -0.42]], dark);
    pen.text('VORTEX', [0.24, 0.232], 0.045, second).text('33', [-0.24, 0.232], 0.07, second);
  });
}
