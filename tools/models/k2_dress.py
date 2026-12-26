# Step 2: hair, clothes, earrings.
import bpy, math, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
k1 = bpy.app.driver_namespace['k1']; add, srgb, S, me, C, faces, fs, paint = (k1[x] for x in ('add', 'srgb', 'S', 'me', 'C', 'faces', 'fs', 'paint'))
for p in ('Kf_hair', 'Kf_top', 'Kf_jeans', 'Kf_shoe', 'Kf_ring'): k1['drop'](p)
rng = np.random.default_rng(4); head = np.array((0, -.012, 1.49))
HAIR, LIGHT, DEEP = srgb('#4c3022'), srgb('#946244'), srgb('#22140d')
scalp = BVHTree.FromPolygons([tuple(v) for v in C], [f for f in faces if min(C[list(f), 2]) > 1.30])
def out_of_head(p, gap):
    hit, nrm, _, d = scalp.find_nearest(Vector(p)); q = np.array(p); h, nn = np.array(hit), np.array(nrm); side = (q - h) @ nn
    return h + nn * gap if side < gap else q
VS, FC, CC, UV = [], [], [], []
whole = BVHTree.FromPolygons([tuple(v) for v in C], [f for f in faces if max(abs(C[list(f), 0])) < .165 or max(C[list(f), 2]) < .9])
def out_of_body(p, gap):
    hit, nrm, _, d = whole.find_nearest(Vector(p)); h, nn = np.array(hit), np.array(nrm); side = (np.array(p) - h) @ nn
    return h + nn * gap if side < gap and d < .08 else np.array(p)
def lock(path, width, thick, shade, seg=34, sides=8, tip=.14, swell_=0, root=0):
    """One soft, flat lock of hair along a path. It keeps its body almost to the end, then closes in a rounded tip."""
    P = np.array(path); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; long = L[-1]; L /= long; t = np.linspace(0, 1, seg)
    Q = np.stack([np.interp(t, L, P[:, k]) for k in range(3)], 1)
    for _ in range(3): Q[1:-1] = .25 * Q[:-2] + .5 * Q[1:-1] + .25 * Q[2:]
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); base = len(VS); prev = None
    for i in range(seg):
        away = Q[i] - np.array((0, .0, min(1.47, max(Q[i][2], 1.1)))); away -= T[i] * (away @ T[i]); away /= np.linalg.norm(away) + 1e-9
        if prev is not None: away = prev * .55 + away * .45; away -= T[i] * (away @ T[i]); away /= np.linalg.norm(away)
        prev = away; side = np.cross(T[i], away); f = t[i]
        w = (1 + root * math.exp(-(f / .30) ** 4) + swell_ * math.exp(-((f - .66) / .24) ** 2)) * min(1, .35 + f * 5) * (1 - (1 - tip) * max(0, (f - .60) / .40) ** 1.5) * (math.sqrt(max(0, 1 - ((f - .93) / .07) ** 2)) if f > .93 else 1); w = max(w, .04)
        for j in range(sides + 1):
            a = 2 * math.pi * j / sides; o, u = math.cos(a), math.sin(a); bulge = 1 - .22 * o * o
            VS.append(tuple(Q[i] + side * (o * width * w) + away * (u * thick * bulge * min(1, w * 1.5) * min(1, .40 + f * 4)))); UV.append((j / sides * max(1, round(width / .011)), f * long * 2.2 + shade * 7))
            g = .5 + .5 * u; c = (DEEP * .3 + HAIR * .7) * (1 - g) + (HAIR * (1 - .5 * shade) + LIGHT * .5 * shade) * g; band = .86 + .30 * math.exp(-((f - .22) / .10) ** 2) * .5; CC.append(c * band * (.84 + .30 * min(1, f * 1.6)))
    for i in range(seg - 1):
        for j in range(sides): FC.append((base + i * (sides + 1) + j, base + i * (sides + 1) + j + 1, base + (i + 1) * (sides + 1) + j + 1, base + (i + 1) * (sides + 1) + j))
