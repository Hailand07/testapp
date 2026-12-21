/**
 * Les faits de départ : le Soleil, les neuf planètes et la Lune, au 1er janvier 2000 à 12 h (époque J2000).
 * Éléments d'orbite : JPL, « Approximate Positions of the Planets » (écliptique et équinoxe J2000).
 * Repère : écliptique, x vers le point vernal, z vers le nord ; unités SI.
 */
export const UA = 1.495978707e11;
export const JOUR = 86400;
export const DEG = Math.PI / 180;
export const G_REEL = 6.6743e-11;
export const M_SOLEIL = 1.98847e30;

export type V3 = [number, number, number];

export interface Astre {
  id: string;
  nom: string;
  masse: number;
  rayon: number;
  /** Rotation sidérale (h ; négative : à l'envers) et inclinaison de l'axe (°). */
  rotation: number;
  inclinaison: number;
  /** Clarté du sol ou des nuages (part de lumière renvoyée). */
  albedo: number;
  sol: boolean;
  /** a (UA), e, i, L, ϖ, Ω (degrés) ; autour du Soleil, ou de la Terre pour la Lune. */
  orbite?: [number, number, number, number, number, number];
  autour?: string;
}

export const ASTRES: Astre[] = [
  { id: 'soleil', nom: 'Soleil', masse: M_SOLEIL, rayon: 6.957e8, rotation: 609.1, inclinaison: 7.25, albedo: 1, sol: false },
  { id: 'mercure', nom: 'Mercure', masse: 3.301e23, rayon: 2.4397e6, rotation: 1407.6, inclinaison: 0.03, albedo: 0.14, sol: true, orbite: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593] },
  { id: 'venus', nom: 'Vénus', masse: 4.8673e24, rayon: 6.0518e6, rotation: -5832.5, inclinaison: 2.64, albedo: 0.69, sol: true, orbite: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255] },
  { id: 'terre', nom: 'Terre', masse: 5.9722e24, rayon: 6.371e6, rotation: 23.93447, inclinaison: 23.4393, albedo: 0.3, sol: true, orbite: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0] },
  { id: 'lune', nom: 'Lune', masse: 7.346e22, rayon: 1.7374e6, rotation: 655.72, inclinaison: 1.54, albedo: 0.12, sol: true, orbite: [384399e3 / UA, 0.0549, 5.145, 218.316, 83.353, 125.045], autour: 'terre' },
  { id: 'mars', nom: 'Mars', masse: 6.4169e23, rayon: 3.3895e6, rotation: 24.6229, inclinaison: 25.19, albedo: 0.17, sol: true, orbite: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891] },
  { id: 'jupiter', nom: 'Jupiter', masse: 1.89813e27, rayon: 6.9911e7, rotation: 9.925, inclinaison: 3.13, albedo: 0.54, sol: false, orbite: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909] },
  { id: 'saturne', nom: 'Saturne', masse: 5.6832e26, rayon: 5.8232e7, rotation: 10.656, inclinaison: 26.73, albedo: 0.5, sol: false, orbite: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448] },
  { id: 'uranus', nom: 'Uranus', masse: 8.6811e25, rayon: 2.5362e7, rotation: -17.24, inclinaison: 82.23, albedo: 0.49, sol: false, orbite: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503] },
  { id: 'neptune', nom: 'Neptune', masse: 1.02409e26, rayon: 2.4622e7, rotation: 16.11, inclinaison: 28.32, albedo: 0.44, sol: false, orbite: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574] },
  { id: 'pluton', nom: 'Pluton', masse: 1.303e22, rayon: 1.1883e6, rotation: -153.29, inclinaison: 57.47, albedo: 0.52, sol: true, orbite: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684] },
];

/** Position et vitesse sur une orbite de Kepler (mu = G (M + m)). */
export function etatDepuisOrbite(o: NonNullable<Astre['orbite']>, mu: number): { p: V3; v: V3 } {
  const [aUA, e, iD, L, w, N] = o;
  const a = aUA * UA;
  const M = (((L - w) * DEG) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  let E = M;
  for (let k = 0; k < 30; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const b = a * Math.sqrt(1 - e * e);
  const n = Math.sqrt(mu / a ** 3);
  const x = a * (Math.cos(E) - e);
  const y = b * Math.sin(E);
  const Ep = n / (1 - e * Math.cos(E));
  const vx = -a * Math.sin(E) * Ep;
  const vy = b * Math.cos(E) * Ep;
  const om = (w - N) * DEG;
  const O = N * DEG;
  const i = iD * DEG;
  const [co, so, cO, sO, ci, si] = [Math.cos(om), Math.sin(om), Math.cos(O), Math.sin(O), Math.cos(i), Math.sin(i)];
  const tourner = (u: number, v: number): V3 => [
    (co * cO - so * sO * ci) * u + (-so * cO - co * sO * ci) * v,
    (co * sO + so * cO * ci) * u + (-so * sO + co * cO * ci) * v,
    so * si * u + co * si * v,
  ];
  return { p: tourner(x, y), v: tourner(vx, vy) };
}
