import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  smoothstep, fractalNoise, makeNoiseTexture,
  hideFromOverridePasses,
} from './scenery/noise.js';
import { makeTerrain } from './scenery/terrain.js';
import { makeLand } from './scenery/ground/land.js';
import { makeGroundMap } from './scenery/ground/map.js';
import { makeMeadow } from './scenery/ground/meadow.js';
import { prepaintGround } from './scenery/ground/textures.js';
import { makeStripMaterial } from './scenery/ground/strip.js';
import { addDistantMountains, countryStart } from './scenery/mountains.js';
import { CLOUDS } from './scenery/clouds.js';
import { scatterTrees } from './scenery/trees.js';
import { addDesert } from './scenery/desert.js';
import { addArmco, addTireStacks } from './scenery/barriers.js';
import { addGrandstands, addPitComplex } from './scenery/stands.js';
import { planFields, addGroundCover } from './scenery/groundcover.js';
import { addMesas } from './scenery/mesas.js';
import { addTown } from './scenery/city/index.js';
import {
  roadCrownY, buildRoadGeometry, buildEdgeLineGeometry, buildKerb3DGeometry,
  buildKerbCollision,
  addSkidMarks, makeKerbMaterial,
} from './scenery/roadwork.js';
import { makeAsphaltMaterial } from './scenery/ground/asphalt.js';
import { rand, seedCircuit, beginStream } from './scenery/rng.js';
import { segmentsForLength } from './tracks.js';
import { getCarSpec } from './carSpecs.js';
import { idealLineFor } from './idealLine.js';
import { roadMarkingGeometry } from './scenery/roadMarkings.js';
import { wetSurface, GROUND_ORDER } from './rain/surface.js';

// Stable per-circuit seed so a track's hills are the same every reload.
function strSeed(s) {
  let h = 0;
  for (let i = 0; i < String(s).length; i++) h = (h * 31 + String(s).charCodeAt(i)) | 0;
  return (h >>> 0) % 9973;
}

const ROAD_WIDTH_DEFAULT = 14;
const KERB_WIDTH_DEFAULT = 2.0;
const RUNOFF_WIDTH_DEFAULT = 5.5;

/**
 * Build one circuit from a track definition (see tracks.js): a Catmull-Rom
 * centreline the camera/AI sample, plus every visual + physics object the
 * theme calls for. All visuals are parented to a single Group and all physics
 * bodies are tracked, so dispose() can tear the whole circuit down when the
 * player switches tracks. Per-track dimensions and a `theme` flag-set drive
 * which scenery/material variant each piece uses.
 */
