/**
 * Desert paint for the foliage atlas (foliageAtlas.js): the same eight cells,
 * filled with what grows on sand. Each is a sprig with its foot at the middle
 * of the bottom edge.
 *
 *   spray    sage: pale leaves at the tips of bare grey twigs
 *   loose    creosote: thin arching stems, small leaves, mostly gaps
 *   fine     bunch grass gone to straw
 *   hanging  rabbitbrush: green broom stems
 *   fan      juniper: dark scaly foliage
 *   curtain  dead brush
 *   solid    left half the skin of a saguaro, right half a mat of sage
 *   tuft     prickly pear
 */
import { rand } from '../rng.js';
import { CELL, CELLS, GUTTER, shade, stroke } from './foliageAtlas.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + rand() * (b - a);
const SAGE = [134, 142, 118], OLIVE = [104, 108, 62], STRAW = [188, 175, 138], BROOM = [146, 143, 104], JUNIPER = [84, 96, 62], WOOD = [122, 108, 92], SKIN = [128, 134, 82], PAD = [138, 152, 108];

function blade(ctx, x, y, angle, length, width, style) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = style;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(width, -length * 0.55, 0, -length); ctx.quadraticCurveTo(-width, -length * 0.55, 0, 0); ctx.fill(); ctx.restore();
}

// Stems out of one root, each an arc given by its points. `visit(x, y, dir, t)`
// runs along it.
function stems(ctx, count, fan, long, { thick = 2.2, colour = WOOD, bow = 0.5 }, visit) {
  for (let i = 0; i < count; i++) {
    const a = ((i + rnd(0.15, 0.85)) / count * 2 - 1) * fan, l = CELL * rnd(...long) * (1 - 0.16 * Math.abs(a)), n = 22, bend = Math.sign(a) * rnd(0.2, 1) * bow, k = rnd(0.55, 1);
    let x = CELL / 2 + a * 7, y = CELL - 1, dir = a * 0.72;
    for (let s = 0; s < n; s++) {
      const t = s / n, x1 = x + Math.sin(dir) * l / n, y1 = y - Math.cos(dir) * l / n;
      if (x1 < 5 || x1 > CELL - 5 || y1 < 6) break;
      stroke(ctx, x, y, x1, y1, thick * (1 - 0.72 * t), shade(colour, k));
      visit?.(x1, y1, dir, t, k); x = x1; y = y1; dir += bend / n + rnd(-0.06, 0.06);
    }
  }
}

const inside = (x, y) => x > 7 && x < CELL - 7 && y > 7;
function leaves(ctx, x, y, dir, count, spread, length, width, colour, k) {
  for (let i = 0; i < count; i++) {
    const a = dir + rnd(-spread, spread), l = length * rnd(0.7, 1.25), px = x + rnd(-2, 2), py = y + rnd(-2, 2);
    if (inside(px + Math.sin(a) * l, py - Math.cos(a) * l)) blade(ctx, px, py, a, l, width, shade(colour, k * rnd(0.72, 1.2), rnd(-0.05, 0.07)));
  }
}

function sage(ctx) {
  for (const [count, k] of [[7, 0.6], [9, 0.86], [8, 1.08]]) stems(ctx, count, 0.95, [0.62, 0.97], { thick: 2.8, bow: 0.35 }, (x, y, dir, t, s) => {
    if (t > 0.34) leaves(ctx, x, y, dir, 3, 0.95, 13, 3.1, SAGE, k * (0.62 + 0.5 * t) * (0.85 + 0.2 * s));
    if (t > 0.4 && rand() < 0.3) for (let j = 0; j < 4; j++) leaves(ctx, x + Math.sin(dir + 0.8) * j * 4, y - Math.cos(dir + 0.8) * j * 4, dir + 0.6, 3, 0.9, 11, 2.8, SAGE, k * (0.7 + 0.42 * t));
  });
}

