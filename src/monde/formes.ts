/**
 * Modèle des formes de l'Atelier. Une scène est un simple objet JSON : on peut la sauvegarder,
 * la copier, la recharger. Ce module ne dépend pas de Three.js : il est testé seul.
 *
 * Convention : `position` est le centre de la BASE de la forme (son pied posé à y = position[1]).
 * `rotation` est en degrés, autour des axes X, Y, Z.
 */

import { CLES_MATERIAUX, type CleMateriau } from '../batir/treillis';

export type TypeForme = 'cube' | 'pyramide' | 'sphere' | 'cylindre' | 'cone' | 'rampe' | 'escalier' | 'trou' | 'surface' | 'pont' | 'tour' | 'charpente';

/** Les formes qui sont des structures en treillis (étape 6) : leurs barres sont calculées une à une. */
export const STRUCTURES: TypeForme[] = ['pont', 'tour', 'charpente'];
export const estStructure = (t: TypeForme) => STRUCTURES.includes(t);

export interface Dimension {
  cle: string;
  nom: string;
  unite: string;
  min: number;
  max: number;
  pas: number;
  defaut: number;
}

export interface Definition {
  nom: string;
  description: string;
  dimensions: Dimension[];
  /** Peut tourner librement ? (un trou reste à plat dans le sol) */
  tourne: boolean;
}

const d = (cle: string, nom: string, defaut: number, min = 0.1, max = 60, pas = 0.1, unite = 'm'): Dimension => ({
  cle, nom, unite, min, max, pas, defaut,
});

export const DEFINITIONS: Record<TypeForme, Definition> = {
  cube: { nom: 'Cube', description: 'Pavé droit', tourne: true,
    dimensions: [d('largeur', 'Largeur', 2), d('hauteur', 'Hauteur', 2), d('profondeur', 'Profondeur', 2)] },
  pyramide: { nom: 'Pyramide', description: 'Base carrée', tourne: true,
    dimensions: [d('cote', 'Côté de la base', 4), d('hauteur', 'Hauteur', 1.75)] },
  sphere: { nom: 'Sphère', description: 'Boule posée au sol', tourne: true,
    dimensions: [d('rayon', 'Rayon', 1, 0.1, 30)] },
  cylindre: { nom: 'Cylindre', description: 'Colonne', tourne: true,
    dimensions: [d('rayon', 'Rayon', 0.7, 0.05, 30), d('hauteur', 'Hauteur', 2.6)] },
  cone: { nom: 'Cône', description: 'Pente tout autour', tourne: true,
    dimensions: [d('rayon', 'Rayon de la base', 1.5, 0.05, 30), d('hauteur', 'Hauteur', 2)] },
  rampe: { nom: 'Rampe', description: 'Plan incliné', tourne: true,
    dimensions: [d('longueur', 'Longueur', 5), d('largeur', 'Largeur', 2), d('hauteur', 'Hauteur', 1.5)] },
  escalier: { nom: 'Escalier', description: 'Marches régulières', tourne: true,
    dimensions: [d('marches', 'Marches', 8, 2, 60, 1, ''), d('longueur', 'Longueur', 3.2), d('largeur', 'Largeur', 1.6), d('hauteur', 'Hauteur', 1.4)] },
  trou: { nom: 'Trou', description: 'Creusé dans le sol', tourne: false,
    dimensions: [d('largeur', 'Largeur', 3, 0.3, 60), d('longueur', 'Longueur', 3, 0.3, 60), d('profondeur', 'Profondeur', 2, 0.1, 40)] },
  surface: { nom: 'Surface', description: 'Définie par une équation', tourne: true,
    dimensions: [d('etendue', 'Étendue', 10, 1, 80, 0.5), d('precision', 'Précision', 48, 8, 120, 1, 'pts')] },
  pont: { nom: 'Pont', description: 'Treillis Warren, tablier où l’on marche', tourne: true,
    dimensions: [d('portee', 'Portée', 8, 2, 40), d('hauteur', 'Hauteur', 1.5, 0.3, 10), d('largeur', 'Largeur', 1.6, 0.6, 10),
      d('travees', 'Travées', 6, 2, 20, 1, ''), d('section', 'Section des barres', 8, 0.3, 40, 0.1, 'cm'), d('charge', 'Charge au milieu', 0, 0, 500, 0.5, 'kN')] },
  tour: { nom: 'Tour', description: 'Pylône en treillis', tourne: true,
    dimensions: [d('hauteur', 'Hauteur', 8, 2, 60), d('base', 'Base', 3, 0.6, 20), d('etages', 'Étages', 6, 1, 20, 1, ''),
      d('section', 'Section des barres', 10, 0.3, 40, 0.1, 'cm'), d('charge', 'Charge en tête', 0, 0, 500, 0.5, 'kN')] },
  charpente: { nom: 'Charpente', description: 'Fermes triangulées et pannes', tourne: true,
    dimensions: [d('portee', 'Portée', 6, 2, 30), d('pente', 'Pente', 25, 5, 60, 1, '°'), d('longueur', 'Longueur', 6, 1, 40),
      d('fermes', 'Fermes', 4, 2, 12, 1, ''), d('travees', 'Travées', 4, 2, 12, 2, ''), d('section', 'Section des barres', 8, 0.3, 40, 0.1, 'cm'),
      d('charge', 'Charge au faîtage', 0, 0, 500, 0.5, 'kN')] },
};

