import { ecart, FLOTTE, type Prise } from '../marcheur/prise';
import { doux } from './pliage';
import type { Corps, Mouvements, Pose } from './squelette';

/**
 * Du corps que l'on mène à sa pose : des mouvements enregistrés sur des personnes, choisis selon ce qu'il fait et mêlés sans saut.
 * Aucune pose n'est écrite à la main ; aucun affichage ici.
 */
/** Ce que l'on fait pour le plaisir ou pour parler aux autres. Bouger y met fin. */
export type Libre = 'salue' | 'applaudit' | 'danse' | 'bras_croises' | 'refuse' | 'perplexe';
/** Manière de s'asseoir ou de s'agenouiller. */
export type Assise = 'assis' | 'tailleur' | 'prie';
const NOMS = ['bouge', 'course', 'arriere', 'gauche', 'droite', 'bas', 'assis', 'couche', 'nage', 'crawl', 'vol', 'file', 'air', 'elan', 'chute', 'garde', 'main', 'porte', 'libre', 'tombe', 'choc', 'leve'] as const;
type Part = (typeof NOMS)[number];
const vers = (a: number, b: number, dt: number, v: number) => { const x = a + (b - a) * (1 - Math.exp(-dt * v)); return Math.abs(x - b) < 1e-3 ? b : x; };
const borne = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** Dans « se relever » : couché à 0, assis à ce point, debout à 1. */
const ASSIS = 0.42;

export class Gestes {
  part = Object.fromEntries(NOMS.map((n) => [n, 0])) as Record<Part, number>;
  /** Sommeil : 0 éveillé, 1 couché. */
  sommeil = 0;
  premiere = false;
  assise: Assise = 'assis';
  libre: Libre | null = null;
  private dernier: Libre = 'salue';
  private tLibre = 0;
  private genou = 0;
  /** Où il en est entre couché (0) et debout (1). */
  private leve = 1;
  private tombe = 0;
  /** Tombé, il s'abandonne : ses membres se posent. */
  private repose = 0;
  private dortait = false;
  private decale = 0;
  private tAir = 9; private tSol = 9; private fort = 0; private enAir = false;
  private tMain = 0;
  private poing: 'coup_d' | 'coup_g' = 'coup_g'; private avantAction: unknown = null;
  private vert = 0;
  private a: Pose; private b: Pose; private r: Pose;
  private readonly buste: Float32Array; private readonly brasD: Float32Array; private readonly doigtsD: Float32Array;
  /** `femme` : une autre démarche, relevée sur une autre personne. */
  constructor(private mv: Mouvements, private corps: Corps, private femme = false) {
    this.a = mv.pose(); this.b = mv.pose(); this.r = mv.pose();
    this.buste = mv.branche('spine_02'); this.brasD = mv.branche('upperarm_r');
    this.doigtsD = mv.branche('thumb_01_r', 'index_01_r', 'middle_01_r', 'ring_01_r', 'pinky_01_r');
  }
  /** Le même geste, dans un autre corps. */
  vetir(c: Corps, femme: boolean): void { this.corps = c; this.femme = femme; }
  faire(l: Libre | null): void { this.libre = l; this.tLibre = 0; if (l) this.dernier = l; }

