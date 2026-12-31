/**
 * The ground itself: turf or sand, bare earth where wheels and feet have worn
 * it, gravel traps, all in one material on the terrain mesh. What lies where
 * comes from the circuit map (map.js), with every edge broken up by noise and
 * by the grass itself, so tufts stand out into the gravel and the earth shows
 * at the lip of the tarmac first.
 *
 * Grass stands up, and from a car you look along it: clumps hide the ground
 * behind them and show their dark roots in front. So near the camera the turf
 * is not a picture laid flat. The line of sight is followed down through the
 * height painted with the blades until it meets one, which is what gives the
 * clumps their faces and their gaps.
 *
 * Further off the blades are smaller than a pixel. There it is growth, thicker
 * here and thinner there at every size from a hand to a field, that keeps turf
 * looking like turf up the road.
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';
import { storm, wet } from '../../rain/shared.js';
import { rainNoise, GRAIN_GLSL } from '../../rain/noise.js';
import { thin } from '../thin.js';
import { makeCover, makeDriftTexture, makeGritTexture } from './textures.js';
import { LITTER_GLSL } from '../autumn.js';
import { MAP_GLSL } from './map.js';

// Linear colours. Two tints for the cover, moist and dry, that fields drift
// between; earth where it is worn; stones in the traps.
const KINDS = {
  grass: { moist: [1.2, 1.32, 1.12], dry: [1.86, 1.6, 1.24], earth: [0.25, 0.175, 0.105], stone: [0.62, 0.54, 0.45], wander: 1 },
  alpine: { moist: [1.08, 1.28, 1.14], dry: [1.62, 1.5, 1.24], earth: [0.235, 0.2, 0.155], stone: [0.5, 0.5, 0.48], wander: 0.8 },
  dune: { moist: [1.34, 1.24, 1.16], dry: [2.05, 1.7, 1.36], earth: [0.50, 0.385, 0.245], stone: [0.62, 0.54, 0.45], wander: 1 },
  sand: { moist: [1.0, 0.86, 0.7], dry: [1.16, 1.0, 0.82], earth: [0.40, 0.295, 0.185], stone: [0.6, 0.5, 0.38], wander: 0.7 },
};

// How the turf is looked into: steps on the way down (0 for a flat picture),
// how many metres off that ends, and whether the tips of the blades show. Each
// graphics preset sets its own.
export const turfDepth = { value: new THREE.Vector3(8, 30, 1) };
const TURF_HIGH = 0.05;      // metres from root to tip

/** The colour fields share with the grass that stands on them. */
export const TINT_GLSL = /* glsl */`
uniform sampler2D driftMap;
uniform vec3 uMoist, uDry;
uniform float uWander;
vec3 coverTint( const in vec2 p ) {
	vec4 a = texture2D( driftMap, p / 83.0 ), b = texture2D( driftMap, p.yx / 311.0 + 0.31 );
	float dry = smoothstep( 0.4, 0.86, a.b * 0.5 + b.a * 0.5 ) * uWander;
	return mix( uMoist, uDry, dry ) * ( 0.88 + 0.24 * a.a );
}
// Where it has been left to grow: drifts across the open ground, none on the verge.
float leftLong( const in vec2 p, const in float behind ) {
	return smoothstep( 0.44, 0.7, texture2D( driftMap, p / 43.0 ).b ) * smoothstep( 0.2, 1.4, behind );
}
`;

const vec = (v) => new THREE.Vector3(...v);

/**
 * @param {string} kind  'grass' | 'alpine' | 'sand'
 * @returns {{ material, uniforms, lay(map) }}  `lay` gives it the circuit map,
 *   which can only be drawn once the kerbs and the racing line are known.
 */
