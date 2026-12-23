import type { V3 } from './astres';
import { N, NIVEAUX, maille, sommet } from './carreaux';
import { direction, R0, type Relief } from './relief';
import type { Lieu, Univers } from './univers';

/**
 * Un corps sur la Terre, celui du Marcheur ou d'un animal : des forces, rien d'autre. Seuls ses chiffres changent (`Gabarit`).
 * Il marche sur les facettes mêmes qu'on voit. À chaque instant on additionne ce qui agit sur lui (par kilo) :
 * son poids, la réaction du sol, le frottement de ses pieds, le vent, l'eau, un tronc. Leur somme est son accélération.
 * Glisser, tomber, être emporté par une tempête ou flotter ne sont écrits nulle part : cela sort de la somme.
 * Toutes les directions sont locales : [est, nord, haut].
 */

/** Longueur de ses jambes et sa taille (m), les mêmes que son dessin (marcheur/pose.ts) ; sa masse (kg). */
export const JAMBE = 0.66;
export const TAILLE_CORPS = 1.43;
export const MASSE = 60;
/** Il n'entre pas de lui-même dans une eau plus profonde (m) : la taille. */
export const PROFOND = 0.95;
export const VENT_AU_SOL = 0.7;
const REPONSE = 0.18;
const PAS_DE_TEMPS = 1 / 120;

/** Ce qui distingue un corps d'un autre. */
export interface Gabarit {
  /** kg ; longueur des jambes, hauteur du corps, profondeur d'eau où il s'arrête, demi-largeur (m). */
  masse: number; jambe: number; taille: number; profond: number; largeur: number;
  /** Surface qu'il offre à l'air et à l'eau (m²) ; un corps plein d'air est un peu plus léger que l'eau. */
  surface: number; densite: number;
  /** Course sur le plat (m/s), poussée la plus forte de ses jambes, et dans l'eau (m/s²). */
  course: number; poussee: number; nage: number;
  /** Élan de son saut, comparé à celui d'un humain ; jusqu'où il regarde devant lui, en distances d'arrêt. */
  elan: number; prevoit: number;
  /** Poussée la plus forte de ses ailes dans l'air, de ses nageoires dans l'eau (m/s²), et vitesse voulue en vol ou à la nage (m/s). */
  ailes?: number; nageoires?: number; croisiere?: number;
}
export const HUMAIN: Gabarit = { masse: MASSE, jambe: JAMBE, taille: TAILLE_CORPS, profond: PROFOND, largeur: 0.2, surface: 0.36 * TAILLE_CORPS, densite: 0.93, course: 4.2, poussee: 6, nage: 1.2, elan: 1, prevoit: 0 };
/** Freinage par l'eau (1000 kg/m³) ou par l'air (1,2), par kilo : ½ ρ C S / m. Au ras du sol, le vent est plus faible qu'à dix mètres. */
export const freinage = (c: Gabarit, rho: number) => (0.5 * rho * 1.1 * c.surface) / c.masse;

export type EtatMarche = 'debout' | 'marche' | 'course' | 'glisse' | 'air' | 'nage';
/** Le sol sous un point : sa hauteur, et sa montée vers l'est et vers le nord (m par m). */
export interface Facette { h: number; est: number; nord: number }
export interface Eau { niveau: number; gelee: boolean; courant: [number, number] }
export interface Milieu {
  g: number;
  R: number;
  /** Adhérence des pieds sur le sol, et sur la glace. */
  mu: number;
  muGlace: number;
  v0: number;
  vent: [number, number];
  sol(l: Lieu): Facette;
  eau(l: Lieu): Eau;
  /** Les troncs proches, depuis un lieu : vers l'est, vers le nord, rayon (m). */
  troncs(l: Lieu): { e: number; n: number; r: number }[];
}
/** Où il veut aller : longueur 0 à 1. */
export interface Ordre { est: number; nord: number; courir: boolean; sauter: boolean; /** Vitesse qu'il ne peut pas dépasser en ce moment (m/s) : son souffle. */ limite?: number; /** Il bat des ailes, ou des nageoires ; et monte à cette vitesse (m/s). */ voler?: boolean; haut?: number; /** Il s'accroche à une fleur, à une branche : c'est elle qui le porte. */ tenu?: boolean }
export const IMMOBILE: Ordre = { est: 0, nord: 0, courir: false, sauter: false };

