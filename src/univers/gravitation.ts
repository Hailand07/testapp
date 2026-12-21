import { ASTRES, etatDepuisOrbite, G_REEL, JOUR, type V3 } from './astres';

/**
 * La gravitation entre tous les astres : F = G m₁ m₂ / d², chacun attire chacun.
 * Pas fixe (saute-mouton, qui garde l'énergie sur la durée), resserré quand deux astres se frôlent.
 * Deux astres qui se touchent n'en font plus qu'un : la quantité de mouvement est conservée.
 */
const PAS = 0.05 * JOUR;

export interface Corps {
  id: string;
  masse: number;
  rayon: number;
  p: V3;
  v: V3;
  a: V3;
  /** Identifiant de l'astre qui l'a absorbé, s'il n'existe plus. */
  absorbe: string | null;
  /** Masse reçue des astres absorbés. */
  gagne: number;
}

export interface Orbite {
  a: number;
  e: number;
  /** Période (s) ; Infinity si l'astre n'est plus retenu. */
  periode: number;
  liee: boolean;
}

const croix = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scal = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const moins = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norme = (a: V3): number => Math.hypot(a[0], a[1], a[2]);

export class Systeme {
  readonly corps: Corps[];
  G = G_REEL;
  /** Temps écoulé (s) depuis le départ. */
  t = 0;
  /** Temps demandé mais pas encore calculé (moins d'un pas). */
  private reste = 0;
  private readonly parId = new Map<string, Corps>();

  constructor() {
    this.corps = ASTRES.map((x) => ({ id: x.id, masse: x.masse, rayon: x.rayon, p: [0, 0, 0], v: [0, 0, 0], a: [0, 0, 0], absorbe: null, gagne: 0 }));
    for (const c of this.corps) this.parId.set(c.id, c);
    const soleil = this.corps[0];
    for (const x of ASTRES) {
      if (!x.orbite) continue;
      const centre = this.de(x.autour ?? 'soleil');
      const c = this.de(x.id);
      const s = etatDepuisOrbite(x.orbite, G_REEL * (soleil === centre ? soleil.masse + c.masse : centre.masse + c.masse));
      for (const k of [0, 1, 2]) {
        c.p[k] = centre.p[k] + s.p[k];
        c.v[k] = centre.v[k] + s.v[k];
      }
    }
    // L'orbite donnée est celle du centre Terre-Lune : la Terre s'en écarte à l'opposé de la Lune.
    const [T, L] = [this.de('terre'), this.de('lune')];
    const f = L.masse / (L.masse + T.masse);
    for (const k of [0, 1, 2]) {
      const dp = (L.p[k] - T.p[k]) * f;
      const dv = (L.v[k] - T.v[k]) * f;
      T.p[k] -= dp; L.p[k] -= dp;
      T.v[k] -= dv; L.v[k] -= dv;
    }
    // Le centre de gravité de l'ensemble reste immobile.
    const M = this.corps.reduce((s, c) => s + c.masse, 0);
    for (const k of [0, 1, 2]) {
      const p = this.corps.reduce((s, c) => s + c.masse * c.p[k], 0) / M;
      const v = this.corps.reduce((s, c) => s + c.masse * c.v[k], 0) / M;
      for (const c of this.corps) { c.p[k] -= p; c.v[k] -= v; }
    }
    this.accelerer();
  }

  de(id: string): Corps {
    return this.parId.get(id)!;
  }

  /** Reprend l'état exact d'un autre système. */
  copier(s: Systeme): void {
    this.t = s.t;
    this.reste = s.reste;
    s.corps.forEach((c, i) => Object.assign(this.corps[i], { ...c, p: [...c.p], v: [...c.v], a: [...c.a] }));
  }

  /** Après un changement de G ou d'une masse : les forces changent aussitôt. */
  accelerer(): void {
    const cs = this.corps;
    for (const c of cs) c.a[0] = c.a[1] = c.a[2] = 0;
    for (let i = 0; i < cs.length; i++) {
      const A = cs[i];
      if (A.absorbe) continue;
      for (let j = i + 1; j < cs.length; j++) {
        const B = cs[j];
        if (B.absorbe) continue;
        const x = B.p[0] - A.p[0], y = B.p[1] - A.p[1], z = B.p[2] - A.p[2];
        const d2 = x * x + y * y + z * z;
        const k = this.G / (d2 * Math.sqrt(d2));
        const [ka, kb] = [k * B.masse, k * A.masse];
        A.a[0] += ka * x; A.a[1] += ka * y; A.a[2] += ka * z;
        B.a[0] -= kb * x; B.a[1] -= kb * y; B.a[2] -= kb * z;
      }
    }
  }

