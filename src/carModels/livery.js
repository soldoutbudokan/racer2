import * as THREE from 'three';
import { clamp01, mix } from './clay.js';

/**
 * A car's livery: one sheet holding the car seen from the left, the right,
 * above, the front and the rear, painted in metres. Numbers, stripes, sponsors
 * (all invented), panel gaps, window surrounds and road dirt are ink on it, so
 * a gap is a clean line at any distance and costs no geometry.
 */

const LONG = 2.5, WIDE = 1.1, UP = 0.95, HIGH = 0.62;   // m: how far the views reach; HIGH is the front's and rear's top
const SHEET = 2048, S = 340;                            // px, px per metre
const VIEWS = {                                         // [x, y] corner of each view on the sheet, px
  left: [4, 4], right: [4, 466], top: [4, 928], front: [4, 1682], rear: [760, 1682],
};
export const FACES = ['left', 'right', 'top', 'front', 'rear'];
// Parts that are painted but not seen square on in any view: [x, y, width, height].
const PATCHES = {
  wing: [1712, 4, 104, 640], base: [1720, 660, 40, 40], second: [1720, 720, 40, 40], third: [1720, 780, 40, 40], dark: [1720, 840, 40, 40],
  plateL: [1830, 4, 200, 130], plateR: [1830, 140, 200, 130], extra: [1712, 900, 320, 320],
};

const INSET = 1.5, BLEED = 3;                           // px: how far inside its edge a patch is read, and painted past it

const PLACE = [
  ([, y, z]) => [(LONG - z) * S + VIEWS.left[0], (UP - y) * S + VIEWS.left[1]],
  ([, y, z]) => [(LONG + z) * S + VIEWS.right[0], (UP - y) * S + VIEWS.right[1]],
  ([x, , z]) => [(LONG - z) * S + VIEWS.top[0], (WIDE + x) * S + VIEWS.top[1]],
  ([x, y]) => [(WIDE + x) * S + VIEWS.front[0], (HIGH - y) * S + VIEWS.front[1]],
  ([x, y]) => [(WIDE - x) * S + VIEWS.rear[0], (HIGH - y) * S + VIEWS.rear[1]],
];

const n1 = (v) => v.toFixed(3), spot = (name) => `vec2( ${VIEWS[name].map(n1).join(', ')} )`;
/**
 * The sheet as the paint shader reads it. Which view a pixel is painted in
 * depends on which way it faces, so two views meet in a clean line wherever
 * the body turns through 45 degrees, however the triangles lie.
 */
