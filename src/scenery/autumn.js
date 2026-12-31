/**
 * What an October wood does to a circuit: every tree has turned as far as its
 * kind and its own nature let it, leaves lie on the grass and along the edges
 * of the road, and a few are always on their way down.
 */
import * as THREE from 'three';
import { forest } from './forest/crownLight.js';
import { wet } from '../rain/shared.js';
import { makeRandom } from './rng.js';

/**
 * How each kind turns, as multiples of its summer green (linear): oaks go to
 * bronze and late, limes and birches to clear yellow, maples to scarlet.
 */
const TURNED = {
  oak: [[1.55, 1.12, 0.62], [2.35, 1.16, 0.44], [2.1, 0.86, 0.36], [1.2, 1.1, 0.72]],
  beech: [[3.1, 1.3, 0.3], [2.7, 0.95, 0.28], [2.75, 1.62, 0.34], [1.7, 1.35, 0.5]],
  lime: [[3.0, 2.1, 0.32], [2.2, 1.7, 0.4], [1.6, 1.42, 0.55]],
  ash: [[2.3, 1.78, 0.42], [1.5, 1.38, 0.6]],
  birch: [[3.1, 2.1, 0.28], [2.9, 1.75, 0.26]],
  maple: [[3.1, 0.62, 0.3], [3.3, 0.95, 0.26], [3.2, 1.5, 0.3]],
  poplar: [[2.3, 1.75, 0.4], [1.7, 1.5, 0.5]],
  thorn: [[1.5, 0.98, 0.6], [1.0, 0.95, 0.8], [1.9, 0.8, 0.45]],
  hazel: [[2.1, 1.6, 0.45], [1.3, 1.2, 0.65]],
};
/** One tree's colour. `luck` 0..1 picks among its kind's, `far` how much has turned. */
export function turnedTint(name, luck, far, bright) {
  const list = TURNED[name] ?? TURNED.oak, i = luck * list.length, a = list[Math.floor(i) % list.length], b = list[(Math.floor(i) + 1) % list.length], t = (i % 1) ** 2 * 0.5;
  return a.map((v, k) => Math.min(3.6, Math.max(0.05, (1 + (v + (b[k] - v) * t - 1) * far) * bright)));
}

// Colours a fallen leaf can have (linear).
const FALLEN = [[0.42, 0.15, 0.030], [0.50, 0.26, 0.040], [0.30, 0.095, 0.028], [0.19, 0.095, 0.040], [0.46, 0.33, 0.075], [0.34, 0.045, 0.022], [0.26, 0.14, 0.055]];

/** A leaf, folded a little along its middle rib, its tip and stalk bent the way `curl` goes. */
function leafShape(curl) {
  const g = new THREE.BufferGeometry(), half = [[0.15, -0.42], [0.29, -0.2], [0.33, 0.04], [0.24, 0.29], [0.09, 0.48]];
  const rim = [[0, curl * 0.7, -0.66], ...half.map(([x, z]) => [x, curl * (0.4 + 2 * x), z]), [0, curl * 1.2, 0.62], ...half.map(([x, z]) => [-x, curl * (0.4 + 2 * x), z]).reverse()], at = [...rim, [0, 0, 0]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.flatMap(() => [0, 1, 0]), 3));
  g.setIndex(rim.flatMap((_, i) => [rim.length, (i + 1) % rim.length, i])); return g;
}

/**
 * @param {THREE.Object3D} group
 * @param {object} o  frames, half the road's width, armco: metres from the middle to the barrier,
 *   paved(k): metres of kerb and strip beyond the road
 */
