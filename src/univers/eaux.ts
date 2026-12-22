import type { V3 } from './astres';
import { lireCarte, type Pluies } from './pluie';
import { R0 } from './relief';

/**
 * L'eau qui coule (VISION.md §11, phase 2). Sans affichage.
 *  - les chemins : outils/eaux.py a suivi la pente sur tout le vrai relief, case par case, jusqu'à la mer ou au fond d'un creux ;
 *    ils ne changent pas avec les lois, comme les vallées ne changent pas quand il cesse de pleuvoir ;
 *  - l'eau dedans : calculée ici, depuis la pluie. Elle s'ajoute vers l'aval, s'évapore en route, remplit les lacs
 *    jusqu'à ce qu'ils perdent autant qu'ils reçoivent, puis déborde. Sans pluie, les lits sont à sec.
 */
const LF = 7200;
const HF = 3600;
const AN = 3.15576e7;
/** Pente des berges : la largeur d'eau donne sa profondeur. */
export const BERGE = 0.06;
export const PLAINE = 0.008;

export interface Lac {
  nom: string;
  /** Case du point le plus bas. */
  x: number; y: number;
  /** Niveau où il déborde (m) et maille de rivière où part le trop-plein. */
  trop: number; sortie: number;
  /** Surface (km²) couverte à chaque niveau (m). */
  niveaux: number[]; aires: number[];
  /** Tout ce qui coule vers lui, lui compris (km²). */
  bassin: number;
  /** Cases couvertes au plus haut : ligne, colonne, nombre. */
  cases: number[];
}
export interface Carnet { noeuds: number; debuts: number; lacs: Lac[] }
/** Ce que l'eau fait sous les lois du moment. */
export interface Flots {
  /** Débit (m³/s) et niveau de l'eau (m) à chaque maille de rivière. */
  debit: Float32Array; surface: Float32Array;
  /** Niveau de chaque lac (m) ; −1e5 : à sec. */
  lacs: Float32Array;
  /** Le même, sans l'érosion des seuils. */
  lacs0: Float32Array;
  /** Débit de chaque saison, rapporté à celui de l'année : quatre nombres par maille. */
  crues: Float32Array;
}
/** Le moment de l'année, pour les crues : le poids de chaque saison, et ce que cette année-ci a de plus ou de moins. */
export interface Moment { poids: number[]; annee: number }
/** Une nappe d'eau s'évapore plus qu'un sol : elle est plus sombre et n'est jamais à sec. */
const LIBRE = 1.4;
export const A_SEC = -1e5;

/** Demi-largeur d'une rivière (m) selon son débit : loi observée sur presque toutes les rivières. */
export const demiLargeur = (debit: number): number => 3.5 * Math.sqrt(Math.max(0, debit));
const lisse = (x: number) => x * x * (3 - 2 * x);
const alea = (i: number, k: number): number => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(k + 7, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 2147483648 - 1;
};
/** Une maille se plie en huit : les méandres sous la maille des données. */
export const PLIS = 8;

export class Eaux {
  readonly n: number;
  readonly lacs: Lac[];
  /** Position sur le globe lisse (m), maille d'aval (−1 : la fin), hauteur de l'eau d'une année ordinaire (m), chemin jusqu'à la fin (m). */
  readonly p: Float32Array;
  readonly aval: Int32Array;
  /** Le lit d'aujourd'hui ; celui d'après l'érosion (erosion.ts) se donne à `creuser` et à `poser`. */
  readonly lit: Float32Array;
  readonly chemin: Float32Array;
  /** Terre qui verse ici, et avec tout l'amont (km²). */
  readonly verse: Float32Array;
  readonly bassin: Float32Array;
  /** Lac où finit cette rivière (0 : aucun). */
  readonly fin: Uint8Array;
  readonly x: Int16Array;
  readonly y: Int16Array;
  private readonly cases: Int32Array;
  private readonly rangees = new Map<number, number[]>();

