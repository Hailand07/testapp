import { APPEL, ecart, FLOTTE, type Prise } from '../marcheur/prise';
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
export type Assise = 'assis' | 'tailleur' | 'prie';
/** Ce qui pèse dans la pose, et sa raideur : combien vite cela vient et s'en va (1/s). */
const RAIDEURS = { bouge: 18, course: 9, vif: 9, arriere: 9, bas: 5.5, assis: 4, couche: 4, leve: 6, sens: 6, saut: 13, chute: 7, nage: 6, crawl: 6, vol: 6, file: 5, garde: 13, main: 9, porte: 9, libre: 7, plie: 14 };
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
/** Entre couché (0) et debout (1), la place où l'on est assis. */
const ASSIS = 0.45;

export class Gestes {
  part = Object.fromEntries(NOMS.map((n) => [n, 0])) as Record<Part, number>;
  private poids = Object.fromEntries(NOMS.map((n) => [n, new Ressort()])) as Record<Part, Ressort>;
  /** Sommeil : 0 éveillé, 1 couché. */
  sommeil = 0;
  premiere = false;
  assise: Assise = 'assis';
  libre: Libre | null = null;
  private dernier: Libre = 'salue';
  private tLibre = 0;
  private genou = 0;
  /** Où il en est entre couché (0) et debout (1), et s'il descend. */
  private leve = 1;
  private descend = false;
  private tSol = 9; private enAir = false; private fort = 0; private v0 = 3; private vy = 0; private saute = false;
  /** Le saut en cours : 0 sur place, 1 en pleine course. */
  private lance = 0;
  private appel = 0;
  private tMain = 0;
  private poing: 'coup_d' | 'coup_g' = 'coup_g'; private avantAction: unknown = null;
  private vert = 0;
  private angle = new Ressort(); private tangage = new Ressort(); private roulis = new Ressort();
  private tete = [new Ressort(), new Ressort()];
  private vAvant = 0;
  private a: Pose; private b: Pose; private r: Pose; private q: Pose;
  private readonly buste: Float32Array; private readonly brasD: Float32Array; private readonly doigtsD: Float32Array; private readonly doigts: Float32Array;
  /** `femme` : une autre démarche, relevée sur une autre personne. */
  constructor(private mv: Mouvements, private corps: Corps, private femme = false) {
    this.a = mv.pose(); this.b = mv.pose(); this.r = mv.pose(); this.q = mv.pose();
    const D = (c: string) => ['thumb', 'index', 'middle', 'ring', 'pinky'].map((d) => `${d}_01_${c}`);
    this.buste = mv.branche('spine_02'); this.brasD = mv.branche('upperarm_r');
    this.doigtsD = mv.branche(...D('r')); this.doigts = mv.branche(...D('r'), ...D('l'));
  }
  /** Le même geste, dans un autre corps. */
  vetir(c: Corps, femme: boolean): void { this.corps = c; this.femme = femme; }
  private suivant: Libre | null = null;
  /** Un geste ne coupe pas le précédent : les bras redescendent d'abord. */
  faire(l: Libre | null): void {
    this.suivant = null;
    if (l && l !== this.dernier && this.part.libre > 0.04) { this.suivant = l; this.libre = null; return; }
    this.libre = l; this.tLibre = 0; if (l) this.dernier = l;
  }
  /** Il est encore par terre ou en train de se relever : ses jambes ne peuvent pas le porter ailleurs. */
  get retenu(): boolean { return this.leve < 0.9 || (this.genou > 0.45 && this.assise === 'prie'); }

