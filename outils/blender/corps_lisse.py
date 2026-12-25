"""Le corps lisse : la peau entière de MakeHuman (13 000 points au lieu de 2 200), avec l'anatomie mesurée par anatomie.py.

Usage : python corps_lisse.py <makehuman/makehuman/data> <anatomie.npz>
Écrit public/corps/corps-lisse.bin, au même format que corps.bin (corps.py) : le même squelette et les mêmes gestes le mènent.
"""
import json, os, struct, sys
A = sys.argv[1:]; ICI = os.path.dirname(os.path.abspath(__file__)); sys.argv = ['corps.py', A[0], 'aucun']; sys.path.insert(0, ICI + '/..')
import corps as C, numpy as np
from scipy.spatial import cKDTree
Z = np.load(A[1]); QUADS = np.array(C.G['body']); PEAU, LEVRES, CHEVEUX = 0, 1, 5

# --- La couleur de chaque facette : celle du dessin d'origine, au même endroit du corps ---
FL = [(k, f) for k, f in zip(C.DESSIN.K, C.DESSIN.F)]; P, K = [], []
for k, f in FL:
    q = C.MOYEN[f]
    for t in (np.linspace(0, 1, 6)):
        for u in np.linspace(0, 1, 6):
            if len(f) == 4: P.append((1 - t) * ((1 - u) * q[0] + u * q[1]) + t * ((1 - u) * q[3] + u * q[2])); K.append(k)
            elif t + u <= 1.001: P.append(q[0] + t * (q[1] - q[0]) + u * (q[2] - q[0])); K.append(k)
centres = C.MOYEN[QUADS].mean(1); GQ = np.array(K)[cKDTree(np.array(P)).query(centres)[1]]
C.SOMMETS[:] = sorted(C.BASE.tolist()); C.RANG.clear(); C.RANG.update({v: i for i, v in enumerate(C.SOMMETS)})

# --- Les cheveux : ras, la lisière au-dessus du front, dégagée aux tempes et autour des oreilles. La peau du crâne se teinte dessous : le bord se fond ---
OREILLE = np.zeros_like(C.V0); C.cible(OREILLE, 'ears/l-ear-scale-incr'); OREILLE = np.linalg.norm(OREILLE, axis=1) > 0.045; OREILLE &= np.abs(C.MOYEN[:, 0]) > 0.069
def lisiere(p):
    x, y, z = p; H = C.HM; u = (z - C.TM[2]) / H; w = abs(x) / H
    # Hauteur de la lisière au-dessus de la base du crâne : nuque, derrière l'oreille, patte, tempe, front.
    bas = np.interp(u, [-0.06, -0.02, 0.004, 0.016, 0.03, 0.045, 0.075], [-0.012, 0.004, 0.022, 0.018, 0.034, 0.054, 0.066]); return (y - C.TM[1]) / H - bas - 0.006 * np.clip((w - 0.022) / 0.02, 0, 1) * (u > 0.03)
HAUT = {int(i): lisiere(C.MOYEN[i]) for i in np.unique(QUADS) if C.MOYEN[i, 1] > C.TM[1] - 0.06 * C.HM and abs(C.MOYEN[i, 0]) < 0.0475 * C.HM and not OREILLE[i]}
chevelus = np.array([min(HAUT.get(int(i), -1) for i in f) > 0 for f in QUADS]); GQ[(GQ == CHEVEUX) & ~chevelus] = PEAU; GQ[chevelus] = CHEVEUX
C.CRANE[:] = [list(map(int, f)) for f in QUADS[chevelus]]; C.HAUT.clear(); C.HAUT.update({i: y - 0.004 for i, y in HAUT.items()})

# --- Des yeux ronds ---
CERCLES = [(0.20, 20), (0.44, 28), (0.95, 28), (1.35, 28)]; C.CERCLES[:] = CERCLES; NO = sum(m for _, m in CERCLES) + 3; C.NO = NO
def oeil():
    T, D = [], np.cumsum([0] + [m for _, m in CERCLES])
    for j in range(1, CERCLES[0][1] - 1): T.append((C.PUPILLE, [0, j + 1, j]))
    for c, k in ((0, C.IRIS), (1, C.BLANC), (2, C.BLANC)):
        n, m, i, j = CERCLES[c][1], CERCLES[c + 1][1], 0, 0
        while i < n or j < m:
            if j >= m or (i < n and (i + 1) / n <= (j + 1) / m): T.append((k, [D[c] + i % n, D[c] + (i + 1) % n, D[c + 1] + j % m])); i += 1
            else: T.append((k, [D[c] + i % n, D[c + 1] + (j + 1) % m, D[c + 1] + j % m])); j += 1
    return T + [(C.REFLET, [D[4], D[4] + 1, D[4] + 2])]
