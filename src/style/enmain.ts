import * as THREE from 'three';
import { Montage } from '../marcheur/assemblage';
import { assembler, Forme, NEUVE, ORAGE_VIF, PILES, type Finition, type NomDessin } from './arsenal';
import { Feuille, type Presse } from './feuille';
import { RECHARGE, TENUES, type Maintien } from './maintien';
import { FEU, mouvement, rechargement, REPOS, type Pose } from './mecanisme';
import type { P3 } from './pliage';

/** Une arme de l'atelier, tenue par quelqu'un (VISION §7 quinquies) : ses pièces mobiles bougent, le chargeur suit la main, l'étui saute. */
const AXES = { x: new THREE.Vector3(1, 0, 0), z: new THREE.Vector3(0, 0, 1) }, INSTANTS = [0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8];
const bouge = (p: Pose) => !!(p.d[0] || p.d[1] || p.d[2] || p.a) || p.s !== 1;
/** Ce que le coup et le rechargement déplacent ; le reste ne fait qu'un. */
const mobile = (n: NomDessin, nom: string) => INSTANTS.some((f) => bouge(mouvement(n, nom, f, 1, 1)) || bouge(mouvement(n, nom, f, 0, 0)) || bouge(rechargement(n, nom, f)));
const EJECTE: Partial<Record<NomDessin, number>> = { pistolet: 0.04, mitraillette: 0.115, assaut: 0.12, fusil: 0.06, precision: 0.06 };
/** À la ceinture, du cuir : l'étui d'une arme courte, moulé sur elle (dans son repère), et la poche où attendent les chargeurs ou les cartouches. */
const CUIR: Partial<Record<NomDessin, [[number, number][], number]>> = {
  pistolet: [[[0.022, 0.09], [0.158, 0.088], [0.162, 0.05], [0.1, 0.034], [0.082, -0.012], [0.03, -0.014], [0.026, 0.03]], 0.0185],
  barillet: [[[0.02, 0.09], [0.24, 0.088], [0.244, 0.05], [0.11, 0.034], [0.092, -0.016], [0.026, -0.016], [0.02, 0.03]], 0.024],
};
interface Partie { nom: string; rang: number; f: Feuille; pas: number }