function creosote(ctx) {
  for (const [count, k] of [[6, 0.62], [7, 1]]) stems(ctx, count, 0.92, [0.72, 0.99], { thick: 2.3, bow: 0.55, colour: [96, 84, 70] }, (x, y, dir, t) => {
    if (t < 0.3 || rand() < 0.32) return;
    const a = dir + (rand() < 0.5 ? -1 : 1) * rnd(0.5, 1.1), l = rnd(9, 26) * (1.1 - t * 0.6);
    for (let j = 0; j < l; j += 5) {
      const px = x + Math.sin(a) * j, py = y - Math.cos(a) * j;
      if (!inside(px, py)) break;
      stroke(ctx, px, py, px + Math.sin(a) * 5, py - Math.cos(a) * 5, 1.1, shade([96, 84, 70], 0.8));
      leaves(ctx, px, py, a, 2, 1.2, 9, 2.7, OLIVE, k * rnd(0.72, 1.16));
    }
  });
}

function grass(ctx, colour, count, fan, heads) {
  for (let i = 0; i < count; i++) {
    const a = rnd(-1, 1), l = CELL * rnd(0.5, 0.98) * (1 - 0.18 * a * a), x0 = CELL / 2 + a * 12, bend = a * fan * CELL * rnd(0.25, 0.62), k = 0.5 + 0.62 * i / count + rnd(-0.08, 0.08);
    const x1 = Math.max(8, Math.min(CELL - 8, x0 + bend)), y1 = Math.max(8, CELL - l);
    ctx.strokeStyle = shade(colour, k, rnd(-0.04, 0.06)); ctx.lineWidth = rnd(1.5, 2.7); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, CELL); ctx.quadraticCurveTo(x0 + bend * 0.16, CELL - l * 0.62, x1, y1); ctx.stroke();
    if (rand() < heads) blade(ctx, x1, y1 + 12, Math.atan2(bend, l) * 1.5, 19, 2.6, shade(colour, k * 1.1));
  }
}

function juniper(ctx) {
  const tufts = Array.from({ length: 74 }, () => { const a = rnd(-1, 1), r = Math.sqrt(rand()); return { x: CELL / 2 + a * r * CELL * 0.45, y: CELL * 0.5 - Math.cos(a * 1.3) * r * CELL * 0.42 + rnd(0, CELL * 0.42), z: rand() }; }).filter((t) => t.y < CELL - 20).sort((p, q) => p.z - q.z);
  for (const t of tufts) if (rand() < 0.4) stroke(ctx, CELL / 2, CELL, t.x, t.y, 1.8, shade(WOOD, 0.55));
  // Cords of scale leaves, all but alike, that fork as they go out: ragged at
  // the edge, never a round tuft.
  for (const t of tufts) for (let i = 0; i < 13; i++) {
    const a = (t.x - CELL / 2) / CELL * 1.7 + rnd(-0.75, 0.75), l = rnd(11, 25), px = t.x + rnd(-9, 9), py = t.y + rnd(-7, 9), k = (0.44 + 0.74 * t.z) * rnd(0.74, 1.2), warm = rnd(-0.05, 0.1);
    const at = (s, off = 0) => [px + Math.sin(a + off) * l * s, py - Math.cos(a + off) * l * s];
    if (!inside(...at(1)) || !inside(...at(1, 0.5)) || !inside(...at(1, -0.5))) continue;
    stroke(ctx, px, py, ...at(1), 2.3, shade(JUNIPER, k, warm));
    for (const off of [-0.5, 0.5]) stroke(ctx, ...at(0.35), ...at(rnd(0.7, 0.95), off), 1.9, shade(JUNIPER, k * rnd(0.86, 1.14), warm));
  }
}

function deadwood(ctx) {
  const twig = (x, y, dir, l, w, k) => {
    for (let s = 0; s < 6; s++) {
      const x1 = x + Math.sin(dir) * l / 6, y1 = y - Math.cos(dir) * l / 6;
      if (!inside(x1, y1)) return;
      stroke(ctx, x, y, x1, y1, w * (1 - s * 0.09), shade(WOOD, k * rnd(0.86, 1.12))); x = x1; y = y1; dir += rnd(-0.16, 0.16);
      if (l > 16 && s > 1 && rand() < 0.72) twig(x, y, dir + (rand() < 0.5 ? -1 : 1) * rnd(0.4, 0.95), l * rnd(0.36, 0.6), w * 0.62, k);
    }
  };
  for (let i = 0; i < 15; i++) twig(CELL / 2 + rnd(-6, 6), CELL - 1, rnd(-1.05, 1.05), CELL * rnd(0.55, 0.9), rnd(2.4, 3.6), 0.55 + 0.045 * i);
}