export type NomForce = 'P' | 'N' | 'f' | 'vent' | 'archimede' | 'eau' | 'arbre' | 'bras' | 'prise' | 'ailes' | 'nageoires' | 'pouvoir';

/** On marche en se laissant tomber d'un pied sur l'autre, comme un pendule : au plus confortable, v² = g × jambe / 4 (nombre de Froude). */
export const allureMarche = (g: number, jambe = JAMBE): number => 0.5 * Math.sqrt(g * jambe) * forces(g);
/** Au-delà de quatre fois la pesanteur terrestre, ses jambes ne le portent plus. */
export const forces = (g: number): number => Math.min(1, Math.max(0, (4 - g / 9.81) / 3));
/** En montée on ralentit, en descente douce on accélère un peu (loi de Tobler, mesurée sur des randonneurs) : 1 sur le plat. */
export const enPente = (montee: number): number => Math.exp(-3.5 * (Math.abs(montee + 0.05) - 0.05));

/** Les directions est et nord d'un lieu, dans les axes de la Terre. */
const axes = (l: Lieu): [V3, V3] => {
  const [sa, ca, so, co] = [Math.sin(l.latitude), Math.cos(l.latitude), Math.sin(l.longitude), Math.cos(l.longitude)];
  return [[-so, 0, -co], [-sa * co, ca, sa * so]];
};
export const avance = (l: Lieu, e: number, n: number, R: number): Lieu => {
  if (Math.abs(l.latitude) > 1.5) {
    // Tout près d'un pôle, est et nord tournent à chaque pas : on avance tout droit dans l'espace.
    const [E, Nd] = axes(l);
    const d = direction(l.latitude, l.longitude);
    ajouter(d, E, e / R);
    ajouter(d, Nd, n / R);
    return { latitude: Math.atan2(d[1], Math.hypot(d[0], d[2])), longitude: Math.atan2(-d[2], d[0]) };
  }
  const lo = l.longitude + e / (R * Math.cos(l.latitude));
  return { latitude: l.latitude + n / R, longitude: lo > Math.PI ? lo - 2 * Math.PI : lo < -Math.PI ? lo + 2 * Math.PI : lo };
};
const long = (v: V3) => Math.hypot(v[0], v[1], v[2]);
const ps = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ajouter = (a: V3, b: V3, k = 1) => { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; };

export class Marche {
  /** Altitude de ses pieds (m). */
  y = NaN;
  /** Vitesse (m/s). */
  v: V3 = [0, 0, 0];
  auSol = true;
  etat: EtatMarche = 'debout';
  /** Direction du corps (rad, 0 : vers le sud, puis vers l'est). */
  cap = 0.55;
  normale: V3 = [0, 0, 1];
  /** Ce qui a agi sur lui pendant la dernière image, en moyenne (m/s²). */
  parts: Partial<Record<NomForce, V3>> = {};
  /** L'accélération qui en est sortie (m/s²). */
  a: V3 = [0, 0, 0];
  /** Hauteur de la dernière chute (m) et vitesse à l'arrivée ; profondeur de l'eau autour de lui. */
  chute = { hauteur: 0, vitesse: 0, numero: 0 };
  trempe = 0;
  /** Il refuse d'avancer : l'eau devant lui est trop profonde. */
  devantEau = false;
  /** Ce qui le tient et le tire en ce moment (m/s², est et nord) : la prise d'un autre corps. */
  tire: [number, number] | null = null;
  private sommet = 0;

  constructor(public lieu: Lieu, readonly corps: Gabarit = HUMAIN) {}

  /** Le pose quelque part, debout et immobile. */
  poser(l: Lieu): void {
    this.lieu = { ...l };
    this.y = NaN;
    this.v = [0, 0, 0];
    this.auSol = true;
  }

