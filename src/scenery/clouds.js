/**
 * The clouds of a dry day, painted once into a picture of the whole sky.
 *
 * A layer of cumulus is marched through on the GPU the way a renderer for film
 * would do it: lumps of vapour with flat bases at one height, lit by a sun that
 * has to get through the cloud to reach the far side of it, fading into the haze
 * with distance. That is far too slow to do every frame and does not need doing
 * twice, for nobody at a race sees the clouds move. The sky dome (sky.js) then
 * reads the picture with a single lookup.
 *
 * The picture runs once round the horizon across and from the horizon to
 * overhead up, stretched toward the horizon where the clouds crowd together.
 */
import * as THREE from 'three';
import { SUN_DIR } from '../sun.js';
import { brush, canvasFor, paint, SKY_BLUR_GLSL, SKY_PICTURE } from './paint.js';
import { makeRandom } from './rng.js';

/** Where a direction falls in the picture, and how its colours are packed. */
export const CLOUD_LOOKUP_GLSL = /* glsl */`${SKY_BLUR_GLSL}
vec4 cloudsAt( const in sampler2D picture, const in vec3 dir, const in float wide ) {
	vec4 c = textureLod( picture, vec2( atan( dir.x, dir.z ) * 0.15915494, sqrt( max( dir.y, 0.0 ) ) ), skyBlur( picture, wide ) );
	return vec4( c.rgb * c.rgb * 4.0, c.a );
}
`;

/**
 * Per circuit. Heights and lengths in metres.
 *   base, tall  the height the cumulus forms at and how far it can rise
 *   cover       how much of the sky it fills: 0.1 a few, 0.3 scattered, 0.6 broken
 *   size        breadth of the clouds, 1 is about two kilometres
 *   cirrus      strength of the high streaks
 *   haze        how far off the clouds are half lost in the haze
 */
export const CLOUDS = {
  gp: { seed: 8, base: 1150, tall: 850, cover: 0.28, size: 0.72, cirrus: 0.45, wind: 0.6, haze: 14000 },
  sprint: { seed: 11, base: 1400, tall: 600, cover: 0.14, size: 0.9, cirrus: 0.9, wind: 1.9, haze: 13000 },
  toronto: { seed: 41, base: 1500, tall: 420, cover: 0.16, size: 0.6, cirrus: 0.75, wind: 3.4, haze: 14000 },
  zee: { seed: 31, base: 900, tall: 520, cover: 0.26, size: 0.9, cirrus: 0.5, wind: 1.3, haze: 11000 },
  brands: { seed: 23, base: 1050, tall: 500, cover: 0.2, size: 0.8, cirrus: 0.9, wind: 0.9, haze: 9500 },
  downtown: { seed: 17, base: 1300, tall: 600, cover: 0.2, size: 0.65, cirrus: 0.7, wind: 2.6, haze: 11000 },
  alpine: { seed: 29, base: 1700, tall: 1200, cover: 0.34, size: 0.95, cirrus: 0.3, wind: 0.2, haze: 19000 },
  dunes: { seed: 41, base: 2600, tall: 450, cover: 0.1, size: 0.7, cirrus: 1.1, wind: 1.2, haze: 15000 },
  parco: { seed: 7, base: 1200, tall: 800, cover: 0.23, size: 0.65, cirrus: 0.4, wind: 3.4, haze: 15000 },
};

const VOLUME = 64;

/**
 * Noise that tiles in three directions.
 *   r  masses: swells the size of a cloud's shoulders, with some drift in them
 *   g  billows: rounded lumps on lumps, creased where they meet
 *   b  smooth drift, for deciding where there is cloud at all
 *   a  the same as g with other lumps, half as large
 */
