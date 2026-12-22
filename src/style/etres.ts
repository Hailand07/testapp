import type { Os, P3, Piece } from './enveloppe';

/** Les êtres de la planche : leurs os (m), et ce qui les couvre. Avant : +x ; haut : +y ; gauche et droite : z. */
export interface Etre {
  nom: string;
  pieces: Piece[];
  /** Os visibles dans l'œil des lois. */
  os: Os[];
}

const os = (a: P3, b: P3, ra: number, rb = ra): Os => ({ a, b, ra, rb });
const suite = (pts: P3[], rayons: number[]): Os[] => pts.slice(1).map((p, i) => os(pts[i], p, rayons[i], rayons[i + 1]));
const ENCRE = 0x1d1a18;

/** Quatre pattes en marche : `pas` décale chaque pied. */
export function lion(male = true): Etre {
  const patteAv = (z: number, pas: number): Os[] => suite([[0.42, 0.84, z * 0.85], [0.36 + pas * 0.35, 0.54, z], [0.42 + pas, 0.2 + Math.max(0, -pas) * 0.2, z], [0.42 + pas, 0.065, z], [0.55 + pas, 0.055, z]], [0.15, 0.095, 0.062, 0.062, 0.06]);
  const patteAr = (z: number, pas: number): Os[] => suite([[-0.62, 0.84, z * 0.8], [-0.46 + pas * 0.5, 0.5, z], [-0.76 + pas, 0.29, z], [-0.7 + pas, 0.065, z], [-0.58 + pas, 0.055, z]], [0.2, 0.12, 0.055, 0.055, 0.057]);
  const corps = [
    ...suite([[-0.62, 0.9, 0], [-0.12, 0.86, 0], [0.4, 0.88, 0], [0.76, 1.07, 0], [0.98, 1.17, 0]], [0.21, 0.205, 0.26, 0.17, 0.15]),
    os([0.98, 1.16, 0], [1.2, 1.09, 0], 0.13, 0.085),
    os([1.02, 1.09, 0], [1.17, 1.03, 0], 0.08, 0.06),
    ...patteAv(0.15, 0.2), ...patteAv(-0.15, -0.14), ...patteAr(0.14, -0.16), ...patteAr(-0.14, 0.16),
  ];
  const queue = suite([[-0.8, 0.96, 0], [-1.02, 0.84, 0.02], [-1.17, 0.6, 0.05], [-1.3, 0.46, 0.08], [-1.46, 0.46, 0.1]], [0.04, 0.03, 0.025, 0.022, 0.022]);
  const oreilles = [0.1, -0.1].map((z) => os([0.92, 1.3, z], [0.91, 1.34, z * 1.15], 0.05, 0.042));
  const pieces: Piece[] = [
    { os: [...corps, ...queue], couleur: 0xc99a5b, maille: 0.024, fonte: 0.09, robe: [['p.y < 0.72 && p.x > -0.55 && p.x < 0.32 && p.y > 0.6 - abs(p.x) * 0.1', 0xdcb983], ['p.x > 1.02 && p.y < 1.1 - (1.24 - p.x) * 0.55', 0xe2c79a]] },
    { os: oreilles, couleur: 0xb98a4e, maille: 0.015 },
    { os: [os([-1.45, 0.46, 0.1], [-1.58, 0.44, 0.11], 0.052, 0.02)], couleur: 0x4a3020, maille: 0.013 },
    { os: [os([1.275, 1.12, 0], [1.27, 1.11, 0], 0.03, 0.022)], couleur: ENCRE, maille: 0.009, sansTrait: true },
    { os: [0.088, -0.088].map((z) => os([1.105, 1.195, z], [1.11, 1.195, z], 0.02)), couleur: ENCRE, maille: 0.006, fonte: 0.001, sansTrait: true },
  ];
  if (male) pieces.push({
    os: [os([0.86, 1.2, 0], [0.7, 1.12, 0], 0.22, 0.29), os([0.7, 1.1, 0], [0.5, 0.92, 0], 0.27, 0.24), os([0.86, 1.0, 0], [0.68, 0.74, 0], 0.17, 0.15)],
    couleur: 0x6b4226, maille: 0.022, fonte: 0.12,
    // Des mèches couchées vers l'arrière.
    relief: ([x, y, z]) => 0.028 * Math.sin(9 * Math.atan2(z, y - 1.05) + x * 26) + 0.012 * Math.sin(x * 60 + y * 30),
  });
  return { nom: 'Lion', pieces, os: [...corps, ...queue] };
}

