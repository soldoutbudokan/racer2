/**
 * The bay: water, the quay round it, the far bank, and what floats between.
 */
import * as THREE from 'three';
import { addRail } from '../fence.js';
import { makeRandom } from '../rng.js';
import { GROUND_ORDER } from '../../rain/shared.js';
import { addBoats } from './boats.js';
import { makeWaterMaterial } from './water.js';
import { addWheel } from './wheel.js';

export const LEVEL = -1.55, WHEEL_AT = [160, -126];
// The water's edge over there, from the west; past its point the bay is open to the sea.
const BANK = [[-1700, -820], [-760, -720], [-420, -640], [-190, -662], [40, -612], [300, -566], [520, -580], [690, -536], [815, -520], [872, -548], [866, -610], [800, -720], [820, -1000], [700, -2900], [-1700, -2900]];
const ROOM = [232, -585, 905, -120];

/** Buildings across the water, in the same terms as the plan's. */
export function farBank() {
  const r = makeRandom('far bank'), list = [], trees = [], edge = (x) => { for (let i = 1; i < 10; i++) if (x < BANK[i][0]) { const [ax, az] = BANK[i - 1], [bx, bz] = BANK[i]; return az + (bz - az) * (x - ax) / (bx - ax); } return -560; };
  const tall = (x) => Math.max(205 * Math.exp(-(((x - 330) / 120) ** 2)), 118 * Math.exp(-(((x + 150) / 85) ** 2)), 96 * Math.exp(-(((x - 690) / 80) ** 2))), some = (a) => a[Math.floor(r() * a.length)];
  const put = (design, x, z, w, d, h, yaw = 0) => list.push({ design, x, z, yaw, w, d, h, id: 2000 + list.length });
  for (let x = -520; x < 800;) { const w = 26 + r() * 34, h = 9 + r() * 17; if (r() < 0.8) put(some(['gallery', 'deco', 'banded', 'walkup', 'gallery', 'flats']), x + w / 2, edge(x + w / 2) - 24, w, 20, h, (r() - 0.5) * 0.12); x += w + 4 + r() * 22; }
  for (const [back, share, from] of [[64, 0.72, 0.42], [116, 0.85, 0.6], [176, 0.8, 0.7]]) for (let x = -560 + r() * 40; x < 790;) {
    const w = 27 + r() * 13, h = Math.max(24, tall(x + w / 2) * (from + (1.08 - from) * r()) + 14 * r());
    if (r() < share) put(h > 96 ? some(['fillet', 'flared', 'blades', 'drum', 'stepped', 'ribbed']) : some(['banded', 'crate', 'ribbed', 'flats', 'stepped', 'block']), x + w / 2, edge(x + w / 2) - back - r() * 12, w, 24 + r() * 6, h, (r() - 0.5) * 0.3);
    x += w + 5 + r() * 26;
  }
  for (let x = -640; x < 840; x += 7 + r() * 9) trees.push([x, edge(x) - 7 - r() * 5]);
  return { buildings: list, trees };
}

