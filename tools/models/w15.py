# ---- 20 pairs of shoes: one sculpted shoe, placed on all four paws. Local space: toes point to -y, the ground is z = 0
FEET = [(s, fr) for fr in (True, False) for s in (1, -1)]
def spot(s, fr):  # where each paw stands, from the paw itself
    Q = np.array([list(v.co) for v in body.data.vertices if v.co.z < .11 and v.co.x * s > 0 and (v.co.y < -.2) == fr and v.co.y < .8]); lo, hi = Q.min(0), Q.max(0); return Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 - .002, 0)), hi - lo
SPOT = {f: spot(*f) for f in FEET}
for f, (c, d) in SPOT.items(): print('foot', f, [round(x, 3) for x in c], [round(float(x), 3) for x in d])
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def sect(yf, yb, b, z, n=44, toe=.07, p=2.35):
    out = []
    for k in range(n): a = 2 * math.pi * k / n; c_, s_ = math.cos(a), math.sin(a); x = math.copysign(abs(c_) ** (2 / p), c_) * b; y = (yf + yb) / 2 + math.copysign(abs(s_) ** (2 / p), s_) * (yb - yf) / 2; out.append((x * (1 + toe * -s_), y, z))
    return out
class Shoe(Item):
    def __init__(s, name, up=.15, H=.088, wide=.104, long=.150, mat='cloth', zone=A, sole=B, trim=B, thick=.030, r=.015, band=None, flare=0, shaft=.082, puff=0):
        Item.__init__(s, 'shoe_' + name); s.raw = []; zt = .030; s.up = max(up, zt + H + .004); L = []
        zs = list(np.linspace(.012, zt, 4)) + [zt + H * math.sin(u) for u in np.linspace(.12, 1.571, 13)] + [z for z in np.arange(zt + H + .012, s.up, .014)] + ([s.up] if s.up > zt + H + .01 else [])
        for z in zs:
            u = min(1, max(0, (z - zt) / H)); f = (1 - math.sqrt(max(0, 1 - u ** 2.3))); w = smooth((z - .035) / .10); hi = max(0, z - zt - H) / .1; L.append(sect(-long + (long - .058) * f, .098 - .010 * w + flare * hi, (wide + puff * math.sin(math.pi * min(1, z / .13))) * (1 - w) + (shaft + flare * hi) * w, z))
        n = 44; V = [p for q in L for p in q]; F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(L) - 1) for k in range(n)]; s.tree = BVHTree.FromPolygons([Vector(v) for v in V], F); s.top = [Vector(p) for p in L[-1]]
        zone_ = (lambda c: band[2] if band[0] < c.z < band[1] else zone) if band else zone; s.put(V, F, zone_, mat)
        if sole is not None:
            out = lambda e, z: sect(-long - e, .098 + e, wide + puff * .3 + e, z); R_ = [out(-.03, .0), out(.000, .0), out(.009, .004), out(.012, .012), out(.012, thick - .010), out(.008, thick - .002), out(-.004, thick), out(-.02, thick - .004)]
            s.put([p for q in R_ for p in q] + [(0, -.02, 0)], [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(R_) - 1) for k in range(n)] + [(8 * n, (k + 1) % n, k) for k in range(n)], sole, 'shine' if mat == 'shine' else 'cloth')
        if trim is not None: s.put(*tube(s.top, r, 9, True), trim, mat)
        inner = [sect(-.050, .080, shaft - .012, z)[k] for z in (s.up - .003, s.up - .05) for k in range(n)]; s.put(inner, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], D)
    def put(s, V, F, zone, mat='cloth', at=None, mirror=False): s.raw.append(([at @ Vector(v) for v in V] if at is not None else [Vector(v) for v in V], F, zone, mat, getattr(s, 'onfoot', False)))
    def add2(s, V, F, zone, mat='cloth', at=None, smooth=True, pin=None): s.put(V, F, zone, mat, at)
    def toe(s, x, e, up=0):  # a point on the toes: e = 0 is the front, 90 the top
        e = math.radians(e); c = Vector((x, -.060, .045)); d = Vector((0, -math.cos(e), math.sin(e))); h_, n_, _, _ = s.tree.ray_cast(c + d * .4, -d); n_ = n_ if n_.dot(d) > 0 else -n_; return h_ + n_ * up, n_
    def side(s, z, y=.02): h_, n_, _, _ = s.tree.ray_cast(Vector((.4, y, z)), Vector((-1, 0, 0))); return h_, (n_ if n_.x > 0 else -n_)
    def rear(s, z): h_, n_, _, _ = s.tree.ray_cast(Vector((.001, .4, z)), Vector((0, -1, 0))); return h_
    def finish(s):
        s.raw = [([v + d for v in V], F, z, m, q) for (V, F, z, m, q), d in zip(s.raw, glue([(q[0], q[1]) for q in s.raw], .005))]
        adder = Item.add
        for sgn, fr in FEET:
            c, d = SPOT[(sgn, fr)]; k = 'LR'[sgn < 0]; low, high = ('paw' + k, 'fore' + k) if fr else ('toe' + k, 'foot' + k)
            for V, F, zone, mat, onfoot in s.raw:
                W = [Vector((v.x * sgn + c.x, v.y + c.y, v.z)) for v in V]; m = bpy.data.meshes.new('t'); m.from_pydata(W, [], F); m.update(); bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free(); o = s.take(bpy.data.objects.new('t', m), (lambda cc, p, z_=zone: z_(cc)) if callable(zone) else zone, mat)
                zc = sum(v.z for v in V) / len(V); hard = len(V) < 700 and max(v.z for v in V) - min(v.z for v in V) < .09 and not (len(V) == 44 * 2)
                a, b_ = o.vertex_groups.new(name=low), o.vertex_groups.new(name=high)
                for i, v in enumerate(V): w = 0 if s.up < .17 or onfoot else smooth(((zc if hard else v.z) - .128) / .07); a.add([i], 1 - w, 'REPLACE'); b_.add([i], w, 'REPLACE')
        return Item.done(s)
