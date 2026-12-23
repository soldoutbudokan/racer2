/**
 * Armco: pressed steel beams bolted to posts, both sides of the road, all the
 * way round.
 *
 * A beam is a sheet with two crests and a valley, which is what the eye knows
 * it by: bright and dark bands that swim along it as you drive past. A circuit
 * stacks two or three of them to about a metre; a mountain road makes do with
 * one, on timber.
 *
 * It is put up in bays of four metres, as the real one is. A bay is a sheet of
 * its own, so each is a little brighter or duller than the last and hangs a
 * little differently. The pressing, the bolts, the edge where one sheet laps
 * over the next and the dirt are worked out for each pixel from its place on
 * the sheet, so they are as sharp as the picture allows and fade into the right
 * grey when they get smaller than it.
 */
import * as THREE from 'three';
import { makeRandom } from './rng.js';
import { rainNoise } from '../rain/noise.js';
import { wet } from '../rain/shared.js';
import { thin } from './thin.js';

const BAY = 4;                                   // m from post to post
const BEAM = 0.312, PITCH = 0.332;               // m, how high a beam is, and from one to the next above it
const CREST = 0.070, WAVE = 0.172, DEEP = 0.078; // m up to the first crest, on to the next, and down to the valley
const RUN = 280;                                 // m of lap drawn together
const PROUD = 0.03;                              // m, how far a post stands above the top beam

const STYLES = {
  armco: { beams: 3, foot: 0.045, timber: false },
  double: { beams: 2, foot: 0.075, timber: false },
  guardrail: { beams: 1, foot: 0.45, timber: true },
};
// What the rail is painted at the way into some of the corners, bay by bay.
const PAINTS = [[[0.40, 0.022, 0.024], [0.50, 0.49, 0.47]], [[0.032, 0.085, 0.29], [0.50, 0.49, 0.47]]];

/** How far back from the crests the sheet is, y metres up a beam. */
const pressed = (y) => -DEEP * (0.5 - 0.5 * Math.cos(Math.PI * 2 * (y - CREST) / WAVE));
const ROWS = [0, CREST, CREST + WAVE / 2, CREST + WAVE, BEAM].map((y) => [pressed(y), y]);

/** Where the barrier runs on one side, by its own metres: [x, z, the way to the road, metres round the lap]. */
function lineOf(lap, side) {
  const points = [], STEP = 0.75, n = Math.round(lap.length / STEP);
  let last = null, run = 0;
  for (let i = 0; i <= n; i++) {
    const s = i / n * lap.length, p = lap.beside(s, side, 0);
    // Inside a hairpin tighter than it stands from the road the line would
    // turn back on itself: cut across.
    if (last && (p.x - last.x) * p.tx + (p.z - last.z) * p.tz < 0.02) continue;
    if (last) run += Math.hypot(p.x - last.x, p.z - last.z);
    points.push({ x: p.x, z: p.z, ix: -p.ox, iz: -p.oz, s, run }); last = p;
  }
  let i = 0;
  return {
    length: run,
    at(m) {
      m = Math.min(run, Math.max(0, m));
      if (points[i].run > m) i = 0;
      while (i < points.length - 2 && points[i + 1].run < m) i++;
      const a = points[i], b = points[i + 1], t = (m - a.run) / Math.max(1e-6, b.run - a.run), ix = a.ix + (b.ix - a.ix) * t, iz = a.iz + (b.iz - a.iz) * t, k = Math.hypot(ix, iz);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ix: ix / k, iz: iz / k, s: a.s + (b.s - a.s) * t };
    },
  };
}

class Sheets {
  constructor() { this.position = []; this.normal = []; this.rail = []; this.paint = []; this.index = []; }
  get count() { return this.position.length / 3; }
  /** `rail`: metres along the sheet and up it, its number, its length. `paint`: colour, and what it is with how worn. */
  vertex(x, y, z, nx, ny, nz, rail, paint) {
    this.position.push(x, y, z); this.normal.push(nx * 127, ny * 127, nz * 127, 0); this.rail.push(...rail); this.paint.push(...paint);
    return this.count - 1;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.normal), 4, true));
    g.setAttribute('rail', new THREE.Float32BufferAttribute(this.rail, 4));
    g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(this.paint), 4, true));
    g.setIndex(this.index); g.computeBoundingSphere();
    return g;
  }
}
const ZINC = 0, PAINT = 1, POST = 2, WOOD = 3;
const marked = (colour, kind, worn) => [...colour.map((c) => Math.round(Math.min(1, c) * 255)), Math.round((kind + 0.05 + 0.9 * worn) / 4 * 255)];

