import { avance, forces, IMMOBILE, Marche, type Gabarit, type Milieu, type Ordre } from './marche';
import type { Touffe } from './paturage';
import type { Lecture, Maillon } from './pourquoi';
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
}
/** Gazelle de Thomson. Vitesse, masse, hauteur (66 cm à l'épaule) : mesurées ; crédit, cœur au plus fort : pris sur la chèvre et le chien, faute de mieux. */
export const GAZELLE: Espece = {
  nom: 'Gazelle',
  corps: { masse: 20, jambe: 0.53, taille: 0.66, profond: 0.35, largeur: 0.13, surface: 0.12, densite: 0.95, course: 22, poussee: 6, nage: 1.6, elan: 1.3, prevoit: 1.3 },
  coeurMax: 2.4, credit: 3500, panse: 0.5, bouchee: 6e-3 / 60, reserve: 2.5e7, soif: 3, gorgee: 0.05,
};
/** L'horloge de la faim ne dépasse pas une minute par seconde. */
export const HORLOGE_MAX = 60;
const JOUR = 86400;
/** La moitié d'une panse passe en quatorze heures. */
const DIGESTION = 20 * 3600;
/** Une montée : le muscle ne rend qu'un quart de ce qu'il brûle. */
const RENDEMENT = 0.25;

