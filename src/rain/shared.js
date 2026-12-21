import * as THREE from 'three';

/**
 * Ground that can be wet is drawn after every other solid thing, because it
 * mirrors them (mirror.js). It suits the dry too: much of the road is hidden
 * behind cars and barriers, and is then never shaded.
 */
export const GROUND_ORDER = 5;

/**
 * Uniforms the rain's shaders have in common, passed around as the same
 * `{ value }` objects, so setting one here sets it in every material that
 * was built with it. Nothing in here costs anything while it is dry.
 */
export const storm = {
  tStormNoise: { value: null },
  uStormLow: { value: new THREE.Color(0x9aa3a8) },    // at the horizon; also the fog colour
  uStormHigh: { value: new THREE.Color(0x4f585f) },   // straight up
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
 */
export const STORM_FALLOFF = '3.4';    // how soon the horizon's light gives way to the dark overhead
export const STORM_SKY_GLSL = /* glsl */`
uniform sampler2D tStormNoise;
uniform vec3 uStormLow;
uniform vec3 uStormHigh;
uniform float uStormTime;
vec3 stormSky( const in vec3 dir, const in float detail ) {
	float up = max( dir.y, 0.0 );
	vec3 col = mix( uStormLow, uStormHigh, 1.0 - exp( - up * ${STORM_FALLOFF} ) );
	if ( detail > 0.0 ) {
		// The cloud base is a plane overhead, so its billows crowd together
		// toward the horizon and melt into the haze there.
		vec2 p = dir.xz / ( up + 0.085 );
		vec2 drift = uStormTime * vec2( 0.0030, 0.0018 );
		vec2 warp = texture2D( tStormNoise, p * 0.021 - drift * 0.6 ).gr - 0.5;
		vec2 q = p * 0.034 + warp * 0.10 + drift;
		float big = texture2D( tStormNoise, q ).r;
		float lit = texture2D( tStormNoise, q + vec2( 0.016, -0.011 ) ).r;
		float fine = texture2D( tStormNoise, p * 0.16 + warp * 0.35 + drift * 2.4 ).g;
		float shape = ( big - 0.5 ) * 1.25 + ( fine - 0.5 ) * 0.35;
		col *= 1.0 + ( shape * 0.55 + ( big - lit ) * 1.6 ) * smoothstep( 0.015, 0.22, up ) * detail;
	}
	return max( col, vec3( 0.0 ) );
}
`;
