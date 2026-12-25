"""
Les gestes du pistolet, animés dans Blender : dégainer, puis recharger. Un vrai squelette, des bras en cinématique inverse accrochés à l'arme, des courbes de Bézier que l'on peut reprendre à la main dans `gestes.blend`.
Usage : python outils/blender/gestes.py <poste.json> [--blend]
Écrit src/style/gestes-blender.json : ce que lit `courte.ts`. Les mains et leurs prises restent celles calculées sur la vraie peau (`outils/prises.ts`).
Repère du jeu : x devant, y haut, z à droite. Celui de Blender : (x, -z, y).
Les quatre temps du dégainé suivent le manuel (FM 3-23.35, domaine public) : la main descend sur la crosse, coude en arrière ; l'arme sort droit vers le haut ; le canon se couche contre les côtes ; les deux mains se rejoignent devant la poitrine, puis poussent.
"""
import json, math, sys
import bpy
from mathutils import Matrix, Quaternion, Vector
POSTE = json.load(open(sys.argv[1])); IPS = 120; ICI = __file__.rsplit('/outils/', 1)[0]
B = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # jeu -> Blender
vb = lambda p: B @ Vector(p)
qb = lambda q: (B @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix() @ B.transposed()).to_quaternion()
vj = lambda v: B.transposed() @ v
def qj(q): r = (B.transposed() @ q.to_matrix() @ B).to_quaternion(); return [r.x, r.y, r.z, r.w]
tour = lambda x=0, y=0, z=0: Quaternion((0, 1, 0), y) @ Quaternion((0, 0, 1), z) @ Quaternion((1, 0, 0), x)  # repère du jeu : cap, puis hausse, puis roulis
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = IPS
OS = {o['nom']: o for o in POSTE['os']}; NOMS = [o['nom'] for o in POSTE['os']]
MILIEU = (Vector(OS['upperarm_l']['p']) + Vector(OS['upperarm_r']['p'])) / 2; U = POSTE['haut'] / 1.75
ETUI = Vector(POSTE['etui']['p']), Quaternion([POSTE['etui']['q'][i] for i in (3, 0, 1, 2)])

# --- Le corps habillé, son squelette et ses poids ---
arm = bpy.data.objects.new('squelette', bpy.data.armatures.new('squelette')); S.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for n in NOMS:
    b = arm.data.edit_bones.new(n); b.head = vb(OS[n]['p']); f = [m for m in NOMS if OS[m]['de'] == NOMS.index(n)]
    suite = {'pelvis': 'spine_01', 'spine_03': 'neck_01', 'hand_l': 'middle_01_l', 'hand_r': 'middle_01_r'}.get(n, f[0] if f else None)
    b.tail = vb(OS[suite]['p']) if suite else b.head + (b.head - vb(OS[NOMS[OS[n]['de']]]['p'])).normalized() * (0.12 if n == 'head' else 0.022)
    if (b.tail - b.head).length < 0.01: b.tail = b.head + Vector((0, 0, 0.03))
for n in NOMS:
    if OS[n]['de'] >= 0: arm.data.edit_bones[n].parent = arm.data.edit_bones[NOMS[OS[n]['de']]]
bpy.ops.object.mode_set(mode='OBJECT')
def matiere(c, nom):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom); r = [((c >> s) & 255) / 255 for s in (16, 8, 0)]; m.diffuse_color = [x ** 2.2 for x in r] + [1]; return m
def maille(nom, P, F, couleurs, lisse=True):
    me = bpy.data.meshes.new(nom); me.from_pydata([vb(p) for p in P], [], F); rang = {}
    for c in couleurs:
        if c not in rang: rang[c] = len(rang); me.materials.append(matiere(c, f'{c:06x}'))
    me.polygons.foreach_set('material_index', [rang[c] for c in couleurs]); me.polygons.foreach_set('use_smooth', [lisse] * len(F)); o = bpy.data.objects.new(nom, me); S.collection.objects.link(o); return o
