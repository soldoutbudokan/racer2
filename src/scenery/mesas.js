/**
 * Buttes, mesas and spires within reach of a desert circuit.
 *
 * Each is what is left of the plateau behind it (mountains.js), so they carry
 * the same beds at the same heights. From the top down:
 *
 *   wall    hard rock: one or two great beds that stand sheer, with thin ones
 *           between that have weathered back. Upright joints split it into
 *           blocks, each a little in front of or behind the next, but few run
 *           through more than one bed, and here and there the upper part of a
 *           block has fallen and left a shelf
 *   apron   everything the wall has shed, lying as steep as it will lie, with
 *           the edges of harder beds showing through it and gullies run down it
 *
 * Wall and apron are one skin of columns and rows. Whether the sun reaches a
 * spot past its own shoulders and its neighbours, and how much sky it sees, is
 * worked out here once per vertex; the detail comes from the shared rock tile.
 */
import * as THREE from 'three';
import { wet } from '../rain/shared.js';
import { SUN_DIR } from '../sun.js';
import { forest } from './forest/crownLight.js';
import { fractalNoise, smoothstep } from './noise.js';
import { rand } from './rng.js';
import { creased, rockTile, ROCK_LIGHT_GLSL, STRATA_GLSL } from './rock.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + rand() * (b - a);
const mix = (a, b, t) => a + (b - a) * t;

// Metres: radius of the table, height of wall and apron, width of the blocks,
// how far they stand in and out, how deep the joints go, columns' spacing.
const KINDS = {
  mesa: { n: 4, R: [58, 100], wall: [26, 40], apron: [22, 34], long: [1.15, 1.9], block: [6, 30], jut: 2.8, joint: 4.2, shelf: 6, step: 4.5, broken: 0.24 },
  butte: { n: 7, R: [10, 24], wall: [30, 54], apron: [22, 38], long: [1.05, 1.7], block: [3, 15], jut: 1.9, joint: 2.6, shelf: 3.4, step: 2.6, broken: 0.34 },
  spire: { n: 9, R: [2.6, 5], wall: [11, 22], apron: [4, 9], long: [1, 1.35], block: [2.4, 4.5], jut: 0.7, joint: 0.9, shelf: 1.1, step: 1.3, broken: 0.42 },
};
const REPOSE = 1.75;          // metres out for each metre down the apron

function design(kind, x, z, ground) {
  const K = KINDS[kind], R = rnd(...K.R), long = rnd(...K.long), seed = rand() * 60, yaw = rand() * TAU;
  const wall = rnd(...K.wall), apron = rnd(...K.apron);
  // Beds in the wall, as fractions of its height, and how far each juts out:
  // `proud[i]` for the one that ends at `beds[i]`. Laid evenly they are courses
  // of masonry.
  const beds = [0], proud = [0];
  const bed = (high, out) => { beds.push(beds[beds.length - 1] + high); proud.push((out - 0.09 * beds.length) * K.jut); };
  while (beds[beds.length - 1] < 0.86) {
    if (beds.length > 1 || rand() < 0.5) for (let k = 1 + Math.floor(rand() * 2.6); k > 0; k--) bed(rnd(0.018, 0.055), k % 2 ? rnd(-0.75, -0.35) : rnd(-0.1, 0.25));
    bed(rnd(0.2, 0.5), rnd(-0.22, 0.22));
  }
  const top = beds[beds.length - 1]; beds.forEach((v, i) => { beds[i] = v / top; });
  const rim = (a) => R * (0.8 + 0.44 * fractalNoise(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5 + seed * 0.7, 3)) / Math.hypot(Math.cos(a), Math.sin(a) / long);

  const columns = [];
  for (let a = 0; a < TAU - 1e-3;) {
    let b = a + rnd(...K.block) / rim(a); if (TAU - b < 0.4 * (b - a)) b = TAU;
    const out = rnd(-1, 1) * K.jut, gap = Math.min(0.2 * (b - a), 0.35 * K.joint / rim(a)), n = Math.max(1, Math.round((b - a) * rim(a) / K.step));
    const fallen = rand() < K.broken ? beds[Math.floor(rnd(beds.length * 0.4, beds.length - 1))] : 2;
    // Bed by bed it has weathered back differently.
    const own = beds.map(() => rnd(-0.42, 0.42) * K.jut);
    // Its own height: weather has had more off the top of one than of the next.
    const lost = 0.10 * rand() ** 2.4;
    for (let i = 0; i <= n; i++) { const t = i / n, at = a + gap + (b - a - 2 * gap) * t; columns.push({ a: at, wall: rim(at) + out + 0.5 * K.jut * Math.sin(Math.PI * t), fallen, joint: 0, lost, own }); }
    // A crack: deep in one bed, all but closed in the next.
    columns.push({ a: b, wall: rim(b), fallen: Math.min(fallen, rand() < 0.3 ? beds[beds.length - 2] : 2), joint: 1, lost: lost + 0.05 * rand(), own: beds.map(() => (rand() < 0.36 ? rnd(-0.1, 0.1) : -rnd(0.5, 1.35)) * K.joint) });
    a = b;
  }
  const F = { kind, x, z, yaw, R, long, seed, wall, apron, beds, proud, columns, rim, shelf: K.shelf, ground, wide: apron * REPOSE };
  F.reach = R * long * 1.3 + F.wide;
  // Radius of the wall by direction, for asking what stands over a place.
  F.round = Float32Array.from({ length: 160 }, (_, i) => rim(i / 160 * TAU));
  // Harder beds under the rubble: how far down, and how much each shows.
  F.ledges = []; for (let s = 0.05 + 0.03 * rand(); s < 0.68; s += rnd(0.055, 0.17)) F.ledges.push(s);
  F.hard = [0, ...F.ledges.map(() => rand() ** 1.6)];
  F.y0 = ground(x, z);
  return F;
}

