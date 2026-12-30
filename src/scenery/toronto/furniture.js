/**
 * What stands about the grounds: the tall white lamps that lean over Princes'
 * Boulevard like bows, flags, the pits of a street race, cars in every car
 * park, the arch at Dufferin Gate, the wind turbine, the carillon.
 */
import * as THREE from 'three';
import { outline } from '../city/fabric.js';
import { makeRandom } from '../rng.js';
import { bannerSign } from '../signs.js';
import { clutter, lorry, perch, TEAMS } from '../trackside/pit.js';
import { hospitality, pagoda } from '../trackside/tents.js';
import { bounds, within } from './plan.js';

const { oval, rect } = outline, WHITE = 0xf1f2ef, GALV = 0xb4b9b8;

/** The boulevard's own lamp: two white tubes that bow back, then sweep out over the road. */
function bowLamp(f, r) {
  const at = [[0, 0], [-0.32, 2.6], [-0.42, 5.2], [-0.2, 7.6], [0.45, 9.5], [1.55, 10.9], [2.7, 11.6]], thick = [0.15, 0.14, 0.13, 0.118, 0.105, 0.09, 0.08];
  f.post(0, 0, 0.24, 0, 0.35, 'concrete', { sides: 10, cap: true });
  // Drawn as one smooth line through the points.
  const curve = new THREE.CatmullRomCurve3(at.map(([z, y]) => new THREE.Vector3(0, y, z))), N = 16; let last = curve.getPoint(0); for (let i = 1; i <= N; i++) { const p = curve.getPoint(i / N), k = (i / N) * 6, r0 = thick[Math.min(6, Math.floor(k))]; f.rod([0, last.y, last.z], [0, p.y, p.z], r0, thick[Math.min(6, Math.ceil(k))], 'metal', { colour: WHITE, sides: 8 }); last = p; }
  f.box(-0.17, 11.52, 2.55, 0.17, 11.74, 3.5, 'metal', { colour: WHITE, under: true }); f.lid(rect(-0.12, 2.75, 0.12, 3.4), 11.515, 'plaster', { colour: 0xf4f5ee, up: false });
  f.box(-0.06, 5.0, 0.02, 0.06, 5.1, 1.1, 'metal', { colour: WHITE, under: true }); void r;
}
/** The city's: a galvanised mast with an arm. */
function mastLamp(f) { f.post(0, 0, 0.075, 0, 8.6, 'metal', { colour: GALV, sides: 8, foot: 0.13 }); f.rod([0, 8.5, 0], [0, 9.3, 1.3], 0.05, 0.045, 'metal', { colour: GALV, sides: 6 }); f.rod([0, 9.3, 1.3], [0, 9.45, 2.7], 0.045, 0.04, 'metal', { colour: GALV, sides: 6 }); f.box(-0.13, 9.36, 2.6, 0.13, 9.5, 3.3, 'metal', { colour: 0x8b918f, under: true }); }
/** A lantern on an iron post, for the footpaths. */
function lantern(f) { f.post(0, 0, 0.055, 0, 3.3, 'metal', { colour: 0x23272a, sides: 8, foot: 0.13 }); f.walls(oval(0, 0, 0.13, 0.13, 8), 3.3, 3.75, 'plaster', { colour: 0xeceee4, to: oval(0, 0, 0.2, 0.2, 8) }); f.walls(oval(0, 0, 0.22, 0.22, 8), 3.75, 3.98, 'metal', { colour: 0x23272a, to: oval(0, 0, 0.05, 0.05, 8) }); f.lid(oval(0, 0, 0.05, 0.05, 8), 3.98, 'metal', { colour: 0x23272a }); }

