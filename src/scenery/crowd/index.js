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
 * or grey, a fifth white, the rest anything.
 */
import * as THREE from 'three';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';
import { crownLights, forest, KEEP_COVERAGE_GLSL } from '../forest/crownLight.js';
import { makeRandom } from '../rng.js';
import { CLAPS, FIGURES, makeFigure, SEATED } from './figures.js';

const SHEET = 1024, COLS = 10, ROWS = 8, VIEWS = 5, STEP = Math.PI / 5, CELL = [102, 128];
// The piece of the world in a picture: metres wide, metres tall, lowest point.
const FRAME = [[1.3, 1.3 * CELL[1] / CELL[0], -0.5], [1.88, 1.88 * CELL[1] / CELL[0], -0.06]];
const SQUARE = 90;           // m, side of the square whose people are drawn together

const pick = (list) => { const sum = list.reduce((a, [, w]) => a + w, 0); return (r) => { let x = r() * sum; for (let i = 0; i < list.length; i++) if ((x -= list[i][1]) < 0) return i; return list.length - 1; }; };
const SHIRTS = [[0x17181a, 16], [0x33363a, 7], [0x1c2740, 10], [0x7f8285, 8], [0xe6e5e0, 19], [0x8fabc2, 6], [0x3d8583, 3.5], [0x35558f, 5], [0x9e3330, 7], [0x5e2a31, 3], [0xc06a3a, 2.5], [0xc7a645, 2.5], [0xb97a90, 2.5], [0x4c7350, 3], [0x968c74, 3.5], [0x655578, 1.5], [0xc9bfa6, 4], [0xa9acae, 5]];
const LEGS = [[0x3d5575, 30], [0x232e42, 18], [0xa3967a, 14], [0xb9b3a2, 6], [0x1a1b1d, 16], [0x55585c, 9], [0x53553c, 4], [0xd9d7d0, 4]];
const HAIRS = [[0x15110f, 26], [0x2b1d14, 24], [0x4a3222, 18], [0x765538, 9], [0xb08a55, 8], [0x8d8a85, 9], [0x8a4522, 3]];
const HATS = [[0xe4e2dc, 24], [0x1b1c1f, 22], [0xa92420, 15], [0x1d2b4a, 14], [0x2a57ad, 7], [0xd2ac2a, 5], [0xb8ab8c, 9]];
const SKINS = [[0xe0ac8a, 26], [0xd29a76, 26], [0xbd8460, 20], [0x9a6544, 12], [0x6f452d, 9], [0x4b2e20, 6]];
const ORANGE = 0xdf5a12;
const DYES = [...SHIRTS, ...LEGS, ...HAIRS, ...HATS, ...SKINS].map(([hex]) => hex).concat(ORANGE);
const FROM = { shirt: 0, legs: SHIRTS.length, hair: SHIRTS.length + LEGS.length, hat: SHIRTS.length + LEGS.length + HAIRS.length, skin: SHIRTS.length + LEGS.length + HAIRS.length + HATS.length };
const choose = { shirt: pick(SHIRTS), legs: pick(LEGS), hair: pick(HAIRS), hat: pick(HATS), skin: pick(SKINS) };

let models = null;           // kept for the next circuit; what they take up on the GPU is not

function photograph(renderer, what, shape) {
  models ??= FIGURES.map((_, i) => makeFigure(i));
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uShape: { value: false }, uFigure: { value: 0 }, uFrame: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */`
      attribute vec2 what; uniform float uFigure; uniform vec3 uFrame; varying vec4 vWhat; varying vec3 vFacing;
      void main() {
        float view = float( gl_InstanceID ), a = ( view - 2.0 ) * ${STEP.toFixed(6)}; vec3 eye = vec3( sin( a ), 0.0, cos( a ) ), right = vec3( cos( a ), 0.0, - sin( a ) );
        vWhat = vec4( equal( vec3( what.x ), vec3( 0.0, 1.0, 2.0 ) ), what.y ); vFacing = vec3( dot( normal, right ), normal.y, dot( normal, eye ) );
        vec2 at = vec2( dot( position, right ) / uFrame.x + 0.5, ( position.y - uFrame.z ) / uFrame.y ), cell = vec2( mod( uFigure, 2.0 ) * ${VIEWS}.0 + view, floor( uFigure * 0.5 ) );
        gl_Position = vec4( ( cell + at ) * vec2( ${CELL.map((v) => (v * 2 / SHEET).toFixed(6))} ) - 1.0, - dot( position, eye ) * 0.5, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform bool uShape; varying vec4 vWhat; varying vec3 vFacing;
      void main() { gl_FragColor = vec4( uShape ? vec3( normalize( vFacing ).xy * 0.5 + 0.5, min( vWhat.w, 1.0 ) ) : vWhat.xyz, 1.0 ); }`,
  });
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  models.forEach((g, i) => {
    const mesh = new THREE.InstancedMesh(g, material, VIEWS); mesh.frustumCulled = false; scene.add(mesh);
    mesh.onBeforeRender = () => { material.uniforms.uFigure.value = i; material.uniforms.uFrame.value.set(...FRAME[i < SEATED ? 0 : 1]); material.uniformsNeedUpdate = true; };
  });
  const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate };
  renderer.autoClear = true; renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false;
  for (const target of [what, shape]) { material.uniforms.uShape.value = target === shape; renderer.setRenderTarget(target); renderer.render(scene, camera); }
  renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); renderer.shadowMap.autoUpdate = was.shadows;
  for (const mesh of scene.children) mesh.dispose(); for (const g of models) g.dispose(); material.dispose();
}

