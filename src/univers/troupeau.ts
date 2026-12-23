import { Animal, auRepos, eauParJour, GAZELLE, herbeParJour, loisVie, parMetre, prise, tableDe, type Table } from './animal';
import { guerir, saigner } from './blessures';
import { croissance, entretien, heriter, lenteur, loisLignee, MURE, NEUTRE, risque, SEVRAGE, tempsDHerbe, type Genes } from './lignee';
import { avance } from './marche';
import { lireCarte } from './pluie';
import { debout, elanDuMoment, hasard, RAS, repousse, type Pre, type Touffe } from './paturage';
import { airIci, eauDouce, loisSens, percevoir, type Autre } from './sens';
import type { Lieu, Univers } from './univers';

/**
 * Un troupeau (VISION.md §7.3), sans affichage. Chaque bête est un individu, suivi de sa naissance à sa mort ; seule la façon de le calculer change :
 *  - près de toi et au rythme de ses pas, un corps entier qui perçoit, décide et broute touffe par touffe ;
 *  - loin, ou quand le temps file, des journées : ce qu'elle mange, brûle et perd, sur le pré commun.
 * Passer de l'un à l'autre ne crée ni ne supprime personne. Combien elles sont n'est réglé nulle part : l'herbe et le temps en décident.
 */
/** Rayon du pré que le troupeau tond (m) : dix hectares. */
export const RAYON = 178;
const AIRE = Math.PI * RAYON * RAYON;
/** Elles ne prennent qu'un quart de l'herbe : le reste sèche, brûle ou va aux insectes (comme `nourrit`). */
const PART = 0.25;
const AN = 365.25;
const JOUR = 86400;
/** Vivre tous les jours brûle deux fois et demie le repos ; porter un petit, un cinquième de plus ; l'allaiter, moitié plus. */
const TOUS_LES_JOURS = 2.5;
const PAS = 0.5;
/** Une gazelle peut aller boire à une journée de marche (m). */
const TRAJET = 25000;
/** Dans une herbe haute, une journée à brouter donne un peu plus que le nécessaire ; rase, il faut chercher chaque brin. */
const REPAS = 1.7;
/** Journées calculées au plus en une image (ms) : au-delà, le troupeau vit moins vite que la Terre. */
const PLAFOND = 5;

interface Suivi { table: Table & { visee: Touffe | null }; lue: number; ou: Lieu }
export interface Evenement { quoi: 'naissance' | 'mort'; bete: Animal }

export class Troupeau {
  betes: Animal[] = [];
  /** Naissances et morts depuis la dernière lecture. */
  readonly evenements: Evenement[] = [];
  naissances = 0;
  /** Partis chez les voisins, et venus de chez eux (voisins.ts). */
  partis = 0;
  arrives = 0;
  /** Pas d'une journée calculée (jours). */
  pas = PAS;
  private sien: Pre | null = null;
  readonly morts = { faim: 0, soif: 0, age: 0, lion: 0, homme: 0 };
  /** Ceux qui les chassent, s'il y en a : ils vivent les mêmes journées. */
  clan: { journees(u: Univers, h: number, pres: ReadonlySet<Animal>, deja: number): void } | null = null;
  /** Le troupeau ne vit qu'une fois vu : avant, personne ne l'a rencontré. */
  eveille = false;
  /** Infini dans les tests : leur histoire ne doit pas dépendre de la machine. */
  plafond = PLAFOND;
  private horloge: number | null = null;
  private suivant = 1;
  private graine: number;
  private reste = 0;
  /** Distance de l'eau douce (m) : elles y vont quand la soif presse, et le trajet se paie. */
  eauLoin = 0;
  readonly suivis = new WeakMap<Animal, Suivi>();

  /** `premier` : premier numéro de ses bêtes ; `voisin` : son pré est à lui, celui du troupeau suivi est dans `Paturage.domaine`. */
  constructor(lieu: Lieu, private readonly rayonTerre: number, graine = 7, nombre = 12, premier = 1, private readonly voisin = false) {
    this.suivant = premier;
    this.graine = graine;
    this.fonder(lieu, nombre);
  }

