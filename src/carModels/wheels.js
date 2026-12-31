import * as THREE from 'three';
import { clamp01, mix } from './clay.js';
import { FINISH, Kit } from './kit.js';
import { CAR_ORDER, wet } from '../rain/shared.js';
import { forest } from '../scenery/forest/crownLight.js';
import { OPEN } from '../shutter.js';

/**
 * Wheels: tyre, rim, disc and caliper in one draw.
 *
 * A wheel's group turns about its local x. Two of its parts must not turn with
 * it: the caliper, and the smear the spokes become at speed. Corners marked
 * `still` are turned back upright in the vertex shader, which can tell how far
 * the wheel has turned from its matrix.
 *
 * At walking pace the spokes are modelled. Above it a second geometry has a
 * smooth dish in their place, and every pixel of that works out what share of
 * the time a spoke stood there while the shutter was open. For the rest one
 * looks through, to the disc and the caliper at their own depth. The light
 * stays where it is however fast the wheel turns, so a smeared wheel still
 * glints at its sides and its disc still shows a bright streak.
 */
const RADIUS = 0.36, HALF = 0.14, BEAD = 0.243;    // m: the tyre's radius and half width are the physics wheel's
const ROUND = 44;

const SIDE = [[0.3585, 0.095], [0.3548, 0.111], [0.3480, 0.1235], [0.3375, 0.1325], [0.3235, 0.1382], [0.3080, HALF], [0.2915, 0.1388], [0.2750, 0.1345], [0.2600, 0.1262], [0.2490, 0.1150], [BEAD, 0.1050]];
const TREAD = [[0.3585, 0.095], [RADIUS, 0.045], [RADIUS, -0.045], [0.3585, -0.095]];

// ---------- Rubber ----------
const WIDE = 1024, TALL = 640, BAND = 160, PAD = 5;
const at = (x, y) => [x / WIDE, 1 - y / TALL], WHITE = at(900, 560);
const ROW = { side: 0, slick: BAND, wet: BAND * 2 }, MEAN = { side: 128, slick: 384 };

