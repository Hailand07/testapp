/**
 * La prise en main : ce que devient un corps quand on le mène (VISION §7 bis et §8). Aucun affichage ici.
 * Le même corps obéit de deux façons : le Marcheur se libère des lois (il vole, marche sur l'eau, ne fatigue pas), l'humain les subit.
 * Repère : y vers le haut ; un cap `l` regarde vers (cos l, −sin l) ; mètres, secondes.
 */
import type { Coup } from './objets';
export type Forme = 'marcheur' | 'humain';
export type Posture = 'debout' | 'accroupi' | 'ventre' | 'assis' | 'couche';
export type Milieu = 'sol' | 'air' | 'eau' | 'vol';
export type Action = Coup | 'ramasser' | 'poser' | 'cueillir' | 'manger' | 'recharger' | Ouvrage;
/** Les gestes qui occupent les deux mains sur place : marcher les interrompt. */
export type Ouvrage = 'tailler' | 'nouer' | 'frotter' | 'souffler' | 'nourrir' | 'depecer' | 'monter' | 'petrir' | 'forger' | 'pomper';
/** Tout ce qui n'est pas un coup. */
export type Geste = Exclude<Action, Coup>;
export const OUVRAGES: readonly Action[] = ['tailler', 'nouer', 'frotter', 'souffler', 'nourrir', 'depecer', 'monter', 'petrir', 'forger', 'pomper'];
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
  /** Ce qu'il y a au-dessus d'un point : la voûte d'une galerie. Absent : le ciel. */
  plafond?(x: number, z: number): number;
  /** Le bois, les feuilles et les bêtes à sa hauteur : on les contourne. */
  heurts?: readonly Heurt[];
}
/** Un obstacle rond ou allongé, vu d'en haut (m). `mou` : des feuilles, qui retiennent sans arrêter. */
export interface Heurt { x: number; z: number; X: number; Z: number; r: number; mou?: boolean }
export const IMMOBILE: Commandes = { avant: 0, droite: 0, lacet: 0, courir: false, sauter: false, descendre: false, garde: false };