let volume = null;
export function cloudVolume() {
  if (volume) return volume;
  const S = VOLUME, N = S * S * S;
  // A dome over every one of a scatter of points, one to a cell: 1 at the
  // point, 0 a cell away. Each is stamped on the voxels it can reach.
  const domes = (name, n) => {
    const random = makeRandom(`cloud ${name}`), out = new Float32Array(N), c = S / n;
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + random()) * c, y = (j + random()) * c, z = (k + random()) * c, r = Math.ceil(c);
      for (let dz = -r; dz <= r; dz++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const vx = Math.floor(x) + dx, vy = Math.floor(y) + dy, vz = Math.floor(z) + dz;
        const v = 1 - ((vx + 0.5 - x) ** 2 + (vy + 0.5 - y) ** 2 + (vz + 0.5 - z) ** 2) / (c * c);
        if (v <= 0) continue;
        const o = ((((vz % S) + S) % S) * S + ((vy % S) + S) % S) * S + ((vx % S) + S) % S;
        if (v > out[o]) out[o] = v;
      }
    }
    return out;
  };
  const drift = (name, n) => {
    const random = makeRandom(`cloud ${name}`), g = new Float32Array(n * n * n * 3), out = new Float32Array(N), c = S / n;
    for (let i = 0; i < g.length; i += 3) { const a = random() * Math.PI * 2, y = random() * 2 - 1, r = Math.sqrt(1 - y * y); g[i] = Math.cos(a) * r; g[i + 1] = y; g[i + 2] = Math.sin(a) * r; }
    const at = Array.from({ length: S }, (_, v) => { const p = (v + 0.5) / c, i = Math.floor(p), f = p - i; return [i % n, (i + 1) % n, f, f * f * f * (f * (f * 6 - 15) + 10)]; });
    for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
      const [x0, x1, fx, ux] = at[x], [y0, y1, fy, uy] = at[y], [z0, z1, fz, uz] = at[z];
      const dot = (i, j, k, dx, dy, dz) => { const e = ((k * n + j) * n + i) * 3; return g[e] * dx + g[e + 1] * dy + g[e + 2] * dz; };
      const a = dot(x0, y0, z0, fx, fy, fz), b = dot(x1, y0, z0, fx - 1, fy, fz), d = dot(x0, y1, z0, fx, fy - 1, fz), e = dot(x1, y1, z0, fx - 1, fy - 1, fz);
      const p = dot(x0, y0, z1, fx, fy, fz - 1), q = dot(x1, y0, z1, fx - 1, fy, fz - 1), r = dot(x0, y1, z1, fx, fy - 1, fz - 1), s = dot(x1, y1, z1, fx - 1, fy - 1, fz - 1);
      const m = a + (b - a) * ux, t = p + (q - p) * ux;
      out[o] = (m + ((d + (e - d) * ux) - m) * uy) * (1 - uz) + (t + ((r + (s - r) * ux) - t) * uy) * uz;
    }
    return out;
  };
  const d3 = drift('e', 3), d6 = drift('f', 6), d12 = drift('g', 12);
  const c3 = domes('a', 3), c6 = domes('b', 6), c5 = domes('c', 5), c10 = domes('d', 10), c9 = domes('h', 9), c16 = domes('i', 16);
  const data = new Uint8Array(N * 4), clamp = (v) => Math.max(0, Math.min(255, v * 255));
  for (let i = 0; i < N; i++) {
    const soft = 0.5 + d3[i] * 0.62 + d6[i] * 0.34 + d12[i] * 0.17;
    data[i * 4] = clamp(soft * 0.4 + (c3[i] * 0.62 + c6[i] * 0.38) * 0.6);
    data[i * 4 + 1] = clamp(c5[i] * 0.66 + c10[i] * 0.34);
    data[i * 4 + 2] = clamp(soft);
    data[i * 4 + 3] = clamp(c9[i] * 0.62 + c16[i] * 0.38);
  }
  volume = new THREE.Data3DTexture(data, S, S, S);
  volume.format = THREE.RGBAFormat; volume.type = THREE.UnsignedByteType;
  volume.minFilter = volume.magFilter = THREE.LinearFilter;
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
  volume.unpackAlignment = 1; volume.needsUpdate = true;
  return volume;
}

// Metres to a repeat of the noise that places the clouds, and of the drift
// that gathers them here and thins them there, and how much that counts.
const FIELD = { lumps: '9000.0', wide: '43000.0', mix: '0.11' };

