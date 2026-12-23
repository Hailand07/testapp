import { auRepos, parMetre } from './animal';
import { avance, IMMOBILE, Marche, type Gabarit, type Milieu, type Ordre } from './marche';
import type { Percu } from './sens';
import type { Lieu, Univers } from './univers';

/**
 * Les petits corps : criquet, abeille, poisson (VISION.md §7.1), sans affichage. La même `Marche`, les mêmes lois d'échelle que la gazelle ;
 * trois choses changent, et ce sont des lois :
 *  - leur corps ne se chauffe pas : son feu est une petite part de celui d'une bête chaude, et suit la température de l'air ou de l'eau ;
 *  - voler, c'est pousser de l'air vers le bas : puissance = poids × √(poids / 2 ρ S) / rendement (le disque que balaient les ailes) ;
 *  - l'oxygène : des tuyaux d'air vont droit aux muscles de l'insecte ; le poisson prend celui que l'eau garde dissous, moins si elle est chaude.
 */
export type Sorte = 'criquet' | 'abeille' | 'poisson';
export interface EspecePetite {
  sorte: Sorte; nom: string; corps: Gabarit;
  /** Longueur du corps, et d'une aile (m). */
  long: number; aile: number;
  /** Énergie gardée (J), ventre plein (kg), ce qu'il avale (kg/s), et ce que rend un kilo (MJ ; 0 : comme l'herbe). */
  reserve: number; ventre: number; bouchee: number; force: number;
  /** Battements par minute à 20 °C, au repos. */
  coeur: number;
  /** Ce que ses muscles peuvent brûler sans oxygène (J/kg). */
  credit: number;
}
/** Mesures : criquet migrateur (2 g, 5 cm) ; abeille (0,1 g, 1,3 cm, vole à 7 m/s) ; tilapia (250 g, 22 cm). Crédit et cœurs : ordres de grandeur. */
export const CRIQUET: EspecePetite = {
  sorte: 'criquet', nom: 'Criquet', long: 0.05, aile: 0.05, reserve: 8000, ventre: 2e-4, bouchee: 6e-8, force: 0, coeur: 60, credit: 2e4,
  corps: { masse: 2e-3, jambe: 0.02, taille: 0.018, profond: 0.01, largeur: 0.01, surface: 1.5e-4, densite: 0.8, course: 0.35, poussee: 8, nage: 0.2, elan: 0.9, prevoit: 0, ailes: 17, croisiere: 4 },
};
export const ABEILLE: EspecePetite = {
  sorte: 'abeille', nom: 'Abeille', long: 0.013, aile: 0.0097, reserve: 150, ventre: 4e-5, bouchee: 5e-6, force: 6.4, coeur: 80, credit: 2e4,
  corps: { masse: 1e-4, jambe: 0.004, taille: 0.005, profond: 0.003, largeur: 0.004, surface: 1.2e-5, densite: 0.8, course: 0.06, poussee: 6, nage: 0.1, elan: 0.1, prevoit: 0, ailes: 22, croisiere: 7 },
};
export const POISSON: EspecePetite = {
  sorte: 'poisson', nom: 'Poisson', long: 0.22, aile: 0, reserve: 9e5, ventre: 4e-3, bouchee: 2e-6, force: 0, coeur: 40, credit: 3500,
  corps: { masse: 0.25, jambe: 0.001, taille: 0.08, profond: 0.16, largeur: 0.03, surface: 1.6e-3, densite: 1, course: 0.05, poussee: 0.5, nage: 0, elan: 0.35, prevoit: 0, nageoires: 14, croisiere: 1.6 },
};
export const ESPECES: Record<Sorte, EspecePetite> = { criquet: CRIQUET, abeille: ABEILLE, poisson: POISSON };

