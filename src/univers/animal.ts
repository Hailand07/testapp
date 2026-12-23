import { avance, forces, IMMOBILE, Marche, type Gabarit, type Milieu, type Ordre } from './marche';
import { boite, guerir, percer, plaie, saigner, type Endroit, type LoisPlaies, type Plaie } from './blessures';
import { corpsDe, lenteur, MURE, NEUTRE, RYTHME, TRAITS, type Rythme, type Vie } from './lignee';
import type { Touffe } from './paturage';
import type { Lecture, Maillon } from './pourquoi';
import { airIci, chercherEau, danger, ecart, loisSens, percevoir, sousLHorizon, type Autre, type Eau, type LoisSens, type Percu } from './sens';
import type { Troupeau } from './troupeau';
import type { Lieu, Univers } from './univers';

/**
 * Un animal (VISION.md §7.1), sans affichage : un corps qui obéit aux mêmes forces que le Marcheur, et des organes qui le font vivre.
 * Rien n'est une « barre de vie » : ses muscles brûlent, son cœur et ses poumons apportent l'oxygène, sa panse et sa graisse apportent
 * l'énergie, son souffle et sa peau perdent de l'eau. S'essouffler, avoir faim, avoir soif, mourir en résultent.
 *
 * Les lois sont des lois d'échelle, mesurées de la souris à l'éléphant ; seule la masse change d'une espèce à l'autre :
 *  - au repos : 3,4 W × masse^¾ (Kleiber) ; se déplacer : 10,7 J par kilo et par mètre × masse^−0,316 (Taylor, 1982), à proportion du poids ;
 *  - cœur au repos : 241 battements par minute × masse^−¼ ; souffle : 53,5 par minute × masse^−0,26 (Stahl, 1967) ;
 *  - oxygène que cœur et poumons peuvent porter : 39 W × masse^0,79 (Taylor, 1981). Au-delà, le muscle s'endette, puis il faut souffler.
 *
 * Deux horloges, dites comme telles : bouger, respirer et boire se font au temps du corps ; la faim, la soif et la digestion suivent l'horloge
 * du monde, sans dépasser une minute par seconde (au-delà, il faudra des générations, pas un individu).
 */
export interface Espece {
  nom: string;
  corps: Gabarit;
  /** Son cœur au plus fort, comparé au repos. */
  coeurMax: number;
  /** Ce que ses muscles peuvent brûler à crédit, sans oxygène (J/kg). */
  credit: number;
  /** Herbe sèche que contient sa panse (kg), et ce qu'elle en broute (kg par seconde). */
  panse: number; bouchee: number;
  /** Énergie gardée en graisse et en muscle qu'elle peut perdre (J). */
  reserve: number;
  /** Eau qu'elle peut perdre avant d'en mourir (L), et ce qu'elle boit (L/s). */
  soif: number; gorgee: number;
  rythme: Rythme;
}
/** Gazelle de Thomson. Vitesse, masse, hauteur (66 cm à l'épaule) : mesurées ; crédit, cœur au plus fort : pris sur la chèvre et le chien, faute de mieux. */
export const GAZELLE: Espece = {
  nom: 'Gazelle',
  corps: { masse: 20, jambe: 0.53, taille: 0.66, profond: 0.35, largeur: 0.13, surface: 0.12, densite: 0.95, course: 22, poussee: 4.5, nage: 1.6, elan: 1.3, prevoit: 1.3 },
  coeurMax: 2.4, credit: 3500, panse: 0.5, bouchee: 6e-3 / 60, reserve: 6e7, soif: 3, gorgee: 0.05, rythme: RYTHME,
};
/** L'horloge de la faim ne dépasse pas une minute par seconde. */
export const HORLOGE_MAX = 60;
const JOUR = 86400;
/** La moitié d'une panse passe en quatorze heures. */
const DIGESTION = 20 * 3600;
/** Une montée : le muscle ne rend qu'un quart de ce qu'il brûle. */
const RENDEMENT = 0.25;

export interface LoisVie { /** W/kg^¾. */ feu: number; /** J/kg/m, pour un corps d'un kilo. */ effort: number; /** Battements par minute, pour un corps d'un kilo. */ coeur: number; /** MJ par kilo d'herbe sèche. */ digere: number; /** L/jour/kg^¾, à 20 °C. */ soif: number; plaies?: LoisPlaies; /** MJ par kilo de chair. */ viande?: number }
export const loisVie = (u: Univers): LoisVie & { plaies: LoisPlaies } => { const v = (c: string) => u.registre.valeur(c); return { feu: v('feu'), effort: v('effort'), coeur: v('coeur'), digere: v('digere'), soif: v('soif'), viande: v('viande'), plaies: { chair: v('chair'), fatal: v('saignee') / 100, caille: v('caille') } }; };

