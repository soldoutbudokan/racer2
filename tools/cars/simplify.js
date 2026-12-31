import { MeshoptSimplifier } from 'meshoptimizer';



/**
 * Fewer triangles for the same shape: corners go where neither the surface nor
 * the way it faces changes. `error` in metres; `keep` is the least number of
 * triangles to stop at. Corners that stay are untouched, so they keep the exact
 * normals of the solid.
 */
export async function simplify({ position, normal, index, zone, half }, { error = 0.0012, keep = 0, bend = 0.006, hidden = 0.004, seen = [0] } = {}) {
  await MeshoptSimplifier.ready;
  const tag = new Float32Array(position.length / 3);
  for (let t = 0; t < zone.length; t++) for (let k = 0; k < 3; k++) tag[index[t * 3 + k]] = zone[t];
  const pos = Float32Array.from(position), attr = new Float32Array(tag.length * 4);
  for (let i = 0; i < tag.length; i++) { attr[i * 4] = normal[i * 3]; attr[i * 4 + 1] = normal[i * 3 + 1]; attr[i * 4 + 2] = normal[i * 3 + 2]; attr[i * 4 + 3] = tag[i]; }
  const scale = MeshoptSimplifier.getScale(pos, 3);
  let idx = Uint32Array.from(index);
  const run = (target, err) => { [idx] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 4, [bend, bend, bend, 1], null, target, err / scale, []); };
  run(keep * 3, error);
  // The linings of openings are hardly seen: coarser, with the skin and what else is `seen` held still.
  if (hidden) { const lock = new Uint8Array(tag.length); for (let i = 0; i < tag.length; i++) lock[i] = seen.includes(tag[i]) ? 1 : 0; [idx] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 4, [bend / 3, bend / 3, bend / 3, 1], lock, keep * 3, hidden / scale, []); }
  // Zones and corners as they now are.
  const used = new Map(), out = { position: [], normal: [], index: [], zone: [], half };
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i];
    if (!used.has(v)) { used.set(v, out.position.length / 3); out.position.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); out.normal.push(normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]); }
    out.index.push(used.get(v)); if (i % 3 === 0) out.zone.push(tag[v]);
  }
  return out;
}

/** Both halves of a mesh worked out for x >= 0. */
export function mirrored(m) {
  if (!m.half) return m;
  const n = m.position.length / 3, position = [...m.position], normal = [...m.normal], index = [...m.index], twin = [];
  for (let i = 0; i < n; i++) {
    if (m.position[i * 3] === 0 && Math.abs(m.normal[i * 3]) < 1e-6) { twin.push(i); continue; }
    twin.push(position.length / 3); position.push(-m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]); normal.push(-m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]);
  }
  for (let i = 0; i < m.index.length; i += 3) index.push(twin[m.index[i]], twin[m.index[i + 2]], twin[m.index[i + 1]]);
  return { position, normal, index, zone: [...m.zone, ...m.zone], half: false };
}
