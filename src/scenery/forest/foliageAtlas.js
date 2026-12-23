/**
 * The one texture every tree and shrub is built from: eight 256 px cells of
 * painted twigs. A cell is the end of a branch with its leaves, the stem coming
 * in at the middle of the bottom edge, so a card can be planted on a limb and
 * point where the twig points.
 *
 * Greens are painted as a mid tone with the leaf-to-leaf variation in it; the
 * species colour is a vertex colour on top. Leaves are solid shapes with clean
 * edges, never soft blobs: half-transparent paint falls under the alpha test
 * as the mip levels average it, and the crown dissolves in the distance.
 */
import * as THREE from 'three';
import { rand } from '../rng.js';

export const CELL = 256;
const COLS = 4, ROWS = 2, TAU = Math.PI * 2;
const rnd = (a, b) => a + rand() * (b - a);
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Bare texels round the opaque cell, or its edge prints a line along the
// sprays either side of it once the mip levels blend them.
export const GUTTER = 12;

// solid: left half bark, right half a closed mat of leaves for crown interiors.
export const CELLS = { spray: 0, loose: 1, fine: 2, hanging: 3, fan: 4, curtain: 5, solid: 6, tuft: 7 };

// Texture rectangle of a cell, inset so the filter never reaches a neighbour.
export function cellRect(cell, part = null) {
  const x = (cell % COLS) * CELL, y = Math.floor(cell / COLS) * CELL;
  const x0 = part === 'leaves' ? x + CELL / 2 : x, x1 = part === 'bark' ? x + CELL / 2 : x + CELL;
  const W = COLS * CELL, H = ROWS * CELL, inset = part ? GUTTER + 4 : 1.5;
  return {
    u0: (x0 + inset) / W, u1: (x1 - inset) / W,
    v0: 1 - (y + CELL - inset) / H, v1: 1 - (y + inset) / H,     // the canvas runs down, v runs up
  };
}

export const shade = ([r, g, b], k, warm = 0) =>
  `rgb(${Math.min(255, r * k * (1 + warm))},${Math.min(255, g * k)},${Math.min(255, b * k * (1 - warm))})`;

// Mean painted leaf, sRGB. Real summer leaves are darker and greyer than the
// green one reaches for: about 7 % red, 12 % green and 4 % blue reflected.
const LEAF = [102, 114, 72];
const NEEDLE = [79, 99, 72];
const TWIG = [86, 72, 54];

export function stroke(ctx, x0, y0, x1, y1, width, style) {
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

// One leaf: a pointed oval, folded a little along its midrib, so its two halves
// never take the light alike. (tx, ty) is where its tip is from its foot and
// (wx, wy) half its width, both as seen, so a leaf turned away is a thin one.
function leaf(ctx, x, y, tx, ty, wx, wy, k, warm) {
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(LEAF, k * (side < 0 ? 1.1 : 0.9), warm);
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + tx * 0.2 + side * wx * 1.2, y + ty * 0.2 + side * wy * 1.2, x + tx * 0.66 + side * wx * 1.15, y + ty * 0.66 + side * wy * 1.15, x + tx, y + ty);
    ctx.closePath(); ctx.fill();
  }
}

/**
 * Leaves at the end of a branch, from wherever it is looked at. Tufts of them
 * stand about in an uneven round, each joined to the next one in by its twig,
 * and in a tuft every leaf hangs at an angle of its own: it is drawn as it is
 * seen from there, so some are broad, some thin and some edge-on, and the ones
 * behind and beneath are in the shade of the rest. Nothing in it is regular:
 * the same few clusters are laid over each other hundreds of times in a crown,
 * and any pattern in them is what the eye finds.
 *
 *   tufts   how many, `apart` px, with `each` leaves, `long` px and `fat` wide
 *   lobes   how far the outline goes in and out
 *   thin    how much the tufts thin out toward it: the end of a branch has no
 *           edge, only single twigs that reach farther than the rest
 *   plume   0 leaves every way, 1 all of them upward in a narrow plume
 *   pairs   leaflets in rows on a common stalk, as an ash has them
 */