/** Ce qu'elle brûle au repos (W) ; ce que coûte un mètre à plat (J) ; l'oxygène qu'elle peut porter (W). */
export const auRepos = (m: number, l: LoisVie): number => l.feu * m ** 0.75;
export const parMetre = (m: number, g: number, l: LoisVie): number => (l.effort * m ** 0.684 * g) / 9.81;
export const parOxygene = (m: number): number => 39 * m ** 0.79;
export const battementsRepos = (m: number, l: LoisVie): number => l.coeur * m ** -0.25;
/** Herbe sèche qu'il lui faut par jour (kg) : une vie de tous les jours brûle deux fois et demie le repos. */
export const herbeParJour = (m: number, l: LoisVie): number => (l.digere > 0 ? (2.5 * auRepos(m, l) * JOUR) / (l.digere * 1e6) : Infinity);
/** Bêtes que l'herbe d'un km² nourrit : elles n'en mangent qu'un quart, le reste sèche, brûle ou va aux insectes. `herbe` : kg/m² par an. */
export const nourrit = (herbe: number, m: number, l: LoisVie): number => (0.25 * herbe * 1e6) / (365 * herbeParJour(m, l));
/** L'air chaud fait perdre plus d'eau : deux fois plus tous les quinze degrés. */
export const eauParJour = (m: number, T: number, l: LoisVie): number => l.soif * m ** 0.75 * 2 ** (Math.min(60, Math.max(-20, T - 293)) / 15);

/** Ce que le lieu lui offre. */
export interface Table { /** Part du sol sous l'herbe. */ herbe: number; /** Eau dans l'herbe : litres par kilo sec. */ suc: number; /** De l'eau douce, juste devant elle. */ boire: boolean; /** Température de l'air (K). */ T: number; /** La touffe qui la tente le plus. */ touffe: Visee | null; /** Ce que ses sens lui disent : le corps qui l'inquiète le plus, et où trouver à boire. */ percu?: Percu | null; eau?: Eau | null; sens?: LoisSens }
export interface Visee { /** Part encore haute (0 à 1), et ce qu'elle offre (kg). */ part: number; kilos: number; /** Pas qui l'en sépare (m), et vers où. */ loin: number; cap: number }
export const RIEN: Table = { herbe: 0, suc: 0, boire: false, T: 293, touffe: null };
/** Du milieu du corps à la bouche, tête baissée (m). */
const BOUCHE = 0.45;
/**
 * Ce qu'elle prend par bouchée quand l'herbe raccourcit : les dents n'attrapent plus grand-chose. `lourde` : sa masse comparée à une gazelle.
 * Le besoin croît comme masse^¾, la bouchée dans l'herbe rase comme masse^0,36 seulement (Illius et Gordon, 1987) : les légères s'en sortent mieux.
 */
export const prise = (part: number, lourde = 1): number => { const k = 0.25 * lourde ** 0.39; return ((1 + k) * part) / (part + k); };
export type Occupation = 'repos' | 'broute' | 'boit' | 'bouge' | 'mange';
/** Ce qui la commande en ce moment : le besoin le plus pressant. */
export type Besoin = 'rien' | 'peur' | 'garde' | 'souffle' | 'soif' | 'groupe' | 'faim' | 'chasse' | 'tient' | 'prise';
export type Mort = 'faim' | 'soif' | 'age' | 'etouffee' | 'sang' | 'lion' | 'choc';
/** La peur met une douzaine de secondes à retomber de moitié et plus. */
const CALME = 12;
/** Temps que met un corps surpris à partir (s) : ordre de grandeur, pris sur l'homme et le chien. */
const REACTION = 0.3;

export class Animal {
  readonly marche: Marche;
  /** Énergie qui reste (J), eau perdue (L), herbe sèche dans la panse (kg), oxygène que les muscles doivent encore (J). */
  energie: number;
  assoiffee = 0;
  panse: number;
  dette = 0;
  /** Battements et souffles par minute ; où en est le battement, où en est le souffle (en tours). */
  coeur: number;
  souffles: number;
  battement = 0;
  souffle = 0;
  /** Puissance de ses muscles en ce moment (W). */
  effort = 0;
  occupation: Occupation = 'repos';
  mort: null | Mort = null;
  /** Ses plaies, et la part de son sang qui lui reste. */
  plaies: Plaie[] = [];
  sang = 1;
  /** Celui qui la tient à la gorge : l'air ne passe plus. */
  tenue: Animal | null = null;
  /** Elle peut donner des coups de corne. */
  readonly cornes: boolean = true;
  /** Un humain l'a touchée ; quelqu'un a commencé à la dépecer. */
  chassee = false; ouvert = false;
  /** Chair que son corps peut encore donner, une fois morte (kg). */
  viande = 0;
  /** Jours depuis sa mort ; le troupeau l'a-t-il comptée ? */
  mortDepuis = 0;
  note = false;
  readonly vie: Vie = { id: 0, sexe: 'f', age: 3, generation: 1, mere: null, genes: { ...NEUTRE }, porte: null, lait: 0 };
  /** Les autres : vers où, à quelle distance, et l'écart qu'elle accepte ; celles qui sont tout près. */
  groupe: { cap: number; loin: number; confort: number } | null = null;
  voisines: { e: number; n: number }[] = [];
  /** De 0 à 1 : à force de voir un homme qui ne la menace pas, elle s'y fait. */
  habitude = 0;
  /** Sa place parmi les autres, de 0 à 1 : qui mange la meilleure herbe. */
  rang = 1;
  /** Secondes depuis que personne ne la mène. */
  libre = 0;
  /** Herbe sèche prise pendant la dernière image (kg) : elle manque à la touffe. */
  bouchee = 0;
  besoin: Besoin = 'rien';
  /** Sa peur : 1, elle fuit ; elle monte d'un coup et retombe lentement. */
  frayeur = 0;
  /** Ce qu'elle perçoit de plus inquiétant, et ce qui lui dit où est l'eau. */
  percu: Percu | null = null;
  eau: Eau | null = null;
  /** Elle broute la tête basse, et la lève de temps en temps (tour de guet, en s). */
  private tour = 0;
  /** Ce qui vient de l'effrayer, le temps que ses nerfs répondent. */
  private sursaut = 0;
  /** Vers où elle a fui, et le dernier endroit où elle a bu. */
  protected fuite = 0;
  souvenir: Lieu | null = null;
  private lois: LoisVie | null = null;

