# Marley's face, sculpted: real eyeballs, a nose of leather, a mouth, fine whiskers and ear wisps. Reads marley_v28.blend, writes marley.blend and out/marley_full.glb
# Only the front of the face changes. Skull, ears, neck and body keep their exact shape, so every hat, collar, outfit and shoe still fits.
import bpy, bmesh, math, os, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath='C:/ModelLab/build/marley_v28.blend'); S = bpy.data.scenes['MarleyFinal']; bpy.context.window.scene = S; vl = S.view_layers[0]
b, rig = bpy.data.objects['Marley'], bpy.data.objects['M_rig']; m = b.data
b.shape_key_clear()
names = [x.name for x in m.materials]; iw = names.index('M_whisk')
# finer skin on the front of the face, old whiskers out
bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == iw], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
old = np.array([v.co[:] for v in bm.verts])
inside = lambda c: c.y < -.68 and .95 < c.z < 1.37 and abs(c.x) < .235
es = [e for e in bm.edges if all(inside(v.co) for v in e.verts)]; bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=False); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); bm.to_mesh(m); bm.free(); m.update()
n = len(m.vertices); V = np.array([v.co[:] for v in m.vertices]); start = V.copy(); E = np.array([e.vertices[:] for e in m.edges]); deg = np.maximum(1, np.bincount(E.ravel(), minlength=n)); F = [tuple(p.vertices) for p in m.polygons]
front = np.clip((-.68 - V[:, 1]) / .03, 0, 1) * np.clip((V[:, 2] - .95) / .03, 0, 1) * np.clip((1.36 - V[:, 2]) / .04, 0, 1) * np.clip((.232 - np.abs(V[:, 0])) / .03, 0, 1)
def melt(w, times):
    global V
    for _ in range(times): t = np.stack([np.bincount(E[:, 0], V[E[:, 1], a], n) + np.bincount(E[:, 1], V[E[:, 0], a], n) for a in range(3)], 1) / deg[:, None]; V = V + (t - V) * (w * .6)[:, None]
