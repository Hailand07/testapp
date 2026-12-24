import * as THREE from 'three';
import { Chantier, type Batisse } from '../marcheur/atelier';
import type { Heurt } from '../marcheur/prise';
import { Sac, type Sorte } from '../marcheur/sac';
import { Feuille, type Presse } from '../style/feuille';
import { nuance, Pliage, type P3 } from '../style/pliage';
import { Fiole } from '../marcheur/chimie';
import { fiole, VIDE, type VueFiole } from '../style/fiole';
import { Four } from './four';
import { planche, soufflet } from './recoltes';

/**
 * Les ateliers et les coffres dans le monde. Les règles sont dans `marcheur/atelier.ts` ; ici, chaque pièce apportée se voit à sa place.
 * Dans le repère d'un ouvrage : x sa longueur, y le haut depuis son plateau posé au niveau 0, z vers celui qui l'a bâti.
 */
const h = (i: number): number => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const BOIS = [0x8a6240, 0x7a5434, 0x986e49], CORDE = [0xa89a62, 0x958850, 0xb8aa72];
interface Piece { plis: Pliage; /** Son milieu, à sa place. */ la: P3 }
/** Une demi-bûche en travers, le plat dessus. */
function demi(x: number, y: number, large: number, long: number, q: number): Pliage {
  const p = new Pliage(), r = large / 2, rang = (z: number, k: number): P3[] => [[x - r, y, z], [x + r, y, z], [x + r * 0.72, y - r * 0.62 * k, z], [x, y - r * 0.9 * k, z], [x - r * 0.72, y - r * 0.62 * k, z]];
  p.tendre([rang(-long / 2, 0.94), rang(0.02, 1), rang(long / 2, 0.9)], (i, k) => (k === 0 ? nuance([0xd2a870, 0xc79a63, 0xdcb983][q % 3], 0.94 + 0.1 * h(q + i)) : nuance(0x6b5138, 0.84 + 0.3 * h(q * 3 + i + k))));
  return p;
}
const baguette = (a: P3, b: P3, r: number, q: number) => { const p = new Pliage(); p.membre([a, b], [[r, r], [r * 0.85, r * 0.85]], (i, k) => nuance(BOIS[(i + k + q) % 3], 0.92 + 0.14 * h(q + k)), 5); return p; };
const lien = (x: number, y: number, z: number, r: number, q: number) => { const p = new Pliage(); for (let t = 0; t < 2; t++) p.membre([[x - r, y + 0.018 * t, z - r], [x + r, y + 0.018 * t + 0.008, z - r], [x + r, y + 0.018 * t, z + r], [x - r, y + 0.018 * t + 0.008, z + r], [x - r, y + 0.018 * t, z - r]], Array.from({ length: 5 }, () => [0.008, 0.008] as [number, number]), (i, k) => CORDE[(i + k + t + q) % 3], 3, false); return p; };
const milieu = (p: Pliage): P3 => { const m: P3 = [0, 0, 0]; for (const q of p.points) for (let k = 0; k < 3; k++) m[k] += q[k] / p.points.length; return m; };
const unir = (...l: Pliage[]): Pliage => { const p = new Pliage(); for (const x of l) p.ajouter(x); return p; };