FACES = [(int(k), [C.RANG[int(f[s])] for s in t]) for k, f in zip(GQ, QUADS) for t in ((0, 1, 2), (0, 2, 3))]
N = len(C.SOMMETS)
for e in (0, 1): FACES += [(k, [N + e * NO + int(i) for i in f]) for k, f in oeil()]
C.TRIS = np.array([f for _, f in FACES]); GENRES = np.array([k for k, _ in FACES])
POIDS = np.concatenate([C.W0[C.SOMMETS], C.tenus(2 * NO, ('head', 1))])
CLIN = [[C.RANG[i], *[round(float(x) * 0.1, 5) for x in C.clos[i]]] for i in C.SOMMETS if np.linalg.norm(C.clos[i]) > 0.004]

forme = C.forme
ARETES = {}
for q in QUADS:
    for s in range(4): ARETES.setdefault(int(q[s]), set()).update((int(q[s - 1]), int(q[(s + 1) % 4])))
def lisser_poitrine(V):
    """Une poitrine lisse, sans détail, pour tous."""
    for c in (8457, C.JUMEAU[8457]):
        ici = [int(i) for i in C.BASE if np.linalg.norm(C.MOYEN[i] - C.MOYEN[c]) < 0.032]
        for _ in range(60): V[ici] = np.array([V[list(ARETES[i])].mean(0) for i in ici])
    return V
chevelure = C.chevelure
def lisiere_douce(X, V, H, c):
    """La lisière des cheveux suit une ligne souple, pas le bord des facettes."""
    lots = chevelure(X, V, H, c)
    for A, _, T, _ in lots:
        n = {}
        for t in T:
            for s in range(3): n[frozenset((t[s], t[s - 1]))] = n.get(frozenset((t[s], t[s - 1])), 0) + 1
        v = {}
        for k, m in n.items():
            if m == 1: a, b = k; v.setdefault(a, []).append(b); v.setdefault(b, []).append(a)
        l = [i for i in v if len(v[i]) == 2]
        for _ in range(10): A[l] = np.array([0.5 * A[i] + 0.25 * (A[v[i][0]] + A[v[i][1]]) for i in l])
    return lots
C.chevelure = lisiere_douce; C.POITRINE.clear()
def avec_anatomie(cibles):
    V = forme(cibles); V[Z['base']] += Z['homme'] * C.ANATOMIE; return lisser_poitrine(V)
C.forme = avec_anatomie; C.ANATOMIE = 1.0
def creux(X, T):
    """La part du ciel que voit chaque point de la peau, au repos : Blender lance soixante-douze rayons autour de chacun."""
    import bpy; from mathutils import Vector; from mathutils.bvhtree import BVHTree
    F = np.r_[C.TRIS, T.reshape(-1, 3)]; n = len(POIDS); B = BVHTree.FromPolygons([Vector(x) for x in X], F.tolist()); A = C.normales(X[:n], C.TRIS)
    i = np.arange(72) + 0.5; z = np.sqrt(1 - i / 72); a = i * 2.39996; D = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1); r = np.zeros(n)
    for k in range(n):
        w = A[k]; u = C.unite(np.cross(w, [0.31, 0.87, 0.39])); v = np.cross(w, u); o = Vector(X[k] + w * 0.0015); vus = 0.0
        for d in D @ np.stack([u, v, w]): h = B.ray_cast(o, Vector(d), 0.22); vus += 1 if h[0] is None else (h[3] / 0.22) ** 0.7
        r[k] = vus / 72
    r[N:] = 1
    # Des cheveux crépus : de petites touffes claires et sombres.
    r = np.r_[np.clip(r * 1.08, 0, 1), 0.5 + 0.5 * np.array([C.h(k * 1.7) for k in range(len(X) - n)])]
    return np.round(np.clip(r, 0, 1) * 255).astype('u1')
if __name__ == '__main__':
    blocs, k = [], 0
    def ranger(d, **l):
        global k
        for cle, a in l.items(): x = a.tobytes(); x += b'\0' * (-len(x) % 4); d[cle] = k; k += len(x); blocs.append(x)
        return d
    o4, w8 = C.quatre(POIDS)
    commun = ranger(dict(sommets=len(POIDS), facettes=len(C.TRIS), clin=CLIN, oeil=[N, NO, NO - 3]), o=o4.astype('u1'), w=w8.astype('u1'), t=C.TRIS.astype('<u2'), g=GENRES.astype('u1'))
    c = dict(C.CORPS[0]); c['coiffure'] = dict(ep=0.0045, fin=True, froisse=0.0016, pousse=(0, 0.1, -0.1))
    d, X, o4, w8, T, g = C.naitre(**c); G = [ranger(d, c=creux(X / 32767 * 2, T), p=X, o=o4.astype('u1'), w=w8.astype('u1'), t=T.astype('<u2'), g=g.astype('u1'))]
    j = json.dumps(dict(commun=commun, gens=G), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(ICI + '/../../public/corps/corps-lisse.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blocs)); print(N, len(C.TRIS), round((k + len(j)) / 1024), 'Ko')
