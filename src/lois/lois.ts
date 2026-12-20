import * as THREE from 'three';
import { compilerExpression } from '../monde/equation';

/**
 * Étape 5 — le Laboratoire des lois.
 * Une loi est une carte que l'on pose :
 *  - sur tout l'univers (g = 9,81 partout) ;
 *  - sur une zone, une bulle sphérique (g = 1,62 dans la bulle « Lune », μ = 0,05 sur la glace) ;
 *  - sur une forme (cette sphère attire tout ce qui l'entoure : a = k / r²).
 * Les lois écrites à la main (`libre`) passent par l'analyseur sûr de `monde/equation.ts` : rien n'est exécuté comme du code.
 * Pur calcul (sans dessin) : testé dans tests/lois.test.ts.
 */

export type SorteLoi = 'pesanteur' | 'frottement' | 'vent' | 'attraction' | 'libre' | 'magnetique' | 'electrique' | 'fluide' | 'onde';

export type Portee =
  | { type: 'univers' }
  | { type: 'zone'; centre: [number, number, number]; rayon: number }
  | { type: 'forme'; forme: string };

export interface Loi {
  id: string;
  sorte: SorteLoi;
  portee: Portee;
  valeurs: Record<string, number>;
  /** Pour une loi écrite à la main : l'accélération ajoutée, composante par composante (m/s²). */
  formules?: { ax: string; ay: string; az: string };
  active: boolean;
}

export interface Parametre {
  cle: string;
  nom: string;
  symbole: string;
  unite: string;
  min: number;
  max: number;
  pas: number;
  defaut: number;
}

export interface Modele {
  nom: string;
  /** Une phrase pour dire ce que fait la loi. */
  description: string;
  parametres: Parametre[];
  /** Portées permises, la première est celle par défaut. */
  portees: Portee['type'][];
  /** Réglages célèbres, en un clic. */
  reperes?: { nom: string; valeurs: Record<string, number> }[];
}

const p = (cle: string, nom: string, symbole: string, unite: string, min: number, max: number, pas: number, defaut: number): Parametre => ({
  cle, nom, symbole, unite, min, max, pas, defaut,
});

/** Pesanteur de la Terre (m/s²) et frottement des pieds sur les formes, sans autre loi. */
export const G_TERRE = 9.81;
export const MU_DEFAUT = 0.6;

