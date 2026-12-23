import { Homme } from './homme';
import { GAZELLE, Animal, auRepos, lirePlaies, loisVie, tableDe, type Espece, type LoisVie, type Table } from './animal';
import { entretien, vainqueur, heriter, lenteur, loisLignee, risque } from './lignee';
import { avance, IMMOBILE, type Ordre } from './marche';
import { ecart, percevoir, type Air, type Autre, type LoisSens } from './sens';
import { RAYON, type Evenement, type Troupeau } from './troupeau';
import type { Lecture, Maillon } from './pourquoi';
import type { Lieu, Univers } from './univers';

/**
 * Le lion (VISION.md phase 3, étape 5), sans affichage : le même corps vivant que la gazelle, avec d'autres chiffres, une autre nourriture
 * et une autre tête. Rien ne dit s'il réussit : il part plus fort qu'elle, elle court plus vite et plus longtemps, l'herbe le cache, le vent le trahit.
 * Une proie rejointe est tenue par une force ; serrée à la gorge, elle manque d'oxygène. Elle se débat, et ses cornes peuvent le blesser.
 */
/**
 * Lionne d'Afrique. Masse, taille, course (54 km/h) : ordres de grandeur connus ; au départ elle gagne 9,5 m/s chaque seconde, une gazelle de Thomson 4,5 (Elliott, 1977).
 * Cœur petit pour sa taille : elle s'essouffle en deux cents mètres. `panse` : la chair que porte son estomac.
 */
export const LIONNE: Espece = {
  nom: 'Lionne',
  corps: { masse: 126, jambe: 0.86, taille: 1.05, profond: 0.6, largeur: 0.22, surface: 0.4, densite: 0.95, course: 15, poussee: 9.5, nage: 1.6, elan: 1.3, prevoit: 1 },
  coeurMax: 3, credit: 500, panse: 20, bouchee: 0.005, reserve: 4e8, soif: 18, gorgee: 0.12,
  rythme: { ne: 0.011, pousse: 1.3, adulte: 5 },
};
/** Le mâle : moitié plus lourd. */
export const LION: Espece = { ...LIONNE, nom: 'Lion', corps: { ...LIONNE.corps, masse: 190, jambe: 0.92, taille: 1.2, surface: 0.52, largeur: 0.25, course: 14 }, panse: 30, bouchee: 0.007, reserve: 6e8, soif: 27, gorgee: 0.16 };

/** D'un corps à l'autre, la distance où une patte accroche (m) ; où il la tient. */
const PORTEE = 1.25;
const TENUE = 0.75;
/** Elle charge à cette distance si rien ne l'a trahie (m) : apprise par essais, comme le font les jeunes. */
export const CHARGE = 13;
const AN = 365.25;
const JOUR = 86400;

export interface Proie { bete: Animal; loin: number; e: number; n: number; /** Elle regarde vers ici, sur ses gardes. */ mefiante: boolean }

export class Lion extends Animal {
  /** À ras de terre dans l'herbe ; couché, au repos. */
  tapi = false;
  couche = false;
  proie: Proie | null = null;
  carcasse: { bete: Animal; loin: number; cap: number } | null = null;
  /** Celle qu'il tient. */
  tient: Animal | null = null;
  /** Ce que la loi du moment donne à sa course : 1, le monde réel. */
  allure = 1;
  /** Le vent du lieu : s'il va de lui à sa proie, il le trahit. */
  vent: [number, number] = [0, 0];
  private contre = 0;
  /** Secondes à attendre, figé. */
  private attente = 0;
  private pas = 0;

  /** Ce qu'il endure avant de lâcher prise (J) : la douleur s'oublie en quelques secondes. */
  private mal = 0;
  encaisser(energie: number, profond: number): void {
    super.encaisser(energie, profond);
    this.mal += energie;
    if (this.tient && (profond > 0.04 || this.mal > 120)) this.lacher();
  }
  grandir(): void { super.grandir(); this.espece.corps.course *= this.allure ?? 1; }
  naitre(l: Lieu): void { super.naitre(l); Object.assign(this, { tapi: false, couche: false, proie: null, carcasse: null, tient: null }); }
  avancer(...a: Parameters<Animal['avancer']>): void {
    this.pas = a[0];
    this.mal *= Math.exp(-a[0] / 5);
    const menee = !!(a[2].est || a[2].nord);
    if (menee || this.mort) this.tapi = this.couche = false;
    super.avancer(...a);
    if (this.mort) this.lacher();
  }
  lacher(): void {
    const p = this.tient;
    if (p) [p.tenue, p.marche.tire] = [null, null];
    [this.tient, this.marche.tire] = [null, null];
  }
  protected force(l: LoisVie): number { return l.viande ?? 6; }
  protected manger(monde: number): void {
    const c = this.carcasse?.bete;
    if (this.occupation !== 'mange' || !c) return;
    const x = Math.max(0, Math.min(this.espece.panse - this.panse, c.viande, this.espece.bouchee * monde));
    c.viande -= x;
    this.panse += x;
    // La chair est faite d'eau aux deux tiers.
    this.assoiffee = Math.max(0, this.assoiffee - 0.65 * x);
  }

