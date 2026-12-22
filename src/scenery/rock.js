/**
 * Rock, for whatever is made of it: the ranges on the skyline (mountains.js),
 * buttes near the track (mesas.js), and the boulders lying about.
 *
 * They share one tile of jointed, bedded, stained stone, painted once on the
 * GPU, and one set of beds for the desert plateau, so a butte and the cliff a
 * mile behind it show the same layers at the same heights.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { wet } from '../rain/shared.js';
import { crownLights, forest } from './forest/crownLight.js';
import { fractalNoise } from './noise.js';
import { brush, canvasFor, NOISE_GLSL, paint } from './paint.js';
import { rand } from './rng.js';

const TILE = 512;

/**
 * A rock face, 0 to 1 across and up it: chimneys and ribs, beds, and planes it
 * has broken along. Red and green hold which way the surface leans, blue how
 * much sky reaches into it, alpha its stains.
 */
const rockShader = /* glsl */`
precision highp float; precision highp int;
layout( location = 0 ) out vec4 result;
${NOISE_GLSL}
// Broken faces: each cell is a plane with a tilt of its own.
float planes( vec2 p, ivec2 n ) {
	vec2 i = floor( p ), f = p - i; float best = 9.0, h = 0.0;
	for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
		ivec2 c = wrapped( ivec2( i ) + ivec2( x, y ), n );
		vec2 to = f - vec2( x, y ) - vec2( chance( c ), chance( c + 57 ) ) * 0.95; float d = dot( to, to );
		if ( d < best ) { best = d; h = chance( c + 23 ) * 0.7 + dot( to, spoke( c + 91 ) ) * 0.9; }
	}
	return h;
}
float rough( vec2 p, int n, int octaves ) { float s = 0.0, a = 0.5; for ( int i = 0; i < octaves; i ++ ) { s += a * waves( p * float( n ), n ).x; n *= 2; a *= 0.55; } return s; }
float relief( vec2 p, out float open ) {
	vec2 bent = p + vec2( 0.030 * waves( p * 4.0, 4 ).x + 0.012 * waves( p * 11.0, 11 ).x, 0.022 * waves( p.yx * 5.0, 5 ).x );
	// Water runs down it: clefts, wide ones and narrow ones, none of them long.
	float c1 = abs( waves( bent * vec2( 9.0, 2.0 ), ivec2( 9, 2 ) ).x ), c2 = abs( waves( bent * vec2( 21.0, 6.0 ), ivec2( 21, 6 ) ).x ), c3 = abs( waves( bent * vec2( 47.0, 17.0 ), ivec2( 47, 17 ) ).x );
	float cleft = min( 1.0, c1 * 3.2 ), narrow = min( 1.0, c2 * 3.0 ), thin = min( 1.0, c3 * 2.8 );
	float bed = bent.y * 9.0 + 0.7 * waves( vec2( p.x * 3.0, p.y * 2.0 ), ivec2( 3, 2 ) ).x, k = floor( bed ), ledge = smoothstep( 0.0, 0.25, fract( bed ) - 0.55 * chance( ivec2( int( mod( k, 9.0 ) ), 5 ) ) );
	open = ( 0.45 + 0.55 * smoothstep( 0.0, 0.5, cleft ) ) * ( 0.68 + 0.32 * smoothstep( 0.0, 0.5, narrow ) ) * ( 0.82 + 0.18 * thin );
	return sqrt( cleft ) * 0.75 + sqrt( narrow ) * 0.34 + thin * 0.12 + ledge * 0.20
		+ planes( bent * vec2( 11.0, 8.0 ), ivec2( 11, 8 ) ) * 0.42 + planes( bent * vec2( 31.0, 24.0 ), ivec2( 31, 24 ) ) * 0.17 + rough( p, 9, 5 ) * 0.7;
}
void main() {
	vec2 p = ( gl_FragCoord.xy ) / ${TILE.toFixed(1)}; float e = 1.0 / ${TILE.toFixed(1)}, open, _;
	float h = relief( p, open ), hx = relief( p + vec2( e, 0.0 ), _ ), hy = relief( p + vec2( 0.0, e ), _ );
	vec2 lean = clamp( vec2( h - hx, h - hy ) * 6.0, - 1.0, 1.0 );
	float streaks = rough( vec2( p.x * 5.0, p.y + 0.03 * rough( p, 4, 2 ) ), 5, 4 ), blots = rough( p + 0.31, 3, 4 );
	result = vec4( lean * 0.5 + 0.5, open * ( 0.9 + 0.4 * rough( p, 16, 3 ) ), 0.5 + 0.5 * streaks + 0.55 * blots );
}`;

