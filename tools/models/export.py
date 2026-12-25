"""Step 2: latent shapes to meshes, light on graphics memory. Usage: export.py seed resolution name..."""
import sys, time, gc
sys.path.insert(0, r'C:\ModelLab\TripoSG')
import torch, numpy as np, trimesh
from scipy import ndimage
from skimage import measure
from triposg.models.autoencoders import TripoSGVAEModel
seed, top, names = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3:]
vae = TripoSGVAEModel.from_pretrained(r'C:\ModelLab\weights16\vae', torch_dtype=torch.float16).to('cuda').eval()
B, CH = 1.005, 32768
@torch.inference_mode()
def ask(z, pts):
    out, cache = np.empty(len(pts), np.float32), None
    for i in range(0, len(pts), CH):
        q = torch.from_numpy(pts[i:i + CH]).to('cuda', torch.float16)[None]
        r, cache = vae.decoder(z, vae.embedder(q).to(torch.float16), cache)
        out[i:i + CH] = r[0, :, 0].float().cpu().numpy()
    return out
def at(idx, n):
    return (idx.astype(np.float32) / n * 2 - 1) * B
for n in names:
    t = time.time(); torch.cuda.reset_peak_memory_stats()
    with torch.inference_mode():
        z = vae.post_quant(torch.load(rf'C:\ModelLab\out\{n}_{seed}.pt').to('cuda', torch.float16))
    r = top // 4
    idx = np.stack(np.meshgrid(*[np.arange(r + 1)] * 3, indexing='ij'), -1).reshape(-1, 3)
    grid = ask(z, at(idx, r)).reshape((r + 1,) * 3); del idx
    while r < top:
        inside = grid > 0
        near = ndimage.binary_dilation(inside, iterations=1) & ~ndimage.binary_erosion(inside, iterations=1, border_value=0)
        r *= 2
        fine = np.empty((r + 1,) * 3, np.float32)
        fine[::2, ::2, ::2] = grid
        fine[1::2, ::2, ::2] = (fine[:-1:2, ::2, ::2] + fine[2::2, ::2, ::2]) / 2
        fine[:, 1::2, ::2] = (fine[:, :-1:2, ::2] + fine[:, 2::2, ::2]) / 2
        fine[:, :, 1::2] = (fine[:, :, :-1:2] + fine[:, :, 2::2]) / 2
        mask = np.zeros_like(fine, bool); mask[::2, ::2, ::2] = near
        mask = ndimage.binary_dilation(mask, np.ones((3, 3, 3), bool))
        idx = np.argwhere(mask); fine[tuple(idx.T)] = ask(z, at(idx, r)); grid = fine
        print(n, 'level', r, 'points', len(idx), flush=True); del idx, mask, near, inside
    v, f, _, _ = measure.marching_cubes(grid, 0); del grid
    m = trimesh.Trimesh(at(v, top), f, process=False)
    lab = trimesh.graph.connected_component_labels(m.face_adjacency, len(m.faces)); cnt = np.bincount(lab)
    m.update_faces(cnt[lab] > cnt.max() * 0.02); m.remove_unreferenced_vertices()
    m.export(rf'C:\ModelLab\out\{n}_{seed}.ply')
    print('DONE', n, 'faces', len(m.faces), 'size', m.extents.round(2).tolist(), 'volume', round(float(m.volume), 3), round(time.time() - t), 's peak', round(torch.cuda.max_memory_allocated() / 2**30, 2), 'GB', flush=True)
    del z, m; gc.collect(); torch.cuda.empty_cache()
