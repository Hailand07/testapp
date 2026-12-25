"""Un personnage tout fait de Microsoft Rocketbox (licence MIT) attaché au squelette des mouvements d'AXIOME.

Usage : python rocketbox.py <dossier d'un avatar> <nom>     (avec bpy, numpy et pillow)
Écrit public/corps/<nom>.bin, au même format que corps.bin plus les coordonnées de ses images, et public/corps/<nom>.webp, <nom>-relief.webp.
Sa peau, ses habits et ses poids d'os sont les siens ; seuls changent les noms des os et la pose de repos, ramenée à celle de nos mouvements.
"""
import glob, json, os, struct, sys
import bpy, numpy as np
from PIL import Image

D, NOM = sys.argv[-2].rstrip('/'), sys.argv[-1]; ICI = os.path.dirname(os.path.abspath(__file__)); CORPS = ICI + '/../../public/corps/'
b = open(CORPS + 'mouvements.bin', 'rb').read(); n = struct.unpack('<I', b[:4])[0]; Q = json.loads(b[4:4 + n])
OS, PARENT = Q['os'], Q['parent']; QP = np.array([r[:3] for r in Q['repos']]); I = {o: i for i, o in enumerate(OS)}
for k, a in enumerate(['epaule_l', 'epaule_r', 'torsion_l', 'torsion_r', 'haut_l', 'haut_r']): I[a] = len(OS) + k
PEAU, BLANC, CHEVEUX, TISSU = 0, 2, 5, 6

# --- Les noms : du bipède de 3ds Max à nos os ---
NOMS = {'Pelvis': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01', 'Head': 'head'}
for C in 'LR':
    c = '_' + C.lower()
    for a, o in (('Clavicle', 'clavicle'), ('UpperArm', 'upperarm'), ('Forearm', 'lowerarm'), ('Hand', 'hand'), ('Thigh', 'thigh'), ('Calf', 'calf'), ('Foot', 'foot'), ('Toe0', 'ball')): NOMS[f'{C} {a}'] = o + c
    for d, nom in enumerate(['thumb', 'index', 'middle', 'ring', 'pinky']):
        for k in range(3): NOMS[f'{C} Finger{d}{k or ""}'] = f'{nom}_0{k + 1}{c}'
vers = lambda o: I[NOMS.get(o.replace('Bip01 ', ''), 'head')]   # les os du visage suivent la tête

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=glob.glob(D + '/Export/*_facial.fbx')[0])
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name)
debout = lambda M, l: (lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1))(np.array([M @ v for v in l]))
V = debout(mesh.matrix_world, [v.co for v in mesh.data.vertices]); sol = V[:, 1].min(); V[:, 1] -= sol
cle = {k.name: k for k in mesh.data.shape_keys.key_blocks}; mi_clos = sum(debout(mesh.matrix_world, [x.co for x in cle[k].data]) - debout(mesh.matrix_world, [x.co for x in cle['Basis'].data]) for k in ('AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight'))
J = {b.name: p for b, p in zip(arm.data.bones, debout(arm.matrix_world, [b.head_local for b in arm.data.bones]) - [0, sol, 0])}
W = np.zeros((len(V), len(I))); oeil = np.zeros(len(V), int)
for v in mesh.data.vertices:
    for g in v.groups:
        o = mesh.vertex_groups[g.group].name; W[v.index, vers(o)] += g.weight
        if o in ('Bip01 LEye', 'Bip01 REye') and g.weight > 0.5: oeil[v.index] = 1 if 'LEye' in o else 2
mesh.data.calc_loop_triangles(); L = mesh.data.loop_triangles; T = np.array([t.vertices[:] for t in L]); MAT = [m.material.name.split('.')[0].split('_')[-1] for m in mesh.material_slots]; mat = np.array([['body', 'head', 'opacity'].index(MAT[t.material_index]) for t in L])
uv = mesh.data.uv_layers[0].data; UV = np.array([[uv[l].uv[:] for l in t.loops] for t in L])
assert UV.min() > -0.01 and UV.max() < 1.01, (UV.min(), UV.max())

