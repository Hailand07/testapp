"""Plie les corps d'AXIOME à partir de MakeHuman (modèles sous CC0) et les attache au squelette des mouvements.

Usage : python outils/corps.py <makehuman/makehuman/data>   (avec les modules bpy et numpy ; lancer d'abord outils/mouvements.mjs)
Écrit public/corps/corps.bin. Rien n'y est caché : chaque corps est une seule peau à facettes, habillée, avec ses os et ses poids.
"""
import json, os, struct, sys
import numpy as np
import bpy, bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Matrix, Vector

D = sys.argv[1].rstrip('/') + '/'
ICI = os.path.dirname(os.path.abspath(__file__))
b = open(ICI + '/../public/corps/mouvements.bin', 'rb').read()
n = struct.unpack('<I', b[:4])[0]
Q = json.loads(b[4:4 + n])
OS, PARENT = Q['os'], Q['parent']
QP = np.array([r[:3] for r in Q['repos']])
I = {o: i for i, o in enumerate(OS)}
# Des aides, après les vrais os : l'épaule tourne à mi-chemin entre la clavicule et le bras, l'avant-bras prend la moitié de la torsion du poignet.
AIDES = ['epaule_l', 'epaule_r', 'torsion_l', 'torsion_r']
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
    for debut, o in [('wrist', 'hand'), ('metacarpal', 'hand'), ('toe', 'ball'), ('foot', 'foot'), ('lowerleg', 'calf'), ('upperleg', 'thigh'), ('lowerarm02', 'torsion'), ('lowerarm', 'lowerarm'), ('upperarm', 'upperarm'), ('clavicle', 'clavicle'), ('shoulder', 'epaule')]:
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
    for l in open(D + 'targets/macrodetails/' + f + '.target'):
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
    q = Matrix(M.tolist()).to_quaternion(); return q.x, q.y, q.z, q.w
def repere(d, n_):
    d = unite(d); s = unite(np.cross(n_, d)); return np.stack([d, s, np.cross(d, s)], 1)
def lisse(a, b_, x): t = np.clip((x - a) / (b_ - a), 0, 1); return t * t * (3 - 2 * t)

def maillage(V, F):
    m = bpy.data.meshes.new('m'); m.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in f) for f in F]); m.validate(); m.update()
    o = bpy.data.objects.new('m', m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; return o
def lire(o):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.calc_loop_triangles()
    V = np.array([v.co[:] for v in m.vertices]); F = np.array([t.vertices[:] for t in m.loop_triangles]); e.to_mesh_clear(); return V, F
def menage(V, F, seul=False):
    """Retire les sommets inutiles ; `seul` : ne garde que le plus grand morceau."""
    if seul:
        p = list(range(len(V)))
        def r(i):
            while p[i] != i: p[i] = p[p[i]]; i = p[i]
            return i
        for a, b_, c in F: p[r(a)] = r(b_); p[r(b_)] = r(c)
        q = np.array([r(a) for a in F[:, 0]]); k = np.bincount(q).argmax(); F = F[q == k]
    u, inv = np.unique(F, return_inverse=True); return V[u], inv.reshape(-1, 3)
def reduire(V, F, combien, loupe=None):
    """Garde les facettes qui comptent. `loupe` : la même peau, agrandie là où l'on veut plus de finesse."""
    L = V if loupe is None else loupe
    o = maillage(L, F)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = combien / len(F); m.use_collapse_triangulate = True
    A, B = lire(o); bpy.data.objects.remove(o)
    if loupe is None: return A, B
    arbre = BVHTree.FromPolygons([Vector(v) for v in L], [tuple(f) for f in F])
    R = np.zeros_like(A)
    for i, x in enumerate(A):
        q, _, k, _ = arbre.find_nearest(Vector(x)); t = F[k]; M = np.stack([L[t[1]] - L[t[0]], L[t[2]] - L[t[0]]], 1)
        u, v = np.clip(np.linalg.lstsq(M, np.array(q) - L[t[0]], rcond=None)[0], 0, 1); R[i] = V[t[0]] * (1 - u - v) + V[t[1]] * u + V[t[2]] * v
    return R, B
def symetrie(V, F, pres):
    """Une moitié, puis son reflet : le visage et le corps sont droits."""
    V = V.copy(); V[np.abs(V[:, 0]) < pres, 0] = 0
    o = maillage(V, F); m = o.modifiers.new('s', 'MIRROR'); m.use_axis[0] = True; m.use_bisect_axis[0] = True; m.use_mirror_merge = True; m.merge_threshold = pres / 4; m.bisect_threshold = 1e-5
    r = lire(o); bpy.data.objects.remove(o); return r
def couper(V, F, o, n_, garder=True):
    """Coupe net selon un plan ; `garder` : on garde les deux côtés, sinon seulement celui d'où vient la normale."""
    b = bmesh.new(); vs = [b.verts.new(v) for v in V]
    for f in F: b.faces.new([vs[i] for i in f])
    bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=1e-4, plane_co=Vector(o), plane_no=Vector(n_), clear_outer=not garder)
    bmesh.ops.triangulate(b, faces=b.faces[:]); b.verts.index_update()
    r = np.array([v.co[:] for v in b.verts]), np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); return r