function paintCluster(ctx, { tufts, apart, each, long, fat, lobes = 0.3, thin = 0.7, plume = 0, wide = 0.45, pairs = 0 }) {
  const cx = CELL / 2, cy = CELL * 0.49, tall = 0.46, waves = [3, 5, 9].map((n) => [n, rand() * TAU, rnd(0.6, 1)]);
  const edge = (a) => 1 - lobes * (0.5 - 0.5 * waves.reduce((sum, [n, p, w]) => sum + w * Math.sin(n * a + p), 0) / 1.7);
  const inside = (x, y) => x > 4 && x < CELL - 4 && y > 4 && y < CELL - 4;
  const spots = [];
  for (let tries = 0; spots.length < tufts && tries < 4000; tries++) {
    const x = rnd(-1, 1), y = rnd(-1, 1), r = Math.hypot(x, y), far = r / edge(Math.atan2(x, y));
    // A plume is widest a third of the way up and comes to a point.
    if (far > 1 || rand() < thin * smooth(0.35, 1, far) || (plume && Math.abs(x) > 1 - plume * smooth(-0.35, 1, y))) continue;
    const px = cx + x * wide * CELL, py = cy - y * tall * CELL;
    if (spots.some((q) => Math.hypot(q.x - px, q.y - py) < apart)) continue;
    spots.push({ x: px, y: py, z: rnd(-1, 1) * Math.sqrt(1 - Math.min(0.96, far * far)), far, up: y });
  }
  // From the middle outward (a plume: from the foot up), each to the nearest
  // that is nearer in.
  const depth = (q) => (plume ? CELL - q.y : Math.hypot(q.x - cx, q.y - cy));
  spots.sort((p, q) => depth(p) - depth(q));
  const root = { x: cx + rnd(-5, 5), y: plume ? CELL - 26 : cy + 26, z: 0 }, twigs = [[cx, CELL + 2, root.x, root.y, 4.2, 0]];
  spots.forEach((q, i) => {
    let from = root, best = Math.hypot(q.x - root.x, q.y - root.y) * 0.9;
    for (let j = 0; j < i; j++) { const d = Math.hypot(q.x - spots[j].x, q.y - spots[j].y); if (d < best) { best = d; from = spots[j]; } }
    q.dir = Math.atan2(q.x - from.x, from.y - q.y);
    const bx = (q.x + from.x) / 2 + rnd(-5, 5), by = (q.y + from.y) / 2 + rnd(-2, 6), w = from === root ? 2.6 : 1.7;
    twigs.push([from.x, from.y, bx, by, w, q.z], [bx, by, q.x, q.y, w * 0.8, q.z]);
  });
  const leaves = [];
  const put = (q, x, y, angle, l, half_, lean) => {
    const tx = Math.sin(angle) * l, ty = -Math.cos(angle) * l;
    if (!inside(x, y) || !inside(x + tx, y + ty)) return;
    // Light from above; less of it inside, low down and behind. Leaf by leaf it
    // changes more than that: that is what is left to see from across a road.
    const k = Math.max(0.24, 0.72 + 0.34 * lean + 0.16 * q.z + 0.2 * q.up + 0.12 * (q.far - 0.5) + rnd(-0.22, 0.22));
    leaves.push({ x, y, tx, ty, wx: Math.cos(angle) * half_, wy: Math.sin(angle) * half_, z: q.z + rnd(-0.3, 0.3), k, warm: rnd(-0.05, 0.08) + 0.12 * (k - 0.8) });
  };
  for (const q of spots) for (let j = 0; j < each; j++) {
    const off = (j + rnd(0.1, 0.9)) / each * 2 - 1, angle = q.dir * (1 - plume * 0.8) + off * (pairs ? 1.5 : 2.3 - plume), face = 0.2 + 0.8 * Math.abs(Math.cos(rnd(-1.4, 1.4))), lean = rnd(-0.6, 1), l = long * rnd(0.62, 1.2);
    const x = q.x + rnd(-4, 4), y = q.y + rnd(-4, 4);
    if (!pairs) { put(q, x, y, angle, l, l * fat * 0.5 * face, lean); continue; }
    // A stalk with leaflets either side of it and one at the end.
    const s = l * 0.6, at = (k) => [x + Math.sin(angle) * s * k, y - Math.cos(angle) * s * k];
    for (let k = 1; k <= pairs; k++) for (const side of [-1, 1]) put(q, ...at(k), angle + side * rnd(0.8, 1.15), l, l * fat * 0.5 * face, lean);
    put(q, ...at(pairs), angle, l * 1.1, l * fat * 0.5 * face, lean);
    twigs.push([x, y, ...at(pairs), 1.1, q.z]);
  }
  leaves.sort((p, q) => p.z - q.z);
  const paintTwigs = (front) => { for (const [x0, y0, x1, y1, w, z] of twigs) if (z >= 0 === front) stroke(ctx, x0, y0, x1, y1, w, shade(TWIG, 0.6 + 0.2 * z)); };
  const paintLeaves = (list) => { for (const l of list) leaf(ctx, l.x, l.y, l.tx, l.ty, l.wx, l.wy, l.k, l.warm); };
  const half = leaves.findIndex((l) => l.z > 0);
  paintTwigs(false); paintLeaves(leaves.slice(0, half)); paintTwigs(true); paintLeaves(leaves.slice(half));
}

