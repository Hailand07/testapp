import { ASTRES, DEG, type V3 } from './astres';
import type { Lieu, Univers } from './univers';
import { moins, norme } from './gravitation';

/**
 * Le regard : un seul zoom, du système solaire au sol (VISION.md §4).
 * Tout est calculé en double précision par rapport au point regardé, puis réduit autour de la caméra :
 * près du sol 1 unité = 1 m ; de loin, l'échelle suit la distance.
 * Le repère bascule en douceur : de loin, le haut est le nord de l'écliptique ; en approchant de la Terre, c'est la verticale du lieu.
 */
export type M3 = [V3, V3, V3];

export const D_MIN = 2.5;
/** D'où l'on attend que le sol fin arrive (m). */
const D_ATTENTE = 12;
export const D_MAX = 1.6e13;
/** Demi-angle de l'image, de bas en haut (tangente). */
export const TAN = Math.tan((45 / 2) * DEG);
/** Au-delà, on tient le globe entier ou l'espace. */
export const D_GLOBE = 1e8;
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
  azimut = 0;
  private penche = 0;
  /** Voyage en cours d'un astre à un autre : écart restant (m) et distances. */
  private voyage: { ecart: V3; d0: number; d1: number; t: number } | null = null;

  private route: { de: Lieu; vers: Lieu; t: number; duree: number; penche: number; d0: number; d1: number; haut: number } | null = null;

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
  /** Un corps bien plus petit que nous, tout près du regard : sa hauteur (m), jusqu'où l'approcher, et s'il vit sous l'eau. */
  petit: { y: number; min: number; eau: boolean; /** Le sol fin est dessiné sous lui : on peut descendre. Sinon, on attend un peu plus haut. */ pret: boolean; attend: boolean } | null = null;
  /** De 0 à 1 : le regard a le droit d'aller au ras du sol. */
  private descente = 0;
  /** Part du regard qui est à sa hauteur : 1 tout près de lui. */
  get pres(): number { return this.petit ? this.descente * (1 - lisse(this.petit.eau ? 5 : 2.5, this.petit.eau ? 16 : 9, this.D)) : 0; }
  /** Hauteur du sol sous le regard (m), adoucie quand la donnée s'affine. */
  altitude = NaN;
  private hauteur(u: Univers, l: Lieu): number {
    return Math.max(u.altitude(l), u.niveauEau(l));
  }

  /**
   * Le corps que l'on mène : son œil (m depuis ses pieds : vers l'est, vers le haut, vers le sud), où il regarde, son ouverture (degrés).
   * Le mener ne change rien au zoom : on entre dans son œil, puis on en sort là où l'on veut explorer.
   */
  corps: { lieu: Lieu; y: number; oeil: V3; devant: V3; fov: number; recul: number; plonge: boolean } | null = null;
  tenu = false;
  /** De 0 (le regard libre) à 1 (dans son œil). */
  dedans = 0;
  /** Demi-ouverture de l'image, de bas en haut (tangente). */
  tan = TAN;
  /** Hauteur, dans l'image, du sol ou de l'eau du lieu regardé (m). */
  ras = 0;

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
    return this.foyer === 'terre' ? (this.petit?.pret ? Math.min(D_MIN, this.petit.min) : this.petit?.attend ? D_ATTENTE : D_MIN) : u.systeme.de(this.foyer).rayon * 1.6;
  }

  zoomer(k: number, u: Univers): void {
    this.voyage = null;
    const avant = this.D;
    this.D = Math.min(D_MAX, Math.max(this.min(u), this.D * k));
    // Un astre qu'on vient de viser glisse vers le milieu à mesure qu'on s'en approche.
    const reste = Math.min(1, this.D / avant) ** 1.7;
    this.decalage = this.decalage.map((x) => x * reste) as V3;
  }

  /** Écart (m) entre le point regardé et l'astre visé, le temps d'y arriver. */
  private decalage: V3 = [0, 0, 0];

  /** Zoome sur ce qui est sous le doigt ou la souris : ce lieu ne bouge pas de l'écran. (x, y) : de −1 à 1, vers la droite et vers le haut. */
  zoomerVers(k: number, u: Univers, x: number, y: number, aspect: number): void {
    const a = this.ancre;
    this.elan = null;
    const l = !this.explore ? null : a && Math.hypot(a.x - x, a.y - y) < 0.01 ? a.l : this.lieuVu(u, x, y, aspect);
    this.route = null;
    this.zoomer(k, u);
    if (!l) return;
    this.ancre = { l, x, y, aspect, t: 1 };
    // Vers l'horizon, on ne bondit pas : on avance au plus de ce qu'on gagne en hauteur.
    this.tenir(l, u, x, y, aspect, (Math.abs(1 - k) * this.D * 3) / u.systeme.de('terre').rayon);
  }

  /** Le lieu visé par un zoom en cours : le globe finit de se redresser autour de lui, et non du centre de l'image. */
  private ancre: { l: Lieu; x: number; y: number; aspect: number; t: number } | null = null;

  /** Vise un autre astre sans rien changer à l'image : le zoom fera le reste. Trop loin derrière, on ne change pas de sujet. */
  viser(id: string, u: Univers): void {
    if (id === this.foyer) return;
    const avant = this.point(u);
    if (norme(moins(avant, u.systeme.position(u.systeme.de(id)))) > this.D * 4) return;
    this.voyage = null;
    this.foyer = id;
    this.decalage = [0, 0, 0];
    this.decalage = moins(avant, this.point(u));
  }

  /** Sur la Terre, on se déplace librement, de l'espace jusqu'au ras du sol. */
  get explore(): boolean {
    return this.foyer === 'terre' && this.D < D_GLOBE;
  }

  /** Le geste a-t-il pris le sol (et non le ciel) ? Alors il le garde, même si le doigt sort du globe. */
  private prise = false;
  saisir(u: Univers, x: number, y: number, aspect: number): void {
    this.elan = null;
    this.prise = this.explore && this.lieuVu(u, x, y, aspect) !== null;
  }
  /** Ce qu'on lâche en mouvement continue sur sa lancée, puis ralentit. Vitesses en écrans par seconde. */
  private elan: { sol: boolean; vx: number; vy: number; aspect: number } | null = null;
  lancer(vx: number, vy: number, aspect: number, sol = this.prise): void {
    this.elan = { sol: sol && this.explore, vx, vy, aspect };
  }
  /** Fait glisser le sol sous le regard, sans point d'appui : tout droit, même par-dessus un pôle. */
  private couler(u: Univers, dx: number, dy: number, aspect: number): void {
    const [a, b] = [-dx * aspect, -dy];
    const angle = Math.min(0.5, (Math.hypot(a, b) * TAN * this.D * (this.D > 1e7 ? 0.8 : 1)) / u.systeme.de('terre').rayon);
    if (!(angle > 0)) return;
    const cap = Math.atan2(a, b) - this.azimut;
    const l = this.lieu;
    const la = Math.asin(Math.sin(l.latitude) * Math.cos(angle) + Math.cos(l.latitude) * Math.sin(angle) * Math.cos(cap));
    const lo = l.longitude + Math.atan2(Math.sin(cap) * Math.sin(angle) * Math.cos(l.latitude), Math.cos(angle) - Math.sin(l.latitude) * Math.sin(la));
    this.deplacer(l, this.azimut, { latitude: la, longitude: Math.atan2(Math.sin(lo), Math.cos(lo)) });
  }
  /** Va d'un lieu à un autre. Loin des pôles, le nord reste en haut ; près d'eux, on file tout droit et le nord tourne : rien n'arrête le globe. */
  private deplacer(de: Lieu, azimut: number, vers: Lieu): void {
    const w = lisse(0.87, 1.15, Math.max(Math.abs(de.latitude), Math.abs(vers.latitude)));
    const d = w && arc(de, vers) > 1e-12 ? cap(vers, de) + Math.PI - cap(de, vers) : 0;
    this.azimut = azimut - w * Math.atan2(Math.sin(d), Math.cos(d));
    this.lieu = { latitude: Math.max(-1.5705, Math.min(1.5705, vers.latitude)), longitude: vers.longitude };
  }

  /** Attrape le sol : le lieu sous le doigt suit le doigt. Rend faux si on ne tient rien. */
  trainer(u: Univers, x0: number, y0: number, x1: number, y1: number, aspect: number): boolean {
    if (!this.explore || !this.prise) return false;
    this.route = this.ancre = null;
    const l = this.lieuVu(u, x0, y0, aspect);
    if (!l || !this.lieuVu(u, x1, y1, aspect)) {
      this.couler(u, x1 - x0, y1 - y0, aspect);
      this.placer(0, u);
      return true;
    }
    this.tenir(l, u, x1, y1, aspect, (Math.hypot((x1 - x0) * aspect, y1 - y0) * TAN * this.D * 4) / u.systeme.de('terre').rayon);
    return true;
  }

  /** Déplace le regard pour que ce lieu se retrouve à ce point de l'écran, sans dépasser `max` (rad). */
  private tenir(l: Lieu, u: Univers, x: number, y: number, aspect: number, max: number): void {
    const altitude = this.altitude;
    const depart = { ...this.lieu };
    const azimut = this.azimut;
    for (let n = 0; n < 5; n++) {
      this.placer(0, u);
      this.altitude = altitude;
      const la = this.lieuVu(u, x, y, aspect);
      if (!la || (n && arc(la, l) * u.systeme.de('terre').rayon < 1e-4 * this.D)) break;
      this.deplacer(depart, azimut, tourner(this.lieu, la, l));
    }
    const loin = arc(depart, this.lieu);
    if (loin > max) {
      const k = max / loin;
      const [a, b] = [direction(depart), direction(this.lieu)];
      this.deplacer(depart, azimut, lieuDe([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as V3));
    }
    this.placer(0, u);
    this.altitude = altitude;
  }

  /** Le lieu de la Terre qu'on voit à ce point de l'écran ; rien si c'est le ciel. */
  lieuVu(u: Univers, x: number, y: number, aspect: number): Lieu | null {
    if (this.foyer !== 'terre' || u.terreAbsorbee) return null;
    const c = this.camera;
    const z = unitaire(c);
    const X = unitaire([z[2], 0, -z[0]]);
    const Y: V3 = [z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]];
    const d = unitaire([0, 1, 2].map((i) => X[i] * x * this.tan * aspect + Y[i] * y * this.tan - z[i]) as V3);
    const o = moins(c, this.versImage(u.systeme.position(u.systeme.de('terre'))));
    const [b, cc] = [o[0] * d[0] + o[1] * d[1] + o[2] * d[2], o[0] ** 2 + o[1] ** 2 + o[2] ** 2];
    const [A, B, C] = this.repere;
    let lieu: Lieu | null = null;
    // Le doigt touche le relief, pas une boule lisse : on ajuste la hauteur trouvée.
    for (let n = 0, h = this.altitude || 0; n < 4; n++) {
      const r = (u.systeme.de('terre').rayon + h * this.exageration) * this.echelle;
      const delta = b * b - cc + r * r;
      const t = -b - Math.sqrt(delta);
      if (!(delta >= 0) || t < 0) break;
      const p = [0, 1, 2].map((i) => o[i] + d[i] * t);
      lieu = u.lieuSous([0, 1, 2].map((i) => p[0] * A[i] + p[1] * B[i] + p[2] * C[i]) as V3);
      h = this.hauteur(u, lieu);
    }
    return lieu;
  }

  tourner(dx: number, dy: number, lance = false): void {
    this.ancre = null;
    if (!lance) this.elan = null;
    this.azimut -= dx * 0.006;
    this.penche += dy * 0.005;
  }

  get enRoute(): boolean { return !!this.route; }
  /** S'envoler vers un lieu de la Terre et s'y poser à la distance `D` : loin, on prend de la hauteur en route. */
  voler(l: Lieu, D: number, u: Univers): void {
    this.ancre = this.elan = null;
    if (this.foyer !== 'terre' || this.D > D_GLOBE) {
      this.lieu = { ...l };
      return this.aller('terre', D, u);
    }
    this.voyage = null;
    const loin = arc(this.lieu, l);
    const haut = Math.max(0, Math.log(Math.max(1, loin * u.systeme.de('terre').rayon * 0.8)) - (Math.log(this.D) + Math.log(D)) / 2);
    const duree = 1 + 0.14 * haut + 0.1 * Math.abs(Math.log(this.D / D));
    this.route = { de: { ...this.lieu }, vers: { ...l }, t: 0, duree, penche: this.penche, d0: this.D, d1: Math.max(this.min(u), D), haut };
  }

  /** Le regard accompagne quelqu'un qui bouge : il fait le même chemin que lui, sans se centrer ni changer d'angle. */
  porter(de: Lieu, vers: Lieu): void {
    if (this.route) {
      this.route.vers = { ...vers };
      return;
    }
    if (!this.explore || arc(de, vers) < 1e-13) return;
    this.ancre = null;
    this.deplacer(this.lieu, this.azimut, tourner(this.lieu, de, vers));
  }

  /** Remet le nord en haut, sans à-coup. */
  private redresser(dt: number): void {
    this.azimut = Math.atan2(Math.sin(this.azimut), Math.cos(this.azimut)) * Math.exp(-dt * 3);
  }

  aller(id: string, D: number, u: Univers): void {
    const avant = this.point(u);
    this.ancre = this.elan = this.route = null;
    this.decalage = [0, 0, 0];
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
  /** De tout près, on regarde un peu au-dessus du sol (m). */
  get suivi(): number {
    return 0.85 * Math.min(1, Math.max(0, (60 - this.D) / 50)) * (1 - this.pres);
  }

  /** Le voisinage du sol : 0 dans l'espace, 1 quand le repère est celui du lieu. */
  private get versLeSol(): number {
    return this.foyer === 'terre' ? 1 - lisse(7.95, 8.6, Math.log10(this.D)) : 0;
  }

  /** Le point regardé : le centre de l'astre, puis, en approchant de la Terre, le sol du lieu. */
  private point(u: Univers): V3 {
    const c = u.systeme.position(u.systeme.de(this.foyer)).map((x, i) => x + this.decalage[i]) as V3;
    if (this.foyer !== 'terre') return c;
    const k = (1 - lisse(6.75, 7.35, Math.log10(this.D))) * (u.systeme.de('terre').rayon + (this.altitude || 0) * this.exageration + this.suivi);
    if (k === 0) return c;
    const n = u.verticale(this.lieu);
    return [c[0] + n[0] * k, c[1] + n[1] * k, c[2] + n[2] * k];
  }

  placer(dt: number, u: Univers): void {
    this.cadrer(dt, u);
    const a = this.ancre;
    const e = this.elan;
    if (e && dt) {
      const f = Math.exp(-dt * 3.2);
      if (!e.sol) this.tourner(e.vx * dt * 500, -e.vy * dt * 500, true);
      else if (this.explore) this.couler(u, e.vx * dt, e.vy * dt, e.aspect);
      e.vx *= f;
      e.vy *= f;
      if (Math.hypot(e.vx, e.vy) < 0.004) this.elan = null;
    }
    if (!a || !dt) return;
    a.t -= dt;
    if (a.t <= 0 || !this.explore) this.ancre = null;
    else if (this.D > 3e6) this.tenir(a.l, u, a.x, a.y, a.aspect, 0.2);
  }

  private cadrer(dt: number, u: Univers): void {
    // Un astre avalé par un autre : le regard passe à celui qui reste.
    const absorbe = u.systeme.de(this.foyer).absorbe;
    if (absorbe) {
      this.foyer = absorbe;
      this.D = Math.max(this.D, this.min(u));
    }
    if (this.route) {
      const r = this.route;
      r.t = Math.min(1, r.t + dt / r.duree);
      const k = lisse(0, 1, r.t);
      // Le chemin le plus court sur la boule.
      const [a, b, w] = [direction(r.de), direction(r.vers), arc(r.de, r.vers)];
      // On traverse surtout quand on est en haut.
      const kl = r.haut > 0.5 ? lisse(0.12, 0.88, r.t) : k;
      const [p, q] = w < 1e-6 ? [1 - kl, kl] : [Math.sin((1 - kl) * w) / Math.sin(w), Math.sin(kl * w) / Math.sin(w)];
      this.lieu = lieuDe([0, 1, 2].map((i) => a[i] * p + b[i] * q) as V3);
      this.D = Math.exp(mix(Math.log(r.d0), Math.log(r.d1), k) + r.haut * Math.sin(Math.PI * k));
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
    this.descente += ((this.petit?.pret ? 1 : 0) - this.descente) * (dt ? 1 - Math.exp(-dt * 5) : 1);
    // Celui qu'on regardait de tout près n'est plus là : le regard recule, sans bond.
    this.D = this.foyer === 'terre' && this.D < this.min(u) && dt ? Math.min(this.min(u), this.D * Math.exp(dt * 2.5)) : Math.max(this.D, this.min(u));
    if (norme(this.decalage) < this.D * 1e-4) this.decalage = [0, 0, 0];
    else if (this.D < 1.02 * this.min(u) || (this.foyer === 'terre' && this.D < D_GLOBE)) this.decalage = this.decalage.map((x) => x * Math.exp(-dt * 3)) as V3;
    this.axiome += (this.versAxiome - this.axiome) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.versAxiome - this.axiome) < 0.002) this.axiome = this.versAxiome;
    if (this.foyer === 'terre') {
      const h = mix(this.hauteur(u, this.lieu), this.petit?.y ?? 0, this.pres);
      this.altitude = Number.isNaN(this.altitude) || !dt ? h : this.altitude + (h - this.altitude) * (1 - Math.exp(-dt * (8 + 60 * this.pres)));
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
      const l = u.lieuSous(d);
      const p = this.pres;
      const sol = this.petit?.eau && p ? mix(this.hauteur(u, l), u.altitude(l), Math.min(1, p * 3)) : this.hauteur(u, l);
      const libre = norme(d) - u.systeme.de('terre').rayon - sol * this.exageration - Math.min(this.D * 0.12, 4000) - mix(0.6, Math.min(0.12, this.D * 0.08), p);
      if (libre < 0) this.camera[1] -= libre * this.echelle;
    }
    this.ras = 0;
    if (this.foyer !== 'terre') { this.dedans = 0; this.tan = TAN; return; }
    this.incarner(dt, u);
    const c = u.systeme.position(u.systeme.de('terre'));
    const rs = u.systeme.de('terre').rayon + (this.altitude || 0) * this.exageration;
    this.ras = this.versImage([0, 1, 2].map((i) => c[i] + haut[i] * rs) as V3)[1] / this.echelle;
  }

  /** Du regard libre à l'œil du corps mené, et retour : l'œil glisse de l'un à l'autre, le reste du monde ne s'en aperçoit pas. */
  private incarner(dt: number, u: Univers): void {
    const b = this.corps;
    this.dedans = !b || !this.explore ? 0 : Math.min(1, Math.max(0, this.dedans + (this.tenu ? dt : -dt) / 1.1));
    this.tan = TAN;
    if (!b || !this.dedans) return;
    const w = lisse(0, 1, this.dedans), e = this.echelle;
    const c = u.systeme.position(u.systeme.de('terre')), n = u.verticale(b.lieu), R = u.systeme.de('terre').rayon + b.y;
    const pieds = this.versImage([0, 1, 2].map((i) => c[i] + n[i] * R) as V3);
    const libre = unitaire(this.camera);
    const oeil = [0, 1, 2].map((i) => mix(this.camera[i], pieds[i] + b.oeil[i] * e, w)) as V3;
    const d = unitaire([0, 1, 2].map((i) => mix(-libre[i], b.devant[i], w)) as V3);
    const r = mix(this.D, b.recul, w) * e;
    this.cible = this.depuisImage([0, 1, 2].map((i) => oeil[i] + d[i] * r) as V3);
    this.camera = [-d[0] * r, -d[1] * r, -d[2] * r];
    this.tan = mix(TAN, Math.tan((b.fov / 2) * DEG), w);
  }
  /** La direction que regarde l'œil libre : cap (0 : l'est, puis vers le nord) et hauteur (rad). */
  get regardLibre(): { lacet: number; leve: number } {
    const c = unitaire(this.camera);
    return { lacet: Math.atan2(c[2], -c[0]), leve: Math.asin(-c[1]) };
  }
  /** Le regard libre part de là où l'œil du corps regardait, à la même distance du sol : du ciel, on le voit retomber. */
  sortir(lacet: number): void {
    this.azimut = Math.atan2(-Math.cos(lacet), Math.sin(lacet));
    this.penche = 0.38;
    this.elan = this.ancre = this.route = null;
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

// --- Déplacer un lieu sur la boule ---
const direction = (l: Lieu): V3 => [Math.cos(l.latitude) * Math.cos(l.longitude), Math.cos(l.latitude) * Math.sin(l.longitude), Math.sin(l.latitude)];
const lieuDe = (v: V3): Lieu => ({ latitude: Math.atan2(v[2], Math.hypot(v[0], v[1])), longitude: Math.atan2(v[1], v[0]) });
export const arc = (a: Lieu, b: Lieu): number => {
  const [p, q] = [direction(a), direction(b)];
  return 2 * Math.asin(Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 2));
};
/** Dans quelle direction partir de `a` pour aller à `b` (rad, 0 : nord, vers l'est). */
const cap = (a: Lieu, b: Lieu): number => {
  const d = b.longitude - a.longitude;
  return Math.atan2(Math.sin(d) * Math.cos(b.latitude), Math.cos(a.latitude) * Math.sin(b.latitude) - Math.sin(a.latitude) * Math.cos(b.latitude) * Math.cos(d));
};
/** Fait subir à `l` la rotation qui amène `de` sur `vers`, par le plus court chemin. */
function tourner(l: Lieu, de: Lieu, vers: Lieu): Lieu {
  const [a, b, v] = [direction(de), direction(vers), direction(l)];
  const w: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const x = (p: V3): V3 => [w[1] * p[2] - w[2] * p[1], w[2] * p[0] - w[0] * p[2], w[0] * p[1] - w[1] * p[0]];
  const [e, f] = [x(v), x(x(v))];
  return lieuDe([0, 1, 2].map((i) => v[i] + e[i] + f[i] / (1 + c)) as V3);
}

export const nomDe = (id: string): string => ASTRES.find((a) => a.id === id)?.nom ?? id;