PART = .017
FRONT = [(.004, 1.5700), (.030, 1.5620), (.056, 1.5440), (.077, 1.5160), (.092, 1.4820)]  # the hairline, from the parting to the temple
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def crown(s, back, lift):
    """The way over the head: up from the parting, a soft arch, past the temple, then behind the ear."""
    y0 = -.108 + back * .160; px = PART * (1 - back) + .002 * s; hit = scalp.ray_cast(Vector((px, y0, 1.8)), Vector((0, 0, -1)))[0]; top = np.array(hit) + (0, 0, .001 + lift * .2); over = [top]
    ang = .02 + back * 1.50; side = np.array((s * (.126 - .012 * back) * math.cos(ang), -.004 + .124 * math.sin(ang), 1.452))
    for u in np.linspace(.08, 1, 13):
        a = u * math.pi / 2; q = np.array((top[0] * (1 - u) + side[0] * math.sin(a), y0 + (side[1] - y0) * (u ** 1.35), side[2] + (top[2] - side[2]) * math.cos(a) ** .9))
        if back < .26:
            fx, fz = np.interp(u, np.linspace(0, 1, 5), [k[0] for k in FRONT]), np.interp(u, np.linspace(0, 1, 5), [k[1] for k in FRONT]); h = scalp.ray_cast(Vector((s * fx + PART * (1 - u), -.4, fz)), Vector((0, 1, 0)))[0]
            if h is not None: k = (1 - back / .26) ** 1.1 * smooth((1.02 - u) / .40); q = q * (1 - k) + np.array(h) * k
        over.append(out_of_head(q, .007 + lift * (.35 + .65 * u) + .021 * math.sin(min(1, u ** 1.25) * math.pi) ** 1.2 + .012 * u ** 1.5))
    return over
def curl(s, back, lift, length, amp, turns, phase, width, thick, sides=8, seg=38, wide=1.0, tip=.20, shade=None):
    """One lock: smooth over the crown, then a spring around a core line that falls over the shoulder."""
    lift += rng.uniform(0, .0045); pts = crown(s, back, lift); e = pts[-1]; out = np.array((e[0] * 1.15, e[1], 0)); out /= np.linalg.norm(out) + 1e-9; along = np.array((-out[1], out[0], 0)) * s; n_ = 40
    for i in range(1, n_ + 1):
        v = i / n_; front = max(0, 1 - back / .55); body = (.066 + .018 * front) * math.sin(min(1, v * 1.35) * math.pi / 2) - (.026 + .070 * front) * v ** 2.2
        q = e + out * body + np.array((0, -.118 * front * smooth(v * 1.35), -length * v)); a = amp * smooth((v + .10) * 4) * (1 - .15 * v) * wide; w = 6.2832 * turns * v ** .92 + phase
        sideways = abs(out[0]) ** 1.5; q = q + along * a * (1 - .55 * sideways) * math.sin(w) + out * a * (.50 + .55 * sideways) * math.cos(w)   # the waves swing where the player sees them
        if q[2] > 1.29 and q[1] < -.015: q[0] = s * max(abs(q[0]), .104 + .06 * max(0, 1.42 - q[2]))   # keep the face clear
        pts.append(out_of_head(q, .006 + lift) if q[2] > 1.36 else out_of_body(q, .012 + lift))
    lock(pts, width, thick, rng.uniform(.15, .95) if shade is None else shade, seg=seg, sides=sides, tip=tip, swell_=.55, root=.75 if sides == 8 else -.35)
