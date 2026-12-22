/**
 * The circuit seen from above, about a metre to a texel. The ground and the
 * grass on it read this to know what is where:
 *
 *   r  metres beyond the paved edge (tarmac, kerb or painted strip)
 *   g  metres inside the edge of a gravel trap; seven outside it, where there
 *      is none, stands for the foot of something the mower has gone round
 *   b  how bare the ground is: 0 whole turf, 1 earth
 *   a  metres behind the barrier
 *
 * They are distances, not a painted picture, so an edge drawn from them is as
 * sharp as the screen and can be broken up at any scale.
 */
import * as THREE from 'three';
import { smoothstep, fractalNoise } from '../noise.js';

const REACH = 28, MARGIN = 46, MOST = 1024;
const mix = (a, b, t) => a + (b - a) * t;

export const MAP_GLSL = /* glsl */`
uniform sampler2D tGround;
uniform vec4 uGround;
vec4 groundAt( const in vec2 p ) {
	return texture2D( tGround, ( p - uGround.xy ) * uGround.zw ) * vec4( 32.0, 16.0, 1.0, 16.0 ) - vec4( 4.0, 8.0, 0.0, 8.0 );
}
float unmown( const in vec4 here ) { return smoothstep( - 7.8, - 7.2, here.g ) * ( 1.0 - smoothstep( - 6.4, - 5.6, here.g ) ); }
`;

/**
 * @param {Array} frames  centreline frames (pos/tan/left)
 * @param {object} o
 *   half    half the width of the road
 *   beside  (k, side) => metres of kerb and paint beyond the road at frame k
 *   armco   metres from the centreline to the barrier
 *   line    the racing line's offset per frame, + to the left
 *   traps   [{ from, to, side }] gravel, as frame numbers, side +1 left
 */
