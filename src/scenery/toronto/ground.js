/**
 * The ground at Exhibition Place, in one mesh and one material. A map says
 * what lies where, in distances and not in colours (see ../ground/map.js):
 *
 *   r  metres beyond a kerb: negative on a street, a car park or the circuit
 *   g  metres inside the edge of a lawn
 *   b  metres beyond the edge of a path: negative on it
 *   a  metres from the middle of a street that has a line down it
 *
 * What is none of these is the old asphalt the fair stands on.
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';
import { makeCover, makeGritTexture, makePavingTexture, PAVING_M } from '../ground/textures.js';
import { AREA, bounds } from './plan.js';

const CELL = 1;

function drawMap(frames, armco, plan) {
  const W = (AREA.x1 - AREA.x0) / CELL, H = (AREA.z1 - AREA.z0) / CELL, field = (v) => new Float32Array(W * H).fill(v), kerb = field(99), middle = field(99), lawn = field(-99), path = field(99), wall = field(99);
  /** Every cell within `reach` of the stretch from a to b, with how far it is from it and from its line. */
  function beside(ax, az, bx, bz, reach, see) {
    const l = Math.hypot(bx - ax, bz - az) || 1e-6, ux = (bx - ax) / l, uz = (bz - az) / l;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - AREA.x0) / CELL)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + reach - AREA.x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - AREA.z0) / CELL)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz) + reach - AREA.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = AREA.x0 + (i + 0.5) * CELL - ax, dz = AREA.z0 + (j + 0.5) * CELL - az, t = dx * ux + dz * uz; see(j * W + i, Math.hypot(dx * uz - dz * ux, Math.max(0, -t, t - l))); }
  }
  const along = (line, reach, see, shut = false) => { for (let i = shut ? 0 : 1; i < line.length; i++) { const a = line[(i + line.length - 1) % line.length], b = line[i]; beside(a[0], a[1], b[0], b[1], reach, see); } };
  /** Metres inside an outline, up to `most`. */
  function inside(edge, most, see) {
    const b = bounds(edge); if (b.x1 < AREA.x0 || b.x0 > AREA.x1 || b.z1 < AREA.z0 || b.z0 > AREA.z1) return;
    const far = new Map(); along(edge, most, (o, d) => { if (d < (far.get(o) ?? most)) far.set(o, d); }, true);
    for (let j = Math.max(0, Math.floor((b.z0 - AREA.z0) / CELL)); j < Math.min(H, (b.z1 - AREA.z0) / CELL); j++) {
      const z = AREA.z0 + (j + 0.5) * CELL, cuts = []; for (let i = 0, k = edge.length - 1; i < edge.length; k = i++) { const [xi, zi] = edge[i], [xk, zk] = edge[k]; if ((zi > z) !== (zk > z)) cuts.push((xk - xi) * (z - zi) / (zk - zi) + xi); }
      cuts.sort((p, q) => p - q);
      for (let c = 0; c + 1 < cuts.length; c += 2) for (let i = Math.max(0, Math.ceil((cuts[c] - AREA.x0) / CELL - 0.5)); i < Math.min(W, (cuts[c + 1] - AREA.x0) / CELL - 0.5); i++) { const o = j * W + i; see(o, far.get(o) ?? most); far.delete(o); }
    }
    for (const [o, d] of far) see(o, -d);        // just outside
  }
  const n = frames.length;
  for (let k = 0; k < n; k++) { const a = frames[k].pos, b = frames[(k + 1) % n].pos; beside(a.x, a.z, b.x, b.z, armco + 12, (o, d) => { wall[o] = Math.min(wall[o], d - armco); }); }
  for (const { half, line, one } of plan.streets) along(line, half + 9, (o, d) => { if (d - half < kerb[o]) { kerb[o] = d - half; middle[o] = half > 4 && !one ? d : 99; } });
  for (const lot of plan.lots) inside(lot, 8, (o, d) => { if (-d < kerb[o]) kerb[o] = -d; });
  for (let o = 0; o < kerb.length; o++) if (wall[o] < 1.2) { kerb[o] = Math.min(kerb[o], wall[o] - 0.9); if (wall[o] < 0.6) middle[o] = 99; }
  for (const { half, line } of plan.paths) along(line, half + 9, (o, d) => { path[o] = Math.min(path[o], d - half); });
  for (const edge of [...plan.lawns, ...plan.woods, ...plan.pitches]) inside(edge, 9, (o, d) => { lawn[o] = Math.max(lawn[o], d); });
  // The pits stand on asphalt, whatever grows there the rest of the year.
  inside(plan.paved, 9, (o, d) => { if (d > -0.5) lawn[o] = -8; else lawn[o] = Math.min(lawn[o], -d - 0.5); });
  for (let o = 0; o < kerb.length; o++) lawn[o] = Math.min(lawn[o], kerb[o] - 0.3, wall[o] - 1.9, path[o] - 0.05);

  const data = new Uint8Array(W * H * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let o = 0; o < W * H; o++) { data[o * 4] = byte((kerb[o] + 8) / 16); data[o * 4 + 1] = byte((lawn[o] + 8) / 16); data[o * 4 + 2] = byte((path[o] + 8) / 16); data[o * 4 + 3] = byte(middle[o] / 8); }
  // Beyond the edge of the map the same goes on for ever: bare ground, not a smear of whatever stopped there.
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (i < 2 || j < 2 || i > W - 3 || j > H - 3) data.set([255, 200, 255, 255], (j * W + i) * 4);
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(texture, { name: 'exhibition-map', magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return texture;
}

function makeMaterial(map) {
  const grit = makeGritTexture(), paving = makePavingTexture(), cover = makeCover('grass');
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  Object.assign(material, { gritMap: grit, pavingMap: paving, coverMap: cover.texture, groundMap: map });    // own properties, so they are freed with it
  const uniforms = { gritMap: { value: grit }, pavingMap: { value: paving }, coverMap: { value: cover.texture }, tGround: { value: map }, uGround: { value: new THREE.Vector4(AREA.x0, AREA.z0, 1 / (AREA.x1 - AREA.x0), 1 / (AREA.z1 - AREA.z0)) }, uSunWorld: forest.uSunWorld };
  material.defines = { ...material.defines, WET_LAWN: 1 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLand;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLand = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
varying vec3 vLand;
uniform sampler2D gritMap, pavingMap, coverMap, tGround;
uniform vec4 uGround;
float townLawn = 0.0, townFlag = 0.5;
// A line from a to b, as much of it as falls in a pixel w wide.
float line( const in float x, const in float a, const in float b, const in float w ) { return clamp( ( min( x + 0.5 * w, b ) - max( x - 0.5 * w, a ) ) / w, 0.0, 1.0 ); }
`)
      .replace('#include <map_fragment>', /* glsl */`{
	vec2 p = vLand.xz, m = ( p - uGround.xy ) * uGround.zw;
	vec4 at = texture2D( tGround, m ) * vec4( 16.0, 16.0, 16.0, 8.0 ) - vec4( 8.0, 8.0, 8.0, 0.0 );
	float w = max( length( vec2( length( dFdx( p ) ), length( dFdy( p ) ) ) ), 1e-3 );
	vec4 grit = texture2D( gritMap, vec2( p.x * 0.87 + p.y * 0.5, p.y * 0.87 - p.x * 0.5 ) / 2.3 ), field = texture2D( gritMap, vec2( p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8 ) / 31.0 ), broad = texture2D( gritMap, p.yx / 83.0 + 0.37 );
	vec4 chips = texture2D( gritMap, vec2( p.x * 0.6 + p.y * 0.8, p.y * 0.6 - p.x * 0.8 ) / 0.83 );

	// Asphalt that has had many winters: pale, patched in long strips, and
	// cracked, with the cracks filled in black.
	float worn = 0.8 + 0.4 * chips.r;
	vec3 old = vec3( 0.188, 0.184, 0.174 ) * worn * ( 0.78 + 0.22 * grit.b + 0.36 * field.a ) * ( 0.88 + 0.26 * broad.b );
	vec2 cell = floor( p / vec2( 7.3, 23.0 ) ); float patched = texture2D( gritMap, ( cell + 0.5 ) * 0.1371 ).b;
	old *= mix( 1.0, 0.72, step( 0.66, patched ) );
	float bent = ( grit.a - 0.5 ) * 0.5 + ( field.b - 0.5 ) * 3.0; vec2 crack = abs( fract( ( p + vec2( bent, - bent ) ) / vec2( 11.7, 9.1 ) ) - 0.5 ) * vec2( 11.7, 9.1 );
	float tarred = max( line( crack.x, - 1.0, 0.035, w ), line( crack.y, - 1.0, 0.03, w ) ) * step( 0.42, field.a );
	vec3 tar = vec3( 0.122, 0.121, 0.118 ) * worn * ( 0.82 + 0.2 * grit.b + 0.3 * field.a );
	tar *= mix( 0.74, 1.0, smoothstep( 0.0, 0.7, - at.r ) );
	float street = line( at.r, - 99.0, 0.0, w );
	vec3 colour = mix( old, tar, street * step( - 7.5, at.r ) * 0.75 );
	colour *= 1.0 - 0.6 * tarred;
	// One yellow line down the middle, worn through where wheels cross it.
	colour = mix( colour, vec3( 0.52, 0.35, 0.05 ), line( at.a, - 0.075, 0.075, w ) * ( 0.45 + 0.5 * smoothstep( 0.3, 0.5, grit.b + 0.2 * grit.r ) ) );

	// Pavements and paths: concrete cast in place, a joint every metre and a half.
	float walk = max( line( at.r, 0.0, 2.3, w ), line( at.b, - 99.0, 0.0, w ) * ( 1.0 - street ) );
	vec2 slab = abs( fract( p / 1.55 ) - 0.5 ) * 1.55, big = floor( p / 1.55 );
	vec3 poured = vec3( 0.4, 0.388, 0.36 ) * ( 0.84 + 0.2 * grit.r ) * ( 0.86 + 0.24 * texture2D( gritMap, ( big + 0.5 ) * 0.0931 ).b ) * mix( 1.0, 0.74, smoothstep( 0.5, 0.95, field.b * 0.6 + broad.a * 0.5 ) );
	poured *= 1.0 - 0.45 * max( line( 0.775 - slab.x, - 1.0, 0.012, w ), line( 0.775 - slab.y, - 1.0, 0.012, w ) );
	colour = mix( colour, poured, walk );
	colour = mix( colour, vec3( 0.43, 0.42, 0.395 ) * ( 0.76 + 0.36 * grit.r ), line( at.r, 0.0, 0.2, w ) );
	colour *= 1.0 - 0.55 * line( at.r, - 0.07, 0.0, w );

	// Lawn. Mown, but a public one: thin and trodden at its edges, dry in places by August.
	float lawn = line( at.g, 0.0, 99.0, w );
	if ( lawn > 0.0 ) {
		vec3 near = texture2D( coverMap, p / ${cover.metres.toFixed(2)} ).rgb; vec4 drift = texture2D( gritMap, vec2( p.x * 0.95 - p.y * 0.31, p.y * 0.95 + p.x * 0.31 ) / 7.9 );
		float growth = 1.0 + ( grit.b - 0.5 ) * 0.3 + ( drift.a - 0.5 ) * 0.4 + ( field.b - 0.5 ) * 0.42, dry = smoothstep( 0.42, 0.82, field.a * 0.6 + drift.b * 0.4 );
		vec3 turf = near * mix( vec3( 1.2, 1.3, 1.06 ), vec3( 1.95, 1.6, 1.24 ), dry * 0.85 ) * growth;
		vec3 soil = vec3( 0.225, 0.175, 0.115 ) * ( 0.5 + 0.8 * grit.r );
		turf = mix( soil, turf, smoothstep( 0.0, 0.55, at.g + ( grit.a - 0.5 ) * 0.9 + ( drift.r - 0.4 ) * 0.5 ) );
		colour = mix( colour, turf, lawn ); townLawn = lawn;
	}
	townFlag = 0.5 + 0.0 * texture2D( pavingMap, p / ${PAVING_M.toFixed(1)} ).a;
	diffuseColor.rgb = colour;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n	roughnessFactor = mix( roughnessFactor, 0.97, townLawn );');
  };
  material.customProgramCacheKey = () => 'exhibition-ground';
  return material;
}

/** A flat sheet over an outline at height y. */
export function flatSheet(edge, y) {
  const outline = edge.map(([x, z]) => new THREE.Vector2(x, z)), at = new Float32Array(edge.length * 3), up = new Float32Array(edge.length * 3), index = [];
  edge.forEach(([x, z], i) => { at.set([x, y, z], i * 3); up[i * 3 + 1] = 1; });
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, [])) { const turn = (outline[b].x - outline[a].x) * (outline[c].y - outline[a].y) - (outline[b].y - outline[a].y) * (outline[c].x - outline[a].x); index.push(a, ...(turn < 0 ? [b, c] : [c, b])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(edge.length * 2), 2)); g.setIndex(index);
  return g;
}

/** The land, as far as the edge of the lake. */
export function addExhibitionGround(group, frames, armco, plan) {
  const FAR = 3600, shore = plan.shore, first = shore[0], last = shore[shore.length - 1];
  const edge = [...shore, [last[0], FAR], [FAR, FAR], [FAR, -FAR], [Math.max(first[0], 200), -FAR], [first[0], first[1] - 1]];
  const mesh = new THREE.Mesh(flatSheet(edge, 0), makeMaterial(drawMap(frames, armco, plan)));
  mesh.name = 'town-ground'; mesh.position.y = -0.02; mesh.receiveShadow = true; mesh.userData.wet = 'paving'; group.add(mesh);
  return mesh;
}
