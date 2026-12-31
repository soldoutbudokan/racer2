import * as THREE from 'three';
import { CLEAR_SKY_GLSL, skyLook } from '../sky.js';
import { skyline, STEEPEST } from '../skyline.js';
import { storm, STORM_SKY_GLSL, wet } from '../rain/shared.js';
import { forest } from '../scenery/forest/crownLight.js';
import { SWELL_GLSL, thin } from '../scenery/thin.js';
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
varying float vShade;               // how much of the sky it can see, from the body's own shape (tools/cars/bake.py)
${STORM_SKY_GLSL}
${CLEAR_SKY_GLSL}

float footprint( const in vec2 p ) { vec2 d = abs( p ) - uFoot; return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ); }

// The world along a reflected ray, seen from this spot on the car. Where the
// body turns quickly one pixel takes in a wide sweep of it, blurred together,
// and lacquer is never quite flat.
// least is how far it blurs even where flat.
vec3 carSees( const in vec3 dir, const in float least ) {
	float wide = clamp( max( length( dFdx( dir ) ), length( dFdy( dir ) ) ), least, 0.5 );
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
// How much light from around reaches a spot on the car.
float carOpen() { return smoothstep( 0.0, 0.82, vShade ) * 0.96 + 0.04; }
${WET_SKIN_GLSL}
// A tilt of the skin, from the car's frame to the camera's.
vec3 tilted( const in vec3 t ) { vec3 ahead = normalize( vAhead ); return ( viewMatrix * vec4( normalize( vec3( ahead.z, 0.0, - ahead.x ) ) * t.x + vec3( 0.0, t.y, 0.0 ) + ahead * t.z, 0.0 ) ).xyz; }
`;
const VERTEX = (s, pars = '', body = '') => s.replace('#include <common>', `#include <common>\nattribute float shade; varying float vShade; varying vec3 vCarAt, vCarN, vAhead;${pars}`)
  .replace('#include <begin_vertex>', `#include <begin_vertex>\nvShade = shade; vCarN = normal; vAhead = modelMatrix[ 2 ].xyz;${body}\nvCarAt = transformed;`);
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
    shader.vertexShader = VERTEX(shader.vertexShader, `\nuniform float uPixel;${SWELL_GLSL}`, ' transformed = swollen( transformed );');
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
		vec3 lean = tilted( rained.xyz ); clearcoatNormal = normalize( clearcoatNormal + lean * 0.42 ); diffuseColor.rgb *= 1.0 + 0.45 * dot( lean, normalize( vViewPosition ) ); }`)
      .replace('#include <opaque_fragment>', /* glsl */`
	if ( uWet > 0.0 ) {
		float edge = 1.0 - saturate( dot( nonPerturbedNormal, normalize( vViewPosition ) ) );
		outgoingLight += mix( uStormHigh, uStormLow, 0.7 ) * rained.w * ( 0.05 + 0.13 * edge * edge * edge );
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
			: carSees( inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ), 0.009 ) * smoothstep( 0.0, 0.42, vShade );`))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat open = carOpen();\nreflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directSpecular *= 1.0 - 0.8 * uWet;');
  };
  m.customProgramCacheKey = () => 'car-paint';
  return m;
}

/** Windows and lamp covers: dark or clear, mirroring the world by Fresnel's law. The wipers are drawn with them. */
export function glassMaterial(place, wiper = null) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x04060a, roughness: 0.035, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, envMapIntensity: 0.5 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shares(place), wiperUniforms(wiper));
    shader.vertexShader = VERTEX(shader.vertexShader, `\nattribute float tint; varying float vTint;${WIPER_VERTEX.pars}`, ` vTint = tint; ${WIPER_VERTEX.position}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${WIPER_VERTEX.normal}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${SWEPT_GLSL}\nvarying float vTint, vThin;`)
      .replace('#include <opaque_fragment>', /* glsl */`
		if ( vTint > 2.5 ) {
			outgoingLight = vec3( 0.010 ) + reflectedLight.directSpecular * 0.2; diffuseColor.a = vThin;
		} else {
			vec4 rained = vec4( 0.0 );
			// Through the car, the far windows are dim: little of the day gets past two panes and the cage.
			float hides = gl_FrontFacing || vTint < 0.2 ? vTint : 0.84;
			vec3 faced = geometryNormal;
			if ( uWet > 0.0 ) { rained = rainedOn( normalize( vCarN ), leftWet(), length( vViewPosition ) ); faced = normalize( faced + tilted( rained.xyz ) * 0.7 ); }
			vec3 dir = inverseTransformDirection( reflect( - geometryViewDir, faced ), viewMatrix );
			float facing = saturate( dot( faced, geometryViewDir ) ), share = 0.075 + 0.925 * pow( 1.0 - facing, 5.0 );
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 seen = uPlace < 0.0 ? textureCubeUV( envMap, dir, 0.05 ).rgb * envMapIntensity : carSees( dir, 0.09 );
			#else
				vec3 seen = carSees( dir, 0.09 );
			#endif
			// The sun in a window is a spark a finger wide, not the lamp-sized glare
			// that a highlight worked out for rougher stuff makes of it.
			float off = sqrt( max( 0.0, 2.0 - 2.0 * dot( dir, normalize( uSunDir ) ) ) ), blur = 0.7 * length( fwidth( dir ) );
			vec3 glare = min( reflectedLight.directSpecular, vec3( 9.0 ) ) * ( smoothstep( 0.016 + blur, 0.006, off ) * 0.016 / ( 0.016 + blur ) ) + min( reflectedLight.directSpecular, vec3( 1.0 ) ) * 0.10;
			vec3 pale = vec3( 0.0 );
			if ( uWet > 0.0 ) {
				// Both faces of the glass and the water on it send light back.
				share = 0.12 + 0.88 * pow( 1.0 - facing, 3.6 ); hides = mix( hides, 0.9, 0.5 * saturate( rained.w ) );
				pale = mix( uStormHigh, uStormLow, 0.75 ) * rained.w * 0.14;
			}
			diffuseColor.a = 1.0 - ( 1.0 - hides ) * ( 1.0 - share );
			outgoingLight = ( seen * share + pale + glare + diffuse * hides * 0.2 ) / diffuseColor.a;
		}
		#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'car-glass';
  return m;
}

