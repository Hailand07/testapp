import { anneau, entre, nuance, Pliage, plus, type P3 } from './pliage';

/** Le décor plié : arbres, herbe, montagnes, et les objets que tiennent les humains. */
export function lance(): Pliage {
  const p = new Pliage();
  p.membre([[0.35, 0, 0.29], [0.35, 1.98, 0.29]], [[0.013, 0.013], [0.012, 0.012]], 0x8a6a48, 4, false);
  p.tendre([[[0.35, 1.93, 0.29]], anneau([0.35, 2.02, 0.29], [0, 1, 0], 0.012, 0.038, 4), [[0.35, 2.21, 0.29]]], (_, k) => (k % 2 ? 0x9da1a3 : 0x7d8285));
  return p;
}

type Tirage = () => number;
/** Un volume de feuillage : une boulette de papier à grands pans. */
function boule(p: Pliage, [x, y, z]: P3, r: number, tirage: Tirage, c: number[]): void {
  const n = 7;
  const d = tirage() * 6;
  const A = (h: number, k: number, tour: number) => anneau([x, y + h * r, z], [0, 1, 0], r * k, r * k, n, 1, d + tour).map((q): P3 => [x + (q[0] - x) * (0.85 + tirage() * 0.3), q[1] + (tirage() - 0.5) * 0.24 * r, z + (q[2] - z) * (0.85 + tirage() * 0.3)]);
  p.tendre([[[x, y - 0.6 * r, z]], A(-0.42, 0.72, 0), A(0.06, 1.06, 0.5), A(0.52, 0.74, 1), [[x + 0.1 * r, y + 0.86 * r, z]]], (i) => ({ c: c[Math.floor(tirage() * c.length)], m: 'poil', n: i > 1 ? 1 : 0 }));
}
/** Une ombrelle : un disque plissé, comme un éventail refermé en rond. */
function ombrelle(p: Pliage, [x, y, z]: P3, r: number, tirage: Tirage, c: number[]): void {
  const n = 14;
  const A = (k: number, h: number, plis: number) => anneau([x, y, z], [0, 1, 0], r * k, r * k * 0.86, n, 1).map((q, i): P3 => [q[0], y + r * (h + (i % 2 ? -plis : plis) + (tirage() - 0.5) * 0.04), q[2]]);
  p.tendre([[[x, y - 0.12 * r, z]], A(0.95, 0.04, 0.05), A(0.62, 0.24, 0.055), [[x, y + 0.36 * r, z]]], (i, k) => (i === 0 ? 0x56622f : c[(k + i) % c.length]));
}

/** Un arbre : un tronc qui se divise, et du feuillage au bout des branches, là où il prend la lumière. */
export function arbre(h: number, parasol: boolean, tirage: Tirage, tronc = 0.036): Pliage {
  const p = new Pliage();
  const pousser = (a: P3, dir: P3, l: number, r: number, n: number): void => {
    const b = plus(a, dir, l);
    const m = plus(entre(a, b, 0.5), [(tirage() - 0.5) * l * 0.12, 0, (tirage() - 0.5) * l * 0.12]);
    p.membre([a, m, b], [[r, r], [r * 0.8, r * 0.8], [r * 0.7, r * 0.7]], (_, k) => ({ c: k % 2 ? 0x6b5138 : 0x5b432e, m: 'ecorce', n: n === 2 ? 3 : 1 }), 5);
    p.bois.push({ a, b, r: r * 0.85 });
    if (n === 0) {
      const large = h * (parasol ? 0.24 + 0.07 * tirage() : 0.17 + 0.05 * tirage()), o: P3 = parasol ? b : plus(b, [0, h * 0.06, 0]);
      if (parasol) ombrelle(p, plus(o, [0, 0, 0]), large, tirage, [0x7c8a4c, 0x6d7c40, 0x86944f]);
      else boule(p, o, large, tirage, [0x66804a, 0x5b7541, 0x728c50]);
      p.feuilles.push({ p: o, r: large, h: parasol ? large * 0.4 : 0 });
      return;
    }
    const k = n === 2 ? 3 : 2;
    const d0 = tirage() * 6.28;
    for (let i = 0; i < k; i++) {
      const an = d0 + (i / k) * 6.28;
      const e = parasol ? 0.8 : 0.55;
      const d: P3 = [dir[0] * 0.6 + Math.cos(an) * e, dir[1], dir[2] * 0.6 + Math.sin(an) * e];
      const u = Math.hypot(...d);
      pousser(b, [d[0] / u, d[1] / u, d[2] / u], l * (parasol ? 0.62 : 0.66), r * 0.62, n - 1);
    }
  };
  pousser([0, -Math.min(0.2, h * 0.04), 0], [0.12, 0.99, 0], h * 0.4, h * tronc, parasol ? 1 : 2);
  return p;
}

