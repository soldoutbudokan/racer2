import * as THREE from 'three';
import { CLEAR_SKY_GLSL, skyLook } from '../sky.js';
import { skyline, STEEPEST } from '../skyline.js';
import { storm, STORM_SKY_GLSL, wet } from '../rain/shared.js';
import { thin } from '../scenery/thin.js';
import { SHEET_GLSL } from './livery.js';
import { SWEPT_GLSL, WET_SKIN_GLSL, WIPER_VERTEX, wiperUniforms } from './wetSkin.js';

/**
 * What a car is seen by: paint, glass, bolt-on parts.
 *
 * Paint looks like paint because of what it mirrors: clouds on the roof, a dark
 * line of trees along the shoulder, and below it the road, black where the car
 * itself shades it. So the clear coat and the glass do not read the blurred
 * environment map. They look the reflected ray up in the sky the game paints,
 * in the skyline round this point of the lap (skyline.js), and on the road.
 */

/** The light on what a car mirrors. Set by the weather (rain/index.js), shared by every car. */
export const around = {
  uRoadSun: { value: new THREE.Color() },     // what road in the sun sends back
  uRoadSky: { value: new THREE.Color() },     // and road in the shade
  uStandLight: { value: new THREE.Vector2() },    // light on what stands by the track: from the sun, from the sky
};
const LIGHT = {
  dry: { sun: [0.150, 0.138, 0.120], sky: [0.042, 0.047, 0.054], stand: [1.5, 0.34] },
  rain: { sun: [0, 0, 0], sky: [0.085, 0.092, 0.097], stand: [0, 0.42] },
};
export function lightCars(kind) {
  const { sun, sky, stand } = LIGHT[kind] ?? LIGHT.dry;
  around.uRoadSun.value.fromArray(sun); around.uRoadSky.value.fromArray(sky); around.uStandLight.value.fromArray(stand);
  headlampMaterial().emissiveIntensity = kind === 'rain' ? 7 : 2.4;
}