/** Ce qui bouge dans un ouvrage : sa bouche qui rougit, son soufflet qui s'ouvre (0 à 1). */
interface Vie { rouge: number; ouvert: number; /** La fiole du laboratoire. */ verre?: VueFiole }
const REPOS: Vie = { rouge: 0, ouvert: 0.5 };
const TERRE = [0x9c6f52, 0x8d6148, 0xa97a5a], PIERRES = [0x8f897d, 0x7d776c, 0x9e988b];
/** Du noir d'un foyer éteint au jaune clair : la couleur d'un corps à cette chaleur. */
const braise = (r: number): number => { const l = [[0x17, 0x11, 0x10], [0x8a, 0x1f, 0x0c], [0xf0, 0x6a, 0x14], [0xff, 0xd9, 0x86]], u = Math.min(2.999, r * 3), i = Math.floor(u), k = u - i; return l[i].reduce((s, a, j) => (s << 8) | Math.round(a + (l[i + 1][j] - a) * k), 0); };
function roc(x: number, y: number, z: number, r: number, q: number): Pliage {
  const p = new Pliage(), g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => { const [a, b, c] = [g.getX(i + k), g.getY(i + k), g.getZ(i + k)], e = 0.88 + 0.24 * h(q + Math.round(a * 90) + Math.round(b * 70) * 3 + Math.round(c * 50) * 7); return [x + a * e * 1.12, y + b * e * 0.8, z + c * e]; }), nuance(PIERRES[(i / 3 + q) % 3], 0.88 + 0.22 * h(i + q)));
  return p;
}
/** Un four d'argile : une couronne de pierres, puis des murs qui se resserrent jusqu'à la cheminée. Sa bouche regarde celui qui l'a bâti. */
const MURS: [number, number][] = [[-0.04, 0.4], [0.27, 0.38], [0.54, 0.31], [0.8, 0.2], [1.02, 0.13]];
function maconner(pierres: number, argile: number, sol: (x: number, z: number) => number, rouge: number): Pliage[] {
  const r: Pliage[] = [], n = 11;
  for (let i = 0; i < pierres; i++) { const a = Math.PI / 2 + (0.62 + (i * (2 * Math.PI - 1.24)) / 7), [x, z] = [Math.cos(a) * 0.37, Math.sin(a) * 0.37]; r.push(roc(x, sol(x, z) + 0.06, z, 0.125 + 0.03 * h(i), i)); }
  for (let k = 0; k < argile; k++) {
    const p = new Pliage(), rang = ([y, R]: [number, number], q: number): P3[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5 * q) / n) * 2 * Math.PI; return [Math.cos(a) * R * (1 + 0.07 * (h(i + q * 13) - 0.5)), y + (q && q < 4 ? 0.03 * (h(i * 3 + q) - 0.5) : 0), Math.sin(a) * R * (1 + 0.07 * (h(i * 5 + q) - 0.5))]; });
    p.tendre([rang(MURS[k], k), rang(MURS[k + 1], k + 1), ...(k === 3 ? [rang([1.0, 0.085], 5), rang([0.86, 0.07], 6)] : [])], (i, j) => (i > 1 ? 0x1b1412 : nuance(TERRE[(i + j + k) % 3], 0.9 + 0.18 * h(j * 7 + k) - (k === 3 ? 0.12 : 0))), [false, false]);
    if (!k) {
      // La bouche : une arche de pierre, et le feu derrière.
      const arche = (R: number, z: number): P3[] => [[-R, 0, z], ...Array.from({ length: 6 }, (_, i): P3 => { const a = Math.PI * (1 - i / 5); return [Math.cos(a) * R, 0.15 + Math.sin(a) * R * 0.95, z - 0.05 * Math.sin(a)]; }), [R, 0, z]];
      const [A, B] = [arche(0.2, 0.36), arche(0.135, 0.435)];
      for (let i = 0; i < A.length - 1; i++) p.pan([A[i], A[i + 1], B[i + 1], B[i]], nuance(TERRE[i % 3], 1.02 + 0.14 * h(i)));
      const F = arche(0.137, 0.42); for (let i = 1; i < F.length - 1; i++) p.pan([F[0], F[i], F[i + 1]], nuance(braise(rouge), 0.86 + 0.26 * h(i)));
    }
    r.push(p);
  }
  return r;
}
/** La forge, de gauche à droite : le soufflet, le foyer de briques, l'enclume de pierre sur son billot. */
const FOYER = { x: -0.02, l: 0.62, haut: 0.7 }; export const ENCLUME = { x: 0.62, y: 0.94 };
function forger(c: Chantier, sol: (x: number, z: number) => number, { rouge, ouvert }: Vie): Pliage[] {
  const r: Pliage[] = [], bas = Math.min(sol(-0.3, 0), sol(0.3, 0)) - 0.03, e = (FOYER.haut - bas) / 4, D = 0.29;
  for (let i = 0; i < c.a('brique'); i++) {
    // Deux rangs de briques par assise, décalés de l'un à l'autre.
    const p = new Pliage(), k = i >> 1, coupe = FOYER.x + (k % 2 ? 0.09 : -0.09), [a, b] = i % 2 ? [coupe + 0.006, FOYER.x + FOYER.l / 2] : [FOYER.x - FOYER.l / 2, coupe - 0.006], y0 = bas + k * e, y1 = y0 + e - 0.012, d = D * (0.985 + 0.03 * h(i));
    const rang = (y: number): P3[] => [[a, y, -d], [b, y, -d], [b, y, d], [a, y, d]]; p.tendre([rang(y0), rang(y1)], (j, m) => nuance([0xb04a2c, 0x9c4128, 0xbd5836][(i + m + j) % 3], 0.9 + 0.2 * h(i * 5 + m))); r.push(p);
  }
  if (c.a('argile')) {
    const p = new Pliage(), n = 10, rond = (y: number, R: number, q = 0): P3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [FOYER.x + Math.cos(a) * R * 1.05, y + 0.02 * h(i + q), Math.sin(a) * R * 0.95]; });
    p.tendre([rond(0.69, 0.3), rond(0.8, 0.27), rond(0.79, 0.21, 3), rond(0.72, 0.15), [[FOYER.x, 0.73, 0]]], (i, k) => (i > 1 ? nuance(rouge > 0.02 ? braise(rouge * (0.7 + 0.5 * h(k + i))) : 0x1d1d21, 0.85 + 0.3 * h(k * 3 + i)) : nuance(TERRE[(i + k) % 3], 0.9 + 0.18 * h(k + 4))), [false, false]); r.push(p);
  }
  // Posé à terre, sous les mains de celui qui s'agenouille ; son nez entre au pied du foyer.
  if (c.a('soufflet')) { const y0 = sol(-0.66, 0) + 0.05; r.push(new Pliage().ajouter(soufflet(ouvert), ([x, y, z]) => [-0.66 + x * 0.95, y0 + y + 0.1 * Math.max(0, x), z])); }
  if (c.a('buche')) { const p = new Pliage(), n = 9, y0 = sol(ENCLUME.x, 0) - 0.03, rond = (y: number, R: number): P3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [ENCLUME.x + Math.cos(a) * R, y, Math.sin(a) * R * 1.1]; }); p.tendre([rond(y0, 0.19), rond(0.3, 0.165), rond(0.78, 0.175)], (i, k) => nuance(0x6b5138, 0.82 + 0.34 * h(k * 3 + i)), [false, false]); p.tendre([rond(0.78, 0.175), [[ENCLUME.x, 0.785, 0]]], (_, k) => nuance(0xcaa06a, 0.92 + 0.12 * h(k)), [false, true]); r.push(p); }
  if (c.a('pierre') > 0) { const p = new Pliage(), rang = (y: number, k: number): P3[] => [[-0.13, -0.17], [0, -0.24], [0.13, -0.17], [0.14, 0.15], [0, 0.24], [-0.14, 0.16]].map(([x, z]): P3 => [ENCLUME.x + x * k, y, z * k]); p.tendre([rang(0.77, 0.86), rang(0.86, 1.05), rang(ENCLUME.y, 0.95)], (i, k) => nuance([0x6f7276, 0x5f6266, 0x7c7f83][(i + k) % 3], 0.92 + 0.16 * h(i * 5 + k))); r.push(p); }
  if (c.a('pierre') > 1) r.push(roc(FOYER.x + 0.2, 0.84, 0.17, 0.06, 5));
  return r;
}

