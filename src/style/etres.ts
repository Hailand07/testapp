import { anneau, articulation, entre, Pliage, plus, type P3, type Teinte } from './pliage';

/** Les êtres pliés. Avant : +x ; haut : +y ; côtés : z. Chaque corps est recalculé à partir de ses articulations. */
const ENCRE = 0x1d1a18;

/** Section d'un tronc : de l'échine au ventre, en miroir. */
function coupe(x: number, haut: number, bas: number, large: number, profil: [number, number][]): P3[] {
  const [m, h] = [(haut + bas) / 2, (haut - bas) / 2];
  const d = profil.map(([z, y]): P3 => [x, m + y * h, z * large]);
  return [...d, ...d.slice(1, -1).reverse().map(([a, b, c]): P3 => [a, b, -c])];
}
const SIX: [number, number][] = [[0, 1], [0.92, 0.38], [0.8, -0.55], [0, -1]];
const HUIT: [number, number][] = [[0, 1], [0.95, 0.3], [1, -0.22], [0.9, -0.5], [0, -1]];

export interface Allure4 { cycle: number; foulee: number; leve: number; }
/** Où est chaque pied : au sol il ne glisse pas, en l'air il avance. Ordre : arrière gauche, avant gauche, arrière droit, avant droit. */
const POSE = 0.66;
export function pied(cycle: number, rang: number, foulee: number): { x: number; leve: number; sol: boolean } {
  const f = (((cycle - rang * 0.25) % 1) + 1) % 1;
  if (f < POSE) return { x: foulee * (POSE / 2 - f), leve: 0, sol: true };
  const q = (f - POSE) / (1 - POSE);
  const e = q * q * (3 - 2 * q);
  return { x: foulee * POSE * (e - 0.5), leve: Math.sin(Math.PI * q), sol: false };
}
type Sol = (x: number, z: number) => number;
const plat: Sol = () => 0;