const PARS = /* glsl */`
uniform sampler2D tSkyline;
uniform vec3 uRoadSun, uRoadSky;
uniform vec2 uStandLight;           // from the sun, from the sky
uniform vec2 uFoot;                 // half the width and length of the car
uniform float uStorm, uPlace, uWet;
varying vec3 vCarAt, vCarN;         // in the car's own frame, wheel centres at y 0
varying vec3 vAhead;                // the car's nose, in the world
${STORM_SKY_GLSL}
${CLEAR_SKY_GLSL}

float footprint( const in vec2 p ) { vec2 d = abs( p ) - uFoot; return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ); }

// The world along a reflected ray, seen from this spot on the car. Where the
// body turns quickly one pixel takes in a wide sweep of it, blurred together,
// and lacquer is never quite flat.
vec3 carSees( const in vec3 dir ) {
	float wide = clamp( max( length( dFdx( dir ) ), length( dFdy( dir ) ) ), 0.009, 0.5 );
	vec3 seen = uStorm > 0.5 ? stormSky( dir, 1.0, wide ) : clearSky( dir, wide );
	float reach = max( length( dir.xz ), 1e-3 ), climb = dir.y / reach, soft = 0.5 * wide * ( 1.0 + climb * climb );
	vec4 stands = textureLod( tSkyline, vec2( atan( dir.z, dir.x ) * 0.15915494, uPlace ), skyBlur( tSkyline, wide ) );
	float top = stands.a * ${STEEPEST.toFixed(1)}, facing = 0.5 - 0.5 * dot( dir.xz, uSunDir.xz ) / reach / max( length( uSunDir.xz ), 1e-3 );
	vec3 stand = stands.rgb * stands.rgb * ( uStandLight.y + uStandLight.x * facing * facing );
	seen = mix( stand, seen, smoothstep( top - 0.05 - soft, top + 0.035 + soft, climb ) );
	soft = 0.5 * wide;
	if ( dir.y < 0.01 + soft ) {
		vec2 ahead = normalize( vAhead.xz ), side = vec2( ahead.y, - ahead.x );
		vec2 run = vec2( dot( dir.xz, side ), dot( dir.xz, ahead ) ), sun = vec2( dot( uSunDir.xz, side ), dot( uSunDir.xz, ahead ) ) / max( uSunDir.y, 0.1 );
		vec2 hit = vCarAt.xz + run * ( vCarAt.y + 0.36 ) / max( - dir.y, 0.012 );
		float under = footprint( hit );
		float lit = smoothstep( 0.0, 0.22, min( under, min( footprint( hit + sun * 0.45 ), footprint( hit + sun * 0.95 ) ) ) );
		vec3 road = uRoadSky * mix( 0.12, 1.0, smoothstep( - 0.05, 0.9, under ) ) + uRoadSun * lit;
		seen = mix( seen, road, smoothstep( 0.01 + soft, - 0.02 - soft, dir.y ) );
	}
	return seen;
}
// How much sky a spot low on the car can see.
float carOpen( const in vec3 n ) { return mix( 0.30, 1.0, smoothstep( - 0.85, 0.45, n.y + clamp( vCarAt.y, - 0.4, 0.4 ) * 0.9 ) ); }
${WET_SKIN_GLSL}
// A tilt of the skin, from the car's frame to the camera's.
vec3 tilted( const in vec3 t ) { vec3 ahead = normalize( vAhead ); return ( viewMatrix * vec4( normalize( vec3( ahead.z, 0.0, - ahead.x ) ) * t.x + vec3( 0.0, t.y, 0.0 ) + ahead * t.z, 0.0 ) ).xyz; }
`;
const VERTEX = (s, pars = '', body = '') => s.replace('#include <common>', `#include <common>\nvarying vec3 vCarAt, vCarN, vAhead;${pars}`)
  .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCarN = normal; vAhead = modelMatrix[ 2 ].xyz;${body}\nvCarAt = transformed;`);
const shares = (place) => ({ ...skyLook, ...storm, ...around, ...place, tSkyline: skyline, uWet: wet.uWet, uPixel: thin.uPixel });

/** What the materials of one car share: where it is on the lap (-1: in a studio) and its size. */
export const carPlace = (width = 1, length = 2.3) => ({ uPlace: { value: -1 }, uFoot: { value: new THREE.Vector2(width, length) } });

/**
 * Clear-coated paint under a livery sheet. Near-black on the sheet is bare
 * plastic or vinyl, with little shine. `flake` is how much metal is in it.
 */
export function paintMaterial(map, place, flake = 0) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.46, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.55, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shares(place), { uFlake: { value: flake } });
    shader.vertexShader = VERTEX(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}\nuniform float uFlake;`)
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${SHEET_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */`
	vec4 ink = vMapUv.x < 0.0 ? carSheet( normalize( vCarN ), vCarAt ) : texture2D( map, vMapUv );
	diffuseColor *= ink;
	// Seen from inside, a panel is bare and dark. Along an outline the skin just
	// past it lies as near as the skin before it and shows in places: that is
	// painted like the rest, or a row of dark dots would follow the outline.
	bool within = ! gl_FrontFacing && dot( normalize( vNormal ), normalize( vViewPosition ) ) < - 0.25;
	if ( within ) diffuseColor.rgb = vec3( 0.006 );
	float gloss = smoothstep( 0.010, 0.030, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( 0.62, mix( roughnessFactor, 0.34, uFlake ), gloss );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = 0.6 * uFlake * gloss;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', 'within ? - 1.0 : 1.0'))
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
	vec3 nWorld = inverseTransformDirection( normal, viewMatrix );
	if ( uFlake > 0.0 ) {
		// Flakes two millimetres across, each lying its own way: they glint close
		// to, and from farther off are only a sheen.
		vec3 spot = vCarAt * 520.0; float near = 1.0 - smoothstep( 0.4, 1.4, length( fwidth( spot ) ) );
		if ( near > 0.0 ) { vec3 q = fract( floor( spot ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yxz + 33.33 ); normal = normalize( normal + ( fract( ( q.xxy + q.yxx ) * q.zyx ) - 0.5 ) * 0.34 * uFlake * near * gloss ); }
	}`)
      .replace('#include <clearcoat_normal_fragment_maps>', /* glsl */`#include <clearcoat_normal_fragment_maps>
	vec4 rained = vec4( 0.0 );
	if ( uWet > 0.0 && ! within ) { rained = rainedOn( normalize( vCarN ), 1.0, length( vViewPosition ) );
		// A bead is a lens: the side toward you gathers the light, the far side has none.
		vec3 lean = tilted( rained.xyz ); clearcoatNormal = normalize( clearcoatNormal + lean * 0.30 ); diffuseColor.rgb *= 1.0 + 0.42 * dot( lean, normalize( vViewPosition ) ); }`)
      .replace('#include <opaque_fragment>', /* glsl */`
	if ( uWet > 0.0 ) {
		float edge = 1.0 - saturate( dot( nonPerturbedNormal, normalize( vViewPosition ) ) );
		outgoingLight += mix( uStormHigh, uStormLow, 0.7 ) * rained.w * ( 0.07 + 0.16 * edge * edge * edge );
	}
	#include <opaque_fragment>`)
      .replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
	material.clearcoat *= within ? 0.0 : mix( 0.16, 1.0, gloss );
	if ( uWet > 0.0 && ! within ) material.clearcoat = max( material.clearcoat, 0.6 );
	// Colour under a clear coat has hardly any shine of its own: a second, wide
	// highlight there turns bonnets white against the sun. Flakes have some.
	float below = mix( 0.35, mix( 0.16, 0.60, uFlake ), gloss );
	material.specularColor *= below; material.specularF90 *= below;`)
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(
        'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',
        /* glsl */`clearcoatRadiance += uPlace < 0.0 ? getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness )
			: carSees( inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ) );`))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat open = carOpen( nWorld );\nreflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directSpecular *= 1.0 - 0.8 * uWet;');
  };
  m.customProgramCacheKey = () => 'car-paint';
  return m;
}

/** Windows and lamp covers: dark or clear, mirroring the world by Fresnel's law. The wipers are drawn with them. */
export function glassMaterial(place, wiper = null) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x04060a, roughness: 0.08, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, envMapIntensity: 0.5 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shares(place), wiperUniforms(wiper));
    shader.vertexShader = VERTEX(shader.vertexShader, `\nattribute float tint; varying float vTint;${WIPER_VERTEX.pars}`, ` vTint = tint; ${WIPER_VERTEX.position}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${WIPER_VERTEX.normal}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${SWEPT_GLSL}\nvarying float vTint, vThin;`)
      .replace('#include <opaque_fragment>', /* glsl */`
		if ( vTint > 2.5 ) {
			outgoingLight = vec3( 0.010 ) + reflectedLight.directSpecular * 0.2; diffuseColor.a = vThin;
		} else {
			vec4 rained = vec4( 0.0 ); float hides = vTint;
			vec3 faced = geometryNormal;
			if ( uWet > 0.0 ) { rained = rainedOn( normalize( vCarN ), leftWet(), length( vViewPosition ) ); faced = normalize( faced + tilted( rained.xyz ) * 0.7 ); }
			vec3 dir = inverseTransformDirection( reflect( - geometryViewDir, faced ), viewMatrix );
			float facing = saturate( dot( faced, geometryViewDir ) ), share = 0.075 + 0.925 * pow( 1.0 - facing, 5.0 );
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 seen = uPlace < 0.0 ? textureCubeUV( envMap, dir, 0.05 ).rgb * envMapIntensity : carSees( dir );
			#else
				vec3 seen = carSees( dir );
			#endif
			vec3 pale = vec3( 0.0 );
			if ( uWet > 0.0 ) {
				// Both faces of the glass and the water on it send light back.
				share = 0.12 + 0.88 * pow( 1.0 - facing, 3.6 ); hides = mix( hides, 0.9, 0.5 * saturate( rained.w ) );
				pale = mix( uStormHigh, uStormLow, 0.75 ) * rained.w * 0.14;
			}
			diffuseColor.a = 1.0 - ( 1.0 - hides ) * ( 1.0 - share );
			outgoingLight = ( seen * share + pale + reflectedLight.directSpecular + diffuse * hides * 0.2 ) / diffuseColor.a;
		}
		#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'car-glass';
  return m;
}

