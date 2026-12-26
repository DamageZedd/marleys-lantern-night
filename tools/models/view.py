"""Runs steps in a background Blender and renders views. Usage: blender -b --python view.py -- out.png size "x,y,z;x,y,z" target distance step.py..."""
import bpy, sys, math, traceback
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; out, size, views, target, dist, steps = a[0], int(a[1]), [tuple(map(float, v.split(','))) for v in a[2].split(';')], Vector(tuple(map(float, a[3].split(',')))), float(a[4]), a[5:]
for s in steps:
    try: exec(open('C:/ModelLab/build/' + s).read(), {'__name__': s})
    except Exception: traceback.print_exc(); sys.exit(1)
S = bpy.context.scene; w = bpy.data.worlds.new('V'); w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.42, .42, .46, 1); b.inputs[1].default_value = .8; S.world = w
for d, e, c in (((-1, -1.2, 1.6), 3.2, (1, .93, .84)), ((1.5, .6, .8), 1.6, (.75, .82, 1)), ((-.4, 1.6, 1), 2, (.8, .85, 1))):
    l = bpy.data.lights.new('L', 'SUN'); l.energy = e; l.color = c; l.angle = 1.1; o = bpy.data.objects.new('L', l); S.collection.objects.link(o); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
cam = bpy.data.cameras.new('C'); cam.lens = float(__import__("os").environ.get("LENS","60")); co = bpy.data.objects.new('C', cam); S.collection.objects.link(co); S.camera = co; S.render.resolution_x = S.render.resolution_y = size; S.render.image_settings.file_format = 'PNG'; S.view_settings.view_transform = 'Standard'
import numpy as np
tiles = []
for i, v in enumerate(views):
    d = Vector(v).normalized(); co.location = target + d * dist; co.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); S.render.filepath = f'{out}.{i}.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(S.render.filepath); p = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(p); tiles.append(p.reshape(size, size, 4))
sheet = np.hstack(tiles) if len(tiles) < 4 else np.vstack([np.hstack(tiles[2:4]), np.hstack(tiles[:2])]); im = bpy.data.images.new('s', sheet.shape[1], sheet.shape[0]); im.pixels.foreach_set(sheet.ravel()); im.filepath_raw = out; im.file_format = 'PNG'; im.save(); print('VIEW', out)
