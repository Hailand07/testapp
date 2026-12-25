"""Donne leur corps aux humains d'AXIOME, à partir de MakeHuman (modèles sous CC0), et les attache au squelette des mouvements.

Usage : python outils/corps.py <makehuman/makehuman/data>   (avec le module numpy ; lancer d'abord outils/mouvements.mjs)
Écrit public/corps/corps.bin. Un seul dessin de facettes (tete.py, dessin.py) sert à tous : seules changent la place des sommets, la coiffure et les os.
Les vêtements ne sont pas ici : ce sont des tissus, taillés et portés dans src/style/tissu.ts. Le corps garde toujours son linge.
"""
import json, os, struct, sys
import numpy as np

D = sys.argv[1].rstrip('/') + '/'
ICI = os.path.dirname(os.path.abspath(__file__))
b = open(ICI + '/../public/corps/mouvements.bin', 'rb').read()
n = struct.unpack('<I', b[:4])[0]
Q = json.loads(b[4:4 + n])
OS, PARENT = Q['os'], Q['parent']
QP = np.array([r[:3] for r in Q['repos']])
I = {o: i for i, o in enumerate(OS)}
# Des aides, après les vrais os : l'épaule tourne à mi-chemin entre la clavicule et le bras, l'avant-bras prend la moitié de la torsion du poignet.
# Le haut du bras suit le bras, mais presque pas quand il tourne sur lui-même : la peau de l'épaule ne se tord pas comme un linge.
AIDES = ['epaule_l', 'epaule_r', 'torsion_l', 'torsion_r', 'haut_l', 'haut_r']
NB = len(OS) + len(AIDES)
for k, a in enumerate(AIDES): I[a] = len(OS) + k

# --- MakeHuman : sommets, groupes, poids ---
V0, G, g = [], {}, None
for l in open(D + '3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V0.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f': G.setdefault(g, []).append([int(x.split('/')[0]) - 1 for x in p[1:]])
V0 = np.array(V0)
rig = json.load(open(D + 'rigs/default.mhskel'))
poids = json.load(open(D + 'rigs/default_weights.mhw'))['weights']

def vers(nom):
    """L'os du squelette des mouvements qui porte un os de MakeHuman."""
    if '.' in nom: base, c = nom.rsplit('.', 1); c = '_' + c.lower()
    else: base, c = nom, ''
    if base.startswith('finger'):
        d, k = base[6:].split('-'); return f"{['thumb', 'index', 'middle', 'ring', 'pinky'][int(d) - 1]}_0{k}{c}"
    for debut, o in [('wrist', 'hand'), ('metacarpal', 'hand'), ('toe', 'ball'), ('foot', 'foot'), ('lowerleg', 'calf'), ('upperleg', 'thigh'), ('lowerarm02', 'torsion'), ('lowerarm', 'lowerarm'), ('upperarm01', 'haut'), ('upperarm', 'upperarm'), ('clavicle', 'clavicle'), ('shoulder', 'epaule')]:
        if base.startswith(debut): return o + c
    for debut, o in [('breast', 'spine_03'), ('pelvis', 'pelvis'), ('root', 'pelvis'), ('spine05', 'spine_01'), ('spine04', 'spine_01'), ('spine03', 'spine_02'), ('spine02', 'spine_03'), ('spine01', 'spine_03'), ('neck', 'neck_01')]:
        if base.startswith(debut): return o
    return 'head'
W0 = np.zeros((len(V0), NB))
for o, l in poids.items():
    k = I[vers(o)]
    for i, w in l: W0[i, k] += w
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)

TETE = {'spine_01': 'spine05', 'spine_02': 'spine03', 'spine_03': 'spine02', 'neck_01': 'neck01', 'head': 'head'}
for c, C in (('l', 'L'), ('r', 'R')):
    for o, m in (('clavicle', 'clavicle'), ('upperarm', 'upperarm01'), ('lowerarm', 'lowerarm01'), ('hand', 'wrist'), ('thigh', 'upperleg01'), ('calf', 'lowerleg01'), ('foot', 'foot'), ('ball', 'toe2-1')): TETE[f'{o}_{c}'] = f'{m}.{C}'
    for d, nom in enumerate(['thumb', 'index', 'middle', 'ring', 'pinky']):
        for k in (1, 2, 3): TETE[f'{nom}_0{k}_{c}'] = f'finger{d + 1}-{k}.{C}'
FIN = {f'{nom}_03_{c}': f'finger{d + 1}-3.{C}' for c, C in (('l', 'L'), ('r', 'R')) for d, nom in enumerate(['thumb', 'index', 'middle', 'ring', 'pinky'])}

