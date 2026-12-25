"""Renders a model preview for approval. Run after lib.py."""
def preview(path, names, size=(1400, 900), view=(0, 38), center=(0, 1, 0), width=8, background="#2b2a45", warm=1.0, key=(-6, 11, 8)):
    scene = bpy.context.scene
    for o in list(scene.collection.all_objects):
        if o.name.startswith("PV_"):
            bpy.data.objects.remove(o, do_unlink=True)
    keep = set()
    def add(o):
        keep.add(o.name)
        for c in o.children:
            add(c)
    for n in names:
        add(bpy.data.objects[n])
    for o in scene.collection.all_objects:
        o.hide_render = o.name not in keep
    cam = bpy.data.objects.new("PV_cam", bpy.data.cameras.new("PV_cam"))
    scene.collection.objects.link(cam)
    yaw, pitch = map(math.radians, view)
    c = V(*center)
    off = V(math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch))
    cam.location = c + off * 40
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = width
    cam.data.clip_end = 200
    scene.camera = cam
    def light(name, kind, energy, color, at, size=4):
        d = bpy.data.lights.new(name, kind)
        d.energy, d.color = energy, color
        if kind == 'AREA':
            d.size = size
        if kind == 'SUN':
            d.angle = 0.15
        o = bpy.data.objects.new(name, d)
        o.location = V(*at)
        o.rotation_euler = (c - o.location).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    light("PV_key", 'SUN', 3.2 * warm, (1, 0.86, 0.68), key)
    light("PV_fill", 'SUN', 1.0, (0.55, 0.65, 1), (9, 5, 6))
    light("PV_rim", 'SUN', 1.6, (0.6, 0.7, 1), (4, 7, -10))
    world = bpy.data.worlds.get("PV_world") or bpy.data.worlds.new("PV_world")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = srgb(background)
    bg.inputs[1].default_value = 1.0
    engine = None
    for e in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try:
            scene.render.engine = e
            engine = e
            break
        except TypeError:
            pass
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    print("rendered", engine, path)
