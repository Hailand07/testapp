import type { V3 } from './astres';

/**
 * Le relief de la Terre (VISION.md §11, phase 2). Sans affichage.
 *  - les altitudes réelles : ETOPO 2022 (NOAA, domaine public), tous les 37 km pour tout le globe, tous les 5,5 km
 *    par carreaux de 22,5° chargés quand on approche ;
 *  - en dessous de 5 km, un détail calculé depuis une graine : rugueux là où le vrai terrain l'est, plat en plaine,
 *    et freiné sur les pentes, comme le fait l'érosion.
 * Repère du globe : y vers le pôle Nord, x vers le méridien 0, z vers 90° ouest. Altitudes en mètres, 0 = la mer d'aujourd'hui.
 */
export const R0 = 6.371e6;
export const LG = 1080;
export const HG = 540;
/** Côté d'un carreau de données (points utiles) et nombre de points sur un tour. */
export const CARREAU = 450;
export const LF = 16 * CARREAU;
const HF = LF / 2;
/** En dessous de cet écart entre deux sommets (m), on lit les données fines. */
export const MAILLE_FINE = 20000;
/** Écart entre deux sommets au plus près (m) : le sol tel qu'on marche dessus. */
export const PAS = 1.6;
/** Premier pli du détail calculé (m) : la maille des données. */
const LAMBDA = 6000;
const GRAINE = 20260;

/** Lit une image d'altitudes (outils/relief.py) : |h| = 2 n + 0,015 n², octets hauts puis octets bas. */
export function decoder(gris: ArrayLike<number>, n: number): Float32Array {
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = gris[i] * 256 + gris[i + n] - 2048;
    h[i] = c * (2 + 0.015 * Math.abs(c));
  }
  return h;
}

/** Ce que l'érosion (erosion.ts) a changé à chaque région de 37 km : le déplacement de ses vallées (m), et la part disparue de ce qui les domine. */
export interface Usure { vallee: Float32Array; use: Float32Array; /** Le lit de chaque maille de rivière, après. */ lit?: Float32Array }
/** Le niveau des vallées autour de chaque région : le plus bas des alentours, adouci. */
export function basDe(t: Float32Array): Float32Array {
  const tour = (f: (x: number, y: number, k: number) => number, de: Float32Array, dep: number, fin: (x: number) => number) => {
    const r = new Float32Array(LG * HG);
    for (let j = 0; j < HG; j++) for (let i = 0; i < LG; i++) {
      let x = dep;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const y = Math.min(HG - 1, Math.max(0, j + b));
        x = f(x, de[y * LG + ((i + a + LG) % LG)], (a ? 1 : 2) * (b ? 1 : 2));
      }
      r[j * LG + i] = fin(x);
    }
    return r;
  };
  return tour((x, y, k) => x + (y * k) / 16, tour((x, y) => Math.min(x, y), t, Infinity, (x) => x), 0, (x) => x);
}
/** L'altitude `h` après l'érosion, au point (x, y) compté en régions. Sans érosion : `h`, exactement. */
export function sousUsure(e: Usure, bas: Float32Array, x: number, y: number, h: number): number {
  const [i, j] = [Math.round(x), Math.round(y)];
  const [u, v] = [x - i, y - j];
  const wx = [(0.5 - u) ** 2 / 2, 0.75 - u * u, (0.5 + u) ** 2 / 2];
  const wy = [(0.5 - v) ** 2 / 2, 0.75 - v * v, (0.5 + v) ** 2 / 2];
  let r = 0;
  for (let b = 0; b < 3; b++) {
    const l = Math.min(HG - 1, Math.max(0, j + b - 1)) * LG;
    for (let a = 0; a < 3; a++) {
      const c = l + ((i + a - 1 + LG) % LG);
      r += wx[a] * wy[b] * (e.vallee[c] - e.use[c] * (h - bas[c]));
    }
  }
  return h + r;
}

const L = [new Float64Array(4), new Float64Array(4)];
/** Moyenne pondérée très douce (B-spline), pour mesurer la rugosité. */
function lisser(w: Float64Array, t: number): void {
  w[0] = (1 - t) ** 3 / 6;
  w[1] = ((3 * t - 6) * t * t + 4) / 6;
  w[2] = (((-3 * t + 3) * t + 3) * t + 1) / 6;
  w[3] = (t * t * t) / 6;
}
const W = [new Float64Array(4), new Float64Array(4)];
/** Courbe qui passe par les points et ne casse pas aux mailles (Catmull-Rom). */
function poids(w: Float64Array, t: number): void {
  w[0] = ((-t + 2) * t - 1) * t * 0.5;
  w[1] = ((3 * t - 5) * t * t + 2) * 0.5;
  w[2] = ((-3 * t + 4) * t + 1) * t * 0.5;
  w[3] = (t - 1) * t * t * 0.5;
}

