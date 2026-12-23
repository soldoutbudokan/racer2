import * as THREE from 'three';
import { lampUniforms as uniforms, MAX_LAMPS } from './shared.js';

/**
 * Car lamps in the rain: which ones matter to this frame, and the glow round
 * each. The same short list lights the spray (spray.js), draws the streaks on
 * the wet road (mirror.js) and places the glows below.
 */
const HEAD = new THREE.Color(1.0, 0.93, 0.80), TAIL = new THREE.Color(1.0, 0.045, 0.03);
const RANGE = 170;

const VERTEX = /* glsl */`
attribute vec4 aLamp;       // world position, size
attribute vec4 aTint;       // colour on the screen, strength
varying vec2 vAt;
varying vec3 vTint;
varying float vRange, vCore;
void main() {
	vec4 mv = viewMatrix * vec4( aLamp.xyz, 1.0 );
	float away = - mv.z;
	// Never smaller than a couple of pixels, or it would twinkle far away.
	float size = max( aLamp.w, away * 0.0032 / projectionMatrix[ 1 ][ 1 ] * 1.6 );
	vAt = position.xy;
	// Near enough, the lamp shows its own lens; a ball of light there looks stuck on.
	vCore = mix( 1.5, 0.22, smoothstep( 0.0018, 0.0065, aLamp.w * 0.1 * projectionMatrix[ 1 ][ 1 ] / away ) );
	vTint = aTint.rgb * aTint.a * min( 1.0, aLamp.w / size );
	// Drawn a little in front of the lamp, clear of the bodywork round it.
	mv.xyz *= ( away - 0.35 ) / away;
	vRange = away - 0.35;
	mv.xy += position.xy * size;
	gl_Position = projectionMatrix * mv;
}
`;
const FRAGMENT = /* glsl */`
#ifdef SOFT
uniform highp sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uNearFar;
#endif
varying vec2 vAt;
varying vec3 vTint;
varying float vRange, vCore;
void main() {
	float r = length( vAt );
	if ( r > 1.0 ) discard;
	// A hot core no bigger than the lamp and a thin skirt, for the air is wet.
	float glow = vCore * exp( - r * r * 90.0 ) + 0.018 / ( r * r + 0.05 ) - 0.0171;
	#ifdef SOFT
		float z = texture2D( tDepth, gl_FragCoord.xy * uTexel ).x;
		float behind = uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
		glow *= smoothstep( vRange - 0.25, vRange + 0.15, behind );
	#endif
	gl_FragColor = vec4( vTint * max( glow, 0.0 ), 0.0 );
}
`;

/** How brightly a car's tail lamps burn now. A single-seater's rain light flashes; two tail lamps stay lit. */
export function tailStrength(car, now) {
  if (car.visual.lamps.tail.length === 1) return Math.sin(now * 22) > -0.2 ? 1 : 0.12;
  return 0.55 + 0.9 * Math.min(1, car.telemetry.brake ?? 0);
}

