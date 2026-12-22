import { DEG } from './astres';

/**
 * Le climat de la Terre, bande de latitude par bande de latitude (modèle de bilan d'énergie, Budyko et North) :
 *  C dT/dt = lumière absorbée − chaleur perdue + chaleur venue des bandes voisines.
 *  - lumière : loi du cosinus, moyennée sur le jour ; la glace en renvoie davantage ;
 *  - perte : σ T⁴ / (1 + ¾ τ), τ étant l'épaisseur de l'effet de serre ;
 *  - échanges : l'air et l'océan portent la chaleur des tropiques vers les pôles.
 * Simplifié, et dit comme tel : une moyenne par latitude ; les nuages y comptent par ce qu'ils renvoient (univers.ts).
 */
export const BANDES = 24;
/** Chaleur nécessaire pour réchauffer 1 m² d'un degré (≈ 14 m d'eau brassée). */
const CAPACITE = 6e7;
const DIFFUSION = 0.4;
/** Sous cette température moyenne, la neige et la glace tiennent (K). */
export const T_GLACE = 263.15;
const ALBEDO_GLACE_EN_PLUS = 0.3;

export interface Reglages {
  /** Lumière reçue face au Soleil (W/m²). */
  S: number;
  /** Déclinaison du Soleil (rad). */
  declinaison: number;
  albedo: number;
  serre: number;
  sigma: number;
}

/** Lumière moyenne d'un jour au sommet de l'atmosphère, à la latitude donnée (W/m²). */
export function lumiereDuJour(S: number, latitude: number, declinaison: number): number {
  const H = demiJour(latitude, declinaison);
  return (S / Math.PI) * (H * Math.sin(latitude) * Math.sin(declinaison) + Math.cos(latitude) * Math.cos(declinaison) * Math.sin(H));
}

/** Demi-durée du jour, en angle (0 : nuit polaire, π : soleil de minuit). */
export function demiJour(latitude: number, declinaison: number): number {
  const x = -Math.tan(latitude) * Math.tan(declinaison);
  return Math.acos(Math.min(1, Math.max(-1, x)));
}

/** Température moyenne où la Terre se stabiliserait (K) : S (1 − A) / 4 = σ T⁴ / (1 + ¾ τ). */
export function equilibre(r: Pick<Reglages, 'S' | 'albedo' | 'serre' | 'sigma'>): number {
  return ((r.S * (1 - r.albedo) * (1 + 0.75 * r.serre)) / (4 * r.sigma)) ** 0.25;
}

export class Climat {
  /** Températures (K), du pôle Sud au pôle Nord, bandes de même surface. */
  readonly T = new Float64Array(BANDES);
  private readonly flux = new Float64Array(BANDES + 1);
  private readonly dx = 2 / BANDES;

  constructor(depart?: ArrayLike<number>) {
    if (depart) this.T.set(depart);
    else for (let i = 0; i < BANDES; i++) this.T[i] = 302 - 45 * this.x(i) ** 2;
  }

  private x(i: number): number {
    return -1 + (i + 0.5) * this.dx;
  }

  latitude(i: number): number {
    return Math.asin(this.x(i));
  }

  avancer(dt: number, r: Reglages): void {
    const T = this.T;
    // Pas sûr : l'échange entre bandes, et la perte en T³ quand il fait très chaud.
    let chaud = 0;
    for (let i = 0; i < BANDES; i++) chaud = Math.max(chaud, T[i]);
    const perte = (4 * r.sigma * chaud ** 3) / (1 + 0.75 * r.serre);
    const max = (0.4 * CAPACITE) / ((2 * DIFFUSION) / this.dx ** 2 + perte);
    const n = Math.min(400, Math.ceil(dt / max));
    const h = Math.min(dt / n, max);
    for (let k = 0; k < n; k++) {
      for (let i = 1; i < BANDES; i++) {
        const x = -1 + i * this.dx;
        this.flux[i] = (DIFFUSION * (1 - x * x) * (T[i] - T[i - 1])) / this.dx;
      }
      for (let i = 0; i < BANDES; i++) {
        const glace = Math.min(1, Math.max(0, (T_GLACE + 2 - T[i]) / 4));
        const A = Math.min(0.95, r.albedo + ALBEDO_GLACE_EN_PLUS * glace);
        // Au ras du sol, la lumière rasante est davantage renvoyée : plus d'albédo aux pôles, moins à l'équateur.
        const p2 = (3 * this.x(i) ** 2 - 1) / 2;
        const absorbe = lumiereDuJour(r.S, this.latitude(i), r.declinaison) * (1 - Math.min(0.95, Math.max(0, A - 0.02 + 0.1 * p2)));
        const perdu = (r.sigma * T[i] ** 4) / (1 + 0.75 * r.serre);
        T[i] = Math.max(3, T[i] + (h / CAPACITE) * (absorbe - perdu + (this.flux[i + 1] - this.flux[i]) / this.dx));
      }
    }
  }

  get moyenne(): number {
    let s = 0;
    for (const t of this.T) s += t;
    return s / BANDES;
  }

  /** Température moyenne du moment à une latitude (rad). */
  a(latitude: number): number {
    const u = (Math.sin(latitude) + 1) / this.dx - 0.5;
    const i = Math.min(BANDES - 2, Math.max(0, Math.floor(u)));
    return this.T[i] + (this.T[i + 1] - this.T[i]) * Math.min(1, Math.max(0, u - i));
  }

  /** Part de la Terre prise par la glace (0 à 1). */
  get glace(): number {
    let n = 0;
    for (const t of this.T) if (t < T_GLACE) n++;
    return n / BANDES;
  }
}

export const latitudeDegres = (rad: number): number => rad / DEG;