/** Everything but the pits. @returns circles nothing should grow in: [x, z, radius] */
export function furnishGrounds(kit, plan, lap, armco) {
  const { f, flags, cars, signs, crowd } = kit, r = makeRandom('exhibition grounds'), keepOff = [];
  const nearest = (x, z) => { let best = 1e9, s = 0; for (let i = 0, run = 0; i < lap.frames.length; i++) { const p = lap.frames[i].pos, d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; s = run; } const q = lap.frames[(i + 1) % lap.frames.length].pos; run += Math.hypot(q.x - p.x, q.z - p.z); } return { s, d: Math.sqrt(best) }; };

  // ---- lamps ----
  for (const [x0, z0] of plan.lamps) {
    let x = x0, z = z0; const { s, d } = nearest(x, z), front = s > lap.length - 270 || s < 235; if (plan.built(x, z, 0)) continue;
    // One that would stand on the circuit goes behind the wall.
    if (d < armco + 1.4) { const a = lap.beside(s, 1, 1.5), b = lap.beside(s, -1, 1.5), p = Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b; x = p.x; z = p.z; }
    const to = lap.beside(s, 1, -armco), yaw = d < 46 ? Math.atan2(to.x - x, to.z - z) : r() * 6.28; f.begin(x, z, yaw, 20 + (s % 30));
    if (front && d < 24) bowLamp(f, r); else if (d < 40) mastLamp(f); else lantern(f);
    keepOff.push([x, z, 1.6]);
  }
  // The map has none down some of the boulevard, and photographs do.
  const have = plan.lamps.filter(([x]) => Math.abs(x) < 24);
  for (let s = -246; s < 226; s += 24) for (const side of [1, -1]) { const p = lap.beside(s + (side > 0 ? 0 : 0), side, side > 0 && s > -226 && s < -22 ? 0.7 : 1.4); if (have.some(([a, b]) => Math.hypot(a - p.x, b - p.z) < 13)) continue; f.begin(p.x, p.z, Math.atan2(-p.ox, -p.oz), 21); bowLamp(f, r); keepOff.push([p.x, p.z, 1.6]); }

  // ---- poles: Yukon Place and the fountain court, a province or a nation to each ----
  const CLOTH = [['canada'], [0x1d3f7a, 0xf1efe8], ['canada'], [0xb3201f, 0xf1efe8], [0xf1efe8, 0x1d6b47], [0x1c1d20, 0xe0a51d], ['canada'], [0x2c6fb5, 0xf4d24a]];
  plan.poles.forEach(([x, z], i) => { if (Math.abs(z - 262.7) < 4) return; const high = 9 + (i % 3); f.begin(x, z, 0, 22); f.post(0, 0, 0.045, 0, high, 'metal', { colour: 0xdfe1df, sides: 6, foot: 0.09 }); f.post(0, 0, 0.1, high, high + 0.16, 'metal', { colour: 0xc9a13b, sides: 6, cap: true }); const [one, two] = CLOTH[i % CLOTH.length]; flags.add(x, high - 0.1, z, one, two ?? one, { wide: 2.4 }); });

  // ---- car parks: rows both sides of each lane, as full as on race day ----
  const lanes = plan.streets.filter((s) => s.half < 3.2);
  for (const lot of plan.lots) {
    const b = bounds(lot); if (b.w * b.d < 500) continue; const busyLot = 0.62 + r() * 0.3;
    for (const { line } of lanes) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az); if (l < 14) continue; const dx = (bx - ax) / l, dz = (bz - az) / l;
      for (const side of [1, -1]) for (let t = 5; t < l - 4; t += 2.7) {
        const x = ax + dx * t - dz * side * 5.9, z = az + dz * t + dx * side * 5.9; if (!within(lot, x, z) || r() > busyLot) continue;
        if (plan.near(x, z) < armco + 6.5 || plan.near(x, z) > 300 || plan.built(x, z, 3) || kit.taken(x, z, 4) || plan.streets.some((s) => s.line !== line && s.line.some(([cx, cz], k) => { if (!k) return false; const [ex, ez] = s.line[k - 1], l2 = (cx - ex) ** 2 + (cz - ez) ** 2 || 1, u = Math.max(0, Math.min(1, ((x - ex) * (cx - ex) + (z - ez) * (cz - ez)) / l2)); return (ex + (cx - ex) * u - x) ** 2 + (ez + (cz - ez) * u - z) ** 2 < 25; }))) continue;
        const key = `${Math.round(x / 2.3)},${Math.round(z / 2.3)}`; if (kit.parked.has(key)) continue; kit.parked.add(key); cars.add(x, z, Math.atan2(-dz * side, dx * side) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.05);
      }
    }
  }

  // ---- Dufferin Gate: a slim arch, 1959, sixty-five feet ----
  { f.begin(323, -986, 0, 30); const N = 28, half = 15.5, H = 19.8, k = 3.05, c = H / (Math.cosh(k) - 1), at = (t) => [t * half, H - c * (Math.cosh(k * t) - 1)], ring = (t) => { const [x, y] = at(t), e = 1e-3, [x2, y2] = at(t + e), l = Math.hypot(x2 - x, y2 - y), nx = -(y2 - y) / l, ny = (x2 - x) / l, w = 0.55 + 0.75 * t * t, d = 0.75 + 0.5 * t * t; return [[1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]].map(([a, b]) => [x + nx * w * a, y + ny * w * a, d * b]); }; const rows = []; for (let i = 0; i <= N; i++) rows.push(ring(-1 + 2 * i / N)); for (let q = 0; q < 4; q++) f.skin(rows.map((row) => [row[q], row[q + 1]]), 'concrete', { colour: 0xf5efe2, both: true }); for (const e of [-1, 1]) f.box(e * 12.8 - 6, 2.9, -2.4, e * 12.8 + 6, 3.2, 2.4, 'plaster', { colour: 0xe4ded0, under: true }); keepOff.push([323, -986, 20]); }

  // ---- the carillon ----
  { f.begin(88, -853, 0, 31); for (const [ex, ez] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) f.box(ex * 1.7 - 0.35, 0, ez * 1.7 - 0.35, ex * 1.7 + 0.35, 26, ez * 1.7 + 0.35, 'concrete', { colour: 0xf8f2e6 }); for (let y = 12; y < 25; y += 2.6) { f.box(-1.7, y, -1.7, 1.7, y + 0.25, 1.7, 'metal', { colour: 0x55605f, under: true }); for (let k = 0; k < 4; k++) f.post(-1.05 + (k % 2) * 2.1, -1.05 + (k >> 1) * 2.1, 0.22, y - 1.3, y - 0.2, 'metal', { colour: 0x6f5a34, sides: 10, foot: 0.62 - (y - 12) * 0.03 }); } f.box(-2.3, 26, -2.3, 2.3, 26.5, 2.3, 'plaster', { colour: 0xe9e3d5, under: true }); keepOff.push([88, -853, 6]); }
  void signs; void crowd; void bannerSign;
  return keepOff;
}

