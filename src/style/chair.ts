import * as THREE from 'three';
import { Feuille, type Presse } from './feuille';
import type { Etre } from './marcheurs';
import { nuance, Pliage, type P3 } from './pliage';
import { LEVRES, PEAU } from './squelette';

/**
 * Ce que la vie et la mort écrivent sur un corps : la pâleur, le froid, le sang, la buée, et la dépouille qui reste (VISION §7.1 bis).
 * Tout est en papier plié, à sa vraie place et à sa vraie mesure ; rien n'est ajouté pour l'effet. Aucune loi ici : on montre ce que `marcheur/humain.ts` calcule.
 */
const h = (i: number): number => { const s = Math.sin(i * 53.17 + 2.9) * 43758.5453; return s - Math.floor(s); };
export const SANG = 0x4f0b0a;
const [BLEME, BLEU, ROUGE, FRAIS, CLOQUE] = [0xb9ada0, 0x5f6f8c, 0xa8402c, SANG, 0x9c2f1c].map((c) => new THREE.Color(c));
/** Ce que l'on voit de lui, de 0 à 1 ; `sang` : combien chaque os en porte. */
export interface Mine { pale: number; bleu: number; rouge: number; mouille: number; /** Peau brûlée. */ cuit?: number; sang: Record<string, number> }

/** Le sang coule d'un seul tenant : une tache a des bords, elle ne parsème pas. De 0 à 1, sans saut d'une facette à sa voisine. */
const coulee = (x: number, y: number, z: number): number => 0.5 + 0.22 * Math.sin(31 * x + 9 * y + 1.3) + 0.17 * Math.sin(27 * z - 13 * y + 4.1) + 0.11 * Math.sin(47 * (x + z) + 6 * y);

/** Peint son état sur une feuille faite de ce corps. */
export function peindre(f: Feuille, e: Etre, m: Mine): void {
  const { genres, porteur, mv, tris, p: repos } = e.corps, { pliage: p } = e;
  const plaies = Object.entries(m.sang).filter(([, q]) => q > 0).map(([os, q]) => ({ i: mv.os.indexOf(os), q, la: e.ou(os) }));
  f.repeindre((i, c) => {
    if (i < genres.length) {
      if (genres[i] === PEAU || genres[i] === LEVRES) {
        const k = genres[i] === LEVRES ? 1.6 : 1;
        c.lerp(BLEME, Math.min(0.7, 0.42 * m.pale * k)).lerp(BLEU, Math.min(0.75, 0.38 * m.bleu * k)).lerp(ROUGE, 0.25 * m.rouge);
      }
      // La peau brûlée : rouge vif sur les bords, noire au milieu, par plaques.
      if (m.cuit && genres[i] !== PEAU && genres[i] !== LEVRES) c.multiplyScalar(1 - 0.55 * Math.min(1, m.cuit * 1.5));
      else if (m.cuit) {
        const [X, Y, Z] = [0, 1, 2].map((k) => (repos[tris[i * 3] * 3 + k] + repos[tris[i * 3 + 1] * 3 + k] + repos[tris[i * 3 + 2] * 3 + k]) / 3), q = m.cuit * 1.15 - coulee(X * 0.7, Y * 0.7, Z * 0.7) + (Y < 0.9 ? 0.12 : 0);
        if (q > 0.16) c.set(0x1c1512); else if (q > -0.04) c.lerp(CLOQUE, 0.75).multiplyScalar(0.85 + 0.3 * h(i + 3));
      }
      for (const x of plaies) if (x.i === porteur[i]) {
        const [X, Y, Z] = [0, 1, 2].map((k) => (repos[tris[i * 3] * 3 + k] + repos[tris[i * 3 + 1] * 3 + k] + repos[tris[i * 3 + 2] * 3 + k]) / 3);
        if (coulee(X, Y, Z) < x.q) c.copy(FRAIS).multiplyScalar(0.85 + 0.3 * h(i + 7));
      }
      return;
    }
    c.multiplyScalar(1 - 0.38 * m.mouille - 0.55 * Math.min(1, (m.cuit ?? 0) * 1.5));
    // Une étoffe boit le sang de ce qu'elle touche.
    const t = p.facettes[i], [x, y, z] = [0, 1, 2].map((k) => (p.points[t.a][k] + p.points[t.b][k] + p.points[t.c][k]) / 3);
    for (const w of plaies) if (Math.hypot(x - w.la[0], y - w.la[1], z - w.la[2]) < 0.07 + 0.2 * w.q * (0.4 + 1.2 * coulee(x, y, z))) c.copy(FRAIS).multiplyScalar(0.7 + 0.3 * h(i + 3));
  });
}

