# ---- 25 hats. Zones: A main (gets the pattern), B second, C accent, D detail
top = tree.ray_cast(Vector((0, -.70, 2)), Vector((0, 0, -1)))[0]
HAT = lambda dx=0, tilt=0, back=.0, sink=.045, s=.87: Matrix.Translation((dx, -.640 + back * .5, 1.476 - sink)) @ Matrix.Rotation(tilt, 4, 'Y') @ Matrix.Rotation(.17, 4, 'X') @ Matrix.Scale(s, 4)
def hat(name, **k): h = Item('hat_' + name, 'head'); h.M = HAT(**k); return h
# head band that lies on the skull, in front of the ears
def band_pts(n=34, up=.012):
    P = []
    for x in np.linspace(-.172, .172, n):   # across the crown, from ear to ear
        h_, n_, _, _ = tree.ray_cast(Vector((x, -.640 - .030 * (x / .17) ** 2, 2)), Vector((0, 0, -1))); P.append(h_ + n_ * up)
    for _ in range(5): P = [P[0]] + [(P[k - 1] + P[k] * 2 + P[k + 1]) / 4 for k in range(1, n - 1)] + [P[-1]]
    fixed = []
    for p in P:  # smoothing must not let it sink again
        h_, n_, _, _ = tree.find_nearest(p); fixed.append(h_ + n_ * max(up, (p - h_).dot(n_)))
    return fixed
def smoothstep(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def headband(h, zone, mat='cloth'):
    P = band_pts(); V, F = [], []; n = 12
    for i, p in enumerate(P):  # a soft padded strip: wide along the head, thin off it
        T = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); _, N_, _, _ = tree.find_nearest(p); N_ = (N_ - T * N_.dot(T)).normalized(); W = T.cross(N_); e = math.sqrt(max(.02, 1 - (abs(i / (len(P) - 1) * 2 - 1)) ** 10))
        for k in range(n): a = 2 * math.pi * k / n; V.append(p + W * (.026 * e * math.cos(a)) + N_ * (.013 * e * math.sin(a)))
    F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(P) - 1) for k in range(n)] + [tuple(range(n))[::-1], tuple((len(P) - 1) * n + k for k in range(n))]
    h.add(V, F, zone, mat); mid = [P[int(round(x))] for x in np.linspace(5, len(P) - 6, 26)]; return mid
h = hat('party', tilt=.10, sink=.03); M = h.M; h.add(*lathe([(.140 * (1 - i / 40) + .004, i / 40 * .36) for i in range(41)], 48), A, 'cloth', M); fuzz(h, circ(.142, .008, 20), .024, B, at=M); pom(h, (0, 0, .365), .042, C, M); h.done()
h = hat('wizard', tilt=-.08, back=.02); M = h.M; cone = [(.168 * (1 - u) ** .9 + .006, .02 + u * .50) for u in np.linspace(0, 1, 26)]; V, F = lathe(soft([(.02, .0), (.29, -.012), (.31, .0), (.29, .012), (.18, .02)]) + cone, 48, lambda a, u: (0, .016 * math.sin(2 * a) * (1 - min(1, u * 1.6)))); bend = lambda x, y, z: (x + .16 * max(0, (z - .22) / .3) ** 2, y + .05 * max(0, (z - .22) / .3) ** 2, z - .10 * max(0, (z - .3) / .22) ** 2); V = [bend(*v) for v in V]; h.add(V, F, A, at=M); h.add(*lathe(soft([(.160, .022), (.182, .028), (.178, .070), (.150, .076)]), 48), B, at=M); h.add(*slab([(-.034, -.028), (.034, -.028), (.034, .028), (-.034, .028)], .014, .004), C, 'gold', M @ facing(Vector((0, -.172, .05)), Vector((0, -1, .1)))); h.add(*tube(circ(.305, .0, 60, w=.0), .010, 6, True), B, at=M); h.add(*ball(bend(0, 0, .522), .026, 9), C, 'gold', M); h.done()
h = hat('crown', sink=.04, back=.01); M = h.M; n = 60; pts = 6; V = []
for k, (r, f) in enumerate(((.150, 0), (.158, .4), (.166, 1), (.154, 1), (.146, .4), (.138, 0))):
    for j in range(n): a = 2 * math.pi * j / n; u = abs(((j / n * pts) % 1) - .5) * 2; V.append((r * math.cos(a), r * math.sin(a), (.075 + .10 * u ** 1.3) * f))
F = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % 6) * n + (j + 1) % n, ((i + 1) % 6) * n + j) for i in range(6) for j in range(n)]; h.add(V, F, A, 'gold', M); fuzz(h, circ(.152, .006, 26), .022, D, at=M)
for j in range(pts): a = 2 * math.pi * j / pts; h.add(*ball((.160 * math.cos(a), .160 * math.sin(a), .180), .020, 8), A, 'gold', M); a += math.pi / pts; h.add(*ball((.160 * math.cos(a), .160 * math.sin(a), .052), .020, 8, (1, 1, 1.2)), C, 'shine', M)
h.add(*lathe(soft([(.001, .125), (.06, .12), (.12, .08), (.146, .02)]), 36), B, at=M); h.done()
h = hat('flowers', sink=.045, s=.80); M = h.M; P = [(.178 * math.cos(a), .150 * math.sin(a), .03 + .006 * math.sin(5 * a)) for a in np.linspace(0, 6.283, 48, endpoint=False)]; h.add(*tube(P, .016, 7, True), D, at=M)
for j in range(12):
    a = 2 * math.pi * j / 12 - 1.57; c = Vector((.178 * math.cos(a), .150 * math.sin(a), .040)); out = Vector((math.cos(a), math.sin(a), .55)).normalized(); flower(h, c + out * .008, out, 1.05 if j % 2 == 0 else .78, A if j % 2 == 0 else B, C, M, j); b = a + .26; h.add(*ball((.182 * math.cos(b), .154 * math.sin(b), .026), .026, 6, (1, 1, .4)), D, at=M)
h.done()
def beanie(h, pomz=True):
    M = h.M; rib = lambda a, u: (.0045 * math.cos(24 * a) * (1 - u * .8), 0); h.add(*lathe(soft([(.176, .04), (.180, .09), (.160, .155), (.11, .205), (.05, .228), (.001, .232)], 5), 96, rib), A, at=M); h.add(*lathe(soft([(.166, .0), (.194, .004), (.200, .035), (.194, .066), (.166, .072)], 4), 96, lambda a, u: (.005 * math.cos(32 * a), 0)), B, at=M)
