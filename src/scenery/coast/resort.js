/**
 * What people have built by the sea: the town at the south end with its flats
 * along the front and its water tower, the huts and pavilions on the beach,
 * and the wind farm out on the horizon.
 */
import * as THREE from 'three';
import { inset, outline } from '../city/fabric.js';
import { forest } from '../forest/crownLight.js';
import { makeRandom } from '../rng.js';
import { alongAt, alongShore, fromSea, LEVEL } from './shore.js';

const { rect } = outline;

function rooftop(f, r, poly, y, w, d) {
  f.parapet(poly, y, 0.8, 0.3, 'plaster', { colour: 0xe8e6df }); f.lid(inset(poly, 0.3), y + 0.02, 'roof');
  for (let k = 0; k < 3; k++) { const x = (r() - 0.5) * w * 0.6, a = 1.5 + r() * 2.5, h = 1.6 + r() * 2.2; f.box(x - a, y, -d * 0.7, x + a, y + h, -d * 0.3, r() < 0.5 ? 'louvre' : 'plaster', { colour: 0xc9ccca, floor: 0.4, top: 'roof' }); }
}

export function buildTown(f, terrain) {
  const r = makeRandom('resort'), from = alongAt(-1250), to = alongAt(-470);
  const ground = (x, z) => Math.max(0, terrain.height(x, z)), put = (x, z, yaw, w, d) => { const c = Math.cos(yaw), k = Math.sin(yaw), y = Math.min(...[[-w / 2, 0], [w / 2, 0], [w / 2, -d], [-w / 2, -d]].map(([a, b]) => ground(x + a * c + b * k, z - a * k + b * c))); f.begin(x, z, yaw, Math.floor(r() * 3000), y - 1.5); };
  // The boulevard: slabs of flats of the sixties and seventies, one tall one among them.
  const points = alongShore(from, to, 1); let tall = false;
  for (let i = 0; i < points.length - 60;) {
    const w = 26 + r() * 34, [x, z, ox, oz] = points[Math.min(points.length - 1, Math.floor(i + w / 2))], high = !tall && i > 330 ? 58 : [15, 18, 21, 27, 33][Math.floor(r() * 5)], d = 13 + r() * 4; tall ||= high === 58;
    put(x - ox * 92, z - oz * 92, Math.atan2(ox, oz) + (r() - 0.5) * 0.08, high === 58 ? 24 : w, d); const W = high === 58 ? 24 : w, poly = rect(-W / 2, -d, W / 2, 0), look = high === 58 ? 'ribbon' : ['balcony', 'terrace', 'condo', 'balcony'][Math.floor(r() * 4)], colour = [0xffffff, 0xf6efe2, 0xefe3d2, 0xe6ebee][Math.floor(r() * 4)];
    f.walls(poly, 0, high, look, { bay: 3.6, floor: 2.95, colour, end: colour, endLook: r() < 0.4 ? 'bricks' : 'plaster' }); rooftop(f, r, poly, high, W, d); i += w + 6 + r() * 16;
  }
  // Behind it, houses of brick under red tiles, street after street.
  for (let row = 0; row < 7; row++) for (let i = 6 + r() * 10; i < points.length - 14;) {
    const n = 3 + Math.floor(r() * 5), w = n * 5.6, [x, z, ox, oz] = points[Math.min(points.length - 1, Math.floor(i + w / 2))], back = 132 + row * 31 + r() * 4, d = 9.4, eave = 5.6 + (r() < 0.3 ? 2.6 : 0), X = x - ox * back, Z = z - oz * back;
    put(X, Z, Math.atan2(ox, oz) + (row % 2 ? Math.PI : 0), w, d); const y = 1.2, poly = rect(-w / 2, -d, w / 2, 0), brick = [0xffffff, 0xe3c4b0, 0xcaa392, 0xf4e4d2][Math.floor(r() * 4)], tile = [0xa8553a, 0x9c4a33, 0x5b5653, 0xb3603f][Math.floor(r() * 4)], top = eave + 4.2;
    f.walls(poly, 0, y + eave, r() < 0.2 ? 'render' : 'brick', { bay: 2.8, floor: 2.8, colour: brick, pier: 0.4, end: brick, endLook: 'bricks' });
    for (const e of [1, -1]) f.sheet([-e * (w / 2 + 0.25), y + eave - 0.2, e > 0 ? 0.35 : -d - 0.35], [e * (w / 2 + 0.25), y + eave - 0.2, e > 0 ? 0.35 : -d - 0.35], [e * (w / 2 + 0.25), y + top, -d / 2], [-e * (w / 2 + 0.25), y + top, -d / 2], 'tiles', { colour: tile });
    for (const e of [1, -1]) f.sheet([e * w / 2, y + eave - 0.2, e > 0 ? 0 : -d], [e * w / 2, y + eave - 0.2, e > 0 ? -d : 0], [e * w / 2, y + top, -d / 2], [e * w / 2, y + top, -d / 2], 'bricks', { colour: brick, both: true });
    for (let k = 0; k < n; k += 2) { const cx = -w / 2 + (k + 0.96) * 5.6; f.box(cx - 0.35, y + top - 1.2, -d / 2 - 0.3, cx + 0.35, y + top + 0.9, -d / 2 + 0.3, 'bricks', { colour: brick }); }
    i += w + (r() < 0.3 ? 12 : 3.5);
  }
  // The water tower, 1950s: a brick shaft, wider at the head.
  { const [x, z, ox, oz] = points[Math.floor(points.length * 0.83)]; f.begin(x - ox * 176, z - oz * 176, 0.3, 77, 0); const n = 12, ring = (q) => outline.oval(0, 0, q, q, n); f.walls(ring(4.9), 0, 30, 'bricks', { colour: 0xe6cbb6 }); f.lid(ring(6.9), 30, 'concrete', { up: false }); f.walls(ring(6.9), 30, 40, 'bricks', { colour: 0xe6cbb6 }); f.walls(ring(7.2), 39.4, 40.4, 'plaster', { colour: 0xe9e6dd }); f.lid(ring(7.2), 40.4, 'roof');
    for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283; f.sheet([Math.cos(b) * 6.6, 40.4, Math.sin(b) * 6.6], [Math.cos(a) * 6.6, 40.4, Math.sin(a) * 6.6], [0, 45.5, 0], [0, 45.5, 0], 'metal', { colour: 0x6f8f86, both: true }); } }
}

