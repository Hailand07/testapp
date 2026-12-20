import { creerForme, normaliserDims, type Forme, type TypeForme } from '../monde/formes';
import { creerLoi, type Loi, type Portee, type SorteLoi } from '../lois/lois';
import type { CleMateriau, V3 } from '../batir/treillis';

/**
 * Étape 7 — Expériences et défis. Ce module ne contient que des données et des règles :
 * il ne dépend ni de Three.js ni de la page, et il est testé seul (tests/experiences.test.ts).
 *
 * Une expérience est une scène toute prête (formes et lois), des billes lancées à des instants donnés,
 * parfois une action (une charge posée sur un pont), et un récit que le narrateur lit au bon moment.
 * Un défi est une scène, une consigne, une règle à respecter et une vérification.
 */

export interface Recit {
  /** Instant (s, temps de la simulation) où la phrase apparaît. */
  t: number;
  titre: string;
  texte: string;
  chiffres?: string;
}

export interface Tir {
  t: number;
  depart: V3;
  vitesse: V3;
}

/** Changer les dimensions d'une forme (trouvée par son nom) à un instant donné. */
export interface Action {
  t: number;
  forme: string;
  dims: Record<string, number>;
}

/** Où regarder : le point visé et la place de la caméra. */
export interface Cadre {
  cible: V3;
  camera: V3;
}

export interface Contenu {
  formes: Forme[];
  lois: Loi[];
}

export interface Experience {
  id: string;
  nom: string;
  /** Qui, et quand. */
  qui: string;
  resume: string;
  contenu: () => Contenu;
  tirs: Tir[];
  actions: Action[];
  recit: Recit[];
  cadre: Cadre;
}

/** Ce que le banc mesure à chaque image pendant un défi. */
export interface EtatDefi {
  /** Lois allumées. */
  lois: number;
  /** La bille tirée par « Essayer » (null avant le premier tir). */
  bille: V3 | null;
  marcheur: V3;
  formes: Forme[];
  /** Structures : barres restantes, effondrement. */
  structures: Record<string, { actives: number; total: number; effondree: boolean }>;
}

export interface Verdict {
  etat: 'en-cours' | 'reussi' | 'interdit';
  message: string;
  /** Pour les défis à score (moins = mieux). */
  score?: number;
}

export interface Defi {
  id: string;
  nom: string;
  consigne: string;
  /** Ce que fait le bouton « Essayer ». */
  essai: 'tir' | 'marcheur';
  contenu: () => Contenu;
  tir?: Tir;
  /** Départ du Marcheur et direction (radians, 0 = vers +z, π/2 = vers +x). */
  marcheur?: { depart: V3; cap: number };
  cadre: Cadre;
  /** Unité du score, s'il y en a un (moins = mieux). */
  score?: string;
  verifier: (e: EtatDefi) => Verdict;
}

// ---------------------------------------------------------------- Aides de construction

function fabrique() {
  const formes: Forme[] = [];
  const lois: Loi[] = [];
  const forme = (type: TypeForme, nom: string, position: V3, dims: Record<string, number> = {}, materiau?: CleMateriau) => {
    const f = creerForme(type, formes, position);
    f.nom = nom;
    f.position = [...position];
    f.dims = normaliserDims(type, { ...f.dims, ...dims });
    if (materiau) f.materiau = materiau;
    formes.push(f);
    return f;
  };
  const loi = (sorte: SorteLoi, portee: Portee, valeurs: Record<string, number> = {}, formules?: Loi['formules']) => {
    const l = creerLoi(sorte, portee);
    l.valeurs = { ...l.valeurs, ...valeurs };
    if (formules) l.formules = formules;
    lois.push(l);
    return l;
  };
  return { formes, lois, forme, loi, fin: (): Contenu => ({ formes, lois }) };
}

const zone = (centre: V3, rayon: number): Portee => ({ type: 'zone', centre, rayon });
const v2 = (x: number) => x.toFixed(2).replace('.', ',');

// ---------------------------------------------------------------- Expériences célèbres