  readonly espece: Espece;

  constructor(protected readonly base: Espece, lieu: Lieu) {
    const espece: Espece = { ...base, corps: { ...base.corps } };
    this.espece = espece;
    this.marche = new Marche(lieu, espece.corps);
    this.energie = espece.reserve * 0.8;
    this.panse = espece.panse * 0.55;
    this.coeur = 241 * espece.corps.masse ** -0.25;
    this.souffles = 53.5 * espece.corps.masse ** -0.26;
  }

  /** Une autre, en bonne santé, au même endroit ou ailleurs. */
  naitre(l: Lieu): void {
    Object.assign(this.vie, { age: 3, generation: 1, mere: null, genes: { ...NEUTRE }, porte: null, lait: 0 });
    this.grandir();
    const neuve = new Animal(this.espece, l);
    this.marche.poser(l);
    const { energie, assoiffee, panse, dette, coeur, souffles, mort } = neuve;
    Object.assign(this, { energie, assoiffee, panse, dette, coeur, souffles, mort, effort: 0, occupation: 'repos', libre: 0, besoin: 'rien', frayeur: 0, percu: null, eau: null, souvenir: null, mortDepuis: 0, note: false, chassee: false, ouvert: false, groupe: null, voisines: [], habitude: 0, plaies: [], sang: 1, tenue: null, viande: 0 });
    this.marche.tire = null;
  }

  /** Son corps suit son âge et ses gènes. */
  grandir(): void {
    // À trois ans, sans écart, c'est exactement l'espèce.
    const { corps, ...x } = corpsDe(this.base, this.vie.genes, this.vie.age >= this.base.rythme.adulte * this.vie.genes.masse ** 0.25 ? Infinity : this.vie.age);
    Object.assign(this.espece, x);
    Object.assign(this.espece.corps, corps);
  }
  /** Sa taille, comparée à une gazelle adulte. */
  get echelle(): number { return Math.cbrt(this.espece.corps.masse / this.base.corps.masse); }

  /** Une autre fuit : elle a peur aussi, et part du même côté. */
  alarmer(force: number, cap: number): void {
    if (this.mort || force <= this.frayeur) return;
    [this.frayeur, this.fuite] = [force, cap];
  }

  /** La tête dans l'herbe ou dans l'eau, elle voit moins loin. */
  get basse(): boolean { return (this.occupation === 'broute' || this.occupation === 'boit') && this.tour > 2.5; }

  /** Part de souffle qui reste avant d'être forcée de ralentir. */
  get haleine(): number { return Math.max(0, 1 - this.dette / (this.espece.credit * this.espece.corps.masse)); }

  /** Vitesse que ses muscles peuvent tenir en ce moment (m/s) : pleine course tant qu'il reste du crédit, puis ce que l'oxygène permet. */
  limite(g: number, l: LoisVie): number {
    const m = this.espece.corps.masse;
    // Moins de sang porte moins d'oxygène ; un muscle ouvert pousse moins.
    const tient = Math.max(0.3, (parOxygene(m) * this.sang - auRepos(m, l)) / Math.max(1e-6, parMetre(m, g, l)));
    const plein = this.espece.corps.course * forces(g) * boite(this.plaies);
    return plein <= tient ? plein : tient + (plein - tient) * Math.min(1, this.haleine / 0.3);
  }

  /** Une pointe entre dans son corps : griffe, croc, corne. Rend la profondeur (m). */
  blesser(ou: Endroit, energie: number, longueur: number, l: LoisPlaies): number {
    const p = percer(energie, l.chair, longueur);
    if (p > 0.002) this.plaies.push(plaie(ou, p));
    return p;
  }
  /** Un coup reçu : ce que le corps en ressent. */
  encaisser(_energie: number, _profond: number): void { this.chassee = true; }
  /** Des jours passent sur ses plaies. */
  reposer(jours: number, l: LoisVie): void { saigner(this, this.espece.corps.masse, jours * JOUR, l.plaies!); guerir(this, jours); }
  /** Son cœur s'arrête ; son corps reste, et peut nourrir. */
  mourir(de: Mort): void {
    [this.mort, this.viande, this.tenue, this.marche.tire] = [de, 0.6 * this.espece.corps.masse, null, null];
  }

