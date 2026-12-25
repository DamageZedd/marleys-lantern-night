"""Models the village buildings in Blender and bakes them for the game.
Usage: blender --background --python houses.py -- name...   (writes C:/ModelLab/out/<name>.npz, _color.png, _normal.png)"""
import bpy, sys, math, random
import numpy as np
from mathutils import Matrix, Vector
OUT = 'C:/ModelLab/out/'
hexc = lambda h: tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5))
CREAM, BEAM, DARK, STONE, ROOF, ORANGE, SLATE = map(hexc, ('#ead9b8', '#7b4b2a', '#55331d', '#8d8781', '#8a5a3c', '#c0683a', '#5d7088'))
GLOW, GOLD, WHITE, LEAF, GLASS = map(hexc, ('#ffd36b', '#e0a83c', '#f7efe0', '#5f9a3c', '#a9d8c9'))

class Builder:
    def __init__(self, seed): self.v, self.f, self.c, self.r = [], [], [], random.Random(seed)
    def mesh(self, vs, fs, color, vary=.07):
        k = 1 + self.r.uniform(-vary, vary); n = len(self.v); self.v += [tuple(p) for p in vs]
        for q in fs: self.f.append([n + i for i in q]); self.c.append(tuple(min(1, x * k) for x in color))
    def box(self, at, size, color, rot=None, vary=.07, top=1.0):
        x, y, z = (s / 2 for s in size); M = Matrix.Translation(at) @ (rot.to_4x4() if rot else Matrix())
        p = [M @ Vector((sx * x * (top if sz > 0 else 1), sy * y * (top if sz > 0 else 1), sz * z)) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
        q = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
        self.mesh(p, [f[::-1] for f in q] if M.determinant() < 0 else q, color, vary)
    def tube(self, at, r0, r1, h, color, n=12, turn=0, rot=None, vary=.04):
        M = Matrix.Translation(at) @ (rot.to_4x4() if rot else Matrix())
        a = [turn + 2 * math.pi * i / n for i in range(n)]
        p = [M @ Vector((r0 * math.cos(t), r0 * math.sin(t), 0)) for t in a] + [M @ Vector((r1 * math.cos(t), r1 * math.sin(t), h)) for t in a]
        self.mesh(p, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], color, vary)
    def ball(self, at, r, color, vary=.1):
        n, m = 8, 5; p = [Vector(at) + r * Vector((math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n), math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n), math.cos(math.pi * j / m))) for j in range(m + 1) for i in range(n)]
        self.mesh(p, [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(m) for i in range(n)], color, vary)
    def slope(self, corner, along, up, color, rows=7, cols=9, thick=.05):
        """A roof side covered in overlapping tiles. `corner` is an end of the eave."""
        corner, along, up = map(Vector, (corner, along, up)); L, S = along.length, up.length; u, w = along / L, up / S; n = u.cross(w)
        if n.z < 0: n = -n
        base = Matrix((u, w, n)).transposed(); self.box(corner + along / 2 + up / 2 - n * thick / 2, (L, S, thick), DARK, base)
        tip = base @ Matrix.Rotation(-.07, 3, 'X')
        for r in range(rows):
            shift = (r % 2) * .5; count = cols + (r % 2)
            for c in range(count):
                a = max(0, (c - shift) / cols); b = min(1, (c + 1 - shift) / cols)
                self.box(corner + along * (a + b) / 2 + up * ((r + .5) / rows) + n * .025, ((b - a) * L - .012, S / rows * 1.3, .04), color, tip, .17)
    def gable(self, cx, cy, w, d, z, rise, color, wall=CREAM, axis='x', over=.12, rows=7, cols=9):
        """A pitched roof on a w by d block. The ridge runs along `axis`."""
        half, length = (d / 2, w) if axis == 'x' else (w / 2, d)
        P = (lambda a, b, h: Vector((cx + a, cy + b, h))) if axis == 'x' else (lambda a, b, h: Vector((cx - b, cy + a, h)))
        self.mesh([P(-length / 2, -half, z), P(-length / 2, half, z), P(-length / 2, 0, z + rise), P(length / 2, -half, z), P(length / 2, half, z), P(length / 2, 0, z + rise)], [(0, 2, 1), (3, 4, 5)], wall, 0)
        k = over / math.hypot(half, rise)
        for s in (-1, 1):
            eave = P(-length / 2 - over, s * half * (1 + k), z - rise * k); self.slope(eave, P(length / 2 + over, s * half * (1 + k), z - rise * k) - eave, P(-length / 2 - over, 0, z + rise + .03) - eave, color, rows, cols)
            for e in (-1, 1):  # boards along the end of the roof
                a, b = P(e * (length / 2 + over), s * half * (1 + k), z - rise * k), P(e * (length / 2 + over), 0, z + rise + .03); self.beam(a, b, .085, BEAM)
        a, b = P(-length / 2 - over, 0, z + rise + .06), P(length / 2 + over, 0, z + rise + .06); self.beam(a, b, .1, color)
    def beam(self, a, b, t, color):
        a, b = Vector(a), Vector(b); d = b - a; self.box((a + b) / 2, (t, t, d.length), color, d.to_track_quat('Z', 'Y').to_matrix(), .08)
    def wall(self, face, cx, cy, half):
        """Places parts on a wall by how far across, up and out they are."""
        n = {'S': (0, -1), 'E': (1, 0), 'N': (0, 1), 'W': (-1, 0)}[face]; u = (-n[1], n[0]); R = Matrix(((u[0], n[0], 0), (u[1], n[1], 0), (0, 0, 1)))
        def put(a, z, out, size, color, tilt=0, vary=.07): self.box((cx + u[0] * a + n[0] * (half + out), cy + u[1] * a + n[1] * (half + out), z), size, color, R @ Matrix.Rotation(tilt, 3, 'Y'), vary)
        return put
    def window(self, put, a, z, w=.3, h=.36, flowers=False):
        put(a, z, 0, (w + .1, .07, h + .1), BEAM); put(a, z, .02, (w, .05, h), GLOW, vary=0); put(a, z, .05, (.028, .02, h), BEAM); put(a, z, .05, (w, .02, .028), BEAM); put(a, z - h / 2 - .06, .05, (w + .18, .12, .05), BEAM)
        if flowers:
            put(a, z - h / 2 - .1, .1, (w + .12, .13, .1), ORANGE)
            for i in range(4): put(a - w / 2 + (i + .5) * w / 4, z - h / 2 - .02, .1 + .02 * (i % 2), (.085, .1, .1), [LEAF, hexc('#ff7f9d'), LEAF, hexc('#ffd25e')][i], .5 * i)
    def door(self, put, a, w=.34, h=.62, color=BEAM):
        put(a, .1 + h / 2, 0, (w + .12, .08, h + .1), DARK)
        for i in range(4): put(a + (i - 1.5) * w / 4, .1 + h / 2, .03, (w / 4 - .008, .05, h), color, vary=.14)
        put(a + w * .33, .1 + h * .48, .07, (.04, .04, .04), GOLD); put(a, .06, .12, (w + .22, .26, .12), STONE)
    def frame(self, put, half, z0, z1, braces=True):
        for s in (-1, 1): put(s * half, (z0 + z1) / 2, 0, (.1, .06, z1 - z0), BEAM)
        for z in (z0, z1): put(0, z, 0, (half * 2, .06, .09), BEAM)
        if braces:
            for s in (-1, 1): put(s * half * .78, z1 - (z1 - z0) * .28, -.005, (.065, .055, (z1 - z0) * .62), BEAM, s * .62)
    def stones(self, cx, cy, w, d, h=.16):
        for i in range(7):
            for y in (-1, 1): self.box((cx - w / 2 + (i + .5) * w / 7, cy + y * d / 2, h / 2), (w / 7 - .015, .1, h * self.r.uniform(.8, 1.1)), STONE, vary=.16)
            for x in (-1, 1): self.box((cx + x * w / 2, cy - d / 2 + (i + .5) * d / 7, h / 2), (.1, d / 7 - .015, h * self.r.uniform(.8, 1.1)), STONE, vary=.16)
    def chimney(self, x, y, z, h):
        for i in range(int(h / .1)): self.box((x, y, z + i * .1), (.24 + .012 * (i % 2), .24 + .012 * (i % 2), .092), STONE, vary=.15)
        self.box((x, y, z + int(h / .1) * .1), (.32, .32, .07), STONE)

