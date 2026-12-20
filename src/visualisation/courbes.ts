/**
 * Courbes des 10 dernières secondes : vitesse v(t) en trait plein, hauteur h(t) en pointillés.
 * Simples traits clairs sur fond de verre, comme le reste du monde.
 */

export interface Echantillon {
  t: number;
  v: number;
  h: number;
}

const FENETRE = 10;

export function dessinerCourbes(toile: HTMLCanvasElement, points: readonly Echantillon[]): void {
  const r = devicePixelRatio || 1;
  const l = toile.clientWidth;
  const h = toile.clientHeight;
  if (toile.width !== Math.round(l * r) || toile.height !== Math.round(h * r)) {
    toile.width = Math.round(l * r);
    toile.height = Math.round(h * r);
  }
  const g = toile.getContext('2d');
  if (!g) return;
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, l, h);
  const marge = { g: 8, d: 8, h: 18, b: 8 };
  const L = l - marge.g - marge.d;
  const H = h - marge.h - marge.b;

  g.font = '500 11px "Inter Tight", sans-serif';
  g.fillStyle = '#9a9a9a';
  g.fillText('— v (m/s)', marge.g, 12);
  g.fillText('- - h (m)', marge.g + 78, 12);
  // Ligne de base (v = 0, h = 0).
  g.strokeStyle = '#ffffff1f';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(marge.g, marge.h + H);
  g.lineTo(marge.g + L, marge.h + H);
  g.stroke();
  if (points.length < 2) return;

  const fin = points[points.length - 1].t;
  const debut = fin - FENETRE;
  const visibles = points.filter((p) => p.t >= debut);
  let max = 1;
  let min = 0;
  for (const p of visibles) {
    max = Math.max(max, p.v, p.h);
    min = Math.min(min, p.h);
  }
  const x = (t: number) => marge.g + ((t - debut) / FENETRE) * L;
  const y = (val: number) => marge.h + H - ((val - min) / (max - min)) * H;
  g.fillText(`${max.toFixed(1).replace('.', ',')}`, l - marge.d - 26, 12);

  const courbe = (cle: 'v' | 'h', tirets: number[]) => {
    g.setLineDash(tirets);
    g.strokeStyle = '#d6d6d6';
    g.lineWidth = 1;
    g.beginPath();
    visibles.forEach((p, i) => (i ? g.lineTo(x(p.t), y(p[cle])) : g.moveTo(x(p.t), y(p[cle]))));
    g.stroke();
  };
  courbe('v', []);
  courbe('h', [4, 4]);
  g.setLineDash([]);
}
