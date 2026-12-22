import { avance } from './marche';
import { demiLargeur } from './eaux';
import type { Lieu, Univers } from './univers';

/**
 * Les sens d'un animal (VISION.md §7.1), sans affichage. Il ne sait du monde que ce qui lui parvient :
 *  - la lumière : on voit une chose tant que son image tient dans le plus petit angle que l'œil sépare ; moins la nuit, derrière les arbres, ou si rien ne bouge ;
 *  - le bruit des pas : il porte d'autant plus loin qu'on va vite, et le vent le couvre ;
 *  - l'odeur : le vent la porte, dans un seul sens, et la dilue.
 * La peur n'est pas une distance réglée : c'est le temps qu'il lui reste avant d'être rejointe.
 * L'angle, la portée des pas et de l'odeur sont des ordres de grandeur plausibles, pas des mesures faites sur la gazelle.
 */
export type Sens = 'vue' | 'ouie' | 'odorat';
export interface LoisSens { /** Plus petit angle vu (degrés). */ acuite: number; /** Portée d'un pas (m, pour 1 m/s). */ ouie: number; /** Portée d'une odeur d'homme dans un vent de 1 m/s (m). */ odorat: number; /** Avance qu'elle veut garder (s). */ peur: number }
export const loisSens = (u: Univers): LoisSens => { const v = (c: string) => u.registre.valeur(c); return { acuite: v('acuite'), ouie: v('ouie'), odorat: v('odorat'), peur: v('peur') }; };

/** Ce qui sépare le corps de l'animal de ses sens. */
export interface Air { /** Lumière du moment (0 à 1). */ lumiere: number; /** Part du sol sous les arbres, sous l'herbe. */ arbres: number; herbe?: number; /** Vers l'est, vers le nord (m/s). */ vent: [number, number] }
/** Un corps autour de lui : où il est (m, est et nord), sa vitesse, sa hauteur. */
export interface Autre { e: number; n: number; v: [number, number]; taille: number; /** Une hauteur du sol le cache. */ cache?: boolean; /** Couché dans l'herbe, il s'y cache. */ tapi?: boolean; /** Un chasseur : la vitesse dont elle le sait capable (m/s). */ elan?: number }
export interface Percu { par: Sens[]; loin: number; /** Vers où, comme `Marche.cap`. */ cap: number; /** Vitesse à laquelle il se rapproche (m/s). */ approche: number; vite: number; elan?: number }

const RAD = Math.PI / 180;
/** Ses yeux sont sur les côtés : seul un coin derrière elle lui échappe. */
const DOS = 15 * RAD;
export const capVers = (e: number, n: number): number => Math.atan2(e, -n);
export const ecart = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Jusqu'où elle voit une chose haute de `taille` mètres (m). Un corps immobile se confond avec le décor. */
export function porteeVue(taille: number, bouge: boolean, air: Air, l: LoisSens): number {
  const clair = (taille / Math.tan(Math.min(80, l.acuite) * RAD)) * air.lumiere * (bouge ? 1 : 0.3);
  // Dans une forêt fermée, un tronc arrête le regard à une quarantaine de mètres.
  return 1 / (1 / Math.max(0.01, clair) + air.arbres / 40);
}
/** Jusqu'où elle entend des pas à `vite` m/s (m). */
export const porteeOuie = (vite: number, air: Air, l: LoisSens): number => (l.ouie * vite) / (1 + Math.hypot(...air.vent) / 5);
/** Jusqu'où le vent porte une odeur (m) : un panache s'élargit dans les deux sens, deux fois plus loin il est quatre fois plus dilué. */
export const porteeOdeur = (force: number, vent: number, l: LoisSens): number => (l.odorat * Math.sqrt(force)) / Math.sqrt(Math.max(0.5, vent));
/** L'odeur de ce qui est en (e, n) vient-elle jusqu'à elle ? */
export function sousLeVent(e: number, n: number, [ve, vn]: [number, number]): boolean {
  const [d, v] = [Math.hypot(e, n), Math.hypot(ve, vn)];
  return d < 1 || (v > 0.2 && -(e * ve + n * vn) / (d * v) > Math.cos(20 * RAD));
}

/** Ce qu'elle perçoit d'un autre corps, ou rien. `basse` : la tête dans l'herbe, elle voit moins loin. */
export function percevoir(x: Autre, cap: number, basse: boolean, air: Air, l: LoisSens): Percu | null {
  const loin = Math.hypot(x.e, x.n);
  const vers = capVers(x.e, x.n);
  const vite = Math.hypot(...x.v);
  const par: Sens[] = [];
  // À ras de terre, chaque touffe entre eux cache un peu plus ; dans une herbe serrée, à douze mètres on ne le distingue plus.
  const vue = 1 / (1 / porteeVue(x.taille, vite > 0.3, air, l) + (x.tapi ? (air.herbe ?? 0) / 18 : 0));
  if (!x.cache && Math.abs(ecart(vers, cap)) < Math.PI - DOS && loin < vue * (basse ? 0.3 : 1)) par.push('vue');
  if (vite > 0.1 && loin < porteeOuie(x.tapi ? vite * 0.3 : vite, air, l)) par.push('ouie');
  if (sousLeVent(x.e, x.n, air.vent) && loin < porteeOdeur(1, Math.hypot(...air.vent), l)) par.push('odorat');
  return par.length ? { par, loin, cap: vers, vite, approche: -(x.e * x.v[0] + x.n * x.v[1]) / Math.max(0.3, loin), elan: x.elan } : null;
}