# --- Le squelette, au repos : ses jointures à lui, et de combien chaque os tourne pour y venir depuis nos bras en croix ---
unite = lambda v: v / max(np.linalg.norm(v), 1e-12)
def arc(a, c):
    a, c = unite(a), unite(c); v = np.cross(a, c); K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + a @ c)
def quat(M):
    K = np.array([[M[0, 0] - M[1, 1] - M[2, 2], 0, 0, 0], [M[0, 1] + M[1, 0], M[1, 1] - M[0, 0] - M[2, 2], 0, 0], [M[0, 2] + M[2, 0], M[1, 2] + M[2, 1], M[2, 2] - M[0, 0] - M[1, 1], 0], [M[2, 1] - M[1, 2], M[0, 2] - M[2, 0], M[1, 0] - M[0, 1], M[0, 0] + M[1, 1] + M[2, 2]]])
    q = np.linalg.eigh(K)[1][:, -1]; return q if q[3] >= 0 else -q
def repere(d, n_): d = unite(d); s = unite(np.cross(n_, d)); return np.stack([d, s, np.cross(d, s)], 1)
P = np.zeros((len(OS), 3))
for a, o in NOMS.items(): P[I[o]] = J['Bip01 ' + a]
hanches = (P[I['thigh_l']] + P[I['thigh_r']]) / 2; P[I['pelvis']] = hanches + (QP[I['pelvis']] - (QP[I['thigh_l']] + QP[I['thigh_r']]) / 2) * hanches[1] / QP[I['thigh_l']][1]
ENFANT = {}
for c in 'lr':
    for a, z in (('upperarm', 'lowerarm'), ('lowerarm', 'hand'), ('hand', 'middle_01'), ('thigh', 'calf'), ('calf', 'foot'), ('foot', 'ball')): ENFANT[f'{a}_{c}'] = f'{z}_{c}'
    for d in ('thumb', 'index', 'middle', 'ring', 'pinky'): ENFANT |= {f'{d}_01_{c}': f'{d}_02_{c}', f'{d}_02_{c}': f'{d}_03_{c}'}
De = [np.eye(3)] * len(OS)
for i, o in enumerate(OS):
    base = De[PARENT[i]] if PARENT[i] >= 0 else np.eye(3)
    if o.startswith('hand'):
        c = o[-1]; f = lambda A: repere(A[I['middle_01_' + c]] - A[i], np.cross(A[I['index_01_' + c]] - A[i], A[I['pinky_01_' + c]] - A[i])); De[i] = f(QP) @ f(P).T
    elif o in ENFANT: e = I[ENFANT[o]]; De[i] = arc(base @ (P[e] - P[i]), QP[e] - QP[i]) @ base
    else: De[i] = base

# --- Les aides : l'épaule tourne à mi-chemin, le haut du bras se tord peu, l'avant-bras prend la moitié de la torsion du poignet ---
lisse = lambda a, z, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (z - a), 0, 1))
for c in 'lr':
    k = lambda a: I[f'{a}_{c}']
    le_long = lambda a, z: (V - P[k(a)]) @ (P[k(z)] - P[k(a)]) / np.linalg.norm(P[k(z)] - P[k(a)]) ** 2
    m = 0.85 * np.minimum(W[:, k('clavicle')], W[:, k('upperarm')]); W[:, k('epaule')] += 2 * m; W[:, k('clavicle')] -= m; W[:, k('upperarm')] -= m
    p = 1 - lisse(0.3, 0.85, le_long('upperarm', 'lowerarm')); W[:, k('haut')] = W[:, k('upperarm')] * p; W[:, k('upperarm')] *= 1 - p
    p = lisse(0.2, 0.75, le_long('lowerarm', 'hand')); W[:, k('torsion')] = W[:, k('lowerarm')] * p; W[:, k('lowerarm')] *= 1 - p

