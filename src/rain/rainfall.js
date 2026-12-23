import * as THREE from 'three';
import { makeRandom } from '../scenery/rng.js';
import { spreadOf } from '../longLens.js';
import { COLUMNS, paintTorn, ROWS } from './torn.js';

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
 *
 * Drops are clear water. They only show by the sky they gather, over whatever
 * is darker than that; before the sky itself there is nothing to see. A long
 * lens shows the ones around what it is focused on and spreads the rest.
 */
const COUNT = 2200, BOX = new THREE.Vector3(22, 12, 22), LONG_BOX = new THREE.Vector3(12, 6, 13);
const WHEELS = 16, PER_WHEEL = 300, SHEETS = 20;

const STREAK = /* glsl */`
attribute vec4 aDrop;
uniform float uNow;
uniform mat4 uBefore;         // view-projection a moment ago
uniform mat4 uAfter;          // and now
uniform float uMoment;        // how long ago that was
uniform vec2 uPixel;          // size of a pixel, in clip units
varying float vAlpha;
varying float vAlong;
varying float vAside;
varying float vRange;
`;

const VERTEX = /* glsl */`${STREAK}
uniform vec3 uWind;
uniform vec3 uCentre;
uniform vec3 uBox;
uniform vec2 uLens;           // how many pixels a far point spreads, and the distance in focus, or 0
void main() {
	// Most drops are a millimetre across, a few four; those fall faster.
	float big = aDrop.w * aDrop.w * aDrop.w, speed = 5.2 + 4.2 * big;
	vec3 fall = vec3( uWind.x, - speed, uWind.z );
	vec3 p = aDrop.xyz * uBox + fall * uNow;
	p = mod( p - uCentre + 0.5 * uBox, uBox ) - 0.5 * uBox + uCentre;
	vec4 head = uAfter * vec4( p, 1.0 );
	vec4 tail = uBefore * vec4( p - fall * uMoment, 1.0 );
	vAlong = position.y; vAside = position.x * 2.0;
	vRange = head.w;
	if ( head.w < 0.7 || tail.w < 0.7 || p.y < 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vAlpha = 0.0; return; }
	vec2 a = head.xy / head.w, b = tail.xy / tail.w;
	vec2 run = ( a - b ) / uPixel;            // in pixels
	float len = length( run );
	vec2 dir = len > 0.01 ? run / len : vec2( 0.0, 1.0 );
	float own = mix( 0.0011, 0.0042, big ) * projectionMatrix[ 1 ][ 1 ] / ( head.w * uPixel.y );
	float loose = uLens.y > 0.0 ? 2.0 * uLens.x * abs( 1.0 - uLens.y / head.w ) : 0.0, wide = max( 1.5 * ( own + loose ), 1.7 );
	vec2 mid = mix( b, a, position.y ) + dir * ( position.y - 0.5 ) * loose * uPixel;
	mid += vec2( - dir.y, dir.x ) * position.x * wide * uPixel;
	gl_Position = vec4( mid * head.w, head.z, head.w );
	// The same water spread over a longer streak is fainter.
	float edge = 1.0 - smoothstep( 0.36, 0.5, max( abs( ( p.x - uCentre.x ) / uBox.x ), abs( ( p.z - uCentre.z ) / uBox.z ) ) );
	vAlpha = edge * smoothstep( 0.7, 2.0, head.w ) * clamp( 20.0 / ( len + 14.0 ), 0.10, 1.0 ) * min( ( uLens.y > 0.0 ? 2.4 : 6.5 ) * own / wide, 1.0 );
}
`;

/**
 * Drops thrown off the tyres. Water clings to the tread for part of a turn and
 * leaves along the tangent, so against the road it goes up far more than
 * forward, and the air stops it within a metre or two. Where a drop is follows
 * from the clock and the wheel it left; nothing is stored for it.
 */
