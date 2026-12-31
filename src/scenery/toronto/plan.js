/**
 * Exhibition Place, read back from the map (map.js) into things to build.
 *
 * Nothing here is laid out by hand: the streets, the lawns, the trees and
 * every wall stand where they do in Toronto, in the circuit's own metres. The
 * front straight runs along +z with the lake to the right and behind.
 */
import * as map from './map.js';

const points = (text, k) => text.split(' ').map((p) => { const [x, z] = p.split(','); return [x / k, z / k]; });
const lines = (text) => text.split('\n').filter(Boolean);
const shapes = (text) => lines(text).map((l) => points(l, 5));

/** Whether a point lies inside an outline. */
export function within(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; }
  return inside;
}
export function bounds(poly) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, x1, z0, z1, w: x1 - x0, d: z1 - z0, x: (x0 + x1) / 2, z: (z0 + z1) / 2 }; }

/** The ground whose make-up is drawn (ground.js): all that can be seen of it from the lap. */
export const AREA = { x0: -432, z0: -976, x1: 432, z1: 432 };
const CELL = 2;

export function planExhibition(frames, armco, lap) {
  const masses = lines(map.MASSES).map((l) => { const [id, home, part, kind, material, colour, low, high, roof, rise, fall, outline, p] = l.split('|'), poly = points(p, 10); return { id, home, whole: part === 'b', kind, material, colour, low: +low, high: +high, roof, rise: +rise || 0, fall: fall === '' ? null : +fall, outline: !!outline, poly, at: bounds(poly) }; });
  const streets = lines(map.STREETS).map((l) => { const [half, one, p] = l.split('|'); return { half: +half, one: one === '1', line: points(p, 5) }; });
  const paths = lines(map.PATHS).map((l) => { const [half, p] = l.split('|'); return { half: +half, line: points(p, 5) }; });
  const gardiner = lines(map.GARDINER).map((l) => { const [up, p] = l.split('|'); return { up: up === '1', line: points(p, 5) }; });
  const moles = lines(map.MOLES).map((l) => { const [kind, p] = l.split('|'); return { shut: kind === 'o', line: points(p, 5) }; });
  const skyline = lines(map.SKYLINE).map((l, i) => { const [high, colour, material, p] = l.split('|'); return { high: +high, colour, material, poly: points(p, 1), id: 5000 + i }; });

  // How far each cell is from the road, and what is built on.
  const W = (AREA.x1 - AREA.x0) / CELL, H = (AREA.z1 - AREA.z0) / CELL, away = new Float32Array(W * H).fill(1e6), taken = new Uint8Array(W * H);
  for (let q = 0; q < frames.length; q += 2) {
    const { pos } = frames[q], k = 26, i0 = Math.floor((pos.x - AREA.x0) / CELL), j0 = Math.floor((pos.z - AREA.z0) / CELL);
    for (let j = Math.max(0, j0 - k); j <= Math.min(H - 1, j0 + k); j++) for (let i = Math.max(0, i0 - k); i <= Math.min(W - 1, i0 + k); i++) { const dx = AREA.x0 + (i + 0.5) * CELL - pos.x, dz = AREA.z0 + (j + 0.5) * CELL - pos.z, d = dx * dx + dz * dz, o = j * W + i; if (d < away[o]) away[o] = d; }
  }
  for (let o = 0; o < away.length; o++) away[o] = Math.sqrt(away[o]);
  const at = (x, z) => { const i = Math.floor((x - AREA.x0) / CELL), j = Math.floor((z - AREA.z0) / CELL); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const near = (x, z) => { const o = at(x, z); return o < 0 ? lap.clear(x, z) : away[o] > 1e2 ? Math.max(50, away[o]) : away[o]; };
  /** Mark every cell inside an outline as built on. */
  function take(poly) {
    const b = bounds(poly);
    for (let j = Math.max(0, Math.floor((b.z0 - AREA.z0) / CELL)); j <= Math.min(H - 1, (b.z1 - AREA.z0) / CELL); j++) for (let i = Math.max(0, Math.floor((b.x0 - AREA.x0) / CELL)); i <= Math.min(W - 1, (b.x1 - AREA.x0) / CELL); i++) if (within(poly, AREA.x0 + (i + 0.5) * CELL, AREA.z0 + (j + 0.5) * CELL)) taken[j * W + i] = 1;
  }
  for (const m of masses) if (m.whole && m.kind !== 'roof') take(m.poly);
  /** Whether anything is built within `room` of a point. */
  function built(x, z, room = 0) { const k = Math.ceil(room / CELL); for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const o = at(x + i * CELL, z + j * CELL); if (o >= 0 && taken[o] && Math.hypot(i, j) * CELL <= room + 1) return true; } return false; }
  const onStreet = (x, z, room) => streets.some(({ half, line }) => line.some(([bx, bz], i) => { if (!i) return false; const [ax, az] = line[i - 1], l2 = (bx - ax) ** 2 + (bz - az) ** 2, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l2 || 1))); return (ax + (bx - ax) * t - x) ** 2 + (az + (bz - az) * t - z) ** 2 < (half + room) ** 2; }));

  // What the map leaves blank along the water is grass: the park at the end of
  // the drive, and the islands of Ontario Place.
  const lawns = shapes(map.LAWNS), shore = points(map.SHORE, 5), from = shore.findIndex(([x, z]) => z > -1300), to = shore.findIndex(([x, z], i) => i > from && z > -340), park = shore.slice(from, to + 1);
  lawns.push([...park, [-172, -319], [-128, -640], [30, -1280]], [[-440, -980], [-440, 60], [-300, 60], [-262, -200], [-300, -480], [-300, -980]]);

  const loop = frames.filter((_, i) => i % 3 === 0).map((f) => [f.pos.x, f.pos.z]);
  return {
    masses, names: map.NAMES, of: (home) => masses.filter((m) => m.home === home || m.id === home), streets, paths, gardiner, moles, skyline,
    lawns, beds: shapes(map.BEDS), woods: shapes(map.WOODS), lots: shapes(map.LOTS), pitches: shapes(map.PITCHES), rails: shapes(map.RAILS), hedges: lines(map.HEDGES).map((l) => points(l, 10)),
    shore, islet: points(map.ISLET, 5), trees: points(map.TREES, 5), lamps: points(map.LAMPS, 5), poles: points(map.POLES, 10),
    paved: [[-8, -246], [-8, -18], [-41, -18], [-41, -246]],
    loop, beside: lap.beside, bend: lap.bend, lap: lap.length, length: lap.length, near, take, built, onStreet, area: AREA,
  };
}
