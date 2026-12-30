// A front-engined GT3 coupe (tools/cars/gt.js): its paintwork.
export const LOOK = { colours: { second: '#f1efe8', third: '#e0a51b', dark: '#0d0e11' }, wheel: 'gt' };

const both = (pen, fn) => { for (const s of [1, -1]) fn((path) => path.map(([a, b]) => [a * s, b]), s); };
const loop = (path) => [...path, path[0]];

export function livery(ink, { base, second, third, dark }, { height, paths }) {
  // Two bands of white that lean back through the doors and run on over the roof's rear.
  ink.slash(-0.62, -1.02, second, { height, lean: 0.9 }); ink.slash(-1.08, -1.13, second, { height, lean: 0.9 }); ink.slash(-0.54, -0.575, third, { height, lean: 0.9 });
  ink.sides((pen) => {
    // Bare carbon along the bottom, rising to the rear wheel.
    pen.fill([[2.6, -0.42], [-2.6, -0.42], [-2.6, -0.02], [-1.85, -0.02], [-1.75, -0.10], [-0.80, -0.02], [-0.10, -0.165], [0.78, -0.185], [2.6, -0.185]], dark);
    pen.line([[0.78, -0.180], [-0.10, -0.160], [-0.80, -0.015]], 0.010, third);
    pen.fill([[0.52, -0.105], [0.08, -0.105], [0.02, 0.215], [0.46, 0.215]], '#f4f3ee').text('17', [0.27, 0.055], 0.225, '#101014', { squeeze: 0.86, italic: true });
    pen.text('VELOCE', [-0.33, 0.055], 0.075, second, { italic: true }).text('NITRO', [0.25, 0.285], 0.042, second, { italic: true });
    pen.text('APEX', [1.98, 0.105], 0.058, second, { italic: true }).text('TORQUE', [-1.98, 0.27], 0.055, second, { italic: true }).text('VORTEX', [-0.40, -0.115], 0.036, '#c9c8c2', { italic: true });
    pen.text('AERO', [1.36, 0.425], 0.036, second, { italic: true });
    for (const o of [paths.door, paths.quarter]) pen.line(loop(o), 0.045, dark, true);
    pen.fill([[-0.38, 0.49], [-0.38, 0.79], [-0.47, 0.79], [-0.47, 0.49]], dark);
    // Door, sill and bumper shut lines, the handle, the fuel filler, the jack.
    pen.gap([[0.60, 0.46], [0.605, 0.20], [0.58, -0.17], [-0.44, -0.17], [-0.56, 0.05], [-0.50, 0.30], [-0.44, 0.47]]);
    pen.gap([[2.02, 0.32], [1.86, 0.10], [1.80, 0.05]]).gap([[-1.80, 0.13], [-2.35, 0.125]]);
    pen.fill([[-0.28, 0.345], [-0.42, 0.352], [-0.42, 0.325], [-0.28, 0.318]], dark).disc([-1.30, 0.505], 0.044, '#1a1b1e', 'rgba(255,255,255,0.35)');
    pen.disc([-0.74, -0.09], 0.018, '#b9bcc0');
  });
  ink.top((pen) => {
    pen.line(loop(paths.rearScreen), 0.055, dark, true);
    both(pen, (m, s) => {
      pen.fill(m([[0.0, 2.5], [0.17, 2.5], [0.09, 0.7], [0.0, 0.7]]), second).fill(m([[0.205, 2.5], [0.235, 2.5], [0.135, 0.7], [0.115, 0.7]]), third);
      pen.line(m(loop(paths.vent)), 0.022, dark, true);
      pen.gap(m([[0.0, 2.10], [0.42, 2.06], [0.60, 1.86], [0.70, 1.3], [0.74, 0.76]])).gap(m([[0.0, -1.68], [0.48, -1.66], [0.60, -1.80], [0.66, -2.22]]));
      for (let i = 0; i < 5; i++) pen.fill(m([[0.80, 1.60 - i * 0.075], [1.0, 1.56 - i * 0.075], [1.0, 1.525 - i * 0.075], [0.80, 1.565 - i * 0.075]]), dark);
      pen.disc([0.50 * s, 1.95], 0.016, '#b9bcc0').disc([0.62 * s, 0.86], 0.016, '#b9bcc0');
    });
    // Scuttle, and the strip across the top of the screen.
    pen.fill([[-0.76, 0.60], [-0.74, 0.76], [-0.58, 0.90], [-0.30, 0.985], [0, 1.005], [0.30, 0.985], [0.58, 0.90], [0.74, 0.76], [0.76, 0.60]], dark);
    pen.fill([[-0.60, 0.30], [0.60, 0.30], [0.58, 0.06], [-0.58, 0.06]], dark).text('VORTEX', [0, 0.155], 0.062, '#f4f3ee', { angle: -90, italic: true });
    pen.text('17', [0, -0.36], 0.34, second, { angle: 90, squeeze: 0.9, italic: true });
    pen.text('17', [0.60, 1.62], 0.15, second, { angle: -90, squeeze: 0.9, italic: true }).text('VELOCE', [0, -1.92], 0.10, '#f4f3ee', { angle: 90, italic: true });
  });
  ink.front((pen) => {
    pen.fill([[-0.76, 0.62], [0.76, 0.62], [0.76, 0.445], [-0.76, 0.445]], dark);
    both(pen, (m) => {
      pen.fill(m([[0.0, 0.44], [0.17, 0.44], [0.17, 0.10], [0.0, 0.10]]), second).fill(m([[0.205, 0.44], [0.235, 0.44], [0.235, 0.10], [0.205, 0.10]]), third);
      for (const k of ['duct', 'lamp']) pen.line(m(loop(paths[k])), 0.014, dark, true);
      pen.fill(m([[0, -0.235], [1.1, -0.225], [1.1, -0.42], [0, -0.42]]), dark);
    });
    pen.line(loop(paths.mouth), 0.030, dark, true);
  });
  ink.rear((pen) => {
    pen.fill([[-0.93, 0.440], [0.93, 0.440], [0.95, 0.232], [-0.95, 0.232]], dark).fill([[-0.80, 0.155], [0.80, 0.155], [0.92, 0.0], [1.1, -0.02], [1.1, -0.42], [-1.1, -0.42], [-1.1, -0.02], [-0.92, 0.0]], dark);
    pen.text('TORQUE', [0, 0.335], 0.062, '#f4f3ee', { italic: true });
    pen.fill([[-0.70, 0.225], [-0.90, 0.225], [-0.90, 0.165], [-0.70, 0.165]], '#f4f3ee').text('17', [-0.80, 0.195], 0.042, '#101014');
  });
  const words = (g, text, size) => { g.font = `italic 900 ${size}px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 4); };
  ink.patch('wing', (g, w, h) => { g.fillStyle = dark; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#f4f3ee'; words(g, 'V E L O C E', 70); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = third; g.fillRect(0, h * 0.80, w, 6); g.fillStyle = second; g.translate(w / 2, h * 0.42); words(g, '17', 92); });
}
