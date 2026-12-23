import { accroupi, avantDe, coteDe, FOULEE, humain, marche, repos, type Allure, type Sq } from './humain';
import { croix, doux, entre, melanger, moins, nuance, Pliage, plus, souffle, unite, type P3 } from './pliage';

/**
 * Cinq apparences possibles du Marcheur (VISION §7 bis). Toutes ont le squelette et les gestes d'un humain ; aucune n'a sa matière.
 * Aucun affichage ici : une apparence rend des facettes, et dit pour chacune comment la montrer.
 */
export type Nom = 'ciel' | 'inacheve' | 'eclats' | 'astrolabe' | 'sylvestre';
/** Comment montrer une facette : peinte, ouverte sur le ciel, ou réduite à ses traits. */
export const PEINTE = 0, CIEL = 1, TRAITS = 2;
/** `retrait` : la facette rétrécit autour de son centre ; `pousse` : elle s'écarte du corps (m). */
export interface Rendu { genre: number; retrait: number; pousse: number }
/** Ce qu'il fait : chaque part va de 0 à 1. */
export interface Etat { marche: number; pouvoir: number; sommeil: number }
export interface Apparence {
  nom: Nom; titre: string; phrase: string;
  /** Agrandissement en hauteur et en largeur : il n'a pas les proportions des autres. */
  haut: number; large: number;
  corps(s: Sq, t: number, e: Etat): Pliage;
  rendus: Rendu[];
}

