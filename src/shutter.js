/**
 * The open shutter of a camera that travels with a car.
 *
 * While it is open the road beneath the camera goes by as much as half a metre
 * and is drawn out into streaks, a tree up the road hardly moves, and the cars,
 * which travel along, stay sharp. Without it every stone of the road stands
 * frozen in the picture, and from one picture to the next the pattern jumps by
 * nearly its own length, so that at some speeds the road seems to run backwards.
 *
 * Worked out at half size from the finished frame and its depth. Each spot looks
 * along the line that things slide on there, as far as the fastest thing nearby
 * goes, and takes from every spot on it what would have crossed it: so a post
 * passing close is smeared over what is behind it and not cut out. The final
 * colour pass (postfx.js) lays that over the sharp picture, except on a car.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DISTANCE_GLSL, placeCars } from './longLens.js';

/** Seconds the shutter is open, and how much of a turn of the camera shows. */
export const OPEN = 1 / 100, TURNING = 0.4;
const FURTHEST = 0.036;      // the most a point slides, as a share of the picture's width
const MOST_CARS = 4, TAPS = 13, TILE = 8;

/**
 * uThen: from this camera's space to its space when the shutter opened. uUp:
 * how high above the road a point in the camera's space is, as a dot product.
 * uCars: from the camera's space to each car's, and in the last corner how
 * well it keeps up with the camera, 0 to 1.
 */
const CARRIED_GLSL = /* glsl */`
uniform mat4 uCars[ ${MOST_CARS} ];
uniform vec2 uView;
uniform vec4 uUp;
// 1 on a car that travels along. The road under it goes by like any other.
float carried( const in vec2 uv, const in float z ) {
	vec4 at = vec4( ( uv * 2.0 - 1.0 ) * uView * z, - z, 1.0 );
	float most = 0.0;
	if ( dot( uUp, at ) < 0.045 ) return most;
	for ( int i = 0; i < ${MOST_CARS}; i ++ ) {
		vec4 on = uCars[ i ] * at;
		vec3 past = abs( on.xyz - vec3( 0.0, 0.30, 0.0 ) ) - vec3( 1.06, 1.05, 2.75 );
		most = max( most, on.w * ( 1.0 - smoothstep( 0.0, 0.25, max( past.x, max( past.y, past.z ) ) ) ) );
	}
	return most;
}
`;

const VERTEX = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// Colour, and in alpha how far off: below zero on a car.
const TAKE = /* glsl */`
uniform sampler2D tScene;
uniform highp sampler2D tFocusDepth;
varying vec2 vUv;
${DISTANCE_GLSL}${CARRIED_GLSL}
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ) * 2, last = textureSize( tScene, 0 ) - 1;
	vec3 sum = vec3( 0.0 ); float nearest = 1.0;
	for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 2; i ++ ) {
		ivec2 p = min( at + ivec2( i, j ), last );
		sum += min( texelFetch( tScene, p, 0 ).rgb, vec3( 40.0 ) ); nearest = min( nearest, texelFetch( tFocusDepth, p, 0 ).x );
	}
	float z = metresOff( nearest );
	gl_FragColor = vec4( sum * 0.25, carried( vUv, z ) > 0.5 ? - z : z );
}`;

// The nearest thing that stands still in and round each block of ${TILE} by ${TILE}.
const NEAREST = /* glsl */`
uniform sampler2D tTaken;
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ) * ${TILE}, last = textureSize( tTaken, 0 ) - 1; float nearest = 3e3;
	for ( int j = - 2; j < 6; j ++ ) for ( int i = - 2; i < 6; i ++ ) {
		float z = texelFetch( tTaken, clamp( at + ivec2( i, j ) * 2 + 1, ivec2( 0 ), last ), 0 ).a;
		if ( z > 0.0 ) nearest = min( nearest, z );
	}
	gl_FragColor = vec4( nearest );
}`;

const SLIDE_GLSL = /* glsl */`
uniform sampler2D tTaken, tNearest;
uniform mat4 uThen;
uniform vec2 uView, uSize;
uniform float uMost;
varying vec2 vUv;
vec2 slide( const in vec2 uv, const in float z ) {
	vec4 was = uThen * vec4( ( uv * 2.0 - 1.0 ) * uView * z, - z, 1.0 );
	return uv - ( was.xy / max( - was.z, 0.1 ) / uView * 0.5 + 0.5 );
}
`;

// After McGuire et al., A Reconstruction Filter for Plausible Motion Blur (2012).
const SWEEP = /* glsl */`
${SLIDE_GLSL}
void main() {
	vec4 here = texture2D( tTaken, vUv ); float near = texture2D( tNearest, vUv ).r, z = here.a < 0.0 ? near : here.a;
	vec2 line = slide( vUv, min( near, z ) ); float far = length( line * uSize );
	if ( far < 0.7 ) { gl_FragColor = vec4( here.rgb, 0.0 ); return; }
	line *= min( 1.0, uMost / far ); far = min( far, uMost );
	float own = clamp( length( slide( vUv, z ) * uSize ), 0.5, uMost ), total = here.a < 0.0 ? 0.0 : 1.0 / own;
	vec3 sum = here.rgb * total;
	for ( int i = 0; i < ${TAPS}; i ++ ) {
		float t = ( float( i ) + 0.5 ) / ${TAPS.toFixed(1)} - 0.5, away = 2.0 * abs( t ) * far;
		vec2 at = vUv + line * t; vec4 s = textureLod( tTaken, at, 0.0 );
		if ( s.a < 0.0 || at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 ) continue;
		float its = clamp( length( slide( at, s.a ) * uSize ), 0.5, uMost ), gap = ( s.a - z ) / ( 0.12 * min( s.a, z ) );
		float before = clamp( 1.0 - gap, 0.0, 1.0 ), behind = clamp( 1.0 + gap, 0.0, 1.0 );
		float w = before * clamp( 1.0 - away / its, 0.0, 1.0 ) + behind * clamp( 1.0 - away / own, 0.0, 1.0 )
			+ 2.0 * ( 1.0 - smoothstep( 0.95 * its, 1.05 * its, away ) ) * ( 1.0 - smoothstep( 0.95 * own, 1.05 * own, away ) );
		sum += s.rgb * w; total += w;
	}
	gl_FragColor = total > 1e-3 ? vec4( sum / total, smoothstep( 0.9, 3.0, far ) ) : vec4( here.rgb, 0.0 );
}`;

