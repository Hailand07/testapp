import type { P3 } from '../style/pliage';
import { voler, type Matiere, type Objet } from './objets';

/**
 * Les balles en vol. Aucun affichage ici : elles suivent la même loi que tout ce que l'on lance (pesanteur, air, eau).
 * Elles vont si vite qu'une image leur fait parcourir dix mètres : on avance donc à petits pas, pour ne rien traverser.
 */
export interface Balle { o: Objet; p: P3; v: P3; /** Chemin parcouru (m). */ long: number }
export interface Champ {
  g: number;
  eau(x: number, z: number): number | null;
  touche(x: number, y: number, z: number): Matiere | 'corps' | null;
  /** Une balle arrive ici, avec cette énergie (J), venant de cette direction. */
  impact(x: number, y: number, z: number, m: Matiere | 'corps', energie: number, o: Objet, vers: P3): void;
}
/** Le pas (m), jusqu'où on les suit (m), et combien à la fois. */
const PAS = 0.09, LOIN = 420, PLUS = 90;
export class Tirs {
  readonly la: Balle[] = [];
  partir(o: Objet, p: P3, v: P3): void { if (this.la.length >= PLUS) this.la.shift(); this.la.push({ o, p: [...p], v: [...v], long: 0 }); }
  avancer(dt: number, c: Champ): void {
    for (let i = this.la.length - 1; i >= 0; i--) if (this.filer(this.la[i], dt, c)) this.la.splice(i, 1);
  }
  /** Rend vrai quand elle a fini sa course. */
  private filer(b: Balle, dt: number, c: Champ): boolean {
    const n = Math.max(1, Math.ceil((Math.hypot(...b.v) * dt) / PAS)); let eau: number | null = null;
    for (let k = 0; k < n; k++) {
      if (k % 12 === 0) eau = c.eau(b.p[0], b.p[2]);
      const a = b.long, [x, y, z] = b.p; voler(b.p, b.v, b.o, dt / n, c.g, eau !== null && y < eau); b.long = a + Math.hypot(b.p[0] - x, b.p[1] - y, b.p[2] - z);
      const m = c.touche(...b.p), s = Math.hypot(...b.v);
      if (m) { c.impact(...b.p, m, 0.5 * b.o.masse * s * s, b.o, [b.v[0] / (s || 1), b.v[1] / (s || 1), b.v[2] / (s || 1)]); return true; }
      if (b.long > LOIN || s < 12) return true;
    }
    return false;
  }
}
