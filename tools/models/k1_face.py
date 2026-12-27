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
    el = np.arctan2(q[:, 2], -q[:, 1]); flat = np.hypot(q[:, 1], q[:, 2]); goal = -.42; e2 = el + (goal - el) * np.clip(w, 0, 1) * np.clip(el - goal, 0, 1.2) / np.maximum(el - goal, 1e-6) * .97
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
SKIN, WARM, LIP, DARK = srgb('#f2bd9c'), srgb('#ea8f78'), srgb('#d67c6e'), srgb('#3c1012')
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
lw = np.maximum(far_from(rim_low, .0036, .0080) * has(46), far_from(rim_up, .0030, .0064) * (has(44, 45)))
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
R = .0372; rings = [(0, PUPIL), (.20, PUPIL), (.225, IRIS * .6), (.30, IRIS * 1.2), (.385, IRIS * 1.05), (.43, RIMC), (.465, RIMC), (.49, WHITE_ * .95), (.75, WHITE_), (1.15, WHITE_ * .93), (1.7, WHITE_ * .8)]
for side, s in (('L', 1), ('R', -1)):
    vs, cs, fc, K = [], [], [], 40
    for a, col in rings:
        for i in range(K): t = 2 * math.pi * i / K; vs.append((R * math.sin(a) * math.cos(t), -R * math.cos(a), R * math.sin(a) * math.sin(t))); cs.append(col * ((1 + .9 * max(0, -math.sin(t) - .1) if .21 < a < .42 else 1) if a < .56 else 1) * (1 - .38 * min(1, max(0, (math.sin(a) * math.sin(t) - .20) / .26)) if a > .26 else 1))
    fc = [(j * K + i, j * K + (i + 1) % K, (j + 1) * K + (i + 1) % K, (j + 1) * K + i) for j in range(len(rings) - 1) for i in range(K)]
    base = len(vs)
    for cx, cz, rr in ((.0058, .0064, .0043), (-.0062, -.0062, .0018)):  # highlights
        b0 = len(vs)
        for i in range(12): t = 2 * math.pi * i / 12; x, z = cx + rr * math.cos(t), cz + rr * math.sin(t); vs.append((x, -math.sqrt(R * R - x * x - z * z) - .0006, z)); cs.append(np.ones(3) * 1.0)
        fc.append(tuple(range(b0, b0 + 12)))
    o = add('Kf_eye' + side, vs, fc, cs, .12); o.location = EL * (s, 1, 1)
# --- teeth and tongue. The teeth hang from the lip line, so they fit every expression.
up_i = [i for i in np.flatnonzero(rim_up) if abs(C[i, 0]) < .036 and C[i, 1] < -.115]; lo_i = [i for i in np.flatnonzero(rim_low) if abs(C[i, 0]) < .036 and C[i, 1] < -.115]
def teeth(X):
    A, B = X[up_i], X[lo_i]; A, B = A[np.argsort(A[:, 0])], B[np.argsort(B[:, 0])]; w = min(-A[0, 0], A[-1, 0]) * .90; vs = []
    for x in np.linspace(-w, w, 73):
        a = np.array([np.interp(x, A[:, 0], A[:, k]) for k in (1, 2)]); bz = np.interp(x, B[:, 0], B[:, 2]); k = (x / w) ** 2; y = a[0] + .0045 + .0025 * k; top = a[1] + .006; bot = max(a[1] - .0125 * (1 - .55 * k), bz - .0015)
        cut = min((abs(x) / .0084) % 1, 1 - (abs(x) / .0084) % 1); vs += [(x, y, top), (x, y - .0010, (top + bot) / 2), (x, y + .0006, bot + (.0011 if cut < .09 else 0))]
    return vs
