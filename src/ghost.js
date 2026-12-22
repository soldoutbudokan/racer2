import * as THREE from 'three';

import { buildVisualCar } from './carModels/index.js';
import { getCarSpec } from './carSpecs.js';
import { stanceFor, WHEEL_RADIUS } from './stance.js';
import { hideFromOverridePasses } from './scenery/noise.js';

// ---- Time-trial ghost ----
// The best time-trial lap for each circuit and car is kept in localStorage as
// the chassis pose sampled every STEP_MS of lap time from the green, and is
// replayed as a see-through car on the next attempt with that pairing. Both
// laps start from the same grid slot at the same instant, so the ghost needs
// no alignment: its clock is the player's own lap clock.
//
// Storage is a little over 20 bytes a sample (three float32 for the position,
// four int16 for the orientation), base64 in JSON: about 27 KB for a 100 s lap,
// about 1 MB if all 36 pairings hold one.

const STEP_MS = 100;
const MAX_SAMPLES = Math.ceil((15 * 60 * 1000) / STEP_MS); // laps over 15 min aren't kept
const STORE_VERSION = 1;
const SECTORS = 3; // split at a third and two thirds of the lap, then the line

function storageKey(trackId, carId) {
  return `racer2.ghost.v${STORE_VERSION}.${trackId}.${carId}`;
}

// ---- Recording ----

// Resamples whatever frame times the loop delivers onto a fixed STEP_MS grid,
// interpolating between the two frames either side of each grid point.
export function createGhostRecorder() {
  const pos = new Float32Array(MAX_SAMPLES * 3);
  const quat = new Float32Array(MAX_SAMPLES * 4);
  let count = 0;
  let prevT = null;
  const prevP = new THREE.Vector3();
  const prevQ = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  let overflow = false;

  function push(p, q) {
    if (count >= MAX_SAMPLES) { overflow = true; return; }
    pos.set([p.x, p.y, p.z], count * 3);
    quat.set([q.x, q.y, q.z, q.w], count * 4);
    count++;
  }

  return {
    // `tMs` is lap time; `position` and `quaternion` the pose the car is drawn at.
    sample(tMs, position, quaternion) {
      if (prevT === null) {
        push(position, quaternion);
      } else if (tMs > prevT) {
        while (count * STEP_MS <= tMs && !overflow) {
          const a = (count * STEP_MS - prevT) / (tMs - prevT);
          _p.lerpVectors(prevP, position, a);
          _q.slerpQuaternions(prevQ, quaternion, a);
          push(_p, _q);
        }
      }
      prevT = tMs;
      prevP.copy(position);
      prevQ.copy(quaternion);
    },
    finish(lapMs, splits) {
      if (overflow || count < 2) return null;
      return {
        lapMs, splits: splits.slice(0, SECTORS - 1),
        pos: pos.slice(0, count * 3), quat: quat.slice(0, count * 4),
      };
    },
  };
}

