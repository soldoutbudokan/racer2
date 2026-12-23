import * as THREE from 'three';
import { rainNoise } from './noise.js';
import { storm, wet, GROUND_ORDER } from './shared.js';
import { createMirror } from './mirror.js';
import { paintDeck } from './deck.js';
import { createSpray } from './spray.js';
import { createLamps, tailStrength } from './lamps.js';
import { createPlumes } from './plume.js';
import { createRainfall } from './rainfall.js';
import { lightCars } from '../carModels/lacquer.js';
import { forest, lightForest } from '../scenery/forest/crownLight.js';
import { lightTown } from '../scenery/city/facade.js';
import { paintClouds } from '../scenery/clouds.js';
import { lensOf } from '../scenery/thin.js';
import { SKY_BEFORE_ROAD, SKY_LAST } from '../sky.js';

/**
 * The weather switch, and the order of a rainy frame.
 *
 *   cars from below         as the road sees them (mirror.js)
 *   sky and scenery         as in the dry, under the rain cloud's light
 *   mirror                  what the wet ground reflects, worked out from the
 *                           frame so far and the cars from below
 *   cars, road, paint       the road last of the solid things, reading the mirror
 *   spray and lamp glows    gathered into a small buffer (spray.js, lamps.js)
 *   final colour pass       looks at the frame through that buffer (postfx.js)
 *   falling rain            over the finished picture (rainfall.js)
 *
 * Performance and split screen draw straight to the canvas and have no frame
 * to read back: there the road mirrors the sky alone, and spray, glows and
 * rain are blended over it.
 *
 * Everything here is created when it starts to rain and freed when it stops.
 */

const RAIN = {
  // Light comes from the whole cloud. What little direction it has is from
  // nearly overhead, so shadows are pools under things, not shapes beside them.
  sunDir: new THREE.Vector3(0.20, 1, 0.13).normalize(),
  sun: 0xe2e9ee, sunIntensity: 1.15,
  hemiSky: 0xc2ccd3, hemiGround: 0x34372f, hemi: 0.95,
  ground: 0x2b2e2c,
  // Metres of falling rain that hide 63 % of what is behind them.
  visibility: 1900,
  // How far the lens is opened. The grade gets steeper with it (scene.js).
  exposure: 1.55,
};

