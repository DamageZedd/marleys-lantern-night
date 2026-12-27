# ---- 25 collars and necklaces
NC, NN = Vector((0, -.55, 1.045)), Vector((0, -.72, .70)).normalized(); NV = NN.cross(Vector((1, 0, 0))); NV = NV if NV.z > 0 else -NV
def ring(up=.015, n=56, off=0, tilt=0, droop=0):  # a loop that lies on the fur around the neck; 0 is one side, the front is at 3/4 of the way
    P = []
    for a in np.linspace(0, 2 * math.pi, n, endpoint=False):
        d = Vector((1, 0, 0)) * math.cos(a) + NV * math.sin(a); c = NC + NN * (off + tilt * math.sin(a)); h_, n_, _, _ = tree.ray_cast(c + d * .7, -d); P.append((h_ + n_ * up) if h_ else P[-1])
    for _ in range(4): P = [(P[k - 1] + P[k] * 2 + P[(k + 1) % n]) / 4 for k in range(n)]
    out = []
    for p in P: h_, n_, _, _ = tree.find_nearest(p); out.append(h_ + n_ * max(up, (p - h_).dot(n_)))
    return out
def outward(p): d = p - NC; d -= NN * d.dot(NN); return d.normalized()
def strap(c, P, wide, thick, zone, mat='cloth'):  # a flat band with round edges
    n, m, V = len(P), 12, []
    for i, p in enumerate(P):
        T = (P[(i + 1) % n] - P[i - 1]).normalized(); _, N_, _, _ = tree.find_nearest(p); N_ = (N_ - T * N_.dot(T)).normalized(); W = T.cross(N_)
        for k in range(m): a = 2 * math.pi * k / m; q = lambda x: math.copysign(abs(x) ** .7, x); V.append(p + W * (wide * q(math.cos(a))) + N_ * (thick * q(math.sin(a))))
    c.add(V, [(i * m + k, i * m + (k + 1) % m, ((i + 1) % n) * m + (k + 1) % m, ((i + 1) % n) * m + k) for i in range(n) for k in range(m)], zone, mat)
FI = 42  # index of the front of the throat
def collar(name): return Item('col_' + name)
def front_at(P, out=.02, down=.0): p = P[FI]; o = outward(p); return p + o * out + Vector((0, 0, -down)), Vector((0, o.y, o.z * .25)).normalized()
def charm(c, P, down=.075, mat='gold', zone=C):  # a loop and link, so a pendant really hangs from the collar
    p, n_ = front_at(P, .016); q = p + Vector((0, n_.y * .012, -down)); pin = P[FI]; c.add(*tube([p + (q - p) * u for u in np.linspace(-.25, 1.0, 8)], .0075, 7), zone, mat, pin=pin); c.add(*tube([p + Vector((.017 * math.cos(a), n_.y * .010, .017 * math.sin(a) - .010)) for a in np.linspace(0, 6.283, 14, endpoint=False)], .0062, 6, True), zone, mat, pin=pin); c.add(*tube([(0, 0, z) for z in np.linspace(.008, -.052, 7)], .0085, 7), zone, mat, facing(q, n_), pin=pin); return q, facing(q, n_), pin
def puffy(c, shape, thick, zone, mat, L, pin, drop=0):  # a flat charm, rounded on both sides
    V, F = slab([(x, z + drop) for x, z in shape], thick, thick * .5); n = len(shape); c.add(V, F, zone, mat, L, pin=pin); c.add([(x, -y, z) for x, y, z in V], F, zone, mat, L, pin=pin)
def base(name, wide=.030, trim=True, mat='cloth'):
    c = collar(name); P = ring(); strap(c, P, wide, .013, A, mat)
    if trim:
        for s in (1, -1): c.add(*tube([p + NN * (s * wide * .86) + outward(p) * .006 for p in P], .0055, 5, True), B)
    return c, P
