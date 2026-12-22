import * as THREE from 'three';
import { TraitsVivants } from '../visualisation/vues';
import type { Trajet } from './pourquoi';
import { R0 } from './relief';
import type { Lieu } from './univers';

/**
 * Le lieu qu'on interroge et le chemin de son eau, en traits comme le reste. Aucun calcul de loi ici : pourquoi.ts suit la pente.
 * Le chemin se déroule depuis le lieu, comme une goutte qui descend ; il n'est là que tant que l'œil des lois est ouvert.
 */
const SEGMENTS = 1600;
const DEROULE = 3;

export class Chemin {
  readonly traits = new TraitsVivants(SEGMENTS);
  private trajet: Trajet | null = null;
  private lieu: Lieu | null = null;
  private hauteur = 0;
  /** Direction de chaque point du chemin, sur le globe lisse. */
  private dir = new Float64Array(0);
  /** Longueur du chemin jusqu'à chaque point (m). */
  private longs = new Float64Array(0);
  private depuis = 0;
  fondu = 0;
  /** Traits montrés à la dernière image, pour mesurer. */
  nombre = 0;

  constructor(private readonly calme: boolean) {
    this.traits.alpha = 0;
  }

  /** `hauteur` : altitude du lieu, ou de l'eau qui le couvre. */
  montrer(lieu: Lieu | null, trajet: Trajet | null, hauteur: number): void {
    if (lieu !== this.lieu && lieu) this.depuis = 0;
    // On garde le tracé en s'effaçant : seul l'œil qui se ferme l'efface.
    if (!lieu) return void (this.lieu = null);
    [this.lieu, this.trajet, this.hauteur] = [lieu, trajet, hauteur];
    this.depart = lieu;
    const p = trajet?.points ?? new Float64Array(0);
    this.dir = new Float64Array(p.length);
    this.longs = new Float64Array(p.length / 3);
    for (let i = 0; i < p.length; i += 3) {
      const c = Math.cos(p[i]);
      this.dir[i] = c * Math.cos(p[i + 1]);
      this.dir[i + 1] = Math.sin(p[i]);
      this.dir[i + 2] = c * Math.sin(p[i + 1]);
      if (i) this.longs[i / 3] = this.longs[i / 3 - 1] + Math.hypot(this.dir[i] - this.dir[i - 3], this.dir[i + 1] - this.dir[i - 2], this.dir[i + 2] - this.dir[i - 1]) * R0;
    }
  }
  private depart: Lieu | null = null;

  maj(dt: number, o: { D: number; oeil: THREE.Vector3; camera: THREE.Camera; exageration: number; vue: Lieu; placer: (lat: number, lon: number, h: number) => THREE.Vector3 }): void {
    this.fondu += ((this.lieu ? 1 : 0) - this.fondu) * (this.calme ? 1 : 1 - Math.exp(-dt * 7));
    this.traits.alpha = this.fondu;
    this.nombre = 0;
    if (this.fondu < 0.01 || !this.depart) return;
    this.depuis += dt;
    this.traits.vider();
    const lever = o.D * 0.0025;
    const ici = o.placer(this.depart.latitude, this.depart.longitude, this.hauteur * o.exageration + lever);
    // Le lieu : un petit losange de taille constante, face à l'œil.
    const r = ici.distanceTo(o.oeil) * 0.009;
    const [x, y] = [0, 1].map((k) => new THREE.Vector3().setFromMatrixColumn(o.camera.matrixWorld, k).multiplyScalar(r));
    const coins = [x.clone(), y.clone(), x.clone().negate(), y.clone().negate()].map((c) => c.add(ici));
    for (let i = 0; i < 4; i++) this.traits.segment(coins[i], coins[(i + 1) % 4]);

    const p = this.trajet?.points;
    const n = p ? p.length / 3 : 0;
    if (p && n > 1) {
      const c = Math.cos(o.vue.latitude);
      const v = [c * Math.cos(o.vue.longitude), Math.sin(o.vue.latitude), c * Math.sin(o.vue.longitude)];
      const d = this.dir;
      const part = this.calme ? 1 : Math.min(1, this.depuis / DEROULE);
      const loin = (i: number) => Math.hypot(d[i] - v[0], d[i + 1] - v[1], d[i + 2] - v[2]) * R0;
      // Près de l'œil, chaque pas compte ; au loin, un point de temps en temps suffit. On traverse d'abord l'image, puis on file au bout.
      const montre = o.D * part + this.longs[n - 1] * part ** 3;
      let fin = n;
      while (fin > 2 && this.longs[fin - 1] > montre) fin = fin > 400 ? fin - 8 : fin - 1;
      let a = ici;
      let [u0, u1, u2] = [d[0], d[1], d[2]];
      for (let k = 1; k < fin && this.nombre < SEGMENTS - 8; k++) {
        const i = 3 * k;
        const ecart = Math.hypot(d[i] - u0, d[i + 1] - u1, d[i + 2] - u2) * R0;
        if (k < fin - 1 && ecart < 0.006 * Math.max(o.D, loin(i))) continue;
        const b = o.placer(p[i], p[i + 1], p[i + 2] * o.exageration + lever);
        this.traits.segment(a, b);
        this.nombre++;
        [a, u0, u1, u2] = [b, d[i], d[i + 1], d[i + 2]];
      }
    }
    this.traits.envoyer();
  }
}