  avancer(dt: number, o: Ordre, m: Milieu): void {
    const sous = this.appui(this.lieu, m);
    if (Number.isNaN(this.y)) this.y = this.sommet = sous.h;
    // Le sol lui-même a bougé (données plus fines, mer qui monte ou qui gèle) : il suit.
    if (this.auSol && this.y < sous.h) this.y = sous.h;
    const eau = m.eau(this.lieu);
    // Un nageur commence entre deux eaux.
    if (this.corps.nageoires && this.auSol && !eau.gelee && eau.niveau - sous.h > 2 * this.corps.taille) [this.y, this.auSol] = [Math.max(this.y, sous.h + 0.5 * Math.min(2, eau.niveau - sous.h)), false];
    if (!this.corps.nageoires && !eau.gelee && eau.niveau - this.y > this.corps.taille + 3) [this.y, this.auSol] = [eau.niveau - this.corps.taille, false];
    const troncs = m.troncs(this.lieu);
    const somme = {} as Record<NomForce, V3>;
    this.a = [0, 0, 0];
    this.devantEau = false;
    let [reste, e, n] = [Math.min(dt, 0.1), 0, 0];
    const total = reste;
    if (total <= 0) return;
    let ordre = o;
    while (reste > 1e-9) {
      const h = Math.min(PAS_DE_TEMPS, reste);
      const [de, dn] = this.pas(h, h / total, ordre, m, eau, troncs, e, n, somme);
      e += de;
      n += dn;
      reste -= h;
      ordre = { ...o, sauter: false };
    }
    this.parts = somme;
    this.trempe = eau.gelee ? 0 : Math.max(0, eau.niveau - this.y);
  }

  /** Ce qui le porte ici : la facette, ou la glace si l'eau a gelé. */
  private appui(l: Lieu, m: Milieu, eau = m.eau(l)): Facette & { glace: boolean } {
    const f = m.sol(l);
    return eau.gelee && eau.niveau > f.h ? { h: eau.niveau, est: 0, nord: 0, glace: true } : { ...f, glace: false };
  }

