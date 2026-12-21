import * as THREE from 'three';
import { makeRandom } from '../scenery/rng.js';

/**
 * Falling rain: thin pale streaks in a box of air that travels with the
 * camera. A drop's place in the box comes from its own random numbers, the
 * clock and the camera's position, wrapped round, so the box never empties and
 * nothing has to be simulated.
 *
 * A streak is the path a drop covers across the picture while the shutter is
 * open: its two ends are the drop now, through this frame's camera, and the
 * drop a moment ago, through the camera as it was then. At speed the rain
 * therefore comes at the lens, and a panning camera slants it.
 */
const COUNT = 1500, BOX = new THREE.Vector3(26, 15, 26);

const VERTEX = /* glsl */`
attribute vec4 aDrop;
uniform float uNow;
uniform vec3 uWind;
uniform vec3 uCentre;
uniform vec3 uBox;
uniform mat4 uBefore;         // view-projection a moment ago
uniform mat4 uAfter;          // and now
uniform float uMoment;        // how long ago that was
uniform vec2 uPixel;          // size of a pixel, in clip units
varying float vAlpha;
varying float vAlong;
varying float vRange;
void main() {
	float speed = 8.4 + 1.6 * aDrop.w;
	vec3 fall = vec3( uWind.x, - speed, uWind.z );
	vec3 p = aDrop.xyz * uBox + fall * uNow;
	p = mod( p - uCentre + 0.5 * uBox, uBox ) - 0.5 * uBox + uCentre;
	vec4 head = uAfter * vec4( p, 1.0 );
	vec4 tail = uBefore * vec4( p - fall * uMoment, 1.0 );
	vAlong = position.y;
	vRange = head.w;
	if ( head.w < 0.7 || tail.w < 0.7 || p.y < 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vAlpha = 0.0; return; }
	vec2 a = head.xy / head.w, b = tail.xy / tail.w;
	vec2 run = ( a - b ) / uPixel;            // in pixels
	float len = length( run );
	vec2 dir = len > 0.01 ? run / len : vec2( 0.0, 1.0 );
	float wide = max( 0.0022 / head.w / uPixel.y * 1.9, 1.0 );
	vec2 mid = mix( b, a, position.y );
	mid += vec2( - dir.y, dir.x ) * position.x * wide * uPixel;
	gl_Position = vec4( mid * head.w, head.z, head.w );
	// The same water spread over a longer streak is fainter.
	float edge = 1.0 - smoothstep( 0.36, 0.5, max( abs( ( p.x - uCentre.x ) / uBox.x ), abs( ( p.z - uCentre.z ) / uBox.z ) ) );
	vAlpha = edge * smoothstep( 0.7, 2.0, head.w ) * clamp( 20.0 / ( len + 14.0 ), 0.10, 1.0 ) * ( 0.5 + 0.5 * aDrop.w );
}
`;
const FRAGMENT = /* glsl */`
uniform vec3 uTint;
uniform float uStrength;
#ifdef SOFT
uniform highp sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uNearFar;
#endif
varying float vAlpha;
varying float vAlong;
varying float vRange;
void main() {
	float a = vAlpha * uStrength * smoothstep( 0.0, 0.25, vAlong ) * smoothstep( 1.0, 0.75, vAlong );
	#ifdef SOFT
		float z = texture2D( tDepth, gl_FragCoord.xy * uTexel ).x;
		if ( uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) ) < vRange ) discard;
	#endif
	gl_FragColor = vec4( uTint * a, a );
}
`;

export function createRainfall(soft) {
  const random = makeRandom('rainfall');
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, random), 4));
  geometry.instanceCount = COUNT;
  const uniforms = {
    uNow: { value: 0 }, uWind: { value: new THREE.Vector3(1.6, 0, 0.9) }, uCentre: { value: new THREE.Vector3() },
    uBox: { value: BOX }, uBefore: { value: new THREE.Matrix4() }, uAfter: { value: new THREE.Matrix4() }, uMoment: { value: 1 / 60 },
    uPixel: { value: new THREE.Vector2() }, uTint: { value: new THREE.Color(0.80, 0.84, 0.88) }, uStrength: { value: 0.34 },
    ...soft,
  };
  const common = { uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const overFrame = new THREE.ShaderMaterial({ ...common, name: 'rainfall', defines: { SOFT: '' }, depthTest: false });
  const direct = new THREE.ShaderMaterial({ ...common, name: 'rainfall-direct' });
  const streaks = new THREE.Mesh(geometry, overFrame);
  streaks.frustumCulled = false;

  // The camera as it was last frame, one per camera for split screen.
  const before = new WeakMap();
  const ahead = new THREE.Vector3(), then = new THREE.Vector3(), turned = new THREE.Quaternion(), rebuilt = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const SHUTTER = 1 / 60;

  return {
    streaks,
    useDirect(on) { streaks.material = on ? direct : overFrame; },
    /** Aim the box at a camera, and work out where that camera was a shutter ago. */
    aim(camera, now, width, height) {
      camera.getWorldDirection(ahead);
      uniforms.uNow.value = now;
      uniforms.uPixel.value.set(2 / width, 2 / height);
      uniforms.uCentre.value.copy(camera.position).addScaledVector(ahead, BOX.x * 0.42);
      uniforms.uCentre.value.y = camera.position.y + 1.5;
      uniforms.uAfter.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const old = before.get(camera), dt = old ? now - old.now : 0;
      if (old && dt > 1e-4 && dt < 0.25 && old.position.distanceTo(camera.position) < 140 * dt) {
        // Whatever the frame took, blur by the same share of a second.
        const k = SHUTTER / dt;
        then.copy(camera.position).lerp(old.position, k);
        turned.copy(camera.quaternion).slerp(old.quaternion, Math.min(1, k));
        rebuilt.compose(then, turned, one).invert();
        uniforms.uBefore.value.multiplyMatrices(camera.projectionMatrix, rebuilt);
      } else if (!old || dt > 1e-4 || !old.position.equals(camera.position)) uniforms.uBefore.value.copy(uniforms.uAfter.value);
      uniforms.uMoment.value = SHUTTER;
      if (!old || dt > 1e-4) before.set(camera, { now, position: camera.position.clone(), quaternion: camera.quaternion.clone() });
    },
    dispose() { geometry.dispose(); overFrame.dispose(); direct.dispose(); },
  };
}
