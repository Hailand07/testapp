import type { Sorte } from './sac';

/**
 * Le plan d'un bâtiment : des murs, des baies, des planchers, des toits, des escaliers (VISION §7 ter). Aucun affichage ici.
 * Repère : x la longueur, z la profondeur, y le haut (0 : le sol du rez-de-chaussée) ; en mètres. S'il tient ou non ne se décide pas ici, mais dans `charge.ts`.
 */
export type P2 = [number, number];
export type Appareil = 'terre' | 'pierre' | 'brique' | 'bois';
/** Masse (kg/m³), ce qui l'écrase et ce qui l'ouvre en tirant (Pa), sa raideur (Pa). Ordres de grandeur d'essais : bauge, moellons à la terre, brique à l'argile, rondins posés à plat. */
export const APPAREILS: Record<Appareil, { nom: string; rho: number; fc: number; ft: number; E: number; e: number; min: number; max: number }> = {
  terre: { nom: 'Terre battue', rho: 1750, fc: 1.2e6, ft: 6e4, E: 3e8, e: 0.4, min: 0.2, max: 0.8 },
  pierre: { nom: 'Pierre', rho: 2200, fc: 3e6, ft: 1e4, E: 1.5e9, e: 0.45, min: 0.3, max: 0.9 },
  brique: { nom: 'Brique', rho: 1700, fc: 4e6, ft: 5e4, E: 2e9, e: 0.25, min: 0.1, max: 0.6 },
  bois: { nom: 'Rondins', rho: 560, fc: 2.5e6, ft: 4e5, E: 3e8, e: 0.15, min: 0.1, max: 0.3 },
};
/** Ce qu'il faut apporter, en kilos : des matières de base, rien de tout fait. */
export type Vrac = 'terre' | 'pierre' | 'brique' | 'bois' | 'planche';
/** D'où vient chaque matière dans un sac. */
export const VRAC: Record<Vrac, Sorte[]> = { terre: ['terre', 'argile'], pierre: ['pierre'], brique: ['brique'], bois: ['buche'], planche: ['planche'] };
export interface Mur { a: P2; b: P2; n: number; m: Appareil; e: number }
export interface Baie { x: number; z: number; n: number; quoi: 'porte' | 'fenetre'; linteau: boolean }
/** `plancher` : on y marche. `terrasse` : un plancher couvert de terre. `pente` : deux pans et leurs pignons ; `entrait` : la poutre qui empêche leurs pieds de s'écarter. */
export interface Couvert { x0: number; z0: number; x1: number; z1: number; n: number; quoi: 'plancher' | 'terrasse' | 'pente'; entrait: boolean }
/** Il monte de `n` à `n + 1`, vers `cap` (quarts de tour : 0 = +x, 1 = +z, 2 = −x, 3 = −z). */
export interface Escalier { x: number; z: number; n: number; cap: number }
export interface Maison { nom: string; murs: Mur[]; baies: Baie[]; couverts: Couvert[]; escaliers: Escalier[]; /** Hauteur d'un étage. */ H: number; /** Largeur et profondeur de la semelle de pierre. */ large: number; fond: number }
export const LIMITES = { murs: 60, baies: 40, couverts: 12, escaliers: 6, cote: 12, etages: 3, metres: 130, Hmin: 2.5, Hmax: 3.5 } as const;
export const BAIES = { porte: { large: 1, bas: 0, haut: 2 }, fenetre: { large: 1, bas: 1, haut: 2 } } as const;
/** Hauteur d'une assise, et longueur visée d'un pan. */
export const ASSISE = 0.5;
export const ESCALIER = { large: 0.9, pente: 0.95 } as const;
export const PENTE = Math.tan((38 * Math.PI) / 180);