h = hat('beanie', sink=.06, back=.01, s=.79); beanie(h); pom(h, (0, 0, .255), .050, C, h.M); h.done()
h = hat('straw', tilt=-.06, sink=.05, back=.01); M = h.M; h.add(*lathe(soft([(.10, .0), (.31, -.018), (.32, -.008), (.30, .006), (.176, .018), (.168, .10), (.13, .142), (.06, .155), (.001, .157)], 6), 96, lambda a, u: (.0025 * math.cos(48 * a), .010 * math.cos(2 * a) * (1 - u))), A, at=M); h.add(*lathe(soft([(.160, .018), (.182, .022), (.180, .064), (.158, .070)]), 48), B, at=M); bow(h, (.09, -.158, .045), (.5, -1, 0), .80, B, C, M); h.done()
h = hat('top', tilt=.14, dx=.02, sink=.04, s=.87); M = h.M; h.add(*lathe(soft([(.10, -.004), (.245, .0), (.262, .016), (.246, .026), (.150, .022), (.142, .13), (.158, .27), (.150, .282), (.001, .284)], 6), 56), A, 'shine', M); h.add(*lathe(soft([(.140, .022), (.160, .028), (.156, .080), (.134, .086)]), 48), B, at=M); h.add(*slab(star(.044), .018, .010), C, 'gold', M @ facing(Vector((.05, -.146, .055)), Vector((.3, -1, 0)))); h.done()
h = hat('santa', sink=.055, back=.01, s=.80); M = h.M; P_ = [Vector(p) for p in ((0, 0, .02), (0, 0, .12), (.03, 0, .22), (.10, -.01, .29), (.19, -.02, .27), (.25, -.03, .19))]; Q = [P_[min(4, int(u))].lerp(P_[min(5, int(u) + 1)], u % 1) for u in np.linspace(0, 4.999, 30)]
for _ in range(6): Q = [Q[0]] + [(Q[i - 1] + Q[i] * 2 + Q[i + 1]) / 4 for i in range(1, 29)] + [Q[-1]]
h.add(*tube(Q, lambda f: .178 * (1 - f) ** .8 + .016, 36), A, at=M); fuzz(h, circ(.180, .025, 30), .036, B, at=M); pom(h, Q[-1], .048, C, M); h.done()
def bill(h, w=.62, ln=.20, zone=B, y0=-.13, drop=.03):  # the peak of a cap
    V, F = [], []; nu, nv = 24, 8
    for side in (0, 1):
        for i in range(nv + 1):
            for j in range(nu + 1): a = (j / nu * 2 - 1) * w * 1.6; v = i / nv; r = .165 + ln * v * math.cos(a / 1.05) ** .6; x, y = r * math.sin(a), -r * math.cos(a); V.append((x, y, .035 - drop * v ** 1.5 - .25 * x * x * (1 + v) + (.007 if side else -.007) * (1 - .3 * v)))
    m = (nu + 1) * (nv + 1); q = lambda s, i, j: s * m + i * (nu + 1) + j
    for s in (0, 1): F += [(q(s, i, j), q(s, i, j + 1), q(s, i + 1, j + 1), q(s, i + 1, j)) for i in range(nv) for j in range(nu)]
    F += [(q(0, nv, j), q(0, nv, j + 1), q(1, nv, j + 1), q(1, nv, j)) for j in range(nu)] + [(q(0, i, e), q(0, i + 1, e), q(1, i + 1, e), q(1, i, e)) for i in range(nv) for e in (0, nu)]; h.add(V, F, zone, at=h.M); e = [Vector(V[q(1, nv, j)]) for j in range(nu + 1)]; h.add(*tube(e, .009, 6), zone, at=h.M)
dome = lambda r=.176, z=.18: soft([(r - .006, .0), (r, .03), (r * .97, z * .5), (r * .72, z * .88), (r * .35, z * 1.0), (.001, z * 1.02)], 6)
def seams(h, r, z, zone, k=6, up=.002):
    D_ = dome(r, z)
    for j in range(k): a = 2 * math.pi * (j + .5) / k; h.add(*tube([((q + up) * math.cos(a), (q + up) * math.sin(a), y + up) for q, y in D_[::2]], .0045, 5), zone, at=h.M)
