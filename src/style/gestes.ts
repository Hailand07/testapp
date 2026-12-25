import { APPEL, ARME, ecart, FLOTTE, type Prise, type Visee, DUREES } from '../marcheur/prise';
import { Maintien, type Etat } from './maintien';
import { doux } from './pliage';
import type { Corps, Mouvements, Pose } from './squelette';

/**
 * Du corps que l'on mène à sa pose : des mouvements humains, choisis selon ce qu'il fait et mêlés sans à-coup.
 * Marcher, courir, sauter, s'asseoir, se coucher, se relever, ramasser, lancer, frapper : des captures de vraies personnes.
 * Aucune pose n'est écrite à la main ; aucun affichage ici.
 */
/** Ce que l'on fait pour le plaisir ou pour parler aux autres. Bouger y met fin. */
export type Libre = 'salue' | 'applaudit' | 'danse' | 'bras_croises' | 'refuse' | 'perplexe';
/** Manière de s'asseoir ou de s'agenouiller. */
/** `assis` : par terre, quand un siège cède. Aucun bouton n'y mène. */
export type Assise = 'assis' | 'prie' | 'siege';
/** Ce qui pèse dans la pose, et sa raideur : combien vite cela vient et s'en va (1/s). */
const RAIDEURS = { bouge: 18, course: 9, vif: 9, arriere: 9, bas: 5.5, assis: 4, couche: 4, leve: 6, sens: 6, saut: 13, chute: 7, nage: 6, crawl: 6, vol: 6, file: 5, garde: 13, main: 9, porte: 9, vise: 8, libre: 7, plie: 14, sol: 9, ventre: 6, boite: 5, froid: 3, touche: 16, pivot: 15, freine: 12,
  /** Nouvelle conduite : aller de côté, à gauche ou à droite, et presser ce pas-là, ce pas en arrière ou ce pas baissé. */ cote: 12, gauche: 14, presse: 9 };
type Part = keyof typeof RAIDEURS;
const NOMS = Object.keys(RAIDEURS) as Part[];
const vers = (a: number, b: number, dt: number, v: number) => { const x = a + (b - a) * (1 - Math.exp(-dt * v)); return Math.abs(x - b) < 1e-3 ? b : x; };
const borne = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** Une valeur qui part doucement et arrive doucement, comme un membre qui a du poids. */
class Ressort {
  v = 0;
  constructor(public x = 0) {}
  aller(but: number, dt: number, w: number): number {
    const d = this.x - but, k = this.v + w * d, e = Math.exp(-w * dt);
    this.x = but + (d + k * dt) * e; this.v = (this.v - w * k * dt) * e;
    if (Math.abs(this.x - but) < 1e-3 && Math.abs(this.v) < 0.02) { this.x = but; this.v = 0; }
    return this.x;
  }
}
/** Se mettre à plat ventre et s'en relever (s) ; où l'on est accroupi, les mains prêtes à se poser. */
const PLAT = { descend: 2.9, releve: 2.5, accroupi: 0.16 } as const;
/** À plat ventre, pivoter d'un radian fait faire aux coudes à peu près ce chemin (m). */
const PIVOT = 0.45;
/** Entre couché (0) et debout (1), la place où l'on est assis. */
export const ASSIS = 0.45;

/** Au calme, on respire 14 fois par minute ; à bout de souffle, 40 fois, et bien plus fort. */
const SOUFFLE = { calme: 14 / 60, court: 40 / 60 } as const;
/** Ce que l'on tient sans bouger : des instants calmes de la capture, entre lesquels on change d'appui, puis on attend. */
const APPUIS = { repos: [0.02, 0.42, 0.02, 0.76, 0.55], assis: [0.02, 0.3, 0.62, 0.02, 0.85] } as const;
/** Combien de temps on garde un appui (s), et combien de temps on met à en changer. */
const GARDER = 14.5, CHANGER = 3;
const hasard = (n: number) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };
/** Quel appui à cet instant : d'où il vient, où il va, et où il en est. Le même instant rend toujours la même chose. */
export function appui(t: number): [number, number, number] {
  const n = Math.floor(t / GARDER), quand = (t - n * GARDER) - (0.3 + 0.38 * hasard(n)) * GARDER, x = borne(quand / CHANGER);
  // Il part et arrive sans à-coup.
  return [n, n + 1, x * x * x * (x * (6 * x - 15) + 10)];
}

/** Où en est l'archer dans son geste : il est à pleine corde, puis il lâche. */
const ARC = { plein: 0.475, lache: 0.79 } as const;
/** À pleine corde, la personne filmée tire un peu vers sa gauche et vers le bas (rad) : on la remet dans l'axe. */
const AXE = { lacet: -0.02, leve: 0.08 } as const;
/** Une arme à feu se tient comme l'archer tient son arc : à mi-corde, une main à la joue et l'autre loin devant ; juste avant, les deux mains ensemble devant soi. */
const FEU = { longue: 0.42, courte: 0.35 } as const;
/** La part utile de ces coups, et comment elle s'enchaîne : [début, fin]. */
const COUPS = { poignarder: ['poignarde', 0.05, 0.31], piquer: ['pique', 0.08, 0.6] } as const;
export type Main = 'droite' | 'gauche' | null;

