/**
 * Light on trees, shared by the modelled ones near the camera and the pictures
 * of them farther off, so one can become the other unseen.
 *
 * What the sun and the sky give each part of a plant was worked out when it was
 * grown (soak.js) and comes with it. Left to do here is to turn that to where
 * the sun stands from this tree, and to let leaves pass light: looking toward
 * the sun, thin edges glow.
 */
import * as THREE from 'three';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';
import { SPRAY_SPAN, TINT_SPAN } from './build.js';

/**
 * Leaves far off are finer than a pixel, so a pixel at the edge of a crown holds
 * some of the tree and some of what is behind it. A tree is therefore drawn
 * twice: first what fills at least this share of a pixel, as a solid thing, and
 * after the sky the rest (`fringe`), blended over what is there. With the first
 * alone the outline looks cut out with scissors.
 */
export const SOLID = 0.7;

// Toward the sun, in world space, and its strength against the ambient.
export const forest = {
  uSunWorld: { value: new THREE.Vector3(0, 1, 0) },
  // 1 when the light comes from overhead, as under cloud.
  uSunHigh: { value: 0 },
  // The sky's own light, from above and from below (what image-based light
  // gives the ground beside them; a Lambert material does not get any).
  uSkyUp: { value: new THREE.Color() },
  uSkyDown: { value: new THREE.Color() },
  // What the rain does to the colour of what grows here.
  uSoaked: { value: new THREE.Color(1, 1, 1) },
  uForestTime: { value: 0 },
  uWind: { value: 1 },
  // Distance from the camera at which a model hands over to its picture, and
  // the width of the band in which it does.
  uHandover: { value: new THREE.Vector2(56, 12) },
  uFilled: { value: SOLID },
};
/** The same distance as the graphics setting has it, for the driver's view. */
export const nearTrees = { metres: 56 };

// Measured from the sky each weather lights the scene with (scene.environment).
export const SKYLIGHT = {
  dry: { up: [0.66, 0.79, 0.99], down: [0.53, 0.54, 0.48] },
  rain: { up: [0.37, 0.395, 0.415], down: [0.12, 0.125, 0.12] },
};
/** @param floor  what the ground here throws back up, against grass  @param soaked  what rain does to the leaves' colour */
export function lightForest(sunDir, kind, { soaked = [1, 1, 1], floor = [1, 1, 1] } = {}) {
  forest.uSunWorld.value.copy(sunDir).normalize();
  forest.uSunHigh.value = kind === 'rain' ? 1 : 0;
  forest.uSkyUp.value.setRGB(...SKYLIGHT[kind].up);
  forest.uSkyDown.value.setRGB(...SKYLIGHT[kind].down.map((c, i) => c * floor[i]));
  forest.uSoaked.value.setRGB(...(kind === 'rain' ? soaked : [1, 1, 1]));
  forest.uWind.value = kind === 'rain' ? 2 : 1;
}

const WAX = '0.028';

// Replaces the Lambert light model for what has normals but stands in a crowd:
// people, rock. crownLit is the sun's transmittance, crownAo what is left of
// the sky, crownLeaf 1 on leaves and 0 on anything solid.
const LEAF_LIGHTS = /* glsl */`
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

// The same place in the shader for a plant. leafSun and leafSky are what it
// gets of each, leafKind 1 on leaves and 0 on wood.
const PLANT_LIGHTS = /* glsl */`
varying vec3 vViewPosition;
uniform vec3 uSkyUp, uSkyDown;
float leafSun = 1.0, leafSky = 1.0, leafKind = 1.0, leafLit = 1.0;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float through = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 ) * leafKind;
	// Where the sun is full on them the leaves glint, whatever their colour.
	reflectedLight.directDiffuse += directLight.color * leafLit * ( BRDF_Lambert( material.diffuseColor ) * ( 1.0 + through * vec3( 1.7, 1.5, 0.5 ) ) + 0.011 * leafKind * leafLit );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	// Leaves are waxy: whatever their colour, a little of the sky comes back plain.
	reflectedLight.indirectDiffuse += ( irradiance + PI * 0.38 * mix( uSkyDown, uSkyUp, smoothstep( 0.1, 0.8, leafSky ) ) ) * leafSky * BRDF_Lambert( material.diffuseColor + ${WAX} * leafKind );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert
`;
/** For a fragment shader that has set the three above. */
export function plantLights(fragmentShader) {
  return fragmentShader
    .replace('#include <lights_lambert_pars_fragment>', PLANT_LIGHTS)
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tleafLit = UNROLLED_LOOP_INDEX == 0 ? leafSun : leafSky;'))
    // What a plant gets of the light it carries with it: it needs no normal.
    .replace('#include <normal_fragment_begin>', 'vec3 normal = viewMatrix[ 1 ].xyz;\n\tvec3 nonPerturbedNormal = normal;');
}

/** The sun's bearing in a tree's own x and z, and its share of the light there (soak.js). */
export const SUN_ON_GLSL = /* glsl */`
uniform vec3 uSunWorld; uniform float uSunHigh;
vec2 sunBearing( mat4 tree ) { return normalize( vec2( dot( normalize( tree[ 0 ].xz ), uSunWorld.xz ), dot( normalize( tree[ 2 ].xz ), uSunWorld.xz ) ) + 1e-4 ); }
`;
export const SUN_SHARE_GLSL = 'float sunShare( vec4 light, vec2 bearing, float high ) { return mix( max( 0.0, light.x + 2.0 * dot( light.yz - 0.50196, bearing ) ), light.w, high ); }';

/** A spray turns about its middle to face the eye, its stem still downward. */
export const SPRAY_GLSL = /* glsl */`
vec3 sprayCorner( vec3 along, vec2 corner, vec3 toEye ) {
	vec3 right = cross( along, toEye );
	right /= max( length( right ), 1e-3 );
	return right * corner.x + cross( toEye, right ) * corner.y;
}
`;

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
// The cell a triangle is painted from comes as a whole number (LEAF_CELL_GLSL):
// a pixel on a leaf's edge can lie past the cell, where its neighbour begins.
export const LEAF_CELL_GLSL = 'flat varying vec2 vCell;\n';
export const FIND_CELL_GLSL = 'vCell = floor( uv * vec2( 4.0, 2.0 ) );\n';
export const LEAF_ALPHA_GLSL = /* glsl */`
	float mip = mipOf( vMapUv * vec2( 1024.0, 512.0 ) );
	vec3 across = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
	float facing = abs( dot( normalize( across ), normalize( vViewPosition ) ) );
	bool solid = vCell.x > 1.5 && vCell.x < 2.5 && vCell.y < 0.5;
	// The last half texel of a cell has some of the next in it too.
	vec2 off = abs( vMapUv * vec2( 4.0, 2.0 ) - vCell - 0.5 );
	float rim = clamp( ( 0.5 - max( off.x, off.y ) ) * 512.0 * exp2( - ceil( mip ) ) - 1.0, 0.0, 1.0 );
	diffuseColor.a = solid ? 1.0 : diffuseColor.a * ( 1.0 + mip * 0.16 ) * smoothstep( 0.08, 0.34, facing ) * rim;`;

/** The modelled trees. */
export function makeTreeMaterial(atlas, { height }, fringe = false) {
  const material = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: fringe ? 0 : 0.5, side: THREE.DoubleSide, transparent: fringe, depthWrite: !fringe });
  material.tall = { value: height };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, { uTall: material.tall });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', /* glsl */`
attribute vec4 axis, light; attribute vec3 tint; attribute vec2 corner;
${UNPACK_GLSL}${SUN_ON_GLSL}${SUN_SHARE_GLSL}${SPRAY_GLSL}
uniform vec2 uHandover;
uniform float uForestTime, uWind, uTall; uniform vec3 uSoaked;
varying vec4 vLeaf;
${VERTEX_SHADE_GLSL}${LEAF_CELL_GLSL}
void main() {`)
      .replace('#include <color_vertex>', `vColor = tint * ${TINT_SPAN.toFixed(1)} * mix( vec3( 1.0 ), treeTint( instanceColor ), 0.35 + 0.65 * axis.w ) * uSoaked;\n${FIND_CELL_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
      .replace('#include <project_vertex>', /* glsl */`
mat4 tree = modelMatrix * instanceMatrix;
vec3 stand = tree[ 3 ].xyz, fromRoot = mat3( tree ) * transformed;
float tall = length( tree[ 1 ].xyz );
// Gusts lean the whole crown; leaves flutter at the ends of their stems.
float gust = uForestTime * 0.9 + dot( stand.xz, vec2( 0.05, 0.031 ) ), lean = fromRoot.y * fromRoot.y * uWind * 0.00022;
fromRoot.x += lean * ( sin( gust ) + 0.4 * sin( gust * 2.7 + 1.0 ) );
fromRoot.z += lean * 0.7 * sin( gust * 1.3 + 2.0 );
fromRoot += axis.w * uWind * 0.018 * sin( uForestTime * vec3( 5.1, 6.3, 4.7 ) + fromRoot.zxy * 2.3 );
fromRoot += sprayCorner( mat3( tree ) * axis.xyz, corner * ( ${SPRAY_SPAN.toFixed(1)} * tall ), normalize( cameraPosition - stand - fromRoot ) );
vec4 mvPosition = viewMatrix * vec4( stand + fromRoot, 1.0 );
gl_Position = projectionMatrix * mvPosition;
float up = transformed.y / uTall, shade = crowdShade( treeCrowd( instanceColor ), up );
vec3 heads = vec3( 0.0, uTall * tall, 0.0 );
vLeaf.x = sunShare( light, sunBearing( tree ), uSunHigh ) * shade * mix( shadeAt( stand + heads * 0.12 ), shadeAt( stand + heads * 0.92 ), clamp( up, 0.0, 1.0 ) );
vLeaf.y = light.w * mix( 1.0, shade, 0.7 );
vLeaf.z = axis.w;
vec2 swap = uHandover * handoverShare( tall * uTall );
vLeaf.w = 1.0 - smoothstep( swap.x, swap.x + swap.y, distance( cameraPosition.xz, stand.xz ) );`);
    shader.fragmentShader = plantLights(shader.fragmentShader)
      .replace('void main() {', `varying vec4 vLeaf; uniform float uFilled;\n${LEAF_CELL_GLSL}${KEEP_COVERAGE_GLSL}\nvoid main() {\n\tleafSun = vLeaf.x; leafSky = vLeaf.y; leafKind = vLeaf.z;`)
      .replace('#include <alphatest_fragment>', /* glsl */`
	${LEAF_ALPHA_GLSL}
	diffuseColor.a = min( diffuseColor.a, 1.0 );
	bool filled = diffuseColor.a >= mix( 1.01, uFilled, vLeaf.w );
	diffuseColor.a *= vLeaf.w;
	${fringe ? 'if ( filled || diffuseColor.a < 0.04 ) discard;' : 'if ( ! filled ) discard;'}`)
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, - 0.6 )'));
  };
  material.customProgramCacheKey = () => `tree-near-${fringe}`;
  return material;
}