function drawRubber(words, ink, stripe, size) {
  const canvas = document.createElement('canvas'); canvas.width = WIDE; canvas.height = TALL;
  const g = canvas.getContext('2d');
  let s = 91; const rand = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, WIDE, TALL);
  // Sidewall, bead at the bottom: rings from the mould, a scuffed shoulder, the maker's name twice round.
  g.fillStyle = '#29292a'; g.fillRect(0, 0, WIDE, BAND);
  const scuff = g.createLinearGradient(0, 0, 0, 46); scuff.addColorStop(0, '#454341'); scuff.addColorStop(1, 'rgba(41,41,42,0)'); g.fillStyle = scuff; g.fillRect(0, 0, WIDE, 46);
  for (const [y, h, c] of [[34, 2, '#1b1b1c'], [37, 1, '#3a3a3b'], [118, 2, '#1a1a1b'], [121, 1, '#38383a'], [134, 3, '#1c1c1d'], [150, 10, '#1a1a1b']]) { g.fillStyle = c; g.fillRect(0, y, WIDE, h); }
  if (stripe) { g.fillStyle = stripe; g.fillRect(0, 110, WIDE, 9); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 62px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif'; g.fillStyle = ink; g.fillText(words, 270, 77);
  g.font = '700 23px Arial, "Liberation Sans", sans-serif'; g.fillStyle = '#8b8b88'; g.fillText(size, 660, 66); g.fillText('COMPETITION', 660, 94);
  g.beginPath(); g.moveTo(860, 60); g.lineTo(890, 77); g.lineTo(860, 94); g.fill();
  // Slick tread: scrubbed, streaked along the way it rolls.
  g.fillStyle = '#343231'; g.fillRect(0, ROW.slick, WIDE, BAND);
  for (let i = 0; i < 900; i++) { const y = ROW.slick + rand() * BAND, l = 30 + rand() * 260, k = rand(); g.fillStyle = k < 0.5 ? `rgba(20,20,21,${(0.12 + k * 0.4).toFixed(2)})` : `rgba(92,86,80,${(0.05 + (k - 0.5) * 0.3).toFixed(2)})`; const x = rand() * WIDE; g.fillRect(x, y, l, 1 + rand() * 1.6); g.fillRect(x - WIDE, y, l, 1); }
  // Rain tread: blocks between channels that throw the water out to the sides.
  g.fillStyle = '#2c2b2b'; g.fillRect(0, ROW.wet, WIDE, BAND);
  g.fillStyle = '#080809'; for (const y of [44, 80, 116]) g.fillRect(0, ROW.wet + y - 5, WIDE, 10);
  g.strokeStyle = '#080809'; g.lineWidth = 9;
  for (let x = -64; x < WIDE + 64; x += 64) for (const k of [1, -1]) { g.beginPath(); g.moveTo(x + (k > 0 ? 0 : 32), ROW.wet + 80); g.quadraticCurveTo(x + 28, ROW.wet + 80 + k * 40, x + 52, ROW.wet + 80 + k * 82); g.stroke(); }
  // What a turning tyre shows: every row averaged along its length.
  const thin = document.createElement('canvas'); thin.width = 1; thin.height = BAND * 3;
  const t = thin.getContext('2d'), rows = g.getImageData(0, 0, WIDE, BAND * 3), out = t.createImageData(1, BAND * 3);
  for (let y = 0; y < BAND * 3; y++) {
    const sum = [0, 0, 0];
    for (let x = 0; x < WIDE; x += 4) for (let k = 0; k < 3; k++) sum[k] += (rows.data[(y * WIDE + x) * 4 + k] ?? 0) ** 2.2;
    for (let k = 0; k < 3; k++) out.data[y * 4 + k] = (sum[k] / (WIDE / 4)) ** (1 / 2.2) * (y < BAND ? 0.86 : 1);
    out.data[y * 4 + 3] = 255;
  }
  t.putImageData(out, 0, 0);
  g.drawImage(thin, 0, 0, 1, BAND, MEAN.side - 128, BAND * 3, 256, BAND); g.drawImage(thin, 0, BAND, 1, BAND, MEAN.slick - 128, BAND * 3, 256, BAND);
  g.fillStyle = '#ffffff'; g.fillRect(768, BAND * 3, 256, BAND);
  const texture = new THREE.CanvasTexture(canvas);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 4, name: `tyre-${words}` });
  return texture;
}

const BOW = 1.55;
const TURNS = 0, STILL = 1, DISH = 2, FLANK = 3;       // what a corner belongs to
const R0 = 0.050, R1 = 0.226;                          // m: where the spokes start and end
const [GRIP0, GRIP1] = [Math.PI * 0.68, Math.PI * 1.02]; // where round the disc the caliper sits

const SMEAR = /* glsl */`
uniform vec4 uBlades;      // how many, how far each pair forks, crosses, or one sweeps
uniform vec4 uBlade;       // width at the hub and at the rim, height of the hub, how the dish bows
uniform vec4 uRim;         // colour and metalness
uniform vec3 uGrip, uSunWorld;
uniform float uArc;        // radians turned while the shutter is open
varying vec4 vPlace;       // where on the wheel, standing upright, and what it belongs to
varying vec4 vFrom;        // the eye there, and how far the wheel has turned
varying mat3 vUpright;
float seenThrough = 0.0;
// The share of a window w wide round a that strips d wide take up, one every per.
float strips( const in float a, const in float w, const in float d, const in float per ) {
	float lo = a - 0.5 * w + 0.5 * d, hi = lo + w, k0 = floor( lo / per ), k1 = floor( hi / per );
	return clamp( ( ( k1 - k0 ) * d + min( hi - k1 * per, d ) - min( lo - k0 * per, d ) ) / w, 0.0, 1.0 );
}
float blades( const in float r, const in float a, const in float w, const in float side ) {
	float t = clamp( ( r - ${R0.toFixed(3)} ) / ${(R1 - R0).toFixed(3)}, 0.0, 1.0 ), per = 6.2831853 / uBlades.x, d = min( mix( uBlade.x, uBlade.y, t ) / r, per );
	float lean = uBlades.y > 0.0 ? uBlades.y * ( 0.25 + 1.75 * pow( t, 1.4 ) ) : uBlades.z > 0.0 ? 0.1 + uBlades.z * 2.1 * t : 0.0;
	if ( lean > 0.0 ) return 1.0 - ( 1.0 - strips( a - lean, w, d, per ) ) * ( 1.0 - strips( a + lean, w, d, per ) );
	return strips( a - uBlades.w * t * t * side, w, d, per );
}
`;