def bakery(b):
    b.box((0, 0, .6), (1.56, 1.44, 1.2), CREAM, vary=0); b.stones(0, 0, 1.6, 1.48)
    S, E = b.wall('S', 0, 0, .72), b.wall('E', 0, 0, .78)
    b.frame(S, .76, .2, 1.17, False); b.frame(E, .7, .2, 1.17)
    b.gable(0, 0, 1.56, 1.44, 1.2, .72, ORANGE, rows=7, cols=9)
    S(-.24, .62, 0, (.86, .08, .56), BEAM); S(-.24, .62, .02, (.78, .06, .48), GLOW, vary=0)
    for i in (-1, 1): S(-.24 + i * .13, .62, .05, (.03, .02, .48), BEAM)
    for i in range(5): S(-.52 + i * .14, .46, .07, (.11, .1, .08), hexc('#d99a4e'), .3 * (i % 3), .15)   # loaves
    S(-.24, .37, .1, (.92, .2, .05), BEAM); b.door(S, .48)
    for i in range(9): S(-.62 + i * .155, 1.0, .17, (.155, .4, .035), hexc('#d8574a') if i % 2 == 0 else WHITE, vary=.02)
    for i in range(9): S(-.62 + i * .155, .95, .37, (.15, .03, .11), hexc('#d8574a') if i % 2 == 0 else WHITE, vary=.02)
    b.window(E, .05, .66, .4, .42, True); b.window(E, 0, 1.46, .24, .24)
    b.beam((.78, -.7, 1.12), (.78, -1.0, 1.12), .045, DARK); b.box((.78, -.9, .95), (.05, .24, .24), DARK); b.ball((.8, -.9, .95), .085, hexc('#e3a758')); b.chimney(-.48, .32, 1.4, .7)
    b.tube((.86, -.58, 0), .11, .13, .24, BEAM); b.ball((.86, -.58, .28), .12, hexc('#d99a4e'))