export const MODELES: Record<SorteLoi, Modele> = {
  pesanteur: {
    nom: 'Pesanteur',
    description: 'Tout ce qui a une masse est tiré vers le bas : P = m g.',
    parametres: [p('g', 'Intensité', 'g', 'm/s²', 0, 30, 0.01, 1.62)],
    portees: ['zone', 'univers'],
    reperes: [
      { nom: 'Terre', valeurs: { g: 9.81 } },
      { nom: 'Lune', valeurs: { g: 1.62 } },
      { nom: 'Mars', valeurs: { g: 3.71 } },
      { nom: 'Jupiter', valeurs: { g: 24.79 } },
      { nom: 'Aucune', valeurs: { g: 0 } },
    ],
  },
  frottement: {
    nom: 'Frottement',
    description: 'Le sol retient les pieds tant que tan θ ≤ μ : f ≤ μ N.',
    parametres: [p('mu', 'Coefficient', 'μ', '', 0, 1.5, 0.01, 0.05)],
    portees: ['zone', 'univers'],
    reperes: [
      { nom: 'Glace', valeurs: { mu: 0.05 } },
      { nom: 'Bois', valeurs: { mu: 0.35 } },
      { nom: 'Béton', valeurs: { mu: 0.6 } },
      { nom: 'Caoutchouc', valeurs: { mu: 1.1 } },
    ],
  },
  vent: {
    nom: 'Vent',
    description: 'Une poussée régulière, dans une direction : F = m a.',
    parametres: [p('a', 'Intensité', 'a', 'm/s²', 0, 20, 0.1, 3), p('cap', 'Direction', 'cap', '°', 0, 359, 1, 90), p('monte', 'Vers le haut', 'aᵧ', 'm/s²', -20, 20, 0.1, 0)],
    portees: ['zone', 'univers'],
  },
  attraction: {
    nom: 'Attraction',
    description: 'Un centre qui attire tout autour de lui, de moins en moins avec la distance : a = k / r².',
    parametres: [p('k', 'Force du centre', 'k', 'm³/s²', -400, 400, 1, 60)],
    portees: ['forme', 'zone'],
  },
  // --- Étape 8 : au-delà de la mécanique. Ces lois n'agissent que sur les billes (chargées, plus légères que l'eau) ;
  // le Marcheur est neutre et ne nage pas.
  magnetique: {
    nom: 'Champ magnétique',
    description: 'Un champ vertical courbe la route des billes chargées, sans les accélérer : F = q v × B.',
    parametres: [p('B', 'Champ', 'B', 'T', -5, 5, 0.1, 1), p('qm', 'Charge des billes (par kg)', 'q/m', 'C/kg', -10, 10, 0.1, 2)],
    portees: ['zone', 'univers'],
  },
  electrique: {
    nom: 'Charge électrique',
    description: 'Une charge au centre repousse (ou attire, si négative) les billes chargées : a = k / r², vers l’extérieur.',
    parametres: [p('kq', 'Force de la charge', 'k', 'm³/s²', -400, 400, 1, 60)],
    portees: ['zone', 'forme'],
  },
  fluide: {
    nom: 'Fluide',
    description: 'Plongée dans un liquide, une bille est poussée vers le haut par le poids du liquide déplacé (Archimède) et freinée.',
    parametres: [p('rho', 'Masse volumique du fluide', 'ρ', 'kg/m³', 0, 13600, 10, 1000), p('rhoBille', 'Masse volumique des billes', 'ρ_b', 'kg/m³', 50, 12000, 10, 500), p('k', 'Freinage', 'k', 's⁻¹', 0, 10, 0.1, 1.5)],
    portees: ['zone', 'univers'],
    reperes: [
      { nom: 'Eau', valeurs: { rho: 1000 } },
      { nom: 'Huile', valeurs: { rho: 900 } },
      { nom: 'Eau de mer', valeurs: { rho: 1025 } },
      { nom: 'Mercure', valeurs: { rho: 13600 } },
    ],
  },
  onde: {
    nom: 'Onde',
    description: 'Une ou deux sources font vibrer le sol de la bulle : h = A sin(2π r / λ − 2π f t). Deux sources interfèrent.',
    parametres: [p('A', 'Amplitude', 'A', 'm', 0.05, 1.5, 0.05, 0.3), p('lambda', 'Longueur d’onde', 'λ', 'm', 0.3, 10, 0.1, 1.5), p('f', 'Fréquence', 'f', 'Hz', 0.1, 3, 0.05, 0.6), p('sources', 'Sources', 'n', '', 1, 2, 1, 2), p('ecart', 'Écart des sources', 'd', 'm', 0.5, 12, 0.1, 3)],
    portees: ['zone'],
  },
  libre: {
    nom: 'Loi écrite',
    description: 'Écris toi-même l’accélération en chaque point (x, y, z, vx, vy, vz, t).',
    parametres: [],
    portees: ['univers', 'zone'],
  },
};

/** Lois écrites célèbres, à essayer. */
export const EXEMPLES_LIBRES: { nom: string; formules: { ax: string; ay: string; az: string } }[] = [
  { nom: 'Ressort vers le centre', formules: { ax: '-2 * x', ay: '0', az: '-2 * z' } },
  { nom: 'Tourbillon', formules: { ax: '-z', ay: '0', az: 'x' } },
  { nom: 'Air épais', formules: { ax: '-0.8 * vx', ay: '-0.8 * vy', az: '-0.8 * vz' } },
  { nom: 'Houle', formules: { ax: '0', ay: '6 * sin(t * 2)', az: '0' } },
];

const VARIABLES = ['x', 'y', 'z', 'vx', 'vy', 'vz', 't'];
const RAYON_MIN = 0.5;

/** Ce qui s'applique en un point : la pesanteur, le frottement, et l'accélération ajoutée par les autres lois. */
export interface Milieu {
  g: number;
  mu: number;
  /** Accélération en plus de la pesanteur (m/s²). */
  a: THREE.Vector3;
  /** Ce qui n'agit que sur les billes (champs électrique et magnétique, fluide), m/s². */
  aBille: THREE.Vector3;
}

/**
 * Une force du lieu, prise à part (par kilo : m/s²), pour la dessiner pendant qu'elle agit.
 * La somme des parts vaut a + aBille − g (vers le bas) : ce qui pousse une bille.
 */
export interface PartForce {
  cle: string;
  /** Ce qu'on écrit au bout de la flèche. */
  nom: string;
  a: THREE.Vector3;
}