Shoe.add = Shoe.add2
def eyes(h, e=50, gap=.034, r=.0125, z=D): [(h.add(*ball(h.toe(q * gap, e, .003)[0], r, 8), z, 'shine'), h.add(*ball(h.toe(q * gap, e, .003)[0] + Vector((.004, -.008, .008)), r * .34, 5), B, 'shine')) for q in (1, -1)]
def cheeks(h, e=32, gap=.058, z=C): [h.add(*ball((0, 0, 0), .014, 7, (1, .35, .75)), z, at=facing(*h.toe(q * gap, e))) for q in (1, -1)]
def smile(h, e=26, w=.020, z=D): h.add(*tube([h.toe(x, e - 7 * math.cos(x / w * 1.4) + 5, .001)[0] for x in np.linspace(-w, w, 11)], .0038, 6), z)
def laces(h, es, z=B, w=.034, tie=True):
    for i, e in enumerate(es):
        for q in (1, -1): a, b_ = h.toe(-q * w, e, .002)[0], h.toe(q * w, es[i + 1] if i + 1 < len(es) else e, .002)[0]; m_ = h.toe(0, (e + (es[i + 1] if i + 1 < len(es) else e)) / 2, .007)[0]; h.add(*tube([a, a.lerp(m_, .5) + Vector((0, -.001, .002)), m_, m_.lerp(b_, .5) + Vector((0, -.001, .002)), b_], .0062, 7), z); h.add(*ball(a, .0085, 7), D, 'shine')
    if tie: p, n_ = h.toe(0, es[-1], .010); bow(h, p, n_, .62, z, z)
