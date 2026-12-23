import type { Sorte } from './sac';

/**
 * Une forme libre : des bâtons, des bûches, des cordes et des planches entre des points (VISION §7 ter). Aucun affichage ici.
 * Repère : x la longueur, y le haut (0 : le sol), z la profondeur ; en mètres. Ce que la forme porte ne se décide pas ici, mais dans `tenue.ts`.
 */
export type P3 = [number, number, number];
export type Etoffe = 'baton' | 'buche' | 'corde' | 'planche';
/** Longueur d'un morceau et son rayon (m), sa masse par mètre (kg/m), sa raideur (Pa) et ce qui le rompt (Pa). Une planche est donnée par morceau. */
export const ETOFFES: Record<Etoffe, { sorte: Sorte; long: number; r: number; lin: number; E: number; f: number }> = {
  baton: { sorte: 'baton', long: 1.4, r: 0.0125, lin: 0.45 / 1.4, E: 1e10, f: 5e7 },
  buche: { sorte: 'buche', long: 0.5, r: 0.068, lin: 8, E: 1e10, f: 4.5e7 },
  // Des fibres tordues : elles ne travaillent qu'en tirant.
  corde: { sorte: 'corde', long: 2, r: 0.004, lin: 0.05, E: 5e8, f: 3e7 },
  planche: { sorte: 'planche', long: 0.5, r: 0.014, lin: 2.8, E: 1e10, f: 4.5e7 },
};
export const PLANCHE = { large: 0.15, epais: 0.028, masse: 1.4 } as const;
/** Une barre va de `a` à `b`. Un plancher a deux bords, `a`-`b` et `d`-`c` : ses planches vont de l'un à l'autre. */
export interface Piece { m: Etoffe; a: number; b: number; c?: number; d?: number }
export interface Dessin { nom: string; noeuds: P3[]; pieces: Piece[] }
export const LIMITES = { pieces: 160, noeuds: 120, long: 6, haut: 5 } as const;

export const dist = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mele = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const vide = (nom = 'ta forme'): Dessin => ({ nom, noeuds: [], pieces: [] });
export const copie = (d: Dessin): Dessin => ({ nom: d.nom, noeuds: d.noeuds.map((p) => [...p]), pieces: d.pieces.map((p) => ({ ...p })) });
export const planches = (d: Dessin, p: Piece): number => Math.max(1, Math.ceil(dist(d.noeuds[p.a], d.noeuds[p.b]) / PLANCHE.large - 0.05));

