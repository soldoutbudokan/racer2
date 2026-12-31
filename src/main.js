import * as THREE from 'three';

import { createScene } from './scene.js';
import { createGarage } from './garage.js';
import { CAR_CHOICES, initCarSelector, loadCarChoice } from './carSelection.js';
import { carsLoaded, loadCar, loadCars } from './carModels/index.js';
import { createStartingGrid } from './grid.js';
import { createRaceRoster } from './raceRoster.js';
import { createPhysicsWorld } from './physics.js';
import { createTrack, prepaintGroundTiles } from './track.js';
import { TRACKS, DEFAULT_TRACK_ID, getTrackById } from './tracks.js';
import { createCar, ENGINE_BAND } from './car.js';
import {
  createInput,
  SINGLE_PLAYER_BINDINGS,
  WASD_BINDINGS,
  ARROW_BINDINGS,
} from './controls.js';
import { createChaseCamera, TV } from './camera.js';
import { createHud, formatMs, formatDelta } from './hud.js';
import { createAIDriver } from './ai.js';
import { createRacingLine } from './racingLine.js';
import { idealLineFor, hasIdealLine, adoptIdealLine } from './idealLine.js';
import { CAR_SPECS } from './carSpecs.js';
import { createAudio } from './audio.js';
import { showTrouble } from './trouble.js';
import { STATIC_CHASSIS_HEIGHT } from './stance.js';
import { wheelSurfaces, nearestFrameIndex, placeOnLap } from './surfaces.js';
import {
  createGhostRecorder, loadGhost, saveGhost, createGhostCar, crossedSplit, GHOST_SECTORS,
} from './ghost.js';

const RACE_LAPS = 3;
const MAX_KMH = 320;

// ---- Race start ----
// Nothing used to gate the world step, so the AI drove away the instant a mode
// loaded and the player never saw the grid at all. The field is now held on the
// startline while the gantry's five red columns light one at a time, then all
// go out together — the F1 signal — and everyone is released on the same frame.
const START_COLUMNS = 5;
const START_LEAD_IN = 0.5;   // s of all-dark before the first column lights
const START_LIGHT_STEP = 0.6; // s between columns
const START_HOLD = 0.7;      // s of all-red before lights out
const START_SEQUENCE_S =
  START_LEAD_IN + START_COLUMNS * START_LIGHT_STEP + START_HOLD;

// What a held car is handed instead of its driver's command. Deliberately NOT
// `brake: 1` — applyControls reads a brake input at a standstill as a request
// for reverse gear, so braking on the grid would put the whole field in R.
// The handbrake locks the rear axle without touching the direction logic.
const GRID_HOLD = { throttle: 0, brake: 0, steer: 0, handbrake: true };

// ---- Reaction to the green ----
// Lights out is not a synchronised release. Real drivers get away over roughly
// a fifth to two-fifths of a second, and that spread is most of what makes the
// run to the first corner read as a race rather than a formation move.
//
// Authored, not random: a given grid always plays out the same way, so a
// regression in the launch is visible in a diff and physics-test can assert it.
const REACTION_SLOW_S = 0.42; // at skill 0.70 — a sleepy getaway
const REACTION_FAST_S = 0.18; // at skill 0.95 — sharp off the line
// Driver offsets stay with each rival when the starting grid is shuffled.
const REACTION_DRIVER_S = [-0.05, +0.09, -0.06, +0.03];

function aiReactionS(driverIdx, skill) {
  const t = THREE.MathUtils.clamp((skill - 0.70) / 0.25, 0, 1);
  const centre = THREE.MathUtils.lerp(REACTION_SLOW_S, REACTION_FAST_S, t);
  return Math.max(
    0.10, centre + REACTION_DRIVER_S[driverIdx % REACTION_DRIVER_S.length]);
}

// Time trial is a single flying lap; the other modes run a full race distance.
function lapsFor(mode) {
  return mode === 'time-trial' ? 1 : RACE_LAPS;
}

const MODE_NAMES = { 'time-trial': 'TIME TRIAL', 'quick-race': 'QUICK RACE', 'two-player': 'TWO PLAYER' };

const PLAYER2_COLOR = 0x1f6cff;

// Split-screen keeps Player 2's established car; Quick Race draws its rivals.
const PLAYER2_ARCH = 'hatch';
// Who the rivals are, for the timing tower and the results.
const AI_DRIVERS = [
  { code: 'MOR', name: 'R. Moreau' },
  { code: 'OKA', name: 'T. Okafor' },
  { code: 'LIN', name: 'S. Lindqvist' },
];

bootstrap().catch((error) => {
  // three throws this when the browser gives it no context.
  showTrouble(/WebGL context/.test(error?.message) ? 'refused' : 'failed');
  throw error;
});

