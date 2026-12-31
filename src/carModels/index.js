import * as THREE from 'three';
import { HUB_LOCAL_Y, stanceFor } from '../stance.js';
import { getCarSpec } from '../carSpecs.js';
import { CAR_ORDER } from '../rain/shared.js';
import { buildContactShadow } from './contactShadow.js';
import { carPlace, glassMaterial, headlampMaterial, kitMaterial, paintMaterial, taillampMaterial } from './lacquer.js';
import { paintLivery } from './livery.js';
import { thin } from '../scenery/thin.js';
import { buildWheel } from './wheels.js';
import { packedCar } from './packed.js';
export { carsLoaded, loadCar, loadCars } from './packed.js';

import * as drift from './drift.js';
import * as flatsix from './flatsix.js';
import * as formula from './formula.js';
import * as gt from './gt.js';
import * as hatch from './hatch.js';
import * as hypercar from './hypercar.js';
import * as muscle from './muscle.js';
import * as prototype from './prototype.js';
import * as speedster from './speedster.js';
import * as touring from './touring.js';

/**
 * Bodies are modelled in tools/cars and fetched (packed.js). Each module here gives:
 *   livery(ink, colours, shape) its paintwork (livery.js)
 *   LOOK                 { colours: { second, third, dark }, wheel, flake, lift }
 */
const ARCHETYPES = { gt, muscle, hatch, 'open-wheel': formula, roadster: speedster, supercar: hypercar, touring, prototype, flatsix, drift };
export const ARCHETYPE_KEYS = Object.keys(ARCHETYPES);
const known = (key) => (Object.hasOwn(ARCHETYPES, key) ? key : 'gt');

// Bodies are modelled with the wheel centres at y 0, then hung so that those
// come to the hubs' height at the settled ride height (stance.js). A car may
// ride `lift` higher than that: a rally car on gravel springs shows daylight
// above its tyres.

// The geometry of a body is the same for every car of its kind: made once.
const bodies = new Map();
function bodyOf(key) {
  if (bodies.has(key)) return bodies.get(key);
  const packed = packedCar(key);
  if (!packed) throw new Error(`${key}: loadCars() first`);
  const { groups, lods, block, lamps, wiper, half, middle, axles, track } = packed, each = (fn) => Object.fromEntries(Object.entries(groups).map(([name, g]) => [name, fn(g)]));
  const body = { parts: each((g) => g.geometry), levels: each((g) => g.ranges), lods, shape: shapeOf(packed.shape), block, lamps, wiper, half, middle, axles, track };
  bodies.set(key, body);
  return body;
}

/** What a livery needs to know of the body it goes on: the outlines of its openings, how high it is at (x, z) and how far forward it comes at (x, y). */
function shapeOf({ paths, rows, wide, long, heights, fronts }) {
  const grid = (list, n, m, a, b) => {
    const p = Math.max(0, Math.min(1, a)) * (n - 1), q = Math.max(0, Math.min(1, b)) * (m - 1), i = Math.min(p | 0, n - 2), j = Math.min(q | 0, m - 2), s = p - i, t = q - j, at = (u, v) => list[v * n + u] / 1000;
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
  };
  const height = (x, z) => grid(heights, rows[0], rows[1], Math.abs(x) / wide, (z / long + 1) / 2), reach = (x, y) => grid(fronts, 24, 27, Math.abs(x) / wide, (y + 0.42) / 1.04);
  return { paths, height, reach };
}

/** Far off a car is drawn with fewer triangles: each version takes over where a pixel covers `lods` metres of it, and strays less than half a pixel there. */
function coarsen(meshes, { levels, lods }) {
  for (const [name, mesh] of Object.entries(meshes)) {
    const ranges = levels[name], { geometry } = mesh, caster = name === 'paint' ? ranges.at(-1) : null;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      const e = mesh.matrixWorld.elements, c = camera.matrixWorld.elements, pixel = Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) * thin.uPixel.value;
      let i = 0; while (i < lods.length && pixel > lods[i]) i++;
      geometry.setDrawRange(...ranges[i]);
    };
    if (!caster) continue;
    mesh.castShadow = true;
    mesh.onBeforeShadow = () => geometry.setDrawRange(...caster);
    mesh.onAfterShadow = () => geometry.setDrawRange(...ranges[0]);
  }
}

