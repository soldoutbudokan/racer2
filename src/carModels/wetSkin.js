import * as THREE from 'three';

/**
 * Rain on a car. Water stands in beads on what faces up, runs back in threads
 * down the sides, and makes the glass pale, except where a wiper has been.
 *
 * Close to, each bead tilts what the skin mirrors. From a few metres off a bead
 * is less than a pixel, and what is left is what a photograph of a wet car
 * shows: a smooth clear coat, a little paler, with the water drawn out along it
 * in soft sheets. No grain: that reads as orange peel.
 */

/** Wiper strokes: radians a second, and how far the blades are lifted off the glass, m. */
const RATE = 5.0, LIFT = 0.010;
const NONE = { uWiper: { value: new THREE.Vector4() }, uSweep: { value: new THREE.Vector4() }, uScreen: { value: new THREE.Vector4() }, uScreenOn: { value: new THREE.Vector2(0, 1) } };

/** What one car's glass needs to know of its wipers. `made` comes from fitWiper(); a car may have none. */
let cars = 0;
export function wiperUniforms(made) {
  if (!made) return NONE;
  const { feet, y, reach, inner, from, to, on, bend, rake } = made;
  return {
    uWiper: { value: new THREE.Vector4(feet[0], feet[1] ?? 99, y, reach) }, uSweep: { value: new THREE.Vector4(from, to, inner, cars++ * 1.9) },
    uScreen: { value: new THREE.Vector4(...on) }, uScreenOn: { value: new THREE.Vector2(bend, rake) },
  };
}

const WIPER_GLSL = /* glsl */`
uniform vec4 uWiper;     // where across the car each pivot is, their height, how far the blade reaches
uniform vec4 uSweep;     // the stroke's two ends, radians; where the blade starts; this car's own beat
uniform vec4 uScreen;    // the glass: how far forward it stands at a point across and up it
uniform vec2 uScreenOn;  // one more term of that, and the sine of its rake
float screenAt( const in vec2 p ) { return uScreen.x + uScreen.y * p.x * p.x + p.y * ( uScreen.z + uScreen.w * p.y + uScreenOn.x * p.x * p.x ); }
`;

/** In the vertex shader of the glass: corners with a tint of 3 or 4 are a wiper, given as along, across and off its arm. */
export const WIPER_VERTEX = {
  pars: /* glsl */`
${WIPER_GLSL}
uniform float uStormTime, uWet, uPixel;
varying float vThin;
vec3 wiperOn, wiperOut;
void wipe( const in vec3 p, const in float foot ) {
	float turn = mix( uSweep.x, uSweep.y, uWet * ( 0.5 - 0.5 * cos( uStormTime * ${RATE.toFixed(1)} + uSweep.w ) ) );
	vec2 along = vec2( cos( turn ), sin( turn ) );
	// Never thinner than a pixel, and then less black.
	float wide = abs( p.y ), least = 0.55 * uPixel * length( ( modelViewMatrix * vec4( foot, uWiper.z, uScreen.x, 1.0 ) ).xyz ), as = max( wide, least );
	vThin = wide / as;
	vec2 g = along * p.x + vec2( - along.y, along.x ) * sign( p.y ) * as, on = vec2( foot + g.x, g.y * uScreenOn.y );
	wiperOut = normalize( vec3( - 2.0 * on.x * ( uScreen.y + uScreenOn.x * on.y ), - ( uScreen.z + 2.0 * uScreen.w * on.y + uScreenOn.x * on.x * on.x ), 1.0 ) );
	wiperOn = vec3( on.x, uWiper.z + on.y, screenAt( on ) ) + wiperOut * p.z;
}`,
  normal: /* glsl */`
	vThin = 1.0;
	if ( tint > 2.5 ) { wipe( position, tint > 3.5 ? uWiper.y : uWiper.x ); objectNormal = wiperOut; }`,
  position: 'if ( tint > 2.5 ) transformed = wiperOn;',
};

