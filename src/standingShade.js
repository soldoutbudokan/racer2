/**
 * Shade that stands still.
 *
 * The shadow map that moves with the car (scene.js) covers the road just ahead
 * of it. Trees, stands, barriers and buttes throw theirs everywhere, and those
 * do not move: so each circuit is drawn once from the sun's side, and the
 * picture kept. A point is in the shade if something stands on the ray from it
 * to the sun, which is one place in that picture; what is stored there is how
 * much of the light is stopped before it meets the ground, and how high up. It
 * is a picture and not a depth map, so it has mip levels: shade on ground half
 * a kilometre off is filtered like any other texture, and neither crawls nor
 * sparkles.
 *
 * The same picture says how much sky the ground loses to what stands on it:
 * under a bush, along the foot of a wall. In flat light, or with the sun at
 * your back, that is all that ties a thing to the ground.
 *
 * Under a cloud the light comes from the whole sky, and the shade of a thing is
 * as soft as the thing is tall. Then the picture does all of it, read through
 * its coarse levels, and the moving shadow map is not drawn: what a car loses
 * of the sky is in the patch under it (carModels/contactShadow.js).
 *
 * It reaches the materials as the shadow map of a second light that gives no
 * light, so three hands it to every lit shader in the scene and none of them
 * needs to know. That light's shadow radius says whether the sky is overcast.
 */
import * as THREE from 'three';
import { SUN_DIR } from './sun.js';
import { brush, canvasFor, paint } from './scenery/paint.js';
import { eachStanding, standIn } from './scenery/standIns.js';

const MOST = 2048;          // texels along the longer side
const MARGIN = 110;         // m of ground beyond the circuit that is covered
const TOP = 128;            // m, the height stored as 1

/** The rectangle the picture covers, in the plane the light sees: m along `right` and `rise`. */
function extentOf(line, sun) {
  const right = new THREE.Vector3(0, 1, 0).cross(sun).normalize(), rise = new THREE.Vector3().crossVectors(sun, right).normalize();
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const { pos } of line) { const a = pos.x * right.x + pos.z * right.z, b = pos.x * rise.x + pos.z * rise.z; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  // Ground foreshortens along the light, so the margin does too.
  return { right, rise, a0: a0 - MARGIN, a1: a1 + MARGIN, b0: b0 - MARGIN * sun.y, b1: b1 + MARGIN * sun.y };
}

/** Whether a place is in the picture. What stands beyond it has to know its own shade. */
export function shadeCovers(frames, sun = SUN_DIR) {
  const { right, rise, a0, a1, b0, b1 } = extentOf(frames, sun);
  return (x, y, z) => { const a = x * right.x + z * right.z, b = x * rise.x + y * rise.y + z * rise.z; return a > a0 && a < a1 && b > b0 && b < b1; };
}