export function createLamps(soft) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const aLamp = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LAMPS * 4), 4);
  const aTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LAMPS * 4), 4);
  geometry.setAttribute('aLamp', aLamp.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aTint', aTint.setUsage(THREE.DynamicDrawUsage));

  const common = { vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const overFrame = new THREE.ShaderMaterial({ ...common, name: 'lamp-glow', defines: { SOFT: '' }, uniforms: soft, depthTest: false });
  const direct = new THREE.ShaderMaterial({ ...common, name: 'lamp-glow-direct' });
  const glows = new THREE.Mesh(geometry, overFrame);
  glows.frustumCulled = false;
  glows.renderOrder = 1;

  const at = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), found = [];

  // Is a car's body or its cabin between the lamp and the camera? Each is a box
  // that the line of sight runs through or misses, in the car's own frame. (A
  // lamp's own car needs no test: a lamp that faces the camera is on the near
  // side of it.)
  const inverse = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const BODY = { x: [-0.86, 0.86], y: [-0.40, 0.64], z: [-2.0, 2.0] }, CABIN = { x: [-0.58, 0.58], y: [0.5, 0.84], z: [-1.25, 0.65] };
  function hidden(car, from, to) {
    const { position, quaternion } = car.pose;
    inverse.copy(quaternion).invert();
    a.copy(from).sub(position).applyQuaternion(inverse);
    b.copy(to).sub(position).applyQuaternion(inverse);
    return through(BODY) || (car.visual.closed && through(CABIN));
  }
  function through(box) {
    let enter = 0, leave = 1;
    for (const k in box) {
      const d = b[k] - a[k], [low, high] = box[k];
      if (Math.abs(d) < 1e-6) { if (a[k] < low || a[k] > high) return false; continue; }
      const p = (low - a[k]) / d, q = (high - a[k]) / d;
      enter = Math.max(enter, Math.min(p, q)); leave = Math.min(leave, Math.max(p, q));
    }
    return enter < leave;
  }

  return {
    glows,
    useDirect(on) { glows.material = on ? direct : overFrame; },
    update(cars, camera, now) {
      found.length = 0;
      camera.getWorldPosition(eye);
      for (const car of cars) {
        const lamps = car.visual.lamps;
        if (!lamps) continue;
        const { position, quaternion } = car.pose;
        const single = lamps.tail.length === 1, tail = tailStrength(car, now);
        for (const [kind, points] of [['head', lamps.head], ['tail', lamps.tail]]) {
          aim.set(0, 0, kind === 'head' ? 1 : -1).applyQuaternion(quaternion);
          for (const lamp of points) {
            at.copy(lamp.at).applyQuaternion(quaternion).add(position);
            const dx = eye.x - at.x, dy = eye.y - at.y, dz = eye.z - at.z, d = Math.hypot(dx, dy, dz);
            if (d > RANGE) continue;
            const facing = (dx * aim.x + dy * aim.y + dz * aim.z) / d;
            if (facing > 0 && cars.some((other) => other !== car && hidden(other, at, eye))) continue;
            const strength = kind === 'head' ? 1 : tail;
            found.push({ kind, single, x: at.x, y: at.y, z: at.z, radius: lamp.radius, ax: aim.x, ay: aim.y, az: aim.z, d, facing, strength });
          }
        }
      }
      // Nearest first; lamps pointing away only matter for the spray they light.
      found.sort((a, b) => (a.d + (a.facing < 0 ? 40 : 0)) - (b.d + (b.facing < 0 ? 40 : 0)));
      const n = Math.min(MAX_LAMPS, found.length);
      for (let i = 0; i < n; i++) {
        const l = found[i], c = l.kind === 'head' ? HEAD : TAIL;
        const seen = THREE.MathUtils.smoothstep(l.facing, l.kind === 'head' ? 0.05 : -0.05, 0.75) * l.strength;
        uniforms.uLampAt.value[i].set(l.x, l.y, l.z, l.radius);
        // Water mirrors a white lamp warmer and dimmer than it looks itself.
        const head = l.kind === 'head', streak = (head ? 4.2 : 3.2) * seen;
        uniforms.uLampGlow.value[i].set(c.r * streak, c.g * streak * (head ? 0.88 : 1), c.b * streak * (head ? 0.64 : 1), seen);
        uniforms.uLampTint.value[i].set(c.r, c.g, c.b, 1);
        uniforms.uLampAim.value[i].set(l.ax, l.ay, l.az, (l.kind === 'head' ? 0.55 : l.single ? 1.7 : 0.5) * l.strength);
        aLamp.array.set([l.x, l.y, l.z, (l.kind === 'head' ? 0.52 : 0.46) * (0.6 + 0.4 * seen)], i * 4);
        aTint.array.set([c.r, c.g, c.b, (l.kind === 'head' ? 0.50 : 0.62) * seen], i * 4);
      }
      uniforms.uLampCount.value = n;
      geometry.instanceCount = n;
      aLamp.needsUpdate = aTint.needsUpdate = true;
    },
    clear() { uniforms.uLampCount.value = 0; geometry.instanceCount = 0; },
    dispose() { geometry.dispose(); overFrame.dispose(); direct.dispose(); },
  };
}
