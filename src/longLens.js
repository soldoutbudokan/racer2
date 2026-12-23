/**
 * The long lens of the camera beside the track, and its shutter.
 *
 * From sixty metres off, with a lens that fills the picture with a car, only
 * the car and the road by it are sharp: the wood behind goes soft, and so does
 * the grass in front of the camera. How soft follows from the lens itself, its
 * angle, its aperture and how far off it is focused, so it changes as the
 * operator zooms.
 *
 * And the operator swings with the car, so while the shutter is open the car
 * stays where it is in the picture and everything that stands still is drawn
 * out sideways. The camera only turns on its stand, so the streak is the same
 * however far off a thing is, and one direction does for the whole picture.
 *
 * Worked out at half size from the finished frame and its depth: first what is
 * out of focus is taken by itself, so that nothing sharp bleeds into it, and
 * with it the spray that hangs in front of it. Then each spot is spread over a
 * disc, in two layers, for what stands in front of the focus lies over the rest
 * and what it hides has to be made up from round about. Then all but the cars is
 * swept along. The final colour pass (postfx.js) puts that back wherever the
 * full-size depth says the picture is soft, or not on a car.
 *
 * A few samples would leave ghosts of anything bright: lettering twice over, a
 * white line in dashes. So the disc is turned and shrunk from pixel to pixel in
 * squares of four, which are averaged when read, and the sweep is done twice,
 * the second time eight times as long, which is as good as 64 samples.
 *
 * And in the rain, where spray hangs in front of everything, the blacks are set
 * by the darkest parts of the picture, as is done by hand at a real race.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { VEIL_GLSL } from './rain/spray.js';

// Width of the opening for a picture as wide as a frame of film, in metres.
const APERTURE = 0.0165;
const WIDEST = 0.0050;       // the most a point spreads, as a share of the picture's width
/** How far a point at the horizon spreads when the lens is focused `focus` metres off, as a share of the picture's width. */
export const spreadOf = (camera, focus) => Math.min(WIDEST, 0.5 * APERTURE * (camera.projectionMatrix.elements[0] / 2) ** 2 / focus);
const FURTHEST = 0.045;      // the most a point is swept, likewise
const MOST_CARS = 4, SWEPT = 8;

/**
 * uLens: near and far planes, the distance in focus, and how many pixels a far
 * point spreads. uPan: how far what stands still slides across the picture
 * while the shutter is open and how much it grows, as shares of the picture,
 * and whether that shows, 0 to 1. uCars: from the camera's space to each car's,
 * and in the last corner how well it keeps up with the camera, 0 to 1. uUp: how high above the road a point in the camera's space is, as a dot product.
 */
export const DISTANCE_GLSL = /* glsl */`
uniform vec4 uLens;
float metresOff( const in float depth ) { return uLens.x * uLens.y / ( uLens.y - depth * ( uLens.y - uLens.x ) ); }
`;
const LENS_GLSL = /* glsl */`${DISTANCE_GLSL}
// How far a point spreads, in pixels each way: behind what is in focus above
// zero, in front of it below.
float softness( const in float z ) { return clamp( uLens.w * ( 1.0 - uLens.z / z ), - 1.4 * uLens.w, uLens.w ); }
// How far that takes the place of the sharp picture, 0 to 1.
float blurred( const in float pixels ) { return smoothstep( 0.3, 3.2, pixels ); }
`;
const HELD_GLSL = /* glsl */`
uniform mat4 uCars[ ${MOST_CARS} ];
uniform vec2 uView;
uniform vec4 uUp;
// 1 on a car that travels along. The road under it goes by like any other.
float held( const in vec2 uv, const in float z ) {
	vec4 at = vec4( ( uv * 2.0 - 1.0 ) * uView * z, - z, 1.0 );
	float most = 0.0;
	if ( dot( uUp, at ) < 0.045 ) return most;
	for ( int i = 0; i < ${MOST_CARS}; i ++ ) {
		vec4 on = uCars[ i ] * at;
		vec3 past = abs( on.xyz - vec3( 0.0, 0.30, 0.0 ) ) - vec3( 1.02, 1.05, 2.65 );
		most = max( most, on.w * ( 1.0 - smoothstep( 0.0, 0.35, max( past.x, max( past.y, past.z ) ) ) ) );
	}
	return most;
}
`;

