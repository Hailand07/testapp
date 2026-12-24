import * as THREE from 'three';
import { avis, Batisse, pression, type Avis, type Charge, type Corps, type Mode, type Terrain } from '../marcheur/charge';
import { boite, copie, surMur, VRAC, type Maison, type P2, type Vrac } from '../marcheur/maison';
import { assise } from '../marcheur/assise';
import type { Heurt } from '../marcheur/prise';
import { MATIERES, type Sac, type Sorte } from '../marcheur/sac';
import { Feuille, type Presse } from '../style/feuille';
import { dresserMaison, tomber } from '../style/mur';
import type { P3 } from '../style/pliage';
import type { Lit } from './sousSol';
import { BATI, BATIS } from './trou';

/**
 * Les bâtiments dans le monde : leur plan en traits sur le terrain, leurs pièces posées une à une, le sol qui les porte, le vent qui les pousse, leur chute (VISION §7 ter, étape 5).
 * Tant que le chantier n'est pas fini, un échafaudage tient tout ; la dernière pièce posée, elle ne tient plus que par elle-même.
 */
const LOIN = 260, PRES = 40, FROLE = -0.03;
/** Au-delà de cette dénivelée, le soubassement serait plus haut qu'un homme (m). */
const DENIVELE = 1.7;
type Lieu = { x: number; y: number; z: number; cap: number };
type Etape = ReturnType<Batisse['etapes']>[number];
export interface Edifice extends Lieu {
  plan: Maison; b: Batisse; f: Feuille | null; mobile: Feuille | null; vue: number; R: number;
  /** Ce qui reste à poser, et ce qui est déjà apporté (kg). */ reste: Etape[]; stock: Partial<Record<Vrac, number>>; fini: boolean;
  /** Le plan en traits, tant que le chantier dure. */ trace: THREE.LineSegments | null; nait: number; casse: Map<Corps, number>; touches: Set<Corps>; dit: boolean; age: number;
}
export interface Sol { fond(x: number, z: number): number; coupe(x: number, z: number): Lit[]; nappe(x: number, z: number): number }

export class Edifices {
  readonly la: Edifice[] = [];
  fantome: (Lieu & { plan: Maison; f: THREE.LineSegments | null; avis: Avis | null; recule: number; vu: string; denivele: number }) | null = null;
  private hauteurs = new Map<string, number>(); /** Ce que la pluie laisse de colle à la terre. */ mou = 1; private mouLu = 1;
  constructor(private ou: THREE.Object3D, private presse: Presse, private s: Sol, private arrive: (quoi: Mode | 'bloc', ou: P3, e: Edifice) => void, private blesse: (x: number, z: number, y: number, kg: number, haut: number) => void) {}

