# the attachment check, pictures, and one small file per item
DEF = {'hat': ('#e8557f', '#fff0da', '#ffc53a', '#33304a')}
def paint_preview(o):
    if o.name in globals().get('META', {}): return
    pal = [srgb(x) for x in ('#e8557f', '#fff0da', '#ffc53a', '#3a3350')]
    a = o.data.attributes['Col']; n = len(a.data); c = np.empty(n * 4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4); z = np.concatenate([c[:, :3], 1 - c[:, :3].sum(1, keepdims=True)], 1).clip(0, 1); keep = c.copy(); c[:, :3] = z @ np.array(pal); a.data.foreach_set('color', c.ravel().astype(np.float32)); return keep
def posed(name): act = bpy.data.actions['M_' + name]; rig.animation_data.action = act; rig.animation_data.action_slot = act.slots[0]; S.frame_set(1); vl.update(); return bpy.context.evaluated_depsgraph_get()
def evald(o, dg): e = o.evaluated_get(dg); m = e.to_mesh(); V = [v.co.copy() for v in m.vertices]; F = [tuple(p.vertices) for p in m.polygons]; e.to_mesh_clear(); return V, F
def within(tr_, p): h_, n_, _, _ = tr_.find_nearest(p); return h_ is not None and (p - h_).dot(n_) < 0
def check():
    bad = {}
    for ps in ('sit', 'walk1', 'leap', 'worried', 'sleep', 'swat'):
        dg = posed(ps); BV, BF = evald(body, dg); fur = BVHTree.FromPolygons(BV, [f for f, p in zip(BF, body.data.polygons) if p.material_index in FUR])
        for o in ITEMS:
            if o.name.startswith('hat') and ps != 'sit': continue  # hats are rigid
            V, F = evald(o, dg); par = list(range(len(V)))
            def root(i):
                while par[i] != i: par[i] = par[par[i]]; i = par[i]
                return i
            for f in F:
                a = root(f[0])
                for i in f[1:]: par[root(i)] = a
            pcs = {}
            for f in F: pcs.setdefault(root(f[0]), []).append(f)
            T = []
            for k, fs in pcs.items(): used = sorted({i for f in fs for i in f}); at = {i: j for j, i in enumerate(used)}; P = [V[i] for i in used]; T.append((BVHTree.FromPolygons(P, [tuple(at[i] for i in f) for f in fs]), P, Vector([min(p[a] for p in P) for a in range(3)]), Vector([max(p[a] for p in P) for a in range(3)])))
            n = len(T); seen = set(sorted(range(n), key=lambda i: -len(T[i][1]))[:4 if o.name.startswith('shoe') else 1]); todo = list(seen)
            while todo:
                i = todo.pop()
                for j in range(n):
                    if j in seen or any(T[i][2][a] > T[j][3][a] + .004 or T[j][2][a] > T[i][3][a] + .004 for a in range(3)): continue
                    small, big = (i, j) if len(T[i][1]) < len(T[j][1]) else (j, i)
                    if T[i][0].overlap(T[j][0]) or any(T[big][0].find_nearest(p, .0035)[0] for p in T[small][1][::2]) or all(within(T[big][0], p) for p in T[small][1][::3]): seen.add(j); todo.append(j)
            loose = [T[i][1][0] for i in range(n) if i not in seen]; touch = any(fur.find_nearest(p, .030)[0] for p in V[::3])
            if loose or not touch: bad.setdefault(o.name, []).append((ps, len(loose), 'of', n, [round(x, 2) for x in loose[0]] if loose else 'not on fur'))
    print('CHECK', 'all parts attached' if not bad else ''); [print('FLOAT', k, v[:3]) for k, v in bad.items()]; return bad
bad = check()
for o in ITEMS: print('tri', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), end=' | ')
print()
w = bpy.data.worlds.new('V'); w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.30, .28, .36, 1); b.inputs[1].default_value = .9; S.world = w
for d, e, c in (((-1, -1.2, 1.6), 3.4, (1, .93, .84)), ((1.5, .6, .8), 2.2, (.75, .82, 1)), ((-.4, 1.6, 1), 2.4, (.8, .85, 1))): l = bpy.data.lights.new('L', 'SUN'); l.energy = e; l.color = c; l.angle = .6; o = bpy.data.objects.new('L', l); S.collection.objects.link(o); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
cam = bpy.data.cameras.new('C'); cam.lens = 85; co = bpy.data.objects.new('C', cam); S.collection.objects.link(co); S.camera = co; S.render.resolution_x = S.render.resolution_y = 360; S.view_settings.view_transform = 'Standard'; S.render.image_settings.file_format = 'PNG'
OUT = 'C:/ModelLab/build/shots/w/'; only = os.environ.get('ONLY'); os.makedirs('C:/ModelLab/out/wear', exist_ok=True)
VIEWS = {'hat': (('sit', (-.45, -1, .22), 'head', 2.9),), 'out': (('sit', (-.6, -1, .28), (0, -.02, .72), 4.6), ('walk0', (-1, -.45, .45), (0, .05, .80), 5.0)), 'col': (('sit', (-.35, -1, .10), (0, -.30, 1.08), 3.0),), 'sho': (('stand', (-.55, -1, .55), (0, -.48, .11), 1.9), ('sit', (-.5, -1, .4), (0, -.2, .2), 2.6))}
if not os.environ.get('EXPORT'):
    for o in ITEMS:
        if only and not any(x in o.name for x in only.split(',')): continue
        paint_preview(o)
        for i, (ps, d, at, far) in enumerate(VIEWS[o.name[:3]]):
            posed(ps); at = rig.matrix_world @ rig.pose.bones['head'].tail + Vector((0, 0, .12)) if at == 'head' else Vector(at)
            for q in S.objects:
                if q.type == 'MESH': q.hide_render = q not in (o, body)
            d = Vector(d).normalized(); co.location = at + d * far; co.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); S.render.filepath = f'{OUT}{o.name}_{i}.png'; bpy.ops.render.render(write_still=True)
else:
    rig.animation_data.action = None
    for b in rig.pose.bones: b.matrix_basis = Matrix.Identity(4)
    for o in ITEMS:
        for q in S.objects: q.hide_set(False); q.select_set(q in (o, rig))
        vl.objects.active = rig; bpy.ops.export_scene.gltf(filepath=f'C:/ModelLab/out/wear/{o.name}.glb', export_format='GLB', use_selection=True, use_active_scene=True, export_animations=False, export_vertex_color='ACTIVE', export_yup=True, export_image_format='NONE', export_texcoords=False, export_meshopt_compression_enable=True)
print('DONE')
