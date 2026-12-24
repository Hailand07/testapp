import * as THREE from 'three';
import { Prise, type Commandes, type Lieu } from '../marcheur/prise';
import { cible } from './armes';
import { Choses, type Endroit } from './choses';
import { arbre } from './decor';
import { Feuille, U } from './feuille';
import { clin, Gestes } from './gestes';
import { ADULTE, personne, PERSONNES, type Etre, type Personne } from './marcheurs';
import { Mene, vers } from './mene';
import { doux, nuance, Pliage, type P3 } from './pliage';
import type { Humanite } from './squelette';

/**
 * Le terrain d'essai : on y prend le corps en main avant de le faire entrer dans le monde.
 */
const $ = (id: string) => document.getElementById(id)!;
const h = (i: number): number => { const s = Math.sin(i * 78.233 + 1.3) * 43758.5453; return s - Math.floor(s); };
type Lumiere = 'jour' | 'nuit' | 'axiome';

const TEMOINS: { x: number; z: number; qui: Personne }[] = [
  { x: 4.6, z: 3.4, qui: 'homme3' },
  { x: 5.6, z: 2.1, qui: 'femme2' },
];

// --- Le relief ---
const EAU = -0.12, LAC = { x: 11, z: -8, r: 7.5 };
const relief = (x: number, z: number): number => {
  const d = Math.hypot(x - LAC.x, (z - LAC.z) * 0.85) / LAC.r;
  const creux = d < 1 ? -3 * doux((1 - d) * 1.35) : 0;
  const colline = 4.2 * doux(1 - Math.hypot(x + 17, z - 9) / 13) + 2.6 * doux(1 - Math.hypot(x - 14, z - 20) / 11);
  return creux + colline;
};
/** Des pierres taillées par le temps, où sauter : x, z, demi-largeurs, hauteur. */
const PIERRES_PLATES: [number, number, number, number, number][] = [[3.6, -3.4, 0.9, 0.8, 0.3], [5.2, -2.6, 0.8, 0.9, 0.68], [6.9, -2.3, 0.9, 0.8, 1.05], [-4, -6, 1.6, 1.1, 1.7]];
const ARBRE = { x: 1.6, z: -5.2, r: 0.28 };
/** Une cible de paille, à dix pas. */
const CIBLE = { x: 10.5, z: 1.2, r: 0.6 };
const M = 2, N = 44;
const coin = (i: number, j: number): P3 => {
  const bord = Math.abs(i) === N || Math.abs(j) === N ? 0 : 1;
  const [x, z] = [(i + bord * (h(i * 91 + j * 7) - 0.5) * 0.55) * M, (j + bord * (h(i * 17 + j * 53) - 0.5) * 0.55) * M];
  return [x, relief(x, z), z];
};
const cases = new Map<number, [P3, P3, P3][]>();
const cle = (i: number, j: number) => (i + N) * 1000 + j + N;
for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
  const [a, b, c, d] = [coin(i, j), coin(i, j + 1), coin(i + 1, j), coin(i + 1, j + 1)];
  cases.set(cle(i, j), [[a, b, c], [c, b, d]]);
}
/** La hauteur exacte de la facette sous un point : les pieds se posent sur ce que l'on voit. */
function facette(x: number, z: number): number {
  const [i0, j0] = [Math.floor(x / M), Math.floor(z / M)];
  for (const di of [0, -1, 1]) for (const dj of [0, -1, 1]) for (const [a, b, c] of cases.get(cle(i0 + di, j0 + dj)) ?? []) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return a[1] * u + b[1] * v + c[1] * (1 - u - v);
  }
  return 0;
}
const LIMITE = M * N - 14;
const lieu: Lieu = {
  g: 9.81,
  sol: (x, z) => {
    if (Math.hypot(x - ARBRE.x, z - ARBRE.z) < ARBRE.r + 0.18 || Math.hypot(x - CIBLE.x - 0.15, z - CIBLE.z) < 0.45 || Math.hypot(x, z) > LIMITE) return 1e3;
    let y = facette(x, z);
    for (const [px, pz, a, b, H] of PIERRES_PLATES) if (Math.abs(x - px) < a + 0.08 && Math.abs(z - pz) < b + 0.08) y = Math.max(y, H);
    return y;
  },
  eau: (x, z) => (Math.hypot(x - LAC.x, (z - LAC.z) * 0.85) < LAC.r * 1.2 && facette(x, z) < EAU ? EAU : null),
};

