import * as THREE from 'three';
import { Feuille, type Presse } from '../style/feuille';
import { Pliage, nuance } from '../style/pliage';
import { Morceau } from './cuisson';
import { morceau } from './recoltes';

/** La viande au feu : une baguette plantée au bord du foyer, le morceau penché au-dessus. La loi est dans `cuisson.ts` ; ici, sa couleur dit où elle en est. */
const [DORE, NOIR] = [new THREE.Color(0x6a4028), new THREE.Color(0x191412)];
const PLUS = 4;
/** Des flammes, il ne reçoit qu'une part : il est au-dessus du bord, pas dedans. */
const BORD = 0.25;
interface Broche { m: Morceau; fx: number; fz: number; x: number; z: number; f: Feuille; baguette: number; signe: string }
export class Broches {
  readonly la: Broche[] = [];
  private n = 0;
  constructor(private ou: THREE.Object3D, private presse: Presse) {}
  autour(x: number, z: number): Broche[] { return this.la.filter((b) => Math.hypot(b.fx - x, b.fz - z) < 0.2); }
  peut(x: number, z: number): boolean { return this.autour(x, z).length < PLUS; }
  /** `fx`, `fz` : le foyer ; `cap` : le côté où se tient celui qui cuit. */
  poser(fx: number, fz: number, cap: number, y: number, masse: number, T: number): void {
    const pris = this.autour(fx, fz).map((b) => Math.atan2(b.z - fz, b.x - fx));
    let a = cap; for (let k = 0; k < 9 && pris.some((q) => Math.abs(Math.atan2(Math.sin(q - a), Math.cos(q - a))) < 0.45); k++) a = cap + (k % 2 ? -1 : 1) * Math.ceil((k + 1) / 2) * 0.55;
    const p = new Pliage(), g = morceau(this.n++, 0x7c1f1c);
    p.membre([[0.2, -0.04, 0], [0, 0.22, 0], [-0.2, 0.46, 0]], [[0.009, 0.009], [0.008, 0.008], [0.005, 0.005]], () => nuance(0x6d7444, 0.9), 4);
    const baguette = p.facettes.length, de = p.points.length;
    for (const [x, y0, z] of g.points) p.points.push([-0.16 + z * 0.75 - x * 0.35, 0.41 + x * 0.55 + z * 0.3, y0 * 1.5]);
    for (const t of g.facettes) p.facettes.push({ ...t, a: t.a + de, b: t.b + de, c: t.c + de });
    const f = new Feuille(p, null, { ou: this.ou, presse: this.presse }), [x, z] = [fx + Math.cos(a) * 0.5, fz + Math.sin(a) * 0.5];
    f.groupe.position.set(x, y, z); f.groupe.rotation.y = -a; f.bas.value = y;
    this.la.push({ m: new Morceau(masse, T), fx, fz, x, z, f, baguette, signe: '' });
  }
  /** Celui que sa main atteint et qui est prêt : cuit, ou déjà perdu. */
  pret(x: number, z: number): Broche | null { return this.la.find((b) => b.m.etat !== 'cru' && Math.hypot(b.x - x, b.z - z) < 1.7) ?? null; }
  oter(b: Broche): void {
    this.la.splice(this.la.indexOf(b), 1); this.ou.remove(b.f.groupe);
    b.f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
  avancer(monde: number, air: number, recu: (x: number, y: number, z: number) => number, x: number, z: number): void {
    for (const b of [...this.la]) {
      const y = b.f.groupe.position.y; b.m.avancer(monde, BORD * recu(b.fx, y + 0.3, b.fz), air);
      const l = Math.hypot(b.x - x, b.z - z); b.f.groupe.visible = l < 60; if (l > 300) { this.oter(b); continue; }
      const signe = `${Math.round(b.m.cuit * 8)}/${Math.round(b.m.noir * 8)}`; if (signe === b.signe) continue;
      b.signe = signe;
      b.f.repeindre((i, c) => { if (i >= b.baguette) c.lerp(DORE, 0.9 * b.m.cuit).lerp(NOIR, 0.92 * b.m.noir); });
    }
  }
}
