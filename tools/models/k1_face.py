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
D += bump(C, (0, -.135, 1.345), (.05, .06, .032), (0, -.003, -.007), False) + bump(C, (.045, -.095, 1.358), .034, (.013, -.004, -.009)) + bump(C, (.072, -.06, 1.395), .04, (.008, 0, -.002)) + bump(C, (.022, -.13, 1.345), .02, (.006, 0, -.002))
D += bump(C, (.052, -.115, 1.412), .026, (.003, -.005, 0)) + bump(C, (0, -.10, 1.60), (.09, .09, .05), (0, .006, -.004), False)
D *= head[:, None]; C = C + D
nose = np.exp(-(((C - (0, -.150, 1.418)) / (.03, .035, .026)) ** 2).sum(1)); C[:, 0] *= 1 - .38 * nose; C[:, 1] += .007 * nose; C[:, 2] += .002 * nose
for s in (1, -1):
    m = has(29) & (C[:, 0] * s > .086); p = np.array([s * .09, -.012, 1.442]); C[m] = p + (C[m] - p) * .74
# --- body: softer arms and shoulders than the base
me.vertices.foreach_set('co', C.ravel()); me.update(); N = np.empty(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
arm = np.clip((np.abs(C[:, 0]) - .13) / .05, 0, 1) * np.clip((1.3 - C[:, 2]) / .05, 0, 1) * np.clip((C[:, 2] - .90) / .10, 0, 1); C += N * (arm * .0075)[:, None]
belly = np.exp(-((C[:, 2] - 1.02) / .09) ** 2) * (np.abs(C[:, 0]) < .16); C += N * (belly * .008)[:, None]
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
def opened(d, back=.12): return np.stack([np.zeros(n), jaw * d * back * 2, -jaw * d * np.clip(1.08 - (np.abs(C[:, 0]) / .05) ** 2, .25, 1.08)], 1)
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
    lowlid = np.exp(-((q[:, 2] + .027) / .012) ** 2) * np.exp(-(q[:, 0] / .035) ** 2) * (C[:, 0] * s > 0) * (q[:, 1] < 0); squint[:, 2] += .006 * lowlid
    top = np.exp(-((q[:, 2] - .02) / .012) ** 2) * np.exp(-(q[:, 0] / .035) ** 2) * (C[:, 0] * s > 0) * (q[:, 1] < 0); wide[:, 2] += .0035 * top
smile = corners(.0135, .009, .0125) + opened(.0095) + raise_lip(.0035) + cheeks(1.1) + squint
wow = corners(.0085, .006, .010) + opened(.030) + raise_lip(.0055) + cheeks(.9) + wide
worry = corners(.001, .001, -.0085) + opened(.006) + raise_lip(.001) + bump(C, (.02, -.13, 1.50), .016, (-.003, -.002, .003))
ob.shape_key_add(name='Basis')
for name, d in (('smile', smile), ('wow', wow), ('worry', worry), ('blink', lidv)):
    k = ob.shape_key_add(name=name); k.data.foreach_set('co', (C + d).ravel())
# --- color, per face corner so edges stay crisp
srgb = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)])
SKIN, WARM, LIP, DARK = srgb('#efb796'), srgb('#e58d78'), srgb('#c4605c'), srgb('#3c1012')
tint = np.tile(SKIN, (n, 1)); mix = lambda w, c: tint * (1 - w[:, None]) + c * w[:, None]
near = lambda at, r: sum(np.exp(-(((C - np.array(at) * (s, 1, 1)) / r) ** 2).sum(1)) for s in (1, -1))
tint = mix(np.clip(near((.058, -.11, 1.418), .024) * .55 + near((0, -.155, 1.415), .013) * .22 + near((.1, 0, 1.44), .03) * .35, 0, .8), WARM)
ring_ = np.full(n, 99); ring_[rim_low | rim_up] = 0
for k in range(1, 7):
    t = np.minimum.reduce([np.full(n, 99)]); a, b = E[:, 0], E[:, 1]; hit = (ring_[a] == k - 1) & (ring_[b] > k); ring_[b[hit]] = k; hit = (ring_[b] == k - 1) & (ring_[a] > k); ring_[a[hit]] = k
layer = me.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); cols = np.ones((len(me.loops), 4), np.float32); li = 0; lipf = []
for f, a in zip(faces, fs):
    lip = a not in (47, 48) and max(ring_[v] for v in f) <= 3
    lipf.append(lip)
    for v in f:
        cols[li, :3] = DARK if a in (47, 48) else LIP if lip else tint[v]; li += 1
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
WHITE_, IRIS, RIMC, PUPIL = srgb('#fbf6f0'), srgb('#5a3b1f'), srgb('#3b2312'), srgb('#0a0605')
R = .0372; rings = [(0, PUPIL), (.19, PUPIL), (.205, IRIS * .8), (.30, IRIS * 1.25), (.40, IRIS), (.435, RIMC), (.47, RIMC), (.50, WHITE_ * .92), (.75, WHITE_), (1.15, WHITE_ * .93), (1.7, WHITE_ * .8)]
for side, s in (('L', 1), ('R', -1)):
    vs, cs, fc, K = [], [], [], 28
    for a, col in rings:
        for i in range(K): t = 2 * math.pi * i / K; vs.append((R * math.sin(a) * math.cos(t), -R * math.cos(a), R * math.sin(a) * math.sin(t))); cs.append(col * (1.35 if col is not PUPIL and .2 < a < .42 and math.sin(t) < -.2 else 1))
    fc = [(j * K + i, j * K + (i + 1) % K, (j + 1) * K + (i + 1) % K, (j + 1) * K + i) for j in range(len(rings) - 1) for i in range(K)]
    base = len(vs)
    for cx, cz, rr in ((.0085, .0095, .0036), (-.006, -.008, .0016)):  # highlights
        b0 = len(vs)
        for i in range(12): t = 2 * math.pi * i / 12; x, z = cx + rr * math.cos(t), cz + rr * math.sin(t); vs.append((x, -math.sqrt(R * R - x * x - z * z) - .0006, z)); cs.append(np.ones(3) * 1.0)
        fc.append(tuple(range(b0, b0 + 12)))
    o = add('Kf_eye' + side, vs, fc, cs, .12); o.location = EL * (s, 1, 1)