export const SHEET_GLSL = /* glsl */`
// Higher up than a view reaches, its top row carries on.
vec2 sheetAt( const in int face, const in vec3 p ) {
	if ( face == 0 ) return vec2( ${n1(LONG)} - p.z, ${n1(UP)} - min( p.y, ${n1(UP - 0.01)} ) ) * ${n1(S)} + ${spot('left')};
	if ( face == 1 ) return vec2( ${n1(LONG)} + p.z, ${n1(UP)} - min( p.y, ${n1(UP - 0.01)} ) ) * ${n1(S)} + ${spot('right')};
	if ( face == 2 ) return vec2( ${n1(LONG)} - p.z, ${n1(WIDE)} + p.x ) * ${n1(S)} + ${spot('top')};
	if ( face == 3 ) return vec2( ${n1(WIDE)} + p.x, ${n1(HIGH)} - min( p.y, ${n1(HIGH - 0.01)} ) ) * ${n1(S)} + ${spot('front')};
	return vec2( ${n1(WIDE)} - p.x, ${n1(HIGH)} - min( p.y, ${n1(HIGH - 0.01)} ) ) * ${n1(S)} + ${spot('rear')};
}
vec4 sheetInk( const in int face, const in vec3 p, const in vec3 px, const in vec3 py ) {
	const vec2 size = vec2( 1.0, - 1.0 ) / ${n1(SHEET)}; vec2 zero = sheetAt( face, vec3( 0.0 ) );
	return textureGrad( map, vec2( 0.0, 1.0 ) + sheetAt( face, p ) * size, ( sheetAt( face, px ) - zero ) * size, ( sheetAt( face, py ) - zero ) * size );
}
vec4 carSheet( const in vec3 n, const in vec3 p ) {
	vec3 px = dFdx( p ), py = dFdy( p );
	float side = abs( n.x ) * 1.2, up = n.y, end = abs( n.z ) * 1.05;
	// What faces forward or back out on the flanks, such as the lip of an arch,
	// carries on what the side has there, not a piece of the car's face.
	if ( end > max( side, up ) && abs( p.z ) < 1.25 && abs( p.x ) > ( p.y < 0.40 ? 0.50 : 0.70 ) ) { side = end; up = end = 0.0; }
	float best = max( side, max( up, end ) );
	int flank = n.x > 0.0 ? 0 : 1, tip = n.z > 0.0 ? 3 : 4, first = best == up ? 2 : best == side ? flank : tip;
	float next = first == 2 ? max( side, end ) : first < 2 ? max( up, end ) : max( up, side ), blend = 0.5 - 0.5 * smoothstep( 0.0, 0.035, best - next );
	vec4 ink = sheetInk( first, p, px, py );
	if ( blend > 0.0 ) ink = mix( ink, sheetInk( next == up ? 2 : next == side ? flank : tip, p, px, py ), blend );
	return ink;
}
`;
/** What a corner carries when the shader is to look the sheet up itself. */
export const ON_SHEET = { uv: [-1, 0] };
/** A spot in a patch, (s, t) from 0 to 1, t up. */
export const patchUv = (name, s = 0.5, t = 0.5) => { const [x, y, w, h] = PATCHES[name]; return [(x + INSET + s * (w - 2 * INSET)) / SHEET, 1 - (y + INSET + (1 - t) * (h - 2 * INSET)) / SHEET]; };

const FONT = '"Arial Narrow", "Helvetica Neue", Arial, "Liberation Sans Narrow", "Liberation Sans", sans-serif';

/** Ink on one view, in the car's own coordinates: (z, y) for the sides, (x, z) above, (x, y) front and rear. */
class Pen {
  constructor(g, face) { this.g = g; this.face = face; }
  spot(a, b) { return this.face < 2 ? PLACE[this.face]([0, b, a]) : this.face === 2 ? PLACE[2]([a, 0, b]) : PLACE[this.face]([a, b, 0]); }
  trace(path, closed = true) {
    const { g } = this;
    g.beginPath(); path.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](...this.spot(a, b)));
    if (closed) g.closePath();
  }
  fill(path, colour) { this.trace(path); this.g.fillStyle = colour; this.g.fill(); return this; }
  line(path, width, colour, closed = false) { this.trace(path, closed); Object.assign(this.g, { strokeStyle: colour, lineWidth: width * S, lineJoin: 'round', lineCap: 'round' }); this.g.stroke(); return this; }
  /** A panel gap: dark, with the light catching its far lip. */
  gap(path, closed = false) {
    this.g.save(); this.g.translate(0.8, 1.4); this.line(path, 0.004, 'rgba(255,255,255,0.22)', closed); this.g.restore();
    return this.line(path, 0.0055, 'rgba(6,6,8,0.92)', closed);
  }
  /** Text reads upright in its view; turn it by `angle` degrees. `size` is the height of a capital in metres. */
  text(words, at, size, colour, { angle = 0, weight = 900, italic = false, align = 'center', squeeze = 1, ring = null, font = FONT } = {}) {
    const { g } = this, [x, y] = this.spot(...at);
    g.save(); g.translate(x, y); g.rotate(-angle * Math.PI / 180); g.scale(squeeze, 1);
    g.font = `${italic ? 'italic ' : ''}${weight} ${(size * S / 0.72).toFixed(1)}px ${font}`; g.textAlign = align; g.textBaseline = 'alphabetic';
    if (ring) { g.strokeStyle = ring; g.lineWidth = size * S * 0.16; g.lineJoin = 'round'; g.strokeText(words, 0, size * S / 2); }
    g.fillStyle = colour; g.fillText(words, 0, size * S / 2); g.restore();
    return this;
  }
  disc(at, r, colour, ring = null) {
    const { g } = this, [x, y] = this.spot(...at);
    g.beginPath(); g.arc(x, y, r * S, 0, Math.PI * 2); g.fillStyle = colour; g.fill();
    if (ring) { g.strokeStyle = ring; g.lineWidth = 0.008 * S; g.stroke(); }
    return this;
  }
  /** Colour that fades from full at `from` to nothing at `to`. */
  fade(path, from, to, colour, share) {
    const { g } = this, a = this.spot(...from), b = this.spot(...to), wash = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    wash.addColorStop(0, `rgba(${colour},${share})`); wash.addColorStop(1, `rgba(${colour},0)`);
    this.trace(path); g.fillStyle = wash; g.fill();
    return this;
  }
}

