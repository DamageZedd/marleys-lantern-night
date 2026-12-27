# Step 1: shape Kaitlyn's face on the clean base, give it expressions, and color the skin.
import bpy, math
import numpy as np
from mathutils import Vector
S = bpy.data.scenes['KaitlynFix']; bpy.context.window.scene = S
def drop(prefix):
    for o in [o for o in bpy.data.objects if o.name.startswith(prefix)]: bpy.data.objects.remove(o)
src = bpy.data.objects['K_body']; src.hide_set(True); drop('Kf_')
me = src.data.copy(); ob = bpy.data.objects.new('Kf_body', me); S.collection.objects.link(ob)
n = len(me.vertices); C = np.empty(n * 3); me.vertices.foreach_get('co', C); C = C.reshape(-1, 3)
fs = np.array([d.value for d in me.attributes['.sculpt_face_set'].data]); faces = [tuple(p.vertices) for p in me.polygons]
sets = [set() for _ in range(n)]
for f, a in zip(faces, fs):
    for v in f: sets[v].add(int(a))
has = lambda *k: np.array([bool(s & set(k)) for s in sets])
E = np.array([e.vertices[:] for e in me.edges]); deg = np.bincount(E.ravel(), minlength=n)
def spread(w, steps, pin=None):
    w = w.astype(float); keep = w.copy()
    for _ in range(steps):
        t = np.bincount(E[:, 0], w[E[:, 1]], n) + np.bincount(E[:, 1], w[E[:, 0]], n); w = .4 * w + .6 * t / deg
        if pin is not None: w[pin] = keep[pin]
    return w
def bump(X, at, r, d, both=True):
    out = np.zeros_like(X)
    for s in ((1, -1) if both else (1,)):
        c = np.array(at) * (s, 1, 1); out += np.exp(-(((X - c) / r) ** 2).sum(1))[:, None] * (np.array(d) * (s, 1, 1))
    return out
head = C[:, 2] > 1.31; ear = has(29) & (np.abs(C[:, 0]) > .088)
# --- a grown-up, fuller face with a softer nose
D = np.zeros_like(C)
D += bump(C, (0, -.135, 1.345), (.05, .06, .032), (0, -.003, -.007), False) + bump(C, (.045, -.095, 1.358), .034, (.0095, -.004, -.009)) + bump(C, (.072, -.06, 1.395), .04, (.008, 0, -.002)) + bump(C, (.022, -.13, 1.345), .02, (.006, 0, -.002))
D += bump(C, (.052, -.115, 1.412), .026, (.003, -.005, 0)) + bump(C, (0, -.10, 1.60), (.09, .09, .05), (0, .006, -.004), False)
D += bump(C, (0, -.128, 1.338), .02, (0, -.0025, -.001), False) + bump(C, (0, -.142, 1.458), .013, (0, -.0045, 0), False)
D += bump(C, (.0535, -.114, 1.4355), .0125, (0, 0, -.0030))
D *= head[:, None]; C = C + D
# a button nose: melt the old one, then a low soft bridge and a round tip
def melt(w, times):
    global C
    for _ in range(times): t_ = np.stack([np.bincount(E[:, 0], C[E[:, 1], a], n) + np.bincount(E[:, 1], C[E[:, 0], a], n) for a in range(3)], 1) / deg[:, None]; C = C + (t_ - C) * (w * .6)[:, None]
