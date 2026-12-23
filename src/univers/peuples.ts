import type { Milieu, Ordre } from './marche';
import { avance, IMMOBILE } from './marche';
import { debout, elanDuMoment, hasard, RAS, repousse, type Touffe } from './paturage';
import { ABEILLE, CRIQUET, ESPECES, entre, feuFroid, loisPetits, oxygeneEau, parJour, Petit, POISSON, puissanceVol, rythmeDe, type But, type LoisPetits, type Sorte, type TablePetite } from './petits';
import { pousser } from './plantes';
import { lireCarte } from './pluie';
import type { Lecture, Maillon } from './pourquoi';
import { airIci, danger, percevoir, type Air, type Autre, type LoisSens, type Percu } from './sens';
import { RAYON } from './troupeau';
import type { Lieu, Univers } from './univers';

/**
 * Les peuples des petits corps (VISION.md §7.3), sans affichage. Ils sont trop nombreux pour les suivre un par un :
 *  - près du regard, quelques-uns ont un corps entier (`corps`) ; ils sont pris dans le nombre, et y retournent ;
 *  - tous les autres sont comptés, par âges, et vivent des journées : manger, grandir, pondre, mourir.
 * Rien n'apparaît ni ne disparaît hors des naissances, des morts et des départs : `nombre = arrivés + nés − morts − partis` (testé).
 * Leurs ennemis (oiseaux, araignées, poissons chasseurs) ne sont pas là : une mortalité les remplace, d'autant plus forte que la proie abonde. Ordres de grandeur.
 */
const AN = 365.25;
const JOUR = 86400;
const PAS = 0.5;
const PLAFOND = 2;
/** Le pré partagé avec les gazelles. */
export const PRE = Math.PI * RAYON * RAYON;
/** Une abeille butine jusqu'à un kilomètre et demi : sept cents hectares. */
export const VOL = 1500;
const CERCLE = Math.PI * VOL * VOL;
/** L'eau que suit le banc (m²). */
export const BASSIN = 1e4;

export const cleFleur = (cle: number): boolean => hasard(cle % 1e8, Math.floor(cle / 1e8), 41) < 0.16;
export const hauteurFleur = (cle: number): number => 0.34 + 0.34 * hasard(cle % 1e8, Math.floor(cle / 1e8), 42);
export interface Fleur { cle: number; lieu: Lieu; h: number; /** Hauteur du sol tel qu'il est dessiné à son pied (m) : l'abeille se pose dessus au centimètre près. */ sol?: number }

abstract class Peuple {
  corps: Petit[] = [];
  centre: Lieu | null = null;
  readonly evenements: string[] = [];
  nes = 0; morts = 0; partis = 0; arrives = 0;
  plafond = PLAFOND;
  protected graine: number;
  protected suivant = 1;
  private horloge: number | null = null;
  private reste = 0;
  private lues = -1;
  protected tables = new Map<Petit, TablePetite>();
  constructor(readonly sorte: Sorte, protected readonly R: number, graine: number) { this.graine = graine; }
  protected readonly al = (): number => { this.graine = (this.graine * 16807) % 2147483647; return this.graine / 2147483647; };
  /** Un nombre entier d'événements, juste en moyenne. */
  protected entier(x: number): number { const n = Math.floor(x); return n + (this.al() < x - n ? 1 : 0); }
  abstract get nombre(): number;
  /** Une journée ou une part, pour tous ceux qui n'ont pas de corps en ce moment. */
  protected abstract vivre(u: Univers, h: number, l: LoisPetits, T: number, chaud: number, eau: number): void;
  /** Ôter ou rendre un adulte au nombre. */
  protected abstract preter(n: number): boolean;
  protected abstract perdre(a: Petit): void;

  protected vider(): void { this.corps = []; this.tables.clear(); [this.nes, this.morts, this.partis, this.arrives, this.horloge, this.reste] = [0, 0, 0, 0, null, 0]; }
  /** Les mêmes, ailleurs. */
  deplacer(l: Lieu): void {
    for (const a of this.corps) if (!a.mort) this.preter(-1);
    this.corps = [];
    this.tables.clear();
    this.centre = { ...l };
  }
  protected ou(l: Lieu, d: number, c: number): Lieu { return avance(l, d * Math.sin(c), d * Math.cos(c), this.R); }

