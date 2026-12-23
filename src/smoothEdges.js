/**
 * Smooths the staircase along edges, in the finished picture.
 *
 * After Timothy Lottes' FXAA 3.11. Where a pixel differs from its neighbours it
 * lies on an edge, which runs along the picture or up it. From there the edge is
 * followed both ways to where it steps over to the next row; how far off the
 * nearer end is says how much of the row beyond belongs in this pixel. Only on
 * the side of the edge that has it coming: the pixel across is left alone.
 *
 * Three ships a shader of the same name that has lost that last rule, and mixes
 * both sides. It makes a comb of any slanting edge that was smooth already, a
 * stripe on a car or the letters on a board, and that is most of them.
 *
 * Light and dark are told apart along whatever colour the edge changes in, so
 * red against green of the same brightness is an edge as well.
 */
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// How far along the edge each step looks, in pixels: finely at first.
const STEPS = [1.5, 2, 2, 2, 2, 4, 8];

const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse;
uniform vec2 uPixelSize;
uniform vec3 uTell;         // least step that counts: of the brightest here, and at all; how much a lone speck is softened
varying vec2 vUv;
vec3 colour( const in float x, const in float y ) { return textureLod( tDiffuse, vUv + vec2( x, y ) * uPixelSize, 0.0 ).rgb; }
void main() {
	vec3 m = colour( 0.0, 0.0 ), n = colour( 0.0, 1.0 ), s = colour( 0.0, - 1.0 ), e = colour( 1.0, 0.0 ), w = colour( - 1.0, 0.0 );
	gl_FragColor = vec4( m, 1.0 );
	vec3 low = min( m, min( min( n, s ), min( e, w ) ) ), high = max( m, max( max( n, s ), max( e, w ) ) ), step1 = high - low;
	const vec3 BRIGHT = vec3( 0.299, 0.587, 0.114 );
	float least = max( uTell.y, uTell.x * dot( high, BRIGHT ) );
	if ( max( step1.r, max( step1.g, step1.b ) ) < least ) return;

	// The colour this edge changes in: towards the neighbour that differs most.
	vec3 dn = n - m, ds = s - m, de = e - m, dw = w - m, a = dot( dn, dn ) > dot( ds, ds ) ? dn : ds, b = dot( de, de ) > dot( dw, dw ) ? de : dw, along = dot( a, a ) > dot( b, b ) ? a : b;
	float strong = length( along ); if ( strong < least ) return;
	along /= strong;
	float M = dot( m, along ), N = dot( n, along ), S = dot( s, along ), E = dot( e, along ), W = dot( w, along );
	float NE = dot( colour( 1.0, 1.0 ), along ), NW = dot( colour( - 1.0, 1.0 ), along ), SE = dot( colour( 1.0, - 1.0 ), along ), SW = dot( colour( - 1.0, - 1.0 ), along );

	bool level = 2.0 * abs( N + S - 2.0 * M ) + abs( NE + SE - 2.0 * E ) + abs( NW + SW - 2.0 * W )
		>= 2.0 * abs( E + W - 2.0 * M ) + abs( NE + NW - 2.0 * N ) + abs( SE + SW - 2.0 * S );
	float up = level ? N : E, down = level ? S : W;
	bool above = abs( up - M ) >= abs( down - M );
	float jump = abs( ( above ? up : down ) - M ), middle = 0.5 * ( ( above ? up : down ) + M );
	vec2 across = ( level ? vec2( 0.0, uPixelSize.y ) : vec2( uPixelSize.x, 0.0 ) ) * ( above ? 1.0 : - 1.0 ), run = level ? vec2( uPixelSize.x, 0.0 ) : vec2( 0.0, uPixelSize.y );

	// Both ways along the line between this row and the next, where the picture
	// is the mean of the two for as long as the edge goes on.
	vec2 at = vUv + 0.5 * across; float back = 1.0, on = 1.0, enough = 0.25 * jump;
	float endBack = dot( textureLod( tDiffuse, at - run, 0.0 ).rgb, along ) - middle, endOn = dot( textureLod( tDiffuse, at + run, 0.0 ).rgb, along ) - middle;
	bool foundBack = abs( endBack ) >= enough, foundOn = abs( endOn ) >= enough;
${STEPS.map((far) => `	if ( ! ( foundBack && foundOn ) ) {
		if ( ! foundBack ) { back += ${far.toFixed(1)}; endBack = dot( textureLod( tDiffuse, at - run * back, 0.0 ).rgb, along ) - middle; foundBack = abs( endBack ) >= enough; }
		if ( ! foundOn ) { on += ${far.toFixed(1)}; endOn = dot( textureLod( tDiffuse, at + run * on, 0.0 ).rgb, along ) - middle; foundOn = abs( endOn ) >= enough; }
	}
`).join('')}
	// The edge steps towards this side only if it ends in the other colour.
	bool mine = ( ( back < on ? endBack : endOn ) < 0.0 ) != ( M < middle );
	float share = mine ? 0.5 - min( back, on ) / ( back + on ) : 0.0;

	// What is one pixel wide has no edge to follow. It is softened by itself.
	float lone = clamp( abs( ( 2.0 * ( N + S + E + W ) + NE + NW + SE + SW ) / 12.0 - M ) / strong, 0.0, 1.0 );
	lone = lone * lone * ( 3.0 - 2.0 * lone );
	gl_FragColor.rgb = textureLod( tDiffuse, vUv + across * max( share, lone * lone * uTell.z ), 0.0 ).rgb;
}`;

export class SmoothEdges extends ShaderPass {
  /** @param tell  the least step in colour that counts as an edge, as a share of the brightest colour there and at all; and how much a lone speck is softened */
  constructor(tell = [0.125, 0.04, 0.4]) {
    super(new THREE.ShaderMaterial({
      name: 'smooth-edges', depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { tDiffuse: { value: null }, uPixelSize: { value: new THREE.Vector2(1, 1) }, uTell: { value: new THREE.Vector3(...tell) } },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: FRAGMENT,
    }));
  }

  setSize(width, height) { this.uniforms.uPixelSize.value.set(1 / width, 1 / height); }
}
