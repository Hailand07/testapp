import * as THREE from 'three';
import { tombe, type Sac, type Sorte, type Trouvaille } from '../marcheur/sac';
import { besace } from '../style/armes';
import { Feuille, type Presse } from '../style/feuille';
import type { Etre } from '../style/marcheurs';
import { nuance, Pliage, type P3 } from '../style/pliage';
import type { Arbre } from './verdure';

/**
 * Ce que la terre offre autour de l'humain, et ce qu'il porte, dessinés. Ce qui est tombé d'un arbre vient de lui (`sac.ts`) : le même arbre, la même place.
 * Coordonnées de l'incarnation : x vers l'est, z vers le sud, en mètres.
 */
/** Jusqu'où l'on dessine, et combien de morceaux au plus. */
const LOIN = 16, PLUS: Record<Sorte, number> = { bois: 8, fruit: 10, pierre: 5, fibre: 3 };
/** Ce que l'on a pris repousse ou retombe après trente jours. */
const RETOUR = 30 * 86400;
const h = (i: number): number => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };

function branche(q: number): Pliage {
  const p = new Pliage(), bois = (_: number, k: number) => [0x6f5a45, 0x5d4a38, 0x7c6750][k % 3];
  p.membre([[-0.55, 0, 0], [-0.05, 0.03, 0.05 * (h(q) - 0.5)], [0.55, 0, 0.12 * (h(q + 1) - 0.5)]], [[0.026, 0.026], [0.021, 0.021], [0.009, 0.009]], bois, 5);
  p.membre([[-0.08, 0.02, 0], [0.12, 0.07, 0.17]], [[0.013, 0.013], [0.005, 0.005]], bois, 4);
  p.membre([[0.18, 0.02, 0], [0.33, 0.05, -0.12]], [[0.01, 0.01], [0.004, 0.004]], bois, 4);
  return p;
}
function boulette(r: number, q: number, c: number, plat = 1): Pliage {
  const p = new Pliage(), g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => [g.getX(i + k), g.getY(i + k) * plat, g.getZ(i + k)]), nuance(c, 0.86 + 0.26 * h(i + q)));
  return p;
}
function gerbe(): Pliage {
  const p = new Pliage();
  for (let k = 0; k < 7; k++) { const a = k * 0.9, d = 0.02 + 0.012 * (k % 3); p.membre([[-0.2, d * Math.cos(a), d * Math.sin(a)], [0.05, d * Math.cos(a), d * Math.sin(a)], [0.24, 3 * d * Math.cos(a), 3 * d * Math.sin(a)]], [[0.009, 0.004], [0.009, 0.004], [0.002, 0.002]], [0x9aa35a, 0xb3a866, 0x87954e][k % 3], 3, false); }
  return p;
}
const FAIRE: Record<Sorte, (q: number) => Pliage> = { bois: branche, fruit: (q) => boulette(0.042, q, [0xb5483a, 0xc4703a, 0xa83c44][q % 3]), pierre: (q) => boulette(0.075, q, 0x918b80, 0.72), fibre: gerbe };
const HAUTEUR: Record<Sorte, number> = { bois: 0.025, fruit: 0.034, pierre: 0.045, fibre: 0.03 };

interface Depouille { x: number; z: number; sac: Sac; f: Feuille }
export class Recoltes {
  /** Tout ce qui est à prendre alentour. */
  la: Trouvaille[] = [];
  private readonly pris = new Map<string, number>();
  private poses: Trouvaille[] = [];
  private readonly feuilles = new Map<Sorte, Feuille[]>();
  private readonly laisses: Depouille[] = [];
  private dos: Feuille | null = null; private plein = '';
  private bouchee: Feuille | null = null;
  private n = 0;
  constructor(private ou: THREE.Object3D, private presse: Presse) {}
  private feuille(p: Pliage): Feuille { return new Feuille(p, null, { ou: this.ou, presse: this.presse }); }

