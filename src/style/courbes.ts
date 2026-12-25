import { Quaternion, Vector3 } from 'three';
import TOUT from './gestes-blender.json';

/**
 * Les gestes du pistolet animés dans Blender (`outils/blender/gestes.py`, à ouvrir et à reprendre dans `gestes.blend`) : des courbes, relevées image par image.
 * Aucune pose toute faite : elles disent où va l'arme, d'où viennent les coudes, comment le buste accompagne. Les bras et les mains sont calculés sur le corps qui joue.
 */
const { degaine: D, recharge: R } = TOUT as { degaine: number[][]; recharge: number[][] };
const lire = (T: number[][], x: number): number[] => { const y = Math.min(T.length - 1, Math.max(0, x)), i = Math.min(T.length - 2, Math.floor(y)), k = y - i, a = T[i], b = T[i + 1]; return a.map((v, j) => v + (b[j] - v) * k); };
const V = (l: number[], i: number) => new Vector3(l[i], l[i + 1], l[i + 2]), Q = (l: number[], i: number) => new Quaternion(l[i], l[i + 1], l[i + 2], l[i + 3]).normalize();
/** Dégainer, à cet instant (0 rangée, 1 en main). */
export function degaine(s: number) {
  const l = lire(D, s * (D.length - 1));
  return { /** L'arme vue de l'étui ; vue du milieu des épaules (pour un corps de 1,75 m). */ etui: { p: V(l, 0), q: Q(l, 3) }, arme: { p: V(l, 7), q: Q(l, 10) }, /** La main droite va vers la crosse, ses doigts s'ouvrent ; la gauche se lève, puis rejoint l'arme (0 à 1). */ approche: l[14], ouverts: l[15], leve: l[16], rejoint: l[17], gauche: V(l, 18), /** D'où viennent les coudes, vu du buste. */ coude: { r: V(l, 21), l: V(l, 24) }, /** Le buste : roulis, cap, hausse (rad). */ buste: V(l, 27), bas: l[30] };
}
/** Recharger, à cette image (30 par seconde) : ce que le corps et l'arme font en plus. */
export function recharge(j: number) { const l = lire(R, j * 2); return { p: V(l, 0), q: V(l, 3), buste: V(l, 6), bas: l[9], tete: V(l, 10) }; }
