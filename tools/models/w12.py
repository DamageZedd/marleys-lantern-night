# ---- 20 outfits, cut from Marley's own shape
NECK = (Vector((0, -.455, .990)), Vector((0, -.53, .85))); BACK = (Vector((0, .27, .8)), Vector((0, 1, 0))); LOW = (Vector((0, 0, .54)), Vector((0, 0, -1)))
def hem(L, r):
    P = [Vector(p) for p in L]
    for _ in range(3): P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    return tube(P[::max(1, len(P) // 48)], r, 8, True)
def dress(name, r=.020, zone=A, trim=B, mat='cloth', grow=.028, extra=(), planes=(NECK, BACK, LOW), rib=False):
    it = Item('out_' + name); o, loops = cut(planes, extra, grow, 9); it.take(o, zone, mat); it.loops = sorted(loops, key=lambda L: sum(p.y for p in L) / len(L))
    for L in it.loops: it.add(*hem(L, r), trim, mat)
    it.shell = BVHTree.FromPolygons([v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]); return it
def at_(it, y, a, up=0):
    d = Vector((math.sin(a), 0, math.cos(a)))
    for b in range(16):   # slide toward the middle if this spot is in the neck opening
        h_, n_, _, _ = it.shell.ray_cast(Vector((0, y + b * .015 * (1 if y < 0 else -1), .82)) + d * 1.2, -d)
        if h_: return h_ + n_ * up, n_, h_
    return None, None, None
def chest(it, z, x=0, up=0):
    if not hasattr(it, 'zt'): it.zt = next(z_ for z_ in np.arange(1.0, .5, -.004) if it.shell.ray_cast(Vector((0, -2, z_)), Vector((0, 1, 0)))[0]) - .022   # the top of the chest; heights are given as if it were .94
    z = .56 + (z - .56) * (it.zt - .56) / .38
    for dz in np.arange(0, .2, .006):
        h_, n_, _, _ = it.shell.ray_cast(Vector((x, -2, z - dz)), Vector((0, 1, 0)))
        if h_: return h_ + n_ * up, n_, h_
def hood(it, r=.060, zone=A, mat='cloth', lining=B):  # a soft hood lying on the shoulders
    P = [Vector(p) for p in it.loops[0]]; c = sum(P, Vector()) / len(P); P = P[::max(1, len(P) // 48)]
    for _ in range(3): P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    up = [max(0, min(1, (p.z - c.z) / .16 + .55)) for p in P]; k = len(P); it.add(*tube([p + Vector((0, .035 * u, .012 * u)) for p, u in zip(P, up)], lambda f: .024 + r * up[min(k - 1, int(round(f * (k - 1))))] ** 1.2, 14, True), zone, mat); it.add(*tube([p + Vector((0, -.022 * u, .040 * u)) for p, u in zip(P, up)], lambda f: .012 + r * .45 * up[min(k - 1, int(round(f * (k - 1))))] ** 1.2, 10, True), lining, mat)
def buttons(it, zs, zone=C, r=.019, mat='shine', x=0):
    for z in zs: p, n_, h_ = chest(it, z, x); it.add(*ball((0, 0, 0), r, 8, (1, .5, 1)), zone, mat, facing(p, n_), pin=h_)
def spread(it, make, count, gap, zlow=.62, seed=3, ylim=(-.42, .24)):
    rs = random.Random(seed); used = []; tries = 0
    while len(used) < count and tries < 3000:
        tries += 1; p, n_, h_ = at_(it, rs.uniform(*ylim), rs.uniform(-2, 2))
        if p and p.z > zlow and all((p - u).length > gap for u in used): used.append(p); make(p, n_, h_, rs)
d = dress('sweater', .026)
P_ = [Vector(p) for p in d.loops[0]]; d.add(*hem([p + (p - Vector((0, -.42, .95))).normalized() * .014 + Vector((0, .022, -.012)) for p in P_], .018), B); d.done()
d = dress('raincoat', .020, mat='shine', grow=.034); hood(d, mat='shine'); buttons(d, (.90, .81, .72), C, .022)
for s in (1, -1): p, n_, h_ = at_(d, -.02, s * 1.45); d.add(*slab([(-.055, .035), (.055, .035), (.050, -.045), (-.050, -.045)], .016, .006), B, 'shine', facing(p - n_ * .004, n_), pin=h_)
d.done()
# capes: a sheet that rests on the back
def cape(name, ln=.74, wide=.95, fur=False, badge='star'):
    c_ = Item('out_' + name); V, nu, nv = [], 38, 40
    for i in range(nv):
        v = i / (nv - 1); y = -.40 + v * ln
        for j in range(nu):
            a = (j / (nu - 1) * 2 - 1) * (wide + .55 * v); dr = Vector((math.sin(a), 0, math.cos(a))); hit, nn, _, _ = tree.ray_cast(Vector((0, y, .84)) + dr, -dr); q = hit if hit and hit.z > .5 else V[-1]; V.append(Vector(q) + dr * (.036 + .030 * v + .014 * v * math.sin(a * 9 + 1)))
    G = np.array([list(v) for v in V]).reshape(nv, nu, 3)
    for _ in range(6): G[1:-1, 1:-1] = (G[:-2, 1:-1] + G[2:, 1:-1] + G[1:-1, :-2] + G[1:-1, 2:]) / 4
    o = c_.add([tuple(x) for x in G.reshape(-1, 3)], [(i * nu + j, i * nu + j + 1, (i + 1) * nu + j + 1, (i + 1) * nu + j) for i in range(nv - 1) for j in range(nu - 1)], A); sm = o.modifiers.new('s', 'SOLIDIFY'); sm.thickness = .014; sm.offset = 0; vl.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    edge = [tuple(G[i, -1]) for i in range(nv)] + [tuple(G[-1, j]) for j in range(nu - 2, -1, -1)] + [tuple(G[i, 0]) for i in range(nv - 2, -1, -1)]; c_.add(*tube(edge, .014, 7), B); c_.add(*tube([tuple(G[0, j]) for j in range(nu)], .026, 8), B); _, lp = cut((NECK,), grow=.024); L = lp[0]
    P = [Vector(p) for p in L][::max(1, len(L) // 44)]; [fuzz(c_, P, .046, B, 1, 6, .3, pin=True) if fur else c_.add(*hem(L, .030), B)]
    p = min(P, key=lambda q: q.y + abs(q.x) * 3); n_ = Vector((0, -1, .1)); K = facing(p + Vector((0, -.022 - (.03 if fur else 0), 0)), n_)
    if badge == 'star': c_.add(*slab(star(.058), .022, .012), C, 'gold', K, pin=p)
    else: c_.add(*ball((0, 0, 0), .042, 10, (1, .6, 1)), C, 'shine', K, pin=p); c_.add(*tube([(.044 * math.cos(a), 0, .044 * math.sin(a)) for a in np.linspace(0, 6.283, 24, endpoint=False)], .010, 7, True), D, 'gold', K, pin=p)
    c_.done()
cape('cape'); cape('royal', .78, 1.05, True, 'gem')
d = dress('tux', .020, lambda c, p: B if abs(c.x) < .105 and c.y < -.30 else A, B, extra=[(Vector((s * .105, 0, 0)), Vector((1, 0, 0))) for s in (1, -1)]); buttons(d, (.86, .77, .68), D, .017); p, n_, h_ = chest(d, .93); bow(d, p + n_ * .012, n_, 1.15, C, C, pin=h_)
for s in (1, -1): d.add(*tube([q for z in np.arange(.94, .60, -.025) for q in [chest(d, z, s * .108, .004)[0]]], .013, 7), D)
d.done()
def wing(it, s, outline, anchor, zone, sweep=.55, lift=0, thick=.012, mat='cloth', edge=B, size=1.32, pin=None):
    K = Matrix.Translation(anchor) @ Matrix.Rotation(s * -sweep, 4, 'Z') @ Matrix.Rotation(s * lift, 4, 'Y') @ Matrix.Scale(size, 4); pts = [(s * x, z) for x, z in outline]; V, F = slab(pts, thick, thick * .4); it.add(V, F, zone, mat, K, pin=pin); it.add([(x, -y, z) for x, y, z in V], F, zone, mat, K, pin=pin); it.add(*tube([(x, 0, z) for x, z in pts], .008, 6, True), edge, mat, K, pin=pin); return K
def blob(cx, cz, rx, rz, rot, n=26): return [(cx + rx * math.cos(t) * math.cos(rot) - rz * math.sin(t) * math.sin(rot), cz + rx * math.cos(t) * math.sin(rot) + rz * math.sin(t) * math.cos(rot)) for t in np.linspace(0, 6.283, n, endpoint=False)]
def back(it, y=-.12, x=.05): p, n_, h_ = at_(it, y, 0); return h_ + Vector((x, 0, -.012)), h_
d = dress('bee', .022)
for s in (1, -1): a_, h_ = back(d, -.12, s * .035); wing(d, s, blob(.155, .155, .175, .085, .80), a_, D, pin=h_, mat='shine'); wing(d, s, blob(.12, .055, .125, .060, .30), a_, D, pin=h_, mat='shine')
d.done()
d = dress('butterfly', .020)
for s in (1, -1):
    a_, h_ = back(d, -.10, s * .030); K = wing(d, s, blob(.165, .190, .200, .115, .85, 32), a_, C, .45, edge=D, pin=h_); wing(d, s, blob(.125, .030, .130, .090, -.25, 28), a_ + Vector((0, .02, 0)), C, .55, edge=D, pin=h_)
    for q in (1, -1): d.add(*ball((s * .205, q * .012, .255), .036, 8, (1, .30, 1.25)), B, at=K, pin=h_); d.add(*ball((s * .135, q * .012, .150), .024, 8, (1, .4, 1.2)), B, at=K, pin=h_)
d.done()
d = dress('angel', .022)
for s in (1, -1):
    a_, h_ = back(d, -.12, s * .030); K = Matrix.Translation(a_) @ Matrix.Rotation(-s * .50, 4, 'Z') @ Matrix.Scale(1.32, 4); d.add(*tube([(s * x, 0, z) for x, z in ((-.01, -.01), (.05, .10), (.12, .19), (.20, .23), (.26, .22))], .026, 9), C, at=K, pin=h_)
    for row, (n, ln, w_) in enumerate(((7, .22, .034), (6, .15, .031), (5, .09, .027))):
        for i in range(n): f = (i + .5) / n; bx, bz = .035 + .215 * f, .06 + .17 * math.sin(f * 1.75); ang = -.25 + 1.0 * f; l = ln * (.65 + .55 * f); dx, dz = math.sin(ang), -math.cos(ang) * .75; V, F = ball((0, 0, 0), 1, 8); d.add([(s * (bx + dx * l * .5 * (1 + z) + x * w_ * dz * -1), y * .010 - .012 * row, bz + dz * l * .5 * (1 + z) + x * w_ * dx) for x, y, z in V], F, C, at=K, pin=h_)
d.done()
d = dress('dino', .024); hood(d)
for i, y in enumerate(np.linspace(-.36, .22, 7)): p, n_, h_ = at_(d, y, 0); s_ = .055 + .045 * math.sin(math.pi * (i + .8) / 7.6); V, F = lathe([(s_ * .62 * (1 - u) ** .8 + .003, u * s_ * 1.7) for u in np.linspace(0, 1, 9)], 16); d.add([(x * .42, y_, z - .012) for x, y_, z in V], F, C, at=Matrix.Translation(h_), pin=h_)
spread(d, lambda p, n_, h_, rs: d.add(*ball((0, 0, 0), rs.uniform(.022, .034), 8, (1, .30, 1)), B, at=facing(p, n_), pin=h_) if abs(p.x) > .07 else None, 26, .10); d.done()
d = dress('hoodie', .026, extra=[(Vector((0, 0, .60)), Vector((0, 0, 1)))]); hood(d, .068)
for s in (1, -1): Q_ = [chest(d, .93 - .13 * u, s * (.045 + .012 * u), .007) for u in np.linspace(0, 1, 9)]; d.add(*tube([q[0] for q in Q_], .0095, 7), C); d.add(*ball(Q_[-1][0], .017, 7), C, pin=Q_[-1][2])
p, n_, h_ = at_(d, -.05, 0); d.add(*slab(heart(.075), .014, .010), C, at=facing(p, n_ + Vector((0, .0, 0))) if abs(n_.z) < .9 else Matrix.Translation(p) @ Matrix.Rotation(-1.571, 4, 'X') @ Matrix.Rotation(3.1416, 4, 'Z'), pin=h_); d.done()
def loop_at(it, y, up): return [q for a in np.linspace(-math.pi, math.pi, 73)[:-1] for q in [at_(it, y, a, up)[0]] if q]
def skirt(it, y, out, zone, waves=22, seed=0):
    P = loop_at(it, y, -.002); n = len(P); m = 5; V = []; c = Vector((0, y, .84)); N_ = n * 3
    for i in range(N_):
        p = P[i // 3].lerp(P[(i // 3 + 1) % n], (i % 3) / 3); o = Vector((p.x, 0, p.z - .84)); o.normalize(); up = .45 + .55 * max(0, min(1, (p.z - .62) / .35)); w_ = math.sin(i / N_ * 6.283 * waves + seed)
        for k in range(m): f = k / (m - 1); V.append(p + o * (out * f * up) + Vector((0, .10 * f ** 1.4 * up + w_ * .020 * f, 0)) + o * (w_ * .008 * f))
    F = [(i * m + k, ((i + 1) % N_) * m + k, ((i + 1) % N_) * m + k + 1, i * m + k + 1) for i in range(N_) for k in range(m - 1)]; o_ = it.add(V, F, zone); s_ = o_.modifiers.new('s', 'SOLIDIFY'); s_.thickness = .008; s_.offset = 0; vl.objects.active = o_; bpy.ops.object.modifier_apply(modifier='s')
SHORT = (Vector((0, .10, .8)), Vector((0, 1, 0)))
d = dress('tutu', .018, planes=(NECK, SHORT, LOW)); [skirt(d, y, o_, z_, 22, q) for q, (y, o_, z_) in enumerate(((.085, .20, B), (.06, .17, A), (.035, .13, B)))]; d.add(*tube(loop_at(d, .025, .010), .020, 9, True), C, 'shine'); p, n_, h_ = at_(d, .02, 0); bow(d, p + n_ * .030, Vector((0, .5, 1)), 1.25, C, D, mat='shine', pin=h_); d.done()
d = dress('strawberry', .018, planes=(NECK, SHORT, LOW)); skirt(d, .07, .17, A, 14); skirt(d, .05, .11, B, 14, 1); spread(d, lambda p, n_, h_, rs: d.add(*ball((0, 0, 0), .013, 6, (.75, .5, 1.25)), C, 'shine', facing(p, n_), pin=h_), 40, .085, ylim=(-.38, .0))
P = [Vector(p) for p in d.loops[0]]; c = sum(P, Vector()) / len(P)
for i in range(11): p = P[int(i * len(P) / 11)]; o_ = (p - c).normalized(); V, F = ball((0, 0, 0), 1, 7); dn = (o_ * .55 + Vector((0, .72, -.35))).normalized(); W = dn.cross(o_).normalized(); U = W.cross(dn); d.add([p + o_ * .012 + dn * (x * .062 + .040) + W * (y * .038 * (1 - .4 * x)) + U * (z * .010) for x, y, z in V], F, D, pin=p)
d.done()
d = dress('varsity', .028, lambda c, p: A if c.z > .70 else B, B, extra=[(Vector((0, 0, .70)), Vector((0, 0, 1)))]); L = [q for z in np.arange(.94, .56, -.02) for q in [chest(d, z, 0, .003)[0]]]; d.add(*tube(L, .010, 7), D); buttons(d, (.90, .82, .74, .66), C, .018, 'gold'); p, n_, h_ = at_(d, -.16, 1.15); d.add(*slab(star(.060), .012, .008), C, at=facing(p, n_), pin=h_)
for s in (1, -1): p, n_, h_ = at_(d, .02, s * 1.50); d.add(*tube([p + Vector((0, -.045, .03)), p + n_ * .006, p + Vector((0, .045, -.03))], .011, 7), B, pin=h_)
d.done()
d = dress('backpack', .022); p, n_, h_ = at_(d, -.06, 0); K = Matrix.Translation(h_ + Vector((0, 0, .072))) @ Matrix.Scale(1.32, 4); d.add(*block(.24, .20, -.075, .085, .035), C, at=K, pin=h_); d.add(*block(.16, .05, -.050, .035, .020), B, at=K @ Matrix.Translation((0, .105, 0)), pin=h_); d.add(*tube([(-.10, 0, .062), (0, 0, .098), (.10, 0, .062)], .011, 8), D, at=K, pin=h_); d.add(*ball((0, .130, .012), .016, 8), D, 'gold', K, pin=h_); d.add(*tube([(x, .134 - abs(x) * .06, .030) for x in np.linspace(-.075, .075, 9)], .006, 6), D, 'gold', K, pin=h_)
for s in (1, -1): d.add(*tube([at_(d, y, s * a, .010)[0] for y, a in zip(np.linspace(-.10, -.20, 16), np.linspace(.12, 2.1, 16))], .019, 8), D); d.add(*ball((s * .125, 0, -.015), .040, 9, (.6, 1.1, 1.2)), B, at=K, pin=h_)
d.done()
d = Item('out_ladybug'); base_ = dress('tmp', .020); d.parts = base_.parts; d.shell = base_.shell; c = Vector((0, -.05, .93)); V, F = ball((0, 0, 0), 1, 24); keep_ = [(x * .315, y * .335, z * .315) for x, y, z in V]; V2 = [c + Vector(v) for v in keep_]; d.add(V2, F, A, 'shine', pin=at_(d, -.06, 0)[2]); T_ = BVHTree.FromPolygons(V2, F); pin = at_(d, -.06, 0)[2]; d.add(*tube([T_.ray_cast(Vector((0, y, 2)), Vector((0, 0, -1)))[0] + Vector((0, 0, .001)) for y in np.linspace(-.35, .25, 24)], .010, 7), D, 'shine', pin=pin)
for s in (1, -1):
    for x, y, r in ((.13, -.22, .046), (.15, .04, .052), (.09, .20, .036), (.23, -.08, .040), (.07, -.09, .034)): h_, nn, _, _ = T_.ray_cast(Vector((s * x, y, 2)), Vector((0, 0, -1))); d.add(*ball((0, 0, 0), r, 9, (1, .22, 1)), D, 'shine', facing(h_, nn), pin=pin)
d.done()
d = dress('shark', .020, lambda c, p: B if c.z < .70 and True else A, A, extra=[(Vector((0, 0, .70)), Vector((0, 0, 1)))]); hood(d, .058); p, n_, h_ = at_(d, -.08, 0); fin = [(-.12, -.02), (-.05, .09), (.04, .19), (.12, .225), (.105, .14), (.11, .06), (.15, -.02)]; V, F = slab(fin, .026, .014); K = Matrix.Translation(h_) @ Matrix.Rotation(1.571, 4, 'Z'); d.add(V, F, A, at=K, pin=h_); d.add([(x, -y, z) for x, y, z in V], F, A, at=K, pin=h_)
for s in (1, -1):
    for i in range(3): y = -.26 + i * .045; d.add(*tube([at_(d, y + .012 * math.sin(3 * u), s * (1.05 + .35 * u), .003)[0] for u in np.linspace(0, 1, 9)], .0085, 6), D)
    P = [Vector(q) for q in d.loops[0]]
low_ = sorted(P, key=lambda q: q.z)[:int(len(P) * .45)]; low_.sort(key=lambda q: q.x)
for i in range(9): q = low_[int((i + .5) * len(low_) / 9)]; V, F = lathe([(.022 * (1 - u) + .002, u * .050) for u in np.linspace(0, 1, 6)], 10); d.add([(x, y * .5, z - .006) for x, y, z in V], F, B, at=Matrix.Translation(q) @ Matrix.Rotation(-.2, 4, 'X'), pin=q)
d.done()
d = dress('knight', .024, mat='shine', trim=C, grow=.034)
for s in (1, -1):
    p, n_, h_ = at_(d, -.32, s * 1.30)
    for k in range(3): V, F = ball((0, 0, 0), .125 - .012 * k, 14, (.62, 1, .80)); d.add([v for v in V], F, A, 'shine', Matrix.Translation(h_ + Vector((s * (.004 + .012 * k), 0, .035 - .052 * k))), pin=h_)
    d.add(*ball(h_ + Vector((s * .092, 0, .045)), .021, 9), C, 'gold', pin=h_)
p, n_, h_ = chest(d, .78); d.add(*slab(heart(.095), .020, .014), C, 'gold', facing(p, n_), pin=h_)
for y in (.02, .14): d.add(*tube(loop_at(d, y, .004), .013, 7, True), C, 'gold')
d.done()
d = dress('kimono', .024, extra=()); d.add(*tube(loop_at(d, -.02, .012), .034, 10, True), B); d.add(*tube(loop_at(d, -.02, .040), .010, 7, True), C); p, n_, h_ = at_(d, .0, 0); bow(d, p + n_ * .055, Vector((0, .8, 1)), 1.9, B, C, pin=h_); spread(d, lambda p, n_, h_, rs: flower(d, p, n_, rs.uniform(.75, 1.05), D, C, roll=rs.uniform(0, 6), pin=h_) if abs(p.y + .02) > .07 else None, 18, .13); d.done()
d = dress('poncho', .016, planes=(NECK, (Vector((0, .20, .8)), Vector((0, 1, 0))), (Vector((0, 0, .62)), Vector((0, 0, -1)))), grow=.040)
for L in d.loops[1:] if len(d.loops) > 1 else d.loops:
    P = [Vector(q) for q in L]; ln = 0; last = P[0]
    for q in P:
        if (q - last).length > .030: last = q; o_ = Vector((q.x, .0 if q.z < .66 else .5, -.6 if q.z < .66 else 0)); o_.normalize(); d.add(*tube([q - o_ * .016 + Vector((0, 0, .004)), q, q + o_ * .030 + Vector((0, 0, -.006)), q + o_ * .055 + Vector((0, 0, -.022))], .0105, 6), C if int(q.x * 40) % 2 else B, pin=q)
d.done()
d = dress('pajamas', .020)
P = [Vector(p) for p in d.loops[0]]; f = min(P, key=lambda q: q.y + abs(q.x) * 2)
for s in (1, -1): V, F = slab([(0, .02), (s * .10, .045), (s * .125, -.010), (s * .045, -.075)], .014, .008); d.add(V, F, B, at=facing(f + Vector((0, -.012, -.004)), Vector((0, -1, .25))), pin=f)
buttons(d, (.85, .76, .67), C, .019); p, n_, h_ = at_(d, -.18, -1.2); d.add(*slab([(-.045, .045), (.045, .045), (.045, -.035), (0, -.052), (-.045, -.035)], .014, .006), B, at=facing(p, n_), pin=h_); d.done()
