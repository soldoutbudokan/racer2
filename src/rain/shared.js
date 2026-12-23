import * as THREE from 'three';
import { SKY_BLUR_GLSL } from '../scenery/paint.js';

/**
 * Ground that can be wet is drawn after every other solid thing, because it
 * mirrors them (mirror.js). It suits the dry too: much of the road is hidden
 * behind cars and barriers, and is then never shaded.
 */
export const GROUND_ORDER = 5;
/** Cars come between what stands round the circuit and the ground: the wet road mirrors them apart (mirror.js). */
export const CAR_ORDER = GROUND_ORDER - 0.5;

/**
 * Uniforms the rain's shaders have in common, passed around as the same
 * `{ value }` objects, so setting one here sets it in every material that
 * was built with it. Nothing in here costs anything while it is dry.
 */
export const storm = {
  tStormNoise: { value: null },
  tDeck: { value: null },                             // the cloud's underside (deck.js)
  uDeckTurn: { value: 0 },                            // and how far round it is turned over this circuit
  // As bright as the light it gives says it must be: nothing it falls on can
  // outshine it, whatever its colour.
  uStormLow: { value: new THREE.Color(0xc8ced3) },    // at the horizon; also the fog colour
  uStormHigh: { value: new THREE.Color(0x9ba1a7) },   // straight up
  uStormTime: { value: 0 },
};

export const wet = {
  uWet: { value: 0 },                                 // 0 dry, 1 rain
  tMirror: { value: null },                           // what the wet ground reflects (mirror.js)
  tMirrorSoft: { value: null },                       // the same, smeared by the film's ripples
  // xy: 1 / size of the buffer the road is drawn into, z: 1 when the mirror
  // is there to read, 0 when the road has only the sky to reflect.
  uWetScreen: { value: new THREE.Vector4(1, 1, 0, 0) },
  uWetFocal: { value: new THREE.Vector2(1, 1) },      // screen heights/widths per unit of slope
  uWetHigh: { value: 0.16 },                          // how high what stands round the circuit hides the sky, for want of a mirror
  uWetPlace: { value: 0 },                            // how far round the lap this view is, 0 to 1 (skyline.js)
};

/** The car lamps that matter to this frame (lamps.js), nearest first. */
export const MAX_LAMPS = 14;
const lampList = () => ({ value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) });
export const lampUniforms = {
  uLampAt: lampList(),       // world position, radius
  uLampGlow: lampList(),     // brightness toward this camera
  uLampTint: lampList(),     // colour and brightness in every direction
  uLampAim: lampList(),      // which way it shines, and how much of that lights the spray
  uLampCount: { value: 0 },
};

/**
 * The rain cloud, as radiance along a world direction. The dome draws it, the
 * environment capture lights the scene with it, and the wet road falls back on
 * it wherever its reflected ray leaves the screen, so the three always agree.
 * STORM_LIGHT_GLSL is the smooth sky alone; STORM_SKY_GLSL has the cloud in it,
 * blurred over the angle `wide`, in radians, for what mirrors it.
 */
export const STORM_FALLOFF = '3.4';    // how soon the horizon's light gives way to the dark overhead
export const STORM_LIGHT_GLSL = /* glsl */`
uniform vec3 uStormLow;
uniform vec3 uStormHigh;
vec3 stormLight( const in vec3 dir ) { return mix( uStormLow, uStormHigh, 1.0 - exp( - max( dir.y, 0.0 ) * ${STORM_FALLOFF} ) ); }
`;
export const STORM_SKY_GLSL = /* glsl */`
uniform sampler2D tDeck;
uniform float uDeckTurn;
${STORM_LIGHT_GLSL}${SKY_BLUR_GLSL}
vec3 stormSky( const in vec3 dir, const in float detail, const in float wide ) {
	float lit = textureLod( tDeck, vec2( atan( dir.x, dir.z ) * 0.15915494 + uDeckTurn, sqrt( max( dir.y, 0.0 ) ) ), skyBlur( tDeck, wide ) ).r * 2.0;
	// Bluer where it is thick, as rain clouds are.
	return stormLight( dir ) * mix( vec3( 1.0 ), lit * mix( vec3( 0.975, 0.995, 1.025 ), vec3( 1.015, 1.0, 0.98 ), smoothstep( 0.6, 1.5, lit ) ), detail );
}
vec3 stormSky( const in vec3 dir, const in float detail ) { return stormSky( dir, detail, 0.0 ); }
`;
