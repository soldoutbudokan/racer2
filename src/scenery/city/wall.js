/**
 * The wall along both sides of the street: concrete blocks four metres long,
 * craned in for the race and pushed up against one another.
 *
 * They are whitewashed, and painted in two colours round the outside of the
 * corners. Printed banners hang along much of the rest. What a season does to
 * them is drawn in the shader: road film up from the foot, runs of rust and
 * rain down from the top, and black where cars have leant on them.
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';
import { makeGritTexture } from '../ground/textures.js';
import { makeRandom } from '../rng.js';
import { wet } from '../../rain/shared.js';
import { BANNER, BANNER_GLSL, signSheet } from '../signs.js';

export const BLOCK = 4, HIGH = 1.02, THICK = 0.5;
const SCHEMES = [[[0.52, 0.035, 0.03], [0.74, 0.73, 0.7]], [[0.03, 0.11, 0.36], [0.74, 0.73, 0.7]], [[0.03, 0.11, 0.36], [0.72, 0.47, 0.05]]];
// The section, from the foot on the road side over the top: metres back, up.
const SECTION = [[0, 0], [0, HIGH - 0.035], [0.035, HIGH], [THICK - 0.035, HIGH], [THICK, HIGH - 0.035], [THICK, 0]];

function material() {
  const map = signSheet(), grit = makeGritTexture();
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, envMapIntensity: 0.4 }); m.gritMap = grit;
  const uniforms = { gritMap: { value: grit }, uSunWorld: forest.uSunWorld, uWet: wet.uWet };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec4 block;        // metres along the block, up (and on across the top), metres along the lap, banner (none below 0)
attribute vec4 coat;         // paint, how scuffed
varying vec4 vBlock;
varying vec4 vCoat;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n	vBlock = block; vCoat = coat;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
uniform sampler2D gritMap;
uniform float uWet;
varying vec4 vBlock;
varying vec4 vCoat;
${BANNER_GLSL}
float line( const in float x, const in float a, const in float b, const in float w ) { return clamp( ( min( x + 0.5 * w, b ) - max( x - 0.5 * w, a ) ) / w, 0.0, 1.0 ); }
`)
      .replace('#include <map_fragment>', /* glsl */`{
	float x = vBlock.x, y = vBlock.y, s = vBlock.z;
	vec2 w = vec2( length( vec2( dFdx( s ), dFdy( s ) ) ), length( vec2( dFdx( y ), dFdy( y ) ) ) ) + 1e-4;
	// Cast one by one: no mark runs on from a block into the next, and no two wear alike.
	float poured = floor( s / ${BLOCK.toFixed(1)} ), t = ( fract( poured * 0.61803 ) < 0.5 ? s : - s ) + 7.31 * fract( poured * 0.75488 + 0.17 );
	vec2 dx = dFdx( vec2( s, y ) ), dy = dFdy( vec2( s, y ) ); float rise = 3.7 * fract( poured * 0.56984 );
	vec4 fine = textureGrad( gritMap, vec2( t, y + rise ) / 1.3, dx / 1.3, dy / 1.3 ), broad = texture2D( gritMap, vec2( s / 9.0, y / 5.0 + 0.3 ) ), run = textureGrad( gritMap, vec2( t / 2.1, ( y + rise ) / 23.0 ), dx * vec2( 0.476, 0.043 ), dy * vec2( 0.476, 0.043 ) );
	float chip = smoothstep( 0.62, 0.8, fine.b * 0.55 + broad.a * 0.5 );
	vec3 bare = vec3( 0.44, 0.43, 0.405 ), c = mix( vCoat.rgb, bare, chip * 0.75 );
	c *= 0.9 + 0.2 * fine.r;
	c *= mix( vec3( 1.0 ), vec3( 0.74, 0.7, 0.63 ), smoothstep( 0.5, 0.95, run.a ) * smoothstep( 0.0, 0.9, y ) * step( y, 1.03 ) * 0.8 );
	if ( vBlock.w > - 0.5 ) {
		// The banner, tied on a little below the top.
		float up = ( y - 0.13 ) / ${BANNER.high.toFixed(2)};
		vec2 uv = bannerAt( s, up, floor( vBlock.w + 0.5 ) );
		vec4 print = textureGrad( map, uv, dFdx( vec2( s / ${BANNER.metres.toFixed(1)}, y * 0.117 ) ), dFdy( vec2( s / ${BANNER.metres.toFixed(1)}, y * 0.117 ) ) );
		// Cloth bellies between its ties, so it is never one flat tone.
		float slack = sin( s * 3.14159 / 1.06 ) * 0.5 + 0.5;
		c = mix( c, print.rgb * ( 0.84 + 0.1 * slack + 0.08 * broad.a ), line( up, 0.0, 1.0, w.y / ${BANNER.high.toFixed(2)} ) );
	}
	// Tyres and bodywork: long black smears at hub height.
	float smear = textureGrad( gritMap, vec2( t / 6.3, ( y + rise ) * 1.7 ), dx * vec2( 0.159, 1.7 ), dy * vec2( 0.159, 1.7 ) ).a * 0.6 + textureGrad( gritMap, vec2( t / 2.2 + 0.4, ( y + rise ) * 3.1 ), dx * vec2( 0.455, 3.1 ), dy * vec2( 0.455, 3.1 ) ).b * 0.4;
	c = mix( c, vec3( 0.035 ), smoothstep( 1.02 - vCoat.a * 0.62, 1.16 - vCoat.a * 0.5, smear ) * smoothstep( 0.1, 0.24, y ) * smoothstep( 0.86, 0.6, y ) * 0.85 );
	// Road film at the foot, and the slots the fork-lift lifts it by.
	c = mix( c, vec3( 0.075, 0.07, 0.062 ), smoothstep( 0.34, 0.0, y - 0.1 * broad.b ) * 0.72 );
	vec2 slot = vec2( abs( abs( x - ${(BLOCK / 2).toFixed(1)} ) - 0.85 ), y );
	c *= 1.0 - 0.93 * line( slot.x, - 1.0, 0.2, w.x ) * line( y, - 1.0, 0.1, w.y );
	// The gap to the next block.
	float gap = min( x, ${BLOCK.toFixed(1)} - x );
	c *= ( 1.0 - 0.88 * line( gap, - 1.0, 0.011, w.x ) ) * mix( 0.82, 1.0, smoothstep( 0.0, 0.05 + w.x, gap ) );
	diffuseColor.rgb = c * mix( 1.0, 0.66, uWet );
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n	roughnessFactor = mix( roughnessFactor, 0.5, uWet );');
  };
  m.customProgramCacheKey = () => 'street-wall';
  return m;
}

/**
 * @param {Array}  frames   the centreline
 * @param {number} offset   metres from it to the face of the wall
 * @param {object} lap      { length, beside(s, side, off), bend(s) }: bend is
 *   the curvature at metre s, + when the road turns toward side +1
 */
export function addStreetWall(group, offset, lap) {
  const r = makeRandom('street wall'), at = [], turn = [], block = [], coat = [], index = [];
  const n = Math.round(lap.length / BLOCK), long = lap.length / n;
  for (const side of [1, -1]) {
    // Which blocks are painted, and in what: the outside of every real corner.
    const outside = Array.from({ length: n }, (_, i) => { let k = 0; for (const d of [0, 8, 16]) k = Math.max(k, -side * lap.bend((i + 0.5) * long + d)); return k > 0.011; });
    let scheme = 0, banner = -1, left = 0, gap = 5;
    for (let i = 0; i < n; i++) {
      const start = !outside[i] || (i > 0 && outside[i - 1]) ? 0 : 1; if (start) scheme = (scheme + 1) % SCHEMES.length;
      // Banners in runs of a few blocks between the painted parts.
      if (outside[i]) { banner = -1; left = 0; gap = 2; } else if (left > 0) left--; else if (gap > 0) { gap--; banner = -1; } else { banner = Math.floor(r() * BANNER.count); left = 5 + Math.floor(r() * 9); gap = r() < 0.4 ? 0 : 3 + Math.floor(r() * 7); }
      const tone = 0.93 + r() * 0.12, white = 0.66 * tone, paint = outside[i] ? SCHEMES[scheme][i & 1] : [white, white * 0.985, white * 0.95], scuff = Math.min(1, 0.12 + (outside[i] ? 0.45 + r() * 0.5 : 0) + r() * 0.16);
      const ends = [0, 1].map((e) => lap.beside((i + e) * long, side, offset));
      const dx = ends[1].x - ends[0].x, dz = ends[1].z - ends[0].z, l = Math.hypot(dx, dz), ox = ends[0].ox + ends[1].ox, oz = ends[0].oz + ends[1].oz, ol = Math.hypot(ox, oz);
      const tx = dx / l, tz = dz / l, out = [ox / ol, oz / ol];
      for (let f = 0; f + 1 < SECTION.length; f++) {
        const [d0, y0] = SECTION[f], [d1, y1] = SECTION[f + 1], len = Math.hypot(d1 - d0, y1 - y0), nd = -(y1 - y0) / len, ny = (d1 - d0) / len, first = at.length / 3, front = f <= 1;
        for (const [e, d, y] of [[0, d0, y0], [1, d0, y0], [1, d1, y1], [0, d1, y1]]) {
          const p = ends[e]; at.push(p.x + p.ox * d, y, p.z + p.oz * d); turn.push(Math.round(out[0] * nd * 127), Math.round(ny * 127), Math.round(out[1] * nd * 127), 0);
          block.push(e * BLOCK, front ? y : f === 2 ? HIGH + d : Math.max(y, 0.4), (i + e) * BLOCK * -side, front && f === 0 ? banner : -1);
          coat.push(...paint.map((v) => Math.round(Math.min(1, v) * 255)), Math.round((front ? scuff : 0) * 255));
        }
        // Wound to face the way its normal points, whichever side it is on.
        const cross = (tx * out[1] - tz * out[0]) < 0;
        index.push(...(cross ? [first, first + 1, first + 2, first, first + 2, first + 3] : [first, first + 2, first + 1, first, first + 3, first + 2]));
      }
    }
  }
  const g = new THREE.BufferGeometry(), set = (name, array, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(array, size, norm));
  set('position', new Float32Array(at), 3); set('normal', new Int8Array(turn), 4, true); set('uv', new Float32Array(at.length / 3 * 2), 2); set('block', new Float32Array(block), 4); set('coat', new Uint8Array(coat), 4, true);
  g.setIndex(new THREE.BufferAttribute(at.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
  const mesh = new THREE.Mesh(g, material()); mesh.name = 'street-wall'; mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