export function addFallenLeaves(group, { frames, half, armco }) {
  const r = makeRandom('fallen leaves'), sites = new Map(), n = frames.length, SPAN = 60;
  for (let k = 0; k < n; k++) {
    const stretch = Math.floor(k / SPAN); if (!sites.has(stretch)) sites.set(stretch, []);
    // They gather where the wind drops them, in drifts some metres long.
    for (const side of [1, -1]) { const drift = 0.5 + 0.5 * Math.sin(k * 0.21 + side * 2) * Math.sin(k * 0.057 + side), count = 5 + drift * drift * 16; for (let i = 0; i < count; i++) {
      const lat = r() < 0.8 ? half + 0.35 - Math.abs(r() + r() - 1) * 1.5 * (0.4 + drift) : half - r() * r() * half * 1.7;
      sites.get(stretch).push([k, side * Math.min(lat, armco - 0.6), r()]);
    } }
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.45 }), shape = leafShape(0.07), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), p = new THREE.Vector3(), size = new THREE.Vector3();
  for (const [stretch, list] of sites) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length); mesh.name = `fallen-leaves-${stretch}`; mesh.receiveShadow = true;
    list.forEach(([k, lat], i) => {
      const f = frames[k], ahead = r() * 2.2, s = 0.075 + r() * 0.085; p.set(f.pos.x + f.left.x * lat + f.tan.x * ahead, 0.024 + r() * 0.012, f.pos.z + f.left.z * lat + f.tan.z * ahead);
      mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5)), size.set(s, s * (r() < 0.3 ? 2.2 : 1), s))); const v = FALLEN[Math.floor(r() * FALLEN.length)], b = 0.65 + r() * 0.6; mesh.setColorAt(i, c.setRGB(v[0] * b, v[1] * b, v[2] * b));
    });
    mesh.computeBoundingSphere(); group.add(mesh);
  }

  // In the air: a box of them round the eye, each fixed to the world and
  // wrapped from one side of the box to the other, so there are always some.
  const COUNT = 260, ROOM = 34, HIGH = 13, air = new THREE.InstancedBufferGeometry(), base = leafShape(0.22); air.index = base.index; air.attributes.position = base.attributes.position; air.attributes.normal = base.attributes.normal; air.instanceCount = COUNT;
  const seed = new Float32Array(COUNT * 4), hue = new Float32Array(COUNT * 3); for (let i = 0; i < COUNT; i++) { seed.set([r(), r(), r(), r()], i * 4); hue.set(FALLEN[Math.floor(r() * 6)].map((v) => v * (0.9 + r() * 0.5)), i * 3); }
  air.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); air.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 3));
  const falling = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  falling.onBeforeCompile = (shader) => {
    shader.uniforms.uForestTime = forest.uForestTime; shader.uniforms.uWet = wet.uWet;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', /* glsl */`#include <common>
attribute vec4 seed; attribute vec3 hue; uniform float uForestTime; varying vec3 vHue;`)
      .replace('#include <begin_vertex>', /* glsl */`
	float fall = 0.7 + 0.5 * seed.w, t = uForestTime + seed.w * 40.0;
	vec3 room = vec3( ${ROOM.toFixed(1)}, ${HIGH.toFixed(1)}, ${ROOM.toFixed(1)} ), from = seed.xyz * room + vec3( t * 0.55 + sin( t * 1.3 + seed.x * 6.0 ) * 0.7, - t * fall, t * 0.25 + cos( t * 1.1 + seed.y * 6.0 ) * 0.7 );
	vec3 corner = vec3( cameraPosition.x - 0.5 * room.x, 0.0, cameraPosition.z - 0.5 * room.z );
	vec3 where = corner + mod( from - corner, room );
	// Tumbling, and small at the edges of the box so that none pops in.
	vec3 off = abs( where - corner - 0.5 * room ) / ( 0.5 * room ); float grown = smoothstep( 1.0, 0.8, max( off.x, off.z ) ) * smoothstep( 0.05, 0.4, where.y ) * smoothstep( ${HIGH.toFixed(1)}, ${(HIGH - 2).toFixed(1)}, where.y );
	float a = t * ( 1.6 + 2.0 * seed.x ), b = t * ( 1.1 + 1.7 * seed.y ); mat3 spin = mat3( cos( a ), 0.0, - sin( a ), 0.0, 1.0, 0.0, sin( a ), 0.0, cos( a ) ) * mat3( 1.0, 0.0, 0.0, 0.0, cos( b ), sin( b ), 0.0, - sin( b ), cos( b ) );
	vec3 transformed = where + spin * position * ( 0.05 + 0.03 * seed.w ) * grown; vHue = hue;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHue; uniform float uWet;').replace('#include <color_fragment>', 'diffuseColor.rgb = vHue * 1.5;')
      // Thin as they are, the light comes through whichever side it is on: seen
      // from under against the sky they glow, where a solid thing would be black.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vHue * mix( 1.5, 0.55, uWet );')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = viewMatrix[ 1 ].xyz; vec3 nonPerturbedNormal = normal;');
  };
  falling.customProgramCacheKey = () => 'falling-leaves';
  const mesh = new THREE.Mesh(air, falling); mesh.name = 'falling-leaves'; mesh.frustumCulled = false; group.add(mesh);
}

/** Leaves lying on turf, for the ground's own shader (ground/land.js). `amount` 0 to 1. */
export const LITTER_GLSL = /* glsl */`
vec4 fallen( const in vec2 p, const in float amount, const in float pixel ) {
	vec3 sum = vec3( 0.0 ); float cover = 0.0;
	for ( int layer = 0; layer < 2; layer ++ ) {
		float size = layer == 0 ? 0.088 : 0.066; vec2 q = ( layer == 0 ? p : vec2( p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8 ) + 7.3 ) / size, cell = floor( q );
		vec4 luck = textureLod( gritMap, ( cell + 0.5 ) / 512.0, 0.0 ), more = textureLod( gritMap, ( cell.yx + 91.5 ) / 512.0, 0.0 );
		float turn = 6.28 * fract( luck.a * 7.0 + more.g * 3.0 ); vec2 d = q - cell - 0.5 - ( vec2( fract( luck.r * 5.0 ), fract( more.b * 5.0 ) ) - 0.5 ) * 0.36;
		d = vec2( d.x * cos( turn ) + d.y * sin( turn ), d.y * cos( turn ) - d.x * sin( turn ) );
		float on = smoothstep( 1.0, 0.7, abs( d.y ) / max( 0.29 * ( 1.0 - d.x * d.x / 0.2 ), 0.001 ) ) * step( fract( luck.b * 9.0 + more.a * 5.0 ), amount );
		float hue = fract( luck.g * 11.0 + more.r * 6.0 ); vec3 leaf = mix( mix( vec3( 0.40, 0.145, 0.032 ), vec3( 0.44, 0.27, 0.055 ), smoothstep( 0.35, 0.5, hue ) ), vec3( 0.17, 0.085, 0.036 ), smoothstep( 0.62, 0.78, hue ) );
		leaf *= 0.72 + 0.5 * fract( more.a * 13.0 ) - 0.22 * smoothstep( 0.05, 0.0, abs( d.y ) );
		sum = mix( sum, leaf, on ); cover = max( cover, on );
	}
	// Smaller than a pixel they are a tone, not specks.
	float far = smoothstep( 0.022, 0.07, pixel ); return vec4( mix( sum, vec3( 0.29, 0.135, 0.040 ), far ), mix( cover, amount * 0.62, far ) );
}
`;