const h = (i: number): number => { const s = Math.sin(i * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
const lisse = (peau: number, plusDe: Partial<Allure> = {}): Allure => ({ peau, habit: peau, cheveux: peau, coiffure: 'courte', masse: 80, lisse: true, ...plusDe });
const milieu = (p: Pliage, i: number): P3 => { const f = p.facettes[i]; return [0, 1, 2].map((k) => (p.points[f.a][k] + p.points[f.b][k] + p.points[f.c][k]) / 3) as P3; };
const EVEIL: Etat = { marche: 0, pouvoir: 0, sommeil: 0 };
/** Le corps au repos sert de patron : chaque facette garde son numéro d'une pose à l'autre. */
const patron = (f: (s: Sq, t: number, e: Etat) => Pliage, r: (c: P3, i: number, p: Pliage) => Rendu): Rendu[] => {
  const p = f(repos(0), 0, EVEIL);
  return p.facettes.map((_, i) => r(milieu(p, i), i, p));
};
/** Le repère de la tête : avant, haut, côté. */
const tete = (s: Sq): ((x: number, y: number, z: number) => P3) => {
  const [a, c] = [avantDe(s.lacetT, s.leveT), coteDe(s.lacetT)];
  const u = unite(croix(c, a));
  return (x, y, z) => plus(plus(plus(s.tete, a, x), u, y), c, z);
};

function ciel(s: Sq): Pliage { return humain(s, lisse(0x0d1224)); }

const HOMME: Allure = { peau: 0x8a5a3c, cheveux: 0x2a201b, habit: 0xa8763f, coiffure: 'courte', masse: 72 };
function inacheve(s: Sq): Pliage { return humain(s, HOMME); }

function eclats(s: Sq): Pliage { return humain(s, lisse(0xf3efe6)); }

/** Un corps sans tête, un manteau, et au-dessus des épaules un cristal que des anneaux entourent. */
function astrolabe(s: Sq, t: number, e: Etat): Pliage {
  const p = humain(s, lisse(0x2c2d33, { sansTete: true }));
  const dort = e.sommeil;
  const H = tete(s);
  // Le manteau : une feuille plissée, ouverte devant, qui traîne derrière le pied le plus en retrait.
  const n = 15;
  const c = coteDe(s.lacetP);
  const arriere = Math.min(-0.2, s.chevilles[0][0] - 0.13, s.chevilles[1][0] - 0.13) * (1 - dort) - 0.13 * dort;
  const o = s.poitrine;
  const rang = (y: number, l: number, r: number, dx: number, plis: number): P3[] => Array.from({ length: n }, (_, j) => {
    const a = ((j / (n - 1)) * 1.24 + 0.38) * Math.PI;
    const k = 1 + (j % 2 ? -plis : plis);
    const onde = 0.012 * Math.sin(t * 1.6 + j * 0.9 + y * 3) * (1 - dort) * (1.4 - y);
    return [o[0] * (y / 1.3) + dx + Math.cos(a) * r * k + onde, y + (o[1] - 1.3) * Math.min(1, y / 1.3), o[2] * (y / 1.3) + Math.sin(a) * l * k * c[2]] as P3;
  });
  const R = [rang(1.475, 0.075, 0.075, 0, 0), rang(1.42, 0.2, 0.12, -0.01, 0.03), rang(1.3, 0.262, 0.17, -0.02, 0.04), rang(0.9, 0.3, 0.16, -0.05 + arriere * 0.25, 0.1), rang(0.5, 0.35, 0.16, arriere * 0.62, 0.15), rang(0.03, 0.4, 0.16, arriere * 0.95, 0.2)];
  const id = R.map((r) => r.map((q) => p.point(q)));
  for (let i = 0; i < id.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const k = nuance(0xe9e2d2, [1, 0.93][j % 2]);
    p.tri(id[i][j], id[i + 1][j], id[i][j + 1], k);
    p.tri(id[i][j + 1], id[i + 1][j], id[i + 1][j + 1], k);
  }
  // Le cristal.
  const v = t * 0.5 * (1 - dort);
  const m = 0.012 * souffle(t * 0.8) * (1 - dort);
  const eq = Array.from({ length: 5 }, (_, j) => p.point(H(Math.cos(v + j * 1.2566) * 0.078, 0.02 + m, Math.sin(v + j * 1.2566) * 0.078)));
  const [bas, haut] = [p.point(H(0, -0.1 + m, 0)), p.point(H(0, 0.15 + m, 0))];
  eq.forEach((a, j) => { const b = eq[(j + 1) % 5]; p.tri(bas, a, b, nuance(0xf6f1e4, 0.86)); p.tri(a, haut, b, 0xf6f1e4); });
  // Les anneaux : des bandes de papier à douze côtés. Ils s'ouvrent quand il use d'un pouvoir et se referment quand il dort.
  [0.17, 0.215, 0.26].forEach((r0, q) => {
    const r = r0 * (1 + 0.45 * e.pouvoir) * (1 - 0.45 * dort);
    const [a, b] = [t * (0.35 + 0.17 * q) * (1 - dort) + q * 1.1, 0.5 + q * 0.95];
    const N = 12;
    const P = (j: number, w: number): P3 => {
      const an = (j / N) * Math.PI * 2;
      const [x, y, z] = [Math.cos(an) * r, w, Math.sin(an) * r];
      const [y1, z1] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)];
      return H(x * Math.cos(a) + z1 * Math.sin(a), 0.02 + y1, -x * Math.sin(a) + z1 * Math.cos(a));
    };
    const B = Array.from({ length: N }, (_, j) => [p.point(P(j, -0.008)), p.point(P(j, 0.008))]);
    B.forEach(([x, y], j) => { const [z, w] = B[(j + 1) % N]; p.tri(x, y, z, 0xc8a45c); p.tri(y, w, z, 0xc8a45c); });
  });
  return p;
}