// Liveries are kept too, the few used last: a sheet is some 20 MB on the GPU.
const sheets = new Map(), KEEP = ARCHETYPE_KEYS.length;
function sheetOf(key, color, size) {
  const id = `${key} ${color} ${size}`, { livery, LOOK } = ARCHETYPES[key];
  let sheet = sheets.get(id);
  if (!sheet) {
    const colours = { base: `#${new THREE.Color(color).getHexString()}`, ...LOOK.colours };
    const shape = bodyOf(key).shape;
    sheet = { map: paintLivery(colours, (ink) => livery(ink, colours, shape), { size, seed: ARCHETYPE_KEYS.indexOf(key) + 1 }), users: 0 };
  }
  sheets.delete(id); sheets.set(id, sheet);      // most recent last
  for (const [other, { map, users }] of sheets) { if (sheets.size <= KEEP) break; if (!users && other !== id) { map.dispose(); sheets.delete(other); } }
  sheet.users++;
  return sheet;
}

/**
 * Build the full visual car, as car.js expects it:
 *   root         everything the chassis carries
 *   wheels       four groups that turn about their own x, front two first
 *   shadow       the dark under the car, to be laid on the road
 *   brakeLights  a mesh with a material of its own; _brakeLevel drives it
 *   lamps        { head, tail }, lists of { at, radius } in root's frame
 *   closed       whether it has a cabin
 *   place(t)     where on the lap it is, 0 to 1, for what its paint mirrors
 * `sheet` is the size of the livery in pixels.
 */
export function buildVisualCar(archetypeKey = 'gt', bodyColor = 0xc8161d, { hubLocalY = HUB_LOCAL_Y, sheet = 2048 } = {}) {
  const key = known(archetypeKey), { LOOK } = ARCHETYPES[key], made = bodyOf(key), livery = sheetOf(key, bodyColor, sheet);
  const root = new THREE.Group(), body = new THREE.Group(), place = carPlace(made.half[0], made.half[1]);
  body.position.y = hubLocalY + (LOOK.lift ?? 0);
  root.add(body);

  const own = { paint: paintMaterial(livery.map, place, LOOK.flake), glass: glassMaterial(place, made.wiper), kit: kitMaterial(made.block), tail: taillampMaterial() };
  const materials = { ...own, head: headlampMaterial() }, meshes = {};
  for (const [name, geometry] of Object.entries(made.parts)) {
    const mesh = meshes[name] = new THREE.Mesh(geometry, materials[name]);
    mesh.name = `car-${name}`;
    mesh.receiveShadow = name === 'paint' || name === 'kit';
    mesh.renderOrder = CAR_ORDER;
    body.add(mesh);
  }
  if (meshes.glass) meshes.glass.renderOrder = CAR_ORDER + 0.1;   // over the lamps behind it
  coarsen(meshes, made);

  const shadow = buildContactShadow(made);
  shadow.geometry.translate(0, 0, made.middle);
  root.add(shadow);

  const lamps = Object.fromEntries(Object.entries(made.lamps).map(([kind, list]) => [kind, list.map(({ at, radius }) => ({ at: new THREE.Vector3(at[0], at[1] + body.position.y, at[2]), radius }))]));
  const wheels = [1, -1, 1, -1].map((side) => buildWheel(LOOK.wheel, side));
  return {
    root, shadow, lamps, wheels, closed: !!made.wiper,
    brakeLights: meshes.tail,
    _brakeLevel: 0,
    place(t) { place.uPlace.value = t; },
    // Bodies and the wheels' shapes are shared by every car.
    dispose() {
      for (const m of Object.values(own)) m.dispose();
      for (const wheel of wheels) wheel.userData.dispose();
      shadow.geometry.dispose(); shadow.material.dispose();
      livery.users--;
    },
  };
}

// Showroom geometry for a car with no physics behind it: where its chassis
// origin sits over a flat floor and where its wheel hubs go.
export function showroomStance(archetypeKey = 'gt') {
  const spec = getCarSpec(known(archetypeKey)), { chassisHeight, hubLocalY } = stanceFor(spec.cgHeight);
  return { chassisHeight, hubLocalY, halfWheelbase: spec.wheelbase / 2, halfTrack: (spec.trackWidth ?? 1.72) / 2 };
}