ax = lambda: np.abs(V[:, 0]); EX, EZ, OPEN_, BALL = .134, 1.239, .0605, .090
r = np.hypot(ax() - EX, V[:, 2] - EZ)
melt(front * np.clip((.112 - r) / .03, 0, 1), 22); melt(front, 1)   # the lumps of the old eyes are gone
# the way each eye looks: the slope of the skin around it
T = BVHTree.FromPolygons([Vector(v) for v in V], F); hit = lambda x, z: np.array(T.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0][:])
ring = np.array([hit(EX + .080 * math.cos(a), EZ + .080 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]); mid = ring.mean(0); _, _, q = np.linalg.svd(ring - mid); look = q[2] * (-1 if q[2][1] > 0 else 1)
look = look * (.62, 1, .35); look /= np.linalg.norm(look); print('eye axis', look.round(3), 'rim depth', mid.round(3))
rim = np.array((EX, mid[1] - .004, EZ)); ball = rim - look * math.sqrt(BALL ** 2 - OPEN_ ** 2); print('ball', ball.round(3), 'front', (ball + look * BALL).round(3))
for s in (1, -1):
    c, l_ = ball * (s, 1, 1), look * (s, 1, 1); d = V - c; along = d @ l_; off = np.linalg.norm(d - along[:, None] * l_, axis=1); mask = front * (V[:, 0] * s > 0)
    # a socket behind the ball, and a soft lid that hugs it
    sock = np.clip((OPEN_ - .002 - off) / .010, 0, 1) * mask; V -= l_ * ((along - .050) * sock)[:, None]
    lid = np.exp(-((off - OPEN_ - .009) / .0085) ** 2) * mask * (1 - sock); want = np.sqrt(np.maximum(0, (BALL + .0045) ** 2 - np.minimum(off, .086) ** 2)); V += l_ * (np.clip(want - along, -.02, .02) * lid)[:, None]
r = np.hypot(ax() - EX, V[:, 2] - EZ); keep = np.clip((r - .078) / .015, 0, 1); melt(front * keep, 2)
# muzzle: two round whisker pads, a narrow bridge, a chin, and a mouth between them
g = lambda x, z, rx, rz: np.exp(-((ax() - x) / rx) ** 2 - ((V[:, 2] - z) / rz) ** 2)
def seg(a, c, w): a, c = np.array(a), np.array(c); d = c - a; P = np.c_[ax(), V[:, 2]]; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.exp(-(np.linalg.norm(P - a - t[:, None] * d, axis=1) / w) ** 2)
MOUTH = [((0, 1.084), (0, 1.048)), ((0, 1.048), (.024, 1.036)), ((.024, 1.036), (.050, 1.021)), ((.050, 1.021), (.066, 1.016))]
V[:, 1] += .006 * np.maximum.reduce([seg(a, c, .0062) for a, c in MOUTH]) * front
NOSE_T = BVHTree.FromPolygons([Vector(v) for v in V], F)
V[:, 1] += .010 * np.clip((1 - (ax() / .034) ** 2 - ((V[:, 2] - 1.118) / .016) ** 2) * 3, 0, 1) * front   # room behind the nose
moved = np.linalg.norm(V - start, axis=1); print('changed points', (moved > 1e-5).sum(), 'of', n, 'box', start[moved > 1e-5].min(0).round(3), start[moved > 1e-5].max(0).round(3), 'most outward (front) mm', (1000 * (start[:, 1] - V[:, 1]).max()).round(1))
m.vertices.foreach_set('co', V.ravel()); m.update(); T = BVHTree.FromPolygons([Vector(v) for v in V], F)
fi = names.index('M_face'); uv = m.uv_layers[0].data
for p in m.polygons:
    if p.material_index == fi:
        for l in p.loop_indices: v = V[m.loops[l].vertex_index]; uv[l].uv = (.5 + v[0] / .843, (v[2] - .863) / .791)
# green marks the bare inside of the ears
pink = np.load('C:/ModelLab/out/pink.npy'); col_ = m.color_attributes['Col']; per = col_.domain == 'CORNER'
for p in m.polygons:
    if p.material_index == fi:
        for l in p.loop_indices: k = m.loops[l].vertex_index; v = V[k]; c = col_.data[l if per else k].color; q = pink[min(1023, max(0, int((1 - (v[2] - .863) / .791) * 1024))), min(1023, max(0, int((.5 + v[0] / .843) * 1024)))]; col_.data[l if per else k].color = (c[0], float(q) if m.vertices[k].normal.y < .1 else 0, c[2], c[3])
def mat(name):
    q = bpy.data.materials.get(name) or bpy.data.materials.new(name); q.use_nodes = True; bs = next(x for x in q.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); at = next((x for x in q.node_tree.nodes if x.type == 'ATTRIBUTE'), None) or q.node_tree.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Col'; q.node_tree.links.new(at.outputs['Color'], bs.inputs['Base Color']); return q
new = []
def add(name, vs, fs, col, material, uvs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in vs], [], fs); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); a = me.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); u = me.uv_layers.new(name=m.uv_layers[0].name); col = np.asarray(col, float)
    for l in me.loops: c = col if col.ndim == 1 else col[l.vertex_index]; a.data[l.index].color = (*c, 1); u.data[l.index].uv = uvs[l.vertex_index] if uvs is not None else (0, 0)
    me.materials.append(mat(material)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o.vertex_groups.new(name='head').add(range(len(vs)), 1, 'REPLACE'); new.append(o); return o
# eyeballs. Texture place: the angle from the middle, over 4. Color: the way the eye looks, in the game's axes.
for s in (1, -1):
    c, l_ = ball * (s, 1, 1), look * (s, 1, 1); right = np.cross(l_, (0, 0, 1)) * -1; right /= np.linalg.norm(right); right = right if right[0] > 0 else -right; up = np.cross(l_, right); up = up if up[2] > 0 else -up; K, turns_ = 44, np.linspace(0, .98, 15)[1:]; vs, uvs = [c + l_ * BALL], [(.5, .5)]
    for a in turns_:
        for i in range(K): t = 2 * math.pi * i / K; vs.append(c + (l_ * math.cos(a) + (right * math.cos(t) + up * math.sin(t)) * math.sin(a)) * BALL); uvs.append((.5 + math.cos(t) * a / 4, .5 + math.sin(t) * a / 4))
    fs = [(0, 1 + i, 1 + (i + 1) % K) for i in range(K)] + [(1 + j * K + i, 1 + (j + 1) * K + i, 1 + (j + 1) * K + (i + 1) % K, 1 + j * K + (i + 1) % K) for j in range(len(turns_) - 1) for i in range(K)]
    o = add('Eye%d' % s, vs, fs, np.array((l_[0], l_[2], -l_[1])) * .5 + .5, 'M_eye', uvs)
    if o.data.polygons[0].normal.dot(Vector(l_)) < 0: o.data.flip_normals()
# nose: a soft triangle of leather with two nostrils
NZ, NW_, NH_ = 1.1125, .0500, .0275; vs, cs, A, B = [], [], 33, 21
for j in range(B):
    v = -1 + 2 * j / (B - 1)
    for i in range(A):
        u = -1 + 2 * i / (A - 1); q = u * math.sqrt(1 - v * v / 2), v * math.sqrt(1 - u * u / 2)   # a disc
        wide = .20 + .80 * (lambda k: k * k * (3 - 2 * k))(min(1, max(0, (q[1] + .75) / 1.05))); x = q[0] * NW_ * wide; z = NZ + q[1] * NH_ + (.0035 * (1 - (abs(q[0]) - .45) ** 2 * 3) * max(0, q[1])); e = min(1, math.hypot(*q)); h = NOSE_T.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0]
        hole = math.exp(-((abs(x) - .0245) / .0085) ** 2 - ((z - NZ - .0030 + (abs(x) - .0245) * .25) / .0050) ** 2) + .9 * math.exp(-((abs(x) - .0370) / .0080) ** 2 - ((z - NZ - .0060 - (abs(x) - .0370) * .3) / .0030) ** 2); cleft = math.exp(-(x / .0016) ** 2) * min(1, max(0, (.35 - q[1]) / .5))
        vs.append((x, h.y - .0045 * (1 - e ** 4) + .0012 * e ** 8 + .0080 * min(1, hole) * (1 - e ** 6) + .0028 * cleft * (1 - e ** 4), z)); cs.append(np.array((.040, .034, .034)) * (1 - .80 * min(1, hole)) * (1 - .4 * cleft) * (1 + .5 * max(0, q[1]) * (1 - e)))