/** An upright strip along points [x, z, nx, nz]; rows: [height, colour] from the top down. */
export const strip = (points, rows) => {
  const at = [], turn = [], tint = [], index = [], n = rows.length;
  points.forEach(([x, z, nx, nz], i) => { const first = at.length / 3; for (const [y, c] of rows) { at.push(x, y, z); turn.push(nx, 0, nz); tint.push(...c); } if (i) for (let k = 0; k + 1 < n; k++) index.push(first - n + k, first - n + k + 1, first + k, first - n + k + 1, first + k + 1, first + k); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(turn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.setIndex(index); g.computeBoundingSphere();
  return g;
};
// Points along an outline every few metres, with the way to the water.
export function walk(outline, step) {
  const out = [];
  for (let i = 0; i + 1 < outline.length; i++) { const [ax, az] = outline[i], [bx, bz] = outline[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / step)), dx = (bx - ax) / l, dz = (bz - az) / l; for (let k = 0; k < n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, -dz, dx]); }
  return out;
}

export function addBay(group, plan) {
  const middle = new THREE.Vector3(520, 0.6, -345), material = makeWaterMaterial(ROOM, middle);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6400, 3200).rotateX(-Math.PI / 2).translate(0, LEVEL, -1440), material);
  water.name = 'bay-water'; water.renderOrder = GROUND_ORDER + 0.5; group.add(water);          // after the ground, which hides most of it

  // The far bank, and both quays: a pale course on top, the mark of the tide below.
  const outline = BANK.map(([x, z]) => new THREE.Vector2(x, z)), at = new Float32Array(outline.length * 3), up = new Float32Array(outline.length * 3), index = [];
  outline.forEach((p, i) => { at.set([p.x, -0.03, p.y], i * 3); up[i * 3 + 1] = 1; });
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, [])) { const turn = (outline[b].x - outline[a].x) * (outline[c].y - outline[a].y) - (outline[b].y - outline[a].y) * (outline[c].x - outline[a].x); index.push(a, ...(turn < 0 ? [b, c] : [c, b])); }
  const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.BufferAttribute(at, 3)); land.setAttribute('normal', new THREE.BufferAttribute(up, 3)); land.setIndex(index);
  const bank = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ color: 0x8c8a7c, roughness: 0.95, envMapIntensity: 0.4 })); bank.name = 'far-bank'; group.add(bank);
  const stone = [0.42, 0.405, 0.37], damp = [0.2, 0.19, 0.165], weed = [0.05, 0.056, 0.036], rows = [[-0.02, stone], [-0.42, stone], [-0.43, damp], [-1.0, damp], [-1.2, weed], [LEVEL - 0.3, weed]];
  const quay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.45, side: THREE.DoubleSide });
  const mine = walk(plan.quay, 6), theirs = walk([...BANK.slice(0, 13)].reverse(), 40);
  for (const points of [mine, theirs]) { const wall = new THREE.Mesh(strip(points, rows), quay); wall.name = 'quay-wall'; wall.receiveShadow = true; group.add(wall); }
  addRail(group, walk(plan.quay, 6).filter(([x]) => x > -140 && x < 1190).map(([x, z, nx, nz]) => ({ x: x - nx * 0.45, z: z - nz * 0.45, nx, nz })));

  // Boats: alongside, stern to the quay, and a few lying to their anchors.
  const r = makeRandom('boats'), berths = [], stops = walk(plan.quay, 1).filter(([x, z]) => (x > 268 && x < 640 && z > -170) || (x > 690 && x < 812 && z < 60));
  for (let i = 6; i < stops.length - 8;) {
    const [x, z, nx, nz] = stops[i], along = Math.atan2(nz, -nx), out = Math.atan2(nx, nz);
    if (r() < 0.5) { const n = 2 + Math.floor(r() * 4); for (let k = 0; k < n && i < stops.length - 8; k++) { const [qx, qz] = stops[i], kind = r() < 0.6 ? 1 : 0, size = 0.88 + r() * 0.3, off = (kind ? 6.4 : 9.4) * size + 1.6; berths.push({ kind, x: qx + nx * off, z: qz + nz * off, yaw: out + (r() - 0.5) * 0.06, size }); i += 6; } i += 8 + Math.floor(r() * 14); }
    else { const kind = r() < 0.45 ? 2 : r() < 0.7 ? 0 : 1, size = 0.92 + r() * 0.22; berths.push({ kind, x: x + nx * 3.4, z: z + nz * 3.4, yaw: r() < 0.5 ? along : along + Math.PI, size }); i += 20 + Math.floor(r() * 16); }
  }
  const lying = r() * 6.28; for (let k = 0; k < 15; k++) berths.push({ kind: r() < 0.72 ? 1 : 0, x: 330 + r() * 460, z: -260 - r() * 250, yaw: lying + (r() - 0.5) * 0.5, size: 0.9 + r() * 0.35 });
  addBoats(group, berths, LEVEL);
  addWheel(group, WHEEL_AT[0], WHEEL_AT[1], Math.atan2(0.985, -0.17));
  return { water, material, middle };
}
