/**
 * Places to build beside the lap. A site's x runs along the road's edge, its z
 * points at the road and its y is up, whichever side it is on; what is built,
 * written or stood there is given in those terms and lands in the right mesh.
 */
import * as THREE from 'three';
import { veil, veilSheet } from '../fence.js';

/**
 * @param {object} kit  { lap, f: city/fabric.js, signs: signs.js, crowd: crowd/index.js, group }
 * @returns {{ site, footprints }}  footprints: the ground each `print` took
 */
export function makeSites({ lap, f, signs, crowd, group }) {
  const veils = new Map(), footprints = [];
  /** @param {number} off  metres beyond the barrier  @param {number} turn  radians it is turned away from the road */
  function site(s, side, off, turn = 0) {
    const p = lap.beside(s, side, off);
    return at(p.x, p.z, Math.atan2(-p.ox, -p.oz) + turn, p);
  }
  function at(x0, z0, yaw, p = null) {
    const c = Math.cos(yaw), k = Math.sin(yaw), to = (x, z) => [x0 + c * x + k * z, z0 - k * x + c * z]; let ground = 0;
    return {
      at: [x0, z0, yaw], to, p,
      open(number = 0, y = 0) { ground = y; f.begin(x0, z0, yaw, number, y); signs.begin(x0, z0, yaw); return this; },
      sign: (a, b, d, e, spot, o) => signs.board(a, b, d, e, spot, o),
      person(o) { const [x, z] = to(o.x, o.z); crowd.add({ ...o, x, y: (o.y ?? 0) + ground, z, yaw: yaw + (o.yaw ?? 0) }); },
      veil(kind, tint, corner, weave) { const key = `${kind} ${tint}`; if (!veils.has(key)) veils.set(key, veil({ [kind.toUpperCase()]: 1 }, tint)); const mesh = new THREE.Mesh(veilSheet(corner.map(([x, y, z]) => { const [wx, wz] = to(x, z); return [wx, y, wz]; }), weave), veils.get(key)); mesh.name = `trackside-${kind}`; mesh.renderOrder = -1; group.add(mesh); },
      print(xa, za, xb, zb, top) { const [x, z] = to((xa + xb) / 2, (za + zb) / 2); footprints.push({ x, z, yaw, width: xb - xa, depth: zb - za, minY: 0, maxY: top }); },
    };
  }
  return { site, at, footprints };
}