/** A post, `r` across the road and `w` along it, from the ground to `top`. */
function stand(out, { x, z, ix, iz }, y, back, r, w, top, kind, number, corners) {
  const tx = -iz, tz = ix, look = marked([1, 1, 1], kind, 0.5), ring = Array.from({ length: corners }, (_, k) => { const a = (k + 0.5) / corners * Math.PI * 2, f = corners === 4 ? Math.SQRT2 : 1; return [Math.cos(a) * r * f, Math.sin(a) * w * f]; });
  const at = ([d, t]) => [x + ix * (back + d) + tx * t, z + iz * (back + d) + tz * t], [cx, cz] = at([0, 0]);
  for (let k = 0; k < corners; k++) {
    const a = ring[k], b = ring[(k + 1) % corners], [ax, az] = at(a), [bx, bz] = at(b), l = Math.hypot(bx - ax, bz - az);
    // Out of the middle, whichever way the ring runs.
    let nx = (bz - az) / l, nz = -(bx - ax) / l; const turned = nx * ((ax + bx) / 2 - cx) + nz * ((az + bz) / 2 - cz) < 0; if (turned) { nx = -nx; nz = -nz; }
    const v = [[ax, az, -0.3, 0], [bx, bz, -0.3, l], [bx, bz, top, l], [ax, az, top, 0]].map(([px, pz, h, u]) => out.vertex(px, y + h, pz, nx, 0, nz, [k * 0.37 + u, h, number, 1], look));
    out.index.push(...(turned ? [v[0], v[1], v[2], v[0], v[2], v[3]] : [v[0], v[2], v[1], v[0], v[3], v[2]]));
  }
  const lid = ring.map((p) => { const [px, pz] = at(p); return out.vertex(px, y + top, pz, 0, 1, 0, [p[0], p[1], number, 1], look); }), [q0, q1, q2] = [0, 1, 2].map((k) => at(ring[k]));
  const up = (q1[1] - q0[1]) * (q2[0] - q0[0]) - (q1[0] - q0[0]) * (q2[1] - q0[1]) > 0;
  for (let k = 1; k + 1 < corners; k++) out.index.push(lid[0], ...(up ? [lid[k], lid[k + 1]] : [lid[k + 1], lid[k]]));
}

function railMaterial() {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.85 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tNoise: { value: rainNoise() }, uWet: wet.uWet, uPixel: thin.uPixel });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 rail, paint;\nuniform float uPixel;\nvarying vec2 vRail;\nflat varying vec2 vSheet; flat varying vec4 vPaint;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	vRail = rail.xy; vSheet = rail.zw; vPaint = paint;
	// Up the road the gap between two beams is thinner than a pixel, and shows
	// as a dash of whatever is behind it wherever it meets a pixel's middle.
	// There the upper beam reaches down to the lower one.
	if ( paint.a < 0.5 && rail.y > 0.1 && mod( rail.y, ${PITCH.toFixed(3)} ) < 0.005 )
		transformed.y -= ${(PITCH - BEAM + 0.004).toFixed(3)} * smoothstep( 0.25, 0.8, uPixel * length( ( modelViewMatrix * vec4( position, 1.0 ) ).xyz ) / ${(PITCH - BEAM).toFixed(3)} );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
