import { clamp01, curve, cut, ease, frontOf, heightOf, hump, join, LAP, mix, outline, Skin } from './clay.js';
import { fine, FINISH, mesh } from './kit.js';
import { patchUv } from './livery.js';
import { cockpit, exhaust, LENS, pipe, ring, Shell, slats } from './shell.js';
import { fitWiper } from './wetSkin.js';

// A rally hatchback: short, tall and square, on fat bolted-on arches, with a
// lamp pod on the nose and a wing over the back window.
const AXLE = 1.25, ARCH = 0.425;

export const LOOK = { colours: { second: '#f3f2ec', third: '#f0c21c', dark: '#0e0f12' }, wheel: 'rally', lift: 0.04 };

const bonnet = curve([[2.02, 0.17], [1.9, 0.27], [1.7, 0.345], [1.4, 0.40], [1.0, 0.445], [0.7, 0.475], [0.2, 0.50], [-0.6, 0.515], [-1.3, 0.525], [-1.95, 0.53]]);
const roof = curve([[1.02, 0.42], [0.86, 0.515], [0.66, 0.645], [0.46, 0.765], [0.27, 0.868], [0.10, 0.930], [-0.10, 0.962], [-0.45, 0.972], [-0.9, 0.955], [-1.3, 0.922], [-1.7, 0.875]]);
const floor = curve([[2.05, -0.17], [1.5, -0.20], [0, -0.205], [-1.4, -0.19], [-1.7, -0.12], [-1.95, -0.06]]);
const flank = curve([[2.0, 0.80], [1.6, 0.845], [1.2, 0.862], [0.5, 0.865], [-0.4, 0.865], [-1.2, 0.860], [-1.6, 0.845], [-1.95, 0.80]]);
const belt = curve([[1.0, 0.70], [0.7, 0.755], [0.2, 0.780], [-0.4, 0.785], [-1.0, 0.770], [-1.5, 0.745], [-1.95, 0.70]]);
const noseAt = (ax, y) => 1.99 - 0.10 * (ax / 0.86) ** 2 - 0.20 * (ax / 0.9) ** 8 - (y > 0.02 ? 0.95 * (y - 0.02) ** 2 : 0.18 * (y - 0.02) ** 2);

function lower(x, y, z) {
  const ax = Math.abs(x);
  const top = y - (bonnet(z) - 0.035 * (ax / 0.8) ** 2 + 0.014 * hump(ax - 0.52, 0.12) * ease(0.7, 1.0, z) * ease(2.0, 1.6, z));
  const rise = y - 0.18, crease = y - 0.30;
  let w = flank(z) - (rise > 0 ? 0.30 : 0.20) * rise * rise - 0.016 * Math.exp(-((crease + 0.075) ** 2) / 0.0028) * hump(z + 0.1, 1.4);
  w -= 0.022 * Math.exp(-((y + 0.03) ** 2) / 0.006) * hump(z, 0.75);
  let shell = cut(top, ax - w, 0.075);
  // Arches as they are fitted: a drum round each wheel, flat-faced, blended in.
  for (const hub of [AXLE, -AXLE]) {
    const dz = z - hub, d = Math.hypot(dz, Math.max(y, -0.05) * 1.0) - 0.545, face = ax - (1.012 - 0.10 * clamp01((y - 0.2) / 0.35) ** 2 - 0.02 * (dz / 0.5) ** 2);
    shell = join(shell, cut(cut(d, face, 0.045), 0.55 - ax, 0.02), 0.055);
  }
  const tail = -(1.955 - 0.06 * (ax / 0.86) ** 2 - 0.14 * (ax / 0.9) ** 8 - 0.05 * hump(y - 0.30, 0.22)) - z;
  return { shell, nose: z - noseAt(ax, y), tail };
}
function cabin(x, y, z) {
  const ax = Math.abs(x), wrap = 0.20 * ease(0.1, 0.6, z), h = y - 0.50;
  const top = (y - (roof(z + wrap * ax * ax) - 0.045 * ax * ax)) * 0.9, side = ax - (belt(z) - 0.30 * h - 0.30 * h * h * Math.sign(h));
  const back = -(z + 1.60 + (0.90 - y) * 0.62 - 0.14 * ax ** 3);
  return Math.max(cut(cut(top, side * 0.95, 0.075), back * 0.85, 0.05), 0.40 - y);
}
const solid = (x, y, z) => { const { shell, nose, tail } = lower(x, y, z); return cut(cut(cut(join(shell, cabin(x, y, z), 0.045), nose, 0.09), tail, 0.05), floor(z) - y, 0.03); };

