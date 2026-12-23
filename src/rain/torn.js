import * as THREE from 'three';
import { brush, canvasFor, NOISE_GLSL, paint } from '../scenery/paint.js';

/**
 * Water as it comes off a tyre: not mist yet, but a sheet the air is tearing
 * up, white threads with holes between them and drops flying off its ragged
 * end. That is finer than the small buffer the spray is gathered in can hold.
 * So it is painted once, eight different ones, and laid over the finished
 * picture a dozen to a wheel (rainfall.js).
 *
 * r: the sheet, g: the drops, both thickest at the left, where the tyre is.
 */
export const COLUMNS = 4, ROWS = 2;
const WIDTH = 1024, HEIGHT = 256;

const TORN = /* glsl */`
precision highp float;
layout( location = 0 ) out vec4 result;
${NOISE_GLSL}
// Drops of one size: a point in each cell, drawn out along the way it flies.
float drops( const in vec2 p, const in float size, const in float much, const in int seed ) {
	vec2 q = p / size; ivec2 c = ivec2( floor( q ) ); float sum = 0.0;
	for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
		ivec2 k = c + ivec2( x, y ), s = k + ivec2( seed * 37, seed * 91 );
		if ( chance( s ) > much ) continue;
		vec2 o = q - ( vec2( k ) + vec2( chance( s + 211 ), chance( s + 433 ) ) );
		float big = mix( 0.06, 0.34, pow( chance( s + 677 ), 4.0 ) ), far = length( o * vec2( 0.42, 1.0 ) ) / big;
		sum += ( 1.0 - smoothstep( 0.35, 1.0, far ) ) * mix( 0.45, 1.0, chance( s + 881 ) );
	}
	return sum;
}
void main() {
	vec2 at = gl_FragCoord.xy / vec2( ${(WIDTH / COLUMNS).toFixed(1)}, ${(HEIGHT / ROWS).toFixed(1)} ), id = floor( at ), p = at - id;
	float own = id.x + id.y * ${COLUMNS.toFixed(1)} + 1.0, u = p.x, v = p.y * 2.0 - 1.0;
	// It leaves the tyre at the left and opens like a hand.
	vec2 bend = vec2( waves( vec2( u * 3.0, v * 2.0 ) + own * 17.3, 0 ).x, waves( vec2( u * 3.0, v * 2.0 ) + own * 31.7, 0 ).x );
	float side = v / ( 0.13 + 0.97 * u ), way = side + 0.42 * bend.x;
	// Each finger reaches a way of its own.
	float reach = 0.60 + 0.62 * waves( vec2( way * 2.4 + own * 5.1, own * 3.7 ), 0 ).x + 0.34 * waves( vec2( way * 6.0 + own * 9.7, own * 1.3 ), 0 ).x;
	float body = smoothstep( reach + 0.06, reach - 0.44, u ) * smoothstep( 1.08, 0.50, abs( side + 0.3 * bend.y ) );
	float threads = 0.5 + 0.80 * waves( vec2( way * 11.0 + own * 3.0, u * 1.8 + own * 11.0 ), 0 ).x + 0.55 * waves( vec2( way * 27.0 + own * 7.0, u * 3.5 ), 0 ).x;
	float holes = 0.5 + 0.90 * waves( vec2( u * 4.0, v * 4.5 ) + own * 13.0 + bend, 0 ).x + 0.55 * waves( vec2( u * 9.0, v * 10.0 ) + own * 19.0 + bend * 2.0, 0 ).x + 0.35 * waves( vec2( u * 21.0, v * 22.0 ) + own * 23.0, 0 ).x;
	float strands = 0.5 + 0.9 * waves( vec2( way * 52.0 + own * 5.0, u * 6.0 + own * 3.0 ) + bend, 0 ).x;
	float torn = 0.40 * threads + 0.44 * holes + 0.16 * strands, gone = 0.10 + 0.48 * u;
	// Thin nearly everywhere, and white only along the strands.
	float sheet = body * ( 0.30 * smoothstep( gone, gone + 0.55, torn ) + 0.70 * smoothstep( gone + 0.14, gone + 0.52, torn ) * mix( 0.35, 1.0, smoothstep( 0.30, 0.75, 0.5 * threads + 0.5 * strands ) ) );
	// What has come off it flies on past the fingers' ends.
	float past = smoothstep( 0.02, 0.35, u ) * smoothstep( 1.02, 0.62, u ) * smoothstep( 1.15, 0.7, abs( side ) );
	vec2 g = vec2( u, v * 0.5 );
	float fly = drops( g + bend * 0.02, 0.055, 0.42 * past, int( own ) ) + 0.8 * drops( g, 0.031, 0.60 * past, int( own ) + 20 ) + 0.6 * drops( g, 0.018, 0.75 * past, int( own ) + 40 );
	// Nothing touches the edge of its cell.
	vec2 rim = smoothstep( vec2( 0.0 ), vec2( 0.09, 0.07 ), p ) * smoothstep( vec2( 0.0 ), vec2( 0.05, 0.07 ), 1.0 - p );
	result = vec4( clamp( vec2( sheet, fly * ( 0.45 + 0.55 * past ) ) * rim.x * rim.y, 0.0, 1.0 ), 0.0, 1.0 );
}
`;

export function paintTorn(renderer) {
  const target = canvasFor(WIDTH, HEIGHT, { format: THREE.RGFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  return paint(renderer, target, brush(TORN, {}));
}