def cible(V, f, w=1.0):
    """Déplace la peau vers une forme de MakeHuman. Un trait de visage donné pour l'œil ou la joue gauche vaut aussi pour la droite."""
    if '/l-' in f: cible(V, f.replace('/l-', '/r-'), w)
    q = D + 'targets/macrodetails/' + f + '.target'
    for l in open(q if os.path.exists(q) else D + 'targets/' + f + '.target'):
        p = l.split()
        if len(p) == 4 and p[0] != '#': V[int(p[0])] += w * np.array([float(x) for x in p[1:]])

def unite(v): return v / max(np.linalg.norm(v), 1e-12)
def arc(a, c):
    """La plus petite rotation qui mène a sur c."""
    a, c = unite(a), unite(c); v = np.cross(a, c); k = np.dot(a, c)
    if k < -0.9999: return -np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + k)
def quat(M):
    """La rotation M en quaternion (x, y, z, w)."""
    K = np.array([[M[0, 0] - M[1, 1] - M[2, 2], 0, 0, 0], [M[0, 1] + M[1, 0], M[1, 1] - M[0, 0] - M[2, 2], 0, 0], [M[0, 2] + M[2, 0], M[1, 2] + M[2, 1], M[2, 2] - M[0, 0] - M[1, 1], 0], [M[2, 1] - M[1, 2], M[0, 2] - M[2, 0], M[1, 0] - M[0, 1], M[0, 0] + M[1, 1] + M[2, 2]]])
    q = np.linalg.eigh(K)[1][:, -1]; return q if q[3] >= 0 else -q
def repere(d, n_):
    d = unite(d); s = unite(np.cross(n_, d)); return np.stack([d, s, np.cross(d, s)], 1)
def lisse(a, b_, x): t = np.clip((x - a) / (b_ - a), 0, 1); return t * t * (3 - 2 * t)

def tri(F): return np.array([t for f in F for t in ([f[0], f[1], f[2]], [f[0], f[2], f[3]])] if len(F[0]) == 4 else F)
def normales(V, F):
    k = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for j in range(3): np.add.at(N, F[:, j], k)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def h(i): s = np.sin(i * 127.1 + 311.7) * 43758.5453; return s - np.floor(s)

ENFANT = {'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head'}
for c in 'lr':
    ENFANT |= {f'clavicle_{c}': f'upperarm_{c}', f'upperarm_{c}': f'lowerarm_{c}', f'lowerarm_{c}': f'hand_{c}', f'hand_{c}': f'middle_01_{c}', f'thigh_{c}': f'calf_{c}', f'calf_{c}': f'foot_{c}', f'foot_{c}': f'ball_{c}'}
    for d in ['thumb', 'index', 'middle', 'ring', 'pinky']: ENFANT |= {f'{d}_01_{c}': f'{d}_02_{c}', f'{d}_02_{c}': f'{d}_03_{c}'}


import dessin
from tete import BLANC, CHEVEUX, IRIS, PARURE, PUPILLE
REFLET = 17
PEAU_ = tri(G['body']); BASE = np.unique(PEAU_)
def forme(cibles):
    """La peau entière pour une personne, pieds au sol, en mètres."""
    V = V0.copy()
    for f, w in cibles: cible(V, f, w)
    V[:, 1] -= V[BASE, 1].min(); return V * 0.1

# --- Le dessin, posé une fois pour toutes sur le corps moyen ---
MOYEN = forme([(f'{o}-{s}-young', 1 / 6) for o in ('african', 'asian', 'caucasian') for s in ('male', 'female')] + [(f'universal-{s}-young-averagemuscle-averageweight', 0.5) for s in ('male', 'female')])
# --- Les vraies jointures de la main ---
# MakeHuman pose la première jointure de chaque doigt là où la peau se sépare. Dans une vraie main elle est plus en arrière, dans la paume : c'est la bosse du poing.
# On la remet à sa place d'après la longueur des os (Buryanov et Kotiuk 2010) : la première phalange vaut tant de fois la deuxième ; pour le pouce, le métacarpien vaut 1,45 fois la phalange qui suit.
PREMIERE = {2: 1.78, 3: 1.695, 4: 1.61, 5: 1.81}
def tete(o): return rig['bones'][o]['head']
def joints(V):
    J = {k: V[i].mean(0) for k, i in rig['joints'].items()}
    for c in 'LR':
        w, j = J[tete(f'wrist.{c}')], {(d, k): J[tete(f'finger{d}-{k}.{c}')] for d in range(1, 6) for k in (1, 2, 3)}
        l = unite(j[3, 1] - w); large = j[2, 1] - j[5, 1]; dos = unite(np.cross(l, large)) * (1 if c == 'R' else -1); cote = unite(large - (large @ l) * l); L = np.linalg.norm(j[3, 1] - w)
        for d, r in PREMIERE.items():
            # Vers la base de son métacarpien, dans le poignet, juste sous le dos de la main.
            base = w + 0.3 * L * l + cote * {2: 0.12, 3: 0.02, 4: -0.08, 5: -0.17}[d] * L; u = unite(base - j[d, 1]); x = j[d, 1] - j[d, 2]; vise = r * 0.94 * np.linalg.norm(j[d, 3] - j[d, 2]); b_ = u @ x
            J[tete(f'finger{d}-1.{c}')] = j[d, 1] + u * (-b_ + np.sqrt(max(0, b_ * b_ - x @ x + vise * vise)))
        # Le pouce : sa première jointure est au poignet, la deuxième là où il se détache.
        p2 = j[1, 2] + 0.1 * (j[1, 3] - j[1, 2]); J[tete(f'finger1-2.{c}')] = p2; u = unite(w + 0.17 * L * l + cote * 0.17 * L - dos * 0.0 * L - p2); J[tete(f'finger1-1.{c}')] = p2 + u * 1.4 * np.linalg.norm(j[1, 3] - p2)
    return J
