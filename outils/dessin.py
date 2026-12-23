"""Le dessin du corps entier, facette par facette (la tête est dans tete.py). Une moitié, l'autre est son reflet.

Chaque sommet est un sommet de la peau de MakeHuman : un seul dessin sert à tous les corps. Les membres suivent les anneaux naturels de cette peau.
"""
from collections import defaultdict
from itertools import combinations
import numpy as np
import tete
from tete import PEAU, CREUX

F = []
LINGE_HAUT, LINGE_BAS = 15, 16
def f(*l, k=PEAU): F.extend((k, x) for x in l)
ORDRE_COU = ['N0', 7509, 7630, 7486, 7473, 7535, 7541, 7547, 'N7']
BASE_COU = [1524, 8200, 8197, 8203, 8171, 8164, 8156, 8153, 1467]
CREUX_COU = [815, 7511, 7522, 7492, 7479, 7539, 7545, 7559, 857]
for i in range(8): f([ORDRE_COU[i], ORDRE_COU[i + 1], CREUX_COU[i + 1], CREUX_COU[i]], [CREUX_COU[i], CREUX_COU[i + 1], BASE_COU[i + 1], BASE_COU[i]])
# Clavicules, épaules, poitrine.
f([1524, 8200, 8190, 1399], [1399, 8190, 8210, 1402], [1402, 8210, 8535, 1892], [8210, 8532, 8535], [1892, 8535, 8537, 4088],
  [8200, 8197, 8080, 8190], [8190, 8080, 8085, 8210], [8210, 8085, 8532], [8080, 10421, 8054, 8085], [8085, 8054, 8530, 8532], [8054, 8543, 8530],
  [8197, 8203, 8078, 8080], [8080, 8078, 10421], [8171, 8225, 8078, 8203], [8225, 8276, 8048, 8078], [8078, 8048, 10423, 10421], [10421, 10423, 8123, 8054], [8054, 8123, 8098, 8543],
  [8530, 8532, 8502, 8498], [8532, 8535, 8502], [8535, 8504, 8502], [8535, 8537, 8504], [8537, 8539, 8507, 8504], [8539, 8541, 8509, 8507], [8541, 8543, 8511, 8509], [8543, 8530, 8498, 8511],
  [8498, 8502, 8504], [8498, 8504, 8507], [8498, 8507, 8509], [8498, 8509, 8511])
# Ventre et flancs.
f([4088, 8537, 10735, 4093], [8537, 8539, 10737, 10735], [8539, 8541, 10751, 10737], [8541, 8543, 10720], [8541, 10720, 10642, 10751], [8543, 8098, 8337, 10720], [8337, 8296, 10720],
  [4093, 10735, 10695, 4069], [10735, 10737, 10747, 10695], [10737, 10751, 10754, 10747], [10751, 10642, 10681, 10754],
  [4069, 10695, 10776, 4121], [10695, 10747, 10780, 10776], [10747, 10754, 10771, 10780], [10754, 10681, 10707, 10771],
  [4121, 10776, 10992, 4367], [10776, 10780, 10950, 10992], [10780, 10771, 10904, 10950], [10771, 10707, 10902, 10904],
  [4367, 10992, 10954, 4323], [10992, 10950, 10960, 10954], [10950, 10904, 10916, 10960], [10904, 10902, 10914, 10916])
# Dos : omoplates, creux de la colonne, reins.
f([1467, 8153, 8262, 1596], [8153, 8156, 8250, 8262], [8156, 8164, 8238, 8250], [8164, 8171, 8225, 8273], [8164, 8273, 8238], [8225, 8276, 8277, 8273], [8273, 8277, 8291, 8238],
  [1596, 8262, 8264, 1598], [8262, 8250, 8252, 8264], [8250, 8238, 8240, 8252], [8238, 10509, 8240], [8238, 8291, 10448, 10509],
  [1598, 8264, 10608, 3946], [8264, 8252, 10605, 10608], [8252, 8240, 10600, 10605], [8240, 10509, 8296, 10600], [10509, 10448, 8338], [10509, 8338, 8337, 8296],
  [10720, 8296, 10651, 10642], [8296, 10600, 10652, 10651], [10600, 10605, 10644, 10652], [10605, 10608, 10647, 10644], [10608, 3946, 3988, 10647],
  [3988, 10647, 10700, 4045], [10647, 10644, 10697, 10700], [10644, 10652, 10787, 10697], [10652, 10651, 10782, 10787], [10651, 10642, 10681, 10782],
  [4045, 10700, 10820, 4181], [10700, 10697, 10817, 10820], [10697, 10787, 10814, 10817], [10787, 10782, 10707, 10814], [10782, 10681, 10707],
  [4181, 10820, 11011, 4387], [10820, 10817, 11007, 11011], [10817, 10814, 10836, 11007], [10814, 10707, 10902, 10836],
  [4387, 11011, 10850, 4215], [11011, 11007, 10847, 10850], [11007, 10836, 10852, 10847], [10836, 10902, 10914, 10852])
