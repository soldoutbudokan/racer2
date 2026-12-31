"""How much of the sky each corner of a car can see, worked out by Blender's
Cycles with the car standing on its wheels on the road.
   python bake.py <car.json> [samples]      writes <car>.shade"""
import bpy, json, sys, math
import numpy as np
src = sys.argv[1]; samples = int(sys.argv[2]) if len(sys.argv) > 2 else 96
meta = json.load(open(src)); raw = open(src[:-5] + '.raw', 'rb').read()
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.device = 'CPU'
world = S.world = bpy.data.worlds.new('w'); world.light_settings.distance = 1.6
grey = bpy.data.materials.new('grey'); objects = {}
def add(name, p, n, idx):
    me = bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).ravel())
    me.loops.add(len(idx)); me.loops.foreach_set('vertex_index', idx); me.polygons.add(len(idx) // 3); me.polygons.foreach_set('loop_start', np.arange(0, len(idx), 3)); me.polygons.foreach_set('loop_total', np.full(len(idx) // 3, 3)); me.update()
    me.normals_split_custom_set_from_vertices(np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1).tolist())
    me.materials.append(grey); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
for g, G in meta['groups'].items():
    f = lambda k: np.frombuffer(raw, np.float32, G['count'] * 3, G['arrays'][k][0]).reshape(-1, 3)
    p, n = f('position').copy(), f('normal')
    idx = np.frombuffer(raw, np.uint32, G['triangles'] * 3, G['index']).astype(np.int32)
    o = objects[g] = add(g, p, n, idx)
    if g not in ('paint', 'kit'): o.visible_diffuse = o.visible_shadow = False; o.hide_render = g == 'glass'
half = meta.get('track', 0.94)
for s in (1, -1):
    for z in (meta.get('axle', 1.375), -meta.get('rearAxle', meta.get('axle', 1.375))):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.355, depth=0.26, vertices=48, location=(s * half, -z, 0), rotation=(0, math.pi / 2, 0))
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.36))

def probes(p, n, idx, reach):
    """A little triangle 1 mm above each of the skin's, its corners up to `reach` metres in from the real ones: a corner that
    lies hidden under a trim strip, or on the brink of an opening, would darken all that is stretched from it."""
    t = idx.reshape(-1, 3); q, m = p[t], n[t]; mid = q.mean(1, keepdims=True); d = np.linalg.norm(mid - q, axis=2, keepdims=True)
    k = np.minimum(0.6, reach / np.maximum(d, 1e-6)); at = q + (mid - q) * k; way = m + (m.mean(1, keepdims=True) - m) * k
    way /= np.maximum(np.linalg.norm(way, axis=2, keepdims=True), 1e-6); area = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)
    return (at + way * 0.001).reshape(-1, 3).astype(np.float32), way.reshape(-1, 3).astype(np.float32), np.repeat(np.minimum(area, 0.002) + 1e-9, 3)
def evened(v, p, n, idx, rounds=5, near=0.10, step=0.07):
    """Long thin triangles run along every crease, and one corner that came out darker than the next would be a scuff
    mark there: each corner takes on some of what the ones beside it on the same sheet have, and is never more than
    `step` darker than they are together. What is dark all over, as under a wing, stays so."""
    t = idx.reshape(-1, 3); e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); a, b = e[:, 0], e[:, 1]
    same, d = np.clip((np.sum(n[a] * n[b], 1) - 0.75) * 4, 0, 1), np.linalg.norm(p[a] - p[b], axis=1)
    mean = lambda w, v, total: np.where(total > 1e-6, np.bincount(a, w * v[b], len(v)) / np.maximum(total, 1e-6), v)
    long, close = same * np.minimum(d, 0.3), same * np.clip(1 - d / near, 0, 1); L, C = np.bincount(a, long, len(v)), np.bincount(a, close, len(v))
    for _ in range(rounds): v = v * 0.4 + 0.6 * mean(close, v, C); v = np.maximum(v, mean(long, v, L) - step)
    return v.astype(np.float32)
out = []
for g, G in meta['groups'].items():
    v = np.ones(G['count'], np.float32)
    if g in ('paint', 'kit'):
        f = lambda k: np.frombuffer(raw, np.float32, G['count'] * 3, G['arrays'][k][0]).reshape(-1, 3)
        idx = np.frombuffer(raw, np.uint32, G['triangles'] * 3, G['index']).astype(np.int32); p, n, w = probes(f('position'), f('normal'), idx, 0.030 if g == 'paint' else 0.014)
        o = add(g + '-probe', p, n, np.arange(len(p), dtype=np.int32))
        o.visible_diffuse = o.visible_shadow = o.visible_glossy = o.visible_transmission = False
        a = o.data.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a
        for q in bpy.data.objects: q.select_set(q == o)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c)
        total, weight = np.zeros(G['count']), np.zeros(G['count']); np.add.at(total, idx, c[::4] * w); np.add.at(weight, idx, w)
        v = np.where(weight > 0, total / np.maximum(weight, 1e-12), 1).astype(np.float32); v = evened(v, f('position'), f('normal'), idx); bpy.data.objects.remove(o)
    out.append(v); print(g, 'shade', v.min().round(3), v.mean().round(3), v.max().round(3))
open(src[:-5] + '.shade', 'wb').write(np.concatenate(out).tobytes())
if len(sys.argv) > 3: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[3])
