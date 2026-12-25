"""Fuses the seated model's head with the standing body as solid volumes. Writes out/marley_fused.npz (Blender axes)."""
import numpy as np, trimesh, pymeshlab
from scipy import ndimage
from skimage import measure
G = np.load('C:/ModelLab/out/marley_graft.npz'); k, move, hc, nose, chin = float(G['k']), G['move'], G['hc'], G['nose'], float(G['chin'])
def load(name, low):
    m = trimesh.load(f'C:/ModelLab/out/{name}_42.ply', process=False); m = m if m.volume > 0 else (m.invert() or m); v = m.vertices.copy(); L = np.load(f'C:/ModelLab/out/{low}.npz')['v']; v -= np.array(((v[:, 0].min() + v[:, 0].max()) / 2, v[:, 1].min(), (v[:, 2].min() + v[:, 2].max()) / 2)); return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), np.asarray(m.faces)
a, fa = load('marley_f', 'marley'); b, fb = load('marley_side', 'marley_stand'); a = a * k + move; b = np.stack([-b[:, 1], b[:, 0], b[:, 2]], 1) / 1.02; b[:, 0] -= (np.percentile(b[:, 0], 1) + np.percentile(b[:, 0], 99)) / 2
H = .008; lo = np.array((-.62, -1.05, -.06)); n = np.ceil((np.array((.62, 1.15, 1.75)) - lo) / H).astype(int); axis = [lo[i] + (np.arange(n[i]) + .5) * H for i in range(3)]
def solid(v, f):  # fills the inside, column by column
    t = v[f]; q = (t[:, :, :2] - lo[:2]) / H - .5; mn = np.ceil(q.min(1)).astype(int); mx = np.floor(q.max(1)).astype(int); d = np.zeros((n[0], n[1], n[2] + 1), np.int16); span = (mx - mn).max(0) + 1; ar = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])
    for i in range(min(span[0], 6)):
        for j in range(min(span[1], 6)):
            p = mn + (i, j); ok = (p <= mx).all(1) & (p >= 0).all(1) & (p < n[:2]).all(1) & (np.abs(ar) > 1e-9); T, P, A = q[ok], p[ok], ar[ok]; Z = t[ok][:, :, 2]
            w0 = ((T[:, 1, 0] - P[:, 0]) * (T[:, 2, 1] - P[:, 1]) - (T[:, 1, 1] - P[:, 1]) * (T[:, 2, 0] - P[:, 0])) / A; w1 = ((T[:, 2, 0] - P[:, 0]) * (T[:, 0, 1] - P[:, 1]) - (T[:, 2, 1] - P[:, 1]) * (T[:, 0, 0] - P[:, 0])) / A; w2 = 1 - w0 - w1; inn = (w0 >= 0) & (w1 >= 0) & (w2 > 0)
            z = (w0 * Z[:, 0] + w1 * Z[:, 1] + w2 * Z[:, 2])[inn]; zi = np.clip(np.ceil((z - lo[2]) / H - .5), 0, n[2]).astype(int); np.add.at(d, (P[inn, 0], P[inn, 1], zi), np.where(A[inn] > 0, -1, 1).astype(np.int16))
    return np.cumsum(d, 2)[:, :, :-1] > 0
A, B = solid(a, fa), solid(b, fb); print('volumes', A.sum() * H ** 3, B.sum() * H ** 3)
X, Y, Z = np.meshgrid(*axis, indexing='ij', sparse=True)
head = (Z > chin - .06 + np.clip((Y - hc[1]) * .60, -.02, .4)) & (Y < hc[1] + .24); body = ~((Y < hc[1] + .06 - (Z - hc[2]) * .50) & (Z > chin + .02)) & ~((Z > nose[2] + .02) & (Y < hc[1] + .45))
Z_ = np.broadcast_to(Z, A.shape); a_, b_ = np.array((0, -.47, 1.20)), np.array((0, -.16, .89)); d_ = b_ - a_; tt = np.clip(((Y - a_[1]) * d_[1] + (Z - a_[2]) * d_[2]) / (d_ @ d_), 0, 1); nape = X ** 2 * .92 + (Y - a_[1] - tt * d_[1]) ** 2 + (Z - a_[2] - tt * d_[2]) ** 2 < (.215 - .02 * tt) ** 2
U = (A & head) | (B & body) | nape; lab, c = ndimage.label(U); U = lab == np.argmax(np.bincount(lab.ravel())[1:]) + 1
u = U.astype(np.float32); fine, soft = ndimage.gaussian_filter(u, .85), ndimage.gaussian_filter(u, 5.0); med = ndimage.gaussian_filter(u, 1.15)
s = np.exp(-(((Y - (hc[1] + .13)) / .20) ** 2 + ((Z - (hc[2] - .20)) / .17) ** 2)) * np.clip((Y - (nose[1] + .16)) / .10, 0, 1); s = np.clip(s * 1.5, 0, 1); isface = np.clip((hc[1] + .10 - Y) / .1, 0, 1) * np.clip((Z - chin) / .06, 0, 1); isface = np.maximum(isface, np.clip((Z - nose[2] - .28) / .04, 0, 1) * (Y < 0))
field = (fine * isface + med * (1 - isface)) * (1 - s) + soft * s
v, f, _, _ = measure.marching_cubes(field, .5); v = lo + (v + .5) * H; ms = pymeshlab.MeshSet(); ms.add_mesh(pymeshlab.Mesh(v, f)); ms.apply_coord_taubin_smoothing(stepsmoothnum=4); ms.meshing_decimation_quadric_edge_collapse(targetfacenum=24000, preservenormal=True, qualitythr=.5); m = ms.current_mesh(); V, F = m.vertex_matrix(), m.face_matrix(); vol = np.einsum('ij,ij->i', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum(); F = F if vol > 0 else F[:, ::-1]
np.savez('C:/ModelLab/out/marley_fused.npz', v=V, f=F); print('fused', len(V), len(F), V.min(0).round(2), V.max(0).round(2))