export const TYPES = Object.keys(DEFINITIONS) as TypeForme[];

export const EQUATION_DEFAUT = 'sin(x) * cos(z)';

export interface Forme {
  id: string;
  type: TypeForme;
  nom: string;
  position: [number, number, number];
  rotation: [number, number, number];
  dims: Record<string, number>;
  /** Équation y = f(x, z), pour les surfaces seulement. */
  equation?: string;
  /** Matériau des barres, pour les structures seulement. */
  materiau?: CleMateriau;
}

export interface Scene {
  version: 1;
  formes: Forme[];
}

const fini = (v: unknown, defaut: number) => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);
const borne = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Ramène chaque dimension dans ses bornes (et les marches à un entier). */
export function normaliserDims(type: TypeForme, dims: Record<string, unknown> = {}): Record<string, number> {
  const r: Record<string, number> = {};
  for (const dim of DEFINITIONS[type].dimensions) {
    let v = borne(fini(dims[dim.cle], dim.defaut), dim.min, dim.max);
    if (dim.pas >= 1) v = Math.round(v);
    r[dim.cle] = v;
  }
  return r;
}

let compteur = 0;
export function nouvelId(): string {
  compteur = (compteur + 1) % 1e6;
  return `f${Date.now().toString(36)}${compteur.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Nom lisible et unique : « Cube », « Cube 2 », … */
export function nomLibre(type: TypeForme, existantes: Forme[]): string {
  const base = DEFINITIONS[type].nom;
  const pris = new Set(existantes.map((f) => f.nom));
  if (!pris.has(base)) return base;
  let i = 2;
  while (pris.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export function creerForme(type: TypeForme, existantes: Forme[] = [], position: [number, number, number] = [0, 0, 0]): Forme {
  const f: Forme = {
    id: nouvelId(),
    type,
    nom: nomLibre(type, existantes),
    position: [position[0], type === 'trou' ? 0 : position[1], position[2]],
    rotation: [0, 0, 0],
    dims: normaliserDims(type),
  };
  if (type === 'surface') f.equation = EQUATION_DEFAUT;
  if (estStructure(type)) f.materiau = 'bois';
  return f;
}

export function dupliquerForme(f: Forme, existantes: Forme[]): Forme {
  return {
    ...structuredClone(f),
    id: nouvelId(),
    nom: nomLibre(f.type, existantes),
    position: [f.position[0] + 1.5, f.position[1], f.position[2] + 1.5],
  };
}

/** Rend une forme valide quoi qu'on lui donne ; null si elle est inutilisable. */
export function normaliserForme(x: unknown): Forme | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (typeof o.type !== 'string' || !(o.type in DEFINITIONS)) return null;
  const type = o.type as TypeForme;
  const v3 = (v: unknown, lim: number): [number, number, number] => {
    const a = Array.isArray(v) ? v : [];
    return [0, 1, 2].map((i) => borne(fini(a[i], 0), -lim, lim)) as [number, number, number];
  };
  const def = DEFINITIONS[type];
  const f: Forme = {
    id: typeof o.id === 'string' && o.id.length > 0 && o.id.length < 64 ? o.id : nouvelId(),
    type,
    nom: typeof o.nom === 'string' && o.nom.trim() ? o.nom.trim().slice(0, 40) : def.nom,
    position: v3(o.position, 500),
    rotation: def.tourne ? v3(o.rotation, 360) : [0, borne(fini((o.rotation as unknown[] | undefined)?.[1], 0), -360, 360), 0],
    dims: normaliserDims(type, (o.dims && typeof o.dims === 'object' ? o.dims : {}) as Record<string, unknown>),
  };
  if (type === 'trou') f.position[1] = 0;
  if (type === 'surface') f.equation = typeof o.equation === 'string' ? o.equation.slice(0, 200) : EQUATION_DEFAUT;
  if (estStructure(type)) f.materiau = CLES_MATERIAUX.includes(o.materiau as CleMateriau) ? (o.materiau as CleMateriau) : 'bois';
  return f;
}

export const LIMITE_FORMES = 300;

export function normaliserScene(x: unknown): Scene {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const formes: Forme[] = [];
  const ids = new Set<string>();
  for (const brut of Array.isArray(o.formes) ? o.formes.slice(0, LIMITE_FORMES) : []) {
    const f = normaliserForme(brut);
    if (!f) continue;
    if (ids.has(f.id)) f.id = nouvelId();
    ids.add(f.id);
    formes.push(f);
  }
  return { version: 1, formes };
}

/**
 * Pente de la forme quand elle est posée à plat (en radians), ou null si la notion n'a pas de sens.
 * Pour l'escalier : la pente moyenne (hauteur / longueur).
 */
export function penteForme(f: Forme): number | null {
  const v = f.dims;
  switch (f.type) {
    case 'pyramide': return Math.atan(v.hauteur / (v.cote / 2));
    case 'cone': return Math.atan(v.hauteur / v.rayon);
    case 'rampe': return Math.atan(v.hauteur / v.longueur);
    case 'escalier': return Math.atan(v.hauteur / v.longueur);
    default: return null;
  }
}

/** Scène d'exemple : les formes témoins des premières étapes. */
export function sceneExemple(): Scene {
  const formes: Forme[] = [];
  const ajouter = (type: TypeForme, position: [number, number, number], dims: Record<string, number> = {}) => {
    const f = creerForme(type, formes, position);
    f.dims = normaliserDims(type, { ...f.dims, ...dims });
    formes.push(f);
    return f;
  };
  ajouter('pyramide', [0, 0, 0]);
  ajouter('cube', [3.6, 0, -3], { largeur: 1.6, hauteur: 1.6, profondeur: 1.6 });
  ajouter('sphere', [-3.6, 0, -2.4]);
  ajouter('cylindre', [-2.4, 0, 3.4]);
  ajouter('rampe', [5.5, 0, 3.5]).rotation[1] = -90;
  ajouter('trou', [0, 0, 7]);
  // Étape 6 : un ravin et le pont qui le franchit.
  ajouter('trou', [-8, 0, 6], { largeur: 3.2, longueur: 2.6, profondeur: 3 }).nom = 'Ravin';
  ajouter('pont', [-8, 0, 6]);
  return { version: 1, formes };
}

/**
 * Traduit un étirement (facteurs en x, y, z, dans le repère de la forme) en nouvelles dimensions.
 * Les formes rondes gardent leur rondeur : on prend la moyenne des étirements horizontaux.
 */
export function appliquerEchelle(f: Forme, [sx, sy, sz]: [number, number, number]): Forme {
  const v = { ...f.dims };
  const h = (Math.abs(sx) + Math.abs(sz)) / 2;
  const [ax, ay, az] = [Math.abs(sx), Math.abs(sy), Math.abs(sz)];
  switch (f.type) {
    case 'cube': v.largeur *= ax; v.hauteur *= ay; v.profondeur *= az; break;
    case 'pyramide': v.cote *= h; v.hauteur *= ay; break;
    case 'sphere': v.rayon *= (ax + ay + az) / 3; break;
    case 'cylindre': case 'cone': v.rayon *= h; v.hauteur *= ay; break;
    case 'rampe': case 'escalier': v.longueur *= ax; v.hauteur *= ay; v.largeur *= az; break;
    case 'trou': v.largeur *= ax; v.profondeur *= ay; v.longueur *= az; break;
    case 'surface': v.etendue *= h; break;
    case 'pont': v.portee *= ax; v.hauteur *= ay; v.largeur *= az; break;
    case 'tour': v.base *= h; v.hauteur *= ay; break;
    case 'charpente': v.portee *= ax; v.longueur *= az; break;
  }
  return { ...f, dims: normaliserDims(f.type, v) };
}
