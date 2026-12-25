# Step 2: hair, clothes, earrings.
import bpy, math, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
k1 = bpy.app.driver_namespace['k1']; add, srgb, S, me, C, faces, fs, paint = (k1[x] for x in ('add', 'srgb', 'S', 'me', 'C', 'faces', 'fs', 'paint'))
for p in ('Kf_hair', 'Kf_top', 'Kf_jeans', 'Kf_shoe', 'Kf_ring'): k1['drop'](p)
rng = np.random.default_rng(4); head = np.array((0, -.012, 1.49))
HAIR, LIGHT, DEEP = srgb('#43291c'), srgb('#75503a'), srgb('#22130d')
scalp = BVHTree.FromPolygons([tuple(v) for v in C], [f for f in faces if min(C[list(f), 2]) > 1.30])
def out_of_head(p, gap):
    hit, nrm, _, d = scalp.find_nearest(Vector(p)); q = np.array(p); h, nn = np.array(hit), np.array(nrm); side = (q - h) @ nn
    return h + nn * gap if side < gap else q
VS, FC, CC = [], [], []
def lock(path, width, thick, shade, seg=30, sides=6):
    """One thick, tapered lock of hair along a path."""
    P = np.array(path); t = np.linspace(0, 1, seg); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L /= L[-1]
    # a smooth curve through the points
    from numpy.polynomial import polynomial as _p
    Q = np.stack([np.interp(t, L, P[:, k]) for k in range(3)], 1)
    for _ in range(1): Q[1:-1] = .25 * Q[:-2] + .5 * Q[1:-1] + .25 * Q[2:]
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); base = len(VS)
    for i in range(seg):
        away = Q[i] - np.array((0, .01, min(1.5, max(Q[i][2], 1.2)))); away -= T[i] * (away @ T[i]); away /= np.linalg.norm(away) + 1e-9; side = np.cross(T[i], away)
        w = (min(1, .45 + t[i] * 4) * (1 - max(0, t[i] - .62) / .38 * .93)); tw = .35 * math.sin(t[i] * 9 + shade * 20)
        for j in range(sides):
            a = 2 * math.pi * j / sides + tw; o = math.cos(a); u = math.sin(a); VS.append(tuple(Q[i] + side * (o * width * w) + away * (u * thick * w)))
            g = .5 + .5 * u; groove = .82 + .18 * math.cos(a * 3); c = (DEEP * (1 - g) + (HAIR * (1 - .45 * g * shade) + LIGHT * .45 * g * shade) * g) * groove; CC.append(c * (.72 + .38 * min(1, t[i] * 1.8)))
    for i in range(seg - 1):
        for j in range(sides): FC.append((base + i * sides + j, base + i * sides + (j + 1) % sides, base + (i + 1) * sides + (j + 1) % sides, base + (i + 1) * sides + j))
    FC.append(tuple(base + (seg - 1) * sides + j for j in range(sides))); FC.append(tuple(base + j for j in range(sides))[::-1])
def strand(s, back, layer, length, wave, width, thick, turns=3.0):
    """From the middle parting, over the head, past the temple, down to the shoulder. `back` runs from 0 at the face to 1 behind."""
    y0 = -.112 + back * .162; hit = scalp.ray_cast(Vector((s * .002, y0, 1.8)), Vector((0, 0, -1)))[0]; top = np.array(hit) + (0, 0, .002 + layer * .7); pts = [top]
    ang = -.42 + back * 1.92; side = np.array((s * .101 * math.cos(ang), -.004 + .110 * math.sin(ang), 1.475 - .01 * back))
    for u in np.linspace(.12, 1, 9):
        a = u * math.pi / 2; p = np.array((side[0] * math.sin(a), y0 + (side[1] - y0) * (u ** 1.15), side[2] + (top[2] - side[2]) * math.cos(a) ** (.9 + .75 * max(0, 1 - back * 5)))); pts.append(out_of_head(p, .007 + layer + .013 * math.sin(u * math.pi)))
    e = pts[-1]; ph = rng.uniform(0, 6.28); n_ = 22; out = np.array((e[0], e[1] - .0, 0)); out /= np.linalg.norm(out) + 1e-9; along = np.array((-out[1], out[0], 0))
    for i in range(1, n_ + 1):
        v = i / n_; q = e + out * (.034 * math.sin(min(1, v * 1.5) * math.pi / 2) - .014 * v) + np.array((0, -.030 * v if back < .3 else -.004 * v, -length * v)); amp = wave * min(1, v * 2.5) * (1 - .25 * v)
        q = q + along * amp * math.sin(v * 6.283 * turns + ph) + out * amp * .75 * math.cos(v * 6.283 * turns + ph)
        if q[2] > 1.34 and q[1] < -.035: q[0] = s * max(abs(q[0]), .096)          # keep the face clear
        if q[2] > 1.36: q = out_of_head(q, .006 + layer)
        if q[2] < 1.30: q[1] = q[1] if back > .45 else min(q[1], -.02)               # fall in front of the shoulder
        pts.append(q)
    lock(pts, width, thick, rng.uniform(.25, 1))