const VERTEX = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const TAKE = /* glsl */`
uniform sampler2D tScene;
uniform highp sampler2D tFocusDepth;
varying vec2 vUv;
${LENS_GLSL}${VEIL_GLSL}
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ) * 2, last = textureSize( tScene, 0 ) - 1;
	// The spray near here, from the small picture it is gathered in, how far off
	// each piece of it looked, and what it weighs.
	vec4 mist[ 9 ]; vec2 of[ 9 ];
	if ( uMist > 0.5 ) {
		vec2 p = vec2( at + 1 ) / vec2( last + 1 ) * uThickSize, base = floor( p ) + 0.5;
		for ( int i = 0; i < 9; i ++ ) {
			vec2 o = vec2( float( i % 3 - 1 ), float( i / 3 - 1 ) ), q = ( base + o ) / uThickSize, w = clamp( 1.5 - abs( o + base - p ), 0.0, 1.0 );
			mist[ i ] = texture2D( tThick, q ); of[ i ] = vec2( mistRange( q ), w.x * w.y + 0.002 );
		}
	}
	vec3 sum = vec3( 0.0 ); float total = 0.0, most = 0.0, least = 0.0;
	for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 2; i ++ ) {
		ivec2 p = min( at + ivec2( i, j ), last );
		vec3 c = max( vec3( 0.0 ), min( texelFetch( tScene, p, 0 ).rgb, vec3( 40.0 ) ) ); float z = metresOff( texelFetch( tFocusDepth, p, 0 ).x ), s = softness( z );
		if ( uMist > 0.5 ) {
			vec4 here = vec4( 0.0 ); float all = 0.0;
			for ( int k = 0; k < 9; k ++ ) { float apart = of[ k ].x / z - 1.0, w = of[ k ].y / ( 0.002 + apart * apart ); here += mist[ k ] * w; all += w; }
			// All but the glow of a lamp, which stays where it is.
			here /= all; vec4 v = veil( here ); float water = watery( here ); c = c * mix( 1.0, v.a, water ) + v.rgb * water;
		}
		// A single glint must not flash as it moves from one block to the next. But
		// white paint in the sun is worth all it is, or a thin line goes in dashes.
		float w = ( abs( s ) + 0.02 ) / ( 1.0 + max( 0.0, max( c.r, max( c.g, c.b ) ) - 2.5 ) );
		sum += c * w; total += w; most = max( most, s ); least = min( least, s );
	}
	gl_FragColor = vec4( sum / total, most >= - least ? most : least );
}`;

// The colour of the darkest parts of the picture, one spot in twelve or so, which
// follows the picture only slowly.
const BLACKS = /* glsl */`
uniform sampler2D tTaken;
uniform float uSettle;
void main() {
	vec3 sum = vec3( 0.0 ); float total = 0.0;
	for ( int j = 0; j < 9; j ++ ) for ( int i = 0; i < 16; i ++ ) {
		vec3 c = textureLod( tTaken, ( vec2( float( i ), float( j ) ) + 0.5 ) / vec2( 16.0, 9.0 ), 0.0 ).rgb;
		float w = exp( - 8.0 * dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ); sum += c * w; total += w;
	}
	gl_FragColor = vec4( sum / total, uSettle );
}`;

// How far whatever stands in front of the focus spreads near here, in pixels of
// the half-size picture, one number for every eight of them. A disc no larger
// than that finds all of it: on a larger one the few samples lie so far apart
// that the soft edge of a car just out of focus comes out as a flat band.
const TILE = 8;
const NEARBY = /* glsl */`
uniform sampler2D tTaken;
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ) * ${TILE}, last = textureSize( tTaken, 0 ) - 1; float most = 0.0;
	for ( int j = - ${TILE}; j < ${2 * TILE}; j += 2 ) for ( int i = - ${TILE}; i < ${2 * TILE}; i += 2 ) most = max( most, - texelFetch( tTaken, clamp( at + ivec2( i, j ), ivec2( 0 ), last ), 0 ).a );
	gl_FragColor = vec4( 0.5 * most, 0.0, 0.0, 1.0 );
}`;
const NEARBY_GLSL = /* glsl */`
uniform sampler2D tNearby;
float nearby() { return textureLod( tNearby, gl_FragCoord.xy / ( ${TILE.toFixed(1)} * vec2( textureSize( tNearby, 0 ) ) ), 0.0 ).x; }
`;