/** One to a wheel, all with the same program, since each has its own speed. */
function wheelMaterial(map, style) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 0.34 }), { rim, caliper } = style;
  const own = m.userData.uniforms = {
    uArc: { value: 0 }, uBlades: { value: new THREE.Vector4(style.spokes, style.fork ?? 0, style.cross ?? 0, style.sweep ?? 0) },
    uBlade: { value: new THREE.Vector4(...style.width, style.hub, style.bow ?? BOW) }, uRim: { value: new THREE.Vector4(...rim.color, rim.surface[1]) }, uGrip: { value: new THREE.Vector3(...caliper.color) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own, { uWet: wet.uWet, uSunWorld: forest.uSunWorld });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surface; varying vec3 vSurface; varying vec4 vPlace, vFrom; varying mat3 vUpright; uniform float uWet;')
      .replace('#include <uv_vertex>', /* glsl */`#include <uv_vertex>
	// Rain tyres are the next strip down.
	vMapUv.y -= uWet * ${(BAND / TALL).toFixed(5)} * step( vMapUv.y, ${(1 - ROW.slick / TALL).toFixed(5)} ) * step( ${(1 - (ROW.slick + BAND) / TALL).toFixed(5)}, vMapUv.y );`)
      .replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
	// The way back upright, in the plane the wheel turns in.
	vec3 axle = modelMatrix[ 0 ].xyz, upright = normalize( vec3( 0.0, 1.0, 0.0 ) - axle * axle.y );
	vec2 turned = vec2( dot( modelMatrix[ 1 ].xyz, upright ), dot( modelMatrix[ 2 ].xyz, upright ) ), back = surface.z > 0.5 && surface.z < 2.5 ? turned : vec2( 1.0, 0.0 );
	objectNormal.yz = vec2( back.x * objectNormal.y - back.y * objectNormal.z, back.y * objectNormal.y + back.x * objectNormal.z );`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	transformed.yz = vec2( back.x * position.y - back.y * position.z, back.y * position.y + back.x * position.z );
	vSurface = vec3( surface.xy, length( position.yz ) );
	vUpright = mat3( axle, upright, cross( axle, upright ) );
	vPlace = vec4( position, surface.z ); vFrom = vec4( ( cameraPosition - modelMatrix[ 3 ].xyz ) * vUpright, atan( turned.y, turned.x ) );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSurface; uniform float uWet;\n${SMEAR}`)
      .replace('#include <map_fragment>', /* glsl */`
	vec3 through = vec3( 1.0, 0.0, 0.0 ); float metal = vSurface.y, dull = vSurface.x;
	if ( vPlace.w < 1.5 ) {
		#include <map_fragment>
	} else if ( vPlace.w > 2.5 ) {
		// The maker's name, drawn out along the way it goes until it is a ring.
		vec4 mean = texture2D( map, vec2( ${(MEAN.side / WIDE).toFixed(4)}, vMapUv.y - ${(BAND * 3 / TALL).toFixed(5)} ) ), drawn = vec4( 0.0 );
		float whole = smoothstep( 0.18, 0.62, uArc );
		if ( whole < 1.0 ) for ( int i = 0; i < 8; i ++ ) drawn += 0.125 * texture2D( map, vec2( vMapUv.x + ( float( i ) - 3.5 ) * uArc * 0.0398, vMapUv.y ) );
		diffuseColor *= mix( drawn, mean, whole );
	} else {
		// ---- the smear ----
		float side = sign( vPlace.x ), r = length( vPlace.yz ), a = atan( vPlace.z, vPlace.y ) + vFrom.w;
		vec3 look = normalize( vFrom.xyz - vPlace.xyz );
		float cover = blades( r, a, max( uArc, 1.5 * length( vec2( dFdx( r ), dFdy( r ) ) ) / r ), side ), into = max( look.x * side, 0.12 );
		// Past the spokes, in to where the disc is.
		vec2 q = vPlace.yz - look.yz * ( vPlace.x * side / into ), g = vPlace.yz - look.yz * ( ( vPlace.x * side - 0.036 ) / into );
		float qr = length( q ), gr = length( g ), edge = 1.5 * length( vec2( dFdx( qr ), dFdy( qr ) ) ) + 1e-4;
		float disc = smoothstep( 0.112 - edge, 0.112 + edge, qr ) * ( 1.0 - smoothstep( 0.186 - edge, 0.186 + edge, qr ) );
		// The barrel is black, but its lower side faces up.
		vec3 deep = vec3( 0.010 ) + 0.030 * smoothstep( 0.190, 0.215, qr ) * smoothstep( 0.0, - 0.2, q.x );
		vec3 behind = mix( deep, vec3( 0.120, 0.115, 0.108 ) * ( 0.88 + 0.12 * sin( qr * 420.0 ) ), disc );
		// The caliper grips it at the back, nearer than the disc.
		float round = abs( atan( g.y, g.x ) - ${(Math.PI / 2 - (GRIP0 + GRIP1) / 2).toFixed(4)} ), held = ( 1.0 - smoothstep( ${((GRIP1 - GRIP0) / 2 - 0.06).toFixed(4)}, ${((GRIP1 - GRIP0) / 2 + 0.02).toFixed(4)}, round ) ) * smoothstep( 0.136, 0.142, gr ) * ( 1.0 - smoothstep( 0.203, 0.209, gr ) );
		behind = mix( behind, uGrip * ( 0.42 + 0.5 * smoothstep( 0.150, 0.200, gr ) ), held );
		disc *= 1.0 - held;
		diffuseColor.rgb = mix( behind, uRim.rgb * ( 0.58 + 0.16 * cover ), cover );
		metal = mix( 0.85 * disc, uRim.a, cover ); dull = mix( mix( 0.55, 0.46, disc ), 0.44, cover );
		// Of the bevels passing by, the ones that lean up take the light: at the
		// two sides of the wheel. The disc is brushed round and round, so along
		// one line across it some groove always sends the sun this way.
		vec2 on = vPlace.yz / r, over = q / max( qr, 1e-3 );
		vec3 bevel = vec3( 0.0, on.y * on.y, - on.x * on.y ) * 0.62, halfway = normalize( normalize( uSunWorld * vUpright ) + look );
		float groove = clamp( dot( halfway.yz, over ) / max( halfway.x * side, 0.2 ), - 0.75, 0.75 );
		seenThrough = 1.0 - cover;
		through = mix( vec3( side, over * groove * disc ), vec3( side, 0.0, 0.0 ) + bevel, cover );
	}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dull * ( 1.0 - 0.5 * uWet );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
	if ( abs( vPlace.w - 2.0 ) < 0.5 ) normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( vUpright * through, 0.0 ) ).xyz ), 0.45 + 0.55 * seenThrough ) );`)
      // Inside the arch and the barrel little sky gets in.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat open = mix( 0.45, 0.85, smoothstep( 0.16, 0.24, vSurface.z ) ) * ( 1.0 - 0.35 * seenThrough );\nreflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directSpecular *= 1.0 - 0.8 * uWet;');
    // The map is read inside an if, so its include has to be opened first.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment);
  };
  m.customProgramCacheKey = () => 'car-wheel';
  return m;
}

