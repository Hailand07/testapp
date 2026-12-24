import * as THREE from 'three';
import { Feuille, type Presse } from '../style/feuille';
import { nuance, Pliage } from '../style/pliage';
import { Foyer, Incendie, PAS_FEU, rayonne, vitesseDuFront, type Air, type Brulante, type Case } from './feu';
import { FEU, Flammes } from './flammes';
import type { Autre } from './sens';

/**
 * Les feux autour de l'incarnation : ceux qu'il allume et ceux qui courent dans l'herbe. Les lois sont dans `feu.ts`, le papier dans `flammes.ts` ; ici, on les relie au lieu.
 * Coordonnées de l'incarnation : x vers l'est, z vers le sud, en mètres.
 */
const h = (i: number): number => { const s = Math.sin(i * 63.7 + 9.2) * 43758.5453; return s - Math.floor(s); };
const FOYERS = 8, TACHES = 600, LOIN = 90;
export interface Terrain {
  fond(x: number, z: number): number;
  /** Ce qui peut y brûler ; `null` : rien. */
  lire(x: number, z: number): Case | null;
  /** Cette case a fini de brûler ; et son arbre, s'il a pris. */
  brule(x: number, z: number, arbre: string | null): void;
  /** Le feu vient de passer dans l'herbe. */
  court(): void;
}
/** Le bois posé dans le foyer : quelques branches appuyées l'une sur l'autre, noircies par le bas. */
function bucher(n: number, noir: number): Pliage {
  const p = new Pliage();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + 0.4, c = Math.cos(a), s = Math.sin(a), l = 0.3 + 0.12 * h(i), e = 0.024 + 0.022 * h(i + 5);
    p.membre([[c * l, 0.01, s * l], [c * 0.12, 0.13 + 0.02 * i, s * 0.12], [-c * 0.12, 0.2 + 0.03 * i, -s * 0.12]], [[e, e], [e, e], [e * 0.6, e * 0.6]], (k) => nuance(k ? 0x2b2320 : 0x6f5a45, 1 - 0.75 * noir), 5);
  }
  return p;
}
/** Un four ou une forge qui brûle : son foyer, le haut de sa flamme, et combien il rougit (0 à 1). */
export interface Brasier { x: number; y: number; z: number; haut: [number, number, number]; rouge: number; puissance: number; /** Large (m) : un foyer ouvert ; 0 : une bouche. */ large: number; fumee: number }
/** Une poignée de cendre (kg). */
export const CENDRE = 0.03;
export class Feux {
  /** Les fours et les forges allumés, et l'étincelle sous le marteau (m ; `force` retombe). */
  brasiers: Brasier[] = []; readonly choc = { x: 0, y: 0, z: 0, force: 0, chaud: 0 };
  readonly foyers: Foyer[] = []; /** L'éclair d'un coup de feu ou d'une explosion. */ eclair: { x: number; y: number; z: number; force: number } | null = null;
  readonly incendie: Incendie;
  private readonly flammes: Flammes;
  private readonly bois = new Map<Foyer, { f: Feuille; cle: string }>();
  private taches: { x: number; y: number; z: number; px: number; pz: number; r: number }[] = [];
  private air: Air = { T: 15, vent: 0, pluie: 0, o2: 0.21 }; private vent: [number, number] = [0, 0];
  private danger = new Map<Foyer, number>();
  private source = { x: 0, y: 0, z: 0, force: 0 };
  constructor(private ou: THREE.Object3D, private presse: Presse, private lieu: Terrain) {
    this.flammes = new Flammes(ou);
    this.incendie = new Incendie((x, z) => lieu.lire(x, z), (b, arbre) => this.eteint(b, arbre));
  }
  get actif(): boolean { return this.foyers.length > 0 || this.incendie.nombre > 0 || this.brasiers.length > 0 || this.choc.force > 0 || this.choc.chaud > 0; }
  private tache(x: number, z: number, r: number): void {
    const { fond } = this.lieu, y = fond(x, z), d = 0.5;
    this.taches.push({ x, y, z, px: (fond(x + d, z) - fond(x - d, z)) / (2 * d), pz: (fond(x, z + d) - fond(x, z - d)) / (2 * d), r });
    if (this.taches.length > TACHES) this.taches.splice(0, 60);
  }
  private eteint(b: Brulante, arbre: boolean): void { this.tache(b.x + 0.5 * (h(b.i * 7 + b.j) - 0.5), b.z + 0.5 * (h(b.i + b.j * 5) - 0.5), PAS_FEU * 0.72); this.lieu.brule(b.x, b.z, arbre ? b.c.arbre!.cle : null); }