def flowers(b):
    b.box((-.3, .05, .56), (.98, 1.3, 1.12), CREAM, vary=0); b.stones(-.3, .05, 1.02, 1.34)
    S = b.wall('S', -.3, .05, .65); b.frame(S, .47, .2, 1.1, False); b.door(S, -.02, color=hexc('#4f8f86')); b.gable(-.3, .05, .98, 1.3, 1.12, .68, SLATE, axis='y', rows=6, cols=8); b.window(S, 0, 1.36, .24, .22)
    # a glass room on the side
    b.box((.52, .05, .1), (.7, 1.2, .2), STONE)
    for y in (-.55, -.18, .28, .65): b.box((.86, y, .5), (.05, .05, .7), WHITE)
    for y in (-.55, .65): b.box((.52, y, .5), (.05, .05, .7), WHITE)
    for z in (.2, .85): b.box((.86, .05, z), (.06, 1.25, .05), WHITE); b.box((.52, -.55, z), (.7, .06, .05), WHITE)
    b.box((.84, .05, .52), (.02, 1.18, .64), GLASS, vary=0); b.box((.52, -.54, .52), (.66, .02, .64), GLASS, vary=0)
    r = Matrix.Rotation(.62, 3, 'Y'); b.box((.53, .05, 1.05), (.82, 1.26, .03), GLASS, r, 0)
    for y in (-.57, -.18, .28, .67): b.box((.53, y, 1.07), (.84, .05, .05), WHITE, r)
    for y in (-.55, .65): b.mesh([(.19, y, .85), (.87, y, .85), (.19, y, 1.3)], [(0, 1, 2), (2, 1, 0)], GLASS, 0)
    cols = [hexc(h) for h in ('#ff7f9d', '#ffd25e', '#c893ff', '#ffffff', '#ff9a5a')]
    for i in range(13):
        x, y = (-.84 + i * .15, -.78) if i < 7 else (1.0, -.45 + (i - 7) * .22)
        if 3 <= i <= 6 and abs(x + .32) < .3: continue
        b.tube((x, y, 0), .06, .08, .14, ORANGE, 8); b.ball((x, y, .2), .085, LEAF)
        for k in range(3): b.ball((x + .05 * math.cos(k * 2.1), y + .05 * math.sin(k * 2.1), .27), .038, cols[(i + k) % 5])
    for i in range(6): b.ball((.66, -.42 + i * .2, .36), .11, LEAF)
    b.chimney(-.55, .45, 1.35, .55)