/** Une table : quatre pieds liés, à la longueur que demande le terrain. */
function pieds(c: Chantier, sol: (x: number, z: number) => number, met: (p: Pliage) => void): void {
  const { long: L, large: D, haut: H } = c.plan, [ex, ez] = [L / 2 - 0.09, D / 2 - 0.07], n = c.a('baton'), coin = (i: number): [number, number] => [i % 2 ? ex : -ex, i < 2 ? ez : -ez];
  for (let i = 0; i < n; i++) { const [x, z] = coin(i), [X, Z] = [x * 1.06, z * 1.14], s = x > 0 ? -1 : 1; met(unir(baguette([X, sol(X, Z) - 0.03, Z], [x, H - 0.03, z], 0.024, i), i < 2 ? baguette([x - s * 0.04, H - 0.13, z], [x + s * (ex + 0.02), H - 0.13, z], 0.018, i + 5) : baguette([x, H - 0.17, -ez - 0.04], [x, H - 0.17, ez + 0.04], 0.018, i + 5))); }
  for (let i = 0; i < c.a('corde'); i++) met(unir(...[2 * i, 2 * i + 1].filter((k) => k < n).map((k) => { const [x, z] = coin(k); return lien(x, H - 0.16, z, 0.03, k); }), ...(n ? [] : [lien(0.1 * i, sol(0, 0) + 0.02, 0, 0.09, i)])));
}
const ais = (q: number, l: number, w: number, x: number, y: number, z: number) => new Pliage().ajouter(planche(q, l, w, 0.028), ([a, b, d]) => [x + a, y + b, z + d]);
/** Où est la fiole sur sa paillasse. */
export const FIOLE_ICI: P3 = [-0.16, 0.985, 0.04];
/** La paillasse : la fiole sur sa flamme, un ballon où retombe la vapeur, et ce que l'on a sous la main. */
function paillasse(c: Chantier, sol: (x: number, z: number) => number, v: VueFiole): Pliage[] {
  const r: Pliage[] = [], { long: L, large: D, haut: H } = c.plan; pieds(c, sol, (p) => r.push(p)); const n = c.a('verre'), [fx, fy, fz] = FIOLE_ICI;
  for (let i = 0; i < c.a('planche'); i++) r.push(ais(i + 2, L, D / 4 - 0.004, 0, H - 0.014, -D / 2 + (i + 0.5) * (D / 4)));
  if (n > 0) r.push(new Pliage().ajouter(fiole(v), ([x, y, z]) => [fx + x, fy + y, fz + z]));
  if (n > 1) { const p = new Pliage(), rond = (y: number, R: number): P3[] => Array.from({ length: 9 }, (_, k) => { const a = (k / 9) * 2 * Math.PI; return [0.2 + Math.cos(a) * R, H + y, 0.04 + Math.sin(a) * R]; }); p.tendre([[[0.2, H, 0.04]], rond(0.004, 0.034), rond(0.05, 0.062), rond(0.095, 0.036), rond(0.12, 0.017), rond(0.15, 0.019), rond(0.147, 0.011), [[0.2, H + 0.12, 0.04]]], (i, k) => nuance(i > 5 ? 0x2f3d42 : 0xbcd6da, 0.86 + 0.24 * h(k + i * 5))); r.push(p); }
  // Le tube où la vapeur refroidit, d'un col à l'autre.
  if (n > 2) { const p = new Pliage(); p.membre([[fx, fy + 0.163, fz], [fx + 0.05, fy + 0.2, fz], [0.17, H + 0.21, 0.04], [0.2, H + 0.145, 0.04]], Array.from({ length: 4 }, () => [0.006, 0.006] as [number, number]), (i, k) => nuance(0xcfe2e6, 0.88 + 0.14 * h(i + k)), 4); r.push(p); }
  if (c.a('pot')) { const p = new Pliage(); p.tendre([[[0.42, H, -0.1]], ...([[0, 0.05], [0.07, 0.088], [0.13, 0.076], [0.165, 0.046], [0.19, 0.056]] as const).map(([y, R]) => Array.from({ length: 9 }, (_, k): P3 => { const a = (k / 9) * 2 * Math.PI; return [0.42 + Math.cos(a) * R, H + y, -0.1 + Math.sin(a) * R]; })), [[0.42, H + 0.13, -0.1]]], (i, k) => nuance(i > 4 ? 0x2a1a12 : 0xb5532f, 0.84 + 0.28 * h(i * 7 + k))); r.push(p); }
  return r;
}
/** Le lit : un cadre de bâtons sur des piquets, une corde tendue en travers, un matelas de brins. La tête est du côté des x positifs. */
const PAILLE = [0xb9a65c, 0xa9984f, 0xc8b56c, 0x9c9150];
function litiere(c: Chantier, sol: (x: number, z: number) => number): Pliage[] {
  const r: Pliage[] = [], { long: L, large: D, haut: H } = c.plan, [X, Z, Y] = [L / 2 - 0.06, D / 2 - 0.05, H - 0.12];
  const piquet = (x: number, z: number, y: number, q: number) => baguette([x * 1.01, sol(x, z) - 0.04, z * 1.03], [x, y, z], 0.026, q);
  // Un bâton est trop court pour le long côté : deux s'y suivent, liés au milieu.
  for (let i = 0; i < c.a('baton'); i++) {
    if (i < 4) { const s = i % 2 ? 1 : -1, z = i < 2 ? Z : -Z, d = (i < 2 ? 1 : -1) * 0.018 * s; r.push(unir(baguette([s * -0.16, Y + 0.004 * s, z + d], [s * (X + 0.05), Y, z], 0.026, i), piquet(s * X, z, Y + (s > 0 ? 0.2 : 0.05), i + 3), ...(s > 0 ? [piquet(0, z * 1.02, Y, i + 7)] : []))); }
    else { const s = i === 5 ? 1 : -1; r.push(unir(baguette([s * X, Y + 0.035, -Z - 0.05], [s * X, Y + 0.035, Z + 0.05], 0.024, i), ...(s > 0 ? [baguette([X, Y + 0.17, -Z - 0.04], [X, Y + 0.18, Z + 0.04], 0.02, i + 2)] : []))); }
  }
  for (let i = 0; i < c.a('corde'); i++) {
    const s = i ? 1 : -1, n = 7, p = new Pliage(), l: P3[] = Array.from({ length: n }, (_, k) => [s * (0.05 + (k * (X - 0.12)) / (n - 1)), Y + 0.03, k % 2 ? Z + 0.02 : -Z - 0.02]);
    p.membre(l, l.map(() => [0.009, 0.009] as [number, number]), (a, k) => nuance(CORDE[(a + k) % 3], 0.95), 4); r.push(unir(p, ...[-Z, Z].map((z, k) => lien(s * X, Y + 0.01, z, 0.034, k + i * 3)), lien(0, Y, s * Z, 0.036, i + 9)));
  }
  const w = (2 * X) / 6;
  for (let i = 0; i < c.a('fibre'); i++) {
    // Du chevet au pied : la première poignée fait l'oreiller.
    const p = new Pliage(), k = 5 - i, x0 = -X + k * w - 0.012, x1 = x0 + w + 0.024, haut = (z: number, x: number) => H - 0.02 - 0.05 * (z / Z) ** 4 + (k === 5 ? 0.055 : 0) + 0.03 * (h(Math.round(x * 31) + Math.round(z * 47)) - 0.5), bas = Y + 0.03;
    const rang = (x: number): P3[] => [[x, bas, -Z + 0.03], [x, bas + 0.05, -Z - 0.015], ...[-0.75, -0.25, 0.3, 0.78].map((t): P3 => [x + 0.03 * (h(t * 90 + x * 7) - 0.5), haut(t * Z, x), t * Z]), [x, bas + 0.05, Z + 0.015], [x, bas, Z - 0.03]];
    p.tendre([rang(x0), rang((x0 + x1) / 2), rang(x1)], (a, b) => nuance(PAILLE[(a * 3 + b + i) % 4], 0.86 + 0.26 * h(a * 7 + b * 3 + i * 11)));
    // Des brins dépassent, là où la poignée finit.
    for (let b = 0; b < 7; b++) { const s = b % 2 ? 1 : -1, x = x0 + w * h(b + i * 9), z = s * Z, d = 0.05 + 0.07 * h(b * 3 + i); p.pan([[x, bas + 0.06, z - s * 0.03], [x + 0.022, bas + 0.06, z - s * 0.03], [x + 0.05 * (h(b + i) - 0.5), bas + 0.03 - 0.4 * d, z + s * d]], nuance(PAILLE[b % 4], 0.8 + 0.3 * h(b + i * 5))); }
    r.push(p);
  }
  return r;
}
/** L'armurerie : un plateau épais sur deux billots, un râtelier derrière, et la pierre à aiguiser. */
function armurer(c: Chantier, sol: (x: number, z: number) => number): Pliage[] {
  const r: Pliage[] = [], { long: L, large: D, haut: H } = c.plan;
  for (let i = 0; i < c.a('buche'); i++) { const x = (i ? 1 : -1) * (L / 2 - 0.22), p = new Pliage(), n = 9, rond = (y: number, R: number): P3[] => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI; return [x + Math.cos(a) * R, y, 0.03 + Math.sin(a) * R * 1.15]; }); p.tendre([rond(sol(x, 0) - 0.03, 0.18), rond(0.32, 0.155), rond(H - 0.03, 0.165)], (a, k) => nuance(0x6b5138, 0.82 + 0.34 * h(k * 3 + a + i))); r.push(p); }
  for (let i = 0; i < c.a('planche'); i++) r.push(i < 4 ? ais(i + 5, L, D / 4 - 0.004, 0, H - 0.014, -D / 2 + (i + 0.5) * (D / 4)) : new Pliage().ajouter(planche(i + 5, L - 0.1, 0.13, 0.024), ([a, b, d]) => [a, H + (i === 4 ? 0.3 : 0.62) + d, -D / 2 - 0.02 + b]));
  for (let i = 0; i < c.a('baton'); i++) { const x = (i % 2 ? 1 : -1) * (L / 2 - 0.09); r.push(i < 2 ? baguette([x * 1.02, sol(x, -D / 2) - 0.03, -D / 2 - 0.05], [x, H + 0.74, -D / 2 - 0.05], 0.022, i) : baguette([x * 0.45, H + 0.3, -D / 2 + 0.0], [x * 0.45, H + 0.33, -D / 2 + 0.11], 0.011, i)); }
  for (let i = 0; i < c.a('corde'); i++) { const x = (i ? 1 : -1) * (L / 2 - 0.09); r.push(lien(x, H + 0.3, -D / 2 - 0.04, 0.03, i)); }
  // Une meule de grès, sa face usée au milieu, et ce que l'on y a laissé.
  if (c.a('polie')) { const p = new Pliage(), rang = (x: number, y: number): P3[] => [[x, H, -0.055], [x, H + y, -0.05], [x, H + y, 0.05], [x, H, 0.055]].map(([a, b, d]): P3 => [a + 0.45, b, d + 0.08]); p.tendre([rang(-0.16, 0.062), rang(-0.05, 0.048), rang(0.06, 0.046), rang(0.16, 0.06)], (i, k) => nuance([0xb3a58c, 0xa3967e, 0xc0b39a][(i + k) % 3], 0.9 + 0.18 * h(i * 5 + k))); r.push(p); }
  return r;
}

