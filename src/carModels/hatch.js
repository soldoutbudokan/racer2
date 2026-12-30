// A rally hatchback (tools/cars/hatch.js): its paintwork.
export const LOOK = { colours: { second: '#f3f2ec', third: '#f0c21c', dark: '#0e0f12' }, wheel: 'rally', lift: 0.04 };

export function livery(ink, { base, second, third, dark }, { height }) {
  const wrap = { height, lean: 0.62 };
  ink.slash(0.60, 0.50, third, wrap); ink.slash(0.44, -0.38, second, wrap); ink.slash(-0.44, -0.54, third, wrap);
  ink.sides((pen) => {
    pen.fill([[2.5, -0.42], [-2.5, -0.42], [-2.5, -0.06], [-1.75, -0.12], [2.5, -0.135]], dark);
    pen.text('9', [0.11, 0.17], 0.36, dark, { squeeze: 0.95 });
    pen.text('AERO', [-0.40, 0.19], 0.108, base, { italic: true });
    pen.text('VORTEX', [-0.40, 0.075], 0.044, base, { italic: true }).text('FLUX', [1.25, 0.445], 0.030, second, { italic: true });
    pen.fill([[-0.34, 0.59], [-0.34, 0.92], [-0.44, 0.92], [-0.44, 0.59]], dark);
    pen.gap([[0.70, 0.57], [0.68, 0.25], [0.68, -0.15], [-0.45, -0.15], [-0.48, 0.12], [-0.39, 0.58]]);
    pen.line([[-0.23, 0.48], [-0.35, 0.483]], 0.024, dark).disc([-1.42, 0.520], 0.042, '#1a1b1e', 'rgba(255,255,255,0.3)');
  });
  ink.top((pen) => {
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      pen.gap(m([[0.0, 1.86], [0.44, 1.82], [0.60, 1.62], [0.67, 1.1], [0.70, 0.86]]));
      for (let i = 0; i < 3; i++) pen.fill(m([[0.74, 1.42 - i * 0.08], [0.92, 1.40 - i * 0.08], [0.92, 1.365 - i * 0.08], [0.74, 1.385 - i * 0.08]]), dark);
      pen.disc([0.45 * s, 1.72], 0.016, '#b9bcc0');
      // The nose wears the second colour.
      pen.fill(m([[0, 2.3], [1.1, 2.3], [1.1, 1.62], [0.7, 1.70], [0, 1.52]]), second).line(m([[1.1, 1.57], [0.7, 1.65], [0, 1.47]]), 0.05, third);
    }
    pen.fill([[-0.76, 0.70], [-0.74, 0.82], [-0.58, 0.935], [-0.30, 0.985], [0, 1.0], [0.30, 0.985], [0.58, 0.935], [0.74, 0.82], [0.76, 0.70]], dark).fill([[-0.62, 0.42], [0.62, 0.42], [0.60, 0.20], [-0.60, 0.20]], dark);
    pen.text('AERO', [0, 0.305], 0.075, second, { angle: -90, italic: true });
    pen.text('9', [0, -0.98], 0.44, dark, { angle: 90 });
  });
  ink.front((pen) => {
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, y]) => [x * s, y]);
      pen.fill(m([[0, 0.40], [0.835, 0.40], [0.80, -0.42], [0, -0.42]]), second).fill(m([[0, -0.13], [1.1, -0.13], [1.1, -0.42], [0, -0.42]]), dark);
    }
    pen.text('TORQUE', [0, 0.150], 0.048, base, { italic: true });
  });
  ink.rear((pen) => {
    pen.fill([[-0.83, 0.62], [0.83, 0.62], [0.83, 0.24], [-0.83, 0.24]], second).fill([[-0.83, 0.235], [0.83, 0.235], [0.83, 0.195], [-0.83, 0.195]], third).fill([[-1.1, 0.04], [1.1, 0.04], [1.1, -0.42], [-1.1, -0.42]], dark);
    pen.text('VELOCE', [0, 0.46], 0.080, base, { italic: true }).text('9', [0.0, 0.30], 0.09, second);
  });
  ink.patch('wing', (g, w, h) => { g.fillStyle = second; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = base; g.font = 'italic 900 70px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V O R T E X', 0, 4); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = third; g.fillRect(0, 0, w, h); g.fillStyle = dark; g.font = '900 84px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('9', w / 2, h / 2 + 4); });
}
