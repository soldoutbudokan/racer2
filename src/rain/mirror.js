import * as THREE from 'three';
import { storm, wet, STORM_SKY_GLSL } from './shared.js';

/**
 * What the wet ground reflects.
 *
 * The circuits are flat, so a road point sees exactly the picture from a
 * camera mirrored under the road, and nearly everything in that picture is
 * already on the screen, higher up. So nothing is drawn twice: once the frame
 * holds everything except the wet ground (see `barrier`), a half-size pass
 * follows the reflected ray of each road pixel up the screen through the depth
 * buffer until it meets something, and falls back on the rain cloud where it
 * meets nothing. A second pass smears that up and down the picture, the way a
 * rippled film spreads a reflection at a low angle: along the line of sight
 * and hardly at all across it. The road's own shader (surface.js) reads both.
 *
 * alpha carries the reach: 0 where the thing reflected stands on the road
 * right here, toward 1 as it gets far away. Near things smear less.
 */
export const MAX_LAMPS = 14;

const VERTEX = /* glsl */`
varying vec3 vWorld;
void main() {
	vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
	gl_Position = projectionMatrix * viewMatrix * vec4( vWorld, 1.0 );
}
`;

const TRACE = /* glsl */`
uniform sampler2D tScene;
uniform highp sampler2D tDepth;
uniform sampler2D tSpray;
uniform mat4 uViewProjection;
uniform vec2 uTexel;
uniform float uSprayOn;
uniform vec4 uLampAt[ ${MAX_LAMPS} ];
uniform vec4 uLampGlow[ ${MAX_LAMPS} ];
uniform int uLampCount;
varying vec3 vWorld;
${STORM_SKY_GLSL}

float dither( const in vec2 p ) {
	return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
}
float sceneAt( const in vec2 uv ) { return texture2D( tDepth, uv ).x * 2.0 - 1.0; }

void main() {
	vec3 view = vWorld - cameraPosition;
	float range = length( view );
	view /= range;
	vec3 ray = vec3( view.x, - view.y, view.z );

	// A straight line in the world is a straight line on the screen, and
	// 1/w and depth run evenly along it: so step along the screen.
	vec4 a = uViewProjection * vec4( vWorld, 1.0 );
	vec4 b = uViewProjection * vec4( vWorld + ray * 900.0, 1.0 );
	// Looking down steeply, the ray comes back past the camera: stop short.
	if ( b.w < 1.0 ) b = mix( a, b, clamp( ( a.w - 1.0 ) / max( a.w - b.w, 1e-3 ), 0.0, 1.0 ) );
	vec3 from = a.xyz / a.w, to = b.xyz / b.w;
	vec3 path = to - from;
	// Stop at the edge of the picture.
	float limit = 1.0;
	if ( to.y > 1.0 ) limit = min( limit, ( 1.0 - from.y ) / path.y );
	if ( abs( to.x ) > 1.0 ) limit = min( limit, ( sign( to.x ) - from.x ) / path.x );
	limit = clamp( limit, 0.0, 1.0 );

	const int STEPS = 30;
	float jitter = dither( gl_FragCoord.xy );
	float done = 0.0, hit = - 1.0;
	float last = from.z;
	for ( int i = 0; i < STEPS; i ++ ) {
		float t = ( float( i ) + 0.15 + 0.85 * jitter ) / float( STEPS );
		float s = limit * t * ( 0.35 + 0.65 * t );
		vec3 at = from + path * s;
		float scene = sceneAt( at.xy * 0.5 + 0.5 );
		// Something stands between the last step and this one. Things nearer
		// than the last step are in front of the ray, not on it.
		if ( scene < at.z && scene > last - 0.00002 ) { hit = s; break; }
		done = s;
		last = at.z;
	}
	vec3 sky = stormSky( ray, 0.6 );
	vec3 seen = sky;
	float reach = 1.0;
	vec2 uvEnd = ( from.xy + path.xy * limit ) * 0.5 + 0.5;
	if ( hit >= 0.0 ) {
		for ( int i = 0; i < 4; i ++ ) {
			float mid = 0.5 * ( done + hit );
			vec3 at = from + path * mid;
			if ( sceneAt( at.xy * 0.5 + 0.5 ) < at.z ) hit = mid; else done = mid;
		}
		uvEnd = ( from.xy + path.xy * hit ) * 0.5 + 0.5;
		// Lamps get their own streaks below; as single bright pixels here they
		// would only flicker.
		seen = min( texture2D( tScene, uvEnd ).rgb, vec3( 1.6 ) );
		float w = 1.0 / mix( 1.0 / a.w, 1.0 / b.w, hit );
		reach = clamp( 1.0 - a.w / w, 0.0, 1.0 );
		// Tall things run off the top of the picture: hand over to the sky.
		seen = mix( seen, sky, smoothstep( 0.93, 1.0, uvEnd.y ) );
	}
	if ( uSprayOn > 0.5 ) {
		// Last frame's spray stands between the road and whatever was hit.
		vec4 mist = texture2D( tSpray, clamp( uvEnd, 0.0, 0.995 ) );
		seen = mix( mist.rgb / max( mist.a, 1e-4 ), seen, exp( - mist.a ) );
	}

	// Lamps: the highlight of a small light on a rippled film. The ripples'
	// slopes are spread evenly about level; seen at a low angle that spread
	// reaches a long way toward the eye and hardly at all to the sides, which
	// is what draws a lamp out into a tall streak.
	vec3 toEye = - view;
	for ( int i = 0; i < ${MAX_LAMPS}; i ++ ) {
		if ( i >= uLampCount ) break;
		vec3 toLamp = uLampAt[ i ].xyz - vWorld;
		float d2 = dot( toLamp, toLamp ), d = sqrt( d2 );
		vec3 halfway = toLamp / d + toEye;
		vec2 slope = halfway.xz / max( halfway.y, 1e-4 );
		vec2 fwd = normalize( toEye.xz + 1e-5 );
		float along = dot( slope, fwd );
		// A lamp has a width; so does its streak.
		float across = dot( slope, vec2( fwd.y, - fwd.x ) );
		float side = uLampAt[ i ].w * ( 1.0 / d + 1.0 / range ) / max( halfway.y, 1e-4 );
		across = max( abs( across ) - side, 0.0 );
		float lobe = exp( - along * along / ( 2.0 * 0.0022 ) - across * across / ( 2.0 * 0.0010 ) );
		seen += uLampGlow[ i ].rgb * lobe / ( 1.0 + 0.004 * d2 );
	}
	gl_FragColor = vec4( seen, max( reach, 0.004 ) );
}
`;