# --- Un ceinturon par-dessus ses habits : il tient l'étui et la poche ---
BRAS = [k for o, k in I.items() if o[:-2] in ('clavicle', 'epaule', 'upperarm', 'lowerarm', 'torsion', 'haut', 'hand') or o[:-5] in ('thumb', 'index', 'middle', 'ring', 'pinky')]
libre = W[:, BRAS].sum(1) < 0.1; HAUT_C = P[I['pelvis'], 1] + 0.085; M_ = 48
an = np.arange(M_) * 2 * np.pi / M_; dirs = np.stack([np.sin(an), np.cos(an)], 1); ici = np.flatnonzero(libre & (np.abs(V[:, 1] - HAUT_C) < 0.06)); o_ = np.array([0, (V[ici, 2].max() + V[ici, 2].min()) / 2])
from scipy.spatial import ConvexHull
H_ = ConvexHull((V[ici][:, [0, 2]] - o_)); r_ = np.array([min(-e[2] / (e[:2] @ d) for e in H_.equations if e[:2] @ d > 1e-9) for d in dirs])
A = []
for y, e in ((-0.021, -0.004), (-0.021, 0.006), (0.021, 0.006), (0.021, -0.004)):
    X = o_ + dirs * (r_ + e)[:, None]; A.append(np.stack([X[:, 0], np.full(M_, HAUT_C + y), X[:, 1]], 1))
A = np.concatenate(A); n0 = len(V); Tc, Uc = [], []
for j in range(3):
    for i in range(M_):
        a, b_, c_, d_ = j * M_ + i, j * M_ + (i + 1) % M_, (j + 1) * M_ + (i + 1) % M_, (j + 1) * M_ + i; u = lambda i, j: (0.03 + 0.16 * abs((i % M_) / M_ - 0.5) * 2, 0.86 - 0.02 * j)
        Tc += [(a, b_, c_), (a, c_, d_)]; Uc += [[u(i, j), u(i + 1, j), u(i + 1, j + 1)], [u(i, j), u(i + 1, j + 1), u(i, j + 1)]]
def porte(p): d = np.linalg.norm(V[ici] - p, axis=1); k = np.argsort(d)[:24]; w = 1 / (d[k] + 0.01); return (W[ici[k]] * w[:, None]).sum(0) / w.sum()
W = np.concatenate([W, [porte(p) for p in A]]); V = np.concatenate([V, A]); T = np.concatenate([T, np.array(Tc) + n0]); UV = np.concatenate([UV, Uc]); mat = np.concatenate([mat, np.zeros(len(Tc), int)]); oeil = np.concatenate([oeil, np.zeros(len(A), int)]); mi_clos = np.concatenate([mi_clos, np.zeros_like(A)])

