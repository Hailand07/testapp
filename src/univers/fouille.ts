import { ORDRE, paroi, TERRES, voute, type Lit, type NomTerre } from './sousSol';

/**
 * Un sol que l'on creuse (VISION §7 quater, étape 3). Aucun affichage ici.
 * Le sol est rangé en colonnes de vingt centimètres, chacune faite de lames empilées : une galerie est un vide entre deux lames. Seules les colonnes touchées sont gardées.
 * Rien ne se perd : ce que l'on ôte se retrouve en tas, plus gros parce que remué. Une paroi trop haute s'éboule, une voûte trop large tombe.
 * Repère du chantier : x vers l'est, z vers le sud, y l'altitude (m).
 */
export const C = 0.2, AIRE = C * C;
/** En place, remué (il coule), ou qui vient de céder (il coule, et gonflera en tombant). */
export const EN_PLACE = 0, REMUE = 1, CEDE = 2;
export interface Lame { b: number; h: number; m: number; t: 0 | 1 | 2 }
export interface Colonne { readonly i: number; readonly j: number; readonly x: number; readonly z: number; /** Hauteur du sol avant que l'on y touche. */ readonly H: number; l: Lame[]; touchee: boolean }
export interface Pris { m: NomTerre; /** Volume en place (m³). */ V: number }
export type Evenement = { quoi: 'effrite' | 'voute' | 'paroi'; x: number; y: number; z: number; m: NomTerre };
const T = ORDRE.map((n) => TERRES[n]), hasard = (i: number, j: number, q: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + q * 74.7) * 43758.5453; return s - Math.floor(s); };
const cleDe = (i: number, j: number) => (i + 8192) * 16384 + j + 8192;
export const caseDe = (x: number): number => Math.floor(x / C);
const VOISINS: [number, number, number][] = [[1, 0, C], [-1, 0, C], [0, 1, C], [0, -1, C], [1, 1, C * Math.SQRT2], [-1, 1, C * Math.SQRT2], [1, -1, C * Math.SQRT2], [-1, -1, C * Math.SQRT2]];
const AXES: [number, number][] = [[1, 0], [0, 1], [1, 1], [1, -1]];
/** La terre qui cède prévient : elle s'effrite d'abord (s). */
const PREVIENT = { voute: 2.6, paroi: 0.9 };
/** La terre remuée glisse à cette vitesse (m/s), et tombe à celle-ci. */
const GLISSE = 1.6, TOMBE = 5;
/** Une terre déjà remuée se reprend trois fois plus facilement. */
const REPRISE = 1 / 3;

export class Fouille {
  readonly colonnes = new Map<number, Colonne>();
  /** Colonnes à redessiner, et tout ce qui a changé depuis le début. */
  readonly changees = new Set<number>(); version = 0;
  g = 9.81; /** Ce que l'eau ôte à ce qui tient les grains : 1 sec, 0,5 trempé. */ mou = 1;
  /** Niveau de l'eau sous la terre, et de celle qui est entrée ; `null` : à sec. */
  nappe = -Infinity; eau: number | null = null;
  evenements: Evenement[] = [];
  /** Ce que les étais portent en ce moment. */
  appuis: { x: number; y: number; z: number; F: number }[] = [];
  private actives = new Set<number>(); private aVoir = new Set<number>(); private menaces = new Map<string, number>(); private attente = 0; private soutenues = new Map<number, { x: number; y: number; z: number; F: number }>(); private bas = Infinity;
  constructor(private readonly o: {
    sol(x: number, z: number): number; coupe(x: number, z: number): readonly Lit[];
    /** Un étai touche-t-il la voûte ici ? */ tenu?(x: number, z: number, y: number): boolean;
    /** De la terre tombe d'une voûte : sa masse (kg) et sa chute (m). */ tombe?(x: number, z: number, y: number, kg: number, haut: number): void;
  }) {}