  protected seule(g: number, t: Table, l: LoisVie): Ordre {
    const { marche } = this;
    const avant = this.besoin;
    const M = this.espece.corps.masse;
    [this.tapi, this.couche] = [false, false];
    const rien = (b: typeof avant, o: typeof this.occupation = 'repos'): Ordre => { [this.besoin, this.occupation] = [b, o]; return IMMOBILE; };
    const aller = (b: typeof avant, c: number, part: number, courir = false): Ordre => { this.besoin = b; return { est: part * Math.sin(c), nord: -part * Math.cos(c), courir, sauter: false, limite: this.limite(g, l) }; };
    if (this.tient) return rien('tient');
    if (this.frayeur > (avant === 'peur' ? 0.45 : 0.999)) return aller('peur', this.fuite, 1, true);
    if (this.libre < 1.2 || !marche.auSol) return rien('rien');
    const { soif, faim } = this.pressions();
    // Une course commencée va au bout de son souffle, ou de son espoir.
    const p = this.proie;
    const vite = Math.hypot(...marche.v);
    if (p && avant === 'chasse' && vite > 3 && this.haleine > 0.35 && p.loin < 45) return this.courser(p, aller);
    if (this.dette > (avant === 'souffle' ? 0.05 : 0.25) * this.espece.credit * M) return rien('souffle');
    if (t.boire && this.assoiffee > (this.occupation === 'boit' ? 0.01 : 0.25 * this.espece.soif * 0.6)) { this.souvenir = marche.lieu; return rien('soif', 'boit'); }
    const c = this.carcasse;
    if (c && this.panse < (this.occupation === 'mange' ? 0.98 : 0.75) * this.espece.panse) {
      if (c.loin < 1.3) { if (vite < 0.3) marche.cap += 0.1 * ecart(c.cap, marche.cap); return rien('faim', 'mange'); }
      return aller('faim', c.cap, 1, c.loin > 25);
    }
    if (t.eau && soif > (avant === 'soif' ? 0.8 : 1) && soif > faim) return aller('soif', marche.devantEau ? marche.cap : t.eau.cap, 1);
    if (p && faim > (avant === 'chasse' ? 0.35 : 0.5)) return this.approcher(p, aller);
    const x = this.groupe;
    if (x && x.loin > x.confort * (avant === 'groupe' ? 0.6 : 1.5)) return aller('groupe', x.cap, 1);
    // Rassasié, ou sans rien en vue : il se couche. Un lion dort vingt heures par jour.
    this.couche = vite < 0.2;
    return rien('rien');
  }
  /** Vers là où elle sera, pas là où elle est. */
  private courser(p: Proie, aller: (b: 'chasse', c: number, part: number, courir: boolean) => Ordre): Ordre {
    const t = Math.min(1.2, p.loin / Math.max(4, Math.hypot(...this.marche.v)));
    const [e, n] = [p.e + p.bete.marche.v[0] * t, p.n + p.bete.marche.v[1] * t];
    return aller('chasse', Math.atan2(e, -n), 1, true);
  }
  /** À l'affût : droit vers elle de loin, tapi de près, figé dès qu'elle regarde. */
  private approcher(p: Proie, aller: (b: 'chasse', c: number, part: number, courir: boolean) => Ordre): Ordre {
    const cap = Math.atan2(p.e, -p.n);
    if (p.bete.besoin === 'peur' ? p.loin < 22 : p.loin < CHARGE) return this.courser(p, aller);
    // Le vent dans le dos porterait son odeur : il fait le tour, assez loin pour ne pas inquiéter.
    const v = Math.hypot(...this.vent);
    const dos = v > 0.2 ? (p.e * this.vent[0] + p.n * this.vent[1]) / (p.loin * v) : -1;
    if (dos > (this.contre ? 0.3 : 0.75) && p.loin > 22) {
      this.contre ||= p.e * this.vent[1] - p.n * this.vent[0] > 0 ? -1 : 1;
      return aller('chasse', cap + this.contre * (p.loin < 90 ? 1.9 : 1.3), 1, false);
    }
    this.contre = 0;
    if (p.loin > 70) return aller('chasse', cap, 1, false);
    this.tapi = true;
    this.attente = p.mefiante ? 3 : Math.max(0, this.attente - this.pas);
    if (this.attente > 0) { [this.besoin, this.occupation] = ['chasse', 'repos']; return IMMOBILE; }
    return aller('chasse', cap, 0.45, false);
  }
}

