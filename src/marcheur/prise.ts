/**
 * La prise en main : ce que devient un corps quand on le mène (VISION §7 bis et §8). Aucun affichage ici.
 * Le même corps obéit de deux façons : le Marcheur se libère des lois (il vole, marche sur l'eau, ne fatigue pas), l'humain les subit.
 * Repère : y vers le haut ; un cap `l` regarde vers (cos l, −sin l) ; mètres, secondes.
 */
import type { Coup } from './objets';
export type Forme = 'marcheur' | 'humain';
export type Posture = 'debout' | 'accroupi' | 'assis' | 'couche';
export type Milieu = 'sol' | 'air' | 'eau' | 'vol';
export type Action = Coup | 'ramasser' | 'poser';
export interface Commandes {
  /** −1 à 1 : reculer ou avancer, aller à gauche ou à droite, par rapport au regard. */
  avant: number; droite: number;
  /** Direction du regard (rad). Le corps ne la change jamais. */
  lacet: number;
  courir: boolean;
  /** Maintenus. */
  sauter: boolean; descendre: boolean; garde: boolean;
}
export interface Lieu {
  /** Pesanteur (m/s²). */
  g: number;
  /** Hauteur de ce qui porte en un point (sol, rocher), et de la surface de l'eau s'il y en a. */
  sol(x: number, z: number): number;
  eau(x: number, z: number): number | null;
}
export const IMMOBILE: Commandes = { avant: 0, droite: 0, lacet: 0, courir: false, sauter: false, descendre: false, garde: false };

/** Vitesses (m/s) d'un adulte. Un corps plus petit va moins vite, comme la racine de sa taille (nombre de Froude). */
export const VITESSES = { marche: 1.4, course: 6.2, accroupi: 0.6, nage: 0.9, crawl: 1.6, vol: 7, volRapide: 28 } as const;
/** Hauteur du saut sur Terre (m) : l'élan des jambes est le même partout, c'est la pesanteur qui décide de la hauteur. */
export const SAUT = { humain: 0.4, marcheur: 1.1 } as const;
/** Avant de quitter le sol, les genoux plient puis poussent (s) : plus longtemps à l'arrêt qu'en pleine course. */
export const APPEL = { arret: 0.3, course: 0.12 } as const;
/** Un corps a du poids : ce que ses jambes peuvent lui donner ou lui reprendre (m/s²), et la vitesse à laquelle il se tourne (rad/s). */
const ELAN = { part: 3.2, court: 7.5, freine: 4.5, freineCourse: 9 } as const;
const VIRAGE = { marche: 4.6, course: 4.4 } as const;
const TERRE = 9.81;
/** Marche que l'on monte sans sauter (m). */
export const MARCHE = 0.36;
/** L'eau porte un corps quand elle lui arrive à la poitrine : fraction de sa taille debout. */
export const FLOTTE = 1.25;
/** Course : le souffle dure 25 s, revient en 15 s. */
const SOUFFLE = { perte: 1 / 25, retour: 1 / 15, repart: 0.3 } as const;
export const DUREES: Record<Action, number> = { frapper: 0.72, poignarder: 0.66, piquer: 1.05, lancer: 1.35, tirer: 0.95, ramasser: 1.8, poser: 1.8 };
/** Instant de l'action où elle a son effet (fraction de sa durée). */
const EFFET: Record<Action, number> = { frapper: 0.43, poignarder: 0.6, piquer: 0.48, lancer: 0.5, tirer: 0.01, ramasser: 0.5, poser: 0.5 };
/** Viser : le temps d'armer le bras ; pour l'arc, de prendre un trait, de l'encocher et de tendre (s). */
export const ARMER = { lancer: 0.42, tirer: 1.7 } as const;
/** Quand le bras est armé, le lancer en est là de son geste. */
export const ARME = 0.22;
/** Ce que l'on peut lâcher au plus tôt : un arc à moitié tendu. */
const MINI = { lancer: 1, tirer: 0.9 } as const;

const vers = (a: number, b: number, dt: number, v: number): number => a + (b - a) * (1 - Math.exp(-dt * v));
/** Écart entre deux directions, entre −π et π. */
export const ecart = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Va vers une valeur sans dépasser une certaine allure. */
const pas = (a: number, b: number, d: number): number => (b > a ? Math.min(b, a + d) : Math.max(b, a - d));