/**
 * The pits of a street race: no garages, only a second wall, a lane between
 * the two, and behind it each team's square of road with its carts, its tyres
 * and a square of cloth over them; a long white marquee looks down on it all.
 */
export const PIT = { side: 1, from: -232, to: -24, deep: 24 };
export function buildPitRow(kit, site, r) {
  const { f, footprints } = kit, teams = 12, long = (PIT.to - PIT.from) / teams, LANE = 7.6;
  for (let k = 0; k < teams; k++) {
    const team = TEAMS[k % TEAMS.length], here = site(PIT.from + (k + 0.5) * long, PIT.side, 0.6 + LANE + 0.2); here.open(100 + k); const half = long / 2;
    // The low wall the crew go over, painted in the team's colour, and what is behind it.
    f.box(-half, 0, -0.42, half, 0.86, -0.12, 'plaster', { colour: 0xf0eee6 }); f.box(-half + 0.5, 0.22, -0.115, half - 0.5, 0.7, -0.1, 'metal', { colour: team[0] });
    perch(f, here, r, -3.6, -1.5, team, k); for (let q = 0; q < 6; q++) clutter(f, r, -half + 2 + q * (long - 4) / 5, -4.6 - r() * 1.5, team[0]);
    // The awning: four legs, a cloth with a peak.
    const x0 = 0.4, x1 = 6.6, z0 = -7.6, z1 = -2.3, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, eaves = 2.55, peak = 3.75; for (const x of [x0, x1]) for (const z of [z0, z1]) f.post(x, z, 0.035, 0, eaves, 'metal', { colour: 0xd4d7d6, sides: 6 }); const top = [xm, peak, zm]; for (const [a, b] of [[[x0, eaves, z1], [x1, eaves, z1]], [[x1, eaves, z1], [x1, eaves, z0]], [[x1, eaves, z0], [x0, eaves, z0]], [[x0, eaves, z0], [x0, eaves, z1]]]) { f.sheet(a, b, top, top, 'plaster', { colour: team[0], both: true }); const drop = (p) => [p[0], p[1] - 0.32, p[2]]; f.sheet(drop(a), drop(b), b, a, 'plaster', { colour: 0xf2f1ec, both: true }); }
    for (let q = 0; q < 7; q++) if (r() < 0.82) here.person({ x: -half + 1.5 + r() * (long - 3), y: 0, z: -0.9 - r() * 6, yaw: (r() - 0.5) * 2.6, standing: true, shirt: team[1], shade: 0.9 });
  }
  // Behind: the fence line, then the marquees, white and long.
  for (let k = 0; k < 4; k++) { const s = PIT.from + 24 + k * 50, here = site(s, PIT.side, 0.6 + LANE + 10.6); here.open(120 + k); const w = 21, d = 9, y0 = 3.4, y1 = 5.6; for (let i = 0; i <= 7; i++) for (const z of [0, -d]) f.box(-w + i * 6 - 0.05, 0, z - 0.05, -w + i * 6 + 0.05, y0, z + 0.05, 'metal', { colour: 0xdadddb }); f.skin([[[-w, y0, 0.3], [w, y0, 0.3]], [[-w, y1, -d / 2], [w, y1, -d / 2]], [[-w, y0, -d - 0.3], [w, y0, -d - 0.3]]], 'plaster', { colour: 0xf6f6f2, both: true }); for (const x of [-w, w]) f.sheet([x, y0, 0.3], [x, y0, -d - 0.3], [x, y1, -d / 2 - 0.01], [x, y1, -d / 2 + 0.01], 'plaster', { colour: 0xf0f0ec, both: true }); f.sheet([-w, y0 - 0.45, 0.31], [w, y0 - 0.45, 0.31], [w, y0, 0.31], [-w, y0, 0.31], 'plaster', { colour: 0xfafaf6, both: true }); f.box(-w, 0, -d, w, 0.4, -0.2, 'planks', { colour: 0x9a8f7f }); f.sheet([-w, 0.4, -d + 0.1], [w, 0.4, -d + 0.1], [w, y0, -d + 0.1], [-w, y0, -d + 0.1], 'plaster', { colour: 0xdfe0db, both: true }); for (let q = 0; q < 40; q++) if (r() < 0.8) here.person({ x: -w + 1 + r() * (w * 2 - 2), y: 0.4, z: -0.6 - r() * r() * 7, yaw: (r() - 0.5) * 1.6, standing: true, shade: 0.7 }); here.print(-w, -d, w, 0.4, 5.6); }
  const mid = site((PIT.from + PIT.to) / 2, PIT.side, 0.6 + LANE + 0.2), [x, z] = mid.to(0, 0); footprints.push({ x: x, z: z, yaw: mid.at[2], width: PIT.to - PIT.from, depth: 21, minY: 0, maxY: 4 });
}

