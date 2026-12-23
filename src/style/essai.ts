import * as THREE from 'three';
import { FLOTTE, Prise, type Action, type Commandes, type Lieu, type Posture } from '../marcheur/prise';
import { allonge, depart, elan, FLECHE, hausse } from '../marcheur/objets';
import { cible } from './armes';
import { Choses, type Endroit } from './choses';
import { arbre } from './decor';
import { Feuille, U } from './feuille';
import { clin, Gestes, type Assise, type Libre } from './gestes';
import { ADULTE, APPARENCES, Etre, personne, PERSONNES, type Personne } from './marcheurs';
import { pictos, type Picto } from './pictos';
import { doux, nuance, Pliage, type P3 } from './pliage';
import type { Humanite } from './squelette';
import { portrait } from './portraits';
import type { Monde } from './tissu';

/**
 * Le terrain d'essai : on y prend le corps en main avant de le faire entrer dans le monde.
 * Trois états, jamais mélangés : le Marcheur (tout lui est permis), l'esprit (le regard part, le corps s'endort), l'humain (les lois s'appliquent à lui).
 */
const $ = (id: string) => document.getElementById(id)!;
const h = (i: number): number => { const s = Math.sin(i * 78.233 + 1.3) * 43758.5453; return s - Math.floor(s); };
const vers = (a: number, b: number, dt: number, v: number) => a + (b - a) * (1 - Math.exp(-dt * v));
type Lumiere = 'jour' | 'nuit' | 'axiome';
type Etat = 'marcheur' | 'esprit' | 'humain';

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

export class Essai {
  actif = false;
  readonly prise = new Prise('marcheur', 1);
  readonly gestes: Gestes;
  etat: Etat = 'marcheur';
  personne: Personne = 'homme';
  /** Première personne, ou troisième. */
  premiere = false;
  regard = { lacet: 0, leve: -0.08 };
  private recul = 3.6;
  readonly esprit = new THREE.Vector3();
  private groupe = new THREE.Group();
  private corps = new Map<string, { f: Feuille; e: Etre }>();
  private apparence = 0;
  private mue = 1;
  private avant: string | null = null;
  private t = 0;
  private legere = false;
  private main = 0;
  readonly choses: Choses;
  private paille: Feuille;
  private tremble = 0;
  /** Depuis combien de temps le bouton d'attaque est tenu ; −1 : il ne l'est pas. */
  private presse = -1;
  private serre = 0;
  private temoins: Temoin[];
  private feuillage: Feuille;
  private secousse = 0;
  private eau: Feuille;
  private surface: Pliage;
  private touches = new Set<string>();
  private manche = { id: -1, x: 0, y: 0, dx: 0, dy: 0 };
  private vue = { id: -1, x: 0, y: 0, bouge: 0 };
  private tenus = { sauter: false, descendre: false, garde: false };
  private oeil = new THREE.Vector3();
  private fondu = 1;
  private depart = new THREE.Vector3();
  private bouge = false;

  private picto: (n: Picto) => string;

  constructor(scene: THREE.Scene, private humanite: Humanite, private camera: THREE.PerspectiveCamera, private toile: HTMLCanvasElement, private o: { rang: () => void; lumiere: (l: Lumiere) => void; nuit: { value: number } }) {
    this.picto = pictos(humanite);
    this.gestes = new Gestes(humanite.mv, humanite.corps.marcheur);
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
    this.paille = new Feuille(cible(CIBLE.r), null, { ou: this.groupe });
    this.paille.groupe.position.set(CIBLE.x, facette(CIBLE.x, CIBLE.z), CIBLE.z); this.paille.bas.value = facette(CIBLE.x, CIBLE.z);
    this.temoins = TEMOINS.map((w, i) => {
      const e = personne(humanite, w.qui), { haut, forme } = PERSONNES[w.qui];
      return { f: new Feuille(e.pliage, null, { ou: this.groupe }), e, p: new Prise('humain', haut / ADULTE), g: new Gestes(humanite.mv, e.corps, forme === 'femme'), x: w.x, z: w.z, cap: Math.PI, allure: 0, salut: 0, peur: 0, veille: 0, vu: 0, detour: 1, i };
    });
    scene.add(this.groupe);
    this.groupe.visible = false;
    this.ecouter();
  }

