import { croix, moins, unite, type P3, type Pliage } from './pliage';

/** Une chose pliée, dessinée seule sur une petite toile : ses vraies facettes, éclairées d'en haut à gauche. Sans deuxième carte graphique. */
export function vignette(p: Pliage, toile: HTMLCanvasElement, tour: number, leve = 0.5): void {
  const x = toile.getContext('2d')!, C = toile.width, m: P3[] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
  for (const q of p.points) for (let k = 0; k < 3; k++) { m[0][k] = Math.min(m[0][k], q[k]); m[1][k] = Math.max(m[1][k], q[k]); }
  const o = m[0].map((a, k) => (a + m[1][k]) / 2), [lx, ly, lz] = m[1].map((a, k) => a - m[0][k]);
  // Ce qui est long et mince se présente en biais, et se balance sans jamais se montrer par le bout.
  const long = lx > 4 * Math.max(ly, lz), a = long ? 0.75 * Math.sin(tour) : tour, [c, s, cl, sl] = [Math.cos(a), Math.sin(a), Math.cos(leve), Math.sin(leve)], [cb, sb] = long ? [0.77, -0.64] : [1, 0];
  const R = Math.max(...p.points.map((q) => Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]))), g = (C * (long ? 0.5 : 0.47)) / R;
  const V = p.points.map(([X, Y, Z]): P3 => { const [u, v, w] = [X - o[0], Y - o[1], Z - o[2]], A = u * c + w * s, B = -u * s + w * c, H = v * cl - B * sl, D = v * sl + B * cl; return [A * cb + H * sb, -A * sb + H * cb, D]; });
  const lumiere = unite([-0.45, 0.72, 0.55]);
  x.clearRect(0, 0, C, C); x.lineJoin = 'round'; x.lineWidth = Math.max(0.7, C / 260);
  p.facettes.map((f) => ({ f, z: V[f.a][2] + V[f.b][2] + V[f.c][2] })).sort((A, B) => A.z - B.z).forEach(({ f }) => {
    const [A, B, D] = [V[f.a], V[f.b], V[f.c]], n = unite(croix(moins(B, A), moins(D, A))), k = n[2] < 0 ? -1 : 1;
    const jour = 0.46 + 0.72 * Math.max(0, k * (n[0] * lumiere[0] + n[1] * lumiere[1] + n[2] * lumiere[2]));
    x.fillStyle = x.strokeStyle = `rgb(${[16, 8, 0].map((d) => Math.min(255, Math.round(((f.couleur >> d) & 255) * jour))).join()})`;
    x.beginPath(); for (const [i, q] of [A, B, D].entries()) { const [X, Y] = [C / 2 + q[0] * g, C / 2 - q[1] * g]; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); } x.closePath(); x.globalAlpha = f.clair ?? 1; x.fill(); if (!f.clair) x.stroke(); x.globalAlpha = 1;
  });
}
const faites = new Map<string, string>();
/** La même, arrêtée et gardée en mémoire. */
export function image(cle: string, plis: () => Pliage): string {
  let s = faites.get(cle);
  if (!s) { const t = document.createElement('canvas'); t.width = t.height = 128; vignette(plis(), t, 0.6); faites.set(cle, s = t.toDataURL()); }
  return s;
}
