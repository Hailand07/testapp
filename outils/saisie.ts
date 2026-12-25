import { Quaternion, Vector3 } from 'three';
import type { Pliage } from '../src/style/pliage';

/**
 * Saisir un objet comme une vraie main (AXIOME : deux corps ne se traversent pas).
 * La main est celle du corps, avec sa vraie peau ; chaque articulation ne plie que dans ses amplitudes humaines ; l'objet est un solide, donné par ses vraies facettes.
 * On cherche la pose où la peau touche l'objet partout où elle doit, et n'y entre nulle part.
 * Tout se passe dans le repère de l'objet (m). Aucun affichage, aucune arme en particulier.
 */
export type Cote = 'l' | 'r';
export const DOIGTS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const; export type Doigt = (typeof DOIGTS)[number];
/** Les seize os d'une main : la paume, puis trois par doigt. */
export const osDe = (d: number, k: number): number => 1 + d * 3 + k;

/** À quelle distance est un point de la surface d'un solide (négative : dedans), lue sur une grille calculée à partir de ses facettes. */
export class Champ {
  private n: [number, number, number]; private D: Float32Array;
  constructor(readonly min: Vector3, max: Vector3, readonly pas = 0.0015, readonly bande = 0.014) { this.n = [0, 1, 2].map((i) => Math.ceil((max.getComponent(i) - min.getComponent(i)) / pas) + 1) as [number, number, number]; this.D = new Float32Array(this.n[0] * this.n[1] * this.n[2]).fill(bande); }
  /** Ajoute un solide. `ferme` : ses facettes l'entourent de partout ; sinon (une main coupée au poignet) le dedans se lit sur la peau la plus proche. */
  ajouter(P: ArrayLike<ArrayLike<number>>, T: ArrayLike<ArrayLike<number>>, ferme = true): this {
    const { n: [nx, ny, nz], pas, bande, min } = this, U = new Float32Array(this.D.length).fill(bande), S = new Int8Array(this.D.length).fill(1), a = new Vector3(), b = new Vector3(), c = new Vector3(), p = new Vector3(), q = new Vector3(), N: Vector3[] = [];
    const V = (i: number, v: Vector3) => v.set(P[i][0], P[i][1], P[i][2]);
    if (!ferme) { for (let i = 0; i < P.length; i++) N.push(new Vector3()); for (let t = 0; t < T.length; t++) { V(T[t][0], a); V(T[t][1], b); V(T[t][2], c); const k = b.clone().sub(a).cross(c.clone().sub(a)); for (let s = 0; s < 3; s++) N[T[t][s]].add(k); } for (const k of N) k.normalize(); }
    for (let t = 0; t < T.length; t++) {
      V(T[t][0], a); V(T[t][1], b); V(T[t][2], c); const lo = [0, 1, 2].map((s) => Math.max(0, Math.floor((Math.min(a.getComponent(s), b.getComponent(s), c.getComponent(s)) - bande - min.getComponent(s)) / pas))), hi = [0, 1, 2].map((s) => Math.min(this.n[s] - 1, Math.ceil((Math.max(a.getComponent(s), b.getComponent(s), c.getComponent(s)) + bande - min.getComponent(s)) / pas)));
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        p.set(min.x + i * pas, min.y + j * pas, min.z + k * pas); const w = procheTri(p, a, b, c, q), d = p.distanceTo(q), at = (i * ny + j) * nz + k; if (d >= U[at]) continue; U[at] = d;
        if (!ferme) { const m = N[T[t][0]].clone().multiplyScalar(w[0]).addScaledVector(N[T[t][1]], w[1]).addScaledVector(N[T[t][2]], w[2]); S[at] = p.sub(q).dot(m) < 0 ? -1 : 1; }
      }
    }
    if (ferme) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      // Un rayon par colonne : on est dedans tant qu'on est entré plus souvent que sorti.
      const x = min.x + i * pas + 1.3e-6, y = min.y + j * pas + 2.7e-6, X: [number, number][] = [];
      for (let t = 0; t < T.length; t++) { const A = P[T[t][0]], B = P[T[t][1]], C = P[T[t][2]], e = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(e) < 1e-14) continue; const u = ((B[0] - x) * (C[1] - y) - (B[1] - y) * (C[0] - x)) / e, v = ((C[0] - x) * (A[1] - y) - (C[1] - y) * (A[0] - x)) / e, w = 1 - u - v; if (u >= 0 && v >= 0 && w >= 0) X.push([u * A[2] + v * B[2] + w * C[2], e > 0 ? -1 : 1]); }
      if (!X.length) continue; X.sort((u, v) => u[0] - v[0]); let m = 0, d = 0; for (let k = 0; k < nz; k++) { const z = min.z + k * pas; while (m < X.length && X[m][0] < z) d += X[m++][1]; if (d > 0) S[(i * ny + j) * nz + k] = -1; }
    }
    for (let i = 0; i < U.length; i++) this.D[i] = Math.min(this.D[i], U[i] * S[i]); return this;
  }
  /** Des pièces qui se touchent font un seul corps : la profondeur se compte depuis le vrai dehors, jamais depuis leur jointure. */
  unir(): this {
    const { n: [nx, ny, nz], D, pas } = this, N: [number, number][] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a || b || c) N.push([(a * ny + b) * nz + c, pas * Math.hypot(a, b, c)]);
    const dedans: number[] = []; for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) { const o = (i * ny + j) * nz + k; if (D[o] < 0) dedans.push(o); }
    const P = new Float32Array(D.length).fill(NaN), bord = new Uint8Array(D.length); for (const o of dedans) { P[o] = 1; for (const [v] of N) if (D[o + v] >= 0) { bord[o] = 1; break; } }
    for (const o of dedans) if (bord[o]) { let m = 0; for (const [v, l] of N) if (D[o + v] >= 0) m = Math.max(m, Math.min(l, l - D[o + v])); P[o] = Math.max(-D[o], Math.min(m, pas) * 0.5); }
    for (let tour = 0; tour < 3; tour++) for (const L of [dedans, [...dedans].reverse()]) for (const o of L) { if (bord[o]) continue; let m = P[o]; for (const [v, l] of N) { const x = P[o + v] + l; if (x < m) m = x; } P[o] = m; }
    for (const o of dedans) D[o] = -P[o]; return this;
  }
  /** Réunit deux solides qui partagent la même grille. */
  avec(o: Champ): Champ { const r = Object.assign(Object.create(Champ.prototype), this) as Champ; r.D = this.D.map((x, i) => Math.min(x, o.D[i])); return r.unir(); }
  lire(p: Vector3, g?: Vector3): number {
    const { n: [nx, ny, nz], D, min, pas } = this, x = (p.x - min.x) / pas, y = (p.y - min.y) / pas, z = (p.z - min.z) / pas, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) { g?.set(0, 0, 0); return this.bande; }
    const u = x - i, v = y - j, w = z - k, o = (i * ny + j) * nz + k, a = ny * nz, A = D[o], B = D[o + 1], C = D[o + nz], E = D[o + nz + 1], F = D[o + a], G = D[o + a + 1], H = D[o + a + nz], I = D[o + a + nz + 1];
    const m = (s: number, t: number, r: number) => s + (t - s) * r, a0 = m(m(A, B, w), m(C, E, w), v), a1 = m(m(F, G, w), m(H, I, w), v);
    if (g) g.set(a1 - a0, m(m(C, E, w) - m(A, B, w), m(H, I, w) - m(F, G, w), u), m(m(B - A, E - C, v), m(G - F, I - H, v), u)).divideScalar(pas); return m(a0, a1, u);
  }
}
/** Le point d'un triangle le plus proche ; rend ses parts sur les trois sommets. */
export function procheTri(p: Vector3, a: Vector3, b: Vector3, c: Vector3, r: Vector3): [number, number, number] {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z, apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const fin = (v: number, w: number): [number, number, number] => { r.set(a.x + abx * v + acx * w, a.y + aby * v + acy * w, a.z + abz * v + acz * w); return [1 - v - w, v, w]; };
  if (d1 <= 0 && d2 <= 0) return fin(0, 0); const bpx = p.x - b.x, bpy = p.y - b.y, bpz = p.z - b.z, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return fin(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return fin(d1 / (d1 - d3), 0); const cpx = p.x - c.x, cpy = p.y - c.y, cpz = p.z - c.z, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return fin(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return fin(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return fin(1 - w, w); }
  const n = 1 / (va + vb + vc); return fin(vb * n, vc * n);
}

/** Une main ouverte, à plat, bras en croix, poignet à l'origine : ses points de peau, ce que chaque os y porte, ses facettes, ses jointures. */
export interface MainPlate { cote: Cote; P: Vector3[]; N: Vector3[]; W: [number, number][][]; T: [number, number, number][]; /** Les ongles. */ ongle: boolean[]; J: Vector3[]; /** Le bout de chaque doigt. */ bout: Vector3[]; r: number[] }
/** Une pose : le poignet, la rotation de chaque os depuis la main à plat. */
export interface Pose { p: Vector3; q: Quaternion[] }
/** Les amplitudes de chaque articulation, en degrés (valeurs de la littérature : PMC9218764, PMC4372184). Doigts : écart, puis les trois plis. Pouce : écart, pli et rotation à sa base, puis ses deux plis. */
const D = Math.PI / 180, LIMITES = { doigt: [[-14, 14], [-10, 90], [2, 105], [0, 68]], pouce: [[-38, 32], [-35, 42], [-28, 28], [-5, 55], [-18, 75]] };
const REPOS = { doigt: [0, 40, 55, 33], pouce: [0, 5, 0, 12, 12] };
export interface Voulu {
  champ: Champ;
  /** D'où l'on part : le poignet, la main, et les plis des doigts (degrés) si l'on en a une idée. */ depart: Pose['q'][0]; ou: Vector3; tourne?: Quaternion; plis?: Partial<Record<Doigt, number[]>>;
  /** Ces os doivent toucher, côté paume, avec cette force. */ touche: [number, number][];
  /** Ces points de la main vont là : [os, place sur la main à plat, but, force par axe]. */ mene: [number, Vector3, Vector3, [number, number, number]][];
  /** Les doigts serrés les uns contre les autres, deux à deux. */ serres: [number, number][];
  /** Rien ne bouge que ce doigt. */ seul?: Doigt;
  /** Combien la main tient à son orientation de départ (mm par radian). */ droite?: number;
  /** Ce que la chair cède sans que cela se voie (m). */ souple?: number;
}
const autour = (a: Vector3, x: number) => new Quaternion().setFromAxisAngle(a, x);

export class Saisie {
  /** Les axes de chaque articulation, main à plat : `[os de départ, axe]`, dans l'ordre des paramètres. */ private axes: { os: number; axe: Vector3; min: number; max: number; repos: number }[] = [];
  private pts: { p: Vector3; w: [number, number][]; os: number; pulpe: boolean }[] = [];
  constructor(readonly M: MainPlate) {
    const sg = M.cote === 'r' ? 1 : -1, paume = new Vector3(0, -1, 0), ongles = new Vector3();
    M.T.forEach((t, i) => { if (M.ongle[i] && M.W[t[0]].some(([o]) => o === osDe(0, 2))) { const [a, b, c] = t.map((k) => M.P[k]); ongles.add(b.clone().sub(a).cross(c.clone().sub(a))); } });
    DOIGTS.forEach((_, d) => {
      const O = [0, 1, 2].map((k) => osDe(d, k)), v = M.J[O[1]].clone().sub(M.J[O[0]]).normalize();
      if (d) { const f = v.clone().cross(paume).normalize(), e = paume.clone().negate().multiplyScalar(sg); [e, f, f, f].forEach((axe, i) => this.axes.push({ os: O[[0, 0, 1, 2][i]], axe, min: LIMITES.doigt[i][0] * D, max: LIMITES.doigt[i][1] * D, repos: REPOS.doigt[i] * D })); }
      else { const v3 = M.bout[0].clone().sub(M.J[O[2]]).normalize(), pulpe = ongles.negate().addScaledVector(v3, -ongles.dot(v3)).normalize(), f = v3.clone().cross(pulpe).normalize(), e = f.clone().cross(v).normalize(); [e, f, v, f, f].forEach((axe, i) => this.axes.push({ os: O[[0, 0, 0, 1, 2][i]], axe, min: LIMITES.pouce[i][0] * D, max: LIMITES.pouce[i][1] * D, repos: REPOS.pouce[i] * D })); this.volaire = pulpe; }
    });
    const os = (w: [number, number][]) => w.reduce((a, b) => (b[1] > a[1] ? b : a))[0], pulpe = (n: Vector3, o: number) => n.dot(o >= 1 && o <= 3 ? this.volaire : paume) > 0.55;
    M.P.forEach((p, i) => { const o = os(M.W[i]); this.pts.push({ p, w: M.W[i], os: o, pulpe: pulpe(M.N[i], o) }); });
    for (const t of M.T) { const w = new Map<number, number>(); for (const i of t) for (const [o, k] of M.W[i]) w.set(o, (w.get(o) ?? 0) + k / 3); const W = [...w], o = os(W), [a, b, c] = t.map((k) => M.P[k]), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); this.pts.push({ p: a.clone().add(b).add(c).divideScalar(3), w: W, os: o, pulpe: pulpe(n, o) }); }
  }
  /** Vers où regarde la pulpe du pouce, main à plat. */ volaire = new Vector3();
  private os(p: Vector3, q0: Quaternion, A: number[]) {
    const { M } = this, q = [q0.clone()], o = [p.clone()], X: Vector3[] = []; let k = 0;
    for (let d = 0; d < 5; d++) { let Q = q0, P = 0; for (let j = 0; j < 3; j++) { const i = osDe(d, j); o[i] = M.J[i].clone().sub(M.J[P]).applyQuaternion(Q).add(o[P]); Q = Q.clone(); while (k < this.axes.length && this.axes[k].os === i) { X[k] = this.axes[k].axe.clone().applyQuaternion(Q); Q.multiply(autour(this.axes[k].axe, A[k])); k++; } q[i] = Q; P = i; } }
    return { q, o, X };
  }
  /** La pose, et ses plis en degrés. */
  resoudre(v: Voulu, tours = 260): { pose: Pose; plis: Record<Doigt, number[]>; note: number } {
    const { M, axes } = this, n = 6 + axes.length, A = axes.map((a) => a.repos), droite = v.droite ?? 25, souple = v.souple ?? 0.0008; let p = v.ou.clone(), q = (v.tourne ?? v.depart).clone().normalize();
    DOIGTS.forEach((d) => { const L = v.plis?.[d]; if (L) { const i0 = axes.findIndex((a) => a.os === osDe(DOIGTS.indexOf(d), 0)); L.forEach((x, i) => (A[i0 + i] = x * D)); } });
    let dur = 0; const calcul = (p: Vector3, q0: Quaternion, A: number[], H?: Float64Array, G?: Float64Array): number => {
      const { q, o, X } = this.os(p, q0, A), J = new Float64Array(n); let E = 0; const tmp = new Vector3(), a = new Vector3(), g = new Vector3();
      const mettre = (r: number, k: number) => { r *= k; E += r * r; if (!H) return; for (let i = 0; i < n; i++) { if (!J[i]) continue; const x = J[i] * k; G![i] += x * r; for (let j = i; j < n; j++) H[i * n + j] += x * J[j] * k; } };
      const place = (P: Vector3, i: number) => P.clone().sub(M.J[i]).applyQuaternion(q[i]).add(o[i]);
      /** De combien le point bouge, projeté sur `dir`, quand chaque articulation tourne. */
      const derive = (W: [number, number][], L: Vector3[], dir: Vector3, k = 1) => {
        if (!H) return; k *= 1000; W.forEach(([i, w], s) => { const x = L[s]; J[0] += dir.x * w * k; J[1] += dir.y * w * k; J[2] += dir.z * w * k; tmp.copy(x).sub(p).cross(dir).multiplyScalar(w * k); J[3] += tmp.x; J[4] += tmp.y; J[5] += tmp.z;
          if (i) { const d = Math.floor((i - 1) / 3), j = (i - 1) % 3; for (let c = 0; c < axes.length; c++) { const u = axes[c].os; if (u > i || Math.floor((u - 1) / 3) !== d || (u - 1) % 3 > j) continue; J[6 + c] += w * k * a.copy(x).sub(o[u]).cross(dir).dot(X[c]); } } });
      };
      const proches: Record<number, { d: number; g: Vector3; w: [number, number][]; L: Vector3[] }[]> = {}, touche = new Map(v.touche);
      for (const x of this.pts) {
        const L = x.w.map(([i]) => place(x.p, i)), m = new Vector3(); x.w.forEach(([, w], s) => m.addScaledVector(L[s], w)); const d = v.champ.lire(m, g);
        if (d < -souple) { J.fill(0); derive(x.w, L, g); mettre((d + souple) * 1000, dur); }
        if (x.pulpe && touche.has(x.os) && d > -souple) (proches[x.os] ??= []).push({ d, g: g.clone(), w: x.w, L });
      }
      for (const [i, w] of v.touche) { const L = (proches[i] ?? []).sort((a, b) => a.d - b.d).slice(0, i ? 4 : 14); for (const x of L) { J.fill(0); derive(x.w, x.L, x.g); mettre(Math.max(0, x.d) * 1000, w); } }
      for (const [i, P, but, w] of v.mene) { const x = place(P, i); for (let s = 0; s < 3; s++) if (w[s]) { J.fill(0); const dir = new Vector3().setComponent(s, 1); derive([[i, 1]], [x], dir); mettre((x.getComponent(s) - but.getComponent(s)) * 1000, w[s]); } }
      // Deux doigts voisins se touchent sans se traverser.
      for (const [d, e] of v.serres) for (const [k, l] of [[0, 0.6], [1, 0], [2, 0], [2, 0.8]] as const) { const pt = (f: number) => { const i = osDe(f, k), fin = k < 2 ? M.J[osDe(f, k + 1)] : M.bout[f]; return { i, P: M.J[i].clone().lerp(fin, l) }; }, a0 = pt(d), b0 = pt(e), xa = place(a0.P, a0.i), f1 = [0, 1, 2].map((z) => o[osDe(e, z)]).concat(place(M.bout[e], osDe(e, 2)));
        // Le plus proche point de l'autre doigt.
        let best = { d: 9, i: b0.i, x: new Vector3() }; for (let z = 0; z < 3; z++) { const u = f1[z + 1].clone().sub(f1[z]), t = Math.min(1, Math.max(0, xa.clone().sub(f1[z]).dot(u) / u.lengthSq())), y = f1[z].clone().addScaledVector(u, t), dd = y.distanceTo(xa); if (dd < best.d) best = { d: dd, i: osDe(e, z), x: y }; }
        const R = M.r[a0.i] + M.r[best.i], dir = xa.clone().sub(best.x).normalize(), r = best.d - R * 0.9; J.fill(0); derive([[a0.i, 1]], [xa], dir); derive([[best.i, 1]], [best.x], dir, -1); mettre(r * 1000, r < 0 ? 1.1 : k === 0 ? 0.35 : 0.5); }
      axes.forEach((x, i) => { const y = A[i], h = y < x.min ? y - x.min : y > x.max ? y - x.max : 0; J.fill(0); J[6 + i] = 1; if (h) mettre(h, 90); mettre(y - x.repos, 1.6); });
      // La dernière phalange suit la deuxième : le même tendon les ferme.
      for (let d = 1; d < 5; d++) { const i = 5 + (d - 1) * 4; J.fill(0); J[6 + i + 3] = 1; J[6 + i + 2] = -0.62; mettre(A[i + 3] - 0.62 * A[i + 2], 9); }
      { const e = q0.clone().multiply(v.depart.clone().invert()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w); [e.x, e.y, e.z].forEach((x, s) => { J.fill(0); J[3 + s] = 1; mettre(2 * x, droite); }); }
      return E;
    };
    // L'objet durcit peu à peu : d'abord presque un fantôme, pour que chaque doigt passe du bon côté ; à la fin, un solide.
    let E = 0; for (const [etape, durete] of [0.12, 0.3, 0.8, 2, 5, 12].entries()) { dur = durete; let lambda = 1; E = calcul(p, q, A);
    for (let t = 0; t < (etape < 5 ? tours / 5 : tours); t++) {
      const H = new Float64Array(n * n), G = new Float64Array(n); E = calcul(p, q, A, H, G); let mieux = false;
      if (v.seul) for (let i = 0; i < n; i++) if (i < 6 || Math.floor((axes[i - 6].os - 1) / 3) !== DOIGTS.indexOf(v.seul)) { for (let j = 0; j < n; j++) H[i * n + j] = H[j * n + i] = 0; H[i * n + i] = 1; G[i] = 0; }
      for (let essai = 0; essai < 6 && !mieux; essai++) {
        const x = regler(H, G, n, lambda), l = Math.hypot(x[0], x[1], x[2]), pasMax = 0.006, k = Math.min(1, pasMax / (l || 1), 0.15 / (Math.max(...x.slice(3).map(Math.abs)) || 1));
        const p1 = p.clone().add(new Vector3(-x[0] * k, -x[1] * k, -x[2] * k)), w = new Vector3(-x[3] * k, -x[4] * k, -x[5] * k), q1 = (w.length() > 1e-12 ? autour(w.clone().normalize(), w.length()) : new Quaternion()).multiply(q).normalize(), A1 = A.map((y, i) => y - x[6 + i] * k), E1 = calcul(p1, q1, A1);
        if (E1 < E) { mieux = true; const gain = (E - E1) / E; p = p1; q = q1; for (let i = 0; i < A.length; i++) A[i] = A1[i]; E = E1; lambda = Math.max(1e-3, lambda / 3); if (gain < 1e-5) t = tours; } else lambda *= 4;
      }
      if (!mieux) break;
    } }
    const F = this.os(p, q, A), plis = {} as Record<Doigt, number[]>; axes.forEach((x, i) => (plis[DOIGTS[Math.floor((x.os - 1) / 3)]] ??= []).push(Math.round(A[i] / D))); return { pose: { p, q: F.q }, plis, note: E };
  }
  /** La peau dans cette pose. */
  peau({ p, q }: Pose): Vector3[] {
    const { M } = this, o = [p.clone()]; for (let d = 0; d < 5; d++) { let P = 0; for (let j = 0; j < 3; j++) { const i = osDe(d, j); o[i] = M.J[i].clone().sub(M.J[P]).applyQuaternion(q[P]).add(o[P]); P = i; } }
    return M.P.map((x, k) => { const r = new Vector3(); for (const [i, w] of M.W[k]) r.addScaledVector(x.clone().sub(M.J[i]).applyQuaternion(q[i]).add(o[i]), w); return r; });
  }
}
/** Résout (H + λ diag H) x = G, H symétrique donnée par sa moitié haute. */
function regler(H: Float64Array, G: Float64Array, n: number, lambda: number): number[] {
  const L = new Float64Array(n * n), y = new Float64Array(n), x = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = H[j * n + i] + (i === j ? lambda * H[i * n + i] + 1e-6 : 0); for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k]; L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * n + j]; }
  for (let i = 0; i < n; i++) { let s = G[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; } return x;
}
/** Les facettes d'une pièce, prêtes pour un champ. */
export const facettes = (p: Pliage): [number, number, number][] => p.facettes.map((f) => [f.a, f.b, f.c]);