export function makeGroundMap(frames, { half, beside, armco, line, traps = [] }) {
  const n = frames.length, xs = frames.map((f) => f.pos.x), zs = frames.map((f) => f.pos.z);
  const x0 = Math.min(...xs) - MARGIN, z0 = Math.min(...zs) - MARGIN, sx = Math.max(...xs) + MARGIN - x0, sz = Math.max(...zs) + MARGIN - z0;
  const cell = Math.max(0.8, Math.max(sx, sz) / MOST), W = Math.ceil(sx / cell), H = Math.ceil(sz / cell);

  // Where cars put a wheel off: wherever the racing line runs close to the
  // edge, on the way out of a corner most of all.
  const worn = [1, -1].map((side) => {
    const raw = frames.map((_, k) => (1 - smoothstep(0.2, 2.6, half - side * line[k] - 1)) * (0.45 + 0.75 * fractalNoise(k / 7, side * 5 + 9, 3)));
    return raw.map((_, k) => { let s = 0; for (let j = -4; j <= 4; j++) s += raw[(k + j + n) % n]; return s / 9; });
  });
  // Inner edge of the gravel: it swings out to meet the barrier at both ends.
  // A bed too narrow for ragged edges runs whole from the paving to under the
  // barrier.
  const inner = [1, -1].map(() => new Float32Array(n).fill(1e3)), outer = [1, -1].map(() => new Float32Array(n).fill(armco - 0.45));
  for (const { from, to, side } of traps) for (let k = from; k <= to; k++) {
    const i = ((k % n) + n) % n, open = smoothstep(0, 9, Math.min(k - from, to - k)), paved = half + beside(i, side), tight = armco - paved < 5, s = side > 0 ? 0 : 1;
    if (tight) outer[s][i] = armco + 0.9;
    inner[s][i] = mix(armco + 1.05, paved + (tight ? -0.35 : 0.55), open);
  }

  const nearest = new Int32Array(W * H).fill(-1), least = new Float32Array(W * H).fill(Infinity), r = Math.ceil((half + 6 + REACH) / cell);
  for (let k = 0; k < n; k++) {
    const p = frames[k].pos, ci = Math.round((p.x - x0) / cell - 0.5), cj = Math.round((p.z - z0) / cell - 0.5);
    for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j++) {
      const dz = z0 + (j + 0.5) * cell - p.z;
      for (let i = Math.max(0, ci - r); i <= Math.min(W - 1, ci + r); i++) {
        const dx = x0 + (i + 0.5) * cell - p.x, d = dx * dx + dz * dz, o = j * W + i;
        if (d < least[o]) { least[o] = d; nearest[o] = k; }
      }
    }
  }

  const data = new Uint8Array(W * H * 4);
  const put = (o, beyond, gravel, bare, behind) => {
    data[o] = Math.max(0, Math.min(255, (beyond + 4) / 32 * 255));
    data[o + 1] = Math.max(0, Math.min(255, (gravel + 8) / 16 * 255));
    data[o + 2] = Math.max(0, Math.min(255, bare * 255));
    data[o + 3] = Math.max(0, Math.min(255, (behind + 8) / 16 * 255));
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const o = j * W + i, k = nearest[o];
    if (k < 0) { put(o * 4, REACH, -8, 0, 8); continue; }
    const f = frames[k], dx = x0 + (i + 0.5) * cell - f.pos.x, dz = z0 + (j + 0.5) * cell - f.pos.z;
    const lat = dx * f.left.x + dz * f.left.z, s = lat >= 0 ? 0 : 1, d = Math.abs(lat), beyond = d - half - beside(k, s ? -1 : 1);
    put(o * 4, beyond, Math.min(d - inner[s][k], outer[s][k] - d), worn[s][k] * (1 - smoothstep(0.2, 3.4, beyond)), d - armco);
  }

  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = 'ground-map';
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  const at = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= W || j >= H ? -1 : (j * W + i) * 4; };
  return {
    texture,
    uniforms: { tGround: { value: texture }, uGround: { value: new THREE.Vector4(x0, z0, 1 / (W * cell), 1 / (H * cell)) } },
    // Metres beyond the paved edge, for whoever places things by hand.
    beyond(x, z) { const o = at(x, z); return o < 0 ? REACH : data[o] / 255 * 32 - 4; },
    /** Leaf litter instead of turf: cover(x, z) is 0 in the open, 1 in a closed wood. */
    wood(cover) {
      // The outermost texels stand for everything past the map: leave them.
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
        const o = (j * W + i) * 4 + 2, c = cover(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell);
        if (c > 0) data[o] = Math.max(data[o], c * 235);
      }
      texture.needsUpdate = true;
    },
    /** Something stands at x, z that a mower goes round: a post, a rock, a tree. */
    leave(x, z, r) {
      const n = Math.ceil(r / cell + 0.5), ci = Math.floor((x - x0) / cell), cj = Math.floor((z - z0) / cell);
      for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
        if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (j + 0.5) * cell - z) > r + 0.5 * cell) continue;
        const o = (j * W + i) * 4; if (data[o] > 36) data[o + 1] = Math.max(data[o + 1], 18);
      }
      texture.needsUpdate = true;
    },
    /** Whatever of `object` lies on the ground or just above it: no grass there. */
    build(object) {
      const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      object.updateWorldMatrix(true, true);
      object.traverse((mesh) => {
        const g = mesh.geometry, at = g?.getAttribute('position'), index = g?.index;
        if (!mesh.isMesh || mesh.isInstancedMesh || mesh.userData.parked || !at) return;      // under a parked car the grass goes on
        for (let t = 0; t + 2 < (index ? index.count : at.count); t += 3) {
          for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(at, index ? index.getX(t + c) : t + c).applyMatrix4(mesh.matrixWorld);
          const [a, b, c] = v, area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
          if (Math.max(a.y, b.y, c.y) > 0.7 || Math.abs(area) < 0.3) continue;
          const i0 = Math.max(1, Math.floor((Math.min(a.x, b.x, c.x) - x0) / cell)), i1 = Math.min(W - 2, Math.floor((Math.max(a.x, b.x, c.x) - x0) / cell));
          const j0 = Math.max(1, Math.floor((Math.min(a.z, b.z, c.z) - z0) / cell)), j1 = Math.min(H - 2, Math.floor((Math.max(a.z, b.z, c.z) - z0) / cell));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
            const p = ((b.x - x) * (c.z - z) - (c.x - x) * (b.z - z)) / area, q = ((c.x - x) * (a.z - z) - (a.x - x) * (c.z - z)) / area;
            if (p >= -0.001 && q >= -0.001 && p + q <= 1.001) data[(j * W + i) * 4] = 0;
          }
        }
      });
      texture.needsUpdate = true;
    },
  };
}
