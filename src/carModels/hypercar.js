import { bell, clamp01, curve, cut, ease, frontOf, heightOf, hump, join, mix, outline, Skin, tucked } from './clay.js';
import { fine, FINISH } from './kit.js';
import { patchUv } from './livery.js';
import { cockpit, pipe, ring, Shell } from './shell.js';
import { fitWiper } from './wetSkin.js';

// A mid-engined hypercar: the cabin a bubble pushed far forward, tall front
// wings, doors scooped out to feed the engine, a wide flat tail.
const AXLE = 1.40, ARCH = 0.405;

export const LOOK = { colours: { second: '#17181d', third: '#ff8a1f', dark: '#0c0d10' }, wheel: 'supercar', flake: 0.8 };

const bonnet = curve([[2.32, -0.07], [2.2, 0.01], [1.95, 0.090], [1.7, 0.142], [1.4, 0.192], [1.15, 0.245], [0.9, 0.300], [0.5, 0.360], [0, 0.400], [-0.5, 0.425], [-1.0, 0.440], [-1.5, 0.446], [-1.9, 0.445], [-2.3, 0.468]]);
const roof = curve([[1.34, 0.205], [1.12, 0.325], [0.86, 0.460], [0.60, 0.578], [0.35, 0.666], [0.12, 0.718], [-0.10, 0.741], [-0.35, 0.738], [-0.7, 0.704], [-1.1, 0.638], [-1.5, 0.556], [-1.9, 0.470], [-2.2, 0.41]]);
const belt = curve([[1.25, 0.50], [0.8, 0.630], [0.4, 0.690], [0, 0.706], [-0.4, 0.678], [-0.9, 0.585], [-1.4, 0.455], [-1.9, 0.33], [-2.2, 0.27]]);
const flank = curve([[2.25, 0.90], [1.9, 0.950], [1.4, 0.978], [0.9, 0.925], [0.4, 0.900], [0, 0.905], [-0.5, 0.948], [-1.0, 0.996], [-1.4, 1.010], [-1.9, 0.998], [-2.3, 0.940]]);
const belly = tucked(curve([[2.35, -0.225], [1.8, -0.25], [0, -0.255], [-1.6, -0.235], [-1.95, -0.14], [-2.3, -0.02]]), 0.15, [0.70, 0.80], [-1.45, -1.72]);
const noseAt = (ax, y) => 2.315 - 0.155 * (ax / 0.92) ** 2 - 0.23 * (ax / 0.98) ** 7 - (y > -0.06 ? 1.55 * (y + 0.06) ** 2 : 0.45 * (y + 0.06) ** 2);

