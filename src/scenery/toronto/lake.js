/**
 * Lake Ontario along the south side of the grounds: the shore as it is mapped,
 * armour stone and concrete by turns, the long breakwaters off it, the islands
 * of Ontario Place with their white dome, and the airport's low shore beyond.
 */
import * as THREE from 'three';
import { GROUND_ORDER } from '../../rain/shared.js';
import { strip, walk } from '../city/bay.js';
import { addBoats } from '../city/boats.js';
import { outline } from '../city/fabric.js';
import { makeWaterMaterial } from '../city/water.js';
import { makeRandom } from '../rng.js';
import { makeGritTexture } from '../ground/textures.js';
import { flatSheet } from './ground.js';

const { oval } = outline;
export const LEVEL = -1.55, DOME = { x: -487, z: -667, r: 18.6 };
const ROOM = [-1500, -1250, -196, 60], ISLAND = [[-2900, 260], [-1100, 300], [-850, 338], [-776, 500], [-560, 1600], [-700, 2900], [-2900, 2900]];

/** One quarried stone. The random numbers restart, so every fineness is the same stone. */
function stone(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = makeRandom('armour stone'), seen = new Map();
  for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!seen.has(key)) seen.set(key, 0.72 + r() * 0.42); }
  // Quarried: a round cut by a dozen flat faces, then worn a little.
  const c = makeRandom('quarry'), cuts = Array.from({ length: 13 }, () => [new THREE.Vector3(c() - 0.5, (c() - 0.5) * 1.2, c() - 0.5).normalize(), 0.6 + c() * 0.24]), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const key = [v.x, v.y, v.z].map((q) => q.toFixed(3)).join(); let far = 1; for (const [n, d] of cuts) { const t = v.dot(n); if (t > 0) far = Math.min(far, d / t); } v.multiplyScalar(far * (0.97 + 0.045 * seen.get(key))); p.setXYZ(i, v.x * 1.25, v.y * 0.86, v.z); }
  g.computeVertexNormals();
  return g;
}

/**
 * Boulders along a line, sizes and turns by chance, one draw a stretch, so that
 * what is out of sight is not drawn. There are thousands and most lie far from
 * the road: a stretch is as fine as its distance from the lap lets anyone see.
 */
