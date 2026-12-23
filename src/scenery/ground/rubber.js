/**
 * Rubber on the road: where cars brake for a corner, slide through it and
 * spin their wheels out of it, and where they leave the grid.
 *
 * Each mark is one tyre's width. What makes it rubber and not paint is in the
 * shader: laid on more heavily under the shoulders of the tyre than under its
 * middle, drawn out in fine streaks, patchy along its length, soft at its
 * edges. A corner gets a few dozen of them, most of them faint, no two on
 * quite the same line.
 */
import * as THREE from 'three';
import { wet } from '../../rain/shared.js';
import { hideFromOverridePasses } from '../noise.js';
import { makeRandom } from '../rng.js';
import { between } from '../lap.js';
import { roadCrownY, ROAD_LIFT } from '../roadwork.js';

const STEP = 1.5;
const VERTEX = /* glsl */`
attribute vec4 rub;
varying vec4 vRub;
varying float vFade;
void main() {
	vRub = rub;
	vec4 seen = modelViewMatrix * vec4( position, 1.0 );
	vFade = exp( seen.z / 330.0 );
	gl_Position = projectionMatrix * seen;
}`;
const FRAGMENT = /* glsl */`
varying vec4 vRub;
varying float vFade;
uniform float uWet;
float dot2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float grain( vec2 p ) {
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( dot2( i ), dot2( i + vec2( 1, 0 ) ), f.x ), mix( dot2( i + vec2( 0, 1 ) ), dot2( i + vec2( 1, 1 ) ), f.x ), f.y );
}
void main() {
	float u = abs( vRub.x ), wide = fwidth( vRub.x ), far = smoothstep( 0.25, 0.9, wide );
	// In a straight line both shoulders mark. In a bend the car leans on the outer
	// one: dark to a clean edge there, and thinning away toward the inside.
	float lean = floor( vRub.z * 0.5 + 0.25 ) - 1.0, both = mix( 0.55, 1.0, smoothstep( 0.1, 0.62, u ) ), one = 1.5 * smoothstep( - 1.0, 0.7, vRub.x * lean );
	float a = vRub.w * smoothstep( 1.0 + wide * 0.5, 0.78 - wide * 0.5, u ) * mix( lean == 0.0 ? both : one, 0.82, far );
	float streaks = grain( vec2( vRub.x * 6.5 + vRub.z * 37.0, vRub.y * 0.32 ) ) * 0.65 + grain( vec2( vRub.x * 17.0 - vRub.z * 11.0, vRub.y * 0.9 ) ) * 0.35;
	float patches = grain( vec2( vRub.z * 71.0, vRub.y * 0.55 ) ) * 0.6 + grain( vec2( vRub.z * 13.0 + vRub.x * 1.5, vRub.y * 2.1 ) ) * 0.4;
	a *= mix( smoothstep( 0.12, 0.72, streaks ) * 1.35, 0.72, far ) * ( 0.5 + 0.9 * patches );
	// Under water it is the water one sees.
	gl_FragColor = vec4( vec3( 0.0 ), a * vFade * ( 1.0 - 0.72 * uWet ) );
}`;

/**
 * The road by distance round the lap. `road(s)` is a point on its middle, the
 * way to its left, and where the racing `line` is there, metres to the left.
 */
export function alongLap(frames, arcLens, line) {
  const n = frames.length, length = arcLens[n - 1] + frames[n - 1].pos.distanceTo(frames[0].pos);
  function road(s) {
    s = ((s % length) + length) % length; let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arcLens[m] <= s) lo = m; else hi = m; }
    const last = s >= arcLens[n - 1], i = last ? n - 1 : lo, t = (s - arcLens[i]) / ((last ? length : arcLens[i + 1]) - arcLens[i]), { pos, left } = between(frames, i, t);
    return { x: pos.x, z: pos.z, lx: left.x, lz: left.z, line: line[i] + (line[(i + 1) % n] - line[i]) * t };
  }
  /** From s0 to s1 in steps of about `step`, and shorter ones where the road bends. */
  function steps(s0, s1, step) {
    const stops = [s0], count = Math.max(2, Math.ceil((s1 - s0) / step));
    for (let k = 1, a = road(s0); k <= count; k++) {
      const s = s0 + (s1 - s0) * k / count, b = road(s), m = Math.min(5, Math.max(1, Math.ceil(Math.abs(a.lx * b.lz - a.lz * b.lx) / 0.05)));
      for (let j = m - 1; j >= 0; j--) stops.push(s - (s1 - s0) / count * j / m);
      a = b;
    }
    return stops;
  }
  return { length, road, steps };
}

/**
 * @param {number[]} arcLens  metres round the lap at each frame
 * @param {{ half: number, grid?: boolean }} road
 */