# --- teeth and tongue
def arch(z0, z1, depth, k, lift, half=.040, cols_=18):
    vs, fc = [], []
    for i in range(cols_ + 1):
        x = -half + 2 * half * i / cols_; y = -depth + k * x * x; dz = lift * (x / .034) ** 2; notch = .0
        vs += [(x, y, z0 + dz), (x, y - .0012, (z0 + z1) / 2 + dz), (x, y + .001, z1 + dz + notch)]
    for i in range(cols_): fc += [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4)]
    return vs, fc
add('Kf_teeth', *arch(1.392, 1.3615, .1345, 15, .0085), srgb('#fffaf2'), .25)
t = [(.019 * math.sin(a) * math.cos(b), -.098 - .027 * math.sin(a) * math.sin(b) , 1.3465 + .007 * math.cos(a)) for a in np.linspace(.01, 3.13, 9) for b in np.linspace(0, 2 * math.pi, 17)[:-1]]
add('Kf_tongue', t, [(j * 16 + i, (j + 1) * 16 + i, (j + 1) * 16 + (i + 1) % 16, j * 16 + (i + 1) % 16) for j in range(8) for i in range(16)], srgb('#c9616a'), .4)
# --- eyebrows and lashes, laid on the skin
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromPolygons([tuple(v) for v in C], faces)
def on_skin(x, z, out=.0015):
    h = tree.ray_cast(Vector((x, -.4, z)), Vector((0, 1, 0))); return np.array(h[0]) + np.array(h[1]) * out
BROW = srgb('#3a2015'); BROWS = {'Basis': (0, 0, 0), 'smile': (.002, .002, 0), 'wow': (.008, .009, .002), 'worry': (.012, .000, -.004), 'blink': (0, -.002, 0)}
def brow(s, inner_, arch_, tail):
    vs = []
    for i in range(11):
        t = i / 10; x = .017 + .058 * t; z = 1.4995 + .008 * math.sin(math.pi * min(1, t * .78 + .08)) - .006 * t ** 3 + inner_ * (1 - t) ** 1.5 + arch_ * math.sin(math.pi * t) + tail * t; w = (.0043 * (1 - .15 * t) if t < .55 else .0039 * (1 - (t - .55) / .45 * .85)) * (.55 if i == 0 else 1)
        a, b = on_skin(x * 1, z + w), on_skin(x * 1, z - w); m = on_skin(x, z, .0042); vs += [a, m, b]
    return [(v[0] * s, v[1], v[2]) for v in vs]
fb = [(3 * i + j, 3 * i + 3 + j, 3 * i + 4 + j, 3 * i + 1 + j) for i in range(10) for j in (0, 1)]
for side, s in (('L', 1), ('R', -1)):
    o = add('Kf_brow' + side, brow(s, 0, 0, 0), fb if s > 0 else [f[::-1] for f in fb], BROW, .8)
    for k, d in BROWS.items(): o.shape_key_add(name=k).data.foreach_set('co', np.array(brow(s, *d)).ravel())
def lash(X, s):  # a dark curved wedge along the upper lid
    ids = [i for i in np.flatnonzero(rim) if C[i, 0] * s > 0 and C[i, 2] > EL[2] - .008]; ids.sort(key=lambda i: C[i, 0] * s); vs = []
    for j, i in enumerate(ids):
        t = j / (len(ids) - 1); q = X[i]; long = .002 + .0065 * t ** 1.6 * (1 if t < .93 else .75); vs += [q + (0, -.0004, -.0016), q + (0, -.0022, .0012), q + (s * long * .75, -.002 - long * .55, long * .55)]
    return vs, [(3 * j + a, 3 * j + 3 + a, 3 * j + 3 + (a + 1) % 3, 3 * j + (a + 1) % 3) for j in range(len(ids) - 1) for a in range(3)]
for side, s in (('L', 1), ('R', -1)):
    v0, f0 = lash(C, s); o = add('Kf_lash' + side, v0, f0 if s < 0 else [f[::-1] for f in f0], srgb('#160c09'), .7)
    for k, d in (('Basis', 0), ('smile', smile), ('wow', wow), ('worry', worry), ('blink', lidv)): o.shape_key_add(name=k).data.foreach_set('co', np.array(lash(C + d, s)[0]).ravel())
def express(name, v=1):
    for o in bpy.data.objects:
        if o.name.startswith('Kf_') and o.type == 'MESH' and o.data.shape_keys:
            for k in o.data.shape_keys.key_blocks[1:]: k.value = v if k.name == name else 0
for o in S.objects:
    if o.name.startswith('K_'): o.hide_set(True)
express('smile'); print('face ready', len(faces), sum(lipf))
