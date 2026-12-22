/**
 * The skin of every building in town.
 *
 * A wall carries only metres, how wide a bay is, how high a floor, and which
 * kind of wall it is. The shader works the rest out: each window is a hole of
 * its true size and depth, so its side shows as you pass and the sun throws
 * the lintel's shadow on the glass; panes sit in frames, a hair out of true
 * with one another, and mirror the sky and the street; some have a blind down.
 *
 * Every edge is an interval on a repeating line, and an interval can be
 * averaged over the width of a pixel exactly. So a tower keeps its true tone a
 * kilometre off, where its windows are smaller than pixels, and never sparkles.
 */
import * as THREE from 'three';
import { CLEAR_SKY_GLSL, skyLook } from '../../sky.js';
import { storm, STORM_SKY_GLSL } from '../../rain/shared.js';
import { forest } from '../forest/crownLight.js';
import { makeGritTexture } from '../ground/textures.js';
import { thin, THIN_GLSL } from '../thin.js';

const WINDOW = 0, LOGGIA = 1, SHOP = 2, SOLID = 3;

/**
 * Kinds of wall. Metres throughout. `hole` is what is left of the wall round a
 * window: left, right, below and above it within its bay and floor; two zeros
 * and it runs on. `depth` is how far back the glass sits, `band` a strip at
 * the foot of each floor: the spandrel behind the glass, or a balcony's front.
 * `lit` is the share of windows with a light on; `suite` how many panes an
 * office is long, for its lights go on together.
 */
const plain = { hole: [0, 0, 0, 0], depth: 0, frame: 0.05, panes: [1, 1], wall: 0xb9b5aa, rough: 0.88, band: 0x777777, high: 0, glass: 0x1c2a31, mirror: 0.09,
  joints: [0, 0], joint: 0, dirt: 0.5, trim: 0x2c2f31, warp: 0.004, blinds: 0.28, lit: 0.05, suite: 0, arch: 0, mode: WINDOW };
