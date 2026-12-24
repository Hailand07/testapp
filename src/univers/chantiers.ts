import { percer, type Filon } from './filons';
import * as THREE from 'three';
import { C, caseDe, Fouille, type Colonne } from './fouille';
import { avance, type Facette } from './marche';
import { entre } from './petits';
import type { PresseDuMonde } from './presse';
import { ORDRE, TERRES, type Lit, type NomTerre } from './sousSol';
import { TROU } from './trou';
import type { Lieu } from './univers';

/**
 * Les fouilles, posées sur le globe et dessinées. Le calcul est dans `fouille.ts`.
 * Le sol ordinaire s'efface là où l'on a creusé (une petite carte, `CARTE` cases de côté) ; à sa place, une peau pliée suit les colonnes, et déborde un peu sous lui.
 */
const CARTE = 320, LOPIN = 12, LOIN = 70, PORTEE = 180;
const hasard = (i: number): number => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const COULEURS = ORDRE.map((n) => new THREE.Color(TERRES[n].couleur));
/** D'où vient le jour, au fond d'un trou : droit au-dessus, puis de plus en plus de biais, et ce que chaque direction apporte. */
const RAYONS: [number, number, number, number][] = [[0, 1, 0, 0.28], ...[0, 1, 2, 3, 4].map((k): [number, number, number, number] => { const a = k * 1.2566; return [0.72 * Math.cos(a), 0.69, 0.72 * Math.sin(a), 0.1]; }), ...[0, 1, 2, 3].map((k): [number, number, number, number] => { const a = 0.6 + k * 1.5708; return [0.95 * Math.cos(a), 0.31, 0.95 * Math.sin(a), 0.055]; })];
/** Part du ciel que voit ce point (0 à 1). */
export function jourEn(f: Fouille, x: number, y: number, z: number): number {
  let s = 0;
  for (const [a, b, c, k] of RAYONS) {
    let t = 0.12, libre = true;
    for (; t < 14; t += 0.16 + 0.12 * t) { const o = f.colonnes.get((caseDe(x + a * t) + 8192) * 16384 + caseDe(z + c * t) + 8192), Y = y + b * t; if (!o) break; if (Y > Math.max(o.H, o.l.length ? o.l[o.l.length - 1].h : -1e9) + 0.4) { if (a * a + c * c < 0.01 || t > 3) break; continue; } if (Fouille.lame(o, Y)) { libre = false; break; } }
    if (libre) s += k;
  }
  return Math.min(1, s);
}
/** Plein (1) ou vide (0), et entre les deux près d'une surface : la peau passe à 0,5. */
function plein(c: Colonne, y: number): number {
  for (let k = c.l.length - 1; k >= 0; k--) {
    let { b, h } = c.l[k]; while (k > 0 && c.l[k - 1].h >= b - 1e-3) b = c.l[--k].b;
    if (y >= h) return Math.max(0, 0.5 - (y - h) / (2 * C));
    if (y >= b) return Math.min(1, 0.5 + Math.min(h - y, y - b) / (2 * C));
    const sous = k > 0 ? c.l[k - 1].h : -Infinity; if (y > sous) { const d = Math.min(b - y, y - sous); if (d < C) return Math.max(0, 0.5 - d / (2 * C)); return 0; }
  }
  return 0;
}

class Lopin { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null; quand = -9; }
interface Chantier { l: Lieu; f: Fouille; X: number; Z: number; groupe: THREE.Group; lopins: Map<string, Lopin>; sales: Set<string>; nappe: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null; eauLue: number; version: number }
interface Motte { p: [number, number, number]; v: [number, number, number]; t: number; r: number; c: THREE.Color; q: number }