  /** Un feu qui vient de prendre : la braise dans ses fibres, et ces deux bois. */
  allumer(x: number, z: number, bois: readonly { masse: number; eau: number }[]): Foyer {
    const f = new Foyer(x, z);
    f.ajouter(0.1, 0.05); for (const b of bois) f.ajouter(b.masse, b.eau);
    f.T = 520; f.braise = 0.03; f.avancer(1, this.air);
    if (this.foyers.length >= FOYERS) this.oter(this.foyers[0]);
    this.foyers.push(f); this.tache(x, z, 0.42);
    return f;
  }
  private oter(f: Foyer): void { this.foyers.splice(this.foyers.indexOf(f), 1); const b = this.bois.get(f); if (b) this.ou.remove(b.f.groupe); this.bois.delete(f); this.danger.delete(f); }
  /** Le foyer que ses mains atteignent, tant qu'il est chaud. */
  aPortee(x: number, z: number, loin = 1.5): Foyer | null { return this.foyers.filter((f) => f.etat !== 'cendre' && Math.hypot(f.x - x, f.z - z) < loin).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null; }
  /** Un feu mort, et assez de cendre refroidie pour en prendre une poignée. */
  cendres(x: number, z: number): Foyer | null { return this.foyers.find((f) => f.etat === 'cendre' && f.T < 90 && f.cendre >= CENDRE && Math.hypot(f.x - x, f.z - z) < 1.4) ?? null; }
  /** L'herbe autour prendrait-elle ? */
  risque(x: number, z: number): boolean { return [[0, 0], [PAS_FEU, 0], [-PAS_FEU, 0], [0, PAS_FEU], [0, -PAS_FEU]].filter(([a, b]) => { const c = this.lieu.lire(x + a, z + b); return !!c && vitesseDuFront(c.kg, c.eau, 0, 0, this.air) > 0.03; }).length > 2; }

  /** `corps` : secondes de ses gestes ; `monde` : secondes de l'horloge du monde, qui use le bois. */
  avancer(corps: number, monde: number, air: Air, vent: [number, number], moi: { x: number; z: number }): void {
    this.air = air; this.vent = vent;
    for (const f of [...this.foyers]) {
      f.souffle = Math.max(0, f.souffle - corps / 3);
      f.avancer(monde, air);
      if (f.etat === 'cendre' && f.T < 60 && f.cendre < CENDRE) { this.oter(f); continue; }
      // Une flamme sèche l'herbe voisine, puis l'allume : plus elle est haute et le vent fort, plus c'est rapide.
      if (f.etat !== 'flamme' || Math.hypot(f.x - moi.x, f.z - moi.z) > 50) continue;
      const d = (this.danger.get(f) ?? 0) + corps * f.haut * (0.25 + 0.07 * air.vent);
      this.danger.set(f, d);
      if (d > 1) { this.danger.set(f, 0.5); const s = Math.hypot(...vent) || 1; if (this.incendie.prendre(f.x, f.z, air) || this.incendie.prendre(f.x + (vent[0] / s) * PAS_FEU, f.z + (vent[1] / s) * PAS_FEU, air)) this.lieu.court(); }
    }
    this.incendie.avancer(corps, air, vent, moi);
  }

