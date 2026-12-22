/**
 * Where a road has been joined, cut open and mended: the seams between paving
 * lanes, the joints where a day's work ended, patches of newer asphalt inside
 * a sealed cut, and cracks run over with hot tar.
 *
 * They lie on the road as decals. Their shapes are worked out in the shader in
 * metres, so a bead of tar five centimetres wide is that from a car's nose and
 * fades out, rather than breaking up, a hundred metres on. Nothing repeats and
 * nothing is evenly spaced: these are the marks a driver learns a lap by.
 */
import * as THREE from 'three';
import { wet } from '../../rain/shared.js';
import { hideFromOverridePasses } from '../noise.js';
import { makeRandom } from '../rng.js';
import { roadCrownY, ROAD_LIFT } from '../roadwork.js';
import { alongLap } from './rubber.js';

const BEAD = 0, PATCH = 1;
const VERTEX = /* glsl */`
attribute vec4 lay;          // metres across and along from the middle, and half its size
attribute vec4 how;          // what it is, a seed, how dark the tar and how dark the patch
varying vec4 vLay;
varying vec4 vHow;
varying float vFade;
void main() {
	vLay = lay; vHow = how;
	vec4 seen = modelViewMatrix * vec4( position, 1.0 );
	vFade = exp( seen.z / 260.0 );
	gl_Position = projectionMatrix * seen;
}`;
const FRAGMENT = /* glsl */`
varying vec4 vLay;
varying vec4 vHow;
varying float vFade;
uniform float uWet;
float chance( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float grain( vec2 p ) {
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( chance( i ), chance( i + vec2( 1, 0 ) ), f.x ), mix( chance( i + vec2( 0, 1 ) ), chance( i + vec2( 1, 1 ) ), f.x ), f.y );
}
// How much of a pixel a band reaching h to either side covers, d from its middle.
float band( float d, float h, float pixel ) { return clamp( ( min( d + 0.5 * pixel, h ) - max( d - 0.5 * pixel, - h ) ) / pixel, 0.0, 1.0 ); }
void main() {
	float seed = vHow.y * 97.0, a;
	if ( vHow.x < 0.5 ) {
		// Tar poured by hand: it wanders, swells and thins, and stops where the
		// joint is still tight and shows only as a crack.
		float y = vLay.y, d = vLay.x - ( grain( vec2( y * 0.6, seed ) ) - 0.5 ) * 0.06 - ( grain( vec2( y * 4.3, seed + 3.0 ) ) - 0.5 ) * 0.025;
		float open = smoothstep( 0.42, 0.52, grain( vec2( y * 0.05, seed + 7.0 ) ) ), half_ = mix( 0.004, 0.020 + 0.024 * grain( vec2( y * 1.9, seed + 5.0 ) ), open );
		a = vHow.z * band( d, half_, length( vec2( dFdx( vLay.x ), dFdy( vLay.x ) ) ) + 1e-4 ) * ( 0.8 + 0.4 * grain( vLay.xy * 9.0 + seed ) );
	} else {
		vec2 d = abs( vLay.xy ) - vLay.zw, w = vec2( length( vec2( dFdx( vLay.x ), dFdy( vLay.x ) ) ), length( vec2( dFdx( vLay.y ), dFdy( vLay.y ) ) ) ) + 1e-4;
		float rough = ( grain( vLay.xy * 1.6 + seed ) - 0.5 ) * 0.05, half_ = 0.018 + 0.022 * grain( vLay.xy * 2.3 - seed );
		vec2 cut = vec2( band( d.x - rough, half_, w.x ) * step( d.y, 0.03 ), band( d.y - rough, half_, w.y ) * step( d.x, 0.03 ) ), in_ = clamp( 0.5 - d / w, 0.0, 1.0 );
		a = max( vHow.w * in_.x * in_.y * ( 0.8 + 0.4 * grain( vLay.xy * vec2( 1.1, 0.35 ) + seed ) ), vHow.z * max( cut.x, cut.y ) );
	}
	// Under water it is the water one sees.
	a *= vFade * ( 1.0 - 0.6 * uWet );
	#ifdef TONE_MAPPING
		// Straight to the screen the road under it is already encoded.
		a = 1.0 - pow( 1.0 - a, 0.4545 );
	#endif
	gl_FragColor = vec4( vec3( 0.0 ), a );
}`;

/**
 * @param {number[]} line     the racing line, metres to the left at each frame
 * @param {number[]} arcLens  metres round the lap at each frame
 * @param {number} half       the road's half width
 */