for s in (1, -1):
    for g, b in enumerate((0, .055, .11, .17, .235, .305, .38, .46, .55, .65, .76, .88, 1)):
        L_ = .335 + .022 * math.sin(g * 2.3 + s) - .03 * b; ph = g * .55 + (0 if s > 0 else 1.7); tn = 3.1 + .25 * math.sin(g * 1.9); am = .0310 - .006 * b; sh = rng.uniform(.2, .8)
        curl(s, b, .000, L_ - .015, am, tn, ph, .026, .0150, shade=.25 + sh * .4)                                        # the heart of the curl
        for k, (dl, dp, w_) in enumerate(((.007, .16, 1.10), (.011, -.22, 1.20), (.015, .40, 1.28), (.018, -.55, 1.35))): curl(s, min(1, max(0, b + (k - 1.5) * .018)), dl, L_ + rng.uniform(-.02, .02), am, tn, ph + dp, .0145, .0085, 7, 38, w_ * .9, shade=sh + rng.uniform(-.1, .2))
        for k in range(1): curl(s, min(1, max(0, b + rng.uniform(-.04, .04))), .019, L_ + rng.uniform(-.05, .015), am, tn + rng.uniform(-.2, .3), ph + rng.uniform(-.9, 1.3), .0055, .0042, 5, 36, 1.35, .05)   # loose strands
hair = add('Kf_hair', VS, FC, np.array(CC), .42)
uvl = hair.data.uv_layers.new(name='UVMap'); lv_ = np.empty(len(hair.data.loops), int); hair.data.loops.foreach_get('vertex_index', lv_); uvl.data.foreach_set('uv', np.array(UV, np.float32)[lv_].ravel())
# a cap under the locks so the scalp never shows
cap = [f for f in faces if min(C[list(f), 2]) > 1.40 and all((C[v, 1] > -.085 and C[v, 2] > 1.565 - (C[v, 1] + .085) * 1.9) or (C[v, 1] > .015 and abs(C[v, 0]) < .1 and C[v, 2] > 1.385) for v in f) and not any(29 in k1['sets'][v] for v in f)]
N = np.empty(len(C) * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
def shell(name, keep, gap, color, rough, steps=0, shade=None, edge_steps=0, snap=None):
    ids = sorted({v for f in keep for v in f}); at = {v: i for i, v in enumerate(ids)}; V = C[ids].copy(); F = [tuple(at[v] for v in f) for f in keep]
    e = np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]); d = np.bincount(e.ravel(), minlength=len(V))[:, None]
    cnt = {}
    for a, b in e: cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
    rim = np.array([k for k, c in cnt.items() if c == 1]); onrim = np.zeros(len(V), bool); onrim[rim.ravel()] = True
    for _ in range(edge_steps):  # straighten the hems
        t = np.zeros_like(V); np.add.at(t, rim[:, 0], V[rim[:, 1]]); np.add.at(t, rim[:, 1], V[rim[:, 0]]); k = np.bincount(rim.ravel(), minlength=len(V))[:, None]; V[onrim] = (.5 * V + .5 * t / np.maximum(k, 1))[onrim]; V = snap(V, onrim) if snap else V
        t = np.zeros_like(V); np.add.at(t, e[:, 0], V[e[:, 1]]); np.add.at(t, e[:, 1], V[e[:, 0]]); V[~onrim] = (.8 * V + .2 * t / d)[~onrim]
    n_ = N[ids]
    if edge_steps:
        for i in range(len(V)): h, nn, _, _ = whole.find_nearest(Vector(V[i])); V[i] = h; n_[i] = nn
    V = V + n_ * (gap(V) if callable(gap) else np.full(len(ids), gap))[:, None]
    for _ in range(steps):
        t = np.zeros_like(V); np.add.at(t, e[:, 0], V[e[:, 1]]); np.add.at(t, e[:, 1], V[e[:, 0]]); V[~onrim] = (.5 * V + .5 * t / d)[~onrim]
    o = add(name, V, F, color if shade is None else shade(V, color), rough); return o