zone = lambda at, r: np.exp(-(((C - np.array(at)) / np.array(r)) ** 2).sum(1)) * (C[:, 1] < -.09)
nose = np.exp(-(((C - (0, -.150, 1.418)) / (.03, .035, .028)) ** 2).sum(1)); C[:, 0] *= 1 - .27 * nose
melt(np.clip(zone((0, -.145, 1.445), (.022, .04, .024)) * 1.3, 0, 1), 26); melt(np.clip(zone((0, -.155, 1.416), (.017, .03, .014)) * 1.2, 0, 1), 5)
C += bump(C, (0, -.150, 1.4180), (.0135, .03, .0125), (0, -.0150, .0036), False) + bump(C, (0, -.140, 1.444), (.012, .03, .016), (0, -.0030, 0), False) + bump(C, (.0165, -.136, 1.4120), (.0065, .02, .0070), (.0010, -.0046, .0010))
melt(np.clip(zone((0, -.160, 1.4120), (.020, .03, .012)) * 1.1, 0, 1), 3); C += bump(C, (0, -.160, 1.4185), (.0070, .03, .0075), (0, -.0036, .0004), False)
C += zone((0, -.150, 1.383), (.034, .03, .020))[:, None] * np.array((0, .0045, 0))
# a round tip and soft wings: the skin is laid over three balls
tip_ = C[(np.abs(C[:, 0]) < .004) & (C[:, 2] > 1.40) & (C[:, 2] < 1.435)][:, 1].min(); print('nose tip was', tip_.round(4))
nz_ = lambda r: np.exp(-(((C - np.array((0, -.150, 1.416))) / np.array((.026, .035, .022)) / r) ** 4).sum(1)) * (C[:, 1] < -.112)
melt(np.clip(nz_(.95), 0, 1), 9)
for c_, r_ in (((0, tip_ + .0176, 1.4180), .0148), ((.0128, tip_ + .0225, 1.4120), .0098), ((-.0128, tip_ + .0225, 1.4120), .0098)):
    q = C - np.array(c_); d_ = np.linalg.norm(q, axis=1); w_ = np.clip((r_ * 1.35 - d_) / (r_ * .35), 0, 1) * (C[:, 1] < c_[1] + .004) * head; C = C + q / np.maximum(d_, 1e-6)[:, None] * (np.maximum(0, r_ - d_) * w_)[:, None]
C += bump(C, (0, -.150, 1.4385), (.0120, .03, .0130), (0, -.0042, 0), False) * head[:, None]; melt(np.clip(nz_(1.15), 0, 1) * .8, 4)
# round, full cheeks and a small soft chin
C += (bump(C, (.058, -.095, 1.385), .034, (.0065, -.0065, 0)) + bump(C, (.050, -.080, 1.350), .028, (.0060, -.001, .0005)) + bump(C, (0, -.135, 1.336), (.020, .03, .014), (0, -.0030, .0010), False)) * head[:, None]
C[:, 0] *= 1 - .045 * np.exp(-((C[:, 2] - 1.52) / .05) ** 2) * head
melt(np.exp(-((C[:, 2] - 1.352) / .026) ** 2) * (C[:, 1] < -.03) * head * np.clip((np.abs(C[:, 0]) - .036) / .012, 0, 1), 8)
thick = np.exp(-((C[:, 2] - 1.322) / .028) ** 2) * (np.abs(C[:, 0]) < .075); C[:, 0] *= 1 + .16 * thick; C[:, 1] = .01 + (C[:, 1] - .01) * (1 + .08 * thick * (C[:, 1] > -.06))
for s in (1, -1):
    m = has(29) & (C[:, 0] * s > .086); p = np.array([s * .09, -.012, 1.442]); C[m] = p + (C[m] - p) * .74