export function gazelle(tete: 'haute' | 'boit' = 'haute', cornes = true): Etre {
  const patteAv = (z: number, pas: number): Os[] => suite([[0.25, 0.62, z * 0.9], [0.23 + pas * 0.3, 0.42, z], [0.25 + pas, 0.22, z], [0.25 + pas, 0.03, z]], [0.062, 0.03, 0.019, 0.02]);
  const patteAr = (z: number, pas: number): Os[] => suite([[-0.33, 0.62, z * 0.8], [-0.24 + pas * 0.4, 0.44, z], [-0.41 + pas, 0.27, z], [-0.37 + pas, 0.03, z]], [0.095, 0.045, 0.02, 0.02]);
  const h = tete === 'haute';
  const nuque: P3 = h ? [0.5, 1.0, 0] : [0.67, 0.3, 0];
  const nez: P3 = h ? [0.69, 0.92, 0] : [0.77, 0.12, 0];
  const cou: P3 = h ? [0.39, 0.8, 0] : [0.5, 0.52, 0];
  const corps = [
    ...suite([[-0.33, 0.68, 0], [-0.05, 0.65, 0], [0.24, 0.66, 0], cou, nuque], [0.125, 0.122, 0.135, 0.068, 0.052]),
    os(nuque, nez, 0.058, 0.028),
    ...patteAv(0.07, h ? 0 : 0.09), ...patteAv(-0.07, h ? 0.07 : -0.05), ...patteAr(0.075, -0.05), ...patteAr(-0.075, 0.07),
    os([-0.44, 0.74, 0], [-0.5, 0.62, 0], 0.024, 0.014),
  ];
  // Direction du front : les cornes et les oreilles suivent la tête.
  const f = (dx: number, dy: number, z: number): P3 => (h ? [nuque[0] + dx, nuque[1] + dy, z] : [nuque[0] + dy * 0.94 - dx * 0.2, nuque[1] + dy * 0.35 - dx * 0.9, z]);
  const pieces: Piece[] = [
    {
      os: corps, couleur: 0xc48a52, maille: 0.012, fonte: 0.05,
      robe: [['p.y > 0.5 && p.y < 0.6 - p.x * 0.06 && p.x < 0.36', 0xf2e9d8], ['length((p.xy - vec2(-0.5, 0.66)) * vec2(1.0, 0.85)) < 0.115', 0xf0e6d4], ['abs(p.y - 0.618 + p.x * 0.07 + p.x * p.x * 0.2) < 0.026 * (1.0 - p.x * p.x * 9.0)', 0x3a261a]],
    },
    { os: [0.045, -0.045].map((z) => os(f(-0.03, 0.045, z), f(-0.1, 0.09, z * 2.3), 0.022, 0.009)), couleur: 0xb67d48, maille: 0.008, fonte: 0.002 },
    { os: [0.044, -0.044].map((z) => os(f(0.045, 0.012, z), f(0.05, 0.012, z), 0.014)), couleur: ENCRE, maille: 0.005, fonte: 0.001, sansTrait: true },
    { os: [os(nez, nez, 0.021)], couleur: 0x3a261a, maille: 0.007, sansTrait: true },
  ];
  if (cornes) pieces.push({ os: [1, -1].flatMap((c) => suite([f(0.01, 0.045, 0.026 * c), f(-0.03, 0.14, 0.05 * c), f(-0.075, 0.23, 0.065 * c), f(-0.055, 0.32, 0.045 * c)], [0.016, 0.014, 0.01, 0.005])), couleur: 0x33261e, maille: 0.0075, fonte: 0.006 });
  return { nom: 'Gazelle', pieces, os: corps };
}

