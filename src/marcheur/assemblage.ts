import type { Metal } from './objets';
import type { NomDessin } from '../style/arsenal';
import { ARMES, fatigue, limite, type Tir } from './tir';

/**
 * L'atelier des armes (VISION §7 quinquies, partie 3) : ce qui tient à quoi, ce qui manque quand une pièce est absente, sale ou usée. Aucun affichage ici.
 * C'est une règle de jeu, pas un mode d'emploi : l'ordre est simplifié, et ce qui pousse le coup n'existe pas.
 */
const nu = { plombs: 1 };
/** Ce que chaque arme envoie. Les quatre du monde gardent leurs nombres ; les autres sont proposées. */
export const TIRS: Record<NomDessin, Omit<Tir, 'limite'>> = {
  pistolet: ARMES.pistolet.tir, mitraillette: ARMES.mitraillette.tir, fusil: ARMES.fusil.tir, double: ARMES.tromblon.tir,
  barillet: { ...nu, energie: 700, masse: 0.01, ecart: 0.005, coups: 6, cadence: 0.45 },
  assaut: { ...nu, energie: 1900, masse: 0.008, ecart: 0.004, coups: 30, cadence: 0.11, rafale: true },
  precision: { ...nu, energie: 3400, masse: 0.011, ecart: 0.0003, coups: 5, cadence: 1.2 },
};
/** Ce qu'il faut ôter avant chaque pièce ; tant que c'est là, on ne peut ni la sortir ni la remettre. */
export const DEVANT: Record<NomDessin, Record<string, string[]>> = {
  pistolet: { 'la glissière': ['la visée', 'le chargeur'], 'le canon': ['la glissière'], 'le ressort': ['la glissière'], 'le chien': ['la glissière'], 'la détente': ['la glissière', 'la plaquette'], 'les cartouches': ['le chargeur'] },
  barillet: { 'les cartouches': ['l’axe'], 'le barillet': ['les cartouches', 'l’axe'], 'le canon': ['le barillet'], 'le pontet': ['la crosse'], 'la détente': ['le pontet'], 'le chien': ['la crosse'] },
  mitraillette: { 'les cartouches': ['le chargeur'], 'la crosse': ['la plaque de couche'], 'le ressort': ['la crosse'], 'la culasse': ['le ressort'], 'le canon': ['le manchon'], 'la détente': ['le pontet'], 'la poignée': ['le pontet'] },
  assaut: { 'les cartouches': ['le chargeur'], 'le ressort': ['le couvercle'], 'la culasse': ['le ressort'], 'le tube à gaz': ['la garde haute'], 'la hausse': ['le couvercle'], 'le canon': ['la garde basse', 'le tube à gaz', 'la hausse'], 'la crosse': ['la plaque de couche'], 'le pontet': ['le chargeur'], 'la détente': ['le pontet'], 'la poignée': ['le pontet'] },
  fusil: { 'les cartouches': ['la culasse'], 'le ressort': ['la culasse'], 'la détente': ['le pontet'], 'le canon': ['la bague', 'la culasse'], 'le boîtier': ['le canon', 'la détente', 'les cartouches'] },
  precision: { 'le collier': ['la lunette'], 'les cartouches': ['le chargeur'], 'le pontet': ['le chargeur'], 'la détente': ['le pontet'], 'le canon': ['le collier', 'la culasse'], 'le boîtier': ['le canon', 'la détente'] },
  double: { 'les cartouches': ['le levier'], 'les deux canons': ['le levier', 'le devant', 'les cartouches'], 'la crosse': ['la plaque de couche'], 'le chien': ['la crosse'], 'les détentes': ['le pontet', 'la crosse'] },
};
/** Ce qu'il faut avoir remis avant : sans support, la pièce ne tient à rien. */
export const SUR: Record<NomDessin, Record<string, string[]>> = {
  pistolet: { 'la visée': ['la glissière'] }, barillet: {}, mitraillette: { 'la plaque de couche': ['la crosse'] }, assaut: { 'la garde haute': ['le tube à gaz'], 'la plaque de couche': ['la crosse'] },
  fusil: { 'le canon': ['le boîtier'] }, precision: { 'la lunette': ['le collier'], 'le canon': ['le boîtier'] }, double: { 'le devant': ['les deux canons'], 'la plaque de couche': ['la crosse'] },
};
/** La pièce qui porte toutes les autres : elle ne quitte jamais l'établi. */
export const SOCLE: Record<NomDessin, string> = { pistolet: 'la carcasse', barillet: 'la carcasse', mitraillette: 'le boîtier', assaut: 'le boîtier', fusil: 'la monture', precision: 'la monture', double: 'la bascule' };