const PLACE = /* glsl */`
struct Someone { vec3 world, right, toEye; vec4 frames; float part, flip, figure, own; };
Someone stand( mat4 m, vec3 eye, vec2 corner, vec3 look, float time ) {
	Someone s; float code = floor( look.r + 0.5 );
	s.figure = mod( code, 32.0 ); s.flip = mod( floor( code / 32.0 ), 2.0 ) * 2.0 - 1.0; s.own = mod( floor( look.g / 8192.0 ), 64.0 ) / 64.0;
	// Now and then somebody claps.
	if ( s.figure == ${CLAPS}.0 ) s.figure += step( 0.0, sin( time * ( 17.0 + s.own * 6.0 ) + s.own * 40.0 ) ) * step( 0.3, sin( time * 0.37 + s.own * 31.0 ) );
	vec2 to = eye.xz / max( length( eye.xz ), 1e-3 ), face = m[ 2 ].xz; s.toEye = vec3( to.x, 0.0, to.y ); s.right = vec3( to.y, 0.0, - to.x );
	float turn = atan( to.x, to.y ) - atan( face.x, face.y ); turn = ( mod( turn + 9.424778, 6.283185 ) - 3.141593 ) * s.flip;
	float view = clamp( turn / ${STEP.toFixed(6)} + 2.0, 0.0, 3.999 ), first = floor( view ); s.part = view - first;
	vec2 at = vec2( corner.x * s.flip * 0.5 + 0.5, corner.y ), cell = vec2( mod( s.figure, 2.0 ) * ${VIEWS}.0 + first, floor( s.figure * 0.5 ) );
	s.frames = vec4( cell + at, cell + vec2( 1.0, 0.0 ) + at ) * vec4( ${[...CELL, ...CELL].map((v) => (v / SHEET).toFixed(6))} );
	float sway = 0.022 * sin( time * ( 0.6 + s.own ) + s.own * 50.0 ) * corner.y;
	s.world = m[ 3 ].xyz + s.right * ( corner.x * length( m[ 0 ].xyz ) + sway ) + vec3( 0.0, corner.y * length( m[ 1 ].xyz ), 0.0 );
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
  const r = makeRandom(`people ${name}`), people = [[], []];
  const sheet = () => { const t = new THREE.WebGLRenderTarget(SHEET, SHEET, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false }); t.texture.addEventListener('dispose', () => t.dispose()); return t; };
  const what = sheet(), shape = sheet(), uniforms = { uWhat: { value: what.texture }, uShape: { value: shape.texture }, uDye: { value: DYES.map((hex) => new THREE.Color(hex)) } };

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
uniform sampler2D uWhat, uShape;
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
	vec3 shirt = vShirt; float cut = vOwn.w * 16.0, line = clamp( 1.0 - mip * 0.55, 0.0, 1.0 ) * 0.36;
	if ( cut < 0.9 ) shirt = mix( shirt, vec3( 0.5 ) - shirt * 0.4, line * step( 0.5, fract( vWithin.y * 27.0 ) ) );
	else if ( cut < 2.6 ) shirt *= 1.0 + line * ( step( 0.5, fract( vWithin.y * 31.0 ) ) + step( 0.5, fract( vWithin.x * 13.0 ) ) - 1.0 );
	else if ( cut < 5.0 ) shirt = mix( shirt, vec3( 0.55 ) - shirt * 0.5, 0.6 * smoothstep( 0.12, 0.08, abs( vWithin.x ) ) * smoothstep( 0.03, 0.02, abs( vWithin.y - 0.55 ) ) );
	diffuseColor.rgb = shirt * part.r + vSkin * part.g + vLegs * part.b + vHair * max( 0.0, 1.0 - part.r - part.g - part.b );
	diffuseColor.rgb *= mix( 0.35, 1.0, smoothstep( 0.0, 0.3, form.z ) ); diffuseColor.a = 1.0;
	vec3 face = vec3( form.xy * 2.0 - 1.0, 0.0 ); face.z = sqrt( max( 0.05, 1.0 - dot( face.xy, face.xy ) ) );
	vec3 bodyNormal = normalize( vRight * face.x * vOwn.y + vec3( 0.0, face.y, 0.0 ) + vToEye * face.z );
	crownLeaf = 0.0; crownAo = form.z * vOwn.z; float crownSunlit = vSunlit * smoothstep( 0.15, 0.75, form.z );`)
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( ( viewMatrix * vec4( bodyNormal, 0.0 ) ).xyz );\n\tvec3 nonPerturbedNormal = normal;');
  };
  material.customProgramCacheKey = () => 'crowd';

  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
  shadow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, uniforms);
    shader.vertexShader = shader.vertexShader.replace('void main() {', `uniform vec3 uSunWorld;\nvarying vec2 vPicture;\n${PLACE}\nvoid main() {`)
      .replace('#include <project_vertex>', /* glsl */`
Someone s = stand( modelMatrix * instanceMatrix, uSunWorld, position.xy, instanceColor, 0.0 );
vPicture = s.part < 0.5 ? s.frames.xy : s.frames.zw;
vec4 mvPosition = viewMatrix * vec4( s.world, 1.0 );
gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform sampler2D uWhat;\nvarying vec2 vPicture;\nvoid main() {').replace('#include <map_fragment>', 'diffuseColor.a = texture2D( uWhat, vPicture ).a;');
  };
  shadow.customProgramCacheKey = () => 'crowd-shadow';

  function add({ x, y, z, yaw, standing = false, marshal = false, shade = 1, figure = null, shirt = null, size = null }) {
    figure ??= marshal ? (r() < 0.75 ? 14 : 12) : standing ? SEATED + Math.floor(r() * (FIGURES.length - SEATED)) : Math.floor(r() * SEATED);
    if (figure === CLAPS + 1) figure = CLAPS;
    const { hair } = FIGURES[figure], hat = hair === 'cap' || hair === 'hat', orange = DYES.length - 1;
    const top = marshal ? orange : FROM.shirt + (shirt ?? choose.shirt(r)), low = marshal ? orange : FROM.legs + choose.legs(r), head = hat ? FROM.hat + (marshal ? 0 : choose.hat(r)) : FROM.hair + choose.hair(r), skin = FROM.skin + choose.skin(r);
    const own = marshal ? 0.9 : r(), flip = r() < 0.5 ? 1 : 0;
    people[standing ? 1 : 0].push({ x, y, z, yaw, size: size ?? 0.92 + r() * 0.15, look: [figure + 32 * flip + 64 * top + 4096 * low, head + 64 * skin + 8192 * Math.floor(own * 63.9), shade] });
  }

  function finish() {
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color();
    people.forEach((list, standing) => {
      const squares = new Map(), [wide, tall, low] = FRAME[standing];
      for (const p of list) { const key = `${Math.floor(p.x / SQUARE)},${Math.floor(p.z / SQUARE)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(p); }
      for (const [key, some] of squares) {
        const mesh = new THREE.InstancedMesh(quad, material, some.length);
        some.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(at.set(p.x, p.y + low * p.size, p.z), q.setFromAxisAngle(up, p.yaw), scale.set(wide / 2 * p.size, tall * p.size, wide / 2 * p.size))); mesh.setColorAt(i, colour.setRGB(...p.look)); });
        mesh.name = `${name}-${standing ? 'standing' : 'seated'}-${key}`; mesh.computeBoundingSphere();
        if (standing) { mesh.castShadow = true; mesh.customDepthMaterial = shadow; }
        parent.add(mesh);
      }
      list.length = 0;
    });
  }

  let taken = false;
  return { add, finish, show(renderer) { if (taken) return; taken = true; photograph(renderer, what, shape); }, sheets: [what, shape] };
}
