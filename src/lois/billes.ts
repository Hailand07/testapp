import * as THREE from 'three';
import type { Monde, SourceRegles } from '../marcheur/controleur';

/**
 * Les billes : de petits objets qu'on lance pour voir les lois agir (étape 5).
 * Une bille obéit à la pesanteur du lieu et aux poussées des lois ; elle rebondit sur les formes
 * (coefficient de restitution e : la vitesse qui entre dans la surface repart multipliée par e),
 * puis roule en perdant un peu de vitesse (frottement de roulement).
 * Le monde n'est vu que par des rayons, comme pour le Marcheur : testé dans tests/billes.test.ts.
 */

export const RAYON_BILLE = 0.12;
/** Restitution : la part de la vitesse d'impact rendue au rebond. */
export const RESTITUTION = 0.6;
/** Frottement de roulement (sans unité) : la décélération vaut c_r · g. */
export const ROULEMENT = 0.04;
const PAS = 1 / 120;
const VIE = 45;
let numero = 0;

export class Bille {
  readonly position = new THREE.Vector3();
  readonly vitesse = new THREE.Vector3();
  /** Les derniers points de son chemin, pour sa traînée. */
  readonly chemin: THREE.Vector3[] = [];
  age = 0;
  rebonds = 0;
  /** Posée et roulant sur une surface. */
  contact = false;
  /** Numéro unique, pour que ses flèches la suivent d'une image à l'autre. */
  readonly id = ++numero;
  /** Forces de contact du dernier pas, par kilo (m/s²) : réaction de la surface et frottement de roulement. */
  readonly reaction = new THREE.Vector3();
  readonly roulement = new THREE.Vector3();
  /** Dernier choc : variation de vitesse (m/s) et temps écoulé depuis (s). */
  readonly choc = new THREE.Vector3();
  depuisChoc = Infinity;

  constructor(position: THREE.Vector3, vitesse: THREE.Vector3) {
    this.position.copy(position);
    this.vitesse.copy(vitesse);
  }

  get morte(): boolean {
    return this.age > VIE || this.position.y < -60 || this.position.y > 400 || this.position.lengthSq() > 2000 * 2000;
  }

  instantane(): number[] {
    return [...this.position.toArray(), ...this.vitesse.toArray(), this.age, this.rebonds, this.contact ? 1 : 0];
  }

  restaurer(s: number[]): void {
    this.position.fromArray(s, 0);
    this.vitesse.fromArray(s, 3);
    this.age = s[6];
    this.rebonds = s[7];
    this.contact = s[8] === 1;
    this.reaction.set(0, 0, 0);
    this.roulement.set(0, 0, 0);
    this.depuisChoc = Infinity;
  }
}

const BAS = new THREE.Vector3(0, -1, 0);

/** Avance une bille de dt secondes. */
export function avancerBille(b: Bille, dt: number, monde: Monde, regles: SourceRegles): void {
  let reste = Math.min(dt, 0.1);
  b.reaction.set(0, 0, 0);
  b.roulement.set(0, 0, 0);
  b.depuisChoc += dt;
  while (reste > 1e-6) {
    const h = Math.min(PAS, reste);
    pas(b, h, monde, regles);
    reste -= h;
  }
  b.age += dt;
  const dernier = b.chemin[b.chemin.length - 1];
  if (!dernier || dernier.distanceToSquared(b.position) > 0.05 * 0.05) {
    b.chemin.push(b.position.clone());
    if (b.chemin.length > 60) b.chemin.shift();
  }
}

function pas(b: Bille, dt: number, monde: Monde, regles: SourceRegles): void {
  const r = regles(b.position, b.vitesse);
  const a = r.a.clone();
  if (r.aBille) a.add(r.aBille);
  a.y -= r.g;

  // Posée sur une surface : on garde seulement la part de l'accélération le long de la surface (la réaction prend le reste).
  const sous = monde.sonder(b.position, BAS, RAYON_BILLE * 1.6);
  const roule = !!sous && b.contact;
  if (sous && b.contact) {
    const n = sous.normale;
    const an = a.dot(n);
    if (an < 0) {
      a.addScaledVector(n, -an);
      b.reaction.copy(n).multiplyScalar(-an);
      // Frottement de roulement : il s'oppose au mouvement, proportionnel à l'appui (−an = g cos θ sur une pente).
      const vt = b.vitesse.clone().addScaledVector(n, -b.vitesse.dot(n));
      const l = vt.length();
      if (l > 1e-6) {
        const freine = Math.min(l / dt, ROULEMENT * -an);
        a.addScaledVector(vt, -freine / l);
        b.roulement.copy(vt).multiplyScalar(-freine / l);
      } else b.roulement.set(0, 0, 0);
    }
  }

  // Vitesse moyenne sur le pas : la chute libre est exacte.
  const v0 = b.vitesse.clone();
  const vMoy = b.vitesse.clone().addScaledVector(a, dt / 2);
  b.vitesse.addScaledVector(a, dt);
  const depl = vMoy.multiplyScalar(dt);
  const l = depl.length();
  b.contact = false;
  if (l > 1e-9) {
    const dir = depl.clone().divideScalar(l);
    const choc = monde.sonder(b.position, dir, l + RAYON_BILLE);
    if (choc) {
      // Elle touche : on la pose contre la surface et on renvoie la part de vitesse qui y entrait.
      const n = choc.normale;
      b.position.copy(choc.point).addScaledVector(n, RAYON_BILLE);
      const vn = b.vitesse.dot(n);
      if (vn < 0) {
        const e = -vn > 0.6 ? RESTITUTION : 0; // un choc trop faible ne rebondit plus : elle se pose
        b.vitesse.addScaledVector(n, -(1 + e) * vn);
        if (e > 0) {
          b.rebonds += 1;
          b.choc.copy(n).multiplyScalar(-(1 + e) * vn);
          b.depuisChoc = 0;
        }
      }
      b.contact = n.y > 0.2;
      return;
    }
    b.position.add(depl);
    // En vol, l'accélération est reprise au point d'arrivée (Verlet) : une orbite garde son énergie
    // (étape 7, canon de Newton). Avec une pesanteur constante, rien ne change : la chute reste exacte.
    if (!roule) {
      const r1 = regles(b.position, b.vitesse);
      const a1 = r1.a.clone();
      if (r1.aBille) a1.add(r1.aBille);
      a1.y -= r1.g;
      b.vitesse.copy(v0).addScaledVector(a.add(a1), dt / 2);
    }
  }
  // Toujours au contact par-dessous ? (elle roule)
  const dessous = monde.sonder(b.position, BAS, RAYON_BILLE * 1.6);
  if (dessous && dessous.normale.y > 0.2) {
    const ecart = b.position.y - dessous.point.y;
    const vn = b.vitesse.dot(dessous.normale);
    if (ecart < RAYON_BILLE * 1.02 / Math.max(0.2, dessous.normale.y) && vn < 0.3) {
      b.position.y = Math.max(b.position.y, dessous.point.y + RAYON_BILLE / Math.max(0.2, dessous.normale.y));
      if (vn < 0) b.vitesse.addScaledVector(dessous.normale, -vn);
      b.contact = true;
    }
  }
}

/** Énergie mécanique par kilogramme (J/kg) : ½ v² + g h. Utile aux tests. */
export function energieMassique(b: Bille, g: number): number {
  return 0.5 * b.vitesse.lengthSq() + g * b.position.y;
}