/** Every bolt-on part of every car: colour, roughness and metalness come with the corners. */
let kit;
export function kitMaterial() {
  if (kit) return kit;
  kit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 0.30 });
  kit.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = wet.uWet; shader.uniforms.uPixel = thin.uPixel;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surface; varying vec3 vSurface; uniform float uPixel;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	vSurface = vec3( surface.x, mod( surface.y, 2.0 ), position.y );
	if ( surface.y >= 2.0 ) {       // a bar so many millimetres thick (fine() in kit.js)
		float share = smoothstep( 0.3, 1.3, floor( surface.y * 0.5 ) * 0.001 / ( uPixel * length( ( modelViewMatrix * vec4( position, 1.0 ) ).xyz ) ) );
		vColor = mix( vec3( 0.006 ), vColor, share ); vSurface.xy = mix( vec2( 1.0, 0.0 ), vSurface.xy, share );
	}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurface; uniform float uWet;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x * ( 1.0 - 0.45 * uWet );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
	// Low down there is mostly car and road to see, but a floor or a splitter
	// looks up past the body at the sky.
	float open = mix( 0.25, 1.0, smoothstep( - 0.42, 0.30, vSurface.z ) );
	open = mix( open, 1.15, smoothstep( 0.2, 0.9, inverseTransformDirection( normal, viewMatrix ).y ) * smoothstep( - 0.19, - 0.26, vSurface.z ) );
	reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directSpecular *= 1.0 - 0.8 * uWet;`);
  };
  kit.customProgramCacheKey = () => 'car-kit';
  return kit;
}

let white;
/** Headlamp bulbs, brighter in the rain. */
export function headlampMaterial() {
  return white ??= new THREE.MeshStandardMaterial({ color: 0xeeeae0, emissive: 0xfff4e2, emissiveIntensity: 2.4, roughness: 0.3 });
}
/** Tail lamps: one per car, driven by its brakes. */
export const taillampMaterial = () => new THREE.MeshStandardMaterial({ color: 0x4a0608, emissive: 0xff1a14, emissiveIntensity: 0.6, roughness: 0.3, transparent: true, opacity: 0.9 });
lightCars('dry');
