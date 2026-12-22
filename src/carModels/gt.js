import { bell, clamp01, curve, cut, ease, heightOf, hump, join, mix, outline, Skin, tucked } from './clay.js';
import { fine, FINISH } from './kit.js';
import { cockpit, pipe, ring, Shell } from './shell.js';
import { fitWiper } from './wetSkin.js';

// A front-engined GT3 coupe: long bonnet between tall wings, cabin well back,
// box flares, swan-necked wing.
const AXLE = 1.375, ARCH = 0.408;

export const LOOK = { colours: { second: '#f1efe8', third: '#e0a51b', dark: '#0d0e11' }, wheel: 'gt' };

const bonnet = curve([[2.34, 0.05], [2.2, 0.15], [2.0, 0.235], [1.7, 0.31], [1.375, 0.36], [1.0, 0.40], [0.7, 0.43], [0.2, 0.455], [-0.5, 0.47], [-1.1, 0.49], [-1.6, 0.505], [-2.0, 0.515], [-2.3, 0.535]]);
const roof = curve([[0.96, 0.33], [0.78, 0.435], [0.58, 0.545], [0.38, 0.65], [0.2, 0.735], [0.04, 0.795], [-0.12, 0.832], [-0.32, 0.85], [-0.55, 0.846], [-0.8, 0.815], [-1.05, 0.762], [-1.35, 0.683], [-1.65, 0.598], [-1.95, 0.51], [-2.2, 0.43]]);
const belly = tucked(curve([[2.35, -0.25], [1.8, -0.262], [0, -0.265], [-1.7, -0.25], [-2.0, -0.18], [-2.3, -0.08]]), 0.21, [0.66, 0.76], [-1.42, -1.70]);
const flank = curve([[2.3, 0.93], [1.9, 0.955], [1.375, 0.965], [0.8, 0.93], [0.3, 0.912], [-0.3, 0.915], [-0.8, 0.94], [-1.375, 0.985], [-1.9, 0.975], [-2.3, 0.93]]);
const belt = curve([[1.0, 0.66], [0.7, 0.715], [0.3, 0.755], [-0.1, 0.77], [-0.6, 0.765], [-1.0, 0.725], [-1.4, 0.65], [-1.8, 0.56], [-2.2, 0.47]]);

const noseAt = (ax, y) => 2.30 - 0.085 * (ax / 0.92) ** 2 - 0.27 * (ax / 0.98) ** 7 - (y > -0.02 ? 1.1 * (y + 0.02) ** 2 : 0.25 * (y + 0.02) ** 2);

function lower(x, y, z) {
  const ax = Math.abs(x);
  // Wings stand proud of the bonnet and of the rear deck.
  const front = hump(z - 1.42, 0.95), rear = hump(z + 1.45, 1.0);
  const crest = front * 0.115 * ease(0.38, 0.76, ax) + rear * 0.07 * ease(0.46, 0.82, ax);
  const top = y - (bonnet(z) + crest - 0.02 * (ax / 0.9) ** 2 + 0.02 * hump(ax, 0.36) * hump(z - 1.35, 0.8));
  // Flanks: fullest at the waist, leaning in above and tucked in below, with a
  // crease running back from the front arch and up into the haunch.
  const rise = y - 0.16, line = y - (0.235 + 0.035 * ease(1.0, -1.0, z));
  let w = flank(z) - (rise > 0 ? 0.42 : 0.30) * rise * rise;
  w += 0.012 * bell(line - 0.012, 0.03) * ease(1.0, 0.6, z) - 0.022 * bell(line + 0.12, 0.10) * hump(z + 0.05, 1.0);
  // Box flares round the wheels.
  for (const [hub, out] of [[AXLE, 0.110], [-AXLE, 0.094]]) {
    const d = Math.hypot(z - hub, y * 1.02), a = (z - hub) / Math.max(d, 0.01);
    w += out * (1 - ease(0.47, 0.66, d)) * (y > 0 ? 1 : 1 - 0.55 * a * a * clamp01(-y / 0.25));
  }
  // Tail: a sharp lip over a panel that leans in, and a bumper below it.
  const tail = -(2.27 - 0.05 * (ax / 0.92) ** 2 - 0.13 * (ax / 0.98) ** 8 - 0.075 * hump(y - 0.24, 0.24) + 0.02 * ease(0.40, 0.50, y)) - z;
  return { shell: cut(top, ax - w, mix(0.14, 0.09, front)), nose: z - noseAt(ax, y), tail };
}

