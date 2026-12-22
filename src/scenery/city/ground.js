/**
 * The ground in town: pavement, streets, lawns and the lip of the quay, in one
 * mesh and one material. As on the other circuits a map says what lies where,
 * in distances and not in colours (see ground/map.js):
 *
 *   r  metres beyond the kerb: negative on a street, or on the circuit
 *   g  metres inside the edge of a lawn
 *   b  metres back from the edge of the quay
 *   a  metres from the middle of the street
 */
import * as THREE from 'three';
import { forest } from '../forest/crownLight.js';
import { makeCover, makeGritTexture, makePavingTexture, PAVING_M } from '../ground/textures.js';
import { within } from './plan.js';

const AREA = { x0: -180, z0: -340, x1: 972, z1: 396 }, CELL = 1;

function drawMap(frames, armco, plan) {
  const W = (AREA.x1 - AREA.x0) / CELL, H = (AREA.z1 - AREA.z0) / CELL, kerb = new Float32Array(W * H).fill(99), middle = new Float32Array(W * H).fill(99), lawn = new Float32Array(W * H).fill(-99), quay = new Float32Array(W * H).fill(99), wall = new Float32Array(W * H).fill(99);
  /** Every cell within `reach` of a stretch from a to b, with how far along it is and how far off. */
  function beside(ax, az, bx, bz, reach, see) {
    const l = Math.hypot(bx - ax, bz - az) || 1e-6, ux = (bx - ax) / l, uz = (bz - az) / l;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - AREA.x0) / CELL)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + reach - AREA.x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - AREA.z0) / CELL)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz) + reach - AREA.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = AREA.x0 + (i + 0.5) * CELL - ax, dz = AREA.z0 + (j + 0.5) * CELL - az;
      see(j * W + i, dx * ux + dz * uz, dx * uz - dz * ux, l);
    }
  }
  const n = frames.length;
  for (let k = 0; k < n; k++) {
    const a = frames[k].pos, b = frames[(k + 1) % n].pos;
    beside(a.x, a.z, b.x, b.z, armco + 22, (o, t, off, l) => { const d = Math.hypot(off, Math.max(0, -t, t - l)); wall[o] = Math.min(wall[o], d - armco); });
  }
  for (let o = 0; o < kerb.length; o++) if (wall[o] < 12) kerb[o] = wall[o] - 0.12;
  for (const s of plan.streets) beside(s.x, s.z, s.x + s.dx * s.length, s.z + s.dz * s.length, s.half + 9, (o, t, off, l) => {
    const across = Math.abs(off) - s.half, along = Math.max(-t, t - l), d = Math.hypot(Math.max(across, 0), Math.max(along, 0)) + Math.min(Math.max(across, along), 0);
    if (d < kerb[o]) { kerb[o] = d; middle[o] = Math.abs(off); }
  });
  // How far each cell is from an outline, on whichever side of it.
  const outline = (edge, closed, reach, into) => { for (let i = 0; i < edge.length - (closed ? 0 : 1); i++) { const [ax, az] = edge[i], [bx, bz] = edge[(i + 1) % edge.length]; beside(ax, az, bx, bz, reach, (o, t, off, l) => { const d = Math.hypot(off, Math.max(0, -t, t - l)); if (d < into[o]) into[o] = d; }); } };
  outline(plan.quay, false, 20, quay);
  const at = (o) => [AREA.x0 + (o % W + 0.5) * CELL, AREA.z0 + (Math.floor(o / W) + 0.5) * CELL];
  const solid = new Float32Array(W * H).fill(99);
  for (const b of plan.buildings) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), hx = c * b.w / 2, hz = -s * b.w / 2, mx = b.x - s * b.d / 2, mz = b.z - c * b.d / 2; beside(mx - hx, mz - hz, mx + hx, mz + hz, b.d / 2 + 8, (o, t, off, l) => { const p = Math.abs(off) - b.d / 2, q = Math.max(-t, t - l); solid[o] = Math.min(solid[o], Math.max(p, q)); }); }
  for (const g of plan.greens) {
    const edge = new Float32Array(W * H).fill(12), xs = g.edge.map((p) => p[0]), zs = g.edge.map((p) => p[1]); outline(g.edge, true, 12, edge);
    for (let j = Math.max(0, Math.floor(Math.min(...zs) - AREA.z0)); j < Math.min(H, Math.max(...zs) - AREA.z0); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs) - AREA.x0)); i < Math.min(W, Math.max(...xs) - AREA.x0); i++) {
      const o = j * W + i, [x, z] = at(o); if (!within(g.edge, x, z) || within(plan.loop, x, z) !== g.inner) continue;
      lawn[o] = Math.max(lawn[o], Math.min(edge[o], wall[o] - 5.4, kerb[o] - 3, solid[o] - 3.2, quay[o] - 10));
    }
  }
  // Paths across the lawns, two metres and a half wide.
  for (const [ax, az, bx, bz] of plan.paths) beside(ax, az, bx, bz, 8, (o, t, off, l) => { lawn[o] = Math.min(lawn[o], Math.hypot(off, Math.max(0, -t, t - l)) - 1.3); });

  const data = new Uint8Array(W * H * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let o = 0; o < W * H; o++) { data[o * 4] = byte((kerb[o] + 8) / 16); data[o * 4 + 1] = byte((lawn[o] + 8) / 16); data[o * 4 + 2] = byte(quay[o] / 16); data[o * 4 + 3] = byte(middle[o] / 8); }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(texture, { name: 'town-map', magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return texture;
}

function makeMaterial(map) {
  const grit = makeGritTexture(), paving = makePavingTexture(), cover = makeCover('grass');
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  Object.assign(material, { gritMap: grit, pavingMap: paving, coverMap: cover.texture, groundMap: map });    // own properties, so they are freed with it
  const uniforms = { gritMap: { value: grit }, pavingMap: { value: paving }, coverMap: { value: cover.texture }, tGround: { value: map }, uGround: { value: new THREE.Vector4(AREA.x0, AREA.z0, 1 / (AREA.x1 - AREA.x0), 1 / (AREA.z1 - AREA.z0)) }, uMean: { value: new THREE.Vector3(...cover.mean) }, uSunWorld: forest.uSunWorld };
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
uniform vec3 uMean;
float townLawn = 0.0, townFlag = 0.5;
// A line from a to b, as much of it as falls in a pixel w wide.
float line( const in float x, const in float a, const in float b, const in float w ) { return clamp( ( min( x + 0.5 * w, b ) - max( x - 0.5 * w, a ) ) / w, 0.0, 1.0 ); }
`)
      .replace('#include <map_fragment>', /* glsl */`{
	vec2 p = vLand.xz, m = ( p - uGround.xy ) * uGround.zw;
	vec4 at = texture2D( tGround, m ) * vec4( 16.0, 16.0, 16.0, 8.0 ) - vec4( 8.0, 8.0, 0.0, 0.0 );
	float w = max( length( vec2( length( dFdx( p ) ), length( dFdy( p ) ) ) ), 1e-3 );
	vec2 q = vec2( p.x * 0.9818 - p.y * 0.1899, p.x * 0.1899 + p.y * 0.9818 );       // square with the town
	vec4 grit = texture2D( gritMap, vec2( p.x * 0.87 + p.y * 0.5, p.y * 0.87 - p.x * 0.5 ) / 2.3 ), field = texture2D( gritMap, vec2( p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8 ) / 31.0 );
	vec4 flags = texture2D( pavingMap, q / ${PAVING_M.toFixed(1)} );
	float stained = texture2D( pavingMap, q.yx / 13.7 + 0.21 ).b; townFlag = flags.a;

	// Pavement: flags along the kerbs, and out in the open flags in bays, each
	// bay a shade of its own, with a course of small setts between them.
	vec2 cell = q / 7.2, bay = abs( fract( cell ) - 0.5 ) * 7.2; float bandsAway = min( 3.6 - bay.x, 3.6 - bay.y ), open = smoothstep( 4.4, 5.6, at.r );
	vec3 stone = mix( vec3( 0.375, 0.36, 0.335 ), vec3( 0.42, 0.395, 0.355 ), texture2D( gritMap, ( floor( cell ) + 0.5 ) * 0.1371 ).b * open ) * ( 0.42 + 0.93 * flags.r );
	stone = mix( stone, vec3( 0.3, 0.29, 0.272 ) * ( 0.5 + 0.82 * flags.g ), line( bandsAway, -1.0, 0.16, w ) * open );
	stone *= mix( vec3( 1.0 ), vec3( 0.7, 0.68, 0.64 ), smoothstep( 0.45, 0.95, stained ) * 0.8 ) * ( 0.88 + 0.24 * field.b );

	// The street: worn tarmac, patched where it was dug up, darker along the gutter.
	vec4 chips = texture2D( gritMap, vec2( p.x * 0.6 + p.y * 0.8, p.y * 0.6 - p.x * 0.8 ) / 0.83 );
	vec3 tar = vec3( 0.108, 0.107, 0.105 ) * ( 0.8 + 0.4 * chips.r ) * ( 0.84 + 0.2 * grit.b + 0.24 * field.a );
	tar *= mix( 1.0, 0.76, step( 0.63, texture2D( gritMap, floor( q / vec2( 2.6, 5.2 ) ) * 0.137 ).b ) * step( -9.0, at.r ) );
	tar *= mix( 0.7, 1.0, smoothstep( 0.0, 0.9, - at.r ) );
	float chipped = 0.55 + 0.45 * smoothstep( 0.3, 0.5, grit.b + 0.2 * grit.r );
	tar = mix( tar, vec3( 0.55, 0.38, 0.055 ), ( line( - at.r, 0.42, 0.52, w ) + line( - at.r, 0.66, 0.76, w ) ) * 0.85 * chipped );
	tar = mix( tar, vec3( 0.5, 0.49, 0.46 ), line( at.a, -0.06, 0.06, w ) * 0.75 * chipped );
	float street = line( at.r, -99.0, 0.0, w ); townFlag = mix( townFlag, 0.5, street );
	vec3 colour = mix( stone, tar, street );
	// Kerb stones, and the dark joint in front of them.
	colour = mix( colour, vec3( 0.43, 0.42, 0.395 ) * ( 0.72 + 0.4 * grit.r ), line( at.r, 0.0, 0.26, w ) );
	colour *= 1.0 - 0.6 * line( at.r, -0.06, 0.0, w );
	// The edge of the quay: a course of big pale stones and a drain behind them.
	colour = mix( colour, vec3( 0.45, 0.44, 0.41 ) * ( 0.75 + 0.35 * grit.r ) * ( 1.0 - 0.5 * line( fract( ( q.x + q.y ) / 1.5 ) * 1.5, 0.0, 0.03, w ) ), line( at.b, -1.0, 1.1, w ) );
	colour *= 1.0 - 0.75 * line( at.b, 1.5, 1.72, w );

	// Lawn, inside a stone edging.
	float lawn = line( at.g, 0.0, 99.0, w );
	if ( lawn > 0.0 ) {
		vec3 near = texture2D( coverMap, p / ${cover.metres.toFixed(2)} ).rgb; vec4 drift = texture2D( gritMap, vec2( p.x * 0.95 - p.y * 0.31, p.y * 0.95 + p.x * 0.31 ) / 7.9 );
		float growth = 1.0 + ( grit.b - 0.5 ) * 0.3 + ( drift.a - 0.5 ) * 0.34 + ( field.b - 0.5 ) * 0.36, dry = smoothstep( 0.5, 0.85, field.a * 0.6 + drift.b * 0.4 );
		vec3 turf = near * mix( vec3( 1.16, 1.34, 1.1 ), vec3( 1.7, 1.54, 1.2 ), dry * 0.7 ) * growth * ( 1.0 + 0.055 * sign( sin( q.x * 1.75 ) ) );
		vec3 soil = vec3( 0.2, 0.145, 0.09 ) * ( 0.5 + 0.8 * grit.r );
		turf = mix( soil, turf, smoothstep( 0.04, 0.4, at.g + ( grit.a - 0.5 ) * 0.4 ) );
		colour = mix( colour, turf, lawn ); townLawn = lawn;
	}
	colour = mix( colour, vec3( 0.4, 0.39, 0.36 ) * ( 0.75 + 0.35 * grit.r ), line( at.g, -0.16, 0.02, w ) );
	diffuseColor.rgb = colour;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n	roughnessFactor = mix( roughnessFactor, 0.97, townLawn );');
  };
  material.customProgramCacheKey = () => 'town-ground';
  return material;
}

/** The land side of the quay, as one sheet with the bay left out. */
export function addTownGround(group, frames, armco, plan) {
  const FAR = 3200, edge = [...plan.quay, [-FAR, -900], [-FAR, FAR], [FAR, FAR], [FAR, 420]].map(([x, z]) => new THREE.Vector2(x, z));
  const triangles = THREE.ShapeUtils.triangulateShape(edge, []), at = new Float32Array(edge.length * 3), up = new Float32Array(edge.length * 3), index = [];
  edge.forEach((p, i) => { at.set([p.x, 0, p.y], i * 3); up[i * 3 + 1] = 1; });
  for (const [a, b, c] of triangles) { const turn = (edge[b].x - edge[a].x) * (edge[c].y - edge[a].y) - (edge[b].y - edge[a].y) * (edge[c].x - edge[a].x); index.push(a, ...(turn < 0 ? [b, c] : [c, b])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(edge.length * 2), 2)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, makeMaterial(drawMap(frames, armco, plan)));
  mesh.name = 'town-ground'; mesh.position.y = -0.02; mesh.receiveShadow = true; mesh.userData.wet = 'paving';
  group.add(mesh);
  return mesh;
}
