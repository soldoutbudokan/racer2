// node tools/cars/pack.mjs <car> [dir]: raw parts and their baked shade -> src/carModels/built/<car>.car
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { appendShadowCaster } from '../../src/carModels/shadowCaster.js';
import { getCarSpec } from '../../src/carSpecs.js';

const [key, dir = '/tmp/cars'] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
const meta = JSON.parse(readFileSync(`${dir}/${key}.json`)), raw = readFileSync(`${dir}/${key}.raw`), shadeFile = `${dir}/${key}.shade`;
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), baked = existsSync(shadeFile) ? readFileSync(shadeFile) : null, spec = getCarSpec(key);
const SPAN = 2.6, LODS = [[0.0025, 0.6, 0.0065], [0.0055, 1, 0.024]];     // m a coarser model may stray, how much less it minds how the skin turns, and the metres a pixel covers where it takes over

if (baked && baked.length !== 4 * Object.values(meta.groups).reduce((n, g) => n + g.count, 0)) throw new Error(`${shadeFile} is of another model: bake again`);

const groups = {}; let from = 0;
for (const [name, g] of Object.entries(meta.groups)) {
  const out = groups[name] = { count: g.count, index: new Uint32Array(bytes, g.index, g.triangles * 3) };
  for (const [k, [at, n]] of Object.entries(g.arrays)) out[k] = new Float32Array(bytes, at, g.count * n);
  out.shade = new Float32Array(g.count).fill(1);
  if (baked) out.shade.set(new Float32Array(baked.buffer.slice(baked.byteOffset + from * 4, baked.byteOffset + (from + g.count) * 4)));
  from += g.count;
}

/** Coarser versions over the same corners, the last without what is inside the car. */
function coarser(g, outer) {
  const attr = new Float32Array(g.count * 5), lock = new Uint8Array(g.count), scale = MeshoptSimplifier.getScale(g.position, 3);
  for (let i = 0; i < g.count; i++) {
    attr.set(g.normal.subarray(i * 3, i * 3 + 3), i * 5); attr[i * 5 + 3] = g.color ? g.color[i * 3] + g.color[i * 3 + 1] * 1.7 : g.uv ? g.uv[i * 2] : 0; attr[i * 5 + 4] = g.shade[i];
    lock[i] = g.swell && g.swell[i * 4 + 3] !== 0 ? 1 : 0;
  }
  return LODS.map(([error, lax], i) => MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(i ? outer : g.index), g.position, 3, attr, 5, [0.006 / lax, 0.006 / lax, 0.006 / lax, 0.05, 0.004 / lax], lock, 0, error / scale, [])[0]);
}

const glazedTo = meta.glazedTo ?? groups.glass?.index.length;
for (const [name, g] of Object.entries(groups)) {
  const near = g.index, outer = name === 'kit' && meta.outside ? near.subarray(0, meta.outside) : near;
  const far = name === 'glass' ? [near, near] : name === 'head' || name === 'tail' ? [near, near] : coarser(g, outer);
  g.levels = [near, ...far];
}

// The closed shape that throws the car's shadow goes at the end of the paint.
const { paint, kit, glass } = groups, x = (spec.trackWidth ?? 1.72) / 2, z = spec.wheelbase / 2, lift = meta.lift ?? 0;
let half = [0, 0], middle = 0, block = null, caster = null;
{
  const geometry = new BufferGeometry(); geometry.setAttribute('position', new BufferAttribute(paint.position, 3)); geometry.setAttribute('normal', new BufferAttribute(paint.normal, 3)); geometry.setIndex(new BufferAttribute(paint.levels[0], 1));
  geometry.computeBoundingBox(); const box = geometry.boundingBox.clone(), wide = Math.min(box.max.x, -box.min.x, x + 0.10) - 0.06;
  const core = meta.open ? null : [[-wide, -0.25 - lift, box.min.z + 0.07], [wide, 0.10, box.max.z - 0.12]];
  const kitOut = kit.levels[2];
  appendShadowCaster(geometry, [{ position: paint.position, index: paint.levels[1] }, ...(glass ? [{ position: glass.position, index: glass.index, until: glazedTo }] : []), { position: kit.position, index: kitOut }], [[x, -lift, z], [-x, -lift, z], [x, -lift, -z], [-x, -lift, -z]], core);
  const n = geometry.getAttribute('position').count, grow = (a, k, fill = 0) => { const b = new Float32Array(n * k).fill(fill); b.set(a); return b; };
  caster = geometry.index.array.slice(paint.levels[0].length);
  paint.position = Float32Array.from(geometry.getAttribute('position').array); paint.normal = Float32Array.from(geometry.getAttribute('normal').array); paint.uv = grow(paint.uv, 2); paint.swell = grow(paint.swell, 4); paint.shade = grow(paint.shade, 1); paint.shown = paint.count; paint.count = n;
  half = [Math.max(box.max.x, -box.min.x), (box.max.z - box.min.z) / 2]; middle = (box.max.z + box.min.z) / 2; block = core && [wide, box.min.z + 0.04, box.max.z - 0.14, 0.34];
}