/** Ce qu'il pèse dans un combat : sa masse, et ce qu'il lui reste de forces. */
const force = (a: Animal): number => a.espece.corps.masse * (0.3 + a.energie / a.espece.reserve);
/** Territoire d'un clan (m²) : cinquante km² ; de vingt à quatre cents dans la réalité, selon le gibier. Le pré du troupeau en est un échantillon. */
export const TERRITOIRE = 5e7;
const PRE = Math.PI * RAYON * RAYON;
/** Une chasse par quatre heures au plus ; une lionne en marche trouve ce qui est à deux cents mètres d'elle, huit kilomètres par jour. */
const ESSAI = 1 / 6;
const FOUILLE = 3.2e6;
/** Réussite d'une lionne seule, et ce qu'y ajoute une seconde : comptées sur 132 chasses jouées corps contre corps, 9 prises sur 66 et 17 sur 66. Schaller (1972) a vu environ 17 % et 30 %. */
export const CHANCE = 0.14;
const SECONDE = 0.85;
/**
 * Ce qu'une proie change à la chance de prise, compté sur près de mille chasses corps contre corps (deux lionnes, sept minutes) :
 *  - prises 34 % du temps ; 24 % si elle voit deux fois et demie plus fin, 30 % si ses pattes sont un tiers plus longues ; sa masse n'y change rien ;
 *  - sa peur a deux seuils : au-dessous de la moitié elle se laisse approcher (81 %), au-dessus du double elle part avant l'affût (1 %) ; entre les deux, rien ne change.
 * Des pattes de lion quatre dixièmes plus longues : 64 %. C'est lui qui gagne au départ, d'où le cube de sa vitesse.
 */
export const facile = (a: Animal): number => {
  const { oeil, peur } = a.vie.genes;
  return (GAZELLE.corps.course / a.espece.corps.course) * oeil ** -0.35 * (1 + 2.3 / (1 + (peur / 0.42) ** 12)) / (1 + (peur / 2.2) ** 16);
};
/** Par jour : une jeune lionne sur trois est partie au bout de trois ans. */
const UN_TIERS = -Math.log(2 / 3) / (3 * AN);
const PORTEE_PETITS = 110 / 165;
const MURE = 3;
const SEVRAGE = 210;
/** Un corps vieillit d'autant plus lentement qu'il est lourd. */
const LENT = (LIONNE.corps.masse / 20) ** 0.25;

export class Clan {
  betes: Lion[] = [];
  /** Partis seuls : ils vivent ailleurs, et peuvent revenir. */
  errants: Lion[] = [];
  readonly evenements: (Evenement | { quoi: 'prise' | 'rate' | 'corne' | 'griffe'; bete: Animal; lion: Lion })[] = [];
  naissances = 0;
  readonly morts = { faim: 0, soif: 0, age: 0, blessure: 0 };
  /** Errants morts loin d'ici. */
  partis = 0;
  /** Proies prises, courses lancées puis perdues, corps contre corps. */
  prises = 0;
  ratees = 0;
  private suivant = 100000;
  private graine: number;
  private readonly suivis = new WeakMap<Lion, { table: Table; lue: number; ou: Lieu }>();

  /** Venus d'autres clans, et partis chez eux (voisins.ts). */
  venus = 0;
  alles = 0;
  /** Les troupeaux de son territoire que l'on suit en entier. */
  prairies: () => Troupeau[];
  /** Gazelles par m² sur tout le territoire, quand on suit assez de prés pour le savoir (voisins.ts). */
  densite: (() => number) | null = null;
  /** Celui qu'on suit ne s'en va pas. */
  suivi: Animal | null = null;
  private centre: Lieu | null = null;
  /** Un clan `voisin` chasse sur ses terres, tenues pour semblables aux nôtres : ce qu'il y prend ne manque pas ici. */
  constructor(private readonly troupeau: Troupeau, private readonly rayonTerre: number, graine = 11, private readonly voisin = false, premier = 100000) {
    [this.graine, this.suivant, this.prairies] = [graine, premier, () => [troupeau]];
    if (!voisin) troupeau.clan = this;
  }
  private readonly al = (): number => { this.graine = (this.graine * 16807) % 2147483647; return this.graine / 2147483647; };

  get vivants(): Lion[] { return this.betes.filter((a) => !a.mort); }
  private autour(l: Lieu, de: number): Lieu { const [d, c] = [de * Math.sqrt(0.2 + this.al()), 6.28 * this.al()]; return avance(l, d * Math.sin(c), d * Math.cos(c), this.rayonTerre); }
  private nouveau(sexe: 'f' | 'm', l: Lieu): Lion {
    const a = new Lion(sexe === 'm' ? LION : LIONNE, l);
    Object.assign(a.vie, { id: this.suivant++, sexe });
    return a;
  }
  /** Un mâle et trois lionnes, déjà affamés. */
  fonder(l: Lieu): void {
    [this.betes, this.errants, this.naissances, this.prises, this.ratees, this.partis, this.venus, this.alles, this.centre] = [[], [], 0, 0, 0, 0, 0, 0, l];
    Object.assign(this.morts, { faim: 0, soif: 0, age: 0, blessure: 0 });
    for (const [k, s] of (['f', 'f', 'f', 'm'] as const).entries()) {
      const a = this.nouveau(s, k ? this.autour(l, 9) : l);
      a.vie.age = k === 3 ? 5.5 : 4 + 2 * this.al();
      a.grandir();
      a.panse = (0.15 + 0.12 * k) * a.espece.panse;
      this.betes.push(a);
    }
  }
  /** Tout le clan vient ici. */
  rejoindre(l: Lieu, sauf: Lion | null = null): void {
    for (const a of this.vivants) if (a !== sauf) { a.lacher(); a.marche.poser(this.autour(l, 9)); Object.assign(a, { besoin: 'rien', proie: null, carcasse: null, frayeur: 0, percu: null, eau: null, souvenir: null }); }
  }
  bilan(): { vivants: number; petits: number; generation: number } {
    const v = this.vivants;
    return { vivants: v.length, petits: v.filter((a) => a.vie.age < MURE).length, generation: v.reduce((s, a) => Math.max(s, a.vie.generation), 0) };
  }

