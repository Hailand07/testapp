import { dist, ETOFFES, PLANCHE, type P3 } from '../marcheur/forme';
import type { Barre, Tenue } from '../marcheur/tenue';
import { croix, nuance, Pliage, unite } from './pliage';

/** Une forme libre, telle qu'elle est à cet instant : ses barres courbées par la charge, ses planches, ses liens, ce qui est par terre. */
const h = (i: number): number => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const BOIS = [0x8a6240, 0x7a5434, 0x986e49], ECORCE = [0x6b5138, 0x5f4730, 0x765a3f], CORDE = [0xa89a62, 0x958850, 0xb8aa72], SCIE = [0xc59a68, 0xb88c5b, 0xd0a775], COEUR = 0xd2a870;
const va = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Une planche entre deux points, `l` : vers où va sa largeur. */
function ais(p: Pliage, A: P3, B: P3, l: P3, large: number, q: number): void {
  const d = unite([B[0] - A[0], B[1] - A[1], B[2] - A[2]]), n = unite(croix(d, l)), w = unite(croix(n, d)), H = n[1] < 0 ? -PLANCHE.epais / 2 : PLANCHE.epais / 2, L = large / 2 - 0.004, t = SCIE[q % 3];
  const c = [A, B].map((P) => [va(va(P, w, -L), n, H), va(va(P, w, L), n, H), va(va(P, w, L), n, -H), va(va(P, w, -L), n, -H)]), k = (i: number) => nuance(t, 0.88 + 0.2 * h(q * 7 + i));
  p.pan([c[0][0], c[0][1], c[1][1], c[1][0]], k(0)); p.pan([c[0][3], c[1][3], c[1][2], c[0][2]], k(1));
  for (const [i, j] of [[1, 2], [3, 0]]) p.pan([c[0][i], c[0][j], c[1][j], c[1][i]], nuance(k(2), 0.86));
  for (const e of c) p.pan(e, nuance(k(3), 0.92));
}
function barre(p: Pliage, b: Barre, ou: (i: number) => P3): void {
  const P = b.s.map(ou), q = b.id;
  if (b.m === 'planche') return ais(p, P[0], P[1], b.large ?? [1, 0, 0], PLANCHE.large, q + b.s[0]);
  const r = b.m === 'baton' ? 0.0155 : ETOFFES[b.m].r, C = b.m === 'corde' ? CORDE : b.m === 'buche' ? ECORCE : BOIS;
  if (P.length > 1 && P.every((x, i) => !i || dist(x, P[i - 1]) > 0.004)) {
    p.membre(P, P.map((_, i) => { const k = (i === 0 && b.eclat?.[0]) || (i === P.length - 1 && b.eclat?.[1]) ? 0.5 : 1; return [r * k, r * k] as [number, number]; }), (i, k) => nuance(C[(i + k + q) % 3], 0.9 + 0.16 * h(q * 3 + k)), b.m === 'corde' ? 3 : b.m === 'buche' ? 6 : 5);
    // Un bois rompu montre son cœur : trois éclats.
    if (b.eclat) for (const [e, f, oui] of [[P[0], P[1], b.eclat[0]], [P[P.length - 1], P[P.length - 2], b.eclat[1]]] as const) if (oui) { const d = unite([e[0] - f[0], e[1] - f[1], e[2] - f[2]]), u = unite(croix(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), v = croix(d, u); for (let i = 0; i < 3; i++) { const a = i * 2.1, o: P3 = va(va([0, 0, 0], u, Math.cos(a) * r * 0.6), v, Math.sin(a) * r * 0.6), w = va(e, o, 1); p.pan([va(w, u, r * 0.4), va(w, v, r * 0.4), va(w, d, 0.02 + 0.03 * h(q + i))], nuance(COEUR, 0.9 + 0.2 * h(i + q))); } }
  }
}
function noeud(p: Pliage, c: P3, q: number, gros: number): void {
  const r = gros + 0.008;
  for (let t = 0; t < 2; t++) { const y = (t - 0.5) * 0.016; p.membre([[c[0] - r, c[1] + y, c[2] - r], [c[0] + r, c[1] + y + 0.008, c[2] - r], [c[0] + r, c[1] + y, c[2] + r], [c[0] - r, c[1] + y + 0.008, c[2] + r], [c[0] - r, c[1] + y, c[2] - r]], Array.from({ length: 5 }, () => [0.006, 0.006] as [number, number]), (i, k) => CORDE[(i + k + t + q) % 3], 3, false); }
}
/** `cle` change quand le nombre de facettes change : il faut alors une autre feuille. */
export function batir(t: Tenue, ou: (i: number) => P3 = (i) => t.ou(i)): { plis: Pliage; cle: string } {
  const p = new Pliage(), au = new Map<number, { n: number; r: number }>();
  for (const b of t.barres) { barre(p, b, ou); if (b.m !== 'planche') for (const i of b.s) { const a = au.get(i) ?? { n: 0, r: 0 }; a.n++; a.r = Math.max(a.r, ETOFFES[b.m].r); au.set(i, a); } }
  for (const s of t.planchers) if (s.la) {
    const [A, B, C, D] = [s.a, s.b, s.c, s.d].map(ou), l: P3 = unite([B[0] - A[0], B[1] - A[1], B[2] - A[2]]), pas = dist(A, B) / s.n, e = PLANCHE.epais / 2 + 0.0155;
    const m = (a: P3, b: P3, k: number): P3 => { const q = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as P3; q[1] += e; return q; };
    // Elles débordent un peu des barres qui les portent.
    for (let k = 0; k < s.n; k++) { const [a, b] = [m(A, B, (k + 0.5) / s.n), m(D, C, (k + 0.5) / s.n)], d = unite([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = 0.012 + 0.014 * h(s.id + k); ais(p, va(a, d, -x), va(b, d, x), l, pas, s.id + k); }
  }
  let n = 0; for (const [i, a] of au) if (a.n > 1) { noeud(p, ou(i), i, a.r); n++; }
  return { plis: p, cle: `${p.facettes.length}/${n}/${t.barres.length}/${t.planchers.filter((x) => x.la).length}` };
}
