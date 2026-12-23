import { NATURES } from './fabrique';
import { ARC, BATON, COUTEAU, FLECHE, HACHE, LANCE, PIERRE, PIOCHE, type Objet } from './objets';
import { MATIERES, type Sorte } from './sac';

/** La fiche d'une chose : à quoi elle sert, et ses propriétés en jauges. Les jauges viennent des mêmes nombres que les lois, jamais d'un texte. Aucun affichage ici. */
export interface Jauge { nom: string; /** De 0 à 1. */ v: number; dit?: string }
export interface Fiche { titre: string; texte: string; jauges: Jauge[] }
const fr = (x: number, d = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: d }), borne = (x: number) => Math.min(1, Math.max(0, x));
export const poids = (kg: number): string => (kg < 1 ? `${fr(kg * 1000, 0)} g` : `${fr(kg)} kg`);
const SERT: Record<Sorte, string> = {
  bois: 'Sèche, elle brûle bien. Frottée contre une autre, elle allume un feu.', vert: 'Elle plie et revient : c’est le bois d’un arc.', buche: 'Lourde et pleine. Elle porte, brûle longtemps, et se fend en planches.',
  baton: 'Droit et lisse : un manche, un pied, ou une arme.', pierre: 'Frappée contre une autre, elle donne des lames.', eclat: 'Fin et tranchant : il coupe la peau et le bois tendre.', taillant: 'Lourde, elle fend. Il lui faut un manche.',
  fibre: 'Elle prend feu d’une braise, arrête le sang, et se tord en corde.', corde: 'Elle tient une pierre sur un manche, et un pied sous un plateau.', fruit: 'De l’eau et un peu de sucre.',
  viande: 'Crue, elle nourrit mal. Le feu la rend meilleure.', cuite: 'Ton corps en tire presque tout.', peau: 'Large, souple et solide. Une lame y découpe des liens.',
  planche: 'Plate, elle ferme et elle porte.', polie: 'Son fil lisse ne s’écaille plus.',
  terre: 'Posée, elle fait un tas, un talus, un remblai.', sable: 'Sec, il coule : rien ne tient ses grains.', argile: 'Mouillée, elle garde la forme qu’on lui donne.',
};
const maj = (s: string) => s[0].toUpperCase() + s.slice(1);
export function fiche(s: Sorte): Fiche {
  const m = MATIERES[s], n = NATURES[s], jauges: Jauge[] = [];
  if (m.mange) jauges.push({ nom: 'Énergie', v: borne(m.mange.energie / 2.6e6), dit: `${fr(m.mange.energie / 1e6)} MJ` }, { nom: 'Eau', v: borne(m.mange.eau / 0.3), dit: `${fr(m.mange.eau * 100, 0)} cl` });
  else {
    if (n.dur > 0.06) jauges.push({ nom: 'Dureté', v: n.dur });
    if (n.tranche) jauges.push({ nom: 'Tranchant', v: n.tranche });
    if (n.souple > 0.3) jauges.push({ nom: 'Souplesse', v: n.souple });
    if (n.lie) jauges.push({ nom: 'Solidité', v: borne(n.lie / 700), dit: `tient ${fr(n.lie / 9.81, 0)} kg` });
  }
  jauges.push({ nom: 'Poids', v: borne(m.masse / 4), dit: poids(m.masse) });
  if (m.brule && jauges.length < 4) jauges.push({ nom: 'Sec', v: 1 - m.brule.eau });
  return { titre: maj(m.nom.replace(/^une? /, '')), texte: SERT[s], jauges };
}
const EMPLOI: Record<string, string> = {
  [COUTEAU.nom]: 'Il pique de près, coupe et dépèce.', [LANCE.nom]: 'Elle pique de loin, et se lance.', [HACHE.nom]: 'Son poids au bout du manche abat les arbres et fend les bûches.', [ARC.nom]: 'Il rend d’un coup l’effort du bras.',
  [BATON.nom]: 'Il frappe, et tient à distance.', [FLECHE.nom]: 'Légère, elle va loin.', [PIERRE.nom]: 'Elle se lance.', [PIOCHE.nom]: 'Elle ouvre la terre. Contre la roche, elle s’use vite.',
};
/** `usure` : ce qu'il a déjà perdu de sa vie (0 à 1). */
export function ficheObjet(o: Objet, usure: number): Fiche {
  const jauges: Jauge[] = [];
  if (o.tient) jauges.push({ nom: 'État', v: borne(1 - usure) }, { nom: 'Résistance', v: borne(o.tient / 320) });
  if (o.ressort) jauges.push({ nom: 'Puissance', v: borne(o.ressort / 60) });
  if (o.tranchant > 0.05) jauges.push({ nom: 'Tranchant', v: borne(o.tranchant) });
  if (o.pointe > 0.6 && o.tranchant < 0.5) jauges.push({ nom: 'Pointe', v: borne(o.pointe) });
  if (jauges.length < 4) jauges.push({ nom: 'Longueur', v: borne(o.longueur / 2.2), dit: `${fr(o.longueur)} m` });
  jauges.push({ nom: 'Poids', v: borne(o.masse / 4), dit: poids(o.masse) });
  return { titre: maj(o.nom.replace(/^(l['’]|la |le |une? )/, '')), texte: EMPLOI[o.nom] ?? '', jauges };
}