export interface Pose {
  bassin: P3;
  poitrine: P3;
  tete: P3;
  genoux: [P3, P3];
  pieds: [P3, P3];
  coudes: [P3, P3];
  mains: [P3, P3];
}
export interface Allure {
  peau: number;
  cheveux: number;
  habit: number;
  coiffure: 'courte' | 'longue' | 'boule';
  barbe?: boolean;
  /** Bas du vêtement (m), debout seulement. */
  ourlet?: number;
  carrure?: number;
}

export const DEBOUT: Pose = {
  bassin: [0, 0.93, 0], poitrine: [0.02, 1.26, 0], tete: [0.04, 1.58, 0],
  genoux: [[0.05, 0.5, 0.1], [0.02, 0.5, -0.1]], pieds: [[-0.02, 0.05, 0.12], [0.02, 0.05, -0.12]],
  coudes: [[0.02, 1.08, 0.27], [-0.03, 1.08, -0.27]], mains: [[0.2, 0.93, 0.27], [0.06, 0.84, -0.27]],
};
export const LANCE: Pose = { ...DEBOUT, coudes: [[0.12, 1.12, 0.29], [-0.03, 1.08, -0.27]], mains: [[0.31, 1.22, 0.29], [0.05, 0.84, -0.28]], genoux: [[0.14, 0.51, 0.1], [-0.03, 0.5, -0.1]], pieds: [[0.16, 0.05, 0.12], [-0.13, 0.05, -0.12]] };
export const ACCROUPI: Pose = {
  bassin: [-0.18, 0.34, 0], poitrine: [0.05, 0.67, 0], tete: [0.18, 0.96, 0],
  genoux: [[0.24, 0.5, 0.17], [0.2, 0.42, -0.17]], pieds: [[0.06, 0.05, 0.15], [0.02, 0.05, -0.15]],
  coudes: [[0.28, 0.6, 0.23], [0.24, 0.56, -0.23]], mains: [[0.5, 0.56, 0.12], [0.5, 0.5, -0.1]],
};
export const ASSIS: Pose = {
  bassin: [-0.05, 0.13, 0], poitrine: [-0.02, 0.48, 0], tete: [0.05, 0.79, 0],
  genoux: [[0.3, 0.27, 0.24], [0.3, 0.25, -0.24]], pieds: [[0.36, 0.05, -0.06], [0.42, 0.05, 0.08]],
  coudes: [[0.12, 0.33, 0.27], [0.12, 0.33, -0.27]], mains: [[0.33, 0.33, 0.19], [0.33, 0.33, -0.19]],
};