h = hat('cap', sink=.055, back=.01, tilt=.05); h.add(*lathe(dome(), 56), A, at=h.M); seams(h, .176, .18, B); bill(h); h.add(*ball((0, 0, .184), .020, 8, (1, 1, .7)), B, at=h.M); h.add(*slab(star(.040), .012, .008), C, 'shine', h.M @ facing(Vector((0, -.164, .098)), Vector((0, -1, .35)))); h.done()
h = hat('propeller', sink=.055, back=.01); M = h.M; h.add(*lathe(dome(), 56), A, at=M); seams(h, .176, .18, B); bill(h, ln=.12); h.add(*tube([(0, 0, .17), (0, 0, .24)], .010, 8), D, 'shine', M); h.add(*ball((0, 0, .245), .022, 8), C, 'shine', M)
for s in (1, -1): h.add(*on(*ball((0, 0, 0), .07, 9, (1, .36, .14)), (s * .068, 0, .245), rot=R(s * .0, 'Y') @ R(.45 * s, 'X')), C if s > 0 else B, 'shine', M)
h.done()
h = hat('cowboy', tilt=-.05, sink=.05); M = h.M; h.add(*lathe(soft([(.10, .0), (.285, .0), (.30, .008), (.285, .016), (.172, .022), (.158, .12), (.140, .185), (.10, .200), (.05, .172), (.001, .165)], 6), 64, lambda a, u: (.03 * math.cos(2 * a) * (1 if u < .35 else 0) - .006, (.11 * abs(math.cos(a)) ** 3 if u < .35 else 0) * min(1, u * 6 if u < .17 else 1) * (1 - max(0, (u - .25) / .10) if .25 < u < .35 else 1))), A, at=M); h.add(*lathe(soft([(.150, .024), (.180, .030), (.174, .066), (.146, .072)]), 48), B, at=M); h.add(*slab(star(.042), .016, .010), C, 'gold', M @ facing(Vector((0, -.166, .055)), Vector((0, -1, .1)))); h.done()
h = hat('pirate', sink=.05); M = h.M; V, F = lathe(soft([(.001, .20), (.08, .19), (.15, .12), (.172, .02), (.20, .015)], 6), 72); h.add(V, F, A, at=M)
def flap(a, u): return 0
V, F = [], []; n = 72
for i, (r, z) in enumerate(((.168, .005), (.205, .03), (.225, .10), (.218, .17), (.208, .17), (.200, .09), (.172, .02))):
    for j in range(n): a = 2 * math.pi * j / n; lift = .55 + .45 * abs(math.sin(1.5 * a + .785 * 1.0)); V.append((r * math.cos(a) * 1.05, r * math.sin(a) * .95, z * (.45 + .75 * lift) + .004))
F = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % 7) * n + (j + 1) % n, ((i + 1) % 7) * n + j) for i in range(7) for j in range(n)]; h.add(V, F, A, at=M); h.add(*tube([(Vector(V[3 * n + j]) + Vector(V[4 * n + j])) / 2 for j in range(n)], .011, 7, True), B, 'shine', M)
hit = Vector((0, -.200, .085)); L = M @ facing(hit, Vector((0, -1, .1))); h.add(*on(*ball((0, 0, 0), .040, 9, (1, .5, .92))), C, at=L); h.add(*ball((0, -.004, -.034), .022, 7, (1, .7, .8)), C, at=L)
for s in (1, -1): h.add(*ball((s * .015, -.017, .002), .010, 6), D, at=L); h.add(*tube([(s * .06, -.002, -.045), (-s * .06, -.002, .035)], .008, 6), C, at=L)
h.done()
h = hat('chef', sink=.05); M = h.M; h.add(*lathe(soft([(.160, .0), (.174, .004), (.172, .09), (.160, .10)], 5), 64), B, at=M); h.add(*lathe(soft([(.150, .085), (.19, .12), (.225, .18), (.20, .245), (.12, .262), (.001, .258)], 6), 96, lambda a, u: (.012 * math.cos(12 * a) * math.sin(math.pi * min(1, u * 1.3)), .006 * math.cos(12 * a) * (1 - u))), A, at=M); h.add(*tube(circ(.173, .012, 48), .006, 5, True), C, at=M); h.done()
h = hat('bucket', sink=.055, tilt=.05); M = h.M; h.add(*lathe(soft([(.225, -.022), (.236, -.018), (.176, .055), (.160, .140), (.150, .150), (.001, .156)], 7), 64, lambda a, u: (0, .008 * math.cos(3 * a) * max(0, 1 - u * 3))), A, at=M); h.add(*tube(circ(.231, -.020, 64, w=.008, k=3), .009, 6, True), B, at=M); h.add(*tube(circ(.176, .054, 48), .007, 6, True), B, at=M); h.add(*tube(circ(.155, .148, 48), .007, 6, True), B, at=M); flower(h, (.10, -.135, .10), (.6, -1, .2), .9, C, D, M); h.done()
h = hat('beret', sink=.04, tilt=.16, dx=.02); M = h.M; h.add(*lathe(soft([(.150, .0), (.166, .004), (.170, .03), (.215, .062), (.205, .100), (.12, .125), (.001, .128)], 6), 64), A, at=M); h.add(*tube(circ(.166, .010, 48), .014, 7, True), B, at=M); h.add(*tube([(0, 0, .12), (.004, 0, .145), (.012, 0, .165)], .010, 7), B, at=M); h.add(*slab([(.030 * 16 * math.sin(t) ** 3 / 16, .030 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16) for t in np.linspace(0, 6.283, 28, endpoint=False)], .018, .010), C, 'shine', M @ facing(Vector((-.085, -.172, .062)), Vector((-.5, -1, .1)))); h.done()
h = hat('viking', sink=.05); M = h.M; h.add(*lathe(dome(.176, .175), 56), A, 'shine', M); h.add(*lathe(soft([(.166, .0), (.188, .004), (.188, .044), (.166, .05)]), 56), B, 'gold', M)
for a in (0, 1.571): h.add(*tube([(.180 * math.cos(u) * math.cos(a), .180 * math.cos(u) * math.sin(a), .02 + .162 * math.sin(u)) for u in np.linspace(0, math.pi, 28)], .012, 6), B, 'gold', M)
for j in range(12): a = j / 12 * 6.283; h.add(*ball((.188 * math.cos(a), .188 * math.sin(a), .025), .011, 6), C, 'gold', M)
for s in (1, -1): P = [(s * (.150 + .10 * math.sin(u * 1.5)), -.06, .07 + .19 * u ** 1.25) for u in np.linspace(0, 1, 16)]; h.add(*tube(P, lambda f: .038 * (1 - f) ** .75 + .003, 12), C, 'shine', M); h.add(*tube(circ(.040, 0, 16), .010, 6, True), B, 'gold', M @ Matrix.Translation((s * .160, -.06, .082)) @ Matrix.Rotation(s * .95, 4, 'Y'))
h.done()
h = Item('hat_bunny', 'head'); P = headband(h, B)
for s in (1, -1):
    c = P[13 + s * 5]; tilt = R(s * .16, 'Y') @ R(-.12, 'X'); E_ = Matrix.Translation(c + Vector((0, 0, -.012))) @ tilt.to_4x4(); fold = 0 if s < 0 else 1
    def ear(sz, y, zone, r):
        V, F = ball((0, 0, 0), 1, 12); out = []
        for x, yy, z in V: t = (z + 1) / 2; zz = t * .30; wv = .055 * r * math.sin(math.pi * min(1, t * .86 + .14)) ** .8; bx = .10 * max(0, t - .55) ** 1.5 * fold * 4; out.append((x * wv + bx * s, yy * .017 * sz + y, zz * (1 - .30 * fold * max(0, t - .5)) * sz + (1 - sz) * .15))
        h.add(out, F, zone, at=E_)
    ear(1, 0, A, 1); ear(.84, -.0105, C, .62)
bow(h, P[13] + Vector((0, -.012, .004)), (0, -.9, .5), .55, B, C); h.done()
h = Item('hat_frog', 'head'); h.M = HAT(sink=.055, back=.01, s=.80); M = h.M; h.add(*lathe(dome(.182, .17), 56), A, at=M); fuzzless = h.add(*tube(circ(.180, .010, 48), .014, 8, True), B, at=M)
for s in (1, -1): h.add(*ball((s * .085, -.075, .165), .058, 12), A, at=M); h.add(*ball((s * .088, -.108, .172), .040, 11), C, 'shine', M); h.add(*ball((s * .089, -.138, .173), .020, 9), D, 'shine', M); h.add(*ball((s * .100, -.153, .070), .022, 8, (1, .4, .7)), B, at=M)
h.add(*tube([(.060 * math.sin(a), -.178 + .010 * abs(a), .075 - .022 * math.cos(a) + .01) for a in np.linspace(-1.1, 1.1, 14)], .005, 6), D, at=M); h.done()
h = hat('mushroom', sink=.045); M = h.M; h.add(*lathe(soft([(.10, .01), (.215, .0), (.245, .03), (.225, .105), (.15, .175), (.06, .20), (.001, .203)], 7), 64), A, at=M); h.add(*lathe(soft([(.235, .022), (.16, .004), (.09, -.004)], 5), 64, lambda a, u: (0, .003 * math.cos(40 * a))), B, at=M); T_ = BVHTree.FromPolygons(*[[Vector(v) for v in x] if i == 0 else x for i, x in enumerate(lathe(soft([(.10, .01), (.215, .0), (.245, .03), (.225, .105), (.15, .175), (.06, .20), (.001, .203)], 7), 64))])
for a, z, r in ((-1.55, .09, .040), (-.75, .10, .030), (-2.4, .11, .034), (.2, .08, .036), (3.2, .09, .034), (1.1, .1, .04), (2.2, .1, .03), (-1.1, .15, .026), (-2.1, .165, .022), (.4, .16, .026)):
    d = Vector((math.cos(a), math.sin(a), 0)); hh, nn, _, _ = T_.ray_cast(d * .5 + Vector((0, 0, z)), -d)
    if hh: h.add(*ball((0, 0, 0), r, 9, (1, .28, 1)), B, at=M @ facing(hh, nn))
