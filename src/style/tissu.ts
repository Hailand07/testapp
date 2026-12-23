/**
 * Les vêtements : de vraies étoffes, que l'on porte et que l'on ôte. Rien ici n'est de la peau repeinte.
 * Une étoffe est faite de points reliés par des fils qui ne s'étirent presque pas. Elle pèse (la pesanteur du lieu), prend l'air et l'eau, et le corps la pousse.
 * Elle ne tient à lui que là où on l'attache : une ceinture, une épaule. Elle se coupe sur mesure : la même coupe habille tous les corps.
 * Aucun affichage ici.
 */
import type { P3 } from './pliage';
import { BORD, CAPE, CEINTURE, GALON, TISSU, type Corps } from './squelette';

/** Où est celui qui porte l'étoffe, et ce qui agit sur elle. `eau` : hauteur de la surface, dans le monde ; `vent` : m/s, dans le monde. */
export interface Monde { x: number; y: number; z: number; cap: number; g: number; vent: P3; eau: number | null }
export const CALME: Monde = { x: 0, y: 0, z: 0, cap: 0, g: 9.81, vent: [0, 0, 0], eau: null };
export type Habit = 'pagne' | 'corsage' | 'drape' | 'robe' | 'tunique' | 'cape' | 'manteau';

type Prises = [number, number][];
/** Un point de l'étoffe : où il est au repos (repère du corps au repos), à quoi il s'attache, et de combien il peut s'en écarter (m, pour un adulte). */
interface Point { p: P3; os: Prises; jeu: number; marge: number }
const LIBRE = 9;
const borne = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Le corps, vu par l'étoffe : des formes rondes de section en section. `l` : demi-largeur de la partie plate ; un membre n'en a pas. */
interface Section { c: P3; l: number; r: number; os: Prises }

