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
attribute vec4 how;          // what it is, a seed, how dark the tar, and how dark the patch or how much of a joint is tarred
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
		// A joint is a hairline, gone a few car lengths off. Here and there it has
		// opened and been run over with tar, poured by hand: that wanders, swells
		// and thins.
		float y = vLay.y, share = vHow.w, open = smoothstep( 0.0, 0.10, share - grain( vec2( y * 0.07, seed + 7.0 ) ) * 0.72 - grain( vec2( y * 0.31, seed + 9.0 ) ) * 0.28 );
		float d = vLay.x - ( ( grain( vec2( y * 0.6, seed ) ) - 0.5 ) * 0.05 + ( grain( vec2( y * 2.7, seed + 3.0 ) ) - 0.5 ) * 0.014 ) * ( 0.25 + 0.75 * share );
		float half_ = mix( 0.0035, 0.009 + 0.019 * grain( vec2( y * 1.9, seed + 5.0 ) ), open );
		a = vHow.z * mix( 0.75, 1.0, open ) * band( d, half_, length( vec2( dFdx( vLay.x ), dFdy( vLay.x ) ) ) + 1e-4 ) * ( 0.7 + 0.6 * grain( vLay.xy * 9.0 + seed ) );
	} else {
		vec2 d = abs( vLay.xy ) - vLay.zw, w = vec2( length( vec2( dFdx( vLay.x ), dFdy( vLay.x ) ) ), length( vec2( dFdx( vLay.y ), dFdy( vLay.y ) ) ) ) + 1e-4;
		float rough = ( grain( vLay.xy * 1.6 + seed ) - 0.5 ) * 0.05, half_ = 0.010 + 0.018 * grain( vLay.xy * 2.3 - seed );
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
  const { length, road, steps } = alongLap(frames, arcLens, line), r = makeRandom(`repairs ${Math.round(length)}`), rnd = (a, b) => a + r() * (b - a), at = [], lay = [], how = [], index = [];
  const point = (s, lat) => { const p = road(s), l = Math.max(-half, Math.min(half, lat)); at.push(p.x + p.lx * l, ROAD_LIFT + roadCrownY(l, half) + 0.003, p.z + p.lz * l); return l; };
  const quad = (a, b, c, d) => index.push(a, b, c, c, b, d);

  /** A joint or a crack from s0 to s1, `tar` the share of it that is tarred. `lat(s)` is where it runs, metres to the left. */
  function bead(s0, s1, lat, dark, tar, step = 2.4) {
    const stops = steps(s0, s1, step), last = stops.length - 1, seed = r(), first = at.length / 3, ROOM = 0.3;
    for (let k = 0; k <= last; k++) { const s = stops[k], l = lat(s); for (const e of [ROOM, -ROOM]) { point(s, l + e); lay.push(e, s, 1, 1); how.push(BEAD, seed, dark * Math.min(1, 0.5 * Math.min(k, last - k)), tar); } if (k) { const v = first + k * 2; quad(v - 2, v, v - 1, v + 1); } }
  }
  /** The same across the road at `s`, from `a` to `b` metres to the left. */
  function across(s, a, b, dark, tar) {
    const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 1.2)), seed = r(), first = at.length / 3, ROOM = 0.3;
    for (let k = 0; k <= steps; k++) for (const e of [ROOM, -ROOM]) { const l = point(s - e, b + (a - b) * k / steps); lay.push(-e, l + 40, 1, 1); how.push(BEAD, seed, dark, tar); if (k && e < 0) { const v = first + k * 2; quad(v, v - 2, v + 1, v - 1); } }
  }
  /** Newer asphalt from s0 to s0 + long, between `a` and `b` metres to the left. */
  function patch(s0, long, a, b, dark, tar = 0.5) {
    const ns = Math.max(1, Math.ceil((long + 0.4) / 2.4)), nl = Math.max(1, Math.ceil((b - a + 0.4) / 1.2)), seed = r(), first = at.length / 3, mid = (a + b) / 2;
    for (let j = 0; j <= ns; j++) for (let i = 0; i <= nl; i++) {
      const y = -0.2 + (long + 0.4) * j / ns, l = point(s0 + y, b + 0.2 - (b - a + 0.4) * i / nl); lay.push(l - mid, y - long / 2, (b - a) / 2, long / 2); how.push(PATCH, seed, tar, dark);
      if (i && j) { const v = first + j * (nl + 1) + i; quad(v - nl - 2, v - 1, v - nl - 1, v); }
    }
  }

  // Paving lanes: a seam either side of the middle, and one down it, as
  // straight as the paver ran.
  for (const share of [0.5, 0, -0.5]) { const phase = r() * 9, seam = (s) => half * share + 0.05 * Math.sin(s / 67 + phase) + 0.012 * Math.sin(s / 23 + phase * 2); for (let s = 0; s < length; s += 240) bead(s, Math.min(length, s + 240), seam, 0.4, 0.27); }
  // Where a day's paving ended. A few cross the whole road; most stop at a
  // lane, for the outer one was laid another day.
  for (let k = 0; k < 7; k++) { const s = (k + rnd(0.1, 0.9)) / 7 * length, whole = r() < 0.4, cut = half * 0.5 * (r() < 0.5 ? 1 : -1); across(s, whole || cut > 0 ? -half - 0.4 : cut, whole || cut < 0 ? half + 0.4 : cut, 0.42, 0.45); }
  // Long strips of new surface, laid by lane.
  const LANE = [-1.2, -0.5, 0, 0.5, 1.2];
  for (let k = 0; k < 8; k++) { const i = Math.floor(r() * 4), j = Math.min(4, i + 1 + Math.floor(r() * 2.2)); patch((k + rnd(0.1, 0.9)) / 8 * length, rnd(4, 24), LANE[i] * half, LANE[j] * half, rnd(0.07, 0.17), 0.34); }
  // Holes mended where the ground is bad: cut one after another along the same
  // wheel track or seam, longer than they are wide.
  for (let k = 0; k < 6; k++) {
    const l = rnd(-0.85, 0.70) * half, wide = rnd(0.55, 1.25), dark = rnd(0.09, 0.19);
    for (let i = 0, m = 1 + r() * 3, s = r() * length; i < m; i++) { const long = rnd(1.4, 6.5), a = l + rnd(-0.08, 0.08); patch(s, long, a, a + wide * rnd(0.85, 1.2), dark * rnd(0.8, 1.2), 0.36); s += long + rnd(1.5, 11); }
  }
  // Cracks, tarred one by one: they start and stop, and wander as they go.
  for (let k = 0; k < 6; k++) {
    const s = r() * length; for (let i = 0, m = 1 + r() * 3; i < m; i++) {
      const s0 = s + rnd(-14, 14), long = rnd(4, 11), l0 = rnd(-0.85, 0.85) * half, lean = rnd(-0.22, 0.22), a = r() * 9, b = r() * 9, wave = rnd(0.03, 0.08);
      bead(s0, s0 + long, (t) => l0 + lean * (t - s0) + wave * (Math.sin((t - s0) * 0.9 + a) + 0.5 * Math.sin((t - s0) * 2.3 + b)), 0.46, 0.75, 0.5);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('lay', new THREE.Float32BufferAttribute(lay, 4)); g.setAttribute('how', new THREE.Float32BufferAttribute(how, 4));
  g.setIndex(index); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uWet: wet.uWet }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  // Under the paint: lines are done again when the road is.
  mesh.name = 'repairs'; hideFromOverridePasses(mesh); group.add(mesh);
}
