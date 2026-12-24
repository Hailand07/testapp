import * as THREE from 'three';
import { tombe, type Sac, type Sorte, type Trouvaille } from '../marcheur/sac';
import { baton, besace } from '../style/armes';
import { Feuille, type Presse } from '../style/feuille';
import type { Etre } from '../style/marcheurs';
import { nuance, Pliage, type P3 } from '../style/pliage';
import type { Arbre } from './verdure';

/**
 * Ce que la terre offre autour de l'humain, et ce qu'il porte, dessinés. Ce qui est tombé d'un arbre vient de lui (`sac.ts`) : le même arbre, la même place.
 * Coordonnées de l'incarnation : x vers l'est, z vers le sud, en mètres.
 */
/** Jusqu'où l'on dessine, et combien de morceaux au plus. */
const LOIN = 16, PLUS: Record<Sorte, number> = { bois: 8, vert: 6, buche: 8, baton: 3, fruit: 10, pierre: 5, eclat: 4, taillant: 3, fibre: 3, corde: 3, viande: 5, cuite: 4, peau: 2, planche: 6, polie: 3, terre: 4, sable: 4, argile: 4, malachite: 7, cassiterite: 7, hematite: 7, houille: 7, quartz: 6, charbon: 5, crue: 4, brique: 6, potcru: 3, pot: 3, plein: 3, cuivre: 3, etain: 3, bronze: 3, loupe: 2, fer: 3, or: 2, soufflet: 1, cendre: 3, verre: 3, acier: 3, mer: 3, sel: 3, orage: 5, balle: 4 };
/** Ce que l'on a pris repousse ou retombe après trente jours. */
const RETOUR = 30 * 86400;
const h = (i: number): number => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };

function branche(q: number): Pliage {
  const p = new Pliage(), bois = (_: number, k: number) => [0x6f5a45, 0x5d4a38, 0x7c6750][k % 3];
  p.membre([[-0.55, 0, 0], [-0.05, 0.03, 0.05 * (h(q) - 0.5)], [0.55, 0, 0.12 * (h(q + 1) - 0.5)]], [[0.026, 0.026], [0.021, 0.021], [0.009, 0.009]], bois, 5);
  p.membre([[-0.08, 0.02, 0], [0.12, 0.07, 0.17]], [[0.013, 0.013], [0.005, 0.005]], bois, 4);
  p.membre([[0.18, 0.02, 0], [0.33, 0.05, -0.12]], [[0.01, 0.01], [0.004, 0.004]], bois, 4);
  return p;
}
function boulette(r: number, q: number, c: number, plat = 1): Pliage {
  const p = new Pliage(), g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => [g.getX(i + k), g.getY(i + k) * plat, g.getZ(i + k)]), nuance(c, 0.86 + 0.26 * h(i + q)));
  return p;
}
function gerbe(): Pliage {
  const p = new Pliage();
  for (let k = 0; k < 7; k++) { const a = k * 0.9, d = 0.02 + 0.012 * (k % 3); p.membre([[-0.2, d * Math.cos(a), d * Math.sin(a)], [0.05, d * Math.cos(a), d * Math.sin(a)], [0.24, 3 * d * Math.cos(a), 3 * d * Math.sin(a)]], [[0.009, 0.004], [0.009, 0.004], [0.002, 0.002]], [0x9aa35a, 0xb3a866, 0x87954e][k % 3], 3, false); }
  return p;
}
/** Une branche encore verte : souple, longue, avec ses feuilles. */
function verte(q: number): Pliage {
  const p = new Pliage(), bois = (_: number, k: number) => [0x6d7444, 0x5f673c, 0x7a804e][k % 3];
  p.membre([[-0.7, 0, 0], [0, 0.05, 0.08], [0.7, 0.02, 0.02]], [[0.017, 0.017], [0.013, 0.013], [0.005, 0.005]], bois, 5);
  for (let k = 0; k < 9; k++) { const x = -0.2 + 0.105 * k, s = k % 2 ? 1 : -1, l = 0.09 + 0.05 * h(q + k); p.pan([[x, 0.05, 0.05], [x + l * 0.6, 0.075, 0.05 + s * l * 0.45], [x + l * 1.5, 0.05, 0.05 + s * l], [x + l * 0.8, 0.045, 0.05 + s * l * 0.9]], nuance(0x66803f, 0.85 + 0.3 * h(q + k + 3))); }
  return p;
}
function buche(q: number): Pliage {
  const p = new Pliage(), n = 7, rang = (x: number, r: number): P3[] => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI + q; return [x, r * Math.sin(a), r * Math.cos(a)]; });
  p.tendre([rang(-0.25, 0.07), rang(0.02, 0.074), rang(0.25, 0.066)], (i, k) => nuance(0x6b5138, 0.82 + 0.34 * h(i * 7 + k + q)), [false, false]);
  for (const s of [-1, 1]) p.tendre([rang(0.25 * s, s > 0 ? 0.066 : 0.07), rang(0.252 * s, 0.03), [[0.254 * s, 0, 0]]], (i, k) => nuance(i ? 0xc79a63 : 0xdcb983, 0.92 + 0.14 * h(k + q)), [false, false]);
  return p;
}
function lame(l: number, e: number, q: number): Pliage {
  const p = new Pliage(), c = (i: number, k: number) => nuance([0x8f8b82, 0xa9a59a, 0x7c7870][(i + k + q) % 3], 0.95 + 0.12 * h(i + k + q));
  p.tendre([[[-l, 0, 0]], [[-l * 0.45, e, 0], [-l * 0.4, 0, l * 0.5], [-l * 0.45, -e, 0], [-l * 0.5, 0, -l * 0.42]], [[l * 0.4, e * 0.7, 0], [l * 0.35, 0, l * 0.42], [l * 0.4, -e * 0.7, 0], [l * 0.45, 0, -l * 0.34]], [[l, 0, 0.1 * l]]], c);
  return p;
}
/** Une corde lovée. */
function rouleau(): Pliage {
  const p = new Pliage();
  for (let t = 0; t < 2; t++) { const A = Array.from({ length: 9 }, (_, i): P3 => { const a = (i / 8) * 2 * Math.PI, r = 0.1 - 0.018 * t; return [Math.cos(a) * r, 0.012 + 0.018 * t, Math.sin(a) * r]; }); p.membre(A, A.map(() => [0.01, 0.01] as [number, number]), (i, k) => [0xa89a62, 0x958850, 0xb8aa72][(i + k + t) % 3], 4, false); }
  p.membre([[0.09, 0.02, 0.02], [0.17, 0.01, 0.09]], [[0.009, 0.009], [0.006, 0.006]], 0xa89a62, 4, false);
  return p;
}
/** Un morceau de chair, avec son gras d'un côté. */
export function morceau(q: number, c: number): Pliage {
  const p = new Pliage(), n = 7, rang = (x: number, r: number): P3[] => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI; return [x, r * 0.55 * Math.sin(a), r * Math.cos(a) * (0.9 + 0.25 * h(k + q))]; });
  p.tendre([[[-0.1, 0, 0]], rang(-0.07, 0.045), rang(0.0, 0.062), rang(0.07, 0.042), [[0.1, 0.005, 0]]], (i, k) => nuance(k === 2 && i > 0 && i < 3 ? 0xd8c3a4 : c, 0.84 + 0.32 * h(i * 7 + k + q)));
  return p;
}
/** Une peau étalée : quatre pattes, le poil dessus. */
function peau(q: number): Pliage {
  const p = new Pliage(), c = p.point([0, 0.02, 0]), bord: [number, number][] = [[0.52, 0], [0.4, 0.13], [0.48, 0.36], [0.33, 0.33], [0.2, 0.2], [-0.18, 0.22], [-0.34, 0.37], [-0.47, 0.33], [-0.4, 0.1], [-0.55, 0], [-0.4, -0.1], [-0.47, -0.33], [-0.34, -0.37], [-0.18, -0.22], [0.2, -0.2], [0.33, -0.33], [0.48, -0.36], [0.4, -0.13]];
  const l = bord.map(([x, z], i) => p.point([x, 0.012 * h(i + q), z]));
  l.forEach((a, i) => p.tri(c, l[(i + 1) % l.length], a, nuance(i % 9 > 6 ? 0xd9c9a8 : 0xa9793f, 0.85 + 0.28 * h(i + q))));
  return p;
}
/** Une planche fendue : plate, un bout un peu de travers. */
export function planche(q: number, long = 0.5, large = 0.15, e = 0.028): Pliage {
  const p = new Pliage(), b = 0.012 * (h(q) - 0.5), rang = (x: number, k: number): P3[] => [[x + k * b, e / 2, -large / 2], [x - k * b, e / 2, large / 2], [x - k * b, -e / 2, large / 2], [x + k * b, -e / 2, -large / 2]];
  p.tendre([rang(-long / 2, 1), rang(0.06 * (h(q + 2) - 0.5), 0), rang(long / 2, 1)], (i, k) => nuance([0xc79a63, 0xd2a870, 0xba8d58][(q + i + k) % 3], 0.92 + 0.14 * h(q + i * 5 + k)));
  return p;
}
/** Une pierre où le minerai se voit : des facettes de roche, d'autres de sa couleur. */
function minerai(q: number, roche: number, c: number, part: number, r = 0.095): Pliage {
  const p = boulette(r, q, roche, 0.74); p.facettes.forEach((f, i) => { if (h(i * 3 + q) < part) f.couleur = nuance(c, 0.86 + 0.34 * h(i + q)); }); return p;
}
function brique(q: number, c: number): Pliage {
  const p = new Pliage(), rang = (x: number, k: number): P3[] => [[x, 0.045 * k, -0.055], [x, 0.045 * k, 0.055], [x, -0.045, 0.055], [x, -0.045, -0.055]]; p.tendre([rang(-0.11, 1), rang(0.02 * (h(q) - 0.5), 0.94 + 0.08 * h(q + 1)), rang(0.11, 1)], (i, k) => nuance(c, 0.88 + 0.22 * h(q + i * 5 + k))); return p;
}
/** Un pot tourné à la main : ventru, un col, et de l'eau dedans s'il est plein. */
function pot(q: number, c: number, plein: number | false = false): Pliage {
  const p = new Pliage(), n = 9, rond = (y: number, r: number): P3[] => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI; return [Math.cos(a) * r * (1 + 0.04 * (h(k + q) - 0.5)), y, Math.sin(a) * r]; });
  p.tendre([[[0, -0.1, 0]], rond(-0.1, 0.055), rond(-0.02, 0.1), rond(0.05, 0.088), rond(0.085, 0.05), rond(0.115, 0.062), rond(0.108, 0.05), rond(0.07, 0.04), plein ? [[0, 0.075, 0]] : [[0, -0.02, 0]]], (i, k) => (i > 6 ? (plein || 0x2a1a12) : nuance(c, 0.84 + 0.28 * h(q + i * 7 + k)))); return p;
}
/** Un petit tas de poudre, avec ses grains autour. */
function poignee(q: number, a: number, b: number): Pliage {
  const p = new Pliage(), n = 9, rond = (y: number, r: number): P3[] => Array.from({ length: n }, (_, k) => { const t = (k / n) * 2 * Math.PI; return [Math.cos(t) * r * (0.84 + 0.32 * h(k + q)), y, Math.sin(t) * r * (0.84 + 0.32 * h(k + q))]; });
  p.tendre([rond(-0.012, 0.07), rond(0.006, 0.046), [[0.006, 0.026, 0]]], (i, k) => nuance(h(i * 5 + k + q) < 0.35 ? b : a, 0.9 + 0.18 * h(k * 3 + i)));
  for (let i = 0; i < 4; i++) { const t = i * 1.9 + q, x = Math.cos(t) * 0.085, z = Math.sin(t) * 0.085, e = 0.005 + 0.004 * h(i); p.tendre([[[x - e, -0.012, z], [x, -0.012, z - e], [x + e, -0.012, z], [x, -0.012, z + e]], [[x, -0.012 + 1.5 * e, z]]], nuance(a, 0.95)); } return p;
}
export function lingot(c: number, t = 1): Pliage {
  const p = new Pliage(), rang = (y: number, k: number): P3[] => [[-0.075 * k * t, y * t, -0.028 * k * t], [0.075 * k * t, y * t, -0.028 * k * t], [0.075 * k * t, y * t, 0.028 * k * t], [-0.075 * k * t, y * t, 0.028 * k * t]]; p.tendre([rang(-0.016, 1), rang(0.016, 0.82)], (i, k) => nuance(c, 0.86 + 0.32 * h(i * 3 + k))); return p;
}
/** Deux planches, une peau plissée entre elles, et le nez par où l'air sort (vers +x). `ouvert` : 0 fermé, 1 plein d'air. */
export function soufflet(ouvert = 0.6): Pliage {
  const p = new Pliage(), e = 0.03 + 0.17 * ouvert, bord = (y: number, k: number): P3[] => ([[-0.26, 0.09], [-0.28, 0], [-0.26, -0.09], [0, -0.13], [0.2, -0.05], [0.2, 0.05], [0, 0.13]] as const).map(([x, z]) => [x * k, y * (0.55 - 0.9 * x) , z * k]);
  p.tendre([bord(-0.02, 1), bord(0.0, 1)], (_, k) => nuance(0xb08455, 0.88 + 0.2 * h(k)));
  p.tendre([bord(0, 0.93), bord(e * 0.34, 1.02), bord(e * 0.5, 0.9), bord(e * 0.72, 1.02), bord(e, 0.93)], (i, k) => nuance([0x8b5e3c, 0x6f4a2f][i % 2], 0.9 + 0.2 * h(i * 7 + k)), [false, false]);
  p.tendre([bord(e, 1), bord(e + 0.022, 1)], (_, k) => nuance(0xc79a63, 0.88 + 0.2 * h(k + 9)));
  p.membre([[0.18, 0.01, 0], [0.36, 0.0, 0]], [[0.03, 0.03], [0.016, 0.016]], 0x4a4d52, 5); return p;
}
function charbon(q: number): Pliage {
  const p = new Pliage(); for (let i = 0; i < 3; i++) { const a = i * 2.2 + q, x = 0.05 * Math.cos(a), z = 0.05 * Math.sin(a); p.membre([[x - 0.07 * Math.cos(a + 1), 0.02 * i, z - 0.07 * Math.sin(a + 1)], [x + 0.07 * Math.cos(a + 1), 0.012 + 0.02 * i, z + 0.07 * Math.sin(a + 1)]], [[0.028, 0.028], [0.022, 0.022]], (k, j) => nuance(0x1d1d21, 0.8 + 0.7 * h(k + j * 3 + i + q)), 5); } return p;
}
/** Les couleurs des métaux. */
export const TEINTES = { cuivre: 0xc4703f, etain: 0xbfc3c6, bronze: 0xb08a3e, fer: 0x6d747c, acier: 0x9aa6b2, loupe: 0x54463f, or: 0xe2b23c } as const;
const FAIRE: Record<Sorte, (q: number) => Pliage> = {
  malachite: (q) => minerai(q, 0x7c776c, 0x2f9a70, 0.6), cassiterite: (q) => minerai(q, 0xa59c90, 0x211d1b, 0.6, 0.088), hematite: (q) => minerai(q, 0x5a3a31, 0x9a3323, 0.65, 0.09), houille: (q) => minerai(q, 0x131418, 0x2b2d34, 0.5, 0.08), quartz: (q) => minerai(q, 0xe4ded0, 0xdba92f, 0.28, 0.085),
  charbon, crue: (q) => brique(q, 0xa8755a), brique: (q) => brique(q, 0xb04a2c), potcru: (q) => pot(q, 0xa8755a), pot: (q) => pot(q, 0xb5532f), plein: (q) => pot(q, 0xb5532f, 0x4f8fb0), mer: (q) => pot(q, 0xb5532f, 0x3f9a92),
  cendre: (q) => poignee(q, 0xb9b4ac, 0x8b8781), sel: (q) => poignee(q, 0xf3efe6, 0xd9dde0), acier: () => lingot(TEINTES.acier),
  orage: (q) => minerai(q, 0x39407e, 0x93a6ff, 0.35, 0.08), balle: () => { const p = new Pliage(), r = (y: number, k: number): P3[] => Array.from({ length: 6 }, (_, i) => [k * Math.cos(i * 1.047), y, k * Math.sin(i * 1.047)]); p.tendre([r(-0.03, 0.013), r(0.012, 0.013), r(0.014, 0.01), [[0, 0.04, 0]]], (i, k) => nuance(i > 1 ? TEINTES.cuivre : TEINTES.or, 0.86 + 0.3 * h(k + i * 3))); return p; },
  verre: (q) => { const p = boulette(0.06, q, 0x9cc7bd, 0.62); p.facettes.forEach((f, i) => { f.couleur = nuance(h(i * 5 + q) < 0.3 ? 0xdff2ec : 0x86b8ae, 0.86 + 0.3 * h(i + q)); }); return p; },
  cuivre: () => lingot(TEINTES.cuivre), etain: () => lingot(TEINTES.etain, 0.6), bronze: () => lingot(TEINTES.bronze), fer: () => lingot(TEINTES.fer), loupe: (q) => minerai(q, TEINTES.loupe, 0x8a4a2a, 0.3, 0.07), or: (q) => boulette(0.018, q, TEINTES.or, 0.6), soufflet: () => soufflet(),
  terre: (q) => boulette(0.11, q, 0x7a5433, 0.75), sable: (q) => boulette(0.13, q, 0xc9a566, 0.45), argile: (q) => boulette(0.095, q, 0x9a5b3c, 0.85),
  bois: branche, vert: verte, buche, baton, fruit: (q) => boulette(0.042, q, [0xb5483a, 0xc4703a, 0xa83c44][q % 3]), pierre: (q) => boulette(0.075, q, 0x918b80, 0.72),
  eclat: (q) => lame(0.055, 0.008, q), taillant: (q) => lame(0.085, 0.028, q), fibre: gerbe, corde: rouleau, viande: (q) => morceau(q, 0x7c1f1c), cuite: (q) => morceau(q, 0x6a4028), peau, planche: (q) => planche(q), polie: (q) => lame(0.075, 0.026, q * 3 + 1),
};
/** Cette matière, pliée : la même dans le monde, dans ses mains et dans l'inventaire. */
export const plier = (s: Sorte, q = 1): Pliage => FAIRE[s](q);
const HAUTEUR: Record<Sorte, number> = { terre: 0.06, sable: 0.04, argile: 0.06, bois: 0.025, vert: 0.02, buche: 0.068, baton: 0.015, fruit: 0.034, pierre: 0.045, eclat: 0.01, taillant: 0.028, fibre: 0.03, corde: 0.004, viande: 0.03, cuite: 0.028, peau: 0.012, planche: 0.016, polie: 0.026, malachite: 0.055, cassiterite: 0.05, hematite: 0.052, houille: 0.045, quartz: 0.05, charbon: 0.02, crue: 0.045, brique: 0.045, potcru: 0.1, pot: 0.1, plein: 0.1, cuivre: 0.016, etain: 0.01, bronze: 0.016, loupe: 0.04, fer: 0.016, or: 0.01, soufflet: 0.03, cendre: 0.012, verre: 0.03, acier: 0.016, mer: 0.1, sel: 0.012, orage: 0.05, balle: 0.012 };