export function lion(a: Allure4 = { cycle: 0.1, foulee: 1.0, leve: 0.1 }, sol: Sol = plat, t = 0): Pliage {
  const p = new Pliage();
  const [F, S, V] = [0xc99a5b, 0xb98848, 0xe0c08c];
  const b = Math.sin(a.cycle * Math.PI * 4) * 0.012 * Math.min(1, a.foulee);
  const pelage = (c: number, n = 3): Teinte => ({ c, m: 'poil', n });
  p.tendre([
    [[-0.79, 0.93 + b, 0]],
    coupe(-0.68, 1.04 + b, 0.72 + b, 0.15, SIX), coupe(-0.42, 1.07 + b, 0.7 + b, 0.19, SIX), coupe(-0.08, 1.0 + b, 0.63 + b, 0.17, SIX),
    coupe(0.26, 1.07 - b, 0.58 - b, 0.205, SIX), coupe(0.5, 1.13 - b, 0.64 - b, 0.18, SIX), coupe(0.76, 1.2 - b, 0.86 - b, 0.11, SIX),
  ], (_, k) => (k === 2 || k === 3 ? V : k === 0 || k === 5 ? pelage(F, 5) : pelage(S, 5)));
  // La tête : un front, deux joues, un museau taillé.
  const h = Math.sin(a.cycle * Math.PI * 4 + 0.8) * 0.018;
  const T = (q: P3): P3 => [q[0], q[1] + h, q[2]];
  p.tendre([
    coupe(0.8, 1.31, 1.03, 0.115, SIX).map(T), coupe(0.95, 1.345, 1.0, 0.125, SIX).map(T), coupe(1.07, 1.235, 0.99, 0.072, SIX).map(T), coupe(1.22, 1.17, 1.02, 0.05, SIX).map(T),
  ], (i, k) => (k === 2 || k === 3 ? 0xead2a6 : i === 2 && (k === 1 || k === 4) ? 0xead2a6 : F));
  p.pan([[1.225, 1.178, 0], [1.232, 1.14, 0.034], [1.236, 1.105, 0], [1.232, 1.14, -0.034]].map((q) => T(q as P3)), ENCRE);
  for (const s of [1, -1]) {
    p.pan([[1.0, 1.242, 0.106 * s], [1.022, 1.228, 0.09 * s], [1.0, 1.215, 0.107 * s], [0.982, 1.229, 0.119 * s]].map((q) => T(q as P3)), ENCRE);
    p.tendre([[[0.84, 1.29, 0.07 * s], [0.84, 1.24, 0.135 * s], [0.9, 1.29, 0.1 * s]].map((q) => T(q as P3)), [T([0.835, 1.41, 0.15 * s])]], S);
  }
  // La crinière : une collerette pliée en accordéon.
  const n = 22;
  const vent = (i: number) => 0.012 * Math.sin(t * 2.2 + i * 0.9);
  p.tendre([
    anneau(T([0.93, 1.165, 0]), [1, 0.1, 0], 0.15, 0.185, n, 0.86), anneau([0.8, 1.13, 0], [1, 0.15, 0], 0.33, 0.35, n, 0.72).map((q, i) => plus(q, [vent(i), vent(i + 3), 0])),
    anneau([0.58, 1.02, 0], [1, 0.35, 0], 0.31, 0.38, n, 0.76).map((q, i) => plus(q, [vent(i + 1), 0, 0])), anneau([0.34, 0.98, 0], [1, 0.3, 0], 0.18, 0.2, n, 0.9),
  ], (i, k) => [0x8a5a31, 0x6d4326, 0x59361f][(i + (k % 2)) % 3], [false, false]);
  // La queue balance ; elle finit par un losange sombre.
  const w = Math.sin(t * 1.6) * 0.1;
  const queue: P3[] = [[-0.76, 0.96, 0], [-0.96, 0.8, w * 0.3], [-1.1, 0.55, w * 0.7], [-1.3, 0.44, w * 1.2]];
  p.membre(queue, [[0.035, 0.045], [0.026, 0.03], [0.02, 0.024], [0.018, 0.02]], F);
  const bout = queue[3];
  p.tendre([[bout], anneau(plus(bout, [-0.08, -0.01, 0]), [1, 0, 0], 0.045, 0.055, 4), [plus(bout, [-0.24, 0.0, w * 0.3])]], 0x4a3020);

  [[1, 0], [1, 1], [-1, 2], [-1, 3]].forEach(([s, rang]) => {
    const av = rang % 2 === 1;
    const f = pied(a.cycle, rang, a.foulee);
    const z = 0.13 * s;
    const X = (av ? 0.42 : -0.58) + f.x;
    const y = sol(X, z) + f.leve * a.leve;
    const pli = f.leve * 0.09;
    if (av) {
      const [ep, po] = [[0.4, 0.9 - b, z * 0.9], [X - 0.03 - pli, y + 0.17, z]] as P3[];
      const co = articulation(ep, po, 0.37, 0.4, -1);
      p.membre([ep, co, po, [X, y + 0.05, z]], [[0.06, 0.16], [0.062, 0.085], [0.045, 0.05], [0.05, 0.055]], (i, k) => (i === 0 ? pelage(k % 2 ? S : F, 2) : F));
    } else {
      const [ha, ja] = [[-0.54, 0.92 + b, z * 0.9], [X - 0.12 - pli * 0.7, y + 0.28 + pli * 0.3, z]] as P3[];
      const ge = articulation(ha, ja, 0.37, 0.37, 1);
      p.membre([ha, ge, ja, [X, y + 0.05, z]], [[0.07, 0.2], [0.065, 0.1], [0.036, 0.045], [0.045, 0.05]], (i, k) => (i === 0 ? pelage(k % 2 ? S : F, 3) : F));
    }
    patte(p, [X, y, z], 0.056, 0.14, 0.075, V);
    if (f.sol) p.appuis.push([X + 0.03, y, z]);
  });
  p.centre = [0.08, 0.86, 0];
  p.masse = 190;
  return p;
}