const solid = (o) => ({ ...plain, mode: SOLID, ...o });
export const LOOKS = {
  // Glass towers: a thin cap over each joint, clear glass over opaque.
  blue: { ...plain, hole: [0.035, 0.035, 0, 0], depth: 0.13, frame: 0.045, wall: 0x8b979d, rough: 0.45, band: 0x27414f, high: 1.05, glass: 0x173142, mirror: 0.24, trim: 0x46545b, warp: 0.0042, blinds: 0.1, dirt: 0.1, suite: 9 },
  green: { ...plain, hole: [0.03, 0.03, 0.05, 0.05], depth: 0.1, frame: 0.05, wall: 0xb4bcba, rough: 0.42, band: 0x3a5650, high: 0.9, glass: 0x1a332f, mirror: 0.2, trim: 0x73807d, warp: 0.0036, blinds: 0.12, dirt: 0.1, suite: 7 },
  smoke: { ...plain, hole: [0, 0, 0.06, 0.06], depth: 0.22, frame: 0.05, wall: 0xc9ccca, rough: 0.4, band: 0x23282c, high: 0.8, glass: 0x15191c, mirror: 0.17, trim: 0x33383b, warp: 0.0045, blinds: 0.13, dirt: 0.12, suite: 8 },
  // Bands of window between bands of pale panel.
  ribbon: { ...plain, hole: [0, 0, 0.95, 0.55], depth: 0.2, frame: 0.05, wall: 0xd3d2ca, rough: 0.55, glass: 0x1d2c33, mirror: 0.13, joints: [1.5, 0], joint: 0.28, trim: 0x3b4143, dirt: 0.4, suite: 7 },
  // A deep egg-crate of concrete that keeps the sun off the glass.
  grid: { ...plain, hole: [0.2, 0.2, 0.24, 0.24], depth: 0.62, frame: 0.06, panes: [2, 1], wall: 0xc8c3b8, band: 0x51504b, high: 0.75, glass: 0x1a2529, mirror: 0.1, trim: 0x3a3c3b, dirt: 0.55, suite: 5 },
  // Tall ribs from the ground to the roof.
  ribs: { ...plain, hole: [0.24, 0.24, 0, 0], depth: 0.6, frame: 0.05, wall: 0xb3aea2, band: 0x3f403e, high: 1.15, glass: 0x182126, mirror: 0.1, trim: 0x2d3031, dirt: 0.65, lit: 0.1, suite: 5 },
  // Windows cut in stone, and in brick.
  stone: { ...plain, hole: [0.55, 0.55, 0.85, 0.65], depth: 0.3, frame: 0.07, panes: [2, 1], wall: 0xc6bfb1, joints: [0.9, 0.6], joint: 0.16, trim: 0x343836, dirt: 0.6 },
  brick: { ...plain, hole: [0.6, 0.6, 0.8, 0.6], depth: 0.2, frame: 0.07, panes: [2, 2], wall: 0x86604f, rough: 0.93, joints: [0.225, 0.075], joint: 0.3, trim: 0xb9b6a8, dirt: 0.55 },
  // Flats: a balcony to every bay, with a solid front or a glass one.
  balcony: { ...plain, hole: [0.1, 0.1, 0, 0.3], depth: 1.45, frame: 0.06, panes: [3, 1], wall: 0xd6d1c5, band: 0xc4bdaf, high: 1.05, mirror: 0.09, trim: 0x55595a, mode: LOGGIA, dirt: 0.55, blinds: 0.4 },
  terrace: { ...plain, hole: [0.14, 0.14, 0, 0.26], depth: 1.6, frame: 0.06, panes: [3, 1], wall: 0xe0ddd5, band: 0x6d8288, high: 1.1, mirror: 0.1, trim: 0x40474a, arch: 1, mode: LOGGIA, dirt: 0.4, blinds: 0.35 },
  // Shophouses: tall arched windows between shutters, in painted plaster.
  shophouse: { ...plain, hole: [0.44, 0.44, 0.55, 0.62], depth: 0.2, frame: 0.06, panes: [2, 3], wall: 0xffffff, rough: 0.9, trim: 0xe8e4d8, arch: 1, dirt: 0.7, blinds: 0.1, lit: 0.1 },
  shutter: { ...plain, hole: [0.5, 0.5, 0.75, 0.6], depth: 0.12, frame: 0.045, panes: [2, 14], wall: 0xffffff, rough: 0.9, glass: 0x1d2f2b, mirror: 0.02, trim: 0x4a7268, dirt: 0.7, blinds: 0, lit: 0 },
  render: { ...plain, hole: [0.62, 0.62, 0.95, 0.5], depth: 0.18, frame: 0.06, panes: [2, 1], wall: 0xffffff, rough: 0.9, trim: 0xd9d8d2, dirt: 0.7 },
  // Houses in the country: small windows in thick walls, and an arcade.
  cottage: { ...plain, hole: [0.78, 0.78, 0.95, 0.72], depth: 0.22, frame: 0.075, panes: [2, 2], wall: 0xffffff, rough: 0.92, trim: 0xe4dcc8, dirt: 0.6, blinds: 0.5 },
  adobe: { ...plain, hole: [0.88, 0.88, 1.15, 1.35], depth: 0.5, frame: 0.08, panes: [2, 2], wall: 0xffffff, rough: 0.95, trim: 0x3d6f80, dirt: 0.8, blinds: 0.3 },
  arcade: { ...plain, hole: [0.32, 0.32, 0, 0.35], depth: 2.2, frame: 0.06, panes: [2, 1], wall: 0xffffff, rough: 0.92, trim: 0x2c3a33, arch: 2, mode: LOGGIA, dirt: 0.5, blinds: 0.2 },
  // The street front.
  shop: { ...plain, hole: [0.16, 0.16, 0.42, 0.75], depth: 0.28, frame: 0.07, panes: [2, 1], wall: 0x9b968a, glass: 0x10171a, mirror: 0.08, trim: 0x26292a, mode: SHOP, lit: 1, joints: [0.9, 0.45], joint: 0.14 },
  lobby: { ...plain, hole: [0.07, 0.07, 0.1, 0.3], depth: 0.24, frame: 0.06, panes: [2, 2], wall: 0xa9acaa, rough: 0.5, glass: 0x132026, mirror: 0.1, trim: 0x5e6668, mode: SHOP, lit: 0.6 },
  // A pit garage with its door up: white walls, bright lamps, no glass.
  garage: { ...plain, hole: [0.35, 0.35, 0, 1.15], depth: 0.2, frame: 0, wall: 0xe4e3de, glass: 0x10171a, mirror: 0, trim: 0x26292a, mode: SHOP, lit: 1.7, dirt: 0.3 },
  // The same doors from behind, let down.
  shutters: { ...plain, hole: [1.1, 1.1, 0, 0.9], depth: 0.16, frame: 0.03, panes: [1, 12], wall: 0xffffff, glass: 0x8b9195, mirror: 0.03, trim: 0x565c60, blinds: 0, lit: 0, dirt: 0.8 },
  // Without windows.
  concrete: solid({ wall: 0xb0aca1, joints: [3.0, 1.5], joint: 0.2, dirt: 0.8 }),
  plaster: solid({ wall: 0xffffff, dirt: 0.6 }),
  ashlar: solid({ wall: 0xc6bfb1, joints: [1.1, 0.55], joint: 0.24, dirt: 0.6 }),
  bricks: solid({ wall: 0x86604f, rough: 0.93, joints: [0.225, 0.075], joint: 0.3 }),
  metal: solid({ wall: 0xffffff, rough: 0.42, dirt: 0.15 }),
  roof: solid({ wall: 0x8d8b84, rough: 0.97, dirt: 1 }),
  tiles: solid({ wall: 0xffffff, rough: 0.9, joints: [0.24, 0.33], joint: 0.5, dirt: 0.9 }),
  louvre: { ...plain, hole: [0, 0, 0.07, 0.07], depth: 0.16, frame: 0, wall: 0xa7abaa, rough: 0.5, glass: 0x050607, mirror: 0, trim: 0x0a0b0c, blinds: 0, lit: 0, dirt: 0.3 },
  // The way up into a stand, and the frame of concrete under one.
  gate: { ...plain, hole: [0.3, 0.3, 0, 0.42], depth: 2.6, frame: 0, wall: 0xb0aca1, glass: 0x0b0b0b, mirror: 0, trim: 0x0b0b0b, blinds: 0, lit: 0, dirt: 0.7 },
  frame: { ...plain, hole: [0.34, 0.34, 0.5, 0.5], depth: 3.4, frame: 0, wall: 0xb0aca1, glass: 0x10110f, mirror: 0, trim: 0x10110f, blinds: 0, lit: 0, dirt: 0.8 },
  // Profiled sheet, and planks of a scaffold deck.
  ribs25: solid({ wall: 0xffffff, rough: 0.55, joints: [0.25, 0], joint: 0.3, dirt: 0.3 }),
  planks: solid({ wall: 0xffffff, rough: 0.5, joints: [2.5, 0.25], joint: 0.18, dirt: 0.35 }),
  // Weatherboard, with windows and without, for what stands outside town.
  boards: solid({ wall: 0xffffff, rough: 0.92, joints: [2.9, 0.19], joint: 0.4, dirt: 0.7 }),
  chalet: { ...plain, hole: [0.72, 0.72, 0.9, 0.5], depth: 0.16, frame: 0.075, panes: [2, 2], wall: 0xffffff, rough: 0.92, trim: 0xe4dcc8, joints: [2.9, 0.19], joint: 0.4, dirt: 0.6, blinds: 0.5 },
  // Decks of a car park: a parapet, and the dark behind it.
  decks: { ...plain, hole: [0.2, 0.2, 1.05, 0.45], depth: 3.2, frame: 0, wall: 0xb5b1a6, glass: 0x141513, mirror: 0, trim: 0x141513, blinds: 0, lit: 0, dirt: 0.8, joints: [2.7, 0], joint: 0.2 },
};
const NAMES = Object.keys(LOOKS);
export const lookIndex = Object.fromEntries(NAMES.map((name, i) => [name, i]));