export function createTrack(scene, world, materials, def) {
  const ROAD_WIDTH = def.roadWidth ?? ROAD_WIDTH_DEFAULT;
  const KERB_WIDTH = def.kerbWidth ?? KERB_WIDTH_DEFAULT;
  const RUNOFF_WIDTH = def.runoffWidth ?? RUNOFF_WIDTH_DEFAULT;
  const ARMCO_OFFSET = ROAD_WIDTH / 2 + RUNOFF_WIDTH + 0.5;
  const theme = def.theme || {};
  // Bundle the dimensions so the scenery builders can size themselves to this
  // particular circuit (street circuits are narrow with the wall at the kerb,
  // the easy oval is wide with acres of run-off, etc.).
  const D = { id: def.id, road: ROAD_WIDTH, kerb: KERB_WIDTH, runoff: RUNOFF_WIDTH, armco: ARMCO_OFFSET };

  // Bind the scenery RNG to this circuit. Everything scattered below draws
  // from a named, reproducible stream instead of Math.random(), so a circuit
  // rebuilds identically on every load and a screenshot diff only shows what
  // actually changed. See scenery/rng.js — each `beginStream` below isolates
  // one builder, so editing the trees does not move the grandstands.
  seedCircuit(def.id);

  // Every visual object hangs off this one group, and every physics body is
  // recorded in `bodies`, so dispose() can remove the whole circuit cleanly
  // when the player picks another track.
  const group = new THREE.Group();
  scene.add(group);
  const bodies = [];
  let kerbShapes = 0;   // collision boxes the kerbs contributed (reported below)

  const cps = def.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(
    cps, def.closed !== false, def.curveType ?? 'catmullrom', def.tension ?? 0.5);
  // Frame count follows lap length so the spacing stays ~2.2 m on every
  // circuit (see segmentsForLength in tracks.js).
  const frames = sampleCurve(curve, segmentsForLength(curve.getLength()));
  const arcLens = computeArcLengths(frames);
  const curvature = computeCurvature(frames);
  // Frame indices where the run-off is a gravel trap (heavy-braking corners).
  const gravelFrames = new Set();

  // ---- Ground ----
  // Rolling displaced terrain, dead flat inside the circuit corridor (see
  // scenery/terrain.js). `terrain.height(x, z)` is the seat every scenery
  // builder must use so nothing floats over a hollow or sinks into a rise.
  // A town lays its own ground (scenery/city/ground.js); the others stand on land.
  const land = theme.town ? null : makeLand(theme.ground || 'grass');
  const terrain = makeTerrain(frames, {
    ground: theme.ground || 'grass',
    armco: ARMCO_OFFSET,
    seed: strSeed(def.id),
    material: land?.material,
    under: theme.mountains ? countryStart(theme.mountains) : null,
  });
  if (terrain.mesh) { terrain.mesh.userData.wet = 'soil'; group.add(terrain.mesh); }
  D.terrain = terrain;

  const groundBody = new CANNON.Body({
    mass: 0,
    material: materials.groundMat,
  });
  groundBody.addShape(new CANNON.Box(new CANNON.Vec3(2000, 0.5, 2000)));
  groundBody.position.set(0, -0.5, 0);
  world.addBody(groundBody);
  bodies.push(groundBody);

  // ---- Racing-line lateral offset (out-in-out through corners) ----
  // The rubbered groove and the skid marks follow the GT3's ideal line, the
  // same solve the aid draws and the AI drives for that car (idealLine.js);
  // it is cached on these frames, so the GT3's drivers get it for free.
  const lineOffset = idealLineFor({ frames, width: ROAD_WIDTH }, getCarSpec()).offset;

  // ---- Asphalt ribbon with a baked racing groove (vertex colours) ----
  beginStream('asphalt');
  const asphaltMat = makeAsphaltMaterial();
  const roadGeo = buildRoadGeometry(frames, ROAD_WIDTH, lineOffset, arcLens);
  const road = new THREE.Mesh(roadGeo, asphaltMat);
  road.position.y = 0.01;
  road.receiveShadow = true;
  road.userData.wet = 'asphalt';
  group.add(road);

  // Skid marks at the heavy corners, following the groove.
  if (theme.skid !== false) {
    beginStream('skid');
    addSkidMarks(group, frames, curvature, lineOffset, arcLens);
  }

  // White edge lines flush with the actual road edge
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xdcdcd6,
    roughness: 0.7,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const lineWidth = 0.2;
  const lineEdgeOffset = ROAD_WIDTH / 2 - lineWidth / 2 - 0.05;
  const lineLeft = new THREE.Mesh(
    buildEdgeLineGeometry(frames, lineEdgeOffset, lineWidth),
    lineMat
  );
  lineLeft.position.y = 0.016;
  group.add(lineLeft);
  const lineRight = new THREE.Mesh(
    buildEdgeLineGeometry(frames, -lineEdgeOffset, lineWidth),
    lineMat
  );
  lineRight.position.y = 0.016;
  group.add(lineRight);
  // Without this the paint stays sunlit where a shadow crosses the road.
  lineLeft.receiveShadow = lineRight.receiveShadow = true;
  lineLeft.userData.wet = lineRight.userData.wet = 'paint';

  // ---- Profiled 3D kerbs with rumble ripples at every corner ----
  // Threshold ≈ corners tighter than ~150 m radius, padded a few frames out.
  let kerbActive = null;
  if (theme.kerbs !== false) {
    beginStream('kerb');
    const kerbMat = makeKerbMaterial();
    kerbActive = computeKerbActive(curvature, 0.00045, 8);
    for (const side of [+1, -1]) {
      const kerb = new THREE.Mesh(
        buildKerb3DGeometry(frames, side * ROAD_WIDTH / 2, KERB_WIDTH, side, kerbActive, arcLens),
        kerbMat
      );
      kerb.receiveShadow = true;
      kerb.castShadow = false;
      // Named so a probe can raycast the drawn kerb and compare it with the
      // collision slabs built from the same runs (physics-test.mjs).
      kerb.name = 'kerb';
      kerb.userData.side = side;
      kerb.userData.wet = 'paint';
      group.add(kerb);
    }
    kerbShapes = buildKerbPhysics(
      world, frames, arcLens, ROAD_WIDTH, KERB_WIDTH, kerbActive, materials, bodies);
  }

  // ---- What lies beside the road (natural-surface circuits) ----
  // A coated strip behind each kerb, gravel outside the hardest corners, and
  // the map the ground and its grass are drawn from.
  let map = null;
  if (land) {
    const STRIP = 1.1, foot = KERB_WIDTH + 0.08;
    if (kerbActive) addStrip(group, frames, arcLens, kerbActive, ROAD_WIDTH / 2 + foot, STRIP, makeStripMaterial(theme.ground));
    map = makeGroundMap(frames, {
      half: ROAD_WIDTH / 2, armco: ARMCO_OFFSET, line: lineOffset,
      beside: (k) => (kerbActive?.[k] ? foot + STRIP : 0),
      traps: theme.gravel ? findGravelTraps(frames, curvature, gravelFrames) : [],
    });
    land.lay(map);
  }

  // Start/finish line
  const sfTex = makeStartFinishTexture();
  // One offset unit above the grid paint: the first row's front outline lies
  // under the chequer, and at equal height and offset the two would z-fight.
  const sfMat = new THREE.MeshStandardMaterial({
    map: sfTex, roughness: 0.6,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const sf = new THREE.Mesh(roadMarkingGeometry(frames[0], ROAD_WIDTH, 1.6, ROAD_WIDTH / 2), sfMat);
  sf.name = 'road-marking-finish';
  sf.receiveShadow = true;
  sf.userData.wet = 'paint';
  group.add(sf);

  // Painted starting grid behind the line, seated on the same crown.
  addStartingGrid(group, frames[0], ROAD_WIDTH);

  // Start/finish gantry (carries the five-column start-light rig)
  const startLights = addStartGantry(group, frames[0], ROAD_WIDTH);

  // ---- Outer barrier (visual) — style varies by circuit ----
  beginStream('barrier');
  // A town brings walls of its own.
  if (!theme.town) addArmco(group, frames, ARMCO_OFFSET, { style: theme.barrier || 'armco', terrain });

  // Tire stacks at high-curvature corner exits
  if (theme.tireStacks) {
    beginStream('tireStacks');
    addTireStacks(group, frames, curvature, ARMCO_OFFSET - 1.4);
  }

  // Sponsor boards behind the barrier
  if (theme.sponsors) {
    beginStream('sponsors');
    addSponsorBoards(group, frames, ARMCO_OFFSET + 1.6);
  }

  // Pit complex + debris fencing along the main straight
  // D: complex slides out on wide circuits
  const firstBuilding = group.children.length;
  if (theme.pit) { beginStream('pit'); addPitComplex(group, frames[0], D); }
  if (theme.catchFence) addCatchFence(group, frames, D);

  // Brake-distance marker boards before the heavy corners
  if (theme.brakeMarkers) addBrakeMarkers(group, frames, curvature, D);

  // ---- Scenery (theme-selected) ----
  beginStream('groundCover');
  const fields = planFields(frames, D, theme.ground || 'grass');
  const shade = (cover) => { terrain.shade(cover); map?.wood(cover); };
  let forest = theme.trees ? scatterTrees(group, frames, { ...theme.trees, hedges: fields.hedges, terrain: { ...terrain, shade } }) : null;
  const meadow = land && theme.ground !== 'sand' ? makeMeadow(group, { land, terrain }) : null;
  let country = null;
  const standing = scene.userData.shade;             // standingShade.js
  const mirrored = scene.userData.skyline;           // skyline.js
  // The trees near a camera are models, and grass stands only near it: both
  // are put in place before each view. What the GPU draws for itself once, it
  // draws before the first.
  scene.onBeforeRender = (renderer, _scene, camera) => { country?.show(renderer); forest?.show(renderer, camera); meadow?.show(camera); standing?.show(renderer); mirrored?.show(renderer); town?.show(renderer); };
  const town = theme.town ? addTown(group, frames, D) : null;
  if (town) forest = town.forest;
  if (theme.crosswalks) addCrosswalks(group, frames, curvature, ROAD_WIDTH);
  if (theme.mountains) { beginStream('mountains'); country = addDistantMountains(group, theme.mountains, terrain); }
  if (theme.grandstands) { beginStream('grandstands'); addGrandstands(group, frames, D); }
  if (theme.desert) forest = addDesert(group, frames, D);
  if (theme.farmland) { beginStream('farmland'); addFarmland(group, frames, D); }
  if (theme.huts) { beginStream('huts'); addAlpineHuts(group, frames, D); }
  if (theme.marshals) addMarshalPosts(group, frames, curvature, D);
  beginStream('fieldwork');
  addGroundCover(group, frames, D, fields);
  if (map) for (const o of group.children.slice(firstBuilding)) map.build(o);
  // Physics walls along the barrier line
  buildBarrierPhysics(world, frames, ARMCO_OFFSET, materials, bodies);

  // ---- Atmosphere: per-circuit fog tint/depth ----
  const fog = theme.fog ? new THREE.Fog(theme.fog[0], theme.fog[1], theme.fog[2]) : scene.fog;
  scene.fog = fog;
  // The sky's horizon IS the fog colour, so far terrain melts into it.
  scene.userData.sky?.setAtmosphere({ horizon: theme.fog?.[0], ...theme.sky });

  const spawn = {
    position: new THREE.Vector3()
      .copy(frames[0].pos)
      .add(frames[0].tan.clone().multiplyScalar(-6))
      .add(new THREE.Vector3(0, 1.0, 0)),
    yaw: Math.atan2(frames[0].tan.x, frames[0].tan.z),
  };

  layGround(group);
  standing?.fit(group, frames);
  mirrored?.fit(group, frames, country?.map, theme.desert ? 0x7d7a52 : 0x3a4a24);

  function dispose() {
    scene.onBeforeRender = () => {};
    standing?.clear(); mirrored?.clear();
    scene.remove(group);
    disposeObject3D(group);
    for (const b of bodies) world.removeBody(b);
  }

  return {
    id: def.id,
    name: def.name,
    // Every visual the circuit owns, under one node. Exposed so a probe can
    // walk the built scenery (physics-test fingerprints it to prove the
    // scatter is reproducible); dispose() tears down this same group.
    group,
    fog,
    // What the sky over it holds on a dry day (scenery/clouds.js).
    clouds: theme.clouds === false ? null : CLOUDS[def.id] ?? CLOUDS.gp,
    curve,
    frames,
    spawn,
    width: ROAD_WIDTH,
    kerbWidth: KERB_WIDTH,
    // Per-frame flag for "this bit of circuit has a kerb", plus how many
    // collision boxes they cost. Exposed so a probe can pick a kerbed corner
    // without guessing at the curvature threshold (physics-test.mjs).
    kerbActive,
    kerbShapes,
    // The gantry's start-light rig: `set(n)` lights the first n of five red
    // columns (0 = all out = go). Driven by the race-start sequence in main.js.
    startLights,
    // What lies where on the ground (scenery/ground/map.js); null in the city.
    ground: map,
    armcoOffset: ARMCO_OFFSET,
    // Lateral offset (m, +left) of the baked racing groove per frame: the
    // GT3's ideal line. The aid and the AI take each car's own from
    // idealLine.js, which the groove's solve already seeded.
    racingLineOffset: lineOffset,
    // Gravel traps will register frame ranges here (filled by scenery pass).
    isGravel: (frameIdx) => gravelFrames.has(frameIdx),
    length: curve.getLength(),
    dispose,
  };
}

// Everything laid flat on the ground is drawn after the scenery and the cars,
// and can get wet: in the rain it mirrors what is already in the frame (see
// rain/surface.js). Bare earth and grass only darken.
function layGround(group) {
  const wetted = new Set();
  const lay = (o, kind) => {
    if (o.isMesh && kind) {
      if (kind !== 'soil') o.renderOrder = GROUND_ORDER;
      if (!wetted.has(o.material)) { wetted.add(o.material); wetSurface(o.material, kind); }
    }
    for (const child of o.children) lay(child, child.userData.wet ?? kind);
  };
  lay(group, null);
}

// Tear down a track group: dispose every geometry, material and texture it
// owns so switching circuits doesn't leak GPU memory.
function disposeObject3D(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    for (const material of [o.material, o.customDepthMaterial].flat()) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

// ---------- Geometry utilities ----------

function sampleCurve(curve, segments) {
  const frames = [];
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const left = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    frames.push({ t, pos, tan, left });
  }
  return frames;
}

function computeArcLengths(frames) {
  const lens = [0];
  for (let i = 1; i < frames.length; i++) {
    lens.push(lens[i - 1] + frames[i].pos.distanceTo(frames[i - 1].pos));
  }
  return lens;
}

function computeCurvature(frames) {
  const n = frames.length;
  const c = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t1 = frames[i].tan;
    const t2 = frames[(i + 1) % n].tan;
    c[i] = 1.0 - t1.dot(t2);
  }
  const smoothed = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += c[(i + k + n) % n];
    smoothed[i] = s / 7;
  }
  return smoothed;
}

