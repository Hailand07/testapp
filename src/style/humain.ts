import { boucle, charniere, coudre, croix, doux, entre, fermer, losange, melanger, membre, moins, nuance, Pliage, pied, plier, plus, section, semelle, souffle, unite, type P3, type Station, type Teinte } from './pliage';

/**
 * L'humain : une seule peau, des orteils au cou. Bras et jambes sont cousus dans le tronc ; à chaque articulation
 * les plis se resserrent. Le mouvement donne une pose (des nombres), la pose donne le corps.
 */
export interface Sq {
  bassin: P3; lacetB: number; penche: number;
  poitrine: P3; lacetP: number;
  tete: P3; lacetT: number; leveT: number;
  chevilles: [P3, P3]; pas: [number, number]; orteils: [number, number]; ouverts: [number, number];
  mains: [P3, P3]; coudes: [P3, P3]; paumes: [number, number]; doigts: [number, number];
  yeux: number;
}
export interface Allure {
  peau: number; cheveux: number; habit: number;
  coiffure: 'courte' | 'longue' | 'boule';
  barbe?: boolean; carrure?: number; epauleNue?: boolean; masse: number;
  /** Un corps sans cheveux, yeux, oreilles ni pagne : la base du Marcheur. */
  lisse?: boolean;
  /** Rien au-dessus du cou. */
  sansTete?: boolean;
}
const ENCRE = 0x1d1a18;
const CUISSE = 0.44, JAMBE = 0.43, BRAS = 0.285, AVANT = 0.255;
const COTES = [1, -1] as const;
export const avantDe = (l: number, h = 0): P3 => [Math.cos(l) * Math.cos(h), Math.sin(h), -Math.sin(l) * Math.cos(h)];
export const coteDe = (l: number, r = 0): P3 => [Math.sin(l) * Math.cos(r), Math.sin(r), Math.cos(l) * Math.cos(r)];

export const epaule = (s: Sq, c: number, i: number): P3 => plus(plus(s.poitrine, coteDe(s.lacetP), 0.178 * c * COTES[i]), [0, 0.07, 0]);
const hanche = (s: Sq, i: number): P3 => plus(plus(s.bassin, coteDe(s.lacetB, s.penche), 0.088 * COTES[i]), [0, -0.02, 0]);