  constructor(gris: Uint8Array, carnet: Carnet) {
    const n = (this.n = carnet.noeuds);
    this.lacs = carnet.lacs;
    const d = carnet.debuts;
    this.x = new Int16Array(n);
    this.y = new Int16Array(n);
    this.aval = new Int32Array(n);
    this.lit = new Float32Array(n);
    this.verse = new Float32Array(n);
    this.bassin = new Float32Array(n);
    this.chemin = new Float32Array(n);
    this.fin = new Uint8Array(n);
    for (let i = 0, c = 0; i < n; i++) {
      const dir = gris[i];
      if (dir === 8) {
        const o = (k: number) => gris[4 * n + k * d + c];
        this.x[i] = o(0) + 256 * o(1);
        this.y[i] = o(2) + 256 * o(3);
        this.aval[i] = o(4) + 256 * o(5) + 65536 * o(6) - 1;
        this.fin[i] = o(7);
        c++;
      } else {
        const k = dir < 4 ? dir : dir + 1;
        this.x[i] = (this.x[i - 1] + (k % 3) - 1 + LF) % LF;
        this.y[i] = this.y[i - 1] + Math.floor(k / 3) - 1;
        this.aval[i] = i - 1;
      }
      const a = gris[n + i] * 256 + gris[2 * n + i] - 2048;
      this.lit[i] = a * (2 + 0.015 * Math.abs(a));
      this.bassin[i] = this.verse[i] = 2 ** (gris[3 * n + i] / 8) - 1;
    }
    for (let i = n - 1; i >= 0; i--) if (this.aval[i] >= 0) {
      this.bassin[this.aval[i]] += this.bassin[i];
      this.lit[this.aval[i]] = Math.min(this.lit[this.aval[i]], this.lit[i]);
    }
    this.p = this.placer();
    for (let i = 0; i < n; i++) if (this.aval[i] >= 0) this.chemin[i] = this.chemin[this.aval[i]] + this.ecart(i, this.aval[i]);
    this.cases = new Int32Array(1 << 21).fill(-1);
    for (let i = 0; i < n; i++) {
      let k = this.trou(this.x[i], this.y[i]);
      while (this.cases[k] >= 0) k = (k + 2) & (this.cases.length - 1);
      this.cases[k] = this.y[i] * LF + this.x[i];
      this.cases[k + 1] = i;
    }
    this.lacs.forEach((l, id) => {
      for (let k = 0; k < l.cases.length; k += 3) {
        const r = this.rangees.get(l.cases[k]) ?? [];
        r.push(l.cases[k + 1], l.cases[k + 1] + l.cases[k + 2], id);
        this.rangees.set(l.cases[k], r);
      }
    });
  }

  private ecart(i: number, j: number): number {
    const p = this.p;
    return Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
  }
  private trou(x: number, y: number): number {
    return ((Math.imul(y * LF + x, 0x9e3779b1) >>> 12) * 2) & ((1 << 21) - 1);
  }
  private trouver(x: number, y: number): number {
    const c = y * LF + ((x % LF) + LF) % LF;
    let k = this.trou(((x % LF) + LF) % LF, y);
    while (this.cases[k] >= 0) {
      if (this.cases[k] === c) return this.cases[k + 1];
      k = (k + 2) & (this.cases.length - 1);
    }
    return -1;
  }

