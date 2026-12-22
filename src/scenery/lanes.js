/**
 * Unmade lanes over the land: two worn ruts with a strip of grass between.
 *
 * The cross-section is crowned and its lips are sunk well under the ground, so
 * the terrain, which is drawn in cells of eleven metres and chords under its
 * own height field, can never cut a floating edge out of the ribbon.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fractalNoise, smoothstep } from './noise.js';

const HALF = 1.75;
const EARTH = { alpine: [128, 124, 112], sand: [196, 164, 122], grass: [122, 104, 76] }, GREEN = { sand: [150, 128, 88], grass: [78, 92, 44] };

function ruts(ground) {
  const w = 64, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'), dirt = EARTH[ground] ?? EARTH.grass, green = GREEN[ground] ?? GREEN.grass, img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, rut = Math.max(Math.exp(-((u - 0.26) ** 2) / 0.006), Math.exp(-((u - 0.74) ** 2) / 0.006));
    const edge = smoothstep(0.34, 0.06, Math.min(u, 1 - u)), crown = Math.exp(-((u - 0.5) ** 2) / 0.004), grass = Math.max(edge, crown * 0.75) * (1 - rut * 0.8);
    const shade = 0.72 + fractalNoise(x / w * 7, y / h * 26, 4) * 0.5, i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) img.data[i + k] = Math.min(255, (dirt[k] * (1 - grass) + green[k] * grass) * shade);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** Points `spacing` metres apart along a smooth line through the given ones. */
export function resample(points, spacing) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / spacing)));
}

function ribbon(points, height) {
  const at = [], uv = [], index = []; let along = 0;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, rx = dz / l, rz = -dx / l, y = height(p.x, p.z);
    if (i) along += p.distanceTo(points[i - 1]);
    for (const [k, up] of [[-1, -0.34], [-0.72, 0.045], [0.72, 0.045], [1, -0.34]]) { at.push(p.x + rx * k * HALF, y + up, p.z + rz * k * HALF); uv.push(k * 0.5 + 0.5, along / 9); }
  });
  for (let i = 0; i + 1 < points.length; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k; index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/**
 * @param {THREE.Vector3[][]} lanes  points a few metres apart
 * @param {function} height  the ground there; the lower of what it may be
 */
export function layLanes(group, lanes, height, ground) {
  const parts = lanes.filter((points) => points.length > 3).map((points) => ribbon(points, height)); if (!parts.length) return;
  const mesh = new THREE.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), new THREE.MeshStandardMaterial({ map: ruts(ground), roughness: 0.99, metalness: 0, envMapIntensity: 0.3 }));
  mesh.receiveShadow = true; mesh.name = 'lanes'; group.add(mesh);
}

/** The ground a lane takes, for keeping trees out of it (clearing.js). */
export function laneSites(lanes) {
  return lanes.flatMap((points) => points.slice(1).map((p, i) => { const q = points[i]; return { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, yaw: Math.atan2(p.x - q.x, p.z - q.z), width: HALF * 2, depth: p.distanceTo(q) + 1, room: 2.4 }; }));
}