export function humain(s: Sq, a: Allure): Pliage {
  const p = new Pliage();
  const c = a.carrure ?? 1;
  const N = 12;
  const { peau, habit } = a;
  const tissu = (k: number, i: number): Teinte => ({ c: nuance(habit, [1.02, 0.94, 1, 0.9][(k + i) % 4]), m: 'poil', n: 1 });

  // --- Le tronc : sept anneaux, du bassin au cou. Il se tord entre le bassin et les épaules. ---
  const cB = coteDe(s.lacetB, s.penche);
  const cP = coteDe(s.lacetP);
  const dos = moins(s.poitrine, s.bassin);
  const long = Math.hypot(...dos);
  const haut = unite(dos);
  const cou = plus(s.poitrine, haut, 0.17);
  const R = (t: number, d: number, l: number, e: number, av = 0): number[] => {
    const cote = unite(entre(cB, cP, Math.min(1, Math.max(0, t))));
    const f = unite(croix(haut, cote));
    const o = plus(plus(entre(s.bassin, s.poitrine, t), haut, d), f, av);
    return boucle(p, Array.from({ length: N }, (_, k) => { const an = (k / N) * Math.PI * 2; return plus(plus(o, cote, Math.sin(an) * l), f, Math.cos(an) * e); }));
  };
  const T = [
    R(0, -0.02, 0.15, 0.112), R(0.12, 0.02, 0.145, 0.11), R(0.36, 0, 0.122, 0.09), R(0.62, 0, 0.138 * c, 0.102, 0.004), R(1, -0.035, 0.168 * c, 0.115, 0.008), R(1, 0.1, 0.15 * c, 0.078, -0.008), R(1, 0.142, 0.078, 0.058, -0.008), R(1, 0.175, 0.05, 0.05, -0.002),
  ];
  // Une ouverture de chaque côté, entre la poitrine et l'épaule : le bras y sera cousu.
  const trou = (i: number, k: number) => i === 4 && (k === 2 || k === 3 || k === 8 || k === 9);
  for (let i = 0; i < T.length - 1; i++) for (let k = 0; k < N; k++) {
    if (trou(i, k)) continue;
    const q = (k + 1) % N;
    const nu = i >= 5 || (a.epauleNue && i >= 3 && (i === 4 ? k > 6 && k < 11 : k > 7 && k < 10));
    const col = nu ? peau : tissu(k, i);
    const [x, y, z, w] = [T[i][k], T[i][q], T[i + 1][k], T[i + 1][q]];
    if ((i + (k < N / 2 ? k : N - 1 - k)) % 2) { p.tri(x, z, w, col); p.tri(y, x, w, col); } else { p.tri(x, z, y, col); p.tri(y, z, w, col); }
  }

  // --- La tête, dans son propre repère, et le cou qui la rejoint ---
  const [tA, tC] = [avantDe(s.lacetT, s.leveT), coteDe(s.lacetT)];
  const tH = unite(croix(tC, tA));
  const H = (x: number, y: number, z: number): P3 => plus(plus(plus(s.tete, tA, x), tH, y), tC, z);
  if (a.sansTete) fermer(p, T[7], peau);
  const nuque = H(-0.028, -0.075, 0);
  const axeCou = unite(moins(nuque, cou));
  if (!a.sansTete) {
  const couR = boucle(p, section(entre(p.points[T[7][0]], nuque, 0).map((_, k) => cou[k] + (nuque[k] - cou[k]) * 0.55) as P3, axeCou.map((v) => -v) as P3, { cote: tC, sens: 1 }, 0.046, 0.05, N));
  coudre(p, T[7], couR, () => peau, 1);
  const couH = boucle(p, section(nuque, axeCou.map((v) => -v) as P3, { cote: tC, sens: 1 }, 0.05, 0.055, N));
  coudre(p, couR, couH, () => peau);
  // Chaque anneau du visage : de la ligne du nez à la nuque, en miroir.
  type Demi = [number, number][];
  const V = (y: number, d: Demi, dx = 0): P3[] => [...d, ...d.slice(1, -1).reverse().map(([x, z]): [number, number] => [x, -z])].map(([x, z]) => H(x + dx, y, z));
  const F: P3[][] = [
    V(-0.122, [[0.058, 0], [0.052, 0.02], [0.03, 0.032], [-0.004, 0.034], [-0.03, 0.02], [-0.036, 0]]),
    V(-0.088, [[0.08, 0], [0.071, 0.026], [0.042, 0.05], [-0.008, 0.058], [-0.05, 0.04], [-0.058, 0]]),
    V(-0.066, [[0.088, 0], [0.078, 0.024], [0.05, 0.055], [-0.01, 0.065], [-0.066, 0.044], [-0.074, 0]]),
    V(-0.044, [[0.091, 0], [0.08, 0.019], [0.056, 0.059], [-0.01, 0.071], [-0.08, 0.048], [-0.09, 0]]),
    V(-0.028, [[0.117, 0], [0.083, 0.02], [0.062, 0.061], [-0.008, 0.074], [-0.086, 0.052], [-0.097, 0]]),
    V(0.012, [[0.09, 0], [0.074, 0.02], [0.061, 0.057], [-0.004, 0.077], [-0.09, 0.055], [-0.102, 0]]),
    V(0.036, [[0.096, 0], [0.091, 0.028], [0.068, 0.061], [-0.004, 0.08], [-0.09, 0.057], [-0.103, 0]]),
    V(0.082, [[0.083, 0], [0.077, 0.03], [0.052, 0.057], [-0.01, 0.072], [-0.078, 0.05], [-0.091, 0]]),
    V(0.114, [[0.036, 0], [0.032, 0.02], [0.016, 0.034], [-0.018, 0.041], [-0.05, 0.026], [-0.06, 0]]),
  ];
  const f = F.map((r) => boucle(p, r));
  fermer(p, f[0], nuance(peau, 0.9));
  for (let i = 0; i < f.length - 1; i++) coudre(p, f[i], f[i + 1], (k) => (i === 1 && (k === 0 || k === 9) ? nuance(peau, 0.72) : i === 3 && (k === 0 || k === 9) ? nuance(peau, 0.86) : peau), i);
  fermer(p, f[8], peau, H(-0.014, 0.126, 0));
  if (!a.lisse) {
  // Les yeux se ferment en s'aplatissant.
  for (const k of [1, 8]) losange(p, f[5], f[6], k, 0.16, 0.5, 0.34 * s.yeux + 0.03, 0.3, k === 1 ? 0.002 : 0.002, ENCRE);
  for (const z of COTES) p.tendre([[H(0.004, 0.022, 0.078 * z), H(-0.026, 0.012, 0.074 * z), H(-0.004, -0.032, 0.073 * z)], [H(-0.03, 0.03, 0.094 * z)]], nuance(peau, 0.92));

  const g = a.coiffure === 'boule' ? 1.4 : 1;
  const L = (y: number, av: number, ar: number, w: number, plis = 1): P3[] => {
    const e = (y - 0.02) * (g - 1) * 0.6;
    return V(y + e, [[av, 0], [av * 0.86 - 0.004, w * 0.4], [av * 0.5 - 0.01, w * 0.85 * plis], [-0.02, w], [ar * 0.76, w * 0.7 * plis], [ar, 0]].map(([x, z]): [number, number] => [x < 0 ? x * g : x, z * g]));
  };
  const chev = a.coiffure === 'longue'
    ? [L(-0.33, -0.07, -0.13, 0.05, 0.7), L(-0.24, -0.045, -0.16, 0.085, 0.84), L(-0.12, -0.02, -0.135, 0.092, 0.9), L(-0.03, 0.002, -0.122, 0.092)]
    : [L(-0.075, -0.03, -0.1, 0.06), L(-0.03, -0.006, -0.112, 0.086)];
  const ch = [...chev, L(0.03, 0.02, -0.12, 0.092), L(0.066, 0.089, -0.118, 0.09), L(0.1, 0.074, -0.1, 0.074), L(0.128, 0.034, -0.066, 0.045)].map((r) => boucle(p, r));
  const cc = (i: number, k: number) => nuance(a.cheveux, [1.3, 0.95, 1.12][(i + k) % 3]);
  fermer(p, ch[0], cc(0, 0));
  for (let i = 0; i < ch.length - 1; i++) coudre(p, ch[i], ch[i + 1], (k) => cc(i, k), i);
  fermer(p, ch[ch.length - 1], cc(1, 0), H(-0.016 * g, 0.137 + 0.11 * (g - 1) * 0.6, 0));
  if (a.barbe) {
    const B = (y: number, d: Demi): P3[] => { const r = V(y, d); return r; };
    const b = [
      B(-0.052, [[0.05, 0], [0.05, 0.02], [0.058, 0.058], [-0.004, 0.074], [-0.02, 0.05], [-0.02, 0]]), B(-0.08, [[0.092, 0], [0.082, 0.03], [0.054, 0.058], [-0.004, 0.066], [-0.02, 0.04], [-0.02, 0]]),
      B(-0.122, [[0.088, 0], [0.078, 0.028], [0.046, 0.046], [0.002, 0.044], [-0.01, 0.03], [-0.012, 0]]), B(-0.16, [[0.077, 0], [0.069, 0.02], [0.05, 0.028], [0.026, 0.026], [0.018, 0.016], [0.016, 0]]),
    ].map((r) => boucle(p, r));
    for (let i = 0; i < 3; i++) coudre(p, b[i], b[i + 1], (k) => cc(i, k), i);
    fermer(p, b[3], cc(0, 0), H(0.056, -0.2, 0));
  }

  }
  }

  // --- Les bras, cousus aux épaules ---
  COTES.forEach((z, i) => {
    const ep = epaule(s, c, i);
    const [co, po] = plier(ep, s.mains[i], BRAS, AVANT, s.coudes[i]);
    const dehors: P3 = cP.map((v) => v * z) as P3;
    const r = { cote: charniere(ep, co, s.coudes[i].map((v) => -v) as P3, dehors), sens: z };
    const [A, B] = [T[4], T[5]];
    const trouB = z > 0 ? [B[2], B[3], B[4], A[4], A[3], A[2]] : [B[10], B[9], B[8], A[8], A[9], A[10]];
    const st: Station[] = [
      { os: 0, t: 0.2, l: 0.05 * c, e: 0.058 * c }, { os: 0, t: 0.46, l: 0.041 * c, e: 0.05 * c, d: 0.004 }, { os: 0, t: 0.8, l: 0.033, e: 0.037 },
      { os: 0, t: 1, l: 0.033, e: 0.036, d: -0.003 }, { os: 1, t: 0.16, l: 0.036, e: 0.038 }, { os: 1, t: 0.4, l: 0.034, e: 0.037 }, { os: 1, t: 0.9, l: 0.022, e: 0.026 },
    ];
    const nu = a.epauleNue && z < 0;
    const poignet = membre(p, trouB, [ep, co, po], st, r, (j, k) => (!nu && j < 1 ? tissu(k, j) : peau), 6, 0.5);
    // La main : paume, phalanges, bouts ; elle tourne autour du poignet et les doigts se replient en deux fois.
    const t0 = unite(moins(po, co));
    const f0 = croix(r.cote, t0).map((v) => v * z) as P3;
    const [cs, sn] = [Math.cos(s.paumes[i]), Math.sin(s.paumes[i])];
    const large = unite(plus(f0.map((v) => v * cs) as P3, r.cote, sn));
    const plat = unite(plus(r.cote.map((v) => v * cs) as P3, f0, -sn));
    const tourner = (v: P3, an: number): P3 => unite(plus(v.map((x) => x * Math.cos(an)) as P3, plat, -Math.sin(an)));
    const t1 = tourner(t0, 0.12 + s.doigts[i] * 0.35);
    const t2 = tourner(t0, 0.25 + s.doigts[i] * 1.5);
    const t3 = tourner(t0, 0.35 + s.doigts[i] * 2.7);
    const M = (o: P3, w: number, h: number) => boucle(p, Array.from({ length: 6 }, (_, k) => { const an = ((k + 0.5) / 6) * Math.PI * 2; return plus(plus(o, plat, Math.sin(an) * h), large, Math.cos(an) * w); }));
    const [o1, o2] = [plus(po, t1, 0.03), plus(po, t1, 0.078)];
    const o3 = plus(o2, t2, 0.042);
    const m = [poignet, M(o1, 0.036, 0.017), M(o2, 0.041, 0.014), M(o3, 0.035, 0.011), M(plus(o3, t3, 0.036), 0.024, 0.008)];
    for (let j = 0; j < 4; j++) coudre(p, m[j], m[j + 1], () => (j === 3 ? nuance(peau, 1.05) : peau), j);
    fermer(p, m[4], peau);
    const po1 = plus(plus(plus(po, t1, 0.022), large, 0.026), plat, -0.004);
    p.tendre([[plus(po1, t1, -0.012), plus(po1, plat, 0.011), plus(po1, plat, -0.011), plus(po1, large, -0.014)].slice(0, 3), section(plus(plus(po1, t1, 0.032), large, 0.02), t1, { cote: plat, sens: 1 }, 0.009, 0.011, 3), [plus(plus(plus(po1, t1, 0.062), large, 0.014 - 0.02 * s.doigts[i]), plat, -0.02 * s.doigts[i])]], peau);
    p.os.push([po, o2], [o2, o3]);
  });

  // --- Les jambes, cousues au bas du tronc : une boucle par cuisse, et l'entrejambe commun ---
  const B0 = T[0];
  const bas = p.point(plus(s.bassin, haut, -0.115));
  const cuisses: { h: P3; g: P3; r: { cote: P3; sens: 1 | -1 } }[] = [];
  COTES.forEach((z, i) => {
    const h = hanche(s, i);
    const dehors = cB.map((v) => v * z) as P3;
    const versAvant = plus(avantDe(s.lacetB), dehors, s.ouverts[i]);
    const [ge, ch1] = plier(h, s.chevilles[i], CUISSE, JAMBE, versAvant);
    const r = { cote: charniere(h, ge, versAvant, dehors), sens: z };
    cuisses.push({ h, g: ge, r });
    const l = z > 0 ? [0, 1, 2, 3, 4, 5, 6] : [0, 11, 10, 9, 8, 7, 6];
    const st: Station[] = [
      { os: 0, t: 0.24, l: 0.08, e: 0.094 }, { os: 0, t: 0.52, l: 0.069, e: 0.082, d: 0.004 }, { os: 0, t: 0.84, l: 0.05, e: 0.058 },
      { os: 0, t: 1, l: 0.048, e: 0.056, d: 0.004 }, { os: 1, t: 0.13, l: 0.045, e: 0.052 }, { os: 1, t: 0.36, l: 0.048, e: 0.056, d: -0.012 }, { os: 1, t: 0.62, l: 0.039, e: 0.043, d: -0.008 }, { os: 1, t: 0.9, l: 0.029, e: 0.034 },
    ];
    const chev = membre(p, [...l.map((k) => B0[k]), bas], [h, ge, ch1], st, r, () => peau, 8, -1);
    const pi = s.pas[i];
    const sens = s.ouverts[i] * 0.5 * z;
    const a0 = avantDe(s.lacetB * 0.4 - sens, pi);
    const cote = unite(coteDe(s.lacetB * 0.4 - sens)).map((v) => v * z) as P3;
    const u0 = unite(croix(a0, cote).map((v) => -v * z) as P3);
    const a1 = avantDe(s.lacetB * 0.4 - sens, s.orteils[i]);
    semelle(p, chev, ch1, a0, u0, { cote, sens: z }, [
      [0.045, 0.0, -0.046, -0.02, 0.034], [0.062, -0.018, -0.052, -0.062, 0.034], [0.085, -0.032, -0.036, -0.075, 0.037], [0.12, -0.044, 0.05, -0.075, 0.043], [0.155, -0.055, 0.118, -0.075, 0.045, a1], [0.19, -0.062, 0.18, -0.075, 0.034, a1],
    ], (j) => (j === 5 ? nuance(peau, 1.05) : peau), -1);
    p.os.push([ch1, plus(plus(ch1, a0, 0.12), u0, -0.06)]);
  });

  // --- Le pagne : une feuille plissée qui part de la ceinture et enveloppe les deux cuisses. Elle suit les jambes. ---
  if (!a.lisse) {
  const M = 20;
  const ceinture = (t: number, d: number, k: number): number[] => {
    const cote = unite(entre(cB, cP, t));
    const av = unite(croix(haut, cote));
    const o = plus(entre(s.bassin, s.poitrine, t), haut, d);
    return boucle(p, Array.from({ length: M }, (_, j) => { const an = ((j + 0.5) / M) * Math.PI * 2; return plus(plus(o, cote, Math.sin(an) * 0.128 * k), av, Math.cos(an) * 0.098 * k); }));
  };
  const drape = (t: number, r: number, plis: number): number[] => boucle(p, Array.from({ length: M }, (_, j) => {
    const g0 = j < M / 2;
    const { h, g: ge, r: re } = cuisses[g0 ? 0 : 1];
    const an = ((g0 ? j : M - 1 - j) / (M / 2 - 1)) * Math.PI;
    const o = entre(h, ge, t);
    const axe = unite(moins(ge, h));
    const fr = croix(re.cote, axe).map((v) => v * re.sens) as P3;
    const k = r * (j % 2 ? 1 : plis);
    return plus(plus(o, fr, Math.cos(an) * k * 1.12), re.cote, Math.sin(an) * k);
  }));
  const J = [ceinture(0.42, 0, 1.03), ceinture(0.36, 0, 1.1), ceinture(0.24, 0, 1.12), drape(0.02, 0.118, 0.96), drape(0.3, 0.113, 0.9), drape(0.62, 0.116, 0.8)];
  for (let i = 0; i < J.length - 1; i++) coudre(p, J[i], J[i + 1], (k) => (i === 1 ? nuance(habit, 0.5) : { c: nuance(habit, k % 2 ? 0.88 : 1.02), m: 'poil', n: i > 2 ? 1 : 0 }), i);
  }

  p.os.push([s.bassin, entre(s.bassin, s.poitrine, 0.5)], [entre(s.bassin, s.poitrine, 0.5), s.poitrine], [s.poitrine, cou], [cou, nuque], [nuque, H(0, 0.06, 0)], [epaule(s, c, 0), epaule(s, c, 1)], [hanche(s, 0), hanche(s, 1)]);
  p.centre = entre(s.bassin, s.poitrine, 0.35);
  p.masse = a.masse;
  if (s.bassin[1] < 0.24) p.appuis = [plus(s.bassin, [-0.04, -s.bassin[1], 0.07]), plus(s.bassin, [-0.04, -s.bassin[1], -0.07])];
  else s.chevilles.forEach((q, i) => { if (q[1] < 0.13 || long < 0) p.appuis.push([q[0] + (s.pas[i] < -0.1 ? 0.115 : s.pas[i] > 0.1 ? -0.045 : 0.03), Math.max(0, q[1] - 0.13), q[2]]); });
  return p;
}