  /** Le temps du monde a passé. */
  avancer(u: Univers): void {
    const maintenant = u.age * AN + u.systeme.maintenant / JOUR;
    const dt = this.horloge === null ? 0 : maintenant - this.horloge;
    this.horloge = maintenant;
    if (!this.centre || !u.pluies || dt <= 0) return;
    this.reste = Math.min(this.reste + dt, 3660);
    if (this.reste < 0.02) return;
    const c = this.centre;
    const l = loisPetits(u);
    const T = u.temperatureIci(c);
    const v = u.vert(c);
    const an = lireCarte(u.pluies.annee, c.latitude, c.longitude);
    const pluies = an > 1 ? u.pluies.saisons.map((x) => Math.min(1.6, lireCarte(x, c.latitude, c.longitude) / an)) : null;
    const elan = v ? elanDuMoment(u, c, v) : { chaud: Math.min(1, Math.max(0, (T - 278) / 20)), eau: 1 };
    const file = u.defile || dt > AN / 8;
    const fin = performance.now() + this.plafond;
    while (this.reste > 0) {
      const h = Math.min(PAS, this.reste);
      this.reste -= h;
      const eau = file && pluies ? pluies[Math.floor(((((maintenant - this.reste) / AN) % 1) + 1) % 1 * pluies.length)] : elan.eau;
      this.vivre(u, h, l, T, elan.chaud, eau);
      if (performance.now() > fin) { this.reste = 0; break; }
    }
    this.apres(u);
  }
  protected apres(_u: Univers): void { /* rien */ }

  /** Près du regard : quelques corps entiers. `suivi` garde toujours le sien. */
  peupler(u: Univers, ou: Lieu, combien: number, portee: number, suivi: Petit | null): void {
    if (!this.centre) return;
    this.corps = this.corps.filter((a) => {
      if (a.mort) return a === suivi || a.mortDepuis < 20;
      if (a === suivi || Math.hypot(...entre(ou, a.marche.lieu, this.R)) < portee * 1.6) return true;
      // Il s'éloigne : il redevient un parmi les autres.
      this.preter(-1);
      this.tables.delete(a);
      return false;
    });
    for (let essai = 0; this.corps.filter((a) => !a.mort).length < combien && essai < 4; essai++) {
      const l = this.placer(u, ou, portee);
      if (!l || !this.preter(1)) return;
      this.corps.push(new Petit(ESPECES[this.sorte], l, this.suivant++, this.al()));
    }
  }
  protected abstract placer(u: Univers, ou: Lieu, portee: number): Lieu | null;
  protected abstract table(u: Univers, a: Petit, air: Air, l: LoisPetits): Pick<TablePetite, 'but' | 'offre'>;
  protected abstract avaler(u: Univers, a: Petit): void;

  /** Le temps des corps. `gros` : ceux qui font peur ; `mene` : celui qu'on dirige, et où. */
  bouger(u: Univers, dt: number, monde: number, milieu: (l: Lieu) => Milieu, gros: readonly { lieu: Lieu; v: readonly number[]; taille: number }[], mene: Petit | null, ordre: Ordre, temps: number): void {
    if (!this.corps.length) return;
    const l = loisPetits(u);
    const relire = temps - this.lues > 0.2 || temps < this.lues;
    if (relire) this.lues = temps;
    const air = airIci(u, this.corps[0].marche.lieu);
    const sens: LoisSens = this.sorte === 'poisson' ? { acuite: 0.6, ouie: 1.5, odorat: 0, peur: 1.2 } : { acuite: 1.5, ouie: 1, odorat: 0, peur: 0.8 };
    for (const a of this.corps) {
      let t = this.tables.get(a);
      if (!t || relire) this.tables.set(a, (t = this.sentir(u, a, air, sens, gros, l)));
      else if (t.but && a.marche.v[0] ** 2 + a.marche.v[1] ** 2 > 1e-8) {
        t.but.e -= a.marche.v[0] * dt;
        t.but.n -= a.marche.v[1] * dt;
      }
      const vif = !a.mort;
      a.avancer(dt, monde, a === mene ? ordre : IMMOBILE, milieu(a.marche.lieu), t, l);
      if (vif && a.mort) this.perdre(a);
      if (a.bouchee > 0) this.avaler(u, a);
    }
  }
  private sentir(u: Univers, a: Petit, air: Air, sens: LoisSens, gros: readonly { lieu: Lieu; v: readonly number[]; taille: number }[], l: LoisPetits): TablePetite {
    let [percu, fort]: [Percu | null, number] = [null, 0];
    for (const x of gros) {
      const [e, n] = entre(a.marche.lieu, x.lieu, this.R);
      if (Math.hypot(e, n) > 30) continue;
      const vu: Autre = { e, n, v: [x.v[0] ?? 0, x.v[1] ?? 0], taille: x.taille };
      const p = percevoir(vu, a.marche.cap, false, air, sens);
      // Trop près d'un pied, on ne compte plus les secondes.
      const d = p ? Math.max(danger(p, sens), p.vite > 0.3 && p.loin < 0.6 ? 1.1 : 0) : 0;
      if (p && (d > fort || !percu)) [percu, fort] = [p, d];
    }
    let [E, N, V, W, k, pres] = [0, 0, 0, 0, 0, null as { e: number; n: number; d: number } | null];
    if (this.sorte === 'poisson') for (const b of this.corps) if (b !== a && !b.mort) {
      const [e, n] = entre(a.marche.lieu, b.marche.lieu, this.R);
      const d = Math.hypot(e, n);
      if (d > 6) continue;
      [E, N, V, W, k] = [E + e, N + n, V + b.marche.v[0], W + b.marche.v[1], k + 1];
      if (d > 1e-3 && (!pres || d < pres.d)) pres = { e, n, d };
    }
    return { T: u.temperatureIci(a.marche.lieu), lumiere: air.lumiere, percu, danger: fort, autres: k ? { e: E / k, n: N / k, v: [V / k, W / k], pres } : null, ...this.table(u, a, air, l) };
  }
}

