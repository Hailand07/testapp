import type { Univers } from './univers';

/**
 * Blessures (VISION.md §7.1 bis), sans affichage. Aucun point de vie : une pointe s'enfonce jusqu'à épuiser son élan, ce qu'elle ouvre saigne,
 * et la mort ou la guérison en résultent. La même loi sert à la griffe, à la corne et à la flèche.
 */
export type Endroit = 'gorge' | 'croupe' | 'flanc';
export interface Plaie { ou: Endroit; /** Profondeur (m). */ profond: number; /** Sang qui s'en va (L/s). */ coule: number }
export interface LoisPlaies { /** Force que la peau et la chair opposent à une pointe (N). */ chair: number; /** Part de sang dont la perte tue. */ fatal: number; /** Temps pour qu'une petite plaie se referme (s). */ caille: number }
export const loisPlaies = (u: Univers): LoisPlaies => ({ chair: u.registre.valeur('chair'), fatal: u.registre.valeur('saignee') / 100, caille: u.registre.valeur('caille') });

/** Sang d'un corps (L) : 7 % de sa masse, de la souris au cheval. */
export const litres = (masse: number): number => 0.07 * masse;
/** Jusqu'où une pointe de `longueur` mètres s'enfonce avec cette énergie (J). */
export const percer = (energie: number, chair: number, longueur: number): number => Math.min(longueur, energie / Math.max(1, chair));
/** Une plaie deux fois plus profonde ouvre des vaisseaux deux fois plus gros, sur deux fois plus de long. Ordre de grandeur, pas une mesure. `vaisseau` : combien de fois plus gros est ce qu'elle ouvre. */
export const plaie = (ou: Endroit, profond: number, vaisseau = 1): Plaie => ({ ou, profond, coule: 0.5 * vaisseau * profond * profond });

/** Un corps qui peut saigner. `sang` : part qui lui reste. */
export interface Blessable { plaies: Plaie[]; sang: number }
/** Le sang coule de moins en moins : il caille. Exact quel que soit le temps écoulé. */
export function saigner(a: Blessable, masse: number, dt: number, l: LoisPlaies): void {
  for (const p of a.plaies) {
    const tau = Math.max(0.01, l.caille * (1 + p.profond / 0.02));
    const reste = Math.exp(-dt / tau);
    a.sang -= (p.coule * tau * (1 - reste)) / litres(masse);
    p.coule *= reste;
  }
}
/** Les jours passent : le sang se refait en quelques semaines, la chair aussi. */
export function guerir(a: Blessable, jours: number): void {
  if (a.sang < 1) a.sang = 1 - (1 - a.sang) * Math.exp(-jours / 15);
  if (!a.plaies.length) return;
  for (const p of a.plaies) p.profond *= Math.exp(-jours / 15);
  a.plaies = a.plaies.filter((p) => p.profond > 0.003);
}
/** Ce qu'il lui reste de course : un muscle ouvert pousse moins. Cinq centimètres dans la croupe, moitié moins. */
export const boite = (l: readonly Plaie[]): number => 1 / (1 + l.reduce((s, p) => s + (p.ou === 'croupe' ? p.profond : p.profond / 4), 0) / 0.05);