// Weighted along the vertical, over a width that grows with the reach.
const SMEAR = /* glsl */`
uniform sampler2D tMirror;
uniform vec2 uTexel;
uniform float uSpread;
varying vec3 vWorld;
void main() {
	vec2 uv = gl_FragCoord.xy * uTexel;
	vec4 here = texture2D( tMirror, uv );
	// Standard deviation of the smear, as a share of the picture's height.
	float reach = here.a;
	float sigma = uSpread * reach;
	float gap = max( sigma * 0.5, uTexel.y );
	float lod = max( log2( gap / uTexel.y ) - 0.5, 0.0 );
	vec4 sum = here * 0.0;
	float total = 0.0;
	for ( int i = - 5; i <= 5; i ++ ) {
		float k = float( i ) * 0.5;
		vec4 s = textureLod( tMirror, uv + vec2( 0.0, float( i ) * gap ), lod );
		float weight = exp( - 0.5 * k * k ) * step( 0.0005, s.a );
		sum += s * weight;
		total += weight;
	}
	sum /= max( total, 1e-4 );
	gl_FragColor = vec4( sum.rgb, mix( reach, sum.a, 0.5 ) );
}
`;

function target(mipmaps) {
  return new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: mipmaps,
    minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
}

export function createMirror(lamps) {
  const sharp = target(true), soft = target(false);
  const flat = { vertexShader: VERTEX, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const trace = new THREE.ShaderMaterial({
    ...flat, name: 'mirror-trace', fragmentShader: TRACE,
    uniforms: {
      tScene: { value: null }, tDepth: { value: null }, tSpray: { value: null },
      uSprayOn: { value: 0 },
      uViewProjection: { value: new THREE.Matrix4() },
      uTexel: { value: new THREE.Vector2() },
      uLampAt: lamps.uLampAt, uLampGlow: lamps.uLampGlow, uLampCount: lamps.uLampCount,
      ...storm,
    },
  });
  const smear = new THREE.ShaderMaterial({
    ...flat, name: 'mirror-smear', fragmentShader: SMEAR,
    uniforms: { tMirror: { value: sharp.texture }, uTexel: trace.uniforms.uTexel, uSpread: { value: 0.02 } },
  });
  // The ground is one flat plane, so its mirror image is worked out for all of
  // it at once, whatever is laid on it.
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(plane, trace);
  ground.scale.setScalar(5000);
  ground.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(ground);

  return {
    setSize(width, height) {
      const w = Math.max(1, Math.round(width / 2)), h = Math.max(1, Math.round(height / 2));
      sharp.setSize(w, h); soft.setSize(w, h);
      trace.uniforms.uTexel.value.set(1 / w, 1 / h);
    },
    /** Draw both images for the frame held in `from`, then go back to it. */
    render(renderer, camera, from, spray) {
      const u = trace.uniforms;
      u.tScene.value = from.texture;
      u.tDepth.value = from.depthTexture;
      u.tSpray.value = spray ?? null;
      u.uSprayOn.value = spray ? 1 : 0;
      u.uViewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const P = camera.projectionMatrix.elements;
      wet.uWetFocal.value.set(P[0] / 2, P[5] / 2);
      smear.uniforms.uSpread.value = 0.022 * P[5] / 2 * 2;
      ground.position.set(camera.position.x, 0, camera.position.z);
      const clearAlpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      for (const [material, into] of [[trace, sharp], [smear, soft]]) {
        ground.material = material;
        renderer.setRenderTarget(into);
        renderer.clear(true, false, false);
        renderer.render(scene, camera);
      }
      renderer.setClearAlpha(clearAlpha);
      renderer.setRenderTarget(from);
      wet.tMirror.value = sharp.texture;
      wet.tMirrorSoft.value = soft.texture;
      wet.uWetScreen.value.set(1 / from.width, 1 / from.height, 1, 0);
    },
    dispose() {
      sharp.dispose(); soft.dispose(); trace.dispose(); smear.dispose(); plane.dispose();
      wet.tMirror.value = wet.tMirrorSoft.value = null;
      wet.uWetScreen.value.z = 0;
    },
  };
}
