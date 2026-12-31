/**
 * What each circuit is known by: which building stands where, with the yard
 * behind it, the cars of whoever works there and the lane that leads away.
 * Also what the country round it needs to look lived in: farms and huts out
 * on the land, fields of parked cars, a camp.
 *
 * s, side and gap as for the stands (stands/plan.js); turn: degrees off facing
 * the road; the yard and the lane are in the building's own frame.
 */
import { outline } from '../city/fabric.js';
import { camper, clubhouse, farm, hut, lodge, lookout, pylon, station, villa } from './landmarks.js';

const { rect } = outline;
const BUILD = { clubhouse, farm, hut, lodge, lookout, pylon, station, villa };
const GRAVEL = 0xb3a78f, STONES = 0xa9a69b, TAR = 0x6b6963, SAND = 0xcdb08a;

export const PLACES = {
  gp: [
    { what: 'clubhouse', s: 690, side: -1, gap: 17, yard: [17.5, -15, 41, 1, TAR], cars: 12, lane: [[41, -9], [58, -14], [66, -34], [60, -70], [74, -120]] },
    { what: 'parking', s: 560, side: -1, gap: 13, cols: 26, rows: 4, fill: 0.86 },
    { what: 'parking', s: 340, side: 1, gap: 14, cols: 14, rows: 2, fill: 0.7 },
    { what: 'farm', s: 1190, side: 1, gap: 78, turn: 24, far: true, house: true },
    { what: 'farm', s: 2170, side: -1, gap: 84, turn: -30, far: true },
  ],
  parco: [
    { what: 'villa', s: 300, side: 1, gap: 17, yard: [-37, -13, -15, 2, GRAVEL], cars: 9, lane: [[-37, -5], [-50, -8], [-62, -26], [-58, -60], [-76, -110]] },
    { what: 'parking', s: 2300, side: 1, gap: 14, cols: 22, rows: 2, fill: 0.8 },
    { what: 'farm', s: 860, side: 1, gap: 80, turn: 18, far: true, house: true },
  ],
  brands: [
    { what: 'clubhouse', s: 300, side: -1, gap: 17, yard: [17.5, -15, 41, 1, TAR], cars: 12, lane: [[41, -9], [58, -14], [66, -34], [60, -70], [74, -120]] },
    { what: 'parking', s: 2440, side: -1, gap: 15, cols: 20, rows: 3, fill: 0.84 },
    { what: 'camp', s: 1240, side: -1, gap: 17, long: 90 },
    { what: 'farm', s: 1760, side: -1, gap: 76, turn: 20, far: true, house: true },
  ],
  zee: [
    { what: 'clubhouse', s: 1010, side: -1, gap: 17, yard: [17.5, -15, 41, 1, TAR], cars: 12, lane: [[41, -9], [58, -14], [66, -34]] },
    { what: 'parking', s: 2330, side: -1, gap: 15, cols: 22, rows: 3, fill: 0.84 },
    { what: 'camp', s: 1300, side: -1, gap: 16, long: 100 },
  ],
  sprint: [
    { what: 'pylon', s: 128, side: 1, gap: 9 },
    { what: 'lookout', s: 124, side: -1, gap: 27 },
    { what: 'camp', s: 300, side: 1, gap: 15, long: 210 },
    { what: 'camp', s: 860, side: 1, gap: 15, long: 260 },
    { what: 'parking', s: 640, side: 1, gap: 16, cols: 30, rows: 4, fill: 0.8 },
    { what: 'farm', s: 470, side: -1, gap: 82, turn: 20, far: true, house: true },
    { what: 'farm', s: 1040, side: -1, gap: 96, turn: -24, far: true },
    { what: 'farm', s: 1230, side: -1, gap: 90, turn: 12, far: true, house: true },
  ],
  alpine: [
    { what: 'lodge', s: 153, side: 1, gap: 16, yard: [12, -15, 31, 1, STONES], cars: 8, lane: [[31, -7], [46, -10], [58, -24], [56, -52], [70, -90]] },
    ...[[600, -1, 62], [622, -1, 80], [640, -1, 60], [1072, 1, 46], [1090, 1, 62], [1112, 1, 50], [1470, -1, 70], [1840, 1, 60], [2090, 1, 52], [2112, 1, 70], [2330, 1, 74], [2600, 1, 58], [300, -1, 56], [860, -1, 90]].map(([s, side, gap], i) => ({ what: 'hut', s, side, gap, turn: 20 - i * 37 % 50, far: true, barn: i % 3 === 1 })),
  ],
  dunes: [
    { what: 'station', s: 226, side: 1, gap: 18, yard: [13, -9, 33, 7, SAND], cars: 7, lane: [[33, -2], [48, -4], [62, -18], [60, -50], [80, -100]] },
    { what: 'station', s: 2333, side: 1, gap: 18, yard: [-33, -9, -13, 7, SAND], cars: 5, lane: [[-33, -2], [-50, -6], [-60, -26], [-54, -70]] },
  ],
};