/** Mi-homme, mi-monde : la pierre aux pieds, l'écorce, la mousse, et une ramure à la place des cheveux. */
function sylvestre(s: Sq, t: number): Pliage {
  const p = humain(s, lisse(0x6d563f));
  const H = tete(s);
  for (const z of [1, -1]) {
    const f = (i: number) => 0.012 * souffle(t * 0.9, i + z);
    const bois: [P3[], number][] = [
      [[H(-0.01, 0.08, 0.045 * z), H(-0.05, 0.2, 0.13 * z), H(-0.03, 0.34, 0.2 * z), H(0.02, 0.5 + f(1), 0.21 * z)], 0.02],
      [[H(-0.05, 0.2, 0.13 * z), H(0.05, 0.27, 0.17 * z), H(0.09, 0.37 + f(2), 0.16 * z)], 0.013],
      [[H(-0.03, 0.34, 0.2 * z), H(-0.07, 0.42, 0.29 * z), H(-0.05, 0.53 + f(3), 0.33 * z)], 0.012],
      [[H(-0.04, 0.27, 0.165 * z), H(-0.02, 0.29, 0.27 * z), H(0.02, 0.36 + f(4), 0.33 * z)], 0.01],
    ];
    for (const [J, r] of bois) p.membre(J, J.map((_, i): [number, number] => { const k = r * (1 - i / J.length) + 0.003; return [k, k]; }), (i) => nuance(0x5b4632, 1 + 0.12 * (i % 2)), 4, false);
    bois.forEach(([J], b) => {
      for (let q = 0; q < 5; q++) {
        const c = entre(J[J.length - 2], J[J.length - 1], 0.25 + q * 0.19);
        const a = q * 2.4 + b;
        const d: P3 = [Math.cos(a) * 0.05, 0.022 + f(q + b) * 1.5, Math.sin(a) * 0.05];
        const w: P3 = [-Math.sin(a) * 0.017, 0.006, Math.cos(a) * 0.017];
        const m = plus(c, d, 0.5);
        p.pan([c, plus(m, w), plus(c, d), plus(m, w, -1)], nuance(0x7d9150, 0.85 + 0.1 * (q % 4)));
      }
    });
  }
  return p;
}

const plein: Rendu = { genre: PEINTE, retrait: 0, pousse: 0 };
export const APPARENCES: Apparence[] = [
  { nom: 'ciel', titre: 'Le Ciel inversé', phrase: 'Un corps ouvert sur le ciel. Le jour, on voit la nuit à travers lui ; la nuit, on y voit le jour.', haut: 1.16, large: 1.03, corps: ciel, rendus: patron(ciel, () => ({ genre: CIEL, retrait: 0, pousse: 0 })) },
  { nom: 'inacheve', titre: "L'Inachevé", phrase: "Une moitié d'homme, une moitié de traits : la matière d'un côté, les lois de l'autre.", haut: 1.08, large: 1.03, corps: inacheve, rendus: patron(inacheve, (c, i) => {
    // La frontière passe en biais ; ses facettes se détachent avant de disparaître.
    const d = -c[2] + (c[1] - 1.05) * 0.14 + (h(i) - 0.5) * 0.045;
    return d > 0.012 ? { genre: TRAITS, retrait: 0, pousse: 0 } : d > -0.03 ? { genre: PEINTE, retrait: 0.22, pousse: 0.012 + 0.03 * h(i + 5) } : plein;
  }) },
  { nom: 'eclats', titre: 'Les Éclats', phrase: "Des morceaux de papier blanc que rien n'attache. Ils respirent, et s'éparpillent quand il dort.", haut: 1.2, large: 1.06, corps: eclats, rendus: patron(eclats, (c, i) => ({ genre: PEINTE, retrait: 0.13 + 0.12 * h(i), pousse: 0.012 + 0.05 * h(i + 9) ** 3 + (c[1] > 1.3 && c[0] < 0 ? 0.05 * h(i + 3) ** 2 : 0) })) },
  { nom: 'astrolabe', titre: "L'Astrolabe", phrase: "Pas de visage : un cristal et des anneaux qui tournent comme des astres. Ils s'ouvrent quand il agit.", haut: 1.2, large: 1.05, corps: astrolabe, rendus: patron(astrolabe, () => plein) },
  { nom: 'sylvestre', titre: 'Le Sylvestre', phrase: "Mi-homme, mi-monde : la pierre aux pieds, l'écorce, la mousse, et une ramure sur la tête.", haut: 1.16, large: 1.05, corps: sylvestre, rendus: patron(sylvestre, () => plein) },
];
/** Les couleurs du Sylvestre montent du sol vers le ciel ; `null` : garder celle de la facette. */
const PATRON_S = sylvestre(repos(0), 0);
const NU_S = humain(repos(0), lisse(0)).facettes.length;
export function teinteSylvestre(i: number): number | null {
  if (i >= NU_S) return null;
  const [x, y, z] = milieu(PATRON_S, i);
  const b = y + (h(i) - 0.5) * 0.12;
  const main = Math.abs(z) > 0.2;
  if (b < 0.2) return nuance(0x8d8a84, 0.9 + 0.2 * h(i + 2));
  if (b < 0.95 || main) return nuance(0x6a5138, 0.85 + 0.3 * h(i + 2));
  if (b < 1.44) return nuance(x < 0 || h(i + 7) > 0.35 ? 0x6f8248 : 0x6a5138, 0.85 + 0.3 * h(i + 2));
  return nuance(0xd9cdb4, 0.92 + 0.12 * h(i + 2));
}