/** Le danger : 1 quand l'autre serait sur elle dans le temps qu'elle veut garder. Ce qui ne s'approche pas n'en est pas un. */
export const danger = (p: Percu, l: LoisSens): number => {
  // D'un chasseur, elle craint l'élan qu'il peut prendre : en moyenne, la moitié de sa pleine course.
  const vite = Math.max(p.approche, (p.elan ?? 0) / 2);
  return vite > 0.2 ? (l.peur * vite) / Math.max(0.3, p.loin) : 0;
};

/** Le sol arrête-t-il le regard, d'un œil à `oeil` mètres du sol vers le haut d'un corps de `taille` mètres, à (e, n) d'ici ? */
export function sousLHorizon(u: Univers, l: Lieu, oeil: number, e: number, n: number, taille: number): boolean {
  const R = u.systeme.de('terre').rayon;
  const de = u.altitude(l) + oeil;
  const a = u.altitude(avance(l, e, n, R)) + taille;
  const pas = Math.min(12, Math.ceil(Math.hypot(e, n) / 4));
  for (let k = 1; k < pas; k++) if (u.altitude(avance(l, (e * k) / pas, (n * k) / pas, R)) > de + ((a - de) * k) / pas) return true;
  return false;
}

/** L'air entre elle et les autres. La Lune et les étoiles laissent un peu de lumière. */
export const airIci = (u: Univers, l: Lieu): Air => ({
  lumiere: Math.min(1, Math.max(0.08, (Math.sin(u.hauteurSoleil(l)) + 0.1) / 0.25)),
  arbres: u.vert(l)?.arbres ?? 0,
  herbe: (u.vert(l)?.herbe ?? 0) * u.paturage.base(l),
  vent: u.vent(l),
});

/** L'eau vers laquelle elle va, et comment elle le sait. */
export interface Eau { cap: number; loin: number; par: 'vue' | 'odorat' | 'souvenir' | 'pente' }
/** L'eau douce la plus proche, que quelqu'un la perçoive ou non : distance (m), vers l'est et le nord, largeur. */
export function eauDouce(u: Univers, l: Lieu): { e: number; n: number; large: number } | null {
  let r: { e: number; n: number; large: number } | null = null;
  const x = u.riviere(l);
  if (x) r = { e: x.e, n: x.n, large: 2 * demiLargeur(x.debit) };
  // Un lac : on tâte autour d'elle, de plus en plus loin.
  if (u.eaux) for (const d of [60, 200, 600, 1500, 3000]) {
    if (r && Math.hypot(r.e, r.n) < d) break;
    for (let k = 0; k < 16; k++) {
      const [e, n] = [d * Math.sin((k * Math.PI) / 8), d * Math.cos((k * Math.PI) / 8)];
      const q = avance(l, e, n, u.systeme.de('terre').rayon);
      if (u.eaux.lacA(q.latitude, q.longitude) >= 0 && u.niveauEau(q) > u.altitude(q) && !u.gelee(q)) return { e, n, large: 200 };
    }
  }
  return r;
}
/** Où chercher à boire : l'eau qu'elle voit ou qu'elle sent, sinon celle dont elle se souvient, sinon plus bas : l'eau descend, elle aussi. */
export function chercherEau(u: Univers, l: Lieu, souvenir: Lieu | null, air: Air, s: LoisSens): Eau | null {
  const x = eauDouce(u, l);
  if (x) {
    const loin = Math.hypot(x.e, x.n);
    const cap = capVers(x.e, x.n);
    // L'eau est à plat : vue de la hauteur de ses yeux, elle paraît d'autant plus mince qu'elle est loin.
    const mince = Math.sqrt((x.large * 0.9) / Math.tan(Math.min(80, s.acuite) * RAD)) * air.lumiere;
    if (loin < Math.max(3, mince)) return { cap, loin, par: 'vue' };
    // Une rive mouillée sent bien plus fort qu'un homme : sur toute sa longueur.
    if (sousLeVent(x.e, x.n, air.vent) && loin < porteeOdeur(100, Math.hypot(...air.vent), s)) return { cap, loin, par: 'odorat' };
  }
  const R = u.systeme.de('terre').rayon;
  if (souvenir) {
    const [e, n] = [(souvenir.longitude - l.longitude) * Math.cos(l.latitude) * R, (souvenir.latitude - l.latitude) * R];
    const loin = Math.hypot(e, n);
    if (loin > 5 && loin < 2e4) return { cap: capVers(e, n), loin, par: 'souvenir' };
  }
  let [bas, cap] = [u.altitude(l) - 0.3, NaN];
  for (let k = 0; k < 16; k++) {
    const [e, n] = [Math.sin((k * Math.PI) / 8), Math.cos((k * Math.PI) / 8)];
    const h = u.altitude(avance(l, 150 * e, 150 * n, R));
    if (h < bas) [bas, cap] = [h, capVers(e, n)];
  }
  return Number.isNaN(cap) ? null : { cap, loin: Infinity, par: 'pente' };
}