def inn(b):
    b.box((0, 0, .5), (1.5, 1.4, 1.0), hexc('#b9aa98'), vary=0); b.stones(0, 0, 1.54, 1.44, .2)
    b.box((0, 0, 1.33), (1.68, 1.58, .68), CREAM, vary=0)
    S, E, S2, E2 = b.wall('S', 0, 0, .7), b.wall('E', 0, 0, .75), b.wall('S', 0, 0, .79), b.wall('E', 0, 0, .84)
    for r in range(4):
        for i in range(8): S(-.66 + i * .19 + (r % 2) * .05, .28 + r * .2, .0, (.17, .05, .17), STONE, vary=.14); E(-.62 + i * .175 + (r % 2) * .04, .28 + r * .2, .0, (.155, .05, .17), STONE, vary=.14)
    b.frame(S2, .81, 1.02, 1.65); b.frame(E2, .76, 1.02, 1.65)
    for i in range(6): S2(-.7 + i * .28, .96, -.04, (.09, .16, .09), DARK); E2(-.65 + i * .26, .96, -.04, (.09, .16, .09), DARK)
    b.door(S, .0, .42, .68, hexc('#a5473a')); b.window(S, -.48, .62); b.window(S, .48, .62); b.window(E, -.34, .62); b.window(E, .34, .62)
    for a in (-.3, .3): b.window(S2, a, 1.34, .3, .34, True); b.window(E2, a, 1.34, .28, .34)
    b.gable(0, 0, 1.68, 1.58, 1.67, .62, ROOF, rows=6, cols=10); b.window(E2, 0, 1.86, .2, .18); b.chimney(.45, .4, 1.8, .6)
    b.beam((.84, -.8, 1.02), (.84, -1.12, 1.02), .05, DARK); b.box((.84, -1.02, .82), (.04, .26, .26), GOLD); b.box((.865, -1.02, .82), (.03, .1, .14), WHITE)

def clock(b):
    b.box((-.05, .28, .55), (1.5, .98, 1.1), CREAM, vary=0); b.stones(-.05, .28, 1.54, 1.02); b.gable(-.05, .28, 1.5, .98, 1.1, .55, SLATE, rows=5, cols=9)
    E = b.wall('E', -.05, .28, .75); b.frame(E, .47, .2, 1.07); b.window(E, 0, .62, .32, .4)
    S0 = b.wall('S', -.05, .28, .49); b.window(S0, .56, .6, .24, .4); b.window(S0, -.6, .6, .2, .4)
    b.box((-.05, -.34, 1.15), (.78, .78, 2.3), hexc('#c9bba6'), vary=0); b.stones(-.05, -.34, .82, .82, .22)
    S, T = b.wall('S', -.05, -.34, .39), b.wall('E', -.05, -.34, .39)
    for put in (S, T):
        for r in range(10):
            for s in (-1, 1): put(s * (.33 - .03 * (r % 2)), .32 + r * .2, 0, (.16 + .06 * (r % 2), .05, .17), STONE, vary=.14)
        put(0, 1.44, .0, (.9, .1, .07), BEAM); put(0, 2.28, .0, (.92, .12, .1), BEAM)
    for face in ('S', 'E'):
        n = Vector((0, -1, 0)) if face == 'S' else Vector((1, 0, 0)); c = Vector((-.05, -.34, 1.86)) + n * .39; R = n.to_track_quat('Z', 'Y').to_matrix()
        b.tube(c, .31, .31, .06, GOLD, 20, rot=R); b.tube(c + n * .03, .265, .265, .05, hexc('#fff3cf'), 20, rot=R)
        put = S if face == 'S' else T
        for k in range(12): put(.215 * math.sin(k * math.pi / 6), 1.86 + .215 * math.cos(k * math.pi / 6), .085, (.024, .02, .05), DARK, k * math.pi / 6)
        put(.05, 1.89, .095, (.035, .02, .15), DARK, .95); put(-.03, 1.94, .1, (.028, .02, .2), DARK, -.35)
    b.door(S, 0, .34, .62, hexc('#4a6f94')); b.window(T, 0, .75, .2, .36); b.window(S, 0, 1.18, .18, .26); b.window(T, 0, 1.2, .16, .24)
    for k in range(4):  # spire, four tiled sides
        a = [Vector((-.05, -.34, 2.33)) + Matrix.Rotation(k * math.pi / 2, 3, 'Z') @ Vector(p) for p in ((-.52, -.52, 0), (.52, -.52, 0), (0, 0, 1.0))]
        b.mesh(a, [(0, 1, 2)], DARK, 0); mid = (a[0] + a[1]) / 2; up = a[2] - mid; u = (a[1] - a[0]) / 1.04; n = u.cross(up).normalized(); R = Matrix((u, up.normalized(), n)).transposed()
        for r in range(8):
            t = (r + .5) / 8; wide = 1.04 * (1 - r / 8); m = max(1, round(7 * (1 - r / 8)))
            for c in range(m): b.box(mid + up * t + u * ((c + .5) / m - .5) * wide + n * .02, (wide / m - .012, up.length / 8 * 1.25, .035), SLATE, R @ Matrix.Rotation(-.07, 3, 'X'), .16)
    b.tube((-.05, -.34, 3.28), .035, .02, .22, GOLD, 8); b.ball((-.05, -.34, 3.34), .06, GOLD)