tv = teeth(C + smile); tf = [q for i in range(72) for q in ((3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4))]
to_ = add('Kf_teeth', teeth(C), tf, np.array([srgb('#fffaf3') * (.80 if min((abs(v[0]) / .0084) % 1, 1 - (abs(v[0]) / .0084) % 1) < .06 else 1) for v in tv]), .25)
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
def brow(s, inner_, arch_, tail):
    vs = []
    for i in range(17):
        t = i / 16; x = .0165 + .062 * t; z = 1.5000 + .0050 * math.sin(math.pi * min(1, t * .78 + .10)) - .0105 * t ** 2.2 + inner_ * (1 - t) ** 1.5 + arch_ * math.sin(math.pi * t) + tail * t
        w = .0066 * min(1, .10 + t * 11) ** .6 * (1 - .10 * t) * (1 if t < .5 else 1 - ((t - .5) / .5) ** 1.5 * .86)
        for a, o_ in ((1, .0006), (.62, .0032), (0, .0042), (-.62, .0032), (-1, .0006)): vs.append(on_skin(x, z + w * a, o_))
    return [(v[0] * s, v[1], v[2]) for v in vs]
fb = [(5 * i + j, 5 * i + 5 + j, 5 * i + 6 + j, 5 * i + 1 + j) for i in range(16) for j in range(4)]
for side, s in (('L', 1), ('R', -1)):
    o = add('Kf_brow' + side, brow(s, 0, 0, 0), fb if s > 0 else [f[::-1] for f in fb], BROW, .8)
    for k, d in BROWS.items(): o.shape_key_add(name=k).data.foreach_set('co', np.array(brow(s, *d)).ravel())
def lash(X, s):  # a dark curved wedge along the upper lid
    ids = [i for i in np.flatnonzero(rim) if C[i, 0] * s > 0 and C[i, 2] > EL[2] - .004]; ids.sort(key=lambda i: C[i, 0] * s); vs = []
    for j, i in enumerate(ids):
        t = j / (len(ids) - 1); q = X[i]; long = .0005 + .0040 * t ** 1.5 * (1 if t < .93 else .75); vs += [q + (0, -.0004, -.0014 * min(1, .25 + t * 3)), q + (0, -.0020, .0014 * min(1, .25 + t * 3)), q + (s * long * .75, -.002 - long * .55, long * .55)]
    fl = [(3 * j + a, 3 * j + 3 + a, 3 * j + 3 + (a + 1) % 3, 3 * j + (a + 1) % 3) for j in range(len(ids) - 1) for a in range(3)]
    A = np.array([X[i] for i in ids]); m_ = len(ids) - 1
    for f in np.linspace(.30, 1, 9):
        g = f * m_; i0 = min(int(g), m_ - 1); q = A[i0] + (A[i0 + 1] - A[i0]) * (g - i0); tan = A[i0 + 1] - A[i0]; tan /= np.linalg.norm(tan); b_ = len(vs); L_ = .0045 + .0075 * f; d1 = np.array((s * (.10 + .75 * f ** 2), -.80, .45)); d2 = np.array((s * (.15 + .80 * f ** 2), -.35, .95)); wid = .0011
        m1 = q + d1 * L_ * .5; vs += [q - tan * wid, q + tan * wid, q + (0, -.0012, -.0008), m1 - tan * wid * .7, m1 + tan * wid * .7, m1 + (0, -.0006, -.0006), m1 + d2 * L_ * .6]
        fl += [(b_, b_ + 1, b_ + 4, b_ + 3), (b_ + 1, b_ + 2, b_ + 5, b_ + 4), (b_ + 2, b_, b_ + 3, b_ + 5), (b_ + 3, b_ + 4, b_ + 6), (b_ + 4, b_ + 5, b_ + 6), (b_ + 5, b_ + 3, b_ + 6)]
    return vs, fl
for side, s in (('L', 1), ('R', -1)):
    v0, f0 = lash(C, s); o = add('Kf_lash' + side, v0, f0 if s < 0 else [f[::-1] for f in f0], srgb('#160c09'), .7)
    for k, d in (('Basis', 0), ('smile', smile), ('wow', wow), ('worry', worry), ('blink', lidv)): o.shape_key_add(name=k).data.foreach_set('co', np.array(lash(C + d, s)[0]).ravel())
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
