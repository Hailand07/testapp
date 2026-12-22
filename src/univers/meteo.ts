import { Eaux, type Carnet, type Flots } from './eaux';
import { Erosion, type Bilan, type ReglageErosion } from './erosion';
import { HP, LP, pleuvoir, type Entree, type Pluies } from './pluie';
import type { Usure } from './relief';

/** Calcule la pluie, les rivières et l'érosion à part, pour que l'image ne s'arrête jamais. */
export interface Temps { pluies: Pluies; flots: Flots | null }
/** Le sol après des années d'érosion, et l'eau qui coule dessus. */
export interface Passage { usure: Usure; flots: Flots; bilan: Bilan }
export type Question =
  | { gris: Uint8Array; carnet: Carnet }
  | { globe: Float32Array }
  | { remettre: Usure | null }
  | { n: number; entree: Entree }
  | { n: number; mesurer: ReglageErosion }
  | { n: number; ans: number; reglage: ReglageErosion };
export type Reponse = { n: number; temps: Temps } | { n: number; bilan: Bilan | null } | { n: number; passage: Passage | null };

/** Tout ce qui se calcule à part, avec sa mémoire : dans l'ouvrier, ou dans la page si elle n'en a pas. */
export class Calculs {
  private eaux: Eaux | null = null;
  private globe: Float32Array | null = null;
  private sol: Erosion | null = null;
  private temps: Temps | null = null;
  private lit: Float32Array | undefined;
  private aReprendre: Usure | null = null;

  private get erosion(): Erosion | null {
    if (!this.sol && this.eaux && this.globe) {
      this.sol = new Erosion(this.globe, this.eaux);
      if (this.aReprendre) this.sol.reprendre(this.aReprendre);
      this.mouiller();
    }
    return this.sol;
  }
  private mouiller(): void {
    if (this.sol && this.temps?.flots) this.sol.pleuvoir(this.temps.pluies, this.temps.flots);
  }

  repondre(q: Question): Reponse | null {
    if ('gris' in q) this.eaux = new Eaux(q.gris, q.carnet);
    else if ('globe' in q) this.globe = q.globe;
    else if ('remettre' in q) {
      this.aReprendre = q.remettre;
      this.sol?.reprendre(q.remettre);
      this.lit = q.remettre?.lit;
    } else if ('entree' in q) {
      const pluies = pleuvoir(q.entree);
      const flots = this.eaux?.couler(pluies) ?? null;
      this.temps = { pluies, flots: flots && this.lit && this.sol ? this.sol.suivre(flots).flots : flots };
      this.mouiller();
      return { n: q.n, temps: this.temps };
    } else if ('mesurer' in q) {
      const f = this.temps?.flots;
      return { n: q.n, bilan: (f && this.erosion?.mesurer(q.mesurer, f)) || null };
    } else {
      const e = this.erosion;
      if (!e || !this.temps?.flots) return { n: q.n, passage: null };
      const bilan = e.passer(q.ans, q.reglage, this.temps.flots);
      const { lit, flots } = e.suivre(this.temps.flots);
      this.lit = lit;
      this.temps.flots = flots;
      return { n: q.n, passage: { usure: { vallee: e.etat.vallee.slice(), use: e.etat.use.slice(), lit }, flots, bilan } };
    }
    return null;
  }
}

/** Les altitudes moyennes des cases du climat, depuis celles du globe (1080 × 540). */
export function altitudesClimat(t: Float32Array, l: number, h: number): Float32Array {
  const r = new Float32Array(LP * HP);
  const [a, b] = [l / LP, h / HP];
  for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) r[Math.floor(j / b) * LP + Math.floor(i / a)] += t[j * l + i] / (a * b);
  return r;
}

/** Ce qui oblige à refaire le calcul : assez grossier pour ne pas recommencer à chaque souffle de l'orbite. */
export const cleClimat = (e: Entree): string =>
  [Math.round(Math.log(e.S) * 60), e.albedo, e.serre, e.sigma, e.eps, e.gamma, e.mer, e.jour, e.R, Math.round(Math.log(e.g) * 60), e.vapeur, e.prise, e.plonge].map((x) => +x.toPrecision(5)).join('/');

/** L'ouvrier du temps qu'il fait ; sans lui, la page calcule elle-même (deux secondes d'arrêt). */
export class Meteo {
  private ouvrier: Worker | null = null;
  private readonly ici = new Calculs();
  private readonly suites: Record<'temps' | 'bilan' | 'passage', { n: number; f: ((x: never) => void) | null }> = { temps: { n: 0, f: null }, bilan: { n: 0, f: null }, passage: { n: 0, f: null } };

  constructor() {
    try {
      const o = new Worker(new URL('./ouvrierMeteo.ts', import.meta.url), { type: 'module' });
      o.onmessage = ({ data }: MessageEvent<Reponse>) => this.rendre(data);
      o.onerror = () => { this.ouvrier = null; };
      this.ouvrier = o;
    } catch { /* pas d'ouvrier : on s'en passe */ }
  }

  private rendre(r: Reponse): void {
    const [quoi, x] = 'temps' in r ? ['temps' as const, r.temps] : 'bilan' in r ? ['bilan' as const, r.bilan] : ['passage' as const, r.passage];
    const s = this.suites[quoi];
    // Une réponse à une question dépassée ne compte plus.
    if (r.n !== s.n || !s.f) return;
    const f = s.f;
    s.f = null;
    f(x as never);
  }
  private envoyer(q: Question): void {
    // Sans ouvrier, la page garde de quoi répondre elle-même.
    if (this.ouvrier) {
      this.ouvrier.postMessage(q);
      if ('n' in q) return;
    }
    const r = this.ici.repondre(q);
    if (r) this.rendre(r);
  }
  private poser<T>(quoi: 'temps' | 'bilan' | 'passage', f: (x: T) => void): number {
    this.suites[quoi].f = f as never;
    return ++this.suites[quoi].n;
  }

  recevoir(gris: Uint8Array, carnet: Carnet, globe: Float32Array): void {
    this.envoyer({ gris, carnet });
    this.envoyer({ globe });
  }
  demander(entree: Entree, suite: (t: Temps) => void): void {
    this.envoyer({ n: this.poser('temps', suite), entree });
  }
  /** Ce que l'érosion fait en ce moment. */
  mesurer(reglage: ReglageErosion, suite: (b: Bilan | null) => void): void {
    this.envoyer({ n: this.poser('bilan', suite), mesurer: reglage });
  }
  /** Fait passer des années sur le sol. */
  eroder(ans: number, reglage: ReglageErosion, suite: (p: Passage | null) => void): void {
    this.envoyer({ n: this.poser('passage', suite), ans, reglage });
  }
  /** Revient à un sol connu ; un passage encore en route est oublié. */
  remettre(u: Usure | null): void {
    this.suites.passage.n++;
    this.suites.passage.f = null;
    this.envoyer({ remettre: u });
  }
}
