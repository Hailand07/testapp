import { anneau, boucle, charniere, coudre, croix, doux, entre, fermer, losange, membre, moins, nuance, Pliage, pied, plier, plus, semelle, souffle, unite, type P3, type Station, type Teinte } from './pliage';

/** Les quadrupèdes : une peau continue du museau à la queue. Les quatre pattes sont cousues dans les flancs. */
const ENCRE = 0x1d1a18;
type Sol = (x: number, z: number) => number;
const PLAT: Sol = () => 0;
/** Demi-profil à dix pans : de l'échine au ventre. */
const DIX: [number, number][] = [[0, 1], [0.5, 0.84], [0.98, 0.3], [0.93, -0.38], [0.48, -0.88], [0, -1]];

/** Pose : tout ce qui bouge, en nombres. Pattes dans l'ordre : arrière gauche, avant gauche, arrière droite, avant droite. */
export interface Pose4 {
  y: number; tangage: number; arc: number; onde: number; souffle: number;
  pieds: [P3, P3, P3, P3]; angles: [number, number, number, number]; charge: [number, number, number, number];
  /** Tête : avance, monte, tourne (rad), lève (rad). */
  tete: [number, number, number, number];
  gueule: number; oreilles: [number, number]; yeux: number;
  queue: number[]; queueH: number; vent: number;
}
interface Patte { attache: P3; os: [number, number]; canon: P3; genou: -1 | 1; st: Station[]; coupes: [number, number, number, number, number][] }

const lisse = (x: number, a: number, b: number) => doux((x - a) / (b - a));

function corps(p: Pliage, q: Pose4, e: { rangs: [number, number, number, number][]; av: number; ar: number; av4: Patte; ar4: Patte; long: number; mou: number }, robe: (i: number, k: number) => number | Teinte, patte: (avant: boolean, i: number, k: number) => number | Teinte): { rangs: number[][]; tr: (v: P3) => P3 } {
  // La colonne est souple : elle s'arque dans la course et ondule à la marche.
  const tr = ([x, y, z]: P3): P3 => {
    const u = x / e.long;
    return [x - q.arc * u * 0.32 * e.long, y + q.y + q.tangage * x + q.arc * (0.3 - u * u * 1.5) * 0.42 * e.long, z + q.onde * Math.sin(x * 2.6 / e.long + 0.4)];
  };
  const omo = (i: number, k: number): P3 => {
    // L'omoplate et la hanche glissent sous la peau avec la patte, et montent quand elle porte.
    const avant = Math.abs(i - (e.av + 1)) <= 1;
    const ar = Math.abs(i - (e.ar + 1)) <= 1;
    if (!avant && !ar) return [0, 0, 0];
    const g = k < 5 ? (avant ? 1 : 0) : avant ? 3 : 2;
    const f = k === 0 || k === 5 ? 0 : k === 1 || k === 9 ? 0.6 : 1;
    const ref = avant ? e.av4 : e.ar4;
    return [(q.pieds[g][0] - ref.attache[0]) * e.mou * f, q.charge[g] * 0.022 * e.long * f * (k === 1 || k === 9 ? 1.2 : 0.4), 0];
  };
  const L = e.rangs.map(([x, haut, bas, large], i) => {
    const gonfle = 1 + q.souffle * 0.035 * Math.exp(-(((x - 0.1 * e.long) / (0.35 * e.long)) ** 2));
    const [m, h] = [(haut + bas) / 2, (haut - bas) / 2];
    const d = DIX.map(([z, y]): P3 => [x, m + y * h * (y < 0 ? gonfle : 1), z * large * gonfle]);
    return boucle(p, [...d, ...d.slice(1, -1).reverse().map(([a, b, c]): P3 => [a, b, -c])].map((v, k) => tr(plus(v, omo(i, k)))));
  });
  const trou = (i: number, k: number) => [e.av, e.ar].some((a) => i === a || i === a + 1) && (k === 2 || k === 3 || k === 6 || k === 7);
  for (let i = 0; i < L.length - 1; i++) for (let k = 0; k < 10; k++) {
    if (trou(i, k)) continue;
    const w = (k + 1) % 10;
    const c = robe(i, k);
    if ((i + (k < 5 ? k : 9 - k)) % 2) { p.tri(L[i][k], L[i + 1][k], L[i + 1][w], c); p.tri(L[i][w], L[i][k], L[i + 1][w], c); }
    else { p.tri(L[i][k], L[i + 1][k], L[i][w], c); p.tri(L[i][w], L[i + 1][k], L[i + 1][w], c); }
  }
  [0, 1, 2, 3].forEach((g) => {
    const avant = g % 2 === 1;
    const s = g < 2 ? 1 : -1;
    const d = avant ? e.av4 : e.ar4;
    const i = avant ? e.av : e.ar;
    const [a, b, c] = s > 0 ? [2, 3, 4] : [8, 7, 6];
    const bord = [L[i + 2][b], L[i + 2][a], L[i + 1][a], L[i][a], L[i][b], L[i][c], L[i + 1][c], L[i + 2][c]];
    const at = tr([d.attache[0] + (q.pieds[g][0] - d.attache[0]) * e.mou * 0.8, d.attache[1], d.attache[2] * s]);
    const an = q.angles[g];
    const P = q.pieds[g];
    // Le canon (de la cheville au pied) bascule avec le pied ; le reste se plie pour suivre.
    const [cx, cy] = [d.canon[0], d.canon[1]];
    const bout: P3 = [P[0], P[1] + d.canon[2], P[2]];
    const ch: P3 = [bout[0] + cx * Math.cos(an) - cy * Math.sin(an), bout[1] + cx * Math.sin(an) + cy * Math.cos(an), P[2]];
    // Couché, le genou et le coude se posent par terre au lieu de monter.
    const pole: P3 = [d.genou, q.y < -0.35 ? -0.8 : 0.12, 0];
    const [ge, ch1] = plier(at, ch, d.os[0], d.os[1], pole);
    const cote = charniere(at, ge, pole, [0, 0, s]);
    const r = { cote, sens: s as 1 | -1 };
    const fin = membre(p, bord, [at, ge, ch1, plus(bout, moins(ch1, ch))], d.st, r, (j, k) => patte(avant, j, k), 8);
    const o = plus(plus(bout, moins(ch1, ch)), [0, -d.canon[2], 0]);
    const ap = an * (P[1] > 0.02 ? 0.75 : 0.25);
    const [u, v]: [P3, P3] = [[Math.cos(ap), Math.sin(ap), 0], [-Math.sin(ap), Math.cos(ap), 0]];
    semelle(p, fin, o, u, v, { cote: [0, 0, s], sens: s as 1 | -1 }, d.coupes, (j, k) => patte(avant, 10 + j, k));
    if (q.charge[g] > 0) p.appuis.push([o[0] + 0.02, o[1], o[2]]);
  });
  return { rangs: L, tr };
}