def tisser(V, F, taille):
    o = maillage(V, F); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = taille; m.adaptivity = 0
    r = lire(o); bpy.data.objects.remove(o); return r
def tri(F): return np.array([t for f in F for t in ([f[0], f[1], f[2]], [f[0], f[2], f[3]])] if len(F[0]) == 4 else F)
def normales(V, F):
    k = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for j in range(3): np.add.at(N, F[:, j], k)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def h(i): s = np.sin(i * 127.1 + 311.7) * 43758.5453; return s - np.floor(s)

PEAU, LEVRES, BLANC, IRIS, SOURCIL, CHEVEUX, TISSU, BORD, CEINTURE, PARURE = range(10)

def plier(nom, cibles, facettes, habit, coiffure, visage=True):
    V = V0.copy()
    for f, w in cibles: cible(V, f, w)
    corps = np.unique(np.array(G['body']))
    V[:, 1] -= V[corps, 1].min(); V *= 0.1
    J = {k: V[i].mean(0) for k, i in rig['joints'].items()}
    P = np.zeros((len(OS), 3))
    for o, m in TETE.items(): P[I[o]] = J[rig['bones'][m]['head']]
    # Le bassin se place par rapport aux hanches comme dans le squelette des mouvements.
    hanches = (P[I['thigh_l']] + P[I['thigh_r']]) / 2
    P[I['pelvis']] = hanches + (QP[I['pelvis']] - (QP[I['thigh_l']] + QP[I['thigh_r']]) / 2) * hanches[1] / QP[I['thigh_l']][1]
    bouts = {o: J[rig['bones'][m]['tail']] for o, m in FIN.items()}

    # --- Une peau fermée : yeux clos par leur globe, bouche scellée ; puis des facettes ---
    F = tri(G['body']); yeux = tri(G['helper-l-eye'] + G['helper-r-eye'])
    Vr, Fr = menage(*tisser(*menage(V, np.concatenate([F, yeux])), 0.0045 * V[corps, 1].max() / 1.8), seul=True)
    H = V[corps, 1].max()
    arbre = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(f) for f in F])
    def poids_de(X):
        r = np.zeros((len(X), NB))
        for i, x in enumerate(X):
            q, _, k, _ = arbre.find_nearest(Vector(x)); t = F[k]
            A, B, C = V[t]; M = np.stack([B - A, C - A], 1); uv = np.linalg.lstsq(M, np.array(q) - A, rcond=None)[0]
            r[i] = np.clip([1 - uv.sum(), uv[0], uv[1]], 0, 1) @ W0[t]
        return r / r.sum(1, keepdims=True)
    tete_, poignet = P[I['head']], P[I['hand_l']]
    # Le visage et les mains gardent plus de facettes que le reste.
    loupe = Vr.copy()
    for c, k, r0, r1 in [(tete_ - [0, 0.03 * H, 0], 2.1 if visage else 1.5, 0.0, 0.05), (P[I['hand_l']], 2.0, 0.0, 0.06), (P[I['hand_r']], 2.0, 0.0, 0.06), (P[I['foot_l']], 1.3, 0, 0.05), (P[I['foot_r']], 1.3, 0, 0.05)]:
        axe = np.array([0, 1.0, 0]) if c[1] > 0.8 * H else np.array([0, -1.0, 0]) if c[1] < 0.2 * H else unite(P[I['middle_01_l' if c[0] > 0 else 'middle_01_r']] - c)
        t = (Vr - c) @ axe; pres_ = np.linalg.norm(Vr - c, axis=1) < 0.2 * H
        loupe += ((k - 1) * lisse(r0, r1 * H, t) * pres_)[:, None] * (Vr - c)
    X, T = reduire(Vr, Fr, facettes, loupe)
    X, T = menage(*symetrie(X, T, 0.0025 * H), seul=True)
    W = poids_de(X)
    genre = np.zeros(len(T), int)
    lots = [(X, W, T, genre)]

    if visage:
        peau = BVHTree.FromPolygons([Vector(v) for v in X], [tuple(int(i) for i in t) for t in T])
        def decalque(pts, tris, k, avance):
            """Une forme dessinée de face, posée sur le visage."""
            R = []
            for x, y in pts:
                q = peau.ray_cast(Vector((x, y, 1.0)), Vector((0, 0, -1)))[0]; R.append([x, y, (q[2] if q else tete_[2]) + avance])
            R = np.array(R); w = np.zeros((len(R), NB)); w[:, I['head']] = 1; lots.append((R, w, np.array(tris), np.full(len(tris), k)))
        e = V[np.unique(np.array(G['helper-l-eye']))]; oc = e.mean(0); r = (e[:, 0].max() - e[:, 0].min()) / 2
        for s in (1, -1):
            c = oc * [s, 1, 1]
            am = [(-1.12, -0.08), (-0.45, 0.42), (0.35, 0.5), (1.2, 0.1), (0.5, -0.38), (-0.4, -0.4)]
            sens = lambda L: L if s > 0 else [t[::-1] for t in L]
            decalque([(c[0] + s * x * r, c[1] + y * r) for x, y in am], sens([(0, 5, 1), (1, 5, 4), (1, 4, 2), (2, 4, 3)]), BLANC, 0.0016 * H)
            decalque([(c[0] + s * (0.05 + x) * r, c[1] + (0.04 + y) * r) for x, y in [(-0.5, 0), (0, 0.5), (0.5, 0), (0, -0.44)]], sens([(0, 3, 1), (1, 3, 2)]), IRIS, 0.0028 * H)
            decalque([(c[0] + s * x * r, c[1] + y * r) for x, y in [(-1.25, 1.02), (-0.2, 1.42), (1.5, 0.95), (-0.15, 1.12), (-1.2, 0.72)]], sens([(0, 4, 1), (1, 4, 3), (1, 3, 2)]), SOURCIL, 0.0018 * H)
        # Les lèvres : le point le plus en avant sous le nez donne leur hauteur.
        bouche = J['oris01____tail'][1]
        l = 0.0135 * H; e_ = 0.0052 * H
        decalque([(-l, bouche), (-l * 0.28, bouche + e_), (0, bouche + e_ * 0.7), (l * 0.28, bouche + e_), (l, bouche), (0, bouche - e_ * 0.1)], [(0, 5, 1), (1, 5, 2), (2, 5, 3), (3, 5, 4)], LEVRES, 0.0022 * H)
        decalque([(-l, bouche), (0, bouche - e_ * 0.1), (l, bouche), (l * 0.4, bouche - e_ * 1.35), (-l * 0.4, bouche - e_ * 1.35)], [(0, 4, 1), (1, 4, 3), (1, 3, 2)], LEVRES, 0.0020 * H)

    # --- Coiffure : la peau du crâne, soulevée et froissée ---
    N = normales(Vr, Fr)
    if coiffure:
        ep, bas_, devant, reste = coiffure['ep'] * H, coiffure['bas'] * H, coiffure['devant'] * H, coiffure['facettes']
        y, z = Vr[:, 1] - tete_[1], Vr[:, 2] - tete_[2]
        # La ligne des cheveux : haute sur le front, devant l'oreille, basse sur la nuque.
        ligne = np.interp(z / H, [-0.06, 0.0, 0.022, 0.042, 0.075], [bas_ / H, 0.004 + bas_ / H * 0.5, 0.018, devant / H, devant / H + 0.004]) * H
        dedans = lisse(0, 0.016 * H, y - ligne)
        k = (y - ligne > -0.002 * H) & (Vr[:, 1] > tete_[1] - 0.05 * H) & (np.abs(Vr[:, 0]) < 0.09 * H)
        f = Fr[k[Fr].all(1)]
        U = Vr + N * (0.002 * H + ep * dedans)[:, None] + np.array([0, 0.25, -0.35]) * (ep * dedans)[:, None] * coiffure.get('arriere', 1)
        A, B = menage(U, f, seul=True); A, B = reduire(A, B, reste)
        w = np.zeros((len(A), NB)); w[:, I['head']] = 1
        for i in range(len(A)): A[i] += 0.0035 * H * (np.array([h(i), h(i + 50), h(i + 90)]) - 0.5) * coiffure.get('froisse', 1)
        lots.append((A, w, B, np.full(len(B), CHEVEUX)))
        if 'tresses' in coiffure:
            # Des tresses : de longs plis qui tombent sur la nuque et les épaules.
            for q, (a, long, avant_) in enumerate(coiffure['tresses']):
                bx, bz = np.sin(a) * 0.043 * H, -np.cos(a) * 0.05 * H + tete_[2] + 0.008 * H
                R = []; ww = []; M = 6
                for i in range(M):
                    t = i / (M - 1); rr = 0.0088 * H * (1.12 - 0.55 * t) * (1.18 if i % 2 else 0.86)
                    c = np.array([bx * (1 + 0.42 * t), tete_[1] + 0.028 * H - long * H * t, bz - 0.014 * H * np.sin(np.pi * min(1, t * 1.1)) + avant_ * H * t])
                    for j in range(4): an = j * np.pi / 2 + 0.6; R.append(c + rr * np.array([np.cos(an), 0, np.sin(an)]))
                    v = np.zeros(NB); s = lisse(0.25, 1, t); v[I['head']] = 1 - s; v[I['neck_01']] = s * 0.35; v[I['spine_03']] = s * 0.65; ww += [v] * 4
                R.append(c - [0, 0.012 * H, 0]); ww.append(v); T_ = []
                for i in range(M - 1):
                    for j in range(4): a0, a1, b0, b1 = i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + j, i * 4 + 4 + (j + 1) % 4; T_ += [(a0, a1, b0), (a1, b1, b0)]
                T_ += [((M - 1) * 4 + j, (M - 1) * 4 + (j + 1) % 4, M * 4) for j in range(4)]
                lots.append((np.array(R), np.array(ww), np.array(T_), [CHEVEUX if (i // 8) % 5 != 4 else PARURE for i in range(len(T_))]))

    # --- Habits : la peau du tronc écartée, une jupe plissée, une ceinture ---
    cache = np.zeros(len(X), bool)
    if habit:
        taille_ = habit['taille'] * H
        wr = None
        if 'haut' in habit:
            a, b_ = habit['haut']  # le tissu couvre ce qui est sous la ligne a + b·x
            def sous(Y): return a * H + b_ * Y[:, 0] - Y[:, 1]
            manche = 0.098 * H * habit.get('emmanchure', 1); bas_h = habit.get('dessous'); pente = habit.get('pente', 0)
            def couvre(Y, marge):
                k = (sous(Y) > marge) & (Y[:, 1] > taille_ - 0.02 * H) & (np.abs(Y[:, 0]) < manche - marge)
                return k if bas_h is None else k & (Y[:, 1] > bas_h * H + pente * Y[:, 0] + marge)
            f = Fr[couvre(Vr, -0.03 * H)[Fr].all(1)]; ecart = 0.0085 * H
            A, B = menage(Vr + N * ecart, f, seul=True); A, B = reduire(A, B, habit['facettes'])
            # Des bords nets, et une bande cousue le long de l'encolure.
            bande = 0.02 * H * np.hypot(1, b_)
            A, B = couper(A, B, (0, a * H, 0), unite(np.array([-b_, 1, 0])), False); A, B = couper(A, B, (0, a * H - bande, 0), unite(np.array([-b_, 1, 0])))
            for s_ in (1, -1): A, B = couper(A, B, (s_ * manche, 0, 0), (s_, 0, 0), False)
            if bas_h is not None: A, B = couper(A, B, (0, bas_h * H, 0), unite(np.array([pente, -1, 0])), False); A, B = couper(A, B, (0, bas_h * H + bande, 0), unite(np.array([pente, -1, 0])))
            A, B = menage(A, B, seul=True); w = poids_de(A); c = A[B].mean(1)
            genre_ = np.where((sous(c) < bande) | ((c[:, 1] - bas_h * H - pente * c[:, 0] < bande) if bas_h is not None else False), BORD, TISSU)
            cache |= couvre(X, 0.02 * H)
            lots.append((A, w, B, genre_))
        peau_ = BVHTree.FromPolygons([Vector(v) for v in Vr], [tuple(int(i) for i in f) for f in Fr])
        jupe = tri(G['helper-skirt']); Aj = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(f) for f in jupe])
        axe = np.array([0, 0, (P[I['pelvis']][2] + P[I['spine_01']][2]) / 2]); ourlet = habit['ourlet'] * H
        M, R_ = habit.get('plis', 26), 6
        def tour(y, plus_, plisse):
            L = []
            for j in range(M):
                an = (j + 0.5) / M * 2 * np.pi; d = Vector((np.sin(an), 0, np.cos(an)))
                q = Aj.ray_cast(Vector((axe[0], y, axe[2])) + d * 1.0, -d)[0]
                rr = (Vector((q[0], 0, q[2])) - Vector((axe[0], 0, axe[2]))).length if q else 0.09 * H
                # Jamais sous la peau : on part de l'axe et l'on cherche le tronc.
                qp = peau_.ray_cast(Vector((axe[0], y, axe[2])), d)[0]
                rp = (Vector((qp[0], 0, qp[2])) - Vector((axe[0], 0, axe[2]))).length if qp else 0
                if y > taille_ - 0.02 * H and rp: rr = rp
                rr = min(rr, habit.get('ample', 0.115) * H * (1 + 0.25 * abs(np.sin(an))))
                L.append([axe[0] + d[0] * (rr * (1 + (plisse if j % 2 else -plisse)) + plus_), y, axe[2] + d[2] * (rr * (1 + (plisse if j % 2 else -plisse)) + plus_)])
            return L
        S, ws, gs, T_ = [], [], [], []
        for i in range(R_):
            t = i / (R_ - 1); y = taille_ + (ourlet - taille_) * t
            for x in tour(y, 0.007 * H + 0.004 * H * t, 0.055 * t * habit.get('plisse', 1)):
                if i == R_ - 1: x[1] += 0.012 * H * (h(len(S)) - 0.5) * habit.get('dechire', 1)
                S.append(x)
                v = np.zeros(NB); s = lisse(0.02, 0.75, t) * 0.94; c = lisse(-0.055 * H, 0.055 * H, x[0])
                v[I['spine_01']] = (1 - s) * (1 - t) * 0.6; v[I['pelvis']] = (1 - s) * (1 - (1 - t) * 0.6); v[I['thigh_l']] = s * c; v[I['thigh_r']] = s * (1 - c); ws.append(v)
        for i in range(R_ - 1):
            for j in range(M):
                a0, a1, b0, b1 = i * M + j, i * M + (j + 1) % M, (i + 1) * M + j, (i + 1) * M + (j + 1) % M
                T_ += [(a0, b0, a1), (a1, b0, b1)] if j % 2 else [(a0, b0, b1), (a0, b1, a1)]; gs += [BORD if i == R_ - 2 else TISSU] * 2
        lots.append((np.array(S), np.array(ws), np.array(T_), gs))
        S, ws, T_ = [], [], []
        for i, (dy, pl) in enumerate([(0.012, 0.0095), (0.009, 0.0135), (-0.009, 0.0135), (-0.012, 0.0095)]):
            for x in tour(taille_ + dy * H, pl * H, 0): S.append(x); v = np.zeros(NB); v[I['spine_01']] = 0.6; v[I['pelvis']] = 0.4; ws.append(v)
        for i in range(3):
            for j in range(M): a0, a1, b0, b1 = i * M + j, i * M + (j + 1) % M, (i + 1) * M + j, (i + 1) * M + (j + 1) % M; T_ += [(a0, b0, a1), (a1, b0, b1)]
        lots.append((np.array(S), np.array(ws), np.array(T_), np.full(len(T_), CEINTURE)))
        # Dessous, un linge : quelle que soit la pose, le corps reste vêtu.
        c = X[T].mean(1); genre[(c[:, 1] < taille_ + 0.01 * H) & (c[:, 1] > P[I['thigh_l']][1] - 0.12 * H) & (np.abs(c[:, 0]) < 0.125 * H)] = BORD
    # --- Parures : un collier et des bracelets de perles plates ---
    def anneau(o, t, r, perles, k=PARURE):
        a, b_ = P[I[o]], P[OS.index(ENFANT[o])]; c = a + (b_ - a) * t; d = unite(b_ - a); u = unite(np.cross(d, [0.3, 0.2, 1])); v = np.cross(d, u); R, T_ = [], []
        for j in range(perles):
            for q in (-1, 1): an = 2 * np.pi * j / perles; p = c + u * np.cos(an) * 0.075 + v * np.sin(an) * 0.075; q0 = arbre.ray_cast(Vector(p + d * q * r), Vector(unite(c + d * q * r - (p + d * q * r))))[0]; R.append(np.array(q0 if q0 else c) + unite(p - c) * 0.0045 * H)
        for j in range(perles): a0, b0, a1, b1 = 2 * j, 2 * j + 1, 2 * ((j + 1) % perles), 2 * ((j + 1) % perles) + 1; T_ += [(a0, a1, b0), (a1, b1, b0)]
        w = np.zeros((len(R), NB)); w[:, I[o]] = 1; lots.append((np.array(R), w, np.array(T_), np.full(len(T_), k)))
    for o, t in (habit or {}).get('parures', []): anneau(o, t, 0.007 * H, 9)

    lots[0] = (X, W, T[~cache[T].all(1)], genre[~cache[T].all(1)])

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
        elif o in bouts: De[i] = De[p]
        elif o.startswith('ball'): De[i] = De[p]
        else: De[i] = base
    S, Wt, Tt, Gt = [], [], [], []; k = 0
    for A, w, B, g_ in lots: S.append(np.asarray(A, float)); Wt.append(w); Tt.append(np.asarray(B, int) + k); Gt.append(np.asarray(g_)); k += len(A)
    S, Wt, Tt, Gt = np.concatenate(S), np.concatenate(Wt), np.concatenate(Tt), np.concatenate(Gt)
    # Rien ne reste sans facette ; quatre os au plus par sommet.
    u, inv = np.unique(Tt, return_inverse=True); S, Wt, Tt = S[u], Wt[u], inv.reshape(-1, 3)
    o4 = np.argsort(-Wt, 1)[:, :4]; w4 = np.take_along_axis(Wt, o4, 1); w4 = w4 / w4.sum(1, keepdims=True)
    w8 = np.floor(w4 * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    print(nom, 'haut', round(H, 3), 'sommets', len(S), 'facettes', len(Tt), np.bincount(Gt, minlength=10))
    return dict(nom=nom, haut=round(float(H), 4), sommets=len(S), facettes=len(Tt), os=[[round(float(x), 5) for x in [*P[i], *quat(De[i])]] for i in range(len(OS))]), S, o4, w8, Tt, Gt

ENFANT = {'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head'}
for c in 'lr':
    ENFANT |= {f'clavicle_{c}': f'upperarm_{c}', f'upperarm_{c}': f'lowerarm_{c}', f'lowerarm_{c}': f'hand_{c}', f'hand_{c}': f'middle_01_{c}', f'thigh_{c}': f'calf_{c}', f'calf_{c}': f'foot_{c}', f'foot_{c}': f'ball_{c}'}
    for d in ['thumb', 'index', 'middle', 'ring', 'pinky']: ENFANT |= {f'{d}_01_{c}': f'{d}_02_{c}', f'{d}_02_{c}': f'{d}_03_{c}'}

U = 'universal-{}-{}-{}muscle-averageweight'
CORPS = [
    dict(nom='homme', cibles=[('african-male-young', 1), (U.format('male', 'young', 'average'), 0.55), (U.format('male', 'young', 'max'), 0.45), ('proportions/male-young-averagemuscle-averageweight-idealproportions', 0.5)], facettes=1500,
         habit=dict(taille=0.575, ourlet=0.33, haut=(0.735, 0.95), dessous=0.60, pente=0.8, facettes=150, ample=0.112, plis=24, plisse=1.1, dechire=1.6, parures=[('upperarm_r', 0.45), ('lowerarm_l', 0.86)]),
         coiffure=dict(ep=0.011, bas=-0.026, devant=0.054, facettes=170)),
    dict(nom='femme', cibles=[('african-female-young', 1), (U.format('female', 'young', 'average'), 1), ('proportions/female-young-averagemuscle-averageweight-idealproportions', 0.5)], facettes=1450,
         habit=dict(taille=0.60, ourlet=0.30, haut=(0.79, 0.42), facettes=230, ample=0.118, plis=26, plisse=0.9, dechire=0.6, parures=[('lowerarm_r', 0.86), ('lowerarm_l', 0.84), ('neck_01', 0.25)]),
         coiffure=dict(ep=0.007, bas=-0.02, devant=0.056, facettes=150, froisse=0.5, tresses=[(a, l, 0.004) for a, l in [(-1.75, 0.125), (-1.3, 0.14), (-0.85, 0.15), (-0.42, 0.16), (0.0, 0.165), (0.42, 0.16), (0.85, 0.15), (1.3, 0.14), (1.75, 0.125)]])),
    dict(nom='enfant', cibles=[('african-male-child', 0.5), ('african-female-child', 0.5), (U.format('male', 'child', 'average'), 0.5), (U.format('female', 'child', 'average'), 0.5)], facettes=1350,
         habit=dict(taille=0.59, ourlet=0.33, haut=(0.80, -0.35), facettes=190, ample=0.12, plis=22, plisse=0.9, dechire=1.2, parures=[('lowerarm_r', 0.86)]),
         coiffure=dict(ep=0.03, bas=-0.02, devant=0.064, facettes=210, froisse=2.2, arriere=0.5)),
    dict(nom='marcheur', cibles=[('african-male-young', 0.34), ('african-female-young', 0.33), ('asian-male-young', 0.33), (U.format('male', 'young', 'average'), 0.72), (U.format('female', 'young', 'min'), 0.28), ('proportions/male-young-averagemuscle-averageweight-idealproportions', 1)], facettes=1500, habit=None, coiffure=None, visage=False),
]
if __name__ == '__main__':
    voulus = sys.argv[2].split(',') if len(sys.argv) > 2 else None
    tete, blocs, k = [], [], 0
    for c in CORPS:
        if voulus and c['nom'] not in voulus: continue
        d, S, o4, w8, T, Gt = plier(**c)
        for cle, a in (('p', S.astype('<f4')), ('o', o4.astype('u1')), ('w', w8.astype('u1')), ('t', T.astype('<u2')), ('g', Gt.astype('u1'))):
            x = a.tobytes(); x += b'\0' * (-len(x) % 4); d[cle] = k; k += len(x); blocs.append(x)
        tete.append(d)
    j = json.dumps(tete, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(ICI + '/../public/corps/corps.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blocs))
    print(round((k + len(j)) / 1024), 'Ko')