function computeKerbActive(curvature, threshold, dilate) {
  const n = curvature.length;
  const seed = new Array(n).fill(false);
  for (let i = 0; i < n; i++) seed[i] = curvature[i] > threshold;
  const out = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    for (let k = -dilate; k <= dilate; k++) {
      if (seed[(i + k + n) % n]) { out[i] = true; break; }
    }
  }
  // Close short holes between runs. Two corners whose dilated zones stop
  // just short of each other left a one- or two-frame gap (~2-4 m) in the
  // mask, and since both the drawn kerb and its collision slab ramp OUT at a
  // run's ends, that gap became a break in the kerb with a wheel-sized hole
  // in the physics. No circuit paints a 2 m break in a kerb: anything under
  // `minGap` frames (~26 m) is one kerb.
  const minGap = 12;
  for (let i = 0; i < n; i++) {
    if (out[i] || !out[(i - 1 + n) % n]) continue;      // start of a hole
    let len = 0;
    while (len < n && !out[(i + len) % n]) len++;
    if (len < minGap && len < n) {
      for (let k = 0; k < len; k++) out[(i + k) % n] = true;
    }
  }
  return out;
}

// Gravel outside the corners that are braked for hardest: which frames, on
// which side. `gravelFrames` is what a wheel off the road asks (surfaces.js).
function findGravelTraps(frames, curvature, gravelFrames) {
  const n = frames.length, zones = [];
  for (let i = 0; i < n;) {
    if (curvature[i] <= 0.0045) { i++; continue; }
    let j = i, peak = 0;
    while (j < n && curvature[j] > 0.002) peak = Math.max(peak, curvature[j++]);
    if (j - i > 6) zones.push({ from: Math.max(0, i - 14), to: Math.min(n - 1, j + 8), peak });
    i = j + 10;
  }
  return zones.sort((a, b) => b.peak - a.peak).slice(0, 6).map(({ from, to }) => {
    const mid = Math.floor((from + to) / 2), t1 = frames[mid].tan, t2 = frames[(mid + 1) % n].tan;
    for (let k = from; k <= to; k++) gravelFrames.add(k % n);
    return { from, to, side: t1.x * t2.z - t1.z * t2.x > 0 ? 1 : -1 };     // away from the turn
  });
}