def windmill(b):
    n = 8; t0 = math.pi / 8; R0, R1, H = .82, .52, 2.0
    b.tube((0, 0, 0), .88, .86, .2, STONE, n, t0); b.tube((0, 0, .15), R0, R1, H, CREAM, n, t0, vary=0)
    for k in range(n):
        a = t0 + k * math.pi / 4; b.beam((R0 * math.cos(a), R0 * math.sin(a), .18), (R1 * math.cos(a), R1 * math.sin(a), .15 + H), .075, BEAM)
        for z in (.75, 1.45, 2.12):
            r = R0 + (R1 - R0) * (z - .15) / H; a2 = a + math.pi / 4; b.beam((r * math.cos(a), r * math.sin(a), z), (r * math.cos(a2), r * math.sin(a2), z), .07, BEAM)
    for k in range(12):
        a = 2 * math.pi * k / 12
        for r in range(6):
            q, z = .66 * (1 - (r + .4) / 7), 2.18 + .72 * (r + .5) / 6.5; b.box((q * math.cos(a + .13 * (r % 2)), q * math.sin(a + .13 * (r % 2)), z), (.045, 2 * math.pi * q / 12 * .97 + .01, .17), ROOF, Matrix.Rotation(a + .13 * (r % 2), 3, 'Z') @ Matrix.Rotation(-.78, 3, 'Y'), .16)
    b.tube((0, 0, 2.14), .66, .04, .72, DARK, 12); b.ball((0, 0, 2.93), .07, GOLD)
    S, E = b.wall('S', 0, 0, .745), b.wall('E', 0, 0, .7); b.door(S, 0, .34, .6, hexc('#4a6f94')); b.window(E, 0, .55, .28, .3, True); b.window(b.wall('E', 0, 0, .545), 0, 1.6, .2, .24); b.window(b.wall('S', 0, 0, .575), 0, 1.36, .2, .22)
    b.beam((0, -.3, 2.3), (0, -.82, 2.3), .11, DARK)
    b.box((.62, -.72, .1), (.26, .2, .2), hexc('#d9bd86'), Matrix.Rotation(.3, 3, 'Z')); b.box((.78, -.5, .1), (.24, .2, .2), hexc('#d9bd86'), Matrix.Rotation(-.2, 3, 'Z'))

def sails(b):
    # The hub is the origin. The game turns this around the axis that points at the viewer.
    b.tube((0, .06, 0), .1, .08, .16, BEAM, 10, rot=Matrix.Rotation(math.pi / 2, 3, 'X'))
    for k in range(4):
        R = Matrix.Rotation(k * math.pi / 2, 3, 'Y'); put = lambda x, y, z, s, c, v=.07: b.box(R @ Vector((x, y, z)), s, c, R, v)
        put(0, 0, .53, (.055, .045, 1.06), BEAM); put(.15, -.005, .64, (.25, .018, .74), WHITE, .03)
        for i in range(6): put(.14, -.02, .28 + i * .145, (.28, .02, .022), BEAM)
        put(.28, -.02, .64, (.025, .025, .76), BEAM)

