/**
 * What stands round a place, drawn once on the six faces of a cube. The glass
 * along the street mirrors one, the water of the bay another. Alpha is left at
 * nought where the sky shows, so clouds are not baked in and a change of
 * weather only needs the drawing done again.
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';

export function makeProbe(size, far = 2400) {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  // Scenery is thrown away by its materials' textures.
  target.texture.addEventListener('dispose', () => target.dispose());
  const eye = new THREE.CubeCamera(1, far, target);
  return {
    texture: target.texture,
    /** Draw `group` as seen from `at`, without whatever else is in the scene. */
    take(renderer, group, at, hide = []) {
      const scene = group.parent, before = scene.onBeforeRender, away = [...scene.children.filter((o) => o !== group && !o.isLight), ...hide].filter((o) => o.visible);
      const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate, near: forest.uHandover.value.clone() };
      scene.onBeforeRender = () => {}; for (const o of away) o.visible = false;
      // Every tree as its picture: the models only stand round the driver.
      forest.uHandover.value.set(0.02, 0.01);
      renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
      eye.position.copy(at); eye.updateMatrixWorld(); eye.update(renderer, scene);
      renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); renderer.shadowMap.autoUpdate = was.shadows; forest.uHandover.value.copy(was.near);
      for (const o of away) o.visible = true; scene.onBeforeRender = before;
    },
  };
}
