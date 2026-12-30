// A big-engined coupe of the late sixties (tools/cars/muscle.js): its paintwork.
export const LOOK = { colours: { second: '#efe6cf', third: '#1b1c20', dark: '#0d0e10' }, wheel: 'muscle', flake: 0.55 };

export function livery(ink, { second, dark }) {
  const stripes = [[0.050, 0.185], [0.205, 0.222]], mirrored = (fn) => { for (const s of [1, -1]) fn((path) => path.map(([a, b]) => [a * s, b])); };
  ink.sides((pen) => {
    pen.fill([[2.6, -0.42], [-2.6, -0.42], [-2.6, -0.20], [2.6, -0.20]], dark);
    // A pin line under the crease, broken for the wheels.
    pen.line([[0.98, 0.182], [0.4, 0.186], [-0.4, 0.200], [-0.98, 0.212]], 0.010, second);
    pen.disc([0.05, 0.030], 0.200, second).text('33', [0.05, 0.030], 0.205, '#17181b', { squeeze: 0.86 });
    pen.text('TORQUE', [2.08, 0.150], 0.042, second).text('NITRO', [2.08, 0.088], 0.030, second, { italic: true }).text('VELOCE', [-2.10, 0.150], 0.042, second);
    pen.text('427', [1.02, 0.335], 0.050, second, { italic: true });
    pen.gap([[0.62, 0.47], [0.60, 0.20], [0.60, -0.17], [-0.50, -0.17], [-0.565, 0.10], [-0.50, 0.50]]).gap([[0.62, 0.40], [0.98, 0.395]]);
  });
  ink.top((pen) => {
    mirrored((m) => {
      for (const [a, b] of stripes) pen.fill(m([[a, 2.6], [b, 2.6], [b, -2.6], [a, -2.6]]), second);
      pen.gap(m([[0.0, 2.36], [0.70, 2.30], [0.735, 1.7], [0.745, 1.1], [0.755, 0.76]])).gap(m([[0.0, -1.90], [0.60, -1.885], [0.70, -1.98], [0.72, -2.38]]));
    });
    pen.fill([[-0.72, 0.60], ...Array.from({ length: 25 }, (_, i) => { const x = -0.72 + i * 0.06; return [x, 0.850 - 0.25 * x * x - 0.10 * x ** 6]; }), [0.72, 0.60]], dark);
    pen.disc([0, -0.44], 0.26, second).text('33', [0, -0.44], 0.24, '#17181b', { angle: 90, squeeze: 0.86 });
  });
  ink.front((pen) => { mirrored((m) => { for (const [a, b] of stripes) pen.fill(m([[a, 0.62], [b, 0.62], [b, -0.42], [a, -0.42]]), second); }); });
  ink.rear((pen) => {
    mirrored((m) => { for (const [a, b] of stripes) pen.fill(m([[a, 0.62], [b, 0.62], [b, -0.42], [a, -0.42]]), second); });
    pen.fill([[-1.1, -0.10], [1.1, -0.10], [1.1, -0.42], [-1.1, -0.42]], dark);
  });
}
