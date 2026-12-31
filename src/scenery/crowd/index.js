/**
 * Spectators, by the thousand.
 *
 * A handful of modelled people (figures.js) are photographed once per circuit
 * from five sides, onto one sheet that says which parts are shirt, skin, legs
 * and hair, and another with their normals and inner shade. Everyone in the
 * stands is one of those pictures: two triangles that turn to the camera, dyed
 * with clothes, hair and skin of their own and lit like the trees behind them.
 *
 * The colours follow photographs of racing crowds: half the shirts black, navy
 * or grey, a fifth white, the rest anything. In the rain the pictures are taken
 * again in ponchos and hoods, the shirts become raincoats, and up go umbrellas.
 */
import * as THREE from 'three';
import { wet } from '../../rain/shared.js';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';
import { crownLights, forest, KEEP_COVERAGE_GLSL } from '../forest/crownLight.js';
import { hideFromOverridePasses } from '../noise.js';
import { makeRandom } from '../rng.js';
import { CLAPS, FIGURES, makeFigure, SEATED } from './figures.js';

const SHEET = 1024, COLS = 10, ROWS = 8, VIEWS = 5, STEP = Math.PI / 5, CELL = [102, 128];
// The piece of the world in a picture: metres wide, metres tall, lowest point.
const FRAME = [[1.3, 1.3 * CELL[1] / CELL[0], -0.5], [1.88, 1.88 * CELL[1] / CELL[0], -0.06]];
const SQUARE = 90;           // m, side of the square whose people are drawn together

const pick = (list) => { const sum = list.reduce((a, [, w]) => a + w, 0); return (r) => { let x = r() * sum; for (let i = 0; i < list.length; i++) if ((x -= list[i][1]) < 0) return i; return list.length - 1; }; };
const SHIRTS = [[0x17181a, 16], [0x33363a, 7], [0x1c2740, 10], [0x7f8285, 8], [0xe6e5e0, 19], [0x8fabc2, 6], [0x3d8583, 3.5], [0x35558f, 5], [0x9e3330, 7], [0x5e2a31, 3], [0xc06a3a, 2.5], [0xc7a645, 2.5], [0xb97a90, 2.5], [0x4c7350, 3], [0x968c74, 3.5], [0x655578, 1.5], [0xc9bfa6, 4], [0xa9acae, 5]];
// The same people's raincoats and ponchos, in the same order.
const COATS = [0x1b1d20, 0x34383d, 0x1d2a48, 0x8d9599, 0xc9d2d5, 0x5a8abb, 0x1f7f86, 0x2450a0, 0xb02420, 0x5e2230, 0xd2622a, 0xe0b520, 0xc06a90, 0x2e6b45, 0x7d7758, 0x5a4a86, 0xd9c34a, 0xb3bbbe];
const LEGS = [[0x3d5575, 30], [0x232e42, 18], [0xa3967a, 14], [0xb9b3a2, 6], [0x1a1b1d, 16], [0x55585c, 9], [0x53553c, 4], [0xd9d7d0, 4]];
const HAIRS = [[0x15110f, 26], [0x2b1d14, 24], [0x4a3222, 18], [0x765538, 9], [0xb08a55, 8], [0x8d8a85, 9], [0x8a4522, 3]];
const HATS = [[0xe4e2dc, 24], [0x1b1c1f, 22], [0xa92420, 15], [0x1d2b4a, 14], [0x2a57ad, 7], [0xd2ac2a, 5], [0xb8ab8c, 9]];
const SKINS = [[0xe0ac8a, 26], [0xd29a76, 26], [0xbd8460, 20], [0x9a6544, 12], [0x6f452d, 9], [0x4b2e20, 6]];
const ORANGE = 0xdf5a12;
const DYES = [...SHIRTS, ...LEGS, ...HAIRS, ...HATS, ...SKINS].map(([hex]) => hex).concat(ORANGE);
const RAIN_DYES = DYES.map((hex, i) => i < SHIRTS.length ? COATS[i] : hex);
const FROM = { shirt: 0, legs: SHIRTS.length, hair: SHIRTS.length + LEGS.length, hat: SHIRTS.length + LEGS.length + HAIRS.length, skin: SHIRTS.length + LEGS.length + HAIRS.length + HATS.length };
const choose = { shirt: pick(SHIRTS), legs: pick(LEGS), hair: pick(HAIRS), hat: pick(HATS), skin: pick(SKINS) };