# --- body: softer arms and shoulders than the base
me.vertices.foreach_set('co', C.ravel()); me.update(); N = np.empty(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
arm = np.clip((np.abs(C[:, 0]) - .13) / .05, 0, 1) * np.clip((1.3 - C[:, 2]) / .05, 0, 1) * np.clip((C[:, 2] - .90) / .10, 0, 1); C += N * (arm * .0100)[:, None]
belly = np.exp(-((C[:, 2] - 1.02) / .09) ** 2) * (np.abs(C[:, 0]) < .16); C += N * (belly * .008)[:, None]
sw = np.clip((np.abs(C[:, 0]) - .055) / .075, 0, 1); sw = sw * sw * (3 - 2 * sw) * np.clip((1.325 - C[:, 2]) / .05, 0, 1) * np.clip((C[:, 2] - .55) / .1, 0, 1); C[:, 0] += np.sign(C[:, 0]) * .012 * sw
C[:, 0] *= 1 + .07 * np.exp(-((C[:, 2] - 1.05) / .06) ** 2) * (np.abs(C[:, 0]) < .15)
me.vertices.foreach_set('co', C.ravel()); me.update()
# --- expressions
inner = has(47, 48); low = has(46) & ~has(44, 45, 49, 6); jaw = np.where(has(48), 1.0, 0); jaw[has(46)] = np.clip((.062 - np.abs(C[has(46), 0])) / .03, 0, 1) * np.clip((-.05 - C[has(46), 1]) / .04, 0, 1)
up = has(47, 45) | (has(44) & ~has(46)); jaw[up & ~has(46, 48)] = 0; jaw = spread(jaw, 5)
rim_low, rim_up = has(46) & has(48), has(47) & has(44, 45)
jaw[rim_low & (np.abs(C[:, 0]) < .024)] = 1; jaw[rim_up & (np.abs(C[:, 0]) < .027)] = 0
MX, MZ = .034, 1.383
def corners(dx, dy, dz, lip=.021):
    a = np.abs(C[:, 0]) / MX; side = np.where(a <= 1, 1, np.exp(-((a - 1) / .75) ** 2)); near = np.exp(-((C[:, 2] - MZ) / lip) ** 2) * np.clip((-.04 - C[:, 1]) / .03, 0, 1) * head; t = np.minimum(a, 1.25)
    return np.stack([np.sign(C[:, 0]) * dx * t, dy * t ** 2, dz * t ** 2], 1) * (side * near)[:, None]
def opened(d, back=.12): return np.stack([np.zeros(n), jaw * d * back * 2, -jaw * d * np.clip(1.05 - (np.abs(C[:, 0]) / (.042 + .055 * np.clip((1.368 - C[:, 2]) / .016, 0, 1))) ** 3, .15, 1.05)], 1)
upper = spread(np.where(rim_up & (np.abs(C[:, 0]) < .03), 1.0, 0), 6); upper = np.clip(upper / upper.max(), 0, 1); upper[jaw > .5] = 0
raise_lip = lambda d: np.stack([np.zeros(n), np.zeros(n), upper * d], 1)
cheeks = lambda k: bump(C, (.054, -.112, 1.418), .023, (.003 * k, -.005 * k, .006 * k))
EL = np.array((.047329, -.080404, 1.463278)); lid = np.zeros(n); lidv = np.zeros_like(C); squint = np.zeros_like(C); wide = np.zeros_like(C)
rim = has(27) & has(28)
for s in (1, -1):
    c = EL * (s, 1, 1); q = C - c; r = np.linalg.norm(q, axis=1); up_ = q[:, 2] > -.004; ring = has(27, 28, 37) & (q[:, 0] * 1 != 9) & (C[:, 0] * s > 0)
    w = spread((has(28, 37) & (C[:, 0] * s > 0)).astype(float), 3); w = np.where(ring, w, w * .5) * up_
    # The lid slides down over the eyeball: turn around the eye, keep the distance.
    el = np.arctan2(q[:, 2], -q[:, 1]); flat = np.hypot(q[:, 1], q[:, 2]); goal = -.68; e2 = el + (goal - el) * np.clip(w, 0, 1) * np.clip(el - goal, 0, 1.5) / np.maximum(el - goal, 1e-6) * .97
    moved = np.stack([C[:, 0], c[1] - flat * np.cos(e2), c[2] + flat * np.sin(e2)], 1); fr = np.clip((.062 - r) / .012, 0, 1) * (C[:, 0] * s > 0) * (q[:, 1] < .0); lidv += (moved - C) * fr[:, None]
    lowlid = np.exp(-((q[:, 2] + .027) / .012) ** 2) * np.exp(-(q[:, 0] / .035) ** 2) * (C[:, 0] * s > 0) * (q[:, 1] < 0); squint[:, 2] += .0014 * lowlid
    top = np.exp(-((q[:, 2] - .02) / .012) ** 2) * np.exp(-(q[:, 0] / .035) ** 2) * (C[:, 0] * s > 0) * (q[:, 1] < 0); wide[:, 2] += .0035 * top
C += .85 * wide - .5 * squint; me.vertices.foreach_set('co', C.ravel()); me.update()
smile = corners(.0125, .0060, .0145) + opened(.0095) + raise_lip(.0036) + cheeks(1.15) + 1.5 * squint
wow = corners(.0110, .0055, .0140) + opened(.0240) + raise_lip(.0038) + cheeks(1.1) + .7 * wide
worry = corners(.001, .001, -.0085) + opened(.006) + raise_lip(.001) + bump(C, (.02, -.13, 1.50), .016, (-.003, -.002, .003))
ob.shape_key_add(name='Basis')
for name, d in (('smile', smile), ('wow', wow), ('worry', worry), ('blink', lidv)):
    k = ob.shape_key_add(name=name); k.data.foreach_set('co', (C + d).ravel())
# --- color, per face corner so edges stay crisp
srgb = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)])
SKIN, WARM, LIP, DARK = srgb('#f2bd9c'), srgb('#ea8f78'), srgb('#c8645f'), srgb('#3c1012')
tint = np.tile(SKIN, (n, 1)); mix = lambda w, c: tint * (1 - w[:, None]) + c * w[:, None]
near = lambda at, r: sum(np.exp(-(((C - np.array(at) * (s, 1, 1)) / r) ** 2).sum(1)) for s in (1, -1))
tint = mix(np.clip(near((.060, -.105, 1.408), .032) * .55 + near((0, -.165, 1.418), .017) * .20 + near((.05, -.115, 1.488), .017) * .26 + near((.1, 0, 1.44), .03) * .35, 0, .8), WARM)
tint = tint * (1 - np.clip(near((.0085, -.146, 1.4055), (.0050, .012, .0036)) * .32 + near((.0245, -.128, 1.412), .006) * .26 + near((0, -.158, 1.4035), (.011, .02, .0045)) * .16, 0, .6)[:, None] * np.array((.55, .8, .85)))  # nostrils and the crease beside them
ring_ = np.full(n, 99); ring_[rim_low | rim_up] = 0
for k in range(1, 7):
    t = np.minimum.reduce([np.full(n, 99)]); a, b = E[:, 0], E[:, 1]; hit = (ring_[a] == k - 1) & (ring_[b] > k); ring_[b[hit]] = k; hit = (ring_[b] == k - 1) & (ring_[a] > k); ring_[a[hit]] = k
