import type { V3 } from './astres';
import { MAILLE_FINE, R0, type Relief } from './relief';

/**
 * Le globe plié : un cube gonflé en sphère, dont chaque face se divise en quatre quand on approche (VISION.md §11 bis).
 * Un carreau a toujours N × N mailles, de deux facettes chacune. Ses sommets savent aussi où ils se trouvent dans
 * la feuille plus grossière du dessus : en s'éloignant, la feuille se replie sur elle sans saut ni fente.
 */
export const N = 24;
export const NIVEAUX = 18;
/** Côté d'une face du cube, au sol (m). */
export const FACE = (Math.PI / 2) * R0;
const FACES: [V3, V3, V3][] = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, -1], [-1, 0, 0]], [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
];

/** Point de la sphère unité, `u` et `v` de 0 à 1 sur la face. */
export function surFace(f: number, u: number, v: number): V3 {
  const [a, b] = [Math.tan((u - 0.5) * (Math.PI / 2)), Math.tan((v - 0.5) * (Math.PI / 2))];
  const [n, x, y] = FACES[f];
  const p: V3 = [n[0] + a * x[0] + b * y[0], n[1] + a * x[1] + b * y[1], n[2] + a * x[2] + b * y[2]];
  const l = Math.hypot(...p);
  return [p[0] / l, p[1] / l, p[2] / l];
}

function decale(f: number, l: number, i: number, j: number, k: number): number {
  let h = Math.imul(i + 7, 0x27d4eb2d) ^ Math.imul(j + 13, 0x165667b1) ^ Math.imul(f * 64 + l * 2 + k, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5) * 0.62;
}
/** Un sommet de la feuille de niveau `l` : écarté au hasard de la grille, pour que les plis n'aient rien d'un quadrillage. */
export function sommet(f: number, l: number, i: number, j: number): V3 {
  const n = N * 2 ** l;
  const bord = i <= 0 || j <= 0 || i >= n || j >= n;
  return surFace(f, (i + (bord ? 0 : decale(f, l, i, j, 0))) / n, (j + (bord ? 0 : decale(f, l, i, j, 1))) / n);
}
export const maille = (l: number): number => FACE / N / 2 ** l;

/** Points d'un carreau, jupe comprise : un rang de plus tout autour, qui pend sous le bord. */
export const RANGS = N + 3;
export interface Taille {
  centre: V3;
  /** Par sommet : base x, y, z (depuis le centre), altitude ; puis la même chose dans la feuille du dessus. */
  ici: Float32Array;
  dessus: Float32Array;
  haut: number;
  bas: number;
}

export function tailler(r: Pick<Relief, 'altitude'>, f: number, l: number, i0: number, j0: number): Taille {
  const c = surFace(f, (i0 + 0.5) / 2 ** l, (j0 + 0.5) / 2 ** l);
  const centre: V3 = [c[0] * R0, c[1] * R0, c[2] * R0];
  const [ici, dessus] = [new Float32Array(RANGS * RANGS * 4), new Float32Array(RANGS * RANGS * 4)];
  let [haut, bas] = [-Infinity, Infinity];
  const lire = (niveau: number, i: number, j: number): [number, number, number, number] => {
    const p = sommet(f, niveau, i, j);
    return [p[0] * R0 - centre[0], p[1] * R0 - centre[1], p[2] * R0 - centre[2], r.altitude(p, maille(niveau))];
  };
  const M = N / 2 + 1;
  const parent = l ? Array.from({ length: M * M }, (_, k) => lire(l - 1, (i0 * N) / 2 + (k % M), (j0 * N) / 2 + Math.floor(k / M))) : [];
  for (let b = 0; b < RANGS; b++) for (let a = 0; a < RANGS; a++) {
    const [i, j] = [Math.min(N, Math.max(0, a - 1)), Math.min(N, Math.max(0, b - 1))];
    const k = (b * RANGS + a) * 4;
    if (i === a - 1 && j === b - 1) {
      const q = lire(l, i0 * N + i, j0 * N + j);
      ici.set(q, k);
      haut = Math.max(haut, q[3]);
      bas = Math.min(bas, q[3]);
      if (l) {
        // Un sommet sur deux n'existe pas au-dessus : il s'y pose au milieu du pli (la diagonale est la même partout).
        const p = parent[(j >> 1) * M + (i >> 1)];
        const s = parent[((j + 1) >> 1) * M + ((i + 1) >> 1)];
        for (let x = 0; x < 4; x++) dessus[k + x] = (p[x] + s[x]) / 2;
      } else dessus.set(q, k);
    }
  }
  // La jupe reprend les points du bord ; le dessin la fait pendre.
  for (let b = 0; b < RANGS; b++) for (let a = 0; a < RANGS; a++) {
    const [x, y] = [Math.min(N + 1, Math.max(1, a)), Math.min(N + 1, Math.max(1, b))];
    if (x === a && y === b) continue;
    for (const t of [ici, dessus]) t.copyWithin((b * RANGS + a) * 4, (y * RANGS + x) * 4, (y * RANGS + x) * 4 + 4);
  }
  return { centre, ici, dessus, haut, bas };
}