varying vec2 vRail;
flat varying vec2 vSheet;       // its number and its length: drawn from by chance, so they must not be interpolated
flat varying vec4 vPaint;
uniform sampler2D tNoise;
uniform float uWet;
float railRise = 0.0, railRough = 0.0;      // how the pressing leans here, and how dull the sheet is
float railHash( const in float n ) { return fract( sin( n * 91.345 ) * 47453.55 ); }`)
      .replace('#include <map_fragment>', /* glsl */`{
	float kind = floor( vPaint.a * 4.0 ), worn = ( vPaint.a * 4.0 - kind - 0.05 ) / 0.9;
	vec2 at = vRail, px = vec2( length( vec2( dFdx( at.x ), dFdy( at.x ) ) ), length( vec2( dFdx( at.y ), dFdy( at.y ) ) ) );
	float size = max( px.x, px.y );
	if ( kind < 1.5 ) {
		// ---- the sheet ----
		float up = mod( at.y, ${PITCH.toFixed(3)} ), turn = ( up - ${CREST.toFixed(3)} ) * ${(Math.PI * 2 / WAVE).toFixed(4)};
		float sharp = 1.0 - smoothstep( 0.022, 0.085, px.y ), crest = 0.5 + 0.5 * cos( turn );
		// Under cloud light comes from every side, and off the wet ground too.
		railRise = sin( turn ) * ${(DEEP * Math.PI / WAVE).toFixed(4)} * sharp * ( 1.0 - 0.42 * uWet );
		// The sheet before this one laps over it, as far as the edge.
		float lap = 0.13, from = at.x < 0.5 * vSheet.y ? at.x : at.x - vSheet.y;
		float own = at.x < lap ? vSheet.x - 1.0 : vSheet.x, a = railHash( own ), b = railHash( own + 0.37 );
		vec2 spot = vec2( at.x * 0.23 + own * 0.618, at.y * 0.31 + own * 0.271 );
		vec4 broad = texture2D( tNoise, spot ), close = texture2D( tNoise, spot * 5.3 );
		// Rain has washed it in runs, straight down.
		float runs = texture2D( tNoise, vec2( at.x * 0.83 + own * 0.37, at.y * 0.045 + own * 0.11 ) ).g - 0.5;
		// Zinc: dull and grey, no two sheets alike, a new one here and there.
		vec3 zinc = mix( vec3( 0.205, 0.212, 0.220 ), vec3( 0.268, 0.274, 0.280 ), a ) * ( b > 0.9 ? 1.25 : 1.0 );
		zinc *= 1.0 + 0.30 * ( broad.r - 0.5 ) + 0.16 * ( close.g - 0.5 ) + 0.34 * runs;
		vec3 colour = zinc;
		railRough = 0.05 + 0.25 * ( broad.g - 0.5 ) - ( b > 0.9 ? 0.12 : 0.0 );
		if ( kind > 0.5 ) {
			// Paint, chalked by the sun and gone where the crests have been touched.
			vec4 chips = texture2D( tNoise, vec2( at.x * 0.9 + own * 0.43, at.y * 5.1 + own * 0.29 ) );
			float gone = smoothstep( 0.70, 0.74, chips.r * 0.62 + broad.g * 0.18 + 0.14 * crest * ( 0.55 + worn ) + 0.10 * exp( - abs( at.x - lap ) * 30.0 ) );
			gone = gl_FrontFacing ? gone * sharp : 1.0;
			colour = mix( vPaint.rgb * ( 0.80 + 0.30 * broad.r + 0.30 * runs ), zinc * 0.85, gone );
			railRough += mix( 0.0, 0.1, gone );
		}
		// Dust lies on what looks up, and the road throws dirt at the lowest beam.
		float ledge = max( sin( turn ), 0.0 ) * sharp, splashed = exp( - at.y * 4.2 ) * ( 0.45 + 0.9 * close.r );
		colour = mix( colour, vec3( 0.150, 0.130, 0.104 ), clamp( 0.24 * ledge * ( 0.5 + broad.g ) + 0.62 * splashed, 0.0, 0.8 ) );
		// Tyres and bodywork have leaned on the crests.
		float rubbed = smoothstep( 0.66, 0.78, texture2D( tNoise, vec2( at.x * 0.13 + own * 0.27, at.y * 2.3 + own * 0.13 ) ).r + 0.20 * worn - 0.07 ) * smoothstep( 0.45, 0.9, crest );
		colour = mix( colour, vec3( 0.045 ), 0.6 * rubbed * sharp );
		railRough += 0.15 * rubbed;
		// Little light gets down into the valley or in behind the lips.
		colour *= mix( 0.80, 0.60 + 0.42 * crest, sharp ) * ( 1.0 - 0.45 * smoothstep( ${(BEAM - 0.022).toFixed(3)}, ${BEAM.toFixed(3)}, up ) * sharp );
		// The edge of the lap, and four bolts either side of the post with one through it.
		colour *= 1.0 - 0.72 * clamp( 0.007 / max( px.x, 0.007 ), 0.0, 1.0 ) * step( abs( at.x - lap ), 0.5 * max( px.x, 0.007 ) );
		float show = 1.0 - smoothstep( 0.007, 0.022, size );
		if ( show > 0.0 && abs( from ) < 0.14 ) {
			float off = up - ${(BEAM / 2).toFixed(3)}, edge = max( size, 0.0015 );
			float bolt = min( length( vec2( abs( from ) - 0.062, min( abs( abs( off ) - 0.046 ), abs( abs( off ) - 0.132 ) ) ) ) - 0.0135, length( vec2( from * 0.8, off ) ) - 0.019 );
			colour = mix( colour, vec3( 0.06, 0.05, 0.045 ), show * 0.75 * smoothstep( 0.010, 0.0, bolt ) );
			colour = mix( colour, vec3( 0.27, 0.27, 0.268 ) * ( a > 0.72 ? vec3( 0.75, 0.46, 0.30 ) : vec3( 1.0 ) ), show * smoothstep( edge, - edge, bolt ) );
		}
		// Rust weeps from the bolts on the old ones.
		float weeps = step( 0.72, a ) * exp( - abs( from ) * 26.0 ) * smoothstep( 0.35, 0.65, texture2D( tNoise, vec2( at.x * 1.7 + own, at.y * 0.12 ) ).r );
		colour = mix( colour, vec3( 0.20, 0.095, 0.042 ), 0.42 * weeps * sharp );
		diffuseColor.rgb = colour;
	} else if ( kind < 2.5 ) {
		float runs = texture2D( tNoise, vec2( at.x * 1.7 + vSheet.x * 0.37, at.y * 0.21 + vSheet.x * 0.11 ) ).g;
		diffuseColor.rgb = vec3( 0.20, 0.205, 0.21 ) * ( 0.62 + 0.75 * runs ) * ( 0.85 + 0.3 * railHash( vSheet.x + 0.71 ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.17, 0.145, 0.115 ), 0.7 * exp( - max( at.y, 0.0 ) * 6.0 ) );
	} else {
		// Larch, gone grey where the weather gets at it.
		float grain = texture2D( tNoise, vec2( at.x * 3.1 + vSheet.x * 0.37, at.y * 0.17 + vSheet.x * 0.13 ) ).r, old = railHash( vSheet.x + 0.17 );
		diffuseColor.rgb = mix( vec3( 0.205, 0.140, 0.088 ), vec3( 0.235, 0.215, 0.190 ), 0.35 + 0.5 * old ) * ( 0.48 + 1.05 * grain );
		diffuseColor.rgb *= mix( 1.0, 0.55, exp( - max( at.y, 0.0 ) * 7.0 ) );
		railRough = 0.32;
	}
	// A film of water darkens the zinc and shines.
	diffuseColor.rgb *= mix( 1.0, kind > 2.5 ? 0.55 : 0.84, uWet );
	railRough -= 0.14 * uWet;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + railRough, 0.2, 1.0 );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( vPaint.a > 0.75 ) metalnessFactor = 0.0;\nelse if ( vPaint.a > 0.25 && vPaint.a < 0.5 ) metalnessFactor *= 0.2;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
	normal = normalize( normal + viewMatrix[ 1 ].xyz * ( railRise * ( gl_FrontFacing ? 1.0 : - 1.0 ) ) );`);
  };
  material.customProgramCacheKey = () => 'armco';
  return material;
}

/**
 * @param {THREE.Object3D} parent
 * @param {object} lap  the circuit by the metre (lap.js), its barrier at offset 0
 * @param {object} o    style: 'armco' | 'double' | 'guardrail'; height(x, z) of the ground
 */
export function addArmco(parent, lap, { style = 'armco', height = () => 0 } = {}) {
  const S = STYLES[style] ?? STYLES.armco, random = makeRandom('armco'), top = S.foot + (S.beams - 1) * PITCH + BEAM;
  // Painted on the way into the tightest corners, on the outside, and rubbed where cars run wide on the way out.
  const painted = [], rubbed = [];
  for (let s = 0, was = 0; s < lap.length; s += 6) {
    const k = lap.bend(s);
    if (Math.abs(k) > 0.009 && Math.abs(was) <= 0.009) painted.push({ s, side: -Math.sign(k), tight: Math.abs(lap.bend(s + 18)) });
    if (Math.abs(k) <= 0.006 && Math.abs(was) > 0.006) rubbed.push({ s: s + 8, side: -Math.sign(was) });
    was = k;
  }
  painted.sort((a, b) => b.tight - a.tight); painted.length = S.timber ? 0 : Math.min(4, painted.length);
  const away = (a, b) => { const d = Math.abs(a - b) % lap.length; return Math.min(d, lap.length - d); };

  const runs = Array.from({ length: Math.max(1, Math.round(lap.length / RUN)) }, () => new Sheets());
  for (const side of [1, -1]) {
    const line = lineOf(lap, side), bays = Math.round(line.length / BAY), long = line.length / bays;
    for (let i = 0; i < bays; i++) {
      const start = line.at(i * long), end = line.at((i + 1) * long === line.length ? line.length : (i + 1) * long), out = runs[Math.min(runs.length - 1, Math.floor(start.s / lap.length * runs.length))], number = i + (side > 0 ? 0 : 5000);
      const y = height(start.x, start.z), y1 = height(end.x, end.z), scheme = painted.findIndex((p) => p.side === side && away(p.s - 14, start.s) < 21);
      const wear = Math.max(0, ...rubbed.filter((p) => p.side === side).map((p) => 1 - away(p.s, start.s) / 26)), look = scheme >= 0 ? marked(PAINTS[scheme % 2][i & 1], PAINT, wear) : marked([1, 1, 1], ZINC, wear);
      // A sheet is straight where the road is, and rolled to the bend where it is not.
      const turn = Math.acos(Math.min(1, start.ix * end.ix + start.iz * end.iz)), pieces = Math.min(5, Math.max(1, Math.ceil(turn / 0.045))), lean = (random() - 0.5) * 0.016, first = out.count;
      for (let j = 0; j <= pieces; j++) {
        const t = j / pieces, p = j === 0 ? start : j === pieces ? end : line.at((i + t) * long), ground = y + (y1 - y) * t, tilt = lean * (1 - 2 * t);
        // Turned a hair to one side or the other, so each catches the sky in its own way.
        const nx = p.ix - p.iz * tilt * 1.6, nz = p.iz + p.ix * tilt * 1.6;
        for (let b = 0; b < S.beams; b++) for (const [d, h] of ROWS) out.vertex(p.x + p.ix * d, ground + S.foot + b * PITCH + h, p.z + p.iz * d, nx, 0, nz, [t * long, b * PITCH + h + 1e-4, number, long], look);
      }
      const wide = S.beams * ROWS.length;
      for (let j = 0; j < pieces; j++) for (let b = 0; b < S.beams; b++) for (let k = 0; k + 1 < ROWS.length; k++) {
        const a = first + j * wide + b * ROWS.length + k, c = a + wide;
        out.index.push(...(side > 0 ? [a, a + 1, c, c, a + 1, c + 1] : [a, c, a + 1, c, c + 1, a + 1]));
      }
      if (S.timber) {
        stand(out, start, y, -DEEP - 0.055 - 0.105, 0.085, 0.085, top + 0.09 + random() * 0.03, WOOD, number, 8);
        block(out, start, y + S.foot + BEAM / 2, -DEEP - 0.045, number);
      } else stand(out, start, y, -DEEP - 0.052, 0.05, 0.034, top + PROUD, POST, number, 4);
    }
  }
  const material = railMaterial();
  runs.forEach((out, i) => {
    if (!out.count) return;
    const mesh = new THREE.Mesh(out.geometry(), material);
    mesh.name = `barrier-rail-${i}`; mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  });
}

/** The timber that holds the beam off its post. */
function block(out, { x, z, ix, iz }, y, back, number) {
  const tx = -iz, tz = ix, look = marked([1, 1, 1], WOOD, 0.5), w = 0.055, d = 0.05, h = 0.095;
  const at = (a, b, c) => [x + ix * (back + a * d) + tx * b * w, y + c * h, z + iz * (back + a * d) + tz * b * w];
  // Its two ends, its top and its underside; the beam and the post hide the rest.
  const side = (corners, nx, ny, nz) => {
    const v = corners.map(([a, b, c], k) => out.vertex(...at(a, b, c), nx, ny, nz, [k === 0 || k === 3 ? 0 : 0.1, 0.6 + c * h, number + 0.3, 1], look)), p = corners.map((c) => at(...c));
    const u = p[1].map((q, k) => q - p[0][k]), t = p[2].map((q, k) => q - p[0][k]), out_ = (u[1] * t[2] - u[2] * t[1]) * nx + (u[2] * t[0] - u[0] * t[2]) * ny + (u[0] * t[1] - u[1] * t[0]) * nz > 0;
    out.index.push(...(out_ ? [v[0], v[1], v[2], v[0], v[2], v[3]] : [v[0], v[2], v[1], v[0], v[3], v[2]]));
  };
  for (const e of [1, -1]) { side([[-1, e, -1], [1, e, -1], [1, e, 1], [-1, e, 1]], tx * e, 0, tz * e); side([[-1, -1, e], [1, -1, e], [1, 1, e], [-1, 1, e]], 0, e, 0); }
}
