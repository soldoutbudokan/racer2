/**
 * How each tree and shrub grows, and the geometry it becomes.
 *
 * A broadleaf crown is grown, not assembled: points are scattered through the
 * outline the species fills, and branches reach for them from the trunk a step
 * at a time (space colonisation). Limb thickness then follows from how much
 * each one carries. The leaves are sprays planted along the outer twigs, so
 * the clumps, the gaps between them and the wood showing through all come from
 * the same skeleton. Conifers have a rule of their own: a straight spar with
 * whorls of branches, long and drooping at the bottom, short and rising on top.
 *
 * Every model is in metres, with its trunk on the origin.
 */
import * as THREE from 'three';
import { rand } from '../rng.js';
import { CELLS, cellRect } from './foliageAtlas.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const rnd = (a, b) => a + rand() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Piecewise-linear profile [[t, r], ...] with the corners eased.
function profile(points) {
  return (t) => {
    let i = 0;
    while (i < points.length - 2 && t > points[i + 1][0]) i++;
    const [t0, r0] = points[i], [t1, r1] = points[i + 1];
    return r0 + (r1 - r0) * smooth(t0, t1, t);
  };
}

// The outline a crown fills. `radius(t)` runs from its base (0) to its top (1);
// lobes push the outline in and out so no two sides of a tree match.
function makeCrown({ base, top, radius, lobes = 0.2, box = null }) {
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

function scatterIn(crown, count, hollow) {
  const points = [];
  let widest = 0;
  for (let t = 0; t <= 1; t += 0.05) for (let a = 0; a < TAU; a += 0.5) widest = Math.max(widest, crown.reach(crown.base + t * (crown.top - crown.base), a));
  for (let tries = 0; points.length < count && tries < count * 60; tries++) {
    const y = rnd(crown.base, crown.top), a = rand() * TAU, r = widest * Math.sqrt(rand()), edge = crown.reach(y, a);
    if (r > edge || r < edge * hollow * rand()) continue;
    points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return points;
}

// Branches grow toward the points nearest them and stop where they get there.
function grow(trunk, points, { step, reach, kill, lift, from }) {
  const nodes = trunk.map((p, i) => ({ p, parent: i - 1, order: 0 }));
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
      nodes.push({ p, parent: i, dir: dir.clone(), order: 0 }); grew++;
    }
    for (let k = alive.length - 1; k >= 0; k--) if (nodes.some((n) => n.p.distanceToSquared(alive[k]) < kill * kill)) alive.splice(k, 1);
    if (!grew) break;
  }
  return nodes;
}

// Thickness from the load each limb carries, thinnest at the twigs.
function thicken(nodes, girth, twig) {
  for (const n of nodes) { n.children = []; n.load = 0; }
  nodes.forEach((n, i) => { if (n.parent >= 0) nodes[n.parent].children.push(i); });
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (!n.children.length) n.load = 1;
    if (n.parent >= 0) nodes[n.parent].load += n.load;
  }
  const most = nodes[0].load;
  for (const n of nodes) n.r = Math.max(twig, girth * Math.pow(n.load / most, 0.62));
}

// ---------------------------------------------------------------- geometry

class Mesh {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.leaf = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vertex(p, n, u, v, c, leaf, ao) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]); this.leaf.push(leaf, ao);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), small = (list, size) => new THREE.BufferAttribute(Uint8Array.from(list, (v) => Math.round(clamp01(v) * 255)), size, true);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nor, (v) => Math.round(v * 127)), 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('leaf', small(this.leaf, 2));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

const BARK = cellRect(CELLS.solid, 'bark'), MAT = cellRect(CELLS.solid, 'leaves');

// A limb: rings along the points, bark running with the grain. The bark runs
// back and forth over its cell, about 2.4 m a pass and twice round a thick
// limb, and always turns at a vertex: a face with the turn in its middle would
// have one line of texels drawn out right across it.
function tube(mesh, points, radii, sides, colour, { flare = 0, ao = () => 1, skin = BARK } = {}) {
  const base = mesh.count, dir = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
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
      mesh.vertex(p, n, skin.u0 + (skin.u1 - skin.u0) * across, along, colour, 0, ao(points[i]));
    }
  }
  const row = sides + 1;
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * row + k, b = a + 1, c = a + row, d = c + 1;
    mesh.idx.push(a, b, c, b, d, c);
  }
}

// A spray: one quad planted by its stem, pointing along `dir`, bent by its own
// weight at the middle when it is long. Its normals belong to the clump and
// the crown, not to the card, so a crown is lit as a mass and not as confetti.
const cardSide = new THREE.Vector3(), cardP = new THREE.Vector3(), cardN = new THREE.Vector3();
function spray(mesh, { at, dir, side, length, width, cell, colour, normal, ao, sag = 0, flip = false, leaf = 1 }) {
  const r = cellRect(cell), rows = sag ? 2 : 1, base = mesh.count;
  cardSide.copy(side).addScaledVector(dir, -side.dot(dir)).normalize();
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (const s of [-1, 1]) {
      cardP.copy(at).addScaledVector(dir, length * t).addScaledVector(cardSide, s * width / 2);
      cardP.y -= sag * length * t * t;
      normal(cardP, cardN);
      const k = s * (flip ? -1 : 1) < 0 ? r.u0 : r.u1;
      mesh.vertex(cardP, cardN, k, r.v0 + (r.v1 - r.v0) * t, colour, leaf, ao(cardP, t));
    }
  }
  for (let j = 0; j < rows; j++) { const a = base + j * 2; mesh.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
}