  /** `dt` : temps du corps ; `monde` : temps de l'horloge du monde pendant cette image ; `bouge` : quelqu'un la voit-il ? Sinon elle ne se déplace pas. */
  avancer(dt: number, monde: number, o: Ordre, m: Milieu, table: Table, l: LoisVie, bouge = true): void {
    this.lois = l;
    const { corps } = this.espece;
    const menee = !!(o.est || o.nord || o.sauter);
    this.libre = menee ? 0 : this.libre + dt;
    this.sentir(dt, table);
    const ordre = this.mort ? IMMOBILE : menee ? { ...o, limite: this.limite(m.g, l) } : this.tenue ? this.debattre(m.g, l) : this.contourner(this.seule(m.g, table, l), m);
    if (menee || this.mort) this.besoin = 'rien';
    if (bouge || !this.marche.auSol) this.marche.avancer(dt, bouge ? ordre : IMMOBILE, m);
    this.vivre(dt, Math.min(monde, HORLOGE_MAX * dt), m.g, table, l, corps.masse);
  }

  /** Ses besoins, de 0 à 1 et plus : comparables entre eux. Panse vide, faim de 1 ; un quart de l'eau qui la tuerait, soif de 1. */
  pressions(): { soif: number; faim: number } {
    return { soif: this.assoiffee / (0.25 * this.espece.soif), faim: 1 - this.panse / this.espece.panse };
  }

  /** Ce que ses sens lui apportent, et la peur qui en vient. */
  private sentir(dt: number, t: Table): void {
    [this.percu, this.eau] = [t.percu ?? null, t.eau ?? null];
    const p = this.percu;
    if (this.mort) { this.frayeur = 0; return; }
    this.frayeur *= Math.exp(-dt / CALME);
    this.tour = (this.tour + dt) % (10 + (this.vie.id % 5));
    if (!p || !t.sens) { this.sursaut = 0; return; }
    const brut = danger(p, t.sens);
    // Un homme calme, vu longtemps, inquiète de moins en moins ; une seule frayeur, et tout est à refaire.
    if (brut < 0.35 && p.loin < 60) this.habitude = Math.min(1, this.habitude + dt / 180);
    const d = Math.min(1.2, brut * (1 - 0.7 * this.habitude));
    if (d >= 1) this.habitude = 0;
    // De l'œil à la patte, il passe un tiers de seconde.
    if (d >= 1 && this.frayeur < 1) { this.sursaut += dt; if (this.sursaut < REACTION) return; }
    else this.sursaut = 0;
    if (d > this.frayeur) this.frayeur = d;
    if (d > 0.2) this.fuite = p.cap + Math.PI;
  }

  /** Prise à la gorge, elle tire de toutes ses pattes. */
  private debattre(g: number, l: LoisVie): Ordre {
    const c = this.tenue!.marche.cap;
    [this.besoin, this.occupation, this.frayeur] = ['prise', 'bouge', 1.2];
    return { est: Math.sin(c), nord: -Math.cos(c), courir: true, sauter: false, limite: 0.35 * this.limite(g, l) };
  }

  /** Sans personne pour la mener : le besoin le plus pressant décide. */
  protected seule(g: number, t: Table, l: LoisVie): Ordre {
    const { marche } = this;
    const avant = this.besoin;
    const rien = (b: Besoin): Ordre => { [this.besoin, this.occupation] = [b, 'repos']; return IMMOBILE; };
    const aller = (c: number, part: number, courir = false): Ordre => ({ est: part * Math.sin(c), nord: -part * Math.cos(c), courir, sauter: false, limite: this.limite(g, l) });
    // La peur passe avant tout. Une fois partie, elle ne s'arrête qu'un peu calmée.
    if (this.frayeur > (avant === 'peur' ? 0.45 : 0.999)) {
      this.besoin = 'peur';
      // Devant l'eau, elle longe la rive.
      if (marche.devantEau) this.fuite += 0.5;
      return aller(this.fuite, 1, true);
    }
    if (this.libre < 1.2 || !marche.auSol) return rien('rien');
    // Sur ses gardes : figée, la tête haute, elle regarde.
    if (this.frayeur > (avant === 'garde' ? 0.22 : 0.3) && this.percu) return rien('garde');
    if (this.dette > (avant === 'souffle' ? 0.05 : 0.15) * this.espece.credit * this.espece.corps.masse) return rien('souffle');

    const { soif, faim } = this.pressions();
    const encore = (o: Occupation, seuil: number) => (this.occupation === o ? 0.01 : seuil);
    if (t.boire && this.assoiffee > encore('boit', 0.25)) {
      [this.besoin, this.occupation, this.souvenir] = ['soif', 'boit', marche.lieu];
      return IMMOBILE;
    }
    // Celui des deux besoins qu'elle suit déjà garde un peu d'avance : elle n'hésite pas à chaque pas.
    if (g <= 30 && t.eau && soif > (avant === 'soif' ? 0.8 : 1) && soif > faim * (avant === 'soif' ? 0.8 : 1.1)) {
      this.besoin = 'soif';
      return aller(marche.devantEau ? marche.cap : t.eau.cap, 1);
    }
    // Trop loin des autres : elle les rejoint, au trot si elles sont loin.
    const x = this.groupe;
    if (x && g <= 30) {
      const seule = (x.loin - x.confort) / x.confort;
      if (seule > (avant === 'groupe' ? -0.4 : 0) && (seule > faim || avant === 'groupe' || x.confort < 5)) {
        this.besoin = 'groupe';
        return { ...aller(marche.devantEau ? marche.cap : x.cap, 1, seule > 2), limite: Math.min(4.5, this.limite(g, l)) };
      }
    }
    if ((!t.touffe && t.herbe < 0.08) || faim < encore('broute', 0.2)) return rien('rien');
    // Elle s'arrête d'abord.
    if (Math.hypot(...marche.v) >= 0.6) return rien('faim');
    [this.besoin, this.occupation] = ['faim', 'broute'];
    if (g > 30) return IMMOBILE;
    // La touffe devant elle, tant qu'elle en vaut la peine ; sinon quelques pas vers une meilleure ; sinon, droit devant, chercher.
    if (t.touffe && t.touffe.loin < 0.15) return IMMOBILE;
    return t.touffe ? aller(t.touffe.cap, Math.min(0.5, 0.2 + t.touffe.loin)) : aller(marche.cap, 0.6);
  }

