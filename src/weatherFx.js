import * as THREE from 'three';
import { roadCrownY } from './scenery/roadwork.js';
import { hideFromOverridePasses } from './scenery/noise.js';
import { makeRandom } from './scenery/rng.js';

/**
 * What a wet race looks like (weather.js says what it does to the tyres):
 *
 *  - a grey, lower sky, a dimmer sun and the haze pulled in;
 *  - the asphalt darker and glossy, so it picks up the sky;
 *  - puddles in the gutters and the dips off the dry line, near-mirror
 *    water that reflects the sky in them;
 *  - rain falling through the scene around each player's camera;
 *  - spray thrown up behind every car's tyres, growing with speed.
 *
 * Nothing here exists in a dry race: `setWeather('dry')` puts every material,
 * light and fog value back exactly as the circuit built it and hides the rain,
 * spray and puddles, so the dry game renders as it always did. Everything is
 * seeded (no Math.random), so wet screenshots compare between runs too.
 */

const RAIN_STREAKS = 2400;
const RAIN_HALF = 42;        // m: rain box half-width around a camera
const RAIN_HEIGHT = 28;      // m: rain box height, from just under the camera
const RAIN_FALL = 11;        // m/s: terminal speed of a raindrop
const RAIN_STREAK = 0.85;    // m: length a drop smears over one exposure
const RAIN_WIND = [1.6, 0.7];   // m/s of drift in x and z
const RAIN_LAYER = 10;       // camera layer of the first player's rain

const SPRAY_MAX = 1200;
const SPRAY_LIFE = [0.45, 0.95];   // s
const SPRAY_NEAR = [2.5, 6];       // m: fade out spray this close to a camera

// Grey overcast that replaces the circuit's afternoon for a wet race.
const WET_SKY = { zenith: 0x5c666f, mid: 0x7f8990, horizon: 0x98a1a7 };
const WET_FOG = { color: 0x98a1a7, near: 110, far: 1500 };