function pear(ctx) {
  const pad = (x, y, dir, l, k, depth) => {
    const w = l * rnd(0.34, 0.42), cx = x + Math.sin(dir) * l / 2, cy = y - Math.cos(dir) * l / 2;
    if (cx - w < 8 || cx + w > CELL - 8 || cy - l / 2 < 8) return;
    if (depth) for (let i = 0, n = 1 + Math.floor(rand() * 2.4); i < n; i++) { const a = dir + rnd(-1.05, 1.05); pad(cx + Math.sin(a) * l * 0.4, cy - Math.cos(a) * l * 0.4, a * 0.8, l * rnd(0.72, 0.96), k * rnd(0.86, 1.16), depth - 1); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(dir);
    ctx.fillStyle = shade(PAD, k * 0.7); ctx.beginPath(); ctx.ellipse(0, 0, w, l / 2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(PAD, k); ctx.beginPath(); ctx.ellipse(-w * 0.07, -l * 0.02, w * 0.88, l * 0.455, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 0.86; ctx.fillStyle = shade([214, 200, 152], k); ctx.fillRect(Math.cos(a) * r * w - 1.1, Math.sin(a) * r * l / 2 - 1.1, 2.2, 2.2); }
    ctx.restore();
  };
  for (const [x, a, k] of [[-62, -0.55, 0.72], [66, 0.5, 0.78], [-22, -0.16, 0.9], [30, 0.2, 1.02]]) pad(CELL / 2 + x, CELL + 4, a, rnd(74, 90), k, 2);
}

function solid(ctx) {
  const half = CELL / 2, inner = half - 2 * GUTTER;
  ctx.beginPath(); ctx.rect(GUTTER, GUTTER, CELL - 2 * GUTTER, CELL - 2 * GUTTER); ctx.clip();
  // One rib of the saguaro: crest down the middle, a groove at either edge.
  const skin = ctx.createLinearGradient(GUTTER, 0, GUTTER + inner, 0);
  for (const [t, k] of [[0, 0.56], [0.2, 0.8], [0.5, 1.08], [0.8, 0.8], [1, 0.56]]) skin.addColorStop(t, shade(SKIN, k));
  ctx.fillStyle = skin; ctx.fillRect(0, 0, half, CELL);
  for (let i = 0; i < 260; i++) { ctx.fillStyle = shade(SKIN, rnd(0.6, 1.2), rnd(-0.1, 0.12)); ctx.globalAlpha = 0.22; ctx.fillRect(rnd(0, half), rnd(0, CELL), rnd(2, 14), rnd(1, 4)); }
  ctx.globalAlpha = 1;
  // Spines, in stars down the crest.
  for (let y = 4; y < CELL; y += 7) for (let i = 0; i < 9; i++) { const a = rnd(0, TAU), x = half / 2 + rnd(-4, 4); stroke(ctx, x, y, x + Math.cos(a) * rnd(8, 25), y + Math.sin(a) * rnd(2, 5), 1.2, shade([216, 204, 168], rnd(0.62, 1.05))); }
  ctx.save(); ctx.beginPath(); ctx.rect(half, 0, half, CELL); ctx.clip();
  ctx.fillStyle = shade(WOOD, 0.36); ctx.fillRect(half, 0, half, CELL);
  for (let i = 0; i < 1500; i++) blade(ctx, half + rand() * half, rand() * (CELL + 16), rnd(-1.4, 1.4), rnd(8, 15), 3, shade(i % 5 ? SAGE : WOOD, 0.3 + 0.55 * i / 1500));
  ctx.restore();
}

export const DESERT = {
  [CELLS.spray]: sage, [CELLS.loose]: creosote, [CELLS.fine]: (ctx) => grass(ctx, STRAW, 120, 0.95, 0.4), [CELLS.hanging]: (ctx) => grass(ctx, BROOM, 150, 0.8, 0.12),
  [CELLS.fan]: juniper, [CELLS.curtain]: deadwood, [CELLS.solid]: solid, [CELLS.tuft]: pear,
};
