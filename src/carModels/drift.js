// A drift coupe of the nineties (tools/cars/drift.js): its paintwork.
export const LOOK = { colours: { second: '#f4f3f6', third: '#1fd0c0', dark: '#101116' }, wheel: 'drift', flake: 0.6 };

export function livery(ink, { base, second, third, dark }, { height }) {
  const mirrored = (fn) => { for (const s of [1, -1]) fn((path) => path.map(([a, b]) => [a * s, b]), s); };
  const wrap = { height, lean: -1.3 };
  ink.slash(-1.32, -1.44, third, wrap); ink.slash(-1.50, -3.8, dark, wrap);
  ink.sides((pen) => {
    // White from the front wheel back along the sill, torn into the magenta.
    pen.fill([[2.6, -0.42], [-2.6, -0.42], [-2.6, -0.20], [2.6, -0.20]], dark);
    pen.fill([[0.92, -0.200], [0.80, 0.060], [0.60, -0.020], [0.40, 0.120], [0.10, 0.010], [-0.25, 0.090], [-0.55, -0.050], [-0.86, 0.040], [-0.86, -0.200]], second);
    pen.line([[0.80, 0.092], [0.60, 0.012], [0.40, 0.152], [0.10, 0.042], [-0.25, 0.122], [-0.55, -0.018], [-0.80, 0.060]], 0.012, third);
    pen.text('86', [0.46, 0.310], 0.215, second, { italic: true }).text('NITRO', [-0.20, 0.265], 0.135, second, { italic: true });
    pen.text('VORTEX', [0.10, -0.105], 0.075, dark, { italic: true }).text('FLUX', [1.86, 0.105], 0.040, second, { italic: true }).text('APEX', [-1.98, 0.120], 0.055, second, { italic: true });
    pen.gap([[0.665, 0.50], [0.68, 0.30], [0.64, -0.110], [-0.40, -0.110], [-0.50, 0.12], [-0.445, 0.54]]);
    pen.fill([[-0.26, 0.425], [-0.40, 0.432], [-0.40, 0.402], [-0.26, 0.396]], dark);
  });
  ink.top((pen) => {
    // The bonnet is bare carbon, the roof white.
    mirrored((m) => {
      pen.fill(m([[0.0, 2.02], [0.30, 1.98], [0.52, 1.72], [0.62, 1.30], [0.665, 0.84], [0.0, 0.84]]), '#1b1c21').gap(m([[0.0, 2.02], [0.30, 1.98], [0.52, 1.72], [0.62, 1.30], [0.665, 0.84]]));
      pen.gap(m([[0.0, -1.50], [0.56, -1.47], [0.66, -1.60], [0.68, -2.10]]));
    });
    pen.fill([[-0.74, 0.60], ...Array.from({ length: 25 }, (_, i) => { const x = -0.72 + i * 0.06; return [x, 0.965 - 0.38 * x * x - 0.12 * x ** 6]; }), [0.74, 0.60]], dark);
    pen.fill([[-0.62, 0.44], [0.62, 0.44], [0.58, 0.16], [-0.58, 0.16]], second).text('NITRO', [0, 0.275], 0.105, base, { angle: -90, italic: true });
    // The lip of the tail, and the ledge above its bumper.
    const tail = Array.from({ length: 23 }, (_, i) => { const x = -1.1 + i * 0.1, a = Math.min(Math.abs(x), 1); return [x, -2.200 + 0.085 * (x / 0.85) ** 2 + 0.14 * a ** 6]; });
    pen.fill([...tail.filter(([x]) => Math.abs(x) < 0.84), [0.8, -2.5], [-0.8, -2.5]], base);
    pen.text('86', [0, -0.32], 0.34, second, { angle: 90, italic: true });
  });
  ink.front((pen) => {
    pen.fill([[-0.42, 0.62], [0.42, 0.62], [0.42, 0.345], [-0.42, 0.345]], '#1b1c21');
    pen.text('VORTEX', [0, 0.090], 0.050, second, { italic: true }).fill([[-1.1, -0.205], [1.1, -0.205], [1.1, -0.42], [-1.1, -0.42]], dark); });
  ink.rear((pen) => {
    // The back of each arch is black like its side.
    mirrored((m) => pen.fill(m([[0.835, 0.7], [1.2, 0.7], [1.2, -0.5], [0.835, -0.5]]), dark));
    pen.text('NITRO', [0, 0.310], 0.095, second, { italic: true }).text('VORTEX', [0, 0.070], 0.070, second, { italic: true }).fill([[-1.1, -0.070], [1.1, -0.070], [1.1, -0.42], [-1.1, -0.42]], dark); });
  const words = (g, text, size) => { g.font = `italic 900 ${size}px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 4); };
  ink.patch('wing', (g, w, h) => { g.fillStyle = dark; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = second; words(g, 'S I D E W A Y S', 66); });
  for (const name of ['plateL', 'plateR']) ink.patch(name, (g, w, h) => { g.fillStyle = second; g.fillRect(0, 0, w, h); g.fillStyle = third; g.fillRect(0, h * 0.80, w, 10); g.fillStyle = base; g.translate(w * 0.5, h * 0.42); words(g, '86', 88); });
}
