import { anneau, boucle, charniere, coudre, doux, entre, fermer, membre, nuance, Pliage, pied, plier, plus, souffle, type P3, type Teinte } from './pliage';

/** Les insectes : une carapace en segments emboîtés, et des pattes qui sortent d'une hanche, pas du vide. */
const COTES = [1, -1] as const;
const NOIR = 0x14100e;
type Demi = [number, number][];
const tour = (x: number, haut: number, bas: number, large: number, f: (v: P3) => P3, profil: Demi = [[0, 1], [0.6, 0.78], [1, 0.1], [0.72, -0.72], [0, -1]]): P3[] => {
  const [m, h] = [(haut + bas) / 2, (haut - bas) / 2];
  const d = profil.map(([z, y]): P3 => [x, m + y * h, z * large]);
  return [...d, ...d.slice(1, -1).reverse().map(([a, b, c]): P3 => [a, b, -c])].map(f);
};
function chaine(p: Pliage, rangs: P3[][], c: (i: number, k: number) => number | Teinte, bout0?: P3, bout1?: P3): number[][] {
  const l = rangs.map((r) => boucle(p, r));
  fermer(p, l[0], c(0, 0), bout0);
  for (let i = 0; i < l.length - 1; i++) coudre(p, l[i], l[i + 1], (k) => c(i, k), i);
  fermer(p, l[l.length - 1], c(l.length - 2, 0), bout1);
  return l;
}
/** Une patte : hanche, fémur, tibia, puis un pied à deux articles posé sur le sol. */
function patte(p: Pliage, h: P3, t: P3, l: [number, number], r: number[], pole: P3, z: 1 | -1, c: number, pied1: number): void {
  const talon = plus(t, [-pied1 * 0.35, pied1 * 0.35, 0]);
  const [g, c1] = plier(h, talon, l[0], l[1], pole);
  const cote = charniere(h, g, pole, [0, 0, z]);
  const fin = plus(t, [talon[0] - t[0] + c1[0] - talon[0] + pied1, 0, 0].map((v, k) => (k ? 0 : v)) as P3);
  const bout: P3 = [fin[0], Math.max(t[1], c1[1] - pied1 * 0.35), c1[2] + (t[2] - c1[2])];
  const f = membre(p, null, [h, g, c1, bout], [
    { os: 0, t: 0, l: r[0] * 0.8, e: r[0] * 0.9 }, { os: 0, t: 0.25, l: r[0], e: r[0] * 1.25 }, { os: 0, t: 0.7, l: r[1], e: r[1] * 1.2 }, { os: 0, t: 1, l: r[1] * 0.95, e: r[1] * 1.15 },
    { os: 1, t: 0.15, l: r[2], e: r[2] * 1.1 }, { os: 1, t: 0.85, l: r[2] * 0.8, e: r[2] * 0.85 }, { os: 1, t: 1, l: r[2] * 0.85, e: r[2] * 0.9 }, { os: 2, t: 0.5, l: r[2] * 0.7, e: r[2] * 0.6 }, { os: 2, t: 1, l: r[2] * 0.5, e: r[2] * 0.4 },
  ], { cote, sens: z }, (j, k) => nuance(c, (j === 3 ? 0.78 : 1) * (k % 2 ? 1.06 : 0.94)), 5);
  fermer(p, f, c);
}

export interface PoseI { corps: P3; tangage: number; roulis: number; pattes: P3[]; ailes: number; ventre: number; ant: [number, number, number, number]; tete: number }
const repereI = (q: PoseI) => {
  const [c, s, cr, sr] = [Math.cos(q.tangage), Math.sin(q.tangage), Math.cos(q.roulis), Math.sin(q.roulis)];
  return ([x, y, z]: P3): P3 => { const [y1, z1] = [y * cr - z * sr, y * sr + z * cr]; return [q.corps[0] + x * c - y1 * s, q.corps[1] + x * s + y1 * c, q.corps[2] + z1]; };
};

