import * as THREE from 'three';
import { measurePixel } from '../scenery/thin.js';
import { around } from '../carModels/lacquer.js';
import { skyline, STEEPEST } from '../skyline.js';
import { storm, wet, STORM_SKY_GLSL } from './shared.js';

/**
 * What the wet ground reflects.
 *
 * The circuits are flat, so a road point sees exactly the picture from a
 * camera mirrored under the road, and most of that picture is already on the
 * screen, higher up. So scenery is not drawn twice: once the frame holds it
 * (see `barrier` in index.js), a half-size pass follows the reflected ray of
 * each road pixel up the screen through the depth buffer until it meets
 * something. Where it leaves the picture first, what stands round that part of
 * the lap is looked up (skyline.js), and over it is the rain cloud.
 *
 * The cars are what one looks at, and the road sees parts of them that the
 * screen does not: their floors, the far side of a wheel. They are drawn once
 * more, from under the road, and join the frame only after the trace, so that
 * it finds what stands behind them.
 *
 * A last pass smears the image up and down the picture, the way a rippled film
 * spreads a reflection at a low angle: along the line of sight and hardly at
 * all across it. The road's own shader (surface.js) reads both.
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
uniform sampler2D tCars;
uniform highp sampler2D tCarsDepth;
uniform mat4 uViewProjection;
uniform vec2 uNearFar;
uniform float uSprayOn;
uniform sampler2D tSkyline;
uniform vec2 uStandLight;
uniform float uWetPlace;
uniform float uFocus;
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
	float whole = 900.0;
	if ( b.w < 1.0 ) { float k = clamp( ( a.w - 1.0 ) / max( a.w - b.w, 1e-3 ), 0.0, 1.0 ); b = mix( a, b, k ); whole *= k; }
	vec2 from = a.xy / a.w, path = b.xy / b.w - from;
	float near = 1.0 / a.w, far = 1.0 / b.w;
	// Stop at the top of the picture. A little way past its sides things are
	// taken to go on as they are at the edge: the pictures are clamped there.
	float limit = 1.0;
	if ( from.y + path.y > 1.0 ) limit = min( limit, ( 1.0 - from.y ) / path.y );
	if ( abs( from.x + path.x ) > 1.6 ) limit = min( limit, ( sign( path.x ) * 1.6 - from.x ) / path.x );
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
	// Where the frame has nothing to say: what stands on this side of this part
	// of the lap, and the cloud over it.
	float level = max( length( ray.xz ), 1e-3 ), climb = ray.y / level;
	vec4 stands = textureLod( tSkyline, vec2( atan( ray.z, ray.x ) * 0.15915494, uWetPlace ), 1.0 );
	vec3 stand = stands.rgb * stands.rgb * ( uStandLight.x + uStandLight.y );
	float top = stands.a * ${STEEPEST.toFixed(1)}, open = smoothstep( top - 0.04, top + 0.03, climb );
	vec3 sky = stormSky( ray, 0.6 ), round_ = mix( stand, sky, open ), seen = round_;
	float reach = 1.0, sprayed = 1.0;
	vec2 uvEnd = ( from + path * limit ) * 0.5 + 0.5;
	if ( hit >= 0.0 ) {
		uvEnd = ( from + path * hit ) * 0.5 + 0.5;
		// Lamps get streaks of their own on the road (surface.js); as single
		// bright pixels here they would only flicker.
		seen = min( texture2D( tScene, uvEnd ).rgb, vec3( 1.6 ) );
		reach = clamp( 1.0 - a.w * mix( near, far, hit ), 0.0, 1.0 );
		// The further past the edge, the less that is worth.
		seen = mix( seen, round_, 0.75 * smoothstep( 0.04, 0.30, max( - uvEnd.x, uvEnd.x - 1.0 ) ) );
	} else {
		// Lost sight of, or gone off the picture, before it met anything. If the
		// ray stays under the skyline, what hid it or stands at the edge there is
		// likely to go on: a wood, a street of houses, a stand with its roof cut
		// off. Asked of a stretch of the edge, so that a flag or a post that
		// touches it does not fill the road.
		vec4 found = vec4( 0.0 );
		vec2 edge = uvEnd.y > 0.99 ? vec2( 0.022, 0.0 ) : vec2( 0.0, 0.03 );
		for ( int k = - 2; k <= 2; k ++ ) {
			vec2 uv = clamp( uvEnd + edge * ( float( k ) + 0.6 * jitter - 0.3 ), vec2( 0.002 ), vec2( 0.998 ) );
			float stands = sceneAt( uv );
			if ( stands > 0.9 * uNearFar.y ) continue;
			float s = ( 1.0 / stands - near ) / ( far - near ), here = 1.0 / mix( near, far, limit );
			vec2 past = abs( from + path * max( s, limit ) ) - 1.0;
			float guess = 1.0 - smoothstep( 0.0, 1.0, max( past.x / 0.3, past.y / 0.7 ) );
			if ( s < limit ) guess *= smoothstep( 8.0, 36.0, ( limit - went ) * length( path * 0.5 / uTexel ) );
			// The ground itself is never what a road mirrors.
			float high = cameraPosition.y + ( vWorld.y + ray.y * whole * ( here - a.w ) / ( b.w - a.w ) - cameraPosition.y ) * stands / here;
			guess *= smoothstep( 0.4, 1.6, high );
			found += vec4( min( texture2D( tScene, uv ).rgb, vec3( 1.6 ) ), 1.0 ) * guess;
		}
		seen = mix( mix( stand, found.rgb / max( found.a, 1e-3 ), min( 0.35 * found.a, 1.0 ) ), sky, open );
		// Spray at the edge of the picture goes on past it, but not for ever.
		float here = max( 1.0 / mix( near, far, limit ), uFocus );
		sprayed = 1.0 - smoothstep( 1.5, 5.5, climb * ( here - a.w ) );
	}
	// The cars' own picture is this one upside down.
	vec2 low = gl_FragCoord.xy * uTexel; low.y = 1.0 - low.y;
	vec4 car = texture2D( tCars, low );
	if ( car.a > 0.004 ) {
		float z = texture2D( tCarsDepth, low ).x, away = uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
		if ( hit < 0.0 || away < 0.4 + 1.0 / mix( near, far, hit ) ) {
			seen = min( car.rgb, vec3( 1.6 ) ) + seen * ( 1.0 - car.a );
			// Through a window with nothing behind it there is only the scenery's distance.
			if ( z < 1.0 ) {
				reach = clamp( 1.0 - a.w / away, 0.0, 1.0 );
				vec4 there = uViewProjection * vec4( vWorld + ray * range * ( away / a.w - 1.0 ), 1.0 );
				uvEnd = there.xy / there.w * 0.5 + 0.5;
			}
		}
	}
	if ( uSprayOn > 0.5 ) {
		// Last frame's spray stands between the road and whatever was hit. The ray
		// goes all the way up through it, so what glows low down, by a tail lamp,
		// counts as well as what hangs in front of the far end.
		vec2 start = from * 0.5 + 0.5;
		vec4 mist = ( 0.5 * texture2D( tSpray, clamp( uvEnd, 0.0, 0.995 ) ) + 0.2 * texture2D( tSpray, clamp( mix( start, uvEnd, 0.12 ), 0.0, 0.995 ) )
			+ 0.3 * texture2D( tSpray, clamp( mix( start, uvEnd, 0.35 ), 0.0, 0.995 ) ) ) * sprayed;
		seen = seen * exp( - mist.a ) + mist.rgb * ( mist.a > 1e-3 ? ( 1.0 - exp( - mist.a ) ) / mist.a : 0.0 );
	}
	gl_FragColor = vec4( seen, max( reach, 0.004 ) );
}
`;

// Up and down the picture. A lean of the water moves what stands far off a
// long way in it and what stands close hardly at all, and never shows one
// behind the other: so each pair of points mixes over the nearer one's width.
const SMEAR = /* glsl */`
uniform sampler2D tMirror;
uniform vec2 uTexel;
uniform float uSpread;
varying vec3 vWorld;
const float AT[ 6 ] = float[ 6 ]( 0.0, 0.25, 0.56, 0.96, 1.5, 2.2 );
const float SPAN[ 6 ] = float[ 6 ]( 0.25, 0.28, 0.355, 0.47, 0.62, 0.78 );
void main() {
	vec2 uv = gl_FragCoord.xy * uTexel;
	vec4 here = texture2D( tMirror, uv );
	// Standard deviation of the smear, as a share of the picture's height.
	float sigma = max( uSpread * here.a, 0.35 * uTexel.y );
	vec4 sum = here * SPAN[ 0 ]; float total = SPAN[ 0 ];
	for ( int i = 1; i < 6; i ++ ) {
		float off = AT[ i ] * sigma, lod = max( log2( SPAN[ i ] * sigma / uTexel.y ) - 0.4, 0.0 );
		for ( int side = - 1; side < 2; side += 2 ) {
			vec4 s = textureLod( tMirror, uv + vec2( 0.0, off * float( side ) ), lod );
			if ( s.a < 0.0005 ) continue;
			float own = clamp( uSpread * s.a, 0.35 * uTexel.y, sigma ), k = off / own, weight = SPAN[ i ] * sigma / own * exp( - 0.5 * k * k );
			sum += s * weight; total += weight;
		}
	}
	sum /= total;
	gl_FragColor = vec4( sum.rgb, mix( here.a, sum.a, 0.5 ) );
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
  const under = new THREE.PerspectiveCamera(), below = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  below.depthTexture = new THREE.DepthTexture(1, 1);
  under.matrixWorldAutoUpdate = false;
  const flat = { vertexShader: VERTEX, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const trace = new THREE.ShaderMaterial({
    ...flat, name: 'mirror-trace', fragmentShader: TRACE,
    uniforms: {
      tScene: { value: null }, tDepth: { value: null }, tSpray: { value: null },
      tCars: { value: below.texture }, tCarsDepth: { value: below.depthTexture },
      uSprayOn: { value: 0 }, uTexel: { value: new THREE.Vector2() },
      uViewProjection: { value: new THREE.Matrix4() },
      uNearFar: { value: new THREE.Vector2() }, uFocus: { value: 0 }, uWetPlace: wet.uWetPlace, tSkyline: skyline, uStandLight: around.uStandLight,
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
      sharp.setSize(w, h); soft.setSize(w, h); below.setSize(w, h);
      smear.uniforms.uTexel.value.set(1 / w, 1 / h); trace.uniforms.uTexel.value.set(1 / w, 1 / h);
    },
    /**
     * The cars as the road sees them, before the frame itself is drawn. The
     * camera under the road is this one mirrored, and turned head over heels
     * to stay right-handed. It draws the same scene with all else taken out, so
     * the materials keep the lights they are set up for.
     */
    drawCars(renderer, scene, camera, cars) {
      const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = camera.matrixWorld.elements;
      under.matrixWorld.set(a, -d, g, x, -b, e, -h, -y, c, -f, i, z, 0, 0, 0, 1);
      under.matrixWorldInverse.copy(under.matrixWorld).invert();
      under.projectionMatrix.copy(camera.projectionMatrix); under.projectionMatrixInverse.copy(camera.projectionMatrixInverse); under.fov = camera.fov;
      const { children, onBeforeRender } = scene, into = renderer.getRenderTarget(), clearAlpha = renderer.getClearAlpha(), auto = renderer.autoClear;
      scene.children = children.filter((o) => o.isLight);
      for (const car of cars) scene.children.push(car.visual.root, ...car.visual.wheels);
      scene.onBeforeRender = () => measurePixel(renderer, under);
      renderer.setRenderTarget(below); renderer.setClearAlpha(0); renderer.autoClear = true;
      try { renderer.render(scene, under); } finally {
        scene.children = children; scene.onBeforeRender = onBeforeRender;
        renderer.setClearAlpha(clearAlpha); renderer.autoClear = auto; renderer.setRenderTarget(into);
      }
    },
    /** Draw both images for the frame held in `from`, then go back to it. */
    render(renderer, camera, from, spray) {
      const u = trace.uniforms;
      u.tScene.value = from.texture;
      u.tDepth.value = from.depthTexture;
      u.tSpray.value = spray ?? null;
      u.uSprayOn.value = spray ? 1 : 0;
      u.uNearFar.value.set(camera.near, camera.far); u.uFocus.value = camera.userData.focus ?? 0;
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
      sharp.dispose(); soft.dispose(); below.depthTexture.dispose(); below.dispose(); trace.dispose(); smear.dispose(); plane.dispose();
      wet.tMirror.value = wet.tMirrorSoft.value = null;
      wet.uWetScreen.value.z = 0;
    },
  };
}
