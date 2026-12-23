import { personne, type Personne } from './marcheurs';
import { croix, moins, unite, type P3 } from './pliage';
import type { Humanite } from './squelette';

/** Le portrait d'une personne : son vrai visage, facette par facette, vu de trois quarts. C'est le corps que l'on prendra, pas une image. */
export function portrait(m: Humanite, q: Personne, cote = 208): HTMLCanvasElement {
  const e = personne(m, q, undefined, undefined, []);
  const p = e.plier(m.mv.lire('repos', 0, m.mv.pose()), 0, { pouvoir: 0, sommeil: 0 });
  const toile = document.createElement('canvas');
  toile.width = toile.height = cote;
  const x = toile.getContext('2d')!;
  const [ox, oy, oz] = e.ou('head', [0, 0.062, 0.02]), g = cote / (0.355 * (0.45 + (0.55 * e.haut) / 1.75)), a = 0.42, [c, s] = [Math.cos(a), Math.sin(a)];
  /** À l'écran, et la profondeur. */
  const V = p.points.map(([X, Y, Z]): P3 => { const [u, w] = [X - ox, Z - oz]; return [cote / 2 - (w * c - u * s) * g, cote / 2 - (Y - oy) * g, u * c + w * s]; });
  const lumiere = unite([-0.45, -0.65, 0.62]);
  x.lineJoin = 'round'; x.lineWidth = 0.7;
  p.facettes.map((f) => ({ f, z: V[f.a][2] + V[f.b][2] + V[f.c][2] })).sort((A, B) => A.z - B.z).forEach(({ f }) => {
    const [A, B, C] = [V[f.a], V[f.b], V[f.c]];
    if (A[1] > cote * 1.3 && B[1] > cote * 1.3) return;
    const [n0, n1, n2] = croix(moins(B, A).map((v, k) => (k < 2 ? v / g : v)) as P3, moins(C, A).map((v, k) => (k < 2 ? v / g : v)) as P3), l = Math.hypot(n0, n1, n2) || 1, k = n2 < 0 ? -1 : 1;
    const jour = 0.5 + 0.68 * Math.max(0, (k * (n0 * lumiere[0] + n1 * lumiere[1] + n2 * lumiere[2])) / l);
    x.fillStyle = x.strokeStyle = `rgb(${[16, 8, 0].map((d) => Math.min(255, Math.round(((f.couleur >> d) & 255) * jour))).join()})`;
    x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.lineTo(C[0], C[1]); x.closePath(); x.fill(); x.stroke();
  });
  return toile;
}