export class Chantiers {
  readonly la: Chantier[] = [];
  private readonly carte = new Uint8Array(CARTE * CARTE); private readonly image: THREE.DataTexture; private lue = ''; private ici: Chantier | null = null; private coin = [0, 0];
  private readonly matiere: THREE.ShaderMaterial; private readonly mottes: Motte[] = []; private readonly vol: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private t = 0;
  static readonly MOTTES = 48;
  constructor(private ou: THREE.Object3D, presse: PresseDuMonde, private o: {
    /** Le sol d'avant, en ce lieu. */ sol(l: Lieu): Facette; coupe(l: Lieu): Lit[]; /** Les filons autour, vers l'est et le nord (m). */ filons(l: Lieu): Filon[]; nappe(l: Lieu): number; R(): number;
    tenu(x: number, z: number, y: number): boolean; tombe(x: number, z: number, y: number, kg: number, haut: number): void;
  }) {
    this.image = new THREE.DataTexture(this.carte, CARTE, CARTE, THREE.RedFormat, THREE.UnsignedByteType); this.image.minFilter = this.image.magFilter = THREE.LinearFilter; this.image.needsUpdate = true; TROU.trou.value = this.image;
    this.matiere = presse.terre(); this.vol = new THREE.Mesh(new THREE.BufferGeometry(), this.matiere); this.vol.frustumCulled = false; this.vol.visible = false; ou.add(this.vol);
    const n = Chantiers.MOTTES * 12, g = this.vol.geometry; for (const [k, t] of [['position', 3], ['bar', 3], ['peint', 3], ['clair', 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * t), t)); (g.getAttribute('bar').array as Float32Array).set(Array.from({ length: n * 3 }, (_, i) => (i % 9 % 4 === 0 ? 1 : 0)));
  }

  // --- Où l'on est ---
  /** Le chantier de ce point de l'incarnation, s'il y en a un. */
  en(x: number, z: number): Chantier | null { return this.la.find((c) => Math.hypot(x - c.X, z - c.Z) < PORTEE) ?? null; }
  private ouvrir(x: number, z: number, l: Lieu): Chantier {
    let c = this.en(x, z); if (c) return c;
    const lits = this.o.coupe(l), filons = this.o.filons(l).filter((f) => Math.hypot(f.e, f.n) < f.long + 30), moi = this, au = (a: number, b: number) => avance(l, a, -b, this.o.R());
    const f = new Fouille({ sol: (a, b) => this.o.sol(au(a, b)).h, coupe: (a, b) => (filons.length ? percer(lits, filons.map((f) => ({ f, e: a - f.e, n: -b - f.n }))) : lits), tenu: (a, b, y) => moi.o.tenu(a + c!.X, b + c!.Z, y), tombe: (a, b, y, kg, h) => moi.o.tombe(a + c!.X, b + c!.Z, y, kg, h) });
    f.nappe = this.o.sol(l).h - this.o.nappe(l);
    const groupe = new THREE.Group(); this.ou.add(groupe);
    this.la.push((c = { l, f, X: x, Z: z, groupe, lopins: new Map(), sales: new Set(), nappe: null, eauLue: NaN, version: -1 })); return c;
  }
  /** Le sol tel qu'on l'a laissé, pour tout ce qui marche : le dessus du trou ou du tas. */
  readonly creuse = (l: Lieu, R: number, f: Facette): Facette => {
    for (const c of this.la) {
      if (Math.abs(l.latitude - c.l.latitude) * R > PORTEE) continue; const [e, n] = entre(c.l, l, R); if (Math.hypot(e, n) > PORTEE || !c.f.ici(e, -n)) continue;
      const h = c.f.sol(e, -n), d = 0.25; return { h, est: Math.max(-1.2, Math.min(1.2, (c.f.sol(e + d, -n) - c.f.sol(e - d, -n)) / (2 * d))), nord: Math.max(-1.2, Math.min(1.2, (c.f.sol(e, -n - d) - c.f.sol(e, -n + d)) / (2 * d))) };
    }
    return f;
  };
  sol(x: number, z: number, y: number): number | null { const c = this.en(x, z); return c && c.f.ici(x - c.X, z - c.Z) ? c.f.sol(x - c.X, z - c.Z, y) : null; }
  plafond(x: number, z: number, y: number): number { const c = this.en(x, z); return c && c.f.ici(x - c.X, z - c.Z) ? c.f.plafond(x - c.X, z - c.Z, y) : Infinity; }
  /** De la terre en ce point ? `null` si l'on est hors de tout chantier. */
  solide(x: number, y: number, z: number): boolean | null { const c = this.en(x, z); return c && c.f.ici(x - c.X, z - c.Z) ? c.f.solide(x - c.X, y, z - c.Z) !== null : null; }
  eau(x: number, z: number, y: number): number | null { const c = this.en(x, z); if (!c || c.f.eau === null || !c.f.ici(x - c.X, z - c.Z)) return null; return c.f.sol(x - c.X, z - c.Z, Math.max(y, c.f.eau)) < c.f.eau ? c.f.eau : null; }
  jour(x: number, y: number, z: number): number { const c = this.en(x, z); return c && c.f.ici(x - c.X, z - c.Z) ? jourEn(c.f, x - c.X, y, z - c.Z) : 1; }
  /** Les parois autour d'un corps, entre ces hauteurs. */
  parois(x: number, z: number, bas: number, haut: number): { x: number; z: number; X: number; Z: number; r: number }[] {
    const c = this.en(x, z), r: { x: number; z: number; X: number; Z: number; r: number }[] = []; if (!c || haut <= bas || !c.f.ici(x - c.X, z - c.Z) && ![0, 1, 2, 3].some((k) => c.f.ici(x - c.X + 0.5 * Math.cos(k * 1.57), z - c.Z + 0.5 * Math.sin(k * 1.57)))) return r;
    const [i, j] = [caseDe(x - c.X), caseDe(z - c.Z)];
    for (let a = -4; a < 5; a++) for (let b = -4; b < 5; b++) { const o = c.f.col(i + a, j + b); if ((a || b) && o.l.some((q) => q.h > bas && q.b < haut)) r.push({ x: o.x + c.X, z: o.z + c.Z, X: o.x + c.X, Z: o.z + c.Z, r: C / 2 }); }
    return r;
  }

