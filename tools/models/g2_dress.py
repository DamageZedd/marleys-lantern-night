# Fuses the seated head with the standing body, puts the sheet's face on the front, and adds fur, eyelids and whiskers.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
S = bpy.data.scenes.get('MarleyFinal') or bpy.data.scenes.new('MarleyFinal'); bpy.context.window.scene = S; S.world = bpy.data.worlds.get('KFix')
for o in [o for o in bpy.data.objects if o.name.startswith('Mz_') or o.name in ('M_rig', 'Marley')]: bpy.data.objects.remove(o)
Q, P = np.load('C:/ModelLab/out/marley_graft.npz'), np.load('C:/ModelLab/out/marley_face.npz'); k, move, nose = float(Q['k']), Q['move'], Q['nose']
Z_ = np.load('C:/ModelLab/out/marley_fused.npz'); C, F, hc = Z_['v'], Z_['f'], Q['hc']; me = bpy.data.meshes.new('t'); me.from_pydata(C.tolist(), [], F.tolist()); me.update(); N = np.array([v.normal[:] for v in me.vertices])
srgb = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)])
def paint(name, rough, picture=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; T, L = m.node_tree.nodes, m.node_tree.links; b = next(x for x in T if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = rough
    if picture:
        if not any(x.type == 'TEX_IMAGE' for x in T): ti = T.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(picture, check_existing=True); L.new(ti.outputs[0], b.inputs['Base Color'])
    elif name != 'M_fur' or not any(x.type == 'TEX_IMAGE' for x in T):
        a = next((x for x in T if x.type == 'ATTRIBUTE'), None) or T.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; L.new(a.outputs['Color'], b.inputs['Base Color'])
    return m
def add(name, V, faces, color, mat, rough, picture=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in faces]); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); a = me.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); color = np.asarray(color, float)
    lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); c = np.ones((len(lv), 4), np.float32); c[:, :3] = color if color.ndim == 1 else color[lv]; a.data.foreach_set('color', c.ravel()); me.materials.append(paint(mat, rough, picture)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
flat = (P['flat'] / 255) ** 2.2; FUR = flat / .52  # the fur picture is about half bright
# picture place of a point: across and down
def at_picture(p): return np.stack([((p[:, 0] - move[0]) / k - P['x0']) / (P['x1'] - P['x0']), 1 - ((p[:, 2] - move[2]) / k - P['z0']) / (P['z1'] - P['z0'])], 1)
uvp = at_picture(C); front = (N[:, 1] < .22) & (C[:, 1] < hc[1] + .20) & (uvp > .01).all(1) & (uvp < .985).all(1); isface = front[F].all(1); print('flat fur, linear', flat.round(4)); print('face triangles', isface.sum(), 'of', len(F))
shade = FUR * (1 + .55 * np.clip(N[:, 2], 0, 1) ** 2)[:, None]
o = add('Mz_body', C, F, shade, 'M_fur', .5); me = o.data; me.materials.append(paint('M_face', .5, 'C:/ModelLab/out/marley_face.png')); me.polygons.foreach_set('material_index', isface.astype(int))
# how much of the picture shows: all of it facing forward, none where the skin turns away
fade = np.clip((-N[:, 1] - .10) / .42, 0, 1); fade = fade * fade * (3 - 2 * fade); fade[(C[:, 2] > nose[2] + .27) & (np.abs(C[:, 0]) > .12) & (N[:, 1] < -.05)] = 1
ca = me.attributes['Col']; cc = np.empty(len(F) * 12, np.float32); ca.data.foreach_get('color', cc); cc = cc.reshape(-1, 3, 4); cc[isface, :, :3] = fade[F][isface][..., None]; ca.data.foreach_set('color', cc.ravel())
uv = me.uv_layers.new(name='UVMap'); mid = C[F].mean(1); leg = mid[:, 2] < .50; tail_ = mid[:, 1] > .60; UV = np.zeros((len(F), 3, 2))
for j in range(3):
    p = C[F[:, j]]; lx = np.where(mid[:, 0] > 0, .135, -.135); ly = np.where(mid[:, 1] < 0, -.44, .40); hz = np.where(mid[:, 1] < hc[1] + .12, hc[2], np.where(tail_, 1.15, .80))
    ang = lambda q: np.where(leg, np.arctan2(q[:, 0] - lx, q[:, 1] - ly), np.arctan2(q[:, 0], q[:, 2] - hz)); a0 = ang(mid); a = a0 + (ang(p) - a0 + math.pi) % (2 * math.pi) - math.pi; UV[:, j, 0] = a * np.where(leg | tail_, .4, 1.2); UV[:, j, 1] = -np.where(leg | tail_, p[:, 2], p[:, 1]) * 2.4
    q = at_picture(p); UV[isface, j, 0] = q[isface, 0]; UV[isface, j, 1] = 1 - q[isface, 1]
uv.data.foreach_set('uv', UV.astype(np.float32).ravel())
# --- eyelids: a patch of skin that rolls down over each eye
tree = BVHTree.FromPolygons([tuple(v) for v in C], F.tolist()); eyes = []
def skin(x, z): h = tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0))); return h[0].y if h[0] is not None else 0
for i, (u, v, ru, rv) in enumerate(P['eyes']):
    X = lambda u_: (P['x0'] + u_ * (P['x1'] - P['x0'])) * k + move[0]; Zz = lambda v_: (P['z1'] - v_ * (P['z1'] - P['z0'])) * k + move[2]; cx, cz = X(u), Zz(v); rx, rz = ru * (P['x1'] - P['x0']) * k * 1.16, rv * (P['z1'] - P['z0']) * k * 1.20; eyes.append((cx, skin(cx, cz), cz)); A, B = 15, 9; states = []
    for shut in (0, 1):
        vs = []
        for b in range(B):
            for a in range(A):
                s = -1 + 2 * a / (A - 1); x = cx + rx * s; top = cz + rz * math.sqrt(max(0, 1 - s * s)); low = cz - rz * math.sqrt(max(0, 1 - s * s)); z = top + (low - top) * b / (B - 1) * (1 if shut else .02); bulge = .016 * (1 - s * s) * math.sin(math.pi * min(1, b / (B - 1))) if shut else 0; vs.append((x, skin(x, z) - (.014 if shut else .004) - bulge + (0 if shut else .012), z))
        states.append(np.array(vs))
    lid = add('Mz_lid%d' % i, states[0], [(b * A + a, (b + 1) * A + a, (b + 1) * A + a + 1, b * A + a + 1) for b in range(B - 1) for a in range(A - 1)], FUR * 1.25, 'M_fur', .5); lid.data.uv_layers.new(name='UVMap'); lid.shape_key_add(name='Basis'); sk = lid.shape_key_add(name='shut'); sk.data.foreach_set('co', states[1].ravel()); sk.value = 0
    a0_, b0_ = states[1][A * 4 + 7], states[1][A * 5 + 7]; c0_ = states[1][A * 4 + 8]
    if np.cross(b0_ - a0_, c0_ - a0_)[1] > 0: lid.data.flip_normals()
