import * as THREE from 'three';
import { Chantier, type Batisse } from '../marcheur/atelier';
import type { Heurt } from '../marcheur/prise';
import { Sac, type Sorte } from '../marcheur/sac';
import { Feuille, type Presse } from '../style/feuille';
import { nuance, Pliage, type P3 } from '../style/pliage';
import { planche } from './recoltes';

/**
 * Les ateliers et les coffres dans le monde. Les règles sont dans `marcheur/atelier.ts` ; ici, chaque pièce apportée se voit à sa place.
 * Dans le repère d'un ouvrage : x sa longueur, y le haut depuis son plateau posé au niveau 0, z vers celui qui l'a bâti.
 */
const h = (i: number): number => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const BOIS = [0x8a6240, 0x7a5434, 0x986e49], CORDE = [0xa89a62, 0x958850, 0xb8aa72];
interface Piece { plis: Pliage; /** Son milieu, à sa place. */ la: P3 }
/** Une demi-bûche en travers, le plat dessus. */
function demi(x: number, y: number, large: number, long: number, q: number): Pliage {
  const p = new Pliage(), r = large / 2, rang = (z: number, k: number): P3[] => [[x - r, y, z], [x + r, y, z], [x + r * 0.72, y - r * 0.62 * k, z], [x, y - r * 0.9 * k, z], [x - r * 0.72, y - r * 0.62 * k, z]];
  p.tendre([rang(-long / 2, 0.94), rang(0.02, 1), rang(long / 2, 0.9)], (i, k) => (k === 0 ? nuance([0xd2a870, 0xc79a63, 0xdcb983][q % 3], 0.94 + 0.1 * h(q + i)) : nuance(0x6b5138, 0.84 + 0.3 * h(q * 3 + i + k))));
  return p;
}
const baguette = (a: P3, b: P3, r: number, q: number) => { const p = new Pliage(); p.membre([a, b], [[r, r], [r * 0.85, r * 0.85]], (i, k) => nuance(BOIS[(i + k + q) % 3], 0.92 + 0.14 * h(q + k)), 5); return p; };
const lien = (x: number, y: number, z: number, r: number, q: number) => { const p = new Pliage(); for (let t = 0; t < 2; t++) p.membre([[x - r, y + 0.018 * t, z - r], [x + r, y + 0.018 * t + 0.008, z - r], [x + r, y + 0.018 * t, z + r], [x - r, y + 0.018 * t + 0.008, z + r], [x - r, y + 0.018 * t, z - r]], Array.from({ length: 5 }, () => [0.008, 0.008] as [number, number]), (i, k) => CORDE[(i + k + t + q) % 3], 3, false); return p; };
const milieu = (p: Pliage): P3 => { const m: P3 = [0, 0, 0]; for (const q of p.points) for (let k = 0; k < 3; k++) m[k] += q[k] / p.points.length; return m; };
const unir = (...l: Pliage[]): Pliage => { const p = new Pliage(); for (const x of l) p.ajouter(x); return p; };