def far_from(m, thin, full, soft=.0013):
    A = C[m & (np.abs(C[:, 0]) < .0335) & (C[:, 1] < -.112)]; d = np.full(n, 9.); q = np.flatnonzero(head & (np.abs(C[:, 0]) < .05) & (C[:, 1] < -.09)); d[q] = np.sqrt(((C[q][:, None] - A[None]) ** 2).sum(2)).min(1)
    u = np.clip(1 - (C[:, 0] / .0365) ** 2, 0, 1)
    return np.clip((thin * np.sqrt(u) + full * u - d) / soft + .5, 0, 1) * (np.abs(C[:, 0]) < .0365)
lw = np.maximum(far_from(rim_low, .0044, .0096) * has(46), far_from(rim_up, .0040, .0080) * (has(44, 45)))
tint = tint * (1 - lw[:, None]) + LIP * lw[:, None]
layer = me.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); cols = np.ones((len(me.loops), 4), np.float32); li = 0; lipf = []
for f, a in zip(faces, fs):
    lip = a not in (47, 48) and max(ring_[v] for v in f) <= 2
    lipf.append(lip)
    for v in f:
        cols[li, :3] = DARK if a in (47, 48) else tint[v]; li += 1
layer.data.foreach_set('color', cols.ravel())
def paint(name, rough=.55, base=None, emit=0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; N_, L = m.node_tree.nodes, m.node_tree.links; bs = next(x for x in N_ if x.type == 'BSDF_PRINCIPLED'); bs.inputs['Roughness'].default_value = rough
    at = next((x for x in N_ if x.type == 'ATTRIBUTE'), None) or N_.new('ShaderNodeAttribute'); at.attribute_name = 'Col'; L.new(at.outputs['Color'], bs.inputs['Base Color']); return m
me.materials.clear(); me.materials.append(paint('K_skin'))
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.attributes.remove(me.attributes['sharp_face']) if 'sharp_face' in me.attributes else None
def add(name, vs, fs_, color, rough=.4, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in vs], [], fs_); o = bpy.data.objects.new(name, m); S.collection.objects.link(o)
    a = m.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); color = np.asarray(color, float); c = np.ones((len(m.loops), 4), np.float32); lv = np.empty(len(m.loops), int); m.loops.foreach_get('vertex_index', lv); c[:, :3] = color if color.ndim == 1 else color[lv]; a.data.foreach_set('color', c.ravel())
    m.materials.append(paint('K_' + name[3:].split('.')[0], rough)); m.polygons.foreach_set('use_smooth', [smooth] * len(m.polygons)); return o