const reposer = (av: Patte, ar: Patte, dx: number): Pose4 => ({
  y: 0, tangage: 0, arc: 0, onde: 0, souffle: 0,
  pieds: [[ar.attache[0] - 0.06 * dx, 0, ar.attache[2]], [av.attache[0] + 0.05 * dx, 0, av.attache[2]], [ar.attache[0] + 0.1 * dx, 0, -ar.attache[2]], [av.attache[0] - 0.04 * dx, 0, -av.attache[2]]],
  angles: [0, 0, 0, 0], charge: [1, 1, 1, 1], tete: [0, 0, 0, 0], gueule: 0, oreilles: [0, 0], yeux: 1, queue: [0, 0, 0, 0, 0, 0], queueH: 0, vent: 0,
});

interface Allures { av: Patte; ar: Patte; taille: number; marche: number; course: number }
const LION4: Allures = {
  taille: 1, marche: 1.12, course: 2.9,
  av: { attache: [0.43, 0.86, 0.125], os: [0.34, 0.335], canon: [-0.02, 0.12, 0.085], genou: -1, st: [
    { os: 0, t: 0.42, l: 0.066, e: 0.128 }, { os: 0, t: 0.72, l: 0.058, e: 0.098 }, { os: 0, t: 1, l: 0.05, e: 0.08, d: -0.006 }, { os: 1, t: 0.16, l: 0.052, e: 0.072 }, { os: 1, t: 0.45, l: 0.046, e: 0.055, d: -0.004 }, { os: 1, t: 0.84, l: 0.04, e: 0.043 }, { os: 1, t: 1, l: 0.042, e: 0.045 }, { os: 2, t: 0.6, l: 0.04, e: 0.041 },
  ], coupes: [[0.07, 0.085, -0.05, 0.045, 0.054], [0.115, 0.062, -0.045, 0.0, 0.064], [0.15, 0.04, 0.05, 0.0, 0.06], [0.168, 0.018, 0.12, 0.0, 0.045]] },
  ar: { attache: [-0.52, 0.88, 0.12], os: [0.36, 0.37], canon: [-0.1, 0.2, 0.08], genou: 1, st: [
    { os: 0, t: 0.34, l: 0.082, e: 0.185 }, { os: 0, t: 0.68, l: 0.074, e: 0.14 }, { os: 0, t: 1, l: 0.058, e: 0.094, d: 0.006 }, { os: 1, t: 0.22, l: 0.052, e: 0.076, d: -0.006 }, { os: 1, t: 0.55, l: 0.04, e: 0.05, d: -0.004 }, { os: 1, t: 0.86, l: 0.031, e: 0.04 }, { os: 1, t: 1, l: 0.034, e: 0.043, d: -0.008 }, { os: 2, t: 0.3, l: 0.033, e: 0.037 }, { os: 2, t: 0.8, l: 0.036, e: 0.038 },
  ], coupes: [[0.065, 0.08, -0.048, 0.045, 0.05], [0.11, 0.058, -0.045, 0.0, 0.06], [0.145, 0.038, 0.05, 0.0, 0.056], [0.16, 0.016, 0.115, 0.0, 0.042]] },
};
const GAZ4: Allures = {
  taille: 0.62, marche: 0.72, course: 2.4,
  av: { attache: [0.25, 0.64, 0.06], os: [0.21, 0.215], canon: [-0.005, 0.2, 0.03], genou: -1, st: [
    { os: 0, t: 0.42, l: 0.033, e: 0.066 }, { os: 0, t: 0.75, l: 0.027, e: 0.046 }, { os: 0, t: 1, l: 0.022, e: 0.034 }, { os: 1, t: 0.2, l: 0.02, e: 0.028 }, { os: 1, t: 0.6, l: 0.015, e: 0.018 }, { os: 1, t: 1, l: 0.016, e: 0.019 }, { os: 2, t: 0.3, l: 0.012, e: 0.013 }, { os: 2, t: 0.85, l: 0.014, e: 0.016 },
  ], coupes: [[0.026, 0.028, -0.018, 0.018, 0.015], [0.042, 0.006, -0.018, 0.0, 0.017]] },
  ar: { attache: [-0.29, 0.67, 0.058], os: [0.23, 0.26], canon: [-0.065, 0.24, 0.03], genou: 1, st: [
    { os: 0, t: 0.34, l: 0.046, e: 0.112 }, { os: 0, t: 0.68, l: 0.038, e: 0.08 }, { os: 0, t: 1, l: 0.028, e: 0.048 }, { os: 1, t: 0.25, l: 0.022, e: 0.037 }, { os: 1, t: 0.65, l: 0.015, e: 0.021 }, { os: 1, t: 1, l: 0.016, e: 0.022, d: -0.004 }, { os: 2, t: 0.25, l: 0.013, e: 0.016 }, { os: 2, t: 0.85, l: 0.014, e: 0.016 },
  ], coupes: [[0.026, 0.028, -0.018, 0.018, 0.015], [0.042, 0.006, -0.018, 0.0, 0.017]] },
};
export const FOULEES = { lion: { marche: LION4.marche, course: LION4.course }, gazelle: { marche: GAZ4.marche, course: GAZ4.course } };
const DE = { lion: LION4, gazelle: GAZ4 };