export const rockTile = { value: null };       // kept between circuits
export function paintRock(renderer) {
  if (rockTile.value) return;
  const target = canvasFor(TILE, TILE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  rockTile.value = paint(renderer, target, brush(rockShader, {}));
}

/** The plateau's beds by height in metres; `stain` is the tile's alpha there. */
export const STRATA_GLSL = /* glsl */`
const vec3 SAND_LOW = vec3( 0.35, 0.215, 0.115 ), SAND_HIGH = vec3( 0.42, 0.30, 0.175 );
vec3 strata( const in float y, const in float stain ) {
	float bed = y / 7.5 + ( stain - 0.5 ) * 0.5;
	float beds = mix( fract( sin( floor( bed ) * 91.7 ) * 437.5 ), fract( sin( floor( bed + 1.0 ) * 91.7 ) * 437.5 ), smoothstep( 0.7, 1.0, fract( bed ) ) );
	return mix( vec3( 0.27, 0.105, 0.058 ), vec3( 0.47, 0.245, 0.135 ), beds ) * ( 0.62 + 0.76 * stain );
}
`;

/**
 * Replaces the lights of a Lambert material that knows its own light: how much
 * sun reaches the spot, how much sky it sees, how shut in the stone is by its
 * own cracks, and the light that comes back off sunlit ground, as expressions.
 * Expects a world normal `n`.
 */
export const ROCK_LIGHT_GLSL = (sun, sky, shut, bounce) => /* glsl */`
	#if NUM_DIR_LIGHTS > 0
		reflectedLight.directDiffuse = directionalLights[ 0 ].color * saturate( dot( n, uSunWorld ) ) * ( ${sun} ) * mix( 1.0, ${shut}, 0.6 ) * RECIPROCAL_PI * diffuseColor.rgb;
	#endif
	vec3 around = PI * 0.38 * mix( uSkyDown, uSkyUp, 0.5 + 0.5 * n.y );
	#if NUM_HEMI_LIGHTS > 0
		around += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, 0.5 + 0.5 * n.y );
	#endif
	float open = ${sky};
	reflectedLight.indirectDiffuse = ( around * open + ( ${bounce} ) * ( 1.0 - open ) ) * ( ${shut} ) * RECIPROCAL_PI * diffuseColor.rgb;`;

/**
 * Normals for broken stone. Faces that meet at a gentle angle share one; at an
 * edge each keeps its own. `extra` holds other per-vertex values to carry
 * along, as { name: { array, size, type } }.
 */
export function creased(position, index, extra = {}, degrees = 34) {
  const cos = Math.cos(THREE.MathUtils.degToRad(degrees)), faces = index.length / 3, count = position.length / 3;
  const normal = new Float32Array(faces * 3), unit = new Float32Array(faces * 3), start = new Uint32Array(count + 1), corners = new Uint32Array(index.length);
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [index[f * 3] * 3, index[f * 3 + 1] * 3, index[f * 3 + 2] * 3];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2], vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) { normal[f * 3 + k] = n[k]; unit[f * 3 + k] = n[k] / l; }
  }
  for (const v of index) start[v + 1]++;
  for (let v = 0; v < count; v++) start[v + 1] += start[v];
  const fill = start.slice();
  for (let i = 0; i < index.length; i++) corners[fill[index[i]]++] = i;

  const from = [], normals = [], indices = new Uint32Array(index.length);
  for (let v = 0; v < count; v++) {
    const groups = [];
    for (let i = start[v]; i < start[v + 1]; i++) {
      const f = Math.floor(corners[i] / 3) * 3;
      let g = groups.find((o) => o.x * unit[f] + o.y * unit[f + 1] + o.z * unit[f + 2] > cos);
      if (!g) groups.push(g = { x: unit[f], y: unit[f + 1], z: unit[f + 2], sum: [0, 0, 0], id: from.length + groups.length });
      for (let k = 0; k < 3; k++) g.sum[k] += normal[f + k];
      indices[corners[i]] = g.id;
    }
    for (const g of groups) { const l = Math.hypot(...g.sum) || 1; from.push(v); normals.push(g.sum[0] / l * 127, g.sum[1] / l * 127, g.sum[2] / l * 127, 0); }
  }
  const geometry = new THREE.BufferGeometry(), gather = (array, size, Type) => { const out = new Type(from.length * size); from.forEach((v, i) => { for (let k = 0; k < size; k++) out[i * size + k] = array[v * size + k]; }); return out; };
  geometry.setAttribute('position', new THREE.BufferAttribute(gather(position, 3, Float32Array), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(normals), 4, true));
  for (const [name, { array, size, type = Float32Array }] of Object.entries(extra)) geometry.setAttribute(name, new THREE.BufferAttribute(gather(array, size, type), size, type !== Float32Array));
  geometry.setIndex(new THREE.BufferAttribute(from.length > 65535 ? indices : Uint16Array.from(indices), 1));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