# --- eyes: white, hazel iris, pupil and a highlight, as rings around the way the eye looks
WHITE_, IRIS, RIMC, PUPIL = srgb('#fbf6f0'), srgb('#6e4524'), srgb('#241308'), srgb('#0a0605')
R = .0372
for side, s in (('L', 1), ('R', -1)):   # a smooth ball with a slight cornea. The game's shader paints iris, pupil and shine from the UVs.
    vs, K, turns_ = [(0, -R - .0011, 0)], 40, np.linspace(0, 1.72, 17)[1:]
    for a in turns_:
        q = R + .0011 * max(0, 1 - (a / .52) ** 2) ** 1.5
        for i in range(K): t = 2 * math.pi * i / K; vs.append((q * math.sin(a) * math.cos(t), -q * math.cos(a), q * math.sin(a) * math.sin(t)))
    fc = [(0, 1 + i, 1 + (i + 1) % K) for i in range(K)] + [(1 + j * K + i, 1 + (j + 1) * K + i, 1 + (j + 1) * K + (i + 1) % K, 1 + j * K + (i + 1) % K) for j in range(len(turns_) - 1) for i in range(K)]
    o = add('Kf_eye' + side, vs, fc, (1, 1, 1), .12); o.location = EL * (s, 1, 1); uv_ = o.data.uv_layers.new(name='UVMap').data
    o.data.flip_normals() if o.data.polygons[0].normal.y > 0 else None
    for l in o.data.loops:
        v = o.data.vertices[l.vertex_index].co; a = math.acos(max(-1, min(1, -v.y / v.length))); m_ = math.hypot(v.x, v.z) + 1e-9; uv_[l.index].uv = (.5 + v.x / m_ * a / 4, .5 + v.z / m_ * a / 4)   # the angle from the middle, over 4
# --- teeth and tongue. The teeth hang from the lip line, so they fit every expression.
up_i = [i for i in np.flatnonzero(rim_up) if abs(C[i, 0]) < .036 and C[i, 1] < -.115]; lo_i = [i for i in np.flatnonzero(rim_low) if abs(C[i, 0]) < .036 and C[i, 1] < -.115]
WIDTHS = (.0086, .0068, .0072, .0064, .0062, .0060); BITE = (0, .0007, .0001, .0006, .0008, .0010); IN_ = (0, .12, .30, .5, .70, .88, 1); ROWS_ = (0, .35, .7, .9, 1)
TOOTH = [(s, k, q) for s in (-1, 1) for k in range(len(WIDTHS)) for q in IN_]
def teeth(X):
    A, B = X[up_i], X[lo_i]; A, B = A[np.argsort(A[:, 0])], B[np.argsort(B[:, 0])]; w = min(-A[0, 0], A[-1, 0]) * .93; full = sum(WIDTHS); vs = []
    for s, k, q in TOOTH:
        x = s * (sum(WIDTHS[:k]) + WIDTHS[k] * q) * w / full; a = np.array([np.interp(x, A[:, 0], A[:, c]) for c in (1, 2)]); bz = np.interp(x, B[:, 0], B[:, 2]); k_ = (x / w) ** 2; y = a[0] + .0045 + .0030 * k_; top = a[1] + .006; e = abs(2 * q - 1)
        bot = max(a[1] - .0122 * (1 - .50 * k_) + BITE[k], bz - .0015) + .0016 * e ** 5
        for r in ROWS_: vs.append((x, y - .0011 * (1 - e ** 3) - .0009 * math.sin(math.pi * min(1, r * .9)) + .0010 * r ** 6, top + (bot - top) * r))
    return vs
tv = teeth(C + smile); q_, r_n = len(IN_), len(ROWS_); tf = []
for c in range(len(TOOTH) - 1):
    if (c + 1) % q_ == 0: continue
    flip_ = TOOTH[c][0] < 0
    for r in range(r_n - 1): f = (c * r_n + r, c * r_n + r + 1, (c + 1) * r_n + r + 1, (c + 1) * r_n + r); tf.append(f[::-1] if flip_ else f)