const under = (from, to, n, gap) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(from, to, i / n); return [z, roof(z) - gap]; });
const SIDE = {
  door: outline([[0.62, 0.545, 0.02], ...under(0.53, -0.32, 7, 0.082), [-0.335, 0.545, 0.02]]),
  quarter: outline([[-0.395, 0.545, 0.02], ...under(-0.395, -1.02, 3, 0.082), [-1.16, 0.77, 0.05], [-1.22, 0.60, 0.05], [-1.16, 0.545, 0.03]]),
};
const FRONT = {
  screen: outline([[-0.665, 0.52, 0.05], [0.665, 0.52, 0.05], [0.555, 0.905, 0.06], [-0.555, 0.905, 0.06]]),
  grille: outline([[-0.40, 0.255, 0.02], [0.40, 0.255, 0.02], [0.42, 0.175, 0.02], [-0.42, 0.175, 0.02]]),
  mouth: outline([[-0.50, 0.075, 0.04], [0.50, 0.075, 0.04], [0.58, -0.135, 0.05], [-0.58, -0.135, 0.05]]),
  duct: outline([[0.645, 0.055, 0.03], [0.80, 0.075, 0.04], [0.80, -0.125, 0.04], [0.685, -0.13, 0.03]]),
  lamp: outline([[0.455, 0.175, 0.03], [0.475, 0.275, 0.04], [0.72, 0.345, 0.06], [0.83, 0.325, 0.05], [0.815, 0.19, 0.05], [0.66, 0.155, 0.05]]),
};
const REAR = {
  glass: outline([[-0.56, 0.615, 0.06], [0.56, 0.615, 0.06], [0.50, 0.855, 0.05], [-0.50, 0.855, 0.05]]),
  lamp: outline([[0.62, 0.30, 0.03], [0.80, 0.305, 0.04], [0.785, 0.545, 0.05], [0.665, 0.545, 0.03]]),
  led: [[0.638, 0.318], [0.670, 0.475], [0.768, 0.475], [0.783, 0.322]],
  mesh: outline([[-0.52, 0.02, 0.03], [0.52, 0.02, 0.03], [0.56, -0.07, 0.03], [-0.56, -0.07, 0.03]]),
};
const VENT = outline([[0.16, 1.30, 0.03], [0.46, 1.26, 0.04], [0.44, 1.02, 0.04], [0.18, 1.04, 0.03]]);