/** Un pied : un coin de papier posé à plat. */
function patte(p: Pliage, [x, y, z]: P3, large: number, long: number, haut: number, c: number, sens: P3 = [1, 0, 0]): void {
  const q = (a: number, h: number, l: number): P3 => [x + sens[0] * a - sens[2] * l, y + h, z + sens[2] * a + sens[0] * l];
  p.tendre([[q(-long * 0.35, 0, large * 0.8), q(-long * 0.35, 0, -large * 0.8), q(-long * 0.2, haut, 0)], [q(long * 0.55, 0, large), q(long * 0.55, 0, -large), q(long * 0.3, haut * 0.85, 0)], [q(long * 0.82, 0, large * 0.62), q(long * 0.82, 0, -large * 0.62), q(long * 0.76, haut * 0.32, 0)]], c);
}

export interface PoseGazelle { tete: number; cornes: boolean; allure: Allure4 }
/** `tete` : 0 au sol (elle boit ou broute), 1 dressée. */
export function gazelle({ tete, cornes, allure: a }: PoseGazelle, sol: Sol = plat, t = 0): Pliage {
  const p = new Pliage();
  const [F, S, N, B] = [0xc48a52, 0xb07640, 0x3a261a, 0xf2e9d8];
  const b = Math.sin(a.cycle * Math.PI * 4) * 0.01 * Math.min(1, a.foulee * 2);
  const robe = (i: number, k: number): number | Teinte => { const c = k < 4 ? k : 7 - k; return i === 0 ? B : c === 0 ? { c: F, m: 'poil', n: 2 } : c === 1 ? S : c === 2 && i < 5 ? N : B; };
  p.tendre([
    [[-0.44, 0.71 + b, 0]], coupe(-0.37, 0.79 + b, 0.58 + b, 0.085, HUIT), coupe(-0.2, 0.81 + b, 0.54 + b, 0.115, HUIT), coupe(0.02, 0.775 + b, 0.53 + b, 0.11, HUIT),
    coupe(0.22, 0.8 - b, 0.52 - b, 0.115, HUIT), coupe(0.35, 0.8 - b, 0.6 - b, 0.075, HUIT),
  ], robe);
  // Le cou et la tête tournent autour de l'épaule.
  const an = -0.75 + tete * 1.95;
  const base: P3 = [0.3, 0.71 - b, 0];
  const nuque: P3 = [base[0] + Math.cos(an) * 0.36, base[1] + Math.sin(an) * 0.36, 0];
  p.membre([base, entre(base, nuque, 0.55), nuque], [[0.066, 0.095], [0.045, 0.06], [0.038, 0.048]], (_, k) => (k === 0 || k === 3 ? B : F), 4);
  const at = -1.25 + tete * 0.9;
  const av: P3 = [Math.cos(at), Math.sin(at), 0];
  const ha: P3 = [-av[1], av[0], 0];
  const Q = (x: number, y: number, z: number): P3 => plus(plus(plus(nuque, av, x), ha, y), [0, 0, 1], z);
  const S4 = (x: number, h: number, l: number, d: number): P3[] => [Q(x, h, 0), Q(x, 0, d), Q(x, -l, 0), Q(x, 0, -d)];
  p.tendre([[Q(-0.05, 0.02, 0)], S4(0.02, 0.055, 0.055, 0.05), S4(0.11, 0.028, 0.045, 0.034), S4(0.205, 0.012, 0.026, 0.019)], (i, k) => (i === 2 && (k === 1 || k === 2) ? B : k === 1 || k === 2 ? S : F));
  p.os.push([nuque, Q(0.2, 0, 0)]);
  p.pan([Q(0.21, 0.014, 0), Q(0.212, 0, 0.018), Q(0.212, -0.014, 0), Q(0.212, 0, -0.018)], N);
  const o = 0.02 * Math.sin(t * 3.1) * Math.max(0, Math.sin(t * 0.7));
  for (const s of [1, -1]) {
    p.pan([Q(0.045, 0.026, 0.0365 * s), Q(0.062, 0.012, 0.0405 * s), Q(0.046, 0.002, 0.048 * s), Q(0.03, 0.013, 0.0455 * s)], ENCRE);
    p.tendre([[Q(-0.02, 0.03, 0.022 * s), Q(-0.02, 0.0, 0.045 * s), Q(0.01, 0.025, 0.04 * s)], [Q(-0.095 + o, 0.075, 0.115 * s)]], S);
    if (cornes) {
      const c = [Q(0.015, 0.045, 0.02 * s), Q(-0.025, 0.14, 0.045 * s), Q(-0.075, 0.225, 0.058 * s), Q(-0.055, 0.32, 0.04 * s)];
      p.membre(c, [[0.014, 0.016], [0.012, 0.014], [0.008, 0.01], [0.001, 0.001]], N, 4, false);
    }
  }
  p.pan([[-0.42, 0.75 + b, 0.02], [-0.42, 0.75 + b, -0.02], [-0.5, 0.6 + b, 0.03 * Math.sin(t * 5) * Math.max(0, Math.sin(t * 0.9 + 1))]], N);
  [[1, 0], [1, 1], [-1, 2], [-1, 3]].forEach(([s, rang]) => {
    const avant = rang % 2 === 1;
    const f = pied(a.cycle, rang, a.foulee);
    const z = 0.065 * s;
    const X = (avant ? 0.24 : -0.31) + f.x;
    const y = sol(X, z) + f.leve * a.leve;
    const pli = f.leve * 0.08;
    if (avant) {
      const [ep, po] = [[0.24, 0.66 - b, z], [X - 0.005 - pli, y + 0.2, z]] as P3[];
      p.membre([ep, articulation(ep, po, 0.225, 0.25, -1), po, [X, y + 0.02, z]], [[0.03, 0.075], [0.022, 0.034], [0.014, 0.018], [0.013, 0.016]], F);
    } else {
      const [h, j] = [[-0.29, 0.69 + b, z], [X - 0.07 - pli * 0.6, y + 0.27, z]] as P3[];
      p.membre([h, articulation(h, j, 0.24, 0.26, 1), j, [X, y + 0.02, z]], [[0.04, 0.12], [0.028, 0.05], [0.014, 0.02], [0.013, 0.016]], (i, k) => (i === 0 && (k === 1 || k === 2) ? S : F));
    }
    patte(p, [X, y, z], 0.017, 0.05, 0.035, N);
    if (f.sol) p.appuis.push([X, y, z]);
  });
  p.centre = [0.0, 0.67, 0];
  p.masse = 20;
  return p;
}

