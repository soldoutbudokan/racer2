/**
 * Distant trees: one quad each, showing a picture of the modelled tree.
 *
 * The pictures are drawn from the models themselves, once, when a circuit is
 * first shown: every species from sixteen sides, its colour and coverage in one
 * texture and the light its leaves get in another (soak.js). A quad turns to
 * face the camera, takes the left of the crown from the picture whose camera
 * stood to the left and the right from the other, and is lit as the models are,
 * so a tree keeps its shape, its place in the sun and its tint at any distance.
 *
 * The shadow map gets the same quad turned to face the sun, with the picture
 * from that side: the tree's true outline for two triangles.
 */
import * as THREE from 'three';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';
import { SPRAY_SPAN, TINT_SPAN } from './build.js';
import { forest, plantLights, FIND_CELL_GLSL, KEEP_COVERAGE_GLSL, LEAF_ALPHA_GLSL, LEAF_CELL_GLSL, SOLID, SPRAY_GLSL, SUN_ON_GLSL, SUN_SHARE_GLSL, UNPACK_GLSL } from './crownLight.js';

const VIEWS = 16, SAMPLES = 3, WIDTH = 256 * VIEWS;
const TALL = 256, SMALL = 128;                       // px: pictures of trees and of bushes
// Empty texels round each picture, so that mip levels do not mix neighbours.
const GUTTER = 16, MIPS = 4;

// Rows of pictures, each as wide as its species needs.
function layOut(species) {
  let x = 0, y = 0, row = 0;
  const strips = species.map((s) => {
    const h = (s.height < 6 ? SMALL : TALL) - 2 * GUTTER;
    const w = Math.min(WIDTH / VIEWS, Math.max(64, Math.ceil((h * 2 * s.half / s.height + 2 * GUTTER) / 32) * 32)) - 2 * GUTTER;
    return { s, w, h };
  }).sort((a, b) => b.h - a.h || b.w - a.w);
  for (const strip of strips) {
    const long = (strip.w + 2 * GUTTER) * VIEWS;
    if (x + long > WIDTH) { x = 0; y += row; row = 0; }
    Object.assign(strip, { x: x + GUTTER, y: y + GUTTER }); x += long; row = Math.max(row, strip.h + 2 * GUTTER);
  }
  return { strips, height: y + row };
}

const target = (w, h, finished) => {
  const filter = finished ? THREE.LinearFilter : THREE.NearestFilter;
  const t = new THREE.WebGLRenderTarget(w, h, {
    minFilter: finished ? THREE.LinearMipmapLinearFilter : filter, magFilter: filter,
    generateMipmaps: false, depthBuffer: !finished, stencilBuffer: false,
  });
  // Scenery is thrown away by its materials' textures.
  t.texture.addEventListener('dispose', () => t.dispose());
  return t;
};

function subject(atlas, output) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { atlas: { value: atlas }, toEye: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */`
      attribute vec4 axis, light; attribute vec3 tint; attribute vec2 corner;
      uniform vec3 toEye;
      varying vec2 vMapUv; varying vec3 vTint, vViewPosition; varying vec4 vLight;
      ${LEAF_CELL_GLSL}${SPRAY_GLSL}
      void main() {
        ${FIND_CELL_GLSL}
        vMapUv = uv; vTint = tint * ${TINT_SPAN.toFixed(1)}; vLight = light;
        vec4 mv = modelViewMatrix * vec4( position + sprayCorner( axis.xyz, corner * ${SPRAY_SPAN.toFixed(1)}, toEye ), 1.0 );
        vViewPosition = - mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D atlas;
      varying vec2 vMapUv; varying vec3 vTint, vViewPosition; varying vec4 vLight;
      ${LEAF_CELL_GLSL}${KEEP_COVERAGE_GLSL}
      void main() {
        vec4 diffuseColor = texture2D( atlas, vMapUv );
        ${LEAF_ALPHA_GLSL.replace('normalize( vViewPosition )', 'vec3( 0.0, 0.0, 1.0 )')}
        if ( diffuseColor.a < 0.5 ) discard;
        ${output}
      }`,
  });
}