for s in (1, -1):
    for i, b in enumerate(np.linspace(0, 1.0, 13)): strand(s, b, .000, .275 + .02 * math.sin(i * 2.1), .010, .026, .012)        # under layer
    for i, b in enumerate(np.linspace(.03, .99, 14)): strand(s, b, .009, .255 + .035 * math.sin(i * 1.7 + s), .015, .019, .010)  # upper layer
    for i, b in enumerate((.0, .06, .14, .25, .4, .58, .78, .95)): strand(s, b, .015, .235 + .04 * (i % 2), .018, .012, .008, 3.6)  # loose curls
hair = add('Kf_hair', VS, FC, np.array(CC), .42)
# a cap under the locks so the scalp never shows
cap = [f for f in faces if min(C[list(f), 2]) > 1.40 and all((C[v, 1] > -.085 and C[v, 2] > 1.565 - (C[v, 1] + .085) * 1.9) or (C[v, 1] > .015 and abs(C[v, 0]) < .1 and C[v, 2] > 1.385) for v in f) and not any(29 in k1['sets'][v] for v in f)]
N = np.empty(len(C) * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
def shell(name, keep, gap, color, rough, steps=0, shade=None, edge_steps=0):
    ids = sorted({v for f in keep for v in f}); at = {v: i for i, v in enumerate(ids)}; V = C[ids].copy(); F = [tuple(at[v] for v in f) for f in keep]
    e = np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]); d = np.bincount(e.ravel(), minlength=len(V))[:, None]
    cnt = {}
    for a, b in e: cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
    rim = np.array([k for k, c in cnt.items() if c == 1]); onrim = np.zeros(len(V), bool); onrim[rim.ravel()] = True
    for _ in range(edge_steps):  # straighten the hems
        t = np.zeros_like(V); np.add.at(t, rim[:, 0], V[rim[:, 1]]); np.add.at(t, rim[:, 1], V[rim[:, 0]]); k = np.bincount(rim.ravel(), minlength=len(V))[:, None]; V[onrim] = (.5 * V + .5 * t / np.maximum(k, 1))[onrim]
        t = np.zeros_like(V); np.add.at(t, e[:, 0], V[e[:, 1]]); np.add.at(t, e[:, 1], V[e[:, 0]]); V[~onrim] = (.8 * V + .2 * t / d)[~onrim]
    n_ = N[ids]
    if edge_steps:
        for i in range(len(V)): h, nn, _, _ = whole.find_nearest(Vector(V[i])); V[i] = h; n_[i] = nn
    V = V + n_ * (gap(V) if callable(gap) else np.full(len(ids), gap))[:, None]
    for _ in range(steps):
        t = np.zeros_like(V); np.add.at(t, e[:, 0], V[e[:, 1]]); np.add.at(t, e[:, 1], V[e[:, 0]]); V[~onrim] = (.5 * V + .5 * t / d)[~onrim]
    o = add(name, V, F, color if shade is None else shade(V, color), rough); return o
whole = BVHTree.FromPolygons([tuple(v) for v in C], faces)
shell('Kf_haircap', cap, .006, DEEP * 1.3, .6)
# --- black tank top with a scooped neck, dark jeans, white sneakers
X, Y, Z = C.T; ax = np.abs(X)
neck = np.where(ax < .050, np.where(Y < -.01, 1.192, 1.225) + .055 * (ax / .050) ** 3, 9)
def in_top(v): return .90 < Z[v] < min(neck[v], 1.300) and ax[v] < (.128 if Z[v] < 1.165 else .128 - (Z[v] - 1.165) * .36)
top_f = [f for f in faces if sum(in_top(v) for v in f) >= 3 and max(ax[v] for v in f) < .16]
BLACK = srgb('#1d1c20'); shell('Kf_top', top_f, lambda V: .008 + .006 * np.clip((.98 - V[:, 2]) / .06, 0, 1), BLACK, .8, 3, lambda V, c: c * (1 + .5 * np.clip((V[:, 2:3] - .9) / .4, 0, 1)), 14)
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
    ear = C[(ax > .088) & (X * s > 0) & (Z > 1.38) & (Z < 1.47)]; low = ear[np.argmin(ear[:, 2])]; K, J, R_, r_ = 24, 6, .0135, .0021; vs = []
    for i in range(K):
        a = 2 * math.pi * i / K
        for j in range(J): b = 2 * math.pi * j / J; rr = R_ + r_ * math.cos(b); vs.append((low[0] + s * .001 + r_ * math.sin(b), low[1] + rr * math.sin(a), low[2] - R_ + .003 + rr * math.cos(a)))
    add('Kf_ring' + ('L' if s > 0 else 'R'), vs, [(i * J + j, ((i + 1) % K) * J + j, ((i + 1) % K) * J + (j + 1) % J, i * J + (j + 1) % J) for i in range(K) for j in range(J)], srgb('#e2ab3e'), .25)
# skin that clothes hide is removed, so nothing pokes through
def hidden(v): return (Z[v] < .935 and not (ax[v] > .19 and Z[v] > .6)) or (.93 < Z[v] < 1.15 and ax[v] < .112)
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i, f in enumerate(faces) if all(hidden(v) for v in f)], context='FACES'); bm.to_mesh(me); bm.free(); me.update()
print('dressed', {o.name: len(o.data.polygons) for o in S.objects if o.name.startswith('Kf_')}, 'jean groups', [len(g) for g in big.values()])
