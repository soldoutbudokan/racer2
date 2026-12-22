/**
 * Cars that are only parked: a hatchback, a saloon, an estate, a tall one and
 * a van, a few hundred triangles each, drawn all together for each stretch of
 * the circuit. They are here for their size: nothing tells the eye how large a
 * field or a street is as well as a row of cars.
 */
import * as THREE from 'three';
import { makeRandom } from '../rng.js';

const PAINT = 0, GLASS = 1, DARK = 2, CHROME = 3, WHITE = 4, RED = 5;
const LOOK = [[1, 1, 1, 1, 0.32], [0.018, 0.022, 0.026, 0, 0.08], [0.014, 0.014, 0.015, 0, 0.8], [0.35, 0.36, 0.37, 0, 0.3], [0.75, 0.78, 0.8, 0, 0.12], [0.32, 0.012, 0.01, 0, 0.2]];
const COATS = [[0xd9dadb, 22], [0x17181a, 20], [0x5b5f63, 17], [0xa4a8ab, 14], [0x1c2f4c, 8], [0x8e1b1b, 7], [0x31506f, 4], [0x3c4a3c, 3], [0x6d5a43, 2], [0xc7b48b, 1.5], [0xb8892a, 1]];

// Down the middle of the car from its tail: how far along, half width, sill, waist, roof, half width of the roof. A roof no higher than the waist is a bonnet or a boot.
const SHAPES = [
  // hatchback
  { wheel: 0.31, axle: [-1.24, 1.28], ribs: [[-1.98, 0.72, 0.42, 0.78, 0.78, 0.6], [-1.93, 0.82, 0.28, 0.94, 1.12, 0.56], [-1.62, 0.87, 0.24, 0.97, 1.42, 0.58], [-0.6, 0.89, 0.2, 0.95, 1.49, 0.61], [0.2, 0.89, 0.2, 0.93, 1.43, 0.6], [0.98, 0.88, 0.2, 0.92, 0.93, 0.68], [1.6, 0.86, 0.22, 0.83, 0.83, 0.66], [1.95, 0.78, 0.26, 0.68, 0.69, 0.6], [2.03, 0.64, 0.34, 0.56, 0.56, 0.52]] },
  // saloon
  { wheel: 0.33, axle: [-1.38, 1.43], ribs: [[-2.36, 0.74, 0.42, 0.86, 0.86, 0.62], [-2.3, 0.84, 0.3, 0.98, 1.0, 0.66], [-1.72, 0.89, 0.24, 1.0, 1.02, 0.66], [-1.02, 0.9, 0.2, 0.97, 1.4, 0.56], [-0.3, 0.9, 0.2, 0.95, 1.46, 0.59], [0.32, 0.9, 0.2, 0.93, 1.38, 0.57], [1.08, 0.89, 0.2, 0.91, 0.92, 0.68], [1.86, 0.87, 0.22, 0.82, 0.82, 0.66], [2.24, 0.78, 0.26, 0.68, 0.69, 0.6], [2.33, 0.62, 0.34, 0.56, 0.56, 0.52]] },
  // estate
  { wheel: 0.33, axle: [-1.36, 1.42], ribs: [[-2.34, 0.76, 0.42, 0.8, 0.8, 0.62], [-2.29, 0.85, 0.3, 0.98, 1.14, 0.58], [-2.02, 0.88, 0.24, 1.0, 1.42, 0.58], [-0.9, 0.9, 0.2, 0.98, 1.5, 0.61], [0.26, 0.9, 0.2, 0.94, 1.42, 0.59], [1.06, 0.89, 0.2, 0.92, 0.93, 0.68], [1.84, 0.87, 0.22, 0.83, 0.83, 0.66], [2.22, 0.78, 0.26, 0.69, 0.7, 0.6], [2.31, 0.62, 0.34, 0.57, 0.57, 0.52]] },
  // tall
  { wheel: 0.37, axle: [-1.32, 1.36], ribs: [[-2.24, 0.78, 0.5, 0.96, 0.96, 0.66], [-2.19, 0.89, 0.36, 1.1, 1.3, 0.6], [-1.9, 0.93, 0.3, 1.13, 1.62, 0.62], [-0.8, 0.95, 0.27, 1.1, 1.71, 0.66], [0.28, 0.95, 0.27, 1.07, 1.62, 0.64], [0.98, 0.94, 0.27, 1.06, 1.07, 0.74], [1.78, 0.92, 0.29, 0.99, 0.99, 0.72], [2.12, 0.84, 0.32, 0.86, 0.87, 0.66], [2.21, 0.68, 0.4, 0.7, 0.7, 0.58]] },
  // van
  { wheel: 0.35, axle: [-1.62, 1.72], van: true, ribs: [[-2.62, 0.9, 0.42, 1.14, 1.95, 0.78], [-2.58, 0.96, 0.3, 1.16, 2.08, 0.82], [-1.2, 0.98, 0.26, 1.16, 2.14, 0.84], [0.9, 0.98, 0.26, 1.15, 2.12, 0.82], [1.32, 0.98, 0.26, 1.14, 2.0, 0.78], [1.98, 0.96, 0.26, 1.12, 1.16, 0.78], [2.46, 0.9, 0.28, 0.92, 0.93, 0.72], [2.6, 0.72, 0.36, 0.7, 0.7, 0.6]] },
];