/** Le point de la forme qui est là, ou un nouveau. */
export function noeud(d: Dessin, p: P3): number {
  const i = d.noeuds.findIndex((q) => dist(q, p) < 0.015);
  return i >= 0 ? i : d.noeuds.push(p.map((v) => Math.round(v * 1000) / 1000) as P3) - 1;
}
const meme = (p: Piece, a: number, b: number): boolean => p.c === undefined && ((p.a === a && p.b === b) || (p.a === b && p.b === a));
/** Tend une barre d'un point à l'autre ; plus longue qu'un morceau, elle en prend plusieurs, liés bout à bout. Rend combien ont été ajoutés. */
export function tendre(d: Dessin, m: Exclude<Etoffe, 'planche'>, A: P3, B: P3): number {
  const L = dist(A, B), n = Math.ceil(L / ETOFFES[m].long - 1e-6); if (L < 0.04) return 0;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [noeud(d, mele(A, B, i / n)), noeud(d, mele(A, B, (i + 1) / n))];
    if (a !== b && !d.pieces.some((p) => meme(p, a, b))) { d.pieces.push({ m, a, b }); k++; }
  }
  return k;
}
/** Les barres qui portent ce bord, bout à bout ; `null` s'il en manque une. */
export function appuiDe(d: Dessin, a: number, b: number): boolean {
  const [A, B] = [d.noeuds[a], d.noeuds[b]], L = dist(A, B), bouts = d.pieces.filter((p) => p.c === undefined && p.m !== 'corde' && [p.a, p.b].every((i) => surLaLigne(A, B, d.noeuds[i], 1e9)))
    .map((p) => [p.a, p.b].map((i) => ligne(A, B, d.noeuds[i])).sort((x, y) => x - y));
  let fin = 0; for (const [u, v] of bouts.sort((x, y) => x[0] - y[0])) if (u <= fin + 0.02) fin = Math.max(fin, v);
  return fin >= L - 0.02;
}
/** Où en est `p` le long de `A`-`B` (m) ; et s'il est dessus (à un centimètre près). */
export const ligne = (A: P3, B: P3, p: P3): number => { const L = dist(A, B) || 1; return ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1]) + (p[2] - A[2]) * (B[2] - A[2])) / L; };
export const surLaLigne = (A: P3, B: P3, p: P3, depasse = 0): boolean => { const L = dist(A, B), t = ligne(A, B, p); return t > -depasse - 0.01 && t < L + depasse + 0.01 && dist(mele(A, B, t / (L || 1)), p) < 0.012; };
/** Pose un plancher entre deux bords, et les barres qui le portent s'il n'y en a pas. Rend faux si les planches seraient trop courtes. */
export function plancher(d: Dessin, A: P3, B: P3, C: P3, D: P3): boolean {
  if (Math.max(dist(A, D), dist(B, C)) > ETOFFES.planche.long + 0.021 || dist(A, B) < 0.05 || dist(A, D) < 0.05) return false;
  for (const [u, v] of [[A, B], [D, C]] as const) { const [a, b] = [noeud(d, u), noeud(d, v)]; if (!appuiDe(d, a, b)) tendre(d, 'baton', u, v); }
  const [a, b, c, e] = [A, B, C, D].map((p) => noeud(d, p));
  if (d.pieces.some((p) => p.c !== undefined && [a, b, c, e].every((i) => [p.a, p.b, p.c, p.d].includes(i)))) return false;
  d.pieces.push({ m: 'planche', a, b, c, d: e }); return true;
}
/** Ôte une pièce, et les points qui ne servent plus. */
export function oter(d: Dessin, i: number): void { d.pieces.splice(i, 1); ranger(d); }
export function ranger(d: Dessin): void {
  const sert = new Set(d.pieces.flatMap((p) => [p.a, p.b, ...(p.c === undefined ? [] : [p.c, p.d!])])), neuf = new Map<number, number>(), N: P3[] = [];
  d.noeuds.forEach((p, i) => { if (sert.has(i)) neuf.set(i, N.push(p) - 1); });
  d.noeuds = N; for (const p of d.pieces) { p.a = neuf.get(p.a)!; p.b = neuf.get(p.b)!; if (p.c !== undefined) { p.c = neuf.get(p.c)!; p.d = neuf.get(p.d!)!; } }
}