  /** Les cases font des escaliers : on adoucit le tracé, chaque point tiré vers ses deux voisins. */
  private placer(): Float32Array {
    const n = this.n;
    let a = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      const [la, lo] = [Math.PI / 2 - ((this.y[i] + 0.5) * Math.PI) / HF, ((this.x[i] + 0.5) * 2 * Math.PI) / LF - Math.PI];
      a[3 * i] = R0 * Math.cos(la) * Math.cos(lo);
      a[3 * i + 1] = R0 * Math.sin(la);
      a[3 * i + 2] = -R0 * Math.cos(la) * Math.sin(lo);
    }
    for (let t = 0; t < 4; t++) {
      const b = a.slice();
      for (let i = 0; i < n - 1; i++) {
        const v = this.aval[i];
        if (v < 0 || this.aval[i + 1] !== i) continue;
        for (let k = 0; k < 3; k++) b[3 * i + k] = a[3 * i + k] / 2 + (a[3 * v + k] + a[3 * i + 3 + k]) / 4;
      }
      a = b;
    }
    return a;
  }

  /** Le point `k` (0 à PLIS) entre la maille `i` et son aval, méandres compris. */
  point(i: number, k: number, r: number[]): void {
    const p = this.p;
    const v = this.aval[i];
    const [b, c] = [3 * i, 3 * v];
    // Les voisins donnent la direction : la rivière tourne sans coude, un affluent rejoint le fleuve dans son sens.
    const a = this.aval[i + 1] === i ? b + 3 : b;
    const d = this.aval[v] >= 0 ? 3 * this.aval[v] : c;
    const t = k / PLIS;
    const [w0, w1, w2, w3] = [((-t + 2) * t - 1) * t * 0.5, ((3 * t - 5) * t * t + 2) * 0.5, ((-3 * t + 4) * t + 1) * t * 0.5, (t - 1) * t * t * 0.5];
    const [dx, dy, dz] = [p[c] - p[b], p[c + 1] - p[b + 1], p[c + 2] - p[b + 2]];
    // Un méandre ou deux, tirés d'une graine.
    const e = k === 0 || k === PLIS ? 0 : (0.09 * alea(i, 1) * Math.sin(Math.PI * t) + 0.075 * (alea(i, 2) > 0 ? 1 : -1) * Math.sin(2 * Math.PI * t)) / R0;
    r[0] = p[a] * w0 + p[b] * w1 + p[c] * w2 + p[d] * w3 + (dy * p[b + 2] - dz * p[b + 1]) * e;
    r[1] = p[a + 1] * w0 + p[b + 1] * w1 + p[c + 1] * w2 + p[d + 1] * w3 + (dz * p[b] - dx * p[b + 2]) * e;
    r[2] = p[a + 2] * w0 + p[b + 2] * w1 + p[c + 2] * w2 + p[d + 2] * w3 + (dx * p[b + 1] - dy * p[b]) * e;
  }

  /** Demi-largeur du lit que la rivière s'est creusé (m) : celui d'une pluie ordinaire. */
  creux(i: number): number {
    return demiLargeur(this.bassin[i] * 0.0095);
  }

  /** La vallée creusée par l'eau : rend l'altitude du sol en un point, près d'une rivière. */
  creuser(d: V3, h: number, lit = this.lit): number {
    const la = Math.asin(Math.max(-1, Math.min(1, d[1])));
    const x = Math.floor(((Math.atan2(-d[2], d[0]) + Math.PI) / (2 * Math.PI)) * LF);
    const y = Math.floor(((Math.PI / 2 - la) / Math.PI) * HF);
    const rx = Math.min(6, Math.ceil(1.1 / Math.max(0.15, Math.cos(la))));
    const [X, Y, Z] = [d[0] * R0, d[1] * R0, d[2] * R0];
    // La rivière la plus proche commande ; ses voisines ne comptent que près d'un confluent.
    let [m, pres, bord] = [0, Infinity, 0];
    let fort = 0;
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - rx; i <= x + rx; i++) {
      if (j < 0 || j >= HF) continue;
      const n = this.trouver(i, j);
      if (n < 0 || this.aval[n] < 0) continue;
      const v = this.aval[n];
      const p = this.p;
      // Plus la rivière coule bas sous les sommets, plus sa vallée s'évase : les versants tiennent, au lieu de tomber à pic.
      const large = Math.min(4600, Math.max(900 + 5 * Math.sqrt(this.bassin[n]), 2.6 * (h - lit[v])));
      const [a, b] = [3 * n, 3 * v];
      const long = this.chemin[n] - this.chemin[v] || 1;
      if (Math.hypot((p[a] + p[b]) / 2 - X, (p[a + 1] + p[b + 1]) / 2 - Y, (p[a + 2] + p[b + 2]) / 2 - Z) > large + long * 0.75) continue;
      let [D, T] = [Infinity, 0];
      this.point(n, 0, P);
      for (let k = 1; k <= PLIS; k++) {
        this.point(n, k, Q);
        const [ux, uy, uz] = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
        const t = Math.max(0, Math.min(1, ((X - P[0]) * ux + (Y - P[1]) * uy + (Z - P[2]) * uz) / (ux * ux + uy * uy + uz * uz || 1)));
        const e = Math.hypot(P[0] + ux * t - X, P[1] + uy * t - Y, P[2] + uz * t - Z);
        if (e < D) [D, T] = [e, (k - 1 + t) / PLIS];
        [P[0], P[1], P[2]] = Q;
      }
      if (D >= large) continue;
      const f = lisse(1 - D / large);
      fort = Math.max(fort, f);
      if (D < pres) {
        pres = D;
        const L = this.creux(n) * (1 - T) + this.creux(v) * T;
        bord = (D < L ? BERGE : PLAINE) * (D - L);
      }
      VUS[3 * m] = D;
      VUS[3 * m + 2] = f;
      VUS[3 * m + 1] = lit[n] * (1 - T) + lit[v] * T;
      m++;
    }
    if (!m) return h;
    let [s, w] = [0, 0];
    for (let k = 0; k < m; k++) {
      const q = ((pres + 30) / (VUS[3 * k] + 30)) ** 4 * VUS[3 * k + 2];
      s += q * VUS[3 * k + 1];
      w += q;
    }
    return h + (s / w + bord - h) * Math.min(1, fort * 1.12);
  }

  /** Le lac dont ce lieu fait partie quand il est plein, ou −1. */
  lacA(latitude: number, longitude: number): number {
    const r = this.rangees.get(Math.floor(((Math.PI / 2 - latitude) / Math.PI) * HF));
    if (!r) return -1;
    const x = Math.floor(((longitude + Math.PI) / (2 * Math.PI)) * LF);
    for (let k = 0; k < r.length; k += 3) if (x >= r[k] && x < r[k + 1]) return r[k + 2];
    return -1;
  }

  /** Fait couler la pluie jusqu'à l'équilibre. */
  couler(m: Pluies): Flots {
    const n = this.n;
    const [apport, soif] = [new Float32Array(n), new Float32Array(n)];
    const [debit, surface] = [new Float32Array(n), new Float32Array(n)];
    const ou = (x: number, y: number): [number, number] => [Math.PI / 2 - ((y + 0.5) * Math.PI) / HF, ((x + 0.5) * 2 * Math.PI) / LF - Math.PI];
    for (let i = 0; i < n; i++) {
      const [la, lo] = ou(this.x[i], this.y[i]);
      apport[i] = (lireCarte(m.ruisselle, la, lo) * this.verse[i] * 1000) / AN;
      // Ce que le soleil et le sable reprennent en route.
      const e = lireCarte(m.soif, la, lo) - lireCarte(m.annee, la, lo);
      soif[i] = this.aval[i] < 0 || e <= 0 ? 0 : (e / 1000 / AN) * (this.chemin[i] - this.chemin[this.aval[i]]) * 7 * 12;
    }
    const lacs = new Float32Array(this.lacs.length);
    const deborde = new Float32Array(this.lacs.length);
    const bilan = this.lacs.map((l) => {
      const [la, lo] = ou(l.x, l.y);
      return { net: lireCarte(m.annee, la, lo) - LIBRE * lireCarte(m.soif, la, lo), r: lireCarte(m.ruisselle, la, lo) };
    });
    // Un lac se jette dans une rivière qui mène à un autre lac : on recommence tant que ça change.
    for (let tour = 0; tour < 8; tour++) {
      debit.set(apport);
      this.lacs.forEach((l, k) => { if (l.sortie >= 0) debit[l.sortie] += deborde[k]; });
      const [recu, couvert] = [new Float32Array(lacs.length), new Float32Array(lacs.length)];
      for (let i = n - 1; i >= 0; i--) {
        debit[i] = Math.max(0, debit[i] - soif[i] * Math.sqrt(debit[i]));
        if (this.aval[i] >= 0) debit[this.aval[i]] += debit[i];
        else if (this.fin[i]) {
          recu[this.fin[i] - 1] += debit[i];
          couvert[this.fin[i] - 1] += this.bassin[i];
        }
      }
      let bouge = false;
      this.lacs.forEach((l, k) => {
        const A = l.aires[l.aires.length - 1];
        const { net, r } = bilan[k];
        // Les petits ruisseaux qui tombent droit dans le lac.
        const entre = recu[k] + (r * Math.max(0, l.bassin - couvert[k] - A) * 1000) / AN;
        const pris = (a: number) => (a * net * 1000) / AN;
        const plein = net >= 0 || entre + pris(A) >= 0;
        const aire = plein ? A : (entre * AN) / 1000 / -net;
        const sort = plein ? entre + pris(A) : 0;
        if (Math.abs(sort - deborde[k]) > 0.005 * (sort + 1)) bouge = true;
        deborde[k] = sort;
        if (plein) lacs[k] = l.trop;
        else if (aire < Math.max(1, A * 0.0005)) lacs[k] = A_SEC;
        else {
          let i = 1;
          while (i < l.aires.length - 1 && l.aires[i] < aire) i++;
          const t = Math.min(1, Math.max(0, (aire - l.aires[i - 1]) / Math.max(1e-6, l.aires[i] - l.aires[i - 1])));
          lacs[k] = l.niveaux[i - 1] + (l.niveaux[i] - l.niveaux[i - 1]) * t;
        }
      });
      if (!bouge) break;
    }
    return this.poser({ debit, surface, lacs, lacs0: lacs, crues: this.saisonner(m, apport, deborde) }, this.lit);
  }

  /** Pose l'eau dans ces lits. Moins d'eau : elle baisse dans le sien. Et elle descend toujours. */
  poser(f: Flots, lit: Float32Array): Flots {
    const surface = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const [L, w] = [this.creux(i), demiLargeur(f.debit[i])];
      surface[i] = lit[i] + (w < L ? BERGE : PLAINE) * (w - L);
    }
    for (let i = this.n - 1; i >= 0; i--) if (this.aval[i] >= 0) surface[this.aval[i]] = Math.min(surface[this.aval[i]], surface[i]);
    return { ...f, surface };
  }

  /** Les crues : chaque saison verse plus ou moins, et tout s'ajoute vers l'aval. Un lac plein rend une eau égale toute l'année. */
  private saisonner(m: Pluies, apport: Float32Array, deborde: Float32Array): Float32Array {
    const n = this.n;
    const r = new Float32Array(4 * n);
    for (let i = 0; i < n; i++) {
      const [la, lo] = [Math.PI / 2 - ((this.y[i] + 0.5) * Math.PI) / HF, ((this.x[i] + 0.5) * 2 * Math.PI) / LF - Math.PI];
      for (let s = 0; s < 4; s++) r[4 * i + s] = apport[i] * lireCarte(m.verse[s], la, lo);
    }
    this.lacs.forEach((l, k) => { if (l.sortie >= 0) for (let s = 0; s < 4; s++) r[4 * l.sortie + s] += deborde[k]; });
    for (let i = n - 1; i >= 0; i--) {
      const v = 4 * this.aval[i];
      const j = 4 * i;
      if (v >= 0) for (let s = 0; s < 4; s++) r[v + s] += r[j + s];
      const q = (r[j] + r[j + 1] + r[j + 2] + r[j + 3]) / 4;
      for (let s = 0; s < 4; s++) r[j + s] = q > 0 ? r[j + s] / q : 1;
    }
    return r;
  }

  /** De combien la rivière est plus forte ou plus faible que sa moyenne, en ce moment. */
  crue(i: number, f: Flots, t: Moment): number {
    let x = 0;
    for (let s = 0; s < 4; s++) x += f.crues[4 * i + s] * t.poids[s];
    return x * t.annee;
  }
  /** Niveau (m, depuis le bord du lit) d'une rivière large de 2 w dans un lit large de 2 L. */
  static berge(w: number, L: number): number {
    return (w < L ? BERGE : PLAINE) * (w - L);
  }

  /** Niveau de la rivière qui passe exactement ici (m), ou A_SEC. */
  riviereA(d: V3, flots: Flots, t?: Moment): number {
    const r = this.rive(d, flots, t);
    return r.dedans ? r.surface : A_SEC;
  }

  /** La rivière la plus proche de ce point, à quelques kilomètres près : niveau de l'eau, distance à la rive (m), débit ; `dedans` : ce point est dans son lit. */
  rive(d: V3, flots: Flots, moment?: Moment): { dedans: boolean; surface: number; loin: number; debit: number; sens: V3; /** Du lieu au milieu du lit (m), et sa demi-largeur. */ vers: V3; large: number } {
    const x = Math.floor(((Math.atan2(-d[2], d[0]) + Math.PI) / (2 * Math.PI)) * LF);
    const y = Math.floor(((Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, d[1])))) / Math.PI) * HF);
    const rx = Math.min(6, Math.ceil(1.1 / Math.max(0.15, Math.hypot(d[0], d[2]))));
    const r = { dedans: false, surface: A_SEC, loin: Infinity, debit: 0, sens: [0, 0, 0] as V3, vers: [0, 0, 0] as V3, large: 0 };
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - rx; i <= x + rx; i++) {
      const n = j < 0 || j >= HF ? -1 : this.trouver(i, j);
      if (n < 0 || this.aval[n] < 0 || flots.debit[n] < 0.4) continue;
      const v = this.aval[n];
      const debit = flots.debit[n] * (moment ? this.crue(n, flots, moment) : 1);
      const large = demiLargeur(debit);
      const L = this.creux(n);
      const plus = moment ? Eaux.berge(large, L) - Eaux.berge(demiLargeur(flots.debit[n]), L) : 0;
      this.point(n, 0, P);
      for (let k = 1; k <= PLIS; k++) {
        this.point(n, k, Q);
        const u = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
        const w = [d[0] * R0 - P[0], d[1] * R0 - P[1], d[2] * R0 - P[2]];
        const t = Math.max(0, Math.min(1, (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1)));
        const T = (k - 1 + t) / PLIS;
        const loin = Math.hypot(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t) - large * 1.3;
        const surface = flots.surface[n] * (1 - T) + flots.surface[v] * T + plus;
        // Dans deux lits à la fois, l'eau la plus haute compte ; hors de l'eau, la rive la plus proche.
        if (loin < 0 ? !r.dedans || surface > r.surface : !r.dedans && loin < r.loin) {
          [r.dedans, r.surface, r.loin, r.debit] = [loin < 0, surface, Math.max(0, loin), debit];
          r.sens = u as V3;
          [r.vers, r.large] = [[u[0] * t - w[0], u[1] * t - w[1], u[2] * t - w[2]], large * 1.3];
        }
        [P[0], P[1], P[2]] = Q;
      }
    }
    return r;
  }

  /** La plus grosse rivière à moins de `rayon` mètres d'un lieu, ou −1. */
  pres(latitude: number, longitude: number, rayon: number, debit: Float32Array): number {
    let r = -1;
    this.autour(latitude, longitude, rayon, (n) => { if (r < 0 || debit[n] > debit[r]) r = n; });
    return r;
  }

  /** La maille la plus proche parmi celles qui conviennent, ou −1. */
  proche(latitude: number, longitude: number, rayon: number, convient: (n: number) => boolean): number {
    let [r, pres] = [-1, Infinity];
    this.autour(latitude, longitude, rayon, (n, d) => { if (d < pres && convient(n)) [r, pres] = [n, d]; });
    return r;
  }

  private autour(latitude: number, longitude: number, rayon: number, f: (n: number, loin: number) => void): void {
    const [x, y] = [Math.floor(((longitude + Math.PI) / (2 * Math.PI)) * LF), Math.floor(((Math.PI / 2 - latitude) / Math.PI) * HF)];
    const [X, Y, Z] = [R0 * Math.cos(latitude) * Math.cos(longitude), R0 * Math.sin(latitude), -R0 * Math.cos(latitude) * Math.sin(longitude)];
    const ry = Math.ceil(rayon / 5560) + 1;
    const rx = Math.min(60, Math.ceil(ry / Math.max(0.1, Math.cos(latitude))));
    for (let j = Math.max(0, y - ry); j <= Math.min(HF - 1, y + ry); j++) for (let i = x - rx; i <= x + rx; i++) {
      const n = this.trouver(i, j);
      if (n < 0) continue;
      const d = Math.hypot(this.p[3 * n] - X, this.p[3 * n + 1] - Y, this.p[3 * n + 2] - Z);
      if (d < rayon) f(n, d);
    }
  }
}
const VUS = new Float64Array(384);
const P = [0, 0, 0];
const Q = [0, 0, 0];
