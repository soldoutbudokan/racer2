// Exhibition Place for the Toronto circuit: turns an OpenStreetMap extract into
// the footprints, streets, lawns, trees and shoreline src/scenery/toronto reads.
//
//   node scripts/toronto-map.mjs <dir with exhibition-osm.json and downtown-tall.txt>
//
// Writes src/scenery/toronto/map.js. The game never runs this. The extract holds
// metres east and north of 43.6335 N 79.4158 W; the turn and shift below are the
// ones scripts/realtrack.mjs printed when it made the centreline, so that the
// road runs where the road is. Map data © OpenStreetMap contributors, ODbL.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { TRACKS } from '../src/tracks.js';

const dir = process.argv[2], OUT = new URL('../src/scenery/toronto/map.js', import.meta.url);
const TURN = 1.928532, ABOUT = [262, 48.7], cos = Math.cos(TURN), sin = Math.sin(TURN);
const place = ([x, y]) => { const dx = x - ABOUT[0], dz = ABOUT[1] - y; return [dx * cos - dz * sin, dx * sin + dz * cos]; };

const raw = JSON.parse(readFileSync(`${dir}/exhibition-osm.json`, 'utf8'));
const read = (t) => Object.fromEntries(t.split(';').filter(Boolean).map((k) => { const i = k.indexOf('='); return [k.slice(0, i), k.slice(i + 1)]; }));
const ways = raw.w.map((l) => { const [id, t, p] = l.split('|'); return { id, t: read(t), p: p.trim().split(' ').map((q) => place(q.split(',').map(Number))) }; });
const nodes = raw.n.map((l) => { const [t, p] = l.split('|'); return { t: read(t), p: place(p.split(',').map(Number)) }; });
const byId = new Map(ways.map((w) => [w.id, w]));
const rels = raw.r.map((l) => { const [id, t, m] = l.split('|'); return { id, t: read(t), m: m.split(',').length > 1 ? m.split(',') : m.split(' ') }; });

// ---- the lap, and how far a thing is from it ----
const def = TRACKS.find((t) => t.id === 'toronto'), curve = new THREE.CatmullRomCurve3(def.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal', 0.5);
const lap = curve.getSpacedPoints(1400).map((p) => [p.x, p.z]);
const near = ([x, z]) => { let best = 1e9, at = null; for (const p of lap) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; at = p; } } return [Math.sqrt(best), at]; };
const nearest = (poly) => { let best = [1e9, null, null]; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 0; k < n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], [d, at] = near(q); if (d < best[0]) best = [d, at, q]; } } return best; };
const within = (poly, [x, z]) => { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; } return inside; };
const middle = (poly) => { let a = 0, x = 0, z = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const c = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; a += c; x += (poly[j][0] + poly[i][0]) * c; z += (poly[j][1] + poly[i][1]) * c; } return Math.abs(a) < 1e-3 ? poly[0] : [x / a / 3, z / a / 3]; };
const area = (poly) => { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return a / 2; };
/** Douglas and Peucker's thinning. */
function thin(p, e) {
  if (p.length < 3) return p; let far = 0, at = 0; const [a, b] = [p[0], p[p.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 1; i < p.length - 1; i++) { const d = l < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / l; if (d > far) { far = d; at = i; } }
  return far <= e ? [a, b] : [...thin(p.slice(0, at + 1), e).slice(0, -1), ...thin(p.slice(at), e)];
}
/** A closed outline without its repeated last point, run the way the fabric wants it: anticlockwise seen with z toward you. */
function ring(p, e = 0.25) {
  if (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.05) p = p.slice(0, -1);
  if (p.length > 3) { const half = p.length >> 1; p = [...thin([...p.slice(0, half + 1)], e).slice(0, -1), ...thin([...p.slice(half), p[0]], e).slice(0, -1)]; }
  return area(p) > 0 ? [...p].reverse() : p;
}
const text = (p, k = 10) => p.map(([x, z]) => `${Math.round(x * k)},${Math.round(z * k)}`).join(' ');

// ---- buildings ----
// Those that crowd the road where the circuit had to be widened stand back a little, whole.
const isBuilding = (w) => (w.t.building && w.t.building !== 'no') || w.t['building:part'];
const whole = ways.filter((w) => w.t.building && w.t.building !== 'no'), parts = ways.filter((w) => w.t['building:part']);
const shift = new Map();
for (const w of whole) {
  let dx = 0, dz = 0; const room = 13;
  for (let k = 0; k < 40; k++) { const [d, at, q] = nearest(w.p.map(([x, z]) => [x + dx, z + dz])); if (d >= room) break; const l = Math.hypot(q[0] - at[0], q[1] - at[1]) || 1; dx += (q[0] - at[0]) / l * Math.min(1, room - d + 0.05); dz += (q[1] - at[1]) / l * Math.min(1, room - d + 0.05); }
  if (dx || dz) { shift.set(w.id, [dx, dz]); console.log(`  moved ${w.t.name ?? w.id} by ${dx.toFixed(1)}, ${dz.toFixed(1)}`); }
}
const homeOf = (w) => { const m = middle(w.p); return whole.find((o) => within(o.p, m) && Math.abs(area(o.p)) >= Math.abs(area(w.p)) * 0.9); };
const covered = new Set(), masses = [], bearing = (deg) => { const a = +deg * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a); return [dx * cos - dz * sin, dx * sin + dz * cos]; };
for (const w of parts) { const home = homeOf(w); w.home = home; if (home) covered.add(home.id); }
for (const w of ways) {
  if (!isBuilding(w) || w.t['building:part'] === 'no') continue;
  const t = w.t, d = nearest(w.p)[0], size = Math.abs(area(w.p)); if (d > 620 || size < 12 || (d > 260 && size < 90)) continue;
  const home = w.t['building:part'] ? w.home : w, by = shift.get(home?.id) ?? [0, 0], p = ring(w.p.map(([x, z]) => [x + by[0], z + by[1]]), d > 250 ? 0.8 : 0.25); if (p.length < 3) continue;
  const levels = +(t['building:levels'] ?? 0), high = +(t.height ?? 0) || (levels ? levels * 3.6 + 0.6 : 0), low = +(t.min_height ?? 0) || (+(t['building:min_level'] ?? 0)) * 3.6;
  const way = t['roof:direction'] ? bearing(t['roof:direction']) : null;
  masses.push([w.id, home?.id ?? '', t.building ? 'b' : 'p', t.building ?? t['building:part'], t['building:material'] ?? '', t['building:colour'] ?? '', low, high, t['roof:shape'] ?? '', t['roof:height'] ?? '', way ? Math.round(Math.atan2(way[0], way[1]) * 1000) / 1000 : '', covered.has(w.id) ? 'outline' : '', text(p)].join('|'));
}
const named = Object.fromEntries(whole.filter((w) => w.t.name && nearest(w.p)[0] < 260).map((w) => [w.id, w.t.name]));

