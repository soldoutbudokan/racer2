import * as THREE from 'three';
import { createTvCamera } from './tvCamera.js';
import { OPEN, TURNING } from './shutter.js';
import { keepsUp } from './longLens.js';

/**
 * A player's camera. Four modes, in the order the key goes through them:
 *   0 - chase (low and close behind, the car large in the picture)
 *   1 - onboard (fixed to the car, looking out over its bonnet)
 *   2 - wide (farther back and higher)
 *   3 - television (from beside the track, tvCamera.js)
 *
 * Behind the car, what is eased is the way from the car to the camera and to
 * the point it looks at: it swings out in a bend and falls back a little under
 * power. Easing the places themselves would leave the camera behind by a fixed
 * time, which at speed is a long way: at 200 km/h it stood 18 m back.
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
 * @param {number[]} onboard      where the car carries its own camera: metres above the road, and ahead of its origin
 * @param {() => object} track    the circuit being driven, for the cameras beside it
 * @param {() => object[]} cars  every car in the race, likewise
 * @param {() => boolean} wet      whether it rains
 */
export function createChaseCamera(camera, { onboard = [1.32, 0.35], chassisHeight = CAMERA_DATUM, track = null, cars = null, wet } = {}) {
  let mode = 0;
  const tv = createTvCamera(camera, cars, wet);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const currentPos = new THREE.Vector3();
  const currentLook = new THREE.Vector3();
  let initialised = false;

  const tmpQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  const lastPos = new THREE.Vector3(), lastTurn = new THREE.Quaternion(), then = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const fwd = new THREE.Vector3();

  const presets = [
    { dist: 6.2, height: 1.7, lookHeight: 1.0, fov: 62, lag: 0.18 },
    { fov: 70, lag: 0, fixed: true },
    { dist: 11.0, height: 3.0, lookHeight: 1.0, fov: 60, lag: 0.24 },
  ];

  function update(dt, body, speed) {
    if (mode === TV) { tv.update(dt, track(), body); return; }
    const p = presets[mode];
    camera.fov += (p.fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    // Build a local frame from the chassis orientation
    tmpQ.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    fwd.set(0, 0, 1).applyQuaternion(tmpQ).normalize();

    // See CAMERA_DATUM: lift by however far this car's origin sits below
    // the height the presets were tuned at.
    const lift = CAMERA_DATUM - chassisHeight;
    if (p.fixed) {
      targetPos.set(0, onboard[0] - chassisHeight, 0).addScaledVector(fwd, onboard[1]);
      targetLook.copy(targetPos).addScaledVector(fwd, 8); targetLook.y -= 0.45;
    } else {
      // A little farther off at speed (km/h).
      const fast = Math.min(1, speed / 220);
      targetPos.set(0, p.height + lift + 0.3 * fast, 0).addScaledVector(fwd, -(p.dist + 1.7 * fast));
      targetLook.set(0, p.lookHeight + lift, 0).addScaledVector(fwd, 2);
    }

    // Critically damped spring (frame-rate independent)
    const a = initialised && p.lag ? 1 - Math.exp(-dt / p.lag) : 1;
    currentPos.lerp(targetPos, a);
    currentLook.lerp(targetLook, Math.min(1, a * 1.4));

    camera.position.copy(body.position).add(currentPos);
    camera.lookAt(tmpV.copy(body.position).add(currentLook));
    camera.updateMatrixWorld();

    // Where the camera stood when the shutter opened, for the streaks (shutter.js).
    // A turn is shown less than it would be: it smears the road ahead, which a
    // driver is looking at.
    if (initialised && dt > 0) {
      const share = OPEN / dt;
      tmpV.lerpVectors(camera.position, lastPos, share); tmpQ.copy(camera.quaternion).slerp(lastTurn, Math.min(1, share * TURNING));
      then.compose(tmpV, tmpQ, one).invert().multiply(camera.matrixWorld);
      camera.userData.then = then;
      // Cars that travel along stay sharp. One that has stopped goes by like the scenery.
      tmpV.subVectors(camera.position, lastPos).divideScalar(dt);
      const pace = camera.userData.pace = tmpV.length();
      camera.userData.held = cars?.().map(({ pose, body: { velocity: v } }) => ({ position: pose.position, quaternion: pose.quaternion, keeps: keepsUp(Math.hypot(tmpV.x - v.x, tmpV.y - v.y, tmpV.z - v.z), pace) })) ?? null;
    } else camera.userData.then = null;
    lastPos.copy(camera.position); lastTurn.copy(camera.quaternion);
    initialised = true;
  }

  function setMode(to) {
    mode = to;
    initialised = false;
    tv.cut(); camera.userData.focus = 0; camera.userData.held = camera.userData.then = null;
    // Out of a long lens there is nothing to ease from.
    if (presets[mode]) camera.fov = presets[mode].fov;
  }
  const cycle = () => setMode((mode + 1) % (track ? TV + 1 : TV));

  // The ground the camera beside the track looks along, for its shadows.
  const lane = () => (mode === TV ? tv.lane() : null);

  return { update, cycle, setMode, getMode: () => mode, lane };
}