// ---------------------------------------------------------------- boulders

// A block that has come off a wall. Rock splits along three sets of joints that
// cross nearly square, so it starts as a rough box; then corners have broken
// off it, and its faces have flaked in steps. About a metre from middle to side.
function block({ detail, corners, sharp, chips }) {
  const cuts = [], turn = new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.7, 0, (rand() - 0.5) * 0.7));
  const cut = (x, y, z, h) => cuts.push({ n: new THREE.Vector3(x, y, z).normalize().applyQuaternion(turn), h });
  const skew = () => (rand() - 0.5) * 0.44;
  for (const [x, y, z, h] of [[1, 0, 0, 0.84], [0, 1, 0, 0.60], [0, 0, 1, 0.72]]) for (const side of [1, -1]) cut(x * side + skew(), y * side + skew(), z * side + skew(), h * (0.82 + 0.3 * rand()));
  for (let i = 0; i < corners; i++) { const a = rand() * Math.PI * 2, up = 0.75 * rand() ** 0.7 * (rand() < 0.8 ? 1 : -1); cut(Math.cos(a), up, Math.sin(a), 0.66 + 0.24 * rand()); }
  // Where it is depends on every cut near that spot, so an edge is as round as
  // `sharp` makes it, and so is the way the surface faces there: lit from that,
  // the triangles do not show.
  const seed = rand() * 50, ball = new THREE.IcosahedronGeometry(1, detail);
  ball.deleteAttribute('normal'); ball.deleteAttribute('uv');
  const g = mergeVertices(ball, 1e-4), at = g.getAttribute('position'), d = new THREE.Vector3(), normal = new Int8Array(at.count * 4), out = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    d.fromBufferAttribute(at, i).normalize(); out.set(0, 0, 0);
    let sum = 0; cuts.forEach(({ n, h }, k) => {
      const c = d.dot(n); if (c <= 0.05) return;
      // No edge runs quite straight, no face is quite flat.
      const wander = 1 + chips * (fractalNoise(d.x * 2.4 + seed + k * 7.1, d.z * 2.4 + d.y * 2.9 - seed, 3) - 0.5), w = Math.exp(-sharp * h * wander / c);
      sum += w; out.addScaledVector(n, w);
    });
    const r = Math.min(1.36, -Math.log(sum) / sharp);
    out.normalize(); normal.set([out.x * 127, out.y * 127, out.z * 127, 0], i * 4);
    at.setXYZ(i, d.x * r, Math.max(d.y * r, -0.5), d.z * r);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', at); geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); geometry.setIndex(g.index);
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  ball.dispose();
  return geometry;
}

/** How a boulder's stone is coloured, from the tile (`tex`) and the way it faces. */
const LOOKS = {
  // Grey limestone: pale lichen, moss where water stands, dark where it runs.
  alpine: /* glsl */`
	vec3 stone = mix( vec3( 0.20, 0.20, 0.19 ), vec3( 0.47, 0.46, 0.43 ), clamp( 0.5 + stain * 1.2, 0.0, 1.0 ) );
	stone = mix( stone, vec3( 0.56, 0.56, 0.50 ), 0.8 * smoothstep( 0.16, 0.26, coarse.a - 0.5 + ( tex.a - 0.5 ) * 0.5 ) );
	float moss = smoothstep( 0.02, 0.2, n.y * 0.34 - 0.30 - stain * 1.5 + ( 1.0 - tex.b ) * 0.5 );
	stone = mix( stone, mix( vec3( 0.05, 0.046, 0.02 ), vec3( 0.105, 0.095, 0.036 ), tex.a ), moss * 0.8 ); lumpy = mix( 1.0, 0.45, moss );
	stone = mix( vec3( 0.13, 0.115, 0.08 ), stone, smoothstep( 0.0, 0.15, vLow + stain * 0.12 ) );`,
  // Fallen sandstone, sand lying on its flats.
  desert: /* glsl */`
	vec3 stone = mix( vec3( 0.22, 0.095, 0.055 ), vec3( 0.46, 0.25, 0.145 ), clamp( 0.5 + stain * 1.3, 0.0, 1.0 ) );
	float dust = smoothstep( 0.62, 0.95, n.y + stain * 0.5 ) * 0.8;
	stone = mix( stone, vec3( 0.42, 0.30, 0.19 ), max( dust, 1.0 - smoothstep( 0.0, 0.3, vLow + stain * 0.25 ) ) ); lumpy = 1.0 - 0.6 * dust;`,
};