/** À l'arrêt : le souffle, la queue, la tête et les oreilles bougent chacun à leur rythme. */
export function repos4(qui: 'lion' | 'gazelle', t: number, sol: Sol = PLAT): Pose4 {
  const { av, ar, taille } = DE[qui];
  const p = reposer(av, ar, taille);
  p.pieds = p.pieds.map(([x, y, z]) => [x, y + sol(x, z), z]) as Pose4['pieds'];
  p.y = (p.pieds.reduce((s, q) => s + q[1], 0) / 4) + 0.004 * souffle(t * 0.5, 2);
  p.souffle = Math.sin(t * 1.7);
  p.onde = 0.02 * taille * souffle(t * 0.4, 5);
  p.tete = [0, 0.02 * souffle(t * 0.6, 1), 0.5 * Math.tanh(1.8 * souffle(t * 0.3, 7)), 0.12 * souffle(t * 0.45, 3)];
  p.oreilles = [Math.max(0, Math.sin(t * 9)) * (souffle(t * 0.6, 4) > 0.45 ? 1 : 0), Math.max(0, Math.sin(t * 9 + 1)) * (souffle(t * 0.7, 8) > 0.45 ? 1 : 0)];
  p.queue = [0, 1, 2, 3, 4, 5].map((i) => 0.55 * souffle(t * 1.1 - i * 0.42, 6) * (0.3 + i * 0.2));
  p.yeux = (t * 0.23) % 1 > 0.97 ? 0.05 : 1;
  p.vent = t;
  return p;
}

