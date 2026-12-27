"""Fits every piece of clothing to Marley's new shape. Reads the old files and out/reshape.npz (from m7_body.py), writes the new files.
Usage: python refit.py folder_with_old_files folder_for_new_files"""
import glob, os, struct, sys
import numpy as np
from scipy.spatial import cKDTree
src, dst = sys.argv[1:3]; d = np.load('C:/ModelLab/out/reshape.npz'); T = d['all_old'], d['all_new'], d['tri']; used = np.unique(T[2]); at = np.full(len(T[0]), -1); at[used] = np.arange(len(used)); OLD, NEW, TRI = T[0][used], T[1][used], at[T[2]]
def normals(V, F, key=None):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); out = np.zeros_like(V); [np.add.at(out, F[:, k], n) for k in range(3)]
    if key is not None: s = np.zeros((key.max() + 1, 3)); np.add.at(s, key, out); out = s[key]
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
weld = lambda V: np.unique(np.round(V, 5), axis=0, return_inverse=True)[1].ravel()
bk = weld(OLD); N0, N1 = normals(OLD, TRI, bk), normals(NEW, TRI, bk); K0, K1 = cKDTree(OLD), cKDTree(NEW); MOVE = NEW - OLD
def gap(p, tree, V, N): r, i = tree.query(p, 6); w = 1 / (r + 1e-4); w /= w.sum(1, keepdims=True); n = (N[i] * w[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; return ((p - (V[i] * w[..., None]).sum(1)) * n).sum(1), n
def follow(p): r, i = K0.query(p, 40); s = np.maximum(.020, r[:, :1] * .55); w = np.exp(-((r - r[:, :1]) ** 2 + 2 * r[:, :1] * (r - r[:, :1])) / (2 * s * s)); w /= w.sum(1, keepdims=True); return (MOVE[i] * w[..., None]).sum(1)
def pieces(V, F, W):
    """Which points move as one hard piece: small parts, and everything that hangs from a single spot."""
    k = weld(V); par = np.arange(k.max() + 1)
    def root(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c in k[F]: ra = root(a); par[root(b)] = ra; par[root(c)] = ra
    comp = np.array([root(a) for a in range(len(par))])[k]; hard = np.full(len(V), -1); n = 0
    same = np.unique(W, axis=0, return_inverse=True)[1].ravel()
    for g in np.unique(same):
        m = same == g
        if m.sum() > 40 and np.ptp(V[m], axis=0).max() < .60: hard[m] = n; n += 1
    for c in np.unique(comp):
        m = comp == c
        if (hard[m] < 0).any() and np.ptp(V[m], axis=0).max() < .13: hard[m] = n; n += 1
    return hard
HEAD, SMALLER = np.array((0, -.55, 1.09)), 1 - .055
worst = []; os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(src + '/*.bin')):
    name = os.path.basename(f)[:-4]; b = bytearray(open(f, 'rb').read()); points, corners, groups, bones = struct.unpack_from('<4I', b, 0); box = np.frombuffer(bytes(b[16:40]), '<f4').astype(float); a = 40 + groups * 12 + bones * 12
    q = np.frombuffer(bytes(b[a:a + points * 6]), '<u2').reshape(-1, 3); G = box[:3] + q / 65535 * box[3:]; an = (a + points * 6 + 3) & ~3; nr = np.frombuffer(bytes(b[an:an + points * 3]), 'i1').reshape(-1, 3) / 127.; ac = (an + points * 3 + 3) & ~3; aj = ac + points * 4; W = np.frombuffer(bytes(b[aj:aj + points * 8]), 'u1').reshape(2, -1, 4).transpose(1, 0, 2).reshape(-1, 8); F = np.frombuffer(bytes(b[aj + points * 8:aj + points * 8 + corners * 2]), '<u2').reshape(-1, 3).astype(int)
    V = np.stack([G[:, 0], -G[:, 2], G[:, 1]], 1)
    if name.startswith('hat'): new = HEAD + (V - HEAD) * SMALLER
    else:
        m = follow(V); hard = pieces(V, F, W); g0, _ = gap(V, K0, OLD, N0)
        for h in range(hard.max() + 1): k = hard == h; m[k] = m[k].mean(0)
        new = V + m
        for _ in range(4):   # nothing may sink deeper into the fur than before
            g1, n = gap(new, K1, NEW, N1); need = np.clip(np.minimum(g0, .030) - g1, 0, .05) * (np.abs(g0) < .16); push = n * need[:, None]
            for h in range(hard.max() + 1): k = hard == h; j = need[k].argmax(); push[k] = push[k][j]
            key = weld(V); s, c = np.zeros((key.max() + 1, 3)), np.bincount(key)[:, None]; np.add.at(s, key, push); push = (s / c)[key]; new = new + push * .8
        g1, _ = gap(new, K1, NEW, N1); sunk = (g0 > .002) & (g1 < -.004); worst.append((sunk.mean(), name, float(g1[sunk].min()) if sunk.any() else 0))
        # turn the normals along with the faces
        key = weld(V); f0, f1 = normals(V, F, key), normals(new, F, key); nb = np.stack([nr[:, 0], -nr[:, 2], nr[:, 1]], 1); ax = np.cross(f0, f1); co = (f0 * f1).sum(1, keepdims=True); ok = co[:, 0] > -.5; nb[ok] = (nb * co + np.cross(ax, nb) + ax * (ax * nb).sum(1, keepdims=True) / (1 + co))[ok]; nb /= np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-6); nr = np.stack([nb[:, 0], nb[:, 2], -nb[:, 1]], 1)
    G = np.stack([new[:, 0], new[:, 2], -new[:, 1]], 1); lo = G.min(0); size = np.maximum(np.ptp(G, axis=0), 1e-6)
    b[16:40] = np.r_[lo, size].astype('<f4').tobytes(); b[a:a + points * 6] = ((G - lo) / size * 65535).round().clip(0, 65535).astype('<u2').tobytes(); b[an:an + points * 3] = (nr * 127).round().clip(-127, 127).astype('i1').tobytes(); open(f'{dst}/{name}.bin', 'wb').write(b)
worst.sort(reverse=True); print(len(worst), 'fitted along the body. Sunk into the fur:', [(n, round(s * 100, 2), round(g, 3)) for s, n, g in worst[:12]], 'mean %', round(100 * np.mean([w[0] for w in worst]), 3))
p = np.array([(0, -.52, 1.005)]); near = np.abs(OLD - p).max(1) < .12; print('neck moved', MOVE[near].mean(0).round(4))