export function createWeather({ renderer, scene, camera, sky, sun, hemi, fill, aimSun, dryEnv, captureEnv, sceneTarget, finish, cloudWidth, onChange }) {
  const dry = {
    sunDir: aimSun().clone(), sun: sun.color.clone(), sunIntensity: sun.intensity,
    hemiSky: hemi.color.clone(), hemiGround: hemi.groundColor.clone(), hemi: hemi.intensity,
    fill: fill.intensity, exposure: renderer.toneMappingExposure,
  };
  const rainFog = new THREE.Fog(0x000000, -RAIN.visibility, 1e6);
  const soft = { tDepth: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uNearFar: { value: new THREE.Vector2(1, 2) } };
  const over = { tDepth: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uNearFar: { value: new THREE.Vector2(1, 2) } };
  const size = { w: 1, h: 1 };
  let kind = 'dry', track = null, field = [], wetEnv = null, fx = null, now = 0;
  let painted = null;            // the circuit whose clouds are in the sky

  // An empty draw that sorts between the scenery and the ground: by the time
  // it comes up the frame holds all there is to reflect.
  const barrier = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  barrier.name = 'rain-mirror-barrier';
  barrier.frustumCulled = false;
  barrier.renderOrder = GROUND_ORDER - 1;
  barrier.visible = false;
  barrier.onBeforeRender = (r, _scene, cam) => {
    if (!fx) return;
    fx.lamps.update(field, cam, now);
    if (r.getRenderTarget() === sceneTarget) fx.mirror.render(r, cam, sceneTarget, fx.spray.target.texture);
    else wet.uWetScreen.value.z = 0;
  };
  scene.add(barrier);

  function start() {
    storm.tStormNoise.value = rainNoise();
    storm.tDeck.value ??= paintDeck(renderer, 2048);
    const lamps = createLamps(soft);
    const spray = createSpray(soft);
    const mirror = createMirror();
    const rainfall = createRainfall(renderer, over);
    const plumes = createPlumes(soft, spray.uniforms);
    spray.scene.add(lamps.glows, plumes.group);
    const drops = new THREE.Scene();
    drops.add(rainfall.sheet, rainfall.thrown, rainfall.streaks);
    fx = { lamps, spray, plumes, mirror, rainfall, drops };
    // Spray is lit by the cloud from every side, and by its own neighbours.
    spray.uniforms.uSky.value.copy(storm.uStormLow.value).multiplyScalar(0.84);
    if (!wetEnv) {
      const ground = sky.uniforms.uGround.value, was = ground.getHex();
      ground.setHex(RAIN.ground);
      wetEnv = captureEnv({ uIntensity: 0.95, uSaturation: 1 });
      ground.setHex(was);
    }
    resize();
  }
  function stop() {
    for (const part of ['lamps', 'spray', 'plumes', 'mirror', 'rainfall']) fx[part].dispose();
    fx = null;
  }

  function resize() {
    if (!fx) return;
    fx.mirror.setSize(size.w, size.h);
    fx.spray.setSize(size.w, size.h);
    over.uTexel.value.set(1 / size.w, 1 / size.h);
    const u = finish.mist;
    u.uMist.value = 1;
    u.tThick.value = fx.spray.target.texture;
    u.tStormNoise.value = storm.tStormNoise.value;
    u.uThickSize.value.set(fx.spray.target.width, fx.spray.target.height);
  }

  // A clear day's clouds are painted for each circuit as it is first seen dry,
  // and the reflections taken again with them in.
  function dressSky() {
    if (!track || painted === track.clouds) return;
    painted = track.clouds;
    sky.uniforms.tClouds.value?.dispose();
    sky.uniforms.tClouds.value = painted ? paintClouds(renderer, painted, cloudWidth()) : null;
    sky.uniforms.uClouds.value = painted ? 1 : 0;
    dryEnv.dispose();
    dryEnv = captureEnv();
  }

  function apply() {
    const rain = kind === 'rain', look = rain ? RAIN : dry;
    if (!rain) dressSky();
    sky.uniforms.uStorm.value = rain ? 1 : 0;
    sky.mesh.renderOrder = rain ? SKY_BEFORE_ROAD : SKY_LAST;
    wet.uWet.value = rain ? 1 : 0;
    if (rain && !fx) start();
    if (!rain && fx) stop();
    finish.mist.uMist.value = rain ? 1 : 0;
    finish.air.uAir.value.set(0, 0, 0, 1);
    aimSun(look.sunDir);
    // Nothing throws a shadow with an edge under a cloud (standingShade.js).
    scene.userData.shade.overcast(rain);
    sun.shadow.autoUpdate = !rain;
    sun.color.set(look.sun); sun.intensity = look.sunIntensity;
    const bounce = rain ? null : track?.bounce;
    hemi.color.set(bounce?.sky ?? look.hemiSky); hemi.groundColor.set(bounce?.ground ?? look.hemiGround); hemi.intensity = bounce?.strength ?? look.hemi;
    fill.intensity = rain ? 0 : dry.fill;
    renderer.toneMappingExposure = look.exposure;
    lightForest(look.sunDir, kind, track?.plants);
    lightTown(kind);
    lightCars(kind);
    scene.environment = (rain ? wetEnv : dryEnv).texture;
    rainFog.color.copy(storm.uStormLow.value);
    rainFog.far = storm.uStormHigh.value.g / storm.uStormLow.value.g;
    if (rain) scene.fog = rainFog;
    else if (track?.fog) scene.fog = track.fog;
    barrier.visible = rain;
  }

  function direct(on) {
    fx.spray.useDirect(on); fx.lamps.useDirect(on); fx.rainfall.useDirect(on);
  }

  return {
    get kind() { return kind; },
    get raining() { return kind === 'rain'; },
    set(next) {
      next = next === 'rain' ? 'rain' : 'dry';
      if (next === kind) return;
      kind = next;
      apply();
      onChange?.();
    },
    /** Take over a newly built circuit's sky and fog. */
    fitTrack(next) {
      track = next;
      wet.uWetHigh.value = next?.closedIn ?? 0.16;
      // The same cloud, but no two circuits are under the same side of it.
      let far = 7; for (const c of next?.id ?? '') far = (far * 31 + c.charCodeAt(0)) % 997;
      storm.uDeckTurn.value = far / 997;
      apply();
      this.clear();
    },
    setSize(w, h) { size.w = w; size.h = h; resize(); },
    /**
     * Once per frame, after the cars and cameras have moved. `deep`: the frame
     * will have a depth to look through. `followed`: the car the camera travels
     * with, if it does. `place`: how far round the lap the view is.
     */
    update(dt, cars, sprayScale, { deep = false, followed = null, place = 0 } = {}) {
      forest.uForestTime.value += dt;
      if (!fx) return;
      now += dt; wet.uWetPlace.value = place;
      storm.uStormTime.value = now;
      field = cars;
      // Close by, or as good as close through a long lens.
      const volumeOf = (car) => (!deep ? 0 : car === followed ? 1 : 1 - THREE.MathUtils.smoothstep(camera.position.distanceTo(car.pose.position) / lensOf(camera), 22, 34));
      fx.spray.update(dt, now, cars, sprayScale, volumeOf, followed);
      for (const car of cars) { const share = volumeOf(car); fx.plumes.follow(car, share && fx.spray.amount(car, share), dt, 0.11 * tailStrength(car, now)); }
      fx.rainfall.follow(cars, (car) => fx.spray.amount(car, sprayScale(car)));
    },
    /** The field has been put back on the grid: nothing hangs in the air. */
    clear() { field = []; fx?.spray.clear(); fx?.plumes.clear(); fx?.lamps.clear(); },

    /** Before the scene is drawn into the composer's target. */
    prepare(r) { if (fx) fx.mirror.drawCars(r, scene, camera, field); },

    // ---- Called by the final pass, with the frame drawn into `from` ----
    gather(r, from) {
      if (!fx) return;
      direct(false);
      soft.tDepth.value = over.tDepth.value = finish.mist.tDepth.value = from.depthTexture;
      soft.uNearFar.value.set(camera.near, camera.far);
      over.uNearFar.value.copy(soft.uNearFar.value);
      finish.mist.uNearFar.value.copy(soft.uNearFar.value);
      // The grain in the mist is somewhere else each frame, and never by the same
      // step twice, or it slides over the picture like a sheet of glass.
      const anywhere = (k) => { const v = Math.sin(now * 7919 + k) * 43758.547; return v - Math.floor(v); };
      finish.mist.uSpeck.value.set(anywhere(0), anywhere(2));
      // Through a long lens there is a hundred metres of wet air before the car.
      // An operator sets the blacks by the car, not by the air.
      const { focus = 0 } = camera.userData, air = focus > 0 ? 0.8 * (1 - Math.exp(-focus / RAIN.visibility)) : 0, c = rainFog.color;
      finish.air.uAir.value.set(c.r * air, c.g * air, c.b * air, 1 / (1 - air));
      fx.spray.uniforms.uFocus.value = focus; fx.plumes.aim(camera);
      fx.spray.upload();
      fx.spray.render(r, camera);
    },
    overlay(r, into) {
      if (!fx) return;
      fx.rainfall.aim(camera, now, into.width, into.height, true);
      const auto = r.autoClear;
      r.autoClear = false;            // the picture is already in there
      r.setRenderTarget(into);
      r.render(fx.drops, camera);
      r.autoClear = auto;
    },
    /** Over a frame that went straight to the canvas. */
    drawDirect(view, width, height) {
      if (!fx) return;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      direct(true);
      fx.spray.uniforms.uFocus.value = view.userData.focus ?? 0;
      fx.spray.upload();
      renderer.render(fx.spray.scene, view);
      fx.rainfall.aim(view, now, width, height, false);
      renderer.render(fx.drops, view);
      renderer.autoClear = auto;
    },
  };
}