// Eight texels to a kind. A texture, because some phones have room for hardly
// more than two hundred uniforms.
const ROWS = 8;
function lookTexture() {
  const c = new THREE.Color(), list = [];
  const rgb = (hex, a) => { c.set(hex); list.push(new THREE.Vector4(c.r, c.g, c.b, a)); };
  for (const name of NAMES) {
    const l = LOOKS[name];
    list.push(new THREE.Vector4(...l.hole), new THREE.Vector4(l.depth, l.frame, ...l.panes));
    rgb(l.wall, l.rough); rgb(l.band, l.high); rgb(l.glass, l.mirror);
    list.push(new THREE.Vector4(...l.joints, l.joint, l.dirt));
    rgb(l.trim, l.warp); list.push(new THREE.Vector4(l.blinds, l.lit + l.suite, l.arch, l.mode));
  }
  const texture = new THREE.DataTexture(new Float32Array(list.flatMap((v) => v.toArray())), ROWS, NAMES.length, THREE.RGBAFormat, THREE.FloatType); texture.needsUpdate = true;
  return texture;
}

/** The overall colour of each kind of wall, for pictures taken from far off (skyline.js). */
export const meanColours = NAMES.map((name) => {
  const l = LOOKS[name], c = new THREE.Color(l.wall); if (l.mode === SOLID) return c;
  const share = l.mode === LOGGIA ? 0.45 : l.hole[0] + l.hole[1] < 0.2 ? 0.85 : 0.5;
  return c.lerp(new THREE.Color(l.glass).addScalar(0.05), share);
});