/**
 * The bolt-on parts of a car: colour, roughness and metalness come with the
 * corners. `block` is the bodywork as a box, [half its width, its rear, its
 * front, its top], or null: the shadow map is too coarse to keep the sun off
 * what sits a hand's breadth behind a bumper or under the floor.
 */
export function kitMaterial(block = null) {
  const uBlock = { value: new THREE.Vector4(...(block ?? [0, 0, 0, -1])) };
  const kit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 0.42 });
  kit.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uWet: wet.uWet, uPixel: thin.uPixel, uSunWorld: forest.uSunWorld, uBlock });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 surface; attribute float shade; varying float vShade; varying vec3 vSurface, vMesh, vCarAt, vSunAt; uniform float uPixel; uniform vec3 uSunWorld;${SWELL_GLSL}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	transformed = swollen( transformed );
	vShade = shade; vSurface = vec3( surface.x, surface.y < 0.0 ? 0.6 : mod( surface.y, 2.0 ), position.y );
	// A punched sheet (mesh() in kit.js): where on it, and how far apart its holes are.
	vCarAt = position; vSunAt = uSunWorld * mat3( modelMatrix );
	vec3 across = abs( normal ); vMesh = vec3( across.z > 0.6 ? position.xy : across.y > 0.6 ? position.xz : position.zy, max( 0.0, - surface.y * 0.001 ) );
	if ( surface.y >= 2.0 ) {       // a bar so many millimetres thick (fine() in kit.js)
		float share = smoothstep( 0.3, 1.3, floor( surface.y * 0.5 ) * 0.001 / ( uPixel * length( ( modelViewMatrix * vec4( position, 1.0 ) ).xyz ) ) );
		vColor = mix( vec3( 0.006 ), vColor, share ); vSurface.xy = mix( vec2( 1.0, 0.0 ), vSurface.xy, share );
	}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade; varying vec3 vSurface, vMesh, vCarAt, vSunAt; uniform float uWet; uniform vec4 uBlock;')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
	float web = 1.0;
	if ( vMesh.z > 0.0 ) {
		// Six-sided holes. Where they are finer than a pixel, what is left of the sheet on average.
		vec2 q = vMesh.xy / vMesh.z; const vec2 s = vec2( 1.0, 1.7320508 );
		float px = max( length( dFdx( q ) ), length( dFdy( q ) ) );
		vec4 c = floor( vec4( q, q - vec2( 0.5, 0.8660254 ) ) / s.xyxy ) + 0.5, h = vec4( q - c.xy * s, q - ( c.zw + 0.5 ) * s );
		vec2 a = abs( dot( h.xy, h.xy ) < dot( h.zw, h.zw ) ? h.xy : h.zw );
		float rim = 0.5 - max( dot( a, vec2( 0.5, 0.8660254 ) ), a.x );
		web = mix( clamp( 0.5 + ( 0.11 - rim ) / max( px, 0.03 ), 0.0, 1.0 ), 0.39, smoothstep( 0.4, 1.0, px ) );
		diffuseColor.rgb *= web;
	}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 1.0, vSurface.x, web ) * ( 1.0 - 0.45 * uWet );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y * web;')
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
	float open = mix( 0.10, 1.0, smoothstep( 0.0, 0.70, vShade ) );
	// Chrome shows the sky as bright as it is, over a hard dark line of what
	// stands along the horizon, which the blurred environment has lost.
	float chrome = step( 0.9, metalnessFactor ) * smoothstep( 0.30, 0.08, roughnessFactor ), up = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ).y;
	float band = up > 0.10 ? mix( 0.22, 1.70, smoothstep( 0.10, 0.17, up ) ) : mix( 0.22, 0.75, smoothstep( -0.02, -0.30, up ) );
	reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * mix( 1.0, band, chrome ); reflectedLight.directSpecular *= 1.0 - 0.8 * uWet;
	vec3 low = vec3( - uBlock.x, - 0.02, uBlock.y ), high = vec3( uBlock.x, uBlock.w, uBlock.z );
	if ( uBlock.w > 0.0 && ( vCarAt.z < low.z || vCarAt.z > high.z || vCarAt.y < low.y ) ) {
		vec3 per = 1.0 / vSunAt, one = ( low - vCarAt ) * per, two = ( high - vCarAt ) * per, nearer = min( one, two ), farther = max( one, two );
		float inside = min( farther.x, min( farther.y, farther.z ) ) - max( max( nearer.x, nearer.y ), max( nearer.z, 0.0 ) ), sunny = 1.0 - smoothstep( 0.0, 0.10, inside );
		reflectedLight.directDiffuse *= sunny; reflectedLight.directSpecular *= sunny;
	}`);
  };
  kit.customProgramCacheKey = () => 'car-kit';
  return kit;
}

/**
 * Light behind a lens. Every corner says where it is on its lamp and how that
 * spreads the light (LENS in shell.js): hottest in the middle, darker to the
 * rim, broken up by ribs or a row of LEDs as long as those are wider than a
 * pixel. `hot` is what the brightest part turns to.
 */
function lampMaterial(options, hot) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, ...options }), uHot = { value: new THREE.Color(hot) };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPixel: thin.uPixel, uHot });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 lens; varying vec4 vLens; uniform float uPixel;${SWELL_GLSL}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	// Where it is swollen it comes forward too, out of the slot it lies in.
	vec3 grown = swollen( transformed ); transformed = grown + normal * min( 0.04, 2.0 * distance( grown, transformed ) ); vLens = lens;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLens; uniform float uPixel; uniform vec3 uHot;')
      .replace('#include <emissivemap_fragment>', /* glsl */`
	float kind = floor( vLens.w * 0.1 + 0.001 ), run = vLens.w - kind * 10.0, px = uPixel * length( vViewPosition ), lit, hottest;
	if ( kind == 1.0 || kind == 4.0 ) {
		float out2 = dot( vLens.xy, vLens.xy );
		if ( kind == 1.0 ) { hottest = exp( - out2 * 5.0 ); lit = 0.35 + 2.2 * hottest; }
		else { hottest = exp( - out2 * 4.0 ); lit = ( 0.55 + 1.1 * hottest ) * ( 1.0 + 0.22 * cos( sqrt( out2 ) * vLens.z * 785.0 ) * ( 1.0 - smoothstep( 0.0025, 0.006, px ) ) ) * ( 1.0 - 0.45 * smoothstep( 0.8, 1.0, out2 ) ); }
	} else if ( kind == 2.0 ) {
		float middle = 1.0 - vLens.y * vLens.y, dots = cos( vLens.x * 285.6 ) * ( 1.0 - smoothstep( 0.006, 0.015, px ) );
		hottest = middle * middle * ( 0.55 + 0.45 * dots ); lit = 0.45 + 0.95 * middle * ( 1.0 + 0.30 * dots );
	} else {
		vec2 at = vec2( vLens.x / run * 2.0 - 1.0, vLens.y ); float d = dot( at, at );
		if ( kind == 3.0 ) {
			float rim = min( ( 1.0 - abs( vLens.y ) ) * vLens.z, min( vLens.x, run - vLens.x ) );
			hottest = exp( - d * 3.2 ); lit = ( 0.55 + 0.95 * exp( - d * 1.6 ) ) * ( 1.0 + 0.20 * cos( vLens.x * 698.0 ) * ( 1.0 - smoothstep( 0.003, 0.007, px ) ) ) * ( 0.55 + 0.45 * smoothstep( 0.0, 0.010, rim ) );
		} else if ( kind == 6.0 ) {
			float dots = cos( vLens.x * 420.0 ) * cos( vLens.y * vLens.z * 420.0 ) * ( 1.0 - smoothstep( 0.004, 0.010, px ) );
			hottest = 0.6 * exp( - d * 1.2 ); lit = ( 0.75 + 0.45 * exp( - d * 1.2 ) ) * ( 1.0 + 0.55 * dots );
		} else { hottest = exp( - d * 2.6 ); lit = ( 0.35 + 1.7 * hottest ) * ( 1.0 - 0.5 * smoothstep( 0.72, 1.0, max( abs( at.x ), abs( at.y ) ) ) ); }
	}
	// Only a pixel or two tall, it shows its average, or it would change colour
	// with whichever part of it the pixel happens to hit.
	float whole = 1.0 - smoothstep( 0.7, 2.2, vLens.z / px );
	hottest = mix( hottest, 0.35, whole ); lit = mix( lit, kind == 2.0 ? 1.08 : 0.84, whole );
	diffuseColor.rgb *= 0.5 + 0.5 * min( lit, 1.4 );
	totalEmissiveRadiance = mix( totalEmissiveRadiance, uHot * length( totalEmissiveRadiance ), 0.6 * hottest * hottest * smoothstep( 0.5, 1.6, length( totalEmissiveRadiance ) ) ) * lit;`);
  };
  m.customProgramCacheKey = () => 'car-lamp';
  return m;
}

let white;
/** Headlamp bulbs, brighter in the rain. */
export function headlampMaterial() {
  return white ??= lampMaterial({ color: 0xeeeae0, emissive: 0xfff4e2, emissiveIntensity: 2.4 }, 0xffffff);
}
/** Tail lamps: one per car, driven by its brakes. */
export const taillampMaterial = () => lampMaterial({ color: 0x4a0608, emissive: 0xff1a14, emissiveIntensity: 0.6, transparent: true, opacity: 0.94 }, 0xff6a48);
lightCars('dry');