/** Ce qu'il faut couper : chaque pièce dans quel morceau, en gaspillant le moins possible. Un morceau est entamé par sa première pièce. */
export function debit(d: Dessin): { de: number[]; besoin: Partial<Record<Sorte, number>> } {
  const de: number[] = d.pieces.map(() => -1), reste: { m: Etoffe; l: number }[] = [], besoin: Partial<Record<Sorte, number>> = {};
  const L = d.pieces.map((p) => dist(d.noeuds[p.a], d.noeuds[p.b]));
  for (const i of d.pieces.map((_, i) => i).filter((i) => d.pieces[i].c === undefined).sort((a, b) => L[b] - L[a])) {
    const { m } = d.pieces[i]; let k = reste.findIndex((r) => r.m === m && r.l >= L[i] - 1e-6);
    if (k < 0) { k = reste.push({ m, l: ETOFFES[m].long }) - 1; const s = ETOFFES[m].sorte; besoin[s] = (besoin[s] ?? 0) + 1; }
    reste[k].l -= L[i]; de[i] = k;
  }
  const n = d.pieces.reduce((s, p) => s + (p.c === undefined ? 0 : planches(d, p)), 0); if (n) besoin.planche = n;
  // Une corde lie deux points, comme sur l'établi.
  const lies = liens(d); if (lies) besoin.corde = (besoin.corde ?? 0) + Math.ceil(lies / 2);
  return { de, besoin };
}
/** Les points où au moins deux barres se rencontrent. */
export function liens(d: Dessin): number { const n = new Map<number, number>(); for (const p of d.pieces) if (p.c === undefined) for (const i of [p.a, p.b]) n.set(i, (n.get(i) ?? 0) + 1); return [...n.values()].filter((x) => x > 1).length; }
/** L'ordre où l'on monte : du bas vers le haut, le plancher après ce qui le porte. */
export function ordre(d: Dessin): number[] { const y = (p: Piece) => Math.max(d.noeuds[p.a][1], d.noeuds[p.b][1]) + 0.5 * Math.min(d.noeuds[p.a][1], d.noeuds[p.b][1]) + (p.c === undefined ? 0 : 0.6); return d.pieces.map((_, i) => i).sort((a, b) => y(d.pieces[a]) - y(d.pieces[b]) || a - b); }
export const masse = (d: Dessin): number => d.pieces.reduce((s, p) => s + (p.c === undefined ? dist(d.noeuds[p.a], d.noeuds[p.b]) * ETOFFES[p.m].lin : planches(d, p) * PLANCHE.masse * (dist(d.noeuds[p.a], d.noeuds[p.d!]) / ETOFFES.planche.long)), 0);
export function boite(d: Dessin): [P3, P3] { const m: [P3, P3] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const p of d.noeuds) for (let k = 0; k < 3; k++) { m[0][k] = Math.min(m[0][k], p[k]); m[1][k] = Math.max(m[1][k], p[k]); } return d.noeuds.length ? m : [[0, 0, 0], [0, 0, 0]]; }

/** Jusqu'où l'on peut allonger un pied (m). */
export const PIED = 1.2;
/** La même forme, mise au terrain : ses pieds descendent jusqu'au sol. Un pied droit est coupé plus long ; un pied penché reçoit un piquet. */
export function adapter(d: Dessin, sol: (x: number, z: number) => number): Dessin {
  const r = copie(d), n = d.noeuds.length;
  for (let i = 0; i < n; i++) {
    const p = r.noeuds[i]; if (p[1] > 0.02) continue;
    const y = sol(p[0], p[2]), trou = p[1] - y; if (trou <= 0.02 || trou > PIED) continue;
    const au = r.pieces.filter((q) => q.c === undefined && (q.a === i || q.b === i)), [q] = au, o = q && r.noeuds[q.a === i ? q.b : q.a];
    if (au.length === 1 && q.m !== 'corde' && Math.hypot(o[0] - p[0], o[2] - p[2]) < 0.02 && dist(o, p) + trou <= ETOFFES[q.m].long) p[1] = y;
    else if (au.length) r.pieces.push({ m: au.some((q) => q.m === 'buche') && trou <= 0.5 ? 'buche' : 'baton', a: r.noeuds.push([p[0], y, p[2]]) - 1, b: i });
  }
  return r;
}