/** Les facettes, les mêmes pour tous les carreaux. */
export function facettes(): Uint16Array {
  const t: number[] = [];
  for (let b = 0; b < RANGS - 1; b++) for (let a = 0; a < RANGS - 1; a++) {
    const p = b * RANGS + a;
    t.push(p, p + 1, p + RANGS + 1, p, p + RANGS + 1, p + RANGS);
  }
  return Uint16Array.from(t);
}

/** Combien de côtés de carreau à l'avance on divise : plus c'est grand, plus les facettes sont petites à l'écran. */
export const FINESSE = 1.8;
export const cote = (l: number): number => FACE / 2 ** l;

export interface Noeud {
  f: number; l: number; i: number; j: number;
  /** Centre au niveau de la mer d'aujourd'hui (m) et rayon de la boule qui le contient, sans le relief. */
  c: V3;
  r: number;
  /** Altitudes extrêmes : les siennes une fois taillé, celles de son parent avant. */
  haut: number; bas: number;
  latitude: number; longitude: number;
  fils: Noeud[] | null;
}
export function noeud(f: number, l: number, i: number, j: number): Noeud {
  const d = surFace(f, (i + 0.5) / 2 ** l, (j + 0.5) / 2 ** l);
  let r = 0;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const p = surFace(f, (i + a) / 2 ** l, (j + b) / 2 ** l);
    r = Math.max(r, Math.hypot(p[0] - d[0], p[1] - d[1], p[2] - d[2]));
  }
  return { f, l, i, j, c: [d[0] * R0, d[1] * R0, d[2] * R0], r: r * R0 * 1.02, latitude: Math.asin(d[1]), longitude: Math.atan2(-d[2], d[0]), haut: 0, bas: 0, fils: null };
}

/** Un carreau tel qu'on le voit : son centre remonté à son altitude, et le rayon qui le contient tout entier. */
export type Boule = (n: Noeud) => { c: V3; r: number; haut: number };
export function boule(exageration: number, mer: number, axiome: number): Boule {
  // Habillé, la mer cache son fond ; en Axiome, on le voit.
  const vu = (h: number) => (Math.max(h, mer) * (1 - axiome) + h * axiome) * exageration;
  return (n) => {
    const [a, b] = [vu(n.bas), vu(n.haut)];
    const k = 1 + (a + b) / 2 / R0;
    return { c: [n.c[0] * k, n.c[1] * k, n.c[2] * k], r: n.r * k + (b - a) / 2, haut: b };
  };
}

/**
 * Quels carreaux dessiner pour un œil placé en `oeil` (repère du globe, m) ?
 * `pret` dit si un carreau est taillé ; sinon on garde son parent et on le met dans `aFaire`.
 */
export function choisir(racines: Noeud[], oeil: V3, ou: Boule, pret: (n: Noeud) => boolean, aFaire: Noeud[], finesse = FINESSE): Noeud[] {
  const liste: Noeud[] = [];
  const D = Math.hypot(...oeil);
  const rase = Math.acos(Math.min(1, R0 / D));
  /** Derrière l'horizon ? Une montagne assez haute dépasse encore. */
  const cache = (n: Noeud) => {
    const c = (n.c[0] * oeil[0] + n.c[1] * oeil[1] + n.c[2] * oeil[2]) / (R0 * D);
    return Math.acos(Math.min(1, Math.max(-1, c))) - (n.r / R0) * 1.05 > rase + Math.acos(R0 / (R0 + Math.max(30, ou(n).haut * 1.3)));
  };
  const voir = (n: Noeud) => {
    if (cache(n)) return;
    const { c, r } = ou(n);
    const d = Math.hypot(c[0] - oeil[0], c[1] - oeil[1], c[2] - oeil[2]) - r;
    if (n.l < NIVEAUX && d < finesse * cote(n.l)) {
      n.fils ??= [0, 1, 2, 3].map((k) => ({ ...noeud(n.f, n.l + 1, n.i * 2 + (k & 1), n.j * 2 + (k >> 1)), haut: n.haut, bas: n.bas }));
      const manque = n.fils.filter((x) => !cache(x) && !pret(x));
      if (!manque.length) return n.fils.forEach(voir);
      aFaire.push(...manque);
    }
    liste.push(n);
  };
  for (const n of racines) if (pret(n)) voir(n);
  else aFaire.push(n);
  return liste;
}
/** Le plus petit carreau où tombe cette direction. */
export function carreauDe(d: V3): { f: number; i: number; j: number } {
  const ps = (a: V3) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  const f = FACES.reduce((m, x, i) => (ps(x[0]) > ps(FACES[m][0]) ? i : m), 0);
  const T = 2 ** NIVEAUX;
  const rang = (c: number) => Math.min(T - 1, Math.max(0, Math.floor((Math.atan(c / ps(FACES[f][0])) / (Math.PI / 2) + 0.5) * T)));
  return { f, i: rang(ps(FACES[f][1])), j: rang(ps(FACES[f][2])) };
}
/** Un carreau de ce niveau a-t-il besoin des données fines ? (lui, ou la feuille du dessus) */
export const veutFin = (l: number): boolean => maille(l) < MAILLE_FINE;