/** Un univers parallèle : la même scène, une seule loi qui change. */
export interface Variante {
  g?: number;
}

const fini = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const borne = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const SORTES = Object.keys(MODELES) as SorteLoi[];

/** Ramène une loi lue (mémoire, collage) à une loi valable, ou null. */
export function normaliserLoi(brut: unknown): Loi | null {
  if (!brut || typeof brut !== 'object') return null;
  const o = brut as Record<string, unknown>;
  const sorte = o.sorte as SorteLoi;
  if (!SORTES.includes(sorte)) return null;
  const m = MODELES[sorte];
  const valeurs: Record<string, number> = {};
  const vb = (o.valeurs ?? {}) as Record<string, unknown>;
  for (const q of m.parametres) valeurs[q.cle] = borne(fini(vb[q.cle], q.defaut), q.min, q.max);
  const pb = (o.portee ?? {}) as Record<string, unknown>;
  let portee: Portee;
  if (pb.type === 'zone' && m.portees.includes('zone')) {
    const c = Array.isArray(pb.centre) ? pb.centre : [];
    portee = {
      type: 'zone',
      centre: [borne(fini(c[0], 0), -500, 500), borne(fini(c[1], 0), -100, 500), borne(fini(c[2], 0), -500, 500)],
      rayon: borne(fini(pb.rayon, 4), RAYON_MIN, 60),
    };
  } else if (pb.type === 'forme' && m.portees.includes('forme') && typeof pb.forme === 'string') {
    portee = { type: 'forme', forme: pb.forme };
  } else if (pb.type === 'univers' && m.portees.includes('univers')) {
    portee = { type: 'univers' };
  } else return null;
  const loi: Loi = {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 40) : nouvelId(),
    sorte, portee, valeurs, active: o.active !== false,
  };
  if (sorte === 'libre') {
    const f = (o.formules ?? {}) as Record<string, unknown>;
    const t = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '0');
    loi.formules = { ax: t(f.ax), ay: t(f.ay), az: t(f.az) };
  }
  return loi;
}

let compteur = 0;
export function nouvelId(): string {
  compteur += 1;
  return `loi-${Date.now().toString(36)}-${compteur}`;
}

/** Une loi neuve d'une sorte donnée, posée là où on la demande. */
export function creerLoi(sorte: SorteLoi, portee: Portee): Loi {
  const m = MODELES[sorte];
  const valeurs = Object.fromEntries(m.parametres.map((q) => [q.cle, q.defaut]));
  const loi: Loi = { id: nouvelId(), sorte, portee, valeurs, active: true };
  if (sorte === 'libre') loi.formules = { ...EXEMPLES_LIBRES[0].formules };
  return loi;
}

/** L'équation de la loi, avec ses valeurs, telle qu'on l'écrit au tableau. */
export function equationDe(loi: Loi): string {
  const v = loi.valeurs;
  const n = (x: number, d = 2) => (Math.round(x * 10 ** d) / 10 ** d).toString().replace('.', ',');
  switch (loi.sorte) {
    case 'pesanteur':
      return `g = ${n(v.g)} m/s²`;
    case 'frottement':
      return `μ = ${n(v.mu)}`;
    case 'vent':
      return v.monte ? `a = ${n(v.a, 1)} m/s² vers ${Math.round(v.cap)}°, ${n(v.monte, 1)} vers le haut` : `a = ${n(v.a, 1)} m/s² vers ${Math.round(v.cap)}°`;
    case 'attraction':
      return `a = ${n(v.k, 0)} / r²`;
    case 'libre': {
      const f = loi.formules ?? { ax: '0', ay: '0', az: '0' };
      return `a = (${f.ax} ; ${f.ay} ; ${f.az})`;
    }
    case 'magnetique':
      return `a = ${n(v.qm, 1)} v × B, B = ${n(v.B, 1)} T`;
    case 'electrique':
      return `a = ${n(v.kq, 0)} / r²`;
    case 'fluide':
      return `a = g ρ / ρ_b − k v, ρ = ${n(v.rho, 0)} kg/m³`;
    case 'onde':
      return `h = ${n(v.A)} sin(2π r / ${n(v.lambda, 1)} − 2π · ${n(v.f)} t)`;
  }
}

