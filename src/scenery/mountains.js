/**
 * The country round a circuit, from about a kilometre out to the skyline.
 *
 * One continuous piece of land in a ring, not a set of cut-outs, so near spurs
 * cross in front of far summits and everything shifts rightly as the cars go
 * round. The GPU works it out once, when the circuit is first shown:
 *
 *   height   a landscape for the kind of country, then five sizes of gully cut
 *            down whatever slope is there, the way water cuts them
 *   lie      which way each spot faces, whether the sun reaches it past the
 *            other hills, and how much sky it sees
 *   tiles    close detail: jointed rock, and treetops seen from below
 *
 * After that it is a plain mesh: a grid of one eighth of the ring, drawn eight
 * times (three or four of them in view), its heights read in the vertex shader,
 * with snow, rock, trees and fields laid on in the pixel shader by height,
 * slope and shelter.
 */
import * as THREE from 'three';
import { SUN_DIR } from '../sun.js';
import { storm, STORM_SKY_GLSL, wet } from '../rain/shared.js';
import { forest } from './forest/crownLight.js';
import { brush, canvasFor, NOISE_GLSL, paint } from './paint.js';
import { paintRock, rockTile, STRATA_GLSL } from './rock.js';
import { rand } from './rng.js';

const ROUND = 2048, OUT = 256;                       // texels of the maps, round and outward
const SECTORS = 8, COLUMNS = 192, ROWS = 64;         // of the mesh
const TILE = 512;

const LAND_GLSL = /* glsl */`
precision highp float; precision highp int;
#define TAU 6.2831853
uniform vec2 uGrid, uRing, uSeed;
layout( location = 0 ) out vec4 result;
${NOISE_GLSL}
// Sharp crests, each octave strongest on the crests of the one before.
float crests( vec2 p ) {
	float s = 0.0, a = 0.56, w = 1.0;
	for ( int i = 0; i < 4; i ++ ) {
		float v = max( 0.0, 1.0 - 1.75 * abs( waves( p, 0 ).x ) ); v *= v;
		s += a * w * v; w = clamp( v * 1.7, 0.0, 1.0 ); a *= 0.5; p = mat2( 1.62, 1.18, - 1.18, 1.62 ) * p + 3.7;
	}
	return s;
}
// Round tops with creased valleys between them.
float downs( vec2 p ) {
	float s = 0.0, a = 0.6;
	for ( int i = 0; i < 4; i ++ ) { s += a * min( 1.0, 2.1 * abs( waves( p, 0 ).x ) ); a *= 0.42; p = mat2( 1.62, 1.18, - 1.18, 1.62 ) * p + 5.1; }
	return s;
}
float uneven( vec2 dir, float k, float seed ) { return 0.5 + 0.9 * swells( dir * k + seed * 1.7 + uSeed, 2 ); }
`;

/**
 * Kinds of country. `land` gives the height in metres of a spot p (metres from
 * the middle, r out, dir the direction). `gully` is the depth and spacing of
 * the largest gullies; the four smaller sizes follow from it. `tone` is its
 * colour from afar, `cloud` between which heights the rain cloud swallows it.
 * `trees` puts their tops on the skyline: up to which height, on what slope.
 */
