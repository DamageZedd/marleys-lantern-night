# Step 3 for Marley: skeleton, poses, and the file for the game.
import bpy, math, os
import numpy as np
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
m2 = bpy.app.driver_namespace['m2']; S, C, F, HC, T, nose = (m2[k] for k in ('S', 'C', 'F', 'HC', 'tail', 'nose')); vl = bpy.context.view_layer
for a in list(bpy.data.actions):
    if a.name.startswith('M_'): bpy.data.actions.remove(a)
J = {'hips': ((0, .36, .86), (0, .10, .86), None), 'spine': ((0, .10, .86), (0, -.16, .87), 'hips'), 'chest': ((0, -.16, .87), (0, -.38, .93), 'spine'), 'neck': ((0, -.38, .93), (0, -.55, 1.12), 'chest'), 'head': ((0, -.55, 1.12), (0, -.60, 1.50), 'neck')}
for i in range(6): J[f'tail{i}'] = (tuple(T[i]), tuple(T[i + 1]), f'tail{i - 1}' if i else 'hips')
for s, k in ((1, 'L'), (-1, 'R')):
    f = lambda *p: (p[0] * s, p[1], p[2]); b = .05 * s
    J.update({'ear' + k: (f(.20, -.70, 1.42), f(.27, -.72, 1.60), 'head'), 'arm' + k: (f(.105, -.40, .78), f(.095, -.385, .45), 'chest'), 'fore' + k: (f(.095, -.385, .45), f(.115, -.45, .14), 'arm' + k), 'paw' + k: (f(.115, -.45, .14), f(.122, -.56, .04), 'fore' + k),
        'thigh' + k: (f(.13, .36, .74), f(.135, .21 + b * .3, .46), 'hips'), 'shin' + k: (f(.135, .21 + b * .3, .46), f(.165, .43 + b, .26), 'thigh' + k), 'foot' + k: (f(.165, .43 + b, .26), f(.19, .40 + b, .08), 'shin' + k), 'toe' + k: (f(.19, .40 + b, .08), f(.20, .28 + b, .03), 'foot' + k)})
ar = bpy.data.armatures.new('M_rig'); rig = bpy.data.objects.new('M_rig', ar); S.collection.objects.link(rig)
vl.update()
for o in [x for x in vl.objects if x]: o.select_set(False)
vl.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in J.items(): b = ar.edit_bones.new(n); b.head, b.tail = h, t; b.parent = ar.edit_bones[p] if p else None; b.use_deform = n[:3] not in ('eye', 'lid', 'low')
bpy.ops.object.mode_set(mode='OBJECT')
body = bpy.data.objects['Mz_body']; rig.select_set(True); body.select_set(True); vl.objects.active = rig; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
vg = {g.name: g for g in body.vertex_groups}
q = C - HC; hold = np.clip((C[:, 2] - (nose[2] - .16) - np.clip((C[:, 1] + .72) * .55, 0, .3)) / .09, 0, 1) * np.clip((-.36 - C[:, 1]) / .09, 0, 1)  # the face moves as one piece
for i, h in enumerate(hold):
    if h > .01:
        near_ear = [g.group for g in body.data.vertices[i].groups if body.vertex_groups[g.group].name.startswith('ear')]
        if C[i][2] > 1.44 and near_ear: continue
        for g in list(body.data.vertices[i].groups): body.vertex_groups[g.group].add([i], g.weight * (1 - h), 'REPLACE')
        w0 = next((g.weight for g in body.data.vertices[i].groups if g.group == vg['head'].index), 0); vg['head'].add([i], min(1, w0 + h), 'REPLACE')
body.modifiers.clear(); body.parent = None
parts = [o for o in S.objects if o.name.startswith('Mz_')]
for o in parts:
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    if o is not body: g = o.vertex_groups.new(name='head'); g.add(range(len(o.data.vertices)), 1, 'REPLACE')
fm = bpy.data.materials['M_fur']; NT = fm.node_tree
if not any(x.type == 'TEX_IMAGE' for x in NT.nodes):
    bs = next(x for x in NT.nodes if x.type == 'BSDF_PRINCIPLED'); at = next(x for x in NT.nodes if x.type == 'ATTRIBUTE'); ti = NT.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load('C:/ModelLab/out/fur.png'); mx = NT.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; NT.links.new(ti.outputs[0], mx.inputs[0]); NT.links.new(at.outputs['Color'], mx.inputs[1]); NT.links.new(mx.outputs[0], bs.inputs['Base Color'])
    tn = NT.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load('C:/ModelLab/out/fur_normal.png'); tn.image.colorspace_settings.name = 'Non-Color'; nm = NT.nodes.new('ShaderNodeNormalMap'); NT.links.new(tn.outputs[0], nm.inputs['Color']); NT.links.new(nm.outputs[0], bs.inputs['Normal'])