type Sol = (x: number, z: number) => number;
const PLAT: Sol = () => 0;
/** Position de la main à partir des angles de l'épaule et du coude : les bras pendent et balancent, ils ne visent rien. */
function bras(e: P3, z: number, elan: number, ecart: number, coude: number, lacet = 0): [P3, P3] {
  const t = (an: number, ec: number): P3 => { const [x, y, w] = [Math.sin(an) * Math.cos(ec), -Math.cos(an) * Math.cos(ec), Math.sin(ec) * z]; return [x * Math.cos(lacet) + w * Math.sin(lacet), y, -x * Math.sin(lacet) + w * Math.cos(lacet)]; };
  const [a, b] = [t(elan, ecart), t(elan + coude, ecart * 0.35)];
  const pole = unite(plus(plus(a, b, -1), a, 1e-3));
  return [plus(plus(e, a, BRAS), b, AVANT), pole];
}
export const base = (): Sq => ({
  bassin: [0, 0.925, 0], lacetB: 0, penche: 0, poitrine: [0.005, 1.27, 0], lacetP: 0, tete: [0.045, 1.575, 0], lacetT: 0, leveT: 0,
  chevilles: [[0, 0.075, 0.1], [0, 0.075, -0.1]], pas: [0, 0], orteils: [0, 0], ouverts: [0.12, 0.12],
  mains: [[0, 0, 0], [0, 0, 0]], coudes: [[-1, 0, 0], [-1, 0, 0]], paumes: [0, 0], doigts: [0.3, 0.3], yeux: 1,
});
export const clin = (t: number): number => { const f = (t * 0.27 + Math.sin(t * 0.13) * 0.4) % 1; return f > 0.965 ? Math.abs(f - 0.9825) / 0.0175 : 1; };
const pendre = (s: Sq, c: number, t: number, x = 0): void => { for (const i of [0, 1]) [s.mains[i], s.coudes[i]] = bras(epaule(s, c, i), COTES[i], 0.02 + 0.035 * souffle(t * 0.9, i + 3) + x, 0.13 + 0.015 * souffle(t * 0.7, i), 0.22 + 0.06 * souffle(t * 0.6, i + 5), s.lacetP); };

