import { clamp01, curve, cut, ease, join, LAP, mix, outline, Skin } from './clay.js';
import { FINISH } from './kit.js';
import { ON_SHEET, patchUv } from './livery.js';
import { driver, exhaust, Shell } from './shell.js';

// A single-seater: a needle of a tub, undercut sidepods squeezed in ahead of
// the back wheels, wings in several elements, and nothing over the wheels.
const AXLE = 1.45, TRACK = 0.86;

export const LOOK = { colours: { second: '#272a31', third: '#e2382b', dark: '#0d0e10' }, wheel: 'openWheel' };

// ---------- Three bodies in one ----------
const spine = curve([[2.30, -0.150], [2.16, -0.106], [1.95, -0.045], [1.70, 0.026], [1.42, 0.104], [1.12, 0.180], [0.85, 0.232], [0.60, 0.262], [0.30, 0.276], [-0.10, 0.288], [-0.45, 0.290], [-0.9, 0.24], [-1.3, 0.14]]);
const keel = curve([[2.30, -0.206], [2.10, -0.212], [1.85, -0.196], [1.6, -0.180], [1.35, -0.176], [1.1, -0.186], [0.8, -0.240], [0.5, -0.280], [-1.3, -0.285]]);
const waist = curve([[2.30, 0.086], [2.10, 0.112], [1.80, 0.140], [1.45, 0.184], [1.1, 0.246], [0.7, 0.312], [0.3, 0.350], [-0.2, 0.350], [-0.6, 0.30], [-1.0, 0.24], [-1.4, 0.18]]);
function tub(x, y, z) {
  const ax = Math.abs(x), top = spine(z), low = keel(z), half = waist(z), t = clamp01((y - (top + low) / 2) / ((top - low) / 2));
  const side = ax - half * (1 - 0.20 * t * t), lid = y - top + 0.10 * ax * ax / half;
  const r = Math.min(0.09, (top - low) * 0.5);
  return cut(cut(cut(side, lid, r), low - y, r * 0.7), Math.max(z - 2.30, -1.25 - z), 0.06);
}

const hump = curve([[-0.20, 0.602], [-0.40, 0.614], [-0.62, 0.592], [-0.90, 0.520], [-1.25, 0.392], [-1.60, 0.250], [-1.95, 0.120], [-2.10, 0.07]]);
function cover(x, y, z) {
  const ax = Math.abs(x), top = hump(z), d = top - y;
  const half = 0.016 + 0.100 * ease(-2.15, -0.55, z) + (0.05 + 0.24 * ease(-2.0, -0.75, z)) * ease(0.12, 0.46, d);
  return cut(cut((ax - half) * 0.9, y - top, 0.085), Math.max(z + 0.30 - 0.55 * Math.max(0, 0.44 - y), -1.98 - z), 0.03);
}

const shoulder = curve([[0.62, 0.50], [0.50, 0.625], [0.34, 0.712], [0.10, 0.756], [-0.20, 0.752], [-0.55, 0.685], [-0.90, 0.545], [-1.25, 0.380], [-1.60, 0.262], [-1.95, 0.19]]);
const deck = curve([[0.62, 0.142], [0.40, 0.166], [0.0, 0.158], [-0.4, 0.106], [-0.8, 0.018], [-1.2, -0.080], [-1.6, -0.150], [-1.95, -0.19]]);
function pod(x, y, z) {
  const ax = Math.abs(x), under = clamp01((0.05 - y) / 0.32);
  const side = ax - (shoulder(z) - 0.34 * under ** 1.25 * ease(-1.4, -0.4, z)), lid = y - (deck(z) - 0.05 * Math.max(0, ax - 0.35) ** 2 * 4);
  return cut(cut(cut(side * 0.88, lid, 0.10), z - (0.575 - 0.16 * Math.max(0, ax - 0.40)), 0.05), Math.max(-0.286 - y, -1.75 - z), 0.03);
}
const solid = (x, y, z) => join(join(tub(x, y, z), pod(x, y, z), 0.05), cover(x, y, z), 0.06);