to_ = add('Kf_teeth', teeth(C), tf, np.array([srgb('#fff8ee') * (.62 + .38 * min(1, (1 - abs(2 * q - 1)) / .16)) * (1 - .10 * k / 5) for s, k, q in TOOTH for r in ROWS_]), .25)
for k, d in (('Basis', 0), ('smile', smile), ('wow', wow), ('worry', worry), ('blink', 0)): to_.shape_key_add(name=k).data.foreach_set('co', np.array(teeth(C + d)).ravel())
t = [(.019 * math.sin(a) * math.cos(b), -.098 - .027 * math.sin(a) * math.sin(b) , 1.3465 + .007 * math.cos(a)) for a in np.linspace(.01, 3.13, 9) for b in np.linspace(0, 2 * math.pi, 17)[:-1]]
add('Kf_tongue', t, [(j * 16 + i, (j + 1) * 16 + i, (j + 1) * 16 + (i + 1) % 16, j * 16 + (i + 1) % 16) for j in range(8) for i in range(16)], srgb('#c9616a'), .4)
# a clean, dark inside of the mouth. Only its inner side shows.
mv = [(.043 * math.sin(a) * math.cos(b), -.096 + .042 * math.sin(a) * math.sin(b), 1.370 + .036 * math.cos(a)) for a in np.linspace(.02, 3.12, 11) for b in np.linspace(0, 2 * math.pi, 21)[:-1]]
mo = add('Kf_mouth', mv, [(j * 20 + i, j * 20 + (i + 1) % 20, (j + 1) * 20 + (i + 1) % 20, (j + 1) * 20 + i) for j in range(10) for i in range(20)], DARK, .8); mo.data.materials[0].use_backface_culling = True
mc = sum((p.normal.dot(p.center - Vector((0, -.096, 1.370))) for p in mo.data.polygons)); mo.data.flip_normals() if mc > 0 else None
# --- eyebrows and lashes, laid on the skin
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromPolygons([tuple(v) for v in C], faces)
def on_skin(x, z, out=.0015):
    h = tree.ray_cast(Vector((x, -.4, z)), Vector((0, 1, 0))); return np.array(h[0]) + np.array(h[1]) * out
BROW = srgb('#4a2d1d'); BROWS = {'Basis': (0, 0, 0), 'smile': (.0012, .0018, 0), 'wow': (.008, .008, .003), 'worry': (.012, .000, -.004), 'blink': (0, -.002, 0)}
def brow_at(t, a, shape, out):
    """A point on the brow: t runs from the nose to the temple, a from the lower edge (-1) to the upper one (1)."""
    inner_, arch_, tail = shape; x = .0165 + .062 * t; u = min(1, max(0, t)); z = 1.5000 + .0050 * math.sin(math.pi * min(1, u * .78 + .10)) - .0105 * u ** 2.2 + inner_ * (1 - u) ** 1.5 + arch_ * math.sin(math.pi * u) + tail * u
    w = .0066 * min(1, .25 + u * 9) ** .6 * (1 - .10 * u) * (1 if u < .5 else 1 - ((u - .5) / .5) ** 1.5 * .86); return on_skin(x, z + w * a, out)
rb = np.random.default_rng(3); HAIRS = []
for i in range(240):
    t0 = rb.uniform(-.01, .93) ** 1.0; a0 = rb.uniform(-.95, .80); up_a = (1.5 - 1.3 * min(1, t0 * 2.4)) if a0 < .2 else -.5 * min(1, t0 * 2); long_ = rb.uniform(.11, .17) * (1 - .30 * t0); HAIRS.append((t0, a0, long_, up_a * rb.uniform(.5, 1), rb.uniform(.0004, .0016), rb.uniform(.00050, .00085), rb.uniform(.6, 1.25)))
def brow(s, *shape):
    vs = []
    for t0, a0, long_, up_a, lift_, wid, _ in HAIRS:
        P = np.array([brow_at(t0 + long_ * q * (1 if t0 > .1 else .45 + 5 * t0 * .55), max(-1.05, min(1.05, a0 + up_a * q)), shape, .0004 + lift_ * (1 - (1 - q) ** 2)) for q in (0, .35, .7, 1)]); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; sd = np.cross(T, (0, -1, 0)); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-12
        for q, (p, d) in enumerate(zip(P, sd)): w = wid * (.8, 1, .75, .12)[q]; vs += [p - d * w, p + (0, -w * .7, 0), p + d * w]
    return [(v[0] * s, v[1], v[2]) for v in vs]