h = Shoe('rain', .225, mat='shine', flare=.016, sole=C, trim=B, puff=.004); h.put(*tube([Vector(p) for p in sect(-.156, .102, .108, .050)], .008, 7, True), B, 'shine'); p = h.rear(.185); h.add(*tube([p + Vector((.0, .002 + .018 * math.sin(u), .024 * math.cos(u))) for u in np.linspace(0, math.pi, 10)], .007, 7), B, 'shine'); h.finish()
def capper(h, z=B, e0=6):  # a rubber toe cap
    pts = [[h.toe(x, e, .004)[0] for x in np.linspace(-.080, .080, 17)] for e in np.linspace(e0, 38, 7)]; V = [p for r in pts for p in r]; h.add(V, [(i * 17 + k, i * 17 + k + 1, (i + 1) * 17 + k + 1, (i + 1) * 17 + k) for i in range(6) for k in range(16)], z, 'shine'); h.add(*tube(pts[-1], .0055, 6), z, 'shine')
h = Shoe('sneaker', .135, thick=.036); capper(h); laces(h, (52, 66, 80)); p, n_ = h.side(.075, .0); h.add(*tube([p + Vector((.002, -.050, -.012)), p + Vector((.003, -.012, -.014)), p + Vector((.002, .040, .020))], .0085, 7), C); h.finish()
def ear_pair(h, kind):
    for q in (1, -1):
        p, n_ = h.toe(q * .036, 80); tilt = Matrix.Rotation(q * .20, 4, 'Y')
        if kind == 'bunny': K = Matrix.Translation(p + Vector((0, 0, .050))) @ tilt; h.add(*ball((0, 0, 0), .068, 11, (.32, .22, 1)), A, at=K); h.add(*ball((0, -.007, 0), .052, 10, (.24, .16, 1)), C, at=K)
        if kind == 'bear': K = Matrix.Translation(p + Vector((q * .018, 0, .010))); h.add(*ball((0, 0, 0), .028, 10, (1, .6, 1)), A, at=K); h.add(*ball((0, -.0105, .001), .018, 9, (1, .55, 1)), B, at=K)
        if kind == 'cat': V, F = lathe([(.026 * (1 - u) ** .85 + .001, u * .056) for u in np.linspace(0, 1, 10)], 16); K = Matrix.Translation(p + Vector((q * .012, 0, -.008))) @ tilt; h.add([(x, y * .5, z) for x, y, z in V], F, A, at=K); h.add([(x * .6, y * .3 - .0075, z * .72 + .006) for x, y, z in V], F, C, at=K)
        if kind == 'frog': K = Matrix.Translation(p + Vector((q * .006, -.012, .012))); h.add(*ball((0, 0, 0), .032, 12), A, 'shine', K); h.add(*ball((0, -.014, .004), .022, 11), B, 'shine', K); h.add(*ball((0, -.0295, .006), .0115, 9), D, 'shine', K)
