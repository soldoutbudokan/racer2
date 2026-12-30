/**
 * The North Sea: one sheet of water, and along its edge the surf.
 *
 * Waves come in over the sandbanks in rows. Each stands up as it nears the
 * bank, breaks in some places before others, and runs on as foam that thins
 * behind it; the last of it goes up the sand as a sheet of water with a white
 * edge, and back. The rows are a narrow mesh over the water, displaced and
 * coloured by the same function of place and time.
 */
import * as THREE from 'three';
import { makeWaterMaterial } from '../city/water.js';
import { forest } from '../forest/crownLight.js';
import { rainNoise } from '../../rain/noise.js';
import { GROUND_ORDER } from '../../rain/shared.js';
import { alongShore, LEVEL } from './shore.js';

const OUT = 128, UP = 15;                 // m of surf before and above the water's edge

const WAVE_GLSL = /* glsl */`
uniform sampler2D tFoam; uniform float uForestTime;
varying vec2 vSurf; varying float vFace;
const float APART = 27.0;
// o metres out, s metres along: how far a crest is behind (0 to 1, 0 at the crest), its strength, how much of it has broken.
vec3 breaker( const in float s, const in float o ) {
	float bend = texture2D( tFoam, vec2( s / 2600.0, 0.13 ) ).r * 1.9 + texture2D( tFoam, vec2( s / 900.0, 0.61 ) ).g * 0.42;
	float phase = o / APART + uForestTime * 0.105 + bend, id = floor( phase ), f = phase - id;
	vec4 own = texture2D( tFoam, vec2( id * 0.137 + s / 1500.0, id * 0.311 + s / 2300.0 ) ), part = texture2D( tFoam, vec2( s / 330.0 + id * 0.37, id * 0.173 ) );
	float bank = smoothstep( 116.0, 78.0, o ) * smoothstep( 1.0, 14.0, o ), tall = bank * ( 0.45 + 1.1 * smoothstep( 0.32, 0.66, own.r ) );
	float broken = smoothstep( 0.38, 0.64, part.g * 0.7 + own.b * 0.3 + 0.42 * smoothstep( 88.0, 24.0, o ) - 0.10 );
	return vec3( f, tall, broken );
}
`;

