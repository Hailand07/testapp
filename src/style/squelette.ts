/**
 * Un corps humain fait de facettes, tenu par des os, et des mouvements humains.
 * Aucun affichage ici. Repère des fichiers : y vers le haut, il regarde vers +z ; à la sortie, il regarde vers +x comme tout ce qui est plié.
 * Mouvements : captures de vraies personnes (base CMU, usage libre) et animations de Quaternius (CC0, par Mesh2Motion). Corps : MakeHuman (CC0), pliés par `outils/corps.py`.
 */
import { Maniement } from './maniement';
import { Pliage, type P3 } from './pliage';

export interface Clip { duree: number; images: number; boucle: boolean; os: number[]; bassin: number; vitesse?: number; phase?: number; /** Où il est assis ; où il quitte le sol et le retrouve (0 à 1) ; de combien il recule en s'asseyant. */ assis?: number; depart?: number; arrivee?: number; recul?: number; /** Se retourner : de combien (rad, vers sa gauche), et la part du tour faite à chaque image. S'arrêter : l'allure qui reste (hauteurs de bassin par seconde). */ angle?: number; courbe?: number[] }
interface Tete { os: string[]; parent: number[]; haut: number; repos: number[][]; clips: Record<string, Clip> }
/** Une personne : la place de ses sommets, ses os, le centre et le rayon de ses yeux ; en plus, ses cheveux. */
interface Def { nom: string; haut: number; plus: number; facettes: number; yeux: number[][]; os: number[][]; p: number; o: number; w: number; t: number; g: number; /** Un corps lisse : l'ombre douce de chaque creux. */ c?: number; large?: number }
/** Ce que tous partagent : le dessin des facettes, qui tient quoi, comment les paupières se ferment (`clin`), où sont les yeux parmi les sommets (`oeil` : début, combien chacun, combien tournent). */
interface Commun { sommets: number; facettes: number; clin: number[][]; oeil: [number, number, number]; o: number; w: number; t: number; g: number; /** Où chaque coin de facette lit ses images. */ u?: number; /** La couleur moyenne de chaque facette. */ k?: number }

/** Ce que porte une facette : la peau, l'œil, l'habit… La couleur vient de la personne. */
export const PEAU = 0, LEVRES = 1, BLANC = 2, IRIS = 3, SOURCIL = 4, CHEVEUX = 5, TISSU = 6, BORD = 7, CEINTURE = 8, PARURE = 9, PUPILLE = 10, CIL = 11, NARINE = 12, BOUCHE = 13, CREUX = 14, LINGE_HAUT = 15, LINGE_BAS = 16, REFLET = 17, CAPE = 18, GALON = 19, ONGLE = 20;

const lire = <T>(b: ArrayBuffer): { tete: T; debut: number } => {
  const n = new DataView(b).getUint32(0, true);
  return { tete: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as T, debut: 4 + n };
};

/** Une pose : la rotation de chaque os dans son parent, et la place du bassin (1 = sa hauteur debout). */
export class Pose {
  readonly q: Float32Array;
  readonly b = new Float32Array(3);
  constructor(readonly n: number) { this.q = new Float32Array(n * 4); for (let i = 3; i < n * 4; i += 4) this.q[i] = 1; }
  copier(p: Pose): this { this.q.set(p.q); this.b.set(p.b); return this; }
  /** Va vers une autre pose ; `masque` dit pour chaque os de combien. */
  vers(p: Pose, k: number, masque?: Float32Array): this {
    if (k <= 0) return this;
    const [A, B] = [this.q, p.q];
    for (let i = 0; i < this.n; i++) {
      const w = masque ? k * masque[i] : k;
      if (w <= 0) continue;
      const j = i * 4;
      const s = A[j] * B[j] + A[j + 1] * B[j + 1] + A[j + 2] * B[j + 2] + A[j + 3] * B[j + 3] < 0 ? -w : w;
      let l = 0;
      for (let c = j; c < j + 4; c++) { A[c] = A[c] * (1 - w) + B[c] * s; l += A[c] * A[c]; }
      l = 1 / Math.sqrt(l);
      for (let c = j; c < j + 4; c++) A[c] *= l;
    }
    const w = masque ? k * masque[0] : k;
    for (let c = 0; c < 3; c++) this.b[c] += (p.b[c] - this.b[c]) * w;
    return this;
  }
}