  /** Un tronc ou une voisine sur son chemin : elle passe à côté, du côté le plus court. */
  protected contourner(o: Ordre, m: Milieu): Ordre {
    const fort = Math.hypot(o.est, o.nord);
    if (fort < 0.01) return o;
    let c = Math.atan2(o.est, -o.nord);
    const devant = 2 + 0.5 * Math.hypot(...this.marche.v);
    let pire = devant;
    let vers = c;
    const large = this.espece.corps.largeur;
    for (const t of [...m.troncs(this.marche.lieu), ...this.voisines.map((x) => ({ ...x, r: 0.3 }))]) {
      const d = Math.hypot(t.e, t.n);
      const cote = ecart(Math.atan2(t.e, -t.n), c);
      const marge = t.r + large + 0.25;
      if (d > pire || Math.abs(cote) > Math.PI / 2 || Math.abs(Math.sin(cote)) * d > marge) continue;
      pire = d;
      vers = c + cote - (cote >= 0 ? 1 : -1) * Math.asin(Math.min(1, marge / Math.max(d, 1e-3)));
    }
    c = vers;
    return { ...o, est: fort * Math.sin(c), nord: -fort * Math.cos(c) };
  }

  /** De combien sa tête se tourne vers ce qui l'occupe (rad), à partir de son corps ; nul si rien ne l'attire. */
  regard(): number | null {
    if (this.mort) return null;
    if (this.percu && (this.frayeur > 0.1 || this.percu.vite > 0.3)) return ecart(this.percu.cap, this.marche.cap);
    return null;
  }

  private vivre(dt: number, monde: number, g: number, t: Table, l: LoisVie, M: number): void {
    const e = this.espece;
    const { marche } = this;
    this.bouchee = 0;
    if (this.mort) {
      // Le cœur s'arrête : plus rien ne porte l'oxygène.
      this.coeur = Math.max(0, this.coeur - 40 * dt);
      this.souffles = 0;
      [this.effort, this.occupation] = [0, 'repos'];
      this.battement += (this.coeur * dt) / 60;
      return;
    }
    // --- Les muscles ---
    const repos = auRepos(M, l);
    const vite = Math.hypot(marche.v[0], marche.v[1]);
    if (vite > 0.12 || !marche.auSol) this.occupation = this.occupation === 'broute' && vite < 0.8 ? 'broute' : 'bouge';
    this.effort = marche.auSol && marche.etat !== 'glisse' ? parMetre(M, g, l) * vite + (M * g * Math.max(0, marche.v[2])) / RENDEMENT : marche.etat === 'nage' ? 0.4 * parOxygene(M) : 0;
    // --- L'oxygène : ce qui manque pendant la course se rembourse après, cœur et souffle encore hauts ---
    // La gorge serrée, rien n'arrive ; le muscle qui se débat vit alors sur ce qui lui reste.
    const max = this.tenue ? 0 : parOxygene(M) * this.sang;
    if (this.tenue) this.effort = Math.max(this.effort, parOxygene(M) * Math.min(1, this.haleine + 0.2));
    const besoin = repos + this.effort;
    const rendu = Math.min(Math.max(0, max - besoin), this.dette / 25);
    this.dette = Math.max(0, this.dette + (Math.max(0, besoin - max) - rendu) * dt);
    const part = Math.min(1, (Math.min(max, besoin + rendu) - repos) / Math.max(1, max - repos));
    const lent = battementsRepos(M, l);
    // La peur prépare la course : le cœur s'emballe avant le premier pas.
    const vers = lent * (1 + (e.coeurMax - 1) * Math.max(part, 0.6 * Math.min(1, this.frayeur)));
    this.coeur += (vers - this.coeur) * (1 - Math.exp(-dt / (vers > this.coeur ? 3 : 10)));
    this.souffles += (53.5 * M ** -0.26 * (1 + 5 * part) - this.souffles) * (1 - Math.exp(-dt / 3));
    this.battement += (this.coeur * dt) / 60;
    this.souffle += (this.souffles * dt) / 60;
    // --- La panse, la graisse, l'eau ---
    if (this.occupation === 'broute' && vite < 0.12 && t.touffe && t.touffe.loin < 0.3) {
      const mange = Math.max(0, Math.min(e.panse - this.panse, t.touffe.kilos, e.bouchee * prise(t.touffe.part, M / 20) * monde));
      this.bouchee = mange;
      this.panse += mange;
      this.assoiffee = Math.max(0, this.assoiffee - mange * t.suc);
    }
    this.manger(monde);
    if (this.occupation === 'boit') this.assoiffee = Math.max(0, this.assoiffee - e.gorgee * dt);
    const digere = this.panse * (1 - Math.exp(-monde / DIGESTION));
    this.panse -= digere;
    this.energie = Math.min(e.reserve, this.energie + digere * this.force(l) * 1e6 - repos * monde - this.effort * dt);
    // Un litre emporte 2,4 millions de joules en s'évaporant : c'est ainsi qu'elle se refroidit en courant.
    this.assoiffee += (eauParJour(M, t.T, l) * monde) / JOUR + (0.3 * this.effort * dt) / 2.4e6;
    if (l.plaies && this.plaies.length) saigner(this, M, dt, l.plaies);
    if (monde > 0 && (this.sang < 1 || this.plaies.length)) guerir(this, monde / JOUR);
    if (this.energie <= 0) this.mourir('faim');
    else if (this.assoiffee >= e.soif) this.mourir('soif');
    else if (this.sang < 1 - (l.plaies?.fatal ?? 1)) this.mourir('sang');
    // Le cerveau lâche avant les muscles.
    else if (this.tenue && this.haleine < 0.35) this.mourir('etouffee');
  }
  /** Ce que rend un kilo de ce qu'elle mange (MJ). */
  protected force(l: LoisVie): number { return l.digere; }
  /** Manger autre chose que de l'herbe. */
  protected manger(_monde: number): void { /* rien, pour une gazelle */ }

