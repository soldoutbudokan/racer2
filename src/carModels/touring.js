// A touring saloon of about 1990 (tools/cars/touring.js): its paintwork.
export const LOOK = { colours: { second: '#c9ccd0', third: '#d8232a', dark: '#0c0d0f' }, wheel: 'touring', flake: 0.45 };

export function livery(ink, { base, second, third, dark }, { height }) {
  const mirrored = (fn) => { for (const s of [1, -1]) fn((path) => path.map(([a, b]) => [a * s, b]), s); };
  // Silver from the doors back, breaking off into bars towards the nose.
  const wrap = { height, lean: -0.85 };
  ink.slash(-0.55, -3.4, second, wrap); ink.slash(-0.30, -0.47, second, wrap); ink.slash(-0.10, -0.22, second, wrap); ink.slash(0.06, 0.00, second, wrap);
  ink.slash(-0.50, -0.525, third, wrap);
  ink.sides((pen) => {
    pen.fill([[2.6, -0.42], [-2.6, -0.42], [-2.6, -0.215], [2.6, -0.215]], dark);
    pen.fill([[0.60, 0.385], [0.16, 0.385], [0.16, 0.030], [0.60, 0.030]], '#f3f2ee').text('5', [0.38, 0.205], 0.290, '#101014', { squeeze: 0.95 });
    pen.text('TORQUE', [-0.60, 0.260], 0.088, dark, { italic: true }).text('NITRO', [-0.60, 0.160], 0.046, third, { italic: true });
    pen.text('VORTEX', [0.38, -0.012], 0.030, second).text('AERO', [1.94, 0.245], 0.036, second, { italic: true }).text('APEX', [-2.06, 0.245], 0.042, dark, { italic: true });
    pen.text('VELOCE', [0.0, -0.150], 0.055, second, { italic: true });
    // Four doors.
    pen.gap([[0.58, 0.555], [0.62, 0.40], [0.62, -0.040], [-0.345, -0.040], [-0.345, 0.560]]).gap([[-0.345, -0.040], [-0.86, -0.040]]).gap([[-1.02, 0.44], [-1.13, 0.52], [-1.19, 0.60]]);
    pen.line([[2.6, 0.075], [1.76, 0.075]], 0.012, dark).line([[-1.76, 0.150], [-2.6, 0.150]], 0.012, dark);
    pen.disc([-1.60, 0.480], 0.042, '#1a1b1e', 'rgba(255,255,255,0.35)').disc([-0.93, -0.12], 0.016, '#b9bcc0');
  });
  ink.top((pen) => {
    mirrored((m) => {
      pen.gap(m([[0.0, 2.105], [0.30, 2.095], [0.68, 2.03], [0.72, 1.4], [0.735, 0.78]])).gap(m([[0.0, -1.70], [0.66, -1.69], [0.71, -1.75], [0.72, -2.18]]));
      for (let i = 0; i < 6; i++) pen.fill(m([[0.40, 1.12 - i * 0.034], [0.60, 1.12 - i * 0.034], [0.60, 1.105 - i * 0.034], [0.40, 1.105 - i * 0.034]]), dark);
    });
    pen.fill([[-0.74, 0.60], ...Array.from({ length: 25 }, (_, i) => { const x = -0.72 + i * 0.06; return [x, 0.905 - 0.15 * x * x - 0.12 * x ** 6]; }), [0.74, 0.60]], dark);
    pen.fill([[-0.60, 0.42], [0.60, 0.42], [0.58, 0.22], [-0.58, 0.22]], third).text('TORQUE', [0, 0.315], 0.085, '#f3f2ee', { angle: -90, italic: true });
    pen.text('5', [0, -0.44], 0.42, base, { angle: 90 });
    pen.fill([[-0.17, 1.66], [0.17, 1.66], [0.17, 1.32], [-0.17, 1.32]], '#f3f2ee').text('5', [0, 1.49], 0.27, '#101014', { angle: -90 });
    // Tie-down straps over the boot joints.
  });
  ink.front((pen) => {
    pen.text('VORTEX', [0, 0.030], 0.040, second, { italic: true });
    pen.fill([[-1.1, -0.215], [1.1, -0.215], [1.1, -0.42], [-1.1, -0.42]], dark);
  });
  ink.rear((pen) => {
    pen.fill([[-1.1, 0.62], [1.1, 0.62], [1.1, -0.42], [-1.1, -0.42]], second);
    pen.fill([[-1.1, -0.170], [1.1, -0.170], [1.1, -0.42], [-1.1, -0.42]], dark).fill([[-0.265, 0.395], [0.265, 0.395], [0.265, 0.235], [-0.265, 0.235]], dark).text('TORQUE', [0, 0.315], 0.075, '#f3f2ee', { italic: true });
    pen.text('VELOCE', [0, 0.020], 0.085, dark, { italic: true }).text('5', [0.62, 0.020], 0.100, third).gap([[-0.75, 0.455], [0.75, 0.455]]);
  });
  const words = (g, text, size) => { g.font = `italic 900 ${size}px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 4); };
  ink.patch('wing', (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = second; words(g, 'T O R Q U E', 70); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = third; g.fillRect(0, h * 0.40, w, 6); g.fillStyle = second; g.translate(w * 0.5, h * 0.24); words(g, 'AERO', 34); });
}
