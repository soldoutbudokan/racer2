import { thin } from '../scenery/thin.js';
import { GRAIN_GLSL } from './noise.js';
import { storm, wet, lampUniforms, MAX_LAMPS, STORM_LIGHT_GLSL } from './shared.js';
export { GROUND_ORDER } from './shared.js';

/**
 * Ground that can get wet.
 *
 * Wet tarmac is close to black and nearly everything seen on it is
 * reflection: silver where it mirrors the sky, dark where it mirrors the
 * trees, with the stones breaking both up into short sideways glints. So in
 * the rain the material keeps a darkened version of its own colour and swaps
 * the environment map's highlight for the real thing: a lookup into the mirror
 * image worked out in mirror.js, bent by the tilt of the water at this pixel
 * and weighted by the Fresnel term of a water film.
 *
 * One program covers both weathers. Dry, it costs one comparison.
 */
const PARS = /* glsl */`
uniform float uWet;
uniform sampler2D tMirror;
uniform sampler2D tMirrorSoft;
uniform vec4 uWetScreen;
uniform vec2 uWetFocal;
uniform float uWetHigh;
uniform vec4 uLampAt[ ${MAX_LAMPS} ];
uniform vec4 uLampGlow[ ${MAX_LAMPS} ];
uniform int uLampCount;
uniform sampler2D tStormNoise;
uniform float uStormTime;
${STORM_LIGHT_GLSL}
${GRAIN_GLSL}

float wetGloss = 0.0;             // 0: thin film over the stones, 1: standing water
vec2 wetTilt = vec2( 0.0 );       // which way the water leans, world x and z
vec3 wetAt = vec3( 0.0 );         // where this is in the world
float wetStill = 0.0;             // 1 where single raindrop rings are drawn, 0 where they are too small
float wetFilm = 1.0;              // how much of the water's mirror the stones leave whole
float wetLane = 0.6;              // how much water stands in this lane: 0 to 1
float wetGrain = 0.0;             // the stone at this pixel: -1 to 1

float wetHash( const in vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}
// Rings from raindrops: one drop per cell, kept inside it so no neighbour has
// to be looked at. Returns the lean of the water.
vec2 wetRings( const in vec2 p, const in float t ) {
	vec2 cell = floor( p );
	float seed = wetHash( cell ), age = fract( t + seed );
	float turn = floor( t + seed );
	vec2 at = vec2( 0.36 ) + 0.28 * vec2( wetHash( cell + turn * 7.1 ), wetHash( cell + turn * 3.7 + 19.0 ) );
	vec2 d = fract( p ) - at;
	float r = length( d ), front = r - age * 0.36;
	float wave = sin( front * 62.0 ) * exp( - front * front * 520.0 );
	return d / max( r, 1e-3 ) * wave * ( 1.0 - age ) * ( 1.0 - age );
}
`;

// Earth and grass soak the water up, with no mirror. What was pale and dry
// darkens a little more than the rest, and wet blades shine under the cloud,
// which takes some of their colour away.
const SOAK = /* glsl */`
if ( uWet > 0.0 ) {
	float grey = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
	diffuseColor.rgb = max( mix( vec3( grey ), diffuseColor.rgb, 0.84 ), 0.0 ) * 1.08 * pow( max( grey, 0.02 ) / 0.11, - 0.06 );
	roughnessFactor = min( roughnessFactor, 0.60 );
}
`;