export function addSea(group, coast) {
  const material = makeWaterMaterial([-9e3, -9e3, 9e3, 9e3], new THREE.Vector3(), { deep: [0.026, 0.056, 0.052], swell: 1.5 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(22000, 22000).rotateX(-Math.PI / 2).translate(3000, LEVEL, 2000), material);
  water.name = 'bay-water'; water.renderOrder = GROUND_ORDER + 0.5; water.userData.parked = true; group.add(water);          // lies under the land: nothing the ground map should call built (ground/map.js)

  // Rows from out at sea to the top of the beach; close together where the waves are.
  const points = alongShore(...coast.surf, 5), rows = []; for (let o = OUT; o > 12; o -= 2.4) rows.push(o); for (let o = 12; o >= -UP; o -= 1.5) rows.push(o);
  const at = new Float32Array(points.length * rows.length * 3), uv = new Float32Array(points.length * rows.length * 2), way = new Float32Array(points.length * rows.length * 2), index = [], n = rows.length;
  points.forEach(([x, z, ox, oz, s], i) => rows.forEach((o, j) => {
    const k = i * n + j; at.set([x + ox * o, o > 0 ? LEVEL : LEVEL - o * 0.034 + 0.03, z + oz * o], k * 3); uv.set([s - points[0][4], o], k * 2); way.set([ox, oz], k * 2);
    if (i && j) index.push(k - n - 1, k - 1, k - n, k - 1, k, k - n);
  }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('surf', new THREE.BufferAttribute(uv, 2)); g.setAttribute('way', new THREE.BufferAttribute(way, 2));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(at.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(index); g.computeBoundingSphere();
  const surf = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: -20 });
  surf.foamMap = null;
  surf.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tFoam: { value: rainNoise() }, uForestTime: forest.uForestTime });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 surf, way;\n${WAVE_GLSL}`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
	vSurf = surf; vec3 w = breaker( surf.x, surf.y ), ahead = breaker( surf.x, surf.y - 1.2 );
	// Steep in front, a long back.
	float high = w.y * 0.95 * ( w.x < 0.5 ? exp( - w.x * w.x * 60.0 ) : exp( - ( 1.0 - w.x ) * ( 1.0 - w.x ) * 420.0 ) ), before = ahead.y * 0.95 * ( ahead.x < 0.5 ? exp( - ahead.x * ahead.x * 60.0 ) : exp( - ( 1.0 - ahead.x ) * ( 1.0 - ahead.x ) * 420.0 ) );
	vFace = clamp( ( high - before ) / 0.5, 0.0, 1.0 );
	vec3 objectNormal = normalize( vec3( - way.x * ( high - before ) / 1.2, 1.0, - way.y * ( high - before ) / 1.2 ) );`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += high;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${WAVE_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */`{
	float s = vSurf.x, o = vSurf.y; vec3 w = breaker( s, o );
	vec4 lace = texture2D( tFoam, vec2( s / 13.0, o / 8.0 + uForestTime * 0.05 ) ), fine = texture2D( tFoam, vec2( s / 4.1, o / 3.3 + uForestTime * 0.09 ) );
	vec4 froth = texture2D( tFoam, vec2( s / 1.9, o / 1.5 - uForestTime * 0.03 ) );
	float web = lace.r * 0.42 + fine.g * 0.33 + froth.r * 0.25;
	// White along the crest where it has broken, then torn up more and more behind it.
	float behind = w.x > 0.95 ? 0.0 : w.x, thin = mix( 0.22, 0.66, pow( behind, 0.45 ) );
	float wake = smoothstep( thin, thin + 0.13, web ) * ( 1.0 - smoothstep( 0.45, 0.98, behind ) ) * smoothstep( 0.02, 0.05, w.x + 0.05 * step( 0.95, w.x ) + 0.02 );
	float foam = clamp( w.y * w.z * 1.5, 0.0, 1.0 ) * wake * step( 0.0, o );
	// Churned up, the water over the banks is the colour of the sand under it.
	float shoal = 0.40 * smoothstep( 70.0, 8.0, o ) * step( 0.0, o );
	// The last of each wave runs up the beach and back.
	float tide = uForestTime * 0.40 + texture2D( tFoam, vec2( s / 210.0, 0.77 ) ).r * 9.0, reach = - 3.6 - 5.2 * ( 0.5 + 0.5 * sin( tide ) ) * ( 0.5 + texture2D( tFoam, vec2( s / 61.0, 0.21 ) ).g ) - 1.2 * lace.b;
	float sheet = smoothstep( reach, reach + 0.5, o ) * ( 1.0 - step( 0.0, o ) ), edge = sheet * ( 1.0 - smoothstep( 0.3, 1.5, o - reach ) ), near = smoothstep( 7.0, 0.0, abs( o - 0.5 ) ) * smoothstep( 0.44, 0.62, web );
	foam = max( foam, max( edge * smoothstep( 0.25, 0.5, web ), near * 0.8 * max( sheet, step( 0.0, o ) ) ) );
	float body = max( shoal, sheet * 0.42 ), glass = vFace * w.y * ( 1.0 - w.z * 0.8 ) * 0.75 * step( 0.0, o );
	float a = 1.0 - ( 1.0 - foam ) * ( 1.0 - body ) * ( 1.0 - glass );
	vec3 under = mix( vec3( 0.16, 0.165, 0.125 ), vec3( 0.045, 0.085, 0.07 ), glass / max( glass + body, 1e-3 ) );
	diffuseColor = vec4( mix( under, vec3( 1.45, 1.48, 1.50 ) * ( 0.72 + 0.5 * froth.g ), foam / max( a, 1e-3 ) ), a * smoothstep( ${OUT.toFixed(1)}, ${(OUT - 12).toFixed(1)}, o ) );
}`);
  };
  surf.customProgramCacheKey = () => 'surf';
  const mesh = new THREE.Mesh(g, surf); mesh.name = 'surf'; mesh.userData.parked = true; mesh.receiveShadow = false; mesh.renderOrder = GROUND_ORDER + 0.6; group.add(mesh);
  return { water, surf: mesh };
}