/**
 * The end of a branch: a stem that parts into shoots, each with leaves either
 * side of it and shoots of its own. Fingers with the sky between them, so that
 * where a crown ends it ends in twigs, and not in the round edge of a cluster.
 *
 *   shoots  how many leave the stem, `reach` of them as a share of the cell
 *   spread  how far they lean over, radians, the lowest most
 *   gap     px between one leaf and the next, each `long` and `fat` wide
 *   bend    1 a shoot turns to point the way the stem does, 0 it runs straight on
 */
function paintShoots(ctx, { shoots, reach = 0.44, spread = 1.35, gap, long, fat, bend = 0.35, forks = 3 }) {
  const inside = (x, y, m = 5) => x > m && x < CELL - m && y > m && y < CELL - m, runs = [], leaves = [];
  const grow = (x, y, dir, length, level, z) => {
    const line = [[x, y, dir]], steps = Math.max(3, Math.round(length / 11));
    for (let i = 0, a = dir; i < steps; i++) {
      a += rnd(-0.16, 0.16) - a * bend / steps; x += Math.sin(a) * length / steps; y -= Math.cos(a) * length / steps;
      if (!inside(x, y, 9)) break;
      line.push([x, y, a]);
    }
    runs.push({ line, level, z, length });
    if (level > 1 || line.length < 3) return;
    const n = Math.round(forks * (level ? 0.5 : 1) * length / (CELL * 0.4)), way = rand() < 0.5 ? -1 : 1;
    for (let k = 0; k < n; k++) {
      const t = 0.22 + 0.62 * (k + rnd(0.2, 0.8)) / n, [px, py, a] = line[Math.min(line.length - 1, Math.floor(t * line.length))];
      grow(px, py, a + way * (k % 2 ? -1 : 1) * rnd(0.5, 0.95), length * rnd(0.32, 0.55) * (1.15 - 0.5 * t), level + 1, z + rnd(-0.3, 0.3));
    }
  };
  const stem = CELL * 0.62, foot = [CELL / 2, CELL + 2];
  grow(foot[0], CELL - 12, rnd(-0.08, 0.08), CELL * 0.9, 1, 0.3);
  for (let i = 0; i < shoots; i++) {
    const t = (i + rnd(0.1, 0.9)) / shoots, side = i % 2 ? 1 : -1;
    grow(CELL / 2 + rnd(-3, 3), CELL * 0.86 - stem * t, side * spread * (1 - 0.62 * t) * rnd(0.72, 1.15), CELL * reach * rnd(0.62, 1.08) * (1 - 0.3 * t), 0, rnd(-1, 1));
  }
  for (const { line, z, level } of runs) {
    const put = (x, y, angle, l, t) => {
      const tx = Math.sin(angle) * l, ty = -Math.cos(angle) * l; if (!inside(x + tx, y + ty)) return;
      const face = 0.24 + 0.76 * Math.abs(Math.cos(rnd(-1.4, 1.4))), lean = rnd(-0.6, 1), up = (CELL / 2 - y) / (CELL / 2);
      const k = Math.max(0.24, 0.74 + 0.34 * lean + 0.16 * z + 0.14 * up + 0.1 * t + rnd(-0.22, 0.22));
      leaves.push({ x, y, tx, ty, wx: Math.cos(angle) * l * fat * 0.5 * face, wy: Math.sin(angle) * l * fat * 0.5 * face, z: z + rnd(-0.3, 0.3), k, warm: rnd(-0.05, 0.08) + 0.12 * (k - 0.8) });
    };
    let way = 1, left = gap * rnd(0.2, 1) + (level ? 0 : CELL * 0.05);
    for (let i = 1; i < line.length; i++) {
      const [x0, y0] = line[i - 1], [x1, y1, a] = line[i], run = Math.hypot(x1 - x0, y1 - y0);
      for (; left < run; left += gap * rnd(0.7, 1.3), way = -way) { const f = left / run, t = (i - 1 + f) / (line.length - 1); put(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, a + way * rnd(0.45, 1.25), long * rnd(0.72, 1.2) * (1 - 0.3 * t), t); }
      left -= run;
    }
    const [x, y, a] = line[line.length - 1];
    for (const off of [-0.55, 0, 0.5]) put(x, y, a + off + rnd(-0.2, 0.2), long * rnd(0.6, 0.85), 1);
  }
  leaves.sort((p, q) => p.z - q.z);
  const half = Math.max(0, leaves.findIndex((l) => l.z > 0));
  const wood = (front) => { for (const { line, level, z } of runs) if (z >= 0 === front) for (let i = 1; i < line.length; i++) stroke(ctx, line[i - 1][0], line[i - 1][1], line[i][0], line[i][1], [2.4, 1.7, 1.2][level] * (1 - 0.5 * i / line.length), shade(TWIG, 0.6 + 0.2 * z)); };
  stroke(ctx, ...foot, CELL / 2, CELL * 0.5, 3.4, shade(TWIG, 0.6));
  wood(false); for (const l of leaves.slice(0, half)) leaf(ctx, l.x, l.y, l.tx, l.ty, l.wx, l.wy, l.k, l.warm);
  wood(true); for (const l of leaves.slice(half)) leaf(ctx, l.x, l.y, l.tx, l.ty, l.wx, l.wy, l.k, l.warm);
}

