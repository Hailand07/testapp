import type { NomDessin } from './arsenal';
import type { P3 } from './pliage';

/** Comment les pièces bougent quand le coup part, et quand on recharge. `f` va de 0 (l'appui) à 1 (prête pour le suivant). Aucun affichage ici. */
export interface Pose { d: P3; /** Un angle autour de l'axe x (centre y) ou z (centre x, y). */ a: number; axe: 'x' | 'z'; c: [number, number]; /** Un ressort se serre vers `s0`. */ s: number; s0: number }
export const REPOS: Pose = { d: [0, 0, 0], a: 0, axe: 'z', c: [0, 0], s: 1, s0: 0 };
/** À quel instant le coup part. */
export const FEU = 0.12;
const doux = (x: number, a: number, b: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const aller = (f: number, a: number, b: number, c: number, d: number): number => doux(f, a, b) - doux(f, c, d);
const glisse = (x: number, y = 0, z = 0): Pose => ({ ...REPOS, d: [x, y, z] }), tourne = (a: number, x: number, y: number): Pose => ({ ...REPOS, a, c: [x, y] }), roule = (a: number, y: number, x = 0): Pose => ({ ...REPOS, a, axe: 'x', c: [y, 0], d: [x, 0, 0] }), serre = (s: number, s0: number): Pose => ({ ...REPOS, s, s0 });
const CHIEN: Partial<Record<NomDessin, [number, number, number]>> = { pistolet: [-0.058, 0.053, 0.5], barillet: [-0.018, 0.06, 0.6], double: [0.01, 0.052, 0.55] };
const DETENTE: Record<NomDessin, [number, number]> = { pistolet: [0.046, 0.026], barillet: [0.038, 0.024], mitraillette: [0.046, 0.028], assaut: [0.048, 0.027], fusil: [0.04, 0.004], precision: [0.03, 0.004], double: [0.036, 0.016] };
const BASCULE = ['les deux canons', 'le devant', 'les cartouches'];
const verrou = (nom: string, leve: number, tire: number, y: number): Pose => (nom === 'la culasse' || nom === 'le ressort' ? roule(-1.05 * leve, y, -0.085 * tire) : REPOS);
/** `tires` : les coups déjà partis avant celui-ci. `rang` : laquelle, quand deux pièces portent le même nom. */
export function mouvement(n: NomDessin, nom: string, f: number, tires = 0, rang = 0): Pose {
  if (f <= 0) return n === 'barillet' && ['le barillet', 'les cartouches'].includes(nom) ? roule((tires * Math.PI) / 3, 0.0635) : REPOS;
  if (nom === 'la détente' || nom === 'les détentes') return tourne(-0.3 * aller(f, 0, 0.07, 0.55, 0.75), ...DETENTE[n]);
  if (nom === 'le chien' && (n !== 'double' || rang === tires % 2)) { const [x, y, a] = CHIEN[n]!; return tourne(a * aller(f, 0, 0.085, 0.095, FEU), x, y); }
  const r = aller(f, FEU, 0.32, 0.4, 0.72);
  if (n === 'pistolet') { if (nom === 'la glissière' || nom === 'la visée') return glisse(-0.042 * r); if (nom === 'le ressort') return serre(1 - 0.42 * r, 0.036); if (nom === 'le canon') return glisse(-0.005 * r, -0.002 * r); }
  if (n === 'mitraillette') { if (nom === 'la culasse') return glisse(-0.07 * r); if (nom === 'le ressort') return serre(1 - 0.57 * r, -0.067); }
  if (n === 'assaut') { if (nom === 'la culasse') return glisse(-0.065 * r); if (nom === 'le ressort') return serre(1 - 0.6 * r, -0.076); }
  if (n === 'fusil' || n === 'precision') return verrou(nom, aller(f, 0.3, 0.42, 0.82, 0.94), aller(f, 0.42, 0.57, 0.65, 0.82), 0.0732);
  if (n === 'barillet' && ['le barillet', 'les cartouches'].includes(nom)) return roule(((tires + doux(f, 0, 0.085)) * Math.PI) / 3, 0.0635);
  if (n === 'double' && tires % 2 && BASCULE.includes(nom)) return tourne(-0.42 * aller(f, 0.35, 0.55, 0.75, 0.95), 0.124, 0.036);
  return REPOS;
}
/** Les pièces d'un pistolet dont la glissière est en arrière de tant (0 à 1) : rien pour celles qui ne la suivent pas. */
export function glissee(nom: string, r: number): Pose | null {
  if (nom === 'la glissière' || nom === 'la visée') return glisse(-0.042 * r); if (nom === 'le ressort') return serre(1 - 0.42 * r, 0.036); if (nom === 'le canon') return glisse(-0.005 * r, -0.002 * r);
  if (nom === 'le chien') { const [x, y, a] = CHIEN.pistolet!; return tourne(a * Math.min(1, 2 * r), x, y); } return null;
}
export function rechargement(n: NomDessin, nom: string, f: number, tires = 0): Pose {
  const o = aller(f, 0, 0.35, 0.55, 0.95);
  if (n === 'fusil') return nom === 'les cartouches' ? glisse(0, 0.09 * aller(f, 0.2, 0.4, 0.5, 0.72)) : verrou(nom, aller(f, 0, 0.12, 0.88, 1), aller(f, 0.12, 0.28, 0.74, 0.88), 0.0732);
  if (n === 'double') return BASCULE.includes(nom) ? { ...tourne(-0.42 * o, 0.124, 0.036), d: nom === 'les cartouches' ? [-0.07 * aller(f, 0.25, 0.4, 0.5, 0.65), 0.03 * aller(f, 0.25, 0.4, 0.5, 0.65), 0] : [0, 0, 0] } : REPOS;
  if (n === 'barillet') return ['le barillet', 'les cartouches', 'l’axe'].includes(nom) ? { ...roule((tires * Math.PI) / 3, 0.0635), d: [nom === 'les cartouches' ? -0.05 * aller(f, 0.25, 0.4, 0.5, 0.65) : 0, -0.012 * o, 0.045 * o] } : REPOS;
  if (nom === 'le chargeur' || nom === 'les cartouches') return glisse(-0.02 * o, -0.13 * o);
  return n === 'precision' ? verrou(nom, aller(f, 0, 0.12, 0.88, 1), aller(f, 0.12, 0.28, 0.74, 0.88), 0.0732) : nom === 'la culasse' || nom === 'la glissière' || nom === 'la visée' ? glisse(-0.04 * aller(f, 0.7, 0.82, 0.86, 1)) : REPOS;
}
/** Ce qui cache le mécanisme : on le rend clair pour voir au travers. */
export const ENVELOPPE = new Set(['la glissière', 'la carcasse', 'la plaquette', 'le chargeur', 'le boîtier', 'le couvercle', 'le manchon', 'la garde basse', 'la garde haute', 'la poignée', 'la crosse', 'la monture', 'la bascule', 'le devant', 'le barillet', 'le pontet', 'l’appui-joue', 'les deux canons']);