/** Toute forme reçue (gardée par le navigateur) passe par ici : rien de ce qu'elle dit n'est cru sans être vérifié. */
export function normaliser(o: unknown): Dessin | null {
  const x = o as Partial<Dessin> | null; if (!x || !Array.isArray(x.noeuds) || !Array.isArray(x.pieces) || x.noeuds.length > LIMITES.noeuds || x.pieces.length > LIMITES.pieces) return null;
  const ok = (v: unknown, m: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m, N = x.noeuds.length, id = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < N;
  if (!x.noeuds.every((p) => Array.isArray(p) && p.length === 3 && ok(p[0], LIMITES.long) && ok(p[1], LIMITES.haut) && p[1] >= 0 && ok(p[2], LIMITES.long))) return null;
  const d = vide(typeof x.nom === 'string' ? x.nom.slice(0, 40).replace(/[<>&"]/g, '') : undefined); d.noeuds = x.noeuds.map((p) => [...p] as P3);
  for (const p of x.pieces) {
    if (!p || !Object.hasOwn(ETOFFES, p.m) || !id(p.a) || !id(p.b) || p.a === p.b || (p.m === 'planche') !== (p.c !== undefined)) return null;
    if (p.m === 'planche') { if (!id(p.c) || !id(p.d) || new Set([p.a, p.b, p.c, p.d]).size < 4 || dist(d.noeuds[p.a], d.noeuds[p.d]) > 0.53 || dist(d.noeuds[p.b], d.noeuds[p.c]) > 0.53) return null; d.pieces.push({ m: p.m, a: p.a, b: p.b, c: p.c, d: p.d }); }
    else { if (dist(d.noeuds[p.a], d.noeuds[p.b]) > ETOFFES[p.m].long + 0.01) return null; d.pieces.push({ m: p.m, a: p.a, b: p.b }); }
  }
  ranger(d); return d;
}

// --- Deux exemples, faits avec les mêmes gestes que ceux du joueur ---
const deux = (d: Dessin, m: Exclude<Etoffe, 'planche'>, a: [number, number], b: [number, number], w: number) => { for (const s of [-1, 1]) tendre(d, m, [a[0], a[1], s * w], [b[0], b[1], s * w]); };
export function tabouret(): Dessin {
  const d = vide('le tabouret'), w = 0.18, h = 0.44;
  for (const s of [-1, 1]) deux(d, 'baton', [s * w, 0], [s * w, h], w);
  deux(d, 'baton', [-w, h], [w, h], w); deux(d, 'baton', [-w, 0.16], [w, 0.16], w);
  for (const s of [-1, 1]) for (const y of [0.16, h]) tendre(d, 'baton', [s * w, y, -w], [s * w, y, w]);
  plancher(d, [-w, h, -w], [w, h, -w], [w, h, w], [-w, h, w]); return d;
}
export function pont(): Dessin {
  const d = vide('le pont'), w = 0.25, y = 0.3, H = 0.86, s = 0.7;
  for (const k of [-1, 1]) { deux(d, 'baton', [k * 2 * s, 0], [k * 2 * s, y], w); tendre(d, 'baton', [k * 2 * s, 0, -w], [k * 2 * s, y, w]); }
  // Deux poutres en triangles, le tablier en bas : sans leurs diagonales, elles ne tiendraient pas un homme.
  deux(d, 'baton', [-2 * s, y], [0, y], w); deux(d, 'baton', [0, y], [2 * s, y], w); deux(d, 'baton', [-1.5 * s, H], [0.5 * s, H], w); deux(d, 'baton', [0.5 * s, H], [1.5 * s, H], w);
  for (let i = -2; i < 2; i++) { const m = (i + 0.5) * s; deux(d, 'baton', [i * s, y], [m, H], w); deux(d, 'baton', [m, H], [(i + 1) * s, y], w); deux(d, 'baton', [m, y], [m, H], w); }
  for (let i = -2; i <= 2; i++) tendre(d, 'baton', [i * s, y, -w], [i * s, y, w]);
  for (let i = -2; i < 2; i++) { tendre(d, 'baton', [i * s, y, i % 2 ? w : -w], [(i + 1) * s, y, i % 2 ? -w : w]); plancher(d, [i * s, y, -w], [(i + 1) * s, y, -w], [(i + 1) * s, y, w], [i * s, y, w]); }
  return d;
}
export const MODELES: readonly (() => Dessin)[] = [tabouret, pont];