class Tas extends Pliage {
  triangle(a: P3, b: P3, c: P3, k: number): void { const i = this.points.length; this.points.push(a, b, c); this.tri(i, i + 1, i + 2, k); }
}
function pierre(r: number, graine: number): Pliage {
  const p = new Pliage();
  const g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => [g.getX(i + k), g.getY(i + k) * 0.75, g.getZ(i + k)]), nuance(0x918b80, 0.85 + 0.3 * h(i + graine)));
  return p;
}

interface Temoin { f: Feuille; e: Etre; p: Prise; g: Gestes; x: number; z: number; cap: number; allure: number; salut: number; peur: number; veille: number; vu: number; detour: number; i: number }

export class Essai extends Mene {
  readonly choses: Choses;
  protected readonly lieu = lieu;
  private paille: Feuille;
  private tremble = 0;
  private temoins: Temoin[];
  private feuillage: Feuille;
  private secousse = 0;
  private eau: Feuille;
  private surface: Pliage;

  constructor(scene: THREE.Scene, humanite: Humanite, private camera: THREE.PerspectiveCamera, toile: HTMLCanvasElement, private o: { rang: () => void; lumiere: (l: Lumiere) => void; nuit: { value: number } }) {
    super(humanite, toile);
    const sol = new Tas();
    for (const [k, T] of cases) T.forEach(([a, b, c], q) => {
      const y = (a[1] + b[1] + c[1]) / 3;
      const e = Math.hypot((a[0] + b[0] + c[0]) / 3 - LAC.x, (a[2] + b[2] + c[2]) / 3 - LAC.z) / LAC.r;
      sol.triangle(a, b, c, y < EAU ? 0x8a6d4b : e < 1.35 ? 0x8f9a52 : [0xb9a266, 0xaea35c, 0xa29f58, 0xc0a56c][Math.floor(h(k + q * 0.37) * 4)]);
    });
    for (let q = 0; q < 900; q++) {
      const [x, z] = [(h(q + 900) - 0.5) * 90, (h(q + 1900) - 0.5) * 90];
      const y = facette(x, z);
      if (y < -0.02) continue;
      const bord = Math.hypot(x - LAC.x, z - LAC.z) < LAC.r * 1.35 ? 1.8 : 1;
      for (let b = 0; b < 3; b++) {
        const a = h(q * 9 + b) * 6.28, H = (0.1 + 0.18 * h(q * 5 + b)) * bord;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        sol.triangle([x + c * 0.03 - s * 0.014, y, z + s * 0.03 + c * 0.014], [x + c * 0.03 + s * 0.014, y, z + s * 0.03 - c * 0.014], [x + c * 0.09, y + H, z + s * 0.09], [0x8c9450, 0xa09a52, 0x7f8c4b][b]);
      }
    }
    new Feuille(sol, null, { sol: 1, ou: this.groupe });
    const blocs = new Pliage();
    PIERRES_PLATES.forEach(([x, z, a, b, H], q) => {
      const tour = (k: number, y: number): P3[] => Array.from({ length: 8 }, (_, i) => { const [u, v] = [[1, 1], [0, 1.02], [-1, 1], [-1.03, 0], [-1, -1], [0, -1.03], [1, -1], [1.02, 0]][i]; const w = 1 + (h(q * 31 + i + y) - 0.5) * 0.08; return [x + u * a * k * w, y, z + v * b * k * w]; });
      blocs.tendre([tour(1.1, -0.1), tour(1.04, H * 0.6), tour(1, H)], (i, k) => nuance(0x9a9184, 0.86 + 0.24 * h(q * 13 + i * 3 + k)));
    });
    new Feuille(blocs, null, { ou: this.groupe });
    const pousse = arbre(4.6, true, (() => { let g = 11; return () => ((g = (g * 16807) % 2147483647) - 1) / 2147483646; })(), 0.05);
    this.feuillage = new Feuille(pousse, null, { ou: this.groupe });
    this.feuillage.groupe.position.set(ARBRE.x, 0, ARBRE.z);

    this.surface = new Pliage();
    const R = 17.5;
    const n = 22;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) this.surface.point([LAC.x + ((i + (h(i * 7 + j) - 0.5) * 0.5) / n - 0.5) * R * 1.15, EAU, LAC.z + ((j + (h(i + j * 13) - 0.5) * 0.5) / n - 0.5) * R * 1.35]);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1];
      if (![a, b, c, d].some((q) => { const [x, , z] = this.surface.points[q]; return Math.hypot(x - LAC.x, (z - LAC.z) * 0.85) < LAC.r * 1.2; })) continue;
      const k = [0x4f8294, 0x5b8f9e, 0x46788b][(i + j * 2) % 3];
      this.surface.tri(a, b, c, k); this.surface.tri(c, b, d, k);
    }
    this.eau = new Feuille(this.surface, null, { sol: 1, ou: this.groupe, alpha: 0.6 });
    this.eau.groupe.traverse((m) => { m.renderOrder = 4; });

    const pose = (x: number, z: number, y = 0.05): P3 => [x, lieu.sol(x, z) + y, z];
    this.choses = new Choses(this.groupe, Array.from({ length: 9 }, (_, q) => {
      const r = 0.055 + 0.035 * h(q + 70), a = q * 2.1, d = 0.6 + q * 0.32;
      return { plis: pierre(r, q), r, p: pose(1.4 + Math.cos(a) * d, Math.sin(a) * d, r * 0.75), souleve: h(q + 40) };
    }), { couteau: pose(1.2, 1.5), lance: pose(2.6, 1.9), arc: pose(0.2, 2.4) });
    this.choses.eclate = (x, y, z, e) => this.eclater(x, y, z, e);
    this.paille = new Feuille(cible(CIBLE.r), null, { ou: this.groupe });
    this.paille.groupe.position.set(CIBLE.x, facette(CIBLE.x, CIBLE.z), CIBLE.z); this.paille.bas.value = facette(CIBLE.x, CIBLE.z);
    this.temoins = TEMOINS.map((w, i) => {
      const e = personne(humanite, w.qui), { haut, forme } = PERSONNES[w.qui];
      return { f: new Feuille(e.pliage, null, { ou: this.groupe }), e, p: new Prise('humain', haut / ADULTE), g: new Gestes(humanite.mv, e.corps, forme === 'femme'), x: w.x, z: w.z, cap: Math.PI, allure: 0, salut: 0, peur: 0, veille: 0, vu: 0, detour: 1, i };
    });
    scene.add(this.groupe);
    this.groupe.visible = false;
    this.ecouter();
    document.querySelectorAll<HTMLElement>('[data-lum]').forEach((b) => { b.onclick = () => { this.o.lumiere(b.dataset.lum as Lumiere); b.blur(); }; });
  }

  // --- Entrer, sortir ---
  entrer(apparence: number): void {
    this.actif = true; this.groupe.visible = true;
    this.vetir(apparence);
    this.ecrire();
  }
  sortir(): void { this.actif = false; this.groupe.visible = false; this.lacher(); if (document.pointerLockElement) document.exitPointerLock(); }
  lumiere(l: Lumiere): void { document.querySelectorAll<HTMLElement>('[data-lum]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lum === l))); }
  devenir(p: Personne): void {
    if (this.etat !== 'marcheur') return;
    super.devenir(p); this.temoins.forEach((w) => { w.vu = Math.max(w.vu, 2.5); });
  }
  protected autreApparence(): void { this.o.rang(); }

  // --- Ce que ce terrain décide ---
  protected fond(x: number, z: number): number { return facette(x, z); }
  protected get voisin(): boolean { return this.etat !== 'esprit' && this.temoins.some((w) => Math.hypot(w.x - this.prise.x, w.z - this.prise.z) < 7); }
  protected saluer(): void { for (const w of this.temoins) if (Math.hypot(w.x - this.prise.x, w.z - this.prise.z) < 14 && w.peur < 0.2) w.salut = 1.1 + 0.6 * w.i; }
  protected coupPorte(): void { for (const w of this.temoins) if (Math.hypot(w.x - this.prise.x, w.z - this.prise.z) < 5) w.peur = 1; }
  /** Le bruit fait reculer ceux qui le voient. */
  protected detonner(): void { for (const w of this.temoins) if (Math.hypot(w.x - this.prise.x, w.z - this.prise.z) < 40) w.peur = 1; }
  eclater(x: number, y: number, z: number, energie: number): void { super.eclater(x, y, z, energie); this.detonner(); this.tremble = this.secousse = 3; }
  protected dire(titre: string, phrase: string): void { $('e-titre').textContent = titre; $('e-phrase').textContent = phrase; }
  /** Un vent léger, qui passe en vagues. */
  protected vent(x: number, z: number): P3 { const v = 0.9 + 0.9 * Math.sin(this.t * 0.6 - x * 0.15) * Math.sin(this.t * 0.23 + z * 0.1); return [v * 0.8, 0, v * 0.6]; }
  protected cadrer(oeil: THREE.Vector3, devant: THREE.Vector3, fov: number, pres: number, dt: number): void {
    const C = this.camera;
    C.position.copy(oeil); C.lookAt(oeil.clone().add(devant));
    C.fov = vers(C.fov, fov, dt, 7); C.near = 0.05; C.updateProjectionMatrix();
    U.pres.value = pres;
  }
  protected bouger(dt: number, c: Commandes): void {
    const v = (c.courir ? 22 : 6) * dt;
    const d = this.devant();
    this.esprit.addScaledVector(d, c.avant * v).add(new THREE.Vector3(Math.sin(c.lacet) * c.droite * v, ((c.sauter ? 1 : 0) - (c.descendre ? 1 : 0)) * v * 0.7, Math.cos(c.lacet) * c.droite * v));
    const r = Math.hypot(this.esprit.x, this.esprit.z) / LIMITE;
    if (r > 1) { this.esprit.x /= r; this.esprit.z /= r; }
    this.esprit.y = Math.max(Math.max(facette(this.esprit.x, this.esprit.z), lieu.eau(this.esprit.x, this.esprit.z) ?? -9) + 0.3, Math.min(60, this.esprit.y));
  }
  protected vivre(dt: number): void {
    lieu.g = vers(lieu.g, this.legere ? 9.81 / 6 : 9.81, dt, 2.5);
    this.tremble = Math.max(0, this.tremble - dt * 1.8); this.paille.groupe.rotation.z = -0.05 * this.tremble * Math.sin(this.t * 22);
    for (const w of this.temoins) this.temoigner(w, dt);
    this.fracas.montrer(dt, [this.prise.x, this.prise.y, this.prise.z], [this.place.x, this.place.y, this.place.z], this.tirs.la, { jour: 1 - U.nuit.value, axiome: U.axiome.value, finesse: devicePixelRatio > 1.5 ? 1.5 : 1 });
    this.secousse = Math.max(0, this.secousse - dt * 1.4);
    this.feuillage.groupe.rotation.z = 0.02 * this.secousse * Math.sin(this.t * 26);
    this.surface.points.forEach((q, i) => { q[1] = EAU + 0.028 * Math.sin(this.t * 1.5 + i * 2.1) + 0.014 * Math.sin(this.t * 0.9 + i * 5.7); });
    this.eau.maj(this.surface, 0, 0);
  }

  /** Ce que rencontre un point : la cible, l'arbre, une personne, la roche, la terre. */
  protected readonly endroit: Endroit = {
    get g() { return lieu.g; }, sol: lieu.sol, eau: lieu.eau,
    touche: (x, y, z) => {
      if (Math.abs(x - CIBLE.x) < 0.15 && Math.hypot(y - facette(CIBLE.x, CIBLE.z) - 1.15, z - CIBLE.z) < CIBLE.r) return 'paille';
      if (y < 3.2 && Math.hypot(x - ARBRE.x, z - ARBRE.z) < ARBRE.r * (1 - 0.1 * y)) return 'bois';
      for (const w of this.temoins) if (Math.hypot(x - w.x, z - w.z) < 0.24 && y > facette(w.x, w.z) && y < facette(w.x, w.z) + w.e.haut) return 'corps';
      for (const [px, pz, a, b, H] of PIERRES_PLATES) if (y < H && Math.abs(x - px) < a && Math.abs(z - pz) < b) return 'pierre';
      return y < facette(x, z) || Math.hypot(x, z) > LIMITE ? 'terre' : null;
    },
    heurte: (x, _y, z, m, energie) => {
      const k = Math.min(3, 0.4 + energie / 50);
      if (m === 'bois') this.secousse = Math.max(this.secousse, k);
      if (m === 'paille') this.tremble = Math.max(this.tremble, k);
      for (const w of this.temoins) if (Math.hypot(w.x - x, w.z - z) < (m === 'corps' ? 5 : 1.5)) w.peur = 1;
    },
  };
  /** Un témoin ne connaît que ce qu'il voit : un être étrange l'inquiète, un corps qui s'effondre le fige, puis il s'approche et veille. */
  private temoigner(w: Temoin, dt: number): void {
    const p = this.prise;
    const dort = this.gestes.sommeil > 0.5 && this.etat === 'esprit';
    // Tombé sur le dos, son corps est derrière la place où il se tenait ; on vient à son côté, pas dans ses jambes.
    const [ux, uz] = [Math.cos(p.cap), -Math.sin(p.cap)];
    const [dx, dz] = [p.x - (dort ? ux * 0.9 : 0) - w.x, p.z - (dort ? uz * 0.9 : 0) - w.z];
    const d = Math.hypot(dx, dz);
    const cote = (dx * -uz + dz * ux > 0 ? -1 : 1) * (0.95 + 0.15 * w.i), long = w.i * 0.75;
    const [bx, bz] = [dx - uz * cote - ux * long, dz + ux * cote - uz * long];
    const reste = Math.hypot(bx, bz);
    const etrange = this.etat !== 'humain' && !dort && (p.milieu === 'vol' || this.main > 0 || (lieu.eau(p.x, p.z) !== null && p.milieu === 'sol' && p.y > lieu.sol(p.x, p.z) + 0.3) || (d < 9 && this.mue < 0.9));
    if (d < 25 && etrange) { if (w.vu <= 0 && w.i) w.g.faire('perplexe'); w.vu = 3; }
    w.vu = Math.max(0, w.vu - dt); w.peur = Math.max(0, w.peur - dt * 0.35);
    w.veille = dort ? w.veille + dt : 0;
    const garde = this.etat === 'humain' ? 0.9 : 2.3;
    let v = 0;
    if (d < 25) {
      if (dort && w.veille > 1.6 + w.i * 1.3 && reste > 0.12) v = reste > 2 ? 1.4 : 0.8;
      else if (!dort && (w.peur > 0.25 ? d < 7 : w.vu > 0 ? d < 5 : d < garde)) v = w.peur > 0.25 ? -1.3 : -0.8;
    }
    w.allure = vers(w.allure, v, dt, 5);
    const vise = d >= 25 ? w.cap : dort && v > 0 ? Math.atan2(-bz, bx) : Math.atan2(-dz, dx);
    w.cap += Math.atan2(Math.sin(vise - w.cap), Math.cos(vise - w.cap)) * (1 - Math.exp(-dt * 4));
    // L'eau ou un rocher en travers : il longe l'obstacle, du côté qui s'écarte le moins.
    const libre = (a: number): boolean => {
      const s = Math.sign(w.allure), [nx, nz] = [w.x + Math.cos(a) * s * 0.35, w.z - Math.sin(a) * s * 0.35];
      return Math.abs(facette(nx, nz) - facette(w.x, w.z)) < 0.25 && lieu.sol(nx, nz) < facette(w.x, w.z) + 0.3 && lieu.eau(nx, nz) === null && Math.hypot(nx, nz) < 45;
    };
    if (Math.abs(w.allure) > 0.02) {
      const ecart = [0, 0.5, -0.5, 1, -1, 1.5, -1.5].map((a) => a * w.detour).find((a) => libre(w.cap + a));
      if (ecart === undefined) w.allure = 0;
      else { if (ecart) { w.detour = Math.sign(ecart); w.cap += ecart * Math.min(1, dt * 8); } const a = w.cap + ecart; w.x += Math.cos(a) * w.allure * dt; w.z -= Math.sin(a) * w.allure * dt; }
    }
    if (w.salut > 0 && (w.salut -= dt) <= 0) w.g.faire('salue');
    // Son corps suit les mêmes lois de mouvement que celui que l'on mène.
    const q = w.p;
    q.cap = w.cap; q.vx = Math.cos(w.cap) * w.allure; q.vz = -Math.sin(w.cap) * w.allure;
    q.garde = w.peur > 0.25; q.posture = dort && reste < 0.3 && !w.i && w.veille > 4 ? 'accroupi' : 'debout';
    w.g.avancer(dt, q, { dort: false, main: false, porte: null, haut: w.e.haut });
    const leve = Math.atan2(p.y + (dort ? 0.2 : 1.6) - facette(w.x, w.z) - 1.55, Math.max(0.6, d));
    const voit = d < 25 ? { lacet: Math.atan2(-dz, dx), leve } : { lacet: w.cap, leve: 0 };
    const y = facette(w.x, w.z);
    w.e.monde = this.autour(w.x, y, w.z, w.cap);
    w.f.maj(w.e.plier(w.g.pose(q, this.t + w.i * 9, voit, w.e.haut), this.t, { pouvoir: 0, sommeil: 0 }, clin(this.t + w.i * 7), true, w.g.oeil), this.t, 0);
    w.f.groupe.position.set(w.x, y, w.z); w.f.groupe.rotation.y = w.cap; w.f.bas.value = y;
  }
}