export function addRubber(group, frames, curvature, line, arcLens, { half, grid = true }) {
  const n = frames.length, r = makeRandom('rubber'), at = [], rub = [], index = [], { road, steps } = alongLap(frames, arcLens, line);
  /** One tyre's mark from s0 to s1. `lat(k, line)` with k from 0 to 1 is where it runs, `lean` the side its weight is on: 1 left, -1 right. */
  function mark(s0, s1, lat, { width = 0.14, dark = 0.3, rise = 3, fall = 0.4, lean = 0 } = {}) {
    dark *= 1.4; const stops = steps(s0, s1, STEP), seed = r(), first = at.length / 3;
    for (let k = 0; k < stops.length; k++) {
      const s = stops[k], t = (s - s0) / (s1 - s0), p = road(s), l = lat(t, p.line), along = s - s0, a = dark * Math.min(1, along / rise) * Math.min(1, (1 - t) / fall);
      for (const e of [1, -1]) { const w = Math.max(-half + 0.25, Math.min(half - 0.25, l + e * width)); at.push(p.x + p.lx * w, ROAD_LIFT + roadCrownY(w, half) + 0.006, p.z + p.lz * w); rub.push(e, along, seed + 2 * (lean + 1), a); }
      if (k) { const v = first + k * 2; index.push(v - 2, v, v - 1, v - 1, v, v + 1); }
    }
  }
  const pair = (s0, s1, lat, o) => { for (const e of [-1, 1]) if (r() < 0.86) mark(s0 + r() * 1.5, s1 - r() * 4, (t, l) => lat(t, l) + e * 0.84, { ...o, dark: o.dark * (0.75 + r() * 0.5) }); };
  const spread = (m) => (r() + r() + r() - 1.5) * 1.33 * m;

  for (let i = 0; i < n;) {
    if (curvature[i] <= 0.004) { i++; continue; }
    let j = i, top = i; while (j < n && curvature[j] > 0.0016) { if (curvature[j] > curvature[top]) top = j; j++; }
    const s0 = arcLens[i], s1 = arcLens[Math.min(n - 1, j)], apex = arcLens[top], tight = Math.min(1, curvature[top] / 0.03); i = j + 12;
    // Braking for it, in a straight line, on the way across to where it turns in.
    for (let k = 0, m = 2 + Math.round(5 * tight * (0.6 + r() * 0.5)); k < m; k++) { const from = s0 - 8 - 46 * tight * r(), off = spread(1.3); pair(from, s0 + 4 + r() * 10, (t, l) => l + off * (1 - t * 0.6), { dark: 0.1 + 0.26 * r() * r() + 0.08 * tight, rise: 2 + r() * 7, fall: 0.3 + r() * 0.3 }); }
    const { tan } = frames[(top + 2) % n], { left } = frames[top], lean = tan.x * left.x + tan.z * left.z > 0 ? -1 : 1;
    // Through it, faint, with the tail a little out.
    for (let k = 0, m = 2 + Math.round(2 * r()); k < m; k++) { const off = spread(1.2); pair(s0 - 6 + r() * 14, Math.min(s1 + 8, s0 + 30 + r() * 90), (t, l) => l + off, { lean, dark: 0.07 + 0.1 * r(), rise: 9, fall: 0.5, width: 0.15 }); }
    // On the power out of it, running wide.
    const outside = Math.sign(line[Math.min(n - 1, top + 14)] - line[top]) || 1;
    for (let k = 0, m = 1 + Math.round(3 * tight * r()); k < m; k++) { const off = spread(0.9), slide = outside * (0.2 + r() * 0.7), from = apex + r() * 10; pair(from, from + 16 + 34 * r(), (t, l) => l + off + slide * t * t, { lean, dark: 0.12 + 0.26 * r() * tight, rise: 1.5 + r() * 4, fall: 0.55, width: 0.155 }); }
    // A front wheel locked: straight on while the road turns.
    if (r() < 0.25 + 0.5 * tight) {
      const from = s0 - 14 * r(), p = road(from), q = road(from + 1), dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), l0 = p.line + (r() < 0.5 ? -0.84 : 0.84) + spread(0.8), long = 12 + 14 * r();
      mark(from, from + long, (t) => { const c = road(from + long * t), x = p.x + p.lx * l0 + dx / l * long * t, z = p.z + p.lz * l0 + dz / l * long * t; return (x - c.x) * c.lx + (z - c.z) * c.lz; }, { dark: 0.42, rise: 1, fall: 0.25, width: 0.12 });
    }
  }
  // Off the grid: wheels spinning in every box (addStartingGrid in track.js).
  if (grid) for (let row = 0; row < 4; row++) for (const side of [-1, 1]) for (let k = 0; k < 2; k++) { const from = -4.2 - row * 7 + r() * 0.8, drift = spread(0.4); pair(from, from + 7 + r() * 13, (t) => 2.5 * side + drift * t * t, { dark: k ? 0.2 : 0.56, rise: 0.4, fall: 0.85, width: 0.15 }); }

  if (!index.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('rub', new THREE.Float32BufferAttribute(rub, 4)); g.setIndex(index); g.computeBoundingSphere();
  // Black, and laid over: it only ever takes light away, so it is right in sun and shade alike.
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uWet: wet.uWet }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  mesh.name = 'rubber'; mesh.renderOrder = 2; hideFromOverridePasses(mesh); group.add(mesh);
}
