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