// Dark closed mass inside a dense crown. It hides the far side's leaves, which
// is what the eye finds there in a real one, and spares drawing them.
function heart(mesh, crown, scale, colour, ao, rows = 8, cols = 12) {
  const base = mesh.count, p = new THREE.Vector3(), n = new THREE.Vector3(), mid = (crown.base + crown.top) / 2;
  for (let j = 0; j <= rows; j++) {
    const t = 0.03 + 0.94 * j / rows, y = mid + (crown.base + (crown.top - crown.base) * t - mid) * Math.min(0.9, scale + 0.12);
    for (let i = 0; i <= cols; i++) {
      const a = (i % cols) / cols * TAU, r = crown.reach(crown.base + (crown.top - crown.base) * t, a) * scale * (j === 0 || j === rows ? 0.25 : 1);
      p.set(Math.cos(a) * r, y, Math.sin(a) * r);
      n.set(Math.cos(a), (y - mid) / (crown.top - crown.base) * 1.6, Math.sin(a)).normalize();
      // The mat of leaves runs back and forth, once across every two faces.
      mesh.vertex(p, n, i % 2 ? MAT.u1 : MAT.u0, MAT.v0 + (MAT.v1 - MAT.v0) * (j % 4 < 3 ? (j % 4) / 2 % 1.01 : 0.5), colour, 1, ao);
    }
  }
  const row = cols + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = base + j * row + i, b = a + 1, c = a + row, d = c + 1;
    mesh.idx.push(a, c, b, b, c, d);
  }
}

// The ellipsoid that stands in for the crown when the sun is traced through it.
function bodyOf(crown) {
  let wide = 0, area = 0, moment = 0;
  for (let t = 0.02; t < 1; t += 0.04) {
    const y = crown.base + t * (crown.top - crown.base);
    let r = 0; for (let a = 0; a < TAU; a += TAU / 12) r += crown.reach(y, a) / 12;
    wide = Math.max(wide, r); area += r; moment += r * y;
  }
  return { y: moment / area, rx: wide, ry: Math.max((crown.top - crown.base) * 0.52, 0.5) };
}

function sway(height, lean, steps) {
  const a = rand() * TAU, b = rand() * TAU, points = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push(new THREE.Vector3(Math.cos(a) * lean * t * t + Math.cos(b) * lean * 0.3 * Math.sin(t * 5), t * height, Math.sin(a) * lean * t * t + Math.sin(b) * lean * 0.3 * Math.sin(t * 5)));
  }
  return points;
}

// ---------------------------------------------------------------- species