h = Shoe('bunny', .135, puff=.010, sole=B, trim=B, r=.019); ear_pair(h, 'bunny'); eyes(h); cheeks(h); h.add(*ball(h.toe(0, 38, .003)[0], .010, 7, (1.3, .9, .9)), C, 'shine'); p = h.rear(.060); pom(h, p + Vector((0, .010, 0)), .030, B); h.finish()
h = Shoe('snow', .200, sole=D, trim=None, thick=.034, puff=.006); fuzz(h, h.top[::2], .032, B, 1, 7, .25); h.put(*tube([Vector(p) for p in sect(-.060, .094, .086, .148)], .009, 7, True), C); p, n_ = h.toe(0, 60, .002)
for k in range(3): a = k * math.pi / 3; L = facing(p, n_); h.add(*tube([(.030 * math.cos(a), -.002, .030 * math.sin(a)), (0, -.004, 0), (-.030 * math.cos(a), -.002, -.030 * math.sin(a))], .0052, 7), B, at=L); [h.add(*ball((q * .030 * math.cos(a), -.002, q * .030 * math.sin(a)), .0080, 7), B, at=L) for q in (1, -1)]
h.finish()
h = Shoe('ballet', .10, H=.060, mat='shine', sole=B, trim=A, thick=.018, r=.011); p, n_ = h.toe(0, 62, .006); bow(h, p, n_, .85, B, C, mat='shine')
h.add(*tube([Vector((.080 * math.cos(a) * (1.0), .015 + .072 * math.sin(a), .150 + .012 * math.sin(a))) for a in np.linspace(0, 6.283, 36, endpoint=False)], .0085, 8, True), B, 'shine'); [h.add(*tube([Vector((q * .078, .045, .094)), Vector((q * .086, .030, .125)), Vector((q * .079, .018, .150))], .0075, 7), B, 'shine') for q in (1, -1)]; h.finish()
h = Shoe('star', .195, mat='shine', sole=C, trim=C, flare=.010); p, n_ = h.toe(0, 52); h.add(*slab(star(.046), .014, .009), C, 'glow', facing(p, n_)); p, n_ = h.side(.135); h.add(*slab(star(.034), .012, .007), C, 'glow', facing(p, n_)); p, n_ = h.side(.065, .045); h.add(*slab(star(.022), .010, .005), C, 'glow', facing(p, n_)); h.finish()
h = Shoe('bear', .135, puff=.010, sole=B, trim=B, r=.019); ear_pair(h, 'bear'); eyes(h, 54, .036); p, n_ = h.toe(0, 28); h.add(*ball((0, 0, 0), .034, 12, (1.2, .55, .85)), B, at=facing(p, n_)); h.add(*ball((0, -.018, .009), .0115, 8, (1.35, 1, .9)), D, 'shine', facing(p, n_)); cheeks(h, 38, .064); h.finish()
h = Shoe('frog', .135, mat='shine', puff=.010, sole=C, trim=C); ear_pair(h, 'frog'); smile(h, 34, .040); cheeks(h, 40, .066); h.finish()
h = Shoe('duck', .135, puff=.010, sole=C, trim=B, r=.019); eyes(h, 54, .036); p, n_ = h.toe(0, 24); h.add(*ball((0, -.010, .004), .040, 12, (1.1, .95, .34)), C, 'shine', Matrix.Translation(p)); h.add(*ball((0, -.004, -.006), .034, 11, (1.0, .85, .30)), C, 'shine', Matrix.Translation(p)); cheeks(h, 36, .064, B); q_, n_ = h.toe(0, 84)
for x in (-.016, 0, .016): h.add(*tube([q_ + Vector((x * .3, 0, -.004)), q_ + Vector((x * .8, -.004, .020)), q_ + Vector((x * 1.7, -.012, .036))], lambda f: .0085 * (1 - .45 * f), 7), A)
h.finish()
h = Shoe('kitty', .135, puff=.010, sole=B, trim=B, r=.019); ear_pair(h, 'cat'); eyes(h); h.add(*ball(h.toe(0, 38, .003)[0], .0095, 7, (1.3, .9, .85)), C, 'shine'); smile(h, 28, .016)
for q in (1, -1):
    for k in (-1, 0, 1): p, n_ = h.toe(q * .050, 32 + k * 6, -.002); h.add(*tube([p, p + Vector((q * .026, -.010, k * .005)), p + Vector((q * .046, -.010, k * .011))], .0030, 5), D)