/** In the fragment shader. Needs vCarAt, vCarN, tStormNoise, uStormLow, uStormHigh and uWet. */
export const WET_SKIN_GLSL = /* glsl */`
uniform sampler2D tStormNoise;
uniform float uStormTime, uPixel;
vec4 dice( const in vec2 p ) { vec4 q = fract( p.xyxy * vec4( 0.1031, 0.1030, 0.0973, 0.1099 ) ); q += dot( q, q.wzxy + 33.33 ); return fract( ( q.xxyz + q.yzzw ) * q.zywx ); }
// One bead to a cell, each with its own size, gone and back again elsewhere
// every few seconds. The rows run askew to the car and are shifted against one
// another, or from farther off they would show. xy: which way it tilts the
// skin; z: whether one is there.
vec3 bead( const in vec2 q, const in float cell, const in float wide, const in float much ) {
	float near = 1.0 - smoothstep( 0.10, 0.24, wide / cell );
	if ( near <= 0.0 ) return vec3( 0.0 );
	vec2 g = mat2( 0.829, 0.559, - 0.559, 0.829 ) * q / cell; g.x += 7.31 * fract( floor( g.y ) * 0.61803 );
	vec2 id = floor( g ); vec4 h = dice( id + 11.0 );
	float life = uStormTime * ( 0.16 + 0.22 * h.x ) + h.y, age = fract( life ); h = dice( id + 7.0 * mod( floor( life ), 61.0 ) );
	if ( h.w > much ) return vec3( 0.0 );
	float r = mix( 0.11, 0.36, h.z * h.z * h.z ) * min( 1.0, age * 5.0 ), soft = wide / ( cell * r );
	if ( r < 0.01 ) return vec3( 0.0 );       // it has only just landed
	vec2 d = ( g - id - 0.5 - ( h.xy - 0.5 ) * ( 1.0 - 2.0 * r ) ) / r;
	// One smaller than the pixel tilts only its share of it.
	float far = length( d ), on = ( 1.0 - smoothstep( 0.9 - soft, 1.0 + soft, far ) ) / max( 1.0, soft );
	return vec3( mat2( 0.829, - 0.559, 0.559, 0.829 ) * d / max( 1.0, far ) * on, on ) * near;
}
// Water on the skin where it faces n. much: 1 where nothing wipes it. xyz: how
// it tilts the skin, in the car's frame (at a bead's rim by 1); w: how pale it
// makes it.
vec4 rainedOn( const in vec3 n, const in float much, const in float gone ) {
	vec3 a = abs( n ); float wide = uPixel * gone / max( 0.3, max( a.x, max( a.y, a.z ) ) ), up = smoothstep( 0.10, 0.80, n.y );
	bool above = a.y >= max( a.x, a.z ), side = ! above && a.x > a.z;
	vec2 q = above ? vCarAt.xz : side ? vCarAt.zy : vCarAt.xy;
	vec3 lie = bead( q, 0.029, wide, 0.70 * much ); if ( lie.z < 0.5 ) lie += bead( q + 3.3, 0.013, wide, 0.75 * much );
	// Threads of it run back along the sides, and down.
	vec2 run = vec2( ( side ? vCarAt.z : vCarAt.y ) * 0.55 + uStormTime * 0.45, ( side ? vCarAt.y : vCarAt.x ) * 5.5 - ( side ? vCarAt.z * 1.1 : 0.0 ) );
	float thread = ( 1.0 - up ) * smoothstep( 0.52, 0.86, texture2D( tStormNoise, run ).b ) * ( 1.0 - 0.75 * smoothstep( 0.0025, 0.007, wide ) );
	lie.y += thread * 0.18 * sin( run.y * 90.0 );
	// The rest of it slides back, or down, in sheets.
	vec2 flow = above ? vCarAt.xz : side ? vCarAt.yz : vCarAt.xy;
	float sheet = texture2D( tStormNoise, vec2( flow.x * 2.3 + 0.13 * flow.y, flow.y * 0.27 + uStormTime * 0.16 ) ).r;
	float pale = much * ( 0.30 + 0.70 * up ) * ( 0.35 + 0.90 * sheet ) + 0.30 * thread * much;
	vec3 tilt = above ? vec3( lie.x, 0.0, lie.y ) : side ? vec3( 0.0, lie.y, lie.x ) : vec3( lie.xy, 0.0 );
	return vec4( tilt, pale );
}
`;