/** Les criquets d'un pré : œufs dans la terre, larves, adultes. */
export class Criquets extends Peuple {
  oeufs = 0; larves = 0; adultes = 0;
  /** L'herbe du pré, s'il n'est pas celui du troupeau. */
  private seul = 1;
  private nuees = 0;
  constructor(R: number, graine = 23) { super('criquet', R, graine); }
  get nombre(): number { return this.oeufs + this.larves + this.adultes + this.corps.filter((a) => !a.mort).length; }
  get debout(): number { return this.larves + this.adultes + this.corps.filter((a) => !a.mort).length; }
  fonder(l: Lieu, n = 3000): void {
    this.vider();
    [this.centre, this.oeufs, this.larves, this.adultes, this.arrives, this.seul] = [{ ...l }, 0, 0, n, n, 1];
  }
  protected preter(n: number): boolean { if (n > this.adultes) return false; this.adultes -= n; return true; }
  protected perdre(a: Petit): void { a.mortDepuis = 0; this.morts++; }
  private domaine(u: Univers): { reste: number } | null { const d = u.paturage.domaine; return d && this.centre && Math.hypot(...entre(this.centre, d.lieu, this.R)) < 2.5 * RAYON ? d : null; }

  protected vivre(u: Univers, h: number, l: LoisPetits, T: number, chaud: number, eau: number): void {
    const v = u.vert(this.centre!);
    const d = this.domaine(u);
    const plein = v ? debout(v.pousse) * PRE * v.herbe : 0;
    if (!d && v) this.seul = repousse(Math.max(RAS / 2, this.seul), ((u.registre.valeur('repousse') / 100) * v.pousse * chaud * eau) / Math.max(1e-6, debout(v.pousse)) / AN, h);
    const reste = d ? d.reste : this.seul;
    const part = plein > 0 ? Math.max(0, reste - RAS) / (1 - RAS) : 0;
    // Une petite bouche trouve toujours un brin, jusqu'à l'herbe rase.
    const f = Math.min(1, (1.25 * part) / (part + 0.25));
    const vite = rythmeDe(T, l) / rythmeDe(303, l);
    const surface = (this.larves + this.adultes) / PRE;
    // Là où ils abondent, leurs ennemis viennent.
    const chasse = (0.13 * surface) / (surface + 2);
    const meurt = (n: number, taux: number) => Math.min(n, this.entier(n * (1 - Math.exp(-taux * h))));
    const [mo, ml, ma] = [meurt(this.oeufs, 0.02), meurt(this.larves, 0.05 + chasse + 0.2 * (1 - f) ** 2), meurt(this.adultes, 0.03 + chasse + 0.15 * (1 - f) ** 2)];
    this.oeufs -= mo; this.larves -= ml; this.adultes -= ma;
    this.morts += mo + ml + ma;
    // L'œuf attend la pluie ; ensuite, la chaleur donne le rythme.
    const eclos = eau > 0.35 && T > 288 ? meurt(this.oeufs, vite / 18) : 0;
    const grandi = T > 288 ? meurt(this.larves, vite / 35) : 0;
    this.oeufs -= eclos; this.larves += eclos - grandi; this.adultes += grandi;
    const pondus = T > 288 ? this.entier((this.adultes / 2) * u.registre.valeur('ponte') * (h / 33) * vite * f * f) : 0;
    this.oeufs += pondus;
    this.nes += pondus;
    if (plein > 0) {
      const mange = ((this.adultes + 0.3 * this.larves) * parJour(CRIQUET, T, l) * f * h) / plein;
      if (d) d.reste = Math.max(RAS, d.reste - mange); else this.seul = Math.max(RAS, this.seul - mange);
    }
    // Trop serrés, ils se touchent sans cesse : leur corps change, et ils partent ensemble.
    if (this.adultes / PRE > u.registre.valeur('gregaire')) {
      const n = Math.floor(0.9 * this.adultes);
      this.adultes -= n;
      this.partis += n;
      this.nuees++;
      this.evenements.push('nuee');
    }
  }
  /** Assez d'herbe pour tous ? Leurs départs en nuée, depuis le début. */
  get envols(): number { return this.nuees; }