export interface LoisPetits { feu: number; effort: number; digere: number; /** Part du feu d'un corps chaud, à 20 °C ; ce que multiplient dix degrés. */ froid: number; q10: number; /** Part de l'énergie brûlée qui passe à l'air. */ aile: number; /** mg/L × °C. */ dissous: number }
export const loisPetits = (u: Univers): LoisPetits => {
  const v = (c: string) => u.registre.valeur(c);
  return { feu: v('feu'), effort: v('effort'), digere: v('digere'), froid: v('froid') / 100, q10: v('q10'), aile: v('aile') / 100, dissous: v('dissous') };
};
/** Au rythme de la chaleur : 1 à 20 °C. Au-delà de 45 °C, la chair cuit ; on ne prolonge pas la loi. */
export const rythmeDe = (T: number, l: Pick<LoisPetits, 'q10'>): number => l.q10 ** ((Math.min(318, Math.max(268, T)) - 293) / 10);
/** Ce que brûle au repos un corps froid (W). */
export const feuFroid = (m: number, T: number, l: LoisPetits): number => auRepos(m, l as never) * l.froid * rythmeDe(T, l);
/** Puissance (W) pour porter `N` newtons avec des ailes longues de `aile` mètres. */
export const puissanceVol = (N: number, aile: number, l: LoisPetits): number => (N * Math.sqrt(Math.max(0, N) / (2 * 1.2 * Math.PI * aile * aile))) / Math.max(1e-3, l.aile);
/** Oxygène que l'eau garde dissous au contact de l'air (mg/L) : 14,6 à 0 °C, 9,1 à 20 °C, 7,6 à 30 °C ; plus rien quand elle bout. */
export const oxygeneEau = (T: number, l: Pick<LoisPetits, 'dissous'>): number => (T >= 373 ? 0 : l.dissous / (31.6 + Math.max(0, T - 273.15)));
/** Herbe ou algue sèche qu'il lui faut par jour (kg) : deux fois et demie le repos, comme les autres. */
export const parJour = (e: EspecePetite, T: number, l: LoisPetits): number => (2.5 * feuFroid(e.corps.masse, T, l) * 86400) / Math.max(1e-9, (e.force || l.digere) * 1e6);

/** Part du vent (mesuré à 10 m) qui souffle à la hauteur `z`, au-dessus d'une prairie : loi logarithmique, rugosité de 3 cm. */
export const abri = (z: number): number => Math.min(1, Math.log(1 + z / 0.03) / Math.log(1 + 10 / 0.03));

/** Une place où aller : vers l'est, vers le nord, et sa hauteur au-dessus du sol (m). */
export interface But { e: number; n: number; h: number; /** Ce qui l'attend là. */ quoi: 'herbe' | 'fleur' | 'nid' | 'algue' }
export interface TablePetite {
  T: number; but: But | null; percu: Percu | null; danger: number;
  /** Nourriture à portée de bouche (kg). */ offre: number;
  /** Les siens : leur milieu (m), leur vitesse, le plus proche. */
  autres: { e: number; n: number; v: [number, number]; pres: { e: number; n: number; d: number } | null } | null;
  /** Lumière du moment (0 à 1). */ lumiere: number;
}
export type BesoinPetit = 'rien' | 'faim' | 'peur' | 'nid' | 'banc' | 'souffle' | 'eau';

export class Petit {
  readonly marche: Marche;
  energie: number;
  ventre: number;
  dette = 0;
  coeur: number;
  souffles = 20;
  battement = 0;
  souffle = 0;
  /** Puissance de ses muscles (W), et celle de ses seules ailes. */
  effort = 0;
  occupation: 'repos' | 'mange' | 'bouge' | 'vol' = 'repos';
  besoin: BesoinPetit = 'rien';
  mort: null | 'faim' | 'air' | 'age' = null;
  mortDepuis = 0;
  /** Depuis quand on lui prête un corps (s). */
  vecu = 0;
  frayeur = 0;
  percu: Percu | null = null;
  but: But | null = null;
  libre = 9;
  /** Avalé pendant la dernière image (kg). */
  bouchee = 0;
  /** Hauteur de vol voulue (m au-dessus du sol), quand on la mène ou qu'elle voyage. */
  vise = 1;
  private fuite = 0;
  /** Elle s'accroche à la fleur ou au nid. */
  private tient = false;
  private bond = 0;
  private tour: number;
  private flane = 0;

  constructor(readonly espece: EspecePetite, lieu: Lieu, readonly id = 0, /** Un tirage qui n'est qu'à lui (0 à 1). */ readonly tirage = 0.5) {
    this.marche = new Marche(lieu, espece.corps);
    this.marche.cap = tirage * 6.28;
    this.energie = espece.reserve * (0.6 + 0.3 * tirage);
    this.ventre = espece.ventre * 0.4 * tirage;
    this.coeur = espece.coeur;
    this.tour = tirage * 10;
  }
  get haleine(): number { return Math.max(0, 1 - this.dette / (this.espece.credit * this.espece.corps.masse)); }
  get vole(): boolean { return !this.marche.auSol && !!this.marche.parts.ailes; }