/** Une tache plate, au bord irrégulier : une flaque d'un mètre de rayon, que l'on met à sa taille. */
function tache(graine: number, n: number): Pliage {
  const p = new Pliage(), c = p.point([0, 0.012, 0]);
  const bord = Array.from({ length: n }, (_, j) => { const a = (j / n) * 2 * Math.PI, r = 0.72 + 0.5 * h(graine + j); return p.point([Math.cos(a) * r, 0, Math.sin(a) * r]); });
  bord.forEach((a, j) => p.tri(c, bord[(j + 1) % n], a, nuance(SANG, 0.8 + 0.35 * h(graine + j + 40))));
  return p;
}
/** Un petit papier froissé : l'haleine qui se voit dans l'air froid. */
function bouffee(): Pliage {
  const p = new Pliage(), g = new THREE.OctahedronGeometry(1, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => [g.getX(i + k), g.getY(i + k), g.getZ(i + k)]), nuance(0xc4cace, 0.93 + 0.1 * h(i)));
  return p;
}
/** L'éclat d'os d'une fracture ouverte. */
function eclat(): Pliage {
  const p = new Pliage();
  p.membre([[0, 0, 0], [0.008, -0.035, 0.03], [0.014, -0.05, 0.062]], [[0.013, 0.013], [0.011, 0.01], [0.002, 0.002]], () => 0xe6dcc4, 4, false);
  return p;
}

const HAUT = new THREE.Vector3(0, 1, 0);
/** Au-delà, les taches les plus anciennes sèchent et s'effacent. */
const GOUTTES = 70, DEPOUILLES = 4;
/** Un litre versé couvre près d'un demi-mètre carré, d'un millimètre ou deux d'épaisseur. */
const rayon = (litres: number): number => Math.sqrt((0.45 * litres) / Math.PI);

export class Traces {
  private readonly gouttes: { f: Feuille; r: number }[] = [];
  private suite = 0;
  private flaque: { f: Feuille; litres: number; x: number; z: number } | null = null;
  private readonly depouilles: { f: Feuille; x: number; z: number; age: number }[] = [];
  private readonly souffles: { f: Feuille; t: number; v: THREE.Vector3 }[] = [];
  private os: Feuille | null = null;
  constructor(private readonly ou: THREE.Object3D, private readonly presse: Presse) {}

