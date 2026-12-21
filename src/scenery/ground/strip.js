/**
 * The coated strip behind a kerb: tarmac with a coat of paint on it that tyres
 * have worn through, scuffed along the way they ran and dirty where the grass
 * begins. Uvs are metres: across from the kerb, and along the lap.
 */
import * as THREE from 'three';
import { makeNoiseTexture } from '../noise.js';
import { tiledNoise } from './textures.js';

const ACROSS = 1.1, ALONG = 9;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeStripMaterial(ground) {
  const coat = ground === 'sand' ? [0.24, 0.44, 0.52] : [0.3, 0.47, 0.32], key = ground === 'sand' ? 'strip-blue' : 'strip-green';
  const wear = tiledNoise('strip wear', 5, 5), grain = tiledNoise('strip grain', 96, 2), scuff = tiledNoise('strip scuff', 3, 4), broad = tiledNoise('strip broad', 3, 2);
  const map = makeNoiseTexture([128, 1024], (x, y) => {
    const g = 0.78 + 0.44 * grain(x, y), tar = 0.3 * g;
    // Thin where wheels run, whole near the kerb and in the lee of it.
    const bare = smooth(0.5, 0.66, wear(x * 0.5, y) + 0.1 * Math.sin(x * 3.1) + (broad(x, y) - 0.5) * 0.3);
    const rubber = 0.5 * smooth(0.55, 0.75, scuff(x, y * 0.25 + x * 0.11)), dirt = smooth(0.72, 1.02, x + (wear(y, x) - 0.5) * 0.4);
    return coat.map((c, k) => { const v = (c * (0.9 + 0.2 * broad(y, x)) * (1 - bare * 0.78) + tar * bare * 0.78) * (0.86 + 0.14 * g) * (1 - rubber * 0.62); return v + ([0.4, 0.34, 0.24][k] * g - v) * dirt * 0.8; });
  }, key);
  map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(1 / ACROSS, 1 / ALONG);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}