/** Air très épais dans la bulle de gauche : a = −k v. */
export const K_AIR = 2.5;
/** Hauteur de lâcher de la chute libre (m). */
export const H_CHUTE = 6;
/** Planète du canon de Newton : centre, rayon, force du centre (a = k / r²). */
export const PLANETE = { centre: [0, 15, -6] as V3, rayon: 3, k: 400 };
const R_TIR = PLANETE.rayon + 0.35;
/** Vitesse d'une orbite circulaire au ras du sol de la planète : v = √(k / r). */
export const V_ORBITE = Math.sqrt(PLANETE.k / R_TIR);
/** Raideur de l'oscillateur (a = −k x), et sa période T = 2π / √k. */
export const K_RESSORT = 4;
export const PERIODE = (2 * Math.PI) / Math.sqrt(K_RESSORT);

export const EXPERIENCES: Experience[] = [
  {
    id: 'chute',
    nom: 'La plume et le marteau',
    qui: 'Galilée, vers 1590 · David Scott sur la Lune, 1971',
    resume: 'Deux billes lâchées de 6 m : l’une dans l’air très épais, l’autre dans le vide.',
    contenu: () => {
      const s = fabrique();
      s.forme('cylindre', 'Repère 6 m', [-3, 0, -0.8], { rayon: 0.08, hauteur: H_CHUTE });
      s.forme('cylindre', 'Repère 6 m (vide)', [3, 0, -0.8], { rayon: 0.08, hauteur: H_CHUTE });
      s.loi('libre', zone([-3, 3.6, 0], 3.6), {}, { ax: `-${K_AIR} * vx`, ay: `-${K_AIR} * vy`, az: `-${K_AIR} * vz` });
      return s.fin();
    },
    tirs: [
      { t: 0.4, depart: [-3, H_CHUTE, 0], vitesse: [0, 0, 0] },
      { t: 0.4, depart: [3, H_CHUTE, 0], vitesse: [0, 0, 0] },
    ],
    actions: [],
    recit: [
      { t: 0, titre: 'Deux billes, 6 m de haut', texte: 'À gauche, une bulle d’air très épais qui freine tout ce qui bouge ; à droite, le vide.', chiffres: `air : a = −${K_AIR} v` },
      { t: 1.5, titre: 'Dans le vide : 6 m en 1,1 s', texte: 'Sans air, rien ne retient la bille : elle accélère de 9,81 m/s chaque seconde.', chiffres: `h = ½ g t²  →  t = √(2h / g) = ${v2(Math.sqrt((2 * H_CHUTE) / 9.81))} s` },
      { t: 3, titre: 'Dans l’air, elle traîne', texte: 'L’air freine d’autant plus qu’on va vite : la bille atteint vite une vitesse limite. Ce n’est pas la masse qui compte : en 1971, sur la Lune sans air, David Scott a lâché un marteau et une plume. Ils ont touché le sol ensemble.', chiffres: `vitesse limite : v = g / k = ${v2(9.81 / K_AIR)} m/s` },
    ],
    cadre: { cible: [0, 3, 0], camera: [0, 4.2, 13] },
  },
  {
    id: 'galilee',
    nom: 'Le plan incliné',
    qui: 'Galilée, 1604',
    resume: 'Une bille descend une pente douce : la distance grandit comme le carré du temps.',
    contenu: () => {
      const s = fabrique();
      s.forme('rampe', 'Plan incliné', [0, 0, 0], { longueur: 10, largeur: 2, hauteur: 2.5 });
      return s.fin();
    },
    tirs: [{ t: 0.4, depart: [4.7, 2.62, 0], vitesse: [0, 0, 0] }],
    actions: [],
    recit: [
      { t: 0, titre: 'Ralentir la chute', texte: 'Trop rapide pour être mesurée, la chute devient lente sur une pente douce. Galilée chronométrait avec l’eau qui coule d’un seau.', chiffres: 'pente : 2,5 m pour 10 m, θ = 14°' },
      { t: 1.4, titre: '1 seconde : un peu plus d’1 m', texte: 'Regarde la traînée : la bille va de plus en plus vite.', chiffres: 'a ≈ g (sin θ − 0,04 cos θ) ≈ 2 m/s²' },
      { t: 2.4, titre: '2 secondes : 4 fois plus loin', texte: 'Dans des temps égaux, les distances parcourues vont comme 1, 3, 5, 7… : la distance totale vaut ½ a t².', chiffres: 'd = ½ a t²' },
      { t: 3.6, titre: 'Ce que Galilée en tira', texte: 'Quelle que soit la pente, c’est la même loi : la chute libre n’est que la pente la plus raide. (Une vraie boule qui roule descend un peu moins vite, 5/7 de cette accélération : ici la bille glisse.)' },
    ],
    cadre: { cible: [0, 1.2, 0], camera: [-1, 4.5, 12] },
  },
  {
    id: 'newton',
    nom: 'Le canon de Newton',
    qui: 'Isaac Newton, 1687',
    resume: 'Un canon au sommet d’une petite planète tire de plus en plus fort, jusqu’à l’orbite.',
    contenu: () => {
      const s = fabrique();
      const [cx, cy, cz] = PLANETE.centre;
      const p = s.forme('sphere', 'Planète', [cx, cy - PLANETE.rayon, cz], { rayon: PLANETE.rayon });
      s.loi('pesanteur', zone(PLANETE.centre, 10), { g: 0 });
      s.loi('attraction', { type: 'forme', forme: p.id }, { k: PLANETE.k });
      return s.fin();
    },
    tirs: [5, 8, V_ORBITE, 13].map((v, i) => ({
      t: 0.5 + i * 3,
      depart: [PLANETE.centre[0], PLANETE.centre[1] + R_TIR, PLANETE.centre[2]] as V3,
      vitesse: [v, 0, 0] as V3,
    })),
    actions: [],
    recit: [
      { t: 0, titre: 'Un canon sur une montagne', texte: 'Newton imagine un canon au sommet d’une montagne. Ici, une petite planète qui attire tout vers son centre.', chiffres: `a = k / r², k = ${PLANETE.k} m³/s²` },
      { t: 2, titre: 'Lent : elle retombe vite', texte: 'Le boulet part à 5 m/s et tombe tout près.' },
      { t: 4.5, titre: 'Plus vite : plus loin', texte: 'À 8 m/s, il tombe plus loin : le sol se courbe sous lui pendant qu’il tombe.' },
      { t: 7, titre: 'À la bonne vitesse : il tombe sans fin', texte: 'Le boulet tombe toujours, mais le sol fuit sous lui aussi vite : il fait le tour. C’est une orbite.', chiffres: `v = √(k / r) = √(${PLANETE.k} / ${v2(R_TIR)}) = ${v2(V_ORBITE)} m/s` },
      { t: 10, titre: 'Encore plus vite : une ellipse', texte: 'À 13 m/s, l’orbite s’allonge. Au-delà de la vitesse de libération, le boulet ne reviendrait plus.', chiffres: `libération : √(2k / r) = ${v2(Math.SQRT2 * V_ORBITE)} m/s` },
    ],
    cadre: { cible: PLANETE.centre, camera: [0, 18, 16] },
  },
  {
    id: 'hooke',
    nom: 'L’oscillateur',
    qui: 'Robert Hooke, 1678 · Christiaan Huygens',
    resume: 'Deux billes tenues par un ressort invisible, l’une tirée à 1 m, l’autre à 3 m : elles battent ensemble.',
    contenu: () => {
      const s = fabrique();
      s.loi('pesanteur', zone([0, 3, 0], 4.5), { g: 0 });
      s.loi('libre', zone([0, 3, 0], 4.5), {}, { ax: `-${K_RESSORT} * x`, ay: `-${K_RESSORT} * (y - 3)`, az: `-${K_RESSORT} * z` });
      return s.fin();
    },
    tirs: [
      { t: 0.4, depart: [1, 3, 0], vitesse: [0, 0, 0] },
      { t: 0.4, depart: [-3, 3, 0], vitesse: [0, 0, 0] },
    ],
    actions: [],
    recit: [
      { t: 0, titre: 'Un ressort vers le centre', texte: 'Dans la bulle, plus on s’éloigne du centre, plus on est rappelé : c’est la loi de Hooke.', chiffres: `a = −k x, k = ${K_RESSORT} s⁻²` },
      { t: 0.4 + PERIODE / 4, titre: 'Au centre, ensemble', texte: 'La bille tirée à 3 m va 3 fois plus vite : elles arrivent au centre au même instant.' },
      { t: 0.4 + PERIODE + 0.2, titre: 'Même battement, toute amplitude', texte: 'La durée d’un aller-retour ne dépend pas de l’écart : c’est pour cela qu’un ressort donne l’heure. Huygens en fit des horloges (pendule en 1657, ressort spiral en 1675).', chiffres: `T = 2π / √k = ${v2(PERIODE)} s` },
    ],
    cadre: { cible: [0, 3, 0], camera: [0, 4.5, 10] },
  },
  {
    id: 'ponts',
    nom: 'Même pont, deux matériaux',
    qui: 'Les concours de ponts des écoles d’ingénieurs',
    resume: 'Deux ponts identiques, barres de 2 cm : balsa à gauche, acier à droite. On pose 2 kN au milieu.',
    contenu: () => {
      const s = fabrique();
      for (const [x, m, nom] of [[-5, 'balsa', 'Pont en balsa'], [5, 'acier', 'Pont en acier']] as const) {
        s.forme('trou', `Ravin (${m})`, [x, 0, 0], { largeur: 6.4, longueur: 2.6, profondeur: 3 });
        s.forme('pont', nom, [x, 0, 0], { portee: 8, travees: 6, section: 2, charge: 0 }, m);
      }
      return s.fin();
    },
    tirs: [],
    actions: [
      { t: 2.5, forme: 'Pont en balsa', dims: { charge: 2 } },
      { t: 2.5, forme: 'Pont en acier', dims: { charge: 2 } },
    ],
    recit: [
      { t: 0, titre: 'Deux ponts identiques', texte: 'Même forme, même portée (8 m), mêmes barres de 2 cm. Seul le matériau change : balsa à gauche, acier à droite.' },
      { t: 2.5, titre: '2 kN au milieu', texte: 'On pose au milieu de chaque pont le poids d’environ 200 kg.' },
      { t: 3.6, titre: 'Le balsa cède, l’acier tient', texte: 'Les barres poussées flambent quand elles dépassent leur charge critique. L’acier est 60 fois plus raide que le balsa : ses barres tiennent 60 fois plus avant de se courber.', chiffres: 'F = π² E I / L² · E : balsa 3,5 GPa, acier 210 GPa' },
    ],
    cadre: { cible: [0, 0.5, 0], camera: [0, 6.5, 17] },
  },
];

