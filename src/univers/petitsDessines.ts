import * as THREE from 'three';
import { abeille, abeillePosee, abeilleVol, criquet, criquetMarche, criquetRepos, criquetSaut, FOULEE_A, FOULEE_C, SAUT, type PoseI } from '../style/insectes';
import { interieurPetit, type PetitInterieur } from '../style/organes';
import { anneau, melanger, nuance, Pliage, type P3 } from '../style/pliage';
import { poisson, poseP, type PoseP } from '../style/poisson';
import { CorpsPlie, eclairerPapier, papier, Peau, type Cadre } from './animaux';
import type { Petit, Sorte } from './petits';

/** Le criquet, l'abeille, le poisson et ce qui les entoure : les fleurs, le nid, la peau de l'eau. Aucun calcul de loi ici. */

/** Longueur du pliage de la planche, d'un bout à l'autre. */
const LONG: Record<Sorte, number> = { criquet: 1.14, abeille: 0.95, poisson: 1 };
const baisserI = (p: PoseI, y: number): PoseI => ({ ...p, corps: [p.corps[0], p.corps[1] - y, p.corps[2]], pattes: p.pattes.map(([a, b, c]): P3 => [a, b - y, c]) });
/** En l'air, au milieu d'un saut. */
const enAir = (): PoseI => baisserI(criquetSaut(0.56 * SAUT.duree), 0.95);
const plier = (s: Sorte, q: PoseI | PoseP, t: number): Pliage => (s === 'criquet' ? criquet(q as PoseI, t) : s === 'abeille' ? abeille(q as PoseI, t) : poisson(q as PoseP));
const premiere = (s: Sorte): PoseI | PoseP => (s === 'criquet' ? criquetRepos(0) : s === 'abeille' ? abeillePosee(0, 0, 0) : poseP(0, 0.3, 0));

export class PetitDessine extends CorpsPlie {
  private pose: PoseI | PoseP;
  private dedans: PetitInterieur;
  private phase = 0;
  private t = 0;
  private couche = 0;
  private incline = 0;
  constructor(readonly sorte: Sorte) {
    const q = premiere(sorte);
    const p = plier(sorte, q, 0);
    const d = interieurPetit(p, sorte, { battement: 0, souffle: 0, panse: 0.5, vit: 1 });
    super(p, d.coeur, d.autres);
    [this.pose, this.dedans] = [q, d];
  }
  /** Un pliage par mètre de corps vrai. */
  private get taille(): number { return LONG[this.sorte]; }

