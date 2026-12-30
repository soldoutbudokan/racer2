/**
 * How each tree and shrub grows. The outline, the limbs and the masses of
 * leaves come from grow.js, the geometry and its light from build.js; here is
 * what makes an oak an oak. Conifers have a rule of their own: a straight spar
 * with whorls of boughs, long and drooping at the bottom, short and rising on
 * top.
 *
 * Every model is in metres, with its trunk on the origin.
 */
import * as THREE from 'three';
import { rand } from '../rng.js';
import { card, heart, Plant, spray, tube } from './build.js';
import { CELLS, cellRect } from './foliageAtlas.js';
import { bodyOf, dome, growLimbs, limbRuns, makeCrown, profile, rnd, setMasses, smooth, sway, TAU, thicken, UP } from './grow.js';

const pick = (list) => list[Math.floor(rand() * list.length)];
const anyWay = (v) => { do v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); while (v.lengthSq() > 1 || v.lengthSq() < 0.01); return v.normalize(); };
// One green out of a species' own: lighter or darker, yellower or bluer.
const about = (green, spread = 0.16) => { const k = rnd(1 - spread, 1 + spread), warm = rnd(-0.22, 0.28) * spread; return [green[0] * k * (1 + warm), green[1] * k, green[2] * k * (1 - warm)]; };

/**
 * Clusters of leaves about one mass of a crown, most of them over its upper and
 * outer side. A few stand clear of it, so that the outline is never a curve.
 */
const u = new THREE.Vector3(), out = new THREE.Vector3(), nudge = new THREE.Vector3();
function leafMass(plant, { at, r, flat }, body, { green, cells, long, fill, rise = 0.45, stray = 0.2 }) {
  const own = about(green, 0.07), n = Math.max(3, Math.round(fill * r * r)), turn = rand() * TAU, longer = rnd(1.05, 1.4), cos = Math.cos(turn), sin = Math.sin(turn);
  out.set(at.x, 0, at.z); if (out.lengthSq() > 0.04) out.normalize();
  for (let k = 0; k < n; k++) {
    anyWay(u); u.y = u.y * 0.85 + 0.15; u.addScaledVector(out, 0.35).normalize();
    const loose = rand() < stray && u.y > -0.1, far = r * (loose ? rnd(1.0, 1.32) : rnd(0.42, 0.95)), length = rnd(...long) * (loose ? 0.8 : 1) * Math.min(1, 0.45 + 0.4 * r);
    // A mass is longer one way than the other.
    const a = (u.x * cos + u.z * sin) * longer, b = (u.z * cos - u.x * sin) / longer, place = new THREE.Vector3(at.x + (a * cos - b * sin) * far, at.y + u.y * far * flat, at.z + (a * sin + b * cos) * far);
    const axis = u.clone().multiplyScalar(0.75).addScaledVector(UP, rise).addScaledVector(anyWay(nudge), 0.35).normalize();
    // One lying level would spin as the eye goes past its end.
    if (Math.abs(axis.y) < 0.3) { axis.y = 0.3 * (rise < 0 ? -1 : 1); axis.normalize(); }
    // It takes the light as a part of the crown first and as a ball of its own a
    // long way second, or the tree looks like a heap of lumps of clay.
    const normal = new THREE.Vector3(place.x / body.rx, (place.y - body.y) / body.ry, place.z / body.rx).addScaledVector(u, 0.38).normalize();
    spray(plant, { at: place, axis, normal, length, width: length * (loose ? rnd(0.5, 0.75) : rnd(0.88, 1.08)), cell: pick(cells), colour: about(own, 0.12), flip: rand() < 0.5 });
  }
}