/** Couché, les pattes repliées sous lui (1), ou tapi, prêt à ramper (0,5) : le corps descend, la tête reste. */
export function baisser(p: Pose4, k: number): Pose4 {
  p.y -= 0.5 * k;
  p.pieds = p.pieds.map(([x, y, z], g) => [x + (k > 0.7 ? (g % 2 ? 0.55 : 0.64) : 0.13) * k, y + 0.03 * (k > 0.7 ? 1 : 0), z * (1 + 0.5 * k)]) as Pose4['pieds'];
  p.queueH -= 0.1 * k;
  return p;
}

/** Marche : les pattes se posent l'une après l'autre. Course : un galop, le dos s'arque et se détend, avec un temps de vol. */
export function allure4(qui: 'lion' | 'gazelle', cycle: number, v: 0 | 1, t: number, sol: Sol = PLAT, foulee?: number): Pose4 {
  const d = DE[qui];
  const p = reposer(d.av, d.ar, 0);
  const P = Math.PI * 2;
  const T = d.taille;
  const [L0, A0] = v ? [d.course, 0.26] : [d.marche, 0.64];
  // Plus il va vite, plus sa foulée est longue ; la patte, elle, balaie toujours la même longueur de sol : elle s'y pose moins longtemps.
  const L = foulee ?? L0;
  const A = Math.min(0.7, (L0 * A0) / L);
  const phases = v ? [0, 0.5, 0.1, 0.61] : [0, 0.25, 0.5, 0.75];
  [0, 1, 2, 3].forEach((g) => {
    const av = g % 2 === 1;
    const x0 = (av ? d.av : d.ar).attache[0] + (av ? 0.02 : -0.03) * T;
    const z = (av ? d.av : d.ar).attache[2] * (g < 2 ? 1 : -1) * (v ? 0.8 : 0.82);
    const f = pied(cycle, phases[g], L, A);
    const X = x0 + f.x;
    const y = sol(X, z);
    if (f.sol) {
      // Le talon se lève en fin d'appui ; le canon pivote autour des doigts.
      p.angles[g] = (v ? 0.35 : 0.16) * (1 - 2 * f.f) * (av ? 1 : 0.6) - (av ? 0 : 0.42 * doux((f.f - 0.55) / 0.45));
      p.pieds[g] = [X, y, z];
      p.charge[g] = Math.sin(Math.PI * f.f) ** 0.5 + 0.001;
    } else {
      const s = Math.sin(Math.PI * f.f);
      p.pieds[g] = [X, y + s ** 1.15 * (v ? (av ? 0.28 : 0.12) : av ? 0.13 : 0.1) * T, z];
      // En l'air, le poignet se casse vers l'arrière puis se déplie avant de toucher.
      p.angles[g] = av ? -Math.sin(Math.PI * Math.min(1, f.f * 1.25)) * (v ? 1.5 : 1.0) + 0.16 * f.f : -0.42 * (1 - f.f) - 0.35 * s + 0.1 * f.f;
      p.charge[g] = 0;
    }
  });
  if (v) {
    const m = P * (cycle - 0.03);
    p.arc = 0.32 * Math.cos(m);
    p.y = (0.045 * Math.sin(m * 1 + 0.9) - 0.03 + 0.02 * Math.cos(2 * m)) * T;
    p.tangage = -0.09 * Math.sin(m);
    p.tete = [0.07 * T, (0.03 * Math.sin(m + 2.6) - 0.05) * T, 0, -0.02 + 0.09 * Math.sin(m)];
    p.queue = [0, 1, 2, 3, 4, 5].map((i) => 0.2 * Math.sin(m - i * 0.5));
    p.queueH = 0.8 + 0.25 * Math.sin(m - 0.8);
    p.souffle = Math.sin(m);
  } else {
    p.y = (0.011 * Math.cos(P * 2 * (cycle - 0.08)) - 0.012) * T + sol(0, 0);
    p.tangage = 0.012 * Math.sin(P * 2 * cycle);
    p.onde = 0.03 * T * Math.sin(P * (cycle - 0.1));
    p.tete = [0.012 * Math.sin(P * 2 * cycle) * T, (0.028 * Math.sin(P * 2 * cycle + 0.6) - 0.02) * T, -0.05 * Math.sin(P * cycle) + 0.18 * souffle(t * 0.35, 7), 0.04 * Math.sin(P * 2 * cycle + 1.4)];
    p.queue = [0, 1, 2, 3, 4, 5].map((i) => (0.12 + 0.11 * i) * Math.sin(P * cycle - i * 0.55));
    p.souffle = Math.sin(P * cycle);
  }
  p.vent = t + cycle * 2;
  return p;
}
/** Le lion s'assure sur ses pattes, inspire, puis rugit. */
export function rugir(t: number): Pose4 {
  const p = repos4('lion', t);
  const f = (t % 6) / 6;
  const ins = lisse(f, 0.05, 0.25) * (1 - lisse(f, 0.25, 0.36));
  const k = lisse(f, 0.26, 0.36) * (1 - lisse(f, 0.68, 0.82));
  const tr = Math.sin(t * 38) * 0.05 * k;
  p.souffle += ins * 4 - k * 2.4;
  p.tete = [0.05 * k - 0.03 * ins, 0.05 * ins - 0.1 * k, p.tete[2] * (1 - k), 0.12 * ins + 0.16 * k + tr * 0.3];
  p.gueule = 0.62 * k + tr;
  p.tangage -= 0.03 * k;
  p.yeux = p.yeux * (1 - 0.55 * k);
  p.oreilles = [k * 1.4, k * 1.4];
  p.queue = p.queue.map((q, i) => q * (1 - k) + k * 0.4 * Math.sin(t * 5 - i));
  p.vent += k * Math.sin(t * 30) * 0.5;
  return p;
}