export interface Pose {
  bassin: P3; poitrine: P3; tete: P3;
  genoux: [P3, P3]; pieds: [P3, P3]; coudes: [P3, P3]; mains: [P3, P3];
}
export interface Allure {
  peau: number; cheveux: number; habit: number;
  coiffure: 'courte' | 'longue' | 'boule';
  barbe?: boolean; ourlet?: number; carrure?: number; masse: number;
}
export const DEBOUT: Pose = {
  bassin: [0, 0.93, 0], poitrine: [0.02, 1.26, 0], tete: [0.04, 1.58, 0],
  genoux: [[0.05, 0.5, 0.1], [0.02, 0.5, -0.1]], pieds: [[-0.02, 0, 0.12], [0.02, 0, -0.12]],
  coudes: [[0.02, 1.08, 0.27], [-0.03, 1.08, -0.27]], mains: [[0.2, 0.93, 0.27], [0.06, 0.84, -0.27]],
};
export const LANCE: Pose = { ...DEBOUT, coudes: [[0.12, 1.12, 0.29], [-0.03, 1.08, -0.27]], mains: [[0.31, 1.22, 0.29], [0.05, 0.84, -0.28]], genoux: [[0.14, 0.51, 0.1], [-0.03, 0.5, -0.1]], pieds: [[0.16, 0, 0.12], [-0.13, 0, -0.12]] };
export const ACCROUPI: Pose = {
  bassin: [-0.18, 0.34, 0], poitrine: [0.05, 0.67, 0], tete: [0.18, 0.98, 0],
  genoux: [[0.24, 0.5, 0.17], [0.2, 0.42, -0.17]], pieds: [[0.06, 0, 0.15], [0.02, 0, -0.15]],
  coudes: [[0.28, 0.6, 0.23], [0.24, 0.56, -0.23]], mains: [[0.5, 0.56, 0.12], [0.5, 0.5, -0.1]],
};
export const ASSIS: Pose = {
  bassin: [-0.05, 0.13, 0], poitrine: [-0.02, 0.48, 0], tete: [0.05, 0.8, 0],
  genoux: [[0.3, 0.27, 0.24], [0.3, 0.25, -0.24]], pieds: [[0.36, 0, -0.06], [0.42, 0, 0.08]],
  coudes: [[0.12, 0.33, 0.27], [0.12, 0.33, -0.27]], mains: [[0.33, 0.33, 0.19], [0.33, 0.33, -0.19]],
};

