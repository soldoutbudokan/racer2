/**
 * Poles, rails and bars far away.
 *
 * Something thinner than a pixel is drawn where it happens to cross a pixel's
 * middle and nowhere else, so a flagpole up the road is a row of dashes, and
 * the dashes run along it as the car moves. Here such a thing is thickened,
 * away from its middle, until it is as wide as a pixel. Bars in the fabric
 * (city/fabric.js) carry the way out at each corner and their half width.
 */
import * as THREE from 'three';

export const thin = { uPixel: { value: 0.002 } };      // how wide a pixel is, a metre from the camera
const view = new THREE.Vector4();

/** Before a view is drawn. */
export function measurePixel(renderer, camera) {
  renderer.getCurrentViewport(view);
  thin.uPixel.value = 2 / (Math.max(1, view.w) * camera.projectionMatrix.elements[5]);
}

/** How much larger a long lens shows a thing than the driver's own view would. */
export const lensOf = (camera) => Math.max(1, camera.projectionMatrix.elements[5] * 0.6);

/** Metres to add to a radius `r` at `p` in the view. */
export const THIN_GLSL = /* glsl */`
uniform float uPixel;
float fatten( const in vec3 p, const in float r ) { return max( 0.0, uPixel * 0.56 * length( p ) - r ); }
`;

/**
 * The same for the bolt-on parts of a car, whose corners carry the way out and
 * half how thick the part is there (carModels/kit.js). A bar so thin that it
 * would be a speck even so is left out: it could only come and go.
 */
export const SWELL_GLSL = /* glsl */`
attribute vec4 swell;
vec3 swollen( const in vec3 p ) {
	float r = abs( swell.w ) * 0.0635, want = uPixel * 0.56 * length( ( modelViewMatrix * vec4( p, 1.0 ) ).xyz );
	return r > 0.0 && r < want ? p + swell.xyz * 1.4142 * ( swell.w > 0.0 && r < 0.008 && r < 0.2 * want ? - r : want - r ) : p;
}
`;

/** Let a standard material keep instanced square posts, `r` from the middle to each face, a pixel wide. */
export function keepVisible(material, r) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPixel = thin.uPixel;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 swell;\n${THIN_GLSL}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position + swell * fatten( ( modelViewMatrix * instanceMatrix * vec4( position, 1.0 ) ).xyz, ${r.toFixed(3)} );`);
  };
  material.customProgramCacheKey = () => `thin-${r}`;
  return material;
}
