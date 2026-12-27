# Saves the body in three poses as points and faces for sil_b.py. Usage: blender -b --python sil_a.py -- file.blend out.npz
import bpy, sys
import numpy as np
f, out = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=f); S = bpy.data.scenes['MarleyFinal']; bpy.context.window.scene = S; vl = S.view_layers[0]; body, rig = bpy.data.objects['Marley'], bpy.data.objects['M_rig']
for t in rig.animation_data.nla_tracks: t.mute = True
FUR = [i for i, m in enumerate(body.data.materials) if m.name in ('M_fur', 'M_face')]; d = {}
body.data.calc_loop_triangles(); d['tri'] = np.array([t.vertices[:] for t in body.data.loop_triangles if t.material_index in FUR])
for p in ('stand', 'sit', 'loaf'):
    act = bpy.data.actions['M_' + p]; rig.animation_data.action = act; rig.animation_data.action_slot = act.slots[0]; S.frame_set(1); vl.update(); ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = ev.to_mesh(); c = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', c); d[p] = c.reshape(-1, 3); ev.to_mesh_clear()
d['names'] = np.array([g.name for g in body.vertex_groups]); W = np.zeros((len(body.data.vertices), len(body.vertex_groups)), np.float32)
for v in body.data.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
c = np.empty(len(body.data.vertices) * 3); body.data.vertices.foreach_get('co', c); d['rest'] = c.reshape(-1, 3); d['W'] = W; np.savez(out, **d)
