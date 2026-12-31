/**
 * Boats: a motor yacht, a sailing yacht and an open launch with an awning.
 * Hulls are lofted through a few sections, bow toward +z, water at y 0.
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';

const WHITE = [0.76, 0.755, 0.73], GLASS = [0.045, 0.062, 0.075], TEAK = [0.36, 0.24, 0.14], NAVY = [0.022, 0.045, 0.1], STEEL = [0.42, 0.43, 0.44], CLOTH = [0.05, 0.11, 0.25], RED = [0.34, 0.035, 0.028], GREEN = [0.03, 0.13, 0.09];

function shell() {
  const at = [], tint = [];
  const face = (points, colour) => { for (let i = 1; i + 1 < points.length; i++) for (const p of [points[0], points[i], points[i + 1]]) { at.push(...p); tint.push(...colour); } };
  return {
    face,
    /** Join sections of equal length; the colour is picked by the row between two points. */
    loft(sections, colour) { for (let i = 0; i + 1 < sections.length; i++) for (let k = 0; k + 1 < sections[i].length; k++) face([sections[i][k], sections[i][k + 1], sections[i + 1][k + 1], sections[i + 1][k]], colour(k, i)); },
    /** A block between two levels, each [y, half width, stern, bow]. */
    block([y0, w0, s0, b0], [y1, w1, s1, b1], side, top = side) {
      const p = [[-w0, y0, s0], [w0, y0, s0], [w0, y0, b0], [-w0, y0, b0]], q = [[-w1, y1, s1], [w1, y1, s1], [w1, y1, b1], [-w1, y1, b1]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face([p[i], q[i], q[j], p[j]], side); }
      face([q[0], q[3], q[2], q[1]], top);
    },
    geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; },
  };
}

/** The body of a hull and its deck. */
function hull(s, { long, wide, stern, bow, full = 3, rake = 1.6, side = WHITE, stripe = NAVY, deck = TEAK }) {
  const n = 9, port = [], star = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, b = wide / 2 * (1 - t ** full) * (0.9 + 0.1 * Math.sin(t * 3)) + 0.03, h = stern + (bow - stern) * t * t, z = -long / 2 + long * t, low = -long / 2 + (long - rake) * t;
    const ring = (k) => [[k * b, h, z], [k * b * 0.985, h * 0.86, z + (low - z) * 0.1], [k * b * 0.9, h * 0.26, z + (low - z) * 0.7], [k * b * 0.86, h * 0.12, z + (low - z) * 0.84], [k * b * 0.72, -0.35, low]];
    port.push(ring(1)); star.push(ring(-1).reverse());
  }
  const paint = (k) => [stripe === NAVY ? side : stripe, side, stripe, side][k];
  s.loft(port, paint); s.loft(star, (k) => paint(3 - k));
  for (let i = 0; i < n; i++) s.face([[port[i][0][0], port[i][0][1] - 0.12, port[i][0][2]], [port[i + 1][0][0], port[i + 1][0][1] - 0.12, port[i + 1][0][2]], [-port[i + 1][0][0], port[i + 1][0][1] - 0.12, port[i + 1][0][2]], [-port[i][0][0], port[i][0][1] - 0.12, port[i][0][2]]].reverse(), i > n - 4 ? WHITE : deck);
  s.face([...port[0], ...star[0]], side);
}

