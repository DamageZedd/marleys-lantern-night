# Marley's extra poses: an eight step cat walk with planted paws, washing, stretching, loafing and kneading.
# Reads marley_v31.blend (from m6_sculpt.py), shapes the body with m7_body.py, adds the poses, writes marley.blend and out/marley_full.glb. SHEET=file.png also draws every pose.
import bpy, math, os
import numpy as np
from mathutils import Vector, Matrix
bpy.ops.wm.open_mainfile(filepath='C:/ModelLab/build/marley_v31.blend'); S = bpy.data.scenes['MarleyFinal']; bpy.context.window.scene = S; vl = S.view_layers[0]
body, rig = bpy.data.objects['Marley'], bpy.data.objects['M_rig']; ar = rig.data
for x in vl.objects: x.select_set(False)
J = {b.name: (Vector(b.head_local), Vector(b.tail_local), b.parent.name if b.parent else None) for b in ar.bones}; ORDER = []
def visit(b): ORDER.append(b.name); [visit(c) for c in b.children]
[visit(b) for b in ar.bones if not b.parent]
rest = {b.name: b.matrix_local.copy() for b in ar.bones}; I3 = Matrix.Identity(3)
exec(compile(open('C:/ModelLab/build/m7_body.py').read(), 'm7_body', 'exec'))
KNEE = {'arm': Vector((0, 1, .1)), 'thigh': Vector((0, -1, .2))}
def solve(d, ears=0, nod=0, turn=0, tilt=0, reach=None):
    """Turns every bone the way `d` says. `reach` puts the end of a lower leg on a spot: {'foreL': (place, which way the paw points)}."""
    R, H = {}, {}; reach = reach or {}
    def head_of(n): h, t, p = J[n]; return H[p] + R[p] @ (h - J[p][0]) if p else h.copy()
    for n in ORDER:
        h, t, p = J[n]; H[n] = head_of(n); base = R[p].copy() if p else I3.copy(); r0 = (t - h).normalized(); key = n if n in d else n[:-1] if n[:-1] in d and n[-1] in 'LR' else None
        lower = {'arm': 'fore', 'thigh': 'shin'}.get(n[:-1], '') + n[-1]
        if lower in reach:
            goal = reach[lower][0]; goal = Vector(goal(R, H) if callable(goal) else goal); l1, l2 = (t - h).length, (J[lower][1] - J[lower][0]).length; v = goal - H[n]; D = min(v.length, (l1 + l2) * .998); v.normalize()
            a = math.acos(max(-1, min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))); pole = Vector(reach[lower][1]) if len(reach[lower]) > 1 else KNEE[n[:-1]]; pole = (pole - v * pole.dot(v)).normalized(); joint = H[n] + v * (l1 * math.cos(a)) + pole * (l1 * math.sin(a)); end = H[n] + v * D
            R[n] = r0.rotation_difference((joint - H[n]).normalized()).to_matrix(); d = {**d, lower: tuple((end - joint).normalized())}
        elif key: v = d[key]; v = Vector((0, *v)) if len(v) == 2 else Vector(v); R[n] = r0.rotation_difference(v.normalized()).to_matrix()
        elif n == 'head': R[n] = Matrix.Rotation(turn, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'Y') @ Matrix.Rotation(nod, 3, 'X')
        elif n[:3] == 'ear': s = 1 if n[-1] == 'L' else -1; R[n] = base @ Matrix.Rotation(ears * s, 3, 'Y') @ Matrix.Rotation(-abs(ears) * .6, 3, 'X')
        elif n[:3] in ('arm', 'thi'): R[n] = I3.copy()
        else: R[n] = base
    return R, H
def lowest():
    vl.update(); ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = ev.to_mesh(); co = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', co); ev.to_mesh_clear(); return co.reshape(-1, 3)
def pose(name, d, shift=None, **more):
    old = bpy.data.actions.get('M_' + name)
    if old: [rig.animation_data.nla_tracks.remove(t) for t in list(rig.animation_data.nla_tracks) if t.name == name]; bpy.data.actions.remove(old)
    act = bpy.data.actions.new('M_' + name); rig.animation_data.action = act; R, H = solve(d, **more)
    for n in ORDER:
        p = J[n][2]; rel = (R[p].transposed() if p else I3) @ R[n]; b = rest[n].to_3x3(); pb = rig.pose.bones[n]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (b.transposed() @ rel @ b).to_quaternion(); pb.location = (0, 0, 0)
    if shift is None: co = lowest(); low = co[:, 2].min(); feet = co[co[:, 2] < low + .06]; shift = (0, -(feet[:, 1].min() + feet[:, 1].max()) / 2, -low)
    rig.pose.bones['hips'].location = rest['hips'].to_3x3().transposed() @ Vector(shift)
    for n in ORDER: [rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=f) for f in (1, 2)]
    [rig.pose.bones['hips'].keyframe_insert('location', frame=f) for f in (1, 2)]
    act.use_fake_user = True; NEW.append(name); return R, H
