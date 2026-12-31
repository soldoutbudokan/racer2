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
  constructor() { this.at = []; this.turn = []; this.face = []; this.paint = []; this.number = []; this.swell = []; this.index = []; this.count = 0; }

  mesh(material) {
    const g = new THREE.BufferGeometry(), set = (name, array, size, normalized) => g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
    set('position', new Float32Array(this.at), 3); set('normal', new Int8Array(this.turn), 4, true); set('face', new Float32Array(this.face), 4);
    set('paint', new Uint8Array(this.paint), 4, true); set('number', new Float32Array(this.number), 1); set('swell', new Int8Array(this.swell), 4, true);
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

export function makeFabric(material, { square = SQUARE } = {}) {
  const squares = new Map();
  let heap = null, cos = 1, sin = 0, ox = 0, oy = 0, oz = 0, number = 0, tint = 0xffffff, dim = 0;

  /** Start a building: where the middle of its front stands, and which way that faces. `y` is the ground there. */
  function begin(x, z, yaw, id = 0, y = 0) {
    // By where its bulk stands, a little behind the front.
    const key = `${Math.floor((x - Math.sin(yaw) * 12) / square)},${Math.floor((z - Math.cos(yaw) * 12) / square)}`;
    if (!squares.has(key)) squares.set(key, new Heap());
    heap = squares.get(key); cos = Math.cos(yaw); sin = Math.sin(yaw); ox = x; oy = y; oz = z; number = id; tint = 0xffffff; dim = 0;
  }

  function vertex(x, y, z, nx, ny, nz, u, v, bay, floor, kind, colour) {
    heap.at.push(ox + cos * x + sin * z, oy + y, oz - sin * x + cos * z);
    heap.turn.push(Math.round((cos * nx + sin * nz) * 127), Math.round(ny * 127), Math.round((cos * nz - sin * nx) * 127), 0);
    heap.face.push(u, v, bay, floor); heap.paint.push(colour[0], colour[1], colour[2], kind); heap.number.push(Math.floor(number) + dim); heap.swell.push(0, 0, 0, 0);
    return heap.count++;
  }
  const quad = (a, b, c, d) => heap.index.push(a, b, c, a, c, d);

  /**
   * What was built since vertex `first` is a bar round the line a…b, r from
   * its middle to its sides: tell the shader which way it may thicken (thin.js).
   * `across` is the way its width runs if it is not round, `corner` how much
   * farther out its corners are than its sides.
   */
  function bar(first, a, b, r, { across = null, corner = 1 } = {}) {
    if (r > 0.24) return;
    const world = (x, y, z) => new THREE.Vector3(cos * x + sin * z, y, cos * z - sin * x), from = world(...a).add(new THREE.Vector3(ox, oy, oz)), line = world(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), side = across && world(...across).normalize(), out = new THREE.Vector3(), way = new THREE.Vector3();
    for (let i = first; i < heap.count; i++) {
      out.fromArray(heap.at, i * 3).sub(from); out.addScaledVector(line, -out.dot(line));
      if (side) { const s = out.dot(side); out.addScaledVector(side, -s); way.copy(out).normalize().addScaledVector(side, Math.sign(s)); } else way.copy(out).normalize().multiplyScalar(corner);
      [way.x, way.y, way.z, r * 8].forEach((v, k) => { heap.swell[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, v / 2)) * 127); });
    }
  }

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

  /** A flat roof, or with `up` false the underside of something. `y` may be a plane, (x, z) => height. */
  function lid(poly, y, look = 'roof', { colour = tint, up = true } = {}) {
    const kind = lookIndex[look], paint = rootOf(colour), first = heap.count, high = typeof y === 'function' ? y : null, way = up ? 1 : -1;
    const sx = high ? high(0, 0) - high(1, 0) : 0, sz = high ? high(0, 0) - high(0, 1) : 0, l = way / Math.hypot(sx, 1, sz);
    for (const [x, z] of poly) vertex(x, high ? high(x, z) : y, z, sx * l, l, sz * l, x, z, 3, 3, kind, paint);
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
    const at = (radius) => outline.oval(x, z, radius, radius, sides), first = heap.count, flat = Math.cos(Math.PI / sides);
    walls(at(foot), y0, y1, look, { colour, to: at(r), bay: 1, floor: y1 - y0 });
    if (cap) lid(at(r), y1, look, { colour });
    bar(first, [x, y0, z], [x, y1, z], Math.min(r, foot) * flat, { corner: 1 / flat });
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
    // Metres along its foot and up it, whatever its shape.
    u.normalize(); v.crossVectors(n, u);
    const kind = lookIndex[look], paint = rootOf(colour), on = (p) => { const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2]; return [p, x * u.x + y * u.y + z * u.z, x * v.x + y * v.y + z * v.z]; };
    for (const side of both ? [1, -1] : [1]) {
      const q = [a, b, c, d].map(on).map(([p, s, t]) => vertex(p[0], p[1], p[2], n.x * side, n.y * side, n.z * side, s, t, bay, floor, kind, paint));
      if (side > 0) quad(...q); else quad(...q.reverse());
    }
  }

  /** A bar from a to b, w wide, hanging h0 below a and h1 below b. */
  function beam(a, b, w, h0, h1 = h0, look = 'metal', { colour = tint, ends = true } = {}) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / l * w / 2, sz = (b[0] - a[0]) / l * w / 2, at = (p, side, down) => [p[0] + sx * side, p[1] - down, p[2] + sz * side], o = { colour }, first = heap.count;
    sheet(at(a, 1, h0), at(b, 1, h1), at(b, 1, 0), at(a, 1, 0), look, o); sheet(at(b, -1, h1), at(a, -1, h0), at(a, -1, 0), at(b, -1, 0), look, o);
    sheet(at(a, 1, 0), at(b, 1, 0), at(b, -1, 0), at(a, -1, 0), look, o); sheet(at(a, -1, h0), at(b, -1, h1), at(b, 1, h1), at(a, 1, h0), look, o);
    if (ends) { sheet(at(b, 1, h1), at(b, -1, h1), at(b, -1, 0), at(b, 1, 0), look, o); sheet(at(a, -1, h0), at(a, 1, h0), at(a, 1, 0), at(a, -1, 0), look, o); }
    bar(first, [a[0], a[1] - h0 / 2, a[2]], [b[0], b[1] - h1 / 2, b[2]], Math.min(w, h0, h1) / 2, { across: [sx, 0, sz] });
  }

  /**
   * A bent sheet through rows of points, each row running from left to right
   * as seen from outside and the rows going up.
   */
  function skin(rows, look = 'plaster', { colour = tint, both = false } = {}) {
    const kind = lookIndex[look], paint = rootOf(colour), n = rows.length, m = rows[0].length, u = new THREE.Vector3(), v = new THREE.Vector3(), at = (j, i) => rows[Math.max(0, Math.min(n - 1, j))][Math.max(0, Math.min(m - 1, i))];
    for (const side of both ? [1, -1] : [1]) {
      const first = heap.count; let up = 0;
      rows.forEach((row, j) => {
        let along = 0; if (j) up += Math.hypot(...[0, 1, 2].map((k) => row[0][k] - rows[j - 1][0][k]));
        row.forEach((p, i) => {
          if (i) along += Math.hypot(...[0, 1, 2].map((k) => p[k] - row[i - 1][k]));
          const a = at(j, i - 1), b = at(j, i + 1), c = at(j - 1, i), d = at(j + 1, i); u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); v.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]); u.cross(v);
          const l = u.length(); if (l > 1e-9) u.divideScalar(l * side); else u.set(0, side, 0);
          vertex(p[0], p[1], p[2], u.x, u.y, u.z, along, up, 3, 3, kind, paint);
        });
      });
      for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < m; i++) { const a = first + j * m + i, q = [a, a + 1, a + m + 1, a + m]; if (side > 0) quad(...q); else quad(...q.reverse()); }
    }
  }

  /** A pitched roof over x0…x1, its ridge along x, with boarded undersides and a board along each edge. */
  function gable(x0, z0, x1, z1, eaves, ridge, { over = 0.6, verge = 0.5, thick = 0.16, look = 'tiles', colour = tint, board = 0x8a6a4a, wall = null, wallColour = 0xffffff } = {}) {
    const mid = (z0 + z1) / 2, slope = (ridge - eaves) / ((z1 - z0) / 2), low = eaves - over * slope, a = x0 - verge, b = x1 + verge, keep = dim;
    for (const side of [1, -1]) {
      const foot = side > 0 ? z1 + over : z0 - over, turn = (q) => (side > 0 ? q : [q[1], q[0], q[3], q[2]]);
      sheet(...turn([[a, low + thick, foot], [b, low + thick, foot], [b, ridge + thick, mid], [a, ridge + thick, mid]]), look, { colour });
      dim = Math.max(keep, 0.45); sheet(...turn([[b, low, foot], [a, low, foot], [a, ridge, mid], [b, ridge, mid]]), 'boards', { colour: board }); dim = keep;
      sheet(...turn([[a, low, foot], [b, low, foot], [b, low + thick, foot], [a, low + thick, foot]]), 'plaster', { colour: board });
      for (const e of [1, -1]) { const x = e > 0 ? b : a, p = [x, low, foot], q = [x, ridge, mid], h = thick + 0.05; const c = [[...p], [...q], [q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]]]; sheet(...((e > 0) === (side > 0) ? c : [c[1], c[0], c[3], c[2]]), 'plaster', { colour: board }); }
    }
    beam([a, ridge + thick + 0.07, mid], [b, ridge + thick + 0.07, mid], 0.26, 0.1, 0.1, 'plaster', { colour, ends: true });
    // The walls that close the ends.
    if (wall) { dim = Math.max(keep, 0.25); sheet([x1, eaves, z1], [x1, eaves, z0], [x1, ridge, mid - 0.001], [x1, ridge, mid + 0.001], wall, { colour: wallColour }); sheet([x0, eaves, z0], [x0, eaves, z1], [x0, ridge, mid + 0.001], [x0, ridge, mid - 0.001], wall, { colour: wallColour }); dim = keep; }
  }

  /** A round bar from a to b, whichever way it leans; r0 thick at a and r1 at b. */
  function rod(a, b, r0, r1 = r0, look = 'metal', { colour = tint, sides = 6 } = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length() || 1; d.divideScalar(l);
    const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = new THREE.Vector3().crossVectors(d, u), kind = lookIndex[look], paint = rootOf(colour), round = sides > 4, first = heap.count, flat = Math.cos(Math.PI / sides); let last = null;
    for (let k = 0; k <= sides; k++) {
      const t = k / sides * Math.PI * 2 + Math.PI / 4, c = Math.cos(t), q = Math.sin(t), n = [u.x * c + v.x * q, u.y * c + v.y * q, u.z * c + v.z * q];
      const pair = (m) => [[a, r0, 0], [b, r1, l]].map(([p, r, along]) => vertex(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, m[0], m[1], m[2], k * r0, along, 3, 3, kind, paint));
      if (round) { const now = pair(n); if (last) quad(last[0], now[0], now[1], last[1]); last = now; }
      else if (k) { const h = (k - 0.5) / sides * Math.PI * 2 + Math.PI / 4, m = [u.x * Math.cos(h) + v.x * Math.sin(h), u.y * Math.cos(h) + v.y * Math.sin(h), u.z * Math.cos(h) + v.z * Math.sin(h)], t0 = (k - 1) / sides * Math.PI * 2 + Math.PI / 4, n0 = [u.x * Math.cos(t0) + v.x * Math.sin(t0), u.y * Math.cos(t0) + v.y * Math.sin(t0), u.z * Math.cos(t0) + v.z * Math.sin(t0)]; const at = (w, p, r, along, x) => vertex(p[0] + w[0] * r, p[1] + w[1] * r, p[2] + w[2] * r, m[0], m[1], m[2], x, along, 3, 3, kind, paint); quad(at(n0, a, r0, 0, 0), at(n, a, r0, 0, r0), at(n, b, r1, l, r0), at(n0, b, r1, l, 0)); }
    }
    bar(first, a, b, Math.min(r0, r1) * flat, { corner: 1 / flat });
  }

  /** A disc on its edge, w thick, facing along x: a wheel, a clock. */
  function disc(x, y, z, r, w, look = 'metal', { colour = tint, sides = 12 } = {}) {
    const kind = lookIndex[look], paint = rootOf(colour), ring = (k) => { const a = k / sides * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; };
    for (const e of [1, -1]) { const mid = vertex(x + e * w / 2, y, z, e, 0, 0, 0, 0, 3, 3, kind, paint), rim = []; for (let k = 0; k <= sides; k++) { const [c, q] = ring(k); rim.push(vertex(x + e * w / 2, y + q * r, z + c * r, e, 0, 0, c * r, q * r, 3, 3, kind, paint)); } for (let k = 0; k < sides; k++) heap.index.push(...(e > 0 ? [mid, rim[k + 1], rim[k]] : [mid, rim[k], rim[k + 1]])); }
    let last = null; for (let k = 0; k <= sides; k++) { const [c, q] = ring(k), pair = [1, -1].map((e) => vertex(x + e * w / 2, y + q * r, z + c * r, 0, q, c, e * w / 2, k * r * 0.5, 3, 3, kind, paint)); if (last) quad(last[0], pair[0], pair[1], last[1]); last = pair; }
  }

  function finish(parent, name) {
    let i = 0;
    for (const h of squares.values()) { if (!h.count) continue; const mesh = h.mesh(material); mesh.name = `${name}-${i++}`; parent.add(mesh); }
    squares.clear();
  }

  return { begin, walls, lid, box, post, parapet, sheet, beam, rod, skin, gable, disc, finish, set tint(hex) { tint = hex; }, get tint() { return tint; }, /** The share of the sky that is hidden from what is built next. */ set dim(share) { dim = Math.min(0.95, Math.max(0, share)); }, look: LOOKS };
}
