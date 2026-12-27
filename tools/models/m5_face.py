# Marley's face: perfectly symmetrical, a sculpted muzzle, bigger domed eyes. Reads marley_v27.blend, writes marley.blend and out/marley_full.glb
import bpy, os, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath='C:/ModelLab/build/marley_v27.blend'); S = bpy.data.scenes['MarleyFinal']; bpy.context.window.scene = S; vl = S.view_layers[0]
b, rig = bpy.data.objects['Marley'], bpy.data.objects['M_rig']; m = b.data; K = m.shape_keys.key_blocks
n = len(m.vertices); get = lambda k: np.array([d.co[:] for d in K[k].data]); V, shut = get('Basis'), get('shut'); lids = shut - V
names = {g.index: g.name for g in b.vertex_groups}; fur = {i for i, x in enumerate(m.materials) if x.name in ('M_fur', 'M_face')}; whisk = np.ones(n, bool)
for p in m.polygons:
    if p.material_index in fur: whisk[list(p.vertices)] = False
F = [tuple(p.vertices) for p in m.polygons if p.material_index in fur]
head = np.clip((V[:, 2] - .90) / .06, 0, 1) * np.clip((-.44 - V[:, 1]) / .08, 0, 1) * ~whisk; start = V.copy()
def near(tree, P): return np.array([tree.find_nearest(Vector(p))[0][:] for p in P])
flip = np.array((-1, 1, 1)); at = np.flatnonzero(head > 0)
for _ in range(6):
    mirror = BVHTree.FromPolygons([Vector(v) for v in V * flip], [f[::-1] for f in F]); q = near(mirror, V[at]); V[at] += (q - V[at]) * .5 * head[at][:, None]
# smooth a little where the old lopsided chin was
E = np.array([e.vertices[:] for e in m.edges]); deg = np.maximum(1, np.bincount(E.ravel(), minlength=n))
def melt(w, times):
    global V
    for _ in range(times): t = np.stack([np.bincount(E[:, 0], V[E[:, 1], a], n) + np.bincount(E[:, 1], V[E[:, 0], a], n) for a in range(3)], 1) / deg[:, None]; V = V + (t - V) * (w * .6)[:, None]
front = np.clip((-.62 - V[:, 1]) / .05, 0, 1) * ~whisk; ax = np.abs(V[:, 0])
melt(front * np.clip((1.20 - V[:, 2]) / .03, 0, 1) * np.clip((V[:, 2] - .92) / .03, 0, 1) * np.clip((.17 - ax) / .04, 0, 1), 7)
# the picture is laid straight on from the front, so both halves match exactly
uv = m.uv_layers[0].data; fi = [i for i, x in enumerate(m.materials) if x.name == 'M_face'][0]
for p in m.polygons:
    if p.material_index == fi:
        for l in p.loop_indices: v = V[m.loops[l].vertex_index]; uv[l].uv = (.5 + v[0] / .843, (v[2] - .863) / .791)
g = lambda x, z, rx, rz, both=True: np.exp(-((ax - x) / rx) ** 2 - ((V[:, 2] - z) / rz) ** 2)
def seg(a, c, w):
    a, c = np.array(a), np.array(c); d = c - a; P = np.c_[ax, V[:, 2]]; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.exp(-(np.linalg.norm(P - a - t[:, None] * d, axis=1) / w) ** 2)
