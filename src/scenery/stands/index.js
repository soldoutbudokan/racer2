/**
 * Grandstands and everyone in them.
 *
 * plan.js says where they stand, build.js how each is built. What repeats goes
 * into a few draws for each: one mesh of concrete and steel, one of boards,
 * one of empty seats, and the crowd (crowd/index.js), who are pictures.
 */
import * as THREE from 'three';
import { makeCrowd } from '../crowd/index.js';
import { makeRandom } from '../rng.js';
import { bannerSign, standGround, standName } from '../signs.js';
import { veil, veilSheet } from '../fence.js';
import { kinds } from './build.js';

const SQUARE = 90;

/** A moulded shell on a bracket: pan, back, and a rounded top. */
function seatShape() {
  // Along the middle of the shell: height, depth, half width.
  const ribs = [[0.40, 0.2, 0.19], [0.43, 0.17, 0.205], [0.415, 0.0, 0.21], [0.43, -0.12, 0.205], [0.52, -0.175, 0.205], [0.68, -0.205, 0.2], [0.77, -0.22, 0.17], [0.795, -0.222, 0.11]], at = [], index = [], ACROSS = 4;
  ribs.forEach(([y, z, w], i) => { for (let k = 0; k <= ACROSS; k++) { const t = k / ACROSS * 2 - 1, cup = t * t * 0.03 * (i > 0 && i < 6 ? 1 : 0.3); at.push(t * w, y + (i < 4 ? cup : 0), z + (i >= 4 ? cup : 0)); if (i && k) { const a = i * (ACROSS + 1) + k; index.push(a - 1, a, a - ACROSS - 2, a, a - ACROSS - 1, a - ACROSS - 2); } } });
  for (const [x, z] of [[0, -0.02]]) { const n = at.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at.push(x + a * 0.03, 0, z + b * 0.03, x + a * 0.03, 0.41, z + b * 0.03); for (let k = 0; k < 4; k++) { const a = n + k * 2, b = n + (k + 1) % 4 * 2; index.push(a, b, a + 1, b, b + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/**
 * @param {object} fabric  city/fabric.js, already set up; what is built goes into it
 * @param {object} signs   signs.js, the same
 * @param {Array}  list    [{ kind, x, z, yaw, long, rows, scheme, fill, ... }]: x, z the middle of the front
 * @param {object} crowd   crowd/index.js, not yet finished
 * @returns the ground each covers: { x, z, yaw, width, depth, minY, maxY }
 */
export function buildStands(group, fabric, signs, crowd, list) {
  const seats = new Map(), veils = new Map(), footprints = [];
  list.forEach((S, number) => {
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), to = (x, z) => [S.x + c * x + s * z, S.z - s * x + c * z], r = makeRandom(`stand ${group.name} ${number}`);
    fabric.begin(S.x, S.z, S.yaw, 700 + number * 7); signs.begin(S.x, S.z, S.yaw);
    const out = {
      person(p) { const [x, z] = to(p.x, p.z); crowd.add({ ...p, x, z, yaw: S.yaw + p.yaw }); },
      seat(x, y, z, colour, dim) { const [wx, wz] = to(x, z), key = `${Math.floor(wx / SQUARE)},${Math.floor(wz / SQUARE)}`; if (!seats.has(key)) seats.set(key, []); seats.get(key).push([wx, y, wz, S.yaw, colour, dim]); },
      sign(a, b, d, e, what, args, o) { signs.board(a, b, d, e, what === 'banner' ? bannerSign(...args) : what === 'ground' ? standGround(args[0]) : standName(args[0]), o); },
      veil(kind, tint, corners, weave) { const key = `${kind} ${tint}`; if (!veils.has(key)) veils.set(key, veil({ [kind.toUpperCase()]: 1 }, tint)); const mesh = new THREE.Mesh(veilSheet(corners.map(([x, y, z]) => { const [wx, wz] = to(x, z); return [wx, y, wz]; }), weave), veils.get(key)); mesh.name = `stand-${kind}`; mesh.renderOrder = -1; group.add(mesh); },
    };
    const size = kinds[S.kind]({ f: fabric, out, r, S }), [x, z] = to(0, (size.front + size.back) / 2);
    footprints.push({ x, z, yaw: S.yaw, width: size.x * 2, depth: size.front - size.back, minY: 0, maxY: size.top });
  });
  if (seats.size) {
    const shape = seatShape(), material = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), colour = new THREE.Color();
    for (const [key, some] of seats) {
      const mesh = new THREE.InstancedMesh(shape, material, some.length); mesh.name = `stand-seats-${key}`; mesh.receiveShadow = true;
      some.forEach(([x, y, z, yaw, hex, dim], i) => { mesh.setMatrixAt(i, m.compose(at.set(x, y, z), q.setFromAxisAngle(up, yaw), one)); mesh.setColorAt(i, colour.set(hex).multiplyScalar(1 - dim * 0.55)); });
      mesh.computeBoundingSphere(); group.add(mesh);
    }
  }
  return footprints;
}
export { makeCrowd };
