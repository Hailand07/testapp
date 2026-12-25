import { ShapeUtils, Vector2 } from 'three';
import type { Metal } from '../marcheur/objets';
import { nuance, Pliage, type P3 } from './pliage';

/**
 * Les armes à feu, dessinées pièce par pièce (VISION §7 quinquies, partie 3). Aucun affichage ici.
 * Modèles originaux : aucune marque, aucune copie. Les pièces montrent un principe de jeu, jamais une cote ni une façon de fabriquer ;
 * ce qui pousse le coup reste la pierre d'orage, qui n'existe pas.
 * Repère : la paume à l'origine, le canon vers +x, le haut vers +y.
 */
type P2 = [number, number];
export type Matiere = 'bois' | 'metal' | 'sombre' | 'vif' | 'laiton' | 'orage' | 'noir' | 'verre' | 'cuir';
export type Bois = 'noyer' | 'hetre' | 'ebene';
export interface Piece { nom: string; role: string; matiere: 'bois' | 'métal' | 'pierre d’orage' | 'verre et métal'; forme: Forme; /** Où elle va quand on ouvre l'arme (m). */ ecart: P3 }
export interface Assemblage { nom: string; dit: string; pieces: Piece[] }
export interface Finition { metal: Metal; bois: Bois; /** 0 : sort de l'atelier ; 1 : n'a jamais été entretenue. */ usure: number }
export const NEUVE: Finition = { metal: 'acier', bois: 'noyer', usure: 0 };

export const METAUX: Record<Metal, number> = { cuivre: 0xc4703f, bronze: 0xb08a3e, fer: 0x7d858e, acier: 0x8d9aa8 };
/** Ce que chaque métal devient quand on l'oublie : vert, ou rouille. L'acier résiste mieux. */
const ROUILLE: Record<Metal, number> = { cuivre: 0x5f9583, bronze: 0x6d8a63, fer: 0x5e4034, acier: 0x5c4a42 };
export const ESSENCES: Record<Bois, number> = { noyer: 0x7a4a2c, hetre: 0xb58250, ebene: 0x4a3630 };
const h = (i: number): number => { const s = Math.sin(i * 73.13 + 5.7) * 43758.5453; return s - Math.floor(s); };
const meler = (a: number, b: number, t: number): number => [16, 8, 0].reduce((s, d) => s | (Math.round(((a >> d) & 255) * (1 - t) + ((b >> d) & 255) * t) << d), 0);