export const long = (m: { a: P2; b: P2 }): number => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
export const vide = (nom = 'ta maison'): Maison => ({ nom, murs: [], baies: [], couverts: [], escaliers: [], H: 2.5, large: 0.6, fond: 0.4 });
export const copie = (d: Maison): Maison => structuredClone(d);
/** Où tombe un point sur un mur : le long (m) et à quelle distance (m). */
export function surMur(m: Mur, x: number, z: number): { s: number; d: number } {
  const L = long(m) || 1, [u, v] = [(m.b[0] - m.a[0]) / L, (m.b[1] - m.a[1]) / L], [dx, dz] = [x - m.a[0], z - m.a[1]], s = Math.min(L, Math.max(0, dx * u + dz * v));
  return { s, d: Math.hypot(dx - u * s, dz - v * s) };
}
export const murDe = (d: Maison, b: { x: number; z: number; n: number }): number => { let [r, w] = [-1, 0.12]; d.murs.forEach((m, i) => { if (m.n !== b.n) return; const q = surMur(m, b.x, b.z).d; if (q < w) { w = q; r = i; } }); return r; };
export const boite = (d: Maison): { x0: number; z0: number; x1: number; z1: number } => {
  const X = [...d.murs.flatMap((m) => [m.a[0], m.b[0]]), ...d.couverts.flatMap((c) => [c.x0, c.x1])], Z = [...d.murs.flatMap((m) => [m.a[1], m.b[1]]), ...d.couverts.flatMap((c) => [c.z0, c.z1])];
  return X.length ? { x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) } : { x0: 0, x1: 0, z0: 0, z1: 0 };
};
export const etages = (d: Maison): number => 1 + Math.max(0, ...d.murs.map((m) => m.n));
export const haut = (d: Maison): number => (d.murs.length ? etages(d) * d.H + Math.max(0, ...d.couverts.filter((c) => c.quoi === 'pente' && c.n === etages(d) - 1).map((c) => (Math.min(c.x1 - c.x0, c.z1 - c.z0) / 2) * PENTE)) : 0);