// The level that leaves the wanted share of the sky under cloud, whatever slice
// of the noise this seed cuts, and how steeply it rises from there.
function edgeFor({ cover, size, seed }) {
  const { data } = cloudVolume().image, S = VOLUME, wrap = (v) => ((Math.floor(v * S) % S) + S) % S, z = seed * 0.137, values = [], { sin } = Math;
  for (let j = 0; j < 80; j++) for (let i = 0; i < 80; i++) {
    const x = (i - 40) * 420, y = (j - 40) * 420, l = Number(FIELD.lumps) * size, k = 2 * Math.PI / Number(FIELD.wide), a = x * k + z * 11, b = y * k + z * 17;
    const wide = (sin(a + 1.3 * sin(b * 0.7)) + sin(b * 1.3 + 1.1 * sin(a * 0.9 + 2)) + 0.6 * sin(a * 2.1 - b * 1.7)) * 0.4;
    values.push(data[((wrap(y / l) * S + wrap(z + wide * 0.6)) * S + wrap(x / l)) * 4] / 255 + wide * Number(FIELD.mix));
  }
  values.sort((p, q) => p - q);
  const at = (f) => values[Math.floor(f * (values.length - 1))], edge = at(1 - cover);
  return new THREE.Vector2(edge, 0.8 / Math.max(0.02, at(1 - cover * 0.12) - edge));
}