async function bootstrap() {
  const status = document.getElementById('loading-status');
  const fill = document.getElementById('loading-fill');
  const setProgress = (p, label) => {
    fill.style.width = `${Math.round(p * 100)}%`;
    if (label) status.textContent = label;
  };

  setProgress(0.05, 'Booting renderer');
  await frame();

  const canvas = document.getElementById('game');
  const { renderer, scene, camera, composer, updateShadowTarget, graphics, weather } = createScene(canvas);
  // The scenery is painted once on the graphics card, and is gone with it.
  let ctx = null;
  canvas.addEventListener('webglcontextlost', () => {
    if (ctx) setPaused(ctx, true);
    showTrouble('lost');
  });

  setProgress(0.25, 'Building physics world');
  await frame();
  const { world, materials } = createPhysicsWorld();

  // The bodies are files. The chosen car is needed for the menu; the others
  // come in behind it, and a race waits for them if it must.
  const chosenCar = loadCar(loadCarChoice().id);
  chosenCar.then(() => loadCars()).catch(() => {});

  setProgress(0.45, 'Laying asphalt');
  await frame();
  const track = createTrack(scene, world, materials, getTrackById(DEFAULT_TRACK_ID));
  weather.fitTrack(track);

  setProgress(0.7, 'Calibrating telemetry');
  await frame();
  const hud = createHud(MAX_KMH, ENGINE_BAND);
  hud.buildMinimap(track);
  const racingLine = createRacingLine(scene, track);

  // Second camera lives in main.js (composer only knows about the primary).
  const camera2 = new THREE.PerspectiveCamera(
    62, window.innerWidth / window.innerHeight, 0.6, 3000,
  );
  scene.add(camera2);

  setProgress(0.9, 'Unloading the car');
  await chosenCar;
  setProgress(1.0, 'Ready');
  await frame();
  document.getElementById('loading').classList.add('fade');

  // ---- Mode selection ----
  ctx = {
    renderer, scene, camera, camera2, composer, world, materials, track, hud,
    racingLine, graphics, weather,
    selectedTrackId: DEFAULT_TRACK_ID,
    lineAid: false,
    updateShadowTarget,
    cars: [],
    primaryPlayerIdx: 0,
    mode: null,
    state: null,
    // P holds the race; see setPaused. pausedAt is the performance.now()
    // stamp the lap clocks are pushed on from when it lifts.
    paused: false,
    pausedAt: null,
    // Created on the first mode start (a click, so the browser lets it play).
    audio: null,
    // Time trial only: the stored best lap for this circuit and car, its
    // see-through car, and the lap being recorded against it (see ghost.js).
    ghost: null,
  };
  warmIdealLines(ctx);
  // Dev hooks for headless screenshot/test harnesses (harmless in production).
  if (typeof window !== 'undefined') {
    window.__ctx = ctx;
    window.__createAIDriver = createAIDriver;
    // three itself, so a probe can raycast the built scene without the product
    // growing a helper per measurement (kerbprobe.mjs casts at the drawn kerb
    // and compares it with the kerb the physics built). It is already in the
    // bundle; cannon's classes are all reachable from `ctx.world`.
    window.__THREE = THREE;
    // Deterministic loop pump — headless Chrome throttles rAF, so tests
    // drive frames through this instead of waiting on wall-clock time.
    window.__tick = (dt) => tick(ctx, dt, performance.now());
    // Lets a probe put the field back on the grid exactly the way a race
    // start does (scripts/spawn-settle.mjs, physics-test.mjs). Pass the car's
    // `stance` as the third argument, as the race does: without it the slot
    // is at the default car's height.
    window.__gridSpawn = gridSpawn;
    // Length of the start-light sequence, so a probe can pump exactly up to
    // (and past) the green without hard-coding the timing.
    window.__startSequenceS = START_SEQUENCE_S;
    // Rebuild a circuit from its id, exactly the way the track selector does
    // (dispose + createTrack). physics-test builds the same circuit twice
    // through this and compares every vertex, which is what stops a stray
    // Math.random() creeping back into the scenery. rebuildTrack is a hoisted
    // declaration further down this function, so the closure resolves fine.
    window.__rebuildTrackById = (id) => rebuildTrack(getTrackById(id));
    window.__trackIds = TRACKS.map((t) => t.id);
    // The sound system's factory, so a probe can build the same graph on an
    // OfflineAudioContext and measure the note it renders (audioprobe.mjs).
    window.__createAudio = createAudio;
  }

  document.querySelectorAll('button.mode[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (carsLoaded()) { startMode(ctx, mode); return; }
      const label = document.getElementById('circuit-description'), was = label.textContent, button = document.querySelectorAll('button.mode[data-mode]');
      label.textContent = 'Fetching the cars…';
      button.forEach((b) => { b.disabled = true; });
      loadCars().then(() => { label.textContent = was; if (!ctx.mode) startMode(ctx, mode); }, () => { label.textContent = 'The cars could not be fetched. Try again.'; })
        .finally(() => button.forEach((b) => { b.disabled = false; }));
    });
  });

  // Finish-screen buttons.
  document.getElementById('finish-restart').addEventListener('click', () => {
    if (ctx.mode) startMode(ctx, ctx.mode);
  });
  document.getElementById('finish-menu').addEventListener('click', () => {
    stopMode(ctx);
  });

  // ESC returns to the menu.
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && ctx.mode) {
      stopMode(ctx);
    }
  });

  // P pauses a race and resumes it. Ignored with a modifier held so Ctrl/Cmd+P
  // still prints, and once the results are up — the race is over by then.
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!ctx.mode || ctx.state.finishShown) return;
    e.preventDefault();
    setPaused(ctx, !ctx.paused);
  });
  document.getElementById('pause-resume').addEventListener('click', () => {
    setPaused(ctx, false);
  });
  document.getElementById('pause-menu').addEventListener('click', () => {
    stopMode(ctx);
  });

  // F toggles full screen, in the menu and in a race. Ignored with a modifier
  // held so Ctrl/Cmd+F still opens the browser's find bar. The canvas follows
  // through the window resize the browser fires on entry and exit.
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    toggleFullscreen();
  });

  // ---- Circuit selection ----
  // Swapping circuits tears down the current track (meshes + physics bodies)
  // and the racing-line ribbon, then rebuilds both plus the minimap. Only ever
  // called from the menu, where no cars hold a reference to the old track.
  function rebuildTrack(def) {
    ctx.track.dispose();
    ctx.racingLine.dispose();
    ctx.track = createTrack(scene, world, materials, def);
    weather.fitTrack(ctx.track);
    ctx.racingLine = createRacingLine(scene, ctx.track);
    ctx.racingLine.setVisible(false);
    ctx.hud.buildMinimap(ctx.track);
    ctx.selectedTrackId = def.id;
    warmIdealLines(ctx);
  }
  buildTrackSelector(document.getElementById('track-list'), ctx, rebuildTrack);

  const renderGarage = createGarage(renderer, scene.environment);
  ctx.renderGarage = () => renderGarage(ctx.selectedCar);
  ctx.prepareGarageCar = renderGarage.prepare;
  ctx.selectedCar = initCarSelector((choice) => {
    ctx.selectedCar = choice;
    ctx.renderGarage();
  });
  const qualitySelect = document.getElementById('graphics-quality');
  qualitySelect.value = graphics.choice;
  const descriptions = {
    auto: 'Adapts to keep your race smooth.',
    performance: 'Lighter rendering for everyday laptops.',
    balanced: 'Clear detail with a modest graphics budget.',
    high: 'Richer shadows and effects for faster GPUs.',
  };
  function qualityDescription() {
    document.getElementById('graphics-description').textContent = descriptions[graphics.choice];
  }
  qualityDescription();
  qualitySelect.addEventListener('change', () => {
    graphics.select(qualitySelect.value);
    try { localStorage.setItem('racer2.graphics', graphics.choice); } catch { /* Optional preference. */ }
    qualityDescription();
    ctx.renderGarage();
  });
  const weatherChoices = document.querySelectorAll('input[name="weather"]');
  function chooseWeather(kind) {
    weather.set(kind);
    for (const input of weatherChoices) input.checked = input.value === weather.kind;
  }
  let savedWeather = 'dry';
  try { savedWeather = localStorage.getItem('racer2.weather') || 'dry'; } catch { /* Private browsing. */ }
  chooseWeather(savedWeather);
  for (const input of weatherChoices) input.addEventListener('change', () => {
    chooseWeather(input.value);
    try { localStorage.setItem('racer2.weather', weather.kind); } catch { /* Optional preference. */ }
    ctx.renderGarage();
  });
  window.addEventListener('resize', () => { if (!ctx.mode) ctx.renderGarage(); });
  // Frame clock for the loop below; the visibility handler resets it too.
  let last = performance.now();
  let hiddenAt = null;
  document.addEventListener('visibilitychange', () => {
    const now = performance.now();
    last = now;
    graphics.resetSamples();
    if (document.hidden) {
      // A paused race is already off the clock: the pause's own stamp covers
      // the hidden stretch, and counting it twice would wind the clocks back.
      if (!ctx.paused) hiddenAt = now;
      ctx.audio?.context?.suspend?.().catch(() => {});
    } else {
      if (hiddenAt !== null) {
        shiftClocks(ctx, now - hiddenAt);
        hiddenAt = null;
      }
      if (ctx.mode) ctx.audio?.resume();
    }
  });
  showMenu(ctx);
  warmShowroom(ctx);
  prepaintGroundTiles();

  // Start the loop now — it idles until a mode is active.
  function loop(now) {
    requestAnimationFrame(loop);
    const frameMs = now - last;
    const dt = Math.min(0.05, frameMs / 1000);
    last = now;
    if (ctx.mode && !document.hidden) {
      if (ctx.paused) {
        // Nothing steps, but the held frame is redrawn: a resize (or F for
        // full screen) clears the canvas, and a blank race behind the card
        // would read as a crash.
        render(ctx);
      } else {
        graphics.sample(frameMs);
        tick(ctx, dt, now);
      }
    }
  }
  requestAnimationFrame(loop);
}

