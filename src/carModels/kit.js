import * as THREE from 'three';
import { Mould } from './clay.js';

/** What a part is made of: colour (linear), roughness, metalness. */
const finish = (hex, rough, metal = 0) => ({ color: new THREE.Color(hex).toArray(), surface: [rough, metal] });
export const FINISH = {
  carbon: finish(0x26282d, 0.56, 0.05), satin: finish(0x25272b, 0.70), black: finish(0x1c1d20, 0.58), hole: finish(0x050506, 1), slat: finish(0x17181b, 0.88), rubber: finish(0x141415, 0.9),
  steel: finish(0xa9adb2, 0.32, 1), dark: finish(0x3b3e43, 0.45, 0.9), alloy: finish(0xc3c7cc, 0.28, 1), gold: finish(0xb88a3c, 0.32, 1),
  red: finish(0xb5161b, 0.42, 0.3), white: finish(0xe8e8e4, 0.5), cloth: finish(0x24262b, 0.95), seat: finish(0x54585f, 0.9), cage: finish(0x6d7177, 0.55, 0.2), skin: finish(0x2b2420, 0.8),
  tan: finish(0x6b4a30, 0.8), chrome: finish(0xe6e9ec, 0.08, 1), yellow: finish(0xe3b71d, 0.45), mirror: finish(0x4e5963, 0.05, 1), visor: finish(0x0a0c10, 0.12, 0.3),
};

/** The same for bars `mm` thick across an opening: they fade into it where they are thinner than a pixel (lacquer.js), or they would glitter. */
export const fine = (look, mm) => ({ ...look, surface: [look.surface[0], look.surface[1] + 2 * mm] });

/** A sheet punched with six-sided holes `mm` apart, drawn by the material: it lies flat across what it covers. */
export const mesh = (look, mm) => ({ ...look, surface: [look.surface[0], -mm] });

const THIN = 0.03, NONE = [0, 0, 0, 0];      // m: half as thick as this, a part may need swelling (scenery/thin.js)
const sign = (v) => (Math.abs(v) < 1e-6 ? 0 : Math.sign(v));

/** Bolt-on parts for one car, all drawn in one call. Pass `both` to add the mirror image too. */
export class Kit extends Mould {
  constructor(extras = { color: 3, surface: 2 }, { swells = true } = {}) { super(extras); if (swells) this.swell = []; }

  /**
   * `out`: the way from the middle of a thin part to this corner, and half how
   * thick it is there. Below zero, the part is kept however far off it is.
   */
  corner(p, n, look, out = NONE) {
    this.swell?.push(...out);
    return super.corner(p, n, look);
  }

  geometry() {
    const g = super.geometry();
    if (this.swell) g.setAttribute('swell', new THREE.BufferAttribute(Int8Array.from(this.swell, (v, i) => Math.round(Math.max(-1, Math.min(1, i % 4 === 3 ? v / 0.0635 : v / Math.SQRT2)) * 127)), 4, true));
    return g;
  }