// Umbrellas: two colours by turns, and how common.
const UMBRELLAS = [[0x17181b, 0x17181b, 24], [0x1b2744, 0x1b2744, 8], [0x3c4045, 0x3c4045, 5], [0xa8201d, 0xdcdcd6, 7], [0x1f4b98, 0xdcdcd6, 7], [0x1c5b3e, 0xdcdcd6, 4], [0xa8201d, 0xa8201d, 7], [0x1f4b98, 0x1f4b98, 6], [0xd9ab1c, 0xd9ab1c, 5], [0xc3cdd1, 0xc3cdd1, 9], [0xcf5a1f, 0xdcdcd6, 3], [0x2a6a48, 0x2a6a48, 4], [0xd9ab1c, 0x17181b, 3], [0x54407c, 0x54407c, 2]];
const chooseUmbrella = pick(UMBRELLAS.map(([a, , w]) => [a, w]));

/** Eight panels on their ribs, and a stick; the tip at y 0. Panels by turns are part 0 and 1, the stick 2. */
function umbrellaShape() {
  const at = [], normals = [], part = [], index = [], RIBS = 8, ring = (k, r, y) => { const a = k / RIBS * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let k = 0; k < RIBS; k++) {
    const n = at.length / 3, a = (k + 0.5) / RIBS * Math.PI * 2;
    for (const [q, r, y, steep] of [[k + 0.5, 0, 0, 0], [k, 0.3, -0.055, 0.35], [k + 1, 0.3, -0.055, 0.35], [k, 0.58, -0.235, 0.85], [k + 0.5, 0.535, -0.195, 0.75], [k + 1, 0.58, -0.235, 0.85]]) {
      const b = q / RIBS * Math.PI * 2, x = Math.sin(a) * 0.55 + Math.sin(b) * 0.45, z = Math.cos(a) * 0.55 + Math.cos(b) * 0.45, l = Math.hypot(x * steep, 1, z * steep);
      at.push(...ring(q, r, y)); normals.push(x * steep / l, 1 / l, z * steep / l); part.push(k % 2);
    }
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 4, n + 1, n + 4, n + 2, n + 2, n + 4, n + 5);
  }
  for (const [x, z] of [[1, 0], [0, 1]]) { const n = at.length / 3; for (const [e, y] of [[-1, 0.06], [1, 0.06], [1, -0.82], [-1, -0.82]]) { at.push(x * e * 0.011, y, z * e * 0.011); normals.push(z, 0.2, x); part.push(2); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(index);
  return g;
}

/** Cloth that lets a third of the light through to its underside. */
function umbrellaMaterial() {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', /* glsl */`
attribute float part; uniform float uForestTime; varying vec3 vCloth; varying float vStick;
vec3 unpack( float hex ) { vec3 c = mod( floor( hex / vec3( 65536.0, 256.0, 1.0 ) ), 256.0 ) / 255.0; return c * c * ( c * 0.305 + 0.682 ) + c * 0.0125; }
void main() {`)
      .replace('#include <color_vertex>', 'vColor = vec3( 1.0 ); vCloth = part > 1.5 ? vec3( 0.12 ) : unpack( part > 0.5 ? instanceColor.g : instanceColor.r ) * instanceColor.b; vStick = step( 1.5, part );')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; { float own = instanceMatrix[ 3 ].x * 3.1 + instanceMatrix[ 3 ].z * 1.7; transformed.xz += ( position.y + 0.8 ) * 0.03 * vec2( sin( uForestTime * 1.3 + own ), sin( uForestTime * 1.7 + own * 1.3 ) ); }');
    shader.fragmentShader = crownLights(shader.fragmentShader)
      .replace('void main() {', 'varying vec3 vCloth; varying float vStick;\nvoid main() {')
      .replace('#include <map_fragment>', 'bool under = ! gl_FrontFacing && vStick < 0.5; diffuseColor.rgb = under ? vCloth * ( 0.35 + 0.65 * vCloth ) : vCloth; crownLeaf = 0.0; crownAo = under ? 0.34 : 1.0; float crownSunlit = crownAo;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\n\tvec3 nonPerturbedNormal = normal;');
  };
  material.customProgramCacheKey = () => 'umbrella';
  return material;
}

const models = {};           // by weather, kept for the next circuit; what they take up on the GPU is not

function photograph(renderer, what, shape, rain) {
  const people = models[rain] ??= FIGURES.map((_, i) => makeFigure(i, rain));
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uShape: { value: false }, uFigure: { value: 0 }, uFrame: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */`
      attribute vec2 what; uniform float uFigure; uniform vec4 uFrame; varying vec4 vWhat; varying vec3 vFacing; varying vec2 vAt;
      void main() {
        float view = float( gl_InstanceID ), a = ( view - 2.0 ) * ${STEP.toFixed(6)}; vec3 eye = vec3( sin( a ), 0.0, cos( a ) ), right = vec3( cos( a ), 0.0, - sin( a ) );
        vWhat = vec4( equal( vec3( what.x ), vec3( 0.0, 1.0, 2.0 ) ), what.y ); vFacing = vec3( dot( normal, right ), normal.y, dot( normal, eye ) );
        vec2 at = vec2( ( dot( position, right ) - uFrame.w * right.z ) / uFrame.x + 0.5, ( position.y - uFrame.z ) / uFrame.y ), cell = vec2( mod( uFigure, 2.0 ) * ${VIEWS}.0 + view, floor( uFigure * 0.5 ) );
        gl_Position = vec4( ( cell + at ) * vec2( ${CELL.map((v) => (v * 2 / SHEET).toFixed(6))} ) - 1.0, - dot( position, eye ) * 0.5, 1.0 ); vAt = at;
      }`,
    fragmentShader: /* glsl */`
      uniform bool uShape; varying vec4 vWhat; varying vec3 vFacing; varying vec2 vAt;
      void main() { if ( max( abs( vAt.x - 0.5 ), abs( vAt.y - 0.5 ) ) > 0.495 ) discard; gl_FragColor = vec4( uShape ? vec3( normalize( vFacing ).xy * 0.5 + 0.5, min( vWhat.w, 1.0 ) ) : vWhat.xyz, 1.0 ); }`,
  });
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  people.forEach((g, i) => {
    const mesh = new THREE.InstancedMesh(g, material, VIEWS); mesh.frustumCulled = false; scene.add(mesh);
    mesh.onBeforeRender = () => { material.uniforms.uFigure.value = i; material.uniforms.uFrame.value.set(...FRAME[i < SEATED ? 0 : 1], i < SEATED ? AHEAD : 0); material.uniformsNeedUpdate = true; };
  });
  const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate };
  renderer.autoClear = true; renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false;
  for (const target of [what, shape]) { material.uniforms.uShape.value = target === shape; renderer.setRenderTarget(target); renderer.render(scene, camera); }
  renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); renderer.shadowMap.autoUpdate = was.shadows;
  for (const mesh of scene.children) mesh.dispose(); for (const g of people) g.dispose(); material.dispose();
}

const AHEAD = 0.1;           // m: the seated reach further forward than back, so their picture is taken round a spot in front of them
const HOLDER = 13;           // whoever holds the umbrella, once it rains (figures.js)
const PLACE = /* glsl */`
uniform float uPrint;        // 1 in the dry, 0 in the rain
struct Someone { vec3 world, right, toEye; vec4 frames; float part, flip, figure, own; };
Someone stand( mat4 m, vec3 eye, vec2 corner, vec3 look, float time ) {
	Someone s; float code = floor( look.r + 0.5 );
	s.figure = mod( code, 32.0 ); if ( s.figure > 15.5 ) s.figure = uPrint > 0.5 ? s.figure - 16.0 : ${HOLDER}.0;
	s.flip = mod( floor( code / 32.0 ), 2.0 ) * 2.0 - 1.0; s.own = mod( floor( look.g / 8192.0 ), 64.0 ) / 64.0;
	// Now and then somebody claps.
	if ( s.figure == ${CLAPS}.0 ) s.figure += step( 0.0, sin( time * ( 17.0 + s.own * 6.0 ) + s.own * 40.0 ) ) * step( 0.3, sin( time * 0.37 + s.own * 31.0 ) );
	vec2 to = eye.xz / max( length( eye.xz ), 1e-3 ), face = m[ 2 ].xz; s.toEye = vec3( to.x, 0.0, to.y ); s.right = vec3( to.y, 0.0, - to.x );
	float turn = atan( to.x, to.y ) - atan( face.x, face.y ); turn = ( mod( turn + 9.424778, 6.283185 ) - 3.141593 ) * s.flip;
	float view = clamp( turn / ${STEP.toFixed(6)} + 2.0, 0.0, 3.999 ), first = floor( view ); s.part = view - first;
	vec2 at = vec2( corner.x * s.flip * 0.5 + 0.5, corner.y ), cell = vec2( mod( s.figure, 2.0 ) * ${VIEWS}.0 + first, floor( s.figure * 0.5 ) );
	s.frames = vec4( cell + at, cell + vec2( 1.0, 0.0 ) + at ) * vec4( ${[...CELL, ...CELL].map((v) => (v / SHEET).toFixed(6))} );
	float sway = 0.022 * sin( time * ( 0.6 + s.own ) + s.own * 50.0 ) * corner.y;
	// A card through the middle of somebody seated would cut the seat in two: it
	// stands at the edge nearest the eye instead.
	float sits = step( s.figure, ${SEATED - 0.5} );
	s.world = m[ 3 ].xyz + sits * ( s.toEye * 0.27 + m[ 2 ].xyz * ${(AHEAD * 2 / FRAME[0][0]).toFixed(4)} ) + s.right * ( corner.x * length( m[ 0 ].xyz ) + sway ) + vec3( 0.0, corner.y * length( m[ 1 ].xyz ), 0.0 );
	return s;
}
`;

/**
 * @returns `add(person)`, `finish()` once everyone is in, and `show(renderer)`
 *   to call before a view is drawn. A person is { x, y, z, yaw } on the seat or
 *   on the ground, and may be `standing`, a `marshal`, in `shade` (the sky they
 *   see, 0 to 1), or given a `figure` or a `shirt` by number.
 */
export function makeCrowd(parent, name = 'crowd') {
  const r = makeRandom(`people ${name}`), q = makeRandom(`umbrellas ${name}`), people = [[], []], umbrellas = [];
  const sheet = () => { const t = new THREE.WebGLRenderTarget(SHEET, SHEET, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false }); t.texture.addEventListener('dispose', () => t.dispose()); return t; };
  const what = sheet(), shape = sheet(), uniforms = { uWhat: { value: what.texture }, uShape: { value: shape.texture }, uDye: { value: DYES.map((hex) => new THREE.Color(hex)) }, uPrint: { value: 1 } };

  // shadowSide: the quad facing the sun is seen from its front.
  const material = new THREE.MeshLambertMaterial({ alphaTest: 0.5, shadowSide: THREE.DoubleSide });
  material.pictureWhat = what.texture; material.pictureShape = shape.texture;           // own properties, so they are freed with the circuit
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', /* glsl */`
uniform float uForestTime; uniform vec3 uDye[ ${DYES.length} ];
varying vec4 vFrames; varying vec3 vRight, vToEye; varying vec2 vWithin;
flat varying vec3 vShirt, vLegs, vHair, vSkin; flat varying vec4 vOwn; varying float vSunlit;
${PLACE}${VERTEX_SHADE_GLSL}
void main() {`)
      .replace('#include <color_vertex>', 'vColor = vec3( 1.0 );')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
      .replace('#include <project_vertex>', /* glsl */`
mat4 at = modelMatrix * instanceMatrix; vec3 look = instanceColor;
Someone s = stand( at, cameraPosition - at[ 3 ].xyz, position.xy, look, uForestTime );
float a = floor( look.r + 0.5 ), b = floor( look.g + 0.5 );
vShirt = uDye[ int( mod( floor( a / 64.0 ), 64.0 ) ) ]; vLegs = uDye[ int( mod( floor( a / 4096.0 ), 64.0 ) ) ]; vHair = uDye[ int( mod( b, 64.0 ) ) ]; vSkin = uDye[ int( mod( floor( b / 64.0 ), 64.0 ) + 0.5 ) ];
vOwn = vec4( s.part, s.flip, look.b, s.own ); vFrames = s.frames; vRight = s.right; vToEye = s.toEye; vWithin = position.xy;
vSunlit = shadeAt( s.world + vec3( 0.0, 0.3, 0.0 ) );
vec4 mvPosition = viewMatrix * vec4( s.world, 1.0 );
gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = crownLights(shader.fragmentShader)
      .replace('void main() {', /* glsl */`
uniform sampler2D uWhat, uShape; uniform float uPrint;
varying vec4 vFrames; varying vec3 vRight, vToEye; varying vec2 vWithin;
flat varying vec3 vShirt, vLegs, vHair, vSkin; flat varying vec4 vOwn; varying float vSunlit;
${KEEP_COVERAGE_GLSL}
void main() {`)
      .replace('#include <map_fragment>', /* glsl */`
	float mip = min( mipOf( vFrames.xy * ${SHEET}.0 ), 4.0 ), turned = smoothstep( 0.3, 0.7, vOwn.x );
	vec4 seen = mix( textureLod( uWhat, vFrames.xy, mip ), textureLod( uWhat, vFrames.zw, mip ), turned );
	if ( seen.a * ( 1.0 + mip * 0.22 ) < alphaTest ) discard;
	vec3 part = seen.rgb / seen.a, form = mix( textureLod( uShape, vFrames.xy, mip ), textureLod( uShape, vFrames.zw, mip ), turned ).rgb / seen.a;
	// Some shirts are striped or checked, and some have a print on the front.
	vec3 shirt = vShirt; float cut = vOwn.w * 16.0, line = clamp( 1.0 - mip * 0.55, 0.0, 1.0 ) * 0.36 * uPrint;
	if ( cut < 0.9 ) shirt = mix( shirt, vec3( 0.5 ) - shirt * 0.4, line * step( 0.5, fract( vWithin.y * 27.0 ) ) );
	else if ( cut < 2.6 ) shirt *= 1.0 + line * ( step( 0.5, fract( vWithin.y * 31.0 ) ) + step( 0.5, fract( vWithin.x * 13.0 ) ) - 1.0 );
	else if ( cut < 5.0 ) shirt = mix( shirt, vec3( 0.55 ) - shirt * 0.5, 0.6 * uPrint * smoothstep( 0.12, 0.08, abs( vWithin.x ) ) * smoothstep( 0.03, 0.02, abs( vWithin.y - 0.55 ) ) );
	vec3 legs = vLegs;
	if ( vOwn.w > 0.98 ) {
		// A marshal: silver bands round the chest, the waist and the shins.
		float wide = max( fwidth( vWithin.y ), 0.004 ); vec4 from = abs( vWithin.y - vec4( 0.547, 0.475, 0.203, 0.153 ) ), band = clamp( ( 0.013 + 0.5 * wide - from ) / wide, 0.0, 1.0 );
		shirt = mix( shirt, vec3( 0.58, 0.60, 0.60 ), max( band.x, band.y ) ); legs = mix( legs, vec3( 0.58, 0.60, 0.60 ), max( band.z, band.w ) );
	}
	diffuseColor.rgb = shirt * part.r + vSkin * part.g + legs * part.b + vHair * max( 0.0, 1.0 - part.r - part.g - part.b );
	diffuseColor.rgb *= mix( 0.35, 1.0, smoothstep( 0.0, 0.3, form.z ) ); diffuseColor.a = 1.0;
	vec3 face = vec3( form.xy * 2.0 - 1.0, 0.0 ); face.z = sqrt( max( 0.05, 1.0 - dot( face.xy, face.xy ) ) );
	vec3 bodyNormal = normalize( vRight * face.x * vOwn.y + vec3( 0.0, face.y, 0.0 ) + vToEye * face.z );
	crownLeaf = 0.0; crownAo = form.z * vOwn.z; float crownSunlit = vSunlit * smoothstep( 0.15, 0.75, form.z );`)
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( ( viewMatrix * vec4( bodyNormal, 0.0 ) ).xyz );\n\tvec3 nonPerturbedNormal = normal;');
  };
  material.customProgramCacheKey = () => 'crowd';

  // Everyone's shadow on the ground, drawn at once: the picture of them that the
  // sun sees, laid down away from it. The moving shadow map reaches fifty
  // metres; people stand about far beyond that. Under cloud it is only the dark
  // round their feet.
  const cast = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false, toneMapped: false });
  cast.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, uniforms);
    shader.vertexShader = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute float ground; uniform vec3 uSunWorld;