// Averages the oversized picture down. Colour is weighted by coverage and
// carried into the empty texels, so edges do not blend toward black; and what
// sets a texel apart from those round it is made more of, since filtering takes
// that away again when the picture is drawn.
const reducer = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
  uniforms: { colour: { value: null }, light: { value: null }, wantLight: { value: false }, empty: { value: new THREE.Vector4() }, corner: { value: new THREE.Vector2() }, samples: { value: SAMPLES } },
  vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: /* glsl */`
    uniform sampler2D colour, light; uniform bool wantLight; uniform vec4 empty; uniform vec2 corner; uniform int samples;
    layout( location = 0 ) out vec4 result;
    void main() {
      ivec2 at = ivec2( gl_FragCoord.xy - corner ) * samples;
      vec4 sum = vec4( 0.0 ); float cover = 0.0;
      for ( int y = 0; y < samples; y ++ ) for ( int x = 0; x < samples; x ++ ) {
        vec4 c = texelFetch( colour, at + ivec2( x, y ), 0 );
        sum += ( wantLight ? texelFetch( light, at + ivec2( x, y ), 0 ) : vec4( c.rgb * c.rgb, 1.0 ) ) * c.a; cover += c.a;
      }
      vec4 mean = cover > 0.0 ? sum / cover : empty;
      if ( cover > 0.0 ) {
        vec4 around = vec4( 0.0 ); float near = 0.0; ivec2 size = textureSize( colour, 0 ) - 1;
        for ( int i = 0; i < 8; i ++ ) {
          int k = i < 4 ? i : i + 1; ivec2 beside = clamp( at + samples / 2 + samples * ivec2( k % 3 - 1, k / 3 - 1 ), ivec2( 0 ), size );
          vec4 c = texelFetch( colour, beside, 0 );
          around += ( wantLight ? texelFetch( light, beside, 0 ) : vec4( c.rgb * c.rgb, 1.0 ) ) * c.a; near += c.a;
        }
        if ( near > 3.0 ) mean = max( mean * 0.4, mean + 0.55 * ( mean - around / near ) );
      }
      result = wantLight ? mean : vec4( sqrt( mean.rgb ), cover / float( samples * samples ) );
    }`,
});

// Stands the quad on the tree's root, facing `eye` (a direction from it), and
// finds the picture taken from nearest that side.
const PLACE_GLSL = /* glsl */`
#define SPECIES %SPECIES%
uniform vec4 uStrip[ SPECIES ]; uniform vec4 uBody[ SPECIES ]; uniform float uFoot[ SPECIES ]; uniform vec2 uSheet;
${UNPACK_GLSL}
struct Placed { vec3 world, right, up, toEye; float turn, halfWidth, tall, foot; vec4 strip, body; vec2 at; };
Placed placeTree( mat4 tree, vec3 eye, vec3 corner, float kind ) {
	Placed p;
	p.strip = uStrip[ int( kind + 0.5 ) ]; p.body = uBody[ int( kind + 0.5 ) ]; p.foot = uFoot[ int( kind + 0.5 ) ];
	p.halfWidth = length( tree[ 0 ].xyz ); p.tall = length( tree[ 1 ].xyz );
	p.up = tree[ 1 ].xyz / p.tall;
	vec2 flatEye = eye.xz / max( length( eye.xz ), 1e-3 );
	p.toEye = vec3( flatEye.x, 0.0, flatEye.y );
	p.right = normalize( cross( p.up, p.toEye ) );
	// Seen from well above, lean back to keep facing the eye.
	vec3 look = normalize( eye );
	float above = smoothstep( 0.45, 0.9, look.y );
	vec3 rise = normalize( p.up - look * dot( p.up, look ) * above );
	p.turn = mod( ( atan( flatEye.x, flatEye.y ) - atan( tree[ 2 ].x, tree[ 2 ].z ) ) / 6.2831853 * ${VIEWS}.0, ${VIEWS}.0 );
	p.at = vec2( corner.x * 0.5 + 0.5, corner.y );
	p.world = tree[ 3 ].xyz + p.right * corner.x * p.halfWidth + ( rise * corner.y + p.up * above * 0.4 ) * p.tall;
	return p;
}
vec2 pictureUv( Placed p, float view ) {
	float next = p.strip.z + ${2 * GUTTER}.0 / uSheet.x;
	return p.strip.xy + p.at * p.strip.zw + vec2( mod( view, ${VIEWS}.0 ) * next, 0.0 );
}
`;