  private pas(dt: number, w: number, o: Ordre, m: Milieu, eau: Eau, troncs: { e: number; n: number; r: number }[], e0: number, n0: number, somme: Record<NomForce, V3>): [number, number] {
    const { v, corps } = this;
    const sol = this.appui(this.lieu, m, eau);
    const a: V3 = [0, 0, 0];
    if (this.auSol && corps.ailes && o.voler && (o.haut ?? 0) > 0) this.decoller();
    const agir = (nom: NomForce, x: V3) => {
      ajouter(a, x);
      ajouter((somme[nom] ??= [0, 0, 0]), x, w);
    };
    if (this.auSol) {
      if (this.y - sol.h > 0.35) this.decoller();
      else this.y = sol.h;
    }
    // --- Ce que le lieu lui fait ---
    agir('P', [0, 0, -m.g]);
    const mouille = eau.gelee ? 0 : Math.min(1, Math.max(0, (eau.niveau - this.y) / corps.taille));
    const freiner = (nom: NomForce, k: number, c: V3) => {
      const r: V3 = [c[0] - v[0], c[1] - v[1], c[2] - v[2]];
      const f = Math.min(k * long(r), 0.5 / dt);
      if (f > 0) agir(nom, [r[0] * f, r[1] * f, r[2] * f]);
    };
    if (mouille > 0) {
      agir('archimede', [0, 0, (m.g * mouille) / corps.densite]);
      freiner('eau', freinage(corps, 1000) * mouille, [eau.courant[0], eau.courant[1], 0]);
    }
    freiner('vent', freinage(corps, 1.2) * (1 - mouille), [m.vent[0] * VENT_AU_SOL, m.vent[1] * VENT_AU_SOL, 0]);

    if (this.tire) agir('prise', [this.tire[0], this.tire[1], 0]);

    // --- Ce que le sol lui rend ---
    const q = Math.hypot(sol.est, sol.nord, 1);
    const n: V3 = [-sol.est / q, -sol.nord / q, 1 / q];
    const voulu = Math.min(1, Math.hypot(o.est, o.nord));
    if (corps.nageoires && !this.auSol && voulu > 0.01) {
      // Un poisson fait demi-tour avant de s'échouer.
      const [u0, u1] = [o.est / Math.hypot(o.est, o.nord), o.nord / Math.hypot(o.est, o.nord)];
      const la = avance(this.lieu, u0 * 0.7, u1 * 0.7, m.R);
      const [e2, f2] = [m.eau(la), m.sol(la)];
      if (e2.gelee || e2.niveau - f2.h < corps.profond) { o = { ...o, est: 0, nord: 0 }; this.devantEau = true; }
    }
    let glisse = false;
    if (this.auSol) {
      const N = -ps(a, n);
      if (N <= 0) this.decoller();
      else {
        const u: [number, number] = voulu > 0.01 ? [o.est / Math.hypot(o.est, o.nord), o.nord / Math.hypot(o.est, o.nord)] : [0, 0];
        const montee = sol.est * u[0] + sol.nord * u[1];
        let vite = Math.min(o.limite ?? Infinity, voulu * (o.courir ? corps.course * forces(m.g) : allureMarche(m.g, corps.jambe)) * enPente(montee));
        if (vite > 0) {
          const devant = Math.max(0.6, (corps.prevoit * (v[0] ** 2 + v[1] ** 2)) / (2 * corps.poussee));
          const la = avance(this.lieu, u[0] * devant, u[1] * devant, m.R);
          const [e2, f2] = [m.eau(la), m.sol(la)];
          if (!e2.gelee && e2.niveau - f2.h > Math.max(corps.profond, eau.niveau - this.y)) [vite, this.devantEau] = [0, true];
        }
        const but: V3 = [u[0] * vite, u[1] * vite, montee * vite];
        const elan: V3 = [0, 1, 2].map((i) => (but[i] - v[i]) / REPONSE) as V3;
        const fort = long(elan);
        if (fort > corps.poussee) for (let i = 0; i < 3; i++) elan[i] *= corps.poussee / fort;
        // Le pied pousse le sol : assez pour tenir et changer d'allure, mais jamais plus que l'adhérence × N.
        const c = ps(a, n);
        const f: V3 = [0, 1, 2].map((i) => elan[i] - (a[i] - c * n[i])) as V3;
        ajouter(f, n, -ps(f, n));
        const [besoin, max] = [long(f), (sol.glace ? m.muGlace : m.mu) * N];
        if (besoin > max) {
          for (let i = 0; i < 3; i++) f[i] *= max / besoin;
          // Il glisse si ce qui l'entraîne dépasse à lui seul le frottement ; sinon, il peine seulement à changer d'allure.
          const entraine = Math.hypot(a[0] - c * n[0], a[1] - c * n[1], a[2] - c * n[2]) > max || sol.glace;
          glisse = entraine && long(v) > 0.4 && Math.hypot(v[0] - but[0], v[1] - but[1]) > 0.5;
        }
        agir('N', [n[0] * N, n[1] * N, n[2] * N]);
        agir('f', f);
      }
    }
    if (!this.auSol && mouille > 0.4 && voulu > 0.01) agir('bras', [o.est * corps.nage, o.nord * corps.nage, 0]);

    // --- Ailes et nageoires : elles poussent l'air ou l'eau, qui les repousse d'autant ---
    const pousse = o.voler && !this.auSol ? (corps.nageoires ?? 0) * (mouille > 0.3 ? mouille : 0) || (corps.ailes ?? 0) * (1 - mouille) : 0;
    if (pousse > 0) {
      const vite = Math.min(o.limite ?? Infinity, (corps.croisiere ?? 1) * (o.courir ? 1 : 0.4));
      const f: V3 = [(o.est * vite - v[0]) / 0.2 - a[0], (o.nord * vite - v[1]) / 0.2 - a[1], ((o.haut ?? 0) - v[2]) / 0.2 - a[2]];
      // À bout de force, porter son poids passe avant avancer.
      f[2] = Math.max(-pousse, Math.min(pousse, f[2]));
      const [plat, reste] = [Math.hypot(f[0], f[1]), Math.sqrt(pousse * pousse - f[2] * f[2])];
      if (plat > reste) for (const i of [0, 1]) f[i] *= reste / plat;
      agir(o.tenu ? 'N' : corps.nageoires ? 'nageoires' : 'ailes', f);
    }

    // --- Un tronc : il ne passe pas au travers ---
    for (const t of troncs) {
      const [x, y] = [e0 - t.e, n0 - t.n];
      const d = Math.hypot(x, y);
      if (d > t.r + corps.largeur || d < 1e-6) continue;
      const entre = ((v[0] + a[0] * dt) * x + (v[1] + a[1] * dt) * y) / d - (t.r + corps.largeur - d) * 4;
      if (entre < 0) agir('arbre', [(-entre * x) / d / dt, (-entre * y) / d / dt, 0]);
    }
    ajouter(this.a, a, w);

    // --- Le mouvement ---
    const moyenne: V3 = [v[0] + (a[0] * dt) / 2, v[1] + (a[1] * dt) / 2, v[2] + (a[2] * dt) / 2];
    ajouter(v, a, dt);
    const saute = o.sauter && this.auSol && !glisse;
    if (saute) {
      v[2] = Math.max(0, v[2]) + m.v0 * corps.elan;
      moyenne[2] = 0;
      this.decoller();
    }
    const [de, dn] = [moyenne[0] * dt, moyenne[1] * dt];
    const ici = this.lieu;
    this.lieu = avance(ici, de, dn, m.R);
    if (Math.abs(ici.latitude) > 1.5) {
      // L'est a tourné sous ses pieds : sa vitesse, elle, va tout droit.
      const [[E, Nd], [E2, N2]] = [axes(ici), axes(this.lieu)];
      const w: V3 = [0, 1, 2].map((i) => E[i] * v[0] + Nd[i] * v[1]) as V3;
      [v[0], v[1]] = [ps(w, E2), ps(w, N2)];
    }
    const la = this.appui(this.lieu, m, eau);
    const y = this.y + moyenne[2] * dt;
    if (this.auSol) {
      // Les jambes suivent le sol, sauf s'il se dérobe plus vite que lui ne tombe : alors il décolle.
      const loin = m.sol(avance(this.lieu, v[0] * 0.2, v[1] * 0.2, m.R)).h;
      if (y - la.h > 0.35 || (!la.glace && y + v[2] * 0.2 - 0.02 * m.g - loin > 0.3 && y > la.h)) {
        this.y = y;
        this.decoller();
      } else this.toucher(la);
    } else {
      this.y = y;
      this.sommet = Math.max(this.sommet, y);
      if (y <= la.h && !saute) {
        const h = this.sommet - la.h;
        if (h > 0.2 && mouille < 0.3) this.chute = { hauteur: h, vitesse: Math.abs(v[2]), numero: this.chute.numero + 1 };
        this.auSol = true;
        this.toucher(la);
      }
    }
    const vite = Math.hypot(v[0], v[1]);
    this.etat = !this.auSol ? (mouille > 0.4 ? 'nage' : 'air') : glisse ? 'glisse' : vite < 0.12 ? 'debout' : vite > 2.6 ? 'course' : 'marche';
    const vers = this.etat === 'glisse' || (vite > 0.25 && this.auSol) ? [v[0], v[1]] : voulu > 0.01 ? [o.est, o.nord] : null;
    if (vers) {
      const d = Math.atan2(vers[0], -vers[1]) - this.cap;
      this.cap += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 10));
    }
    return [de, dn];
  }

  /** Les pieds sur le sol : la vitesse qui y entrait s'arrête, celle qui le longe reste. */
  private toucher(s: Facette): void {
    const q = Math.hypot(s.est, s.nord, 1);
    const n: V3 = [-s.est / q, -s.nord / q, 1 / q];
    this.y = s.h;
    this.sommet = s.h;
    ajouter(this.v, n, -ps(this.v, n));
    this.normale = n;
  }
  private decoller(): void {
    this.auSol = false;
    this.sommet = this.y;
  }
}