varying vec2 vPicture, vRound; varying float vLift, vSunlit, vFar;
${PLACE}${VERTEX_SHADE_GLSL}
void main() {
	mat4 at = modelMatrix * instanceMatrix; Someone s = stand( at, uSunWorld, position.xy, instanceColor, 0.0 );
	vec3 foot = vec3( at[ 3 ].x, ground, at[ 3 ].z );
	vLift = max( 0.0, s.world.y - ground ); vRound = vec2( position.x, position.y * 2.0 - 1.0 ); vPicture = s.part < 0.5 ? s.frames.xy : s.frames.zw;
	vec3 world = vec3( s.world.x, ground, s.world.z ) - vec3( uSunWorld.x, 0.0, uSunWorld.z ) / max( uSunWorld.y, 0.2 ) * ( s.world.y - ground );
	if ( uPrint < 0.5 ) world = foot + vec3( vRound.x, 0.0, vRound.y ) * 0.5;
	vSunlit = shadeAt( foot + vec3( 0.0, 0.4, 0.0 ) );
	vec4 mvPosition = viewMatrix * vec4( world + vec3( 0.0, 0.02, 0.0 ), 1.0 ); vFar = - mvPosition.z; gl_Position = projectionMatrix * mvPosition;
}`;
    shader.fragmentShader = /* glsl */`