// One in the middle, seven round it, fourteen round those.
const DISC = [[0, 0]];
for (const [n, r] of [[7, 0.5333], [14, 1]]) for (let i = 0; i < n; i++) DISC.push([Math.cos(i / n * 2 * Math.PI) * r, Math.sin(i / n * 2 * Math.PI) * r]);
const DISC_GLSL = `const vec2 DISC[ ${DISC.length} ] = vec2[ ${DISC.length} ]( ${DISC.map(([x, y]) => `vec2( ${x.toFixed(5)}, ${y.toFixed(5)} )`).join(', ')} );\n`;

// Turned and shrunk by a little from pixel to pixel, in squares of four.
const TURN_GLSL = /* glsl */`
mat2 turned() {
	ivec2 of = ivec2( gl_FragCoord.xy ) & 1; float turn = 0.224399 * float( of.x + 2 * of.y );
	return ( 1.0 - 0.09 * float( ( of.x ^ of.y ) + 2 * of.y ) ) * mat2( cos( turn ), sin( turn ), - sin( turn ), cos( turn ) );
}
`;

// What stands in front of the focus, spread over whatever is behind it: its
// light, and how much of each spot it covers.
const FRONT = /* glsl */`
uniform sampler2D tTaken;
varying vec2 vUv;
${LENS_GLSL}${DISC_GLSL}${NEARBY_GLSL}${TURN_GLSL}
void main() {
	float close = nearby(), all = 0.0; vec4 sum = vec4( 0.0 );
	if ( close > 0.15 ) {
		close = max( close, 1.0 ); mat2 disc = close * turned(); vec2 texel = 1.0 / vec2( textureSize( tTaken, 0 ) );
		for ( int i = 0; i < ${DISC.length}; i ++ ) {
			vec2 to = disc * DISC[ i ]; vec4 s = textureLod( tTaken, vUv + to * texel, 0.0 );
			// The less a thing spreads, the more of it there is in one place.
			float wide = - 0.5 * s.a, much = close / max( wide, 0.5 ), w = clamp( wide - length( to ) + 1.0, 0.0, 1.0 ) * step( 0.15, wide ) * much * much;
			all += w; sum += vec4( s.rgb, 1.0 ) * w * blurred( - s.a );
		}
	}
	gl_FragColor = sum * min( 1.0 / max( all, 1e-4 ), ${(1 / DISC.length).toFixed(6)} );
}`;

// What lies behind, which spreads only over what is as far off. Where something
// in front hides it, it is made up from what can be seen of it round about.
const SPREAD = /* glsl */`
uniform sampler2D tTaken, tFront;
uniform float uReach;       // pixels of this half-size picture
varying vec2 vUv;
${LENS_GLSL}${DISC_GLSL}${NEARBY_GLSL}${TURN_GLSL}
void main() {
	vec2 texel = 1.0 / vec2( textureSize( tTaken, 0 ) );
	vec4 own = texture2D( tTaken, vUv ), sum = vec4( 0.0 ), front = texture2D( tFront, vUv );
	float here = 0.5 * own.a, hidden = blurred( - own.a );
	mat2 disc = mix( clamp( here, 1.0, uReach ), max( nearby(), 1.0 ), hidden ) * turned();
	for ( int i = 0; i < ${DISC.length}; i ++ ) {
		vec2 to = disc * DISC[ i ]; vec4 s = textureLod( tTaken, vUv + to * texel, 0.0 );
		sum += vec4( s.rgb, 1.0 ) * mix( clamp( max( 0.0, min( here, 0.5 * s.a ) ) - length( to ) + 1.0, 0.0, 1.0 ), 1.0, hidden ) * ( 1.0 - blurred( - s.a ) );
	}
	gl_FragColor = vec4( ( sum.a > 0.01 ? sum.rgb / sum.a : own.rgb ) * ( 1.0 - front.a ) + front.rgb, 1.0 );
}`;