/** Sources d'une onde : au centre de la bulle, ou deux sources écartées de d le long de x. */
export function sourcesOnde(l: Loi): [number, number][] {
  if (l.portee.type !== 'zone') return [];
  const [cx, , cz] = l.portee.centre;
  return l.valeurs.sources >= 2 ? [[cx - l.valeurs.ecart / 2, cz], [cx + l.valeurs.ecart / 2, cz]] : [[cx, cz]];
}

/** Hauteur de l'onde au point (x, z) à l'instant t : somme des ondes de chaque source (superposition). */
export function hauteurOnde(l: Loi, x: number, z: number, t: number): number {
  const { A, lambda, f } = l.valeurs;
  let h = 0;
  for (const [sx, sz] of sourcesOnde(l)) h += A * Math.sin((2 * Math.PI * Math.hypot(x - sx, z - sz)) / lambda - 2 * Math.PI * f * t);
  return h;
}

type Fonction = (...v: number[]) => number;
interface Compilee {
  ax: Fonction;
  ay: Fonction;
  az: Fonction;
}

/** Vérifie les trois formules d'une loi écrite ; rend les fonctions, ou le premier message d'erreur. */
export function compilerLibre(f: { ax: string; ay: string; az: string }): { ok: true; f: Compilee } | { ok: false; message: string; composante: 'ax' | 'ay' | 'az' } {
  const r: Partial<Compilee> = {};
  for (const k of ['ax', 'ay', 'az'] as const) {
    const c = compilerExpression(f[k] || '0', VARIABLES);
    if (!c.ok) return { ok: false, message: c.message, composante: k };
    r[k] = c.f;
  }
  return { ok: true, f: r as Compilee };
}

/** Où se trouve une forme (son centre), pour une loi posée sur elle. */
export type CentreDeForme = (id: string) => THREE.Vector3 | null;

/**
 * Le recueil des lois de la scène. Il dit, en tout point, ce qui s'y applique.
 * Règles : une loi de zone l'emporte sur la loi de l'univers de même sorte (la plus petite bulle gagne) ;
 * vent, attraction, lois écrites et champs s'additionnent ; pour un fluide, la plus petite bulle gagne.
 */
export class Recueil {
  lois: Loi[] = [];
  private compilees = new Map<string, { source: string; f: Compilee | null }>();
  centreDeForme: CentreDeForme = () => null;

  constructor(lois: Loi[] = []) {
    this.remplacer(lois);
  }

  remplacer(lois: Loi[]): void {
    this.lois = lois.map((l) => normaliserLoi(l)).filter((l): l is Loi => !!l);
    this.compilees.clear();
  }

  private compilee(l: Loi): Compilee | null {
    const f = l.formules ?? { ax: '0', ay: '0', az: '0' };
    const source = `${f.ax}|${f.ay}|${f.az}`;
    const deja = this.compilees.get(l.id);
    if (deja && deja.source === source) return deja.f;
    const r = compilerLibre(f);
    const c = r.ok ? r.f : null;
    this.compilees.set(l.id, { source, f: c });
    return c;
  }

  /** La bulle contient-elle ce point ? (rend son rayon, ou null) */
  private static dans(l: Loi, p: THREE.Vector3): number | null {
    if (l.portee.type !== 'zone') return null;
    const [x, y, z] = l.portee.centre;
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
    return d2 <= l.portee.rayon ** 2 ? l.portee.rayon : null;
  }

