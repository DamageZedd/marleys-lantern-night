# Marley's wardrobe: hats, outfits and shoes, all moved by Marley's own bones.
import bpy, bmesh, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
bpy.ops.wm.open_mainfile(filepath='C:/ModelLab/build/marley.blend')
S = bpy.data.scenes['MarleyFinal']; bpy.context.window.scene = S; vl = S.view_layers[0]
body, rig = bpy.data.objects['Marley'], bpy.data.objects['M_rig']; ar = rig.data
for t in rig.animation_data.nla_tracks: t.mute = True
rig.animation_data.action = None
for b in rig.pose.bones: b.matrix_basis = Matrix.Identity(4)
FUR = [i for i, m in enumerate(body.data.materials) if m.name in ('M_fur', 'M_face')]
tree = BVHTree.FromPolygons([v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons if p.material_index in FUR])
def srgb(h): h = h.lstrip('#'); h = ''.join(x * 2 for x in h) if len(h) == 3 else h; c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def material(name, rough, metal=0, glow=0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; bs = next(x for x in N if x.type == 'BSDF_PRINCIPLED'); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'Col'; m.node_tree.links.new(at.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal; m.use_backface_culling = False
    if glow: m.node_tree.links.new(at.outputs['Color'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = glow
    return m
MAT = {'cloth': material('W_cloth', .9), 'shine': material('W_shine', .28), 'gold': material('W_gold', .25, 1), 'glow': material('W_glow', .4, 0, 1.6)}
class Item:
    """Collects the pieces of one thing to wear."""
    def __init__(s, name, bone=None): s.name, s.bone, s.parts = name, bone, []
    def add(s, V, F, color, mat='cloth', at=None, smooth=True, pin=None):
        m = bpy.data.meshes.new('t'); V = [Vector(v) for v in V]; V = [at @ v for v in V] if at is not None else V; m.from_pydata(V, [], F); m.update(); bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free()
        o = s.take(bpy.data.objects.new('t', m), color, mat, smooth)
        if pin is not None: o['pin'] = list(pin)
        return o
    def take(s, o, color, mat, smooth=True):
        if o.name not in S.collection.objects: S.collection.objects.link(o)
        m = o.data; m.materials.clear(); m.materials.append(MAT[mat]); a = m.attributes.get('Col')
        if a: m.attributes.remove(a)
        a = m.attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        for p in m.polygons:
            p.use_smooth = smooth; p.material_index = 0; c = color(p.center, p) if callable(color) else color
            for l in p.loop_indices: a.data[l].color = c if len(c) == 4 else (*c, 1)
        s.parts.append(o); return o
    def done(s):
        if len(s.parts) > 1 and 'glue' in globals() and not isinstance(s, globals().get('Shoe', tuple)):
            for o, d in zip(s.parts, glue([([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]) for o in s.parts], .006)):
                if d.length: o.data.transform(Matrix.Translation(d))
        for o in s.parts:
            if s.bone and not o.vertex_groups: o.vertex_groups.new(name=s.bone).add(range(len(o.data.vertices)), 1, 'REPLACE')
            elif not o.vertex_groups: stick(o, o.get('pin'))
        for o in vl.objects: o.select_set(o in s.parts)
        o = s.parts[0]; vl.objects.active = o
        if len(s.parts) > 1: bpy.ops.object.join()
        o.name = o.data.name = s.name; o.parent = rig; [o.modifiers.remove(x) for x in list(o.modifiers)]; o.modifiers.new('rig', 'ARMATURE').object = rig; ITEMS.append(o); return o
ITEMS = []; groups = [g.name for g in body.vertex_groups]; kd = KDTree(len(body.data.vertices)); [kd.insert(v.co, v.index) for v in body.data.vertices]; kd.balance()
def weights_at(p, k=4):
    q = Vector(p); near = kd.find_n(q, k)
    if q.z < .45: near = [x for x in kd.find_n(q, 80) if x[0].x * q.x > 0 and (x[0].y > -.1) == (q.y > -.1)][:k] or near
    w = {}
    for _, i, d in near:
        for g in body.data.vertices[i].groups: w[g.group] = w.get(g.group, 0) + g.weight / (d + .01)
    s = sum(w.values()); return {g: x / s for g, x in w.items() if x / s > .01}
def stick(o, pin=None):  # a hard piece moves as one, with the cloth right under it
    fixed = weights_at(pin) if pin is not None else None
    for v in o.data.vertices:
        for g, x in (fixed or weights_at(v.co)).items(): (o.vertex_groups.get(groups[g]) or o.vertex_groups.new(name=groups[g])).add([v.index], x, 'REPLACE')
def lathe(prof, n=40, wave=None):
    V, F = [], []
    for i, (r, z) in enumerate(prof):
        for j in range(n): a = 2 * math.pi * j / n; dr, dz = wave(a, i / (len(prof) - 1)) if wave else (0, 0); V.append(((r + dr) * math.cos(a), (r + dr) * math.sin(a), z + dz))
    for i in range(len(prof) - 1):
        for j in range(n): F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    return V, F
def soft(prof, k=5):  # rounds a profile
    P = np.array(prof, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = np.linspace(0, t[-1], len(P) * k); Q = np.stack([np.interp(u, t, P[:, a]) for a in (0, 1)], 1)
    for _ in range(3): Q[1:-1] = .25 * Q[:-2] + .5 * Q[1:-1] + .25 * Q[2:]
    return [tuple(q) for q in Q]
def ball(c, r, n=14, sq=(1, 1, 1)):
    V, F = lathe([(max(1e-4, r * math.sin(math.pi * i / n)), -r * math.cos(math.pi * i / n)) for i in range(n + 1)], n * 2); return [(c[0] + x * sq[0], c[1] + y * sq[1], c[2] + z * sq[2]) for x, y, z in V], F
def tube(path, r, n=8, closed=False):
    P = [Vector(p) for p in path]; V, F = [], []; k = len(P); prev = None
    for i in range(k):
        T = (P[(i + 1) % k] - P[i - 1]) if closed or 0 < i < k - 1 else (P[min(i + 1, k - 1)] - P[max(i - 1, 0)]); T.normalize(); U = (prev - T * prev.dot(T)) if prev else T.orthogonal(); U.normalize(); prev = U; W = T.cross(U); q = r(i / (k - 1)) if callable(r) else r
        for j in range(n): a = 2 * math.pi * j / n; V.append(P[i] + U * (q * math.cos(a)) + W * (q * math.sin(a)))
    for i in range(k if closed else k - 1):
        for j in range(n): F.append((i * n + j, i * n + (j + 1) % n, ((i + 1) % k) * n + (j + 1) % n, ((i + 1) % k) * n + j))
    if not closed: F += [tuple(range(n))[::-1], tuple((k - 1) * n + j for j in range(n))]
    return V, F
def slab(outline, thick, puff=0):  # a flat shape in x/z with soft thickness toward -y
    n = len(outline); c = np.mean(outline, axis=0); V = []; rings = ((1, 0), (1, -thick * .6), (.86, -thick), (.4, -thick - puff), (0, -thick - puff * 1.2))
    for s, y in rings: V += [(c[0] + (x - c[0]) * s, y, c[1] + (z - c[1]) * s) for x, z in outline]
    return V, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)] + [tuple(range(n))]
star = lambda r, k=5, q=.48: [(r * (1 if i % 2 == 0 else q) * math.sin(math.pi * i / k), r * (1 if i % 2 == 0 else q) * math.cos(math.pi * i / k)) for i in range(2 * k)]
def facing(p, n, size=1, roll=0):  # puts a flat shape on the surface
    y = -Vector(n).normalized(); z = Vector((0, 0, 1)); z = (z - y * z.dot(y)).normalized(); x = y.cross(z); return Matrix.Translation(p) @ Matrix((x, y, z)).transposed().to_4x4() @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Scale(size, 4)

A, B, C, D = (np.array(c, float) for c in ((1, 0, 0), (0, 1, 0), (0, 0, 1), (0, 0, 0)))
def cut(planes, stripes_=(), grow=.022, smooth=6, keep=None):
    o = body.copy(); o.data = body.data.copy(); o.animation_data_clear(); o.shape_key_clear() if o.data.shape_keys else None; bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in FUR], context='FACES'); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for co, no in planes: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    if keep: bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
    left_, islands = set(bm.faces), []   # scraps cut from the tail are thrown away
    while left_:
        st = [left_.pop()]; isl = list(st)
        while st:
            for e in st.pop().edges:
                for f in e.link_faces:
                    if f in left_: left_.discard(f); st.append(f); isl.append(f)
        islands.append(isl)
    big_ = max(len(i) for i in islands); bmesh.ops.delete(bm, geom=[f for i in islands if len(i) < big_ * .15 for f in i], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.normal_update(); N = {v: v.normal.copy() for v in bm.verts}
    for _ in range(4): N = {v: (N[v] + sum((N[e.other_vert(v)] for e in v.link_edges), Vector())).normalized() for v in bm.verts}
    for v in bm.verts: v.co += N[v] * grow
    for _ in range(smooth): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for v in bm.verts:   # never closer to the fur than half the thickness
        hit, nn, _, d = tree.find_nearest(v.co)
        if (v.co - hit).dot(nn) < grow * .6: v.co = hit + nn * grow * .6
    for co, no in stripes_: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    loops = []; left = {e for e in bm.edges if e.is_boundary}
    while left:
        e = left.pop(); a, b = e.verts; L = [a.co.copy(), b.co.copy()]
        while True:
            e2 = next((x for x in b.link_edges if x in left), None)
            if not e2: break
            left.remove(e2); b = e2.other_vert(b); L.append(b.co.copy())
        if len(L) > 12: loops.append(L[:-1] if (L[0] - L[-1]).length < 1e-4 else L)
    bm.to_mesh(o.data); bm.free(); [o.modifiers.remove(x) for x in list(o.modifiers)]; return o, loops
def hem(L, r):
    P = [Vector(p) for p in L]
    for _ in range(3): P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    step = max(1, len(P) // 48); return tube(P[::step], r, 8, True)
def block(x, y, z0, z1, r):  # a box with round edges
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * x, v.co.y * y, (v.co.z + .5) * (z1 - z0) + z0))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=4, profile=.5, affect='EDGES'); V = [v.co.copy() for v in bm.verts]; bm.verts.index_update(); F = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return V, F