/** Un pliage qui sait tailler une plaque, tourner un tube, galber du bois et enrouler un ressort. */
export class Forme extends Pliage {
  constructor(private f: Finition) { super(); }
  /** Une facette : `cache` dit quels côtés ne sont pas des plis. */
  private face(a: number, b: number, c: number, m: Matiere, ton: number, cache = 0): void {
    const { metal, bois, usure } = this.f, n = this.facettes.length, g = h(n), M = METAUX[metal];
    let c0 = { bois: ESSENCES[bois], metal: M, sombre: nuance(M, 0.42), vif: nuance(M, 1.22), laiton: 0xc79a45, orage: [0x39407e, 0x4a55a4, 0x6d7fe0][n % 3], noir: 0x15161a, verre: 0x1d3550, cuir: 0x4b3527 }[m];
    c0 = nuance(c0, ton * (m === 'bois' ? 0.9 + 0.2 * g : 0.96 + 0.08 * g));
    let brille = m === 'metal' || m === 'sombre' || m === 'vif' || m === 'laiton';
    if (usure && m === 'bois') c0 = g < usure * 0.35 ? nuance(c0, 1.2) : meler(c0, 0x8a8072, 0.42 * usure);
    else if (usure && brille && m !== 'laiton') { const t = Math.max(0, Math.min(1, usure * 1.5 - h(n + 40))) * (metal === 'acier' ? 0.6 : 0.78); c0 = nuance(meler(c0, ROUILLE[metal], t), 1 - 0.15 * usure); if (t > 0.35) brille = false; }
    this.tri(a, b, c, c0); const F = this.facettes[n]; if (cache) F.lisse = cache; if (brille) F.brille = true;
  }
  private quatre(a: number, b: number, c: number, d: number, m: Matiere, ton: number): void { this.face(a, b, c, m, ton, 2); this.face(a, c, d, m, ton, 4); }
  /** Une plaque découpée dans son profil, percée de trous, ses arêtes abattues. */
  plaque(F: P2[], e: number, m: Matiere, o: { z?: number; b?: number; trous?: P2[][]; ton?: number } = {}): this {
    const { z = 0, b = Math.min(0.0028, e * 0.5), trous = [], ton = 1 } = o, aire = (L: P2[]) => L.reduce((s, [x, y], i) => { const [u, v] = L[(i + 1) % L.length]; return s + x * v - u * y; }, 0);
    const T = [aire(F) > 0 ? F : [...F].reverse(), ...trous.map((t) => (aire(t) < 0 ? t : [...t].reverse()))];
    const rentre = (L: P2[]): P2[] => L.map((p, i) => {
      const [a, q] = [L[(i + L.length - 1) % L.length], L[(i + 1) % L.length]], n = (u: P2, v: P2): P2 => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; };
      const [u, v] = [n(a, p), n(p, q)], k = b / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k];
    });
    const G = T.map(rentre), V = G.map((L) => L.map(([x, y]) => new Vector2(x, y))), tri = ShapeUtils.triangulateShape(V[0], V.slice(1)), debut: number[] = []; let n = 0; for (const L of G) { debut.push(n); n += L.length; }
    const lot = (i: number) => { let k = debut.length - 1; while (debut[k] > i) k--; return k; }, voisins = (i: number, j: number) => { const k = lot(i), d = Math.abs(i - j); return k === lot(j) && (d === 1 || d === G[k].length - 1); };
    for (const s of [1, -1]) {
      const I = G.flat().map(([x, y]) => this.point([x, y, z + s * e])), B = T.flat().map(([x, y]) => this.point([x, y, z + s * (e - b)]));
      for (const [i, j, k] of tri) { const c = (voisins(j, k) ? 0 : 1) | (voisins(i, k) ? 0 : 2) | (voisins(i, j) ? 0 : 4); if (s > 0) this.face(I[i], I[j], I[k], m, ton, c); else this.face(I[i], I[k], I[j], m, ton, (c & 1) | ((c & 2) << 1) | ((c & 4) >> 1)); }
      G.forEach((L, k) => L.forEach((_, i) => { const p = debut[k] + i, q = debut[k] + ((i + 1) % L.length); if (s > 0) this.quatre(I[p], B[p], B[q], I[q], m, ton * 1.08); else this.quatre(I[p], I[q], B[q], B[p], m, ton * 1.08); }));
      if (s > 0) this.tranche = B; else G.forEach((L, k) => L.forEach((_, i) => { const p = debut[k] + i, q = debut[k] + ((i + 1) % L.length); this.quatre(this.tranche[p], B[p], B[q], this.tranche[q], m, ton * 0.96); }));
    }
    return this;
  }
  private tranche: number[] = [];
  /** Un corps rond autour de l'axe x : ses rayons, de l'arrière vers l'avant. `ame` : le bout avant est creux. `cannele` : le rayon d'un pan sur deux. */
  tourner(S: P2[], y: number, m: Matiere, o: { z?: number; n?: number; ame?: number; ton?: number; cannele?: number } = {}): this {
    const { z = 0, n = 8, ame = 0, ton = 1, cannele = 1 } = o, rang = ([x, r]: P2) => Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * 2 * Math.PI, q = r * (k % 2 ? cannele : 1); return this.point([x, y + q * Math.sin(a), z + q * Math.cos(a)]); });
    const R = S.map(rang); for (let i = 1; i < R.length; i++) for (let k = 0; k < n; k++) { const q = (k + 1) % n; this.quatre(R[i - 1][k], R[i - 1][q], R[i][q], R[i][k], m, ton); }
    const bout = (r: number[], x: number, mm: Matiere, sens: boolean) => { const c = this.point([x, y, z]); r.forEach((a, k) => { const b = r[(k + 1) % n]; if (sens) this.face(c, a, b, mm, ton, 6); else this.face(c, b, a, mm, ton, 6); }); };
    bout(R[0], S[0][0], m, false); const [x, r] = S[S.length - 1];
    if (ame) { const A = rang([x, r * ame]), Z = R[R.length - 1]; for (let k = 0; k < n; k++) { const q = (k + 1) % n; this.quatre(Z[k], Z[q], A[q], A[k], m, ton * 1.1); } const F = rang([x - 0.012, r * ame]); for (let k = 0; k < n; k++) { const q = (k + 1) % n; this.quatre(A[k], A[q], F[q], F[k], 'noir', 1); } bout(F, x - 0.012, 'noir', true); }
    else bout(R[R.length - 1], x, m, true);
    return this;
  }
  /** Du bois galbé : des coupes à huit pans, chacune par son centre, sa demi-hauteur (un vecteur) et sa demi-épaisseur. */
  galbe(S: [P2, P2, number][], m: Matiere = 'bois', ton = 1): this {
    const O: P2[] = [[1, 0.42], [0.5, 1], [-0.45, 0.95], [-1, 0.4], [-1, -0.4], [-0.45, -0.95], [0.5, -1], [1, -0.42]];
    const R = S.map(([c, u, e]) => O.map(([a, b]) => this.point([c[0] + u[0] * a, c[1] + u[1] * a, e * b])));
    for (let i = 1; i < R.length; i++) for (let k = 0; k < 8; k++) { const q = (k + 1) % 8, [a, b, c, d] = [R[i - 1][k], R[i - 1][q], R[i][q], R[i][k]]; if ((i + Math.min(k, 7 - k)) % 2) { this.face(a, b, c, m, ton); this.face(a, c, d, m, ton * 0.97); } else { this.face(a, b, d, m, ton); this.face(b, c, d, m, ton * 0.97); } }
    for (const [r, s] of [[R[0], 0], [R[R.length - 1], 1]] as const) for (let k = 2; k < 8; k++) this.face(r[0], r[s ? k - 1 : k], r[s ? k : k - 1], m, ton * 0.9, (k > 2 ? (s ? 4 : 2) : 0) | (k < 7 ? (s ? 2 : 4) : 0));
    return this;
  }
  /** Le bois d'une crosse ou d'un fût, donné par ses hauteurs : `[x, bas, haut, demi-épaisseur]`. */
  fut(S: [number, number, number, number][], ton = 1): this { return this.galbe(S.map(([x, b, t, e]) => [[x, (b + t) / 2], [0, (t - b) / 2], e]), 'bois', ton); }
  /** La même coupe, en métal : une bague, une plaque au bout du bois. */
  fut2(S: [number, number, number, number][]): this { return this.galbe(S.map(([x, b, t, e]) => [[x, (b + t) / 2], [0, (t - b) / 2], e]), 'metal'); }
  /** Une tige de métal qui passe par ces points. */
  tige(J: P3[], r: number[], m: Matiere = 'vif'): this { const n = this.facettes.length; this.membre(J, r.map((x) => [x, x]), 0, 6, false); this.reprendre(n, m); return this; }
  boule(c: P3, r: number, m: Matiere = 'vif'): this { const n = this.facettes.length, R = (y: number, q: number): P3[] => Array.from({ length: 6 }, (_, k) => [c[0] + q * Math.sin(k * 1.047), c[1] + y, c[2] + q * Math.cos(k * 1.047)]); this.tendre([[[c[0], c[1] - r, c[2]]], R(-r * 0.5, r * 0.87), R(r * 0.5, r * 0.87), [[c[0], c[1] + r, c[2]]]], 0); this.reprendre(n, m); return this; }
  /** Donne sa matière à ce qui vient d'être plié. */
  private reprendre(de: number, m: Matiere): void { for (const { a, b, c } of this.facettes.splice(de)) this.face(a, b, c, m, 1); }
  /** Un fil enroulé autour de l'axe x. */
  ressort(x0: number, x1: number, y: number, r: number, tours: number, fil = 0.0011): this {
    const n = tours * 8, R = Array.from({ length: n + 1 }, (_, i) => { const a = (i / 8) * 2 * Math.PI, x = x0 + ((x1 - x0) * i) / n; return [0, 1, 2].map((k) => { const b = (k / 3) * 2 * Math.PI, q = r + fil * Math.cos(b); return this.point([x + fil * Math.sin(b), y + q * Math.sin(a), q * Math.cos(a)]); }); });
    for (let i = 1; i <= n; i++) for (let k = 0; k < 3; k++) { const q = (k + 1) % 3; this.face(R[i - 1][k], R[i - 1][q], R[i][q], 'vif', 1, 7); this.face(R[i - 1][k], R[i][q], R[i][k], 'vif', 1, 7); }
    return this;
  }
  /** Des boîtes alignées : des stries, des vis, des ailettes. */
  stries(x: number, pas: number, n: number, y0: number, y1: number, e: number, m: Matiere, penche = 0, large = 0.0022): this { for (let i = 0; i < n; i++) { const a = x + i * pas; this.plaque([[a, y0], [a + large, y0], [a + large + penche, y1], [a + penche, y1]], e, m, { b: 0.0006 }); } return this; }
  vis(x: number, y: number, z: number, r = 0.0032): this { return this.plaque(Array.from({ length: 6 }, (_, k): P2 => [x + r * Math.cos(k * 1.047), y + r * Math.sin(k * 1.047)]), 0.0011, 'vif', { z, b: 0.0004 }); }
  /** Une cartouche d'orage : un étui de laiton, un éclat au bout. */
  cartouche(x: number, y: number, l: number, r: number, z = 0): this { this.tourner([[x, r], [x + l * 0.62, r], [x + l * 0.7, r * 0.8]], y, 'laiton', { z, n: 6 }); return this.tourner([[x + l * 0.68, r * 0.74], [x + l * 0.86, r * 0.6], [x + l, r * 0.12]], y, 'orage', { z, n: 6 }); }
}