  /** Ce qui s'applique au point p (vitesse v, instant t). La variante change une loi de l'univers. */
  milieu(p: THREE.Vector3, v: THREE.Vector3, t = 0, variante: Variante = {}, parts?: PartForce[]): Milieu {
    const part = (cle: string, nom: string, a: THREE.Vector3) => {
      if (parts && a.lengthSq() > 1e-12) parts.push({ cle, nom, a });
    };
    let g = G_TERRE;
    let mu = MU_DEFAUT;
    let rayonG = Infinity;
    let rayonMu = Infinity;
    const a = new THREE.Vector3();
    const aBille = new THREE.Vector3();
    let fluide: Loi | null = null;
    let rayonFluide = Infinity;
    for (const l of this.lois) {
      if (!l.active) continue;
      const r = l.portee.type === 'zone' ? Recueil.dans(l, p) : null;
      if (l.portee.type === 'zone' && r === null) continue;
      const taille = r ?? Infinity; // l'univers est la plus grande des bulles
      switch (l.sorte) {
        case 'pesanteur':
          if (taille <= rayonG) {
            g = l.valeurs.g;
            rayonG = taille;
          }
          break;
        case 'frottement':
          if (taille <= rayonMu) {
            mu = l.valeurs.mu;
            rayonMu = taille;
          }
          break;
        case 'vent': {
          const c = (l.valeurs.cap * Math.PI) / 180;
          const w = new THREE.Vector3(Math.sin(c) * l.valeurs.a, l.valeurs.monte, Math.cos(c) * l.valeurs.a);
          a.add(w);
          part(l.id, 'Vent', w);
          break;
        }
        case 'attraction': {
          const centre =
            l.portee.type === 'zone' ? new THREE.Vector3(...l.portee.centre) : l.portee.type === 'forme' ? this.centreDeForme(l.portee.forme) : null;
          if (!centre) break;
          const d = centre.sub(p);
          const r2 = Math.max(RAYON_MIN * RAYON_MIN, d.lengthSq());
          if (d.lengthSq() < 1e-9) break;
          const fa = d.normalize().multiplyScalar(l.valeurs.k / r2);
          a.add(fa);
          part(l.id, 'Attraction', fa);
          break;
        }
        case 'magnetique': {
          // B vertical : v × B = (−v_z B, 0, v_x B).
          const k = l.valeurs.qm * l.valeurs.B;
          const fm = new THREE.Vector3(-v.z * k, 0, v.x * k);
          aBille.add(fm);
          part(l.id, 'F = q v × B', fm);
          break;
        }
        case 'electrique': {
          const centre =
            l.portee.type === 'zone' ? new THREE.Vector3(...l.portee.centre) : l.portee.type === 'forme' ? this.centreDeForme(l.portee.forme) : null;
          if (!centre) break;
          const d = p.clone().sub(centre);
          if (d.lengthSq() < 1e-9) break;
          const r2 = Math.max(RAYON_MIN * RAYON_MIN, d.lengthSq());
          const fe = d.normalize().multiplyScalar(l.valeurs.kq / r2);
          aBille.add(fe);
          part(l.id, 'F = q E', fe);
          break;
        }
        case 'fluide':
          if (taille <= rayonFluide) {
            fluide = l;
            rayonFluide = taille;
          }
          break;
        case 'onde':
          break;
        case 'libre': {
          const f = this.compilee(l);
          if (!f) break;
          const args = [p.x, p.y, p.z, v.x, v.y, v.z, t];
          const ax = f.ax(...args);
          const ay = f.ay(...args);
          const az = f.az(...args);
          // Une formule sans valeur en ce point (racine d'un négatif…) n'ajoute rien ; une valeur folle est bornée.
          const s = (x: number) => (Number.isFinite(x) ? borne(x, -200, 200) : 0);
          const fl = new THREE.Vector3(s(ax), s(ay), s(az));
          a.add(fl);
          part(l.id, 'Loi écrite', fl);
          break;
        }
      }
    }
    // Univers parallèle : seule la pesanteur de l'univers change (les bulles restent ce qu'elles sont).
    if (variante.g !== undefined && rayonG === Infinity) g = variante.g;
    if (fluide) {
      // Archimède : la poussée vaut le poids du fluide déplacé, soit g ρ / ρ_b par kilo de bille ; puis le freinage.
      const pi = new THREE.Vector3(0, (g * fluide.valeurs.rho) / fluide.valeurs.rhoBille, 0);
      const tr = v.clone().multiplyScalar(-fluide.valeurs.k);
      aBille.add(pi).add(tr);
      part('archimede', 'Π Archimède', pi);
      part('trainee', 'Traînée', tr);
    }
    part('P', 'P = m g', new THREE.Vector3(0, -g, 0));
    return { g, mu, a, aBille };
  }
}

/** Mémoire du navigateur. */
export const CLE_LOIS = 'axiome.lois.v1';

export function chargerLois(stockage: Pick<Storage, 'getItem'> | null): Loi[] {
  try {
    const brut = JSON.parse(stockage?.getItem(CLE_LOIS) ?? '[]') as unknown;
    if (!Array.isArray(brut)) return [];
    return brut.map(normaliserLoi).filter((l): l is Loi => !!l).slice(0, 40);
  } catch {
    return [];
  }
}

export function sauverLois(lois: Loi[], stockage: Pick<Storage, 'setItem'> | null): void {
  try {
    stockage?.setItem(CLE_LOIS, JSON.stringify(lois));
  } catch {
    /* mémoire pleine ou interdite */
  }
}