  /** Chaleur reçue en ce point (W/m²) : dans la flamme, elle ne passe plus par l'air. */
  recu(x: number, y: number, z: number): number {
    let r = 0;
    for (const f of this.foyers) {
      const d = Math.hypot(f.x - x, f.z - z), dy = Math.max(0, y - this.lieu.fond(f.x, f.z) - 0.3);
      r += rayonne(f.puissance, Math.hypot(d, dy));
      if (d < 0.38 && dy < f.haut) r += f.etat === 'flamme' ? 35000 : f.etat === 'braise' ? 12000 : 0;
    }
    for (const b of this.brasiers) r += rayonne(0.3 * b.puissance, Math.max(0.5, Math.hypot(b.x - x, b.z - z, b.y - y)));
    for (const b of this.incendie.feu.values()) {
      const d = Math.hypot(b.x - x, b.z - z), H = Incendie.haut(b);
      if (d > 14) continue;
      r += rayonne(Incendie.puissance(b), Math.max(1.2, d)) * 0.6;
      if (d < PAS_FEU * 0.6 && y - this.lieu.fond(b.x, b.z) < H && b.t > 0.8) r += 30000 * Math.min(1, H);
    }
    return r;
  }
  /** Ce qu'une bête voit du feu, depuis (x, z) : quelque chose de haut qui, même immobile, l'inquiète comme un corps qui s'élancerait. */
  pour(x: number, z: number): Autre[] {
    const r: (Autre & { d: number })[] = [];
    const met = (X: number, Z: number, haut: number, v: number): void => { const [e, n] = [X - x, z - Z], d = Math.hypot(e, n); if (d < 120) r.push({ e, n, v: [d > 0.1 ? (-e / d) * v : 0, d > 0.1 ? (-n / d) * v : 0], taille: 0.6 + 2 * haut, elan: 3 + 6 * haut, d }); };
    for (const f of this.foyers) if (f.etat === 'flamme') met(f.x, f.z, f.haut, 0);
    for (const b of this.brasiers) if (b.rouge > 0.1) met(b.x, b.z, 0.4, 0);
    for (const b of this.incendie.feu.values()) met(b.x, b.z, Incendie.haut(b), 1);
    return r.sort((a, b) => a.d - b.d).slice(0, 2);
  }

