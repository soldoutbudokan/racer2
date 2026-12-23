import * as THREE from 'three';
import { rainBillows } from './noise.js';
import { BEFORE_GLSL } from './spray.js';

/**
 * The water close behind the cars near a camera that travels with one.
 *
 * From beside the track a plume is a hundred soft puffs (spray.js). Seen from a
 * few metres behind the car that threw it, or from inside it, puffs are strips
 * lying on the road. So there the water is a volume: each pixel walks its ray
 * through the air behind the car and adds up what it meets, into the same small
 * buffer the puffs go to.
 *
 * Its shape stands still behind the car: a fan off each rear tyre, thin and
 * thick with water where it leaves the tread, as high as the roof a car's
 * length back, and between the two a lower curtain drawn up by the floor. What
 * moves is the texture in it. Water leaves the tyre with much of the car's
 * speed and loses it, so every lump is followed back to the metre of road it
 * left, and drawn as large and as high as it has grown since.
 */
const X = 3.6, Y = 5.6, BACK = 13, STEPS = 40, STEP = 0.25;
const KEPT = 0.62, SLOWS = 2.2;      // of the car's speed at the tyre, and metres over which that goes
const GLOWS = 2;

const VERTEX = /* glsl */`
uniform vec3 uRoad, uAhead, uRight;
varying vec3 vWorld;
void main() {
	vWorld = uRoad + uRight * position.x + vec3( 0.0, position.y, 0.0 ) - uAhead * position.z;
	gl_Position = projectionMatrix * viewMatrix * vec4( vWorld, 1.0 );
}
`;
const FRAGMENT = /* glsl */`
precision highp sampler3D;
uniform sampler3D tBillows;
uniform highp sampler2D tDepth;
uniform vec2 uTexel, uNearFar;
uniform vec3 uRoad, uAhead, uRight, uSky;
uniform vec4 uFlow;       // how much water, metres driven, how the way bends, half the track
uniform vec2 uGrow;       // how high it is flung, and a number that is another each frame
uniform vec4 uGlowAt[ ${GLOWS} ];      // tail lamps: to the right, up, behind, and how strong
uniform float uWarm;      // how far that light carries: from behind it is a halo, from beside the track it fills the mist
uniform vec4 uSubject;    // what a camera beside the track is trained on, and how far this car is in its picture, 0 to 1
varying vec3 vWorld;
${BEFORE_GLSL}
// How thick the water is, metres to the right of the car's way, above the road
// and behind the rear axle; and how high in the plume, 1 at its top.
float water( const in vec3 p, out float high ) {
	float s = max( p.z, 0.0 ), x = p.x - uFlow.z * s * s, side = abs( x );
	float wide = 0.17 + 0.27 * s, off = ( side - uFlow.w - 0.10 * s ) / wide, fan = exp( - 0.5 * off * off );
	float tall = 0.22 + uGrow.x * ( 1.25 * ( 1.0 - exp( - s / 1.1 ) ) + 0.17 * s ), low = 0.10 + uGrow.x * ( 0.95 * ( 1.0 - exp( - s / 1.9 ) ) + 0.17 * s );
	float curtain = exp( - pow( side / ( uFlow.w + 0.35 + 0.25 * s ), 4.0 ) ) * ( 1.0 - exp( - s / 0.8 ) );
	high = p.y / mix( low, tall, fan );
	if ( high > 1.35 || p.z < - 0.4 ) return 0.0;
	// Thick only where it leaves the tyre: a metre on it is a cloud, not a beam.
	// Gone by the end of the box: from there on the puffs carry it.
	float there = ( fan * 1.7 * 0.17 / wide * exp( - s / 3.5 ) + curtain * 0.27 * exp( - s / 7.0 ) ) * smoothstep( ${BACK.toFixed(1)}, ${(BACK - 6).toFixed(1)}, s ) * smoothstep( ${X.toFixed(1)}, ${(X - 1.4).toFixed(1)}, abs( p.x ) );
	if ( there < 0.012 ) return 0.0;
	// Where on the road this water left it, and where it was in the fan then.
	float left = uFlow.y - ${SLOWS.toFixed(2)} * log( ( exp( s / ${SLOWS.toFixed(2)} ) - ${KEPT.toFixed(2)} ) / ${(1 - KEPT).toFixed(2)} );
	float aside = x / ( 0.8 + 0.20 * s );
	vec3 q = vec3( left * 0.1875, aside * 0.58, high * 0.40 - left * 0.03125 );
	float billow = textureLod( tBillows, q, 0.0 ).r * 0.48 + textureLod( tBillows, q * vec3( 2.6666667, 2.8, 2.2 ) + 0.37, 0.0 ).r * 0.32;
	billow += 0.20 * textureLod( tBillows, vec3( left * 0.75, aside * 3.1, high * 2.1 + 0.61 ), 0.0 ).r;
	// Torn off at the top, and whole where it leaves the tyre.
	float eaten = mix( 0.12, 0.30, min( s, 1.0 ) ) + 0.40 * high * high;
	return there * smoothstep( - 0.4, 0.0, p.z ) * 1.35 * smoothstep( eaten, eaten + 0.30, billow ) * smoothstep( 1.35, 0.55, high );
}

void main() {
	vec3 way = normalize( vWorld - cameraPosition ), eye = cameraPosition - uRoad;
	vec3 from = vec3( dot( eye, uRight ), eye.y, - dot( eye, uAhead ) ), dir = vec3( dot( way, uRight ), way.y, - dot( way, uAhead ) );
	vec3 a = ( vec3( - ${X.toFixed(1)}, 0.0, - 0.4 ) - from ) / dir, b = ( vec3( ${X.toFixed(1)}, ${Y.toFixed(1)}, ${BACK.toFixed(1)} ) - from ) / dir, lo = min( a, b ), hi = max( a, b );
	float z = texture2D( tDepth, gl_FragCoord.xy * uTexel ).x, behind = uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
	float t0 = max( max( lo.x, lo.y ), max( lo.z, 0.8 ) );
	float t1 = min( min( hi.x, hi.y ), min( hi.z, behind / max( - dot( way, vec3( viewMatrix[ 0 ].z, viewMatrix[ 1 ].z, viewMatrix[ 2 ].z ) ), 1e-3 ) ) );
	if ( t1 <= t0 ) discard;
	// Each pixel starts a little further along than the next, four starts to a
	// step in every two by two, and the frame mixes those in equal parts (spray.js).
	ivec2 cell = ivec2( gl_FragCoord.xy ) & 1;
	float gap = max( ${STEP.toFixed(2)}, ( t1 - t0 ) / ${STEPS.toFixed(1)} ), t = t0 + gap * fract( 0.5 * float( cell.x ) + 0.75 * float( cell.y ) + 0.618034 * uGrow.y );
	// A car in the picture throws its spray like any other, except over the one
	// the camera is trained on: that is a gap in it, two metres to either side.
	// What has only just left the tyres is low and stays in the gap too.
	float shown = uFocus < 1.0 ? 0.0 : 0.8 * uSubject.w, aside = shown * smoothstep( 1.8, 5.0, length( cross( way, uSubject.xyz - cameraPosition ) ) );
	vec3 light = vec3( 0.0 ); float thick = 0.0;
	for ( int i = 0; i < ${STEPS}; i ++, t += gap ) {
		if ( t > t1 ) break;
		vec3 p = from + dir * t; float high, much = water( p, high );
		if ( much <= 0.0 ) continue;
		much *= gap * smoothstep( 0.8, 5.0, t ) * max( max( aside, shown * smoothstep( 3.6, 1.0, p.z ) ), before( t ) );
		// Lit by the cloud, from above: less further down in it, and close behind the car.
		vec3 lit = uSky * mix( 0.50, 1.0, smoothstep( 0.0, 1.1, high ) ) * mix( 0.70, 1.0, smoothstep( 0.2, 2.4, p.z ) );
		for ( int k = 0; k < ${GLOWS}; k ++ ) { vec3 off = p - uGlowAt[ k ].xyz; float d2 = dot( off, off ); lit += vec3( 1.0, 0.045, 0.03 ) * uGlowAt[ k ].w * ( exp( - 4.0 * d2 ) / ( d2 + 0.05 ) + uWarm * exp( - 0.9 * d2 ) / ( d2 + 0.30 ) ); }
		light += lit * much; thick += much;
	}
	gl_FragColor = vec4( light, thick ) * uFlow.x;
}
`;

