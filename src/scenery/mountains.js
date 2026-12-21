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
import { brush, canvasFor, paint } from './paint.js';
import { rand } from './rng.js';

const ROUND = 2048, OUT = 256;                       // texels of the maps, round and outward
const SECTORS = 8, COLUMNS = 192, ROWS = 64;         // of the mesh
const TILE = 512;

// Gradient noise with its slope, and a few things made from it.
export const NOISE_GLSL = /* glsl */`
uint mixed( ivec2 c ) { uvec2 q = uvec2( c ) * uvec2( 1597334673u, 3812015801u ); uint n = ( q.x ^ q.y ) * 1597334673u; return n ^ ( n >> 15 ); }
float chance( ivec2 c ) { return float( mixed( c ) >> 8 ) / 16777216.0; }
vec2 spoke( ivec2 c ) { float a = float( mixed( c ) ) * 1.46291808e-9; return vec2( cos( a ), sin( a ) ); }
ivec2 wrapped( ivec2 c, ivec2 n ) { return n.x > 0 ? ( c % n + n ) % n : c; }
// Value, -0.7 to 0.7, and slope. Repeats every n units if n is given.
vec3 waves( vec2 p, ivec2 n ) {
	vec2 i = floor( p ), f = p - i;
	vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 ), du = 30.0 * f * f * ( f * ( f - 2.0 ) + 1.0 );
	ivec2 c = ivec2( i );
	vec2 a = spoke( wrapped( c, n ) ), b = spoke( wrapped( c + ivec2( 1, 0 ), n ) ), d = spoke( wrapped( c + ivec2( 0, 1 ), n ) ), e = spoke( wrapped( c + 1, n ) );
	float va = dot( a, f ), vb = dot( b, f - vec2( 1.0, 0.0 ) ), vd = dot( d, f - vec2( 0.0, 1.0 ) ), ve = dot( e, f - 1.0 ), k = va - vb - vd + ve;
	return vec3( va + u.x * ( vb - va ) + u.y * ( vd - va ) + u.x * u.y * k,
		a + u.x * ( b - a ) + u.y * ( d - a ) + u.x * u.y * ( a - b - d + e ) + du * ( u.yx * k + vec2( vb, vd ) - va ) );
}
vec3 waves( vec2 p, int n ) { return waves( p, ivec2( n ) ); }
float swells( vec2 p, int octaves ) {
	float s = 0.0, a = 0.5;
	for ( int i = 0; i < octaves; i ++ ) { s += a * waves( p, 0 ).x; p = mat2( 1.6, 1.2, - 1.2, 1.6 ) * p + 7.3; a *= 0.5; }
	return s;
}
`;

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
 * the largest gullies; the four smaller sizes follow from it. `trees` puts
 * their tops on the skyline: up to which height, on what slope.
 */
