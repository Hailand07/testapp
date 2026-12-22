import type { Eaux, Flots } from './eaux';
import { lireCarte, type Pluies } from './pluie';
import { basDe, HG, LG, R0, sousUsure, type Usure } from './relief';

/**
 * L'érosion au fil du temps (VISION.md §11, phase 2). Sans affichage.
 * Le globe est coupé en régions de 37 km. Chacune garde deux nombres : de combien ses vallées ont bougé, et quelle part de ses reliefs a disparu.
 *  - les versants s'usent d'autant plus vite qu'ils dominent leurs vallées et qu'il y ruisselle d'eau (Ahnert, 1970) ;
 *  - les rivières creusent selon leur débit et leur pente (loi de puissance du courant, résolue comme Braun et Willett, 2013) ;
 *  - ce qui est arraché suit le vrai réseau des rivières : il se pose où la pente manque, comble les lacs, puis fait avancer les deltas ;
 *  - le sol allégé remonte, le sol chargé s'enfonce, car la croûte flotte sur le manteau : la surface ne garde qu'une part du changement.
 * Rien ne se perd : ce qui manque en haut se retrouve en bas (testé).
 */
const NC = LG * HG;
export interface ReglageErosion {
  /** Usure des versants (mm par an, par km au-dessus des vallées), part que le sol rend en remontant (0 à 1), pesanteur, niveau de la mer (m). */
  usure: number; remonte: number; g: number; mer: number;
}
export interface Bilan {
  /** Ce que chaque région perd (+) ou reçoit (−) en ce moment (mm par an). */
  taux: Float32Array;
  /** Terre portée à la mer (tonnes par an). */
  boue: number;
}
/** Creusement des rivières, pour la même roche : mm par an, par √(m³/s) et par unité de pente. */
const CREUSE = 2.2;
const USURE_REELLE = 0.5;
/** Pente (m par m) qu'il faut à une rivière d'un mètre cube par seconde pour porter sa boue ; une grosse rivière s'en passe presque. */
const PENTE = 0.004;
/** Un pas de calcul (ans). */
const PAS = 2e5;
const ROCHE = 2.65;
/** Un delta s'étale sur ce nombre de régions, au plus. */
const FILE = 70;
/** Ruissellement ordinaire (mm par an). */
const RUISSELLE = 300;

export class Erosion {
  readonly etat: Usure = { vallee: new Float32Array(NC), use: new Float32Array(NC) };
  /** Région où l'eau de celle-ci s'en va (−1 : le large ou un lac fermé), et l'ordre du calcul, de l'aval vers l'amont. */
  readonly vers = new Int32Array(NC).fill(-1);
  private readonly ordre: Int32Array;
  /** Maille de la plus grosse rivière de chaque région, ou −1. */
  private readonly maille = new Int32Array(NC).fill(-1);
  /** Lac fermé où finit la région (numéro + 1), pour savoir jusqu'où on peut le combler. */
  private readonly lac = new Uint8Array(NC);
  private readonly bas: Float32Array;
  private readonly eau = new Float32Array(NC);
  private readonly debit = new Float32Array(NC);
  private readonly charge = new Float64Array(NC);
  private readonly aire = new Float64Array(NC);
  /** Distance jusqu'à la région d'aval (m), et niveau de la rivière aujourd'hui (m) : le vrai lit là où il y en a un. */
  private readonly loin = new Float32Array(NC);
  private readonly lit: Float32Array;
  private readonly autour: Int32Array;
  /** Le passage du dernier dépôt sur chaque région, et sa file d'attente. */
  private readonly passage = new Int32Array(NC);
  private tournee = 0;
  private readonly file = new Int32Array(FILE + 8);
  /** Ce qui est parti dans les grands fonds, hors de vue (m³). */
  abysses = 0;

  constructor(private readonly t: Float32Array, private readonly eaux: Eaux) {
    this.bas = basDe(t);
    for (let c = 0; c < NC; c++) this.aire[c] = ((2 * Math.PI * R0) / LG) * ((Math.PI * R0) / HG) * Math.sin(((Math.floor(c / LG) + 0.5) / HG) * Math.PI);
    this.autour = voisinage();
    this.ordre = this.tracer();
    this.lit = this.bas.map((b, c) => (this.maille[c] < 0 ? b : eaux.lit[this.maille[c]]));
    for (let c = 0; c < NC; c++) if (this.vers[c] >= 0) this.loin[c] = ecart(c, this.vers[c]);
  }

