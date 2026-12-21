/**
 * Near-ground grain. The ground tiles are 1024² over 26–42 m, so a texel is
 * 3–4 cm and the grass beside the road is magnified from the chase camera:
 * it read as a soft painted sheet next to the crisp verge and asphalt. A
 * small grain tile, 1.2 m across, multiplies the albedo near the camera and
 * fades out by 40 m, where the base tile is no longer magnified and the grain
 * would only add shimmer. One extra texture fetch on terrain fragments; no
 * extra draws, passes or geometry.
 */
import * as THREE from 'three';
import { hashFn, smoothstep, makeNoiseTexture } from './noise.js';

const TILE_M = 1.2;

// Value noise on a lattice that wraps every `period` cells, so the tile
// repeats exactly. makeTileable's cross-fade would leave lower-contrast bands
// every 1.2 m, which at this scale is a visible grid.
function wrappedNoise(x, y, period, salt) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = smoothstep(0, 1, x - xi), v = smoothstep(0, 1, y - yi);
  const w = (i) => ((i % period) + period) % period + salt;
  const x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
  const a = hashFn(x0, y0), b = hashFn(x1, y0), c = hashFn(x0, y1), d = hashFn(x1, y1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function wrappedFractal(x, y, cells, octaves, salt) {
  let amp = 0.5, sum = 0, max = 0;
  for (let i = 0; i < octaves; i++) {
    const p = cells << i;
    sum += amp * wrappedNoise(x * p, y * p, p, salt + i * 101);
    max += amp; amp *= 0.5;
  }
  return sum / max;
}

// Mean close to 0.5, so twice the sample averages 1 and the ground keeps its
// tuned colour from any distance.
function paintGrain(x, y) {
  const clump = wrappedFractal(x, y, 6, 3, 17);     // 20 cm tufts and bare spots
  const fine = wrappedFractal(x, y, 24, 3, 331);    // 5 cm down to 1 cm
  const v = 0.5 + (clump - 0.5) * 0.5 + (fine - 0.5) * 0.6;
  return [v, v, v];
}

/**
 * Patch a terrain material. `colourTileM` is the size of its colour tile in
 * metres (the terrain's UVs are in metres scaled by the map's repeat), and
 * `amount` how strongly the grain shows at the camera.
 */
export function addGroundDetail(material, colourTileM, amount) {
  const tex = makeNoiseTexture(256, paintGrain, 'ground-grain');
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  // An own property, so the circuit teardown (which walks the material's
  // values for textures) disposes it with the rest.
  material.groundDetailMap = tex;
  const scale = (colourTileM / TILE_M).toFixed(4);
  const strength = Number(amount).toFixed(3);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groundDetailMap = { value: tex };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D groundDetailMap;')
      .replace('#include <map_fragment>', `#include <map_fragment>
	{
		float nearGround = ( 1.0 - smoothstep( 8.0, 40.0, length( vViewPosition ) ) ) * ${strength};
		float grain = texture2D( groundDetailMap, vMapUv * ${scale} ).g * 2.0;
		diffuseColor.rgb *= mix( 1.0, grain, nearGround );
	}`);
  };
  material.customProgramCacheKey = () => `ground-detail:${scale}:${strength}`;
  return material;
}