function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.30 * ease(0.1, 0.6, z) - 0.10 * ease(-0.7, -1.3, z), h = y - 0.46;
  const top = (y - (roof(z + wrap * ax * ax) - 0.05 * ax * ax)) * 0.88, side = ax - (belt(z) - 0.40 * h - 0.45 * h * h * Math.sign(h));
  return Math.max(cut(top, side * 0.92, 0.075), 0.36 - y);
}

const solid = (x, y, z) => {
  const { shell, nose, tail } = lower(x, y, z);
  return cut(cut(cut(join(shell, cabin(x, y, z), mix(0.05, 0.16, ease(-0.7, -1.5, z))), nose, 0.13), tail, 0.035), belly(x, z) - y, 0.03);
};

// ---------- Outlines: [across, up] ----------
const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.47, 0.497, 0.02], ...under(0.40, -0.35, 6, 0.092), [-0.355, 0.497, 0.02]]),
  quarter: outline([[-0.41, 0.497, 0.02], ...under(-0.41, -0.86, 4, 0.092), [-1.09, 0.60, 0.05], [-1.02, 0.52, 0.05]]),
  gill: outline([[0.915, 0.20, 0.02], [0.80, 0.205, 0.02], [0.71, -0.15, 0.03], [0.90, -0.15, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.675, 0.475, 0.05], [0.675, 0.475, 0.05], [0.525, 0.785, 0.06], [-0.525, 0.785, 0.06]]),
  mouth: outline([[-0.42, 0.04, 0.05], [0.42, 0.04, 0.05], [0.54, -0.215, 0.05], [-0.54, -0.215, 0.05]]),
  duct: outline([[0.63, -0.035, 0.03], [0.855, -0.005, 0.04], [0.87, -0.205, 0.04], [0.665, -0.21, 0.03]]),
  lamp: outline([[0.49, 0.125, 0.03], [0.62, 0.225, 0.06], [0.82, 0.315, 0.05], [0.90, 0.275, 0.04], [0.875, 0.175, 0.05], [0.70, 0.11, 0.05]]),
  led: outline([[0.55, 0.137, 0.01], [0.70, 0.128, 0.05], [0.855, 0.186, 0.04], [0.878, 0.262, 0.03], [0.862, 0.265, 0.01], [0.835, 0.198, 0.04], [0.70, 0.147, 0.05], [0.56, 0.152, 0.01]]),
};
const ABOVE = {
  rearScreen: outline([[-0.50, -0.70, 0.05], [0.50, -0.70, 0.05], [0.44, -1.50, 0.08], [-0.44, -1.50, 0.08]]),
  vent: outline([[0.15, 1.33, 0.03], [0.47, 1.28, 0.05], [0.44, 1.02, 0.05], [0.19, 1.05, 0.03]]),
};
const REAR = {
  lamp: outline([[0.43, 0.345, 0.012], [0.86, 0.365, 0.03], [0.90, 0.30, 0.03], [0.45, 0.285, 0.012]]),
  led: outline([[0.46, 0.328, 0.006], [0.85, 0.347, 0.02], [0.866, 0.327, 0.01], [0.47, 0.308, 0.006]]),
  mesh: outline([[-0.60, 0.13, 0.03], [0.60, 0.13, 0.03], [0.70, -0.045, 0.04], [-0.70, -0.045, 0.04]]),
};

