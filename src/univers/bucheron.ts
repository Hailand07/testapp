import * as THREE from 'three';
import { Feuille, type Presse } from '../style/feuille';
import { nuance, Pliage, type P3 } from '../style/pliage';

/**
 * L'arbre que l'on abat : l'entaille qui s'ouvre, la chute, et la souche. Il tombe comme un pendule renversé : lent d'abord, puis de plus en plus vite.
 */
const h = (i: number): number => { const s = Math.sin(i * 45.3 + 2.7) * 43758.5453; return s - Math.floor(s); };
/** Accélération de l'angle (rad/s²) d'un tronc de cette hauteur, sous cette pesanteur : 3 g sin θ / 2 h. */
export const bascule = (angle: number, haut: number, g: number): number => (1.5 * g * Math.sin(angle)) / Math.max(1, haut);
function souche(r: number, q: number): Pliage {
  const p = new Pliage(), n = 7, rang = (y: number, k: number): P3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [Math.cos(a) * r * k, y + (y > 0.2 ? 0.05 * Math.sin(a + q) : 0), Math.sin(a) * r * k]; });
  p.tendre([rang(-0.15, 1.35), rang(0.12, 1.05), rang(0.45, 1)], (i, k) => nuance(0x6b5138, 0.85 + 0.3 * h(i * 7 + k + q)), [false, false]);
  p.tendre([rang(0.45, 1), rang(0.47, 0.45), [[0, 0.5, 0]]], (i, k) => nuance(i ? 0xcfa873 : 0xdcb983, 0.92 + 0.14 * h(i * 3 + k + q)), [false, false]);
  return p;
}
function entaille(): Pliage {
  const p = new Pliage(), A: P3[] = [[0, 0.5, 0.5], [0, 0.5, -0.5], [0, -0.5, -0.5], [0, -0.5, 0.5]], f: P3[] = [[-1, 0, 0.35], [-1, 0, -0.35]];
  p.pan([A[0], A[1], f[1], f[0]], 0xe0bf8a); p.pan([A[3], A[2], f[1], f[0]], 0xc99f68); return p;
}
interface Chute { f: Feuille; x: number; y: number; z: number; axe: THREE.Vector3; angle: number; vite: number; haut: number; repos: number; fini: () => void; pente: number; heurte: boolean }
export class Bucheron {
  private readonly chutes: Chute[] = [];
  private readonly souches: { f: Feuille; x: number; z: number; cle: string }[] = [];
  private readonly coups = new Map<string, number>();
  private trou: Feuille | null = null; private ouvert = '';
  constructor(private ou: THREE.Object3D, private presse: Presse) {}
  /** Un coup de plus sur cet arbre ; rend vrai quand il cède. `vers` : d'où vient la hache. */
  frapper(cle: string, faut: number, a: { x: number; y: number; z: number; r: number }, vers: { x: number; z: number }): boolean {
    const n = (this.coups.get(cle) ?? 0) + 1; this.coups.set(cle, n);
    this.trou ??= new Feuille(entaille(), null, { ou: this.ou, presse: this.presse });
    const k = Math.min(1, n / faut), g = this.trou.groupe, d = Math.hypot(vers.x - a.x, vers.z - a.z) || 1, [ux, uz] = [(vers.x - a.x) / d, (vers.z - a.z) / d];
    g.visible = true; g.position.set(a.x + ux * a.r * 1.02, a.y, a.z + uz * a.r * 1.02); g.rotation.set(0, Math.atan2(-uz, ux), 0); g.scale.set(a.r * 1.5 * k, 0.08 + 0.16 * k, a.r * 1.7); this.ouvert = cle;
    if (n < faut) return false;
    this.coups.delete(cle); g.visible = false; this.ouvert = '';
    return true;
  }
  /** Il cède : il part à l'opposé de l'entaille. `pente` : ce que le sol monte dans ce sens. */
  tomber(cle: string, m: { plis: Pliage; feuille: number }, a: { x: number; y: number; z: number; r: number; h: number }, sens: { x: number; z: number }, pente: number, fini: () => void): void {
    const f = new Feuille(m.plis, null, { ou: this.ou, presse: this.presse, teinte: (i) => (m.plis.facettes[i].matiere === 'ecorce' ? null : nuance(m.feuille, 0.82 + 0.36 * h(i))) });
    f.groupe.position.set(a.x, a.y, a.z); f.bas.value = a.y;
    this.chutes.push({ f, x: a.x, y: a.y, z: a.z, axe: new THREE.Vector3(sens.z, 0, -sens.x), angle: 0.03, vite: 0.02, haut: a.h, repos: 0, fini, pente, heurte: false });
    const s = new Feuille(souche(a.r, cle.length), null, { ou: this.ou, presse: this.presse }); s.groupe.position.set(a.x, a.y, a.z); s.bas.value = a.y; this.souches.push({ f: s, x: a.x, z: a.z, cle });
    if (this.souches.length > 24) this.ou.remove(this.souches.shift()!.f.groupe);
  }
  /** Rend l'endroit où une cime vient de toucher le sol. */
  avancer(dt: number, g: number, moi: { x: number; z: number }): { x: number; z: number; haut: number } | null {
    let choc: { x: number; z: number; haut: number } | null = null;
    for (const c of [...this.chutes]) {
      const fin = Math.PI / 2 - Math.atan(c.pente) - 0.06;
      if (!c.heurte) {
        c.vite += bascule(c.angle, c.haut, g) * dt; c.angle += c.vite * dt;
        // Les branches amortissent : il rebondit à peine.
        if (c.angle >= fin) { c.angle = fin; if (c.vite > 0.25) { c.vite *= -0.12; if (!c.repos) choc = { x: c.x - c.axe.z * c.haut * 0.7, z: c.z + c.axe.x * c.haut * 0.7, haut: c.haut }; c.repos = 0.001; } else c.heurte = true; }
      }
      if (c.repos > 0) c.repos += dt;
      c.f.groupe.quaternion.setFromAxisAngle(c.axe, c.angle);
      // Débité : il se replie sur lui-même, et il reste du bois.
      const k = Math.min(1, Math.max(0, (c.repos - 1.6) / 0.7)); c.f.groupe.scale.setScalar(Math.max(0.001, 1 - k * k));
      if (k >= 1) { this.ou.remove(c.f.groupe); this.chutes.splice(this.chutes.indexOf(c), 1); c.fini(); }
    }
    for (const s of this.souches) s.f.groupe.visible = Math.hypot(s.x - moi.x, s.z - moi.z) < 90;
    if (this.trou && this.ouvert) this.trou.groupe.visible = Math.hypot(this.trou.groupe.position.x - moi.x, this.trou.groupe.position.z - moi.z) < 40;
    return choc;
  }
  get enCours(): boolean { return this.chutes.length > 0; }
}