export function humain(p: Pose, a: Allure): Etre {
  const c = a.carrure ?? 1;
  const cote = [1, -1] as const;
  const epaule = (s: number): P3 => [p.poitrine[0], p.poitrine[1] + 0.1, 0.17 * c * s];
  const hanche = (s: number): P3 => [p.bassin[0], p.bassin[1] - 0.02, 0.085 * s];
  const cou: P3 = [p.poitrine[0] + (p.tete[0] - p.poitrine[0]) * 0.45, p.poitrine[1] + 0.17, 0];
  const [tx, ty] = p.tete;
  const membres = cote.flatMap((s, i) => [
    ...suite([hanche(s), p.genoux[i], p.pieds[i]], [0.088, 0.058, 0.036]),
    os(p.pieds[i], [p.pieds[i][0] + 0.15, p.pieds[i][1] - 0.012, p.pieds[i][2] * 1.12], 0.042, 0.031),
    ...suite([epaule(s), p.coudes[i], p.mains[i]], [0.056 * c, 0.042, 0.03]),
    os(p.mains[i], [p.mains[i][0] + 0.045, p.mains[i][1] - 0.02, p.mains[i][2]], 0.035, 0.028),
  ]);
  const tronc = [
    os(p.bassin, p.poitrine, 0.125, 0.13),
    os(epaule(0.45), epaule(-0.45), 0.105 * c),
    os([p.poitrine[0], p.poitrine[1] + 0.08, 0], cou, 0.075, 0.052), os(cou, [tx - 0.02, ty - 0.08, 0], 0.05),
  ];
  const tete = [os([tx - 0.012, ty + 0.035, 0], [tx + 0.022, ty - 0.045, 0], 0.1, 0.077), os([tx + 0.076, ty + 0.012, 0], [tx + 0.1, ty - 0.024, 0], 0.013, 0.02), os([tx + 0.066, ty - 0.068, 0.016], [tx + 0.066, ty - 0.068, -0.016], 0.02)];
  const pieces: Piece[] = [
    { os: [...membres, ...tronc, ...tete], couleur: a.peau, maille: 0.0155, fonte: 0.045 },
    { os: cote.map((s) => os([tx + 0.071, ty + 0.014, 0.042 * s], [tx + 0.072, ty + 0.014, 0.043 * s], 0.0125)), couleur: ENCRE, maille: 0.0045, fonte: 0.001, sansTrait: true },
  ];
  // Le vêtement de peau : une enveloppe plus large sur le tronc et le haut des jambes.
  const assis = Math.abs(p.genoux[0][0] - p.bassin[0]) > 0.2;
  const habit = [os(p.bassin, p.poitrine, 0.158, 0.155), os(epaule(0.42), [p.bassin[0], p.bassin[1], 0.03], 0.118 * c, 0.15)];
  if (assis) habit.push(...cote.map((s, i) => os(hanche(s), [0, 1, 2].map((k) => hanche(s)[k] + (p.genoux[i][k] - hanche(s)[k]) * 0.62) as P3, 0.118, 0.098)));
  else habit.push(os(p.bassin, [p.bassin[0] + 0.02, (a.ourlet ?? 0.62) - 0.08, 0], 0.158, 0.205));
  pieces.push({ os: habit, couleur: a.habit, maille: 0.0155, fonte: 0.07, coupe: assis ? undefined : a.ourlet ?? 0.62 });
  const chev: Os[] = [os([tx - 0.035, ty + 0.055, 0], [tx - 0.04, ty + 0.01, 0], 0.102, 0.098)];
  if (a.coiffure === 'longue') chev.push(...suite([[tx - 0.06, ty + 0.02, 0], [tx - 0.1, ty - 0.12, 0], [tx - 0.13, ty - 0.29, 0]], [0.1, 0.085, 0.03]));
  if (a.coiffure === 'boule') chev.push(os([tx - 0.045, ty + 0.075, 0], [tx - 0.05, ty + 0.06, 0], 0.142));
  pieces.push({ os: chev, couleur: a.cheveux, maille: 0.0125, fonte: 0.05, relief: ([x, y, z]) => 0.004 * Math.sin(x * 90 + y * 40) * Math.cos(z * 80) });
  if (a.barbe) pieces.push({ os: [os([tx + 0.035, ty - 0.075, 0.03], [tx + 0.035, ty - 0.075, -0.03], 0.055), os([tx + 0.04, ty - 0.09, 0], [tx + 0.045, ty - 0.17, 0], 0.055, 0.018)], couleur: a.cheveux, maille: 0.011 });
  return { nom: 'Humain', pieces, os: [...membres.filter((_, i) => i % 6 !== 2 || true), os(p.bassin, p.poitrine, 0, 0), os(epaule(1), epaule(-1), 0, 0), os(p.poitrine, p.tete, 0, 0)] };
}