const nuance = (c: number, k: number): number => [16, 8, 0].reduce((s, d) => s | (Math.min(255, Math.round(((c >> d) & 255) * k)) << d), 0);

export function humain(p0: Pose, a: Allure, t = 0): Pliage {
  const p = new Pliage();
  const c = a.carrure ?? 1;
  const r = Math.sin(t * 1.5) * 0.006;
  const po = plus(p0.poitrine, [0, r, 0]);
  const [tx, ty] = [p0.tete[0], p0.tete[1] + r];
  const ba = p0.bassin;
  const epaule = (s: number): P3 => [po[0], po[1] + 0.09, 0.175 * c * s];
  const hanche = (s: number): P3 => [ba[0], ba[1] - 0.02, 0.085 * s];
  [1, -1].forEach((s, i) => {
    const pi = p0.pieds[i];
    p.membre([hanche(s), p0.genoux[i], entre(p0.genoux[i], pi, 0.35), plus(pi, [0, 0.06, 0])], [[0.078, 0.09], [0.05, 0.058], [0.047, 0.056], [0.03, 0.034]], a.peau, 6);
    patte(p, pi, 0.042, 0.2, 0.075, nuance(a.peau, 0.92));
    const [co, ma] = [p0.coudes[i], plus(p0.mains[i], [0, r, 0])];
    p.membre([epaule(s), co, ma], [[0.05 * c, 0.055 * c], [0.036, 0.04], [0.024, 0.028]], a.peau, 4);
    const d = plus(ma, co, -1);
    const l = Math.hypot(...d) || 1;
    // La main : une paume et des doigts joints, coupés net ; le pouce est un pli à part.
    p.tendre([anneau(ma, d, 0.022, 0.026, 4), anneau(plus(ma, d, 0.055 / l), d, 0.019, 0.04, 4), anneau(plus(ma, d, 0.125 / l), d, 0.01, 0.026, 4)], a.peau);
    p.tendre([[plus(ma, d, 0.02 / l), plus(plus(ma, d, 0.05 / l), [0, 0.03, 0]), plus(plus(ma, d, 0.04 / l), [0, 0.01, -0.018 * s])], [plus(plus(ma, d, 0.085 / l), [0, 0.052, -0.012 * s])]], a.peau);
  });
  // Le vêtement : une feuille serrée à la taille, dont le bas s'ouvre en plis.
  const axe = plus(po, ba, -1);
  const assis = ba[1] < 0.6;
  const n = 14;
  const H = a.habit;
  const teint = (i: number, k: number): number | Teinte => (i === 2 ? nuance(H, 0.55) : { c: nuance(H, k % 2 ? 0.9 : 1.03), m: 'poil', n: 1 });
  const bas: P3[][] = assis
    ? [anneau(ba, axe, 0.17, 0.15, n, 0.94), anneau(plus(ba, axe, -0.28), axe, 0.15, 0.14, n, 0.8)]
    : [anneau(plus(ba, [0, -0.02, 0]), axe, 0.165, 0.135, n, 0.94), anneau([ba[0] + 0.02, a.ourlet ?? 0.62, 0], [0, 1, 0], 0.235, 0.2, n, 0.74)];
  p.tendre([
    anneau(plus(po, axe, 0.42), axe, 0.1 * c, 0.06, n), anneau(plus(po, axe, 0.2), axe, 0.2 * c, 0.1, n), anneau(entre(ba, po, 0.42), axe, 0.142, 0.112, n), anneau(entre(ba, po, 0.3), axe, 0.144, 0.115, n), ...bas,
  ], teint, [true, assis]);
  if (assis) [1, -1].forEach((s, i) => p.membre([hanche(s), entre(hanche(s), p0.genoux[i], 0.72)], [[0.125, 0.12], [0.075, 0.085]], (_, k) => nuance(H, k % 2 ? 0.88 : 1), 6, false));
  p.membre([plus(po, [0, 0.12, 0]), [tx - 0.02, ty - 0.08, 0]], [[0.05, 0.055], [0.044, 0.046]], a.peau, 6);
  // La tête : huit pans, une arête pour le nez.
  const R = (y: number, f: number, b: number, w: number): P3[] => ([[f, 0], [f * 0.76, w * 0.68], [f * 0.1, w], [b * 0.75, w * 0.72], [b, 0], [b * 0.75, -w * 0.72], [f * 0.1, -w], [f * 0.76, -w * 0.68]] as [number, number][]).map(([x, z]) => [tx + x, ty + y, z]);
  p.tendre([[[tx + 0.05, ty - 0.13, 0]], R(-0.085, 0.082, -0.04, 0.05), R(-0.015, 0.09, -0.09, 0.078), R(0.045, 0.092, -0.1, 0.082), R(0.1, 0.05, -0.075, 0.055), [[tx - 0.01, ty + 0.125, 0]]], a.peau);
  p.tendre([[[tx + 0.09, ty + 0.03, 0], [tx + 0.084, ty - 0.046, 0.021], [tx + 0.084, ty - 0.046, -0.021]], [[tx + 0.122, ty - 0.034, 0]]], nuance(a.peau, 1.06));
  p.pan([[tx + 0.086, ty - 0.066, 0.02], [tx + 0.092, ty - 0.063, 0], [tx + 0.086, ty - 0.066, -0.02], [tx + 0.091, ty - 0.072, 0]], nuance(a.peau, 0.6));
  for (const s of [1, -1]) {
    p.pan([[0.081, 0.013, 0.027], [0.076, 0.021, 0.039], [0.07, 0.013, 0.052], [0.076, 0.006, 0.039]].map(([x, y, z]): P3 => [tx + x + 0.003, ty + y, z * s]), ENCRE);
  }
  const k = a.coiffure === 'boule' ? 1.42 : 1;
  const C = (i: number, j: number) => nuance(a.cheveux, (i + j) % 2 ? 1.25 : 0.95);
  const L = (y: number, f: number, b: number, w: number, z = 1): P3[] => R(y, f, b * k, w * k).map((q, i) => (i % 2 ? [tx + (q[0] - tx) * z, q[1], q[2] * z] : q));
  const dessous = a.coiffure === 'longue' ? [[[tx - 0.13, ty - 0.36, 0] as P3], L(-0.25, -0.05, -0.17, 0.085, 0.8), L(-0.11, -0.02, -0.14, 0.095, 0.88)] : [L(-0.065, -0.03, -0.1, 0.066)];
  p.tendre([...dessous, L(0.02, 0.012, -0.122, 0.092), L(0.066 * k ** 0.4, 0.08, -0.12, 0.092), L(0.118 * k, 0.05, -0.09, 0.062), [[tx - 0.015, ty + 0.14 * k, 0]]], C);
  if (a.barbe) p.tendre([L(-0.045, 0.086, 0.0, 0.07), L(-0.085, 0.1, 0.0, 0.055), [[tx + 0.065, ty - 0.2, 0]]], C, [false, false]);
  p.os.push([ba, po], [po, [tx, ty, 0]], [epaule(1), epaule(-1)], [hanche(1), hanche(-1)]);
  p.centre = [ba[0] * 0.6 + po[0] * 0.4, ba[1] * 0.75 + po[1] * 0.25, 0];
  p.appuis = ba[1] < 0.2 ? [[ba[0] - 0.05, 0, 0.08], [ba[0] - 0.05, 0, -0.08]] : p0.pieds.map((q) => plus(q, [0.04, 0, 0]));
  p.masse = a.masse;
  return p;
}