/** Repère de la tête : elle pivote autour du haut du cou. */
function chef(o: P3, [avance, monte, lacet, leve]: Pose4['tete'], pivot: P3): (v: P3) => P3 {
  const a: P3 = [Math.cos(lacet) * Math.cos(leve), Math.sin(leve), -Math.sin(lacet) * Math.cos(leve)];
  const c: P3 = [Math.sin(lacet), 0, Math.cos(lacet)];
  const h = croix(c, a);
  return ([x, y, z]) => plus(plus(plus(plus(o, [avance, monte, 0]), a, x - pivot[0]), h, y - pivot[1]), c, z);
}
const coupe = (x: number, haut: number, bas: number, large: number, profil = DIX): P3[] => {
  const [m, h] = [(haut + bas) / 2, (haut - bas) / 2];
  const d = profil.map(([z, y]): P3 => [x, m + y * h, z * large]);
  return [...d, ...d.slice(1, -1).reverse().map(([a, b, c]): P3 => [a, b, -c])];
};
function queue(p: Pliage, depart: number[], o: P3, long: number, r0: number, q: Pose4, chute: number[], c: number): P3 {
  // Chaque vertèbre suit la précédente avec un peu de retard : le mouvement court le long de la queue.
  const n = chute.length;
  const pts: P3[] = [o];
  let v = o;
  chute.forEach((an, i) => { const b = an + q.queueH * (1 - i * 0.08); const w = q.queue[i]; v = plus(v, [-Math.cos(b) * Math.cos(w), Math.sin(b), Math.sin(w) * Math.cos(b)], long / n); pts.push(v); });
  let av = depart;
  pts.slice(1).forEach((x, i) => {
    const axe = moins(pts[Math.min(i + 2, n)], pts[i]);
    const r = r0 * (1 - (0.6 * (i + 1)) / n);
    const l = boucle(p, anneau(x, axe.map((k) => -k) as P3, r, r * 1.15, 5));
    coudre(p, av, l, () => c, i);
    p.os.push([pts[i], x]);
    av = l;
  });
  fermer(p, av, c);
  return pts[n];
}