# Bassin : toujours couvert, c'est le linge de corps.
f([4323, 10954, 10969, 4341], [10954, 10960, 10975, 10969], [10960, 10916, 10934, 10975], [10916, 10914, 10932, 10934], [10914, 10852, 10876, 10932], [10852, 10847, 10869, 10876], [10847, 10850, 10872, 10869], [10850, 4215, 4241, 10872],
  [4341, 10969, 10997, 4370], [10969, 11041, 12992, 10997], [10969, 10975, 10945, 11041], [10975, 10934, 11035, 10945], [10934, 10932, 11047, 11035], [10932, 11024, 11047],
  [10932, 10876, 11022, 11024], [10876, 10869, 11020, 11022], [10869, 10894, 11020], [10869, 10872, 10887, 10894], [10887, 11044, 10894], [10872, 4241, 4267, 10896], [10872, 10896, 11044, 10887],
  [4370, 10997, 11003, 4372], [10997, 12992, 11003], [4372, 11003, 10896, 4267], [11003, 12992, 11044, 10896], k=LINGE_BAS)
CUISSE = [10945, 11035, 11047, 11024, 11022, 11020, 10894, 11044, 12992, 11041]
EPAULE = [8276, 8048, 10423, 8123, 8098, 8337, 8338, 10448, 8291, 8277]
# Main.
POIGNET = [10219, 10223, 10227, 10225, 10228, 10233, 10534, 10231, 10222, 10220]
f([10219, 10223, 9890, 9884], [9884, 9890, 9863, 9885], [9885, 9863, 9847], [10223, 10227, 9896, 9890], [10227, 10225, 9898, 9896], [10225, 10228, 9900, 9898], [10228, 10233, 9901, 9900],
  [9890, 9896, 9843, 9863], [9896, 9898, 9907, 9843], [9898, 9900, 9887, 9907], [9900, 9901, 9838, 9887],
  [9847, 9863, 9825], [9863, 9803, 9825], [9863, 9843, 9500, 9803], [9843, 9809, 9500], [9843, 9907, 9539, 9809], [9907, 9815, 9539], [9907, 9887, 8963, 9815], [9887, 9183, 8963], [9887, 9838, 9155, 9183],
  [10233, 10534, 10493, 9901], [10534, 10231, 10497, 10493], [10231, 10222, 10501, 10497], [10222, 10220, 9869, 10501], [10220, 10219, 9884, 9839], [10220, 9839, 9860, 9869],
  [9901, 10493, 10327, 9838], [10493, 10497, 10318, 10327], [10497, 10501, 10318], [10501, 9869, 9872, 10318], [9869, 9860, 9878, 9872], [9872, 9878, 9847, 9805],
  [9838, 10327, 9737], [10327, 9188, 9737], [9838, 9737, 9155], [10327, 9698, 9188], [10327, 10318, 8996, 9698], [10318, 9659, 8996], [10318, 8804, 9659], [10318, 9872, 9620, 8804], [9872, 8612, 9620], [9872, 9805, 8612], [9847, 9825, 9805])
DOIGTS = [([9884, 9885, 9847, 9878, 9860, 9839], 'finger1-2', (0.6, 0.98), 'finger1-3', (0.46, 0.76)),
          ([9825, 9803, 9500, 9620, 8612, 9805], 'finger2-1', (0.96,), 'finger2-2', (1.0,)), ([9500, 9809, 9539, 9659, 8804, 9620], 'finger3-1', (1.0,), 'finger3-2', (1.0,)),
          ([9539, 9815, 8963, 9698, 8996, 9659], 'finger4-1', (0.98,), 'finger4-2', (0.99,)), ([8963, 9183, 9155, 9737, 9188, 9698], 'finger5-1', (0.95,), 'finger5-2', (0.96,))]