// The coated strip behind the kerbs: one ribbon per run, metres in its uvs.
function addStrip(group, frames, arcLens, active, offset, width, material) {
  const n = frames.length, position = [], uv = [], index = [], total = arcLens[n - 1] + frames[n - 1].pos.distanceTo(frames[0].pos);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (!active[i] || !active[j]) continue;
    for (const side of [1, -1]) {
      const o = position.length / 3;
      for (const [f, along] of [[frames[i], arcLens[i]], [frames[j], j ? arcLens[j] : total]]) for (const d of [offset, offset + width]) {
        position.push(f.pos.x + f.left.x * d * side, 0.012, f.pos.z + f.left.z * d * side); uv.push(d - offset, along);
      }
      index.push(...(side > 0 ? [o, o + 1, o + 2, o + 1, o + 3, o + 2] : [o, o + 2, o + 1, o + 1, o + 2, o + 3]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index); geometry.computeVertexNormals();
  const strip = new THREE.Mesh(geometry, material);
  strip.name = 'painted-runoff'; strip.receiveShadow = true; strip.userData.wet = 'paint';
  group.add(strip);
}

// ---------- Materials ----------

/** Paint the ground of the circuits not yet visited in idle time. */
export function prepaintGroundTiles() {
  prepaintGround();
}

function makeStartFinishTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 2; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#000000';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Scenery textures ----------
function makeCrowdTexture() {
  const w = 256, h = 64;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#23262b'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    const x = rand() * w, y = rand() * h;
    const hue = Math.floor(rand() * 360);
    ctx.fillStyle = `hsl(${hue},${40 + rand() * 40}%,${45 + rand() * 30}%)`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A handful of faux sponsor logos (geometric mark + wordmark).
function makeSponsorTextures() {
  const words = ['VELOCE', 'APEX', 'NITRO', 'AERO', 'TORQUE', 'VORTEX', 'RACE1', 'FLUX'];
  const bg = ['#e8e8ea', '#101418', '#c41e1e', '#1e40af', '#059669', '#f5b301', '#0891b2', '#7c3aed'];
  return words.map((word, i) => {
    const w = 512, h = 80;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg[i % bg.length]; ctx.fillRect(0, 0, w, h);
    const fg = (i % bg.length) === 0 || (i % bg.length) === 5 ? '#16181d' : '#f4f6f8';
    // geometric mark
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(20, 60); ctx.lineTo(50, 18); ctx.lineTo(70, 18); ctx.lineTo(40, 60);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(58, 18, 14, 42);
    ctx.font = 'bold 50px Arial Black, Arial';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, 100, 44);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  });
}

// Long parapet branding strip.
function makeBannerTexture(text) {
  const w = 2048, h = 64;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15181d'; ctx.fillRect(0, 0, w, h);
  // checker ends
  for (const x0 of [0, w - 96]) {
    for (let x = 0; x < 6; x++) {
      for (let y = 0; y < 4; y++) {
        ctx.fillStyle = (x + y) % 2 ? '#e8e8e8' : '#15181d';
        ctx.fillRect(x0 + x * 16, y * 16, 16, 16);
      }
    }
  }
  ctx.fillStyle = '#e8eaee';
  ctx.font = 'bold 40px Arial Black, Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '14px';
  ctx.fillText(text, w / 2, h / 2 + 2);
  ctx.fillStyle = '#c41e1e';
  ctx.fillRect(w / 2 - 460, h - 8, 920, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Brake-distance board (white field, red number).
function makeMarkerTexture(label) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f3f5'; ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#c41e1e'; ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 178);
  ctx.fillStyle = '#c41e1e';
  ctx.font = 'bold 104px Arial Black, Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 102);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Back of a trackside hoarding: weathered galvanised sheet with panel seams
// and two horizontal support rails — what cameras behind the board see.
function makeBoardBackTexture() {
  const w = 512, h = 96;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7e8288'; ctx.fillRect(0, 0, w, h);
  // vertical sheet panels with a dark seam between each
  for (let x = 0; x < w; x += 64) {
    ctx.fillStyle = (x / 64) % 2 ? '#787c82' : '#83878d';
    ctx.fillRect(x, 0, 64, h);
    ctx.fillStyle = 'rgba(30,32,36,0.45)';
    ctx.fillRect(x, 0, 2, h);
  }
  // rain-grime streaks running down the sheets
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    ctx.fillStyle = `rgba(40,44,48,${0.04 + rand() * 0.08})`;
    ctx.fillRect(x, 0, 1 + rand() * 3, h);
  }
  // two horizontal steel rails with a catch-light above and shadow below
  for (const y of [h * 0.26, h * 0.74]) {
    ctx.fillStyle = '#565a60'; ctx.fillRect(0, y - 4, w, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, y - 4, w, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y + 5, w, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------- Scenery ----------

// Ground height at a world point, or 0 when the circuit has no terrain object
// (a few callers run before it is built). Every scenery builder that places
// anything beyond `terrain.flatR` from the centreline must go through this —
// the ground is no longer a flat plane, so a hard-coded y=0 floats or sinks.
function groundY(D, x, z) {
  return D && D.terrain ? D.terrain.height(x, z) : 0;
}

// A horizontal quad DRAPED over the terrain: a flat PlaneGeometry the size of a
// crop field would bury half of itself in a rise and hover over the next
// hollow, so the patch is subdivided and every vertex is dropped onto the
// ground. `lift` keeps it just clear of the terrain skin (z-fighting).
function drapeQuad(D, px, pz, w, d, rotY, lift = 0.05, cell = 9) {
  const nx = Math.max(1, Math.round(w / cell));
  const nz = Math.max(1, Math.round(d / cell));
  const geo = new THREE.PlaneGeometry(w, d, nx, nz);
  geo.rotateX(-Math.PI / 2);
  if (rotY) geo.rotateY(rotY);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + px, z = pos.getZ(i) + pz;
    pos.setY(i, groundY(D, x, z) + lift);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Distance from a ground point to the nearest sampled centreline frame.
// Every scenery builder must clear the WHOLE circuit with this (its own
// footprint radius + the barrier offset + a margin) — checking only the local
// frame is how buttes and buildings ended up standing on other road sections.
function distToTrack(frames, x, z) {
  let min = Infinity;
  for (let k = 0; k < frames.length; k += 2) {
    const p = frames[k].pos;
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < min) min = d;
  }
  return Math.sqrt(min);
}

// True if an axis-aligned rectangle (grown by `margin` on every side) holds
// no sampled centreline point — the honest "does this footprint touch ANY
// part of the circuit corridor" test.
function rectClearOfTrack(frames, px, pz, hw, hd, margin) {
  for (let k = 0; k < frames.length; k += 2) {
    const p = frames[k].pos;
    if (Math.abs(p.x - px) < hw + margin && Math.abs(p.z - pz) < hd + margin) return false;
  }
  return true;
}

function addCatchFence(scene, frames, D) {
  // Galvanised posts + dark woven-wire mesh: real debris fencing reads as a
  // faint grey veil, not white plastic tape.
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3f4449, roughness: 0.55, metalness: 0.75,
  });
  const meshMat = new THREE.MeshStandardMaterial({
    color: 0x24272b,
    roughness: 0.8,
    metalness: 0.3,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Collect frames on the start straight by arc distance from the line
  // (−55 m behind it to +135 m past it), whatever its world position — the
  // old world-coordinate test only matched circuits whose straight sat at x≈0.
  const arcs = computeArcLengths(frames);
  const total = arcs[frames.length - 1] +
    frames[0].pos.distanceTo(frames[frames.length - 1].pos);
  const idxs = [];
  for (let i = 0; i < frames.length; i++) {
    if (arcs[i] < 135 || arcs[i] > total - 55) idxs.push(i);
  }
  if (!idxs.length) return;

  // The straight crosses the lap seam, so the collected indices form up to
  // two contiguous runs. Stitch quads within a run only: a quad bridging the
  // gap spanned the whole straight with flipped winding, and the averaged
  // normals at the seam rendered as a solid black slab in the fence.
  const runs = [];
  let run = [idxs[0]];
  for (let k = 1; k < idxs.length; k++) {
    if (idxs[k] === idxs[k - 1] + 1) run.push(idxs[k]);
    else { runs.push(run); run = [idxs[k]]; }
  }
  runs.push(run);
  // If the runs meet across the frame-array seam, join them into one so the
  // fence has no gap at the start line.
  if (runs.length > 1) {
    const first = runs[0], last = runs[runs.length - 1];
    if (first[0] === 0 && last[last.length - 1] === frames.length - 1) {
      runs[0] = last.concat(first);
      runs.pop();
    }
  }

  const postGeo = new THREE.BoxGeometry(0.14, 3.1, 0.14);
  const posts = new THREE.InstancedMesh(postGeo, postMat, idxs.length * 2);
  posts.castShadow = true;
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const s4 = new THREE.Vector3(1, 1, 1);
  let pi = 0;

  for (const sign of [+1, -1]) {
    for (const runIdxs of runs) {
      const positions = [];
      const normals = [];
      const indices = [];
      let vi = 0;
      for (let k = 0; k < runIdxs.length; k++) {
        const f = frames[runIdxs[k]];
        const p = f.pos.clone().add(f.left.clone().multiplyScalar(sign * (D.armco + 0.45)));
        if (k % 2 === 0) {
          q4.setFromEuler(new THREE.Euler(0, Math.atan2(f.tan.x, f.tan.z), 0));
          m4.compose(new THREE.Vector3(p.x, 1.55, p.z), q4, s4);
          posts.setMatrixAt(pi++, m4);
        }
        positions.push(p.x, 0.85, p.z, p.x, 3.05, p.z);
        // Analytic normal facing back at the track — averaging face normals
        // is what let the seam quad zero them out.
        const nx = -sign * f.left.x, nz = -sign * f.left.z;
        normals.push(nx, 0, nz, nx, 0, nz);
        if (k > 0) indices.push(vi - 2, vi, vi - 1, vi - 1, vi, vi + 1);
        vi += 2;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
      g.setIndex(indices);
      const fence = new THREE.Mesh(g, meshMat);
      // Keep the translucent weave out of the GTAO prepass, where it would
      // land as an opaque wall and darken everything seen through it.
      hideFromOverridePasses(fence);
      scene.add(fence);
    }
  }
  posts.count = pi;
  posts.instanceMatrix.needsUpdate = true;
  scene.add(posts);
}

// 100 m / 50 m braking boards before the heaviest corners.
function addBrakeMarkers(scene, frames, curvature, D) {
  const n = frames.length;
  const zones = [];
  let i = 0;
  while (i < n) {
    if (curvature[i] > 0.0045) {
      let j = i, peak = 0;
      while (j < n && curvature[j] > 0.002) { peak = Math.max(peak, curvature[j]); j++; }
      if (j - i > 6) zones.push({ i0: i, peak });
      i = j + 10;
    } else i++;
  }
  zones.sort((a, b) => b.peak - a.peak);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x5a5e63, roughness: 0.7, metalness: 0.4 });
  // Shared back panel — plain weathered white, so the board is finished from
  // behind instead of showing a mirrored unlit number.
  const backMat = new THREE.MeshStandardMaterial({ color: 0xc9cbcd, roughness: 0.75, metalness: 0 });
  const boardGeo = new THREE.PlaneGeometry(1.15, 0.85);
  for (const z of zones.slice(0, 5)) {
    // outside of the corner
    const t1 = frames[z.i0].tan;
    const t2 = frames[(z.i0 + 4) % n].tan;
    const crossY = t1.x * t2.z - t1.z * t2.x;
    const sign = crossY > 0 ? +1 : -1;
    for (const dist of [100, 50]) {
      // Walk back along the centreline by arc length (frames are ~2.2 m
      // apart, but never assume it).
      let fi = z.i0, walked = 0;
      while (walked < dist) {
        const prev = (fi - 1 + n) % n;
        walked += frames[fi].pos.distanceTo(frames[prev].pos);
        fi = prev;
      }
      const f = frames[fi];
      const pos = f.pos.clone().add(f.left.clone().multiplyScalar(sign * (D.armco - 1.6)));
      const yaw = Math.atan2(f.tan.x, f.tan.z);
      const board = new THREE.Mesh(
        boardGeo,
        new THREE.MeshStandardMaterial({
          map: makeMarkerTexture(String(dist)), roughness: 0.5, metalness: 0,
        })
      );
      board.position.set(pos.x, 1.5, pos.z);
      // PlaneGeometry faces local +z; approaching drivers are behind this
      // frame, so the numbered face must look AGAINST the travel tangent.
      board.rotation.y = yaw + Math.PI;
      board.name = 'brake-marker-face';
      board.userData.approachTangent = f.tan.toArray();
      board.castShadow = true;
      scene.add(board);
      // Sit the back panel a couple of centimetres behind the face so the
      // two planes never z-fight.
      const back = new THREE.Mesh(boardGeo, backMat);
      back.position.set(pos.x + Math.sin(yaw) * 0.02, 1.5, pos.z + Math.cos(yaw) * 0.02);
      back.rotation.y = yaw;
      scene.add(back);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), postMat);
      post.position.set(pos.x, 0.55, pos.z);
      scene.add(post);
    }
  }
}

// ---------- Track features ----------

function addStartingGrid(scene, startFrame, roadWidth) {
  // Merge all eight outlines and nose bars into two batches instead of 40
  // individual draw calls. Each strip follows the asphalt's shallow crown.
  const outlines = [], fronts = [];
  const slotW = 2.0, slotL = 4.6, thick = 0.14;
  const paint = (bucket, w, l, lat, along) => bucket.push(
    roadMarkingGeometry(startFrame, w, l, roadWidth / 2, lat, along));
  for (let r = 0; r < 4; r++) {
    for (const sign of [-1, 1]) {
      const back = -2.8 - r * 7, lat = 2.5 * sign;
      for (const end of [-1, 1]) {
        paint(outlines, slotW, thick, lat, back + end * (slotL - thick) / 2);
        paint(outlines, thick, slotL - 2 * thick, lat + end * (slotW - thick) / 2, back);
      }
      paint(fronts, slotW - 0.4, 0.22, lat, back + slotL / 2 - 0.4);
    }
  }
  for (const [geometries, color, name] of [
    [outlines, 0xc8c9c3, 'road-marking-grid'],
    [fronts, 0xd7b743, 'road-marking-grid-nose'],
  ]) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), new THREE.MeshStandardMaterial({
      color, roughness: 0.83, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }));
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.userData.wet = 'paint';
    scene.add(mesh);
    geometries.forEach(g => g.dispose());
  }
}