const OFF_A_WHEEL = /* glsl */`
attribute float aWheel;
uniform vec4 uWheelAt[ ${WHEELS} ];       // where the tyre meets the road, and how much water it throws
uniform vec4 uWheelRun[ ${WHEELS} ];      // how it travels, and which side of the car it is on
uniform float uFocus;                     // what a long lens is focused on, metres off, or 0
// Through a long lens the same drops show from much farther off, but only
// those at the distance it is focused on.
float shown( const in float away ) {
	float near = away / max( projectionMatrix[ 1 ][ 1 ] * 0.6, 1.0 );
	return smoothstep( 60.0, 25.0, near ) * ( uFocus < 1.0 ? 1.0 : 1.0 - smoothstep( 0.05, 0.22, abs( away / uFocus - 1.0 ) ) );
}
`;
const THROWN = /* glsl */`${STREAK}${OFF_A_WHEEL}
void main() {
	vec4 wheel = uWheelAt[ int( aWheel + 0.5 ) ], run = uWheelRun[ int( aWheel + 0.5 ) ];
	float speed = length( run.xyz ), life = 0.16 + 0.30 * aDrop.x;
	float turn = uNow / life + aDrop.y * 7.0, age = fract( turn ) * life;
	// Thrown afresh every time round.
	vec4 r = fract( aDrop.yzwx + floor( turn ) * vec4( 0.6180, 0.3820, 0.7549, 0.5698 ) );
	vAlong = position.y; vAside = position.x * 2.0; vAlpha = 0.0; vRange = 1.0;
	gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
	if ( r.w > wheel.w || speed < 4.0 ) return;
	vec3 fwd = run.xyz / speed, out3 = vec3( - fwd.z, 0.0, fwd.x ) * run.w;
	float a = mix( 0.10, 1.05, r.x * r.x );
	vec3 from = wheel.xyz - run.xyz * age - fwd * 0.36 * sin( a ) + vec3( 0.0, 0.36 * ( 1.0 - cos( a ) ) + 0.01, 0.0 ) + out3 * ( r.y - 0.5 ) * 0.27;
	vec3 fly = fwd * speed * ( 1.0 - cos( a ) ) + vec3( 0.0, speed * sin( a ) * 0.62, 0.0 ) + out3 * speed * mix( -0.05, 0.16, r.z );
	const float DRAG = 0.085;
	vec3 p = from + fly * DRAG * ( 1.0 - exp( - age / DRAG ) ) - vec3( 0.0, 3.2 * age * age, 0.0 );
	float was = max( age - uMoment, 0.0 );
	vec3 q = from + fly * DRAG * ( 1.0 - exp( - was / DRAG ) ) - vec3( 0.0, 3.2 * was * was, 0.0 );
	vec4 head = uAfter * vec4( p, 1.0 ), tail = uBefore * vec4( q, 1.0 );
	float near = shown( head.w );
	if ( head.w < 0.7 || tail.w < 0.7 || near <= 0.0 || p.y < 0.0 ) return;
	// A shorter shutter than the rain's, and no two drops alike: most are fine
	// and show as faint scratches, few are large enough to glint.
	float big = r.y * r.y; big *= big * big;
	vec2 at = head.xy / head.w, back = mix( at, tail.xy / tail.w, 0.10 + 0.30 * aDrop.z ), way = ( at - back ) / uPixel;
	float len = length( way ), real = ( 0.0009 + 0.0042 * big ) * projectionMatrix[ 1 ][ 1 ] / ( head.w * uPixel.y ), wide = max( 1.5 * real, 1.7 );
	vec2 dir = len > 0.01 ? way / len : vec2( 0.0, 1.0 );
	float reach = 0.5 * max( len, wide );
	vec2 mid = 0.5 * ( at + back ) + dir * ( position.y * 2.0 - 1.0 ) * reach * uPixel + vec2( - dir.y, dir.x ) * position.x * wide * uPixel;
	gl_Position = vec4( mid * head.w, head.z, head.w );
	vRange = head.w;
	float t = age / life;
	vAlpha = min( real / wide * 2.6, 1.0 ) * clamp( 9.0 / ( len + 7.0 ), 0.15, 1.0 ) * smoothstep( 0.0, 0.06, t ) * ( 1.0 - t ) * ( 1.0 - t ) * near * mix( 0.75, 1.7, big );
}
`;

/**
 * Before it is drops it is a sheet, torn as it leaves the tyre (torn.js). Each
 * of these pictures hangs from the back of a tyre by its left end and grows
 * away from it: up and out behind a rear wheel, low along the floor behind a
 * front one, and flat along the road behind both, where the tread has just let
 * the water go. How long one lasts goes by the metres it has been dragged, not by
 * the clock, so a tyre looks alike at any speed; and they take turns, so there
 * is never a gap.
 */
