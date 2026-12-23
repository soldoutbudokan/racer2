import * as THREE from 'three';
import { makeRandom } from '../scenery/rng.js';
import { rainBillows } from './noise.js';
import { storm, lampUniforms, MAX_LAMPS } from './shared.js';

/**
 * Water thrown up by the cars.
 *
 * Each puff is a soft ball of mist that knows where and when it was born; the
 * vertex shader works out where it has drifted to, so a puff costs the CPU one
 * write in its life. They are laid along the road by distance, not by time, so
 * a plume has no gaps at speed and no clumps when a frame runs long. Three
 * kinds make one plume:
 *
 *   jet    thin bright streaks, flung low from the contact patch
 *   sheet  the torn fan each tyre leaves hanging behind it
 *   wake   the big slow cloud the car's own air lifts off the road
 *
 * Puffs are not blended as pictures of smoke. Each adds its thickness, and its
 * thickness times its light, to a small buffer; the frame is then dimmed once
 * by the total. The result does not depend on drawing order, so nothing pops
 * as puffs pass each other, and a hundred thin layers read as one volume.
 */
// Room for each kind, enough for four cars flat out: puffs are written round
// and round, and a kind with a short life may not push out one with a long life.
const ROOM = { jet: 1500, sheet: 1300, wake: 1100 }, CAPACITY = ROOM.jet + ROOM.sheet + ROOM.wake;

const VERTEX = /* glsl */`
attribute vec4 aFrom;     // where it was born, and when
attribute vec4 aSpeed;    // how fast it left, and how long it lasts
attribute vec4 aForm;     // size at birth, size at the end, thickness, a random number
uniform float uNow;
uniform float uFocus;     // metres to what a camera beside the track is trained on, or 0
uniform vec3 uWind;
uniform vec3 uSky;
uniform vec4 uLampAt[ ${MAX_LAMPS} ];
uniform vec4 uLampTint[ ${MAX_LAMPS} ];
uniform vec4 uLampAim[ ${MAX_LAMPS} ];
uniform int uLampCount;
varying vec2 vAt;
varying vec4 vPuff;       // thickness, size, distance, random number
varying vec3 vLight;
varying float vAge;
varying float vFine;      // 1: a streak from the tyre, 0: a cloud
varying float vClose;     // 1: big in the picture
varying vec2 vUp;
varying vec3 vWhere;      // in the world, carried along by the wind
varying vec3 vFromLamp;   // from the lamp that lights this puff the most
varying vec3 vLampLight;  // and that lamp's light
void main() {
	float age = uNow - aFrom.w, t = age / aSpeed.w;
	vAt = position.xy;
	vec4 nowhere = vec4( 2.0, 2.0, 2.0, 1.0 );
	if ( age < 0.0 || t >= 1.0 ) { gl_Position = nowhere; return; }
	// Flung with the car, then slowed by the air until it only drifts.
	const float DRAG = 0.42;
	vec3 at = aFrom.xyz + uWind * age + ( aSpeed.xyz - uWind ) * DRAG * ( 1.0 - exp( - age / DRAG ) );
	at.y -= 0.16 * age * age;
	float size = mix( aForm.x, aForm.y, 1.0 - exp( - 2.6 * t ) ) * ( 1.0 + 0.35 * t );
	at.y = max( at.y, size * 0.34 );
	vec4 mv = viewMatrix * vec4( at, 1.0 );
	float away = - mv.z;

	float young = 1.0 - t;
	float thick = aForm.z * pow( aForm.x / size, 1.05 );
	thick *= smoothstep( 0.0, 0.06, t ) * pow( young, 1.7 );
	// Never a wall right at the lens, nor between the chase camera and its car.
	thick *= smoothstep( 1.4, 7.0 + 2.5 * step( 1.6, aForm.y ), away );
	// What hangs well in front of a long lens has no shape: it is an even veil,
	// and an operator takes that out with the blacks.
	thick *= mix( 1.0, 0.10 + 0.90 * smoothstep( 0.15, 1.0, away / max( uFocus, 1.0 ) ), step( 1.0, uFocus ) );
	if ( thick < 0.004 ) { gl_Position = nowhere; return; }

	// Young puffs are drawn out along the way they are flying, whether that is
	// across the picture or into it.
	vec3 flight = ( viewMatrix * vec4( aSpeed.xyz, 0.0 ) ).xyz;
	float pace = length( flight );
	flight = pace > 0.5 ? flight / pace : vec3( 1.0, 0.0, 0.0 );
	float side = length( flight.xy );
	vec2 axis = side > 1e-3 ? flight.xy / side : vec2( 1.0, 0.0 );
	float fine = 1.0 - smoothstep( 0.55, 1.5, size );
	float stretch = min( pace * ( 0.035 + 0.035 * fine ), 1.8 + 0.7 * fine ) * young * young;
	vec3 reach = ( vec3( axis * vAt.x + vec2( - axis.y, axis.x ) * vAt.y, 0.0 ) + flight * vAt.x * stretch ) * size;
	mv.xyz += reach;
	gl_Position = projectionMatrix * mv;
	vec3 here = at + vec3( dot( viewMatrix[ 0 ].xyz, reach ), dot( viewMatrix[ 1 ].xyz, reach ), dot( viewMatrix[ 2 ].xyz, reach ) );
	vWhere = here - uWind * uNow;

	vPuff = vec4( thick, size, - mv.z, aForm.w );
	vClose = 1.0 - smoothstep( 9.0, 40.0, away / max( projectionMatrix[ 1 ][ 1 ] * 0.6, 1.0 ) );
	vAge = t;
	// Looking along the way the water flies there are no streaks to see.
	vFine = fine * smoothstep( 6.0, 26.0, pace * ( 0.35 + 0.65 * side ) );
	// Where the picture's up is on this puff, for light from above.
	vUp = vec2( axis.y, axis.x );

	// The cloud lights a plume from above. Low down, the car and the rest of the
	// plume stand in the way of most of it.
	// Fresh off the tyre it is still water, not mist, and whiter.
	vec3 light = uSky * mix( 0.36 + 0.74 * smoothstep( - 0.4, 3.8, here.y ), 1.12, fine * young ) * ( 0.94 + 0.12 * aForm.w );
	float most = 0.0;
	vec3 mostly = vec3( 0.0 );
	vFromLamp = vec3( 0.0 ); vLampLight = vec3( 0.0 );
	for ( int i = 0; i < ${MAX_LAMPS}; i ++ ) {
		if ( i >= uLampCount ) break;
		vec3 off = at - uLampAt[ i ].xyz;
		float d2 = dot( off, off );
		if ( d2 > 60.0 ) continue;
		float lit = 0.25 + 0.75 * max( dot( off / sqrt( d2 + 1e-3 ), uLampAim[ i ].xyz ), 0.0 );
		// The mist itself soaks a lamp's light up within a metre or two.
		float strong = uLampAim[ i ].w * lit, much = strong * exp( - 0.42 * d2 ) / ( d2 + 0.45 * size * size + 0.30 );
		light += uLampTint[ i ].rgb * much;
		if ( much > most ) { most = much; mostly = uLampTint[ i ].rgb * much; vFromLamp = here - uLampAt[ i ].xyz; vLampLight = uLampTint[ i ].rgb * strong; }
	}
	// That one's light fades across the puff, so it is left to the pixels.
	vLight = light - mostly;
}
`;

