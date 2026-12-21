import * as THREE from 'three';

/** Toward the sun on a dry afternoon. The rain has light of its own. */
const ELEVATION = 23, AZIMUTH = 128;
export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(
  1, THREE.MathUtils.degToRad(90 - ELEVATION), THREE.MathUtils.degToRad(AZIMUTH));
