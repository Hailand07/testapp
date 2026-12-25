import { Quaternion, Vector3 } from 'three';
import { doux } from './pliage';
import type { Place } from './maniement';

/**
 * Recharger un pistolet, geste par geste (VISION §7 quinquies). Le chargeur vide tombe de son propre poids ; la main gauche prend le neuf à la ceinture, le présente sous le puits, le pousse de la paume, puis tire la culasse.
 * Aucun affichage, aucun corps : où est le chargeur et où va la main, vus de l'arme (m), à l'image `j` (30 par seconde). Les mains elles-mêmes sont calculées par `outils/prises.ts`.
 */
/** L'axe du puits, vers le bas. */
export const PUITS = new Vector3(-0.0191, -0.106, 0).normalize();
/** Ce qui dépasse encore du puits quand la main cesse de tenir le chargeur pour le pousser (m) ; de combien la culasse ouverte est en arrière. */
export const RESTE_DEHORS = 0.045, OUVERTE = 0.042;
/** Les instants du geste (images). */
export const J = { part: 15, lache: 18, touche: 33, prend: 36, sous: 47, tient: 49.5, pousse: 52.5, fond: 54, quitte: 55, culasse: 65.5, tire: 67.5, lacheCulasse: 69.8, ferme: 70.9, fin: 87, finReste: 66 };
const part = (j: number, a: number, b: number) => Math.min(1, Math.max(0, (j - a) / (b - a))), d = (j: number, a: number, b: number) => doux(part(j, a, b));
/** De combien le chargeur neuf dépasse du puits. */
export const dehors = (j: number): number => (j < J.sous ? 0.125 : j < J.tient ? 0.125 + (RESTE_DEHORS - 0.125) * d(j, J.sous, J.tient) : j < J.pousse ? RESTE_DEHORS : RESTE_DEHORS * (1 - part(j, J.pousse, J.fond) ** 1.6));
/** Ouverture de la culasse, si le chargeur était vide : la main la tire encore un peu, puis le ressort la ramène d'un coup. */
export const culasse = (j: number): number => (j < J.lacheCulasse ? 1 + 0.07 * d(j, J.tire, J.lacheCulasse) : 1.07 * (1 - part(j, J.lacheCulasse, J.ferme) ** 2));
export const mettre = (a: Place, b: Place): Place => ({ p: b.p.clone().applyQuaternion(a.q).add(a.p), q: a.q.clone().multiply(b.q) });
export const inverse = (a: Place): Place => { const q = a.q.clone().invert(); return { p: a.p.clone().negate().applyQuaternion(q), q }; };
/** D'une place à l'autre ; `ecart` : par où passe le milieu du chemin. */
const chemin = (a: Place, b: Place, s: number, ecart: Vector3): Place => ({ p: a.p.clone().lerp(b.p, s).addScaledVector(ecart, 4 * s * (1 - s)), q: a.q.clone().slerp(b.q, s) });
/** De la poche au puits, le chargeur se redresse par l'avant : à mi-chemin il est couché, la tête devant. */
const COUCHE = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2);
/** Tourner de `a` à `b` en passant du côté de `par` : jamais deux chemins possibles, donc jamais de saut. */
const tourner = (a: Quaternion, b: Quaternion, s: number, par: Quaternion): Quaternion => a.clone().slerp(par, s).slerp(par.clone().slerp(b, s), s);
/** Où est le chargeur neuf ; `poche` : sa place à la ceinture. */
export function chargeurNeuf(j: number, poche: Place): Place {
  if (j <= J.prend) return { p: poche.p.clone(), q: poche.q.clone() };
  const puits: Place = { p: PUITS.clone().multiplyScalar(dehors(j)), q: new Quaternion() }; if (j >= J.sous) return puits;
  const s = d(j, J.prend, J.sous), p = chemin(poche, puits, s, PUITS.clone().multiplyScalar(0.03).add(new Vector3(0.02, 0, -0.01))); p.q.copy(tourner(poche.q, puits.q, doux(Math.min(1, s / 0.85)), COUCHE)); return p;
}
/** Les mains gauches dont le geste a besoin : sur l'arme, sur le chargeur, sous lui, sur la culasse ; et la main ouverte. */
export interface Mains<T> { arme: T; tient: T; pousse: T; culasse: T; ouverte: T }
/** Où est la main gauche, et ses doigts : de `a` vers `b` (0 à 1), plus ou moins ouverts. */
export interface MainGauche { ou: Place; a: keyof Mains<0>; b: keyof Mains<0>; k: number; ouvre: number }
export function mainGauche(j: number, vide: boolean, poche: Place, M: Mains<Place>): MainGauche {
  const mag = chargeurNeuf(j, poche);
  /** Elle s'écarte d'abord (`sort`), contourne, puis revient par le bon côté (`entre`) : jamais à travers l'arme. Elle s'ouvre en partant et tourne en route. */
  const va = (de: Place, a: keyof Mains<0>, vers: Place, b: keyof Mains<0>, t0: number, t1: number, sort: Vector3, entre: Vector3, reste = 0, par?: Quaternion): MainGauche => {
    const t = part(j, t0, t1), s = t * t * (3 - 2 * t), u = 1 - s, p = de.p.clone().multiplyScalar(u * u * u).addScaledVector(de.p.clone().add(sort), 3 * u * u * s).addScaledVector(vers.p.clone().add(entre), 3 * u * s * s).addScaledVector(vers.p, s * s * s);
    return { ou: { p, q: par ? tourner(de.q, vers.q, d(s, 0.12, 0.75), par) : de.q.clone().slerp(vers.q, d(s, 0.12, 0.88)) }, a, b, k: d(s, 0.2, 0.9), ouvre: Math.max(Math.min(1, 7 * s) * (1 - d(s, 0.72, 1)), reste * part(s, 0.3, 0.7)) };
  };
  if (j < J.touche) return va(M.arme, 'arme', mettre(poche, M.tient), 'tient', J.part, J.touche, new Vector3(0, -0.075, -0.06), new Vector3(0.11, 0, -0.07), 0.95, COUCHE.clone().multiply(M.tient.q));
  if (j < J.tient) return { ou: mettre(mag, M.tient), a: 'tient', b: 'tient', k: 1, ouvre: 0.95 * (1 - d(j, J.touche, J.prend)) };
  if (j < J.quitte) { const t = d(j, J.tient, J.pousse); return { ou: chemin(mettre(mag, M.tient), mettre(mag, M.pousse), t, PUITS.clone().multiplyScalar(0.022).add(new Vector3(-0.024, 0, -0.012))), a: 'tient', b: 'pousse', k: t, ouvre: Math.min(1, 6 * t) * (1 - d(t, 0.65, 1)) }; }
  if (!vide) return va(M.pousse, 'pousse', M.arme, 'arme', J.quitte, J.finReste, new Vector3(0, -0.07, -0.09), new Vector3(0, -0.095, -0.06), 0, M.ouverte.q);
  if (j < J.culasse) return va(M.pousse, 'pousse', M.culasse, 'culasse', J.quitte, J.culasse, new Vector3(-0.03, -0.08, -0.16), new Vector3(-0.07, 0.12, -0.12), 0.6, M.ouverte.q);
  if (j < J.lacheCulasse) return { ou: { p: M.culasse.p.clone().add(new Vector3(-OUVERTE * (culasse(j) - 1), 0, 0)), q: M.culasse.q.clone() }, a: 'culasse', b: 'culasse', k: 1, ouvre: 0.6 * (1 - d(j, J.culasse, J.tire)) };
  return va({ p: M.culasse.p.clone().add(new Vector3(-OUVERTE * 0.07, 0, 0)), q: M.culasse.q }, 'culasse', M.arme, 'arme', J.lacheCulasse, 85, new Vector3(-0.09, 0.09, -0.11), new Vector3(0, -0.105, -0.065), 0, M.ouverte.q);
}