function lower(x, y, z) {
  const ax = Math.abs(x), front = hump(z - 1.40, 0.95), rear = hump(z + 1.35, 1.05);
  const top = y - (bonnet(z) + front * 0.262 * ease(0.36, 0.80, ax) + rear * 0.082 * ease(0.42, 0.84, ax) - 0.02 * (ax / 0.9) ** 2);
  const rise = y - 0.18;
  let w = flank(z) - (rise > 0 ? 0.46 : 0.26) * rise * rise;
  // The door is scooped out, deeper towards the back, under a sharp shoulder.
  const deep = ease(1.0, -0.35, z) * ease(-0.95, -0.55, z);
  w -= (0.035 + 0.085 * deep) * bell(y - 0.075, 0.115) * hump(z - 0.02, 0.98);
  for (const [hub, out] of [[AXLE, 0.104], [-AXLE, 0.074]]) { const d = Math.hypot(z - hub, y); w += out * (1 - ease(0.44, 0.62, d)) * (1 - 0.55 * clamp01(-y / 0.25)); }
  const tail = -(2.30 - 0.055 * (ax / 0.95) ** 2 - 0.12 * (ax / 0.99) ** 8 - 0.30 * clamp01(0.40 - y) ** 1.3 + 0.03 * ease(0.38, 0.46, y)) - z;
  return { shell: cut(top, ax - w, mix(0.085, 0.13, front)), nose: z - noseAt(ax, y), tail };
}
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.46 * ease(0.0, 0.7, z) - 0.10 * ease(-0.8, -1.5, z), h = y - 0.40;
  const top = (y - (roof(z + wrap * ax * ax) - 0.06 * ax * ax)) * 0.88, side = ax - (belt(z) - 0.40 * h - 0.55 * h * h * Math.sign(h));
  return Math.max(cut(top, side * 0.92, 0.085), mix(0.30, 0.15, ease(0.55, 1.05, z)) - y);
}
const solid = (x, y, z) => { const { shell, nose, tail } = lower(x, y, z); return cut(cut(cut(join(shell, cabin(x, y, z), mix(0.035, 0.12, ease(-0.6, -1.5, z))), nose, 0.085), tail, 0.03), belly(x, z) - y, 0.03); };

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
  led: outline([[0.545, 0.110, 0.008], [0.70, 0.124, 0.05], [0.888, 0.204, 0.05], [0.925, 0.256, 0.02], [0.905, 0.258, 0.01], [0.872, 0.217, 0.05], [0.70, 0.142, 0.05], [0.56, 0.126, 0.008]]),
};
const REAR = {
  led: outline([[-0.885, 0.372, 0.006], [0.885, 0.372, 0.006], [0.885, 0.350, 0.006], [-0.885, 0.350, 0.006]]),
  mesh: outline([[-0.80, 0.318, 0.03], [0.80, 0.318, 0.03], [0.70, 0.085, 0.05], [-0.70, 0.085, 0.05]]),
};
const ABOVE = {
  deck: outline([[-0.285, -0.80, 0.06], [0.285, -0.80, 0.06], [0.215, -1.62, 0.06], [-0.215, -1.62, 0.06]]),
  vent: outline([[0.13, 1.62, 0.04], [0.42, 1.56, 0.05], [0.36, 1.34, 0.05], [0.15, 1.36, 0.04]]),
};

