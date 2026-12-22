/**
 * Walls, roofs and blocks, laid down straight into a few big meshes.
 *
 * Everything solid in town shares one material (facade.js), so what stands in
 * the same part of town is one draw, whatever it is made of. A builder works
 * in the building's own frame: x along the street, z out toward it, y up, the
 * front of the plot at z 0.
 */
import * as THREE from 'three';
import { LOOKS, lookIndex } from './facade.js';

const SQUARE = 120;            // m, side of the square whose buildings are drawn together
const SHARP = Math.cos(0.72);  // corners turning more than this start a new wall

class Heap {
  constructor() { this.at = []; this.turn = []; this.face = []; this.paint = []; this.number = []; this.index = []; this.count = 0; }

  mesh(material) {
    const g = new THREE.BufferGeometry(), set = (name, array, size, normalized) => g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
    set('position', new Float32Array(this.at), 3); set('normal', new Int8Array(this.turn), 4, true); set('face', new Float32Array(this.face), 4);
    set('paint', new Uint8Array(this.paint), 4, true); set('number', new Float32Array(this.number), 1);
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

const roots = new Map();
/** A colour as the attribute holds it: the square root of its linear value. */
function rootOf(hex) {
  if (!roots.has(hex)) { const c = new THREE.Color(hex); roots.set(hex, [c.r, c.g, c.b].map((v) => Math.round(Math.sqrt(v) * 255))); }
  return roots.get(hex);
}

/** Outlines, anticlockwise from the left end of the front: [x, z]. */
export const outline = {
  rect: (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]],
  round(x0, z0, x1, z1, r, n = 6) {
    const pts = [], corner = (cx, cz, from) => { for (let i = 0; i <= n; i++) { const a = from - i / n * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
    corner(x0 + r, z1 - r, Math.PI); corner(x1 - r, z1 - r, Math.PI / 2); corner(x1 - r, z0 + r, 0); corner(x0 + r, z0 + r, -Math.PI / 2);
    return pts;
  },
  cut: (x0, z0, x1, z1, c) => [[x0, z1 - c], [x0 + c, z1], [x1 - c, z1], [x1, z1 - c], [x1, z0 + c], [x1 - c, z0], [x0 + c, z0], [x0, z0 + c]],
  notch: (x0, z0, x1, z1, c) => [[x0, z1 - c], [x0 + c, z1 - c], [x0 + c, z1], [x1 - c, z1], [x1 - c, z1 - c], [x1, z1 - c], [x1, z0 + c], [x1 - c, z0 + c], [x1 - c, z0], [x0 + c, z0], [x0 + c, z0 + c], [x0, z0 + c]],
  oval(cx, cz, rx, rz, n = 28) { const pts = []; for (let i = 0; i < n; i++) { const a = Math.PI - i / n * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]); } return pts; },
  /** A front that bows out toward the street. */
  bow(x0, z0, x1, z1, out, n = 10) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1; pts.push([x0 + (x1 - x0) * i / n, z1 + out * (1 - t * t)]); } pts.push([x1, z0], [x0, z0]); return pts; },
};

/** The same outline drawn in by d metres (out, if d is negative). */
export function inset(poly, d) {
  const n = poly.length;
  return poly.map((p, i) => {
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
    // Outward normals of the two walls that meet here: (-ez, ex).
    const nx = -u[1] / lu - v[1] / lv, nz = u[0] / lu + v[0] / lv, k = 2 / Math.max(0.5, nx * nx + nz * nz);
    return [p[0] - nx * d * k, p[1] - nz * d * k];
  });
}