  protected placer(u: Univers, ou: Lieu, portee: number): Lieu | null {
    const l = this.ou(ou, portee * (0.25 + 0.6 * this.al()), 6.28 * this.al());
    return u.niveauEau(l) > u.altitude(l) - 0.05 || !u.vert(l) ? null : l;
  }
  private touffes = new Map<Petit, Touffe>();
  protected table(u: Univers, a: Petit): Pick<TablePetite, 'but' | 'offre'> {
    let [t, note] = [null as Touffe | null, 0];
    for (const x of u.paturage.autour(u, a.marche.lieu, 1.7)) {
      const k = (0.1 + x.part) / (0.15 + Math.hypot(x.e, x.n));
      if (x.kilos > 0 && k > note) [t, note] = [x, k];
    }
    if (!t) { this.touffes.delete(a); return { but: null, offre: 0 }; }
    this.touffes.set(a, t);
    // Il s'arrête au pied de la touffe, chacun de son côté.
    const [de, dn] = [0.1 * Math.sin(a.tirage * 40), 0.1 * Math.cos(a.tirage * 40)];
    const but: But = { e: t.e + de, n: t.n + dn, h: 0, quoi: 'herbe' };
    return { but, offre: Math.hypot(but.e, but.n) < 0.06 ? t.kilos : 0 };
  }
  protected avaler(u: Univers, a: Petit): void { const t = this.touffes.get(a); if (t) u.paturage.brouter(u, t, a.bouchee); }
}

export interface Colonie { ouvrieres: number; couvain: number; miel: number }
/** Les abeilles à portée de vol : des colonies, dont la première est celle qu'on voit. */
export class Ruches extends Peuple {
  colonies: Colonie[] = [];
  /** Part des fleurs visitées ; part des jeunes arbres qui naissent, comparée à aujourd'hui, et ce que le bosquet en est devenu. */
  visites = 0; semis = 1; bosquet = 1;
  /** La dernière bonne fleur, dite en dansant. */
  danse: Lieu | null = null;
  fleurs: Fleur[] = [];
  private bues = new Map<number, number>();
  private rapportent = new WeakSet<Petit>();
  private temps = 0;
  constructor(R: number, graine = 31) { super('abeille', R, graine); }
  get nombre(): number { return this.colonies.reduce((s, c) => s + c.ouvrieres + c.couvain, 0) + this.corps.filter((a) => !a.mort).length; }
  fonder(l: Lieu, combien = 6): void {
    this.vider();
    this.centre = { ...l };
    this.colonies = Array.from({ length: combien }, (_, i) => ({ ouvrieres: 14000 + 1500 * (i % 4), couvain: 6000, miel: 6 }));
    this.arrives = this.nombre;
    [this.visites, this.semis, this.bosquet, this.danse] = [0.5, 1, 1, null];
    this.bues.clear();
  }
  protected preter(n: number): boolean { const c = this.colonies[0]; if (!c || c.ouvrieres < n) return false; c.ouvrieres -= n; return true; }
  protected perdre(): void { this.morts++; }

