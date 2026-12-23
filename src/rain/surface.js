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
float wetCrown = 0.0;             // white water thrown up here

float wetHash( const in vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}
// Raindrops landing: one per cell, kept inside it so no neighbour has to be
// looked at. xy is the lean of the water in the ring each leaves, z the white
// crown it throws up as it lands: a centimetre or two tall, so seen low it
// covers more of the road behind it than beside it. Most are hardly there.
vec3 wetDrops( const in vec2 p, const in float t, const in vec2 toEye, const in vec2 size ) {
	vec2 cell = floor( p );
	float seed = wetHash( cell ), age = fract( t + seed );
	float turn = floor( t + seed ), big = wetHash( cell + turn * 2.3 + 41.0 );
	vec2 at = vec2( 0.36 ) + 0.28 * vec2( wetHash( cell + turn * 7.1 ), wetHash( cell + turn * 3.7 + 19.0 ) );
	vec2 d = fract( p ) - at;
	float r = length( d ), front = r - age * 0.36;
	float wave = sin( front * 62.0 ) * exp( - front * front * 520.0 );
	vec2 up = vec2( dot( d, vec2( toEye.y, - toEye.x ) ), dot( d, toEye ) ) / size;
	return vec3( d / max( r, 1e-3 ) * wave * ( 1.0 - age ) * ( 1.0 - age ), exp( - dot( up, up ) ) * max( 1.0 - age * 7.0, 0.0 ) * ( 0.10 + 0.90 * big * big * big * big ) );
}
`;

// Earth and grass soak the water up, with no mirror. What was pale and dry
// darkens a little more than the rest, and wet blades shine under the cloud,
// which takes some of their colour away.
const SOAK = /* glsl */`
if ( uWet > 0.0 ) {
	float grey = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
	diffuseColor.rgb = max( mix( vec3( grey ), diffuseColor.rgb, 0.86 ), 0.0 ) * vec3( 0.80, 0.84, 0.86 ) * pow( max( grey, 0.02 ) / 0.11, - 0.10 );
	roughnessFactor = min( roughnessFactor, 0.60 );
}
`;

// What the water does here. Runs once the material has its colour, roughness
// and normal, before any light is added.
const PREPARE = (kind) => /* glsl */`
if ( uWet > 0.0 ) {
	wetAt = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
	vec3 wetN = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
	vec2 lean = wetN.xz / max( wetN.y, 0.25 ), toward = normalize( cameraPosition.xz - wetAt.xz );
	float film, range = length( vViewPosition ), graze = ( vec4( vViewPosition / range, 0.0 ) * viewMatrix ).y;
	${kind === 'asphalt' ? /* glsl */`
	// How thick the water lies. The lie of the road decides most of it, a few
	// metres at a time. Tyres sweep two tracks through that, every car a little
	// to one side of the last, and drag it out into threads that follow the
	// line the cars take, not the kerbs. Metres across and along.
	float down = vMapUv.y * 4.0, off = vLane + 1.9 * ( texture2D( tStormNoise, vec2( 0.17, down * 0.0031 ) ).r - 0.5 );
	float swell = texture2D( tStormNoise, wetAt.xz * 0.031 ).r, fine = texture2D( tStormNoise, vec2( off * 0.41, down * 0.0090 ) ).g;
	float swept = exp( ( 0.86 - abs( off ) ) * ( abs( off ) - 0.86 ) / 0.34 ) * smoothstep( 0.30, 0.62, texture2D( tStormNoise, vec2( 0.61, down * 0.0043 ) ).g );
	float thread = texture2D( tStormNoise, vec2( off * 0.23 + 0.31, down * 0.0052 ) ).b;
	film = smoothstep( 0.26, 0.72, swell * 0.62 + fine * 0.38 - 0.13 * swept );
	film = max( film, smoothstep( 0.72, 0.92, thread ) );
	// Seen low enough, stones hide the gaps between them, any wet road is a
	// mirror, and the edge of a pool cannot be made out.
	float low = 1.0 - smoothstep( 0.012, 0.085, graze );
	// Stones about a pixel tall at any distance, and wider than that: seen low,
	// their lit tops run together sideways.
	wetGrain = grain( tStormNoise, wetAt.xz, toward, 0.2 / max( graze, 0.004 ), 32.0 );
	// Standing water gathers in broad shallow dips, and thins out at the rim
	// until the stones come through.
	float dip = texture2D( tStormNoise, wetAt.xz * 0.021 + 0.37 ).r + ( swell - 0.5 ) * 0.14 + ( fine - 0.5 ) * 0.12 + wetGrain * 0.035 - 0.05 * swept;
	float pool = smoothstep( 0.60 - 0.05 * low, 0.74 + 0.10 * low, dip ) * ( 1.0 - 0.45 * low );
	wetGrain *= 1.0 - pool;
	wetGloss = max( pool, film * 0.42 );
	wetLane = max( pool, 0.2 + 0.8 * film );
	lean *= mix( 0.36, 0.17, film ) * ( 1.0 - pool );
	// Where the tyres have swept it thin the stones stand clear of the water
	// and scatter what a whole film would mirror.
	wetFilm = mix( mix( mix( 0.72, 1.06, film ), 1.0, pool ), 0.46 + 0.56 * film, 0.8 * low );
	// The more stones share a pixel the less is left of any one of them. Far off
	// they only smear what is mirrored; and as those that lean away from the eye
	// hide behind the rest, they smear it upward, to the sky over the trees.
	float across1 = uPixel * range, told = pow( 1.0 + across1 * across1 / ( max( graze, 0.01 ) * 6e-4 ), - 0.42 );
	// No road is quite flat. It is laid and worn lengthwise, so its hollows are
	// many metres long and less than a lane wide.
	float worn = 0.65 * texture2D( tStormNoise, vec2( off * 0.21 + 0.53, down * 0.0125 ) ).g + 0.35 * texture2D( tStormNoise, wetAt.xz * 0.11 ).g - 0.5;
	lean += toward * ( wetGrain * told * mix( 0.105, 0.055, film ) * ( 1.0 - 0.6 * low ) + ( 1.0 - told ) * 0.030 * ( 1.0 - pool ) + worn * mix( 0.030, 0.050, told ) );
	` : kind === 'paving' ? /* glsl */`
	// Stone drains into its joints. What stays is a film that its pores break
	// up, no two slabs lying quite level, and a puddle where some have sunk.
	film = 0.5;
	wetGloss = smoothstep( 0.60, 0.70, texture2D( tStormNoise, wetAt.xz * 0.043 ).r * 0.72 + texture2D( tStormNoise, wetAt.zx * 0.17 ).g * 0.28 );
	wetGrain = grain( tStormNoise, wetAt.xz, toward, 0.3 / max( graze, 0.004 ), 32.0 ) * ( 1.0 - wetGloss );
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
	// that they only blur what the water mirrors. The crowns stand up from the
	// road, and show from much further away.
	wetStill = 1.0 - smoothstep( 0.014, 0.055, max( length( dFdx( wetAt.xz ) ), length( dFdy( wetAt.xz ) ) ) );
	float across = uPixel * range, showing = 1.0 - smoothstep( 0.011, 0.026, across );
	if ( showing > 0.0 ) {
		float wide = max( 0.0065, 0.75 * across ), tall = min( wide * 1.4 / max( graze, 0.02 ), 0.055 );
		vec3 drops = wetDrops( wetAt.xz * 5.1, uStormTime * 1.7, toward, vec2( wide, tall ) * 5.1 )
			+ wetDrops( wetAt.zx * 7.7 + 5.2, uStormTime * 2.1 + 0.37, toward.yx, vec2( wide, 0.7 * tall ) * 7.7 );
		lean += drops.xy * wetStill * mix( 0.05, 0.16, wetGloss );
		// Through a long lens each would be a white disc, and they are not that white.
		wetCrown = drops.z * showing * 0.0065 / wide * mix( 0.22, 1.0, smoothstep( 0.0003, 0.0009, uPixel ) );
	}
	#ifdef WET_LAWN
		wetGloss *= 1.0 - townLawn;
	#endif
	wetTilt = lean;
	// Water fills the pores and stops light getting back out of them.
	diffuseColor.rgb *= ${kind === 'paint' ? '0.72' : kind === 'asphalt' ? 'mix( 0.50, 0.30, wetGloss )' : 'mix( 0.42, 0.26, wetGloss )'};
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
	// The lower it is seen, the more of what shows are the sides of stones and
	// ripples that lean toward the eye: not even a flooded road is a whole
	// mirror at two degrees.
	float leaning = 0.075 * ( 1.0 - 0.6 * wetGloss ) * exp( - 9.0 * graze );
	float facing = clamp( ( graze + leaning + along * sqrt( 1.0 - graze * graze ) ) / sqrt( 1.0 + dot( wetTilt, wetTilt ) ), 0.0, 1.0 );
	// A little more than clear still water gives back: the film is full of
	// bubbles, oil and small waves that turn it toward the bright horizon.
	float fresnel = 0.034 + 0.966 * pow( 1.0 - facing, 4.2 );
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
		seen = stormLight( up ) * mix( 0.12, 1.0, smoothstep( 0.19 * uWetHigh, uWetHigh, up.y ) );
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
		// A thin spindle, brightest near the lamp, and in it the stones' dark sides
		// show as gaps from side to side.
		float spread = mix( 0.0026, 0.0004, wetGloss );
		seen += uLampGlow[ i ].rgb * carry * exp( - 0.5 * ( lean * lean / ( spread + 0.16 * wide * wide ) + off * off / ( 0.18 * spread + 0.11 * wide * wide ) ) + 2.0 * wetGrain - 0.25 ) / ( 1.0 + 0.045 * d * d );
	}
	reflectedLight.indirectSpecular = seen * fresnel * wetFilm + uStormLow * 0.42 * wetCrown;
	// What stands clear of the film shows as it is, however low it is seen: the
	// beads in white paint, the tops of the stones.
	float under = 1.0 - fresnel * min( wetFilm, 1.0 );
	reflectedLight.directSpecular *= 0.25;
	reflectedLight.directDiffuse *= under;
	reflectedLight.indirectDiffuse *= under;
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
