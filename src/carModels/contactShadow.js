import * as THREE from 'three';
import { hideFromOverridePasses } from '../scenery/noise.js';

/**
 * The dark under a car: what the sky cannot reach, whichever way the sun lies.
 * Deepest beneath the floor and where each tyre meets the road, gone within
 * half a metre of the sills.
 *
 * It lies on the asphalt, not on the car: car.js seats it there every frame,
 * and drives `material.userData.fade` from 0 to 1 as the car leaves the ground.
 * Multiplied into the road, so white changes nothing.
 */
const vertexShader = /* glsl */`
varying vec2 vAt;
void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }
`;
const fragmentShader = /* glsl */`
uniform vec2 uHalf; uniform vec4 uWheels; uniform float uFade;    // axles ahead and behind, half the track, floor's share
varying vec2 vAt;
void main() {
	vec2 d = abs( vAt ) - uHalf + 0.30; float out_ = length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ) - 0.30;
	float shut = uWheels.w * ( 1.0 - smoothstep( - 0.42, 0.40, out_ ) );
	vec2 tyre = vec2( abs( vAt.x ) - uWheels.z, vAt.y > 0.0 ? vAt.y - uWheels.x : vAt.y + uWheels.y );
	vec2 e = max( abs( tyre ) - vec2( 0.09, 0.02 ), 0.0 ) / vec2( 0.10, 0.17 );
	shut = 1.0 - ( 1.0 - shut ) * ( 1.0 - 0.80 * exp( - dot( e, e ) ) );
	gl_FragColor = vec4( vec3( mix( 1.0 - shut, 1.0, uFade ) ), 1.0 );
	#include <colorspace_fragment>
}
`;

/** half: [width, length] of the body; axles: [ahead, behind], m; track: half of it. */
export function buildContactShadow({ half = [1, 2.3], axles = [1.4, 1.4], track = 0.86, floor = 0.80 } = {}) {
  const fade = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { uHalf: { value: new THREE.Vector2(...half) }, uWheels: { value: new THREE.Vector4(...axles, track, floor) }, uFade: fade },
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, toneMapped: false,
  });
  material.userData.fade = fade;
  const geometry = new THREE.PlaneGeometry((half[0] + 0.45) * 2, (half[1] + 0.45) * 2).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  // After the road's markings and the racing-line aid, so it darkens them too.
  mesh.renderOrder = 4;
  hideFromOverridePasses(mesh);
  return mesh;
}