/** Un conifère : des jupes de papier plissé, empilées ; la neige glisse dessus. */
export function sapin(tirage: Tirage): Pliage {
  const p = new Pliage();
  p.membre([[0, -0.03, 0], [0, 0.3, 0]], [[0.022, 0.022], [0.016, 0.016]], () => ({ c: 0x5b432e, m: 'ecorce' }), 5);
  p.bois.push({ a: [0, -0.03, 0], b: [0, 0.9, 0], r: 0.019 });
  const n = 10;
  for (let i = 0; i < 4; i++) {
    const [bas, haut, r] = [0.13 + i * 0.19, 0.44 + i * 0.187, 0.175 - i * 0.036];
    const d = tirage() * 6;
    const bord = anneau([0, bas, 0], [0, 1, 0], r, r, n, 0.68, d).map((q): P3 => [q[0] * (0.9 + tirage() * 0.2), q[1] + (tirage() - 0.5) * 0.025, q[2] * (0.9 + tirage() * 0.2)]);
    p.tendre([[[0, bas + 0.06, 0]], bord, [[0, haut, 0]]], 0x43604a);
    p.feuilles.push({ p: [0, bas, 0], r, h: haut - bas });
  }
  return p;
}

/** Un brin d'herbe : une bandelette pliée en long, puis cassée. */
export function brin(p: Pliage, o: P3, an: number, h: number, l: number, c: number): void {
  const [x, z] = [Math.cos(an), Math.sin(an)];
  const Q = (d: number, y: number, k: number): P3 => [o[0] + x * d - z * k, o[1] + y, o[2] + z * d + x * k];
  p.tendre([[Q(0, 0, -l), Q(l * 0.5, 0, 0), Q(0, 0, l)], [Q(h * 0.12, h * 0.62, -l * 0.8), Q(h * 0.12 + l * 0.5, h * 0.62, 0), Q(h * 0.12, h * 0.62, l * 0.8)], [Q(h * 0.4, h, 0)]], (_, k) => nuance(c, [1, 0.84, 0.92][k]), [false, false]);
}
export function touffe(fleur: boolean): Pliage {
  const p = new Pliage();
  for (let i = 0; i < 5; i++) brin(p, [Math.cos(i * 1.35) * 0.07, -0.03, Math.sin(i * 1.35) * 0.07], i * 1.35, 0.85 + 0.2 * ((i * 7) % 4), 0.05, 0x7f9148);
  if (fleur) {
    p.membre([[0, 0, 0], [0.03, 0.7, 0.02], [0, 1.22, 0.05]], [[0.02, 0.02], [0.016, 0.016], [0.014, 0.014]], 0x6c7f3c, 3, false);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.2832;
      const Q = (r: number, y: number, d: number): P3 => [Math.cos(a + d) * r, 1.24 + y, 0.05 + Math.sin(a + d) * r];
      p.tendre([[Q(0.04, 0, 0)], [Q(0.17, 0.08, -0.34), Q(0.16, 0.03, 0), Q(0.17, 0.08, 0.34)], [Q(0.29, 0.05, 0)]], (_, k) => (k ? 0xe2cfe0 : 0xcbb2ca), [false, false]);
    }
    p.tendre([anneau([0, 1.25, 0.05], [0, 1, 0], 0.075, 0.075, 6), [[0, 1.33, 0.05]]], 0xcf9a3c);
  }
  return p;
}

/** Une montagne : une feuille pincée au sommet, qui descend en crêtes et en vallons. La neige tient là où il fait froid : en haut. */
export function montagne(o: P3, h: number, r: number, tirage: Tirage): Pliage {
  const p = new Pliage();
  const n = 14;
  const g = Array.from({ length: n }, (_, i) => (i % 2 ? 0.62 : 1) * (0.82 + tirage() * 0.36));
  const A = (k: number, y: number): P3[] => g.map((v, i) => { const a = (i / n) * 6.2832; return [o[0] + Math.cos(a) * r * k * v, o[1] + h * (y + (k < 0.9 ? (tirage() - 0.5) * 0.1 : 0)), o[2] + Math.sin(a) * r * k * v]; });
  p.tendre([[[o[0], o[1] + h, o[2]]], A(0.2, 0.72), A(0.52, 0.36), A(1, 0)], (i, k) => (i === 0 ? 0xe4e8ea : { c: k % 2 ? 0x8d7f70 : 0x9d8e7c, m: 'roche', n: i === 1 ? 5 : 8 }), [false, false]);
  return p;
}