# --- L'ordre des points : la peau et les habits, puis l'œil gauche, puis l'œil droit ---
ordre = np.concatenate([np.flatnonzero(oeil == e) for e in (0, 1, 2)]); rang = np.argsort(ordre); NO = [int((oeil == e).sum()) for e in (1, 2)]; assert NO[0] == NO[1], NO
V, W, mi_clos, oeil, T = V[ordre], W[ordre], mi_clos[ordre], oeil[ordre], rang[T]
yeux = []
for e in (1, 2): X = V[oeil == e]; o = J['Bip01 ' + ' LR'[e] + 'Eye']; yeux.append([round(float(x), 5) for x in (*o, np.median(np.linalg.norm(X - o, axis=1)))])
mains = W[:, [I[o] for o in OS if o.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]].sum(1) > 0.5
genres = np.where(oeil[T].min(1) > 0, BLANC, np.where(mat == 2, CHEVEUX, np.where((mat == 1) | (mains[T].sum(1) > 1), PEAU, TISSU)))
o4 = np.argsort(-W, 1)[:, :4]; w8 = np.take_along_axis(W, o4, 1); w8 = np.floor(w8 / w8.sum(1, keepdims=True) * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
clin = [[int(i), *[round(float(x), 5) for x in mi_clos[i]]] for i in np.flatnonzero((np.linalg.norm(mi_clos, axis=1) > 2e-4) & (oeil == 0))]

# --- Ses images, sur une seule planche : le corps à gauche, la tête à droite, les mèches dessous ---
PLACE = {0: (0, 0, 2 / 3, 1), 1: (2 / 3, 0, 1 / 3, 0.5), 2: (2 / 3, 0.5, 1 / 3, 0.5)}; TX = D + '/Textures/'
def planche(sorte, h, alpha):
    im = Image.new('RGBA' if alpha else 'RGB', (h * 3 // 2, h), (0, 0, 0, 255) if alpha else (128, 128, 255))
    for m, q in enumerate(('body', 'head', 'opacity')):
        f = glob.glob(f'{TX}*_{q}_{sorte}.tga')
        if not f: continue
        a = Image.open(f[0]).convert(im.mode); x, y, l, H = PLACE[m]; a = a.resize((round(l * h * 1.5), round(H * h)), Image.LANCZOS); im.paste(a, (round(x * h * 1.5), round(y * h)))
    return im
planche('color', 2048, True).save(CORPS + NOM + '.webp', quality=80, alpha_quality=70, method=6); planche('normal', 1024, False).save(CORPS + NOM + '-relief.webp', quality=82, method=6)
UV = np.clip(UV, 0, 1); U = np.empty_like(UV)
for m, (x, y, l, H) in PLACE.items(): s = mat == m; U[s, :, 0] = x + l * UV[s, :, 0]; U[s, :, 1] = y + H * (1 - UV[s, :, 1])

# --- Une couleur par facette, moyenne de ce que ses images y montrent : pour le montrer en papier plié, comme le décor ---
IM = np.asarray(planche('color', 2048, True)).astype(float); bar = np.array([(a, b_, 10 - a - b_) for a in range(1, 9) for b_ in range(1, 10 - a)]) / 10
XY = np.einsum('pk,fkc->fpc', bar, U) * [IM.shape[1] - 1, IM.shape[0] - 1]; E_ = IM[XY[..., 1].astype(int), XY[..., 0].astype(int)]
K = E_[..., :3].mean(1); gris = K.mean(1, keepdims=True); K = np.clip(gris + (K - gris) * 1.12, 0, 255).round()

blocs, k = [], 0
def ranger(d, **l):
    global k
    for c, a in l.items(): x = a.tobytes(); x += b'\0' * (-len(x) % 4); d[c] = k; k += len(x); blocs.append(x)
    return d
vide = lambda t: np.zeros(0, t)
commun = ranger(dict(sommets=len(V), facettes=len(T), clin=clin, oeil=[len(V) - 2 * NO[0], NO[0], NO[0]]), o=o4.astype('u1'), w=w8.astype('u1'), t=T.astype('<u2'), g=genres.astype('u1'), u=np.round(U * 65535).astype('<u2'), k=K.astype('u1'))
d = dict(nom=NOM, haut=round(float(V[genres_peau, 1].max() if (genres_peau := np.unique(T[genres == PEAU])).size else V[:, 1].max()), 4), plus=0, facettes=0, yeux=yeux, os=[[round(float(x), 5) for x in [*P[i], *quat(De[i])]] for i in range(len(OS))])
d['large'] = round(float(np.interp(np.pi / 2, an, r_)) + 0.006 - 0.17, 3)   # ses habits sont plus larges que la hanche nue : l'étui et la poche passent par-dessus
ranger(d, p=np.round(V / 2 * 32767).astype('<i2'), c=np.full(len(V), 255, 'u1'), o=vide('u1'), w=vide('u1'), t=vide('<u2'), g=vide('u1'))
j = json.dumps(dict(commun=commun, gens=[d]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(CORPS + NOM + '.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blocs))
print(NOM, 'haut', d['haut'], len(V), 'points', len(T), 'facettes', NO, 'par œil', len(clin), 'paupières', yeux, {x: round(os.path.getsize(CORPS + x) / 1024) for x in (NOM + '.bin', NOM + '.webp', NOM + '-relief.webp')})
