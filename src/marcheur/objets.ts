/**
 * Ce que l'on tient en main. Aucun affichage ici.
 * Règle d'AXIOME (VISION §7 bis) : l'action vient des propriétés de l'objet, jamais de son nom.
 * Ce qui pointe perce, ce qui est long pique de loin, ce qui est ramassé et lourd se lance, ce qui plie et revient propulse.
 */
import type { P3 } from '../style/pliage';
import type { Dessin } from './arme';
import type { Charge, Tir } from './tir';

export type Metal = 'cuivre' | 'bronze' | 'fer' | 'acier';
export interface Objet {
  nom: string;
  /** Masse (kg), longueur (m). */
  masse: number; longueur: number;
  /** De 0 (rond) à 1 (aiguisé). */
  pointe: number; tranchant: number;
  /** Largeur de ce qui entre dans la chair (m). */
  large?: number;
  /** Énergie qu'il rend quand on l'a plié à fond (J) : 0 s'il ne plie pas. */
  ressort: number;
  /** Frein de l'air (1/m) : plus il est léger et large, plus l'air le retient. */
  air: number;
  /** Il tient dans l'autre main, pour laisser la droite tirer. */
  gauche?: boolean;
  /** Dureté de ce qui mord (0 à 1), et le métal dont il est fait ; absents : de la pierre ou du bois. */
  dur?: number; matiere?: Metal;
  /** Combien de coups dans du bois il endure ; absent : il ne casse pas. */
  tient?: number;
  /** Dessiné à l'armurerie : son contour, le geste que demandent ses propriétés, et l'énergie de son coup (J, soixante pour les autres). */
  forme?: Dessin; geste?: Coup; frappe?: number; /** Quelle part de son tranchant entre dans le bois. */ fend?: number;
  /** Il tire : ce que vaut chacun de ses coups. Il explose : ce qu'il rend d'un coup. */
  tir?: Tir; charge?: Charge;
}
/** Une main fermée, ou un pied : ce qui frappe quand on ne tient rien. */
export const POING: Objet = { nom: 'le poing', masse: 0.5, longueur: 0.1, pointe: 0, tranchant: 0, ressort: 0, air: 0.02 };
export const PIERRE: Objet = { nom: 'une pierre', masse: 0.4, longueur: 0.13, pointe: 0, tranchant: 0, ressort: 0, air: 0.006 };
export const COUTEAU: Objet = { nom: 'le couteau', masse: 0.25, longueur: 0.3, pointe: 0.9, tranchant: 1, ressort: 0, air: 0.01, large: 0.022, tient: 60 };
export const LANCE: Objet = { nom: 'la lance', masse: 0.9, longueur: 2.1, pointe: 1, tranchant: 0.4, ressort: 0, air: 0.004, large: 0.02, tient: 45 };
export const ARC: Objet = { nom: 'l\'arc', masse: 0.7, longueur: 1.5, pointe: 0, tranchant: 0, ressort: 42, air: 0.03, gauche: true };
export const FLECHE: Objet = { nom: 'une flèche', masse: 0.035, longueur: 0.86, pointe: 1, tranchant: 0.3, ressort: 0, air: 0.0045, large: 0.009 };

export const HACHE: Objet = { nom: 'la hache', masse: 1.1, longueur: 0.75, pointe: 0, tranchant: 0.95, ressort: 0, air: 0.02, large: 0.025, tient: 130 };
export const BATON: Objet = { nom: 'le bâton', masse: 0.45, longueur: 1.4, pointe: 0.55, tranchant: 0, ressort: 0, air: 0.008, large: 0.03, tient: 25 };

/** Une pierre brute, lourde, serrée au bout d'un manche : tout l'élan finit sur une pointe. */
export const PIOCHE: Objet = { nom: 'la pioche', masse: 1.5, longueur: 0.85, pointe: 0.8, tranchant: 0.1, ressort: 0, air: 0.02, large: 0.03, tient: 260 };

export type Coup = 'frapper' | 'creuser' | 'abattre' | 'poignarder' | 'piquer' | 'lancer' | 'tirer' | 'feu';
/** Ce que fait un appui bref. `traits` : ce que l'on a de fin et de pointu à propulser. */
export function coup(o: Objet | null, traits = 0): Coup {
  if (!o) return 'frapper';
  if (o.tir) return 'feu';
  if (o.geste) return o.geste;
  if (o.ressort > 0) return traits > 0 ? 'tirer' : 'frapper';
  // Une pointe lourde, au bout d'un manche : elle ouvre le sol.
  if (o.pointe > 0.5 && o.masse > 1.2 && o.longueur > 0.5) return 'creuser';
  // Un tranchant lourd, au bout d'un manche : il s'abat.
  if (o.tranchant * o.masse > 0.45 && o.longueur > 0.5 && o.pointe < 0.5) return 'abattre';
  if (o.pointe > 0.5 || o.tranchant > 0.5) return o.longueur > 1.2 ? 'piquer' : 'poignarder';
  return o.longueur > 0.6 ? 'frapper' : 'lancer';
}
/** Ce que fait un appui tenu : on vise. Tout ce qui se tient se lance ; rien en main, rien à viser. */
export function visee(o: Objet | null, traits = 0): 'lancer' | 'tirer' | null {
  if (!o || o.tir) return null;
  return o.ressort > 0 ? (traits > 0 ? 'tirer' : null) : 'lancer';
}

