import { angleLimite, DEG } from '../physique/pente';

/**
 * Les lois qui s'appliquent au Marcheur (étape 3). Toutes testées dans tests/marcheur.test.ts.
 */

/** Pesanteur terrestre (m/s²). */
export const G = 9.81;

/** Coefficient de frottement entre ses pieds et les formes. */
export const MU = 0.6;

/** Pente au-delà de laquelle il glisse : tan θ > μ (degrés). */
export const PENTE_LIMITE = angleLimite(MU) / DEG;

/**
 * Accélération le long d'une pente trop raide : a = g (sin θ − μ cos θ).
 * Nulle quand le frottement suffit à le retenir.
 */
export function accelerationGlissement(angleDeg: number, mu = MU, g = G): number {
  const t = angleDeg * DEG;
  return Math.max(0, g * (Math.sin(t) - mu * Math.cos(t)));
}

/** Vitesse de départ pour sauter à la hauteur h : v = √(2 g h). */
export function vitesseSaut(hauteur: number, g = G): number {
  return Math.sqrt(2 * g * hauteur);
}

/** Vitesse au bout d'une chute de hauteur h, partie de l'arrêt : v = √(2 g h). */
export function vitesseChute(hauteur: number, g = G): number {
  return Math.sqrt(2 * g * Math.max(0, hauteur));
}