function broadleaf(o) {
  const plant = new Plant(), crown = makeCrown(o.crown), body = bodyOf(crown), masses = setMasses(crown, o.masses);
  const trunk = sway(o.trunk ?? o.crown.base + (o.crown.top - o.crown.base) * 0.42, o.lean ?? 0.5, o.trunkSteps ?? 8);
  const from = Math.max(1, trunk.findIndex((p) => p.y >= o.crown.base * 0.92)), points = [];
  for (const { at, r } of masses) for (let k = 0; k < 4; k++) points.push(k ? at.clone().addScaledVector(anyWay(u), r * rnd(0.2, 0.7)) : at.clone().setY(at.y - r * 0.2));
  const nodes = growLimbs(trunk, points, { step: o.step ?? 0.8, reach: o.reach ?? 9, kill: o.kill ?? 0.8, lift: o.lift ?? 0.12, from });
  thicken(nodes, o.girth, 0.018);
  // A limb ends well inside the crown: the sprays past it have twigs of their
  // own, and one that ran on would show against the sky like a bent wire.
  const inside = (k, p = nodes[k].p) => k < trunk.length || p.y < o.crown.base || Math.hypot(p.x, p.z) < 0.78 * crown.reach(p.y, Math.atan2(p.z, p.x)) && p.y < o.crown.base + 0.86 * (o.crown.top - o.crown.base);
  for (const whole of limbRuns(nodes)) {
    const main = whole[0] === 0, end = whole.findIndex((k, j) => j > 0 && !inside(k)), run = end < 0 ? whole : whole.slice(0, end);
    if (run.length < 2) continue;
    const first = nodes[run[Math.min(1, run.length - 1)]].r;
    if (!main && first < 0.026) continue;
    const kept = run.filter((_, k) => k === 0 || k === run.length - 1 || k % (main ? 1 : first > 0.12 ? 2 : 3) === 0);
    const radii = kept.map((k, j) => (j === 0 && !main ? Math.min(nodes[k].r, first * 1.15) : nodes[k].r));
    tube(plant, kept.map((k) => nodes[k].p), radii, main ? 8 : first > 0.12 ? 5 : 3, o.bark, { flare: main ? 0.5 : 0 });
  }
  const span = o.crown.top - o.crown.base, within = (y, reach) => { const a = rand() * TAU, r = crown.reach(y, a) * reach; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
  const facing = (p) => new THREE.Vector3(p.x / body.rx, (p.y - body.y) / body.ry, p.z / body.rx).normalize();
  // The dark of a dense crown's middle, which hides the far side of it: big
  // clusters, so that what shows of it through a gap has an edge of leaves.
  for (let k = 0; k < (o.heart ? 20 : 0); k++) {
    const place = within(o.crown.base + span * (0.5 + (k / 19 - 0.5) * (o.heart + 0.2)), o.heart * Math.sqrt(rand()) * 0.85), length = o.long[1] * rnd(1.3, 1.6);
    spray(plant, { at: place, axis: anyWay(nudge).clone().setY(0.7).normalize(), normal: facing(place), length, width: length, cell: pick(o.cells), colour: about(o.leaf), flip: rand() < 0.5, dark: 0.7 });
  }
  for (const mass of masses) leafMass(plant, mass, body, { green: o.leaf, cells: o.cells, long: o.long, fill: o.fill, rise: o.rise, stray: o.stray });
  // And some between them, farther in: what is behind a gap is more leaves.
  for (let k = 0; k < (o.between ?? 60); k++) {
    const t = 1 - Math.sqrt(rand() * 0.96), place = within(o.crown.base + span * (0.06 + 0.86 * t), rnd(0.5, 0.8)), normal = facing(place), length = rnd(...o.long);
    spray(plant, { at: place, axis: normal.clone().addScaledVector(UP, 0.7).addScaledVector(anyWay(nudge), 0.4).normalize(), normal, length, width: length, cell: pick(o.cells), colour: about(o.leaf), flip: rand() < 0.5 });
  }
  // What stays close round a stem that runs up to the tip.
  for (let k = 0; k < (o.leader ?? 0); k++) {
    const t = k / (o.leader - 1), y = o.crown.base + span * (0.7 + 0.24 * t), a = k * 2.39996, f = Math.min(trunk.length - 1.001, y / trunk[trunk.length - 1].y * (trunk.length - 1)), i = Math.floor(f), length = rnd(...o.long) * (1 - 0.3 * t);
    out.set(Math.cos(a), 0, Math.sin(a));
    spray(plant, { at: trunk[i].clone().lerp(trunk[i + 1], f - i).setY(y).addScaledVector(out, 0.62 - 0.4 * t), axis: out.clone().multiplyScalar(0.7).setY(0.8).normalize(), normal: out.clone().setY(0.35).normalize(), length, width: length, cell: pick(o.cells), colour: about(o.leaf), flip: rand() < 0.5 });
  }
  return { plant, body, grid: o.grid ?? 0.55 };
}

// Bushes: leaves to the ground, so the clusters stand on the outline itself
// and the wood inside never shows.
function shell(o) {
  const plant = new Plant(), crown = makeCrown(o.crown), body = bodyOf(crown), span = crown.top - crown.base;
  heart(plant, crown, o.heart ?? 0.66, o.leaf, ...(o.small ? [4, 8] : []));
  if (o.girth) { const trunk = sway(o.crown.top * 0.8, 0.2, 5); tube(plant, trunk, trunk.map((_, i) => o.girth * (1 - i / 6)), 7, o.bark, { flare: 0.5 }); }
  let area = 0; const weights = [], normal = new THREE.Vector3(), axis = new THREE.Vector3(), at = new THREE.Vector3();
  for (let i = 0; i < 40; i++) { const r = Math.max(0.15, crown.reach(crown.base + span * (i + 0.5) / 40, 0)); area += r; weights.push(area); }
  for (let k = 0; k < o.sprays; k++) {
    const w = rand() * area, y = crown.base + span * (weights.findIndex((v) => v >= w) + rand()) / 40, a = rand() * TAU, length = rnd(...o.long);
    // `ragged`: the share of shoots that have outgrown the rest.
    const deep = o.ragged && rand() < o.ragged ? rnd(1.0, 1.17) : rand() < 0.3 ? rnd(0.55, 0.8) : rnd(0.78, 1.0), r = Math.max(0, crown.reach(y, a) * deep - length * 0.22);
    at.set(Math.cos(a) * r, Math.max(length * 0.3, y), Math.sin(a) * r);
    normal.set(Math.cos(a), ((y - body.y) / body.ry) * (body.rx / body.ry), Math.sin(a)).normalize();
    axis.copy(normal).multiplyScalar(o.outward).addScaledVector(UP, o.upward).addScaledVector(anyWay(nudge), 0.35);
    if (axis.y < 0.3) axis.y = 0.3;
    spray(plant, { at: at.clone(), axis: axis.normalize().clone(), normal: normal.clone(), length, width: length * rnd(0.85, 1.05), cell: pick(o.cells), colour: about(o.leaf), flip: rand() < 0.5, dark: 0.62 + 0.38 * smooth(0, 0.35, (y - crown.base) / span) });
  }
  return { plant, body, grid: o.small ? 0.16 : 0.32 };
}

/**
 * A Lombardy poplar: no crown to speak of but a sheaf of upright limbs, each a
 * plume of leaves with its own ragged tip, close along the trunk.
 */
function sheaf(o) {
  const plant = new Plant(), H = o.height, crown = makeCrown({ base: o.foot, top: H, radius: profile(o.outline), lobes: 0.12 }), body = bodyOf(crown);
  const trunk = sway(H * 0.9, 0.35, 8);
  tube(plant, trunk, trunk.map((_, i) => o.girth * (1 - i / 8.6)), 8, o.bark, { flare: 0.6 });
  heart(plant, crown, 0.5, o.leaf, 10, 9);
  for (let k = 0; k < o.plumes; k++) {
    // From the foot up, round and round; the last is the tree's own tip.
    const t = k / (o.plumes - 1), a = k * 2.39996 + rnd(-0.3, 0.3), long = rnd(...o.plume) * (1 - 0.35 * t), y0 = o.foot + (H - o.foot - long) * t ** 0.92, r = rnd(0.72, 0.95), own = about(o.leaf, 0.07), n = Math.round(long * o.fill);
    for (let j = 0; j < n; j++) {
      const s = (j + rnd(0, 1)) / n, y = y0 + long * s, stem = Math.max(0, crown.reach(y, a) - r * 0.75) * (k === o.plumes - 1 ? 0 : 1), b = rand() * TAU, off = r * Math.sqrt(rand()) * (1 - 0.6 * smooth(0.55, 1, s)), length = rnd(...o.long) * (1 - 0.25 * smooth(0.6, 1, s));
      const at = new THREE.Vector3(Math.cos(a) * stem + Math.cos(b) * off, y, Math.sin(a) * stem + Math.sin(b) * off), normal = new THREE.Vector3(at.x * 0.5 + Math.cos(b) * 0.6, 0.15 + 0.5 * smooth(0.7, 1, s), at.z * 0.5 + Math.sin(b) * 0.6).normalize();
      spray(plant, { at, axis: new THREE.Vector3(Math.cos(a) * 0.12 + rnd(-0.18, 0.18), 1, Math.sin(a) * 0.12 + rnd(-0.18, 0.18)).normalize(), normal, length, width: length * rnd(0.72, 0.9), cell: pick(o.cells), colour: about(own, 0.12), flip: rand() < 0.5 });
    }
  }
  return { plant, body, grid: 0.5 };
}

/**
 * Spruce and its kin. The boughs hang or rise by age: `droop` is how far the
 * lowest point below the level and `rise` how far the youngest point above it.
 * What shows of a bough is its end, so that is where the sprays are, one behind
 * the other on the long ones.
 */
function conifer(o) {
  const plant = new Plant(), H = o.height, reach = profile(o.profile), crown = makeCrown({ base: H * o.skirt, top: H, radius: (t) => reach(t), lobes: 0.1 });
  const body = bodyOf(crown); body.ry = H * (1 - o.skirt) * 0.5; body.cone = 0.95;
  const trunk = sway(H * 0.985, o.lean ?? 0.25, 7), trunkAt = (y) => { const f = Math.min(6.999, y / (H * 0.985) * 7), i = Math.floor(f); return trunk[i].clone().lerp(trunk[i + 1], f - i); };
  tube(plant, trunk, trunk.map((_, i) => Math.max(0.02, o.girth * Math.pow(1 - i / 7.1, 0.9))), 7, o.bark, { flare: 0.35 });
  let turn = rand() * TAU;
  for (let y = H * (o.skirt + 0.012); y < H * 0.95;) {
    const t = (y - H * o.skirt) / (H * (1 - o.skirt)), whole = reach(t), n = Math.max(3, Math.round(o.whorl * (0.62 + 0.38 * Math.min(1, whole / 2))));
    for (let k = 0; k < n; k++) {
      if (rand() < (o.gaps ?? 0.05)) continue;
      const a = turn + k / n * TAU + rnd(-0.3, 0.3), long = crown.reach(Math.min(H - 0.01, y), a) * (rand() < 0.16 ? rnd(0.5, 0.72) : rnd(0.8, 1.18)), pitch = -o.droop + (o.droop + o.rise) * t ** 1.6 + rnd(-0.1, 0.1);
      out.set(Math.cos(a), 0, Math.sin(a));
      const own = about(o.leaf, 0.12), size = Math.min(o.spray, 0.34 + long * 0.62), root = trunkAt(y + rnd(-0.15, 0.15));
      // From the tip inward, each a little shorter and darker than the last.
      for (let j = 0, far = long; j < 3 && far > size * 0.34; j++, far -= size * 0.62) {
        const at = root.clone().addScaledVector(out, Math.max(0.04, far - size * 0.42)); at.y += Math.sin(pitch) * far * 0.8 - (o.droop > 0 ? 0.06 * far * far / Math.max(1, whole) : 0);
        const axis = new THREE.Vector3(out.x + rnd(-0.22, 0.22), 0, out.z + rnd(-0.22, 0.22)).multiplyScalar(0.72); axis.y = Math.sin(pitch) * 1.5; if (Math.abs(axis.y) < 0.36) axis.y = pitch < 0.1 ? -0.36 : 0.36;
        spray(plant, { at, axis: axis.normalize(), normal: new THREE.Vector3(out.x, 0.5, out.z).normalize(), length: size * rnd(0.92, 1.1), width: size * rnd(0.86, 1.04), cell: rand() < 0.66 ? CELLS.fan : CELLS.curtain, colour: own, flip: rand() < 0.5, dark: 1 - 0.16 * j, cover: 0.8 });
      }
    }
    turn += 2.4; y += o.gap * (0.55 + 0.6 * Math.min(1, whole / 2.4)) * rnd(0.85, 1.15);
  }
  // The leader, and the first short twigs under it.
  for (let k = 0; k < 5; k++) { const a = k * 2.4, up = k ? 0.9 : 1; spray(plant, { at: trunkAt(H * (0.965 - 0.011 * k)).addScaledVector(out.set(Math.cos(a), 0, Math.sin(a)), k ? 0.09 : 0), axis: new THREE.Vector3(Math.cos(a) * 0.4 * (k > 0), up, Math.sin(a) * 0.4 * (k > 0)).normalize(), normal: UP.clone(), length: H * (k ? 0.036 : 0.062), width: H * (k ? 0.026 : 0.024), cell: CELLS.fan, colour: o.leaf, leaf: 1 }); }
  return { plant, body, grid: Math.max(0.24, H / 44) };
}

function snag(o) {
  const plant = new Plant(), bark = o.bark, H = o.height;
  const trunk = sway(H, 0.7, 6);
  tube(plant, trunk, trunk.map((_, i) => Math.max(0.03, o.girth * (1 - i / 6.6))), 7, bark, { flare: 0.5 });
  for (let i = 0; i < 15; i++) {
    const t = rnd(0.22, 0.94), f = t * 6, j = Math.min(5, Math.floor(f)), at = trunk[j].clone().lerp(trunk[j + 1], f - j), a = i * 2.4, l = (1 - t * 0.7) * rnd(0.7, 1.9), points = [at];
    for (let k = 1; k <= 3; k++) points.push(at.clone().add(new THREE.Vector3(Math.cos(a + k * 0.2) * l * k / 3, l * (0.12 * k - 0.05 * k * k), Math.sin(a + k * 0.2) * l * k / 3)));
    tube(plant, points, [0.05, 0.036, 0.024, 0.01], 3, bark);
  }
  return { plant, grid: 0.5, body: { y: H * 0.6, rx: 0.05, ry: 0.05 } };
}

// Brush with no trunk: stems from one root, a card to each, spreading as they
// rise.
function clump(o) {
  const plant = new Plant(), H = o.height, body = { y: H * 0.5, rx: o.width / 2, ry: H * 0.6, all: o.all };
  const dir = new THREE.Vector3(), out = new THREE.Vector3();
  for (let k = 0; k < o.stems; k++) {
    const a = k * 2.4 + rnd(-0.4, 0.4), far = Math.sqrt((k + 0.4) / o.stems), lean = o.spread * far * rnd(0.85, 1.12), length = H * rnd(0.82, 1.08) / Math.max(0.62, Math.cos(lean * 0.8));
    out.set(Math.cos(a), 0, Math.sin(a)); dir.copy(out).multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean));
    const cell = pick(o.cells), normal = new THREE.Vector3(out.x * far, 0.5, out.z * far).normalize();
    spray(plant, {
      at: out.clone().multiplyScalar(o.width * 0.13 * far).addScaledVector(UP, -H * 0.03).addScaledVector(dir, length * 0.5), axis: dir.clone(), normal, length, width: length * o.wide, cell,
      colour: about(o.leaf), flip: rand() < 0.5, leaf: o.all === 'wood' ? 0 : 1, cover: o.cover ?? 0.6, dark: 0.72 + 0.28 * far,
    });
  }
  return { plant, body, grid: H / 7 };
}