shell('Kf_haircap', cap, .006, DEEP * 1.3, .6)
# --- black tank top with a scooped neck, dark jeans, white sneakers
X, Y, Z = C.T; ax = np.abs(X)
NW, NH, NT = .0795, .100, 1.295  # the neckline: a round scoop
neck = np.where(ax < NW, np.where(Y < -.01, NT - NH * np.clip(1 - (ax / NW) ** 2.7, 0, 1) ** (1 / 2.7), 1.235 + .06 * (ax / NW) ** 3), 9)
def in_top(v): return .90 < Z[v] < min(neck[v], 1.300) and ax[v] < (.140 if Z[v] < 1.165 else .140 - (Z[v] - 1.165) * .22)
top_f = [f for f in faces if sum(in_top(v) for v in f) >= 3 and max(ax[v] for v in f) < .172]
def scoop(V, onrim):
    q = (np.abs(V[:, 0] / NW) ** 2.7 + np.abs((V[:, 2] - NT) / NH) ** 2.7) ** (1 / 2.7); m = onrim & (V[:, 1] < -.01) & (V[:, 2] < NT - .008) & (np.abs(V[:, 0]) < .098) & (q > .4) & (q < 1.45) & (V[:, 2] > 1.12); V[m, 0] /= q[m]; V[m, 2] = NT + (V[m, 2] - NT) / q[m]; return V
BLACK = srgb('#29282d'); shell('Kf_top', top_f, lambda V: .0095 + .006 * np.clip((.98 - V[:, 2]) / .06, 0, 1), BLACK, .8, 3, lambda V, c: c * (1 + .5 * np.clip((V[:, 2:3] - .9) / .4, 0, 1)), 14, scoop)
def in_jeans(v): return .055 < Z[v] < .955 and not (ax[v] > .19 and Z[v] > .60)
hand = lambda f: any(fs_ in range(256, 300) for fs_ in ())
leg_ids = None
# keep only what is connected to the legs, so the hands are left out
cand = [f for f in faces if all(in_jeans(v) for v in f)]; par = {}
def root(a):
    while par.setdefault(a, a) != a: par[a] = par[par[a]]; a = par[a]
    return a
for f in cand:
    for v in f[1:]: par[root(f[0])] = root(v)
big = {}
for f in cand: big.setdefault(root(f[0]), []).append(f)
jean_f = [f for g in big.values() for f in g if min(Z[v] for h in g[:40] for v in h) < .9 and max(ax[v] for v in f) < .22 and len(g) > 1000]
shell('Kf_jeans', jean_f, lambda V: .007 + .008 * np.clip((.35 - V[:, 2]) / .3, 0, 1), srgb('#34507a'), .9, 5, lambda V, c: c * (.85 + .35 * np.exp(-((V[:, 2:3] - .62) / .16) ** 2) * (V[:, 1:2] < 0)), 10)
for s in (1, -1):
    bm = bmesh.new(); m_ = C[(X * s > 0) & (Z < .085)]; mid = m_.mean(0); [bm.verts.new(tuple(mid + (v - mid) * (1.10, 1.07, 1.08))) for v in m_]; bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.dissolve_limit(bm, angle_limit=.12, verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update(); V = [tuple(v.co) for v in bm.verts]; F = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); Va = np.array(V)
    add('Kf_shoe' + ('L' if s > 0 else 'R'), V, F, np.where(Va[:, 2:3] < .014, srgb('#b9b3aa'), srgb('#efece6')), .7)
for s in (1, -1):  # gold hoops
    ear = C[k1['has'](29) & (ax > .084) & (X * s > 0) & (Z > 1.38)]; low = ear[np.argmin(ear[:, 2])]; K, J, R_, r_ = 28, 6, .0165, .0017; vs = []
    for i in range(K):
        a = 2 * math.pi * i / K
        for j in range(J): b = 2 * math.pi * j / J; rr = R_ + r_ * math.cos(b); vs.append((low[0] + s * (.006 + .80 * rr * math.sin(a) * .9) + .6 * r_ * math.sin(b), low[1] - .60 * rr * math.sin(a) + .8 * s * r_ * math.sin(b), low[2] - R_ + .003 + rr * math.cos(a)))
    add('Kf_ring' + ('L' if s > 0 else 'R'), vs, [(i * J + j, ((i + 1) % K) * J + j, ((i + 1) % K) * J + (j + 1) % J, i * J + (j + 1) % J) for i in range(K) for j in range(J)], srgb('#e2ab3e'), .25)