for o in [x for x in vl.objects if x]: o.select_set(o in parts)
vl.objects.active = body; bpy.ops.object.join(); body.name = body.data.name = 'Marley'; body.parent = rig; body.modifiers.new('rig', 'ARMATURE').object = rig
# --- poses: which way each bone points, as (forward -y, up z) or with a sideways part first
rest = {b.name: b.matrix_local.copy() for b in ar.bones}; ORDER = list(J)
def pose(name, d, ears=0, lids=0, lows=0, nod=0, turn=0):
    act = bpy.data.actions.new('M_' + name); rig.animation_data_create(); rig.animation_data.action = act; R = {}
    for n in ORDER:
        h, t, p = J[n]; base = R[p].copy() if p else Matrix.Identity(3); r0 = (Vector(t) - Vector(h)).normalized(); key = n if n in d else n[:-1] if n[:-1] in d and n[-1] in 'LR' else None
        if key: v = d[key]; v = Vector((0, *v)) if len(v) == 2 else Vector(v); R[n] = r0.rotation_difference(v.normalized()).to_matrix()
        elif n == 'head': R[n] = Matrix.Rotation(turn, 3, 'Z') @ Matrix.Rotation(nod, 3, 'X')
        elif n[:3] == 'ear': s = 1 if n[-1] == 'L' else -1; R[n] = base @ Matrix.Rotation(ears * s, 3, 'Y') @ Matrix.Rotation(-abs(ears) * .6, 3, 'X')
        elif n[:3] == 'lid': R[n] = base @ Matrix.Rotation(lids, 3, 'X')
        elif n[:3] == 'low': R[n] = base @ Matrix.Rotation(-lows, 3, 'X')
        elif n[:3] in ('arm', 'thi'): R[n] = Matrix.Identity(3)
        else: R[n] = base
    for n in ORDER:
        p = J[n][2]; rel = (R[p].transposed() if p else Matrix.Identity(3)) @ R[n]; b = rest[n].to_3x3(); pb = rig.pose.bones[n]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (b.transposed() @ rel @ b).to_quaternion(); pb.location = (0, 0, 0)
    vl.update(); dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg).to_mesh(); co = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get('co', co); co = co.reshape(-1, 3); low = co[:, 2].min(); feet = co[co[:, 2] < low + .06]; shift = Vector((0, -(feet[:, 1].min() + feet[:, 1].max()) / 2, -low)); body.evaluated_get(dg).to_mesh_clear()
    rig.pose.bones['hips'].location = rest['hips'].to_3x3().transposed() @ shift
    for n in ORDER:
        for fr in (1, 2): rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=fr); 
    for fr in (1, 2): rig.pose.bones['hips'].keyframe_insert('location', frame=fr)
    act.use_fake_user = True
