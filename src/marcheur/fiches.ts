import { NATURES } from './fabrique';
import { ARC, BATON, COUTEAU, FLECHE, HACHE, LANCE, PIERRE, PIOCHE, type Objet } from './objets';
import { METAUX } from './metal';
import { juger, jugerArc } from './arme';
import { MATIERES, type Sorte } from './sac';
import { fatigue } from './tir';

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
  planche: 'Plate, elle ferme et elle porte.', polie: 'Son fil lisse ne s’écaille plus. Avec des planches, elle fait une armurerie.',
  terre: 'Posée, elle fait un tas, un talus, un remblai.', sable: 'Sec, il coule : rien ne tient ses grains.', argile: 'Mouillée, elle garde la forme qu’on lui donne. Avec des pierres, elle fait un four.',
  malachite: 'Verte : du cuivre et de l’oxygène. Le charbon le lui prend, à 1 085 degrés.', cassiterite: 'Noire et lourde. Elle cache de l’étain, qui durcit le cuivre.', hematite: 'De la rouille devenue roche. Il en sort du fer, à qui sait chauffer.', houille: 'Une forêt d’il y a trois cents millions d’années. Elle brûle longtemps.', quartz: 'Un peu d’or y brille. Fondu, il s’en sépare.',
  charbon: 'Du bois sans eau ni gaz : il brûle bien plus chaud, et prend l’oxygène des minerais.', crue: 'Au four, doucement : trop vite, elle éclate.', brique: 'Elle ne craint ni le feu ni la pluie. Huit, et un soufflet, font une forge.', potcru: 'Il attend le feu.', pot: 'Remplis-le à une rivière.', plein: 'Deux litres d’eau, à emporter.',
  cuivre: 'Il se bat et se plie. Fondu avec un peu d’étain, il durcit.', etain: 'Mou, seul. Un grain pour deux lingots de cuivre, et c’est du bronze.', bronze: 'Plus dur que ce qui le compose.', loupe: 'Une éponge de fer et de scories. Il faut la battre rouge.', fer: 'Le plus dur de tes métaux.', or: 'Il ne rouille jamais. Trop mou pour un outil.', soufflet: 'Il pousse l’air sous le feu : plus d’air, plus chaud.',
  cendre: 'Ce que le bois avait pris au sol. Elle aide le sable à fondre, et son eau défait les acides.', verre: 'Du sable fondu, figé avant d’avoir pu se ranger. Avec des planches, il fait un laboratoire.', acier: 'Du fer resté longtemps dans le charbon rouge. Trempé, il devient très dur.', mer: 'Trop salée pour toi. Au laboratoire, l’eau se sépare du sel.', sel: 'Il était dissous dans la mer.', orage: 'Elle garde l’énergie de la foudre, et n’existe qu’ici. Avec du métal : des balles. Trois dans une corde : une charge.', balle: 'Elle attend une arme à feu.',
};
const maj = (s: string) => s[0].toUpperCase() + s.slice(1);
export function fiche(s: Sorte): Fiche {
  const m = MATIERES[s], n = NATURES[s], jauges: Jauge[] = [];
  if (m.mange) jauges.push(...(m.mange.energie ? [{ nom: 'Énergie', v: borne(m.mange.energie / 2.6e6), dit: `${fr(m.mange.energie / 1e6)} MJ` }] : []), { nom: 'Eau', v: borne(m.mange.eau / 0.3), dit: `${fr(m.mange.eau * 100, 0)} cl` });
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
  if (o.forme) {
    const titre = maj(o.nom.replace(/^(l['’]|la |le )/, '')), etat = { nom: 'État', v: borne(1 - usure) }, lourd = { nom: 'Poids', v: borne(o.masse / 4), dit: poids(o.masse) };
    if (o.forme.sorte === 'arc') { const b = jugerArc(o.forme); return { titre, texte: `Une flèche en part à ${fr(b.vitesse, 0)} m/s. ${b.dit}`, jauges: [{ nom: 'Puissance', v: borne(b.energie / 110), dit: `${fr(b.energie, 0)} J` }, { nom: 'Effort', v: borne(b.force / 400), dit: `${fr(b.force / 9.81, 0)} kg` }, { nom: 'Portée', v: borne(b.portee / 250), dit: `${fr(b.portee, 0)} m` }, lourd] }; }
    const b = juger(o.forme); return { titre, texte: `${b.entre > 0.005 ? `D’un coup, elle entre de ${fr(b.entre * 100, 0)} cm.` : 'Rien n’entre, tout s’écrase.'} ${METAUX[o.forme.m].dit}`, jauges: [etat, { nom: 'Coup', v: borne(b.energie / 105), dit: `${fr(b.energie, 0)} J` }, ...(b.tranchant ? [{ nom: 'Tranchant', v: borne(b.tranchant) }] : []), { nom: 'Longueur', v: borne(o.longueur / 2.2), dit: `${fr(o.longueur, 2)} m` }, lourd] };
  }
  if (o.tir) {
    const t = o.tir, vie = 1 / fatigue(t);
    return { titre: maj(o.nom.replace(/^(le |la )/, '')), texte: vie < 400 ? 'Son métal est mou pour cette énergie : le canon éclatera.' : t.rafale ? 'L’appui tenu enchaîne les coups.' : t.plombs > 1 ? 'Une gerbe : terrible de près, perdue de loin.' : t.ecart < 0.003 ? 'Une balle, très loin, très droit.' : 'Court et vif.', jauges: [{ nom: 'État', v: borne(1 - usure) }, { nom: 'Puissance', v: borne(t.energie / 3000) }, { nom: 'Précision', v: borne(1 - Math.sqrt(t.ecart / 0.05)) }, { nom: 'Cadence', v: borne(0.1 / t.cadence) }, { nom: 'Chargeur', v: borne(t.coups / 30), dit: `${t.coups} coups` }, { nom: 'Poids', v: borne(o.masse / 4), dit: poids(o.masse) }] };
  }
  if (o.charge) return { titre: 'Charge d’orage', texte: 'Lancée, elle éclate après deux secondes et demie. À moins de dix mètres, elle blesse.', jauges: [{ nom: 'Puissance', v: 1 }, { nom: 'Poids', v: borne(o.masse / 4), dit: poids(o.masse) }] };
  const jauges: Jauge[] = [];
  if (o.tient) jauges.push({ nom: 'État', v: borne(1 - usure) }, { nom: 'Résistance', v: borne(Math.sqrt(o.tient / 2900)) });
  if (o.ressort) jauges.push({ nom: 'Puissance', v: borne(o.ressort / 60) });
  if (o.tranchant > 0.05) jauges.push({ nom: 'Tranchant', v: borne(o.tranchant) });
  if (o.pointe > 0.6 && o.tranchant < 0.5) jauges.push({ nom: 'Pointe', v: borne(o.pointe) });
  if (jauges.length < 4) jauges.push({ nom: 'Longueur', v: borne(o.longueur / 2.2), dit: `${fr(o.longueur)} m` });
  jauges.push({ nom: 'Poids', v: borne(o.masse / 4), dit: poids(o.masse) });
  return { titre: maj(o.nom.replace(/^(l['’]|la |le |une? )/, '')), texte: EMPLOI[o.nom] ?? (o.matiere ? `${EMPLOI[o.nom.split(' ').slice(0, 2).join(' ')]?.replace(' Contre la roche, elle s’use vite.', '') ?? ''} ${METAUX[o.matiere].dit}` : ''), jauges };
}