function showMenu(ctx) {
  const menu = document.getElementById('menu');
  menu.classList.remove('hidden'); menu.inert = false;
  document.getElementById('ui').inert = true;
  ctx?.renderGarage?.();
}
function hideMenu() {
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('menu').inert = true;
  document.getElementById('ui').inert = false;
}

const DIFFICULTY_PIPS = { EASY: 1, MEDIUM: 2, 'MEDIUM-HARD': 3, HARD: 4 };

// Build the circuit picker cards in the menu. Selecting a card rebuilds the
// track immediately so the minimap (and the next race) use it.
function buildTrackSelector(container, ctx, rebuildTrack) {
  const descriptions = { gp: 'Interlagos · Brazil', sprint: 'Sunset Speedway · Oval',
    downtown: 'Marina Bay · Singapore', alpine: 'Spa-Francorchamps · Belgium',
    dunes: 'Sakhir · Bahrain', parco: 'Monza · Italy', toronto: 'Exhibition Place · Toronto · © OpenStreetMap contributors',
    brands: 'Brands Hatch · England', zee: 'Zandvoort · Netherlands' };
  const locations = { gp: 'BRAZIL', sprint: 'SPEEDWAY', downtown: 'SINGAPORE',
    alpine: 'BELGIUM', dunes: 'BAHRAIN', parco: 'ITALY', toronto: 'CANADA', brands: 'ENGLAND', zee: 'NETHERLANDS' };
  container.innerHTML = '';
  function updateDetail() {
    document.getElementById('circuit-description').textContent = descriptions[ctx.selectedTrackId] || ctx.track.name;
    document.getElementById('circuit-length').textContent = `${(ctx.track.length / 1000).toFixed(2)} KM`;
  }
  const cards = [];
  const mark = (card) => cards.forEach(c => {
    const on = c === card;
    c.classList.toggle('selected', on);
    c.setAttribute('aria-pressed', String(on));
  });
  for (const [index, def] of TRACKS.entries()) {
    const btn = document.createElement('button');
    const selected = def.id === ctx.selectedTrackId;
    btn.className = 'track-card' + (selected ? ' selected' : '');
    btn.dataset.track = def.id;
    btn.setAttribute('aria-pressed', String(selected));
    const curve = new THREE.CatmullRomCurve3(def.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true, def.curveType ?? 'catmullrom', def.tension ?? 0.5);
    const points = curve.getPoints(180);
    const box = new THREE.Box3().setFromPoints(points);
    const scale = Math.min(106 / (box.max.x - box.min.x), 62 / (box.max.z - box.min.z));
    const centre = box.getCenter(new THREE.Vector3());
    const px = (p) => (60 + (p.x - centre.x) * scale).toFixed(1);
    const py = (p) => (38 + (p.z - centre.z) * scale).toFixed(1);
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(p)},${py(p)}`).join(' ') + ' Z';
    const level = DIFFICULTY_PIPS[def.difficulty] ?? 2;
    const pips = [1, 2, 3, 4].map((k) => `<b${k <= level ? ' class="on"' : ''}></b>`).join('');
    btn.innerHTML = `<span class="track-number">0${index + 1}</span><span class="track-place">${locations[def.id]}</span>
      <svg viewBox="0 0 120 76" aria-hidden="true"><path class="under" d="${path}"/><path d="${path}"/><circle cx="${px(points[0])}" cy="${py(points[0])}" r="3.2"/></svg>
      <span class="track-name">${def.name}</span><span class="track-sub"><i aria-hidden="true">${pips}</i>${def.difficulty}</span>`;
    btn.addEventListener('click', async () => {
      if (ctx.selectedTrackId === def.id || container.getAttribute('aria-busy') === 'true') return;
      container.setAttribute('aria-busy', 'true');
      document.querySelectorAll('button.mode[data-mode]').forEach(b => b.disabled = true);
      document.getElementById('circuit-description').textContent = 'Preparing circuit…';
      // The pick is marked before the build, which holds the page for a
      // second or more, so the click answers at once.
      const previous = cards.find(c => c.classList.contains('selected'));
      mark(btn);
      await frame(); await frame();
      try {
        rebuildTrack(def);
        updateDetail();
      } catch (error) {
        mark(previous);
        updateDetail();
        throw error;
      } finally {
        container.setAttribute('aria-busy', 'false');
        document.querySelectorAll('button.mode[data-mode]').forEach(b => b.disabled = false);
      }
    });
    container.appendChild(btn); cards.push(btn);
  }
  updateDetail();
}

// Every car's ideal line on a circuit is solved the first time something
// needs it (idealLine.js, ~0.2 s each in the browser). The groove's build
// solves the GT3's; the other five are solved here, ahead of need, so picking
// a car or starting a race against three rivals finds them ready instead of
// stalling the click. They are solved in a worker: on the page's thread each
// solve was a 0.15-0.2 s freeze, five of them in the seconds after every
// circuit switch. A line asked for before the worker sends it is simply
// solved then, and the worker's copy is dropped. Switching circuits ends the
// old worker (its track is gone) and starts a new one. Without workers the
// lines are solved on the page in its idle time, one per callback, waiting
// while a race runs, where a 0.2 s solve would be a hitch.
let warmGeneration = 0;
let lineWorker = null;
function warmIdealLines(ctx) {
  const generation = ++warmGeneration;
  const track = ctx.track;
  const specs = Object.values(CAR_SPECS).filter((spec) => !hasIdealLine(track, spec));
  lineWorker?.terminate();
  lineWorker = null;
  if (!specs.length) return;
  const onPage = () => {
    const schedule = (fn) => (typeof requestIdleCallback === 'function'
      ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 60));
    let i = 0;
    const step = () => {
      if (generation !== warmGeneration || ctx.track !== track) return;
      if (!ctx.mode) idealLineFor(track, specs[i++]);
      if (i < specs.length) schedule(step);
    };
    schedule(step);
  };
  if (typeof Worker !== 'function') { onPage(); return; }
  const points = new Float64Array(track.frames.length * 5);
  track.frames.forEach((f, i) => points.set([f.pos.x, f.pos.y, f.pos.z, f.left.x, f.left.z], i * 5));
  const worker = lineWorker = new Worker(new URL('./idealLineWorker.js', import.meta.url), { type: 'module' });
  let received = 0;
  worker.onmessage = ({ data: { specId, line } }) => {
    adoptIdealLine(track, CAR_SPECS[specId], line);
    if (++received === specs.length) { worker.terminate(); if (lineWorker === worker) lineWorker = null; }
  };
  worker.onerror = (event) => {
    event.preventDefault();
    worker.terminate();
    if (lineWorker === worker) lineWorker = null;
    if (generation === warmGeneration) onPage();
  };
  worker.postMessage({ points, width: track.width, specIds: specs.map((spec) => spec.id) }, [points.buffer]);
}

// The showroom builds a car the first time it is picked: the body, its
// painted textures and its shaders, a few hundred ms in all. The cars not yet
// shown are built here in the menu's idle time, one per callback, each
// waiting for its shaders to finish compiling before the next starts, so a
// pick finds its car ready. Like the line chain, it waits while a race runs.
function warmShowroom(ctx) {
  const queue = CAR_CHOICES.filter((choice) => choice.id !== ctx.selectedCar.id);
  const schedule = (fn) => (typeof requestIdleCallback === 'function'
    ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 60));
  const step = () => {
    if (!queue.length) return;
    if (ctx.mode) { schedule(step); return; }
    ctx.prepareGarageCar(queue.shift()).then(() => schedule(step));
  };
  schedule(step);
}

function startMode(ctx, mode) {
  // Tear down anything from a previous run.
  setPaused(ctx, false);
  disposeGhost(ctx);
  destroyCars(ctx);

  ctx.mode = mode;
  ctx.graphics.resetSamples();
  ctx.camera.aspect = window.innerWidth / window.innerHeight;
  ctx.camera.updateProjectionMatrix();
  document.getElementById('race-circuit-name').textContent = ctx.track.name;
  ctx.primaryPlayerIdx = 0;
  ctx.state = createGameState(mode);
  const playerCar = ctx.selectedCar;

  if (mode === 'time-trial') {
    addPlayerCar(ctx, SINGLE_PLAYER_BINDINGS, playerCar.color, 0, playerCar.id);
    ctx.hud.hidePosition();
    ctx.ghost = {
      trackId: ctx.selectedTrackId, carId: playerCar.id, color: playerCar.color,
      visual: null, state: null,
    };
  } else if (mode === 'quick-race') {
    const grid = createStartingGrid(mode, 4);
    // Draw before constructing any meshes, whose UUIDs also use randomness.
    // A fresh race gets new cars; the R-key reset keeps this roster intact.
    const opponents = createRaceRoster(playerCar.id, AI_DRIVERS.length);
    addPlayerCar(ctx, SINGLE_PLAYER_BINDINGS, playerCar.color, grid[0], playerCar.id);
    for (let i = 0; i < opponents.length; i++) {
      addAICar(ctx, opponents[i].color, grid[i + 1], 0.78 + i * 0.04, opponents[i].id, AI_DRIVERS[i], i + 1);
    }
    showGridPositions(ctx);
  } else if (mode === 'two-player') {
    addPlayerCar(ctx, WASD_BINDINGS, playerCar.color, 0, playerCar.id);
    addPlayerCar(ctx, ARROW_BINDINGS, PLAYER2_COLOR, 1, PLAYER2_ARCH);
    ctx.hud.hidePosition();
  }

  // The perfect-line aid is for single-screen modes; in split-screen its
  // colours could only be right for one of the two players.
  ctx.racingLine.setCarSpec(ctx.cars[ctx.primaryPlayerIdx].car.spec);
  ctx.hud.setEngine(ctx.cars[ctx.primaryPlayerIdx].car.spec);
  ctx.lineAid = mode !== 'two-player';
  ctx.racingLine.setVisible(ctx.lineAid);
  if (!ctx.lineAid) ctx.hud.hidePace();

  ctx.hud.setLap(1, ctx.state.totalLaps);
  ctx.hud.setBest(null);
  ctx.hud.setLapTime(0);
  ctx.hud.clearAnnouncements();
  ctx.hud.setHint(true);
  if (ctx.ghost) restartGhost(ctx, ctx.cars[0]);
  else ctx.hud.hideSplits();
  hideFinish();
  ctx.track.startLights.set(0);

  // Sound: one voice per car on the grid. The mode button that got us here is
  // the user gesture the autoplay policy wants, so the context can start now.
  if (!ctx.audio) ctx.audio = createAudio();
  ctx.audio.setCars(ctx.cars, mode === 'two-player');

  hideMenu();
  ctx.hud.show();
}

function stopMode(ctx) {
  setPaused(ctx, false);
  if (ctx.audio) ctx.audio.setCars([]);
  disposeGhost(ctx);
  ctx.hud.hideSplits();
  destroyCars(ctx);
  ctx.mode = null;
  ctx.state = null;
  ctx.racingLine.setVisible(false);
  ctx.hud.hide();
  ctx.hud.hidePosition();
  ctx.hud.hidePace();
  ctx.hud.clearAnnouncements();
  hideFinish();
  ctx.track.startLights.set(0);
  showMenu(ctx);
}

// ---------- Finish screen ----------

function racePlace(ctx, car) {
  const sorted = [...ctx.cars].sort((a, b) => b.state.progress - a.state.progress);
  return sorted.indexOf(car) + 1;
}

function showFinish(ctx) {
  const primary = ctx.cars[ctx.primaryPlayerIdx];
  const st = primary.state;
  let title = 'FINISHED';
  let detail = '';
  let stats = [];
  let winner = false;
  if (ctx.mode === 'time-trial') {
    title = 'LAP COMPLETE';
    const r = ctx.ghost?.result;
    detail = 'Flying lap, empty track.';
    stats = [['LAP TIME', formatMs(st.bestMs)]];
    if (r?.previousMs != null) {
      stats.push(['GHOST', formatMs(r.previousMs)], ['GAP', formatDelta(r.lapMs - r.previousMs)]);
      detail = r.isBest
        ? `New best by ${((r.previousMs - r.lapMs) / 1000).toFixed(3)} s.`
        : `${((r.lapMs - r.previousMs) / 1000).toFixed(3)} s off your ghost.`;
    }
    if (r?.saved) detail += ' Saved as your ghost for this car here.';
    winner = true;
  } else if (ctx.mode === 'quick-race') {
    const place = racePlace(ctx, primary);
    winner = place === 1;
    title = winner ? 'YOU WIN' : `P${place}`;
    detail = winner ? 'Chequered flag. Nobody got past.' : `Finished P${place} of ${ctx.cars.length}.`;
    stats = [['POSITION', `${place}/${ctx.cars.length}`], ['RACE TIME', formatMs(st.finishMs)], ['BEST LAP', formatMs(st.bestMs)]];
  } else if (ctx.mode === 'two-player') {
    const first = ctx.state.finishOrder[0] || primary;
    title = first.label === 'P2' ? 'PLAYER 2 WINS' : 'PLAYER 1 WINS';
    detail = 'Split screen settled.';
    stats = [['WINNING TIME', formatMs(first.state.finishMs)], ['BEST LAP', formatMs(first.state.bestMs)]];
    winner = true;
  }
  document.getElementById('finish-mode').textContent = MODE_NAMES[ctx.mode] || 'RACE';
  document.getElementById('finish-circuit').textContent = ctx.track.name;
  const titleEl = document.getElementById('finish-title');
  titleEl.textContent = title;
  titleEl.classList.toggle('winner', winner);
  document.getElementById('finish-detail').textContent = detail;
  document.getElementById('finish-stats').replaceChildren(...stats.map(([label, value]) => {
    const div = document.createElement('div');
    div.innerHTML = '<span></span><strong></strong>';
    div.querySelector('span').textContent = label;
    div.querySelector('strong').textContent = value;
    return div;
  }));
  // Classification: finishers in crossing order, then everyone still running
  // by how far round they are.
  const results = document.getElementById('finish-results');
  if (ctx.cars.length > 1) {
    const order = [...ctx.cars].sort((a, b) => b.state.progress - a.state.progress);
    const leader = ctx.state.finishOrder[0]?.state.finishMs;
    results.replaceChildren(...order.map((c, i) => {
      const li = document.createElement('li');
      if (c.isPlayer) li.className = 'me';
      li.innerHTML = '<b></b><i></i><span></span><em></em>';
      li.querySelector('b').textContent = i + 1;
      li.querySelector('i').style.background = `#${c.color.toString(16).padStart(6, '0')}`;
      li.querySelector('span').textContent = c.name;
      let time = 'ON TRACK';
      if (c.state.finished) {
        time = i === 0 || leader == null ? formatMs(c.state.finishMs)
          : `+${((c.state.finishMs - leader) / 1000).toFixed(3)}`;
      }
      li.querySelector('em').textContent = time;
      return li;
    }));
    results.hidden = false;
  } else {
    results.replaceChildren();
    results.hidden = true;
  }
  document.getElementById('finish').classList.remove('hidden');
}