// ---- Storage ----

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}
function fromBase64(text) {
  const s = atob(text);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

export function loadGhost(trackId, carId) {
  try {
    const raw = localStorage.getItem(storageKey(trackId, carId));
    if (!raw) return null;
    const rec = JSON.parse(raw);
    if (rec.v !== STORE_VERSION || rec.step !== STEP_MS || !(rec.n >= 2)) return null;
    const pos = new Float32Array(fromBase64(rec.pos).buffer);
    const q16 = new Int16Array(fromBase64(rec.quat).buffer);
    if (pos.length !== rec.n * 3 || q16.length !== rec.n * 4) return null;
    const quat = new Float32Array(q16.length);
    for (let i = 0; i < rec.n; i++) {
      const o = i * 4;
      const x = q16[o] / 32767, y = q16[o + 1] / 32767, z = q16[o + 2] / 32767, w = q16[o + 3] / 32767;
      const len = Math.hypot(x, y, z, w) || 1;
      quat[o] = x / len; quat[o + 1] = y / len; quat[o + 2] = z / len; quat[o + 3] = w / len;
    }
    return { lapMs: rec.lapMs, splits: rec.splits, pos, quat };
  } catch {
    return null; // Unreadable or private browsing: race without a ghost.
  }
}

export function saveGhost(trackId, carId, ghost) {
  const n = ghost.pos.length / 3;
  const q16 = new Int16Array(n * 4);
  for (let i = 0; i < q16.length; i++) q16[i] = Math.round(THREE.MathUtils.clamp(ghost.quat[i], -1, 1) * 32767);
  const rec = {
    v: STORE_VERSION, step: STEP_MS, n, lapMs: Math.round(ghost.lapMs),
    splits: ghost.splits.map((s) => (s == null ? null : Math.round(s))),
    pos: toBase64(new Uint8Array(ghost.pos.buffer, ghost.pos.byteOffset, ghost.pos.byteLength)),
    quat: toBase64(new Uint8Array(q16.buffer)),
  };
  try {
    localStorage.setItem(storageKey(trackId, carId), JSON.stringify(rec));
    return true;
  } catch {
    return false; // Storage full or unavailable: the lap still counts, it just isn't kept.
  }
}

// ---- Playback ----

const GHOST_OPACITY = 0.38;
// The ghost fades out as it closes on the player's car, so the two never
// stack into one muddy shape on the grid or when side by side.
const FADE_NEAR_M = 1.0;
const FADE_FAR_M = 4.0;

// A see-through copy of the car, posed from a stored lap. It is drawn twice:
// a depth-only pass, then the colour with an equal-depth test, so only the
// outermost skin shows (one even veil rather than every panel, seat and wheel
// well stacked through each other). It casts no shadow and stays out of the
// GTAO prepass, which would otherwise darken the road under a car that isn't
// there.
export function createGhostCar(scene, archetype, color) {
  const spec = getCarSpec(archetype);
  const stance = stanceFor(spec.cgHeight);
  const visual = buildVisualCar(archetype, color, { hubLocalY: stance.hubLocalY });
  visual.shadow.visible = false;

  // Tinted glass: clear where it faces you and denser toward the outline, with
  // just enough light from above to show the shape.
  const veil = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35),
    transparent: true, opacity: GHOST_OPACITY,
    depthWrite: false, depthFunc: THREE.LessEqualDepth,
  });
  veil.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkin, vEye;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSkin = normalMatrix * normal; vEye = - mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkin, vEye;')
      .replace('#include <map_fragment>', /* glsl */`
	vec3 skin = normalize( vSkin );
	float turned = 1.0 - abs( dot( skin, normalize( vEye ) ) );
	diffuseColor.rgb *= 0.62 + 0.38 * skin.y;
	diffuseColor.a *= 0.55 + 1.25 * turned * turned;`);
  };
  veil.customProgramCacheKey = () => 'ghost';
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true });

  // Everything hangs off one carrier posed at the chassis origin; the wheels
  // sit on it at their settled hubs and spin with the distance covered.
  const carrier = new THREE.Group();
  carrier.add(visual.root);
  const wheels = visual.wheels.map((wheel, i) => {
    wheel.position.set((i % 2 ? -1 : 1) * (spec.trackWidth ?? 1.72) / 2, stance.hubLocalY,
      (i < 2 ? 1 : -1) * spec.wheelbase / 2);
    carrier.add(wheel);
    return wheel;
  });

  const extras = [];
  carrier.traverse((o) => {
    if (!o.isMesh || o === visual.shadow) return;
    o.castShadow = false;
    o.receiveShadow = false;
    o.material = veil;
    o.renderOrder = 11;
    hideFromOverridePasses(o);
    const pre = new THREE.Mesh(o.geometry, depth);
    pre.renderOrder = 10;
    hideFromOverridePasses(pre);
    extras.push([o, pre]);
  });
  for (const [o, pre] of extras) {
    pre.position.copy(o.position); pre.quaternion.copy(o.quaternion); pre.scale.copy(o.scale);
    o.parent.add(pre);
  }
  carrier.visible = false;
  scene.add(carrier);

  let data = null;
  let travelled = null; // cumulative distance at each sample, for the wheel spin
  let drawnOnce = false;
  const axle = new THREE.Vector3(-1, 0, 0);
  const _qa = [0, 0, 0, 1];

  function setGhost(ghost) {
    data = ghost;
    travelled = null;
    if (!ghost) { carrier.visible = false; return; }
    const n = ghost.pos.length / 3;
    travelled = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const o = i * 3;
      travelled[i] = travelled[i - 1] + Math.hypot(
        ghost.pos[o] - ghost.pos[o - 3], ghost.pos[o + 1] - ghost.pos[o - 2], ghost.pos[o + 2] - ghost.pos[o - 1]);
    }
  }

  // Pose the ghost at lap time `tMs`; `playerPos` drives the close-range fade.
  function update(tMs, playerPos) {
    if (!data) return;
    const n = data.pos.length / 3;
    const f = Math.max(0, tMs) / STEP_MS;
    const i = Math.floor(f);
    if (i >= n - 1) { carrier.visible = false; return; }
    const a = f - i;
    const p = data.pos, o = i * 3;
    carrier.position.set(
      p[o] + (p[o + 3] - p[o]) * a,
      p[o + 1] + (p[o + 4] - p[o + 1]) * a,
      p[o + 2] + (p[o + 5] - p[o + 2]) * a);
    THREE.Quaternion.slerpFlat(_qa, 0, data.quat, i * 4, data.quat, i * 4 + 4, a);
    carrier.quaternion.fromArray(_qa);
    const spin = (travelled[i] + (travelled[i + 1] - travelled[i]) * a) / WHEEL_RADIUS;
    for (const w of wheels) w.quaternion.setFromAxisAngle(axle, spin);
    const d = playerPos ? carrier.position.distanceTo(playerPos) : Infinity;
    const fade = THREE.MathUtils.clamp((d - FADE_NEAR_M) / (FADE_FAR_M - FADE_NEAR_M), 0, 1);
    veil.opacity = GHOST_OPACITY * fade;
    // Drawn at least once even when faded out (as it is on the grid, sitting
    // in the player's car), so its shaders compile during the start lights
    // rather than as it pulls clear after the green.
    carrier.visible = fade > 0 || !drawnOnce;
    drawnOnce = true;
  }

  function dispose() {
    scene.remove(carrier);
    for (const [, pre] of extras) pre.parent.remove(pre);
    carrier.remove(...wheels); // wheel templates are shared; visual.dispose leaves them be
    visual.dispose();
    veil.dispose();
    depth.dispose();
  }

  return { setGhost, update, dispose, get object() { return carrier; } };
}

// Which split, if any, the car has just crossed: 1 and 2 are the sector
// boundaries at a third and two thirds of the lap (by track frame), given the
// lap fraction last frame and this one. A rescue or the line itself never
// moves the fraction more than a few frames, so a large jump is a wrap.
export function crossedSplit(prevFrac, frac, next) {
  if (next < 1 || next >= SECTORS) return false;
  const at = next / SECTORS;
  return prevFrac < at && frac >= at && frac - prevFrac < 0.1;
}

export const GHOST_SECTORS = SECTORS;
