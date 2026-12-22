import * as THREE from 'three';
import { createTvCamera } from './tvCamera.js';

/**
 * A player's camera. Four modes, in the order the key goes through them:
 *   0 - chase (behind & above, lag for speed feel)
 *   1 - hood (close-to-bumper view)
 *   2 - cinematic (wider, slightly orbital)
 *   3 - television (from beside the track, tvCamera.js)
 *
 * Smoothing uses critically-damped springs for both position and look-at.
 */
// The presets were tuned when every chassis origin rode 0.677 m above the
// road (the stance before 2026-10-18: tyre radius 0.36, the suspension
// anchor 0.05 m below the origin and a 0.32 m spring less its 53 mm static
// compression). Origins now sit at each
// car's centre-of-mass height, so the camera adds back the difference and
// frames every car from the same height over the road.
export const CAMERA_DATUM = 0.677;
export const TV = 3;

/**
 * @param {() => object} track    the circuit being driven, for the cameras beside it
 * @param {() => object[]} poses  where every car is drawn, likewise
 */
export function createChaseCamera(camera, { hoodForward = 0.25, chassisHeight = CAMERA_DATUM, track = null, poses = null } = {}) {
  let mode = 0;
  const tv = createTvCamera(camera, poses);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const currentPos = new THREE.Vector3();
  const currentLook = new THREE.Vector3();
  let initialised = false;

  const tmpQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const presets = [
    { dist: 7.2,  height: 2.7, lookHeight: 1.0, fov: 62, lag: 0.18 },
    { dist: 0.0,  height: 1.05, lookHeight: 1.05, fov: 72, lag: 0.04, hood: true },
    { dist: 10.0, height: 4.0, lookHeight: 1.2, fov: 56, lag: 0.32 },
  ];

  function update(dt, body, speed) {
    if (mode === TV) { tv.update(dt, track(), body); return; }
    const p = presets[mode];
    camera.fov += (p.fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    // Build a local frame from the chassis orientation
    tmpQ.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    fwd.set(0, 0, 1).applyQuaternion(tmpQ).normalize();
    right.crossVectors(up, fwd).normalize();

    // See CAMERA_DATUM: lift by however far this car's origin sits below
    // the height the presets were tuned at.
    const lift = CAMERA_DATUM - chassisHeight;
    if (p.hood) {
      // Hood: sit on the chassis, look forward
      targetPos.set(body.position.x, body.position.y + p.height + lift, body.position.z)
        .add(fwd.clone().multiplyScalar(hoodForward));
      targetLook.copy(targetPos).add(fwd.clone().multiplyScalar(8));
    } else {
      // Chase: distance grows slightly with speed (cinematic dolly-zoom feel)
      const dynDist = p.dist + Math.min(2.5, speed * 0.04);
      const dynHeight = p.height + lift + Math.min(0.8, speed * 0.012);
      targetPos.copy(body.position)
        .add(fwd.clone().multiplyScalar(-dynDist))
        .add(up.clone().multiplyScalar(dynHeight));
      targetLook.copy(body.position)
        .add(fwd.clone().multiplyScalar(2.0))
        .add(up.clone().multiplyScalar(p.lookHeight + lift));
    }

    if (!initialised) {
      currentPos.copy(targetPos);
      currentLook.copy(targetLook);
      initialised = true;
    }
    // Critically damped spring (frame-rate independent)
    const a = 1 - Math.exp(-dt / Math.max(0.001, p.lag));
    currentPos.lerp(targetPos, a);
    currentLook.lerp(targetLook, Math.min(1, a * 1.4));

    camera.position.copy(currentPos);
    camera.lookAt(currentLook);
  }

  function setMode(to) {
    mode = to;
    initialised = false;
    tv.cut(); camera.userData.focus = 0; camera.userData.held = null;
    // Out of a long lens there is nothing to ease from.
    if (presets[mode]) camera.fov = presets[mode].fov;
  }
  const cycle = () => setMode((mode + 1) % (track ? TV + 1 : TV));

  // The ground the camera beside the track looks along, for its shadows.
  const lane = () => (mode === TV ? tv.lane() : null);

  return { update, cycle, setMode, getMode: () => mode, lane };
}