// ---- streets: half their width, and the line down the middle ----
const HALF = { motorway: 0, primary: 7.2, secondary: 6.6, tertiary: 5, unclassified: 4.4, residential: 4.2, service: 2.9, tertiary_link: 3.4, primary_link: 3.6, living_street: 3.6 };
const streets = [], paths = [];
for (const w of ways) {
  const kind = w.t.highway; if (!kind || w.t.area === 'yes' || w.t.bridge || w.t.tunnel) continue; const d = nearest(w.p)[0];
  if (HALF[kind] && d < 320) streets.push(`${HALF[kind]}|${w.t.oneway === 'yes' ? 1 : 0}|${text(thin(w.p, 0.3), 5)}`);
  else if (['footway', 'path', 'cycleway', 'pedestrian'].includes(kind) && d < 190) paths.push(`${kind === 'cycleway' ? 1.7 : kind === 'pedestrian' ? 2.6 : 1.1}|${text(thin(w.p, 0.3), 5)}`);
}
const flat = (test, far, e = 0.5) => ways.filter((w) => test(w.t) && w.p.length > 3 && nearest(w.p)[0] < far && Math.abs(area(w.p)) > 14).map((w) => text(ring(w.p, e), 5));
const lawns = flat((t) => t.landuse === 'grass' || t.leisure === 'garden' || t.leisure === 'park' || t.natural === 'wood' || t.natural === 'scrub' || t.landuse === 'flowerbed', 420);
const beds = flat((t) => t.landuse === 'flowerbed' || t.leisure === 'garden', 120, 0.3), woods = flat((t) => t.natural === 'wood' || t.natural === 'scrub', 420), lots = flat((t) => t.amenity === 'parking', 260), pitches = flat((t) => t.leisure === 'pitch', 400);
const rails = ways.filter((w) => w.t.railway === 'rail').map((w) => text(thin(w.p, 0.4), 5)), gardiner = ways.filter((w) => w.t.highway === 'motorway').map((w) => `${w.t.bridge ? 1 : 0}|${text(thin(w.p, 0.4), 5)}`);
const hedges = ways.filter((w) => w.t.barrier === 'hedge' && nearest(w.p)[0] < 140).map((w) => text(thin(w.p, 0.3)));

// ---- the shore, from the west end round to the east, the breakwaters and the islet ----
const chain = [...byId.get('22979208').p, ...byId.get('216862026').p.slice(1), ...byId.get('22952597').p.slice(1)];
const close = chain.filter((p) => p[1] > -1900 && p[1] < 2900), shore = thin(close, 0.9);
const moles = ways.filter((w) => w.t.man_made === 'breakwater').map((w) => { const shut = Math.hypot(w.p[0][0] - w.p[w.p.length - 1][0], w.p[0][1] - w.p[w.p.length - 1][1]) < 1; return `${shut ? 'o' : '-'}|${text(shut ? ring(w.p, 0.8) : thin(w.p, 0.5), 5)}`; });
const islet = text(ring(byId.get('22979210').p, 0.8), 5);