export function addRepairs(group, frames, line, arcLens, half) {
  const { length, road } = alongLap(frames, arcLens, line), r = makeRandom(`repairs ${Math.round(length)}`), rnd = (a, b) => a + r() * (b - a), at = [], lay = [], how = [], index = [];
  const point = (s, lat) => { const p = road(s), l = Math.max(-half, Math.min(half, lat)); at.push(p.x + p.lx * l, ROAD_LIFT + roadCrownY(l, half) + 0.003, p.z + p.lz * l); return l; };
  const quad = (a, b, c, d) => index.push(a, b, c, c, b, d);

  /** A bead of tar from s0 to s1. `lat(s)` is where it runs, metres to the left. */
  function bead(s0, s1, lat, dark = 0.5) {
    const steps = Math.max(2, Math.ceil((s1 - s0) / 2.4)), seed = r(), first = at.length / 3, ROOM = 0.3;
    for (let k = 0; k <= steps; k++) { const s = s0 + (s1 - s0) * k / steps, l = lat(s); for (const e of [ROOM, -ROOM]) { point(s, l + e); lay.push(e, s, 1, 1); how.push(BEAD, seed, dark * Math.min(1, 3 * Math.min(k, steps - k)), 0); } if (k) { const v = first + k * 2; quad(v - 2, v, v - 1, v + 1); } }
  }
  /** The same across the road at `s`, from `a` to `b` metres to the left. */
  function across(s, a, b, dark = 0.5) {
    const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 1.2)), seed = r(), first = at.length / 3, ROOM = 0.3;
    for (let k = 0; k <= steps; k++) for (const e of [ROOM, -ROOM]) { const l = point(s - e, b + (a - b) * k / steps); lay.push(-e, l + 40, 1, 1); how.push(BEAD, seed, dark, 0); if (k && e < 0) { const v = first + k * 2; quad(v, v - 2, v + 1, v - 1); } }
  }
  /** Newer asphalt from s0 to s0 + long, between `a` and `b` metres to the left. */
  function patch(s0, long, a, b, dark, tar = 0.5) {
    const ns = Math.max(1, Math.ceil((long + 0.4) / 2.4)), nl = Math.max(1, Math.ceil((b - a + 0.4) / 1.2)), seed = r(), first = at.length / 3, mid = (a + b) / 2;
    for (let j = 0; j <= ns; j++) for (let i = 0; i <= nl; i++) {
      const y = -0.2 + (long + 0.4) * j / ns, l = point(s0 + y, b + 0.2 - (b - a + 0.4) * i / nl); lay.push(l - mid, y - long / 2, (b - a) / 2, long / 2); how.push(PATCH, seed, tar, dark);
      if (i && j) { const v = first + j * (nl + 1) + i; quad(v - nl - 2, v - 1, v - nl - 1, v); }
    }
  }

  // Paving lanes: a seam either side of the middle, and one down it.
  for (const share of [0.5, 0, -0.5]) { const phase = r() * 9, seam = (s) => half * share + 0.13 * Math.sin(s / 67 + phase) + 0.04 * Math.sin(s / 23 + phase * 2); for (let s = 0; s < length; s += 240) bead(s, Math.min(length, s + 240), seam, 0.34); }
  // Where a day's paving ended. A few cross the whole road; most stop at a
  // lane, for the outer one was laid another day.
  for (let k = 0; k < 11; k++) { const s = (k + rnd(0.1, 0.9)) / 11 * length, whole = r() < 0.4, cut = half * 0.5 * (r() < 0.5 ? 1 : -1); across(s, whole || cut > 0 ? -half - 0.4 : cut, whole || cut < 0 ? half + 0.4 : cut, 0.5); }
  // Long strips of new surface, laid by lane.
  const LANE = [-1.2, -0.5, 0, 0.5, 1.2];
  for (let k = 0; k < 8; k++) { const i = Math.floor(r() * 4), j = Math.min(4, i + 1 + Math.floor(r() * 2.2)); patch((k + rnd(0.1, 0.9)) / 8 * length, rnd(4, 24), LANE[i] * half, LANE[j] * half, rnd(0.07, 0.17), 0.55); }
  // Holes mended where the ground is bad, two or three together.
  for (let k = 0; k < 6; k++) { const s = r() * length; for (let i = 0, m = 1 + r() * 3; i < m; i++) { const l = rnd(-0.85, 0.75) * half; patch(s + rnd(0, 22), rnd(0.6, 3.4), l, l + rnd(0.5, 1.7), rnd(0.16, 0.32), 0.4); } }
  // Cracks, tarred one by one: across, along, and wandering between.
  for (let k = 0; k < 9; k++) {
    const s = r() * length; for (let i = 0, m = 2 + r() * 5; i < m; i++) {
      const s0 = s + rnd(-14, 14), long = rnd(2.5, 11), l0 = rnd(-0.9, 0.9) * half, lean = rnd(-0.45, 0.45), phase = r() * 9, wave = rnd(0.04, 0.16);
      bead(s0, s0 + long, (t) => l0 + lean * (t - s0) + wave * Math.sin((t - s0) * 1.3 + phase) + 0.4 * wave * Math.sin((t - s0) * 3.1), 0.6);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('lay', new THREE.Float32BufferAttribute(lay, 4)); g.setAttribute('how', new THREE.Float32BufferAttribute(how, 4));
  g.setIndex(index); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uWet: wet.uWet }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  // Under the paint: lines are done again when the road is.
  mesh.name = 'repairs'; hideFromOverridePasses(mesh); group.add(mesh);
}
