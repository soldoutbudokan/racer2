/**
 * A circuit's standing trees, at every distance.
 *
 * Each tree is planted once, as a quad showing its picture (pictures.js), in
 * batches that are culled as a block. Before a view is drawn, the trees close
 * to its camera are looked up and their models put in a small pool, one draw
 * per species. The two cross-fade over a few metres and share one light, so
 * the swap does not show. What a frame costs then depends on how many trees
 * stand near the camera, not on how many a circuit has.
 */
import * as THREE from 'three';
import { makeFoliageAtlas, WOODLAND } from './foliageAtlas.js';
import { DESERT } from './desertFoliage.js';
import { TOWN } from './townFoliage.js';
import { buildSpecies } from './species.js';
import { makePictures } from './pictures.js';
import { hideFromOverridePasses } from '../noise.js';
import { lensOf } from '../thin.js';
import { forest, handoverShare, makeTreeMaterial, nearTrees, packTint, SOLID } from './crownLight.js';

const BATCH = 340;         // m, side of the square whose trees are drawn together
const CELL = 30;           // m, grid the near trees are looked up in
const POOL = 256;          // models of one species in view at once
const BAND = 12;           // m, over which a model and its picture cross-fade
const THROUGH_LENS = 170;  // models at most when a long lens looks into the distance

const UP = new THREE.Vector3(0, 1, 0);

/**
 * @param {THREE.Object3D} parent
 * @param {'broadleaf'|'pine'|'desert'|'town'} type
 * @returns `species` to choose from, `plant(sites)` to stand them up, and
 *   `show(renderer, camera)` to call before each view of the scene is drawn
 */