export function makePictures(species, atlas) {
  const { strips, height } = layOut(species);
  const colour = target(WIDTH, height, true), light = target(WIDTH / 2, height / 2, true);
  const layout = {
    uStrip: { value: species.map((s) => { const { x, y, w, h } = strips.find((t) => t.s === s); return new THREE.Vector4(x / WIDTH, y / height, w / WIDTH, h / height); }) },
    // The crown's centre and radii, and how much it narrows toward the top; or
    // below nought, that it is all wood (-1) or all leaf (-2).
    uBody: { value: species.map((s) => new THREE.Vector4(s.body.y / s.height, s.body.rx / s.half, s.body.ry / s.height, s.body.all ? (s.body.all === 'wood' ? -1 : -2) : s.body.cone ?? 0)) },
    // Where its lowest leaves are.
    uFoot: { value: species.map((s) => (s.body.foot ?? 0) / s.height) },
    uColour: { value: colour.texture }, uLight: { value: light.texture }, uSheet: { value: new THREE.Vector2(WIDTH, height) },
  };
  const place = PLACE_GLSL.replace('%SPECIES%', species.length);

  // Drawn twice, like the models: what fills a pixel, and the fringe (crownLight.js, SOLID).
  const makeMaterial = (fringe) => {
    // shadowSide: the quad facing the sun is seen from its front.
    const material = new THREE.MeshLambertMaterial({ alphaTest: fringe ? 0 : 0.5, shadowSide: THREE.DoubleSide, transparent: fringe, depthWrite: !fringe });
    material.pictureColour = colour.texture; material.pictureLight = light.texture;      // for disposal
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, forest, layout);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', /* glsl */`
uniform vec2 uHandover;
varying vec4 vFrames, vSpot; varying vec3 vSun, vTint, vBody; varying vec2 vPlace, vSlide;
${place}${SUN_ON_GLSL}${VERTEX_SHADE_GLSL}
void main() {`)
        .replace('#include <color_vertex>', 'vColor = vec3( 1.0 );\nvTint = treeTint( instanceColor );')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
        .replace('#include <project_vertex>', /* glsl */`
mat4 tree = modelMatrix * instanceMatrix;
vec3 eye = cameraPosition - tree[ 3 ].xyz;
Placed p = placeTree( tree, eye - tree[ 1 ].xyz * 0.5, position, treeSpecies( instanceColor ) );
float view = floor( p.turn ), part = p.turn - view;
vFrames = vec4( pictureUv( p, view ), pictureUv( p, view + 1.0 ) );
// How far the front of the crown has turned since each picture was taken.
vSlide = sin( vec2( part, part - 1.0 ) * ${(Math.PI * 2 / VIEWS).toFixed(6)} ) * 0.5 * p.strip.z * p.body.y;
// Where on the crown this is, 1 at its sides, and where the sun stands to it.
vPlace = vec2( position.x / p.body.y, ( position.y - p.body.x ) / p.body.z );
vSun = vec3( sunBearing( tree ), uSunHigh );
vBody = vec3( treeCrowd( instanceColor ), p.body.w, p.foot );
vec2 swap = uHandover * handoverShare( p.tall );
vSpot = vec4( part, smoothstep( swap.x - swap.y, swap.x, length( eye.xz ) ), position.y, shadeAt( tree[ 3 ].xyz + p.up * p.tall * mix( 0.12, 0.92, position.y ) ) );
vec4 mvPosition = viewMatrix * vec4( p.world, 1.0 );
gl_Position = vSpot.y > 0.0 ? projectionMatrix * mvPosition : vec4( 2.0, 2.0, 2.0, 1.0 );`);
      shader.fragmentShader = plantLights(shader.fragmentShader)
        .replace('void main() {', /* glsl */`
uniform sampler2D uColour, uLight; uniform vec2 uSheet; uniform vec3 uSoaked;
varying vec4 vFrames, vSpot; varying vec3 vSun, vTint, vBody; varying vec2 vPlace, vSlide;
${KEEP_COVERAGE_GLSL}${SUN_SHARE_GLSL}${UNPACK_GLSL}
void main() {`)
        .replace('#include <map_fragment>', /* glsl */`
	float mip = min( mipOf( vFrames.xy * uSheet ), ${MIPS}.0 );
	// Turn both pictures the rest of the way, as if painted on the front of
	// the crown, so that they agree where they meet. The outline stays put.
	float cone = max( vBody.y, 0.0 ), girth = max( 0.03, 1.0 - cone * vSpot.z );
	vec2 across = vPlace * vec2( 1.0 / girth, 1.0 - cone );
	// (What stands below the crown, the trunk, is in the middle and not on it.)
	float front = max( 0.0, 1.0 - dot( across, across ) ) * girth * smoothstep( - 0.01, 0.04, vSpot.z - vBody.z );
	// A picture is stretched on the side it was not taken from, so each gives
	// way to the other there: the seam crosses the crown as the tree turns.
	float turned = smoothstep( 0.36, 0.64, vSpot.x + 0.36 * clamp( across.x, - 1.0, 1.0 ) );
	vec2 at = vFrames.xy + vec2( front * vSlide.x, 0.0 ), next = vFrames.zw + vec2( front * vSlide.y, 0.0 );
	vec4 a = textureLod( uColour, at, mip ), b = textureLod( uColour, next, mip );
	// Leaf by leaf, the thin parts first: were the two mixed, a branch that is
	// on one of them only would be a ghost.
	float going = 1.2 * turned, coming = 1.2 - going;
	a.a *= smoothstep( going - 0.15, going + 0.05, a.a ); b.a *= smoothstep( coming - 0.15, coming + 0.05, b.a );
	float cover = min( 1.0, max( a.a, b.a ) * ( 1.0 + mip * 0.2 ) );
	bool solid = cover >= mix( 1.01, ${SOLID.toFixed(2)}, vSpot.y );
	cover *= vSpot.y;
	${fringe ? 'if ( solid || cover < 0.04 ) discard;' : 'if ( ! solid ) discard;'}
	float share = b.a * turned / max( a.a * ( 1.0 - turned ) + b.a * turned, 1e-3 );
	vec3 painted = 1.025 * mix( a.rgb, b.rgb, share );             // small leaves lose a little light in the shrinking
	vec4 given = mix( textureLod( uLight, at, mip - 1.0 ), textureLod( uLight, next, mip - 1.0 ), share );
	// Bark is the redder of the two.
	leafKind = vBody.y > - 0.5 ? smoothstep( -0.015, 0.02, painted.g - painted.r ) : step( vBody.y, - 1.5 );
	diffuseColor = vec4( painted * painted * mix( vec3( 1.0 ), vTint, 0.35 + 0.65 * leafKind ) * uSoaked, cover );
	float crowded = crowdShade( vBody.x, vSpot.z );
	leafSun = sunShare( given, vSun.xy, vSun.z ) * crowded * vSpot.w;
	leafSky = given.w * mix( 1.0, crowded, 0.7 );`)
        .replace('#include <alphatest_fragment>', '');
    };
    material.customProgramCacheKey = () => `tree-picture-${species.length}-${fringe}`;
    return material;
  };
  const material = makeMaterial(false), fringe = makeMaterial(true);

  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
  shadow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, layout);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `uniform vec3 uSunWorld;\nvarying vec2 vPicture;\n${place}\nvoid main() {`)
      .replace('#include <project_vertex>', /* glsl */`
Placed p = placeTree( modelMatrix * instanceMatrix, uSunWorld, position, treeSpecies( instanceColor ) );
vPicture = pictureUv( p, floor( p.turn + 0.5 ) );
vec4 mvPosition = viewMatrix * vec4( p.world, 1.0 );
gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D uColour;\nvarying vec2 vPicture;\nvoid main() {')
      .replace('#include <map_fragment>', 'diffuseColor.a = texture2D( uColour, vPicture ).a;');
  };
  shadow.customProgramCacheKey = () => `tree-shadow-${species.length}`;

  // The quad runs corner to corner of the tree's box, so its bounds are the
  // tree's own: what clears vegetation out of buildings measures them.
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, 1, 1, 1, 1, -1, 1, -1], 3));
  quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);

  let drawn = false;
  function draw(renderer) {
    if (drawn) return;
    drawn = true;
    const px = TALL * SAMPLES, rough = target(px, px, false), roughLight = target(px, px, false);
    const paint = subject(atlas, 'gl_FragColor = vec4( sqrt( clamp( diffuseColor.rgb * vTint, 0.0, 1.0 ) ), 1.0 );');
    const measure = subject(atlas, 'gl_FragColor = vLight;');
    const reduce = reducer(), u = reduce.uniforms;
    u.colour.value = rough.texture; u.light.value = roughLight.texture;
    const scene = new THREE.Scene(), mesh = new THREE.Mesh(undefined, paint), page = new THREE.Scene(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), reduce);
    const camera = new THREE.OrthographicCamera(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    mesh.frustumCulled = sheet.frustumCulled = false; scene.add(mesh); page.add(sheet);
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate };
    renderer.autoClear = false; renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false;
    strips.forEach(({ s, x, y, w, h }, n) => {
      mesh.geometry = s.geometry;
      const own = s.geometry.getAttribute('tint'), tint = [0, 1, 2].map((c) => { let sum = 0; for (let i = c; i < own.array.length; i += 4) sum += own.array[i]; return sum / own.count / 255 * TINT_SPAN; });
      // Metres of margin that go with the gutter.
      const mx = s.half * 2 * GUTTER / w, my = s.height * GUTTER / h, W = w + 2 * GUTTER, H = h + 2 * GUTTER;
      for (const t of [rough, roughLight]) { t.viewport.set(0, 0, W * SAMPLES, H * SAMPLES); t.scissor.copy(t.viewport); }
      Object.assign(camera, { left: -s.half - mx, right: s.half + mx, bottom: -my, top: s.height + my, near: 0, far: s.half * 6 }); camera.updateProjectionMatrix();
      for (let k = 0; k < VIEWS; k++) {
        const angle = k / VIEWS * Math.PI * 2, last = n === strips.length - 1 && k === VIEWS - 1;
        camera.position.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(s.half * 3); camera.lookAt(0, 0, 0);
        for (const [subjectMaterial, to] of [[paint, rough], [measure, roughLight]]) {
          subjectMaterial.uniforms.toEye.value.set(Math.sin(angle), 0, Math.cos(angle));
          mesh.material = subjectMaterial; renderer.setRenderTarget(to); renderer.clear(); renderer.render(scene, camera);
        }
        for (const [wantLight, to, shrink] of [[false, colour, 1], [true, light, 2]]) {
          to.viewport.set((x - GUTTER + k * W) / shrink, (y - GUTTER) / shrink, W / shrink, H / shrink); to.scissor.copy(to.viewport); to.scissorTest = true;
          to.texture.generateMipmaps = last;
          u.corner.value.set(to.viewport.x, to.viewport.y); u.samples.value = SAMPLES * shrink;
          u.wantLight.value = wantLight; u.empty.value.set(...(wantLight ? [0.4, 0.5, 0.5, 0.6] : [tint[0] * 0.1, tint[1] * 0.16, tint[2] * 0.05, 0]));
          renderer.setRenderTarget(to); renderer.render(page, flat);
        }
      }
    });
    renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); renderer.shadowMap.autoUpdate = was.shadows;
    for (const t of [rough, roughLight, paint, measure, reduce, sheet.geometry]) t.dispose();
  }
  return { quad, material, fringe, shadow, draw, colour, light };
}