function addStartGantry(scene, startFrame, road) {
  const yaw = Math.atan2(startFrame.tan.x, startFrame.tan.z);
  const center = startFrame.pos.clone().add(startFrame.tan.clone().multiplyScalar(8));

  const group = new THREE.Group();

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8e9399, roughness: 0.4, metalness: 0.85,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x23262b, roughness: 0.55, metalness: 0.6,
  });

  const H = 8.6;                              // height of the truss centre
  const pillarOffset = road / 2 + 2.6;
  const SPAN = pillarOffset * 2;

  // Lattice towers each side: 4 corner chords + cross braces.
  for (const sx of [-1, 1]) {
    for (const ox of [-0.35, 0.35]) {
      for (const oz of [-0.35, 0.35]) {
        const chord = new THREE.Mesh(new THREE.BoxGeometry(0.12, H, 0.12), steel);
        chord.position.set(sx * pillarOffset + ox, H / 2, oz);
        chord.castShadow = true;
        group.add(chord);
      }
    }
    for (let y = 1; y < H - 0.5; y += 1.4) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), steel);
      brace.position.set(sx * pillarOffset, y, 0.35);
      brace.rotation.z = 0.62;
      group.add(brace);
      const brace2 = brace.clone();
      brace2.rotation.z = -0.62;
      brace2.position.z = -0.35;
      group.add(brace2);
    }
  }

  // Horizontal truss box across the road: 4 chords + diagonals.
  for (const oy of [-0.4, 0.4]) {
    for (const oz of [-0.4, 0.4]) {
      const chord = new THREE.Mesh(new THREE.BoxGeometry(SPAN + 1, 0.12, 0.12), steel);
      chord.position.set(0, H + oy, oz);
      chord.castShadow = true;
      group.add(chord);
    }
  }
  const diagCount = 12;
  for (let i = 0; i < diagCount; i++) {
    const x = -SPAN / 2 + (i + 0.5) * (SPAN / diagCount);
    for (const oz of [-0.4, 0.4]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.07), steel);
      d.position.set(x, H, oz);
      d.rotation.z = (i % 2 ? 1 : -1) * 0.75;
      group.add(d);
    }
  }

  // Checkered banner hanging from the truss.
  const bannerTex = (() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#101317'; ctx.fillRect(0, 0, 512, 64);
    for (let x = 0; x < 32; x++) {
      for (let y = 0; y < 2; y++) {
        if ((x + y) % 2 === 0) continue;
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    ctx.fillStyle = '#e8eaee';
    ctx.font = 'bold 26px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.fillText('RACER GRAND PRIX', 256, 54);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(SPAN - 2, 1.1),
    new THREE.MeshStandardMaterial({ map: bannerTex, side: THREE.DoubleSide, roughness: 0.6 })
  );
  banner.position.set(0, H - 1.0, 0);
  // A PlaneGeometry faces +Z, and the gantry group is yawed so +Z is the
  // track's DIRECTION OF TRAVEL — i.e. away from the cars approaching the
  // line. Un-rotated, every driver reads "XIRP DNARG RECAR" through the back
  // of the cloth. Turn it to face oncoming traffic.
  banner.rotation.y = Math.PI;
  group.add(banner);

  // Start-light rig, hung off the FRONT chord of the truss (z −0.42) so it
  // hangs clear of the banner plane at z 0 rather than through it. Five
  // columns of two red lamps, the F1 arrangement: the columns light one at a
  // time and then all go out together, which is the start signal.
  const lampMats = [];
  {
    const COLS = 5;
    const COL_STEP = 1.15;
    const rigY = 6.2;                 // below the banner (7.05–8.15), above the cars
    const rigZ = -0.42;               // the −Z face is the one oncoming cars see
    const rigH = 1.36;
    const boxW = COLS * COL_STEP - 0.45;
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(boxW, rigH, 0.34), dark);
    housing.position.set(0, rigY, rigZ);
    housing.castShadow = true;
    housing.name = 'startLightPanel';
    group.add(housing);

    // Two droppers back up to the truss's lower front chord (y = H − 0.4).
    for (const sx of [-1, 1]) {
      const top = H - 0.4;
      const bot = rigY + rigH / 2;
      const drop = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, top - bot, 0.1), steel);
      drop.position.set(sx * 1.6, (top + bot) / 2, rigZ);
      group.add(drop);
    }

    // Each lamp is a fitting, not a painted dot. Two things make it one:
    //
    //  * a short cowl standing proud of the housing around every lens. A
    //    gantry lamp carries a visor in life, and it is the only thing on this
    //    panel with any relief — the flat discs it replaces had no form to
    //    catch either the sun or GTAO, so an unlit lamp read as a dull red
    //    sticker on a slab. Inside the cowl an unlit lens now sits in its own
    //    shade and reads black, which is what an unlit lamp looks like.
    //  * a domed lens instead of a flat circle, so an unlit lamp shades across
    //    its face like glass. Emissive ignores the normal, so a LIT lamp is
    //    the same even red it always was — the sequence's read at race
    //    distance is deliberately unchanged.
    //
    // All ten cowls are ONE merged mesh: thirty extra draw calls for a panel
    // this size would cost more than the detail is worth. Lenses cannot merge
    // across columns (one material per column is what drives the sequence),
    // but a column's two lamps already share a material, so they merge in
    // pairs and the lamp count drops 10 → 5.
    const LENS_R = 0.2;
    const COWL_D = 0.10;                  // how far the visor stands proud
    const faceZ = rigZ - 0.34 / 2;        // the housing's front face
    const lensZ = faceZ - 0.004;          // lens rim, just clear of that face

    // Rim at LENS_R with 3 cm of sag → a cap off a sphere of radius
    // (r² + s²)/2s. Built rim-at-origin facing −Z so each lamp is a translate.
    const SAG = 0.03;
    const domeR = (LENS_R * LENS_R + SAG * SAG) / (2 * SAG);
    const domeTheta = Math.asin(LENS_R / domeR);
    const lensGeo = new THREE.SphereGeometry(
      domeR, 18, 5, 0, Math.PI * 2, 0, domeTheta);
    lensGeo.translate(0, -domeR * Math.cos(domeTheta), 0);
    lensGeo.rotateX(-Math.PI / 2);        // +Y → −Z, the face oncoming cars see

    const cowlMat = new THREE.MeshStandardMaterial({
      color: 0x121417, roughness: 0.85, metalness: 0.15,
      side: THREE.DoubleSide,             // one-wall visor: the inside shades too
    });
    const cowlGeos = [];
    for (let i = 0; i < COLS; i++) {
      // One material per column, shared by that column's two lamps, so the
      // sequence is a single emissiveIntensity write per column.
      const mat = new THREE.MeshStandardMaterial({
        color: 0x2b0a0b, emissive: 0xff1f14, emissiveIntensity: 0,
        roughness: 0.32, metalness: 0.0,
      });
      lampMats.push(mat);
      // Column 0 is the DRIVER'S LEFT, so the sequence reads left-to-right
      // from the grid. The camera looks down +Z at the rig's −Z face, which
      // mirrors local x: laying columns out in +x order lights them
      // right-to-left on screen, which is backwards.
      const x = ((COLS - 1) / 2 - i) * COL_STEP;
      const lenses = [];
      for (const oy of [0.33, -0.33]) {
        const y = rigY + oy;
        const lens = lensGeo.clone();
        lens.translate(x, y, lensZ);
        lenses.push(lens);
        // A CylinderGeometry runs along +Y; rotating +90° about X puts its
        // TOP end at +Z, so the narrow end is the one against the housing and
        // the flare opens toward the driver.
        const cowl = new THREE.CylinderGeometry(
          LENS_R + 0.02, LENS_R + 0.07, COWL_D, 20, 1, true);
        cowl.rotateX(Math.PI / 2);
        cowl.translate(x, y, faceZ - COWL_D / 2);
        cowlGeos.push(cowl);
      }
      const lampMesh = new THREE.Mesh(mergeGeometries(lenses), mat);
      // Named so `physics-test` can measure how far each lens sits back inside
      // its cowl. Both geometries are pre-translated into this group's frame
      // with the meshes left at the origin, so their bounding boxes are
      // directly comparable along z — which is the axis the depth lives on.
      lampMesh.name = 'startLampLens';
      group.add(lampMesh);
    }
    // No castShadow: the housing already throws the panel's silhouette and
    // these sit inside it from any sun this circuit sees.
    const cowlMesh = new THREE.Mesh(mergeGeometries(cowlGeos), cowlMat);
    cowlMesh.name = 'startLampCowls';
    group.add(cowlMesh);
    lensGeo.dispose();
  }

  group.position.copy(center);
  group.rotation.y = yaw;
  scene.add(group);

  const LIT = 1.35;
  return {
    // n = how many of the five columns are lit, from the driver's left.
    set(n) {
      for (let i = 0; i < lampMats.length; i++) {
        lampMats[i].emissiveIntensity = i < n ? LIT : 0;
      }
    },
    litCount() {
      return lampMats.filter((m) => m.emissiveIntensity > 0).length;
    },
  };
}