function carShape({ wheel, axle, ribs, van }) {
  const at = [], look = [], index = [];
  const point = (p, part) => { at.push(...p); look.push(...LOOK[part]); return at.length / 3 - 1; };
  const face = (a, b, c, d, part) => { const v = [a, b, c, d].map((p) => point(p, part)); index.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  for (let i = 0; i + 1 < ribs.length; i++) for (const e of [1, -1]) {
    const [z0, w0, s0, b0, r0, h0] = ribs[i], [z1, w1, s1, b1, r1, h1] = ribs[i + 1], put = (a, b, c, d, part) => (e < 0 ? face(a, b, c, d, part) : face(b, a, d, c, part)), X = (w, y, z) => [e * w, y, z];
    const cabin0 = r0 - b0 > 0.1, cabin1 = r1 - b1 > 0.1, side = cabin0 && cabin1;
    // Sill to the crease, crease to the waist, waist to the roof, and the roof.
    const m0 = s0 + (b0 - s0) * 0.62, m1 = s1 + (b1 - s1) * 0.62, inset = 0.045;
    put(X(w0 - 0.07, s0, z0), X(w1 - 0.07, s1, z1), X(w1, m1, z1), X(w0, m0, z0), PAINT); put(X(w0, m0, z0), X(w1, m1, z1), X(w1 - inset, b1, z1), X(w0 - inset, b0, z0), PAINT);
    if (side) { put(X(w0 - inset, b0, z0), X(w1 - inset, b1, z1), X(h1, r1 - 0.05, z1), X(h0, r0 - 0.05, z0), van && z1 < 0.95 ? PAINT : GLASS); put(X(h0, r0 - 0.05, z0), X(h1, r1 - 0.05, z1), X(0, r1, z1), X(0, r0, z0), PAINT); }
    else { const glass = cabin0 !== cabin1 && !(van && z0 < -2), y = (b, r, c) => (c ? r - 0.05 : b); put(X(w0 - inset, b0, z0), X(w1 - inset, b1, z1), X(h1, y(b1 + 0.01, r1, cabin1), z1), X(h0, y(b0 + 0.01, r0, cabin0), z0), PAINT); put(X(h0, y(b0 + 0.01, r0, cabin0), z0), X(h1, y(b1 + 0.01, r1, cabin1), z1), X(0, r1 + 0.012, z1), X(0, r0 + 0.012, z0), glass ? GLASS : PAINT); }
  }
  // The two ends, with their lamps and plates.
  for (const [k, e] of [[0, -1], [ribs.length - 1, 1]]) {
    const [z, w, s, b, , h] = ribs[k], q = (x0, y0, x1, y1, off, part) => { const c = [[x0, y0, z + e * off], [x1, y0, z + e * off], [x1, y1, z + e * off], [x0, y1, z + e * off]]; if (e > 0) face(...c, part); else face(c[1], c[0], c[3], c[2], part); };
    q(-w + 0.07, s, w - 0.07, b, 0, PAINT); q(-h * 0.8, s, h * 0.8, s + (b - s) * 0.42, 0.012, DARK); for (const f of [-1, 1]) q(f * w * 0.82 - 0.14, b - (e > 0 ? 0.14 : 0.2), f * w * 0.82 + 0.1, b - 0.02, 0.02, e > 0 ? WHITE : RED); q(-0.26, s + (b - s) * 0.45, 0.26, s + (b - s) * 0.45 + 0.11, 0.02, e > 0 ? WHITE : CHROME);
  }
  // Arches, tyres and rims; the shadow under the sill.
  const N = 12, W = Math.max(...ribs.map((q) => q[1]));
  for (const z of axle) for (const e of [1, -1]) {
    const ring = (r, x) => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2; return [e * x, wheel + Math.sin(a) * r, z + Math.cos(a) * r]; });
    const fan = (r, x, part) => { const mid = point([e * x, wheel, z], part), v = ring(r, x).map((p) => point(p, part)); for (let i = 0; i < N; i++) index.push(...(e > 0 ? [mid, v[(i + 1) % N], v[i]] : [mid, v[i], v[(i + 1) % N]])); };
    fan(wheel + 0.055, W + 0.002, DARK); fan(wheel, W + 0.012, DARK); fan(wheel * 0.66, W + 0.02, CHROME); fan(wheel * 0.2, W + 0.026, DARK);
    const a = ring(wheel, W + 0.012), b = ring(wheel, W - 0.2); for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (e < 0) face(b[i], b[j], a[j], a[i], DARK); else face(a[i], a[j], b[j], b[i], DARK); }
  }
  const z0 = ribs[0][0] + 0.1, z1 = ribs[ribs.length - 1][0] - 0.1; face([-0.7, 0.2, z0], [0.7, 0.2, z0], [0.7, 0.2, z1], [-0.7, 0.2, z1], DARK);
  // Mirrors.
  const door = ribs.findIndex((q, i) => i > 2 && q[4] - q[3] < 0.1); if (door > 0) { const [z, w, , b] = ribs[door]; for (const e of [1, -1]) { const x0 = e * (w - 0.02), x1 = e * (w + 0.16); const c = [[x0, b + 0.02, z - 0.3], [x1, b + 0.02, z - 0.3], [x1, b + 0.15, z - 0.3], [x0, b + 0.15, z - 0.3]]; if (e < 0) { face(...c, DARK); face(c[1], c[0], c[3], c[2], PAINT); } else { face(c[1], c[0], c[3], c[2], DARK); face(...c, PAINT); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('coat', new THREE.Float32BufferAttribute(look.filter((_, i) => i % 5 < 4), 4)); g.setAttribute('gloss', new THREE.Float32BufferAttribute(look.filter((_, i) => i % 5 === 4), 1)); g.setIndex(index); g.computeVertexNormals();
  // Round the body over its creases: neighbours' normals are shared where they meet at less than forty degrees.
  const n = g.attributes.normal, p = g.attributes.position, near = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 500)).join(); if (!near.has(key)) near.set(key, []); near.get(key).push(i); }
  const fresh = new Float32Array(n.array.length), a = new THREE.Vector3(), b = new THREE.Vector3(), sum = new THREE.Vector3(); for (const same of near.values()) for (const i of same) { a.fromBufferAttribute(n, i); sum.set(0, 0, 0); for (const j of same) { b.fromBufferAttribute(n, j); if (a.dot(b) > 0.72) sum.add(b); } sum.normalize().toArray(fresh, i * 3); } n.array.set(fresh);
  return g;
}