  avancer(dt: number, monde: number, o: Ordre, m: Milieu, t: TablePetite, l: LoisPetits): void {
    this.percu = t.percu;
    this.but = t.but;
    this.tour += dt;
    this.vecu += dt;
    const mene = !!(o.est || o.nord || o.sauter);
    this.libre = mene ? 0 : this.libre + dt;
    this.frayeur = this.mort ? 0 : Math.max(this.frayeur * Math.exp(-dt / 2), Math.min(1.2, t.danger));
    if (t.danger > 0.3 && t.percu) this.fuite = t.percu.cap + Math.PI;
    let ordre: Ordre = IMMOBILE;
    if (!this.mort) {
      const sol = m.sol(this.marche.lieu).h;
      const eau = m.eau(this.marche.lieu);
      const h = (Number.isNaN(this.marche.y) ? sol : this.marche.y) - Math.max(sol, this.espece.sorte === 'poisson' ? sol : eau.niveau);
      const fond = eau.niveau - sol;
      ordre = this.espece.sorte === 'poisson' ? this.nager(dt, o, mene, t, h, fond, m.g) : this.espece.sorte === 'abeille' ? this.butiner(dt, o, mene, h) : this.sauteler(dt, o, mene, h);
      // À bout de souffle, il va moins vite.
      if (this.haleine < 0.3) ordre = { ...ordre, limite: (this.espece.corps.croisiere ?? 1) * (0.15 + 1.5 * this.haleine) };
    }
    // Tout près du sol, l'air est presque immobile : le vent se compte à dix mètres de haut.
    const z = Math.max(0, (this.marche.auSol || Number.isNaN(this.marche.y) ? 0 : this.marche.y - m.sol(this.marche.lieu).h) + 0.5 * this.espece.corps.taille);
    const f = abri(z);
    this.marche.avancer(dt, ordre, { ...m, vent: [m.vent[0] * f, m.vent[1] * f] });
    this.vivre(dt, Math.min(monde, 60 * dt), m.g, t, l);
  }

  private vers(c: number, part: number, plus: Partial<Ordre> = {}): Ordre { return { est: part * Math.sin(c), nord: -part * Math.cos(c), courir: false, sauter: false, ...plus }; }

  /** Le criquet : il marche vers l'herbe, saute quand il a peur, ouvre ses ailes en l'air. */
  private sauteler(dt: number, o: Ordre, mene: boolean, h: number): Ordre {
    const { marche } = this;
    this.bond = Math.max(0, this.bond - dt);
    const enAir = (c: Ordre): Ordre => (this.bond > 0 ? { ...c, courir: true, voler: true, haut: h < 0.9 ? 1 : 0 } : { ...c, voler: h > 0.25, haut: -0.8 });
    if (mene) {
      this.besoin = 'rien';
      if (marche.auSol && (o.sauter || o.courir)) { this.bond = o.courir ? 1.6 : 0.5; return { ...o, sauter: true }; }
      if (!marche.auSol && o.courir) this.bond = 0.3;
      return marche.auSol ? o : enAir(o);
    }
    if (!marche.auSol) return enAir(this.vers(marche.cap, this.bond > 0 ? 1 : 0.2));
    if (this.libre < 1) return IMMOBILE;
    if (this.frayeur > 0.95) {
      [this.besoin, this.bond] = ['peur', 1.1];
      return this.vers(this.fuite + (this.tirage - 0.5), 1, { sauter: true });
    }
    if (this.but && this.ventre < (this.besoin === 'faim' ? 0.95 : 0.6) * this.espece.ventre) {
      this.besoin = 'faim';
      const d = Math.hypot(this.but.e, this.but.n);
      return d < 0.03 ? IMMOBILE : this.vers(Math.atan2(this.but.e, -this.but.n), d > 0.2 ? 1 : 0.5);
    }
    this.besoin = 'rien';
    return IMMOBILE;
  }