function hideFinish() {
  document.getElementById('finish').classList.add('hidden');
}

// ---------- Pause ----------

// A paused race holds everything at once: the loop stops stepping, so the
// physics, the rivals, the start lights and the lap clocks all wait together.
// The clocks are performance.now() stamps, so the time spent paused is pushed
// onto them when the pause lifts — the same bookkeeping the hidden-tab handler
// does — and the sound is held rather than left droning at whatever the
// engines were doing on the last frame.
function setPaused(ctx, paused) {
  if (paused === ctx.paused || (paused && !ctx.mode)) return;
  ctx.paused = paused;
  document.getElementById('pause').classList.toggle('hidden', !paused);
  ctx.audio?.setPaused(paused);
  if (paused) {
    ctx.pausedAt = performance.now();
    document.getElementById('pause-mode').textContent = MODE_NAMES[ctx.mode] || 'RACE';
    document.getElementById('pause-circuit').textContent = ctx.track.name;
    return;
  }
  if (ctx.pausedAt !== null) shiftClocks(ctx, performance.now() - ctx.pausedAt);
  ctx.pausedAt = null;
  // Keys pressed into the card (a camera cycle, a restart) do not fire on the
  // first frame back: while the race is held, only P and Esc do anything.
  for (const c of ctx.cars) c.input?.clearPending();
  // The first frame back is slow (idle GPU), and is not a slow machine.
  ctx.graphics.resetSamples();
}