  // --- Lire ---
  col(i: number, j: number): Colonne {
    const k = cleDe(i, j); let c = this.colonnes.get(k); if (c) return c;
    const x = (i + 0.5 + 0.3 * (hasard(i, j, 0) - 0.5)) * C, z = (j + 0.5 + 0.3 * (hasard(i, j, 1) - 0.5)) * C, H = this.o.sol(x, z), l: Lame[] = [];
    // Les couches ondulent un peu : aucune n'est posée à la règle.
    const e = 1 + 0.16 * Math.sin(x * 0.9 + 1.3 * Math.sin(z * 0.5)) + 0.1 * Math.sin(z * 1.7 + x * 0.6) + 0.06 * (hasard(i, j, 2) - 0.5); let h = H;
    for (const { m, jusqua } of this.o.coupe(x, z)) { const b = H - jusqua * e; l.unshift({ b, h, m: ORDRE.indexOf(m), t: EN_PLACE }); h = b; }
    this.colonnes.set(k, (c = { i, j, x, z, H, l, touchee: false }));
    return c;
  }
  en(x: number, z: number): Colonne { return this.col(caseDe(x), caseDe(z)); }
  static lame(c: Colonne, y: number): Lame | null { for (let k = c.l.length - 1; k >= 0; k--) { const a = c.l[k]; if (y >= a.h) return null; if (y >= a.b) return a; } return null; }
  /** Ce qui porte à partir de la hauteur `y` : en descendant dans le vide, ou en remontant si `y` est dans la terre. */
  static plancher(c: Colonne, y: number): number {
    const l = c.l; let k = l.length - 1; while (k >= 0 && l[k].b > y) k--;
    if (k < 0) return -Infinity; let h = l[k].h;
    if (y < h) while (k + 1 < l.length && l[k + 1].b <= h + 1e-6) h = l[++k].h;
    return h;
  }
  static plafond(c: Colonne, y: number): number { for (const a of c.l) if (a.b >= y - 1e-6 && a.h > y) return a.b; return Infinity; }
  touchee(i: number, j: number): boolean { return !!this.colonnes.get(cleDe(i, j))?.touchee; }
  /** Y a-t-il un trou, un tas ou leur bord ici ? Ailleurs, c'est le sol de toujours. */
  ici(x: number, z: number): boolean { const [i, j] = [caseDe(x), caseDe(z)]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (this.touchee(i + a, j + b)) return true; return false; }
  solide(x: number, y: number, z: number): NomTerre | null { const a = Fouille.lame(this.en(x, z), y); return a && ORDRE[a.m]; }
  /** Hauteur de ce qui porte, lissée entre les colonnes tant qu'aucune paroi ne les sépare. */
  sol(x: number, z: number, y = Infinity): number {
    const u = x / C - 0.5, v = z / C - 0.5, [i, j] = [Math.floor(u), Math.floor(v)], [a, b] = [u - i, v - j], h = [Fouille.plancher(this.col(i, j), y), Fouille.plancher(this.col(i + 1, j), y), Fouille.plancher(this.col(i, j + 1), y), Fouille.plancher(this.col(i + 1, j + 1), y)];
    if (Math.max(...h) - Math.min(...h) > 0.34) return Fouille.plancher(this.en(x, z), y);
    return h[0] * (1 - a) * (1 - b) + h[1] * a * (1 - b) + h[2] * (1 - a) * b + h[3] * a * b;
  }
  plafond(x: number, z: number, y: number): number { return Fouille.plafond(this.en(x, z), y); }
  /** Masse de toute la terre rangée au-dessus d'une profondeur donnée (kg) : elle ne change que si l'on en emporte. */
  masse(fond: number): number { let s = 0; for (const c of this.colonnes.values()) for (const a of c.l) s += Math.max(0, a.h - Math.max(a.b, fond)) * AIRE * T[a.m].rho / (a.t === REMUE ? T[a.m].foison : 1); return s; }

