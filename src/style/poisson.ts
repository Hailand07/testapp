import { boucle, coudre, fermer, nuance, Pliage, souffle, type P3 } from './pliage';

/** Le poisson : une seule peau de la bouche à la queue, haute et mince, et des nageoires pliées en éventail. Long de 1 : x devant, y en haut, z à droite. Son milieu est à l'origine. */
export interface PoseP { /** Où en est l'onde (tours), et son ampleur (0 à 1). */ onde: number; ampleur: number; roulis: number; tangage: number; bouche: number; /** Ouïes ouvertes (0 à 1). */ ouies: number; /** Couché sur le flanc : le corps se courbe. */ pli: number; t: number }
export const poseP = (onde: number, ampleur: number, t: number, ouies = 0): PoseP => ({ onde, ampleur, roulis: 0.05 * souffle(t * 0.8, 3), tangage: 0, bouche: 0.5 + 0.5 * Math.sin(2 * Math.PI * ouies), ouies: 0.5 - 0.5 * Math.sin(2 * Math.PI * ouies), pli: 0, t });

/** De la bouche à la queue : place, haut, bas, demi-épaisseur. */
const RANGS: [number, number, number, number][] = [[0.47, 0.018, -0.03, 0.014], [0.41, 0.068, -0.07, 0.036], [0.33, 0.118, -0.104, 0.056], [0.23, 0.158, -0.13, 0.068], [0.11, 0.176, -0.142, 0.07], [-0.02, 0.162, -0.134, 0.062], [-0.14, 0.118, -0.102, 0.046], [-0.24, 0.07, -0.062, 0.028], [-0.31, 0.046, -0.044, 0.016]];