type Poser = (nom: string, matiere: Piece['matiere'], role: string, ecart: P3, faire: (f: Forme) => unknown) => void;
const ROLES = {
  canon: 'Il guide le coup. Plus il est long, plus l’arme est précise.', ressort: 'Comprimé par le recul, il ramène la culasse en place.', detente: 'Le doigt la presse, elle libère ce qui frappe.',
  chargeur: 'Il tient les cartouches et les pousse vers le haut.', cartouches: 'Un étui de laiton, un éclat de pierre d’orage. Elle n’existe que dans Axiome.', visee: 'On aligne l’arrière et l’avant sur la cible.',
  crosse: 'Contre l’épaule, elle rend le recul au corps.', garde: 'Du bois autour du canon : la main ne se brûle pas.', poignee: 'La main qui tire se ferme dessus.', chien: 'Il bascule et frappe la cartouche.', pontet: 'Il protège la détente des coups et des branches.', culasse: 'Elle ferme l’arrière du canon au moment du coup.', couche: 'Une plaque au bout du bois : il ne se fend pas.',
};
const detente = (f: Forme, x: number, y: number) => f.plaque(([[x, y], [x + 0.009, y], [x + 0.007, y - 0.012], [x + 0.011, y - 0.024], [x + 0.007, y - 0.025], [x + 0.001, y - 0.013]]), 0.003, 'vif', { b: 0.0008 });
/** Un pontet : une bande de métal autour de la détente. */
const pontet = (f: Forme, x0: number, x1: number, y: number, bas: number) => f.plaque(([[x0 - 0.012, y], [x1 + 0.012, y], [x1 + 0.01, y - 0.004], [x1, y - 0.008], [x1 - 0.004, bas + 0.006], [x1 - 0.014, bas], [x0 + 0.012, bas], [x0 + 0.002, bas + 0.007], [x0 - 0.002, y - 0.007]]), 0.0055, 'sombre', { b: 0.0012, trous: [([[x0 + 0.004, y - 0.004], [x1 - 0.004, y - 0.004], [x1 - 0.008, bas + 0.007], [x1 - 0.016, bas + 0.004], [x0 + 0.014, bas + 0.004], [x0 + 0.006, bas + 0.01]])] });
/** Les cartouches rangées dans le chargeur : combien, de combien chacune descend et recule sous la précédente, et leur quinconce. */
export const PILES = { pistolet: { n: 8, x: -0.0023, y: -0.0112, z: 0 }, mitraillette: { n: 30, x: 0, y: -0.0057, z: 0.0036 }, assaut: { n: 30, x: 0.00052, y: -0.0056, z: 0.0055 }, fusil: { n: 5, x: 0, y: -0.0085, z: 0.0045 }, precision: { n: 5, x: 0, y: -0.0132, z: 0 } } as const;
/** Celle du dessous en premier : celle du dessus part d'abord. */
const colonne = (f: Forme, n: keyof typeof PILES, x: number, y: number, l: number, r: number) => { const p = PILES[n]; for (let i = p.n - 1; i >= 0; i--) f.cartouche(x + i * p.x, y + i * p.y, l, r, i % 2 ? p.z : -p.z); };
const poignee = (f: Forme, x = 0) => f.galbe([[[x + 0.004, 0.03], [0.023, 0], 0.0135], [[x - 0.001, 0.004], [0.0215, -0.004], 0.0155], [[x - 0.01, -0.03], [0.021, -0.006], 0.0165], [[x - 0.021, -0.062], [0.0225, -0.0065], 0.016], [[x - 0.028, -0.082], [0.024, -0.007], 0.0165], [[x - 0.03, -0.088], [0.0215, -0.0065], 0.013]]);
const lame = (f: Forme, x: number, y0: number, y1: number, l = 0.012) => f.plaque(([[x, y0], [x + l, y0], [x + l * 0.8, y1], [x + l * 0.55, y1]]), 0.0018, 'sombre', { b: 0.0005 });

