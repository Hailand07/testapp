import * as THREE from 'three';
import { EN_JOUE, ecart, type Prise } from '../marcheur/prise';
import { balle, gerbe, vitesse } from '../marcheur/tir';
import type { Tirs } from '../marcheur/tirs';
import type { NomDessin } from './arsenal';
import { EnMain } from './enmain';
import type { Presse } from './feuille';
import type { Fracas } from './fracas';
import type { Gestes } from './gestes';
import { TENUES } from './maintien';
import { dureeRecharge, type Courte } from './maniement';
import { doux, type P3 } from './pliage';
import type { Son } from './son';

/**
 * Celui qui porte une arme de l'atelier (VISION §7 quinquies) : la sortir, la ranger, épauler, viser, tirer, recharger, encaisser le recul.
 * Il ne lit ni clavier ni doigt : on lui dit `epaule` et `detente`.
 */
/** Combien de temps pour la sortir et la ranger (s). */
const SORTIR = { longue: 1.15, courte: 0.55 }, RANGER = { longue: 0.85, courte: 0.5 }, RECHARGER = 2.6, DEGAGER = 0.9;
/** Après avoir visé ou tiré, il reste prêt un moment, l'arme courte à deux mains ; puis son bras retombe (s). */
const ALERTE = 3.5;
const aller = (a: number, b: number, dt: number, v: number) => { const x = a + (b - a) * (1 - Math.exp(-dt * v)); return Math.abs(x - b) < 1e-3 ? b : x; };
/** Les bras qui tiennent une arme courte : un ressort amorti, qui part vite, se pose sans rebond et peut changer d'avis en route sans à-coup. Sa raideur (1/s) : en joue pour tirer ou viser ; par les yeux ou couché ; retour ; à deux mains. */
const BRAS = { tirer: 20, lever: 13, baisser: 8, garde: 10 };
interface Ressort { x: number; v: number }
const tendre = (r: Ressort, but: number, w: number, dt: number): number => { const e = r.x - but, c = (r.v + w * e) * dt, k = Math.exp(-w * dt); r.x = but + (e + c) * k; r.v = (r.v - w * c) * k; if (Math.abs(r.x - but) < 1e-3 && Math.abs(r.v) < 0.02) { r.x = but; r.v = 0; } return Math.min(1, Math.max(0, r.x)); };
/** Avance d'un pas régulier vers 0 ou 1, en tant de secondes. */
const rampe = (x: number, oui: boolean, dt: number, T: number): number => Math.min(1, Math.max(0, x + (oui ? dt : -dt) / T));
export interface Lieu { toile: THREE.Object3D; presse?: Presse; prise: Prise; gestes: Gestes; tirs: Tirs; fracas: Fracas; son: Son; porte: () => number; /** Par où part la balle pour toucher ce que voit l'œil. */ viser: () => { angle: number; cap: number; v: number }; /** Le regard monte d'autant. */ secouer: (leve: number, lacet: number) => void; dire: (phrase: string) => void }

export class Porteur {
  arme: EnMain | null = null;
  /** Ce que l'on veut avoir en main ; `null` : les mains libres. */
  voulue: NomDessin | null = null;
  /** Il veut viser ; son doigt est sur la détente. */
  epaule = false; detente = false; private demande = false;
  /** L'œil peut passer dans la lunette. */ grossit = true;
  sortie = 0; joue = 0; mire = 0; private ensuite = false; private secousse = 0; private choc = 0; private yeux = 0; private recul = 0; private garde = 0; private releve = 0; private bras: Ressort = { x: 0, v: 0 }; private deux: Ressort = { x: 0, v: 0 }; private alerte = 0; private degage = -1; private n = 0; /** Depuis combien de temps le dernier coup est parti (s). */ private depuis = -1;
  constructor(private l: Lieu) {}
  /** Elle est dans ses mains, et répond. */
  get enMain(): boolean { return !!this.arme && this.voulue === this.arme.n; }
  /** Elle occupe ses mains ; sinon elle pend dans son dos ou à sa hanche. */
  get occupe(): boolean { return !!this.arme && (this.sortie > 0 || !!this.voulue); }
  get recharge(): number { return this.arme?.recharge ?? -1; }
  /** Il regarde dans la lunette (0 à 1). */
  get lunette(): number { return this.grossit && this.arme?.n === 'precision' && this.epaule && this.recharge < 0 ? doux((this.mire - 0.8) / 0.2) : 0; }
  prendre(n: NomDessin | null): void { this.voulue = n; this.epaule = this.detente = this.demande = false; }
  appuyer(): void { this.detente = this.demande = true; }
  relacher(): void { this.detente = false; }
  recharger(): void {
    const a = this.arme; if (!a || a.recharge >= 0 || this.degage >= 0) return; if (this.sortie < 1) { this.ensuite = !!this.enMain; return; }
    if (a.M.coincee) { this.degage = 0; return; }
    // Demandé pendant que le coup finit : il recharge juste après.
    if (a.M.restent < a.M.tir.coups) { if (a.phase < 0) a.commencer(); else this.ensuite = true; }
  }
  private get cote(): 'longue' | 'courte' { return TENUES[this.arme!.n].longue ? 'longue' : 'courte'; }