/** The paddock: the teams' lorries in the car park behind, tents between them. */
export function buildPaddock(kit, plan, at, r) {
  const { f, signs, footprints } = kit; let k = 0;
  for (const [x, z, yaw, n] of [[-62, -152, Math.PI / 2, 9], [-88, -196, -Math.PI / 2, 7], [-62, -232, Math.PI / 2, 6]]) for (let i = 0; i < n; i++) { const here = at(x + (yaw > 0 ? 0 : 0), z - i * 4.6 + n * 2.3, yaw + (r() - 0.5) * 0.02); const [px, , ] = here.at; if (plan.built(px, here.at[1], 6)) continue; here.open(130 + k); signs.begin(...here.at); lorry(f, (a, b, c, d, spot) => signs.board(a, b, c, d, spot), k++ * 5 + 1); footprints.push({ x: here.at[0], z: here.at[1], yaw, width: 4.4, depth: 17, minY: 0, maxY: 4.2 }); }
  for (let i = 0; i < 5; i++) { const here = at(-118 + (i % 2) * 3, -150 - i * 17, Math.PI / 2); here.open(150 + i); hospitality(f, here, r, [TEAMS[i % 6][0], i]); here.print(-7.2, -8.8, 7.2, 3.8, 7.4); }
  for (let i = 0; i < 7; i++) { const x = -44 - (i % 2) * 6, z = -128 - i * 17; if (plan.built(x, z, 4)) continue; f.begin(x, z, r() * 0.2, 160 + i); pagoda(f, r); footprints.push({ x, z, yaw: 0, width: 5.4, depth: 5.4, minY: 0, maxY: 5.2 }); }
}

/** The turbine by the lake, whose blades go round; sixty-five metres to its hub. */
export function addTurbine(group) {
  const steel = new THREE.MeshStandardMaterial({ color: 0xeceeeb, roughness: 0.45, envMapIntensity: 0.6 }), whole = new THREE.Group(); whole.position.set(-19, 0, -1060); whole.rotation.y = 0.9; whole.name = 'turbine';
  const add = (g, parent = whole) => { const m = new THREE.Mesh(g, steel); m.castShadow = true; parent.add(m); return m; };
  add(new THREE.CylinderGeometry(0.95, 1.9, 65, 24).translate(0, 32.5, 0)); add(new THREE.SphereGeometry(2.3, 20, 14).scale(1, 1, 1.5).translate(0, 65.6, -0.6));
  const rotor = new THREE.Group(); rotor.position.set(0, 65.6, 3.4); add(new THREE.SphereGeometry(1.35, 18, 12).scale(1, 1, 1.25), rotor);
  for (let k = 0; k < 3; k++) { const N = 14, at = [], idx = []; for (let i = 0; i <= N; i++) { const t = i / N, y = 1 + t * 24, wide = i === 0 ? 0.55 : 1.25 * (1 - t * 0.78) * Math.min(1, 0.55 + t * 4), thick = 0.34 * (1 - t * 0.85), twist = 0.42 * (1 - t); for (const [u, v] of [[-0.35, 0], [0, 1], [0.65, 0], [0, -1]]) { const px = u * wide * 1.5, pz = v * thick; at.push(px * Math.cos(twist) - pz * Math.sin(twist), y, px * Math.sin(twist) + pz * Math.cos(twist)); } if (i) for (let q = 0; q < 4; q++) { const a = (i - 1) * 4 + q, b = (i - 1) * 4 + (q + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.computeVertexNormals(); g.rotateZ(k * Math.PI * 2 / 3); const m = add(g, rotor); m.material = steel; }
  steel.side = THREE.DoubleSide; whole.add(rotor); group.add(whole);
  return { turn(time) { rotor.rotation.z = -time * 1.35; } };
}