const KINDS = {
  // An alpine pass: forest, scree, then pale walls with snow lying in them.
  near: {
    tone: [0.17, 0.20, 0.23], ring: [900, 2500], gully: [30, 250], conifers: 1, cloud: [190, 330],
    land: /* glsl */`
float land( vec2 p, float r, vec2 dir ) {
	float foot = 1000.0 + 330.0 * uneven( dir, 1.9, 1.0 );
	float mass = smoothstep( 0.18, 0.85, uneven( dir, 1.45, 5.0 ) );
	float rise = smoothstep( foot - 60.0, foot + 980.0, r );
	vec2 q = p / 880.0 + uSeed;
	q += 0.35 * vec2( waves( q * 0.9, 0 ).x, waves( q * 0.9 + 9.0, 0 ).x );
	float peak = crests( q );
	float h = rise * ( 180.0 + 390.0 * mass ) * ( 0.42 + 1.02 * peak ) + smoothstep( 1500.0, 2420.0, r ) * ( 260.0 * peak + 70.0 );
	h += 26.0 * smoothstep( foot - 60.0, foot + 200.0, r ) * swells( p / 210.0, 2 );
	// Beds of hard rock: walls, with ledges between.
	float bed = 128.0, x = ( h + 46.0 * waves( p / 520.0 + 4.0, 0 ).x ) / bed, f = fract( x );
	float stair = ( floor( x ) + f * 0.5 + 0.5 * smoothstep( 0.5, 0.86, f ) - x ) * bed;
	return h + stair * 0.85 * smoothstep( 150.0, 280.0, h ) - 34.0 * ( 1.0 - smoothstep( foot - 200.0, foot + 60.0, r ) );
}
float wooded( float h, float slope, vec2 p ) { return smoothstep( 0.0, 0.25, ( 205.0 + 90.0 * waves( p / 300.0, 0 ).x - h ) / 120.0 ) * smoothstep( 1.15, 0.8, slope ) * 13.0; }`,
  },
  // Wooded hills with meadows in them, one behind another. Kept low: this is
  // parkland, not a mountain circuit.
  far: {
    tone: [0.13, 0.17, 0.17], ring: [1100, 2700], gully: [7, 270], conifers: 0.35, cloud: [240, 360],
    land: /* glsl */`
float land( vec2 p, float r, vec2 dir ) {
	float foot = 1240.0 + 420.0 * uneven( dir, 1.7, 2.0 );
	float mass = 0.35 + 0.85 * smoothstep( 0.2, 0.8, uneven( dir, 1.6, 6.0 ) );
	vec2 q = p / 1150.0 + uSeed; q += 0.3 * vec2( waves( q, 0 ).x, waves( q + 9.0, 0 ).x );
	float hill = downs( q );
	float h = smoothstep( foot - 80.0, foot + 620.0, r ) * mass * ( 34.0 + 160.0 * hill ) + smoothstep( 1850.0, 2650.0, r ) * ( 70.0 + 200.0 * hill * mass );
	return h - 30.0 * ( 1.0 - smoothstep( foot - 260.0, foot + 40.0, r ) );
}
float wooded( float h, float slope, vec2 p ) { return smoothstep( - 0.06, 0.1, swells( p / 330.0 + 3.0, 3 ) + ( h - 40.0 ) / 190.0 ) * 12.0; }`,
  },
  // Farmland in long swells.
  hills: {
    tone: [0.19, 0.19, 0.15], ring: [1050, 2700], gully: [3.5, 320], conifers: 0.1, cloud: [260, 380],
    land: /* glsl */`
float land( vec2 p, float r, vec2 dir ) {
	float foot = 1180.0 + 460.0 * uneven( dir, 1.6, 3.0 );
	float mass = 0.3 + 0.9 * smoothstep( 0.2, 0.85, uneven( dir, 1.5, 7.0 ) );
	vec2 q = p / 1500.0 + uSeed; q += 0.25 * vec2( waves( q, 0 ).x, waves( q + 9.0, 0 ).x );
	float hill = downs( q );
	float h = smoothstep( foot - 100.0, foot + 760.0, r ) * mass * ( 26.0 + 100.0 * hill ) + smoothstep( 1700.0, 2650.0, r ) * ( 55.0 + 125.0 * hill * mass );
	return h - 24.0 * ( 1.0 - smoothstep( foot - 260.0, foot + 40.0, r ) );
}
float wooded( float h, float slope, vec2 p ) { return smoothstep( 0.1, 0.16, swells( p / 260.0 + 3.0, 3 ) + ( h - 70.0 ) / 520.0 ) * 11.0; }`,
  },
  // What is left of a plateau: flat tops, one wall, and the slope of what has
  // fallen from it.
  mesa: {
    tone: [0.30, 0.20, 0.14], ring: [950, 2700], gully: [9, 110], conifers: 0, cloud: [330, 460],
    land: /* glsl */`
float land( vec2 p, float r, vec2 dir ) {
	vec2 q = p / 1000.0 + uSeed;
	float table = waves( q * 1.5, 0 ).x * 1.25 + 0.45 * waves( q * 3.1 + 4.0, 0 ).x + 0.10 * waves( p / 190.0, 0 ).x + 0.045 * waves( p / 62.0, 0 ).x;
	table += smoothstep( 1700.0, 2600.0, r ) * 0.20 - 0.22 - 0.5 * ( 1.0 - smoothstep( 1000.0, 1250.0, r ) );
	float top = 132.0 + 105.0 * smoothstep( 1400.0, 2500.0, r ) + 16.0 * waves( p / 900.0, 0 ).x + 13.0 * waves( p / 210.0, 0 ).x + 7.0 * waves( p / 74.0, 0 ).x;
	float fallen = smoothstep( - 0.30, 0.0, table );
	float h = top * ( 0.44 * fallen * ( 0.4 + 0.6 * fallen ) + 0.56 * smoothstep( 0.0, 0.032, table ) );
	return h + 9.0 * swells( p / 420.0, 3 ) - 16.0 * ( 1.0 - smoothstep( 950.0, 1150.0, r ) );
}
float wooded( float h, float slope, vec2 p ) { return 0.0; }`,
  },
};

const heightShader = (kind) => /* glsl */`${LAND_GLSL}${kind.land}
// Stripes along a slope, broken up and joined as streams are: every cell has
// its own set, and they are blended where cells meet.
vec3 furrows( vec2 p, vec2 across ) {
	vec2 i = floor( p ), f = p - i; vec3 s = vec3( 0.0 ); float total = 0.0;
	for ( int y = - 1; y <= 2; y ++ ) for ( int x = - 1; x <= 2; x ++ ) {
		ivec2 c = ivec2( i ) + ivec2( x, y );
		vec2 to = f - vec2( x, y ) + 0.5 * vec2( chance( c ), chance( c + 101 ) ) ;
		float w = exp( - 2.2 * dot( to, to ) ), turn = dot( to, across ) * TAU;
		s += vec3( cos( turn ), - sin( turn ) * across * TAU ) * w; total += w;
	}
	return s / total;
}
float at( vec2 p ) { float r = length( p ); return land( p, r, p / r ); }
void main() {
	float a = ( gl_FragCoord.x - 0.5 ) / uGrid.x * TAU, r = mix( uRing.x, uRing.y, ( gl_FragCoord.y - 0.5 ) / ( uGrid.y - 1.0 ) );
	vec2 p = vec2( sin( a ), cos( a ) ) * r;
	float h = at( p ), e = 4.0;
	vec2 slope = vec2( at( p + vec2( e, 0.0 ) ) - h, at( p + vec2( 0.0, e ) ) - h ) / e;
	float depth = ${kind.gully[0].toFixed(1)}, spacing = ${kind.gully[1].toFixed(1)};
	for ( int i = 0; i < 5; i ++ ) {
		float s = length( slope ), k = depth * smoothstep( 0.04, 0.7, s );
		vec3 cut = furrows( p / spacing, vec2( - slope.y, slope.x ) / max( s, 1e-4 ) );
		h += k * ( cut.x - 0.35 ); slope += k * cut.yz / spacing;
		depth *= 0.5; spacing *= 0.5;
	}
	float trees = wooded( h, length( slope ), p );
	trees *= 0.55 + 0.6 * chance( ivec2( gl_FragCoord.xy ) );
	// Half floats hold whole metres and their fractions apart exactly.
	result = vec4( floor( h ), fract( h ), trees, 1.0 );
}`;