  // --- Changer ---
  private marquer(c: Colonne, touche = true): void {
    if (touche) c.touchee = true; const k = cleDe(c.i, c.j); this.changees.add(k); this.actives.add(k); this.version++;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const n = cleDe(c.i + a, c.j + b); this.aVoir.add(n); if (this.colonnes.has(n)) this.actives.add(n); }
  }
  private oter(c: Colonne, b: number, h: number, garde: (a: Lame) => boolean, pris: Map<number, number>): void {
    const l: Lame[] = []; let change = false;
    for (const a of c.l) {
      const [u, v] = [Math.max(a.b, b), Math.min(a.h, h)];
      if (v - u < 1e-9 || garde(a)) { l.push(a); continue; }
      change = true; pris.set(a.m, (pris.get(a.m) ?? 0) + ((v - u) * AIRE) / (a.t === REMUE ? T[a.m].foison : 1));
      if (u - a.b > 1e-3) l.push({ ...a, h: u }); if (a.h - v > 1e-3) l.push({ ...a, b: v });
    }
    if (change) { c.l = l; this.bas = Math.min(this.bas, Fouille.plancher(c, h)); this.marquer(c); }
  }
  private autour(x: number, z: number, r: number, f: (c: Colonne, d: number) => void): void {
    for (let i = caseDe(x - r) - 1; i <= caseDe(x + r) + 1; i++) for (let j = caseDe(z - r) - 1; j <= caseDe(z + r) + 1; j++) { const c = this.col(i, j), d = Math.hypot(c.x - x, c.z - z); if (d < r) f(c, d); }
  }
  /** Un coup au point visé : cette énergie (J) détache autant de terre qu'elle le peut. Rend ce qui est détaché, en volume resté en place. */
  creuser(x: number, y: number, z: number, energie: number, max = 0.6): Pris[] {
    let dure = Infinity; this.autour(x, z, 0.3, (c) => { for (const a of c.l) if (a.h > y - 0.25 && a.b < y + 0.25) dure = Math.min(dure, this.cout(a)); });
    if (dure === Infinity) return [];
    // Le pic écarte ce qui cède ; ce qui est bien plus dur reste.
    const garde = (a: Lame) => this.cout(a) > 3 * dure, depense = (r: number) => { let E = 0; this.autour(x, z, r, (c, d) => { const w = Math.sqrt(r * r - d * d); for (const a of c.l) if (!garde(a)) E += Math.max(0, Math.min(a.h, y + w) - Math.max(a.b, y - w)) * AIRE * this.cout(a); }); return E; };
    let [r0, r1] = [0, max]; if (depense(max) > energie) for (let k = 0; k < 22; k++) { const r = (r0 + r1) / 2; if (depense(r) > energie) r1 = r; else r0 = r; } else r0 = max;
    return this.enlever(x, y, z, r0, garde);
  }
  private cout(a: Lame): number { return T[a.m].e * (a.t ? REPRISE : 1); }
  /** Ôte une boule de terre, sans rien demander à personne. */
  enlever(x: number, y: number, z: number, r: number, garde: (a: Lame) => boolean = () => false): Pris[] {
    const pris = new Map<number, number>(); this.autour(x, z, r, (c, d) => { const w = Math.sqrt(r * r - d * d); this.oter(c, y - w, y + w, garde, pris); });
    return [...pris].map(([m, V]) => ({ m: ORDRE[m], V })).sort((a, b) => b.V - a.V);
  }
  /** Verse ce volume (mesuré en place) sur ce qui porte ici : remué, il prend plus de place, puis s'étale. */
  verser(x: number, z: number, y: number, p: Pris): void {
    const m = ORDRE.indexOf(p.m); let reste = (p.V * T[m].foison) / AIRE; if (reste <= 0) return;
    const poser = (c: Colonne, e: number) => { const f = Fouille.plancher(c, y), q = Math.min(e, Fouille.plafond(c, f + 1e-3) - f); if (q > 1e-6) { this.poser(c, f, q, m, REMUE); reste -= q; } };
    for (let r = 0; r < 12 && reste > 1e-6; r++) { const n = Math.max(1, 8 * r), e = Math.max(0.1, reste / n); for (let k = 0; k < n && reste > 1e-6; k++) { const a = (k / n) * 2 * Math.PI; poser(this.en(x + r * C * Math.cos(a), z + r * C * Math.sin(a)), Math.min(e, reste)); } }
  }
  private poser(c: Colonne, f: number, e: number, m: number, t: 0 | 1 | 2): void {
    const k = c.l.findIndex((a) => Math.abs(a.h - f) < 1e-6), s = c.l[k];
    if (s && s.t === t && s.m === m) s.h += e; else c.l.splice(k + 1, 0, { b: f, h: f + e, m, t });
    this.marquer(c);
  }
  /** Prend de la terre remuée sous la main ; rend sa matière, ou `null` s'il n'y en a pas assez. `V` : volume en place. */
  ramasser(x: number, z: number, y: number, V: number, essai = false): NomTerre | null {
    let r: NomTerre | null = null;
    this.autour(x, z, 0.35, (c) => { if (r) return; const f = Fouille.plancher(c, y), a = c.l.find((q) => Math.abs(q.h - f) < 1e-6); if (!a || !a.t) return; const e = (V * (a.t === REMUE ? T[a.m].foison : 1)) / AIRE; if (a.h - a.b < e) return; r = ORDRE[a.m]; if (!essai) { a.h -= e; if (a.h - a.b < 1e-3) c.l.splice(c.l.indexOf(a), 1); this.marquer(c); } });
    return r;
  }

  /** Ce qu'il y a de terre remuée autour d'ici (kg). */
  reserve(x: number, z: number, r: number, bon: (m: NomTerre) => boolean): number { let s = 0; for (const c of this.colonnes.values()) { const a = c.l[c.l.length - 1]; if (c.touchee && a?.t === REMUE && bon(ORDRE[a.m]) && Math.hypot(c.x - x, c.z - z) < r) s += ((a.h - a.b) * AIRE * T[a.m].rho) / T[a.m].foison; } return s; }
  /** Prend jusqu'à `kg` de terre remuée autour d'ici, du dessus des tas. Rend ce qu'on a pris (kg). */
  puiser(x: number, z: number, r: number, kg: number, bon: (m: NomTerre) => boolean, essai = false): number {
    let pris = 0; for (const c of this.colonnes.values()) {
      if (pris >= kg - 1e-6) break; if (!c.touchee || Math.hypot(c.x - x, c.z - z) > r) continue; const a = c.l[c.l.length - 1]; if (!a || a.t !== REMUE || !bon(ORDRE[a.m]) || a.h - a.b < 0.02) continue; const d = (AIRE * T[a.m].rho) / T[a.m].foison, e = Math.min(a.h - a.b, 0.12, (kg - pris) / d); pris += e * d; if (essai) return pris;
      a.h -= e; if (a.h - a.b < 1e-3) c.l.pop(); this.marquer(c);
    }
    return pris;
  }

  // --- Le temps ---
  avancer(dt: number): void {
    dt = Math.min(dt, 0.1);
    if (this.actives.size) this.couler(dt);
    if ((this.attente -= dt) <= 0) { this.attente = 0.2; this.tenir(0.2); }
    // L'eau du sol entre par le fond, lentement, jusqu'à son niveau.
    if (this.bas < this.nappe) this.eau = Math.min(this.nappe, Math.max(this.eau ?? this.bas, this.bas) + 0.012 * dt); else this.eau = null;
  }
  get calme(): boolean { return !this.actives.size && !this.menaces.size; }
  /** La terre remuée glisse vers plus bas tant que sa pente est trop forte ; sans rien dessous, elle tombe. */
  private couler(dt: number): void {
    const l = [...this.actives]; this.actives.clear();
    for (const k of l) {
      const c = this.colonnes.get(k)!; let bouge = false;
      for (let q = 0; q < c.l.length; q++) {
        const a = c.l[q], sous = q ? c.l[q - 1].h : -Infinity;
        if (a.t && a.b - sous > 1e-3 && a.b > -1e8) {
          const e = Math.min(a.h - a.b, TOMBE * dt), haut = a.b - sous, { m } = a, f = a.t === CEDE ? T[m].foison : 1, place = Math.min(e * f, haut); a.b += place / f; bouge = true;
          if (a.h - a.b < 1e-3) c.l.splice(q, 1);
          this.poser(c, sous, place, m, REMUE); if (haut > 0.5) this.o.tombe?.(c.x, c.z, sous, (place / f) * AIRE * T[m].rho / (f === 1 ? T[m].foison : 1), haut);
          break;
        }
        const libre = q + 1 >= c.l.length || c.l[q + 1].b > a.h + 1e-3; if (!libre || !a.t) continue;
        let [mieux, n, D]: [number, Colonne | null, number] = [0, null, C];
        for (const [i, j, d] of VOISINS) {
          const o = this.col(c.i + i, c.j + j); if (Fouille.lame(o, a.h - 1e-3)) continue;
          const p = (a.h - Fouille.plancher(o, a.h - 1e-3)) / d; if (p > mieux) [mieux, n, D] = [p, o, d];
        }
        const talus = Math.tan(T[a.m].phi); if (!n || mieux <= talus + 0.03) continue;
        const fond = Fouille.plancher(n, a.h - 1e-3), f = a.t === CEDE ? T[a.m].foison : 1, trop = (mieux - talus) * D, e = Math.min(a.h - a.b, trop / (1 + f), Math.max(0.02, trop * GLISSE * dt * 3), (Fouille.plafond(n, fond + 1e-3) - fond) / f);
        if (e < 1e-4) continue;
        a.h -= e; const { m } = a; if (a.h - a.b < 1e-3) c.l.splice(q, 1);
        this.poser(n, fond, e * f, m, REMUE); this.marquer(c); bouge = true; break;
      }
      if (bouge) this.marquer(c);
    }
  }
  private mouille(y: number): number { return this.mou * (this.eau !== null && y < this.eau ? 0.6 : 1); }
  /** Ce qui ne tient plus : d'abord il s'effrite, puis il cède. */
  private tenir(dt: number): void {
    const l = new Set([...this.aVoir, ...this.soutenues.keys()]); this.aVoir.clear(); const vus = new Set<string>();
    for (const k of this.menaces.keys()) l.add(+k.split('/')[0]);
    const menace = (cle: string, quoi: 'voute' | 'paroi', c: Colonne, y: number, m: number): boolean => {
      vus.add(cle); const t = this.menaces.get(cle);
      if (t === undefined) { this.evenements.push({ quoi: 'effrite', x: c.x, y, z: c.z, m: ORDRE[m] }); this.menaces.set(cle, PREVIENT[quoi] * (0.75 + 0.5 * hasard(c.i, c.j, 5))); return false; }
      if (t > dt) { this.menaces.set(cle, t - dt); return false; }
      this.menaces.delete(cle); this.evenements.push({ quoi, x: c.x, y, z: c.z, m: ORDRE[m] }); return true;
    };
    for (const k of l) {
      const i = Math.floor(k / 16384) - 8192, j = (k % 16384) - 8192, c = this.col(i, j); this.soutenues.delete(k);
      for (let q = 1; q < c.l.length; q++) {
        const a = c.l[q], sous = c.l[q - 1].h; if (a.t || a.b - sous < 0.05) continue;
        let haut = a.h; for (let r = q + 1; r < c.l.length && c.l[r].b <= haut + 1e-3; r++) haut = c.l[r].h;
        // La voûte porte si ce qui est à l'aplomb, ou juste au-dessus, est assez solide pour sa largeur.
        const max = voute(T[a.m], this.g, this.mouille(a.b)), y = Math.max(a.b - 0.5, sous + 0.06), etai = !!this.o.tenu?.(c.x, c.z, a.b), s = this.portee(c, y, max, !etai); if (s <= max) continue;
        const e = Math.min(haut - a.b, 0.3 + 0.5 * Math.min(s - max, 4));
        if (etai) { this.soutenues.set(k, { x: c.x, y: a.b, z: c.z, F: e * AIRE * T[a.m].rho * this.g * Math.max(1, Math.min(max, this.portee(c, y, 0)) / C) }); continue; }
        if (menace(`${k}/v`, 'voute', c, a.b, a.m)) { this.ceder(c, a.b, a.b + e); break; }
      }
      const h = c.l[c.l.length - 1]?.h ?? 0;
      for (const [a, b] of VOISINS.slice(0, 4)) {
        const n = this.col(i + a, j + b); if (Fouille.lame(n, h - 1e-3)) continue;
        const fond = Fouille.plancher(n, h - 1e-3); if (h - fond < 0.4) continue;
        const f = c.l.find((x) => !x.t && x.h > fond + 0.02 && h - Math.max(x.b, fond) > paroi(T[x.m], this.g, this.mouille(Math.max(x.b, fond)))); if (!f) continue;
        const y = Math.max(f.b, fond); if (!menace(`${k}/p${a}${b}`, 'paroi', c, (y + h) / 2, f.m)) continue;
        // Le coin qui glisse : sa pente est plus raide que celle du talus qu'il laissera.
        const pente = C * Math.tan(Math.PI / 4 + T[f.m].phi / 2);
        for (let r = 0; r < 60; r++) { const o = this.col(i - a * r, j - b * r), bas = y + (r + 0.5) * pente; if (bas >= o.l[o.l.length - 1].h || !Fouille.lame(o, bas)) break; this.ceder(o, bas, Infinity); }
      }
    }
    for (const k of this.menaces.keys()) if (!vus.has(k)) this.menaces.delete(k);
    this.appuis = [...this.soutenues.values()];
  }
  /** Sous un étai, la terre pèse : `appuis` dit combien. Largeur de vide autour d'une colonne, à cette hauteur : la plus courte des quatre directions. D'un seul côté, c'est un surplomb : il porte bien moins loin. */
  private portee(c: Colonne, y: number, max: number, etais = true): number {
    const N = Math.min(90, Math.ceil((max * 1.2) / C) + 6); let r = Infinity;
    for (const [a, b] of AXES) {
      const pas = Math.hypot(a, b) * C, va = (s: number): number => { for (let k = 1; k <= N; k++) { const o = this.col(c.i + s * a * k, c.j + s * b * k); if (Fouille.lame(o, y) || (etais && this.o.tenu?.(o.x, o.z, Fouille.plafond(o, y)))) return k; } return Infinity; };
      const [u, v] = [va(1), va(-1)], court = Math.min(u, v), s = u < Infinity && v < Infinity ? (u + v - 1) * pas : court < Infinity ? 4 * court * pas : Infinity;
      if (s < r) r = s; if (r <= max) break;
    }
    return r;
  }
  private ceder(c: Colonne, b: number, h: number): void {
    const l: Lame[] = [];
    for (const a of c.l) {
      const [u, v] = [Math.max(a.b, b), Math.min(a.h, h)]; if (v - u < 1e-3 || a.t) { l.push(a); continue; }
      if (u - a.b > 1e-3) l.push({ ...a, h: u }); l.push({ b: u - a.b > 1e-3 ? u : a.b, h: a.h - v > 1e-3 ? v : a.h, m: a.m, t: CEDE }); if (a.h - v > 1e-3) l.push({ ...a, b: v });
    }
    c.l = l; this.marquer(c);
  }
}