/** Les pièces déjà apportées. `sol` : la hauteur du terrain sous ce point, dans le repère de l'ouvrage. */
/** `leve` : de 0 à 1, le plateau posé à terre en attendant ses pieds, puis monté dessus. */
function pieces(c: Chantier, sol: (x: number, z: number) => number, leve = 1, vie: Vie = REPOS): Piece[] {
  const { long: L, large: D, haut: H } = c.plan, r: Piece[] = [], met = (plis: Pliage) => r.push({ plis, la: milieu(plis) });
  if (c.quoi === 'etabli') {
    const [ex, ez] = [L / 2 - 0.1, D / 2 - 0.07], pieds = c.a('baton'), coin = (i: number): [number, number] => [i % 2 ? ex : -ex, i < 2 ? ez : -ez];
    // Chaque pied a la longueur que demande le terrain ; ce que l'on en a coupé fait la traverse.
    for (let i = 0; i < pieds; i++) {
      const [x, z] = coin(i), [X, Z] = [x * 1.1, z * 1.18], s = x > 0 ? -1 : 1;
      met(unir(baguette([X, sol(X, Z) - 0.03, Z], [x, H - 0.07, z], 0.024, i), i < 2 ? baguette([x - s * 0.04, H - 0.13, z], [x + s * (ex + 0.02), H - 0.13, z], 0.018, i + 5) : baguette([x, H - 0.17, -ez - 0.04], [x, H - 0.17, ez + 0.04], 0.018, i + 5)));
    }
    for (let i = 0; i < c.a('corde'); i++) met(unir(...[2 * i, 2 * i + 1].filter((k) => k < pieds).map((k) => { const [x, z] = coin(k); return lien(x, H - 0.16, z, 0.03, k); }), ...(pieds ? [] : [lien(0.1 * i, sol(0, 0) + 0.02, 0, 0.09, i)])));
    const w = L / 6;
    for (let i = 0; i < c.a('buche'); i++) met(unir(...[0, 1].map((k) => { const x = -L / 2 + w * (2 * i + k + 0.5); return demi(x, H * leve + (sol(x, 0) + 0.08) * (1 - leve), w * 0.985, D * (0.97 + 0.06 * h(i * 2 + k)), i * 2 + k); })));
  } else if (c.quoi === 'lit') litiere(c, sol).forEach(met);
  else if (c.quoi === 'four') maconner(c.a('pierre'), c.a('argile'), sol, vie.rouge).forEach(met);
  else if (c.quoi === 'forge') forger(c, sol, vie).forEach(met);
  else if (c.quoi === 'laboratoire') paillasse(c, sol, vie.verre ?? VIDE).forEach(met);
  else if (c.quoi === 'armurerie') armurer(c, sol).forEach(met);
  else {
    const e = 0.028, w = 0.155, p = (q: number, l: number, ou: (a: P3) => P3) => new Pliage().ajouter(planche(q, l, w, e), ou), n = c.a('planche'), cote = L / 2 - e / 2;
    const debout = (z: number, y: number) => ([a, b, d]: P3): P3 => [a, y + d, z + b], bout = (x: number, y: number) => ([a, b, d]: P3): P3 => [x + b, y + d, a];
    // Le fond, les quatre faces en deux rangs, puis le couvercle.
    const faire: (() => Pliage)[] = [
      ...[-1, 1].map((s) => () => p(s + 2, L - 2 * e, ([a, b, d]) => [a, 0.03 + b, d + (s * w) / 2])),
      ...[0, 1].flatMap((k) => [-1, 1].map((s) => () => p(4 + 2 * k + s, L, debout(s * (D / 2 - e / 2), 0.1 + k * w)))),
      ...[0, 1].map((k) => () => unir(...[-1, 1].map((s) => p(11 + 2 * k + s, D - 2 * e, bout(s * cote, 0.1 + k * w))))),
      ...[-1, 1].map((s) => () => p(16 + s, L + 0.03, ([a, b, d]) => [a, H - 0.02 + b, d * 1.12 + (s * D) / 4])),
    ];
    faire.slice(0, n).forEach((f) => met(f()));
    for (let i = 0; i < c.a('corde'); i++) met(lien((i ? 1 : -1) * 0.15, H - 0.05, D / 2, 0.026, i));
  }
  return r;
}