export function createPlumes(soft, { uSky, uFocus }) {
  const geometry = new THREE.BoxGeometry(2 * X, Y, BACK + 0.4).translate(0, Y / 2, (BACK - 0.4) / 2), group = new THREE.Group(), plumes = new Map(), idle = [], at = new THREE.Vector3();
  const shared = { ...soft, uSky, uFocus, tBillows: { value: rainBillows() } };
  function make() {
    const uniforms = {
      ...shared,
      uRoad: { value: new THREE.Vector3() }, uAhead: { value: new THREE.Vector3(0, 0, 1) }, uRight: { value: new THREE.Vector3(-1, 0, 0) },
      uFlow: { value: new THREE.Vector4() }, uGrow: { value: new THREE.Vector2(1, 0) },
      uGlowAt: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) }, uWarm: { value: 0 }, uSubject: { value: new THREE.Vector4() },
    };
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms, name: 'plume', vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    }));
    mesh.frustumCulled = false; group.add(mesh);
    return { mesh, uniforms, far: Math.random() * 1024, bend: 0 };
  }

  return {
    group,
    /** What `camera` is trained on, if it stands beside the track, and which of the cars it has in the picture. */
    aim({ userData: { focus, subject }, matrixWorldInverse, projectionMatrix }) {
      for (const { uniforms } of plumes.values()) uniforms.uWarm.value = focus > 0 ? 2 : 0.3;
      if (!(focus > 0) || !subject) return;
      for (const [car, { uniforms: { uSubject } }] of plumes) {
        at.copy(car.pose.position).applyMatrix4(matrixWorldInverse); const ahead = at.z < -1; at.applyMatrix4(projectionMatrix);
        const { x, y, z } = subject; uSubject.value.set(x, y, z, ahead ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(at.x), Math.abs(at.y)), 1.05, 1.9) : 0);
      }
    },
    /** Behind `car`, which throws `amount` of water, 0 to 1. `tail` is how brightly its lamps burn. */
    follow(car, amount, dt, tail) {
      let plume = plumes.get(car);
      if (!(amount > 0.01)) { if (plume) { plume.mesh.visible = false; idle.push(plume); plumes.delete(car); } return; }
      if (!plume) plumes.set(car, plume = idle.pop() ?? make());
      const v = car.body.velocity, speed = Math.hypot(v.x, v.z), { uRoad, uAhead, uRight, uFlow, uGrow, uGlowAt } = plume.uniforms;
      const [, , left, right] = car.visual.wheels;
      plume.mesh.visible = true;
      plume.far = (plume.far + speed * dt) % 1024;
      plume.bend += (THREE.MathUtils.clamp(-car.body.angularVelocity.y / (2 * speed), -0.012, 0.012) - plume.bend) * (1 - Math.exp(-dt / 0.15));
      uAhead.value.set(v.x / speed, 0, v.z / speed); uRight.value.set(-uAhead.value.z, 0, uAhead.value.x);
      uRoad.value.addVectors(left.position, right.position).multiplyScalar(0.5).setY(0);
      uFlow.value.set(amount, plume.far, plume.bend, left.position.distanceTo(right.position) / 2);
      uGrow.value.set((0.45 + 0.55 * amount) * (car.spec?.spray?.lift ?? 1), (uGrow.value.y + 1) % 987);
      const { position, quaternion } = car.pose, lamps = car.visual.lamps?.tail ?? [];
      uGlowAt.value.forEach((glow, i) => {
        if (!lamps[i]) { glow.w = 0; return; }
        at.copy(lamps[i].at).applyQuaternion(quaternion).add(position).sub(uRoad.value);
        glow.set(at.dot(uRight.value), at.y, -at.dot(uAhead.value), tail);
      });
    },
    clear() { for (const car of [...plumes.keys()]) this.follow(car, 0); },
    dispose() { geometry.dispose(); for (const { mesh } of [...plumes.values(), ...idle]) mesh.material.dispose(); },
  };
}