  /** Jours qu'elle tiendrait encore sans manger ; sans boire. */
  jours(T: number, l = this.lois!): { faim: number; soif: number } {
    const M = this.espece.corps.masse;
    return { faim: (this.energie + this.panse * this.force(l) * 1e6) / (auRepos(M, l) * JOUR), soif: (this.espece.soif - this.assoiffee) / eauParJour(M, T, l) };
  }
}

/** La touffe qui la tente le plus : la plus haute, la plus proche, la moins de côté. Elle quitte donc une touffe quand une autre vaut le déplacement. */
export function choisir(l: readonly Touffe[], cap: number): (Visee & { touffe: Touffe }) | null {
  let mieux: (Visee & { touffe: Touffe }) | null = null;
  let note = 0;
  for (const t of l) {
    const d = Math.hypot(t.e, t.n);
    const vers = Math.atan2(t.e, -t.n);
    const cote = Math.abs(Math.atan2(Math.sin(vers - cap), Math.cos(vers - cap)));
    // Entre ses pattes, ou contre son flanc : elle ne l'atteint pas sans reculer.
    if (d < BOUCHE - 0.2 || (cote > 0.6 && d < BOUCHE + 0.2)) continue;
    const loin = Math.max(0, d - BOUCHE);
    const n = prise(t.part) / (1 + loin + 0.35 * cote);
    if (t.part > 0.03 && n > note) [note, mieux] = [n, { part: t.part, kilos: t.kilos, loin, cap: vers, touffe: t }];
  }
  return mieux;
}

/** Ce que le lieu offre, sous les lois du moment. `cap` : vers où elle regarde. */
export function tableDe(u: Univers, l: Lieu, cap: number, autre: Autre | null | readonly Autre[] = null, qui: Animal | null = null): Table & { visee: Touffe | null } {
  const devant = avance(l, 0.7 * Math.sin(cap), -0.7 * Math.cos(cap), u.systeme.de('terre').rayon);
  const eau = u.niveauEau(devant);
  const lac = (u.eaux?.lacA(devant.latitude, devant.longitude) ?? -1) >= 0;
  const v = u.vert(l);
  const vise = choisir(v ? u.paturage.autour(u, l, 3, v) : [], cap);
  const [air, sens] = [airIci(u, l), loisSens(u)];
  // Ses yeux et son caractère sont les siens.
  if (qui) [sens.acuite, sens.peur] = [sens.acuite / qui.vie.genes.oeil, sens.peur * qui.vie.genes.peur];
  // De tous ceux qu'elle perçoit, le plus inquiétant compte.
  let percu: Percu | null = null;
  const basse = !!qui?.basse;
  for (const x of autre ? (Array.isArray(autre) ? autre as readonly Autre[] : [autre as Autre]) : []) {
    let p = percevoir(x, cap, basse, air, sens);
    if (p?.par.includes('vue') && p.loin > 4 && sousLHorizon(u, l, 0.9, x.e, x.n, x.taille)) p = percevoir({ ...x, cache: true }, cap, basse, air, sens);
    if (p && (!percu || danger(p, sens) > danger(percu, sens) || (danger(p, sens) === danger(percu, sens) && p.loin < percu.loin))) percu = p;
  }
  return {
    sens,
    percu,
    // Elle ne cherche l'eau que si elle a soif.
    eau: qui && qui.pressions().soif > 0.6 ? chercherEau(u, l, qui.souvenir, air, sens) : null,
    touffe: vise, visee: vise?.touffe ?? null,
    herbe: v?.herbe ?? 0,
    // Une herbe bien arrosée porte deux litres et demi d'eau par kilo sec ; une herbe de désert, presque rien.
    suc: 2.5 * (v?.eau ?? 0),
    // La mer est salée : elle ne désaltère pas.
    boire: (eau > u.mer || lac) && eau > u.altitude(devant) - 0.05 && !u.gelee(devant),
    T: u.temperatureIci(l),
  };
}