export class Gestes {
  part = Object.fromEntries(NOMS.map((n) => [n, 0])) as Record<Part, number>;
  private poids = Object.fromEntries(NOMS.map((n) => [n, new Ressort()])) as Record<Part, Ressort>;
  /** Sommeil : 0 éveillé, 1 couché. */
  sommeil = 0;
  premiere = false;
  /** Il tremble de froid (0 à 1), et tient mal ses paupières et sa tête (0 à 1). */
  frisson = 0; lourd = 0;
  /** Où vont ses bras quand il vise : vers le haut (rad). */
  pointe = 0;
  private tenant: 'droite' | 'gauche' = 'droite'; private quoi: Visee = 'lancer'; private fVise = 0;
  /** L'arme à feu qu'il tient est longue : il l'épaule. Le coup qu'elle vient de donner (0 à 1). */
  longue = true; /** Où l'autre main la soutient, devant la paume droite (m) ; 0 : elle enveloppe la première. */ appui = 0.4; private coup = 0;
  reculer(k: number): void { this.coup = Math.min(1, this.coup + k); }
  /** De combien l'arme se relève et rentre, à cet instant (0 à 1). */
  get secousse(): number { return this.coup; }
  assise: Assise = 'assis';
  /** L'arme de l'atelier qu'il porte, et ce qu'il en fait ; ses pas et son souffle s'y ajoutent ici. */
  arme: Omit<Etat, 'court' | 'marche' | 'ventre' | 'rampe' | 'bas' | 'pas' | 'air'> | null = null; private tenu: Maintien | null = null;
  get maintien(): Maintien { return (this.tenu ??= new Maintien(this.mv, this.corps)); }
  libre: Libre | null = null;
  private dernier: Libre = 'salue';
  private tLibre = 0;
  private genou = 0;
  /** Sur un siège : de 0 (debout devant) à 1 (assis), et s'il se relève. */
  chaise = 0; private monte = 0;
  /** Quand son appui se dérobe, sa dernière pose se fond dans la suivante. */
  private memo: Pose | null = null; private fige = 0;
  /** Où il en est entre couché (0) et debout (1), et s'il descend. */
  /** De 0 (allongé, au sol) à 1 (sur ses pieds) : la fin du lever. */
  leve = 1;
  /** De 0 (sur ses pieds) à 1 (à plat ventre). */
  plat = 0; private platVu = 0; private remonte = new Ressort(); private sensSol = { rampe: new Ressort(1), rampe_b: new Ressort(), rampe_g: new Ressort(), rampe_d: new Ressort() };
  private tTouche = 9; private tFroid = 0;
  /** Une jambe blessée (0 à 1) ; il se serre contre le froid. */
  boiterie = 0; serre = false;
  private descend = false;
  private tSol = 9; private enAir = false; private fort = 0; private v0 = 3; private vy = 0; private saute = false;
  /** Le saut en cours : 0 sur place, 1 en pleine course. */
  private lance = 0;
  private appel = 0;
  private tMain = 0;
  /** Où il en est de sa respiration (en souffles), et sa force : 1 au calme. */
  private air = 0; private ampleur = 1;
  private poing: 'coup_d' | 'coup_g' = 'coup_g'; private avantAction: unknown = null;
  private vert = 0;
  private angle = new Ressort(); private tangage = new Ressort(); private roulis = new Ressort();
  private tete = [new Ressort(), new Ressort()];
  private vAvant = 0;
  /** De quel côté vont ses pas par rapport à lui, et de quel flanc il s'agit (1 : le gauche). */
  private sens: 'devant' | 'cote' | 'derriere' = 'devant'; private flanc = 0;
  private a: Pose; private b: Pose; private r: Pose; private q: Pose; private c: Pose; private s: Pose; private d: Pose;
  private readonly buste: Float32Array; private readonly brasD: Float32Array; private readonly doigtsD: Float32Array; private readonly doigtsG: Float32Array; private readonly doigts: Float32Array;
  /** `femme` : une autre démarche, relevée sur une autre personne. */
  constructor(private mv: Mouvements, private corps: Corps, private femme = false) {
    this.a = mv.pose(); this.b = mv.pose(); this.r = mv.pose(); this.q = mv.pose(); this.c = mv.pose(); this.s = mv.pose(); this.d = mv.pose();
    const D = (c: string) => ['thumb', 'index', 'middle', 'ring', 'pinky'].map((d) => `${d}_01_${c}`);
    this.buste = mv.branche('spine_02'); this.brasD = mv.branche('upperarm_r');
    this.doigtsD = mv.branche(...D('r')); this.doigtsG = mv.branche(...D('l')); this.doigts = mv.branche(...D('r'), ...D('l'));
  }
  /** Le même geste, dans un autre corps. */
  vetir(c: Corps, femme: boolean): void { this.corps = c; this.femme = femme; }
  /** Se retourner et s'arrêter net : quel mouvement, et où il en est. */
  private tourne = 'quart_g'; private fTourne = 0; private stoppe = 'freine_g'; private fStoppe = 0; private freinait = false;
  /** Le freinage part du pied qui porte : on prend celui des deux dont les jambes ressemblent le plus à la course en cours. */
  private pied(c: number, f: number): string {
    const { os } = this.mv, jambes = os.map((o, i) => (/thigh|calf/.test(o) ? i * 4 : -1)).filter((i) => i >= 0), A = this.phase('petite_course', c, this.a);
    const loin = (n: string) => { const B = this.lire(n, f); return jambes.reduce((s, i) => s + 1 - Math.abs(A.q[i] * B.q[i] + A.q[i + 1] * B.q[i + 1] + A.q[i + 2] * B.q[i + 2] + A.q[i + 3] * B.q[i + 3]), 0); };
    return loin('freine_g') < loin('freine_d') ? 'freine_g' : 'freine_d';
  }
  private suivant: Libre | null = null;
  /** Un geste ne coupe pas le précédent : les bras redescendent d'abord. */
  faire(l: Libre | null): void {
    this.suivant = null;
    if (l && l !== this.dernier && this.part.libre > 0.04) { this.suivant = l; this.libre = null; return; }
    this.libre = l; this.tLibre = 0; if (l) this.dernier = l;
  }
  /** Où en est le geste de viser ou de lâcher (0 à 1). */
  get avance(): number { return this.fVise; }
  /** Il est encore par terre ou en train de se relever : ses jambes ne peuvent pas le porter ailleurs. */
  get retenu(): boolean { return this.leve < 0.9 || (this.plat > 0.12 && !(this.ventre && this.plat > 0.97)) || (this.genou > 0.45 && this.assise === 'prie') || this.chaise > 0.25; }

  private ventre = false;
  /** Il vient de recevoir un coup : le buste l'encaisse. */
  encaisser(): void { this.tTouche = 0; }