/** Les pièces déjà apportées. `sol` : la hauteur du terrain sous ce point, dans le repère de l'ouvrage. */
/** `leve` : de 0 à 1, le plateau posé à terre en attendant ses pieds, puis monté dessus. */
function pieces(c: Chantier, sol: (x: number, z: number) => number, leve = 1): Piece[] {
  const { long: L, large: D, haut: H } = c.plan, r: Piece[] = [], met = (plis: Pliage) => r.push({ plis, la: milieu(plis) });
  if (c.quoi === 'etabli') {
    const [ex, ez] = [L / 2 - 0.1, D / 2 - 0.07], pieds = c.a('baton'), coin = (i: number): [number, number] => [i % 2 ? ex : -ex, i < 2 ? ez : -ez];
    // Chaque pied a la longueur que demande le terrain ; ce que l'on en a coupé fait la traverse.
    for (let i = 0; i < pieds; i++) {
      const [x, z] = coin(i), [X, Z] = [x * 1.1, z * 1.18], s = x > 0 ? -1 : 1;
      met(unir(baguette([X, sol(X, Z) - 0.03, Z], [x, H - 0.07, z], 0.024, i), i < 2 ? baguette([x - s * 0.04, H - 0.13, z], [x + s * (ex + 0.02), H - 0.13, z], 0.018, i + 5) : baguette([x, H - 0.17, -ez - 0.04], [x, H - 0.17, ez + 0.04], 0.018, i + 5)));
    }
    for (let i = 0; i < c.a('corde'); i++) met(unir(...[2 * i, 2 * i + 1].filter((k) => k < pieds).map((k) => { const [x, z] = coin(k); return lien(x, H - 0.16, z, 0.03, k); }), ...(pieds ? [] : [lien(0.1 * i, sol(0, 0) + 0.02, 0, 0.09, i)])));
    const w = L / 6;
    for (let i = 0; i < c.a('buche'); i++) met(unir(...[0, 1].map((k) => { const x = -L / 2 + w * (2 * i + k + 0.5); return demi(x, H * leve + (sol(x, 0) + 0.08) * (1 - leve), w * 0.985, D * (0.97 + 0.06 * h(i * 2 + k)), i * 2 + k); })));
  } else {
    const e = 0.028, w = 0.155, p = (q: number, l: number, ou: (a: P3) => P3) => new Pliage().ajouter(planche(q, l, w, e), ou), n = c.a('planche'), cote = L / 2 - e / 2;
    const debout = (z: number, y: number) => ([a, b, d]: P3): P3 => [a, y + d, z + b], bout = (x: number, y: number) => ([a, b, d]: P3): P3 => [x + b, y + d, a];
    // Le fond, les quatre faces en deux rangs, puis le couvercle.
    const faire: (() => Pliage)[] = [
      ...[-1, 1].map((s) => () => p(s + 2, L - 2 * e, ([a, b, d]) => [a, 0.03 + b, d + (s * w) / 2])),
      ...[0, 1].flatMap((k) => [-1, 1].map((s) => () => p(4 + 2 * k + s, L, debout(s * (D / 2 - e / 2), 0.1 + k * w)))),
      ...[0, 1].map((k) => () => unir(...[-1, 1].map((s) => p(11 + 2 * k + s, D - 2 * e, bout(s * cote, 0.1 + k * w))))),
      ...[-1, 1].map((s) => () => p(16 + s, L + 0.03, ([a, b, d]) => [a, H - 0.02 + b, d * 1.12 + (s * D) / 4])),
    ];
    faire.slice(0, n).forEach((f) => met(f()));
    for (let i = 0; i < c.a('corde'); i++) met(lien((i ? 1 : -1) * 0.15, H - 0.05, D / 2, 0.026, i));
  }
  return r;
}