  maj(dt: number, a: Petit, cadre: Cadre, pli = true): void {
    const taille = a.espece.long / this.taille;
    const c = { ...cadre, k: cadre.k * taille, bas: cadre.bas / taille };
    this.objet.visible = c.f > 0.01;
    if (!this.objet.visible) return;
    const eau = this.sorte === 'poisson';
    const m = a.marche;
    const [s, q] = [Math.sin(m.cap), Math.cos(m.cap)];
    const milieu = eau ? (a.espece.corps.taille / 2) * cadre.k : 0;
    if (!pli && this.plie) {
      this.matrice.setPosition(c.pied.clone().setY(c.pied.y + milieu));
      return this.poser();
    }
    const neuf = !this.plie;
    this.plie = true;
    const pas = c.vif ? dt : 0;
    this.t += pas;
    const plat = Math.hypot(m.v[0], m.v[1]);
    const vite = plat / taille;
    const penche = (x: number) => Math.min(1.2, Math.max(-1.2, x));
    const [monte, cote] = m.auSol ? [penche(c.est * s - c.nord * q), penche(-c.est * q - c.nord * s)] : [0, 0];
    let voulue: PoseI | PoseP;
    let tangage = Math.atan(monte);
    if (eau) {
      // L'onde avance avec le chemin : une longueur de corps par battement, ou presque.
      const effort = Math.min(1, 0.25 + plat * 0.9);
      this.phase += (a.mort ? 0 : 0.8 + vite / 0.8) * pas;
      voulue = poseP(this.phase, a.mort ? 0 : effort, this.t, a.souffle);
      if (a.besoin === 'eau' && !a.mort) voulue.pli = Math.sin(this.t * 14);
      tangage = m.auSol ? 0 : 0.5 * Math.atan2(m.v[2], Math.max(0.3, plat));
    } else if (this.sorte === 'criquet') {
      if (a.mort) voulue = { ...criquetRepos(0), ventre: 0 };
      else if (!m.auSol) {
        voulue = enAir();
        if (!a.vole) voulue.ailes = 0;
        voulue.ant = criquetRepos(this.t).ant.map((x) => x - 0.5) as PoseI['ant'];
        tangage = 0.6 * Math.atan2(m.v[2], Math.max(0.5, plat));
      } else if (vite > 0.2) { this.phase += (vite * pas) / FOULEE_C; voulue = criquetMarche(this.phase, this.t); }
      else voulue = criquetRepos(this.t);
      if (a.occupation === 'mange') { voulue = { ...voulue, tete: 0.1 * Math.sin(this.t * 9) }; (voulue as PoseI).tangage -= 0.12; }
    } else if (a.mort) voulue = abeillePosee(0, 0, 0);
    else if (a.vole) {
      voulue = baisserI(abeilleVol(this.t), 0.3);
      // Pour avancer, elle penche : la même force la porte et la pousse.
      tangage = -0.09 * Math.min(6, plat);
    } else {
      const marche = vite > 0.5 ? 1 : 0;
      this.phase += (vite * pas) / FOULEE_A;
      voulue = abeillePosee(this.phase, this.t, marche);
    }
    const r = neuf ? 1 : 1 - Math.exp(-dt * (eau ? 30 : 16));
    this.pose = eau ? voulue : melanger(this.pose as PoseI, voulue as PoseI, r);
    this.incline += (tangage - this.incline) * r;
    this.couche += ((a.mort ? 1 : 0) - this.couche) * (a.mort ? 1 - Math.exp(-dt * 2) : 1);

    // --- Sa place : il regarde vers `cap`, incliné comme sa route ou sa pente ; mort, il est sur le dos ou sur le flanc ---
    const [ci, si, w] = [Math.cos(this.incline), Math.sin(this.incline), this.couche * (eau ? 1.5 : 2.8)];
    const [cw, sw] = [Math.cos(w), Math.sin(w)];
    const [av, dr] = [new THREE.Vector3(s, 0, q), new THREE.Vector3(-q, 0, s)];
    const X = av.clone().multiplyScalar(ci).setY(si);
    const Y0 = av.clone().multiplyScalar(-si).setY(ci);
    const Y = Y0.clone().multiplyScalar(cw).addScaledVector(dr, sw);
    const Z = dr.clone().multiplyScalar(cw).addScaledVector(Y0, -sw);
    const o = c.pied.clone().setY(c.pied.y + milieu + (eau ? 0 : 0.3 * this.couche * c.k));
    this.matrice.makeBasis(X.multiplyScalar(c.k), Y.multiplyScalar(c.k), Z.multiplyScalar(c.k)).setPosition(o);
    this.poser();

    const p = plier(this.sorte, this.pose, a.mort ? 0 : this.t);
    this.peau.maj(p);
    const voit = c.axiome > 0.02;
    for (const x of this.interieurs) x.visible = voit;
    if (voit) {
      this.dedans = interieurPetit(p, this.sorte, { battement: a.battement, souffle: a.souffle, panse: a.ventre / a.espece.ventre, vit: Math.min(1, a.coeur / 15) });
      this.coeur.maj(this.dedans.coeur);
      this.autres.maj(this.dedans.autres);
      this.tracerOs([...p.os, ...this.dedans.vaisseaux]);
    }
    this.os.alpha = voit ? c.axiome * c.f : 0;
    this.eclairer(c);
    this.ombrager(c, s, q, monte, cote, !this.couche && !eau);
  }
  noms(a: Petit): { cle: string; texte: string; point: THREE.Vector3 }[] {
    return this.dedans.centres.map(({ nom, point }) => ({ cle: `organe:${nom}`, texte: nom.startsWith('cœur') ? `${nom}, ${Math.round(a.coeur)} par minute` : nom, point: this.place(point) }));
  }
}

/** Une fleur pliée, haute de 1 : une tige, cinq pétales, un cœur. */
function fleur(): Pliage {
  const p = new Pliage();
  const tige: P3[] = [[0, -0.05, 0], [0.02, 0.45, 0.01], [0, 0.97, 0]];
  p.membre(tige, [[0.008, 0.008], [0.006, 0.006], [0.006, 0.006]], 0x6c7d3c, 3, false);
  p.pan([[0.012, 0.3, 0], [0.09, 0.4, 0.03], [0.14, 0.5, 0.02], [0.05, 0.42, -0.02]], 0x7f9148);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * Math.PI;
    const P = (r: number, b: number, h: number): P3 => [Math.cos(a + b) * r, h, Math.sin(a + b) * r];
    const [o, g, d, bout] = [P(0.012, 0, 0.965), P(0.05, 0.42, 0.985), P(0.05, -0.42, 0.985), P(0.088, 0, 0.978)].map((x) => p.point(x));
    p.tri(o, g, bout, nuance(0xe9dcc3, 1.02)); p.tri(o, bout, d, nuance(0xe9dcc3, 0.9));
  }
  p.tendre([anneau([0, 0.965, 0], [0, 1, 0], 0.02, 0.02, 5), [[0, 0.992, 0]]], 0xc9952f);
  return p;
}
/** Un vieux tronc creux : l'entrée du nid est à 62 cm. Elle s'ouvre vers le sud. */
function souche(): Pliage {
  const p = new Pliage();
  const N = 9;
  const R = [[-0.2, 0.24], [0.12, 0.2], [0.52, 0.17], [0.74, 0.165], [1.02, 0.16], [1.2, 0.13]];
  const id = R.map(([y, r], i) => Array.from({ length: N }, (_, k) => { const a = ((k + 0.5) / N) * 2 * Math.PI; const e = 1 + 0.09 * Math.sin(k * 5.1 + i * 1.7); return p.point([Math.sin(a) * r * e, y + (i === 5 ? 0.1 * Math.sin(k * 2.3) : 0), Math.cos(a) * r * e]); }));
  for (let i = 0; i < 5; i++) for (let k = 0; k < N; k++) {
    if (i === 2 && k === N - 1) continue;
    const j = (k + 1) % N;
    const c = nuance(0x6b5138, 0.85 + 0.3 * (((i * 7 + k * 5) % 6) / 6));
    p.tri(id[i][k], id[i + 1][k], id[i][j], c); p.tri(id[i][j], id[i + 1][k], id[i + 1][j], nuance(c, 0.94));
  }
  // Dans le creux : des rayons de cire, et la nuit.
  p.pan([[-0.12, 0.4, -0.02], [0.12, 0.4, -0.02], [0.12, 0.95, -0.02], [-0.12, 0.95, -0.02]], 0x1a120b);
  for (const x of [-0.045, 0, 0.045]) p.pan([[x, 0.74, 0.1], [x, 0.74, 0.0], [x, 0.58, 0.02], [x, 0.6, 0.09]], 0xc99a45);
  p.pan([[-0.1, 1.12, -0.05], [0.1, 1.1, -0.06], [0.08, 1.12, 0.09], [-0.08, 1.14, 0.08]], 0x2a1d12);
  return p;
}

