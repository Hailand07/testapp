import type { Objet } from '../marcheur/objets';
import type { Animal } from './animal';
import { percer, plaie, type Endroit, type LoisPlaies } from './blessures';

/**
 * Chasser (VISION §7 bis, survie, étape 4). Aucun affichage ici.
 * Une arme n'enlève pas de points : elle entre d'une certaine profondeur, à un certain endroit, et le corps touché saigne, boite ou s'arrête.
 * Repère du corps touché : `a` vers l'avant, `h` en haut, `c` sur le côté, en mètres depuis ses pieds.
 */
export type Zone = 'tete' | 'gorge' | 'poitrine' | 'flanc' | 'croupe';
const ENDROIT: Record<Zone, Endroit> = { tete: 'gorge', gorge: 'gorge', poitrine: 'flanc', flanc: 'flanc', croupe: 'croupe' };
/** Ce que ce point rencontre ; entre les pattes, au-dessus du dos : rien. `bas` : tapi ou couché sur le ventre (0 à 1) ; mort, il est sur le flanc. */
export function zoneDe(q: Animal, a: number, h: number, c: number, marge = 0, bas = 0): Zone | null {
  const { taille: T, profond: P, largeur: L } = q.espece.corps, R = P * 0.52 + marge;
  if (q.mort) return h < 2 * L + 0.1 + marge && Math.abs(a) < T * 0.75 && Math.abs(c) < T * 0.55 ? 'flanc' : null;
  const y = T * 0.74 * (1 - 0.45 * bas), d = Math.hypot(Math.max(0, Math.abs(a) - T * 0.42), (h - y) * 0.95, c * Math.max(1, (0.5 * P) / L));
  // La tête et le cou, devant et au-dessus de l'épaule.
  if (Math.hypot(a - T * 0.84, h - y - T * 0.42, c) < T * 0.17 + marge) return 'tete';
  const k = Math.min(1, Math.max(0, ((a - T * 0.5) * 0.34 + (h - y - T * 0.05) * 0.37) / (T * (0.34 ** 2 + 0.37 ** 2))));
  if (Math.hypot(a - T * (0.5 + 0.34 * k), h - y - T * (0.05 + 0.37 * k), c) < T * 0.11 + marge) return 'gorge';
  if (d > R) return null;
  return a > T * 0.14 ? 'poitrine' : a < -T * 0.24 ? 'croupe' : 'flanc';
}

/** La force que la chair oppose à cette pointe (N) : elle croît comme sa section. Une griffe a quatre centimètres de large ; un trait, neuf millimètres. */
export const oppose = (o: Objet, chair: number): number => chair * ((o.large ?? 0.04) / 0.04) ** 2;
export const perce = (o: Objet | null): boolean => !!o && (o.pointe > 0.5 || o.tranchant > 0.5);
/** Ce qu'un choc sans pointe à la tête fait perdre à un corps (J par kilo) : au-delà, le crâne cède. */
const CRANE = 3;

export interface Touche { profond: number; zone: Zone; mort: boolean }
/** Un coup, ou un trait, touche ce corps. `energie` en joules ; `o` : ce qui l'a touché, rien pour un poing. `cap` : vers où il va fuir. */
export function toucher(q: Animal, zone: Zone, o: Objet | null, energie: number, cap: number, l: LoisPlaies): Touche {
  const M = q.espece.corps.masse;
  if (q.mort) return { profond: perce(o) ? Math.min(0.12, percer(energie, oppose(o!, l.chair), 0.12)) : 0, zone, mort: false };
  let profond = 0;
  if (perce(o)) {
    // Elle ne ressort pas de l'autre côté : au plus, l'épaisseur du corps, ou la lame.
    profond = percer(energie * Math.max(o!.pointe, 0.8 * o!.tranchant), oppose(o!, l.chair), Math.min(1.7 * q.espece.corps.largeur, o!.longueur * (o!.longueur < 0.5 ? 0.45 : 0.9)));
    // Le cœur et les gros vaisseaux sont derrière l'épaule et dans le cou.
    if (profond > 0.002) q.plaies.push(plaie(ENDROIT[zone], profond, zone === 'poitrine' && profond > 0.3 * q.espece.corps.largeur ? 2.5 : zone === 'gorge' || zone === 'tete' ? 2 : 0.4));
  } else {
    profond = 0;
    // Un choc meurtrit le muscle sans l'ouvrir.
    q.plaies.push({ ou: ENDROIT[zone], profond: Math.min(0.05, energie / l.chair), coule: 0 });
    if (zone === 'tete' && energie > CRANE * M) q.mourir('choc');
  }
  if (!q.mort) { q.encaisser(energie, profond); q.alarmer(1.2, cap); }
  return { profond, zone, mort: q.mort !== null };
}

/** Un morceau de viande (kg), et ce que chaque découpe en tire. */
export const MORCEAU = 0.5, DECOUPE = 3;
/** Combien de morceaux on tire encore de ce corps ; la première fois, sa peau et un tendon viennent avec. */
export function depecer(q: Animal): { viande: number; peau: boolean } {
  const n = Math.min(DECOUPE, Math.floor(q.viande / MORCEAU + 1e-6)), peau = !q.ouvert && q.espece.corps.masse > 8;
  q.viande -= n * MORCEAU; q.ouvert = true;
  return { viande: n, peau };
}
