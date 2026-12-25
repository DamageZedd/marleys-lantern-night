"""Marley: sleek, black, tall wide-set ears, big yellow-green eyes, permanently startled."""

def blob(balls, m, name, voxel=0.045, smooth=8, target=5000):
    """Melts overlapping ellipsoids into one smooth shape."""
    parts = [ball(rx, ry, rz, m, place(x, y, z, *(turn or (0, 0, 0))), 28, 18) for (x, y, z, rx, ry, rz, turn) in balls]
    o = join(parts, name)
    bpy.context.view_layer.objects.active = o
    r = o.modifiers.new("r", 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
    s = o.modifiers.new("s", 'SMOOTH'); s.factor = 0.6; s.iterations = smooth
    dg = bpy.context.evaluated_depsgraph_get()
    count = sum(len(p.vertices) - 2 for p in o.evaluated_get(dg).data.polygons)
    d = o.modifiers.new("d", 'DECIMATE'); d.ratio = min(1, target / max(1, count))
    dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = me
    for p in me.polygons:
        p.use_smooth = True
    return o

def build_marley():
    fur = mat("Fur", "#201e2a", 0.82)
    inner = mat("EarInner", "#9a6470", 0.8)
    iris = mat("Iris", "#cfe04a", 0.15, emit=0.35)
    amber = mat("Amber", "#e0a030", 0.2, emit=0.25)
    pupil = mat("Pupil", "#050509", 0.1)
    shine = mat("Shine", "#ffffff", 0.1, emit=1.0)
    nose = mat("Nose", "#4a3a48", 0.35)
    lip = mat("Lip", "#c98489", 0.6)
    whisk = mat("Whisker", "#8d8a9c", 0.6)

    body = blob([
        (0, 0.62, -0.18, 0.56, 0.56, 0.62, None),      # hips
        (0, 1.05, 0.06, 0.43, 0.6, 0.44, (0.18, 0, 0)),  # chest
        (0, 1.5, 0.12, 0.29, 0.42, 0.29, None),        # long neck
        (-0.42, 0.42, 0.0, 0.25, 0.4, 0.46, None),     # thighs
        (0.42, 0.42, 0.0, 0.25, 0.4, 0.46, None),
        (-0.44, 0.1, 0.36, 0.15, 0.1, 0.26, None),     # back feet
        (0.44, 0.1, 0.36, 0.15, 0.1, 0.26, None),
    ], fur, "Body", 0.05, 10, 3600)

    head_parts = [blob([
        (0, 2.2, 0.13, 0.5, 0.42, 0.44, None),
        (-0.2, 2.02, 0.24, 0.31, 0.25, 0.3, None),
        (0.2, 2.02, 0.24, 0.31, 0.25, 0.3, None),
        (-0.085, 1.94, 0.53, 0.13, 0.105, 0.14, None),
        (0.085, 1.94, 0.53, 0.13, 0.105, 0.14, None),
        (0, 2.05, 0.52, 0.1, 0.16, 0.13, None),
        (0, 1.83, 0.46, 0.13, 0.085, 0.13, None),
    ], fur, "HeadBlob", 0.035, 6, 3600)]
    head_parts.append(ball(0.062, 0.042, 0.04, nose, place(0, 2.005, 0.665), 14, 10))
    for sx in (-1, 1):
        # a small worried-looking mouth
        head_parts.append(tube([(0, 1.955, 0.672), (sx * 0.03, 1.915, 0.665), (sx * 0.1, 1.905, 0.635)], [0.008, 0.009, 0.005], nose, None, 6))
        for k, (dy, dz) in enumerate(((0.05, 0.0), (0.0, 0.02), (-0.05, 0.0))):
            y = 1.955 + dy * 0.5
            head_parts.append(tube([(sx * 0.13, y, 0.6), (sx * 0.42, y + dy * 1.2, 0.62 + dz), (sx * 0.78, y + dy * 2.4 - 0.05, 0.5)], [0.007, 0.006, 0.002], whisk, None, 5))
    head_parts.append(ball(0.045, 0.022, 0.03, lip, place(0.02, 1.868, 0.555), 10, 8))
    head = join(head_parts, "Head", (0, 1.78, 0.12))

    def loft(rings, m, at):
        bm = bmesh.new()
        n = 24
        loops = [[bm.verts.new((math.cos(k * math.tau / n) * rx, -(math.sin(k * math.tau / n) * rz + zo), y)) for k in range(n)] for y, rx, rz, zo in rings]
        for r, q in zip(loops, loops[1:]):
            for k in range(n):
                bm.faces.new((r[k], r[(k + 1) % n], q[(k + 1) % n], q[k]))
        bm.faces.new(loops[-1])
        bm.faces.new(loops[0][::-1])
        return link(bm, "loft", m, at)

    def ear(sx, name):
        n = 12
        prof = lambda t: (1 - t) ** 0.72 * (1 + 0.25 * t) * min(1, 0.62 + 2.2 * t)
        at = place(sx * 0.285, 2.35, 0.06, -0.08, sx * 0.3, -sx * 0.3)
        outer = loft([(0.62 * t, 0.235 * prof(t) + 0.012, 0.1 * prof(t) + 0.012, 0) for t in [i / n for i in range(n + 1)]], fur, at)
        pink = loft([(0.07 + 0.44 * t, 0.158 * prof(t) + 0.004, 0.05 * prof(t) + 0.004, 0.062 * prof(t) + 0.012) for t in [i / n for i in range(n + 1)]], inner, at)
        return join([outer, pink], name, (sx * 0.3, 2.42, 0.06))
    ears = [ear(-1, "EarL"), ear(1, "EarR")]

    eyes = []
    for sx, side in ((-1, "L"), (1, "R")):
        c = (sx * 0.235, 2.2, 0.465)
        yaw = sx * 0.3
        R = 0.178
        eye = ball(R, 0.115, R, iris, place(0, 0, 0, math.pi / 2), 36, 24)
        eye.data.materials.append(amber)
        for f in eye.data.polygons:
            q = f.center
            f.material_index = 1 if math.hypot(q.x, q.z) > R * 0.88 else 0
        eye.data.transform(place(*c, 0, yaw))
        eyes.append(join([eye], "Eye" + side, c))
        px = c[0] + math.sin(yaw) * 0.062 - sx * 0.012
        pz = c[2] + 0.062
        slit = ball(0.066, 0.115, 0.06, pupil, place(px, c[1], pz, 0, yaw), 18, 14)
        dot = ball(0.034, 0.034, 0.018, shine, place(px - 0.05, c[1] + 0.066, pz + 0.054, 0, yaw), 12, 8)
        eyes.append(join([slit, dot], "Pupil" + side, (px, c[1], pz)))
        # an eyelid that swings down to blink; it rests hidden inside the head
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context='VERTS')
        for v in bm.verts:
            v.co = Vector((v.co.x * 0.192, v.co.y * 0.135, v.co.z * 0.192))
        lid = link(bm, "lid", fur, place(*c, -1.45, yaw))
        eyes.append(join([lid], "Lid" + side, c))

    paws = []
    for sx, side in ((-1, "L"), (1, "R")):
        leg = blob([
            (sx * 0.19, 0.95, 0.28, 0.15, 0.24, 0.16, None),
            (sx * 0.185, 0.6, 0.36, 0.115, 0.34, 0.12, None),
            (sx * 0.185, 0.3, 0.38, 0.1, 0.26, 0.105, None),
            (sx * 0.19, 0.09, 0.45, 0.13, 0.095, 0.17, None),
        ], fur, "PawBlob", 0.03, 5, 1300)
        toes = [tube([(sx * 0.19 + dx, 0.13, 0.595), (sx * 0.19 + dx, 0.055, 0.61)], 0.006, mat("ToeLine", "#0b0a10", 0.8), None, 5) for dx in (-0.04, 0.04)]
        paws.append(join([leg] + toes, "Paw" + side, (sx * 0.19, 1.05, 0.25)))

    # the tail curls out to the side and up, so fireflies can sit on it
    path = spline([(0.25, 0.16, -0.62), (0.75, 0.13, -0.6), (1.15, 0.3, -0.35), (1.3, 0.75, -0.22), (1.2, 1.2, -0.2), (0.98, 1.5, -0.2), (0.88, 1.72, -0.2)], 5)
    cuts = [0, 6, 12, 18, 24, 30]
    tail = []
    for i in range(5):
        seg = path[cuts[i]:cuts[i + 1] + 1]
        r = [0.115 - 0.0012 * (cuts[i] + k) for k in range(len(seg))]
        caps = [ball(q * 0.985, q * 0.985, q * 0.985, fur, place(*at), 16, 12) for q, at in ((r[0], seg[0]), (r[-1], seg[-1]))]
        tail.append(join([tube(seg, r, fur, None, 16, False)] + caps, f"Tail{i + 1}", seg[0]))

    root = bpy.data.objects.get("Marley") or bpy.data.objects.new("Marley", None)
    if root.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(root)
    def child(o, parent):
        bpy.context.view_layer.update()
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    child(body, root)
    child(head, body)
    for o in ears + eyes:
        child(o, head)
    for o in paws:
        child(o, body)
    child(tail[0], body)
    for a, b in zip(tail, tail[1:]):
        child(b, a)
    bpy.context.view_layer.update()
    return root