const SHADE_GLSL = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
	float footShade = 0.0;
	// The share of the sun that what stands still lets through. at: place in the
	// picture, and height above the ground.
	float standingShade( const in sampler2D picture, const in vec3 at ) {
		vec3 seen = texture2D( picture, at.xy ).rgb; vec2 rim = min( at.xy, 1.0 - at.xy );
		seen *= smoothstep( 0.0, 0.02, min( rim.x, rim.y ) );
		float y = max( at.z, 0.0 ) * ${TOP.toFixed(1)}, top = seen.g / max( seen.r, 1e-3 ), clear = mix( 0.12, 0.8, smoothstep( 0.0, 0.7, y ) );
		footShade = seen.b * ( 1.0 - smoothstep( 0.2, 0.7, y ) );
		// Whatever is no higher than the point itself is its own surface.
		return ( 1.0 - seen.r * smoothstep( y + clear, y + clear * 2.0, top * top * ${TOP.toFixed(1)} ) ) * ( 1.0 - 0.45 * footShade );
	}
	// A level of the picture without the squares: a cubic spline in four taps.
	vec3 spread( const in sampler2D picture, const in vec2 at, const in float level ) {
		vec2 size = vec2( textureSize( picture, int( level ) ) ), p = at * size - 0.5, f = fract( p ), q = 1.0 - f; p -= f;
		vec2 w1 = 2.0 / 3.0 - f * f * ( 1.0 - 0.5 * f ), w3 = f * f * f / 6.0, g = q * q * q / 6.0 + w1;
		vec2 a = ( p - 0.5 + w1 / g ) / size, b = ( p + 1.5 + w3 / ( 1.0 - g ) ) / size;
		return mix( mix( textureLod( picture, b, level ), textureLod( picture, vec2( a.x, b.y ), level ), g.x ),
			mix( textureLod( picture, vec2( b.x, a.y ), level ), textureLod( picture, a, level ), g.x ), g.y ).rgb;
	}
	float cloudReach( const in sampler2D picture, const in vec3 at ) {
		vec2 rim = min( at.xy, 1.0 - at.xy ); float inside = smoothstep( 0.0, 0.02, min( rim.x, rim.y ) ), y = max( at.z, 0.0 ) * ${TOP.toFixed(1)};
		// Trees and stands from eight-metre texels; walls, tents and boards from one-metre ones.
		vec3 wide = spread( picture, at.xy, 4.0 ), close = texture2D( picture, at.xy, 1.0 ).rgb;
		float tall = wide.g / max( wide.r, 1e-3 ), low = close.g / max( close.r, 1e-3 ), clear = mix( 0.12, 0.8, smoothstep( 0.0, 0.7, y ) );
		tall *= tall * ${TOP.toFixed(1)}; low *= low * ${TOP.toFixed(1)};
		footShade = inside * close.b * ( 1.0 - smoothstep( 0.2, 0.7, y ) );
		float shut = max( wide.r * smoothstep( 2.0, 5.0, tall ) * smoothstep( y + 1.0, y + 4.0, tall ),
			close.r * smoothstep( y + clear, y + clear * 2.0, low ) * ( 1.0 - smoothstep( 2.0, 5.0, low ) ) );
		return ( 1.0 - inside * shut ) * ( 1.0 - 0.45 * footShade );
	}
	float sunReach() {
		if ( directionalLightShadows[ 1 ].shadowRadius > 0.5 ) return cloudReach( directionalShadowMap[ 1 ], vDirectionalShadowCoord[ 1 ].xyz );
		float standing = standingShade( directionalShadowMap[ 1 ], vDirectionalShadowCoord[ 1 ].xyz );
		vec2 off = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0;
		float share = smoothstep( 0.86, 0.98, max( off.x, off.y ) );
		if ( share >= 1.0 ) return standing;
		return mix( getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ), standing, share );
	}
#endif
`;

/**
 * The same for a vertex shader: whether a tree's root or its top stands in the
 * shade of something taller. Read a few texels wide, for a crown is. Goes
 * after three's shadowmap_pars_vertex, whose matrices it uses.
 */
export const VERTEX_SHADE_GLSL = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
	uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
	float shadeAt( const in vec3 world ) {
		vec3 at = ( directionalShadowMatrix[ 1 ] * vec4( world, 1.0 ) ).xyz; vec2 rim = min( at.xy, 1.0 - at.xy );
		vec2 seen = textureLod( directionalShadowMap[ 1 ], at.xy, 1.6 ).rg;
		float top = seen.g / max( seen.r, 1e-3 ); top *= top * ${TOP.toFixed(1)};
		return 1.0 - seen.r * smoothstep( world.y + 1.0, world.y + 3.0, top ) * smoothstep( 0.0, 0.02, min( rim.x, rim.y ) );
	}
#else
	float shadeAt( const in vec3 world ) { return 1.0; }
#endif
`;