/** Ce que coûte une pièce absente ou cassée. `rien` : aucun coup ne part ; `seul` : un coup, puis plus rien ; `ecart`, `recul`, `sale` : par combien elles se multiplient. */
interface Effet { rien?: true; seul?: true; ecart?: number; recul?: number; sale?: number; dit: string; /** À quelle vitesse elle s'use, à côté du ressort. */ use: number }
const E = (dit: string, use: number, x: Partial<Effet> = {}): Effet => ({ dit, use, ...x });
const canon = E('Rien ne guide le coup.', 0.5, { rien: true }), detente = E('Rien ne libère le chien.', 0.2, { rien: true }), epaule = (dit: string) => E(dit, 0.1, { recul: 1.8, ecart: 2 });
export const EFFETS: Record<string, Effet> = {
  'le canon': canon, 'les deux canons': canon, 'la détente': detente, 'les détentes': detente,
  'le chien': E('Rien ne frappe la cartouche.', 0.4, { rien: true }), 'la culasse': E('L’arrière du canon reste ouvert.', 0.35, { rien: true }), 'la glissière': E('L’arrière du canon reste ouvert.', 0.35, { rien: true }),
  'le ressort': E('Rien ne ramène la culasse.', 1, { seul: true }), 'le tube à gaz': E('Le souffle se perd, la culasse ne recule plus.', 0.3, { seul: true }),
  'le chargeur': E('Les cartouches ne montent plus.', 0.25, { rien: true }), 'les cartouches': E('Elle est vide.', 0, { rien: true }),
  'le barillet': E('Aucune chambre devant le chien.', 0.3, { rien: true }), 'l’axe': E('Le barillet ne tient plus.', 0.2, { rien: true }), 'le levier': E('Les canons ne se verrouillent pas.', 0.2, { rien: true }),
  'le boîtier': E('Le canon et la culasse ne sont plus reliés.', 0.15, { rien: true }), 'la carcasse': E('Tout s’accroche à elle.', 0.1, { rien: true }), 'la bascule': E('Tout s’accroche à elle.', 0.1, { rien: true }), 'la monture': E('Tout s’accroche à elle.', 0.1, { rien: true }),
  'la visée': E('On tire au jugé.', 0.05, { ecart: 4 }), 'la hausse': E('On tire au jugé.', 0.05, { ecart: 4 }), 'la lunette': E('On tire au jugé.', 0.05, { ecart: 8 }), 'le collier': E('La lunette bouge.', 0.1, { ecart: 3 }), 'la bague': E('Le canon vibre contre le bois.', 0.1, { ecart: 1.8 }),
  'la crosse': epaule('Rien ne porte le recul.'), 'la poignée': epaule('La main ne tient presque rien.'), 'la plaquette': epaule('La main glisse sur le métal.'), 'la plaque de couche': E('Le bout du bois se fend peu à peu.', 0.1, { recul: 1.15 }), 'l’appui-joue': E('L’œil cherche la lunette.', 0.05, { ecart: 1.4 }), 'le bipied': E('Le bout de l’arme tremble.', 0.05, { ecart: 1.8 }),
  'le manchon': E('Le canon brûlant est à nu.', 0.1, { ecart: 1.3 }), 'la garde basse': E('La main brûle sur le canon.', 0.1, { ecart: 1.6 }), 'la garde haute': E('La main brûle sur le tube.', 0.1, { ecart: 1.2 }), 'le devant': E('La main brûle sur les canons.', 0.1, { ecart: 1.6 }),
  'le couvercle': E('La poussière entre partout.', 0.1, { sale: 4 }), 'le pontet': E('La détente est à nu, la moindre branche l’accroche.', 0.05),
};
/** Les pièces où la suie se dépose et où elle gêne. */
const SUIE = new Set(['le canon', 'les deux canons', 'la culasse', 'la glissière', 'le chargeur', 'le barillet', 'le ressort', 'le tube à gaz']);
/** Coups que tient un ressort neuf, et coups avant qu'une arme jamais nettoyée soit noire de suie. */
const TIENT = 1500, NOIRE = 400;
const h = (n: number): number => { const s = Math.sin(n * 57.31 + 11.9) * 43758.5453; return s - Math.floor(s); };