export function criquet(): Etre {
  const corps = [os([-0.5, 0.36, 0], [0.12, 0.4, 0], 0.06, 0.105), os([0.12, 0.4, 0], [0.34, 0.42, 0], 0.115, 0.1), os([0.34, 0.42, 0], [0.4, 0.33, 0], 0.095, 0.06)];
  const saut = [1, -1].flatMap((s) => suite([[0.0, 0.34, 0.1 * s], [-0.36, 0.74, 0.2 * s], [-0.52, 0.03, 0.22 * s], [-0.62, 0.02, 0.23 * s]], [0.066, 0.026, 0.013, 0.011]));
  const pattes = [1, -1].flatMap((s) => [0.1, 0.24].flatMap((x, i) => suite([[x, 0.33, 0.07 * s], [x + 0.05 + i * 0.1, 0.32, 0.21 * s], [x + 0.03 + i * 0.13, 0.02, 0.24 * s]], [0.022, 0.015, 0.01])));
  const ant = [1, -1].flatMap((s) => suite([[0.38, 0.49, 0.035 * s], [0.52, 0.64, 0.07 * s], [0.72, 0.68, 0.11 * s]], [0.01, 0.008, 0.006]));
  return {
    nom: 'Criquet', os: [...corps, ...saut, ...pattes, ...ant],
    pieces: [
      { os: [...corps, ...saut, ...pattes, ...ant], couleur: 0x8f9a4a, maille: 0.0115, fonte: 0.02, robe: [['p.y < 0.36 && p.y > 0.25 && p.x > -0.5 && p.x < 0.1 && abs(p.z) < 0.09', 0xc9c07a]] },
      { os: [os([0.12, 0.47, 0.03], [-0.68, 0.4, 0.045], 0.045, 0.02), os([0.12, 0.47, -0.03], [-0.68, 0.4, -0.045], 0.045, 0.02)], couleur: 0x6f7038, maille: 0.0115 },
      { os: [1, -1].map((s) => os([0.36, 0.46, 0.075 * s], [0.365, 0.44, 0.078 * s], 0.032)), couleur: ENCRE, maille: 0.008, fonte: 0.001, sansTrait: true },
    ],
  };
}

export function abeille(): Etre {
  const corps = [os([-0.42, 0.42, 0], [-0.2, 0.5, 0], 0.055, 0.16), os([-0.2, 0.5, 0], [-0.08, 0.52, 0], 0.16, 0.1), os([0.12, 0.54, 0], [0.16, 0.54, 0], 0.17), os([0.36, 0.5, 0], [0.38, 0.46, 0], 0.1, 0.085)];
  const pattes = [1, -1].flatMap((s) => [-0.02, 0.1, 0.22].flatMap((x, i) => suite([[x, 0.4, 0.09 * s], [x - 0.04 + i * 0.04, 0.28, 0.2 * s], [x - 0.14 + i * 0.05, 0.14, 0.17 * s]], [0.018, 0.015, 0.011])));
  const ant = [1, -1].flatMap((s) => suite([[0.42, 0.57, 0.04 * s], [0.5, 0.65, 0.07 * s], [0.6, 0.6, 0.1 * s]], [0.011, 0.009, 0.009]));
  return {
    nom: 'Abeille', os: [...corps, ...pattes, ...ant],
    pieces: [
      { os: [...corps, ...pattes, ...ant], couleur: 0xd09a35, maille: 0.0115, fonte: 0.03, robe: [['p.x < -0.03 && sin((p.x + 0.03 - p.y * 0.25) * 62.0) > 0.1', 0x3a2a1c], ['p.y < 0.34 || p.x > 0.27', 0x3a2a1c]] },
      { os: [1, -1].flatMap((s) => [os([0.1, 0.68, 0.06 * s], [-0.22, 0.94, 0.3 * s], 0.016, 0.07), os([0.04, 0.67, 0.06 * s], [-0.3, 0.76, 0.27 * s], 0.012, 0.05)]), couleur: 0xe6e8e4, maille: 0.0115, fonte: 0.01 },
      { os: [1, -1].map((s) => os([0.4, 0.52, 0.07 * s], [0.405, 0.48, 0.07 * s], 0.035)), couleur: ENCRE, maille: 0.008, fonte: 0.001, sansTrait: true },
    ],
  };
}