export function build() {
  const body = new Skin(solid, { core: { x: 0.35, y0: 0.0, y1: 0.05, z0: -1.75, z1: 1.75 }, box: { x: 1.35, y0: -0.6, y1: 1.05, z0: -2.7, z1: 2.7 } });
  // The cabin is worked from a core well below the bonnet and as wide as the
  // screen, so that no ray grazes the wings.
  const top = new Skin(solid, { core: { x: 0.42, y0: 0.26, y1: 0.30, z0: -1.55, z1: 0.84 }, box: { x: 1.0, y0: 0.26, y1: 1.1, z0: -2.1, z1: 1.2 }, cells: [6, 6, 26] });
  const over = (x, y, z) => cabin(x, y, z) - lower(x, y, z).shell;
  body.carve(null, over).smooth(); top.carve(null, (x, y, z) => -over(x, y, z)).smooth();
  const arch = (hub) => (x, y, z) => (x > 0.72 ? Math.hypot(z - hub, Math.max(y, 0) + Math.min(y, 0) * 0.6) - ARCH : 1);
  for (const hub of [AXLE, -AXLE]) body.carve(null, arch(hub), { fine: 0.025 });
  belly.open(body);

  const from = { front: (o) => (x, y, z) => (z > 1.2 ? o.distance(x, y) : 1), rear: (o) => (x, y, z) => (z < -1.9 ? o.distance(x, y) : 1), side: (o) => (x, y, z) => (x > 0.45 ? o.distance(z, y) : 1), above: (o) => (x, y, z) => (y > 0.2 ? o.distance(x, z) : 1) };
  for (const name of ['door', 'quarter']) top.carve('side', from.side(SIDE[name]));
  top.carve('screen', (x, y, z) => (z > -0.2 ? FRONT.screen.distance(x, y) : 1));
  top.carve('banner', (x, y) => 0.722 + 0.03 * x * x - y, { from: 'screen' });
  top.carve('back', from.above(ABOVE.rearScreen));
  body.carve('mouth', from.front(FRONT.mouth)).carve('duct', from.front(FRONT.duct)).carve('lamp', from.front(FRONT.lamp)).carve('led', from.front(FRONT.led), { from: 'lamp', fine: 0.012 });
  body.carve('gill', from.side(SIDE.gill)).carve('vent', from.above(ABOVE.vent));
  body.carve('tailLamp', from.rear(REAR.lamp)).carve('tailLed', from.rear(REAR.led), { from: 'tailLamp', fine: 0.012 }).carve('mesh', from.rear(REAR.mesh));

  const car = new Shell(), { kit } = car;
  car.painted(body).painted(top).painted(top, 'banner');
  car.glazed(top, 'screen', 0.42).glazed(top, 'side', 0.52).glazed(top, 'back', 0.40);
  car.pocket(body, 'mouth', 0.10).pocket(body, 'duct', 0.09).pocket(body, 'gill', 0.10).pocket(body, 'vent', 0.045).pocket(body, 'mesh', 0.05);
  car.lamp(body, 'lamp', ['led'], { depth: 0.07, sink: 0.03 }).lamp(body, 'tailLamp', ['tailLed'], { kind: 'tail', depth: 0.04, sink: 0.016, tint: 0.5 });
  for (const rim of body.rims('skin')) for (const hub of [AXLE, -AXLE]) {
    const on = rim.filter((v) => Math.abs(arch(hub)(...body.at[v])) < 0.002);
    if (on.length > 6) car.lip(on, body, 0.05);
  }
  for (const hub of [AXLE, -AXLE]) car.well(hub, solid, { outer: 0.97, inner: 0.60, radius: 0.425, to: hub > 0 ? -0.12 : 0.04 });
  car.belly(body);
  car.shines('head', [0.72, 0.19, 2.06], 0.06).shines('tail', [0.66, 0.325, -2.2], 0.07);
  for (const x of [0.655, 0.765]) car.round('head', [x, 0.193 + (x - 0.655) * 0.35, 2.015 - (x - 0.655) * 0.75], 0.036, { turn: [-0.15, 0.25, 0], bulb: 0.42, dome: 0.5 });

  // Grille bars, splitter, dive planes, skirts.
  for (let i = 0; i < 4; i++) { const y = -0.005 - i * 0.052, half = 0.44 + (0.04 - y) * 0.45; kit.tube(Array.from({ length: 7 }, (_, k) => { const x = mix(-half, half, k / 6); return [x, y, noseAt(Math.abs(x), y) - 0.035]; }), 0.0065, fine(FINISH.dark, 13), { sides: 5 }); }
  const lead = Array.from({ length: 15 }, (_, i) => { const x = mix(-1.0, 1.0, i / 14); return [x, noseAt(Math.min(Math.abs(x), 0.97), -0.1) + 0.075 - 0.05 * Math.abs(x) ** 6]; });
  kit.plate([...lead, [0.95, 1.80], [-0.95, 1.80]], 0.012, (u, v, w) => [u, -0.278 + w, v], FINISH.satin);
  for (const [y, z] of [[-0.10, 2.02], [0.045, 1.96]]) kit.plate([[0, 0], [0.095, -0.05], [0.10, -0.24], [0, -0.25]], 0.007, (u, v, w) => [0.90 + u + (v < -0.1 ? 0.045 : 0), y + w - v * 0.32, z + v], FINISH.carbon, { both: true });
  kit.plate([[0.80, 0.93], [1.015, 0.90], [0.985, 0.0], [1.02, -0.90], [0.80, -0.93]], 0.014, (u, v, w) => [u, -0.27 + w, v], FINISH.satin, { both: true });
  // Louvres in the bonnet vents, a vane in the side vents.
  for (let i = 0; i < 4; i++) kit.box([0.27, 0.006, 0.055], FINISH.carbon, { at: [0.315, 0.394 + (1.1 - i * 0.075) * -0.02 + 0.016, 1.275 - i * 0.072], turn: [0.45, 0, 0], both: true });
  kit.box([0.075, 0.33, 0.010], FINISH.carbon, { at: [0.885, 0.03, 0.835], turn: [0.24, 0.35, 0], both: true });
  for (const z of [0.60, 0.50]) kit.add(pipe(0.036, 0.10), FINISH.steel, { at: [0.95, -0.212, z], turn: [0, 0, Math.PI / 2], both: true });

  // Diffuser and its strakes, tow eyes, rain light.
  const ramp = (z) => -0.268 + 0.175 * ease(-1.58, -2.50, z);
  kit.plate([[-0.66, -1.58], [0.66, -1.58], [0.66, -2.345], [-0.66, -2.345]], 0.01, (u, v, w) => [u, ramp(v) + w, v], FINISH.satin);
  for (let i = -3; i <= 3; i++) {
    const path = [-1.66, -1.84, -2.02, -2.20, -2.345].map((z) => [z, ramp(z)]);
    kit.plate([...path, [-2.30, -0.215], [-2.12, -0.262], [-1.66, -0.274]], 0.009, (u, v, w) => [i * 0.217 + w, v, u], FINISH.carbon);
  }
  kit.add(ring(0.032, 0.008), FINISH.red, { at: [0.52, -0.02, -2.27], turn: [0, 0, 0] });
  kit.add(ring(0.032, 0.008), FINISH.red, { at: [-0.62, -0.13, 2.21] });
  kit.box([0.10, 0.035, 0.012], FINISH.red, { at: [0, 0.215, -2.215] });
  for (let i = 0; i < 9; i++) kit.box([1.28 - i * 0.004, 0.004, 0.006], fine(FINISH.dark, 4), { at: [0, -0.035 + i * 0.019, -2.235] });

  // Wing on swan necks.
  const span = (chord, y, z, pitch) => [-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * 0.925, y, z], chord, pitch, thick: 0.13, camber: 0.06 }));
  car.wing(span(0.29, 0.785, -1.99, 7));
  kit.foil(span(0.095, 0.832, -2.262, 26), FINISH.carbon, { points: 6 });
  car.endPlates([[-1.93, 0.86], [-2.03, 0.93], [-2.40, 0.945], [-2.41, 0.67], [-2.10, 0.665]], 0.93);
  kit.plate([[-1.80, 0.50], [-1.96, 0.905], [-2.08, 0.915], [-2.19, 0.865], [-2.19, 0.815], [-2.07, 0.86], [-2.0, 0.845], [-1.95, 0.70], [-1.98, 0.50]], 0.012, (u, v, w) => [0.31 + w, v, u], FINISH.carbon, { both: true });

  // Mirrors, wiper, aerial, bonnet pins, roof vent.
  car.mirrors([0.975, 0.57, 0.40], [0.74, 0.495, 0.44], { turn: [0, -0.12, 0.06] });
  fitWiper(car, top, 'screen', { feet: [0], y: 0.455, reach: 0.56, inner: 0.10, from: 12, to: 168 });
  kit.rod(0.004, 0.20, FINISH.black, { at: [0.0, 0.93, -0.62], turn: [-0.35, 0, 0] }, 5);
  kit.box([0.20, 0.035, 0.16], FINISH.carbon, { at: [0, 0.852, -0.12], turn: [0.06, 0, 0] });
  car.inside();
  cockpit(kit, { x: 0.33, band: FINISH.red });
  return car;
}

