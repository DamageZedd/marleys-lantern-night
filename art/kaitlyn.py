"""Kaitlyn: a friendly cartoon at the table. Long wavy dark hair, gold hoops, black top, huge smile."""

def build_kaitlyn():
    skin = mat("Skin", "#f2bd9b", 0.62)
    blush = mat("Blush", "#eda78c", 0.7)
    hair = mat("Hair", "#4a2c20", 0.5)
    hair2 = mat("HairLight", "#6b4029", 0.5)
    top = mat("Top", "#26242e", 0.85)
    white = mat("EyeWhite", "#fffaf2", 0.3)
    brown = mat("IrisBrown", "#6a4128", 0.25)
    black = mat("Pupil", "#050509", 0.1)
    shine = mat("Shine", "#ffffff", 0.1, emit=1.0)
    brow = mat("Brow", "#38211a", 0.7)
    lips = mat("Lips", "#cf7f78", 0.5)
    mouth = mat("MouthInside", "#7a2733", 0.7)
    teeth = mat("Teeth", "#ffffff", 0.3)
    tongue = mat("Tongue", "#e8808a", 0.6)
    gold = mat("Gold", "#ffcf5c", 0.35, metal=0.2)

    # shoulders and a simple high-necked sleeveless top
    torso = blob([
        (0, 0.55, 0, 0.62, 0.75, 0.42, None),
        (0, 1.02, 0.0, 0.7, 0.42, 0.38, None),
        (-0.56, 1.16, 0, 0.2, 0.2, 0.22, None),
        (0.56, 1.16, 0, 0.2, 0.2, 0.22, None),
        (0, 1.32, -0.02, 0.36, 0.16, 0.26, None),
    ], top, "Torso", 0.05, 8, 2600)
    neck = blob([(0, 1.5, 0, 0.165, 0.34, 0.165, None), (0, 1.36, 0.02, 0.28, 0.12, 0.22, None)], skin, "NeckBlob", 0.03, 5, 700)
    body = join([torso, neck], "KBody")

    def arm(sx, name, elbow, hand):
        sh = (sx * 0.68, 1.13, 0.0)
        path = spline([sh, tuple((a + b) / 2 + c for a, b, c in zip(sh, elbow, (sx * 0.06, 0, 0))), elbow, tuple((a + b) / 2 for a, b in zip(elbow, hand)), hand], 6)
        n = len(path)
        radii = [0.15 - 0.062 * (i / (n - 1)) for i in range(n)]
        bits = [tube(path, radii, skin, None, 16), ball(0.158, 0.158, 0.158, skin, place(*sh), 18, 12)]
        d = Vector(hand) - Vector(path[-3])
        d.normalize()
        palm = tuple(Vector(hand) + d * 0.09)
        bits.append(ball(0.13, 0.075, 0.14, skin, place(*palm, 0, sx * -0.5), 16, 12))
        side = Vector((d.z, 0, -d.x))
        for k in range(4):
            root = Vector(palm) + side * (k - 1.5) * 0.058 + d * 0.07
            tip = root + d * (0.17 - 0.02 * abs(k - 1.4)) + Vector((0, -0.02, 0))
            bits.append(tube([tuple(root), tuple((root + tip) / 2 + Vector((0, 0.02, 0))), tuple(tip)], [0.036, 0.036, 0.03], skin, None, 10))
            bits.append(ball(0.031, 0.031, 0.031, skin, place(*tip), 10, 8))
        thumb = Vector(palm) - side * sx * -0.1
        tip = thumb + d * 0.09 + side * sx * 0.07 + Vector((0, 0.03, 0))
        bits.append(tube([tuple(thumb), tuple(tip)], [0.042, 0.034], skin, None, 10))
        bits.append(ball(0.036, 0.036, 0.036, skin, place(*tip), 10, 8))
        return join(bits, name, sh)
    arms = [arm(-1, "ArmL", (-0.85, 0.32, 0.55), (-0.2, 0.2, 0.98)), arm(1, "ArmR", (0.88, 0.34, 0.5), (0.3, 0.24, 1.02))]

    # head: a soft egg with round cheeks and a small chin
    H = (0, 2.28, 0.08)
    face = blob([
        (0, 2.42, 0.02, 0.6, 0.56, 0.54, None),
        (0, 2.14, 0.12, 0.49, 0.4, 0.44, None),
        (-0.25, 2.12, 0.25, 0.23, 0.2, 0.24, None),
        (0.25, 2.12, 0.25, 0.23, 0.2, 0.24, None),
        (0, 1.84, 0.25, 0.21, 0.13, 0.2, None),
    ], skin, "FaceBlob", 0.04, 8, 3400)
    front = BVHTree.FromPolygons([v.co.copy() for v in face.data.vertices], [list(p.vertices) for p in face.data.polygons])
    def surface(x, y, lift=0.0):
        r = front.ray_cast(V(x, y, 3), Vector((0, 1, 0)))
        return -r[0].y + lift
    head = [face]
    A = head.append
    A(blob([(0, 2.18, 0.56, 0.036, 0.1, 0.05, None), (0, 2.105, 0.605, 0.06, 0.048, 0.06, None), (-0.043, 2.09, 0.58, 0.034, 0.028, 0.036, None), (0.043, 2.09, 0.58, 0.034, 0.028, 0.036, None)], skin, "NoseBlob", 0.013, 4, 600))
    for sx in (-1, 1):
        A(ball(0.075, 0.12, 0.06, skin, place(sx * 0.58, 2.24, 0.02), 14, 10))
        hoop = [(sx * 0.62 + 0.0, 2.04 + 0.1 * math.cos(q * math.tau / 24), 0.06 + 0.1 * math.sin(q * math.tau / 24)) for q in range(25)]
        A(tube(hoop, 0.02, gold, None, 8))
    A(ball(0.01, 0.01, 0.01, gold, place(0.066, 2.098, 0.628), 8, 6))  # her nose stud
    head_o = join(head, "KHead", (0, 1.72, 0.0))

    extras = []
    for sx, side in ((-1, "L"), (1, "R")):
        c = (sx * 0.225, 2.35, 0)
        z = surface(c[0], c[1])
        yaw = sx * 0.3
        parts = [ball(0.142, 0.152, 0.05, white, place(c[0], c[1], z - 0.008, -0.06, yaw), 26, 18)]
        # lash line and lashes
        lash = [(c[0] + 0.148 * math.cos(q), c[1] + 0.15 * math.sin(q), surface(c[0] + 0.12 * math.cos(q), c[1] + 0.125 * math.sin(q), 0.03)) for q in [math.pi * (0.06 + 0.88 * i / 14) for i in range(15)]]
        parts.append(tube(lash, [0.008 + 0.014 * math.sin(math.pi * i / 14) for i in range(15)], black, None, 8))
        for k in range(3):
            q = math.pi * (0.1 + 0.1 * k) if sx > 0 else math.pi * (0.9 - 0.1 * k)
            a = (c[0] + 0.148 * math.cos(q), c[1] + 0.15 * math.sin(q), z + 0.0)
            parts.append(tube([a, (a[0] + sx * 0.035, a[1] + 0.022 + 0.01 * k, a[2] + 0.0)], [0.01, 0.002], black, None, 6))
        extras.append(join(parts, "KEye" + side, (c[0], c[1], z)))
        look = (c[0] + sx * -0.012, c[1] - 0.004, z + 0.042)
        p = [ball(0.1, 0.112, 0.026, brown, place(*look, -0.06, yaw), 24, 14),
             ball(0.06, 0.07, 0.018, black, place(look[0], look[1], look[2] + 0.015, -0.06, yaw), 20, 12),
             ball(0.027, 0.03, 0.012, shine, place(look[0] - 0.036, look[1] + 0.034, look[2] + 0.028), 12, 8),
             ball(0.012, 0.012, 0.008, shine, place(look[0] + 0.032, look[1] - 0.034, look[2] + 0.026), 10, 6)]
        extras.append(join(p, "KIris" + side, look))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context='VERTS')
        for v in bm.verts:
            v.co = Vector((v.co.x * 0.152, v.co.y * 0.088, v.co.z * 0.162))
        extras.append(join([link(bm, "lid", skin, place(c[0], c[1], z, -1.25, yaw))], "KLid" + side, (c[0], c[1], z)))
        arch = [(sx * (0.09 + 0.27 * t), 2.565 + 0.05 * math.sin(math.pi * (0.25 + 0.6 * t)) - 0.02 * t) for t in [i / 8 for i in range(9)]]
        b = tube([(x, y, surface(x, y, 0.012)) for x, y in arch], [0.017 + 0.01 * math.sin(math.pi * (0.15 + 0.6 * i / 8)) - 0.013 * (i / 8) for i in range(9)], brow, None, 8)
        extras.append(join([b], "KBrow" + side, (sx * 0.22, 2.58, surface(sx * 0.22, 2.57))))

    def curve_shape(points, m, lift):
        """A flat patch that hugs the face."""
        bm = bmesh.new()
        cx = sum(p[0] for p in points) / len(points)
        cy = sum(p[1] for p in points) / len(points)
        rings = []
        for k in (1, 0.66, 0.33):
            rings.append([bm.verts.new(V(cx + (x - cx) * k, cy + (y - cy) * k, surface(cx + (x - cx) * k, cy + (y - cy) * k, lift))) for x, y in points])
        mid = bm.verts.new(V(cx, cy, surface(cx, cy, lift)))
        n = len(points)
        for r, q in zip(rings, rings[1:]):
            for i in range(n):
                bm.faces.new((r[i], r[(i + 1) % n], q[(i + 1) % n], q[i]))
        for i in range(n):
            bm.faces.new((rings[-1][i], rings[-1][(i + 1) % n], mid))
        return link(bm, "patch", m)

    # the big smile
    blushes = []
    W = 0.235
    upper = [(-W + 2 * W * i / 16, 1.985 - 0.035 * math.sin(math.pi * i / 16)) for i in range(17)]
    lower = [(W - 2 * W * i / 16, 1.985 - 0.215 * math.sin(math.pi * i / 16) ** 0.75) for i in range(1, 16)]
    gum = [(-W * 0.9 + 1.8 * W * i / 12, 1.972 - 0.034 * math.sin(math.pi * i / 12)) for i in range(13)] + [(W * 0.78 - 1.56 * W * i / 12, 1.955 - 0.062 * math.sin(math.pi * (0.1 + 0.8 * i / 12))) for i in range(13)]
    tong = [(0.1 * math.cos(q * math.tau / 16), 1.812 + 0.036 * math.sin(q * math.tau / 16)) for q in range(16)]
    ring = [(x, y, surface(x, y, 0.016)) for x, y in upper + lower + upper[:1]]
    smile = [curve_shape(upper + lower, mouth, 0.008), curve_shape(gum, teeth, 0.017), curve_shape(tong, tongue, 0.014), tube(ring, 0.0125, lips, None, 8)]
    for sx in (-1, 1):
        cheek = [(sx * 0.335 + 0.115 * math.cos(q * math.tau / 24), 2.105 + 0.075 * math.sin(q * math.tau / 24)) for q in range(24)]
        blushes.append(curve_shape(cheek[::sx], blush, 0.004))
        smile.append(tube([(sx * (W + 0.005 + 0.02 * t), 1.965 + 0.06 * t, surface(sx * (W + 0.005), 1.97, 0.004)) for t in (0, 0.5, 1)], [0.011, 0.01, 0.004], blush, None, 6))
    extras.append(join(smile, "KSmile", (0, 1.93, surface(0, 1.93))))
    extras.append(join(blushes, "KBlush", (0, 2.1, 0.4)))
    # a worried little open mouth
    oval = [(0.1 * math.cos(q * math.tau / 24), 1.92 + 0.07 * math.sin(q * math.tau / 24) - 0.025 * abs(math.cos(q * math.tau / 24))) for q in range(24)]
    worry = [curve_shape(oval, mouth, 0.008), tube([(x, y, surface(x, y, 0.016)) for x, y in oval + oval[:1]], 0.018, lips, None, 8)]
    extras.append(join(worry, "KWorry", (0, 1.92, surface(0, 1.92))))

    # hair: a parted cap plus long wavy locks
    cap = blob([
        (-0.24, 2.56, -0.06, 0.47, 0.46, 0.55, None),
        (0.26, 2.54, -0.06, 0.45, 0.46, 0.55, None),
        (0, 2.3, -0.24, 0.66, 0.62, 0.46, None),
        (0, 1.85, -0.3, 0.6, 0.5, 0.34, None),
    ], hair, "HairCap", 0.045, 5, 2600)
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    # open the front so the face shows
    doomed = [v for v in bm.verts if -v.co.y > 0.06 and v.co.z < 2.96 - 0.5 * abs(v.co.x + 0.03) ** 1.3 and abs(v.co.x) < 0.66]
    bmesh.ops.delete(bm, geom=doomed, context='VERTS')
    bm.to_mesh(cap.data)
    bm.free()
    locks = [cap]
    rng = random.Random(11)
    def lock(start, end, r, wave, phase, m, bulge=(0, 0, 0)):
        pts = []
        n = 22
        for i in range(n):
            t = i / (n - 1)
            w = math.sin(t * math.pi * 2 * wave + phase) * 0.06 * min(1, max(0, t - 0.25) * 3)
            b = math.sin(t * math.pi)
            pts.append((start[0] + (end[0] - start[0]) * t + w + bulge[0] * b, start[1] + (end[1] - start[1]) * t + bulge[1] * b, start[2] + (end[2] - start[2]) * t + w * 0.6 + bulge[2] * b))
        radii = [r * (0.55 + 0.6 * math.sin(math.pi * min(1, 0.12 + t * 0.62))) * (1 if t < 0.72 else max(0.05, 1 - ((t - 0.72) / 0.28) ** 1.8)) for t in [i / (n - 1) for i in range(n)]]
        locks.append(tube(pts, radii, m, None, 9))
    for sx in (-1, 1):
        for k in range(15):
            a = k / 14
            ring = 0.5 + 0.12 * math.sin(a * 2.6) + 0.07 * (k % 2)
            lock((sx * (0.3 + 0.24 * math.sin(a * 2.0)), 2.66 - 0.1 * a, 0.3 - 0.66 * a),
                 (sx * (ring + 0.13) + rng.uniform(-.05, .05), 1.0 + 0.16 * math.sin(k * 2.1) + 0.12 * (k % 3), 0.42 - 0.86 * a),
                 0.088 + 0.014 * (k % 3), 2.0 + 0.15 * (k % 3), k * 0.9 + (0 if sx > 0 else 2), hair2 if k % 4 == 1 else hair, (sx * 0.2, 0, 0.03))
        # soft layers that sweep away from the parting and frame her face
        for k in range(5):
            f = k / 4
            lock((-0.04 + sx * 0.02, 2.955 - 0.03 * k, 0.3 - 0.13 * k), (sx * (0.6 + 0.05 * f), 1.72 - 0.12 * f, 0.4 - 0.2 * f),
                 0.125 + 0.012 * f, 0.85 + 0.1 * k, 0.3 + k * 0.5, hair2 if k == 1 else hair, (sx * (0.24 + 0.05 * f), 0.34, 0.2 - 0.06 * f))
    for k in range(11):
        x = -0.46 + 0.92 * k / 10
        lock((x * 0.8, 2.6, -0.44), (x * 1.2, 0.95 + 0.12 * math.sin(k * 1.9), -0.5 - 0.06 * (k % 2)), 0.115, 2.0, k * 1.1, hair2 if k % 4 == 2 else hair, (0, 0, -0.1))
    hair_o = join(locks, "KHair", (0, 1.72, 0.0))

    root = bpy.data.objects.get("Kaitlyn") or bpy.data.objects.new("Kaitlyn", None)
    if root.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(root)
    def child(o, parent):
        bpy.context.view_layer.update()
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    child(body, root)
    child(head_o, body)
    child(hair_o, head_o)
    for o in extras:
        child(o, head_o)
    for o in arms:
        child(o, body)
    bpy.context.view_layer.update()
    return root
