import * as THREE from 'three';
import { makeHeadlight } from './carMaterials.js';

/**
 * Where a car's lamps are, in the car's own frame, read off the finished
 * bodywork: rain/lamps.js hangs glows and wet-road streaks on them. Runs
 * before the body's meshes are merged, while each lamp is still its own mesh.
 *
 * Returns `{ head, tail }`, each a list of `{ at: Vector3, radius }`.
 */
export function findLamps(root, brakeMesh) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const emitter = makeHeadlight(), local = new THREE.Matrix4(), p = new THREE.Vector3();

  // Lit surface on each side of the car, weighted by area: a strip and the
  // bulbs under it pull the point to the middle of what actually shines.
  const gather = (meshes, keep) => {
    const sides = [[1, 0, 0, 0, 0, Infinity, -Infinity], [-1, 0, 0, 0, 0, Infinity, -Infinity]];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const mesh of meshes) {
      local.multiplyMatrices(toRoot, mesh.matrixWorld);
      const pos = mesh.geometry.attributes.position, index = mesh.geometry.index;
      const count = index ? index.count : pos.count;
      for (let i = 0; i < count; i += 3) {
        const v = (k) => p.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(local);
        a.copy(v(0)); b.copy(v(1)); c.copy(v(2));
        const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
        if (!keep(z)) continue;
        const area = b.sub(a).cross(c.sub(a)).length();
        const s = sides[x >= 0 ? 0 : 1];
        s[1] += x * area; s[2] += y * area; s[3] += z * area; s[4] += area;
        s[5] = Math.min(s[5], x); s[6] = Math.max(s[6], x);
      }
    }
    return sides.filter((s) => s[4] > 1e-6).map((s) => ({
      at: new THREE.Vector3(s[1] / s[4], s[2] / s[4], s[3] / s[4]),
      radius: THREE.MathUtils.clamp((s[6] - s[5]) / 2, 0.03, 0.12),
    }));
  };

  const emitters = [];
  root.traverse((o) => { if (o.isMesh && o.material === emitter) emitters.push(o); });
  const head = gather(emitters, (z) => z > 0.9);
  let tail = brakeMesh ? gather([brakeMesh], () => true) : [];
  // A lamp on the centreline comes back as two halves.
  if (tail.length === 2 && tail[0].at.distanceTo(tail[1].at) < 0.2) {
    tail = [{ at: tail[0].at.clone().add(tail[1].at).multiplyScalar(0.5), radius: tail[0].radius * 2 }];
  }
  return { head, tail };
}
