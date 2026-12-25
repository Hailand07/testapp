import type { Metal, Objet } from './objets';
import type { P3 } from '../style/pliage';

/**
 * Les armes à feu et les charges (VISION §7 quater, étape 6). Aucun affichage ici.
 * Ce qui les pousse est une matière inventée, la pierre d'orage : elle n'existe pas. On n'en connaît que l'énergie qu'elle rend, jamais une composition ni une recette.
 * Une arme est une suite de propriétés, jamais un nom : une énergie par coup, partagée entre ce qui part ; le reste (vitesse, recul, dégâts, usure) s'en déduit.
 */
export interface Tir {
  /** Énergie d'un coup (J), masse de tout ce qui part (kg), et en combien de grains. */
  energie: number; masse: number; plombs: number;
  /** De combien les grains s'écartent de la visée (rad). */
  ecart: number;
  /** Coups dans le chargeur, et temps entre deux (s). */
  coups: number; cadence: number;
  /** L'appui tenu enchaîne les coups. */
  rafale?: boolean;
  /** Énergie que son métal supporte sans fatigue (J). */
  limite: number;
}
/** Ce qui explose : son énergie (J), et le temps que met la mèche, une fois lancé (s). */
export interface Charge { energie: number; meche: number }

/** Combien d'énergie chaque métal contient sans se fendre, à côté de l'acier. */
const TIENT: Record<Metal, number> = { cuivre: 0.12, bronze: 0.35, fer: 0.6, acier: 1 };
type Modele = Omit<Objet, 'matiere' | 'tir'> & { tir: Omit<Tir, 'limite'> };
const nu = { pointe: 0, tranchant: 0, ressort: 0, air: 0.01 };
export const ARMES = {
  pistolet: { nom: 'le pistolet', masse: 1.1, longueur: 0.3, ...nu, tir: { energie: 480, masse: 0.008, plombs: 1, ecart: 0.006, coups: 8, cadence: 0.24 } },
  fusil: { nom: 'le fusil', masse: 3.8, longueur: 1.1, ...nu, tir: { energie: 2800, masse: 0.01, plombs: 1, ecart: 0.0008, coups: 5, cadence: 0.9 } },
  mitraillette: { nom: 'la mitraillette', masse: 3.1, longueur: 0.75, ...nu, tir: { energie: 520, masse: 0.008, plombs: 1, ecart: 0.014, coups: 30, cadence: 0.1, rafale: true } },
  tromblon: { nom: 'le tromblon', masse: 3.4, longueur: 0.95, ...nu, tir: { energie: 2400, masse: 0.03, plombs: 9, ecart: 0.045, coups: 2, cadence: 0.55 } },
} satisfies Record<string, Modele>;
export type NomArme = keyof typeof ARMES;
export const NOMS_ARMES = Object.keys(ARMES) as NomArme[];
/** Ce qu'un canon d'acier supporte (J) ; les autres métaux, moins. */
const LIMITE = 4000;
/** Ce qu'un canon de ce métal supporte sans fatigue (J). */
export const limite = (m: Metal): number => LIMITE * TIENT[m];
/** Une de ces armes, dans ce métal. */
export function armeAFeu(n: NomArme, m: Metal): Objet {
  const o = ARMES[n], de = { cuivre: 'de cuivre', bronze: 'de bronze', fer: 'de fer', acier: 'd’acier' }[m];
  return { ...o, nom: `${o.nom} ${de}`, matiere: m, tir: { ...o.tir, limite: LIMITE * TIENT[m] } };
}
export const CHARGE: Objet = { nom: 'une charge d’orage', masse: 0.7, longueur: 0.16, ...nu, charge: { energie: 4e6, meche: 2.6 } };

/** À quelle vitesse part chaque grain (m/s) : toute l'énergie devient mouvement. */
export const vitesse = (t: Tir): number => Math.sqrt((2 * t.energie) / t.masse);
/** Un grain, tel que le reçoit un corps : très petit, très vite. Il traverse autant de chair que son énergie le permet. */
export const balle = (t: Tir): Objet => ({ nom: 'une balle', masse: t.masse / t.plombs, longueur: 1, pointe: 1, tranchant: 0, large: 0.009 * Math.cbrt(t.masse / t.plombs / 0.009), ressort: 0, air: 0.0012 * Math.cbrt(0.009 / (t.masse / t.plombs)) });
/** À quelle vitesse l'arme recule avec celui qui la tient (m/s) : autant d'élan vers l'arrière que vers l'avant. */
export const recul = (o: Objet, corps: number): number => (o.tir ? (o.tir.masse * vitesse(o.tir)) / (corps + o.masse) : 0);
/** Ce qu'un coup use du canon (part de sa vie). Loin sous la limite, presque rien ; au-dessus, il se fend très vite. */
export const fatigue = (t: Tir): number => (t.energie / t.limite) ** 5 / 400;
const tire = (n: number): number => { const s = Math.sin(n * 91.345 + 47.853) * 43758.5453; return s - Math.floor(s); };
/** Les directions où partent les grains d'un coup : autour de la visée, dans un cône. Le même coup rend toujours la même gerbe. */
export function gerbe(t: Tir, angle: number, cap: number, n: number): P3[] {
  return Array.from({ length: t.plombs }, (_, i) => {
    const r = t.ecart * Math.sqrt(tire(n * 17 + i)), a = tire(n * 31 + i + 0.5) * 2 * Math.PI, h = angle + r * Math.sin(a), c = cap + (r * Math.cos(a)) / Math.max(0.2, Math.cos(angle));
    return [Math.cos(c) * Math.cos(h), Math.sin(h), -Math.sin(c) * Math.cos(h)];
  });
}