  avancer(dt: number, p: Prise, o: { dort: boolean; main: boolean; porte: boolean; haut: number; /** Il voudrait déjà être debout. */ presse?: boolean }): void {
    const w = this.part, { clips } = this.mv;
    const sol = p.milieu === 'sol';
    const v = p.vitesse;
    /** Vitesse en hauteurs de bassin par seconde : un enfant et un géant ont la même allure à la même valeur. */
    const jambe = this.corps.bassin * (o.haut / this.corps.haut);
    const u = v / jambe;
    const marche = sol && !o.dort;
    const posture = o.dort ? 'debout' : p.posture;
    if (!sol || v > 0.3 || o.dort || p.action || p.appel || posture !== 'debout') this.libre = this.suivant = null;
    if (this.suivant && w.libre <= 0.04) this.faire(this.suivant);
    // --- De quel côté vont les jambes ---
    const angle = v > 0.08 ? ecart(p.cap, Math.atan2(-p.vz, p.vx)) : 0;
    const recule = Math.abs(angle) > 1.75 || (w.arriere > 0.5 && Math.abs(angle) > 1.4);
    this.angle.aller(borne(recule ? ecart(Math.PI, angle) : angle, -1.1, 1.1) * borne(v / 0.4), dt, 10);
    const uM = clips[this.marche].vitesse!, uP = clips.petite_course.vitesse!, uC = clips.course.vitesse!;
    const but: Record<Part, number> = {
      // Un pas lent est aussi un pas plus court.
      bouge: marche ? borne(u / (recule ? 0.5 : posture === 'accroupi' ? 0.55 : uM * 0.9)) ** 0.65 : 0,
      course: borne((u - uM * 1.12) / (uP * 0.86 - uM * 1.12)), vif: borne((u - uP) / (uC - uP)), arriere: recule ? 1 : 0,
      bas: marche && posture === 'accroupi' ? 1 : 0, assis: 0, couche: 0, leve: 0, sens: this.descend ? 1 : 0, saut: 0, chute: p.milieu === 'air' ? borne((-p.vy - 6.5) / 4) : 0,
      nage: p.milieu === 'eau' ? borne(u / 0.5, 0.001) : 0, crawl: borne((u - 1.2) / 0.4),
      vol: p.milieu === 'vol' ? 1 : 0, file: borne((v - 1) / 7),
      garde: p.garde ? 1 : 0, main: o.main ? 1 : 0, porte: o.porte ? 1 : 0, libre: this.libre ? 1 : 0, plie: 0,
    };
    // --- Couché, assis, debout : on descend et on se relève par le vrai chemin ---
    const vise = o.dort && (sol || p.milieu === 'eau') ? 0 : posture === 'couche' ? 0 : posture === 'assis' && this.assise !== 'prie' ? ASSIS : 1;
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
    this.sommeil = o.dort || posture === 'couche' || (this.sommeil > 0 && this.leve < ASSIS) ? borne(1 - this.leve / ASSIS) : 0;
    const agenouille = !o.dort && posture === 'assis' && this.assise === 'prie' && this.leve > 0.9;
    this.genou = borne(this.genou + (agenouille ? dt : -dt * 1.4) / 1.5);
    but.assis = !o.dort && posture === 'assis' && (this.assise === 'prie' ? this.genou > 0.75 : Math.abs(this.leve - ASSIS) < 0.02) ? 1 : 0;
    but.couche = vise === 0 && this.leve < 0.01 ? 1 : 0;
    but.leve = this.leve < (this.descend ? 0.999 : 0.95) ? 1 : 0;
    // --- Sauter : plier, pousser, planer, amortir ---
    if (p.appel > 0 && this.appel <= 0) { this.lance = borne((v - 1.6) / 1); this.saute = true; }
    this.appel = p.appel;
    if (p.milieu === 'air' && !this.enAir) { this.enAir = true; if (p.vy > 0.5) this.v0 = p.vy; else { this.saute = false; this.lance = 0; } }
    if (p.milieu !== 'air' && this.enAir) { this.enAir = false; this.tSol = sol ? 0 : 9; this.fort = borne(-this.vy / 7); if (this.lance > 0.5) p.cycle = Math.round(p.cycle) + 0.5; }
    this.vy = p.vy; this.tSol += dt;
    const reste = this.lance > 0.5 ? 0.1 : 0.42 - 0.3 * borne(u / uM);
    but.saut = p.appel > 0 || p.milieu === 'air' || this.tSol < reste ? 1 : 0;
    // De haut, les genoux plient davantage.
    but.plie = this.tSol < 0.22 ? borne((this.fort - 0.45) * 1.1) * (1 - 0.6 * w.bouge) : 0;
    // --- Le reste ---
    this.tMain = o.main ? this.tMain + dt : 0;
    this.tLibre += dt;
    if (this.libre && !clips[this.libre].boucle && this.tLibre > clips[this.libre].duree - 0.45) this.libre = null;
    if (p.action !== this.avantAction && p.action && !p.action.fait) { if (p.action.nom === 'frapper') this.poing = this.poing === 'coup_d' ? 'coup_g' : 'coup_d'; this.avantAction = p.action; }
    for (const n of NOMS) w[n] = borne(this.poids[n].aller(but[n], dt, n === 'saut' && this.tSol < 1 ? 9 : RAIDEURS[n]));
    this.vert = vers(this.vert, p.milieu === 'vol' && v + Math.abs(p.vy) > 0.5 ? Math.atan2(p.vy, Math.max(v, 1)) : 0, dt, 4);
    // Le poids : il se penche pour partir, se retient pour s'arrêter, s'incline dans un virage.
    const pousse = marche && dt > 0 ? (p.allure - this.vAvant) / dt : 0; this.vAvant = p.allure;
    this.tangage.aller(borne(pousse * 0.028, -0.09, 0.11), dt, 7);
    this.roulis.aller(sol ? borne((v * p.tour / 9.81) * 0.55, -0.2, 0.2) : 0, dt, 7);
    // --- Le pas avance de la distance parcourue : le pied posé ne glisse pas ---
    const L = (n: string) => Math.abs(clips[n].vitesse!) * clips[n].duree;
    let foulee = L(this.marche); foulee += (L('petite_course') + (L('course') - L('petite_course')) * w.vif - foulee) * w.course;
    foulee += (L('recule') - foulee) * w.arriere; foulee += (L('marche_accroupi') - foulee) * w.bas;
    p.cycle += (sol ? (u / (foulee * Math.max(0.35, w.bouge))) * (w.arriere > 0.5 ? -1 : 1) : p.milieu === 'eau' ? 0.4 + 0.16 * u : 0) * dt;
  }
  private get marche(): string { return this.femme ? 'marche_f' : 'marche'; }