  avancer(dt: number, p: Prise, o: { dort: boolean; main: boolean; /** La main qui tient quelque chose. */ porte: Main; haut: number; /** Il voudrait déjà être debout. */ presse?: boolean }): void {
    const w = this.part, { clips } = this.mv;
    const sol = p.milieu === 'sol';
    const v = p.vitesse;
    /** Vitesse en hauteurs de bassin par seconde : un enfant et un géant ont la même allure à la même valeur. */
    const jambe = this.corps.bassin * (o.haut / this.corps.haut);
    const u = v / jambe;
    const marche = sol && !o.dort;
    const posture = o.dort ? 'debout' : p.posture;
    if (!sol || v > 0.3 || o.dort || p.action || p.vise || p.appel || posture !== 'debout') this.libre = this.suivant = null;
    if (this.suivant && w.libre <= 0.04) this.faire(this.suivant);
    // --- De quel côté vont les jambes ---
    const angle = v > 0.08 ? ecart(p.cap, Math.atan2(-p.vz, p.vx)) : 0, A = Math.abs(angle);
    // Devant, de côté, derrière, chacun a son pas, relevé sur une vraie personne ; lancé, on court de côté les hanches tournées.
    if (v > 0.08) {
      const vite = posture === 'debout' && u > (this.sens === 'cote' ? 2.05 : 1.85), [n, m] = vite ? [1.75, 1.75] : [0.95, 2.2], h = 0.12, d = this.sens;
      this.sens = A < n + (d === 'devant' ? h : d === 'cote' ? -h : 0) ? 'devant' : A > m + (d === 'derriere' ? -h : d === 'cote' ? h : 0) ? 'derriere' : 'cote';
      if (vite && this.sens === 'cote') this.sens = 'devant';
      if (this.sens === 'cote') this.flanc = angle > 0 ? 1 : 0;
    }
    const recule = this.sens === 'derriere', deCote = this.sens === 'cote' && posture !== 'ventre';
    this.angle.aller(borne(recule ? ecart(Math.PI, angle) : deCote ? ecart(this.flanc ? Math.PI / 2 : -Math.PI / 2, angle) : angle, -1.1, 1.1) * borne(v / 0.4), dt, 13);
    const uM = clips[this.marche].vitesse!, uP = clips.petite_course.vitesse!, uC = clips.course.vitesse!;
    const but: Record<Part, number> = {
      // Un pas lent est aussi un pas plus court.
      bouge: marche ? borne((posture === 'ventre' ? u + Math.abs(p.tour) * PIVOT / this.corps.bassin : u) / (posture === 'ventre' ? 0.28 : recule ? 0.5 : posture === 'accroupi' ? 0.55 : uM * 0.9)) ** 0.65 : 0,
      // Le pas vif reste un pas ; on ne trotte qu'en allant vraiment courir.
      course: borne((u - 1.95) / 0.75), vif: borne((u - uP) / (uC - uP)), arriere: recule && posture !== 'ventre' ? 1 : 0, cote: deCote ? 1 : 0, gauche: this.flanc,
      presse: posture === 'accroupi' ? borne((u - 0.95) / 0.8) : recule ? borne((u - 0.98) / 0.42) : borne((u - 0.75) / 0.45),
      bas: marche && posture === 'accroupi' ? 1 : 0, assis: 0, couche: 0, leve: 0, sens: this.descend ? 1 : 0, saut: 0, chute: p.milieu === 'air' ? borne((-p.vy - 6.5) / 4) : 0,
      nage: p.milieu === 'eau' ? borne(u / 0.5, 0.001) : 0, crawl: borne((u - 1.2) / 0.4),
      vol: p.milieu === 'vol' ? 1 : 0, file: borne((v - 1) / 7),
      garde: p.garde ? 1 : 0, main: o.main ? 1 : 0, porte: o.porte ? 1 : 0, vise: this.arme ? 0 : p.vise || (p.action && (p.action.nom === 'lancer' || p.action.nom === 'tirer') && p.action.t < 0.72) || (p.joue > 0 && p.action?.nom !== 'recharger') ? 1 : 0, libre: this.libre ? 1 : 0, plie: 0,
      sol: 0, ventre: 0, boite: marche && posture === 'debout' && u < uP ? borne(this.boiterie * 1.15) : 0, froid: this.serre && marche && posture === 'debout' && v < 0.1 && !p.action && !o.porte ? 1 : 0, touche: this.tTouche < clips.touche.duree - 0.12 ? 1 : 0,
      pivot: p.pivot ? 1 : 0, freine: p.arret ? 1 : 0,
    };
    if (p.pivot) { this.tourne = `${p.pivot.demi ? 'demi' : 'quart'}_${p.pivot.angle > 0 ? 'g' : 'd'}`; this.fTourne = p.pivot.f; } else this.fTourne = Math.min(1, this.fTourne + dt);
    if (p.arret) { if (!this.freinait) this.stoppe = this.pied(p.cycle, p.arret.f); this.fStoppe = p.arret.f; } this.freinait = !!p.arret;
    // --- Couché, assis, debout : on descend et on se relève par le vrai chemin ---
    const vise = o.dort && (sol || p.milieu === 'eau') ? 0 : posture === 'couche' ? 0 : posture === 'assis' && this.assise !== 'prie' && this.assise !== 'siege' ? ASSIS : 1;
    if (Math.abs(vise - this.leve) > 1e-6 && !(this.genou > 0.3 && vise < this.leve)) {
      this.descend = vise < this.leve;
      const c = this.descend ? clips.descend : clips.releve, m = c.assis!;
      const bas = this.leve < ASSIS || (this.leve === ASSIS && this.descend);
      // La part du chemin parcourue par seconde, telle que la personne l'a vraiment faite.
      const duree = c.duree * (this.descend ? (bas ? 1 - m : m) : bas ? m : 1 - m) / (bas ? ASSIS : 1 - ASSIS);
      // Il se pose sans heurt : le mouvement ralentit en arrivant.
      const v = Math.min(1, 0.12 + Math.abs(vise - this.leve) / 0.12) * dt / duree;
      this.leve = this.descend ? Math.max(vise, this.leve - v) : Math.min(vise, this.leve + v * (o.presse ? 1.35 : 1));
    }
    // --- À plat ventre : on descend sur ses mains, on se relève par le même chemin ---
    this.ventre = marche && posture === 'ventre' && this.leve > 0.95;
    const bas = PLAT.accroupi, but2 = this.ventre ? 1 : posture === 'accroupi' && this.plat > 0 ? bas : 0;
    if (this.ventre && !this.plat && w.bas > 0.5) this.plat = bas;
    if (this.plat !== but2) this.plat = this.plat < but2 ? Math.min(but2, this.plat + dt / PLAT.descend) : Math.max(but2, this.plat - dt * (o.presse ? 1.25 : 1) / PLAT.releve);
    if (!this.ventre && this.plat <= (posture === 'accroupi' ? bas : 0)) this.plat = 0;
    if (this.plat) {
      // Ses mains et ses pieds posés ne bougent pas : c'est lui qui avance au-dessus d'eux, ou qui revient sur ses jambes.
      const avant = this.plat < this.platVu ? 'sol_haut' : 'sol', d = this.chemin(avant, this.plat) - this.chemin(avant, this.platVu); p.glisse += d * jambe;
      this.remonte.aller(this.plat < this.platVu ? 1 : this.plat > this.platVu ? 0 : this.remonte.x, dt, 12); this.platVu = this.plat;
    } else if (w.sol < 0.01) { this.platVu = 0; this.remonte = new Ressort(); }
    // Au sol, vers où il rampe par rapport à son corps : devant ou derrière, à gauche ou à droite.
    if (posture === 'ventre' && (v > 0.05 || w.bouge < 0.05)) {
      const [l, t] = v > 0.05 ? [Math.cos(angle), Math.sin(angle)] : [1, 0], but = { rampe: l > 0 ? l * l : 0, rampe_b: l < 0 ? l * l : 0, rampe_g: t > 0 ? t * t : 0, rampe_d: t < 0 ? t * t : 0 };
      for (const n of Object.keys(but) as (keyof typeof but)[]) this.sensSol[n].aller(but[n], dt, 5);
    }
    but.sol = this.plat ? 1 : 0; but.ventre = this.plat > 0.9 && this.ventre ? 1 : 0;
    this.tTouche += dt; this.tFroid += dt;
    this.sommeil = o.dort || posture === 'couche' || (this.sommeil > 0 && this.leve < ASSIS) ? borne(1 - this.leve / ASSIS) : 0;
    const agenouille = !o.dort && posture === 'assis' && this.assise === 'prie' && this.leve > 0.9;
    this.genou = borne(this.genou + (agenouille ? dt : -dt * 1.4) / 1.5);
    const surSiege = !o.dort && posture === 'assis' && this.assise === 'siege';
    this.chaise = borne(this.chaise + (surSiege ? dt / clips.siege_entre.duree : -dt * (o.presse ? 1.3 : 1) / clips.siege_sort.duree)); this.monte = borne(this.monte + (surSiege ? -dt : dt) / 0.25); this.fige = Math.max(0, this.fige - dt / 0.35);
    but.assis = !o.dort && posture === 'assis' && (this.assise === 'siege' ? this.chaise > 0.98 : this.assise === 'prie' ? this.genou > 0.75 : Math.abs(this.leve - ASSIS) < 0.02) ? 1 : 0;
    but.couche = vise === 0 && this.leve < 0.01 ? 1 : 0;
    but.leve = this.leve < (this.descend ? 0.999 : 0.95) ? 1 : 0;
    // --- Sauter : plier, pousser, planer, amortir ---
    if (p.appel > 0 && this.appel <= 0) { this.lance = borne((v - 1.6) / 1); this.saute = true; }
    this.appel = p.appel;
    if (p.milieu === 'air' && !this.enAir) { this.enAir = true; if (p.vy > 0.5) this.v0 = p.vy; else { this.saute = false; this.lance = 0; } }
    if (p.milieu !== 'air' && this.enAir) { this.enAir = false; this.tSol = sol ? 0 : 9; this.fort = borne(-this.vy / 7); if (this.lance > 0.5) p.cycle = Math.round(p.cycle) + 0.5; }
    this.vy = p.vy; this.tSol += dt;
    const reste = this.lance > 0.5 ? 0.03 : 0.42 - 0.3 * borne(u / uM);
    but.saut = p.appel > 0 || p.milieu === 'air' || this.tSol < reste ? 1 : 0;
    // De haut, les genoux plient davantage.
    but.plie = this.tSol < 0.22 ? borne((this.fort - 0.45) * 1.1) * (1 - 0.6 * w.bouge) : 0;
    // --- Le reste ---
    if (o.porte) this.tenant = o.porte;
    this.coup *= Math.exp(-dt * 11); const feu = p.vise?.quoi === 'feu' || p.joue > 0;
    if (feu) { this.quoi = 'feu'; this.fVise = this.longue ? FEU.longue : FEU.courte; }
    const tir = feu ? null : p.vise?.quoi ?? (p.action?.nom === 'lancer' || p.action?.nom === 'tirer' ? p.action.nom : null);
    if (tir) { this.quoi = tir; this.fVise = p.vise ? p.vise.pret * (tir === 'tirer' ? ARC.plein : ARME) : tir === 'tirer' ? ARC.lache + (1 - ARC.lache) * p.action!.t : p.action!.t; }
    const las = p.forme === 'humain' ? Math.max(1 - p.souffle, 0.5 * (1 - p.force)) : 0;
    this.air += (SOUFFLE.calme + (SOUFFLE.court - SOUFFLE.calme) * las) * dt; this.ampleur = 1 + 2.2 * las;
    this.tMain = o.main ? this.tMain + dt : 0;
    this.tLibre += dt;
    if (this.libre && !clips[this.libre].boucle && this.tLibre > clips[this.libre].duree - 0.45) this.libre = null;
    if (p.action !== this.avantAction && p.action && !p.action.fait) { if (p.action.nom === 'frapper') this.poing = this.poing === 'coup_d' ? 'coup_g' : 'coup_d'; this.avantAction = p.action; }
    for (const n of NOMS) w[n] = borne(this.poids[n].aller(but[n], dt, n === 'bouge' && posture === 'ventre' ? 5 : n === 'saut' && this.tSol < 1 ? (this.lance > 0.5 ? 13 : 9) : RAIDEURS[n]));
    this.vert = vers(this.vert, p.milieu === 'vol' && v + Math.abs(p.vy) > 0.5 ? Math.atan2(p.vy, Math.max(v, 1)) : 0, dt, 4);
    // Le poids : il se penche pour partir, se retient pour s'arrêter, s'incline dans un virage.
    const pousse = marche && dt > 0 ? (p.allure - this.vAvant) / dt : 0; this.vAvant = p.allure;
    this.tangage.aller(borne(pousse * 0.028, -0.09, 0.11), dt, 7);
    this.roulis.aller(sol ? borne((v * p.tour / 9.81) * 0.55, -0.2, 0.2) : 0, dt, 7);
    // En s'envolant, les jambes finissent leur élan : elles ne se figent pas.
    // --- Le pas avance de la distance parcourue : le pied posé ne glisse pas ---
    const L = (n: string) => Math.abs(clips[n].vitesse!) * clips[n].duree;
    let foulee = L(this.marche); foulee += (L('petite_course') + (L('course') - L('petite_course')) * w.vif - foulee) * w.course;
    const entre = (a: string, b: string) => L(a) + (L(b) - L(a)) * w.presse;
    foulee += (entre('pas_g', 'course_g') - foulee) * w.cote; foulee += (entre('pas_b', 'course_b') - foulee) * w.arriere;
    let bas3 = entre('bas_pas', 'bas_vite'); bas3 += (L('bas_g') - bas3) * w.cote; bas3 += (L('bas_b') - bas3) * w.arriere; foulee += (bas3 - foulee) * w.bas;
    foulee += (L('boite') - foulee) * w.boite; foulee += (this.reptation().reduce((s, [n, k]) => s + L(n) * k, 0) - foulee) * w.ventre;
    const chemin = u + (posture === 'ventre' ? Math.abs(p.tour) * PIVOT / jambe : 0);
    p.cycle += (sol ? chemin / (foulee * Math.max(0.35, w.bouge)) : p.milieu === 'eau' ? 0.4 + 0.16 * u : p.milieu === 'air' ? u / foulee * (1 - w.saut) : 0) * dt;
  }
  /** Les reptations à mêler, et la part de chacune : les quatre s'accordent sur le même appui. */
  private reptation(): [string, number][] { const l = Object.entries(this.sensSol).map(([n, r]) => [n, r.x] as [string, number]).filter((x) => x[1] > 0.001), s = l.reduce((a, x) => a + x[1], 0); return l.map(([n, k]) => [n, k / s]); }
  /** Entre accroupi et allongé : quelle part du mouvement est faite, et de combien le corps s'est porté en avant (hauteurs de bassin). */
  private couchage(n: 'sol' | 'sol_haut', plat: number): number { const f = borne((plat - PLAT.accroupi) / (1 - PLAT.accroupi)); return n === 'sol' ? f : 1 - f; }
  private chemin(n: 'sol' | 'sol_haut', plat: number): number { const c = this.mv.clips[n].courbe!, u = this.couchage(n, plat) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(u)); return c[i] + (c[i + 1] - c[i]) * (u - i); }
  private fBond = 0;
  /** Un pas, debout ou baissé : devant, de côté et derrière se mêlent selon où il va. Le même pied est devant dans tous : passer de l'un à l'autre ne croise pas les jambes. */
  private deCote(n: string, c: number, r: Pose): Pose { const g = this.part.gauche; this.phase(`${n}_${g < 1 ? 'd' : 'g'}`, c, r); return g > 0 && g < 1 ? r.vers(this.phase(`${n}_g`, c), g) : r; }
  private aller(c: number, a: Pose): void {
    const { part: w } = this, deux = (x: string, y: string, d: number) => { this.phase(x, c + d, this.s); if (w.presse) this.s.vers(this.phase(y, c + d), w.presse); return this.s; };
    if (w.cote) { const s = this.deCote('pas', c, this.s); if (w.presse) s.vers(this.deCote('course', c, this.q), w.presse); a.vers(s, w.cote); }
    if (w.arriere) a.vers(deux('pas_b', 'course_b', 0.5), w.arriere);
    if (!w.bas) return;
    const b = this.d; b.copier(deux('bas_pas', 'bas_vite', 0));
    if (w.cote) b.vers(this.deCote('bas', c, this.s), w.cote);
    if (w.arriere) b.vers(this.phase('bas_b', c + 0.5), w.arriere);
    a.vers(b, w.bas);
  }
  private get marche(): string { return this.femme ? 'marche_f' : 'marche'; }

  private lire(n: string, f: number, r = this.b): Pose { return this.mv.lire(n, f, r); }
  private phase(n: string, f: number, r = this.b): Pose { return this.lire(n, f + (this.mv.clips[n].phase ?? 0), r); }
  /** Un mouvement qui passe par « assis », lu à la hauteur où l'on en est. */
  private passage(n: 'descend' | 'releve', r: Pose): Pose {
    const m = this.mv.clips[n].assis!, x = this.leve;
    return this.lire(n, n === 'descend' ? (x > ASSIS ? m * (1 - x) / (1 - ASSIS) : 1 - (1 - m) * x / ASSIS) : x < ASSIS ? m * x / ASSIS : m + (1 - m) * (x - ASSIS) / (1 - ASSIS), r);
  }
  /** Se tenir sans rien faire : on ne bouge presque pas, puis on change d'appui, sans hâte. */
  private calme(n: 'repos' | 'assis', t: number, r: Pose): Pose {
    const [i, j, k] = appui(t), A = APPUIS[n], de = (i: number) => A[((i % A.length) + A.length) % A.length];
    this.lire(n, de(i), r);
    return k > 0 ? r.vers(this.lire(n, de(j), this.c), k) : r;
  }
  private bond(n: 'saut' | 'saut_course', p: Prise, r: Pose): Pose {
    const c = this.mv.clips[n], [d, a] = [c.depart!, c.arrivee!];
    if (p.appel > 0) return this.lire(n, d - p.appel / (c.duree * (n === 'saut' ? 1 : APPEL.course / 0.14)), r);
    // À la réception, on repart de la pose où l'on touche ; lancé, le pied posé recule aussi vite que le corps avance.
    if (p.milieu !== 'air') return this.lire(n, n === 'saut_course' ? this.fBond + this.tSol * (1 + 0.2 * borne(this.tSol / 0.08)) / c.duree : a + this.tSol / c.duree, r);
    // En l'air, la pose suit la montée et la chute : sous une pesanteur faible, le même saut dure plus longtemps.
    const f = d + (a - d) * (this.saute ? borne((this.v0 - p.vy) / (2 * this.v0)) : 0.6); if (n === 'saut_course') this.fBond = f;
    return this.lire(n, f, r);
  }

  /** Assis sur un siège, son bassin est derrière ses pieds (m). */
  recul(haut: number): number { return -this.lire('siege', 0).b[2] * this.corps.bassin * (haut / this.corps.haut); }
  /** Le siège cède sous lui : il se retrouve assis par terre. */
  /** Assis par terre, de combien ses hanches sont derrière ses pieds. */
  assisLoin(haut: number): number { return Math.abs(this.mv.clips.descend.recul!) * this.corps.bassin * (haut / this.corps.haut); }
  choir(): void { this.memo ??= this.mv.pose(); this.memo.copier(this.r); this.fige = 1; this.chaise = 0; this.leve = ASSIS; this.assise = 'assis'; this.descend = true; this.tTouche = 0; }

  pose(p: Prise, t: number, regard: { lacet: number; leve: number }, haut: number): Pose {
    const { part: w, r, a, mv } = this;
    const { clips } = mv;
    const c = p.cycle;
    const pied = 1 / (haut / this.corps.haut) / this.corps.bassin;
    this.calme('repos', t, r);
    if (w.libre) { this.lire(this.dernier, this.dernier === 'bras_croises' ? this.air : this.tLibre / clips[this.dernier].duree); r.vers(this.b, w.libre, this.dernier === 'salue' ? this.buste : undefined); }
    if (w.bas) r.vers(this.lire('bas', t / clips.bas.duree), w.bas);
    if (w.froid) r.vers(this.lire('froid', this.tFroid / clips.froid.duree), w.froid);
    if (this.genou > 0) r.vers(this.lire('genou', 0.12 + 0.88 * doux(this.genou)), doux(this.genou * 3));
    if (w.bouge) {
      this.phase(this.marche, c, a);
      if (w.course) { const q = this.phase('petite_course', c, this.q); if (w.vif) q.vers(this.phase('course', c), w.vif); a.vers(q, w.course); }
      if (w.boite) a.vers(this.phase('boite', c), w.boite);
      this.aller(c, a);
      r.vers(a, w.bouge);
      // De côté, le bassin se tourne vers où vont les pieds ; le buste reste face à ce qu'il regarde.
      const k = this.angle.x * w.bouge;
      if (Math.abs(k) > 0.01) { this.tourner(r, 'pelvis', [0, 1, 0], k); for (const o of ['spine_01', 'spine_02', 'spine_03']) this.tourner(r, o, [0, 1, 0], -k / 3); }
    }
    // Baissée, la personne filmée regardait le sol devant ses pieds : le cou se redresse, le visage revient à l'horizon.
    if (w.bas) for (const [o, k] of [['spine_03', 0.12], ['neck_01', 0.42], ['head', 0.46]] as const) this.tourner(r, o, [1, 0, 0], -0.54 * k * w.bas);
    if (w.freine) r.vers(this.lire(this.stoppe, this.fStoppe), w.freine);
    if (w.pivot) r.vers(this.lire(this.tourne, this.fTourne), w.pivot);
    if (w.sol) {
      const h = this.remonte.x; this.lire(h < 1 ? 'sol' : 'sol_haut', this.couchage(h < 1 ? 'sol' : 'sol_haut', this.platVu), a);
      if (h > 0 && h < 1) a.vers(this.lire('sol_haut', this.couchage('sol_haut', this.platVu)), h);
      if (w.ventre) {
        const q = this.lire('ventre', t / clips.ventre.duree, this.q);
        if (w.bouge) { let somme = 0; for (const [n, k] of this.reptation()) { somme += k; if (somme === k) this.phase(n, c, this.s); else this.s.vers(this.phase(n, c), k / somme); } q.vers(this.s, w.bouge); }
        // Les personnes filmées regardaient le sol devant leurs mains : ici, il regarde où il va.
        for (const [o, k] of [['spine_03', 0.14], ['neck_01', 0.43], ['head', 0.43]] as const) this.tourner(q, o, [1, 0, 0], -(0.7 - 0.18 * w.bouge) * k);
        a.vers(q, w.ventre);
      }
      r.vers(a, w.sol);
    }
    if (w.leve > 0) {
      if (w.sens < 1) this.passage('releve', a);
      if (w.sens > 0) { this.passage('descend', this.b); if (w.sens < 1) a.vers(this.b, w.sens); else a.copier(this.b); }
      r.vers(a, w.leve);
    }
    if (this.chaise > 0) {
      const f = this.chaise; if (this.monte < 1) this.lire('siege_entre', f, a); if (this.monte > 0) { this.lire('siege_sort', 1 - f); if (this.monte < 1) a.vers(this.b, doux(this.monte)); else a.copier(this.b); }
      r.vers(a, doux(f * 5));
    }
    if (w.assis) { const q = this.assise === 'assis' ? this.calme('assis', t, this.b) : this.lire(this.assise, this.air); r.vers(q, w.assis); }
    if (w.couche) r.vers(this.lire('couche', 1), w.couche);
    // On voit qu'il respire : la poitrine se soulève, la tête reste où elle est. Debout, il oscille d'un rien sur ses pieds.
    const immobile = (1 - w.bouge) * (p.milieu === 'sol' ? 1 : 0);
    if (immobile > 0) {
      const s = (0.011 * this.ampleur + 0.011 * this.sommeil) * immobile * Math.sin(this.air * 2 * Math.PI), debout = immobile * (1 - w.leve) * (1 - w.sol) * (1 - w.assis) * (1 - w.libre);
      this.tourner(r, 'spine_02', [1, 0, 0], -s); this.tourner(r, 'neck_01', [1, 0, 0], s);
      if (debout > 0) this.pencher(r, 0.0035 * debout * Math.sin(t * 0.83 + 0.6 * Math.sin(t * 0.31)), 0.003 * debout * Math.sin(t * 0.57 + 1));
    }
    if (this.fige > 0 && this.memo) r.vers(this.memo, doux(this.fige));
    if (w.saut) {
      this.bond('saut', p, a);
      if (this.lance) a.vers(this.bond('saut_course', p, this.b), this.lance);
      if (w.chute) a.vers(this.lire('chute', t / clips.chute.duree), w.chute);
      r.vers(a, w.saut);
    }
    if (w.plie) r.vers(this.lire('bas', 0), w.plie * 0.6);
    if (p.milieu === 'eau' || w.nage > 0.01) {
      this.lire('surplace', t / clips.surplace.duree, a); a.b[1] = 0.93;
      if (w.nage > 0.01) { const q = this.lire('brasse', c, this.q); if (w.crawl) q.vers(this.lire('crawl', c), w.crawl); q.b[1] = (FLOTTE * p.taille - 0.13 * haut / 1.73) * pied; a.vers(q, w.nage); }
      this.eau = vers(this.eau, p.milieu === 'eau' ? 1 : w.nage, 0.016, 7); r.vers(a, this.eau);
    } else this.eau = 0;
    if (w.vol) {
      this.lire('flotte', this.air, a); a.b[1] = 1.03 + (a.b[1] - 1.3) * 0.5;
      if (w.file) { this.lire('file', t / clips.file.duree); this.b.b[1] = 1.05; a.vers(this.b, w.file); }
      if (w.file) this.tourner(a, 'pelvis', [1, 0, 0], -this.vert * w.file);
      r.vers(a, w.vol);
    }
    this.pencher(r, this.tangage.x * (1 - w.leve), this.roulis.x);
    // Le froid fait trembler les muscles une dizaine de fois par seconde, par vagues ; la fatigue courbe le dos et la nuque.
    if (this.frisson > 0.02) {
      const s = this.frisson * (0.65 + 0.35 * Math.sin(t * 1.7)), o = (f: number, k: number) => 0.022 * s * Math.sin(t * f + k);
      this.tourner(r, 'spine_02', [0, 1, 0], o(61, 0)); this.tourner(r, 'spine_03', [1, 0, 0], 0.09 * s + o(53, 1)); this.tourner(r, 'neck_01', [0, 0, 1], o(67, 2));
      this.tourner(r, 'upperarm_l', [1, 0, 0], 1.6 * o(57, 3)); this.tourner(r, 'upperarm_r', [1, 0, 0], 1.6 * o(59, 4));
    }
    if (this.lourd > 0.02) { const k = this.lourd * (1 - w.leve); this.tourner(r, 'spine_02', [1, 0, 0], 0.16 * k); this.tourner(r, 'neck_01', [1, 0, 0], (0.2 + 0.08 * Math.sin(t * 0.6)) * k); }
    if (w.touche) r.vers(this.lire('touche', this.tTouche / clips.touche.duree), w.touche * (1 - w.leve) * (1 - w.sol), this.buste);
    // --- Ce que font les bras, par-dessus ---
    const debout = (1 - w.bouge) * (p.milieu === 'sol' ? 1 : 0);
    if (w.garde) { this.lire('garde', 0.5 + 0.5 * Math.sin(this.air * 2 * Math.PI)); this.b.vers(this.lire('poing', 0, this.q), 1, this.doigts); if (debout) r.vers(this.b, w.garde * debout); if (debout < 1) r.vers(this.b, w.garde, this.buste); }
    if (w.main) { this.lire('pouvoir_debut', this.tMain / clips.pouvoir_debut.duree, a); a.vers(this.lire('pouvoir', t / clips.pouvoir.duree), doux((this.tMain - 0.35) / 0.4)); r.vers(a, w.main, this.buste); }
    if (w.porte) {
      this.lire('poing', 0); r.vers(this.b, w.porte, this.tenant === 'gauche' ? this.doigtsG : this.doigtsD);
      // À la première personne, il tient ce qu'il porte plus haut : on le voit.
      if (this.premiere) { const k = w.porte * (1 - w.nage) * (p.action ? 0 : 1) * (1 - w.vise), d = this.tenant === 'droite'; this.lire('poing', 1); if (d) { r.vers(this.b, k, this.brasD); this.tourner(r, 'upperarm_r', [0, 1, 0], 0.42 * k); } }
    }
    if (w.vise > 0) {
      const arc = this.quoi === 'tirer', k = w.vise;
      const feu = this.quoi === 'feu';
      this.lire(arc || feu ? 'arc' : 'lance', this.fVise);
      this.b.vers(this.lire('poing', 0, this.q), 1, arc || feu ? this.doigts : this.doigtsD);
      if (feu) {
        for (const o of ['spine_01', 'spine_02', 'spine_03']) this.tourner(this.b, o, [1, 0, 0], -(this.pointe + (this.longue ? 0 : 0.22) + 0.09 * this.coup) / 3);
        this.tourner(this.b, 'neck_01', [1, 0, 0], this.longue ? 0.04 : 0.16); this.soutenir();
      } else if (arc) {
        const plein = doux((this.fVise - 0.28) / 0.13) * doux((1.02 - this.fVise) / 0.15);
        this.tourner(this.b, 'pelvis', [0, 1, 0], AXE.lacet * plein);
        for (const o of ['spine_01', 'spine_02', 'spine_03']) this.tourner(this.b, o, [1, 0, 0], -(this.pointe + AXE.leve) * plein / 3);
        this.tourner(this.b, 'neck_01', [1, 0, 0], AXE.leve * plein);
      } else this.tourner(this.b, 'spine_02', [1, 0, 0], -this.pointe * 0.5);
      r.vers(this.b, k * debout); if (debout < 1) r.vers(this.b, k, this.buste);
    }
    if (p.action && !(this.arme && p.action.nom === 'recharger') && p.action.nom !== 'lancer' && p.action.nom !== 'tirer' && p.action.nom !== 'feu') {
      const { nom, t: f } = p.action;
      const estoc = nom === 'poignarder' || nom === 'piquer', plein = nom === 'manger' ? 0 : nom === 'frapper' || nom === 'recharger' || estoc ? debout : 1, sol = nom === 'frotter' || nom === 'souffler' || nom === 'depecer' || nom === 'monter' || nom === 'pomper';
      const s = f * DUREES[nom], k = sol ? doux(Math.min(s / 0.25, (DUREES[nom] - s) / 0.4)) : doux(Math.min(f / (nom === 'frapper' ? 0.24 : nom === 'manger' ? 0.08 : 0.2), (1 - f) / (nom === 'manger' ? 0.1 : 0.32)));
      if (estoc) { const [n, a, b] = COUPS[nom]; this.lire(n, a + (b - a) * f); } else {
        // À genoux : il descend une fois, puis ses mains vont et viennent ; pour souffler, il se penche jusqu'au sol et se relève.
        const va = Math.max(0, s - 1.35) * 1.6, r2 = 0.24 + 0.32 * (0.5 - 0.5 * Math.cos((va / 1.1) % (2 * Math.PI)));
        if (nom === 'frotter' || nom === 'depecer' || nom === 'monter' || nom === 'pomper') this.lire('a_genoux', s < 1.35 ? (0.24 * s) / 1.35 : r2);
        else if (nom === 'souffler') this.lire('a_genoux', s < 0.9 ? 0.6 + (0.25 * s) / 0.9 : s < DUREES.souffler - 1.4 ? 0.85 + 0.012 * Math.sin(s * 2.2) : 0.85 + (0.15 * (s - DUREES.souffler + 1.4)) / 1.4);
        else if (nom === 'forger') this.lire('bat', (s / 0.96) % 1);
        else this.lire(nom === 'frapper' ? this.poing : ({ cueillir: 'cueille', manger: 'mange', tailler: 'taille', nouer: 'noue', recharger: 'noue', petrir: 'petrit', nourrir: 'nourrit', abattre: 'abat', creuser: 'pioche' } as Partial<Record<typeof nom, string>>)[nom] ?? 'ramasse', f);
      }
      if (nom === 'frapper') this.b.vers(this.lire('poing', 0, this.q), 1, this.doigts);
      if (w.porte || estoc) nom !== 'manger' && this.b.vers(this.lire('poing', 0, this.q), estoc ? 1 : w.porte, this.tenant === 'gauche' ? this.doigtsG : this.doigtsD);
      r.vers(this.b, k * plein);
      if (plein < 1) r.vers(this.b, k, this.buste);
    }
    // Le visage va vers ce que l'on regarde, autant que le dos et le cou le permettent.
    const libre = (1 - this.sommeil) * (1 - w.leve * 0.7) * (1 - 0.6 * w.sol) * (p.action && (/ramasser|poser|cueillir|tailler|nouer|frotter|souffler|nourrir|depecer|monter|abattre|creuser|petrir|forger|pomper/.test(p.action.nom)) ? 0.1 : 1) * (1 - 0.8 * Math.max(w.nage, w.vol * w.file)) * (1 - 0.7 * w.vise);
    const dt = borne(t - this.tVu, 0, 0.1); this.tVu = t;
    // Vu de dehors, la caméra plonge toujours un peu : il ne baisse pas la tête pour autant, il se tient droit.
    // Baissé, il guette : sa tête accompagne la vue, vers le haut comme vers le bas.
    const suit = !this.premiere ? Math.max(w.bas, w.ventre) : 0;
    const hausse = this.premiere ? regard.leve : Math.sign(regard.leve) * Math.max(0, Math.abs(regard.leve) - 0.4 * (1 - suit)) * (1 - 0.3 * suit) + 0.08 * suit;
    const [l, h] = [this.tete[0].aller(borne(ecart(p.cap, regard.lacet), -1.2, 1.2) * libre, dt, 9), this.tete[1].aller(borne(hausse, -0.6, 0.7) * libre, dt, 9)];
    if (Math.abs(l) + Math.abs(h) > 0.005) this.viser(r, l, h);
    if (this.arme) this.maintien.poser(r, this.corps, { ...this.arme, court: borne(w.course * w.bouge * (1 - w.arriere)), marche: w.bouge * (1 - w.ventre), ventre: w.ventre, rampe: w.bouge, bas: w.bas, pas: c, air: this.air }, haut / this.corps.haut);
    // Les yeux arrivent les premiers, la tête suit ; puis ils sautent d'un détail à l'autre, sans jamais se figer.
    const n = Math.floor(t * 0.9 + 0.6 * Math.sin(t * 0.37)), saut = (k: number) => { const s = Math.sin(n * 12.9898 + k) * 43758.5453; return s - Math.floor(s) - 0.5; };
    const v = borne(dt * 26, 0, 1), but = [borne(ecart(p.cap, regard.lacet) * libre - l, -0.5, 0.5) + saut(1) * 0.16 * libre, borne(hausse * libre - h, -0.3, 0.3) + saut(5) * 0.07 * libre];
    this.oeil = [this.oeil[0] + (but[0] - this.oeil[0]) * v, this.oeil[1] + (but[1] - this.oeil[1]) * v];
    return r;
  }
  private eau = 0;
  private tVu = 0;
  /** Où vont les yeux par rapport au visage : vers sa gauche, vers le haut (rad). */
  oeil: [number, number] = [0, 0];

  /** Tout le corps s'incline autour de ses pieds : en avant, et vers sa gauche ou sa droite. */
  private pencher(p: Pose, avant: number, cote: number): void {
    for (const [ax, an] of [[[1, 0, 0], avant], [[0, 0, 1], -cote]] as [[number, number, number], number][]) {
      if (Math.abs(an) < 1e-3) continue;
      this.tourner(p, 'pelvis', ax, an);
      const [C, S] = [Math.cos(an), Math.sin(an)], [x, y, z] = p.b;
      if (ax[0]) { p.b[1] = y * C - z * S; p.b[2] = y * S + z * C; } else { p.b[0] = x * C - y * S; p.b[1] = x * S + y * C; }
    }
  }

  /** Rotation d'un os dans le monde, telle que la pose la donne. */
  private monde(p: Pose, i: number): Q4 {
    let q: Q4 = [p.q[i * 4], p.q[i * 4 + 1], p.q[i * 4 + 2], p.q[i * 4 + 3]];
    for (let k = this.mv.parent[i]; k >= 0; k = this.mv.parent[k]) q = fois([p.q[k * 4], p.q[k * 4 + 1], p.q[k * 4 + 2], p.q[k * 4 + 3]], q);
    return q;
  }
  /** Fait tourner un os, et tout ce qu'il porte, autour d'un axe du corps entier (x : sa gauche, y : le haut, z : devant). */
  private tourner(p: Pose, os: string, [x, y, z]: [number, number, number], an: number): void {
    if (!an) return;
    const i = this.mv.os.indexOf(os);
    const s = Math.sin(an / 2);
    const R: Q4 = [x * s, y * s, z * s, Math.cos(an / 2)];
    const k = this.mv.parent[i];
    const P: Q4 = k < 0 ? [0, 0, 0, 1] : this.monde(p, k);
    const q = fois(fois([-P[0], -P[1], -P[2], P[3]], fois(R, P)), [p.q[i * 4], p.q[i * 4 + 1], p.q[i * 4 + 2], p.q[i * 4 + 3]]);
    p.q.set(q, i * 4);
  }
  /** La main gauche vient sous l'arme : le coude puis l'épaule tournent du peu qu'il faut, comme un bras que l'on tend vers un objet. */
  private soutenir(): void {
    const { b, corps: c } = this, h = this.pointe + 0.12 * this.coup, long = this.longue;
    c.prendre(b); const D = c.pres('hand_r', [-0.085, -0.045, 0.01]), l = long ? this.appui : 0.035, u = long ? 0.012 : -0.035;
    const but = [D[0] + Math.cos(h) * l - Math.sin(h) * u, D[1] + Math.sin(h) * l + Math.cos(h) * u, D[2] - (long ? 0 : 0.04)];
    for (let n = 0; n < 8; n++) for (const os of ['lowerarm_l', 'upperarm_l']) {
      c.prendre(b); const J = c.pres(os, [0, 0, 0]), P = c.pres('hand_l', [0.085, -0.045, 0.01]);
      // Du repère plié (devant, haut, droite) à celui des os (gauche, haut, devant).
      const v = [J[2] - P[2], P[1] - J[1], P[0] - J[0]], w = [J[2] - but[2], but[1] - J[1], but[0] - J[0]];
      const x = [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]], s = Math.hypot(...x); if (s < 1e-6) continue;
      this.tourner(b, os, [x[0] / s, x[1] / s, x[2] / s], Math.atan2(s, v[0] * w[0] + v[1] * w[1] + v[2] * w[2]));
    }
  }
  private viser(p: Pose, lacet: number, leve: number): void {
    const [c, s] = [Math.cos(lacet), Math.sin(lacet)];
    for (const [os, k] of [['spine_02', 0.12], ['spine_03', 0.16], ['neck_01', 0.27], ['head', 0.45]] as const) {
      this.tourner(p, os, [0, 1, 0], lacet * k);
      this.tourner(p, os, [c, 0, -s], -leve * k);
    }
  }
}
type Q4 = [number, number, number, number];
const fois = ([x, y, z, w]: Q4, [X, Y, Z, W]: Q4): Q4 => [w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z];
/** Les yeux clignent, sans rythme. */
export const clin = (t: number): number => { const f = (t * 0.27 + Math.sin(t * 0.13) * 0.4) % 1; return f > 0.965 ? Math.abs(f - 0.9825) / 0.0175 : 1; };