function addSponsorBoards(scene, frames, offset) {
  const logos = makeSponsorTextures();
  const faceMats = logos.map((map) => new THREE.MeshStandardMaterial({
    map, roughness: 0.5, metalness: 0.1,
  }));
  // The frame doubles as the board's back panel — galvanised sheet with
  // visible support rails, so from behind it reads as a built hoarding
  // rather than a flat untextured slab.
  const frameMat = new THREE.MeshStandardMaterial({
    map: makeBoardBackTexture(), roughness: 0.78, metalness: 0.25,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x4a4e54, roughness: 0.7, metalness: 0.4,
  });
  const boardGeo = new THREE.BoxGeometry(8, 1.2, 0.16);
  // Slightly oversized frame behind the face gives the hoarding a lip.
  const frameGeo = new THREE.BoxGeometry(8.4, 1.6, 0.12);
  // Chunky posts near the panel ends, sunk into the ground — the old 0.12 m
  // legs vanished at any distance and left the panel "floating" on the grass.
  const legGeo = new THREE.BoxGeometry(0.24, 2.1, 0.24);
  // One board site every ~60 m of lap (about 22 on the original 1.3 km
  // layouts), a third of which are skipped below.
  const N = Math.max(12, Math.round(frames.length / 27));
  const step = Math.floor(frames.length / N);
  for (let i = 0; i < frames.length; i += step) {
    if (rand() < 0.35) continue;
    const f = frames[i];
    const sign = rand() < 0.5 ? +1 : -1;
    const pos = f.pos.clone().add(f.left.clone().multiplyScalar(sign * offset));
    // A hoarding is 8 m of panel running ALONG the track with its face turned
    // to the racing surface. `yaw` (the direction of travel) put the box's
    // 8 m X axis ACROSS the track — the boards stuck out of the barrier like
    // fins and aimed their logos down the road at nobody. Face inward instead:
    // the panel's +Z is the inward normal, so X ends up along the track.
    const yaw = Math.atan2(-sign * f.left.x, -sign * f.left.z);
    const mat = faceMats[Math.floor(rand() * faceMats.length)];
    const board = new THREE.Mesh(boardGeo, mat);
    board.position.set(pos.x, 1.45, pos.z);
    board.rotation.y = yaw;
    board.castShadow = true;
    board.receiveShadow = true;
    scene.add(board);
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(pos.x, 1.45, pos.z);
    frame.rotation.y = yaw;
    frame.translateZ(-0.05);
    frame.castShadow = true;
    scene.add(frame);
    // Posts sit close to the panel ends so nothing overhangs unsupported.
    for (const sx of [-3.7, 3.7]) {
      const leg = new THREE.Mesh(legGeo, legMat);
      const sideOffset = new THREE.Vector3(
        f.tan.x * sx, 0, f.tan.z * sx
      );
      leg.position.set(pos.x + sideOffset.x, 0.9, pos.z + sideOffset.z);
      leg.rotation.y = yaw;
      leg.castShadow = true;
      scene.add(leg);
    }
  }
}

// ---------- Kerb physics ----------

/**
 * Give the drawn kerbs something the car can actually hit.
 *
 * The slabs come from `buildKerbCollision`, which walks the same runs and the
 * same profile the mesh is built from, so the physics kerb IS the drawn kerb.
 *
 * The boxes are grouped a chunk to a body rather than one body each. Both ends
 * of that choice matter: `NaiveBroadphase` walks every body pair every step, so
 * ~900 more bodies would triple the pair count on a circuit that already has
 * 600 barrier boxes — while a single body holding the lot would carry an AABB
 * the size of the circuit, and every car would be narrowphased against every
 * slab. A chunk is ~30 m of one corner's kerb: far from the car it fails one
 * AABB test, and next to the car it costs a handful of box pairs.
 *
 * `groundMat` is the material on purpose — a wheel meets a kerb the way it
 * meets the road (the vehicle does its own tyre friction), and a chassis that
 * lands on one should behave like a chassis landing on asphalt.
 */