// Where the cars are. A pixel of this picture that is part car, or right next
// to one, counts as car: the soft picture has some of its colour there. And in
// green, how much of what spreads over this spot comes off a car: one nearer
// than the focus has a soft edge, and that is not swept either.
const MARK = /* glsl */`
uniform sampler2D tFront;
uniform highp sampler2D tFocusDepth;
varying vec2 vUv;
${LENS_GLSL}${HELD_GLSL}${DISC_GLSL}${NEARBY_GLSL}
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy ) * 2, last = textureSize( tFocusDepth, 0 ) - 1; float nearest = 1.0;
	for ( int j = - 1; j < 3; j ++ ) for ( int i = - 1; i < 3; i ++ ) nearest = min( nearest, texelFetch( tFocusDepth, clamp( at + ivec2( i, j ), ivec2( 0 ), last ), 0 ).x );
	vec2 h = 0.5 / vec2( textureSize( tFront, 0 ) ); float all = 0.0, cars = 0.0,
		over = 0.25 * ( texture2D( tFront, vUv + h ).a + texture2D( tFront, vUv - h ).a + texture2D( tFront, vUv + vec2( h.x, - h.y ) ).a + texture2D( tFront, vUv + vec2( - h.x, h.y ) ).a );
	if ( over > 0.004 ) { float close = max( nearby(), 1.0 ); for ( int i = 0; i < ${DISC.length}; i ++ ) {
		vec2 to = close * DISC[ i ], by = vUv + to * 2.0 / vec2( last + 1 ); float z = metresOff( textureLod( tFocusDepth, by, 0.0 ).x ), s = - 0.5 * softness( z );
		float w = clamp( s - length( to ) + 1.0, 0.0, 1.0 ) * step( 0.15, s );
		if ( w > 0.0 ) { all += w; cars += w * held( by, z ); }
	} }
	gl_FragColor = vec4( held( vUv, metresOff( nearest ) ), min( 1.0, 3.0 * over * cars / max( all, 0.01 ) ), 0.0, 1.0 );
}`;

// What stands still, swept along. On a car it goes on with what is beside it.
// First a short way, which leaves in a how much of that was not a car.
const SWEEP = /* glsl */`
uniform sampler2D tSoft, tMarks;
uniform vec4 uPan;
varying vec2 vUv;
void main() {
	vec2 way = ( uPan.xy + ( vUv - 0.5 ) * uPan.z ) / ${SWEPT.toFixed(1)}, texel = 1.0 / vec2( textureSize( tSoft, 0 ) ); vec4 sum = vec4( 0.0 );
	for ( int i = 0; i < ${SWEPT}; i ++ ) {
		vec2 at = vUv + way * ( ( float( i ) + 0.5 ) / ${SWEPT.toFixed(1)} - 0.5 ) + texel * vec2( ( i & 2 ) == 0 ? 0.5 : - 0.5, ( i & 1 ) == 0 ? 0.5 : - 0.5 );
		vec2 mark = texture2D( tMarks, at ).rg; sum += vec4( texture2D( tSoft, at ).rgb, 1.0 ) * ( 1.0 - max( mark.r, mark.g ) );
	}
	gl_FragColor = sum / ${SWEPT.toFixed(1)};
}`;
const SWEEP_ON = /* glsl */`
uniform sampler2D tSoft, tTaken;
uniform vec4 uPan;
varying vec2 vUv;
void main() {
	vec2 way = uPan.xy + ( vUv - 0.5 ) * uPan.z; vec4 sum = vec4( 0.0 );
	for ( int i = 0; i < ${SWEPT}; i ++ ) sum += texture2D( tTaken, vUv + way * ( ( float( i ) + 0.5 ) / ${SWEPT.toFixed(1)} - 0.5 ) );
	gl_FragColor = vec4( sum.a > 0.02 ? sum.rgb / sum.a : texture2D( tSoft, vUv ).rgb, 1.0 );
}`;