const chunks = [], header = { key, span: SPAN, groups: {}, half, middle, block, lamps: meta.lamps, wiper: meta.wiper, axles: [z - middle, z + middle], track: x, shape: meta.shape ?? null, lods: LODS.map(([, , from]) => from) };
const put = (b) => { chunks.push(Buffer.from(b)); return b.length; };
for (const [name, g] of Object.entries(groups)) {
  const list = [...g.levels, ...(name === 'paint' ? [caster] : [])], all = new Uint32Array(list.reduce((n, l) => n + l.length, 0)), ranges = []; let at = 0;
  for (const l of list) { all.set(l, at); ranges.push([at, l.length]); at += l.length; }
  // Triangles in the order a graphics card likes, corners in the order they are used: that compresses best as well.
  for (const [a, n] of ranges) if (n) { const l = all.slice(a, a + n), was = l.slice(), back = new Uint32Array(g.count), [remap] = MeshoptEncoder.reorderMesh(l, true, true); for (const i of was) back[remap[i]] = i; all.set(l.map((i) => back[i]), a); }
  const seen = new Int32Array(g.count).fill(-1); let used = 0; for (const i of all) if (seen[i] < 0) seen[i] = used++;
  const spot = (a, k) => { const b = new Float32Array(used * k); for (let i = 0; i < g.count; i++) if (seen[i] >= 0) for (let q = 0; q < k; q++) b[seen[i] * k + q] = a[i * k + q]; return b; };
  for (let i = 0; i < all.length; i++) all[i] = seen[all[i]];
  const position = spot(g.position, 3), normal = spot(g.normal, 3), shade = spot(g.shade, 1), v = new Int16Array(used * 8);
  const palette = [], known = new Map(), color = g.color && spot(g.color, 3), surface = g.surface && spot(g.surface, 2);
  for (let i = 0; i < used; i++) {
    for (let k = 0; k < 3; k++) { v[i * 8 + k] = Math.round(Math.max(-1, Math.min(1, position[i * 3 + k] / SPAN)) * 32767); v[i * 8 + 4 + k] = Math.round(Math.max(-1, Math.min(1, normal[i * 3 + k])) * 2047) * 16; }
    if (color) { const look = [...color.subarray(i * 3, i * 3 + 3), ...surface.subarray(i * 2, i * 2 + 2)].map((c) => Math.round(c * 1000) / 1000), id = look.join(); if (!known.has(id)) known.set(id, palette.push(look) - 1); v[i * 8 + 3] = known.get(id); }
    v[i * 8 + 7] = Math.round(Math.max(0, Math.min(1, shade[i])) * 255) * 128;
  }
  const H = header.groups[name] = { count: used, ranges, body: put(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(v.buffer), used, 16, 3, 0)), more: {} };
  if (palette.length) H.palette = palette;
  if (g.swell) { const s = Int8Array.from(spot(g.swell, 4), (q, i) => Math.round(Math.max(-1, Math.min(1, i % 4 === 3 ? q / 0.0635 : q / Math.SQRT2)) * 127)); if (s.some((q) => q)) H.swell = put(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(s.buffer), used, 4, 3, 0)); }
  for (const [k, n] of [['uv', 2], ['tint', 1], ['lens', 4]]) if (g[k]) H.more[k] = [put(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(spot(g[k], n).buffer), used, n * 4, 3, 0)), n];
  H.index = ranges.map(([a, n]) => put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(all.slice(a, a + n).buffer), n, 4)));
}
const head = Buffer.from(JSON.stringify(header)), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const file = gzipSync(Buffer.concat([size, head, ...chunks]), { level: 9 }), to = new URL('../../src/carModels/built/', import.meta.url).pathname;
mkdirSync(to, { recursive: true }); writeFileSync(`${to}${key}.car`, file);
console.log(key, `${(file.length / 1024).toFixed(0)} kB`, Object.entries(groups).map(([n, g]) => `${n} ${g.levels.map((l) => l.length / 3).join('/')}`).join(', '), `caster ${caster.length / 3}`, `looks ${header.groups.kit.palette.length}`);