// The lap and race clocks are performance.now() stamps, so anything that stops
// the loop — a hidden tab, a pause — has to push them on by the time it took,
// or the whole stretch lands on the lap.
function shiftClocks(ctx, ms) {
  for (const entry of ctx.cars) {
    entry.state.lapStart += ms;
    entry.state.raceStart += ms;
  }
}

function createGameState(mode) {
  return {
    mode,
    totalLaps: lapsFor(mode),
    finishOrder: [], // car entries in the order they crossed the final line
    finishShown: false,
    perCar: [], // populated as cars are added
    startT: 0,       // seconds into the start sequence
    started: false,  // true once the lights have gone out
    lightsLit: -1,   // last value pushed to the gantry (-1 forces the first set)
  };
}

function carState() {
  const now = performance.now();
  return {
    lap: 1,
    bestMs: null,
    lapStart: now,
    raceStart: now, // total elapsed reference for the finish screen
    finishMs: null,
    lastT: 0,
    sectorReached: false,
    finished: false,
    progress: 0, // lap + parametric t — used to sort race positions
  };
}

function addPlayerCar(ctx, bindings, color, gridIdx, archetype = 'gt') {
  const playerIdx = ctx.cars.filter(entry => entry.isPlayer).length;
  const car = createCar(ctx.world, ctx.materials, { color, archetype });
  ctx.scene.add(car.visual.root);
  car.visual.wheels.forEach((w) => ctx.scene.add(w));
  const spawn = gridSpawn(ctx.track, gridIdx, car.stance);
  car.reset(spawn.position, spawn.yaw);
  const input = createInput(bindings);
  // The cameras behind a car hang off the chassis origin, which is its centre
  // of mass; camera.js lifts them by however far that sits below the height its
  // presets were tuned at, so a low formula car and a tall rally car are both
  // framed from the same height over the road. The onboard one is the car's own.
  const chase = createChaseCamera(playerIdx === 0 ? ctx.camera : ctx.camera2, {
    onboard: car.spec.onboard,
    chassisHeight: car.stance.chassisHeight,
    track: () => ctx.track,
    cars: () => ctx.cars.map((c) => c.car),
    wet: () => ctx.weather.kind === 'rain',
  });
  ctx.cars.push({
    car, color, gridIdx,
    isPlayer: true,
    input, chase,
    // A player is released on the green itself — their reaction is whatever
    // their own hands do, and adding one on top would just read as input lag.
    reactionS: 0,
    state: carState(),
    label: playerIdx === 0 ? 'P1' : 'P2',
    code: ctx.mode === 'two-player' ? (playerIdx === 0 ? 'P1' : 'P2') : 'YOU',
    name: ctx.mode === 'two-player' ? `Player ${playerIdx + 1}` : 'You',
  });
  ctx.state.perCar.push(ctx.cars[ctx.cars.length - 1]);
}

function addAICar(ctx, color, gridIdx, skill, archetype = 'gt', driver = null, driverIdx = gridIdx) {
  const car = createCar(ctx.world, ctx.materials, { color, archetype, sheet: 1024 });
  ctx.scene.add(car.visual.root);
  car.visual.wheels.forEach((w) => ctx.scene.add(w));
  const spawn = gridSpawn(ctx.track, gridIdx, car.stance);
  car.reset(spawn.position, spawn.yaw);
  const ai = createAIDriver(ctx.track, { skill });
  ctx.cars.push({
    car, color, gridIdx, skill,
    isPlayer: false,
    ai,
    reactionS: aiReactionS(driverIdx, skill),
    state: carState(),
    label: 'AI',
    code: driver?.code ?? 'AI',
    name: driver?.name ?? 'AI',
  });
  ctx.state.perCar.push(ctx.cars[ctx.cars.length - 1]);
}

function showGridPositions(ctx) {
  const sorted = [...ctx.cars].sort((a, b) => a.gridIdx - b.gridIdx);
  const primary = ctx.cars[ctx.primaryPlayerIdx];
  ctx.hud.setPosition(sorted.indexOf(primary) + 1, sorted.length);
  ctx.hud.setStandings(sorted.map(c => ({ name: c.code, color: c.color, isPlayer: c.isPlayer })));
}

// Height to place a chassis at when it is being put ON the road rather than
// dropped onto it. `STATIC_CHASSIS_HEIGHT` is derived from the spring rate in
// stance.js, so the suspension is already in equilibrium on the first world
// step: the raycast finds the ground, the compression it measures is exactly
// the one that balances the car's weight, and nothing moves.
//
// Both spawn paths used to use a flat +1.0 instead, which is 32 cm above the
// settled chassis with the springs hanging at full droop — the whole field
// visibly fell onto the circuit and bounced for the first third of a second of
// every race, and a rescued car did the same mid-lap. See ROUTINE.md,
// 2026-07-29.
//
// The height is the car's own: every package carries its centre of mass at a
// different height over the same wheels (`stance.js`), so a spawn at the
// default car's figure would drop or bury a car with a different one.
function chassisSpawnY(roadY, stance) {
  return roadY + (stance?.chassisHeight ?? STATIC_CHASSIS_HEIGHT);
}