function broadleaf(o) {
  const full = new Mesh();
  const crown = makeCrown(o.crown), body = bodyOf(crown), bark = o.bark, green = o.leaf;
  const trunk = sway(o.trunk ?? o.crown.base + (o.crown.top - o.crown.base) * 0.42, o.lean ?? 0.5, o.trunkSteps ?? 8);
  const from = Math.max(1, trunk.findIndex((p) => p.y >= o.crown.base * 0.92));
  const points = scatterIn(crown, o.points ?? 150, o.hollow ?? 0.75);
  const nodes = grow(trunk, points, { step: o.step ?? 0.85, reach: o.reach ?? 7, kill: o.kill ?? 1.15, lift: o.lift ?? 0.12, from });
  thicken(nodes, o.girth, 0.018);

  // How far out in the crown a point is: 0 in the middle, 1 at the outline.
  const depthOf = (p) => {
    const edge = crown.reach(Math.min(crown.top - 0.05, Math.max(crown.base + 0.05, p.y)), Math.atan2(p.z, p.x));
    return clamp01(Math.max(Math.hypot(p.x, p.z) / Math.max(0.4, edge), (p.y - body.y) / (crown.top - body.y)));
  };
  const woodAo = (p) => 0.78 - (0.52 - 0.22 * depthOf(p)) * smooth(crown.base - 0.5, crown.base + 1.8, p.y);

  // Wood, one tube per run of limb from a fork to its twig.
  const runs = [];
  const follow = (i, parent) => {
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
  for (const run of runs) {
    const first = nodes[run[Math.min(1, run.length - 1)]].r, main = run[0] === 0;
    if (!main && first < 0.03) continue;
    const kept = run.filter((_, k) => k === 0 || k === run.length - 1 || k % (main ? 1 : first > 0.12 ? 2 : 3) === 0);
    const radii = kept.map((k, j) => (j === 0 && !main ? Math.min(nodes[k].r, first * 1.15) : nodes[k].r));
    tube(full, kept.map((k) => nodes[k].p), radii, main ? 8 : first > 0.12 ? 5 : 3, bark, { flare: main ? 0.5 : 0, ao: woodAo });
  }

  // Leaves along the thin wood, thickest at the ends. Each spray leaves the
  // twig at its own place: several from one point make a ball of leaves.
  const spots = [];
  nodes.forEach((n, i) => {
    if (i < trunk.length || n.r > o.girth * 0.3) return;
    const end = !n.children.length, from = nodes[n.parent].p;
    for (let k = 0; k < (end ? 4 : 3); k++) spots.push({ n, end, p: from.clone().lerp(n.p, rnd(end ? 0.35 : 0, 1)), key: rand() * (end ? 0.8 : 1) });
  });
  spots.sort((a, b) => a.key - b.key); spots.length = Math.min(spots.length, o.sprays);
  const dir = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
  const nRadial = new THREE.Vector3();
  spots.forEach(({ n, end, p: root }) => {
    out.set(root.x, (root.y - body.y) * 0.7, root.z).normalize();
    dir.copy(n.dir).multiplyScalar(end ? 0.75 : 0.3).addScaledVector(out, 0.5).addScaledVector(UP, o.rise ?? 0.1);
    dir.x += rnd(-0.95, 0.95); dir.y += rnd(-0.5, 0.5); dir.z += rnd(-0.95, 0.95); dir.normalize();
    side.set(rnd(-1, 1), rnd(-0.8, 0.8), rnd(-1, 1));
    const length = rnd(...o.spray) * (end ? 1.05 : 0.95), centre = root.clone().addScaledVector(out, -0.5);
    const normal = (p, into) => {
      into.subVectors(p, centre).normalize().multiplyScalar(0.5);
      nRadial.set(p.x / body.rx, (p.y - body.y) / body.ry, p.z / body.rx).normalize();
      return into.addScaledVector(nRadial, 0.8).normalize();
    };
    const depth = depthOf(root), tint = rnd(0.82, 1.18), warm = rnd(-0.06, 0.08);
    const colour = [green[0] * tint * (1 + warm), green[1] * tint, green[2] * tint * (1 - warm)];
    spray(full, {
      at: root.clone().addScaledVector(dir, -length * 0.15), dir, side, length, width: length * rnd(0.86, 1.1),
      cell: o.cells[Math.floor(rand() * o.cells.length)], colour, normal, flip: rand() < 0.5, sag: o.sag ?? 0,
      ao: (p, t) => (0.3 + 0.7 * smooth(0.3, 1.0, depth + 0.12 * t)) * (0.62 + 0.38 * t),
    });
  });
  return { full, body };
}

// Columns and bushes: leaves to the ground, so the sprays stand on the
// outline itself and the wood inside never shows.
function shell(o) {
  const full = new Mesh();
  const crown = makeCrown(o.crown), body = bodyOf(crown), green = o.leaf, bark = o.bark;
  heart(full, crown, o.heart ?? 0.66, green, 0.2, ...(o.small ? [4, 8] : []));
  if (o.girth) {
    const trunk = sway(o.crown.top * 0.8, 0.2, 5);
    tube(full, trunk, trunk.map((_, i) => o.girth * (1 - i / 6)), 7, bark, { flare: 0.5, ao: () => 0.55 });
  }
  const span = crown.top - crown.base, normalAt = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), at = new THREE.Vector3();
  let area = 0; const weights = [];
  for (let i = 0; i < 40; i++) { const r = Math.max(0.15, crown.reach(crown.base + span * (i + 0.5) / 40, 0)); area += r; weights.push(area); }
  for (let k = 0; k < o.sprays; k++) {
    const pick = rand() * area, y = crown.base + span * (weights.findIndex((w) => w >= pick) + rand()) / 40, a = rand() * TAU;
    const deep = rand() < 0.3 ? rnd(0.55, 0.8) : rnd(0.78, 0.98), r = crown.reach(y, a) * deep;
    at.set(Math.cos(a) * r, y, Math.sin(a) * r);
    normalAt.set(Math.cos(a), ((y - body.y) / body.ry) * (body.rx / body.ry), Math.sin(a)).normalize();
    dir.copy(normalAt).multiplyScalar(o.outward).addScaledVector(UP, o.upward);
    dir.x += rnd(-0.4, 0.4); dir.y += rnd(-0.3, 0.3); dir.z += rnd(-0.4, 0.4); dir.normalize();
    side.set(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1));
    const length = rnd(...o.spray), tint = rnd(0.84, 1.16), warm = rnd(-0.05, 0.08), centre = at.clone(), n0 = normalAt.clone();
    spray(full, {
      at: at.clone().addScaledVector(dir, -length * 0.2), dir, side, length, width: length * rnd(0.8, 1.05),
      cell: o.cells[Math.floor(rand() * o.cells.length)], colour: [green[0] * tint * (1 + warm), green[1] * tint, green[2] * tint * (1 - warm)], flip: rand() < 0.5,
      normal: (p, into) => into.subVectors(p, centre).normalize().multiplyScalar(0.55).add(n0).normalize(),
      ao: (p, t) => (0.38 + 0.62 * smooth(0.5, 1, deep + 0.1 * t)) * (0.68 + 0.32 * t) * (0.62 + 0.38 * smooth(0, 0.35, (y - crown.base) / span)),
    });
  }
  return { full, body };
}