corps = maille('corps', POSTE['points'], [f[:3] for f in POSTE['facettes']], [f[3] for f in POSTE['facettes']])
from mathutils.kdtree import KDTree
kd = KDTree(POSTE['peau'])
for i in range(POSTE['peau']): kd.insert(Vector(POSTE['points'][i]), i)
kd.balance(); poids = {}
# Les aides du jeu (épaule, torsion de l'avant-bras, haut du bras) reviennent à leur os.
APPUI = {len(NOMS) + k: NOMS.index(n) for k, n in enumerate(('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'upperarm_l', 'upperarm_r'))}
for i, p in enumerate(POSTE['points']):
    t = {}
    for o, w in POSTE['tenus'][i if i < POSTE['peau'] else kd.find(Vector(p))[1]]: o = APPUI.get(o, o); t[o] = t.get(o, 0) + w
    for o, w in t.items(): poids.setdefault(o, {}).setdefault(round(w, 2), []).append(i)
for o, l in poids.items():
    g = corps.vertex_groups.new(name=NOMS[o])
    for w, i in l.items(): g.add(i, w, 'REPLACE')
mod = corps.modifiers.new('squelette', 'ARMATURE'); mod.object = arm; mod.use_deform_preserve_volume = True

# --- Le pistolet, et ce qui commande les bras ---
def vide(nom, parent=None, forme='ARROWS', t=0.05):
    o = bpy.data.objects.new(nom, None); o.empty_display_type = forme; o.empty_display_size = t; o.rotation_mode = 'QUATERNION'; S.collection.objects.link(o); o.parent = parent; return o
arme = vide('arme')
for x in POSTE['pistolet']: maille('pistolet : ' + x['nom'], x['points'], x['facettes'], [x['couleur']] * len(x['facettes']), False).parent = arme
gauche = vide('main gauche'); coudes = {s: vide(f'coude {s}', forme='SPHERE', t=0.03) for s in 'rl'}; cible = {'r': vide('paume droite'), 'l': vide('paume gauche')}
for s in 'rl':
    c = arm.pose.bones[f'lowerarm_{s}'].constraints.new('IK'); c.target = cible[s]; c.pole_target = coudes[s]; c.pole_angle = -math.pi / 2; c.chain_count = 2
tronc = vide('buste'); tete = vide('tete'); bassin = vide('bassin'); suivi = vide('mesures', forme='PLAIN_AXES')
for n in ('approche', 'doigts', 'avance gauche', 'rejoint'): suivi[n] = 0.0

# --- Des clés, reliées par des courbes de Bézier sans dépassement ---
def cle(o, chemin, cles, conv, t0=0.0, repartir='AUTO_CLAMPED'):
    for t, v in cles:
        w = conv(v)
        if chemin.startswith('['): o[chemin[2:-2]] = float(w)
        else: setattr(o, chemin, w)
        o.keyframe_insert(chemin, frame=(t0 + t) * IPS)
def courbes(o):
    a = o.animation_data and o.animation_data.action
    if not a: return []
    return [f for l in a.layers for st in l.strips for cb in st.channelbags for f in cb.fcurves]
def accorder(l):
    """D'une clé à l'autre, une rotation prend toujours le plus court chemin."""
    r = []
    for t, q in l:
        if r and r[-1][1].dot(q) < 0: q = -q
        r.append((t, q))
    return r
M = lambda x, y, z: MILIEU + Vector((x, y, z)) * U
D = math.radians
DUREE = 0.55
def etui(monte): return ETUI[0] + ETUI[1] @ Vector((-monte, 0, 0))

# ===== Dégainer (s) =====
G0 = 0.0
cle(arme, 'location', [(0, etui(0)), (0.17, etui(0)), (0.2, etui(0.012)), (0.28, etui(0.135) + Vector((0.02, 0, 0.004))), (0.365, M(0.13, -0.27, 0.16)), (0.45, M(0.27, -0.13, 0.03)), (DUREE, M(0.42, -0.02, 0.0))], vb, G0)
cle(arme, 'rotation_quaternion', accorder([(t, qb([q.x, q.y, q.z, q.w])) for t, q in [(0, ETUI[1]), (0.17, ETUI[1]), (0.245, ETUI[1]), (0.29, tour(0.02, 0, D(-78))), (0.38, tour(0.0, D(2), D(-8))), (0.45, tour(0, 0, D(2))), (DUREE, tour(0, 0, 0))]]), lambda q: q, G0)
cle(suivi, '["approche"]', [(0, 0), (0.165, 1), (DUREE, 1)], float, G0)
cle(suivi, '["doigts"]', [(0, 0), (0.07, 1), (0.12, 0.9), (0.195, 0), (DUREE, 0)], float, G0)
cle(suivi, '["avance gauche"]', [(0, 0), (0.07, 0), (0.27, 1), (DUREE, 1)], float, G0)
cle(suivi, '["rejoint"]', [(0, 0), (0.30, 0), (0.45, 1), (DUREE, 1)], float, G0)
# La main gauche attend devant le sternum, déjà tournée comme elle prendra l'arme.
cle(gauche, 'location', [(0, M(0.17, -0.24, -0.06)), (0.2, M(0.19, -0.2, -0.055)), (0.34, M(0.215, -0.155, -0.035)), (DUREE, M(0.27, -0.13, 0.0))], vb, G0)
cle(coudes['r'], 'location', [(0, (-0.5, -0.7, 0.35)), (0.1, (-0.95, -0.25, 0.38)), (0.17, (-0.95, -0.2, 0.42)), (0.28, (-0.8, -0.5, 0.6)), (0.38, (-0.6, -0.75, 0.42)), (0.47, (-0.25, -0.95, 0.4)), (DUREE, (0, -1, 0.35))], lambda d: vb(d), G0)
cle(coudes['l'], 'location', [(0, (-0.4, -0.85, -0.35)), (0.28, (-0.1, -0.95, -0.42)), (DUREE, (0, -1, -0.35))], lambda d: vb(d), G0)
#   buste : (roulis, cap, hausse) en radians ; bassin : de combien il descend (m).
cle(tronc, 'location', [(0, (0, 0, 0)), (0.14, (0.05, -0.13, -0.015)), (0.25, (0.035, -0.12, -0.035)), (0.38, (0, 0.035, -0.055)), (0.48, (0, 0.012, -0.02)), (DUREE, (0, 0, 0))], Vector, G0)
cle(bassin, 'location', [(0, (0, 0, 0)), (0.16, (0.007, 0, 0)), (0.36, (0.02, 0, 0)), (DUREE, (0, 0, 0))], Vector, G0)
fin_degaine = round(DUREE * IPS)

# ===== Recharger : par-dessus la mécanique du chargeur (`recharge.ts`), comptée en images (30 par seconde) =====
R0 = 1.0; j = lambda l: [(a / 30, v) for a, v in l]; add = vide('arme, en plus')
#   L'arme : le puits se tourne vers la main qui vient ; elle encaisse la paume, puis la culasse qui claque.
cle(add, 'location', j([(0, (0, 0, 0)), (17, (0.02, -0.01, 0)), (30, (0.03, -0.02, -0.004)), (46, (0.03, -0.02, -0.004)), (52.4, (0.03, -0.026, -0.002)), (54.2, (0.03, -0.005, 0)), (58, (0.03, -0.018, 0)), (65.5, (0.03, -0.01, 0)), (69.6, (0.045, -0.01, 0)), (71.2, (0.052, -0.006, 0)), (75, (0.0, 0.002, 0)), (87, (0, 0, 0))]), Vector, R0)
cle(add, 'scale', j([(0, (0, 0, 0)), (14, (0.05, 0, 0.02)), (24, (0.34, 0.1, 0.02)), (46, (0.36, 0.12, 0.0)), (52.4, (0.3, 0.1, -0.05)), (54.2, (0.27, 0.09, 0.02)), (59, (0.16, 0.04, -0.03)), (66, (0.1, -0.08, 0.0)), (69.8, (0.08, -0.08, -0.02)), (71.4, (0.07, -0.06, -0.075)), (76, (0.03, -0.02, 0.012)), (87, (0, 0, 0))]), Vector, R0)
cle(tronc, 'location', j([(0, (0, 0, 0)), (10, (0, -0.015, 0.01)), (31, (-0.055, 0.12, -0.035)), (37, (-0.055, 0.125, -0.04)), (48, (-0.01, 0.02, -0.02)), (52, (0, -0.02, -0.01)), (54.5, (0.008, -0.035, 0.018)), (60, (0, -0.05, -0.01)), (67, (0.01, -0.085, -0.03)), (71, (0, -0.03, 0.012)), (78, (0, 0.012, -0.01)), (87, (0, 0, 0))]), Vector, R0)
cle(bassin, 'location', j([(0, (0, 0, 0)), (32, (0.014, 0, 0)), (46, (0.006, 0, 0)), (54, (0.013, 0, 0)), (62, (0.004, 0, 0)), (70, (0.01, 0, 0)), (87, (0, 0, 0))]), Vector, R0)
#   La tête : un coup d'œil à la poche, le puits, puis déjà la cible pendant qu'il tire la culasse.
cle(tete, 'location', j([(0, (0, 0, 0)), (12, (0, 0.02, 0.02)), (24, (0, 0.2, -0.2)), (33, (0, 0.21, -0.22)), (43, (0, 0.03, 0.0)), (54, (0, 0.0, 0.02)), (62, (0, 0.0, 0.16)), (70, (0, 0.0, 0.3)), (87, (0, 0, 0.32))]), Vector, R0)
fin_recharge = 174

# Des courbes partout amorties, jamais de dépassement qu'on n'a pas voulu.
for o in bpy.data.objects:
    for f in courbes(o):
        for k in f.keyframe_points: k.interpolation = 'BEZIER'; k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'
        f.update()
S.frame_start = 0; S.frame_end = int((R0 + 2.9) * IPS)

# --- Relever : ce que donnent vraiment les courbes, image par image ---
r4 = lambda v: [round(float(x), 4) for x in v]
deg = []; inv = ETUI[1].inverted()
for i in range(fin_degaine + 1):
    S.frame_set(i); p = vj(arme.matrix_world.translation); q = Quaternion([qj(arme.matrix_world.to_quaternion())[k] for k in (3, 0, 1, 2)]); pe = inv @ (p - ETUI[0]); qe = inv @ q; pm = (p - MILIEU) / U
    deg.append(r4([*pe, qe.x, qe.y, qe.z, qe.w, *pm, q.x, q.y, q.z, q.w, suivi['approche'], suivi['doigts'], suivi['avance gauche'], suivi['rejoint'], *((vj(gauche.matrix_world.translation) - MILIEU) / U), *vj(coudes['r'].location).normalized(), *vj(coudes['l'].location).normalized(), *tronc.location, bassin.location.x]))
rec = []
for i in range(fin_recharge + 1):
    S.frame_set(int(R0 * IPS + i * 2)); rec.append(r4([*add.location, *add.scale, *tronc.location, bassin.location.x, *tete.location]))
json.dump({'degaine': deg, 'recharge': rec}, open(ICI + '/src/style/gestes-blender.json', 'w'), separators=(',', ':'))
print(len(deg), 'images de dégainé,', len(rec), 'de recharge')

if '--blend' in sys.argv:
    # Pour ouvrir le fichier et tout voir bouger : les paumes suivent l'arme, les coudes leur direction.
    for s in 'rl':
        po = vb(OS[f'hand_{s}']['p']); pal = vb(POSTE['paume'][s])
        for i in range(0, fin_degaine + 1, 2):
            S.frame_set(i); a = suivi['approche'] if s == 'r' else suivi['avance gauche']; k = suivi['rejoint']
            but = arme.matrix_world @ vb((-0.075, -0.045, 0.03)) if s == 'r' else (gauche.matrix_world.translation + vb((-0.07, -0.05, -0.05))).lerp(arme.matrix_world @ vb((-0.045, -0.06, -0.055)), k)
            cible[s].location = po.lerp(but, a); cible[s].keyframe_insert('location', frame=i)
    d = {s: [] for s in 'rl'}
    for s in 'rl':
        ep = vb(OS[f'upperarm_{s}']['p']); l = []
        for i in range(0, fin_degaine + 1, 2): S.frame_set(i); l.append((i, ep.lerp(cible[s].location, 0.5) + coudes[s].location.normalized() * 0.6))
        coudes[s].animation_data_clear()
        for i, p in l: coudes[s].location = p; coudes[s].keyframe_insert('location', frame=i)
    S.frame_end = fin_degaine
    bpy.ops.wm.save_as_mainfile(filepath=ICI + '/outils/blender/gestes.blend', compress=True)