function gridSpawn(track, idx, stance = null) {
  // Match the visual grid: alternating sides, 7 m apart, behind the line.
  const back = -2.8 - idx * 7.0;
  const lat = (idx % 2 === 0 ? 1 : -1) * 2.5;
  const f = track.frames[0];
  return {
    position: new THREE.Vector3()
      .copy(f.pos)
      .add(f.tan.clone().multiplyScalar(back))
      .add(f.left.clone().multiplyScalar(lat))
      .setY(chassisSpawnY(f.pos.y, stance)),
    yaw: Math.atan2(f.tan.x, f.tan.z),
  };
}

function destroyCars(ctx) {
  for (const c of ctx.cars) {
    c.input?.dispose();
    c.car.dispose();
    ctx.scene.remove(c.car.visual.root);
    c.car.visual.wheels.forEach((w) => ctx.scene.remove(w));
  }
  ctx.cars = [];
  ctx.weather.clear();
}

// ---------- Time-trial ghost ----------

// Called on every (re)start of a time trial, including the R-key reset, which
// hands the player a fresh state object: reload the best lap (it may be the
// one just driven), put its car back on the grid and start a new recording.
function restartGhost(ctx, entry) {
  const g = ctx.ghost;
  g.state = entry.state;
  g.best = loadGhost(g.trackId, g.carId);
  if (g.best && !g.visual) g.visual = createGhostCar(ctx.scene, g.carId, g.color);
  g.visual?.setGhost(g.best);
  g.recorder = createGhostRecorder();
  g.splits = [];
  g.nextSplit = 1;
  g.prevFrac = null;
  g.result = null;
  g.done = false;
  ctx.hud.showSplits(g.best ? [...g.best.splits, g.best.lapMs] : null);
}

// After the player's lap timing for the frame. The lap clock (now − lapStart)
// is the ghost's clock too: zero until the green, then pushed on by a pause
// or a hidden tab exactly as the player's is.
function updateGhost(ctx, entry, now) {
  const g = ctx.ghost;
  if (g.state !== entry.state) restartGhost(ctx, entry);
  const st = entry.state;
  const tMs = Math.max(0, now - st.lapStart);
  if (ctx.state.started && !g.done) {
    g.recorder.sample(tMs, entry.car.pose.position, entry.car.pose.quaternion);
    const frac = st.lastT;
    if (g.prevFrac !== null && crossedSplit(g.prevFrac, frac, g.nextSplit)) {
      const i = g.nextSplit - 1;
      g.splits[i] = tMs;
      const target = g.best?.splits[i];
      ctx.hud.setSplit(i, tMs, target == null ? null : tMs - target);
      g.nextSplit++;
    }
    g.prevFrac = frac;
  }
  if (st.finished && !g.done) {
    // A time trial is one lap, so the lap just finished is the best of the run.
    g.done = true;
    const lapMs = st.bestMs;
    const previousMs = g.best?.lapMs ?? null;
    ctx.hud.setSplit(GHOST_SECTORS - 1, lapMs, previousMs == null ? null : lapMs - previousMs);
    const isBest = previousMs == null || lapMs < previousMs;
    // A lap timed without the lights going out (a probe's teleport) has no
    // recording to keep.
    const lap = isBest && ctx.state.started ? g.recorder.finish(lapMs, g.splits) : null;
    const saved = lap ? saveGhost(g.trackId, g.carId, lap) : false;
    g.result = { lapMs, previousMs, isBest, saved };
  }
  g.visual?.update(tMs, entry.car.pose.position);
}

function disposeGhost(ctx) {
  ctx.ghost?.visual?.dispose();
  ctx.ghost = null;
}

// ---------- Loop ----------

const fixedDt = 1 / 120;
let acc = 0;
const between = new THREE.Vector3();