  // --- Du plan au monde ---
  private monde(o: Lieu, x: number, z: number): P2 { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)]; return [o.x + x * c + z * s, o.z - x * s + z * c]; }
  private dedans(o: Lieu, x: number, z: number): P2 { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)], [a, b] = [x - o.x, z - o.z]; return [a * c - b * s, a * s + b * c]; }
  private sol(x: number, z: number): number {
    const P = 0.25, [i, j] = [Math.floor(x / P), Math.floor(z / P)], [u, v] = [x / P - i, z / P - j], H = (a: number, b: number) => { const c = `${a},${b}`; let h = this.hauteurs.get(c); if (h === undefined) { h = this.s.fond(a * P, b * P); if (this.hauteurs.size > 30000) this.hauteurs.clear(); this.hauteurs.set(c, h); } return h; };
    return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
  }
  private terrain(o: Lieu, g: number): Terrain { const lits = this.s.coupe(o.x, o.z), eau = this.s.nappe(o.x, o.z); return { sol: (x, z) => this.sol(...this.monde(o, x, z)) - o.y, assise: (_x, _z, B, D, q) => assise(lits, eau, B, D, q, g, this.mou) }; }
  /** Le plancher du bas affleure le point le plus haut : ailleurs, un soubassement rattrape la pente. */
  private niveau(d: Maison, o: Lieu): { y: number; denivele: number } {
    const b = boite(d); let [bas, haut] = [Infinity, -Infinity]; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const h = this.sol(...this.monde(o, b.x0 - 0.2 + ((b.x1 - b.x0 + 0.4) * i) / 8, b.z0 - 0.2 + ((b.z1 - b.z0 + 0.4) * j) / 8)); bas = Math.min(bas, h); haut = Math.max(haut, h); }
    return { y: haut + 0.03, denivele: haut - bas };
  }

  // --- Le plan en traits ---
  montrer(plan: Maison): void { this.cacher(); const b = boite(plan); this.fantome = { plan, x: 0, y: 0, z: 0, cap: 0, f: null, avis: null, vu: '', denivele: 0, recule: Math.max(b.z1, -b.z0) + 2.2 }; }
  cacher(): void { this.effacer(); this.fantome = null; }
  private effacer(): void { const f = this.fantome?.f; if (f) { this.ou.remove(f); f.geometry.dispose(); } }
  private readonly encre = new THREE.LineBasicMaterial({ color: 0xf6f1e6, transparent: true, opacity: 0.85, depthWrite: false });
  viser(x: number, z: number, cap: number, bouge: boolean, g: number): void {
    const o = this.fantome; if (!o) return; const [c, s] = [Math.cos(cap), Math.sin(cap)], pas = (v: number, p: number) => Math.round(v / p) * p; o.x = pas(x + c * o.recule, 0.1); o.z = pas(z - s * o.recule, 0.1); o.cap = pas(cap - Math.PI / 2, 0.02);
    const cle = `${o.x.toFixed(1)},${o.z.toFixed(1)},${o.cap.toFixed(2)}`;
    if (cle !== o.vu) {
      o.vu = cle; o.avis = null; const n = this.niveau(o.plan, o); o.y = n.y; o.denivele = n.denivele;
      // Les arêtes des murs, des baies et du toit ; au sol, le trait descend jusqu'au terrain.
      const b = new Batisse(o.plan, this.terrain(o, g), g), L: number[] = [], t = (p: P3, q: P3) => { L.push(...p, ...q); };
      for (const m of o.plan.murs) { const y = m.n * o.plan.H, H = o.plan.H, l = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), k = [(-(m.b[1] - m.a[1]) / l) * m.e * 0.5, ((m.b[0] - m.a[0]) / l) * m.e * 0.5]; for (const q of [-1, 1]) { const P = (e: P2, h: number): P3 => [e[0] + k[0] * q, h, e[1] + k[1] * q]; for (const h of [y, y + H]) t(P(m.a, h), P(m.b, h)); for (const e of [m.a, m.b]) t(P(e, m.n ? y : Math.min(0, b.t.sol(e[0], e[1]))), P(e, y + H)); } }
      for (const w of o.plan.baies) { const m = o.plan.murs.find((q) => q.n === w.n && surMur(q, w.x, w.z).d < 0.12); if (!m) continue; const l = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), u = [(m.b[0] - m.a[0]) / l / 2, (m.b[1] - m.a[1]) / l / 2], y = w.n * o.plan.H, y0 = y + (w.quoi === 'porte' ? 0 : 1), P = (q: number, h: number): P3 => [w.x + u[0] * q, h, w.z + u[1] * q]; t(P(-1, y0), P(-1, y + 2)); t(P(1, y0), P(1, y + 2)); t(P(-1, y + 2), P(1, y + 2)); if (w.quoi !== 'porte') t(P(-1, y0), P(1, y0)); }
      for (const p of b.poutres) if (p.quoi === 'chevron') { const h = (p.L / 2) * 0.781, m: P3 = [(p.a[0] + p.b[0]) / 2, p.a[1] + h, (p.a[2] + p.b[2]) / 2]; t(p.a, m); t(m, p.b); } else if (p.id % 2 === 0) t(p.a, p.b);
      if (!o.f) { o.f = new THREE.LineSegments(new THREE.BufferGeometry(), this.encre); o.f.frustumCulled = false; o.f.renderOrder = 4; this.ou.add(o.f); }
      o.f.geometry.dispose(); o.f.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
    } else if (!bouge && !o.avis) o.avis = avis(new Batisse(o.plan, this.terrain(o, g), g));
    o.f!.position.set(o.x, o.y, o.z); o.f!.rotation.y = o.cap;
  }
  /** Pourquoi on ne peut pas bâtir ici ; `null` : on peut. `pris` : ce qui occupe déjà la place. */
  refus(pris: { x: number; z: number; r: number }[], eau: (x: number, z: number) => boolean): string | null {
    const o = this.fantome; if (!o) return null; const b = boite(o.plan); if (o.denivele > DENIVELE) return 'La pente est trop forte ici.';
    const dans = (x: number, z: number, r: number) => { const [a, c] = this.dedans(o, x, z); return a > b.x0 - r && a < b.x1 + r && c > b.z0 - r && c < b.z1 + r; };
    if (pris.some((q) => dans(q.x, q.z, q.r + 0.3))) return 'Quelque chose prend la place.';
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) { const [x, z] = this.monde(o, b.x0 + ((b.x1 - b.x0) * i) / 6, b.z0 + ((b.z1 - b.z0) * j) / 6); if (eau(x, z)) return 'Pas dans l’eau.'; if (this.la.some((e) => this.sur(e, x, z, 0.4) && !this.ruine(e))) return 'Il y a déjà un bâtiment ici.'; }
    return null;
  }
  private sur(e: Edifice, x: number, z: number, r: number): boolean { const [a, c] = this.dedans(e, x, z), b = boite(e.plan); return a > b.x0 - r && a < b.x1 + r && c > b.z0 - r && c < b.z1 + r; }
  private ruine(e: Edifice): boolean { return e.fini && !e.b.la.pan.some((v) => v); }
  poser(tout: boolean, g: number): Edifice | null {
    const o = this.fantome; if (!o) return null; const lieu = { x: o.x, y: o.y, z: o.z, cap: o.cap }, plan = copie(o.plan), b = new Batisse(plan, this.terrain(lieu, g), g, tout), q = boite(plan);
    this.la.splice(0, this.la.length, ...this.la.filter((e) => { const garde = !this.ruine(e) || !this.sur(e, lieu.x, lieu.z, 3); if (!garde) this.oter(e); return garde; }));
    const e: Edifice = { ...lieu, plan, b, f: null, mobile: null, vue: -1, R: Math.hypot(Math.max(q.x1, -q.x0), Math.max(q.z1, -q.z0)) + 1, reste: tout ? [] : b.etapes(), stock: {}, fini: tout, trace: tout ? null : o.f, nait: tout ? 0.02 : 1, casse: new Map(), touches: new Set(), dit: false, age: 0 };
    if (!tout) o.f = null; this.la.push(e); this.cacher(); return e;
  }

  // --- Le chantier ---
  /** Ce qui manque encore, en kilos. */
  manque(e: Edifice): Partial<Record<Vrac, number>> { const r: Partial<Record<Vrac, number>> = {}; for (const s of e.reste) for (const [v, k] of Object.entries(s.kg) as [Vrac, number][]) r[v] = (r[v] ?? 0) + k; for (const v of Object.keys(r) as Vrac[]) if ((r[v]! -= e.stock[v] ?? 0) < 0.5) delete r[v]; return r; }
  /** De quoi la prochaine pièce est faite : ce que ses mains tiennent. */
  suivante(e: Edifice): Vrac | null { const s = e.reste[0]; return s ? (Object.keys(s.kg)[0] as Vrac) : null; }
  /** Prend dans ces sacs, jusqu'à `max` kilos, ce que le chantier attend le plus tôt. `tas` : la terre et les pierres remuées à côté. Rend ce qu'il a pris. */
  apporter(e: Edifice, sacs: Sac[], max: number, tas: (v: Vrac, kg: number) => number, essai = false): number {
    const besoin: Partial<Record<Vrac, number>> = {}, stock = { ...e.stock }; let reste = max;
    // Les pièces dans l'ordre : on n'apporte que ce qui sert bientôt.
    for (const s of e.reste) { for (const [v, k] of Object.entries(s.kg) as [Vrac, number][]) { const deja = Math.min(k, stock[v] ?? 0); stock[v] = (stock[v] ?? 0) - deja; const q = Math.min(reste, k - deja); if (q > 0) { besoin[v] = (besoin[v] ?? 0) + q; reste -= q; } } if (reste <= 0) break; }
    let pris = 0;
    for (const [v, k] of Object.entries(besoin) as [Vrac, number][]) {
      let r = k; for (const sac of sacs) for (const s of VRAC[v]) { const n = Math.min(sac.nombre(s), Math.ceil(r / MATIERES[s].masse - 1e-6)); if (n <= 0 || r <= 0) continue; if (essai) return 1; sac.changer({ [s]: n }, {}); r -= n * MATIERES[s].masse; }
      if (r > 0 && (v === 'terre' || v === 'pierre')) { const q = tas(v, r); if (essai && q > 0) return 1; r -= q; }
      if (!essai) { e.stock[v] = (e.stock[v] ?? 0) + k - r; pris += k - r; }
    }
    return pris;
  }
  /** Pose tout ce que le stock permet, dans l'ordre. */
  monter(e: Edifice): number {
    let n = 0; const { la } = e.b;
    while (e.reste.length) { const s = e.reste[0]; if ((Object.entries(s.kg) as [Vrac, number][]).some(([v, k]) => (e.stock[v] ?? 0) < k - 0.5)) break; for (const [v, k] of Object.entries(s.kg) as [Vrac, number][]) e.stock[v] = Math.max(0, (e.stock[v] ?? 0) - k); la[s.quoi][s.id] = 1; e.reste.shift(); n++; }
    if (n) e.b.version++; if (!e.reste.length && !e.fini) { e.fini = true; e.age = 0; } return n;
  }
  /** Le Marcheur la finit d'un geste. */
  achever(e: Edifice): void { for (const s of e.reste) e.b.la[s.quoi][s.id] = 1; e.reste = []; e.fini = true; e.age = 0; e.b.version++; }
  aFinir(x: number, z: number): Edifice | null { return this.la.find((e) => !e.fini && this.sur(e, x, z, 2.6)) ?? null; }

  // --- Ce qui porte, arrête, abrite ---
  dessus(x: number, z: number, y: number): number | null {
    let r: number | null = null; for (const e of this.la) { if (Math.abs(e.x - x) + Math.abs(e.z - z) > 1.5 * e.R + 3) continue; const [a, b] = this.dedans(e, x, z), h = e.b.dessus(a, b, y - e.y), t = e.b.gravats(a, b), v = Math.max(h ?? -Infinity, t !== null && t <= y - e.y ? t : -Infinity); if (v > -1e8 && (r === null || v + e.y > r)) r = v + e.y; } return r;
  }
  heurts(bas: number, haut: number, x: number, z: number): Heurt[] {
    const r: Heurt[] = [];
    for (const e of this.la) {
      if (Math.abs(e.x - x) + Math.abs(e.z - z) > 1.5 * e.R + 3) continue; const [a, b] = this.dedans(e, x, z), [y0, y1] = [bas - e.y, haut - e.y];
      e.plan.murs.forEach((m, i) => {
        if (surMur(m, a, b).d > 2.2 || (m.n + 1) * e.plan.H < y0 || m.n * e.plan.H > y1) return; const u = e.b.pansDe(i), pas = m.e / 2; let [s0, s1] = [NaN, NaN];
        const fin = () => { if (Number.isNaN(s0)) return; const L = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), [p, q] = s1 - s0 > 2 * pas ? [s0 + pas, s1 - pas] : [(s0 + s1) / 2, (s0 + s1) / 2], P = (s: number) => this.monde(e, m.a[0] + ((m.b[0] - m.a[0]) * s) / L, m.a[1] + ((m.b[1] - m.a[1]) * s) / L), [X, Y] = [P(p), P(q)]; r.push({ x: X[0], z: X[1], X: Y[0], Z: Y[1], r: pas + FROLE }); s0 = NaN; };
        for (const c of u) { const la = c.some((k) => { const o = e.b.pans[k]; return e.b.la.pan[k] && o.y1 - e.b.baisse[k] > y0 && o.y0 - e.b.baisse[k] < y1; }), o = e.b.pans[c[0]]; if (la && !Number.isNaN(s0) && Math.abs(o.s0 - s1) < 0.02) s1 = o.s1; else { fin(); if (la) [s0, s1] = [o.s0, o.s1]; } } fin();
      });
      for (const [gx, gz, h] of e.b.monceaux) if (h > y0 + 0.1 && Math.hypot(gx - a, gz - b) < 1.6) { const [X, Z] = this.monde(e, gx, gz); r.push({ x: X, z: Z, X, Z, r: 0.2 }); }
    }
    return r;
  }
  /** Du mur ou un plancher en ce point ? */
  touche(x: number, y: number, z: number, marge = 0): boolean {
    for (const e of this.la) { if (Math.abs(e.x - x) + Math.abs(e.z - z) > 1.5 * e.R + 2 || y < e.y - 0.5 || y > e.y + 14) continue; const [a, b] = this.dedans(e, x, z); if (e.b.plein(a, y - e.y, b, marge)) return true; } return false;
  }
  /** Combien un bâtiment l'abrite (0 à 1) : un toit au-dessus, des murs autour. */
  abri(x: number, y: number, z: number): number {
    let r = 0; for (const e of this.la) { if (!this.sur(e, x, z, 0)) continue; const [a, b] = this.dedans(e, x, z), Y = y - e.y; if (!e.b.sousToit(a, b, Y)) continue; let n = 0; for (let k = 0; k < 8; k++) { const [c, s] = [Math.cos((k * Math.PI) / 4 + 0.2), Math.sin((k * Math.PI) / 4 + 0.2)]; for (let d = 0.3; d < 8; d += 0.22) if (e.b.plein(a + c * d, Y - 0.3, b + s * d, 0.06)) { n++; break; } } r = Math.max(r, 0.35 + 0.65 * Math.min(1, n / 7)); } return r;
  }
  /** Un coup dans un mur : rend sa matière s'il l'a touché. */
  frapper(x: number, y: number, z: number, energie: number): Vrac | null { for (const e of this.la) if (this.sur(e, x, z, 0.6)) { const [a, b] = this.dedans(e, x, z), p = e.b.frapper(a, y - e.y, b, energie); if (p) return p.m; } return null; }
  /** Le souffle d'une explosion pousse chaque pan de tout son long. `recu` : ce qui arrive en ce point (J/m²). */
  souffler(recu: (x: number, y: number, z: number) => number): void {
    for (const e of this.la) for (const p of e.b.pans) {
      const [x, z] = this.monde(e, p.x, p.z), y = (p.y0 + p.y1) / 2, q = 6 * recu(x, y + e.y, z) * (p.s1 - p.s0) * (p.y1 - p.y0);
      if (q > 500) e.b.frapper(p.x, y, p.z, q);
    }
  }
  /** Un gravat ou un bois tombé à ses pieds. */
  debris(x: number, z: number): { e: Edifice; c: Corps; sorte: Sorte } | null {
    let [r, w]: [ReturnType<Edifices['debris']>, number] = [null, 1]; for (const e of this.la) { if (!e.b.corps.length || !this.sur(e, x, z, 5)) continue; const [a, b] = this.dedans(e, x, z); for (const c of e.b.corps) { if (!c.pose) continue; let d = Math.hypot(c.p[0] - a, c.p[2] - b); if (c.quoi === 'poutre') d -= Math.min(1.2, e.b.poutres[c.id].L / 3); if (d < w) { w = d; r = { e, c, sorte: c.quoi === 'pan' ? VRAC[e.b.pans[c.id].m][0] : c.quoi === 'poutre' ? (c.masse > e.b.poutres[c.id].bois + e.b.poutres[c.id].planche ? 'terre' : c.masse > e.b.poutres[c.id].bois ? 'planche' : 'buche') : 'buche' }; } } } return r;
  }
  prendre(q: { e: Edifice; c: Corps; sorte: Sorte }): void { q.c.masse -= MATIERES[q.sorte].masse; if (q.c.masse < 2) { q.e.b.ramasser(q.c); q.e.casse.delete(q.c); } }

  // --- Le temps ---
  relire(): void { this.hauteurs.clear(); if (this.fantome) this.fantome.vu = ''; for (const e of this.la) e.b.relire(); }
  /** Le relief a changé : une maison intacte se remet à son niveau. */
  reposer(g: number): void {
    this.relire(); for (const e of this.la) if (!e.b.tombe && !e.b.pieds.some((p) => e.b.enfonce[p.id] > 0)) { const n = this.niveau(e.plan, e), ancien = e.b; e.y = n.y; e.b = new Batisse(e.plan, this.terrain(e, g), g, e.fini); if (!e.fini) { for (const k of ['pan', 'poutre', 'linteau', 'pied', 'marche'] as const) if (e.b.la[k].length === ancien.la[k].length) e.b.la[k].set(ancien.la[k]); } e.vue = -1; e.age = 0; }
  }
  /** `vent` : au sol, vers l'est et le sud (m/s) ; `rho` : l'air (kg/m³) ; `poids` : ce qui appuie, dans le monde (N). */
  avancer(dt: number, x: number, y: number, z: number, vent: P2, rho: number, g: number, poids: Charge[]): void {
    if (Math.abs(this.mou - this.mouLu) > 0.05) { this.mouLu = this.mou; for (const e of this.la) e.b.relire(); }
    for (const e of this.la) {
      const loin = Math.hypot(e.x - x, e.z - z), vu = loin < LOIN; e.age += dt; e.b.g = g; if (e.f) e.f.groupe.visible = vu; if (e.mobile) e.mobile.groupe.visible = vu;
      if (e.nait < 1) { e.nait = Math.min(1, e.nait + dt / 1.1); if (e.f) { e.f.entier = e.nait * e.nait * (3 - 2 * e.nait); e.vue = -1; } }
      // On attend que le terrain soit là, et l'on ne calcule que ce qui est près.
      else if (e.fini && e.age > 1 && loin < PRES + e.R) {
        const [c, s] = [Math.cos(e.cap), Math.sin(e.cap)], V = Math.hypot(...vent), sens: P2 = V > 0.01 ? [(vent[0] * c - vent[1] * s) / V, (vent[0] * s + vent[1] * c) / V] : [1, 0];
        e.b.avancer(Math.min(dt, 0.05), pression(V, rho), sens, poids.flatMap((q) => { const [a, b] = this.dedans(e, q.x, q.z); return this.sur(e, q.x, q.z, 0) && q.y > e.y + 1 ? [{ x: a, y: q.y - e.y, z: b, F: q.F }] : []; }));
        for (const q of e.b.evenements.splice(0)) { const [X, Z] = this.monde(e, q.p[0], q.p[2]); this.arrive(q.quoi, [X, e.y + q.p[1], Z], e); }
        // Ce qui tombe sur quelqu'un.
        if (loin < e.R + 4) { const [a, b] = this.dedans(e, x, z); for (const k of e.b.corps) if (!k.pose && !e.touches.has(k) && Math.hypot(k.v[0], k.v[1], k.v[2]) > 2 && Math.hypot(k.p[0] - a, k.p[2] - b) < 0.55 && k.p[1] + e.y > y && k.p[1] + e.y < y + 2) { e.touches.add(k); this.blesse(x, z, y, k.masse, Math.max(0.3, (k.v[1] ** 2 / 2) / Math.max(0.1, g))); } }
      }
      if (e.fini) this.effacerPlan(e); else if (e.trace) { e.trace.visible = vu; e.trace.position.set(e.x, e.y, e.z); }
      if (vu) this.dessiner(e, dt);
    }
  }
  private effacerPlan(e: Edifice): void { const t = e.trace; if (t) { this.ou.remove(t); t.geometry.dispose(); e.trace = null; } }
  private oter(e: Edifice): void { this.effacerPlan(e); for (const f of [e.f, e.mobile]) if (f) this.jeter(f); }
  private jeter(f: Feuille): void { this.ou.remove(f.groupe); f.groupe.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
  private place(e: Edifice, f: Feuille): void { f.groupe.position.set(e.x, e.y, e.z); f.groupe.rotation.y = e.cap; f.bas.value = this.sol(e.x, e.z); }
  private dessiner(e: Edifice, dt: number): void {
    if (e.vue !== e.b.version) {
      e.vue = e.b.version; const p = dresserMaison(e.b); if (e.f) this.jeter(e.f); e.f = new Feuille(p, null, { ou: this.ou, presse: this.presse }); e.f.entier = e.nait * e.nait * (3 - 2 * e.nait); if (e.nait < 1) e.f.maj(p, 0, 0); this.place(e, e.f);
    }
    let bouge = false; for (const c of e.b.corps) { const k = e.casse.get(c) ?? 0; if (!c.pose || k < 1) bouge = true; if (c.pose && k < 1) e.casse.set(c, Math.min(1, k + dt * 5)); else if (!e.casse.has(c)) e.casse.set(c, 0); }
    const n = e.b.corps.length; if (!bouge && (e.mobile ? this.nombres.get(e) === n : !n)) return;
    const p = tomber(e.b, (c) => e.casse.get(c) ?? 0); if (e.mobile && this.nombres.get(e) === n) e.mobile.maj(p, 0, 0); else { if (e.mobile) this.jeter(e.mobile); e.mobile = n ? new Feuille(p, null, { ou: this.ou, presse: this.presse }) : null; if (e.mobile) this.place(e, e.mobile); this.nombres.set(e, n); }
  }
  private nombres = new WeakMap<Edifice, number>();
  /** Où l'herbe s'arrête. */
  couvrir(origine: THREE.Vector3, k: number): void {
    BATI.batiO.value.copy(origine); BATI.bati.value.forEach((v, i) => { const e = this.la[this.la.length - 1 - i]; if (!e || i >= BATIS) { v.set(0, 0, 0, 0); return; } const b = boite(e.plan), [X, Z] = this.monde(e, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); v.set(X * k, Z * k, ((b.x1 - b.x0) / 2 + 0.3) * k, ((b.z1 - b.z0) / 2 + 0.3) * k); BATI.batiC.value[i].set(Math.cos(e.cap), Math.sin(e.cap)); });
  }
}