  avancer(dt: number, p: Prise, o: { dort: boolean; main: boolean; porte: boolean; haut: number }): void {
    const w = this.part;
    const sol = p.milieu === 'sol';
    const v = p.vitesse;
    /** Vitesse en hauteurs de bassin par seconde : un enfant et un géant ont la même allure à la même valeur. */
    const jambe = this.corps.bassin * (o.haut / this.corps.haut);
    const u = v / jambe;
    const angle = v > 0.05 ? ecart(p.cap, Math.atan2(-p.vz, p.vx)) : 0;
    const marche = sol && !o.dort;
    const [av, co] = [Math.cos(angle), Math.sin(angle)];
    const posture = o.dort ? 'debout' : p.posture;
    if (p.milieu !== 'sol' || v > 0.3 || o.dort || p.action || posture !== 'debout') this.libre = null;
    const but: Record<Part, number> = {
      bouge: marche ? borne(u / 0.45) : 0, course: borne((u - 1.9) / 2.1),
      arriere: borne((-av - 0.3) / 0.5), gauche: borne((co - 0.55) / 0.4), droite: borne((-co - 0.55) / 0.4),
      bas: marche && posture === 'accroupi' ? 1 : 0, assis: 0, couche: 0,
      nage: p.milieu === 'eau' ? borne(u / 0.5) : 0, crawl: borne((u - 1.2) / 0.4),
      vol: p.milieu === 'vol' ? 1 : 0, file: borne((v - 1) / 7), air: p.milieu === 'air' ? 1 : 0, elan: borne((u - 2) / 1.5), chute: p.milieu === 'air' ? borne((-p.vy - 8) / 4) : 0,
      garde: p.garde ? 1 : 0, main: o.main ? 1 : 0, porte: o.porte ? 1 : 0, libre: this.libre ? 1 : 0, tombe: 0, choc: 0, leve: 0,
    };
    if (p.milieu === 'eau' && !but.nage) but.nage = 0.001;
    // --- Couché, assis, debout : un seul chemin, celui de quelqu'un qui se relève, dans un sens ou dans l'autre ---
    if (o.dort) {
      if (!this.dortait) { this.tombe = this.leve < 0.6 ? 1 : 0; this.repose = 0; this.dortait = true; }
      this.tombe = Math.min(1, this.tombe + dt / this.mv.clips.tombe.duree);
      if (this.tombe >= 1) this.repose = Math.min(1, this.repose + dt / 1.8);
      if (this.leve < 1) this.leve = 0;
      this.sommeil = this.tombe;
    } else {
      if (this.dortait) { this.dortait = false; if (this.tombe > 0.4) { this.leve = 0; this.decale = 1; w.leve = 1; } }
      const vise = posture === 'couche' ? 0 : posture === 'assis' && this.assise !== 'prie' ? ASSIS : 1;
      const pas = (dt / this.mv.clips.releve.duree) * (vise > this.leve ? 1.15 : 0.9);
      this.leve = vise > this.leve ? Math.min(vise, this.leve + pas) : Math.max(vise, this.leve - pas);
      this.sommeil = borne(1 - this.leve / ASSIS) * (posture === 'couche' || this.decale ? 1 : 0);
      if (this.leve > 0.95) this.decale = 0;
      but.assis = posture === 'assis' && (this.assise === 'prie' ? this.genou > 0.7 : this.leve <= ASSIS + 0.02) ? 1 : 0;
      but.couche = posture === 'couche' && this.leve <= 0.02 ? 1 : 0;
    }
    but.tombe = o.dort && this.leve >= 0 ? 1 : 0;
    but.leve = !o.dort && this.leve < 0.94 ? 1 : 0;
    const agenouille = !o.dort && (posture === 'accroupi' || (posture === 'assis' && this.assise === 'prie'));
    this.genou = borne(this.genou + (agenouille ? dt : -dt * 1.6) / 1.1);
    // --- L'air et l'arrivée ---
    if (p.milieu === 'air' && !this.enAir) { this.enAir = true; this.tAir = p.vy > 0.5 ? 0 : 9; }
    if (p.milieu !== 'air' && this.enAir) { this.enAir = false; if (sol) { this.tSol = 0; this.fort = borne(p.amorti * 1.5, 0.25); } }
    this.tAir += dt; this.tSol += dt;
    but.choc = this.tSol < 0.75 ? this.fort * (1 - 0.75 * w.bouge) * (1 - doux((this.tSol - 0.35) / 0.4)) : 0;
    this.tMain = o.main ? this.tMain + dt : 0;
    this.tLibre += dt;
    if (this.libre && !this.mv.clips[this.libre].boucle && this.tLibre > this.mv.clips[this.libre].duree - 0.25) this.libre = null;
    if (p.action !== this.avantAction && p.action && !p.action.fait) { if (p.action.nom === 'frapper') this.poing = this.poing === 'coup_d' ? 'coup_g' : 'coup_d'; this.avantAction = p.action; }
    const vite: Partial<Record<Part, number>> = { air: 16, choc: 22, garde: 12, bouge: 9, tombe: this.decale ? 5 : 9, leve: 9, arriere: 8, gauche: 8, droite: 8, assis: 4, couche: 3, nage: 5, vol: 5 };
    for (const n of NOMS) w[n] = vers(w[n], but[n], dt, vite[n] ?? 6);
    this.vert = vers(this.vert, p.milieu === 'vol' && v + Math.abs(p.vy) > 0.5 ? Math.atan2(p.vy, Math.max(v, 1)) : 0, dt, 4);
    // Le pas avance de la distance parcourue : le pied posé ne glisse pas.
    const { clips } = this.mv;
    const L = (n: string) => Math.abs(clips[n].vitesse ?? 0.71) * clips[n].duree;
    const M = L(this.marche), C = this.foulee();
    let foulee = M + (C - M) * w.course;
    foulee += (L('recule') - foulee) * w.arriere; foulee += (L('gauche') - foulee) * Math.max(w.gauche, w.droite);
    foulee += (L('marche_accroupi') - foulee) * w.bas;
    p.cycle += (sol ? u / foulee : p.milieu === 'eau' ? 0.4 + 0.16 * u : 0) * dt;
  }
  private get marche(): string { return this.femme ? 'marche_f' : 'marche'; }
  private foulee(): number { const { clips: c } = this.mv; const L = (n: string) => c[n].vitesse! * c[n].duree; return this.femme ? (L('course_f') + L('petite_course')) / 2 : L('petite_course'); }

