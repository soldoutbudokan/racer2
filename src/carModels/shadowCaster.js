import * as THREE from 'three';

// What a car draws into the shadow map: one closed shape for the whole car.
//
// A window, a grille or a spoke is lost in shadow texels 5 to 9 cm across, but
// an opening is not: drawn as it is seen, a closed car throws a convertible's
// shadow and every wheel has a hole of sunlight through it. So this is the
// finished bodywork and glass with every corner moved to the outermost one near
// it, which closes the gaps and leaves two or three thousand triangles, and
// four solid wheels. Only the sides that face away from the sun are drawn, or
// the car would shade itself; and as a body has no floor, light that came in
// through the roof would leave under the bumper. A block inside stops it.
//
// It lives at the end of the paint's own buffers and is picked by draw range,
// so there is no extra mesh for the main pass to draw.

const CELL = 0.12;          // m: corners in the same cell become one
const TYRE = { radius: 0.36, width: 0.26, sides: 14 };   // wheels.js, less the bulge

function thin(moulds) {
  const cells = new Map(), kept = [], index = [], seen = new Set();
  const reach = (p) => Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]);
  for (const { position, index: tris, until = tris.length } of moulds) {
    const ids = new Map(), id = (v) => {
      if (ids.has(v)) return ids.get(v);
      const p = [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]], cell = p.map((x) => Math.round(x / CELL)).join();
      if (!cells.has(cell)) cells.set(cell, kept.push(p) - 1);
      const k = cells.get(cell);
      if (reach(p) > reach(kept[k])) kept[k] = p;
      ids.set(v, k);
      return k;
    };
    for (let i = 0; i < until; i += 3) {
      const t = [id(tris[i]), id(tris[i + 1]), id(tris[i + 2])];
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
      // Start from the lowest: the same face always gives the same key, and its
      // two sides give different ones.
      const s = t.indexOf(Math.min(...t)), key = `${t[s]},${t[(s + 1) % 3]},${t[(s + 2) % 3]}`;
      if (!seen.has(key)) { seen.add(key); index.push(...t); }
    }
  }
  return { kept, index };
}

/**
 * Append the caster to the paint's geometry and leave the draw range on the paint.
 *   moulds  whatever makes up the outline; `until` stops at an index
 *   hubs    the four wheel centres, in the body's frame
 *   core    the block inside: its two far corners, or null
 */
export function appendShadowCaster(geometry, moulds, hubs, core = null) {
  const { kept, index } = thin(moulds);
  if (core) {
    const [a, b] = core, box = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]), at = box.getAttribute('position'), base = kept.length;
    for (let i = 0; i < at.count; i++) kept.push([0, 1, 2].map((k) => at.getComponent(i, k) + (a[k] + b[k]) / 2));
    for (const i of box.index.array) index.push(base + i);
    box.dispose();
  }
  const tyre = new THREE.CylinderGeometry(TYRE.radius, TYRE.radius, TYRE.width, TYRE.sides).rotateZ(Math.PI / 2), tread = tyre.getAttribute('position');
  for (const [x, y, z] of hubs) {
    const base = kept.length;
    for (let i = 0; i < tread.count; i++) kept.push([tread.getX(i) + x, tread.getY(i) + y, tread.getZ(i) + z]);
    for (const i of tyre.index.array) index.push(base + i);
  }
  tyre.dispose();

  // Bounds stay those of the paint the main pass draws.
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  const first = geometry.getAttribute('position').count, count = geometry.index.count;
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const array = new attribute.array.constructor((first + kept.length) * attribute.itemSize);
    array.set(attribute.array);
    if (name === 'position') array.set(kept.flat(), first * 3);
    if (name === 'normal') for (let i = first; i < first + kept.length; i++) array[i * 3 + 1] = 1;
    geometry.setAttribute(name, new THREE.BufferAttribute(array, attribute.itemSize, attribute.normalized));
  }
  const all = new Uint32Array(count + index.length);
  all.set(geometry.index.array); index.forEach((i, k) => { all[count + k] = i + first; });
  geometry.setIndex(new THREE.BufferAttribute(all, 1));
  geometry.setDrawRange(0, count);
}

/** Make a car's paint mesh draw its caster, not itself, into the shadow map. */
export function castAsWhole(mesh) {
  const { geometry } = mesh, { count } = geometry.drawRange;
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => geometry.setDrawRange(count, Infinity);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, count);
}
