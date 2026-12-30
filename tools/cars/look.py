"""Pictures of a modelled car in a studio, to judge its form by.
   python look.py <car.json> <out.png prefix> [view,view..] [samples] [clay]"""
import bpy, json, sys, math, os
import numpy as np
from mathutils import Vector
src, out = sys.argv[1:3]
views = (sys.argv[3] if len(sys.argv) > 3 else 'f34,side,r34,hi').split(',')
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 24
clay = len(sys.argv) > 5 and sys.argv[5]
meta = json.load(open(src)); raw = open(src[:-5] + '.raw', 'rb').read()
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
def material(name, colour, rough, metal=0, coat=0, alpha=1, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.03; b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*colour, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def add(name, pos, nor, idx, mat):
    me = bpy.data.meshes.new(name); p = np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], 1); n = np.stack([nor[:, 0], -nor[:, 2], nor[:, 1]], 1)
    me.vertices.add(len(p)); me.vertices.foreach_set('co', p.ravel()); me.loops.add(len(idx)); me.loops.foreach_set('vertex_index', idx)
    me.polygons.add(len(idx) // 3); me.polygons.foreach_set('loop_start', np.arange(0, len(idx), 3)); me.polygons.foreach_set('loop_total', np.full(len(idx) // 3, 3))
    me.update(); me.validate(); me.normals_split_custom_set_from_vertices(n.tolist())
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); me.materials.append(mat); return o
def arr(g, k): o, n = meta['groups'][g]['arrays'][k]; return np.frombuffer(raw, np.float32, meta['groups'][g]['count'] * n, o).reshape(-1, n)
for g, G in meta['groups'].items():
    idx = np.frombuffer(raw, np.uint32, G['triangles'] * 3, G['index']).astype(np.int32); p, n = arr(g, 'position'), arr(g, 'normal')
    if g == 'paint': mat = material(g, (0.35, 0.36, 0.38) if clay else (0.55, 0.02, 0.025), 0.35, 0, 1)
    elif g == 'glass': mat = material(g, (0.01, 0.012, 0.015), 0.02, 0, 0, 0.6)
    elif g == 'head': mat = material(g, (1, 0.95, 0.85), 0.3, 0, 0, 1, 4)
    elif g == 'tail': mat = material(g, (1, 0.02, 0.01), 0.3, 0, 0, 1, 2)
    else:
        c, s = arr(g, 'color'), arr(g, 'surface'); keys = np.round(np.concatenate([c, s], 1), 3); u, inv = np.unique(keys, axis=0, return_inverse=True); inv = inv.ravel(); tri = inv[idx.reshape(-1, 3)[:, 0]]
        for i, k in enumerate(u):
            t = idx.reshape(-1, 3)[tri == i]
            if len(t): v, r = np.unique(t, return_inverse=True); add(f'kit{i}', p[v], n[v], r.ravel().astype(np.int32), material(f'k{i}', k[:3], k[3], min(abs(k[4]) % 2, 1)))
        continue
    add(g, p, n, idx, mat)
rub = material('rubber', (0.02, 0.02, 0.02), 0.8); rim = material('rim', (0.5, 0.5, 0.52), 0.3, 1)
z, x = meta.get('axle', 1.375), meta.get('track', 0.94)
for s in (1, -1):
    for w in (z, -z):
        for r, d, m in ((0.36, 0.28, rub), (0.24, 0.285, rim)):
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, vertices=64, location=(s * x, -w, 0), rotation=(0, math.pi / 2, 0)); bpy.context.object.data.materials.append(m)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.36)); bpy.context.object.data.materials.append(material('floor', (0.18, 0.18, 0.18), 0.6))
W = S.world = bpy.data.worlds.new('w'); W.use_nodes = True; bg = W.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.35, 0.42, 0.5, 1); bg.inputs[1].default_value = 0.5
def lamp(at, size, power, sy=None):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector((0, 0, 0.2)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
lamp((0, 0, 6), 1.6, 500, 7); lamp((6, -4, 3), 1, 350, 6); lamp((-6, -3, 3), 1, 250, 6); lamp((0, 8, 3), 5, 250, 1)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam
S.render.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.max_bounces = 5; S.render.resolution_x, S.render.resolution_y = 960, 540
S.view_settings.view_transform = 'AgX'
V = {'f34': (38, 8, 6.8, 0.05, 30, 0), 'side': (90, 3, 8, 0.1, 30, 0), 'r34': (142, 10, 6.8, 0.05, 30, 0), 'hi': (50, 32, 7, 0.05, 30, 0), 'front': (0, 4, 8, 0.1, 22, 0), 'rear': (180, 6, 8, 0.1, 22, 0), 'top': (90, 89, 9, 0, 30, 0),
     'nose': (22, 8, 4.2, 0, 26, 1.6), 'wheel': (70, 6, 3.4, 0, 28, 1.2), 'cabin': (60, 16, 4, 0.45, 28, 0), 'tail': (163, 10, 4.4, 0.1, 28, -1.6), 'low': (20, 1, 6, 0, 30, 0)}
for v in views:
    a, e, d, y, fov, az = V[v]; a, e = math.radians(a), math.radians(e); t = Vector((0, -az, y))
    cam.location = t + Vector((math.sin(a) * math.cos(e) * d, -math.cos(a) * math.cos(e) * d, math.sin(e) * d)); cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(fov)
    S.render.filepath = f'{out}-{v}.png'; bpy.ops.render.render(write_still=True)