export interface Ouvrage { c: Chantier; x: number; y: number; z: number; cap: number; f: Feuille | null; coffre: Sac | null; /** Son feu, une fois bâti. */ four: Four | null; /** Sa fiole, et ce qui reste des morceaux entamés, en doses. */ fiole: Fiole | null; doses: Map<Sorte, number>; /** Ce que le feu de la fiole peut encore donner (J). */ gaz: number; /** Ce qui en est dessiné, et le soufflet : où il en est de son va-et-vient. */ vie: Vie; bat: number; /** La dernière pièce va de sa main à sa place. */ arrive: { t: number; de: P3; i: number } | null; leve: number }
const porte = (c: Chantier): boolean => c.quoi !== 'etabli' || (c.a('baton') === 4 && c.a('corde') === 2);
const VA = 0.45, /** On passe la main dessous. */ TABLES: Batisse[] = ['etabli', 'laboratoire', 'armurerie'];
export class Ateliers {
  readonly la: Ouvrage[] = [];
  constructor(private ou: THREE.Object3D, private presse: Presse, private fond: (x: number, z: number) => number) {}
  /** Du repère de l'ouvrage au monde. */
  private monde(o: { x: number; z: number; cap: number }, x: number, z: number): [number, number] { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)]; return [o.x + x * c + z * s, o.z - x * s + z * c]; }
  dedans(o: Ouvrage, x: number, z: number): [number, number] { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)], [a, b] = [x - o.x, z - o.z]; return [a * c - b * s, a * s + b * c]; }
  private asseoir(quoi: Chantier, x: number, z: number, cap: number): { y: number; ecart: number } {
    const { long: L, large: D } = quoi.plan, l = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => this.fond(...this.monde({ x, z, cap }, (a * L) / 2, (b * D) / 2)));
    return { y: Math.max(...l), ecart: Math.max(...l) - Math.min(...l) };
  }
  /** Pourquoi on ne peut pas bâtir ici ; `null` : on peut. */
  refus(quoi: Batisse, x: number, z: number, cap: number): string | null {
    const c = new Chantier(quoi); if (this.asseoir(c, x, z, cap).ecart > c.plan.pente) return 'Le sol penche trop ici.';
    return this.la.some((o) => Math.hypot(o.x - x, o.z - z) < 0.5 * (o.c.plan.long + c.plan.long)) ? 'Il y a déjà quelque chose ici.' : null;
  }
  ouvrir(quoi: Batisse, x: number, z: number, cap: number): Ouvrage {
    const c = new Chantier(quoi), o: Ouvrage = { c, x, z, cap, y: this.asseoir(c, x, z, cap).y, f: null, coffre: c.plan.volume ? new Sac(c.plan.volume, 400) : null, four: null, fiole: null, doses: new Map(), gaz: 0, vie: { ...REPOS }, bat: -1, arrive: null, leve: 0 };
    this.la.push(o); return o;
  }
  private plis(o: Ouvrage): Pliage {
    const l = pieces(o.c, (x, z) => this.fond(...this.monde(o, x, z)) - o.y, o.leve * o.leve * (3 - 2 * o.leve), o.vie), p = new Pliage();
    l.forEach((q, i) => {
      if (!o.arrive || i !== o.arrive.i) { p.ajouter(q.plis); return; }
      const k = Math.min(1, o.arrive.t / VA), w = 1 - k * k * (3 - 2 * k), { de } = o.arrive; p.ajouter(q.plis, ([x, y, z]) => [x + (de[0] - q.la[0]) * w, y + (de[1] - q.la[1]) * w, z + (de[2] - q.la[2]) * w]);
    });
    return p;
  }
  /** Bâti d'un coup, par le Marcheur. */
  achever(o: Ouvrage): void { o.leve = 1; this.servir(o); this.refaire(o); }
  /** Fini, il reçoit ce qui le fait vivre. */
  private servir(o: Ouvrage): void { if (o.c.quoi === 'four' || o.c.quoi === 'forge') o.four ??= new Four(o.c.quoi); if (o.c.quoi === 'laboratoire') o.fiole ??= new Fiole(); }
  /** Une pièce passe de ses mains à sa place. */
  poser(o: Ouvrage, sac: Sac, main: THREE.Vector3): Sorte | null {
    const s = o.c.poser(sac); if (!s) return null;
    let i = 0; for (const [q] of o.c.plan.besoin) { if (q === s) break; i += o.c.a(q); }
    if (!o.c.a('buche')) o.leve = porte(o.c) ? 1 : 0;
    const [x, z] = this.dedans(o, main.x, main.z); o.arrive = { t: 0, de: [x, main.y - o.y, z], i: i + o.c.a(s) - 1 };
    if (o.c.fini) this.servir(o);
    this.refaire(o); return s;
  }
  /** Ce que l'on voit dans la fiole a changé. */
  montrer(o: Ouvrage, v: VueFiole, neuf: boolean): void { o.vie.verre = v; if (!o.f || o.arrive) return; if (neuf) this.refaire(o); else o.f.maj(this.plis(o), 0, 0); }
  private refaire(o: Ouvrage): void {
    if (o.f) { this.ou.remove(o.f.groupe); o.f.groupe.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
    if (!o.c.mis.size) { o.f = null; return; }
    o.f = new Feuille(this.plis(o), null, { ou: this.ou, presse: this.presse }); o.f.groupe.position.set(o.x, o.y, o.z); o.f.groupe.rotation.y = o.cap; o.f.bas.value = this.fond(o.x, o.z);
  }
  /** Le terrain a changé de forme : les pieds reprennent leur longueur. */
  reposer(): void { for (const o of this.la) { o.y = this.asseoir(o.c, o.x, o.z, o.cap).y; o.arrive = null; this.refaire(o); } }
  avancer(dt: number, x: number, z: number): void {
    for (const o of this.la) { if (o.f) o.f.groupe.visible = Math.hypot(o.x - x, o.z - z) < 90; 
      if (o.four) this.vivre(o, dt);
      const monte = porte(o.c) && o.leve < 1; if (monte) o.leve = Math.min(1, o.leve + dt / 0.9);
      if (o.arrive) { o.arrive.t += dt; if (o.arrive.t >= VA) o.arrive = null; } else if (!monte) continue;
      o.f?.maj(this.plis(o), 0, 0);
    }
  }
  private readonly auSol = new Map<Ouvrage, Feuille>();
  /** Le feu rougit la terre ; le soufflet suit les bras de celui qui pompe. */
  private vivre(o: Ouvrage, dt: number): void {
    const rouge = Math.round(12 * o.four!.rouge) / 12, pompe = o.bat >= 0, forge = o.c.quoi === 'forge', but = pompe ? 0.5 + 0.5 * Math.cos(o.bat) : 0.5, avant = o.vie.ouvert; o.vie.ouvert += (but - o.vie.ouvert) * Math.min(1, dt * 9);
    if (rouge !== o.vie.rouge) { o.vie.rouge = rouge; this.refaire(o); } else if (forge && !o.arrive && Math.abs(avant - o.vie.ouvert) > 1e-3) o.f?.maj(this.plis(o), 0, 0);
    // Devant un four, le soufflet se pose à terre, le nez dans la bouche.
    let f = this.auSol.get(o); if (forge || (!pompe && !f)) return;
    if (!f) { f = new Feuille(soufflet(0.5), null, { ou: this.ou, presse: this.presse }); const [x, z] = this.monde(o, 0, 0.8), y = this.fond(x, z); f.groupe.position.set(x, y + 0.04, z); f.groupe.rotation.y = o.cap + Math.PI / 2; f.bas.value = y; this.auSol.set(o, f); }
    f.groupe.visible = pompe; if (pompe) f.maj(soufflet(o.vie.ouvert), 0, 0);
  }
  /** Un point de l'ouvrage, dans le monde. */
  point(o: Ouvrage, x: number, y: number, z: number): P3 { const [a, b] = this.monde(o, x, z); return [a, o.y + y, b]; }
  /** Vers où il est, dans le repère de l'ouvrage : devant (+1) ou derrière (−1). */
  cote(o: Ouvrage, x: number, z: number): 1 | -1 { return this.dedans(o, x, z)[1] < 0 ? -1 : 1; }
  /** Le plus proche que ses mains atteignent. */
  aPortee(x: number, z: number, quoi?: Batisse): Ouvrage | null {
    let [r, d]: [Ouvrage | null, number] = [null, 1.05];
    for (const o of this.la) { if (quoi && (o.c.quoi !== quoi || !o.c.fini)) continue; const w = this.ecart(o, x, z); if (w < d) [r, d] = [o, w]; }
    return r;
  }
  private ecart(o: Ouvrage, x: number, z: number): number { const [a, b] = this.dedans(o, x, z), { long: L, large: D } = o.c.plan; return Math.hypot(Math.max(0, Math.abs(a) - L / 2), Math.max(0, Math.abs(b) - D / 2)); }
  /** Ce point est-il dans l'un d'eux ? */
  touche(x: number, y: number, z: number, marge = 0): boolean { return this.la.some((o) => o.c.fini && y > o.y - 0.3 && y < o.y + o.c.plan.haut + marge && this.ecart(o, x, z) <= marge && (!TABLES.includes(o.c.quoi) || y > o.y + o.c.plan.haut - 0.12 - marge)); }
  /** `sauf` : le lit où l'on monte ne se contourne plus. */
  heurts(bas: number, haut: number, sauf: Ouvrage | null = null): Heurt[] {
    return this.la.filter((o) => o !== sauf && o.c.mis.size && o.y + o.c.plan.haut > bas && o.y < haut).map((o) => { const r = o.c.plan.large / 2, l = o.c.plan.long / 2 - r, [x, z] = this.monde(o, -l, 0), [X, Z] = this.monde(o, l, 0); return { x, z, X, Z, r }; });
  }
}
/** Un ouvrage fini, sur un sol plat : pour l'inventaire. */
export function maquette(quoi: Batisse): Pliage { const c = new Chantier(quoi); for (const [s, n] of c.plan.besoin) c.mis.set(s, n); return unir(...pieces(c, () => 0).map((q) => q.plis)); }
