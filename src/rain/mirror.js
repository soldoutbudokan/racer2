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
const VERTEX = /* glsl */`
varying vec3 vWorld;
void main() {
	vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
	gl_Position = projectionMatrix * viewMatrix * vec4( vWorld, 1.0 );
}
`;

const TRACE = /* glsl */`
#define STRIDE 5.0      // pixels of the mirror image
uniform vec2 uTexel;
uniform sampler2D tScene;
uniform highp sampler2D tDepth;
uniform sampler2D tSpray;
uniform mat4 uViewProjection;
uniform vec2 uNearFar;
uniform float uSprayOn;
varying vec3 vWorld;
${STORM_SKY_GLSL}

float dither( const in vec2 p ) {
	return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
}
// Distance along the view of what the frame shows at a point of the screen.
float sceneAt( const in vec2 uv ) {
	float z = texture2D( tDepth, uv ).x;
	return uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
}

void main() {
	vec3 view = vWorld - cameraPosition;
	float range = length( view );
	view /= range;
	vec3 ray = vec3( view.x, - view.y, view.z );

	// A straight line in the world is a straight line on the screen, and one
	// over the distance runs evenly along it: so step along the screen.
	vec4 a = uViewProjection * vec4( vWorld, 1.0 );
	vec4 b = uViewProjection * vec4( vWorld + ray * 900.0, 1.0 );
	// Looking down steeply, the ray comes back past the camera: stop short.
	if ( b.w < 1.0 ) b = mix( a, b, clamp( ( a.w - 1.0 ) / max( a.w - b.w, 1e-3 ), 0.0, 1.0 ) );
	vec2 from = a.xy / a.w, path = b.xy / b.w - from;
	float near = 1.0 / a.w, far = 1.0 / b.w;
	// Stop at the edge of the picture.
	float limit = 1.0;
	if ( from.y + path.y > 1.0 ) limit = min( limit, ( 1.0 - from.y ) / path.y );
	if ( abs( from.x + path.x ) > 1.0 ) limit = min( limit, ( sign( path.x ) - from.x ) / path.x );
	limit = clamp( limit, 0.0, 1.0 );

	// How far behind a surface the ray may already be and still count as having
	// met it. A tyre bulges out over the road it stands on, so without this
	// there would be a bright gap where the two touch.
	float thick = 0.30 + 0.015 * a.w;
	// Steps of a few pixels, so the edge of a roof or a rail is not stepped over.
	float pixels = limit * length( path * 0.5 / uTexel );
	int steps = int( clamp( pixels / STRIDE, 12.0, 96.0 ) );
	float jitter = dither( gl_FragCoord.xy );
	float done = 0.0, hit = - 1.0, was = 0.0, last = a.w, went = limit;
	for ( int i = 0; i < steps; i ++ ) {
		float t = ( float( i ) + 0.35 + 0.65 * jitter ) / float( steps );
		float s = limit * t * ( 0.55 + 0.45 * t );
		float along = 1.0 / mix( near, far, s ), behind = along - sceneAt( ( from + path * s ) * 0.5 + 0.5 );
		if ( behind > 0.0 ) {
			if ( was <= 0.0 ) {
				// Between the last step and this one the ray went out of sight. Close in
				// on where: if it met a surface it is just behind it there, and if it
				// only passed behind something nearer it is well behind, and goes on.
				float before = done, after = s, gap = behind;
				for ( int k = 0; k < 6; k ++ ) {
					float mid = 0.5 * ( before + after ), m = 1.0 / mix( near, far, mid ) - sceneAt( ( from + path * mid ) * 0.5 + 0.5 );
					if ( m > 0.0 ) { after = mid; gap = m; } else before = mid;
				}
				if ( gap < thick + 1.0 / mix( near, far, after ) - 1.0 / mix( near, far, before ) ) { hit = after; break; }
				went = after;
			}
			// Out from behind one thing and straight into the next.
			if ( behind < along - last + thick ) { hit = s; break; }
		}
		done = s;
		was = behind;
		last = along;
	}
	vec3 sky = stormSky( ray, 0.6 );
	vec3 seen = sky;
	float reach = 1.0;
	vec2 uvEnd = ( from + path * limit ) * 0.5 + 0.5;
	if ( hit >= 0.0 ) {
		uvEnd = ( from + path * hit ) * 0.5 + 0.5;
		// Lamps get streaks of their own on the road (surface.js); as single
		// bright pixels here they would only flicker.
		seen = min( texture2D( tScene, uvEnd ).rgb, vec3( 1.6 ) );
		reach = clamp( 1.0 - a.w * mix( near, far, hit ), 0.0, 1.0 );
	} else {
		// Lost sight of, or gone off the picture, before it met anything. What
		// hid it or stands at the edge there is likely to go on: a wood, a street
		// of houses, a stand with its roof cut off. The further on it would have
		// had to go to meet that, the likelier the sky; and behind a mere beam
		// or a post there is nothing but sky.
		float stands = sceneAt( uvEnd );
		if ( stands < 0.9 * uNearFar.y ) {
			float s = ( 1.0 / stands - near ) / ( far - near );
			vec2 past = abs( from + path * max( s, limit ) ) - 1.0;
			float guess = 1.0 - smoothstep( 0.0, 0.7, max( past.x, past.y ) );
			if ( s < limit ) guess *= smoothstep( 8.0, 36.0, ( limit - went ) * length( path * 0.5 / uTexel ) );
			seen = mix( sky, min( texture2D( tScene, uvEnd ).rgb, vec3( 1.6 ) ), guess );
		}
	}
	if ( uSprayOn > 0.5 ) {
		// Last frame's spray stands between the road and whatever was hit.
		vec4 mist = texture2D( tSpray, clamp( uvEnd, 0.0, 0.995 ) );
		seen = seen * exp( - mist.a ) + mist.rgb * ( mist.a > 1e-3 ? ( 1.0 - exp( - mist.a ) ) / mist.a : 0.0 );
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

export function createMirror() {
  const sharp = target(true), soft = target(false);
  const flat = { vertexShader: VERTEX, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const trace = new THREE.ShaderMaterial({
    ...flat, name: 'mirror-trace', fragmentShader: TRACE,
    uniforms: {
      tScene: { value: null }, tDepth: { value: null }, tSpray: { value: null },
      uSprayOn: { value: 0 }, uTexel: { value: new THREE.Vector2() },
      uViewProjection: { value: new THREE.Matrix4() },
      uNearFar: { value: new THREE.Vector2() },
      ...storm,
    },
  });
  const smear = new THREE.ShaderMaterial({
    ...flat, name: 'mirror-smear', fragmentShader: SMEAR,
    uniforms: { tMirror: { value: sharp.texture }, uTexel: { value: new THREE.Vector2() }, uSpread: { value: 0.02 } },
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
      smear.uniforms.uTexel.value.set(1 / w, 1 / h); trace.uniforms.uTexel.value.set(1 / w, 1 / h);
    },
    /** Draw both images for the frame held in `from`, then go back to it. */
    render(renderer, camera, from, spray) {
      const u = trace.uniforms;
      u.tScene.value = from.texture;
      u.tDepth.value = from.depthTexture;
      u.tSpray.value = spray ?? null;
      u.uSprayOn.value = spray ? 1 : 0;
      u.uNearFar.value.set(camera.near, camera.far);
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