const peauDe = (p: Pliage) => new Peau(p).geo;
export class Alentours {
  readonly objet = new THREE.Group();
  private readonly fleurs: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly nid: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** La peau de l'eau, vue de tout près ou de dessous. */
  private readonly eau: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly repos: Float32Array;
  constructor() {
    this.fleurs = new THREE.InstancedMesh(peauDe(fleur()), papier({ transparent: false }), 160);
    this.nid = new THREE.Mesh(peauDe(souche()), papier({ transparent: false }));
    const n = 26;
    const q = new Pliage();
    // Des mailles fines au milieu, larges au loin.
    const etire = (i: number) => { const u = (i / n) * 2 - 1; return Math.sign(u) * (5 * Math.abs(u) + 75 * Math.abs(u) ** 4); };
    const g = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => q.point([etire(i), 0, etire(j)])));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { q.tri(g[i][j], g[i + 1][j], g[i][j + 1], 0x9fc0c4); q.tri(g[i + 1][j], g[i + 1][j + 1], g[i][j + 1], 0x8db2b8); }
    this.eau = new THREE.Mesh(peauDe(q), papier({ depthWrite: false }, 0.02, 0.25));
    this.repos = (this.eau.geometry.attributes.position.array as Float32Array).slice();
    this.eau.renderOrder = 6;
    for (const x of [this.fleurs, this.nid, this.eau]) { x.frustumCulled = false; x.visible = false; this.objet.add(x); }
  }
  maj(o: { k: number; lumiere: Record<string, THREE.IUniform>; fleurs: { p: THREE.Vector3; h: number; cap: number }[]; nid: THREE.Vector3 | null; eau: { p: THREE.Vector3; e: number; n: number; f: number; houle: (e: number, n: number) => number } | null }): void {
    this.fleurs.visible = o.fleurs.length > 0;
    if (this.fleurs.visible) {
      const [M, Y] = [new THREE.Matrix4(), new THREE.Vector3(0, 1, 0)];
      this.fleurs.count = Math.min(160, o.fleurs.length);
      for (let i = 0; i < this.fleurs.count; i++) {
        const { p, h, cap } = o.fleurs[i];
        // La tige suit la hauteur ; la corolle garde sa taille : cinq centimètres et demi.
        this.fleurs.setMatrixAt(i, M.makeRotationAxis(Y, cap).scale(new THREE.Vector3(0.32 * o.k, h * o.k, 0.32 * o.k)).setPosition(p));
      }
      this.fleurs.instanceMatrix.needsUpdate = true;
      eclairerPapier(this.fleurs.material.uniforms, o.lumiere, 1);
    }
    this.nid.visible = !!o.nid;
    if (o.nid) {
      // L'entrée est au lieu du nid : le tronc est derrière elle, au nord.
      this.nid.position.copy(o.nid).add(new THREE.Vector3(0, 0, -0.17 * o.k));
      this.nid.scale.setScalar(o.k);
      eclairerPapier(this.nid.material.uniforms, o.lumiere, 1);
    }
    this.eau.visible = !!o.eau && o.eau.f > 0.01;
    if (o.eau && this.eau.visible) {
      const a = this.eau.geometry.attributes.position as THREE.BufferAttribute;
      const t = a.array as Float32Array;
      for (let i = 0; i < t.length; i += 3) t[i + 1] = o.eau.houle(o.eau.e + this.repos[i], o.eau.n - this.repos[i + 2]);
      a.needsUpdate = true;
      this.eau.position.copy(o.eau.p);
      this.eau.scale.setScalar(o.k);
      eclairerPapier(this.eau.material.uniforms, o.lumiere, 0.34 * o.eau.f);
    }
  }
}