fb = [(12 * h + 3 * q + j, 12 * h + 3 * q + j + 1, 12 * h + 3 * q + j + 4, 12 * h + 3 * q + j + 3) for h in range(len(HAIRS)) for q in range(3) for j in range(2)]
def under(s, *shape): return [(v[0] * s, v[1], v[2]) for v in (brow_at(-.03 + 1.04 * i / 24, -1.25 + 2.5 * j / 6, shape, .00035) for i in range(25) for j in range(7))]
fu = [(7 * i + j, 7 * i + 7 + j, 7 * i + 8 + j, 7 * i + 1 + j) for i in range(24) for j in range(6)]; near_skin = [int(np.argmin(((C - np.array(v)) ** 2).sum(1))) for v in under(1, 0, 0, 0)]
fade_ = np.array([max(0, 1 - (abs(-1.25 + 2.5 * j / 6) / 1.2) ** 4) * min(1, i / 5) * min(1, (24 - i) / 4) for i in range(25) for j in range(7)])[:, None] * .80
for side, s in (('L', 1), ('R', -1)):
    uc = tint[near_skin] * (1 - fade_) + BROW * 1.1 * fade_
    for name, make, fc_b, col in (('Kf_under' + side, under, fu, uc), ('Kf_brow' + side, brow, fb, np.repeat([BROW * h[6] for h in HAIRS], 12, 0))):
        o = add(name, make(s, 0, 0, 0), fc_b, col, .8)
        if sum(p.normal.y for p in o.data.polygons) > 0: o.data.flip_normals()
        for k, d in BROWS.items(): o.shape_key_add(name=k).data.foreach_set('co', np.array(make(s, *d)).ravel())
        if name.startswith('Kf_brow'):
            u_ = o.data.uv_layers.new(name='UVMap').data
            for l in o.data.loops: h = l.vertex_index // 12; u_[l.index].uv = (.02 + .2 * (h * .618 % 1) + (l.vertex_index % 3) * .003, (l.vertex_index % 12 // 3) * .02 + h * .37 % 1)
LR = np.random.default_rng(8); LASHES = [(f, LR.uniform(-.10, .10), LR.uniform(.85, 1.15)) for f in np.linspace(.10, 1, 30)]; LOWER = [(f, LR.uniform(-.1, .1), LR.uniform(.8, 1.2)) for f in np.linspace(.30, .97, 16)]
def lid_edges(X, s, xs=None):
    """The edges of the opening as seen from the front: the lowest skin of the upper lid and the highest of the lower one, column by column."""
    tr = BVHTree.FromPolygons([tuple(v) for v in X], EYE_F); c = EL * (s, 1, 1); up_, low_, xs_ = [], [], np.linspace(-.036, .036, 73) if xs is None else xs
    for x in xs_:
        seen = []
        for z in np.arange(-.032, .032, .0004):
            if x * x + z * z >= R * R: continue
            h = tr.ray_cast(Vector((c[0] + x * s, -.4, c[2] + z)), Vector((0, 1, 0)))[0]; ball = c[1] - math.sqrt(R * R - x * x - z * z)
            if h is None or h.y > ball: seen.append(z)
        if seen: cuts = [0] + [i + 1 for i in range(len(seen) - 1) if seen[i + 1] - seen[i] > .0006] + [len(seen)]; seen = max((seen[a:b_] for a, b_ in zip(cuts, cuts[1:])), key=len)
        def at(z): h = tr.ray_cast(Vector((c[0] + x * s, -.4, c[2] + z)), Vector((0, 1, 0)))[0]; return np.array(h[:]) if h is not None else np.array((c[0] + x * s, c[1] - R, c[2] + z))
        up_.append(at(max(seen) + .0006) if seen else None); low_.append(at(min(seen) - .0006) if seen else None)
    return xs_, up_, low_
EYE_F = [f for f in faces if np.linalg.norm(np.abs(C[list(f)].mean(0)) * (1, 0, 0) + C[list(f)].mean(0) * (0, 1, 1) - EL) < .075]; OPEN = {}
for s in (1, -1): xs_, u_, l_ = lid_edges(C, s); q = [x for x, a in zip(xs_, u_) if a is not None]; OPEN[s] = np.linspace(min(q) + .0004, max(q) - .0004, 41); print('eye opening', s, min(q), max(q))
def melt_(A, k=2):
    A = A.copy()
    for _ in range(k): A[1:-1] = .25 * A[:-2] + .5 * A[1:-1] + .25 * A[2:]
    return A
