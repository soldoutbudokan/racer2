/**
 * Keeping what grows off what people have built.
 *
 * A piece of ground that is taken is a turned rectangle { x, z, yaw, width,
 * depth }, with `minY` and `maxY` when what stands on it is known, and `room`
 * for how close a tree may come to it.
 */
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

const CELL = 40, REACH = 16;
/** The sites within REACH of a point, looked up by square. */
function bySquare(sites) {
  const cells = new Map(), key = (x, z) => Math.floor(x / CELL) * 4099 + Math.floor(z / CELL);
  for (const site of sites) {
    const c = Math.cos(site.yaw), k = Math.sin(site.yaw), s = { ...site, c, k, hw: site.width / 2, hd: site.depth / 2 }, ex = Math.abs(c) * s.hw + Math.abs(k) * s.hd + REACH, ez = Math.abs(k) * s.hw + Math.abs(c) * s.hd + REACH;
    if (Number.isFinite(site.maxY)) {
      s.inverse = new THREE.Matrix4().compose(new THREE.Vector3(site.x, 0, site.z), new THREE.Quaternion().setFromAxisAngle(UP, site.yaw), ONE).invert();
      s.bounds = new THREE.Box3(new THREE.Vector3(-s.hw - 0.25, site.minY - 0.1, -s.hd - 0.25), new THREE.Vector3(s.hw + 0.25, site.maxY + 0.25, s.hd + 0.25));
    }
    for (let i = Math.floor((s.x - ex) / CELL); i <= (s.x + ex) / CELL; i++) for (let j = Math.floor((s.z - ez) / CELL); j <= (s.z + ez) / CELL; j++) { const at = i * 4099 + j; if (!cells.has(at)) cells.set(at, []); cells.get(at).push(s); }
  }
  return (x, z) => cells.get(key(x, z)) ?? [];
}
const within = (s, x, z, room) => { const dx = x - s.x, dz = z - s.z; return Math.abs(s.c * dx - s.k * dz) < s.hw + room && Math.abs(s.k * dx + s.c * dz) < s.hd + room; };

/** Whether a point is on ground that is taken, or within `room` metres of it (at most REACH). */
export function makeTaken(sites) {
  const near = bySquare(sites);
  return (x, z, room = 0) => near(x, z).some((s) => within(s, x, z, s.room ?? room));
}

// Horizontal clearing margin for each scattered batch, by mesh name. Grass is
// not scattered: it keeps off whatever the ground map (ground/map.js) calls built.
const MARGINS = {
  alpineRock: 2.5,
  // Boulders are instanced at up to 5.5x; their reach is added per instance.
  desertRocks: 0.5,
};

/**
 * Take out the plants and rocks that ended up in a building all the same.
 * Trees are drawn in batches, some with an offset of their own; only the
 * instances inside are removed, from every level of detail alike, so no trunk
 * comes up through a roof. Where the height of a building is known, the whole
 * plant is tested against it: a crown can reach a roof whose foot is clear.
 */
export function clearVegetation(scene, footprints) {
  scene.updateMatrixWorld(true);
  const local = new THREE.Matrix4(), world = new THREE.Matrix4(), colour = new THREE.Color();
  const relative = new THREE.Matrix4(), instanceBounds = new THREE.Box3(), near = bySquare(footprints);
  let removed = 0;
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    const baseMargin = mesh.name.startsWith('trees-') ? 6.5 : MARGINS[mesh.name];
    if (baseMargin === undefined) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const scaled = mesh.name === 'desertRocks';
    let kept = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, local); world.multiplyMatrices(mesh.matrixWorld, local);
      const x = world.elements[12], z = world.elements[14], e = local.elements;
      // The deformed unit icosahedron reaches 1.35 before the instance scale.
      const margin = baseMargin + (scaled ? 1.4 * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])) : 0);
      const excluded = near(x, z).some((s) => within(s, x, z, margin) || (s.bounds && s.bounds.intersectsBox(instanceBounds.copy(mesh.geometry.boundingBox).applyMatrix4(relative.multiplyMatrices(s.inverse, world)))));
      if (excluded) { removed++; continue; }
      if (kept !== i) {
        mesh.setMatrixAt(kept, local);
        if (mesh.instanceColor) { mesh.getColorAt(i, colour); mesh.setColorAt(kept, colour); }
      }
      kept++;
    }
    mesh.count = kept; mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  });
  return removed;
}
