import type { Dessin } from './arme';
import { PLANS, type Batisse } from './atelier';
import { estMetal, modeler, outilMetal, type Forgeable } from './metal';
import { ARC, COUTEAU, FLECHE, HACHE, LANCE, PIOCHE, type Metal, type Objet } from './objets';
import { MATIERES, type Sorte } from './sac';
import { ARMES, armeAFeu, CHARGE, type NomArme } from './tir';

/**
 * Fabriquer (VISION §7 bis, survie, étape 3). Aucun affichage ici, et aucune recette : on approche deux ou trois choses, leurs propriétés disent ce qui arrive.
 * Ce qui est dur casse ce qui l'est autant ; ce qui tranche taille le bois ; ce qui est long, fin et souple se tord en lien ; un lien solide tient une pierre sur un manche.
 */
export interface Nature {
  /** Dureté, de 0 (molle) à 1 (la pierre la plus dure). Le bois est vers 0,2. */
  dur: number;
  /** Ce qu'il tranche, de 0 à 1. */
  tranche: number;
  /** Longueur (m). */
  long: number;
  /** Il plie et revient (0 à 1). */
  souple: number;
  /** Ce que tient un lien fait de lui (N) ; 0 : on ne peut rien nouer avec. */
  lie: number;
  /** Déjà taillé en manche, droit et lisse. */
  droit?: boolean;
  /** Assez épais pour porter, ou pour être fendu. */
  gros?: boolean;
  /** Plat : il ferme et il porte. */
  plat?: boolean;
}
export const NATURES: Record<Sorte, Nature> = {
  bois: { dur: 0.2, tranche: 0, long: 1.1, souple: 0.15, lie: 0 },
  vert: { dur: 0.16, tranche: 0, long: 1.5, souple: 0.9, lie: 0 },
  buche: { dur: 0.22, tranche: 0, long: 0.5, souple: 0, lie: 0, gros: true },
  baton: { dur: 0.2, tranche: 0, long: 1.4, souple: 0.15, lie: 0, droit: true },
  pierre: { dur: 0.75, tranche: 0, long: 0.12, souple: 0, lie: 0 },
  eclat: { dur: 0.75, tranche: 1, long: 0.09, souple: 0, lie: 0 },
  taillant: { dur: 0.75, tranche: 0.8, long: 0.14, souple: 0, lie: 0 },
  fibre: { dur: 0, tranche: 0, long: 0.5, souple: 1, lie: 25 },
  corde: { dur: 0, tranche: 0, long: 1.6, souple: 1, lie: 600 },
  viande: { dur: 0.01, tranche: 0, long: 0.15, souple: 0.5, lie: 0 },
  cuite: { dur: 0.02, tranche: 0, long: 0.15, souple: 0.2, lie: 0 },
  // Large, souple et solide : il ne lui manque que d'être étroite pour lier.
  peau: { dur: 0.05, tranche: 0, long: 1, souple: 0.95, lie: 0 },
  fruit: { dur: 0.02, tranche: 0, long: 0.07, souple: 0, lie: 0 },
  planche: { dur: 0.2, tranche: 0, long: 0.5, souple: 0.05, lie: 0, plat: true },
  // Lisse, son fil ne s'écaille plus : la même pierre tranche mieux et dure plus.
  polie: { dur: 0.8, tranche: 0.95, long: 0.14, souple: 0, lie: 0 },
  terre: { dur: 0.03, tranche: 0, long: 0.1, souple: 0, lie: 0 },
  sable: { dur: 0.02, tranche: 0, long: 0.1, souple: 0, lie: 0 },
  argile: { dur: 0.04, tranche: 0, long: 0.1, souple: 0.6, lie: 0 },
  // Un minerai est cassant : il ne donne pas de lames. Sa dureté est dans `sousSol.ts`, pour le pic.
  malachite: { dur: 0.45, tranche: 0, long: 0.12, souple: 0, lie: 0 }, cassiterite: { dur: 0.5, tranche: 0, long: 0.1, souple: 0, lie: 0 }, hematite: { dur: 0.5, tranche: 0, long: 0.1, souple: 0, lie: 0 }, houille: { dur: 0.09, tranche: 0, long: 0.1, souple: 0, lie: 0 }, quartz: { dur: 0.5, tranche: 0, long: 0.1, souple: 0, lie: 0 },
  charbon: { dur: 0.08, tranche: 0, long: 0.2, souple: 0, lie: 0 }, crue: { dur: 0.05, tranche: 0, long: 0.22, souple: 0, lie: 0 }, brique: { dur: 0.45, tranche: 0, long: 0.22, souple: 0, lie: 0 }, potcru: { dur: 0.05, tranche: 0, long: 0.2, souple: 0, lie: 0 }, pot: { dur: 0.42, tranche: 0, long: 0.2, souple: 0, lie: 0 }, plein: { dur: 0.42, tranche: 0, long: 0.2, souple: 0, lie: 0 },
  // Les métaux : leur dureté vient de `metal.ts`. En lingot, rien ne tranche encore.
  cuivre: { dur: 0.45, tranche: 0, long: 0.09, souple: 0, lie: 0 }, etain: { dur: 0.09, tranche: 0, long: 0.04, souple: 0, lie: 0 }, bronze: { dur: 0.5, tranche: 0, long: 0.09, souple: 0, lie: 0 }, loupe: { dur: 0.5, tranche: 0, long: 0.13, souple: 0, lie: 0 }, fer: { dur: 0.5, tranche: 0, long: 0.09, souple: 0, lie: 0 }, or: { dur: 0.09, tranche: 0, long: 0.01, souple: 0, lie: 0 },
  soufflet: { dur: 0.05, tranche: 0, long: 0.6, souple: 0.4, lie: 0 },
  cendre: { dur: 0.01, tranche: 0, long: 0.05, souple: 0, lie: 0 }, sel: { dur: 0.1, tranche: 0, long: 0.03, souple: 0, lie: 0 }, mer: { dur: 0.42, tranche: 0, long: 0.2, souple: 0, lie: 0 }, acier: { dur: 0.5, tranche: 0, long: 0.09, souple: 0, lie: 0 },
  orage: { dur: 0.42, tranche: 0, long: 0.1, souple: 0, lie: 0 }, balle: { dur: 0.45, tranche: 0, long: 0.03, souple: 0, lie: 0 },
  // Il raie presque tout, mais ne supporte aucun choc.
  verre: { dur: 0.48, tranche: 0, long: 0.12, souple: 0, lie: 0 },
};
export type Outil = 'couteau' | 'pioche' | 'lance' | 'hache' | 'arc' | 'fleche' | 'charge' | NomArme;
export type Travail = 'tailler' | 'nouer' | 'frotter' | 'petrir' | 'forger';
export interface Resultat {
  nom: string;
  /** Ce que ça use, et ce que ça donne : des matières pour le sac, un objet, ou du feu. */
  prend: Partial<Record<Sorte, number>>;
  donne: Partial<Record<Sorte, number>>;
  outil?: Outil; /** Dessiné à l'armurerie. */ dessin?: Dessin; feu?: boolean; /** Le métal que l'on bat. */ metal?: Metal | 'loupe';
  /** Un chantier à ouvrir : ses pièces se posent ensuite une à une. */
  batisse?: Batisse;
  /** Ce que tiennent la gauche et la droite, quand cela ne se devine pas. */
  mains?: [Sorte | null, Sorte | null];
  /** Le geste des mains. */
  geste: Travail;
  pourquoi: string;
}
const bois = (n: Nature): boolean => n.dur > 0.1 && n.dur < 0.4 && n.long > 0.4;
/** Un lien doit retenir la pierre quand elle frappe : trois cents newtons pour un kilo lancé à bout de bras, bien moins pour un petit éclat sur un trait léger. */
const FORT = 300;
/** Où l'on travaille : un établi à portée de main, et de quoi fendre (une lame lourde, tenue ou rangée). */
export interface Cadre { etabli: boolean; fend: boolean; /** La chaleur de la forge sous ses mains (°C) ; absente : pas de forge ici. */ forge?: number }
const NULLE_PART: Cadre = { etabli: false, fend: false };
const lourde = (s: Sorte): boolean => NATURES[s].tranche > 0.5 && MATIERES[s].masse > 0.3;
const FENDRE = (b: Sorte, l: Sorte | null): Resultat => ({ nom: 'fendre des planches', prend: { [b]: 1 }, donne: { planche: 2 }, geste: 'tailler', mains: [b, l], pourquoi: 'Le bois se fend dans le sens de ses fibres, et l’établi l’empêche de fuir sous le coup.' });

