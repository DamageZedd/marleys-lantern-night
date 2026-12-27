# Step 3: soft shading, one mesh, a skeleton, poses, and the file for the game.
import bpy, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
k1 = bpy.app.driver_namespace['k1']; S, C, faces, src = k1['S'], k1['C'], k1['faces'], k1['src']; k1['express']('')
for o in [o for o in bpy.data.objects if o.name in ('K_rig', 'K_tmp', 'Kaitlyn')]: bpy.data.objects.remove(o)
for a in list(bpy.data.actions):
    if a.name.startswith('K_'): bpy.data.actions.remove(a)
X, Y, Z = C.T
def mid(x, z, r=.05):  # the middle of an arm or leg near a point
    m = (np.abs(X - x) < r) & (np.abs(Z - z) < .03); return np.array((x, (Y[m].min() + Y[m].max()) / 2, z))
arm = C[(X > .12) & (Z < 1.3) & (Z > .74) & (X + (Z - .75) * .0 > .16)]
sh, el, wr = mid(.137, 1.262), mid(.247, 1.075), mid(.324, .915, .04); tip = C[(X > .22) & (Z > .6)][np.argmin(C[(X > .22) & (Z > .6)][:, 2])]
handv = C[(X > .27) & (Z < wr[2]) & (Z > .6)]; hd = tip - wr; hd /= np.linalg.norm(hd); _, _, pc = np.linalg.svd(handv - handv.mean(0)); palm = pc[2] * (-1 if pc[2][0] > 0 else 1)
print('joints', sh.round(3), el.round(3), wr.round(3), tip.round(3), 'palm', palm.round(2))
J = {'hips': ((0, .01, .86), (0, .01, .97), None), 'spine': ((0, .01, .97), (0, .015, 1.12), 'hips'), 'chest': ((0, .015, 1.12), (0, .02, 1.29), 'spine'), 'neck': ((0, .02, 1.29), (0, .005, 1.36), 'chest'), 'head': ((0, .005, 1.36), (0, 0, 1.62), 'neck')}
for s, k in ((1, 'L'), (-1, 'R')):
    f = lambda p: tuple(np.array(p) * (s, 1, 1))
    J.update({'arm' + k: (f(sh), f(el), 'chest'), 'fore' + k: (f(el), f(wr), 'arm' + k), 'hand' + k: (f(wr), f(tip), 'fore' + k), 'thigh' + k: (f((.085, .0, .84)), f((.088, -.015, .46)), 'hips'), 'shin' + k: (f((.088, -.015, .46)), f((.088, .02, .08)), 'thigh' + k), 'foot' + k: (f((.088, .02, .08)), f((.10, -.12, .02)), 'shin' + k), 'eye' + k: (f(k1['EL']), f(k1['EL'] + (0, -.05, 0)), 'head')})
ar = bpy.data.armatures.new('K_rig'); rig = bpy.data.objects.new('K_rig', ar); S.collection.objects.link(rig); vl = bpy.context.view_layer
for o in vl.objects: o.select_set(False)
vl.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in J.items():
    b = ar.edit_bones.new(n); b.head, b.tail = h, t; b.parent = ar.edit_bones[p] if p else None; b.use_deform = not n.startswith('eye')
bpy.ops.object.mode_set(mode='OBJECT')
# weights from the whole body, then copied to every piece
tmp_me = bpy.data.meshes.new('K_tmp'); tmp_me.from_pydata([tuple(v) for v in C], [], faces); tmp = bpy.data.objects.new('K_tmp', tmp_me); S.collection.objects.link(tmp)
rig.select_set(True); tmp.select_set(True); vl.objects.active = rig; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names = [n for n in J if not n.startswith('eye')]; W = np.zeros((len(C), len(names))); idx = {g.index: names.index(g.name) for g in tmp.vertex_groups if g.name in names}
for v in tmp_me.vertices:
    for g in v.groups:
        if g.group in idx: W[v.index, idx[g.group]] = g.weight
