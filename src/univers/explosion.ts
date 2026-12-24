import { plaie, type Plaie } from './blessures';

/**
 * Une explosion, connue par sa seule énergie (J). Aucun affichage, aucune matière réelle ici : ce qui brûle est inventé.
 * Son énergie s'étale sur une boule qui grandit : deux fois plus loin, quatre fois moins. C'est l'air qui la porte : sans air, il ne reste presque rien au-delà du feu.
 */
const ATM = 101325;
/** Rayon de la boule de feu (m) : son volume suit l'énergie. */
export const boule = (E: number): number => 0.02 * Math.cbrt(E);
/** Ce que reçoit un mètre carré à cette distance (J/m²). `P` : pression de l'air (Pa) ; `abri` : part arrêtée par ce qui est entre les deux (0 à 1). */
export function recu(E: number, d: number, P = ATM, abri = 0): number {
  const r = Math.max(0.35, d), porte = d < boule(E) ? 1 : Math.min(1, P / ATM);
  return (E / (4 * Math.PI * r * r)) * porte * (1 - Math.min(1, abri));
}
/** Où elle ne fait plus rien à un corps (m). */
export const SENT = 500;
export const portee = (E: number): number => Math.sqrt(E / (4 * Math.PI * SENT));
/** Ce qui va dans le sol (J) : un quart si elle le touche, puis de moins en moins. `haut` : sa hauteur au-dessus de lui (m). */
export const auSol = (E: number, haut: number): number => 0.25 * E * Math.exp(-Math.max(0, haut) / (0.25 * boule(E)));
/** Ce qu'elle fait à un corps : des plaies, une brûlure s'il est dans le feu, un élan (m/s), et la mort sur le coup tout près. */
export function atteinte(E: number, q: number, d: number, masse: number): { plaies: Plaie[]; brulure: number; elan: number; mort: boolean } {
  if (q <= SENT) return { plaies: [], brulure: 0, elan: 0, mort: false };
  const profond = Math.min(0.14, (q - SENT) / 2e5), dans = d < boule(E) ? 1 - d / boule(E) : 0;
  return { plaies: profond > 0.004 ? [plaie('flanc', profond, 0.6), ...(profond > 0.05 ? [plaie('croupe', profond * 0.7, 0.6)] : [])] : [], brulure: 0.6 * dans * Math.min(1, q / 2e4), elan: Math.min(14, (0.045 * q) / masse), mort: q > 3.5e4 };
}
/** Un arbre cède quand le vent de l'explosion dépasse ce que porte son tronc, qui tient comme le cube de son rayon. */
export const couche = (q: number, r: number): boolean => q > 2.2e6 * Math.max(0.03, r) ** 2.2;
/** Ce qu'un bruit de cette énergie fait à une bête qui l'entend (0 à 1,2) : la peur s'éteint avec la distance, sans seuil. */
export const effroi = (E: number, d: number, P = ATM): number => 1.2 * Math.min(1, (90 * Math.sqrt((E / 2000) ** 0.6 * Math.min(1, P / ATM))) / Math.max(1, d));
/** Vitesse du son dans l'air (m/s) à cette température (K). */
export const son = (T: number): number => 331.3 * Math.sqrt(Math.max(1, T) / 273.15);