export class Prise {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  cap = 0;
  posture: Posture = 'debout';
  milieu: Milieu = 'sol';
  /** Avancée du pas ou de la brasse, en foulées ; recule quand le corps recule. */
  cycle = 0;
  souffle = 1;
  /** Ce qu'il reste de force à un humain (0 à 1) : la soif, le froid, le sommeil et le sang l'entament. */
  force = 1;
  /** Une jambe blessée : 0 saine, 1 cassée. */
  jambe = 0;
  /** Vitesse à laquelle il vient de toucher le sol (m/s) ; à lire, puis à remettre à zéro. */
  choc = 0;
  essouffle = false;
  garde = false;
  court = false;
  action: { nom: Action; t: number; fait: boolean } | null = null;
  /** Ce qu'il vient d'encaisser en touchant le sol (0 à 1) : les genoux plient. */
  amorti = 0;
  /** Temps restant avant de quitter le sol (s) ; 0 s'il ne prépare pas de saut. */
  appel = 0;
  /** Vitesse à laquelle il se tourne (rad/s), positive vers sa gauche. */
  tour = 0;
  /** Il vise : ce qu'il fera en lâchant, et combien il est prêt (0 à 1). */
  vise: { quoi: 'lancer' | 'tirer'; pret: number; lache: boolean } | null = null;
  private envol = false;
  private avantSaut = false;
  private avantDescendre = false;
  private depuisSaut = 9;

  constructor(public forme: Forme = 'marcheur', public taille = 1) {}

  get vitesse(): number { return Math.hypot(this.vx, this.vz); }
  /** Vitesse le long du cap : négative quand il recule. */
  get allure(): number { return this.vx * Math.cos(this.cap) - this.vz * Math.sin(this.cap); }

  prendre(p: Posture): void { if (this.milieu === 'sol') this.posture = this.posture === p ? 'debout' : p; }
  agir(nom: Action): boolean {
    if (this.action || (this.milieu !== 'sol' && nom !== 'frapper' && nom !== 'lancer')) return false;
    if (this.posture === 'assis' || this.posture === 'couche') this.posture = 'debout';
    this.action = { nom, t: 0, fait: false }; this.vise = null;
    return true;
  }
  viser(quoi: 'lancer' | 'tirer'): boolean {
    if (this.action || this.vise || this.milieu === 'eau') return false;
    if (this.posture === 'assis' || this.posture === 'couche') this.posture = 'debout';
    this.vise = { quoi, pret: 0, lache: false };
    return true;
  }
  /** Lâcher : le geste part dès que le bras est prêt. */
  lacher(): void { if (this.vise) this.vise.lache = true; }
  /** Baisser son arme sans rien envoyer. */
  renoncer(): void { this.vise = null; }
  /** Prendre une autre forme : on garde sa place, on perd ou on retrouve ses facultés. */
  changer(forme: Forme, taille: number): void {
    this.forme = forme; this.taille = taille; this.souffle = 1; this.essouffle = false; this.force = 1; this.jambe = this.choc = 0;
    this.appel = 0; if (this.milieu === 'vol') this.milieu = 'air';
  }

  /** Ce qui le porte ici : pour le Marcheur, l'eau aussi, tant qu'il n'y est pas entré. */
  private porte(l: Lieu, x: number, z: number): number {
    const s = l.sol(x, z);
    const e = l.eau(x, z);
    return this.forme === 'marcheur' && e !== null && this.milieu !== 'eau' && this.y > e - 0.3 ? Math.max(s, e) : s;
  }
  private profond(l: Lieu): number | null {
    const e = l.eau(this.x, this.z);
    return e !== null && l.sol(this.x, this.z) < e - FLOTTE * this.taille ? e - FLOTTE * this.taille : null;
  }

