/**
 * How wood grows: the outline a crown fills, the masses of leaves in it, and
 * the limbs that carry them.
 *
 * Seen from a road a broadleaf crown is not one ball of leaves but a heap of
 * them, no two the same size: a few great ones on the main limbs, small ones on
 * the shoots between and beyond, and the sky in the gaps. So the masses are set
 * out first, over the outline the species fills, and branches then reach for
 * them from the trunk a step at a time (space colonisation). Thickness follows
 * from what each limb carries.
 */
import * as THREE from 'three';
import { rand } from '../rng.js';

export const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
export const rnd = (a, b) => a + rand() * (b - a);
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Piecewise-linear profile [[t, r], ...] with the corners eased.
export function profile(points) {
  return (t) => {
    let i = 0;
    while (i < points.length - 2 && t > points[i + 1][0]) i++;
    const [t0, r0] = points[i], [t1, r1] = points[i + 1];
    return r0 + (r1 - r0) * smooth(t0, t1, t);
  };
}

/** Radius by height of a rounded crown: widest at `waist`, `foot` as wide at its base. */
export const dome = (r, waist = 0.42, foot = 0.55) => profile([[0, r * foot], [waist * 0.55, r * 0.9], [waist, r], [0.74, r * 0.8], [0.92, r * 0.44], [1, r * 0.1]]);

// The outline a crown fills. `radius(t)` runs from its base (0) to its top (1);
// lobes push the outline in and out so no two sides of a tree match.
export function makeCrown({ base, top, radius, lobes = 0.2, box = null }) {
  const waves = Array.from({ length: 5 }, () => ({ n: 2 + Math.floor(rand() * 4), v: rnd(1.5, 4.5), p: rand() * TAU, q: rand() * TAU, a: rnd(0.4, 1) }));
  const total = waves.reduce((s, w) => s + w.a, 0);
  return {
    base, top,
    reach(y, angle) {
      const t = (y - base) / (top - base);
      if (t < 0 || t > 1) return 0;
      let k = 0;
      for (const w of waves) k += w.a * Math.sin(w.n * angle + w.p) * Math.cos(w.v * t * TAU * 0.5 + w.q);
      const square = box ? Math.min(box[0] / Math.max(1e-3, Math.abs(Math.cos(angle))), box[1] / Math.max(1e-3, Math.abs(Math.sin(angle)))) : 1;
      return radius(t) * square * (1 + lobes * 1.6 * k / total);
    },
  };
}

/**
 * Masses of leaves over the outline, as flattened balls { at, r, flat }.
 *
 *   count   how many to try for
 *   size    smallest and largest radius, m. The great ones are set first and
 *           the small ones find room between them
 *   flat    height of one against its width
 *   apart   closest two may stand, as a share of their radii together
 *   inner   share of them that stand inside the crown, not on its outline
 */
export function setMasses(crown, { count, size, flat = 0.72, apart = 0.62, inner = 0.15 }) {
  const list = [], span = crown.top - crown.base, rows = [], full = 40;
  let area = 0;
  for (let i = 0; i < full; i++) { const y = crown.base + span * (i + 0.5) / full; let r = 0; for (let k = 0; k < 8; k++) r += crown.reach(y, k / 8 * TAU) / 8; area += r; rows.push(area); }
  // Not on top of another, and not on its own in the air either.
  const add = (x, y, z, r) => {
    let near = Infinity; for (const m of list) near = Math.min(near, Math.hypot(m.at.x - x, (m.at.y - y) / flat, m.at.z - z) / (m.r + r));
    if (near > apart && (near < 1.02 || r > 0.6 * size[1])) list.push({ at: new THREE.Vector3(x, y, z), r, flat });
  };
  { const r = size[0] * 1.05; add(rnd(-0.3, 0.3), crown.top - r * flat, rnd(-0.3, 0.3), r); }   // the head
  for (let tries = 0; list.length < count && tries < count * 60; tries++) {
    const pick = rand() * area, a = rand() * TAU, r = (size[1] + (size[0] - size[1]) * (list.length / count) ** 0.6) * rnd(0.85, 1.15), deep = rand() < inner ? rnd(0.15, 0.6) : 1;
    let y = crown.base + span * (rows.findIndex((w) => w >= pick) + rand()) / full;
    y = Math.max(crown.base + r * flat * 0.55, Math.min(crown.top - r * flat * 0.9, y));
    const out = Math.max(0, crown.reach(y, a) - r * 0.85) * deep;
    add(Math.cos(a) * out, y, Math.sin(a) * out, r);
  }
  return list;
}