function hasard(x: number, y: number, z: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ GRAINE;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
const D = [0, 0, 0];
/** Bruit lissé entre −1 et 1, et sa pente dans D. */
function bruit(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k];
  const [a, b, c] = [u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10), w * w * w * (w * (w * 6 - 15) + 10)];
  const [da, db, dc] = [30 * u * u * (u * (u - 2) + 1), 30 * v * v * (v * (v - 2) + 1), 30 * w * w * (w * (w - 2) + 1)];
  const [p0, p1, p2, p3] = [hasard(i, j, k), hasard(i + 1, j, k), hasard(i, j + 1, k), hasard(i + 1, j + 1, k)];
  const [p4, p5, p6, p7] = [hasard(i, j, k + 1), hasard(i + 1, j, k + 1), hasard(i, j + 1, k + 1), hasard(i + 1, j + 1, k + 1)];
  const [k1, k2, k3] = [p1 - p0, p2 - p0, p4 - p0];
  const [k4, k5, k6] = [p0 - p1 - p2 + p3, p0 - p2 - p4 + p6, p0 - p1 - p4 + p5];
  const k7 = -p0 + p1 + p2 - p3 + p4 - p5 - p6 + p7;
  D[0] = da * (k1 + k4 * b + k6 * c + k7 * b * c);
  D[1] = db * (k2 + k5 * c + k4 * a + k7 * c * a);
  D[2] = dc * (k3 + k6 * a + k5 * b + k7 * a * b);
  return p0 + k1 * a + k2 * b + k3 * c + k4 * a * b + k5 * b * c + k6 * c * a + k7 * a * b * c;
}

/** Le détail sous la maille des données. `rug` : de combien le vrai terrain varie alentour (m) ; `maille` : écart entre sommets. */
export function detail(x: number, y: number, z: number, rug: number, maille: number): number {
  let h = 0;
  let [sx, sy, sz] = [0, 0, 0];
  const crete = Math.min(1, rug / 900);
  let A = 0.21 * rug + 2.5;
  for (let l = LAMBDA, n = 0; l > 2 * maille; l /= 2, n++) {
    let v = bruit(x / l + n * 17.3, y / l - n * 9.1, z / l + n * 5.7);
    // En montagne, les vagues douces deviennent des crêtes : deux versants et une arête.
    const s = v > 0 ? -1 : 1;
    const m = 1 - crete + 2 * crete * s;
    v = v * (1 - crete) + crete * (1 - 2 * Math.abs(v)) * 0.8;
    const p = (A / l) * m;
    sx += D[0] * p; sy += D[1] * p; sz += D[2] * p;
    h += (A * v * Math.min(1, l / (2 * maille) - 1)) / (1 + 0.8 * (sx * sx + sy * sy + sz * sz));
    A *= 0.5;
  }
  return h;
}

export class Relief {
  private readonly etages: { l: number; h: number; t: Float32Array }[] = [];
  private readonly fins = new Map<number, Float32Array | null>();
  /** Va chercher un carreau de données ; rend `null` s'il n'existe pas. */
  constructor(private readonly chercher: (nom: string) => Promise<Float32Array | null>) {}
  /** Change à chaque donnée qui arrive : ce qui a été posé sur l'ancien sol est à refaire. */
  version = 0;
  /** De même, mais une mue entière ne compte que pour un changement. */
  pose = 0;
  /** Prévenu à chaque nouvelle donnée, pour la partager. */
  arrivee: (nom: 'globe' | number, t: Float32Array) => void = () => {};

  /** Les vallées creusées par les rivières (eaux.ts), une fois leur carte arrivée. */
  creuser: ((d: V3, h: number, lit?: Float32Array) => number) | null = null;