export function build() {
  const body = new Skin(solid, { core: { x: 0.35, y0: 0.0, y1: 0.03, z0: -1.75, z1: 1.75 }, box: { x: 1.35, y0: -0.6, y1: 1.0, z0: -2.7, z1: 2.7 } });
  const top = new Skin(solid, { core: { x: 0.40, y0: 0.13, y1: 0.17, z0: -1.55, z1: 1.18 }, box: { x: 1.0, y0: 0.13, y1: 1.0, z0: -2.1, z1: 1.5 }, cells: [6, 6, 30] });
  const over = (x, y, z) => cabin(x, y, z) - lower(x, y, z).shell;
  body.carve(null, over).smooth(); top.carve(null, (x, y, z) => -over(x, y, z)).smooth();
  const arch = (hub) => (x, y, z) => (x > 0.74 ? Math.hypot(z - hub, Math.max(y, 0) + Math.min(y, 0) * 0.6) - ARCH : 1);
  for (const hub of [AXLE, -AXLE]) body.carve(null, arch(hub), { fine: 0.025 });
  belly.open(body);
  const front = (o) => (x, y, z) => (z > 1.2 ? o.distance(x, y) : 1), rear = (o) => (x, y, z) => (z < -1.9 ? o.distance(x, y) : 1);
  top.carve('side', (x, y, z) => (x > 0.40 ? SIDE.door.distance(z, y) : 1)).carve('screen', (x, y, z) => (z > 0.0 ? FRONT.screen.distance(x, y) : 1)).carve('deck', (x, y, z) => (z < -0.6 ? ABOVE.deck.distance(x, z) : 1));
  body.carve('intake', (x, y, z) => (x > 0.5 ? SIDE.intake.distance(z, y) : 1)).carve('vent', (x, y, z) => (y > 0.0 ? ABOVE.vent.distance(x, z) : 1));
  for (const name of ['mouth', 'duct', 'lamp']) body.carve(name, front(FRONT[name]));
  body.carve('led', front(FRONT.led), { from: 'lamp', fine: 0.012 }).carve('tailLed', rear(REAR.led), { fine: 0.012 }).carve('mesh', rear(REAR.mesh));

  const car = new Shell(), { kit, paint } = car, dark = () => ({ uv: patchUv('second') });
  car.painted(body).painted(top).glazed(top, 'screen', 0.50).glazed(top, 'side', 0.68);
  car.pocket(body, 'mouth', 0.09).pocket(body, 'duct', 0.10).pocket(body, 'intake', 0.16).pocket(body, 'vent', 0.05).pocket(body, 'mesh', 0.07).pocket(top, 'deck', 0.06);
  car.lamp(body, 'lamp', ['led'], { depth: 0.07, sink: 0.028 }).lamp(body, 'tailLed', ['tailLed'], { kind: 'tail', depth: 0.03, sink: 0.008, tint: 0.2 });
  for (const rim of body.rims('skin')) for (const hub of [AXLE, -AXLE]) { const on = rim.filter((v) => Math.abs(arch(hub)(...body.at[v])) < 0.002); if (on.length > 6) car.lip(on, body, 0.05); }
  for (const hub of [AXLE, -AXLE]) car.well(hub, solid, { outer: 0.98, inner: 0.62, radius: 0.425, to: hub > 0 ? -0.12 : 0.04 });
  car.belly(body);
  const reach = frontOf(solid);
  for (let i = 0; i < 3; i++) {
    const x = 0.660 + i * 0.082, y = 0.160 + i * 0.034, z = reach(x, y) - 0.045, turn = [-0.30, 0.30, 0.28];
    kit.box([0.056, 0.034, 0.03], FINISH.dark, { at: [x, y, z - 0.012], turn, both: true }); car.head.box([0.040, 0.021, 0.004], {}, { at: [x + 0.001, y + 0.001, z + 0.005], turn, both: true });
  }
  car.shines('head', [0.75, 0.20, 2.05], 0.06).shines('tail', [0.60, 0.36, -2.26], 0.07);

  // Slats: engine cover, bonnet vents, tail mesh, and a blade in each intake.
  const height = heightOf(solid, 0);
  for (let i = 0; i < 7; i++) { const z = -0.87 - i * 0.108, half = 0.262 - i * 0.0085; paint.box([half * 2, 0.012, 0.072], dark, { at: [0, height(0, z) - 0.024, z], turn: [-0.34, 0, 0] }); }
  for (let i = 0; i < 3; i++) kit.box([0.23, 0.006, 0.055], FINISH.carbon, { at: [0.265, height(0.265, 1.54 - i * 0.075) - 0.022, 1.54 - i * 0.075], turn: [0.45, 0, 0], both: true });
  for (let i = 0; i < 8; i++) kit.box([1.52 - i * 0.022, 0.004, 0.006], fine(FINISH.dark, 4), { at: [0, 0.302 - i * 0.027, -2.262 + Math.max(0, i * 0.0075)] });
  for (let i = -9; i <= 9; i++) kit.box([0.004, 0.215, 0.006], fine(FINISH.dark, 4), { at: [i * 0.075, 0.205, -2.235], turn: [-0.28, 0, 0] });
  kit.plate([[-0.56, 0.23], [-0.60, 0.235], [-0.70, -0.045], [-0.665, -0.055]], 0.10, (u, v, w) => [0.845 + w, v, u], FINISH.carbon, { both: true });

  // Splitter, dive planes, skirts, diffuser.
  const lead = Array.from({ length: 15 }, (_, i) => { const x = mix(-1.0, 1.0, i / 14); return [x, noseAt(Math.min(Math.abs(x), 0.97), -0.12) + 0.060 - 0.05 * Math.abs(x) ** 6]; });
  kit.plate([...lead, [0.95, 1.82], [-0.95, 1.82]], 0.012, (u, v, w) => [u, -0.258 + w, v], FINISH.satin);
  kit.plate([[0, 0], [0.085, -0.05], [0.09, -0.24], [0, -0.25]], 0.007, (u, v, w) => [0.905 + u + (v < -0.1 ? 0.05 : 0), -0.075 + w - v * 0.30, 1.98 + v], FINISH.carbon, { both: true });
  kit.plate([[0.80, 0.95], [1.02, 0.92], [0.975, 0.10], [1.04, -0.92], [0.80, -0.95]], 0.014, (u, v, w) => [u, -0.258 + w, v], FINISH.satin, { both: true });
  const ramp = (z) => -0.258 + 0.235 * ease(-1.45, -2.48, z);
  kit.plate([[-0.72, -1.55], [0.72, -1.55], [0.72, -2.33], [-0.72, -2.33]], 0.010, (u, v, w) => [u, ramp(v) + w, v], FINISH.satin);
  for (let i = -3; i <= 3; i++) { const line = [-1.62, -1.86, -2.10, -2.33].map((z) => [z, ramp(z)]); kit.plate([...line, [-2.27, -0.175], [-2.08, -0.245], [-1.62, -0.262]], 0.009, (u, v, w) => [i * 0.232 + w, v, u], FINISH.carbon); }
  for (const x of [0.085]) { kit.add(pipe(0.056, 0.14).rotateX(Math.PI / 2), FINISH.steel, { at: [x, 0.205, -2.235], both: true }); kit.add(ring(0.056, 0.007), FINISH.dark, { at: [x, 0.205, -2.305], both: true }); }

  // Wing: low and wide, on two short legs, with turned-down tips.
  const span = [[-0.86, -0.075, 0.05], [-0.72, 0, 0], [-0.36, 0.006, 0], [0, 0.008, 0], [0.36, 0.006, 0], [0.72, 0, 0], [0.86, -0.075, 0.05]].map(([x, dy, dz]) => ({ at: [x, 0.650 + dy, -1.985 - dz], chord: 0.275 - dz, pitch: 7, thick: 0.12, camber: 0.05 }));
  paint.foil(span, dark, { caps: true });
  for (const x of [0.40]) kit.plate([[-1.93, 0.43], [-2.02, 0.655], [-2.17, 0.672], [-2.13, 0.43]], 0.014, (u, v, w) => [x + w, v, u], FINISH.carbon, { both: true });

  car.mirrors([0.955, 0.500, 0.74], [0.665, 0.420, 0.80], { size: [0.090, 0.040, 0.050], square: 0.5, patch: 'second' });
  fitWiper(car, top, 'screen', { feet: [0], y: 0.315, reach: 0.60, inner: 0.12, from: 33, to: 147 });
  paint.pebble([0.120, 0.050, 0.24], 0.55, dark, { at: [0, 0.742, -0.46] }, 18); kit.pebble([0.098, 0.032, 0.010], 0.5, FINISH.hole, { at: [0, 0.752, -0.242] }, 12);
  car.inside();
  cockpit(kit, { x: 0.31, floor: -0.20, seat: -0.10, dash: 0.62, sill: 0.33, roof: 0.70, width: 0.58, back: -0.68, hoop: -0.52, helmet: FINISH.gold });
  return car;
}

