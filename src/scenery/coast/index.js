/**
 * The seaside round a circuit in the dunes. shore.js has the lie of the land,
 * which the terrain is built from; here is everything on it.
 */
import { makeTaken } from '../clearing.js';
import { addBoats } from '../city/boats.js';
import { makeFacadeMaterial } from '../city/facade.js';
import { makeFabric } from '../city/fabric.js';
import { makeCrowd } from '../crowd/index.js';
import { makeRandom } from '../rng.js';
import { makeFlags } from '../trackside/flags.js';
import { distanceField } from '../trees.js';
import { addMarram } from './marram.js';
import { addWindFarm, buildBeach, buildTown } from './resort.js';
import { addSea } from './sea.js';
import { alongAt, LEVEL } from './shore.js';

/** @returns {{ show(renderer, camera) }}  to be called before each view is drawn */
export function addCoast(group, frames, D, coast) {
  const { terrain } = D, xs = frames.map((f) => f.pos.x), zs = frames.map((f) => f.pos.z), box = [Math.min(...xs) - 140, Math.min(...zs) - 140, Math.max(...xs) + 140, Math.max(...zs) + 140];
  coast.surf = [alongAt(-1500), alongAt(330) + 1300];
  const { water } = addSea(group, coast);
  const fabric = makeFabric(makeFacadeMaterial()), crowd = makeCrowd(group, 'bathers'), flags = makeFlags(group);
  buildTown(fabric, terrain); buildBeach(fabric, terrain, crowd, flags); fabric.finish(group, 'resort'); crowd.finish(); flags.finish();
  addWindFarm(group);
  // A few sails, and a ship or two on its way to the locks.
  const r = makeRandom('sails'); addBoats(group, Array.from({ length: 16 }, () => ({ kind: r() < 0.85 ? 3 : 0, x: 300 + r() * 1300, z: -700 + r() * 2300, yaw: 1.9 + (r() - 0.5) * 0.9, size: 0.9 + r() * 0.5 })), LEVEL);
  const marram = addMarram(group, { terrain, coast, roadAt: distanceField(frames, { minX: box[0], maxX: box[2], minZ: box[1], maxZ: box[3] }), taken: makeTaken(D.built ?? []), box });
  return { water, show(renderer, camera) { crowd.show(renderer); marram.show(camera); } };
}
