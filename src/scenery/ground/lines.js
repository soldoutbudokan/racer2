/**
 * Paint on the road: the white lines, the grid, the finish line, zebra
 * crossings.
 *
 * Road paint is a thin skin over broken stone. It goes first from the tops of
 * the stones, so where it is old the road shows through grain by grain, and
 * where cars run it goes grey with rubber. The shapes are worked out in the
 * shader, in metres, so an edge is clean at any distance, and a line that has
 * become thinner than a pixel fades instead of breaking up into dashes.
 */
import * as THREE from 'three';
import { rainNoise } from '../../rain/noise.js';
import { thin } from '../thin.js';

export const SOLID = 0, CHEQUER = 1, ZEBRA = 2;
/** Over the road, under the rubber (2), the racing line and the shade of the cars. */
export const PAINT_ORDER = 1;
/** Size of a square of the finish line, and of a stripe and gap of a crossing. */
export const SQUARE_M = 0.8, STRIPE_M = 1;
export const LINE_WHITE = [0.62, 0.62, 0.59], LINE_YELLOW = [0.60, 0.40, 0.045];

/** How much rubber cars leave `d` metres from their usual line: two wheel tracks. */
export const rubbed = (d) => Math.min(1, Math.exp(-((Math.abs(d) - 0.88) ** 2) / 0.62) + 0.35 * Math.exp(-d * d / 5.5));

/** @param {THREE.Texture} stones  the road's own (asphalt.js), so the paint lies on the same stones */
export function makeLinePaint(stones) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.62, envMapIntensity: 0.35, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const uniforms = { stoneMap: { value: stones }, wearMap: { value: rainNoise() }, uPixel: thin.uPixel };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec4 lay;          // metres across and along from the middle of the shape, and half its size
attribute vec4 axis;         // the way across, what is painted, and how much rubber lies on it
uniform float uPixel;
varying vec2 vLay;
varying vec2 vOn;
varying float vRubbed, vFaced;
flat varying vec3 vShape;`)
      .replace('#include <begin_vertex>', /* glsl */`vec3 transformed = position;
{
	// Room for half a pixel more on every side, however low it is seen.
	vec3 seen = ( modelViewMatrix * vec4( position, 1.0 ) ).xyz, toward = normalize( seen );
	vec3 across = ( modelViewMatrix * vec4( axis.x, 0.0, axis.y, 0.0 ) ).xyz, along = ( modelViewMatrix * vec4( axis.y, 0.0, - axis.x, 0.0 ) ).xyz;
	vec2 wide = vec2( length( across - toward * dot( across, toward ) ), length( along - toward * dot( along, toward ) ) );
	vec2 more = min( uPixel * length( seen ) * 0.8 / max( wide, 0.02 ), 2.0 ) * sign( lay.xy ) * step( lay.zw - 1e-3, abs( lay.xy ) );
	transformed.xz += axis.xy * more.x + vec2( axis.y, - axis.x ) * more.y;
	vLay = lay.xy + more; vShape = vec3( lay.zw, axis.z ); vRubbed = axis.w;
	vOn = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;
	// Seen edge on over the crown of the road, a line would show wherever the
	// road happens to be a millimetre lower: a row of dashes.
	vFaced = smoothstep( 0.002, 0.012, dot( normal, normalize( cameraPosition - ( modelMatrix * vec4( position, 1.0 ) ).xyz ) ) );
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
uniform sampler2D stoneMap, wearMap;
varying vec2 vLay;
varying vec2 vOn;
varying float vRubbed, vFaced;
flat varying vec3 vShape;`)
      .replace('#include <map_fragment>', /* glsl */`
	vec4 stone = texture2D( stoneMap, vOn );
	// How high this stone stands. Once stones are smaller than a pixel only the
	// share of them that has lost its paint can be seen.
	float apart = smoothstep( 0.0015, 0.008, max( length( dFdx( vOn ) ), length( dFdy( vOn ) ) ) );
	float high = mix( smoothstep( 0.0, 0.85, stone.a ), 0.5, apart ), soft = mix( 0.24, 1.0, apart );
	vec2 w = max( vec2( length( vec2( dFdx( vLay.x ), dFdy( vLay.x ) ) ), length( vec2( dFdx( vLay.y ), dFdy( vLay.y ) ) ) ), 1e-4 );
	vec2 q = vLay + ( stone.xy - 0.5 ) * 0.018 * ( 1.0 - apart );
	vec2 cover = clamp( ( min( q + 0.5 * w, vShape.xy ) - max( q - 0.5 * w, - vShape.xy ) ) / w, 0.0, 1.0 );
	float shape = cover.x * cover.y * vFaced, black = 0.0;
	if ( vShape.z > 1.5 ) {
		// Stripes half a period wide.
		vec2 s = ( vec2( q.x - 0.5 * w.x, q.x + 0.5 * w.x ) + vShape.x ) / ${STRIPE_M.toFixed(1)}, full = floor( s ) * 0.5 + min( fract( s ), 0.5 );
		shape *= clamp( ( full.y - full.x ) * ${STRIPE_M.toFixed(1)} / w.x, 0.0, 1.0 );
	} else if ( vShape.z > 0.5 ) {
		vec2 p = vec2( q.x, q.y ) / ${SQUARE_M.toFixed(1)}, f = w / ${SQUARE_M.toFixed(1)};
		vec2 i = 2.0 * ( abs( fract( ( p - 0.5 * f ) * 0.5 ) - 0.5 ) - abs( fract( ( p + 0.5 * f ) * 0.5 ) - 0.5 ) ) / f;
		black = 0.5 + 0.5 * i.x * i.y;
	}
	vec4 broad = texture2D( wearMap, vOn * 0.027 ), near = texture2D( wearMap, vOn * 0.29 );
	float left = 1.08 - 0.62 * smoothstep( 0.44, 0.74, broad.r * 0.5 + near.g * 0.5 ) - 0.30 * vRubbed * near.r;
	float coat = clamp( ( left * 1.25 - 0.125 - high ) / soft + 0.5, 0.0, 1.0 );
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.022, 0.021, 0.020 ), black );
	diffuseColor.rgb *= ( 0.78 + 0.36 * near.r ) * mix( 0.84, 1.06, high ) * ( 1.0 - vRubbed * ( 0.34 + 0.36 * near.g ) );
	diffuseColor.a = coat * shape;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
	vec3 tilt = stone.xyz * 2.0 - 1.0;
	float stoneLen = min( length( tilt ), 0.999 ), relief = 0.8 * ( 1.0 - 0.45 * coat );
	normal = normalize( ( viewMatrix * vec4( tilt.x * relief, tilt.z, tilt.y * relief, 0.0 ) ).xyz );
	float spread = ( 1.0 - stoneLen * stoneLen ) / ( stoneLen * ( 3.0 - stoneLen * stoneLen ) );
	roughnessFactor = pow( min( pow( roughnessFactor, 4.0 ) + spread * relief * relief, 1.0 ), 0.25 );`);
  };
  material.customProgramCacheKey = () => 'lines';
  return material;
}
