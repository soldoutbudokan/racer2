/**
 * The focus of a long lens, for the camera beside the track.
 *
 * From sixty metres off, with a lens that fills the picture with a car, only
 * the car and the road by it are sharp: the wood behind goes soft, and so does
 * the grass in front of the camera. How soft follows from the lens itself, its
 * angle, its aperture and how far off it is focused, so it changes as the
 * operator zooms.
 *
 * Worked out at half size from the finished frame and its depth: first what is
 * out of focus is taken by itself, so that nothing sharp bleeds into it, then
 * each spot is spread over a disc. The final colour pass (postfx.js) puts that
 * back wherever the full-size depth says the picture is soft.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Width of the opening for a picture as wide as a frame of film, in metres.
const APERTURE = 0.0165;
const WIDEST = 0.0050;       // the most a point spreads, as a share of the picture's width

/** uLens: near and far planes, the distance in focus, and how many pixels a far point spreads. */
export const LENS_GLSL = /* glsl */`
uniform vec4 uLens;
// How far a point spreads, in pixels each way: behind what is in focus above
// zero, in front of it below.
float softness( const in float depth ) {
	float z = uLens.x * uLens.y / ( uLens.y - depth * ( uLens.y - uLens.x ) );
	return clamp( uLens.w * ( 1.0 - uLens.z / z ), - 1.4 * uLens.w, uLens.w );
}
`;

const VERTEX = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const TAKE = /* glsl */`
uniform sampler2D tScene;
uniform highp sampler2D tDepth;
varying vec2 vUv;
${LENS_GLSL}
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ) * 2, last = textureSize( tScene, 0 ) - 1;
	vec3 sum = vec3( 0.0 ); float total = 0.0, most = 0.0, least = 0.0;
	for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 2; i ++ ) {
		ivec2 p = min( at + ivec2( i, j ), last );
		vec3 c = min( texelFetch( tScene, p, 0 ).rgb, vec3( 40.0 ) ); float s = softness( texelFetch( tDepth, p, 0 ).x );
		// A single bright pixel must not flash as it moves from one block to the next.
		float w = ( abs( s ) + 0.02 ) / ( 1.0 + max( c.r, max( c.g, c.b ) ) );
		sum += c * w; total += w; most = max( most, s ); least = min( least, s );
	}
	gl_FragColor = vec4( sum / total, most >= - least ? most : least );
}`;

// One in the middle, seven round it, fourteen round those.
const DISC = [[0, 0]];
for (const [n, r] of [[7, 0.5333], [14, 1]]) for (let i = 0; i < n; i++) DISC.push([Math.cos(i / n * 2 * Math.PI) * r, Math.sin(i / n * 2 * Math.PI) * r]);

const SPREAD = /* glsl */`
uniform sampler2D tTaken;
varying vec2 vUv;
uniform float uReach;       // pixels of this half-size picture
const vec2 DISC[ ${DISC.length} ] = vec2[ ${DISC.length} ]( ${DISC.map(([x, y]) => `vec2( ${x.toFixed(5)}, ${y.toFixed(5)} )`).join(', ')} );
void main() {
	vec2 texel = 1.0 / vec2( textureSize( tTaken, 0 ) );
	float here = texture2D( tTaken, vUv ).a * 0.5;
	vec4 behind = vec4( 0.0 ), before = vec4( 0.0 );
	for ( int i = 0; i < ${DISC.length}; i ++ ) {
		vec2 to = DISC[ i ] * uReach; float away = length( to );
		vec4 s = textureLod( tTaken, vUv + to * texel, 0.0 ); s.a *= 0.5;
		// What lies behind spreads only over what is as far off. What is in front
		// spreads over everything.
		behind += vec4( s.rgb, 1.0 ) * clamp( max( 0.0, min( here, s.a ) ) - away + 1.0, 0.0, 1.0 );
		before += vec4( s.rgb, 1.0 ) * clamp( - s.a - away + 1.0, 0.0, 1.0 ) * step( 0.3, - s.a );
	}
	float cover = min( 1.0, before.a * ${(Math.PI / DISC.length).toFixed(5)} );
	behind.rgb /= max( behind.a, 1e-4 ); before.rgb /= max( before.a, 1e-4 );
	gl_FragColor = vec4( mix( behind.a > 0.0 ? behind.rgb : before.rgb, before.rgb, cover ), cover );
}`;

/** Lays the soft picture over the sharp one. For the final pass. */
export const FOCUS_GLSL = /* glsl */`
${LENS_GLSL}
uniform sampler2D tSoft;
uniform highp sampler2D tFocusDepth;
vec3 inFocus( const in vec3 sharp, const in vec2 uv ) {
	vec4 soft = texture2D( tSoft, uv );
	float far = smoothstep( 0.35, 1.3, softness( texture2D( tFocusDepth, uv ).x ) );
	return mix( sharp, soft.rgb, max( far, soft.a ) );
}
`;

export class LongLens {
  constructor() {
    const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const make = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.uniforms = { uLens: { value: new THREE.Vector4(1, 2, 1, 0) }, tSoft: { value: null }, tFocusDepth: { value: null } };
    this.taken = target(); this.soft = target();
    this.take = make(TAKE, { tScene: { value: null }, tDepth: { value: null }, uLens: this.uniforms.uLens });
    this.spread = make(SPREAD, { tTaken: { value: this.taken.texture }, uReach: { value: 1 } });
    this.quad = new FullScreenQuad();
    this.width = 1;
  }

  setSize(width, height) {
    this.width = width;
    const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2));
    this.taken.setSize(w, h); this.soft.setSize(w, h);
  }

  /** Works out the soft picture. `focus` is metres from the camera. Returns whether there is one. */
  render(renderer, camera, focus, from) {
    const { uLens, tSoft, tFocusDepth } = this.uniforms;
    if (!(focus > 0) || !from.depthTexture) { uLens.value.w = 0; return false; }
    // Focal length in widths of the picture, and from it the spread of a far point.
    const long = camera.projectionMatrix.elements[0] / 2, wide = Math.min(WIDEST, 0.5 * APERTURE * long * long / focus) * this.width;
    uLens.value.set(camera.near, camera.far, focus, wide);
    if (wide < 0.4) { uLens.value.w = 0; return false; }
    this.take.uniforms.tScene.value = from.texture; this.take.uniforms.tDepth.value = tFocusDepth.value = from.depthTexture;
    this.spread.uniforms.uReach.value = Math.max(1, 0.7 * wide);
    renderer.setRenderTarget(this.taken); this.quad.material = this.take; this.quad.render(renderer);
    renderer.setRenderTarget(this.soft); this.quad.material = this.spread; this.quad.render(renderer);
    tSoft.value = this.soft.texture;
    return true;
  }

  dispose() { this.taken.dispose(); this.soft.dispose(); this.take.dispose(); this.spread.dispose(); this.quad.dispose(); }
}