const COCKPIT = outline([[-0.185, 0.50, 0.14], [0.185, 0.50, 0.14], [0.232, 0.10, 0.10], [0.205, -0.215, 0.08], [-0.205, -0.215, 0.08], [-0.232, 0.10, 0.10]]);
const INLET = outline([[0.405, 0.118, 0.03], [0.655, 0.106, 0.04], [0.625, 0.022, 0.04], [0.42, 0.010, 0.03]]);
const AIRBOX = outline([[-0.066, 0.566, 0.035], [0.066, 0.566, 0.035], [0.082, 0.462, 0.03], [-0.082, 0.462, 0.03]]);

export function build() {
  const parts = [[tub, { core: { x: 0.03, y0: -0.158, y1: -0.150, z0: -0.7, z1: 2.20 }, box: { x: 0.6, y0: -0.5, y1: 0.6, z0: -1.1, z1: 2.6 }, cells: [4, 6, 38] }],
    [pod, { core: { x: 0.24, y0: -0.12, y1: -0.09, z0: -0.85, z1: 0.42 }, box: { x: 1.0, y0: -0.5, y1: 0.45, z0: -2.1, z1: 0.95 }, cells: [6, 6, 26] }],
    [cover, { core: { x: 0.015, y0: 0.0, y1: 0.06, z0: -1.6, z1: -0.46 }, box: { x: 0.65, y0: 0.0, y1: 0.85, z0: -2.3, z1: 0.0 }, cells: [4, 7, 22] }]];
  const [nose, side, engine] = parts.map(([own, place]) => {
    const others = parts.filter(([f]) => f !== own).map(([f]) => f);
    return new Skin(solid, place).carve(null, (x, y, z) => Math.min(others[0](x, y, z), others[1](x, y, z)) - own(x, y, z) + LAP).smooth();
  });
  nose.carve('cockpit', (x, y, z) => (y > 0.1 ? COCKPIT.distance(x, z) : 1), { fine: 0.015 });
  side.carve('inlet', (x, y, z) => (z > 0.3 ? INLET.distance(x, y) : 1), { fine: 0.015 });
  engine.carve('airbox', (x, y, z) => (z > -0.4 ? AIRBOX.distance(x, y) : 1), { fine: 0.015 });

  const car = new Shell(), { kit, paint } = car, base = () => ({ uv: patchUv('base') }), black = () => ({ uv: patchUv('second') }), accent = () => ({ uv: patchUv('third') });
  car.painted(nose).painted(side).painted(engine);
  car.pocket(nose, 'cockpit', 0.30).pocket(side, 'inlet', 0.15).pocket(engine, 'airbox', 0.13);

  // ---------- Front wing: a main plane and three flaps ----------
  const span = (list, chord, pitch, camber = 0.07) => list.map(([x, y, z]) => ({ at: [x, y, z], chord, pitch, thick: 0.10, camber }));
  const plane = [[0, -0.268, 2.355], [0.20, -0.268, 2.350], [0.34, -0.272, 2.335], [0.62, -0.262, 2.285], [0.885, -0.244, 2.215]];
  kit.foil(span(plane, 0.25, 4), FINISH.carbon, { both: true });
  const flap = (dy, dz) => plane.slice(1).map(([x, y, z], i) => [i ? x : 0.115, y + dy - 0.012 * i, z - dz + 0.010 * i]);
  paint.foil(span(flap(0.040, 0.205), 0.115, 15), black, { both: true, points: 7 });
  paint.foil(span(flap(0.082, 0.300), 0.105, 22), base, { both: true, points: 7 });
  paint.foil(span(flap(0.130, 0.385), 0.095, 29), base, { both: true, points: 7 });
  paint.plate([[2.30, -0.305], [2.27, -0.232], [2.05, -0.105], [1.865, -0.085], [1.845, -0.262], [1.90, -0.305]], 0.011, (u, v, w) => [0.878 + w + (2.15 - u) * 0.13, v, u], accent, { both: true });
  kit.plate([[2.20, -0.318], [2.20, -0.306], [1.86, -0.306], [1.86, -0.318]], 0.06, (u, v, w) => [0.90 + w + (2.15 - u) * 0.13, v, u], FINISH.carbon, { both: true });
  for (const [z0, z1] of [[2.26, 2.08]]) kit.plate([[z0, -0.262], [z0 - 0.02, -0.200], [z1, -0.195], [z1, -0.255]], 0.010, (u, v, w) => [0.070 + w, v, u], FINISH.carbon, { both: true });
  // Two small lamps on the wing: they are what the leader sees in the spray.
  for (const x of [0.27]) { kit.pebble([0.050, 0.020, 0.040], 0.4, FINISH.black, { at: [x, -0.226, 2.265], both: true }, 12); car.head.pebble([0.040, 0.013, 0.006], 0.4, {}, { at: [x, -0.225, 2.303], both: true }, 10); }
  car.shines('head', [0.27, -0.225, 2.32], 0.045);

  // ---------- Suspension ----------
  const arm = (a, b, chord = 0.052) => kit.strut(a, b, chord, 0.015, FINISH.carbon, { both: true });
  arm([0.72, 0.125, 1.44], [0.16, 0.030, 1.66]); arm([0.72, 0.125, 1.43], [0.225, 0.150, 1.16]);
  arm([0.72, -0.145, 1.47], [0.14, -0.150, 1.74]); arm([0.72, -0.145, 1.45], [0.235, -0.155, 1.12]);
  arm([0.69, -0.115, 1.45], [0.185, 0.090, 1.40], 0.036); arm([0.72, 0.030, 1.325], [0.205, 0.045, 1.335], 0.036);
  arm([0.72, 0.120, -1.46], [0.10, 0.165, -1.18]); arm([0.72, 0.120, -1.47], [0.05, 0.120, -1.78]);
  arm([0.72, -0.135, -1.44], [0.26, -0.150, -1.08], 0.060); arm([0.72, -0.135, -1.46], [0.12, -0.130, -1.84], 0.060);
  arm([0.69, 0.095, -1.45], [0.13, -0.080, -1.30], 0.036); arm([0.72, -0.02, -1.62], [0.10, -0.01, -1.66], 0.036);
  kit.rod(0.022, 0.60, FINISH.dark, { at: [0.42, 0, -1.45], turn: [0, 0, Math.PI / 2], both: true }, 8);
  for (const z of [AXLE, -AXLE]) {
    kit.rod(0.185, 0.075, FINISH.carbon, { at: [TRACK - 0.155, 0, z], turn: [0, 0, Math.PI / 2], both: true }, 20);
    kit.pebble([0.045, 0.085, 0.10], 0.5, FINISH.carbon, { at: [TRACK - 0.205, 0.055, z + 0.10], both: true }, 10);
  }

  // ---------- Floor, fences, diffuser ----------
  const edge = [[0.30, 0.76], [0.44, 0.70], [0.77, 0.40], [0.80, 0.28], [0.80, -0.80], [0.745, -0.97], [0.60, -1.07], [0.555, -1.50]];
  kit.plate([...edge, ...edge.map(([x, z]) => [-x, z]).reverse()], 0.012, (u, v, w) => [u, -0.298 + w, v], FINISH.satin);
  kit.plate([[0.39, -0.298], [0.32, -0.228], [0.10, -0.232], [-0.35, -0.262], [-0.78, -0.282], [-0.80, -0.298]], 0.008, (u, v, w) => [0.796 + w, v, u], FINISH.carbon, { both: true });
  for (let i = 0; i < 4; i++) kit.plate([[0.80, -0.292], [0.77, -0.17 + i * 0.012], [0.60, -0.115 + i * 0.010], [0.50, -0.14], [0.47, -0.292]], 0.007, (u, v, w) => [0.345 + i * 0.062 + (0.80 - u) * (0.16 + i * 0.10) + w, v, u - i * 0.045], FINISH.carbon, { both: true });
  const ramp = (z) => -0.298 + 0.190 * ease(-1.38, -2.22, z);
  kit.plate([[-0.52, -1.50], [0.52, -1.50], [0.52, -2.06], [-0.52, -2.06]], 0.010, (u, v, w) => [u, ramp(v) + w, v], FINISH.satin);
  for (const x of [0.52, 0.34, 0.13]) kit.plate([[-1.48, -0.298], [-1.50, ramp(-1.50)], [-2.06, ramp(-2.06)], [-2.05, -0.255], [-1.90, -0.300]], 0.008, (u, v, w) => [x + w, v, u], FINISH.carbon, { both: true });

  // ---------- Rear wing, beam wing, crash structure and the lamp on its end ----------
  const across = (x, y, z, chord, pitch, camber) => [-1, -0.5, 0, 0.5, 1].map((s) => ({ at: [s * x, y, z], chord, pitch, thick: 0.10, camber }));
  car.wing(across(0.50, 0.495, -1.765, 0.265, 9, 0.10));
  paint.foil(across(0.50, 0.548, -2.000, 0.140, 33, 0.09), base, { points: 7 });
  kit.foil(across(0.505, 0.095, -1.86, 0.17, 12, 0.08), FINISH.carbon, { points: 7 }); kit.foil(across(0.505, 0.150, -1.99, 0.11, 26, 0.08), FINISH.carbon, { points: 6 });
  car.endPlates([[-1.700, 0.30], [-1.715, 0.555], [-1.79, 0.605], [-2.13, 0.665], [-2.165, 0.63], [-2.165, 0.16], [-2.08, -0.02], [-1.95, -0.02], [-1.90, 0.10], [-1.77, 0.17]], 0.506);
  kit.plate([[-1.58, 0.16], [-1.68, 0.44], [-1.775, 0.555], [-1.90, 0.565], [-1.92, 0.500], [-1.84, 0.480], [-1.78, 0.40], [-1.76, 0.12]], 0.016, (u, v, w) => [w, v, u], FINISH.carbon);
  kit.pebble([0.060, 0.048, 0.30], 0.45, FINISH.carbon, { at: [0, -0.02, -1.86] }, 14);
  kit.box([0.115, 0.125, 0.03], FINISH.black, { at: [0, -0.02, -2.145] });
  car.tail.box([0.088, 0.098, 0.012], {}, { at: [0, -0.02, -2.163] }); car.tail.box([0.014, 0.25, 0.012], {}, { at: [0.506, 0.40, -2.170], both: true });
  car.shines('tail', [0, -0.02, -2.18], 0.075);
  // Out over the beam wing, either side of the pylon's foot.
  exhaust(kit, 0.046, 0.28, { at: [0, 0.222, -1.945] });

  // ---------- Fin, camera, mirrors, halo, driver ----------
  paint.plate([[-0.60, 0.560], [-0.72, 0.592], [-1.20, 0.575], [-1.62, 0.520], [-1.67, 0.32], [-1.58, 0.235], [-1.25, 0.370], [-0.9, 0.500]], 0.010, (u, v, w) => [w, v, u], () => ON_SHEET);
  kit.pebble([0.085, 0.016, 0.050], 0.5, FINISH.yellow, { at: [0, 0.660, -0.43] }, 12); kit.pebble([0.020, 0.030, 0.045], 0.5, FINISH.black, { at: [0, 0.632, -0.44] }, 10);
  kit.pebble([0.060, 0.010, 0.032], 0.6, FINISH.carbon, { at: [0.175, 0.020, 1.66], both: true }, 10);
  car.mirrors([0.515, 0.345, 0.47], [0.325, 0.262, 0.50], { size: [0.085, 0.036, 0.040], square: 0.5 });
  const ringOf = [[0, 0.462, 0.470], [0.115, 0.470, 0.425], [0.205, 0.478, 0.270], [0.243, 0.470, 0.02], [0.246, 0.420, -0.20], [0.225, 0.330, -0.34]];
  paint.tube(ringOf, 0.026, black, { both: true, sides: 8 });
  paint.tube([[0, 0.255, 0.640], [0, 0.375, 0.545], [0, 0.465, 0.460]], 0.021, black, { sides: 8 });
  kit.tube([[0.185, 0.285, 0.10], [0.200, 0.315, -0.04], [0.165, 0.330, -0.17], [0, 0.335, -0.21], [-0.165, 0.330, -0.17], [-0.200, 0.315, -0.04], [-0.185, 0.285, 0.10]], 0.038, FINISH.cloth, { sides: 7 });
  car.inside();
  driver(kit, [0, -0.330, 0.115], { helmet: FINISH.red, lean: 0.6 });
  kit.box([0.25, 0.13, 0.026], FINISH.black, { at: [0, 0.185, 0.345], turn: [-0.30, 0, 0] });
  for (const s of [1, -1]) kit.ball(0.042, FINISH.red, { at: [s * 0.125, 0.190, 0.330] }, 8);
  return car;
}

