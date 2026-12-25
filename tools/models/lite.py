"""Makes light copies of the village models for big maps. They use the same pictures."""
import numpy as np, pymeshlab
OUT = 'C:/ModelLab/out/'
for n, goal in dict(cottage_a=1900, cottage_b=1900, bakery=1700, flowers=1900, inn=1900, clock=2000, tree=900).items():
    z = np.load(OUT + n + '.npz'); v, f, uv = z['v'].astype(float), z['f'].astype(np.int32), z['uv'].astype(float)
    ms = pymeshlab.MeshSet(); ms.add_mesh(pymeshlab.Mesh(vertex_matrix=v, face_matrix=f, v_tex_coords_matrix=uv)); ms.compute_texcoord_transfer_vertex_to_wedge(); ms.meshing_merge_close_vertices(); ms.meshing_remove_null_faces()
    ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=goal, qualitythr=.3, extratcoordw=1.0, preserveboundary=True, preservenormal=True, planarquadric=True)
    m = ms.current_mesh(); V, F, W = m.vertex_matrix(), m.face_matrix(), m.wedge_tex_coord_matrix().reshape(-1, 3, 2); N = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    raw = np.hstack([V[F].reshape(-1, 3), np.repeat(N, 3, 0), W.reshape(-1, 2)]).round(5); one, i = np.unique(raw, axis=0, return_inverse=True)
    np.savez_compressed(OUT + n + '_lite.npz', v=one[:, :3].astype(np.float32), n=one[:, 3:6].astype(np.float32), uv=one[:, 6:].astype(np.float32), f=i.reshape(-1, 3).astype(np.uint32)); print(n, len(f), '->', len(F))