const BARK = cellRect(CELLS.solid, 'bark');

// A saguaro: fluted columns with round ends. Good years and dry ones show as
// bulges and waists, and the foot goes to cork. The arms leave close to the
// trunk, thin at the joint, and climb beside it, leaning a little away.
function cactus(o) {
  const plant = new Plant(), mid = (BARK.u0 + BARK.u1) / 2, H = o.height, R = o.girth, CORK = [1.12, 0.94, 0.86], SCAR = [0.72, 0.5, 0.4], HOLE = [0.12, 0.1, 0.085], BORE = 21;
  const column = (points, radius, ribs, { cork = 0, scars = 0, holes = 0 } = {}) => {
    const base = plant.count, sides = ribs * 2, dir = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), years = [rnd(0, TAU), rnd(0, TAU)];
    let long = 0; const run = points.map((q, i) => (long += i ? q.distanceTo(points[i - 1]) : 0)), end = radius(1);
    const torn = Array.from({ length: scars }, () => [2 + Math.floor(rand() * (points.length - 7)), Math.floor(rand() * sides)]), bored = Array.from({ length: holes }, () => [(0.45 + 0.4 * rand()) * long, Math.floor(rand() * ribs) * 2 + 1]);
    points.forEach((q, i) => {
      dir.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
      u.copy(side).addScaledVector(dir, -side.dot(dir)).normalize(); v.crossVectors(dir, u); side.copy(u);
      const left = long - run[i], year = 1 + 0.055 * Math.sin(run[i] * 2.1 + years[0]) + 0.045 * Math.sin(run[i] * 4.3 + years[1]), r = radius(run[i] / long) * year * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, 1 - left / (end * 1.5)) ** 2)), up = Math.max(0, 1 - left / end);
      const f = (run[i] / 2.4) % 2, along = BARK.v0 + (BARK.v1 - BARK.v0) * (f < 1 ? f : 2 - f), old = cork * smooth(1.15, 0.15, q.y), young = 0.1 * smooth(1.2, 0.1, left);
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * TAU, crest = k % 2, hurt = torn.some(([ring, rib]) => Math.abs(ring - i) < 1 && (Math.abs(rib - k) < 2 || Math.abs(rib - k) > sides - 2)) ? 0.85 : 0;
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        p.copy(q).addScaledVector(n, r * (crest ? 1.03 : 0.89) * (1 - 0.06 * hurt)); n.addScaledVector(dir, up * 1.4).normalize();
        const skin = o.skin.map((c, j) => { const fresh = c * (1 - young * (j === 1 ? 0.2 : 1)), aged = fresh + (CORK[j] - fresh) * old; return aged + (SCAR[j] - aged) * hurt; });
        plant.vertex(p, plant.probe(p, n, 0, crest ? 1 : 0.55), crest ? mid : k % 4 ? BARK.u1 : BARK.u0, along, skin, 0);
      }
      // Where a bird has nested: a dark hole in a ring of scar.
      for (const [at, k] of bored) if (i && run[i] >= at && run[i - 1] < at) {
        const a = k / sides * TAU, wide = 0.042 + rand() * 0.014; n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); const face = new THREE.Vector3().crossVectors(dir, n), first = plant.count, m = new THREE.Vector3().lerpVectors(points[i - 1], q, (at - run[i - 1]) / (run[i] - run[i - 1]));
        for (const [size, out, colour] of [[1.75, 1.0, SCAR], [1.15, 1.07, SCAR], [1, 1.065, HOLE]]) for (let j = 0; j < 7; j++) { const b = j / 7 * TAU, w = wide * size * (size > 1 ? rnd(0.86, 1.14) : 1); p.copy(m).addScaledVector(n, r * out).addScaledVector(face, Math.cos(b) * w).addScaledVector(dir, Math.sin(b) * w * 1.2); plant.vertex(p, plant.probe(p, n, 0, 0.7), mid, along, colour, 0); }
        for (let ring = 0; ring < 2; ring++) for (let j = 0; j < 7; j++) { const e = first + ring * 7 + j, f2 = first + ring * 7 + (j + 1) % 7; plant.idx.push(e, f2, e + 7, f2, f2 + 7, e + 7); }
        for (let j = 1; j < 6; j++) plant.idx.push(first + 14, first + 14 + j, first + 15 + j);
      }
    });
    const row = sides + 1, rings = []; { let at = base; for (let i = 0; i < points.length; i++) { rings.push(at); at += row + bored.filter(([d]) => i && run[i] >= d && run[i - 1] < d).length * BORE; } }
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) { const a = rings[i] + k, b = a + 1, c = rings[i + 1] + k, d = c + 1; plant.idx.push(a, b, c, b, d, c); }
  };
  // Heights up a column: the last few are close together and make the round end.
  const stops = (tall, steps, r) => [...Array.from({ length: steps }, (_, i) => i / steps * tall).filter((h) => h < tall - r * 1.5), tall - r * 1.15, tall - r * 0.6, tall - r * 0.24, tall];
  const bend = rnd(0, TAU), crook = rnd(0, TAU);
  column(stops(H, 15, R * 0.75).map((h) => { const t = h / H, s = 0.14 * t * t, c = 0.035 * Math.sin(t * 7 + crook); return new THREE.Vector3(Math.cos(bend) * s + Math.cos(crook) * c, h, Math.sin(bend) * s + Math.sin(crook) * c); }), profile([[0, R * 0.86], [0.12, R * 0.9], [0.42, R], [0.8, R * 0.86], [1, R * 0.62]]), 16, { cork: 1, scars: 1 + Math.floor(rand() * 2), holes: 1 });
  for (const [y, a, reach, tall] of o.arms) {
    const r = R * rnd(0.68, 0.84), c = Math.cos(a), s = Math.sin(a), path = [], lean = rnd(0.05, 0.16), skew = rnd(-0.12, 0.12), step = (reach - R * 0.5) * 0.36; let d = R * 0.35, h = y;
    // Out and round, a sixth of the turn at a time, then up.
    path.push([d, h]); for (let k = 0; k <= 5; k++) { const t = -0.12 + (Math.PI / 2 - lean + 0.12) * (k / 5) ** 0.85; d += Math.cos(t) * step; h += Math.sin(t) * step; path.push([d, h]); }
    const [d0, h0] = path[path.length - 1], rest = Math.max(r * 2, tall - (h0 - y)); for (const q of stops(rest, Math.max(3, Math.round(rest / 0.55)), r * 0.8).slice(1)) path.push([d0 + Math.sin(lean) * q * (1 - 0.35 * q / rest) + 0.02 * Math.sin(q * 3 + crook), h0 + q]);
    column(path.map(([out, up]) => new THREE.Vector3(c * out - s * skew * (up - y), up, s * out + c * skew * (up - y))), profile([[0, r * 0.58], [0.14, r * 0.7], [0.5, r], [0.82, r * 0.94], [1, r * 0.72]]), 12, { scars: rand() < 0.5 ? 1 : 0, holes: rand() < 0.3 ? 1 : 0 });
  }
  return { plant, grid: 0.5, body: { y: H * 0.6, rx: 0.05, ry: 0.05, all: 'wood' } };
}