  /** Si la loi de leur course change, leurs corps changent aussitôt. */
  accorder(u: Univers): void {
    const x = u.registre.valeur('lionVite') / 15;
    for (const a of this.betes) if (a.allure !== x) { a.allure = x; a.grandir(); }
  }

  // --- Près du regard : des corps ---

  /** Ce qu'une gazelle perçoit d'eux. */
  pour(a: Animal, pres: Iterable<Animal>, course: number): Autre[] {
    const r: Autre[] = [];
    for (const b of pres) if (b instanceof Lion && !b.mort) {
      const [e, n] = this.troupeau.entre(a, b.marche.lieu);
      if (Math.hypot(e, n) > 600) continue;
      const bas = b.tapi || b.couche;
      // Couché de tout son long, il n'est pas près de bondir ; elle le voit et s'en tient à distance, sans fuir.
      r.push({ e, n, v: [b.marche.v[0], b.marche.v[1]], taille: b.espece.corps.taille * (bas ? 0.45 : 1), tapi: bas, elan: b.couche || b.besoin === 'tient' || b.occupation === 'mange' ? 0.3 * course : course });
    }
    return r;
  }
  /** Quatre fois par seconde : ce que le lion voit, et ce qu'il choisit. */
  lire(u: Univers, a: Lion, temps: number, homme: Autre | null, pres: readonly Animal[], air: Air, sens: LoisSens): Table {
    let s = this.suivis.get(a);
    const saute = !!s && this.troupeau.loin(a, s.ou) > 25;
    if (!s || saute || temps - s.lue > 0.25 || temps < s.lue) {
      const table = tableDe(u, a.marche.lieu, a.marche.cap, homme, a);
      // Il craint peu : une seconde d'avance lui suffit.
      if (table.sens) table.sens.peur *= 0.25;
      s = { table: { ...table, touffe: null, herbe: 0 }, lue: temps, ou: a.marche.lieu };
      this.suivis.set(a, s);
      this.chercher(a, pres, air, sens);
    }
    this.situer(a);
    if (a.mort && !a.note) this.noter(a);
    return s.table;
  }
  /** Où en est ce qu'il poursuit, à chaque image. */
  private situer(a: Lion): void {
    const p = a.proie;
    if (p) { [p.e, p.n] = this.troupeau.entre(a, p.bete.marche.lieu); p.loin = Math.hypot(p.e, p.n); if (p.bete.mort) a.proie = null; }
    const c = a.carcasse;
    if (c) { const [e, n] = this.troupeau.entre(a, c.bete.marche.lieu); [c.loin, c.cap] = [Math.hypot(e, n), Math.atan2(e, -n)]; if (c.bete.viande < 0.2) a.carcasse = null; }
  }
  private chercher(a: Lion, pres: readonly Animal[], air: Air, sens: LoisSens): void {
    [a.carcasse, a.vent] = [null, air.vent];
    let [mieux, note] = [null as Proie | null, 0];
    let mort = 400;
    const clan: { e: number; n: number; d: number }[] = [];
    for (const b of pres) {
      if (b === a) continue;
      const [e, n] = this.troupeau.entre(a, b.marche.lieu);
      const loin = Math.hypot(e, n);
      if (b instanceof Lion) { if (!b.mort) clan.push({ e, n, d: loin }); continue; }
      if (b.mort) { if (b.viande > 0.2 && loin < mort) { mort = loin; a.carcasse = { bete: b, loin, cap: Math.atan2(e, -n) }; } continue; }
      if (b.tenue && b.tenue !== a) continue;
      if (!percevoir({ e, n, v: [b.marche.v[0], b.marche.v[1]], taille: b.espece.corps.taille }, a.marche.cap, false, air, sens)) continue;
      if (b instanceof Homme) {
        // Ses yeux regardent devant : seul celui qu'il fixe se fige. Les autres font le tour.
        // L'humain n'est pas son gibier : il faut une vraie faim, plus encore de jour, et aucun feu près de lui.
        const creux = 1 - a.panse / a.espece.panse;
        if (b.feu || creux < (air.lumiere < 0.4 ? 0.55 : 0.75) || loin > 120) continue;
      }
      // La plus proche, et de préférence celle qui court mal : un petit, une vieille, une blessée.
      const x = (a.proie?.bete === b ? 1.4 : 1) * (b instanceof Homme ? 0.7 : 1.4 - Math.min(1, b.limite(9.81, LOIS) / 22)) / (loin + 15);
      if (x > note) [note, mieux] = [x, { bete: b, loin, e, n, mefiante: b instanceof Homme ? loin < 50 && Math.abs(ecart(Math.atan2(-e, n), b.marche.cap)) < 1.1 : (b.besoin === 'garde' || b.frayeur > 0.3) && Math.abs(ecart(Math.atan2(-e, n), b.marche.cap)) < 2 }];
    }
    // Les petits suivent et regardent : ils ne chassent pas avant deux ans.
    a.proie = a.vie.age < 2 ? null : mieux;
    a.voisines = clan.filter((x) => x.d < 5).map((x) => ({ e: x.e, n: x.n }));
    const k = clan.sort((x, y) => x.d - y.d).slice(0, 3);
    const [e, n] = [0, 1].map((i) => k.reduce((q, x) => q + (i ? x.n : x.e), 0) / Math.max(1, k.length));
    a.groupe = k.length ? { cap: Math.atan2(e, -n), loin: Math.hypot(e, n), confort: 14 } : null;
  }