/** For the screen: how wet the glass is after the wiper, 1 where it never goes. */
export const SWEPT_GLSL = /* glsl */`
${WIPER_GLSL}
float sinceWiped( const in vec2 p, const in float foot ) {
	vec2 g = vec2( p.x - foot, p.y / uScreenOn.y ); float r = length( g ), turn = atan( g.y, g.x ), span = 0.5 * ( uSweep.y - uSweep.x ), at = ( turn - uSweep.x ) / span - 1.0;
	if ( r < uSweep.z || r > uWiper.w || abs( at ) > 1.0 || p.y < 0.0 ) return 9.0;
	float then = acos( - at ), now = uStormTime * ${RATE.toFixed(1)} + uSweep.w;
	return min( mod( now - then, 6.2831853 ), mod( now + then, 6.2831853 ) ) / ${RATE.toFixed(1)};
}
float leftWet() {
	vec2 p = vec2( vCarAt.x, vCarAt.y - uWiper.z );
	if ( uWiper.w <= 0.0 || p.y < - 0.02 || abs( vCarAt.z - screenAt( p ) ) > 0.07 ) return 1.0;
	float since = min( sinceWiped( p, uWiper.x ), sinceWiped( p, uWiper.y ) );
	return since > 8.0 ? 1.0 : 0.05 + 0.40 * ( 1.0 - exp( - since * 1.1 ) );
}
`;

/**
 * Wipers for the zone of a skin that is the windscreen, added to the car's
 * glass. feet: where across the car the pivots are (one or two), y: how high.
 * reach: metres of arm and blade, along the glass. The stroke runs between two
 * angles from the car's left, in degrees; they park at the first.
 */
export function fitWiper(shell, skin, zone, { feet, y, reach, inner = 0.32, from = 8, to = 172 }) {
  // The glass as a smooth sheet, by least squares over its corners.
  const terms = (x, h) => [1, x * x, h, h * h, x * x * h], m = Array.from({ length: 5 }, () => new Float64Array(6));
  for (const v of new Set(skin.zones.get(zone))) {
    const [x, py, z] = skin.at[v], t = terms(x, py - y);
    for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) m[i][j] += t[i] * t[j]; m[i][5] += t[i] * z; }
  }
  for (let i = 0; i < 5; i++) {
    let p = i; for (let k = i + 1; k < 5; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = 0; k < 5; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let j = i; j < 6; j++) m[k][j] -= f * m[i][j]; }
  }
  const [k0, k1, k2, k3, k4] = m.map((row, i) => row[5] / row[i]), lean = k2 + 2 * k3 * 0.13;
  shell.wiper = { feet, y, reach, inner, from: from * Math.PI / 180, to: to * Math.PI / 180, on: [k0, k1, k2, k3], bend: k4, rake: 1 / Math.hypot(1, lean) };
  // An arm, tapering, and a blade that lies on the glass.
  const { glass } = shell; shell.glazedTo = glass.index.length;
  feet.forEach((_, i) => {
    const bar = (stations) => {
      const start = glass.count, tint = [3 + i];
      for (const [r, half, low, high] of stations) for (const [w, h] of [[-1, low], [-1, high], [1, high], [1, low]]) glass.corner([r, w * half, h], [0, 0, 1], { tint });
      for (let s = 0; s < stations.length - 1; s++) for (let k = 0; k < 3; k++) { const a = start + s * 4 + k, b = a + 1, c = a + 4, d = c + 1; glass.index.push(a, c, b, b, c, d); }
    };
    bar(Array.from({ length: 5 }, (__, s) => [reach * 0.66 * s / 4, 0.0065 - 0.0025 * s / 4, 0.014, 0.021]));
    bar(Array.from({ length: 8 }, (__, s) => [inner + (reach - inner) * s / 7, 0.0042, 0.002, LIFT + 0.004]));
  });
}