/** Little white huts in a row under the dunes, a pavilion every so often, people, windbreaks. */
export function buildBeach(f, terrain, crowd, flags) {
  const r = makeRandom('beach'), line = alongShore(alongAt(-420), alongAt(330) + 420, 1), out = (p, o) => [p[0] - p[2] * o, p[1] - p[3] * o], yawOf = (p) => Math.atan2(p[2], p[3]);
  for (let i = 10; i < line.length - 40;) {
    const p = line[i];
    if (r() < 0.36) {
      // A pavilion on piles: a glass front, a deck with parasols, a name along the roof.
      const w = 24 + Math.floor(r() * 10), d = 11, mid = line[Math.min(line.length - 1, i + Math.floor(w / 2))], [x, z] = out(mid, 34), y = terrain.height(x, z); f.begin(x, z, yawOf(mid), 400 + i, y);
      const colour = [0xf2f0ea, 0x2f5f78, 0xd9cdb6][Math.floor(r() * 3)], floor = 1.1; for (let k = 0; k <= 6; k++) for (const b of [-d + 1, -d / 2, 0, 5, 9]) f.post(-w / 2 + 0.6 + k * (w - 1.2) / 6, b, 0.13, -1.2, floor, 'planks', { colour: 0x8c7a62, sides: 6 });
      f.box(-w / 2 - 2, floor - 0.22, -d, w / 2 + 2, floor, 9.6, 'planks', { colour: 0xcbb797, under: true }); f.walls(rect(-w / 2, -d, w / 2, 0), floor, floor + 3.3, 'doors', { bay: 2.4, floor: 3.3, colour, end: colour, endLook: 'planks' });
      f.box(-w / 2 - 0.5, floor + 3.3, -d - 0.3, w / 2 + 0.5, floor + 3.62, 1.9, 'plaster', { colour, top: 'roof', under: true }); f.sheet([-w / 2 - 2, floor + 1.0, 9.55], [w / 2 + 2, floor + 1.0, 9.55], [w / 2 + 2, floor + 1.06, 9.55], [-w / 2 - 2, floor + 1.06, 9.55], 'metal', { colour: 0xe7e7e2, both: true });
      for (let k = 0; k < 7; k++) { const a = -w / 2 + 1 + k * (w - 2) / 6, b = 3.2 + (k % 2) * 3.4, cloth = r() < 0.6 ? 0xf0742a : 0xf3efe4; f.post(a, b, 0.035, floor, floor + 2.5, 'metal', { colour: 0xdedede, sides: 5 }); for (let q = 0; q < 8; q++) { const s = q / 8 * 6.283, t = (q + 1) / 8 * 6.283; f.sheet([a + Math.cos(t) * 1.4, floor + 2.15, b + Math.sin(t) * 1.4], [a + Math.cos(s) * 1.4, floor + 2.15, b + Math.sin(s) * 1.4], [a, floor + 2.65, b], [a, floor + 2.65, b], 'plaster', { colour: q % 2 ? cloth : 0xf5f2ea, both: true }); } }
      for (const e of [-1, 1]) { const [fx, fz] = [x + Math.cos(yawOf(mid)) * e * (w / 2 + 1.4) + mid[2] * 8.6, z - Math.sin(yawOf(mid)) * e * (w / 2 + 1.4) + mid[3] * 8.6]; f.post(e * (w / 2 + 1.4), 8.6, 0.05, floor, 8.4, 'metal', { colour: 0xe5e5e0, sides: 5 }); flags.add(fx, y + 8.3, fz, e > 0 ? 0xf06a1c : 0xb3201f, e > 0 ? 0xf06a1c : 0xf1efe8, { wide: 1.9 }); }
      for (let k = 0; k < 14; k++) { const [a, b] = [(r() - 0.5) * w, 1 + r() * 7], c = Math.cos(yawOf(mid)), s = Math.sin(yawOf(mid)); crowd.add({ x: x + a * c + b * s, y: y + floor, z: z - a * s + b * c, yaw: r() * 6.28, standing: true }); }
      i += Math.ceil(w) + 12;
    } else {
      const n = 6 + Math.floor(r() * 12); for (let k = 0; k < n && i < line.length - 5; k++, i += 3) { const q = line[i], [x, z] = out(q, 41 + r() * 0.3), y = terrain.height(x, z), colour = r() < 0.82 ? 0xf1f0ec : [0x3f7fa6, 0xd65a3a, 0xe3b23c][Math.floor(r() * 3)]; f.begin(x, z, yawOf(q), 700 + i, y - 0.1); f.box(-1.05, 0.15, -2.6, 1.05, 2.15, 0, 'planks', { colour, top: null }); f.box(-0.42, 0.2, 0, 0.42, 1.95, 0.03, 'plaster', { colour: [0x2c6a94, 0xc9432c, 0x2f7d5b, 0xe9e6de][Math.floor(r() * 4)] }); for (const e of [1, -1]) f.sheet([-e * 0, 2.62, 0.25], [-e * 0, 2.62, -2.8], [e * 1.2, 2.1, -2.8], [e * 1.2, 2.1, 0.25], 'planks', { colour: 0xdad8d2, both: true }); f.sheet([-1.05, 2.14, 0], [1.05, 2.14, 0], [0, 2.6, 0], [0, 2.6, 0], 'planks', { colour, both: true }); }
      i += 16 + Math.floor(r() * 30);
    }
  }
  for (let k = 0; k < 90; k++) { const p = line[Math.min(line.length - 1, Math.floor(r() * line.length))], o = 5 + r() * 24, [x, z] = out(p, o); crowd.add({ x, y: terrain.height(x, z), z, yaw: r() * 6.28, standing: true }); if (r() < 0.4) crowd.add({ x: x + 0.8, y: terrain.height(x + 0.8, z), z: z + 0.3, yaw: r() * 6.28, standing: true }); }
  for (let i = 30; i < line.length; i += 130) { const [x, z] = out(line[i], 24), y = terrain.height(x, z); f.begin(x, z, yawOf(line[i]), 20, y); f.box(-0.14, -0.5, -0.14, 0.14, 2.3, 0.14, 'planks', { colour: 0xf0ede4 }); f.box(-0.15, 1.7, -0.15, 0.15, 2.0, 0.15, 'planks', { colour: 0xb32a20 }); }
}