  // --- Creuser, verser ---
  fouille(x: number, z: number, l: Lieu): { f: Fouille; X: number; Z: number } { return this.ouvrir(x, z, l); }
  /** De la terre ou des pierres déjà remuées, à portée de brouette (kg). */
  puiser(x: number, z: number, r: number, kg: number, bon: (m: NomTerre) => boolean, essai = false): number { let s = 0; for (const c of this.la) if (s < kg - 0.01 && Math.hypot(x - c.X, z - c.Z) < PORTEE) s += c.f.puiser(x - c.X, z - c.Z, r, kg - s, bon, essai); return s; }
  reserve(x: number, z: number, r: number, bon: (m: NomTerre) => boolean): number { let s = 0; for (const c of this.la) if (Math.hypot(x - c.X, z - c.Z) < PORTEE) s += c.f.reserve(x - c.X, z - c.Z, r, bon); return s; }
  /** Des mottes sautent du coup. */
  eclats(x: number, y: number, z: number, m: NomTerre, n: number, vers: [number, number] = [0, 0]): void {
    for (let k = 0; k < n; k++) { if (this.mottes.length >= Chantiers.MOTTES) this.mottes.shift(); const q = Math.random(), a = q * 40; this.mottes.push({ p: [x, y, z], v: [Math.cos(a) * 1.1 + vers[0] * (1 + q), 1.2 + 2 * Math.random(), Math.sin(a) * 1.1 + vers[1] * (1 + q)], t: 0, r: 0.018 + 0.05 * q * q, c: COULEURS[ORDRE.indexOf(m)].clone().multiplyScalar(0.8 + 0.4 * Math.random()), q: a }); }
  }
  /** Tout ce qui a bougé avec le relief : un sol que l'eau a usé n'a plus nos trous. `fin` : le sol fin est là. */
  relire(l: Lieu, fin: boolean): boolean {
    if (!fin) return false; let perdu = false;
    for (let k = this.la.length - 1; k >= 0; k--) {
      const c = this.la[k], [e, n] = entre(c.l, l, this.o.R()); if (Math.hypot(e, n) > 30) continue;
      const o = [...c.f.colonnes.values()].filter((q) => q.touchee).slice(0, 6); if (o.some((q) => Math.abs(this.o.sol(avance(c.l, q.x, -q.z, this.o.R())).h - q.H) > 0.12)) { this.fermer(c); this.la.splice(k, 1); perdu = true; }
    }
    return perdu;
  }
  private fermer(c: Chantier): void { for (const q of c.lopins.values()) q.m?.geometry.dispose(); this.ou.remove(c.groupe); if (this.ici === c) { this.ici = null; this.lue = ''; TROU.trouO.value.w = 0; } }