h.finish()
h = Shoe('dino', .165, puff=.008, sole=C, trim=B, thick=.026)
for x in (-.052, 0, .052): p, n_ = h.toe(x, 6); V, F = lathe([(.024 * (1 - u ** 1.6) + .001, u * .050 - .012) for u in np.linspace(0, 1, 11)], 14); h.add(V, F, B, 'shine', Matrix.Translation(p) @ Matrix.Rotation(1.75, 4, 'X'))
for x, e, r in ((-.040, 48, .015), (.030, 58, .019), (.052, 36, .012), (-.012, 74, .014)): h.add(*ball((0, 0, 0), r, 8, (1, .3, 1)), C, at=facing(*h.toe(x, e)))
for z, s_ in ((.060, .030), (.105, .036), (.145, .028)): p = h.rear(z); V, F = lathe([(s_ * .62 * (1 - u) ** .8 + .001, u * s_ * 1.5 - .006) for u in np.linspace(0, 1, 9)], 14); h.add([(x * .45, y, z_) for x, y, z_ in V], F, C, at=Matrix.Translation(p) @ Matrix.Rotation(-1.25, 4, 'X'))
h.finish()
h = Shoe('wings', .150, sole=C, trim=C); laces(h, (56, 72), C); p, n_ = h.side(.095, .030); K = Matrix.Translation(p) @ Matrix.Rotation(-.95, 4, 'Z')
for i, (ln, a) in enumerate(((.120, .60), (.100, .98), (.078, 1.36), (.056, 1.72))): V, F = ball((0, 0, 0), 1, 10); h.add([(math.sin(a) * ln * .5 * (1 + z) + x * .021 * math.cos(a), y * .011 - .004 * i, math.cos(a) * ln * .5 * (1 + z) - x * .021 * math.sin(a)) for x, y, z in V], F, B, at=K)
h.add(*ball(p, .018, 10), C, 'gold'); h.finish()
h = Shoe('elf', .150, sole=B, trim=None); P = [Vector(v) for v in ((0, -.110, .050), (0, -.150, .050), (0, -.185, .062), (0, -.203, .092), (0, -.192, .122), (0, -.168, .128))]; Q_ = [P[min(4, int(u))].lerp(P[min(5, int(u) + 1)], u % 1) for u in np.linspace(0, 4.999, 26)]
for _ in range(3): Q_ = [Q_[0]] + [(Q_[i - 1] + Q_[i] * 2 + Q_[i + 1]) / 4 for i in range(1, 25)] + [Q_[-1]]
h.add(*tube(Q_, lambda f: .050 * (1 - f) ** .75 + .010, 16), A); bell(h, Matrix.Translation(Q_[-1] + Vector((0, .004, .012))), .021, C, None); c = sum(h.top, Vector()) / 44
for i in range(9): p = h.top[int(i * 44 / 9)]; o_ = (p - c); o_.z = 0; o_.normalize(); dn = (o_ * .55 + Vector((0, 0, -.84))).normalized(); W = dn.cross(o_).normalized(); U = W.cross(dn); V, F = ball((0, 0, 0), 1, 9); h.add([p + dn * (x * .036 + .022) + W * (y * .030 * (1 - .55 * x)) + U * (z * .010) for x, y, z in V], F, B)
h.add(*tube(h.top, .013, 9, True), B); h.finish()
h = Shoe('cowboy', .225, H=.078, sole=D, trim=B, flare=.012, thick=.026); p, n_ = h.side(.165); h.add(*slab(star(.042), .013, .008), C, 'gold', facing(p, n_)); capper(h, B, 4); [h.add(*tube([h.side(.11 + .010 * k + .030 * abs(math.sin(u * 2)), -.040 + u * .055)[0] for u in np.linspace(0, 2, 15)], .0045, 6), B) for k in (0, 1)]; p = h.rear(.070); h.add(*tube([p + Vector((0, -.006, 0)), p + Vector((0, .034, .004))], .0095, 8), C, 'gold'); K = Matrix.Translation(p + Vector((0, .040, .004))) @ Matrix.Rotation(1.571, 4, 'Z'); V, F = slab(star(.032, 6, .55), .008, .004); h.add(V, F, C, 'gold', K); h.add([(x, -y, z) for x, y, z in V], F, C, 'gold', K); h.finish()
h = Shoe('roller', .180, sole=B, trim=B, thick=.036); laces(h, (52, 66, 80)); h.raw = [([v + Vector((0, 0, .030)) for v in V], F, z, m, q) for V, F, z, m, q in h.raw]; h.put(*block(.090, .235, .012, .034, .009), D, 'shine', Matrix.Translation((0, -.026, 0)))
for y in (-.105, .055):
    h.put(*tube([(-.070, y, .020), (.070, y, .020)], .0085, 8), D, 'shine')
    for q in (1, -1): V, F = lathe(soft([(.004, -.018), (.018, -.018), (.026, -.012), (.0265, .012), (.018, .018), (.004, .018)], 4), 26); h.put([(z, y_, x) for x, y_, z in V], F, C, 'shine', Matrix.Translation((q * .066, y, .0255))); h.put(*ball((q * .086, y, .0255), .009, 8), B, 'shine')
