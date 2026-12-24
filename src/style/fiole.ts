import { nuance, Pliage, type P3 } from './pliage';

/** La fiole du laboratoire : on voit son liquide, ce qui est tombé au fond, ses bulles, sa flamme. Debout sur y, son fond en 0, en mètres. */
export interface VueFiole { /** Part de liquide (0 à 1), sa couleur. */ niveau: number; couleur: number; /** Ce qui reste au fond (0 à 1), sa couleur. */ fond: number; teinte: number; bulles: number; bout: number; flamme: number; /** L'horloge (s) : les bulles montent, la flamme danse. */ t: number }
export const VIDE: VueFiole = { niveau: 0, couleur: 0x9cc4d2, fond: 0, teinte: 0xb0a890, bulles: 0, bout: 0, flamme: 0, t: 0 };
const N = 10, R = 0.066, H = 0.105, COL = 0.02, VERRE = 0xcfe2e6, h = (i: number): number => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const rond = (y: number, r: number, onde = 0): P3[] => Array.from({ length: N }, (_, k) => { const a = (k / N) * 2 * Math.PI; return [Math.cos(a) * r, y + onde * Math.sin(k * 2.4 + onde * 900), Math.sin(a) * r]; });
/** Le rayon intérieur, à cette hauteur. */
const large = (y: number): number => (y < H ? R + ((COL - R) * y) / H : COL);
/** `vitre` : les parois de verre, que seule l'image du sac sait rendre transparentes ; dans le monde, on n'en garde que les bords. */
export function fiole(v: VueFiole, vitre = false): Pliage {
  const p = new Pliage(), b = 0.004, tr = (y: number, k: number): P3[] => rond(y, large(y) * k);
  // Le trépied, et la flamme dessous.
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 2 * Math.PI + 0.5, [c, s] = [Math.cos(a), Math.sin(a)]; p.membre([[c * 0.05, -0.006, s * 0.05], [c * 0.085, -0.105, s * 0.085]], [[0.0035, 0.0035], [0.0035, 0.0035]], 0x5d6167, 4); }
  p.tendre([rond(-0.009, 0.058), rond(-0.003, 0.058)], (_, k) => nuance(0x6d7278, 0.9 + 0.2 * h(k)));
  if (v.flamme > 0) for (let i = 0; i < 4; i++) { const a = i * 1.7, w = 0.006 + 0.004 * h(i), x = 0.013 * Math.cos(a) * (i ? 1 : 0), z = 0.013 * Math.sin(a) * (i ? 1 : 0), y = -0.1 + v.flamme * (0.062 + 0.018 * Math.sin(v.t * 9 + i * 2)); p.tendre([[[x - w, -0.103, z], [x, -0.103, z - w], [x + w, -0.103, z], [x, -0.103, z + w]], [[x - w * 1.5, -0.08, z], [x, -0.08, z - w * 1.5], [x + w * 1.5, -0.08, z], [x, -0.08, z + w * 1.5]], [[x * 0.4, y, z * 0.4]]], (j) => [0xf0a63c, 0xf7d477][j % 2]); }
  // Au fond : ce qui ne s'est pas dissous.
  if (v.fond > 0.004) { const y = b + 0.022 * Math.sqrt(Math.min(1, v.fond)); p.tendre([tr(b, 0.86), tr(b + (y - b) * 0.5, 0.8).map(([x, a, z], k): P3 => [x, a * (0.8 + 0.4 * h(k)), z]), [[0.008, y, 0.004]]], (i, k) => nuance(v.teinte, 0.78 + 0.45 * h(i * 7 + k))); }
  if (v.niveau > 0.004) {
    // Un cône tronqué : son volume, pas sa hauteur, suit le liquide.
    const vol = (y: number) => R ** 3 - large(y) ** 3; let [lo, hi] = [0, H]; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (vol(m) / vol(H * 0.86) < Math.min(1, v.niveau)) lo = m; else hi = m; }
    const y = Math.max(b + 0.003, lo), onde = 0.0016 * Math.min(1, v.bout) * (0.6 + 0.4 * Math.sin(v.t * 13)); p.tendre([tr(b, 0.93), tr((b + y) / 2, 0.93), rond(y, large(y) * 0.93, onde), [[0, y, 0]]], (i, k) => (i > 1 ? nuance(v.couleur, 1.22 + 0.08 * h(k)) : { c: nuance(v.couleur, 0.86 + 0.26 * h(k + i * 5)), clair: vitre ? 0.72 : undefined }));
    const n = Math.round(12 * Math.min(1, v.bulles + v.bout)); for (let i = 0; i < n; i++) { const k = (v.t * (0.5 + 0.5 * h(i)) + h(i + 5)) % 1, yb = b + (y - b) * k, a = i * 2.4 + v.t, r = large(yb) * 0.75 * h(i + 9), q = 0.0022 + 0.0024 * h(i + 2) + 0.002 * v.bout, X = Math.cos(a) * r, Z = Math.sin(a) * r; p.tendre([[[X, yb - q, Z]], [[X - q, yb, Z], [X, yb, Z - q], [X + q, yb, Z], [X, yb, Z + q]], [[X, yb + q, Z]]], (_, j) => nuance(0xf4fafa, 0.9 + 0.12 * h(j))); }
  }
  // Le verre : ses bords se voient, le reste laisse passer.
  p.tendre([rond(0.155, COL + 0.004), rond(0.161, COL + 0.004), rond(0.161, COL - 0.001), rond(0.155, COL - 0.001)], (_, k) => nuance(VERRE, 0.88 + 0.16 * h(k)), [false, false]);
  p.tendre([rond(0, R), rond(b, R)], (_, k) => nuance(VERRE, 0.8 + 0.18 * h(k)));
  if (vitre) p.tendre([rond(b, R), rond(H, COL + 0.002), rond(0.155, COL + 0.002)], (i, k) => ({ c: nuance(VERRE, 0.9 + 0.16 * h(k + i)), clair: 0.17 }), [false, false]);
  else for (let k = 0; k < 5; k++) { const a = (k / 5) * 2 * Math.PI, q = (y: number, r: number): P3 => [Math.cos(a) * r, y, Math.sin(a) * r]; p.membre([q(b, R), q(H, COL + 0.001), q(0.156, COL + 0.002)], [[0.0016, 0.0016], [0.0016, 0.0016], [0.0016, 0.0016]], VERRE, 3); }
  return p;
}
