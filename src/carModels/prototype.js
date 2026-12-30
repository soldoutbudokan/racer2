// An endurance prototype (tools/cars/prototype.js): its paintwork.
export const LOOK = { colours: { second: '#eef0f2', third: '#29c3e6', dark: '#0b0d12' }, wheel: 'prototype', flake: 0.35 };

export function livery(ink, { base, second, third, dark }, { height }) {
  const mirrored = (fn) => { for (const s of [1, -1]) fn((path) => path.map(([a, b]) => [a * s, b]), s); };
  // The tail goes white behind a slanted edge, with a line of light blue ahead of it.
  const wrap = { height, lean: 1.15 };
  ink.slash(-0.92, -3.6, second, wrap); ink.slash(-0.78, -0.86, third, wrap); ink.slash(-0.66, -0.695, second, wrap);
  ink.sides((pen) => {
    pen.fill([[2.6, -0.42], [-2.6, -0.42], [-2.6, 0.10], [-1.72, 0.10], [-1.66, -0.205], [2.6, -0.205]], dark);
    pen.line([[1.16, -0.198], [-1.10, -0.198]], 0.012, third);
    pen.fill([[0.16, 0.215], [-0.30, 0.215], [-0.30, -0.110], [0.16, -0.110]], second).text('93', [-0.07, 0.052], 0.265, '#0f1420', { squeeze: 0.88, italic: true });
    pen.text('FLUX', [-0.60, 0.120], 0.088, second, { italic: true }).text('VORTEX', [-2.12, 0.200], 0.052, base, { italic: true }).text('NITRO', [2.17, -0.045], 0.036, second, { italic: true });
    // On the fin.
    pen.text('93', [-1.98, 0.565], 0.130, base, { italic: true }).text('TORQUE', [-1.42, 0.605], 0.055, base, { italic: true });
    pen.gap([[0.74, 0.34], [0.72, 0.20], [0.22, 0.20], [0.20, -0.17], [-0.42, -0.17], [-0.46, 0.10], [-0.50, 0.42]]);
    pen.disc([-0.72, 0.245], 0.030, '#1a1b1e', 'rgba(255,255,255,0.35)').disc([0.62, 0.262], 0.013, '#d8232a').disc([0.57, 0.262], 0.013, '#29c36a').disc([0.52, 0.262], 0.013, '#e0a51b');
  });
  ink.top((pen) => {
    mirrored((m) => {
      pen.fill(m([[0.055, 2.6], [0.165, 2.6], [0.105, 0.95], [0.040, 0.95]]), second).fill(m([[0.185, 2.6], [0.215, 2.6], [0.135, 0.95], [0.120, 0.95]]), third);
      pen.gap(m([[0.0, 1.52], [0.30, 1.50], [0.36, 1.22]])).gap(m([[0.55, 2.38], [0.50, 1.90], [0.52, 1.10], [0.66, 0.86], [1.05, 0.84]]));
      pen.gap(m([[0.36, -0.62], [0.52, -0.92], [0.56, -1.60], [0.60, -2.42]])).disc([0.0, 0.0], 0.0001, dark);
      pen.text('APEX', [m([[0.80, 0]])[0][0], 1.94], 0.062, second, { angle: -90, italic: true });
    });
    pen.fill([[-0.50, 0.82], ...Array.from({ length: 25 }, (_, i) => { const x = -0.48 + i * 0.04; return [x, 1.305 - 1.05 * x * x - 1.2 * x ** 4]; }), [0.50, 0.82]], dark);
    pen.fill([[-0.42, 0.36], [0.42, 0.36], [0.40, 0.12], [-0.40, 0.12]], third).text('FLUX', [0, 0.235], 0.088, dark, { angle: -90, italic: true });
  });
  ink.front((pen) => { pen.fill([[-1.1, -0.262], [1.1, -0.262], [1.1, -0.42], [-1.1, -0.42]], dark); });
  ink.rear((pen) => { pen.fill([[-1.1, 0.62], [1.1, 0.62], [1.1, 0.10], [-1.1, 0.10]], second).fill([[-1.1, 0.10], [1.1, 0.10], [1.1, -0.42], [-1.1, -0.42]], dark); });
  const words = (g, text, size) => { g.font = `italic 900 ${size}px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 4); };
  ink.patch('wing', (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = second; words(g, 'F L U X', 84); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = third; g.fillRect(0, h * 0.80, w, 8); g.fillStyle = second; g.translate(w * 0.5, h * 0.42); words(g, '93', 88); });
}
