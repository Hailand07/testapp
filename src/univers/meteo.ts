import { Eaux, type Carnet, type Flots } from './eaux';
import { HP, LP, pleuvoir, type Entree, type Pluies } from './pluie';

/** Calcule la pluie et les rivières à part, pour que l'image ne s'arrête jamais, quand une loi change. */
export interface Temps { pluies: Pluies; flots: Flots | null }
export type Question = { gris: Uint8Array; carnet: Carnet } | { n: number; entree: Entree };

export function calculer(entree: Entree, eaux: Eaux | null): Temps {
  const pluies = pleuvoir(entree);
  return { pluies, flots: eaux?.couler(pluies) ?? null };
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
  [Math.round(Math.log(e.S) * 60), e.albedo, e.serre, e.sigma, e.eps, e.gamma, e.mer, e.jour, e.R, Math.round(Math.log(e.g) * 60), e.vapeur].map((x) => +x.toPrecision(5)).join('/');

/** L'ouvrier du temps qu'il fait ; sans lui, la page calcule elle-même (une seconde d'arrêt). */
export class Meteo {
  private ouvrier: Worker | null = null;
  private eaux: Eaux | null = null;
  private n = 0;
  private suite: ((t: Temps) => void) | null = null;

  constructor() {
    try {
      const o = new Worker(new URL('./ouvrierMeteo.ts', import.meta.url), { type: 'module' });
      o.onmessage = ({ data }: MessageEvent<{ n: number; temps: Temps }>) => {
        if (data.n !== this.n) return;
        this.suite?.(data.temps);
        this.suite = null;
      };
      o.onerror = () => { this.ouvrier = null; };
      this.ouvrier = o;
    } catch { /* pas d'ouvrier : on s'en passe */ }
  }

  recevoir(gris: Uint8Array, carnet: Carnet, eaux: Eaux): void {
    this.eaux = eaux;
    this.ouvrier?.postMessage({ gris, carnet } satisfies Question);
  }

  demander(entree: Entree, suite: (t: Temps) => void): void {
    this.n++;
    this.suite = suite;
    if (this.ouvrier) this.ouvrier.postMessage({ n: this.n, entree } satisfies Question);
    else suite(calculer(entree, this.eaux));
  }
}