NEW = []
for t in list(rig.animation_data.nla_tracks):
    t.mute = True
    if t.name in ('walk0', 'walk1', 'walk2', 'walk3', 'sit', 'sleep', 'crouch'): rig.animation_data.nla_tracks.remove(t)
ease = lambda x: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, x)))
mix = lambda a, b, k: a + (b - a) * k
# --- the walk. One paw at a time: back left, front left, back right, front right. A paw on the table moves straight back at an even speed.
DUTY, STEPS, CYCLE = .64, 8, .80
A_ = DUTY * CYCLE / 2; DROP = -.055
def foot(front, s_on, k):
    """How far back, how high, and how steeply the paw points down (degrees below straight ahead)."""
    flat, push = (42, 78) if front else (66, 112)
    if s_on: return mix(-A_, A_, k), 0, mix(flat, push, ease((k - .55) / .45))
    return mix(A_, -A_, ease(k)), (.12 if front else .085) * math.sin(math.pi * k) ** .9, mix(push, 118 if front else 128, ease(k / .35)) if k < .35 else mix(118 if front else 128, flat - 8, ease((k - .35) / .65))
def walking(ph):
    d, reach = {}, {}; turn_ = 2 * math.pi * ph
    for k, off in (('L', 0), ('R', .5)):
        for front in (False, True):
            p = (ph - off - (.25 if front else 0)) % 1; on = p < DUTY; back, up, deg = foot(front, on, p / DUTY if on else (p - DUTY) / (1 - DUTY)); a = math.radians(deg); way = Vector((0, -math.cos(a), -math.sin(a))); low_, paw_ = ('fore' + k, 'paw' + k) if front else ('shin' + k, 'foot' + k); tip = J[paw_][1]; ground = Vector((tip.x * .80, tip.y + back + (.02 if front else .0), tip.z + up - DROP)); reach[low_] = (ground - way * (J[paw_][1] - J[paw_][0]).length,); d[paw_] = tuple(way)
            if not front: b = math.radians(12 if on else mix(75, 5, ease((p - DUTY) / (1 - DUTY)))); d['toe' + k] = (0, -math.cos(b), -math.sin(b))
    sway = math.sin(turn_ + .6); d.update({'hips': (.075 * sway, -1, -.01), 'spine': (-.02 * sway, -1, .06), 'chest': (-.07 * sway, -.97, .22 + .02 * math.cos(2 * turn_)), 'neck': (.02 * sway, -.66, .75), 'tail0': (.10 * sway, .42, .91), 'tail1': (.10 * sway, .20, .98), 'tail2': (.04 * sway, .04, 1), 'tail3': (-.04 * sway, -.02, 1), 'tail4': (-.10 * sway, -.24, .97), 'tail5': (-.14 * sway, -.80, .60)})
    return d, reach
for i in range(STEPS): d, r = walking(i / STEPS); pose(f'walk{i}', d, shift=(0, 0, DROP + .006 * math.cos(4 * math.pi * i / STEPS)), nod=-.05, reach=r)
# --- things a cat does while it sits
FLOOR = {'tail0': (0, .72, -.69), 'tail1': (.35, .90, -.22), 'tail2': (.72, .68, 0), 'tail3': (.98, .15, 0), 'tail4': (.90, -.42, .05), 'tail5': (.62, -.76, .18)}
SIT = {'hips': (-.50, .87), 'spine': (-.60, .80), 'chest': (-.76, .65), 'neck': (-.34, .94), 'paw': (-1, -.14), **FLOOR}
for s_, k_ in ((1, 'L'), (-1, 'R')): SIT.update({'foot' + k_: (s_ * .16, -1, -.10), 'toe' + k_: (s_ * .10, -1, -.03)})
# He rests on his haunches. First the trunk alone, to learn where the ground is, then all four legs reach for it.
trunk = np.isin(np.array([g.name for g in body.vertex_groups])[W_.argmax(1)], ('hips', 'tail0', 'thighL', 'thighR')) & fur_
pose('sit', {**SIT, 'thigh': (-.80, .30), 'shin': (.8, -.3), 'arm': (-1, 0), 'fore': (-1, 0)}, shift=(0, 0, 0)); NEW.pop(); GROUND = lowest()[trunk][:, 2].min() + .035
_, H_ = solve({**SIT, 'arm': (0, -1), 'fore': (0, -1)}); legs = {}
for s_, k_ in ((1, 'L'), (-1, 'R')):
    a_, t_ = H_['arm' + k_], H_['thigh' + k_]; legs['fore' + k_] = (Vector((s_ * .088, a_.y - .015, GROUND + .062)),); legs['shin' + k_] = (Vector((s_ * .185, a_.y + .235, GROUND + .062)), (s_ * .55, -.55, 1))