function tick(ctx, dt, now) {
  acc += dt;

  // Camera aspect — kept in sync with the active layout so switching modes
  // doesn't leave the projection stretched.
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  if (ctx.mode === 'two-player') {
    const halfW = Math.floor(winW / 2);
    ctx.camera.aspect = halfW / winH;
    ctx.camera2.aspect = (winW - halfW) / winH;
  } else {
    ctx.camera.aspect = winW / winH;
  }

  // ---- Race start sequence ----
  // Runs before the driving loop so `started` is settled for this frame. While
  // the lights are on, every car's lap clock is re-stamped each frame, so the
  // race time starts at zero on the green rather than at mode load. Lap
  // detection itself is left running — a held car cannot reach the line, and
  // gating it would only add a way for the timing to get stuck.
  // `startT` keeps running past the green: it is the clock each driver's
  // reaction is measured against, not just the light sequence's own timer.
  ctx.state.startT += dt;
  if (!ctx.state.started) {
    const t = ctx.state.startT;
    const lit = t < START_LEAD_IN
      ? 0
      : Math.min(START_COLUMNS,
        Math.floor((t - START_LEAD_IN) / START_LIGHT_STEP) + 1);
    if (t >= START_SEQUENCE_S) {
      ctx.state.started = true;
      ctx.state.lightsLit = 0;
      ctx.track.startLights.set(0);
      ctx.hud.setStartLights(0, true);
      ctx.hud.flashBanner('GO', 1100);
    } else if (lit !== ctx.state.lightsLit) {
      ctx.state.lightsLit = lit;
      ctx.track.startLights.set(lit);
      ctx.hud.setStartLights(lit);
    }
    // The frame's OWN timestamp, not a fresh reading. `updateLapTiming` below
    // displays `now - lapStart`, and a second `performance.now()` here would
    // stamp the clock at the top of the frame and read it back at the bottom —
    // so the HUD showed however many milliseconds this frame's physics and
    // render happened to take (a jittering 0.002–0.008 s) instead of 0.000.
    for (const c of ctx.cars) {
      c.state.lapStart = now;
      c.state.raceStart = now;
    }
  }

  // Drive each car
  const allCars = ctx.cars.map((c) => c.car);
  for (const c of ctx.cars) {
    let cmd = null;
    if (c.isPlayer) {
      cmd = c.input.update(dt);
      if (c.input.consumeToggle()) c.chase.cycle();
      if (c.input.consumeLineToggle() && ctx.mode !== 'two-player') {
        ctx.lineAid = !ctx.lineAid;
        ctx.racingLine.setVisible(ctx.lineAid);
        if (!ctx.lineAid) ctx.hud.hidePace();
      }
      if (c.input.consumeSoundToggle() && ctx.audio) {
        const muted = ctx.audio.toggleMute();
        ctx.hud.flashBanner(muted ? 'SOUND OFF' : 'SOUND ON', 900);
      }
      if (c.input.consumeReset()) {
        const grid = createStartingGrid(ctx.mode, ctx.cars.length);
        for (const [idx, cc] of ctx.cars.entries()) {
          cc.gridIdx = grid[idx];
          const sp = gridSpawn(ctx.track, cc.gridIdx, cc.car.stance);
          cc.car.reset(sp.position, sp.yaw);
          cc.state = carState();
          // A new grid must not inherit a previous pass, lane or recovery.
          if (cc.ai) cc.ai = createAIDriver(ctx.track, { skill: cc.skill });
        }
        ctx.weather.clear();
        ctx.state.finishOrder = [];
        ctx.state.finishShown = false;
        // Back on the grid — run the lights again.
        ctx.state.startT = 0;
        ctx.state.started = false;
        ctx.state.lightsLit = -1;
        ctx.hud.setLap(1, ctx.state.totalLaps);
        ctx.hud.setBest(null);
        ctx.hud.setLapTime(0);
        ctx.hud.clearAnnouncements();
        if (ctx.mode === 'quick-race') showGridPositions(ctx);
        hideFinish();
      }
      if (c.input.consumeRescue()) {
        rescueCar(ctx.track, c.car);
      }
    }
    // Held until this driver's own reaction to the green has elapsed. Computed
    // after the input block on purpose: a reset rewinds `startT`, and the whole
    // field has to go back on the hold in the same frame.
    //
    // A held AI is NOT asked for a command at all, and that is load-bearing
    // rather than an optimisation. `ai.update`'s stuck-recovery arms whenever a
    // car is throttle-pinned and stationary — exactly what being held on the
    // grid looks like from inside the driver. Polling it through a 4.2 s hold
    // wound the recovery up and every AI came off the line in REVERSE, running
    // ~4.3 m backwards before it found first gear. See ROUTINE.md, 2026-07-31.
    // A driver waiting on the lights is not driving, so do not ask them to.
    if (ctx.state.startT < START_SEQUENCE_S + c.reactionS) cmd = GRID_HOLD;
    else if (!c.isPlayer) cmd = c.ai.update(c.car, allCars, dt);
    c.car.applyControls(cmd, dt, wheelSurfaces(ctx.track, c.car));
  }

  // Step physics
  while (acc >= fixedDt) {
    ctx.world.step(fixedDt);
    acc -= fixedDt;
  }

  // Update visuals from physics, drawn at the accumulator's fraction between
  // the last two steps so motion stays continuous whatever the frame rate
  // (see the render-state interpolation note in car.js).
  const alpha = acc / fixedDt;
  for (const c of ctx.cars) { c.car.update(alpha); c.car.visual.place(placeOnLap(ctx.track, c.car.pose.position)); }

  // Containment failsafe — the barrier walls should make this unreachable,
  // but if a car ever ends up beyond the armco line (or under the world),
  // put it back on the track rather than letting it drive off the map.
  for (const c of ctx.cars) enforceBounds(ctx.track, c.car);

  // Update each player's chase camera. It follows the pose the car is DRAWN
  // at, not the raw physics body: the two differ by up to a physics step, and
  // a camera aimed at the body made the rendered car jitter in the frame.
  for (const c of ctx.cars) {
    if (!c.isPlayer) continue;
    const v = c.car.body.velocity;
    const speedKmh = Math.hypot(v.x, v.y, v.z) * 3.6;
    c.chase.update(dt, c.car.pose, speedKmh);
  }

  const watched = ctx.cars[ctx.primaryPlayerIdx], deep = ctx.mode !== 'two-player' && ctx.graphics.preset !== 'performance';
  ctx.weather.update(dt, allCars, (car) => sprayScale(ctx, car), {
    deep, followed: deep && watched?.chase?.getMode() !== TV ? watched.car : null,
    // The road that fills the picture lies between the camera and its car.
    place: watched ? placeOnLap(ctx.track, between.lerpVectors(ctx.camera.position, watched.car.pose.position, 0.5)) : 0,
  });

  // Keep the tight shadow frustum on the primary car, led up the road the
  // camera is looking along; television looks at the car itself. Split screen
  // aims it for each view as it draws.
  const focusCar = ctx.cars[ctx.primaryPlayerIdx], onTv = focusCar?.chase?.getMode() === TV;
  if (focusCar && ctx.mode !== 'two-player') {
    ctx.updateShadowTarget(focusCar.car.pose.position, onTv ? null : ctx.camera, focusCar.chase?.lane() ?? null);
  }

  // Sound, from this frame's driving state, heard from the primary camera.
  if (ctx.audio) ctx.audio.update(dt, { camera: ctx.camera });

  // Update HUD with the primary player's stats.
  const primary = ctx.cars[ctx.primaryPlayerIdx];
  if (primary && primary.isPlayer) {
    const t = primary.car.telemetry;
    ctx.hud.setSpeed(t.speedKmh, t.gearLabel, t.rpmFrac);
    updateLapTiming(primary, ctx.track, ctx.hud, ctx.state, now);
    if (ctx.ghost) updateGhost(ctx, primary, now);
    ctx.hud.setWrongWay(!primary.state.finished && isWrongWay(ctx.track, primary.car));

    // Perfect-line aid: recolour the line against the player's current speed
    // and show the ideal speed for where they are right now.
    if (ctx.lineAid) {
      ctx.racingLine.setVisible(!onTv);     // painted for the driver alone
      const v = primary.car.body.velocity;
      const speedMs = Math.hypot(v.x, v.z);
      ctx.racingLine.update(speedMs, primary.car.body.position, carHeading(primary.car.body.quaternion));
      const target = ctx.racingLine.profile[
        nearestFrameIndex(ctx.track, primary.car.body.position)];
      ctx.hud.setPace(target * 3.6, (speedMs - target) * 3.6);
    }
  }

  // Update non-primary cars' lap timing too (for race position).
  for (const c of ctx.cars) {
    if (c === primary) continue;
    updateLapTimingSilently(c, ctx.track, ctx.state, now);
  }

  // Race positions
  if (ctx.mode === 'quick-race') {
    const sorted = [...ctx.cars].sort(ctx.state.started
      ? (a, b) => b.state.progress - a.state.progress
      : (a, b) => a.gridIdx - b.gridIdx);
    const playerPos = sorted.indexOf(primary) + 1;
    ctx.hud.setPosition(playerPos, ctx.cars.length);
    ctx.hud.setStandings(sorted.map((c) => ({ name: c.code, color: c.color, isPlayer: c.isPlayer })));
  }
  ctx.hud.setHint(ctx.state.startT < START_SEQUENCE_S + 6);

  // Finish — show the results overlay once the race is over. Two-player ends as
  // soon as anyone crosses the final line; solo modes end when the player does.
  const raceOver = ctx.mode === 'two-player'
    ? ctx.state.finishOrder.length >= 1
    : primary && primary.state.finished;
  if (raceOver && !ctx.state.finishShown) {
    ctx.state.finishShown = true;
    ctx.hud.setWrongWay(false);
    showFinish(ctx);
  }

  // Mini-map
  ctx.hud.drawMinimap(ctx.cars.map((c) => ({
    pos: c.car.body.position,
    color: c.color,
    isPlayer: c.isPlayer,
    heading: c.isPlayer ? carHeading(c.car.body.quaternion) : null,
  })));

  const graphicsLabel = `${ctx.graphics.choice === 'auto' ? 'AUTO · ' : ''}${ctx.graphics.preset.toUpperCase()}`;
  const graphicsStatus = document.getElementById('graphics-status');
  if (graphicsStatus.textContent !== graphicsLabel) graphicsStatus.textContent = graphicsLabel;

  render(ctx);
}

