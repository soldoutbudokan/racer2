/**
 * What a plant is made of: wood as tubes, leaves as sprays.
 *
 * A spray is one quad with a painted cluster of leaves on it (foliageAtlas.js).
 * Most of them turn about their middle to face the eye, stem still downward
 * (crownLight.js does it), because a cluster of leaves looks like one from
 * every side and a card does not: set at fixed angles half of them would be
 * seen on edge, as streaks. Fronds and boughs, which are flat, stay as set.
 */
import * as THREE from 'three';
import { CELLS, cellRect } from './foliageAtlas.js';
import { soak } from './soak.js';
import { clamp01, TAU } from './grow.js';

/** Metres and brightness that stand for 1 in the packed attributes. */
export const SPRAY_SPAN = 8, TINT_SPAN = 4;
const BARK = cellRect(CELLS.solid, 'bark'), MAT = cellRect(CELLS.solid, 'leaves');
const list3 = (v) => [v.x, v.y, v.z];

export class Plant {
  constructor() { this.pos = []; this.uv = []; this.tint = []; this.axis = []; this.corner = []; this.lit = []; this.idx = []; this.probes = []; this.leaves = []; }
  get count() { return this.pos.length / 3; }

  /** A place whose light is worked out: vertices that share one name the same. `dark` is taken off it. */
  probe(p, n, leaf = 1, dark = 1) { this.probes.push({ p: list3(p), n: list3(n), leaf, dark }); return this.probes.length - 1; }
  vertex(p, probe, u, v, c, leaf, axis = null, x = 0, y = 0) {
    this.pos.push(p.x, p.y, p.z); this.uv.push(u, v); this.tint.push(c[0], c[1], c[2]); this.lit.push(probe);
    this.axis.push(axis?.x ?? 0, axis?.y ?? 0, axis?.z ?? 0, leaf); this.corner.push(x, y);
  }
  /** Leaves that stop light, m² of them about a point. */
  leaf(p, area) { this.leaves.push([p.x, p.y, p.z, area]); }

  /** @param size of the grid the light is worked out on, m */
  geometry(size) {
    const g = new THREE.BufferGeometry(), light = soak(this.probes, this.leaves, size), n = this.count;
    const bytes = (values, span) => Uint8Array.from(values, (v) => Math.round(clamp01(v / span) * 255));
    const lit = new Uint8Array(n * 4), tint = new Uint8Array(n * 4);
    bytes(this.tint, TINT_SPAN).forEach((v, i) => { tint[Math.floor(i / 3) * 4 + i % 3] = v; });
    this.lit.forEach((probe, i) => {
      const k = this.probes[probe].dark, s = light.subarray(probe * 4, probe * 4 + 4);
      lit[i * 4] = s[0] * k; lit[i * 4 + 1] = 128 + (s[1] - 128) * k; lit[i * 4 + 2] = 128 + (s[2] - 128) * k; lit[i * 4 + 3] = s[3] * k;
    });
    const set = (name, array, items, whole = true) => g.setAttribute(name, new THREE.BufferAttribute(array, items, whole));
    set('position', new Float32Array(this.pos), 3, false);
    set('axis', Int8Array.from(this.axis, (v) => Math.round(v * 127)), 4);
    set('corner', Int16Array.from(this.corner, (v) => Math.round(v / SPRAY_SPAN * 32767)), 2);
    set('uv', Uint16Array.from(this.uv, (v) => Math.round(v * 65535)), 2);
    set('tint', tint, 4); set('light', lit, 4);
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    // A spray reaches as far as its corners, whichever way it faces.
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const x = Math.abs(this.corner[i * 2]), y = Math.abs(this.corner[i * 2 + 1]), far = Math.max(x, y);
      p.fromArray(this.pos, i * 3); box.expandByPoint(p.set(p.x + far, p.y + y, p.z + far)); box.expandByPoint(p.set(p.x - 2 * far, p.y - 2 * y, p.z - 2 * far));
    }
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  }
}

// A limb: rings along the points, bark running with the grain. The bark runs
// back and forth over its cell, about 2.4 m a pass and twice round a thick
// limb, and always turns at a vertex: a face with the turn in its middle would
// have one line of texels drawn out right across it.
export function tube(plant, points, radii, sides, colour, { flare = 0, dark = () => 1, skin = BARK, leaf = 0 } = {}) {
  const base = plant.count, dir = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
  let side = new THREE.Vector3(1, 0, 0), long = 0;
  for (let i = 1; i < points.length; i++) long += points[i].distanceTo(points[i - 1]);
  const pass = Math.max(1, Math.round(2.4 * (points.length - 1) / long)), half = Math.floor(sides / 2), twice = radii[0] > 0.15;
  for (let i = 0; i < points.length; i++) {
    dir.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    // Carry the ring's axis along, so a bending limb does not twist shut.
    u.copy(side).addScaledVector(dir, -side.dot(dir));
    if (u.lengthSq() < 1e-6) u.set(0, 0, 1).addScaledVector(dir, -dir.z);
    u.normalize(); v.crossVectors(dir, u); side.copy(u);
    const f = (i / pass) % 2, along = skin.v0 + (skin.v1 - skin.v0) * (f < 1 ? f : 2 - f);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, root = flare && i === 0 ? 1 + flare * (0.6 + 0.8 * Math.abs(Math.sin(a * 2.5 + 1))) : 1;
      n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      p.copy(points[i]).addScaledVector(n, radii[i] * root * (0.94 + 0.12 * Math.sin(a * 3 + i)));
      const across = !twice ? k / sides : k <= half ? k / half : (sides - k) / (sides - half);
      plant.vertex(p, plant.probe(p, n, leaf, dark(points[i])), skin.u0 + (skin.u1 - skin.u0) * across, along, colour, leaf);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * row + k, b = a + 1, c = a + row, d = c + 1;
    plant.idx.push(a, b, c, b, d, c);
  }
}