/** A stem with a lean and a wander to it, from the origin up. */
export function sway(height, lean, steps) {
  const a = rand() * TAU, b = rand() * TAU, points = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push(new THREE.Vector3(Math.cos(a) * lean * t * t + Math.cos(b) * lean * 0.3 * Math.sin(t * 5), t * height, Math.sin(a) * lean * t * t + Math.sin(b) * lean * 0.3 * Math.sin(t * 5)));
  }
  return points;
}

/** Branches grow toward the points nearest them and stop where they get there. */
export function growLimbs(trunk, points, { step, reach, kill, lift, from }) {
  const nodes = trunk.map((p, i) => ({ p, parent: i - 1 }));
  const alive = points.slice(), pull = new THREE.Vector3();
  for (let round = 0; round < 60 && alive.length; round++) {
    const wants = new Map();
    for (const q of alive) {
      let best = -1, bestD = reach * reach;
      for (let i = from; i < nodes.length; i++) { const d = nodes[i].p.distanceToSquared(q); if (d < bestD) { bestD = d; best = i; } }
      if (best < 0) continue;
      if (!wants.has(best)) wants.set(best, new THREE.Vector3());
      wants.get(best).add(pull.subVectors(q, nodes[best].p).normalize());
    }
    if (!wants.size) break;
    let grew = 0;
    for (const [i, dir] of wants) {
      const node = nodes[i];
      if (node.kids >= 3) continue;
      dir.normalize().addScaledVector(UP, lift);
      if (node.dir) dir.addScaledVector(node.dir, 0.55);           // wood does not turn on the spot
      dir.x += rnd(-0.16, 0.16); dir.y += rnd(-0.12, 0.12); dir.z += rnd(-0.16, 0.16);
      dir.normalize();
      const p = node.p.clone().addScaledVector(dir, step);
      if (nodes.some((n) => n.parent === i && n.p.distanceToSquared(p) < step * step * 0.12)) continue;
      node.kids = (node.kids ?? 0) + 1;
      nodes.push({ p, parent: i, dir: dir.clone() }); grew++;
    }
    for (let k = alive.length - 1; k >= 0; k--) if (nodes.some((n) => n.p.distanceToSquared(alive[k]) < kill * kill)) alive.splice(k, 1);
    if (!grew) break;
  }
  return nodes;
}

/** Thickness from the load each limb carries, thinnest at the twigs. */
export function thicken(nodes, girth, twig) {
  for (const n of nodes) { n.children = []; n.load = 0; }
  nodes.forEach((n, i) => { if (n.parent >= 0) nodes[n.parent].children.push(i); });
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (!n.children.length) n.load = 1;
    if (n.parent >= 0) nodes[n.parent].load += n.load;
  }
  const most = nodes[0].load;
  for (const n of nodes) n.r = Math.max(twig, girth * Math.pow(n.load / most, 0.55));
}

/** The skeleton as runs of nodes, each from a fork to the end of its thickest child. */
export function limbRuns(nodes) {
  const runs = [], follow = (i, parent) => {
    const run = parent < 0 ? [] : [parent];
    for (let k = i; ;) {
      run.push(k);
      const kids = nodes[k].children.slice().sort((a, b) => nodes[b].r - nodes[a].r);
      for (const kid of kids.slice(1)) follow(kid, k);
      if (!kids.length) break;
      k = kids[0];
    }
    runs.push(run);
  };
  follow(0, -1);
  return runs;
}

/** The ellipsoid nearest to a crown, for turning its picture (pictures.js). */
export function bodyOf(crown) {
  let wide = 0, area = 0, moment = 0;
  for (let t = 0.02; t < 1; t += 0.04) {
    const y = crown.base + t * (crown.top - crown.base);
    let r = 0; for (let a = 0; a < TAU; a += TAU / 12) r += crown.reach(y, a) / 12;
    wide = Math.max(wide, r); area += r; moment += r * y;
  }
  return { y: moment / area, rx: wide, ry: Math.max((crown.top - crown.base) * 0.52, 0.5), foot: crown.base };
}