export class Mouvements {
  readonly os: string[]; readonly parent: number[]; readonly clips: Record<string, Clip>;
  /** Rotation de chaque os au repos, dans le monde. */
  readonly repos: Float32Array;
  private data: Int16Array;
  /** Les mains sur une arme courte. */ maniement!: Maniement;
  constructor(b: ArrayBuffer) {
    const { tete, debut } = lire<Tete>(b);
    this.os = tete.os; this.parent = tete.parent; this.clips = tete.clips;
    this.repos = new Float32Array(tete.repos.flatMap((r) => r.slice(3)));
    this.data = new Int16Array(b.slice(debut));
  }
  pose(): Pose { return new Pose(this.os.length); }
  /** La pose d'un mouvement à l'instant `f` (0 à 1 ; un mouvement en boucle se répète). */
  lire(nom: string, f: number, r: Pose): Pose {
    const c = this.clips[nom];
    const u = (c.boucle ? f - Math.floor(f) : Math.min(1, Math.max(0, f))) * (c.images - 1);
    const i = Math.min(c.images - 2, Math.floor(u)), k = u - i, D = this.data;
    for (let o = 0; o < c.os.length; o++) {
      const d = c.os[o], j = o * 4;
      if (d < 0) { for (let s = 0; s < 4; s++) r.q[j + s] = D[-1 - d + s] / 32767; continue; }
      let l = 0;
      for (let s = 0; s < 4; s++) { const a = D[d + i * 4 + s]; const v = a + (D[d + i * 4 + 4 + s] - a) * k; r.q[j + s] = v; l += v * v; }
      l = 1 / Math.sqrt(l);
      for (let s = 0; s < 4; s++) r.q[j + s] *= l;
    }
    for (let s = 0; s < 3; s++) { const a = D[c.bassin + i * 3 + s]; r.b[s] = (a + (D[c.bassin + i * 3 + 3 + s] - a) * k) * 2 / 32767; }
    return r;
  }
  /** Quels os suivent une branche : 1 pour elle et ce qu'elle porte. */
  branche(...racines: string[]): Float32Array {
    const m = new Float32Array(this.os.length);
    this.os.forEach((o, i) => { m[i] = racines.includes(o) || (this.parent[i] >= 0 && m[this.parent[i]]) ? 1 : 0; });
    return m;
  }
}

/** Produit de deux rotations. */
const mul = (A: ArrayLike<number>, a: number, B: ArrayLike<number>, b: number, R: Float32Array, r: number): void => {
  const [x, y, z, w, X, Y, Z, W] = [A[a], A[a + 1], A[a + 2], A[a + 3], B[b], B[b + 1], B[b + 2], B[b + 3]];
  R[r] = w * X + x * W + y * Z - z * Y; R[r + 1] = w * Y - x * Z + y * W + z * X; R[r + 2] = w * Z + x * Y - y * X + z * W; R[r + 3] = w * W - x * X - y * Y - z * Z;
};

/** Ce que l'on ajoute à un corps (manteau, ramure) : des points au repos ; `sommets` reçoit les os qui tiennent chacun. */
export interface Greffe { points: P3[]; facettes: { a: number; b: number; c: number; couleur: number }[] }