export function lance(): Pliage {
  const p = new Pliage();
  p.membre([[0.35, 0, 0.29], [0.35, 1.98, 0.29]], [[0.013, 0.013], [0.012, 0.012]], 0x8a6a48, 4, false);
  p.tendre([[[0.35, 1.93, 0.29]], anneau([0.35, 2.02, 0.29], [0, 1, 0], 0.012, 0.038, 4), [[0.35, 2.21, 0.29]]], (_, k) => (k % 2 ? 0x9da1a3 : 0x7d8285));
  return p;
}

export function criquet(t = 0): Pliage {
  const p = new Pliage();
  const [V, S, C] = [0x8f9a4a, 0x737c38, 0xc9c07a];
  p.tendre([[[-0.58, 0.37, 0]], coupe(-0.3, 0.44, 0.3, 0.07, SIX), coupe(0.02, 0.5, 0.28, 0.095, SIX), coupe(0.2, 0.55, 0.28, 0.11, SIX), coupe(0.24, 0.53, 0.29, 0.09, SIX), coupe(0.38, 0.51, 0.27, 0.085, SIX), [[0.44, 0.3, 0]]], (i, k) => (k === 2 || k === 3 ? C : i % 2 ? S : V));
  p.os.push([[-0.5, 0.37, 0], [0.12, 0.4, 0]], [[0.12, 0.4, 0], [0.4, 0.4, 0]]);
  for (const s of [1, -1]) {
    p.tendre([[[0.16, 0.54, 0.02 * s], [0.12, 0.42, 0.115 * s]], [[-0.4, 0.47, 0.02 * s], [-0.4, 0.38, 0.09 * s]], [[-0.74, 0.4, 0.04 * s]]], (i) => (i ? 0x5f6330 : 0x6f7038), [false, false]);
    p.membre([[0.0, 0.35, 0.1 * s], [-0.2, 0.58, 0.16 * s], [-0.36, 0.76, 0.2 * s], [-0.5, 0.02, 0.22 * s], [-0.62, 0.01, 0.23 * s]], [[0.03, 0.05], [0.036, 0.06], [0.016, 0.02], [0.01, 0.012], [0.006, 0.006]], (_, k) => (k % 2 ? V : S));
    [0.1, 0.26].forEach((x, i) => p.membre([[x, 0.33, 0.07 * s], [x + 0.05 + i * 0.1, 0.36, 0.2 * s], [x + 0.03 + i * 0.13, 0.0, 0.25 * s]], [[0.016, 0.02], [0.012, 0.014], [0.005, 0.005]], S));
    const m = 0.03 * Math.sin(t * 2 + s);
    p.membre([[0.38, 0.49, 0.035 * s], [0.52, 0.66 + m, 0.07 * s], [0.74, 0.7 + m * 2, 0.11 * s]], [[0.009, 0.009], [0.007, 0.007], [0.002, 0.002]], S, 3);
    p.pan([[0.29, 0.47, 0.093 * s], [0.34, 0.5, 0.083 * s], [0.37, 0.45, 0.09 * s], [0.33, 0.4, 0.098 * s]], ENCRE);
  }
  return p;
}