/**
 * Lays the soft picture, and the swept one, over the sharp one: for the final
 * pass, which is GLSL ES 1.0. leftSharp() says how much of the sharp picture is
 * left at a spot, and puts what the rest of it is made of in lensRest.
 * lifted() is how much light, with the air's own (`air`) gone already, still
 * lies over the blacks.
 */
export const FOCUS_GLSL = /* glsl */`
${LENS_GLSL}${HELD_GLSL}
uniform sampler2D tSoft, tFront, tSwept, tMarks, tBlacks;
uniform highp sampler2D tFocusDepth;
uniform vec4 uPan;
uniform vec2 uSquare;       // half a pixel of the soft picture
vec3 lensRest = vec3( 0.0 );
float lifted( const in vec3 air ) { return 0.75 * max( dot( texture2D( tBlacks, vec2( 0.5 ) ).rgb - air, vec3( 0.2126, 0.7152, 0.0722 ) ) - 0.05, 0.0 ); }
vec4 inSquare( const in sampler2D picture, const in vec2 uv ) { return 0.25 * ( texture2D( picture, uv + uSquare ) + texture2D( picture, uv - uSquare ) + texture2D( picture, uv + vec2( uSquare.x, - uSquare.y ) ) + texture2D( picture, uv + vec2( - uSquare.x, uSquare.y ) ) ); }
float leftSharp( const in vec2 uv ) {
	vec4 front = inSquare( tFront, uv ); float z = metresOff( texture2D( tFocusDepth, uv ).x ), s = softness( z ), open = max( 1.0 - front.a, 1e-3 );
	float swept = uPan.w * ( 1.0 - max( held( uv, z ), texture2D( tMarks, uv ).g ) );
	// Of what the front leaves open. Where this is itself in front, that is counted already.
	float left = 1.0 - blurred( abs( s ) ); if ( s < 0.0 ) left = min( 1.0, left / open );
	lensRest = front.rgb + ( inSquare( tSoft, uv ).rgb - front.rgb ) * ( 1.0 - left );
	if ( swept > 0.0 ) lensRest = mix( lensRest, texture2D( tSwept, uv ).rgb, swept );
	return left * open * ( 1.0 - swept );
}
`;
/** How much of a car is held sharp, whose own streak would be `own` where that of the scenery is `whole`. */
export const keepsUp = (own, whole) => 1 - THREE.MathUtils.smoothstep(own, 0.25 * whole, 0.6 * whole);
const car = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
/** Fills uCars. @param held  { position, quaternion, keeps } of each car */
export function placeCars(uCars, held, camera) {
  uCars.value.forEach((m, i) => {
    if (!held?.[i]) { m.makeTranslation(1e6, 0, 0); return; }
    m.copy(car.compose(held[i].position, held[i].quaternion, one).invert()).multiply(camera.matrixWorld);
    m.elements[15] = held[i].keeps;
  });
}
/** What it reads, all off. */
export const focusUniforms = () => ({
  uLens: { value: new THREE.Vector4(1, 2, 1, 0) }, uPan: { value: new THREE.Vector4() }, uSquare: { value: new THREE.Vector2() }, uView: { value: new THREE.Vector2(1, 1) }, uUp: { value: new THREE.Vector4() },
  uCars: { value: Array.from({ length: MOST_CARS }, () => new THREE.Matrix4()) },
  tSoft: { value: null }, tFront: { value: null }, tSwept: { value: null }, tMarks: { value: null }, tBlacks: { value: null }, tFocusDepth: { value: null },
});