// Rock does not stand in needles: nothing rises above what is round it by more
// than a wall would.
const trimShader = /* glsl */`
precision highp float; precision highp sampler2D;
#define TAU 6.2831853
uniform sampler2D tHigh; uniform vec2 uGrid, uRing;
layout( location = 0 ) out vec4 result;
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ), n = ivec2( uGrid );
	vec4 was = texelFetch( tHigh, at, 0 );
	float r = mix( uRing.x, uRing.y, float( at.y ) / ( uGrid.y - 1.0 ) ), h = was.x + was.y;
	vec2 step_ = vec2( TAU * r / uGrid.x, ( uRing.y - uRing.x ) / ( uGrid.y - 1.0 ) );
	for ( int y = - 5; y <= 5; y ++ ) for ( int x = - 5; x <= 5; x ++ ) {
		vec4 q = texelFetch( tHigh, ivec2( ( at.x + x + n.x ) % n.x, clamp( at.y + y, 0, n.y - 1 ) ), 0 );
		h = min( h, q.x + q.y + 2.1 * length( vec2( x, y ) * step_ ) );
	}
	result = vec4( floor( h ), fract( h ), was.z, 1.0 );
}`;

const lieShader = /* glsl */`
precision highp float; precision highp sampler2D;
#define TAU 6.2831853
uniform sampler2D tHigh; uniform vec2 uGrid, uRing; uniform vec3 uSun;
layout( location = 0 ) out vec4 result;
float high( vec2 p ) {
	float r = length( p );
	vec4 h = textureLod( tHigh, vec2( atan( p.x, p.y ) / TAU + 0.5 / uGrid.x, ( clamp( ( r - uRing.x ) / ( uRing.y - uRing.x ), 0.0, 1.0 ) * ( uGrid.y - 1.0 ) + 0.5 ) / uGrid.y ), 0.0 );
	return h.x + h.y;
}
void main() {
	float a = ( gl_FragCoord.x - 0.5 ) / uGrid.x * TAU, r = mix( uRing.x, uRing.y, ( gl_FragCoord.y - 0.5 ) / ( uGrid.y - 1.0 ) );
	vec2 dir = vec2( sin( a ), cos( a ) ), p = dir * r;
	float h = high( p ), e = 5.0;
	vec3 n = normalize( vec3( high( p - vec2( e, 0.0 ) ) - high( p + vec2( e, 0.0 ) ), 2.0 * e, high( p - vec2( 0.0, e ) ) - high( p + vec2( 0.0, e ) ) ) );
	float open = 1.0, t = 9.0;
	for ( int i = 0; i < 44; i ++ ) {
		vec2 q = p + uSun.xz * t;
		if ( dot( q, q ) < uRing.x * uRing.x ) break;
		open = min( open, ( h + 1.5 + uSun.y * t - high( q ) ) / ( 2.0 + t * 0.022 ) );
		if ( open < - 1.0 ) break;
		t *= 1.115;
	}
	float sky = 0.0;
	for ( int i = 0; i < 8; i ++ ) {
		float b = ( float( i ) + 0.5 ) / 8.0 * TAU, up = 0.0; vec2 d = vec2( sin( b ), cos( b ) );
		for ( float s = 14.0; s < 300.0; s *= 2.6 ) up = max( up, ( high( p + d * s ) - h ) / s );
		sky += 1.0 - up / sqrt( 1.0 + up * up );
	}
	result = vec4( n.xz * 0.5 + 0.5, smoothstep( - 1.0, 1.0, open ), sky / 8.0 );
}`;

/**
 * Trees on a hillside as they show from below it: rows of crowns, the nearer
 * in front of the farther. Red and green hold how a crown leans at that spot,
 * blue a tone for each tree, alpha the light that reaches into it.
 */