/** Debout : le poids passe lentement d'une jambe à l'autre, le regard se promène, le souffle soulève la poitrine. */
export function repos(t: number, c = 1, sol: Sol = PLAT): Sq {
  const s = base();
  const w = Math.tanh(souffle(t * 0.45, 2) * 2.4);
  const r = Math.sin(t * 1.5);
  s.bassin = [0.004 * souffle(t * 0.6, 9), 0.958 - 0.005 * w * w, 0.034 * w];
  s.penche = 0.075 * w;
  s.lacetB = 0.05 * w;
  s.poitrine = [0.004 + 0.003 * r, 1.301 - 0.006 * w * w + 0.005 * r, 0.014 * w];
  s.lacetP = -0.05 * w + 0.05 * souffle(t * 0.35, 6);
  s.lacetT = s.lacetP + 0.55 * Math.tanh(souffle(t * 0.33, 7) * 2);
  s.leveT = 0.08 * souffle(t * 0.5, 8);
  s.tete = [0.043, 1.605 - 0.006 * w * w + 0.005 * r, 0.004 * w];
  s.chevilles = [[0.03, 0.075 + sol(0.03, 0.12), 0.115], [-0.05, 0.075 + sol(-0.05, -0.12), -0.115]];
  s.ouverts = [0.2, 0.25];
  pendre(s, c, t);
  s.yeux = clin(t);
  return s;
}

