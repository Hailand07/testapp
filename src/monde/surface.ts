import { compilerExpression, type Resultat } from './equation';

/**
 * Surface y = f(x, z) échantillonnée sur un carré de côté `etendue`, centré sur la forme.
 * Ce module ne dépend pas de Three.js : il est testé seul.
 */

export const HAUTEUR_MAX = 60;

export interface Echantillons {
  /** Nombre de points par côté. */
  n: number;
  etendue: number;
  /** Hauteurs, ligne par ligne (z puis x) ; NaN là où la formule n'a pas de valeur. */
  y: Float32Array;
  /** Nombre de points sans valeur réelle. */
  manquants: number;
  /** Points écrêtés à ±HAUTEUR_MAX. */
  ecretes: number;
}

export function echantillonner(equation: string, etendue: number, precision: number): Resultat<Echantillons> {
  const r = compilerExpression(equation, ['x', 'z']);
  if (!r.ok) return r;
  const n = Math.max(2, Math.round(precision));
  const y = new Float32Array(n * n);
  let manquants = 0;
  let ecretes = 0;
  for (let j = 0; j < n; j++) {
    const z = -etendue / 2 + (etendue * j) / (n - 1);
    for (let i = 0; i < n; i++) {
      const x = -etendue / 2 + (etendue * i) / (n - 1);
      let v = r.f(x, z);
      if (!Number.isFinite(v)) {
        manquants++;
        v = Number.NaN;
      } else if (Math.abs(v) > HAUTEUR_MAX) {
        ecretes++;
        v = Math.sign(v) * HAUTEUR_MAX;
      }
      y[j * n + i] = v;
    }
  }
  return { ok: true, texte: r.texte, f: { n, etendue, y, manquants, ecretes } };
}

/** Pente la plus forte de la surface (radians), mesurée entre points voisins. */
export function penteMaxSurface(e: Echantillons): number {
  const pas = e.etendue / (e.n - 1);
  let max = 0;
  for (let j = 0; j < e.n; j++) {
    for (let i = 0; i < e.n; i++) {
      const a = e.y[j * e.n + i];
      if (Number.isNaN(a)) continue;
      if (i + 1 < e.n) {
        const b = e.y[j * e.n + i + 1];
        if (!Number.isNaN(b)) max = Math.max(max, Math.abs(b - a) / pas);
      }
      if (j + 1 < e.n) {
        const b = e.y[(j + 1) * e.n + i];
        if (!Number.isNaN(b)) max = Math.max(max, Math.abs(b - a) / pas);
      }
    }
  }
  return Math.atan(max);
}

/** Plus basse valeur (pour poser la surface : sa base est son point le plus bas). */
export function minimum(e: Echantillons): number {
  let m = Number.POSITIVE_INFINITY;
  for (const v of e.y) if (!Number.isNaN(v) && v < m) m = v;
  return Number.isFinite(m) ? m : 0;
}