// Height of the formation's skin over a place, or -1e4 beyond its foot.
function skinOver(F, x, z) {
  const dx = x - F.x, dz = z - F.z, d2 = dx * dx + dz * dz;
  if (d2 > F.reach * F.reach) return -1e4;
  const r = Math.sqrt(d2); let a = Math.atan2(dz, dx) - F.yaw; a -= Math.floor(a / TAU) * TAU;
  const w = F.round[Math.floor(a / TAU * 160) % 160], s = (r - w) / F.wide;
  return s < 0 ? F.y0 + F.apron + F.wall : s > 1 ? -1e4 : F.y0 + F.apron * Math.pow(1 - s, 1.25);
}

function build(F, near) {
  const { columns, beds, proud } = F, rows = [];
  // Rows from the crown of the wall to its foot, two at every bed so that each
  // has a lip; then down the apron, two at every ledge that shows through.
  rows.push({ part: 'top', k: 0.45 }, { part: 'top', k: 0.86 });
  for (let i = beds.length - 1; i >= 0; i--) { if (i < beds.length - 1) rows.push({ part: 'wall', bed: i, over: 1 }); if (i > 0) rows.push({ part: 'wall', bed: i, over: 0 }); }
  rows.push({ part: 'apron', s: 0.025, ledge: 0, low: 0 });
  F.ledges.forEach((s, i) => rows.push({ part: 'apron', s, ledge: i + 1, low: 0 }, { part: 'apron', s: s + 0.008, ledge: i + 1, low: 1 }, { part: 'apron', s: s + 0.04, ledge: 0, low: 0 }));
  rows.push({ part: 'apron', s: 0.86, ledge: 0, low: 0 }, { part: 'apron', s: 1, ledge: 0, low: 0 }, { part: 'apron', s: 1.08, ledge: 0, low: 0 });

  // How each block along a ledge has weathered.
  const chips = Float32Array.from({ length: columns.length * (F.ledges.length + 1) }, () => rand());
  const N = columns.length, position = new Float32Array((N * rows.length + 1) * 3), face = new Float32Array((N * rows.length + 1) * 3), lie = new Uint8Array((N * rows.length + 1) * 4), index = [];
  // Metres along the face, in and out of the cracks too, or the stone would be
  // drawn out sideways in them.
  const deep = columns.map((c) => c.wall + c.own.reduce((sum, v) => sum + v, 0) / c.own.length);
  const arc = [0]; for (let i = 1; i < N; i++) arc.push(arc[i - 1] + Math.hypot((columns[i].a - columns[i - 1].a) * F.rim(columns[i].a), deep[i] - deep[i - 1]));
  const put = (o, r, a, y, u, v, dust, spread = 0) => {
    const x = F.x + Math.cos(a + F.yaw) * r, z = F.z + Math.sin(a + F.yaw) * r;
    position.set([x, y, z], o * 3); face.set([u, v, spread], o * 3); lie[o * 4 + 2] = Math.round(Math.max(0, Math.min(1, dust)) * 255);
  };
  rows.forEach((row, j) => columns.forEach((c, i) => {
    const o = j * N + i, base = F.y0 + F.apron, nib = fractalNoise(Math.cos(c.a) * 7 + F.seed, Math.sin(c.a) * 7 + j * 0.9, 2) - 0.5;
    if (row.part === 'apron') {
      // The foot of a crack is filled with rubble, the rim evens out lower down.
      const even = smoothstep(0, 0.16, row.s), gully = fractalNoise(Math.cos(c.a) * 2.7 * F.long + F.seed * 2, Math.sin(c.a) * 2.7 * F.long, 3) - 0.5, fine = fractalNoise(Math.cos(c.a) * 9 - F.seed, Math.sin(c.a) * 9, 2) - 0.5;
      // Harder beds are bare where a rib stands out, buried in every gully, and
      // broken off in blocks.
      const hard = F.hard[row.ledge], chip = chips[row.ledge * N + i], k = 1.6 * F.R * F.long / 26;
      const bare = row.ledge ? smoothstep(0.60 - 0.16 * hard, 0.65 - 0.14 * hard, fractalNoise(Math.cos(c.a) * k + row.ledge * 5.3, Math.sin(c.a) * k + F.seed, 3) - 0.35 * gully + 0.26 * (chip - 0.5)) : 0;
      const r = mix(c.wall + 0.3, F.rim(c.a) + 0.6, even) + F.wide * row.s * (1 + 0.6 * gully * smoothstep(0, 0.5, row.s) + 0.26 * fine) + bare * (chip - 0.5) * 4.2;
      const x = F.x + Math.cos(c.a + F.yaw) * r, z = F.z + Math.sin(c.a + F.yaw) * r;
      let y = mix(F.y0, F.ground(x, z), smoothstep(0.3, 1, row.s)) + (row.s > 1 ? -4 : F.apron * Math.pow(1 - row.s, 1.25)) + (row.s < 1 ? 1.6 * fine * F.apron / 26 : 0);
      if (row.ledge) y += (row.low ? -1 : 1) * F.apron * (0.012 + 0.036 * hard) * (0.55 + 0.9 * chip) * bare;
      put(o, r, c.a, y, arc[i], r + y, smoothstep(0.62, 0.99, row.s), Math.log2(Math.max(1, r / F.rim(c.a))));
    } else {
      const gone = row.part === 'top' ? 1 : beds[row.bed];
      const above = c.fallen < 2 && (row.part === 'top' || gone > c.fallen || (gone === c.fallen && row.over === 1));
      const layer = row.part === 'top' ? beds.length - 1 : row.over ? row.bed + 1 : row.bed, jut = proud[layer] + c.own[layer];
      let r = c.wall + jut + nib * 0.5 * (row.part === 'wall' ? 1 : 0) - (above ? F.shelf : 0), worn = c.lost + 0.13 * Math.max(0, fractalNoise(Math.cos(c.a) * 1.3 - F.seed, Math.sin(c.a) * 1.3 + F.seed, 2) - 0.42), y = base + F.wall * (gone - worn * gone ** 3) + (row.over ? 0.12 : 0);
      if (row.part === 'top') { r *= row.k; y += F.wall * 0.02 * (1 - row.k) + nib; }
      put(o, r, c.a, y, arc[i], y, 0);
    }
  }));
  let level = 0; for (let i = 0; i < N; i++) level += position[i * 3 + 1] / N;
  const crown = N * rows.length; put(crown, 0, 0, level + 0.004 * F.wall, 0, 0, 0);
  // A spot on the apron, and how much of the sun reaches it: `turn` round it
  // and `s` down it, both 0 to 1.
  const first = rows.findIndex((row) => row.part === 'apron');
  F.lies = (turn, s) => {
    let i = 0; while (i < N - 1 && columns[i + 1].a <= turn * TAU) i++;
    let j = first; while (j < rows.length - 2 && rows[j + 1].s <= s) j++;
    const k = (i + 1) % N, a = columns[i].a, b = k ? columns[k].a : TAU, u = Math.min(1, Math.max(0, (turn * TAU - a) / (b - a || 1))), v = Math.min(1, Math.max(0, (s - rows[j].s) / (rows[j + 1].s - rows[j].s)));
    const at = (array, size, c) => mix(mix(array[(j * N + i) * size + c], array[(j * N + k) * size + c], u), mix(array[((j + 1) * N + i) * size + c], array[((j + 1) * N + k) * size + c], u), v);
    return [at(position, 3, 0), at(position, 3, 1), at(position, 3, 2), at(lie, 4, 0) / 255];
  };
  for (let i = 0; i < N; i++) {
    const k = (i + 1) % N;
    index.push(crown, k, i);
    for (let j = 0; j < rows.length - 1; j++) { const a = j * N + i, b = j * N + k, c = a + N, d = b + N; index.push(a, b, c, b, d, c); }
  }

  // Light. The sun is followed out over this skin and its neighbours', and the
  // sky is what this one leaves of it in eight directions.
  const round = Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * TAU), Math.sin(i / 8 * TAU)]), { x: sx, y: sy, z: sz } = SUN_DIR;
  const blocks = near.filter((G) => { const dx = G.x - F.x, dz = G.z - F.z, ahead = (dx * sx + dz * sz) / Math.hypot(sx, sz); return G === F || (ahead > 0 && Math.sqrt(Math.max(0, dx * dx + dz * dz - ahead * ahead)) < G.reach + F.reach); });
  const top = Math.max(...blocks.map((G) => G.y0 + G.apron + G.wall));
  for (let o = 0; o <= crown; o++) {
    const i = o % N, j = Math.floor(o / N), c = columns[i], a = (c?.a ?? 0) + F.yaw, wall = rows[j]?.part === 'wall', step = wall ? 1.6 : 0.4;
    const x = position[o * 3] + Math.cos(a) * step, z = position[o * 3 + 2] + Math.sin(a) * step, y = position[o * 3 + 1] + (wall ? 0 : 1);
    let clear = 1;
    for (let t = 3; clear > -1 && y + sy * t < top + 1 + t * 0.03; t *= 1.42) for (let k = 0; k < blocks.length; k++) {
      const c2 = (y + sy * t - skinOver(blocks[k], x + sx * t, z + sz * t)) / (1 + t * 0.03);
      if (c2 < clear) clear = c2;
    }
    let sky = 0;
    for (let k = 0; k < 8; k++) {
      let up = 0; for (let s = 4; s < 60; s *= 3.5) { const v = (skinOver(F, x + round[k][0] * s, z + round[k][1] * s) - y) / s; if (v > up) up = v; }
      sky += 1 - up / Math.sqrt(1 + up * up);
    }
    // A wall sees half the sky at best, and that is allowed for by its normal.
    // The lip of a bed lies in under the next.
    const shut = (wall && c.joint ? 0.36 : 1) * (wall && rows[j].over ? 0.62 : 1);
    lie[o * 4] = Math.round(smoothstep(-0.8, 0.8, clear) * mix(shut, 1, 0.2) * 255); lie[o * 4 + 1] = Math.round(Math.min(1, sky / 8 * (wall ? 1.9 : 1.12)) * shut * 255);
    lie[o * 4 + 3] = wall ? 255 : 0;
  }
  return creased(position, index, { face: { array: face, size: 3 }, lie: { array: lie, size: 4, type: Uint8Array } }, 30);
}