/** A row or more of cars on the grass, parked by a man with a flag, so not quite straight. */
function parking(at, { r, cars, out }, { cols, rows, fill }) {
  const pitch = 2.75, x = cols * pitch / 2, depth = (row) => -2.6 - Math.floor(row / 2) * 16.6 - (row % 2) * 5.6;
  for (let row = 0; row < rows; row++) for (let i = 0; i < cols; i++) {
    if (r() > fill) continue;
    const [wx, wz] = at.to(-x + (i + 0.5) * pitch + (r() - 0.5) * 0.24, depth(row) + (r() - 0.5) * 0.5); cars.add(wx, wz, at.at[2] + (row % 2 ? 0 : Math.PI) + (r() < 0.16 ? Math.PI : 0) + (r() - 0.5) * 0.05);
    if (r() < 0.07) out.person({ x: -x + i * pitch, y: 0, z: depth(row) + (row % 2 ? 1 : -1) * 3.2 + r(), yaw: r() * 6.28, standing: true });
  }
  return { x0: -x - 1, x1: x + 1, z0: depth(rows - 1) - 3.2, z1: 0.4, top: 2 };
}

/**
 * @param {object} kit  what trackside/index.js builds with; `busy` and `fences` are its lists of stretches of the lap
 * @returns {{ venues, taken, lanes }}  the landmarks themselves, everything else that is built on, and the lanes
 */
