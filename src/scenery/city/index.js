/**
 * Downtown: a street circuit between a grid of towers and a bay.
 *
 * plan.js says what stands where, buildings.js how each thing is built, and
 * facade.js what a wall looks like. ground.js lays the streets under it.
 */
import * as THREE from 'three';
import { makeRandom } from '../rng.js';
import { addBay, farBank, WHEEL_AT } from './bay.js';
import { designs } from './buildings.js';
import { makeFabric } from './fabric.js';
import { makeFacadeMaterial, town } from './facade.js';
import { plantTown } from './greenery.js';
import { addTownGround } from './ground.js';
import { onGrid, planTown } from './plan.js';
import { makeProbe } from './probe.js';
import { addStreetWall, THICK } from './wall.js';
import { addFence } from '../fence.js';

export function addTown(group, frames, D) {
  const plan = planTown(frames, D.armco), skin = makeFacadeMaterial(), fabric = makeFabric(skin), across = farBank();
  addTownGround(group, frames, D.armco, plan);
  for (const b of [...plan.buildings, ...across.buildings]) { fabric.begin(b.x, b.z, b.yaw, b.id); designs[b.design](fabric, makeRandom(`building ${b.id}`), b); }
  fabric.finish(group, 'town');
  addStreetWall(group, 0, plan);
  const STEP = 2.5, count = Math.round(plan.lap / STEP);
  addFence(group, [1, -1].map((side) => ({ points: Array.from({ length: count + 1 }, (_, i) => { const p = plan.beside(i * plan.lap / count, side, THICK + 0.06); return { x: p.x, z: p.z, nx: -p.ox, nz: -p.oz }; }) })), { high: 3.5 });
  const bay = addBay(group, plan), forest = plantTown(group, plan, D.armco, across.trees, [(x, z) => Math.hypot(x - WHEEL_AT[0], z - WHEEL_AT[1]) < 32]);
  // What stands where, for the checks in scripts/world-audit.mjs: the middle
  // of each footprint, half its sides, and which way it is turned.
  group.userData.cityBuildings = plan.buildings.map((b) => ({ x: b.x - Math.sin(b.yaw) * b.d / 2, z: b.z - Math.cos(b.yaw) * b.d / 2, yaw: b.yaw, halfWidth: b.w / 2, halfDepth: b.d / 2, height: b.h, style: b.design }));
  // What the glass and the water mirror. Drawn with the first view, and again
  // when the light changes.
  const street = makeProbe(256), shores = makeProbe(256), [mx, mz] = onGrid(4, 0), middle = new THREE.Vector3(mx, 9, mz);
  skin.streetMap = street.texture; bay.material.shoreMap = shores.texture;       // own properties, so they are freed with the circuit
  town.stale = true; town.uStreet.value = 0;
  function show(renderer) {
    if (!town.stale) return;
    town.stale = false; town.uStreet.value = bay.material.uniforms.uBay.value = 0;
    street.take(renderer, group, middle, [bay.water]); shores.take(renderer, group, bay.middle, [bay.water]);
    town.tStreet.value = street.texture; town.uStreet.value = 1; bay.material.uniforms.tBay.value = shores.texture; bay.material.uniforms.uBay.value = 1;
  }
  return { plan, forest, show };
}