const SHEET = /* glsl */`
attribute vec4 aDrop;         // three random numbers, and its turn
uniform float uNow;
uniform mat4 uAfter;
uniform vec2 uPixel;
varying vec2 vAt;
varying vec3 vAge;            // 0 fresh to 1 gone, how thick, and how nearly it flies at the lens
varying float vRange;
${OFF_A_WHEEL}
void main() {
	int w = int( aWheel + 0.5 ); vec4 wheel = uWheelAt[ w ], run = uWheelRun[ w ];
	float speed = length( run.xyz ), rear = step( 1.5, mod( aWheel, 4.0 ) );
	gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vAt = vec2( 0.0 ); vAge = vec3( 1.0, 0.0, 0.0 ); vRange = 1.0;
	if ( speed < 6.0 || wheel.w < 0.02 ) return;
	float life = clamp( 4.6 / speed, 0.055, 0.30 ), turn = uNow / life + aDrop.w, t = fract( turn );
	vec4 r = fract( aDrop + floor( turn ) * vec4( 0.6180, 0.3820, 0.7549, 0.0 ) );
	vec3 fwd = run.xyz / speed, out3 = vec3( - fwd.z, 0.0, fwd.x ) * run.w;
	// Up the back of the tyre, or away under the floor, or flat along the road.
	float flat_ = step( fract( aDrop.w * 10.0 ), 0.5 ), thrown = rear * ( 1.0 - flat_ );
	float up = thrown > 0.5 ? mix( 0.16, 1.05, r.x * sqrt( r.x ) ) : mix( 0.01, 0.16, r.x ) * ( 1.0 - 0.7 * flat_ );
	vec3 way = normalize( - fwd * cos( up ) + vec3( 0.0, sin( up ), 0.0 ) + out3 * ( thrown > 0.5 ? mix( - 0.30, 0.55, r.y ) : mix( - 0.06, 0.20, r.y ) ) );
	float grown = 1.0 - ( 1.0 - t ) * ( 1.0 - t ), size = ( thrown > 0.5 ? mix( 0.7, 1.5, r.z ) : mix( 1.0, 2.5, r.z ) ) * mix( 0.6, 1.0, wheel.w );
	vec3 from = wheel.xyz - fwd * ( mix( 0.02, 0.16, thrown ) + 0.55 * t * t ) + vec3( 0.0, 0.03 + 0.20 * sin( up ) + mix( 0.02, 0.10, thrown ) * t, 0.0 ) + out3 * ( r.z - 0.5 ) * 0.22;
	vec3 to = from + way * size * mix( 0.35, 1.0, grown );
	vec4 a = uAfter * vec4( from, 1.0 ), b = uAfter * vec4( to, 1.0 );
	float near = shown( a.w );
	if ( min( a.w, b.w ) < 0.8 || near <= 0.0 ) return;
	vec2 p = a.xy / a.w, q = b.xy / b.w, line = ( q - p ) / uPixel;        // in pixels
	float px = size * mix( 0.45, 1.0, grown ) * projectionMatrix[ 1 ][ 1 ] / ( uPixel.y * 0.5 * ( a.w + b.w ) ), len = length( line ), wide = px * mix( mix( 0.17, 0.075, flat_ ), 0.34, thrown );
	vec2 dir = len > 0.5 ? line / len : vec2( 0.0, 1.0 );
	// Flying at the lens it is seen end on, and is as long as it is broad.
	float half_ = 0.5 * max( len, 1.5 * wide );
	vec2 mid = 0.5 * ( p + q ) + ( dir * half_ * position.x * 2.0 + vec2( - dir.y, dir.x ) * wide * ( position.y * 2.0 - 1.0 ) ) * uPixel;
	float deep = mix( a.w, b.w, position.x + 0.5 );
	gl_Position = vec4( mid * deep, mix( a.z / a.w, b.z / b.w, position.x + 0.5 ) * deep, deep );
	vRange = deep;
	float pick = floor( fract( r.y * 7.13 + r.x * 3.7 ) * ${(COLUMNS * ROWS).toFixed(1)} ), column = mod( pick, ${COLUMNS.toFixed(1)} );
	vec2 cell = vec2( position.x + 0.5, r.z > 0.5 ? position.y : 1.0 - position.y );
	vAt = ( vec2( column, floor( pick / ${COLUMNS.toFixed(1)} ) ) + cell ) / vec2( ${COLUMNS.toFixed(1)}, ${ROWS.toFixed(1)} );
	vAge = vec3( t, near * smoothstep( 0.0, 0.10, t ) * ( 1.0 - t * t ) * smoothstep( 0.02, 0.55, wheel.w ), 1.0 - clamp( len / max( px, 1.0 ), 0.0, 1.0 ) );
}
`;
const SHEET_COLOUR = /* glsl */`
uniform vec3 uTint;
uniform float uStrength;
uniform sampler2D tTorn;
#ifdef SOFT
uniform highp sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uNearFar;
#endif
varying vec2 vAt;
varying vec3 vAge;
varying float vRange;
void main() {
	// Fresh from the tread it is white.
	vec2 torn = texture2D( tTorn, vAt ).rg; vec3 tint = mix( uTint, vec3( 0.93, 0.94, 0.95 ), torn.r * ( 1.0 - vAge.x ) );
	// The air eats it from its thin parts inward, until only drops are left. End
	// on, one looks through the sheet, and it is mostly drops.
	float a = clamp( ( torn.r - 0.55 * vAge.x ) * 1.5, 0.0, 1.0 ) * mix( 1.0, 0.55, vAge.z ) + torn.g * mix( 0.8, 1.2, vAge.z );
	a = min( a, 1.0 ) * vAge.y * uStrength;
	#ifdef SOFT
		float z = texture2D( tDepth, gl_FragCoord.xy * uTexel ).x, behind = uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
		a *= smoothstep( - 0.16, 0.06, behind - vRange );
	#endif
	if ( a < 0.004 ) discard;
	gl_FragColor = vec4( tint * a, a );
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
varying float vAside;
varying float vRange;
void main() {
	float across = 1.0 - vAside * vAside, a = vAlpha * uStrength * across * across * smoothstep( 0.0, 0.25, vAlong ) * smoothstep( 1.0, 0.75, vAlong );
	#ifdef SOFT
		float z = texture2D( tDepth, gl_FragCoord.xy * uTexel ).x;
		if ( uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) ) < vRange ) discard;
	#endif
	gl_FragColor = vec4( uTint * a, a );
}
`;