/** Un arbre : un tronc qui se divise, et du feuillage au bout des branches, là où il prend la lumière. */
export function arbre(h: number, parasol: boolean, tirage: () => number): Etre {
  const bois: Os[] = [];
  const feuilles: Os[] = [];
  const pousser = (a: P3, dir: P3, l: number, r: number, n: number): void => {
    const b: P3 = [a[0] + dir[0] * l, a[1] + dir[1] * l, a[2] + dir[2] * l];
    bois.push(os(a, b, r, r * 0.72));
    if (n === 0) {
      const f = h * (parasol ? 0.13 : 0.15) * (0.85 + 0.4 * tirage());
      if (parasol) feuilles.push(os([b[0] - f, b[1] + f * 0.22, b[2]], [b[0] + f, b[1] + f * 0.16, b[2] + f * 0.3], f * 0.44, f * 0.4));
      else feuilles.push(os(b, [b[0], b[1] + f * 0.5, b[2]], f * 1.05, f * 0.85));
      return;
    }
    const k = n === 2 ? 3 : 2;
    const d0 = tirage() * 6.28;
    for (let i = 0; i < k; i++) {
      const an = d0 + (i / k) * 6.28;
      const e = parasol ? 0.75 : 0.55;
      const d: P3 = [dir[0] * 0.6 + Math.cos(an) * e, dir[1], dir[2] * 0.6 + Math.sin(an) * e];
      const m = Math.hypot(...d);
      pousser(b, [d[0] / m, d[1] / m, d[2] / m], l * 0.72, r * 0.66, n - 1);
    }
  };
  pousser([0, -0.2, 0], [0.12, 0.99, 0], h * 0.38, h * 0.036, 2);
  return {
    nom: 'Arbre', os: bois,
    pieces: [
      { os: bois, couleur: 0x6b5138, maille: h * 0.011, fonte: h * 0.012 },
      { os: feuilles, couleur: parasol ? 0x7c8a4c : 0x66804a, maille: h * 0.019, fonte: h * 0.04, relief: ([x, y, z]) => h * 0.0055 * (Math.sin((x * 21) / h * 1.6) * Math.sin((z * 23) / h * 1.6) + Math.sin((y * 40 + x * 17) / h)) },
    ],
  };
}

/** Une touffe vue à l'échelle d'un insecte : des lames courbes, et une fleur au bout de la plus haute. */
export function touffe(fleur: boolean): Etre {
  const lames = [0, 1, 2, 3, 4].map((i) => { const a = i * 1.35; const h = 0.75 + 0.22 * ((i * 7) % 4); return suite([[Math.cos(a) * 0.07, -0.05, Math.sin(a) * 0.07], [Math.cos(a) * 0.12, h * 0.6, Math.sin(a) * 0.12], [Math.cos(a) * 0.34, h, Math.sin(a) * 0.34], [Math.cos(a) * 0.52, h * 0.93, Math.sin(a) * 0.52]], [0.034, 0.03, 0.018, 0.004]); }).flat();
  const pieces: Piece[] = [{ os: fleur ? [...lames, ...suite([[0, 0, 0], [0.03, 0.7, 0.02], [0, 1.2, 0.05]], [0.026, 0.02, 0.018])] : lames, couleur: 0x7f9148, maille: 0.013, fonte: 0.015 }];
  if (fleur) {
    pieces.push({ os: Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * 6.2832; return os([Math.cos(a) * 0.07, 1.25, 0.05 + Math.sin(a) * 0.07], [Math.cos(a) * 0.22, 1.29, 0.05 + Math.sin(a) * 0.22], 0.03, 0.05); }), couleur: 0xd8c4d6, maille: 0.012, fonte: 0.012 });
    pieces.push({ os: [os([0, 1.265, 0.05], [0, 1.28, 0.05], 0.075)], couleur: 0xcf9a3c, maille: 0.012 });
  }
  return { nom: 'Arbre', pieces, os: [] };
}
