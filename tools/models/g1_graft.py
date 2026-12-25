"""Puts the seated model's head on the standing body. Writes out/marley_graft.npz in Blender axes: faces -y, up z, size as in m3 (about 1 at the shoulder)."""
import numpy as np, sys
from PIL import Image
from scipy import ndimage
A, B = np.load('C:/ModelLab/out/marley.npz'), np.load('C:/ModelLab/out/marley_stand.npz')
bl = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)  # game axes to Blender axes
a, fa, uva = bl(A['v']).astype(float), A['f'].astype(int), A['uv']; b, fb = bl(B['v']).astype(float), B['f'].astype(int); b = np.stack([-b[:, 1], b[:, 0], b[:, 2]], 1)
def marks(v, head):
    q = v[head]; nose = q[np.argmin(q[:, 1])]; L, R = q[q[:, 0] > 0], q[q[:, 0] < 0]; return nose, L[np.argmax(L[:, 2])], R[np.argmax(R[:, 2])]
na, la, ra = marks(a, a[:, 2] > 1.25); nb, lb, rb = marks(b, (b[:, 1] < -.45) & (b[:, 2] > 1.0)); print('seated nose', na.round(3), 'ears', la.round(3), ra.round(3)); print('standing nose', nb.round(3), 'ears', lb.round(3), rb.round(3))
S = 1.0 / 1.02; b = b * S; nb, lb, rb = nb * S, lb * S, rb * S  # shoulder height to about 1
k = np.linalg.norm((lb + rb) / 2 - nb) / np.linalg.norm((la + ra) / 2 - na) * 1.12; head = a * k; ear_a, ear_b = (la + ra) / 2 * k, (lb + rb) / 2; nose_a = na * k
move = nb * .5 + ear_b * .5 - (nose_a * .5 + ear_a * .5); move[0] = -(la[0] + ra[0]) / 2 * k; move += np.array((0, .02, .015)); head = head + move; print('scale', k.round(3), 'move', move.round(3)); nose = nose_a + move; ears = ear_a + move; print('nose', nose.round(3), 'ears', ears.round(3))
def keep(v, f, m): ok = m[f].all(1); f = f[ok]; ids = np.unique(f); at = np.full(len(v), -1); at[ids] = np.arange(len(ids)); return v[ids], at[f], ids
hc = np.array((0, nose[1] + .30, (nose[2] + ears[2]) / 2 - .06)); chin = nose[2] - .16
mh = (head[:, 2] > chin - .10 + np.clip((head[:, 1] - hc[1]) * .55, -.05, .3)) & (head[:, 1] < hc[1] + .34)
mb = ~((b[:, 1] < hc[1] + .09 - (b[:, 2] - hc[2]) * .55) & (b[:, 2] > chin - .02))
hv, hf, hid = keep(head, fa, mh); bv, bf, _ = keep(b, fb, mb); bv[:, 0] -= (np.percentile(bv[:, 0], 1) + np.percentile(bv[:, 0], 99)) / 2
for V, F in ((hv, hf), (bv, bf)):  # soften the cut rims
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); 
np.savez('C:/ModelLab/out/marley_graft.npz', hv=hv, hf=hf, huv=uva[hid], bv=bv, bf=bf, hc=hc, nose=nose, ears=ears, chin=chin, k=k, move=move); print('head', len(hf), 'body', len(bf), 'body box', bv.min(0).round(2), bv.max(0).round(2), 'hc', hc.round(3))
