"""Paints reference pictures onto a sculpted mesh and writes a phone-sized .glb.
Usage: tex.py config.json   (see jobs in tex_jobs/)"""
import sys, json, time, numpy as np, trimesh, pymeshlab, xatlas
from PIL import Image, ImageFilter
from scipy.spatial import cKDTree
from scipy import ndimage
job = json.load(open(sys.argv[1])); t0 = time.time()
IN, OUT = 'C:/ModelLab/in/', 'C:/ModelLab/out/'
hi = trimesh.load(OUT + job['mesh'], process=False)
if hi.volume < 0: hi.invert()
for ax, lo, up in job.get('crop', []):  # keep only faces between two heights along an axis
    c = hi.triangles_center[:, ax]; hi.update_faces((c >= lo) & (c <= up))
if job.get('crop'):
    lab = trimesh.graph.connected_component_labels(hi.face_adjacency, len(hi.faces)); cnt = np.bincount(lab)
    hi.update_faces(cnt[lab] > cnt.max() * job.get('crumb', 0.02))
hi.remove_unreferenced_vertices()
ms = pymeshlab.MeshSet(); ms.add_mesh(pymeshlab.Mesh(hi.vertices, hi.faces))
ms.meshing_merge_close_vertices()
if job.get('smooth'): ms.apply_coord_taubin_smoothing(stepsmoothnum=job['smooth'])
ms.meshing_decimation_quadric_edge_collapse(targetfacenum=job['faces'], preservenormal=True, preservetopology=True, qualitythr=0.4)
ms.meshing_remove_unreferenced_vertices(); cm = ms.current_mesh()
lo = trimesh.Trimesh(cm.vertex_matrix(), cm.face_matrix(), process=False)
print('faces', len(hi.faces), '->', len(lo.faces), round(time.time() - t0), 's', flush=True)

def rot(yaw, pitch):
    c, s, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    return np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
rng = np.random.default_rng(0)
cloud = trimesh.sample.sample_surface(lo, 60000, seed=1)[0]
def silhouette(p, box, n=128):
    """The outline of points, squeezed into a target box so only shape matters."""
    a, b = p[:, :2].min(0), p[:, :2].max(0); s = max((b - a) / (box[1] - box[0]))
    q = (p[:, :2] - (a + b) / 2) / s; q[:, 1] *= -1; q = q + (box[0] + box[1]) / 2
    ij = (q * n).astype(int).clip(0, n - 1); m = np.zeros((n, n), bool); m[ij[:, 1], ij[:, 0]] = True
    return ndimage.binary_closing(m, iterations=2), s, (a + b) / 2
def fit(view):
    im = Image.open(IN + view['image'] + '.png').convert('RGB'); a = np.asarray(im).astype(np.float32) / 255
    try: mask = np.asarray(Image.open(IN + view['image'] + '_mask.png').convert('L').resize(im.size)) > 128
    except FileNotFoundError: mask = ndimage.binary_opening(~((a.min(2) > 0.93)), iterations=2)
    mask = ndimage.binary_fill_holes(mask); lab, k = ndimage.label(mask); mask = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1)
    for x0, y0, x1, y1 in view.get('hide', []): mask[y0:y1, x0:x1] = False
    ys, xs = np.nonzero(mask); H, W = mask.shape
    box = np.array([[xs.min() / W, ys.min() / H], [(xs.max() + 1) / W, (ys.max() + 1) / H]])
    small = np.asarray(Image.fromarray((mask * 255).astype('uint8')).resize((128, 128), Image.BOX)) > 100
    def score(y, p):
        m = silhouette(cloud @ rot(y, p).T, box)[0]; return (m & small).sum() / (m | small).sum()
    if 'yaw' in view: cand = [(np.radians(view['yaw']) + d, np.radians(view.get('pitch', 0)) + e) for d in np.radians(np.arange(-12, 13, 4)) for e in np.radians(np.arange(-9, 10, 3))]
    else: cand = [(y, p) for y in np.radians(np.arange(0, 360, 10)) for p in np.radians(np.arange(0, 46, 5))]
    best = max(cand, key=lambda c: score(*c)); step = np.radians(4)
    while step > np.radians(0.4):
        near = [(best[0] + i * step, best[1] + j * step) for i in (-1, 0, 1) for j in (-1, 0, 1)]
        nb = max(near, key=lambda c: score(*c)); step = step / 2 if nb == best else step; best = nb
    _, s, mid = silhouette(cloud @ rot(*best).T, box)
    print(view['image'], 'yaw %.1f pitch %.1f' % tuple(np.degrees(best)), 'match %.3f' % score(*best), flush=True)
    return dict(rgb=a, mask=mask, R=rot(*best), s=s, mid=mid, c=(box[0] + box[1]) / 2, power=view.get('power', 1.0))
views = [fit(v) for v in job['views']]

# unwrap
vm, idx, uv = xatlas.parametrize(lo.vertices.astype(np.float32), lo.faces.astype(np.uint32))
V, F = lo.vertices[vm], idx.astype(np.int64); T = job['size']
fn = trimesh.Trimesh(lo.vertices, lo.faces, process=False).vertex_normals[vm]
print('unwrapped', len(V), round(time.time() - t0), 's', flush=True)
tri = uv[F] * T; pos = np.zeros((T, T, 3), np.float32); nor = np.zeros((T, T, 3), np.float32); hit = np.zeros((T, T), bool)
for k in range(len(F)):  # rasterize each triangle into the texture
    a, b, c = tri[k]; x0, y0 = np.floor(tri[k].min(0) - 1).astype(int).clip(0); x1, y1 = np.ceil(tri[k].max(0) + 1).astype(int).clip(0, T)
    if x1 <= x0 or y1 <= y0: continue
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
    u = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / d; v = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / d; w = 1 - u - v
    m = (u >= -.02) & (v >= -.02) & (w >= -.02)
    if not m.any(): continue
    yy, xx = gy[m].astype(int), gx[m].astype(int); W3 = np.stack([u[m], v[m], w[m]], 1)
    pos[yy, xx] = W3 @ V[F[k]]; nor[yy, xx] = W3 @ fn[F[k]]; hit[yy, xx] = True