export function makeLand(kind, { litter = false, sea = null } = {}) {
  const look = KINDS[kind] ?? KINDS.grass, cover = makeCover(kind), strand = sea === null ? null : makeCover('sand'), grit = makeGritTexture(), drift = makeDriftTexture();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.3,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  // Own properties, so taking the circuit down finds and frees them.
  material.coverMap = cover.texture; material.gritMap = grit; material.driftMap = drift; material.strandMap = strand?.texture ?? null;
  const uniforms = {
    uSunWorld: forest.uSunWorld, uDeep: { value: turfDepth.value.clone() }, uWet: wet.uWet, uStormLow: storm.uStormLow, coverMap: { value: cover.texture }, gritMap: { value: grit }, driftMap: { value: drift }, uMean: { value: vec(cover.mean) },
    tipMap: { value: rainNoise() }, uPixel: thin.uPixel,
    uMoist: { value: vec(look.moist) }, uDry: { value: vec(look.dry) }, uWander: { value: look.wander }, uEarth: { value: vec(look.earth) }, uStone: { value: vec(look.stone) },
    ...(strand ? { strandMap: { value: strand.texture } } : {}),
    tGround: { value: null }, uGround: { value: new THREE.Vector4() },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLand;${strand ? '\nattribute float bare; varying float vBare;' : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLand = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' + (strand ? '\nvBare = bare;' : ''));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
varying vec3 vLand;
uniform sampler2D coverMap, gritMap;
uniform vec3 uMean, uEarth, uStone, uSunWorld;
uniform vec3 uDeep;
${MAP_GLSL}
${TINT_GLSL}
${kind === 'sand' ? 'uniform vec3 uStormLow;' : `uniform sampler2D tipMap;\n${GRAIN_GLSL}`}
${litter ? LITTER_GLSL : ''}
${strand ? 'uniform sampler2D strandMap; varying float vBare;' : ''}
float landGrown = 1.0, landLit = 1.0, sidelong = 0.0, landPool = 0.0;
`)
      .replace('#include <map_fragment>', /* glsl */`{
	vec2 p = vLand.xz;
	vec4 at = groundAt( p );
	// Each layer lies at its own angle, so no two repeats line up.
	vec4 grit = texture2D( gritMap, vec2( p.x * 0.87 + p.y * 0.5, p.y * 0.87 - p.x * 0.5 ) / 2.3 ), drift = texture2D( gritMap, vec2( p.x * 0.95 - p.y * 0.31, p.y * 0.95 + p.x * 0.31 ) / 7.9 );
	${kind === 'sand' ? /* glsl */`
	vec4 tile = texture2D( coverMap, p / ${cover.metres.toFixed(2)} );
	// The wind ripples it where it lies loose: out on the flats and against the
	// barrier. The verge has been graded, driven on and swept.
	float loose = texture2D( driftMap, vec2( p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8 ) / 29.0 ).b * 0.65 + drift.a * 0.35;
	vec3 near = tile.rgb * ( 1.0 + ( tile.a - 0.5 ) * 0.34 * smoothstep( 0.46, 0.66, loose + 0.18 * smoothstep( - 2.2, 0.4, at.a ) - 0.10 ) );
	// Coarse grains, and the small stones the wind leaves behind.
	vec2 bit = vec2( p.x * 0.6 + p.y * 0.8, p.y * 0.6 - p.x * 0.8 ) / 0.86;
	vec4 fleck = texture2D( gritMap, bit );
	float blur = smoothstep( 0.003, 0.014, max( length( dFdx( p ) ), length( dFdy( p ) ) ) );
	near *= 0.86 + 0.28 * fleck.r;
	near = mix( near, uStone * ( 0.42 + 0.5 * fleck.g ), smoothstep( 0.70, 0.80, fleck.g ) * smoothstep( 0.44, 0.70, drift.b * 0.6 + grit.a * 0.4 ) * 0.85 );` : /* glsl */`
	vec2 q = p / ${cover.metres.toFixed(2)}, qx = dFdx( q ), qy = dFdy( q );
	vec3 gaze = vLand - cameraPosition;
	float range = length( gaze ), deep = step( 0.5, uDeep.x ) * ( 1.0 - smoothstep( uDeep.y * 0.5, uDeep.y, range ) ), shade = 1.0;
	if ( deep > 0.0 ) {
		vec2 run = gaze.xz / max( - gaze.y, 0.1 * range ) * ${(TURF_HIGH / cover.metres).toFixed(5)} * deep;
		float lod = max( log2( sqrt( length( qx ) * length( qy ) ) * 1024.0 ) - 0.5, 0.0 ), stride = 1.0 / uDeep.x;
		float level = 1.0, was = 1.0, high = 0.0, before = 0.0;
		for ( int i = 0; i < 10; i ++ ) {
			high = textureLod( coverMap, q + run * ( 1.0 - level ), lod ).a;
			if ( high >= level || level <= 0.0 ) break;
			was = level; before = high; level -= stride;
		}
		float over = max( high - level, 0.0 ), under = max( was - before, 1e-4 );
		level = clamp( mix( level, was, over / ( over + under ) ), 0.0, 1.0 );
		q += run * ( 1.0 - level );
		// Little sky gets in between the clumps, and the side turned to the sun is the bright one.
		vec3 sun = normalize( uSunWorld );
		float toward = textureLod( coverMap, q + sun.xz * ${(0.034 / cover.metres).toFixed(5)}, lod ).a;
		shade = mix( 1.0, mix( 0.70, 1.12, smoothstep( 0.05, 0.85, level ) ), deep );
		landLit = mix( 1.0, clamp( 1.0 + ( level - toward ) * 1.0, 0.55, 1.4 ), deep * length( sun.xz ) );
	}
	vec3 near = textureGrad( coverMap, q, qx, qy ).rgb * shade;
	// What one makes out of a lawn is its tips, each a blade wide and standing up
	// out of the dark between them. Through a long lens one sees them from the
	// side, and the clumps lie so flat behind one another that they hardly tell.
	sidelong = smoothstep( 0.0011, 0.0007, uPixel ) * ( 1.0 - smoothstep( 0.12, 0.4, - gaze.y / range ) );
	float tips = uDeep.z * max( sidelong, 0.62 * ( 1.0 - smoothstep( 0.5, 0.95, - gaze.y / range ) ) );
	if ( tips > 0.0 ) {
		float tip = grain( tipMap, p, normalize( - gaze.xz ), 3.0 * range / max( - gaze.y, 0.004 * range ), 180.0 ) / sqrt( max( uPixel * range / 0.007, 1.0 ) );
		// Here they stand up straight, there wheels and rain have laid them flat.
		tip *= 0.30 + 0.75 * smoothstep( 0.30, 0.72, drift.b * 0.5 + grit.a * 0.5 );
		near = mix( near, uMean * mix( 1.0, 0.92, deep ), 0.42 * sidelong ) * ( 1.0 + tips * tip * ( tip > 0.0 ? vec3( 1.05, 0.94, 0.60 ) : vec3( 0.62, 0.60, 0.56 ) ) );
	}`}
	const vec3 GREY = vec3( 0.3, 0.6, 0.1 );
	float tall = dot( near, GREY ) / dot( uMean, GREY );     // light blades are the top ones
	vec4 field = texture2D( driftMap, vec2( p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8 ) / 29.0 );
	// Tufts, patches and pools of thicker growth, from a hand across to metres.
	// Under a grey sky they shade each other less.
	float growth = 1.0 + ( ( grit.b - 0.5 ) * ${kind === 'sand' ? '0.34' : 'mix( 0.30, 0.10, deep )'} + ( drift.a - 0.5 ) * 0.30 + ( field.b - 0.5 ) * 0.28 ) * mix( 1.0, 0.6, uWet ) * ( 1.0 - 0.35 * sidelong );
	vec3 colour = near * coverTint( p ) * growth;

	${kind === 'sand' ? '' : /* glsl */`
	// Not one green. Coarse grass and clover stand in darker, bluer patches, and
	// where it is thin last year's straw shows between the blades.
	float lush = smoothstep( 0.50, 0.72, drift.b * 0.55 + grit.b * 0.45 ), straw = smoothstep( 0.50, 0.74, drift.a * 0.45 + grit.a * 0.40 + field.a * 0.15 );
	colour *= mix( vec3( 1.0 ), vec3( 0.78, 0.89, 0.98 ), lush ) * mix( vec3( 1.0 ), vec3( 1.26, 1.07, 1.42 ), straw * ( 1.0 - lush ) );
	// Cut in passes along the track. Long grass is darker, for the shade in it.
	colour *= 1.0 + 0.05 * sin( at.r * 3.3 ) * ( 1.0 - smoothstep( -0.8, 0.4, at.a ) );
	float rank = max( leftLong( p, at.a ), unmown( at ) );
	colour *= mix( vec3( 1.0 ), vec3( 0.86, 0.84, 0.8 ) * ( 0.7 + 0.6 * grit.a ), rank );`}

	${strand ? /* glsl */`
	// Sand between the grass: hardly any on the verge, all of it on the beach,
	// and on the dunes wherever the wind has got under the turf.
	float blown = vBare + ( field.b - 0.5 ) * 0.75 + ( drift.b - 0.5 ) * 0.42 + ( grit.a - 0.5 ) * 0.22, open_ = smoothstep( 0.44, 0.60, blown );
	vec4 sand = texture2D( strandMap, p / ${strand.metres.toFixed(2)} );
	vec3 dune = sand.rgb * vec3( 1.24, 1.27, 1.30 ) * ( 0.90 + 0.22 * drift.a ) * ( 1.0 + ( sand.a - 0.5 ) * 0.30 * smoothstep( 0.35, 0.7, field.a ) );
	// The tide has been over the lower part of it, and it is still dark and flat.
	float tide = vLand.y - ( ${(sea ?? 0).toFixed(2)} ) + ( drift.a - 0.5 ) * 0.35 + ( field.b - 0.5 ) * 0.5, damp = 1.0 - smoothstep( 0.35, 0.85, tide );
	dune *= mix( vec3( 1.0 ), vec3( 0.50, 0.49, 0.50 ), max( damp, uWet ) );
	// Out on the dunes it is moss and dry grass, not lawn.
	colour *= mix( vec3( 1.0 ), vec3( 1.32, 1.10, 1.32 ) * ( 0.86 + 0.3 * grit.a ), smoothstep( 0.2, 4.0, at.a ) );
	colour = mix( colour, dune, open_ );` : ''}
	float ragged = ( drift.b - 0.5 ) * 0.8 + ( grit.a - 0.5 ) * 0.5;
	// Here grass grows up to the tarmac and over its lip, there wheels have kept half a metre bare.
	float kept = smoothstep( 0.38, 0.66, field.a * 0.55 + drift.a * 0.45 ), lip = 1.0 - smoothstep( 0.02, 0.34, at.r - mix( - 0.12, 0.42, kept ) - ragged * 0.7 );
	float worn = smoothstep( 0.42, 0.72, at.b + ragged * 0.6 );
	float earth = clamp( max( lip, worn ) - smoothstep( 0.9, 1.7, tall ) * 0.75, 0.0, 1.0 );
	${kind === 'sand' ? /* glsl */`
	// The sand gives way to the hard pan under it a grain at a time.
	earth = clamp( ( earth * 1.3 - 0.15 - mix( fleck.r, 0.5, blur ) ) / mix( 0.3, 1.0, blur ) + 0.5, 0.0, 1.0 ) * 0.8;
	vec3 soil = uEarth * ( 0.5 + 0.62 * fleck.r ) * ( 0.8 + 0.4 * drift.a );
	soil = mix( soil, uStone * ( 0.36 + 0.6 * fleck.g ), smoothstep( 0.52, 0.66, fleck.g ) * 0.8 );
	// Wet sand is half as bright as dry, and darkest where the water lies longest.
	float low = field.b * 0.6 + drift.a * 0.4;
	colour *= mix( vec3( 1.0 ), mix( vec3( 0.50, 0.49, 0.50 ), vec3( 0.33, 0.33, 0.35 ), smoothstep( 0.3, 0.7, low ) ), uWet );
	soil *= mix( 1.0, 0.45, uWet );
	// It runs together in the hollows, faster than sand can drink it.
	landPool = uWet * smoothstep( 0.59, 0.68, low + ( grit.b - 0.5 ) * 0.10 + 0.05 * worn ) * smoothstep( 0.1, 0.8, at.r );` : /* glsl */`
	vec3 soil = uEarth * ( 0.55 + 0.75 * grit.r ) * ( 0.8 + 0.4 * drift.a );`}
	colour = mix( colour, soil, earth );

	${strand ? 'earth = max( earth * ( 1.0 - open_ ), open_ );' : ''}
	float bed = at.g + ragged * 1.1, stones = smoothstep( -0.05, 0.12, bed - smoothstep( 1.0, 2.0, tall ) * 0.25 );
	stones = max( stones, smoothstep( -1.1, 0.0, bed ) * step( 0.74, grit.g ) );
	vec2 far = p / 0.62, fx = dFdx( far ), fy = dFdy( far );
	if ( stones > 0.0 ) {
		vec3 gravel = uStone * ( 0.5 + 0.72 * textureGrad( gritMap, far, fx, fy ).g ) * ( 0.86 + 0.28 * drift.b ) * ( 1.0 + 0.06 * sin( at.g * 11.0 + drift.a * 5.0 ) ) * mix( 1.0, 0.50, uWet );
		colour = mix( colour, gravel, stones );
	}

	${litter ? /* glsl */`
	// Under the trees they lie deep, on the grass here and there, and the wind sweeps them up against the barrier.
	float lie = clamp( 0.10 + 0.55 * smoothstep( 0.36, 0.66, field.b * 0.6 + drift.b * 0.4 ) + 1.1 * smoothstep( 0.25, 0.85, at.b ) * step( 1.0, at.r ) + 0.95 * exp( - abs( at.a + 0.25 ) * 1.1 ) * ( 0.4 + field.a ) + 0.30 * smoothstep( 0.0, 5.0, at.a ), 0.0, 0.94 ) * ( 1.0 - stones * 0.75 );
	vec4 leaves = fallen( p, lie, sqrt( length( dFdx( p ) ) * length( dFdy( p ) ) ) );
	colour = mix( colour, leaves.rgb, leaves.a ); earth = max( earth, leaves.a * 0.8 );` : ''}
	// Close in under the barrier it is dark, and nothing keeps it clear.
	diffuseColor.rgb *= colour * ( 1.0 - 0.42 * exp( - abs( at.a + 0.06 ) * 7.0 ) );
	landGrown = ( 1.0 - earth ) * ( 1.0 - stones );
}`)
      // Standing blades catch a low sun that flat ground hardly feels. With it
      // behind them the light comes through them, green, and little of it off
      // them: a lawn has no sheen of its own at any distance.
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
	${kind === 'sand' ? /* glsl */`if ( uWet > 0.0 ) {
		// The sky in the film over wet sand, and whole in the pools. Seen low they
		// show what stands behind them instead: the barrier, brush, rock.
		vec3 gaze = cameraPosition - vLand; float graze = max( gaze.y / length( gaze ), 0.0 ), back = 0.03 + 0.97 * pow( 1.0 - graze, 5.0 );
		vec3 seen = uStormLow * mix( vec3( 0.24, 0.22, 0.20 ), vec3( 0.80 ), smoothstep( 0.05, 0.30, graze ) );
		reflectedLight.indirectDiffuse *= 1.0 - back * landPool;
		reflectedLight.indirectSpecular = seen * back * mix( 0.10, 0.85, landPool );
	}` : /* glsl */`{
		vec2 look = normalize( vLand.xz - cameraPosition.xz ), sun = normalize( uSunWorld.xz );
		float into = dot( look, sun );
		reflectedLight.directDiffuse *= mix( vec3( 1.0 ), ( vec3( 1.28, 1.26, 1.1 ) + max( into, 0.0 ) * max( into, 0.0 ) * vec3( 0.52, 0.56, 0.04 ) ) * landLit, landGrown );
		reflectedLight.directSpecular *= mix( 1.0, 0.30, landGrown );
	}`}`);
  };
  material.customProgramCacheKey = () => `land:${kind}:${litter}:${sea}`;
  return {
    material, uniforms, mean: cover.mean,
    lay(map) { material.groundMap = map.texture; uniforms.tGround.value = map.texture; uniforms.uGround.value.copy(map.uniforms.uGround.value); },
  };
}
