/** Flags on poles, waving in the same wind as the trees; in the rain they hang from their poles, soaked. */
import * as THREE from 'three';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';
import { forest } from '../forest/crownLight.js';
import { wet } from '../../rain/shared.js';

// Half a maple leaf, its axis on x 0: how much of a pixel `soft` wide it covers.
const LEAF = /* glsl */`
float leaf( const in vec2 q, const in float soft ) {
	const vec2 P[ 13 ] = vec2[ 13 ]( vec2( 0.0, 0.80 ), vec2( 0.17, 0.50 ), vec2( 0.31, 0.56 ), vec2( 0.24, 0.15 ), vec2( 0.44, 0.36 ), vec2( 0.49, 0.25 ), vec2( 0.72, 0.29 ), vec2( 0.64, 0.06 ), vec2( 0.73, 0.0 ), vec2( 0.38, - 0.29 ), vec2( 0.42, - 0.41 ), vec2( 0.035, - 0.35 ), vec2( 0.035, - 0.72 ) );
	float d = 1e3, side = 1.0; vec2 b = vec2( 0.0, - 0.72 );
	for ( int i = 0; i < 14; i ++ ) {
		vec2 a = i < 13 ? P[ i ] : vec2( 0.0, - 0.72 ), e = b - a, v = q - a, n = v - e * clamp( dot( v, e ) / max( dot( e, e ), 1e-6 ), 0.0, 1.0 );
		if ( i > 0 ) d = min( d, dot( n, n ) );
		bvec3 c = bvec3( q.y >= a.y, q.y < b.y, e.x * v.y > e.y * v.x ); if ( all( c ) || ! any( c ) ) side = - side;
		b = a;
	}
	return smoothstep( soft, - soft, side * sqrt( d ) );
}`;

export function makeFlags(group) {
  const list = [];
  /** A flag whose top corner is at (x, y, z); two colours, `wide` metres of cloth, hanging long if `banner`; `one` may be 'canada'. */
  function add(x, y, z, one, two, { wide = 1.8, banner = false } = {}) { list.push({ x, y, z, one, two, wide, banner }); }
  function finish() {
    if (!list.length) return;
    const g = new THREE.PlaneGeometry(1, 1, 12, 4).translate(0.5, -0.5, 0);
    const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uForestTime: forest.uForestTime, uWind: forest.uWind, uWet: wet.uWet });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', /* glsl */`#include <common>
uniform float uForestTime, uWind, uWet; attribute vec3 second; varying vec3 vOther; varying vec2 vCloth;`)
        .replace('#include <color_vertex>', 'vColor = instanceColor; vOther = second; vCloth = uv;')
        .replace('#include <begin_vertex>', /* glsl */`
	vec3 transformed = position; vec3 root = instanceMatrix[ 3 ].xyz; float free = position.x, beat = uForestTime * ( 5.0 + 1.5 * sin( root.x ) ) + root.x * 1.7 + root.z, blow = clamp( 0.55 + 0.45 * uWind + 0.2 * sin( uForestTime * 0.7 + root.z ), 0.3, 1.15 );
	transformed.z += free * ( 0.13 * sin( free * 7.0 - beat ) + 0.05 * sin( free * 13.0 - beat * 1.7 + position.y * 2.0 ) );
	// What the wind does not hold up sags.
	transformed.x *= mix( 0.62, 1.0, blow ); transformed.y -= free * free * ( 1.1 - blow ) * 0.75;
	if ( uWet > 0.0 ) {
		// Too heavy to fly: it falls in folds down the pole, and a gust only stirs it.
		float lift = 0.10 + 0.07 * sin( uForestTime * 1.1 + root.x ) + 0.05 * sin( uForestTime * 2.7 + root.z ), drop = 0.93 * length( instanceMatrix[ 0 ].xyz ) / length( instanceMatrix[ 1 ].xyz );
		vec3 hung = vec3( 0.20 * pow( free, 0.6 ) + 0.035 * sin( free * 15.0 + position.y * 2.5 ) + free * lift, position.y - drop * pow( free, 0.85 ) * ( 1.0 - 0.6 * lift ), 0.085 * sin( free * 13.0 + root.z ) * smoothstep( 0.0, 0.25, free ) );
		transformed = mix( transformed, hung, uWet );
	}`)
        .replace('#include <beginnormal_vertex>', /* glsl */`
	float beat0 = uForestTime * ( 5.0 + 1.5 * sin( instanceMatrix[ 3 ].x ) ) + instanceMatrix[ 3 ].x * 1.7 + instanceMatrix[ 3 ].z;
	vec3 objectNormal = normalize( vec3( - position.x * 0.9 * cos( position.x * 7.0 - beat0 ) - 0.13 * sin( position.x * 7.0 - beat0 ), 0.0, 1.0 ) );
	objectNormal = normalize( mix( objectNormal, vec3( - 1.6 * cos( position.x * 13.0 + instanceMatrix[ 3 ].z ), 0.0, 1.0 ), uWet ) );`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOther; varying vec2 vCloth; uniform float uWet;
${LEAF}`)
        .replace('#include <color_fragment>', /* glsl */`
	float w = fwidth( vCloth.y ) + 1e-4; diffuseColor.rgb = mix( vColor, vOther, smoothstep( 0.5 - w, 0.5 + w, vCloth.y ) );
	if ( vOther.r < - 0.5 ) { float u = fwidth( vCloth.x ) + 1e-4, field = smoothstep( 0.25 + u, 0.25 - u, abs( vCloth.x - 0.5 ) ); diffuseColor.rgb = mix( vColor, vec3( 0.86 ), field * ( 1.0 - leaf( vec2( abs( vCloth.x - 0.5 ) * 2.0, vCloth.y - 0.5 ) * 1.9, 4.0 * max( u, w ) ) ) ); }
	diffuseColor.rgb *= 1.0 - 0.35 * uWet;`)
        // Cloth lets some of the light through to the other side.
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n	reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, vec3( 0.55 ) * diffuseColor.rgb, 0.3 );');
    };
    material.customProgramCacheKey = () => 'flag';
    const mesh = new THREE.InstancedMesh(g, material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), second = new Float32Array(list.length * 3);
    list.forEach((f, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(f.x, f.y, f.z), q.setFromAxisAngle(up, 0.5 + 0.25 * Math.sin(f.x * 3 + f.z)), new THREE.Vector3(f.banner ? f.wide * 0.45 : f.wide, f.banner ? f.wide * 1.6 : f.wide * 0.62, f.wide))); mesh.setColorAt(i, c.set(f.one === 'canada' ? 0xc8102e : f.one)); if (f.one === 'canada') second[i * 3] = -1; else c.set(f.two).toArray(second, i * 3); });
    g.setAttribute('second', new THREE.InstancedBufferAttribute(second, 3)); mesh.name = 'flags'; mesh.computeBoundingSphere(); group.add(mesh);
  }
  return { add, finish };
}
