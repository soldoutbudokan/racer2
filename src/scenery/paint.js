/**
 * Pictures worked out once on the GPU and kept: the clouds, the mountains, the
 * texture of rock. Drawing one leaves the renderer as it was found.
 */
import * as THREE from 'three';

export function canvasFor(width, height, options = {}) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false, ...options,
  });
  // Scenery is thrown away by its materials' textures.
  target.texture.addEventListener('dispose', () => target.dispose());
  return target;
}

/** For a picture of the sky: once round it, and it blurs as a pixel takes in more of it (SKY_BLUR_GLSL). */
export const SKY_PICTURE = { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true };
/** `wide`: how much sky one pixel takes in, in radians. */
export const SKY_BLUR_GLSL = /* glsl */`
#ifndef SKY_BLUR
#define SKY_BLUR
float skyBlur( const in sampler2D picture, const in float wide ) { return log2( max( wide * float( textureSize( picture, 0 ).x ) * 0.15915494, 1.0 ) ); }
#endif
`;

export function brush(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, fragmentShader,
    vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  });
}

/** Fill a target. In several bands, a slow GPU is never held by one long draw. */
export function paint(renderer, target, material, bands = 1) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), camera = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  const before = renderer.getRenderTarget(), tone = renderer.toneMapping, auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  target.scissorTest = bands > 1;
  for (let b = 0; b < bands; b++) {
    if (bands > 1) target.scissor.set(0, b * target.height / bands, target.width, target.height / bands);
    renderer.setRenderTarget(target); renderer.render(scene, camera);
  }
  renderer.setRenderTarget(before);
  renderer.toneMapping = tone; renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows;
  quad.geometry.dispose(); material.dispose();
  return target.texture;
}

// Gradient noise with its slope, and a few things made from it.
export const NOISE_GLSL = /* glsl */`
uint mixed( ivec2 c ) { uvec2 q = uvec2( c ) * uvec2( 1597334673u, 3812015801u ); uint n = ( q.x ^ q.y ) * 1597334673u; return n ^ ( n >> 15 ); }
float chance( ivec2 c ) { return float( mixed( c ) >> 8 ) / 16777216.0; }
vec2 spoke( ivec2 c ) { float a = float( mixed( c ) ) * 1.46291808e-9; return vec2( cos( a ), sin( a ) ); }
// Direct3D works out both sides of a choice, and will not build a shader that
// divides by a constant nought on either: hence the max.
ivec2 wrapped( ivec2 c, ivec2 n ) { ivec2 m = max( n, ivec2( 1 ) ); return n.x > 0 ? ( c % m + m ) % m : c; }
// Value, -0.7 to 0.7, and slope. Repeats every n units if n is given.
vec3 waves( vec2 p, ivec2 n ) {
	vec2 i = floor( p ), f = p - i;
	vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 ), du = 30.0 * f * f * ( f * ( f - 2.0 ) + 1.0 );
	ivec2 c = ivec2( i );
	vec2 a = spoke( wrapped( c, n ) ), b = spoke( wrapped( c + ivec2( 1, 0 ), n ) ), d = spoke( wrapped( c + ivec2( 0, 1 ), n ) ), e = spoke( wrapped( c + 1, n ) );
	float va = dot( a, f ), vb = dot( b, f - vec2( 1.0, 0.0 ) ), vd = dot( d, f - vec2( 0.0, 1.0 ) ), ve = dot( e, f - 1.0 ), k = va - vb - vd + ve;
	return vec3( va + u.x * ( vb - va ) + u.y * ( vd - va ) + u.x * u.y * k,
		a + u.x * ( b - a ) + u.y * ( d - a ) + u.x * u.y * ( a - b - d + e ) + du * ( u.yx * k + vec2( vb, vd ) - va ) );
}
vec3 waves( vec2 p, int n ) { return waves( p, ivec2( n ) ); }
float swells( vec2 p, int octaves ) {
	float s = 0.0, a = 0.5;
	for ( int i = 0; i < octaves; i ++ ) { s += a * waves( p, 0 ).x; p = mat2( 1.6, 1.2, - 1.2, 1.6 ) * p + 7.3; a *= 0.5; }
	return s;
}
`;
