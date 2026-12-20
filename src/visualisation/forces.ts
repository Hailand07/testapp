import * as THREE from 'three';
import type { Controleur } from '../marcheur/controleur';
import { G } from '../marcheur/lois';

/**
 * Les forces et les énergies du Marcheur, calculées à partir de son état (étape 4).
 * Rien n'est dessiné ici : tout est testé dans tests/forces.test.ts.
 *  - Poids P = m g, vers le bas, appliqué au centre de gravité.
 *  - Réaction du sol N = m g cos θ, perpendiculaire au sol, appliquée aux pieds.
 *  - Frottement f, le long du sol, vers le haut de la pente :
 *      il tient (tan θ ≤ μ) : f = m g sin θ, juste ce qu'il faut pour l'équilibre ;
 *      il glisse : f = μ N, et la somme des forces donne a = g (sin θ − μ cos θ).
 *  - En l'air : le poids seul.
 */

/** Masse du Marcheur (kg). */
export const MASSE = 60;

export type CleForce = 'P' | 'N' | 'f';

export interface Force {
  cle: CleForce;
  nom: string;
  /** Vecteur force (newtons). */
  vecteur: THREE.Vector3;
  /** Point d'application : centre de gravité ou pieds. */
  application: 'centre' | 'pieds';
}

/** Direction « vers le bas de la pente », le long du sol de normale n (nulle sur le plat). */
export function aval(n: THREE.Vector3): THREE.Vector3 {
  const t = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y);
  return t.lengthSq() < 1e-12 ? t.set(0, 0, 0) : t.normalize();
}

export function forces(c: Pick<Controleur, 'auSol' | 'etat' | 'normale' | 'mu'>, m = MASSE): Force[] {
  const poids: Force = { cle: 'P', nom: 'Poids', vecteur: new THREE.Vector3(0, -m * G, 0), application: 'centre' };
  if (!c.auSol || c.etat === 'air') return [poids];
  const n = c.normale.clone().normalize();
  const cos = Math.min(1, Math.abs(n.y));
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const N = m * G * cos;
  const liste: Force[] = [poids, { cle: 'N', nom: 'Réaction du sol', vecteur: n.clone().multiplyScalar(N), application: 'pieds' }];
  const f = c.etat === 'glisse' ? c.mu * N : m * G * sin;
  if (f > 1e-6) liste.push({ cle: 'f', nom: 'Frottement', vecteur: aval(n).multiplyScalar(-f), application: 'pieds' });
  return liste;
}

/** Somme des forces (newtons). */
export function resultante(liste: Force[]): THREE.Vector3 {
  return liste.reduce((s, f) => s.add(f.vecteur), new THREE.Vector3());
}

export interface Energies {
  /** Vitesse (m/s). */
  v: number;
  /** Hauteur par rapport au sol (m). */
  h: number;
  /** Énergie cinétique ½ m v² (J). */
  ec: number;
  /** Énergie de position m g h (J). */
  ep: number;
  /** Énergie mécanique Ec + Ep (J). */
  em: number;
}

export function energies(position: THREE.Vector3, vitesse: THREE.Vector3, m = MASSE): Energies {
  const v = vitesse.length();
  const h = position.y;
  const ec = 0.5 * m * v * v;
  const ep = m * G * h;
  return { v, h, ec, ep, em: ec + ep };
}