  /** L'abeille : de fleur en fleur, puis au nid quand son jabot est plein. */
  private butiner(dt: number, o: Ordre, mene: boolean, h: number): Ordre {
    const { marche } = this;
    if (mene) {
      if (o.sauter) this.vise = Math.min(9, Math.max(this.vise, h) + 1);
      this.besoin = 'rien';
      return { ...o, sauter: false, courir: true, voler: true, haut: Math.max(-1.5, Math.min(1.5, (this.vise - h) * 2)) };
    }
    if (this.libre < 1.2) return { ...IMMOBILE, voler: !marche.auSol, haut: 0 };
    this.vise += (1 - this.vise) * Math.min(1, dt);
    const b = this.but;
    if (this.frayeur > 0.95) { this.besoin = 'peur'; return this.vers(this.fuite, 1, { voler: true, haut: h < 2 ? 1.2 : 0, courir: true }); }
    // La nuit, ou sans rien à prendre, elle se pose.
    if (!b) { this.besoin = 'rien'; return { ...IMMOBILE, voler: h > 0.02, haut: -0.4 }; }
    this.besoin = b.quoi === 'nid' ? 'nid' : 'faim';
    const d = Math.hypot(b.e, b.n);
    const c = Math.atan2(b.e, -b.n);
    // Elle s'accroche à la fleur ou au bord du nid : c'est lui qui la porte, ses ailes se reposent.
    const prise = this.tient ? 0.12 : 0.06;
    this.tient = d < prise && Math.abs(h - b.h) < prise;
    if (this.tient) return this.vers(c, (4 * d) / (0.4 * (this.espece.corps.croisiere ?? 1)), { voler: true, tenu: true, haut: (b.h - h) * 4 });
    const haut = d > 1.2 ? b.h + 0.35 + 0.1 * Math.sin(this.tour * 1.7) : b.h + 0.1 * Math.min(1, d);
    const vite = Math.min(1, d / 1.9);
    return this.vers(c, Math.max(0.02, vite), { voler: true, haut: Math.max(-0.9, Math.min(1.2, (haut - h) * 3)), courir: d > 6 });
  }

  /** Le poisson : avec les siens, là où les algues poussent, loin des bords et des ombres. */
  private nager(dt: number, o: Ordre, mene: boolean, t: TablePetite, h: number, fond: number, g: number): Ordre {
    const { marche } = this;
    const eau = marche.trempe > 0.5 * this.espece.corps.taille;
    if (!eau) {
      this.besoin = 'eau';
      // Échoué, il se débat : chaque coup de queue le fait sauter.
      const saute = g < 40 && this.tour % 1.3 < dt && this.haleine > 0.2;
      return mene ? { ...o, voler: true } : { ...this.vers(this.tour * 2.4, 0.4), sauter: saute, voler: true };
    }
    this.bond = Math.max(0, this.bond - dt);
    if (o.sauter) this.bond = 0.5;
    const milieu = Math.min(0.55 * fond, fond - 0.22) + 0.06 * Math.sin(this.tour * 0.7 + 6 * this.tirage) + (this.tirage - 0.5) * 0.2 * Math.min(1, fond);
    let haut = this.bond > 0 ? 2.6 : Math.max(-0.4, Math.min(0.4, (Math.max(0.05, milieu) - h) * 1.5));
    if (mene) { this.besoin = 'rien'; return { ...o, sauter: false, courir: o.courir || this.bond > 0, voler: true, haut }; }
    if (this.libre < 1) return { ...IMMOBILE, voler: true, haut };
    if (this.frayeur > 0.6) { this.besoin = 'peur'; return this.vers(this.fuite + (marche.devantEau ? 1.4 : 0), 1, { voler: true, courir: true, haut }); }
    if (this.dette > 0.3 * this.espece.credit * this.espece.corps.masse) { this.besoin = 'souffle'; return { ...IMMOBILE, voler: true, haut }; }
    // Chacun suit trois règles : pas trop loin, pas trop près, du même côté que les autres.
    if (marche.devantEau) this.flane += 2.2 * dt * (this.tirage > 0.5 ? 3 : -3);
    else this.flane += 0.5 * Math.sin(this.tour * 0.37 + 9 * this.tirage) * dt;
    let [e, n] = [0.35 * Math.sin(this.flane), -0.35 * Math.cos(this.flane)];
    const x = t.autres;
    this.besoin = 'rien';
    if (x) {
      const d = Math.hypot(x.e, x.n);
      if (d > 1.2) this.besoin = 'banc';
      e += x.e * 0.35 + x.v[0] * 0.8;
      n += x.n * 0.35 + x.v[1] * 0.8;
      if (x.pres && x.pres.d < 0.35) { e -= (x.pres.e / x.pres.d) * 0.7; n -= (x.pres.n / x.pres.d) * 0.7; }
    }
    if (this.ventre < 0.5 * this.espece.ventre && t.offre > 0 && this.besoin === 'rien') { this.besoin = 'faim'; haut = Math.max(-0.4, Math.min(0.4, (0.08 - h) * 1.5)); }
    const fort = Math.hypot(e, n);
    const k = Math.min(0.9, fort) / (fort || 1);
    if (!marche.devantEau) this.flane += 0.4 * dt * Math.atan2(Math.sin(Math.atan2(e, -n) - this.flane), Math.cos(Math.atan2(e, -n) - this.flane));
    return marche.devantEau ? this.vers(this.flane, 0.5, { voler: true, haut }) : { est: e * k, nord: n * k, courir: false, sauter: false, voler: true, haut };
  }