/**
 * Paint a sheet. `paint` gets { sides, left, right, top, front, rear, patch }:
 * `sides(fn)` runs once for each flank, the others are pens.
 */
export function paintLivery(colours, paint, { size = SHEET, seed = 1 } = {}) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.scale(size / SHEET, size / SHEET);
  g.fillStyle = colours.base; g.fillRect(0, 0, SHEET, SHEET);
  for (const name of ['base', 'second', 'third', 'dark']) { const [x, y, w, h] = PATCHES[name]; g.fillStyle = colours[name] ?? colours.base; g.fillRect(x - 8, y - 8, w + 16, h + 16); }
  const pens = Object.fromEntries(FACES.map((name, i) => [name, new Pen(g, i)]));
  const clip = { left: 458, right: 458, top: 750, front: 362, rear: 362 }, width = { front: 748, rear: 748 };
  const inside = (name, fn) => { const [x, y] = VIEWS[name]; g.save(); g.beginPath(); g.rect(x, y, width[name] ?? 1700, clip[name]); g.clip(); fn(pens[name], name); g.restore(); };
  paint({
    sides: (fn) => { inside('left', fn); inside('right', fn); },
    ...Object.fromEntries(FACES.map((name) => [name, (fn) => inside(name, fn)])),
    /**
     * A band that leans back as it climbs both flanks and runs on over the top:
     * `from` and `to` are its edges at the road, `lean` how far back it goes for
     * each metre up, `height(x, z)` the body it is wrapped round. Pass the
     * body's front, `reach(x, y)`, to carry it over the nose as well.
     */
    slash(from, to, colour, { lean = 1, height, reach = null } = {}) {
      const at = (z, y) => z - lean * (y + 0.36), edge = (z0) => Array.from({ length: 25 }, (_, i) => {
        const x = 1.1 * (1 - i / 24); let z = at(z0, 0.6);
        for (let k = 0; k < 6; k++) z = mix(z, at(z0, height(x, z)), 0.7);
        return [x, z];
      });
      this.sides((pen) => pen.fill([[at(from, -0.42), -0.42], [at(from, 0.97), 0.97], [at(to, 0.97), 0.97], [at(to, -0.42), -0.42]], colour));
      const a = edge(from), b = edge(to).reverse();
      this.top((pen) => { for (const s of [1, -1]) pen.fill([...a, ...b].map(([x, z]) => [x * s, z]), colour); });
      if (!reach) return;
      const rim = (z0) => Array.from({ length: 25 }, (_, i) => {
        const x = 1.1 * (1 - i / 24); let lo = -0.42, hi = 0.62;
        for (let k = 0; k < 12; k++) { const y = (lo + hi) / 2; if (reach(x, y) > at(z0, y)) lo = y; else hi = y; }
        return [x, lo];
      });
      const low = rim(from), high = rim(to).reverse();
      this.front((pen) => { for (const s of [1, -1]) pen.fill([...low, ...high].map(([x, y]) => [x * s, y]), colour); });
    },
    // A patch is painted in its own pixels, origin at its top left.
    patch: (name, fn) => {
      const [x, y, w, h] = PATCHES[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(g, w, h); g.restore();
      // Its edge goes on a little, or the car's colour round it would creep in.
      const from = (a, b, c, d, ...to) => g.drawImage(canvas, ...[a, b, c, d].map((v) => v * size / SHEET), ...to);
      from(x + 1, y, 1, h, x - BLEED, y, BLEED + 1, h); from(x + w - 2, y, 1, h, x + w - 1, y, BLEED + 1, h);
      from(x - BLEED, y + 1, w + 2 * BLEED, 1, x - BLEED, y - BLEED, w + 2 * BLEED, BLEED + 1); from(x - BLEED, y + h - 2, w + 2 * BLEED, 1, x - BLEED, y + h - 1, w + 2 * BLEED, BLEED + 1);
    },
  });
  dirty(g, seed);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.name = 'livery';
  return texture;
}