function conifer(o) {
  const full = new Mesh(), bark = o.bark, green = o.leaf, H = o.height;
  const reach = profile(o.profile), crown = makeCrown({ base: H * o.skirt, top: H, radius: (t) => reach(t), lobes: 0.1 });
  const body = bodyOf(crown);
  body.ry = H * (1 - o.skirt) * 0.5; body.cone = 0.95;
  const trunk = sway(H * 0.985, o.lean ?? 0.25, 7);
  const trunkAt = (y) => { const f = Math.min(6.999, y / (H * 0.985) * 7), i = Math.floor(f); return trunk[i].clone().lerp(trunk[i + 1], f - i); };
  tube(full, trunk, trunk.map((_, i) => Math.max(0.03, o.girth * Math.pow(1 - i / 7.2, 0.9))), 7, bark, { flare: 0.35, ao: (p) => (p.y < H * o.skirt ? 0.7 : 0.4) });
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), out = new THREE.Vector3();
  let turn = rand() * TAU;
  for (let y = H * o.skirt; y < H * 0.985;) {
    const t = (y - H * o.skirt) / (H * (1 - o.skirt)), long = reach(t), n = o.whorl;
    for (let k = 0; k < n; k++) {
      const a = turn + k / n * TAU + rnd(-0.25, 0.25), length = long * rnd(0.72, 1.12) * (1 + 0.1 * Math.sin(a * 2 + 1));
      if (rand() < (o.gaps ?? 0.06)) continue;
      out.set(Math.cos(a), 0, Math.sin(a));
      const pitch = o.pitch[0] + (o.pitch[1] - o.pitch[0]) * Math.pow(t, 1.3) + rnd(-0.08, 0.08);
      dir.copy(out).multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch));
      const at = trunkAt(y + rnd(-0.12, 0.12)), tint = rnd(0.8, 1.16), colour = green.map((c) => c * tint);
      const normal = (up) => (p, into) => {
        into.set(p.x - at.x, 0, p.z - at.z).normalize().multiplyScalar(0.72);
        into.y = up; return into.normalize();
      };
      const ao = (low) => (p, s) => low * (0.36 + 0.64 * smooth(0.12, 1, s)) * (0.7 + 0.3 * smooth(0, 0.5, t));
      side.crossVectors(UP, out).normalize();
      const flat = { at, dir: dir.clone(), side: side.clone().applyAxisAngle(dir, rnd(-0.35, 0.35)), length, width: Math.min(length * 0.92, 1.9 + long * 0.2), cell: CELLS.fan, colour, normal: normal(0.62), ao: ao(1), sag: length > 1.4 ? o.sag : 0, flip: rand() < 0.5 };
      spray(full, flat);
      // A branch that points at you is seen edge-on. The fronds hanging across
      // its end are what hides the trunk then.
      if (length > 0.6) spray(full, { at: at.clone().addScaledVector(dir, length * 0.5).addScaledVector(UP, length * 0.1), dir: out.clone().multiplyScalar(0.55).addScaledVector(UP, -0.5).normalize(), side: side.clone(), length: length * 0.52, width: length * 0.7, cell: CELLS.fan, colour, normal: normal(0.35), ao: ao(0.9), flip: rand() < 0.5 });
      if (length > 0.7) spray(full, { ...flat, side: UP.clone().negate(), at: at.clone().addScaledVector(UP, -length * 0.2), width: length * 0.62, cell: CELLS.curtain, normal: normal(0.12), ao: ao(0.8), flip: false });
    }
    turn += 2.4; y += o.gap * (0.72 + 0.6 * (1 - t)) * rnd(0.85, 1.15);
  }
  // Leader.
  for (let k = 0; k < 2; k++) spray(full, { at: trunkAt(H * 0.93), dir: UP.clone(), side: new THREE.Vector3(k ? 1 : 0, 0, k ? 0 : 1), length: H * 0.07, width: H * 0.017, cell: CELLS.fan, colour: green.map((c) => c * 0.8), normal: (p, into) => into.set(p.x, 0.6, p.z).normalize(), ao: () => 1 });
  return { full, body };
}

function snag(o) {
  const full = new Mesh(), bark = o.bark, H = o.height;
  const trunk = sway(H, 0.7, 6);
  tube(full, trunk, trunk.map((_, i) => Math.max(0.03, o.girth * (1 - i / 6.6))), 7, bark, { flare: 0.5 });
  for (let i = 0; i < 15; i++) {
    const t = rnd(0.22, 0.94), f = t * 6, j = Math.min(5, Math.floor(f)), at = trunk[j].clone().lerp(trunk[j + 1], f - j), a = i * 2.4, l = (1 - t * 0.7) * rnd(0.7, 1.9), points = [at];
    for (let k = 1; k <= 3; k++) points.push(at.clone().add(new THREE.Vector3(Math.cos(a + k * 0.2) * l * k / 3, l * (0.12 * k - 0.05 * k * k), Math.sin(a + k * 0.2) * l * k / 3)));
    tube(full, points, [0.05, 0.036, 0.024, 0.01], 3, bark);
  }
  return { full, body: { y: H * 0.6, rx: 0.05, ry: 0.05 } };
}

// Brush with no trunk: stems from one root, a card to each, spreading as they
// rise.
function clump(o) {
  const full = new Mesh(), H = o.height, body = { y: H * 0.5, rx: o.width / 2, ry: H * 0.6, all: o.all };
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), out = new THREE.Vector3();
  for (let k = 0; k < o.stems; k++) {
    const a = k * 2.4 + rnd(-0.4, 0.4), far = Math.sqrt((k + 0.4) / o.stems), lean = o.spread * far * rnd(0.85, 1.12), length = H * rnd(0.82, 1.08) / Math.max(0.62, Math.cos(lean * 0.8));
    out.set(Math.cos(a), 0, Math.sin(a)); dir.copy(out).multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean));
    side.crossVectors(UP, out).addScaledVector(out, rnd(-0.9, 0.9)).normalize();
    const tint = rnd(0.8, 1.16), warm = rnd(-0.06, 0.08);
    spray(full, {
      at: out.clone().multiplyScalar(o.width * 0.13 * far).addScaledVector(UP, -H * 0.03), dir, side, length, width: length * o.wide, cell: o.cells[Math.floor(rand() * o.cells.length)],
      colour: [o.leaf[0] * tint * (1 + warm), o.leaf[1] * tint, o.leaf[2] * tint * (1 - warm)], flip: rand() < 0.5, sag: o.sag ?? 0, leaf: o.all === 'wood' ? 0 : 1,
      normal: (p, into) => into.set(p.x / o.width * 1.7, 0.42 + 0.5 * p.y / H, p.z / o.width * 1.7).normalize(),
      ao: (p, t) => (0.34 + 0.66 * smooth(0, 0.7, t)) * (0.72 + 0.28 * far),
    });
  }
  return { full, body };
}