// Needles along a twig, dense and thick enough to survive two mip levels.
function needles(ctx, x0, y0, x1, y1, length, width, k, warm = 0) {
  const dx = x1 - x0, dy = y1 - y0, run = Math.hypot(dx, dy), dir = Math.atan2(dx, -dy), n = Math.ceil(run / 2.6);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
    for (const side of [-1, 1]) {
      const a = dir + side * rnd(0.4, 1.0), l = length * rnd(0.7, 1.2) * (1 - 0.3 * t);
      stroke(ctx, x, y, x + Math.sin(a) * l, y - Math.cos(a) * l, width, shade(NEEDLE, k * rnd(0.62, 1.25), warm + rnd(-0.05, 0.08)));
    }
  }
}

/**
 * The end of a spruce bough: a leader with side twigs that carry twigs of their
 * own, all furred with needles, the outermost pale with the year's growth. No
 * two of them are the same length and some are missing, or a tree made of a few
 * hundred of these looks knitted.
 */
function paintBough(ctx, { twigs, wide, lean, bare = 0.1 }) {
  const steps = 8, stem = [[CELL / 2, CELL - 2]]; let x = CELL / 2, y = CELL - 2, dir = lean * 0.4;
  for (let i = 0; i < steps; i++) { dir += rnd(-0.1, 0.1) - (dir - lean * 0.3) * 0.2; x += Math.sin(dir) * (CELL - 22) / steps; y -= Math.cos(dir) * (CELL - 22) / steps; stem.push([x, y]); }
  const at = (t) => { const f = Math.min(steps - 1e-3, t * steps), i = Math.floor(f); return [stem[i][0] + (stem[i + 1][0] - stem[i][0]) * (f - i), stem[i][1] + (stem[i + 1][1] - stem[i][1]) * (f - i)]; };
  const inside = (px, py) => px > 9 && px < CELL - 9 && py > 9 && py < CELL - 6, runs = [];
  for (let i = 0; i < twigs; i++) {
    if (rand() < bare) continue;
    const t = 0.05 + 0.88 * (i + rnd(0, 0.9)) / twigs, side = i % 2 ? 1 : -1, [px, py] = at(t), a = side * rnd(0.62, 1.12) + lean * 0.3, z = rand();
    let l = CELL * wide * (Math.min(1, 0.55 + 1.6 * t) * (1 - t) ** 0.62 + 0.08) * rnd(0.62, 1.12);
    while (l > 14 && !inside(px + Math.sin(a) * l, py - Math.cos(a) * l)) l *= 0.94;
    const sag = -side * rnd(0.1, 0.34), qx = px + Math.sin(a) * l * 0.55, qy = py - Math.cos(a) * l * 0.55, rx = qx + Math.sin(a + sag) * l * 0.45, ry = qy - Math.cos(a + sag) * l * 0.45;
    runs.push({ z, from: [px, py], mid: [qx, qy], to: [rx, ry] });
    for (let s = 0.28; s < 0.95; s += rnd(15, 26) / Math.max(30, l)) {
      const sx = s < 0.55 ? px + (qx - px) * s / 0.55 : qx + (rx - qx) * (s - 0.55) / 0.45, sy = s < 0.55 ? py + (qy - py) * s / 0.55 : qy + (ry - qy) * (s - 0.55) / 0.45;
      const b = a + (rand() < 0.5 ? -1 : 1) * rnd(0.5, 0.95), m = Math.min(34, l * 0.34) * rnd(0.6, 1.15) * (1.15 - 0.5 * s), ex = sx + Math.sin(b) * m, ey = sy - Math.cos(b) * m;
      if (inside(ex, ey)) runs.push({ z: z + rnd(-0.25, 0.25), from: [sx, sy], mid: [(sx + ex) / 2, (sy + ey) / 2], to: [ex, ey] });
    }
  }
  for (let i = 0; i < steps; i++) stroke(ctx, ...stem[i], ...stem[i + 1], 4.4 - 0.45 * i, shade(TWIG, 0.6));
  runs.push({ z: 0.75, from: at(0.55), mid: at(0.78), to: at(0.999) });
  runs.sort((p, q) => p.z - q.z);
  for (const { z, from, mid, to } of runs) {
    const k = 0.5 + 0.62 * z;
    stroke(ctx, ...from, ...mid, 2, shade(TWIG, 0.55)); needles(ctx, ...from, ...mid, 9.5, 2.3, k * 0.88); needles(ctx, ...mid, ...to, 9, 2.3, k * 1.12, 0.06);
  }
}