JM = joints(MOYEN)
def tenir_mains():
    """La peau suit les jointures remises en place : elle plie sur la bosse au dos de la main, un peu plus loin côté paume, et la chair entre deux doigts se partage."""
    V = MOYEN; aretes = {}
    for f in G['body']:
        for q in range(4): aretes.setdefault(f[q], set()).update((f[q - 1], f[(q + 1) % 4]))
    for c in 'LR':
        s = '_' + c.lower(); w = JM[tete(f'wrist.{c}')]; j = {(d, k): JM[tete(f'finger{d}-{k}.{c}')] for d in range(1, 6) for k in (1, 2, 3)}; H_ = I['hand' + s]
        noms = {2: 'index', 3: 'middle', 4: 'ring', 5: 'pinky'}; cols = {(d, k): I[f'{n}_0{k}{s}'] for d, n in noms.items() for k in (1, 2, 3)}
        l = unite(j[3, 1] - w); large = j[2, 1] - j[5, 1]; dos = unite(np.cross(l, large)) * (1 if c == 'R' else -1); L = np.linalg.norm(j[3, 1] - w)
        ici = [i for i in BASE if W0[i, H_] + sum(W0[i, x] for x in cols.values()) > 0.02 and (V[i] - w) @ l > 0.5 * L]; A = W0.copy()
        for i in ici:
            libre = W0[i, H_] + sum(W0[i, cols[d, 1]] for d in noms); mh = {d: sum(W0[i, cols[d, k]] for k in (1, 2, 3)) for d in noms}; tot = sum(mh.values()); q = {}; pli = {}
            for d in noms:
                u = unite(j[d, 2] - j[d, 1]); x = V[i] - j[d, 1]; lat = unite(np.cross(u, dos)); q[d] = np.exp(-((x @ lat) / (0.085 * L)) ** 2); haut = lisse(-0.06 * L, 0.06 * L, x @ dos); pli[d] = lisse(-0.09 * L + 0.05 * L * (1 - haut), 0.1 * L + 0.09 * L * (1 - haut), x @ u)
            n = sum(q.values()) or 1; pris = 0
            for d in noms: a = (q[d] / n) * (1 - min(1, tot)) + (mh[d] / tot * min(1, tot) if tot else 0); A[i, cols[d, 1]] = libre * a * pli[d]; pris += A[i, cols[d, 1]]
            A[i, H_] = libre - pris
        S_ = set(ici)
        for _ in range(2):
            B_ = A.copy()
            for i in ici:
                v = [x for x in aretes[i] if x in S_]
                if v and max(W0[i, cols[d, k]] for d in noms for k in (2, 3)) < 0.5: B_[i] = 0.5 * A[i] + 0.5 * A[v].mean(0)
            A = B_
        W0[:] = A
tenir_mains()
JUMEAU = dessin.jumeaux(V0 * 0.1, BASE)
DESSIN = dessin.Dessin(MOYEN, G['body'], JUMEAU, lambda o, q='head': JM[rig['bones'][o][q]], normales(MOYEN, PEAU_),
                       {o[:-2]: np.bincount([i for i, _ in l], [w for _, w in l], len(V0)) for o, l in poids.items() if o.endswith('.L')} | {f'finger{d}-{k}': W0[:, I[vers(f'finger{d}-{k}.L')]] for d in range(1, 6) for k in (1, 2, 3)}, {o[:-2]: (JM[b_['head']], JM[b_['tail']]) for o, b_ in rig['bones'].items() if o.endswith('.L')})