  /** Griffes, crocs, cornes : ce qui se passe quand deux corps se touchent. */
  corps(u: Univers, dt: number, pres: readonly Animal[]): void {
    if (dt <= 0) return;
    const l = loisVie(u).plaies!;
    for (const a of pres) {
      if (!(a instanceof Lion) || a.mort) continue;
      if (a.tient) { this.tenir(a, a.tient, dt, l); continue; }
      if (Math.hypot(...a.marche.v) < 3 || (a.besoin !== 'chasse' && a.libre > 0.5)) continue;
      for (const b of pres) {
        if (b instanceof Lion || b.mort || b.tenue) continue;
        const [e, n] = this.troupeau.entre(a, b.marche.lieu);
        if (Math.hypot(e, n) > PORTEE * Math.cbrt(a.espece.corps.masse / 126)) continue;
        // Sa patte (3 kg) frappe à 8 m/s ; quand les deux corps vont à des vitesses trop différentes, elle griffe et n'accroche pas.
        const dv = Math.hypot(a.marche.v[0] - b.marche.v[0], a.marche.v[1] - b.marche.v[1]);
        b.blesser('croupe', 0.5 * 3 * (8 + dv) ** 2 * (a.espece.corps.masse / 126), 0.04, l);
        b.alarmer(1.2, a.marche.cap);
        if (this.al() < Math.exp(-dv / 9)) {
          [a.tient, b.tenue] = [b, a];
          b.blesser('gorge', 0.5 * 4 * 25, 0.03, l);
          this.evenements.push({ quoi: 'prise', bete: b, lion: a });
        } else {
          // Le coup manqué le déséquilibre.
          for (const i of [0, 1]) a.marche.v[i] *= 0.4;
          this.evenements.push({ quoi: 'griffe', bete: b, lion: a });
        }
        break;
      }
    }
  }
  /** Il la tient : une force entre eux, la même sur les deux corps, en sens contraire. */
  private tenir(a: Lion, b: Animal, dt: number, l: NonNullable<LoisVie['plaies']>): void {
    if (b.mort || b.tenue !== a) { a.lacher(); if (b.mort && !(b instanceof Homme)) this.prises++; return; }
    const [e, n] = this.troupeau.entre(a, b.marche.lieu);
    const d = Math.max(0.05, Math.hypot(e, n));
    const [M, m] = [a.espece.corps.masse, b.espece.corps.masse];
    const [ve, vn] = [b.marche.v[0] - a.marche.v[0], b.marche.v[1] - a.marche.v[1]];
    // Debout, l'humain est plus haut que lui : il le tient de face, à bout de pattes.
    const face = b instanceof Homme;
    if (face) a.marche.cap += ecart(Math.atan2(e, -n), a.marche.cap) * Math.min(1, 6 * dt);
    const veut = (TENUE + (face ? 0.45 : 0) - d) / 0.25;
    // La force que ses pattes peuvent tenir : une fois et demie son poids.
    const pas = Math.max(dt, 0.12);
    let F = [((e / d) * veut - ve) / pas, ((n / d) * veut - vn) / pas].map((x) => (x * M * m) / (M + m));
    const fort = Math.hypot(...F);
    const max = 1.5 * M * 9.81;
    if (fort > max) F = F.map((x) => (x * max) / fort);
    b.marche.tire = [F[0] / m, F[1] / m];
    a.marche.tire = [-F[0] / M, -F[1] / M];
    if (d > 4) { a.lacher(); this.ratees++; return; }
    // Elle donne de la tête : un coup de corne tous les quarts de minute, au tiers de sa masse, à quatre mètres par seconde.
    if (b.cornes && b.vie.age > 0.7 && this.al() < dt * 0.06 * b.haleine) {
      const p = a.blesser('flanc', 0.5 * (m / 3) * 16, 0.25, l);
      if (p > 0.002) this.evenements.push({ quoi: 'corne', bete: b, lion: a });
      // Une corne profonde lui fait lâcher prise.
      if (p > 0.05) { a.lacher(); this.ratees++; }
    }
  }
  private noter(a: Lion): void {
    a.note = true;
    this.morts[a.mort === 'faim' || a.mort === 'soif' || a.mort === 'age' ? a.mort : 'blessure']++;
    this.evenements.push({ quoi: 'mort', bete: a });
  }