export class LongLens {
  /**
   * @param uniforms  the final pass's own (focusUniforms), which this keeps up to date
   * @param mist      and what it knows of the spray
   */
  constructor(uniforms, mist) {
    const target = (options) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...options });
    const make = (fragmentShader, own = {}) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: { ...uniforms, ...own }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.uniforms = uniforms;
    this.taken = target(); this.front = target(); this.soft = target(); this.swept = target(); this.nearby = target(); this.marks = target({ type: THREE.UnsignedByteType, format: THREE.RGFormat }); this.blacks = target();
    this.mist = mist; this.take = make(TAKE, { ...mist, tScene: { value: null } });
    this.set = make(BLACKS, { tTaken: { value: this.taken.texture }, uSettle: { value: 1 } }); this.set.blending = THREE.NormalBlending; this.set.transparent = true;
    const tNearby = { value: this.nearby.texture };
    this.near = make(NEARBY, { tTaken: { value: this.taken.texture } });
    this.before = make(FRONT, { tTaken: { value: this.taken.texture }, tNearby });
    this.spread = make(SPREAD, { tTaken: { value: this.taken.texture }, tNearby, uReach: { value: 1 } });
    this.mark = make(MARK, { tNearby });
    uniforms.tMarks.value = this.marks.texture; uniforms.tFront.value = this.front.texture; uniforms.tBlacks.value = this.blacks.texture;
    this.sweep = make(SWEEP, { tSoft: { value: this.soft.texture }, tMarks: { value: this.marks.texture } });
    this.sweepOn = make(SWEEP_ON, { tSoft: { value: this.soft.texture }, tTaken: { value: this.taken.texture } });
    this.quad = new FullScreenQuad();
    this.width = this.height = 1;
  }

  setSize(width, height) {
    this.width = width; this.height = height;
    const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2));
    for (const t of [this.taken, this.front, this.soft, this.swept, this.marks]) t.setSize(w, h);
    this.nearby.setSize(Math.ceil(w / TILE), Math.ceil(h / TILE));
    this.uniforms.uSquare.value.set(0.5 / w, 0.5 / h);
  }

  /**
   * Works out the soft picture and the swept one.
   * @param focus  metres from the camera
   * @param pan    what uPan holds, for this frame: { x, y, z }
   * @param cars   where the cars are: { position, quaternion, keeps } each
   */
  render(renderer, camera, focus, from, pan, cars) {
    const { uLens, uPan, uView, uUp, uCars, tSoft, tSwept, tFocusDepth } = this.uniforms, W = camera.matrixWorld.elements;
    uLens.value.w = 0;
    if (!(focus > 0) || !from.depthTexture) return;
    // Focal length in widths of the picture, and from it the spread of a far point.
    const P = camera.projectionMatrix.elements, wide = spreadOf(camera, focus) * this.width;
    let swept = 0;
    if (pan && cars?.length) {
      const far = Math.hypot(pan.x, pan.y), k = far > FURTHEST ? FURTHEST / far : 1;
      swept = THREE.MathUtils.smoothstep(Math.hypot(pan.x * k * this.width, pan.y * k * this.height) + 0.3 * Math.abs(pan.z) * this.width, 0.8, 2.4);
      uPan.value.set(pan.x * k, pan.y * k, pan.z * k, swept);
    } else uPan.value.set(0, 0, 0, 0);
    if (wide < 0.4 && !swept) return;
    uLens.value.set(camera.near, camera.far, focus, Math.max(wide, 0.01));
    this.take.uniforms.tScene.value = from.texture; tFocusDepth.value = from.depthTexture;
    this.spread.uniforms.uReach.value = Math.max(1, 0.7 * wide);
    const draw = (material, into) => { renderer.setRenderTarget(into); this.quad.material = material; this.quad.render(renderer); };
    draw(this.take, this.taken);
    if (this.mist.uMist.value > 0.5) {
      const auto = renderer.autoClear; renderer.autoClear = false;       // what is there already counts
      this.set.uniforms.uSettle.value = camera.userData.settle ?? 1; draw(this.set, this.blacks); renderer.autoClear = auto;
    }
    draw(this.near, this.nearby); draw(this.before, this.front); draw(this.spread, this.soft);
    tSoft.value = tSwept.value = this.soft.texture;
    uView.value.set(1 / P[0], 1 / P[5]); uUp.value.set(W[1], W[5], W[9], W[13]);
    placeCars(uCars, cars, camera);
    draw(this.mark, this.marks);
    if (!swept) return;
    draw(this.sweep, this.taken); draw(this.sweepOn, this.swept);
    tSwept.value = this.swept.texture;
  }

  dispose() { for (const t of [this.taken, this.front, this.before, this.soft, this.swept, this.nearby, this.marks, this.blacks, this.set, this.take, this.near, this.spread, this.mark, this.sweep, this.sweepOn, this.quad]) t.dispose(); }
}
