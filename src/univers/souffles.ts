import { DEG, JOUR } from './astres';
import type { Climat } from './climat';
import { lireCarte, type Pluies } from './pluie';
import { R0 } from './relief';

/**
 * Le temps qu'il fait, à cet instant (VISION.md §11, phase 2). Sans affichage.
 * Le climat (pluie.ts) donne le vent et les nuages moyens d'une saison. Autour de cette moyenne, le temps varie :
 *  - les coups de vent : plus la chaleur change vite d'une latitude à l'autre, plus l'air est agité (d'où les mers du Sud) ;
 *  - les cyclones : ils naissent sur une mer assez chaude, loin de l'équateur pour que la Terre les fasse tourner,
 *    grossissent tant qu'elle est chaude, et meurent sur la terre ou sur l'eau froide.
 * Le moment et l'endroit exacts sont tirés d'une graine : même instant, même temps.
 */
type Lieu = { latitude: number; longitude: number };

const GAUSS = (() => {
  let g = 20011;
  const r = () => (g = (g * 16807) % 2147483647) / 2147483647;
  return Float32Array.from({ length: 8192 }, () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()));
})();
const hache = (x: number, y: number, z: number, t: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ Math.imul(t, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  return (h ^ (h >>> 13)) >>> 0;
};
const hasard = (a: number, b: number): number => hache(a, b, 17, 5) / 4294967296;
const douce = (x: number) => x * x * (3 - 2 * x);

/** Un champ tiré au sort, continu dans l'espace et le temps, d'écart type 1 partout. `maille` en m, `duree` en s. */
export function agitation(l: Lieu, t: number, maille: number, duree: number, sel: number): number {
  const c = R0 / maille;
  const [x, y, z, w] = [c * Math.cos(l.latitude) * Math.cos(l.longitude) + 500, c * Math.sin(l.latitude) + 500, c * Math.cos(l.latitude) * Math.sin(l.longitude) + 500, t / duree];
  const [i, j, k, n] = [Math.floor(x), Math.floor(y), Math.floor(z), Math.floor(w)];
  const [u, v, q, r] = [douce(x - i), douce(y - j), douce(z - k), douce(w - n)];
  let [s, p] = [0, 0];
  for (let b = 0; b < 16; b++) {
    const e = (b & 1 ? u : 1 - u) * (b & 2 ? v : 1 - v) * (b & 4 ? q : 1 - q) * (b & 8 ? r : 1 - r);
    if (!e) continue;
    s += e * GAUSS[hache(i + (b & 1), j + ((b >> 1) & 1), k + ((b >> 2) & 1), (n + (b >> 3)) * 31 + sel) & 8191];
    p += e * e;
  }
  return s / Math.sqrt(p);
}

export interface Cyclone extends Lieu {
  /** Vent le plus fort (m/s), sens de rotation (1 : comme au nord), âge (s). */
  force: number; sens: number; age: number;
}
/** Vie d'un cyclone (s), et candidats par vie : tous ne trouvent pas une mer assez chaude. */
const VIE = 9 * JOUR;
const CANDIDATS = 9;
/** Rayon du vent le plus fort (m). */
export const MUR = 45000;
/** Il faut que la Terre tourne assez vite sous l'air pour l'enrouler : 2 Ω sin(latitude), en 1/s. */
const ENROULE = 1.3e-5;

export interface Air {
  pluies: Pluies; climat: Pick<Climat, 'a'>; saison: number; maintenant: number;
  /** Mer assez chaude pour un cyclone (K), durée d'un tour (h). */
  seuil: number; jour: number;
}

/** Température de la mer (K) sous un air à T : au-delà de 25 °C, elle s'évapore assez pour se retenir de chauffer. */
export const merDe = (T: number): number => (T > 298.15 ? 298.15 + 0.45 * (T - 298.15) : T);

export function cyclones(a: Air): Cyclone[] {
  const r: Cyclone[] = [];
  const omega = (2 * Math.PI) / (a.jour * 3600);
  const n0 = Math.floor(a.maintenant / VIE);
  for (const n of [n0 - 1, n0]) for (let k = 0; k < CANDIDATS; k++) {
    const age = a.maintenant - (n + hasard(n * 64 + k, 1)) * VIE;
    if (age < 0 || age >= VIE) continue;
    const sens = hasard(n * 64 + k, 2) < 0.5 ? -1 : 1;
    const la0 = sens * (6 + 16 * hasard(n * 64 + k, 3)) * DEG;
    const lo0 = (hasard(n * 64 + k, 4) * 2 - 1) * Math.PI;
    if (Math.abs(2 * omega * Math.sin(la0)) < ENROULE) continue;
    const ou = (t: number): Lieu => {
      const j = t / JOUR;
      const la = la0 + sens * (1.1 * j + 0.17 * j * j) * DEG;
      return { latitude: la, longitude: lo0 + (-4.6 * j + 0.42 * j * j) * DEG };
    };
    // Sa force se construit demi-journée après demi-journée, selon ce qu'il a sous lui.
    let force = 0;
    const PAS = JOUR / 2;
    for (let t = 0; t <= age + PAS; t += PAS) {
      const l = ou(Math.min(t, age));
      const part = Math.min(1, (age - t + PAS) / PAS);
      const surMer = lireCarte(a.pluies.sol, l.latitude, l.longitude) < 0.5;
      const plus = merDe(a.climat.a(l.latitude)) - a.seuil;
      if (t === 0 && (!surMer || plus < 0)) break;
      const vise = surMer && plus > 0 ? Math.min(95, 38 * Math.sqrt(1 + 1.1 * plus)) : 0;
      force += (vise - force) * (vise > force ? 0.2 : surMer ? 0.28 : 0.5) * Math.max(0, part);
    }
    // Plus vieux, il se défait.
    force *= Math.min(1, (VIE - age) / JOUR);
    if (force > 14) r.push({ ...ou(age), force, sens, age });
  }
  return r;
}

/** Distance (m) et direction (rad, depuis l'est) d'un lieu vu du centre d'un cyclone. */
export function depuis(c: Lieu, l: Lieu): { r: number; angle: number } {
  const dl = Math.atan2(Math.sin(l.longitude - c.longitude), Math.cos(l.longitude - c.longitude));
  const [x, y] = [dl * Math.cos((l.latitude + c.latitude) / 2), l.latitude - c.latitude];
  return { r: Math.hypot(x, y) * R0, angle: Math.atan2(y, x) };
}

/** Le vent d'un cyclone à `r` mètres du centre : nul dans l'œil, le plus fort au mur, puis de moins en moins. */
export const ventCyclone = (force: number, r: number): number => (r < MUR ? force * (r / MUR) : force * (MUR / r) ** 0.55 * Math.exp(-(r - MUR) / 7e5));

/** Ce qu'il reste du vent près du sol : plus il est fort, plus la surface le retient (sa prise croît comme V²). */
export const freine = (e: number, n: number): [number, number] => {
  const k = 1 / (1 + Math.hypot(e, n) / 12);
  return [e * k, n * k];
};

/** Le vent, à cet instant, en ce lieu : vers l'est et vers le nord (m/s). */
export function vent(a: Air, tours: Cyclone[], l: Lieu): [number, number] {
  const p = a.pluies;
  let [e, n] = freine(lireCarte(p.est[a.saison], l.latitude, l.longitude), lireCarte(p.nord[a.saison], l.latitude, l.longitude));
  // De combien la chaleur change en mille kilomètres vers le nord.
  const d = 0.08;
  const contraste = Math.abs(a.climat.a(Math.min(1.5, l.latitude + d)) - a.climat.a(Math.max(-1.5, l.latitude - d))) / (2 * d * 6.371);
  const s = (1.7 + 0.8 * contraste) * (1 - 0.4 * lireCarte(p.sol, l.latitude, l.longitude));
  e += s * agitation(l, a.maintenant, 1.3e6, 2 * JOUR, 1);
  n += s * agitation(l, a.maintenant, 1.3e6, 2 * JOUR, 2);
  for (const c of tours) {
    const { r, angle } = depuis(c, l);
    if (r > 2.5e6) continue;
    const V = ventCyclone(c.force, r);
    // Il tourne, et rentre un peu vers le centre.
    const cap = angle + c.sens * (Math.PI / 2 + 0.35);
    e += V * Math.cos(cap);
    n += V * Math.sin(cap);
  }
  return [e, n];
}

/** Le tirage dont dépendent ensemble les nuages et la pluie : il pleut sous les plus épais. */
export const humeur = (l: Lieu, t: number): number => 0.8 * agitation(l, t, 8e5, 1.5 * JOUR, 3) + 0.6 * agitation(l, t, 2.2e5, 0.4 * JOUR, 4);

/** Part du ciel couverte de nuages, à cet instant (0 à 1). */
export function couvert(a: Air, tours: Cyclone[], l: Lieu): number {
  const c = lireCarte(a.pluies.nuages[a.saison], l.latitude, l.longitude);
  let x = Math.min(1, Math.max(0, c + 1.1 * c * (1 - c) * 2 * humeur(l, a.maintenant)));
  for (const y of tours) {
    const { r, angle } = depuis(y, l);
    if (r > 1.6e6) continue;
    // Deux bras enroulés autour d'un œil clair.
    const bras = 0.5 + 0.5 * Math.cos(2 * (y.sens * angle + 1.9 * Math.log(r / MUR + 0.2)));
    const plein = r < MUR * 0.45 ? 0 : Math.min(1, Math.max(0, 1.5 - r / 4e5) + bras * Math.min(1, Math.max(0, (1.1e6 - r) / 5e5)));
    const k = Math.min(1, y.force / 35) * Math.min(1, Math.max(0, (1.5e6 - r) / 7e5));
    x += (plein - x) * k;
  }
  return x;
}

/** Seuil que dépasse, une part `p` du temps, un tirage d'écart type 1. */
export function seuilDe(p: number): number {
  if (p >= 1) return -9;
  if (p <= 1e-6) return 9;
  const q = Math.min(p, 1 - p);
  const t = Math.sqrt(-2 * Math.log(q));
  const x = t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
  return p < 0.5 ? x : -x;
}