W[(Z > 1.375)] = 0; W[(Z > 1.375), names.index('head')] = 1; none = W.sum(1) < 1e-4
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); hold = np.clip((-.040 - Y) / .03, 0, 1) * np.clip((Z - 1.315) / .015, 0, 1); hold = np.maximum(hold, np.clip((Z - 1.345) / .03, 0, 1))  # the whole face follows the head
W *= (1 - hold)[:, None]; W[:, names.index('head')] += hold; print('unweighted', none.sum())
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); bpy.data.objects.remove(tmp)
for k in 'LR': ar.bones['eye' + k].use_deform = True
from mathutils.kdtree import KDTree
kd = KDTree(len(C)); [kd.insert(Vector(v), i) for i, v in enumerate(C) if not none[i]]; kd.balance()
parts = [o for o in S.objects if o.name.startswith('Kf_')]
# soft shadows where parts touch, stored in the colors
VV, FF = [], []
for o in parts:
    if o.name.startswith(('Kf_brow', 'Kf_lash', 'Kf_under')): continue  # these move with the face and must leave no mark
    b = len(VV); VV += [o.location + v.co for v in o.data.vertices]; FF += [tuple(b + i for i in p.vertices) for p in o.data.polygons]
tree = BVHTree.FromPolygons(VV, FF); rng = np.random.default_rng(1); D = rng.normal(size=(20, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
for o in parts:
    m = o.data; ao = np.ones(len(m.vertices)); kind = o.name[3:]
    if not kind.startswith(('eye', 'teeth', 'ring', 'lash', 'brow', 'mouth', 'under')):
        for v in m.vertices:
            n = v.normal; p = o.location + v.co + n * .0025; hit = 0
            for d in D:
                q = Vector(d); q = q if q.dot(n) > 0 else -q
                if tree.ray_cast(p, q, .10)[0]: hit += 1
            ao[v.index] = 1 - hit / len(D)
        low = .68 if kind.startswith('hair') else .5; ao = low + (1 - low) * np.clip(ao * 1.15, 0, 1)
    if kind.startswith('teeth'): ao = np.array([1 - .55 * min(1, (abs(v.co.x) / .04) ** 3) for v in m.vertices])
    lv = np.empty(len(m.loops), int); m.loops.foreach_get('vertex_index', lv); a = m.attributes['Col']; c = np.empty(len(lv) * 4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4); f = ao[lv][:, None]
    c[:, :3] *= f if not kind.startswith(('body', 'face')) else np.stack([f[:, 0] ** .72, f[:, 0], f[:, 0] ** 1.1], 1); a.data.foreach_set('color', c.ravel())
    m.transform(Matrix.Translation(o.location)) if o.location.length > 0 else None; o.location = (0, 0, 0)
    for g in names + ['eyeL', 'eyeR']: o.vertex_groups.new(name=g)
    for v in m.vertices:
        if kind.startswith('eye'): o.vertex_groups[kind[:4]].add([v.index], 1, 'REPLACE'); continue
        if kind.startswith(('hair', 'brow', 'lash', 'teeth', 'tongue', 'ring', 'mouth', 'under')):
            t = min(1, max(0, (1.33 - v.co.z) / .16)) * .60 if kind == 'hair' else 0; o.vertex_groups['head'].add([v.index], 1 - t, 'REPLACE')
            if t: o.vertex_groups['chest'].add([v.index], t, 'REPLACE')
            continue
        near = kd.find_n(v.co, 3); ws = sum(W[i] / (d + 1e-4) for _, i, d in near); ws /= ws.sum(); top = np.argsort(-ws)[:4]
        for j in top:
            if ws[j] > .01: o.vertex_groups[names[j]].add([v.index], float(ws[j] / ws[top].sum()), 'REPLACE')
# one mesh; few materials
LOOK = {'under': 'skin', 'body': 'skin', 'face': 'skin', 'eye': 'eye', 'hair': 'hair', 'brow': 'hair', 'lash': 'cloth', 'top': 'cloth', 'jeans': 'cloth', 'shoe': 'cloth', 'teeth': 'gloss', 'tongue': 'gloss', 'ring': 'gloss', 'mouth': 'mouth'}
for o in parts:
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    o.data.materials[0] = k1['paint']('K_' + next(v for q, v in LOOK.items() if o.name[3:].startswith(q)))
for o in vl.objects: o.select_set(False)
body = bpy.data.objects['Kf_body']
for o in parts: o.hide_set(False); o.select_set(True)
hm = bpy.data.materials['K_hair']; NT = hm.node_tree
if not any(x.type == 'TEX_IMAGE' for x in NT.nodes):
    bs_ = next(x for x in NT.nodes if x.type == 'BSDF_PRINCIPLED'); at_ = next(x for x in NT.nodes if x.type == 'ATTRIBUTE'); ti = NT.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load('C:/ModelLab/out/hair_strands.png'); mx = NT.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'
    NT.links.new(ti.outputs[0], mx.inputs[0]); NT.links.new(at_.outputs['Color'], mx.inputs[1]); NT.links.new(mx.outputs[0], bs_.inputs['Base Color']); tn = NT.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load('C:/ModelLab/out/hair_strands_normal.png'); tn.image.colorspace_settings.name = 'Non-Color'; nm = NT.nodes.new('ShaderNodeNormalMap'); NT.links.new(tn.outputs[0], nm.inputs['Color']); NT.links.new(nm.outputs[0], bs_.inputs['Normal'])
vl.objects.active = body; bpy.ops.object.join(); body.name = 'Kaitlyn'; body.data.name = 'Kaitlyn'; body.parent = rig; mod = body.modifiers.new('rig', 'ARMATURE'); mod.object = rig
# --- poses
rest = {b.name: b.matrix_local.copy() for b in ar.bones}
def rot_to(a, b): return Vector(a).normalized().rotation_difference(Vector(b).normalized()).to_matrix()
def frame(d, n): d = Vector(d).normalized(); n = Vector(n); n = (n - d * n.dot(d)).normalized(); return Matrix((d, n, d.cross(n))).transposed()
def pose(name, hands, elbows, dirs, palms, lean=0, tilt=(0, 0, 0)):
    act = bpy.data.actions.new('K_' + name); rig.animation_data_create(); rig.animation_data.action = act
    R = {}  # turn of each bone, in the model's axes
    E = lambda x, y, z: Matrix.Rotation(z, 3, 'Z') @ Matrix.Rotation(y, 3, 'Y') @ Matrix.Rotation(x, 3, 'X')
    R['hips'] = Matrix.Identity(3); R['spine'] = E(lean * .5, 0, 0); R['chest'] = E(lean, 0, 0); R['neck'] = E(lean + tilt[0] * .4, tilt[1] * .4, tilt[2] * .4); R['head'] = E(*tilt)
    at = {'hips': Vector(J['hips'][0])}
    for n in ('spine', 'chest', 'neck', 'head'): p = J[n][2]; at[n] = at[p] + R[p] @ (Vector(J[n][0]) - Vector(J[p][0]))
    for s, k in ((1, 'L'), (-1, 'R')):
        M = lambda p: Vector((p[0] * s, p[1], p[2])); a, f, h = 'arm' + k, 'fore' + k, 'hand' + k; i = 0 if s > 0 else -1
        shp = at['chest'] + R['chest'] @ (Vector(J[a][0]) - Vector(J['chest'][0])); l1, l2 = (Vector(J[a][1]) - Vector(J[a][0])).length, (Vector(J[f][1]) - Vector(J[f][0])).length; goal = M(hands[i]); v = goal - shp; d = min(v.length, (l1 + l2) * .995); v.normalize()
        x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); y = math.sqrt(max(0, l1 * l1 - x * x)); bend = M(elbows[i]) - shp; bend = (bend - v * bend.dot(v)).normalized(); elb = shp + v * x + bend * y; wrp = shp + v * d
        R[a] = rot_to(Vector(J[a][1]) - Vector(J[a][0]), elb - shp); swing = rot_to(R[a] @ (Vector(J[f][1]) - Vector(J[f][0])), wrp - elb) @ R[a]
        P0 = Vector((palm[0] * s, palm[1], palm[2])); want = frame(M(dirs[i]), M(palms[i])) @ frame(Vector(J[h][1]) - Vector(J[h][0]), P0).transposed(); R[h] = want
        ax = (wrp - elb).normalized(); a0, a1 = swing @ P0, want @ P0; a0 = (a0 - ax * a0.dot(ax)).normalized(); a1 = (a1 - ax * a1.dot(ax)).normalized(); tw = math.atan2(ax.dot(a0.cross(a1)), a0.dot(a1)); R[f] = Matrix.Rotation(tw * .6, 3, ax) @ swing
        R['thigh' + k] = rot_to(Vector(J['thigh' + k][1]) - Vector(J['thigh' + k][0]), M((.25, -1, -.12))); R['shin' + k] = rot_to(Vector(J['shin' + k][1]) - Vector(J['shin' + k][0]), M((.02, .12, -1))); R['foot' + k] = Matrix.Identity(3); R['eye' + k] = R['head']
    for n, (h, t, p) in J.items():
        rel = (R[p].transposed() if p else Matrix.Identity(3)) @ R[n]; b = rest[n].to_3x3(); pb = rig.pose.bones[n]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (b.transposed() @ rel @ b).to_quaternion()
        for fr in (1, 2): pb.keyframe_insert('rotation_quaternion', frame=fr)
    act.use_fake_user = True; return act
UP, IN, DOWN = (0, -.15, 1), (-1, 0, 0), (0, 0, -1)
pose('rest', [(.045, -.225, 1.083), (.085, -.250, 1.083)], [(.30, -.02, 1.02)] * 2, [(-.75, -.55, -.02), (-.55, -.8, -.02)], [DOWN] * 2, .04, (-.33, 0, .05))
pose('clapA', [(.028, -.225, 1.225)] * 2, [(.32, -.05, 1.0)] * 2, [(-.12, -.45, .9)] * 2, [IN] * 2, -.02, (-.30, .06, .03))
pose('clapB', [(.100, -.215, 1.235)] * 2, [(.34, -.05, 1.0)] * 2, [(.10, -.45, .9)] * 2, [(-1, -.1, 0)] * 2, -.02, (-.30, .03, .03))
pose('worry', [(.116, -.122, 1.258)] * 2, [(.24, -.16, 1.0)] * 2, [(-.10, .02, 1)] * 2, [(-.9, .42, 0)] * 2, .04, (-.24, 0, .04))
k1['bpy'].app.driver_namespace['pose_set'] = lambda n: setattr(rig.animation_data, 'action', bpy.data.actions['K_' + n])
def face(n):
    for kb in body.data.shape_keys.key_blocks[1:]: kb.value = 1.0 if kb.name == n else 0
bpy.app.driver_namespace['face_set'] = face
print('rigged', len(body.data.vertices), 'points', len(body.data.polygons), 'faces', [m.name for m in body.data.materials])

exec(compile(open('C:/ModelLab/build/haircheck.py').read(), 'hc', 'exec')); run(body, rig, S)
rig.animation_data.action = None
for a in ('rest', 'clapA', 'clapB', 'worry'):
    t = rig.animation_data.nla_tracks.new(); t.name = a; act = bpy.data.actions['K_' + a]; st = t.strips.new(a, 1, act); st.name = a; t.mute = False
for o in vl.objects: o.select_set(o in (rig, body))
vl.objects.active = body; body.data.color_attributes.active_color_name = 'Col'; body.data.color_attributes.render_color_index = body.data.color_attributes.find('Col'); face('')
bpy.ops.export_scene.gltf(filepath='C:/ModelLab/out/kaitlyn_full.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_morph=True, export_morph_normal=True, export_try_sparse_sk=True, export_try_omit_sparse_sk=True, export_vertex_color='ACTIVE', export_yup=True, export_apply=False, export_attributes=False, export_texcoords=True, export_image_format='NONE', export_meshopt_compression_enable=True, export_force_sampling=False, export_optimize_animation_size=True)
import os; print('exported', os.path.getsize('C:/ModelLab/out/kaitlyn_full.glb') // 1024, 'KB')
for t in rig.animation_data.nla_tracks: t.mute = True
bpy.ops.wm.save_as_mainfile(filepath='C:/ModelLab/build/kaitlyn.blend', copy=True)
