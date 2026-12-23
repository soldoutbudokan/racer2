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
import { rainNoise } from '../../rain/noise.js';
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
  // Patches and joints are laid on it instead (repairs.js), for a tile comes
  // round 300 times a lap and any feature you could recognise in it becomes a
  // stamped pattern.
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
    shader.uniforms.wearMap = { value: rainNoise() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lane;\nvarying float vLane;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvLane = lane;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLane;\nuniform sampler2D wearMap;').replace('#include <normal_fragment_maps>', /* glsl */`
	vec4 stone = texture2D( normalMap, vNormalMapUv );
	vec3 mapN = stone.xyz * 2.0 - 1.0;
	float stoneLen = min( length( mapN ), 0.999 );
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
	diffuseColor.rgb *= ${stoneTone()};
	// The groove. Every car lays its two lanes of rubber a little to one side of
	// the last one's, so it is not two smooth bands but hundreds of thin lines,
	// tens of metres long, thickest where the most of them have run together.
	float drawn = 0.5 * texture2D( wearMap, vec2( vLane * 0.41 + 0.13, vMapUv.y * 0.011 ) ).r + 0.5 * texture2D( wearMap, vec2( vLane * 1.35, vMapUv.y * 0.029 + 0.4 ) ).g;
	float lanes = 0.62 * exp( - ( abs( vLane ) - 0.86 ) * ( abs( vLane ) - 0.86 ) / 0.6 ) + 0.42 * exp( - vLane * vLane / 6.5 );
	float rubber = clamp( lanes * ( 0.4 + 1.2 * smoothstep( 0.27, 0.73, drawn ) ), 0.0, 1.0 );
	diffuseColor.rgb *= 1.0 - 0.32 * rubber;
	// Tyres polish the faces of the stones; the bitumen between them is matt.
	// Rubber is smoother than dry stone, so the racing line shines toward the sun.
	roughnessFactor *= 0.99 - 0.26 * stone.a - 0.09 * rubber;
	${STONE_SPREAD_GLSL}
`)
      // Looking into the sun along a road one sees the lit tops of the stones
      // with their own shade between them, not one smooth rough sheet: so the
      // glare is weaker than the formula's, and as grey as the stone.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directSpecular *= vec3( 0.50, 0.55, 0.63 );');
  };
  material.customProgramCacheKey = () => 'asphalt';
  return material;
}
