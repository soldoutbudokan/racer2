import * as THREE from 'three';
import { clamp01, mix } from './clay.js';
import { FINISH, Kit } from './kit.js';
import { CAR_ORDER, wet } from '../rain/shared.js';

/**
 * Wheels: tyre, rim, disc and caliper in one draw.
 *
 * A wheel's group turns about its local x. Two of its parts must not turn with
 * it: the caliper, and the smear the spokes become at speed. Corners marked
 * `still` are turned back upright in the vertex shader, which can tell how far
 * the wheel has turned from its matrix. Spokes that pass more than a quarter
 * of a gap a frame would seem to stand or run backwards on a screen, so above
 * that the wheel is drawn from a second geometry, where each radius has the
 * colour the eye would average.
 */
const RADIUS = 0.36, HALF = 0.14, BEAD = 0.243;    // m: the tyre's radius and half width are the physics wheel's
const ROUND = 44;

const SIDE = [[0.3585, 0.095], [0.3548, 0.111], [0.3480, 0.1235], [0.3375, 0.1325], [0.3235, 0.1382], [0.3080, HALF], [0.2915, 0.1388], [0.2750, 0.1345], [0.2600, 0.1262], [0.2490, 0.1150], [BEAD, 0.1050]];
const TREAD = [[0.3585, 0.095], [RADIUS, 0.045], [RADIUS, -0.045], [0.3585, -0.095]];

// ---------- Rubber ----------
const WIDE = 1024, TALL = 640, BAND = 160, PAD = 5;
const at = (x, y) => [x / WIDE, 1 - y / TALL], WHITE = at(900, 560);
const ROW = { side: 0, slick: BAND, wet: BAND * 2 }, MEAN = { side: 128, slick: 384 };

function drawRubber(words, ink, stripe) {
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
  g.font = '700 23px Arial, "Liberation Sans", sans-serif'; g.fillStyle = '#8b8b88'; g.fillText('310 / 710 R18', 660, 66); g.fillText('COMPETITION', 660, 94);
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
    for (let k = 0; k < 3; k++) out.data[y * 4 + k] = (sum[k] / (WIDE / 4)) ** (1 / 2.2);
    out.data[y * 4 + 3] = 255;
  }
  t.putImageData(out, 0, 0);
  g.drawImage(thin, 0, 0, 1, BAND, MEAN.side - 128, BAND * 3, 256, BAND); g.drawImage(thin, 0, BAND, 1, BAND, MEAN.slick - 128, BAND * 3, 256, BAND);
  g.fillStyle = '#ffffff'; g.fillRect(768, BAND * 3, 256, BAND);
  const texture = new THREE.CanvasTexture(canvas);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 4, name: `tyre-${words}` });
  return texture;
}

function wheelMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 0.34 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = wet.uWet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surface; varying vec3 vSurface; uniform float uWet;')
      .replace('#include <uv_vertex>', /* glsl */`#include <uv_vertex>
	// Rain tyres are the next strip down.
	vMapUv.y -= uWet * ${(BAND / TALL).toFixed(5)} * step( vMapUv.y, ${(1 - ROW.slick / TALL).toFixed(5)} ) * step( ${(1 - (ROW.slick + BAND) / TALL).toFixed(5)}, vMapUv.y );`)
      .replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
	// The way back upright, in the plane the wheel turns in.
	vec3 axle = modelMatrix[ 0 ].xyz, upright = normalize( vec3( 0.0, 1.0, 0.0 ) - axle * axle.y );
	vec2 back = surface.z > 0.5 ? vec2( dot( modelMatrix[ 1 ].xyz, upright ), dot( modelMatrix[ 2 ].xyz, upright ) ) : vec2( 1.0, 0.0 );
	objectNormal.yz = vec2( back.x * objectNormal.y - back.y * objectNormal.z, back.y * objectNormal.y + back.x * objectNormal.z );`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	transformed.yz = vec2( back.x * position.y - back.y * position.z, back.y * position.y + back.x * position.z );
	vSurface = vec3( surface.xy, length( position.yz ) );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurface; uniform float uWet;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x * ( 1.0 - 0.5 * uWet );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      // Inside the arch and the barrel little sky gets in.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat open = mix( 0.45, 0.85, smoothstep( 0.16, 0.24, vSurface.z ) );\nreflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;');
  };
  m.customProgramCacheKey = () => 'car-wheel';
  return m;
}

// ---------- Metal ----------
const M = FINISH;
const paintOf = (hex, rough, metal) => ({ color: new THREE.Color(hex).toArray(), surface: [rough, metal] });
const STYLES = {
  gt: { rim: paintOf(0xd9dbdd, 0.34, 0.55), lip: M.alloy, spokes: 5, fork: 0.105, width: [0.040, 0.030], hub: 0.020, caliper: M.yellow, lock: M.red, ink: '#e9e7de' },
  rally: { rim: paintOf(0xe9e9e6, 0.45, 0.05), lip: paintOf(0xe9e9e6, 0.4, 0.05), spokes: 8, width: [0.046, 0.058], hub: 0.052, caliper: M.red, ink: '#e8c21e' },
  muscle: { rim: paintOf(0x5b5e62, 0.38, 0.85), lip: M.chrome, spokes: 5, width: [0.070, 0.112], hub: 0.050, bow: 1.2, caliper: M.dark, ink: '#efece2' },
  speedster: { rim: M.gold, lip: M.alloy, spokes: 8, cross: 0.20, width: [0.017, 0.015], hub: 0.045, caliper: M.dark, lock: M.steel, ink: '#d9d6cb' },
  supercar: { rim: paintOf(0x34363a, 0.32, 0.9), lip: paintOf(0x7d8186, 0.25, 1), spokes: 10, sweep: 0.20, width: [0.026, 0.030], hub: 0.018, caliper: M.gold, lock: M.gold, ink: '#c9c9c6' },
  openWheel: { rim: paintOf(0x2a2c30, 0.38, 0.8), lip: paintOf(0x55585d, 0.3, 0.9), spokes: 7, fork: 0.07, width: [0.026, 0.020], hub: 0.030, caliper: M.dark, lock: M.red, ink: '#f0c419', stripe: '#d8ae1c' },
};

class WheelKit extends Kit {
  constructor() { super({ color: 3, surface: 3, uv: 2 }); this.still = 0; }
  corner(p, n, look) { return super.corner(p, n, { color: look.color, surface: [look.surface[0], look.surface[1], this.still], uv: look.uv ?? WHITE }); }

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

const face = (style, t) => mix(style.hub, 0.088, clamp01(t) ** (style.bow ?? 1.55));   // how far out the spokes stand, hub to rim
const R0 = 0.050, R1 = 0.226;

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
    const v = y(fast ? BAND * 3 : ROW.side, (0.3585 - line[j][0]) / (0.3585 - BEAD));
    return { color: [1, 1, 1], surface: [0.74, 0], uv: fast || !detail ? at(MEAN.side, y(BAND * 3, (0.3585 - line[j][0]) / (0.3585 - BEAD))) : [-u * 2 * s, 1 - v / TALL] };
  });
  flank(SIDE, side, true); flank(SIDE.filter((_, i) => i % 5 === 0), -side, false);
  k.lathe(TREAD, (u, j) => { const share = j / (TREAD.length - 1); return { color: [1, 1, 1], surface: [0.80, 0], uv: fast ? at(MEAN.slick, y(BAND * 3, share)) : [u * 4, 1 - y(ROW.slick, share) / TALL] }; });
  // Rim: flange, step and barrel.
  k.lathe([[0.2445, 0.1000], [0.2475, 0.1060], [0.2465, 0.1115], [0.2425, 0.1135], [0.2385, 0.1115], [0.2362, 0.1040], [0.2345, 0.0920]].map(([r, x]) => [r, x * side]), style.lip);
  k.lathe([[0.2345, 0.0920], [0.2290, 0.0860], [0.2255, 0.0700]].map(([r, x]) => [r, x * side]), style.rim, { sides: 40 });
  k.lathe([[0.2255, 0.0700], [0.2180, 0.0300], [0.2180, -0.1100]].map(([r, x]) => [r, x * side]), M.black, { sides: 32 });
  k.lathe([[0.2180, -0.030], [0.02, -0.030]].map(([r, x]) => [r, x * side]), M.hole, { sides: 24 });
  // Disc and its hat.
  k.lathe([[0.186, 0.012], [0.182, 0.018], [0.112, 0.018]].map(([r, x]) => [r, (x - 0.018) * side]), (u, j) => ({ color: j ? [0.17, 0.165, 0.16] : [0.05, 0.05, 0.05], surface: [0.46, 0.85] }), { sides: 32 });
  k.lathe([[0.112, 0.006], [0.050, 0.012]].map(([r, x]) => [r, x * side]), M.dark, { sides: 20 });
  // Caliper, gripping the disc at the back.
  const [from, to] = [Math.PI * 0.68, Math.PI * 1.02];
  if (!fast) {
    k.still = 1;
    const arc = [...Array.from({ length: 7 }, (_, i) => [0.208, mix(from, to, i / 6)]), ...Array.from({ length: 5 }, (_, i) => [0.138, mix(to - 0.05, from + 0.05, i / 4)])];
    k.plate(arc.map(([r, a]) => [Math.sin(a) * r, Math.cos(a) * r]), 0.052, (u, v, w) => [(0.004 + w) * side, u, v], style.caliper);
    k.still = 0;
    spokes(k, style, side);
  } else {
    // Spokes as a smear: each radius as bright as they cover it, and behind
    // them, faintly, the caliper.
    k.still = 1;
    const line = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [mix(R1, R0, t), face(style, 1 - t) * side - 0.006 * side]; }), blades = style.spokes * (style.fork || style.cross ? 2 : 1), dark = [0.012, 0.012, 0.013];
    k.lathe(line, (u, j, a) => {
      const t = 1 - j / 8, r = mix(R0, R1, t), share = clamp01(blades * mix(...style.width, t) * 0.86 / (Math.PI * 2 * r));
      const near = clamp01(1 - Math.abs(a - (from + to) / 2) / ((to - from) / 2 + 0.12)), seen = near > 0 && r > 0.13 && r < 0.21 ? Math.min(1, near * 3) * 0.75 : 0;
      const behind = [0, 1, 2].map((c) => mix(r > 0.112 && r < 0.186 ? 0.075 : dark[c], style.caliper.color[c] * 0.5, seen));
      return { color: [0, 1, 2].map((c) => mix(behind[c], style.rim.color[c] * 0.82, share)), surface: [0.5, style.rim.surface[1] * share] };
    }, { sides: 40 });
    k.still = 0;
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
    if (!made.has(key)) made.set(key, wheelMaterial(drawRubber('VELOCE', style.ink, style.stripe)));
    made.set(id, { slow: build(style, side, false), fast: build(style, side, true) });
  }
  const { slow, fast } = made.get(id), material = made.get(key), wheel = new THREE.Group();
  const parts = [slow, fast].map((geometry) => { const m = new THREE.Mesh(geometry, material); m.receiveShadow = true; m.renderOrder = CAR_ORDER; wheel.add(m); return m; });
  parts[1].visible = false;
  // A quarter of the gap between spokes in a sixtieth of a second.
  const limit = Math.PI * 2 / (style.spokes * (style.fork || style.cross ? 2 : 1)) / 4 * 60;
  wheel.userData.turn = (rate) => { const smear = parts[1].visible ? rate > limit * 0.8 : rate > limit; parts[0].visible = !smear; parts[1].visible = smear; };
  return wheel;
}