// ---- what stands about ----
const trees = nodes.filter((n) => n.t.natural === 'tree' && near(n.p)[0] < 420).map((n) => n.p), rows = ways.filter((w) => w.t.natural === 'tree_row' && nearest(w.p)[0] < 420);
for (const w of rows) { let left = 0; for (let i = 1; i < w.p.length; i++) { const a = w.p[i - 1], b = w.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = left; s < l; s += 8) trees.push([a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l]); left = (left - l) % 8; if (left < 0) left += 8; } }
const lamps = nodes.filter((n) => n.t.highway === 'street_lamp' && near(n.p)[0] < 400).map((n) => n.p), poles = nodes.filter((n) => n.t.man_made === 'flagpole').map((n) => n.p);

// ---- downtown: outlines two kilometres off, for the skyline ----
const tall = [];
for (const line of readFileSync(`${dir}/downtown-tall.txt`, 'utf8').split('\n')) {
  if (!line) continue; const [name, height, colour, material, part, p] = line.split('|'), poly = ring(p.trim().split(' ').map((q) => place(q.split(',').map(Number))), 2.2); if (poly.length < 3 || /CN Tower/.test(name)) continue;
  const h = +height, size = Math.abs(area(poly)), [x, z] = middle(poly); if (size < 120 || Math.hypot(x - 183, z - 2255) < 45) continue;      // the tower itself is built by hand
  tall.push({ h, colour, material, part, poly, size, x, z });
}
// One tower is often mapped twice, as a whole and as its parts: keep the parts.
const keep = tall.filter((a) => a.part || !tall.some((b) => b.part && within(a.poly, [b.x, b.z]) && b.h > a.h * 0.6 && b.size > a.size * 0.25));
// And leave out what nothing could ever show: low, and behind taller ones.
const seen = keep.filter((a) => { const far = Math.hypot(a.x, a.z - 0), wide = Math.sqrt(a.size) / far; let hidden = 0; for (const b of keep) { const g = Math.hypot(b.x, b.z); if (b === a || g > far - 20 || b.h / g < a.h / far * 1.02) continue; const turn = Math.abs(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)); if (turn < Math.sqrt(b.size) / g * 0.36 - wide * 0.2) hidden++; } return hidden === 0 || (hidden < 2 && a.h > 130); });
console.log(`skyline ${tall.length} -> ${keep.length} -> ${seen.length}`);
const skyline = seen.map((a) => `${Math.round(a.h)}|${a.colour}|${a.material}|${text(a.poly, 1)}`);

const list = (name, rowsOf, note) => `\n/** ${note} */\nexport const ${name} = \`\n${rowsOf.join('\n')}\`;\n`;
writeFileSync(OUT, `// Made by scripts/toronto-map.mjs; do not edit. Map data © OpenStreetMap contributors (openstreetmap.org/copyright), ODbL.
// Everything is in the circuit's own metres, x and z, times ten or five.
${list('MASSES', masses, 'id | the building it belongs to | b whole, p part | kind | material | colour | from | to | roof | its height | the way it falls | outline if parts fill it | x,z times ten')}
export const NAMES = ${JSON.stringify(named)};
${list('STREETS', streets, 'half width | one way | the middle, times five')}${list('PATHS', paths, 'half width | the middle, times five')}${list('LAWNS', lawns, 'times five, as are the rest')}${list('BEDS', beds, 'flowers')}${list('WOODS', woods, 'thickets')}${list('LOTS', lots, 'car parks')}${list('PITCHES', pitches, 'playing fields')}${list('RAILS', rails, 'the lines into Exhibition station')}${list('GARDINER', gardiner, '1 on its viaduct | the middle of each carriageway')}${list('HEDGES', hedges, 'times ten')}${list('MOLES', moles, 'breakwaters: o outline, - a line')}
/** The edge of the lake, from the west round to the east; the land lies on its far side. */
export const SHORE = \`${text(shore, 5)}\`;
export const ISLET = \`${islet}\`;
export const TREES = \`${text(trees, 5)}\`;
export const LAMPS = \`${text(lamps, 5)}\`;
export const POLES = \`${text(poles)}\`;
${list('SKYLINE', skyline, 'downtown: height | colour | material | outline in metres')}`);
console.log({ masses: masses.length, streets: streets.length, paths: paths.length, lawns: lawns.length, lots: lots.length, trees: trees.length, lamps: lamps.length, skyline: skyline.length, shore: shore.length, bytes: readFileSync(OUT).length });