FACES = [(k, [f[0], f[j], f[j + 1]]) for k, f in zip(DESSIN.K, DESSIN.F) for j in range(1, len(f) - 1)]
SOMMETS = sorted({i for _, f in FACES for i in f}); RANG = {v: i for i, v in enumerate(SOMMETS)}

# --- Un œil : un vrai globe derrière les paupières. Pupille, iris, blanc, et un point de lumière qui ne tourne pas avec le regard ---
YEUX = [(np.unique(np.array(G[g])), s) for g, s in (('helper-l-eye', 1), ('helper-r-eye', -1))]
CERCLES = [(0.20, 6), (0.44, 8), (0.95, 10), (1.35, 10)]
def globe(V, n):
    e = V[YEUX[n][0]]; o = (e.max(0) + e.min(0)) / 2; r = (e.max(0) - e.min(0))[2] / 2; Q = []
    for a, m in CERCLES: Q += [o + r * np.array([np.sin(a) * np.sin(2 * np.pi * (j + 0.5) / m), np.sin(a) * np.cos(2 * np.pi * (j + 0.5) / m), np.cos(a)]) for j in range(m)]
    for x, y in ((0.13, 0.16), (0.28, 0.2), (0.17, 0.32)): d = unite(np.array([x, y, 1.0])); Q.append(o + r * 1.02 * d)
    return Q, o, r
def facettes_oeil():
    T, P = [], np.cumsum([0] + [m for _, m in CERCLES])
    for j in range(1, 5): T.append((PUPILLE, [0, j + 1, j]))
    for c, k in ((0, IRIS), (1, BLANC), (2, BLANC)):
        (n, m), i, j = (CERCLES[c][1], CERCLES[c + 1][1]), 0, 0
        while i < n or j < m:
            if j >= m or (i < n and (i + 1) / n <= (j + 1) / m): T.append((k, [P[c] + i % n, P[c] + (i + 1) % n, P[c + 1] + j % m])); i += 1
            else: T.append((k, [P[c] + i % n, P[c + 1] + (j + 1) % m, P[c + 1] + j % m])); j += 1
    return T + [(REFLET, [P[4], P[4] + 1, P[4] + 2])]
NO = sum(m for _, m in CERCLES) + 3
for n in (0, 1): FACES += [(k, [len(SOMMETS) + n * NO + i for i in f]) for k, f in facettes_oeil()]
TRIS = np.array([[RANG.get(i, i) if q < len(FACES) - 2 * len(facettes_oeil()) else i for i in f] for q, (_, f) in enumerate(FACES)]); GENRES = np.array([k for k, _ in FACES])
def quatre(W):
    """Quatre os au plus par sommet."""
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w = np.floor(w / w.sum(1, keepdims=True) * 255).astype(int); w[:, 0] += 255 - w.sum(1); return o, w
def tenus(n, *os_): w = np.zeros((n, NB)); w[:, [I[o] for o, _ in os_]] = [p for _, p in os_]; return w
POIDS = np.concatenate([W0[SOMMETS], tenus(2 * NO, ('head', 1))])
# Les paupières : de combien chaque sommet bouge quand l'œil se ferme.
clos = np.zeros_like(V0)
for c in ('left', 'right'): cible(clos, f'expression/units/african/eye-{c}-closure')
CLIN = [[RANG[i], *[round(float(x) * 0.1, 5) for x in clos[i]]] for i in SOMMETS if np.linalg.norm(clos[i]) > 0.004]
POITRINE = {8498: [8502, 8504, 8507, 8509, 8511, 8530, 8532]}

# --- Les cheveux : une matière à part, posée sur le crâne de chacun ---
CRANE = [f for k, f in zip(DESSIN.K, DESSIN.F) if k == 0]
# Où ils poussent se décide une seule fois, sur le corps moyen : la même lisière nette pour tous.
HM = MOYEN[SOMMETS, 1].max(); TM = JM[rig['bones']['head']['head']]; BM = JM['oris01____tail']
def au_dessus(x, y, z): return (y - TM[1]) / HM - np.interp((z - TM[2]) / HM, [-0.06, 0.0, 0.022, 0.042, 0.075], [-0.02, 0.012, 0.024, 0.047, 0.055])
HAUT = {i: au_dessus(*MOYEN[i]) for f in CRANE for i in f if MOYEN[i, 1] > TM[1] - 0.06 * HM and abs(MOYEN[i, 0]) < 0.0475 * HM}
TETE_ = np.array([f for k, f in FACES[:len(FACES) - 2 * len(facettes_oeil())] if MOYEN[f, 1].min() > TM[1] - 0.05 * HM and k != CHEVEUX])
def touche(V, o, d):
    """Le point de la tête le plus loin de `o` dans la direction `d`."""
    A, B, C = V[TETE_[:, 0]], V[TETE_[:, 1]], V[TETE_[:, 2]]; e, f = B - A, C - A; p = np.cross(d, f); k = (e * p).sum(1); k = np.where(np.abs(k) < 1e-12, 1e-12, k)
    t = o - A; u = (t * p).sum(1) / k; q = np.cross(t, e); v = (q @ d) / k; x = (f * q).sum(1) / k; ok = (u > -1e-3) & (v > -1e-3) & (u + v < 1.001) & (x > 0)
    return o + d * x[ok].max() if ok.any() else None
