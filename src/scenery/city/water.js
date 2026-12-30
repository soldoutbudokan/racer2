/**
 * The bay: one sheet of water.
 *
 * Seen from the road it is always at a low angle, where water is a mirror of
 * wavelets. Each tilts the gaze up, so the water shows the sky from some way
 * above the horizon and is darker than the air behind it; it draws the far
 * shore out into upright smears; and under the sun every facet at the right
 * tilt throws a spark. The ripples come from a tile of slopes whose blue
 * channel carries their square, so when a wavelet falls below a pixel its tilt
 * is not lost but goes over into roughness.
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';
import { makeRandom } from '../rng.js';
import { rainNoise } from '../../rain/noise.js';
import { STORM_SKY_GLSL, storm } from '../../rain/shared.js';
import { CLEAR_SKY_GLSL, skyLook } from '../../sky.js';

const TILE = 128;

/** A tile of wind waves: slopes east and north, and their mean square. */
function rippleTile() {
  const r = makeRandom('ripples'), sum = new Float32Array(TILE * TILE * 2), waves = [];
  for (let i = 0; i < 46; i++) {
    // Round the wind, the shorter the wider spread.
    const long = 3 + 22 * r() ** 1.6, a = (r() + r() + r() - 1.5) * (0.7 + long * 0.03), m = Math.round(Math.cos(a) * long), n = Math.round(Math.sin(a) * long), k = Math.hypot(m, n) || 1;
    waves.push([m, n, (0.5 + r()) / Math.sqrt(k), r() * Math.PI * 2]);
  }
  for (const [m, n, tall, phase] of waves) {
    const k = Math.hypot(m, n) || 1, sx = m / k * tall, sy = n / k * tall;
    for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const c = Math.cos((m * i + n * j) / TILE * Math.PI * 2 + phase), o = (j * TILE + i) * 2; sum[o] += sx * c; sum[o + 1] += sy * c; }
  }
  let most = 0, square = 0; for (const v of sum) { most = Math.max(most, Math.abs(v)); square += v * v; }
  const data = new Uint8Array(TILE * TILE * 4), rms = Math.sqrt(square / sum.length);
  for (let i = 0; i < TILE * TILE; i++) { const x = sum[i * 2] / most, y = sum[i * 2 + 1] / most; data[i * 4] = Math.round((x * 0.5 + 0.5) * 255); data[i * 4 + 1] = Math.round((y * 0.5 + 0.5) * 255); data[i * 4 + 2] = Math.round(Math.min(1, (x * x + y * y)) * 255); data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, TILE, TILE, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(t, { name: 'ripples', wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  // How much to scale a sample by for a mean tilt of one.
  return { texture: t, unit: most / rms };
}

const VERTEX = /* glsl */`
#include <common>
#include <fog_pars_vertex>
varying vec3 vAt;
void main() {
	vec4 world = modelMatrix * vec4( position, 1.0 ); vAt = world.xyz;
	vec4 mvPosition = viewMatrix * world; gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tRipple; uniform samplerCube tBay; uniform sampler2D tDrift;
uniform float uBay, uStorm, uForestTime, uSharp; uniform vec4 uRoom; uniform vec3 uMiddle, uSunWorld;
varying vec3 vAt;
${STORM_SKY_GLSL}
${CLEAR_SKY_GLSL}

vec2 tilt = vec2( 0.0 ); float lost = 0.0;
// One layer of wavelets: a tile this many metres wide, turned and drifting.
void wavelets( const in vec2 p, const in float metres, const in vec2 turn, const in vec2 drift, const in float steep ) {
	vec2 q = vec2( p.x * turn.x + p.y * turn.y, p.y * turn.x - p.x * turn.y ) / metres + drift * uForestTime / metres;
	vec3 s = texture2D( tRipple, q ).rgb; vec2 a = s.xy * 2.0 - 1.0;
	tilt += vec2( a.x * turn.x - a.y * turn.y, a.x * turn.y + a.y * turn.x ) * steep; lost += max( s.z - dot( a, a ), 0.0 ) * steep * steep;
}
vec3 skyAt( const in vec3 d, const in float wide ) { return uStorm > 0.5 ? stormSky( d, 0.4, wide ) : clearSky( d, wide ); }
// The shores, as if the bay were a room with them painted on its walls.
vec3 seen( const in vec3 p, const in vec3 d, const in float blur ) {
	vec3 sky = skyAt( d, 0.003 * exp2( blur ) ); if ( uBay < 0.5 ) return sky;
	vec2 way = vec2( abs( d.x ) < 1e-4 ? 1e-4 : d.x, abs( d.z ) < 1e-4 ? 1e-4 : d.z ), t = max( ( uRoom.xy - p.xz ) / way, ( uRoom.zw - p.xz ) / way );
	vec4 shore = textureLod( tBay, p + d * max( min( t.x, t.y ), 1.0 ) - uMiddle, blur );
	return sky * ( 1.0 - shore.a ) + shore.rgb;
}

void main() {
	vec3 V = cameraPosition - vAt; float far = length( V ); V /= far;
	// Wind lies on a bay in patches: rough and dark here, slick and pale there.
	vec2 p = vAt.xz; float gust = texture2D( tDrift, p / 390.0 + uForestTime * vec2( 0.0016, 0.0007 ) ).r * 0.6 + texture2D( tDrift, p.yx / 131.0 - uForestTime * 0.0021 ).g * 0.4;
	float wind = mix( mix( 0.42, 1.3, smoothstep( 0.36, 0.62, gust ) ), 1.15, uStorm * 0.7 );
	wavelets( p, 9.7, vec2( 0.955, 0.296 ), vec2( 0.62, 0.05 ), uSharp * 0.052 * wind );
	wavelets( p, 23.0, vec2( 0.829, - 0.559 ), vec2( 0.95, - 0.1 ), uSharp * 0.047 * wind );
	wavelets( p, 61.0, vec2( 0.9, 0.436 ), vec2( 1.5, 0.12 ), uSharp * 0.028 );
	lost = lost * 0.5 + 0.0009 + 0.002 * uStorm;
	float rough = sqrt( lost ), low = max( V.y, 0.002 );
	vec3 N = normalize( vec3( - tilt.x, 1.0, - tilt.y ) );
	// A facet that leans away cannot be seen from here; the ones that lean this way are.
	N = normalize( N + V * max( 0.0, 0.02 - dot( N, V ) ) );
	vec3 R = reflect( - V, N ); R.y = abs( R.y ) + 1.5 * rough * exp( - 0.8 * low / rough );
	float facing = max( dot( N, V ), 0.0 ), F = 0.02 + 0.98 * pow( 1.0 - facing, 5.0 * exp( - 2.69 * rough ) ) / ( 1.0 + 22.7 * pow( rough, 1.5 ) );
	float blur = 1.2 + 9.0 * rough;
	vec3 at = vec3( clamp( p.x, uRoom.x + 1.0, uRoom.z - 1.0 ), 0.0, clamp( p.y, uRoom.y + 1.0, uRoom.w - 1.0 ) );
	float spread = 1.1 * rough + 0.012;
	vec3 mirror = seen( at, normalize( vec3( R.x, R.y, R.z ) ), blur ) * 0.42 + seen( at, normalize( vec3( R.x, max( R.y - spread, 0.004 ), R.z ) ), blur ) * 0.3 + seen( at, normalize( vec3( R.x, R.y + spread * 1.4, R.z ) ), blur ) * 0.28;
	// What light the water gives back from below: green over blue.
	vec3 deep = mix( vec3( 0.0095, 0.031, 0.040 ), vec3( 0.0125, 0.021, 0.024 ), uStorm ) * ( 0.86 + 0.28 * gust );
	vec3 colour = mix( deep, mirror, F );
	if ( uStorm < 0.5 ) {
		vec3 H = normalize( uSunWorld + V ); vec2 need = - H.xz / H.y - tilt; float v2 = lost + 0.0011;
		float spark = exp( - dot( need, need ) / ( 2.0 * v2 ) ) / ( 6.2832 * v2 ) / ( 4.0 * H.y * H.y * H.y * H.y * max( facing, 0.09 ) );
		// Far off one pixel holds many facets, but never the same ones for long.
		float glitter = texture2D( tDrift, p / 1.9 + uForestTime * vec2( 0.31, - 0.23 ) ).a * texture2D( tDrift, p.yx / 2.7 - uForestTime * vec2( 0.19, 0.27 ) ).a;
		colour += uSunColor * min( spark * ( 0.02 + 0.98 * pow( 1.0 - max( dot( H, V ), 0.0 ), 5.0 ) ) * mix( 1.0, glitter * 4.0, 0.75 ) * 2.6, 22.0 );
	}
	gl_FragColor = vec4( colour, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`;

/** The same water for another sea: what it gives back from below (linear), and how high it runs. */
const look = (deep, swell) => (deep ? FRAGMENT.replace('vec3( 0.0095, 0.031, 0.040 )', `vec3( ${deep.map((v) => v.toFixed(4)).join()} )`) : FRAGMENT)
	.replace('float rough = sqrt( lost )', swell === 1 ? 'float rough = sqrt( lost )' : `tilt *= ${swell.toFixed(2)}; lost *= ${(swell * swell).toFixed(3)};\n\tfloat rough = sqrt( lost )`);

/**
 * @param {number[]} room  x0, z0, x1, z1 of the stretch the shores stand round
 * @param {THREE.Vector3} middle  where the shores were drawn from
 */
export function makeWaterMaterial(room, middle, { deep = null, swell = 1 } = {}) {
  const ripple = rippleTile();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...skyLook, ...storm, uSunWorld: forest.uSunWorld, uForestTime: forest.uForestTime,
      tRipple: { value: ripple.texture }, uSharp: { value: ripple.unit }, tDrift: { value: rainNoise() }, tBay: { value: null }, uBay: { value: 0 }, uRoom: { value: new THREE.Vector4(...room) }, uMiddle: { value: middle },
    },
    vertexShader: VERTEX, fragmentShader: look(deep, swell), fog: true,
  });
  material.rippleMap = ripple.texture;       // an own property, so it is freed with it
  return material;
}