for s in (1, -1): h.add(*ball((s * .040, -.235, .052), .012, 7, (1, .6, 1.25)), D, 'shine', M); h.add(*ball((s * .075, -.226, .036), .015, 7, (1, .4, .7)), C, at=M)
h.add(*tube([(.016 * math.sin(a), -.243, .046 - .012 * math.cos(a)) for a in np.linspace(-1.3, 1.3, 9)], .0035, 5), D, at=M); h.done()
h = Item('hat_unicorn', 'head'); P = headband(h, B); c = P[13]; h.add(*[(lambda V, F: ([(x * (1 + .10 * math.sin(6 * math.atan2(y, x) + z * 60)), y * (1 + .10 * math.sin(6 * math.atan2(y, x) + z * 60)), z) for x, y, z in V], F))(*lathe([(.050 * (1 - u) + .004, u * .29) for u in np.linspace(0, 1, 40)], 30))][0], A, 'gold', Matrix.Translation(c + Vector((0, 0, -.015))) @ Matrix.Rotation(.28, 4, 'X'))
for k, (x, z, s_) in enumerate(((-.062, .0, 1), (.062, .0, 1), (-.118, -.02, .8), (.118, -.02, .8))): i = min(range(len(P)), key=lambda q: abs(P[q].x - x)); flower(h, P[i] + Vector((0, -.014, .006)), (x * 3, -1, .7), s_, C if k < 2 else D, B, roll=k)
h.done()
h = Item('hat_antlers', 'head'); P = headband(h, B)
for s in (1, -1):
    c = P[13 + s * 5] - Vector((0, 0, .012)); main = [c + Vector((s * (.10 * u + .05 * math.sin(3 * u)), .02 * u, .27 * u)) for u in np.linspace(0, 1, 16)]; h.add(*tube(main, lambda f: .021 * (1 - f * .45), 10), A); h.add(*ball(main[-1], .0125, 8), A)
    for u, dx, dz, r in ((5, .085, .07, .015), (9, -.05, .085, .014), (11, .075, .06, .013)): b = [main[u] + Vector((s * dx * v, -.012 * v, dz * v ** 1.3)) for v in np.linspace(0, 1, 8)]; h.add(*tube(b, lambda f: r * (1 - f * .3), 8), A); h.add(*ball(b[-1], r * .72, 7), A)
    h.add(*ball(main[6] + Vector((0, -.028, -.028)), .021, 9), C, 'gold')
