/** Flags on poles, waving in the same wind as the trees; in the rain they hang from their poles, soaked. */
import * as THREE from 'three';
import { VERTEX_SHADE_GLSL } from '../../standingShade.js';
import { forest } from '../forest/crownLight.js';
import { wet } from '../../rain/shared.js';

export function makeFlags(group) {
  const list = [];
  /** A flag whose top corner is at (x, y, z); two colours, `wide` metres of cloth, hanging long if `banner`. */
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
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOther; varying vec2 vCloth; uniform float uWet;')
        .replace('#include <color_fragment>', /* glsl */`
	float w = fwidth( vCloth.y ) + 1e-4; diffuseColor.rgb = mix( vColor, vOther, smoothstep( 0.5 - w, 0.5 + w, vCloth.y ) ) * ( 1.0 - 0.35 * uWet );`)
        // Cloth lets some of the light through to the other side.
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n	reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, vec3( 0.55 ) * diffuseColor.rgb, 0.3 );');
    };
    material.customProgramCacheKey = () => 'flag';
    const mesh = new THREE.InstancedMesh(g, material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), second = new Float32Array(list.length * 3);
    list.forEach((f, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(f.x, f.y, f.z), q.setFromAxisAngle(up, 0.5 + 0.25 * Math.sin(f.x * 3 + f.z)), new THREE.Vector3(f.banner ? f.wide * 0.45 : f.wide, f.banner ? f.wide * 1.6 : f.wide * 0.62, f.wide))); mesh.setColorAt(i, c.set(f.one)); c.set(f.two).toArray(second, i * 3); });
    g.setAttribute('second', new THREE.InstancedBufferAttribute(second, 3)); mesh.name = 'flags'; mesh.computeBoundingSphere(); group.add(mesh);
  }
  return { add, finish };
}
