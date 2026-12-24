import { ShapeUtils, Vector2 } from 'three';
import { juger, simple, type Arc as DessinArc, type Arme, type P2 } from '../marcheur/arme';
import type { Metal, Objet } from '../marcheur/objets';
import { nuance, Pliage, type P3 } from './pliage';

/**
 * Les objets que l'on tient, pliés comme le reste. Chacun est allongé sur l'axe x, la pointe vers +x, son centre de prise à l'origine.
 * L'arc : ses branches suivent x, la corde est du côté +y ; il envoie vers −y.
 */
const BOIS = [0x8a6240, 0x7a5434, 0x986e49], PIERRE = [0xa9a59a, 0x8f8b82, 0xbdb9ad], LIEN = 0x5b4632, PLUME = [0xe9e2d2, 0xd3c8b2];
const tour = (x: number, r: number, plat = 1, n = 5, t = 0): P3[] => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI + t; return [x, r * plat * Math.sin(a), r * Math.cos(a)]; });
const bois = (i: number, k: number) => BOIS[(i * 2 + k) % 3], pierre = (i: number, k: number) => PIERRE[(i + k) % 3];

export function couteau(): Pliage {
  const p = new Pliage();
  p.tendre([tour(-0.085, 0.013), tour(-0.05, 0.017), tour(0.03, 0.014), tour(0.05, 0.017)], bois);
  p.tendre([tour(0.045, 0.018, 1, 5, 0.3), tour(0.062, 0.018, 1, 5, 0.3)], LIEN);
  // La lame : une pierre taillée, large et mince.
  p.tendre([tour(0.058, 0.021, 0.35, 4), tour(0.11, 0.027, 0.3, 4), tour(0.17, 0.02, 0.28, 4), [[0.215, 0, 0.002]]], pierre);
  return p;
}
export function lance(): Pliage {
  const p = new Pliage(), t = (x: number, r: number, k: number): P3[] => tour(x, r).map(([a, b, c]) => [a, b + 0.006 * Math.sin(k), c + 0.006 * Math.cos(k * 1.7)]);
  p.tendre([t(-1.02, 0.012, 0), t(-0.6, 0.016, 1), t(-0.15, 0.018, 2), t(0.35, 0.017, 3), t(0.86, 0.014, 4)], bois);
  p.tendre([tour(0.8, 0.021, 1, 5, 0.4), tour(0.87, 0.022, 1, 5, 0.4)], LIEN);
  p.tendre([tour(0.86, 0.02, 0.4, 4), tour(0.93, 0.036, 0.3, 4), tour(1.01, 0.026, 0.28, 4), [[1.1, 0, 0]]], pierre);
  return p;
}
/** La hache : une pierre lourde en travers du manche, serrée de corde ; elle tranche vers −y. */
export function hache(): Pliage {
  const p = new Pliage();
  p.tendre([tour(-0.36, 0.014), tour(-0.1, 0.017), tour(0.16, 0.016), tour(0.33, 0.019)], bois);
  const bloc = (y: number, l: number, e: number): P3[] => [[0.25 - l, y, e], [0.25 + l, y, e], [0.25 + l, y, -e], [0.25 - l, y, -e]];
  p.tendre([bloc(0.07, 0.022, 0.018), bloc(0.02, 0.04, 0.032), bloc(-0.06, 0.05, 0.024), bloc(-0.13, 0.064, 0.003)], pierre);
  for (const x of [0.2, 0.3]) p.tendre([tour(x - 0.012, 0.036, 1, 5, 0.4), tour(x + 0.012, 0.036, 1, 5, 0.4)], LIEN, [false, false]);
  return p;
}
/** La pioche : une pierre longue et pointue en travers du manche ; elle enfonce vers −y. */
export function pioche(): Pliage {
  const p = new Pliage();
  p.tendre([tour(-0.43, 0.015), tour(-0.1, 0.018), tour(0.2, 0.017), tour(0.4, 0.021)], bois);
  const bloc = (y: number, l: number, e: number, x = 0.33): P3[] => [[x - l, y, e], [x + l, y, e], [x + l, y, -e], [x - l, y, -e]];
  p.tendre([[[0.31, 0.15, 0]], bloc(0.1, 0.026, 0.024), bloc(0.01, 0.045, 0.04), bloc(-0.09, 0.036, 0.032, 0.325), bloc(-0.17, 0.02, 0.018, 0.31), [[0.29, -0.24, 0]]], pierre);
  for (const x of [0.27, 0.385]) p.tendre([tour(x - 0.013, 0.043, 1, 5, 0.4), tour(x + 0.013, 0.043, 1, 5, 0.4)], LIEN, [false, false]);
  return p;
}
/** Un bâton écorcé, taillé en pointe. */
export function baton(): Pliage {
  const p = new Pliage();
  p.tendre([tour(-0.68, 0.013), tour(-0.2, 0.017), tour(0.35, 0.015), tour(0.56, 0.013), [[0.7, 0, 0]]], (i, k) => (i > 2 ? 0xc9a878 : [0xa88a62, 0x9a7d57, 0xb4966d][(i + k) % 3]));
  return p;
}
export function fleche(): Pliage {
  const p = new Pliage();
  p.tendre([tour(-0.37, 0.0055, 1, 3), tour(0.35, 0.0055, 1, 3)], bois);
  p.tendre([tour(0.34, 0.008, 0.5, 4), tour(0.36, 0.013, 0.35, 4), [[0.41, 0, 0]]], pierre);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 2 * Math.PI, d = (x: number, r: number): P3 => [x, r * Math.sin(a), r * Math.cos(a)]; p.pan([d(-0.36, 0.004), d(-0.345, 0.024), d(-0.25, 0.022), d(-0.22, 0.004)], PLUME[k % 2]); }
  return p.placer(([x, y, z]) => [x * 1.1, y, z]);
}
export function carquois(): Pliage {
  const p = new Pliage();
  p.tendre([tour(-0.42, 0.036, 1, 6), tour(-0.1, 0.045, 1, 6), tour(0.2, 0.052, 1, 6)], (i, k) => [0x8b5e3c, 0x7a5033, 0x966843][(i + k) % 3], [true, false]);
  p.tendre([tour(0.17, 0.055, 1, 6), tour(0.21, 0.056, 1, 6)], LIEN, [false, false]);
  return p;
}
/** L'arc tendu de 0 à 1 : ses branches plient, la corde garde sa longueur. `forme` remplit le même pliage à chaque image. */
export class Arc extends Pliage {
  /** Le milieu de la corde, dans son repère. */
  corde: P3 = [0, 0.15, 0];
  private demi = 0;
  /** Sa demi-longueur au repos, ce que ses branches ont de large et d'épais, à côté de l'arc ordinaire. */
  private long = 0.75; private large = 1; private epais = 1;
  /** Où recule la corde, pour onze tensions : de quoi retrouver la tension quand la main tire. */
  private reculs: number[] = [];
  constructor(d?: DessinArc) { super(); this.regler(d); }
  /** Le même pliage prend les mesures d'un autre arc. */
  regler(d?: DessinArc): this { [this.long, this.large, this.epais] = d ? [d.long / 2, d.large / 0.04, d.e / 0.024] : [0.75, 1, 1]; this.demi = 0; this.forme(0); this.reculs = Array.from({ length: 11 }, (_, i) => { this.forme(i / 10); return this.corde[1]; }); this.forme(0); return this; }
  /** La main tient le milieu de la corde à cette distance de la poignée (m). */
  tirer(recul: number): void { let i = 0; while (i < 9 && this.reculs[i + 1] < recul) i++; const [a, b] = [this.reculs[i], this.reculs[i + 1]]; this.forme(Math.min(1, Math.max(0, (i + (recul - a) / (b - a)) / 10))); }
  forme(tendu: number): void {
    const neuf = !this.points.length, branche = (s: number): { p: P3; r: number }[] => {
      const L = []; let [x, y, a] = [0.06, 0, 0.1 + 0.16 * tendu];
      for (let i = 0; i <= 5; i++) { L.push({ p: [x * s, y, 0] as P3, r: 0.017 - 0.0021 * i }); const d = (this.long - 0.06) / 5; x += d * Math.cos(a); y += d * Math.sin(a); a += 0.03 + 0.2 * tendu; }
      return L;
    };
    const [h, b] = [branche(1), branche(-1)], T = [...b.reverse(), ...h];
    // La corde ne s'allonge pas : on trouve où son milieu recule quand les pointes se rapprochent.
    const [bx, by] = h[5].p; this.demi ||= bx;
    this.corde = [0, by + Math.sqrt(Math.max(0, this.demi ** 2 - bx * bx)), 0];
    const anneaux = T.map(({ p, r }) => [0, 1, 2, 3].map((k): P3 => { const a = (k / 4) * 2 * Math.PI + 0.785; return [p[0], p[1] + r * 0.8 * this.epais * Math.sin(a), p[2] + r * 1.35 * this.large * Math.cos(a)]; }));
    const fil = [T[0].p, this.corde, T[T.length - 1].p].map((p) => [0, 1, 2].map((k): P3 => { const a = (k / 3) * 2 * Math.PI; return [p[0] + 0.0028 * Math.cos(a), p[1] + 0.0028 * Math.cos(a), p[2] + 0.0028 * Math.sin(a)]; }));
    if (neuf) { this.tendre(anneaux, (i, k) => (i === 5 ? LIEN : bois(i, k))); this.tendre(fil, 0xe6dcc4); } else [...anneaux, ...fil].flat().forEach((p, i) => { this.points[i] = p; });
  }
}
/** Où la main se pose, à côté du bout haut du manche : une épée par le milieu de sa poignée, une hache par le bas, une lance où elle s'équilibre. */
export function prise(d: Arme): number { return d.manche < 0.35 ? d.manche / 2 : juger(d).geste === 'piquer' ? d.manche - juger(d).equilibre : d.manche - 0.36; }
/** Une arme dessinée : son contour prend son épaisseur, et ses côtés aiguisés se rejoignent. `la` : où tombe son bout haut du manche. */
export function plierArme(d: Arme, la = prise(d)): Pliage {
  const p = new Pliage(), F = d.forme, n = F.length, c = METAL[d.m], cote = (i: number) => (i + n) % n;
  // Une arête se creuse vers l'intérieur : jamais plus de quatre dixièmes de ce qu'il y a en face.
  const rentre = (k: number): P2[] => F.map((b, i): P2 => {
    const [a, q] = [F[cote(i - 1)], F[cote(i + 1)]], u = (m: P2, o: P2): P2 => { const w = Math.hypot(o[0] - m[0], o[1] - m[1]) || 1; return [(o[0] - m[0]) / w, (o[1] - m[1]) / w]; }, [e, f] = [u(a, b), u(b, q)], N: P2 = [-(e[1] + f[1]), e[0] + f[0]], w = Math.hypot(...N) || 1, v: P2 = [N[0] / w, N[1] / w], s = Math.max(0.33, Math.abs(v[0] * -e[1] + v[1] * e[0]));
    let t = 1; for (let j = 0; j < n; j++) { if (j === i || j === cote(i - 1)) continue; const [m, o] = [F[j], F[cote(j + 1)]], g: P2 = [o[0] - m[0], o[1] - m[1]], D = v[0] * g[1] - v[1] * g[0]; if (Math.abs(D) < 1e-9) continue; const x = ((m[0] - b[0]) * g[1] - (m[1] - b[1]) * g[0]) / D, y = ((m[0] - b[0]) * v[1] - (m[1] - b[1]) * v[0]) / D; if (x > 1e-6 && y >= 0 && y <= 1) t = Math.min(t, x); }
    const l = Math.min((k * (d.fil[i] || d.fil[cote(i - 1)] ? 0.013 : 0.004)) / s, 0.4 * t); return [b[0] + v[0] * l, b[1] + v[1] * l];
  });
  let k = 1, G = rentre(k); while (!simple(G) && k > 0.05) G = rentre((k *= 0.5));
  const e = d.e / 2, bord = F.map((_, i) => (d.fil[i] && d.fil[cote(i - 1)] ? 0.0003 : d.fil[i] || d.fil[cote(i - 1)] ? e * 0.45 : e * 0.82)), T = ShapeUtils.triangulateShape(G.map(([x, y]) => new Vector2(x, y)), []), h = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
  const I = [1, -1].map((s) => G.map(([x, y]) => p.point([x + la, y, s * e]))), B = [1, -1].map((s) => F.map(([x, y], i) => p.point([x + la, y, s * bord[i]])));
  T.forEach(([a, b, q], i) => { p.tri(I[0][a], I[0][b], I[0][q], nuance(c, 0.94 + 0.12 * h(i))); p.tri(I[1][a], I[1][q], I[1][b], nuance(c, 0.9 + 0.12 * h(i + 3))); });
  for (let i = 0; i < n; i++) { const j = cote(i + 1), t = nuance(c, (d.fil[i] ? 1.28 : 0.8) + 0.06 * h(i)); p.tri(I[0][i], B[0][i], B[0][j], t); p.tri(I[0][i], B[0][j], I[0][j], t); p.tri(I[1][i], B[1][j], B[1][i], t); p.tri(I[1][i], I[1][j], B[1][j], t); if (bord[i] > 0.001 || bord[j] > 0.001) { p.tri(B[0][i], B[1][i], B[1][j], t); p.tri(B[0][i], B[1][j], B[0][j], t); } }
  const m0 = la - d.manche, court = d.manche < 0.35; p.tendre([tour(m0, d.r * 1.08), tour(m0 + 0.3 * d.manche, d.r), tour(m0 + 0.7 * d.manche, d.r * 0.96), tour(la, d.r)], bois);
  if (court) { p.tendre([tour(m0 - 0.012, d.r * 0.9), tour(m0 - 0.006, d.r * 1.45), tour(m0 + 0.006, d.r * 1.2)], (i, q) => nuance(c, 0.78 + 0.14 * h(i + q))); for (const x of [0.28, 0.5, 0.72]) p.tendre([tour(m0 + x * d.manche - 0.006, d.r * 1.12, 1, 5, 0.4), tour(m0 + x * d.manche + 0.006, d.r * 1.12, 1, 5, 0.4)], LIEN, [false, false]); }
  return p;
}
// --- Les armes à feu et les charges : la paume est à l'origine, le canon va vers +x, au-dessus d'elle ---
const pave = (x: number, y0: number, y1: number, e: number): P3[] => [[x, y0, e], [x, y1, e * 0.8], [x, y1, -e * 0.8], [x, y0, -e]];
const canon = (p: Pliage, x0: number, x1: number, y: number, r: number, bout = 1): void => { const t = (x: number, k: number): P3[] => tour(x, r * k, 1, 6).map(([a, b, c]) => [a, b + y, c]); p.tendre([t(x0, 1.15), t(x0 + (x1 - x0) * 0.3, 1), t(x1 - 0.02, 0.92 * bout), t(x1, 1.1 * bout), t(x1, 0.55 * bout)], pierre, [true, false]); const c = t(x1 - 0.01, 0.55 * bout); p.pan(c.slice(0, 4), 0x141416); p.pan([c[0], c[3], c[4], c[5]], 0x141416); };
/** Une poignée en bois qui descend sous la paume, et le pontet. */
const poignee = (p: Pliage): void => { p.tendre([[[-0.045, 0.045, 0.014], [0.03, 0.045, 0.014], [0.03, 0.045, -0.014], [-0.045, 0.045, -0.014]], [[-0.05, 0, 0.018], [0.018, 0, 0.018], [0.018, 0, -0.018], [-0.05, 0, -0.018]], [[-0.075, -0.075, 0.016], [-0.018, -0.082, 0.016], [-0.018, -0.082, -0.016], [-0.075, -0.075, -0.016]]], bois); p.membre([[0.03, 0.035, 0], [0.04, 0.004, 0], [0.075, 0.004, 0], [0.085, 0.035, 0]], [[0.004, 0.004], [0.004, 0.004], [0.004, 0.004], [0.004, 0.004]], PIERRE[1], 4, false); };
export function pistolet(): Pliage {
  const p = new Pliage(); poignee(p); canon(p, -0.02, 0.204, 0.066, 0.013);
  p.tendre([pave(-0.06, 0.05, 0.075, 0.012), pave(-0.04, 0.036, 0.086, 0.017), pave(0.1, 0.036, 0.086, 0.016), pave(0.13, 0.045, 0.078, 0.012)], pierre);
  p.pan([[0.19, 0.08, 0], [0.2, 0.093, 0], [0.204, 0.08, 0]], PIERRE[1]); p.pan([[-0.05, 0.08, 0], [-0.075, 0.105, 0], [-0.035, 0.086, 0]], PIERRE[1]); return p;
}
/** La crosse, de la paume à l'épaule. */
const crosse = (p: Pliage, x: number): void => p.tendre([pave(x, -0.075, 0.04, 0.019), pave(x * 0.55, -0.03, 0.05, 0.018), pave(-0.03, 0.02, 0.07, 0.016), pave(0.05, 0.028, 0.074, 0.018)], bois);
export function fusil(): Pliage {
  const p = new Pliage(); crosse(p, -0.35); poignee(p); canon(p, 0.12, 0.748, 0.072, 0.0115);
  p.tendre([pave(-0.02, 0.045, 0.09, 0.015), pave(0.02, 0.036, 0.1, 0.02), pave(0.18, 0.036, 0.098, 0.019), pave(0.21, 0.05, 0.088, 0.014)], pierre);
  p.tendre([pave(0.16, 0.022, 0.064, 0.02), pave(0.4, 0.028, 0.066, 0.019), pave(0.6, 0.04, 0.066, 0.013)], bois);
  // Le levier que l'on tire entre deux coups, et le guidon.
  p.membre([[0.07, 0.08, 0.018], [0.065, 0.07, 0.05]], [[0.005, 0.005], [0.008, 0.008]], PIERRE[2], 4, false); p.pan([[0.7, 0.082, 0], [0.72, 0.105, 0], [0.735, 0.082, 0]], PIERRE[1]);
  for (const x of [0.32, 0.56]) p.tendre([tour(x, 0.026, 1, 5).map(([a, b, c]): P3 => [a, b + 0.056, c * 0.85]), tour(x + 0.018, 0.026, 1, 5).map(([a, b, c]): P3 => [a, b + 0.056, c * 0.85])], LIEN, [false, false]); return p;
}
export function mitraillette(): Pliage {
  const p = new Pliage(); crosse(p, -0.24); poignee(p); canon(p, 0.2, 0.51, 0.07, 0.013, 1.2);
  p.tendre([pave(-0.04, 0.04, 0.092, 0.016), pave(0, 0.034, 0.1, 0.021), pave(0.24, 0.034, 0.1, 0.021), pave(0.28, 0.05, 0.09, 0.016)], pierre);
  // Le chargeur, courbe, devant la main ; une garde de bois sous le canon.
  p.tendre([[[0.1, 0.04, 0.012], [0.15, 0.04, 0.012], [0.15, 0.04, -0.012], [0.1, 0.04, -0.012]], [[0.108, -0.05, 0.012], [0.156, -0.045, 0.012], [0.156, -0.045, -0.012], [0.108, -0.05, -0.012]], [[0.13, -0.135, 0.012], [0.176, -0.122, 0.012], [0.176, -0.122, -0.012], [0.13, -0.135, -0.012]]], LIEN);
  p.tendre([pave(0.24, 0.03, 0.062, 0.018), pave(0.39, 0.036, 0.062, 0.016)], bois); return p;
}
export function tromblon(): Pliage {
  const p = new Pliage(), t = (x: number, r: number): P3[] => tour(x, r, 1, 7).map(([a, b, c]) => [a, b + 0.07, c]); crosse(p, -0.31); poignee(p);
  // Le canon s'ouvre au bout comme une trompette.
  p.tendre([t(0.05, 0.024), t(0.35, 0.02), t(0.52, 0.023), t(0.6, 0.032), t(0.646, 0.05), t(0.64, 0.04), t(0.5, 0.012)], (i, k) => (i > 4 ? 0x1b1a1c : pierre(i, k)));
  p.tendre([pave(0.02, 0.018, 0.066, 0.022), pave(0.3, 0.026, 0.062, 0.02), pave(0.5, 0.036, 0.062, 0.014)], bois);
  p.membre([[-0.01, 0.085, 0], [-0.04, 0.13, 0], [0.005, 0.135, 0]], [[0.008, 0.008], [0.007, 0.007], [0.006, 0.01]], PIERRE[1], 4, false); return p;
}
export const ORAGE = [0x39407e, 0x4a55a4, 0x2c3264, 0x93a6ff] as const;
/** Trois pierres d'orage serrées dans une corde, et une mèche. Cette matière n'existe pas. */
export function charge(): Pliage {
  const p = new Pliage(), t = (x: number, r: number, k: number): P3[] => tour(x, r, 1, 6, k); p.tendre([[[-0.08, 0, 0]], t(-0.055, 0.045, 0), t(0, 0.062, 0.5), t(0.05, 0.043, 0.9), [[0.075, 0, 0]]], (i, k) => ORAGE[(i * 3 + k * 5) % 4]);
  for (const x of [-0.03, 0.026]) p.tendre([tour(x - 0.008, 0.062, 1, 6, 0.3), tour(x + 0.008, 0.062, 1, 6, 0.3)], LIEN, [false, false]);
  p.membre([[0.06, 0, 0], [0.1, 0.015, 0.01], [0.12, 0.045, 0]], [[0.005, 0.005], [0.004, 0.004], [0.003, 0.003]], 0xd9c79a, 4, false); return p;
}
/** N'importe quel objet que l'on tient, d'après son nom : pour le montrer seul. */
const METAL: Record<Metal, number> = { cuivre: 0xc4703f, bronze: 0xb08a3e, fer: 0x7d858e, acier: 0x9aa6b2 };
export function plierObjet(o: Pick<Objet, 'nom' | 'matiere' | 'forme'>): Pliage {
  if (o.forme) return o.forme.sorte === 'arc' ? new Arc(o.forme) : plierArme(o.forme);
  const p = plierNu(o); if (!o.matiere) return p;
  // Du métal à la place de la pierre, et plus de corde : le manche entre dans la tête.
  const c = METAL[o.matiere], k0 = PIERRE.map((x) => new Set([x])); for (const f of p.facettes) { const i = k0.findIndex((s) => s.has(f.couleur)); if (i >= 0) f.couleur = nuance(c, [1.02, 0.84, 1.18][i]); else if (f.couleur === LIEN && o.nom.split(' ')[1] !== 'couteau') f.couleur = nuance(c, 0.7); } return p;
}
function plierNu(o: { nom: string }): Pliage { return ({ couteau, lance, hache, pioche, 'bâton': baton, 'flèche': fleche, pistolet, fusil, mitraillette, tromblon, charge } as Record<string, () => Pliage>)[o.nom.split(' ')[1]]?.() ?? new Arc(); }
/** Une botte de paille ronde sur trois pieds : la cible. Elle regarde vers −x. */
export function cible(r = 0.6): Pliage {
  const p = new Pliage(), n = 12, rond = (x: number, R: number): P3[] => Array.from({ length: n }, (_, k) => [x, 1.15 + R * Math.sin((k / n) * 2 * Math.PI), R * Math.cos((k / n) * 2 * Math.PI)]);
  const paille = [0xd9bd76, 0xcbad63, 0xe3c988];
  const T = [0xa4552f, 0xefe5cd, 0x9c4f2c];
  p.tendre([rond(0.14, r * 0.9), rond(0.1, r), rond(-0.1, r), rond(-0.14, r * 0.92)], (i, k) => paille[(i + k) % 3], [true, false]);
  p.tendre([rond(-0.14, r * 0.92), rond(-0.145, r * 0.62)], (_, k) => paille[k % 3], [false, false]);
  p.tendre([rond(-0.145, r * 0.62), rond(-0.15, r * 0.4)], T[0], [false, false]);
  p.tendre([rond(-0.15, r * 0.4), rond(-0.155, r * 0.18)], T[1], [false, false]);
  p.tendre([rond(-0.155, r * 0.18), [[-0.158, 1.15, 0]]], T[2], [false, false]);
  for (const [z, x] of [[0.42, 0.05], [-0.42, 0.05], [0, 0.75]] as const) p.membre([[x, -0.05, z], [x ? 0.16 : 0.1, 1.55, z * 0.25]], [[0.03, 0.03], [0.024, 0.024]], bois, 4, false);
  return p;
}
/** Le sac, dans le repère du haut du dos (x vers sa gauche, y vers le haut, z devant lui) : une peau pliée, deux bretelles. Plein, il s'arrondit et descend. */
const PEAU = [0x9a7350, 0x876342, 0xa9835c, 0x7a5939];
export function besace(plein: number, ecart = 0): Pliage {
  const p = new Pliage(), f = 0.05 + 0.13 * plein, bas = -0.24 - 0.07 * plein, dos = -0.105 - ecart;
  const rang = (y: number, l: number, e: number): P3[] => [[-l, y, dos], [-l * 1.02, y, dos - e * 0.55], [-l * 0.45, y, dos - e], [l * 0.45, y, dos - e], [l * 1.02, y, dos - e * 0.55], [l, y, dos]];
  p.tendre([rang(0.12, 0.09, 0.045), rang(0.03, 0.125, f * 0.85), rang(-0.12, 0.145, f), rang(bas, 0.115, f * 0.7)], (i, k) => PEAU[(i * 3 + k) % 4]);
  // Le rabat, qui retombe sur le devant du sac.
  const r = f * 0.9 + 0.012;
  p.pan([[-0.1, 0.13, dos], [0.1, 0.13, dos], [0.11, 0.05, dos - r], [-0.11, 0.05, dos - r]], PEAU[3]);
  p.pan([[-0.11, 0.05, dos - r], [0.11, 0.05, dos - r], [0.05, -0.055, dos - f - 0.014], [-0.05, -0.055, dos - f - 0.014]], PEAU[1]);
  for (const s of [-1, 1]) {
    const J: P3[] = [[s * 0.075, 0.11, dos], [s * 0.095, 0.2, -0.06], [s * 0.105, 0.2, 0.04], [s * 0.115, 0.1, 0.125], [s * 0.15, -0.04, 0.09], [s * 0.165, -0.13, -0.02], [s * 0.1, bas * 0.75, dos]];
    for (let i = 1; i < J.length; i++) { const [a, b] = [J[i - 1], J[i]], l = 0.016 * s; p.pan([[a[0] - l, a[1], a[2]], [a[0] + l, a[1], a[2]], [b[0] + l, b[1], b[2]], [b[0] - l, b[1], b[2]]], i % 2 ? LIEN : 0x6b543d); }
  }
  return p;
}