# Pied.
A = CHEVILLE = [12967, 13029, 12971, 12976, 12972, 12974, 12885, 12969, 12966]
S1 = [12818, 12816, 12855, 12890, 12888, 12870, 12825, 12824]
S2 = [12786, 12784, 12847, 12848, 12880, 12863, 12792, 12794]
T = [12389, 12461, 12592, 12722, 12751, 12740]; U = [12392, 12393, 12595, 12725, 12726, 12734]
P, Q, R, D = 12937, 13038, 12934, 12948
f([A[0], 12818, 12816, A[1]], [A[1], 12816, 12855, P], [A[1], P, A[2]], [A[2], P, D, A[3]], [A[3], D, 12464, A[4]], [P, 12855, 12890, 12906], [P, 12906, D], [D, 12906, 12815, 12464],
  [A[0], A[8], 12824, 12818], [A[8], A[7], 12824], [A[7], 12824, 12825, Q], [A[7], Q, A[6]], [A[6], Q, R, A[5]], [A[5], R, 12464, A[4]], [Q, 12825, 12870, 13043], [Q, 13043, R], [R, 13043, 12815, 12464],
  [12815, 12906, 13066], [12906, 12890, 12888, 13066], [12888, 12870, 13043, 13066], [13043, 12815, 13066])
ORTEILS = [([T[i], T[i + 1], U[i + 1], U[i]], f'toe{i + 1}-1', (0.55, 0.84)) for i in range(5)]

def jumeaux(V, corps):
    """Le reflet de chaque sommet de la peau."""
    r = np.arange(len(V)); X = V[corps]
    for d in range(0, len(corps), 500):
        Y = X[d:d + 500] * [-1, 1, 1]; r[corps[d:d + 500]] = corps[((Y[:, None] - X[None]) ** 2).sum(2).argmin(1)]
    return r