const woodShader = /* glsl */`
precision highp float; precision highp int;
#define TAU 6.2831853
uniform float uConifers;
layout( location = 0 ) out vec4 result;
${NOISE_GLSL}
void main() {
	const int ACROSS = 18, UP = 36;
	const float WIDE = 128.0;
	vec2 p = gl_FragCoord.xy / ${TILE.toFixed(1)} * WIDE;
	float row = WIDE / float( UP ), col = WIDE / float( ACROSS );
	result = vec4( 0.5, 0.5, 0.35, 0.12 );
	int near = int( floor( ( p.y - 17.0 ) / row ) );
	for ( int j = near; j <= near + 6; j ++ ) for ( int i = - 1; i <= 1; i ++ ) {
		float shift = 0.5 * float( j & 1 );
		ivec2 c = ivec2( int( floor( p.x / col - shift ) ) + i, j ), k = ivec2( ( c.x + ACROSS * 4 ) % ACROSS, ( c.y + UP * 4 ) % UP );
		float r1 = chance( k ), r2 = chance( k + 31 ), r3 = chance( k + 77 ), r4 = chance( k + 119 );
		bool fir = r4 < uConifers;
		float tall = fir ? 11.0 + 5.5 * r3 : 8.5 + 4.0 * r3, half_ = fir ? 2.5 + 1.0 * r2 : 3.9 + 1.7 * r2;
		vec2 foot = vec2( ( float( c.x ) + shift + 0.2 + 0.6 * r1 ) * col, ( float( j ) + 0.7 * r2 ) * row );
		vec2 q = vec2( ( p.x - foot.x ) / half_, ( p.y - foot.y ) / tall );
		if ( q.y < 0.0 || q.y > 1.0 ) continue;
		vec3 fray = waves( p * 0.9 + 11.0 * float( k.x + 40 * k.y ), 0 );
		if ( fir ) {
			float tier = fract( q.y * 8.0 + r1 ), w = pow( 1.0 - q.y, 0.85 ) * ( 0.72 + 0.34 * ( 1.0 - tier ) ) + 0.16 * fray.x * ( 1.0 - q.y );
			if ( abs( q.x ) > w ) continue;
			float x = q.x / max( w, 0.05 );
			result = vec4( x * 0.42 + 0.5, 0.5 + 0.30 * ( 0.4 - tier ), r3, ( 0.28 + 0.72 * smoothstep( 0.05, 0.75, q.y ) ) * ( 0.62 + 0.38 * ( 1.0 - tier ) ) );
		} else {
			q.y = q.y * 2.0 - 1.0; q += 0.22 * fray.yz * 0.35 + vec2( 0.0, 0.10 * fray.x );
			float d = dot( q, q ) + 0.34 * fray.x;
			if ( d > 1.0 ) continue;
			vec3 lump = waves( p * 0.52 + 5.0 * float( k.x + 40 * k.y ), 0 );
			vec2 lean = clamp( q * 0.8 - lump.yz * 0.32, - 1.0, 1.0 );
			result = vec4( lean * 0.5 + 0.5, r3, ( 0.32 + 0.68 * smoothstep( - 0.9, 0.5, q.y ) ) * ( 0.8 + 0.5 * lump.x ) );
		}
		return;
	}
}`;

/**
 * Single trees standing about in the fields: x is 1 inside a crown, y how far
 * up it. They are drawn on the ground they hide from the eye: `hides` is how
 * much of it for each metre of tree, the flatter it lies the more, and `aside`
 * how far that strip leads to the side for each metre outward.
 */
const LONE_GLSL = /* glsl */`
vec2 lone( vec2 at, float share, float hides, float aside ) {
	const vec2 ROOM = vec2( 46.0, 170.0 );
	at.x -= aside * fract( at.y / ROOM.y ) * ROOM.y;
	vec2 p = at / ROOM, c = floor( p );
	vec4 r = fract( sin( vec4( dot( c, vec2( 41.3, 289.1 ) ), dot( c, vec2( 113.5, 71.9 ) ), dot( c, vec2( 67.7, 157.3 ) ), dot( c, vec2( 19.1, 233.7 ) ) ) ) * 43758.5453 );
	if ( r.x > share ) return vec2( 0.0 );
	float wide = 3.6 + 3.6 * r.y, tall = wide * ( 1.9 + 0.7 * r.z ) * hides, fit = min( 1.0, 160.0 / tall );
	wide *= fit; tall *= fit;
	vec2 q = ( fract( p ) * ROOM - vec2( mix( 9.0, 37.0, r.w ), 4.0 ) ) / vec2( wide, tall );
	if ( q.y < 0.0 || q.y > 1.0 ) return vec2( 0.0 );
	// A crown on a short trunk.
	vec2 round_ = vec2( q.x, ( q.y - 0.56 ) / 0.44 );
	float ragged = 0.13 * sin( at.x * 1.15 + r.y * 40.0 ) * sin( at.y / hides * 0.95 + r.z * 40.0 ) + 0.06 * sin( at.x * 2.7 + at.y / hides * 1.9 );
	return vec2( max( smoothstep( 1.06, 0.88, length( round_ ) + ragged ), step( abs( q.x ), 0.09 ) * step( q.y, 0.3 ) ), q.y );
}`;

/**
 * Blocks of uneven width along x, about one to a unit: how far across this one
 * we are (-1 to 1), how far from its nearest side, and a number of its own.
 */
const PILLAR_GLSL = /* glsl */`
float pillarSide( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
vec4 pillar( float x, float row ) {
	float c = floor( x ), at = x - c, side = 0.66 * pillarSide( vec2( c, row ) );
	if ( at < side ) { c -= 1.0; at += 1.0; side = 0.66 * pillarSide( vec2( c, row ) ); }
	float wide = 1.0 + 0.66 * pillarSide( vec2( c + 1.0, row ) ) - side, t = ( at - side ) / wide;
	return vec4( t * 2.0 - 1.0, min( t, 1.0 - t ) * wide, pillarSide( vec2( c, row + 7.3 ) ), wide );
}`;