// --- Le criquet. Corps d'environ 1 m ici : l'échelle réelle est donnée au moment de le poser. Pattes : 3 à gauche puis 3 à droite, d'avant en arrière. ---
const HC: P3[] = [[0.27, -0.09, 0.075], [0.1, -0.1, 0.085], [-0.04, -0.06, 0.1]];
const SOLC: P3[] = [[0.42, 0, 0.23], [0.1, 0, 0.29], [-0.36, 0, 0.25]];
const HAUT = 0.36;
const antennes = (t: number): PoseI['ant'] => [souffle(t * 2.1, 1), souffle(t * 1.7, 4), souffle(t * 1.9, 7), souffle(t * 2.3, 9)];
const six = (q: P3[]): P3[] => [...q, ...q.map(([x, y, z]): P3 => [x, y, -z])];
export function criquetRepos(t: number): PoseI {
  const p: PoseI = { corps: [0.012 * souffle(t * 0.7, 2), HAUT + 0.012 * souffle(t * 0.8, 1), 0.01 * souffle(t * 0.6, 3)], tangage: 0.03 * souffle(t * 0.5, 4), roulis: 0.03 * souffle(t * 0.45, 6), pattes: six(SOLC), ailes: 0, ventre: Math.sin(t * 3.2), ant: antennes(t), tete: 0.12 * souffle(t * 0.6, 8) };
  // De temps en temps, il se nettoie l'antenne avec la patte avant.
  const k = doux(souffle(t * 0.5, 12) * 4 - 1);
  p.pattes[0] = entre(p.pattes[0], [0.62, 0.38 + 0.05 * Math.sin(t * 8), 0.1], k);
  p.ant[0] -= 1.6 * k;
  return p;
}
/** Marche : trois pattes portent pendant que les trois autres avancent. Il tient toujours sur un trépied. */
export const FOULEE_C = 0.34;
export function criquetMarche(cycle: number, t: number): PoseI {
  const p = criquetRepos(t);
  const P = Math.PI * 2;
  p.corps = [0, HAUT + 0.01 * Math.sin(P * 2 * cycle), 0.014 * Math.sin(P * cycle)];
  p.roulis = 0.035 * Math.sin(P * cycle);
  p.tangage = 0.015 * Math.sin(P * 2 * cycle + 1);
  p.pattes = six(SOLC).map(([x, , z], i) => {
    const d = ((i % 3) + (i < 3 ? 0 : 1)) % 2 ? 0.5 : 0;
    const f = pied(cycle, d + (i % 3) * 0.03, FOULEE_C, 0.56);
    return [x + f.x, f.sol ? 0 : 0.09 * Math.sin(Math.PI * f.f), z];
  });
  return p;
}
/** Saut : il se ramasse, ses grandes pattes se détendent d'un coup, il ouvre les ailes, retombe et amortit. Durée : 3 s. */
export const SAUT = { duree: 3, longueur: 3.4 };
const saut = (t: number) => { const f = (t % SAUT.duree) / SAUT.duree; return { f, ramasse: doux(f / 0.3) * (1 - doux((f - 0.33) / 0.04)), v: Math.min(1, Math.max(0, (f - 0.35) / 0.42)), amorti: f > 0.77 ? Math.exp(-(f - 0.77) * 22) * Math.sin((f - 0.77) * 60) : 0 }; };
export const criquetAvance = (t: number): number => (Math.floor(t / SAUT.duree) + saut(t).v) * SAUT.longueur;
export function criquetSaut(t: number): PoseI {
  const p = criquetRepos(t);
  const { ramasse: r, v, amorti } = saut(t);
  const vol = v > 0 && v < 1;
  const y = 4 * 0.95 * v * (1 - v);
  p.corps = [-0.07 * r, HAUT - 0.11 * r + y - 0.13 * Math.max(0, amorti), 0];
  p.tangage = 0.2 * r + (vol ? 0.42 * (1 - 2 * v) * doux(v * 8) * doux((1 - v) * 6) : 0) + 0.1 * amorti;
  p.roulis = 0;
  const a = vol ? doux(v * 9) * doux((1 - v) * 5) : 0;
  const M = repereI(p);
  p.pattes = six(SOLC).map((s, i) => {
    const j = i % 3;
    const z = i < 3 ? 1 : -1;
    const libre = M(j === 2 ? [-0.86, -0.12, 0.13 * z] : j === 0 ? [0.36, -0.27, 0.12 * z] : [0.0, -0.31, 0.15 * z]);
    return entre(s, libre, a);
  });
  p.ailes = vol ? doux((v - 0.06) * 8) * doux((0.97 - v) * 6) : 0;
  p.ant = p.ant.map((x, i) => x * (1 - a) - (i % 2 ? 0 : 0.9 * a)) as PoseI['ant'];
  p.ventre *= 1 - a;
  return p;
}
export function criquet(q: PoseI, t = 0): Pliage {
  const p = new Pliage();
  const M = repereI(q);
  const [V, S, C, R] = [0x8f9a4a, 0x7b853c, 0xc9c07a, 0xa8553a];
  const g = 1 + 0.05 * q.ventre;
  // L'abdomen : huit segments qui coulissent l'un dans l'autre quand il respire.
  const seg: P3[][] = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const x = -0.62 + 0.62 * u * (1 - 0.02 * q.ventre);
    const r = 0.034 + 0.066 * Math.sin(Math.min(1, u * 1.15) * 1.57);
    seg.push(tour(x, 0.01 + r * 0.95, 0.01 - r * 1.05 * g, r * 0.86, M));
    if (i < 8) seg.push(tour(x + 0.062, 0.01 + r * 1.05 + 0.004, 0.01 - r * 1.12 * g, r * 0.95, M));
  }
  chaine(p, seg, (i, k) => (k === 3 || k === 4 ? C : i % 2 ? 0x5f682f : (k === 2 || k === 5 ? V : S)), M([-0.68, 0.03, 0]));
  // Le thorax, puis le pronotum : un bouclier en selle, avec sa carène.
  chaine(p, [tour(-0.06, 0.1, -0.1, 0.09, M), tour(0.06, 0.13, -0.125, 0.105, M), tour(0.2, 0.13, -0.12, 0.1, M), tour(0.3, 0.1, -0.09, 0.075, M)], (_, k) => (k === 3 || k === 4 ? C : S));
  const SEL: Demi = [[0, 1], [0.62, 0.62], [1, 0.1], [0.98, -0.6], [0.86, -0.62]];
  const pro = [[0.03, 0.15, -0.0, 0.092], [0.12, 0.165, -0.05, 0.112], [0.2, 0.15, -0.06, 0.108], [0.25, 0.165, -0.055, 0.112], [0.33, 0.15, -0.04, 0.098]].map(([x, h, b, l]) => boucle(p, tour(x, h, b, l, M, SEL)));
  for (let i = 0; i < 4; i++) coudre(p, pro[i], pro[i + 1], (k) => (k === 0 || k === 7 ? 0xa3ad58 : i === 1 ? S : V), i);
  // La tête : haute, le front fuyant, deux gros yeux.
  const T = (v: P3): P3 => { const [c, s] = [Math.cos(q.tete), Math.sin(q.tete)]; return M([0.32 + (v[0] - 0.32) * c + v[2] * s, v[1], v[2] * c - (v[0] - 0.32) * s]); };
  chaine(p, [tour(0.31, 0.11, -0.1, 0.07, T), tour(0.36, 0.14, -0.12, 0.084, T), tour(0.42, 0.125, -0.13, 0.076, T), tour(0.455, 0.06, -0.14, 0.05, T)], (i, k) => (i === 2 && (k === 0 || k === 7) ? 0xa3ad58 : k === 3 || k === 4 ? C : V), undefined, T([0.462, -0.05, 0]));
  for (const z of COTES) {
    const E = (r: number, l: number) => anneau([0.385, 0.075, l * z], [0.15, 0.1, z], r * 0.8, r, 6).map(T);
    p.tendre([E(0.042, 0.07), E(0.03, 0.094), [T([0.389, 0.078, 0.101 * z])]], (_, k) => nuance(0x3b2a1e, k % 2 ? 1.5 : 1));
    // Mandibules et palpes
    p.tendre([[T([0.42, -0.12, 0.03 * z]), T([0.44, -0.12, 0.012 * z]), T([0.41, -0.12, 0.01 * z])], [T([0.43 + 0.006 * Math.sin(t * 6), -0.175, 0.016 * z])]], 0x6b5a2e);
    // Antennes : souples, chaque article suit le précédent.
    const [a, b] = z > 0 ? [q.ant[0], q.ant[1]] : [q.ant[2], q.ant[3]];
    let o: P3 = [0.43, 0.1, 0.032 * z];
    const A: P3[] = [o];
    for (let i = 0; i < 6; i++) { const an = 0.85 - i * 0.16 + a * 0.22 + a * i * 0.035; o = plus(o, [Math.cos(an) * 0.075, Math.sin(an) * 0.075, (0.018 + 0.012 * i * (0.4 + b)) * z]); A.push(o); }
    p.membre(A.map(T), A.map((_, i) => [0.0105 - i * 0.0014, 0.0105 - i * 0.0014]), (i) => (i % 2 ? S : 0x55602a), 4, false);
    // Les ailes : l'élytre se soulève, et dessous l'aile membraneuse s'ouvre en éventail — un vrai pliage.
    const w = q.ailes;
    const bat = Math.sin(t * 34) * 0.3 * w;
    const o0: P3 = [0.1, 0.12, 0.05 * z];
    const D = (l: number, an: number, h: number): P3 => M([o0[0] - Math.cos(an) * l, o0[1] + h, o0[2] + Math.sin(an) * l * z]);
    const e = w * 1.15;
    p.tendre([[D(0, 0, 0), D(0.06, -0.55, 0.02), D(0.09, 0.85 + e * 0.2, -0.06)], [D(0.36, e - 0.15, 0.0 + w * 0.12), D(0.36, e + 0.0, 0.026 + w * 0.12), D(0.37, e + 0.24, -0.05 + w * 0.1)], [D(0.68, e - 0.1, -0.035 + w * 0.2), D(0.68, e - 0.05, -0.02 + w * 0.2), D(0.67, e + 0.1, -0.075 + w * 0.18)], [D(0.8, e - 0.03, -0.06 + w * 0.22)]], (i, k) => nuance(0x7d7440, [1.08, 0.86, 0.96][k] * (i % 2 ? 0.95 : 1)), [true, false]);
    const n = 9;
    const F = (r: number, pl: number): P3[] => Array.from({ length: n }, (_, i) => { const u = i / (n - 1); const an = w * (0.35 + u * 1.35); return D(r * (1 - 0.25 * u * w), an, -0.03 + w * (0.1 + bat * r * 1.6 + (i % 2 ? pl : -pl))); });
    const [f0, f1] = [boucle(p, F(0.3, 0.012)), boucle(p, F(0.62, 0.02))];
    const c0 = p.point(D(0.02, 0, -0.03));
    for (let i = 0; i < n - 1; i++) { const c = nuance(0xd9a184, i % 2 ? 0.92 : 1.06); p.tri(c0, f0[i], f0[i + 1], c); p.tri(f0[i], f1[i], f0[i + 1], c); p.tri(f0[i + 1], f1[i], f1[i + 1], c); }
  }
  [0, 1, 2, 3, 4, 5].forEach((i) => {
    const j = i % 3;
    const z = i < 3 ? 1 : -1;
    const h = M([HC[j][0], HC[j][1], HC[j][2] * z]);
    if (j < 2) patte(p, h, q.pattes[i], [0.19, 0.22], [0.025, 0.017, 0.012], [j ? -0.2 : 0.2, 1, 0.25 * z], z, S, 0.05);
    else {
      // La patte du saut : un fémur en fuseau, un tibia épineux.
      const t1 = q.pattes[i];
      const tal = plus(t1, [0, 0.02, 0]);
      const pole: P3 = [-0.25, 1, 0.12 * z];
      const [ge, ta] = plier(h, tal, 0.47, 0.49, pole);
      const cote = charniere(h, ge, pole, [0, 0, z]);
      const f = membre(p, null, [h, ge, ta, plus(ta, [-0.1, -0.012, 0.01 * z])], [
        { os: 0, t: 0, l: 0.026, e: 0.036 }, { os: 0, t: 0.14, l: 0.04, e: 0.068 }, { os: 0, t: 0.36, l: 0.043, e: 0.076 }, { os: 0, t: 0.66, l: 0.03, e: 0.045 }, { os: 0, t: 0.88, l: 0.021, e: 0.025 }, { os: 0, t: 1, l: 0.024, e: 0.029 },
        { os: 1, t: 0.1, l: 0.016, e: 0.018 }, { os: 1, t: 0.5, l: 0.013, e: 0.014 }, { os: 1, t: 0.92, l: 0.013, e: 0.015 }, { os: 1, t: 1, l: 0.014, e: 0.015 }, { os: 2, t: 0.5, l: 0.012, e: 0.009 }, { os: 2, t: 1, l: 0.006, e: 0.004 },
      ], { cote, sens: z }, (s, k) => (s > 5 ? nuance(R, k % 2 ? 1.05 : 0.9) : s === 5 ? 0x4b4a26 : nuance(k === 1 || k === 2 ? V : S, s % 2 ? 1 : 1.07)), 6, 0.5);
      fermer(p, f, R);
      for (let e = 0; e < 5; e++) { const o = entre(ge, ta, 0.4 + e * 0.12); p.tendre([[plus(o, cote, 0.008), plus(o, cote, -0.008), plus(o, [0.012, 0.012, 0])], [plus(o, [-0.03, 0.012, 0])]], 0x4b2f20); }
    }
    if (q.pattes[i][1] < 0.02) p.appuis.push(q.pattes[i]);
  });
  p.os.push([M([-0.6, 0, 0]), M([0, 0, 0])], [M([0, 0, 0]), M([0.3, 0, 0])], [M([0.3, 0, 0]), T([0.42, 0, 0])]);
  p.centre = M([-0.02, 0, 0]);
  p.place = { tronc: M, tete: T, cou: [] };
  p.masse = 0.9;
  return p;
}