function buildKerbPhysics(world, frames, arcLens, roadWidth, kerbWidth, active, materials, bodies) {
  const q = new CANNON.Quaternion();
  const up = new CANNON.Vec3(0, 1, 0);
  let shapes = 0;
  for (const side of [+1, -1]) {
    const chunks = buildKerbCollision(
      frames, side * roadWidth / 2, kerbWidth, side, active, arcLens);
    for (const chunk of chunks) {
      if (!chunk.length) continue;
      // Body at the chunk's centroid, shapes offset from it: a static body's
      // AABB is built once, and keeping it tight is the whole point.
      let cx = 0, cy = 0, cz = 0;
      for (const b of chunk) { cx += b.x; cy += b.y; cz += b.z; }
      cx /= chunk.length; cy /= chunk.length; cz /= chunk.length;

      const body = new CANNON.Body({ mass: 0, material: materials.groundMat });
      for (const b of chunk) {
        q.setFromAxisAngle(up, b.yaw);
        body.addShape(
          new CANNON.Box(new CANNON.Vec3(b.hx, b.hy, b.hz)),
          new CANNON.Vec3(b.x - cx, b.y - cy, b.z - cz),
          q.clone());
        shapes++;
      }
      body.position.set(cx, cy, cz);
      world.addBody(body);
      bodies.push(body);
    }
  }
  return shapes;
}

// ---------- Barrier physics ----------

function buildBarrierPhysics(world, frames, offset, materials, bodies) {
  const bodyMat = materials.barrierMat;
  // A continuous chord wall: each box spans exactly from this frame's offset
  // point to the next one's, so consecutive segments share endpoints and the
  // wall stays gap-free however the curve bends. (The previous wall used
  // fixed-length boxes aligned to the local TANGENT; on the outside of tight
  // corners adjacent boxes splayed apart and opened V-shaped gaps that cars
  // squeezed through at speed.) Boxes are thick and tall enough that neither
  // a 300 km/h head-on hit (≈0.75 m of travel per physics substep) nor a
  // kerb-launched car can pass them, and they overlap at the joints.
  //
  // The boxes are grouped CHUNK to a body, the same way the kerb slabs are
  // (see buildKerbPhysics). One body per box was ~600 static bodies on the
  // original 1.3 km layouts; the F1-derived circuits are twice that length,
  // and NaiveBroadphase walks every body pair every step, so the pair count
  // would have quadrupled. A chunk is ~35 m of wall: far from a car it fails
  // one AABB test, next to it a handful of box pairs are narrowphased.
  const STRIDE = 2;
  const CHUNK = 8;
  const HALF_THICK = 0.6;
  const HALF_HEIGHT = 1.9;
  const OVERLAP = 0.7;        // extra half-length so angled joints stay sealed
  const n = frames.length;
  const q = new CANNON.Quaternion();
  const up = new CANNON.Vec3(0, 1, 0);
  for (const sign of [+1, -1]) {
    // Keep the contact face at the visual rail line: the box centre sits
    // slightly outside `offset` so its inner face lands on the armco.
    const centerOff = (offset + HALF_THICK - 0.25) * sign;
    let chunk = [];
    const flush = () => {
      if (!chunk.length) return;
      let cx = 0, cz = 0;
      for (const b of chunk) { cx += b.x; cz += b.z; }
      cx /= chunk.length; cz /= chunk.length;
      const body = new CANNON.Body({ mass: 0, material: bodyMat });
      for (const b of chunk) {
        q.setFromAxisAngle(up, b.yaw);
        body.addShape(
          new CANNON.Box(new CANNON.Vec3(HALF_THICK, HALF_HEIGHT, b.halfLen)),
          new CANNON.Vec3(b.x - cx, 0, b.z - cz),
          q.clone());
      }
      // Sunk slightly so there is no slit at ground level: spans y -0.3..3.5.
      body.position.set(cx, HALF_HEIGHT - 0.3, cz);
      world.addBody(body);
      if (bodies) bodies.push(body);
      chunk = [];
    };
    for (let i = 0; i < n; i += STRIDE) {
      const fA = frames[i];
      const fB = frames[(i + STRIDE) % n];
      const ax = fA.pos.x + fA.left.x * centerOff;
      const az = fA.pos.z + fA.left.z * centerOff;
      const bx = fB.pos.x + fB.left.x * centerOff;
      const bz = fB.pos.z + fB.left.z * centerOff;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      chunk.push({
        x: (ax + bx) / 2, z: (az + bz) / 2,
        halfLen: len / 2 + OVERLAP, yaw: Math.atan2(dx, dz),
      });
      if (chunk.length >= CHUNK) flush();
    }
    flush();
  }
}

