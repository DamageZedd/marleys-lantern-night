# Marley's body, shaped after his own model sheet: a real neck, shoulders, round haunches, a slimmer tail and smooth flanks.
# Runs inside m7_poses.py. The bones stay where they are. Writes out/reshape.npz, so that refit.py can move every piece of clothing along.
C0 = np.empty(len(body.data.vertices) * 3); body.data.vertices.foreach_get('co', C0); C0 = C0.reshape(-1, 3); P = C0.copy()
names_ = [g.name for g in body.vertex_groups]; W_ = np.zeros((len(P), len(names_)), np.float32)
for v in body.data.vertices:
    for g in v.groups: W_[v.index, g.group] = g.weight
def share(*parts): return sum((W_[:, i] for i, n in enumerate(names_) if n.startswith(parts)), np.zeros(len(P)))
MATS_ = [m.name for m in body.data.materials]; faces_ = [(tuple(p.vertices), MATS_[p.material_index]) for p in body.data.polygons]
fur_ = np.zeros(len(P), bool); fur_[sorted({i for f, m in faces_ if m == 'M_fur' for i in f})] = True; face_ = np.zeros(len(P), bool); face_[sorted({i for f, m in faces_ if m not in ('M_fur',) for i in f})] = True
S_ = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); bump = lambda q: np.exp(-q)
edges_ = np.array([(f[i], f[(i + 1) % len(f)]) for f, m in faces_ if m in ('M_fur', 'M_face') for i in range(len(f))]); deg = np.bincount(edges_.ravel(), minlength=len(P))[:, None]
# points that lie on the same spot (seams) move together
key_ = np.round(P, 5); _, same_ = np.unique(key_, axis=0, return_inverse=True); same_ = same_.ravel(); n_same = np.bincount(same_)[:, None]
def weld(V): s = np.zeros((len(n_same), 3)); np.add.at(s, same_, V); return (s / n_same)[same_]
def soften(V, how, rounds):
    """Irons out lumps without shrinking: one step in, one step out."""
    for i in range(rounds):
        for k in (.55, -.57): t = np.zeros_like(V); np.add.at(t, edges_[:, 0], V[edges_[:, 1]]); np.add.at(t, edges_[:, 1], V[edges_[:, 0]]); V = weld(V + how[:, None] * k * (t / np.maximum(deg, 1) - V) * (deg > 0))
    return V
paws = np.clip(share('paw', 'toe', 'foot') * 1.5, 0, 1); flank = fur_ * ~face_ * (1 - paws) * (1 - S_(.2, .7, share('head', 'ear')))
P = soften(P, flank.astype(float), 60)
def warp(p, head, tail):
    """Moves places from the old shape to the new one."""
    p = p.copy(); x, y, z = p.T
    # the head is a little smaller next to the body
    c = np.array((0, -.55, 1.09)); p += (c - p) * (.055 * head)[:, None]; x, y, z = p.T
    # the nape: a neck that leaves the skull and meets the back in a curve, where there was a wedge
    ys = np.array((-.62, -.55, -.48, -.41, -.35, -.29, -.22, -.12, .02, .15)); top = np.interp(y, ys, TOP); want = np.interp(y, ys, np.minimum(TOP_AT, (1.56, 1.50, 1.425, 1.345, 1.245, 1.150, 1.100, 1.088, 1.080, 1.30))); mid = np.interp(y, (-.62, -.2, .15), (1.08, .86, .84)); t = z - mid; u = np.clip(t / (top - mid), 0, 1.6); cut = np.clip(1 - (want - mid) / (top - mid), 0, .6) * S_(-.60, -.50, y) * (1 - S_(.02, .14, y)) * (1 - tail)
    ears = S_(1.40, 1.47, z) * S_(.10, .16, np.abs(x)); z = z - np.maximum(t, 0) * cut * S_(0, 1, u) * (1 - ears)
    # narrower behind the jaw, then out over the shoulders
    neck = bump(((y + .42) / .13) ** 2 + ((z - 1.02) / .13) ** 2); x = x * (1 - .10 * neck * (1 - head * .7))
    side = np.sign(x) * S_(.02, .11, np.abs(x)); body_ = 1 - tail
    x = x + side * body_ * (.016 * bump(((y + .33) / .13) ** 2 + ((z - .80) / .15) ** 2) + .026 * bump(((y - .06) / .17) ** 2 + ((z - .82) / .15) ** 2))
    # round haunches with real thighs
    x = x + side * body_ * .058 * bump(((y - .27) / .17) ** 2 + ((z - .64) / .17) ** 2); y = y - body_ * .020 * bump(((y - .16) / .10) ** 2 + ((z - .58) / .12) ** 2) * S_(.05, .12, np.abs(x))
    # a lighter chest, and a belly that tucks up toward the back legs
    y = y + .045 * bump(((z - .84) / .16) ** 2) * (1 - S_(-.58, -.44, y)) * (1 - head); z = z + body_ * .034 * bump(((y - .10) / .17) ** 2) * (1 - S_(.60, .76, z)) * S_(.52, .60, z) * (1 - S_(.13, .20, np.abs(x)) * .5)
    return np.stack([x, y, z], 1)
def slim(p, tail):
    """The tail gets thinner around its own middle, most of all where it starts."""
    A = np.array([J[f'tail{i}'][0][:] for i in range(6)] + [J['tail5'][1][:]]); best = np.full(len(p), 9.); mid = np.zeros_like(p); along = np.zeros(len(p))
    for i in range(6):
        a, b = A[i], A[i + 1]; k = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); q = a + (b - a) * k[:, None]; d = np.linalg.norm(p - q, axis=1); w = d < best; best[w], mid[w], along[w] = d[w], q[w], (i + k)[w]
    return p + (mid - p) * (tail * np.interp(along, (0, .6, 2, 4.5, 6), (.10, .24, .22, .16, .10)))[:, None]
back_ = fur_ & (np.abs(P[:, 0]) < .045); YS = np.array((-.62, -.55, -.48, -.41, -.35, -.29, -.22, -.12, .02, .15)); TOP = TOP_AT = np.array([P[back_ & (np.abs(P[:, 1] - a) < .03), 2].max() for a in YS]); print('back line', dict(zip(YS.tolist(), TOP.round(3).tolist())))
head_ = np.where(fur_ | (share('head', 'ear') > 0), np.clip(share('head', 'ear') * 1.0, 0, 1), 1.); head_ = np.maximum(head_, face_ * 1.); tail_ = S_(.35, .95, share('tail'))
# how much a place belongs to the head changes gently, so nothing creases
for _ in range(14): t = np.zeros(len(P)); np.add.at(t, edges_[:, 0], head_[edges_[:, 1]]); np.add.at(t, edges_[:, 1], head_[edges_[:, 0]]); head_ = np.where(face_ | (deg[:, 0] == 0), head_, .3 * head_ + .7 * t / np.maximum(deg[:, 0], 1))
P = weld(slim(warp(P, head_, tail_), tail_)); P = soften(P, flank * .9, 12)
np.savez('C:/ModelLab/out/reshape.npz', old=C0[fur_ | face_], new=P[fur_ | face_], tri=np.array([[f[0], f[i], f[i + 1]] for f, m in faces_ if m in ('M_fur', 'M_face') for i in range(1, len(f) - 1)]), all_old=C0, all_new=P)
body.data.vertices.foreach_set('co', P.ravel()); body.data.update(); print('reshaped; most', np.linalg.norm(P - C0, axis=1).max().round(3))