// ---------------------------------------------------------------- Défis

/** Défi du trou : le trou visé (centre, demi-largeurs). */
export const TROU = { x: 9, z: 0, demiX: 2, demiZ: 1.5 };
export const TIR_TROU: Tir = { t: 0, depart: [-6, 1, 0], vitesse: [4, 3, 0] };
/** Défi du pont : bout du ravin à atteindre, règles du pont. */
export const PONT_DEFI = { arrivee: 5.6, portee: 10, section: 3, materiau: 'balsa' as CleMateriau };

export const DEFIS: Defi[] = [
  {
    id: 'trou',
    nom: 'Dans le trou, avec une seule loi',
    consigne: 'La bille part du canon et bute contre le mur. Ajoute une seule loi (pesanteur, vent, attraction…) pour qu’elle tombe dans le trou, puis tire.',
    essai: 'tir',
    contenu: () => {
      const s = fabrique();
      s.forme('cylindre', 'Canon', [-6, 0, 0], { rayon: 0.25, hauteur: 0.8 });
      s.forme('cube', 'Mur', [0, 0, 0], { largeur: 0.6, hauteur: 2.2, profondeur: 4 });
      s.forme('trou', 'Cible', [TROU.x, 0, TROU.z], { largeur: TROU.demiX * 2, longueur: TROU.demiZ * 2, profondeur: 2 });
      return s.fin();
    },
    tir: TIR_TROU,
    cadre: { cible: [1.5, 1, 0], camera: [1.5, 6, 15] },
    verifier: (e) => {
      const mur = e.formes.find((f) => f.nom === 'Mur');
      if (!mur || Math.abs(mur.position[0]) > 0.05 || Math.abs(mur.position[2]) > 0.05 || mur.dims.hauteur < 2.2 || mur.dims.profondeur < 4) {
        return { etat: 'interdit', message: 'Le mur doit rester à sa place, avec sa taille : seule une loi peut changer.' };
      }
      if (e.lois > 1) return { etat: 'interdit', message: `Une seule loi permise : ${e.lois} sont allumées.` };
      const b = e.bille;
      if (b && Math.abs(b[0] - TROU.x) < TROU.demiX && Math.abs(b[2] - TROU.z) < TROU.demiZ && b[1] < -0.25) {
        return { etat: 'reussi', message: e.lois === 0 ? 'Dans le trou… sans aucune loi !' : 'Dans le trou, avec une seule loi.' };
      }
      return { etat: 'en-cours', message: e.lois === 0 ? 'Aucune loi pour l’instant : ajoute-en une (bouton « Lois »).' : 'Une loi posée : tire pour essayer.' };
    },
  },
  {
    id: 'pont',
    nom: 'Le pont le plus léger',
    consigne: 'Un pont de 10 m en balsa (barres de 3 cm) franchit le ravin. Coupe le plus de barres possible (Atelier → choisir le pont → Couper), puis fais traverser le Marcheur sans que le pont tombe.',
    essai: 'marcheur',
    contenu: () => {
      const s = fabrique();
      s.forme('trou', 'Ravin', [0, 0, 0], { largeur: 9, longueur: 2.6, profondeur: 4 });
      s.forme('pont', 'Pont', [0, 0, 0], { portee: PONT_DEFI.portee, travees: 8, section: PONT_DEFI.section, charge: 0 }, PONT_DEFI.materiau);
      return s.fin();
    },
    marcheur: { depart: [-6.5, 0, 0], cap: Math.PI / 2 },
    cadre: { cible: [0, 0.5, 0], camera: [-3, 6, 12] },
    score: 'barres',
    verifier: (e) => {
      const pont = e.formes.find((f) => f.type === 'pont');
      if (!pont) return { etat: 'interdit', message: 'Le pont a disparu : recommence le défi.' };
      if (pont.materiau !== PONT_DEFI.materiau || pont.dims.section > PONT_DEFI.section || pont.dims.portee < PONT_DEFI.portee || pont.dims.charge > 0) {
        return { etat: 'interdit', message: 'Le pont doit rester en balsa, 10 m, barres de 3 cm au plus, sans charge ajoutée.' };
      }
      const s = e.structures[pont.id];
      if (!s) return { etat: 'en-cours', message: 'Le pont se calcule…' };
      if (s.effondree) return { etat: 'en-cours', message: `Le pont s’est effondré avec ${s.actives} barres : « Réparer », puis coupe-en moins.` };
      const [x, y] = e.marcheur;
      if (x > PONT_DEFI.arrivee && y > -0.5) return { etat: 'reussi', message: `Traversé avec ${s.actives} barres sur ${s.total}.`, score: s.actives };
      return { etat: 'en-cours', message: `${s.actives} barres sur ${s.total}. Traverse avec le Marcheur (« Essayer »).` };
    },
  },
];

export const experienceDe = (id: string) => EXPERIENCES.find((e) => e.id === id) ?? null;
export const defiDe = (id: string) => DEFIS.find((d) => d.id === id) ?? null;