SIDE = .0
UPTAIL = {'tail0': (.55, .83), 'tail1': (.30, .95), 'tail2': (.10, 1), 'tail3': (.05, 1), 'tail4': (.20, .98), 'tail5': (.55, .83)}
WAG = {'tail0': (.92, .38), 'tail1': (.80, .60), 'tail2': (.62, .78), 'tail3': (.45, .9), 'tail4': (.30, .95), 'tail5': (.50, .86)}
FLOOR = {'tail0': (0, .72, -.69), 'tail1': (.35, .90, -.22), 'tail2': (.72, .68, 0), 'tail3': (.98, .15, 0), 'tail4': (.90, -.42, .05), 'tail5': (.62, -.76, .18)}
pose('stand', dict(WAG))
pose('sit', {'hips': (-.52, .85), 'spine': (-.50, .87), 'chest': (-.40, .92), 'neck': (-.30, .95), 'arm': (.10, -1), 'fore': (-.06, -1), 'paw': (-.95, -.4), 'thigh': (-.92, .28), 'shin': (.66, -.75), 'foot': (-.96, -.28), 'toe': (-1, -.06), **FLOOR}, nod=-.40)
leg = lambda a, f, p: (a, f, p)
def walk(fl, fr, bl, br, up): return {**WAG, 'spine': (-1, .06 + up), 'chest': (-.97, .22), 'neck': (-.62, .78), 'armL': fl[0], 'foreL': fl[1], 'pawL': fl[2], 'armR': fr[0], 'foreR': fr[1], 'pawR': fr[2], 'thighL': bl[0], 'shinL': bl[1], 'footL': bl[2], 'toeL': bl[3], 'thighR': br[0], 'shinR': br[1], 'footR': br[2], 'toeR': br[3]}
AF, AB, AL, AS = ((-.42, -.90), (-.46, -.89), (-.9, -.42)), ((.42, -.90), (.30, -.95), (-.55, -.83)), ((-.25, -.97), (.55, -.83), (-.2, -.98)), ((.05, -1), (-.10, -1), (-.85, -.5))
HF, HB, HL, HS = ((-.75, -.66), (.42, -.9), (-.45, -.89), (-.95, -.3)), ((.10, -1), (.90, -.44), (.25, -.97), (-.75, -.66)), ((-.80, -.6), (.92, -.38), (.05, -1), (-.5, -.86)), ((-.42, -.9), (.74, -.67), (-.28, -.96), (-.95, -.3))
pose('walk0', walk(AF, AB, HB, HF, 0)); pose('walk1', walk(AS, AL, HL, HS, .05)); pose('walk2', walk(AB, AF, HF, HB, 0)); pose('walk3', walk(AL, AS, HS, HL, .05))
pose('crouch', {**WAG, 'hips': (-1, -.20), 'spine': (-1, -.05), 'chest': (-.96, .10), 'neck': (-.80, .60), 'arm': (.62, -.78), 'fore': (-.62, -.78), 'paw': (-.95, -.3), 'thigh': (-.98, .02), 'shin': (.93, -.36), 'foot': (-.42, -.90), 'toe': (-1, -.1)}, ears=.12)
pose('leap', {'hips': (-.90, .44), 'spine': (-.93, .36), 'chest': (-.95, .30), 'neck': (-.78, .62), 'arm': (-.80, -.60), 'fore': (-.96, -.28), 'paw': (-1, -.05), 'thigh': (.30, -.95), 'shin': (.90, -.42), 'foot': (.72, -.69), 'toe': (.50, -.86), 'tail0': (.95, .10), 'tail1': (.96, .20), 'tail2': (.92, .35), 'tail3': (.85, .5), 'tail4': (.75, .66), 'tail5': (.7, .7)}, ears=.22)
pose('land', {**UPTAIL, 'hips': (-.93, -.36), 'spine': (-.95, -.30), 'chest': (-.98, -.12), 'neck': (-.72, .70), 'arm': (-.18, -.98), 'fore': (-.34, -.94), 'paw': (-.9, -.4), 'thigh': (-.80, -.6), 'shin': (.90, -.42), 'foot': (-.10, -.99), 'toe': (-.8, -.6)})
pose('swat', {**WAG, 'hips': (-.97, .22), 'spine': (-.95, .28), 'chest': (-.90, .42), 'neck': (-.70, .72), 'armL': (-.92, -.30), 'foreL': (-.99, -.05), 'pawL': (-.85, -.52), 'armR': (.05, -1), 'foreR': (-.12, -1), 'pawR': (-.9, -.4), 'thigh': (-.75, -.66), 'shin': (.80, -.6), 'foot': (-.30, -.95), 'toe': (-1, -.2)}, ears=.1)
pose('worried', {**UPTAIL, 'hips': (-.93, .36), 'spine': (-1, .06), 'chest': (-.95, -.22), 'neck': (-.55, .83)}, ears=.5, nod=-.28, turn=-.75)
pose('sleep', {'hips': (-1, .02), 'spine': (-1, .04), 'chest': (-.98, .10), 'neck': (-.88, .47), 'arm': (.42, -.9), 'fore': (-1, .02), 'paw': (-1, -.05), 'thigh': (-.97, .12), 'shin': (.97, -.20), 'foot': (-1, -.04), 'toe': (-1, 0), 'tail0': (.30, .85, -.42), 'tail1': (.72, .66, -.15), 'tail2': (.96, .10, 0), 'tail3': (.72, -.69, 0), 'tail4': (.25, -.97, 0), 'tail5': (-.1, -.99, .05)}, ears=.3, lids=1.18, lows=.30, nod=-.10)
POSES = ['stand', 'sit', 'walk0', 'walk1', 'walk2', 'walk3', 'crouch', 'leap', 'land', 'swat', 'worried', 'sleep']
rig.animation_data.action = None
for a in POSES: t = rig.animation_data.nla_tracks.new(); t.name = a; st = t.strips.new(a, 1, bpy.data.actions['M_' + a]); st.name = a
for o in [x for x in vl.objects if x]: o.select_set(o in (rig, body))
vl.objects.active = body; body.data.color_attributes.active_color_name = 'Col'; body.data.color_attributes.render_color_index = body.data.color_attributes.find('Col')
bpy.ops.export_scene.gltf(filepath='C:/ModelLab/out/marley_full.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_vertex_color='ACTIVE', export_morph=True, export_morph_normal=False, export_yup=True, export_image_format='NONE', export_meshopt_compression_enable=True, export_force_sampling=False, export_optimize_animation_size=True)
print('exported', os.path.getsize('C:/ModelLab/out/marley_full.glb') // 1024, 'KB', len(body.data.polygons), 'faces')
for t in rig.animation_data.nla_tracks: t.mute = True
bpy.app.driver_namespace['mpose'] = lambda n: setattr(rig.animation_data, 'action', bpy.data.actions['M_' + n])
bpy.ops.wm.save_as_mainfile(filepath='C:/ModelLab/build/marley.blend', copy=True, check_existing=False)