bow(h, P[13] + Vector((0, -.012, .006)), (0, -.9, .5), .62, D, C); h.done()
h = Item('hat_bow', 'head'); P = headband(h, B); bow(h, P[15] + Vector((0, -.008, .040)), (.15, -1, .45), 1.55, A, C); h.done()
h = hat('strawberry', sink=.055); M = h.M; sb = soft([(.180, .0), (.200, .05), (.172, .130), (.10, .190), (.001, .205)], 7); h.add(*lathe(sb, 64), A, 'shine', M); T_ = BVHTree.FromPolygons([Vector(v) for v in lathe(sb, 64)[0]], lathe(sb, 64)[1])
for r_, z in enumerate((.035, .080, .125)):
    for j in range(12 - 2 * r_): a = (j + .5 * (r_ % 2)) / (12 - 2 * r_) * 6.283; d = Vector((math.cos(a), math.sin(a), 0)); hh, nn, _, _ = T_.ray_cast(d * .5 + Vector((0, 0, z)), -d); h.add(*ball((0, 0, 0), .010, 6, (.7, .45, 1.2)), C, 'shine', M @ facing(hh, nn))
for j in range(7): a = j / 7 * 6.283; d = Vector((math.cos(a), math.sin(a), 0)); h.add(*tube([Vector((0, 0, .200)) + d * .10 * u + Vector((0, 0, .022 * math.sin(u * 2.4) - .028 * u * u)) for u in np.linspace(0, 1, 9)], lambda f: .024 * math.sin(math.pi * (.18 + .80 * f)) + .002, 8), B, at=M)
h.add(*tube([(0, 0, .20), (.006, 0, .235), (.022, 0, .262)], .011, 8), B, at=M); h.done()
h = hat('pumpkin', sink=.055); M = h.M; h.add(*lathe(soft([(.150, .0), (.205, .03), (.215, .090), (.160, .165), (.06, .172), (.001, .160)], 7), 96, lambda a, u: (-.022 * abs(math.cos(5 * a)) ** 6 * math.sin(math.pi * min(1, u + .1)), 0)), A, at=M); h.add(*tube([(0, 0, .15), (.006, 0, .20), (.028, 0, .235)], lambda f: .026 - .010 * f, 9), B, at=M); h.add(*tube([Vector((.02 * math.sin(9 * u) + .10 * u, -.05 * u - .01, .178 + .018 * math.cos(9 * u) - .03 * u * u)) for u in np.linspace(0, 1, 34)], .005, 6), B, at=M); h.add(*on(*ball((0, 0, 0), .045, 8, (1, .7, .18)), (-.055, -.04, .176), rot=R(-.25, 'Y')), B, at=M)
for s in (1, -1): h.add(*ball((s * .062, -.196, .088), .019, 8, (1, .5, 1.15)), D, 'shine', M); h.add(*ball((s * .100, -.182, .060), .018, 7, (1, .4, .7)), C, at=M)
h.add(*tube([(.034 * math.sin(a), -.212 + .012 * abs(a), .070 - .022 * math.cos(a)) for a in np.linspace(-1.35, 1.35, 13)], .006, 6), D, at=M); h.done()
h = hat('sailor', sink=.045, tilt=.10); M = h.M; h.add(*lathe(soft([(.176, .022), (.166, .09), (.13, .135), (.06, .148), (.001, .150)], 6), 56), A, at=M); h.add(*lathe(soft([(.150, .0), (.186, .004), (.206, .085), (.196, .092), (.150, .03)], 6), 64), A, at=M); h.add(*tube(circ(.201, .089, 56), .0075, 6, True), B, at=M); h.add(*tube(circ(.189, .020, 56), .0085, 6, True), B, at=M); L = M @ facing(Vector((0, -.194, .048)), Vector((0, -1, .2)))
h.add(*tube([(0, -.006, .026), (0, -.006, -.026)], .006, 7), C, 'gold', L); h.add(*tube([(.026 * math.sin(a), -.006, -.004 - .024 * math.cos(a)) for a in np.linspace(-1.5, 1.5, 13)], .006, 7), C, 'gold', L); h.add(*tube([(-.015, -.006, .014), (.015, -.006, .014)], .005, 6), C, 'gold', L); h.add(*tube([(.008 * math.cos(a), -.006, .032 + .008 * math.sin(a)) for a in np.linspace(0, 6.283, 12, endpoint=False)], .0045, 6, True), C, 'gold', L @ Matrix.Translation((0, 0, -.002))); h.done()