// A royal palm: a pale column, the green shaft the leaves are wrapped into, and
// a head of fronds. Each frond is a rib bent by its own weight with two pairs
// of wings, one nearly level and one hanging, because its leaflets stand off
// the rib in every plane.
function palm(o) {
  const plant = new Plant(), H = o.height, trunk = sway(H, o.lean ?? 0.25, 9), top = trunk[9];
  tube(plant, trunk, trunk.map((_, i) => o.girth * (0.86 + 0.3 * Math.sin(Math.PI * Math.min(1, 0.12 + i / 9 * 0.95)) - 0.28 * smooth(0.6, 1, i / 9))), 10, o.bark, { flare: 0.42, skin: cellRect(CELLS.hanging, 'all'), dark: (p) => 0.62 + 0.38 * smooth(H, H - 3, p.y) });
  const shaft = [0, 0.35, 0.9, 1.5].map((y) => top.clone().add(new THREE.Vector3(0, y, 0)));
  tube(plant, shaft, [0.98, 1.06, 0.8, 0.42].map((k) => o.girth * 0.74 * k), 8, o.shaft, { skin: cellRect(CELLS.hanging, 'all'), dark: () => 0.7 });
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
        const base = plant.count;
        for (let k = 0; k <= STEPS; k++) {
          const t = k / STEPS, hang = fold - 0.3 * t, v = r.v0 + (r.v1 - r.v0) * t;
          rise.copy(side).multiplyScalar(s * Math.cos(hang)).addScaledVector(up[k], Math.sin(hang));
          n.copy(up[k]).multiplyScalar(0.8).addScaledVector(side, s * 0.35).addScaledVector(UP, 0.3).normalize();
          const probe = plant.probe(p.copy(rib[k]).addScaledVector(rise, width * 0.5), n, 1, dark * (0.6 + 0.4 * smooth(0, 0.45, t)));
          plant.vertex(rib[k], probe, whole ? (r.u0 + r.u1) / 2 : r.u0, v, colour, 1); plant.leaf(p, long / STEPS * width * 0.5);
          plant.vertex(p.copy(rib[k]).addScaledVector(rise, width), probe, whole ? (s < 0 ? r.u0 : r.u1) : r.u1, v, colour, 1);
        }
        for (let k = 0; k < STEPS; k++) { const q = base + k * 2; plant.idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
      }
    };
    strip(CELLS.fan, 0.1, o.wide, 1); strip(CELLS.curtain, -0.85, o.wide * 0.96, 0.74);
  }
  // The spear: next year's leaf, still furled.
  card(plant, { at: shaft[3].clone(), dir: new THREE.Vector3(0.05, 1, 0.03).normalize(), side: new THREE.Vector3(1, 0, 0), length: 1.7, width: 0.24, cell: CELLS.curtain, colour: o.leaf, normal: (_, into) => into.copy(UP), dark: () => 0.9 });
  return { plant, grid: 0.4, body: { y: H + 1.4, rx: 1.3, ry: 0.7 } };
}

