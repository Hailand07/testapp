/**
 * Les vagues (VISION.md §11, phase 2). Sans affichage. Rien n'est animé à la main :
 *  - leur hauteur vient du vent, du chemin qu'il a couru sur l'eau et de la pesanteur (Pierson et Moskowitz, JONSWAP) ;
 *  - leur vitesse vient de leur longueur et de la pesanteur : ω² = g k. Les longues vont plus vite que les courtes ;
 *  - la mer est la somme de huit houles de longueurs différentes, chacune avec l'énergie que la loi lui donne ;
 *  - près du bord, une vague plus haute que la moitié de l'eau se brise.
 */
export const ONDES = 8;
/** De la plus courte houle à la plus longue, chaque longueur est celle d'avant × 1,8. */
const PAS = 1.8;
/** Hauteur d'une mer formée : H = 0,24 V² / g. */
export const HOULE = 0.24;
/** Ce qui se brise : hauteur sur profondeur. */
export const BRISE = 0.55;

export interface Mer {
  /** Vent (m/s), hauteur des vagues (m, moyenne du tiers le plus haut), d'une crête à l'autre (m), période (s). */
  vent: number; hauteur: number; longueur: number; periode: number;
  /** Part de la mer couverte d'écume. */
  ecume: number;
}

/** L'état de la mer sous un vent `V` (m/s) qui a couru `course` mètres sur une eau profonde de `fond` mètres. */
export function mer(V: number, course: number, fond: number, g: number, part = HOULE): Mer {
  const calme = { vent: V, hauteur: 0, longueur: 0, periode: 0, ecume: 0 };
  if (!(V > 0.5) || !(course > 1) || !(fond > 0) || !(g > 0)) return calme;
  const jeune = (0.0016 / HOULE) * Math.sqrt((g * course) / V ** 2);
  const hauteur = Math.min(BRISE * fond, (part * Math.min(1, jeune) * V * V) / g);
  if (!(hauteur > 0)) return calme;
  const w = Math.max((0.855 * g) / V, 22 * Math.cbrt((g * g) / (V * course)));
  return { vent: V, hauteur, longueur: longueurDe(w, fond, g), periode: (2 * Math.PI) / w, ecume: ecume(V) };
}

/** Longueur d'onde d'une houle de pulsation w : ω² = g k tanh(k h). */
export function longueurDe(w: number, fond: number, g: number): number {
  let k = (w * w) / g;
  for (let i = 0; i < 40; i++) k = 0.5 * k + (0.5 * w * w) / (g * Math.tanh(Math.min(20, k * fond)));
  return (2 * Math.PI) / k;
}

/** Part de la mer blanche d'écume selon le vent (Monahan, 1980). */
export const ecume = (V: number): number => Math.min(1, 3.84e-6 * V ** 3.41);

/** Les longueurs des huit houles, choisies autour de celle de la mer du moment. */
export const longueurs = (principale: number): number[] => Array.from({ length: ONDES }, (_, i) => (Math.max(6, principale) * 1.9) / PAS ** (ONDES - 1 - i));

/** L'amplitude (m) de chaque houle : sa part de l'énergie de la mer, qui culmine à la longueur principale. */
export function amplitudes(m: Mer, l: number[]): number[] {
  if (!m.hauteur) return l.map(() => 0);
  // Énergie des houles plus longues que x : exp(−1,25 (x / λ)²), forme de Pierson et Moskowitz.
  const cumul = (x: number) => Math.exp(-1.25 * (x / m.longueur) ** 2);
  return l.map((x, i) => {
    const [bas, haut] = [i ? x / Math.sqrt(PAS) : 0, i < l.length - 1 ? x * Math.sqrt(PAS) : Infinity];
    const part = cumul(bas) - (haut === Infinity ? 0 : cumul(haut));
    // Hauteur = 4 écarts types ; une houle d'amplitude a pèse a² / 2.
    return (m.hauteur / 4) * Math.sqrt(2 * Math.max(0, part));
  });
}

/** Chaque houle part un peu de travers : la mer n'est pas une tôle ondulée. (rad, autour du vent) */
export const TRAVERS = [0.9, -0.75, 0.6, -0.5, 0.42, -0.32, 0.2, -0.08];

/** Hauteur de l'eau en un point (m) ; le même calcul est refait par la carte graphique (terrain.ts). */
export function hauteurEau(x: number, y: number, a: number[], k: [number, number][], phase: number[]): number {
  let h = 0;
  for (let i = 0; i < a.length; i++) h += a[i] * Math.sin(k[i][0] * x + k[i][1] * y - phase[i]);
  return h;
}