  /** Pas sûr : une petite part du temps de chute des deux astres les plus proches ; fusionne ceux qui se touchent. */
  private pasSur(): number {
    let h = PAS;
    const cs = this.corps;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const [A, B] = [cs[i], cs[j]];
      if (A.absorbe || B.absorbe) continue;
      const d = Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]);
      if (d < A.rayon + B.rayon) {
        this.fusionner(A, B);
        continue;
      }
      h = Math.min(h, 0.03 * Math.sqrt((d * d * d) / (this.G * (A.masse + B.masse))));
    }
    return h;
  }

  private fusionner(A: Corps, B: Corps): void {
    const [g, p] = A.masse >= B.masse ? [A, B] : [B, A];
    const M = g.masse + p.masse;
    for (const k of [0, 1, 2]) {
      g.p[k] = (g.p[k] * g.masse + p.p[k] * p.masse) / M;
      g.v[k] = (g.v[k] * g.masse + p.v[k] * p.masse) / M;
    }
    g.masse = M;
    g.gagne += p.masse;
    p.absorbe = g.id;
    this.accelerer();
  }

  avancer(dt: number): void {
    this.reste += dt;
    for (let garde = 0; garde < 4000; garde++) {
      const h = this.pasSur();
      if (this.reste < h) return;
      for (const c of this.corps) for (const k of [0, 1, 2]) {
        c.v[k] += (c.a[k] * h) / 2;
        c.p[k] += c.v[k] * h;
      }
      this.accelerer();
      for (const c of this.corps) for (const k of [0, 1, 2]) c.v[k] += (c.a[k] * h) / 2;
      this.reste -= h;
      this.t += h;
    }
    this.reste = 0; // trop de travail pour une image : le temps ralentit plutôt que de figer l'écran
  }

  /** Temps exact, avec la part de pas en attente. */
  get maintenant(): number {
    return this.t + this.reste;
  }

  /** Position à l'instant exact (entre deux pas), pour un mouvement sans saccade. */
  position(c: Corps): V3 {
    if (c.absorbe) return this.position(this.de(c.absorbe));
    const r = this.reste;
    return [0, 1, 2].map((k) => c.p[k] + c.v[k] * r + (c.a[k] * r * r) / 2) as V3;
  }

  /** L'orbite que l'astre suivrait si plus rien d'autre ne le dérangeait. */
  orbite(id: string, autour = 'soleil'): Orbite {
    const [c, s] = [this.de(id), this.de(autour)];
    const mu = this.G * (c.masse + s.masse);
    const r = moins(c.p, s.p);
    const v = moins(c.v, s.v);
    const R = norme(r);
    const energie = scal(v, v) / 2 - mu / R;
    const h = croix(r, v);
    const vh = croix(v, h);
    const e = norme([vh[0] / mu - r[0] / R, vh[1] / mu - r[1] / R, vh[2] / mu - r[2] / R]);
    const a = -mu / (2 * energie);
    const liee = energie < 0;
    return { a, e, liee, periode: liee ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity };
  }

  /** Points de cette orbite, relatifs à l'astre central, en partant de l'astre lui-même. */
  tracer(id: string, autour: string, n: number): V3[] {
    const [c, s] = [this.de(id), this.de(autour)];
    const mu = this.G * (c.masse + s.masse);
    const r = moins(this.position(c), this.position(s));
    const v = moins(c.v, s.v);
    const R = norme(r);
    const h = croix(r, v);
    const vh = croix(v, h);
    const ev: V3 = [vh[0] / mu - r[0] / R, vh[1] / mu - r[1] / R, vh[2] / mu - r[2] / R];
    let e = norme(ev);
    const P: V3 = e > 1e-9 ? [ev[0] / e, ev[1] / e, ev[2] / e] : [r[0] / R, r[1] / R, r[2] / R];
    const H = norme(h);
    if (!(H > 0) || !Number.isFinite(e)) return [];
    const Q = croix([h[0] / H, h[1] / H, h[2] / H], P);
    if (Math.abs(e - 1) < 1e-4) e = 1.0001;
    const a = (H * H) / mu / Math.abs(1 - e * e);
    const [x, y] = [scal(r, P), scal(r, Q)];
    const pts: V3[] = [];
    const b = a * Math.sqrt(Math.abs(1 - e * e));
    const depart = e < 1 ? Math.atan2(y / b, x / a + e) : Math.asinh(y / b);
    for (let i = 0; i <= n; i++) {
      const u = e < 1 ? depart + (2 * Math.PI * i) / n : depart + (3 * i) / n;
      const X = e < 1 ? a * (Math.cos(u) - e) : a * (e - Math.cosh(u));
      const Y = b * (e < 1 ? Math.sin(u) : Math.sinh(u));
      pts.push([P[0] * X + Q[0] * Y, P[1] * X + Q[1] * Y, P[2] * X + Q[2] * Y]);
    }
    return pts;
  }

  energie(): number {
    let E = 0;
    const cs = this.corps.filter((c) => !c.absorbe);
    cs.forEach((A, i) => {
      E += (A.masse * scal(A.v, A.v)) / 2;
      for (const B of cs.slice(i + 1)) E -= (this.G * A.masse * B.masse) / norme(moins(A.p, B.p));
    });
    return E;
  }
}
