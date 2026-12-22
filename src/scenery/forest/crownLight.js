/**
 * Light in a tree crown, shared by the modelled trees near the camera and the
 * pictures of them farther off, so one can become the other unseen.
 *
 * A crown is a cloud of leaves. Three things follow, and a tree looks like a
 * painted model without them:
 *
 *   - The sun dims with the length of crown it has crossed. That length is
 *     traced through an ellipsoid standing in for the crown, so the far side
 *     of a tree, its inside, its trunk and the ground end of a hedge fall into
 *     shade by themselves, in any light, with no shadow map.
 *   - Leaves turn every way, so light wraps round past the edge of day.
 *   - Leaves pass light: looking toward the sun, thin edges glow.
 */
import * as THREE from 'three';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';

// Toward the sun, in world space, and its strength against the ambient.
export const forest = {
  uSunWorld: { value: new THREE.Vector3(0, 1, 0) },
  // The sky's own light, from above and from below (what image-based light
  // gives the ground beside them; a Lambert material does not get any).
  uSkyUp: { value: new THREE.Color() },
  uSkyDown: { value: new THREE.Color() },
  uForestTime: { value: 0 },
  uWind: { value: 1 },
  // Distance from the camera at which a model hands over to its picture, and
  // the width of the band in which it does.
  uHandover: { value: new THREE.Vector2(56, 12) },
};
/** The same distance as the graphics setting has it, for the driver's view. */
export const nearTrees = { metres: 56 };

// Measured from the sky each weather lights the scene with (scene.environment).
export const SKYLIGHT = {
  dry: { up: [0.66, 0.79, 0.99], down: [0.53, 0.54, 0.48] },
  rain: { up: [0.37, 0.395, 0.415], down: [0.12, 0.125, 0.12] },
};
export function lightForest(sunDir, kind) {
  forest.uSunWorld.value.copy(sunDir).normalize();
  forest.uSkyUp.value.setRGB(...SKYLIGHT[kind].up);
  forest.uSkyDown.value.setRGB(...SKYLIGHT[kind].down);
  forest.uWind.value = kind === 'rain' ? 2 : 1;
}

// Metres of the ray from p toward l that lie inside the crown, and how much
// sun is left after them. p is measured from the crown's centre.
export const CROWN_GLSL = /* glsl */`
float crownSun( vec3 p, vec3 l, vec2 radii ) {
	vec3 k = 1.0 / radii.xyx, q = p * k, d = l * k;
	float a = dot( d, d ), b = dot( q, d ), c = dot( q, q ) - 1.0, h = b * b - a * c;
	if ( h <= 0.0 ) return 1.0;
	h = sqrt( h );
	float path = max( 0.0, ( h - b ) / a ) - max( 0.0, ( - h - b ) / a );
	return 0.1 + 0.9 * exp( - path * 0.34 );
}
`;

const WAX = '0.028';

// Replaces the Lambert light model. crownLit is the sun's transmittance,
// crownAo what is left of the sky, crownLeaf 1 on leaves and 0 on wood.
export const LEAF_LIGHTS = /* glsl */`
varying vec3 vViewPosition;
uniform vec3 uSkyUp, uSkyDown;
float crownLit = 1.0, crownAo = 1.0, crownLeaf = 1.0;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float nl = dot( geometryNormal, directLight.direction );
	float wood = saturate( nl ), wrapped = saturate( ( nl + 0.45 ) / 1.45 );
	float lit = mix( wood, wrapped * wrapped * 0.35 + wrapped * 0.65, crownLeaf );
	float through = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 ) * crownLeaf;
	vec3 light = directLight.color * crownLit;
	reflectedLight.directDiffuse += light * BRDF_Lambert( material.diffuseColor ) * ( lit + through * ( 1.0 - 0.6 * wrapped ) * vec3( 1.5, 1.35, 0.6 ) );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float sky = 0.5 + 0.5 * dot( geometryNormal, viewMatrix[ 1 ].xyz );
	// Leaves are waxy: whatever their colour, a little of the sky comes back plain.
	reflectedLight.indirectDiffuse += ( irradiance + PI * 0.38 * mix( uSkyDown, uSkyUp, sky ) ) * crownAo * BRDF_Lambert( material.diffuseColor + ${WAX} * crownLeaf );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert
`;

// Only the first light is the sun; the soft fill from the other side of the
// sky does not cast the crown's shade.
export function crownLights(fragmentShader) {
  return fragmentShader
    .replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHTS)
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tcrownLit = UNROLLED_LOOP_INDEX == 0 ? crownSunlit : crownAo;'));
}

// A bush is as small at 25 m as a tree at 60, so it hands over sooner.
export const handoverShare = (tall) => Math.min(1, Math.max(0.42, 0.3 + 0.14 * tall));

/**
 * What an instance colour holds: the tint, 0 to 4 per channel, with the
 * species number and how crowded the tree stands (0 to 8) stacked on top in
 * fours. Whatever moves a tree's matrix and colour about moves these with it.
 */