P, N = pos[hit], nor[hit]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
hp, hf = trimesh.sample.sample_surface(hi, 900000, seed=2); HN = hi.face_normals[hf]
_, nn = cKDTree(hp).query(P, k=4, workers=-1); D = HN[nn].mean(1); D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-9
D = np.where((D * N).sum(1, keepdims=True) < 0.2, N, D)
print('detail', round(time.time() - t0), 's', flush=True)
acc, wsum = np.zeros((len(P), 3)), np.zeros(len(P)); Z = 512
for q in views:
    def px(p):
        r = p @ q['R'].T; xy = (r[:, :2] - q['mid']) / q['s']; xy[:, 1] *= -1; return xy + q['c'], r[:, 2]
    cxy, cz = px(hp); zb = np.full((Z, Z), -9.0, np.float32); ij = (cxy * Z).astype(int).clip(0, Z - 1); np.maximum.at(zb, (ij[:, 1], ij[:, 0]), cz)
    zb = ndimage.grey_closing(zb, 3)
    xy, z = px(P); ij = (xy * Z).astype(int).clip(0, Z - 1); vis = z > zb[ij[:, 1], ij[:, 0]] - 0.03
    H, W = q['mask'].shape; core = (ndimage.distance_transform_edt(q['mask']) - job.get('edge', 7)) / 8
    c = [xy[:, 1] * H - .5, xy[:, 0] * W - .5]
    inn = ndimage.map_coordinates(core.clip(0, 1), c, order=1); face = (N @ q['R'].T)[:, 2].clip(0)
    w = vis * inn * np.clip((face - .12) / .5, 0, 1) ** 2 * q['power']
    col = np.stack([ndimage.map_coordinates(q['rgb'][..., k], c, order=1) for k in range(3)], 1)
    acc += col * w[:, None]; wsum += w
good = wsum > 0.03; col = np.zeros((len(P), 3)); col[good] = acc[good] / wsum[good, None]
print('painted %.0f%%' % (100 * good.mean()), flush=True)
key = np.hstack([P, N * job.get('normal_weight', 0.25)]); x, y, z = (P - P.min(0)).T / np.ptp(P, axis=0).max(); x = x - np.ptp(P[:, 0]) / np.ptp(P, axis=0).max() / 2
r, g, b = col.T; lum = (r + g + b) / 3
if job.get('reject'): good = good & ~eval(job['reject'])
bad = ~good
def spread(todo, src):
    # colors unseen surface from similar surface that a picture did show
    si, ti = np.flatnonzero(src), np.flatnonzero(todo)
    if len(si) == 0 or len(ti) == 0: return
    si = rng.choice(si, min(len(si), 60000), replace=False)
    _, first, inv = np.unique((key[ti] * 160).astype(int), axis=0, return_index=True, return_inverse=True)
    d, nn = cKDTree(key[si]).query(key[ti][first], k=10, workers=-1); w = 1 / (d + 2e-3) ** 1.5
    col[ti] = ((col[si][nn] * w[..., None]).sum(1) / w.sum(1, keepdims=True))[inv.ravel()]
left = bad.copy()
for rule in job.get('fill', []):
    todo = left & eval(rule['where']); spread(todo, good & eval(rule['from'])); left &= ~todo
spread(left, good & eval(job.get('from', 'lum > -1')))
soft = np.clip(wsum / 0.25, 0, 1)
img = np.zeros((T, T, 3), np.float32); img[hit] = col
nmap = np.zeros((T, T, 3), np.float32); nmap[hit] = D * .5 + .5
_, (iy, ix) = ndimage.distance_transform_edt(~hit, return_indices=True); img, nmap = img[iy, ix], nmap[iy, ix]  # bleed past the seams
tex = Image.fromarray((img.clip(0, 1) * 255).astype('uint8')); nim = Image.fromarray((nmap.clip(0, 1) * 255).astype('uint8'))
name = job['name']; tex.save(OUT + name + '_color.png'); nim.save(OUT + name + '_normal.png')
size = V.max(0) - V.min(0); V2 = V - np.array([(V[:, 0].max() + V[:, 0].min()) / 2, V[:, 1].min(), (V[:, 2].max() + V[:, 2].min()) / 2])
np.savez_compressed(OUT + name + '.npz', v=V2.astype(np.float32), f=F.astype(np.uint32), uv=uv.astype(np.float32), n=fn.astype(np.float32))
mat = trimesh.visual.material.PBRMaterial(baseColorTexture=tex, metallicFactor=0.0, roughnessFactor=job.get('rough', 0.8))
m = trimesh.Trimesh(V2, F, vertex_normals=fn, process=False, visual=trimesh.visual.TextureVisuals(uv=np.stack([uv[:, 0], 1 - uv[:, 1]], 1), material=mat)); m.export(OUT + name + '.glb')
print('READY', name, len(F), 'faces', size.round(2).tolist(), round(time.time() - t0), 's', flush=True)