// ---------- Metal ----------
const M = FINISH;
const paintOf = (hex, rough, metal) => ({ color: new THREE.Color(hex).toArray(), surface: [rough, metal] });
const STYLES = {
  gt: { rim: paintOf(0xd9dbdd, 0.34, 0.55), lip: M.alloy, spokes: 5, fork: 0.105, width: [0.040, 0.030], hub: 0.020, caliper: M.yellow, lock: M.red, ink: '#e9e7de', size: '300 / 680 R18' },
  rally: { rim: paintOf(0xe9e9e6, 0.45, 0.05), lip: paintOf(0xe9e9e6, 0.4, 0.05), spokes: 8, width: [0.046, 0.058], hub: 0.052, caliper: M.red, ink: '#e8c21e', size: '205 / 65 R15' },
  muscle: { rim: paintOf(0x5b5e62, 0.38, 0.85), lip: M.chrome, spokes: 5, width: [0.070, 0.112], hub: 0.050, bow: 1.2, caliper: M.dark, ink: '#efece2', size: 'G70 - 15' },
  speedster: { rim: paintOf(0xb9b7b0, 0.34, 0.8), lip: M.alloy, spokes: 8, width: [0.050, 0.042], hub: 0.050, bow: 1.2, caliper: M.dark, lock: M.steel, ink: '#d9d6cb', size: '6.00 - 16' },
  supercar: { rim: paintOf(0x34363a, 0.32, 0.9), lip: paintOf(0x7d8186, 0.25, 1), spokes: 10, sweep: 0.20, width: [0.026, 0.030], hub: 0.018, caliper: M.gold, lock: M.gold, ink: '#c9c9c6', size: '325 / 30 R21' },
  openWheel: { rim: paintOf(0x2a2c30, 0.38, 0.8), lip: paintOf(0x55585d, 0.3, 0.9), spokes: 7, fork: 0.07, width: [0.026, 0.020], hub: 0.030, caliper: M.dark, lock: M.red, ink: '#f0c419', stripe: '#d8ae1c', size: '305 / 720 - 18' },
  touring: { rim: paintOf(0xc4c7cb, 0.32, 0.75), lip: M.alloy, spokes: 6, width: [0.058, 0.090], hub: 0.034, bow: 1.3, caliper: M.dark, lock: M.steel, ink: '#e9e7de', size: '235 / 610 - 17' },
  prototype: { rim: paintOf(0x1d1f23, 0.36, 0.7), lip: paintOf(0x2fb9d8, 0.35, 0.3), spokes: 6, fork: 0.085, width: [0.030, 0.022], hub: 0.022, caliper: M.dark, lock: M.red, ink: '#e9e7de' },
  flatsix: { rim: paintOf(0xb4b2ab, 0.30, 0.85), lip: M.chrome, spokes: 5, width: [0.082, 0.100], hub: 0.060, bow: 1.15, caliper: M.dark, ink: '#efece2', size: '245 / 575 - 15' },
  drift: { rim: paintOf(0xe8e8ea, 0.36, 0.1), lip: M.alloy, spokes: 6, width: [0.040, 0.050], hub: 0.016, bow: 1.9, caliper: M.yellow, ink: '#ff5fa8', size: '265 / 35 R18' },
};