h.put(*ball((0, -.162, .040), .022, 10), C, 'shine'); h.finish()
h = Shoe('socks', .205, sole=None, trim=B, r=.020, wide=.098, band=(.120, .165, B)); h.put(*tube([p - Vector((0, 0, .022)) for p in h.top], .014, 9, True), C)
cap = [sect(-.150 + .02 * k, .098 - .02 * k, .098 - .02 * k, .012 - .004 * min(k, 2)) for k in range(5)]; h.put([p for r_ in cap for p in r_], [(i * 44 + k, i * 44 + (k + 1) % 44, (i + 1) * 44 + (k + 1) % 44, (i + 1) * 44 + k) for i in range(4) for k in range(44)], C); p, n_ = h.toe(0, 44); h.add(*slab(heart(.036), .012, .008), C, at=facing(p, n_)); h.finish()
h = Shoe('pompom', .135, puff=.010, sole=B, trim=B, r=.022); p, n_ = h.toe(0, 62); pom(h, p + n_ * .022, .046, C); h.finish()
h = Shoe('hightop', .205, thick=.036, sole=B, trim=B); capper(h); laces(h, (50, 62, 74, 84)); p, n_ = h.side(.140, .020); L = facing(p, n_); h.add(*ball((0, 0, 0), .040, 12, (1, .22, 1)), B, at=L); h.add(*slab(star(.028), .014, .006), C, at=L); h.finish()
h = Shoe('space', .215, mat='shine', sole=D, trim=B, thick=.040, puff=.008); [h.put(*tube([Vector(p) for p in sect(-.060, .096, .086, z)], .0125, 9, True), B, 'shine') for z in (.142, .176)]; p, n_ = h.toe(0, 54); h.add(*ball((0, 0, 0), .028, 12, (1, .45, 1)), C, 'glow', facing(p, n_)); h.add(*tube([(.030 * math.cos(a), -.002, .030 * math.sin(a)) for a in np.linspace(0, 6.283, 26, endpoint=False)], .0075, 8, True), B, 'shine', facing(p, n_)); h.put(*tube([Vector(p) for p in sect(-.158, .104, .110, .052)], .0095, 8, True), B, 'shine'); h.finish()
h = Shoe('mary', .112, H=.070, mat='shine', sole=D, trim=A, thick=.024, r=.012); P = [Vector((.086 * math.cos(a), -.052 - .012 * math.sin(a), .096 + .030 * math.sin(a))) for a in np.linspace(-.25, math.pi + .25, 21)]; h.add(*tube(P, .0125, 9), B, 'shine'); p = P[10]; h.add(*slab(heart(.030), .014, .009), C, 'gold', facing(p + Vector((0, -.003, .003)), Vector((0, -.75, 1)))); h.finish()
h = Shoe('flower', .135, sole=D, trim=B)
for x, e, z_, k_, r_ in ((0, 52, 1.25, B, 0), (.050, 70, .85, B, 1), (-.050, 70, .85, B, 2), (.052, 34, .60, B, 3), (-.052, 34, .60, B, 4)): p, n_ = h.toe(x, e); flower(h, p, n_, z_, k_, C, roll=r_)
h.finish()