  private poser(f: Feuille, x: number, y: number, z: number, normale: P3, r: number): void {
    f.groupe.position.set(x, y + 0.004, z); f.groupe.scale.set(r, 1, r);
    f.groupe.quaternion.setFromUnitVectors(HAUT, new THREE.Vector3(...normale));
  }
  /** Le sang tombe ici : par gouttes s'il marche, en flaque s'il reste là. */
  verser(x: number, y: number, z: number, normale: P3, litres: number): void {
    const f = this.flaque;
    if (f && Math.hypot(f.x - x, f.z - z) < 0.45) {
      f.litres += litres; const r = Math.max(0.02, rayon(f.litres)); f.f.groupe.scale.set(r, 1, r);
      return;
    }
    if (f) {
      this.gouttes.push({ f: f.f, r: 0 });
      if (this.gouttes.length > GOUTTES) this.jeter(this.gouttes.shift()!.f);
    }
    const n = new Feuille(tache(this.suite * 17, 7 + (this.suite % 4)), null, { ou: this.ou, presse: this.presse, sol: 1e-3 });
    this.suite++;
    this.flaque = { f: n, litres, x, z }; this.poser(n, x, y, z, normale, Math.max(0.02, rayon(litres)));
  }
  /** L'air qu'il souffle, à cette bouche et dans cette direction. */
  souffler(bouche: THREE.Vector3, devant: THREE.Vector3): void {
    let s = this.souffles.find((q) => q.t >= 1);
    if (!s) { if (this.souffles.length > 11) return; s = { f: new Feuille(bouffee(), null, { ou: this.ou, presse: this.presse, sol: 1e-3 }), t: 0, v: new THREE.Vector3() }; this.souffles.push(s); }
    s.t = 0; s.f.groupe.position.copy(bouche); s.v.copy(devant).multiplyScalar(0.5 + 0.3 * Math.random()).add(new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.12 + 0.1 * Math.random(), (Math.random() - 0.5) * 0.16));
    s.f.groupe.rotation.set(Math.random() * 6, Math.random() * 6, 0);
  }
  /** L'os sorti de sa jambe, à cet endroit du corps ; `null` : il n'y en a pas. */
  fracture(corps: THREE.Object3D | null, la: P3): void {
    if (!corps) { if (this.os) this.os.groupe.visible = false; return; }
    this.os ??= new Feuille(eclat(), null, { ou: this.ou, presse: this.presse, sol: 1e-3 });
    this.os.groupe.visible = corps.visible;
    this.os.groupe.quaternion.copy(corps.quaternion);
    this.os.groupe.position.set(...la).applyQuaternion(corps.quaternion).add(corps.position);
  }
  /** Son corps reste où il est tombé. */
  laisser(f: Feuille, e: Etre, m: Mine): void {
    const p = new Pliage(); p.points.push(...e.pliage.points.map((q): P3 => [...q])); p.facettes.push(...e.pliage.facettes);
    const d = new Feuille(p, null, { ou: this.ou, presse: this.presse });
    d.groupe.position.copy(f.groupe.position); d.groupe.quaternion.copy(f.groupe.quaternion); d.bas.value = f.bas.value;
    peindre(d, e, m);
    this.depouilles.push({ f: d, x: d.groupe.position.x, z: d.groupe.position.z, age: 0 });
    if (this.depouilles.length > DEPOUILLES) this.jeter(this.depouilles.shift()!.f);
    this.flaque = this.flaque && (this.gouttes.push({ f: this.flaque.f, r: 0 }), null);
  }
  get morts(): number { return this.depouilles.length; }
  private jeter(f: Feuille): void {
    this.ou.remove(f.groupe);
    f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
  /** `monde` : secondes de l'horloge du monde ; il ne reste rien d'un corps au bout d'un an. */
  avancer(dt: number, monde: number, x: number, z: number, loin: number): void {
    for (const s of this.souffles) {
      s.t = Math.min(1, s.t + dt / 1.3); s.f.groupe.visible = s.t < 1;
      s.f.groupe.position.addScaledVector(s.v, dt); s.v.multiplyScalar(Math.exp(-dt * 1.8));
      s.f.groupe.scale.setScalar(Math.max(1e-4, 0.005 + 0.024 * Math.sin(Math.PI * Math.sqrt(s.t))));
    }
    for (const d of [...this.depouilles]) {
      d.age += monde; d.f.groupe.visible = Math.hypot(d.x - x, d.z - z) < loin;
      if (d.age > 365.25 * 86400) { this.jeter(d.f); this.depouilles.splice(this.depouilles.indexOf(d), 1); }
    }
    for (const g of this.gouttes) g.f.groupe.visible = Math.hypot(g.f.groupe.position.x - x, g.f.groupe.position.z - z) < loin;
  }
  /** Le relief s'est affiné : tout se repose dessus. */
  reposer(sol: (x: number, z: number) => number): void {
    for (const f of [...this.gouttes.map((g) => g.f), ...(this.flaque ? [this.flaque.f] : [])]) { const p = f.groupe.position; p.y = sol(p.x, p.z) + 0.004; }
    for (const d of this.depouilles) d.f.groupe.position.y = sol(d.x, d.z);
  }
}