  // --- Entrer, sortir, changer d'état ---
  entrer(apparence: number): void {
    this.actif = true; this.groupe.visible = true;
    this.vetir(apparence);
    this.ecrire();
  }
  sortir(): void { this.actif = false; this.groupe.visible = false; this.lacher(); if (document.pointerLockElement) document.exitPointerLock(); }
  lumiere(l: Lumiere): void { document.querySelectorAll<HTMLElement>('[data-lum]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lum === l))); }
  private lacher(): void { this.touches.clear(); this.tenus = { sauter: false, descendre: false, garde: false }; this.vue.id = -1; this.presse = -1; this.prise.renoncer(); this.rendreManche(); }
  private get nomCorps(): string { return this.prise.forme === 'humain' ? this.personne : APPARENCES[this.apparence].nom; }
  /** Une mue : l'ancien corps se replie facette par facette, le nouveau se déplie à la même place. */
  private muer(avant: string): void {
    const { e } = this.etre(this.nomCorps);
    this.prise.taille = e.haut / ADULTE;
    if (avant !== this.nomCorps) { this.avant = avant; this.mue = 0; }
  }
  vetir(i: number): void { const a = this.nomCorps; this.apparence = i; this.muer(a); this.ecrire(); }
  devenir(p: Personne): void {
    if (this.etat !== 'marcheur') return;
    const a = this.nomCorps;
    this.personne = p; this.etat = 'humain'; this.legere = false;
    this.prise.changer('humain', PERSONNES[p].haut / ADULTE);
    this.muer(a); this.temoins.forEach((w) => { w.vu = Math.max(w.vu, 2.5); }); this.ecrire();
  }
  redevenir(): void {
    if (this.etat !== 'humain') return;
    const a = this.nomCorps;
    this.etat = 'marcheur'; this.prise.changer('marcheur', 1); this.muer(a); this.ecrire();
  }
  /** Quitter le corps : le regard part, le corps s'effondre. Y revenir le réveille. */
  quitter(): void {
    if (this.etat === 'humain') return;
    this.depart.copy(this.camera.position); this.fondu = 0;
    if (this.etat === 'esprit') { this.etat = 'marcheur'; this.penche = this.leveAvant; }
    else { this.etat = 'esprit'; this.partir(); if (this.prise.milieu === 'vol') this.prise.milieu = 'air'; }
    this.ecrire();
  }
  /** Le regard s'élève en arrière du corps : la première chose qu'il voit, c'est lui qui tombe. */
  private partir(): void {
    const { lacet: l } = this.regard;
    this.esprit.set(this.prise.x - Math.cos(l) * 4.6, this.prise.y + 3.1, this.prise.z + Math.sin(l) * 4.6);
    this.leveAvant = this.regard.leve;
    this.penche = -0.48;
  }
  private penche: number | null = null;
  private leveAvant = 0;
  pesanteur(): void { if (this.etat !== 'marcheur') return; this.legere = !this.legere; this.main = 1.6; this.ecrire(); }
  posture(p: Posture, assise: Assise = 'assis'): void {
    if (this.etat === 'esprit') return;
    // Changer de manière de s'asseoir ne relève pas.
    if (p === 'assis' && this.prise.posture === 'assis' && this.gestes.assise !== assise) this.gestes.assise = assise;
    else { if (p === 'assis') this.gestes.assise = assise; this.prise.prendre(p); }
    this.ecrire();
  }
  private lever(): void { this.prise.posture = 'debout'; this.ecrire(); }
  /** Il ne touche pas le sol : on monte et on descend au lieu de sauter et de s'asseoir. */
  private get flotte(): boolean { return this.etat === 'esprit' || this.prise.milieu === 'eau' || this.prise.milieu === 'vol'; }
  /** Quelqu'un est assez près pour comprendre un geste. */
  private get voisin(): boolean { return this.etat !== 'esprit' && this.temoins.some((w) => Math.hypot(w.x - this.prise.x, w.z - this.prise.z) < 7); }
  /** Un geste pour les autres : ceux qui le voient de près répondent à un salut. */
  geste(l: Libre): void {
    if (this.etat === 'esprit' || this.prise.milieu !== 'sol') return;
    this.prise.posture = 'debout';
    this.gestes.faire(l);
    if (l === 'salue') for (const w of this.temoins) if (Math.hypot(w.x - this.prise.x, w.z - this.prise.z) < 14 && w.peur < 0.2) w.salut = 1.1 + 0.6 * w.i;
  }
  changerVue(): void { this.premiere = !this.premiere; this.depart.copy(this.camera.position); this.fondu = 0; this.ecrire(); }
  /** Le bouton « agir » : prendre ce qui est à portée ; sinon, poser ce que l'on tient. */
  prendreOuPoser(): void {
    if (this.etat === 'esprit') return;
    if (this.choses.aPortee(this.prise)) this.prise.agir('ramasser');
    else if (this.choses.tenu) this.prise.agir('poser');
  }
  /** Le bouton d'attaque s'enfonce : ce qui se lance ou se tire se vise tout de suite ; le reste attend de voir si l'on tient l'appui. */
  appuyer(): void {
    if (this.etat === 'esprit' || this.presse >= 0) return;
    const { coup } = this.choses;
    if (coup === 'lancer' || coup === 'tirer') this.prise.viser(coup); else this.presse = 0;
  }
  relever(): void {
    if (this.presse >= 0) { this.presse = -1; this.prise.agir(this.choses.coup); } else this.prise.lacher();
  }
  private tenirAppui(dt: number): void {
    if (this.presse < 0) return;
    this.presse += dt;
    const v = this.choses.visee;
    if (this.presse > 0.28 && v) { this.presse = -1; this.prise.viser(v); }
  }

  // --- Les mains du joueur ---
  private ecouter(): void {
    const auto = (f: () => void) => (e: Event) => { e.preventDefault(); f(); (e.currentTarget as HTMLElement).blur(); };
    const clic = (id: string, f: () => void) => { $(id).onclick = auto(f); };
    clic('b-vue', () => this.changerVue()); clic('b-prendre', () => this.prendreOuPoser());
    clic('b-quitter', () => this.quitter()); clic('b-main', () => { this.pesanteur(); this.fermer(); }); clic('b-redevenir', () => this.redevenir());
    clic('b-rang', () => { this.fermer(); this.o.rang(); });
    const volet = (b: string, v: string) => clic(b, () => { const x = $(v).hidden; this.fermer(); $(v).hidden = !x; $(b).setAttribute('aria-expanded', String(x)); });
    volet('b-posture', 'v-posture'); volet('b-pouvoirs', 'v-pouvoirs'); volet('b-aide', 'v-aide'); volet('b-menu', 'v-menu');
    clic('b-visages', () => { this.fermer(); $('v-visages').hidden = false; this.dessinerVisages(); });
    clic('b-poses', () => $('b-posture').click());
    // Au doigt, l'écran reste libre : l'aide ne s'ouvre que si on la demande.
    if (matchMedia('(pointer: coarse)').matches) this.fermer();
    clic('b-courir', () => { this.vite = !this.vite; this.ecrire(); });
    document.querySelectorAll<HTMLElement>('[data-fermer]').forEach((b) => { b.onclick = auto(() => this.fermer()); });
    document.querySelectorAll<HTMLElement>('[data-posture]').forEach((b) => { b.onclick = auto(() => { this.posture(b.dataset.posture as Posture, b.dataset.assise as Assise | undefined); this.fermer(); }); });
    document.querySelectorAll<HTMLElement>('[data-geste]').forEach((b) => { b.onclick = auto(() => { this.geste(b.dataset.geste as Libre); this.fermer(); }); });
    for (const [q, { nom }] of Object.entries(PERSONNES)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rond'; b.dataset.personne = q; b.title = nom; b.setAttribute('aria-label', nom);
      $('v-visages').insertBefore(b, $('v-visages').querySelector('[data-fermer]'));
    }
    document.querySelectorAll<HTMLElement>('[data-personne]').forEach((b) => { b.onclick = auto(() => { this.devenir(b.dataset.personne as Personne); this.fermer(); }); });
    // Chaque bouton rond porte son dessin ; son nom reste pour qui ne voit pas l'écran, et au survol.
    document.querySelectorAll<HTMLElement>('[data-picto]').forEach((b) => { b.insertAdjacentHTML('afterbegin', this.picto(b.dataset.picto as Picto)); if (b.title) b.setAttribute('aria-label', b.title); });
    document.querySelectorAll<HTMLElement>('.roue').forEach((v) => {
      const l = [...v.querySelectorAll<HTMLElement>('button:not([data-fermer])')], dit = v.querySelector<HTMLElement>('output')!;
      l.forEach((b, i) => { b.style.setProperty('--a', `${(i / l.length) * 360 - 90}deg`); b.onpointerenter = b.onfocus = () => { dit.textContent = b.getAttribute('aria-label'); }; b.onpointerleave = b.onblur = () => { dit.textContent = ''; }; });
    });
    document.querySelectorAll<HTMLElement>('[data-lum]').forEach((b) => { b.onclick = auto(() => this.o.lumiere(b.dataset.lum as Lumiere)); });
    for (const [id, k] of [['b-sauter', 'sauter'], ['b-garde', 'garde']] as const) {
      const b = $(id);
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.tenus[k] = true; };
      b.onpointerup = b.onpointercancel = () => { this.tenus[k] = false; };
      b.oncontextmenu = (e) => e.preventDefault();
    }
    // S'asseoir d'un appui, se coucher d'un appui long ; dans l'eau et en l'air, le même bouton fait descendre.
    {
      const b = $('b-asseoir'); let long = 0;
      b.onpointerdown = (e) => {
        e.preventDefault(); b.setPointerCapture(e.pointerId);
        if (this.flotte) { this.tenus.descendre = true; return; }
        long = window.setTimeout(() => { long = 0; if (this.prise.posture !== 'couche') this.posture('couche'); }, 450);
      };
      b.onpointerup = b.onpointercancel = (e) => {
        if (this.tenus.descendre) { this.tenus.descendre = false; return; }
        if (long) { clearTimeout(long); long = 0; if (e.type === 'pointerup') { if (this.prise.posture !== 'debout') this.lever(); else this.posture('assis'); } }
      };
      b.oncontextmenu = (e) => e.preventDefault();
    }
    // Attaquer : le pouce qui tient l'appui vise aussi, en glissant.
    {
      const b = $('b-frapper'); let [x, y] = [0, 0];
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); [x, y] = [e.clientX, e.clientY]; this.appuyer(); };
      b.onpointermove = (e) => { if (!b.hasPointerCapture(e.pointerId)) return; this.tourner(e.clientX - x, e.clientY - y, this.prise.vise ? 0.0036 : 0.0065); [x, y] = [e.clientX, e.clientY]; };
      b.onpointerup = () => this.relever();
      b.onpointercancel = () => { this.presse = -1; this.prise.renoncer(); };
      b.oncontextmenu = (e) => e.preventDefault();
    }
    addEventListener('keydown', (e) => {
      if (!this.actif || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) {
        const f: Record<string, () => void> = {
          KeyV: () => this.changerVue(), KeyE: () => this.prendreOuPoser(), KeyF: () => this.appuyer(), KeyR: () => this.quitter(), KeyG: () => this.pesanteur(),
          KeyX: () => this.posture('assis'), KeyB: () => this.posture('couche'), KeyP: () => { if (this.etat !== 'esprit') $('b-posture').click(); }, KeyT: () => { if (this.etat === 'humain') this.redevenir(); else $('b-pouvoirs').click(); }, Escape: () => this.fermer(),
        };
        f[e.code]?.();
      }
      this.touches.add(e.code);
    });
    addEventListener('keyup', (e) => { if (this.actif && e.code === 'KeyF' && this.touches.has('KeyF')) this.relever(); this.touches.delete(e.code); });
    addEventListener('blur', () => this.lacher());
    const T = this.toile;
    T.addEventListener('contextmenu', (e) => { if (this.actif) e.preventDefault(); });
    T.addEventListener('pointerdown', (e) => {
      if (!this.actif) return;
      this.fermer();
      if (e.pointerType === 'mouse') {
        // Souris capturée : elle tourne la vue sans bouton, le clic agit. Sinon, on glisse pour regarder.
        if (document.pointerLockElement === T) { if (e.button === 0) this.appuyer(); if (e.button === 2) this.tenus.garde = true; }
        else { this.vue = { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: 0 }; T.setPointerCapture(e.pointerId); if (e.button === 2) this.tenus.garde = true; }
        return;
      }
      T.setPointerCapture(e.pointerId);
      if (e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.3 && this.manche.id < 0) {
        // Le manche attend toujours au même endroit ; si le pouce se pose à côté, il vient sous lui.
        const m = $('manche'), b = m.getBoundingClientRect();
        let [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
        if (Math.hypot(e.clientX - x, e.clientY - y) > b.width * 0.55) { [x, y] = [e.clientX, e.clientY]; m.style.left = `${x - b.width / 2}px`; m.style.top = `${y - b.height / 2}px`; m.style.bottom = 'auto'; }
        this.manche = { id: e.pointerId, x, y, dx: 0, dy: 0 }; this.manier(e);
      } else if (this.vue.id < 0) this.vue = { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: 0 };
    });
    T.addEventListener('pointermove', (e) => {
      if (!this.actif) return;
      if (document.pointerLockElement === T) { this.tourner(e.movementX, e.movementY, 0.0024); return; }
      if (e.pointerId === this.manche.id) {
        this.manier(e);
      } else if (e.pointerId === this.vue.id) {
        this.tourner(e.clientX - this.vue.x, e.clientY - this.vue.y, e.pointerType === 'mouse' ? 0.005 : 0.0065);
        this.vue.bouge += Math.abs(e.clientX - this.vue.x) + Math.abs(e.clientY - this.vue.y);
        this.vue.x = e.clientX; this.vue.y = e.clientY;
      }
    });
    const fin = (e: PointerEvent) => {
      if (!this.actif) return;
      if (e.button === 2) this.tenus.garde = false;
      if (e.button === 0 && e.pointerType === 'mouse' && document.pointerLockElement === T) { this.relever(); return; }
      if (e.pointerId === this.manche.id) this.rendreManche();
      if (e.pointerId === this.vue.id) {
        this.vue.id = -1;
        // Un clic sans glisser confie la souris au regard ; Échap la rend.
        if (e.type === 'pointerup' && e.pointerType === 'mouse' && e.button === 0 && this.vue.bouge < 6) void Promise.resolve(T.requestPointerLock?.()).catch(() => undefined);
      }
    };
    T.addEventListener('pointerup', fin); T.addEventListener('pointercancel', fin);
    T.addEventListener('wheel', (e) => { if (!this.actif) return; e.preventDefault(); this.recul = Math.min(9, Math.max(1.8, this.recul * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  }
  private fermer(): void { for (const v of ['v-posture', 'v-pouvoirs', 'v-visages', 'v-aide', 'v-menu']) $(v).hidden = true; for (const b of ['b-posture', 'b-pouvoirs', 'b-aide', 'b-menu']) $(b).setAttribute('aria-expanded', 'false'); }
  private vite = false;
  /** Les portraits se dessinent quand on les demande, un par image : rien ne se fige. */
  private dessinerVisages(): void {
    const b = document.querySelector<HTMLElement>('[data-personne]:not(:has(canvas))');
    if (!b) return;
    b.append(portrait(this.humanite, b.dataset.personne as Personne));
    setTimeout(() => this.dessinerVisages());
  }
  private manier(e: PointerEvent): void {
    const [dx, dy] = [(e.clientX - this.manche.x) / 50, (e.clientY - this.manche.y) / 50], l = Math.max(1, Math.hypot(dx, dy));
    this.manche.dx = dx / l; this.manche.dy = dy / l; this.pousser();
  }
  private rendreManche(): void { this.manche.id = -1; this.manche.dx = this.manche.dy = 0; $('manche').removeAttribute('style'); this.pousser(); }
  private pousser(): void {
    const { dx, dy } = this.manche;
    ($('manche').firstElementChild as HTMLElement).style.transform = `translate(${dx * 36}px, ${dy * 36}px)`;
    $('manche').classList.toggle('fond', Math.hypot(dx, dy) > 0.93);
  }
  private tourner(dx: number, dy: number, k: number): void { this.penche = null; this.regard.lacet -= dx * k; this.regard.leve = Math.min(1.45, Math.max(-1.45, this.regard.leve - dy * k)); }
  private devant(): THREE.Vector3 { const { lacet: l, leve: v } = this.regard; return new THREE.Vector3(Math.cos(l) * Math.cos(v), Math.sin(v), -Math.sin(l) * Math.cos(v)); }
  private commandes(): Commandes {
    const k = (...c: string[]) => (c.some((x) => this.touches.has(x)) ? 1 : 0);
    const n = Math.hypot(this.manche.dx, this.manche.dy);
    return {
      avant: Math.max(-1, Math.min(1, k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - this.manche.dy)), droite: Math.max(-1, Math.min(1, k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.manche.dx)),
      lacet: this.regard.lacet, courir: !!k('ShiftLeft', 'ShiftRight') || n > 0.93 || this.vite, sauter: !!k('Space') || this.tenus.sauter, descendre: !!k('KeyC') || this.tenus.descendre, garde: !!k('KeyQ') || this.tenus.garde,
    };
  }

  /** Ce que l'écran propose : seulement ce qui a un sens maintenant. */
  private affiche = '';
  private ecrire(): void {
    const p = this.prise;
    const esprit = this.etat === 'esprit';
    const haut = this.flotte, { choses } = this, pres = esprit ? null : choses.aPortee(p), nom = choses.objet?.nom ?? '', { coup } = choses;
    const a = APPARENCES[this.apparence];
    const s = JSON.stringify([this.etat, this.nomCorps, p.posture, p.milieu, nom, choses.traits, pres?.o.nom, this.legere, this.premiere, p.essouffle, this.vite, this.voisin, !!p.vise]);
    if (s === this.affiche) return;
    this.affiche = s;
    const mot = (id: string, t: string) => { $(id).textContent = t; };
    const voir = (id: string, v: boolean) => { $(id).hidden = !v; };
    mot('e-titre', esprit ? 'Hors du corps' : this.etat === 'humain' ? PERSONNES[this.personne].nom : a.titre);
    mot('e-phrase', esprit ? "Ton regard est libre. Le Marcheur dort là où tu l'as laissé."
      : nom && !haut ? (p.vise ? 'Glisse pour viser, lâche pour envoyer.' : { frapper: choses.objet!.ressort ? 'Plus de flèches : ramasse celles que tu as tirées.' : 'Un appui : il frappe.', poignarder: 'Un appui : il poignarde. Tiens l\'appui : il vise, puis lance.', piquer: 'Un appui : il pique. Tiens l\'appui : il vise, puis lance.', lancer: 'Tiens l\'appui pour viser, lâche pour lancer.', tirer: 'Tiens l\'appui : il tend l\'arc. Lâche : la flèche part.' }[coup])
      : this.etat === 'humain' ? (p.essouffle ? 'À bout de souffle : plus moyen de courir.' : p.milieu === 'eau' ? "L'eau le porte : un humain y nage." : 'Un humain ordinaire : il s\'essouffle, nage, et saute bas.')
        : p.milieu === 'vol' ? 'Il vole. Deux appuis rapides sur Sauter : il retombe.' : this.legere ? 'La pesanteur de la Lune, partout.' : p.milieu === 'air' ? 'Encore Sauter : il vole.' : 'Tout lui est permis : voler, marcher sur l\'eau, changer la pesanteur.');
    /** Un bouton change de dessin quand il change d'effet. */
    const dessin = (id: string, n: Picto, t: string, touche = '') => { const b = $(id); if (b.dataset.dessin !== n) { b.dataset.dessin = n; b.innerHTML = this.picto(n); } b.setAttribute('aria-label', t); b.title = touche ? `${t} (${touche})` : t; };
    const eau = p.milieu === 'eau', assis = p.posture === 'assis' || p.posture === 'couche';
    dessin('b-sauter', haut ? 'monter' : p.milieu === 'air' && this.etat === 'marcheur' ? 'vol' : assis ? 'debout' : 'saut', haut ? 'Monter' : p.milieu === 'air' && this.etat === 'marcheur' ? 'Voler' : assis ? 'Se lever' : 'Sauter');
    dessin('b-asseoir', haut ? 'descendre' : p.posture !== 'debout' ? 'debout' : 'tailleur', haut ? (eau ? 'Plonger' : 'Descendre') : p.posture !== 'debout' ? 'Se lever' : "S'asseoir ; appui long : se coucher");
    const [d, t] = ({ frapper: ['frappe', 'Frapper'], poignarder: ['poignarde', 'Poignarder'], piquer: ['pique', 'Piquer'], lancer: ['lance', 'Lancer'], tirer: ['tire', 'Tirer'] } as const)[coup];
    if (p.vise && p.vise.quoi === 'lancer' && coup !== 'lancer') dessin('b-frapper', coup === 'piquer' ? 'javelot' : 'lance', 'Lancer'); else dessin('b-frapper', d, t, 'F');
    const quoi = pres?.o.nom ?? '', objet = quoi.includes('pierre') ? 'pierre' : quoi.includes('couteau') ? 'couteau' : quoi.includes('lance') ? 'epieu' : quoi.includes('arc') ? 'arc' : 'fleche';
    dessin('b-prendre', pres ? objet : 'pose', pres ? `Prendre ${quoi}` : `Poser ${nom}`, 'E');
    dessin('b-garde', 'garde', 'Se protéger'); dessin('b-courir', 'court', 'Courir');
    dessin('b-quitter', esprit ? 'reveil' : 'dort', esprit ? 'Revenir dans le corps' : 'Quitter le corps', 'R'); dessin('b-main', this.legere ? 'terre' : 'lune', this.legere ? 'Pesanteur de la Terre' : 'Pesanteur de la Lune');
    dessin('b-vue', this.premiere ? 'epaule' : 'oeil', this.premiere ? '3e personne' : '1re personne', 'V');
    dessin('b-posture', 'salue', 'Poses et gestes', 'P'); dessin('b-pouvoirs', 'pouvoir', 'Pouvoirs', 'T'); dessin('b-redevenir', 'apparence', 'Redevenir le Marcheur', 'T'); dessin('b-aide', 'aide', 'Aide'); dessin('b-menu', 'menu', 'Vue, poses et aide'); dessin('b-poses', 'salue', 'Lui faire un geste');
    $('b-courir').setAttribute('aria-pressed', String(this.vite)); $('b-courir').classList.toggle('las', p.essouffle);
    voir('b-prendre', !esprit && !p.vise && (!!nom || !!pres)); voir('b-poses', this.voisin && !haut && !p.vise);
    for (const b of ['b-frapper', 'b-garde', 'b-posture', 'b-vue', 'b-courir']) voir(b, !esprit);
    voir('b-pouvoirs', this.etat === 'marcheur'); voir('b-redevenir', this.etat === 'humain'); voir('b-quitter', this.etat !== 'humain');
    voir('viseur', (this.premiere || !!p.vise) && !esprit);
  }

  // --- Le temps qui passe ---
  avancer(dt: number): void {
    this.t += dt;
    const p = this.prise;
    const c = this.commandes();
    const esprit = this.etat === 'esprit';
    if (!this.bouge && (c.avant || c.droite)) { this.bouge = true; this.fermer(); }
    lieu.g = vers(lieu.g, this.legere ? 9.81 / 6 : 9.81, dt, 2.5);
    this.main = Math.max(0, this.main - dt);
    if (this.penche !== null) { this.regard.leve = vers(this.regard.leve, this.penche, dt, 4); if (Math.abs(this.regard.leve - this.penche) < 0.01) this.penche = null; }
    if (esprit) {
      const v = (c.courir ? 22 : 6) * dt;
      const d = this.devant();
      this.esprit.addScaledVector(d, c.avant * v).add(new THREE.Vector3(Math.sin(c.lacet) * c.droite * v, ((c.sauter ? 1 : 0) - (c.descendre ? 1 : 0)) * v * 0.7, Math.cos(c.lacet) * c.droite * v));
      const r = Math.hypot(this.esprit.x, this.esprit.z) / LIMITE;
      if (r > 1) { this.esprit.x /= r; this.esprit.z /= r; }
      this.esprit.y = Math.max(Math.max(facette(this.esprit.x, this.esprit.z), lieu.eau(this.esprit.x, this.esprit.z) ?? -9) + 0.3, Math.min(60, this.esprit.y));
    }
    const dort = esprit;
    const reveil = !dort && this.gestes.retenu;
    const ordre: Commandes = dort || reveil ? { avant: 0, droite: 0, lacet: p.cap, courir: false, sauter: false, descendre: false, garde: false } : c;
    // Bouger réveille d'abord : il se relève, puis il marche.
    if (reveil && (c.avant || c.droite || c.sauter) && (p.posture === 'couche' || p.posture === 'assis')) p.posture = 'debout';
    this.tenirAppui(dt);
    if (p.vise) this.gestes.pointe = this.tir().angle;
    // De petits pas de calcul : une image lente ne change pas la hauteur d'un saut.
    const n = Math.max(1, Math.ceil(dt / 0.0085));
    for (let i = 0; i < n; i++) { const f = p.avancer(dt / n, ordre, lieu); if (f) this.effet(f); }
    this.gestes.premiere = this.premiere;
    this.gestes.avancer(dt, p, { dort, main: this.main > 0, porte: this.choses.main, haut: this.etre(this.nomCorps).e.haut, presse: !!(c.avant || c.droite) });
    this.corpsMene(dt);
    this.choses.avancer(dt, this.endroit, this.main > 1.1 && this.legere);
    this.tremble = Math.max(0, this.tremble - dt * 1.8); this.paille.groupe.rotation.z = -0.05 * this.tremble * Math.sin(this.t * 22);
    for (const w of this.temoins) this.temoigner(w, dt);
    this.secousse = Math.max(0, this.secousse - dt * 1.4);
    this.feuillage.groupe.rotation.z = 0.02 * this.secousse * Math.sin(this.t * 26);
    this.surface.points.forEach((q, i) => { q[1] = EAU + 0.028 * Math.sin(this.t * 1.5 + i * 2.1) + 0.014 * Math.sin(this.t * 0.9 + i * 5.7); });
    this.eau.maj(this.surface, 0, 0);
    this.regarder(dt);
    this.ecrire();
  }

  private effet(a: Action): void {
    const p = this.prise;
    if (a === 'ramasser') { const c = this.choses.aPortee(p); if (c) this.choses.prendre(c, p); }
    else if (a === 'poser') this.choses.lacher(p);
    else if (a === 'lancer' || a === 'tirer') {
      const { angle, cap, v } = this.tir();
      this.choses.envoyer(new THREE.Vector3(Math.cos(cap) * Math.cos(angle), Math.sin(angle), -Math.sin(cap) * Math.cos(angle)).multiplyScalar(v));
    } else {
      // Un coup porte jusqu'où va ce que l'on tient.
      const L = allonge(this.choses.objet, a) * p.taille, [ux, uz] = [Math.cos(p.cap), -Math.sin(p.cap)];
      for (let d = 0.35; d <= L; d += 0.08) {
        const [x, y, z] = [p.x + ux * d, p.y + 1.15 * p.taille, p.z + uz * d], m = this.endroit.touche(x, y, z);
        if (m) { this.endroit.heurte(x, y, z, m, this.etat === 'marcheur' ? 160 : 60); break; }
      }
      for (const w of this.temoins) if (Math.hypot(w.x - p.x, w.z - p.z) < 5) w.peur = 1;
      // Le poing pousse les pierres qu'il rencontre.
      if (a === 'frapper') for (const q of this.choses.pierres) if (q.etat === 'libre' && Math.hypot(q.p.x - p.x - ux * 0.6, q.p.z - p.z - uz * 0.6) < 0.5 && Math.abs(q.p.y - p.y - 1) < 0.6) { q.repos = false; q.v.set(ux * 5, 1.5, uz * 5); }
    }
  }
  /** Ce que rencontre un point : la cible, l'arbre, une personne, la roche, la terre. */
  private endroit: Endroit = {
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
  /** Où tombe le centre de l'écran, puis l'angle et la vitesse pour y envoyer ce que l'on tient. */
  private tir(): { angle: number; cap: number; v: number } {
    const d = this.devant(), but = this.camera.position.clone(), { x, y, z } = this.prise;
    let k = Math.max(0, d.x * (x - but.x) + d.y * (y + 1.4 - but.y) + d.z * (z - but.z)) + 0.8;
    const o = but.clone();
    for (; k < 90; k += 0.12) { but.copy(o).addScaledVector(d, k); if (this.endroit.touche(but.x, but.y, but.z)) break; }
    const de = this.choses.bout, arme = this.choses.objet, loin = Math.hypot(but.x - de.x, but.z - de.z);
    const force = this.etat === 'marcheur' ? 2.4 : 1;
    const plein = !arme ? 0 : arme.ressort ? depart(arme, FLECHE, Math.max(this.choses.tension, Math.min(1, this.prise.taille) * 0.9)) : elan(arme, this.prise.taille, force);
    return { angle: hausse(loin, but.y - de.y, plein, lieu.g).angle, cap: Math.atan2(-(but.z - de.z), but.x - de.x), v: arme?.ressort ? depart(arme, FLECHE, this.choses.tension) : plein };
  }

  private etre(nom: string): { f: Feuille; e: Etre } {
    let c = this.corps.get(nom);
    if (!c) {
      const a = APPARENCES.find((x) => x.nom === nom);
      const e = a ? a.faire(this.humanite) : personne(this.humanite, nom as Personne);
      c = { f: new Feuille(e.pliage, e.rendus, { ou: this.groupe }), e };
      this.corps.set(nom, c);
    }
    return c;
  }
  /** Ce qui agit sur les étoffes à cet endroit : la pesanteur, un vent léger qui passe en vagues, l'eau. */
  private autour(x: number, y: number, z: number, cap: number): Monde {
    const v = 0.9 + 0.9 * Math.sin(this.t * 0.6 - x * 0.15) * Math.sin(this.t * 0.23 + z * 0.1);
    return { x, y, z, cap, g: lieu.g, vent: [v * 0.8, 0, v * 0.6], eau: lieu.eau(x, z) };
  }
  /** La place de ses yeux, dans son repère. */
  private yeux: P3 = [0, 1.6, 0];
  private corpsMene(dt: number): void {
    const p = this.prise, g = this.gestes;
    this.mue = Math.min(1, this.mue + dt / 0.9);
    const lance = this.mue < 0.5 && this.avant ? this.avant : this.nomCorps;
    for (const [n, c] of this.corps) c.f.groupe.visible = n === lance;
    const { f, e } = this.etre(lance);
    g.vetir(e.corps, PERSONNES[lance as Personne]?.forme === 'femme');
    e.monde = this.autour(p.x, p.y, p.z, p.cap);
    f.entier = Math.max(0.02, doux(Math.abs(this.mue - 0.5) * 2));
    f.maj(e.plier(g.pose(p, this.t, this.regard, e.haut), this.t, { pouvoir: g.part.main, sommeil: g.sommeil }, g.sommeil > 0.5 ? 0 : clin(this.t), p.milieu === 'sol', g.oeil), this.t, g.sommeil);
    this.yeux = e.ou('head', [0, 0.075, 0.1]);
    f.eveil.value = 1 - g.sommeil;
    f.groupe.rotation.y = p.cap;
    f.groupe.position.set(p.x, p.y, p.z);
    const eau = lieu.eau(p.x, p.z);
    f.bas.value = Math.min(p.y, Math.max(Math.min(lieu.sol(p.x, p.z), 50), eau ?? -9));
    this.choses.porter(e, g, p); this.choses.dos(e, p);
  }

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

  private tete = new THREE.Vector3(0, 1.6, 0);
  private hauteur = 1.5;
  /** L'œil : il suit le corps, mais ne tourne que si on le demande. */
  private regarder(dt: number): void {
    const p = this.prise;
    const d = this.devant();
    const C = this.camera;
    this.fondu = Math.min(1, this.fondu + dt / 0.6);
    const esprit = this.etat === 'esprit';
    const premiere = this.premiere && !esprit;
    const vise = new THREE.Vector3();
    const H = p.taille;
    this.serre = vers(this.serre, p.vise || (p.action && (p.action.nom === 'tirer' || p.action.nom === 'lancer') && p.action.t < 0.7) ? 1 : 0, dt, 6);
    if (esprit) vise.copy(this.esprit);
    else if (premiere) {
      // L'œil est dans la tête, où que le geste la mène ; le balancement du pas est adouci, pour ne pas donner le mal de mer.
      const o = new THREE.Vector3(...this.yeux).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.cap);
      if (this.fondu < 0.1) this.tete.copy(o); else this.tete.lerp(o, 1 - Math.exp(-dt * 7));
      vise.set(p.x, p.y, p.z).add(this.tete).addScaledVector(d, 0.05);
    } else {
      this.hauteur = vers(this.hauteur, Math.max(0.55, this.yeux[1] * 0.92), dt, 4);
      const c = new THREE.Vector3(p.x, p.y + this.hauteur, p.z);
      // À la surface, l'œil reste hors de l'eau ; il plonge avec celui qui plonge.
      const nappe = p.milieu === 'eau' ? lieu.eau(p.x, p.z) : null;
      if (nappe !== null && p.y > nappe - FLOTTE * p.taille - 0.35) c.y = Math.max(c.y, nappe + 0.6);
      this.oeil.y = vers(this.oeil.y, c.y, dt, 10); this.oeil.x = c.x; this.oeil.z = c.z;
      // Un peu par-dessus l'épaule : on voit où l'on va. Le sol arrête le recul.
      const l = this.regard.lacet;
      const cote = new THREE.Vector3(Math.sin(l), 0, Math.cos(l)).multiplyScalar(0.42 + 0.2 * this.serre);
      let r = (this.recul + (Math.min(this.recul, 1.9) - this.recul) * this.serre) * (0.7 + 0.3 * H);
      for (let i = 0; i < 12; i++) {
        vise.copy(this.oeil).add(cote).addScaledVector(d, -r);
        const s = lieu.sol(vise.x, vise.z);
        if (vise.y > Math.max(s > 900 ? facette(vise.x, vise.z) : s, p.milieu === 'eau' && p.y < EAU - 1.6 ? -9 : lieu.eau(vise.x, vise.z) ?? -9) + 0.18) break;
        r *= 0.85;
      }
    }
    if (this.fondu < 1) vise.lerpVectors(this.depart, vise, doux(this.fondu));
    C.position.copy(vise);
    C.lookAt(vise.clone().add(d));
    const fov = (premiere ? 68 : 50) + (p.court && p.vitesse > 4 ? 6 : 0) - (premiere ? 14 : 8) * this.serre;
    C.fov = vers(C.fov, fov, dt, 7); C.near = 0.05; C.updateProjectionMatrix();
    U.pres.value = premiere && this.fondu > 0.8 ? 0.27 * H : 0;
  }
}
