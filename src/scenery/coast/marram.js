/**
 * Marram: the tall grass that holds the dunes together. Stiff, grey green,
 * bent over by the wind, with last year's straw in it.
 *
 * Every clump is a pair of crossed cards. They stand in squares; a square is
 * drawn only when a camera is near it, with fewer clumps the farther it is,
 * and those that are left out have sunk into the ground before they go.
 */
import * as THREE from 'three';
import { forest, KEEP_COVERAGE_GLSL } from '../forest/crownLight.js';
import { fractalNoise, smoothstep } from '../noise.js';
import { makeRandom } from '../rng.js';
import { lensOf } from '../thin.js';

const SQUARE = 48, W = 1024, H = 256, KINDS = 4;
export const marramReach = { value: 150 };

/** Four clumps side by side: long blades from one foot, arching over to the right. */
function paintMarram() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const c = canvas.getContext('2d', { willReadFrequently: true }), r = makeRandom('marram'), cell = W / KINDS;
  c.lineCap = 'round';
  for (let k = 0; k < KINDS; k++) {
    c.save(); c.beginPath(); c.rect(k * cell + 2, 0, cell - 4, H); c.clip();
    for (let i = 0; i < 150; i++) {
      const t = i / 150, foot = k * cell + cell * (0.5 + (r() - 0.5) * 0.34), tall = H * (0.50 + 0.46 * r()) * (1 - 0.2 * Math.abs(foot / cell - k - 0.5) * 2), lean = cell * ((r() - 0.42) * 0.62), droop = H * r() * 0.24, straw = r() < 0.24;
      const light = 0.5 + 0.62 * t, b = straw ? [198, 178, 122] : [118 + r() * 26, 134 + r() * 20, 88 + r() * 22], tone = (m) => `rgb(${b.map((v) => Math.round(Math.min(255, v * light * m))).join()})`;
      const x1 = foot + lean * 0.35, y1 = H - tall * 0.62, x2 = foot + lean, y2 = H - tall + droop, N = 9; let px = foot, py = H + 2;
      for (let j = 1; j <= N; j++) { const u = j / N, x = (1 - u) ** 2 * foot + 2 * u * (1 - u) * x1 + u * u * x2, y = (1 - u) ** 2 * (H + 2) + 2 * u * (1 - u) * y1 + u * u * y2; c.strokeStyle = tone(0.5 + 0.6 * u); c.lineWidth = 3.0 * (1 - u * 0.72); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); px = x; py = y; }
      if (r() < 0.05) { c.strokeStyle = tone(1.15); c.lineWidth = 5; c.beginPath(); c.moveTo(px, py); c.lineTo(px + lean * 0.06, py - 20); c.stroke(); }
    }
    c.restore();
  }
  // Clear texels take the mean colour, so no dark rim comes in with the mipmaps.
  const image = c.getImageData(0, 0, W, H), d = image.data, sum = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { for (let j = 0; j < 3; j++) sum[j] += d[i + j]; n++; }
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) for (let j = 0; j < 3; j++) d[i + j] = sum[j] / n;
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, H, THREE.RGBAFormat); Object.assign(t, { name: 'marram', colorSpace: THREE.SRGBColorSpace, flipY: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}

/**
 * @param {object} o  terrain, coast (shore.js), roadAt(x, z) metres to the middle of the road, taken(x, z, room), box [x0, z0, x1, z1]
 * @returns {{ show(camera) }}
 */
export function addMarram(group, { terrain, coast, roadAt, taken, box }) {
  const r = makeRandom('marram clumps'), squares = [], up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), n = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3(), c = new THREE.Color();
  const g = new THREE.BufferGeometry(), position = [], uv = [], index = [];
  for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + 0.3, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, o = position.length / 3; position.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 1, -z); uv.push(0, 0, 1, 0, 1, 1, 0, 1); index.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(index);
  const uFar = { value: 150 }, material = new THREE.MeshStandardMaterial({ map: paintMarram(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.35 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, { uFar });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uForestTime, uWind, uFar; varying float vRise;')
      .replace('#include <begin_vertex>', /* glsl */`
	vec3 home = instanceMatrix[ 3 ].xyz; float own = fract( dot( home.xz, vec2( 0.7131, 0.3917 ) ) );
	// The ones farther than their turn sink away.
	float keep = 1.0 - smoothstep( 0.75, 1.0, distance( home.xz, cameraPosition.xz ) / ( uFar * mix( 0.32, 1.0, own * own ) ) );
	vec3 transformed = position; transformed.y *= keep; vRise = position.y;
	float gust = sin( uForestTime * 1.9 + home.x * 0.11 + home.z * 0.07 ) * 0.5 + sin( uForestTime * 3.1 + home.x * 0.37 + own * 5.0 ) * 0.22;
	transformed.x += ( 0.07 + 0.06 * gust ) * uWind * position.y * position.y;
	vMapUv.x = ( floor( own * ${KINDS.toFixed(1)} ) + 0.01 + vMapUv.x * 0.98 ) / ${KINDS.toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vRise;\n${KEEP_COVERAGE_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */`{ vec4 blade = texture2D( map, vMapUv ); diffuseColor = vec4( diffuseColor.rgb * blade.rgb * mix( 0.52, 1.10, vRise ) * vec3( 1.02, 0.97, 0.76 ), blade.a * ( 1.0 + 0.25 * mipOf( vMapUv * vec2( ${W.toFixed(1)}, ${H.toFixed(1)} ) ) ) ); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 0.82 + 0.30 * vRise;');
  };
  material.customProgramCacheKey = () => 'marram';
  const [x0, z0, x1, z1] = box, STEP = 1.05;
  for (let j = Math.floor(z0 / SQUARE); j * SQUARE < z1; j++) for (let i = Math.floor(x0 / SQUARE); i * SQUARE < x1; i++) {
    const list = [], mid = roadAt((i + 0.5) * SQUARE, (j + 0.5) * SQUARE); if (mid > 135 + SQUARE * 0.71 || mid < 4) continue;
    for (let a = 0; a < SQUARE; a += STEP) for (let b = 0; b < SQUARE; b += STEP) {
      const x = i * SQUARE + a + r() * STEP, z = j * SQUARE + b + r() * STEP, road = roadAt(x, z), luck = r(); if (road < coast.flat - 6 || road > 135) continue;
      const sea = coast.sea(x, z); if (sea < 47) continue;
      // In beds with ragged edges, thickest where the sand is loose, and hardly any alone.
      const thick = Math.min(1, smoothstep(0.44, 0.66, fractalNoise(x / 15, z / 15, 3) + 0.22 * smoothstep(0.34, 0.62, coast.bare(x, z, road)) + 0.07 * (sea < 85) - (road < coast.flat + 3 ? 0.12 : 0))); if (luck > 0.02 + 0.82 * thick || taken(x, z, 0.6)) continue;
      const y = terrain.height(x, z), e = 1.2, dx = (terrain.height(x + e, z) - y) / e, dz = (terrain.height(x, z + e) - y) / e;
      list.push([x, y - 0.12, z, dx, dz, (0.36 + 0.44 * r()) * (0.72 + 0.5 * thick)]);
    }
    if (!list.length) continue;
    for (let k = list.length - 1; k > 0; k--) { const o = Math.floor(r() * (k + 1)); [list[k], list[o]] = [list[o], list[k]]; }
    // The ones that stay longest come first, so that only a count has to change.
    const own = (p) => { const v = Math.fround(p[0]) * 0.7131 + Math.fround(p[2]) * 0.3917; return v - Math.floor(v); }; list.sort((p, o) => own(o) - own(p));
    const mesh = new THREE.InstancedMesh(g, material, list.length);
    list.forEach(([x, y, z, dx, dz, s], k) => { tilt.setFromUnitVectors(up, n.set(-dx * 0.55, 1, -dz * 0.55).normalize()); mesh.setMatrixAt(k, m.compose(at.set(x, y, z), q.setFromAxisAngle(up, (r() - 0.5) * 1.6).premultiply(tilt), size.set(s * (1.55 + r() * 0.7), s, s * (1.55 + r() * 0.7)))); const b = 0.8 + r() * 0.36, dry = r() * r(); mesh.setColorAt(k, c.setRGB(b * (1 + 0.24 * dry), b * (1 + 0.08 * dry), b * (0.98 - 0.12 * dry))); });
    mesh.name = 'marram'; mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.visible = false; group.add(mesh); squares.push({ mesh, x: (i + 0.5) * SQUARE, z: (j + 0.5) * SQUARE, own: list.map(own), n: list.length });
  }
  return {
    squares,
    show(camera) {
      const far = uFar.value = marramReach.value * Math.min(lensOf(camera), 3.2), [x, , z] = camera.matrixWorld.elements.slice(12);
      for (const s of squares) {
        const d = Math.max(0, Math.hypot(s.x - x, s.z - z) - SQUARE * 0.71); s.mesh.visible = d < far; if (!s.mesh.visible) continue;
        // All whose own reach, far * (0.32 + 0.68 own²), comes this far.
        const need = Math.sqrt(Math.max(0, (d / far - 0.32) / 0.68)); let lo = 0, hi = s.n; while (lo < hi) { const k = (lo + hi) >> 1; if (s.own[k] >= need) lo = k + 1; else hi = k; } s.mesh.count = Math.max(1, lo);
      }
    },
  };
}