/** What the glass in town mirrors, and how much of its light is on. */
export const town = {
  tStreet: { value: null },            // the street round about, alpha 0 where the sky shows (mirror.js)
  uStreet: { value: 0 },               // 1 once it has been drawn
  stale: false,                        // the light has changed since it was drawn (index.js)
  uIndoors: { value: 0.14 },           // brightness of a lit room beside the day outside
};
export function lightTown(kind) { town.uIndoors.value = kind === 'rain' ? 0.34 : 0.14; town.stale = true; }

/** The sky, and the street in front of it, along a world direction. */
export const TOWN_MIRROR_GLSL = /* glsl */`
uniform samplerCube tStreet;
uniform float uStreet, uStorm;
${STORM_SKY_GLSL}
${CLEAR_SKY_GLSL}
vec3 townMirror( const in vec3 dir, const in float blur ) {
	vec3 sky = uStorm > 0.5 ? stormSky( dir, 0.6 ) : clearSky( dir );
	if ( uStreet < 0.5 ) return mix( sky, uHorizon * 0.3, 1.0 - smoothstep( - 0.02, 0.10, dir.y ) );
	// It was drawn from one place. Lower the gaze a little and the houses stand
	// as high in the glass as they do from across a street.
	vec4 near = textureLod( tStreet, vec3( dir.x, dir.y * 0.62, dir.z ), blur );
	return sky * ( 1.0 - near.a ) + near.rgb;
}
`;

const PARS = /* glsl */`
uniform highp sampler2D tLook;
uniform sampler2D gritMap;
uniform vec3 uSunWorld;
uniform float uIndoors;
varying vec2 vFace;
varying vec3 vTown;
flat varying vec4 vBay;
flat varying vec4 vPaint;
${TOWN_MIRROR_GLSL}
vec3 townSun = vec3( 1.0 ), townSky = vec3( 1.0 ), townGlow = vec3( 0.0 );

// The share of a pixel w wide that a strip from a to b covers, one strip to
// every per metres.
vec2 covered( const in vec2 x, const in vec2 w, const in vec2 a, const in vec2 b, const in vec2 per ) {
	vec2 l = max( b - a, 0.0 ), lo = x - 0.5 * w, hi = x + 0.5 * w, k0 = floor( lo / per ), k1 = floor( hi / per );
	return ( ( k1 - k0 ) * l + clamp( hi - k1 * per - a, vec2( 0.0 ), l ) - clamp( lo - k0 * per - a, vec2( 0.0 ), l ) ) / w;
}
float covered( const in float x, const in float w, const in float a, const in float b, const in float per ) {
	float l = max( b - a, 0.0 ), lo = x - 0.5 * w, hi = x + 0.5 * w, k0 = floor( lo / per ), k1 = floor( hi / per );
	return ( ( k1 - k0 ) * l + clamp( hi - k1 * per - a, 0.0, l ) - clamp( lo - k0 * per - a, 0.0, l ) ) / w;
}
vec4 chances( const in ivec3 c ) {
	uvec3 q = uvec3( c ) * uvec3( 1597334673u, 3812015801u, 2798796415u );
	uint n = ( q.x ^ q.y ^ q.z ) * 1597334673u; n ^= n >> 15; n *= 2246822519u;
	return vec4( uvec4( n, n >> 8, n >> 16, n >> 24 ) & 255u ) / 255.0;
}
// Inside a round-headed window: q from its middle, in half widths.
float under( const in vec2 q, const in float soft ) { return clamp( ( 1.0 - length( vec2( q.x, max( q.y, 0.0 ) ) ) ) / soft + 0.5, 0.0, 1.0 ); }
`;