const FRAGMENT = /* glsl */`
precision highp sampler3D;
uniform sampler2D tStormNoise;
uniform sampler3D tBillows;
#ifdef SOFT
uniform highp sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uNearFar;
#endif
varying vec2 vAt;
varying vec4 vPuff;
varying vec3 vLight;
varying float vAge;
varying float vFine;
varying float vClose;
varying vec2 vUp;
varying vec3 vWhere;
varying vec3 vFromLamp;
varying vec3 vLampLight;
void main() {
	float d2 = dot( vAt, vAt );
	if ( d2 > 1.0 ) discard;
	float body = exp( - 3.0 * d2 ) - 0.0498;
	// A puff only says that there is water about here. Its lumps and holes hang
	// in the air, taller than they are wide, and every puff that reaches one
	// shows the same; so they are still there when a hundred puffs lie over one
	// another. Turned, so that the road never runs along a side of the cube.
	const mat3 TURN = mat3( 0.36, 0.48, - 0.80, - 0.80, 0.60, 0.0, 0.48, 0.64, 0.60 );
	vec3 q = TURN * ( vWhere * vec3( 0.086, 0.052, 0.086 ) );
	float big = texture( tBillows, q ).r, above = texture( tBillows, q + TURN * vec3( 0.0, 0.036, 0.0 ) ).r;
	float billow = big * 0.68 + texture( tBillows, q * 3.3 + 0.4 ).r * 0.32;
	// Close to the tyre it flies in streaks instead, along the way it is flung.
	vec2 thread = vAt * vec2( 0.05, 0.62 ) + vec2( vPuff.w * 7.3, vPuff.w * 3.1 );
	float streak = texture2D( tStormNoise, thread ).b * 0.6 + texture2D( tStormNoise, thread * vec2( 1.6, 2.7 ) + 0.31 ).b * 0.4;
	// Thin parts are eaten away first: the rim of a puff, and an old puff. What
	// looks torn from a distance is an even veil from close by.
	float eaten = 0.06 + 0.42 * d2 + 0.24 * vAge - 0.22 * vClose;
	float cloud = mix( 1.75, 1.40, vClose ) * smoothstep( eaten, eaten + 0.44 + 0.42 * vClose, billow ), jet = mix( 0.42, 1.75, smoothstep( 0.32, 0.72, streak ) );
	float thick = vPuff.x * body * mix( cloud, jet, vFine );
	#ifdef SOFT
		// Only the part of the ball in front of whatever is behind it counts.
		float z = texture2D( tDepth, gl_FragCoord.xy * uTexel ).x;
		float behind = uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
		thick *= clamp( ( behind - vPuff.z ) / ( vPuff.y * 1.1 ) + 0.5, 0.0, 1.0 );
	#endif
	// Each lump is lit from above, and stands in the light of those below it.
	vec3 light = vLight * ( 1.0 + 0.16 * dot( vAt, vUp ) + 0.85 * ( big - above ) );
	float off2 = dot( vFromLamp, vFromLamp );
	light += vLampLight * exp( - 0.42 * off2 ) / ( off2 + 0.38 );
	#ifdef SOFT
		gl_FragColor = vec4( light * thick, thick );
	#else
		float cover = 1.0 - exp( - thick );
		gl_FragColor = vec4( light, 1.0 );
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		gl_FragColor = vec4( gl_FragColor.rgb * cover, cover );
	#endif
}
`;