export function livery(ink, { second, third, dark }) {
  const height = heightOf(solid);
  ink.slash(0.18, 0.09, second, { height }); ink.slash(-0.02, -0.62, second, { height }); ink.slash(-0.68, -0.735, dark, { height });
  ink.sides((pen) => {
    pen.fill([[2.5, -0.42], [-2.5, -0.42], [-2.5, -0.02], [-1.8, -0.10], [-1.6, -0.20], [0.95, -0.185], [2.5, -0.20]], dark);
    pen.fill([[0.40, -0.12], [-0.06, -0.12], [-0.06, 0.225], [0.40, 0.225]], '#f4f3ee').text('17', [0.17, 0.055], 0.215, '#101014', { squeeze: 0.86 });
    pen.text('VELOCE', [-0.615, -0.01], 0.060, '#b5121b', { italic: true }).text('APEX', [1.99, 0.02], 0.055, '#f4f3ee', { italic: true });
    pen.text('NITRO', [0.17, 0.275], 0.036, '#f4f3ee', { italic: true }).text('TORQUE', [1.33, 0.448], 0.034, '#f4f3ee', { italic: true });
    for (const o of [SIDE.door, SIDE.quarter]) pen.line([...o.path, o.path[0]], 0.05, dark, true);
    pen.fill([[-0.33, 0.49], [-0.33, 0.77], [-0.43, 0.77], [-0.43, 0.49]], dark);
    pen.gap([[0.66, 0.44], [0.60, 0.20], [0.60, -0.19], [-0.36, -0.19], [-0.47, 0.10], [-0.44, 0.46]]);
    pen.gap([[1.78, 0.10], [1.95, 0.12], [2.2, 0.05]]).gap([[-1.80, 0.20], [-2.3, 0.19]]);
    pen.line([[-0.27, 0.30], [-0.40, 0.305]], 0.022, dark).disc([-1.34, 0.46], 0.042, '#1a1b1e', 'rgba(255,255,255,0.35)');
    pen.line([...SIDE.gill.path, SIDE.gill.path[0]], 0.02, dark, true);
  });
  ink.top((pen) => {
    pen.line([...ABOVE.rearScreen.path, ABOVE.rearScreen.path[0]], 0.055, dark, true);
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      pen.fill(m([[0.0, 2.4], [0.13, 2.4], [0.13, 0.7], [0.0, 0.7]]), second).fill(m([[0.165, 2.4], [0.19, 2.4], [0.19, 0.7], [0.165, 0.7]]), second);
      pen.fill(m([[0.0, 0.10], [0.13, 0.10], [0.13, -0.68], [0.0, -0.68]]), second).fill(m([[0.165, 0.10], [0.19, 0.10], [0.19, -0.68], [0.165, -0.68]]), second);
      pen.line(m([...ABOVE.vent.path, ABOVE.vent.path[0]]), 0.022, dark, true);
      pen.gap(m([[0.0, 2.02], [0.40, 1.98], [0.60, 1.78], [0.665, 1.2], [0.70, 0.74]])).gap(m([[0.0, -1.62], [0.50, -1.60], [0.62, -1.75], [0.66, -2.16]]));
      for (let i = 0; i < 4; i++) pen.fill(m([[0.80, 1.55 - i * 0.075], [0.985, 1.52 - i * 0.075], [0.985, 1.49 - i * 0.075], [0.80, 1.52 - i * 0.075]]), dark);
      pen.disc([0.52 * s, 1.86], 0.016, '#b9bcc0').disc([0.60 * s, 0.86], 0.016, '#b9bcc0');
    }
    // Scuttle and wiper well, and the strip across the top of the screen.
    pen.fill([[-0.71, 0.62], [-0.70, 0.76], [-0.58, 0.88], [-0.30, 0.955], [0, 0.975], [0.30, 0.955], [0.58, 0.88], [0.70, 0.76], [0.71, 0.62]], dark).fill([[-0.60, 0.275], [0.60, 0.275], [0.56, 0.055], [-0.56, 0.055]], dark);
    pen.text('VORTEX', [0, 0.165], 0.062, '#f4f3ee', { angle: -90, italic: true });
    pen.fill([[-0.24, -0.16], [0.24, -0.16], [0.24, -0.60], [-0.24, -0.60]], '#f4f3ee').text('17', [0, -0.38], 0.28, '#101014', { angle: 90, squeeze: 0.9 });
    pen.fill([[0.27, 1.72], [0.60, 1.72], [0.60, 1.45], [0.27, 1.45]], '#f4f3ee').text('17', [0.435, 1.585], 0.17, '#101014', { angle: -90, squeeze: 0.9 });
    pen.text('VELOCE', [0, -1.86], 0.11, '#f4f3ee', { angle: 90, italic: true });
  });
  ink.front((pen) => {
    pen.fill([[-0.66, 0.60], [0.66, 0.60], [0.70, 0.40], [-0.70, 0.40]], dark);
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, y]) => [x * s, y]);
      pen.fill(m([[0.0, 0.40], [0.13, 0.40], [0.13, 0.045], [0.0, 0.045]]), second).fill(m([[0.165, 0.40], [0.19, 0.40], [0.19, 0.045], [0.165, 0.045]]), second);
      for (const k of ['duct', 'lamp']) pen.line(m([...FRONT[k].path, FRONT[k].path[0]]), 0.014, dark, true);
      pen.fill(m([[0, -0.21], [1.1, -0.20], [1.1, -0.42], [0, -0.42]]), dark);
    }
    pen.line([...FRONT.mouth.path, FRONT.mouth.path[0]], 0.022, dark, true);
  });
  ink.rear((pen) => {
    pen.fill([[-0.90, 0.40], [0.90, 0.40], [0.92, 0.255], [-0.92, 0.255]], dark).fill([[-0.78, 0.15], [0.78, 0.15], [0.90, -0.02], [1.1, -0.04], [1.1, -0.42], [-1.1, -0.42], [-1.1, -0.04], [-0.90, -0.02]], dark);
    pen.text('TORQUE', [0, 0.327], 0.052, '#f4f3ee', { italic: true });
    pen.fill([[-0.42, 0.232], [-0.62, 0.232], [-0.62, 0.165], [-0.42, 0.165]], '#f4f3ee').text('17', [-0.52, 0.199], 0.045, '#101014');
  });
  ink.patch('wing', (g, w, h) => { g.fillStyle = dark; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#f4f3ee'; g.font = 'italic 900 70px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V E L O C E', 0, 4); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = second; g.fillRect(0, 0, w, h); g.fillStyle = '#101014'; g.font = '900 92px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('17', w / 2, h / 2 + 4); });
}