// What an hour's racing leaves: a grey film low on the flanks and behind the
// wheels, and specks of rubber.
function dirty(g, seed) {
  let s = seed * 7919 + 13;
  const rand = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  for (const [face, name] of [[0, 'left'], [1, 'right']]) {
    const pen = new Pen(g, face), [x, y] = VIEWS[name];
    g.save(); g.beginPath(); g.rect(x, y, 1700, 458); g.clip();
    // The film thins toward the nose, to what the front has too: where one
    // view gives way to the other there must be no step.
    const SLICE = 8;
    for (let k = 0; k < 1700 / SLICE; k++) {
      const z = LONG - (k + 0.5) * SLICE / S, share = 0.42 - 0.24 * clamp01((z - 1.0) / 0.75);
      const from = LONG - k * SLICE / S, to = from - SLICE / S;
      pen.fade([[from, 0.06], [to, 0.06], [to, -0.4], [from, -0.4]], [0, -0.30], [0, 0.06], '46,42,38', share);
    }
    // Behind each wheel a soft brown fan, and grit too fine to see one by one.
    for (const wheel of [0.92, -1.72]) {
      const [px, py] = pen.spot(wheel, -0.26), film = g.createRadialGradient(0, 0, 0, 0, 0, 0.62 * S), back = face === 0 ? 1 : -1;
      film.addColorStop(0, 'rgba(58,51,44,0.34)'); film.addColorStop(0.45, 'rgba(58,51,44,0.14)'); film.addColorStop(1, 'rgba(58,51,44,0)');
      g.save(); g.translate(px, py); g.scale(back, 0.62); g.fillStyle = film; g.fillRect(0, -0.7 * S, 0.7 * S, 1.4 * S); g.restore();
    }
    for (let i = 0; i < 1300; i++) {
      const wheel = rand() < 0.5 ? 0.88 : -1.76, z = wheel - rand() * rand() * 0.95, h = -0.30 + rand() * rand() * 0.50;
      const [px, py] = pen.spot(z, h); g.fillStyle = `rgba(30,27,25,${(0.08 + rand() * 0.26).toFixed(2)})`; g.beginPath(); g.arc(px, py, 0.4 + rand() * rand() * 1.1, 0, 7); g.fill();
    }
    g.restore();
  }
  const front = new Pen(g, 3), rear = new Pen(g, 4);
  g.save(); g.beginPath(); g.rect(VIEWS.front[0], VIEWS.front[1], 748, 362); g.clip();
  front.fade([[-1.1, 0.06], [1.1, 0.06], [1.1, -0.45], [-1.1, -0.45]], [0, -0.30], [0, 0.06], '46,42,38', 0.18); g.restore();
  g.save(); g.beginPath(); g.rect(VIEWS.rear[0], VIEWS.rear[1], 748, 362); g.clip();
  rear.fade([[-1.1, 0.4], [1.1, 0.4], [1.1, -0.45], [-1.1, -0.45]], [0, -0.25], [0, 0.35], '40,37,34', 0.4); g.restore();
}