export class EnMain {
  readonly M: Montage; readonly nom: string;
  /** Où en est le coup, et le rechargement : de 0 à 1, −1 au repos. */
  phase = -1; recharge = -1; private avant = 0; private plein = false;
  private parties: Partie[] = [];
  private cuirs: { ou: 'etui' | 'poche'; f: Feuille }[] = [];
  private eclat: Feuille; private etuis: { f: Feuille; p: THREE.Vector3; v: THREE.Vector3; t: number; r: number }[] = []; private prochain = 0; private aEjecter = false;
  /** Où elle est dans le monde. */
  readonly p = new THREE.Vector3(); readonly q = new THREE.Quaternion();
  constructor(private ou: THREE.Object3D, readonly n: NomDessin, fin: Finition = NEUVE, presse?: Presse) {
    const a = assembler(n, fin), rangs = new Map<string, number>(), fixe = new Forme(fin); this.nom = a.nom; this.M = new Montage(n, a.pieces.map((p) => p.nom), fin.metal);
    const faire = (f: Forme) => new Feuille(f, null, { ou, presse });
    for (const p of a.pieces) {
      const rang = rangs.get(p.nom) ?? 0; rangs.set(p.nom, rang + 1);
      if (mobile(n, p.nom)) this.parties.push({ nom: p.nom, rang, f: faire(p.forme), pas: p.nom === 'les cartouches' && n in PILES ? (p.forme.facettes.length / PILES[n as keyof typeof PILES].n) * 3 : 0 }); else fixe.ajouter(p.forme);
    }
    this.parties.push({ nom: '', rang: 0, f: faire(fixe), pas: 0 });
    const cuir = CUIR[n]; if (cuir) {
      const [F, z] = cuir, x = F[1][0], etui = new Forme(NEUVE).plaque(F, z, 'cuir', { b: 0.004 }).plaque([[0.005, 0.078], [0.03, 0.078], [0.03, 0.05], [0.005, 0.05]], 0.003, 'cuir', { z: -z - 0.002, ton: 0.8 }).plaque([[-0.045, 0.074], [0.05, 0.074], [0.05, 0.05], [-0.045, 0.05]], 0.0025, 'cuir', { z: -z - 0.003, ton: 1.15 }).vis(0.042, 0.062, z, 0.004).vis(x - 0.02, 0.07, z, 0.003);
      const poche = new Forme(NEUVE).plaque([[-0.032, 0.02], [0.032, 0.02], [0.03, -0.085], [0.022, -0.095], [-0.022, -0.095], [-0.03, -0.085]], 0.015, 'cuir', { b: 0.004 }).plaque([[-0.034, 0.036], [0.034, 0.036], [0.034, 0.03], [0.026, 0.0], [0, -0.016], [-0.026, 0.0], [-0.034, 0.03]], 0.0025, 'cuir', { z: -0.0175, ton: 1.2 }).vis(0, -0.004, -0.02, 0.0045);
      this.cuirs = [{ ou: 'etui', f: faire(etui) }, { ou: 'poche', f: faire(poche) }];
    }
    const e = new Forme(NEUVE); for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * Math.PI, b = a + 0.28, L = 0.09 + 0.06 * (k % 3), r = (q: number): P3 => [0, 0.008 * Math.sin(q), 0.008 * Math.cos(q)]; e.tendre([[r(a), r(b), [0, 0, 0]], [[L, L * 0.42 * Math.sin(a), L * 0.42 * Math.cos(a)]]], ORAGE_VIF[k % 3]); } this.eclat = new Feuille(e, null, { ou, presse });
    this.etuis = Array.from({ length: 6 }, () => ({ f: faire(new Forme(NEUVE).tourner([[-0.014, 0.005], [0.01, 0.005], [0.014, 0.004]], 0, 'laiton', { n: 6, ame: 0.8 })), p: new THREE.Vector3(), v: new THREE.Vector3(), t: 9, r: 0 }));
    this.eclat.groupe.visible = false; for (const x of this.etuis) x.f.groupe.visible = false;
  }
  private get tout(): Feuille[] { return [...this.parties.map((p) => p.f), this.eclat, ...this.etuis.map((e) => e.f), ...this.cuirs.map((x) => x.f)]; }
  montrer(oui: boolean): void { for (const p of this.parties) p.f.groupe.visible = oui; for (const x of this.cuirs) x.f.groupe.visible = oui; if (!oui) this.eclat.groupe.visible = false; }
  jeter(): void { for (const f of this.tout) { this.ou.remove(f.groupe); f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); } }

  /** Entre deux coups : ce que dure le geste. Une arme lente laisse le temps de tirer sa culasse. */
  get duree(): number { return Math.max(this.M.tir.cadence, 0.1); }
  get prete(): boolean { return this.phase < 0 && this.recharge < 0; }
  /** Un appui sur la détente. Rend vrai si le coup part, ou ce qui l'en empêche. */
  tirer(): { part: boolean; dit?: string } {
    const c = (this.avant = this.M.tires, this.M.tirer()); this.phase = c.part ? 0 : -1; this.plein = c.part; this.aEjecter = c.part && this.n in EJECTE;
    return { part: c.part, dit: c.souci?.dit };
  }
  avancer(dt: number, sol: number): void {
    if (this.phase >= 0) {
      this.phase += dt / this.duree; if (this.aEjecter && this.phase >= (this.M.tir.cadence > 0.8 ? 0.5 : 0.33)) { this.aEjecter = false; this.ejecter(); }
      if (this.M.coincee && this.phase > 0.34) this.phase = 0.34; else if (this.phase >= 1) this.phase = -1;
    }
    if (!this.M.coincee && this.phase === 0.34) this.phase = -1;
    for (const e of this.etuis) {
      e.t += dt; e.f.groupe.visible = e.t < 4; if (!e.f.groupe.visible) continue;
      if (e.p.y > sol + 0.006 || e.v.y > 0) { e.v.y -= 9.81 * dt; e.p.addScaledVector(e.v, dt); e.r += dt * 17; if (e.p.y < sol + 0.006) { e.p.y = sol + 0.006; e.v.set(e.v.x * 0.45, e.v.y < -0.8 ? -0.3 * e.v.y : 0, e.v.z * 0.45); } e.f.groupe.rotation.set(0, e.r * 0.7, e.r); }
      e.f.groupe.position.copy(e.p); e.f.bas.value = sol;
    }
  }
  private ejecter(): void { const e = this.etuis[this.prochain++ % this.etuis.length]; e.t = 0; e.p.set(EJECTE[this.n]!, 0.09, 0.02).applyQuaternion(this.q).add(this.p); e.v.set(-0.4, 1.7, 1.5 + 0.5 * Math.sin(this.prochain * 7)).applyQuaternion(this.q); }
  /** Un point de l'arme, dans le monde. */
  point(x: number, y: number, z = 0): THREE.Vector3 { return new THREE.Vector3(x, y, z).applyQuaternion(this.q).add(this.p); }
  get bouche(): THREE.Vector3 { const [x, y] = TENUES[this.n].bouche; return this.point(x, y); }

  /** La met là où les mains la tiennent. `la`, `cap` : la place du corps ; `sol` : ce qui reçoit son ombre. */
  placer(m: Maintien, la: THREE.Vector3, cap: number, sol: number): void {
    const { n, M } = this, C = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cap), g = new THREE.Vector3(), f = this.recharge, R = RECHARGE[TENUES[n].longue ? 'longue' : 'courte'];
    this.p.copy(m.p).applyQuaternion(C).add(la); this.q.copy(m.q).premultiply(C);
    for (const x of this.cuirs) { const G = x.f.groupe, k = m.ceinture[x.ou]; G.position.copy(k.p).applyQuaternion(C).add(la); G.quaternion.copy(k.q).premultiply(C); x.f.bas.value = sol; }
    for (const { nom, rang, f: feuille, pas } of this.parties) {
      const G = feuille.groupe, chargeur = TENUES[n].chargeur && (nom === 'le chargeur' || (nom === 'les cartouches' && n !== 'barillet'));
      let p: Pose = nom ? mouvement(n, nom, this.phase >= 0 && this.plein ? this.phase : 0, this.phase >= 0 ? this.avant : M.tires, rang) : REPOS;
      G.visible = true;
      if (f >= 0 && nom) p = chargeur ? { ...REPOS, d: [0, R.prend ? 0 : -9.81 * 0.5 * (Math.max(0, f - R.sort) * 2.4) ** 2 * +(f < R.entre - 0.24), 0] } : TENUES[n].chargeur && !TENUES[n].verrou ? rechargement(n, nom, Math.min(1, Math.max(0, 0.7 + (f - R.arme + 0.06) * 1.8)), M.tires) : rechargement(n, nom, f, M.tires);
      const c = p.axe === 'z' ? new THREE.Vector3(p.c[0], p.c[1], 0) : new THREE.Vector3(0, p.c[0], p.c[1]);
      G.quaternion.setFromAxisAngle(AXES[p.axe], p.a); G.position.copy(c).applyQuaternion(G.quaternion).negate().add(c).add(g.set(p.d[0] + p.s0 * (1 - p.s), p.d[1], p.d[2])); G.scale.x = p.s;
      if (pas) { const P = PILES[n as keyof typeof PILES], k = f >= 0 && f > R.sort ? P.n : Math.min(P.n, M.restent), u = P.n - k; for (const q of G.children) (q as THREE.Mesh).geometry.setDrawRange(0, k * pas); G.position.x -= u * P.x; G.position.y -= u * P.y; }
      G.position.applyQuaternion(this.q).add(this.p); G.quaternion.premultiply(this.q); feuille.bas.value = sol;
      if (chargeur && f >= 0 && !R.prend && f > R.sort && f < R.entre - 0.24 && G.position.y < sol + 0.05) G.visible = false;
      if (chargeur && m.enMain && !TENUES[n].longue) { G.position.copy(m.chargeur.p).applyQuaternion(C).add(la); G.quaternion.copy(m.chargeur.q).premultiply(C); } else if (chargeur && m.enMain) {
        // Dans la main gauche, le chargeur garde l'inclinaison de l'arme, et la suit jusqu'à son logement.
        const [x, y, z] = TENUES[n].charge, k = Math.max(0, 1 - Math.min(Math.abs(f - R.entre), R.prend ? Math.abs(f - R.sort) : 9) / 0.06), prise = m.gauche.clone().applyQuaternion(C).add(la).sub(new THREE.Vector3(x, y, z).applyQuaternion(this.q)); G.position.lerp(prise.add(G.position).sub(this.p), 1 - k);
      }
    }
    const vf = this.plein && this.phase >= FEU && this.phase * this.duree < FEU * this.duree + 0.05, E = this.eclat.groupe; E.visible = vf; if (vf) { E.position.copy(this.bouche); E.quaternion.copy(this.q).multiply(new THREE.Quaternion().setFromAxisAngle(AXES.x, this.avant * 1.7)); E.scale.setScalar((TENUES[n].longue ? 1.3 : 0.9) * (0.8 + 0.4 * ((this.avant * 0.37) % 1))); }
  }
}