const { spray: SPRAY, loose: LOOSE, fine: FINE, hanging: HANGING, tuft: TUFT } = CELLS, TWIGS = [0.6, 0.52, 0.42];
/**
 * Species by circuit theme. `share` is how common each is in a wood; `under`
 * marks what grows beneath and in front of the trees.
 */
const SPECIES = {
  broadleaf: [
    { name: 'oak', share: 1.5, build: () => broadleaf({ crown: { base: 2.7, top: 15.0, radius: dome(7.1, 0.4, 0.62), lobes: 0.2 }, masses: { count: 74, size: [0.55, 2.5], flat: 0.7, apart: 0.62 }, heart: 0.34, trunk: 7.6, girth: 0.52, bark: [0.8, 0.72, 0.6], leaf: [1.0, 0.95, 0.88], cells: [SPRAY, SPRAY, FINE], long: [1.4, 2.1], fill: 3.1, rise: 0.4 }) },
    { name: 'lime', share: 1.4, build: () => broadleaf({ crown: { base: 1.9, top: 18.4, radius: dome(5.4, 0.36, 0.7), lobes: 0.16 }, masses: { count: 78, size: [0.55, 2.1], flat: 0.8, apart: 0.62 }, heart: 0.36, trunk: 12, girth: 0.44, bark: [0.72, 0.68, 0.6], leaf: [0.92, 1.0, 0.86], cells: [FINE, FINE, SPRAY], long: [1.3, 1.9], fill: 3.5, lift: 0.22, rise: 0.3 }) },
    { name: 'ash', share: 1.1, build: () => broadleaf({ crown: { base: 4.6, top: 18.8, radius: dome(6.0, 0.52, 0.42), lobes: 0.3 }, masses: { count: 58, size: [0.5, 2.3], flat: 0.74, apart: 0.68, inner: 0.1 }, trunk: 10.5, girth: 0.4, bark: [1.0, 0.98, 0.9], leaf: [1.08, 1.06, 0.84], cells: [LOOSE, LOOSE, FINE], long: [1.5, 2.1], fill: 4.2, lift: 0.3, rise: 0.55, stray: 0.16 }) },
    { name: 'poplar', share: 0, build: () => sheaf({ height: 22, foot: 0.9, outline: [[0, 1.1], [0.1, 1.9], [0.42, 2.35], [0.76, 1.8], [0.94, 0.95], [1, 0.4]], girth: 0.46, bark: [0.82, 0.78, 0.68], leaf: [0.92, 1.0, 0.82], cells: [HANGING, HANGING, FINE], plumes: 21, plume: [4.4, 7.2], long: [1.3, 1.9], fill: 3.4 }) },
    { name: 'birch', share: 0.75, build: () => broadleaf({ crown: { base: 2.8, top: 14.0, radius: dome(3.1, 0.38, 0.55), lobes: 0.24 }, masses: { count: 64, size: [0.35, 1.3], flat: 1.0, apart: 0.62, inner: 0.12 }, trunk: 12.2, trunkSteps: 9, girth: 0.17, bark: [2.7, 2.62, 2.46], leaf: [1.2, 1.14, 0.76], cells: [HANGING, HANGING, FINE], long: [0.85, 1.35], fill: 12, step: 0.6, kill: 0.6, rise: -0.85, lean: 0.8, stray: 0.2 }) },
    { name: 'thorn', share: 1, under: true, build: () => shell({ crown: { base: 0.05, top: 3.7, radius: dome(2.5, 0.42, 0.86), lobes: 0.55 }, bark: TWIGS, leaf: [0.8, 0.86, 0.72], cells: [FINE, SPRAY], long: [0.9, 1.7], sprays: 130, outward: 0.8, upward: 0.7, heart: 0.56 }) },
    { name: 'hazel', share: 0.8, under: true, build: () => shell({ crown: { base: 0.05, top: 2.4, radius: dome(2.2, 0.4, 0.9), lobes: 0.6 }, bark: TWIGS, leaf: [0.94, 0.98, 0.72], cells: [FINE, SPRAY, LOOSE], long: [0.8, 1.5], sprays: 105, outward: 0.6, upward: 1.0, heart: 0.5 }) },
  ],
  pine: [
    { name: 'spruce', share: 1.7, alone: 0.9, build: () => conifer({ height: 21, skirt: 0.05, girth: 0.34, profile: [[0, 3.0], [0.1, 3.3], [0.45, 2.3], [0.76, 1.05], [0.92, 0.34], [1, 0.05]], whorl: 8, gap: 0.78, droop: 0.5, rise: 0.5, spray: 1.75, bark: [0.6, 0.48, 0.38], leaf: [0.74, 0.82, 0.74] }) },
    { name: 'fir', share: 1.1, alone: 0.4, build: () => conifer({ height: 15.5, skirt: 0.04, girth: 0.3, profile: [[0, 3.0], [0.12, 3.2], [0.5, 2.1], [0.78, 0.98], [0.93, 0.34], [1, 0.05]], whorl: 9, gap: 0.68, droop: 0.32, rise: 0.6, spray: 1.6, bark: [0.66, 0.56, 0.46], leaf: [0.7, 0.82, 0.78] }) },
    { name: 'young', share: 0.7, alone: 0.3, build: () => conifer({ height: 7.6, skirt: 0.02, girth: 0.12, profile: [[0, 1.75], [0.15, 1.85], [0.55, 1.1], [0.84, 0.42], [1, 0.04]], whorl: 7, gap: 0.42, droop: 0.2, rise: 0.75, spray: 1.05, bark: [0.66, 0.56, 0.46], leaf: [0.82, 0.92, 0.78] }) },
    { name: 'larch', share: 0.55, alone: 1.0, build: () => conifer({ height: 19, skirt: 0.13, girth: 0.3, profile: [[0, 2.0], [0.16, 3.0], [0.5, 2.2], [0.8, 1.0], [0.94, 0.34], [1, 0.05]], whorl: 7, gap: 0.92, gaps: 0.16, droop: 0.36, rise: 0.5, spray: 1.5, bark: [0.8, 0.62, 0.46], leaf: [1.06, 1.08, 0.74], lean: 0.5 }) },
    { name: 'snag', share: 0.1, alone: 0.12, build: () => snag({ height: 10.5, girth: 0.24, bark: [2.2, 2.05, 1.8] }) },
    // The oldest of them have lost their point, and stand in tiers with sky between.
    { name: 'arolla', share: 0.5, alone: 0.4, build: () => broadleaf({ crown: { base: 1.5, top: 13.6, radius: profile([[0, 2.3], [0.1, 3.5], [0.3, 3.9], [0.55, 3.1], [0.78, 2.0], [0.93, 1.0], [1, 0.4]]), lobes: 0.42 }, masses: { count: 38, size: [0.85, 1.45], flat: 0.62, apart: 0.7 }, trunk: 12.4, trunkSteps: 9, leader: 14, girth: 0.36, bark: [0.78, 0.62, 0.48], leaf: [0.9, 0.98, 0.84], cells: [TUFT], long: [0.95, 1.45], fill: 6.6, step: 0.65, lift: 0.12, rise: 0.6, lean: 0.7, stray: 0.16, between: 60 }) },
    // Sycamore: what is left standing in a mountain meadow, for the shade.
    { name: 'maple', share: 0, alone: 1.7, build: () => broadleaf({ crown: { base: 2.5, top: 13.8, radius: dome(6.1, 0.42, 0.62), lobes: 0.3 }, masses: { count: 70, size: [0.55, 2.3], flat: 0.7, apart: 0.64 }, trunk: 7.4, girth: 0.46, bark: [0.96, 0.88, 0.78], leaf: [0.92, 0.98, 0.68], cells: [SPRAY, SPRAY, FINE], long: [1.25, 1.85], fill: 3.7, lift: 0.1, rise: 0.4, lean: 0.6 }) },
    { name: 'mountainPine', share: 1, under: true, build: () => shell({ crown: { base: 0.02, top: 1.9, radius: dome(2.0, 0.4, 0.92), lobes: 0.6 }, bark: TWIGS, leaf: [0.76, 0.86, 0.72], cells: [TUFT], long: [0.7, 1.2], sprays: 110, outward: 0.6, upward: 1.0, heart: 0.5 }) },
  ],
  town: [
    { name: 'rain', build: () => broadleaf({ crown: { base: 4.8, top: 12.4, radius: profile([[0, 4.6], [0.24, 8.0], [0.5, 8.7], [0.78, 6.4], [0.94, 3.2], [1, 0.8]]), lobes: 0.24 }, masses: { count: 74, size: [0.6, 2.4], flat: 0.55, apart: 0.62 }, trunk: 5.4, trunkSteps: 6, girth: 0.5, bark: [0.82, 0.76, 0.68], leaf: [0.92, 1.0, 0.72], cells: [FINE, FINE, SPRAY], long: [1.3, 1.9], fill: 3.4, reach: 11, lift: 0.05, rise: 0.4, lean: 0.35 }) },
    { name: 'street', build: () => broadleaf({ crown: { base: 3.0, top: 11.2, radius: dome(3.8, 0.42, 0.62), lobes: 0.18 }, masses: { count: 62, size: [0.4, 1.55], flat: 0.78, apart: 0.6 }, heart: 0.4, trunk: 6.4, girth: 0.22, bark: [1.1, 1.04, 0.92], leaf: [0.94, 1.02, 0.78], cells: [SPRAY, FINE], long: [1.0, 1.5], fill: 6, step: 0.65, kill: 0.65, lift: 0.22 }) },
    { name: 'young', build: () => broadleaf({ crown: { base: 2.4, top: 7.2, radius: dome(1.75, 0.42, 0.6), lobes: 0.2 }, masses: { count: 40, size: [0.24, 0.95], flat: 0.85, apart: 0.62 }, trunk: 4.8, trunkSteps: 6, girth: 0.08, bark: [1.2, 1.12, 0.98], leaf: [1.06, 1.1, 0.76], cells: [SPRAY, FINE], long: [0.7, 1.05], fill: 14, step: 0.45, kill: 0.45, lift: 0.28, lean: 0.12, grid: 0.3 }) },
    { name: 'palm', build: () => palm({ height: 9.6, girth: 0.25, bark: [1.12, 1.1, 1.06], shaft: [0.42, 0.62, 0.27], leaf: [0.8, 0.94, 0.78], fronds: 18, long: 4.1, wide: 0.86 }) },
    { name: 'shrub', build: () => shell({ crown: { base: 0.02, top: 1.35, radius: dome(1.0, 0.42, 0.88), lobes: 0.36 }, bark: TWIGS, leaf: [0.8, 0.92, 0.68], cells: [FINE, SPRAY], long: [0.4, 0.72], sprays: 80, outward: 0.8, upward: 0.7, heart: 0.66, small: true }) },
    // Clipped: a metre of it, to be set end to end along x.
    { name: 'hedge', build: () => shell({ crown: { base: 0.0, top: 0.92, radius: profile([[0, 0.94], [0.1, 1], [0.95, 1], [1, 0.94]]), lobes: 0.03, box: [0.56, 0.36] }, bark: TWIGS, leaf: [0.76, 0.92, 0.68], cells: [FINE], long: [0.2, 0.32], sprays: 130, outward: 0.7, upward: 0.7, heart: 0.86, small: true }) },
    { name: 'bougainvillea', build: () => clump({ height: 1.15, width: 1.7, stems: 26, spread: 0.92, wide: 0.95, leaf: [0.86, 0.9, 0.9], cells: [TUFT, TUFT, SPRAY], all: 'leaf' }) },
  ],
  desert: [
    { name: 'sage', share: 1, build: () => shell({ crown: { base: 0.04, top: 1.0, radius: dome(0.72, 0.42, 0.8), lobes: 0.5 }, bark: TWIGS, leaf: [1.06, 0.98, 0.76], cells: [CELLS.spray], long: [0.4, 0.66], sprays: 52, outward: 0.8, upward: 0.62, heart: 0.6, small: true }) },
    { name: 'creosote', share: 0.7, build: () => clump({ height: 1.65, width: 2.1, stems: 28, spread: 0.92, wide: 0.72, leaf: [0.9, 0.96, 0.8], cells: [CELLS.loose], cover: 0.35 }) },
    { name: 'broom', share: 0.5, build: () => clump({ height: 0.85, width: 1.2, stems: 20, spread: 0.95, wide: 0.86, leaf: [0.98, 1.0, 0.86], cells: [CELLS.hanging], all: 'leaf' }) },
    { name: 'straw', share: 0.8, build: () => clump({ height: 0.62, width: 0.85, stems: 15, spread: 0.85, wide: 0.86, leaf: [0.86, 0.84, 0.82], cells: [CELLS.fine], all: 'leaf' }) },
    { name: 'dead', share: 0.22, build: () => clump({ height: 0.72, width: 1.1, stems: 13, spread: 1.0, wide: 0.92, leaf: [1.6, 1.5, 1.36], cells: [CELLS.curtain], all: 'wood', cover: 0.25 }) },
    { name: 'pear', share: 0.12, build: () => clump({ height: 0.66, width: 1.3, stems: 10, spread: 0.75, wide: 1.2, leaf: [1.02, 0.86, 0.68], cells: [CELLS.tuft], all: 'wood' }) },
    { name: 'juniper', share: 0, build: () => shell({ crown: { base: 0.05, top: 3.5, radius: dome(1.7, 0.36, 0.66), lobes: 0.95 }, bark: TWIGS, leaf: [1.0, 0.98, 0.82], cells: [CELLS.fan], long: [0.5, 0.95], sprays: 230, outward: 0.9, upward: 0.75, heart: 0.46, ragged: 0.2 }) },
    { name: 'saguaro', share: 0, build: () => cactus({ height: 8.6, girth: 0.31, skin: [1.13, 1.07, 0.95], arms: [[2.7, 0.4, 0.78, 3.7], [3.3, 3.5, 0.74, 2.0], [2.9, 1.9, 0.72, 2.9]] }) },
    { name: 'candelabra', share: 0, build: () => cactus({ height: 7.2, girth: 0.34, skin: [1.17, 1.08, 0.92], arms: [[2.1, 1.0, 0.9, 3.4], [2.5, 2.6, 0.8, 2.3], [2.9, 4.2, 0.86, 3.1], [2.3, 5.6, 0.8, 1.4], [4.2, 0.1, 0.68, 1.1]] }) },
    // Snapped off by the wind once: its one long arm has outgrown it.
    { name: 'lopsided', share: 0, build: () => cactus({ height: 5.4, girth: 0.32, skin: [1.09, 1.03, 0.94], arms: [[2.4, 0.2, 0.86, 4.6], [2.9, 3.4, 0.74, 0.9]] }) },
    { name: 'spear', share: 0, build: () => cactus({ height: 4.3, girth: 0.25, skin: [1.05, 1.04, 0.94], arms: [] }) },
  ],
};