const DESSINS = {
  pistolet: ['Le pistolet', 'Une main suffit', (p: Poser) => {
    p('la glissière', 'métal', 'À chaque coup elle recule, éjecte l’étui et remonte une cartouche.', [-0.02, 0.085, 0], (f) => {
      f.plaque([[-0.064, 0.05], [0.139, 0.05], [0.143, 0.056], [0.143, 0.074], [0.133, 0.0845], [-0.058, 0.0845], [-0.068, 0.077], [-0.068, 0.054]], 0.0132, 'metal', { b: 0.0036 });
      f.stries(-0.056, 0.0052, 7, 0.055, 0.077, 0.0139, 'sombre', 0.002).stries(0.108, 0.0052, 4, 0.055, 0.077, 0.0139, 'sombre', 0.002);
      f.plaque([[0.022, 0.0665], [0.062, 0.0665], [0.062, 0.0785], [0.022, 0.0785]], 0.0012, 'noir', { z: 0.0125, b: 0.0004 }).plaque([[0.03, 0.0675], [0.056, 0.0675], [0.056, 0.0745], [0.03, 0.0745]], 0.0008, 'vif', { z: 0.0135, b: 0.0003 });
    });
    p('la visée', 'métal', ROLES.visee, [-0.02, 0.125, 0], (f) => { lame(f, 0.121, 0.0843, 0.0915); for (const z of [-0.0055, 0.0055]) f.plaque([[-0.056, 0.0843], [-0.042, 0.0843], [-0.045, 0.0915], [-0.056, 0.0915]], 0.0032, 'sombre', { z, b: 0.0008 }); });
    p('le canon', 'métal', ROLES.canon, [0.055, 0.045, 0], (f) => f.tourner([[0.018, 0.0095], [0.05, 0.0095], [0.054, 0.0072], [0.146, 0.0072]], 0.069, 'vif', { ame: 0.6 }));
    p('le ressort', 'métal', ROLES.ressort, [0.06, 0.012, 0], (f) => { f.tourner([[0.034, 0.0022], [0.136, 0.0022], [0.136, 0.0048], [0.139, 0.0048]], 0.0565, 'sombre', { n: 6 }); f.ressort(0.038, 0.135, 0.0565, 0.0042, 14, 0.0008); });
    p('la carcasse', 'métal', 'Tout s’accroche à elle. Elle ne bouge jamais.', [0, 0, 0], (f) => {
      f.plaque([[-0.06, 0.049], [-0.066, 0.041], [-0.047, 0.034], [-0.037, 0.018], [-0.036, -0.005], [-0.052, -0.066], [-0.054, -0.082], [-0.002, -0.088], [0.004, -0.076], [0.019, -0.012], [0.024, -0.003], [0.036, -0.01], [0.066, -0.01], [0.079, -0.003], [0.082, 0.018], [0.09, 0.028], [0.134, 0.031], [0.138, 0.036], [0.138, 0.049]], 0.0108, 'sombre', { b: 0.0026, trous: [[[0.031, 0.021], [0.07, 0.024], [0.074, 0.016], [0.072, 0.002], [0.063, -0.005], [0.039, -0.005], [0.03, 0.003]]] });
      f.stries(0.094, 0.009, 4, 0.0285, 0.0325, 0.008, 'sombre', 0, 0.005).plaque([[0.004, 0.036], [0.034, 0.036], [0.036, 0.041], [0.008, 0.043]], 0.0012, 'metal', { z: -0.0118, b: 0.0004 }).vis(0.045, 0.04, 0.0112).vis(0.045, 0.04, -0.0112);
    });
    p('la détente', 'métal', ROLES.detente, [0.02, -0.055, 0], (f) => detente(f, 0.042, 0.026));
    p('le chien', 'métal', ROLES.chien, [-0.055, 0.04, 0], (f) => f.plaque([[-0.056, 0.05], [-0.064, 0.05], [-0.074, 0.064], [-0.084, 0.069], [-0.082, 0.075], [-0.072, 0.075], [-0.06, 0.066]], 0.0036, 'vif', { b: 0.0009 }));
    p('le chargeur', 'métal', ROLES.chargeur, [-0.028, -0.115, 0], (f) => { f.plaque([[-0.031, 0.03], [0.014, 0.03], [-0.008, -0.088], [-0.049, -0.083]], 0.0075, 'metal', { b: 0.0015 }).plaque([[-0.057, -0.082], [-0.0, -0.089], [-0.0005, -0.097], [-0.059, -0.09]], 0.0118, 'sombre', { b: 0.002 }); for (let i = 0; i < 5; i++) f.plaque([[-0.014 - i * 0.0042, 0.01 - i * 0.017], [-0.008 - i * 0.0042, 0.009 - i * 0.017], [-0.009 - i * 0.0042, 0.003 - i * 0.017], [-0.015 - i * 0.0042, 0.004 - i * 0.017]], 0.0079, 'noir', { b: 0.0002 }); });
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [0.062, -0.1, 0], (f) => { colonne(f, 'pistolet', -0.024, 0.035, 0.036, 0.005); });
    for (const s of [1, -1]) p('la plaquette', 'bois', 'Le bois de la poignée : il ne glisse pas et ne gèle pas la main.', [-0.012, 0, s * 0.075], (f) => { f.plaque([[-0.033, 0.03], [0.02, 0.03], [0.022, 0.012], [0.013, -0.016], [-0.001, -0.076], [-0.049, -0.07], [-0.034, -0.008]], 0.0036, 'bois', { z: s * 0.0128, b: 0.0024 }); for (let i = 0; i < 6; i++) f.plaque([[-0.03 - i * 0.0024, 0.002 - i * 0.011], [0.011 - i * 0.0026, 0.0 - i * 0.011], [0.0106 - i * 0.0026, -0.0022 - i * 0.011], [-0.0304 - i * 0.0024, -0.0002 - i * 0.011]], 0.0005, 'bois', { z: s * 0.0166, b: 0.0002, ton: 0.6 }); f.vis(-0.006, 0.02, s * 0.0166).vis(-0.026, -0.062, s * 0.0166); });
  }],
  barillet: ['Le barillet', 'Six coups, rien ne s’enraye', (p: Poser) => {
    p('le canon', 'métal', ROLES.canon, [0.1, 0, 0], (f) => { f.tourner([[0.084, 0.0125], [0.094, 0.011], [0.226, 0.0098], [0.232, 0.0108], [0.236, 0.0098]], 0.077, 'metal', { ame: 0.55 }).plaque([[0.084, 0.084], [0.23, 0.084], [0.23, 0.0905], [0.084, 0.0925]], 0.0042, 'metal', { b: 0.001 }).plaque([[0.084, 0.054], [0.16, 0.057], [0.176, 0.064], [0.176, 0.07], [0.084, 0.07]], 0.0066, 'metal', { b: 0.002 }); lame(f, 0.2, 0.09, 0.103, 0.024); });
    p('la carcasse', 'métal', 'Tout s’accroche à elle. Sa fenêtre reçoit le barillet.', [0, 0, 0], (f) => {
      f.plaque([[-0.03, 0.094], [0.074, 0.094], [0.086, 0.09], [0.086, 0.036], [0.074, 0.026], [0.03, 0.022], [0.014, 0.008], [0.0, -0.01], [-0.018, -0.052], [-0.036, -0.05], [-0.03, -0.012], [-0.034, 0.02], [-0.046, 0.044], [-0.036, 0.062], [-0.034, 0.08]], 0.0088, 'metal', { b: 0.0024, trous: [[[0.018, 0.085], [0.072, 0.085], [0.072, 0.042], [0.018, 0.042]]] });
      f.vis(-0.008, 0.05, 0.0092).vis(0.0, 0.03, 0.0092).vis(-0.008, 0.05, -0.0092).vis(0.0, 0.03, -0.0092); for (const z of [-0.0035, 0.0035]) f.plaque([[-0.028, 0.0935], [-0.016, 0.0935], [-0.018, 0.1], [-0.028, 0.1]], 0.002, 'sombre', { z, b: 0.0005 });
    });
    p('le barillet', 'métal', 'Il tourne d’un sixième à chaque coup et présente la chambre suivante.', [0.01, 0.0, 0.085], (f) => { f.tourner([[0.02, 0.0195], [0.034, 0.0208]], 0.0635, 'sombre', { n: 12 }).tourner([[0.034, 0.0208], [0.067, 0.0208], [0.0705, 0.0195]], 0.0635, 'sombre', { n: 12, cannele: 0.86 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI + 0.52; f.tourner([[0.0702, 0.0048], [0.0712, 0.0048]], 0.0635 + 0.0128 * Math.sin(a), 'noir', { z: 0.0128 * Math.cos(a), n: 6 }); } });
    p('l’axe', 'métal', 'Le barillet tourne autour. Poussé, il chasse les étuis vides.', [0.09, -0.055, 0], (f) => f.tourner([[0.012, 0.0022], [0.078, 0.0022], [0.078, 0.0034], [0.15, 0.0034], [0.15, 0.005], [0.158, 0.005]], 0.0635, 'vif', { n: 6 }));
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [0.0, 0.085, 0.05], (f) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI + 0.52; f.cartouche(0.02, 0.0635 + 0.0128 * Math.sin(a), 0.044, 0.0044, 0.0128 * Math.cos(a)); } });
    p('le chien', 'métal', ROLES.chien, [-0.055, 0.045, 0], (f) => f.plaque([[-0.02, 0.058], [-0.036, 0.06], [-0.05, 0.078], [-0.066, 0.088], [-0.064, 0.095], [-0.05, 0.094], [-0.04, 0.09], [-0.034, 0.096], [-0.026, 0.09]], 0.0038, 'vif', { b: 0.001 }));
    p('la détente', 'métal', ROLES.detente, [0.022, -0.03, 0], (f) => detente(f, 0.034, 0.024));
    p('le pontet', 'métal', ROLES.pontet, [0.03, -0.075, 0], (f) => pontet(f, 0.02, 0.072, 0.027, -0.013));
    p('la crosse', 'bois', ROLES.poignee, [-0.075, -0.055, 0], (f) => { f.galbe([[[-0.024, 0.04], [0.0185, 0.004], 0.0122], [[-0.015, 0.012], [0.0185, -0.002], 0.0148], [[-0.017, -0.018], [0.0175, -0.005], 0.0158], [[-0.03, -0.05], [0.0205, -0.0095], 0.0165], [[-0.045, -0.076], [0.0245, -0.0125], 0.0168], [[-0.05, -0.083], [0.021, -0.0115], 0.0128]]); for (const s of [1, -1]) f.vis(-0.018, -0.012, s * 0.0158, 0.0042); });
  }],
  mitraillette: ['La mitraillette', 'Courte, et elle ne s’arrête pas', (p: Poser) => {
    p('le manchon', 'métal', 'Percé de trous : l’air passe et refroidit le canon.', [0.2, 0, 0], (f) => { f.tourner([[0.2, 0.021], [0.206, 0.0188], [0.392, 0.0188], [0.398, 0.0165]], 0.072, 'sombre', { ame: 0.62 }); for (const s of [1, -1]) for (let i = 0; i < 7; i++) f.plaque([[0.222 + i * 0.023, 0.066], [0.236 + i * 0.023, 0.066], [0.239 + i * 0.023, 0.072], [0.236 + i * 0.023, 0.078], [0.222 + i * 0.023, 0.078], [0.219 + i * 0.023, 0.072]], 0.0006, 'noir', { z: s * 0.0174, b: 0.0002 }); lame(f, 0.374, 0.089, 0.1105, 0.016); });
    p('le canon', 'métal', ROLES.canon, [0.16, -0.06, 0], (f) => f.tourner([[0.16, 0.0115], [0.2, 0.0115], [0.204, 0.0085], [0.418, 0.0085], [0.42, 0.0105], [0.432, 0.0105]], 0.072, 'vif', { ame: 0.55 }));
    p('le boîtier', 'métal', 'Le tube où court la culasse. Tout s’accroche à lui.', [0, 0, 0], (f) => {
      f.tourner([[-0.082, 0.0185], [-0.076, 0.0212], [0.192, 0.0212], [0.2, 0.0225], [0.206, 0.0225]], 0.072, 'metal').plaque([[-0.076, 0.056], [0.17, 0.056], [0.17, 0.036], [0.112, 0.03], [0.02, 0.026], [-0.04, 0.026], [-0.076, 0.04]], 0.0122, 'metal', { b: 0.0026 });
      for (const z of [-0.0062, 0.0062]) f.plaque([[-0.026, 0.098], [-0.014, 0.098], [-0.0155, 0.1105], [-0.0245, 0.1105]], 0.0022, 'sombre', { z, b: 0.0006 });
      f.plaque([[0.085, 0.067], [0.145, 0.067], [0.145, 0.0785], [0.085, 0.0785]], 0.0008, 'noir', { z: 0.0194, b: 0.0003 }).plaque([[-0.03, 0.0905], [-0.012, 0.0905], [-0.0135, 0.1], [-0.0265, 0.1]], 0.0084, 'sombre', { b: 0.0012 }).vis(-0.05, 0.044, 0.0126).vis(0.06, 0.04, 0.0126).vis(-0.05, 0.044, -0.0126).vis(0.06, 0.04, -0.0126);
    });
    p('la culasse', 'métal', ROLES.culasse, [-0.02, 0.085, 0], (f) => f.tourner([[0.06, 0.0145], [0.064, 0.016], [0.142, 0.016], [0.146, 0.012]], 0.072, 'vif').plaque([[0.066, 0.068], [0.076, 0.068], [0.076, 0.076], [0.066, 0.076]], 0.012, 'vif', { z: 0.027, b: 0.002 }).tourner([[0.062, 0.006], [0.08, 0.006]], 0.072, 'sombre', { z: 0.041, n: 6 }));
    p('le ressort', 'métal', ROLES.ressort, [-0.12, 0.085, 0], (f) => { f.tourner([[-0.074, 0.0125], [-0.069, 0.0125], [-0.069, 0.003], [0.055, 0.003]], 0.072, 'sombre', { n: 6 }); f.ressort(-0.067, 0.056, 0.072, 0.009, 13, 0.0012); });
    p('la détente', 'métal', ROLES.detente, [0.035, -0.045, 0], (f) => detente(f, 0.042, 0.028));
    p('le pontet', 'métal', ROLES.pontet, [0.05, -0.09, 0], (f) => pontet(f, 0.028, 0.08, 0.029, -0.012));
    p('la poignée', 'bois', ROLES.poignee, [-0.03, -0.095, 0], (f) => poignee(f));
    p('le chargeur', 'métal', ROLES.chargeur, [0.02, -0.13, 0], (f) => { f.plaque([[0.119, 0.044], [0.155, 0.044], [0.155, -0.135], [0.119, -0.135]], 0.0085, 'sombre', { b: 0.002 }).plaque([[0.115, -0.134], [0.16, -0.134], [0.158, -0.142], [0.117, -0.142]], 0.0108, 'metal', { b: 0.002 }).plaque([[0.112, 0.034], [0.162, 0.034], [0.16, 0.012], [0.114, 0.012]], 0.0118, 'metal', { b: 0.0024 }); for (const s of [1, -1]) f.plaque([[0.128, 0.0], [0.133, 0.0], [0.133, -0.122], [0.128, -0.122]], 0.0008, 'metal', { z: s * 0.0087, b: 0.0003 }).plaque([[0.141, 0.0], [0.146, 0.0], [0.146, -0.122], [0.141, -0.122]], 0.0008, 'metal', { z: s * 0.0087, b: 0.0003 }); });
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [0.1, -0.1, 0], (f) => { colonne(f, 'mitraillette', 0.121, 0.048, 0.032, 0.0046); });
    p('la crosse', 'bois', ROLES.crosse, [-0.13, -0.02, 0], (f) => f.fut([[-0.076, 0.032, 0.074, 0.0135], [-0.11, 0.022, 0.066, 0.0165], [-0.16, 0.0, 0.064, 0.018], [-0.24, -0.042, 0.066, 0.0195], [-0.3, -0.066, 0.068, 0.0205], [-0.322, -0.07, 0.066, 0.02]]).vis(-0.092, 0.05, 0.015).vis(-0.092, 0.05, -0.015));
    p('la plaque de couche', 'métal', ROLES.couche, [-0.2, -0.02, 0], (f) => f.fut2([[-0.322, -0.071, 0.067, 0.0202], [-0.329, -0.07, 0.066, 0.0195]]));
  }],
  assaut: ['Le fusil d’assaut', 'Loin, ou en rafale', (p: Poser) => {
    p('le canon', 'métal', ROLES.canon, [0.21, 0, 0], (f) => { f.tourner([[0.16, 0.0125], [0.2, 0.0115], [0.42, 0.0085], [0.535, 0.0085], [0.538, 0.0125], [0.59, 0.0125]], 0.068, 'sombre', { ame: 0.5 }); f.stries(0.546, 0.011, 4, 0.06, 0.076, 0.0128, 'noir', 0, 0.004); f.plaque([[0.452, 0.058], [0.486, 0.058], [0.486, 0.084], [0.474, 0.106], [0.462, 0.106], [0.452, 0.09]], 0.0075, 'sombre', { b: 0.002 }); lame(f, 0.462, 0.104, 0.1205, 0.012); });
    p('le tube à gaz', 'métal', 'Un peu du souffle revient par ici et pousse la culasse.', [0.17, 0.065, 0], (f) => f.tourner([[0.21, 0.0095], [0.45, 0.0085], [0.453, 0.0105], [0.474, 0.0105]], 0.0925, 'metal', { n: 8 }));
    p('le boîtier', 'métal', 'Une boîte d’acier plié. Tout s’accroche à elle.', [0, 0, 0], (f) => { f.plaque([[-0.09, 0.08], [0.19, 0.08], [0.2, 0.074], [0.2, 0.05], [0.188, 0.034], [0.09, 0.03], [0.02, 0.024], [-0.07, 0.024], [-0.094, 0.04]], 0.0155, 'metal', { b: 0.003 }); f.plaque([[0.09, 0.04], [0.16, 0.044], [0.16, 0.052], [0.09, 0.05]], 0.0006, 'sombre', { z: 0.0158, b: 0.0002 }).plaque([[-0.012, 0.055], [0.05, 0.062], [0.052, 0.056], [0.0, 0.046], [-0.012, 0.046]], 0.0014, 'vif', { z: 0.0165, b: 0.0004 }); for (const s of [1, -1]) for (const [x, y] of [[-0.072, 0.06], [-0.05, 0.036], [0.075, 0.042], [0.18, 0.062], [0.18, 0.044]]) f.vis(x, y, s * 0.0158, 0.0026); });
    p('le couvercle', 'métal', 'Il garde la poussière dehors. On l’ôte pour nettoyer.', [-0.03, 0.135, 0], (f) => { f.plaque([[-0.088, 0.08], [0.128, 0.08], [0.128, 0.101], [0.12, 0.1045], [-0.074, 0.1045], [-0.088, 0.096]], 0.0142, 'metal', { b: 0.0052 }); f.stries(-0.06, 0.028, 6, 0.082, 0.1, 0.0147, 'sombre', 0, 0.004); });
    p('la hausse', 'métal', ROLES.visee, [0.06, 0.12, 0], (f) => { for (const z of [-0.0072, 0.0072]) f.plaque([[0.13, 0.112], [0.14, 0.112], [0.139, 0.1205], [0.131, 0.1205]], 0.0026, 'vif', { z, b: 0.0007 }); f.plaque([[0.134, 0.08], [0.2, 0.08], [0.2, 0.094], [0.176, 0.1], [0.146, 0.114], [0.136, 0.114]], 0.0085, 'sombre', { b: 0.002 }).plaque([[0.13, 0.108], [0.14, 0.108], [0.14, 0.1135], [0.13, 0.1135]], 0.0098, 'vif', { b: 0.001 }); });
    p('la culasse', 'métal', ROLES.culasse, [0.02, 0.085, 0], (f) => f.plaque([[0.03, 0.066], [0.128, 0.066], [0.134, 0.076], [0.134, 0.092], [0.02, 0.092], [0.02, 0.078]], 0.0105, 'vif', { b: 0.0025 }).plaque([[0.108, 0.078], [0.12, 0.078], [0.118, 0.088], [0.11, 0.088]], 0.011, 'vif', { z: 0.022, b: 0.002 }));
    p('le ressort', 'métal', ROLES.ressort, [-0.12, 0.09, 0], (f) => { f.tourner([[-0.082, 0.008], [-0.077, 0.008], [-0.077, 0.0025], [0.04, 0.0025]], 0.088, 'sombre', { n: 6 }); f.ressort(-0.076, 0.018, 0.088, 0.0062, 14, 0.001); });
    p('la garde basse', 'bois', ROLES.garde, [0.17, -0.06, 0], (f) => { f.plaque([[0.2, 0.036], [0.2, 0.08], [0.43, 0.08], [0.43, 0.052], [0.415, 0.04], [0.23, 0.03]], 0.0205, 'bois', { b: 0.0065 }); for (const s of [1, -1]) for (let i = 0; i < 4; i++) f.plaque([[0.245 + i * 0.043, 0.053], [0.272 + i * 0.043, 0.053], [0.277 + i * 0.043, 0.06], [0.272 + i * 0.043, 0.067], [0.245 + i * 0.043, 0.067], [0.24 + i * 0.043, 0.06]], 0.0006, 'noir', { z: s * 0.0205, b: 0.0002 }); });
    p('la garde haute', 'bois', ROLES.garde, [0.12, 0.105, 0], (f) => f.fut([[0.204, 0.081, 0.104, 0.0125], [0.24, 0.081, 0.108, 0.0155], [0.36, 0.081, 0.107, 0.015], [0.4, 0.081, 0.102, 0.0125]]));
    p('la détente', 'métal', ROLES.detente, [0.035, -0.05, 0], (f) => detente(f, 0.044, 0.027));
    p('le pontet', 'métal', ROLES.pontet, [0.045, -0.09, 0], (f) => pontet(f, 0.028, 0.082, 0.027, -0.014));
    p('la poignée', 'bois', ROLES.poignee, [-0.035, -0.095, 0], (f) => poignee(f, -0.004));
    p('le chargeur', 'métal', ROLES.chargeur, [0.05, -0.13, 0], (f) => { f.plaque([[0.108, 0.042], [0.166, 0.042], [0.17, -0.05], [0.18, -0.128], [0.126, -0.135], [0.114, -0.055]], 0.0115, 'sombre', { b: 0.0026 }).plaque([[0.184, -0.126], [0.122, -0.134], [0.121, -0.143], [0.185, -0.135]], 0.013, 'metal', { b: 0.002 }); for (const s of [1, -1]) for (const k of [0, 1]) f.plaque([[0.123 + k * 0.02, 0.018], [0.13 + k * 0.02, 0.018], [0.134 + k * 0.02, -0.052], [0.143 + k * 0.02, -0.12], [0.136 + k * 0.02, -0.12], [0.127 + k * 0.02, -0.052]], 0.0008, 'metal', { z: s * 0.0118, b: 0.0003 }); });
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [0.135, -0.11, 0], (f) => { colonne(f, 'assaut', 0.112, 0.049, 0.048, 0.0052); });
    p('la crosse', 'bois', ROLES.crosse, [-0.14, -0.015, 0], (f) => f.plaque([[-0.088, 0.036], [-0.088, 0.077], [-0.13, 0.08], [-0.33, 0.076], [-0.33, -0.058], [-0.29, -0.06], [-0.262, -0.05], [-0.2, 0.004], [-0.13, 0.026]], 0.0185, 'bois', { b: 0.0065, trous: [[[-0.29, 0.046], [-0.165, 0.052], [-0.15, 0.044], [-0.205, 0.026], [-0.272, -0.026], [-0.294, -0.022]]] }));
    p('la plaque de couche', 'métal', ROLES.couche, [-0.21, -0.015, 0], (f) => f.fut2([[-0.33, -0.061, 0.079, 0.0195], [-0.339, -0.059, 0.077, 0.019]]));
  }],
  fusil: ['Le fusil', 'Un coup, loin et juste', (p: Poser) => {
    p('le canon', 'métal', ROLES.canon, [0.13, 0.075, 0], (f) => { f.tourner([[0.12, 0.0155], [0.17, 0.0145], [0.21, 0.0115], [0.46, 0.0095], [0.742, 0.008], [0.744, 0.0092], [0.75, 0.0092]], 0.071, 'sombre', { ame: 0.5 }); lame(f, 0.716, 0.077, 0.096, 0.016); f.plaque([[0.226, 0.08], [0.29, 0.08], [0.286, 0.086], [0.24, 0.094], [0.228, 0.094]], 0.0065, 'sombre', { b: 0.0014 }); });
    p('le boîtier', 'métal', 'Il relie le canon, la culasse et le bois.', [0.0, 0.075, 0], (f) => f.tourner([[-0.012, 0.0125], [-0.008, 0.0145], [0.03, 0.0148], [0.034, 0.0148]], 0.071, 'metal').plaque([[-0.02, 0.046], [0.128, 0.046], [0.128, 0.068], [0.034, 0.064], [-0.02, 0.06]], 0.0145, 'metal', { b: 0.003 }).tourner([[0.106, 0.0158], [0.128, 0.0168], [0.134, 0.0155]], 0.071, 'metal'));
    p('la culasse', 'métal', 'On la tire à la main entre deux coups. Elle ferme l’arrière du canon.', [-0.1, 0.135, 0], (f) => { f.tourner([[-0.045, 0.0075], [-0.04, 0.0105], [-0.018, 0.0105], [-0.014, 0.0098], [0.104, 0.0098], [0.108, 0.0072]], 0.073, 'vif'); f.tige([[0.008, 0.073, 0.008], [0.006, 0.068, 0.028], [0.0, 0.048, 0.042]], [0.0052, 0.0042, 0.0038]); f.boule([0, 0.044, 0.045], 0.0088); });
    p('le ressort', 'métal', 'Il lance l’aiguille qui frappe la cartouche.', [-0.21, 0.135, 0], (f) => { f.tourner([[-0.04, 0.003], [0.085, 0.003], [0.092, 0.0012]], 0.073, 'sombre', { n: 6 }); f.ressort(-0.02, 0.07, 0.073, 0.0058, 12, 0.001); });
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [0.05, 0.155, 0], (f) => { colonne(f, 'fusil', 0.04, 0.054, 0.062, 0.0056); });
    p('la monture', 'bois', 'D’une seule pièce, de l’épaule au bout du canon.', [0, 0, 0], (f) => f.fut([[-0.345, -0.098, 0.03, 0.021], [-0.32, -0.096, 0.036, 0.0215], [-0.25, -0.076, 0.041, 0.021], [-0.17, -0.052, 0.044, 0.0195], [-0.1, -0.036, 0.04, 0.0172], [-0.055, -0.033, 0.034, 0.0158], [-0.02, -0.022, 0.044, 0.0165], [0.02, 0.0, 0.052, 0.0195], [0.08, 0.008, 0.055, 0.0215], [0.16, 0.014, 0.058, 0.0222], [0.27, 0.026, 0.064, 0.0205], [0.36, 0.032, 0.067, 0.0185], [0.47, 0.04, 0.069, 0.0165], [0.56, 0.046, 0.069, 0.0145], [0.578, 0.05, 0.067, 0.011]]));
    for (const [x, k] of [[0.34, 1], [0.535, 0.84]]) p('la bague', 'métal', 'Elle serre le canon contre le bois.', [0.13 + (k < 1 ? 0.05 : 0), -0.0, 0], (f) => f.fut2([[x, 0.029 + (1 - k) * 0.08, 0.0835, 0.0205 * k], [x + 0.014, 0.03 + (1 - k) * 0.08, 0.083, 0.02 * k]]));
    p('la détente', 'métal', ROLES.detente, [0.02, -0.065, 0], (f) => detente(f, 0.036, 0.004));
    p('le pontet', 'métal', ROLES.pontet, [0.04, -0.1, 0], (f) => { pontet(f, 0.018, 0.074, 0.004, -0.034); f.plaque([[0.076, 0.012], [0.146, 0.018], [0.146, 0.01], [0.136, 0.004], [0.084, -0.003], [0.076, 0.002]], 0.0135, 'sombre', { b: 0.002 }); });
    p('la plaque de couche', 'métal', ROLES.couche, [-0.07, 0, 0], (f) => f.fut2([[-0.345, -0.099, 0.031, 0.0213], [-0.352, -0.097, 0.028, 0.0205]]));
  }],
  precision: ['Le fusil à lunette', 'Il voit ce que l’œil ne voit pas', (p: Poser) => {
    p('la lunette', 'verre et métal', 'Des lentilles rapprochent la cible : la lumière plie en les traversant.', [-0.01, 0.15, 0], (f) => { f.tourner([[-0.085, 0.0185], [-0.045, 0.0195], [-0.028, 0.0135], [0.1, 0.0135], [0.13, 0.0135], [0.17, 0.0245], [0.235, 0.0255]], 0.133, 'sombre', { n: 10 }); f.tourner([[0.2352, 0.0215], [0.2362, 0.0215]], 0.133, 'verre', { n: 10 }).tourner([[-0.0862, 0.0155], [-0.0852, 0.0155]], 0.133, 'verre', { n: 10 }); f.plaque([[0.044, 0.14], [0.062, 0.14], [0.062, 0.158], [0.058, 0.161], [0.048, 0.161], [0.044, 0.158]], 0.0085, 'metal', { b: 0.002 }).plaque([[0.044, 0.124], [0.062, 0.124], [0.062, 0.142], [0.044, 0.142]], 0.006, 'metal', { z: 0.0185, b: 0.002 }); });
    for (const x of [-0.008, 0.094]) p('le collier', 'métal', 'Il tient la lunette bien droite sur l’arme.', [0, 0.09, 0], (f) => f.fut2([[x, 0.117, 0.149, 0.0165], [x + 0.014, 0.117, 0.149, 0.0165]]).plaque([[x - 0.004, 0.084], [x + 0.018, 0.084], [x + 0.014, 0.119], [x, 0.119]], 0.0075, 'sombre', { b: 0.002 }));
    p('le canon', 'métal', ROLES.canon, [0.16, 0.055, 0], (f) => { f.tourner([[0.12, 0.0175], [0.2, 0.0165], [0.24, 0.0135], [0.74, 0.0115], [0.742, 0.0165], [0.8, 0.0165]], 0.071, 'sombre', { ame: 0.45 }); f.stries(0.752, 0.014, 3, 0.062, 0.08, 0.0168, 'noir', 0, 0.006); });
    p('le boîtier', 'métal', 'Il relie le canon, la culasse et le bois.', [0, 0.055, 0], (f) => f.plaque([[-0.026, 0.044], [0.13, 0.044], [0.134, 0.05], [0.134, 0.084], [0.106, 0.088], [0.1, 0.07], [0.036, 0.07], [0.03, 0.088], [-0.016, 0.088], [-0.026, 0.076]], 0.0165, 'metal', { b: 0.0035 }));
    p('la culasse', 'métal', 'On la tire à la main entre deux coups. Elle ferme l’arrière du canon.', [-0.12, 0.095, 0], (f) => { f.tourner([[-0.062, 0.0085], [-0.057, 0.012], [-0.028, 0.012], [-0.026, 0.0105], [0.104, 0.0105], [0.108, 0.0075]], 0.0735, 'vif'); f.tige([[-0.004, 0.073, 0.014], [-0.008, 0.066, 0.034], [-0.018, 0.045, 0.05]], [0.0055, 0.0045, 0.004]); f.boule([-0.019, 0.04, 0.054], 0.0105); });
    p('le chargeur', 'métal', ROLES.chargeur, [0.03, -0.115, 0], (f) => f.plaque([[0.082, 0.04], [0.15, 0.04], [0.152, -0.03], [0.084, -0.036]], 0.0105, 'sombre', { b: 0.0025 }).plaque([[0.079, -0.035], [0.155, -0.029], [0.155, -0.037], [0.079, -0.043]], 0.0125, 'metal', { b: 0.002 }));
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [0.125, -0.1, 0], (f) => { colonne(f, 'precision', 0.085, 0.045, 0.062, 0.006); });
    p('la monture', 'bois', 'Un bois épais : plus l’arme est lourde, moins elle bouge.', [0, 0, 0], (f) => f.galbe([[[-0.33, -0.02], [0, 0.066], 0.0225], [[-0.27, -0.012], [0, 0.066], 0.0235], [[-0.2, 0.002], [0, 0.056], 0.0225], [[-0.135, 0.006], [0, 0.042], 0.0195], [[-0.08, 0.006], [0.004, 0.036], 0.017], [[-0.04, 0.018], [0.004, 0.03], 0.0175], [[0.02, 0.028], [0, 0.026], 0.0215], [[0.08, 0.031], [0, 0.0275], 0.0245], [[0.2, 0.034], [0, 0.03], 0.0255], [[0.32, 0.038], [0, 0.027], 0.0245], [[0.42, 0.043], [0, 0.021], 0.021], [[0.44, 0.045], [0, 0.015], 0.015]]).galbe([[[-0.03, 0.014], [0.027, -0.002], 0.0165], [[-0.034, -0.02], [0.0215, -0.005], 0.0172], [[-0.044, -0.055], [0.0215, -0.0065], 0.0175], [[-0.052, -0.08], [0.024, -0.0075], 0.017], [[-0.054, -0.087], [0.0205, -0.0065], 0.013]]));
    p('l’appui-joue', 'bois', 'La joue s’y pose : l’œil tombe toujours au même endroit.', [-0.05, 0.055, 0], (f) => f.fut([[-0.285, 0.038, 0.066, 0.015], [-0.265, 0.038, 0.078, 0.0185], [-0.17, 0.038, 0.078, 0.0185], [-0.145, 0.036, 0.064, 0.015]], 1.12));
    p('le bipied', 'métal', 'Deux jambes devant : le sol porte l’arme.', [0.05, -0.05, 0], (f) => { f.plaque([[0.375, 0.026], [0.41, 0.026], [0.405, 0.01], [0.38, 0.01]], 0.015, 'sombre', { b: 0.003 }); for (const s of [1, -1]) { f.tige([[0.392, 0.016, s * 0.012], [0.4, -0.07, s * 0.045], [0.408, -0.158, s * 0.078]], [0.0058, 0.0052, 0.0042]); f.boule([0.409, -0.162, s * 0.08], 0.0085, 'cuir'); } });
    p('la détente', 'métal', ROLES.detente, [0.02, -0.06, 0], (f) => detente(f, 0.026, 0.004));
    p('le pontet', 'métal', ROLES.pontet, [0.02, -0.1, 0], (f) => pontet(f, 0.004, 0.064, 0.006, -0.033));
    p('la plaque de couche', 'métal', ROLES.couche, [-0.07, 0, 0], (f) => f.fut2([[-0.33, -0.086, 0.046, 0.0228], [-0.342, -0.084, 0.044, 0.0222]]));
  }],
  double: ['Le double canon', 'De près, rien ne lui résiste', (p: Poser) => {
    p('les deux canons', 'métal', 'Deux tubes soudés côte à côte. Ils basculent pour qu’on les charge.', [0.15, 0.055, 0], (f) => { for (const z of [-0.0122, 0.0122]) f.tourner([[0.1, 0.0142], [0.16, 0.0135], [0.3, 0.0122], [0.7, 0.0118]], 0.068, 'sombre', { z, n: 10, ame: 0.78 }); f.plaque([[0.1, 0.076], [0.698, 0.074], [0.698, 0.0795], [0.1, 0.083]], 0.0042, 'metal', { b: 0.0012 }).plaque([[0.104, 0.032], [0.15, 0.036], [0.16, 0.056], [0.104, 0.056]], 0.0062, 'vif', { b: 0.0015 }); f.boule([0.69, 0.0815, 0], 0.0032, 'laiton'); });
    p('la bascule', 'métal', 'Le bloc gravé où les canons pivotent et se verrouillent.', [0, 0, 0], (f) => { f.plaque([[-0.03, 0.074], [0.02, 0.082], [0.1, 0.083], [0.1, 0.057], [0.148, 0.052], [0.15, 0.03], [0.134, 0.018], [0.06, 0.012], [-0.012, 0.014], [-0.036, 0.03]], 0.0225, 'metal', { b: 0.0055 }); for (const s of [1, -1]) { f.plaque([[-0.012, 0.03], [0.02, 0.022], [0.09, 0.026], [0.08, 0.048], [0.03, 0.054], [-0.006, 0.05]], 0.0005, 'sombre', { z: s * 0.0226, b: 0.0002 }).plaque([[0.004, 0.034], [0.036, 0.029], [0.074, 0.032], [0.04, 0.046], [0.012, 0.045]], 0.0007, 'laiton', { z: s * 0.0229, b: 0.0002 }).vis(0.124, 0.036, s * 0.0226, 0.006); } });
    p('le levier', 'métal', 'Poussé du pouce, il libère les canons.', [-0.03, 0.095, 0], (f) => f.plaque([[-0.052, 0.077], [-0.04, 0.074], [0.004, 0.081], [0.012, 0.086], [0.0, 0.0895], [-0.044, 0.084]], 0.005, 'vif', { b: 0.0015 }));
    for (const s of [1, -1]) p('le chien', 'métal', 'Un par canon. Il bascule et frappe la cartouche.', [-0.055, 0.05, s * 0.03], (f) => f.plaque([[0.004, 0.05], [0.016, 0.054], [0.018, 0.076], [0.026, 0.09], [0.018, 0.093], [0.006, 0.086], [-0.006, 0.098], [-0.018, 0.101], [-0.016, 0.094], [-0.004, 0.08]], 0.0032, 'vif', { z: s * 0.0268, b: 0.001 }));
    p('les cartouches', 'pierre d’orage', ROLES.cartouches, [-0.0, 0.12, 0], (f) => { for (const z of [-0.0122, 0.0122]) f.cartouche(0.102, 0.068, 0.062, 0.0092, z); });
    p('le devant', 'bois', ROLES.garde, [0.13, -0.045, 0], (f) => f.fut([[0.152, 0.024, 0.06, 0.0235], [0.2, 0.024, 0.0615, 0.0255], [0.29, 0.03, 0.062, 0.0245], [0.36, 0.04, 0.062, 0.021], [0.385, 0.049, 0.061, 0.015]]));
    p('les détentes', 'métal', 'Une par canon. Le doigt choisit.', [0.02, -0.06, 0], (f) => { detente(f, 0.022, 0.016); detente(f, 0.044, 0.015); });
    p('le pontet', 'métal', ROLES.pontet, [0.03, -0.1, 0], (f) => pontet(f, 0.008, 0.08, 0.016, -0.026));
    p('la crosse', 'bois', ROLES.crosse, [-0.12, -0.02, 0], (f) => f.fut([[-0.022, 0.014, 0.072, 0.0205], [-0.05, 0.002, 0.063, 0.0175], [-0.09, -0.015, 0.05, 0.016], [-0.135, -0.034, 0.048, 0.0172], [-0.2, -0.062, 0.043, 0.02], [-0.27, -0.086, 0.036, 0.0215], [-0.315, -0.098, 0.03, 0.021]]));
    p('la plaque de couche', 'métal', ROLES.couche, [-0.19, -0.02, 0], (f) => f.fut2([[-0.315, -0.099, 0.031, 0.0213], [-0.323, -0.097, 0.028, 0.0205]]));
  }],
} satisfies Record<string, [string, string, (p: Poser) => void]>;
/** La lueur de la pierre d'orage quand elle rend son énergie. */
export const ORAGE_VIF = [0xdfe6ff, 0x93a6ff, 0xb9c6ff] as const;
export type NomDessin = keyof typeof DESSINS;
export const DESSINES = Object.keys(DESSINS) as NomDessin[];
/** Une arme, pièce par pièce, dans cette finition. */
export function assembler(n: NomDessin, f: Finition = NEUVE, usures: number[] = []): Assemblage {
  const [nom, dit, faire] = DESSINS[n], pieces: Piece[] = [];
  faire((nom, matiere, role, ecart, tailler) => { const forme = new Forme({ ...f, usure: usures[pieces.length] ?? f.usure }); tailler(forme); pieces.push({ nom, role, matiere, forme, ecart }); });
  return { nom, dit, pieces };
}