const fragmentShader = /* glsl */`
precision highp float;
precision highp sampler3D;
uniform sampler3D tVolume;
uniform vec2 uSize;
uniform vec3 uSunDir, uSunLight, uSkyLight, uGroundLight;
uniform vec2 uEdge, uSunGap;
uniform float uBase, uTall, uBreadth, uCirrus, uWind, uHaze, uSeed;
layout( location = 0 ) out vec4 result;

const float EARTH = 6371000.0, SIGMA = 0.034;
#define PIXEL ( 6.2831853 / uSize.x )
// Along a ray that starts on the ground, how far to a given height.
float reach( const in float up, const in float h ) {
	float b = EARTH * up;
	return - b + sqrt( b * b + 2.0 * EARTH * h + h * h );
}
// Whether this is a cloudy part of the sky or a clear one.
float widely( const in vec2 q ) {
	vec2 a = q / ${FIELD.wide} * 6.2831853 + uSeed * vec2( 11.0, 17.0 );
	return ( sin( a.x + 1.3 * sin( a.y * 0.7 ) ) + sin( a.y * 1.3 + 1.1 * sin( a.x * 0.9 + 2.0 ) ) + 0.6 * sin( a.x * 2.1 - a.y * 1.7 ) ) * 0.4;
}
// How strongly there is cloud over a spot: 0 at the edge of one, 1 well inside.
float field( const in vec2 q, const in float wide ) {
	// The drift also moves the slice through the noise, so that no two repeats
	// of it are alike.
	float lumps = textureLod( tVolume, vec3( q.x / ( ${FIELD.lumps} * uBreadth ), uSeed + wide * 0.6, q.y / ( ${FIELD.lumps} * uBreadth ) ), 0.0 ).r;
	// The sun is out: whatever stood in front of it has moved off.
	float gap = 1.0 - smoothstep( 1100.0, 3400.0, distance( q, uSunGap ) );
	return ( lumps + wide * ${FIELD.mix} - uEdge.x ) * uEdge.y - gap * 1.6;
}
// How deep inside a cloud a point is, a unit being some two hundred metres;
// negative outside. Nearly flat below, rounded above, highest over the middle,
// and made of a few great swells. Also how far over its base the point is, in
// metres, and how strongly there is cloud over that spot.
float above, strong;
float bulk( const in vec3 p, const in float h, const in float wide ) {
	if ( h < - 0.02 || h > 1.0 ) return - 1.0;
	float f = field( p.xz, wide );
	if ( f < - 1.3 ) return - 1.0;
	float swell = textureLod( tVolume, p / ( 2100.0 * uBreadth ), 0.0 ).r;
	float d = min( f, 1.2 ) - h * ( 0.2 + 1.15 * h ) + ( swell - 0.6 ) * 1.9;
	// They all form at one height, but the underside sags in soft pouches.
	above = h * uTall; strong = f;
	if ( h < 0.45 ) above -= min( 170.0, 0.2 * uTall ) * ( 1.0 - textureLod( tVolume, vec3( p.xz / 3400.0, uSeed + 0.4 ), 0.0 ).g );
	return min( d, above / 120.0 );
}
// The vapour turns to water bit by bit on its way up, so a cloud is thin at
// its base and light comes through the rim of it.
float body( const in float above ) { return mix( 0.09, 1.0, smoothstep( 0.0, 300.0, above ) ); }
// The skin of it: lumps on the swells and lumps on those, as far as a pixel
// can show them. The crease is how far out of the folds between lumps this is.
float skin( const in vec3 p, const in float h, const in float d, const in float pixel, out float crease ) {
	float big = textureLod( tVolume, p / 1150.0, 0.0 ).g;
	float mid = textureLod( tVolume, p.zxy / 470.0 + 0.3, 0.0 ).a;
	float small = pixel < 24.0 ? textureLod( tVolume, p.yzx / 190.0, 0.0 ).a : 0.62;
	crease = ( big * 0.5 + mid * 0.32 + small * 0.18 );
	// Billows push out of the sides and top; under the base they hang as shreds.
	float low = smoothstep( 0.16, 0.0, h );
	return d + ( big - 0.66 ) * mix( 0.8, 0.5, low ) + ( ( mid - 0.62 ) * 0.42 + ( small - 0.62 ) * 0.2 ) * mix( 1.0, - 0.5, low );
}
float lobe( const in float c, const in float g ) { return ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * c, 1.5 ) * 0.25; }
float hash( const in vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }

void main() {
	vec2 at = gl_FragCoord.xy / uSize;
	float a = at.x * 6.2831853, up = at.y * at.y;
	vec3 dir = vec3( sin( a ) * sqrt( 1.0 - up * up ), up, cos( a ) * sqrt( 1.0 - up * up ) );
	float toSun = dot( dir, uSunDir );
	vec3 light = vec3( 0.0 );
	float clear = 1.0, seen = 0.0, weight = 0.0;

	float t0 = reach( up, uBase ), t1 = min( reach( up, uBase + uTall ), t0 + 30000.0 );
	float p0 = lobe( toSun, 0.78 ) * 0.42 + lobe( toSun, - 0.22 ) * 0.58, p1 = lobe( toSun, 0.4 ) * 0.5 + 0.125, p2 = lobe( toSun, 0.15 ) * 0.5 + 0.125;
	float t = t0 + min( t0 * 0.01, 60.0 ) * hash( gl_FragCoord.xy );
	for ( int i = 0; i < 160; i ++ ) {
		if ( t > t1 ) break;
		vec3 p = dir * t;
		p.y += dot( p.xz, p.xz ) / ( 2.0 * EARTH );
		float pixel = t * PIXEL, h = ( p.y - uBase ) / uTall, wide = widely( p.xz ), crease = 0.0, d = bulk( p, h, wide );
		if ( d > - 0.62 ) d = skin( p, h, d, pixel, crease );
		// The way to the skin, or through what lies under it.
		if ( d < 0.0 ) { t += max( - d * 170.0, max( pixel, 9.0 ) ); continue; }
		float over = above, heart = clamp( strong, 0.0, 1.2 ) / 1.2, grain = max( pixel, 9.0 + d * 26.0 ), thick = min( d * 5.0, 1.0 ) * SIGMA * body( over );
		// How much cloud lies between here and the sun.
		float depth = 0.0, along = 0.0, stride = 24.0;
		for ( int j = 0; j < 6; j ++ ) {
			vec3 q = p + uSunDir * ( along + stride * 0.6 );
			float qh = ( q.y - uBase ) / uTall, qd = bulk( q, qh, wide ), fold;
			if ( j < 3 ) qd = skin( q, qh, qd, pixel + float( j ) * 12.0, fold );
			// The long strides at the far end see a softer cloud, or each would
			// draw the outline of what it steps into on the near side of it.
			float soft = 0.1 + 0.07 * float( j );
			depth += smoothstep( - soft, soft + 0.1, qd ) * body( above ) * stride;
			along += stride; stride *= 1.8;
		}
		depth *= SIGMA;
		// Light scatters on inside a cloud, so its shade is never as deep as
		// what one pass through it would leave.
		float sun = exp( - depth ) * p0 * 1.5 + exp( - depth * 0.28 ) * p1 * 1.15 + exp( - depth * 0.07 ) * p2 * 0.6;
		float open = mix( mix( 1.06, 0.54, heart ) * ( 0.72 + 0.42 * crease ), 0.45 + 0.55 * smoothstep( 0.35, 0.8, crease ), smoothstep( 40.0, 320.0, over ) );
		vec3 glow = uSunLight * sun + mix( uGroundLight, uSkyLight, smoothstep( 0.0, 0.7, h ) ) * open;
		float through = exp( - thick * grain );
		light += clear * ( 1.0 - through ) * glow;
		seen += clear * ( 1.0 - through ) * t; weight += clear * ( 1.0 - through );
		clear *= through;
		if ( clear < 0.015 ) { clear = 0.0; break; }
		t += grain;
	}
	float cover = 1.0 - clear;
	// The haze between here and there shows as the sky behind it does.
	float haze = exp( - ( weight > 0.0 ? seen / weight : t0 ) * 0.693 / uHaze );
	light *= haze; cover *= haze;

	// Ice cloud, eight kilometres up, combed out by the wind.
	float tc = reach( up, 8200.0 );
	vec2 q = dir.xz * tc, along = vec2( cos( uWind ), sin( uWind ) );
	vec2 r = vec2( dot( q, along ), dot( q, vec2( - along.y, along.x ) ) );
	float bend = textureLod( tVolume, vec3( r / 61000.0, uSeed + 0.3 ), 0.0 ).b - 0.5;
	float sheet = textureLod( tVolume, vec3( r / vec2( 96000.0, 38000.0 ) + bend * 0.5, uSeed + 0.7 ), 0.0 ).b;
	float comb = textureLod( tVolume, vec3( r / vec2( 52000.0, 6100.0 ) + bend * vec2( 0.4, 1.2 ), uSeed ), 0.0 ).b;
	float hair = textureLod( tVolume, vec3( r / vec2( 17000.0, 1500.0 ) + bend * vec2( 0.6, 3.2 ), uSeed + 0.2 ), 0.0 ).b;
	float ice = smoothstep( 0.5, 0.9, sheet ) * smoothstep( 0.3, 0.8, comb * 0.65 + hair * 0.35 ) * 0.62 * uCirrus * exp( - tc / 90000.0 );
	vec3 iceLight = uSunLight * ( 0.30 + 0.8 * lobe( toSun, 0.6 ) ) + uSkyLight * 0.55;
	light += ( 1.0 - cover ) * ice * iceLight; cover += ( 1.0 - cover ) * ice;

	// Nothing hides in the last half degree, and the picture ends there.
	float low = smoothstep( 0.0, 0.02, up );
	result = vec4( sqrt( min( light * low, 4.0 ) * 0.25 ), cover * low );
}`;