fs = [(j * A + i, j * A + i + 1, (j + 1) * A + i + 1, (j + 1) * A + i) for j in range(B - 1) for i in range(A - 1)]; o = add('Nose', vs, fs, cs, 'M_nose'); o.data.flip_normals() if sum(p.normal.y for p in o.data.polygons) > 0 else None
# whiskers, brow whiskers and the pale wisps in the ears: thin, tapered, curved
rng = np.random.default_rng(6); vs, fs, cs = [], [], []
def hair(root, d, long, sag, wid, col, seg=9, swing=(0, 0, 0)):
    d = np.array(d, float); d /= np.linalg.norm(d); b0 = len(vs); P = [np.array(root) + d * long * u + np.array((0, .10, -1)) * sag * long * u * u + np.array(swing) * long * u * u for u in np.linspace(0, 1, seg)]; sd = np.cross(d, (0, -1, 0)); sd /= np.linalg.norm(sd); up = np.cross(sd, d)
    for u, p in zip(np.linspace(0, 1, seg), P):
        w = wid * (1 - u) ** .8 + .00012
        for a in (0, 2.094, 4.189): vs.append(p + (sd * math.cos(a) + up * math.sin(a)) * w); cs.append(np.array(col) * (1 - .25 * u))
    fs.extend((b0 + 3 * k + a, b0 + 3 * k + (a + 1) % 3, b0 + 3 * k + 3 + (a + 1) % 3, b0 + 3 * k + 3 + a) for k in range(seg - 1) for a in range(3))
sk = lambda x, z: np.array(T.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0][:]) + (0, .002, 0)
WHITE = (.50, .49, .52)
for s in (1, -1):
    for row, (z, up_) in enumerate(((1.082, .24), (1.068, .05), (1.054, -.14), (1.041, -.32))):
        for k in range(3 if row < 3 else 2): x = .062 + .017 * k; hair(sk(s * x, z), (s * .95, -.42 + .16 * k + rng.uniform(-.05, .05), up_ + rng.uniform(-.06, .06)), rng.uniform(.25, .33) - .035 * k, .16, .00125, WHITE)
    for k in range(3): hair(sk(s * (.118 + .020 * k), 1.332 + .004 * k), (s * (.18 + .20 * k), -.55, .85), .125 - .015 * k, .10, .00075, WHITE)
add('Whisk', vs, fs, cs, 'M_whisk')
print('parts', {o.name: len(o.data.polygons) for o in new}, 'body', len(m.polygons))
for o in vl.objects: o.select_set(o in new or o is b)
vl.objects.active = b; bpy.ops.object.join(); m = b.data
tr = rig.animation_data; tr.action = None
for t in tr.nla_tracks: t.mute = False
for o in vl.objects: o.select_set(o in (rig, b))
vl.objects.active = b; m.color_attributes.active_color_name = 'Col'; m.color_attributes.render_color_index = m.color_attributes.find('Col')
bpy.ops.export_scene.gltf(filepath='C:/ModelLab/out/marley_full.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_vertex_color='ACTIVE', export_yup=True, export_image_format='NONE', export_meshopt_compression_enable=True, export_force_sampling=False, export_optimize_animation_size=True); print('exported', os.path.getsize('C:/ModelLab/out/marley_full.glb') // 1024, 'KB', [x.name for x in m.materials], len(m.polygons))
for t in tr.nla_tracks: t.mute = True
bpy.ops.wm.save_as_mainfile(filepath='C:/ModelLab/build/marley_v31.blend', copy=True)