// A saguaro: fluted columns with round ends, the arms leaving at an elbow and
// then growing straight up beside the trunk.
function cactus(o) {
  const full = new Mesh(), mid = (BARK.u0 + BARK.u1) / 2;
  const column = (points, radius, ribs) => {
    const base = full.count, sides = ribs * 2, dir = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0);
    let long = 0; const run = points.map((q, i) => (long += i ? q.distanceTo(points[i - 1]) : 0));
    points.forEach((q, i) => {
      dir.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
      u.copy(side).addScaledVector(dir, -side.dot(dir)).normalize(); v.crossVectors(dir, u); side.copy(u);
      const left = long - run[i], r = radius(run[i] / long) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, 1 - left / (radius(1) * 1.5)) ** 2)), up = Math.max(0, 1 - left / radius(1));
      const f = (run[i] / 2.4) % 2, along = BARK.v0 + (BARK.v1 - BARK.v0) * (f < 1 ? f : 2 - f);
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * TAU, crest = k % 2;
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        p.copy(q).addScaledVector(n, r * (crest ? 1.03 : 0.9)); n.addScaledVector(dir, up * 1.4).normalize();
        full.vertex(p, n, crest ? mid : k % 4 ? BARK.u1 : BARK.u0, along, o.skin, 0, (crest ? 1 : 0.58) * (0.72 + 0.28 * smooth(0, 1.2, q.y)));
      }
    });
    const row = sides + 1;
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * row + k, b = a + 1, c = a + row, d = c + 1; full.idx.push(a, b, c, b, d, c); }
  };
  // The last few rings are close together: they make the round end.
  const rise = (from, to, sway, steps, r) => { const list = [], stops = [...Array.from({ length: steps }, (_, i) => i / steps), 1 - r * 1.15 / (to - from), 1 - r * 0.6 / (to - from), 1 - r * 0.24 / (to - from), 1].filter((t, i, all) => i >= steps - 1 || t < all[steps]); for (const t of stops) list.push([t, from + (to - from) * t, sway * t * t]); return list; };
  const H = o.height, R = o.girth, bend = rnd(0, TAU);
  column(rise(0, H, 0.12, 8, R).map(([, y, s]) => new THREE.Vector3(Math.cos(bend) * s, y, Math.sin(bend) * s)), profile([[0, R * 0.74], [0.16, R * 0.9], [0.5, R], [0.86, R * 0.9], [1, R * 0.78]]), 16);
  for (const [y, a, reach, tall] of o.arms) {
    const r = R * rnd(0.62, 0.74), c = Math.cos(a), s = Math.sin(a), turn = reach * 0.62, at = (d, h) => new THREE.Vector3(c * d, y + h, s * d);
    const elbow = [at(R * 0.4, -0.05), at(reach - turn, 0.02)];
    for (let k = 1; k <= 4; k++) { const t = k / 4 * Math.PI / 2; elbow.push(at(reach - turn + Math.sin(t) * turn, 0.02 + (1 - Math.cos(t)) * turn)); }
    column([...elbow, ...rise(turn + 0.05, tall, 0.06, 4, r).slice(1).map(([, h, o2]) => at(reach + o2, h))], profile([[0, r * 0.72], [0.25, r * 0.95], [0.7, r], [1, r * 0.82]]), 12);
  }
  return { full, body: { y: H * 0.6, rx: 0.05, ry: 0.05, all: 'wood' } };
}