def lash(X, s, calm=True):
    vs, fl = [], []
    _, u_, l_ = lid_edges(X, s, OPEN[s]); _, u0, l0 = lid_edges(C, s, OPEN[s])
    if calm:   # outside a blink the lids move together: an edge that runs away from its neighbors is a gap in the skin, not the lid
        for E_, E0 in ((u_, u0), (l_, l0)):
            mv = np.median([a - b for a, b in zip(E_, E0) if a is not None], 0)
            for i, (a, b) in enumerate(zip(E_, E0)):
                if a is None or np.linalg.norm(a - b - mv) > .006: E_[i] = b + mv
    shut_ = [a if a is not None else b + (0, -.0008, .0004) for a, b in zip(u_, l0)]; A_, B_ = melt_(np.array(shut_)), melt_(np.array([a if a is not None else b for a, b in zip(l_, l0)]))
    def at_(A, f): g = f * (len(A) - 1); i0 = min(int(g), len(A) - 2); return A[i0] + (A[i0 + 1] - A[i0]) * (g - i0), (A[i0 + 1] - A[i0]) / np.linalg.norm(A[i0 + 1] - A[i0])
    A = A_; m_ = 40
    for j in range(m_ + 1):   # the liner grows toward the outer corner and ends in a small wing
        t = j / m_; q, _ = at_(A, t); k = min(1, .30 + t * 2) * (1 if t < .94 else 1 - (t - .94) / .06 * .5); long = .0002 + .0034 * t ** 2.5; vs += [q + (0, -.0004, -.0012 * k), q + (0, -.0018, .0010 * k), q + (s * long * .8, -.0012 - long * .5, .0008 * k + long * .55)]
    fl += [(3 * j + a, 3 * j + 3 + a, 3 * j + 3 + (a + 1) % 3, 3 * j + (a + 1) % 3) for j in range(m_) for a in range(3)]
    def hair_(q, tan, d1, d2, L_, wid):
        b_ = len(vs)
        for k in range(5):
            u = k / 4; p = q + d1 * L_ * u * (1 - .5 * u) + d2 * L_ * .55 * u * u; w = wid * (1 - u) ** .7 + .00006; vs.extend([p - tan * w, p + tan * w, p + (0, -w, -w)])
        fl.extend((b_ + 3 * k + a, b_ + 3 * k + (a + 1) % 3, b_ + 3 * k + 3 + (a + 1) % 3, b_ + 3 * k + 3 + a) for k in range(4) for a in range(3))
    for f, r1, r2 in LASHES:
        q, tan = at_(A, f); out_ = -.35 + 1.25 * f + r1; hair_(q + (0, -.0008, .0002), tan, np.array((s * out_ * .55, -.85, .30)), np.array((s * out_ * .55, -.15, 1.0)), (.0050 + .0068 * f ** .8) * r2, .00042)
    B = B_
    for f, r1, r2 in LOWER: q, tan = at_(B, f); hair_(q, tan, np.array((s * (-.2 + .9 * f + r1) * .5, -.75, -.45)), np.array((s * .3 * f, -.10, -.35)), .0032 * r2, .00020)
    return vs, fl
for side, s in (('L', 1), ('R', -1)):
    v0, f0 = lash(C, s); o = add('Kf_lash' + side, v0, f0, srgb('#160c09'), .7)
    for k, d in (('Basis', 0), ('smile', smile), ('wow', wow), ('worry', worry), ('blink', lidv)): o.shape_key_add(name=k).data.foreach_set('co', np.array(lash(C + d, s, k != 'blink')[0]).ravel())
# --- last: slightly bigger eyes
EYE = 1.07
def warp(P):
    P = np.array(P, float).reshape(-1, 3); D_ = np.zeros_like(P)
    for s in (1, -1):
        q = P - EL * (s, 1, 1); k = np.clip((.080 - np.linalg.norm(q, axis=1)) / .034, 0, 1); k = (k * k * (3 - 2 * k))[:, None]; D_ += k * (np.array((s * .0005, 0, -.002)) + q * (EYE - 1))
    return P + D_
for o in S.objects:
    if not o.name.startswith('Kf_'): continue
    if o.name.startswith('Kf_eye'):
        o.location = Vector(warp(tuple(o.location))[0])
        for v in o.data.vertices: v.co *= EYE
        continue
    for d in ([k.data for k in o.data.shape_keys.key_blocks] if o.data.shape_keys else []) + [o.data.vertices]:
        q = np.empty(len(d) * 3); d.foreach_get('co', q); d.foreach_set('co', warp(q).ravel())
    o.data.update()
C = warp(C); EL = warp(EL)[0]
def express(name, v=1):
    for o in bpy.data.objects:
        if o.name.startswith('Kf_') and o.type == 'MESH' and o.data.shape_keys:
            for k in o.data.shape_keys.key_blocks[1:]: k.value = v if k.name == name else 0
for o in S.objects:
    if o.name.startswith('K_'): o.hide_set(True)
express('smile'); print('face ready', len(faces), sum(lipf))