  // --- Montrer ---
  montrer(dt: number, jour: number, moi: { x: number; y: number; z: number }, o: { axiome: number; finesse: number }): void {
    const { langues, papiers, taches } = this.flammes, { fond } = this.lieu;
    this.flammes.ici.set(moi.x, moi.y, moi.z);
    for (const l of [langues, papiers, taches]) l.vider();
    let [force, source] = [0, { x: 0, y: 0, z: 0, force: 0 }];
    const brille = (x: number, y: number, z: number, w: number): void => { const k = w / (4 + (x - moi.x) ** 2 + (z - moi.z) ** 2); if (k > force) [force, source] = [k, { x, y, z, force: w }]; };
    for (const t of this.taches) if (Math.hypot(t.x - moi.x, t.z - moi.z) < LOIN) taches.mettre(t.x, t.y, t.z, (t.x * 7.7) % 6.28, t.px, t.r, t.pz, 2);
    this.foyers.forEach((f, q) => {
      const y = fond(f.x, f.z), H = f.haut;
      const n = Math.min(6, Math.ceil(f.bois / 0.45)), cle = `${n}/${f.T > 300 || f.cendre > 0.004}`, b = this.bois.get(f);
      if (!b || b.cle !== cle) { if (b) this.ou.remove(b.f.groupe); const g = new Feuille(bucher(n || 1, f.T > 300 ? 0.7 : 0.4), null, { ou: this.ou, presse: this.presse }); g.groupe.position.set(f.x, y, f.z); g.bas.value = y; g.groupe.visible = n > 0; this.bois.set(f, { f: g, cle }); }
      const rouge = Math.min(1, Math.max(0, (f.T - 150) / 350)) * Math.min(1, 0.3 + f.braise * 12);
      if (rouge > 0.02) for (let i = 0; i < 4; i++) taches.mettre(f.x + 0.13 * Math.cos(i * 1.9 + q), y + 0.045 + 0.008 * i, f.z + 0.13 * Math.sin(i * 1.9 + q), i * 1.3, rouge, 0.13, h(i + q), 4);
      if (H > 0) {
        const N = 5 + Math.min(6, Math.round(H * 7));
        for (let i = 0; i < N; i++) { const a = i * 2.4, r = i ? 0.045 + 0.13 * Math.sqrt(i / N) : 0; langues.mettre(f.x + Math.cos(a) * r, y + 0.05, f.z + Math.sin(a) * r, a, H * (1.25 - 0.65 * Math.sqrt(i / N)) * (0.85 + 0.3 * h(i + q * 3)), 0.05 + 0.055 * h(i + 2) + 0.05 * H, h(i + q * 11), 0); }
        for (let i = 0; i < 5; i++) papiers.mettre(f.x, y + 0.2, f.z, 0, H + 0.5, 0.012, h(i + q * 5 + 40), 3);
        brille(f.x, y + 0.35 + 0.4 * H, f.z, 1.1 + 2.2 * Math.min(1.4, H));
      } else if (rouge > 0.1) brille(f.x, y + 0.2, f.z, 0.5 * rouge);
      // La fumée : un peu quand il flambe, beaucoup quand le bois est mouillé ou qu'il s'étouffe.
      const fumee = f.T > 110 && f.bois > 0.02 ? Math.min(1, 0.4 + f.vapeur * 900 + (H > 0 ? 0 : 0.45)) : 0;
      for (let i = 0; i < Math.round(24 * fumee); i++) papiers.mettre(f.x, y + 0.25 + H * 0.8, f.z, i * 1.7, 2.6 + 1.2 * fumee, 0.05 + 0.08 * fumee, h(i + q * 9 + 7), 1);
    });
    this.brasiers.forEach((b, q) => {
      const { rouge: R, large: L } = b, n = L ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, u = L ? L * Math.sqrt(i / n) : 0, [x, z] = [b.x + Math.cos(a) * u, b.z + Math.sin(a) * u];
        taches.mettre(x, b.y + 0.01 * i, z, i * 1.3, 0.25 + 0.75 * R, L ? 0.12 : 0.08, h(i + q), 4);
        if (R > 0.05) langues.mettre(x, b.y, z, a, (L ? 0.2 : 0.14) * (0.5 + R) * (0.8 + 0.5 * h(i + q)), 0.035 + 0.03 * R, h(i + q * 7), 0);
      }
      const [X, Y, Z] = b.haut;
      if (!L && R > 0.25) for (let i = 0; i < 4; i++) langues.mettre(X + 0.03 * (h(i) - 0.5), Y - 0.05, Z + 0.03 * (h(i + 3) - 0.5), i * 1.7, 0.12 + 0.42 * (R - 0.25) * (0.7 + 0.6 * h(i + q)), 0.04 + 0.03 * R, h(i + q * 5 + 2), 0);
      for (let i = 0; i < 2 + Math.round(4 * R); i++) papiers.mettre(X, Y, Z, 0, 0.5 + R, 0.01, h(i + q * 5 + 40), 3);
      for (let i = 0; i < Math.round(16 * b.fumee); i++) papiers.mettre(X, Y + 0.1, Z, i * 1.7, 2.4 + 1.4 * b.fumee, 0.04 + 0.07 * b.fumee, h(i + q * 9 + 7), 1);
      brille(b.x, b.y + 0.3, b.z, 0.35 + 1.9 * R);
    });
    // Le métal rouge sous le marteau, et ce que chaque coup en arrache.
    if (this.eclair && this.eclair.force > 0.05) brille(this.eclair.x, this.eclair.y, this.eclair.z, this.eclair.force);
    const c = this.choc;
    if (c.chaud > 0) { for (let i = 0; i < 3; i++) taches.mettre(c.x + 0.03 * (i - 1), c.y + 0.012 + 0.006 * i, c.z, i, 1, 0.055, h(i), 4); brille(c.x, c.y + 0.15, c.z, 0.7); }
    if (c.force > 0.02) for (let i = 0; i < 12; i++) papiers.mettre(c.x + 0.05 * Math.cos(i * 2.4), c.y, c.z + 0.05 * Math.sin(i * 2.4), i, 0.3 + 0.4 * c.force, 0.009, h(i + 60), 3);
    c.force = Math.max(0, c.force - dt * 2.6);
    let i = 0;
    for (const b of this.incendie.feu.values()) {
      i++;
      const y = fond(b.x, b.z), H = Incendie.haut(b), g = b.i * 31 + b.j * 17;
      if (b.t < b.duree - 0.5) for (let k = 0; k < 3; k++) langues.mettre(b.x + PAS_FEU * 0.75 * (h(g + k) - 0.5), y - 0.02, b.z + PAS_FEU * 0.75 * (h(g + k + 9) - 0.5), k * 2, (b.arbre ? 0.7 : H) * (0.6 + 0.6 * h(g + k + 3)), 0.1 + 0.14 * Math.min(1, H), h(g + k + 5), 0);
      if (b.arbre && b.c.arbre) {
        const a = b.c.arbre, m = Math.min(1, b.arbre / 5) * Math.min(1, (b.duree - b.t) / 3);
        for (let k = 0; k < 22; k++) { const u = (k + 0.5) / 22, r = a.large * (a.conifere ? 1 - u : u < 0.4 ? 0.12 : 0.85 * Math.sqrt(h(g + k + 6))), an = k * 2.4; if (u < 1.2 * m) langues.mettre(b.x + Math.cos(an) * r, y + a.h * (0.15 + 0.88 * u), b.z + Math.sin(an) * r, an, a.h * 0.24 * m * (0.7 + 0.6 * h(g + k)), 0.05 * a.h * m, h(g + k + 1), 0); }
        for (let k = 0; k < 6; k++) papiers.mettre(b.x, y + a.h * 0.8, b.z, 0, a.h * 0.9, 0.35, h(g + k + 20), 1);
      } else for (let k = 0; k < (this.incendie.nombre > 90 ? 1 : 2); k++) papiers.mettre(b.x, y + 0.8 * H, b.z, k * 1.7 + g, 4 + 3 * H, 0.16 + 0.2 * h(g + k), h(g + 30 + k), 1);
      if (i % 4 === 0) brille(b.x, y + 0.6 * H + 0.3, b.z, 3 + 5 * Math.min(1.5, H));
    }
    for (const l of [langues, papiers, taches]) l.finir();
    const [ve, vs] = this.vent, v = Math.hypot(ve, vs), s = v > 0 ? Math.min(1, v / 5) / v * 1.6 : 0;
    this.flammes.montrer(dt, [ve * s, vs * s], jour, o);
    this.flammes.courants(source.force > 0 ? { ...source, y: source.y - 0.35, force: Math.min(1.5, source.force / 4) } : null);
    // En plein jour, l'œil est réglé pour le Soleil : la lueur du feu s'y voit à peine.
    this.source = { ...source, force: source.force * (1 - 0.82 * jour) };
  }
  /** Où est la lumière, dans l'image ; `t` : elle vacille. */
  eclairer(ou: THREE.Vector3, k: number, t: number): void {
    const { x, y, z, force } = this.source, vacille = 1 + 0.07 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 17.9 + 1);
    FEU.foyer.value.set(ou.x + x * k, ou.y + y * k, ou.z + z * k, force * vacille * k * k); FEU.lueur.value = 0.7 * k;
  }
}