export function build() {
  const body = new Skin(solid, { core: { x: 0.35, y0: 0.05, y1: 0.12, z0: -1.5, z1: 1.45 }, box: { x: 1.35, y0: -0.55, y1: 1.0, z0: -2.35, z1: 2.4 }, cells: [7, 9, 40] });
  const top = new Skin(solid, { core: { x: 0.45, y0: 0.28, y1: 0.33, z0: -1.45, z1: 0.90 }, box: { x: 1.05, y0: 0.28, y1: 1.3, z0: -2.2, z1: 1.35 }, cells: [6, 8, 26] });
  const over = (x, y, z) => cabin(x, y, z) - lower(x, y, z).shell;
  body.carve(null, (x, y, z) => over(x, y, z) + LAP).smooth(); top.carve(null, (x, y, z) => LAP - over(x, y, z)).smooth();
  const arch = (hub) => (x, y, z) => (x > 0.70 ? Math.hypot(z - hub, Math.max(y, 0) + Math.min(y, 0) * 0.5) - ARCH : 1);
  for (const hub of [AXLE, -AXLE]) body.carve(null, arch(hub), { fine: 0.025 });
  body.carve(null, (x, y, z) => y - floor(z) - 0.004, { fine: 0.05 });

  const front = (o) => (x, y, z) => (z > 1.1 ? o.distance(x, y) : 1), rear = (o) => (x, y, z) => (z < -1.5 ? o.distance(x, y) : 1);
  for (const name of ['door', 'quarter']) top.carve('side', (x, y, z) => (x > 0.45 ? SIDE[name].distance(z, y) : 1));
  top.carve('screen', (x, y, z) => (z > -0.1 ? FRONT.screen.distance(x, y) : 1)).carve('back', rear(REAR.glass));
  body.carve('grille', front(FRONT.grille)).carve('mouth', front(FRONT.mouth)).carve('duct', front(FRONT.duct)).carve('lamp', front(FRONT.lamp));
  body.carve('vent', (x, y, z) => (y > 0.2 ? VENT.distance(x, z) : 1)).carve('tailLamp', rear(REAR.lamp)).carve('mesh', rear(REAR.mesh));

  const car = new Shell(), { kit } = car;
  car.painted(body).painted(top).glazed(top, 'screen', 0.34).glazed(top, 'side', 0.55).glazed(top, 'back', 0.42);
  car.pocket(body, 'grille', 0.05).pocket(body, 'mouth', 0.09).pocket(body, 'duct', 0.07).pocket(body, 'vent', 0.045).pocket(body, 'mesh', 0.05);
  const back = frontOf((x, y, z) => solid(x, y, -z));
  car.lamp(body, 'lamp', { depth: 0.075 }).lamp(body, 'tailLamp', { depth: 0.04, tint: 0.22 }).shiner('tail', REAR.led, back, { lens: LENS.block, sink: 0.012, steps: 8 });
  for (const rim of body.rims('skin')) for (const hub of [AXLE, -AXLE]) { const on = rim.filter((v) => Math.abs(arch(hub)(...body.at[v])) < 0.002); if (on.length > 6) car.lip(on, body, 0.05); }
  for (const hub of [AXLE, -AXLE]) car.well(hub, solid, { outer: 0.98, inner: 0.56, radius: 0.445 });
  car.round('head', [0.595, 0.245, 1.785], 0.060, { turn: [-0.08, 0.14, 0], bulb: 0.45, dome: 0.4 }).round('head', [0.735, 0.262, 1.700], 0.048, { turn: [-0.08, 0.35, 0], bulb: 0.45, dome: 0.4 });
  car.shines('head', [0.66, 0.25, 1.80], 0.07).shines('tail', [0.71, 0.40, -1.86], 0.07);

  for (let i = 0; i < 3; i++) { const y = 0.045 - i * 0.062; kit.tube(Array.from({ length: 7 }, (_, k) => { const x = mix(-0.53, 0.53, k / 6); return [x, y, noseAt(Math.abs(x), y) - 0.035]; }), 0.0065, fine(FINISH.dark, 13), { sides: 5 }); }
  for (let i = 0; i < 2; i++) { const y = 0.232 - i * 0.034; kit.tube(Array.from({ length: 7 }, (_, k) => { const x = mix(-0.40, 0.40, k / 6); return [x, y, noseAt(Math.abs(x), y) - 0.025]; }), 0.005, fine(FINISH.dark, 10), { sides: 5 }); }
  // Pod of four lamps on the nose.
  for (const [x, z] of [[0.115, 2.005], [0.345, 1.985]]) {
    car.round('head', [x, 0.345, z], 0.092, { turn: [-0.04, x * 0.2, 0], bulb: 0.36, dome: 0.28, tint: 0.10, bowl: FINISH.alloy });
    kit.add(pipe(0.098, 0.11).rotateX(Math.PI / 2), FINISH.black, { at: [x, 0.345, z - 0.055], turn: [-0.04, x * 0.2, 0], both: true });
    kit.ball(0.097, FINISH.black, { at: [x, 0.345, z - 0.10], scale: [1, 1, 0.55], both: true }, 12);
  }
  kit.tube([[-0.46, 0.27, 1.90], [0.46, 0.27, 1.90]], 0.016, FINISH.black, { sides: 6, straight: true });
  // Skid plate, sills, mudflaps, scoop, louvres.
  kit.plate([[-0.62, 1.93], [0.62, 1.93], [0.56, 1.25], [-0.56, 1.25]], 0.012, (u, v, w) => [u, -0.215 + w + (v - 1.25) * 0.075, v], FINISH.alloy);
  kit.plate([[0.72, 0.80], [0.90, 0.77], [0.90, -0.77], [0.72, -0.80]], 0.02, (u, v, w) => [u, -0.215 + w, v], FINISH.satin, { both: true });
  for (const [z, h] of [[AXLE - 0.47, 0.17], [-AXLE - 0.47, 0.19]]) {
    // Flaps of coloured plastic hung from a bar, cut round at the bottom.
    const y0 = -0.150, flap = outline([[0.755, y0], [0.995, y0], [1.0, y0 - h, 0.045], [0.75, y0 - h, 0.045]]).path;
    car.paint.plate(flap, 0.006, (u, v, w) => [u, v, z + (v - y0) * 0.14 + w], () => ({ uv: patchUv('third') }), { both: true });
    kit.box([0.25, 0.024, 0.014], FINISH.dark, { at: [0.875, y0 - 0.006, z], both: true });
  }
  kit.pebble([0.17, 0.045, 0.17], 0.5, FINISH.black, { at: [0, 0.965, -0.02], turn: [0.10, 0, 0] }, 18);
  kit.box([0.26, 0.045, 0.02], FINISH.hole, { at: [0, 0.978, 0.135], turn: [0.10, 0, 0] });
  slats(kit, VENT, heightOf(solid), [1.24, 1.182, 1.124, 1.066]);
  // Wing over the back window.
  const span = [-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * 0.70, 1.045, -1.50], chord: 0.30, pitch: 6, thick: 0.12, camber: 0.05 }));
  car.wing(span);
  kit.foil(span.map((q) => ({ ...q, at: [q.at[0], 1.085, -1.785], chord: 0.09, pitch: 24 })), FINISH.carbon, { points: 6 });
  car.endPlates([[-1.38, 0.86], [-1.45, 1.06], [-1.86, 1.12], [-1.88, 0.98], [-1.66, 0.83]], 0.705);
  for (const s of [0.25]) kit.plate([[-1.44, 0.89], [-1.52, 1.04], [-1.68, 1.03], [-1.66, 0.86]], 0.012, (u, v, w) => [s + w, v, u], FINISH.carbon, { both: true });

  car.mirrors([0.915, 0.60, 0.50], [0.77, 0.545, 0.53], { solid, size: [0.085, 0.065, 0.055], square: 0.5 });
  fitWiper(car, top, 'screen', { feet: [0.50, -0.04], y: 0.500, reach: 0.56, inner: 0.12, from: 173, to: 84 });
  kit.rod(0.004, 0.34, FINISH.black, { at: [0.0, 1.11, -1.15], turn: [-0.6, 0, 0] }, 5);
  // Tow eyes, half out of the bumpers.
  for (const at of [[0.44, 0.075, -1.945], [-0.62, -0.10, 1.935]]) kit.add(ring(0.030, 0.007), FINISH.yellow, { at, turn: [0, Math.PI / 2, 0] });
  exhaust(kit, 0.048, 0.16, { at: [0.34, -0.11, -2.0] });
  kit.plate([[-0.62, -1.45], [0.62, -1.45], [0.58, -1.94], [-0.58, -1.94]], 0.01, (u, v, w) => [u, -0.205 + 0.085 * ease(-1.45, -2.0, v) + w, v], FINISH.satin);
  kit.plate(REAR.mesh.path, 0.002, (u, v, w) => [u, v, 0.022 - back(Math.abs(u), v) + w], mesh(FINISH.dark, 17));
  car.inside();
  cockpit(kit, { x: 0.33, floor: -0.12, seat: -0.35, dash: 0.50, sill: 0.47, roof: 0.92, width: 0.64, back: -1.30, hoop: -0.62 });
  return car;
}