  /** Altitude moyenne d'une région, et celle de ses vallées. */
  moyenne(c: number): number {
    return this.t[c] + this.etat.vallee[c] - this.etat.use[c] * (this.t[c] - this.bas[c]);
  }
  private fond(c: number): number {
    return this.lit[c] + this.etat.vallee[c];
  }

  /** Le niveau où l'on se jette dans cette région : sa rivière, ou la mer. */
  private seuil(c: number, mer: number): number {
    const m = this.moyenne(c);
    return Math.max(mer, m < mer + 5 ? m : this.fond(c));
  }

  /** Qui se jette dans qui : le vrai réseau là où passe une rivière ; ailleurs, on inonde depuis la mer et on retient par où l'eau est venue. */
  private tracer(): Int32Array {
    const { eaux, maille, vers } = this;
    const case_ = (i: number) => Math.floor(eaux.y[i] * 0.15) * LG + Math.floor(eaux.x[i] * 0.15);
    for (let i = 0; i < eaux.n; i++) {
      const c = case_(i);
      if (maille[c] < 0 || eaux.bassin[i] > eaux.bassin[maille[c]]) maille[c] = i;
    }
    // La plus grosse rivière de la région mène à une région plus grosse encore : on ne tourne jamais en rond.
    const fils = new Map<number, number[]>();
    const racine = new Uint8Array(NC);
    for (let c = 0; c < NC; c++) if (maille[c] >= 0) {
      let i = maille[c];
      while (i >= 0 && case_(i) === c) {
        if (eaux.aval[i] < 0) { racine[c] = 1; this.lac[c] = eaux.fin[i]; }
        i = eaux.aval[i];
      }
      if (i < 0) continue;
      vers[c] = case_(i);
      const f = fils.get(vers[c]);
      if (f) f.push(c);
      else fils.set(vers[c], [c]);
    }
    const ordre = new Int32Array(NC);
    let n = 0;
    const vu = new Uint8Array(NC);
    const tas = new Tas();
    const visiter = (c: number, h: number) => {
      const pile: [number, number][] = [[c, h]];
      while (pile.length) {
        const [x, w] = pile.pop()!;
        vu[x] = 1;
        ordre[n++] = x;
        tas.mettre(w, x);
        for (const f of fils.get(x) ?? []) pile.push([f, Math.max(w, this.t[f])]);
      }
    };
    for (let c = 0; c < NC; c++) if (!vu[c] && ((maille[c] < 0 && this.t[c] < -3000) || this.lac[c])) visiter(c, this.t[c]);
    while (tas.n) {
      const c = tas.prendre();
      const w = tas.hauteur;
      for (let q = 8 * c; q < 8 * c + 8; q++) {
        const d = this.autour[q];
        if (vu[d] || (maille[d] >= 0 && !racine[d])) continue;
        vers[d] = c;
        visiter(d, Math.max(w, this.t[d]));
      }
    }
    return ordre.subarray(0, n);
  }

  /** La pluie du moment : ce qui ruisselle sur chaque région, et ce qui coule dans sa rivière. */
  pleuvoir(p: Pluies, f: Flots): void {
    for (let c = 0; c < NC; c++) {
      if (this.t[c] < -3500) continue;
      const [j, i] = [Math.floor(c / LG), c % LG];
      const r = lireCarte(p.ruisselle, Math.PI / 2 - ((j + 0.5) * Math.PI) / HG, ((i + 0.5) * 2 * Math.PI) / LG - Math.PI);
      this.eau[c] = Math.sqrt(Math.max(0, r) / RUISSELLE);
      const m = this.maille[c];
      this.debit[c] = Math.max((Math.max(0, r) * this.aire[c]) / 1000 / 3.156e7, m >= 0 ? f.debit[m] : 0);
    }
  }

  /** Fait passer des années. Rend ce qui s'use et ce qui se pose, en moyenne sur cette durée. */
  passer(ans: number, r: ReglageErosion, f: Flots): Bilan {
    const avant = new Float32Array(NC);
    for (let c = 0; c < NC; c++) avant[c] = this.moyenne(c);
    const n = Math.max(1, Math.ceil(ans / PAS));
    let mer = 0;
    for (let k = 0; k < n; k++) mer += this.pas(ans / n, r, f);
    const garde = 1 - r.remonte;
    const taux = new Float32Array(NC);
    for (let c = 0; c < NC; c++) taux[c] = ((avant[c] - this.moyenne(c)) / garde / ans) * 1000;
    return { taux, boue: (mer / garde / ans) * ROCHE };
  }
  /** Ce que l'érosion fait en ce moment, sans rien changer. */
  mesurer(r: ReglageErosion, f: Flots): Bilan {
    const { vallee, use } = this.etat;
    const [v, u, a] = [vallee.slice(), use.slice(), this.abysses];
    const b = this.passer(1000, r, f);
    vallee.set(v);
    use.set(u);
    this.abysses = a;
    return b;
  }