/** Marche (`v` = 0) ou course (`v` = 1). Le pied se pose par le talon, se déroule et pousse ; le bassin et les épaules tournent en sens contraire ; les bras suivent avec un léger retard. */
export const FOULEE = { marche: 1.36, course: 2.5 };
export function marche(cycle: number, v: 0 | 1, c = 1, sol: Sol = PLAT): Sq {
  const s = base();
  const [L, A] = v ? [FOULEE.course, 0.34] : [FOULEE.marche, 0.61];
  const P = Math.PI * 2;
  const m = cycle - A / 2;
  const hauteur = v ? 0.885 - 0.035 * Math.cos(P * 2 * m) : 0.919 + 0.021 * Math.cos(P * 2 * m);
  const yS = sol(0, 0);
  s.bassin = [0, hauteur + yS, (v ? 0.012 : 0.026) * Math.cos(P * m)];
  s.lacetB = (v ? 0.16 : 0.1) * Math.cos(P * cycle);
  s.penche = (v ? 0.05 : 0.055) * Math.cos(P * m);
  s.lacetP = -(v ? 0.26 : 0.13) * Math.cos(P * (cycle - 0.03));
  const pe = v ? 0.085 : 0.018;
  s.poitrine = [pe, hauteur + 0.343 + yS, s.bassin[2] * 0.45];
  s.tete = [pe * 1.75 + 0.045, hauteur * 0.55 + 1.073 + yS - (v ? 0.012 : 0), s.bassin[2] * 0.3];
  s.leveT = v ? 0.02 : 0;
  s.ouverts = [0.05, 0.05];
  for (const i of [0, 1]) {
    const z = 0.075 * COTES[i] * (v ? 0.8 : 1);
    const f = pied(cycle, i * 0.5, L, A);
    // La cheville tourne autour du talon quand il touche, autour de l'avant du pied quand il pousse.
    const cheville = (X: number, an: number): P3 => {
      const pv = an > 0 ? -0.045 : 0.118;
      const [x, y] = [-pv, 0.075];
      return [X - (v ? 0.07 : 0.04) + pv + x * Math.cos(an) - y * Math.sin(an), x * Math.sin(an) + y * Math.cos(an), z];
    };
    const pose = v ? 0.12 : 0.3;
    const pousse = v ? -0.95 : -0.82;
    if (f.sol) {
      const an = f.f < 0.16 ? pose * (1 - doux(f.f / 0.16)) : pousse * doux((f.f - 0.5) / 0.5) ** 1.3;
      s.chevilles[i] = plus(cheville(f.x, an), [0, sol(f.x, z), 0]);
      s.pas[i] = an;
      s.orteils[i] = an > 0 ? an : 0;
    } else {
      const [a, b] = [cheville(-L * A / 2, pousse), cheville(L * A / 2, pose)];
      const q = f.f;
      const e = doux(q) * 0.75 + q * 0.25;
      const leve = v ? 0.36 * Math.sin(Math.PI * Math.min(1, q * 1.12)) ** 1.2 * (1 - q * 0.45) : 0.045 * Math.sin(Math.PI * q);
      s.chevilles[i] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * doux(q * 1.25) + leve + sol(a[0], z) * (1 - q) + sol(b[0], z) * q, z];
      s.pas[i] = q < 0.25 ? pousse - (v ? 0.5 : 0.12) * Math.sin((q / 0.25) * Math.PI * 0.5) : (pousse - (v ? 0.5 : 0.12)) * (1 - doux((q - 0.25) / 0.6)) + pose * doux((q - 0.25) / 0.6);
      s.orteils[i] = s.pas[i] * (0.4 + 0.6 * q);
    }
    const el = -Math.cos(P * (cycle - i * 0.5 - 0.035));
    const retard = -Math.cos(P * (cycle - i * 0.5 - 0.1));
    [s.mains[i], s.coudes[i]] = v
      ? bras(epaule(s, c, i), COTES[i], -0.18 + 0.72 * el, 0.16, 1.62 + 0.25 * retard, s.lacetP + 0.25 * COTES[i])
      : bras(epaule(s, c, i), COTES[i], 0.03 + 0.4 * el, 0.12, 0.3 + 0.2 * retard, s.lacetP);
    s.doigts[i] = v ? 0.75 : 0.3 + 0.08 * retard;
  }
  return s;
}