export function createWeatherFx(scene) {
  let weather = 'dry';
  let track = null;
  let saved = null;            // dry values, captured when the rain starts
  let puddles = null;          // { mesh, track } for the current circuit
  const rains = [];            // one rain mesh per camera
  let spray = null;            // built on the first wet race

  function lights() {
    let sun = null, hemi = null;
    scene.traverse((o) => {
      if (o.isDirectionalLight && o.castShadow && !sun) sun = o;
      if (o.isHemisphereLight && !hemi) hemi = o;
    });
    return { sun, hemi };
  }

  function wetTheWorld() {
    const { sun, hemi } = lights();
    const sky = scene.userData.sky;
    const road = track.roadMaterial;
    saved = {
      track,
      fog: scene.fog ? { color: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far } : null,
      sky: sky ? {
        zenith: sky.uniforms.uZenith.value.clone(),
        mid: sky.uniforms.uMid.value.clone(),
        horizon: sky.uniforms.uHorizon.value.clone(),
      } : null,
      sun: sun ? { light: sun, intensity: sun.intensity } : null,
      hemi: hemi ? { light: hemi, intensity: hemi.intensity, color: hemi.color.clone() } : null,
      road: road ? {
        material: road,
        color: road.color.clone(),
        roughness: road.roughness,
        envMapIntensity: road.envMapIntensity,
        normalScale: road.normalScale?.clone(),
      } : null,
    };
    if (scene.fog) {
      scene.fog.color.set(WET_FOG.color);
      scene.fog.near = Math.min(scene.fog.near, WET_FOG.near);
      scene.fog.far = Math.min(scene.fog.far, WET_FOG.far);
    }
    if (sky) {
      sky.uniforms.uZenith.value.set(WET_SKY.zenith);
      sky.uniforms.uMid.value.set(WET_SKY.mid);
      sky.uniforms.uHorizon.value.set(WET_SKY.horizon);
    }
    // Overcast: the key light is mostly gone, the sky dome does the lighting.
    if (sun) sun.intensity = saved.sun.intensity * 0.38;
    if (hemi) {
      hemi.intensity = saved.hemi.intensity * 1.15;
      hemi.color.set(0xaab5be);
    }
    // Wet asphalt: darker (water fills the voids and the albedo drops), and
    // the film of water smooths the surface into a glossy one that mirrors
    // the sky at a glancing angle. The roughness map still multiplies, so
    // the gloss stays patchy rather than plastic.
    if (road) {
      road.color.copy(saved.road.color).multiplyScalar(0.62);
      road.roughness = 0.4;
      road.envMapIntensity = 1.3;
      if (road.normalScale) road.normalScale.copy(saved.road.normalScale).multiplyScalar(0.65);
    }
  }

  function dryTheWorld() {
    if (!saved) return;
    // A circuit rebuilt in the menu already brought its own fog and sky; only
    // the values this module changed on the circuit it wetted go back.
    if (saved.track === track) {
      if (saved.fog && scene.fog) {
        scene.fog.color.copy(saved.fog.color);
        scene.fog.near = saved.fog.near;
        scene.fog.far = saved.fog.far;
      }
      const sky = scene.userData.sky;
      if (saved.sky && sky) {
        sky.uniforms.uZenith.value.copy(saved.sky.zenith);
        sky.uniforms.uMid.value.copy(saved.sky.mid);
        sky.uniforms.uHorizon.value.copy(saved.sky.horizon);
      }
    }
    if (saved.sun) saved.sun.light.intensity = saved.sun.intensity;
    if (saved.hemi) {
      saved.hemi.light.intensity = saved.hemi.intensity;
      saved.hemi.light.color.copy(saved.hemi.color);
    }
    if (saved.road) {
      const r = saved.road;
      r.material.color.copy(r.color);
      r.material.roughness = r.roughness;
      r.material.envMapIntensity = r.envMapIntensity;
      if (r.normalScale) r.material.normalScale.copy(r.normalScale);
    }
    saved = null;
  }

  /**
   * Set the race's weather on the current circuit. Called at every race
   * start (a restart included) with the menu's choice, and with 'dry' when
   * the race ends, so the menu and a dry race always see the dry circuit.
   */
  function setWeather(nextWeather, nextTrack, cameras = []) {
    const wet = nextWeather === 'wet';
    if (saved && (!wet || saved.track !== nextTrack)) dryTheWorld();
    track = nextTrack;
    weather = wet ? 'wet' : 'dry';
    if (wet && !saved) wetTheWorld();
    if (wet && (!puddles || puddles.track !== track)) {
      puddles = { mesh: buildPuddles(track), track };
      // Parented to the circuit, so a track change disposes it with the rest.
      track.group.add(puddles.mesh);
    }
    if (puddles) puddles.mesh.visible = wet && puddles.track === track;
    for (let i = 0; i < rains.length; i++) rains[i].mesh.visible = false;
    if (wet) {
      cameras.forEach((camera, i) => {
        if (!rains[i]) {
          rains[i] = createRain(RAIN_LAYER + i);
          scene.add(rains[i].mesh);
        }
        camera.layers.enable(RAIN_LAYER + i);
        rains[i].camera = camera;
        rains[i].mesh.visible = true;
        rains[i].reset(camera.position);
      });
    }
    if (wet && !spray) {
      spray = createSpray();
      scene.add(spray.points);
    }
    if (spray) {
      spray.clear();
      spray.points.visible = wet;
    }
  }

  /**
   * One frame: move the rain with each camera and throw up spray behind the
   * cars. `cars` are the race's entries ({ car }) or car.js cars.
   */
  function update(dt, cars) {
    if (weather !== 'wet') return;
    const cameras = [];
    for (const rain of rains) {
      if (!rain.mesh.visible) continue;
      rain.update(dt, rain.camera.position);
      cameras.push(rain.camera.position);
    }
    spray.update(dt, cars, cameras);
  }

  return {
    setWeather,
    update,
    get weather() { return weather; },
  };
}