/** Tout ce que ces choses peuvent devenir : souvent une seule, plusieurs quand c'est la main qui donne la forme. */
export function choix(sortes: readonly Sorte[], nombre: (s: Sorte) => number, ou: Cadre = NULLE_PART): Resultat[] | string | null {
  const m = modeler(sortes, nombre, ou); if (m) return m;
  const r = assembler(sortes, nombre, ou); return r && typeof r === 'object' ? [r] : r;
}
/** Approcher ces choses : ce que cela donne ; `null` si rien ne se passe ; un texte s'il manque peu. Deux morceaux de la même matière : une seule sorte, `nombre` au moins 2. */
export function assembler(sortes: readonly Sorte[], nombre: (s: Sorte) => number, ou: Cadre = NULLE_PART): Resultat | string | null {
  const s = [...new Set(sortes)], N = (x: Sorte) => NATURES[x];
  if (!s.length || s.some((x) => nombre(x) < 1)) return null;
  if (s.length === 1) {
    const [a] = s, n = N(a);
    if (n.gros) return !ou.etabli ? null : ou.fend ? FENDRE(a, null) : 'Il faut une lame lourde pour la fendre.';
    if (nombre(a) < 2) return null;
    if (n.dur > 0.5 && !n.tranche) return { nom: 'tailler la pierre', prend: { [a]: 2 }, donne: { eclat: 2, taillant: 1 }, geste: 'tailler', pourquoi: 'Frappée au bord, la pierre se fend en lames. Ce qui reste est lourd, et tranche aussi.' };
    if (n.lie > 0 && n.lie < FORT) return { nom: 'tordre une corde', prend: { [a]: 2 }, donne: { corde: 1 }, geste: 'nouer', pourquoi: 'Tordues ensemble, elles se serrent : chacune retient les autres.' };
    if (bois(n) && n.souple < 0.5 && n.long > 0.9) return { nom: 'faire du feu', prend: { [a]: 2 }, donne: {}, feu: true, geste: 'frotter', pourquoi: 'Frotter chauffe. À trois cent quarante degrés, la poussière de bois rougit.' };
    return null;
  }
  // Ce que seul un établi permet : tenir la pièce pendant que l'on frappe ou que l'on frotte.
  const gros = s.find((x) => N(x).gros), plat = s.find((x) => N(x).plat);
  if (s.length === 2 && gros) { const l = s.find((x) => x !== gros)!; if (N(l).tranche > 0.5) return !lourde(l) ? 'Trop légère : il faut une lame lourde pour fendre.' : ou.etabli ? FENDRE(gros, l) : 'Elle roule sous le coup : il faut un établi pour la tenir.'; }
  if (s.length === 2 && s.includes('taillant') && s.some((x) => N(x).dur > 0.5 && !N(x).tranche)) return ou.etabli ? { nom: 'polir la pierre', prend: { taillant: 1 }, donne: { polie: 1 }, geste: 'tailler', mains: ['taillant', 'pierre'], pourquoi: 'Frottée contre plus rugueux qu’elle, elle perd ses éclats : son fil dure plus longtemps.' } : 'Bien calée sur un établi, elle pourrait se polir.';
  // Le four : des pierres pour les murs, de l'argile pour les joindre. La forge : des briques, et un soufflet qui ne quitte plus le feu.
  const bati = (b: Batisse): Resultat => ({ nom: PLANS[b].nom, prend: {}, donne: {}, batisse: b, geste: 'nouer', pourquoi: PLANS[b].permet });
  if (s.includes('argile') && s.includes('pierre') && s.length === 2) return bati('four');
  // Une paillasse et du verre ; une table, et de quoi aiguiser.
  if (s.length === 2 && s.includes('planche') && s.includes('verre')) return bati('laboratoire');
  if (s.length === 2 && s.includes('planche') && s.includes('polie')) return bati('armurerie');
  if (s.includes('brique') && s.includes('soufflet')) return s.every((x) => PLANS.forge.besoin.some(([q]) => q === x)) ? bati('forge') : null;
  if (s.length === 3 && s.includes('peau') && s.includes('planche') && s.includes('corde')) return ou.etabli ? { nom: 'un soufflet', prend: { peau: 1, planche: 1, corde: 1 }, donne: { soufflet: 1 }, geste: 'nouer', mains: ['planche', 'peau'], pourquoi: 'La peau s’ouvre et se ferme entre deux planches : elle pousse dix fois plus d’air que ta bouche.' } : 'Il faut un établi pour serrer la peau sur le bois.';
  // La pierre d'orage : inventée, connue par sa seule énergie. Serrée dans du métal, ou en paquet dans un lien.
  if (s.length === 2 && s.includes('orage')) {
    const b = s.find((x) => x !== 'orage')!;
    if (estMetal(b)) return { nom: 'des balles', prend: { orage: 1, [b]: 1 }, donne: { balle: 24 }, geste: 'tailler', mains: ['orage', 'pierre'], pourquoi: 'Un grain d’orage derrière un grain de métal : frappé, l’un pousse l’autre.' };
    if (N(b).lie > 0) return N(b).lie < FORT ? 'Des fibres seules lâcheraient : il faut une corde.' : nombre('orage') < 3 ? 'Il faut trois pierres d’orage.' : { nom: 'une charge d’orage', prend: { orage: 3, [b]: 1 }, donne: {}, outil: 'charge', geste: 'nouer', mains: ['orage', b], pourquoi: 'Tout son orage sort d’un coup. Lance-la, et ne reste pas là.' };
  }
  const lame = s.find((x) => N(x).tranche > 0.5), lien = s.filter((x) => N(x).lie > 0).sort((a, b) => N(b).lie - N(a).lie)[0];
  const manche = s.find((x) => N(x).droit), brut = s.find((x) => bois(N(x)) && !N(x).droit && N(x).long > 0.9);
  const nappe = s.find((x) => N(x).lie === 0 && N(x).souple > 0.8 && N(x).long > 0.6 && !bois(N(x)));
  if (lame && nappe && s.length === 2) return { nom: 'découper des lanières', prend: { [nappe]: 1 }, donne: { corde: 3 }, geste: 'tailler', pourquoi: 'Étroite et longue, la peau devient un lien plus solide que l’herbe tordue.' };
  // Bâtir : des pieds, de quoi les tenir, et ce qui porte ou qui ferme.
  if (lien && ((s.length === 3 && gros && manche) || (s.length === 2 && plat))) {
    if (N(lien).lie < FORT) return 'Des fibres seules lâcheraient : il faut une corde.';
    const b: Batisse = plat ? 'coffre' : 'etabli';
    return { nom: PLANS[b].nom, prend: {}, donne: {}, batisse: b, geste: 'nouer', pourquoi: PLANS[b].permet };
  }
  // Des bâtons, un lien qui tient, et une brassée de brins trop faibles pour lier : ils font un matelas.
  if (s.length === 3 && manche && lien && N(lien).lie >= FORT && s.some((x) => N(x).lie > 0 && N(x).lie < FORT)) return bati('lit');
  // Une pierre entière au bout d'un manche : elle ne tranche pas, elle enfonce.
  const masse = s.find((x) => N(x).dur > 0.5 && !N(x).tranche);
  if (masse && manche && lien && s.length === 3) return N(lien).lie < FORT ? 'Il faut un lien solide : elle frappera le sol à toute volée.' : { nom: 'une pioche', prend: { [masse]: 1, [manche]: 1, [lien]: 1 }, donne: {}, outil: 'pioche', geste: 'nouer', pourquoi: 'Tout le poids finit sur un coin de pierre : la terre s’ouvre.' };
  if (s.length !== [lame, lien, manche, brut].filter(Boolean).length) return null;
  if (lame && brut && s.length === 2) return { nom: 'tailler un bâton', prend: { [brut]: 1 }, donne: { baton: 1 }, geste: 'tailler', pourquoi: 'La pierre est plus dure que le bois : elle le coupe.' };
  if (lame && manche && !brut) {
    if (!lien) return 'Il faut un lien pour que la pierre tienne sur le bois.';
    const lourd = MATIERES[lame].masse > 0.3;
    if (N(lien).lie >= FORT) return lourd
      ? { nom: 'une hache', prend: { [lame]: 1, [manche]: 1, [lien]: 1 }, donne: {}, outil: 'hache', geste: 'nouer', pourquoi: 'Au bout d’un manche, une pierre lourde frappe bien plus fort.' }
      : { nom: 'une lance', prend: { [lame]: 1, [manche]: 1, [lien]: 1 }, donne: {}, outil: 'lance', geste: 'nouer', pourquoi: 'La corde tient la lame au bout du bois : elle pique de loin.' };
    if (lourd) return 'Des fibres seules lâcheraient : il faut une corde.';
    return { nom: 'des flèches', prend: { [lame]: 1, [manche]: 1, [lien]: 1 }, donne: {}, outil: 'fleche', geste: 'nouer', pourquoi: 'Le bâton fendu fait des traits légers : un brin suffit à y tenir la pointe.' };
  }
  if (lame && lien && s.length === 2) {
    if (N(lien).lie < FORT) return 'Des fibres seules lâcheraient : il faut une corde.';
    return MATIERES[lame].masse > 0.3 ? 'Trop lourde pour la main : il lui faut un manche.' : { nom: 'un couteau', prend: { [lame]: 1, [lien]: 1 }, donne: {}, outil: 'couteau', geste: 'nouer', pourquoi: 'Enroulée de corde, la lame ne coupe plus que d’un côté.' };
  }
  const tige = brut ?? manche;
  if (tige && lien && s.length === 2) {
    if (N(tige).souple < 0.5) return 'Ce bois est mort : plié, il casserait. Il faut une branche verte.';
    return N(lien).lie < FORT ? 'Des fibres seules lâcheraient : il faut une corde.' : { nom: 'un arc', prend: { [tige]: 1, [lien]: 1 }, donne: {}, outil: 'arc', geste: 'nouer', pourquoi: 'Le bois vert plie et revient : la corde rend d’un coup l’effort du bras.' };
  }
  return null;
}
/** Une pierre trop tendre s'émiette : un seul éclat, et rien de lourd qui tranche. */
export const TENDRE = 0.4;
export function tailles(q: number): Partial<Record<Sorte, number>> { return q < TENDRE ? { eclat: 1 } : { eclat: 2, taillant: 1 }; }