  // --- Loin, ou quand le temps file : des journées ---

  /** `h` jours. Le troupeau suivi est un échantillon du territoire : une proie prise l'est ici une fois sur autant qu'il y a de prés. */
  journees(u: Univers, h: number, pres: ReadonlySet<Animal>, deja: number): void {
    if (!this.betes.length) return this.passages(h);
    const l = loisVie(u);
    const lois = loisLignee(u);
    this.accorder(u);
    const seuls = this.vivants.filter((a) => !pres.has(a) || deja < 0.999);
    const reste = (a: Lion) => h * (pres.has(a) ? 1 - deja : 1);
    // --- Chasser ensemble ---
    const chasseurs = seuls.filter((a) => a.vie.age > 2);
    const prairies = this.prairies();
    const gibier = prairies.flatMap((t) => t.vivantes);
    const aire = PRE * prairies.length;
    if (chasseurs.length && gibier.length) {
      const part = Math.max(...chasseurs.map(reste));
      const faim = chasseurs.reduce((s, a) => s + 1 - a.energie / a.espece.reserve, 0) / chasseurs.length;
      const essais = (Math.min(1, 0.15 + 2.5 * faim) * part) * Math.sqrt(chasseurs.length) / (ESSAI + 1 / (FOUILLE * ((this.densite?.() ?? gibier.length / aire) / 12)));
      // Nombreux, ils se séparent par deux ; mais ils se gênent, et le gibier du coin se méfie : quatre fois plus, deux fois plus de chasses.
      const ensemble = 1 + SECONDE * (Math.min(2, chasseurs.length) - 1);
      const vite = chasseurs.reduce((s, a) => s + a.espece.corps.course, 0) / chasseurs.length;
      const M = LIONNE.corps;
      for (let n = Math.floor(essais) + (this.al() < essais % 1 ? 1 : 0); n > 0; n--) {
        // De quelques-unes qu'ils approchent, ils prennent celle qui court et voit le moins bien.
        const choix = [0, 1, 2].map(() => gibier[Math.floor(this.al() * gibier.length)]).filter((a) => !a.mort);
        if (!choix.length) break;
        const b = choix.reduce((x, y) => (facile(y) > facile(x) ? y : x));
        const p = CHANCE * ensemble * (vite / M.course) ** 3 * facile(b);
        if (this.al() > Math.min(0.9, p)) continue;
        this.partager(seuls, 0.6 * b.espece.corps.masse, l);
        if (!this.voisin && this.al() < aire / TERRITOIRE && !pres.has(b)) { b.mourir('lion'); b.viande = 0; (prairies.find((t) => t.betes.includes(b)) ?? this.troupeau).noter(b); }
      }
    }
    // --- Vivre ---
    for (const a of this.vivants) this.vivre(a, reste(a), h, l, lois);
    this.passages(h);
    this.betes = this.betes.filter((a) => !a.mort || (a.mortDepuis += h) < 3 || (pres.has(a) && a.mortDepuis < 30));
  }
  /** Tous tirent en même temps : le plus lourd et le plus affamé arrachent davantage. */
  private partager(tous: Lion[], viande: number, l: LoisVie): void {
    const table = tous.filter((x) => x.vie.age > 0.5).map((a) => ({ a, w: a.espece.corps.masse ** 1.2 * (1 - a.energie / a.espece.reserve + 0.02) }));
    const w = table.reduce((q, x) => q + x.w, 0);
    for (const x of table) x.a.energie = Math.min(x.a.espece.reserve, x.a.energie + Math.min(x.a.espece.panse, (viande * x.w) / w) * (l.viande ?? 6) * 1e6);
  }
  private vivre(a: Lion, h: number, tout: number, l: LoisVie, lois: ReturnType<typeof loisLignee>): void {
    const { vie, espece: e } = a;
    const M = e.corps.masse;
    if (h > 0.04) { [a.frayeur, a.proie] = [0, null]; a.lacher(); a.assoiffee = 0; }
    if (h > 0) {
      const mere = vie.age * AN < SEVRAGE ? this.betes.find((b) => b.vie.id === vie.mere && !b.mort) : null;
      // Il dort beaucoup : le double du repos ; allaiter coûte la moitié en plus. La panse pleine se digère.
      const digere = a.panse * (1 - Math.exp(-h * 1.2));
      a.panse -= digere;
      a.energie = Math.min(e.reserve, a.energie + digere * (l.viande ?? 6) * 1e6 - (2 + (vie.lait > 0 ? 1 : 0)) * Math.min(1, 0.6 + a.energie / e.reserve) * auRepos(M, l) * entretien(vie.genes) * JOUR * h * (mere && mere.energie > 0.1 * mere.espece.reserve ? -0.5 : 1));
      if (a.plaies.length || a.sang < 1) a.reposer(h, l);
      if (a.energie <= 0) { a.mourir('faim'); return this.noter(a); }
      if (a.sang < 1 - l.plaies!.fatal) { a.mourir('sang'); return this.noter(a); }
    }
    vie.age += tout / AN;
    a.grandir();
    if (this.al() < risque(vie.age / LENT, tout / AN / LENT, lois.double)) { a.mourir('age'); return this.noter(a); }
    vie.lait = Math.max(0, vie.lait - tout);
    if (vie.sexe !== 'f') return;
    if (vie.porte) {
      vie.porte.jours += tout;
      if (a.energie < 0.15 * e.reserve) return void (vie.porte = null);
      if (vie.porte.jours < lois.gestation * PORTEE_PETITS * lenteur(vie.genes)) return;
      const pere = vie.porte.pere;
      for (let n = 1 + Math.floor(3 * this.al()); n > 0; n--) {
        const p = this.nouveau(this.al() < 0.5 ? 'f' : 'm', this.autour(a.marche.lieu, 2));
        Object.assign(p.vie, { age: 0, generation: vie.generation + 1, mere: vie.id, genes: heriter(vie.genes, pere, lois.ecart, this.al) });
        p.grandir();
        [p.energie, p.panse] = [0.6 * p.espece.reserve, 0];
        this.betes.push(p);
        this.naissances++;
        this.evenements.push({ quoi: 'naissance', bete: p });
      }
      [vie.porte, vie.lait] = [null, SEVRAGE];
      return;
    }
    // Tant qu'un petit la suit encore, elle n'en refait pas.
    if (vie.age < MURE || a.energie < 0.8 * e.reserve || this.al() > 1 - Math.exp(-tout / 60) || this.betes.some((b) => !b.mort && b.vie.mere === vie.id && b.vie.age < 1.5)) return;
    const m = vainqueur(this.betes.filter((b) => b.vie.sexe === 'm' && !b.mort && b.vie.age > MURE), force, this.al);
    if (m) vie.porte = { jours: 0, pere: m.vie.genes };
  }
  /** Un jeune mâle quitte le clan de son père ; quand la place est libre, un errant la prend. Personne n'est créé : ce sont les mêmes. */
  private passages(h: number): void {
    const v = this.vivants;
    if (v.length) this.centre = v[0].marche.lieu;
    // Déjà parti ce jour-là, il ne repart pas : le retirer deux fois en effacerait un autre.
    const part = (a: Lion) => { if (a === this.suivi || !this.betes.includes(a)) return; a.lacher(); this.betes.splice(this.betes.indexOf(a), 1); this.errants.push(a); };
    const maitre = v.filter((a) => a.vie.sexe === 'm' && a.vie.age > 4);
    for (const a of v) if (a.vie.sexe === 'm' && a.vie.age > MURE && a.vie.age < 4 && maitre.length && this.al() < h / 90) part(a);
    // De jeunes sœurs s'en vont ensemble chercher des terres libres : quand elles ont faim, et sinon une sur trois avant cinq ans (Pusey et Packer, 1987). Sans elles, une terre vidée le resterait.
    const adultes = v.filter((a) => a.vie.sexe === 'f' && a.vie.age > MURE);
    const soeurs = adultes.filter((a) => a.vie.age < 5 && !a.vie.porte && a.vie.lait <= 0);
    const faim = soeurs.some((a) => a.energie < 0.5 * a.espece.reserve);
    if (soeurs.length && adultes.length > soeurs.length && this.al() < h * (faim ? 1 / 90 : UN_TIERS)) soeurs.forEach(part);
    // Une terre sans lionne ne retient pas un mâle : il repart en chercher.
    if (!v.some((a) => a.vie.sexe === 'f')) for (const a of v) if (a.vie.sexe === 'm' && a.vie.age > MURE && this.al() < h / 90) part(a);
    for (const a of this.errants) {
      a.vie.age += h / AN;
      a.grandir();
      // Seul, il mange moins souvent et se bat : un sur cinq n'y survit pas, chaque année.
      if (this.al() < (0.2 * h) / AN || this.al() < risque(a.vie.age / LENT, h / AN / LENT, 2)) a.mourir('age');
    }
    const n = this.errants.length;
    this.errants = this.errants.filter((a) => !a.mort);
    this.partis += n - this.errants.length;
    const entrer = (a: Lion) => {
      this.errants.splice(this.errants.indexOf(a), 1);
      a.energie = 0.6 * a.espece.reserve;
      a.marche.poser(this.autour(this.centre ?? a.marche.lieu, 12));
      this.betes.push(a);
    };
    const [males, femelles] = (['m', 'f'] as const).map((s) => this.errants.filter((a) => a.vie.sexe === s));
    if (!maitre.length && males.length && v.length && this.al() < h / 60) entrer(vainqueur(males, (a) => a.espece.corps.masse, this.al)!);
    // Une terre sans lionnes : celles qui passent s'y installent.
    if (femelles.length && !v.some((a) => a.vie.sexe === 'f') && this.al() < h / 60) femelles.forEach(entrer);
  }
}
/** La hâte d'une proie à fuir se juge à l'œil, pas à la loi du moment. */
const LOIS: LoisVie = { feu: 3.4, effort: 10.7, coeur: 241, digere: 8, soif: 0.075 };