/** `criniere` : le mâle adulte. Sans elle, la lionne et les jeunes. */
export function lion(q: Pose4, criniere = true): Pliage {
  const p = new Pliage();
  const [F, S, V] = [0xc99a5b, 0xbd8c4d, 0xe0c08c];
  const poil = (c: number, n: number): Teinte => ({ c, m: 'poil', n });
  const e = { av: 5, ar: 1, av4: LION4.av, ar4: LION4.ar, long: 1, mou: 0.16, rangs: [
    [-0.76, 0.99, 0.82, 0.055], [-0.7, 1.045, 0.72, 0.135], [-0.53, 1.075, 0.7, 0.172], [-0.36, 1.06, 0.685, 0.17], [-0.05, 1.015, 0.635, 0.168],
    [0.25, 1.05, 0.6, 0.185], [0.41, 1.1, 0.6, 0.182], [0.56, 1.13, 0.68, 0.155], [0.7, 1.19, 0.84, 0.118],
  ] as [number, number, number, number][] };
  const { rangs, tr } = corps(p, q, e, (i, k) => (k === 4 || k === 5 ? V : k === 0 || k === 9 ? poil(F, 3) : poil(i % 2 ? S : F, 3)), (av, j, k) => (j >= 10 ? (j > 11 ? V : F) : j < 2 ? poil(k % 3 ? F : S, 2) : k >= 5 && !av ? S : F));

  const T = chef(tr([0.78, 1.15, 0]), q.tete, [0.78, 1.15, 0]);
  const HAUT: [number, number][] = [[0, 1], [0.52, 0.86], [0.96, 0.28], [0.95, -0.4], [0.55, -0.95], [0, -1]];
  const tete = [coupe(0.82, 1.32, 1.0, 0.118), coupe(0.93, 1.35, 1.0, 0.128, HAUT), coupe(1.005, 1.315, 1.025, 0.112, HAUT), coupe(1.055, 1.25, 1.04, 0.088, HAUT), coupe(1.125, 1.222, 1.045, 0.08, HAUT), coupe(1.178, 1.196, 1.062, 0.06, HAUT)].map((r) => boucle(p, r.map(T)));
  coudre(p, rangs[rangs.length - 1], tete[0], () => F, 1);
  for (let i = 0; i < 5; i++) coudre(p, tete[i], tete[i + 1], (k) => (i > 1 && k > 1 && k < 8 ? (i === 2 ? 0xd9b680 : 0xead2a6) : k === 0 || k === 9 ? nuance(F, 1.04) : F), i);
  fermer(p, tete[5], 0xead2a6);
  // Le nez, les moustaches, les yeux d'ambre.
  p.pan([[1.172, 1.203, 0], [1.186, 1.176, 0.04], [1.189, 1.134, 0], [1.186, 1.176, -0.04]].map((v) => T(v as P3)), ENCRE);
  p.pan([[1.189, 1.136, 0.003], [1.189, 1.136, -0.003], [1.185, 1.085, 0]].map((v) => T(v as P3)), ENCRE);
  for (const k of [1, 8]) {
    losange(p, tete[2], tete[3], k, 0.3, 0.5, 0.34 * q.yeux + 0.02, 0.3, -0.003, ENCRE);
    losange(p, tete[2], tete[3], k, 0.32, 0.5, 0.24 * q.yeux, 0.21, -0.005, 0xe0a030);
  }
  // La mâchoire s'ouvre autour de l'angle de la joue.
  const J = (v: P3): P3 => { const [x, y] = [v[0] - 0.95, v[1] - 1.05]; const [c, s] = [Math.cos(q.gueule), Math.sin(q.gueule)]; return T([0.95 + x * c + y * s, 1.05 - x * s + y * c, v[2]]); };
  const ma = [coupe(0.93, 1.1, 0.985, 0.09), coupe(1.04, 1.075, 0.98, 0.07), coupe(1.11, 1.078, 0.99, 0.062), coupe(1.155, 1.08, 1.015, 0.042)].map((r) => boucle(p, r.map(J)));
  for (let i = 0; i < 3; i++) coudre(p, ma[i], ma[i + 1], (k) => (k === 0 || k === 9 ? 0x7d3b34 : V), i);
  fermer(p, ma[3], V);
  for (const z of [1, -1]) p.tendre([[J([1.138, 1.07, 0.028 * z]), J([1.12, 1.07, 0.04 * z]), J([1.118, 1.07, 0.024 * z])], [J([1.134, 1.075 + 0.045 * Math.min(1, Math.max(0, q.gueule * 4)), 0.03 * z])]], 0xf1e9d6);
  [1, -1].forEach((z, i) => {
    const b = q.oreilles[i] * 0.05;
    const O = (x: number, y: number, w: number) => T([x, y, w * z]);
    p.tendre([[O(0.86, 1.325, 0.045), O(0.835, 1.27, 0.1), O(0.88, 1.275, 0.112), O(0.905, 1.325, 0.075)], [O(0.85 - b, 1.4, 0.075), O(0.828 - b, 1.365, 0.128), O(0.868 - b, 1.36, 0.136), O(0.89 - b, 1.395, 0.105)], [O(0.858 - b * 1.6, 1.422, 0.112)]], (_, k) => (k === 2 || k === 3 ? 0x7c5834 : S));
  });
  if (criniere) {
  // La crinière : trois collerettes plissées. Celle du visage suit la tête, celle des épaules suit le corps.
  const n = 26;
  const v = (i: number, a: number): P3 => [a * Math.sin(q.vent * 2.1 + i * 0.8), a * 0.7 * Math.sin(q.vent * 1.7 + i * 1.3), a * 0.5 * Math.sin(q.vent * 1.3 + i)];
  const milieu = (x: P3, k: number): P3 => entre(tr(x), T(x), k);
  const C = [
    anneau([0.945, 1.165, 0], [1, 0.12, 0], 0.142, 0.182, n, 0.9).map(T),
    anneau([0.87, 1.15, 0], [1, 0.12, 0], 0.27, 0.3, n, 0.78).map((x, i) => plus(T(x), v(i, 0.006))),
    anneau([0.74, 1.09, 0], [1, 0.25, 0], 0.31, 0.37, n, 0.8).map((x, i) => plus(milieu(x, 0.5), v(i + 2, 0.01))),
    anneau([0.55, 0.98, 0], [1, 0.42, 0], 0.27, 0.36, n, 0.78).map((x, i) => plus(milieu(x, 0.15), v(i + 4, 0.008))),
    anneau([0.36, 0.95, 0], [1, 0.35, 0], 0.175, 0.2, n, 0.96).map(tr),
  ].map((r) => boucle(p, r));
  const brun = [0x9a673a, 0x7a4c2b, 0x633c22, 0x563320];
  for (let i = 0; i < 4; i++) coudre(p, C[i], C[i + 1], (k) => ({ c: nuance(brun[i], k % 2 ? 0.9 : 1.08), m: 'poil', n: 1 }), i);
  }

  const f = queue(p, rangs[0], tr([-0.755, 0.93, 0]), 0.82, 0.05, q, [-0.75, -1.05, -1.2, -1.0, -0.5, 0.0], F);
  const g = Math.sin(q.queue[5] ?? 0);
  p.tendre([[plus(f, [0.05, 0.005, 0])], anneau(plus(f, [-0.03, 0.0, g * 0.03]), [1, 0, -g], 0.044, 0.05, 6, 0.8), [plus(f, [-0.19, -0.02, g * 0.14])]], (_, k) => nuance(0x4a3020, k % 2 ? 1.15 : 0.95));
  os(p, tr, [[-0.72, 0.94, 0], [-0.5, 0.98, 0], [-0.1, 0.95, 0], [0.3, 0.98, 0], [0.62, 1.05, 0]], T, [[0.8, 1.17, 0], [0.98, 1.2, 0], [1.18, 1.13, 0]]);
  // Les organes sont rangés dans les mesures d'une gazelle : ici, le même plan, à la taille d'un lion.
  p.place = {
    tronc: ([x, y, z]) => tr([0.06 + x * 1.55, 0.67 + (y - 0.53) * 1.5, z * 1.55]),
    tete: ([x, y, z]) => T([0.93 + x * 1.35, 1.2 + y * 1.5, z * 1.7]),
    cou: [entre(tr([0.6, 1.0, 0]), T([0.8, 1.12, 0]), 0.2), entre(tr([0.65, 1.02, 0]), T([0.84, 1.15, 0]), 0.6), T([0.88, 1.17, 0])],
  };
  p.centre = tr([0.06, 0.84, 0]);
  p.masse = criniere ? 190 : 126;
  return p;
}
function os(p: Pliage, tr: (v: P3) => P3, dos: P3[], T: (v: P3) => P3, tete: P3[]): void {
  const l = [...dos.map(tr), ...tete.map(T)];
  for (let i = 1; i < l.length; i++) p.os.push([l[i - 1], l[i]]);
}

