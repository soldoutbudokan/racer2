/**
 * Exhibition Place, Toronto: the street circuit the Indy cars raced from 1986
 * to 2025, at full size, on its own roads.
 *
 * map.js is what OpenStreetMap has there (made by scripts/toronto-map.mjs) and
 * plan.js reads it. gates.js, hall.js, stadium.js and tower.js build what the
 * place is known by, masses.js every other building, gardiner.js the
 * expressway, lake.js the water, ground.js the streets and lawns, furniture.js
 * and greenery.js what stands on them. The walls, the fence, the stands and
 * the rest of the race come from the town's kit (../city) and ../trackside.
 */
import * as THREE from 'three';
import { makeFabric } from '../city/fabric.js';
import { makeFacadeMaterial, town } from '../city/facade.js';
import { makeProbe } from '../city/probe.js';
import { addStreetWall, THICK } from '../city/wall.js';
import { makeTaken } from '../clearing.js';
import { makeCrowd } from '../crowd/index.js';
import { addFence } from '../fence.js';
import { makeRandom } from '../rng.js';
import { makeSigns, signSheet } from '../signs.js';
import { makeFlags } from '../trackside/flags.js';
import { addTrackside } from '../trackside/index.js';
import { makeSites } from '../trackside/site.js';
import { makeCars } from '../trackside/vehicles.js';
import { addTurbine, buildPaddock, buildPitRow, furnishGrounds, PIT } from './furniture.js';
import { buildGardiner } from './gardiner.js';
import { buildGates, carveNames } from './gates.js';
import { plantGrounds } from './greenery.js';
import { addExhibitionGround } from './ground.js';
import { buildHall } from './hall.js';
import { addLake, buildDome } from './lake.js';
import { buildMasses } from './masses.js';
import { nameHalls } from './names.js';
import { planExhibition } from './plan.js';
import { buildStadium } from './stadium.js';
import { buildDowntown, buildTower } from './tower.js';
import { forest as air } from '../forest/crownLight.js';

export function addExhibition(group, frames, D, lap, theme) {
  const plan = planExhibition(frames, D.armco, lap), skin = makeFacadeMaterial(), fabric = makeFabric(skin), far = makeFabric(skin, { square: 700 }), signs = makeSigns(signSheet('track'), { name: 'boards' }), crowd = makeCrowd(group, 'people'), flags = makeFlags(group), cars = makeCars(group, 'lots');
  const first = plan.shore[0], last = plan.shore[plan.shore.length - 1]; plan.land = [...plan.shore, [last[0], 4000], [4000, 4000], [4000, -4000], [Math.max(200, first[0]), -4000]];
  plan.islands = []; { const r = makeRandom('ontario place'); for (let i = 0; i < 5200 && plan.islands.length < 420; i++) { const x = -700 + r() * 380, z = -560 + r() * 660; if (inLand(plan.land, x, z) && !plan.built(x, z, 5) && x < -330) plan.islands.push([x, z]); } }

  addExhibitionGround(group, frames, D.armco, plan);
  buildMasses(fabric, far, plan); buildHall(fabric); buildStadium(fabric, plan); const gate = buildGates(fabric, (x, y, z) => flags.add(x, y, z, 'canada', null, { wide: 2.0 }));
  buildTower(far); buildDowntown(far, plan); buildDome(far); buildGardiner(fabric, cars, plan);

  nameHalls(group, fabric, plan);
  addStreetWall(group, 0, plan);
  const STEP = 2.5, count = Math.round(plan.lap / STEP);
  addFence(group, [1, -1].map((side) => ({ points: Array.from({ length: count + 1 }, (_, i) => { const p = plan.beside(i * plan.lap / count, side, THICK + 0.06); return { x: p.x, z: p.z, nx: -p.ox, nz: -p.oz }; }), closed: true })), { high: 3.5 });

  const { footprints, busy, park } = addTrackside(group, lap, theme, D.id, { fabric, signs, crowd }, D);
  const sites = makeSites({ lap, f: fabric, signs, crowd, group }), kit = { f: fabric, signs, crowd, flags, cars, footprints, parked: new Set() }; busy[PIT.side].push([PIT.from - 8, PIT.to + 8]);
  const race = makeRandom('exhibition race'); buildPitRow(kit, sites.site, race); buildPaddock(kit, plan, sites.at, race); footprints.push(...sites.footprints);
  kit.taken = makeTaken(footprints);
  const keepOff = furnishGrounds(kit, plan, lap, D.armco), bay = addLake(group, plan), turbine = addTurbine(group), forest = plantGrounds(group, plan, D.armco, { keepOff, taken: kit.taken });
  fabric.finish(group, 'town'); far.finish(group, 'far-town'); signs.finish(group); crowd.finish(); flags.finish(); cars.finish(); carveNames(group, gate);

  group.userData.pitFootprints = footprints;
  // What stands where, for the checks in scripts/world-audit.mjs.
  group.userData.cityBuildings = plan.masses.filter((m) => m.whole && plan.near(m.at.x, m.at.z) < 400).map((m) => ({ x: m.at.x, z: m.at.z, yaw: 0, halfWidth: m.at.w / 2, halfDepth: m.at.d / 2, height: m.high || 8, style: m.kind, outline: m.poly }));

  // What the glass and the water mirror. Drawn with the first view, and again
  // when the light changes.
  const street = makeProbe(256), shores = makeProbe(256, 2900), middle = new THREE.Vector3(6, 9, 20);
  skin.streetMap = street.texture; bay.material.shoreMap = shores.texture;       // own properties, so they are freed with the circuit
  town.stale = true; town.uStreet.value = 0;
  function show(renderer, camera) {
    crowd.show(renderer); park(camera); cars.show(camera); turbine.turn(air.uForestTime.value); if (!town.stale) return;
    town.stale = false; town.uStreet.value = bay.material.uniforms.uBay.value = 0;
    street.take(renderer, group, middle, [bay.water]); shores.take(renderer, group, bay.middle, [bay.water]);
    town.tStreet.value = street.texture; town.uStreet.value = 1; bay.material.uniforms.tBay.value = shores.texture; bay.material.uniforms.uBay.value = 1;
  }
  return { plan, forest, show };
}

function inLand(poly, x, z) { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; } return inside; }
