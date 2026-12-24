import type { Cadre, Resultat } from './fabrique';
import { COUTEAU, HACHE, LANCE, PIOCHE, type Metal, type Objet } from './objets';
import type { Sorte } from './sac';
import { ARMES, NOMS_ARMES, type NomArme } from './tir';

/**
 * La terre que l'on modèle et le métal que l'on bat (VISION §7 quater, étape 4). Aucun affichage ici.
 * Ici, les mêmes matières permettent plusieurs formes : c'est la main qui choisit. On rend donc toutes celles qui sont possibles.
 */
interface NatureMetal { de: string; /** Il se laisse battre à partir de là (°C). */ mou: number; /** Dureté, comme celle des pierres (0 à 1), et ce que son fil tranche. */ dur: number; fil: number; /** Combien il endure, à côté d'une pierre dure. */ tient: number; dit: string }
/** Une pierre est plus dure que le cuivre, mais elle s'ébrèche ; le métal plie, et garde sa forme. */
export const METAUX: Record<Metal, NatureMetal> = {
  cuivre: { de: 'de cuivre', mou: 500, dur: 0.6, fil: 0.9, tient: 1.8, dit: 'Il plie au lieu de casser. Mais il s’émousse.' },
  bronze: { de: 'de bronze', mou: 650, dur: 0.78, fil: 1, tient: 3.6, dit: 'Plus dur que le cuivre, il garde son fil.' },
  fer: { de: 'de fer', mou: 900, dur: 0.95, fil: 1.05, tient: 7, dit: 'Il entre dans la roche, et ne s’y brise pas.' },
  acier: { de: 'd’acier', mou: 900, dur: 0.97, fil: 1.1, tient: 11, dit: 'Un peu de charbon entre ses atomes : il plie, et il revient.' },
};
export const estMetal = (s: Sorte): s is Metal => s in METAUX;
const MODELES = { couteau: COUTEAU, lance: LANCE, hache: HACHE, pioche: PIOCHE } as const;
export type Forgeable = keyof typeof MODELES;
/** Ce qu'il faut de métal, et de quoi le tenir. Une tête de métal est percée : le manche y entre, sans corde. */
const FORMES: Record<Forgeable, { lingots: number; avec: Sorte; masse: number }> = { couteau: { lingots: 1, avec: 'corde', masse: 0.45 }, lance: { lingots: 1, avec: 'baton', masse: 0.85 }, hache: { lingots: 2, avec: 'baton', masse: 1.35 }, pioche: { lingots: 2, avec: 'baton', masse: 1.4 } };

/** Une arme à feu : du métal pour le canon, une planche pour la crosse, une pierre d'orage pour la mettre à feu. */
const LINGOTS: Record<NomArme, number> = { pistolet: 2, fusil: 4, mitraillette: 4, tromblon: 3 };

export function outilMetal(q: Forgeable, m: Metal): Objet {
  const o = MODELES[q], n = METAUX[m];
  return { ...o, nom: `${o.nom} ${n.de}`, matiere: m, dur: n.dur, masse: FORMES[q].masse, tranchant: Math.min(1, o.tranchant * n.fil), pointe: o.pointe ? Math.min(1, Math.max(o.pointe, 0.9 * n.fil)) : 0, tient: (o.tient ?? 40) * n.tient };
}
const chaud = (ou: Cadre, m: number): boolean => (ou.forge ?? -1) >= m, degres = (t: number) => `${t.toLocaleString('fr-FR')} degrés`;

/** Toutes les formes possibles ; un texte s'il manque peu ; `null` : ces matières ne se travaillent pas ainsi. */
export function modeler(sortes: readonly Sorte[], nombre: (s: Sorte) => number, ou: Cadre): Resultat[] | string | null {
  const s = [...new Set(sortes)]; if (!s.length || s.some((x) => nombre(x) < 1)) return null;
  if (s.length === 1 && s[0] === 'argile') return [
    { nom: 'une brique crue', prend: { argile: 1 }, donne: { crue: 1 }, geste: 'petrir', mains: ['argile', null], pourquoi: 'L’argile garde la forme qu’on lui donne. Il reste à la cuire.' },
    { nom: 'un pot cru', prend: { argile: 1 }, donne: { potcru: 1 }, geste: 'petrir', mains: ['argile', null], pourquoi: 'Cru, l’eau le déferait. Cuit, il la garde.' },
  ];
  const m = s.find((x) => estMetal(x) || x === 'loupe'); if (!m) return null;
  const feu = s.length === 3 && estMetal(m) && s.includes('orage') && s.includes('planche');
  if (ou.forge === undefined) return feu ? 'Il faut une forge : un canon se bat rouge.' : s.length > 2 || (s.length === 2 && !s.includes('baton') && !s.includes('corde')) ? null : 'Il faut une forge : un feu, un soufflet, une enclume.';
  if (m === 'loupe') return s.length > 1 ? null : chaud(ou, 1000) ? [{ nom: 'un lingot de fer', prend: { loupe: 1 }, donne: { fer: 1 }, geste: 'forger', mains: [null, 'pierre'], metal: 'loupe', pourquoi: 'Battue rouge, l’éponge crache ses scories et se soude à elle-même.' }] : `La forge est trop froide : il lui faut ${degres(1000)}.`;
  if (feu && estMetal(m)) {
    const n = METAUX[m]; if (!chaud(ou, n.mou)) return `La forge est trop froide : il lui faut ${degres(n.mou)}.`;
    const l = NOMS_ARMES.filter((q) => nombre(m) >= LINGOTS[q]); if (!l.length) return 'Il faut deux lingots.';
    return l.map((q) => ({ nom: `${ARMES[q].nom.startsWith('la') ? 'une' : 'un'} ${q} ${n.de}`, prend: { [m]: LINGOTS[q], planche: 1, orage: 1 }, donne: {}, outil: q, metal: m, geste: 'forger' as const, mains: [null, 'pierre'] as [Sorte | null, Sorte | null], pourquoi: m === 'cuivre' || m === 'bronze' ? 'Ce métal est mou : tire peu, ou le canon éclatera.' : 'Il lui faut des balles.' }));
  }
  if (!estMetal(m) || s.length !== 2) return null;
  const n = METAUX[m], l = (Object.keys(FORMES) as Forgeable[]).filter((q) => s.includes(FORMES[q].avec)); if (!l.length) return null;
  if (!chaud(ou, n.mou)) return `La forge est trop froide : il lui faut ${degres(n.mou)}.`;
  const peut = l.filter((q) => nombre(m) >= FORMES[q].lingots); if (!peut.length) return 'Il faut deux lingots.';
  return peut.map((q) => ({ nom: `${/^(la) /.test(MODELES[q].nom) ? 'une' : 'un'} ${q} ${n.de}`, prend: { [m]: FORMES[q].lingots, [FORMES[q].avec]: 1 }, donne: {}, outil: q, metal: m, geste: 'forger' as const, mains: [null, 'pierre'] as [Sorte | null, Sorte | null], pourquoi: n.dit }));
}