SEEDS = dict(bakery=3, flowers=5, inn=7, clock=9, windmill=11, sails=13); SIZE = dict(sails=256)
for name in sys.argv[sys.argv.index('--') + 1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); b = Builder(SEEDS[name]); globals()[name](b)
    me = bpy.data.meshes.new(name); me.from_pydata(b.v, [], b.f); ob = bpy.data.objects.new(name, me); s = bpy.context.scene; s.collection.objects.link(ob)
    layer = me.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); i = 0
    for p, c in zip(me.polygons, b.c):
        for _ in p.loop_indices: layer.data[i].color = (*c, 1); i += 1
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    if name not in ('inn',): pass
    bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.002); bpy.ops.object.mode_set(mode='OBJECT')
    size = SIZE.get(name, 1024); m = bpy.data.materials.new('m'); me.materials.append(m); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links
    bs = next(x for x in N if x.type == 'BSDF_PRINCIPLED'); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'Col'
    co = N.new('ShaderNodeTexCoord'); no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9; no.inputs['Detail'].default_value = 5; L.new(co.outputs['Object'], no.inputs['Vector'])
    ra = N.new('ShaderNodeMapRange'); ra.inputs['To Min'].default_value = .72; ra.inputs['To Max'].default_value = 1.28; L.new(no.outputs[0], ra.inputs['Value'])
    mu = N.new('ShaderNodeVectorMath'); mu.operation = 'SCALE'; L.new(at.outputs['Color'], mu.inputs[0]); L.new(ra.outputs[0], mu.inputs['Scale']); L.new(mu.outputs[0], bs.inputs['Base Color'])
    be = N.new('ShaderNodeBevel'); be.samples = 8; be.inputs['Radius'].default_value = .018; bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .18; bu.inputs['Distance'].default_value = .02
    L.new(no.outputs[0], bu.inputs['Height']); L.new(be.outputs[0], bu.inputs['Normal']); L.new(bu.outputs[0], bs.inputs['Normal'])
    s.render.engine = 'CYCLES'; s.cycles.samples = 14; s.render.bake.margin = 6; w = bpy.data.worlds.new('w'); s.world = w; s.world.light_settings.distance = .5
    got = {}
    for kind in ('DIFFUSE', 'AO', 'NORMAL'):
        im = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t = N.new('ShaderNodeTexImage'); t.image = im; N.active = t
        k = dict(type=kind)
        if kind == 'DIFFUSE': k['pass_filter'] = {'COLOR'}
        if kind == 'NORMAL': k.update(normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Z', normal_b='NEG_Y')
        bpy.ops.object.bake(**k); px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); got[kind] = px.reshape(size, size, 4)[::-1, :, :3].copy()
    col = got['DIFFUSE'].clip(0, 1) * (.38 + .62 * got['AO'].clip(0, 1) ** 1.2); col = col ** (1 / 2.2)
    me.calc_loop_triangles(); vs = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3)
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]
    lv = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', lv); fn = np.repeat(np.array([p.normal for p in me.polygons], np.float32), 3, 0)
    G = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    raw = np.hstack([G(vs)[lv], G(fn), uv]).round(5); one, inv = np.unique(raw, axis=0, return_inverse=True)
    np.savez_compressed(OUT + name + '.npz', v=one[:, :3].astype(np.float32), n=one[:, 3:6].astype(np.float32), uv=one[:, 6:].astype(np.float32), f=inv.reshape(-1, 3).astype(np.uint32))
    for kind, a in (('color', col), ('normal', got['NORMAL'])):
        im = bpy.data.images.new(name + kind, size, size); im.colorspace_settings.name = 'Non-Color'; px = np.ones((size, size, 4), np.float32); px[..., :3] = a[::-1].clip(0, 1); im.pixels.foreach_set(px.ravel()); im.filepath_raw = OUT + name + '_' + kind + '.png'; im.file_format = 'PNG'; im.save()
    print('READY', name, len(me.polygons), 'faces', len(one), 'points', G(vs).min(0).round(2), G(vs).max(0).round(2), flush=True)
