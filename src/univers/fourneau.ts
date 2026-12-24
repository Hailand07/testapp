import type { Batisse } from '../marcheur/atelier';
import type { Fiche } from '../marcheur/fiches';
import type { Sorte } from '../marcheur/sac';
import type { Ouvrage } from './ateliers';
import type { Brasier } from './feux';
import { CHALEUR, enfourne, type Combustible, type Four } from './four';

/** Un four sous les mains : ce qu'il accepte, ce qu'il dit de lui, ce que l'on en voit. Les lois sont dans `four.ts`. Aucun affichage ici. */
export const BRULE_COMME: Partial<Record<Sorte, Combustible>> = { bois: 'bois', vert: 'bois', buche: 'bois', charbon: 'charbon', houille: 'houille' };
/** La forge ne cuit rien : elle rougit le métal que l'on bat. */
export const accepte = (f: Four, s: Sorte): boolean => f.quoi === 'four' && enfourne(s) && f.place > 0;
export const LE: Record<Batisse, string> = { lit: 'le lit', etabli: 'l’établi', coffre: 'le coffre', four: 'le four', forge: 'la forge', laboratoire: 'le laboratoire', armurerie: 'l’armurerie' };
/** Combien de fois plus d'air : la bouche d'un homme, un soufflet. */
export const BOUCHE = 0.35;
/** Le fond de la pièce la moins avancée est encore humide : pousser le feu la ferait éclater. */
export const humide = (f: Four): boolean => f.charge.some((p) => p.etat === 'chauffe' && p.eau > 0.012 * p.masse);
/** Il gagnerait à ce que l'on souffle : ce qu'il contient attend plus de chaleur qu'il n'en a. */
export const veutAir = (f: Four): boolean => f.allume && !humide(f) && (f.quoi === 'forge' ? f.T < 1000 : f.vise > 0 && f.T < f.vise + 40);

export function dire(f: Four): string {
  const minerai = f.charge.some((p) => p.etat === 'chauffe' && CHALEUR[p.s]?.charbon);
  if (f.prets.length) return 'C’est prêt : tu peux le sortir.';
  if (f.combustible < 0.05) return f.quoi === 'forge' ? 'Il lui faut du combustible. Le charbon chauffe bien plus que le bois.' : 'Il lui faut du bois, ou mieux : du charbon.';
  if (!f.allume) return 'Il lui faut une flamme : un feu tout proche, ou deux bois frottés.';
  if (minerai && f.feu.charbon < 0.05) return 'Sans charbon de bois autour de lui, le minerai garde son oxygène.';
  if (humide(f)) return 'L’argile perd son eau. Ne souffle pas encore : elle éclaterait.';
  if (f.quoi === 'forge') return f.T < 900 ? 'Souffle : le métal doit rougir.' : 'Le métal rougit. Prends-le avec un manche, ou seul s’il faut l’épurer.';
  if (!f.charge.length) return 'Il chauffe, et il est vide.';
  return f.T < f.vise ? 'Pas assez chaud encore. Plus d’air, ou un meilleur combustible.' : 'La chaleur travaille. Laisse-lui le temps.';
}
export function fourVu(f: Four): Fiche {
  const n = (x: number) => (Math.round(x / 10) * 10).toLocaleString('fr-FR'), cuit = Math.max(0, ...f.charge.filter((p) => p.etat === 'chauffe').map((p) => p.fait)), l = [{ nom: 'Chaleur', v: f.T / 1350, dit: `${n(f.T)} °C` }];
  if (f.vise) l.push({ nom: 'Il faut', v: f.vise / 1350, dit: `${f.vise.toLocaleString('fr-FR')} °C` });
  l.push({ nom: 'Combustible', v: f.combustible / f.corps.combustible, dit: `${f.combustible.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg` });
  if (f.charge.length) l.push({ nom: 'Cuisson', v: f.prets.length ? 1 : cuit, dit: `${Math.round(100 * (f.prets.length ? 1 : cuit))} %` });
  return { titre: f.quoi === 'four' ? 'Le four' : 'La forge', texte: dire(f), jauges: l };
}
/** Ce que son feu montre : la lueur de sa bouche, sa flamme, sa fumée. */
export function brasier(o: Ouvrage, point: (o: Ouvrage, x: number, y: number, z: number) => [number, number, number]): Brasier | null {
  const f = o.four; if (!f || (!f.allume && f.T < 480)) return null;
  const forge = f.quoi === 'forge', [x, y, z] = forge ? point(o, -0.02, 0.78, 0) : point(o, 0, 0.05, 0.46);
  // Le bois fume, surtout au début ; le charbon presque pas.
  return { x, y, z, haut: forge ? [x, y + 0.1, z] : point(o, 0, 1.02, 0), rouge: f.rouge, puissance: f.puissance, large: forge ? 0.16 : 0, fumee: f.allume ? Math.min(1, 0.12 + (f.feu.bois > 0.05 ? 0.35 + 0.5 * Math.max(0, 1 - f.T / 500) : 0) + f.charge.filter((p) => p.s === 'buche' && p.etat === 'chauffe').length * 0.08) : 0 };
}
/** Vers où, et à combien de pas. */
export function cap(e: number, n: number): string { return `${Math.max(1, Math.round(Math.hypot(e, n)))} m vers ${['l’est', 'le nord-est', 'le nord', 'le nord-ouest', 'l’ouest', 'le sud-ouest', 'le sud', 'le sud-est'][((Math.round(Math.atan2(n, e) / (Math.PI / 4)) % 8) + 8) % 8]}`; }