export function packTint(color, tint, species, crowd) {
  return color.setRGB(tint[0] + 4 * species, tint[1] + 4 * Math.round(crowd * 8), tint[2]);
}
export const UNPACK_GLSL = /* glsl */`
float handoverShare( float tall ) { return clamp( 0.3 + 0.14 * tall, 0.42, 1.0 ); }
vec3 treeTint( vec3 c ) { return c - 4.0 * floor( c * 0.25 ); }
float treeSpecies( vec3 c ) { return floor( c.r * 0.25 ); }
float treeCrowd( vec3 c ) { return floor( c.g * 0.25 ) / 8.0; }
// In a wood a tree gets its light from above: the lower it is, the darker.
float crowdShade( float crowd, float up ) { return 1.0 - 0.72 * crowd * ( 1.0 - smoothstep( 0.1, 0.8, up ) ); }
`;

// Averaging alpha thins a leaf card out as it shrinks, until the crown is
// gone. Raising it with the mip level keeps the same area of leaves.
export const KEEP_COVERAGE_GLSL = /* glsl */`
float mipOf( vec2 texel ) {
	vec2 dx = dFdx( texel ), dy = dFdy( texel );
	return max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
}
`;

// Coverage of a card: thinned to nothing as it turns edge-on, where it would
// only be a line across the crown. Bark and the mat of leaves are solid.
export const LEAF_ALPHA_GLSL = /* glsl */`
	float mip = mipOf( vMapUv * vec2( 1024.0, 512.0 ) );
	vec3 across = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
	float facing = abs( dot( normalize( across ), normalize( vViewPosition ) ) );
	bool solid = vMapUv.y < 0.5 && vMapUv.x > 0.5 && vMapUv.x < 0.75;
	diffuseColor.a = solid ? 1.0 : diffuseColor.a * ( 1.0 + mip * 0.16 ) * smoothstep( 0.08, 0.34, facing );`;

/**
 * The modelled trees. One material per species, because each has its own crown.
 */
export function makeTreeMaterial(atlas, { body, height }) {
  const material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  material.crown = { value: new THREE.Vector4(body.y, body.rx, body.ry, height) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, { uCrown: material.crown });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', /* glsl */`
attribute vec2 leaf;
${UNPACK_GLSL}
uniform vec3 uSunWorld;
uniform vec4 uCrown;
uniform vec2 uHandover;
uniform float uForestTime, uWind;
varying vec4 vCrown;
${CROWN_GLSL}${VERTEX_SHADE_GLSL}
void main() {`)
      .replace('#include <color_vertex>', 'vColor = color * mix( vec3( 1.0 ), treeTint( instanceColor ), 0.35 + 0.65 * leaf.x );')
      .replace('#include <project_vertex>', /* glsl */`
vec3 root = instanceMatrix[ 3 ].xyz;
vec3 fromRoot = mat3( instanceMatrix ) * transformed;
// Gusts lean the whole crown; leaves flutter at the ends of their stems.
float gust = uForestTime * 0.9 + dot( root.xz, vec2( 0.05, 0.031 ) );
float lean = fromRoot.y * fromRoot.y * uWind * 0.00022;
fromRoot.x += lean * ( sin( gust ) + 0.4 * sin( gust * 2.7 + 1.0 ) );
fromRoot.z += lean * 0.7 * sin( gust * 1.3 + 2.0 );
fromRoot += leaf.x * uWind * 0.018 * sin( uForestTime * vec3( 5.1, 6.3, 4.7 ) + fromRoot.zxy * 2.3 );
vec4 mvPosition = viewMatrix * modelMatrix * vec4( root + fromRoot, 1.0 );
gl_Position = projectionMatrix * mvPosition;
float tall = length( instanceMatrix[ 1 ].xyz ), wide = length( instanceMatrix[ 0 ].xyz );
vCrown.x = crownSun( fromRoot - vec3( 0.0, uCrown.x * tall, 0.0 ), uSunWorld, vec2( uCrown.y * wide, uCrown.z * tall ) );
float shade = crowdShade( treeCrowd( instanceColor ), transformed.y / uCrown.w );
vec3 stand = ( modelMatrix * vec4( root, 1.0 ) ).xyz, heads = vec3( 0.0, uCrown.w * tall, 0.0 );
vCrown.x *= shade * mix( shadeAt( stand + heads * 0.12 ), shadeAt( stand + heads * 0.92 ), clamp( transformed.y / uCrown.w, 0.0, 1.0 ) );
vCrown.y = leaf.y * mix( 1.0, shade, 0.7 );
vCrown.z = leaf.x;
float away = distance( cameraPosition.xz, ( modelMatrix * vec4( root, 1.0 ) ).xz );
vec2 swap = uHandover * handoverShare( tall * uCrown.w );
vCrown.w = 1.0 - smoothstep( swap.x, swap.x + swap.y, away );`);
    shader.fragmentShader = crownLights(shader.fragmentShader)
      .replace('void main() {', `varying vec4 vCrown;\n${KEEP_COVERAGE_GLSL}\nvoid main() {\n\tfloat crownSunlit = vCrown.x;\n\tcrownAo = vCrown.y; crownLeaf = vCrown.z;`)
      .replace('#include <alphatest_fragment>', /* glsl */`
	${LEAF_ALPHA_GLSL}
	if ( diffuseColor.a < mix( 1.9, alphaTest, vCrown.w ) ) discard;`)
      // The normals describe the crown, not the card, so both faces keep them.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\n\tvec3 nonPerturbedNormal = normal;');
  };
  material.customProgramCacheKey = () => 'tree-near';
  return material;
}