const MODELES: Record<Exclude<Outil, NomArme>, Objet> = { charge: CHARGE, couteau: COUTEAU, lance: LANCE, hache: HACHE, pioche: PIOCHE, arc: ARC, fleche: FLECHE };
/** L'objet fait d'une pierre de cette dureté (0 à 1) : son tranchant et ce qu'il endure viennent d'elle. */
export function outil(o: Outil, q: number, { cale = false, polie = false, metal }: { cale?: boolean; polie?: boolean; metal?: Metal | 'loupe' } = {}): Objet {
  if (o in ARMES) return armeAFeu(o as NomArme, metal && metal !== 'loupe' ? metal : 'fer');
  if (metal && metal !== 'loupe') return outilMetal(o as Forgeable, metal);
  const m = MODELES[o as Exclude<Outil, NomArme>];
  if (o === 'charge') return m;
  if (o === 'arc') return cale ? { ...m, ressort: m.ressort * 1.2 } : m;
  const k = Math.min(1, Math.max(0, q));
  return { ...m, tranchant: Math.min(1, m.tranchant * (0.6 + 0.4 * k) * (polie ? 1.1 : 1)), pointe: m.pointe * (0.7 + 0.3 * k), tient: (m.tient ?? 40) * (0.25 + k) * (cale ? 1.5 : 1) * (polie ? 1.6 : 1) };
}
/** Affûter : on use la lame autour de sa brèche. Le fil revient, mais il reste moins de pierre. */
export function affuter(o: Objet, usure: number): { o: Objet; usure: number } { return { o: { ...o, tient: (o.tient ?? 40) * 0.85 }, usure: usure * 0.3 }; }
export const AFFUTABLE = 0.12;
/** Tout ce que ce sac permet maintenant, ou seulement avec `avec` : ce que l'on propose, sans rien promettre de plus. */
export function idees(sortes: readonly Sorte[], nombre: (s: Sorte) => number, ou: Cadre, avec: Sorte | null = null): { de: Sorte[]; r: Resultat }[] {
  const l: { de: Sorte[]; r: Resultat }[] = [], vu = new Set<string>(), essayer = (...de: Sorte[]) => {
    if (avec && !de.includes(avec)) return;
    const c = choix(de, nombre, ou); if (Array.isArray(c)) for (const r of c) if (!vu.has(r.nom)) { vu.add(r.nom); l.push({ de, r }); }
  };
  sortes.forEach((a, i) => { essayer(a); sortes.slice(i + 1).forEach((b, j) => { essayer(a, b); sortes.slice(i + j + 2).forEach((c) => essayer(a, b, c)); }); });
  return l;
}
/** Ce qu'un choc use d'un objet (part de sa vie) : la pierre sur la pierre s'ébrèche, dans la chair presque pas. */
export function user(o: Objet, contre: 'terre' | 'bois' | 'paille' | 'pierre' | 'corps', energie: number): number {
  if (!o.tient) return 0;
  return ({ terre: 1.2, bois: 1, paille: 0.1, pierre: 6, corps: 0.4 }[contre] * Math.min(2.5, energie / 60)) / o.tient;
}
/** Coups pour abattre un arbre de ce rayon (m) : le bois à trancher croît comme sa section. */
export const coupsPour = (r: number, o: Objet): number => Math.ceil((3 + 350 * r * r) / Math.max(0.2, o.tranchant * (o.fend ?? 1)));
/** Un arbre à terre : ses bûches (quatre kilos) et ses branches encore vertes. Au-delà de six, on laisse le reste au sol. */
export const debiter = (r: number, h: number): { buche: number; vert: number } => ({ buche: Math.min(6, Math.floor((Math.PI * r * r * h * 0.5 * 600) / 4)), vert: Math.min(3, 1 + Math.floor(h / 5)) });
