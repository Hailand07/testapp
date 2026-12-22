import type { Espece } from './animal';
import type { Univers } from './univers';

/**
 * Naître, hériter, grandir, vieillir (VISION.md §7.2), sans affichage.
 *  - Un petit reçoit pour chaque trait la moyenne de ses parents, plus un écart tiré au sort. Personne ne choisit le bon : ceux qui vivent assez pour avoir des petits transmettent.
 *  - Un trait a toujours son prix, par les autres lois : plus lourd, il faut plus d'herbe ; plus peureux, on mange moins.
 *  - Le risque de mourir double à intervalle régulier (Gompertz, 1825).
 */
export interface Genes { /** Masse adulte. */ masse: number; /** Longueur des pattes. */ pattes: number; /** Finesse de l'œil. */ oeil: number; /** Avance voulue sur le danger. */ peur: number }
export const TRAITS = ['masse', 'pattes', 'oeil', 'peur'] as const;
export const NEUTRE: Genes = { masse: 1, pattes: 1, oeil: 1, peur: 1 };
export interface Vie {
  id: number; sexe: 'f' | 'm'; /** Années. */ age: number; generation: number; mere: number | null; genes: Genes;
  /** Jours de gestation déjà passés, et les gènes du père ; jours de lait qu'il reste à donner. */
  porte: { jours: number; pere: Genes } | null; lait: number;
}
export interface LoisLignee { /** Jours. */ gestation: number; /** Écart moyen d'un petit à ses parents (part). */ ecart: number; /** Années en lesquelles le risque de mourir double. */ double: number }
export const loisLignee = (u: Univers): LoisLignee => ({ gestation: u.registre.valeur('gestation'), ecart: u.registre.valeur('heredite') / 100, double: u.registre.valeur('vieillesse') });

/** Une gazelle peut avoir un petit vers dix mois ; il tète trois mois. */
export const MURE = 0.85;
export const SEVRAGE = 90;
/** Risque de mourir de vieillesse à la naissance (par an) : avec un doublement en deux ans, la moitié vit autour de neuf ans. */
const RISQUE = 0.01;
/** Le rythme d'une espèce : part de sa masse adulte à la naissance, temps (années) pour rattraper l'essentiel du reste, âge où son corps est fini. */
export interface Rythme { ne: number; pousse: number; adulte: number }
export const RYTHME: Rythme = { ne: 0.13, pousse: 0.35, adulte: 2.5 };

/** Un nombre au hasard autour de zéro, d'écart moyen un. */
export const autour = (al: () => number): number => Math.sqrt(-2 * Math.log(1 - al())) * Math.cos(2 * Math.PI * al());
export function heriter(a: Genes, b: Genes, ecart: number, al: () => number): Genes {
  const g = { ...NEUTRE };
  for (const t of TRAITS) g[t] = Math.min(4, Math.max(0.25, ((a[t] + b[t]) / 2) * Math.exp(ecart * autour(al))));
  return g;
}
/** Un corps lourd fait tout plus lentement : grandir, porter, vieillir durent comme masse^¼, de la souris à la baleine. */
export const lenteur = (g: Genes): number => g.masse ** 0.25;
/** Part de sa taille adulte, en masse, à `age` ans. */
export const croissance = (age: number, r: Rythme = RYTHME): number => 1 - (1 - r.ne) * Math.exp(-Math.max(0, age) / r.pousse);
/** Risque de mourir de vieillesse pendant `ans` années, à partir de `age`. */
export function risque(age: number, ans: number, double: number): number {
  const b = Math.LN2 / Math.max(1e-3, double);
  return 1 - Math.exp(-(RISQUE / b) * Math.exp(Math.min(500, b * age)) * (Math.exp(Math.min(500, b * ans)) - 1));
}

/** Le corps qui va avec ces gènes et cet âge. Deux corps semblables : longueur ∝ masse^⅓, surface ∝ masse^⅔, bouche et feu ∝ masse^¾. */
export function corpsDe(base: Espece, g: Genes, age: number): Espece {
  const pousse = croissance(age / lenteur(g), base.rythme);
  const m = g.masse * pousse;
  const s = Math.cbrt(m);
  const c = base.corps;
  const p = g.pattes;
  return {
    ...base,
    corps: { ...c, masse: c.masse * m, jambe: c.jambe * s * p, taille: c.taille * s * Math.sqrt(p), profond: c.profond * s, largeur: c.largeur * s, surface: c.surface * s * s,
      // La foulée suit la patte ; un petit court déjà bien, pas encore comme sa mère.
      course: c.course * Math.sqrt(p) * Math.min(1, 0.45 + 0.6 * pousse) },
    panse: base.panse * m, bouchee: base.bouchee * m ** 0.75, reserve: base.reserve * m, soif: base.soif * m, gorgee: base.gorgee * m ** 0.75,
  };
}