// ---------------------------------------------------------------- puddles --

/**
 * Standing water on the asphalt: most of it in the gutter along the road
 * edge, where the crown drains to, and some in the dips mid-road, but never
 * on the dry line (the GT3's groove), which the cars keep clear. Each puddle
 * is an irregular blob that follows the crown, opaque in the middle and
 * feathered to nothing at its rim, in one merged mesh.
 */
function buildPuddles(track) {
  const random = makeRandom(`${track.id} puddles`);
  const frames = track.frames;
  const n = frames.length;
  const hw = track.width / 2;
  const groove = track.racingLineOffset;
  const count = Math.round(track.length / 38);
  const SEG = 18;
  const positions = [];
  const colors = [];
  const indices = [];
  for (let p = 0; p < count; p++) {
    const fi = Math.floor(random() * n);
    const f = frames[fi];
    const along = 0.7 + random() * 2.4;          // half-length (m)
    const across = Math.min(along, 0.5 + random() * 1.2);   // half-width (m)
    let lat;
    if (random() < 0.7) {
      // The gutter: hard against one edge.
      const side = random() < 0.5 ? -1 : 1;
      lat = side * (hw - across - 0.15 - random() * 0.4);
    } else {
      lat = (random() * 2 - 1) * (hw - across - 0.3);
      // Off the dry line, the cars keep it swept.
      if (groove && Math.abs(lat - groove[fi]) < across + 1.5) continue;
    }
    // Shape: a few low harmonics of the radius make a puddle, not an ellipse.
    const ph1 = random() * Math.PI * 2, ph2 = random() * Math.PI * 2;
    const a1 = 0.08 + random() * 0.1, a2 = 0.05 + random() * 0.08;
    const base = positions.length / 3;
    const cx = f.pos.x + f.left.x * lat, cz = f.pos.z + f.left.z * lat;
    const put = (u, v, alpha) => {
      // u along the track, v toward `left`; clamp to the asphalt.
      const l = Math.max(-hw + 0.05, Math.min(hw - 0.05, lat + v));
      const x = cx + f.tan.x * u + f.left.x * (l - lat);
      const z = cz + f.tan.z * u + f.left.z * (l - lat);
      // The road mesh sits 0.010 above its crown; the water 4 mm over that,
      // under the edge lines' 0.016 only where they cross (polygon offset
      // settles the rest).
      positions.push(x, (f.pos.y || 0) + roadCrownY(l, hw) + 0.014, z);
      colors.push(1, 1, 1, alpha);
    };
    put(0, 0, 0.92);
    for (let ring = 0; ring < 2; ring++) {
      const scale = ring === 0 ? 0.62 : 1;
      const alpha = ring === 0 ? 0.88 : 0;
      for (let k = 0; k < SEG; k++) {
        const t = (k / SEG) * Math.PI * 2;
        const r = 1 + a1 * Math.sin(2 * t + ph1) + a2 * Math.sin(3 * t + ph2);
        put(Math.cos(t) * along * r * scale, Math.sin(t) * across * r * scale, alpha);
      }
    }
    // Upward-facing winding (the road's own): tan × left points down, so
    // walk the rings clockwise seen from above.
    for (let k = 0; k < SEG; k++) {
      const k1 = (k + 1) % SEG;
      const i0 = base + 1 + k, i1 = base + 1 + k1;
      const o0 = base + 1 + SEG + k, o1 = base + 1 + SEG + k1;
      indices.push(base, i1, i0);
      indices.push(i0, i1, o1, i0, o1, o0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  // Near-black, near-mirror water: a dielectric, so it reflects the sky
  // strongly at the glancing angles a driver sees it from and shows the dark
  // road through it from above.
  const mat = new THREE.MeshStandardMaterial({
    color: 0x101316, roughness: 0.04, metalness: 0, envMapIntensity: 1.6,
    vertexColors: true, transparent: true, depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'puddles';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  hideFromOverridePasses(mesh);
  return mesh;
}

// ------------------------------------------------------------------- rain --

/**
 * Rain streaks in a box around one camera. The drops live in world space and
 * are wrapped into the box as the camera moves, so a car drives through the
 * rain (parallax) rather than carrying a curtain of it along. The mesh is on
 * its own camera layer, so in split screen each player sees only the rain
 * around their own camera.
 */
function createRain(layer) {
  const random = makeRandom(`rain ${layer}`);
  const drops = new Float32Array(RAIN_STREAKS * 3);
  for (let i = 0; i < RAIN_STREAKS; i++) {
    drops[i * 3] = (random() * 2 - 1) * RAIN_HALF;
    drops[i * 3 + 1] = random() * RAIN_HEIGHT;
    drops[i * 3 + 2] = (random() * 2 - 1) * RAIN_HALF;
  }
  const positions = new Float32Array(RAIN_STREAKS * 6);
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(positions, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const mat = new THREE.LineBasicMaterial({
    color: 0xc3cbd2, transparent: true, opacity: 0.3, depthWrite: false, fog: true,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.name = 'rain';
  mesh.frustumCulled = false;
  mesh.layers.set(layer);
  mesh.visible = false;
  hideFromOverridePasses(mesh);

  const wrap = (v, half) => ((((v + half) % (2 * half)) + 2 * half) % (2 * half)) - half;
  const dx = RAIN_WIND[0] / RAIN_FALL * RAIN_STREAK, dz = RAIN_WIND[1] / RAIN_FALL * RAIN_STREAK;
  // Drops are wrapped into the box on every write, so any starting point
  // is as good as the next: this just draws the first frame.
  function reset(cam) { write(cam); }
  function write(cam) {
    const floor = cam.y - 6;
    for (let i = 0; i < RAIN_STREAKS; i++) {
      const x = cam.x + wrap(drops[i * 3] - cam.x, RAIN_HALF);
      const z = cam.z + wrap(drops[i * 3 + 2] - cam.z, RAIN_HALF);
      const y = floor + drops[i * 3 + 1];
      const o = i * 6;
      positions[o] = x; positions[o + 1] = y; positions[o + 2] = z;
      positions[o + 3] = x - dx; positions[o + 4] = y + RAIN_STREAK; positions[o + 5] = z - dz;
    }
    attr.needsUpdate = true;
  }
  function update(dt, cam) {
    const fall = RAIN_FALL * dt;
    for (let i = 0; i < RAIN_STREAKS; i++) {
      drops[i * 3] += RAIN_WIND[0] * dt;
      drops[i * 3 + 2] += RAIN_WIND[1] * dt;
      let y = drops[i * 3 + 1] - fall;
      if (y < 0) y += RAIN_HEIGHT;
      drops[i * 3 + 1] = y;
    }
    write(cam);
  }
  return { mesh, reset, update, camera: null };
}

// ------------------------------------------------------------------ spray --

// A soft round sprite for the spray, built in code (no canvas, no download).
function makeSoftDot(size = 32) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, 1 - d);
      const o = (y * size + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255;
      data[o + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Spray: the water a tyre picks up and throws off its tread, a mist that
 * hangs behind the car. Emitted at each tyre's contact patch in proportion to
 * road speed (the rears more than the fronts), thrown up and back, slowed by
 * the air and settling. Faded out right in front of a camera, so a car's own
 * spray never fills its driver's screen.
 */
function createSpray() {
  const random = makeRandom('spray');
  const pos = new Float32Array(SPRAY_MAX * 3);
  const col = new Float32Array(SPRAY_MAX * 4);
  const vel = new Float32Array(SPRAY_MAX * 3);
  const age = new Float32Array(SPRAY_MAX);
  const life = new Float32Array(SPRAY_MAX);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', colAttr);
  const mat = new THREE.PointsMaterial({
    size: 1.5, sizeAttenuation: true, map: makeSoftDot(), color: 0xd3d9de,
    vertexColors: true, transparent: true, depthWrite: false, fog: true,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'spray';
  points.frustumCulled = false;
  points.visible = false;
  hideFromOverridePasses(points);

  let alive = 0;     // particles [0, alive) are live; dead ones swap to the end
  const owed = new Map();   // car → fractional particles carried to next frame

  function clear() {
    alive = 0;
    owed.clear();
    geo.setDrawRange(0, 0);
  }

  function emit(x, y, z, vx, vz, speed) {
    if (alive >= SPRAY_MAX) return;
    const i = alive++;
    pos[i * 3] = x; pos[i * 3 + 1] = y + 0.15; pos[i * 3 + 2] = z;
    // Thrown up and back off the tread: the drops leave at a fraction of the
    // car's speed (the air takes the rest) and up at a few m/s.
    const keep = 0.45 + random() * 0.25;
    vel[i * 3] = vx * keep + (random() * 2 - 1) * 1.4;
    vel[i * 3 + 1] = 1.2 + random() * 2.2 * Math.min(1, speed / 40);
    vel[i * 3 + 2] = vz * keep + (random() * 2 - 1) * 1.4;
    age[i] = 0;
    life[i] = SPRAY_LIFE[0] + random() * (SPRAY_LIFE[1] - SPRAY_LIFE[0]);
  }

  function update(dt, cars, cameras) {
    if (dt <= 0) return;
    for (const entry of cars) {
      const car = entry.car ?? entry;
      const v = car.body.velocity;
      const speed = Math.hypot(v.x, v.z);
      if (speed < 6) continue;
      // ~70 particles a second a tyre at 100 km/h, twice that at 200.
      const rate = 2.6 * speed * dt;
      const wheels = car.vehicle.wheelInfos;
      let carry = owed.get(car) ?? 0;
      for (let w = 0; w < 4; w++) {
        const wi = wheels[w];
        if (!wi.isInContact) continue;
        carry += rate * (w >= 2 ? 1 : 0.45);
        const p = wi.raycastResult.hitPointWorld;
        while (carry >= 1) {
          carry -= 1;
          emit(p.x, p.y, p.z, v.x, v.z, speed);
        }
      }
      owed.set(car, carry);
    }
    const drag = Math.exp(-2.6 * dt);
    for (let i = 0; i < alive; i++) {
      age[i] += dt;
      if (age[i] >= life[i]) {
        // Swap the last live particle into this slot.
        const j = --alive;
        if (i !== j) {
          for (let k = 0; k < 3; k++) { pos[i * 3 + k] = pos[j * 3 + k]; vel[i * 3 + k] = vel[j * 3 + k]; }
          age[i] = age[j]; life[i] = life[j];
        }
        i--;
        continue;
      }
      vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
      vel[i * 3 + 1] = vel[i * 3 + 1] * drag - 3.5 * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] = Math.max(0.05, pos[i * 3 + 1] + vel[i * 3 + 1] * dt);
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    for (let i = 0; i < alive; i++) {
      const t = age[i] / life[i];
      // Swells in, then thins out as it spreads.
      let a = 0.34 * Math.min(1, t * 6) * (1 - t);
      for (const c of cameras) {
        const d = Math.hypot(pos[i * 3] - c.x, pos[i * 3 + 1] - c.y, pos[i * 3 + 2] - c.z);
        a *= Math.min(1, Math.max(0, (d - SPRAY_NEAR[0]) / (SPRAY_NEAR[1] - SPRAY_NEAR[0])));
      }
      col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 1;
      col[i * 4 + 3] = a;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    geo.setDrawRange(0, alive);
  }

  return { points, update, clear };
}