const fr = (x: number, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
/** Pourquoi il fait ce qu'il fait, dans les mots de l'œil des lois. */
export function lireLion(a: Lion, u: Univers, clan: Clan): Lecture {
  const l = loisVie(u);
  const m = a.vie.sexe === 'm';
  const jeune = a.vie.age < MURE;
  const [il, Il, nom] = [m ? 'il' : 'elle', m ? 'Il' : 'Elle', jeune ? (m ? 'Jeune lion' : 'Jeune lionne') : m ? 'Lion' : 'Lionne'];
  if (a.mort) return {
    nom: `${nom}, ${m ? 'mort' : 'morte'}`,
    causes: [a.mort === 'faim' ? { loi: 'metabolisme', texte: `${Il} n’avait plus rien à brûler. Sans proie, rien ne remplace ce que son corps dépense.` } : a.mort === 'soif' ? { loi: 'soif', texte: `${Il} avait perdu trop d’eau.` } : a.mort === 'choc' ? { loi: 'chair', texte: 'Un choc à la tête a brisé son crâne.' } : a.mort === 'sang' ? { loi: 'sang', texte: `${Il} avait perdu trop de sang.` } : { loi: 'vieillesse', texte: `${Il} avait ${fr(a.vie.age)} ans : son corps était usé.` }],
  };
  const causes: Maillon[] = [];
  const p = a.proie;
  if (a.tient) causes.push({ loi: 'etouffer', texte: `${Il} serre une gorge. Il reste à sa proie ${fr(a.tient.haleine * 100)} % de son oxygène ; ses cornes cherchent son flanc.` });
  else if (p && a.besoin === 'chasse') causes.push({
    loi: 'chasse',
    texte: a.tapi ? (p.mefiante ? `Sa proie, à ${fr(p.loin)} m, regarde par ici : ${il} se fige.` : `Sa proie est à ${fr(p.loin)} m et ne regarde pas : ${il} avance, tapi${m ? '' : 'e'} dans l’herbe.`)
      : Math.hypot(...a.marche.v) > 3 ? `Sa proie est à ${fr(p.loin)} m. ${Il} a encore ${fr(a.haleine * 100)} % de son souffle pour la rejoindre.` : `Une proie, à ${fr(p.loin)} m. ${Il} s’approche, le vent de face pour ne pas être senti${m ? '' : 'e'}.`,
  });
  if (a.sang < 0.97 || a.plaies.length) causes.push(lirePlaies(a));
  const pc = a.percu;
  if (pc) causes.push({ loi: pc.par[0], texte: `Un homme est à ${fr(pc.loin)} m : ${il} le ${{ vue: 'voit', ouie: 'entend', odorat: 'sent' }[pc.par[0]]}.` });
  const b = clan.bilan();
  causes.push(
    { loi: 'viande', texte: `Son estomac porte ${fr(a.panse, 1)} kg de chair, sur ${fr(a.espece.panse)} possibles.${a.panse < 0.3 * a.espece.panse ? ` ${Il} a faim.` : ''}` },
    { loi: 'metabolisme', texte: `Au repos, ${il} brûle ${fr(auRepos(a.espece.corps.masse, l))} W. Sa graisse le ferait tenir ${fr(a.energie / (2 * auRepos(a.espece.corps.masse, l) * JOUR))} jours sans rien prendre.`.replace('le ferait', m ? 'le ferait' : 'la ferait') },
    { loi: 'coeur', texte: `Son cœur bat ${fr(a.coeur)} fois par minute${a.dette > 9000 ? ` : ${il} rembourse l’oxygène de sa course.` : '.'}` },
    { loi: 'vieillesse', texte: `${Il} a ${a.vie.age < 1 ? `${fr(Math.max(1, a.vie.age * 12))} mois` : `${fr(Math.floor(a.vie.age))} an${a.vie.age >= 2 ? 's' : ''}`}.${a.vie.porte ? ' Elle porte des petits.' : a.vie.lait > 0 ? ' Elle allaite.' : ''}` },
    { loi: 'groupe', texte: `${b.vivants > 1 ? `Ils sont ${fr(b.vivants)}, dont ${fr(b.petits)} jeune${b.petits > 1 ? 's' : ''}` : `${Il} est ${m ? 'le dernier' : 'la dernière'}`}. Ils partagent leurs proies : ${fr(clan.prises)} prise${clan.prises > 1 ? 's' : ''} ici.` },
    ...(clan.venus + clan.alles ? [{ loi: 'voyage', texte: `Les clans voisins échangent leurs jeunes avec lui : ${fr(clan.venus)} en sont venus, ${fr(clan.alles)} y sont partis.` }] : []),
  );
  const v = Math.hypot(...a.marche.v);
  const fait = a.tient ? ', sa proie à la gorge' : a.besoin === 'chasse' ? (a.tapi ? ', à l’affût' : v > 3 ? ', en pleine charge' : ', en chasse') : a.occupation === 'mange' ? `, ${il} mange` : a.occupation === 'boit' ? `, ${il} boit` : a.besoin === 'souffle' ? `, ${il} reprend son souffle` : a.couche ? (m ? ', couché' : ', couchée') : '';
  return { nom: nom + fait, causes };
}