/** Pour chaque facette, les côtés où la surface ne plie presque pas (voir `Facette.lisse`). Un changement de matière se trace toujours. */
export function lisser(p: ArrayLike<number>, tris: ArrayLike<number>, genres: ArrayLike<number>, seuil = 20): Uint8Array {
  const r = new Uint8Array(genres.length), vus = new Map<number, [number, number]>(), n: P3[] = [], min = Math.cos((seuil * Math.PI) / 180);
  for (let i = 0; i < genres.length; i++) {
    const [a, b, c] = [0, 1, 2].map((s) => tris[i * 3 + s] * 3);
    const u = [0, 1, 2].map((s) => p[b + s] - p[a + s]), v = [0, 1, 2].map((s) => p[c + s] - p[a + s]);
    const k: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...k) || 1;
    n.push([k[0] / l, k[1] / l, k[2] / l]);
    for (let s = 0; s < 3; s++) {
      const [x, y] = [tris[i * 3 + ((s + 1) % 3)], tris[i * 3 + ((s + 2) % 3)]], cle = Math.min(x, y) * 65536 + Math.max(x, y), w = vus.get(cle);
      if (!w) { vus.set(cle, [i, s]); continue; }
      const m = n[w[0]];
      if (genres[w[0]] === genres[i] && m[0] * n[i][0] + m[1] * n[i][1] + m[2] * n[i][2] > min) { r[i] |= 1 << s; r[w[0]] |= 1 << w[1]; }
    }
  }
  return r;
}

