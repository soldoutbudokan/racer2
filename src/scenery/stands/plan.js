/**
 * Where the stands are.
 *
 * s: metres round the lap; side: +1 the driver's right, -1 the left; gap:
 * metres from the barrier to the front row's wall. A stand is straight and
 * touches the curve of the road at s, so on the outside of a corner it is
 * always clear of it.
 *
 * The main stand keeps far enough back that its roof throws its shade on the
 * run-off and leaves the grid in the sun.
 */
export const STANDS = {
  gp: [
    { kind: 'tribune', s: 30, side: -1, gap: 9.4, long: 152, rows: 13, base: 1.4, scheme: 'blue', name: 0, fill: 0.84, roof: { edge: -3.4, columns: 0x6fb2cf } },
    { kind: 'terrace', s: 236, side: -1, gap: 9, long: 58, rows: 15, scheme: 'white', fill: 0.7 },
    { kind: 'scaffold', s: 402, side: -1, gap: 7, long: 46, rows: 9, scheme: 'red', fill: 0.72 },
    { kind: 'tribune', s: 897, side: -1, gap: 8, long: 62, rows: 12, scheme: 'green', name: 1, fill: 0.76, roof: { edge: -3 } },
    { kind: 'scaffold', s: 1284, side: 1, gap: 7, long: 44, rows: 9, scheme: 'blue', fill: 0.66 },
    { kind: 'terrace', s: 2046, side: -1, gap: 8, long: 52, rows: 13, scheme: 'grey', fill: 0.6 },
  ],
  sprint: [
    { kind: 'tribune', s: 18, side: -1, gap: 7.5, long: 118, rows: 14, base: 1.5, scheme: 'red', name: 6, fill: 0.84, roof: { edge: -3.4 } },
    { kind: 'terrace', s: 96, side: -1, gap: 7.5, long: 48, rows: 15, scheme: 'white', fill: 0.7 },
    { kind: 'terrace', s: 152, side: -1, gap: 7.5, long: 48, rows: 15, scheme: 'white', fill: 0.6 },
    { kind: 'terrace', s: 1384, side: -1, gap: 7.5, long: 48, rows: 15, scheme: 'white', fill: 0.66 },
    { kind: 'terrace', s: 1328, side: -1, gap: 7.5, long: 48, rows: 15, scheme: 'white', fill: 0.5 },
    { kind: 'scaffold', s: 736, side: -1, gap: 8, long: 60, rows: 10, scheme: 'blue', fill: 0.62 },
  ],
  parco: [
    { kind: 'tribune', s: 26, side: -1, gap: 9.4, long: 146, rows: 13, base: 1.4, scheme: 'green', name: 5, fill: 0.86, roof: { edge: -3.4 } },
    { kind: 'terrace', s: 436, side: 1, gap: 9, long: 54, rows: 12, scheme: 'grey', fill: 0.66 },
    { kind: 'scaffold', s: 1256, side: 1, gap: 7, long: 46, rows: 9, scheme: 'red', fill: 0.7 },
    { kind: 'scaffold', s: 1990, side: -1, gap: 9, long: 38, rows: 8, scheme: 'green', fill: 0.6 },
    { kind: 'terrace', s: 2676, side: 1, gap: 8, long: 60, rows: 14, scheme: 'white', fill: 0.74 },
  ],
  brands: [
    { kind: 'tribune', s: 22, side: -1, gap: 9.4, long: 128, rows: 13, base: 1.4, scheme: 'red', name: 3, fill: 0.86, roof: { edge: -3.4 } },
    { kind: 'terrace', s: 208, side: -1, gap: 9, long: 56, rows: 13, scheme: 'white', fill: 0.78 },
    { kind: 'scaffold', s: 372, side: -1, gap: 7, long: 34, rows: 9, scheme: 'blue', fill: 0.7 },
    { kind: 'scaffold', s: 1338, side: -1, gap: 7, long: 42, rows: 9, scheme: 'green', fill: 0.6 },
    { kind: 'terrace', s: 2330, side: -1, gap: 8, long: 54, rows: 12, scheme: 'grey', fill: 0.66 },
  ],
  zee: [
    { kind: 'tribune', s: 22, side: -1, gap: 9.4, long: 124, rows: 13, base: 1.4, scheme: 'orange', name: 2, fill: 0.9, roof: { edge: -3.4 }, keen: 0.62 },
    { kind: 'terrace', s: 352, side: -1, gap: 7, long: 50, rows: 13, scheme: 'orange', fill: 0.86, keen: 0.7 },
    { kind: 'scaffold', s: 700, side: -1, gap: 7, long: 46, rows: 10, scheme: 'blue', fill: 0.8, keen: 0.6 },
    { kind: 'scaffold', s: 1560, side: -1, gap: 7, long: 44, rows: 9, scheme: 'orange', fill: 0.74, keen: 0.55 },
    { kind: 'terrace', s: 2480, side: -1, gap: 7, long: 54, rows: 12, scheme: 'white', fill: 0.8, keen: 0.6 },
  ],
  // Scaffold, as every stand at a street race is.
  toronto: [
    { kind: 'scaffold', s: -168, side: -1, gap: 2.6, long: 104, rows: 17, scheme: 'white', name: 0, fill: 0.86 },
    { kind: 'scaffold', s: 30, side: 1, gap: 2.8, long: 62, rows: 14, scheme: 'white', fill: 0.84 },
  ],
  downtown: [
    { kind: 'terrace', s: 2568, side: 1, gap: 4.6, long: 96, rows: 14, base: 2.3, rise: 0.44, scheme: 'white', fill: 0.78 },
    { kind: 'terrace', s: 58, side: 1, gap: 4.6, long: 92, rows: 14, base: 2.3, rise: 0.44, scheme: 'white', fill: 0.84 },
  ],
};
/** How far back a stand reaches from its front, for the checks. */
export const depthOf = ({ kind, rows, roof }) => (kind === 'scaffold' ? 1.9 + rows * 0.76 : 2.1 + rows * 0.8) + (roof ? 1.8 : 0.2);