  private lire(n: string, f: number, r = this.b): Pose { return this.mv.lire(n, f, r); }
  private phase(n: string, f: number, r = this.b): Pose { return this.lire(n, f + (this.mv.clips[n].phase ?? 0), r); }

  pose(p: Prise, t: number, regard: { lacet: number; leve: number }, haut: number): Pose {
    const { part: w, r, a, mv } = this;
    const { clips } = mv;
    const c = p.cycle;
    const pied = 1 / (haut / this.corps.haut) / this.corps.bassin;
    // Debout : les pieds au repos, et le souffle de quelqu'un qui attend.
    this.lire('ramasse', 0, r); r.vers(this.lire('repos', t / clips.repos.duree), 0.45);
    if (w.libre) r.vers(this.lire(this.dernier, this.tLibre / clips[this.dernier].duree), doux(w.libre));
    if (this.genou > 0) { r.vers(this.lire('genou', 0.12 + 0.88 * doux(this.genou)), doux(this.genou * 4)); }
    if (w.bouge) {
      this.phase(this.marche, c, a);
      if (w.course) { const q = mv.pose(); this.phase('petite_course', c, q); if (this.femme) q.vers(this.phase('course_f', c), 0.5); a.vers(q, w.course); }
      if (w.arriere) a.vers(this.phase('recule', c), w.arriere);
      if (w.gauche) a.vers(this.phase('gauche', c), w.gauche);
      if (w.droite) a.vers(this.phase('droite', c), w.droite);
      if (w.bas) { a.vers(this.phase('marche_accroupi', c), w.bas); }
      r.vers(a, w.bouge);
      // Accroupi, il ne marche pas plié en deux : le dos se redresse.
      if (w.bas) this.tourner(r, 'spine_01', [1, 0, 0], -0.42 * w.bas * w.bouge);
    }
    if (w.leve > 0) {
      this.lire('releve', this.leve);
      if (this.decale) b2(this.b, -0.34 * (1 - doux((this.leve - 0.35) / 0.6)));
      r.vers(this.b, doux(w.leve));
    }
    if (w.assis) r.vers(this.lire(this.assise, t / clips[this.assise].duree * 0.8), doux(w.assis));
    if (w.couche) r.vers(this.lire('couche', t / clips.couche.duree * 0.6), doux(w.couche));
    if (w.choc) r.vers(this.lire('arrivee', 0.04 + this.tSol / clips.arrivee.duree), w.choc);
    if (w.air) {
      this.lire('en_air', t / clips.en_air.duree, a);
      const k = 1 - doux((this.tAir - 0.15) / 0.3);
      if (k > 0) a.vers(this.lire('saut', 0.1 + this.tAir / clips.saut.duree), k);
      if (w.elan) a.vers(this.lire('saut_course', t / clips.saut_course.duree), w.elan * (1 - w.chute));
      if (w.chute) a.vers(this.lire('chute', t / clips.chute.duree), w.chute);
      a.b[1] = Math.max(a.b[1], 0.95);
      r.vers(a, w.air);
    }
    if (p.milieu === 'eau' || w.nage > 0.01) {
      const k = p.milieu === 'eau' ? 1 : w.nage;
      this.lire('surplace', t / clips.surplace.duree, a); a.b[1] = 0.93;
      if (w.nage > 0.01) { const q = this.lire('brasse', c, mv.pose()); if (w.crawl) q.vers(this.lire('crawl', c), w.crawl); q.b[1] = (FLOTTE * p.taille - 0.13 * haut / 1.73) * pied; a.vers(q, w.nage); }
      this.eau = vers(this.eau, k, 0.016, 7); r.vers(a, this.eau);
    } else this.eau = 0;
    if (w.vol) {
      this.lire('flotte', t / clips.flotte.duree, a); a.b[1] = 1.03 + (a.b[1] - 1.3) * 0.5;
      if (w.file) { this.lire('file', t / clips.file.duree); this.b.b[1] = 1.05; a.vers(this.b, w.file); }
      if (w.file) this.tourner(a, 'pelvis', [1, 0, 0], -this.vert * w.file);
      r.vers(a, w.vol);
    }
    // --- Ce que font les bras, par-dessus ---
    const debout = (1 - w.bouge) * (p.milieu === 'sol' ? 1 : 0);
    if (w.garde) { this.lire('coup_d', 0); r.vers(this.b, w.garde * debout); if (debout < 1) r.vers(this.b, w.garde, this.buste); }
    if (w.main) { this.lire('pouvoir_debut', this.tMain / clips.pouvoir_debut.duree, a); a.vers(this.lire('pouvoir', t / clips.pouvoir.duree), borne((this.tMain - 0.55) / 0.2)); r.vers(a, doux(w.main), this.buste); }
    if (w.porte) {
      this.lire('coup_d', 0); r.vers(this.b, w.porte, this.doigtsD);
      // À la première personne, il tient ce qu'il porte plus haut : on le voit.
      if (this.premiere) { const k = w.porte * (1 - w.nage) * (p.action ? 0 : 1); this.lire('coup_d', 0.72); r.vers(this.b, k, this.brasD); this.tourner(r, 'upperarm_r', [0, 1, 0], 0.42 * k); }
    }
    if (p.action) {
      const { nom, t: f } = p.action;
      const plein = nom === 'frapper' || nom === 'lancer' ? debout : 1;
      const k = borne(Math.min(f / 0.12, (1 - f) / 0.25));
      if (nom === 'frapper') this.lire(this.poing, 0.1 + 0.62 * f);
      else if (nom === 'lancer') this.lire('lance', 0.05 + 0.6 * f);
      else this.lire('ramasse', nom === 'ramasser' ? 0.05 + 0.7 * f : f < 0.5 ? 0.05 + 0.7 * f : 0.05 + 0.7 * (1 - f));
      r.vers(this.b, doux(k) * plein);
      if (plein < 1) r.vers(this.b, doux(k), this.buste);
    }
    if (w.tombe) {
      this.lire('tombe', this.tombe, a);
      if (this.repose) { this.lire('couche', t / clips.couche.duree * 0.5); b2(this.b, -0.55); a.vers(this.b, doux(this.repose)); }
      r.vers(a, w.tombe);
    }
    // Le visage va vers ce que l'on regarde, autant que le dos et le cou le permettent.
    const libre = (1 - this.sommeil) * (1 - w.leve * 0.7) * (p.action && (p.action.nom === 'ramasser' || p.action.nom === 'poser') ? 0.15 : 1) * (1 - 0.8 * Math.max(w.nage, w.vol * w.file)) * (1 - w.tombe);
    if (libre > 0.01) this.viser(r, borne(ecart(p.cap, regard.lacet), -1.25, 1.25) * libre, borne(regard.leve, -0.7, 0.8) * libre);
    return r;
  }
  private eau = 0;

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
const b2 = (p: Pose, d: number): void => { p.b[2] += d; };
/** Les yeux clignent, sans rythme. */
export const clin = (t: number): number => { const f = (t * 0.27 + Math.sin(t * 0.13) * 0.4) % 1; return f > 0.965 ? Math.abs(f - 0.9825) / 0.0175 : 1; };