  private lire(n: string, f: number, r = this.b): Pose { return this.mv.lire(n, f, r); }
  private phase(n: string, f: number, r = this.b): Pose { return this.lire(n, f + (this.mv.clips[n].phase ?? 0), r); }
  /** Un mouvement qui passe par « assis », lu à la hauteur où l'on en est. */
  private passage(n: 'descend' | 'releve', r: Pose): Pose {
    const m = this.mv.clips[n].assis!, x = this.leve;
    return this.lire(n, n === 'descend' ? (x > ASSIS ? m * (1 - x) / (1 - ASSIS) : 1 - (1 - m) * x / ASSIS) : x < ASSIS ? m * x / ASSIS : m + (1 - m) * (x - ASSIS) / (1 - ASSIS), r);
  }
  private bond(n: 'saut' | 'saut_course', p: Prise, r: Pose): Pose {
    const c = this.mv.clips[n], [d, a] = [c.depart!, c.arrivee!];
    if (p.appel > 0) return this.lire(n, d - p.appel / (c.duree * (n === 'saut' ? 1 : APPEL.course / 0.14)), r);
    if (p.milieu !== 'air') return this.lire(n, a + this.tSol / c.duree, r);
    // En l'air, la pose suit la montée et la chute : sous une pesanteur faible, le même saut dure plus longtemps.
    return this.lire(n, d + (a - d) * (this.saute ? borne((this.v0 - p.vy) / (2 * this.v0), 0, 0.97) : 0.6), r);
  }

