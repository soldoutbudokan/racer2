// A rear-engined coupe of the seventies (tools/cars/flatsix.js): its paintwork.
export const LOOK = { colours: { second: '#17305f', third: '#cf2328', dark: '#101114' }, wheel: 'flatsix' };
const SKY = '#4f9fd6';

export function livery(ink, { second, third, dark }) {
  const mirrored = (fn) => { for (const s of [1, -1]) fn((path) => path.map(([a, b]) => [a * s, b]), s); };
  ink.sides((pen) => {
    pen.fill([[2.6, -0.42], [-2.6, -0.42], [-2.6, -0.185], [2.6, -0.185]], dark);
    // Three bands low on the doors that climb over the rear wheel.
    const band = (a, b, colour) => pen.fill([[2.6, a], [0.35, a], [-0.35, a + 0.045], [-0.80, a + 0.190], [-1.30, a + 0.330], [-1.72, a + 0.375], [-1.80, b + 0.382], [-1.30, b + 0.330], [-0.80, b + 0.190], [-0.35, b + 0.045], [0.35, b], [2.6, b]], colour);
    band(-0.130, -0.065, second); band(-0.052, -0.012, SKY); band(0.001, 0.041, third);
    pen.disc([0.17, 0.200], 0.172, '#fbfaf6').disc([0.17, 0.200], 0.172, 'rgba(0,0,0,0)', dark).text('59', [0.17, 0.200], 0.185, '#101014', { squeeze: 0.88 });
    pen.text('AERO', [-0.24, 0.310], 0.062, second, { italic: true }).text('VELOCE', [1.80, 0.105], 0.034, second, { italic: true }).text('APEX', [0.62, 0.105], 0.040, second, { italic: true });
    pen.gap([[0.62, 0.52], [0.63, 0.30], [0.60, -0.10], [-0.36, -0.10], [-0.42, 0.10], [-0.39, 0.55]]);
    pen.disc([0.90, 0.415], 0.034, 'rgba(0,0,0,0)', 'rgba(20,20,22,0.7)');
  });
  ink.top((pen) => {
    mirrored((m) => {
      pen.gap(m([[0.0, 1.995], [0.36, 1.95], [0.455, 1.60], [0.50, 1.10], [0.545, 0.86], [0.30, 0.915], [0.0, 0.935]]));
      pen.gap(m([[0.0, -1.335], [0.47, -1.335]]));
    });
    // The bands again, off the middle, from the nose over the roof.
    for (const [a, b, c] of [[-0.30, -0.18, second], [-0.165, -0.095, SKY], [-0.080, -0.010, third]]) pen.fill([[a, 2.6], [b, 2.6], [b, -2.6], [a, -2.6]], c);
    pen.fill([[-0.73, 0.66], ...Array.from({ length: 25 }, (_, i) => { const x = -0.72 + i * 0.06; return [x, 0.930 - 0.34 * x * x - 0.10 * x ** 6]; }), [0.73, 0.66]], dark);
    pen.disc([0.225, 1.60], 0.0001, dark).disc([0, -0.30], 0.235, '#fbfaf6').disc([0, -0.30], 0.235, 'rgba(0,0,0,0)', dark).text('59', [0, -0.30], 0.250, '#101014', { angle: 90, squeeze: 0.88 });
    pen.text('TORQUE', [0.50, -2.08], 0.0001, dark);
  });
  ink.front((pen) => {
    for (const [a, b, c] of [[-0.30, -0.18, second], [-0.165, -0.095, SKY], [-0.080, -0.010, third]]) pen.fill([[a, 0.62], [b, 0.62], [b, 0.052], [a, 0.052]], c);
    pen.gap([[-0.82, 0.052], [0.82, 0.052]]).fill([[-1.1, -0.185], [1.1, -0.185], [1.1, -0.42], [-1.1, -0.42]], dark);
  });
  ink.rear((pen) => {
    pen.fill([[-1.1, -0.120], [1.1, -0.120], [1.1, -0.42], [-1.1, -0.42]], dark).gap([[-0.86, 0.090], [0.86, 0.090]]);
    pen.text('TORQUE', [0, 0.020], 0.085, second, { italic: true }).text('59', [0.0, 0.330], 0.100, '#101014');
  });
}