class WheelKit extends Kit {
  constructor() { super({ color: 3, surface: 3, uv: 2 }, { swells: false }); this.part = TURNS; }
  corner(p, n, look) { return super.corner(p, n, { color: look.color, surface: [look.surface[0], look.surface[1], this.part], uv: look.uv ?? WHITE }); }

  /** Turn a [radius, x] line about the axle. `look(k, j, a)`: share of the way round, point of the line, angle. */
  lathe(line, look, { sides = ROUND } = {}) {
    const start = this.count, m = line.length;
    const normals = line.map(([r, x], j) => { const a = line[Math.max(j - 1, 0)], b = line[Math.min(j + 1, m - 1)], n = [a[1] - b[1], b[0] - a[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l]; });
    const outward = line[0][0] * normals[0][0] >= 0 ? 1 : -1;
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      line.forEach(([r, x], j) => this.corner([x, c * r, s * r], [normals[j][1] * outward, c * normals[j][0] * outward, s * normals[j][0] * outward], typeof look === 'function' ? look(i / sides, j, a) : look));
    }
    for (let i = 0; i < sides; i++) for (let j = 0; j < m - 1; j++) {
      const a = start + i * m + j, b = a + 1, c = a + m, d = c + 1;
      const [r0, x0] = line[j], [r1, x1] = line[j + 1], n = normals[j];
      // Wound to agree with the normals.
      if ((x1 - x0) * n[0] * outward - (r1 - r0) * n[1] * outward < 0) this.index.push(a, b, c, b, d, c); else this.index.push(a, c, b, b, c, d);
    }
    return this;
  }