export function createRainfall(renderer, soft) {
  const random = makeRandom('rainfall');
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, random), 4));
  geometry.instanceCount = COUNT;
  const uniforms = {
    uNow: { value: 0 }, uWind: { value: new THREE.Vector3(1.6, 0, 0.9) }, uCentre: { value: new THREE.Vector3() },
    uBox: { value: BOX }, uBefore: { value: new THREE.Matrix4() }, uAfter: { value: new THREE.Matrix4() }, uMoment: { value: 1 / 60 },
    uPixel: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector2() }, uTint: { value: new THREE.Color(0.80, 0.83, 0.85) }, uStrength: { value: 0.66 },
    ...soft,
  };
  const common = { uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  // Light is added, and the less the lighter it is there already.
  const clear = { ...common, blendDst: THREE.OneMinusSrcColorFactor };
  const overFrame = new THREE.ShaderMaterial({ ...clear, name: 'rainfall', defines: { SOFT: '' }, depthTest: false });
  const direct = new THREE.ShaderMaterial({ ...clear, name: 'rainfall-direct' });
  const streaks = new THREE.Mesh(geometry, overFrame);
  streaks.frustumCulled = false;

  const thrownDrops = new THREE.InstancedBufferGeometry();
  thrownDrops.setAttribute('position', geometry.getAttribute('position').clone());
  thrownDrops.setIndex([0, 1, 2, 0, 2, 3]);
  const thrownCount = WHEELS * PER_WHEEL;
  thrownDrops.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: thrownCount * 4 }, random), 4));
  thrownDrops.setAttribute('aWheel', new THREE.InstancedBufferAttribute(Float32Array.from({ length: thrownCount }, (_, i) => i % WHEELS), 1));
  thrownDrops.instanceCount = 0;
  const list = () => ({ value: Array.from({ length: WHEELS }, () => new THREE.Vector4()) });
  const thrownUniforms = { ...uniforms, uWheelAt: list(), uWheelRun: list(), uStrength: { value: 0.70 }, uFocus: { value: 0 } };
  const thrownOver = new THREE.ShaderMaterial({ ...clear, uniforms: thrownUniforms, vertexShader: THROWN, name: 'thrown-drops', defines: { SOFT: '' }, depthTest: false });
  const thrownDirect = new THREE.ShaderMaterial({ ...clear, uniforms: thrownUniforms, vertexShader: THROWN, name: 'thrown-drops-direct' });
  const thrown = new THREE.Mesh(thrownDrops, thrownOver);
  thrown.frustumCulled = false;

  const sheets = new THREE.InstancedBufferGeometry(), sheetCount = WHEELS * SHEETS;
  sheets.setAttribute('position', geometry.getAttribute('position').clone());
  sheets.setIndex([0, 1, 2, 0, 2, 3]);
  sheets.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: sheetCount * 4 }, (_, i) => (i % 4 < 3 ? random() : ((i >> 2) % SHEETS + 0.5 * random()) / SHEETS)), 4));
  sheets.setAttribute('aWheel', new THREE.InstancedBufferAttribute(Float32Array.from({ length: sheetCount }, (_, i) => Math.floor(i / SHEETS)), 1));
  sheets.instanceCount = 0;
  const torn = paintTorn(renderer), sheetUniforms = { ...thrownUniforms, tTorn: { value: torn }, uTint: { value: new THREE.Color(0.82, 0.84, 0.855) }, uStrength: { value: 0.72 } };
  const sheetOver = new THREE.ShaderMaterial({ ...common, uniforms: sheetUniforms, vertexShader: SHEET, fragmentShader: SHEET_COLOUR, name: 'torn-water', defines: { SOFT: '' }, depthTest: false });
  const sheetDirect = new THREE.ShaderMaterial({ ...common, uniforms: sheetUniforms, vertexShader: SHEET, fragmentShader: SHEET_COLOUR, name: 'torn-water-direct' });
  const sheet = new THREE.Mesh(sheets, sheetOver);
  sheet.frustumCulled = false;

  // The camera as it was last frame, one per camera for split screen.
  const before = new WeakMap();
  const ahead = new THREE.Vector3(), then = new THREE.Vector3(), turned = new THREE.Quaternion(), rebuilt = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const SHUTTER = 1 / 60;

  return {
    streaks, thrown, sheet,
    useDirect(on) { streaks.material = on ? direct : overFrame; thrown.material = on ? thrownDirect : thrownOver; sheet.material = on ? sheetDirect : sheetOver; },
    /** Where the wheels are this frame, and how much water each throws. `amountOf(car)` is 0 to 1. */
    follow(cars, amountOf) {
      let any = 0;
      for (let i = 0; i < WHEELS; i++) {
        const car = cars[i >> 2], w = i & 3, at = thrownUniforms.uWheelAt.value[i], run = thrownUniforms.uWheelRun.value[i];
        const amount = car ? amountOf(car) * (w < 2 ? 0.55 : 1) : 0;
        at.set(0, 0, 0, amount);
        if (!amount) continue;
        any = i + 1;
        const v = car.body.velocity, p = car.visual.wheels[w].position, side = (p.x - car.pose.position.x) * -v.z + (p.z - car.pose.position.z) * v.x;
        at.x = p.x; at.z = p.z;
        run.set(v.x, 0, v.z, side < 0 ? -1 : 1);
      }
      thrownDrops.instanceCount = any ? thrownCount : 0; sheets.instanceCount = any * SHEETS;
    },
    /**
     * Aim the box at a camera, and work out where that camera was a shutter ago.
     * `lens` says whether the picture has been through the long lens.
     */
    aim(camera, now, width, height, lens) {
      const focus = camera.userData.focus ?? 0, long = lens && focus > 0;
      camera.getWorldDirection(ahead);
      uniforms.uNow.value = now; thrownUniforms.uFocus.value = focus;
      uniforms.uPixel.value.set(2 / width, 2 / height);
      uniforms.uLens.value.set(long ? spreadOf(camera, focus) * width : 0, long ? focus : 0);
      const box = uniforms.uBox.value = focus > 0 ? LONG_BOX : BOX;
      uniforms.uCentre.value.copy(camera.position).addScaledVector(ahead, focus > 0 ? focus : box.x * 0.42);
      if (focus > 0) uniforms.uCentre.value.y = Math.max(box.y / 2, uniforms.uCentre.value.y); else uniforms.uCentre.value.y = camera.position.y + 1.5;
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
    dispose() { for (const part of [geometry, overFrame, direct, thrownDrops, thrownOver, thrownDirect, sheets, sheetOver, sheetDirect, torn]) part.dispose(); },
  };
}