  private vivre(dt: number, monde: number, g: number, t: TablePetite, l: LoisPetits): void {
    const e = this.espece;
    const M = e.corps.masse;
    const { marche } = this;
    this.bouchee = 0;
    const r = rythmeDe(t.T, l);
    if (this.mort) {
      this.mortDepuis += dt;
      this.coeur = Math.max(0, this.coeur - 15 * dt);
      [this.effort, this.occupation, this.souffles] = [0, 'repos', 0];
      this.battement += (this.coeur * dt) / 60;
      return;
    }
    const repos = feuFroid(M, t.T, l);
    const v = Math.hypot(...marche.v);
    const force = (n: 'ailes' | 'nageoires') => Math.hypot(...(marche.parts[n] ?? [0, 0, 0])) * M;
    // Pousser l'eau : la force fois la vitesse, dont un cinquième seulement est rendu.
    this.effort = e.aile && !marche.auSol ? puissanceVol(force('ailes'), e.aile, l) : e.sorte === 'poisson' ? (marche.trempe > 0.4 * e.corps.taille ? (force('nageoires') * v) / 0.2 : 3 * repos) : parMetre(M, g, l as never) * v;
    // Trachées ou branchies : ce qui peut entrer d'oxygène.
    const dans = e.sorte !== 'poisson' ? 1.6 * (e.aile ? puissanceVol(M * 9.81, e.aile, { ...l, aile: 0.04 }) : 0) : marche.trempe > 0.4 * e.corps.taille ? 7 * feuFroid(M, 293, l) * Math.max(0, Math.min(1.3, (oxygeneEau(t.T, l) - 1.5) / 7.6)) : 0;
    const besoin = repos + this.effort;
    const rendu = Math.min(Math.max(0, dans - besoin), this.dette / 12);
    this.dette = Math.max(0, this.dette + (Math.max(0, besoin - dans) - rendu) * dt);
    const part = Math.min(1, this.effort / Math.max(1e-9, dans || repos));
    const but = e.coeur * r * (1 + 1.4 * Math.max(part, 0.6 * Math.min(1, this.frayeur), rendu > 0 ? 0.6 : 0));
    this.coeur += (but - this.coeur) * (1 - Math.exp(-dt / 3));
    this.souffles += (e.coeur * 0.7 * r * (1 + 3 * part) - this.souffles) * (1 - Math.exp(-dt / 2));
    this.battement += (this.coeur * dt) / 60;
    this.souffle += (this.souffles * dt) / 60;
    this.occupation = this.vole ? 'vol' : v > 0.04 ? 'bouge' : 'repos';
    if (t.offre > 0 && this.ventre < e.ventre && (e.sorte === 'poisson' ? v < 0.6 : v < 0.15)) {
      this.bouchee = Math.min(t.offre, e.ventre - this.ventre, e.bouchee * (e.sorte === 'abeille' ? dt : monde));
      this.ventre += this.bouchee;
      this.occupation = 'mange';
    }
    // L'abeille garde son jabot pour les siens : elle n'en brûle que ce qu'il lui faut.
    const digere = e.sorte === 'abeille' ? Math.min(this.ventre, this.energie < 0.8 * e.reserve ? (repos * monde + this.effort * dt) / (e.force * 1e6) : 0) : this.ventre * (1 - Math.exp((-monde * r) / 14400));
    this.ventre -= digere;
    this.energie = Math.min(e.reserve, this.energie + digere * (e.force || l.digere) * 1e6 - repos * monde - this.effort * dt);
    if (this.energie <= 0) this.mort = 'faim';
    else if (this.haleine <= 0) this.mort = 'air';
  }
  /** Jours qu'il tiendrait sans manger. */
  jours(T: number, l: LoisPetits): number { return (this.energie + this.ventre * (this.espece.force || l.digere) * 1e6) / (feuFroid(this.espece.corps.masse, T, l) * 86400); }
}

/** Où est `b`, vu de `a` (m, est et nord). */
export const entre = (a: Lieu, b: Lieu, R: number): [number, number] => {
  const dl = b.longitude - a.longitude;
  return [(dl - 2 * Math.PI * Math.round(dl / (2 * Math.PI))) * Math.cos(a.latitude) * R, (b.latitude - a.latitude) * R];
};
export { avance };
