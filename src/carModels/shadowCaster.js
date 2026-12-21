import * as THREE from 'three';
import { buildLoftHull } from './loftBuilder.js';

// What a car draws into the shadow map: one closed shape for the whole car.
//
// The shell, wing, splitter and tyres used to go in as they are seen, 11 to 14
// draws and 35-50 thousand triangles a car for texels 9 to 18 cm across. The
// openings went in with them, so a closed car threw a convertible's shadow and
// every wheel had a hole of sunlight through it. This is a coarse loft with no
// openings, the parts that stand clear of it and four solid wheels, thinned to
// two or three thousand triangles. Projected along the sun onto the road, it
// matches the outline of the full-detail solid car to within 1 % (5 % for the
// single-seater, which is mostly thin parts).
//
// It lives at the end of the hull's own buffers and is picked by draw range,
// so there is no extra mesh for the main pass to draw.

const CELL = 0.12;          // m: corners in the same cell become one
const TYRE = { radius: 0.36, width: 0.26, sides: 14 };   // wheels.js, less the bulge

function pushTriangles(out, geometry, matrix) {
  const position = geometry.getAttribute('position'), { index } = geometry;
  const v = new THREE.Vector3();
  for (let i = 0; i < (index ?? position).count; i++) {
    v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
    out.push([v.x, v.y, v.z]);
  }
}

// Weld every corner to the outermost one in its cell, so the outline does not
// shrink, and drop the triangles that collapse or repeat.
function thin(corners) {
  const cells = new Map(), kept = [], index = [], seen = new Set();
  const reach = (p) => Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]);
  const ids = corners.map((p) => {
    const cell = p.map((v) => Math.round(v / CELL)).join();
    if (!cells.has(cell)) cells.set(cell, kept.push(p) - 1);
    const id = cells.get(cell);
    if (reach(p) > reach(kept[id])) kept[id] = p;
    return id;
  });
  for (let i = 0; i < ids.length; i += 3) {
    const t = ids.slice(i, i + 3);
    if (new Set(t).size < 3) continue;
    // Start from the lowest id: the same face always gives the same key, and
    // its two sides give different ones.
    const s = t.indexOf(Math.min(...t));
    const key = [t[s], t[(s + 1) % 3], t[(s + 2) % 3]].join();
    if (seen.has(key)) continue;
    seen.add(key);
    index.push(...t);
  }
  return { kept, index };
}

/**
 * Append the caster to a hull geometry and leave the draw range on the hull.
 *   parts   meshes that stand clear of the shell, in the hull's own frame
 *   wheels  the four hub positions in that frame
 */
export function appendShadowCaster(geometry, { keys, capRoll, parts, wheels }) {
  const corners = [];
  const shell = buildLoftHull(keys, { ringsPerSegment: 3, profilePoints: 16, capRoll });
  pushTriangles(corners, shell, new THREE.Matrix4());
  shell.dispose();
  for (const { geometry: part, matrix } of parts) pushTriangles(corners, part, matrix);
  const { kept, index } = thin(corners);

  // The wheels are simple already, and thinning would square them off.
  const tyre = new THREE.CylinderGeometry(TYRE.radius, TYRE.radius, TYRE.width, TYRE.sides).rotateZ(Math.PI / 2);
  for (const hub of wheels) {
    const base = kept.length;
    const tread = tyre.getAttribute('position');
    for (let i = 0; i < tread.count; i++) kept.push([tread.getX(i) + hub.x, tread.getY(i) + hub.y, tread.getZ(i) + hub.z]);
    for (const i of tyre.index.array) index.push(base + i);
  }
  tyre.dispose();

  // Bounds stay those of the shell the main pass draws.
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  const first = geometry.getAttribute('position').count, shellCount = geometry.index.count;
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const array = new Float32Array((first + kept.length) * attribute.itemSize);
    array.set(attribute.array);
    if (name === 'position') array.set(kept.flat(), first * 3);
    if (name === 'normal') for (let i = first; i < first + kept.length; i++) array[i * 3 + 1] = 1;
    geometry.setAttribute(name, new THREE.BufferAttribute(array, attribute.itemSize));
  }
  geometry.setIndex([...geometry.index.array, ...index.map((i) => i + first)]);
  geometry.setDrawRange(0, shellCount);
}

/** Make a hull mesh draw its caster, not its shell, into the shadow map. */
export function castAsWhole(hull) {
  const { geometry } = hull, shellCount = geometry.drawRange.count;
  hull.castShadow = true;
  hull.onBeforeShadow = () => geometry.setDrawRange(shellCount, Infinity);
  hull.onAfterShadow = () => geometry.setDrawRange(0, shellCount);
}