/**
 * @returns `add(x, z, yaw, { y, kind, colour })`, and `finish()` when all are parked
 */
export function makeCars(parent, name = 'cars', square = 160) {
  const r = makeRandom(`cars ${name}`), heaps = new Map(), sum = COATS.reduce((a, [, w]) => a + w, 0);
  const coat = () => { let x = r() * sum; for (const [hex, w] of COATS) if ((x -= w) < 0) return hex; return COATS[0][0]; };
  function add(x, z, yaw, { y = 0, kind = null, colour = null } = {}) {
    const which = kind ?? [0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 4][Math.floor(r() * 11)], key = `${which},${Math.floor(x / square)},${Math.floor(z / square)}`; if (!heaps.has(key)) heaps.set(key, []);
    heaps.get(key).push([x, y, z, yaw, colour ?? (which === 4 && r() < 0.6 ? 0xd9dadb : coat())]);
  }
  function finish() {
    if (!heaps.size) return;
    const shapes = new Map(), material = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0, envMapIntensity: 1 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 coat; attribute float gloss; varying float vGloss;').replace('#include <color_vertex>', 'vColor = coat.rgb * mix( vec3( 1.0 ), instanceColor, coat.a ); vGloss = gloss;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGloss;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGloss;');
    };
    material.customProgramCacheKey = () => 'parked-car';
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    for (const [key, list] of heaps) {
      const which = Number(key.split(',')[0]); if (!shapes.has(which)) shapes.set(which, carShape(SHAPES[which]));
      const mesh = new THREE.InstancedMesh(shapes.get(which), material, list.length); mesh.name = `${name}-${key}`; mesh.castShadow = mesh.receiveShadow = true;
      list.forEach(([x, y, z, yaw, hex], i) => { mesh.setMatrixAt(i, m.compose(at.set(x, y, z), q.setFromAxisAngle(up, yaw), one)); mesh.setColorAt(i, c.set(hex)); }); mesh.computeBoundingSphere(); parent.add(mesh);
    }
    heaps.clear();
  }
  return { add, finish };
}