  private readonly al = (): number => {
    let t = (this.graine = (this.graine + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /** Une douzaine de bêtes adultes, un mâle pour deux femelles. `garde` : une bête qui en fait partie, posée au milieu. */
  fonder(lieu: Lieu, nombre = 12, garde: Animal | null = null): void {
    this.betes = [];
    for (let k = 0; k < nombre; k++) {
      const a = k === 0 && garde ? garde : new Animal(GAZELLE, lieu);
      if (k === 0) a.naitre(lieu);
      else a.marche.poser(this.place(lieu));
      Object.assign(a.vie, { id: this.suivant++, sexe: k % 3 === 1 ? 'm' : 'f', age: k ? 1.5 + 4 * this.al() : 3, generation: 1, mere: null, genes: { ...NEUTRE }, porte: null, lait: 0 });
      a.marche.cap = 6.28 * this.al();
      if (k === 0) a.marche.cap = 0.55;
      a.grandir();
      this.betes.push(a);
    }
    [this.naissances, this.partis, this.arrives, this.horloge, this.reste] = [0, 0, 0, null, 0];
    Object.assign(this.morts, { faim: 0, soif: 0, age: 0, lion: 0, homme: 0 });
  }
  private place(l: Lieu): Lieu {
    const [d, c] = [5 + 14 * Math.sqrt(this.al()), 6.28 * this.al()];
    return avance(l, d * Math.sin(c), d * Math.cos(c), this.rayonTerre);
  }
  /** Tout le troupeau vient autour de ce lieu. */
  rejoindre(l: Lieu, sauf: Animal | null = null): void {
    for (const a of this.betes) if (a !== sauf && !a.mort) {
      a.marche.poser(this.place(l));
      // Ailleurs, rien de ce qui l'effrayait n'est plus là ; ni l'eau qu'elle connaissait.
      Object.assign(a, { frayeur: 0, percu: null, besoin: 'rien', libre: 0, eau: null, souvenir: null, groupe: null, voisines: [] });
    }
  }

  pre(u: Univers): Pre | null { return this.voisin ? this.sien : u.paturage.domaine; }
  poserPre(u: Univers, p: Pre | null): void { if (this.voisin) this.sien = p; else u.paturage.domaine = p; }
  /** Les deux troupeaux échangent leur place : celui qu'on suit est toujours le premier. Personne ne bouge. */
  echanger(u: Univers, b: Troupeau): void {
    const [p, q] = [this.pre(u), b.pre(u)];
    this.poserPre(u, q); b.poserPre(u, p);
    const etat = (t: Troupeau) => ({ betes: t.betes, naissances: t.naissances, partis: t.partis, arrives: t.arrives, eauLoin: t.eauLoin, horloge: t.horloge, reste: t.reste, suivant: t.suivant, morts: { ...t.morts } });
    const [x, y] = [etat(this), etat(b)];
    for (const [t, e] of [[this, y], [b, x]] as const) { const { morts, ...r } = e; Object.assign(t, r); Object.assign(t.morts, morts); t.evenements.length = 0; }
  }
  get vivantes(): Animal[] { return this.betes.filter((a) => !a.mort); }
  entre(a: Animal, b: Lieu): [number, number] {
    const l = a.marche.lieu;
    const dl = b.longitude - l.longitude;
    return [(dl - 2 * Math.PI * Math.round(dl / (2 * Math.PI))) * Math.cos(l.latitude) * this.rayonTerre, (b.latitude - l.latitude) * this.rayonTerre];
  }
  loin(a: Animal, b: Lieu): number { return Math.hypot(...this.entre(a, b)); }
  /** La bête la plus proche de `l` qui vit encore. */
  proche(l: Lieu): Animal | null {
    let r: Animal | null = null;
    for (const a of this.betes) if (!a.mort && (!r || this.loin(a, l) < this.loin(r, l))) r = a;
    return r;
  }

  /** Le pré suit le troupeau : s'il s'éloigne, il trouve de l'herbe neuve d'un côté et garde l'herbe rase de l'autre. */
  private suivrePre(u: Univers): void {
    const v = this.vivantes;
    if (!v.length) return;
    const p = { domaine: this.pre(u) };
    // Le milieu, sans se laisser tirer par une égarée.
    const c = v.map((a) => a.marche.lieu).sort((a, b) => a.latitude - b.latitude)[v.length >> 1];
    const d = p.domaine ? Math.hypot(...this.entre(v[0], p.domaine.lieu)) : Infinity;
    if (p.domaine && d < RAYON * 0.6) return;
    const reste = p.domaine ? p.domaine.reste + (1 - p.domaine.reste) * Math.min(1, d / (2 * RAYON)) : 1;
    this.poserPre(u, { lieu: c, rayon: RAYON, reste });
    u.paturage.version++;
    const x = eauDouce(u, c);
    const loin = x ? null : u.riviereLoin(c, TRAJET);
    this.eauLoin = x ? Math.hypot(x.e, x.n) : loin ? Math.hypot(...this.entre(v[0], loin)) : Infinity;
    // Le troupeau connaît son eau : les petits l'apprennent des autres.
    const ici = x ? avance(c, x.e, x.n, this.rayonTerre) : loin;
    if (ici && this.eauLoin <= TRAJET) for (const a of v) a.souvenir ??= ici;
  }

  /**
   * Le temps du monde a passé. `pres` : les bêtes qui vivent en entier en ce moment, et combien de secondes du monde leur corps a déjà vécues.
   */
  avancer(u: Univers, pres: ReadonlySet<Animal> = new Set(), corps = 0): void {
    const maintenant = u.age * AN + u.systeme.maintenant / JOUR;
    const dt = this.horloge === null ? 0 : maintenant - this.horloge;
    this.horloge = maintenant;
    if (!u.pluies || !this.eveille) return;
    this.suivrePre(u);
    if (dt <= 0) return;
    this.reste = Math.min(this.reste + dt, 3660);
    const p = this.pre(u);
    const v = p && u.vert(p.lieu);
    const l = loisVie(u);
    const T = p ? u.temperatureIci(p.lieu) : 293;
    const elan = p && v ? elanDuMoment(u, p.lieu, v) : { chaud: 0, eau: 0 };
    // Quand les années filent, les astres ne bougent plus à l'image : les saisons, elles, continuent de passer.
    const an = p ? lireCarte(u.pluies.annee, p.lieu.latitude, p.lieu.longitude) : 0;
    const pluies = p && an > 1 ? u.pluies.saisons.map((c) => Math.min(1.6, lireCarte(c, p.lieu.latitude, p.lieu.longitude) / an)) : null;
    const file = u.defile || dt > AN / 8;
    const saison = (jour: number): number => (file ? pluies?.[Math.floor((((jour / AN) % 1) + 1) % 1 * pluies.length)] ?? 0 : elan.chaud * elan.eau);
    const plein = v ? debout(v.pousse) * AIRE * PART * v.herbe : 0;
    const vite = v && v.pousse > 0 ? ((u.registre.valeur('repousse') / 100) * v.pousse) / debout(v.pousse) / AN : 0;
    const lois = loisLignee(u);
    const fin = performance.now() + this.plafond;
    const vecu = corps / JOUR;
    while (this.reste > 0) {
      const h = Math.min(this.pas, this.reste);
      this.reste -= h;
      // Ce que les corps présents ont déjà vécu ne se vit pas deux fois.
      const deja = Math.min(1, vecu / Math.max(dt, 1e-12));
      if (p) p.reste = repousse(Math.max(RAS / 2, p.reste), vite * saison(maintenant - this.reste), h);
      let mange = 0;
      if (this.rangsA <= 0) this.ranger();
      this.rangsA -= h;
      for (const a of this.betes) if (!a.mort) mange += this.journee(u.g, a, pres.has(a) && deja > 0.999 ? 0 : h * (pres.has(a) ? 1 - deja : 1), h, l, T, p && plein > 0 ? Math.max(0, p.reste - RAS) / (1 - RAS) : 0, (v?.eau ?? 0) * 2.5, lois);
      if (p && plein > 0) p.reste = Math.max(RAS, p.reste - mange / plein);
      this.clan?.journees(u, h, pres, deja);
      if (performance.now() > fin) { this.reste = 0; break; }
    }
    // Les morts retournent à la terre en quelques jours.
    this.betes = this.betes.filter((a) => !a.mort || (a.mortDepuis += dt) < 3 && a.viande > 0.2 || pres.has(a) && a.mortDepuis < 30);
    if (p && Math.abs(p.reste - this.vu) > 0.02) [this.vu, u.paturage.version] = [p.reste, u.paturage.version + 1];
    // Elles se retrouvent : loin du regard, personne ne reste seul.
    const c = p?.lieu;
    if (c) for (const a of this.betes) if (!pres.has(a) && this.loin(a, c) > RAYON) a.marche.poser(this.place(c));
  }
  private vu = 1;
  private rangsA = 0;
  /** Qui passe avant qui : une adulte repousse un jeune ; entre adultes, chacune a son caractère. Revu tous les dix jours. */
  private ranger(): void {
    this.rangsA = 10;
    const v = this.vivantes.map((a) => ({ a, f: croissance(a.vie.age / lenteur(a.vie.genes)) * (0.5 + hasard(a.vie.id, 3, 5)) })).sort((x, y) => x.f - y.f);
    v.forEach((x, i) => { x.a.rang = v.length > 1 ? i / (v.length - 1) : 1; });
  }

  /** Une journée, ou une part : `h` jours à manger et à brûler, `tout` jours à vieillir. Rend l'herbe mangée (kg). */
  private journee(g: number, a: Animal, h: number, tout: number, l: ReturnType<typeof loisVie>, T: number, part: number, suc: number, lois: ReturnType<typeof loisLignee>): number {
    const { espece: e, vie } = a;
    const M = e.corps.masse;
    // Affamée, elle bouge moins et brûle moins.
    const calme = Math.min(1, 0.6 + a.energie / e.reserve);
    const depense = calme * (TOUS_LES_JOURS + (vie.porte ? 0.5 : 0) + (vie.lait > 0 ? 1.25 : 0)) * auRepos(M, l) * entretien(vie.genes) * JOUR;
    const mere = vie.age * AN < SEVRAGE * lenteur(vie.genes) ? this.betes.find((b) => b.vie.id === vie.mere && !b.mort) ?? null : null;
    let mange = 0;
    // Une heure passée sans être vue : sa peur est retombée.
    if (h > 0.04) [a.frayeur, a.tenue, a.marche.tire] = [0, null, null];
    if (h > 0 && (a.plaies.length || a.sang < 1)) {
      saigner(a, M, h * JOUR, l.plaies!);
      if (a.sang < 1 - l.plaies!.fatal) { a.mourir('sang'); this.noter(a); return 0; }
      guerir(a, h);
    }
    if (h > 0) {
      if (mere && mere.energie > 0.12 * mere.espece.reserve) a.energie = Math.min(e.reserve, a.energie + 0.4 * depense * h);
      else {
        // Maigre, elle mange plus que le nécessaire, tant que la dent attrape l'herbe.
        const besoin = Math.min(herbeParJour(M, l), 4 * e.panse);
        const faim = (depense / (TOUS_LES_JOURS * auRepos(M, l) * JOUR)) * besoin * (a.energie < 0.85 * e.reserve ? 1.6 : 1);
        // Un pré n'est jamais ras partout : celles qui passent devant prennent les meilleures touffes, les autres ont ce qui reste.
        mange = Math.min(faim, besoin * REPAS * tempsDHerbe(vie.genes) * prise(part ** (2 - 1.7 * a.rang), M / 20)) * h;
        a.energie = Math.min(e.reserve, a.energie + mange * l.digere * 1e6 - depense * h);
      }
      a.assoiffee = mere ? 0 : Math.max(0, a.assoiffee + (eauParJour(M, T, l) * h - mange * suc));
      if (a.assoiffee > 0.4 * e.soif && this.eauLoin <= TRAJET) {
        a.assoiffee = 0;
        a.energie -= 2 * this.eauLoin * parMetre(M, g, l);
      }
      if (a.energie <= 0) return this.mourir(a, 'faim', mange);
      if (a.assoiffee >= e.soif) return this.mourir(a, 'soif', mange);
    }
    vie.age += tout / AN;
    const lent = lenteur(vie.genes);
    a.grandir();
    if (this.al() < risque(vie.age / lent, tout / AN / lent, lois.double)) return this.mourir(a, 'age', mange);
    vie.lait = Math.max(0, vie.lait - tout);
    if (vie.sexe === 'f') this.porter(a, tout, lois);
    return mange;
  }
  private mourir(a: Animal, de: 'faim' | 'soif' | 'age', mange: number): number {
    a.mourir(de);
    this.noter(a);
    return mange;
  }
  /** Une bête est morte, ici ou dans son corps. */
  noter(a: Animal): void { a.note = true; this.morts[a.mort === 'choc' || (a.mort === 'sang' && a.chassee) ? 'homme' : a.mort === 'etouffee' || a.mort === 'sang' ? 'lion' : a.mort!]++; this.evenements.push({ quoi: 'mort', bete: a }); }

  private porter(a: Animal, jours: number, lois: ReturnType<typeof loisLignee>): void {
    const { vie } = a;
    const lent = lenteur(vie.genes);
    if (vie.porte) {
      vie.porte.jours += jours;
      // Trop maigre, elle ne peut plus le porter.
      if (a.energie < 0.25 * a.espece.reserve) return void (vie.porte = null);
      if (vie.porte.jours < lois.gestation * lent) return;
      const petit = new Animal(GAZELLE, avance(a.marche.lieu, 0.7, 0.5, this.rayonTerre));
      Object.assign(petit.vie, { id: this.suivant++, sexe: this.al() < 0.5 ? 'f' : 'm', age: 0, generation: vie.generation + 1, mere: vie.id, genes: heriter(vie.genes, vie.porte.pere, lois.ecart, this.al), porte: null, lait: 0 });
      petit.grandir();
      petit.energie = petit.espece.reserve * 0.6;
      petit.panse = 0.5 * petit.espece.panse;
      [vie.porte, vie.lait] = [null, SEVRAGE * lent];
      a.energie *= 0.9;
      this.betes.push(petit);
      this.naissances++;
      this.evenements.push({ quoi: 'naissance', bete: petit });
      return;
    }
    // Il faut être adulte, assez grasse, avoir fini d'allaiter, et rencontrer un mâle.
    if (vie.age < MURE * lent || vie.lait > 0 || a.energie < 0.6 * a.espece.reserve || this.al() > 1 - Math.exp(-jours / 15)) return;
    const males = this.betes.filter((b) => b.vie.sexe === 'm' && !b.mort && b.vie.age > MURE * lenteur(b.vie.genes));
    // Ils se battent : le plus lourd l'emporte souvent, s'il n'est pas à jeun.
    const [x, y] = [0, 1].map(() => males[Math.floor(this.al() * males.length)]);
    const force = (m: Animal) => (m.espece.corps.masse * (0.3 + m.energie / m.espece.reserve)) ** 3;
    if (x) vie.porte = { jours: 0, pere: (this.al() < force(x) / (force(x) + force(y)) ? x : y).vie.genes };
  }

  /** Ce que les autres apprennent à `a` : la peur se voit, et on n'aime pas être seule. `pres` : celles qui vivent en entier. */
  ecouter(u: Univers, a: Animal, pres: Iterable<Animal>): void {
    if (a.mort) return;
    const air = airIci(u, a.marche.lieu);
    const sens = loisSens(u);
    const petit = a.vie.age * AN < 2 * SEVRAGE;
    const l: { d: number; e: number; n: number; b: Animal }[] = [];
    let mere: { d: number; e: number; n: number } | null = null;
    for (const b of pres) {
      if (b === a || b.mort) continue;
      const [e, n] = this.entre(a, b.marche.lieu);
      const x = { d: Math.hypot(e, n), e, n, b };
      l.push(x);
      if (petit && b.vie.id === a.vie.mere) mere = x;
      if (b.besoin !== 'peur' || b.frayeur <= a.frayeur) continue;
      const vu: Autre = { e, n, v: [b.marche.v[0], b.marche.v[1]], taille: b.espece.corps.taille };
      const p = percevoir(vu, a.marche.cap, a.occupation === 'broute', air, sens);
      if (p) a.alarmer((u.registre.valeur('contagion') / 100) * b.frayeur, b.marche.cap);
    }
    a.groupe = null;
    const k = mere ? [mere] : l.sort((x, y) => x.d - y.d).slice(0, 6);
    if (!k.length) return;
    const [e, n] = [k.reduce((s, x) => s + x.e, 0) / k.length, k.reduce((s, x) => s + x.n, 0) / k.length];
    a.groupe = { cap: Math.atan2(e, -n), loin: Math.hypot(e, n), confort: mere ? 2.5 : u.registre.valeur('groupe') };
    // Pas d'épaule contre épaule : on ne broute pas la touffe d'une voisine.
    a.voisines = l.filter((x) => x.d < 6).map((x) => ({ e: x.e, n: x.n }));
  }

  /** Relit ce que la bête perçoit, quatre fois par seconde. */
  lire(u: Univers, a: Animal, temps: number, autre: Autre | null | readonly Autre[], pres: Iterable<Animal>): Suivi {
    let s = this.suivis.get(a);
    const saute = !!s && this.loin(a, s.ou) > 20;
    if (saute) a.frayeur = 0;
    if (!s || saute || temps - s.lue > 0.25 || temps < s.lue) {
      s = { table: tableDe(u, a.marche.lieu, a.marche.cap, autre, a), lue: s && !saute ? temps : temps - 0.25 * this.al(), ou: a.marche.lieu };
      this.suivis.set(a, s);
      this.ecouter(u, a, pres);
    }
    if (a.mort && !a.note) this.noter(a);
    return s;
  }

  /** Le troupeau en nombres. */
  bilan(): { vivantes: number; petits: number; generation: number; genes: Genes } {
    const v = this.vivantes;
    const m = { ...NEUTRE };
    for (const t of Object.keys(m) as (keyof Genes)[]) m[t] = v.length ? v.reduce((s, a) => s + a.vie.genes[t], 0) / v.length : 1;
    return { vivantes: v.length, petits: v.filter((a) => a.vie.age < MURE * lenteur(a.vie.genes)).length, generation: v.reduce((s, a) => Math.max(s, a.vie.generation), 0), genes: m };
  }
}