export function makeForest(parent, type) {
  const atlas = makeFoliageAtlas({ desert: DESERT, town: TOWN }[type] ?? WOODLAND), species = buildSpecies(type), pictures = makePictures(species, atlas);
  const batches = [];

  // The soft edges of the trees in `mesh` (crownLight.js, SOLID), after the sky
  // and before what stands in front of trees. The same trees: what is taken out
  // of the mesh is gone from here too.
  function addEdges(mesh, material) {
    const edge = new THREE.InstancedMesh(mesh.geometry, material, 0);
    edge.name = `tree-edges-${mesh.name}`; edge.renderOrder = -2; edge.frustumCulled = mesh.frustumCulled;
    edge.instanceMatrix = mesh.instanceMatrix; edge.instanceColor = mesh.instanceColor;
    for (const same of ['count', 'boundingSphere']) Object.defineProperty(edge, same, { get: () => mesh[same], set() {} });
    hideFromOverridePasses(edge); mesh.add(edge); return edge;
  }

  // A site is { x, y, z, kind, size, slim, yaw, up, tint, crowd }.
  function plant(sites) {
    const squares = new Map();
    for (const s of sites) {
      const key = `${Math.floor(s.x / BATCH)},${Math.floor(s.z / BATCH)}`;
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push(s);
    }
    const matrix = new THREE.Matrix4(), spin = new THREE.Quaternion(), tilt = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color();
    for (const [key, list] of squares) {
      const mesh = new THREE.InstancedMesh(pictures.quad, pictures.material, list.length);
      mesh.name = `trees-${key}`;
      mesh.castShadow = true; mesh.customDepthMaterial = pictures.shadow;
      list.forEach((s, i) => {
        const { half, height } = species[s.kind];
        spin.setFromAxisAngle(UP, s.yaw); tilt.setFromUnitVectors(UP, s.up);
        matrix.compose(at.set(s.x, s.y, s.z), tilt.multiply(spin), scale.set(half * s.size * s.slim, height * s.size, half * s.size * s.slim));
        mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, packTint(colour, s.tint, s.kind, s.crowd));
      });
      mesh.computeBoundingSphere();
      batches.push(mesh); parent.add(mesh);
      addEdges(mesh, pictures.fringe);
    }
  }

  // ---- models near the camera ----
  const edges = [], pools = species.map((s) => {
    const mesh = new THREE.InstancedMesh(s.geometry, makeTreeMaterial(atlas, s), POOL);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.name = `trees-near-${s.name}`; mesh.count = 0;
    mesh.frustumCulled = false;                    // the pool only holds what is in view
    edges.push(addEdges(mesh, makeTreeMaterial(atlas, s, true)));
    parent.add(mesh);
    return mesh;
  });

  // Where every tree stands, by square of the lookup grid. Built at the first
  // view, since buildings clear trees out of their way after the planting.
  let grid = null;
  function survey() {
    grid = new Map();
    for (const mesh of batches) for (let i = 0; i < mesh.count; i++) {
      const e = mesh.instanceMatrix.array, o = i * 16, x = e[o + 12], z = e[o + 14], key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push({ mesh, i, x, y: e[o + 13], z, tall: Math.hypot(e[o + 4], e[o + 5], e[o + 6]), wide: Math.hypot(e[o], e[o + 1], e[o + 2]), kind: Math.floor(mesh.instanceColor.array[i * 3] / 4), d: 0, near: 0 });
    }
  }

  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(), found = [];
  let calm = Infinity;
  function show(renderer, camera) {
    pictures.draw(renderer);
    if (!grid) survey();
    // A tree is swapped for its picture when it has become small, and through a
    // long lens that is far away.
    const lens = lensOf(camera), eye = camera.matrixWorld.elements, ex = eye[12], ez = eye[14];
    let reach = (nearTrees.metres + BAND) * lens;
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    found.length = 0;
    for (let i = Math.floor((ex - reach) / CELL); i <= Math.floor((ex + reach) / CELL); i++) for (let j = Math.floor((ez - reach) / CELL); j <= Math.floor((ez + reach) / CELL); j++) {
      const square = grid.get(i * 4096 + j);
      if (square) for (const t of square) {
        // How far off it would be if it were as tall as most.
        t.near ||= handoverShare(t.tall) ** 2; t.d = ((t.x - ex) ** 2 + (t.z - ez) ** 2) / t.near;
        if (t.d > reach * reach) continue;
        ball.center.set(t.x, t.y + t.tall / 2, t.z); ball.radius = Math.max(t.tall / 2, t.wide) * 1.2;
        if (frustum.intersectsSphere(ball)) found.push(t);
      }
    }
    found.sort((a, b) => a.d - b.d);               // nearest first, so what it hides is not shaded
    if (lens > 1.5) {
      // As many as a frame can take. When the pan clears some of them the reach
      // grows again slowly, or a whole wood would change at once.
      calm = Math.min(reach, calm * 1.02, found.length > THROUGH_LENS ? Math.sqrt(found[THROUGH_LENS].d) : Infinity);
      reach = calm; while (found.length && found[found.length - 1].d > reach * reach) found.pop();
    } else calm = Infinity;
    const band = Math.min(BAND * lens, reach * 0.3);
    forest.uHandover.value.set(reach - band, band);
    // Through a long lens many more are modelled, all of them out of focus:
    // there one drawing will do.
    const soft = lens <= 1.5; for (const edge of edges) edge.visible = soft;
    forest.uFilled.value = soft ? SOLID : 0.5;
    for (const pool of pools) pool.count = 0;
    for (const t of found) {
      const pool = pools[t.kind], { half, height } = species[t.kind], n = pool.count;
      if (n === POOL) continue;
      const from = t.mesh.instanceMatrix.array, to = pool.instanceMatrix.array, a = t.i * 16, b = n * 16;
      // The quad is one unit big, the model is in metres.
      for (let k = 0; k < 4; k++) { to[b + k] = from[a + k] / half; to[b + 4 + k] = from[a + 4 + k] / height; to[b + 8 + k] = from[a + 8 + k] / half; to[b + 12 + k] = from[a + 12 + k]; }
      for (let k = 0; k < 3; k++) pool.instanceColor.array[n * 3 + k] = t.mesh.instanceColor.array[t.i * 3 + k];
      pool.count++;
    }
    for (const pool of pools) if (pool.count) for (const attribute of [pool.instanceMatrix, pool.instanceColor]) {
      attribute.clearUpdateRanges(); attribute.addUpdateRange(0, pool.count * attribute.itemSize); attribute.needsUpdate = true;
    }
  }
  return { species, plant, show, pictures };
}
