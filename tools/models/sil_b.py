# Compares outlines with the model sheet. Usage: python sil_b.py data.npz out.png
import sys
import numpy as np
from PIL import Image, ImageDraw
d = np.load(sys.argv[1]); T = d['tri']; H = 600
FURLEN = .030
def draw(P, ax, up=2, flip=1):
    q = np.stack([P[:, ax] * flip, P[:, up]], 1); return q
def mask(q, scale, ox, size, grow=0):
    im = Image.new('L', size, 0); g = ImageDraw.Draw(im); s = np.stack([ox + q[:, 0] * scale, size[1] - 40 - q[:, 1] * scale], 1)
    for t in T: g.polygon([tuple(s[i]) for i in t], fill=255)
    if grow:
        from PIL import ImageFilter; k = int(grow * scale) * 2 + 1; im = im.filter(ImageFilter.MaxFilter(k))
    return np.array(im) > 0
def ref(name):
    a = np.array(Image.open(f'C:/ModelLab/in/{name}_mask.png').convert('L')) > 128; ys, xs = np.where(a); return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
out = []
for name, pose, ax, flip in (('marley_side', 'stand', 1, 1), ('marley_sitf', 'sit', 0, 1)):
    r = ref(name); P = d[pose]; P = P - [0, 0, P[:, 2].min()]; tall = P[d['rest'][:, 1] < 0][:, 2].max() + .02; k = 640 / tall; q = draw(P, ax, flip=flip); m = mask(q, k, 400, (1000, 700), FURLEN)
    im = Image.fromarray((r * 255).astype(np.uint8)); im = im.resize((int(im.width * 640 / im.height), 640)); R = np.zeros((700, 1000), bool); ra = np.array(im) > 128
    mx = np.where(m.any(0))[0]; x0 = (400 - ra.shape[1] // 2) if pose == 'sit' else mx.min()
    if pose == 'sit': cx = np.where(ra[60:200].any(0))[0]; x0 = 400 - (cx.min() + cx.max()) // 2
    R[20:660, max(0, x0):x0 + ra.shape[1]] = ra[:, :1000 - x0]
    pic = np.zeros((700, 1000, 3), np.uint8); pic[..., 0] = R * 220; pic[..., 1] = m * 200; pic[..., 2] = (R & m) * 120; out.append(pic)
    print(name, 'height  ref width  model width  (in model units)')
    for z in np.arange(.05, 1.0, .05):
        y = int(660 - z * 640); a, b = np.where(R[y])[0], np.where(m[y])[0]; print(f'{z:.2f}', *(f'{(v.max() - v.min()) / k:.3f} [{(v.min() - 400) / k:+.3f} {(v.max() - 400) / k:+.3f}] ' for v in (a, b) if len(v)))
Image.fromarray(np.hstack(out)).save(sys.argv[2])