export function addPlaces(id, { f, r, cars, site, lap, D, busy, fences }) {
  const venues = [], taken = [], lanes = [], high = (x, z) => D.terrain?.height(x, z) ?? 0;
  const print = (at, b, top, y = 0) => { const [x, z] = at.to((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); return { x, z, yaw: at.at[2], width: b.x1 - b.x0, depth: b.z1 - b.z0, minY: y - 0.2, maxY: y + top }; };
  const roadClear = (p) => { const c = Math.cos(p.yaw), k = Math.sin(p.yaw); let m = Infinity; for (const { pos } of lap.frames) { const dx = pos.x - p.x, dz = pos.z - p.z, u = c * dx - k * dz, v = k * dx + c * dz; m = Math.min(m, Math.hypot(Math.max(0, Math.abs(u) - p.width / 2), Math.max(0, Math.abs(v) - p.depth / 2))); } return m; };
  let number = 70;

  for (const P of PLACES[id] ?? []) {
    let at = site(P.s, P.side, P.gap, (P.turn ?? 0) * Math.PI / 180), y = 0, fall = 0;
    if (P.far) {
      // Out on the land: the most level spot thereabouts, and the foot of the walls goes down to the lowest corner.
      const [w, d] = P.what === 'hut' ? [4, 5] : [15, 24]; let best = null;
      for (let k = 0; k < 26; k++) {
        const here = k ? site(P.s + (r() - 0.5) * 70, P.side, P.gap + r() * 46, (P.turn ?? 0) * Math.PI / 180 + (r() - 0.5) * 0.5) : at, all = [[0, 0], [-w, 0], [w, 0], [w, -d], [-w, -d], [0, -d]].map(([a, b]) => high(...here.to(a, b)));
        const near = Math.min(...[[-w, 2], [w, 2], [w, -d], [-w, -d]].map(([a, b]) => lap.clear(...here.to(a, b)))); if (near < D.armco + 30) continue;
        const drop = Math.max(...all) - Math.min(...all); if (!best || drop < best.drop) best = { here, drop, y: Math.max(...all) }; if (drop < 0.5) break;
      }
      if (!best) continue; at = best.here; y = best.y; fall = best.drop;
    }
    at.open(number++, y);
    if (P.what === 'parking') { taken.push({ ...print(at, parking(at, { r, cars, out: at }, P), 2), room: 4 }); continue; }
    if (P.what === 'camp') { taken.push(...camp(P)); continue; }
    const b = BUILD[P.what]({ f, out: at, r }, { ...P, foot: 1.0 + fall }), p = print(at, b, b.top, y);
    if (P.far) { taken.push(p); if (P.what === 'hut') continue; farmyard(at, b, P); continue; }
    if (P.what === 'pylon') { taken.push(p); continue; }
    busy[P.side].push([P.s + Math.min(b.x0, -b.x1) - 3, P.s + Math.max(b.x1, -b.x0) + 3]);
    fences[P.side].push([P.s - 34, P.s + 34]);
    // For the checks: how far the middle of the road keeps from it (world-audit.mjs).
    let frameIndex = 0, near = Infinity; lap.frames.forEach(({ pos }, i) => { const d = (pos.x - p.x) ** 2 + (pos.z - p.z) ** 2; if (d < near) { near = d; frameIndex = i; } });
    venues.push({ ...p, roadClearance: roadClear(p), frameIndex });
    if (P.yard) yard(at, P);
  }

  /** The yard, with the cars nose to its back edge. */
  function yard(at, { yard: [x0, z0, x1, z1, colour], cars: n, lane }) {
    f.dim = 0; f.lid(rect(x0, z0, x1, z1), 0.028, 'plaster', { colour }); taken.push({ ...print(at, { x0, x1, z0, z1 }, 2.2) });
    const pitch = 2.8, slots = []; for (let x = x0 + 2; x < x1 - 1.4; x += pitch) slots.push([x, z0 + 2.7, Math.PI], [x, z1 - 2.7, 0]); for (let k = 0; k < n && slots.length; k++) { const [x, z, yaw] = slots.splice(Math.floor(r() * slots.length), 1)[0], [wx, wz] = at.to(x, z); cars.add(wx, wz, at.at[2] + yaw + (r() < 0.25 ? Math.PI : 0) + (r() - 0.5) * 0.06); }
    if (lane) lanes.push(lane.map(([x, z]) => at.to(x, z)));
  }

  /** A farm's track runs out from the barn doors and round the house. */
  function farmyard(at, b) { lanes.push([[0, 1], [3, 9], [20, 13], [34, 2], [44, -24], [64, -58], [70, -110]].map(([x, z]) => at.to(x, z))); }

  /** Motorhomes backed up to the fence, whoever came first nearest. */
  function camp({ s, side, gap, long }) {
    const list = []; for (let a = s - long / 2; a < s + long / 2;) {
      const at = site(a, side, gap + r() * 1.6, (r() - 0.5) * 0.22), tent = r() < 0.3; if (r() < 0.12) { a += 9; continue; }
      if (lap.clear(...at.to(0, -8)) < D.armco + 8) { a += 6; continue; }
      at.open(number++); const b = camper({ f, out: at, r, cars }, { tent }); list.push({ ...print(at, b, b.top), room: 5 }); a += (b.x1 - b.x0) + 0.8 + r() * r() * 7;
      if (r() < (b.towed ? 0.9 : tent ? 0.6 : 0.15)) { const [x, z] = at.to(b.x0 + 2.4, b.z0 - 1.6); cars.add(x, z, at.at[2] + Math.PI / 2 + (r() - 0.5) * 0.3); }
    }
    return list;
  }

  return { venues, taken, lanes };
}