/** What lies on the ground, by kind. Each sets `ground`, `n` and `shut`. */
const COVER = {
  near: /* glsl */`
	float scarp = ( coarse.a - 0.5 ) * 0.7 + ( fine.a - 0.5 ) * 0.4;
	vec3 stone = mix( vec3( 0.235, 0.232, 0.232 ), vec3( 0.46, 0.442, 0.415 ), clamp( 0.5 + scarp * 1.3, 0.0, 1.0 ) );
	stone = mix( stone, vec3( 0.40, 0.34, 0.27 ), 0.5 * smoothstep( 0.1, 0.5, scarp ) );
	vec3 rubble = vec3( 0.36, 0.345, 0.32 ) * ( 0.75 + 0.5 * fine.a ), turf = mix( vec3( 0.085, 0.105, 0.035 ), vec3( 0.13, 0.125, 0.055 ), coarse.a );
	float flat_ = n.y;
	float bare = smoothstep( 0.79, 0.68, flat_ + scarp * 0.16 );
	ground = mix( mix( turf, rubble, smoothstep( 215.0, 330.0, y + scarp * 150.0 + ( 0.85 - flat_ ) * 300.0 ) ), stone, bare );
	n = normalize( n + ( side * lean.x + up * lean.y ) * mix( 0.25, 0.95, bare ) );
	shut = mix( 1.0, mix( coarse.b, 1.0, 0.25 ) * mix( fine.b, 1.0, 0.45 ), bare );
	// Snow lies where the rock itself is flat enough to hold it, and that is
	// decided ledge by ledge: a steep face is striped with it to the top, the
	// ribs and the crest stand out bare, and it fills the gullies.
	float ledge = normalize( lie + ( side * lean.x + up * lean.y ) * 0.62 ).y;
	float snow = smoothstep( - 0.035, 0.055, 0.40 * smoothstep( 200.0, 340.0, y ) + 0.40 * smoothstep( 330.0, 680.0, y ) - 0.50 + ( ledge - 0.76 ) * 0.78 + ( flat_ - 0.76 ) * 0.50 + ( 0.80 - sky ) * 1.05 + scarp * 0.20 );
	ground = mix( ground, vec3( 0.80, 0.83, 0.87 ), snow ); n = normalize( mix( n, lie, snow * 0.55 ) ); shut = mix( shut, 1.0, snow );
	// Woods climb the ribs in fingers and leave the gullies, where snow slides,
	// and the gentle shoulders, where cattle graze.
	float glade = smoothstep( 0.02, 0.20, texture2D( tRock, face / 1900.0 + 0.2 ).a - 0.56 + 0.45 * ( coarse.a - 0.5 ) + ( flat_ - 0.84 ) * 1.1 ) * smoothstep( 20.0, 70.0, y );
	// Every tree has its own limit, so the wood thins out into single ones.
	float grow = ( 215.0 - y ) / 170.0 + ( flat_ - 0.74 ) * 1.1 + ( sky - 0.80 ) * 1.5 + scarp * 0.5 - glade * 1.2, own = smoothstep( 6.0, 2.0, fwidth( face.x ) );
	float trees = smoothstep( 0.0, 0.08, grow + 0.22 - 0.62 * mix( 0.5, crown.b, own ) ) * mix( 1.0, smoothstep( 0.13, 0.20, crown.a ), own * smoothstep( 0.55, 0.15, grow ) );
	ground = mix( ground, mix( vec3( 0.060, 0.082, 0.026 ), vec3( 0.105, 0.138, 0.038 ), glade ) * ( 0.7 + 0.6 * fine.a ), smoothstep( 290.0, 190.0, y + scarp * 60.0 ) * ( 1.0 - 0.8 * bare * ( 1.0 - glade ) ) );`,
  far: /* glsl */`
	float patchy = ( coarse.a - 0.5 );
	vec3 meadow = mix( vec3( 0.075, 0.115, 0.028 ), vec3( 0.155, 0.150, 0.055 ), clamp( 0.5 + patchy * 2.2, 0.0, 1.0 ) );
	ground = meadow * ( 0.85 + 0.3 * fine.a );
	vec2 single = lone( land, 0.30, hides, aside );
	float trees = smoothstep( 1.0, 4.0, wood + patchy * 6.0 );
	if ( single.x > trees ) { trees = single.x; upTree = single.y; }`,
  hills: /* glsl */`
	// Fields: straight-edged, each its own crop, hedges between them.
	vec2 lot = vec2( land.x + place.z * 0.12, land.y ) / vec2( 210.0, 120.0 );
	lot.x += 0.37 * floor( lot.y ) + 0.05 * lot.y; vec2 cell = floor( lot ), in_ = abs( fract( lot ) - 0.5 );
	float crop = fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
	vec3 field = crop < 0.34 ? vec3( 0.34, 0.25, 0.095 ) : crop < 0.62 ? vec3( 0.085, 0.120, 0.030 ) : crop < 0.8 ? vec3( 0.19, 0.185, 0.065 ) : crop < 0.9 ? vec3( 0.16, 0.115, 0.07 ) : vec3( 0.115, 0.14, 0.04 );
	field = mix( field, vec3( 0.105, 0.125, 0.040 ), 0.5 * uWet );
	ground = field * ( 0.82 + 0.36 * fine.a );
	// Seen from down here a row of trees hides a good part of the field behind it.
	float beyond = fract( lot.y ) * 120.0;
	// Two sets of crowns, of different widths, one behind the other.
	vec2 col = ( land.x - aside * beyond ) / vec2( 9.7, 6.1 ) + cell.y * vec2( 5.3, 3.1 ), own = fract( sin( floor( col ) * 78.233 ) * 43758.5453 );
	vec2 crownTop = 1.0 - pow( abs( fract( col ) * 2.0 - 1.0 ), vec2( 2.2 ) ), high = mix( vec2( 2.2, 3.0 ), vec2( 12.0, 7.5 ), own * own ) * ( 0.42 + 0.58 * crownTop );
	float tall = max( high.x, high.y ) * ( 0.94 + 0.09 * sin( col.x * 23.0 ) * sin( col.y * 31.0 ) );
	tall = mix( tall, 5.2, smoothstep( 2.0, 6.0, fwidth( face.x ) ) ) * min( hides, 9.0 );
	float hedge = step( 0.22, fract( crop * 7.0 ) ) * smoothstep( 1.0, 0.92, beyond / tall );
	float line = step( 0.3, fract( crop * 11.0 ) ) * smoothstep( 0.470, 0.484, in_.x + ( own.y - 0.5 ) * 0.012 );
	vec2 single = lone( land, 0.16, hides, aside );
	float trees = max( line, smoothstep( 1.0, 4.0, wood ) );
	if ( single.x > trees ) { trees = single.x; upTree = single.y; }
	if ( hedge > 0.5 ) { trees = 1.0; upTree = beyond / tall; }`,
  mesa: /* glsl */`
	// Sand lies deep at the foot and in seams along the beds higher up. It
	// thins out over the rubble rather than stopping at an edge, and is mostly
	// ground from the rock above it.
	vec4 close = texture2D( tRock, face / 23.0 + 0.11 ), seams = texture2D( tRock, vec2( face.x / 330.0, face.y / 41.0 ) + 0.43 );
	float bare = smoothstep( 0.84, 0.64, n.y + ( coarse.a - 0.5 ) * 0.10 + ( fine.a - 0.5 ) * 0.10 + ( close.a - 0.5 ) * 0.07 + ( seams.a - 0.5 ) * 0.44 );
	// Upright joints split the wall into pillars, some as wide as a house and
	// some as a door. A bed has its own, or shares them with the one under it,
	// and juts out past the one over it. No two beds are equally thick.
	float even = y / 34.0; even += 0.30 * sin( 2.1 * even + 1.3 ) + 0.055 * sin( 5.3 * even );
	float bedAt = even + 0.36 * ( coarse.a - 0.5 ), bed = floor( bedAt ), over = fract( bedAt ), metres = length( vec2( dFdx( face.x ), dFdy( face.x ) ) );
	float shares = mod( bed, 2.0 ) * step( 0.4, fract( sin( bed * 12.9 ) * 437.5 ) ), worn = smoothstep( 0.34, 0.60, 0.55 * seams.a + 0.45 * coarse.a );
	vec4 broad = pillar( face.x / 52.0 + 0.10 * coarse.a, bed - shares ), slim = pillar( face.x / 15.0 + 0.16 * fine.a, bed + 31.0 );
	float wall = bare * smoothstep( 0.62, 0.36, n.y ), showBroad = wall * smoothstep( 16.0, 5.0, metres ), showSlim = wall * smoothstep( 5.0, 1.5, metres );
	lean = mix( lean, ( coarse.rg - 0.5 ) * 0.5 + ( fine.rg - 0.5 ) * 0.7, wall ) + ( close.rg - 0.5 ) * 0.9;
	lean.x += showBroad * ( ( broad.z - 0.5 ) * 1.1 + 0.9 * broad.x * broad.x * broad.x ) + showSlim * ( ( slim.z - 0.5 ) * 0.7 + 0.8 * slim.x * slim.x * slim.x );
	lean.y += wall * worn * ( 0.9 * smoothstep( 0.90, 0.99, over ) - 0.5 * smoothstep( 0.10, 0.02, over ) );
	float split = max( showBroad * smoothstep( 0.055, 0.0, broad.y ), 0.8 * showSlim * smoothstep( 0.09, 0.0, slim.y ) ) * ( 0.55 + 0.9 * close.a );
	split = max( split, 0.5 * wall * worn * smoothstep( 0.07, 0.0, over ) );
	// Water off the rim has left dark curtains down it.
	float varnish = wall * smoothstep( 0.50, 0.72, 0.6 * texture2D( tRock, vec2( face.x / 210.0, y / 1900.0 + 0.2 ) ).a + 0.4 * slim.z );
	vec3 stone = strata( y, mix( coarse.a, 0.5, 0.5 * wall ) ) * ( 0.75 + 0.5 * close.a ) * mix( 1.0, 0.86 + 0.28 * broad.z, showBroad ) * mix( vec3( 1.0 ), vec3( 0.60, 0.56, 0.58 ), varnish );
	vec3 sand = mix( mix( SAND_LOW, SAND_HIGH, fine.a ), stone * 1.25, 0.25 + 0.5 * smoothstep( 0.93, 0.72, n.y ) ) * ( 0.8 + 0.4 * close.a );
	ground = mix( sand, stone, bare );
	n = normalize( n + ( side * lean.x + up * lean.y ) * mix( 0.2, 1.0, bare ) );
	shut = mix( 1.0, mix( coarse.b, 1.0, 0.7 * wall ) * mix( fine.b, 1.0, 0.4 + 0.3 * wall ) * mix( close.b, 1.0, 0.5 ), bare ) * ( 1.0 - 0.72 * split );
	float trees = 0.0;`,
};