# skin that clothes hide is removed, so nothing pokes through
def hidden(v): return (Z[v] < .935 and not (ax[v] > .19 and Z[v] > .6)) or (.93 < Z[v] < (1.172 if Y[v] < 0 else 1.15) and ax[v] < (.135 if Z[v] < 1.15 else .112))
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i, f in enumerate(faces) if all(hidden(v) for v in f) or fs[i] in (47, 48)], context='FACES'); bm.to_mesh(me); bm.free(); me.update()
under = {tuple(sorted(f)) for f in cap}
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); PX = np.array([v.co[:] for v in me.vertices]); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (lambda q: min(q[:, 2]) > 1.40 and np.all(((q[:, 1] > -.070) & (q[:, 2] > 1.580 - (q[:, 1] + .070) * 1.8)) | ((q[:, 1] > .030) & (np.abs(q[:, 0]) < .085))))(PX[[v.index for v in f.verts]])], context='FACES'); bm.to_mesh(me); bm.free(); me.update()
def finer(o):  # one round of smoothing, so hems and curves are round
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; dg = bpy.context.evaluated_depsgraph_get(); new = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = new
finer(bpy.data.objects['Kf_top'])
def binding(o, r_, low, name):  # the sewn band around the neck and arm openings. It also keeps their edges clean.
    m = o.data; use, nx, vs, fc = {}, {}, [], []; P = np.array([v.co[:] for v in m.vertices]); Nn = np.array([v.normal[:] for v in m.vertices])
    for q in m.polygons:
        for e in q.edge_keys: use[e] = use.get(e, 0) + 1
    for (a_, b_), c in use.items():
        if c == 1: nx.setdefault(a_, []).append(b_); nx.setdefault(b_, []).append(a_)
    left = set(nx)
    while left:
        st = left.pop(); loop = [st]
        while True:
            go = [v for v in nx[loop[-1]] if v in left]
            if not go: break
            loop.append(go[0]); left.discard(go[0])
        if len(loop) < 12 or P[loop, 2].mean() < low: continue
        L_ = P[loop].copy(); M_ = Nn[loop].copy()
        for _ in range(7): L_ = .5 * L_ + .25 * (np.roll(L_, 1, 0) + np.roll(L_, -1, 0)); M_ = .5 * M_ + .25 * (np.roll(M_, 1, 0) + np.roll(M_, -1, 0))
        m.vertices.foreach_get('co', (buf := np.empty(len(P) * 3))); buf = buf.reshape(-1, 3); buf[loop] = L_; m.vertices.foreach_set('co', buf.ravel())
        T_ = np.roll(L_, -1, 0) - np.roll(L_, 1, 0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); M_ -= T_ * (M_ * T_).sum(1, keepdims=True); M_ /= np.linalg.norm(M_, axis=1, keepdims=True); B_ = np.cross(T_, M_); b0, n_ = len(vs), len(loop)
        for i in range(n_):
            for j in range(6): a_ = 2 * math.pi * j / 6; vs.append(L_[i] + M_[i] * r_ * .75 * math.sin(a_) + B_[i] * r_ * math.cos(a_))
        fc += [(b0 + i * 6 + j, b0 + i * 6 + (j + 1) % 6, b0 + ((i + 1) % n_) * 6 + (j + 1) % 6, b0 + ((i + 1) % n_) * 6 + j) for i in range(n_) for j in range(6)]
    q = add(name, vs, fc, BLACK * 1.7, .8); bmx = bmesh.new(); bmx.from_mesh(q.data); bmesh.ops.recalc_face_normals(bmx, faces=bmx.faces); bmx.to_mesh(q.data); bmx.free(); print('band', len(fc))
binding(bpy.data.objects['Kf_top'], .0036, 1.1, 'Kf_top_band')
print('dressed', {o.name: len(o.data.polygons) for o in S.objects if o.name.startswith('Kf_')}, 'jean groups', [len(g) for g in big.values()])