/**
 * The frame seen through the gathered spray: a function for the final colour
 * pass (postfx.js), which is GLSL ES 1.0 and so has no `textureSize`.
 *
 * The small buffer has to be brought up to the frame's size, along a smooth
 * curve through the nine small pixels round this one. Those that looked at the
 * same distance count for more, so a car's outline is not fringed with mist
 * from beyond it.
 *
 * Mist is drops, and near a tyre one can all but see them. No small buffer
 * holds anything that fine, so each pixel of the frame looks a little to one
 * side of where it should: that gives the plume a grain. It is another by the
 * next frame, as it would be.
 *
 * Where a long lens leaves the picture soft, or a pan sweeps it along, the mist
 * goes with it (longLens.js, whose GLSL has to stand before this). Laid on
 * sharp, it would show the outline of everyone who stands in front of it.
 */
export const MIST_GLSL = /* glsl */`
uniform float uMist;
uniform sampler2D tThick;
uniform highp sampler2D tDepth;
uniform vec2 uThickSize;
uniform vec2 uNearFar;
uniform sampler2D tStormNoise;
uniform vec2 uSpeck;
float mistRange( const in vec2 uv ) {
	float z = texture2D( tDepth, uv ).x;
	return uNearFar.x * uNearFar.y / ( uNearFar.y - z * ( uNearFar.y - uNearFar.x ) );
}
// A lamp's glow is light without any water in it.
float watery( const in vec4 mist ) { return 1.0 - smoothstep( 1.1, 2.6, max( mist.r, mist.g ) / max( mist.a, 1e-3 ) ); }
// What it does to the picture: rgb is added, and what is behind is dimmed to a.
// Light added along the way is dimmed by the mist in front of it: with no mist
// at all (a lamp's glow in clear air) it is simply added.
vec4 veil( const in vec4 mist ) {
	return vec4( mist.rgb * ( mist.a > 1e-3 ? ( 1.0 - exp( - mist.a ) ) / mist.a : 1.0 ), exp( - mist.a ) );
}
// The same, spread and swept like the picture. What is on a car and what is not
// are kept apart; where something close by is spread over the pixel there are
// two veils, one before it and one before what it half hides. all: the mist.
vec4 looseVeil( const in vec2 uv, out vec4 all ) {
	float first = fract( dot( floor( gl_FragCoord.xy ), vec2( 0.5, 0.25 ) ) ), n = 0.0, f = 0.0, wide = looseNear > 0.004 ? max( looseSpread, uLens.w ) : looseSpread;
	vec4 near = vec4( 0.0 ), far = vec4( 0.0 );
	for ( int i = 0; i < 8; i ++ ) {
		float k = float( i ), turn = 2.39996 * k;
		vec2 p = uv + looseWay * ( ( mod( 3.0 * k, 8.0 ) + first + 0.125 ) / 8.0 - 0.5 )
			+ ( vec2( cos( turn ), sin( turn ) ) * sqrt( ( k + 0.5 ) / 8.0 ) * wide / 3.0 + 0.5 - vec2( mod( k, 2.0 ), step( 1.5, mod( k, 4.0 ) ) ) ) / uThickSize;
		vec4 mist = texture2D( tThick, p ); float w = 1.002 - looseEdge * abs( texture2D( tMarks, p ).r - looseCar );
		if ( looseNear > 0.004 && softness( metresOff( texture2D( tFocusDepth, p ).x ) ) < - 0.6 ) {
			// Along its edge the coarse picture has some of what is behind it.
			w /= 0.01 + mist.a * mist.a; near += mist * w; n += w;
		} else { far += mist * w; f += w; }
	}
	near /= max( n, 1e-6 ); far /= max( f, 1e-6 ); all = f > 0.0 ? far : near;
	return f <= 0.0 ? veil( near ) : looseNear > 0.004 ? mix( veil( far ), veil( near ), looseNear ) : veil( far );
}
vec3 throughMist( const in vec3 color, const in vec2 uv ) {
	vec4 plain = texture2D( tThick, uv ), loose = vec4( 0.0 ), all; float share = 0.0;
	if ( looseness > 0.0 ) {
		loose = looseVeil( uv, all ); share = looseness * watery( all );
		if ( share > 0.99 ) return color * loose.a + loose.rgb;
	}
	if ( share <= 0.0 && plain.r + plain.g + plain.a < 1e-4 ) return color;
	float here = mistRange( uv ), much = smoothstep( 0.02, 0.30, plain.a ) * watery( plain );
	vec2 own = gl_FragCoord.xy / 256.0 + uSpeck, one = vec2( 0.0 );
	if ( much > 0.0 ) {
		one = much * ( vec2( texture2D( tStormNoise, own ).a, texture2D( tStormNoise, own.yx + 0.37 ).a ) - 0.5 );
		// And never over the edge of whatever stands in it.
		vec2 way = 3.4 * one / uThickSize;
		float apart = max( abs( mistRange( uv + way ) - here ), abs( mistRange( uv - way ) - here ) ) / here;
		one *= 1.0 - smoothstep( 0.02, 0.05, apart );
	}
	vec2 at = uv * uThickSize + one * 1.1, base = floor( at ) + 0.5, f = at - base;
	vec4 sum = vec4( 0.0 );
	float total = 0.0;
	for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
		vec2 o = vec2( float( x ), float( y ) ), e = abs( o - f );
		vec2 p = ( base + o ) / uThickSize;
		// Odd and even texels weigh the same wherever the pixel lies between them,
		// or the order in which the volume starts its rays (plume.js) shows as a screen.
		vec2 w = clamp( 1.5 - e, 0.0, 1.0 );
		float apart = mistRange( p ) / here - 1.0;
		float weight = ( w.x * w.y + 0.002 ) / ( 0.002 + apart * apart );
		sum += texture2D( tThick, p ) * weight;
		total += weight;
	}
	sum *= ( 1.0 + 0.24 * one.x ) / total;
	sum = mix( veil( sum ), loose, share );
	return color * sum.a + sum.rgb;
}
`;