export interface Ouvrage { c: Chantier; x: number; y: number; z: number; cap: number; f: Feuille | null; coffre: Sac | null; /** La dernière pièce va de sa main à sa place. */ arrive: { t: number; de: P3; i: number } | null; leve: number }
const porte = (c: Chantier): boolean => c.quoi === 'coffre' || (c.a('baton') === 4 && c.a('corde') === 2);
const VA = 0.45;
export class Ateliers {
  readonly la: Ouvrage[] = [];
  constructor(private ou: THREE.Object3D, private presse: Presse, private fond: (x: number, z: number) => number) {}
  /** Du repère de l'ouvrage au monde. */
  private monde(o: { x: number; z: number; cap: number }, x: number, z: number): [number, number] { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)]; return [o.x + x * c + z * s, o.z - x * s + z * c]; }
  private dedans(o: Ouvrage, x: number, z: number): [number, number] { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)], [a, b] = [x - o.x, z - o.z]; return [a * c - b * s, a * s + b * c]; }
  private asseoir(quoi: Chantier, x: number, z: number, cap: number): { y: number; ecart: number } {
    const { long: L, large: D } = quoi.plan, l = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => this.fond(...this.monde({ x, z, cap }, (a * L) / 2, (b * D) / 2)));
    return { y: Math.max(...l), ecart: Math.max(...l) - Math.min(...l) };
  }
  /** Pourquoi on ne peut pas bâtir ici ; `null` : on peut. */
  refus(quoi: Batisse, x: number, z: number, cap: number): string | null {
    const c = new Chantier(quoi); if (this.asseoir(c, x, z, cap).ecart > c.plan.pente) return 'Le sol penche trop ici.';
    return this.la.some((o) => Math.hypot(o.x - x, o.z - z) < 0.5 * (o.c.plan.long + c.plan.long)) ? 'Il y a déjà quelque chose ici.' : null;
  }
  ouvrir(quoi: Batisse, x: number, z: number, cap: number): Ouvrage {
    const c = new Chantier(quoi), o: Ouvrage = { c, x, z, cap, y: this.asseoir(c, x, z, cap).y, f: null, coffre: c.plan.volume ? new Sac(c.plan.volume, 400) : null, arrive: null, leve: 0 };
    this.la.push(o); return o;
  }
  private plis(o: Ouvrage): Pliage {
    const l = pieces(o.c, (x, z) => this.fond(...this.monde(o, x, z)) - o.y, o.leve * o.leve * (3 - 2 * o.leve)), p = new Pliage();
    l.forEach((q, i) => {
      if (!o.arrive || i !== o.arrive.i) { p.ajouter(q.plis); return; }
      const k = Math.min(1, o.arrive.t / VA), w = 1 - k * k * (3 - 2 * k), { de } = o.arrive; p.ajouter(q.plis, ([x, y, z]) => [x + (de[0] - q.la[0]) * w, y + (de[1] - q.la[1]) * w, z + (de[2] - q.la[2]) * w]);
    });
    return p;
  }
  /** Une pièce passe de ses mains à sa place. */
  poser(o: Ouvrage, sac: Sac, main: THREE.Vector3): Sorte | null {
    const s = o.c.poser(sac); if (!s) return null;
    let i = 0; for (const [q] of o.c.plan.besoin) { if (q === s) break; i += o.c.a(q); }
    if (!o.c.a('buche')) o.leve = porte(o.c) ? 1 : 0;
    const [x, z] = this.dedans(o, main.x, main.z); o.arrive = { t: 0, de: [x, main.y - o.y, z], i: i + o.c.a(s) - 1 };
    this.refaire(o); return s;
  }
  private refaire(o: Ouvrage): void {
    if (o.f) { this.ou.remove(o.f.groupe); o.f.groupe.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
    if (!o.c.mis.size) { o.f = null; return; }
    o.f = new Feuille(this.plis(o), null, { ou: this.ou, presse: this.presse }); o.f.groupe.position.set(o.x, o.y, o.z); o.f.groupe.rotation.y = o.cap; o.f.bas.value = this.fond(o.x, o.z);
  }
  /** Le terrain a changé de forme : les pieds reprennent leur longueur. */
  reposer(): void { for (const o of this.la) { o.y = this.asseoir(o.c, o.x, o.z, o.cap).y; o.arrive = null; this.refaire(o); } }
  avancer(dt: number, x: number, z: number): void {
    for (const o of this.la) { if (o.f) o.f.groupe.visible = Math.hypot(o.x - x, o.z - z) < 90; 
      const monte = porte(o.c) && o.leve < 1; if (monte) o.leve = Math.min(1, o.leve + dt / 0.9);
      if (o.arrive) { o.arrive.t += dt; if (o.arrive.t >= VA) o.arrive = null; } else if (!monte) continue;
      o.f?.maj(this.plis(o), 0, 0);
    }
  }
  /** Le plus proche que ses mains atteignent. */
  aPortee(x: number, z: number, quoi?: Batisse): Ouvrage | null {
    let [r, d]: [Ouvrage | null, number] = [null, 1.05];
    for (const o of this.la) { if (quoi && (o.c.quoi !== quoi || !o.c.fini)) continue; const w = this.ecart(o, x, z); if (w < d) [r, d] = [o, w]; }
    return r;
  }
  private ecart(o: Ouvrage, x: number, z: number): number { const [a, b] = this.dedans(o, x, z), { long: L, large: D } = o.c.plan; return Math.hypot(Math.max(0, Math.abs(a) - L / 2), Math.max(0, Math.abs(b) - D / 2)); }
  /** Ce point est-il dans l'un d'eux ? */
  touche(x: number, y: number, z: number, marge = 0): boolean { return this.la.some((o) => o.c.fini && y > o.y - 0.3 && y < o.y + o.c.plan.haut + marge && this.ecart(o, x, z) <= marge && (o.c.quoi === 'coffre' || y > o.y + o.c.plan.haut - 0.12 - marge)); }
  heurts(bas: number, haut: number): Heurt[] {
    return this.la.filter((o) => o.c.mis.size && o.y + o.c.plan.haut > bas && o.y < haut).map((o) => { const r = o.c.plan.large / 2, l = o.c.plan.long / 2 - r, [x, z] = this.monde(o, -l, 0), [X, Z] = this.monde(o, l, 0); return { x, z, X, Z, r }; });
  }
}
/** Un ouvrage fini, sur un sol plat : pour l'inventaire. */
export function maquette(quoi: Batisse): Pliage { const c = new Chantier(quoi); for (const [s, n] of c.plan.besoin) c.mis.set(s, n); return unir(...pieces(c, () => 0).map((q) => q.plis)); }