  protected vivre(u: Univers, h: number, _l: LoisPetits, T: number, chaud: number, eau: number): void {
    const v = u.vert(this.centre!) ;
    const arbres = v ? v.arbres : 0;
    // Le miel que donnent les fleurs à portée, par jour ; elles s'ouvrent avec la pluie.
    const donne = v ? (u.registre.valeur('nectar') * (CERCLE / 1e4) * Math.min(1, v.pousse / 0.8) * chaud * Math.min(1.6, eau)) / AN : 0;
    const vole = T > 283 && u.g < 25;
    const veut = this.colonies.map((c) => (vole ? 0.35 * c.ouvrieres * 1e-4 : 0));
    const tout = veut.reduce((s, x) => s + x, 0);
    // Plus elles sont nombreuses, plus elles tombent sur des fleurs déjà bues.
    const part = donne > 0 && tout > 0 ? (donne / tout) * (1 - Math.exp(-tout / donne)) : 0;
    this.colonies.forEach((c, i) => {
      const gain = veut[i] * part;
      c.miel += gain * h;
      const pond = this.entier(1500 * Math.min(1, c.ouvrieres / 8000) * Math.min(1, c.miel / 2) * (0.15 + 0.85 * part) * h);
      const nait = Math.min(c.couvain, this.entier((c.couvain * h) / 21));
      const meurt = Math.min(c.ouvrieres, this.entier(c.ouvrieres * (1 - Math.exp(-h / (c.miel <= 0 ? 3 : 110 - 70 * part)))));
      c.miel = Math.min(30, Math.max(0, c.miel - (c.ouvrieres * 7e-6 + (c.couvain / 21) * 1.3e-4) * h));
      c.couvain += pond - nait;
      c.ouvrieres += nait - meurt;
      this.nes += pond;
      this.morts += meurt;
    });
    // À l'étroit, la moitié part avec la vieille reine, s'il reste un arbre creux.
    const nids = 5 * (CERCLE / 1e6) * Math.min(1, (arbres * this.bosquet) / 0.1);
    for (const c of [...this.colonies]) if (c.ouvrieres > 26000 && c.miel > 8 && this.colonies.length < nids && this.al() < h / 12) {
      const n = Math.floor(c.ouvrieres / 2);
      this.colonies.push({ ouvrieres: n, couvain: 0, miel: 0.3 * c.miel });
      [c.ouvrieres, c.miel] = [c.ouvrieres - n, 0.7 * c.miel];
      this.evenements.push('essaim');
    }
    const [a, b] = [this.colonies[0], this.colonies.length];
    this.colonies = this.colonies.filter((c) => { if (c.ouvrieres >= 400) return true; this.morts += c.ouvrieres + c.couvain; return false; });
    if (b && a !== this.colonies[0]) this.evenements.push(this.colonies.length ? 'nid' : 'fin');
    // Dix fleurs par mètre carré ; une butineuse en visite cinq cents par jour. Il suffit d'une sur trois pour que les graines dépassent les places libres.
    const passe = (0.35 * this.colonies.reduce((s, c) => s + c.ouvrieres, 0) * 500 * (vole ? Math.min(1, chaud) : 0)) / CERCLE / 10;
    this.visites += (1 - Math.exp(-passe) - this.visites) * (1 - Math.exp(-h / 90));
    const besoin = u.registre.valeur('pollen') / 100;
    this.semis = 1 - besoin + besoin * Math.min(1, 3 * this.visites);
    // Un arbre vit autour de cent vingt ans : le bosquet suit ses graines à ce pas-là.
    this.bosquet += (this.semis - this.bosquet) * (1 - Math.exp(-h / (120 * AN)));
  }
  protected apres(u: Univers): void {
    const [c, x] = [this.centre!, this.bosquet];
    if (!u.semis || Math.abs(u.semis.part - x) > 0.01 || u.semis.lieu !== c) u.semis = { lieu: c, rayon: VOL, part: x };
  }

  /** Les fleurs ouvertes autour d'un lieu. */
  fleurir(u: Univers, l: Lieu, dt: number, loin = 13): void {
    this.temps += dt;
    const ouvre = u.pluies && u.vert(l) ? elanDuMoment(u, l, u.vert(l)!) : { chaud: 0, eau: 0 };
    this.fleurs = ouvre.chaud * ouvre.eau < 0.1 || u.registre.valeur('nectar') < 0.5 ? [] : u.paturage.autour(u, l, loin).filter((t) => cleFleur(t.cle)).map((t) => ({ cle: t.cle, lieu: this.ou(t.lieu, 0.24, 6.28 * hasard(t.cle % 1e8, Math.floor(t.cle / 1e8), 43)), h: hauteurFleur(t.cle) }));
    if (this.bues.size > 500) this.bues.clear();
  }
  protected placer(_u: Univers, ou: Lieu, portee: number): Lieu | null {
    const pres = this.centre && Math.hypot(...entre(ou, this.centre, this.R)) < portee;
    return this.ou(pres ? this.centre! : ou, pres ? 0.5 + 2 * this.al() : portee * 0.5 * this.al() + 0.5, 6.28 * this.al());
  }
  private vise = new Map<Petit, Fleur>();
  protected table(_u: Univers, a: Petit, air: Air): Pick<TablePetite, 'but' | 'offre'> {
    const l = a.marche.lieu;
    const plein = a.ventre > 0.9 * ABEILLE.ventre;
    if (plein) this.rapportent.add(a);
    if (a.ventre < 0.03 * ABEILLE.ventre) this.rapportent.delete(a);
    const [ne, nn] = this.centre ? entre(l, this.centre, this.R) : [0, 0];
    if (this.rapportent.has(a) || air.lumiere < 0.3 || a.energie < 0.25 * ABEILLE.reserve && !this.fleurs.length) {
      const but: But = { e: ne, n: nn, h: 0.62, quoi: 'nid' };
      if (Math.hypot(ne, nn) < 0.12 && this.colonies[0]) {
        // Elle vide son jabot, mange un peu, et dit où elle est allée.
        const x = Math.min(a.ventre, 0.25 * ABEILLE.ventre);
        a.ventre -= x;
        this.colonies[0].miel += x * 0.4;
        a.energie = Math.min(ABEILLE.reserve, a.energie + 30);
        const f = this.vise.get(a);
        if (f) this.danse = f.lieu;
      }
      return { but, offre: 0 };
    }
    const garde = this.vise.get(a);
    let [f, note] = [null as Fleur | null, 0];
    for (const x of this.fleurs) {
      const bue = this.bues.get(x.cle);
      // Une fleur vidée refait son nectar en quelques minutes ; une autre abeille y est peut-être déjà.
      if ((bue !== undefined && this.temps - bue < 240) || [...this.vise].some(([b, y]) => b !== a && y.cle === x.cle && !b.mort && this.corps.includes(b))) continue;
      const d = Math.hypot(...entre(l, x.lieu, this.R));
      const dit = this.danse ? 1 / (1 + 0.1 * Math.hypot(...entre(x.lieu, this.danse, this.R))) : 1;
      const k = ((garde?.cle === x.cle ? 3 : 0.6 + 0.4 * hasard(x.cle % 1e8, a.id, 7)) * dit) / (0.4 + d);
      if (k > note) [f, note] = [x, k];
    }
    if (!f) { this.vise.delete(a); return { but: Math.hypot(ne, nn) > 0.3 ? { e: ne, n: nn, h: 0.62, quoi: 'nid' } : null, offre: 0 }; }
    this.vise.set(a, f);
    const [e, n] = entre(l, f.lieu, this.R);
    const but: But = { e, n, h: f.h, quoi: 'fleur' };
    // Une fleur porte un quart de milligramme à boire en quelques secondes : une centaine pour un jabot, une dizaine ici.
    return { but, offre: Math.hypot(e, n) < 0.07 ? 4e-6 : 0 };
  }
  private bu = new WeakMap<Petit, { cle: number; kilos: number }>();
  protected avaler(_u: Univers, a: Petit): void {
    const f = this.vise.get(a);
    if (!f) return;
    let b = this.bu.get(a);
    if (!b || b.cle !== f.cle) this.bu.set(a, (b = { cle: f.cle, kilos: 0 }));
    b.kilos += a.bouchee;
    if (b.kilos > 4e-6) { this.bues.set(f.cle, this.temps); this.vise.delete(a); this.tables.delete(a); }
  }
}