  /** Avance d'un instant et rend l'action qui vient d'avoir son effet, s'il y en a une. */
  avancer(dt: number, c: Commandes, l: Lieu): Action | null {
    const saute = c.sauter && !this.avantSaut;
    const descend = c.descendre && !this.avantDescendre;
    this.avantSaut = c.sauter; this.avantDescendre = c.descendre;
    this.depuisSaut += dt;
    const n = Math.min(1, Math.hypot(c.avant, c.droite));
    const bouge = n > 0.05;
    if (bouge && (this.posture === 'assis' || this.posture === 'couche')) this.posture = 'debout';
    // Se protéger, c'est renoncer à viser.
    if (this.vise && (c.garde || this.milieu === 'eau')) this.vise = null;
    if (this.vise) {
      const w = this.vise;
      w.pret = Math.min(1, w.pret + dt / ARMER[w.quoi]);
      if (w.lache && w.pret >= MINI[w.quoi]) {
        this.vise = null; this.action = { nom: w.quoi, t: w.quoi === 'lancer' ? ARME : 0, fait: false };
      }
    }
    this.garde = c.garde && !this.action;

    // --- Sauter, voler, plonger ---
    if (saute) {
      if (this.milieu === 'sol') {
        if (this.posture !== 'debout') this.posture = 'debout';
        else if (this.appel > 0) this.envol = true;
        else if (!this.action) { this.appel = this.vitesse > 2 ? APPEL.course : APPEL.arret; this.envol = false; }
      } else if (this.forme === 'marcheur' && this.milieu === 'air') this.milieu = 'vol';
      else if (this.milieu === 'vol' && this.depuisSaut < 0.35) this.milieu = 'air';
      this.depuisSaut = 0;
    }
    if (this.appel > 0 && this.milieu === 'sol' && (this.appel -= dt) <= 0) {
      this.appel = 0; this.vy = Math.sqrt(2 * TERRE * SAUT[this.forme] * this.taille * (this.forme === 'humain' ? this.force * (1 - 0.9 * this.jambe) : 1));
      // Un second appui pendant l'élan : le Marcheur s'envole.
      this.milieu = this.envol && this.forme === 'marcheur' ? 'vol' : 'air';
    }
    if (descend && this.milieu === 'sol' && !this.appel) {
      const e = l.eau(this.x, this.z);
      if (this.forme === 'marcheur' && e !== null && this.y > e - 0.05 && l.sol(this.x, this.z) < e - FLOTTE * this.taille) { this.milieu = 'eau'; this.posture = 'debout'; }
      else this.prendre('accroupi');
    }

    // --- À quelle vitesse ---
    const ampleur = Math.sqrt(this.taille);
    const veutCourir = c.courir && bouge && c.avant >= -0.05 && this.posture !== 'accroupi' && !this.garde && !this.vise && this.jambe < 0.3 && this.force > 0.35;
    if (this.forme === 'humain') {
      if (this.souffle <= 0) this.essouffle = true;
      if (this.souffle > SOUFFLE.repart) this.essouffle = false;
    }
    this.court = veutCourir && !this.essouffle;
    const effort = this.court && (this.milieu === 'sol' || this.milieu === 'eau');
    if (this.forme === 'humain') this.souffle = Math.min(1, Math.max(0, this.souffle + dt * (effort ? -SOUFFLE.perte / this.force ** 2 : SOUFFLE.retour * this.force)));
    let v: number = this.milieu === 'vol' ? (this.court ? VITESSES.volRapide : VITESSES.vol)
      : this.milieu === 'eau' ? (this.court ? VITESSES.crawl : VITESSES.nage) * (this.forme === 'marcheur' ? 2 : 1)
        : this.posture === 'accroupi' ? VITESSES.accroupi : this.court ? VITESSES.course : VITESSES.marche;
    if (this.milieu !== 'vol') v *= ampleur;
    // Un corps affaibli va moins vite ; sur une jambe cassée, il se traîne.
    if (this.forme === 'humain') v *= (0.35 + 0.65 * this.force) * (this.milieu === 'eau' ? 1 : 1 - 0.7 * this.jambe);
    if (c.avant < -0.05) v *= 0.6;
    if (this.garde || this.vise) v *= 0.6;
    if (this.milieu === 'sol') {
      // Marcher dans l'eau freine d'autant plus qu'elle est haute.
      const n = l.eau(this.x, this.z);
      if (n !== null && n > this.y) v *= 1 - 0.55 * Math.min(1, (n - this.y) / (FLOTTE * this.taille));
      if (this.action && this.action.t < 0.8 && (this.action.nom === 'ramasser' || this.action.nom === 'poser')) v = 0;
    }
    const [cos, sin] = [Math.cos(c.lacet), Math.sin(c.lacet)];
    const k = bouge ? v / Math.max(1, Math.hypot(c.avant, c.droite)) : 0;
    const [wx, wz] = [(c.avant * cos + c.droite * sin) * k, (-c.avant * sin + c.droite * cos) * k];
    // --- Où il se tourne : vers où il va ; en reculant ou en agissant, il garde le regard devant lui ---
    const face = c.avant >= -0.05 && !this.garde && !this.vise && !(this.action && this.action.nom !== 'ramasser');
    let vise = this.cap;
    if (bouge || this.garde || this.action || this.vise) vise = !bouge || this.garde || this.vise || (this.action && this.action.nom !== 'ramasser') ? c.lacet : c.avant < -0.05 ? c.lacet + Math.atan2(c.droite, -c.avant) : c.lacet - Math.atan2(c.droite, Math.max(0, c.avant));
    const e = ecart(this.cap, vise), court = this.vitesse > 2.2;
    const max = this.milieu === 'sol' ? (court ? VIRAGE.course : VIRAGE.marche) : 5;
    this.tour = vers(this.tour, Math.max(-max, Math.min(max, e * 7)), dt, 14);
    this.cap += this.tour * dt;

    if (this.milieu === 'sol') {
      // Il pousse sur ses jambes : la vitesse monte et descend, elle ne saute pas. En avançant, il va où son corps est tourné.
      const [ux, uz] = [Math.cos(this.cap), -Math.sin(this.cap)];
      let [tx, tz] = [wx, wz];
      if (face && bouge) { const s = Math.hypot(wx, wz) * Math.max(0, Math.cos(e)) ** 1.5; [tx, tz] = [ux * s, uz * s]; }
      const [dx, dz] = [tx - this.vx, tz - this.vz], d = Math.hypot(dx, dz);
      const [vite, veut] = [this.vitesse, Math.hypot(tx, tz)];
      const a = (veut >= vite - 0.01 ? (veut > 2 ? ELAN.court : ELAN.part) : vite > 2.2 ? ELAN.freineCourse : ELAN.freine) * ampleur + (face ? 5 * Math.abs(-this.vx * uz + this.vz * ux) : 0);
      if (d > 1e-6) { const f = pas(0, d, a * dt) / d; this.vx += dx * f; this.vz += dz * f; }
    } else {
      // En l'air, rien à pousser : on garde presque son élan.
      const prise = this.milieu === 'air' ? 1.2 : this.milieu === 'eau' ? 2.5 : 3;
      if (this.milieu !== 'air' || bouge) { this.vx = vers(this.vx, wx, dt, prise); this.vz = vers(this.vz, wz, dt, prise); }
    }

    // --- Avancer sans entrer dans ce qui est plus haut qu'une marche ; le long d'un mur, on glisse ---
    const libre = (x: number, z: number) => this.porte(l, x, z) - this.y <= (this.milieu === 'sol' ? MARCHE * ampleur : this.milieu === 'eau' ? 0.9 * this.taille : 0.08);
    const [nx, nz] = [this.x + this.vx * dt, this.z + this.vz * dt];
    if (libre(nx, nz)) { this.x = nx; this.z = nz; }
    else if (libre(nx, this.z)) { this.x = nx; this.vz = 0; }
    else if (libre(this.x, nz)) { this.z = nz; this.vx = 0; }
    else { this.vx = 0; this.vz = 0; }

    // --- Monter, tomber, flotter ---
    const h = this.porte(l, this.x, this.z);
    const flot = this.profond(l);
    this.amorti = vers(this.amorti, 0, dt, 5);
    if (this.milieu === 'vol') {
      this.vy = vers(this.vy, ((c.sauter ? 1 : 0) - (c.descendre ? 1 : 0)) * v * 0.7, dt, 4);
      this.y += this.vy * dt;
      if (this.y <= h) { this.y = h; this.vy = 0; if (c.descendre) this.milieu = 'sol'; }
    } else if (this.milieu === 'eau') {
      const surface = flot ?? h;
      const pousse = c.descendre ? -1.1 : c.sauter ? 1.1 : (surface - this.y) * 1.6;
      this.vy = vers(this.vy, Math.max(-1.6, Math.min(1.6, pousse)), dt, 3);
      this.y = Math.max(h, Math.min(surface, this.y + this.vy * dt));
      if (flot === null) { this.milieu = 'sol'; this.vy = 0; }
      // Le Marcheur remonte sur l'eau d'un appui.
      else if (this.forme === 'marcheur' && c.sauter && this.y >= surface - 0.03) { this.milieu = 'air'; this.vy = 5.6; }
    } else if (this.milieu === 'air') {
      this.vy -= l.g * dt;
      this.y += this.vy * dt;
      if (this.y <= h && this.vy <= 0) { this.y = h; this.amorti = Math.min(1, -this.vy / 7); this.choc = -this.vy; this.vy = 0; this.milieu = 'sol'; }
      else if (flot !== null && this.forme === 'humain' && this.y < flot) { this.milieu = 'eau'; this.choc = -0.4 * this.vy; this.vy *= 0.4; this.posture = 'debout'; }
    } else if (this.y - h > MARCHE * ampleur) { this.milieu = 'air'; this.vy = 0; }
    else if (flot !== null && this.forme === 'humain') { this.milieu = 'eau'; this.posture = 'debout'; }
    else this.y = Math.abs(h - this.y) < 1e-4 ? h : vers(this.y, h, dt, 18);

    if (!this.action) return null;
    const a = this.action;
    a.t += dt / DUREES[a.nom];
    let fait: Action | null = null;
    if (!a.fait && a.t >= EFFET[a.nom]) { a.fait = true; fait = a.nom; }
    if (a.t >= 1) this.action = null;
    return fait;
  }
}