  // --- Le temps, et le dessin ---
  avancer(dt: number, x: number, z: number, l: Lieu, g: number, mou: number): void {
    this.t += dt; const R = this.o.R(); this.ici = null; let mieux = LOIN;
    for (const c of this.la) {
      const [e, n] = entre(l, c.l, R), d = Math.hypot(e, n); c.X = x + e; c.Z = z - n; c.groupe.position.set(c.X, 0, c.Z); c.groupe.visible = false; if (d > PORTEE) continue;
      c.f.g = g; c.f.mou = mou; c.f.avancer(dt);
      let pres = Infinity; for (const q of c.lopins.keys()) { const [a, b] = q.split(',').map(Number); pres = Math.min(pres, Math.hypot((a + 0.5) * LOPIN * C - x + c.X, (b + 0.5) * LOPIN * C - z + c.Z)); } if (!c.lopins.size) pres = 0;
      if (pres < mieux) { mieux = pres; this.ici = c; }
    }
    const c = this.ici; if (c) { c.groupe.visible = true; this.peindre(c, x - c.X, z - c.Z); }
    this.voler(dt, g);
  }
  private peindre(c: Chantier, x: number, z: number): void {
    const { f } = c;
    if (f.changees.size) { for (const k of f.changees) { const i = Math.floor(k / 16384) - 8192, j = (k % 16384) - 8192; for (const a of [-3, 3]) for (const b of [-3, 3]) c.sales.add(`${Math.floor((i + a) / LOPIN)},${Math.floor((j + b) / LOPIN)}`); } f.changees.clear(); }
    const t0 = performance.now(); for (const cle of c.sales) { let q = c.lopins.get(cle); if (!q) c.lopins.set(cle, (q = new Lopin())); if (this.t - q.quand < 0.05) continue; if (performance.now() - t0 > 6) break; q.quand = this.t; c.sales.delete(cle); this.plier(c, cle, q); }
    // La carte des trous suit le regard, par grands pas.
    const [ci, cj] = [Math.round(caseDe(x) / 80) * 80 - CARTE / 2, Math.round(caseDe(z) / 80) * 80 - CARTE / 2], lue = `${this.la.indexOf(c)}/${c.l.latitude}/${ci}/${cj}`;
    if (this.lue !== lue || c.version !== f.version) {
      this.lue = lue; c.version = f.version; this.coin = [ci, cj]; this.carte.fill(0);
      for (const o of f.colonnes.values()) if (o.touchee) for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) { const [i, j] = [o.i - ci + a, o.j - cj + b]; if (i >= 0 && j >= 0 && i < CARTE && j < CARTE) { const q = j * CARTE + i; this.carte[q] = Math.max(this.carte[q], 255 * Math.max(0, 1 - Math.hypot(a, b) / 2.7)); } }
      this.image.needsUpdate = true;
    }
    this.mouiller(c);
  }
  /** La peau d'un lopin : un sommet par case que la surface traverse, une paire de facettes par arête qu'elle coupe. */
  private plier(c: Chantier, cle: string, q: Lopin): void {
    const { f } = c, [I, J] = cle.split(',').map((x) => +x * LOPIN), n = LOPIN + 1; let [bas, haut] = [Infinity, -Infinity]; const col: Colonne[] = [], pres: number[] = [];
    // `pres` : à combien de colonnes est la plus proche que l'on ait touchée.
    for (let j = -1; j < n; j++) for (let i = -1; i < n; i++) { const o = f.col(I + i, J + j); col.push(o); let d = 9; for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) if (f.touchee(o.i + a, o.j + b)) d = Math.min(d, Math.max(Math.abs(a), Math.abs(b))); pres.push(d); if (d < 4) for (const a of o.l) { if (a.b > -1e8 && !o.l.some((s) => Math.abs(s.h - a.b) < 1e-3)) bas = Math.min(bas, a.b); if (!o.l.some((s) => Math.abs(s.b - a.h) < 1e-3)) { bas = Math.min(bas, a.h); haut = Math.max(haut, a.h); } } }
    if (q.m) { c.groupe.remove(q.m); q.m.geometry.dispose(); q.m = null; } if (haut < bas) return;
    const L = n + 1, k0 = Math.floor(bas / C) - 2, K = Math.ceil(haut / C) + 3 - k0, V = new Float32Array(L * L * K); col.forEach((o, a) => { for (let k = 0; k < K; k++) V[a * K + k] = plein(o, (k0 + k + 0.5) * C); });
    const pos: number[] = [], bar: number[] = [], peint: number[] = [], clair: number[] = [], vus = new Map<number, [number, number, number, number] | null>();
    const P = (i: number, j: number, k: number): [number, number, number, number] | null => {
      const cl = (j * L + i) * K + k; let r = vus.get(cl); if (r !== undefined) return r;
      let [x, y, z, m] = [0, 0, 0, 0]; const s = (a: number, b: number, h: number) => { const w = (j + b) * L + i + a; return { v: V[w * K + k + h], x: col[w].x, y: (k0 + k + h + 0.5) * C, z: col[w].z }; };
      for (let e = 0; e < 4; e++) for (let ax = 0; ax < 3; ax++) { const [u, v] = [e & 1, e >> 1], A = ax === 0 ? s(0, u, v) : ax === 1 ? s(u, v, 0) : s(u, 0, v), B = ax === 0 ? s(1, u, v) : ax === 1 ? s(u, v, 1) : s(u, 1, v); if ((A.v > 0.5) === (B.v > 0.5)) continue; const t = (0.5 - A.v) / (B.v - A.v); x += A.x + (B.x - A.x) * t; y += A.y + (B.y - A.y) * t; z += A.z + (B.z - A.z) * t; m++; }
      if (!m) r = null; else { const d = Math.min(pres[j * L + i], pres[j * L + i + 1], pres[(j + 1) * L + i], pres[(j + 1) * L + i + 1]); r = [x / m, y / m - [0, 0.03, 0.06, 0.1][Math.min(3, d)], z / m, 0]; }
      vus.set(cl, r); return r;
    };
    const face = (a: ReturnType<typeof P>, b: ReturnType<typeof P>, d: ReturnType<typeof P>, dedans: [number, number, number], sens: boolean) => {
      if (!a || !b || !d) return; const [B, D] = sens ? [b, d] : [d, b], g = [0, 1, 2].map((t) => (a[t] + b[t] + d[t]) / 3), u = [0, 1, 2].map((t) => B[t] - a[t]), v = [0, 1, 2].map((t) => D[t] - a[t]), no = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], ln = Math.hypot(...no); if (ln < 1e-7) return;
      const o = f.en(g[0] - (no[0] / ln) * 0.05, g[2] - (no[2] / ln) * 0.05), la = Fouille.lame(o, g[1] - (no[1] / ln) * 0.06) ?? Fouille.lame(f.col(dedans[0], dedans[1]), dedans[2]), co = COULEURS[la?.m ?? 1], s = Math.abs(Math.round(g[0] * 91) * 31 + Math.round(g[1] * 83) * 17 + Math.round(g[2] * 77)), ton = (0.86 + 0.26 * hasard(s)) * (la?.t ? 1.08 : 1), mouille = f.eau !== null && g[1] < f.eau + 0.12 ? 0.62 : 1;
      const j = jourEn(f, g[0] + (no[0] / ln) * 0.06, g[1] + (no[1] / ln) * 0.06, g[2] + (no[2] / ln) * 0.06);
      for (const w of [a, B, D]) { pos.push(w[0], w[1], w[2]); peint.push(co.r * ton * mouille, co.g * ton * mouille, co.b * ton * mouille); clair.push(j); } bar.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    };
    const quad = (a: ReturnType<typeof P>, b: ReturnType<typeof P>, d: ReturnType<typeof P>, e: ReturnType<typeof P>, dedans: [number, number, number], sens: boolean, pair: boolean) => { if (pair) { face(a, b, d, dedans, sens); face(a, d, e, dedans, sens); } else { face(b, d, e, dedans, sens); face(b, e, a, dedans, sens); } };
    for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
      const w = j * L + i, p0 = pres[w];
      for (let k = 1; k < K - 1; k++) {
        const v = V[w * K + k] > 0.5, y = (k0 + k + 0.5) * C, pair = ((i + j + k) & 1) === 0;
        if (p0 < 4) { const u = V[w * K + k + 1] > 0.5; if (u !== v) quad(P(i - 1, j - 1, k), P(i, j - 1, k), P(i, j, k), P(i - 1, j, k), [col[w].i, col[w].j, v ? y : y + C], !v, pair); }
        if (Math.min(p0, pres[w + 1]) < 3) { const u = V[(w + 1) * K + k] > 0.5; if (u !== v) { const s = v ? col[w] : col[w + 1]; quad(P(i, j - 1, k - 1), P(i, j, k - 1), P(i, j, k), P(i, j - 1, k), [s.i, s.j, y], !v, pair); } }
        if (Math.min(p0, pres[w + L]) < 3) { const u = V[(w + L) * K + k] > 0.5; if (u !== v) { const s = v ? col[w] : col[w + L]; quad(P(i - 1, j, k - 1), P(i, j, k - 1), P(i, j, k), P(i - 1, j, k), [s.i, s.j, y], v, pair); } }
      }
    }
    if (!pos.length) return; const g = new THREE.BufferGeometry(); for (const [nom, l, t] of [['position', pos, 3], ['bar', bar, 3], ['peint', peint, 3], ['clair', clair, 1]] as const) g.setAttribute(nom, new THREE.Float32BufferAttribute(l, t));
    q.m = new THREE.Mesh(g, this.matiere); q.m.frustumCulled = false; c.groupe.add(q.m);
  }
  /** L'eau entrée au fond : une facette par colonne qu'elle couvre. */
  private mouiller(c: Chantier): void {
    const { f } = c, e = f.eau; if (e === null) { if (c.nappe) c.nappe.visible = false; c.eauLue = NaN; return; }
    if (Math.abs(e - c.eauLue) < 0.004 && c.nappe) { c.nappe.visible = true; return; } c.eauLue = e;
    const pos: number[] = [], bar: number[] = [], peint: number[] = [], clair: number[] = [];
    for (const o of f.colonnes.values()) if (o.touchee && !Fouille.lame(o, e) && Fouille.plancher(o, e) < e) { const [x, z, s] = [o.i * C, o.j * C, C], j = jourEn(f, o.x, e + 0.05, o.z), t = 0.92 + 0.16 * hasard(o.i * 7 + o.j * 13); for (const [a, b] of [[-0.3, -0.3], [-0.3, 1.3], [1.3, 1.3], [-0.3, -0.3], [1.3, 1.3], [1.3, -0.3]]) { pos.push(x + a * s, e, z + b * s); peint.push(0.09 * t, 0.17 * t, 0.17 * t); clair.push(j); bar.push(0.5, 0.5, 0.5); } }
    if (!c.nappe) { c.nappe = new THREE.Mesh(new THREE.BufferGeometry(), this.matiere); c.nappe.frustumCulled = false; c.groupe.add(c.nappe); }
    const g = new THREE.BufferGeometry(); for (const [nom, l, t] of [['position', pos, 3], ['bar', bar, 3], ['peint', peint, 3], ['clair', clair, 1]] as const) g.setAttribute(nom, new THREE.Float32BufferAttribute(l, t)); c.nappe.geometry.dispose(); c.nappe.geometry = g; c.nappe.visible = pos.length > 0;
  }
  private voler(dt: number, g: number): void {
    this.vol.visible = this.mottes.length > 0; if (!this.vol.visible) return;
    const G = this.vol.geometry, X = G.getAttribute('position').array as Float32Array, K = G.getAttribute('peint').array as Float32Array, J = G.getAttribute('clair').array as Float32Array; X.fill(0);
    for (let i = this.mottes.length - 1; i >= 0; i--) {
      const m = this.mottes[i]; m.t += dt; const s = this.sol(m.p[0], m.p[2], m.p[1] + 0.1); m.v[1] -= g * dt; for (let a = 0; a < 3; a++) m.p[a] += m.v[a] * dt;
      if (s !== null && m.p[1] < s) { m.p[1] = s; m.v = [0, 0, 0]; } if (m.t > 1.4) { this.mottes.splice(i, 1); continue; }
      const r = m.r * Math.min(1, (1.4 - m.t) * 3), a = m.q + m.t * 7 * (m.v[1] ? 1 : 0), S = [0, 1, 2, 3].map((k) => (k < 3 ? [m.p[0] + r * Math.cos(a + k * 2.09), m.p[1] - r * 0.5 * Math.cos(a * 1.3 + k), m.p[2] + r * Math.sin(a + k * 2.09)] : [m.p[0], m.p[1] + r, m.p[2]])), j = this.jour(m.p[0], m.p[1] + 0.1, m.p[2]);
      [[0, 1, 3], [1, 2, 3], [2, 0, 3], [0, 2, 1]].forEach((f, t) => f.forEach((v, w) => { const o = (i * 4 + t) * 3 + w; X.set(S[v], o * 3); m.c.toArray(K, o * 3); J[o] = j; }));
    }
    for (const n of ['position', 'peint', 'clair']) G.getAttribute(n).needsUpdate = true;
  }
  /** Où est la carte dans l'image ; `loin` : trop loin pour que le sol soit fin, on ne montre rien. */
  montrer(origine: THREE.Vector3, k: number, loin: boolean): void {
    const c = this.ici, o = TROU.trouO.value; if (!c || loin) { o.w = 0; if (c) c.groupe.visible = false; return; }
    c.groupe.visible = true; o.set(origine.x + (c.X + this.coin[0] * C) * k, origine.y, origine.z + (c.Z + this.coin[1] * C) * k, 1 / (CARTE * C * k));
  }
}