  pose(p: Prise, t: number, regard: { lacet: number; leve: number }, haut: number): Pose {
    const { part: w, r, a, mv } = this;
    const { clips } = mv;
    const c = p.cycle;
    const pied = 1 / (haut / this.corps.haut) / this.corps.bassin;
    this.lire('repos', t / clips.repos.duree, r);
    if (w.libre) { this.lire(this.dernier, this.tLibre / clips[this.dernier].duree); r.vers(this.b, w.libre, this.dernier === 'salue' ? this.buste : undefined); }
    if (w.bas) r.vers(this.lire('accroupi', 0.5 + 0.5 * Math.sin(t * 1.3)), w.bas);
    if (this.genou > 0) r.vers(this.lire('genou', 0.12 + 0.88 * doux(this.genou)), doux(this.genou * 3));
    if (w.bouge) {
      this.phase(this.marche, c, a);
      if (w.course) { const q = this.phase('petite_course', c, this.q); if (w.vif) q.vers(this.phase('course', c), w.vif); a.vers(q, w.course); }
      if (w.arriere) a.vers(this.lire('recule', clips.recule.phase! - c), w.arriere);
      if (w.bas) a.vers(this.phase('marche_accroupi', c), w.bas);
      r.vers(a, w.bouge);
      // De côté, le bassin se tourne vers où vont les pieds ; le buste reste face à ce qu'il regarde.
      const k = this.angle.x * w.bouge;
      if (Math.abs(k) > 0.01) { this.tourner(r, 'pelvis', [0, 1, 0], k); for (const o of ['spine_01', 'spine_02', 'spine_03']) this.tourner(r, o, [0, 1, 0], -k / 3); }
    }
    if (w.leve > 0) {
      if (w.sens < 1) this.passage('releve', a);
      if (w.sens > 0) { this.passage('descend', this.b); if (w.sens < 1) a.vers(this.b, w.sens); else a.copier(this.b); }
      r.vers(a, w.leve);
    }
    if (w.assis) { const q = this.lire(this.assise, t / clips[this.assise].duree * (this.assise === 'assis' ? 1 : 0.8)); if (this.assise === 'tailleur') q.b[2] += clips.descend.recul ?? 0; r.vers(q, w.assis); }
    if (w.couche) r.vers(this.lire('couche', 1), w.couche);
    // Couché, on voit qu'il respire.
    if (this.sommeil > 0) { const s = 0.022 * this.sommeil * Math.sin(t * 1.5); this.tourner(r, 'spine_02', [1, 0, 0], -s); this.tourner(r, 'neck_01', [1, 0, 0], s); }
    if (w.saut) {
      this.bond('saut', p, a);
      if (this.lance) a.vers(this.bond('saut_course', p, this.b), this.lance);
      if (w.chute) a.vers(this.lire('chute', t / clips.chute.duree), w.chute);
      r.vers(a, w.saut);
    }
    if (w.plie) r.vers(this.lire('accroupi', 0), w.plie * 0.6);
    if (p.milieu === 'eau' || w.nage > 0.01) {
      this.lire('surplace', t / clips.surplace.duree, a); a.b[1] = 0.93;
      if (w.nage > 0.01) { const q = this.lire('brasse', c, this.q); if (w.crawl) q.vers(this.lire('crawl', c), w.crawl); q.b[1] = (FLOTTE * p.taille - 0.13 * haut / 1.73) * pied; a.vers(q, w.nage); }
      this.eau = vers(this.eau, p.milieu === 'eau' ? 1 : w.nage, 0.016, 7); r.vers(a, this.eau);
    } else this.eau = 0;
    if (w.vol) {
      this.lire('flotte', t / clips.flotte.duree, a); a.b[1] = 1.03 + (a.b[1] - 1.3) * 0.5;
      if (w.file) { this.lire('file', t / clips.file.duree); this.b.b[1] = 1.05; a.vers(this.b, w.file); }
      if (w.file) this.tourner(a, 'pelvis', [1, 0, 0], -this.vert * w.file);
      r.vers(a, w.vol);
    }
    this.pencher(r, this.tangage.x * (1 - w.leve), this.roulis.x);
    // --- Ce que font les bras, par-dessus ---
    const debout = (1 - w.bouge) * (p.milieu === 'sol' ? 1 : 0);
    if (w.garde) { this.lire('garde', 0.5 + 0.5 * Math.sin(t * 1.7)); this.b.vers(this.lire('poing', 0, this.q), 1, this.doigts); if (debout) r.vers(this.b, w.garde * debout); if (debout < 1) r.vers(this.b, w.garde, this.buste); }
    if (w.main) { this.lire('pouvoir_debut', this.tMain / clips.pouvoir_debut.duree, a); a.vers(this.lire('pouvoir', t / clips.pouvoir.duree), doux((this.tMain - 0.35) / 0.4)); r.vers(a, w.main, this.buste); }
    if (w.porte) {
      this.lire('poing', 0); r.vers(this.b, w.porte, this.doigtsD);
      // À la première personne, il tient ce qu'il porte plus haut : on le voit.
      if (this.premiere) { const k = w.porte * (1 - w.nage) * (p.action ? 0 : 1); this.lire('poing', 1); r.vers(this.b, k, this.brasD); this.tourner(r, 'upperarm_r', [0, 1, 0], 0.42 * k); }
    }
    if (p.action) {
      const { nom, t: f } = p.action;
      const plein = nom === 'frapper' || nom === 'lancer' ? debout : 1;
      const k = doux(Math.min(f / (nom === 'frapper' ? 0.24 : 0.2), (1 - f) / 0.32));
      this.lire(nom === 'frapper' ? this.poing : nom === 'lancer' ? 'lance' : 'ramasse', f);
      if (nom === 'frapper') this.b.vers(this.lire('poing', 0, this.q), 1, this.doigts);
      if (w.porte) this.b.vers(this.lire('poing', 0, this.q), w.porte, this.doigtsD);
      r.vers(this.b, k * plein);
      if (plein < 1) r.vers(this.b, k, this.buste);
    }
    // Le visage va vers ce que l'on regarde, autant que le dos et le cou le permettent.
    const libre = (1 - this.sommeil) * (1 - w.leve * 0.7) * (p.action && (p.action.nom === 'ramasser' || p.action.nom === 'poser') ? 0.15 : 1) * (1 - 0.8 * Math.max(w.nage, w.vol * w.file));
    const dt = borne(t - this.tVu, 0, 0.1); this.tVu = t;
    // Vu de dehors, la caméra plonge toujours un peu : il ne baisse pas la tête pour autant, il se tient droit.
    const hausse = this.premiere ? regard.leve : Math.sign(regard.leve) * Math.max(0, Math.abs(regard.leve) - 0.4);
    const [l, h] = [this.tete[0].aller(borne(ecart(p.cap, regard.lacet), -1.2, 1.2) * libre, dt, 9), this.tete[1].aller(borne(hausse, -0.6, 0.7) * libre, dt, 9)];
    if (Math.abs(l) + Math.abs(h) > 0.005) this.viser(r, l, h);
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