export function poisson(q: PoseP): Pliage {
  const p = new Pliage();
  const [cr, sr, ct, st] = [Math.cos(q.roulis), Math.sin(q.roulis), Math.cos(q.tangage), Math.sin(q.tangage)];
  // L'onde naît derrière la tête et grandit vers la queue : c'est elle qui repousse l'eau.
  const cote = (x: number) => { const u = 0.42 - x; return q.ampleur * (0.012 + 0.135 * u * u) * Math.sin(2 * Math.PI * (q.onde - 0.95 * u)) + q.pli * 0.22 * (x * x - 0.06); };
  const M = ([x, y, z]: P3): P3 => { const w = z + cote(x); const [a, b] = [y * cr - w * sr, y * sr + w * cr]; return [x * ct - a * st, x * st + a * ct, b]; };
  const [DOS, FLANC, VENTRE, RAIE, NAG] = [0x46524e, 0x7f8f86, 0xc9c4ad, 0x5c6a63, 0x77776a];
  const rangs = RANGS.map(([x, h, b, e], i) => {
    const o = i > 1 && i < 4 ? 1 + 0.12 * q.ouies : 1;
    const m = (h + b) / 2, d = (h - b) / 2;
    return boucle(p, ([[1, 0], [0.62, 0.72], [0.05, 1], [-0.6, 0.72], [-1, 0], [-0.6, -0.72], [0.05, -1], [0.62, -0.72]] as const).map(([y, z]) => M([x, m + y * d - (i === 0 ? 0.012 * q.bouche * (y < 0 ? 1 : 0) : 0), z * e * o])));
  });
  const teinte = (i: number) => (k: number) => { const j = k < 4 ? k : 7 - k; return nuance(j === 0 ? DOS : j === 3 ? VENTRE : j === 1 ? (i % 2 ? RAIE : FLANC) : i % 2 ? nuance(FLANC, 0.93) : nuance(FLANC, 1.12), 1 + 0.05 * ((i + k) % 3) - 0.05); };
  fermer(p, rangs[0], nuance(VENTRE, 0.8), M([0.482, -0.008 - 0.006 * q.bouche, 0]));
  for (let i = 0; i < rangs.length - 1; i++) coudre(p, rangs[i], rangs[i + 1], teinte(i), i);
  fermer(p, rangs[rangs.length - 1], NAG);
  // Des éventails : un pli sur deux rentre.
  const voile = (base: P3[], bord: P3[], c: number) => { const [a, b] = [boucle(p, base.map(M)), boucle(p, bord.map(M))]; for (let i = 0; i < a.length - 1; i++) { p.tri(a[i], b[i], a[i + 1], nuance(c, i % 2 ? 0.88 : 1.06)); p.tri(a[i + 1], b[i], b[i + 1], nuance(c, i % 2 ? 0.95 : 1.12)); } };
  const X = [0.2, 0.13, 0.06, -0.01, -0.08, -0.15, -0.21];
  const dos = (x: number) => { const i = RANGS.findIndex((r) => r[0] <= x); const [a, b] = [RANGS[i - 1], RANGS[i]]; const u = (a[0] - x) / (a[0] - b[0]); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
  voile(X.map((x) => [x, dos(x)[0] - 0.006, 0]), X.map((x, i) => [x - 0.045, dos(x)[0] + 0.062 + (i === 5 ? 0.03 : 0) - 0.012 * (i % 2) - (i === 0 ? 0.03 : 0), 0.008 * (i % 2 ? 1 : -1)]), NAG);
  const A = [-0.06, -0.11, -0.16, -0.21];
  voile(A.map((x) => [x, dos(x)[1] + 0.006, 0]), A.map((x, i) => [x - 0.05, dos(x)[1] - 0.065 + 0.012 * i, 0.007 * (i % 2 ? 1 : -1)]), NAG);
  // La queue : cinq rayons.
  const Q = [-1, -0.55, 0, 0.55, 1];
  voile(Q.map((y) => [-0.305, 0.001 + y * 0.042, 0]), Q.map((y, i) => [-0.49 + 0.035 * (1 - Math.abs(y)), y * 0.135, 0.008 * (i % 2 ? 1 : -1)]), nuance(NAG, 0.92));
  for (const z of [1, -1]) {
    // Les nageoires de côté : elles freinent et tournent.
    const w = 0.5 + 0.35 * Math.sin(q.t * 3.1 + (z > 0 ? 0 : 0.9));
    const R = [0.25, 0.05, -0.15, -0.35];
    const o: P3 = [0.21, -0.035, 0.062 * z];
    const c = p.point(M(o));
    const b = boucle(p, R.map((a, i) => M([o[0] - Math.cos(w) * 0.15 * Math.cos(a), o[1] + 0.15 * Math.sin(a) - 0.02, o[2] + (Math.sin(w) * 0.14 + (i % 2 ? 0.008 : 0)) * z])));
    for (let i = 0; i < 3; i++) p.tri(c, b[i], b[i + 1], nuance(0xa3a08c, i % 2 ? 0.9 : 1.05));
    p.pan([[0.15, -0.135, 0.02 * z], [0.09, -0.225, 0.045 * z], [0.06, -0.14, 0.018 * z]].map((v) => M(v as P3)), NAG);
    // L'œil : un disque plié, et sa pupille.
    const oeil = (r: number, l: number): P3[] => Array.from({ length: 6 }, (_, i) => M([0.375 + Math.cos((i * Math.PI) / 3) * r, 0.03 + Math.sin((i * Math.PI) / 3) * r, l * z]));
    p.tendre([oeil(0.026, 0.038), oeil(0.021, 0.053)], 0xb8a96a);
    p.pan(oeil(0.012, 0.055).slice(0, 4), 0x14100e);
    p.pan([3, 4, 5, 0].map((i) => oeil(0.012, 0.055)[i]), 0x14100e);
  }
  // Une colonne, et ses arêtes.
  const dosA = [0.3, 0.18, 0.06, -0.06, -0.18, -0.3];
  for (let i = 1; i < dosA.length; i++) {
    p.os.push([M([dosA[i - 1], 0.03, 0]), M([dosA[i], 0.03, 0])]);
    if (i < 5) p.os.push([M([dosA[i], 0.03, 0]), M([dosA[i] - 0.04, dos(dosA[i])[0] - 0.02, 0])], [M([dosA[i], 0.03, 0]), M([dosA[i] - 0.04, dos(dosA[i])[1] + 0.03, 0])]);
  }
  p.place = { tronc: M, tete: M, cou: [] };
  p.centre = M([0.04, 0, 0]);
  p.masse = 0.9;
  return p;
}