/** Un bras donne toujours à peu près la même énergie (J), partagée entre l'objet et le bras lui-même (kg) : un objet lourd part moins vite. */
const BRAS = { energie: 130, masse: 0.6 } as const;
/** À quelle vitesse l'objet part de la main (m/s). */
export const elan = (o: Objet, taille = 1, force = 1): number => Math.sqrt((2 * BRAS.energie * force) / (o.masse + BRAS.masse)) * Math.sqrt(taille);
/** Ce qu'un adulte recule la corde (m). Un bras plus court tend moins, et tire donc moins loin. */
export const CORDE = 0.8;
/** À quelle vitesse l'arc envoie un trait (m/s) : son énergie croît comme le carré de ce que l'on a tendu ; les branches en gardent un quart. */
export const depart = (arc: Objet, trait: Objet, tendu: number): number => Math.sqrt((2 * 0.75 * arc.ressort * tendu * tendu) / (trait.masse + 0.01));

/** Sous quel angle lancer pour atteindre un point : le corps compense la chute, sous n'importe quelle pesanteur. Trop loin : 45°, et l'objet tombe avant. */
export function hausse(loin: number, haut: number, v: number, g: number): { angle: number; atteint: boolean } {
  if (g < 1e-6 || loin < 1e-3) return { angle: Math.atan2(haut, Math.max(loin, 1e-3)), atteint: true };
  const d = v ** 4 - g * (g * loin * loin + 2 * haut * v * v);
  return d < 0 ? { angle: Math.PI / 4, atteint: false } : { angle: Math.atan((v * v - Math.sqrt(d)) / (g * loin)), atteint: true };
}
/** Un instant de vol : la pesanteur, l'air, et l'eau qui porte et freine. */
export function voler(p: P3, v: P3, o: Objet, dt: number, g: number, eau: boolean): void {
  const s = Math.hypot(...v), k = Math.exp(-(eau ? 2.5 + s * 0.4 : o.air * s) * dt);
  v[1] -= g * (eau ? 0.6 : 1) * dt;
  for (let i = 0; i < 3; i++) { v[i] *= k; p[i] += v[i] * dt; }
}

/** Ce que l'on touche, et la force qu'il faut pour y enfoncer une pointe (N). */
export type Matiere = 'terre' | 'bois' | 'paille' | 'pierre';
const RESISTE: Record<Matiere, number> = { terre: 320, bois: 1100, paille: 110, pierre: 1e6 };
/** De combien il s'enfonce (m) : toute son énergie passe à écarter la matière. 0 : il rebondit. */
export function enfonce(o: Objet, vitesse: number, m: Matiere): number {
  if (o.pointe < 0.3) return 0;
  const e = (0.5 * o.masse * vitesse * vitesse * o.pointe) / RESISTE[m];
  return e < 0.008 ? 0 : Math.min(e, o.longueur * 0.4);
}
/** Quelle part de son élan un coup passe à détacher de la terre (0 à 1) : il faut une pointe, du poids et un manche. Une main nue gratte. */
export const mord = (o: Objet | null): number => (o ? Math.min(1, 0.06 + 0.94 * Math.max(o.pointe, 0.35 * o.tranchant) * Math.min(1, o.masse / 1.4) * Math.min(1, o.longueur / 0.8)) : 0.05);
/** Ce qui reste d'un coup contre une matière de cette dureté : une pointe plus tendre qu'elle s'écrase, une pointe plus dure y ouvre des fentes, et chaque fente en détache davantage. */
export const entame = (o: Objet | null, dur: number): number => (dur < 0.46 ? 1 : Math.min(4, Math.max(0.12, 1 + 12 * ((o?.dur ?? 0.72) - dur))));
/** L'énergie d'un coup de bras (J). Creuser prend des heures : ici, un coup en vaut trente. */
export const COUP_DE_BRAS = 60, HATE = 30;
/** Jusqu'où porte un coup (m), pour un adulte. */
export const allonge = (o: Objet | null, c: Coup): number => (c === 'creuser' ? 1 + o!.longueur * 0.65 : c === 'piquer' ? 1.05 + o!.longueur * 0.6 : c === 'poignarder' || c === 'abattre' ? 0.8 + o!.longueur * 0.6 : 0.65);