const FACE = /* glsl */`{
	int kind = int( vPaint.a * 255.0 + 0.5 );
	#define LOOK( i ) texelFetch( tLook, ivec2( i, kind ), 0 )
	vec4 hole = LOOK( 0 ), back = LOOK( 1 ), wall = LOOK( 2 ), band = LOOK( 3 ), pane = LOOK( 4 ), joint = LOOK( 5 ), trim = LOOK( 6 ), room = LOOK( 7 );
	vec2 p = vFace, per = vBay.xy;
	vec2 w = vec2( length( vec2( dFdx( p.x ), dFdy( p.x ) ) ), length( vec2( dFdx( p.y ), dFdy( p.y ) ) ) ) + 1e-4;
	vec3 N = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), V = normalize( cameraPosition - vTown );
	vec3 T = normalize( vec3( N.z + 1e-4, 0.0, - N.x ) ), B = cross( N, T );
	int seed = int( vBay.z );

	// ---- the wall itself ----
	vec2 lane = p + vBay.z * vec2( 0.37, 0.11 );
	vec4 broad = texture2D( gritMap, lane / 11.0 ), fine = texture2D( gritMap, lane / 1.7 ), run = texture2D( gritMap, vec2( lane.x / 2.9, lane.y / 47.0 ) );
	vec3 paint = wall.rgb * vPaint.rgb * vPaint.rgb;
	paint *= 1.0 + ( fine.r - 0.5 ) * 0.16 * smoothstep( 0.42, 0.8, wall.a ) + ( broad.b - 0.5 ) * 0.22 * joint.w;      // painted steel has no grain
	if ( joint.z > 0.0 ) {
		// Stones and panels: a line between them and a shade of their own each.
		vec2 size = max( joint.xy, vec2( 1e-3 ) ), q = p; vec2 cell = floor( p / size );
		if ( joint.y > 0.0 ) q.x += 0.5 * size.x * mod( cell.y, 2.0 );
		vec2 line = clamp( size * 0.09, 0.012, 0.03 ), J = covered( q, w, vec2( 0.0 ), line, size ) * step( vec2( 1e-3 ), joint.xy );
		paint *= 1.0 - joint.z * 2.4 * ( 1.0 - ( 1.0 - J.x ) * ( 1.0 - J.y ) );
		float seen = 1.0 - smoothstep( 0.25, 0.8, max( w.x / size.x, joint.y > 0.0 ? w.y / size.y : 0.0 ) );
		paint *= 1.0 + ( chances( ivec3( floor( q / size ), seed ) ).x - 0.5 ) * joint.z * 0.9 * seen;
	}
	// Rain washes the soot down from every ledge, and it gathers at the foot.
	float soot = smoothstep( 0.42, 0.86, run.a ) * joint.w;
	paint *= mix( vec3( 1.0 ), vec3( 0.72, 0.69, 0.64 ), soot * 0.6 );
	paint *= mix( 0.7, 1.0, smoothstep( 0.0, 1.6, vTown.y ) );
	float open = 0.0, glass = 0.0, mirrored = 0.0;

	if ( room.w < 2.5 ) {
		vec2 a = vec2( hole.x, hole.z ), b = per - vec2( hole.y, hole.w ), shut = vec2( hole.x + hole.y > 0.0, hole.z + hole.w > 0.0 );
		// Along the eye's ray, and toward the sun, metres aside for each metre in.
		vec3 eye = vec3( dot( V, T ), dot( V, B ), max( dot( V, N ), 0.07 ) ), sun = vec3( dot( uSunWorld, T ), dot( uSunWorld, B ), dot( uSunWorld, N ) );
		float depth = back.x;
		vec2 s = clamp( - eye.xy / eye.z, - 9.0, 9.0 ) * depth, l = sun.z > 0.03 ? clamp( sun.xy / sun.z, - 9.0, 9.0 ) * depth : vec2( 0.0 );
		vec2 a1 = max( a, a - s ), b1 = min( b, b - s );
		vec2 A = mix( vec2( 1.0 ), covered( p, w, a, b, per ), shut ), G = mix( vec2( 1.0 ), covered( p, w, a1, b1, per ), shut );
		vec2 K = mix( vec2( 1.0 ), covered( p, w, max( a1, a - s - l ), min( b1, b - s - l ), per ), shut );
		open = A.x * A.y; glass = G.x * G.y; float lit = K.x * K.y;
		vec2 span = max( b - a, 0.02 ), size = span / back.zw, home = mix( floor( ( p + s ) / per ), floor( p / per ), shut );
		vec2 at = p + s - home * per - a;                    // on the back plane, from the corner of the window
		if ( room.z > 1.5 || room.z > 0.0 && room.w < 0.5 ) {
			float r = 0.5 * span.x, soft = ( w.x + w.y ) * 0.5 / r + 0.02; vec2 q = ( at - vec2( r, span.y - r ) ) / r;
			if ( soft < 1.6 ) { float front = under( q - s / r, soft ); open *= front; glass *= front * under( q, soft ); lit *= front * under( q, soft ) * under( q + l / r, soft ); }
			else { float mean = 1.0 - 0.215 * r / span.y; open *= mean; glass *= mean; lit *= mean; }
		}
		float reveal = max( open - glass, 0.0 );
		float close = 1.0 - smoothstep( 0.3, 1.0, max( w.x / size.x, w.y / size.y ) );
		vec4 r = mix( vec4( 0.5 ), chances( ivec3( home * back.zw + floor( at / size ), seed ) ), close );
		vec2 F = back.y > 0.0 ? covered( at + 0.5 * back.y, w, vec2( 0.0 ), vec2( back.y ), size ) : vec2( 0.0 );
		if ( back.w < 1.5 && shut.y < 0.5 ) F.y = 0.0;
		float framing = 1.0 - ( 1.0 - F.x ) * ( 1.0 - F.y );
		float deep = depth / ( depth + 0.8 * min( span.x, span.y ) );    // how much of the sky the hole hides

		// ---- glass ----
		vec3 lean = ( T * ( r.z - 0.5 ) + B * ( r.w - 0.5 ) ) * 2.0; vec2 bulge = fract( at / size ) - 0.5;
		vec3 n = normalize( N + ( lean + ( T * bulge.x + B * bulge.y ) * 1.3 ) * trim.w * close );
		float cosine = clamp( dot( V, n ), 0.0, 1.0 ), fresnel = pane.a > 0.0 ? pane.a + ( 1.0 - pane.a ) * pow( 1.0 - cosine, 5.0 ) : 0.0;
		vec3 body = pane.rgb * 0.7;
		float blind = 0.0;
		if ( room.x > 0.0 ) {
			// A blind hangs from the head of the pane, down as far as someone left it.
			float down = fract( r.x * 7.3 + r.y ) * 0.9 + 0.1, y = fract( at.y / size.y );
			blind = mix( room.x * 0.5, step( 1.0 - room.x, r.x ) * clamp( ( y - 1.0 + down ) * size.y / w.y + 0.5, 0.0, 1.0 ), close );
			body = mix( body, vec3( 0.3, 0.29, 0.265 ), blind * 0.62 );
		}
		vec3 glow = vec3( 0.0 ), rear = vec3( 0.0 ); float sheen = 1.0 - framing;
		if ( room.w < 0.5 ) {
			// Homes light up a window at a time, offices a suite, and now and then a floor.
			float suite = floor( room.y ), share = fract( room.y ) * ( 1.0 + 2.4 * uStorm ), on; vec4 who = r;
			if ( suite > 0.0 ) {
				vec2 cell = home * back.zw + floor( at / size ); vec4 storey = chances( ivec3( 3, int( cell.y ), seed + 31 ) );
				who = chances( ivec3( int( floor( cell.x / ( suite * ( 0.6 + 0.9 * storey.x ) ) + storey.y * 9.0 ) ), int( cell.y ), seed + 47 ) );
				who.y = storey.z > 0.94 ? 1.0 : who.y; who.z = who.z * 0.6 + 0.4;
			}
			on = mix( share, step( 1.0 - share, who.y ) * ( suite > 0.0 ? step( 0.12, r.y ) * ( 0.8 + 0.4 * r.w ) : 1.0 ), close );
			// From below you see the ceiling, where the lamps are, at the top of the pane.
			glow = mix( vec3( 1.0, 0.8, 0.54 ), vec3( 0.86, 0.94, 1.0 ), step( 0.55, who.z ) ) * on * uIndoors * ( 0.75 - 0.4 * blind ) * sheen
				* mix( 0.8, 0.45 + 0.7 * fract( at.y / size.y ), close );
			rear = mix( body, trim.rgb, framing );
			if ( band.a > 0.0 ) {
				float slab = covered( p.y + s.y, w.y, 0.0, band.a, per.y ), edge = covered( p.y + s.y, w.y, band.a - 0.5 * back.y, band.a + 0.5 * back.y, per.y );
				rear = mix( mix( rear, band.rgb, slab * ( 1.0 - framing ) ), trim.rgb, edge ); glow *= 1.0 - slab; sheen *= ( 1.0 - 0.35 * slab ) * ( 1.0 - edge );
			}
		} else if ( room.w < 1.5 ) {
			// A balcony: at the back a pale wall with a glass door in it.
			vec2 door = covered( p + s, w, a + vec2( span.x * 0.16, 0.05 ), vec2( a.x + span.x * 0.9, 2.25 ), per ); float hung = door.x * door.y;
			rear = mix( paint * 0.92, mix( body, trim.rgb, F.x ), hung ); sheen = hung * ( 1.0 - F.x );
			glow = vec3( 1.0, 0.8, 0.54 ) * step( 1.0 - room.y * ( 1.0 + 2.4 * uStorm ), r.y ) * close * uIndoors * 0.7 * sheen;
		} else {
			// A shop: a room behind the glass, lit from its ceiling.
			vec3 into = vec3( - eye.xy / eye.z, 1.0 ); vec2 q = p + s - home * per; float D = 4.6;
			vec4 shopkeeper = chances( ivec3( home, seed + 77 ) );
			vec2 wide = ( mix( vec2( 0.0 ), per, step( 0.0, into.xy ) ) - q ) / ( into.xy + vec2( 1e-4 ) );
			float t = min( D, min( wide.x, wide.y ) ); vec3 hit = vec3( q, 0.0 ) + into * t;
			vec3 tint = mix( vec3( 1.0, 0.87, 0.7 ), vec3( 0.92, 0.97, 1.0 ), shopkeeper.x ), surface;
			float fall = 1.0 / ( 1.0 + 0.09 * hit.z * hit.z );
			if ( t >= D ) {
				// Shelves on the back wall, with things on them.
				vec2 g = hit.xy * vec2( 3.1, 2.2 ); vec4 thing = chances( ivec3( floor( g ), seed + 5 ) );
				surface = mix( vec3( 0.42, 0.39, 0.35 ), mix( vec3( thing.r ), thing.rgb, 0.3 ) * 0.45 + 0.04, step( 0.4, shopkeeper.z ) * step( 0.35, thing.a ) * step( 0.14, fract( g.y ) ) * step( hit.y, 2.6 ) );
			} else if ( wide.y < wide.x ) surface = into.y > 0.0
				? vec3( 0.62 ) + 5.0 * step( abs( fract( hit.x / 1.5 ) - 0.5 ), 0.09 ) * step( 0.25, fract( hit.z / 1.3 ) ) : vec3( 0.25, 0.22, 0.19 );
			else surface = vec3( 0.44, 0.41, 0.37 );
			vec3 inside = surface * tint * fall * mix( 0.5, 1.0, shopkeeper.y ) * room.y;
			glow = mix( vec3( 0.42 ) * tint, inside, close ) * uIndoors * 1.5 * sheen; rear = mix( vec3( 0.012 ), trim.rgb, framing );
		}
		if ( fresnel > 0.0 && glass > 0.01 ) {
			vec3 mirror = reflect( - V, n ); float soft = ( 1.0 - close ) * 3.0 + 0.4;
			vec3 seen = townMirror( mirror, soft );
			if ( uStorm < 0.5 ) seen += uSunColor * 9.0 * smoothstep( 0.99985, 0.99996, dot( mirror, uSunDir ) ) * close;
			vec3 stain = pane.rgb / max( max( pane.r, pane.g ), max( pane.b, 1e-3 ) );
			mirrored = glass * fresnel * sheen;
			glow = glow * ( 1.0 - fresnel ) + seen * mix( vec3( 1.0 ), stain, 0.42 ) * fresnel * sheen;
		}
		// ---- put together: what the sun lights, what the sky lights, what shines ----
		vec3 side = paint * 0.94;
		townSun = paint * ( 1.0 - open ) + side * reveal * 0.8 + rear * lit;
		townSky = paint * ( 1.0 - open ) + side * reveal * ( 1.0 - 0.75 * deep ) + rear * glass * ( 1.0 - deep );
		townGlow = glow * glass;
		if ( room.w > 0.5 && room.w < 1.5 ) {
			// The front of the balcony stands in the plane of the wall.
			float front = covered( p.y, w.y, 0.0, band.a, per.y ) * A.x, rail = covered( p.y, w.y, band.a - 0.05, band.a, per.y ) * A.x;
			if ( room.z > 0.5 ) {
				float f = 0.07 + 0.93 * pow( 1.0 - clamp( dot( V, N ), 0.0, 1.0 ), 5.0 );
				vec3 sheet = townMirror( reflect( - V, N ), 1.5 ) * f, through = band.rgb * 0.16;
				townSun = mix( townSun, townSun * 0.5 + through, front ); townSky = mix( townSky, townSky * 0.5 + through, front ); townGlow = mix( townGlow, townGlow * 0.6 + sheet, front );
				townSun = mix( townSun, trim.rgb, rail ); townSky = mix( townSky, trim.rgb, rail );
			} else {
				vec3 slab = band.rgb * vPaint.rgb * vPaint.rgb * ( 0.9 + 0.2 * fine.r ) * mix( 1.0, 0.8, soot );
				townSun = mix( townSun, slab, front ); townSky = mix( townSky, slab, front ); townGlow *= 1.0 - front;
			}
		}
		vec2 turned = max( A - G, 0.0 );
		vec3 cheek = - T * sign( s.x ) * turned.x * A.y - B * sign( s.y ) * turned.y * A.x;
		N = normalize( N * ( 1.0 - reveal ) + cheek * reveal / max( turned.x * A.y + turned.y * A.x, 1e-3 ) + N * 1e-3 );
		normal = normalize( ( viewMatrix * vec4( N, 0.0 ) ).xyz );
	} else townSun = townSky = paint;
	townSky *= vBay.w; townGlow *= vBay.w;
	diffuseColor.rgb = vec3( 1.0 );
	roughnessFactor = mix( wall.a, 0.9, open );
}`;