// Zebra crossings on the straights into the 90° corners — junction dressing
// that sells "these are closed public streets".
function addCrosswalks(scene, frames, curvature, road) {
  const tex = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    for (let x = 8; x < 256 - 8; x += 26) {
      ctx.fillStyle = 'rgba(235,235,230,0.92)';
      ctx.fillRect(x, 4, 15, 56);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, alphaTest: 0.3, roughness: 0.7,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const n = frames.length;
  let placed = 0;
  let cooldown = 0;
  for (let i = 0; i < n && placed < 5; i++) {
    if (cooldown > 0) { cooldown--; continue; }
    if (curvature[i] > 0.005 && curvature[(i - 1 + n) % n] <= 0.005) {
      const ai = (i - 12 + n) % n;
      if (curvature[ai] > 0.0014) { cooldown = 30; continue; }
      const f = frames[ai];
      const cw = new THREE.Mesh(roadMarkingGeometry(f, road - 1.4, 3.0, road / 2), mat);
      cw.name = 'road-marking-crosswalk';
      cw.receiveShadow = true;
      scene.add(cw);
      placed++;
      cooldown = 40;
    }
  }
}

// Working farmland around the national circuit: crop-field patches, barns
// with silos, and hay-bale clusters — countryside instead of infinite lawn.
function addFarmland(scene, frames, D) {
  const cropDefs = [
    { tint: [0.72, 0.58, 0.28], rows: 34 },   // ripe wheat stubble
    { tint: [0.30, 0.42, 0.18], rows: 26 },   // green crop rows
    { tint: [0.38, 0.30, 0.20], rows: 40 },   // ploughed earth
  ];
  const cropMats = cropDefs.map(({ tint, rows }) => {
    const tex = makeNoiseTexture(256, (x, y) => {
      const row = 0.88 + 0.16 * Math.sin(y * Math.PI * rows);
      const n = fractalNoise(x * 9 + 3, y * 9 + 7, 3);
      return [
        tint[0] * row * (0.85 + n * 0.3),
        tint[1] * row * (0.85 + n * 0.3),
        tint[2] * row * (0.85 + n * 0.3),
      ];
    }, `crop-${rows}-${tint}`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.98, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
  });

  // Fields as a PATCHWORK, not eighteen rectangles dropped on a lawn: a
  // field grid with irregular cell sizes covers the land beyond the corridor,
  // about half the cells are cropped (the rest stay pasture), and adjacent
  // fields share edges the way a real parish does. Cells that touch the
  // circuit are skipped, so the run-off and the infield stay grass.
  const fields = [];
  const cx = D.terrain?.centre?.x ?? 0, cz = D.terrain?.centre?.z ?? 0;
  const EXTENT = 760;
  // The whole parish is turned a few degrees off the circuit's axes — field
  // boundaries follow the lie of the land, not the pit straight. One angle
  // about one pivot, so rotated neighbours still share their edges.
  const theta = (8 + rand() * 14) * Math.PI / 180 * (rand() < 0.5 ? 1 : -1);
  const cT = Math.cos(theta), sT = Math.sin(theta);
  const colsX = [];
  for (let x = -EXTENT; x < EXTENT; x += 70 + rand() * 90) colsX.push(x);
  colsX.push(EXTENT);
  const rowsZ = [];
  for (let z = -EXTENT; z < EXTENT; z += 60 + rand() * 80) rowsZ.push(z);
  rowsZ.push(EXTENT);
  for (let i = 0; i < colsX.length - 1; i++) {
    for (let j = 0; j < rowsZ.length - 1; j++) {
      if (rand() < 0.48) continue;                    // pasture
      const x0 = colsX[i], x1 = colsX[i + 1];
      const z0 = rowsZ[j], z1 = rowsZ[j + 1];
      const w = x1 - x0 - 6, d = z1 - z0 - 6;          // a hedge's width apart
      if (w < 12 || d < 12) continue;                 // the sliver left at the parish edge
      const gx = (x0 + x1) / 2, gz = (z0 + z1) / 2;   // grid space
      const px = cx + gx * cT - gz * sT, pz = cz + gx * sT + gz * cT;
      // Axis-aligned clearance test on a rotated rectangle: pad by the
      // rotation's reach so a corner can never swing onto the run-off.
      const pad = Math.abs(sT) * (w + d) / 2;
      if (!rectClearOfTrack(frames, px, pz, w / 2 + pad, d / 2 + pad, D.armco + 14)) continue;
      if (Math.hypot(px - cx, pz - cz) > EXTENT) continue;
      fields.push({ px, pz, w, d });
      const mat = cropMats[(rand() * cropMats.length) | 0];
      // Crop rows run along one axis or the other: transpose the UVs rather
      // than rotate the quad, which would swap its footprint onto the
      // neighbouring cell.
      // three's rotateY(t) turns x toward -z, so the quad takes -theta to
      // match the grid rotation above.
      const geo = drapeQuad(D, px, pz, w, d, -theta, 0.06);
      if (rand() < 0.5) {
        const uv = geo.getAttribute('uv');
        for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getY(v), uv.getX(v));
      }
      const field = new THREE.Mesh(geo, mat);
      field.position.set(px, 0, pz);
      field.receiveShadow = true;
      scene.add(field);
    }
  }

  // Barns + silos on a couple of the further fields.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8e2f24, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4c4f54, roughness: 0.6, metalness: 0.3 });
  const siloMat = new THREE.MeshStandardMaterial({ color: 0xb8bcbe, roughness: 0.45, metalness: 0.5 });
  let barns = 0;
  for (const fl of fields) {
    if (barns >= 3) break;
    if (distToTrack(frames, fl.px, fl.pz) < 90) continue;
    const bx = fl.px + fl.w / 2 - 12, bz = fl.pz + fl.d / 2 - 10;
    if (!rectClearOfTrack(frames, bx, bz, 8, 6, D.armco + 6)) continue;
    const g = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 6), wallMat);
    walls.position.y = 2.1;
    walls.castShadow = walls.receiveShadow = true;
    g.add(walls);
    for (const rs of [+1, -1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.18, 3.8), roofMat);
      slab.position.set(0, 5.15, rs * 1.62);
      slab.rotation.x = rs * 0.55;
      slab.castShadow = true;
      g.add(slab);
    }
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 7, 12), siloMat);
    silo.position.set(6.6, 3.5, -1);
    silo.castShadow = true;
    g.add(silo);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), siloMat);
    cap.position.set(6.6, 7, -1);
    g.add(cap);
    g.position.set(bx, groundY(D, bx, bz), bz);
    g.rotation.y = (rand() < 0.5 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.1;
    scene.add(g);
    barns++;
  }

  // Hay bales dotted through the nearer fields.
  const baleGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10);
  baleGeo.rotateZ(Math.PI / 2);
  const baleMat = new THREE.MeshStandardMaterial({ color: 0xc9a95c, roughness: 0.95 });
  const BALE_N = 60;
  const bales = new THREE.InstancedMesh(baleGeo, baleMat, BALE_N);
  bales.castShadow = bales.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const s4 = new THREE.Vector3(1, 1, 1);
  let placed = 0;
  for (let i = 0; i < BALE_N * 4 && placed < BALE_N && fields.length; i++) {
    const fl = fields[(rand() * fields.length) | 0];
    const x = fl.px + (rand() - 0.5) * (fl.w - 10);
    const z = fl.pz + (rand() - 0.5) * (fl.d - 10);
    if (distToTrack(frames, x, z) < D.armco + 8) continue;
    q4.setFromEuler(new THREE.Euler(0, rand() * Math.PI, 0));
    m4.compose(new THREE.Vector3(x, groundY(D, x, z) + 0.75, z), q4, s4);
    bales.setMatrixAt(placed, m4);
    placed++;
  }
  bales.count = placed;
  bales.instanceMatrix.needsUpdate = true;
  scene.add(bales);
}

// A few timber chalets tucked against the treeline of the pass road.
function addAlpineHuts(scene, frames, D) {
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x6b4f33, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3f3833, roughness: 0.8 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8a86, roughness: 0.95 });
  let built = 0;
  for (let tries = 0; tries < 80 && built < 4; tries++) {
    const i = (rand() * frames.length) | 0;
    const f = frames[i];
    const sign = rand() < 0.5 ? +1 : -1;
    const setback = 34 + rand() * 70;
    const px = f.pos.x + f.left.x * sign * setback;
    const pz = f.pos.z + f.left.z * sign * setback;
    if (!rectClearOfTrack(frames, px, pz, 4.5, 4, D.armco + 5)) continue;
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.5, 4.5), stoneMat);
    plinth.position.y = 0.25;
    g.add(plinth);
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.5, 4.2), timberMat);
    body.position.y = 1.75;
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    for (const rs of [+1, -1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.16, 2.9), roofMat);
      slab.position.set(0, 3.75, rs * 1.18);
      slab.rotation.x = rs * 0.52;
      slab.castShadow = true;
      g.add(slab);
    }
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), stoneMat);
    chimney.position.set(1.4, 4.1, 0);
    g.add(chimney);
    g.position.set(px, groundY(D, px, pz), pz);
    // gable end roughly faces the road
    g.rotation.y = Math.atan2(f.left.x, f.left.z) + (rand() - 0.5) * 0.4;
    scene.add(g);
    built++;
  }
}

// Marshal posts at the heavy corners: a white hut, an orange roof, a flag —
// the small human infrastructure a licensed circuit actually has.
function addMarshalPosts(scene, frames, curvature, D) {
  const n = frames.length;
  const zones = [];
  let i = 0;
  while (i < n) {
    if (curvature[i] > 0.0045) {
      let j = i, peak = 0;
      while (j < n && curvature[j] > 0.002) { peak = Math.max(peak, curvature[j]); j++; }
      if (j - i > 6) zones.push({ i0: i, peak });
      i = j + 10;
    } else i++;
  }
  zones.sort((a, b) => b.peak - a.peak);

  const hutMat = new THREE.MeshStandardMaterial({ color: 0xe4e2da, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd2622a, roughness: 0.7 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x53575d, roughness: 0.5, metalness: 0.5 });
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xe07020, emissive: 0x983c08, emissiveIntensity: 0.25,
    side: THREE.DoubleSide, roughness: 0.8,
  });
  let placedCount = 0;
  for (const z of zones) {
    if (placedCount >= 8) break;
    const idx = (z.i0 - 6 + n) % n;
    const f = frames[idx];
    const t1 = frames[(idx - 1 + n) % n].tan;
    const t2 = frames[(idx + 1) % n].tan;
    const crossY = t1.x * t2.z - t1.z * t2.x;
    const sign = crossY > 0 ? +1 : -1;      // outside of the corner
    const px = f.pos.x + f.left.x * sign * (D.armco + 3.4);
    const pz = f.pos.z + f.left.z * sign * (D.armco + 3.4);
    if (distToTrack(frames, px, pz) < D.armco + 2.4) continue;
    const g = new THREE.Group();
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 2.1), hutMat);
    hut.position.y = 1.1;
    hut.castShadow = hut.receiveShadow = true;
    g.add(hut);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 2.4), roofMat);
    roof.position.y = 2.28;
    roof.castShadow = true;
    g.add(roof);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6), poleMat);
    pole.position.set(1.5, 1.8, 0);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.55), flagMat);
    flag.position.set(1.95, 3.3, 0);
    g.add(flag);
    g.position.set(px, 0, pz);
    // door faces the racing surface
    g.rotation.y = Math.atan2(-sign * f.left.x, -sign * f.left.z);
    scene.add(g);
    placedCount++;
  }
}
