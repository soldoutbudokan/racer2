/**
 * What is fixed to the long walls: each hall's name in metal letters, and on
 * the plain stretches rainwater pipes, wall lamps and steel doors, so that a
 * wall two hundred metres long has something of a person's size on it.
 */
import * as THREE from 'three';
import { makeRandom } from '../rng.js';
import { ID } from './masses.js';

// Name, height of the letters' foot, and the letters' own height, in metres.
const HALLS = [[ID.food, 'FOOD BUILDING', 5.1, 1.5], [ID.horse, 'HORSE PALACE', 10.3, 1.3], [ID.living, 'BETTER LIVING CENTRE', 6.6, 1.7], [ID.queen, 'QUEEN ELIZABETH BUILDING', 6.4, 1.3], [ID.coliseum, 'COLISEUM', 5.6, 1.4]];
const ROW = 128, WIDE = 2048;

export function nameHalls(group, f, plan) {
  const canvas = document.createElement('canvas'); canvas.width = WIDE; canvas.height = ROW * HALLS.length; const c = canvas.getContext('2d'); c.textBaseline = 'middle'; c.textAlign = 'left';
  const position = [], normal = [], uv = [], index = [], r = makeRandom('hall walls');
  HALLS.forEach(([id, name, foot, tall], row) => {
    c.font = '600 104px "Helvetica Neue", Arial, "Liberation Sans", sans-serif'; c.letterSpacing = '14px'; const y = (row + 0.5) * ROW, long = Math.min(WIDE - 24, c.measureText(name).width);
    // Letters stand off the wall: the shade they throw on it, then the metal.
    c.fillStyle = 'rgba(24,22,18,0.42)'; c.fillText(name, 15, y + 8, WIDE - 24); c.fillStyle = '#26343c'; c.fillText(name, 10, y, WIDE - 24);
    const main = plan.masses.filter((m) => m.home === id || m.id === id).sort((a, b) => b.at.w * b.at.d - a.at.w * a.at.d)[0]; if (!main) return;
    const walls = main.poly.map((a, i) => { const b = main.poly[(i + 1) % main.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (plan.built(mid[0] + nx * 3, mid[1] + nz * 3)) { nx = -nx; nz = -nz; } return { a, b, l, mid, nx, nz, road: plan.near(mid[0] + nx * 3, mid[1] + nz * 3), shut: plan.built(mid[0] + nx * 4, mid[1] + nz * 4) }; }).filter((w) => !w.shut && w.l > 18 && w.road < 60);
    const size = tall * ROW / 104, wide = long / ROW * size;
    for (const w of walls.filter((o) => o.l > wide + 4).sort((a, b) => a.road - b.road).slice(0, 2)) {
      // Read from outside the wall runs to the right of its outward normal.
      const ux = w.nz, uz = -w.nx, out = 0.95, o = position.length / 3, at = (e, y0) => [w.mid[0] + ux * e * wide / 2 + w.nx * out, y0, w.mid[1] + uz * e * wide / 2 + w.nz * out];
      position.push(...at(-1, foot), ...at(1, foot), ...at(1, foot + size), ...at(-1, foot + size)); for (let k = 0; k < 4; k++) normal.push(w.nx, 0, w.nz);
      const u1 = (10 + long) / WIDE, v0 = 1 - (row + 1) / HALLS.length, v1 = 1 - row / HALLS.length; uv.push(0, v0, u1, v0, u1, v1, 0, v1); index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    for (const w of walls) {
      const yaw = Math.atan2(w.nx, w.nz); f.begin(w.mid[0], w.mid[1], yaw, +id % 4000);
      for (let x = -w.l / 2 + 3; x < w.l / 2 - 2; x += 9 + r() * 5) {
        f.box(x - 0.07, 0.1, 0.02, x + 0.07, foot - 0.2, 0.18, 'metal', { colour: 0x8c8a82 });
        if (r() < 0.55) { f.box(x + 2.2, 3.35, 0.02, x + 2.55, 3.55, 0.42, 'metal', { colour: 0x30363a, under: true }); }
        if (r() < 0.4) { f.box(x + 3.4, 0.05, 0.03, x + 5.3, 2.35, 0.1, 'metal', { colour: r() < 0.5 ? 0x5d6b70 : 0x7a3a2c }); f.box(x + 3.2, 2.55, 0.02, x + 5.5, 2.65, 1.0, 'metal', { colour: 0x4c5356, under: true }); }
      }
    }
  });
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, metalness: 0.2, envMapIntensity: 0.6 })); mesh.name = 'hall-names'; mesh.receiveShadow = true; group.add(mesh);
}
