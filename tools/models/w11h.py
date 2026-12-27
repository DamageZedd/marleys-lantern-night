def on(V, F, p=(0, 0, 0), s=(1, 1, 1), rot=None):  # moves loose geometry
    m = Matrix.Translation(p) @ (rot.to_4x4() if rot is not None else Matrix.Identity(4)) @ Matrix.Diagonal((*s, 1)); return [m @ Vector(v) for v in V], F
R = lambda a, ax: Matrix.Rotation(a, 3, ax)
def fuzz(h, path, r, zone, seed=0, n=5, jit=.35, mat='cloth', at=None, pin=False):  # fluffy trim: overlapping tufts on a solid core
    h.add(*tube(path, r * .8, 7, True), zone, mat, at)
    for i, p in enumerate(path):
        q = random.Random(i + seed); c = Vector(p) + Vector([q.uniform(-jit, jit) * r for _ in range(3)]); h.add(*ball(c, r * q.uniform(.85, 1.1), n), zone, mat, at, pin=c if pin else None)
def pom(h, c, r, zone, at=None, seed=0, pin=None):
    c = Vector(c); h.add(*ball(c, r * .85, 8), zone, at=at, pin=pin)
    for i in range(34): z = 1 - 2 * (i + .5) / 34; a = i * 2.4; d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z)); h.add(*ball(c + d * r * .72, r * .40, 4), zone, at=at, pin=pin)
circ = lambda r, z, n=36, ry=None, w=0, k=6: [(r * math.cos(a), (ry or r) * math.sin(a), z + w * math.sin(k * a)) for a in np.linspace(0, 6.2832, n, endpoint=False)]
def flower(h, p, nrm, size, petal, heart, at=None, roll=0, k=5, pin=None):
    L = facing(Vector(p), Vector(nrm), size, roll); L = at @ L if at is not None else L
    for i in range(k): b = i / k * 6.283; h.add(*ball((.030 * math.sin(b), -.006, .030 * math.cos(b)), .025, 6, (1, .42, 1)), petal, at=L, pin=pin)
    h.add(*ball((0, -.014, 0), .017, 6), heart, at=L, pin=pin)
def bow(h, p, nrm, size, zone, knot, at=None, mat='cloth', pin=None):
    L = facing(Vector(p), Vector(nrm), size); L = at @ L if at is not None else L
    for s in (1, -1):
        V, F = ball((0, 0, 0), .06, 9); V = [(s * .062 + x, y * .42 - .006, z * (.48 + .62 * max(0, abs(s * .062 + x)) / .12)) for x, y, z in V]; h.add(V, F, zone, mat, L, pin=pin)
        V, F = ball((0, 0, 0), .045, 7); V = [(s * .040 + x * .62 + s * -.25 * (z), y * .30 + .004, -.062 + z * 1.0) for x, y, z in V]; h.add(V, F, zone, mat, L, pin=pin)
    h.add(*ball((0, -.014, 0), .026, 8, (1, .8, 1.1)), knot, mat, L, pin=pin)
def stitch(h, path, zone, at=None, r=.0035, every=2):  # small raised stitches along a seam
    for i in range(0, len(path) - 1, every): a, b = Vector(path[i]), Vector(path[i + 1]); h.add(*tube([a, (a + b) / 2, a + (b - a) * .92], r, 4), zone, at=at)

heart = lambda r, k=30: [(r * 16 * math.sin(t) ** 3 / 16, r * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16) for t in np.linspace(0, 6.283, k, endpoint=False)]

def bell(c, L, r, zone, pin, dark=D): c.add(*ball((0, 0, -r * .75), r, 12), zone, 'gold', L, pin=pin); c.add(*tube([(r * 1.0 * math.cos(a), r * 1.0 * math.sin(a), -r * .75) for a in np.linspace(0, 6.283, 24, endpoint=False)], r * .10, 6, True), zone, 'gold', L, pin=pin); c.add(*tube([(x, -math.sqrt(max(0, r * r * .985 - x * x - .2 * r * r)), -r * 1.20) for x in np.linspace(-r * .5, r * .5, 9)], r * .10, 6), dark, 'shine', L, pin=pin); c.add(*ball((0, -r * .62, -r * 1.5), r * .15, 6), dark, 'shine', L, pin=pin)