// Pine: long needles in brushes at the ends of forked twigs, each brush
// standing up from its twig like a flame.
function paintTuft(ctx) {
  const cx = CELL / 2, bursts = [];
  for (let tries = 0; bursts.length < 26 && tries < 1500; tries++) {
    const r = rnd(24, 38), x = rnd(r * 0.8, CELL - r * 0.8), y = rnd(r + 3, CELL * 0.82);
    if (Math.hypot((x - cx) / 122, (y - CELL * 0.52) / 126) > 1 || bursts.some((b) => Math.hypot(b[0] - x, b[1] - y) < (b[2] + r) * 0.46)) continue;
    bursts.push([x, y, r, rand()]);
  }
  for (const [x, y] of bursts) {
    ctx.strokeStyle = shade(TWIG, 0.7); ctx.lineWidth = 2.8; ctx.beginPath();
    ctx.moveTo(cx, CELL); ctx.quadraticCurveTo(cx + (x - cx) * 0.25, (CELL + y) / 2, x, y); ctx.stroke();
  }
  bursts.sort((a, b) => a[3] - b[3]);
  for (const [x, y, r, z] of bursts) {
    const lean = (x - cx) / CELL * 1.3, all = Array.from({ length: 84 }, () => { const off = rnd(-1, 1); return { a: lean + off * Math.abs(off) ** 0.25 * 2.1, off, l: r * rnd(0.45, 1.22) * (1 - 0.3 * off * off), k: rand() }; }).sort((p, q) => Math.abs(q.off) - Math.abs(p.off));
    for (const { a, off, l, k } of all) stroke(ctx, x, y, x + Math.sin(a) * l, y - Math.cos(a) * l, 2.1, shade(NEEDLE, (0.5 + 0.5 * z + 0.24 * (1 - Math.abs(off))) * (0.72 + 0.6 * k), rnd(-0.04, 0.1)));
  }
}