const KINDS = {
  // An alpine pass: forest, scree, then pale walls with snow lying in them.
  near: {
    ring: [900, 2500], gully: [30, 250], conifers: 1,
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
    ring: [1100, 2700], gully: [7, 270], conifers: 0.35,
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
    ring: [1050, 2700], gully: [3.5, 320], conifers: 0.1,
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
    ring: [950, 2700], gully: [9, 110], conifers: 0,
    land: /* glsl */`
float land( vec2 p, float r, vec2 dir ) {
	vec2 q = p / 1000.0 + uSeed;
	float table = waves( q * 1.5, 0 ).x * 1.25 + 0.45 * waves( q * 3.1 + 4.0, 0 ).x + 0.10 * waves( p / 190.0, 0 ).x + 0.045 * waves( p / 62.0, 0 ).x;
	table += smoothstep( 1700.0, 2600.0, r ) * 0.20 - 0.22 - 0.5 * ( 1.0 - smoothstep( 1000.0, 1250.0, r ) );
	float top = 132.0 + 105.0 * smoothstep( 1400.0, 2500.0, r ) + 16.0 * waves( p / 900.0, 0 ).x;
	float fallen = smoothstep( - 0.30, 0.0, table );
	float h = top * ( 0.44 * fallen * ( 0.4 + 0.6 * fallen ) + 0.40 * smoothstep( 0.0, 0.028, table ) + 0.16 * smoothstep( 0.05, 0.075, table ) );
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

// Shared by everything made of rock (mesas.js too), and kept between circuits.
export const rockTile = { value: null };
export function paintRock(renderer) {
  if (rockTile.value) return;
  const target = canvasFor(TILE, TILE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  rockTile.value = paint(renderer, target, brush(rockShader, {}));
}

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
	float snow = smoothstep( - 0.02, 0.07, ( y - 355.0 ) / 520.0 + ( flat_ - 0.74 ) * 1.05 + ( 0.80 - sky ) * 0.75 + scarp * 0.34 + lean.y * 0.10 );
	ground = mix( ground, vec3( 0.80, 0.83, 0.87 ), snow ); n = normalize( mix( n, lie, snow * 0.6 ) ); shut = mix( shut, 1.0, snow );
	// Woods climb the ribs in fingers and leave the gullies, where snow slides,
	// and the gentle shoulders, where cattle graze.
	float glade = smoothstep( 0.03, 0.14, coarse.a - 0.5 + ( flat_ - 0.86 ) * 1.1 ) * smoothstep( 20.0, 70.0, y );
	float trees = smoothstep( 0.0, 0.10, ( 215.0 - y ) / 170.0 + ( flat_ - 0.74 ) * 1.1 + ( sky - 0.80 ) * 1.5 + scarp * 0.8 - glade * 1.2 );
	ground = mix( ground, vec3( 0.105, 0.145, 0.036 ) * ( 0.8 + 0.4 * fine.a ), glade * smoothstep( 260.0, 170.0, y ) );`,
  far: /* glsl */`
	float patchy = ( coarse.a - 0.5 );
	vec3 meadow = mix( vec3( 0.075, 0.115, 0.028 ), vec3( 0.155, 0.150, 0.055 ), clamp( 0.5 + patchy * 2.2, 0.0, 1.0 ) );
	ground = meadow * ( 0.85 + 0.3 * fine.a );
	float trees = smoothstep( 1.0, 4.0, wood + patchy * 6.0 );`,
  hills: /* glsl */`
	// Fields: straight-edged, each its own crop, hedges between them.
	vec2 lot = vec2( place.x * 7600.0 + place.z * 0.12, place.z + y * 1.5 ) / vec2( 210.0, 120.0 );
	lot.x += 0.37 * floor( lot.y ) + 0.05 * lot.y; vec2 cell = floor( lot ), in_ = abs( fract( lot ) - 0.5 );
	float crop = fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
	vec3 field = crop < 0.34 ? vec3( 0.34, 0.25, 0.095 ) : crop < 0.62 ? vec3( 0.085, 0.120, 0.030 ) : crop < 0.8 ? vec3( 0.19, 0.185, 0.065 ) : crop < 0.9 ? vec3( 0.16, 0.115, 0.07 ) : vec3( 0.115, 0.14, 0.04 );
	ground = field * ( 0.82 + 0.36 * fine.a );
	float hedge = smoothstep( 0.472, 0.486, max( in_.x, in_.y ) ) * step( 0.3, fract( crop * 7.0 ) );
	float trees = max( hedge * 0.85, smoothstep( 1.0, 4.0, wood ) );`,
  mesa: /* glsl */`
	float bare = smoothstep( 0.80, 0.66, n.y + ( coarse.a - 0.5 ) * 0.1 );
	float bed = y / 7.5 + ( coarse.a - 0.5 ) * 0.5, beds = fract( sin( floor( bed ) * 91.7 ) * 437.5 ), next = fract( sin( floor( bed + 1.0 ) * 91.7 ) * 437.5 );
	beds = mix( beds, next, smoothstep( 0.7, 1.0, fract( bed ) ) );
	vec3 stone = mix( vec3( 0.27, 0.105, 0.058 ), vec3( 0.47, 0.245, 0.135 ), beds ) * ( 0.62 + 0.76 * coarse.a );
	vec3 sand = mix( vec3( 0.35, 0.215, 0.115 ), vec3( 0.42, 0.30, 0.175 ), fine.a );
	ground = mix( sand, stone, bare );
	n = normalize( n + ( side * lean.x + up * lean.y ) * mix( 0.2, 1.0, bare ) );
	shut = mix( 1.0, coarse.b * mix( fine.b, 1.0, 0.4 ), bare );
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
      .replace('void main() {', /* glsl */`uniform sampler2D tLie, tRock, tWood; uniform vec3 uSunWorld, uSkyUp, uSkyDown; uniform float uWet;\n${vary}${STORM_SKY_GLSL}\nvoid main() {`)
      // In the rain the tops are in the cloud, and what shows of the feet is
      // seen through the same air as the sky behind them.
      .replace('#include <fog_fragment>', /* glsl */`if ( uWet > 0.5 ) {
		float far_ = length( vFogRay );
		vec4 cloud = vec4( stormSky( vFogRay / far_, 1.0 ), 1.0 );
		#ifdef TONE_MAPPING
			cloud.rgb = toneMapping( cloud.rgb );
		#endif
		gl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( cloud ).rgb, max( 1.0 - exp( far_ / fogNear ), smoothstep( 40.0, 190.0, vPlace.y ) ) );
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
	${COVER[kind] || COVER.far}
	vec4 crown = texture2D( tWood, face / 128.0 );
	vec3 leaves = mix( vec3( 0.020, 0.034, 0.014 ), vec3( 0.052, 0.070, 0.022 ), crown.b ) * ( 0.75 + 0.5 * coarse.a );
	vec3 bough = normalize( side * ( crown.r * 2.0 - 1.0 ) * 1.1 + vec3( 0.0, 0.42 + ( crown.g * 2.0 - 1.0 ), 0.0 ) - out_ * 0.75 + lie * 0.35 );
	ground = mix( ground, leaves, trees ); n = normalize( mix( n, bough, trees ) ); shut = mix( shut, crown.a, trees );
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