function motorYacht() {
  const s = shell(); hull(s, { long: 17, wide: 4.7, stern: 1.25, bow: 2.1 });
  // The cabin, its dark band of windows, and the open bridge above.
  s.block([1.2, 1.95, -4.6, 4.7], [1.62, 1.9, -4.6, 4.2], WHITE); s.block([1.62, 1.87, -4.5, 4.15], [2.36, 1.62, -4.3, 2.5], GLASS); for (const z of [-3.2, -1.7, -0.2, 1.3]) for (const k of [-1, 1]) s.face([[k * 1.885, 1.62, z], [k * 1.885, 1.62, z + 0.14], [k * 1.635, 2.36, z + 0.1], [k * 1.635, 2.36, z - 0.04]], WHITE); s.block([2.36, 1.72, -6.2, 2.7], [2.56, 1.72, -6.2, 2.5], WHITE);
  s.block([2.56, 1.5, -4.4, 1.3], [3.05, 1.42, -4.4, 0.75], WHITE, TEAK); s.block([3.05, 1.3, 0.35, 0.65], [3.4, 1.2, 0.0, 0.25], GLASS);
  for (const k of [-1, 1]) s.block([2.56, 0.09, -3.5, -2.9], [4.2, 0.09, -4.1, -3.7], WHITE);
  s.block([4.1, 1.5, -4.2, -3.5], [4.24, 1.5, -4.2, -3.5], WHITE); s.block([4.24, 0.32, -4.1, -3.6], [4.46, 0.24, -4.0, -3.7], WHITE);
  // Bathing platform and the rail round the bow.
  s.block([0.22, 1.9, -9.6, -8.4], [0.34, 1.9, -9.6, -8.4], TEAK);
  return s.geometry();
}
function sailingYacht() {
  const s = shell(); hull(s, { long: 11.8, wide: 3.5, stern: 0.95, bow: 1.3, rake: 1.1, full: 2.4 });
  s.block([0.9, 1.05, -1.6, 2.9], [1.42, 0.86, -1.5, 2.3], WHITE); s.block([1.08, 1.03, -1.2, 2.1], [1.28, 0.94, -1.2, 2.0], GLASS);
  s.block([0.9, 0.08, 1.0, 1.17], [16.2, 0.06, 1.02, 1.14], STEEL);                                    // mast
  s.block([1.95, 0.05, -4.1, 1.0], [2.1, 0.05, -4.1, 1.0], STEEL); s.block([2.1, 0.17, -4.0, 0.95], [2.46, 0.05, -3.9, 0.9], CLOTH);   // boom and furled sail
  s.block([8.6, 0.95, 1.05, 1.1], [8.66, 0.95, 1.05, 1.1], STEEL); s.block([1.5, 0.05, 5.35, 5.45], [15.6, 0.03, 1.16, 1.24], CLOTH);        // spreaders, forestay with its sail rolled up
  s.block([1.75, 1.1, -3.4, -1.7], [2.05, 0.95, -3.2, -1.9], CLOTH);
  return s.geometry();
}
function launch() {
  const s = shell(); hull(s, { long: 13.5, wide: 3.5, stern: 1.05, bow: 1.9, rake: 1.4, full: 2.6, side: GREEN, stripe: RED });
  s.block([2.85, 1.66, -5.6, 2.9], [3.02, 1.5, -5.5, 2.8], WHITE);
  for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const z = -5.3 + i * 1.6; s.block([1, 0.04, z, z + 0.08], [2.9, 0.04, z, z + 0.08], WHITE); s.face([[k * 1.5, 1, z], [k * 1.56, 1, z], [k * 1.56, 2.9, z], [k * 1.5, 2.9, z]], WHITE); }
  s.block([1, 1.5, -5.2, 2.5], [1.5, 1.5, -5.2, 2.5], TEAK, RED); s.block([1.2, 1.1, 2.9, 4.2], [2.5, 0.95, 3.0, 3.9], WHITE);
  return s.geometry();
}

/** The same yacht with her sails up. Far out they are all there is of her, so nothing thinner is drawn. */
function underSail() {
  const s = shell(); hull(s, { long: 11.8, wide: 3.5, stern: 0.95, bow: 1.3, rake: 1.1, full: 2.4 });
  s.block([0.9, 1.05, -1.6, 2.9], [1.42, 0.86, -1.5, 2.3], WHITE); s.block([1.08, 1.03, -1.2, 2.1], [1.28, 0.94, -1.2, 2.0], GLASS);
  // Each sail from its leading edge, full in the middle, in panels a shade apart.
  const sail = (foot, head, clew, belly) => { const N = 7, M = 5, at = (u, v) => { const w = v * (1 - u), full = belly * Math.sin(Math.PI * Math.min(1, v * 1.15)) * Math.sin(Math.PI * (0.12 + 0.88 * u)), p = [0, 1, 2].map((k) => foot[k] + (head[k] - foot[k]) * u + (clew[k] - foot[k]) * w); p[0] += full; p[2] -= 0.55 * Math.sin(Math.PI * u) * v * v; return p; }; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) s.face([at(i / N, j / M), at(i / N, (j + 1) / M), at((i + 1) / N, (j + 1) / M), at((i + 1) / N, j / M)], [0.80, 0.79, 0.75].map((c) => c * (i % 2 ? 1 : 0.95))); };
  sail([0, 2.1, 1.0], [0, 15.9, 1.0], [1.5, 2.0, -3.9], 0.75); sail([0, 1.6, 5.4], [0.05, 13.6, 1.3], [1.25, 2.0, 0.2], 0.7);
  return s.geometry();
}

const KINDS = [motorYacht, sailingYacht, launch, underSail];
/** @param {Array} berths [{ kind, x, z, yaw, size }] */
export function addBoats(group, berths, level) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0, envMapIntensity: 0.6, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uForestTime = forest.uForestTime;
    // Riding the ripples: a slow roll, each boat in its own time.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uForestTime;').replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	{ float own = dot( instanceMatrix[ 3 ].xz, vec2( 0.71, 1.37 ) ), roll = 0.014 * sin( uForestTime * 1.1 + own ), pitch = 0.006 * sin( uForestTime * 0.8 + own * 1.7 );
	transformed.xy += vec2( - transformed.y, transformed.x ) * roll; transformed.yz += vec2( - transformed.z, transformed.y ) * pitch; transformed.y += 0.03 * sin( uForestTime * 0.9 + own ); }`);
  };
  material.customProgramCacheKey = () => 'boats';
  KINDS.forEach((build, kind) => {
    const list = berths.filter((b) => b.kind === kind); if (!list.length) return;
    const mesh = new THREE.InstancedMesh(build(), material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((b, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, level, b.z), q.setFromAxisAngle(up, b.yaw), new THREE.Vector3(b.size, b.size, b.size))));
    mesh.name = 'boats'; mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh);
  });
}
