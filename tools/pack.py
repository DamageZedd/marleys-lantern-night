"""Packs painted models from C:/ModelLab/out into public/models. Run with the ModelLab Python."""
import numpy as np, sys, os
from PIL import Image
OUT, DST = 'C:/ModelLab/out/', os.path.join(os.path.dirname(__file__), '../public/models/')
SIZE = {'kaitlyn': (2048, 1024), 'kaitlyn_wow': (2048, 0), 'kaitlyn_worry': (2048, 0), 'marley': (1024, 1024), 'marley_alert': (1024, 1024), 'marley_sleep': (1024, 1024),
        'cottage_a': (1024, 1024), 'cottage_b': (1024, 1024), 'bug_far': (256, 256), 'sails': (256, 256), **{n: (1024, 1024) for n in ('bakery', 'flowers', 'inn', 'clock', 'windmill')}}
total = 0
for n in sys.argv[1:]:
    c, m = SIZE.get(n, (512, 512))
    lite = n.endswith('_lite')  # a light mesh that shares the pictures of the full one
    if not lite: Image.open(OUT + n + '_color.png').resize((c, c), Image.LANCZOS).save(DST + n + '_color.webp', quality=88, method=6)
    if not lite: Image.open(OUT + n + '_normal.png').resize((m, m), Image.LANCZOS).save(DST + n + '_normal.webp', quality=86, method=6)
    z = np.load(OUT + n + '.npz'); v, f, uv, nor = z['v'], z['f'], z['uv'], z['n']
    if len(v) % 2: v, uv, nor = [np.vstack([q, q[-1:]]) for q in (v, uv, nor)]
    a, b = v.min(0), v.max(0); nor = nor / (np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9)
    with open(DST + n + '.bin', 'wb') as o:
        o.write(np.array([len(v), f.size], np.uint32).tobytes()); o.write(np.concatenate([a, b]).astype(np.float32).tobytes())
        o.write(((v - a) / (b - a) * 65535).round().astype(np.uint16).tobytes()); body = len(v) * 6
        if body % 4: raise SystemExit(f'{n}: point count must be even')
        o.write((uv.clip(0, 1) * 65535).round().astype(np.uint16).tobytes())
        o.write(np.hstack([nor * 127, np.zeros((len(v), 1))]).round().astype(np.int8).tobytes())
        o.write(f.astype(np.uint16 if len(v) < 65536 else np.uint32).tobytes())
    print(n, len(f), 'faces', os.path.getsize(DST + n + '.bin') // 1024, 'KB')
