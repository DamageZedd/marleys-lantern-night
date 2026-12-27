"""Paints the hair picture: one solid strip that repeats, and three locks that break up into single hairs. Writes out/hair_strands*.png"""
import numpy as np
from PIL import Image
W, H, rng = 2048, 2048, np.random.default_rng(5); CW = W // 4
Z = np.full((H, W), -9., np.float32); L = np.zeros((H, W), np.float32); NX = np.zeros((H, W), np.float32); A = np.zeros((H, W), np.float32)
rows = np.arange(H); t = rows / (H - 1)
def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def strand(col, x, w, depth, light, wrap):
    """x and w: middle and half width for every row."""
    r = int(np.ceil(w.max())) + 1; off = np.arange(-r, r + 1); c = np.floor(x).astype(int)[:, None] + off; d = (c + .5 - x[:, None]) / np.maximum(w, .02)[:, None]; inside = (np.abs(d) < 1) & (w[:, None] > .15)
    c = c % CW if wrap else c; ok = inside & (c >= 0) & (c < CW); y = np.broadcast_to(rows[:, None], c.shape); X = c + col * CW; h = depth[:, None] + .25 * np.sqrt(np.maximum(0, 1 - d ** 2)); y, X, h, d_ = y[ok], X[ok], h[ok], d[ok]
    q = h > Z[y, X]; y, X, d_ = y[q], X[q], d_[q]; Z[y, X] = h[q]; L[y, X] = np.broadcast_to(light[:, None], ok.shape)[ok][q] * (1 - .30 * d_ ** 2); NX[y, X] = d_ * .62; A[y, X] = 1
wave = lambda k: sum(rng.normal() / j * np.sin(2 * np.pi * (j * t + rng.uniform())) for j in range(1, k + 1))
for layer in range(3):     # the solid strip repeats both ways
    for i in range(150):
        strand(0, rng.uniform(0, CW) + 5 * wave(3), np.full(H, rng.uniform(2.6, 5.2)), layer * .5 + rng.uniform(0, .8) + .2 * wave(2), np.full(H, rng.uniform(.52, 1.05) * (.72 + .14 * layer)) * (1 + .07 * wave(3)), True)
for col, (count, clumps, fray) in ((1, (290, 5, .10)), (2, (200, 7, .22)), (3, (70, 4, .30))):
    mids = np.linspace(.14, .86, clumps) * CW; sway = [CW * .035 * wave(2) for _ in mids]; bright = rng.uniform(.95, 1.05, clumps)
    for i in range(count):
        g = rng.integers(clumps); x0 = np.clip(rng.normal(.5, .22 if col < 3 else .26), .05, .95) * CW; g = int(np.argmin(np.abs(mids - x0 + rng.normal(0, CW * .05)))); pull = smooth(t * 1.05) * rng.uniform(.55, .95)
        x = x0 * (1 - pull) + (mids[g] * .82 + CW * .09) * pull + sway[g] * smooth(t * 2) + rng.normal(0, CW * .018) * t + CW * .010 * wave(4) * smooth(t * 3)
        end = 1 - abs(rng.normal(0, fray)); begin = max(0, rng.normal(-.03, .05)) if col == 3 else 0; w = rng.uniform(2.4, 4.8) * np.clip((end - t) / .20, 0, 1) ** .7 * np.clip((t - begin) / .02 + .02, 0, 1)
        edge = np.abs(x / CW - .5) * 2; w = w * np.clip((1.0 - edge) / .10, 0, 1)
        strand(col, x, w, rng.uniform(0, 1.2) + .25 * wave(2), bright[g] * rng.uniform(.74, 1.08) * (1 + .06 * wave(3)), False)
n = 1024
def down(a): return a.reshape(n, H // n, n, W // n).mean((1, 3))
a = down(A); light = down(L * A) / np.maximum(a, 1e-3); nx = down(NX * A) / np.maximum(a, 1e-3)
a[:, :n // 4] = 1; light[:, :n // 4] = np.maximum(light[:, :n // 4], .4)
# color bleeds into the gaps, so thin hairs keep their color from far away
from scipy import ndimage
for c in range(1, 4):
    s = slice(c * n // 4, (c + 1) * n // 4); fill = ndimage.gaussian_filter(light[:, s] * a[:, s], 9) / np.maximum(ndimage.gaussian_filter(a[:, s], 9), 1e-3); light[:, s] = np.where(a[:, s] > .02, light[:, s], np.where(fill > .05, fill, .7))
light = np.clip(light, 0, 1.15) / 1.15
rgb = np.stack([light, light * .985, light * .97], 2); img = np.dstack([np.clip(rgb, 0, 1) ** (1 / 2.2) * 255, a * 255]).round().astype(np.uint8)
img = img[::-1]; nx = nx[::-1]  # roots at the bottom of the picture
Image.fromarray(img, 'RGBA').save('C:/ModelLab/out/hair_strands.png'); nz = np.sqrt(np.maximum(0, 1 - nx ** 2)); nm = np.dstack([nx * .5 + .5, np.full_like(nx, .5), nz * .5 + .5]); Image.fromarray((nm * 255).round().astype(np.uint8)).save('C:/ModelLab/out/hair_strands_normal.png')
print('mean light', light[:, :256].mean().round(3), 'cover', [a[:, i * 256:(i + 1) * 256].mean().round(2) for i in range(4)])
