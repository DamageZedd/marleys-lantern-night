# Counts hair points that end up inside the arms or torso in each pose, and saves the posed arms for the hair step.
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
def run(body, rig, S):
    m = body.data; print('triangles', sum(len(p.vertices) - 2 for p in m.polygons)); names = {g.index: g.name for g in body.vertex_groups}
    dom = [names[max(v.groups, key=lambda g: g.weight).group] if v.groups else '' for v in m.vertices]
    mats = [x.name for x in m.materials]; hair = set()
    for p in m.polygons:
        if mats[p.material_index] == 'K_hair': hair.update(p.vertices)
    hair = [i for i in hair if m.vertices[i].co.z < 1.40]
    limb = lambda f: all(dom[i][:-1] in ('arm', 'fore', 'hand') for i in f.vertices) and mats[f.material_index] == 'K_skin'
    arms = [tuple(p.vertices) for p in m.polygons if limb(p)]; save = {}
    for a in ('rest', 'clapA', 'clapB', 'worry'):
        act = bpy.data.actions['K_' + a]; rig.animation_data.action = act; rig.animation_data.action_slot = act.slots[0]; S.frame_set(1); bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get(); e = body.evaluated_get(dg); em = e.to_mesh(); V = [v.co.copy() for v in em.vertices]; e.to_mesh_clear()
        T = BVHTree.FromPolygons(V, arms); bad = []
        for i in hair:
            h, n, _, d = T.find_nearest(V[i], .06)
            if h is not None and (V[i] - h).dot(n) < 0: bad.append(d)
        print('overlap', a, len(bad), 'of', len(hair), 'deepest mm', round(1000 * max(bad, default=0), 1), 'over 3mm', sum(d > .003 for d in bad))
        used = sorted({i for f in arms for i in f}); at = {i: k for k, i in enumerate(used)}
        save[a + '_v'] = np.array([V[i] for i in used]); save[a + '_f'] = np.array([[at[i] for i in (f + f[-1:])[:4]] for f in arms])
        solid = [tuple(p.vertices) for p in m.polygons if (mats[p.material_index] == 'K_skin' or (mats[p.material_index] == 'K_cloth' and m.vertices[p.vertices[0]].co.z < 1.36)) and m.vertices[p.vertices[0]].co.z > .9]
        us = sorted({i for f in solid for i in f}); at2 = {i: k for k, i in enumerate(us)}; save[a + '_bv'] = np.array([V[i] for i in us]); save[a + '_bf'] = np.array([[at2[i] for i in (f + f[-1:])[:4]] for f in solid])
        for b in ('head', 'chest'): save[a + '_' + b] = np.array(rig.pose.bones[b].matrix @ rig.data.bones[b].matrix_local.inverted())
    np.savez('C:/ModelLab/build/arms.npz', **save)
