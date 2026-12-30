/**
 * Everything people have put up beside the road for the race: the debris
 * fence, hoardings, braking boards, marshals and their posts, the gantry over
 * the line, the stands, the pits, flags and tents.
 *
 * It is all drawn into the same few things: solid parts into the town's fabric
 * (city/fabric.js), lettering onto one sheet (signs.js), people into the crowd
 * (crowd/index.js). A few hundred objects come to a couple of dozen draws.
 */
import * as THREE from 'three';
import { makeFacadeMaterial, town as glass } from '../city/facade.js';
import { makeFabric, outline } from '../city/fabric.js';
import { makeCrowd } from '../crowd/index.js';
import { addFence } from '../fence.js';
import { resample } from '../lanes.js';
import { makeFlags } from './flags.js';
import { buildPits, LANE, lorry, pitLane, PITS, TEAMS } from './pit.js';
import { chair } from './landmarks.js';
import { addPlaces } from './places.js';
import { makeSites } from './site.js';
import { bridge, cameraTower, control, gantry, marshalPost } from './structures.js';
import { hospitality, pagoda } from './tents.js';
import { addTyreWalls } from './tyres.js';
import { makeCars } from './vehicles.js';
import { makeRandom } from '../rng.js';
import { countSign, makeSigns, SHEET_COUNT, sheetSign, signSheet, wordSign } from '../signs.js';
import { buildStands } from '../stands/index.js';
import { STANDS } from '../stands/plan.js';

const { rect } = outline;
/** Footbridges: metres round the lap, and whose name hangs on them. */
const BRIDGES = { zee: [{ s: 1180, row: 4 }], brands: [{ s: 1120, row: 2 }], gp: [{ s: 806, row: 1 }], parco: [{ s: 1806, row: 3 }] };
const CLOTH = [[0xb3201f, 0xf1efe8], [0x18335a, 0xe2a72c], [0x0d5f52, 0xf1efe8], [0xe0a51d, 0x1c1d20], [0xf1efe8, 0x3f8fc4], [0x1c1d20, 0xf1efe8]];

/** Stretches of the lap [from, to] in metres, joined where they overlap or nearly meet. */
function joined(list, length, gap = 45) {
  const cells = new Uint8Array(Math.ceil(length)); for (const [a, b] of list) for (let s = Math.floor(a); s <= b; s++) cells[((s % cells.length) + cells.length) % cells.length] = 1;
  for (let s = 0, empty = gap; s < cells.length * 2; s++) { const at = s % cells.length; if (!cells[at]) { empty++; continue; } if (empty && empty < gap) for (let k = 1; k <= empty; k++) cells[(at - k + cells.length) % cells.length] = 1; empty = 0; }
  const out = []; let from = null; for (let s = 0; s <= cells.length; s++) { if (s < cells.length && cells[s]) from ??= s; else if (from !== null) { out.push([from, s - 1]); from = null; } }
  if (out.length > 1 && out[0][0] === 0 && out[out.length - 1][1] >= cells.length - 2) { const last = out.pop(); out[0][0] = last[0] - cells.length; }
  return out;
}

/** A bed sheet with something painted on it, tied to the fence at its corners and in the middle. */
function bedSheet(here, r, k) {
  const half = 1.5 + r() * 0.6, high = half / 2, y = 1.0 + r() * 0.5, N = 8, phase = r() * 6.28, down = 0.05 + r() * 0.05;
  const x = (t) => (t * 2 - 1) * half, hem = (t) => y - down * Math.abs(Math.sin(t * Math.PI * 2)), out = (t, up) => 0.02 + (up ? 0.018 : 0.045) * (1 + Math.sin(t * 11 + phase));
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; here.sign([x(a), hem(a), out(a, 0)], [x(b), hem(b), out(b, 0)], [x(b), hem(b) + high, out(b, 1)], [x(a), hem(a) + high, out(a, 1)], sheetSign(k, a, b), { both: true }); }
}

/** The corners worth a warning: where each begins, how tight it gets, and its outside. */
export function cornersOf(lap) {
  const list = [], step = 3; let k = 0; const bend = (s) => lap.bend(s);
  while (k < lap.length) {
    if (Math.abs(bend(k)) > 0.0045) { let e = k, peak = 0, at = k; const way = Math.sign(bend(k)); while (e < lap.length + 60 && bend(e) * way > 0.002) { if (Math.abs(bend(e)) > peak) { peak = Math.abs(bend(e)); at = e; } e += step; } if (e - k > 12) list.push({ s: k, end: e, at, peak, outside: -way }); k = e + 14; } else k += step;
  }
  return list.sort((a, b) => b.peak - a.peak);
}