out = .020 * g(.044, 1.060, .046, .036) + .017 * g(0, 1.128, .030, .020) + .005 * g(0, 1.185, .034, .045) + .020 * g(0, .985, .042, .026) + .010 * g(.150, 1.075, .060, .060)
out -= .010 * np.maximum(seg((0, 1.098), (0, 1.056), .011), np.maximum(seg((0, 1.056), (.040, 1.026), .011), seg((.040, 1.026), (.088, 1.030), .012)))
EX, EZ = .135, 1.236; r = np.hypot(ax - EX, V[:, 2] - EZ); dome = np.sqrt(np.clip(1 - (r / .066) ** 2, 0, 1)); out += .017 * dome - .007 * np.exp(-((r - .082) / .016) ** 2)
V[:, 1] -= out * front
# eyes a touch bigger; the picture stretches with them
w = np.clip((.125 - r) / .060, 0, 1); w = w * w * (3 - 2 * w) * front; grow = .15 * w; sx = np.where(V[:, 0] < 0, -1, 1); V[:, 0] += (V[:, 0] - sx * EX) * grow; V[:, 2] += (V[:, 2] - EZ) * grow
# whiskers start on the new muzzle
T = BVHTree.FromPolygons([Vector(v) for v in V], F); wi = np.flatnonzero(whisk); lab = {}; nb = {i: [] for i in wi}
for e in E:
    if whisk[e[0]] and whisk[e[1]]: nb[e[0]].append(e[1]); nb[e[1]].append(e[0])
seen = set()
for i in wi:
    if i in seen: continue
    st, c = [i], []
    while st:
        k = st.pop()
        if k in seen: continue
        seen.add(k); c.append(k); st += nb[k]
    c = np.array(c); root = V[c[np.argsort(np.abs(V[c, 0]))[:2]]].mean(0); h = T.ray_cast(Vector((root[0], -2, root[2])), Vector((0, 1, 0)))[0]
    if h: V[c] += np.array(h[:]) + (0, .022, 0) - root
# eyelids: the skin above each eye slides down over it, the same way on both sides
T = BVHTree.FromPolygons([Vector(v) for v in V], F); lids = np.zeros_like(V); LOWZ, TOPZ, EYEH = EZ - .074, EZ + .150, .148
for i in np.flatnonzero(front > .2):
    x, y, z = V[i]; dx = abs(abs(x) - EX) / .100; side = 1 if x > 0 else -1
    if dx >= 1 or not LOWZ < z < TOPZ: continue
    open_ = math.sqrt(1 - dx * dx); lo, hi = EZ - .074 * open_, EZ - .074 * open_ + EYEH * open_; thin = lo + .004 * open_
    if z <= lo: continue
    nz = lo + (z - lo) * .027 if z < hi else thin + (z - hi) * (TOPZ - thin) / (TOPZ - hi)
    h = T.ray_cast(Vector((x, -2, nz)), Vector((0, 1, 0)))[0]
    if h: lids[i] = (0, h.y - .006 * open_ - y, nz - z)
for d, v in zip(K['Basis'].data, V): d.co = v
for d, v in zip(K['shut'].data, V + lids): d.co = v
m.vertices.foreach_set('co', V.ravel()); m.update()
T = BVHTree.FromPolygons([Vector(v) for v in V], F)
print('SYM worst mm', max(abs(T.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0].y - T.ray_cast(Vector((-x, -2, z)), Vector((0, 1, 0)))[0].y) for x in np.arange(.02, .17, .02) for z in np.arange(.97, 1.36, .03)) * 1000)
tr = rig.animation_data; tr.action = None
for t in tr.nla_tracks: t.mute = False
for o in vl.objects: o.select_set(o in (rig, b))
vl.objects.active = b; m.color_attributes.active_color_name = 'Col'; m.color_attributes.render_color_index = m.color_attributes.find('Col'); K['shut'].value = 0
bpy.ops.export_scene.gltf(filepath='C:/ModelLab/out/marley_full.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_vertex_color='ACTIVE', export_yup=True, export_image_format='NONE', export_meshopt_compression_enable=True, export_force_sampling=False, export_optimize_animation_size=True); print('exported', os.path.getsize('C:/ModelLab/out/marley_full.glb') // 1024, 'KB')
for t in tr.nla_tracks: t.mute = True
bpy.ops.wm.save_as_mainfile(filepath='C:/ModelLab/build/marley.blend', copy=True)