function paintSolid(ctx) {
  // Bark: long broken plates, darker in the furrows.
  const half = CELL / 2;
  ctx.beginPath(); ctx.rect(GUTTER, GUTTER, CELL - 2 * GUTTER, CELL - 2 * GUTTER); ctx.clip();
  ctx.fillStyle = 'rgb(118,112,102)'; ctx.fillRect(0, 0, half, CELL);
  for (let i = 0; i < 420; i++) {
    const x = rand() * half, y = rand() * CELL, l = rnd(8, 46), k = rnd(0.55, 1.3);
    ctx.strokeStyle = shade([118, 112, 102], k); ctx.lineWidth = rnd(1, 4.5);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + rnd(-4, 4), y + l * 0.3, x + rnd(-4, 4), y + l * 0.7, x + rnd(-3, 3), y + l); ctx.stroke();
  }
  // Leaves edge to edge.
  ctx.save(); ctx.beginPath(); ctx.rect(half, 0, half, CELL); ctx.clip();
  ctx.fillStyle = shade(LEAF, 0.42); ctx.fillRect(half, 0, half, CELL);
  for (let i = 0; i < 1500; i++) {
    const l = rnd(8, 14), a = rand() * TAU, w = l * rnd(0.1, 0.32);
    leaf(ctx, half + rand() * half, rand() * CELL, Math.sin(a) * l, -Math.cos(a) * l, Math.cos(a) * w, Math.sin(a) * w, 0.4 + 0.5 * i / 1500 + rnd(-0.1, 0.1), rnd(-0.06, 0.1));
  }
  ctx.restore();
}

/** Leaves and needles of a temperate wood; desertFoliage.js has another set. */
export const WOODLAND = {
  [CELLS.spray]: (ctx) => paintShoots(ctx, { shoots: 9, gap: 5.6, long: 18, fat: 0.62 }),
  [CELLS.loose]: (ctx) => paintCluster(ctx, { tufts: 46, apart: 21, each: 4, long: 11, fat: 0.44, lobes: 0.5, pairs: 3 }),
  [CELLS.fine]: (ctx) => paintShoots(ctx, { shoots: 12, gap: 4.4, long: 13.5, fat: 0.68, forks: 4 }),
  [CELLS.hanging]: (ctx) => paintShoots(ctx, { shoots: 10, reach: 0.62, spread: 0.85, gap: 4.6, long: 11, fat: 0.8, bend: 1.5 }),
  [CELLS.fan]: (ctx) => paintBough(ctx, { twigs: 17, wide: 0.46, lean: 0.1 }), [CELLS.curtain]: (ctx) => paintBough(ctx, { twigs: 13, wide: 0.52, lean: -0.5, bare: 0.2 }), [CELLS.solid]: paintSolid, [CELLS.tuft]: paintTuft,
};

export function makeFoliageAtlas(paint = WOODLAND) {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLS; canvas.height = CELL * ROWS;
  const ctx = canvas.getContext('2d');
  for (const cell of Object.values(CELLS)) {
    ctx.save(); ctx.translate((cell % COLS) * CELL, Math.floor(cell / COLS) * CELL);
    ctx.beginPath(); ctx.rect(0, 0, CELL, CELL); ctx.clip();
    paint[cell](ctx); ctx.restore();
  }
  const W = canvas.width, H = canvas.height;
  const texture = new THREE.DataTexture(fillGaps(ctx.getImageData(0, 0, W, H).data, W, H), W, H);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// A canvas keeps no colour where it is empty, so the gaps between leaves come
// out black and the smaller mip levels blend that in: trees would darken with
// distance. Give each gap the mean colour of its own cell. Rows are turned
// over on the way, since a data texture starts at the bottom.
export function fillGaps(from, W, H, C = CELL) {
  const to = new Uint8Array(W * H * 4), cols = W / C;
  for (let cell = 0; cell < cols * H / C; cell++) {
    const x0 = cell % cols * C, y0 = Math.floor(cell / cols) * C, sum = [0, 0, 0, 0];
    const each = (visit) => { for (let y = y0; y < y0 + C; y++) for (let x = x0; x < x0 + C; x++) visit((y * W + x) * 4, ((H - 1 - y) * W + x) * 4); };
    each((i) => { const a = from[i + 3]; for (let k = 0; k < 3; k++) sum[k] += from[i + k] * a; sum[3] += a; });
    each((i, j) => { const bare = from[i + 3] < 8; for (let k = 0; k < 3; k++) to[j + k] = bare ? sum[k] / Math.max(1, sum[3]) : from[i + k]; to[j + 3] = from[i + 3]; });
  }
  return to;
}
