# writes every item of this group as one small file: real colors, bones by name, and a mark on cloth that carries the pattern
import struct, json
rig.animation_data.action = None
for b in rig.pose.bones: b.matrix_basis = Matrix.Identity(4)
vl.update(); KINDS = ['W_cloth', 'W_shine', 'W_gold', 'W_glow']; OUTD = 'C:/ModelLab/out/bin/'; os.makedirs(OUTD, exist_ok=True); own = json.load(open('C:/ModelLab/build/own.json')); manifest = {}
to_srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
LIMIT = {'hat': 10000, 'col': 9000, 'out': 12000, 'sho': 14000}
for o in [x for x in ITEMS if x.name in own or x.name in globals().get('META', {})]:
    n_ = sum(len(p.vertices) - 2 for p in o.data.polygons); top_ = LIMIT[o.name[:3]]
    if n_ > top_:  # too many triangles for a phone: thin out evenly
        o.modifiers.clear(); q_ = o.modifiers.new('thin', 'DECIMATE'); q_.ratio = top_ / n_; q_.use_collapse_triangulate = True
        for x in vl.objects: x.select_set(x is o)
        vl.objects.active = o; bpy.ops.object.modifier_apply(modifier='thin')
    m = o.data; m.calc_loop_triangles(); nl = len(m.loops); vi = np.empty(nl, int); m.loops.foreach_get('vertex_index', vi); col = np.empty(nl * 4, np.float32); m.attributes['Col'].data.foreach_get('color', col); col = col.reshape(-1, 4).astype(float)
    if o.name in own and o.name not in globals().get('META', {}):  # the first ninety are painted by zone: main, second, accent, detail
        name, pattern, *p4 = own[o.name]; pal = np.array([srgb(x) for x in p4]); z = np.c_[col[:, :3], 1 - col[:, :3].sum(1)].clip(0, 1); main = z[:, 0] > .5; col = np.c_[z @ pal, np.where(main, .5, 1)]; info = dict(name=name, rarity='common', pattern=pattern, b=p4[1], c=p4[2])
    else: info = META[o.name]
    P = np.array([v.co[:] for v in m.vertices]); P = np.c_[P[:, 0], P[:, 2], -P[:, 1]]; nr = np.empty(nl * 3, np.float32); m.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); nr = np.c_[nr[:, 0], nr[:, 2], -nr[:, 1]]
    c8 = np.c_[(to_srgb(col[:, :3]).clip(0, 1) * 255).round(), np.where(col[:, 3] < .75, 128, 255)].astype(np.uint8); n8 = (nr * 127).round().clip(-127, 127).astype(np.int8)
    keys = np.c_[vi, c8.astype(int), n8.astype(int) // 6]; _, first, inv = np.unique(keys, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); nv = len(first)
    if nv > 65535: print('TOO BIG', o.name)
    names_ = [g.name for g in o.vertex_groups]; used = {}; J = np.zeros((len(P), 4), np.uint8); W = np.zeros((len(P), 4))
    for v in m.vertices:
        g = sorted(((x.weight, names_[x.group]) for x in v.groups if x.weight > .004), reverse=True)[:4]; s = sum(x[0] for x in g) or 1
        for k, (w, nm) in enumerate(g): J[v.index, k] = used.setdefault(nm, len(used)); W[v.index, k] = w / s
    W8 = (W * 255).round().astype(int); W8[:, 0] += 255 - W8.sum(1)
    tris = np.array([t.loops[:] for t in m.loop_triangles]); mat = np.array([m.polygons[t.polygon_index].material_index for t in m.loop_triangles]); kinds = [KINDS.index(x.name) for x in m.materials]; km = np.array([kinds[i] for i in mat]); order = np.argsort(km, kind='stable'); tris, km = inv[tris[order]], km[order]
    # nearby triangles use nearby points, which packs much better
    seq = {}; [seq.setdefault(int(i), len(seq)) for i in tris.ravel()]; perm = np.empty(nv, int)
    for old, new_ in seq.items(): perm[new_] = old
    perm = perm[:len(seq)]; tris = np.vectorize(seq.get)(tris); src = first[perm]; V = P[vi[src]]; lo, size = V.min(0), np.maximum(V.max(0) - V.min(0), 1e-6); q = ((V - lo) / size * 65535).round().astype('<u2'); groups_ = [(k, int(np.flatnonzero(km == k)[0] * 3), int((km == k).sum() * 3)) for k in sorted(set(km))]
    with open(OUTD + o.name + '.bin', 'wb') as f:
        f.write(struct.pack('<4I', len(q), tris.size, len(groups_), len(used)) + struct.pack('<6f', *lo, *size)); [f.write(struct.pack('<3I', *g)) for g in groups_]; [f.write(n_.encode().ljust(12, b'\0')) for n_ in used]
        f.write(q.tobytes()); f.write(b'\0' * (-q.nbytes % 4)); f.write(n8[src].tobytes()); f.write(b'\0' * (-n8[src].nbytes % 4)); f.write(c8[src].tobytes()); f.write(J[vi[src]].tobytes()); f.write(W8[vi[src]].astype(np.uint8).tobytes()); f.write(tris.astype('<u2').tobytes())
    manifest[o.name] = info
json.dump(manifest, open(OUTD + f"_{ITEMS[0].name}_{os.environ.get('PART', '0/1').replace('/', 'of')}.json", 'w'), indent=0); print('PACKED', len(ITEMS))
