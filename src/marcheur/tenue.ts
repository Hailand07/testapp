import { dist, ETOFFES, ligne, PLANCHE, planches as compte, surLaLigne, type Dessin, type Etoffe, type P3 } from './forme';

/**
 * Ce qui tient, ce qui casse, ce qui tombe (VISION §7 ter : « la physique ne trahit pas »). Aucun affichage ici.
 * Debout : chaque pièce est une vraie poutre, chaque lien un ressort qui a ses limites, et l'on compte l'effet du poids sur une forme déjà penchée (c'est lui qui fait flamber).
 * Une pièce trop chargée se rompt ; sa charge passe à ses voisines, et l'on recompte. Ce que plus rien ne retient tombe : ses points deviennent des masses que ses pièces relient encore.
 */
/** Un lien de corde : ce qu'il résiste en tournant (N·m/rad), ce qui le fait glisser (N·m), ce qui l'arrache (N), pour un bâton. Un plus gros bois se lie mieux. */
export const LIEN = { raide: 900, tourne: 35, arrache: 2600 } as const;
/** La prise des pieds sur le sol, et ce que retient un piquet où l'on noue une corde (N). */
export const PRISE = 0.7, ANCRE = 450;
/** Une corde se noue tendue (N) : elle retient tout de suite. */
const TENDUE = 40;
/** Le temps qu'une rupture met à charger les voisines (s). */
const RYTHME = 0.14;
export interface Charge { x: number; y: number; z: number; /** Vers le bas, et de côté (N). */ F: number; H?: [number, number] }
export interface Evenement { quoi: 'bois' | 'lien' | 'tombe'; p: P3; m: Etoffe }
interface Noeud { p: P3; avant: P3; pied: boolean; etat: 'tient' | 'glisse' | 'leve'; masse: number }
export interface Barre { id: number; m: Etoffe; s: number[]; L: number[]; bouts: ['tenu' | 'souple', 'tenu' | 'souple']; libre: boolean; /** La part qu'elle fait de ce qu'elle peut porter. */ taux: number; /** Ses bouts éclatés. */ eclat?: [boolean, boolean]; /** Une planche seule : vers où va sa largeur. */ large?: P3 }
export interface Plancher { id: number; a: number; b: number; c: number; d: number; n: number; la: boolean }
interface Segment { b: Barre; k: number; i: number; j: number; L: number; e: P3; N: number; mou: boolean; local: P3 }
const croix = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norme = (a: P3) => Math.hypot(a[0], a[1], a[2]);

/** K x = F, K symétrique en bande. Rend `null` si K ne résiste pas à tout : la forme se dérobe. */
export function resoudre(K: Float64Array, n: number, w: number, F: Float64Array): Float64Array | null {
  // K[i * w + (i - j)] pour j ≤ i : factorisée sur place.
  let grand = 0; for (let i = 0; i < n; i++) grand = Math.max(grand, K[i * w]);
  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - w + 1); j <= i; j++) {
    let s = K[i * w + i - j]; for (let k = Math.max(0, i - w + 1, j - w + 1); k < j; k++) s -= K[i * w + i - k] * K[j * w + j - k];
    if (i === j) { if (!(s > grand * 1e-11)) return null; K[i * w] = Math.sqrt(s); } else K[i * w + i - j] = s / K[j * w];
  }
  const x = Float64Array.from(F);
  for (let i = 0; i < n; i++) { let s = x[i]; for (let k = Math.max(0, i - w + 1); k < i; k++) s -= K[i * w + i - k] * x[k]; x[i] = s / K[i * w]; }
  for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < Math.min(n, i + w); k++) s -= K[k * w + k - i] * x[k]; x[i] = s / K[i * w]; }
  return x;
}

export class Tenue {
  readonly noeuds: Noeud[]; readonly barres: Barre[] = []; readonly planchers: Plancher[] = [];
  evenements: Evenement[] = [];
  /** Change à chaque fois que sa forme change. */
  version = 0;
  private sale = true; private attente = 0; private repos = 0; private lu: Charge[] = []; private u = new Map<number, P3>();
  private contraintes: { i: number; j: number; L: number; mou: boolean; corde: boolean; casse: number }[] | null = null;
  /** `sol` : la hauteur du terrain, dans le repère de la forme ; `dedans` : quelles pièces y sont déjà. */
  constructor(readonly dessin: Dessin, readonly sol: (x: number, z: number) => number = () => 0, readonly pesanteur = 9.81, dedans: (i: number) => boolean = () => true) {
    this.noeuds = dessin.noeuds.map((p) => ({ p: [...p], avant: [...p], pied: p[1] < 0.02 && p[1] - sol(p[0], p[2]) <= 0.03, etat: 'tient', masse: 0 }));
    dessin.pieces.forEach((p, id) => {
      if (!dedans(id)) return;
      if (p.c !== undefined) { this.planchers.push({ id, a: p.a, b: p.b, c: p.c, d: p.d!, n: compte(dessin, p), la: true }); return; }
      // Une barre qui passe par un point sans s'y arrêter reste d'un seul tenant.
      const [A, B] = [dessin.noeuds[p.a], dessin.noeuds[p.b]], s = p.m === 'corde' ? [p.a, p.b] : dessin.noeuds.map((_, i) => i).filter((i) => i === p.a || i === p.b || (surLaLigne(A, B, dessin.noeuds[i]) && dessin.pieces.some((q, k) => k !== id && dedans(k) && [q.a, q.b, q.c, q.d].includes(i)))).sort((i, j) => ligne(A, B, dessin.noeuds[i]) - ligne(A, B, dessin.noeuds[j]));
      this.barres.push({ id, m: p.m, s, L: s.slice(1).map((j, k) => dist(dessin.noeuds[s[k]], dessin.noeuds[j])), bouts: ['tenu', 'tenu'], libre: false, taux: 0 });
    });
  }
  /** Tout est par terre et ne bouge plus. */
  get calme(): boolean { return this.repos > 0.6; }
  get debout(): boolean { return this.barres.some((b) => !b.libre); }
  get tombe(): boolean { return this.barres.some((b) => b.libre); }
  /** Où est vraiment un point : sa place, et ce que la charge le déplace. */
  ou(i: number): P3 { const p = this.noeuds[i].p, u = this.u.get(i); return u ? [p[0] + u[0], p[1] + u[1], p[2] + u[2]] : p; }