/** Les mesures d'un corps au repos : sections, tours de taille, points de la peau. */
class Mannequin {
  readonly H: number;
  readonly formes: [Section, Section][] = [];
  /** Les formes des bras : seule une cape passe par-dessus ; ailleurs l'étoffe les ignore, elle s'y accrocherait. */
  bras = [0, 0];
  /** Celles des jambes. */
  jambe = [0, 0];
  private buste: number[] = [];
  /** Le buste et le dessus des épaules : là où une bande se pose. */
  private dessus: number[] = [];
  private jambes: number[] = [];
  constructor(readonly c: Corps) {
    this.H = c.haut;
    const nom = (i: number) => c.mv.os[c.porteur[i]] ?? '';
    for (let i = 0; i < c.facettes; i++) {
      const n = nom(i);
      if (/pelvis|spine|clavicle/.test(n)) this.buste.push(i); else if (/thigh|calf/.test(n)) this.jambes.push(i);
      if (/pelvis|spine|clavicle|upperarm/.test(n) && [0, 1, 2].every((s) => Math.abs(c.p[c.tris[i * 3 + s] * 3]) < c.repos('upperarm_l')[0] * 1.05)) this.dessus.push(i);
    }
    const y = (o: string) => c.repos(o)[1], hanche = y('thigh_l'), epaule = y('upperarm_l');
    // Le tronc : sept tranches, de l'entrejambe au creux des épaules.
    const T: Section[] = [];
    for (let k = 0; k <= 7; k++) {
      const Y = hanche - 0.045 * this.H + (epaule - 0.012 * this.H - hanche + 0.045 * this.H) * (k / 7), S = this.coupe(Y, k < 2 ? [...this.buste, ...this.jambes] : this.buste);
      const [x, a, b] = [Math.max(...S.map((q) => Math.abs(q.p[0]))), Math.min(...S.map((q) => q.p[2])), Math.max(...S.map((q) => q.p[2]))];
      const r = (b - a) / 2; T.push({ c: [0, Y, (a + b) / 2], r, l: Math.max(0, x - r), os: moyenne(S.map((q) => q.os)) });
    }
    // Les bras d'abord : le tronc et les jambes auront le dernier mot.
    this.bras[0] = this.formes.length;
    for (const s of ['l', 'r']) this.membre([`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], [[0, 0.05], [0, 0.55], [1, 0], [1, 0.45], [1, 0.9], [1, 1.35]], new RegExp(`(arm|hand)_${s}`));
    this.bras[1] = this.formes.length;
    for (let k = 0; k < 7; k++) this.formes.push([T[k], T[k + 1]]);
    this.jambe[0] = this.formes.length;
    for (const s of ['l', 'r']) this.membre([`thigh_${s}`, `calf_${s}`, `foot_${s}`], [[0, 0.12], [0, 0.55], [1, 0], [1, 0.3], [1, 0.75], [1, 1]], new RegExp(`(thigh|calf|foot)_${s}`));
    this.jambe[1] = this.formes.length;
    const cou = c.repos('neck_01'), tete = c.repos('head'), O = c.mv.os.indexOf.bind(c.mv.os);
    this.formes.push([{ c: [0, cou[1] - 0.01 * this.H, cou[2]], r: 0.036 * this.H, l: 0, os: [[O('neck_01'), 1]] }, { c: [0, tete[1] + 0.045 * this.H, tete[2] + 0.01 * this.H], r: 0.052 * this.H, l: 0, os: [[O('head'), 1]] }]);
  }
  /** Un membre : des anneaux autour de l'os, au rayon de la peau. */
  private membre(noms: [string, string, string], ou: [number, number][], quels: RegExp): void {
    const { c } = this, J = noms.map((n) => c.repos(n)), V = this.sommets(quels);
    const S = ou.map(([o, t]): Section => {
      const [A, B] = [J[o], J[o + 1]], d = [0, 1, 2].map((k) => B[k] - A[k]), L = Math.hypot(...d), u = d.map((v) => v / L), m = [0, 1, 2].map((k) => A[k] + d[k] * t);
      const pres = V.filter((i) => { const q = [0, 1, 2].map((k) => c.p[i * 3 + k] - m[k]), a = q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; return Math.abs(a) < 0.026 * this.H && Math.hypot(...q) < 0.09 * this.H; });
      const g = [0, 1, 2].map((k) => { const l = pres.map((i) => c.p[i * 3 + k]); return (Math.min(...l) + Math.max(...l)) / 2; });
      const a = (g[0] - m[0]) * u[0] + (g[1] - m[1]) * u[1] + (g[2] - m[2]) * u[2], e = g.map((v, k) => v - a * u[k]) as P3;
      const R = pres.map((i) => { const q = [0, 1, 2].map((k) => c.p[i * 3 + k] - e[k]), b = q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; return Math.hypot(...q.map((v, k) => v - b * u[k])); }).sort((x, y) => x - y);
      return { c: e, l: 0, r: R[Math.floor(R.length * 0.8)] ?? 0.04 * this.H, os: moyenne(pres.map((i) => c.tenu(i))) };
    });
    for (let k = 0; k < S.length - 1; k++) this.formes.push([S[k], S[k + 1]]);
  }
  private sommets(quels: RegExp): number[] {
    const v = new Set<number>();
    for (let i = 0; i < this.c.facettes; i++) if (quels.test(this.c.mv.os[this.c.porteur[i]] ?? '')) for (let s = 0; s < 3; s++) v.add(this.c.tris[i * 3 + s]);
    return [...v];
  }
  /** Où le plan horizontal `y` coupe des facettes. */
  private coupe(y: number, F: number[]): { p: P3; os: Prises }[] {
    const { p, tris } = this.c, R: { p: P3; os: Prises }[] = [];
    for (const f of F) for (let s = 0; s < 3; s++) {
      const [a, b] = [tris[f * 3 + s], tris[f * 3 + ((s + 1) % 3)]], [u, v] = [p[a * 3 + 1] - y, p[b * 3 + 1] - y];
      if (u * v > 0 || u === v) continue;
      const t = u / (u - v); R.push({ p: [p[a * 3] + (p[b * 3] - p[a * 3]) * t, y, p[a * 3 + 2] + (p[b * 3 + 2] - p[a * 3 + 2]) * t], os: this.c.tenu(t < 0.5 ? a : b) });
    }
    return R;
  }
  /** Un fil tendu autour du corps à la hauteur `y` : `n` points à pas égal, à partir du dos ; il passe tout droit par-dessus les creux. */
  tour(y: number, n: number, ecart: number, fermee = true, depart = 0, part = 1): { points: Point[]; long: number } {
    const S = this.coupe(y, y < this.c.repos('thigh_l')[1] + 0.02 * this.H ? [...this.buste, ...this.jambes] : this.buste);
    const P = S.map((q) => q.p).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    const sens = (o: P3, a: P3, b: P3) => (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]);
    const moitie = (L: P3[]) => { const r: P3[] = []; for (const q of L) { while (r.length > 1 && sens(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop(); r.push(q); } r.pop(); return r; };
    let E = [...moitie(P), ...moitie([...P].reverse())];
    const c = [0, E.reduce((s, q) => s + q[2], 0) / E.length];
    // On part du milieu du dos.
    const k0 = E.reduce((m, q, i) => (Math.atan2(q[0], -(q[2] - c[1])) >= 0 && Math.atan2(q[0], -(q[2] - c[1])) < Math.atan2(E[m][0], -(E[m][2] - c[1])) + (Math.atan2(E[m][0], -(E[m][2] - c[1])) < 0 ? 9 : 0) ? i : m), 0);
    E = [...E.slice(k0), ...E.slice(0, k0)];
    E = E.map((q, i) => { const [a, b] = [E[(i + E.length - 1) % E.length], E[(i + 1) % E.length]], t = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(t[0], t[1]) || 1; return [q[0] + (t[1] / l) * ecart, y, q[2] - (t[0] / l) * ecart]; });
    const D = E.map((q, i) => { const b = E[(i + 1) % E.length]; return Math.hypot(b[0] - q[0], b[2] - q[2]); }), long = D.reduce((a, b) => a + b, 0);
    const points = Array.from({ length: n }, (_, j): Point => {
      let s = (((depart + (part * j) / (fermee ? n : n - 1)) % 1) + 1) % 1 * long, i = 0;
      while (s > D[i] && i < D.length - 1) s -= D[i++];
      const [a, b] = [E[i], E[(i + 1) % E.length]], t = s / (D[i] || 1), p: P3 = [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
      return { p, os: this.pres(p, S), jeu: LIBRE, marge: ecart };
    });
    return { points, long };
  }
  /** Une jupe : à la ceinture elle suit le bassin, plus bas la cuisse qui est derrière elle ; `d`, la distance sous la ceinture (m), dit aussi combien elle flotte. */
  jupe(p: P3, d: number): { os: Prises; jeu: number } {
    const doux = (x: number) => { const t = borne(x, 0, 1); return t * t * (3 - 2 * t); }, O = (n: string) => this.c.mv.os.indexOf(n), b = 0.92 * doux(d / (0.17 * this.H)), g = doux(0.5 + p[0] / (0.13 * this.H));
    return { os: ([[O('pelvis'), 1 - b], [O('thigh_l'), b * g], [O('thigh_r'), b * (1 - g)]] as Prises).filter(([, w]) => w > 0.004), jeu: 0.02 + 0.45 * d };
  }
  /** Ne garde que les os du tronc. */
  tronc(os: Prises): Prises { const l = os.filter(([o]) => /pelvis|spine/.test(this.c.mv.os[o] ?? '')); return l.length ? moyenne([l]) : [[this.c.mv.os.indexOf('spine_03'), 1]]; }
  private pres(p: P3, S: { p: P3; os: Prises }[]): Prises {
    const l = [...S].sort((a, b) => Math.hypot(a.p[0] - p[0], a.p[2] - p[2]) - Math.hypot(b.p[0] - p[0], b.p[2] - p[2])).slice(0, 5);
    return moyenne(l.map((q) => q.os));
  }
  /** Le point de la peau du buste le plus loin de `o` dans la direction `d`. */
  toucher(o: P3, d: P3, ecart: number): Point | null {
    const { p, tris } = this.c; let loin = -1, r: Point | null = null;
    for (const f of this.dessus) {
      const [a, b, c] = [0, 1, 2].map((s) => tris[f * 3 + s]), V = (i: number): P3 => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], A = V(a);
      const e = V(b).map((v, k) => v - A[k]) as P3, g = V(c).map((v, k) => v - A[k]) as P3;
      const x = (u: P3, v: P3): P3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = (u: P3, v: P3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      const q = x(d, g), k = s(e, q); if (Math.abs(k) < 1e-12) continue;
      const t: P3 = [o[0] - A[0], o[1] - A[1], o[2] - A[2]], u = s(t, q) / k, w = x(t, e), v = s(d, w) / k, L = s(g, w) / k;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001 || L <= loin) continue;
      loin = L; const os = u + v < 0.4 ? a : u > v ? b : c;
      r = { p: [o[0] + d[0] * (L + ecart), o[1] + d[1] * (L + ecart), o[2] + d[2] * (L + ecart)], os: moyenne([this.c.tenu(a), this.c.tenu(b), this.c.tenu(c), this.c.tenu(os)]), jeu: LIBRE, marge: ecart };
    }
    return r;
  }
}
/** Les os qui tiennent en moyenne plusieurs points, les quatre plus forts. */
function moyenne(L: Prises[]): Prises {
  const m = new Map<number, number>();
  for (const l of L) for (const [o, w] of l) m.set(o, (m.get(o) ?? 0) + w);
  const r = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), t = r.reduce((s, x) => s + x[1], 0) || 1;
  return r.map(([o, w]) => [o, w / t]);
}

const mannequins = new WeakMap<Corps, Mannequin>();
const mannequin = (c: Corps): Mannequin => { let m = mannequins.get(c); if (!m) mannequins.set(c, (m = new Mannequin(c))); return m; };

/** Une étoffe coupée : une ou plusieurs pièces quadrillées, leurs fils et leurs facettes. */
class Coupe {
  points: Point[] = [];
  /** Fils : deux points, leur longueur, et leur raideur (1 : la trame ; moins : le biais et le pli). */
  fils: [number, number, number, number][] = [];
  facettes: { a: number; b: number; c: number; genre: number; lisse: number }[] = [];
  /** Longueur d'étoffe entre un point et son attache, et cette attache. */
  laisses: [number, number, number][] = [];
  /** Une pièce de `n` colonnes. `large(i)` : longueur de fil entre deux colonnes au rang i ; `haut(i)` : entre les rangs i et i+1. */
  piece(rangs: Point[][], fermee: boolean, large: (i: number, j: number) => number, haut: (i: number, j: number) => number, genre: (i: number, j: number) => number, raide = 0.25): void {
    const o = this.points.length, n = rangs[0].length, R = rangs.length, id = (i: number, j: number) => o + i * n + ((j + n) % n);
    this.points.push(...rangs.flat());
    for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) {
      const suite = fermee || j < n - 1;
      if (i < R - 1) this.fils.push([id(i, j), id(i + 1, j), haut(i, j), 1]);
      if (suite) this.fils.push([id(i, j), id(i, j + 1), large(i, j), 1]);
      if (i < R - 1 && suite) {
        const d = Math.hypot((large(i, j) + large(i + 1, j)) / 2, haut(i, j));
        this.fils.push([id(i, j), id(i + 1, j + 1), d, 0.16], [id(i, j + 1), id(i + 1, j), d, 0.16]);
        const bord = (fermee ? 0 : j === 0 ? 1 : 0) + (fermee ? 0 : j === n - 2 ? 2 : 0), g = genre(i, j);
        const [a, b, c, e] = [id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)];
        // On ne trace que les bords de l'étoffe : ses plis se voient par la lumière. `lisse` : 1 cache le côté en face de a, 2 de b, 4 de c.
        const [h0, h1] = [i === 0 ? 0 : 1, i === R - 2 ? 0 : 1], [g0, g1] = [bord & 1 ? 0 : 1, bord & 2 ? 0 : 1];
        if ((i + j) % 2) this.facettes.push({ a, b, c, genre: g, lisse: 1 + 2 * h0 + 4 * g0 }, { a: c, b, c: e, genre: g, lisse: 1 * h1 + 2 * g1 + 4 });
        else this.facettes.push({ a, b, c: e, genre: g, lisse: 1 * h1 + 2 + 4 * g0 }, { a, b: e, c, genre: g, lisse: 1 * g1 + 2 * h0 + 4 });
      }
      if (i < R - 2) this.fils.push([id(i, j), id(i + 2, j), haut(i, j) + haut(i + 1, j), raide * 0.2]);
      if (fermee || j < n - 2) this.fils.push([id(i, j), id(i, j + 2), large(i, j) + large(i, j + 1), raide * 0.12]);
    }
    for (let j = 0; j < n; j++) { let l = 0, a = 0; for (let i = 0; i < R; i++) { if (rangs[i][j].jeu < 0.03) { a = i; l = 0; } else if (i > a && rangs[a][j].jeu < 0.03) this.laisses.push([id(i, j), id(a, j), l]); if (i < R - 1) l += haut(i, j); } }
  }
}

/** Les coupes. Tout se mesure en parts de la taille `H` de celui qui le porte. */
const COUPES: Record<Habit, (m: Mannequin) => Coupe> = {
  /** Une pièce d'étoffe enroulée autour de la taille, un pan par-dessus l'autre, tenue par un cordon noué. */
  pagne: (m) => { const c = new Coupe(); jupe(c, m, { haut: 0.592, bas: 0.315, n: 38, rangs: 9, ample: 1.75, croise: 0.3 }); cordon(c, m, 0.592); return c; },
  /** Une longue bande : elle part de la ceinture, monte sur l'épaule droite, et redescend dans le dos. */
  drape: (m) => { const c = new Coupe(); echarpe(c, m, { x0: 0.028, x1: -0.066, x2: 0.02, large0: 0.15, large1: 0.066, n: 7, bas: 0.592 }); return c; },
  /** Un fourreau serré sous les bras, ceinturé, qui s'évase jusqu'aux mollets ; deux bretelles. */
  robe: (m) => { const c = new Coupe(); fourreau(c, m, { haut: 0.772, taille: 0.625, bas: 0.2, n: 30, ample: 1.55 }); for (const s of [1, -1]) echarpe(c, m, { x0: 0.05 * s, x1: 0.067 * s, x2: 0.05 * s, large0: 0.028, large1: 0.022, n: 3, bas: 0.765 }); cordon(c, m, 0.625); return c; },
  /** Le haut seul : il rentre dans la ceinture du pagne. */
  corsage: (m) => { const c = new Coupe(); fourreau(c, m, { haut: 0.772, taille: 0.59, bas: 0.59, n: 28, ample: 1 }, 1); return c; },
  tunique: (m) => { const c = new Coupe(); fourreau(c, m, { haut: 0.768, taille: 0.6, bas: 0.33, n: 30, ample: 1.7 }); for (const s of [1, -1]) echarpe(c, m, { x0: 0.045 * s, x1: 0.068 * s, x2: 0.05 * s, large0: 0.045, large1: 0.036, n: 3, bas: 0.76 }); return c; },
  /** Une cape taillée en rond, attachée autour du cou, ouverte devant ; tout le reste est libre. */
  cape: (m) => ronde(m, 0.6, 11),
  /** La même, jusqu'aux chevilles. */
  manteau: (m) => ronde(m, 0.79, 14),
};
/** Une cape de longueur `part` (de la taille), en `R` rangs. */
function ronde(m: Mannequin, part: number, R: number): Coupe {
  const c = new Coupe(), { H } = m, n = 25, long = part * H, pas = long / (R - 1), cou = m.c.repos('neck_01'), O = m.c.mv.os.indexOf('spine_03'), N = m.c.mv.os.indexOf('neck_01');
  const rho = (i: number) => 0.058 * H + i * pas * (i < 4 ? 0.78 : 0.5) + (i < 4 ? 0 : 4 * pas * 0.28), a = (j: number) => ((j / (n - 1)) * 1.62 + 0.19) * Math.PI;
  const rangs = Array.from({ length: R }, (_, i) => Array.from({ length: n }, (_, j): Point => {
    const r = 0.058 * H + Math.min(i * pas, 0.075 * H) + i * 0.004 * H, y = cou[1] + 0.004 * H - Math.max(0, i * pas - 0.06 * H) * 0.9 - (i ? 0.004 * H : 0) - 0.02 * H * Math.max(0, Math.cos(a(j)));
    const q = a(j); return { p: [Math.sin(q) * r * 1.12, y, cou[2] + 0.012 * H + Math.cos(q) * r * (1 + 0.03 * (j % 2))], os: [[O, 0.7], [N, 0.3]], jeu: i === 0 ? 0 : i === 1 ? 0.02 : LIBRE, marge: 0.017 * H };
  }));
  c.piece(rangs, false, (i) => (rho(i) * 1.62 * Math.PI) / (n - 1), () => pas, (i) => (i === R - 2 || i === 0 ? GALON : CAPE), 0.5);
  return c;
}
const loin = (a: Point, b: Point) => Math.max(0.002, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]));
/** L'étoffe suit la hanche : entre deux rangs, sa longueur est celle de la surface, pas celle de la verticale. */
const surface = (R: Point[][]) => { const L = R.slice(1).map((r, i) => Math.max(...r.map((q, j) => loin(q, R[i][j])))); return (i: number): number => L[Math.min(i, L.length - 1)]; };
/** Un tube fendu qui se croise devant : la jupe. */
function jupe(c: Coupe, m: Mannequin, o: { haut: number; bas: number; n: number; rangs: number; ample: number; croise: number }): void {
  const { H } = m, R = o.rangs, y = (i: number) => (o.haut + ((o.bas - o.haut) * i) / (R - 1)) * H, y1 = m.c.repos('thigh_l')[1] - 0.03 * H;
  const L: number[] = [], part = 1 + o.croise;
  const rangs = Array.from({ length: R }, (_, i) => {
    const t = i / (R - 1), { points, long } = m.tour(Math.max(y(i), y1), o.n, (0.0085 + 0.003 * t) * H, false, 0.31, part);
    L.push(Math.max(long, L[i - 1] ?? 0));
    return points.map((q, j): Point => ({ p: [q.p[0] * (1 + 0.03 * t * (j % 2 ? 1 : -1)), y(i), q.p[2] * (1 + 0.05 * t * (j % 2 ? 1 : -1))], os: q.os, jeu: i === 0 ? 0 : 0.014, ...(i > 1 && m.jupe(q.p, (o.haut - o.bas) * H * t)), marge: (0.0085 + 0.003 * t + 0.0045 * borne((j / (o.n - 1) - 0.72) * 8, 0, 1)) * H }));
  });
  c.piece(rangs, false, (i) => (L[i] * part * (1 + (o.ample - 1) * Math.min(1, (i / (R - 1)) * 1.5))) / (o.n - 1), surface(rangs), (i) => (i === R - 2 ? BORD : TISSU));
}
/** Un tube fermé du buste aux jambes, serré à la taille. */
function fourreau(c: Coupe, m: Mannequin, o: { haut: number; taille: number; bas: number; n: number; ample: number }, basR = 10): void {
  const { H } = m, hautR = 5, R = hautR + basR, y1 = m.c.repos('thigh_l')[1] - 0.03 * H;
  const y = (i: number) => (i < hautR ? o.haut + ((o.taille - o.haut) * i) / hautR : o.taille + ((o.bas - o.taille) * (i - hautR)) / Math.max(1, basR - 1)) * H;
  const L: number[] = [];
  const rangs = Array.from({ length: R }, (_, i) => {
    const t = Math.max(0, (i - hautR) / Math.max(1, basR - 1)), { points: devant, long } = m.tour(Math.max(y(i), y1), o.n, 0.0095 * H); L.push(i > hautR + 1 ? Math.max(long, L[i - 1]) : long);
    // Sous les bras, l'encolure descend ; le tronc seul la porte, pas les épaules.
    const cote = m.tour(Math.max(y(i) - 0.045 * H * Math.max(0, 1 - i / hautR), y1), o.n, 0.0095 * H).points, lx = Math.max(...devant.map((q) => Math.abs(q.p[0])));
    const points = devant.map((q, j): Point => { const t = borne((Math.abs(q.p[0]) / lx - 0.55) / 0.4, 0, 1), g = t * t * (3 - 2 * t), b = cote[j]; return i >= hautR ? q : { ...q, p: [0, 1, 2].map((s) => q.p[s] * (1 - g) + b.p[s] * g) as P3, os: m.tronc(g > 0.5 ? b.os : q.os) }; });
    const jeu = i === 0 ? 0.002 : i < hautR ? 0.012 : i === hautR ? 0 : i === hautR + 1 ? 0.016 : LIBRE;
    return points.map((q, j): Point => ({ p: [q.p[0] * (1 + 0.05 * t * (j % 2 ? 1 : -1)), i < hautR ? q.p[1] : y(i), q.p[2] * (1 + 0.05 * t * (j % 2 ? 1 : -1))], os: q.os, jeu, ...(jeu === LIBRE && m.jupe(q.p, (o.taille - o.bas) * H * t)), marge: (0.0095 + 0.005 * t) * H }));
  });
  c.piece(rangs, true, (i) => (L[i] * (i < hautR ? 1.03 : 1 + (o.ample - 1) * Math.min(1, ((i - hautR) / Math.max(1, basR - 1)) * 1.4))) / o.n, surface(rangs), (i) => ((i === R - 2 && basR > 1) || i === 0 ? BORD : TISSU));
}
/** Une bande qui passe par-dessus une épaule, de la ceinture devant à la ceinture derrière. `x` : où passe son milieu devant, sur l'épaule, derrière. */
function echarpe(c: Coupe, m: Mannequin, o: { x0: number; x1: number; x2: number; large0: number; large1: number; n: number; bas: number }): void {
  const { H } = m, yc = m.c.repos('upperarm_l')[1] - 0.045 * H, zc = m.c.repos('spine_03')[2] + 0.02 * H, court = yc - o.bas * H, devant = Math.max(2, Math.round(court / (0.032 * H))), rond = 8, rangs: Point[][] = [];
  const total = devant * 2 + rond;
  for (let i = 0; i <= total; i++) {
    const s = i / total, u = s < 0.5 ? s * 2 : 2 - s * 2, k = u * u * (3 - 2 * u), x = (s < 0.5 ? o.x0 : o.x2) * (1 - k) + o.x1 * k, large = o.large0 * (1 - k) + o.large1 * k;
    const an = i <= devant ? 0 : i >= devant + rond ? Math.PI : ((i - devant) / rond) * Math.PI, y = i < devant ? o.bas * H + (court * i) / devant : i > devant + rond ? o.bas * H + (court * (total - i)) / devant : yc;
    rangs.push(Array.from({ length: o.n }, (_, j): Point => {
      const v = (j / (o.n - 1) - 0.5) * large, q = m.toucher([(x + v) * H, y, zc], [0, Math.sin(an), Math.cos(an)], (0.0095 + 0.0022 * (j % 2)) * H) ?? rangs[i - 1]?.[j] ?? { p: [(x + v) * H, y, zc], os: [[m.c.mv.os.indexOf('spine_03'), 1]] as Prises, jeu: 0, marge: 0.01 * H };
      const bout = Math.min(i, total - i);
      return { ...q, p: [...q.p], jeu: bout === 0 ? 0 : u > 0.9 ? 0.004 : o.n < 4 ? 0.006 : 0.012 + 0.035 * Math.min(1, bout / 3) * (1 - u), marge: 0.0105 * H };
    }));
  }
  c.piece(rangs, false, (i, j) => loin(rangs[i][j], rangs[i][Math.min(o.n - 1, j + 1)]) * 1.1, (i, j) => loin(rangs[i][j], rangs[Math.min(total, i + 1)][j]) * 1.03, (_, j) => (o.n < 5 ? TISSU : j === 0 || j === o.n - 2 ? GALON : CAPE));
}
/** Un cordon autour de la taille, noué devant : deux bouts pendent. */
function cordon(c: Coupe, m: Mannequin, y: number): void {
  const { H } = m, n = 16, rangs = [0.008, 0, -0.008].map((d, i) => m.tour((y + d) * H, n, (i === 1 ? 0.0185 : 0.0135) * H).points.map((q): Point => ({ ...q, jeu: 0 })));
  c.piece(rangs, true, () => 1, () => 1, () => CEINTURE);
  const T = m.tour(y * H, 40, 0.02 * H).points;
  [[17, 0.12], [18, 0.095]].forEach(([k, long], q) => {
    const a = T[k], pas = (long * H) / 5, l = 0.011 * H;
    c.piece(Array.from({ length: 6 }, (_, i) => [0, 1].map((j): Point => ({ p: [a.p[0] + (j - 0.5) * l, a.p[1] - i * pas, a.p[2] + 0.004 * H * (q + i * 0.3)], os: a.os, jeu: i === 0 ? 0 : LIBRE, marge: 0.017 * H }))), false, () => l, () => pas, () => CEINTURE, 0.6);
  });
}

const SECTEURS = 24, ETAGES = 16;
/** Une étoffe portée : elle vit d'image en image, dans le repère de celui qui la porte (il regarde vers +x). */
export class Etoffe {
  readonly points: P3[];
  readonly facettes: Coupe['facettes'];
  private coupe: Coupe; private m: Mannequin;
  private p: Float32Array; private q: Float32Array; private a0: Float32Array; private a1: Float32Array; private norm: Float32Array;
  private f0: Float32Array; private f1: Float32Array;
  private lieu: Monde | null = null;
  private bouts: Uint16Array; private regle: Float32Array;
  /** Les formes du corps assez proches de chaque point pour le toucher pendant cette image. */
  private proches: Uint8Array; private combien: Uint8Array;
  private tenus: number[] = [];
  private epais: number;
  /** Une cape ou un manteau : par-dessus tout, bras compris. */
  private get ample(): boolean { return this.habit === 'cape' || this.habit === 'manteau'; }
  private jeu: Float32Array; private marge: Float32Array; private f: Float32Array; /** De combien les formes du corps avancent à chaque petit pas. */ private d: Float32Array; private image = 0;
  /** De quel côté du corps chaque point pend (vers sa gauche, devant), et ces deux directions maintenant. */
  private cote: Float32Array; private sens = [0, 0, 1, 1, 0, 0];
  /** Le tour des étoffes de dessous : leur rayon autour du bassin, par secteur et par hauteur. */
  private tour = new Float32Array(SECTEURS * ETAGES); private axe = [0, 0, 0];
  /** `dessous` : les étoffes déjà mises ; celle-ci passe par-dessus. */
  constructor(readonly habit: Habit, readonly corps: Corps, private k: number, private dessous: Etoffe[] = []) {
    this.epais = habit === 'drape' && dessous.some((e) => e.habit === 'corsage') ? 0.006 * corps.haut * k : 0;
    this.m = mannequin(corps); this.coupe = COUPES[habit](this.m); this.facettes = this.coupe.facettes;
    const n = this.coupe.points.length;
    this.points = this.coupe.points.map(() => [0, 0, 0]);
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.a0 = new Float32Array(n * 3); this.a1 = new Float32Array(n * 3); this.norm = new Float32Array(n * 3);
    this.f0 = new Float32Array(this.m.formes.length * 14); this.f1 = new Float32Array(this.m.formes.length * 14);
    this.coupe.points.forEach((q, i) => { if (q.jeu < LIBRE) this.tenus.push(i); });
    this.jeu = Float32Array.from(this.coupe.points, (q) => q.jeu); this.marge = Float32Array.from(this.coupe.points, (q) => q.marge * k + this.epais); this.f = new Float32Array(this.f0.length); this.d = new Float32Array(this.f0.length);
    const z0 = corps.repos('pelvis')[2]; this.cote = Float32Array.from(this.coupe.points.flatMap(({ p }) => { const l = Math.hypot(p[0], p[2] - z0) || 1; return [p[0] / l, (p[2] - z0) / l]; }));
    // Ce que chaque fil a besoin de savoir, d'avance : ses bouts, sa longueur, combien il tire et pousse chaque bout.
    const F = this.coupe.fils.filter(([a, b]) => this.coupe.points[a].jeu || this.coupe.points[b].jeu);
    this.bouts = new Uint16Array(F.flatMap(([a, b]) => [a, b]));
    this.regle = new Float32Array(F.flatMap(([a, b, l, r]) => { const [x, y] = [this.coupe.points[a].jeu ? 1 : 0, this.coupe.points[b].jeu ? 1 : 0]; return [l * this.k, r, x / (x + y), y / (x + y)]; }));
    this.proches = new Uint8Array(n * 8); this.combien = new Uint8Array(n);
  }
  /** Où la pose courante emmène les attaches et les formes du corps. */
  private suivre(monte: number, tout: boolean): void {
    const { corps: c, k, m, f1, a1 } = this, P = this.coupe.points, n = tout ? P.length : this.tenus.length;
    for (let j = 0; j < n; j++) { const i = tout ? j : this.tenus[j], { os, p } = P[i]; c.porter(os, p[0], p[1], p[2], k, monte, a1, i * 3); }
    const B = c.mv.os.indexOf('pelvis'), [o, g, d] = [c.suivre(B, 0, 1, 0), c.suivre(B, 1, 1, 0), c.suivre(B, 0, 1, 1)];
    this.sens = [...g.map((v, j) => v - o[j]), ...d.map((v, j) => v - o[j])];
    m.formes.forEach((f, i) => f.forEach((s, e) => {
      const o = i * 14 + e * 7, [x, y, z] = s.c; c.porter(s.os, x, y, z, k, monte, f1, o);
      if (s.l) { c.porter(s.os, x + s.l, y, z, k, monte, f1, o + 3); for (let j = 0; j < 3; j++) f1[o + 3 + j] -= f1[o + j]; }
      f1[o + 6] = s.r * k;
    }));
  }
  /** Le temps passe : `dt` en secondes. Un grand saut (apparition, changement de lieu) la remet en place, déjà retombée. */
  avancer(dt: number, monte: number, M: Monde): P3[] {
    const L = this.lieu, neuf = !L || dt <= 0 || dt > 0.3 || Math.hypot(M.x - L.x, M.y - L.y, M.z - L.z) > 2.5;
    if (L && dt === 0 && M.x === L.x && M.z === L.z) return this.points;
    this.suivre(monte, neuf);
    if (neuf) {
      this.p.set(this.a1); this.q.set(this.a1); this.a0.set(this.a1); this.f0.set(this.f1);
      for (let i = 0; i < 70; i++) this.pas(1 / 60, 3, M, M, 0.9);
    } else {
      // Une jambe rapide demande de plus petits pas : elle pousserait l'étoffe sans la toucher.
      let vite = 0;
      for (let i = this.m.jambe[0] * 14; i < this.m.jambe[1] * 14; i += 7) vite = Math.max(vite, Math.hypot(this.f1[i] - this.f0[i], this.f1[i + 1] - this.f0[i + 1], this.f1[i + 2] - this.f0[i + 2]));
      this.pas(dt, Math.min(6, Math.max(1, Math.ceil(dt / 0.0091), this.ample ? 0 : Math.ceil(vite / 0.035))), L, M, 1);
    }
    this.a0.set(this.a1); this.f0.set(this.f1); this.lieu = { ...M };
    for (let i = 0; i < this.points.length; i++) { const r = this.points[i]; r[0] = this.p[i * 3]; r[1] = this.p[i * 3 + 1]; r[2] = this.p[i * 3 + 2]; }
    return this.points;
  }
  private pas(dt: number, n: number, A: Monde, B: Monde, garde: number): void {
    const { p, q, norm, coupe: C, k } = this, N = C.points.length, d = dt / n, { f, jeu } = this;
    const tour = Math.atan2(Math.sin(B.cap - A.cap), Math.cos(B.cap - A.cap)) / n;
    // Les fils voisins disent d'où l'air la prend.
    norm.fill(0);
    for (const { a, b, c } of C.facettes) {
      const [x, y, z] = [a * 3, b * 3, c * 3], [u0, u1, u2, v0, v1, v2] = [p[y] - p[x], p[y + 1] - p[x + 1], p[y + 2] - p[x + 2], p[z] - p[x], p[z + 1] - p[x + 1], p[z + 2] - p[x + 2]];
      const [n0, n1, n2] = [u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0];
      for (const i of [x, y, z]) { norm[i] += n0; norm[i + 1] += n1; norm[i + 2] += n2; }
    }
    for (let i = 0; i < N; i++) { const l = Math.hypot(norm[i * 3], norm[i * 3 + 1], norm[i * 3 + 2]) || 1; for (let s = 0; s < 3; s++) norm[i * 3 + s] /= l; }
    // Le voisinage est compté large : il reste bon quelques images.
    if (garde < 1 || this.image++ % 3 === 0) this.voisiner();
    this.entourer();
    for (let i = 0; i < f.length; i++) this.d[i] = (this.f1[i] - this.f0[i]) / n;
    for (let e = 1; e <= n; e++) {
      const t = e / n, cap = A.cap + tour * e, [cs, sn] = [Math.cos(tour), Math.sin(tour)], [cc, ss] = [Math.cos(cap), Math.sin(cap)];
      // Le porteur a bougé : l'étoffe, elle, était là où elle était. C'est de là que vient son élan.
      const [X, Y, Z] = [(B.x - A.x) / n, (B.y - A.y) / n, (B.z - A.z) / n], [dx, dz] = [X * cc - Z * ss, X * ss + Z * cc];
      // Celui qui court entraîne l'air qui l'entoure : un habit ajusté y est à l'abri, une cape beaucoup moins.
      const abri = this.ample ? 0.5 : 0.85, vent: P3 = [(B.vent[0] * cc - B.vent[2] * ss) * (1 - abri) + (dx / d) * abri, B.vent[1] * (1 - abri) + (Y / d) * abri, (B.vent[0] * ss + B.vent[2] * cc) * (1 - abri) + (dz / d) * abri];
      for (let i = 0; i < N * 3; i += 3) for (let s = 0; s < 2; s++) { const v = s ? q : p, x = v[i], z = v[i + 2]; v[i] = x * cs - z * sn - dx; v[i + 1] -= Y; v[i + 2] = x * sn + z * cs - dz; }
      const frein = [16, this.ample ? 3 : 2, 5, 0.5].map((v) => 1 - Math.exp(-v * d));
      const mouille = B.eau === null ? -1e9 : B.eau - (A.y + (B.y - A.y) * t);
      for (let i = 0; i < N * 3; i += 3) {
        const eau = p[i + 1] < mouille, g = eau ? B.g * 0.12 : B.g;
        const u = (p[i] - q[i]) / d, v = (p[i + 1] - q[i + 1]) / d, w = (p[i + 2] - q[i + 2]) / d;
        const ru = (eau ? 0 : vent[0]) - u, rv = (eau ? 0 : vent[1]) - v, rw = (eau ? 0 : vent[2]) - w, pn = ru * norm[i] + rv * norm[i + 1] + rw * norm[i + 2];
        // L'air freine sans jamais inverser le mouvement.
        const an = eau ? frein[0] : frein[1], at = eau ? frein[2] : frein[3];
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
        p[i] += (u * garde + ru * at + pn * norm[i] * an) * d; p[i + 1] += (v * garde + rv * at + pn * norm[i + 1] * an - g * d) * d; p[i + 2] += (w * garde + rw * at + pn * norm[i + 2] * an) * d;
      }
      for (let i = 0; i < f.length; i++) f[i] = this.f0[i] + (this.f1[i] - this.f0[i]) * t;
      for (let tourne = 0; tourne < 2; tourne++) {
        const { bouts, regle } = this;
        for (let o = 0, f4 = 0; o < bouts.length; o += 2, f4 += 4) {
          const x = bouts[o] * 3, y = bouts[o + 1] * 3, u = p[y] - p[x], v = p[y + 1] - p[x + 1], w = p[y + 2] - p[x + 2], m = Math.sqrt(u * u + v * v + w * w) || 1e-6, l = regle[f4];
          // Un fil tire ; il ne pousse presque pas : l'étoffe plisse au lieu de se comprimer.
          const e2 = ((m - l) / m) * regle[f4 + 1] * (m > l ? 1 : 0.06), ka = e2 * regle[f4 + 2], kb = e2 * regle[f4 + 3];
          p[x] += u * ka; p[x + 1] += v * ka; p[x + 2] += w * ka; p[y] -= u * kb; p[y + 1] -= v * kb; p[y + 2] -= w * kb;
        }
        for (const [i, a, l] of C.laisses) { const x = i * 3, y = a * 3, u = p[x] - p[y], v = p[x + 1] - p[y + 1], w = p[x + 2] - p[y + 2], m = Math.sqrt(u * u + v * v + w * w), L = l * k * 1.02; if (m > L) { const c = L / m; p[x] = p[y] + u * c; p[x + 1] = p[y + 1] + v * c; p[x + 2] = p[y + 2] + w * c; } }
        const { a0, a1 } = this;
        for (const i of this.tenus) {
          const x = i * 3, j = jeu[i] * k, X = a0[x] + (a1[x] - a0[x]) * t, Y = a0[x + 1] + (a1[x + 1] - a0[x + 1]) * t, Z = a0[x + 2] + (a1[x + 2] - a0[x + 2]) * t;
          const u = p[x] - X, v = p[x + 1] - Y, w = p[x + 2] - Z, m = Math.sqrt(u * u + v * v + w * w);
          if (m > j) { const c = j / (m || 1); p[x] = X + u * c; p[x + 1] = Y + v * c; p[x + 2] = Z + w * c; }
        }
        this.heurter(f);
      }
      // Un bras, ou une jambe, a pu repousser l'étoffe dans l'autre : la peau a le dernier mot.
      this.heurter(f, false);
    }
  }
  /** Une cape passe par-dessus la jupe : on relève le tour de celle-ci, tant que le corps est droit. */
  private entourer(): void {
    this.axe[2] = 0;
    if (!this.ample || !this.dessous.length) return;
    const f = this.f1, o = this.m.bras[1] * 14, d = o + 6 * 14 + 7, dx = f[d] - f[o], dy = f[d + 1] - f[o + 1], dz = f[d + 2] - f[o + 2];
    if (dy < 0.8 * Math.hypot(dx, dy, dz)) return;
    this.axe = [f[o], f[o + 2], f[o + 1] + 0.12]; this.tour.fill(0);
    for (const e of this.dessous) for (const [x, y, z] of e.points) {
      const Y = Math.floor((y / this.axe[2]) * ETAGES); if (Y < 0 || Y >= ETAGES) continue;
      const u = x - this.axe[0], w = z - this.axe[1], m = Math.sqrt(u * u + w * w), s = Math.round((Math.atan2(w, u) / (2 * Math.PI) + 1) * SECTEURS) % SECTEURS;
      for (const b of [Y - 1, Y, Y + 1]) if (b >= 0 && b < ETAGES) this.tour[s * ETAGES + b] = Math.max(this.tour[s * ETAGES + b], m);
    }
  }
  /** Pour chaque point, les formes du corps à portée : huit au plus, largement comptées. */
  private voisiner(): void {
    const { p, f1: f, proches, combien, jeu: J } = this, n = f.length / 14;
    for (let i = 0; i < J.length; i++) {
      let c = 0; const x = i * 3;
      const jeu = J[i], serre = !this.ample;
      if (jeu >= 0.007) for (let q = 0; q < n && c < 8; q++) {
        if (q >= this.m.bras[0] && q < this.m.bras[1] && serre) continue;
        const o = q * 14, ax = f[o], ay = f[o + 1], az = f[o + 2], bx = f[o + 7] - ax, by = f[o + 8] - ay, bz = f[o + 9] - az;
        const t = borne(((p[x] - ax) * bx + (p[x + 1] - ay) * by + (p[x + 2] - az) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
        const u = p[x] - ax - bx * t, v = p[x + 1] - ay - by * t, w = p[x + 2] - az - bz * t, R = Math.max(f[o + 6], f[o + 13]) + Math.sqrt(Math.max(f[o + 3] ** 2 + f[o + 4] ** 2 + f[o + 5] ** 2, f[o + 10] ** 2 + f[o + 11] ** 2 + f[o + 12] ** 2)) + 0.11;
        if (u * u + v * v + w * w < R * R) proches[i * 8 + c++] = q;
      }
      combien[i] = c;
    }
  }
  /** Le corps pousse l'étoffe dehors, et la retient un peu : elle frotte sur la peau. */
  private heurter(f: Float32Array, bras = true): void {
    const { p, q, d, jeu, marge, proches, combien } = this, n = jeu.length, [bras0, bras1] = this.m.bras, [jambe0, jambe1] = this.m.jambe, { sens } = this;
    for (let i = 0; i < n; i++) {
      if (jeu[i] < 0.007) { p[i * 3 + 1] = Math.max(0.004, p[i * 3 + 1]); continue; }
      const x = i * 3, bord = marge[i]; let touche = false; const X0 = p[x], Y0 = p[x + 1], Z0 = p[x + 2]; let D0 = 0, D1 = 0, D2 = 0;
      for (let c = i * 8; c < i * 8 + combien[i]; c++) {
        const q3 = proches[c], o = q3 * 14; if (!bras && q3 >= bras0 && q3 < bras1) continue;
        const ax = f[o], ay = f[o + 1], az = f[o + 2], bx = f[o + 7] - ax, by = f[o + 8] - ay, bz = f[o + 9] - az;
        const t = borne(((p[x] - ax) * bx + (p[x + 1] - ay) * by + (p[x + 2] - az) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
        const r = f[o + 6] + (f[o + 13] - f[o + 6]) * t + bord + (q3 >= bras0 && q3 < bras1 ? 0.012 : q3 >= jambe0 && q3 < jambe1 && jeu[i] > 0.03 ? 0.006 : 0);
        let u = p[x] - ax - bx * t, v = p[x + 1] - ay - by * t, w = p[x + 2] - az - bz * t;
        const lx = f[o + 3] + (f[o + 10] - f[o + 3]) * t, ly = f[o + 4] + (f[o + 11] - f[o + 4]) * t, lz = f[o + 5] + (f[o + 12] - f[o + 5]) * t, l2 = lx * lx + ly * ly + lz * lz;
        if (l2 > 1e-8) { const s = borne((u * lx + v * ly + w * lz) / l2, -1, 1); u -= lx * s; v -= ly * s; w -= lz * s; }
        const m2 = u * u + v * v + w * w;
        if (m2 >= r * r || m2 < 1e-10) continue;
        D0 = d[o] + (d[o + 7] - d[o]) * t; D1 = d[o + 1] + (d[o + 8] - d[o + 1]) * t; D2 = d[o + 2] + (d[o + 9] - d[o + 2]) * t;
        if (bras && q3 >= jambe0 && q3 < jambe1 && jeu[i] > 0.03) {
          // Une jambe qui file ne passe pas au travers : le pan de devant reste devant, celui de derrière, derrière.
          const a = this.cote[i * 2], b = this.cote[i * 2 + 1], X = sens[0] * a + sens[3] * b, Y = sens[1] * a + sens[4] * b, Z = sens[2] * a + sens[5] * b, s = u * X + v * Y + w * Z;
          if (s < 0) { const e = Math.min(0.12, -s + Math.sqrt(Math.max(0, s * s + r * r - m2))); p[x] += X * e; p[x + 1] += Y * e; p[x + 2] += Z * e; touche = true; continue; }
        }
        const m = Math.sqrt(m2), e = r / m - 1; p[x] += u * e; p[x + 1] += v * e; p[x + 2] += w * e;
        touche = true;
      }
      if (this.axe[2] && p[x + 1] < this.axe[2]) {
        const u = p[x] - this.axe[0], w = p[x + 2] - this.axe[1], a = (Math.atan2(w, u) / (2 * Math.PI) + 1) * SECTEURS, y = Math.floor((p[x + 1] / this.axe[2]) * ETAGES), s0 = Math.floor(a), m = Math.sqrt(u * u + w * w) || 1;
        if (y >= 0) { const [A, B] = [this.tour[(s0 % SECTEURS) * ETAGES + y], this.tour[((s0 + 1) % SECTEURS) * ETAGES + y]], r = Math.max(A, B); if (r && m < r + 0.014) { const c = (r + 0.014) / m; p[x] = this.axe[0] + u * c; p[x + 2] = this.axe[1] + w * c; touche = true; } }
      }
      if (touche) {
        // Le contact est mou : l'étoffe prend la vitesse de ce qui la pousse, sans rebondir, et frotte un peu en glissant.
        const N0 = p[x] - X0, N1 = p[x + 1] - Y0, N2 = p[x + 2] - Z0, l2 = N0 * N0 + N1 * N1 + N2 * N2 || 1;
        const u = p[x] - q[x] - D0, v = p[x + 1] - q[x + 1] - D1, w = p[x + 2] - q[x + 2] - D2, a = (u * N0 + v * N1 + w * N2) / l2;
        q[x] = p[x] - D0 - (u - a * N0) * 0.85; q[x + 1] = p[x + 1] - D1 - (v - a * N1) * 0.85; q[x + 2] = p[x + 2] - D2 - (w - a * N2) * 0.85;
      }
      if (p[x + 1] < 0.012) { p[x + 1] = 0.012; for (const s of [0, 2]) q[x + s] += (p[x + s] - q[x + s]) * 0.5; }
    }
  }
  /** De combien sa trame s'étire (1 : pas du tout), en moyenne et pour les 2 % de fils les plus tendus ; pour les vérifications. */
  get tension(): { forte: number; moyenne: number } {
    const T = this.coupe.fils.filter(([a, b, , r]) => r === 1 && Math.min(this.jeu[a], this.jeu[b]) > 0.05).map(([a, b, l]) => Math.max(1, Math.hypot(...[0, 1, 2].map((s) => this.p[a * 3 + s] - this.p[b * 3 + s])) / (l * this.k))).sort((a, b) => a - b);
    return { forte: T[Math.floor(T.length * 0.98)] ?? 1, moyenne: T.length ? T.reduce((a, b) => a + b, 0) / T.length : 1 };
  }
  /** Le point libre le plus enfoncé dans une forme du corps (m, 0 : aucun). */
  get enfonce(): number { const avant = this.p.slice(), q = this.q.slice(); this.voisiner(); this.heurter(this.f1, false); let e = 0; for (let i = 0; i < avant.length; i += 3) e = Math.max(e, Math.hypot(this.p[i] - avant[i], this.p[i + 1] - avant[i + 1], this.p[i + 2] - avant[i + 2])); this.p.set(avant); this.q.set(q); return e; }
}