/** Turbines in rows, far enough out that the haze has most of them. */
export function addWindFarm(group) {
  const list = [], r = makeRandom('wind farm'); for (let row = 0; row < 4; row++) for (let k = 0; k < 11; k++) list.push([2900 + row * 620 + (r() - 0.5) * 60, -900 + k * 560 + row * 210 + (r() - 0.5) * 60, r()]);
  const white = new THREE.MeshStandardMaterial({ color: 0xdfe3e4, roughness: 0.55, envMapIntensity: 0.5 }), HUB = 82, tower = new THREE.CylinderGeometry(1.7, 3.0, HUB, 8, 1).translate(0, HUB / 2, 0), base = new THREE.MeshStandardMaterial({ color: 0xd9a21c, roughness: 0.7 });
  const blade = [], nose = []; for (let b = 0; b < 3; b++) { const a = b / 3 * 6.2832, c = Math.cos(a), s = Math.sin(a), at = (x, y, z) => [x * c - y * s, x * s + y * c, z]; const pts = [[-1.0, 1.5, 0], [1.0, 1.5, 0], [2.0, 12, 0.3], [0.5, 55, 0.6], [-0.3, 55, 0.6], [-1.6, 12, 0.3]].map((p) => at(...p)); for (let i = 1; i < 5; i++) blade.push(...pts[0], ...pts[i], ...pts[i + 1]); }
  const rotor = new THREE.BufferGeometry(); rotor.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3)); rotor.computeVertexNormals(); void nose;
  const spin = new THREE.MeshStandardMaterial({ color: 0xe6e9ea, roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  spin.onBeforeCompile = (shader) => { shader.uniforms.uForestTime = forest.uForestTime; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uForestTime;').replace('#include <begin_vertex>', 'float a = uForestTime * 1.05 + instanceMatrix[ 3 ].z * 0.37, c_ = cos( a ), s_ = sin( a );\nvec3 transformed = vec3( position.x * c_ - position.y * s_, position.x * s_ + position.y * c_, position.z );'); };
  spin.customProgramCacheKey = () => 'rotor';
  const house = new THREE.BoxGeometry(4, 4, 11).translate(0, HUB, -3), foot = new THREE.CylinderGeometry(3.2, 3.2, 16, 8, 1).translate(0, 8, 0), m = new THREE.Matrix4(), WAY = Math.atan2(-0.92, -0.39);
  for (const [g, material, up] of [[tower, white, 0], [house, white, 0], [foot, base, 0], [rotor, spin, HUB]]) {
    const mesh = new THREE.InstancedMesh(g, material, list.length); list.forEach(([x, z], i) => { m.makeRotationY(WAY); const o = up ? 3.4 : 0; m.setPosition(x + Math.sin(WAY) * o, LEVEL + up, z + Math.cos(WAY) * o); mesh.setMatrixAt(i, m); }); mesh.name = 'wind-farm'; mesh.computeBoundingSphere(); group.add(mesh);
  }
}
export { fromSea };
