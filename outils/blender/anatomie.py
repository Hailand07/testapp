"""Donne à nos corps l'anatomie des corps réalistes de Blender Studio (« Human Base Meshes », CC0), sans toucher au visage, aux mains ni aux pieds.

Usage : python anatomie.py <makehuman/makehuman/data> <human_base_meshes_bundle.blend> <sortie.npz>   (modules bpy, numpy, scipy, torch)
1. On plie notre squelette jusqu'à ce que notre peau épouse le corps réaliste : une rotation et une longueur par os.
2. On mesure ce qui sépare encore les deux peaux, on l'adoucit, et on le ramène à notre pose de repos : c'est l'anatomie, en écarts par sommet, qui convient à tous les corps du même dessin.
"""
import sys, os
A = sys.argv[1:]; ICI = os.path.dirname(os.path.abspath(__file__)); sys.argv = ['corps.py', A[0], 'aucun']; sys.path.insert(0, ICI + '/..')
import corps as C, numpy as np, torch, bpy
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix, diags
OS = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [f'{o}_{c}' for c in 'lr' for o in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')]
PARENT = {'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01'}
for c in 'lr': PARENT |= {f'clavicle_{c}': 'spine_03', f'upperarm_{c}': f'clavicle_{c}', f'lowerarm_{c}': f'upperarm_{c}', f'hand_{c}': f'lowerarm_{c}', f'thigh_{c}': 'pelvis', f'calf_{c}': f'thigh_{c}', f'foot_{c}': f'calf_{c}'}
def vers(o):
    """Doigts, orteils et os d'appoint comptent avec l'os qui les porte."""
    for a, b in (('epaule', 'upperarm'), ('haut', 'upperarm'), ('torsion', 'lowerarm'), ('ball', 'foot')):
        if o.startswith(a): return b + o[-2:]
    return o if o in OS else 'hand' + o[-2:]
NOMS = C.OS + C.AIDES
W = np.zeros((len(C.V0), len(OS)))
for i, o in enumerate(NOMS): W[:, OS.index(vers(o))] += C.W0[:, i]
QUADS = np.array(C.G['body']); BASE = np.unique(QUADS); RANG = np.full(len(C.V0), -1); RANG[BASE] = np.arange(len(BASE)); Q = RANG[QUADS]; n = len(BASE)
a = np.concatenate([Q[:, [k, (k + 1) % 4]] for k in range(4)]); M = csr_matrix((np.ones(2 * len(a)), (np.r_[a[:, 0], a[:, 1]], np.r_[a[:, 1], a[:, 0]])), (n, n)); M.data[:] = 1; L = diags(1 / np.asarray(M.sum(1)).ravel()) @ M
def normales(V, q): t = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; return C.normales(V, t)

def modele(sexe):
    with bpy.data.libraries.load(A[1]) as (x, y): y.objects = [f'GEO-body_{sexe}_realistic']
    o = y.objects[0]; V = np.array([v.co for v in o.data.vertices]); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
    return V - [0, V[:, 1].min(), 0], C.normales(V, np.array([t for p in o.data.polygons for t in [[p.vertices[0], p.vertices[i], p.vertices[i + 1]] for i in range(1, len(p.vertices) - 1)]]))

def anatomie(sexe, corps):
    V = C.forme(list(corps['cibles']) + list(corps['traits']))[BASE]; Vtot = C.forme(list(corps['cibles']) + list(corps['traits'])); J_ = C.joints(Vtot); T, NT = modele(sexe); T = T * (V[:, 1].max() / T[:, 1].max())
    J = np.array([J_[C.rig['bones'][C.TETE[o]]['head']] if o in C.TETE else 0 * V[0] for o in OS]); J[0] = (J[OS.index('thigh_l')] + J[OS.index('thigh_r')]) / 2
    w = torch.tensor(W[BASE]).float(); v = torch.tensor(V).float(); j = torch.tensor(J).float(); cible = torch.tensor(T).float(); par = [OS.index(PARENT[o]) if o in PARENT else -1 for o in OS]
    r = torch.zeros(len(OS), 3, requires_grad=True); s = torch.zeros(len(OS), requires_grad=True); tr = torch.zeros(3, requires_grad=True)
    def plier():
        K = torch.zeros(len(OS), 3, 3); K = K.index_put((torch.arange(len(OS))[:, None], torch.tensor([[2, 0, 1]]), torch.tensor([[1, 2, 0]])), r) - K.index_put((torch.arange(len(OS))[:, None], torch.tensor([[1, 2, 0]]), torch.tensor([[2, 0, 1]])), r)
        R = torch.linalg.matrix_exp(K); G, O = [], []
        for i, p in enumerate(par):
            if p < 0: G.append(R[i]); O.append(j[i] + tr)
            else: G.append(G[p] @ R[i]); O.append(O[p] + G[p] @ ((j[i] - j[p]) * torch.exp(s[p])))
        G = torch.stack(G); O = torch.stack(O); return G * torch.exp(s)[:, None, None], O
    def peau(G, O): return torch.einsum('vb,bvk->vk', w, torch.einsum('bkl,bvl->bvk', G, v[None] - j[:, None]) + O[:, None])
    opt = torch.optim.Adam([r, s, tr], 0.02); arbre = cKDTree(T)
    for k in range(420):
        if k == 240: opt.param_groups[0]['lr'] = 0.006
        G, O = plier(); P = peau(G, O)
        if k % 3 == 0:
            with torch.no_grad(): d1, i1 = arbre.query(P.numpy()); d2, i2 = cKDTree(P.numpy()).query(T)
        e = ((P - cible[i1]) ** 2).sum(1); f = ((P[i2] - cible) ** 2).sum(1); g = lambda x: (x / (x + 0.03 ** 2)).mean() if k > 120 else x.mean() * 200
        cout = g(e) + g(f) + 0.004 * (r ** 2).mean() + 0.05 * (s ** 2).mean(); opt.zero_grad(); cout.backward(); opt.step()
    with torch.no_grad(): G, O = plier(); P = peau(G, O).numpy(); G = G.numpy()
    print(sexe, 'écart moyen après pliage %.1f mm' % (1000 * arbre.query(P)[0].mean()), {o: round(float(np.exp(x)), 2) for o, x in zip(OS, s.detach().numpy()) if o[-2:] != '_r'})
    # --- L'écart qui reste, le long de la peau ---
    D = np.zeros_like(P); X = P.copy(); K = 12
    for tour in range(6):
        N = normales(X, Q); d, i = arbre.query(X, k=K); ok = (NT[i] * N[:, None]).sum(2) > 0.5; g = np.exp(-(d / 0.012) ** 2) * ok + 1e-12; e = ((T[i] - X[:, None]) * NT[i]).sum(2); h = (g * e).sum(1) / g.sum(1); h[~ok.any(1)] = 0; h = np.clip(h, -0.03, 0.03); q = N * h[:, None]
        for _ in range((60, 40, 25, 14, 8, 5)[tour]): q = 0.5 * q + 0.5 * (L @ q)
        X = X + q; D += q
    # Le visage, les mains, les pieds et l'entrejambe restent les nôtres : la jonction se fait en douceur.
    m = 1 - W[BASE][:, [OS.index(x) for x in ('head', 'hand_l', 'hand_r', 'foot_l', 'foot_r')]].sum(1); h = V[:, 1].max(); bas = J[OS.index('thigh_l'), 1]
    m *= 1 - np.exp(-((V[:, 1] - bas + 0.045 * h) / (0.045 * h)) ** 2) * (np.abs(V[:, 0]) < 0.045 * h) * (V[:, 2] > 0); m = np.clip(m, 0, 1)
    for _ in range(8): m = np.minimum(m, L @ m) if _ < 4 else 0.5 * m + 0.5 * (L @ m)
    m *= 1 - 0.3 * W[BASE][:, [OS.index('lowerarm_l'), OS.index('lowerarm_r')]].sum(1)
    B = np.einsum('vb,bkl->vkl', W[BASE], G); E = np.einsum('vkl,vl->vk', np.linalg.inv(B), D * m[:, None])
    print('anatomie : %.1f mm en moyenne, %.1f au plus' % (1000 * np.linalg.norm(E, axis=1).mean(), 1000 * np.linalg.norm(E, axis=1).max()))
    # Des deux côtés pareil.
    ju = np.array([RANG[C.JUMEAU[i]] for i in BASE]); E = (E + E[ju] * [-1, 1, 1]) / 2
    return E, P, X, T
r = {}
E, P, X, T = anatomie('male', C.CORPS[0]); r['homme'] = E; np.savez(A[2], base=BASE, homme=E, P=P, X=X, T=T)