/** Un plan reçu de l'extérieur : on n'en garde que ce qui a un sens. `null` : ce n'est pas un plan. */
export function normaliser(x: unknown): Maison | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>, C = LIMITES.cote, N = (v: unknown, a: number, b: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= a - 1e-9 && v <= b + 1e-9 ? Math.round(v * 1000) / 1000 : null), L = (v: unknown, max: number): Record<string, unknown>[] | null => (Array.isArray(v) && v.length <= max && v.every((q) => q && typeof q === 'object') ? v : null);
  const [M, B, K, S] = [L(o.murs, LIMITES.murs), L(o.baies, LIMITES.baies), L(o.couverts, LIMITES.couverts), L(o.escaliers, LIMITES.escaliers)], [H, large, fond] = [N(o.H, LIMITES.Hmin, LIMITES.Hmax), N(o.large, 0.2, 1.6), N(o.fond, 0, 1.5)];
  if (!M || !B || !K || !S || H === null || large === null || fond === null) return null;
  const d: Maison = { ...vide(typeof o.nom === 'string' && o.nom.trim() ? o.nom.trim().slice(0, 40) : undefined), H: Math.round(H * 2) / 2, large, fond }, etage = (v: unknown) => { const n = N(v, 0, LIMITES.etages - 1); return n !== null && Number.isInteger(n) ? n : null; };
  const P = (v: unknown): P2 | null => { if (!Array.isArray(v) || v.length !== 2) return null; const [a, b] = v.map((q) => N(q, -C, C)); return a !== null && b !== null ? [a, b] : null; };
  for (const m of M) { const [a, b, n] = [P(m.a), P(m.b), etage(m.n)]; if (!a || !b || n === null || typeof m.m !== 'string' || !Object.hasOwn(APPAREILS, m.m)) return null; const q = APPAREILS[m.m as Appareil], e = N(m.e, q.min, q.max); if (e === null) return null; const r: Mur = { a, b, n, m: m.m as Appareil, e }; if (long(r) >= 0.45) d.murs.push(r); }
  if (d.murs.reduce((s, m) => s + long(m), 0) > LIMITES.metres) return null;
  for (const b of B) { const [x1, z1, n] = [N(b.x, -C, C), N(b.z, -C, C), etage(b.n)]; if (x1 === null || z1 === null || n === null || (b.quoi !== 'porte' && b.quoi !== 'fenetre')) return null; percer(d, { x: x1, z: z1, n, quoi: b.quoi, linteau: b.linteau !== false }); }
  for (const c of K) { const [x0, x1, z0, z1, n] = [N(c.x0, -C, C), N(c.x1, -C, C), N(c.z0, -C, C), N(c.z1, -C, C), etage(c.n)]; if (x0 === null || x1 === null || z0 === null || z1 === null || n === null || (c.quoi !== 'plancher' && c.quoi !== 'terrasse' && c.quoi !== 'pente')) return null; if (x1 - x0 >= 0.95 && z1 - z0 >= 0.95) d.couverts.push({ x0, x1, z0, z1, n, quoi: c.quoi, entrait: c.entrait !== false }); }
  for (const s of S) { const [x1, z1, n, cap] = [N(s.x, -C, C), N(s.z, -C, C), etage(s.n), N(s.cap, 0, 3)]; if (x1 === null || z1 === null || n === null || cap === null || !Number.isInteger(cap)) return null; d.escaliers.push({ x: x1, z: z1, n, cap }); }
  return d;
}
/** Ouvre une baie dans le mur qui passe là, si elle y tient entière et n'en touche pas une autre. */
export function percer(d: Maison, b: Baie): boolean {
  const i = murDe(d, b); if (i < 0) return false;
  const m = d.murs[i], L = long(m), w = BAIES[b.quoi].large / 2, marge = 0.25; if (L < 2 * (w + marge) - 1e-6 || BAIES[b.quoi].haut > d.H) return false;
  const s = Math.min(L - w - marge, Math.max(w + marge, surMur(m, b.x, b.z).s)), x = m.a[0] + ((m.b[0] - m.a[0]) * s) / L, z = m.a[1] + ((m.b[1] - m.a[1]) * s) / L;
  if (d.baies.some((q) => q.n === b.n && murDe(d, q) === i && Math.abs(surMur(m, q.x, q.z).s - s) < w + BAIES[q.quoi].large / 2 + 0.24)) return false;
  d.baies.push({ ...b, x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 }); return true;
}
/** Tend un mur. S'il recouvre un mur déjà là, il le remplace. Rend faux s'il est trop court. */
export function dresser(d: Maison, m: Mur): boolean {
  if (long(m) < 0.45) return false;
  const pres = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02; d.murs = d.murs.filter((q) => q.n !== m.n || !((pres(q.a, m.a) && pres(q.b, m.b)) || (pres(q.a, m.b) && pres(q.b, m.a)))); d.murs.push(m); ranger(d); return true;
}
/** Une baie sans mur, un étage sans rien : on les oublie. */
export function ranger(d: Maison): void { const b = d.baies; d.baies = []; for (const q of b) percer(d, q); }
/** Quatre murs d'un geste. */
export function piece(d: Maison, p: P2, q: P2, n: number, m: Appareil, e: number): boolean {
  const [x0, x1, z0, z1] = [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; if (x1 - x0 < 0.95 || z1 - z0 < 0.95) return false;
  const C: P2[] = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]; C.forEach((a, i) => dresser(d, { a, b: C[(i + 1) % 4], n, m, e })); return true;
}
/** Le rectangle que ferment les murs autour d'un point : là où ira un plancher ou un toit. */
export function autour(d: Maison, x: number, z: number, n: number): { x0: number; z0: number; x1: number; z1: number } | null {
  const r = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity };
  for (const m of d.murs) if (m.n === n) {
    const [[ax, az], [bx, bz]] = [m.a, m.b], entre = (p: number, a: number, b: number) => p > Math.min(a, b) - 0.01 && p < Math.max(a, b) + 0.01;
    if (Math.abs(ax - bx) < 0.01 && entre(z, az, bz)) { if (ax <= x) r.x0 = Math.max(r.x0, ax); else r.x1 = Math.min(r.x1, ax); }
    if (Math.abs(az - bz) < 0.01 && entre(x, ax, bx)) { if (az <= z) r.z0 = Math.max(r.z0, az); else r.z1 = Math.min(r.z1, az); }
  }
  return Object.values(r).every(Number.isFinite) && r.x1 - r.x0 > 0.9 && r.z1 - r.z0 > 0.9 ? r : null;
}
/** Ce qu'un toit ou un plancher couvrirait d'un geste : tout l'étage si des murs en font le tour, sinon la pièce touchée. */
export function couverture(d: Maison, x: number, z: number, n: number): { x0: number; z0: number; x1: number; z1: number } | null {
  const M = d.murs.filter((m) => m.n === n); if (!M.length) return null;
  const b = boite({ ...d, murs: M, couverts: [] }), sur = (p: number, q: number) => M.some((m) => surMur(m, p, q).d < 0.05); let tour = x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
  for (let k = 0; k <= 24 && tour; k++) { const [X, Z] = [b.x0 + ((b.x1 - b.x0) * k) / 24, b.z0 + ((b.z1 - b.z0) * k) / 24]; tour = sur(X, b.z0) && sur(X, b.z1) && sur(b.x0, Z) && sur(b.x1, Z); }
  return tour ? b : autour(d, x, z, n);
}
/** Ce qui est à l'intérieur : des carreaux de 25 cm que les murs du bas séparent du dehors. Une porte ferme comme un mur. */
export function dedans(d: Maison, n = 0, pas = 0.25): { x0: number; z0: number; l: number; p: number; pas: number; la: Uint8Array; aire: number } {
  const b = boite(d), x0 = b.x0 - pas * 1.5, z0 = b.z0 - pas * 1.5, l = Math.max(1, Math.ceil((b.x1 - x0) / pas + 1.5)), p = Math.max(1, Math.ceil((b.z1 - z0) / pas + 1.5)), la = new Uint8Array(l * p).fill(1);
  const murs = d.murs.filter((m) => m.n === n); for (let j = 0; j < p; j++) for (let i = 0; i < l; i++) if (murs.some((m) => surMur(m, x0 + (i + 0.5) * pas, z0 + (j + 0.5) * pas).d < pas * 0.51)) la[j * l + i] = 2;
  const file = [0]; la[0] = 0; while (file.length) { const k = file.pop()!, i = k % l, j = (k - i) / l; for (const [a, c] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && c >= 0 && a < l && c < p && la[c * l + a] === 1) { la[c * l + a] = 0; file.push(c * l + a); } }
  let aire = 0; for (const c of la) if (c === 1) aire += pas * pas; return { x0, z0, l, p, pas, la, aire };
}