  /** Un pas ; rend le volume arrivé à la mer (m³, mesuré à la surface). */
  private pas(dt: number, r: ReglageErosion, f: Flots): number {
    const { ordre, vers, charge, eau, debit, bas, t } = this;
    const { vallee, use } = this.etat;
    const garde = 1 - r.remonte;
    const k = (r.usure / 1e6) * garde * (r.g / 9.81) * dt;
    const K = (CREUSE / 1000) * (r.usure / USURE_REELLE) * garde * (r.g / 9.81) * dt;
    charge.fill(0);
    // De l'aval vers l'amont : chaque rivière creuse vers la hauteur, déjà connue, de la suivante.
    for (let o = 0; o < ordre.length; o++) {
      const c = ordre[o];
      const m = this.moyenne(c);
      if (m <= r.mer || eau[c] === 0) continue;
      const A = this.aire[c];
      const d = vers[c];
      if (d >= 0) {
        // Une rivière ne creuse pas sous le niveau où elle se jette.
        const h = this.fond(c) - this.seuil(d, r.mer);
        if (h > 0) {
          const F = (K * Math.sqrt(debit[c])) / this.loin[c];
          const e = (h * F) / (1 + F);
          vallee[c] -= e;
          charge[c] += e * A;
        }
      }
      const haut = t[c] - bas[c];
      if (haut > 0) {
        const e = use[c] + (1 - use[c]) * (1 - Math.exp(-k * eau[c]));
        charge[c] += (e - use[c]) * haut * A;
        use[c] = e;
      }
    }
    // De l'amont vers l'aval : la boue descend, et se pose où la pente ne suffit plus à la porter.
    let mer = 0;
    for (let o = ordre.length - 1; o >= 0; o--) {
      const c = ordre[o];
      if (!(charge[c] > 0)) continue;
      const m = this.moyenne(c);
      const d = vers[c];
      if (m <= r.mer) {
        mer += charge[c];
        this.etaler(c, charge[c], r.mer + 1);
        continue;
      }
      if (d < 0) {
        // Un lac fermé se comble ; à sec, son fond monte doucement.
        const n = this.lac[c] ? f.lacs[this.lac[c] - 1] : NaN;
        if (Number.isNaN(n)) this.abysses += charge[c];
        else this.etaler(c, charge[c], n < -9e4 ? m + 2 : n);
        continue;
      }
      const A = this.aire[c];
      const manque = this.maille[c] < 0 ? 0 : this.seuil(d, r.mer) + (PENTE / Math.sqrt(Math.max(1, debit[c]))) * this.loin[c] - this.fond(c);
      const pose = manque > 0 ? Math.min(charge[c] / 2, manque * A) : 0;
      if (pose > 0) this.combler(c, pose / A);
      charge[d] += charge[c] - pose;
    }
    return mer;
  }

  /** Une couche posée remplit d'abord les creux : la région monte et s'aplanit. */
  private combler(c: number, d: number): void {
    const { vallee, use } = this.etat;
    const haut = this.t[c] - this.bas[c];
    const plus = Math.min(1 - use[c], (d / (Math.abs(haut) + 30)) * 0.5);
    use[c] += plus;
    vallee[c] += d + plus * haut;
  }

  /** Étale un volume autour d'une embouchure, de proche en proche, sans dépasser un niveau : un delta, ou un lac qui se comble. */
  private etaler(c: number, volume: number, niveau: number): void {
    const { file, passage, autour } = this;
    const t = ++this.tournee;
    file[0] = c;
    passage[c] = t;
    let n = 1;
    for (let q = 0; q < n && q < FILE && volume > 1e4; q++) {
      const x = file[q];
      const place = niveau - this.moyenne(x);
      if (place <= 0 && q) continue;
      const A = this.aire[x];
      // Au-dessus d'un grand fond, presque tout glisse vers le large.
      const pose = place <= 0 ? 0 : Math.min(volume * 0.3 * Math.min(1, 200 / place), place * A);
      if (pose > 0) this.combler(x, pose / A);
      volume -= pose;
      for (let k = 8 * x; k < 8 * x + 8 && n < FILE; k++) {
        const d = autour[k];
        if (passage[d] === t || this.moyenne(d) >= niveau) continue;
        passage[d] = t;
        file[n++] = d;
      }
    }
    this.abysses += volume;
  }

