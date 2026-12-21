// Wet races in Node: the weather choice leaves a dry car untouched, takes
// grip away in the wet through the real vehicle dynamics, and the AI still
// laps a wet circuit cleanly at a slower pace. Only canvas drawing is stubbed.
// Run: node scripts/weather-test.mjs [track-id]   (default: gp)
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createPhysicsWorld } from '../src/physics.js';
import { CAR_SPECS, getDrivingLimits } from '../src/carSpecs.js';
import { TRACKS } from '../src/tracks.js';
import { createAIDriver } from '../src/ai.js';
import { idealLineFor } from '../src/idealLine.js';
import { wheelSurfaces, nearestFrameIndex } from '../src/surfaces.js';
import {
  WEATHERS, DEFAULT_WEATHER, WET_GRIP, WET_BRAKE, normaliseWeather, specForWeather, ghostCarKey,
} from '../src/weather.js';

const context = new Proxy({}, {
  get(_target, key) {
    if (key === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
    if (key === 'getImageData') return (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
    if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (key === 'measureText') return () => ({ width: 10 });
    return () => {};
  },
  set() { return true; },
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
const { createCar } = await import('../src/car.js');
const { createTrack } = await import('../src/track.js');
const DT = 1 / 120;

// ---- The choice and the specs ----
assert.deepEqual(WEATHERS, ['dry', 'wet']);
assert.equal(DEFAULT_WEATHER, 'dry', 'races are dry unless the menu says otherwise');
assert.equal(normaliseWeather(null), 'dry');
assert.equal(normaliseWeather('snow'), 'dry');
assert.equal(normaliseWeather('wet'), 'wet');
for (const spec of Object.values(CAR_SPECS)) {
  assert.equal(specForWeather(spec), spec, `${spec.id}: no weather is the dry spec itself`);
  assert.equal(specForWeather(spec, 'dry'), spec, `${spec.id}: dry is the very same spec`);
  const wet = specForWeather(spec, 'wet');
  assert.equal(specForWeather(spec, 'wet'), wet, `${spec.id}: one wet spec per car`);
  assert.equal(specForWeather(wet, 'wet'), wet, `${spec.id}: wetting twice changes nothing`);
  assert.ok(Object.isFrozen(wet) && Object.isFrozen(wet.mu), `${spec.id}: wet spec is immutable`);
  assert.equal(wet.id, spec.id);
  assert.equal(wet.dry, spec);
  for (const surface of Object.keys(spec.mu)) {
    assert.ok(Math.abs(wet.mu[surface] - spec.mu[surface] * WET_GRIP[surface]) < 1e-12,
      `${spec.id}: wet ${surface} grip is the dry grip times ${WET_GRIP[surface]}`);
    assert.ok(wet.mu[surface] < spec.mu[surface], `${spec.id}: less grip on wet ${surface}`);
  }
  for (const key of ['brakeFront', 'brakeRear']) {
    assert.ok(Math.abs(wet[key] - spec[key] * WET_BRAKE) < 1e-12, `${spec.id}: ${key} clamp follows the wet road`);
  }
  for (const key of Object.keys(spec)) {
    if (!['mu', 'brakeFront', 'brakeRear'].includes(key)) {
      assert.equal(wet[key], spec[key], `${spec.id}: wet changes only grip and braking (${key})`);
    }
  }
  const dryLimits = getDrivingLimits(spec, 1), wetLimits = getDrivingLimits(wet, 1);
  assert.ok(wetLimits.cornerSpeed(1 / 60) < dryLimits.cornerSpeed(1 / 60), `${spec.id}: slower corners planned in the wet`);
  assert.ok(wetLimits.brakeAt(30) < dryLimits.brakeAt(30), `${spec.id}: gentler braking planned in the wet`);
}
assert.equal(ghostCarKey('gt'), 'gt', 'dry ghosts keep their storage key');
assert.equal(ghostCarKey('gt', 'dry'), 'gt');
assert.equal(ghostCarKey('gt', 'wet'), 'gt.wet', 'wet laps keep a ghost of their own');

// ---- The real car on a flat road: braking and traction ----
const COAST = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const ROAD = ['road', 'road', 'road', 'road'];
function flatRoad(options) {
  const { world, materials } = createPhysicsWorld();
  const ground = new CANNON.Body({ mass: 0, material: materials.groundMat });
  ground.addShape(new CANNON.Plane());
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
  const car = createCar(world, materials, options);
  const step = (ctrl) => { car.applyControls(ctrl, DT, ROAD); world.step(DT); };
  car.reset({ x: 0, y: 0.8, z: 0 });
  for (let i = 0; i < 120; i++) step(COAST);
  return { car, step };
}
function stopping(options) {
  const { car, step } = flatRoad(options);
  car.body.velocity.z = 100 / 3.6;
  const start = car.body.position.clone();
  let i = 0;
  for (; i < 10 / DT && Math.hypot(car.body.velocity.x, car.body.velocity.z) > 0.3; i++) step({ ...COAST, brake: 1 });
  assert.ok(i < 10 / DT, 'the car stops');
  return car.body.position.distanceTo(start);
}
function zeroTo100(options) {
  const { car, step } = flatRoad(options);
  for (let i = 1; i <= 20 / DT; i++) {
    step({ ...COAST, throttle: 1 });
    if (Math.hypot(car.body.velocity.x, car.body.velocity.z) * 3.6 >= 100) return i * DT;
  }
  return Infinity;
}
const rows = [];
for (const spec of Object.values(CAR_SPECS)) {
  const plain = stopping({ archetype: spec.id });
  const dry = stopping({ archetype: spec.id, spec: specForWeather(spec, 'dry') });
  const wet = stopping({ archetype: spec.id, spec: specForWeather(spec, 'wet') });
  const accelDry = zeroTo100({ archetype: spec.id });
  const accelWet = zeroTo100({ archetype: spec.id, spec: specForWeather(spec, 'wet') });
  rows.push({ id: spec.id, dryStop: +dry.toFixed(2), wetStop: +wet.toFixed(2),
    dry0to100: +accelDry.toFixed(2), wet0to100: +accelWet.toFixed(2) });
  assert.equal(dry, plain, `${spec.id}: a dry race stops exactly as before`);
  assert.ok(wet > dry * 1.15, `${spec.id}: 100-0 km/h takes clearly longer in the wet (${dry.toFixed(1)} → ${wet.toFixed(1)} m)`);
  assert.ok(wet < dry * 2, `${spec.id}: but the wet car still brakes (${wet.toFixed(1)} m)`);
  assert.ok(accelWet >= accelDry, `${spec.id}: no quicker off the line in the wet`);
}
console.table(rows);

// ---- The AI on a wet circuit ----
const trackId = process.argv[2] ?? 'gp';
const def = TRACKS.find((t) => t.id === trackId);
assert.ok(def, `unknown track ${trackId}`);
const HOLD = { throttle: 0, brake: 0, steer: 0, handbrake: true };
function aiLap(weather) {
  const { world, materials } = createPhysicsWorld();
  const track = createTrack(new THREE.Scene(), world, materials, def);
  const spec = specForWeather(CAR_SPECS.gt, weather);
  const car = createCar(world, materials, { archetype: 'gt', spec });
  assert.equal(idealLineFor(track, spec), idealLineFor(track, CAR_SPECS.gt), 'the wet car drives the dry line');
  const f0 = track.frames[0], n = track.frames.length;
  car.reset({ x: f0.pos.x, y: f0.pos.y + 0.7, z: f0.pos.z }, Math.atan2(f0.tan.x, f0.tan.z));
  for (let i = 0; i < 90; i++) { car.applyControls(HOLD, DT); world.step(DT); }
  const driver = createAIDriver(track, { skill: 0.85 });
  let last = nearestFrameIndex(track, car.body.position), progress = 0, offRoad = 0, lapTime = null;
  for (let i = 0; i < 200 / DT; i++) {
    car.applyControls(driver.update(car, [], DT), DT, wheelSurfaces(track, car));
    world.step(DT);
    if (i % 12 !== 0) continue;
    const index = nearestFrameIndex(track, car.body.position), f = track.frames[index], p = car.body.position;
    let advance = index - last;
    if (advance < -n / 2) advance += n;
    if (advance > n / 2) advance -= n;
    progress += advance;
    last = index;
    const offset = Math.abs((p.x - f.pos.x) * f.left.x + (p.z - f.pos.z) * f.left.z);
    if (offset > track.width / 2 - 1) offRoad += DT * 12;
    if (progress >= n) { lapTime = i * DT; break; }
  }
  return { weather, lapTime, offRoad: +offRoad.toFixed(2) };
}
const dryLap = aiLap('dry'), wetLap = aiLap('wet');
console.log(JSON.stringify({ track: trackId, dry: dryLap, wet: wetLap }));
assert.ok(wetLap.lapTime !== null, `${trackId}: the AI completes a wet lap`);
assert.equal(wetLap.offRoad, 0, `${trackId}: the AI keeps all four wheels on the wet road`);
assert.ok(wetLap.lapTime > dryLap.lapTime * 1.05, `${trackId}: the wet lap is clearly slower than the dry one`);

console.log('PASS: dry unchanged, wet grip on every surface and car, longer stops, a clean but slower wet AI lap, separate wet ghosts');