// --- Des exemples, pour partir de quelque chose ---
const cabane = (): Maison => { const d = vide('une cabane'); d.H = 2.5; piece(d, [-1.5, -1.5], [1.5, 1.5], 0, 'terre', 0.4); percer(d, { x: 0, z: 1.5, n: 0, quoi: 'porte', linteau: true }); percer(d, { x: 1.5, z: 0, n: 0, quoi: 'fenetre', linteau: true }); d.couverts.push({ x0: -1.5, x1: 1.5, z0: -1.5, z1: 1.5, n: 0, quoi: 'terrasse', entrait: true }); return d; };
const maison = (): Maison => {
  const d = vide('une maison'); piece(d, [-3, -2], [3, 2], 0, 'brique', 0.25); dresser(d, { a: [0.5, -2], b: [0.5, 2], n: 0, m: 'brique', e: 0.25 });
  for (const [x, z, quoi] of [[-1.25, 2, 'porte'], [0.5, 1, 'porte'], [2, 2, 'fenetre'], [-1.5, -2, 'fenetre'], [2, -2, 'fenetre'], [-3, 0, 'fenetre']] as [number, number, 'porte' | 'fenetre'][]) percer(d, { x, z, n: 0, quoi, linteau: true });
  d.couverts.push({ x0: -3, x1: 3, z0: -2, z1: 2, n: 0, quoi: 'pente', entrait: true }); return d;
};
const etage = (): Maison => {
  const d = vide('une maison à étage'); d.large = 0.8; d.fond = 0.6; for (const n of [0, 1]) piece(d, [-2.5, -2.5], [2.5, 2.5], n, 'pierre', n ? 0.35 : 0.5);
  for (const [x, z, n, quoi] of [[-1, 2.5, 0, 'porte'], [1.25, 2.5, 0, 'fenetre'], [-1, 2.5, 1, 'fenetre'], [1.25, 2.5, 1, 'fenetre'], [2.5, 1, 1, 'fenetre'], [-2.5, 0, 0, 'fenetre']] as [number, number, number, 'porte' | 'fenetre'][]) percer(d, { x, z, n, quoi, linteau: true });
  const r = { x0: -2.5, x1: 2.5, z0: -2.5, z1: 2.5, entrait: true }; d.couverts.push({ ...r, n: 0, quoi: 'plancher' }, { ...r, n: 1, quoi: 'pente' }); d.escaliers.push({ x: -1.6, z: -1.75, n: 0, cap: 0 }); return d;
};
export const MODELES = [cabane, maison, etage];