  /** On emporte un morceau tombé. */
  oter(i: number): void { const [b] = this.barres.splice(i, 1); this.appuis = this.appuis.filter((q) => !b.s.includes(q.i) && !(b.s.includes(q.a) && b.s.includes(q.b))); this.contraintes = null; this.version++; }

  // --- Debout ---
  /** Le plancher sous ce point, s'il y en a un : sa hauteur, et où l'on est dessus. */
  dessous(x: number, z: number): { p: Plancher; y: number; u: number; v: number } | null {
    let r: { p: Plancher; y: number; u: number; v: number } | null = null;
    for (const p of this.planchers) {
      if (!p.la) continue;
      const [A, B, C, D] = [p.a, p.b, p.c, p.d].map((i) => this.ou(i)), [ux, uz] = [B[0] - A[0], B[2] - A[2]], [vx, vz] = [D[0] - A[0], D[2] - A[2]], det = ux * vz - uz * vx; if (Math.abs(det) < 1e-4) continue;
      const u = ((x - A[0]) * vz - (z - A[2]) * vx) / det, v = (ux * (z - A[2]) - uz * (x - A[0])) / det; if (u < -0.02 || u > 1.02 || v < -0.06 || v > 1.06) continue;
      const y = (1 - u) * (1 - v) * A[1] + u * (1 - v) * B[1] + u * v * C[1] + (1 - u) * v * D[1] + PLANCHE.epais + 0.012;
      if (!r || y > r.y) r = { p, y, u, v };
    }
    return r;
  }
  private segments(): Segment[] {
    const r: Segment[] = [];
    for (const b of this.barres) if (!b.libre) for (let k = 0; k + 1 < b.s.length; k++) { const [i, j] = [b.s[k], b.s[k + 1]], [A, B] = [this.noeuds[i].p, this.noeuds[j].p], L = dist(A, B); r.push({ b, k, i, j, L, e: [(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L], N: 0, mou: false, local: [0, 0, 0] }); }
    return r;
  }
  /** Partage une force posée sur le bord `a`-`b` entre les deux bouts de la barre qui la reçoit. */
  private surBord(S: Segment[], a: number, b: number, t: number, F: P3, pose: (i: number, F: P3) => void): boolean {
    const [A, B] = [this.noeuds[a].p, this.noeuds[b].p], P: P3 = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    const s = S.find((q) => q.b.m !== 'corde' && surLaLigne(this.noeuds[q.i].p, this.noeuds[q.j].p, P)); if (!s) return false;
    const k = Math.min(1, Math.max(0, ligne(this.noeuds[s.i].p, this.noeuds[s.j].p, P) / s.L)); pose(s.i, F.map((f) => f * (1 - k)) as P3); pose(s.j, F.map((f) => f * k) as P3);
    const m = croix(s.e, F), w = -k * (1 - k) * s.L; s.local = [s.local[0] + m[0] * w, s.local[1] + m[1] * w, s.local[2] + m[2] * w]; return true;
  }
  /** Compte tout ce qui agit et cherche l'équilibre. `null` : il n'y en a pas. */
  private equilibre(charges: Charge[]): { S: Segment[]; u: Float64Array; de: Map<number, number>; M: [P3, P3][] } | null {
    const S = this.segments(), F = new Map<number, P3>(), pose = (i: number, f: P3) => { const q = F.get(i) ?? [0, 0, 0]; F.set(i, [q[0] + f[0], q[1] + f[1], q[2] + f[2]]); };
    for (const s of S) { const w = (-ETOFFES[s.b.m].lin * s.L * this.pesanteur) / 2; pose(s.i, [0, w, 0]); pose(s.j, [0, w, 0]); }
    for (const p of this.planchers) if (p.la) { const w: P3 = [0, (-p.n * PLANCHE.masse * this.pesanteur) / 4, 0]; for (const [a, b] of [[p.a, p.b], [p.d, p.c]]) for (const t of [0.25, 0.75]) if (!this.surBord(S, a, b, t, w, pose)) p.la = false; if (!p.la) { this.lacher(p); return this.equilibre(charges); } }
    for (const c of charges) {
      const d = this.dessous(c.x, c.z), f = (k: number): P3 => [(c.H?.[0] ?? 0) * k, -c.F * k, (c.H?.[1] ?? 0) * k];
      if (d && Math.abs(d.y - c.y) < 0.35) { const [u, v] = [Math.min(1, Math.max(0, d.u)), Math.min(1, Math.max(0, d.v))]; this.surBord(S, d.p.a, d.p.b, u, f(1 - v), pose); this.surBord(S, d.p.d, d.p.c, u, f(v), pose); }
      else { let [k, m] = [-1, 0.3]; for (const s of S) for (const i of [s.i, s.j]) { const w = dist(this.noeuds[i].p, [c.x, c.y, c.z]); if (w < m) [k, m] = [i, w]; } if (k >= 0) pose(k, f(1)); }
    }
    // Les points se suivent dans le sens de la longueur : la matrice reste étroite.
    const la = [...new Set(S.flatMap((s) => [s.i, s.j]))], ecart = [0, 1, 2].map((k) => Math.max(...la.map((i) => this.noeuds[i].p[k])) - Math.min(...la.map((i) => this.noeuds[i].p[k]))), axe = ecart.indexOf(Math.max(...ecart));
    la.sort((a, b) => this.noeuds[a].p[axe] - this.noeuds[b].p[axe]);
    for (const i of la) this.noeuds[i].etat = 'tient';
    for (let tour = 0; tour < 14; tour++) {
      const de = new Map<number, number>(), libres: number[] = []; let n = 0;
      for (const i of la) { de.set(i, n); const { pied, etat } = this.noeuds[i]; for (let k = 0; k < 6; k++) libres.push(pied && k < 3 && (etat === 'tient' || (etat === 'glisse' && k === 1)) ? -1 : n++); }
      const rang = new Map(la.map((i, k) => [i, k])), I = (i: number, k: number) => libres[rang.get(i)! * 6 + k]; let w = 6;
      for (const s of S) for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { const [x, y] = [I(s.i, a), I(s.j, b)]; if (x >= 0 && y >= 0) w = Math.max(w, Math.abs(x - y) + 1); }
      const K = new Float64Array(n * w), f = new Float64Array(n), met = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && y <= x) K[x * w + x - y] += v; };
      for (const s of S) this.raideur(s, (a, b, v) => met(a < 6 ? I(s.i, a) : I(s.j, a - 6), b < 6 ? I(s.i, b) : I(s.j, b - 6), v));
      // Un point dont tous les liens ont glissé ne transmet plus rien en tournant : il ne doit pas se dérober pour autant.
      for (const i of la) { for (let k = 3; k < 6; k++) met(I(i, k), I(i, k), 0.05); const q = F.get(i); if (q) for (let k = 0; k < 3; k++) if (I(i, k) >= 0) f[I(i, k)] += q[k]; }
      for (const i of la) { const m = this.noeuds[i]; if (m.pied && m.etat === 'glisse') for (const k of [0, 2]) if (I(i, k) >= 0) f[I(i, k)] += this.frein.get(i)?.[k] ?? 0; }
      for (const s of S) if (s.b.m === 'corde' && !s.mou) for (let k = 0; k < 3; k++) { if (I(s.i, k) >= 0) f[I(s.i, k)] += TENDUE * s.e[k]; if (I(s.j, k) >= 0) f[I(s.j, k)] -= TENDUE * s.e[k]; }
      const x = resoudre(K, n, w, f); if (!x) return null;
      const u = new Float64Array(la.length * 6); la.forEach((i, r) => { for (let k = 0; k < 6; k++) u[r * 6 + k] = I(i, k) < 0 ? 0 : x[I(i, k)]; });
      const M: [P3, P3][] = []; let change = false; const R = new Map<number, P3>();
      for (const s of S) {
        const [a, b] = [rang.get(s.i)! * 6, rang.get(s.j)! * 6], r = this.efforts(s, u, a, b), mou = s.b.m === 'corde' && r.N < 0;
        if (mou !== s.mou && tour < 8) { s.mou = mou; change = true; }
        if (Math.abs(r.N - s.N) > 0.02 * Math.abs(r.N) + 15) change = true;
        s.N = r.N; M.push([r.M1, r.M2]);
        for (const [i, q] of [[s.i, -1], [s.j, 1]] as const) if (this.noeuds[i].pied) { const t = R.get(i) ?? [0, 0, 0]; R.set(i, [t[0] + q * r.T[0], t[1] + q * r.T[1], t[2] + q * r.T[2]]); }
      }
      // Ce que le sol rend à chaque pied : il ne tire pas, et sa prise a une limite.
      for (const [i, t] of R) {
        const m = this.noeuds[i], q = F.get(i) ?? [0, 0, 0], r: P3 = [t[0] - q[0], t[1] - q[1], t[2] - q[2]], h = Math.hypot(r[0], r[2]);
        if (S.some((s) => s.b.m === 'corde' && (s.i === i || s.j === i))) { if (m.etat === 'tient' && Math.hypot(h, Math.min(0, r[1])) > ANCRE) { m.etat = 'leve'; change = true; } }
        else if (m.etat !== 'leve' && r[1] < -0.5) { m.etat = 'leve'; change = true; }
        else if (m.etat === 'tient' && h > PRISE * r[1] + 5) { m.etat = 'glisse'; this.frein.set(i, [(r[0] / h) * PRISE * r[1], 0, (r[2] / h) * PRISE * r[1]]); change = true; }
      }
      if (!change || tour === 13) return { S, u, de: rang, M };
    }
    return null;
  }
  private frein = new Map<number, P3>();
  /** Ce qu'un bout de barre garde de sa raideur, une fois lié : 1 encastré, 0 articulé. */
  private garde(s: Segment): [number, number] {
    const { E, r } = ETOFFES[s.b.m], EI = (E * Math.PI * r ** 4) / 4, g = (bout: 0 | 1, la: boolean) => (!la ? 1 : s.b.bouts[bout] === 'souple' ? 0 : 1 / (1 + (3 * EI) / (LIEN.raide * (r / 0.0125) * s.L)));
    return s.b.m === 'corde' ? [0, 0] : [g(0, s.k === 0), g(1, s.k === s.b.s.length - 2)];
  }
  private s(s: Segment): [number, number, number] {
    const { E, r } = ETOFFES[s.b.m], EI = (E * Math.PI * r ** 4) / 4, [a, b] = this.garde(s), D = 4 - a * b, k = EI / s.L, n = (s.N * s.L) / 30;
    return [(12 * k * a) / D + 4 * n * a * a, (6 * k * a * b) / D - n * a * b, (12 * k * b) / D + 4 * n * b * b];
  }
  private raideur(s: Segment, met: (a: number, b: number, v: number) => void): void {
    const { E, r } = ETOFFES[s.b.m], EA = E * Math.PI * r * r, { e, L } = s, [s11, s12, s22] = this.s(s), kn = s.mou ? 1e-3 : EA / L, geo = s.b.m === 'corde' ? Math.max(0, s.N) / L : s.N / L;
    // Les rotations de chaque bout par rapport à la corde de la barre : φ = P θ − e × (u₂ − u₁) / L.
    const X = [[0, -e[2], e[1]], [e[2], 0, -e[0]], [-e[1], e[0], 0]], P = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 : 0) - e[i] * e[j]));
    const B1 = [0, 1, 2].map((i) => [...X[i].map((v) => v / L), ...P[i], ...X[i].map((v) => -v / L), 0, 0, 0]), B2 = [0, 1, 2].map((i) => [...X[i].map((v) => v / L), 0, 0, 0, ...X[i].map((v) => -v / L), ...P[i]]);
    const [g1, g2] = this.garde(s), tors = (E / 2.6) * (Math.PI * r ** 4) / 2 / L * Math.min(g1, g2);
    for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) {
      let v = 0; for (let i = 0; i < 3; i++) v += B1[i][a] * (s11 * B1[i][b] + s12 * B2[i][b]) + B2[i][a] * (s12 * B1[i][b] + s22 * B2[i][b]);
      const [ia, ib] = [a % 6, b % 6], q = (a < 6) === (b < 6) ? 1 : -1;
      if (ia < 3 && ib < 3) v += q * (kn * e[ia] * e[ib] + geo * P[ia][ib]);
      if (ia > 2 && ib > 2) v += q * tors * e[ia - 3] * e[ib - 3];
      if (v) met(a, b, v);
    }
  }
  private efforts(s: Segment, u: Float64Array, a: number, b: number): { N: number; M1: P3; M2: P3; T: P3 } {
    const { E, r } = ETOFFES[s.b.m], { e, L } = s, d: P3 = [u[b] - u[a], u[b + 1] - u[a + 1], u[b + 2] - u[a + 2]], [s11, s12, s22] = this.s(s);
    const N = (s.mou ? 1e-3 : (E * Math.PI * r * r) / L) * (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) + (s.b.m === 'corde' && !s.mou ? TENDUE : 0), psi = croix(e, d).map((v) => v / L), phi = (k: number): P3 => { const t: P3 = [u[k + 3], u[k + 4], u[k + 5]], w = t[0] * e[0] + t[1] * e[1] + t[2] * e[2]; return t.map((v, i) => v - e[i] * w - psi[i]) as P3; };
    const [p1, p2] = [phi(a), phi(b)], M1 = p1.map((v, i) => s11 * v + s12 * p2[i]) as P3, M2 = p1.map((v, i) => s12 * v + s22 * p2[i]) as P3, V = croix(e, [M1[0] + M2[0], M1[1] + M2[1], M1[2] + M2[2]]), dn = d[0] * e[0] + d[1] * e[1] + d[2] * e[2], geo = s.b.m === 'corde' ? Math.max(0, s.N) / L : s.N / L;
    // La force que ce bout de barre reçoit de son point d'arrivée.
    return { N, M1, M2, T: [0, 1, 2].map((i) => N * e[i] + V[i] / L + geo * (d[i] - dn * e[i])) as P3 };
  }
  /** Un tour de calcul : cherche l'équilibre, puis rompt ce qui est trop chargé. Rend vrai si quelque chose a changé. */
  private peser(charges: Charge[]): boolean {
    const r = this.equilibre(charges);
    if (!r) { this.derober(); return true; }
    for (const b of this.barres) if (!b.libre) b.taux = 0;
    let pire = 1, quoi: (() => void) | null = null;
    r.S.forEach((s, n) => {
      const { E, f, r: R } = ETOFFES[s.b.m], A = Math.PI * R * R, W = (Math.PI * R ** 3) / 4, [M1, M2] = r.M[n], m1 = norme(M1), m2 = norme(M2), gros = R / 0.0125;
      const voir = (t: number, faire: () => void) => { s.b.taux = Math.max(s.b.taux, t); if (t > pire) { pire = t; quoi = faire; } };
      const mil = norme([0, 1, 2].map((k) => (M2[k] - M1[k]) / 2 + s.local[k]) as P3);
      const rompt = () => this.rompre(s.b, s.k);
      voir((Math.abs(s.N) / A + (s.b.m === 'corde' ? 0 : Math.max(m1, m2, mil) / W)) / f, rompt);
      if (s.b.m === 'corde') return;
      voir((-s.N * s.L * s.L) / (Math.PI ** 2 * E * Math.PI * R ** 4 / 4), rompt);
      const V = norme([M1[0] + M2[0], M1[1] + M2[1], M1[2] + M2[2]]) / s.L, effort = Math.hypot(s.N, V) / (LIEN.arrache * Math.sqrt(gros));
      for (const [bout, la, m, i] of [[0, s.k === 0, m1, s.i], [1, s.k === s.b.s.length - 2, m2, s.j]] as const) {
        if (!la || !this.lie(i, s.b)) continue;
        // Il glisse avant de lâcher.
        if (s.b.bouts[bout] === 'tenu') voir(m / (LIEN.tourne * gros), () => { s.b.bouts[bout] = 'souple'; this.evenements.push({ quoi: 'lien', p: [...this.noeuds[i].p], m: s.b.m }); });
        // Une barre qui pousse s'appuie sur l'autre ; c'est en tirant qu'elle s'arrache.
        if (s.N > 0) voir(effort, () => { this.detacher(s.b, bout); this.evenements.push({ quoi: 'lien', p: [...this.noeuds[i].p], m: s.b.m }); });
      }
    });
    this.u.clear(); for (const [i, k] of r.de) this.u.set(i, [0, 1, 2].map((c) => Math.max(-0.12, Math.min(0.12, r.u[k * 6 + c]))) as P3);
    if (quoi) { (quoi as () => void)(); this.version++; return true; }
    return false;
  }
  private lie(i: number, b: Barre): boolean { return this.barres.some((q) => q !== b && !q.libre && q.s.includes(i)); }
  private neuf(p: P3, pied = false): number { return this.noeuds.push({ p: [...p], avant: [...p], pied, etat: 'tient', masse: 0 }) - 1; }
  private detacher(b: Barre, bout: 0 | 1): void { const k = bout ? b.s.length - 1 : 0, n = this.noeuds[b.s[k]]; b.s[k] = this.neuf(n.p, n.pied && this.barres.filter((q) => q.s.includes(b.s[k])).length < 2); }
  /** Une barre cède au milieu d'un de ses tronçons : elle en fait deux. */
  private rompre(b: Barre, k: number): void {
    const [A, B] = [this.noeuds[b.s[k]].p, this.noeuds[b.s[k + 1]].p], t = 0.42 + 0.16 * ((b.id * 0.37 + k * 0.61) % 1), P: P3 = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t], [i, j] = [this.neuf(P), this.neuf(P)], L = dist(A, B);
    this.barres.push({ id: b.id, m: b.m, s: [j, ...b.s.slice(k + 1)], L: [L * (1 - t), ...b.L.slice(k + 1)], bouts: ['tenu', b.bouts[1]], libre: false, taux: 0, eclat: [true, !!b.eclat?.[1]] });
    b.s = [...b.s.slice(0, k + 1), i]; b.L = [...b.L.slice(0, k), L * t]; b.bouts = [b.bouts[0], 'tenu']; b.eclat = [!!b.eclat?.[0], true]; this.evenements.push({ quoi: 'bois', p: P, m: b.m });
  }

  // --- Ce qui se dérobe ---
  /** Plus d'équilibre : ce qui part, part ; ce qui tient sans lui reste debout. */
  private derober(): void {
    // Un tronçon qu'aucun chemin ne relie au sol s'en va seul.
    const tenus = new Set(this.barres.filter((b) => !b.libre).flatMap((b) => b.s).filter((i) => this.noeuds[i].pied)); let n = -1;
    while (n !== tenus.size) { n = tenus.size; for (const b of this.barres) if (!b.libre && b.s.some((i) => tenus.has(i))) b.s.forEach((i) => tenus.add(i)); }
    let part = this.barres.filter((b) => !b.libre && !tenus.has(b.s[0]));
    // Sinon, un bout de barre qui ne tient plus que par un lien qui a glissé.
    if (!part.length) part = this.barres.filter((b) => !b.libre && b.m !== 'corde' && (() => { const l = b.s.filter((i) => this.lie(i, b) || this.noeuds[i].pied); return l.length <= 1 && !(b.bouts[0] === 'tenu' && l[0] === b.s[0] && this.lie(l[0], b)) && !(b.bouts[1] === 'tenu' && l[0] === b.s[b.s.length - 1] && this.lie(l[0], b)); })());
    if (!part.length) part = this.barres.filter((b) => !b.libre);
    this.tomber(part);
  }
  private tomber(part: Barre[]): void {
    if (!part.length) return;
    const neufs = new Map<number, number>();
    for (const b of part) { b.libre = true; b.taux = 0; }
    // Les points partagés avec ce qui reste se dédoublent.
    for (const i of new Set(part.flatMap((b) => b.s))) { const p = this.ou(i); if (this.barres.some((b) => !b.libre && b.s.includes(i))) neufs.set(i, this.neuf(p)); else { this.noeuds[i].p = [...p]; this.noeuds[i].avant = [...p]; this.u.delete(i); } }
    for (const q of this.appuis) if (part.some((b) => b.s.includes(q.a) && b.s.includes(q.b))) { q.a = neufs.get(q.a) ?? q.a; q.b = neufs.get(q.b) ?? q.b; }
    for (const b of part) b.s = b.s.map((i) => neufs.get(i) ?? i);
    for (const p of this.planchers) if (p.la && [p.a, p.b, p.c, p.d].some((i) => !this.barres.some((b) => !b.libre && b.s.includes(i)))) this.lacher(p);
    this.contraintes = null; this.repos = 0; this.version++; this.sale = true;
    const P = this.noeuds[part[0].s[0]].p; this.evenements.push({ quoi: 'tombe', p: [...P], m: part[0].m });
  }
  /** Chaque bout d'une planche lâchée repose encore sur une barre, tant qu'il n'en a pas glissé. */
  private appuis: { i: number; a: number; b: number; t: number }[] = [];
  private reposer(i: number): void {
    const P = this.noeuds[i].p; let m = 0.07, r: { i: number; a: number; b: number; t: number } | null = null;
    for (const b of this.barres) if (b.m !== 'corde' && b.m !== 'planche') for (let k = 0; k + 1 < b.s.length; k++) { const [A, B] = [this.ou(b.s[k]), this.ou(b.s[k + 1])], L = dist(A, B) || 1, t = Math.min(1, Math.max(0, ligne(A, B, P) / L)), d = dist(P, [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); if (d < m) { m = d; r = { i, a: b.s[k], b: b.s[k + 1], t }; } }
    if (r) this.appuis.push(r);
  }
  /** Les planches glissent une à une. */
  private lacher(p: Plancher): void {
    p.la = false; const [A, B, C, D] = [p.a, p.b, p.c, p.d].map((i) => this.ou(i)), l = dist(A, B) || 1, large: P3 = [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l];
    for (let k = 0; k < p.n; k++) {
      const t = (k + 0.5) / p.n, m = (a: P3, b: P3): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.03, a[2] + (b[2] - a[2]) * t], [a, b] = [m(A, B), m(D, C)], s = [this.neuf(a), this.neuf(b)]; s.forEach((i) => this.reposer(i));
      this.barres.push({ id: p.id, m: 'planche', s, L: [dist(a, b)], bouts: ['souple', 'souple'], libre: true, taux: 0, large });
    }
    this.contraintes = null; this.repos = 0; this.version++;
  }
  private relier(): NonNullable<Tenue['contraintes']> {
    const r: NonNullable<Tenue['contraintes']> = [], pris = new Set<string>(), met = (i: number, j: number, L: number, mou: boolean, corde = false, casse = 9) => { const c = i < j ? `${i},${j}` : `${j},${i}`; if (i === j || pris.has(c)) return; pris.add(c); r.push({ i, j, L, mou, corde, casse }); };
    const au = new Map<number, Barre[]>(); for (const n of this.noeuds) n.masse = 0;
    for (const b of this.barres) if (b.libre) {
      b.L.forEach((L, k) => { const w = (ETOFFES[b.m].lin * L) / 2; this.noeuds[b.s[k]].masse += w; this.noeuds[b.s[k + 1]].masse += w; met(b.s[k], b.s[k + 1], L, false, b.m === 'corde'); });
      for (let k = 0; k + 2 < b.s.length; k++) met(b.s[k], b.s[k + 2], b.L[k] + b.L[k + 1], false);
      for (const i of b.s) au.set(i, [...(au.get(i) ?? []), b]);
    }
    // Un lien qui n'a pas glissé garde l'angle entre ses deux barres, jusqu'à ce qu'on le force.
    for (const [i, l] of au) for (let x = 0; x < l.length; x++) for (let y = 0; y < x; y++) {
      const voisin = (b: Barre) => { const k = b.s.indexOf(i); return { v: b.s[k ? k - 1 : 1], tenu: k > 0 && k < b.s.length - 1 ? true : b.bouts[k ? 1 : 0] === 'tenu' && b.m !== 'corde' }; }, [a, b] = [voisin(l[x]), voisin(l[y])];
      if (a.tenu && b.tenu) met(a.v, b.v, dist(this.noeuds[a.v].p, this.noeuds[b.v].p), true, false, 0.028);
    }
    return r;
  }
  /** Depuis quand plus rien n'y va vite (s). */
  private lent = 0;
  private chuter(dt: number, charges: Charge[]): void {
    const C = this.contraintes ??= this.relier(), la = [...new Set(this.barres.filter((b) => b.libre).flatMap((b) => b.s))], n = Math.min(8, Math.max(1, Math.ceil(dt / 0.006))), h = dt / n; let vite = 0;
    // Une fois les pièces couchées les unes sur les autres, leurs frottements mangent vite le peu d'élan qui reste.
    const frotte = this.repos > 0 || this.lent > 0.5 ? 0.96 : 0.9985;
    // Ce qui pesait dessus tombe avec elle, de toute sa masse.
    const M = new Map(la.map((i) => [i, this.noeuds[i].masse])), poids = (i: number) => M.get(i) ?? Infinity;
    for (const c of charges) { const l = la.filter((i) => { const p = this.noeuds[i].p; return Math.hypot(p[0] - c.x, p[2] - c.z) < 0.4 && Math.abs(p[1] - c.y) < 0.3; }); for (const i of l) M.set(i, M.get(i)! + c.F / this.pesanteur / l.length); }
    for (let q = 0; q < n; q++) {
      for (const i of la) { const m = this.noeuds[i]; for (let k = 0; k < 3; k++) { const v = (m.p[k] - m.avant[k]) * frotte - (k === 1 ? this.pesanteur * h * h : 0); m.avant[k] = m.p[k]; m.p[k] += v; } }
      for (let t = 0; t < 7; t++) {
        for (let c = C.length - 1; c >= 0; c--) {
          const { i, j, L, mou, corde, casse } = C[c], [a, b] = [this.noeuds[i], this.noeuds[j]], d = dist(a.p, b.p) || 1e-6, x = (d - L) / d;
          if (corde && x < 0) continue; if (Math.abs(d - L) > casse * L) { C.splice(c, 1); continue; }
          const k = (x * (mou ? 0.35 : 1)) / (1 / poids(i) + 1 / poids(j)); for (let e = 0; e < 3; e++) { const w = (b.p[e] - a.p[e]) * k; a.p[e] += w / poids(i); b.p[e] -= w / poids(j); }
        }
        for (let c = this.appuis.length - 1; c >= 0; c--) {
          const { i, a, b, t: f } = this.appuis[c], P = this.noeuds[i].p, [A, B] = [this.ou(a), this.ou(b)], e = [0, 1, 2].map((k) => A[k] + (B[k] - A[k]) * f + (k === 1 ? 0.03 : 0) - P[k]);
          if (Math.hypot(e[0], e[2]) > 0.09) { this.appuis.splice(c, 1); continue; }
          const [x, y, z] = [1 / poids(i), 1 / poids(a), 1 / poids(b)], w = x + (1 - f) ** 2 * y + f * f * z;
          // Elle pèse sur la barre, qui ne la retient pas de se soulever ; le bois frotte.
          for (let k = 0; k < 3; k++) { const v = k === 1 ? Math.max(0, e[1]) / w : (0.25 * e[k]) / w; if (!v) continue; P[k] += v * x; if (y) this.noeuds[a].p[k] -= v * (1 - f) * y; if (z) this.noeuds[b].p[k] -= v * f * z; }
        }
        for (const i of la) { const m = this.noeuds[i], s = this.sol(m.p[0], m.p[2]) + 0.015; if (m.p[1] < s) { m.p[1] = s; for (const k of [0, 2]) m.avant[k] += (m.p[k] - m.avant[k]) * 0.3; } }
      }
      // Un choc de bois lié ne rebondit pas : une planche ne monte jamais plus vite que ce qui la porte.
      for (const { i, a, b, t } of this.appuis) { const v = (k: number) => this.noeuds[k].p[1] - this.noeuds[k].avant[1], m = this.noeuds[i], w = Math.max(0, (M.has(a) ? v(a) * (1 - t) : 0) + (M.has(b) ? v(b) * t : 0)); if (v(i) > w) m.avant[1] = m.p[1] - w; }
      for (const i of la) { const m = this.noeuds[i]; if (m.p[1] <= this.sol(m.p[0], m.p[2]) + 0.0151) m.avant[1] = Math.max(m.avant[1], m.p[1] - 0.2 * h); vite = Math.max(vite, dist(m.p, m.avant) / h); }
    }
    this.lent = vite < 1 ? this.lent + dt : 0; this.repos = vite < 0.12 ? this.repos + dt : 0; this.version++;
  }
  /** Le terrain a changé, ou une pièce de plus est là. */
  reprendre(): void { this.sale = true; this.repos = Math.min(this.repos, 0.3); }
  avancer(dt: number, charges: Charge[] = []): void {
    this.attente -= dt;
    const change = charges.length !== this.lu.length || charges.some((c, i) => Math.hypot(c.x - this.lu[i].x, c.z - this.lu[i].z) > 0.06 || Math.abs(c.F - this.lu[i].F) > 0.12 * this.lu[i].F + 5);
    if ((this.sale || change) && this.attente <= 0 && this.debout) { this.lu = charges.map((c) => ({ ...c })); this.sale = this.peser(charges); this.attente = this.sale ? RYTHME : 0.08; }
    if (this.tombe && !this.calme) this.chuter(Math.min(dt, 0.05), charges);
  }
  /** Sans attendre : tient-elle ainsi chargée ? */
  tient(charges: Charge[] = []): boolean { return !this.peser(charges); }
  /** Un coup sur le bois : la barre la plus proche s'entame, puis rompt. */
  frapper(p: P3, force: number): boolean {
    let r: Barre | null = null, d = 0.22, k = 0;
    for (const b of this.barres) if (!b.libre) for (let i = 0; i + 1 < b.s.length; i++) { const [A, B] = [this.ou(b.s[i]), this.ou(b.s[i + 1])], L = dist(A, B), t = Math.min(L, Math.max(0, ligne(A, B, p))), w = dist(p, [A[0] + ((B[0] - A[0]) * t) / L, A[1] + ((B[1] - A[1]) * t) / L, A[2] + ((B[2] - A[2]) * t) / L]); if (w < d) { d = w; r = b; k = i; } }
    if (!r) return false;
    const n = (this.entame.get(r) ?? 0) + force / (ETOFFES[r.m].r / 0.0125) ** 2; this.entame.set(r, n);
    if (n >= 1) { this.rompre(r, k); this.version++; this.sale = true; } return true;
  }
  private entame = new Map<Barre, number>();
}