/** One material for all of it. */
export function makeFacadeMaterial() {
  const grit = makeGritTexture(), looks = lookTexture();
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  material.gritMap = grit; material.lookMap = looks;      // own properties, so taking the circuit down finds and frees them
  material.userData.means = meanColours;   // its colours are in the paint attribute: how the skyline's plan reads them
  const uniforms = { tLook: { value: looks }, gritMap: { value: grit }, uSunWorld: forest.uSunWorld, ...storm, ...skyLook, tStreet: town.tStreet, uStreet: town.uStreet, uIndoors: town.uIndoors, uPixel: thin.uPixel };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec4 face;         // metres along and up the wall, width of a bay, height of a floor
attribute vec4 paint;        // colour (its root), kind of wall
attribute float number;      // which building, and after the point the share of the sky it cannot see
attribute vec4 swell;        // of a bar: the way it may thicken, and half its width (fabric.js)
${THIN_GLSL}varying vec2 vFace;
varying vec3 vTown;
flat varying vec4 vBay;
flat varying vec4 vPaint;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; if ( swell.w > 0.0 ) transformed += swell.xyz * 2.0 * fatten( ( modelViewMatrix * vec4( position, 1.0 ) ).xyz, swell.w * 0.25 );')
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
	vFace = face.xy; vBay = vec4( face.zw, floor( number + 1e-3 ), 1.0 - fract( number + 1e-3 ) ); vPaint = paint;
	vTown = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <normal_fragment_maps>', FACE)
      // The windows mirror the street themselves; the rest is too rough to.
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', ''))
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
	reflectedLight.directDiffuse *= townSun; reflectedLight.indirectDiffuse *= townSky;
	totalEmissiveRadiance += townGlow;`);
  };
  material.customProgramCacheKey = () => 'facade';
  return material;
}