// What the water does here. Runs once the material has its colour, roughness
// and normal, before any light is added.
const PREPARE = (kind) => /* glsl */`
if ( uWet > 0.0 ) {
	wetAt = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
	vec3 wetN = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
	vec2 lean = wetN.xz / max( wetN.y, 0.25 );
	float film;
	${kind === 'asphalt' ? /* glsl */`
	// Tyres groom the water along the track, everyone on the same line, so what
	// they leave runs on for hundreds of metres: some of it swept thin and
	// rough, some left deeper and smooth, and threads of water in the ruts.
	// Metres across and along.
	vec2 lane = vMapUv * 4.0;
	float broad = texture2D( tStormNoise, vec2( lane.x * 0.110, lane.y * 0.0011 ) ).r;
	float fine = texture2D( tStormNoise, vec2( lane.x * 0.520, lane.y * 0.0021 ) ).g;
	float rut = texture2D( tStormNoise, vec2( lane.x * 0.270 + 0.31, lane.y * 0.0009 ) ).b;
	film = smoothstep( 0.30, 0.72, broad * 0.55 + fine * 0.45 );
	film = max( film, smoothstep( 0.66, 0.86, rut ) );
	// Standing water gathers in broad shallow dips.
	float dip = texture2D( tStormNoise, wetAt.xz * 0.021 ).r + ( broad - 0.5 ) * 0.26 + ( fine - 0.5 ) * 0.20;
	// Seen low enough, stones hide the gaps between them, any wet road is a
	// mirror, and the edge of a pool cannot be made out.
	float graze = ( vec4( normalize( vViewPosition ), 0.0 ) * viewMatrix ).y, low = 1.0 - smoothstep( 0.012, 0.085, graze );
	float pool = smoothstep( 0.61 - 0.05 * low, 0.70 + 0.10 * low, dip ) * ( 1.0 - 0.45 * low );
	wetGloss = max( pool, film * 0.45 );
	wetLane = max( pool, film );
	lean *= mix( 0.42, 0.14, film ) * ( 1.0 - pool );
	// Where the tyres have swept it thin the stones stand clear of the water
	// and scatter what a whole film would mirror.
	wetFilm = mix( mix( mix( 0.42, 1.12, film ), 1.0, pool ), 0.80 + 0.24 * film, 0.78 * low );
	vec2 toward = normalize( cameraPosition.xz - wetAt.xz );
	// Stones about a pixel across at any distance. Seen low they look far wider
	// than they are deep.
	wetGrain = grain( tStormNoise, wetAt.xz, toward, 0.6 / max( graze, 0.004 ), 32.0 ) * ( 1.0 - pool );
	// No road is quite flat: every couple of metres it leans a little more or less.
	lean += toward * ( wetGrain * mix( 0.17, 0.076, film ) * ( 1.0 - 0.6 * low ) + ( texture2D( tStormNoise, wetAt.xz * 0.11 ).g - 0.5 ) * 0.045 );
	` : kind === 'paving' ? /* glsl */`
	// Stone drains into its joints. What stays is a film that its pores break
	// up, no two slabs lying quite level, and a puddle where some have sunk.
	film = 0.5;
	wetGloss = smoothstep( 0.60, 0.70, texture2D( tStormNoise, wetAt.xz * 0.043 ).r * 0.72 + texture2D( tStormNoise, wetAt.zx * 0.17 ).g * 0.28 );
	vec2 toward = normalize( cameraPosition.xz - wetAt.xz );
	float graze = ( vec4( normalize( vViewPosition ), 0.0 ) * viewMatrix ).y;
	wetGrain = grain( tStormNoise, wetAt.xz, toward, 0.6 / max( graze, 0.004 ), 32.0 ) * ( 1.0 - wetGloss );
	wetFilm = mix( 0.58, 1.0, wetGloss );
	lean = lean * 0.4 * ( 1.0 - wetGloss ) + toward * wetGrain * 0.11;
	#ifdef WET_LAWN
		lean += ( townFlag - 0.5 ) * vec2( 0.05, 0.03 ) * ( 1.0 - 0.8 * wetGloss );
	#endif
	` : /* glsl */`
	film = 0.5;
	wetGloss = 0.35;
	wetFilm = 0.62;
	lean *= 0.6;
	`}
	// Rings from the drops, as far off as the picture can still hold them. Past
	// that they only blur what the water mirrors.
	wetStill = 1.0 - smoothstep( 0.018, 0.075, max( length( dFdx( wetAt.xz ) ), length( dFdy( wetAt.xz ) ) ) );
	if ( wetStill > 0.0 ) {
		vec2 rings = wetRings( wetAt.xz * 2.9, uStormTime * 1.7 )
			+ wetRings( wetAt.zx * 4.3 + 5.2, uStormTime * 2.1 + 0.37 );
		lean += rings * wetStill * mix( 0.05, 0.16, wetGloss );
	}
	#ifdef WET_LAWN
		wetGloss *= 1.0 - townLawn;
	#endif
	wetTilt = lean;
	// Water fills the pores and stops light getting back out of them.
	diffuseColor.rgb *= ${kind === 'paint' ? '0.72' : kind === 'asphalt' ? 'mix( 0.27, 0.165, wetGloss )' : 'mix( 0.42, 0.26, wetGloss )'};
	roughnessFactor = mix( 0.42, 0.16, wetGloss );
}
`;

