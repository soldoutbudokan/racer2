/**
 * The rain cloud from below, painted once into a picture of the whole sky as
 * the clouds of a dry day are (scenery/clouds.js).
 *
 * A deck of stratocumulus covers everything. What little light there is comes
 * down through it, so its underside is bright where it is thin and darkest
 * where a lump hangs low. Noise on a flat ceiling cannot show that: seen
 * toward the horizon it only smears into streaks, where real lumps stand in
 * front of one another. So the deck has depth, and is marched through.
 *
 * The picture holds how bright the cloud is against the smooth sky behind the
 * formula in shared.js, half of it: 0.5 is as bright, 1 twice as bright.
 */
import * as THREE from 'three';
import { cloudVolume } from '../scenery/clouds.js';
import { brush, canvasFor, paint, SKY_PICTURE } from '../scenery/paint.js';

const fragmentShader = /* glsl */`
precision highp float;
precision highp sampler3D;
uniform sampler3D tVolume;
uniform vec2 uSize;
layout( location = 0 ) out vec4 result;

const float EARTH = 6371000.0, BASE = 620.0, DEEP = 900.0, SIGMA = 0.021, MEAN = 0.36;
float reach( const in float up, const in float h ) { float b = EARTH * up; return - b + sqrt( b * b + 2.0 * EARTH * h + h * h ); }
float hash( const in vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }

// How deep inside the cloud: below it, only what hangs down; above, all of it.
float deck( const in vec3 p, const in float h, const in float pixel ) {
	if ( h < - 0.05 ) return - 1.0;
	float wide = textureLod( tVolume, vec3( p.x / 7000.0, 0.37, p.z / 7000.0 ), 0.0 ).b, mass = textureLod( tVolume, vec3( p.x / 2600.0, 0.71 + h * 0.10, p.z / 2600.0 ), 0.0 ).r;
	float low = 0.50 - ( wide - 0.5 ) * 1.05 - ( mass - 0.55 ) * 1.5;        // where the base lies here
	float d = ( h - low ) * 1.7 - 1.3 * ( 1.0 - smoothstep( 0.0, 0.18, h ) );      // and no lower than this
	if ( d < - 0.75 || d > 1.1 ) return d;
	float big = textureLod( tVolume, p / vec3( 1500.0, 1150.0, 1500.0 ), 0.0 ).g, mid = textureLod( tVolume, p.zxy / 610.0 + 0.3, 0.0 ).a;
	float small = pixel < 40.0 ? textureLod( tVolume, p.yzx / 240.0, 0.0 ).a : 0.62;
	return d + ( big - 0.62 ) * 1.1 + ( mid - 0.62 ) * 0.52 + ( small - 0.62 ) * 0.2;
}

void main() {
	vec2 at = gl_FragCoord.xy / uSize;
	float a = at.x * 6.2831853, up = at.y * at.y;
	vec3 dir = vec3( sin( a ) * sqrt( 1.0 - up * up ), up, cos( a ) * sqrt( 1.0 - up * up ) );
	float t0 = reach( up, BASE ), t1 = min( reach( up, BASE + DEEP * 1.25 ), t0 + 26000.0 ), t = t0 + min( t0 * 0.012, 50.0 ) * hash( gl_FragCoord.xy );
	float light = 0.0, clear = 1.0, seen = 0.0;
	for ( int i = 0; i < 120; i ++ ) {
		if ( t > t1 ) break;
		vec3 p = dir * t; p.y += dot( p.xz, p.xz ) / ( 2.0 * EARTH );
		float pixel = t * 6.2831853 / uSize.x, h = ( p.y - BASE ) / DEEP, d = deck( p, h, pixel );
		if ( d < 0.0 ) { t += max( - d * 210.0, max( pixel, 14.0 ) ); continue; }
		float step_ = max( pixel, 14.0 + d * 40.0 ), through = exp( - min( d * 4.0, 1.0 ) * SIGMA * step_ );
		// The cloud that lies over this, a little toward where the sun must be.
		float depth = 0.0, along = 0.0, stride = 55.0;
		for ( int j = 0; j < 5; j ++ ) {
			vec3 q = p + vec3( 0.36, 0.90, 0.24 ) * ( along + stride * 0.5 );
			depth += clamp( deck( q, ( q.y - BASE ) / DEEP, pixel + float( j ) * 14.0 ) * 0.8, 0.0, 1.0 ) * stride * step( q.y, BASE + DEEP * 1.25 );
			along += stride; stride *= 1.6;
		}
		// It scatters all the way down, so it fades with depth slowly, and folds
		// between lumps get less of what comes up from below.
		float down = 0.86 / ( 1.0 + depth * 0.0062 ) + 0.62 * exp( - depth * 0.0105 ), below = 0.07 * smoothstep( 0.0, 0.5, 1.0 - d );
		light += clear * ( 1.0 - through ) * ( down + below ); seen += clear * ( 1.0 - through ) * t;
		clear *= through;
		if ( clear < 0.02 ) break;
		t += step_;
	}
	// Where it is thin enough to see through there is more cloud behind, lit from above.
	light += clear * 1.05; seen += clear * t1;
	// Rain and haze between here and there take the shapes away.
	float shown = exp( - seen / 9500.0 ), lit = pow( light / MEAN, 1.2 );
	lit /= 1.0 + 0.30 * max( lit - 1.0, 0.0 );
	lit = mix( 1.0, lit, shown );
	// Here and there it comes down harder: a broad grey curtain hangs from the
	// cloud to the ground, a little slanted by the wind, and hides the lumps
	// behind it. It is only ever darker than the sky, with no edge to be seen:
	// thin and pale, it would be a beam of light.
	float slant = at.x + 0.06 * at.y, fall = textureLod( tVolume, vec3( slant * 3.0, 0.17, 0.5 ), 0.0 ).b, threads = textureLod( tVolume, vec3( slant * 17.0, 0.02 * at.y, 0.21 ), 0.0 ).r;
	float curtain = smoothstep( 0.40, 0.74, fall ) * smoothstep( 0.72, 0.30, at.y );
	lit = mix( lit, 0.74 + 0.10 * ( threads - 0.5 ), 0.72 * curtain );
	result = vec4( vec3( lit * 0.5 ), 1.0 );
}`;

/** @returns {THREE.Texture} dispose() of it frees everything */
export function paintDeck(renderer, width) {
  const target = canvasFor(width, width * 3 / 16, SKY_PICTURE);
  target.texture.name = 'rain-deck';
  return paint(renderer, target, brush(fragmentShader, { tVolume: { value: cloudVolume() }, uSize: { value: new THREE.Vector2(target.width, target.height) } }), 8);
}