c, P = base('bell'); q, L, pin = charm(c, P, .055); bell(c, L, .052, C, pin); c.done()
c, P = base('bowtie', .024, False); p, n_ = front_at(P, .020); bow(c, p, n_, 1.45, A, B, pin=P[FI]); c.done()
def bandana(name, knot=True):
    c = collar(name); P = ring(.020); c.add(*tube(P, .026, 9, True), A); V, F = [], []; nu, nv = 25, 14; idx = [int(round(FI + x)) % 56 for x in np.linspace(-11, 11, nu)]
    for i in range(nv):
        v = i / (nv - 1)
        for j in range(nu):
            x = j / (nu - 1) * 2 - 1; p = P[idx[j]]; mid = P[FI] + Vector((0, 0, 0)); tip = P[FI] + Vector((0, .035, -.235)); e = p.lerp(tip, v) if abs(x) < .999 or True else p; e = e + outward(P[FI]) * (.030 * math.sin(math.pi * v) + .006 * math.sin(x * 9) * v); h_, nn, _, _ = tree.find_nearest(e); s_ = (e - h_).dot(nn); V.append(e if s_ > .026 else h_ + nn * .026)
    A_ = np.array([list(v) for v in V]).reshape(nv, nu, 3)
    for _ in range(3): A_[1:-1, 1:-1] = (A_[:-2, 1:-1] + A_[2:, 1:-1] + A_[1:-1, :-2] + A_[1:-1, 2:]) / 4
    o = c.add([tuple(x) for x in A_.reshape(-1, 3)], [(i * nu + j, i * nu + j + 1, (i + 1) * nu + j + 1, (i + 1) * nu + j) for i in range(nv - 1) for j in range(nu - 1)], A); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .010; m.offset = 0; vl.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    for col in (0, -1): c.add(*tube([tuple(x) for x in A_[:, col]], .0085, 6), B)
    b = P[14]; o_ = outward(b)
    if knot: c.add(*ball(b + o_ * .012, .034, 9), A, pin=b); [c.add(*on(*ball((0, 0, 0), .06, 8, (.38, .20, 1)), b + o_ * .030 + Vector((s * .040, .02, .030)), rot=R(s * .9, 'Y')), A, pin=b) for s in (1, -1)]
    return c