export class Corps {
  readonly nom: string;
  /** Hauteur debout (m), et hauteur du bassin. */
  readonly haut: number; readonly bassin: number;
  readonly genres: Uint8Array;
  readonly tris: Uint16Array;
  /** Os principal de chaque facette. */
  readonly porteur: Uint8Array;
  readonly p: Float32Array; private o: Uint8Array; private w: Uint8Array;
  private joints: Float32Array;
  /** Ce qui sépare le repos de ce corps (bras à demi baissés) de celui du squelette (bras en croix). */
  private pli: Float32Array;
  /** Après les os, des aides : l'épaule, à mi-chemin entre clavicule et bras ; l'avant-bras, qui prend la moitié de la torsion du poignet ; le haut du bras, qui suit le bras mais presque pas quand il tourne sur lui-même. `part` : ce qu'il garde de cette torsion. */
  private aides: { sorte: 'epaule' | 'torsion' | 'haut'; part: number; a: number; b: number; axe: P3 }[];
  /** Rotation et place de chaque os dans la pose courante, puis ce qui mène du repos à la pose. */
  readonly tourne: Float32Array; readonly ou: Float32Array;
  private m: Float32Array; private delta: Float32Array;
  /** Combien de sommets et de facettes font le corps ; ce qui suit est sa coiffure. */
  readonly peau: number; readonly facettes: number;
  /** Un corps lisse : pour chaque point de la peau, la lumière qui entre (255 : tout) ; et où commencent les yeux. */ readonly creux: Uint8Array | null = null; readonly oeil0: number;
  /** Un corps qui porte ses images (peau et habits photographiés) : où chaque coin de facette les lit (0 à 65535). */ readonly images: Uint16Array | null = null; /** La même chose en papier plié : une couleur par facette. */ readonly teintes: Uint8Array | null = null;
  /** De combien ses habits élargissent ses hanches (m) : l'étui et la poche passent par-dessus. */ readonly large: number = 0;
  /** Place des sommets au repos, puis la même, paupières et regard compris. */
  private base: Float32Array;
  private clin: Float32Array; private oeil: [number, number, number]; private yeux_: number[][];
  constructor(readonly mv: Mouvements, b: ArrayBuffer, debut: number, c: Commun, d: Def) {
    const N = mv.os.length;
    this.nom = d.nom; this.haut = d.haut; this.bassin = d.os[0][1];
    const n = c.sommets + d.plus;
    this.peau = c.sommets; this.facettes = c.facettes; this.oeil0 = c.oeil[0]; if (d.c !== undefined) this.creux = new Uint8Array(b.slice(debut + d.c, debut + d.c + c.sommets + d.plus));
    this.p = Float32Array.from(new Int16Array(b.slice(debut + d.p, debut + d.p + n * 6)), (v) => (v * 2) / 32767); this.base = this.p.slice();
    const suite = (x: number, l: number, y: number, m: number) => { const r = new Uint8Array(l + m); r.set(new Uint8Array(b, debut + x, l)); r.set(new Uint8Array(b, debut + y, m), l); return r; };
    this.o = suite(c.o, c.sommets * 4, d.o, d.plus * 4); this.w = suite(c.w, c.sommets * 4, d.w, d.plus * 4);
    this.tris = new Uint16Array(suite(c.t, c.facettes * 6, d.t, d.facettes * 6).buffer); this.genres = suite(c.g, c.facettes, d.g, d.facettes);
    this.large = d.large ?? 0; if (c.u !== undefined) this.images = new Uint16Array(b.slice(debut + c.u, debut + c.u + c.facettes * 12));
    if (c.k !== undefined) this.teintes = new Uint8Array(b.slice(debut + c.k, debut + c.k + c.facettes * 3));
    this.clin = new Float32Array(c.clin.flat()); this.oeil = c.oeil; this.yeux_ = d.yeux;
    this.joints = new Float32Array(d.os.flatMap((x) => x.slice(0, 3))); this.pli = new Float32Array(d.os.flatMap((x) => x.slice(3)));
    const os = (n: string) => mv.os.indexOf(n), J = (n: string) => this.repos(n);
    const aide = (sorte: 'epaule' | 'torsion' | 'haut', a: string, b: string, bout: string, part: number) => ['l', 'r'].map((c) => { const [x, y] = [J(`${sorte === 'torsion' ? a : b}_${c}`), J(`${bout}_${c}`)], v = [y[0] - x[0], y[1] - x[1], y[2] - x[2]], l = Math.hypot(v[0], v[1], v[2]); return { sorte, part, a: os(`${a}_${c}`), b: os(`${b}_${c}`), axe: [v[0] / l, v[1] / l, v[2] / l] as P3 }; });
    this.aides = [...aide('epaule', 'clavicle', 'upperarm', 'lowerarm', 0), ...aide('torsion', 'lowerarm', 'hand', 'hand', 0.5), ...aide('haut', 'clavicle', 'upperarm', 'lowerarm', 0.3)];
    this.porteur = new Uint8Array(c.facettes + d.facettes).map((_, i) => { const q = this.o[this.tris[i * 3] * 4]; if (q < N) return q; const x = this.aides[q - N]; return x.sorte === 'torsion' ? x.a : x.b; });
    this.tourne = new Float32Array(N * 4); this.ou = new Float32Array(N * 3); this.m = new Float32Array((N + this.aides.length) * 12); this.delta = new Float32Array(N * 4);
  }
  /** Les os prennent la pose. */
  prendre(p: Pose): void {
    const { parent, repos } = this.mv;
    const { tourne: T, ou: O, joints: J, m, delta: D } = this;
    const [d, inv] = [new Float32Array(4), new Float32Array(4)];
    const matrice = (k: number, x: number, y: number, z: number, w: number, o: number, j: number): void => {
      m[k] = 1 - 2 * (y * y + z * z); m[k + 1] = 2 * (x * y - z * w); m[k + 2] = 2 * (x * z + y * w);
      m[k + 4] = 2 * (x * y + z * w); m[k + 5] = 1 - 2 * (x * x + z * z); m[k + 6] = 2 * (y * z - x * w);
      m[k + 8] = 2 * (x * z - y * w); m[k + 9] = 2 * (y * z + x * w); m[k + 10] = 1 - 2 * (x * x + y * y);
      for (let s = 0; s < 3; s++) m[k + s * 4 + 3] = O[o + s] - (m[k + s * 4] * J[j] + m[k + s * 4 + 1] * J[j + 1] + m[k + s * 4 + 2] * J[j + 2]);
    };
    for (let i = 0; i < parent.length; i++) {
      const [q, a, t, k] = [parent[i], i * 4, i * 3, i * 12];
      if (q < 0) { for (let s = 0; s < 4; s++) T[a + s] = p.q[a + s]; for (let s = 0; s < 3; s++) O[t + s] = p.b[s] * this.bassin; }
      else {
        mul(T, q * 4, p.q, a, T, a);
        const [K, x, y, z] = [q * 12, J[t] - J[q * 3], J[t + 1] - J[q * 3 + 1], J[t + 2] - J[q * 3 + 2]];
        for (let s = 0; s < 3; s++) O[t + s] = O[q * 3 + s] + m[K + s * 4] * x + m[K + s * 4 + 1] * y + m[K + s * 4 + 2] * z;
      }
      for (let s = 0; s < 3; s++) inv[s] = -repos[a + s];
      inv[3] = repos[a + 3];
      mul(T, a, inv, 0, d, 0);
      mul(d, 0, this.pli, a, D, a);
      matrice(k, D[a], D[a + 1], D[a + 2], D[a + 3], t, t);
    }
    this.aides.forEach(({ a, b, axe, part, sorte }, i) => {
      const [A, B, k] = [a * 4, b * 4, (parent.length + i) * 12];
      for (let s = 0; s < 3; s++) inv[s] = -D[A + s];
      inv[3] = D[A + 3]; mul(inv, 0, D, B, d, 0);
      // Combien l'os tourne sur lui-même par rapport à celui qui le porte. L'avant-bras en prend une part ; le haut du bras et l'épaule s'en défont.
      const v = d[0] * axe[0] + d[1] * axe[1] + d[2] * axe[2], an = Math.atan2(d[3] < 0 ? -v : v, Math.abs(d[3])) * (sorte === 'torsion' ? part : part - 1), s = Math.sin(an);
      inv[0] = axe[0] * s; inv[1] = axe[1] * s; inv[2] = axe[2] * s; inv[3] = Math.cos(an);
      mul(D, sorte === 'torsion' ? A : B, inv, 0, d, 0);
      if (sorte === 'epaule') { const s = D[A] * d[0] + D[A + 1] * d[1] + D[A + 2] * d[2] + D[A + 3] * d[3] < 0 ? -1 : 1; for (let c = 0; c < 4; c++) d[c] = D[A + c] + s * d[c]; }
      const l = 1 / Math.hypot(d[0], d[1], d[2], d[3]), j = (sorte === 'torsion' ? a : b) * 3;
      matrice(k, d[0] * l, d[1] * l, d[2] * l, d[3] * l, j, j);
    });
  }
  /** Les os qui tiennent un sommet, et de combien. */
  tenu(i: number): [number, number][] { const r: [number, number][] = []; for (let j = i * 4; j < i * 4 + 4; j++) if (this.w[j]) r.push([this.o[j], this.w[j] / 255]); return r; }
  /** La même chose pour un point tenu par plusieurs os, écrite dans `vers` sans rien créer : les étoffes en demandent des centaines par image. */
  porter(os: [number, number][], x: number, y: number, z: number, k: number, monte: number, vers: Float32Array, a: number): void {
    const m = this.m; let X = 0, Y = 0, Z = 0;
    for (let i = 0; i < os.length; i++) {
      const o = os[i][0] * 12, w = os[i][1] * k;
      X += (m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11]) * w; Y += (m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7]) * w; Z -= (m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3]) * w;
    }
    vers[a] = X; vers[a + 1] = Y + monte; vers[a + 2] = Z;
  }
  /** Où va un point du repos quand il suit un os (repère de sortie : il regarde vers +x). */
  suivre(os: number, x: number, y: number, z: number): P3 {
    const k = os * 12, m = this.m;
    return [m[k + 8] * x + m[k + 9] * y + m[k + 10] * z + m[k + 11], m[k + 4] * x + m[k + 5] * y + m[k + 6] * z + m[k + 7], -(m[k] * x + m[k + 1] * y + m[k + 2] * z + m[k + 3])];
  }
  /** La place d'une articulation, dans le même repère. */
  joint(nom: string): P3 { const t = this.mv.os.indexOf(nom) * 3; return [this.ou[t + 2], this.ou[t + 1], -this.ou[t]]; }
  /** Un point à côté d'un os, donné dans le repère du squelette bras en croix (`avance`), là où la pose l'emmène. */
  pres(nom: string, [x, y, z]: P3): P3 {
    const i = this.mv.os.indexOf(nom), J = this.repos(nom), [a, b, c, w] = [-this.pli[i * 4], -this.pli[i * 4 + 1], -this.pli[i * 4 + 2], this.pli[i * 4 + 3]];
    const [u, v, n] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)];
    return this.suivre(i, J[0] + x + w * u + b * n - c * v, J[1] + y + w * v + c * u - a * n, J[2] + z + w * n + a * v - b * u);
  }
  /** L'œil droit, au repos (repère des os) : celui qui vise. */
  get oeilDroit(): P3 { const y = this.yeux_.find((q) => q[0] < 0) ?? this.yeux_[0]; return [y[0], y[1], y[2]]; }
  /** Le rayon moyen de ce que cet os porte, autour de la ligne qui le mène au suivant (m) : la grosseur d'une phalange. */
  grosseur(nom: string): number {
    const i = this.mv.os.indexOf(nom), A = this.repos(nom), fils = this.mv.parent.indexOf(i), B = fils >= 0 ? this.repos(this.mv.os[fils]) : A.map((x, s) => 2 * x - this.joints[this.mv.parent[i] * 3 + s]), u = A.map((x, s) => B[s] - x), l = Math.hypot(...u); let n = 0, som = 0;
    for (let v = 0; v < this.peau; v++) if (this.o[v * 4] === i) { const w = A.map((x, s) => this.p[v * 3 + s] - x), t = (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / l; som += Math.sqrt(Math.max(0, w[0] ** 2 + w[1] ** 2 + w[2] ** 2 - t * t)); n++; } return n ? som / n : 0.008;
  }
  repos(nom: string): P3 { const t = this.mv.os.indexOf(nom) * 3; return [this.joints[t], this.joints[t + 1], this.joints[t + 2]]; }

  /** Un pliage vide aux facettes de ce corps ; `sommets` le remplit ensuite à chaque image. */
  patron(couleur: (i: number) => number, greffe?: Greffe, garde: (i: number) => boolean = () => true): Pliage {
    const p = new Pliage();
    const n = this.p.length / 3;
    p.points = Array.from({ length: n + (greffe?.points.length ?? 0) }, (): P3 => [0, 0, 0]);
    // Deux matières de même couleur ne se séparent pas d'un trait.
    const teintes = Array.from(this.genres, (_, i) => couleur(i)), lisse = lisser(this.p, this.tris, this.teintes ? /* Des couleurs tirées d'une photo varient d'une facette à l'autre : seul un changement de matière se trace. */ this.genres : teintes);
    for (let i = 0; i < teintes.length; i++) if (garde(i)) p.facettes.push({ a: this.tris[i * 3], b: this.tris[i * 3 + 1], c: this.tris[i * 3 + 2], couleur: teintes[i], lisse: lisse[i] });
    for (const f of greffe?.facettes ?? []) p.facettes.push({ ...f, a: f.a + n, b: f.b + n, c: f.c + n });
    return p;
  }
  /** Yeux ouverts (1) ou fermés (0) ; où ils regardent, par rapport au visage (radians : vers sa gauche, vers le haut). */
  yeux = 1;
  regard: [number, number] = [0, 0];
  private vus = [1, 0, 0];
  private visage(): void {
    const { base: B, p: P, clin: C, oeil: [debut, chacun, tournent], vus } = this, [l, h] = this.regard;
    if (Math.abs(vus[0] - this.yeux) + Math.abs(vus[1] - l) + Math.abs(vus[2] - h) < 1e-3) return;
    this.vus = [this.yeux, l, h];
    const f = (1 - this.yeux) * this.haut / 1.66;
    for (let i = 0; i < C.length; i += 4) for (let s = 0; s < 3; s++) P[C[i] * 3 + s] = B[C[i] * 3 + s] + C[i + 1 + s] * f;
    const [cl, sl, ch, sh] = [Math.cos(l), Math.sin(l), Math.cos(h), Math.sin(h)];
    this.yeux_.forEach(([x, y, z], e) => {
      for (let i = debut + e * chacun; i < debut + e * chacun + tournent; i++) {
        const [a, b, c] = [B[i * 3] - x, B[i * 3 + 1] - y, B[i * 3 + 2] - z];
        const [v, w] = [b * ch + c * sh, c * ch - b * sh];
        P[i * 3] = x + a * cl + w * sl; P[i * 3 + 1] = y + v; P[i * 3 + 2] = z + w * cl - a * sl;
      }
    });
  }
  sommets(p: Pliage, k = 1, greffe?: { os: [number, number][][]; points: P3[] }): Pliage {
    this.visage();
    const { p: S, o, w, m } = this;
    const n = S.length / 3;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [S[i * 3], S[i * 3 + 1], S[i * 3 + 2]];
      let [X, Y, Z] = [0, 0, 0];
      for (let j = i * 4; j < i * 4 + 4; j++) {
        if (!w[j]) break;
        const [q, c] = [w[j] / 255, o[j] * 12];
        X += q * (m[c] * x + m[c + 1] * y + m[c + 2] * z + m[c + 3]); Y += q * (m[c + 4] * x + m[c + 5] * y + m[c + 6] * z + m[c + 7]); Z += q * (m[c + 8] * x + m[c + 9] * y + m[c + 10] * z + m[c + 11]);
      }
      const r = p.points[i]; r[0] = Z * k; r[1] = Y * k; r[2] = -X * k;
    }
    greffe?.points.forEach(([x, y, z], i) => {
      const r = p.points[n + i]; r[0] = r[1] = r[2] = 0;
      for (const [c, q] of greffe.os[i]) { const v = this.suivre(c, x, y, z); r[0] += v[0] * q * k; r[1] += v[1] * q * k; r[2] += v[2] * q * k; }
    });
    return p;
  }
}