/** La pose d'un être selon ce qu'il fait. `cycle` : avancée du pas. */
export function pose(t: number, cycle: number, e: Etat): Sq {
  let s = repos(t);
  if (e.marche > 0) s = melanger(s, marche(cycle, 0), e.marche);
  if (e.pouvoir > 0) {
    const g = melanger(s, s, 0);
    g.mains[0] = plus(s.poitrine, [0.2, 0.52 + 0.015 * souffle(t, 3), 0.27]);
    g.coudes[0] = [0.2, -0.6, 1];
    g.paumes[0] = -1.2; g.doigts[0] = 0.05; g.leveT = 0.22; g.lacetT = 0.1;
    s = melanger(s, g, e.pouvoir);
  }
  if (e.sommeil > 0) {
    s = melanger(s, accroupi(t), 0.55 * Math.sin(Math.PI * Math.min(1, e.sommeil * 1.15)));
    s.yeux *= 1 - doux(e.sommeil * 2);
    s.leveT = melanger(s.leveT, 0, e.sommeil);
    s.lacetT = melanger(s.lacetT, 0.5, e.sommeil);
  }
  return s;
}
/** Un corps qui s'endort debout : il bascule sur le dos, les pieds en x = 0, le sol en y = 0. `k` va de 0 (debout) à 1 (couché). */
export function coucher(p: Pliage, k: number): Pliage {
  if (k <= 0) return p;
  const an = (Math.PI / 2) * doux((k - 0.3) / 0.7);
  const [c, q] = [Math.cos(an), Math.sin(an)];
  p.placer(([x, y, z]) => [x * c - y * q, x * q + y * c, z]);
  // Rien ne traverse le sol : le tronc et les membres s'y posent, ce qui flotte autour s'y aplatit.
  let bas = Infinity;
  for (const [u, v] of p.os) bas = Math.min(bas, u[1], v[1]);
  const d = -bas + 0.075 * q + 0.005;
  return p.placer(([x, y, z]) => [x, y + d < 0.004 ? 0.004 : y + d, z]);
}
/** Le corps entier, à sa taille, debout ou tombé. */
export function marcheur(a: Apparence, t: number, cycle: number, e: Etat): Pliage {
  const p = a.corps(pose(t, cycle, e), t, e);
  return coucher(p.placer(([x, y, z]) => [x * a.large, y * a.haut, z * a.large]), e.sommeil);
}
export const PAS = FOULEE.marche;
/** La normale d'une facette, vers l'extérieur ou non : elle ne sert qu'à l'écarter. */
export const normale = (a: P3, b: P3, c: P3): P3 => unite(croix(moins(b, a), moins(c, a)));