/** All of it for a circuit in open country. */
export function dressCircuit(group, lap, theme, D) {
  const fabric = makeFabric(makeFacadeMaterial()), signs = makeSigns(signSheet('track'), { name: 'boards' }), crowd = makeCrowd(group, 'people');
  glass.uStreet.value = 0; glass.tStreet.value = null;       // no street for its windows to mirror
  const built = addTrackside(group, lap, theme, D.id, { fabric, signs, crowd }, D);
  fabric.finish(group, 'trackside'); signs.finish(group); crowd.finish();
  return { ...built, show(renderer, camera) { crowd.show(renderer); built.park(camera); } };
}

/**
 * @param {object} kit  { fabric, signs, crowd }: opened by the caller, who also finishes them
 * @returns {{ footprints, venues, lanes, busy, boards }}  ground that is built on (clearing.js): the pits, the stands and the rest;
 *   the buildings the circuit is known by; the lanes out to them, as lines of points; the
 *   stretches of the lap that are taken, for each side; and `park(camera)`, for the parked cars
 *   before a view is drawn (vehicles.js)
 */
export function addTrackside(group, lap, theme, id, { fabric: f, signs, crowd }, D) {
  const r = makeRandom(`trackside ${id}`), { armco } = D, corners = cornersOf(lap), flags = makeFlags(group), { site, footprints } = makeSites({ lap, f, signs, crowd, group }), fences = { 1: [], [-1]: [] }, busy = { 1: [], [-1]: [] };
  const town = !!(theme.town || theme.exhibition);
  const between = (a, b) => a + r() * (b - a), free = (side, a, b) => !busy[side].some(([c, d]) => { for (const k of [-lap.length, 0, lap.length]) if (a < d + k && b > c + k) return true; return false; });
  /** A strip of tarmac on the grass through points of the map, with a line along each edge. */
  function paved(points, here, half, number) {
    if (points.length < 3) return; const [x0, z0, yaw] = here.at, c = Math.cos(yaw), k = Math.sin(yaw), line = resample(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), 2.5), rows = (from, to, y) => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; return [from, to].map((o) => { const dx = p.x + nx * o - x0, dz = p.z + nz * o - z0; return [c * dx - k * dz, y, k * dx + c * dz]; }); });
    f.begin(x0, z0, yaw, number); f.skin(rows(-half, half, 0.024), 'plaster', { colour: 0x8b8984 }); for (const e of [-1, 1]) f.skin(rows(e * (half - 0.22) - 0.06, e * (half - 0.22) + 0.06, 0.031), 'plaster', { colour: 0xd8d8d2 });
    for (let i = 0; i + 4 < line.length; i += 4) { const a = line[i], b = line[i + 4]; footprints.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(b.x - a.x, b.z - a.z), width: half * 2, depth: a.distanceTo(b) + 1, minY: 0, maxY: 0.3 }); }
  }

  // ---- stands ----
  const stands = (STANDS[id] ?? []).map((S) => { const { p, at } = site(S.s, S.side, S.gap); return { ...S, x: p.x, z: p.z, yaw: at[2] }; });
  footprints.push(...buildStands(group, f, signs, crowd, stands));
  for (const S of stands) {
    fences[S.side].push([S.s - S.long / 2 - 22, S.s + S.long / 2 + 22]); busy[S.side].push([S.s - S.long / 2 - 4, S.s + S.long / 2 + 4]);
    if (town) continue;
    // Flags over the back row, and where there is room a tent or two beside it.
    const { to } = site(S.s, S.side, S.gap), last = footprints[footprints.length - stands.length + stands.indexOf(S)], back = -last.depth + 1; if (S.roof || r() < 0.7) for (let x = -S.long / 2 + 3; x <= S.long / 2 - 2; x += S.roof ? 12.2 : 9.4) { const [fx, fz] = to(x, back), y = last.maxY - (S.roof ? 1.1 : 0.4), [one, two] = CLOTH[Math.floor(r() * CLOTH.length)]; f.begin(fx, fz, S.yaw); f.post(0, 0, 0.035, y, y + 4.2, 'metal', { colour: 0xd9dbda, sides: 5, foot: 0.05 }); flags.add(fx, y + 4.1, fz, one, two, { wide: 1.9 }); }
  }

  // ---- the pits ----
  const P = PITS[id];
  if (P) {
    const { side, middle, long } = P, wall = 1.6, here = site(middle, side, wall + LANE), first = side * (long / 2);       // the end one comes to first
    // The yard at the end you come to first, as far as the next bit of circuit lets it reach.
    const roomy = (x, z, room) => lap.clear(...here.to(x, z)) > armco + room; let yard = 34; while (yard > 6 && ![-17, -9, 0].every((z) => roomy(first + side * yard, z, 1.5))) yard -= 1;
    here.open(30); if (!town) f.lid(rect(Math.min(-long / 2 - 3, first + side * yard), -17, Math.max(long / 2 + 3, first + side * yard), 0.4), 0.02, 'concrete', { colour: 0xbdb9ad });
    const { flags: [high, back] } = buildPits({ f, out: here, r, S: P }); busy[side].push([middle - long / 2 - 36, middle + long / 2 + 12]); fences[side].push([middle - long / 2 - 36, middle + long / 2 + 4]);
    here.print(-long / 2 - 5, -16.2, long / 2 + 5, LANE + 0.4, 14.2);
    const [x, z] = here.to(0, LANE / 2), mesh = new THREE.Mesh(new THREE.PlaneGeometry(long + 10, LANE - 0.02).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: pitLane(long + 10, 24, r), roughness: 0.86, envMapIntensity: 0.5 })); mesh.position.set(x, 0.035, z); mesh.rotation.y = here.at[2]; mesh.name = 'pit-lane'; mesh.receiveShadow = true; mesh.userData.wet = 'paving'; group.add(mesh);
    // Race control at the far end, which is the end you see from the grid.
    const tower = site(middle + long / 2 + 9.6, side, wall + LANE + 1); tower.open(36); control(f, 11, 11, P.over === 'terrace' ? 22 : 17, P.wall); tower.print(-6, -21, 6, 1, 33);
    // The teams' lorries, side by side at the near end.
    for (let k = 0; k < 6 && 9.9 + k * 4.3 < yard; k++) { const [px, pz] = here.to(first + side * (8.2 + k * 4.3), -4.6 + (r() - 0.5) * 0.7); if (lap.clear(px, pz) < armco + 11.5) break; const yaw = here.at[2] + (r() - 0.5) * 0.02; f.begin(px, pz, yaw, 80 + k); signs.begin(px, pz, yaw); lorry(f, (a, b, c, d, spot) => signs.board(a, b, c, d, spot), k * 5 + 1); }
    here.print(Math.min(first, first + side * yard), -13.4, Math.max(first, first + side * yard), 4, 4.2);
    // Where they eat and sign things: past the tower, or in town behind the pits, looking at the bay.
    for (let k = 0; k < P.units; k++) {
      const unit = town ? site(middle - 44 + k * 16, side, wall + LANE + 30, Math.PI) : site(middle + long / 2 + 25 + k * 15.6, side, wall + LANE + 1.2); if (![[-7, -9], [7, -9], [7, 4], [-7, 4]].every((p) => lap.clear(...unit.to(...p)) > armco + 5)) break;
      unit.open(88 + k); const [colour] = TEAMS[(k * 3 + 1) % TEAMS.length]; hospitality(f, unit, r, [colour, (k * 3 + 1) % TEAMS.length]); unit.print(-7.2, -8.8, 7.2, 3.8, 7.4);
    }
    // The lane goes on past both ends, and round to the back.
    if (!town) for (const e of [-1, 1]) {
      const from = e > 0 ? middle + long / 2 + 4 : middle - long / 2 - 4, along = e > 0 ? 24 + P.units * 15.6 : 6 + yard, turns = [[0, 4.65], [along * 0.5, 4.65], [along, 4.9], [along + 9, 7.5], [along + 15, 14], [along + 17, 24], [along + 17, 36]], way = [];
      for (const [m, off] of turns) { const p = lap.beside(from + e * m, side, off); if (way.length > 2 && lap.clear(p.x, p.z) < armco + Math.min(off, 7) - 0.3) break; way.push([p.x, p.z]); } paved(way, here, 2.95, 34);
    }
    for (let k = 0; k < 9; k++) { const [fx, fz] = here.to(-long / 2 + 6 + k * (long - 12) / 8, back), [one, two] = CLOTH[k % CLOTH.length]; f.begin(fx, fz, here.at[2]); f.post(0, 0, 0.04, high, high + 5.2, 'metal', { colour: 0xd9dbda, sides: 5, foot: 0.06 }); flags.add(fx, high + 5.1, fz, one, two, { wide: 2.2 }); }
  }

  // ---- the buildings it is known by, farms, car parks ----
  const cars = makeCars(group), places = addPlaces(id, { f, r, cars, site, lap, D, busy, fences }); cars.finish(); footprints.push(...places.taken);

  // ---- marshals ----
  const posts = [];
  if (theme.marshals || town) corners.slice(0, 9).forEach((corner, i) => {
    const s = corner.s - 12, side = corner.outside; if (!free(side, s - 4, s + 4) || (town && corner.peak < 0.011)) return;
    const here = site(s, side, town ? 1.1 : 1.5); if (lap.clear(...here.to(0, -1.5)) < armco + 1) return;
    if (theme.exhibition && posts.some(([x, z]) => Math.hypot(x - here.at[0], z - here.at[1]) < 45)) return; posts.push(here.at);
    marshalPost(f, here, r, i); if (theme.exhibition) here.print(-2.6, -3, 3.4, 0, 3.8); busy[side].push([s - 5, s + 5]); fences[side].push([s - 16, s + 16]);
  });

  // ---- boards that count down to a corner ----
  const boards = [], feet = [];
  if (theme.brakeMarkers) {
    const face = new THREE.MeshStandardMaterial({ map: signs.map, roughness: 0.6, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }), shapes = {};
    for (const corner of corners.slice(0, 6)) for (const metres of [150, 100, 50]) {
      const s = corner.s - metres, side = corner.outside, off = town ? 0.75 : -1.35, high = town ? 1.35 : 0.75, p = lap.beside(s, side, off), size = 1.0; if (metres === 150 && Math.abs(lap.bend(s)) > 0.004) continue;
      if (!shapes[metres]) { const g = new THREE.PlaneGeometry(size, size), [u0, v0, u1, v1] = countSign(metres), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0); shapes[metres] = g; }
      const yaw = Math.atan2(p.tx, p.tz) + Math.PI, board = new THREE.Mesh(shapes[metres], face); board.position.set(p.x, high + size / 2, p.z); board.rotation.y = yaw; board.name = 'brake-marker-face'; board.userData.approachTangent = [p.tx, 0, p.tz]; board.receiveShadow = true; group.add(board); boards.push([p.x, p.z]); feet.push([p.x, p.z, 0.55]);
      // Foam round a stake: it has to give when it is hit.
      f.begin(p.x, p.z, yaw, 9); f.box(-size / 2 - 0.02, high - 0.02, -0.09, size / 2 + 0.02, high + size + 0.02, -0.004, 'plaster', { colour: 0x8f9089, under: true });
      f.box(-0.05, 0, -0.14, 0.05, high + size - 0.12, -0.08, 'metal', { colour: 0x565b5e }); for (const h of [0.16, 0.74]) f.box(-size / 2 + 0.05, high + size * h, -0.125, size / 2 - 0.05, high + size * h + 0.09, -0.09, 'planks', { colour: 0x7d6a4f, under: true });
    }
  }

  // ---- over the road ----
  for (const { s, row } of BRIDGES[id] ?? []) {
    const here = site(s, -1, 0); here.open(64); const { reach } = bridge(f, here, r, armco * 2, row); for (const side of [1, -1]) { busy[side].push([s - reach - 1, s + reach + 1]); fences[side].push([s - reach - 8, s + reach + 8]); }
    // The stair on the far side runs the other way.
    here.print(-1.8, -3.6, reach + 0.6, -0.6, 8.6); here.print(-reach - 0.6, armco * 2 + 0.6, 1.8, armco * 2 + 3.6, 8.6);
  }

  // ---- hoardings, in runs of a few to one advertiser ----
  if (theme.sponsors) {
    const each = 6.4, HIGH = 1.2; let s = 130 + r() * 30, row = Math.floor(r() * 6);
    while (s < lap.length - 70) {
      const count = 2 + Math.floor(r() * 4), long = count * each, k = lap.bend(s + long / 2), side = Math.abs(k) > 0.003 ? -Math.sign(k) : r() < 0.5 ? 1 : -1; row = (row + 1 + Math.floor(r() * 4)) % 6;
      if (free(side, s - 2, s + long + 2)) for (let i = 0; i < count; i++) {
        const here = site(s + (i + 0.5) * each, side, 2.1); here.open(12); const w = each / 2 - 0.04, z = 0;
        here.sign([-w, 0.72, z + 0.012], [w, 0.72, z + 0.012], [w, 0.72 + HIGH, z + 0.012], [-w, 0.72 + HIGH, z + 0.012], wordSign(row, i));
        f.box(-w - 0.03, 0.69, z - 0.05, w + 0.03, 0.75 + HIGH, z, 'metal', { colour: 0xa9adae, under: true });
        for (const x of [-w + 0.5, 0, w - 0.5]) { feet.push([...here.to(x, z - 0.1), 0.45]); f.box(x - 0.04, 0, z - 0.13, x + 0.04, 0.7 + HIGH, z - 0.05, 'metal', { colour: 0x7d8386 }); f.beam([x, 1.5, z - 0.1], [x, 0.04, z - 1.0], 0.05, 0.05, 0.05, 'metal', { colour: 0x7d8386, ends: false }); }
        for (const y of [0.95, 1.65]) f.box(-w, y, z - 0.09, w, y + 0.06, z - 0.05, 'metal', { colour: 0x7d8386, top: null });
      }
      s += long + between(26, 90);
    }
  }

  gantry(f, signs, site, D.road, armco, theme.boom);

  // ---- tyres against the barrier, round the outside of the tight corners ----
  if (theme.tyreWalls) addTyreWalls(f, { site, lap, corners, r: makeRandom(`tyres ${id}`), colours: theme.tyreWalls });

  // ---- cameras, on the outside of the corners worth watching ----
  if (theme.pit) corners.slice(0, 8).filter((_, i) => i % 2 === 0).forEach((corner) => {
    const s = corner.at + 6, side = corner.outside, here = site(s, side, town ? 1.3 : 3.4); if (!free(side, s - 2.4, s + 2.4) || lap.clear(...here.to(0, -2.6)) < armco + 2.4) return;
    here.open(90); cameraTower(f, here, r, CLOTH[Math.floor(r() * 3)][1]); busy[side].push([s - 2.4, s + 2.4]); fences[side].push([s - 9, s + 9]); here.print(-1.5, -2.7, 1.5, 0, 7);
  });

  // ---- people on the grass behind the fence ----
  const hung = makeRandom(`sheets ${id}`); let sheets = Math.floor(hung() * SHEET_COUNT);
  if (theme.grandstands) for (let tries = 0, groups = 0; tries < 90 && groups < 26; tries++) {
    const s = r() * lap.length, side = r() < 0.7 ? -Math.sign(lap.bend(s) || 1) : 1, off = between(5.2, 9); if (!free(side, s - 14, s + 14)) continue;
    const { to, at } = site(s, side, off); if (lap.clear(...to(0, -4)) < armco + 4) continue;
    groups++; busy[side].push([s - 12, s + 12]); fences[side].push([s - 24, s + 24]);
    const n = 5 + Math.floor(r() * 13); for (let k = 0; k < n; k++) { const x = (r() + r() - 1) * 11, z = -r() * r() * 5, [wx, wz] = to(x, z), sits = r() < 0.3, yaw = at[2] + (r() - 0.5) * (sits ? 0.4 : 0.9); if (sits) { f.begin(wx, wz, yaw, 14); chair(f, r, 0, 0); } crowd.add({ x: wx, z: wz, y: sits ? 0.42 : 0, yaw, standing: !sits }); }
    if (hung() < 0.62) bedSheet(site(s + (hung() - 0.5) * 9, side, 0.6).open(14), hung, sheets++);
  }

  if (!town && (theme.catchFence || theme.grandstands)) { const STEP = 2.5; for (const side of [1, -1]) addFence(group, joined(fences[side], lap.length).map(([a, b]) => { const n = Math.max(2, Math.round((b - a) / STEP)); return { points: Array.from({ length: n + 1 }, (_, i) => { const p = lap.beside(a + (b - a) * i / n, side, 0.5); return { x: p.x, z: p.z, nx: -p.ox, nz: -p.oz }; }) }; }), { high: 3.3 }); }

  // ---- a village of tents by the bigger stands ----
  if (!town) for (const S of stands.filter((o) => o.kind !== 'scaffold')) for (const e of [-1, 1]) {
    const here = site(S.s, S.side, S.gap), x0 = e * (S.long / 2 + 9), count = 2 + Math.floor(r() * 3); if (r() < 0.25) continue;
    for (let k = 0; k < count; k++) { const x = x0 + e * k * 5.4, z = -7 - r() * 1.5, [wx, wz] = here.to(x, z); if (lap.clear(wx, wz) < armco + 8 || lap.clear(wx, wz) > armco + 40) break; f.begin(wx, wz, here.at[2], 20 + k); pagoda(f, r); footprints.push({ x: wx, z: wz, yaw: here.at[2], width: 5.4, depth: 5.4, minY: 0, maxY: 5.2 }); for (let q = 0; q < 3; q++) if (r() < 0.6) { const [px, pz] = here.to(x + (r() - 0.5) * 5, z + 3 + r() * 2.5); crowd.add({ x: px, y: 0, z: pz, yaw: r() * 6.28, standing: true }); } }
  }
  flags.finish();
  return { footprints, venues: places.venues, lanes: places.lanes, busy, boards, feet, park: cars.show };
}