print('sit: ground', round(GROUND, 3), 'shoulder', [round(q, 3) for q in H_['armL']], 'hip', [round(q, 3) for q in H_['thighL']])
R_, H_ = solve(SIT, reach=legs)
for n in ('arm', 'fore', 'thigh', 'shin'): SIT.update({n + k_: tuple(R_[n + k_] @ (J[n + k_][1] - J[n + k_][0]).normalized()) for k_ in 'LR'})
UNDER = (0, -(H_['pawL'].y + H_['tail0'].y) / 2 - .02, -GROUND); pose('sit', SIT, shift=UNDER, nod=-.22)
HEAD = J['head'][0]
def at_face(place, way, nod, turn, tilt=0):
    """A lower leg that brings the paw to a place on the face."""
    turn_ = Matrix.Rotation(turn, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'Y') @ Matrix.Rotation(nod, 3, 'X'); w = Vector(way).normalized()
    def goal(R, H): neck = H['neck'] + R['neck'] @ (J['neck'][1] - J['neck'][0]) if 'neck' in R else None; return neck + turn_ @ (Vector(place) - HEAD) - w * .149
    return goal, w
def sit_with_paw(name, place, way, nod, turn, tilt, lean_=.05):
    # The neck has to be known before the leg, so the order of the bones is neck first.
    g, w = at_face(place, way, nod, turn, tilt); d = {**SIT, 'neck': (0, -.86, .50), 'pawL': tuple(w)}; pose(name, d, shift=UNDER, nod=nod, turn=turn, tilt=tilt, reach={'foreL': (g, (.55, -.35, -1))})
