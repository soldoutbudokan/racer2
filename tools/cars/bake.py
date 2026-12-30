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
out = []
for g in meta['groups']:
    o = objects[g]
    if g in ('paint', 'kit'):
        a = o.data.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a
        for q in bpy.data.objects: q.select_set(q == o)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); v = c[::4]
    else: v = np.ones(meta['groups'][g]['count'], np.float32)
    out.append(v.astype(np.float32)); print(g, 'shade', v.min().round(3), v.mean().round(3), v.max().round(3))
open(src[:-5] + '.shade', 'wb').write(np.concatenate(out).tobytes())
if len(sys.argv) > 3: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[3])