  /** Refait la liste de ce qui est près, et le montre. `heure` : horloge de sa vie (s). */
  regarder(x: number, z: number, arbres: readonly (Arbre & { x: number; z: number })[], fond: (x: number, z: number) => number, eau: (x: number, z: number) => number | null, heure: number): void {
    this.la = [];
    const loin = (t: { x: number; z: number }) => Math.hypot(t.x - x, t.z - z);
    for (const a of arbres) if (loin(a) < LOIN + 4) for (const t of tombe(a.cle, a.graine, a)) {
      const quand = this.pris.get(t.cle);
      if (quand !== undefined && heure - quand < RETOUR) continue;
      const q = { ...t, x: a.x + t.x, z: a.z + t.z };
      if (loin(q) < LOIN && eau(q.x, q.z) === null) this.la.push(q);
    }
    this.poses = this.poses.filter((t) => loin(t) < 200);
    for (const t of this.poses) if (loin(t) < LOIN) this.la.push(t);
    this.la.sort((a, b) => loin(a) - loin(b));
    for (const s of Object.keys(PLUS) as Sorte[]) {
      const l = this.la.filter((t) => t.sorte === s).slice(0, PLUS[s]), f = this.feuilles.get(s) ?? [];
      this.feuilles.set(s, f);
      while (f.length < l.length) f.push(this.feuille(FAIRE[s](f.length)));
      f.forEach((c, i) => {
        const t = l[i];
        c.groupe.visible = !!t;
        if (!t) return;
        const y = fond(t.x, t.z), d = 0.4, [co, si] = [Math.cos(t.cap), Math.sin(t.cap)];
        c.groupe.position.set(t.x, y + HAUTEUR[s], t.z); c.bas.value = y;
        // Une branche se couche sur la pente.
        const u = new THREE.Vector3(2 * d * co, fond(t.x + co * d, t.z - si * d) - fond(t.x - co * d, t.z + si * d), -2 * d * si).normalize();
        c.groupe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, new THREE.Vector3(0, 1, 0).addScaledVector(u, -u.y).normalize(), new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 1, 0)).normalize()));
      });
    }
    for (const d of this.laisses) d.f.groupe.visible = loin(d) < 80;
  }
  /** Ce que sa main atteint. */
  aPortee(x: number, z: number): Trouvaille | null { const t = this.la[0]; return t && Math.hypot(t.x - x, t.z - z) < 1.15 ? t : null; }
  prendre(t: Trouvaille, heure: number): void { this.la = this.la.filter((q) => q !== t); if (this.poses.includes(t)) this.poses = this.poses.filter((q) => q !== t); else this.pris.set(t.cle, heure); }
  poser(sorte: Sorte, x: number, z: number): void { this.n++; this.poses.push({ cle: `pose/${this.n}`, sorte, x: x + 0.25 * (h(this.n) - 0.5), z: z + 0.25 * (h(this.n + 7) - 0.5), cap: 6.28 * h(this.n + 3) }); }

  // --- Le sac sur le dos ---
  /** `pose` : couché, il l'a posé à côté de lui ; `ecart` : une cape l'écarte du dos. */
  porter(sac: Sac | null, e: Etre, corps: THREE.Object3D, pose: { x: number; y: number; z: number; cap: number } | null, bas: number, ecart = 0): void {
    if (!sac) { if (this.dos) this.dos.groupe.visible = false; return; }
    const k = Math.round(sac.plein * 12) / 12;
    const forme = `${k}/${ecart}`;
    if (!this.dos) { this.dos = this.feuille(besace(k, ecart)); this.plein = forme; }
    if (forme !== this.plein) { this.plein = forme; this.dos.maj(besace(k, ecart), 0, 0); }
    const g = this.dos.groupe;
    g.visible = true; this.dos.bas.value = bas;
    if (pose) { g.position.set(pose.x, pose.y + 0.2, pose.z); g.scale.setScalar(e.haut / 1.73); g.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.cap + 0.6); return; }
    const V = (q: P3) => new THREE.Vector3(...e.ou('spine_03', q)), o = V([0, 0, 0]);
    const [a, b] = [V([1, 0, 0]).sub(o).normalize(), V([0, 1, 0]).sub(o).normalize()];
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b))).premultiply(corps.quaternion);
    g.position.copy(o.applyQuaternion(corps.quaternion).add(corps.position)); g.scale.setScalar(e.haut / 1.73);
  }
  /** Le fruit que ses mains portent à sa bouche. */
  mordre(oui: boolean, e: Etre, corps: THREE.Object3D): void {
    if (!oui) { if (this.bouchee) this.bouchee.groupe.visible = false; return; }
    this.bouchee ??= this.feuille(FAIRE.fruit(1));
    const g = this.bouchee.groupe, [a, b] = [e.ou('middle_01_l'), e.ou('middle_01_r')];
    g.visible = true; g.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).applyQuaternion(corps.quaternion).add(corps.position); this.bouchee.bas.value = corps.position.y;
  }
  // --- Ce que laisse un mort ---
  laisser(sac: Sac, x: number, y: number, z: number): void {
    if (sac.vide) return;
    const f = this.feuille(besace(sac.plein));
    f.groupe.position.set(x + 0.7, y + 0.2, z + 0.3); f.bas.value = y; this.laisses.push({ x: x + 0.7, z: z + 0.3, sac, f });
  }
  sacLaisse(x: number, z: number): Sac | null { return this.laisses.find((d) => Math.hypot(d.x - x, d.z - z) < 1.4)?.sac ?? null; }
  vider(sac: Sac): void { const i = this.laisses.findIndex((d) => d.sac === sac); if (i >= 0 && sac.vide) { this.ou.remove(this.laisses[i].f.groupe); this.laisses.splice(i, 1); } }
}