const chunk = THREE.ShaderChunk;
if (!chunk.shadowmap_pars_fragment.includes('sunReach')) {
  chunk.shadowmap_pars_fragment += SHADE_GLSL;
  const from = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
  const at = chunk.lights_fragment_begin.indexOf(from), end = chunk.lights_fragment_begin.indexOf('\n', at);
  chunk.lights_fragment_begin = (chunk.lights_fragment_begin.slice(0, at)
    + `#if NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color *= receiveShadow ? sunReach() : 1.0;
		#else
		${chunk.lights_fragment_begin.slice(at, end)}
		#endif` + chunk.lights_fragment_begin.slice(end))
    // The second light only carries the picture.
    .replace('\t\tdirectionalLight = directionalLights[ i ];', '\t\t#if UNROLLED_LOOP_INDEX != 1 || NUM_DIR_LIGHT_SHADOWS < 2\n\t\tdirectionalLight = directionalLights[ i ];')
    .replace(/(RE_Direct\( directLight[^\n]*\n)(\s*\}\s*#pragma unroll_loop_end\s*#endif\s*#if \( NUM_RECT)/, '$1\t\t#endif\n$2');
  chunk.aomap_fragment += /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( RE_IndirectDiffuse )
	reflectedLight.indirectDiffuse *= 1.0 - footShade;
	reflectedLight.indirectSpecular *= 1.0 - 0.6 * footShade;
#endif
`;
}

// From the depth the casters were drawn at: how much is covered, and the root
// of the height it is covered at, both averaged over a square of four.
const REDUCE = /* glsl */`
#include <packing>
uniform sampler2D tDepth, tFoot; uniform ivec2 uCorner; uniform vec4 uHeight;    // y = x + v * y - depth * z
layout( location = 0 ) out vec4 result;
void main() {
	ivec2 at = ( ivec2( gl_FragCoord.xy ) - uCorner ) * 2; vec2 sum = vec2( 0.0 );
	for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 2; i ++ ) {
		float d = unpackRGBAToDepth( texelFetch( tDepth, at + ivec2( i, j ), 0 ) );
		if ( d > 0.9999 ) continue;
		float v = ( gl_FragCoord.y - 0.5 + ( float( j ) + 0.5 ) * 0.5 ) / uHeight.w, y = uHeight.x + v * uHeight.y - d * uHeight.z;
		sum += vec2( 1.0, sqrt( clamp( y / ${TOP.toFixed(1)}, 0.0, 1.0 ) ) );
	}
	// Sky is lost softly: a little round each foot as well as under it.
	vec2 texel = 1.0 / vec2( textureSize( tFoot, 0 ) ), here = gl_FragCoord.xy * texel; float foot = 0.0;
	for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ ) foot += texture( tFoot, here + vec2( i, j ) * texel * 1.6 ).r * ( 2.0 - abs( float( i ) ) ) * ( 2.0 - abs( float( j ) ) ) / 16.0;
	result = vec4( sum * 0.25, foot, 1.0 );
}
`;

// Everything pressed flat, straight down, onto the same picture: how close to
// the ground it hangs. Trees are pictures on a card, so they get a round patch.
const PLAN = /* glsl */`
uniform vec4 uAcross, uUp;
varying float vDark; varying vec2 vPatch;
void main() {
	#ifdef PATCH
		mat4 at = modelMatrix * instanceMatrix; vec4 world = at[ 3 ]; float wide = length( at[ 0 ].xyz ), tall = length( at[ 1 ].xyz );
		world.xz += position.xz * max( wide, 0.45 ); vPatch = position.xz; vDark = mix( 0.62, 0.32, smoothstep( 2.0, 7.0, tall ) );
	#else
		#ifdef USE_INSTANCING
			vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
		#else
			vec4 world = modelMatrix * vec4( position, 1.0 );
		#endif
		vPatch = vec2( 0.0 ); vDark = world.y;
	#endif
	gl_Position = vec4( dot( uAcross.xyz, world.xyz ) + uAcross.w, dot( uUp.xyz, world.xyz ) + uUp.w, 0.0, 0.5 ) * 2.0 - vec4( 1.0, 1.0, 0.0, 0.0 );
}
`;
const plan = (patch, uniforms) => new THREE.ShaderMaterial({
  uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false, defines: patch ? { PATCH: 1 } : {}, vertexShader: PLAN,
  transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  fragmentShader: patch
    ? 'varying float vDark; varying vec2 vPatch;\nvoid main() { gl_FragColor = vec4( vDark * ( 1.0 - smoothstep( 0.35, 1.0, length( vPatch ) ) ), 0.0, 0.0, 1.0 ); }'
    : 'varying float vDark;\nvoid main() { gl_FragColor = vec4( 0.8 * ( 1.0 - smoothstep( 0.2, 2.4, vDark ) ), 0.0, 0.0, 1.0 ); }',
});

export function createStandingShade(scene) {
  const light = new THREE.DirectionalLight(0x000000, 0), { shadow } = light;
  light.name = 'standing-shade'; light.castShadow = true;
  shadow.autoUpdate = shadow.needsUpdate = false; shadow.bias = shadow.normalBias = shadow.radius = 0;
  scene.add(light);
  const sun = new THREE.Vector3(0, 1, 0);
  let group = null, line = null, stale = false;

  function drop() { shadow.map?.texture.dispose(); shadow.map = null; }

  // Stand-ins for everything that casts: the same geometry, drawn with what
  // three would draw its shadow with.
  function casters(across, up) {
    const flat = new THREE.Scene(), uniforms = { uAcross: { value: across }, uUp: { value: up } }, print = plan(false, uniforms), patch = plan(true, uniforms);
    const square = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const stand = new THREE.Scene(), solid = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), made = [solid, print, patch, square], cut = new Map();
    const cutOut = (m) => {
      if (!cut.has(m)) { const c = solid.clone(); c.map = m.map; c.alphaMap = m.alphaMap; c.alphaTest = m.alphaTest; cut.set(m, c); made.push(c); }
      return cut.get(m);
    };
    eachStanding(group, (o, material, card, cutout) => {
      stand.add(standIn(o, o.geometry, o.customDepthMaterial ?? (cutout ? cutOut(material) : solid)));
      if (card || !cutout) flat.add(standIn(o, card ? square : o.geometry, card ? patch : print, false));
    });
    return { stand, flat, free() { for (const m of made) m.dispose(); } };
  }

  function draw(renderer) {
    drop();
    let { right, rise, a0, a1, b0, b1 } = extentOf(line, sun);
    const texel = Math.max(a1 - a0, (b1 - b0) / sun.y) / MOST, W = Math.ceil((a1 - a0) / texel / 32) * 32, H = Math.ceil((b1 - b0) / sun.y / texel / 32) * 32;
    const A = W * texel, B = H * texel * sun.y;
    a1 = a0 + A; b1 = b0 + B;

    const far = A + B / sun.y + 900, camera = new THREE.OrthographicCamera(-A / 2, A / 2, B / 2, -B / 2, 1, far), middle = new THREE.Vector3().addScaledVector(right, (a0 + a1) / 2).addScaledVector(rise, (b0 + b1) / 2);
    camera.position.copy(middle).addScaledVector(sun, far / 2);
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, rise, sun));
    camera.updateMatrixWorld();

    const map = canvasFor(W, H, { minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), foot = canvasFor(W, H, { format: THREE.RedFormat });
    const rough = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, stencilBuffer: false });
    const { stand, flat, free } = casters(new THREE.Vector4(right.x / A, 0, right.z / A, -a0 / A), new THREE.Vector4(rise.x / B, 0, rise.z / B, -b0 / B));
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate };
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(foot); renderer.render(flat, camera);
    renderer.setClearColor(0xffffff, 1);
    // Twice as fine as the picture, a quarter of it at a time.
    const height = new THREE.Vector4(camera.position.y - B / 2 * rise.y - sun.y, B * rise.y, (far - 1) * sun.y, H);
    for (let k = 0; k < 4; k++) {
      const i = k % 2, j = k >> 1;
      camera.setViewOffset(W * 2, H * 2, i * W, (1 - j) * H, W, H);
      renderer.setRenderTarget(rough); renderer.render(stand, camera);
      map.viewport.set(i * W / 2, j * H / 2, W / 2, H / 2); map.texture.generateMipmaps = k === 3;
      paint(renderer, map, brush(REDUCE, { tDepth: { value: rough.texture }, tFoot: { value: foot.texture }, uCorner: { value: new THREE.Vector2(i * W / 2, j * H / 2) }, uHeight: { value: height } }));
    }
    renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); renderer.shadowMap.autoUpdate = was.shadows;
    rough.dispose(); foot.dispose(); free();

    shadow.map = map; shadow.mapSize.set(W, H);
    shadow.matrix.set(right.x / A, right.y / A, right.z / A, -a0 / A, rise.x / B, rise.y / B, rise.z / B, -b0 / B, 0, 1 / TOP, 0, 0, 0, 0, 0, 1);
  }

  return {
    light,
    /** Which way the sun is now. */
    aim(direction) { if (direction.distanceToSquared(sun) > 1e-8) { sun.copy(direction).normalize(); stale = true; } },
    /** Light from the whole sky, or from the sun. */
    overcast(on) { shadow.radius = on ? 1 : 0; },
    /** A new circuit: everything standing on it, and its centreline. */
    fit(on, frames) { group = on; line = frames; stale = true; },
    clear() { group = line = null; drop(); },
    /** Before a view is drawn. Does nothing unless the sun or the circuit has changed. */
    show(renderer) { if (!stale || !group) return; stale = false; draw(renderer); },
  };
}