// By a lake in Ontario: the northern woods' own, and the maple among them.
SPECIES.lakeside = [...['oak', 'lime', 'ash', 'birch', 'thorn', 'hazel'].map((name) => SPECIES.broadleaf.find((s) => s.name === name)), SPECIES.pine.find((s) => s.name === 'maple')];

// The same woods in October (autumn.js has the colours), beech and maple among them.
{ const of = (name) => SPECIES.broadleaf.find((s) => s.name === name); SPECIES.autumn = [{ ...of('oak'), share: 1.2 }, { ...of('lime'), name: 'beech', share: 1.9 }, { ...of('ash'), share: 0.7 }, of('poplar'), { ...of('birch'), share: 0.9 }, of('thorn'), of('hazel'), { ...SPECIES.pine.find((s) => s.name === 'maple'), share: 1.1 }]; }

// What grows in the dunes: scrub, and behind them low woods of birch, oak and pine.
{ const of = (name) => SPECIES.broadleaf.find((s) => s.name === name); SPECIES.dune = [{ ...of('oak'), share: 0.6 }, { ...of('birch'), share: 1.5 }, { ...of('ash'), share: 0.35 }, { ...of('poplar'), share: 0.2 }, { ...SPECIES.pine.find((s) => s.name === 'arolla'), share: 1.6, alone: 0.6 }, { ...of('thorn'), share: 1.6 }, of('hazel')]; }

export function buildSpecies(type) {
  return SPECIES[type].map(({ name, share, under = false, build }) => {
    const { plant, body, grid } = build(), geometry = plant.geometry(grid), box = geometry.boundingBox;
    return {
      name, share, under, geometry, body,
      // Half the width and the height of the picture a distant one is drawn from.
      half: Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * 1.04, height: box.max.y * 1.02,
    };
  });
}