// Where things go by fastest the looks along the line are pixels apart, and a
// bright edge comes out as a flight of steps. This fills in between them.
const FILL = /* glsl */`
uniform sampler2D tSwept;
${SLIDE_GLSL}
void main() {
	vec4 own = texture2D( tSwept, vUv ); float z = texture2D( tTaken, vUv ).a, near = texture2D( tNearest, vUv ).r;
	vec2 line = slide( vUv, z < 0.0 ? near : min( near, z ) ); float far = length( line * uSize );
	gl_FragColor = own;
	if ( own.a <= 0.0 || far < ${(TAPS * 1.15).toFixed(2)} ) return;
	line *= min( 1.0, uMost / far ) / ${TAPS.toFixed(1)}; vec4 sum = vec4( 0.0 ); float total = 0.0;
	for ( int i = 0; i < 4; i ++ ) {
		vec4 s = textureLod( tSwept, vUv + line * ( float( i ) * 0.25 - 0.375 ), 0.0 );
		if ( s.a > 0.0 ) { sum += s; total += 1.0; }
	}
	if ( total > 0.0 ) gl_FragColor = sum / total;
}`;

/** Lays the streaks over the sharp picture. For the final pass, which is GLSL ES 1.0 and has the depth already. */
export const SHUTTER_GLSL = /* glsl */`
uniform sampler2D tStreaks;
uniform float uStreaks;
vec3 throughShutter( const in vec3 sharp, const in vec2 uv ) {
	vec4 s = texture2D( tStreaks, uv );
	return s.a > 0.0 ? mix( sharp, s.rgb, s.a * ( 1.0 - held( uv, metresOff( texture2D( tFocusDepth, uv ).x ) ) ) ) : sharp;
}
`;
export const shutterUniforms = () => ({ tStreaks: { value: null }, uStreaks: { value: 0 } });

export class Shutter {
  /** @param uniforms  the final pass's own (focusUniforms and shutterUniforms), which this keeps up to date */
  constructor(uniforms) {
    const target = (options) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...options });
    const make = (fragmentShader, own = {}) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: { ...uniforms, ...own }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.uniforms = uniforms;
    this.taken = target(); this.nearest = target({ format: THREE.RedFormat }); this.swept = target(); this.streaks = target();
    this.take = make(TAKE, { tScene: { value: null } });
    this.find = make(NEAREST, { tTaken: { value: this.taken.texture } });
    const along = { tTaken: { value: this.taken.texture }, tNearest: { value: this.nearest.texture }, uThen: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector2(1, 1) }, uMost: { value: 1 } };
    this.sweep = make(SWEEP, along); this.fill = make(FILL, { ...along, tSwept: { value: this.swept.texture } });
    this.quad = new FullScreenQuad();
  }

  setSize(width, height) {
    const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2)), size = this.sweep.uniforms;
    for (const each of [this.taken, this.swept, this.streaks]) each.setSize(w, h);
    this.nearest.setSize(Math.ceil(w / TILE), Math.ceil(h / TILE));
    size.uSize.value.set(w, h); size.uMost.value = FURTHEST * w;
  }

  /** Works out the streaks of the frame drawn into `from`, if the camera has moved. */
  render(renderer, camera, from) {
    const { uLens, uView, uUp, uCars, uStreaks, tStreaks, tFocusDepth } = this.uniforms, { then, held } = camera.userData;
    uStreaks.value = 0;
    if (!then || !from.depthTexture) return;
    const P = camera.projectionMatrix.elements, W = camera.matrixWorld.elements;
    uLens.value.x = camera.near; uLens.value.y = camera.far;
    uView.value.set(1 / P[0], 1 / P[5]); uUp.value.set(W[1], W[5], W[9], W[13]);
    placeCars(uCars, held, camera);
    this.sweep.uniforms.uThen.value.copy(then);
    this.take.uniforms.tScene.value = from.texture; tFocusDepth.value = from.depthTexture;
    const draw = (material, into) => { renderer.setRenderTarget(into); this.quad.material = material; this.quad.render(renderer); };
    draw(this.take, this.taken); draw(this.find, this.nearest); draw(this.sweep, this.swept); draw(this.fill, this.streaks);
    tStreaks.value = this.streaks.texture; uStreaks.value = 1;
  }

  dispose() { for (const t of [this.taken, this.nearest, this.swept, this.streaks, this.take, this.find, this.sweep, this.fill, this.quad]) t.dispose(); }
}