/** Vitesses (m/s) d'un adulte. Un corps plus petit va moins vite, comme la racine de sa taille (nombre de Froude). */
export const VITESSES = { marche: 1.4, course: 6.2, accroupi: 0.6, rampe: 0.55, nage: 0.9, crawl: 1.6, vol: 7, volRapide: 28 } as const;
/** Place que prend un adulte en hauteur (m) selon sa posture, et sa demi-largeur : accroupi ou à plat ventre, il passe sous les branches. */
export const TAILLES: Record<Posture, number> = { debout: 1.72, accroupi: 1.15, ventre: 0.45, assis: 0.95, couche: 0.35 };
const CORPS = 0.2;
/** Hauteur du saut sur Terre (m) : l'élan des jambes est le même partout, c'est la pesanteur qui décide de la hauteur. */
export const SAUT = { humain: 0.4, marcheur: 1.1 } as const;
/** Avant de quitter le sol, les genoux plient puis poussent (s) : plus longtemps à l'arrêt qu'en pleine course. */
export const APPEL = { arret: 0.3, course: 0.12 } as const;
/** Un corps a du poids : ce que ses jambes peuvent lui donner ou lui reprendre (m/s²), et la vitesse à laquelle il se tourne (rad/s). */
const ELAN = { part: 3.2, court: 7.5, freine: 4.5, freineCourse: 9 } as const;
/** La nouvelle conduite (VISION §7 quinquies) : le corps fait face au regard et va dans toutes les directions. Vitesses vers l'avant, de côté, en arrière (m/s). À reculons, personne ne voit où il met les pieds : on presse à peine le pas. Baissé, demander la course presse le pas sans le relever. */
export const CONDUITE = {
  marche: [1.7, 1, 0.9], course: [6, 3.4, 1.35], accroupi: [1.45, 0.9, 0.8], accroupiPresse: [1.76, 0.97, 1.05], rampe: [0.55, 0.55, 0.42],
  /** Ce que ses jambes donnent et reprennent (m/s²) : il jaillit, puis prend les derniers mètres par seconde plus lentement. */
  part: 5, court: 12, lance: 6.5, freine: 6.5, freineCourse: 9,
  /** Suivre le regard (rad/s) : au pas, en courant, à plat ventre. */
  virage: 9, virageCourse: 7, virageSol: 1.15,
  /** Se retourner sur place (s), et l'écart que la tête et le dos prennent seuls avant que les pieds s'en mêlent (rad). */ quart: 0.55, demi: 0.8, des: 0.95, demiDes: 2.15,
} as const;
/** Ce que vaut une allure dans une direction (rad, 0 : droit devant) : pleine devant, moindre de côté et en arrière. */
export const versOu = ([av, co, ar]: readonly [number, number, number], d: number): number => {
  // Passé le côté, il recule : de biais aussi, il va à l'allure du recul, jamais à celle d'une course de côté.
  const f = Math.min(1, Math.max(0, (Math.abs(d) - 1.6) / 0.22)), lent = Math.min(co, 0.8 * ar + 0.2 * ar * Math.cos(d) ** 2);
  if (f > 0) return co + (lent - co) * f * f * (3 - 2 * f);
  // Jusqu'à cinquante degrés, on va aussi vite que tout droit : le corps se tourne un peu.
  const a = Math.min(Math.PI, Math.max(0, Math.abs(d) - 0.87) * (Math.PI / (Math.PI - 0.87))), c = Math.cos(a); return co + ((c > 0 ? av : ar) - co) * c * c;
};
/** Une mesure relevée sur une vraie personne, image par image, lue entre 0 et 1. */
const suivre = (c: readonly number[], f: number): number => { const u = Math.min(1, Math.max(0, f)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(u)); return c[i] + (c[i + 1] - c[i]) * (u - i); };
const VIRAGE = { marche: 4.6, course: 4.4 } as const;
const TERRE = 9.81;
/** Marche que l'on monte sans sauter (m). */
export const MARCHE = 0.36;
/** L'eau porte un corps quand elle lui arrive à la poitrine : fraction de sa taille debout. */
export const FLOTTE = 1.25;
/** Course : le souffle dure 25 s, revient en 15 s. */
const SOUFFLE = { perte: 1 / 25, retour: 1 / 15, repart: 0.3 } as const;
export const DUREES: Record<Action, number> = { frapper: 0.72, poignarder: 0.66, piquer: 1.05, abattre: 1.15, creuser: 1.15, lancer: 1.35, tirer: 0.95, feu: 0.1, recharger: 2.4, ramasser: 1.8, poser: 1.8, cueillir: 2.3, manger: 5.8, tailler: 4.2, nouer: 4.6, frotter: 60, monter: 60, souffler: 4.4, nourrir: 2.6, depecer: 5, petrir: 5.2, forger: 10, pomper: 60 };
/** Instant de l'action où elle a son effet (fraction de sa durée). */
const EFFET: Record<Action, number> = { frapper: 0.43, poignarder: 0.6, piquer: 0.48, abattre: 0.4, creuser: 0.78, lancer: 0.5, tirer: 0.01, feu: 0.01, recharger: 0.86, ramasser: 0.5, poser: 0.5, cueillir: 0.5, manger: 0.8, tailler: 0.82, nouer: 0.85, frotter: 0.99, monter: 0.99, souffler: 0.72, nourrir: 0.55, depecer: 0.86, petrir: 0.86, forger: 0.92, pomper: 0.99 };
/** Viser : le temps d'armer le bras ; pour l'arc, de prendre un trait, de l'encocher et de tendre ; pour une arme à feu, de la lever (s). */
export const ARMER = { lancer: 0.42, tirer: 1.7, feu: 0.24 } as const;
export type Visee = keyof typeof ARMER;
/** Le coup parti, il garde l'arme levée encore un instant (s). */
export const EN_JOUE = 1.1;
/** Quand le bras est armé, le lancer en est là de son geste. */
export const ARME = 0.22;
/** Ce que l'on peut lâcher au plus tôt : un arc à moitié tendu. */
const MINI = { lancer: 1, tirer: 0.9, feu: 1 } as const;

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
  /** Ce qu'il porte, en part de sa propre masse : il va moins vite, saute moins haut, et ne court plus au-delà d'un tiers. */
  charge = 0;
  /** Des feuilles le retiennent. */
  gene = false;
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
  vise: { quoi: Visee; pret: number; lache: boolean } | null = null;
  /** Il garde l'arme à feu levée : temps qui reste (s). */
  joue = 0;
  private get enJoue(): boolean { return !!this.vise || this.joue > 0; }
  /** Il s'est baissé de lui-même sous une voûte : il se relèvera dès qu'il aura la place. */
  private baisse = false;
  private envol = false;
  private avantSaut = false;
  private avantDescendre = false;
  private depuisSaut = 9;

  /** La nouvelle conduite : à l'essai sur `personnage.html`, pas encore dans le monde. */
  neuf = false;
  /** Comment une vraie personne se retourne et s'arrête : part du tour, allure qui reste. */
  courbes: { quart: readonly number[]; demi: readonly number[]; freine: readonly number[]; freineDuree: number } | null = null;
  /** Il se retourne sur place : de combien (rad, vers sa gauche), et où il en est (0 à 1). */
  pivot: { angle: number; de: number; demi: boolean; f: number } | null = null;
  /** Il s'arrête en pleine course : où il en est (0 à 1). */
  arret: { f: number } | null = null;
  /** De combien le corps se tourne vers où il va, le regard restant devant : en courant tout entier vers l'avant de biais, à demi de côté, un peu au pas, jamais en reculant. */
  private biais(d: number): number {
    const a = Math.abs(d), s = Math.sign(d);
    if (this.garde || this.enJoue || this.posture === 'ventre') return 0;
    if (this.court) return s * (a < 0.87 ? a : a < 1.85 ? 0.87 : 0);
    return s * (a < 0.95 ? 0.35 * a : 0);
  }
  /** À plat ventre, il rampe à reculons ; ou il pivote sur place, des coudes et des genoux, vers ce qu'il regarde. */
  private repli = false; private oriente = false;
  /** Ce que ses mains et ses pieds le font avancer pendant qu'il se couche ou se relève (m, dans son axe) : les gestes le disent, le corps le parcourt. */
  glisse = 0;
  private virer(dt: number, c: Commandes, bouge: boolean): void {
    const K = this.courbes;
    if (!K || this.milieu !== 'sol' || this.posture !== 'debout' || this.appel > 0 || this.garde || this.enJoue || this.action) { this.pivot = this.arret = null; return; }
    // Dès qu'il veut partir, il part : ses premiers pas finissent le tour.
    if (bouge) this.pivot = null;
    if (this.pivot) {
      const w = this.pivot, avant = this.cap;
      w.f = Math.min(1, w.f + dt / (w.demi ? CONDUITE.demi : CONDUITE.quart));
      this.cap = w.de + w.angle * suivre(w.demi ? K.demi : K.quart, w.f); this.tour = dt > 0 ? (this.cap - avant) / dt : 0;
      if (w.f >= 1) this.pivot = null;
      return;
    }
    const e = ecart(this.cap, c.lacet);
    if (!bouge && this.vitesse < 0.5 && Math.abs(e) > CONDUITE.des) { this.arret = null; this.pivot = { angle: e, de: this.cap, demi: Math.abs(e) > CONDUITE.demiDes, f: 0 }; return; }
    // Lancé, il ne s'arrête pas d'un coup : deux pas de freinage, le poids en arrière.
    const u = 0.95 * this.taille;
    if (bouge) this.arret = null;
    else if (this.arret) { this.arret.f += dt / K.freineDuree; if (this.arret.f >= 0.92) this.arret = null; }
    else if (this.allure > 1.9 * u && Math.abs(ecart(this.cap, Math.atan2(-this.vz, this.vx))) < 0.5 && this.vitesse <= 2.75 * u) { let f = 0.12; while (f < 0.6 && suivre(K.freine, f) * u > this.vitesse) f += 0.02; this.arret = { f }; }
  }

  constructor(public forme: Forme = 'marcheur', public taille = 1) {}

  get vitesse(): number { return Math.hypot(this.vx, this.vz); }
  /** Vitesse le long du cap : négative quand il recule. */
  get allure(): number { return this.vx * Math.cos(this.cap) - this.vz * Math.sin(this.cap); }

  /** Place qu'il prend en hauteur (m). */
  get haut(): number { return TAILLES[this.milieu === 'sol' ? this.posture : 'debout'] * this.taille; }

  prendre(p: Posture): void { if (this.milieu === 'sol') this.posture = this.posture === p ? 'debout' : p; }
  agir(nom: Action): boolean {
    if (this.action || (this.milieu !== 'sol' && nom !== 'frapper' && nom !== 'lancer')) return false;
    // On mange assis comme debout ; le reste demande d'être sur ses jambes.
    if (this.posture !== 'debout' && this.posture !== 'accroupi' && !(nom === 'manger' && this.posture === 'assis')) this.posture = 'debout';
    this.action = { nom, t: 0, fait: false }; this.vise = null;
    return true;
  }
  viser(quoi: Visee): boolean {
    if (this.action || this.vise || this.milieu === 'eau') return false;
    if (this.posture !== 'debout' && this.posture !== 'accroupi') this.posture = 'debout';
    this.vise = { quoi, pret: quoi === 'feu' && this.joue > 0 ? 1 : 0, lache: false };
    return true;
  }
  /** Lâcher : le geste part dès que le bras est prêt. */
  lacher(): void { if (this.vise) this.vise.lache = true; }
  /** Baisser son arme sans rien envoyer. */
  renoncer(): void { this.vise = null; this.joue = 0; }
  /** Prendre une autre forme : on garde sa place, on perd ou on retrouve ses facultés. */
  changer(forme: Forme, taille: number): void {
    this.forme = forme; this.taille = taille; this.souffle = 1; this.essouffle = false; this.force = 1; this.jambe = this.choc = this.charge = 0;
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

  /** Il ne traverse rien : il glisse autour. À plat ventre, sa tête et ses jambes comptent aussi. */
  private contourner(l: readonly Heurt[], libre: (x: number, z: number) => boolean): void {
    const R = CORPS * this.taille, [ux, uz] = [Math.cos(this.cap), -Math.sin(this.cap)];
    this.gene = false;
    for (const d of this.posture === 'ventre' && this.milieu === 'sol' ? [0, 0.62 * this.taille, -0.62 * this.taille] : [0]) for (const h of l) {
      const [px, pz] = [this.x + ux * d, this.z + uz * d], [ax, az] = [h.X - h.x, h.Z - h.z], n = ax * ax + az * az;
      const k = n > 1e-9 ? Math.min(1, Math.max(0, ((px - h.x) * ax + (pz - h.z) * az) / n)) : 0;
      let [dx, dz] = [px - h.x - ax * k, pz - h.z - az * k];
      const loin = Math.hypot(dx, dz), entre = h.r + (h.mou ? 0 : R) - loin;
      if (entre <= 0) continue;
      if (h.mou) { this.gene = true; continue; }
      if (loin > 1e-6) { dx /= loin; dz /= loin; } else [dx, dz] = [-ux, -uz];
      if (libre(this.x + dx * entre, this.z + dz * entre)) { this.x += dx * entre; this.z += dz * entre; }
      const v = this.vx * dx + this.vz * dz;
      if (v < 0) { this.vx -= dx * v; this.vz -= dz * v; }
    }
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
    if (this.action && OUVRAGES.includes(this.action.nom) && this.action.t < 0.95 && ((bouge && this.action.t * DUREES[this.action.nom] > 0.5) || saute)) this.action = null;
    // Se protéger, c'est renoncer à viser.
    if (c.garde || this.milieu === 'eau' || (c.courir && !this.vise)) this.joue = 0; this.joue = Math.max(0, this.joue - dt);
    if (this.vise && (c.garde || this.milieu === 'eau')) this.vise = null;
    if (this.vise) {
      const w = this.vise;
      w.pret = Math.min(1, w.pret + dt / ARMER[w.quoi]);
      if (w.lache && w.pret >= MINI[w.quoi]) {
        this.vise = null; this.action = { nom: w.quoi, t: w.quoi === 'lancer' ? ARME : 0, fait: false }; if (w.quoi === 'feu') this.joue = EN_JOUE;
      }
    }
    this.garde = c.garde && !this.action && this.posture !== 'ventre';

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
      this.appel = 0; this.vy = Math.sqrt(2 * TERRE * SAUT[this.forme] * this.taille * (this.forme === 'humain' ? this.force * (1 - 0.9 * this.jambe) * (1 - 0.8 * Math.min(1, this.charge)) : 1));
      // Un second appui pendant l'élan : le Marcheur s'envole.
      this.milieu = this.envol && this.forme === 'marcheur' ? 'vol' : 'air';
    }
    if (descend && this.milieu === 'sol' && !this.appel) {
      const e = l.eau(this.x, this.z);
      if (this.forme === 'marcheur' && e !== null && this.y > e - 0.05 && l.sol(this.x, this.z) < e - FLOTTE * this.taille) { this.milieu = 'eau'; this.posture = 'debout'; }
      else this.prendre('accroupi');
    }

    if (this.neuf) this.virer(dt, c, bouge);
    const { neuf } = this, E = neuf ? CONDUITE : ELAN, dir = bouge ? -Math.atan2(c.droite, c.avant) : 0;
    // --- À quelle vitesse ---
    const ampleur = Math.sqrt(this.taille);
    const veutCourir = c.courir && bouge && (neuf || c.avant >= -0.05) && this.posture === 'debout' && this.charge < 0.33 && !this.garde && !this.enJoue && this.jambe < 0.3 && this.force > 0.35;
    if (this.forme === 'humain') {
      if (this.souffle <= 0) this.essouffle = true;
      if (this.souffle > SOUFFLE.repart) this.essouffle = false;
    }
    this.court = veutCourir && !this.essouffle;
    const effort = this.court && (this.milieu === 'sol' || this.milieu === 'eau');
    if (this.forme === 'humain') this.souffle = Math.min(1, Math.max(0, this.souffle + dt * (effort ? -SOUFFLE.perte / this.force ** 2 : SOUFFLE.retour * this.force)));
    let v: number = this.milieu === 'vol' ? (this.court ? VITESSES.volRapide : VITESSES.vol)
      : this.milieu === 'eau' ? (this.court ? VITESSES.crawl : VITESSES.nage) * (this.forme === 'marcheur' ? 2 : 1)
        : neuf ? versOu(this.posture === 'accroupi' ? (c.courir ? CONDUITE.accroupiPresse : CONDUITE.accroupi) : this.posture === 'ventre' ? CONDUITE.rampe : this.court ? CONDUITE.course : CONDUITE.marche, dir)
          : this.posture === 'accroupi' ? VITESSES.accroupi : this.posture === 'ventre' ? VITESSES.rampe : this.court ? VITESSES.course : VITESSES.marche;
    if (this.pivot) v = 0;
    if (this.milieu !== 'vol') v *= ampleur;
    // Un corps affaibli va moins vite ; sur une jambe cassée, il se traîne.
    if (this.forme === 'humain') v *= (0.35 + 0.65 * this.force) * (this.milieu === 'eau' ? 1 : 1 - (this.posture === 'ventre' ? 0.2 : 0.7) * this.jambe) * (1 - 0.8 * Math.min(0.8, this.charge));
    if (this.gene) v *= 0.45;
    if (c.avant < -0.05 && !(neuf && this.milieu === 'sol')) v *= 0.6;
    if (this.garde || this.enJoue) v *= 0.6;
    if (this.milieu === 'sol') {
      // Marcher dans l'eau freine d'autant plus qu'elle est haute.
      const n = l.eau(this.x, this.z);
      if (n !== null && n > this.y) v *= 1 - 0.55 * Math.min(1, (n - this.y) / (FLOTTE * this.taille));
      if (this.action && this.action.t < 0.8 && (/ramasser|poser|cueillir|abattre|creuser/.test(this.action.nom) || OUVRAGES.includes(this.action.nom))) v = 0;
    }
    const [cos, sin] = [Math.cos(c.lacet), Math.sin(c.lacet)];
    const k = bouge ? v / Math.max(1, Math.hypot(c.avant, c.droite)) : 0;
    const [wx, wz] = [(c.avant * cos + c.droite * sin) * k, (-c.avant * sin + c.droite * cos) * k];
    // --- Où il se tourne : vers où il va ; en reculant ou en agissant, il garde le regard devant lui ---
    const agit = !!this.action && !/ramasser|cueillir|manger|recharger/.test(this.action.nom) && !OUVRAGES.includes(this.action.nom);
    const tout = neuf && this.milieu === 'sol', face = !tout && c.avant >= -0.05 && !this.garde && !this.enJoue && !agit;
    let vise = this.cap;
    if (bouge || this.garde || agit || this.enJoue) vise = !bouge || this.garde || this.enJoue || agit ? c.lacet : tout ? c.lacet + this.biais(dir) : c.avant < -0.05 ? c.lacet + Math.atan2(c.droite, -c.avant) : c.lacet - Math.atan2(c.droite, Math.max(0, c.avant));
    // À plat ventre, on n'avance que dans l'axe de son corps : il se tourne vers où il va, ou recule sans se tourner. Rien ne glisse de côté.
    const rase = tout && this.posture === 'ventre';
    if (rase) {
      const f = ecart(this.cap, c.lacet);
      if (bouge) { const a = Math.abs(dir); this.repli = a > (this.repli ? 1.75 : 2.05); vise = c.lacet + dir + (this.repli ? Math.PI : 0); this.oriente = false; }
      else { this.oriente = Math.abs(f) > (this.oriente ? 0.12 : 1.05); if (this.oriente) vise = c.lacet; }
    } else this.repli = this.oriente = false;
    const e = ecart(this.cap, vise), court = this.vitesse > 2.2;
    const max = this.milieu === 'sol' ? (neuf ? (this.posture === 'ventre' ? CONDUITE.virageSol : court ? CONDUITE.virageCourse : CONDUITE.virage) : court ? VIRAGE.course : VIRAGE.marche) : 5;
    if (!this.pivot) {
      this.tour = vers(this.tour, Math.max(-max, Math.min(max, e * (rase ? 4 : tout ? 11 : 7))), dt, rase ? 6 : tout ? 26 : 14);
      this.cap += this.tour * dt;
    }

    if (this.milieu === 'sol') {
      // Il pousse sur ses jambes : la vitesse monte et descend, elle ne saute pas. En avançant, il va où son corps est tourné.
      const [ux, uz] = [Math.cos(this.cap), -Math.sin(this.cap)];
      let [tx, tz] = [wx, wz];
      if (face && bouge) { const s = Math.hypot(wx, wz) * Math.max(0, Math.cos(e)) ** 1.5; [tx, tz] = [ux * s, uz * s]; }
      if (rase && bouge) { const s = Math.hypot(wx, wz) * Math.max(0, Math.cos(e)) ** 2 * (this.repli ? -1 : 1); [tx, tz] = [ux * s, uz * s]; }
      const [dx, dz] = [tx - this.vx, tz - this.vz], d = Math.hypot(dx, dz);
      const [vite, veut] = [this.vitesse, Math.hypot(tx, tz)];
      const a = (veut >= vite - 0.01 ? (veut > 2 ? (neuf && vite > 3.4 ? CONDUITE.lance : E.court) : E.part) : vite > 2.2 ? E.freineCourse : E.freine) * ampleur + (face ? 5 * Math.abs(-this.vx * uz + this.vz * ux) : tout && veut > 0.01 ? 6 * Math.abs(-this.vx * tz + this.vz * tx) / veut + (this.vx * tx + this.vz * tz < 0 ? 5 : 0) : 0);
      if (this.arret && this.courbes) { const w = Math.min(vite, suivre(this.courbes.freine, this.arret.f) * 0.95 * this.taille); this.vx = ux * w; this.vz = uz * w; }
      else if (d > 1e-6) { const f = pas(0, d, a * dt) / d; this.vx += dx * f; this.vz += dz * f; }
    } else {
      // En l'air, rien à pousser : on garde presque son élan.
      const prise = this.milieu === 'air' ? 1.2 : this.milieu === 'eau' ? 2.5 : 3;
      if (this.milieu !== 'air' || bouge) { this.vx = vers(this.vx, wx, dt, prise); this.vz = vers(this.vz, wz, dt, prise); }
    }

    // --- Avancer sans entrer dans ce qui est plus haut qu'une marche ; le long d'un mur, on glisse ---
    const vide = (x: number, z: number) => (l.plafond ? l.plafond(x, z) - this.porte(l, x, z) : Infinity), ici = vide(this.x, this.z), besoin = Math.min(ici, (this.milieu === 'sol' ? (this.posture === 'ventre' ? TAILLES.ventre : TAILLES.accroupi) : TAILLES.debout) * this.taille);
    const libre = (x: number, z: number) => this.porte(l, x, z) - this.y <= (this.milieu === 'sol' ? MARCHE * ampleur : this.milieu === 'eau' ? 0.9 * this.taille : 0.08) && (!l.plafond || vide(x, z) >= besoin);
    const [nx, nz] = [this.x + this.vx * dt + Math.cos(this.cap) * this.glisse, this.z + this.vz * dt - Math.sin(this.cap) * this.glisse]; this.glisse = 0;
    if (libre(nx, nz)) { this.x = nx; this.z = nz; }
    else if (libre(nx, this.z)) { this.x = nx; this.vz = 0; }
    else if (libre(this.x, nz)) { this.z = nz; this.vx = 0; }
    else { this.vx = 0; this.vz = 0; }
    if (l.heurts) this.contourner(l.heurts, libre);

    // Sous une voûte basse, il se baisse ; dès qu'il a la place, il se relève.
    if (l.plafond && this.milieu === 'sol') {
      const [ux, uz] = [Math.cos(this.cap) * 0.3, -Math.sin(this.cap) * 0.3], v = Math.min(vide(this.x, this.z), this.vitesse > 0.1 ? Math.max(vide(this.x + ux, this.z + uz), TAILLES.accroupi * this.taille) : Infinity);
      if (this.posture === 'debout' && v < TAILLES.debout * this.taille + 0.04) { this.posture = 'accroupi'; this.baisse = true; }
      else if (this.baisse && this.posture === 'accroupi' && v > TAILLES.debout * this.taille + 0.12) { this.posture = 'debout'; this.baisse = false; }
      else if (this.posture !== 'accroupi') this.baisse = false;
    }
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

    if (l.plafond && this.milieu !== 'sol') { const p = l.plafond(this.x, this.z) - TAILLES.debout * this.taille; if (this.y > p && p > h) { this.y = p; this.vy = Math.min(0, this.vy); } }

    if (!this.action) return null;
    const a = this.action;
    a.t += dt / DUREES[a.nom];
    let fait: Action | null = null;
    if (!a.fait && a.t >= EFFET[a.nom]) { a.fait = true; fait = a.nom; }
    if (a.t >= 1) this.action = null;
    return fait;
  }
}