export interface LoisVie { /** W/kg^¾. */ feu: number; /** J/kg/m, pour un corps d'un kilo. */ effort: number; /** Battements par minute, pour un corps d'un kilo. */ coeur: number; /** MJ par kilo d'herbe sèche. */ digere: number; /** L/jour/kg^¾, à 20 °C. */ soif: number }
export const loisVie = (u: Univers): LoisVie => { const v = (c: string) => u.registre.valeur(c); return { feu: v('feu'), effort: v('effort'), coeur: v('coeur'), digere: v('digere'), soif: v('soif') }; };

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
export interface Table { /** Part du sol sous l'herbe. */ herbe: number; /** Eau dans l'herbe : litres par kilo sec. */ suc: number; /** De l'eau douce, juste devant elle. */ boire: boolean; /** Température de l'air (K). */ T: number; /** La touffe qui la tente le plus. */ touffe: Visee | null }
export interface Visee { /** Part encore haute (0 à 1), et ce qu'elle offre (kg). */ part: number; kilos: number; /** Pas qui l'en sépare (m), et vers où. */ loin: number; cap: number }
export const RIEN: Table = { herbe: 0, suc: 0, boire: false, T: 293, touffe: null };
/** Du milieu du corps à la bouche, tête baissée (m). */
const BOUCHE = 0.45;
/** Ce qu'elle prend par bouchée quand l'herbe raccourcit : les dents n'attrapent plus grand-chose. */
const prise = (part: number): number => (1.25 * part) / (part + 0.25);
export type Occupation = 'repos' | 'broute' | 'boit' | 'bouge';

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
  mort: null | 'faim' | 'soif' = null;
  /** Secondes depuis que personne ne la mène. */
  libre = 0;
  /** Herbe sèche prise pendant la dernière image (kg) : elle manque à la touffe. */
  bouchee = 0;
  private lois: LoisVie | null = null;

  constructor(readonly espece: Espece, lieu: Lieu) {
    this.marche = new Marche(lieu, espece.corps);
    this.energie = espece.reserve * 0.8;
    this.panse = espece.panse * 0.55;
    this.coeur = 241 * espece.corps.masse ** -0.25;
    this.souffles = 53.5 * espece.corps.masse ** -0.26;
  }

  /** Une autre, en bonne santé, au même endroit ou ailleurs. */
  naitre(l: Lieu): void {
    const neuve = new Animal(this.espece, l);
    this.marche.poser(l);
    const { energie, assoiffee, panse, dette, coeur, souffles, mort } = neuve;
    Object.assign(this, { energie, assoiffee, panse, dette, coeur, souffles, mort, effort: 0, occupation: 'repos', libre: 0 });
  }

  /** Part de souffle qui reste avant d'être forcée de ralentir. */
  get haleine(): number { return Math.max(0, 1 - this.dette / (this.espece.credit * this.espece.corps.masse)); }

  /** Vitesse que ses muscles peuvent tenir en ce moment (m/s) : pleine course tant qu'il reste du crédit, puis ce que l'oxygène permet. */
  limite(g: number, l: LoisVie): number {
    const m = this.espece.corps.masse;
    const tient = Math.max(0.3, (parOxygene(m) - auRepos(m, l)) / Math.max(1e-6, parMetre(m, g, l)));
    const plein = this.espece.corps.course * forces(g);
    return plein <= tient ? plein : tient + (plein - tient) * Math.min(1, this.haleine / 0.3);
  }

  /** `dt` : temps du corps ; `monde` : temps de l'horloge du monde pendant cette image ; `bouge` : quelqu'un la voit-il ? Sinon elle ne se déplace pas. */
  avancer(dt: number, monde: number, o: Ordre, m: Milieu, table: Table, l: LoisVie, bouge = true): void {
    this.lois = l;
    const { corps } = this.espece;
    const menee = !!(o.est || o.nord || o.sauter);
    this.libre = menee ? 0 : this.libre + dt;
    const ordre = this.mort ? IMMOBILE : menee ? { ...o, limite: this.limite(m.g, l) } : this.seule(m.g, table);
    if (bouge || !this.marche.auSol) this.marche.avancer(dt, bouge ? ordre : IMMOBILE, m);
    this.vivre(dt, Math.min(monde, HORLOGE_MAX * dt), m.g, table, l, corps.masse);
  }

  /** Sans personne pour la mener : elle boit si l'eau est là, elle broute si l'herbe est là. Ses sens et ses peurs viendront ensuite. */
  private seule(g: number, t: Table): Ordre {
    const calme = this.marche.auSol && Math.hypot(...this.marche.v) < 0.6 && this.dette < 0.15 * this.espece.credit * this.espece.corps.masse;
    if (this.libre < 1.2 || !calme) { this.occupation = 'repos'; return IMMOBILE; }
    const encore = (o: Occupation, seuil: number) => (this.occupation === o ? 0.01 : seuil);
    if (t.boire && this.assoiffee > encore('boit', 0.25)) { this.occupation = 'boit'; return IMMOBILE; }
    const place = 1 - this.panse / this.espece.panse;
    if ((!t.touffe && t.herbe < 0.08) || place < encore('broute', 0.2)) { this.occupation = 'repos'; return IMMOBILE; }
    this.occupation = 'broute';
    if (g > 30) return IMMOBILE;
    // La touffe devant elle, tant qu'elle en vaut la peine ; sinon quelques pas vers une meilleure ; sinon, droit devant, chercher.
    if (t.touffe && t.touffe.loin < 0.15) return IMMOBILE;
    const c = t.touffe?.cap ?? this.marche.cap;
    const pas = t.touffe ? Math.min(0.5, 0.2 + t.touffe.loin) : 0.6;
    return { ...IMMOBILE, est: pas * Math.sin(c), nord: -pas * Math.cos(c) };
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
    const max = parOxygene(M);
    const besoin = repos + this.effort;
    const rendu = Math.min(Math.max(0, max - besoin), this.dette / 25);
    this.dette = Math.max(0, this.dette + (Math.max(0, besoin - max) - rendu) * dt);
    const part = Math.min(1, (Math.min(max, besoin + rendu) - repos) / Math.max(1, max - repos));
    const lent = battementsRepos(M, l);
    const vers = lent * (1 + (e.coeurMax - 1) * part);
    this.coeur += (vers - this.coeur) * (1 - Math.exp(-dt / (vers > this.coeur ? 3 : 10)));
    this.souffles += (53.5 * M ** -0.26 * (1 + 5 * part) - this.souffles) * (1 - Math.exp(-dt / 3));
    this.battement += (this.coeur * dt) / 60;
    this.souffle += (this.souffles * dt) / 60;
    // --- La panse, la graisse, l'eau ---
    if (this.occupation === 'broute' && vite < 0.12 && t.touffe && t.touffe.loin < 0.3) {
      const mange = Math.max(0, Math.min(e.panse - this.panse, t.touffe.kilos, e.bouchee * prise(t.touffe.part) * monde));
      this.bouchee = mange;
      this.panse += mange;
      this.assoiffee = Math.max(0, this.assoiffee - mange * t.suc);
    }
    if (this.occupation === 'boit') this.assoiffee = Math.max(0, this.assoiffee - e.gorgee * dt);
    const digere = this.panse * (1 - Math.exp(-monde / DIGESTION));
    this.panse -= digere;
    this.energie = Math.min(e.reserve, this.energie + digere * l.digere * 1e6 - repos * monde - this.effort * dt);
    // Un litre emporte 2,4 millions de joules en s'évaporant : c'est ainsi qu'elle se refroidit en courant.
    this.assoiffee += (eauParJour(M, t.T, l) * monde) / JOUR + (0.3 * this.effort * dt) / 2.4e6;
    if (this.energie <= 0) this.mort = 'faim';
    else if (this.assoiffee >= e.soif) this.mort = 'soif';
  }

  /** Jours qu'elle tiendrait encore sans manger ; sans boire. */
  jours(T: number, l = this.lois!): { faim: number; soif: number } {
    const M = this.espece.corps.masse;
    return { faim: (this.energie + this.panse * l.digere * 1e6) / (auRepos(M, l) * JOUR), soif: (this.espece.soif - this.assoiffee) / eauParJour(M, T, l) };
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
export function tableDe(u: Univers, l: Lieu, cap: number): Table & { visee: Touffe | null } {
  const devant = avance(l, 0.7 * Math.sin(cap), -0.7 * Math.cos(cap), u.systeme.de('terre').rayon);
  const eau = u.niveauEau(devant);
  const lac = (u.eaux?.lacA(devant.latitude, devant.longitude) ?? -1) >= 0;
  const v = u.vert(l);
  const vise = choisir(v ? u.paturage.autour(u, l, 3, v) : [], cap);
  return {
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
export function lireAnimal(a: Animal, u: Univers): Lecture {
  const l = loisVie(u);
  const { masse: M } = a.espece.corps;
  const lieu = a.marche.lieu;
  const T = u.temperatureIci(lieu);
  if (a.mort) return { nom: `${a.espece.nom} morte`, causes: [a.mort === 'faim' ? { loi: 'metabolisme', texte: 'Elle n’avait plus rien à brûler : son cœur s’est arrêté.' } : { loi: 'soif', texte: 'Elle avait perdu trop d’eau : son sang ne coulait plus, son cœur s’est arrêté.' }] };
  const v = Math.hypot(a.marche.v[0], a.marche.v[1]);
  const metre = parMetre(M, u.g, l);
  const j = a.jours(T, l);
  const causes: Maillon[] = [
    { loi: 'coeur', texte: `Son cœur bat ${fr(a.coeur)} fois par minute${a.dette > 2000 ? ' : ses muscles ont brûlé plus d’oxygène qu’il n’en portait, il rembourse.' : v > 2.6 ? ' : ses muscles réclament de l’oxygène.' : '. Il pousse l’oxygène des poumons vers les muscles.'}` },
    { loi: 'effort', texte: `Un mètre lui coûte ${fr(metre)} J. À pleine course, son souffle tient encore ${fr(deux(portee(a, metre, u.g, l) / 100) * 100)} m.` },
    { loi: 'metabolisme', texte: `Au repos, elle brûle ${fr(auRepos(M, l))} W. Elle tiendrait ${dire(j.faim)} sans manger.` },
    { loi: 'digestion', texte: `Sa panse contient ${fr(Math.round(a.panse * 100) * 10)} g d’herbe sèche. Il lui en faut ${fr(herbeParJour(M, l), 1)} kg par jour.` },
    { loi: 'soif', texte: `Elle a perdu ${fr(a.assoiffee, 1)} L d’eau. Elle tiendrait ${dire(j.soif)} sans boire ni manger d’herbe fraîche.` },
  ];
  const vert = u.vert(lieu);
  const n = vert ? nourrit(vert.pousse * vert.herbe, M, l) : 0;
  causes.push({ loi: 'photosynthese', texte: n < 1 ? 'Rien à brouter ici.' : `L’herbe d’ici nourrirait ${fr(deux(n))} gazelles par km².` });
  return { nom: { repos: 'Gazelle', broute: 'Gazelle, elle broute', boit: 'Gazelle, elle boit', bouge: v > 2.6 ? 'Gazelle, elle court' : 'Gazelle' }[a.occupation], causes };
}
const dire = (j: number): string => (!Number.isFinite(j) ? 'sans fin' : j < 1 ? `${fr(Math.max(0, j * 24))} h` : `${fr(j, j < 10 ? 1 : 0)} jours`);
/** Distance à pleine course avant que l'oxygène ne la rattrape (m). */
function portee(a: Animal, metre: number, g: number, l: LoisVie): number {
  const { masse, course } = a.espece.corps;
  const v = course * forces(g);
  const manque = metre * v + auRepos(masse, l) - parOxygene(masse);
  return manque <= 0 ? 1e6 : (Math.max(0, a.haleine - 0.3) * a.espece.credit * masse * v) / manque;
}
