import * as THREE from 'three';
import { boule } from '../univers/explosion';
import { Flammes } from '../univers/flammes';
import type { P3 } from './pliage';

/**
 * Ce que l'on voit d'un coup de feu et d'une explosion, en papier plié : l'éclair, les papiers de feu qui s'ouvrent, la fumée qui monte, le trait d'une balle.
 * Aucune loi ici : la taille du feu vient de son énergie (`explosion.ts`), la course des balles de `tirs.ts`.
 */
interface Papier { p: P3; v: P3; t: number; vie: number; r: number; /** Il se refroidit à cette allure (s) ; 0 : de la fumée dès le départ. */ feu: number; frein: number; monte: number; q: number }
const PLUS = 250, TRAITS = 64;
const h = (i: number): number => { const s = Math.sin(i * 73.13 + 5.7) * 43758.5453; return s - Math.floor(s); };
export class Fracas {
  private readonly papiers: Papier[] = [];
  private readonly flammes: Flammes; private readonly balles: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private n = 0;
  /** La lumière du moment : sa place et sa force, qui retombe très vite. */
  readonly eclair = { x: 0, y: 0, z: 0, force: 0 };
  constructor(ou: THREE.Object3D) {
    this.flammes = new Flammes(ou);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAITS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.balles = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf4ead2, transparent: true, opacity: 0.6, depthWrite: false })); this.balles.frustumCulled = false; this.balles.renderOrder = 3; ou.add(this.balles);
  }
  get nombre(): number { return this.papiers.length; }
  private mettre(o: Omit<Papier, 't' | 'q'>): void { if (this.papiers.length >= PLUS) this.papiers.shift(); this.papiers.push({ ...o, t: 0, q: h(this.n++) }); }
  private luire(p: P3, force: number): void { if (force > this.eclair.force) Object.assign(this.eclair, { x: p[0], y: p[1], z: p[2], force }); }
  /** Le feu au bout du canon, puis sa fumée. `k` : 1 pour un pistolet. */
  coup(p: P3, d: P3, k: number): void {
    for (let i = 0; i < 6; i++) { const a = i ? 0.35 : 0, c = (q: number) => a * (h(this.n * 3 + i + q) - 0.5), v = 5 + 9 * h(this.n + i); this.mettre({ p: [p[0] + d[0] * 0.05 * i, p[1] + d[1] * 0.05 * i, p[2] + d[2] * 0.05 * i], v: [(d[0] + c(1)) * v, (d[1] + c(2)) * v, (d[2] + c(3)) * v], vie: 0.075 + 0.05 * h(this.n + i + 4), r: (0.05 + 0.035 * h(i + this.n)) * k, feu: 0.2, frein: 6, monte: 0 }); }
    for (let i = 0; i < 3; i++) { const v = 1.2 + 1.6 * h(this.n + i); this.mettre({ p: [...p], v: [d[0] * v, d[1] * v + 0.1, d[2] * v], vie: 0.7 + 0.6 * h(this.n + 2), r: 0.05 * k, feu: 0, frein: 3, monte: 0.35 }); }
    this.luire(p, 2.2 * k);
  }
  /** Ce qu'une balle arrache : quelques miettes de ce qu'elle touche, un peu de poussière. */
  eclat(p: P3, d: P3, m: string, k: number): void {
    for (let i = 0; i < 4 + 4 * k; i++) { const v = 1.5 + 3 * h(this.n + i); this.mettre({ p: [p[0] - d[0] * 0.05, p[1] - d[1] * 0.05 + 0.03, p[2] - d[2] * 0.05], v: [(-0.5 * d[0] + h(this.n + 1) - 0.5) * v, (0.5 + 0.6 * h(this.n + 2)) * v, (-0.5 * d[2] + h(this.n + 3) - 0.5) * v], vie: 0.35 + 0.35 * h(this.n + 5), r: 0.012 + 0.014 * k, feu: m === 'pierre' ? 0.12 : 0, frein: 1.5, monte: -9.81 }); }
    for (let i = 0; i < 3; i++) this.mettre({ p: [p[0] - d[0] * 0.08, p[1] + 0.05, p[2] - d[2] * 0.08], v: [-d[0] * 0.8 * h(this.n), 0.5 + 0.5 * h(this.n + 1), -d[2] * 0.8 * h(this.n)], vie: 0.6 + 0.5 * h(this.n + 2), r: 0.05 + 0.06 * k, feu: 0, frein: 3, monte: 0.3 });
  }
  /** La boule de feu s'ouvre, se refroidit, et devient une colonne de fumée. */
  explosion(p: P3, energie: number): void {
    const R = boule(energie), n = 64;
    for (let i = 0; i < n; i++) {
      // Réparties sur une boule : la moitié basse, arrêtée par le sol, repart vers le haut.
      const y = Math.abs(1 - (2 * (i + 0.5)) / n) * 0.9 + 0.05, a = i * 2.399, c = Math.sqrt(1 - y * y), v = R * (3.4 + 3.2 * h(i + this.n));
      this.mettre({ p: [p[0], p[1] + 0.1, p[2]], v: [Math.cos(a) * c * v, y * v, Math.sin(a) * c * v], vie: 1.6 + 2.6 * h(i * 3 + this.n), r: R * (0.11 + 0.1 * h(i * 7 + this.n)), feu: 0.32 + 0.4 * h(i * 5), frein: 5.5, monte: 0.5 * R * (0.4 + h(i * 11)) });
    }
    // Des étincelles, loin devant.
    for (let i = 0; i < 26; i++) { const a = i * 2.399 + 1, e = 0.25 + 1.1 * h(i + 90), v = R * (4 + 6 * h(i + 50)); this.mettre({ p: [p[0], p[1] + 0.1, p[2]], v: [Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v], vie: 0.7 + 0.9 * h(i + 20), r: 0.035, feu: 1.6, frein: 0.9, monte: -9.81 }); }
    this.luire([p[0], p[1] + 0.4 * R, p[2]], 34);
  }
  avancer(dt: number, vent: P3): void {
    this.eclair.force = this.eclair.force < 0.02 ? 0 : this.eclair.force * Math.exp(-dt * 13);
    for (let i = this.papiers.length - 1; i >= 0; i--) {
      const q = this.papiers[i]; if ((q.t += dt) > q.vie) { this.papiers.splice(i, 1); continue; }
      const k = Math.exp(-q.frein * dt), w = q.monte < 0 ? 0 : 1 - k;
      // Le frein amène le papier à la vitesse de l'air ; l'air chaud, lui, monte.
      q.v[0] = q.v[0] * k + vent[0] * w; q.v[1] = q.monte < 0 ? q.v[1] * k + q.monte * dt : q.v[1] * k + q.monte * w; q.v[2] = q.v[2] * k + vent[2] * w;
      for (let j = 0; j < 3; j++) q.p[j] += q.v[j] * dt;
    }
  }
  /** `oeil` : d'où l'on regarde ; un papier de fumée tout près de lui se replie, pour ne jamais boucher la vue. */
  montrer(dt: number, ici: P3, oeil: P3, traits: readonly { p: P3; v: P3; long: number }[], o: { jour: number; axiome: number; finesse: number }): void {
    const F = this.flammes, L = F.papiers; F.ici.set(...ici); for (const l of [F.langues, F.papiers, F.taches]) l.vider();
    for (const q of this.papiers) {
      const x = q.t / q.vie, chaud = q.feu ? Math.max(0, 1 - q.t / q.feu) : 0, r = q.monte < 0 ? q.r * (1 - x) : q.r * (0.4 + 0.6 * Math.min(1, q.t / 0.07) + 1.1 * x) * (1 - Math.max(0, (x - 0.55) / 0.45) ** 2);
      const pres = Math.hypot(q.p[0] - oeil[0], q.p[1] - oeil[1], q.p[2] - oeil[2]);
      L.mettre(q.p[0], q.p[1], q.p[2], q.q * 6.28 + q.t * (q.q - 0.5) * 1.6, chaud, chaud ? r : Math.min(r, 0.055 * Math.max(0, pres - 0.8)), q.q, 5);
    }
    for (const l of [F.langues, F.papiers, F.taches]) l.finir();
    F.montrer(dt, [0, 0], o.jour, o);
    const g = this.balles.geometry.getAttribute('position') as THREE.BufferAttribute, n = Math.min(TRAITS, traits.length); this.balles.visible = n > 0; if (!n) return;
    this.balles.position.set(...ici);
    for (let i = 0; i < n; i++) { const { p, v, long } = traits[i], s = Math.hypot(...v) || 1, l = Math.min(long, s * 0.012); g.setXYZ(i * 2, p[0] - ici[0], p[1] - ici[1], p[2] - ici[2]); g.setXYZ(i * 2 + 1, p[0] - ici[0] - (v[0] / s) * l, p[1] - ici[1] - (v[1] / s) * l, p[2] - ici[2] - (v[2] / s) * l); }
    g.needsUpdate = true; this.balles.geometry.setDrawRange(0, n * 2);
  }
}
