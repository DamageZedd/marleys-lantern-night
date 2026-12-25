"""Renders textured models from several sides with soft studio light. Usage: shot.py out.png name..."""
import sys, numpy as np
from PIL import Image
out, names = sys.argv[1], sys.argv[2:]; S = 460; SS = 2
from scipy import ndimage
def shot(v, f, uv, tex, nm, yaw, pitch=.1):
    c, s, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    a, b, d = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; ar = np.linalg.norm(np.cross(b - a, d - a), axis=1); rng = np.random.default_rng(1)
    k = np.repeat(np.arange(len(f)), rng.multinomial(2600000, ar / ar.sum())); r1, r2 = np.sqrt(rng.random(len(k))), rng.random(len(k)); W = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1).astype(np.float32)
    p = np.einsum('ij,ijk->ik', W, v[f[k]]); t = np.einsum('ij,ijk->ik', W, uv[f[k]]); T = tex.shape[0]; ij = (t * T).astype(int).clip(0, T - 1)
    col = tex[ij[:, 1], ij[:, 0]] / 255.; n = nm[ij[:, 1], ij[:, 0]] / 127.5 - 1; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    p, n = p @ R.T, n @ R.T; q = n[:, 2] > -.15; p, n, col = p[q], n[q], col[q]; M = S * SS
    x = ((p[:, 0] / 2.05 + .5) * M).astype(int).clip(0, M - 1); y = ((.97 - p[:, 1] / 2.05) * M).astype(int).clip(0, M - 1); o = np.argsort(p[:, 2])
    lin = col ** 2.2; L = lambda d: np.clip(n @ (np.array(d) / np.linalg.norm(d)), 0, 1)[:, None]
    rim = (1 - np.clip(n[:, 2], 0, 1))[:, None] ** 3; spec = L([-.35, .6, 1.4]) ** 24
    rgb = lin * (L([-.5, .7, .8]) * np.array([1.05, .95, .8]) + L([.9, .2, .4]) * np.array([.25, .3, .42]) + .32) + rim * np.array([.10, .12, .18]) * .6 + spec * .05
    img = np.full((M, M, 3), .03); img[y[o], x[o]] = rgb[o]; full = np.zeros((M, M), bool); full[y, x] = True
    dep = np.full((M, M), -9.); np.maximum.at(dep, (y, x), p[:, 2]); near = ndimage.grey_dilation(dep, 5); behind = dep < near - .06
    full &= ~behind; _, (iy, ix) = ndimage.distance_transform_edt(~full, return_indices=True); solid = ndimage.binary_closing(full, iterations=3); img = np.where(solid[..., None], img[iy, ix], .03)
    return np.asarray(Image.fromarray(((img.clip(0, 1) ** (1 / 2.2)) * 255).astype('uint8')).resize((S, S), Image.LANCZOS))
rows = []
for n in names:
    z = np.load(f'out/{n}.npz'); v = z['v'] * (1.9 / max(np.ptp(z['v'], 0)))
    tex, nm = np.asarray(Image.open(f'out/{n}_color.png')).astype(np.float32), np.asarray(Image.open(f'out/{n}_normal.png')).astype(np.float32)
    rows.append(np.hstack([shot(v, z['f'], z['uv'], tex, nm, a, .5 if n[0] in 'cbtl' else .1) for a in (0, np.pi / 4, np.pi / 2, np.pi)]))
Image.fromarray(np.vstack(rows)).save(out)