  /** Avant que le corps ne prenne sa pose. `regard` : où il regarde ; `yeux` : on voit par ses yeux ; `court` : il veut courir. */
  avant(dt: number, regard: { lacet: number; leve: number }, yeux: boolean, court: boolean): void {
    const { prise: p, gestes: g } = this.l, libre = p.milieu !== 'eau' && p.milieu !== 'vol' && (p.posture === 'debout' || p.posture === 'accroupi' || p.posture === 'ventre');
    // Changer d'arme : on range la première, puis on sort l'autre.
    if (this.arme && (!this.enMain || !libre)) { this.arme.recharge = -1; this.sortie = Math.max(0, this.sortie - dt / RANGER[this.cote]); if (!this.sortie && this.voulue && !this.enMain) { this.arme.jeter(); this.arme = null; } }
    else if (!this.arme && this.voulue && libre) { this.arme = new EnMain(this.l.toile, this.voulue, undefined, this.l.presse); this.sortie = 0; }
    else if (this.arme) this.sortie = Math.min(1, this.sortie + dt / SORTIR[this.cote]);
    const a = this.arme; if (!a) { g.arme = null; if (p.vise?.quoi === 'feu') p.vise = null; this.joue = this.mire = this.releve = 0; this.bras = { x: 0, v: 0 }; this.deux = { x: 0, v: 0 }; return; }
    if (!this.occupe) { if (p.vise?.quoi === 'feu') p.vise = null; this.epaule = this.detente = false; }
    // Un appui pendant qu'il dégaine une arme courte compte : le coup part dès qu'elle est en ligne.
    const courte = this.cote === 'courte', sortie = this.sortie >= (courte ? 0.6 : 1); if (!sortie && !(courte && this.enMain)) this.demande = false;
    // Courir baisse l'arme ; tirer la relève.
    if (court && !this.detente && p.posture === 'debout') this.epaule = false;
    const occupe = a.recharge >= 0 || this.sortie < 1, vise = this.epaule && this.sortie >= (courte ? 0.6 : 0.8), tire = sortie && (this.detente || this.demande);
    if (vise || tire) { if (!p.vise) p.vise = { quoi: 'feu', pret: 1, lache: false }; } else if (p.vise?.quoi === 'feu') { p.vise = null; if (!court) p.joue = EN_JOUE; }
    if (tire) p.joue = EN_JOUE;
    this.yeux = aller(this.yeux, yeux ? 1 : 0, dt, 12);
    const enJoue = vise || tire || p.joue > 0, pose = p.posture === 'ventre' && p.vitesse < 0.12, haute = yeux && !(court && p.vitesse > 2.5);
    const monte = this.sortie >= (courte ? 0.6 : 0.75) && (enJoue || pose || haute);
    this.joue = courte ? tendre(this.bras, monte ? 1 : 0, !monte ? BRAS.baisser : enJoue ? BRAS.tirer : BRAS.lever, dt) : aller(this.joue, monte ? 1 : 0, dt, enJoue ? 15 : 8);
    if (enJoue || a.recharge >= 0 || this.sortie < 1 || p.posture !== 'debout') this.alerte = ALERTE; else this.alerte -= dt * (p.vitesse > 0.3 ? 1.6 : 1);
    const pret = this.alerte > 0 && !(court && p.vitesse > 2); if (courte) this.garde = tendre(this.deux, pret ? 1 : 0, BRAS.garde, dt); else { this.releve = rampe(this.releve, pret, dt, 0.55); this.garde = doux(this.releve); }
    // De derrière, l'arme est toujours bien épaulée ; par ses yeux, viser l'amène devant l'œil.
    this.mire = aller(this.mire, a.recharge >= 0 ? 0 : vise ? 1 : 0, dt, 13);
    // --- Le coup ---
    if ((this.demande || (this.detente && a.M.tir.rafale)) && !occupe && this.degage < 0 && a.prete && this.joue > 0.93) this.tirer(yeux);
    else if (this.demande && a.M.coincee && this.degage < 0) { this.demande = false; this.l.dire('Enrayée. Recharge pour la dégager.'); }
    if (this.degage >= 0 && (this.degage += dt / DEGAGER) >= 1) { this.degage = -1; a.M.coincee = false; a.phase = -1; }
    if (this.ensuite && (a.phase < 0 || this.sortie < 1)) { this.ensuite = false; this.recharger(); }
    if (a.recharge >= 0) { const f = a.recharge; const pleine = this.cote === 'courte' ? 0.66 : 0.55; a.recharge += dt / (this.cote === 'courte' ? dureeRecharge(a.n as Courte, a.aVide, a.manquaient) : RECHARGER); if (f < pleine && a.recharge >= pleine) a.M.recharger(); if (a.recharge >= 1) a.recharge = -1; }
    if (this.depuis >= 0 && (this.depuis += dt) > 0.6) this.depuis = -1;
    this.secousse *= Math.exp(-dt * (a.M.tir.rafale ? 17 : this.cote === 'courte' ? 7 : 10)); this.choc = aller(this.choc, this.secousse, dt, 45);
    // Le canon monte d'un coup, puis il le ramène presque où il était.
    if (this.recul > 1e-4) { const r = this.recul * (1 - Math.exp(-dt * 7)); this.recul -= r; this.l.secouer(-0.7 * r, 0); }
    g.longue = this.cote === 'longue';
    g.arme = { n: a.n, sortie: this.sortie, joue: this.joue, mire: Math.max(this.mire, 1 - this.yeux), secousse: this.choc, phase: a.phase, recharge: a.recharge >= 0 ? a.recharge : -1, lacet: Math.max(-1, Math.min(1, ecart(p.cap, regard.lacet))), leve: Math.max(-1.1, Math.min(1.1, regard.leve)), yeux: this.yeux, garde: this.garde, tir: this.depuis, vide: a.aVide, manque: a.manquaient };
  }
  private tirer(yeux: boolean): void {
    const a = this.arme!, { prise: p, tirs, fracas, son, porte, viser, secouer, dire } = this.l, v = a.M.verdict(), c = a.tirer(); this.demande = false;
    if (!c.part) { this.detente = false; if (a.M.restent <= 0) this.recharger(); else if (c.dit) dire(c.dit); return; }
    if (c.dit) dire(c.dit);
    this.depuis = 0; const t = a.M.tir, { angle, cap, v: vite } = viser(), de = a.bouche;
    // On tire large en marchant, sans viser, ou avec un canon fatigué ; serré à plat ventre.
    const e = t.ecart * v.ecart * (yeux && this.mire < 0.7 ? 3 : 1) * (1 + 0.8 * Math.min(1.5, p.vitesse)) * (p.posture === 'ventre' ? 0.5 : p.posture === 'accroupi' ? 0.75 : 1);
    for (const g of gerbe({ ...t, ecart: e }, angle, cap, ++this.n)) tirs.partir(balle(t), [de.x, de.y, de.z], [g[0] * vite, g[1] * vite, g[2] * vite]);
    const d: P3 = [Math.cos(cap) * Math.cos(angle), Math.sin(angle), -Math.sin(cap) * Math.cos(angle)]; fracas.coup([de.x, de.y, de.z], d, (yeux ? 0.3 : 0.7) * Math.cbrt(t.energie / 500)); son.coup(t.energie, porte());
    const r = ((t.masse * vitesse(t)) / (70 * p.taille ** 3 + 3.5)) * v.recul, monte = Math.min(0.075, 0.11 * r + 0.004) * (p.posture === 'ventre' ? 0.45 : p.posture === 'accroupi' ? 0.75 : 1);
    this.secousse = Math.min(1, this.secousse + (t.rafale ? 0.4 : 0.55) + 1.2 * r); this.recul += monte; secouer(monte, 0.35 * monte * Math.sin(this.n * 2.7));
    p.vx -= d[0] * r; p.vz -= d[2] * r;
  }
  /** Après : l'arme se pose dans ses mains. */
  apres(dt: number, sol: number): void {
    const { prise: p, gestes: g } = this.l, a = this.arme; if (!a) return;
    a.placer(g.maintien, new THREE.Vector3(p.x, p.y, p.z), p.cap, sol); a.avancer(dt, sol);
  }
  /** L'œil derrière la mire, dans le monde. */
  get oeil(): THREE.Vector3 { const p = this.l.prise; return this.l.gestes.maintien.oeil.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), p.cap).add(new THREE.Vector3(p.x, p.y, p.z)); }
}
