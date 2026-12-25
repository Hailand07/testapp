import * as THREE from 'three';
import { Montage } from '../marcheur/assemblage';
import { assembler, Forme, NEUVE, ORAGE_VIF, PILES, type Finition, type NomDessin } from './arsenal';
import { Feuille, type Presse } from './feuille';
import { RECHARGE, TENUES, type Maintien } from './maintien';
import { chambres, type Courte } from './maniement';
import { culasse, J, PUITS } from './recharge';
import { FEU, glissee, mouvement, rechargement, REPOS, type Pose } from './mecanisme';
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
  /** La cartouche entre ses doigts, quand il en glisse une dans le barillet. */ private balle: Feuille;
  private eclat: Feuille; private etuis: { f: Feuille; p: THREE.Vector3; v: THREE.Vector3; t: number; r: number }[] = []; private prochain = 0; private aEjecter = false;
  /** Où elle est dans le monde. */
  readonly p = new THREE.Vector3(); readonly q = new THREE.Quaternion();
  constructor(private ou: THREE.Object3D, readonly n: NomDessin, fin: Finition = NEUVE, private presse?: Presse) {
    const a = assembler(n, fin), rangs = new Map<string, number>(), fixe = new Forme(fin); this.nom = a.nom; this.M = new Montage(n, a.pieces.map((p) => p.nom), fin.metal);
    this.cartouches = a.pieces.find((p) => p.nom === 'les cartouches')?.forme.facettes.length ?? 0; const faire = (f: Forme) => new Feuille(f, null, { ou, presse });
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
    this.balle = faire(new Forme(NEUVE).tourner([[-0.017, 0.0055], [0.008, 0.0055]], 0, 'laiton', { n: 6 }).tourner([[0.008, 0.005], [0.014, 0.0035], [0.017, 0.001]], 0, 'sombre', { n: 6 })); this.balle.groupe.visible = false;
    this.eclat.groupe.visible = false; for (const x of this.etuis) x.f.groupe.visible = false;
  }
  private get tout(): Feuille[] { return [...this.parties.map((p) => p.f), this.eclat, this.balle, ...this.etuis.map((e) => e.f), ...this.cuirs.map((x) => x.f)]; }
  montrer(oui: boolean): void { for (const p of this.parties) p.f.groupe.visible = oui; for (const x of this.cuirs) x.f.groupe.visible = oui; if (!oui) this.eclat.groupe.visible = this.balle.groupe.visible = false; }
  jeter(): void { if (this.vieux) for (const f of this.vieux.groupes) this.defaire(f); this.vieux = null; for (const f of this.tout) { this.ou.remove(f.groupe); f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); } }

  /** Entre deux coups : ce que dure le geste. Une arme lente laisse le temps de tirer sa culasse. */
  get duree(): number { return Math.max(this.M.tir.cadence, 0.1); }
  get prete(): boolean { return this.phase < 0 && this.recharge < 0; }
  /** Un appui sur la détente. Rend vrai si le coup part, ou ce qui l'en empêche. */
  tirer(): { part: boolean; dit?: string } {
    const c = (this.avant = this.M.tires, this.M.tirer()); this.phase = c.part ? 0 : -1; this.plein = c.part; this.aEjecter = c.part && this.n in EJECTE;
    return { part: c.part, dit: c.souci?.dit };
  }
  avancer(dt: number, sol: number): void {
    this.chute(dt, sol);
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
  /** Le barillet bascule, il pousse la tige : tous les étuis vides tombent. */
  private vider(n: number): void { for (let k = 0; k < n; k++) { const e = this.etuis[k], a = (k / 6) * 2 * Math.PI; e.t = -0.02 * k; e.p.set(0.012, 0.04 + 0.012 * Math.cos(a), -0.03 + 0.012 * Math.sin(a)).applyQuaternion(this.q).add(this.p); e.v.set(-0.75 - 0.1 * Math.sin(k * 5), 0.1, -0.12 * Math.sin(k * 3)).applyQuaternion(this.q); } }
  private ejecter(): void { const e = this.etuis[this.prochain++ % this.etuis.length]; e.t = 0; e.p.set(EJECTE[this.n]!, 0.09, 0.02).applyQuaternion(this.q).add(this.p); e.v.set(-0.4, 1.7, 1.5 + 0.5 * Math.sin(this.prochain * 7)).applyQuaternion(this.q); }
  /** Un point de l'arme, dans le monde. */
  point(x: number, y: number, z = 0): THREE.Vector3 { return new THREE.Vector3(x, y, z).applyQuaternion(this.q).add(this.p); }
  get bouche(): THREE.Vector3 { const [x, y] = TENUES[this.n].bouche; return this.point(x, y); }

  /** La met là où les mains la tiennent. `la`, `cap` : la place du corps ; `sol` : ce qui reçoit son ombre. */
  placer(m: Maintien, la: THREE.Vector3, cap: number, sol: number): void {
    const { n, M } = this, C = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cap), g = new THREE.Vector3(), f = this.recharge, R = RECHARGE[TENUES[n].longue ? 'longue' : 'courte'];
    this.p.copy(m.p).applyQuaternion(C).add(la); this.q.copy(m.q).premultiply(C);
    for (const x of this.cuirs) { const G = x.f.groupe, k = m.ceinture[x.ou]; G.position.copy(k.p).applyQuaternion(C).add(la); G.quaternion.copy(k.q).premultiply(C); x.f.bas.value = sol; }
    if (!TENUES[n].longue) { this.courte(m, C, la, sol); return this.flamme(); }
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
      if (chargeur && m.enMain) {
        // Dans la main gauche, le chargeur garde l'inclinaison de l'arme, et la suit jusqu'à son logement.
        const [x, y, z] = TENUES[n].charge, k = Math.max(0, 1 - Math.min(Math.abs(f - R.entre), R.prend ? Math.abs(f - R.sort) : 9) / 0.06), prise = m.gauche.clone().applyQuaternion(C).add(la).sub(new THREE.Vector3(x, y, z).applyQuaternion(this.q)); G.position.lerp(prise.add(G.position).sub(this.p), 1 - k);
      }
    }
    this.flamme();
  }
  private flamme(): void {
    const { n } = this;
    const vf = this.plein && this.phase >= FEU && this.phase * this.duree < FEU * this.duree + 0.05, E = this.eclat.groupe; E.visible = vf; if (vf) { E.position.copy(this.bouche); E.quaternion.copy(this.q).multiply(new THREE.Quaternion().setFromAxisAngle(AXES.x, this.avant * 1.7)); E.scale.setScalar((TENUES[n].longue ? 1.3 : 0.9) * (0.8 + 0.4 * ((this.avant * 0.37) % 1))); }
  }
  /** Une arme courte : la culasse, le chargeur et le barillet bougent comme ils ont été animés, avec la main qui les mène. */
  private avantI = -1;
  /** Le chargeur vide qui tombe : d'abord dans son puits, puis libre, jusqu'au sol où il rebondit et reste un moment. */
  private vieux: { groupes: Feuille[]; t: number; s: number; vs: number; libre: boolean; p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3; k: number } | null = null;
  private avantJ = -1;
  private lacher(): void {
    if (this.vieux) for (const f of this.vieux.groupes) this.defaire(f);
    const pieces = assembler(this.n, NEUVE).pieces, groupes = ['le chargeur', ...(this.M.restent > 0 ? ['les cartouches'] : [])].map((x) => new Feuille(pieces.find((p) => p.nom === x)!.forme, null, { ou: this.ou, presse: this.presse }));
    if (groupes[1]) { const P = PILES[this.n as keyof typeof PILES], k = Math.min(P.n, this.M.restent), pas = (pieces.find((p) => p.nom === 'les cartouches')!.forme.facettes.length / P.n) * 3; for (const x of groupes[1].groupe.children) (x as THREE.Mesh).geometry.setDrawRange(0, k * pas); groupes[1].groupe.userData.u = P.n - k; }
    this.vieux = { groupes, t: 0, s: 0, vs: 0.35, libre: false, p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), k: 0 };
  }
  private defaire(f: Feuille): void { this.ou.remove(f.groupe); f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
  private chute(dt: number, sol: number): void {
    const o = this.vieux; if (!o) return; o.t += dt; if (o.t > 9) { for (const f of o.groupes) this.defaire(f); this.vieux = null; return; }
    const axe = PUITS.clone().applyQuaternion(this.q), centre = new THREE.Vector3(-0.0195, -0.025, 0);
    if (!o.libre) {
      // Dans le puits, il glisse : seule la part de la pesanteur qui suit l'axe le tire.
      o.vs = Math.max(0.12, o.vs + 9.81 * Math.max(0, -axe.y) * dt); o.s += o.vs * dt; const p = centre.clone().addScaledVector(PUITS, o.s).applyQuaternion(this.q).add(this.p); if (o.t > dt * 1.5 && dt > 0) o.v.copy(p).sub(o.p).divideScalar(dt); o.p.copy(p); o.q.copy(this.q);
      if (o.s > 0.1) { o.libre = true; o.v.clampLength(0, 3); o.w.set(0.6, 0.4, 2.2).applyQuaternion(this.q); }
    } else if (o.k < 5) {
      for (let r = Math.max(1, Math.ceil(dt / 0.008)), h = dt / r; r > 0; r--) {
        o.v.y -= 9.81 * h; o.p.addScaledVector(o.v, h); const a = o.w.length(); if (a > 1e-4) o.q.premultiply(new THREE.Quaternion().setFromAxisAngle(o.w.clone().divideScalar(a), a * h));
        // Le coin le plus bas touche le sol : il rebondit un peu et fait tourner le reste.
        let bas = new THREE.Vector3(0, 9, 0); for (const x of [-0.026, 0.026]) for (const y of [-0.06, 0.055]) for (const z of [-0.011, 0.011]) { const c = new THREE.Vector3(x - (y < 0 ? 0.008 : -0.008), y, z).applyQuaternion(o.q); if (c.y < bas.y) bas = c; }
        const f = sol + 0.002 - (o.p.y + bas.y); if (f <= 0) continue; o.p.y += f; const vc = o.v.clone().add(o.w.clone().cross(bas)); if (vc.y < 0) {
          const I = 0.0011, n = new THREE.Vector3(0, 1, 0), rn = bas.clone().cross(n), j = (-(1 + (vc.y < -0.5 ? 0.28 : 0)) * vc.y) / (1 + rn.lengthSq() / I); o.v.addScaledVector(n, j); o.w.addScaledVector(rn, j / I); const g = new THREE.Vector3(vc.x, 0, vc.z), l = g.length(); if (l > 1e-4) { g.divideScalar(-l); const rg = bas.clone().cross(g), jg = Math.min(0.45 * j, l / (1 + rg.lengthSq() / I)); o.v.addScaledVector(g, jg); o.w.addScaledVector(rg, jg / I); } }
        o.w.multiplyScalar(1 - 1.5 * h);
      }
      if (o.v.length() < 0.09 && o.w.length() < 0.9 && o.p.y < sol + 0.045) o.k += dt * 12; else o.k = 0;
    }
    for (const f of o.groupes) { const u = (f.groupe.userData.u as number) ?? 0, P = PILES.pistolet; f.groupe.quaternion.copy(o.q); f.groupe.position.copy(centre).negate().add(new THREE.Vector3(-u * P.x, -u * P.y, 0)).applyQuaternion(o.q).add(o.p); f.bas.value = sol; }
  }
  private courte(m: Maintien, C: THREE.Quaternion, la: THREE.Vector3, sol: number): void {
    const n = this.n as Courte, { M } = this, { geste, i } = m.courte, [P0, P1] = geste.pieces, R = i >= 0, ch = chambres(i), pose = (f: Feuille, p: Pose, d?: { p: THREE.Vector3; q: THREE.Quaternion }) => {
      const G = f.groupe, c = p.axe === 'z' ? new THREE.Vector3(p.c[0], p.c[1], 0) : new THREE.Vector3(0, p.c[0], p.c[1]); G.quaternion.setFromAxisAngle(AXES[p.axe], p.a); G.position.copy(c).applyQuaternion(G.quaternion).negate().add(c).add(new THREE.Vector3(p.d[0] + p.s0 * (1 - p.s), p.d[1], p.d[2])); G.scale.x = p.s;
      if (d) { G.position.applyQuaternion(d.q).add(d.p); G.quaternion.premultiply(d.q); }
      G.position.applyQuaternion(this.q).add(this.p); G.quaternion.premultiply(this.q); f.bas.value = sol; G.visible = true;
    };
    // La culasse reste ouverte sur un chargeur vide ; au rechargement, elle suit la main qui la tire.
    const vide = n === 'pistolet' && !M.coincee && M.tires > 0, tir = this.phase >= 0 && this.plein, j = m.courte.j, ouverte = R ? (this.aVide ? culasse(j) : 0) : vide && M.restent === 0 ? 1 : 0;
    // Le barillet s'ouvre à gauche, autour de sa charnière.
    const an = R && n === 'barillet' ? 2 * Math.atan2(P0.q.x, P0.q.w) : 0, q = new THREE.Quaternion().setFromAxisAngle(AXES.x, Math.atan2(Math.sin(an), Math.cos(an))), pivot = new THREE.Vector3(0, 0.0405, -0.008), charniere = { q, p: pivot.clone().sub(pivot.clone().applyQuaternion(q)) };
    if (n === 'pistolet' && R && this.avantI >= 0 && this.avantI < i && j >= J.lache && this.avantJ < J.lache) this.lacher(); this.avantJ = j;
    if (n === 'barillet' && R && ch.tombes && this.avantI >= 0 && this.avantI < i && !chambres(this.avantI).tombes) this.vider(this.manquaient);
    for (const { nom, rang, f, pas } of this.parties) {
      let p: Pose = nom ? mouvement(n, nom, tir ? this.phase : 0, tir ? this.avant : M.tires, rang) : REPOS, d: { p: THREE.Vector3; q: THREE.Quaternion } | undefined;
      if (n === 'pistolet') { if (nom && ouverte && (!tir || this.phase > 0.35)) p = glissee(nom, ouverte) ?? p; if (R && (nom === 'le chargeur' || nom === 'les cartouches')) d = j >= J.lache ? m.courte.neuf : undefined; } else if (['le barillet', 'l’axe', 'les cartouches'].includes(nom)) { d = charniere; if (nom === 'l’axe' && R) p = { ...p, d: [P1.p.x - P0.p.x < -0.004 ? Math.max(-0.022, P1.p.x) : 0, 0, 0] }; }
      pose(f, p, d); const G = f.groupe; if (d === m.courte.neuf && j < J.touche) G.visible = false;
      if (n === 'barillet' && nom === 'les cartouches') { const un = (this.cartouches / 6) * 3, neuf = Math.min(ch.neuves, this.manquaient); if (R) { const k = ch.tombes ? 6 - this.manquaient + neuf : 6; for (const x of G.children) (x as THREE.Mesh).geometry.setDrawRange(0, k * un); G.visible = k > 0; } else for (const x of G.children) (x as THREE.Mesh).geometry.setDrawRange(0, Infinity); }
      if (pas) { const P = PILES[n as keyof typeof PILES], k = R && j >= J.lache ? P.n : Math.min(P.n, M.restent), u = P.n - k; for (const x of G.children) (x as THREE.Mesh).geometry.setDrawRange(0, k * pas); G.position.add(new THREE.Vector3(-u * P.x, -u * P.y, 0).applyQuaternion(d ? this.q.clone().multiply(d.q) : this.q)); }
    }
    const B = this.balle.groupe; B.visible = n === 'barillet' && R && ch.doigts && ch.neuves < this.manquaient; if (B.visible) { B.position.copy(m.courte.pince).applyQuaternion(C).add(la); B.quaternion.copy(this.q); this.balle.bas.value = sol; } this.avantI = i;
  }
  /** Ce que valait l'arme quand il a commencé à la recharger. */
  aVide = false; manquaient = 0; private cartouches = 0;
  commencer(): void { this.aVide = this.M.restent <= 0; this.manquaient = this.M.tir.coups - this.M.restent; this.recharge = 0; }
}