class Dessin:
    """Le dessin posé sur la peau moyenne `V` (faces `quads`), avec le reflet `jum` de chaque sommet et les os `B(nom, bout)`."""
    def __init__(s, V, quads, jum, B, normales):
        s.V, s.Q = V, quads; s.VO, s.FV = defaultdict(set), defaultdict(list); s.sommets = np.unique(np.array(quads)); s.B = B
        for q, g in enumerate(quads):
            for j in range(4): s.VO[g[j]] |= {g[j - 1], g[(j + 1) % 4]}; s.FV[g[j]].append(q)
        axe = [i for i in s.sommets if jum[i] == i]
        def res(i):
            i = {'N0': tete.N0, 'N7': tete.N7}.get(i, i) if isinstance(i, str) else i
            if isinstance(i, tuple): return int(min(axe, key=lambda j: np.hypot(V[j, 1] - i[1], V[j, 2] - i[2])))
            return int(i)
        L = [(k, [res(i) for i in l]) for k, l in tete.F + F]
        # Le bandeau de poitrine, lui aussi toujours là pour qui en porte un : la bande du torse entre deux hauteurs.
        haut, bas = V[8080, 1] - 0.012, V[8537, 1] - 0.012
        L = [(LINGE_HAUT if k == PEAU and bas < V[l, 1].mean() < haut and not {8276, 8048, 10423, 10448, 8291, 8277} & set(l) else k, l) for k, l in L]
        def souder(a, b, k=PEAU): L.extend((k, t) for t in s.coudre(a, b))
        def membre(anneau, etapes, n=None):
            for (o, bout, ts, r) in etapes:
                for t, l in s.pres(o, bout, ts, r): b = s.choisir(anneau, l, n or len(anneau)); souder(anneau, b); anneau = b
            return anneau
        a = membre(EPAULE, [('upperarm01.L', 'lowerarm01.L', (0.39, 0.57, 0.74, 0.92, 1.01), 0.09), ('lowerarm01.L', 'wrist.L', (0.09, 0.3, 0.59, 0.81), 0.07)])
        souder(a, POIGNET)
        a = membre(CUISSE, [('upperleg01.L', 'lowerleg01.L', (0.42, 0.57, 0.73, 0.9, 1.0), 0.14), ('lowerleg01.L', 'foot.L', (0.1, 0.22, 0.41, 0.65, 0.84), 0.1)])
        souder(a, CHEVILLE); souder(S1, S2); souder(S2, [T[2], T[1], T[0], U[0], U[1], U[2], U[3], U[4], U[5], T[5], T[4], T[3]])
        for base, o1, t1, o2, t2 in DOIGTS:
            a = membre(base, [(o1 + '.L', None, t1, 0.016), (o2 + '.L', None, t2, 0.016)] + ([(o2[:-1] + '3.L', None, (0.6,), 0.016)] if o2.endswith('2') else [])); L.append((PEAU, a))
        for base, o, ts in ORTEILS:
            a = membre(base, [(o + '.L', o[:4] + ('-2' if o[3] == '1' else '-3') + '.L', ts, 0.02)]); L.append((PEAU, a))
        s.F, s.K = [], []
        for k, l in L:
            l = [x for j, x in enumerate(l) if x != l[j - 1]]
            q = V[l]; n = sum(np.cross(q[j] - q[0], q[j + 1] - q[0]) for j in range(1, len(l) - 1))
            if n @ normales[l].mean(0) < 0: l = l[::-1]
            if len(l) == 4:  # le pli du carré suit la forme de la peau
                e = [sum((lambda m: m @ normales[t].mean(0) / (np.linalg.norm(m) + 1e-12))(np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])) for t in ([r[0], r[1], r[2]], [r[0], r[2], r[3]])) for r in (l, l[1:] + l[:1])]
                if e[1] > e[0]: l = l[1:] + l[:1]
            r = [int(jum[i]) for i in l]
            s.F += [l, [r[0]] + r[:0:-1]] if len(l) == 4 else [l, [int(jum[i]) for i in l][::-1]]; s.K += [k, k]
    def suite(s, a, b):
        if len(s.VO[b]) != 4: return None
        pr = {i for q in s.FV[b] if a in s.Q[q] for i in s.Q[q]}; r = [x for x in s.VO[b] if x not in pr]; return r[0] if len(r) == 1 else None
    def boucle(s, a, b):
        L = [a, b]
        while len(L) < 70:
            n = s.suite(L[-2], L[-1])
            if n is None: return None
            if n == a: return L
            L.append(n)
    def pres(s, o, bout, ts, rmax):
        """Pour chaque part de l'os, l'anneau de la peau le plus proche."""
        V = s.V; A = s.B(o); d = (s.B(bout) if bout and not bout.startswith('toe') else s.B(bout or o, 'tail')) - A; l = np.linalg.norm(d); d = d / l; vu = {}
        for i in s.sommets:
            t = (V[i] - A) @ d
            if not -0.15 * l < t < 1.15 * l or np.linalg.norm(V[i] - A - t * d) > rmax: continue
            for n in s.VO[i]:
                e = V[n] - V[i]
                if abs(e @ d) > 0.6 * np.linalg.norm(e): continue
                L = s.boucle(i, n)
                if not L or frozenset(L) in vu: continue
                X = V[L] - V[L].mean(0); aire = np.linalg.norm(sum(np.cross(X[j - 1], X[j]) for j in range(len(X)))) / 2; tt = (V[L] - A) @ d; m = V[L].mean(0) - A
                if tt.std() > 0.03 or aire < 1e-5 or np.linalg.norm(m - (m @ d) * d) > rmax * 0.6: continue
                vu[frozenset(L)] = (tt.mean() / l, L)
        return [min(vu.values(), key=lambda x: abs(x[0] - t)) for t in ts]
    def choisir(s, a, l, k):
        """k sommets de l'anneau `l`, régulièrement espacés, en face de ceux de `a`."""
        V = s.V; u = lambda X: (X - X.mean(0)) / np.linalg.norm(X - X.mean(0), axis=1, keepdims=True)
        A = u(V[a]); m = len(l); best = None
        if m <= 14 and k == len(a):  # doigts et orteils : le meilleur choix parmi tous, car leur base est irrégulière
            E = ((A[:, None] - u(V[l])[None]) ** 2).sum(2)
            for sens in (1, -1):
                for co in combinations(range(m), k):
                    co = co[::sens]; ecart = [(co[(j + 1) % k] - co[j]) * sens % m for j in range(k)]; g = 0.05 * sum((x - m / k) ** 2 for x in ecart)
                    for o in range(k):
                        r = co[o:] + co[:o]; e = g + sum(E[j, r[j]] for j in range(k))
                        if best is None or e < best[0]: best = (e, [l[x] for x in r])
            return best[1]
        for sens in (1, -1):
            for o in range(m):
                r = [l[(o + sens * int(np.floor(j * m / k + 0.5))) % m] for j in range(k)]; e = ((u(V[r]) - A) ** 2).sum()
                if best is None or e < best[0]: best = (e, r)
        return best[1]
    def coudre(s, a, b):
        """Une bande de facettes entre deux anneaux, de tailles différentes s'il le faut."""
        V = s.V; n, m = len(a), len(b)
        o = min((sum(np.linalg.norm(V[a[i]] - V[r[(o + int(i * m / n + 0.5)) % m]]) for i in range(n)), o, sens) for sens in (1, -1) for r in (b[::sens],) for o in range(m)); b = b[::o[2]]; b = b[o[1]:] + b[:o[1]]
        if n == m: return [[a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]] for i in range(n)]
        L = []; i = j = 0
        while i < n or j < m:
            d1 = np.linalg.norm(V[a[(i + 1) % n]] - V[b[j % m]]) if i < n else 9; d2 = np.linalg.norm(V[a[i % n]] - V[b[(j + 1) % m]]) if j < m else 9
            if d1 < d2: L.append([a[i % n], a[(i + 1) % n], b[j % m]]); i += 1
            else: L.append([a[i % n], b[(j + 1) % m], b[j % m]]); j += 1
        return L