function wallMaterial() {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, { tRock: rockTile, uWet: wet.uWet });
    const vary = 'varying vec3 vOut, vAt, vFace; varying vec4 vLie;\n';
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `attribute vec4 lie; attribute vec3 face;\n${vary}void main() {`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvOut = normal; vLie = lie; vFace = face; vAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform sampler2D tRock; uniform float uWet; uniform vec3 uSunWorld, uSkyUp, uSkyDown;\n${vary}${STRATA_GLSL}\nvoid main() {`)
      .replace('#include <map_fragment>', /* glsl */`
	vec3 n = normalize( vOut ), side = normalize( vec3( - n.z, 0.0, n.x ) + 1e-4 ), up = cross( side, n ); up *= up.y < 0.0 ? - 1.0 : 1.0;
	// Round it and up it. An apron spreads as it goes down, so there the tile is
	// taken twice as narrow at each doubling of its width, one fading into the next.
	float turns = floor( vFace.z ), narrow = smoothstep( 0.25, 0.75, vFace.z - turns ); turns = exp2( turns );
	vec2 at = vFace.xy / 61.0, atX = dFdx( at ), atY = dFdy( at ), once = vec2( turns, 1.0 ), twice = vec2( 2.0 * turns, 1.0 );
	vec4 coarse = mix( textureGrad( tRock, at * once, atX * once, atY * once ), textureGrad( tRock, at * twice, atX * twice, atY * twice ), narrow );
	// Grain: on a wall as it stands, on a slope as it lies.
	float steep = smoothstep( 0.86, 0.72, n.y );
	vec4 grain = texture2D( tRock, vFace.xy / 13.0 + 0.37 ), lain = texture2D( tRock, vAt.xz / 11.0 + 0.2 ), fine = mix( lain, grain, steep ), close = mix( texture2D( tRock, vAt.xz / 3.1 ), texture2D( tRock, vFace.xy / 3.7 ), steep );
	float stain = coarse.a * 0.6 + fine.a * 0.4, bare = smoothstep( 0.84, 0.66, n.y + ( stain - 0.5 ) * 0.3 );
	// Rubble has run down over the edges on the apron and hangs on them.
	float slope = 1.0 - vLie.w, hung = slope * smoothstep( 0.40, 0.58, grain.a * 0.55 + close.a * 0.25 + coarse.a * 0.2 );
	bare *= 1.0 - 0.75 * hung; n = normalize( n + vec3( 0.0, 0.9 * hung * steep, 0.0 ) );
	// Water off the top leaves dark streaks down a wall.
	float streak = smoothstep( 0.5, 0.8, texture2D( tRock, vec2( vFace.x / 34.0, vAt.y / 300.0 ) ).a ) * vLie.w;
	// Thin beds are lines along the face: some soft and worn back into it, each
	// with a lip over it, and gone for a stretch where a slab has come away.
	float line = vAt.y / mix( 3.1, 1.7, vLie.w ) + ( stain - 0.5 ) * 0.7 + ( coarse.a - 0.5 ) * 0.5, within = fract( line ), wide = fwidth( line );
	float soft = smoothstep( 0.35, 0.95, fract( sin( floor( line ) * 91.7 ) * 437.5 ) ) * smoothstep( 0.32, 0.52, grain.a * 0.6 + coarse.a * 0.4 ) * ( 1.0 - smoothstep( 0.2, 0.7, wide ) );
	float under = soft * smoothstep( 0.0, 0.05 + wide, within ) * ( 1.0 - smoothstep( 0.20, 0.30 + wide, within ) ), lip = soft * smoothstep( 0.24, 0.34, within ) * ( 1.0 - smoothstep( 0.34, 0.62 + wide, within ) );
	vec3 stone = strata( vAt.y, stain ) * mix( 1.0, 0.68, streak ) * ( 1.0 - 0.42 * under * vLie.w );
	// What lies on a slope is stones of every size, not a cloth over it.
	float stones = smoothstep( 0.5, 0.72, close.a * 0.6 + fine.a * 0.4 ), gaps = smoothstep( 0.44, 0.26, close.a * 0.5 + fine.a * 0.5 );
	vec3 rubble = mix( strata( vAt.y - 4.0, 0.3 + 0.4 * coarse.a ), mix( SAND_LOW, SAND_HIGH, fine.a ), 0.35 ) * ( 0.84 + 0.34 * stones - 0.30 * gaps );
	// Harder beds come through it, all at one height round the hill.
	rubble = mix( rubble, strata( vAt.y, stain ) * 0.92, slope * lip * 0.85 ) * ( 1.0 - 0.38 * slope * under );
	vec3 ground = mix( mix( rubble, stone, bare ), mix( SAND_LOW, SAND_HIGH, coarse.a ), vLie.z );
	vec2 lean = ( coarse.rg - 0.5 ) * mix( 0.45, 1.3, vLie.w ) + ( grain.rg - 0.5 ) * 1.1 * steep + vec2( 0.0, 0.55 * lip - 0.35 * under ), lies = ( lain.rg - 0.5 ) * 0.75 * ( 1.0 - steep );
	n = normalize( n + ( side * lean.x + up * lean.y + vec3( lies.x, 0.0, lies.y ) ) * mix( 0.6, 1.0, bare ) * ( 1.0 - 0.7 * vLie.z ) );
	float shut = mix( 1.0, coarse.b * mix( fine.b, 1.0, 0.35 ), mix( 0.25, 1.0, bare ) );
	// Rain fills its pores; a wall sheds it, and mirrors a little of the sky.
	diffuseColor.rgb = ground * mix( 1.0, mix( 0.52, 0.86, vLie.w * steep ), uWet );`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );')
      .replace('#include <normal_fragment_maps>', '').replace('#include <lights_lambert_fragment>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
      .replace('#include <lights_fragment_begin>', ROCK_LIGHT_GLSL('mix( vLie.x, 1.0, uWet )', 'mix( vLie.y, 1.0, 0.12 )', 'mix( shut, 1.0, 0.3 )', 'mix( vec3( 1.0, 0.62, 0.36 ), vec3( 0.2 ), uWet )'));
  };
  material.customProgramCacheKey = () => 'butte';
  return material;
}

/**
 * @param {THREE.Object3D} parent
 * @param {Array} frames         centreline frames
 * @param {object} D             circuit dimensions (armco, terrain)
 * @param {Function} fromTrack   (x, z) -> metres to the centreline
 * @returns the formations: { x, z, reach, area, over(x, z), lies(turn, s) }, `area`
 *          and `lies` for their aprons: square metres, and a spot on one, with
 *          the share of the sun it gets
 */
export function addMesas(parent, frames, D, fromTrack) {
  const ground = D.terrain ? (x, z) => D.terrain.height(x, z) : () => 0, cx = D.terrain?.centre?.x ?? 0, cz = D.terrain?.centre?.z ?? 0;
  let ext = 0; for (const f of frames) ext = Math.max(ext, Math.hypot(f.pos.x - cx, f.pos.z - cz));
  // Uneven on purpose: evenly spaced they look like a stage set.
  const band = { mesa: [ext + 150, ext + 430], butte: [ext * 0.5 + 60, ext + 270], spire: [ext * 0.5 + 40, ext + 200] };
  const standing = [];
  for (const kind of ['mesa', 'butte', 'spire']) {
    const K = KINDS[kind];
    for (let tries = 0, made = 0; tries < 160 && made < K.n; tries++) {
      let a = rand() * TAU, r = rnd(...band[kind]), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const host = kind === 'spire' && rand() < 0.7 ? standing[Math.floor(rand() * standing.length)] : null;
      if (host) { a = rand() * TAU; r = host.reach + rnd(4, 40); x = host.x + Math.cos(a) * r; z = host.z + Math.sin(a) * r; }
      const F = design(kind, x, z, ground);
      if (fromTrack(x, z) < F.reach + D.armco + 10 || standing.some((G) => Math.hypot(G.x - x, G.z - z) < (G.reach + F.reach) * (host === G ? 0.75 : 0.85))) continue;
      standing.push(F); made++;
    }
  }
  if (!standing.length) return [];
  const material = wallMaterial();
  for (const F of standing) {
    const near = standing.filter((G) => Math.hypot(G.x - F.x, G.z - F.z) < G.reach + F.reach + 160);
    const mesh = new THREE.Mesh(build(F, near), material);
    // How it is lit itself is worked out above.
    mesh.name = 'mesas'; mesh.castShadow = true;
    parent.add(mesh);
  }
  return standing.map((F) => ({ x: F.x, z: F.z, reach: F.reach, area: Math.PI * F.wide * (2 * F.R * F.long + F.wide), over: (x, z) => skinOver(F, x, z), lies: F.lies }));
}