  /** A spoke along a line of { at: [x, y, z] on its crest, across: unit vector, half: width }, with bevelled edges. */
  blade(stations, thick, look) {
    const bevel = 0.24, section = [[-1, -1], [-1, -bevel], [-0.72, 0], [0.72, 0], [1, -bevel], [1, -1]];
    const spot = ({ at: p, across, half, side }, [u, d]) => [p[0] + d * thick * side, p[1] + across[1] * u * half, p[2] + across[2] * u * half];
    for (let j = 0; j < section.length - 1; j++) this.band(stations.map((s) => [spot(s, section[j]), spot(s, section[j + 1])]), look);
    return this;
  }
}

const face = (style, t) => mix(style.hub, 0.088, clamp01(t) ** (style.bow ?? BOW));   // how far out the spokes stand, hub to rim

function spokes(k, style, side) {
  const { spokes: n, width, fork = 0, cross = 0, sweep = 0, rim } = style;
  const one = (angle, lean, w) => k.blade(Array.from({ length: 6 }, (_, i) => {
    const t = i / 5, r = mix(R0, R1, t), a = angle + lean(t), c = Math.cos(a), s = Math.sin(a);
    return { at: [face(style, t) * side, c * r, s * r], across: [0, -s, c], half: mix(width[0], width[1], t) * w / 2, side };
  }), 0.024, rim);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    if (fork) for (const f of [1, -1]) one(a, (t) => f * fork * (0.25 + 1.75 * t ** 1.4), 1);
    else if (cross) for (const f of [1, -1]) one(a + f * 0.1, (t) => f * cross * 2.1 * t, 1);
    else one(a, (t) => sweep * t * t * side, 1);
  }
}