// --- Les facettes : le sol tel qu'il est dessiné sous nos pieds ---
/** Les trois axes de chaque face du cube, dans l'ordre de carreaux.ts : on les relit au centre et aux bords. */
const FACES = Array.from({ length: 6 }, (_, f) => {
  const axe = (i: number, j: number): V3 => sommet(f, 0, i, j);
  const n = axe(N / 2, N / 2).map((x) => Math.round(x)) as V3;
  const [x, y] = [axe(N, N / 2), axe(N / 2, N)].map((p) => p.map((c, k) => Math.round(c * Math.SQRT2) - n[k]) as V3);
  return { n, x, y };
});

/** Relit les facettes du niveau le plus fin, sommet par sommet. */
export class Facettes {
  private readonly vus = new Map<number, { p: V3; h: number }>();
  private version = -1;
  constructor(private readonly relief: Pick<Relief, 'altitude' | 'version'>) {}

  private lire(f: number, i: number, j: number): { p: V3; h: number } {
    const cle = (j * (N * 2 ** NIVEAUX + 1) + i) * 6 + f;
    let s = this.vus.get(cle);
    if (!s) {
      const p = sommet(f, NIVEAUX, i, j);
      this.vus.set(cle, (s = { p, h: this.relief.altitude(p, maille(NIVEAUX)) }));
    }
    return s;
  }