export function livery(ink, { base, second, third, dark }) {
  const wrap = { height: heightOf(solid), lean: 0.62 };
  ink.slash(0.60, 0.50, third, wrap); ink.slash(0.44, -0.38, second, wrap); ink.slash(-0.44, -0.54, third, wrap);
  ink.sides((pen) => {
    pen.fill([[2.5, -0.42], [-2.5, -0.42], [-2.5, -0.06], [-1.75, -0.12], [2.5, -0.135]], dark);
    pen.text('9', [0.11, 0.17], 0.36, dark, { squeeze: 0.95 });
    pen.text('AERO', [-0.40, 0.19], 0.108, base, { italic: true });
    pen.text('VORTEX', [-0.40, 0.075], 0.044, base, { italic: true }).text('FLUX', [1.28, 0.462], 0.044, second, { italic: true });
    for (const o of [SIDE.door, SIDE.quarter]) pen.line([...o.path, o.path[0]], 0.05, dark, true);
    pen.fill([[-0.31, 0.53], [-0.31, 0.90], [-0.42, 0.90], [-0.42, 0.53]], dark);
    pen.gap([[0.74, 0.47], [0.69, 0.25], [0.69, -0.145], [-0.36, -0.145], [-0.39, 0.12], [-0.365, 0.52]]);
    pen.line([[-0.21, 0.42], [-0.32, 0.42]], 0.024, dark).disc([-1.24, 0.512], 0.042, '#1a1b1e', 'rgba(255,255,255,0.3)');
  });
  ink.top((pen) => {
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      pen.line(m([...VENT.path, VENT.path[0]]), 0.022, dark, true);
      pen.gap(m([[0.0, 1.86], [0.44, 1.82], [0.60, 1.62], [0.67, 1.1], [0.70, 0.86]]));
      for (let i = 0; i < 3; i++) pen.fill(m([[0.74, 1.42 - i * 0.08], [0.92, 1.40 - i * 0.08], [0.92, 1.365 - i * 0.08], [0.74, 1.385 - i * 0.08]]), dark);
      pen.disc([0.45 * s, 1.72], 0.016, '#b9bcc0');
      // The nose wears the second colour.
      pen.fill(m([[0, 2.3], [1.1, 2.3], [1.1, 1.62], [0.7, 1.70], [0, 1.52]]), second).line(m([[1.1, 1.57], [0.7, 1.65], [0, 1.47]]), 0.05, third);
    }
    pen.fill([[-0.76, 0.70], [-0.74, 0.82], [-0.58, 0.90], [-0.30, 0.945], [0, 0.955], [0.30, 0.945], [0.58, 0.90], [0.74, 0.82], [0.76, 0.70]], dark).fill([[-0.62, 0.30], [0.62, 0.30], [0.60, 0.12], [-0.60, 0.12]], dark);
    pen.text('AERO', [0, 0.215], 0.075, second, { angle: -90, italic: true });
    pen.text('9', [0, -0.98], 0.44, dark, { angle: 90 });
  });
  ink.front((pen) => {
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, y]) => [x * s, y]);
      pen.fill(m([[0, 0.40], [0.835, 0.40], [0.80, -0.42], [0, -0.42]]), second).fill(m([[0, -0.13], [1.1, -0.13], [1.1, -0.42], [0, -0.42]]), dark);
      for (const k of ['duct', 'lamp']) pen.line(m([...FRONT[k].path, FRONT[k].path[0]]), 0.014, dark, true);
    }
    pen.line([...FRONT.mouth.path, FRONT.mouth.path[0]], 0.022, dark, true).line([...FRONT.grille.path, FRONT.grille.path[0]], 0.018, dark, true).line([...FRONT.screen.path, FRONT.screen.path[0]], 0.05, dark, true);
    pen.text('TORQUE', [0, 0.122], 0.045, base, { italic: true });
  });
  ink.rear((pen) => {
    pen.fill([[-0.83, 0.62], [0.83, 0.62], [0.83, 0.24], [-0.83, 0.24]], second).fill([[-0.83, 0.235], [0.83, 0.235], [0.83, 0.195], [-0.83, 0.195]], third).fill([[-1.1, 0.04], [1.1, 0.04], [1.1, -0.42], [-1.1, -0.42]], dark);
    pen.line([...REAR.glass.path, REAR.glass.path[0]], 0.05, dark, true).text('VELOCE', [0, 0.40], 0.095, base, { italic: true }).text('9', [0.50, 0.125], 0.09, second);
  });
  ink.patch('wing', (g, w, h) => { g.fillStyle = second; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = base; g.font = 'italic 900 70px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V O R T E X', 0, 4); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = third; g.fillRect(0, 0, w, h); g.fillStyle = dark; g.font = '900 84px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('9', w / 2, h / 2 + 4); });
}
