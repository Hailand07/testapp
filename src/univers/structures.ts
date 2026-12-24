import * as THREE from 'three';
import { adapter, boite, copie, debit, dist, ETOFFES, ordre, PLANCHE, type Dessin, type P3 } from '../marcheur/forme';
import { avis, Tenue, type Avis, type Charge } from '../marcheur/tenue';
import type { Heurt } from '../marcheur/prise';
import type { Sac, Sorte } from '../marcheur/sac';
import { batir } from '../style/bati';
import { Feuille, type Presse } from '../style/feuille';
import { Pliage } from '../style/pliage';

/**
 * Les formes libres dans le monde : leur plan en traits sur le terrain, leurs pièces montées une à une, leur poids, leur chute (VISION §7 ter).
 * Pendant qu'on la monte, des étais la tiennent ; on les ôte à la fin, et elle ne tient plus que par elle-même.
 */
/** Le temps de mettre une pièce en place (s). */
export const PAR_PIECE = 1.1;
/** Au-delà, elle ne se montre plus (m). */
const LOIN = 160;
/** Un bras frôle une barre sans s'y cogner (m). */
const FROLE = -0.05;
export interface Forme {
  /** Le plan, et le même mis au terrain. */
  plan: Dessin; d: Dessin; x: number; y: number; z: number; cap: number;
  t: Tenue; f: Feuille | null; cle: string; dessinee: number; vu: P3[];
  /** Ce qui reste à monter, dans l'ordre ; ce que l'on a déjà apporté sans l'avoir employé. */
  reste: number[]; de: number[]; mis: Set<number>; ouverts: Set<number>; planches: number; liee: number; fini: boolean; /** Le Marcheur la fait surgir (0 à 1). */ nait: number; touchee: boolean; dit: boolean; age: number;
  arrive: { t: number; de: P3; id: number } | null;
}
type Lieu = { x: number; y: number; z: number; cap: number };

export class Structures {
  readonly la: Forme[] = [];
  /** Le plan que l'on tient devant soi, avant de le poser. */
  fantome: (Lieu & { plan: Dessin; f: THREE.LineSegments | null; avis: Avis | null; recule: number; vu: string }) | null = null;
  private hauteurs = new Map<string, number>();
  constructor(private ou: THREE.Object3D, private presse: Presse, private fond: (x: number, z: number) => number, private arrive: (quoi: 'bois' | 'lien' | 'tombe', p: P3, f: Forme) => void) {}