export function livery(ink, { base, second, third, dark }) {
  ink.sides((pen) => {
    // Black below, with a red line where it meets the yellow.
    const line = [[2.5, -0.150], [1.55, -0.105], [0.95, -0.075], [0.62, -0.03], [0.30, -0.115], [-0.35, -0.120], [-0.95, 0.045], [-1.45, 0.215], [-1.75, 0.50], [-2.5, 0.70]];
    pen.fill([...line, [-2.5, -0.42], [2.5, -0.42]], second).line(line, 0.018, third);
    pen.text('VELOCE', [-0.18, 0.018], 0.088, dark, { italic: true }).text('APEX', [0.90, 0.045], 0.052, dark, { italic: true });
    pen.text('24', [-1.02, 0.36], 0.150, dark, { italic: true }).text('FLUX', [-0.55, 0.445], 0.060, dark, { italic: true }).text('NITRO', [0.05, 0.215], 0.042, dark, { italic: true });
    pen.gap([[0.66, 0.24], [0.62, -0.10]]).gap([[-0.42, 0.42], [-0.62, 0.25], [-1.55, 0.02]]);
  });
  ink.top((pen) => {
    pen.fill([[-0.34, 1.02], [0.34, 1.02], [0.30, 0.52], [-0.30, 0.52]], second);
    pen.text('24', [0, 1.32], 0.165, dark, { angle: -90, squeeze: 0.9 });
    pen.fill([[-0.2, 2.35], [0.2, 2.35], [0.2, 2.06], [-0.2, 2.06]], second).line([[-0.3, 2.05], [0.3, 2.05]], 0.022, third);
    pen.fill([[-0.8, -1.12], [-0.20, -1.36], [0.20, -1.36], [0.8, -1.12], [0.8, -2.5], [-0.8, -2.5]], second).line([[-0.8, -1.12], [-0.20, -1.36], [0.20, -1.36], [0.8, -1.12]], 0.018, third);
    pen.gap([[-0.2, 1.90], [0.2, 1.90]]).gap([[-0.35, 0.72], [0.35, 0.72]]);
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      for (let i = 0; i < 8; i++) pen.fill(m([[0.46 - i * 0.012, -0.16 - i * 0.060], [0.62 - i * 0.022, -0.13 - i * 0.060], [0.62 - i * 0.022, -0.152 - i * 0.060], [0.46 - i * 0.012, -0.182 - i * 0.060]]), dark);
      pen.gap(m([[0.36, 0.56], [0.36, -0.10], [0.30, -0.95]]));
    }
  });
  ink.front((pen) => {
    pen.fill([[-1.1, -0.05], [1.1, -0.05], [1.1, -0.42], [-1.1, -0.42]], second);
    for (const s of [1, -1]) pen.line([...INLET.path, INLET.path[0]].map(([x, y]) => [x * s, y]), 0.016, dark, true);
    pen.line([...AIRBOX.path, AIRBOX.path[0]], 0.016, third, true);
  });
  ink.rear((pen) => { pen.fill([[-1.1, 0.10], [1.1, 0.10], [1.1, -0.42], [-1.1, -0.42]], second); });
  const words = '"Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif';
  ink.patch('wing', (g, w, h) => { g.fillStyle = second; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = base; g.font = `italic 900 74px ${words}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V O R T E X', 0, 4); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = second; g.fillRect(0, h * 0.62, w, h); g.fillStyle = third; g.fillRect(0, h * 0.60, w, 5); g.fillStyle = dark; g.font = `italic 900 38px ${words}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NITRO', w * 0.5, h * 0.36); });
}