  /** Ce que l'érosion a fait au sol ; rien : le relief d'aujourd'hui. */
  usure: Usure | null = null;
  private bas: Float32Array | null = null;
  /** Le sol d'avant, pendant qu'il se change en celui de `usure` : `mue` va de 0 à 1. */
  private avant: Usure | null = null;
  mue = 1;
  /** Pose une érosion : d'un coup, ou en douceur (faire alors avancer `muer`). */
  user(e: Usure | null, doux = false): void {
    [this.avant, this.usure, this.mue] = [this.usure, e, doux ? 0 : 1];
    this.version++;
    this.pose++;
  }
  muer(part: number): void {
    if (this.mue >= 1) return;
    this.mue = Math.min(1, this.mue + part);
    this.version++;
  }
  /** Ce même relief, arrêté à l'érosion d'aujourd'hui : pour l'univers jumeau. */
  fige(e = this.usure): Pick<Relief, 'a' | 'emergee' | 'version' | 'usure'> {
    let part = { mer: NaN, x: 0 };
    return {
      usure: e, version: 0,
      a: (la, lo, m = PAS) => this.altitude(direction(la, lo), m, e),
      emergee: (mer) => (part.mer === mer ? part : (part = { mer, x: this.partEmergee(mer, e) })).x,
    };
  }
  /** L'altitude qu'aura ce lieu à la fin de la mue. */
  terme(latitude: number, longitude: number, maille = PAS): number {
    return this.altitude(direction(latitude, longitude), maille, this.usure);
  }
  private apres(d: V3, h: number, e: Usure | null): number {
    if (!e || !this.etages.length) return h;
    this.bas ??= basDe(this.etages[0].t);
    const x = ((Math.atan2(-d[2], d[0]) + Math.PI) / (2 * Math.PI)) * LG - 0.5;
    return sousUsure(e, this.bas, x, ((Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, d[1])))) / Math.PI) * HG - 0.5, h);
  }
  /** Les altitudes du globe entier, érosion comprise. */
  globe(e = this.usure): Float32Array {
    const { t } = this.etages[0];
    if (!e) return t;
    const bas = (this.bas ??= basDe(t));
    return t.map((h, c) => h + e.vallee[c] - e.use[c] * (h - bas[c]));
  }

  get pret(): boolean {
    return this.etages.length > 0;
  }
  /** Les altitudes du globe entier, ligne par ligne depuis le pôle Nord ; puis les mêmes de plus en plus grossières. */
  get globes(): readonly { l: number; h: number; t: Float32Array }[] {
    return this.etages;
  }

  async charger(): Promise<void> {
    const t = await this.chercher('globe');
    if (t) this.poser(t);
  }
  recevoir(cle: number, t: Float32Array): void {
    this.fins.set(cle, t);
    this.version++;
    this.pose++;
    this.arrivee(cle, t);
  }
  poser(t: Float32Array): void {
    this.arrivee('globe', t);
    this.version++;
    let [l, h] = [LG, HG];
    this.etages.length = 0;
    this.etages.push({ l, h, t });
    // Des versions de plus en plus grossières, pour les grandes facettes vues de loin.
    while (h % 2 === 0 && h > 40) {
      const a = this.etages[this.etages.length - 1].t;
      const b = new Float32Array((l * h) / 4);
      for (let j = 0; j < h / 2; j++) for (let i = 0; i < l / 2; i++) {
        const k = 2 * j * l + 2 * i;
        b[(j * l) / 2 + i] = (a[k] + a[k + 1] + a[k + l] + a[k + l + 1]) / 4;
      }
      l /= 2; h /= 2;
      this.etages.push({ l, h, t: b });
    }
  }

  /** Demande les données d'une zone (radians) ; vrai quand tout est là. */
  demander(latitude: number, longitude: number, rayon: number): boolean {
    const marge = rayon + 0.004;
    const lat = (a: number) => Math.min(7, Math.max(0, Math.floor(((Math.PI / 2 - a) / Math.PI) * 8)));
    const [j0, j1] = [lat(latitude + marge), lat(latitude - marge)];
    const c = Math.cos(Math.min(Math.PI / 2, Math.abs(latitude) + marge));
    const dl = c < 0.02 || marge / c > Math.PI ? Math.PI : marge / c;
    const colonne = (a: number) => Math.floor(((a + Math.PI) / (2 * Math.PI)) * 16);
    let tout = true;
    for (let j = j0; j <= j1; j++) for (let i = colonne(longitude - dl), n = 0; i <= colonne(longitude + dl) && n < 16; i++, n++) {
      const x = ((i % 16) + 16) % 16;
      const cle = j * 16 + x;
      if (!this.fins.has(cle)) {
        this.fins.set(cle, null);
        this.chercher(`${x}-${j}`).then((t) => {
          if (t) this.recevoir(cle, t);
          // Coupure de réseau : on réessaiera ; en attendant, les données du globe suffisent.
          else setTimeout(() => this.fins.delete(cle), 15000);
        });
      }
      if (!this.fins.get(cle)) tout = false;
    }
    return tout;
  }

  private point(fin: boolean, e: { l: number; h: number; t: Float32Array }, i: number, j: number): number {
    if (!fin) {
      if (j < 0) { j = -1 - j; i += e.l / 2; } else if (j >= e.h) { j = 2 * e.h - 1 - j; i += e.l / 2; }
      return e.t[j * e.l + (((i % e.l) + e.l) % e.l)];
    }
    if (j < 0) { j = -1 - j; i += LF / 2; } else if (j >= HF) { j = 2 * HF - 1 - j; i += LF / 2; }
    i = ((i % LF) + LF) % LF;
    const [cx, cy] = [Math.floor(i / CARREAU), Math.floor(j / CARREAU)];
    const t = this.fins.get(cy * 16 + cx);
    if (t) return t[(j - cy * CARREAU + 1) * (CARREAU + 2) + i - cx * CARREAU + 1];
    // Donnée pas encore là : le globe entier, moins précis.
    const g = this.etages[0];
    return g.t[Math.min(g.h - 1, Math.floor((j * g.h) / HF)) * g.l + Math.floor((i * g.l) / LF)];
  }

  /** Altitude (m) dans une direction du globe, pour des sommets écartés de `maille` mètres. */
  altitude(d: V3, maille = PAS, e?: Usure | null): number {
    if (e !== undefined) return this.lire(d, maille, e);
    const h = this.lire(d, maille, this.usure);
    if (this.mue >= 1) return h;
    const a = this.lire(d, maille, this.avant);
    return a + (h - a) * this.mue;
  }
  private lire(d: V3, maille: number, usure: Usure | null): number {
    if (!this.pret) return 0;
    const fin = maille < MAILLE_FINE;
    let e = this.etages[0];
    if (!fin) for (const x of this.etages) if ((2 * Math.PI * R0) / x.l < maille * 0.8) e = x;
    const [l, h] = fin ? [LF, HF] : [e.l, e.h];
    const x = ((Math.atan2(-d[2], d[0]) + Math.PI) / (2 * Math.PI)) * l - 0.5;
    const y = ((Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, d[1])))) / Math.PI) * h - 0.5;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    poids(W[0], x - i);
    poids(W[1], y - j);
    lisser(L[0], x - i);
    lisser(L[1], y - j);
    let [r, m, m2] = [0, 0, 0];
    const o = this.point(fin, e, i, j);
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
      const v = this.point(fin, e, i + a - 1, j + b - 1) - o;
      r += v * W[0][a] * W[1][b];
      const w = L[0][a] * L[1][b];
      m += w * v;
      m2 += w * v * v;
    }
    r += o;
    if (!fin || maille * 2 >= LAMBDA) return this.apres(d, r, usure);
    // De combien le vrai terrain varie alentour : un écart-type, qui passe sans marche d'une maille à l'autre.
    const pli = this.apres(d, r + detail(d[0] * R0, d[1] * R0, d[2] * R0, 4.5 * Math.sqrt(Math.max(0, m2 - m * m)), maille), usure);
    return this.creuser ? this.creuser(d, pli, usure?.lit) : pli;
  }

  a(latitude: number, longitude: number, maille = PAS): number {
    return this.altitude(direction(latitude, longitude), maille);
  }

  private part = { mer: NaN, u: null as Usure | null, x: 0 };
  /** Part de la Terre au-dessus de la mer (0 à 1). */
  emergee(mer: number): number {
    if (!this.pret) return 0.29;
    if (this.part.mer === mer && this.part.u === this.usure) return this.part.x;
    this.part = { mer, u: this.usure, x: this.partEmergee(mer, this.usure) };
    return this.part.x;
  }
  private partEmergee(mer: number, usure: Usure | null): number {
    if (!this.pret) return 0.29;
    const e = this.etages[0];
    const t = this.globe(usure);
    let [s, n] = [0, 0];
    for (let j = 0; j < e.h; j++) {
      const w = Math.sin(((j + 0.5) / e.h) * Math.PI);
      for (let i = 0; i < e.l; i++) if (t[j * e.l + i] > mer) s += w;
      n += w * e.l;
    }
    return s / n;
  }
}

export const direction = (latitude: number, longitude: number): V3 => [Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude), -Math.cos(latitude) * Math.sin(longitude)];