/** `cou` : 0 au sol (elle boit ou broute), 1 dressé. */
export function gazelle(q: Pose4, cou: number, cornes = true): Pliage {
  const p = new Pliage();
  const [F, S, N, B] = [0xc48a52, 0xb5793f, 0x3a261a, 0xf2e9d8];
  const e = { av: 5, ar: 1, av4: GAZ4.av, ar4: GAZ4.ar, long: 0.6, mou: 0.12, rangs: [
    [-0.425, 0.765, 0.64, 0.032], [-0.385, 0.79, 0.585, 0.078], [-0.28, 0.812, 0.55, 0.1], [-0.17, 0.805, 0.54, 0.105], [0.0, 0.782, 0.528, 0.108],
    [0.14, 0.785, 0.518, 0.11], [0.24, 0.8, 0.52, 0.106], [0.33, 0.805, 0.575, 0.082],
  ] as [number, number, number, number][] };
  const robe = (i: number, k0: number): number | Teinte => { const k = k0 < 5 ? k0 : 9 - k0; return i === 0 ? B : k === 0 ? { c: F, m: 'poil', n: 1 } : k === 1 ? F : k === 2 ? S : k === 3 ? (i > 1 && i < 6 ? N : F) : B; };
  const { rangs, tr } = corps(p, q, e, robe, (av, j, k) => (j >= 10 ? N : j < 3 ? (k > 4 && k < 8 ? B : av ? F : j ? F : S) : F));
  // Le cou : une courbe brisée du garrot à la nuque.
  const an = -0.62 + cou * 1.75;
  const o = tr([0.33, 0.7, 0]);
  const d1: P3 = [Math.cos(an * 0.75), Math.sin(an * 0.75), 0];
  const lac = q.tete[2];
  const d2 = unite([Math.cos(an * 1.08), Math.sin(an * 1.08), -Math.sin(lac) * 0.35] as P3);
  const [c1, c2, c3] = [plus(o, d1, 0.1), plus(plus(o, d1, 0.12), d2, 0.1), plus(plus(o, d1, 0.12), d2, 0.225)];
  const A = (c: P3, t: P3, haut: number, large: number) => { const z: P3 = [0, 0, 1]; const h = unite(croix(z, t)); const pr = [...DIX, ...DIX.slice(1, -1).reverse().map(([a, b]): [number, number] => [-a, b])]; return boucle(p, pr.map(([a, b]) => plus(plus(c, h, b * haut), z, a * large))); };
  const cR = [rangs[rangs.length - 1], A(c1, unite(plus(d1, d2)), 0.082, 0.06), A(c2, d2, 0.058, 0.045), A(c3, d2, 0.047, 0.037)];
  for (let i = 0; i < 3; i++) coudre(p, cR[i], cR[i + 1], (k) => (k > 2 && k < 7 ? B : F), i + 1);
  const T0 = chef(plus(c3, d2, 0.035), [0, 0, lac, -1.15 + cou * 1.0 + q.tete[3]], [0, 0, 0]);
  const tete = [coupe(-0.035, 0.036, -0.05, 0.036), coupe(0.02, 0.055, -0.055, 0.047), coupe(0.07, 0.044, -0.05, 0.042), coupe(0.125, 0.022, -0.045, 0.029), coupe(0.185, 0.012, -0.034, 0.022), coupe(0.215, 0.004, -0.026, 0.014)].map((r) => boucle(p, r.map(T0)));
  coudre(p, cR[3], tete[0], (k) => (k > 2 && k < 7 ? B : F));
  for (let i = 0; i < 5; i++) coudre(p, tete[i], tete[i + 1], (k) => (k > 2 && k < 7 ? B : k === 2 || k === 7 ? (i > 0 ? 0x6b4527 : S) : k === 0 || k === 9 ? nuance(F, 0.92) : F), i);
  fermer(p, tete[5], N);
  for (const k of [1, 8]) losange(p, tete[1], tete[2], k, 0.45, 0.6, 0.3 * q.yeux + 0.02, 0.36, -0.002, ENCRE);
  [1, -1].forEach((z, i) => {
    const b = q.oreilles[i];
    const O = (x: number, y: number, w: number) => T0([x, y, w * z]);
    p.tendre([[O(-0.01, 0.045, 0.024), O(-0.02, 0.018, 0.043), O(0.008, 0.03, 0.043)], [O(-0.055, 0.085 - b * 0.03, 0.062), O(-0.075, 0.05 - b * 0.03, 0.088), O(-0.04, 0.062 - b * 0.03, 0.088)], [O(-0.115, 0.1 - b * 0.06, 0.115 + b * 0.02)]], (_, k) => (k === 1 ? B : S));
    if (cornes) {
      const c = [O(0.02, 0.045, 0.02), O(-0.004, 0.105, 0.036), O(-0.038, 0.17, 0.052), O(-0.075, 0.23, 0.058), O(-0.08, 0.285, 0.05), O(-0.06, 0.335, 0.04)];
      p.tendre(c.map((x, j) => (j === 5 ? [x] : anneau(x, moins(c[Math.min(5, j + 1)], c[Math.max(0, j - 1)]), 0.0145 - j * 0.0021, 0.0165 - j * 0.0023, 5))), (j, k) => nuance(N, (j + k) % 2 ? 1.25 : 0.9));
    }
  });
  queue(p, rangs[0], tr([-0.42, 0.71, 0]), 0.17, 0.022, q, [-1.1, -1.3, -1.35], N);
  os(p, tr, [[-0.4, 0.73, 0], [-0.25, 0.75, 0], [0, 0.72, 0], [0.25, 0.73, 0]], (x) => x, [c1, c2, c3, T0([0.03, 0, 0]), T0([0.19, -0.01, 0])]);
  p.place = { tronc: tr, tete: T0, cou: [c1, c2, c3] };
  p.centre = tr([0, 0.66, 0]);
  p.masse = 20;
  return p;
}