/** @returns {THREE.Texture} dispose() of it frees everything */
export function paintClouds(renderer, spec, width) {
  const target = canvasFor(width, width * 3 / 16, SKY_PICTURE);
  target.texture.name = 'clouds';
  return paint(renderer, target, brush(fragmentShader, {
    tVolume: { value: cloudVolume() }, uSize: { value: new THREE.Vector2(target.width, target.height) }, uSunDir: { value: SUN_DIR },
    uSunLight: { value: new THREE.Vector3(1.0, 0.94, 0.85).multiplyScalar(1.6) }, uSkyLight: { value: new THREE.Vector3(0.36, 0.44, 0.55) }, uGroundLight: { value: new THREE.Vector3(0.33, 0.35, 0.385) },
    uBase: { value: spec.base }, uTall: { value: spec.tall }, uEdge: { value: edgeFor(spec) }, uBreadth: { value: spec.size }, uCirrus: { value: spec.cirrus },
    uSunGap: { value: new THREE.Vector2(SUN_DIR.x, SUN_DIR.z).multiplyScalar((spec.base + spec.tall * 0.4) / SUN_DIR.y) },
    uWind: { value: spec.wind }, uHaze: { value: spec.haze }, uSeed: { value: spec.seed * 0.137 },
  }), 8);
}