  /** Le volume de tout ce qui a bougé (m³) : nul si rien ne s'est perdu, aux grands fonds près. */
  solde(): number {
    let s = this.abysses;
    for (let c = 0; c < NC; c++) s += (this.moyenne(c) - this.t[c]) * this.aire[c];
    return s;
  }

  /** Les lits et les lacs suivent le sol qui les porte. */
  suivre(f: Flots): { lit: Float32Array; flots: Flots } {
    const { eaux } = this;
    const lit = new Float32Array(eaux.n);
    const de = (x: number, y: number, h: number) => sousUsure(this.etat, this.bas, ((x + 0.5) / 7200) * LG - 0.5, ((y + 0.5) / 3600) * HG - 0.5, h);
    for (let i = 0; i < eaux.n; i++) lit[i] = de(eaux.x[i], eaux.y[i], eaux.lit[i]);
    for (let i = eaux.n - 1; i >= 0; i--) if (eaux.aval[i] >= 0) lit[eaux.aval[i]] = Math.min(lit[eaux.aval[i]], lit[i]);
    const flots = eaux.poser(f, lit);
    // Un lac baisse quand son seuil s'use.
    flots.lacs = f.lacs0.map((n, k) => {
      const { sortie, trop } = eaux.lacs[k];
      return n < -9e4 || sortie < 0 ? n : n + Math.min(0, de(eaux.x[sortie], eaux.y[sortie], trop) - trop);
    });
    return { lit, flots };
  }

  /** Reprend un état (ou le sol d'aujourd'hui). */
  reprendre(e: Usure | null): void {
    if (e) {
      this.etat.vallee.set(e.vallee);
      this.etat.use.set(e.use);
    } else {
      this.etat.vallee.fill(0);
      this.etat.use.fill(0);
    }
    this.abysses = 0;
  }
}

function ecart(a: number, b: number): number {
  const [ja, jb] = [Math.floor(a / LG), Math.floor(b / LG)];
  let di = Math.abs((a % LG) - (b % LG));
  if (di > LG / 2) di = LG - di;
  const pas = (Math.PI * R0) / HG;
  return pas * Math.hypot(ja - jb, di * Math.sin(((ja + jb + 1) / 2 / HG) * Math.PI)) || pas;
}

/** Les huit voisines de chaque région. */
function voisinage(): Int32Array {
  const r = new Int32Array(8 * NC);
  let k = 0;
  for (let j = 0; j < HG; j++) for (let i = 0; i < LG; i++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    if (!a && !b) continue;
    // Par-dessus un pôle, on arrive de l'autre côté.
    const y = j + b;
    r[k++] = y < 0 || y >= HG ? j * LG + ((i + LG / 2 + a) % LG) : y * LG + ((i + a + LG) % LG);
  }
  return r;
}

/** Un tas : rend toujours le plus bas ; à hauteur égale, le premier arrivé. */
class Tas {
  n = 0;
  hauteur = 0;
  private readonly h = new Float64Array(NC + 1);
  private readonly o = new Int32Array(NC + 1);
  private readonly c = new Int32Array(NC + 1);
  private rang = 0;
  private avant(a: number, b: number): boolean {
    return this.h[a] < this.h[b] || (this.h[a] === this.h[b] && this.o[a] < this.o[b]);
  }
  private echanger(a: number, b: number): void {
    for (const t of [this.h, this.o, this.c]) [t[a], t[b]] = [t[b], t[a]];
  }
  mettre(h: number, c: number): void {
    let i = this.n++;
    [this.h[i], this.o[i], this.c[i]] = [h, this.rang++, c];
    while (i && this.avant(i, (i - 1) >> 1)) {
      this.echanger(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  }
  prendre(): number {
    const c = this.c[0];
    this.hauteur = this.h[0];
    this.echanger(0, --this.n);
    for (let i = 0; ;) {
      let k = 2 * i + 1;
      if (k >= this.n) break;
      if (k + 1 < this.n && this.avant(k + 1, k)) k++;
      if (!this.avant(k, i)) break;
      this.echanger(k, i);
      i = k;
    }
    return c;
  }
}