# --- whiskers
vs, fc = [], []
for s in (1, -1):
    for i, (z, up, lon) in enumerate(((-.035, .16, .24), (-.050, .02, .27), (-.065, -.12, .25), (-.042, .34, .19))):
        a0 = np.array((s * .085, 0, nose[2] + z)); a0[1] = skin(a0[0], a0[2]) - .001; d = np.array((s * .93, -.10 + .10 * i, up)); d /= np.linalg.norm(d); sd = np.cross(d, (0, 1, 0)); sd /= np.linalg.norm(sd); b0 = len(vs)
        for q_ in range(8): u_ = q_ / 7; p = a0 + d * lon * u_ + np.array((0, .03, -.05)) * u_ * u_; w_ = .0026 * (1 - u_) + .0004; vs += [p - sd * w_, p + sd * w_]
        fc += [(b0 + 2 * q_, b0 + 2 * q_ + 1, b0 + 2 * q_ + 3, b0 + 2 * q_ + 2) for q_ in range(7)]
add('Mz_whisk', vs, fc, srgb('#a9a4ad'), 'M_whisk', .6)
# --- where the joints are, measured on the body itself
def slice_(s, lo, hi, z, h=.03): m = (C[:, 0] * s > .02) & (C[:, 1] > lo) & (C[:, 1] < hi) & (np.abs(C[:, 2] - z) < h); q = C[m]; return np.array((np.median(q[:, 0]), (q[:, 1].min() + q[:, 1].max()) / 2, z))
for z in (.06, .15, .3, .45): print('front', z, slice_(1, -.8, -.2, z).round(3), slice_(-1, -.8, -.2, z).round(3), 'back', slice_(1, .02, .75, z).round(3), slice_(-1, .02, .75, z).round(3))
tq = C[(C[:, 1] > .5) & (C[:, 2] > .9)]
for z in np.arange(1.0, 1.65, .1): m = tq[np.abs(tq[:, 2] - z) < .03]; print('tail', z.round(2), m.mean(0).round(3) if len(m) else None, m[:, 1].min().round(3) if len(m) else '')
print('eyes', np.round(eyes, 3).tolist(), 'back top', max(C[np.abs(C[:, 1]) < .05][:, 2]).round(3), 'belly', min(C[np.abs(C[:, 1]) < .05][:, 2]).round(3))
o.shape_key_add(name='Basis'); o.shape_key_add(name='shut').value = 0
TAIL = [(0, .50, .97), (0, .66, 1.03), (0, .75, 1.12), (0, .79, 1.24), (.005, .80, 1.36), (.05, .81, 1.46), (.135, .86, 1.58)]
bpy.app.driver_namespace['m2'] = dict(S=S, C=C, F=F, HC=hc, nose=nose, slice_=slice_, eyes=eyes, tail=np.array(TAIL))