export interface Humanite { mv: Mouvements; corps: Record<string, Corps>; /** Les mêmes personnes, en corps lisse (essai). */ lisses?: Record<string, Corps>; /** Un personnage tout fait, avec ses images (essai). */ autres?: Record<string, Corps> }
const gens = (mv: Mouvements, b: ArrayBuffer): Record<string, Corps> => { const { tete, debut } = lire<{ commun: Commun; gens: Def[] }>(b); return Object.fromEntries(tete.gens.map((d) => [d.nom, new Corps(mv, b, debut, tete.commun, d)])); };
export function ouvrir(mouvements: ArrayBuffer, corps: ArrayBuffer, maniement: ArrayBuffer): Humanite {
  const mv = new Mouvements(mouvements); mv.maniement = new Maniement(maniement);
  return { mv, corps: gens(mv, corps) };
}
/** Les corps lisses, à part : ils sont plus lourds et encore à l'essai. */
/** Les mêmes personnes, la peau fine (`outils/blender/corps_lisse.py`). */
export const ouvrirLisses = (h: Humanite, b: ArrayBuffer): void => { h.lisses = gens(h.mv, b); };
/** Un personnage tout fait, attaché à notre squelette (`outils/blender/rocketbox.py`). */
export const ouvrirAutre = (h: Humanite, b: ArrayBuffer): void => { h.autres = { ...h.autres, ...gens(h.mv, b) }; };
export async function chargerLisses(h: Humanite, base = './corps/'): Promise<void> { const r = await fetch(base + 'corps-lisse.bin'); if (!r.ok) throw new Error(`corps-lisse.bin : ${r.status}`); ouvrirLisses(h, await r.arrayBuffer()); }
export async function charger(base = './corps/'): Promise<Humanite> {
  const [m, c, a] = await Promise.all(['mouvements.bin', 'corps.bin', 'maniement.bin'].map((f) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(`${f} : ${r.status}`); return r.arrayBuffer(); })));
  return ouvrir(m, c, a);
}
