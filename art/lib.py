"""Shared helpers for building the game's models in Blender. Coordinates are the game's: x right, y up, z toward the camera."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

SCENE = "MarleyGame"

def fresh_scene():
    old = bpy.data.scenes.get(SCENE)
    if old:
        for o in list(old.collection.all_objects):
            bpy.data.objects.remove(o, do_unlink=True)
        scene = old
    else:
        scene = bpy.data.scenes.new(SCENE)
    bpy.context.window.scene = scene
    return scene

def V(x, y, z):
    return Vector((x, -z, y))

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)

def mat(name, color, rough=0.75, emit=0.0, metal=0.0):
    key = "MG_" + name
    m = bpy.data.materials.get(key) or bpy.data.materials.new(key)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = srgb(color)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Emission Color'].default_value = c
    b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = c
    return m

def link(mesh_or_bm, name, material, matrix=None, smooth=True):
    if isinstance(mesh_or_bm, bmesh.types.BMesh):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(mesh_or_bm, faces=mesh_or_bm.faces)
        mesh_or_bm.to_mesh(me)
        mesh_or_bm.free()
    else:
        me = mesh_or_bm
    o = bpy.data.objects.new(name, me)
    if material:
        me.materials.append(material)
    if matrix is not None:
        me.transform(matrix)
    for p in me.polygons:
        p.use_smooth = smooth
    bpy.context.scene.collection.objects.link(o)
    return o

def place(x, y, z, rx=0, ry=0, rz=0):
    """Game-space move and turn: ry turns around the up axis, rx tips forward, rz rolls."""
    turn = Euler((rx, -rz, ry), 'XYZ').to_matrix().to_4x4()
    return Matrix.Translation(V(x, y, z)) @ turn

def box(w, h, d, m, at, bevel=0.03, seg=2, taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * w * k, v.co.y * d * k, v.co.z * h))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, w * .45, h * .45, d * .45), segments=seg, profile=0.5, affect='EDGES')
    return link(bm, "box", m, at)

def ball(rx, ry, rz, m, at, seg=20, rings=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * rx, v.co.y * rz, v.co.z * ry))
    return link(bm, "ball", m, at)

def cyl(r1, r2, h, m, at, seg=16, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h)
    if bevel:
        rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return link(bm, "cyl", m, at)

def extrude(points, depth, m, at, bevel=0.0):
    """A flat shape in x/y, pushed out along z and centered on it."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, depth / 2, y)) for x, y in points]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)], vec=(0, -depth, 0))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return link(bm, "shape", m, at)

def lathe(profile, m, at, seg=32):
    bm = bmesh.new()
    rings = []
    for r, y in profile:
        if r < 1e-4:
            rings.append([bm.verts.new((0, 0, y))])
        else:
            rings.append([bm.verts.new((math.cos(a * math.tau / seg) * r, math.sin(a * math.tau / seg) * r, y)) for a in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], b[0], a[j]))
            else:
                bm.faces.new((a[i], b[i], b[j], a[j]))
    return link(bm, "lathe", m, at)

def tube(points, radii, m, at=None, seg=10, caps=True):
    """A smooth tube through game-space points."""
    pts = [V(*p) for p in points]
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(pts)
    bm = bmesh.new()
    up = Vector((0.13, 0.31, 0.94)).normalized()
    rings = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.cross(up)
        if a.length < 0.05:
            a = t.cross(Vector((1, 0, 0)))
        a.normalize()
        b = t.cross(a).normalized()
        rings.append([bm.verts.new(p + (a * math.cos(k * math.tau / seg) + b * math.sin(k * math.tau / seg)) * radii[i]) for k in range(seg)])
    for r, s in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((r[k], r[(k + 1) % seg], s[(k + 1) % seg], s[k]))
    if caps:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])
    return link(bm, "tube", m, at)

def spline(points, per=6):
    """Catmull-Rom points through the given ones."""
    out = []
    n = len(points)
    for i in range(n - 1):
        p = [points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, n - 1)]]
        for s in range(per):
            t = s / per
            out.append(tuple(0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3) for k in range(len(points[0]))))
    out.append(tuple(points[-1]))
    return out

def join(objs, name, pivot=(0, 0, 0)):
    """Joins objects into one with its origin at the pivot."""
    bm = bmesh.new()
    mats = []
    for o in objs:
        base = []
        for m in o.data.materials:
            if m not in mats:
                mats.append(m)
            base.append(mats.index(m))
        start = len(bm.faces)
        o.data.transform(o.matrix_basis)
        bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        for f in bm.faces[start:]:
            f.material_index = base[f.material_index] if base else 0
    me = bpy.data.meshes.new(name)
    bmesh.ops.translate(bm, verts=bm.verts, vec=-V(*pivot))
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    o = bpy.data.objects.new(name, me)
    o.location = V(*pivot)
    bpy.context.scene.collection.objects.link(o)
    return o

def soften(o, angle=40):
    me = o.data
    for p in me.polygons:
        p.use_smooth = True
    limit = math.radians(angle)
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > limit)
    bm.to_mesh(me)
    bm.free()

def shade(objs, rays=28, reach=1.1, floor=None, strength=0.75, blockers=None):
    """Stores soft contact shadows as vertex colors."""
    rng = random.Random(4)
    dirs = []
    while len(dirs) < rays:
        d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        if 0.05 < d.length < 1:
            dirs.append(d.normalized())
    verts, polys = [], []
    for o in list(objs) + list(blockers or []):
        base = len(verts)
        verts += [o.matrix_world @ v.co if o.matrix_world else v.co for v in o.data.vertices]
        polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    if floor is not None:
        b = len(verts)
        verts += [Vector((-30, -30, floor)), Vector((30, -30, floor)), Vector((30, 30, floor)), Vector((-30, 30, floor))]
        polys.append([b, b + 1, b + 2, b + 3])
    tree = BVHTree.FromPolygons(verts, polys)
    for o in objs:
        me = o.data
        light = []
        for v in me.vertices:
            n = (o.matrix_world.to_3x3() @ v.normal).normalized()
            p = o.matrix_world @ v.co + n * 0.012
            hit = total = 0.0
            for d in dirs:
                d = d if d.dot(n) > 0 else -d
                w = d.dot(n)
                total += w
                r = tree.ray_cast(p, d, reach)
                if r[0] is not None:
                    hit += w * (1 - r[3] / reach) ** 0.7
            light.append(1 - strength * hit / total)
        for a in list(me.color_attributes):
            me.color_attributes.remove(a)
        attr = me.color_attributes.new("Color", 'FLOAT_COLOR', 'POINT')
        for i, l in enumerate(light):
            attr.data[i].color = (l, l * (0.94 + 0.06 * l), l * (0.9 + 0.1 * l) + 0.02 * (1 - l), 1)

def export(names, path):
    bpy.ops.object.select_all(action='DESELECT')
    def pick(o):
        o.select_set(True)
        for c in o.children:
            pick(c)
    for n in names:
        pick(bpy.data.objects[n])
    bpy.context.view_layer.objects.active = bpy.data.objects[names[0]]
    want = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                export_animations=False, export_texcoords=False, export_cameras=False, export_lights=False,
                export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    known = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
    bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in known})

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)