  /** Ce que l'on a creusé ou entassé change le sol, pour tout le monde. */
  creuse: ((l: Lieu, R: number, f: Facette) => Facette) | null = null;
  sol(l: Lieu, R = R0): Facette { const f = this.brut(l, R); return this.creuse ? this.creuse(l, R, f) : f; }
  /** Le sol tel que l'eau et le temps l'ont fait. */
  brut(l: Lieu, R = R0): Facette {
    if (this.version !== this.relief.version || this.vus.size > 20000) {
      this.vus.clear();
      this.version = this.relief.version;
    }
    const d = direction(l.latitude, l.longitude);
    const [sa, ca, so, co] = [Math.sin(l.latitude), Math.cos(l.latitude), Math.sin(l.longitude), Math.cos(l.longitude)];
    const f = FACES.reduce((m, x, i) => (ps(x.n, d) > ps(FACES[m].n, d) ? i : m), 0);
    const { n, x, y } = FACES[f];
    const T = N * 2 ** NIVEAUX;
    const rang = (c: number) => Math.min(T - 1, Math.max(0, Math.floor((Math.atan(c / ps(n, d)) / (Math.PI / 2) + 0.5) * T)));
    const [I, J] = [rang(ps(x, d)), rang(ps(y, d))];
    /** Un sommet, vu d'ici : vers l'est, vers le nord (m), et sa hauteur. */
    const la = (i: number, j: number): V3 => {
      const { p, h } = this.lire(f, i, j);
      const [a, b, c] = [p[0] - d[0], p[1] - d[1], p[2] - d[2]];
      return [(-so * a - co * c) * R, (-sa * co * a + ca * b + sa * so * c) * R, h];
    };
    let mieux: Facette = { h: NaN, est: 0, nord: 0 };
    let marge = -Infinity;
    // Les sommets sont écartés de la grille : la facette peut appartenir à une case voisine.
    for (const [a, b] of AUTOUR) {
      const [i, j] = [I + a, J + b];
      if (i < 0 || j < 0 || i >= T || j >= T) continue;
      const [A, C] = [la(i, j), la(i + 1, j + 1)];
      for (const B of [la(i + 1, j), la(i, j + 1)]) {
        const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
        const [u, v] = [(-A[0] * (C[1] - A[1]) + (C[0] - A[0]) * A[1]) / det, (-(B[0] - A[0]) * A[1] + A[0] * (B[1] - A[1])) / det];
        const dedans = Math.min(u, v, 1 - u - v);
        if (dedans <= marge) continue;
        marge = dedans;
        const [p, r] = [B[2] - A[2], C[2] - A[2]];
        mieux = { h: A[2] + u * p + v * r, est: (p * (C[1] - A[1]) - r * (B[1] - A[1])) / det, nord: (r * (B[0] - A[0]) - p * (C[0] - A[0])) / det };
        if (dedans >= 0) return mieux;
      }
    }
    return mieux;
  }
}
const AUTOUR = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

/** L'eau d'une rivière va plus vite quand elle est grosse (géométrie hydraulique de Leopold) : environ 1 m/s. */
export const vitesseCourant = (debit: number): number => 0.6 * Math.max(0, debit) ** 0.1;

/** Le monde tel que son corps le rencontre, sous les lois du moment. */
export function milieuDe(u: Univers, f: Facettes, l: Lieu, troncs: Milieu['troncs']): Milieu {
  const v = (c: string) => u.registre.valeur(c);
  const R = u.systeme.de('terre').rayon;
  return {
    g: u.g, R, mu: v('mu'), muGlace: v('muGlace'), v0: v('v0'), vent: u.vent(l), troncs,
    sol: (x) => f.sol(x, R),
    eau: (x) => ({ niveau: u.niveauEau(x), gelee: u.gelee(x), courant: u.courant(x) }),
  };
}

/** Peut-on se tenir debout ici ? Sur la terre, dans l'eau jusqu'à la taille, ou sur l'eau gelée. */
export const tient = (u: Univers, l: Lieu): boolean => u.niveauEau(l) - u.altitude(l) < PROFOND || u.gelee(l);
