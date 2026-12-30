// A single-seater (tools/cars/open-wheel.js): its paintwork.
export const LOOK = { colours: { second: '#272a31', third: '#e2382b', dark: '#0d0e10' }, wheel: 'openWheel' };

export function livery(ink, { base, second, third, dark }, { paths }) {
  ink.sides((pen) => {
    // Black below, with a red line where it meets the yellow.
    const line = [[2.5, -0.150], [1.55, -0.105], [0.95, -0.075], [0.62, -0.03], [0.30, -0.115], [-0.35, -0.120], [-0.95, 0.045], [-1.45, 0.215], [-1.75, 0.50], [-2.5, 0.70]];
    pen.fill([...line, [-2.5, -0.42], [2.5, -0.42]], second).line(line, 0.018, third);
    pen.text('VELOCE', [-0.16, 0.032], 0.062, dark, { italic: true }).text('APEX', [0.90, 0.045], 0.052, dark, { italic: true });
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
    pen.line([...paths.airbox, paths.airbox[0]], 0.016, third, true);
  });
  ink.rear((pen) => { pen.fill([[-1.1, 0.10], [1.1, 0.10], [1.1, -0.42], [-1.1, -0.42]], second); });
  const words = '"Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif';
  ink.patch('wing', (g, w, h) => { g.fillStyle = second; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = base; g.font = `italic 900 74px ${words}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V O R T E X', 0, 4); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = second; g.fillRect(0, h * 0.62, w, h); g.fillStyle = third; g.fillRect(0, h * 0.60, w, 5); g.fillStyle = dark; g.font = `italic 900 38px ${words}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NITRO', w * 0.5, h * 0.36); });
}