/** A cluster of leaves about `at`, growing along `axis`, that turns to face the eye. `normal` is the crown's there. */
const lower = new THREE.Vector3();
export function spray(plant, { at, axis, normal, length, width, cell, colour, flip = false, leaf = 1, cover = 0.9, dark = 1 }) {
  const r = cellRect(cell), base = plant.count;
  const feet = plant.probe(lower.copy(at).addScaledVector(axis, -length * 0.34), normal, 1, dark * 0.86), tips = plant.probe(lower.copy(at).addScaledVector(axis, length * 0.3), normal, 1, dark);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) plant.vertex(at, y < 0 ? feet : tips, x * (flip ? -1 : 1) < 0 ? r.u0 : r.u1, y < 0 ? r.v0 : r.v1, colour, leaf, axis, x * width / 2, y * length / 2);
  plant.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  for (const t of [-0.27, 0, 0.27]) plant.leaf(lower.copy(at).addScaledVector(axis, length * t), length * width * cover / 3);
}

/**
 * A flat bough or frond: one quad planted by its stem, pointing along `dir`,
 * bent by its own weight at the middle when it is long.
 */
const side_ = new THREE.Vector3(), p_ = new THREE.Vector3(), n_ = new THREE.Vector3();
export function card(plant, { at, dir, side, length, width, cell, colour, normal, sag = 0, flip = false, leaf = 1, cover = 0.7, dark = () => 1 }) {
  const r = cellRect(cell), rows = sag ? 2 : 1, base = plant.count;
  side_.copy(side).addScaledVector(dir, -side.dot(dir)).normalize();
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (const s of [-1, 1]) {
      p_.copy(at).addScaledVector(dir, length * t).addScaledVector(side_, s * width / 2); p_.y -= sag * length * t * t;
      plant.vertex(p_, plant.probe(p_, normal(p_, n_), 1, dark(t)), s * (flip ? -1 : 1) < 0 ? r.u0 : r.u1, r.v0 + (r.v1 - r.v0) * t, colour, leaf);
    }
    if (cover) for (const s of [-0.25, 0.25]) { p_.copy(at).addScaledVector(dir, length * (0.15 + 0.7 * t)).addScaledVector(side_, s * width); p_.y -= sag * length * t * t; plant.leaf(p_, length * width * cover / (2 * rows + 2)); }
  }
  for (let j = 0; j < rows; j++) { const a = base + j * 2; plant.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
}

/**
 * The closed dark mass in the middle of a dense crown. It hides the leaves of
 * the far side, which is what the eye finds there in a real one, and spares
 * drawing them.
 */
export function heart(plant, crown, scale, colour, rows = 8, cols = 12) {
  const base = plant.count, p = new THREE.Vector3(), n = new THREE.Vector3(), mid = (crown.base + crown.top) / 2, span = crown.top - crown.base;
  for (let j = 0; j <= rows; j++) {
    const t = 0.03 + 0.94 * j / rows, y = mid + (crown.base + span * t - mid) * Math.min(0.9, scale + 0.12);
    for (let i = 0; i <= cols; i++) {
      const a = (i % cols) / cols * TAU, r = crown.reach(crown.base + span * t, a) * scale * (j === 0 || j === rows ? 0.25 : 1);
      p.set(Math.cos(a) * r, y, Math.sin(a) * r); n.set(Math.cos(a), (y - mid) / span * 1.6, Math.sin(a)).normalize();
      // The mat of leaves runs back and forth, once across every two faces.
      plant.vertex(p, plant.probe(p, n, 1, 0.8), i % 2 ? MAT.u1 : MAT.u0, MAT.v0 + (MAT.v1 - MAT.v0) * (j % 4 < 3 ? (j % 4) / 2 % 1.01 : 0.5), colour, 1);
      if (i < cols) for (const f of [0.5, 0.9]) plant.leaf(p_.set(p.x * f, p.y, p.z * f), r * span / rows * 0.55);
    }
  }
  const row = cols + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = base + j * row + i, b = a + 1, c = a + row, d = c + 1;
    plant.idx.push(a, c, b, b, c, d);
  }
}