// A royal palm: a pale column, the green shaft the leaves are wrapped into, and
// a head of fronds. Each frond is a rib bent by its own weight with two pairs
// of wings, one nearly level and one hanging, because its leaflets stand off
// the rib in every plane.
function palm(o) {
  const full = new Mesh(), H = o.height, trunk = sway(H, o.lean ?? 0.25, 9), top = trunk[9];
  tube(full, trunk, trunk.map((_, i) => o.girth * (0.86 + 0.3 * Math.sin(Math.PI * Math.min(1, 0.12 + i / 9 * 0.95)) - 0.28 * smooth(0.6, 1, i / 9))), 10, o.bark, { flare: 0.42, skin: cellRect(CELLS.hanging, 'all'), ao: (p) => 0.62 + 0.38 * smooth(H, H - 3, p.y) });
  const shaft = [0, 0.35, 0.9, 1.5].map((y) => top.clone().add(new THREE.Vector3(0, y, 0)));
  tube(full, shaft, [0.98, 1.06, 0.8, 0.42].map((k) => o.girth * 0.74 * k), 8, o.shaft, { skin: cellRect(CELLS.hanging, 'all'), ao: () => 0.7 });
  const out = new THREE.Vector3(), side = new THREE.Vector3(), at = new THREE.Vector3(), tip = new THREE.Vector3(), rise = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), STEPS = 6;
  for (let i = 0; i < o.fronds; i++) {
    // Youngest in the middle, standing up; oldest lowest, past the level.
    const age = (i + 0.5) / o.fronds, a = i * 2.39996 + rnd(-0.2, 0.2), long = o.long * rnd(0.88, 1.08) * (0.74 + 0.36 * smooth(0, 0.4, age)), pitch = 1.32 - 1.42 * age + rnd(-0.08, 0.08), droop = 1.15 + 0.35 * age + rnd(-0.1, 0.16);
    out.set(Math.cos(a), 0, Math.sin(a)); side.set(-Math.sin(a), 0, Math.cos(a));
    const tint = rnd(0.84, 1.14) * (1.08 - 0.22 * age), colour = [o.leaf[0] * tint * (1 + 0.16 * age), o.leaf[1] * tint, o.leaf[2] * tint];
    const rib = [], up = []; at.copy(shaft[2]).addScaledVector(UP, rnd(-0.1, 0.45) - 0.3 * age).addScaledVector(out, 0.08);
    for (let k = 0; k <= STEPS; k++) {
      const t = k / STEPS, lean = pitch - droop * t ** 1.25;
      rib.push(at.clone()); up.push(new THREE.Vector3().copy(UP).multiplyScalar(Math.cos(lean)).addScaledVector(out, -Math.sin(lean)));
      at.addScaledVector(out, Math.cos(lean) * long / STEPS).addScaledVector(UP, Math.sin(lean) * long / STEPS);
    }
    const strip = (cell, fold, width, dark) => {
      const r = cellRect(cell), whole = cell === CELLS.fan;
      r.u1 -= whole ? 0 : (r.u1 - r.u0) * 0.07;        // the bark in the next cell shows along the edge otherwise
      for (const s of [-1, 1]) {
        const base = full.count;
        for (let k = 0; k <= STEPS; k++) {
          const t = k / STEPS, hang = fold - 0.3 * t, v = r.v0 + (r.v1 - r.v0) * t;
          rise.copy(side).multiplyScalar(s * Math.cos(hang)).addScaledVector(up[k], Math.sin(hang));
          n.copy(up[k]).multiplyScalar(0.8).addScaledVector(side, s * 0.35).addScaledVector(UP, 0.3).normalize();
          const ao = dark * (0.42 + 0.58 * smooth(0, 0.45, t)) * (1 - 0.3 * age);
          full.vertex(rib[k], n, whole ? (r.u0 + r.u1) / 2 : r.u0, v, colour, 1, ao);
          full.vertex(p.copy(rib[k]).addScaledVector(rise, width), n, whole ? (s < 0 ? r.u0 : r.u1) : r.u1, v, colour, 1, ao);
        }
        for (let k = 0; k < STEPS; k++) { const q = base + k * 2; full.idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
      }
    };
    strip(CELLS.fan, 0.1, o.wide, 1); strip(CELLS.curtain, -0.85, o.wide * 0.96, 0.74);
  }
  // The spear: next year's leaf, still furled.
  spray(full, { at: shaft[3].clone(), dir: new THREE.Vector3(0.05, 1, 0.03).normalize(), side: new THREE.Vector3(1, 0, 0), length: 1.7, width: 0.24, cell: CELLS.curtain, colour: o.leaf, normal: (_, into) => into.copy(UP), ao: () => 0.9 });
  return { full, body: { y: H + 1.4, rx: 1.3, ry: 0.7 } };
}

const dome = (r, waist = 0.42, foot = 0.55) => { const f = profile([[0, r * foot], [waist * 0.55, r * 0.9], [waist, r], [0.74, r * 0.8], [0.92, r * 0.44], [1, r * 0.1]]); return f; };

const { spray: SPRAY, loose: LOOSE, fine: FINE, hanging: HANGING, tuft: TUFT } = CELLS;
/**
 * Species by circuit theme. `share` is how common each is in a wood; `under`
 * marks what grows beneath and in front of the trees.
 */