// The film's own reflection, in place of the environment map's.
const REFLECT = /* glsl */`
if ( uWet > 0.0 ) {
	vec3 toEye = ( vec4( normalize( vViewPosition ), 0.0 ) * viewMatrix ).xyz;
	vec2 fwd = normalize( toEye.xz + 1e-5 );
	float along = dot( wetTilt, fwd ), across = dot( wetTilt, vec2( fwd.y, - fwd.x ) );
	float graze = clamp( toEye.y, 0.012, 1.0 );
	float facing = clamp( ( graze + along * sqrt( 1.0 - graze * graze ) ) / sqrt( 1.0 + dot( wetTilt, wetTilt ) ), 0.0, 1.0 );
	float fresnel = 0.025 + 0.975 * pow( 1.0 - facing, 5.0 );
	#ifdef WET_LAWN
		fresnel *= 1.0 - 0.94 * townLawn;    // turf in the same mesh soaks it up (city/ground.js)
	#endif
	vec3 seen;
	if ( uWetScreen.z > 0.5 ) {
		// A lean of the surface swings the reflected ray by twice as much, and
		// the image by that times how far off the thing reflected is.
		vec2 uv = gl_FragCoord.xy * uWetScreen.xy;
		float reach = texture2D( tMirrorSoft, uv ).a;
		vec2 shift = 2.0 * reach * uWetFocal * vec2( across * graze, - along );
		vec4 rough = texture2D( tMirrorSoft, uv + shift );
		// What was found there may stand much nearer its own place on the road
		// than what is mirrored here (turf, say). Then it swings by less.
		if ( rough.a < 0.8 * reach ) { shift *= rough.a / reach; rough = texture2D( tMirrorSoft, uv + shift ); }
		vec4 still = textureLod( tMirror, uv + shift, 1.0 );
		// Past the edge of the ground there is nothing to read.
		if ( min( rough.a, still.a ) < 0.002 ) { rough = texture2D( tMirrorSoft, uv ); still = rough; }
		seen = mix( rough.rgb, still.rgb, wetGloss * wetGloss * mix( 0.62, 1.0, wetStill ) );
	} else {
		// No mirror: the sky, over a dark band where trees and stands would be.
		vec3 up = reflect( - toEye, normalize( vec3( wetTilt.x, 1.0, wetTilt.y ) ) );
		seen = stormLight( up ) * mix( 0.38, 1.0, smoothstep( 0.19 * uWetHigh, uWetHigh, up.y ) );
	}
	// Lamps: the highlight of a small light on rippled water. The ripples lean
	// every way alike, but at a low angle a small lean toward or away from the
	// eye reaches a long way along the road and one to the side hardly moves at
	// all, which is what draws a lamp out into a tall streak. The stones that
	// stick out of the film break it into glints, and where a lane has been
	// swept nearly dry there is little left to carry it.
	float carry = mix( 0.22, 1.25, smoothstep( 0.05, 0.75, wetLane ) );
	for ( int i = 0; i < ${MAX_LAMPS}; i ++ ) {
		if ( i >= uLampCount ) break;
		vec3 lamp = uLampAt[ i ].xyz - wetAt;
		float aside = abs( dot( lamp.xz, vec2( fwd.y, - fwd.x ) ) );
		if ( aside > 2.5 ) continue;
		float d = length( lamp );
		vec3 halfway = lamp / d + toEye;
		vec2 need = halfway.xz / max( halfway.y, 1e-4 );
		float wide = uLampAt[ i ].w / ( d * max( halfway.y, 1e-4 ) );
		float off = dot( need, vec2( fwd.y, - fwd.x ) ) - across;
		float lean = dot( need, fwd ) - along;
		// As large as the lamp itself, bright in the middle, and drawn out by the ripples.
		float spread = mix( 0.0026, 0.0004, wetGloss );
		seen += uLampGlow[ i ].rgb * carry * exp( - 0.5 * ( lean * lean / ( spread + 0.16 * wide * wide ) + off * off / ( spread + 0.30 * wide * wide ) ) + 1.1 * wetGrain ) / ( 1.0 + 0.045 * d * d );
	}
	reflectedLight.indirectSpecular = seen * fresnel * wetFilm;
	reflectedLight.directSpecular *= 0.25;
	reflectedLight.directDiffuse *= 1.0 - fresnel;
	reflectedLight.indirectDiffuse *= 1.0 - fresnel;
}
`;

function patch(source, from, to) {
  if (!source.includes(from)) throw new Error(`wet surface: shader text not found: ${from}`);
  return source.replace(from, to);
}

/**
 * Let a standard material get wet. `kind` is 'asphalt' for the road (its uvs
 * have to run across and along the track in 4 m units), 'paint' for the lines,
 * kerbs and coated run-off laid on it, 'paving' for footpaths and 'soil' for
 * grass and earth.
 */
export function wetSurface(material, kind = 'asphalt') {
  // The key first: a material with no hook of its own answers with the hook's
  // source text, which is about to become this one's.
  const base = material.customProgramCacheKey(), compile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    Object.assign(shader.uniforms, wet, storm, lampUniforms, { uPixel: thin.uPixel });
    let f = shader.fragmentShader;
    if (kind === 'soil') {
      f = patch(f, '#include <common>', '#include <common>\nuniform float uWet;');
      f = patch(f, '#include <lights_physical_fragment>', `${SOAK}\n#include <lights_physical_fragment>`);
    } else {
      f = patch(f, '#include <common>', `#include <common>\n${PARS}`);
      f = patch(f, '#include <lights_physical_fragment>', `${PREPARE(kind)}\n#include <lights_physical_fragment>`);
      f = patch(f, '#include <aomap_fragment>', `#include <aomap_fragment>\n${REFLECT}`);
    }
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `${base}|wet-${kind}`;
  return material;
}