/** Accroupi, les mains vers le feu. */
export function accroupi(t: number, c = 1): Sq {
  const s = base();
  const r = Math.sin(t * 1.4) * 0.006;
  const b = 0.012 * souffle(t * 0.5, 1);
  s.bassin = [-0.2 + b, 0.33, 0];
  s.poitrine = [0.03 + b, 0.585 + r, 0.008 * souffle(t * 0.4, 5)];
  s.tete = [0.17 + b, 0.855 + r, 0.01 * souffle(t * 0.4, 5)];
  s.lacetT = 0.3 * souffle(t * 0.4, 3);
  s.leveT = -0.1 + 0.08 * souffle(t * 0.5, 4);
  s.chevilles = [[0.02, 0.1, 0.13], [-0.03, 0.075, -0.13]];
  s.pas = [-0.28, 0];
  s.ouverts = [0.35, 0.35];
  const frotte = Math.max(0, souffle(t * 0.5, 11)) * 0.03;
  s.mains = [[0.42 + 0.02 * souffle(t * 0.8, 2) + frotte * Math.sin(t * 9), 0.53 + 0.02 * souffle(t * 0.9, 6), 0.09], [0.43 + 0.02 * souffle(t * 0.8, 9) - frotte * Math.sin(t * 9), 0.5 + 0.02 * souffle(t * 0.9, 8), -0.08]];
  s.coudes = [[-0.4, -1, 0.7], [-0.4, -1, -0.7]];
  s.paumes = [-1.3, -1.3];
  s.doigts = [0.1 + 0.1 * souffle(t, 1), 0.1 + 0.1 * souffle(t, 4)];
  s.yeux = clin(t + 3);
  void c;
  return s;
}
/** Assis en tailleur : il raconte, une main parle. */
export function assis(t: number): Sq {
  const s = base();
  const r = Math.sin(t * 1.25) * 0.006;
  const parle = doux(souffle(t * 0.45, 3) * 2 + 0.6);
  s.bassin = [-0.05, 0.125, 0];
  s.poitrine = [-0.015 + 0.02 * parle, 0.46 + r, 0.01 * souffle(t * 0.5, 2)];
  s.lacetP = 0.1 * souffle(t * 0.6, 1) * parle;
  s.tete = [0.045 + 0.03 * parle, 0.755 + r, 0];
  s.lacetT = 0.35 * souffle(t * 0.5, 6);
  s.leveT = 0.07 * souffle(t * 1.4, 7) * parle;
  s.chevilles = [[0.33, 0.08, -0.07], [0.42, 0.075, 0.1]];
  s.ouverts = [1.5, 1.5];
  s.mains = [[0.24 + 0.1 * parle, 0.3 + parle * (0.24 + 0.05 * Math.sin(t * 3.1)), 0.2 + 0.06 * Math.sin(t * 2.3) * parle], [0.24, 0.29, -0.19]];
  s.coudes = [[-0.5, -1, 0.5], [-0.5, -1, -0.5]];
  s.paumes = [-1.2 + 1.8 * parle, -1.4];
  s.doigts = [0.15, 0.45];
  s.yeux = clin(t + 1.3);
  return s;
}
/** Debout avec une lance plantée à côté de lui. */
export function garde(t: number, sol: Sol = PLAT, c = 1.06): Sq {
  const s = repos(t, c, sol);
  s.mains[0] = [0.33, 1.17, 0.27];
  s.coudes[0] = [-0.3, -1, 0.5];
  s.paumes[0] = 0;
  s.doigts[0] = 0.95;
  return s;
}
/** L'enfant salue, puis laisse retomber son bras. */
export function salut(t: number, sol: Sol = PLAT): Sq {
  const s = repos(t * 1.4, 0.9, sol);
  const k = doux(Math.sin(t * 0.7) * 2.2 + 0.2);
  const e = epaule(s, 0.9, 0);
  const w = Math.sin(t * 7.5);
  s.mains[0] = melanger(s.mains[0], plus(e, [0.14, 0.36, 0.17 + 0.09 * w]), k);
  s.coudes[0] = melanger(s.coudes[0], [0.1, -0.5, 1] as P3, k);
  s.paumes[0] = -1.4 * k;
  s.doigts[0] = 0.3 * (1 - k);
  return s;
}
/** Du debout à l'accroupi et retour : l'épreuve des genoux et des hanches. */
export function baisser(t: number): Sq {
  const f = (t % 6) / 6;
  const k = f < 0.25 ? doux(f / 0.22) : f < 0.55 ? 1 : f < 0.8 ? 1 - doux((f - 0.55) / 0.25) : 0;
  const s = melanger(repos(t), accroupi(t), k);
  // À mi-chemin, le buste plonge vers l'avant pour garder l'équilibre.
  const d = Math.sin(Math.PI * k) * 0.09;
  s.poitrine[0] += d; s.tete[0] += d * 1.6;
  return s;
}