// How much water a car throws up, as drawn. The chase camera rides inside its
// own car's plume, where the full amount would hide the race.
function sprayScale(ctx, car) {
  const own = ctx.cars.find((c) => c.car === car);
  return own?.isPlayer && own.chase.getMode() !== TV ? 0.35 : 1;
}

function render(ctx) {
  if (ctx.mode === 'two-player') {
    renderSplitScreen(ctx);
  } else {
    ctx.composer.render();
  }
}

function renderSplitScreen(ctx) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const halfW = Math.floor(w / 2);
  // Three redraws the shadow map for every render, so each view may as well
  // aim it at its own car. Shared between them and centred on player one, it
  // left player two without a single shadow once the cars were 90 m apart.
  const [one, two] = ctx.cars;

  ctx.renderer.setScissorTest(true);

  // Left — player 1
  ctx.updateShadowTarget(one.car.pose.position, ctx.camera, one.chase?.lane() ?? null);
  ctx.renderer.setViewport(0, 0, halfW, h);
  ctx.renderer.setScissor(0, 0, halfW, h);
  ctx.camera.aspect = halfW / h;
  ctx.camera.updateProjectionMatrix();
  ctx.renderer.render(ctx.scene, ctx.camera);
  ctx.weather.drawDirect(ctx.camera, halfW, h);

  // Right — player 2
  ctx.updateShadowTarget(two.car.pose.position, ctx.camera2, two.chase?.lane() ?? null);
  ctx.renderer.setViewport(halfW, 0, w - halfW, h);
  ctx.renderer.setScissor(halfW, 0, w - halfW, h);
  ctx.camera2.aspect = (w - halfW) / h;
  ctx.camera2.updateProjectionMatrix();
  ctx.renderer.render(ctx.scene, ctx.camera2);
  ctx.weather.drawDirect(ctx.camera2, w - halfW, h);

  // Restore for any subsequent full-screen passes (the next 1P render).
  ctx.renderer.setScissorTest(false);
  ctx.renderer.setViewport(0, 0, w, h);
  ctx.renderer.setScissor(0, 0, w, h);
}

// Forward direction of a chassis in the ground plane, for the minimap arrow
// and the racing line's fade behind the car.
function carHeading(q) {
  const fx = 2 * (q.x * q.z + q.w * q.y);
  const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
  const len = Math.hypot(fx, fz) || 1;
  return { x: fx / len, z: fz / len };
}

function frame() {
  return new Promise((res) => requestAnimationFrame(() => res()));
}

// The whole page goes full screen, not just the canvas, so the HUD and menus
// come along. Requests can be refused (no key gesture, an iframe without
// allowfullscreen, iPhone Safari); the game simply stays windowed.
function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
}

// ---------- Rescue (back to track) ----------

function rescueCar(track, car) {
  const pos = car.body.position;
  const frames = track.frames;
  // Look ahead a few frames so we drop the car back onto the track facing
  // forward, not at the exact nearest point (which can be behind a barrier).
  let bestI = 0;
  let bestD = Infinity;
  for (let i = 0; i < frames.length; i++) {
    const dx = frames[i].pos.x - pos.x;
    const dz = frames[i].pos.z - pos.z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; bestI = i; }
  }
  const aheadI = (bestI + 4) % frames.length;
  const f = frames[aheadI];
  const respawn = new THREE.Vector3(f.pos.x, chassisSpawnY(f.pos.y, car.stance), f.pos.z);
  const yaw = Math.atan2(f.tan.x, f.tan.z);
  car.reset(respawn, yaw);
}

// Auto-rescue any car that escapes the playable area: laterally past the
// armco line (plus a margin so wall contact never triggers it) or fallen
// below the world.
function enforceBounds(track, car) {
  const pos = car.body.position;
  if (pos.y < -2) {
    rescueCar(track, car);
    return;
  }
  const f = track.frames[nearestFrameIndex(track, pos)];
  const lat = Math.abs(
    (pos.x - f.pos.x) * f.left.x + (pos.z - f.pos.z) * f.left.z);
  if (lat > track.armcoOffset + 2.5) rescueCar(track, car);
}

// ---------- Lap timing ----------

// Core lap bookkeeping shared by the HUD-driven player path and the silent
// (AI / 2nd-player) path. Returns the event that just occurred, one of:
//   null | 'lap' | 'final' | 'finish'
function advanceLap(carEntry, track, state, now) {
  const st = carEntry.state;
  if (st.finished) return null;
  const cp = nearestCurveT(track, carEntry.car.body.position);
  if (cp > 0.4 && cp < 0.6) st.sectorReached = true;
  let event = null;
  if (st.sectorReached && st.lastT > 0.92 && cp < 0.08) {
    const lapMs = now - st.lapStart;
    if (st.bestMs == null || lapMs < st.bestMs) st.bestMs = lapMs;
    st.sectorReached = false;
    if (st.lap >= state.totalLaps) {
      // Crossed the line on the final lap — the race is over for this car.
      st.finished = true;
      st.finishMs = now - st.raceStart;
      state.finishOrder.push(carEntry);
      st.lastT = cp;
      // Finished cars sort ahead of everyone, preserving finish order.
      st.progress = state.totalLaps + 100 - (state.finishOrder.length - 1);
      return 'finish';
    }
    st.lap += 1;
    st.lapStart = now;
    event = st.lap === state.totalLaps ? 'final' : 'lap';
  }
  st.lastT = cp;
  st.progress = (st.lap - 1) + cp;
  return event;
}

// `now` is the frame's timestamp, passed in rather than re-read: lap times are
// differences against stamps taken elsewhere in the same frame, and mixing two
// readings folds this frame's own execution time into the answer.
function updateLapTiming(carEntry, track, hud, state, now) {
  const st = carEntry.state;
  const prevBest = st.bestMs;
  const event = advanceLap(carEntry, track, state, now);
  if (st.bestMs !== prevBest) hud.setBest(st.bestMs);
  if (event === 'finish') {
    hud.setLap(state.totalLaps, state.totalLaps);
    hud.flashBanner('FINISH');
  } else if (event === 'final') {
    hud.setLap(st.lap, state.totalLaps);
    hud.flashBanner('FINAL LAP');
  } else if (event === 'lap') {
    hud.setLap(st.lap, state.totalLaps);
    hud.flashBanner(`LAP ${st.lap} / ${state.totalLaps}`);
  }
  if (!st.finished) hud.setLapTime(now - st.lapStart);
}

function updateLapTimingSilently(carEntry, track, state, now) {
  advanceLap(carEntry, track, state, now);
}

function nearestCurveT(track, position) {
  return nearestFrameIndex(track, position) / track.frames.length;
}

// True when the car is driving against the track direction at speed.
function isWrongWay(track, car) {
  const v = car.body.velocity;
  const speed = Math.hypot(v.x, v.z);
  if (speed < 5) return false;
  const tan = track.frames[nearestFrameIndex(track, car.body.position)].tan;
  const align = (v.x * tan.x + v.z * tan.z) / speed;
  return align < -0.25;
}
