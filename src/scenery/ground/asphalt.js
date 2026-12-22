/**
 * The road surface close up.
 *
 * Race asphalt is broken stone, eight to twelve millimetres across, packed
 * edge to edge in bitumen and rolled flat. From a car it is a fine dark grain
 * with pale stones in it that comes alight toward the sun. The map covers one
 * metre at two millimetres a texel, so a stone is its true size on the road.
 */
import * as THREE from 'three';
import { fractalNoise, makeNoiseTexture, makeTileable, smoothstep } from '../noise.js';
import { makeRandom } from '../rng.js';

const STONE_M = 1, STONE_TEXELS = 512, STONES = 96;
let stones = null;

/** rgb is the normal; a the tone, 0 in the bitumen and dark to pale on the stones. */
function layStones() {
  const S = STONE_TEXELS, N = STONES, pitch = S / N, random = makeRandom('road stone'), bell = () => random() + random() + random() - 1.5;
  const all = Array.from({ length: N * N }, (_, i) => {
    const pale = random(), sunk = random() < 0.12;
    return {
      x: (i % N + 0.5 + (random() - 0.5) * 0.86) * pitch, y: (Math.floor(i / N) + 0.5 + (random() - 0.5) * 0.86) * pitch,
      tx: bell() * (sunk ? 0.12 : 0.3), ty: bell() * (sunk ? 0.12 : 0.3),
      tone: sunk ? 0.16 : pale > 0.9 ? 0.86 + random() * 0.14 : pale < 0.16 ? 0.3 + random() * 0.1 : 0.44 + random() * 0.24,
    };
  });
  const data = new Uint8Array(S * S * 4);
  let sum = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const ci = Math.floor(x / pitch), cj = Math.floor(y / pitch);
      let near = null, next = null, d1 = 1e9, d2 = 1e9, ox = 0, oy = 0, px = 0, py = 0;
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (let i = ci - 1; i <= ci + 1; i++) {
          const s = all[((j + N) % N) * N + (i + N) % N], sx = s.x + Math.floor(i / N) * S, sy = s.y + Math.floor(j / N) * S;
          const d = (sx - x - 0.5) ** 2 + (sy - y - 0.5) ** 2;
          if (d < d1) { d2 = d1; next = near; px = ox; py = oy; d1 = d; near = s; ox = sx; oy = sy; } else if (d < d2) { d2 = d; next = s; px = sx; py = sy; }
        }
      }
      // How far this point is inside its stone, and which way the edge lies.
      const gap = Math.hypot(px - ox, py - oy) || 1, inside = (d2 - d1) / (2 * gap), round = 0.85 * (1 - smoothstep(0, 1.7, inside));
      const nx = near.tx + (px - ox) / gap * round, ny = near.ty + (py - oy) / gap * round, len = Math.hypot(nx, ny, 1);
      const tone = near.tone * smoothstep(0.05, 0.95, inside), o = (y * S + x) * 4;
      data[o] = (nx / len * 0.5 + 0.5) * 255; data[o + 1] = (ny / len * 0.5 + 0.5) * 255; data[o + 2] = (1 / len * 0.5 + 0.5) * 255; data[o + 3] = tone * 255;
      sum += tone;
    }
  }
  return { data, mean: sum / (S * S) };
}

/** The stones as a texture, `perUnit` metres of road to one unit of uv. */
export function stoneMap(perUnit) {
  stones ??= layStones();
  const map = new THREE.DataTexture(stones.data, STONE_TEXELS, STONE_TEXELS, THREE.RGBAFormat, THREE.UnsignedByteType);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.repeat.set(perUnit / STONE_M, perUnit / STONE_M);
  map.needsUpdate = true;
  return map;
}
/** How pale or dark each stone and the bitumen are against the road's colour. */
export const stoneTone = () => { stones ??= layStones(); return `mix( 0.52, 1.48, stone.a / ${(2 * stones.mean).toFixed(4)} )`; };
// Where the stones are too small to see, their mip averages to a shorter
// normal. That missing length is the spread of the facets, and it belongs in
// the roughness: left out, the distant road goes glossy and sparkles.
export const STONE_SPREAD_GLSL = /* glsl */`
	float spread = ( 1.0 - stoneLen * stoneLen ) / ( stoneLen * ( 3.0 - stoneLen * stoneLen ) );
	roughnessFactor = pow( min( pow( roughnessFactor, 4.0 ) + spread * normalScale.x * normalScale.x, 1.0 ), 0.25 );
`;

export function makeAsphaltMaterial() {
  // Everything larger than a stone and smaller than the 4 m tile: the mix
  // varies, water and dust stain it, and hairline cracks wander through it.
  // Patches, joints, groove and marbles are in the road's vertex colours
  // instead, for a tile comes round 300 times a lap and any feature you could
  // recognise in it becomes a stamped pattern.
  const colorTex = makeNoiseTexture(1024, makeTileable((x, y) => {
    const grain = fractalNoise(x * 26, y * 26, 5);
    const patch = fractalNoise(x * 6.5 + 4, y * 6.5 + 9, 3);
    const cz = fractalNoise(x * 9 + 21, y * 9 + 13, 3);
    const crack = 1 - smoothstep(0.0, 0.016, Math.abs(cz - 0.5));
    // Worn asphalt in the sun is a middling grey: about a sixth of the light
    // comes back. Much darker and a shadow, a skid mark or the racing line has
    // nothing left to darken.
    const v = 0.385 + grain * 0.055 + patch * 0.04 - crack * 0.045;
    // A little warm, for the sky fill adds blue of its own and any more of it
    // reads as a navy road.
    return [v, v * 0.985, v * 0.955];
  }, 0.12), 'asphalt');
  colorTex.wrapS = colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.anisotropy = 16;
  colorTex.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshStandardMaterial({
    map: colorTex,
    vertexColors: true,
    normalMap: stoneMap(4),     // the road's uvs are in units of 4 m
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */`
	vec4 stone = texture2D( normalMap, vNormalMapUv );
	vec3 mapN = stone.xyz * 2.0 - 1.0;
	float stoneLen = min( length( mapN ), 0.999 );
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
	diffuseColor.rgb *= ${stoneTone()};
	// Tyres polish the faces of the stones; the bitumen between them is matt.
	// Rubber and sealant are smoother than dry stone, and they are what
	// darkens the vertex colour, so the racing line shines toward the sun.
	roughnessFactor *= 0.99 - 0.26 * stone.a - 0.30 * ( 1.0 - min( vColor.g, 1.0 ) );
	${STONE_SPREAD_GLSL}
`);
  };
  material.customProgramCacheKey = () => 'asphalt';
  return material;
}
