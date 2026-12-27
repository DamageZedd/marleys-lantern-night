"""Paints Marley's face skin and the picture of the fur tufts."""
import numpy as np
from PIL import Image
from scipy import ndimage
rng = np.random.default_rng(3)
# --- tufts: four variants side by side, roots at the bottom
N, W, H = 4, 1024, 1024; CW = W // N; A = np.zeros((H, W), np.float32); L = np.zeros((H, W), np.float32); Z = np.full((H, W), -9., np.float32); rows = np.arange(H); t = 1 - rows / (H - 1)   # t: 0 root, 1 tip
for c in range(N):
    for i in range(13):
        x0 = rng.uniform(.14, .86); lean = (x0 - .5) * .22 + rng.normal(0, .05); end = rng.uniform(.55, .99) * (1 - .45 * abs(x0 - .5)); bend = rng.normal(0, .07); u = np.clip(t / end, 0, 1); x = (x0 + lean * u + bend * u ** 2) * CW; w = 11.5 * rng.uniform(.75, 1.2) * np.clip((1 - u) * 1.6, 0, 1) ** .75 * (t <= end); d0 = rng.uniform(0, 1); br = rng.uniform(.55, 1)
        for r in np.flatnonzero(w > .2):
            a, b = int(max(0, x[r] - w[r] - 1)), int(min(CW - 1, x[r] + w[r] + 2)); k = np.arange(a, b); d = (k + .5 - x[r]) / w[r]; ok = (np.abs(d) < 1) & (Z[r, c * CW + k] < d0); k = k[ok] + c * CW; Z[r, k] = d0; A[r, k] = 1; L[r, k] = br * (1 - .35 * d[ok] ** 2) * (.45 + .75 * u[r])
s = 256; dn = lambda q: q.reshape(s, H // s, s, W // s).mean((1, 3)); a = dn(A); l = dn(L * A) / np.maximum(a, 1e-3); far = ndimage.gaussian_filter(l * a, 6) / np.maximum(ndimage.gaussian_filter(a, 6), 1e-3); l = np.where(a > .02, l, np.where(far > .05, far, .6)); l = np.clip(l / 1.2, 0, 1)
Image.fromarray(np.dstack([l * 255] * 3 + [a * 255]).round().astype(np.uint8), 'RGBA').save('C:/ModelLab/out/tufts.png'); print('tuft cover', a.mean().round(3))
# --- face, seen straight from the front: x = (u - .5) * .843, z = .863 + v * .791. Marley's own model sheet, cleaned up, with combed hair on top
n = 2048; v, u = np.mgrid[0:n, 0:n]; x = ((u + .5) / n - .5) * .843; z = .863 + (1 - (v + .5) / n) * .791; ax = np.abs(x); px = n / .843; G = lambda a, s: ndimage.gaussian_filter(a, s)
im = Image.open('C:/ModelLab/before_v3/marley_face.webp').convert('RGB').resize((n, n), Image.LANCZOS); old = (np.asarray(im, float) / 255) ** 2.2; old = (old + old[:, ::-1]) / 2; old = np.stack([old[..., k] for k in range(3)], 2)
blur = lambda s: np.stack([G(old[..., k], s) for k in range(3)], 2); S = lambda a, b, q: (lambda t: t * t * (3 - 2 * t))(np.clip((q - a) / (b - a), 0, 1)); mix = lambda a, b, m: a * (1 - m[..., None]) + b * m[..., None]
# the painted eyes are replaced by the fur around them, mirrored inward
r = np.hypot(ax - .134, z - 1.239); far_ = np.maximum(.150 - r, .078); sx = np.sign(x) * (.134 + (ax - .134) / np.maximum(r, 1e-5) * far_); sz = 1.239 + (z - 1.239) / np.maximum(r, 1e-5) * far_; iu = (sx / .843 + .5) * n - .5; iv = (1 - (sz - .863) / .791) * n - .5; lid_ = np.stack([ndimage.map_coordinates(old[..., k], [iv, iu], order=1, mode='nearest') for k in range(3)], 2); old = mix(old, lid_, S(.079, .073, r))
# inside of the ears: only skin
b8 = blur(16); pink = np.clip((b8[..., 0] - b8[..., 1] * 1.12) / .010, 0, 1) * S(1.36, 1.40, z); pink = G(pink, 8); np.save('C:/ModelLab/out/pink.npy', pink[::2, ::2])
wm = pink * S(.02, .06, old[..., 0]) + 1e-4; far = np.stack([G(old[..., k] * wm, 26) / G(wm, 26) for k in range(3)], 2); base = mix(old, far * (.92, .80, .78), S(.15, .75, pink))
# painted whiskers and their shadows
side = S(.115, .150, ax) * S(1.125, 1.095, z) + S(.150, .185, ax) * S(1.15, 1.12, z); base = mix(base, blur(34), np.clip(side, 0, 1))
gray = base.mean(2, keepdims=True); base = np.where(pink[..., None] > .3, base, gray * .55 + base * .45)
# combed hair: noise smeared along the way the hair lies, away from the nose
rng = np.random.default_rng(5); dx, dz = x, z - 1.115; dz = dz + .03 * S(1.2, 1.35, z); L = np.hypot(dx, dz) + 1e-6; dx, dz = dx / L, dz / L; wob = G(rng.normal(size=(n, n)), 30); wob *= .35 / wob.std(); c, s_ = np.cos(wob), np.sin(wob); dx, dz = dx * c - dz * s_, dx * s_ + dz * c
seed = G(rng.normal(size=(n, n)), .9).astype(np.float32); acc = np.zeros((n, n), np.float32)
for k in range(-14, 15): acc += ndimage.map_coordinates(seed, [v - dz * k * 1.6, u + dx * k * 1.6], order=1, mode='wrap') * (1 - abs(k) / 15)
acc /= acc.std(); nose_ = np.exp(-((ax / .056) ** 4 + ((z - 1.112) / .034) ** 4)); hairy = (1 - pink) * (1 - nose_); base *= (np.exp(.34 * acc * hairy))[..., None]
# mouth, and a thin dark rim around the eyes
def seg(p, q, w): p, q = np.array(p), np.array(q); d = q - p; X = np.stack([ax - p[0], z - p[1]], 2); k = np.clip((X @ d) / (d @ d), 0, 1); return np.exp(-(np.linalg.norm(X - k[..., None] * d, axis=2) / w) ** 2)
MOUTH = [((0, 1.084), (0, 1.048)), ((0, 1.048), (.024, 1.036)), ((.024, 1.036), (.050, 1.021)), ((.050, 1.021), (.066, 1.016))]
base *= (1 - .62 * np.maximum.reduce([seg(p, q, .0026) for p, q in MOUTH]))[..., None]
Image.fromarray((np.clip(base, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8)).save('C:/ModelLab/out/marley_face.png')
p = 'C:/MarleyLook/public/models/'; Image.open('C:/ModelLab/out/marley_face.png').save(p + 'marley_face.webp', quality=86, method=6); Image.open('C:/ModelLab/out/tufts.png').save(p + 'tufts.webp', quality=85, alpha_quality=90, exact=True, method=6)
Image.open('C:/ModelLab/out/marley_face.png').point(lambda i: min(255, int(i * 1.6))).resize((900, 900)).save('C:/AndroidBuild/shots/ft.png')
