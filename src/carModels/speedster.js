// An open sports racer of the fifties (tools/cars/roadster.js): its paintwork.
export const LOOK = { colours: { second: '#ece5d0', third: '#e8b51c', dark: '#121315' }, wheel: 'speedster', flake: 0.25 };

export function livery(ink, { second, third, dark }, { height, reach, paths }) {
  const wrap = { height, reach, lean: 0 };
  ink.slash(2.6, 1.66, third, wrap); ink.slash(1.615, 1.575, second, wrap);
  ink.sides((pen) => {
    pen.disc([0.04, 0.045], 0.172, second).text('61', [0.04, 0.045], 0.185, dark, { squeeze: 0.88 });
    pen.gap([[0.44, 0.27], [0.45, 0.02], [0.43, -0.17], [-0.40, -0.17], [-0.52, 0.02], [-0.49, 0.29]]).line([[-0.30, 0.20], [-0.41, 0.20]], 0.016, '#c9ccd0');
    pen.text('TORQUE', [-0.68, 0.055], 0.030, second);
    pen.fill([[2.5, -0.42], [-2.5, -0.42], [-2.5, -0.17], [2.5, -0.19]], dark);
  });
  ink.top((pen) => {
    pen.line([...paths.cockpit, paths.cockpit[0]], 0.034, '#2a1d13', true);
    pen.disc([0, 1.17], 0.205, second).text('61', [0, 1.17], 0.215, dark, { angle: -90, squeeze: 0.88 });
    pen.disc([0, -1.42], 0.165, second).text('61', [0, -1.42], 0.170, dark, { angle: 90, squeeze: 0.88 });
    for (const s of [1, -1]) {
      const m = (path) => path.map(([x, z]) => [x * s, z]);
      pen.gap(m([[0, 1.52], [0.36, 1.49], [0.47, 1.36], [0.52, 0.62], [0.42, 0.565], [0, 0.565]]));
      // Leather straps, and a row of louvres.
      pen.line(m([[0.400, 1.475], [0.388, 0.60]]), 0.028, '#5b3a21').disc([0.400 * s, 1.475], 0.022, '#b9bcc0').disc([0.388 * s, 0.60], 0.022, '#b9bcc0').disc([0.394 * s, 0.98], 0.016, '#b9bcc0');
      for (let i = 0; i < 8; i++) pen.fill(m([[0.235, 0.90 - i * 0.036], [0.345, 0.90 - i * 0.036], [0.345, 0.888 - i * 0.036], [0.235, 0.888 - i * 0.036]]), 'rgba(8,10,10,0.8)');
      pen.gap(m([[0, -1.74], [0.40, -1.71], [0.49, -1.55], [0.50, -0.62]]));
    }
  });
  ink.rear((pen) => { pen.text('61', [-0.36, 0.10], 0.085, second).text('VELOCE', [0.22, 0.13], 0.042, second, { italic: true }); });
}