def chevelure(X, V, H, c):
    """`X` : la peau. Rend des lots (points, poids, facettes, genres)."""
    y0, z0 = c['tete'][1], c['tete'][2]; N = normales(V, PEAU_); lots = []
    haut = {i: y * H for i, y in HAUT.items()}
    def calotte(choix, ep, froisse, fin, pousse=(0, 0.25, -0.35)):
        """Une couche de cheveux sur les facettes choisies ; `fin` : chaque facette est repliée en quatre."""
        F = [[f[0], f[j], f[j + 1]] for f in CRANE if choix(f) for j in range(1, len(f) - 1)]
        P, ou, T = [], {}, []
        def pt(*l):
            k = tuple(sorted(l))
            if k not in ou: ou[k] = len(P); P.append((V[list(k)].mean(0), unite(N[list(k)].mean(0)), min(haut.get(i, 0) for i in k) if len(k) == 1 else np.mean([haut.get(i, 0) for i in k])))
            return ou[k]
        for a, b_, d in F:
            if fin: x, y, z = pt(a, b_), pt(b_, d), pt(d, a); T += [[pt(a), x, z], [x, pt(b_), y], [z, y, pt(d)], [x, y, z]]
            else: T.append([pt(a), pt(b_), pt(d)])
        cotes = {}
        for t in T:
            for j in range(3): cotes.setdefault(frozenset((t[j], t[j - 1])), []).append(1)
        bord = {i for k, l in cotes.items() if len(l) == 1 for i in k}
        A = []
        for i, (p, n, y) in enumerate(P):
            e = 0.0016 * H if i in bord else (0.003 + ep * (0.35 + 0.65 * lisse(0, 0.03 * H, y))) * H
            A.append(p + unite(n + np.array(pousse) * (i not in bord)) * e + (0 if i in bord else froisse * H) * (np.array([h(i), h(i + 50), h(i + 90)]) - 0.5))
        lots.append((np.array(A), tenus(len(A), ('head', 1)), T, [CHEVEUX] * len(T)))
    calotte(lambda f: all(haut.get(i, -1) > -0.006 * H for i in f), c['ep'], c.get('froisse', 0.004), c.get('fin', False), c.get('pousse', (0, 0.25, -0.35)))
    if 'barbe' in c:
        # La barbe suit la mâchoire d'une oreille à l'autre et descend sous le menton ; la moustache contourne la bouche.
        o = joints(V)['oris01____tail']; ep = c['barbe'] * H; axe = np.array([0, 0, o[2] - 0.05 * H])
        def nappe(L, m):
            T = [t for i in range(len(L) // m - 1) for j in range(m - 1) for t in ((i * m + j, i * m + m + j, i * m + j + 1), (i * m + j + 1, i * m + m + j, i * m + m + j + 1))]
            lots.append((np.array(L), tenus(len(L), ('head', 1)), T, [CHEVEUX] * len(T)))
        L, m = [], 15; vu = {}
        for i, (t, e) in enumerate([(0, 0.0), (0.12, 0.55), (0.55, 1), (0.85, 1), (1.12, 0.75), (1.02, 0.1)]):
            for j in range(m):
                a = (j / (m - 1) - 0.5) * 2 * 1.75; b_ = abs(a); d = np.array([np.sin(a), 0, np.cos(a)])
                haut_, bas_ = np.interp(b_, [0, 0.3, 0.55, 0.9, 1.4, 1.75], [-0.0105, -0.0085, 0.004, 0.006, 0.014, 0.032]) * H, np.interp(b_, [0, 0.5, 1.1, 1.75], [-0.037, -0.034, -0.022, 0.004]) * H
                y = o[1] + haut_ + (bas_ - haut_) * min(t, 0.85); q = touche(V, axe + [0, y, 0], d)
                if q is None: q = vu[j]
                vu[j] = q; e_ = ep * e * (1 + 0.25 * (j % 2) * (0 < e)) + 0.0012 * H * (i == 0)
                L.append(q + d * e_ * (0.35 if i == 5 else 1) - d * (0.012 * H if i == 5 else 0) + [0, (bas_ - haut_) * max(0, t - 0.85) - ep * 0.6 * max(0, t - 0.5) * np.exp(-3 * a * a), 0])
        nappe(L, m); L, m = [], 9
        for i, e in enumerate((0, 1, 0.3)):
            for j in range(m):
                x = (j / (m - 1) - 0.5) * 2; y = np.interp(abs(x), [0, 0.5, 0.8, 1], [[0.0115, 0.0105, 0.004, -0.010], [0.0085, 0.0075, 0.0005, -0.011], [0.0065, 0.0055, -0.002, -0.012]][i]) * H
                q = touche(V, np.array([x * 0.0215 * H, o[1] + y, o[2] - 0.05 * H]), np.array([0, 0, 1.0])); L.append(q + np.array([x * 0.3, 0, 1]) * (0.001 * H + 0.35 * ep * e))
        nappe(L, m)
    def meche(C, R, m, genre=lambda i: CHEVEUX, plat=1.0, poids=None):
        """Un long pli qui suit les points `C`, de rayons `R`, à `m` côtés."""
        A, w, T, g = [], [], [], []
        for i, (p, r) in enumerate(zip(C, R)):
            d = unite(C[min(i + 1, len(C) - 1)] - C[max(i - 1, 0)]); u = unite(np.cross(d, [0.05, 0.1, 1.0])); v = np.cross(d, u)
            for j in range(m): an = 2 * np.pi * (j + 0.5 * (i % 2)) / m; A.append(p + r * (np.cos(an) * u + np.sin(an) * v * plat)); w.append(poids(i / (len(C) - 1)) if poids else tenus(1, ('head', 1))[0])
        for i in range(len(C) - 1):
            for j in range(m): a0, a1, b0, b1 = i * m + j, i * m + (j + 1) % m, i * m + m + j, i * m + m + (j + 1) % m; T += [(a0, a1, b0), (a1, b1, b0)]; g += [genre(i)] * 2
        for s in (0, (len(C) - 1) * m):
            for j in range(1, m - 1): T.append((s, s + j + 1, s + j) if s == 0 else (s, s + j, s + j + 1)); g.append(genre(0))
        lots.append((np.array(A), np.array(w), T, g))
    def chute(t): s = lisse(0.25, 1, t); return tenus(1, ('head', 1 - s), ('neck_01', s * 0.35), ('spine_03', s * 0.65))[0]
    if 'tresses' in c:
        n, long = c['tresses']
        for q in range(n):
            a = (q / (n - 1) - 0.5) * 3.7; b0 = np.array([np.sin(a) * 0.041 * H, y0 + 0.03 * H, z0 + 0.008 * H - np.cos(a) * 0.05 * H]); l = long * H * (1 - 0.18 * abs(a) / 1.85)
            C = [b0 + np.array([b0[0] * 0.35 * t, -l * t, -0.012 * H * np.sin(np.pi * min(1, t * 1.1)) + 0.004 * H * t]) for t in np.linspace(0, 1, 7)]
            meche(C, [0.0085 * H * (1.12 - 0.5 * t) * (1.15 if i % 2 else 0.88) for i, t in enumerate(np.linspace(0, 1, 7))], 4, lambda i: PARURE if i == 5 else CHEVEUX, 1, chute)
    if 'chignon' in c:
        r = c['chignon'] * H; o = np.array([0, y0 + 0.088 * H, z0 - 0.035 * H]); C = [o + r * np.array([0, 0.75, -0.66]) * k for k in (-0.8, -0.35, 0.25, 0.75, 1.0)]
        meche(C, [r * k for k in (0.62, 0.98, 1.02, 0.68, 0.24)], 7)
    if 'long' in c:
        # Une nappe de cheveux lisses, pliée en longues bandes, qui tombe derrière les oreilles.
        m = 9; L = []
        for i, t in enumerate(np.linspace(0, 1, 6)):
            for j in range(m):
                a = (j / (m - 1) - 0.5) * 2.9; r = 1.06 + 0.10 * t + (0.05 if j % 2 else -0.02) * (0.3 + t)
                L.append([np.sin(a) * 0.048 * H * r, y0 + (0.045 - (0.045 + c['long']) * t) * H - 0.006 * H * h(i * 9 + j) * (t > 0.9), z0 + 0.004 * H - np.cos(a) * (0.062 - 0.012 * lisse(0.3, 0.7, t)) * H * r])
        T = [t for i in range(5) for j in range(m - 1) for t in ((i * m + j, i * m + j + 1, i * m + m + j), (i * m + j + 1, i * m + m + j + 1, i * m + m + j))]
        lots.append((np.array(L), np.array([chute(i // m / 5) for i in range(len(L))]), T, [CHEVEUX] * len(T)))
    return lots

def naitre(nom, cibles, traits=(), coiffure=None):
    V = forme(list(cibles) + list(traits) + [('mouth/mouth-angles-up', 0.45)])
    # Une poitrine lisse, sans détail, pour tous.
    for i, l in POITRINE.items():
        for a, m in ((i, l), (JUMEAU[i], [JUMEAU[j] for j in l])): V[a] = V[m].mean(0) + 0.35 * (V[a] - V[m].mean(0))
    J = joints(V); H = V[SOMMETS, 1].max()
    P = np.zeros((len(OS), 3))
    for o, m in TETE.items(): P[I[o]] = J[rig['bones'][m]['head']]
    # Le bassin se place par rapport aux hanches comme dans le squelette des mouvements.
    hanches = (P[I['thigh_l']] + P[I['thigh_r']]) / 2
    P[I['pelvis']] = hanches + (QP[I['pelvis']] - (QP[I['thigh_l']] + QP[I['thigh_r']]) / 2) * hanches[1] / QP[I['thigh_l']][1]
    X, yeux = [V[SOMMETS]], []
    for n in (0, 1): q, o, r = globe(V, n); X.append(np.array(q)); yeux.append([round(float(x), 5) for x in (*o, r)])
    X = np.concatenate(X)
    lots = chevelure(X, V, H, dict(coiffure, tete=P[I['head']])) if coiffure else []
    # --- Du squelette (bras en croix) au repos de MakeHuman (bras à demi baissés) : la peau n'est pliée qu'une fois, depuis sa forme naturelle ---
    De = [np.eye(3)] * len(OS)
    for i, o in enumerate(OS):
        p = PARENT[i]
        base = De[p] if p >= 0 else np.eye(3)
        if o in ENFANT and not o.startswith(('pelvis', 'spine', 'neck', 'clavicle')):
            e = I[ENFANT[o]]
            if o.startswith('hand'):
                c = o[-1]; f = lambda A: repere(A[I['middle_01_' + c]] - A[i], np.cross(A[I['index_01_' + c]] - A[i], A[I['pinky_01_' + c]] - A[i]))
                De[i] = f(QP) @ f(P).T
            else: De[i] = arc(base @ (P[e] - P[i]), QP[e] - QP[i]) @ base
        elif o in FIN: De[i] = De[p]
        elif o.startswith('ball'): De[i] = De[p]
        else: De[i] = base
    A, W, T, g = [], [], [], []; k = len(X)
    for a, w, t, q in lots: A.append(a); W.append(w); T += [[i + k for i in f] for f in t]; g += q; k += len(a)
    A, (o4, w8) = (np.concatenate(A), quatre(np.concatenate(W))) if lots else (np.zeros((0, 3)), (np.zeros((0, 4), int),) * 2)
    print(f'{nom:9} haut {H:.3f}  facettes {len(TRIS)} + {len(T)} de cheveux')
    d = dict(nom=nom, haut=round(float(H), 4), plus=len(A), facettes=len(T), yeux=yeux, os=[[round(float(x), 5) for x in [*P[i], *quat(De[i])]] for i in range(len(OS))])
    return d, np.round(np.concatenate([X, A]) / 2 * 32767).astype('<i2'), o4, w8, np.array(T, int).reshape(-1, 3), np.array(g, int)

U = 'universal-{}-{}-{}muscle-{}weight'
def gens(sexe, age, origines, muscle=0.0, poids=0.0, ideal=0.5):
    """`muscle` et `poids` vont de -1 à 1 ; les origines se mêlent librement."""
    m, p = ('max' if muscle > 0 else 'min', abs(muscle)), ('max' if poids > 0 else 'min', abs(poids)); L = [(f'{o}-{sexe}-{age}', w) for o, w in origines.items()]
    for a, x in (('average', 1 - m[1]), m):
        for b_, y in (('average', 1 - p[1]), p):
            if x * y > 0: L.append((U.format(sexe, age, a, b_), x * y))
    return L + ([(f'proportions/{sexe}-{age}-averagemuscle-averageweight-idealproportions', ideal)] if ideal else [])
A_, S_, C_ = 'african', 'asian', 'caucasian'
CORPS = [
    dict(nom='homme', cibles=gens('male', 'young', {A_: 1}, 0.4), traits=[('head/head-oval', 0.5), ('nose/nose-scale-horiz-decr', 0.25), ('cheek/l-cheek-bones-incr', 0.4), ('chin/chin-width-incr', 0.3)], coiffure=dict(ep=0.012, fin=True)),
    dict(nom='homme2', cibles=gens('male', 'young', {S_: 0.8, A_: 0.2}, 0.1, -0.2), traits=[('head/head-diamond', 0.4), ('eyes/l-eye-corner2-up', 0.4), ('nose/nose-scale-vert-incr', 0.25)], coiffure=dict(ep=0.016, fin=True, chignon=0.024, froisse=0.002)),
    dict(nom='homme3', cibles=gens('male', 'old', {A_: 0.7, C_: 0.3}, -0.1, 0, 0), traits=[('nose/nose-hump-incr', 0.4), ('head/head-rectangular', 0.4), ('cheek/l-cheek-inner-decr', 0.4)], coiffure=dict(ep=0.005, barbe=0.014)),
    dict(nom='homme4', cibles=gens('male', 'young', {C_: 0.75, S_: 0.25}, 0.2, 0.15), traits=[('nose/nose-hump-incr', 0.5), ('chin/chin-prominent-incr', 0.3), ('head/head-square', 0.35)], coiffure=dict(ep=0.024, fin=True, froisse=0.012, barbe=0.007)),
    dict(nom='femme', cibles=gens('female', 'young', {A_: 1}), traits=[('head/head-oval', 0.5), ('nose/nose-scale-horiz-decr', 0.3), ('eyes/l-eye-scale-incr', 0.3), ('cheek/l-cheek-bones-incr', 0.4)], coiffure=dict(ep=0.008, froisse=0.001, tresses=(11, 0.17))),
    dict(nom='femme2', cibles=gens('female', 'young', {A_: 0.75, C_: 0.25}, 0.3, 0.2), traits=[('head/head-round', 0.4), ('mouth/mouth-upperlip-volume-incr', 0.3), ('eyes/l-eye-corner2-up', 0.4)], coiffure=dict(ep=0.05, fin=True, froisse=0.013, pousse=(0, 0.3, -0.1))),
    dict(nom='femme3', cibles=gens('female', 'young', {S_: 0.85, C_: 0.15}, 0, -0.2), traits=[('head/head-invertedtriangular', 0.35), ('eyes/l-eye-scale-incr', 0.2)], coiffure=dict(ep=0.012, froisse=0.001, long=0.17)),
    dict(nom='femme4', cibles=gens('female', 'old', {A_: 0.4, S_: 0.2, C_: 0.4}, 0, 0.1, 0), traits=[('cheek/l-cheek-bones-incr', 0.5), ('nose/nose-point-down', 0.3)], coiffure=dict(ep=0.012, froisse=0.002, chignon=0.03)),
    dict(nom='enfant', cibles=[(f, w / 2) for s in ('male', 'female') for f, w in gens(s, 'child', {A_: 1}, 0, 0, 0)], traits=[('eyes/l-eye-scale-incr', 0.3)], coiffure=dict(ep=0.026, fin=True, froisse=0.014, pousse=(0, 0.3, -0.1))),
    dict(nom='marcheur', cibles=[(f, w / 2) for s in ('male', 'female') for f, w in gens(s, 'young', {A_: 0.34, S_: 0.33, C_: 0.33}, 0, -0.3, 1)], traits=[('head/head-oval', 0.6)]),
]
if __name__ == '__main__':
    voulus = sys.argv[2].split(',') if len(sys.argv) > 2 else None
    blocs, k = [], 0
    def ranger(d, **l):
        global k
        for cle, a in l.items(): x = a.tobytes(); x += b'\0' * (-len(x) % 4); d[cle] = k; k += len(x); blocs.append(x)
        return d
    o4, w8 = quatre(POIDS)
    commun = ranger(dict(sommets=len(POIDS), facettes=len(TRIS), clin=CLIN, oeil=[len(SOMMETS), NO, NO - 3]), o=o4.astype('u1'), w=w8.astype('u1'), t=TRIS.astype('<u2'), g=GENRES.astype('u1'))
    G_ = []
    for c in CORPS:
        if voulus and c['nom'] not in voulus: continue
        d, X, o4, w8, T, g = naitre(**c); G_.append(ranger(d, p=X, o=o4.astype('u1'), w=w8.astype('u1'), t=T.astype('<u2'), g=g.astype('u1')))
    j = json.dumps(dict(commun=commun, gens=G_), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(ICI + '/../public/corps/corps.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blocs))
    print(round((k + len(j)) / 1024), 'Ko')