export function makeFabric(material) {
  const squares = new Map();
  let heap = null, cos = 1, sin = 0, ox = 0, oz = 0, number = 0, tint = 0xffffff;

  /** Start a building: where the middle of its front stands, and which way that faces. */
  function begin(x, z, yaw, id = 0) {
    // By where its bulk stands, a little behind the front.
    const key = `${Math.floor((x - Math.sin(yaw) * 12) / SQUARE)},${Math.floor((z - Math.cos(yaw) * 12) / SQUARE)}`;
    if (!squares.has(key)) squares.set(key, new Heap());
    heap = squares.get(key); cos = Math.cos(yaw); sin = Math.sin(yaw); ox = x; oz = z; number = id; tint = 0xffffff;
  }

  function vertex(x, y, z, nx, ny, nz, u, v, bay, floor, kind, colour) {
    heap.at.push(ox + cos * x + sin * z, y, oz - sin * x + cos * z);
    heap.turn.push(Math.round((cos * nx + sin * nz) * 127), Math.round(ny * 127), Math.round((cos * nz - sin * nx) * 127), 0);
    heap.face.push(u, v, bay, floor); heap.paint.push(colour[0], colour[1], colour[2], kind); heap.number.push(number);
    return heap.count++;
  }
  const quad = (a, b, c, d) => heap.index.push(a, b, c, a, c, d);

  /**
   * Walls round an outline from y0 to y1. Bays and floors are stretched a
   * little so that whole ones fit.
   *   look   name in facade.js
   *   bay, floor   metres wanted
   *   pier   solid wall at both ends of each straight run
   *   to     outline at the top, if it differs
   *   open   leave out the wall that closes the outline
   *   only   (i) => whether the wall from corner i is built
   */
  function walls(poly, y0, y1, look, { bay = 3, floor = 3.6, pier = 0, to = null, colour = tint, end = colour, endLook = 'plaster', open = false, only = null } = {}) {
    const n = poly.length, kind = lookIndex[look], ends = lookIndex[endLook], paint = rootOf(colour), endPaint = rootOf(end), top = to ?? poly;
    const edge = (i) => { const a = poly[i], b = poly[(i + 1) % n], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1e-6; return { l, nx: -z / l, nz: x / l }; };
    const edges = poly.map((_, i) => edge(i)), high = y1 - y0, floors = Math.max(1, Math.round(high / floor)), tall = high / floors;
    const sharp = (i) => { const a = edges[(i + n - 1) % n], b = edges[i]; return a.nx * b.nx + a.nz * b.nz < SHARP; };
    // Runs of wall that turn no corner; a round building is one run.
    let start = 0; while (start < n && !sharp(start)) start++;
    const round = start === n; if (round) start = 0;
    for (let k = 0; k < n;) {
      const from = (start + k) % n; let count = 1; while (k + count < n && !sharp((from + count) % n)) count++;
      k += count;
      if ((open && from + count === n && !round && count === 1) || (only && !only(from))) continue;
      let length = 0; for (let j = 0; j < count; j++) length += edges[(from + j) % n].l;
      const inner = length - pier * 2, solidEnds = pier > 0 && inner > 0.5, long = solidEnds ? inner : length, bays = Math.max(1, Math.round(long / bay)), wide = long / bays;
      // Too narrow for a window: leave it solid.
      const holes = LOOKS[look].hole, body = LOOKS[look].mode !== 3 && wide - holes[0] - holes[1] < 0.25 ? ends : kind;
      const strip = (i, t0, t1, u0, u1, what, colour4, b, f) => {
        const e = edges[i], a = poly[i], c = poly[(i + 1) % n], a2 = top[i], c2 = top[(i + 1) % n], mixed = (p, q, t) => p + (q - p) * t;
        // Where a run turns gently its walls share their normals at the joints.
        const joint = (j) => { const p = edges[(j + n - 1) % n], q = edges[j % n], x = p.nx + q.nx, z = p.nz + q.nz, l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
        const first = count > 1 && t0 === 0 && (round || i !== from) ? joint(i) : [e.nx, e.nz], last = count > 1 && t1 === 1 && (round || (i + 1) % n !== (from + count) % n) ? joint((i + 1) % n) : [e.nx, e.nz];
        const ny = (Math.hypot(a[0] - a2[0], a[1] - a2[1]) * Math.sign((a[0] - a2[0]) * e.nx + (a[1] - a2[1]) * e.nz)) / high, s = 1 / Math.hypot(1, ny);
        const v = [
          vertex(mixed(a[0], c[0], t0), y0, mixed(a[1], c[1], t0), first[0] * s, ny * s, first[1] * s, u0, 0, b, f, what, colour4),
          vertex(mixed(a[0], c[0], t1), y0, mixed(a[1], c[1], t1), last[0] * s, ny * s, last[1] * s, u1, 0, b, f, what, colour4),
          vertex(mixed(a2[0], c2[0], t1), y1, mixed(a2[1], c2[1], t1), last[0] * s, ny * s, last[1] * s, u1, high, b, f, what, colour4),
          vertex(mixed(a2[0], c2[0], t0), y1, mixed(a2[1], c2[1], t0), first[0] * s, ny * s, first[1] * s, u0, high, b, f, what, colour4)];
        quad(...v);
      };
      if (solidEnds && count === 1) {
        const t = pier / length;
        strip(from, 0, t, -pier, 0, ends, endPaint, wide, tall); strip(from, t, 1 - t, 0, inner, body, paint, wide, tall); strip(from, 1 - t, 1, inner, inner + pier, ends, endPaint, wide, tall);
      } else {
        let u = 0;
        for (let j = 0; j < count; j++) { const i = (from + j) % n; strip(i, 0, 1, u, u + edges[i].l, body, paint, wide, tall); u += edges[i].l; }
      }
    }
  }

  /** A flat roof, or with `up` false the underside of something. */
  function lid(poly, y, look = 'roof', { colour = tint, up = true } = {}) {
    const kind = lookIndex[look], paint = rootOf(colour), first = heap.count;
    for (const [x, z] of poly) vertex(x, y, z, 0, up ? 1 : -1, 0, x, z, 3, 3, kind, paint);
    const flat = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [a, b, c] of flat) {
      const [p, q, r] = [poly[a], poly[b], poly[c]], turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if ((turn < 0) === up) heap.index.push(first + a, first + b, first + c); else heap.index.push(first + a, first + c, first + b);
    }
  }

  /** A block standing on y0. `top` and `under` close it. */
  function box(x0, y0, z0, x1, y1, z1, look = 'plaster', { colour = tint, top = look, under = false, bay = 3, floor = 3, only = null } = {}) {
    const poly = outline.rect(x0, z0, x1, z1);
    walls(poly, y0, y1, look, { colour, bay, floor, only });
    if (top) lid(poly, y1, top, { colour });
    if (under) lid(poly, y0, top || look, { colour, up: false });
  }

  function post(x, z, r, y0, y1, look = 'plaster', { colour = tint, sides = 10, foot = r, cap = false } = {}) {
    const at = (radius) => outline.oval(x, z, radius, radius, sides);
    walls(at(foot), y0, y1, look, { colour, to: at(r), bay: 1, floor: y1 - y0 });
    if (cap) lid(at(r), y1, look, { colour });
  }

  /** The wall round the edge of a roof. */
  function parapet(poly, y, high, thick = 0.35, look = 'plaster', { colour = tint, bay = 3 } = {}) {
    const inner = inset(poly, thick), n = poly.length, kind = lookIndex[look], paint = rootOf(colour);
    walls(poly, y, y + high, look, { colour, bay, floor: high });
    walls([...inner].reverse(), y, y + high, 'plaster', { colour, bay: 3, floor: high });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, v = [[poly[i], 0], [poly[j], 0], [inner[j], thick], [inner[i], thick]].map(([p, w]) => vertex(p[0], y + high, p[1], 0, 1, 0, p[0] + w * 0, p[1], 3, 3, kind, paint));
      quad(...v);
    }
  }

  /** Any quad, given its corners anticlockwise from the lower left as seen from outside. */
  function sheet(a, b, c, d, look = 'plaster', { colour = tint, bay = 3, floor = 3, both = false } = {}) {
    const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), n = new THREE.Vector3().crossVectors(u, v).normalize();
    const wide = u.length(), high = v.length(), kind = lookIndex[look], paint = rootOf(colour);
    for (const side of both ? [1, -1] : [1]) {
      const q = [[a, 0, 0], [b, wide, 0], [c, wide, high], [d, 0, high]].map(([p, s, t]) => vertex(p[0], p[1], p[2], n.x * side, n.y * side, n.z * side, s, t, bay, floor, kind, paint));
      if (side > 0) quad(...q); else quad(...q.reverse());
    }
  }

  function finish(parent, name) {
    let i = 0;
    for (const h of squares.values()) { if (!h.count) continue; const mesh = h.mesh(material); mesh.name = `${name}-${i++}`; parent.add(mesh); }
    squares.clear();
  }

  return { begin, walls, lid, box, post, parapet, sheet, finish, set tint(hex) { tint = hex; }, get tint() { return tint; }, look: LOOKS };
}