const fr = (x: number, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const deux = (x: number) => (x < 10 ? Math.round(x) : +x.toPrecision(2));

/** Pourquoi elle va ainsi : ses organes, chacun avec sa loi (même forme que `lireLieu`). */
export function lireAnimal(a: Animal, u: Univers, t: Troupeau | null = null): Lecture {
  const l = loisVie(u);
  const { masse: M } = a.espece.corps;
  const lieu = a.marche.lieu;
  const T = u.temperatureIci(lieu);
  if (a.mort) return { nom: `${a.espece.nom} morte`, causes: [a.mort === 'etouffee' || a.mort === 'lion' ? { loi: 'etouffer', texte: 'Un lion la tenait à la gorge : l’air ne passait plus, son cœur a manqué d’oxygène.' } : a.mort === 'choc' ? { loi: 'chair', texte: 'Un choc à la tête a brisé son crâne.' } : a.mort === 'sang' ? { loi: 'sang', texte: 'Elle avait perdu trop de sang : il n’en restait plus assez pour porter l’oxygène.' } : a.mort === 'age' ? { loi: 'vieillesse', texte: `Elle avait ${ans(a.vie.age)} : son corps était usé.` } : a.mort === 'faim' ? { loi: 'metabolisme', texte: 'Elle n’avait plus rien à brûler : son cœur s’est arrêté.' } : { loi: 'soif', texte: 'Elle avait perdu trop d’eau : son sang ne coulait plus, son cœur s’est arrêté.' }] };
  const v = Math.hypot(a.marche.v[0], a.marche.v[1]);
  const metre = parMetre(M, u.g, l);
  const j = a.jours(T, l);
  const causes: Maillon[] = [
    ...lireTete(a),
    ...lireVie(a, u, t),
    { loi: 'coeur', texte: `Son cœur bat ${fr(a.coeur)} fois par minute${a.dette > 2000 ? ' : ses muscles ont brûlé plus d’oxygène qu’il n’en portait, il rembourse.' : v > 2.6 ? ' : ses muscles réclament de l’oxygène.' : '. Il pousse l’oxygène des poumons vers les muscles.'}` },
    { loi: 'effort', texte: `Un mètre lui coûte ${fr(metre)} J. À pleine course, son souffle tient encore ${fr(deux(portee(a, metre, u.g, l) / 100) * 100)} m.` },
    { loi: 'metabolisme', texte: `Au repos, elle brûle ${fr(auRepos(M, l))} W. Elle tiendrait ${dire(j.faim)} sans manger.` },
    { loi: 'digestion', texte: `Sa panse contient ${fr(Math.round(a.panse * 100) * 10)} g d’herbe sèche. Il lui en faut ${fr(herbeParJour(M, l), 1)} kg par jour.` },
    { loi: 'soif', texte: `Elle a perdu ${fr(a.assoiffee, 1)} L d’eau. Elle tiendrait ${dire(j.soif)} sans boire ni manger d’herbe fraîche.` },
  ];
  const vert = u.vert(lieu);
  const n = vert ? nourrit(vert.pousse * vert.herbe, M, l) : 0;
  causes.push({ loi: 'photosynthese', texte: n < 1 ? 'Rien à brouter ici.' : `L’herbe d’ici nourrirait ${fr(deux(n))} gazelles par km².` });
  if (a.sang < 0.97 || a.plaies.length) causes.unshift(lirePlaies(a));
  if (a.tenue) causes.unshift({ loi: 'etouffer', texte: `Un lion la tient à la gorge. Il lui reste ${fr(a.haleine * 100)} % de son oxygène.` });
  const fait = a.tenue ? ', prise à la gorge' : a.besoin === 'peur' ? ', elle fuit' : a.besoin === 'garde' ? ', sur ses gardes' : a.besoin === 'souffle' ? ', elle reprend son souffle' : a.occupation === 'boit' ? ', elle boit' : a.besoin === 'soif' ? ', elle cherche l’eau' : a.besoin === 'groupe' ? ', elle rejoint les siens' : a.occupation === 'broute' ? ', elle broute' : v > 2.6 ? ', elle court' : '';
  return { nom: `Gazelle${fait}`, causes };
}
/** Ses plaies, dites une fois. */
export function lirePlaies(a: Animal): Maillon {
  const p = [...a.plaies].sort((x, y) => y.profond - x.profond)[0];
  const ou = p && { gorge: 'à la gorge', croupe: 'à la croupe', flanc: 'au flanc' }[p.ou];
  return { loi: p ? 'blessure' : 'sang', texte: `${p ? `Une plaie de ${fr(p.profond * 100, 1)} cm ${ou}${boite(a.plaies) < 0.93 ? `, sa course perd ${fr((1 - boite(a.plaies)) * 100)} %` : ''}. ` : ''}Il lui reste ${fr(a.sang * 100)} % de son sang.` };
}
/** Ce que ses sens lui disent, et ce qu'elle en fait. */
function lireTete(a: Animal): Maillon[] {
  const r: Maillon[] = [];
  const p = a.percu;
  if (p) {
    const mots = { vue: 'voit', ouie: 'entend', odorat: 'sent' };
    const par = p.par.map((s) => `le ${mots[s]}`);
    const dit = par.length > 1 ? `${par.slice(0, -1).join(', ')} et ${par[par.length - 1]}` : par[0];
    r.push({ loi: p.par[0], texte: `${p.elan ? 'Un lion' : 'Un homme'} est à ${fr(deux(p.loin))} m : elle ${dit}.` });
    if (a.frayeur > 0.22) r.push({ loi: 'peur', texte: a.besoin === 'peur' ? (p.elan ? 'Elle sait de quel élan il est capable : elle fuit.' : 'Il arrivait trop vite : elle fuit.') : p.approche > 0.2 ? `Il serait sur elle dans ${fr(p.loin / p.approche)} s : elle se méfie.` : 'Il ne s’approche plus : sa peur retombe.' });
  }
  if (a.eau && a.besoin === 'soif' && a.occupation !== 'boit') r.push({
    vue: { loi: 'vue', texte: `Elle a soif. Elle voit l’eau, à ${fr(deux(a.eau.loin))} m.` },
    odorat: { loi: 'odorat', texte: `Elle a soif. Le vent lui apporte l’odeur de l’eau, à ${fr(deux(a.eau.loin))} m.` },
    souvenir: { loi: 'soif', texte: `Elle a soif. Elle retourne là où elle a bu, à ${fr(deux(a.eau.loin))} m.` },
    pente: { loi: 'ecoulement', texte: 'Elle a soif et ne sent pas d’eau. Elle descend : l’eau descend aussi.' },
  }[a.eau.par]);
  return r;
}
const ans = (x: number): string => (x < 1 ? `${fr(Math.max(1, Math.round(x * 12)))} mois` : `${fr(Math.floor(x))} an${x >= 2 ? 's' : ''}`);
/** D'où elle vient, à qui elle ressemble, avec qui elle vit. */
function lireVie(a: Animal, u: Univers, t: Troupeau | null): Maillon[] {
  const { vie } = a;
  const r: Maillon[] = [];
  const qui = vie.age < MURE * lenteur(vie.genes) ? 'Un petit' : vie.sexe === 'f' ? 'Une femelle' : 'Un mâle';
  const suite = vie.porte ? ` Un petit naîtra dans ${fr(Math.max(1, u.registre.valeur('gestation') * lenteur(vie.genes) - vie.porte.jours))} jours.` : vie.lait > 0 ? ' Elle allaite.' : '';
  r.push({ loi: 'naissance', texte: `${qui} de ${ans(vie.age)}, ${vie.generation === 1 ? 'une des premières ici' : `${vie.generation}ᵉ génération ici`}.${suite}` });
  if (vie.generation > 1) {
    const mots = { masse: ['plus lourde', 'plus légère'], pattes: ['aux pattes plus longues', 'aux pattes plus courtes'], oeil: ['à la vue plus fine', 'à la vue plus courte'], peur: ['plus peureuse', 'plus hardie'] };
    const l = TRAITS.map((k) => ({ k, d: vie.genes[k] - 1 })).filter((x) => Math.abs(x.d) > 0.03).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 2);
    if (l.length) r.push({ loi: 'heredite', texte: `De ses parents, elle est ${l.map((x) => `${mots[x.k][x.d > 0 ? 0 : 1]} de ${fr(Math.abs(x.d) * 100)} %`).join(', ')} que les premières.` });
  }
  if (vie.age > 7) r.push({ loi: 'vieillesse', texte: 'Elle est vieille : chaque année est plus risquée que la précédente.' });
  if (t) {
    const b = t.bilan();
    const pre = t.pre(u);
    r.push({ loi: 'groupe', texte: `${b.vivantes > 1 ? `Elles sont ${fr(b.vivantes)}, dont ${fr(b.petits)} jeunes` : 'Elle est la dernière'}.${pre ? ` Il reste ${fr(pre.reste * 100)} % de l’herbe de leur pré.` : ''}` });
    if (t.arrives + t.partis) r.push({ loi: 'voyage', texte: `Depuis le début, ${fr(t.partis)} sont parties chez les voisins et ${fr(t.arrives)} en sont venues.` });
  }
  return r;
}
const dire = (j: number): string => (!Number.isFinite(j) ? 'sans fin' : j < 1 ? `${fr(Math.max(0, j * 24))} h` : `${fr(j, j < 10 ? 1 : 0)} jours`);
/** Distance à pleine course avant que l'oxygène ne la rattrape (m). */
function portee(a: Animal, metre: number, g: number, l: LoisVie): number {
  const { masse, course } = a.espece.corps;
  const v = course * forces(g);
  const manque = metre * v + auRepos(masse, l) - parOxygene(masse);
  return manque <= 0 ? 1e6 : (Math.max(0, a.haleine - 0.3) * a.espece.credit * masse * v) / manque;
}