export function createSpray(soft) {
  const random = makeRandom('spray');
  const between = (a, b) => a + (b - a) * random();

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attributes = ['aFrom', 'aSpeed', 'aForm'].map((name) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  });
  const [aFrom, aSpeed, aForm] = attributes;
  aFrom.array.fill(-1e3);
  geometry.instanceCount = 0;

  const uniforms = {
    uNow: { value: 0 }, uFocus: { value: 0 }, uWind: { value: new THREE.Vector3(1.6, 0.15, 0.9) },
    uSky: { value: new THREE.Color() },
    ...lampUniforms,
    tStormNoise: storm.tStormNoise, tBillows: { value: rainBillows() },
    ...soft,
  };
  const common = {
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor,
  };
  const gather = new THREE.ShaderMaterial({
    ...common, name: 'spray-gather', defines: { SOFT: '' }, depthTest: false,
    blendDst: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  });
  const direct = new THREE.ShaderMaterial({
    ...common, name: 'spray-direct', depthTest: true,
    blendDst: THREE.OneMinusSrcAlphaFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const puffs = new THREE.Mesh(geometry, gather);
  puffs.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(puffs);

  const thick = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

  const ring = (first, room) => ({ first, room, next: 0, dirty: 0 });
  const jets = ring(0, ROOM.jet), sheets = ring(ROOM.jet, ROOM.sheet), wakes = ring(ROOM.jet + ROOM.sheet, ROOM.wake), rings = [jets, sheets, wakes];
  function puff(into, x, y, z, born, vx, vy, vz, life, from, to, thickness) {
    const i = (into.first + into.next) * 4;
    aFrom.array.set([x, y, z, born], i);
    aSpeed.array.set([vx, vy, vz, life], i);
    aForm.array.set([from, to, thickness, random()], i);
    into.next = (into.next + 1) % into.room;
    into.dirty = Math.min(into.room, into.dirty + 1);
  }

  // Metres of road between puffs, per tyre and per car.
  const JET_GAP = 0.30, SHEET_GAP = 0.80, WAKE_GAP = 0.80;
  const trails = new Map();     // car -> metres driven since its last puffs
  const right = new THREE.Vector3(), ahead = new THREE.Vector3();

  // The car does not lift water evenly: a tongue of it goes up here, and there
  // less. Smooth from 0 to 1 along the way driven, a rise and fall every `long` metres.
  const chance = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const gust = (far, long) => { const x = far / long, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return chance(i) * (1 - k) + chance(i + 1) * k; };

  // How much water a car throws: none at a walk, all of it on the straights.
  const amountOf = (car, share) => THREE.MathUtils.smoothstep(Math.hypot(car.body.velocity.x, car.body.velocity.z), 5, 52) * share * (car.spec?.spray?.water ?? 1);
  function emit(car, dt, now, share, volume, followed) {
    const v = car.body.velocity, speed = Math.hypot(v.x, v.z);
    let trail = trails.get(car);
    if (!trail) trails.set(car, trail = { jet: 0, sheet: 0, wake: 0, side: 1, far: random() * 100 });
    const { lift = 1 } = car.spec?.spray ?? {};
    // Too thin, the fans off the tyres fall apart into single puffs.
    const amount = amountOf(car, share), tyres = amountOf(car, Math.pow(share, 0.4));
    if (speed < 4 || amount <= 0) { trail.jet = trail.sheet = trail.wake = 0; return; }
    const { position } = car.pose, wheels = car.visual.wheels;
    ahead.set(v.x / speed, 0, v.z / speed);
    right.set(-ahead.z, 0, ahead.x);
    const driven = speed * dt;
    trail.far = (trail.far + driven) % 1024;
    // The road is never evenly wet, so a plume comes in surges.
    const surge = 0.88 + 0.16 * Math.sin(trail.far * 0.13) + 0.12 * Math.sin(trail.far * 0.37 + 1.7);

    for (trail.jet += driven; trail.jet >= JET_GAP;) {
      trail.jet -= JET_GAP;
      const ago = trail.jet / speed;
      for (let w = 0; w < 4; w++) {
        if (w < 2 ? random() > 0.6 : volume >= 1) continue;
        const p = wheels[w].position;
        const out = Math.sign((p.x - position.x) * right.x + (p.z - position.z) * right.z) || 1;
        const push = between(-0.3, 1.5) * out, keep = between(0.55, 0.92);
        puff(jets,
          p.x - v.x * ago - ahead.x * 0.28 + right.x * between(-0.12, 0.12), between(0.04, 0.14),
          p.z - v.z * ago - ahead.z * 0.28 + right.z * between(-0.12, 0.12), now - ago,
          v.x * keep + right.x * push, between(0.1, 1.7) * (0.4 + tyres * 0.6), v.z * keep + right.z * push,
          between(0.24, 0.50), between(0.07, 0.12), between(0.30, 0.56), (w < 2 ? 0.40 : 1.15 * (1 - volume)) * tyres * surge);
      }
    }
    for (trail.sheet += driven; trail.sheet >= SHEET_GAP;) {
      trail.sheet -= SHEET_GAP;
      const ago = trail.sheet / speed;
      for (let w = 0; w < 4; w++) {
        if (w < 2 ? random() > 0.35 : volume >= 1) continue;
        const p = wheels[w].position;
        const out = Math.sign((p.x - position.x) * right.x + (p.z - position.z) * right.z) || 1;
        // Half of what the rear tyres lift is drawn in behind the floor, so the
        // two fans close into one curtain as wide as the car.
        const drawn = w > 1 && random() < 0.55 ? between(0.25, 1.65) * out : 0;
        const push = drawn ? between(-0.5, 0.9) * out : between(0.1, 1.9) * out, keep = between(0.36, 0.70);
        puff(sheets,
          p.x - v.x * ago - ahead.x * 0.45 - right.x * drawn, between(0.12, 0.35), p.z - v.z * ago - ahead.z * 0.45 - right.z * drawn, now - ago,
          v.x * keep + right.x * push, between(0.8, 3.4) * (0.35 + tyres * 0.65), v.z * keep + right.z * push,
          between(0.8, 1.5), between(0.20, 0.34), between(0.9, 1.6), (w < 2 ? 0.24 : 0.80 * (1 - volume)) * tyres * surge);
      }
    }
    for (trail.wake += driven; trail.wake >= WAKE_GAP && !followed;) {
      trail.wake -= WAKE_GAP;
      const ago = trail.wake / speed;
      trail.side = -trail.side;
      const far = trail.far - trail.wake, tongue = 0.62 * gust(far, 4.7) + 0.38 * gust(far + 200, 12.3), body = 0.55 * gust(far + 500, 7.9) + 0.45 * gust(far + 700, 21);
      const across = trail.side * between(0.05, 0.95) + 1.1 * (gust(far + 900, 6.1) - 0.5), back = between(1.9, 3.0);
      const keep = between(0.16, 0.42);
      puff(wakes,
        position.x - v.x * ago - ahead.x * back + right.x * across, between(0.25, 0.8),
        position.z - v.z * ago - ahead.z * back + right.z * across, now - ago,
        v.x * keep + right.x * across * 1.1, (0.6 + 5.6 * tongue) * between(0.75, 1.25) * (0.3 + amount * 0.7) * lift, v.z * keep + right.z * across * 1.1,
        between(1.7, 3.0), between(0.55, 0.95), between(1.9, 3.4), (0.38 + 0.42 * body) * amount * surge);
    }
  }

  // Once per picture, not per step: several steps can pass between two draws,
  // and each one's puffs have to reach the GPU.
  function upload() {
    if (rings.every((r) => !r.dirty)) return;
    for (const a of attributes) {
      a.clearUpdateRanges();
      for (const { first, room, next, dirty } of rings) {
        if (!dirty) continue;
        const from = (next - dirty + room) % room, tail = Math.min(dirty, room - from);
        a.addUpdateRange((first + from) * 4, tail * 4);
        if (dirty > tail) a.addUpdateRange(first * 4, (dirty - tail) * 4);
      }
      a.needsUpdate = true;
    }
    geometry.instanceCount = CAPACITY;
    for (const r of rings) r.dirty = 0;
  }

  return {
    uniforms, scene, amount: amountOf,
    target: thick,
    /**
     * `volumeOf(car)`, 0 to 1, is how much of what its rear tyres throw is drawn
     * as a volume (plume.js); for the car the camera follows that is all there is.
     */
    update(dt, now, cars, scaleFor, volumeOf, followed) {
      uniforms.uNow.value = now;
      for (const car of cars) emit(car, dt, now, scaleFor(car), volumeOf(car), car === followed);
    },
    upload,
    clear() {
      for (const r of rings) r.next = r.dirty = 0;
      geometry.instanceCount = 0;
      aFrom.array.fill(-1e3);
      for (const a of attributes) { a.clearUpdateRanges(); a.needsUpdate = true; }
      trails.clear();
    },
    setSize(width, height) {
      const w = Math.max(1, Math.round(width / 3)), h = Math.max(1, Math.round(height / 3));
      thick.setSize(w, h);
      uniforms.uTexel.value.set(1 / w, 1 / h);
    },
    /** Gather the thickness in front of the frame whose depth is in `soft`. */
    render(renderer, camera) {
      const clearAlpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(thick);
      renderer.clear(true, false, false);
      renderer.render(scene, camera);
      renderer.setClearAlpha(clearAlpha);
    },
    /** Straight onto the canvas there is no depth to soften against. */
    useDirect(on) { puffs.material = on ? direct : gather; },
    dispose() {
      geometry.dispose(); gather.dispose(); direct.dispose(); thick.dispose();
    },
  };
}