export function abeille(t = 0): Pliage {
  const p = new Pliage();
  const [J, N] = [0xd9a23a, 0x3a2a1c];
  const A = (x: number, y: number, l: number, e: number, tour = 0) => anneau([x, y, 0], [1, 0.12, 0], l, e, 8, 1, tour);
  p.tendre([[[-0.5, 0.38, 0]], A(-0.4, 0.42, 0.075, 0.075), A(-0.3, 0.46, 0.125, 0.12), A(-0.2, 0.48, 0.15, 0.145), A(-0.1, 0.5, 0.14, 0.135), [[-0.01, 0.52, 0]]], (i) => (i % 2 ? J : N));
  p.tendre([[[-0.04, 0.53, 0]], A(0.04, 0.54, 0.14, 0.15), A(0.17, 0.55, 0.15, 0.16), [[0.29, 0.53, 0]]], (_, k) => (k % 2 ? J : 0xc58c2c));
  p.tendre([[[0.25, 0.55, 0]], A(0.33, 0.52, 0.11, 0.1), A(0.41, 0.48, 0.085, 0.085), [[0.45, 0.4, 0]]], N);
  p.os.push([[-0.45, 0.4, 0], [0.0, 0.52, 0]], [[0, 0.52, 0], [0.38, 0.5, 0]]);
  // Le battement réel (230 par seconde) ne se verrait pas : il est ralenti ici.
  const bat = 0.5 + 0.5 * Math.sin(t * 26);
  for (const s of [1, -1]) {
    const Y = 0.68 + 0.3 * bat;
    p.pan([[0.12, 0.68, 0.05 * s], [-0.02, Y + 0.03, 0.36 * s], [-0.2, Y, 0.42 * s], [-0.16, Y - 0.06, 0.24 * s]], 0xe9ebe6);
    p.pan([[0.06, 0.67, 0.05 * s], [-0.16, Y - 0.07, 0.24 * s], [-0.28, Y - 0.1, 0.25 * s], [-0.18, Y - 0.12, 0.13 * s]], 0xd5dad6);
    [-0.02, 0.1, 0.22].forEach((x, i) => p.membre([[x, 0.42, 0.09 * s], [x - 0.04 + i * 0.04, 0.29, 0.2 * s], [x - 0.14 + i * 0.05, 0.13, 0.17 * s]], [[0.014, 0.016], [0.013, 0.016], [0.004, 0.004]], N, 3));
    p.membre([[0.41, 0.56, 0.04 * s], [0.49, 0.66, 0.07 * s], [0.6, 0.61, 0.1 * s]], [[0.009, 0.009], [0.008, 0.008], [0.004, 0.004]], N, 3);
    p.pan([[0.36, 0.57, 0.092 * s], [0.42, 0.53, 0.082 * s], [0.42, 0.45, 0.088 * s], [0.36, 0.48, 0.115 * s]], 0x14100e);
  }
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
export function arbre(h: number, parasol: boolean, tirage: Tirage): Pliage {
  const p = new Pliage();
  const pousser = (a: P3, dir: P3, l: number, r: number, n: number): void => {
    const b = plus(a, dir, l);
    const m = plus(entre(a, b, 0.5), [(tirage() - 0.5) * l * 0.12, 0, (tirage() - 0.5) * l * 0.12]);
    p.membre([a, m, b], [[r, r], [r * 0.8, r * 0.8], [r * 0.7, r * 0.7]], (_, k) => ({ c: k % 2 ? 0x6b5138 : 0x5b432e, m: 'ecorce', n: n === 2 ? 3 : 1 }), 5);
    if (n === 0) {
      if (parasol) ombrelle(p, plus(b, [0, 0, 0]), h * (0.24 + 0.07 * tirage()), tirage, [0x7c8a4c, 0x6d7c40, 0x86944f]);
      else boule(p, plus(b, [0, h * 0.06, 0]), h * (0.17 + 0.05 * tirage()), tirage, [0x66804a, 0x5b7541, 0x728c50]);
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
  pousser([0, -0.2, 0], [0.12, 0.99, 0], h * 0.4, h * 0.036, parasol ? 1 : 2);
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