function stoneMaterial(look) {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, { tRock: rockTile, uWet: wet.uWet });
    const vary = 'varying vec3 vStone, vOut; varying float vLow;\n';
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${vary}void main() {`)
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
	mat4 rock = modelMatrix * instanceMatrix;
	vStone = ( rock * vec4( position, 1.0 ) ).xyz; vOut = mat3( rock ) * ( normal / vec3( dot( rock[ 0 ], rock[ 0 ] ), dot( rock[ 1 ], rock[ 1 ] ), dot( rock[ 2 ], rock[ 2 ] ) ) );
	vLow = ( position.y + 0.16 ) * length( rock[ 1 ].xyz );`);
    shader.fragmentShader = crownLights(shader.fragmentShader)
      .replace('void main() {', /* glsl */`uniform sampler2D tRock; uniform float uWet;\n${vary}
void main() {
	float crownSunlit = 1.0; crownLeaf = 0.0;
	vec3 n = normalize( vOut ), toward = abs( n ); toward *= toward; toward *= toward; toward /= toward.x + toward.y + toward.z;`)
      .replace('#include <map_fragment>', /* glsl */`
	// The tile from three sides, at two sizes. Laid on its side: a block that
	// has come away shows its beds, not the clefts water cuts down a wall.
	vec4 a = texture2D( tRock, vStone.yz / 4.7 ), b = texture2D( tRock, vStone.xz / 4.7 + 0.4 ), c = texture2D( tRock, vStone.yx / 4.7 + 0.7 );
	vec4 tex = a * toward.x + b * toward.y + c * toward.z, coarse = toward.x > toward.z ? texture2D( tRock, vStone.yz / 13.0 + 0.2 ) : texture2D( tRock, vStone.yx / 13.0 + 0.2 );
	float stain = ( tex.a - 0.5 ) * 0.6 + ( coarse.a - 0.5 ) * 0.6, lumpy = 1.0;
	${LOOKS[look]}
	diffuseColor.rgb = stone * mix( vec3( 1.0 ), vColor, 1.0 ) * mix( 1.0, 0.5, uWet );
	vec3 bump = vec3( 0.0, a.r, a.g ) * toward.x + vec3( b.r, 0.0, b.g ) * toward.y + vec3( c.g, c.r, 0.0 ) * toward.z - 0.5 * vec3( toward.y + toward.z, toward.x + toward.z, toward.x + toward.y );
	n = normalize( n + bump * 1.5 * lumpy );
	// The foot of a stone sees half as much sky, and the lit grass round it.
	crownAo = mix( 1.0, tex.b, 0.5 * lumpy ) * mix( 0.62, 1.12, smoothstep( - 0.05, 0.45, vLow ) );`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );\n\tvec3 nonPerturbedNormal = normal;')
      // Wet stone throws the sky back at a low angle.
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
	float glance = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ); glance *= glance;
	reflectedLight.indirectSpecular += uWet * uSkyUp * crownAo * ( 0.03 + 0.5 * glance * glance * glance );`)
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular + totalEmissiveRadiance;');
  };
  material.customProgramCacheKey = () => `stone-${look}`;
  return material;
}

const SQUARE = 230;           // m, side of the square whose stones are drawn together

/**
 * Stand rocks up. A spot is { x, y, z, size, far?, tint? }, `size` about half
 * the rock's width in metres; its foot goes into the ground by itself. A `far`
 * one is never seen close to.
 */
export function layRocks(parent, name, spots, look) {
  if (!spots.length) return;
  const big = Array.from({ length: 5 }, () => block({ detail: 6, corners: 6, sharp: 40, chips: 0.30 }));
  const small = Array.from({ length: 3 }, () => block({ detail: 2, corners: 3, sharp: 26, chips: 0.20 }));
  const material = stoneMaterial(look), squares = new Map();
  for (const s of spots) {
    const key = `${Math.floor(s.x / SQUARE)},${Math.floor(s.z / SQUARE)},${s.size > (s.far ? 1.7 : 0.6) ? Math.floor(rand() * 2) : 'small'}`;
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key).push(s);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color();
  let shape = 0;
  for (const [key, list] of squares) {
    const kinds = key.endsWith('small') ? small : big, mesh = new THREE.InstancedMesh(kinds[shape++ % kinds.length], material, list.length);
    mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
    list.forEach((s, i) => {
      const { size } = s;
      scale.set(size * (0.8 + 0.5 * rand()), size * (0.62 + 0.5 * rand()), size * (0.8 + 0.5 * rand()));
      e.set((rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
      m.compose(at.set(s.x, s.y + scale.y * 0.13, s.z), q.setFromEuler(e), scale);
      const k = 0.82 + 0.36 * rand(), warm = (rand() - 0.5) * 0.1;
      const [tr, tg, tb] = s.tint ?? [1, 1, 1];
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, colour.setRGB(k * (1 + warm) * tr, k * tg, k * (1 - warm) * tb));
    });
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
}
