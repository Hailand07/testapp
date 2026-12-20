/**
 * Lois des pentes : quand peut-on monter sans glisser ?
 *
 * Sur une pente d'angle θ, le poids se décompose en une part qui pousse
 * vers le bas de la pente (m·g·sin θ) et une part qui presse contre le sol
 * (m·g·cos θ). Le frottement peut retenir au plus μ·m·g·cos θ.
 * On tient donc tant que sin θ ≤ μ·cos θ, c'est-à-dire tan θ ≤ μ.
 * La masse et la gravité s'éliminent : seuls comptent l'angle et le frottement.
 */

export const DEG = Math.PI / 180;

/** Angle limite (en radians) au-delà duquel on glisse : θ = arctan(μ). */
export function angleLimite(mu: number): number {
  if (!Number.isFinite(mu) || mu < 0) {
    throw new RangeError(`Coefficient de frottement invalide : ${mu}`);
  }
  return Math.atan(mu);
}

/** Vrai si une pente d'angle `angle` (radians, entre 0 et 90°) peut être gravie avec le frottement `mu`. */
export function peutGravir(angle: number, mu: number): boolean {
  if (!Number.isFinite(angle) || angle < 0 || angle >= Math.PI / 2) {
    throw new RangeError(`Angle de pente invalide : ${angle}`);
  }
  return angle <= angleLimite(mu) + 1e-12;
}

/** Angle des faces d'une pyramide à base carrée, à partir du côté de la base et de la hauteur. */
export function anglePyramide(cote: number, hauteur: number): number {
  if (!(cote > 0) || !(hauteur > 0)) {
    throw new RangeError('Le côté et la hauteur doivent être positifs.');
  }
  return Math.atan(hauteur / (cote / 2));
}
