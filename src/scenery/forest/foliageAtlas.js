/**
 * The one texture every tree and shrub is built from: eight 256 px cells of
 * painted twigs. A cell is a spray as it leaves the branch, its stem at the
 * middle of the bottom edge and growing up, so a card can be planted on a limb
 * and point where the twig points.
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
const LEAF = [92, 116, 62];
const NEEDLE = [78, 100, 66];
const TWIG = [86, 72, 54];

export function stroke(ctx, x0, y0, x1, y1, width, style) {
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

// One leaf: a pointed oval with a lit half and a darker half either side of
// the midrib, which is what stops a spray reading as confetti.
function leaf(ctx, x, y, angle, length, width, k, warm) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(LEAF, k * (side < 0 ? 1.12 : 0.88), warm);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(side * width * 0.75, -length * 0.25, side * width * 0.6, -length * 0.72, 0, -length);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// Leaves collected first and painted back to front, so the shaded ones sit
// behind the lit ones.
function paintLeaves(ctx, leaves) {
  leaves.sort((a, b) => a.z - b.z);
  for (const l of leaves) leaf(ctx, l.x, l.y, l.angle, l.length, l.width, 0.46 + 0.72 * l.z + rnd(-0.1, 0.1), rnd(-0.06, 0.12) + 0.08 * l.z);
}

// A broadleaf spray: a stem with leafy shoots either side of it. The gaps
// between shoots are wide on purpose. On screen a spray is 30 to 80 px, two or
// three mip levels down, where a gap the size of a leaf has already filled in
// and every spray turns into the same smooth petal.
function paintSpray(ctx, { shoots, fan, leafLength, gap, spread, width, thick, tip = 0.1 }) {
  const leaves = [], twigs = [], cx = CELL / 2, steps = 9, rise = (CELL - 30) / steps, stem = [[cx, CELL - 2]];
  let x = cx, y = CELL - 2, lean = rnd(-0.1, 0.1);
  for (let i = 0; i < steps; i++) { lean += rnd(-0.15, 0.15) - lean * 0.2; x += Math.sin(lean) * rise; y -= Math.cos(lean) * rise; stem.push([x, y]); }
  const at = (t) => { const f = t * steps, i = Math.min(steps - 1, Math.floor(f)); return [stem[i][0] + (stem[i + 1][0] - stem[i][0]) * (f - i), stem[i][1] + (stem[i + 1][1] - stem[i][1]) * (f - i)]; };
  const inside = (px, py) => px > 4 && px < CELL - 4 && py > 4;
  // A shoot is a run of leaves several abreast, tapering to its tip.
  const shoot = (x0, y0, a, l, w) => {
    const bend = rnd(-0.25, 0.25), n = Math.max(3, Math.round(l / gap));
    let px = x0, py = y0, dir = a;
    for (let i = 0; i < n; i++) {
      const t = i / n, qx = px + Math.sin(dir) * l / n, qy = py - Math.cos(dir) * l / n;
      twigs.push([px, py, qx, qy, 2.2 - 1.4 * t]);
      const abreast = w * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.15 + t)));
      for (let k = 0; k < thick; k++) {
        const side = k % 2 ? 1 : -1, off = side * abreast * rnd(0, 0.55), z = rand(), ll = leafLength * rnd(0.75, 1.25), angle = dir + side * spread * rnd(0.45, 1.25);
        const lx = px + Math.cos(dir) * off + rnd(-2, 2), ly = py + Math.sin(dir) * off + rnd(-2, 2);
        if (inside(lx + Math.sin(angle) * ll, ly - Math.cos(angle) * ll) && inside(lx, ly)) leaves.push({ x: lx, y: ly, angle, length: ll, width: ll * rnd(0.42, 0.6), z });
      }
      px = qx; py = qy; dir += bend / n;
    }
  };
  for (let i = 0; i < shoots; i++) {
    const t = tip + (0.94 - tip) * (i + rnd(0.1, 0.6)) / shoots, side = i % 2 ? 1 : -1, [px, py] = at(t);
    const a = side * fan * (1.15 - 0.5 * t) * rnd(0.88, 1.12), reach = width * CELL * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(0.96, 0.2 + 0.74 * t)), 0.6);
    let l = reach / Math.max(0.5, Math.abs(Math.sin(a))) * rnd(0.62, 1);
    while (l > 12 && !inside(px + Math.sin(a) * (l + leafLength), py - Math.cos(a) * (l + leafLength))) l *= 0.95;
    shoot(px, py, a, l, leafLength * rnd(1.5, 2.2));
  }
  shoot(...at(0.45), lean * 0.5, CELL * 0.42, leafLength * 1.8);
  for (let i = 0; i < steps; i++) twigs.push([...stem[i], ...stem[i + 1], 3.6 - 2.4 * i / steps]);
  paintLeaves(ctx, leaves.filter((l) => l.z < 0.45));
  for (const [p, q, r, u, w] of twigs) stroke(ctx, p, q, r, u, w, shade(TWIG, rnd(0.6, 0.9)));
  paintLeaves(ctx, leaves.filter((l) => l.z >= 0.45));
}

// Needles along a twig, dense and thick enough to survive two mip levels.
function needles(ctx, x0, y0, x1, y1, length, width, k) {
  const dx = x1 - x0, dy = y1 - y0, run = Math.hypot(dx, dy), dir = Math.atan2(dx, -dy), n = Math.ceil(run / 2.4);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
    for (const side of [-1, 1]) {
      const a = dir + side * rnd(0.55, 1.05), l = length * rnd(0.7, 1.15) * (1 - 0.35 * t);
      stroke(ctx, x, y, x + Math.sin(a) * l, y - Math.cos(a) * l, width, shade(NEEDLE, k * rnd(0.62, 1.2) * (0.86 + 0.34 * t), rnd(-0.05, 0.1)));
    }
  }
}

// A spruce or fir branch from above: a flat feather of side twigs.
function paintFan(ctx) {
  const cx = CELL / 2;
  stroke(ctx, cx, CELL, cx, 14, 4, shade(TWIG, 0.6));
  for (const [k, scale] of [[0.62, 1], [1, 0.94]]) {
    for (let i = 0; i < 17; i++) {
      const t = (i + rnd(0, 0.5)) / 17, y = CELL - 10 - t * (CELL - 34), side = i % 2 ? 1 : -1;
      const l = CELL * 0.5 * Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * t)), 0.8) * rnd(0.78, 1) * scale, a = side * rnd(0.82, 1.08);
      const x1 = cx + Math.sin(a) * l, y1 = y - Math.cos(a) * l;
      stroke(ctx, cx, y, x1, y1, 1.6, shade(TWIG, 0.6));
      needles(ctx, cx, y, x1, y1, 11, 2.3, k);
    }
    needles(ctx, cx, CELL - 6, cx, 14, 13, 2.4, k);
  }
}

// The same branch from the side: the limb runs up the left of the cell and its
// twigs hang to the right of it, which is down once the card is planted.
function paintCurtain(ctx) {
  const x = 24;
  for (const [k, n] of [[0.6, 8], [1, 9]]) {
    for (let i = 0; i < n; i++) {
      const t = (i + rnd(0.1, 0.9)) / n, y = CELL - 8 - t * (CELL - 24);
      const l = (CELL - 40) * Math.pow(1 - t, 0.5) * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.25 + t))) * rnd(0.42, 1);
      const x1 = x + l, y1 = y - l * rnd(0.12, 0.42);
      needles(ctx, x, y, x1, y1, 12, 2.6, k);
    }
  }
  stroke(ctx, x, CELL, x, 8, 5, shade(TWIG, 0.7));
  needles(ctx, x, CELL - 4, x, 8, 13, 2.4, 1.1);
}

// Pine: bursts of long needles at the ends of forked twigs, apart from each
// other for the same reason the leafy shoots are.
function paintTuft(ctx) {
  const cx = CELL / 2, bursts = [];
  for (let tries = 0; bursts.length < 15 && tries < 900; tries++) {
    const r = rnd(17, 27), x = rnd(r + 3, CELL - r - 3), y = rnd(r + 3, CELL * 0.78);
    if (Math.hypot((x - cx) / 118, (y - CELL * 0.52) / 128) > 1 || bursts.some((b) => Math.hypot(b[0] - x, b[1] - y) < (b[2] + r) * 0.86)) continue;
    bursts.push([x, y, r, rand()]);
  }
  for (const [x, y] of bursts) {
    ctx.strokeStyle = shade(TWIG, 0.75); ctx.lineWidth = 2.6; ctx.beginPath();
    ctx.moveTo(cx, CELL); ctx.quadraticCurveTo(cx + (x - cx) * 0.25, (CELL + y) / 2, x, y); ctx.stroke();
  }
  bursts.sort((a, b) => a[3] - b[3]);
  for (const [x, y, r, z] of bursts) for (let i = 0; i < 64; i++) {
    const a = rand() * TAU, l = r * rnd(0.6, 1.1), up = 0.5 + 0.5 * Math.cos(a);
    stroke(ctx, x, y, x + Math.sin(a) * l, y - Math.cos(a) * l, 2.4, shade(NEEDLE, (0.5 + 0.4 * z + 0.32 * up) * rnd(0.8, 1.15), rnd(-0.04, 0.12)));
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
  const leaves = [];
  for (let i = 0; i < 1500; i++) {
    const l = rnd(8, 14);
    leaves.push({ x: half + rand() * half, y: rand() * (CELL + 20), angle: rnd(-1.6, 1.6), length: l, width: l * 0.5, z: rand() * 0.8 });
  }
  paintLeaves(ctx, leaves); ctx.restore();
}

/** Leaves and needles of a temperate wood; desertFoliage.js has another set. */
export const WOODLAND = {
  [CELLS.spray]: (ctx) => paintSpray(ctx, { shoots: 9, fan: 1.0, leafLength: 14, gap: 7, spread: 0.85, width: 1.0, thick: 3 }),
  [CELLS.loose]: (ctx) => paintSpray(ctx, { shoots: 7, fan: 1.05, leafLength: 14, gap: 8, spread: 0.95, width: 1.0, thick: 2 }),
  [CELLS.fine]: (ctx) => paintSpray(ctx, { shoots: 11, fan: 0.92, leafLength: 10.5, gap: 5.5, spread: 1.0, width: 1.0, thick: 4 }),
  [CELLS.hanging]: (ctx) => paintSpray(ctx, { shoots: 9, fan: 0.52, leafLength: 11.5, gap: 6, spread: 0.75, width: 0.72, thick: 3 }),
  [CELLS.fan]: paintFan, [CELLS.curtain]: paintCurtain, [CELLS.solid]: paintSolid, [CELLS.tuft]: paintTuft,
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
