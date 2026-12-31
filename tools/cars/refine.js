/**
 * Fewer corners leave long triangles beside every rounded edge, and light runs
 * wrong across one whose corners face different ways: teeth along the rim of a
 * grille, shards on a bonnet. Where the way the skin faces half way along a
 * side is not what its two ends make of it, a corner goes in at the worst spot.
 * `most` in degrees; sides shorter than `least` metres are left be.
 */
export function refine(m, solid, { most = 2.5, least = 0.010, rounds = 6, seen = [0] } = {}) {
  const f = solid.at ?? solid, e = 0.0008, P = m.position, N = m.normal, limit = Math.cos(most * Math.PI / 180), matt = Math.cos(9 * Math.PI / 180);      // a lining mirrors nothing
  const grad = (p) => { const [x, y, z] = p, a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / 2 / e]; };
  const at = (list, i) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]], known = new Map();
  let { index, zone } = m;
  for (let round = 0; round < rounds; round++) {
    const shared = new Map(), key = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
    for (let t = 0; t < zone.length; t++) for (let k = 0; k < 3; k++) { const id = key(index[t * 3 + k], index[t * 3 + (k + 1) % 3]), s = shared.get(id) ?? [0, 0, 0]; if (zone[t]) s[2]++; s[seen.includes(zone[t]) ? 0 : 1]++; shared.set(id, s); }
    const put = new Map();
    for (const [id, [skin, other, skins]] of shared) {
      const i = Math.floor(id / 1e7), j = id % 1e7, middle = m.half && P[i * 3] === 0 && P[j * 3] === 0;      // where the two halves meet
      if (skin !== (middle ? 1 : 2) || other || known.has(id)) continue;
      const a = at(P, i), b = at(P, j), long = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const lining = skins > 0; let worst = lining ? matt : limit, best = null;
      if (long > (lining ? 0.022 : least)) for (const s of long > 0.05 ? [0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92] : [0.3, 0.5, 0.7]) {
        const p = a.map((v, c) => v + (b[c] - v) * s), g = grad(p), na = at(N, i), nb = at(N, j), n = na.map((v, c) => v + (nb[c] - v) * s), l = Math.hypot(...n) || 1, same = (n[0] * g[0] + n[1] * g[1] + n[2] * g[2]) / l;
        // Turned right round, it is another wall that comes through here.
        if (same < worst && same > 0.6) { worst = same; best = [p, g]; }
      }
      if (!best) { known.set(id, true); continue; }
      let [p, g] = best; const d = f(...p) / g[3]; if (g[3] > 0.3 && Math.abs(d) < 0.003) { p = p.map((v, c) => v - g[c] * d); g = grad(p); }
      if (middle) { p[0] = 0; const l = Math.hypot(g[1], g[2]) || 1; g = [0, g[1] / l, g[2] / l]; }
      put.set(id, P.length / 3); P.push(...p); N.push(g[0], g[1], g[2]);
    }
    if (!put.size) break;
    const out = [], tags = [];
    for (let t = 0; t < zone.length; t++) {
      const v = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]], c = v.map((a, k) => put.get(key(a, v[(k + 1) % 3]))), cuts = c.filter((q) => q !== undefined).length;
      const add = (...tri) => { out.push(...tri); tags.push(zone[t]); };
      const near = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
      if (cuts === 0) add(...v);
      else if (cuts === 3) { add(v[0], c[0], c[2]); add(v[1], c[1], c[0]); add(v[2], c[2], c[1]); add(...c); }
      else if (cuts === 1) { const k = c.findIndex((q) => q !== undefined); add(v[k], c[k], v[(k + 2) % 3]); add(c[k], v[(k + 1) % 3], v[(k + 2) % 3]); }
      else { const k = c.findIndex((q) => q === undefined), a = v[k], b = v[(k + 1) % 3], o = v[(k + 2) % 3], q = c[(k + 1) % 3], r = c[(k + 2) % 3]; add(q, o, r); if (near(a, q) < near(b, r)) { add(a, b, q); add(a, q, r); } else { add(a, b, r); add(b, q, r); } }
    }
    index = out; zone = tags;
  }
  return { ...m, index, zone };
}