interface Depouille { x: number; z: number; sac: Sac; f: Feuille }
export class Recoltes {
  /** Tout ce qui est à prendre alentour. */
  la: Trouvaille[] = [];
  private readonly pris = new Map<string, number>();
  private poses: Trouvaille[] = [];
  private readonly feuilles = new Map<Sorte, Feuille[]>();
  private readonly laisses: Depouille[] = [];
  private dos: Feuille | null = null; private plein = '';
  private readonly bouchees = new Map<Sorte, Feuille>();
  private n = 0;
  constructor(private ou: THREE.Object3D, private presse: Presse) {}
  private feuille(p: Pliage): Feuille { return new Feuille(p, null, { ou: this.ou, presse: this.presse }); }

  /** Refait la liste de ce qui est près, et le montre. `heure` : horloge de sa vie (s). */
  regarder(x: number, z: number, arbres: readonly (Arbre & { x: number; z: number })[], fond: (x: number, z: number) => number, eau: (x: number, z: number) => number | null, heure: number, sols: readonly Trouvaille[] = []): void {
    this.la = [];
    const loin = (t: { x: number; z: number }) => Math.hypot(t.x - x, t.z - z);
    for (const a of arbres) if (loin(a) < LOIN + 4) for (const t of tombe(a.cle, a.graine, a)) {
      const quand = this.pris.get(t.cle);
      if (quand !== undefined && heure - quand < RETOUR) continue;
      const q = { ...t, x: a.x + t.x, z: a.z + t.z };
      if (loin(q) < LOIN && eau(q.x, q.z) === null) this.la.push(q);
    }
    // Les pierres d'un filon ne repoussent pas.
    for (const t of sols) if (!this.pris.has(t.cle) && loin(t) < LOIN && eau(t.x, t.z) === null) this.la.push(t);
    this.poses = this.poses.filter((t) => loin(t) < 200);
    for (const t of this.poses) if (loin(t) < LOIN) this.la.push(t);
    this.la.sort((a, b) => loin(a) - loin(b));
    for (const s of Object.keys(PLUS) as Sorte[]) {
      const l = this.la.filter((t) => t.sorte === s).slice(0, PLUS[s]), f = this.feuilles.get(s) ?? [];
      this.feuilles.set(s, f);
      while (f.length < l.length) f.push(this.feuille(FAIRE[s](f.length)));
      f.forEach((c, i) => {
        const t = l[i];
        c.groupe.visible = !!t;
        if (!t) return;
        const y = fond(t.x, t.z), d = 0.4, [co, si] = [Math.cos(t.cap), Math.sin(t.cap)];
        c.groupe.position.set(t.x, y + HAUTEUR[s], t.z); c.bas.value = y;
        // Une branche se couche sur la pente.
        const u = new THREE.Vector3(2 * d * co, fond(t.x + co * d, t.z - si * d) - fond(t.x - co * d, t.z + si * d), -2 * d * si).normalize();
        c.groupe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, new THREE.Vector3(0, 1, 0).addScaledVector(u, -u.y).normalize(), new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 1, 0)).normalize()));
      });
    }
    for (const d of this.laisses) d.f.groupe.visible = loin(d) < 80;
  }
  /** Ce que sa main atteint. */
  aPortee(x: number, z: number): Trouvaille | null { const t = this.la[0]; return t && Math.hypot(t.x - x, t.z - z) < 1.15 ? t : null; }
  prendre(t: Trouvaille, heure: number): void { this.la = this.la.filter((q) => q !== t); if (this.poses.includes(t)) this.poses = this.poses.filter((q) => q !== t); else this.pris.set(t.cle, heure); }
  poser(sorte: Sorte, x: number, z: number, dur?: number): void { this.n++; this.poses.push({ cle: `pose/${this.n}`, sorte, x: x + 0.25 * (h(this.n) - 0.5), z: z + 0.25 * (h(this.n + 7) - 0.5), cap: 6.28 * h(this.n + 3), dur }); }

  // --- Le sac sur le dos ---
  /** `pose` : couché, il l'a posé à côté de lui ; `ecart` : une cape l'écarte du dos. */
  porter(sac: Sac | null, e: Etre, corps: THREE.Object3D, pose: { x: number; y: number; z: number; cap: number } | null, bas: number, ecart = 0): void {
    if (!sac) { if (this.dos) this.dos.groupe.visible = false; return; }
    const k = Math.round(sac.plein * 12) / 12;
    const forme = `${k}/${ecart}`;
    if (!this.dos) { this.dos = this.feuille(besace(k, ecart)); this.plein = forme; }
    if (forme !== this.plein) { this.plein = forme; this.dos.maj(besace(k, ecart), 0, 0); }
    const g = this.dos.groupe;
    g.visible = true; this.dos.bas.value = bas;
    if (pose) { g.position.set(pose.x, pose.y + 0.2, pose.z); g.scale.setScalar(e.haut / 1.73); g.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.cap + 0.6); return; }
    const V = (q: P3) => new THREE.Vector3(...e.ou('spine_03', q)), o = V([0, 0, 0]);
    const [a, b] = [V([1, 0, 0]).sub(o).normalize(), V([0, 1, 0]).sub(o).normalize()];
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b))).premultiply(corps.quaternion);
    g.position.copy(o.applyQuaternion(corps.quaternion).add(corps.position)); g.scale.setScalar(e.haut / 1.73);
  }
  /** Le fruit que ses mains portent à sa bouche. */
  mordre(quoi: Sorte | null, e: Etre, corps: THREE.Object3D): void {
    for (const [s, f] of this.bouchees) if (s !== quoi) f.groupe.visible = false;
    if (!quoi) return;
    let b0 = this.bouchees.get(quoi); if (!b0) this.bouchees.set(quoi, b0 = this.feuille(FAIRE[quoi](1)));
    const g = b0.groupe, [a, b] = [e.ou('middle_01_l'), e.ou('middle_01_r')];
    g.visible = true; g.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).applyQuaternion(corps.quaternion).add(corps.position); b0.bas.value = corps.position.y;
  }
  // --- Ce que ses mains travaillent ---
  private readonly ouvrage = new Map<string, Feuille>();
  /** `mains` : ce que tient la gauche, puis la droite ; `feu` : la hauteur du sol où il frotte deux bois. */
  travailler(mains: readonly [Sorte | null, Sorte | null] | null, e: Etre, corps: THREE.Object3D, feu: { y: number } | null = null): void {
    for (const f of this.ouvrage.values()) f.groupe.visible = false;
    if (!mains) return;
    const M = (['l', 'r'] as const).map((q) => new THREE.Vector3(...e.ou(`hand_${q}`, [q === 'l' ? 0.085 : -0.085, -0.045, 0.01])).applyQuaternion(corps.quaternion).add(corps.position));
    mains.forEach((s, i) => {
      if (!s) return;
      const cle = `${i}/${s}`; let f = this.ouvrage.get(cle);
      if (!f) this.ouvrage.set(cle, f = this.feuille(FAIRE[s](i + 1)));
      const g = f.groupe, long = s === 'bois' || s === 'vert' || s === 'baton';
      g.visible = true; f.bas.value = corps.position.y; g.position.copy(M[i]);
      // L'argile se tient entre les deux paumes.
      if (s === 'argile') g.position.lerp(M[1 - i], 0.5);
      if (feu) {
        // La main gauche tient l'un couché au sol ; la droite frotte l'autre dessus, et son va-et-vient l'emmène.
        const a = new THREE.Vector3(1, 0, 0), devant = a.clone().applyQuaternion(corps.quaternion), touche = new THREE.Vector3(M[0].x, feu.y + 0.05, M[0].z).addScaledVector(devant, 0.2);
        if (i) { const d = M[1].clone().sub(touche); d.y = Math.max(0.05, d.y); const l = d.length(); d.normalize(); g.position.copy(touche).addScaledVector(d, Math.max(0.42, l - 0.1)); g.quaternion.setFromUnitVectors(a, d); }
        else { g.position.set(M[0].x, feu.y + 0.02, M[0].z).addScaledVector(devant, 0.12); g.quaternion.setFromUnitVectors(a, devant.setY(0).normalize()); }
        return;
      }
      // Une branche passe d'une main vers le côté ; elle ne traverse pas le corps.
      const axe = long ? new THREE.Vector3(i ? -0.25 : 0.55, 0.12, 0.8).applyQuaternion(corps.quaternion) : M[1 - i].clone().sub(M[i]);
      if (axe.lengthSq() < 1e-6) axe.set(1, 0, 0);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), axe.normalize());
      if (long) g.position.addScaledVector(axe, 0.25);
    });
  }
  // --- Ce que laisse un mort ---
  laisser(sac: Sac, x: number, y: number, z: number): void {
    if (sac.vide) return;
    const f = this.feuille(besace(sac.plein));
    f.groupe.position.set(x + 0.7, y + 0.2, z + 0.3); f.bas.value = y; this.laisses.push({ x: x + 0.7, z: z + 0.3, sac, f });
  }
  sacLaisse(x: number, z: number): Sac | null { return this.laisses.find((d) => Math.hypot(d.x - x, d.z - z) < 1.4)?.sac ?? null; }
  vider(sac: Sac): void { const i = this.laisses.findIndex((d) => d.sac === sac); if (i >= 0 && sac.vide) { this.ou.remove(this.laisses[i].f.groupe); this.laisses.splice(i, 1); } }
}