/** Ce que l'assistant dit d'un dessin, avant qu'on le bâtisse. */
export interface Avis { tient: boolean; /** Ce qu'elle porte au pire endroit (kg). */ porte: number; /** La pièce la plus chargée sous un humain. */ faible: number | null; quoi: string; /** Là où elle porte le moins. */ ou?: P3 }
const HUMAIN = 75 * 1.25;
export function avis(d: Dessin, sol?: (x: number, z: number) => number, g = 9.81): Avis {
  if (!d.pieces.length) return { tient: false, porte: 0, faible: null, quoi: '' };
  const essai = (F: P3 | null, kg: number) => { const t = new Tenue(d, sol, g), ok = t.tient(F ? [{ x: F[0], y: F[1], z: F[2], F: kg * g, H: [kg * g * 0.04, kg * g * 0.04] }] : []); return { ok, t }; };
  if (!d.noeuds.some((p) => p[1] < 0.02)) return { tient: false, porte: 0, faible: null, quoi: 'Rien ne touche le sol.' };
  const seul = essai(null, 0); if (!seul.ok) return { tient: false, porte: 0, faible: null, quoi: seul.t.planchers.some((p) => !p.la) ? 'Des planches ne reposent sur rien.' : 'Se couche sous son propre poids.' };
  const P = seul.t.planchers, haut = Math.max(...d.noeuds.map((p) => p[1])), lieux: P3[] = P.length ? P.map((p) => { const [A, B, C, D] = [p.a, p.b, p.c, p.d].map((i) => d.noeuds[i]); return [0, 1, 2].map((k) => (A[k] + B[k] + C[k] + D[k]) / 4 + (k === 1 ? 0.04 : 0)) as P3; }) : d.noeuds.filter((p) => p[1] > haut - 0.02 && p[1] > 0.02);
  if (!lieux.length) return { tient: true, porte: 0, faible: null, quoi: 'Posée à plat, rien ne la charge.' };
  let pire = lieux[0], w = -1, faible: number | null = null;
  for (const l of lieux.length > 16 ? lieux.filter((_, i) => i % Math.ceil(lieux.length / 16) === 0) : lieux) { const { ok, t } = essai(l, HUMAIN), b = t.barres.reduce((a, q) => (q.taux > a.taux ? q : a), t.barres[0]), x = ok ? b.taux : 2 + b.taux; if (x > w) { w = x; pire = l; faible = b.taux > 0 ? b.id : null; } }
  let [a, b] = [0, 40]; while (b < 4000 && essai(pire, b).ok) { a = b; b *= 2; }
  for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (essai(pire, m).ok) a = m; else b = m; }
  const porte = a > 100 ? Math.round(a / 10) * 10 : Math.round(a / 5) * 5;
  return { tient: a >= HUMAIN, porte, faible, ou: pire, quoi: a >= HUMAIN ? `Porte jusqu’à ${porte} kg.` : a < 5 ? 'Ne porte presque rien.' : `Cède à ${porte} kg : pas assez pour toi.` };
}