function build(style, side, fast) {
  const k = new WheelKit();
  const y = (row, share) => (row + PAD + share * (BAND - PAD * 2));
  // Tyre. Lettering reads from outside on both flanks of the car.
  const flank = (line, s, detail) => k.lathe(line.map(([r, x]) => [r, x * s]), (u, j) => {
    const down = (0.3585 - line[j][0]) / (0.3585 - BEAD);
    return { color: [1, 1, 1], surface: [0.74, 0], uv: detail ? [-u * 2 * s, 1 - y(ROW.side, down) / TALL] : at(MEAN.side, y(BAND * 3, down)) };
  });
  if (fast) k.part = FLANK;
  flank(SIDE, side, true); k.part = TURNS; flank(SIDE.filter((_, i) => i % 5 === 0), -side, false);
  k.lathe(TREAD, (u, j) => { const share = j / (TREAD.length - 1); return { color: [1, 1, 1], surface: [0.80, 0], uv: fast ? at(MEAN.slick, y(BAND * 3, share)) : [u * 4, 1 - y(ROW.slick, share) / TALL] }; });
  // Rim: flange, step and barrel.
  k.lathe([[0.2445, 0.1000], [0.2475, 0.1060], [0.2465, 0.1115], [0.2425, 0.1135], [0.2385, 0.1115], [0.2362, 0.1040], [0.2345, 0.0920]].map(([r, x]) => [r, x * side]), style.lip);
  k.lathe([[0.2345, 0.0920], [0.2290, 0.0860], [0.2255, 0.0700]].map(([r, x]) => [r, x * side]), style.rim, { sides: 40 });
  k.lathe([[0.2255, 0.0700], [0.2180, 0.0300], [0.2180, -0.1100]].map(([r, x]) => [r, x * side]), M.black, { sides: 32 });
  k.lathe([[0.2180, -0.030], [0.02, -0.030]].map(([r, x]) => [r, x * side]), M.hole, { sides: 24 });
  // Disc and its hat.
  k.lathe([[0.186, 0.012], [0.182, 0.018], [0.112, 0.018]].map(([r, x]) => [r, (x - 0.018) * side]), (u, j) => ({ color: j ? [0.17, 0.165, 0.16] : [0.05, 0.05, 0.05], surface: [0.46, 0.85] }), { sides: 32 });
  k.lathe([[0.112, 0.006], [0.050, 0.012]].map(([r, x]) => [r, x * side]), M.dark, { sides: 20 });
  if (!fast) {
    // Caliper, gripping the disc at the back.
    k.part = STILL;
    const arc = [...Array.from({ length: 7 }, (_, i) => [0.208, mix(GRIP0, GRIP1, i / 6)]), ...Array.from({ length: 5 }, (_, i) => [0.138, mix(GRIP1 - 0.05, GRIP0 + 0.05, i / 4)])];
    k.plate(arc.map(([r, a]) => [Math.sin(a) * r, Math.cos(a) * r]), 0.052, (u, v, w) => [(0.004 + w) * side, u, v], style.caliper);
    k.part = TURNS;
    spokes(k, style, side);
  } else {
    k.part = DISH;
    k.lathe(Array.from({ length: 7 }, (_, i) => { const t = 1 - i / 6; return [mix(R0, R1, t), face(style, t) * side]; }), { color: [1, 1, 1], surface: style.rim.surface }, { sides: 40 });
    k.part = TURNS;
  }
  // Hub.
  const x = style.hub;
  k.lathe([[0.066, x - 0.02], [0.064, x + 0.004], [0.056, x + 0.010], [0.0, x + 0.010]].map(([r, h]) => [r, h * side]), style.rim, { sides: 20 });
  if (style.lock) {
    k.lathe([[0.036, x + 0.008], [0.036, x + 0.030], [0.031, x + 0.036], [0.018, x + 0.036], [0.016, x + 0.022], [0, x + 0.022]].map(([r, h]) => [r, h * side]), style.lock, { sides: 12 });
  } else {
    k.lathe([[0.026, x + 0.009], [0.024, x + 0.018], [0, x + 0.020]].map(([r, h]) => [r, h * side]), M.dark, { sides: 14 });
    if (!fast) for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * Math.PI * 2; k.rod(0.0085, 0.02, M.chrome, { at: [(x + 0.016) * side, Math.cos(a) * 0.043, Math.sin(a) * 0.043], turn: [0, 0, Math.PI / 2] }, 6); }
  }
  return k.geometry();
}

const made = new Map();
/** One wheel. `side` is 1 on the car's left and -1 on its right. `userData.turn(rate)` takes how fast it spins, rad/s. */
export function buildWheel(key = 'gt', side = 1) {
  const id = `${key}${side}`, style = STYLES[key] ?? STYLES.gt;
  if (!made.has(id)) {
    if (!made.has(key)) made.set(key, drawRubber('VELOCE', style.ink, style.stripe, style.size ?? '310 / 710 R18'));
    made.set(id, { slow: build(style, side, false), fast: build(style, side, true) });
  }
  const { slow, fast } = made.get(id), material = wheelMaterial(made.get(key), style), wheel = new THREE.Group();
  const parts = [slow, fast].map((geometry) => { const m = new THREE.Mesh(geometry, material); m.receiveShadow = true; m.renderOrder = CAR_ORDER; wheel.add(m); return m; });
  parts[1].visible = false;
  // From where a spoke smears over a sixth of the gap to the next.
  const limit = Math.PI * 2 / (style.spokes * (style.fork || style.cross ? 2 : 1)) / 6 / OPEN;
  wheel.userData.turn = (rate) => {
    material.userData.uniforms.uArc.value = Math.max(1e-3, rate * OPEN);
    const smear = parts[1].visible ? rate > limit * 0.8 : rate > limit; parts[0].visible = !smear; parts[1].visible = smear;
  };
  wheel.userData.dispose = () => material.dispose();
  return wheel;
}
