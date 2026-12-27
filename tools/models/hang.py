# Hair that hangs: strands fall under gravity in her seated pose and settle on the shoulders, chest and arms.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
A_ = np.load('C:/ModelLab/build/arms.npz'); POSES = ('rest', 'clapA', 'clapB', 'worry'); CHEST = .60
tree = lambda v, f: BVHTree.FromPolygons([tuple(p) for p in v], [tuple(q) if q[2] != q[3] else tuple(q[:3]) for q in f.tolist()])
BODY = tree(A_['rest_bv'], A_['rest_bf']); ARM = {a: tree(A_[a + '_v'], A_[a + '_f']) for a in POSES[1:]}
def skin(p, a):  # from the model's own pose to a seated pose
    t = min(1, max(0, (1.33 - p[2]) / .16)) * CHEST; return ((1 - t) * A_[a + '_head'] + t * A_[a + '_chest'])
def pose(p, a='rest'): return (skin(p, a) @ np.append(p, 1))[:3]
def unpose(q, a='rest'):
    p = np.array(q, float)
    for _ in range(6): p = (np.linalg.inv(skin(p, a)) @ np.append(q, 1))[:3]
    return p
def push(q, gap, arms=True, near=.09):
    """Moves a point (seated) out of the body, and out of the arms of her other poses."""
    q = np.array(q, float); h, n, _, d = BODY.find_nearest(Vector(q), near)
    if h is not None:
        h, n = np.array(h), np.array(n)
        if (q - h) @ n < 0: q = h + n * gap
        elif d < gap: q = h + (q - h) / max(d, 1e-6) * gap
    if arms and q[2] < 1.36:
        for a in POSES[1:]:
            b = unpose(q); M = skin(b, a); w = (M @ np.append(b, 1))[:3]; h, n, _, d = ARM[a].find_nearest(Vector(w), .05)
            if h is None: continue
            h, n = np.array(h), np.array(n); inside = (w - h) @ n < 0
            if inside or d < gap * .6: q = q + (skin(b, 'rest')[:3, :3] @ np.linalg.inv(M[:3, :3])) @ ((h + n * gap * .6 if inside else h + (w - h) / max(d, 1e-6) * gap * .6) - w)
    return q
def settle(starts, lengths, front, n=24, steps=260, radius=.028, apart=.036):
    """starts: where each strand leaves the head (seated). front: 1 falls before the shoulder, -1 behind it."""
    G = len(starts); s0 = np.array(starts); seg = np.array(lengths)[:, None] / (n - 1); v = np.linspace(0, 1, n)[None, :, None]
    lean = np.stack([np.sign(s0[:, 0]) * .10, -.55 * np.array(front), -np.ones(G)], 1); lean /= np.linalg.norm(lean, axis=1, keepdims=True)
    P = s0[:, None] + lean[:, None] * v * np.array(lengths)[:, None, None]; O = P.copy()
    for k in range(steps):
        V = (P - O) * .93; O = P.copy(); P = P + V; P[:, 1:, 2] -= .00045
        for _ in range(12):
            for i in range(1, n):
                d = P[:, i] - P[:, i - 1]; L = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; c = d * ((L - seg) / L); 
                if i == 1: P[:, 1] -= c
                else: P[:, i] -= c * .5; P[:, i - 1] += c * .5
            d = P[:, 2:] - P[:, :-2]; L = np.linalg.norm(d, axis=2, keepdims=True) + 1e-9; short = np.maximum(0, 1.90 * seg[:, None] - L); P[:, 2:] += d / L * short * .25; P[:, 1:-2] -= (d / L * short * .25)[:, 1:]
            P[:, 0] = s0
        if k % 2 == 0:   # strands take up room, so the hair keeps its fullness
            F = P[:, 2:].reshape(-1, 3); own = np.repeat(np.arange(G), n - 2); D = F[:, None] - F[None]; L = np.linalg.norm(D, axis=2) + 1e-9; w = np.clip(apart - L, 0, None) * (own[:, None] != own[None]); P[:, 2:] += np.clip((D / L[..., None] * w[..., None]).sum(1) * .12, -.004, .004).reshape(G, n - 2, 3)
        for g in range(G):
            for i in range(2, n):
                q = push(P[g, i], radius * min(1, .35 + i / 8), arms=k > 60 and k % 3 == 0)
                if (q != P[g, i]).any(): O[g, i] = q - (q - P[g, i]) * 0 - (P[g, i] - O[g, i]) * .35; P[g, i] = q
    return P