function boulders(group, places, material, away) {
  const fine = [2, 1, 0].map(stone), r = makeRandom('boulders');
  const squares = new Map(); for (const q of places) { const key = `${Math.floor(q[0] / 130)},${Math.floor(q[2] / 130)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(q); }
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (const list of squares.values()) { const off = Math.min(...list.map((q) => away(q[0], q[2]))), g = fine[off < 45 ? 0 : off < 150 ? 1 : 2], mesh = new THREE.InstancedMesh(g, material, list.length); list.forEach(([x, y, z, s], i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), turn.setFromEuler(e.set(r() * 0.7, r() * 6.28, r() * 0.7)), new THREE.Vector3(s * (0.8 + r() * 0.5), s * (0.7 + r() * 0.4), s))); const k = 0.8 + r() * 0.4, warm = r() * 0.08; mesh.setColorAt(i, c.setRGB(k * (1 + warm), k, k * (1 - warm))); }); mesh.name = 'armour-stone'; mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh); }
}

export function addLake(group, plan) {
  const middle = new THREE.Vector3(-330, 1.4, -760), material = makeWaterMaterial(ROOM, middle);
  // Pushed back as the land is, and farther, or from high up it would come through it.
  Object.assign(material, { polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6400, 7600).rotateX(-Math.PI / 2).translate(-2300, LEVEL, 0), material);
  water.name = 'bay-water'; water.renderOrder = GROUND_ORDER + 0.5; group.add(water);          // after the ground, which hides most of it

  const stone = [0.42, 0.405, 0.37], damp = [0.2, 0.19, 0.165], weed = [0.05, 0.056, 0.036], rows = [[-0.02, stone], [-0.5, stone], [-0.52, damp], [-1.1, damp], [-1.3, weed], [LEVEL - 0.3, weed]];
  const face = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.45, side: THREE.DoubleSide }), wall = (points, name, r = rows) => { const mesh = new THREE.Mesh(strip(points, r), face); mesh.name = name; mesh.receiveShadow = true; group.add(mesh); };
  wall(walk(plan.shore, 8), 'quay-wall');
  // Low land across the water, and the islet; their edge is only a line from here.
  const earth = new THREE.MeshStandardMaterial({ color: 0x5f6a3d, roughness: 0.97, envMapIntensity: 0.4 }), slab = new THREE.MeshStandardMaterial({ color: 0x9a968a, roughness: 0.93, envMapIntensity: 0.4 });
  const raised = (edge, y, material, name) => { const mesh = new THREE.Mesh(flatSheet(edge, y), material); mesh.name = name; mesh.receiveShadow = true; group.add(mesh); };
  raised(ISLAND, 0.4, earth, 'far-bank'); wall(walk([...ISLAND, ISLAND[0]].reverse(), 60), 'far-shore', [[0.4, stone], [-0.9, damp], [LEVEL - 0.3, weed]]); raised(plan.islet, 0.1, earth, 'islet'); wall(walk([...plan.islet, plan.islet[0]], 6), 'islet-shore');

  // Breakwaters: a causeway of slabs with boulders tipped along both sides.
  const r = makeRandom('breakwaters'), rocks = [];
  for (const { shut, line } of plan.moles) {
    const half = 2.1, ends = shut ? [...line, line[0]] : line;
    if (shut) { raised(line, 0.55, slab, 'breakwater'); wall(walk(ends, 5), 'breakwater-side', [[0.55, stone], [-0.6, damp], [LEVEL - 0.3, weed]]); for (const [x, z, nx, nz] of walk(ends, 1.9)) for (let k = 0; k < 2; k++) { const o = (r() - 0.35) * 2.4; rocks.push([x + nx * o, -0.5 - o * 0.25 + r() * 0.5, z + nz * o, 0.75 + r() * 0.75]); } continue; }
    const pts = walk(line, 3); if (pts.length < 2) continue; const left = pts.map(([x, z, nx, nz]) => [x + nx * half, z + nz * half]), right = pts.map(([x, z, nx, nz]) => [x - nx * half, z - nz * half]); raised([...left, ...right.reverse()], 0.45, slab, "breakwater");
    for (const [x, z, nx, nz] of walk(line, 1.7)) for (const e of [-1, 1]) for (let k = 0; k < 2; k++) { const o = half + (r() - 0.25) * 2.3; rocks.push([x + e * nx * o, 0.02 - (o - half) * 0.62 + r() * 0.35, z + e * nz * o, 0.8 + r() * 0.8]); }
  }
  // Armour stone at the foot of the park shore, where the drive meets the lake.
  for (const [x, z, nx, nz] of walk(plan.shore, 1.6)) if (z < -560 && z > -1300 && x > -260) for (let k = 0; k < 2; k++) { const o = r() * 2.6 - 0.5; rocks.push([x + nx * o, -0.62 - o * 0.4 + r() * 0.3, z + nz * o, 0.5 + r() * 0.55]); }
  boulders(group, rocks, new THREE.MeshStandardMaterial({ color: 0x8f8a7e, roughness: 0.95, envMapIntensity: 0.4, flatShading: true, bumpMap: makeGritTexture(), bumpScale: 1.4 }), (x, z) => Math.min(...plan.loop.map(([a, b]) => Math.hypot(a - x, b - z))));

  // Boats: some at the piers, some under way outside.
  const berths = [], turn = 1.2; for (let k = 0; k < 12; k++) berths.push({ kind: r() < 0.5 ? 1 : 2, x: -322 - (k % 2) * 13 - r() * 2, z: -585 + Math.floor(k / 2) * 9.5, yaw: (k % 2 ? 1 : -1) * Math.PI / 2, size: 0.8 + r() * 0.3 });
  for (let k = 0; k < 20; k++) berths.push({ kind: r() < 0.75 ? 1 : 0, x: -330 - r() * 640, z: -1500 + r() * 740, yaw: turn + (r() - 0.5) * 1.1, size: 0.9 + r() * 0.5 });
  addBoats(group, berths.filter((b) => b.z < -700 || b.x < -300), LEVEL);
  return { water, material, middle };
}

/** The Cinesphere, 1971: a white ball of steel tubes with a cinema in it. */
export function buildDome(f) {
  const { x, z, r } = DOME; f.begin(x, z, 0, 960); const lift = 13.4, V = [], t = (1 + Math.sqrt(5)) / 2;
  const ico = new THREE.IcosahedronGeometry(r, 4), p = ico.attributes.position, at = (i) => [p.getX(i), p.getY(i) + lift, p.getZ(i)], done = new Set(), key = (v) => v.map((c) => c.toFixed(1)).join();
  // The skin: panels, each a shade of its own; and the frame over it.
  for (let i = 0; i < p.count; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (Math.max(a[1], b[1], c[1]) < 0.2) continue; f.sheet(a, b, c, c, 'metal', { colour: [0xe9ebe9, 0xdfe2e0, 0xf1f2f0][(i / 3) % 3] }); }
  const net = new THREE.IcosahedronGeometry(r + 0.35, 4), q = net.attributes.position, get = (i) => [q.getX(i), q.getY(i) + lift, q.getZ(i)];
  for (let i = 0; i < q.count; i += 3) for (const [m, n] of [[0, 1], [1, 2], [2, 0]]) { const a = get(i + m), b = get(i + n), k = [key(a), key(b)].sort().join('|'); if (done.has(k) || Math.max(a[1], b[1]) < 0.5) continue; done.add(k); f.rod(a, b, 0.11, 0.11, 'metal', { colour: 0xf4f5f3, sides: 3 }); }
  f.post(0, 0, 17, -2.2, 0.9, 'concrete', { sides: 32, cap: true }); void V; void t; void oval;
}