const SPECIES = {
  broadleaf: [
    { name: 'oak', share: 1.5, build: () => broadleaf({ crown: { base: 3.2, top: 15.4, radius: dome(7.0), lobes: 0.2 }, trunk: 8.2, girth: 0.52, bark: [0.8, 0.72, 0.6], leaf: [0.98, 0.94, 0.86], cells: [SPRAY, SPRAY, FINE, LOOSE], spray: [1.8, 2.7], sprays: 620, points: 420, kill: 0.95, step: 0.8 }) },
    { name: 'lime', share: 1.4, build: () => broadleaf({ crown: { base: 2.2, top: 18.4, radius: dome(5.2, 0.36, 0.62), lobes: 0.18 }, trunk: 12, girth: 0.44, bark: [0.72, 0.68, 0.6], leaf: [0.86, 0.98, 0.84], cells: [SPRAY, FINE], spray: [1.7, 2.5], sprays: 620, points: 400, kill: 0.95, step: 0.8, lift: 0.22 }) },
    { name: 'ash', share: 1.1, build: () => broadleaf({ crown: { base: 5.0, top: 18.6, radius: dome(5.8, 0.5, 0.42), lobes: 0.32 }, trunk: 10.5, girth: 0.4, bark: [1.0, 0.98, 0.9], leaf: [1.08, 1.08, 0.86], cells: [LOOSE, FINE, SPRAY], spray: [1.6, 2.4], sprays: 500, points: 320, kill: 1.05, step: 0.8, lift: 0.3, hollow: 0.85 }) },
    { name: 'poplar', share: 0.35, build: () => shell({ crown: { base: 0.9, top: 21.5, radius: profile([[0, 0.9], [0.12, 1.75], [0.45, 2.15], [0.78, 1.6], [0.95, 0.75], [1, 0.2]]), lobes: 0.2 }, girth: 0.42, bark: [0.82, 0.78, 0.68], leaf: [0.9, 1.0, 0.84], cells: [HANGING, FINE], spray: [1.5, 2.3], sprays: 420, outward: 0.42, upward: 1, heart: 0.62 }) },
    { name: 'birch', share: 0.75, build: () => broadleaf({ crown: { base: 2.8, top: 13.8, radius: dome(3.0, 0.38, 0.5), lobes: 0.26 }, trunk: 11.8, trunkSteps: 9, girth: 0.19, bark: [3.4, 3.3, 3.1], leaf: [1.2, 1.16, 0.8], cells: [HANGING, FINE], spray: [1.2, 1.9], sprays: 380, points: 260, kill: 0.75, step: 0.6, lift: 0.1, rise: -0.3, sag: 0.16, lean: 0.8 }) },
    { name: 'thorn', share: 1, under: true, build: () => shell({ crown: { base: 0.05, top: 3.7, radius: dome(2.4, 0.42, 0.86), lobes: 0.55 }, bark: [0.6, 0.52, 0.42], leaf: [0.78, 0.86, 0.74], cells: [FINE, SPRAY, LOOSE], spray: [1.0, 2.2], sprays: 190, outward: 0.8, upward: 0.7, heart: 0.5 }) },
    { name: 'hazel', share: 0.8, under: true, build: () => shell({ crown: { base: 0.05, top: 2.4, radius: dome(2.1, 0.4, 0.9), lobes: 0.6 }, bark: [0.6, 0.52, 0.42], leaf: [0.92, 0.98, 0.74], cells: [LOOSE, FINE, SPRAY], spray: [0.9, 2.0], sprays: 150, outward: 0.6, upward: 1.0, heart: 0.45 }) },
  ],
  pine: [
    { name: 'spruce', share: 1.7, build: () => conifer({ height: 21, skirt: 0.07, girth: 0.34, profile: [[0, 2.9], [0.1, 3.2], [0.45, 2.3], [0.8, 1.05], [1, 0.22]], whorl: 6, gap: 0.62, pitch: [-0.3, 0.45], sag: 0.16, bark: [0.6, 0.48, 0.38], leaf: [0.82, 0.88, 0.8] }) },
    { name: 'fir', share: 1.1, build: () => conifer({ height: 15.5, skirt: 0.05, girth: 0.3, profile: [[0, 3.0], [0.12, 3.15], [0.5, 2.15], [0.84, 0.95], [1, 0.25]], whorl: 6, gap: 0.55, pitch: [-0.12, 0.5], sag: 0.08, bark: [0.66, 0.56, 0.46], leaf: [0.7, 0.86, 0.86] }) },
    { name: 'young', share: 0.7, build: () => conifer({ height: 7.6, skirt: 0.03, girth: 0.14, profile: [[0, 1.75], [0.15, 1.8], [0.55, 1.15], [0.86, 0.5], [1, 0.16]], whorl: 5, gap: 0.42, pitch: [0.02, 0.6], sag: 0.05, bark: [0.66, 0.56, 0.46], leaf: [0.92, 1.02, 0.84] }) },
    { name: 'larch', share: 0.8, build: () => conifer({ height: 19, skirt: 0.17, girth: 0.32, profile: [[0, 2.3], [0.16, 2.9], [0.5, 2.1], [0.82, 1.0], [1, 0.25]], whorl: 5, gap: 0.86, gaps: 0.2, pitch: [-0.14, 0.4], sag: 0.12, bark: [0.8, 0.62, 0.46], leaf: [1.38, 1.26, 0.7], lean: 0.5 }) },
    { name: 'snag', share: 0.1, build: () => snag({ height: 10.5, girth: 0.24, bark: [2.2, 2.05, 1.8] }) },
    { name: 'arolla', share: 0.5, build: () => broadleaf({ crown: { base: 2.2, top: 13.2, radius: dome(3.3, 0.3, 0.6), lobes: 0.36 }, trunk: 12, trunkSteps: 9, girth: 0.34, bark: [0.78, 0.62, 0.48], leaf: [0.84, 0.94, 0.8], cells: [TUFT], spray: [0.95, 1.45], sprays: 420, points: 260, kill: 0.85, step: 0.65, lift: 0.18 }) },
    { name: 'mountainPine', share: 1, under: true, build: () => shell({ crown: { base: 0.02, top: 1.9, radius: dome(2.0, 0.4, 0.92), lobes: 0.6 }, bark: [0.6, 0.52, 0.42], leaf: [0.7, 0.8, 0.68], cells: [TUFT], spray: [0.8, 1.5], sprays: 130, outward: 0.6, upward: 1.0, heart: 0.48 }) },
  ],
  town: [
    { name: 'rain', build: () => broadleaf({ crown: { base: 5.0, top: 12.4, radius: profile([[0, 4.6], [0.24, 8.0], [0.5, 8.7], [0.78, 6.4], [0.94, 3.2], [1, 0.8]]), lobes: 0.24 }, trunk: 5.4, trunkSteps: 6, girth: 0.5, bark: [0.82, 0.76, 0.68], leaf: [0.9, 1.0, 0.72], cells: [FINE, SPRAY, FINE, LOOSE], spray: [1.8, 2.6], sprays: 640, points: 430, kill: 1.0, step: 0.85, reach: 9, lift: 0.05, hollow: 0.85, rise: 0.25, lean: 0.35 }) },
    { name: 'street', build: () => broadleaf({ crown: { base: 3.3, top: 11.2, radius: dome(3.7, 0.42, 0.6), lobes: 0.2 }, trunk: 6.4, girth: 0.24, bark: [1.1, 1.04, 0.92], leaf: [0.92, 1.02, 0.8], cells: [SPRAY, FINE], spray: [1.4, 2.1], sprays: 430, points: 280, kill: 0.85, step: 0.7, lift: 0.22 }) },
    { name: 'young', build: () => broadleaf({ crown: { base: 2.5, top: 7.2, radius: dome(1.75, 0.42, 0.6), lobes: 0.22 }, trunk: 4.8, trunkSteps: 6, girth: 0.085, bark: [1.2, 1.12, 0.98], leaf: [1.06, 1.12, 0.78], cells: [SPRAY, FINE], spray: [0.95, 1.45], sprays: 230, points: 130, kill: 0.6, step: 0.5, lift: 0.28, lean: 0.12 }) },
    { name: 'palm', build: () => palm({ height: 9.6, girth: 0.25, bark: [1.12, 1.1, 1.06], shaft: [0.42, 0.62, 0.27], leaf: [0.8, 0.94, 0.78], fronds: 18, long: 4.1, wide: 0.86 }) },
    { name: 'shrub', build: () => shell({ crown: { base: 0.02, top: 1.35, radius: dome(1.0, 0.42, 0.88), lobes: 0.36 }, bark: [0.6, 0.52, 0.42], leaf: [0.78, 0.92, 0.7], cells: [FINE, SPRAY], spray: [0.45, 0.85], sprays: 110, outward: 0.8, upward: 0.7, heart: 0.66, small: true }) },
    // Clipped: a metre of it, to be set end to end along x.
    { name: 'hedge', build: () => shell({ crown: { base: 0.0, top: 0.92, radius: profile([[0, 0.94], [0.1, 1], [0.95, 1], [1, 0.94]]), lobes: 0.03, box: [0.56, 0.36] }, bark: [0.6, 0.52, 0.42], leaf: [0.74, 0.92, 0.7], cells: [FINE], spray: [0.2, 0.32], sprays: 170, outward: 0.7, upward: 0.7, heart: 0.86, small: true }) },
    { name: 'bougainvillea', build: () => clump({ height: 1.15, width: 1.7, stems: 26, spread: 0.92, wide: 0.95, leaf: [0.86, 0.9, 0.9], cells: [TUFT, TUFT, SPRAY], sag: 0.16, all: 'leaf' }) },
  ],
  desert: [
    { name: 'sage', share: 1, build: () => shell({ crown: { base: 0.04, top: 1.0, radius: dome(0.72, 0.42, 0.8), lobes: 0.5 }, bark: [0.6, 0.52, 0.42], leaf: [0.94, 0.98, 0.9], cells: [CELLS.spray], spray: [0.4, 0.66], sprays: 64, outward: 0.8, upward: 0.62, heart: 0.6, small: true }) },
    { name: 'creosote', share: 0.7, build: () => clump({ height: 1.65, width: 2.1, stems: 30, spread: 0.92, wide: 0.72, leaf: [0.9, 0.96, 0.8], cells: [CELLS.loose], sag: 0.05 }) },
    { name: 'broom', share: 0.5, build: () => clump({ height: 0.85, width: 1.2, stems: 22, spread: 0.95, wide: 0.86, leaf: [0.98, 1.0, 0.86], cells: [CELLS.hanging], all: 'leaf' }) },
    { name: 'straw', share: 0.8, build: () => clump({ height: 0.62, width: 0.85, stems: 16, spread: 0.85, wide: 0.86, leaf: [0.86, 0.84, 0.82], cells: [CELLS.fine], all: 'leaf' }) },
    { name: 'dead', share: 0.22, build: () => clump({ height: 0.72, width: 1.1, stems: 14, spread: 1.0, wide: 0.92, leaf: [1.6, 1.5, 1.36], cells: [CELLS.curtain], all: 'wood' }) },
    { name: 'pear', share: 0.12, build: () => clump({ height: 0.66, width: 1.3, stems: 11, spread: 0.75, wide: 1.2, leaf: [1.3, 1.3, 1.1], cells: [CELLS.tuft], all: 'wood' }) },
    { name: 'juniper', share: 0, build: () => shell({ crown: { base: 0.12, top: 3.5, radius: dome(1.75, 0.45, 0.72), lobes: 0.6 }, girth: 0.16, bark: [0.9, 0.8, 0.7], leaf: [0.76, 0.8, 0.78], cells: [CELLS.fan], spray: [0.75, 1.3], sprays: 190, outward: 0.7, upward: 0.8, heart: 0.5 }) },
    { name: 'saguaro', share: 0, build: () => cactus({ height: 8.4, girth: 0.31, skin: [1.42, 1.36, 0.94], arms: [[2.9, 0.4, 0.92, 3.1], [3.7, 3.3, 0.82, 2.2], [4.6, 5.2, 0.7, 1.2]] }) },
    { name: 'candelabra', share: 0, build: () => cactus({ height: 7.4, girth: 0.33, skin: [1.5, 1.38, 0.92], arms: [[2.2, 1.0, 1.0, 3.2], [2.6, 2.7, 0.9, 2.5], [3.1, 4.3, 1.05, 2.9], [3.4, 5.7, 0.86, 1.7], [4.3, 0.2, 0.72, 1.1]] }) },
    { name: 'spear', share: 0, build: () => cactus({ height: 4.3, girth: 0.25, skin: [1.3, 1.34, 0.98], arms: [] }) },
  ],
};

export function buildSpecies(type) {
  return SPECIES[type].map(({ name, share, under = false, build }) => {
    const { full, body } = build(), geometry = full.geometry(), box = geometry.boundingBox;
    return {
      name, share, under, geometry, body,
      // Half the width and the height of the picture a distant one is drawn from.
      half: Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * 1.04, height: box.max.y * 1.02,
    };
  });
}