export function livery(ink, { second, third, dark }) {
  const height = heightOf(solid);
  ink.sides((pen) => {
    // Black sill, rising behind the door into the intake.
    const line = [[2.5, -0.175], [0.98, -0.170], [0.55, -0.150], [-0.20, -0.070], [-0.72, 0.12], [-0.84, 0.335]];
    pen.fill([...line, [-0.74, 0.355], [-0.45, 0.255], [-0.44, 0.225], [-0.62, -0.10], [-0.92, -0.15], [-2.5, -0.13], [-2.5, -0.42], [2.5, -0.42]], second);
    pen.line([[0.98, -0.158], [0.55, -0.138], [-0.20, -0.058], [-0.62, 0.075]], 0.012, third);
    pen.text('88', [0.12, 0.115], 0.200, '#f1f0f4', { italic: true }).text('FLUX', [-1.98, 0.20], 0.060, '#f1f0f4', { italic: true }).text('NITRO', [1.93, 0.03], 0.040, '#f1f0f4', { italic: true });
    pen.line([...SIDE.door.path, SIDE.door.path[0]], 0.045, dark, true).line([...SIDE.intake.path, SIDE.intake.path[0]], 0.020, dark, true);
    pen.gap([[0.93, 0.36], [0.86, 0.10], [0.80, -0.135], [-0.20, -0.135], [-0.42, 0.10], [-0.40, 0.44]]).line([[-0.18, 0.30], [-0.31, 0.305]], 0.016, dark);
  });
  ink.top((pen) => {
    pen.line([...ABOVE.deck.path, ABOVE.deck.path[0]], 0.035, dark, true);
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      // A black spine from the screen to the tail, edged in orange.
      pen.fill(m([[0, 0.36], [0.40, 0.33], [0.43, -0.20], [0.385, -0.90], [0.34, -1.70], [0.42, -2.5], [0, -2.5]]), second).line(m([[0.40, 0.33], [0.43, -0.20], [0.385, -0.90], [0.34, -1.70], [0.42, -2.5]]), 0.016, third);
      pen.line(m([...ABOVE.vent.path, ABOVE.vent.path[0]]), 0.022, dark, true);
      pen.gap(m([[0, 2.02], [0.42, 1.93], [0.56, 1.72], [0.60, 1.25], [0.58, 1.02]])).gap(m([[0.52, -0.72], [0.60, -1.2], [0.62, -1.75], [0.45, -1.90], [0, -1.92]]));
      for (let i = 0; i < 4; i++) pen.fill(m([[0.82, 1.56 - i * 0.075], [0.985, 1.53 - i * 0.075], [0.985, 1.50 - i * 0.075], [0.82, 1.53 - i * 0.075]]), dark);
    }
    pen.fill([[-0.66, 0.98], [-0.52, 1.14], [-0.28, 1.235], [0, 1.26], [0.28, 1.235], [0.52, 1.14], [0.66, 0.98], [0.60, 0.80], [-0.60, 0.80]], dark);
    pen.text('88', [0, 1.80], 0.185, '#f1f0f4', { angle: -90, italic: true }).text('88', [0, -0.12], 0.26, '#f1f0f4', { angle: 90, italic: true });
  });
  ink.front((pen) => {
    pen.line([...FRONT.screen.path, FRONT.screen.path[0]], 0.05, dark, true).line([...FRONT.mouth.path, FRONT.mouth.path[0]], 0.016, dark, true);
    for (const s of [1, -1]) for (const k of ['duct', 'lamp']) pen.line([...FRONT[k].path, FRONT[k].path[0]].map(([x, y]) => [x * s, y]), 0.014, dark, true);
    pen.fill([[-1.1, -0.19], [1.1, -0.19], [1.1, -0.42], [-1.1, -0.42]], second).line([[-0.50, -0.052], [0.50, -0.052]], 0.010, third);
  });
  ink.rear((pen) => {
    pen.fill([[-0.92, 0.42], [0.92, 0.42], [0.92, 0.335], [0.84, 0.05], [-0.84, 0.05], [-0.92, 0.335]], dark).fill([[-1.1, 0.02], [1.1, 0.02], [1.1, -0.42], [-1.1, -0.42]], second);
    pen.text('APEX', [0, 0.394], 0.030, '#f1f0f4', { italic: true });
  });
}