uniform sampler2D uWhat; uniform float uPrint;
varying vec2 vPicture, vRound; varying float vLift, vSunlit, vFar;
${KEEP_COVERAGE_GLSL}
void main() {
	float dark = 0.5 * smoothstep( 1.0, 0.1, length( vRound ) );
	if ( uPrint > 0.5 ) dark = vSunlit * smoothstep( 0.22, 0.78, textureLod( uWhat, vPicture, clamp( max( mipOf( vPicture * ${SHEET}.0 ), vLift * 0.9 ), 0.0, 4.0 ) ).a );
	dark *= exp( - vFar * vFar / 160000.0 ); if ( dark < 0.004 ) discard;
	gl_FragColor = vec4( mix( vec3( 1.0 ), uPrint > 0.5 ? vec3( 0.27, 0.29, 0.34 ) : vec3( 0.4 ), dark ), 1.0 );
	#include <colorspace_fragment>
}`;
  };
  cast.customProgramCacheKey = () => 'crowd-shadow';
  const grounded = [];

  function add({ x, y, z, yaw, standing = false, marshal = false, shade = 1, figure = null, shirt = null, size = null, keen = 0 }) {
    figure ??= marshal ? (r() < 0.75 ? 14 : 12) : standing ? SEATED + Math.floor(r() * (FIGURES.length - SEATED)) : Math.floor(r() * SEATED);
    if (figure === CLAPS + 1) figure = CLAPS;
    const { hair } = FIGURES[figure], hat = hair === 'cap' || hair === 'hat', orange = DYES.length - 1;
    const top = marshal || (keen && shirt === null && r() < keen) ? orange : FROM.shirt + (shirt ?? choose.shirt(r)), low = marshal ? orange : FROM.legs + choose.legs(r), head = hat ? FROM.hat + (marshal ? 1 : choose.hat(r)) : FROM.hair + choose.hair(r), skin = FROM.skin + choose.skin(r);
    const own = marshal ? 1 : r() * 0.984, flip = r() < 0.5 ? 1 : 0; let held = 0;
    // Those under the open sky who brought an umbrella: more of them on the banks than in the stands.
    if (!marshal && shirt === null && shade > 0.72 && q() < (standing ? 0.42 : 0.13)) {
      const [a, b] = UMBRELLAS[chooseUmbrella(q)];
      // On its feet: by the stick, in the hand before the chest. In the stands it rests in the lap.
      const [hx, hz, tip] = standing ? [flip ? 0.1 : -0.1, 0.29, 2.08] : [0.1, 0, 1.26], c = Math.cos(yaw), s = Math.sin(yaw); held = standing ? 16 : 0;
      umbrellas.push({ x: x + hx * c + hz * s, y: y + tip + (standing ? 0 : q() * 0.08), z: z - hx * s + hz * c, turn: q() * 6.28, lean: standing ? 0.03 + q() * 0.1 : 0.05 + q() * 0.24, towards: q() * 6.28, size: 0.86 + q() * 0.36, look: [a, b, 0.94 + q() * 0.12] });
    }
    const one = { x, y, z, yaw, size: size ?? 0.92 + r() * 0.15, look: [figure + held + 32 * flip + 64 * top + 4096 * low, head + 64 * skin + 8192 * Math.floor(own * 63.9), shade] }; people[standing ? 1 : 0].push(one);
    // On the ground, or on a chair that stands on it, and under the open sky.
    if (shade > 0.72 && (standing ? y < 0.35 : Math.abs(y - 0.42) < 0.02)) grounded.push({ ...one, ground: standing ? y : 0, low: FRAME[standing ? 1 : 0] });
  }

  const canopies = [];
  function finish() {
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color();
    people.forEach((list, standing) => {
      const squares = new Map(), [wide, tall, low] = FRAME[standing];
      for (const p of list) { const key = `${Math.floor(p.x / SQUARE)},${Math.floor(p.z / SQUARE)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(p); }
      for (const [key, some] of squares) {
        const mesh = new THREE.InstancedMesh(quad, material, some.length);
        some.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(at.set(p.x, p.y + low * p.size, p.z), turn.setFromAxisAngle(up, p.yaw), scale.set(wide / 2 * p.size, tall * p.size, wide / 2 * p.size))); mesh.setColorAt(i, colour.setRGB(...p.look)); });
        mesh.name = `${name}-${standing ? 'standing' : 'seated'}-${key}`; mesh.computeBoundingSphere();
        parent.add(mesh);
      }
      list.length = 0;
    });
    if (grounded.length) {
      const flat = quad.clone(), mesh = new THREE.InstancedMesh(flat, cast, grounded.length); flat.setAttribute('ground', new THREE.InstancedBufferAttribute(Float32Array.from(grounded, (p) => p.ground), 1));
      grounded.forEach(({ x, y, z, yaw, size, look, low: [wide, tall, low] }, i) => { mesh.setMatrixAt(i, m.compose(at.set(x, y + low * size, z), turn.setFromAxisAngle(up, yaw), scale.set(wide / 2 * size, tall * size, wide / 2 * size))); mesh.setColorAt(i, colour.setRGB(...look)); });
      mesh.name = `${name}-shadows`; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -1.5; hideFromOverridePasses(mesh); parent.add(mesh); grounded.length = 0;
    }
    if (!umbrellas.length) return;
    const shapeOf = umbrellaShape(), cloth = umbrellaMaterial(), squares = new Map(), tilt = new THREE.Quaternion(), axis = new THREE.Vector3();
    for (const u of umbrellas) { const key = `${Math.floor(u.x / SQUARE)},${Math.floor(u.z / SQUARE)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(u); }
    for (const [key, some] of squares) {
      const mesh = new THREE.InstancedMesh(shapeOf, cloth, some.length);
      some.forEach((u, i) => { mesh.setMatrixAt(i, m.compose(at.set(u.x, u.y, u.z), tilt.setFromAxisAngle(axis.set(Math.cos(u.towards), 0, Math.sin(u.towards)), u.lean).multiply(turn.setFromAxisAngle(up, u.turn)), scale.set(u.size, 1, u.size))); mesh.setColorAt(i, colour.setRGB(...u.look)); });
      mesh.name = `${name}-umbrellas-${key}`; mesh.computeBoundingSphere(); mesh.visible = false; canopies.push(mesh); parent.add(mesh);
    }
    umbrellas.length = 0;
  }

  let taken = null;
  return {
    add, finish, sheets: [what, shape],
    show(renderer) {
      const rain = wet.uWet.value > 0.5; if (taken === rain) return; taken = rain;
      photograph(renderer, what, shape, rain);
      uniforms.uDye.value.forEach((colour, i) => colour.set((rain ? RAIN_DYES : DYES)[i])); uniforms.uPrint.value = rain ? 0 : 1;
      for (const mesh of canopies) mesh.visible = rain;
    },
  };
}