# --- the head gets twice the detail, so lips, lids and cheeks curve smoothly
keys = {k.name: np.array([d.co[:] for d in k.data]) for k in k1['ob'].data.shape_keys.key_blocks}
P0 = keys['Basis']; polys = [tuple(p.vertices) for p in me.polygons]; is_head = [min(P0[list(f), 2]) > 1.318 for f in polys]; hf = [f for f, h in zip(polys, is_head) if h]
colr = np.empty(len(me.loops) * 4, np.float32); me.attributes['Col'].data.foreach_get('color', colr); colr = colr.reshape(-1, 4); starts = [p.loop_start for p in me.polygons]
ids = sorted({v for f in hf for v in f}); at = {v: i for i, v in enumerate(ids)}; tm = bpy.data.meshes.new('Kf_tmp'); tm.from_pydata([tuple(P0[v]) for v in ids], [], [tuple(at[v] for v in f) for f in hf]); to = bpy.data.objects.new('Kf_tmp', tm); S.collection.objects.link(to)
ca = tm.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([colr[st:st + len(f)] for st, f, h in zip(starts, polys, is_head) if h]).ravel()); sub = to.modifiers.new('s', 'SUBSURF'); sub.levels = sub.render_levels = 1; sub.boundary_smooth = 'PRESERVE_CORNERS'
fine = {}
for name, P in keys.items():
    tm.vertices.foreach_set('co', P[ids].ravel()); tm.update(); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); ev = to.evaluated_get(dg).to_mesh(); co_ = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get('co', co_); fine[name] = co_.reshape(-1, 3)
    if name == 'Basis': ff = [tuple(p.vertices) for p in ev.polygons]; fc_ = np.empty(len(ev.loops) * 4, np.float32); ev.attributes['Col'].data.foreach_get('color', fc_)
    to.evaluated_get(dg).to_mesh_clear()
bpy.data.objects.remove(to); fo = add('Kf_face', fine['Basis'], ff, (1, 1, 1), .55); fo.data.attributes['Col'].data.foreach_set('color', fc_); fo.data.materials[0] = paint('K_skin')
for name in keys: fo.shape_key_add(name=name).data.foreach_set('co', fine[name].ravel())
# the fine head replaces the coarse one, and the two are sewn together point by point so the neck shows no line
kn = list(keys); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i, h in enumerate(is_head) if h], context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); edge_ = [e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts) > 1.25 and max(v.co.z for v in e.verts) < 1.42]; bmesh.ops.subdivide_edges(bm, edges=edge_, cuts=1, use_grid_fill=False); bm.to_mesh(me); bm.free(); me.update()
bk = {k.name: np.array([d.co[:] for d in k.data]) for k in k1['ob'].data.shape_keys.key_blocks}; use = {}
for q in me.polygons:
    for e in q.edge_keys: use[e] = use.get(e, 0) + 1
br_ = sorted({v for e, c in use.items() if c == 1 for v in e if 1.25 < bk['Basis'][v, 2] < 1.42}); use = {}
for f in ff:
    for i in range(len(f)): e = tuple(sorted((f[i], f[i - 1]))); use[e] = use.get(e, 0) + 1
fr_ = sorted({v for e, c in use.items() if c == 1 for v in e}); pairs = 0
for v in fr_:
    d = np.linalg.norm(bk['Basis'][br_] - fine['Basis'][v], axis=1); j = int(np.argmin(d))
    if d[j] < .006:
        pairs += 1
        for name in keys: fo.data.shape_keys.key_blocks[name].data[v].co = Vector(bk[name][br_[j]])
        fo.data.vertices[v].co = Vector(bk['Basis'][br_[j]])
for o in bpy.context.view_layer.objects: o.select_set(False)
ob_ = k1['ob']; ob_.hide_set(False); fo.hide_set(False); ob_.select_set(True); fo.select_set(True); bpy.context.view_layer.objects.active = ob_; bpy.ops.object.join(); me = ob_.data
bm = bmesh.new(); bm.from_mesh(me); a0 = len(bm.verts); bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if any(e.is_boundary for e in v.link_edges) and 1.25 < v.co.z < 1.42], dist=.00005); print('sewn', a0 - len(bm.verts), 'of', pairs, len(fr_), len(br_)); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
print('head', len(ff), 'body', len(me.polygons))