/** Les poissons d'une eau : un hectare autour du banc. */
export class Banc extends Peuple {
  jeunes = 0; adultes = 0;
  /** Part des algues encore debout, et graisse moyenne (0 à 1). */
  algues = 1; graisse = 0.7;
  constructor(R: number, graine = 47) { super('poisson', R, graine); }
  get nombre(): number { return this.jeunes + this.adultes + this.corps.filter((a) => !a.mort).length; }
  fonder(l: Lieu, n = 120): void {
    this.vider();
    [this.centre, this.jeunes, this.adultes, this.arrives, this.algues, this.graisse] = [{ ...l }, 0, n, n, 1, 0.7];
  }
  protected preter(n: number): boolean { if (n > this.adultes) return false; this.adultes -= n; return true; }
  protected perdre(): void { this.morts++; }
  protected vivre(u: Univers, h: number, l: LoisPetits, T: number): void {
    const pousse = alguesA(u, this.centre!);
    this.algues = pousse > 0 ? repousse(Math.max(0.03, this.algues), pousse / ALGUES / AN, h) : Math.max(0.03, this.algues * (1 - h / 30));
    const part = Math.max(0, this.algues - 0.05) / 0.95;
    const f = Math.min(1, (1.4 * part) / (part + 0.4));
    const bete = parJour(POISSON, T, l);
    const mange = (this.adultes + 0.25 * this.jeunes) * bete * 1.5 * f * h;
    this.algues = Math.max(0.03, this.algues - mange / (ALGUES * BASSIN));
    // La graisse suit ce qu'il mange, comparé à ce qu'il brûle.
    this.graisse = Math.min(1, Math.max(0, this.graisse + ((1.5 * f - 1) * bete * l.digere * 1e6 * h) / POISSON.reserve));
    const air = oxygeneEau(T, l);
    const etouffe = air < 2 ? 2 - air : 0;
    const meurt = (n: number, taux: number) => Math.min(n, this.entier(n * (1 - Math.exp(-taux * h))));
    const faim = this.graisse < 0.1 ? 0.06 : 0;
    // Les grands mangent les petits quand ils sont serrés (observé chez le tilapia).
    const serres = (0.03 * this.adultes) / 1000;
    const gele = u.gelee(this.centre!) && u.climat.moyenne < 240 ? 0.1 : 0;
    const [mj, ma] = [meurt(this.jeunes, 0.012 + serres + 2 * faim + etouffe + gele), meurt(this.adultes, 0.0015 + faim + etouffe + gele)];
    const vite = rythmeDe(T, l) / rythmeDe(300, l);
    const grandi = meurt(this.jeunes, (vite * f) / 180);
    this.jeunes -= mj; this.adultes -= ma;
    const g = Math.min(this.jeunes, grandi);
    this.jeunes -= g; this.adultes += g;
    // Trois cents œufs, quatre fois par an ; deux sur cent deviennent un petit poisson.
    const nes = this.adultes > 1 && this.graisse > 0.4 ? this.entier((this.adultes / 2) * 24 * (h / AN) * vite * this.graisse) : 0;
    this.jeunes += nes;
    this.nes += nes;
    this.morts += mj + ma;
    if (!this.nombre && mj + ma > 0) this.evenements.push('fin');
  }
  protected placer(u: Univers, ou: Lieu, portee: number): Lieu | null {
    const c = this.centre && Math.hypot(...entre(ou, this.centre, this.R)) < 40 ? this.centre : ou;
    for (let k = 0; k < 6; k++) { const l = this.ou(c, Math.min(portee, 3) * Math.sqrt(this.al()), 6.28 * this.al()); if (profondeurIci(u, l) > 0.45) return l; }
    return null;
  }
  protected table(u: Univers, a: Petit): Pick<TablePetite, 'but' | 'offre'> { return { but: null, offre: a.marche.trempe > 0.04 && alguesA(u, a.marche.lieu) > 0 && this.algues > 0.06 ? 1e-3 * this.algues : 0 }; }
  protected avaler(): void { /* une bouchée se perd dans l'hectare */ }
}
/** Algues debout quand rien ne les mange (kg/m²). */
const ALGUES = 0.05;
/** Ce que l'eau fait pousser ici (kg/m² par an) : la lumière, sans jamais manquer d'eau ; un quart se laisse manger. */
export function alguesA(u: Univers, l: Lieu): number {
  if (!u.pluies || u.gelee(l)) return 0;
  const p = u.pluies;
  return 0.25 * pousser(lireCarte(p.soleil, l.latitude, l.longitude), u.temperatureIci(l), 1, u.mer, u.reglagePlantes).pousse;
}
/** Poissons qu'un hectare d'eau nourrit, en kilos. */
export function poissonsNourris(u: Univers, l: Lieu): number {
  const [x, T] = [loisPetits(u), u.temperatureIci(l)];
  return oxygeneEau(T, x) < 2 ? 0 : ((alguesA(u, l) * 1e4) / AN / parJour(POISSON, T, x)) * POISSON.corps.masse;
}
/** Jours de l'éclosion à l'adulte, à la chaleur d'ici. */
export const jeunesse = (u: Univers, l: Lieu): number => { const x = loisPetits(u); return (35 * rythmeDe(303, x)) / rythmeDe(u.temperatureIci(l), x); };
/** Colonies que nourrissent les fleurs d'un km² : cent kilos de miel par an pour chacune. */
export const colonies = (u: Univers, _l: Lieu, v: { pousse: number } | null): number => (v ? (u.registre.valeur('nectar') * Math.min(1, v.pousse / 0.8) * 100) / 100 : 0);
export const profondeurIci = (u: Univers, l: Lieu): number => (u.gelee(l) ? 0 : u.niveauEau(l) - u.altitude(l));
/** L'eau la plus proche où un poisson tient, à moins de `loin` mètres. */
export function eauPoisson(u: Univers, l: Lieu, loin = 250000): Lieu | null {
  const R = u.systeme.de('terre').rayon;
  if (profondeurIci(u, l) > 0.6) return l;
  const sonder = (c: Lieu, portee: number): Lieu | null => {
    let [mieux, h] = [null as Lieu | null, 0.45];
    for (let d = 2; d <= portee; d *= 1.35) { for (let k = 0; k < 16; k++) { const q = avance(c, d * Math.sin(k * 0.3927), d * Math.cos(k * 0.3927), R); const p = profondeurIci(u, q); if (p > h) [mieux, h] = [q, p]; } if (h > 0.9) break; }
    return mieux;
  };
  const r = u.riviere(l);
  const pres = r && Math.hypot(r.e, r.n) < 5000 ? sonder(avance(l, r.e, r.n, R), 60) : null;
  if (pres) return pres;
  const autour = sonder(l, 3000);
  if (autour) return autour;
  // En saison sèche, les petites rivières n'ont plus assez d'eau : on cherche une plus grande.
  for (const debit of [0.4, 4, 20, 50, 100, 500]) {
    const v = u.riviereLoin(l, loin, debit);
    const x = v && sonder(v, 80);
    if (x) return x;
  }
  return null;
}

