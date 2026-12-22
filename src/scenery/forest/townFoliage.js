/**
 * Town paint for the foliage atlas (foliageAtlas.js): the broadleaf sprays of
 * the woodland set, and what is planted for show beside a warm harbour.
 *
 *   fan      a palm frond from above: a rib with a comb of long leaflets
 *   curtain  the same from the side, leaflets hanging off the rib
 *   tuft     bougainvillea: arching shoots, more bracts than leaves
 *   hanging  no leaves at all: the palm's trunk, ringed where each frond fell
 */
import { rand } from '../rng.js';
import { CELL, CELLS, GUTTER, shade, stroke, WOODLAND } from './foliageAtlas.js';

const rnd = (a, b) => a + rand() * (b - a);
const PALM = [104, 124, 66], RIB = [150, 152, 92], BRACT = [184, 66, 116], LEAF = [92, 116, 62];

function leaflet(ctx, x, y, angle, length, width, style) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = style;
  ctx.beginPath(); ctx.moveTo(-width * 0.35, 0); ctx.quadraticCurveTo(-width * 0.62, -length * 0.5, 0, -length); ctx.quadraticCurveTo(width * 0.62, -length * 0.5, width * 0.35, 0); ctx.fill(); ctx.restore();
}

function frond(ctx) {
  const cx = CELL / 2, n = 40;
  for (const [k, off] of [[0.62, 0.5], [1, 0]]) for (let i = 0; i < n; i++) {
    const t = (i + off) / n, y = CELL - 14 - t * (CELL - 40);
    for (const side of [-1, 1]) {
      const reach = (CELL / 2 - 7) * Math.pow(Math.sin(Math.PI * (0.2 + 0.74 * t)), 0.55) * rnd(0.84, 1), a = 0.98 - 0.62 * t + rnd(-0.07, 0.07);
      leaflet(ctx, cx, y, side * a, Math.min(reach / Math.sin(a), y - 4), 5.2, shade(PALM, k * rnd(0.78, 1.14), rnd(-0.04, 0.1)));
    }
  }
  stroke(ctx, cx, CELL, cx, 20, 4.6, shade(RIB, 0.9));
}

// The rib runs up the left of the cell; "down" is to the right of it.
function hangingFrond(ctx) {
  const x = 14, n = 46;
  for (const [k, off] of [[0.58, 0.5], [0.96, 0]]) for (let i = 0; i < n; i++) {
    const t = (i + off) / n, y = CELL - 8 - t * (CELL - 34), l = (CELL - 40) * Math.pow(Math.sin(Math.PI * (0.18 + 0.76 * t)), 0.6) * rnd(0.72, 1);
    leaflet(ctx, x, y, 1.32 - 0.45 * t + rnd(-0.12, 0.08), l, 5.4, shade(PALM, k * rnd(0.76, 1.12), rnd(-0.04, 0.1)));
  }
  stroke(ctx, x, CELL, x, 10, 5, shade(RIB, 0.85));
}

function bougainvillea(ctx) {
  const shoots = Array.from({ length: 11 }, (_, i) => ({ a: ((i + rnd(0.2, 0.8)) / 11 * 2 - 1) * 1.15, l: CELL * rnd(0.6, 0.98), k: rnd(0.62, 1.05) })).sort((p, q) => p.k - q.k);
  for (const { a, l, k } of shoots) {
    let x = CELL / 2, y = CELL - 1, dir = a * 0.55; const steps = 20, bend = a * 0.8 / steps;
    for (let s = 0; s < steps; s++) {
      const t = s / steps, x1 = x + Math.sin(dir) * l / steps, y1 = y - Math.cos(dir) * l / steps;
      if (x1 < 14 || x1 > CELL - 14 || y1 < 14) break;
      stroke(ctx, x, y, x1, y1, 2.6 * (1 - 0.7 * t), shade([104, 88, 62], k)); x = x1; y = y1; dir += bend + rnd(-0.05, 0.05);
      for (let j = 0; j < 4; j++) {
        const flower = rand() < 0.1 + 0.7 * t, r = rnd(6, 11), q = dir + rnd(-1.5, 1.5), px = x + rnd(-10, 10), py = y + rnd(-9, 9), colour = shade(flower ? BRACT : LEAF, k * rnd(0.72, 1.2), flower ? rnd(-0.05, 0.08) : rnd(-0.04, 0.1));
        if (px < 12 || px > CELL - 12 || py < 12) continue;
        ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(px, py, r * 0.55, r, q, 0, 7); ctx.fill();
      }
    }
  }
}

function column(ctx) {
  const PALE = [150, 145, 133], lo = GUTTER, hi = CELL - GUTTER;
  ctx.beginPath(); ctx.rect(lo, lo, hi - lo, hi - lo); ctx.clip();
  ctx.fillStyle = shade(PALE, 1); ctx.fillRect(lo, lo, hi - lo, hi - lo);
  // Damp and lichen in long soft patches, then fine checks along the grain.
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = shade(PALE, rnd(0.72, 1.16), rnd(-0.03, 0.05)); ctx.globalAlpha = rnd(0.1, 0.26);
    ctx.beginPath(); ctx.ellipse(rnd(lo, hi), rnd(lo, hi), rnd(5, 18), rnd(16, 60), rnd(-0.06, 0.06), 0, 7); ctx.fill();
  }
  for (let i = 0; i < 330; i++) { ctx.globalAlpha = rnd(0.12, 0.4); const x = rnd(lo, hi), y = rnd(lo, hi); stroke(ctx, x, y, x + rnd(-1, 1), y + rnd(4, 17), rnd(0.7, 1.7), shade(PALE, rnd(0.5, 1.2))); }
  // The rings: a dark step with a pale lip above it, never quite level.
  for (let y = lo + 5; y < hi; y += rnd(11, 20)) {
    const wave = Array.from({ length: 13 }, () => rnd(-1.6, 1.6)), deep = rnd(0.3, 0.62);
    for (const [off, k, wide, how] of [[-2.2, 1.2, 1.8, 0.5], [0, 0.5, 2.1, 1]]) {
      ctx.globalAlpha = deep * how; ctx.strokeStyle = shade(PALE, k); ctx.lineWidth = wide;
      ctx.beginPath(); wave.forEach((w, i) => ctx[i ? 'lineTo' : 'moveTo'](lo + i / 12 * (hi - lo), y + off + w)); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export const TOWN = { ...WOODLAND, [CELLS.hanging]: column, [CELLS.fan]: frond, [CELLS.curtain]: hangingFrond, [CELLS.tuft]: bougainvillea };
