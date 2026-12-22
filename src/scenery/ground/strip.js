/**
 * The coated strip behind a kerb: the road's own asphalt with a coat of paint
 * rolled over it. Paint fills the pits and goes first from the tops of the
 * stones, so where tyres have worn it, it breaks up stone by stone and not in
 * a blur. They leave rubber along the way they ran, and earth creeps in from
 * the grass and settles in the pits. Uvs are metres: across from the kerb, and
 * along the lap.
 */
import * as THREE from 'three';
import { makeRandom } from '../rng.js';
import { STONE_SPREAD_GLSL, stoneMap, stoneTone } from './asphalt.js';
import { tiledNoise } from './textures.js';

const ACROSS = 1.1, ALONG = 9, W = 128, H = 1024;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
let worn = null;

/** One turn of the wear: r the paint left, g rubber, b earth, a the tone of the paint. */
function wearDown() {
  const random = makeRandom('painted strip'), streak = tiledNoise('strip streak', 8, 3), patch = tiledNoise('strip patch', 6, 4), broad = tiledNoise('strip broad', 3, 2);
  // Marks of single tyres that ran wide: where across they start and end, how
  // far along, how wide and how black.
  const marks = Array.from({ length: 9 }, () => { const from = random() * 1.3 - 0.2, long = 0.25 + random() * 0.6; return { from, to: from + (random() - 0.4) * 0.5 * long / 0.6, at: random(), long, wide: 0.075 + random() * 0.06, black: 0.35 + random() * 0.55, tread: random() * 9 }; });
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / W, y = (j + 0.5) / H, o = (j * W + i) * 4;
    // Wheels run a hand's breadth from the kerb more than anywhere else.
    const track = Math.exp(-(((x - 0.3 - 0.16 * (broad(0.3, y) - 0.5) * 2) / 0.2) ** 2)), lines = streak(x * 4, y);
    let left = 1 - 0.62 * track * smooth(0.32, 0.72, lines) - 0.25 * smooth(0.5, 0.8, streak(x * 7 + 0.3, y * 2)) - 0.75 * smooth(0.60, 0.72, patch(x * 1.2, y * 9));
    let rubber = 0;
    for (const m of marks) {
      const t = ((y - m.at) % 1 + 1) % 1 / m.long;
      if (t >= 1) continue;
      const d = (x - m.from - (m.to - m.from) * t * t) / m.wide;
      if (Math.abs(d) > 1) continue;
      const rib = 0.55 + 0.45 * smooth(-0.35, 0.25, Math.cos(d * 9.5 + m.tread * 0.1)), ends = smooth(0, 0.1, t) * (1 - smooth(0.45, 1, t));
      rubber = Math.max(rubber, m.black * rib * ends * (1 - smooth(0.86, 1, Math.abs(d))) * (0.7 + 0.6 * lines));
    }
    left -= rubber * 0.15;
    const earth = Math.max(smooth(0.74, 1.04, x + (patch(x, y * 6) - 0.5) * 0.42), 0.55 * (1 - smooth(0.0, 0.075, x + (patch(y, x) - 0.5) * 0.05)), 0.34 * smooth(0.56, 0.75, patch(x * 0.7 + 0.4, y * 3)));
    data[o] = Math.max(0, left) * 255; data[o + 1] = Math.min(1, rubber) * 255; data[o + 2] = earth * 255; data[o + 3] = broad(x * 0.4, y * 2) * 255;
  }
  return data;
}

export function makeStripMaterial(ground, earth) {
  worn ??= wearDown();
  const map = new THREE.DataTexture(worn, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.anisotropy = 8; map.repeat.set(1 / ACROSS, 1 / ALONG); map.needsUpdate = true;
  const sand = ground === 'sand', material = new THREE.MeshStandardMaterial({
    map, normalMap: stoneMap(1), normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.92, envMapIntensity: 0.35,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const uCoat = { value: new THREE.Color(sand ? 0x44698c : 0x527d5c) }, uEarth = { value: new THREE.Color(earth) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uCoat, uEarth });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCoat, uEarth;')
      .replace('#include <map_fragment>', /* glsl */`
	vec4 worn = texture2D( map, vMapUv ), stone = texture2D( normalMap, vNormalMapUv );
	// No two stretches wear alike.
	float stretch = texture2D( map, vec2( 0.5, vMapUv.y * 0.137 ) ).a;
	// How high this stone stands. Once stones are smaller than a pixel only
	// the share of them that has lost its paint can be seen.
	float apart = smoothstep( 0.0015, 0.008, max( length( dFdx( vNormalMapUv ) ), length( dFdy( vNormalMapUv ) ) ) );
	float high = mix( smoothstep( 0.0, 0.85, stone.a ), 0.5, apart ), soft = mix( 0.22, 1.0, apart );
	float coat = clamp( ( ( worn.r + ( stretch - 0.5 ) * 0.5 ) * 1.25 - 0.125 - high ) / soft + 0.5, 0.0, 1.0 );
	float earth = clamp( ( worn.b * 1.25 - 0.125 - high ) / soft + 0.5, 0.0, 1.0 );
	vec3 tar = vec3( 0.119, 0.115, 0.108 ) * ${stoneTone()};
	diffuseColor.rgb = mix( tar, uCoat * ( 0.80 + 0.36 * worn.a ) * mix( 0.86, 1.1, high ), coat );
	diffuseColor.rgb *= 1.0 - worn.g * mix( 0.62, 0.9, high );
	diffuseColor.rgb = mix( diffuseColor.rgb, uEarth * ( 0.7 + 0.5 * worn.a + 0.2 * high ), earth );`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
	vec3 mapN = stone.xyz * 2.0 - 1.0;
	float stoneLen = min( length( mapN ), 0.999 ), bare = ( 1.0 - 0.5 * coat ) * ( 1.0 - 0.6 * earth );
	mapN.xy *= normalScale * bare;
	normal = normalize( tbn * mapN );
	roughnessFactor = mix( roughnessFactor - 0.2 * stone.a * ( 1.0 - earth ), 0.58, coat * ( 1.0 - earth ) * ( 1.0 - 0.4 * worn.g ) );
	${STONE_SPREAD_GLSL}`);
  };
  material.customProgramCacheKey = () => 'strip';
  return material;
}