// --- Ce que l'œil des lois en dit ---
const fr = (x: number, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const deux = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : +x.toPrecision(2));
export function lirePetit(a: Petit, u: Univers, p: Criquets | Ruches | Banc): Lecture {
  const l = loisPetits(u);
  const e = a.espece;
  const T = u.temperatureIci(a.marche.lieu);
  const [Il, il] = e.sorte === 'abeille' ? ['Elle', 'elle'] : ['Il', 'il'];
  if (a.mort) return { nom: `${e.nom}, ${e.sorte === 'abeille' ? 'morte' : 'mort'}`, causes: [a.mort === 'faim' ? { loi: 'metabolisme', texte: `${Il} n’avait plus rien à brûler.` } : e.sorte === 'poisson' ? { loi: 'oxygeneEau', texte: 'Ses branchies ne prennent que l’oxygène de l’eau : il a étouffé.' } : { loi: 'vol', texte: `${Il} s’est ${e.sorte === 'abeille' ? 'épuisée' : 'épuisé'}.` }] };
  const c: Maillon[] = [];
  const mg = a.ventre * 1e6;
  if (e.sorte === 'abeille') c.push({ loi: 'nectar', texte: a.but?.quoi === 'nid' ? `Son jabot porte ${fr(mg)} mg de nectar : elle rentre.` : a.occupation === 'mange' ? 'Elle boit le nectar : du sucre fait de lumière.' : `Elle va de fleur en fleur. Son jabot porte ${fr(mg)} mg de nectar sur ${fr(e.ventre * 1e6)}.` });
  else if (e.sorte === 'criquet') c.push({ loi: 'digestion', texte: `Il lui faut ${fr(parJour(e, T, l) * 1e6)} mg d’herbe sèche par jour, à cette chaleur. Son ventre en porte ${fr(mg)}.` });
  else c.push({ loi: 'oxygeneEau', texte: `L’eau, à ${fr(T - 273.15)} °C, garde ${fr(oxygeneEau(T, l), 1)} mg d’oxygène par litre : ${oxygeneEau(T, l) < 2 ? 'il étouffe.' : 'il respire.'}${a.marche.trempe < 0.04 ? ' Mais il est hors de l’eau.' : ''}` });
  if (e.aile) c.push({ loi: 'vol', texte: `Voler lui coûte ${fr(puissance(a, u, l) * 1000)} mW, ${fr(puissance(a, u, l) / feuFroid1(a, T, l))} fois son repos. Des tuyaux d’air vont droit à ses muscles : son sang ne porte pas l’oxygène.` });
  else c.push({ loi: 'nage', texte: 'L’eau déplacée pèse autant que lui : il ne tombe pas. Ses nageoires n’ont qu’à vaincre la traînée.' });
  c.push({ loi: 'sangFroid', texte: `Son corps est à la température ${e.sorte === 'poisson' ? 'de l’eau' : 'de l’air'}. Au repos, ${il} brûle ${fr(feuFroid1(a, T, l) * 1000, 1)} mW. Son cœur bat ${fr(a.coeur)} fois par minute.` });
  if (a.percu && a.frayeur > 0.3) c.push({ loi: 'peur', texte: `Quelque chose de grand arrive, à ${fr(a.percu.loin, 1)} m : ${il} fuit.` });
  if (p instanceof Criquets) c.push(
    { loi: 'ponte', texte: `Ils sont ${fr(deux(p.debout))} sur ce pré, ${fr(p.debout / PRE, p.debout < PRE ? 2 : 1)} par m², et ${fr(deux(p.oeufs))} œufs attendent sous terre.` },
    { loi: 'nuee', texte: p.envols ? `Trop serrés, ils sont déjà partis ${fr(p.envols)} fois en nuée.` : 'Ils sont loin d’être assez serrés pour partir en nuée.' });
  else if (p instanceof Ruches) c.push(
    { loi: 'danse', texte: `Sa colonie compte ${fr(deux(p.colonies[0]?.ouvrieres ?? 0))} ouvrières et ${fr(p.colonies[0]?.miel ?? 0, 1)} kg de miel. ${fr(p.colonies.length)} colonie${p.colonies.length > 1 ? 's' : ''} à portée de vol.` },
    { loi: 'pollen', texte: `Elles visitent ${fr(p.visites * 100)} % des fleurs d’ici. Il naît ${fr(p.semis * 100)} % des jeunes arbres qu’il faut pour remplacer les vieux.` });
  else c.push({ loi: 'algues', texte: `Ils sont ${fr(deux(p.nombre))} sur cet hectare. Il reste ${fr(p.algues * 100)} % des algues.` });
  const fait = a.besoin === 'peur' ? (e.sorte === 'criquet' ? ', il saute' : `, ${il} fuit`) : a.besoin === 'eau' ? ', échoué' : a.occupation === 'mange' ? (e.sorte === 'abeille' ? ', sur une fleur' : ', il mange') : a.besoin === 'nid' ? ', elle rentre au nid' : a.vole ? ', en vol' : a.besoin === 'banc' ? ', il rejoint son banc' : '';
  return { nom: e.nom + fait, causes: c };
}
const feuFroid1 = (a: Petit, T: number, l: LoisPetits) => feuFroid(a.espece.corps.masse, T, l);
const puissance = (a: Petit, u: Univers, l: LoisPetits) => puissanceVol(a.espece.corps.masse * u.g, a.espece.aile, l);
export type UnPeuple = Criquets | Ruches | Banc;