/** How far out this country takes over from the ground sheet. */
export const countryStart = (kind) => (KINDS[kind] || KINDS.far).ring[0];

/** @returns {{ show(renderer): void }} call it before the first view */
export function addDistantMountains(scene, kind = 'far', terrain = null) {
  const K = KINDS[kind] || KINDS.far;
  const ring = new THREE.Vector2(...K.ring), grid = new THREE.Vector2(ROUND, OUT), seed = new THREE.Vector2(rand() * 40, rand() * 40);

  const one = new THREE.BufferGeometry(), positions = [], uvs = [], index = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i <= COLUMNS; i++) {
    const t = i / COLUMNS / SECTORS, a = t * Math.PI * 2, r = K.ring[0] + (K.ring[1] - K.ring[0]) * j / (ROWS - 1);
    positions.push(Math.sin(a) * r, 0, Math.cos(a) * r); uvs.push(t, j / (ROWS - 1));
    if (j < ROWS - 1 && i < COLUMNS) { const o = j * (COLUMNS + 1) + i, p = o + COLUMNS + 1; index.push(o, p, o + 1, o + 1, p, p + 1); }
  }
  one.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  one.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  one.setIndex(index);
  const mid = Math.PI / SECTORS, middle = (K.ring[0] + K.ring[1]) / 2;
  one.boundingSphere = new THREE.Sphere(new THREE.Vector3(Math.sin(mid) * middle, 250, Math.cos(mid) * middle), Math.hypot((K.ring[1] - K.ring[0]) / 2, K.ring[1] * mid, 500));

  const high = canvasFor(ROUND, OUT, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping });
  const lie = canvasFor(ROUND, OUT, { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
  const wood = canvasFor(TILE, TILE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 2 });

  const material = new THREE.MeshLambertMaterial();
  Object.assign(material, { highMap: high.texture, lieMap: lie.texture, woodMap: wood.texture });   // freed with it
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      tHigh: { value: high.texture }, tLie: { value: lie.texture }, tWood: { value: wood.texture }, tRock: rockTile, uRing: { value: ring },
      uSunWorld: forest.uSunWorld, uSkyUp: forest.uSkyUp, uSkyDown: forest.uSkyDown, uWet: wet.uWet, ...storm,
    });
    const vary = 'varying vec3 vPlace;\nvarying vec4 vLie;\n';
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', /* glsl */`uniform sampler2D tHigh; uniform vec2 uRing;\n${vary}void main() {`)
      .replace('#include <begin_vertex>', /* glsl */`
	float turn = uv.x + atan( modelMatrix[ 2 ].x, modelMatrix[ 2 ].z ) * 0.15915494;
	vec2 spot = vec2( turn + ${(0.5 / ROUND).toFixed(8)}, ( uv.y * ${(OUT - 1).toFixed(1)} + 0.5 ) / ${OUT.toFixed(1)} );
	vec4 high = textureLod( tHigh, spot, 0.0 );
	vec3 transformed = vec3( position.x, high.x + high.y + high.z, position.z );
	vPlace = vec3( turn, transformed.y, mix( uRing.x, uRing.y, uv.y ) ); vLie = vec4( spot, high.z, 0.0 );`)
      // Haze thins with height: a summit is clearer than its foot.
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n\tvFogDepth *= 1.0 - 0.2 * smoothstep( 60.0, 620.0, transformed.y );');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', /* glsl */`uniform sampler2D tLie, tRock, tWood; uniform vec3 uSunWorld, uSkyUp, uSkyDown; uniform float uWet;\nuniform sampler2D tStormNoise;\n${vary}${STORM_SKY_GLSL}${STRATA_GLSL}${LONE_GLSL}${kind === 'mesa' ? PILLAR_GLSL : ''}\nvoid main() {`)
      // In the rain the high ground is in the cloud, whose ragged underside comes
      // down over it, and the rest is seen through miles of falling water.
      .replace('#include <fog_fragment>', /* glsl */`if ( uWet > 0.5 ) {
		float far_ = length( vFogRay );
		// Its folds are wider than they are tall, and drift with it. (Laid on the
		// rock instead, they would run down the slope like the teeth of a comb.)
		vec2 fold = vec2( ( vPlace.x + uDeckTurn ) * 11.0, vPlace.y / 420.0 );
		float hung = smoothstep( ${(K.cloud[0] - 30).toFixed(1)}, ${(K.cloud[1] + 40).toFixed(1)}, vPlace.y + 230.0 * ( texture2D( tStormNoise, fold ).r - 0.5 ) + 110.0 * ( texture2D( tStormNoise, fold * vec2( 3.0, 2.6 ) + 0.37 ).g - 0.5 ) );
		vec4 air = vec4( mix( stormLight( vFogRay / far_ ) * rainOnLand( far_ ), stormSky( vFogRay / far_, 1.0 ), hung ), 1.0 ), dim = vec4( uStormLow * 0.10, 1.0 );
		#ifdef TONE_MAPPING
			air.rgb = toneMapping( air.rgb ); dim.rgb = toneMapping( dim.rgb );
		#endif
		// It always rains harder over the hills. What is fine goes first, for the
		// drops scatter its light over its neighbours: far off only the outline is left.
		float through = exp( ( far_ + 0.6 * max( far_ - 1000.0, 0.0 ) ) / fogNear );
		gl_FragColor.rgb = mix( linearToOutputTexel( dim ).rgb, gl_FragColor.rgb, smoothstep( 0.04, 0.55, through ) * ( 1.0 - smoothstep( 0.0, 0.45, hung ) ) );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( air ).rgb, max( 1.0 - through, hung ) );
	} else {
	#include <fog_fragment>
	}`)
      .replace('#include <map_fragment>', /* glsl */`
	vec3 place = vPlace; float y = place.y, wood = vLie.z;
	vec4 lay = texture2D( tLie, vLie.xy );
	vec3 lie = vec3( lay.x * 2.0 - 1.0, 0.0, lay.y * 2.0 - 1.0 ); lie.y = sqrt( max( 0.01, 1.0 - dot( lie, lie ) ) );
	vec3 n = lie; float sky = lay.a, shut = 1.0;
	// Across the face and up it, as the road sees it.
	vec3 out_ = vec3( sin( place.x * 6.2831853 ), 0.0, cos( place.x * 6.2831853 ) ), side = vec3( out_.z, 0.0, - out_.x ), up = normalize( vec3( 0.0, 1.0, 0.0 ) + out_ * 0.35 );
	vec2 face = vec2( place.x * 10000.0, y + 0.35 * place.z );
	vec4 coarse = texture2D( tRock, face / 400.0 ), fine = texture2D( tRock, face / 90.0 + 0.37 );
	vec2 lean = ( coarse.rg - 0.5 ) * 1.5 + ( fine.rg - 0.5 );
	vec3 ground;
	// Metres round and outward, along the slope, and what a tree there hides.
	vec2 land = vec2( place.x * 7600.0, place.z + y * 1.5 );
	float level = length( vFogRay.xz ), climb = - dot( lie.xz, vFogRay.xz ) / ( level * lie.y ), upTree = 0.7;
	float outward = max( dot( vFogRay.xz, out_.xz ) / level, 0.25 ) + 1.5 * max( climb, 0.0 );
	float hides = outward / max( climb - vFogRay.y / level, 0.045 ), aside = dot( vFogRay.xz, side.xz ) / level * 1210.0 / place.z / outward;
	vec4 crown = texture2D( tWood, face / 128.0 );
	${COVER[kind] || COVER.far}
	vec3 leaves = mix( vec3( 0.020, 0.034, 0.014 ), vec3( 0.052, 0.070, 0.022 ), crown.b ) * ( 0.75 + 0.5 * coarse.a );
	vec3 bough = normalize( side * ( crown.r * 2.0 - 1.0 ) * 1.1 + vec3( 0.0, 0.42 + ( crown.g * 2.0 - 1.0 ), 0.0 ) - out_ * 0.75 + lie * 0.35 );
	ground = mix( ground, leaves, trees ); n = normalize( mix( n, bough, trees ) ); shut = mix( shut, crown.a * mix( 0.55, 1.2, upTree ), trees );
	diffuseColor.rgb = ground;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );')
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_lambert_fragment>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <lights_fragment_begin>', /* glsl */`
	#if NUM_DIR_LIGHTS > 0
	{
		// The shade was cast by the dry sun; rain has none.
		float reach = mix( lay.b, 1.0, uWet ), day = saturate( dot( n, uSunWorld ) );
		day = mix( day, saturate( dot( n, uSunWorld ) * 0.7 + 0.3 ) * ( 0.35 + 0.9 * saturate( dot( lie, uSunWorld ) ) ), trees );
		reflectedLight.directDiffuse = directionalLights[ 0 ].color * day * reach * mix( 1.0, shut, 0.6 ) * RECIPROCAL_PI * diffuseColor.rgb;
	}
	#endif
	vec3 around = PI * 0.38 * mix( uSkyDown, uSkyUp, 0.5 + 0.5 * n.y );
	#if NUM_HEMI_LIGHTS > 0
		around += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, 0.5 + 0.5 * n.y );
	#endif
	reflectedLight.indirectDiffuse = around * sky * shut * RECIPROCAL_PI * diffuseColor.rgb;`);
  };
  material.customProgramCacheKey = () => `mountains-${kind}`;

  const group = new THREE.Group();
  group.name = 'mountains';
  group.position.set(terrain?.centre?.x ?? 0, 0, terrain?.centre?.z ?? 0);
  for (let k = 0; k < SECTORS; k++) {
    const mesh = new THREE.Mesh(one, material);
    mesh.name = 'mountains';
    mesh.rotation.y = k / SECTORS * Math.PI * 2;
    group.add(mesh);
  }
  scene.add(group);

  let shown = false;
  return {
    /** Its heights, for whoever wants to know how high it stands (skyline.js). */
    map: { high: high.texture, ring, grid, middle: new THREE.Vector2(group.position.x, group.position.z), colour: new THREE.Color(...K.tone) },
    show(renderer) {
      if (shown) return;
      shown = true;
      paintRock(renderer);
      const about = { uGrid: { value: grid }, uRing: { value: ring } };
      const first = canvasFor(ROUND, OUT, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping });
      paint(renderer, first, brush(heightShader(K), { ...about, uSeed: { value: seed } }), 4);
      paint(renderer, high, brush(trimShader, { ...about, tHigh: { value: first.texture } }), 4);
      first.dispose();
      paint(renderer, lie, brush(lieShader, { ...about, tHigh: { value: high.texture }, uSun: { value: SUN_DIR } }), 4);
      paint(renderer, wood, brush(woodShader, { uConifers: { value: K.conifers } }));
    },
  };
}