  /** `out(i)` is that way for corner i of the geometry, before it is turned. */
  add(geometry, look, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], both = false } = {}, out = null) {
    const spun = new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), way = new THREE.Vector3();
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale));
    const pos = geometry.getAttribute('position'), nor = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv'), turned = new THREE.Matrix3().getNormalMatrix(matrix);
    const p = new THREE.Vector3(), n = new THREE.Vector3(), index = geometry.index?.array ?? Array.from({ length: pos.count }, (_, i) => i);
    for (const side of both ? [1, -1] : [1]) {
      const start = this.count;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(matrix); n.fromBufferAttribute(nor, i).applyMatrix3(turned).normalize();
        const o = out?.(i); if (o) way.set(o[0], o[1], o[2]).applyQuaternion(spun);
        this.corner([p.x * side, p.y, p.z], [n.x * side, n.y, n.z], typeof look === 'function' ? look(uv ? [uv.getX(i), uv.getY(i)] : [0, 0], p, side) : look, o ? [way.x * side, way.y, way.z, o[3]] : undefined);
      }
      for (let i = 0; i < index.length; i += 3) this.index.push(start + index[i], start + index[i + (side > 0 ? 1 : 2)], start + index[i + (side > 0 ? 2 : 1)]);
    }
    geometry.dispose();
    return this;
  }

  box(size, look, where) {
    const g = new THREE.BoxGeometry(...size), pos = g.getAttribute('position'), r = Math.min(...size) / 2, thin = size.map((v) => v / 2 < THIN), bar = thin.filter(Boolean).length > 1;
    return this.add(g, look, where, r < THIN ? (i) => [...thin.map((t, k) => (t ? sign(pos.getComponent(i, k)) : 0)), bar ? r : -r] : null);
  }
  rod(radius, length, look, where, sides = 12) {
    const g = new THREE.CylinderGeometry(radius, radius, length, sides), pos = g.getAttribute('position');
    return this.add(g, look, where, radius < THIN ? (i) => [pos.getX(i) / radius, 0, pos.getZ(i) / radius, radius] : null);
  }
  ball(radius, look, where, detail = 14) { return this.add(new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.7)), look, where); }

  /** A shape turned about z from a line of [radius, z]; `look(j)` may differ along it. */
  lathe(line, look, where, sides = 20) {
    const g = new THREE.LatheGeometry(line.map(([r, z]) => new THREE.Vector2(r, z)), sides).rotateX(Math.PI / 2), m = line.length;
    let k = 0;
    // Its corners run round, then along: uv.y tells how far along.
    return this.add(g, typeof look === 'function' ? ([, v]) => { k = Math.round(v * (m - 1)); return look(k); } : look, where);
  }

  /**
   * A rounded box: between a ball (`square` 1) and a brick (0.2). `at` and the
   * rest as for add().
   */
  pebble(size, square, look, where, detail = 16) {
    const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)), pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < pos.count; i++) {
      const v = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      pos.setXYZ(i, ...v.map((c, k) => pow(c, square) * size[k])); nor.setXYZ(i, ...v.map((c, k) => pow(c, 2 - square) / size[k]));
    }
    return this.add(g, look, where);
  }

  /** A round bar along a smooth line through points. `flat` squashes it into a strut. */
  tube(points, radius, look, { both = false, sides = 8, steps = 0, closed = false, straight = false } = {}) {
    const v = points.map((q) => new THREE.Vector3(...q));
    let path;
    if (straight) { path = new THREE.CurvePath(); for (let i = 1; i < v.length; i++) path.add(new THREE.LineCurve3(v[i - 1], v[i])); } else path = new THREE.CatmullRomCurve3(v, closed, 'centripetal');
    const g = new THREE.TubeGeometry(path, steps || (v.length - 1) * (straight ? 1 : 6), radius, sides, closed), nor = g.getAttribute('normal');
    return this.add(g, look, { both }, radius < THIN ? (i) => [nor.getX(i), nor.getY(i), nor.getZ(i), radius] : null);
  }

  /** A streamlined strut from a to b, `chord` metres deep front to back. */
  strut(a, b, chord, thick, look, { both = false, sides = 8 } = {}) {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), long = d.length(), y = d.clone().normalize(), z = new THREE.Vector3(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = y.clone().cross(z);
    const g = new THREE.CylinderGeometry(0.5, 0.5, long, sides, 1, true).scale(thick, 1, chord);
    const across = Array.from({ length: g.getAttribute('position').count }, (_, i) => g.getAttribute('position').getX(i) / thick * 2);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
    return this.add(g, look, { both }, (i) => [x.x * across[i], x.y * across[i], x.z * across[i], thick / 2]);
  }

  /**
   * A flat plate cut to an outline. `lay(u, v, w)` puts the outline's (u, v)
   * and the thickness w in space. Its rim is about a pixel wide, so it has the
   * colour of the face beside it: any other would show as a row of dots.
   */
  plate(path, thick, lay, look, { both = false, edge = look } = {}) {
    const shape = new THREE.Shape(path.map(([u, v]) => new THREE.Vector2(u, v))), flat = new THREE.ShapeGeometry(shape), pos = flat.getAttribute('position'), tris = flat.index.array;
    const o = new THREE.Vector3(...lay(0, 0, 0)), axis = new THREE.Vector3(...lay(0, 0, 1)).sub(o).normalize();
    const a = new THREE.Vector3(...lay(1, 0, 0)).sub(o), b = new THREE.Vector3(...lay(0, 1, 0)).sub(o), right = a.clone().cross(b).dot(axis) > 0;
    const extra = (l, u, v, side) => (typeof l === 'function' ? l(u, v, side) : l);
    for (const side of both ? [1, -1] : [1]) {
      const on = (p) => [p[0] * side, p[1], p[2]];
      for (const w of [1, -1]) {
        const start = this.count, n = [axis.x * w * side, axis.y * w, axis.z * w];
        for (let i = 0; i < pos.count; i++) this.corner(on(lay(pos.getX(i), pos.getY(i), w * thick / 2)), n, extra(look, pos.getX(i), pos.getY(i), w * side), [...n, -thick / 2]);
        const same = (w > 0) === right === (side > 0);
        for (let i = 0; i < tris.length; i += 3) this.index.push(start + tris[i], start + tris[i + (same ? 1 : 2)], start + tris[i + (same ? 2 : 1)]);
      }
    }
    const turn = THREE.ShapeUtils.isClockWise(path.map(([u, v]) => new THREE.Vector2(u, v))) !== right;
    this.band(path.map(([u, v]) => (turn ? [lay(u, v, -thick / 2), lay(u, v, thick / 2)] : [lay(u, v, thick / 2), lay(u, v, -thick / 2)])), typeof edge === 'function' ? (i) => edge(...path[i], 1) : edge, { closed: true, both, outOf: () => (turn ? [-1, 1] : [1, -1]).map((w) => [axis.x * w, axis.y * w, axis.z * w, -thick / 2]) });
    flat.dispose();
    return this;
  }

  /**
   * A wing section run through stations [{ at: [x, y, z], chord, pitch, thick, camber }],
   * leading edge at `at`, chord pointing back, pitch in degrees nose down.
   * `caps` closes its ends, where no plate stands in front of them.
   */
  foil(stations, look, { both = false, points = 9, caps = false } = {}) {
    const section = [];
    for (let i = 0; i <= points * 2; i++) {
      const upper = i <= points, t = upper ? 1 - i / points : (i - points) / points, c = (1 - Math.cos(t * Math.PI)) / 2;
      const half = 2.9 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
      section.push([c, upper ? half : -half, 4 * c * (1 - c), (upper ? 0.0025 : -0.0025) * c]);
    }
    // Its back edge is cut square, five millimetres thick. Were it sharp, the
    // two faces would lie so close there that far away they show through each
    // other in a row of teeth.
    section.push([...section[0]]);
    const rings = stations.map(({ at, chord, pitch = 0, thick = 0.12, camber = 0.05 }) => {
      const a = pitch * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
      return section.map(([c, h, m, cut]) => { const back = c * chord, up = (h * thick - m * camber) * chord + cut; return [at[0], at[1] + up * cos + back * sin, at[2] - back * cos + up * sin]; });
    });
    // Seen from behind it stands as high as its thickness and its lean: far off
    // it's stretched about its middle.
    const outs = rings.map((ring) => { const ys = ring.map((p) => p[1]), low = Math.min(...ys), r = (Math.max(...ys) - low) / 2; return ring.map((p) => [0, (p[1] - low) / r - 1, 0, -r]); });
    for (const side of both ? [1, -1] : [1]) {
      const start = this.count, m = section.length;
      rings.forEach((ring, r) => ring.forEach((p, i) => {
        const a = ring[Math.max(i - 1, 0)], b = ring[Math.min(i + 1, m - 1)], n = [0, b[2] - a[2], -(b[1] - a[1])], l = Math.hypot(n[1], n[2]) || 1;
        this.corner([p[0] * side, p[1], p[2]], [0, n[1] / l, n[2] / l], typeof look === 'function' ? look(r / (rings.length - 1), section[i][0], i <= points, side) : look, outs[r][i]);
      }));
      const forward = (stations.at(-1).at[0] > stations[0].at[0]) === (side > 0);
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < m - 1; i++) {
        const a = start + r * m + i, b = a + 1, c = a + m, d = c + 1;
        if (forward) this.index.push(a, b, c, b, d, c); else this.index.push(a, c, b, b, c, d);
      }
      if (caps) for (const [r, way] of [[0, -1], [rings.length - 1, 1]]) {
        // The section is a closed line, trailing edge to trailing edge.
        const first = this.count, out = forward === (way > 0) ? 1 : -1, l = typeof look === 'function' ? look(r / (rings.length - 1), 0.5, false, side) : look;
        rings[r].forEach((p, i) => this.corner([p[0] * side, p[1], p[2]], [out, 0, 0], l, outs[r][i]));
        for (let i = 1; i < m - 2; i++) { const [j, k] = way > 0 === forward ? [i, i + 1] : [i + 1, i]; this.index.push(first, first + j, first + k); }
      }
    }
    return this;
  }
}
