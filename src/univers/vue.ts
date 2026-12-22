import { ASTRES, type V3 } from './astres';
import type { Lieu, Univers } from './univers';
import { norme } from './gravitation';

/**
 * Le regard : un seul zoom, du système solaire au sol (VISION.md §4).
 * Tout est calculé en double précision par rapport au point regardé, puis réduit autour de la caméra :
 * près du sol 1 unité = 1 m ; de loin, l'échelle suit la distance.
 * Le repère bascule en douceur : de loin, le haut est le nord de l'écliptique ; en approchant de la Terre, c'est la verticale du lieu.
 */
export type M3 = [V3, V3, V3];

export const D_MIN = 4;
export const D_MAX = 1.6e13;
/** En dessous de cette distance (m), une unité vaut un mètre. */
const METRES = 1000;

const lisse = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const unitaire = (v: V3): V3 => { const n = norme(v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };

/** Interpole par paliers sur le logarithme de la distance. */
function selon(D: number, cles: [number, number][]): number {
  const x = Math.log10(D);
  if (x <= cles[0][0]) return cles[0][1];
  for (let i = 1; i < cles.length; i++) if (x <= cles[i][0]) return mix(cles[i - 1][1], cles[i][1], lisse(cles[i - 1][0], cles[i][0], x));
  return cles[cles.length - 1][1];
}

export class Vue {
  /** Distance de la caméra au point regardé (m). */
  D = 8e11;
  foyer = 'soleil';
  lieu: Lieu = { latitude: (-2.99 * Math.PI) / 180, longitude: (35.35 * Math.PI) / 180 };
  private azimut = 0;
  private penche = 0;
  /** Voyage en cours d'un astre à un autre : écart restant (m) et distances. */
  private voyage: { ecart: V3; d0: number; d1: number; t: number } | null = null;

  private route: { de: Lieu; vers: Lieu; t: number; penche: number } | null = null;

  /** Le regard : 0, le monde habillé ; 1, Axiome, seulement des traits. */
  axiome = 0;
  private versAxiome = 0;
  regarder(a: number): void {
    this.versAxiome = Math.min(1, Math.max(0, a));
  }
  get regard(): number {
    return this.versAxiome;
  }

  /** De loin, les montagnes seraient trop basses pour se voir : on les agrandit, et on le dit. Près du sol, tout est vrai. */
  get exageration(): number {
    return Math.exp(selon(this.D, [[4.7, 0], [6, Math.log(4)], [7.2, Math.log(12)]]));
  }
  /** Hauteur du sol sous le regard (m), adoucie quand la donnée s'affine. */
  altitude = NaN;
  private hauteur(u: Univers, l: Lieu): number {
    return Math.max(u.altitude(l), u.niveauEau(l));
  }

  /** Calculés par `placer`. */
  cible: V3 = [0, 0, 0];
  /** Lignes : axes x, y, z de l'image exprimés dans le repère de l'écliptique. */
  repere: M3 = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
  echelle = 1;
  /** Position de la caméra, en unités, autour de la cible. */
  camera: V3 = [0, 0, 1];

  get enVoyage(): boolean {
    return this.voyage !== null;
  }

  /** Plus petite distance permise : sur Terre on va jusqu'au sol, ailleurs on reste au-dessus. */
  private min(u: Univers): number {
    return this.foyer === 'terre' ? D_MIN : u.systeme.de(this.foyer).rayon * 1.6;
  }

  zoomer(k: number, u: Univers): void {
    this.voyage = null;
    this.D = Math.min(D_MAX, Math.max(this.min(u), this.D * k));
  }

  tourner(dx: number, dy: number): void {
    this.azimut -= dx * 0.006;
    this.penche += dy * 0.005;
  }

  /** Choisir un autre lieu de la Terre : le globe tourne jusqu'à lui. */
  choisirLieu(l: Lieu): void {
    this.route = { de: { ...this.lieu }, vers: l, t: 0, penche: this.penche };
  }

  /** Remet le nord en haut, sans à-coup. */
  private redresser(dt: number): void {
    this.azimut = Math.atan2(Math.sin(this.azimut), Math.cos(this.azimut)) * Math.exp(-dt * 3);
  }

  aller(id: string, D: number, u: Univers): void {
    const avant = this.point(u);
    const avantId = this.foyer;
    this.foyer = id;
    const d1 = Math.min(D_MAX, Math.max(this.min(u), D));
    const D0 = this.D;
    this.D = d1;
    const apres = this.point(u);
    // Sur le même astre, le point regardé suit déjà la distance : rien à rattraper.
    const ecart: V3 = avantId === id ? [0, 0, 0] : [avant[0] - apres[0], avant[1] - apres[1], avant[2] - apres[2]];
    this.voyage = { ecart, d0: D0, d1, t: 0 };
    this.D = D0;
  }

  /** Poids du repère du lieu, adouci quand on change d'astre. */
  private sol = 0;
  /** Hauteur (m) dont le regard suit un saut. */
  suivi = 0;

  /** Le voisinage du sol : 0 dans l'espace, 1 quand le repère est celui du lieu. */
  private get versLeSol(): number {
    return this.foyer === 'terre' ? 1 - lisse(7.35, 8.0, Math.log10(this.D)) : 0;
  }

  /** Le point regardé : le centre de l'astre, puis, en approchant de la Terre, le sol du lieu. */
  private point(u: Univers): V3 {
    const c = u.systeme.position(u.systeme.de(this.foyer));
    if (this.foyer !== 'terre') return c;
    const k = (1 - lisse(6.75, 7.35, Math.log10(this.D))) * (u.systeme.de('terre').rayon + (this.altitude || 0) * this.exageration + this.suivi);
    if (k === 0) return c;
    const n = u.verticale(this.lieu);
    return [c[0] + n[0] * k, c[1] + n[1] * k, c[2] + n[2] * k];
  }

  placer(dt: number, u: Univers): void {
    // Un astre avalé par un autre : le regard passe à celui qui reste.
    const absorbe = u.systeme.de(this.foyer).absorbe;
    if (absorbe) {
      this.foyer = absorbe;
      this.D = Math.max(this.D, this.min(u));
    }
    if (this.route) {
      const r = this.route;
      r.t = Math.min(1, r.t + dt / 1.4);
      const k = lisse(0, 1, r.t);
      const dl = ((r.vers.longitude - r.de.longitude + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      this.lieu = { latitude: mix(r.de.latitude, r.vers.latitude, k), longitude: r.de.longitude + dl * k };
      this.penche = r.penche * (1 - k);
      this.redresser(dt);
      if (r.t >= 1) this.route = null;
    }
    let extra: V3 = [0, 0, 0];
    if (this.voyage) {
      const v = this.voyage;
      v.t = Math.min(1, v.t + dt / 3);
      const k = lisse(0, 1, v.t);
      // On prend du recul pour voir les deux astres, on traverse, puis on redescend.
      const reste = 1 - lisse(0.2, 0.8, k);
      const milieu = (Math.log(v.d0) + Math.log(v.d1)) / 2;
      const recul = Math.max(0, Math.log(Math.max(1, norme(v.ecart) * 0.9)) - milieu);
      this.D = Math.min(D_MAX, Math.exp(mix(Math.log(v.d0), Math.log(v.d1), k) + recul * Math.sin(Math.PI * k)));
      this.redresser(dt);
      extra = [v.ecart[0] * reste, v.ecart[1] * reste, v.ecart[2] * reste];
      if (v.t >= 1) this.voyage = null;
    }
    this.D = Math.max(this.D, this.min(u));
    this.axiome += (this.versAxiome - this.axiome) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.versAxiome - this.axiome) < 0.002) this.axiome = this.versAxiome;
    if (this.foyer === 'terre') {
      const h = this.hauteur(u, this.lieu);
      this.altitude = Number.isNaN(this.altitude) || !dt ? h : this.altitude + (h - this.altitude) * (1 - Math.exp(-dt * 8));
    }
    const p = this.point(u);
    this.cible = [p[0] + extra[0], p[1] + extra[1], p[2] + extra[2]];

    // Repère de l'image : écliptique de loin, est / haut / sud du lieu de près.
    this.sol += (this.versLeSol - this.sol) * (1 - Math.exp(-dt * 6));
    const w = this.sol;
    const haut = u.verticale(this.lieu);
    const P = u.pole;
    const est = unitaire([P[1] * haut[2] - P[2] * haut[1], P[2] * haut[0] - P[0] * haut[2], P[0] * haut[1] - P[1] * haut[0]]);
    const Y = unitaire([mix(0, haut[0], w), mix(0, haut[1], w), mix(1, haut[2], w)]);
    let X: V3 = [mix(1, est[0], w), mix(0, est[1], w), mix(0, est[2], w)];
    const s = X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2];
    X = unitaire([X[0] - s * Y[0], X[1] - s * Y[1], X[2] - s * Y[2]]);
    const Z: V3 = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
    this.repere = [X, Y, Z];

    this.echelle = this.D < METRES ? 1 : METRES / this.D;
    const auto = this.foyer === 'terre' ? selon(this.D, [[1.5, 0.16], [5, 0.5], [6.4, 1.2], [7.5, 1.2], [9, 0.45], [11, 0.65]]) : 0.55;
    // De loin on peut passer sous l'astre ; près du sol, jamais sous terre.
    const bas = this.foyer === 'terre' ? mix(0.04, -1.5, lisse(6.9, 7.4, Math.log10(this.D))) : -1.5;
    this.penche = Math.max(bas - auto, Math.min(1.5 - auto, this.penche));
    const el = auto + this.penche;
    const r = this.D * this.echelle;
    this.camera = [r * Math.cos(el) * Math.sin(this.azimut), r * Math.sin(el), r * Math.cos(el) * Math.cos(this.azimut)];
    // Une colline entre l'œil et le lieu : l'œil passe au-dessus, jamais dedans.
    if (this.foyer === 'terre' && this.D < 3e6) for (let n = 0; n < 2; n++) {
      const c = u.systeme.position(u.systeme.de('terre'));
      const e = this.depuisImage(this.camera);
      const d: V3 = [e[0] - c[0], e[1] - c[1], e[2] - c[2]];
      const libre = norme(d) - u.systeme.de('terre').rayon - this.hauteur(u, u.lieuSous(d)) * this.exageration - Math.min(this.D * 0.12, 4000) - 0.6;
      if (libre < 0) this.camera[1] -= libre * this.echelle;
    }
  }

  /** Direction de l'écliptique vers le repère de l'image. */
  tournerVers(v: V3): V3 {
    const [X, Y, Z] = this.repere;
    return [v[0] * X[0] + v[1] * X[1] + v[2] * X[2], v[0] * Y[0] + v[1] * Y[1] + v[2] * Y[2], v[0] * Z[0] + v[1] * Z[1] + v[2] * Z[2]];
  }

  /** Position (m, écliptique) vers l'image : on soustrait d'abord, en double précision, puis on réduit. */
  versImage(p: V3): V3 {
    const e = this.echelle;
    return this.tournerVers([(p[0] - this.cible[0]) * e, (p[1] - this.cible[1]) * e, (p[2] - this.cible[2]) * e]);
  }

  /** Le chemin inverse : un point de l'image, dans l'écliptique (m). */
  depuisImage(q: V3): V3 {
    const [X, Y, Z] = this.repere;
    return [0, 1, 2].map((k) => this.cible[k] + (q[0] * X[k] + q[1] * Y[k] + q[2] * Z[k]) / this.echelle) as V3;
  }

  /** L'allure du temps qui convient à ce qu'on regarde (secondes de l'univers par seconde). */
  get allure(): number {
    if (this.foyer !== 'terre' && this.foyer !== 'lune') return selon(this.D, [[8, 3600], [10.5, 20 * 86400]]);
    return 10 ** selon(this.D, [[3, Math.log10(60)], [6.5, Math.log10(1200)], [8, Math.log10(3600)], [10.5, Math.log10(20 * 86400)]]);
  }
}

export const nomDe = (id: string): string => ASTRES.find((a) => a.id === id)?.nom ?? id;