  // --- Du plan au monde ---
  private monde(o: Lieu, x: number, z: number): [number, number] { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)]; return [o.x + x * c + z * s, o.z - x * s + z * c]; }
  private dedans(o: Lieu, x: number, z: number): [number, number] { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)], [a, b] = [x - o.x, z - o.z]; return [a * c - b * s, a * s + b * c]; }
  private point(o: Lieu, p: P3): P3 { const [x, z] = this.monde(o, p[0], p[2]); return [x, o.y + p[1], z]; }
  /** Le terrain, lu tous les vingt centimètres et gardé : ce qui tombe le demande des centaines de fois par image. */
  private sol(x: number, z: number): number {
    const P = 0.2, [i, j] = [Math.floor(x / P), Math.floor(z / P)], [u, v] = [x / P - i, z / P - j], H = (a: number, b: number) => { const c = `${a},${b}`; let h = this.hauteurs.get(c); if (h === undefined) { h = this.fond(a * P, b * P); if (this.hauteurs.size > 20000) this.hauteurs.clear(); this.hauteurs.set(c, h); } return h; };
    return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
  }
  /** On a creusé ou versé : le sol gardé en mémoire n'est plus le bon. */
  relire(): void { this.hauteurs.clear(); }
  private solDe(o: Lieu): (x: number, z: number) => number { return (x, z) => this.sol(...this.monde(o, x, z)) - o.y; }
  /** Son niveau : son pied le plus haut touche le sol, les autres s'allongent. Rien ne passe sous terre. */
  private niveau(d: Dessin, x: number, z: number, cap: number): number {
    const o = { x, y: 0, z, cap }, S = d.noeuds.map((p) => this.sol(...this.monde(o, p[0], p[2])) - p[1]), pieds = d.noeuds.map((p, i) => (p[1] < 0.02 ? S[i] : -1e9)), y = Math.max(...pieds);
    return y < -1e8 ? this.sol(x, z) : Math.max(y, Math.min(y + 0.3, Math.max(...S)));
  }

  // --- Le plan en traits ---
  montrer(plan: Dessin): void { this.cacher(); const m = boite(plan), long = m[1][0] - m[0][0]; this.fantome = { plan, x: 0, y: 0, z: 0, cap: 0, f: null, avis: null, recule: Math.max(m[1][2] - m[0][2], long * 0.5) / 2 + 0.9, vu: '' }; }
  cacher(): void { this.effacer(); this.fantome = null; }
  private effacer(): void { const f = this.fantome?.f; if (f) { this.ou.remove(f); f.geometry.dispose(); } }
  private readonly encre = new THREE.LineBasicMaterial({ color: 0xf6f1e6, transparent: true, opacity: 0.9, depthWrite: false });
  private oter(f: Feuille): void { this.ou.remove(f.groupe); f.groupe.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
  /** Il suit le regard ; dès qu'il s'arrête, l'assistant dit s'il tiendrait ici. */
  viser(x: number, z: number, cap: number, bouge: boolean, g: number): void {
    const o = this.fantome; if (!o) return;
    const [c, s] = [Math.cos(cap), Math.sin(cap)]; o.x = x + c * o.recule; o.z = z - s * o.recule; o.cap = cap - Math.PI / 2; o.y = this.niveau(o.plan, o.x, o.z, o.cap);
    const cle = `${o.x.toFixed(1)},${o.z.toFixed(1)},${o.cap.toFixed(2)}`;
    if (cle !== o.vu) {
      o.vu = cle; o.avis = null; this.effacer();
      // Un trait par barre, le bord de chaque planche.
      const d = adapter(o.plan, this.solDe(o)), L: number[] = [], t = (a: P3, b: P3) => { L.push(...a, ...b); }, m = (a: P3, b: P3, k: number) => a.map((v, i) => v + (b[i] - v) * k + (i === 1 ? 0.03 : 0)) as P3;
      for (const p of d.pieces) { const [A, B] = [d.noeuds[p.a], d.noeuds[p.b]]; if (p.c === undefined) { t(A, B); continue; } const [C, D] = [d.noeuds[p.c], d.noeuds[p.d!]], n = Math.max(1, Math.ceil(dist(A, B) / PLANCHE.large - 0.05)); for (let k = 0; k <= n; k++) t(m(A, B, k / n), m(D, C, k / n)); t(m(A, B, 0), m(A, B, 1)); t(m(D, C, 0), m(D, C, 1)); }
      o.f = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L, 3)), this.encre); o.f.frustumCulled = false; o.f.renderOrder = 4; this.ou.add(o.f);
    } else if (!bouge && !o.avis) { const sol = this.solDe(o); o.avis = avis(adapter(o.plan, sol), sol, g); }
    o.f!.position.set(o.x, o.y, o.z); o.f!.rotation.y = o.cap;
  }
  /** Pourquoi on ne peut pas bâtir ici ; `null` : on peut. */
  refus(): string | null {
    const o = this.fantome; if (!o) return null;
    return this.la.some((q) => !this.par(q) && q.d.noeuds.some((p) => { const [a, b] = this.monde(q, p[0], p[2]); return o.plan.noeuds.some((r) => { const [c, e] = this.monde(o, r[0], r[2]); return Math.hypot(a - c, b - e) < 0.12; }); })) ? 'Il y a déjà quelque chose ici.' : null;
  }
  /** Il n'en reste que des morceaux par terre. */
  private par(q: Forme): boolean { return q.fini && !q.t.debout; }
  /** Pose le plan. `tout` : le Marcheur la fait surgir entière. */
  poser(tout: boolean, g: number): Forme | null {
    const o = this.fantome; if (!o) return null;
    const lieu = { x: o.x, y: o.y, z: o.z, cap: o.cap }, d = adapter(o.plan, this.solDe(lieu)), { de } = debit(d), reste = ordre(d);
    const f: Forme = { ...lieu, plan: copie(o.plan), d, t: new Tenue(d, this.solDe(lieu), g, () => tout), f: null, cle: '', dessinee: -1, vu: [], reste: tout ? [] : reste, de, mis: new Set(tout ? reste : []), ouverts: new Set(), planches: 0, liee: 0, fini: tout, nait: tout ? 0.02 : 1, touchee: false, dit: false, age: 0, arrive: null };
    this.la.push(f); this.cacher(); return f;
  }

  // --- La monter ---
  /** Ce que demande la pièce suivante : rien quand elle sort d'un morceau déjà coupé. */
  private prix(f: Forme): Partial<Record<Sorte, number>> {
    const i = f.reste[0], p = f.d.pieces[i]; if (!p) return {};
    const r: Partial<Record<Sorte, number>> = {};
    if (p.c !== undefined) r.planche = Math.max(1, Math.ceil(dist(f.d.noeuds[p.a], f.d.noeuds[p.b]) / PLANCHE.large - 0.05)); else if (!f.ouverts.has(f.de[i])) r[ETOFFES[p.m].sorte] = 1;
    const lies = this.lies(f, i); if (Math.ceil(lies / 2) > f.liee) r.corde = (r.corde ?? 0) + Math.ceil(lies / 2) - f.liee;
    return r;
  }
  private lies(f: Forme, plus: number): number { const n = new Map<number, number>(); for (const i of [...f.mis, plus]) { const p = f.d.pieces[i]; if (p.c === undefined) for (const k of [p.a, p.b]) n.set(k, (n.get(k) ?? 0) + 1); } return [...n.values()].filter((x) => x > 1).length; }
  peut(f: Forme, sac: Sac): boolean { return f.reste.length > 0 && (Object.entries(this.prix(f)) as [Sorte, number][]).every(([s, n]) => sac.nombre(s) >= n); }
  /** Tout ce qui manque encore pour finir. */
  manque(f: Forme): [Sorte, number][] {
    const { besoin } = debit(f.d), deja: Partial<Record<Sorte, number>> = { corde: f.liee, planche: f.planches }; for (const k of f.ouverts) { const i = f.de.indexOf(k), s = ETOFFES[f.d.pieces[i].m].sorte; deja[s] = (deja[s] ?? 0) + 1; }
    return (Object.entries(besoin) as [Sorte, number][]).map(([s, n]) => [s, n - (deja[s] ?? 0)] as [Sorte, number]).filter(([, n]) => n > 0);
  }
  /** Ce que ses mains tiennent en la montant. */
  suivante(f: Forme): Sorte | null { const p = f.d.pieces[f.reste[0]]; return p ? ETOFFES[p.m].sorte : null; }
  /** Une pièce passe de ses mains à sa place. */
  monter(f: Forme, sac: Sac, main: THREE.Vector3): boolean {
    if (!this.peut(f, sac)) return false;
    const i = f.reste[0], prix = this.prix(f); sac.changer(prix, {}); f.reste.shift(); if (f.de[i] >= 0) f.ouverts.add(f.de[i]); f.liee += prix.corde ?? 0; f.planches += prix.planche ?? 0; f.mis.add(i);
    f.t = new Tenue(f.d, this.solDe(f), f.t.pesanteur, (k) => f.mis.has(k)); f.vu = [];
    const [x, z] = this.dedans(f, main.x, main.z); f.arrive = { t: 0, de: [x, main.y - f.y, z], id: i };
    if (!f.reste.length) { f.fini = true; f.age = 0; } f.dessinee = -1; return true;
  }
  /** Elle n'a jamais reçu une pièce : on oublie son plan. */
  retirer(f: Forme): void { if (f.f) this.oter(f.f); this.la.splice(this.la.indexOf(f), 1); }

  // --- Ce qu'elle porte, et ce qui l'arrête ---
  /** Le dessus du plancher sous ce point, s'il est à portée de pas depuis `y`. */
  dessus(x: number, z: number, y: number): number | null {
    let r: number | null = null; for (const f of this.la) { if (Math.abs(f.x - x) + Math.abs(f.z - z) > 14 || !f.t.planchers.length) continue; const [a, b] = this.dedans(f, x, z), d = f.t.dessous(a, b); if (d && f.y + d.y <= y && (r === null || f.y + d.y > r)) r = f.y + d.y; } return r;
  }
  /** Un siège à sa portée : une surface à hauteur de genou. Où s'asseoir, et vers où l'on regarde. */
  // Un enfant se hisse sur le siège d'un adulte : ses pieds pendent.
  siege(x: number, y: number, z: number, taille: number): { x: number; y: number; z: number; dx: number; dz: number } | null {
    let r: ReturnType<Structures['siege']> = null, w = 0.95;
    for (const f of this.la) if (f.fini) for (const p of f.t.planchers) {
      if (!p.la) continue; const m = [p.a, p.b, p.c, p.d].map((i) => f.t.ou(i)).reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4, s[2] + q[2] / 4] as P3, [0, 0, 0]), [, Y] = this.point(f, m), haut = Y + 0.04 - y; if (haut < 0.37 * taille || haut > Math.max(0.5, 0.62 * taille)) continue;
      // S'il est long, on s'assoit au plus près, les jambes du côté d'où l'on vient.
      const [A, B, D] = [p.a, p.b, p.d].map((i) => f.t.ou(i)), [px, pz] = this.dedans(f, x, z), L = dist(A, B), l = dist(A, D), u = [(B[0] - A[0]) / L, (B[2] - A[2]) / L], v = [(D[0] - A[0]) / l, (D[2] - A[2]) / l], q = [px - m[0], pz - m[2]], s = q[0] * u[0] + q[1] * u[1], t = q[0] * v[0] + q[1] * v[1], libre = Math.max(0, L / 2 - 0.2), S = Math.max(-libre, Math.min(libre, s)), bout = Math.abs(s) - L / 2 > Math.abs(t) - l / 2;
      const [cx, cz] = this.monde(f, m[0] + u[0] * S, m[2] + u[1] * S), n = bout ? [u[0] * Math.sign(s), u[1] * Math.sign(s)] : [v[0] * Math.sign(t || 1), v[1] * Math.sign(t || 1)], [ex, ez] = this.monde({ ...f, x: 0, z: 0 }, n[0], n[1]), d = Math.hypot(cx - x, cz - z);
      if (d < w) { w = d; r = { x: cx, y: Y + 0.04, z: cz, dx: ex, dz: ez }; }
    }
    return r;
  }
  heurts(bas: number, haut: number, x: number, z: number): Heurt[] {
    const r: Heurt[] = [];
    for (const f of this.la) { if (Math.abs(f.x - x) + Math.abs(f.z - z) > 14) continue;
      for (const b of f.t.barres) if (b.m !== 'corde' && (b.m !== 'planche' || !b.libre)) for (let k = 0; k + 1 < b.s.length; k++) {
        const [A, B] = [this.point(f, f.t.ou(b.s[k])), this.point(f, f.t.ou(b.s[k + 1]))], R = ETOFFES[b.m].r; if (Math.max(A[1], B[1]) + R < bas || Math.min(A[1], B[1]) - R > haut) continue;
        const dy = B[1] - A[1], K = (y: number) => (Math.abs(dy) < 1e-3 ? 0 : Math.min(1, Math.max(0, (y - A[1]) / dy))), [u, v] = Math.abs(dy) < 1e-3 ? [0, 1] : [K(bas), K(haut)], M = (t: number) => [A[0] + (B[0] - A[0]) * t, A[2] + (B[2] - A[2]) * t]; const [p, q] = [M(u), M(v)]; r.push({ x: p[0], z: p[1], X: q[0], Z: q[1], r: R + FROLE });
      }
    }
    return r;
  }
  /** Y a-t-il du bois en ce point ? */
  touche(x: number, y: number, z: number, marge = 0): boolean {
    for (const f of this.la) { if (Math.abs(f.x - x) + Math.abs(f.z - z) > 14) continue; const [a, b] = this.dedans(f, x, z), P: P3 = [a, y - f.y, b], d = f.t.dessous(a, b); if (d && Math.abs(P[1] - d.y + 0.02) < 0.03 + marge) return true; if (this.barre(f, P, marge) ) return true; } return false;
  }
  private barre(f: Forme, P: P3, marge: number): boolean {
    return f.t.barres.some((b) => b.s.some((_, k) => { if (!k) return false; const [A, B] = [f.t.ou(b.s[k - 1]), f.t.ou(b.s[k])], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], n = u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1, t = Math.min(1, Math.max(0, ((P[0] - A[0]) * u[0] + (P[1] - A[1]) * u[1] + (P[2] - A[2]) * u[2]) / n)); return Math.hypot(A[0] + u[0] * t - P[0], A[1] + u[1] * t - P[1], A[2] + u[2] * t - P[2]) < ETOFFES[b.m].r + marge; }));
  }
  /** La barre debout la plus proche devant lui : un point de son bois. */
  devant(x: number, y: number, z: number, cap: number, loin: number): P3 | null {
    let [r, w]: [P3 | null, number] = [null, loin];
    for (const f of this.la) { if (Math.abs(f.x - x) + Math.abs(f.z - z) > 14) continue; for (const b of f.t.barres) if (!b.libre && b.m !== 'corde') for (let k = 0; k + 1 < b.s.length; k++) for (const t of [0.2, 0.5, 0.8]) { const [A, B] = [f.t.ou(b.s[k]), f.t.ou(b.s[k + 1])], P = this.point(f, [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]), d = Math.hypot(P[0] - x, P[2] - z), face = ((P[0] - x) * Math.cos(cap) - (P[2] - z) * Math.sin(cap)) / (d || 1); if (P[1] < y + 0.1 || P[1] > y + 1.7 || face < 0.75 || d > w) continue; w = d; r = P; } }
    return r;
  }
  frapper(x: number, y: number, z: number, force: number): boolean { for (const f of this.la) { const [a, b] = this.dedans(f, x, z); if (f.t.frapper([a, y - f.y, b], force)) { f.touchee = true; return true; } } return false; }
  /** Le souffle d'une explosion passe sur chaque barre. `recu` : ce qui arrive en ce point (J/m²). */
  souffler(recu: (x: number, y: number, z: number) => number): void {
    for (const f of this.la) for (const b of [...f.t.barres]) {
      if (b.libre) continue; const [i, j] = [b.s[0], b.s[b.s.length - 1]], [A, B] = [f.t.ou(i), f.t.ou(j)], m: P3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], q = recu(...this.point(f, m)) / 6000;
      if (q > 0.05 && f.t.frapper(m, q)) f.touchee = true;
    }
  }
  /** Celle que ses mains atteignent et qui attend encore des pièces. */
  aFinir(x: number, z: number): Forme | null { let [r, w]: [Forme | null, number] = [null, 1.3]; for (const f of this.la) if (!f.fini) { const m = boite(f.d), [a, b] = this.dedans(f, x, z), d = Math.hypot(Math.max(0, m[0][0] - a, a - m[1][0]), Math.max(0, m[0][2] - b, b - m[1][2])); if (d < w) { w = d; r = f; } } return r; }
  /** Un morceau tombé à ses pieds, que l'on peut ramasser. */
  debris(x: number, z: number): { f: Forme; i: number; sorte: Sorte } | null {
    let [r, w]: [ReturnType<Structures['debris']>, number] = [null, 0.95];
    for (const f of this.la) if (f.t.tombe && f.t.calme) f.t.barres.forEach((b, i) => {
      if (!b.libre) return; const L = b.L.reduce((s, l) => s + l, 0), P = b.s.map((k) => this.point(f, f.t.ou(k))), d = Math.min(...P.map((p) => Math.hypot(p[0] - x, p[2] - z)), Math.hypot((P[0][0] + P[P.length - 1][0]) / 2 - x, (P[0][2] + P[P.length - 1][2]) / 2 - z)); if (d >= w) return;
      const e = ETOFFES[b.m]; w = d; r = { f, i, sorte: L > 0.6 * e.long ? e.sorte : b.m === 'corde' ? 'fibre' : 'bois' };
    });
    return r;
  }
  prendre(q: { f: Forme; i: number }): void { q.f.t.oter(q.i); q.f.dessinee = -1; if (!q.f.t.barres.length && !q.f.t.planchers.some((p) => p.la)) this.retirer(q.f); }

  // --- Le temps ---
  /** Le terrain a changé : intacte, elle y remet ses pieds ; abîmée, elle subit. */
  reposer(): void {
    this.hauteurs.clear(); if (this.fantome) this.fantome.vu = '';
    for (const f of this.la) {
      const y = f.touchee ? f.y : this.niveau(f.plan, f.x, f.z, f.cap);
      if (!f.touchee && !f.t.tombe) { f.y = y; const d = adapter(f.plan, this.solDe(f)); if (d.pieces.length === f.d.pieces.length) { f.d = d; f.t = new Tenue(d, this.solDe(f), f.t.pesanteur, (k) => f.mis.has(k)); f.vu = []; } } else f.t.reprendre();
      f.dessinee = -1; f.age = 0;
    }
  }
  /** `poids` : ce qui appuie sur elles, dans le monde (N). */
  avancer(dt: number, x: number, z: number, poids: Charge[]): void {
    for (const f of this.la) {
      const loin = Math.hypot(f.x - x, f.z - z); if (f.f) f.f.groupe.visible = loin < LOIN; f.age += dt;
      if (f.arrive && (f.arrive.t += dt) > 0.45) { f.arrive = null; f.dessinee = -1; }
      // Les étais tiennent tout jusqu'à la dernière pièce, et l'on attend que le terrain soit là.
      if (f.nait < 1) { f.nait = Math.min(1, f.nait + dt / 0.9); f.dessinee = -1; if (f.f) f.f.entier = f.nait * f.nait * (3 - 2 * f.nait); }
      else if (f.fini && f.age > 0.5 && loin < 60) {
        const [c, s] = [Math.cos(f.cap), Math.sin(f.cap)], ici = poids.flatMap((q) => { const [a, b] = this.dedans(f, q.x, q.z), y = q.y - f.y, d = f.t.dessous(a, b); return d && Math.abs(d.y - y) < 0.2 ? [{ x: a, y, z: b, F: q.F, H: q.H ? [q.H[0] * c - q.H[1] * s, q.H[0] * s + q.H[1] * c] as [number, number] : undefined }] : []; });
        const v = f.t.version; f.t.avancer(dt, ici); if (f.t.version !== v && f.t.evenements.length) f.touchee = true;
        for (const e of f.t.evenements.splice(0)) this.arrive(e.quoi, this.point(f, e.p), f);
      }
      if (loin < LOIN) this.dessiner(f, dt);
    }
  }
  /** Des perches fourchues tiennent ce qui n'est pas encore lié : une par coin, inclinée vers l'extérieur. */
  private etais(f: Forme, p: Pliage): void {
    const m = boite(f.d), c: P3 = [(m[0][0] + m[1][0]) / 2, 0, (m[0][2] + m[1][2]) / 2], coins = new Map<string, P3>(), sol = this.solDe(f);
    for (const i of f.mis) { const q = f.d.pieces[i]; for (const k of [q.a, q.b]) { const P = f.d.noeuds[k], cle = `${Math.round((P[0] - c[0]) / 0.7)},${P[2] > c[2]}`, v = coins.get(cle); if (P[1] > 0.12 && (!v || P[1] > v[1])) coins.set(cle, P); } }
    for (const P of coins.values()) { const s = P[2] > c[2] ? 1 : -1, x = P[0] + 0.05, z = P[2] + s * (0.16 + 0.35 * P[1]); p.membre([[x, sol(x, z) - 0.02, z], [P[0], P[1] + 0.03, P[2] + s * 0.02]], [[0.011, 0.011], [0.008, 0.008]], (_, k) => (k % 2 ? 0x6b7a45 : 0x5d6b3c), 4); }
  }
  private dessiner(f: Forme, dt: number): void {
    // Une barre qui plie, un lien qui glisse : la forme y va, elle n'y saute pas.
    const k = 1 - Math.exp(-dt * (f.t.tombe ? 45 : 14)); let bouge = f.dessinee !== f.t.version || !!f.arrive;
    f.t.noeuds.forEach((_, i) => { const p = f.t.ou(i), v = f.vu[i]; if (!v) { f.vu[i] = [...p]; bouge = true; return; } const e = dist(p, v); if (e > 2e-4) { for (let c = 0; c < 3; c++) v[c] += (p[c] - v[c]) * k; bouge = true; } });
    if (!bouge) return;
    f.dessinee = f.t.version;
    const { plis, cle } = batir(f.t, (i) => f.vu[i]); let P = plis; if (!f.fini && !f.arrive) this.etais(f, P);
    if (f.arrive) { const w = Math.min(1, f.arrive.t / 0.45), s = 1 - w * w * (3 - 2 * w), seule = batir(new Tenue(f.d, undefined, 0, (i) => i === f.arrive!.id)).plis, m = f.d.pieces[f.arrive.id], c = [m.a, m.b].map((i) => f.d.noeuds[i]), o = [0, 1, 2].map((i) => (f.arrive!.de[i] - (c[0][i] + c[1][i]) / 2) * s); P = new Pliage().ajouter(batir(new Tenue(f.d, undefined, 0, (i) => f.mis.has(i) && i !== f.arrive!.id)).plis).ajouter(seule, ([x, y, z]) => [x + o[0], y + o[1], z + o[2]]); if (!f.fini) this.etais(f, P); }
    const c = f.arrive ? `a${f.arrive.id}` : cle;
    if (!f.f || c !== f.cle) { if (f.f) this.oter(f.f); f.f = null; f.cle = c; if (!P.facettes.length) return; f.f = new Feuille(P, null, { ou: this.ou, presse: this.presse }); f.f.entier = f.nait * f.nait * (3 - 2 * f.nait); if (f.nait < 1) f.f.maj(P, 0, 0); f.f.groupe.position.set(f.x, f.y, f.z); f.f.groupe.rotation.y = f.cap; } else f.f.maj(P, 0, 0);
    f.f.groupe.position.y = f.y; f.f.bas.value = this.sol(f.x, f.z);
  }
}