// --- L'abeille ---
const HA: P3[] = [[0.13, -0.1, 0.06], [0.04, -0.12, 0.07], [-0.05, -0.1, 0.065]];
const SOLA: P3[] = [[0.3, 0, 0.17], [0.05, 0, 0.25], [-0.26, 0, 0.2]];
/** Vol : le corps se balance, les pattes pendent et suivent avec retard, l'abdomen compense. */
export function abeilleVol(t: number): PoseI {
  const p: PoseI = { corps: [0.09 * souffle(t * 1.1, 1), 0.62 + 0.06 * souffle(t * 1.6, 2), 0.09 * souffle(t * 1.2, 3)], tangage: 0.24 - 0.12 * Math.cos(t * 1.1 + 1.7), roulis: 0.16 * souffle(t * 1.2, 4), pattes: [], ailes: 1, ventre: souffle(t * 1.4, 5), ant: antennes(t * 1.3), tete: 0.16 * souffle(t * 0.9, 6) };
  const M = repereI(p);
  p.pattes = six([[0.18, -0.26, 0.11], [0.0, -0.33, 0.15], [-0.24, -0.33, 0.12]]).map((v, i) => plus(M(v), [0.03 * souffle(t * 1.1 - 0.7, i), 0.015 * souffle(t * 1.6 - 0.5, i + 3), 0.03 * souffle(t * 1.2 - 0.7, i + 6)]));
  return p;
}
export const FOULEE_A = 0.22;
export function abeillePosee(cycle: number, t: number, marche: number): PoseI {
  const P = Math.PI * 2;
  const p: PoseI = { corps: [0.008 * souffle(t, 2), 0.245 + 0.006 * Math.sin(P * 2 * cycle), 0.01 * Math.sin(P * cycle)], tangage: 0.05 + 0.02 * souffle(t * 0.8, 1), roulis: 0.03 * Math.sin(P * cycle), pattes: [], ailes: 0, ventre: Math.sin(t * 5), ant: antennes(t * 1.8), tete: 0.2 * souffle(t * 0.9, 6) };
  p.pattes = six(SOLA).map(([x, , z], i) => { const f = pied(cycle, ((i % 3) + (i < 3 ? 0 : 1)) % 2 ? 0.5 : 0, FOULEE_A, 0.56); return [x + f.x * marche, f.sol ? 0 : 0.06 * Math.sin(Math.PI * f.f) * marche, z]; });
  if (!marche) {
    // Toilette : elle frotte ses deux pattes avant l'une contre l'autre, puis passe sur ses antennes.
    const k = doux(souffle(t * 0.6, 3) * 3 + 0.3);
    for (const i of [0, 3]) { const z = i ? -1 : 1; p.pattes[i] = entre(p.pattes[i], [0.42 + 0.03 * Math.sin(t * 9 + z), 0.17 + 0.05 * Math.sin(t * 2.2), 0.02 * z], k); }
    p.tangage += 0.06 * k;
  }
  return p;
}
export function abeille(q: PoseI, t = 0): Pliage {
  const p = new Pliage();
  const M = repereI(q);
  const [J, N] = [0xd9a23a, 0x3a2a1c];
  const D: Demi = [[0, 1], [0.55, 0.84], [0.95, 0.32], [0.95, -0.32], [0.55, -0.84], [0, -1]];
  // L'abdomen pend de la taille ; ses anneaux coulissent.
  const ab = (v: P3): P3 => { const an = 0.22 + 0.07 * q.ventre; const [x, y] = [v[0] + 0.14, v[1]]; return M([-0.14 + x * Math.cos(an) - y * Math.sin(an), y * Math.cos(an) + x * Math.sin(an), v[2]]); };
  const r = [0.028, 0.085, 0.128, 0.142, 0.14, 0.122, 0.088, 0.045];
  const x = [-0.15, -0.185, -0.25, -0.32, -0.39, -0.455, -0.515, -0.56];
  const rg: P3[][] = [];
  r.forEach((a, i) => { rg.push(tour(x[i], a, -a, a, ab, D)); if (i > 0 && i < 7) rg.push(tour(x[i] - 0.014, a * 0.94, -a * 0.94, a * 0.94, ab, D)); });
  chaine(p, rg, (i, k) => (i < 1 ? N : Math.floor((i + 1) / 2) % 2 ? nuance(J, k % 2 ? 1.05 : 0.95) : N), ab([-0.13, 0, 0]), ab([-0.61, -0.005, 0]));
  // Le thorax : une boule de poils, en pans hérissés.
  const th = anneauxVelus(M);
  chaine(p, th, (i, k) => ({ c: nuance(0xc58c2c, (i + k) % 2 ? 1.12 : 0.9), m: 'poil', n: 4 }), M([-0.15, 0.0, 0]), M([0.2, 0.0, 0]));
  const T = (v: P3): P3 => { const [c, s] = [Math.cos(q.tete), Math.sin(q.tete)]; return M([0.2 + (v[0] - 0.2) * c + v[2] * s, v[1], v[2] * c - (v[0] - 0.2) * s]); };
  chaine(p, [tour(0.195, 0.05, -0.05, 0.05, T, D), tour(0.24, 0.095, -0.1, 0.112, T, D), tour(0.3, 0.085, -0.12, 0.1, T, D), tour(0.335, 0.03, -0.13, 0.055, T, D)], (i, k) => (i === 2 && k > 2 && k < 7 ? J : nuance(N, k % 2 ? 1.2 : 1)), undefined, T([0.342, -0.06, 0]));
  p.tendre([[T([0.32, -0.12, 0.02]), T([0.32, -0.12, -0.02]), T([0.3, -0.12, 0])], [T([0.315, -0.19, 0])]], 0x6b4522);
  const phase = t * 24;
  for (const z of COTES) {
    const E = (a: number, b: number, l: number) => anneau([0.268, 0.005, l * z], [0.45, 0, z], a, b, 6).map(T);
    p.tendre([E(0.04, 0.074, 0.094), E(0.026, 0.052, 0.118), [T([0.273, 0.005, 0.126 * z])]], (_, k) => nuance(NOIR, k % 2 ? 2.4 : 1.2));
    const [a, b] = z > 0 ? [q.ant[0], q.ant[1]] : [q.ant[2], q.ant[3]];
    p.membre([[0.325, 0.03, 0.022 * z], [0.385, 0.1 + 0.015 * a, 0.05 * z], [0.43 + 0.01 * b, 0.075 + 0.02 * a, 0.068 * z], [0.485 + 0.012 * b, 0.025 + 0.035 * a, (0.08 + 0.012 * b) * z]].map((v) => T(v as P3)), [[0.009, 0.009], [0.01, 0.01], [0.009, 0.009], [0.006, 0.006]], N, 4, false);
    // Les ailes tournent sur elles-mêmes à chaque battement : c'est ce qui les porte. Battement réel : 230 par seconde, ralenti ici.
    const v = q.ailes;
    const batt = v * (0.35 + 0.95 * Math.sin(phase)) + (1 - v) * 0.22;
    const tors = v * 0.75 * Math.cos(phase);
    const fl = (v ? 1.5 : 0.42) + v * 0.12 * Math.sin(phase * 0.5);
    const W = (o: P3, s: number, c: number): P3 => {
      // s : le long de l'aile, c : vers l'arrière
      const y = Math.sin(batt) * s - Math.sin(tors) * c;
      const l = Math.cos(batt) * s;
      const cc = c * Math.cos(tors);
      return M([o[0] - Math.cos(fl) * l - Math.sin(fl) * cc, o[1] + y, o[2] + (Math.sin(fl) * l - Math.cos(fl) * cc) * z]);
    };
    const aile = (o: P3, k: number, c0: number) => {
      const P = (s: number, c: number) => p.point(W(o, s * k, c * k));
      const [A, B, C, Dd, Ee, F, G] = [P(0, 0), P(0.2, -0.03), P(0.42, -0.02), P(0.52, 0.06), P(0.46, 0.14), P(0.26, 0.17), P(0.2, 0.07)];
      [[A, B, G], [B, C, G], [C, Dd, G], [Dd, Ee, G], [Ee, F, G], [F, A, G]].forEach(([i, j, m], n) => p.tri(i, j, m, nuance(c0, n % 2 ? 0.93 : 1.02)));
    };
    aile([0.05, 0.11, 0.045 * z], 1, 0xeef0ea);
    aile([-0.02, 0.1, 0.05 * z], 0.7, 0xdfe4de);
  }
  [0, 1, 2, 3, 4, 5].forEach((i) => {
    const j = i % 3;
    const z = i < 3 ? 1 : -1;
    patte(p, M([HA[j][0], HA[j][1], HA[j][2] * z]), q.pattes[i], [0.14 + j * 0.02, 0.16 + j * 0.03], [0.021, 0.017 + (j === 2 ? 0.007 : 0), 0.013 + (j === 2 ? 0.009 : 0)], [j === 2 ? -0.5 : 0.35 - 0.3 * j, 0.8, 0.7 * z], z, N, 0.045);
    if (q.pattes[i][1] < 0.02) p.appuis.push(q.pattes[i]);
  });
  p.os.push([ab([-0.55, 0, 0]), ab([-0.15, 0, 0])], [M([-0.15, 0, 0]), M([0.18, 0, 0])], [M([0.18, 0, 0]), T([0.3, -0.02, 0])]);
  if (!p.appuis.length) p.portance = 1;
  p.centre = M([-0.06, 0, 0]);
  p.place = { tronc: M, tete: T, cou: [] };
  p.masse = 0.9;
  return p;
}
function anneauxVelus(M: (v: P3) => P3): P3[][] {
  return [[-0.12, 0.09], [-0.07, 0.142], [0.0, 0.165], [0.08, 0.158], [0.14, 0.12], [0.18, 0.07]].map(([x, r], i) => anneau([x, 0.0, 0], [1, 0, 0], r, r * 0.98, 14, 0.9, i % 2 ? 0 : 1).map(M));
}
