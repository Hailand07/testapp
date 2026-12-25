"""Les mains : la peau fine de MakeHuman, repliée en moins de facettes sans perdre ni les phalanges, ni les ongles, ni les plis des articulations.

On retire les sommets un à un, le moins utile d'abord (l'écart aux plans des facettes voisines). L'écart se mesure main ouverte ET poing fermé :
une articulation garde donc assez de plis pour se fermer comme une vraie. Les sommets qui restent sont ceux de MakeHuman : un seul dessin sert à tous.
"""
import heapq
import numpy as np

def tourne(axe, an):
    a = axe / np.linalg.norm(axe); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(an) * K + (1 - np.cos(an)) * K @ K

def fermer(V, W, J, ici, ferme=(1.35, 1.65, 1.05), pouce=(0.35, 0.6, 0.9)):
    """Les sommets `ici`, les doigts repliés vers la paume. `W[nom]` : le poids d'un os sur chaque sommet ; `J[nom]` : (tête, bout) de l'os."""
    P, reste = np.zeros((len(ici), 3)), np.ones(len(ici)); large = J['finger2-1'][0] - J['finger5-1'][0]
    for d in range(1, 6):
        R, t = np.eye(3), np.zeros(3)
        for k in (1, 2, 3):
            n = f'finger{d}-{k}'; a, b = J[n]; dos = np.cross(large, J['finger3-1'][0] - J['wrist'][0]); axe = np.cross(b - a, dos) if d > 1 else np.cross(b - a, np.cross(large, b - a) * 0.4 + dos)
            Q = tourne(axe, -(pouce if d == 1 else ferme)[k - 1]); c = R @ a + t; R = R @ Q; t = c - R @ a
            w = W[n][ici]; P += w[:, None] * (V[ici] @ R.T + t); reste -= w
    return P + reste[:, None] * V[ici]

def simplifier(poses, tris, fixes, bord, cible, genre):
    """`poses` : les mêmes sommets dans plusieurs poses. `bord` : {sommet de l'ouverture : celui des sommets gardés sur lequel il se fond}. `genre` : la matière de chaque facette ; la limite entre deux matières reste une ligne. Rend les facettes restantes, et leur matière."""
    T = [tuple(t) for t in tris]; n = len(poses[0]); vois = [set() for _ in range(n)]
    for i, t in enumerate(T):
        for s in t: vois[s].add(i)
    Q = [np.zeros((n, 4, 4)) for _ in poses]
    def plan(X, t): m = np.cross(X[t[1]] - X[t[0]], X[t[2]] - X[t[0]]); l = np.linalg.norm(m); return (m / l, l / 2) if l > 1e-14 else (m * 0, 0)
    for q, X in zip(Q, poses):
        for t in T:
            m, a = plan(X, t); p = np.append(m, -m @ X[t[0]]); K = np.outer(p, p) * a
            for s in t: q[s] += K
    vivant = [True] * len(T); la = [True] * n; vers = 0; version = [0] * n
    def voisins(i): return {s for f in vois[i] for s in T[f]} - {i}
    def cout(i, j):
        """Fondre i dans j."""
        e = 0
        for q, X in zip(Q, poses): x = np.append(X[j], 1); e += max(0, x @ (q[i] + q[j]) @ x)
        l = min(np.linalg.norm(X[i] - X[j]) for X in poses)
        return e + 1e-12 * l
    def limite(i): return len({genre[f] for f in vois[i]}) > 1
    def permis(i, j):
        if len(voisins(i) & voisins(j)) != 2: return False
        # Un sommet du bord d'un ongle ne glisse que le long de ce bord.
        if limite(i) and len({genre[f] for f in vois[i] if j in T[f]}) < 2: return False
        for X in poses:
            for f in vois[i]:
                t = T[f]
                if j in t: continue
                m0, a0 = plan(X, t); u = tuple(j if s == i else s for s in t); m1, a1 = plan(X, u); L = max(np.linalg.norm(X[u[k]] - X[u[k - 1]]) for k in range(3))
                if m0 @ m1 < 0.25 or a1 < 0.035 * L * L: return False
        return True
    def fondre(i, j):
        for q in Q: q[j] += q[i]
        for f in list(vois[i]):
            if j in T[f]:
                vivant[f] = False
                for s in T[f]: vois[s].discard(f)
            else: T[f] = tuple(j if s == i else s for s in T[f]); vois[j].add(f)
        vois[i].clear(); la[i] = False
        for s in voisins(j) | {j}: version[s] += 1
    for i, j in bord.items(): fondre(i, j)
    H = []
    def poser(i):
        if i in fixes or not la[i]: return
        for j in voisins(i): heapq.heappush(H, (cout(i, j), i, j, version[i]))
    for i in range(n): poser(i)
    while H and sum(vivant) > cible:
        c, i, j, v = heapq.heappop(H)
        if not la[i] or not la[j] or version[i] != v or j not in voisins(i) or not permis(i, j): continue
        fondre(i, j)
        for s in voisins(j) | {j}: poser(s)
    g = [f for f in range(len(T)) if vivant[f]]; return [T[f] for f in g], [genre[f] for f in g]

def ongles(V, quads, J):
    """Les faces de chaque ongle, à gauche : la plaque lisse au dos du bout du doigt, jusqu'au bourrelet de petites facettes qui l'entoure."""
    from collections import defaultdict
    E = defaultdict(list)
    for k, g in enumerate(quads):
        for j in range(4): E[frozenset((g[j - 1], g[j]))].append(k)
    N = np.array([np.cross(V[g[2]] - V[g[0]], V[g[3]] - V[g[1]]) / 2 for g in quads]); aire = np.linalg.norm(N, axis=1); N /= aire[:, None]; C = np.array([V[g].mean(0) for g in quads]); r = []
    dos = np.cross(J['finger2-1'][0] - J['finger5-1'][0], J['finger3-1'][0] - J['wrist'][0])
    for d in range(1, 6):
        a, b = J[f'finger{d}-3']; ax = (b - a) / np.linalg.norm(b - a); l = np.linalg.norm(b - a)
        if d == 1: u = np.cross([0, 0, 1.0], ax); u /= np.linalg.norm(u); v = tourne(ax, 2 * np.pi / 3) @ u
        else: v = dos - (dos @ ax) * ax; v /= np.linalg.norm(v)
        t = (C - a) @ ax / l; loin = np.linalg.norm(C - a - np.outer((C - a) @ ax, ax), axis=1)
        k0 = max((k for k in range(len(quads)) if 0.5 < t[k] < 1.05 and loin[k] < 0.012 and N[k] @ v > 0.7), key=lambda k: aire[k] * (N[k] @ v)); q, vu = [k0], set()
        while q:
            k = q.pop()
            if k in vu: continue
            vu.add(k); g = quads[k]
            q += [m for j in range(4) for m in E[frozenset((g[j - 1], g[j]))] if aire[m] > 0.3 * aire[k0] and N[m] @ N[k0] > 0.6 and N[m] @ N[k] > 0.87 and t[m] > 0.25]
        r.append(sorted(vu))
    return r