export interface Verdict { /** Un coup peut-il partir, et le suivant ? */ tire: boolean; suit: boolean; ecart: number; recul: number; sale: number; /** Ce qui ne va pas, le plus grave d'abord : la pièce, et la phrase. */ soucis: { i: number; dit: string }[] }
export interface Coup { part: boolean; /** La culasse reste coincée en arrière. */ coince: boolean; souci?: { i: number; dit: string } }
/** Une arme sur l'établi : ses pièces, posées ou non, propres ou non, neuves ou non. */
export class Montage {
  readonly posee: boolean[]; readonly usure: number[]; readonly sale: number[];
  restent: number; tires = 0; coincee = false;
  readonly tir: Tir;
  constructor(readonly n: NomDessin, readonly noms: string[], readonly metal: Metal = 'acier') {
    this.posee = noms.map(() => true); this.usure = noms.map(() => 0); this.sale = noms.map(() => 0); this.tir = { ...TIRS[n], limite: limite(metal) }; this.restent = this.tir.coups;
  }
  private lesquelles(L: string[] | undefined, posees: boolean): number[] { return this.noms.flatMap((x, i) => (L?.includes(x) && this.posee[i] === posees ? [i] : [])); }
  socle(i: number): boolean { return this.noms[i] === SOCLE[this.n]; }
  /** Les pièces encore là qui lui barrent le passage. */
  genes(i: number): number[] { return this.lesquelles(DEVANT[this.n][this.noms[i]], true); }
  /** Les pièces absentes sans lesquelles elle ne tiendrait à rien. */
  supports(i: number): number[] { return this.lesquelles(SUR[this.n][this.noms[i]], false); }
  oter(i: number): boolean { if (this.socle(i) || !this.posee[i] || this.genes(i).length) return false; this.posee[i] = false; if (['les cartouches', 'le chargeur'].includes(this.noms[i])) this.restent = 0; this.coincee = false; return true; }
  remettre(i: number): boolean { if (this.posee[i] || this.genes(i).length || this.supports(i).length) return false; this.posee[i] = true; if (this.chargee() && !this.restent) this.restent = this.tir.coups; return true; }
  /** Un ordre où tout s'ôte sans forcer. */
  ordre(): number[] { const L: number[] = [], la = new Set(this.noms.keys()), D = DEVANT[this.n]; for (let tour = 0; tour < this.noms.length; tour++) for (const i of la) if (!this.socle(i) && ![...la].some((j) => D[this.noms[i]]?.includes(this.noms[j]))) { L.push(i); la.delete(i); } return L; }
  /** Les `k` premières pièces de cet ordre sont ôtées, les autres en place. */
  demonter(k: number): void { this.posee.fill(true); this.ordre().slice(0, k).forEach((i) => { this.posee[i] = false; }); this.coincee = false; this.restent = this.chargee() ? this.restent || this.tir.coups : 0; }
  private chargee(): boolean { return this.noms.every((x, i) => this.posee[i] || (x !== 'les cartouches' && x !== 'le chargeur')); }
  /** On ne nettoie et ne change une pièce qu'une fois sortie ; le socle, sur place. */
  enMain(i: number): boolean { return this.socle(i) || !this.posee[i]; }
  nettoyer(i: number): boolean { if (!this.enMain(i)) return false; this.sale[i] = 0; return true; }
  remplacer(i: number): boolean { if (this.socle(i) || !this.enMain(i)) return false; this.usure[i] = this.sale[i] = 0; return true; }
  /** Des mois d'usage sans jamais l'ouvrir : 0, neuve ; 1, à bout. */
  vieillir(x: number): void { this.noms.forEach((nom, i) => { this.sale[i] = nom === 'les cartouches' ? 0 : x; this.usure[i] = Math.min(1, x * (0.15 + 0.85 * EFFETS[nom].use)); }); }
  verdict(): Verdict {
    const v: Verdict = { tire: true, suit: true, ecart: 1, recul: 1, sale: 1, soucis: [] }, graves: Verdict['soucis'] = [], bloque: Verdict['soucis'] = [], legers: Verdict['soucis'] = [], seule = this.n === 'fusil';
    this.noms.forEach((nom, i) => {
      const e = EFFETS[nom], casse = this.usure[i] >= 1, u = this.usure[i];
      if (this.posee[i] && !casse) { if (e === canon) v.ecart *= 1 + 5 * u * u; if (u > 0.75) legers.push({ i, dit: `${nom} est à bout.` }); return; }
      const dit = `${casse && this.posee[i] ? `${nom} a cassé` : `Il manque ${nom}`}. ${nom === 'le ressort' && seule ? 'Rien ne lance l’aiguille.' : e.dit}`;
      if (e.rien || (e.seul && seule)) { v.tire = false; graves.push({ i, dit }); } else if (e.seul) { v.suit = false; bloque.push({ i, dit }); } else legers.push({ i, dit });
      v.ecart *= e.ecart ?? 1; v.recul *= e.recul ?? 1; v.sale *= e.sale ?? 1;
    });
    // La cartouche manquante passe après une pièce manquante : c'est elle qu'on oublie en dernier.
    graves.sort((a, b) => +(this.noms[a.i] === 'les cartouches') - +(this.noms[b.i] === 'les cartouches')); if (!v.tire) v.suit = false;
    v.soucis = [...graves, ...bloque, ...legers].map((s) => ({ i: s.i, dit: s.dit[0].toUpperCase() + s.dit.slice(1) })); return v;
  }
  /** La pièce la plus noire de suie. */
  private suie(): [number, number] { return this.noms.reduce<[number, number]>((m, x, i) => (SUIE.has(x) && this.sale[i] > m[1] ? [i, this.sale[i]] : m), [-1, 0]); }
  /** Un appui sur la détente. */
  tirer(): Coup {
    const v = this.verdict(); if (this.coincee) return { part: false, coince: true, souci: v.soucis[0] ?? { i: this.suie()[0], dit: 'La culasse est coincée. Recharge pour la libérer.' } };
    if (!v.tire) return { part: false, coince: false, souci: v.soucis[0] }; if (this.restent <= 0) return { part: false, coince: false, souci: { i: -1, dit: 'Clic. Plus de cartouche.' } };
    this.restent--; this.tires++; const [noir, s] = this.suie(), f = fatigue(this.tir);
    const r = this.noms.indexOf('le ressort'), mou = r < 0 ? 0 : Math.max(0, this.usure[r] - 0.7) * 1.2, crasse = Math.max(0, s - 0.5) * 0.5, repete = this.n !== 'barillet' && this.n !== 'double', bloque = !v.suit || (repete && h(this.tires) < mou + crasse);
    this.noms.forEach((nom, i) => { if (!this.posee[i]) return; if (SUIE.has(nom)) this.sale[i] = Math.min(1, this.sale[i] + v.sale / NOIRE); this.usure[i] = Math.min(1, this.usure[i] + EFFETS[nom].use / TIENT + (EFFETS[nom] === canon ? f : 0)); });
    this.coincee = bloque; return { part: true, coince: bloque, souci: bloque ? (v.suit ? (mou > crasse ? { i: r, dit: 'Enrayée. Le ressort est trop mou.' } : { i: noir, dit: `Enrayée. Trop de suie dans ${this.noms[noir]}.` }) : v.soucis.find((x) => EFFETS[this.noms[x.i]].seul)) : undefined };
  }
  /** On libère la culasse et l'on remet des cartouches, si elles ont où aller. */
  recharger(): boolean { this.coincee = false; if (!this.chargee()) return false; this.restent = this.tir.coups; return true; }
}