ORDER.sort(key=lambda n: (n[:3] in ('arm', 'for', 'paw')))
sit_with_paw('lick', (.030, -.955, 1.035), (-.30, -.35, .88), .30, .16, .10)
sit_with_paw('washA', (.185, -.815, 1.350), (-.35, .05, .93), .42, .10, .42)
sit_with_paw('washB', (.090, -.945, 1.130), (-.45, -.15, .85), .42, .10, .24)
def knead(side): R, H = solve(SIT); end = H['fore' + side] + R['fore' + side] @ (J['fore' + side][1] - J['fore' + side][0]); return {'fore' + side: (end + Vector((0, -.055, .115)),)}
for k in 'LR': pose('knead' + k, {**SIT, 'paw' + k: (-.45, -.90)}, shift=UNDER, nod=-.18, reach=knead(k))
# --- the big stretch: chest on the table, paws far ahead, rump in the air
pose('stretch', {'hips': (-.86, -.51), 'spine': (-.84, -.55), 'chest': (-.93, -.36), 'neck': (-.80, .60), 'arm': (-.80, -.60), 'fore': (-.985, -.17), 'paw': (-1, -.06), 'thigh': (-.22, -.97), 'shin': (.52, -.85), 'foot': (-.02, -1), 'toe': (-1, -.1), 'tail0': (.35, .94), 'tail1': (.10, 1), 'tail2': (-.15, .99), 'tail3': (-.35, .94), 'tail4': (-.62, .78), 'tail5': (-.88, .45)}, nod=-.42, ears=.22)
# --- the loaf: paws tucked away, head up, tail around him
FOLD = {'thighL': (.30, -.86, -.34), 'thighR': (-.30, -.86, -.34), 'shinL': (.12, .92, -.30), 'shinR': (-.12, .92, -.30), 'foot': (-1, -.08), 'toe': (-1, -.02)}  # back legs folded up beside him
LOAF = {'hips': (-1, .02), 'spine': (-1, .10), 'chest': (-.97, .22), 'neck': (-.44, .90), 'arm': (.93, -.36), 'fore': (-1, .03), 'paw': (.35, .20), **FOLD, 'thighL': (.34, -.92, -.10), 'thighR': (-.34, -.92, -.10), 'shinL': (.05, .96, -.24), 'shinR': (-.05, .96, -.24), 'tail0': (.30, .85, -.42), 'tail1': (.72, .66, -.15), 'tail2': (.96, .10, 0), 'tail3': (.72, -.69, 0), 'tail4': (.25, -.97, 0), 'tail5': (-.1, -.99, .05)}
pose('loaf', LOAF, nod=-.12)
CURL = {k: v for k, v in LOAF.items() if k.startswith('tail')}
pose('sleep', {'hips': (-1, -.02), 'spine': (-1, -.02), 'chest': (-.99, -.06), 'neck': (-.95, .22), 'arm': (.20, -.98), 'fore': (-1, -.02), 'paw': (-1, -.05), **FOLD, **CURL}, ears=.26, nod=.16)
# the crouch before a leap: low in front, all four paws on the table
LOW = .27; crouch = {'hips': (-1, -.10), 'spine': (-1, -.04), 'chest': (-.98, .02), 'neck': (-.90, .44), 'foot': (.02, -1), 'toe': (-1, -.1), 'paw': (-.95, -.3), 'tail0': (.96, .10), 'tail1': (.98, .02), 'tail2': (.99, .04), 'tail3': (.98, .16), 'tail4': (.92, .38), 'tail5': (.80, .60)}
pose('crouch', crouch, shift=(0, .02, -LOW), ears=.12, nod=-.06, reach={**{'fore' + k: (Vector((s * .118, -.47, LOW + .14)),) for s, k in ((1, 'L'), (-1, 'R'))}, **{'shin' + k: (Vector((s * .185, .42, LOW + .26)), (s * .25, -1, .3)) for s, k in ((1, 'L'), (-1, 'R'))}})
tr = rig.animation_data; tr.action = None
for n in NEW: t = tr.nla_tracks.new(); t.name = n; s = t.strips.new(n, 1, bpy.data.actions['M_' + n]); s.name = n
if os.environ.get('SHEET'):
    NEW = NEW[8:]
    clay = bpy.data.materials.new('clay'); clay.diffuse_color = (.55, .55, .6, 1); keep = list(body.data.materials)
    for i, x in enumerate(keep): body.data.materials[i] = clay if x.name in ('M_fur', 'M_face') else x
    hidden = {o: o.hide_render for o in S.objects}
    for o in S.objects: o.hide_render = o is not body
    S.render.engine = 'BLENDER_WORKBENCH'; S.render.resolution_x = S.render.resolution_y = 300; S.render.image_settings.file_format = 'PNG'; cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); cam.data.lens = 60; S.collection.objects.link(cam); S.camera = cam; rows = []
    for v in ((1, -.12, .10), (.65, -1, .35)):
        tiles = []
        for n in NEW: tr.action = bpy.data.actions['M_' + n]; S.frame_set(1); q = Vector(v).normalized(); cam.location = Vector((0, -.15, .75)) + q * 4.6; cam.rotation_euler = q.to_track_quat('Z', 'Y').to_euler(); S.render.filepath = 'C:/ModelLab/build/shots/pose.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(S.render.filepath, check_existing=False); p = np.empty(300 * 300 * 4, np.float32); im.pixels.foreach_get(p); tiles.append(p.reshape(300, 300, 4)); bpy.data.images.remove(im)
        rows.append(tiles)
    h = 8; lines = [np.hstack(r[a:a + h] + [np.zeros((300, 300, 4), np.float32)] * (h - len(r[a:a + h]))) for a in range(0, len(NEW), h) for r in rows]; sheet = np.vstack(lines[::-1]); im = bpy.data.images.new('s', sheet.shape[1], sheet.shape[0]); im.pixels.foreach_set(sheet.ravel()); im.filepath_raw = os.environ['SHEET']; im.file_format = 'PNG'; im.save()
    tr.action = None; bpy.data.objects.remove(cam)
    for i, x in enumerate(keep): body.data.materials[i] = x
    for o, was in hidden.items(): o.hide_render = was
for t in tr.nla_tracks: t.mute = False
for o in vl.objects: o.select_set(o in (rig, body))
vl.objects.active = body; m = body.data; m.color_attributes.active_color_name = 'Col'; m.color_attributes.render_color_index = m.color_attributes.find('Col')
bpy.ops.export_scene.gltf(filepath='C:/ModelLab/out/marley_full.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_vertex_color='ACTIVE', export_yup=True, export_image_format='NONE', export_meshopt_compression_enable=True, export_force_sampling=False, export_optimize_animation_size=True); print('exported', os.path.getsize('C:/ModelLab/out/marley_full.glb') // 1024, 'KB', [t.name for t in tr.nla_tracks])
for t in tr.nla_tracks: t.mute = True
bpy.ops.wm.save_as_mainfile(filepath='C:/ModelLab/build/marley.blend', copy=True)