bandana('bandana').done()
c = collar('scarf'); P = ring(.034); c.add(*tube(P, .043, 14, True), A); P2 = ring(.045, off=.050, tilt=.02); c.add(*tube(P2, .036, 12, True), A); f = P[FI] + Vector((.07, 0, 0)); o = outward(P[FI])
c.add(*ball(f + o * .030, .050, 10, (1, .8, 1.1)), A, pin=P[FI])
for s, ln in ((.02, .25), (-.05, .19)):
    p0 = f + o * .035; W_ = [p0 + Vector((s * u - .02 * u, -.012 * math.sin(3 * u) - .004 + .05 * u, -ln * u)) for u in np.linspace(0, 1, 14)]; W_ = [h_ + nn * max(.030, (w - h_).dot(nn)) for w in W_ for h_, nn, _, _ in [tree.find_nearest(w)]]; V, F = tube(W_, .020, 10); V = [Vector(v) for v in V]; V = [W_[i // 10] + Vector(((v - W_[i // 10]).x * 1.9, (v - W_[i // 10]).y * .75, (v - W_[i // 10]).z)) for i, v in enumerate(V)]; c.add(V, F, A, pin=P[FI])
    for k in range(5): x = (k - 2) * .014; c.add(*tube([W_[-1] + Vector((x, 0, .012)), W_[-1] + Vector((x * 1.15, 0, -.020)), W_[-1] + Vector((x * 1.25, .003, -.045))], .0065, 6), B, pin=P[FI])
c.done()
def beads(name, r, zones, mats=('shine',), big=None, n=None):
    c = collar(name); P = ring(r * .9, 160); ln = sum((P[i] - P[i - 1]).length for i in range(160)); k = n or int(ln / (r * 1.92)); acc = 0; pts, i, step = [], 0, ln / k; pos = 0
    for q in range(k):
        while pos < q * step: pos += (P[(i + 1) % 160] - P[i % 160]).length; i += 1
        pts.append(P[i % 160])
    c.add(*tube(P[::3], r * .30, 6, True), D)
    for q, p in enumerate(pts): c.add(*ball(p, r, 9), zones[q % len(zones)], mats[q % len(mats)], pin=p)
    return c, ring(r * .9)
c, P = beads('pearls', .030, (A,)); q, L, pin = charm(c, P, .050); c.add(*ball((0, 0, -.034), .042, 12), B, 'shine', L, pin=pin); c.add(*lathe([(.010, -.002), (.020, .002), (.004, .010)], 14), C, 'gold', L, pin=pin); c.done()
c, P = beads('beads', .032, (A, B, C, A, D)); c.done()
c = collar('ruff')
for off, r in ((-.02, .062), (.045, .056)): P = ring(.026, 40, off=off); fuzz(c, P, r, A, int(off * 100), 6, .30, pin=True)
bow(c, *front_at(ring(.05), .045), .9, B, C, pin=ring()[FI]); c.done()
c = collar('lei'); P = ring(.016); c.add(*tube(P, .016, 7, True), D)
for i in range(18): p = P[int(i * 56 / 18)]; o = outward(p); flower(c, p + o * .010, o + Vector((0, -.25, 0)), 1.25 if i % 2 else 1.05, A if i % 2 else B, C, roll=i, pin=p)
c.done()
c, P = base('locket', .018, False); q, L, pin = charm(c, P, .055); puffy(c, heart(.062), .020, C, 'gold', L, pin, -.045); puffy(c, heart(.040), .034, B, 'shine', L, pin, -.045); c.done()
c, P = base('studs', .034, True, 'shine')
for i in range(20): p = P[int(i * 56 / 20)]; c.add(*ball(p + outward(p) * .010, .019, 8), C, 'gold', pin=p)
p, n_ = front_at(P, .02); q, L, pin = charm(c, P, .05); puffy(c, star(.055), .016, C, 'gold', L, pin, -.050); c.done()
fish = [(.075 * math.cos(t) - (.0), .036 * math.sin(t)) for t in np.linspace(.42, 5.86, 22)] + [(.115, -.040), (.100, 0), (.115, .040)]
c, P = base('fish', .024); q, L, pin = charm(c, P, .055); puffy(c, [(x - .012, z) for x, z in fish], .016, B, 'shine', L, pin, -.030); c.add(*ball((-.052, -.024, -.022), .009, 7), D, 'shine', L, pin=pin); [c.add(*tube([(x, -.0245 + abs(z) * .1, -.030 + z) for z in np.linspace(-.022, .022, 7)], .0035, 5), C, 'gold', L, pin=pin) for x in (-.020, .008, .034)]; c.done()
c, P = base('star', .020, False); q, L, pin = charm(c, P, .055); puffy(c, star(.070), .020, C, 'gold', L, pin, -.055); c.done()
moon = [(.062 * math.cos(t), .062 * math.sin(t)) for t in np.linspace(.75, 5.53, 24)] + [(.022 + .046 * math.cos(t), .046 * math.sin(t)) for t in np.linspace(5.15, 1.13, 18)]
c, P = base('moon', .020, False); q, L, pin = charm(c, P, .050); V, F = [], []; k = 22
for i, t in enumerate(np.linspace(.70, 5.58, k)): w_ = .027 * math.sin(math.pi * (i + .15) / (k - .7)) ** .8 + .003; V.append((.048 * math.cos(t), 0, .048 * math.sin(t) - .046, w_))
c.add(*[(lambda P_: tube([v[:3] for v in P_], lambda f: P_[min(k - 1, int(f * (k - 1)))][3], 10))(V)][0], C, 'gold', L, pin=pin); c.add(*ball((.022, -.004, -.046), .017, 8), B, 'glow', L, pin=pin); c.add(*tube([(-.040, 0, -.046), (.022, -.002, -.046)], .005, 6), C, 'gold', L, pin=pin); c.done()
c, P = base('ribbon', .026, False, 'shine'); p, n_ = front_at(P, .030); bow(c, p, n_, 2.1, A, C, mat='shine', pin=P[FI]); c.done()
def frill(name, rows):
    c = collar(name)
    for off, wd, z_ in rows:
        P = ring(.018, 56, off=off); n = 224; V, F = [], []
        for i in range(n): t = i / 4; a, b_ = P[int(t) % 56], P[(int(t) + 1) % 56]; p = a.lerp(b_, t % 1); o = outward(p); w_ = math.sin(i / n * 6.283 * 28); V += [p - o * .004, p + o * wd * .55 + NN * (w_ * .012), p + o * wd + NN * (w_ * .024 - .01)]
        F = [(i * 3 + k, ((i + 1) % n) * 3 + k, ((i + 1) % n) * 3 + k + 1, i * 3 + k + 1) for i in range(n) for k in range(2)]; o_ = c.add(V, F, z_); m = o_.modifiers.new('s', 'SOLIDIFY'); m.thickness = .009; m.offset = 0; vl.objects.active = o_; bpy.ops.object.modifier_apply(modifier='s'); c.add(*tube(P, .015, 8, True), B)
    return c
c = frill('frill', ((-.012, .085, A), (.030, .065, B))); P = ring(.03); p, n_ = front_at(P, .045); c.add(*ball(p, .030, 10, (1, .7, 1.25)), C, 'shine', pin=P[FI]); c.add(*tube([p + Vector((.031 * math.cos(a), -.004, .038 * math.sin(a))) for a in np.linspace(0, 6.283, 22, endpoint=False)], .007, 6, True), D, 'gold', pin=P[FI]); c.add(*tube([P[FI] - outward(P[FI]) * .02, p], .014, 7), B, pin=P[FI]); c.done()
c, P = base('medal', .022, False); q, L, pin = charm(c, P, .05); c.add(*[(lambda V, F: ([(x, y, z) for x, z, y in V], F))(*lathe(soft([(.001, -.014), (.050, -.014), (.060, -.006), (.060, .006), (.050, .014), (.001, .014)], 4), 40))][0], C, 'gold', L @ Matrix.Translation((0, 0, -.052)), pin=pin); puffy(c, star(.036), .020, B, 'shine', L, pin, -.052); c.done()
c, P = base('gem', .022, True, 'shine'); p, n_ = front_at(P, .016); L = facing(p, n_)
g = lathe([(.001, -.030), (.030, -.026), (.046, -.008), (.046, .006), (.001, .016)], 8); c.add([(x, z, y * 1.15) for x, y, z in g[0]], g[1], C, 'shine', L, False, pin=P[FI]); c.add(*tube([(.049 * math.cos(a), -.002, .056 * math.sin(a)) for a in np.linspace(0, 6.283, 28, endpoint=False)], .010, 8, True), D, 'gold', L, pin=P[FI])
for i in (FI - 5, FI + 5, FI - 10, FI + 10): c.add(*ball(P[i] + outward(P[i]) * .012, .019, 9), C, 'shine', pin=P[i]); c.add(*tube([P[i] + outward(P[i]) * .010 + (Vector((1, 0, 0)).lerp(NN, .0) * math.cos(a) + NN * math.sin(a)) * .021 for a in np.linspace(0, 6.283, 14, endpoint=False)], .005, 6, True), D, 'gold', pin=P[i])
c.done()
c = collar('chain'); P = ring(.020, 168); k = 42; c.add(*tube(P[::3], .0075, 6, True), A, 'gold')
for i in range(k):
    p = P[i * 4]; T = (P[(i * 4 + 1) % 168] - P[i * 4 - 1]).normalized(); o = outward(p); W = T.cross(o) if i % 2 else (T.cross(o) * .55 + o * .83).normalized(); step = (P[(i * 4 + 4) % 168] - p).length; c.add(*tube([p + T * (step * .80 * math.cos(a)) + W * (.021 * math.sin(a)) for a in np.linspace(0, 6.283, 14, endpoint=False)], .0085, 6, True), C if i % 2 else A, 'gold', pin=p)
P = ring(.020); q, L, pin = charm(c, P, .045); puffy(c, heart(.058), .022, B, 'shine', L, pin, -.040); c.done()
c = collar('leaves'); P = ring(.014); c.add(*tube(P, .014, 7, True), D)
for i in range(28):
    p = P[i * 2]; T = (P[(i * 2 + 1) % 56] - P[i * 2 - 1]).normalized(); o = outward(p); s = 1 if i % 2 else -1; d = (T * .8 + NN * s * .6 + o * .25).normalized(); W = d.cross(o).normalized(); U = W.cross(d); V, F = ball((0, 0, 0), 1, 7); c.add([p + o * .010 + d * (x * .044 + .034) + W * (y * .031 * (1 - .45 * x)) + U * (z * .010) for x, y, z in V], F, A if i % 3 else B, pin=p)
for i in range(7): p = P[i * 8 + 3]; c.add(*ball(p + outward(p) * .020, .019, 8), C, 'shine', pin=p)
c.done()
c, P = beads('candy', .024, (B, A)); q, L, pin = charm(c, P, .050); c.add(*ball((0, 0, -.040), .045, 12), C, 'shine', L, pin=pin)
for s in (1, -1): V, F = lathe([(.008, .030), (.018, .044), (.040, .078), (.036, .076), (.010, .040)], 32, lambda a, u: (.006 * math.cos(8 * a) * u, 0)); c.add([(s * z, y * .7, x - .040) for x, y, z in V], F, A, 'shine', L, pin=pin)
c.add(*tube([(.0455 * math.sin(u * 3.0) * math.cos(0), -.0455 * math.cos(u * 3.0), -.040 + .030 * u) for u in np.linspace(-.5, .5, 14)], .006, 6), B, 'shine', L, pin=pin); c.done()
c, P = base('paw', .026); q, L, pin = charm(c, P, .055); c.add(*[(lambda V, F: ([(x, y, z) for x, z, y in V], F))(*lathe(soft([(.001, -.011), (.052, -.011), (.060, -.004), (.060, .004), (.052, .011), (.001, .011)], 4), 40))][0], C, 'gold', L @ Matrix.Translation((0, 0, -.054)), pin=pin); c.add(*ball((0, -.012, -.066), .022, 8, (1.15, .45, .9)), B, 'shine', L, pin=pin); [c.add(*ball((x, -.012, z), .0105, 7, (1, .6, 1.2)), B, 'shine', L, pin=pin) for x, z in ((-.028, -.046), (-.010, -.031), (.010, -.031), (.028, -.046))]; c.done()
c, P = base('jingle', .024, False)
for i in range(-3, 4): p = P[(FI + i * 5) % 56]; o = outward(p); L = facing(p + o * .020 + Vector((0, 0, -.004)), Vector((o.x, o.y, 0)).normalized()); c.add(*tube([p, p + o * .022 + Vector((0, 0, -.018))], .008, 6), B, 'gold', pin=p); bell(c, L, .032 if i else .040, C, p)
c.done()
c, P = base('tie', .022, False); p, n_ = front_at(P, .022); L = facing(p, n_); c.add(*on(*ball((0, 0, 0), .034, 9, (1, .7, .95))), A, at=L, pin=P[FI]); V, F = slab([(-.016, .0), (.016, .0), (.034, -.150), (.040, -.185), (0, -.235), (-.040, -.185), (-.034, -.150)], .016, .008); n = 7; bent = lambda v: (v[0], v[1] - .045 * (min(0, v[2]) / -.235) ** .8, v[2]); c.add([bent(v) for v in V], F, A, at=L, pin=P[FI]); c.add([bent((x, -y, z)) for x, y, z in V], F, A, at=L, pin=P[FI]); c.add(*tube([(-.036, -.049, -.095), (.036, -.049, -.095)], .0065, 6), C, 'gold', L, pin=P[FI]); c.done()
c, P = base('lantern', .024, False, 'shine'); q, L, pin = charm(c, P, .050); c.add(*lathe([(.008, .006), (.044, -.018), (.046, -.026), (.036, -.028)], 6), C, 'gold', L, False, pin=pin); c.add(*lathe([(.034, -.026), (.036, -.094), (.001, -.094)], 6), B, 'glow', L, False, pin=pin); c.add(*lathe([(.036, -.090), (.044, -.092), (.044, -.104), (.001, -.106)], 6), C, 'gold', L, False, pin=pin); [c.add(*tube([(.037 * math.cos(a), .037 * math.sin(a), -.024), (.039 * math.cos(a), .039 * math.sin(a), -.094)], .0055, 6), C, 'gold', L, pin=pin) for a in np.linspace(0, 6.283, 6, endpoint=False)]; c.done()
c, P = base('jar', .024); q, L, pin = charm(c, P, .050); c.add(*lathe(soft([(.001, -.112), (.034, -.110), (.042, -.090), (.042, -.052), (.030, -.034), (.028, -.022)], 4), 24), B, 'shine', L, pin=pin); c.add(*lathe(soft([(.001, .008), (.030, .006), (.032, -.004), (.031, -.026), (.001, -.028)], 4), 24), D, at=L, pin=pin); [c.add(*ball((x, y, z), .0125, 7), C, 'glow', L, pin=pin) for x, y, z in ((-.018, -.037, -.060), (.020, -.036, -.078), (.004, -.041, -.095), (.030, -.028, -.052))]; c.done()
