import * as THREE from 'three';
import { ARC, BATON, CORDE, coup, COUTEAU, enfonce, FLECHE, LANCE, PIERRE, visee, voler, type Matiere, type Objet } from '../marcheur/objets';
import type { Prise } from '../marcheur/prise';
import { Arc, carquois, couteau, fleche, lance, plierObjet } from './armes';
import { user } from '../marcheur/fabrique';
import { Feuille, type Presse } from './feuille';
import type { Gestes, Main } from './gestes';
import type { Etre } from './marcheurs';
import { doux, type P3, type Pliage } from './pliage';

/**
 * Les objets posés, portés, lancés, plantés. Rien ici ne connaît le terrain : il répond par `Endroit`.
 */
export interface Endroit {
  g: number;
  sol(x: number, z: number): number;
  eau(x: number, z: number): number | null;
  /** Ce que touche un point, s'il touche quelque chose. */
  touche(x: number, y: number, z: number): Matiere | 'corps' | null;
  /** Un objet vient de heurter : le terrain tremble, un être s'effraie. */
  /** `o` : ce qui a heurté. Un trait entré dans un corps y reste : on rend ce corps, et de combien il est entré (m). */
  heurte(x: number, y: number, z: number, m: Matiere | 'corps', energie: number, o: Objet): { porteur: Porteur; profond: number } | void;
}
/** Un corps qui emporte ce qui s'est planté en lui : son repère à cet instant, `null` s'il n'existe plus ; `la` : il est assez près pour se montrer ; `mort` : on peut reprendre le trait. */
export interface Porteur { readonly repere: THREE.Matrix4 | null; readonly la: boolean; readonly mort: boolean }
/** `sac` : rangé ; `absent` : pas encore fabriqué, ou usé. */
type Etat = 'libre' | 'main' | 'carquois' | 'plante' | 'dans' | 'sac' | 'absent';
export interface Chose { o: Objet; f: Feuille; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; etat: Etat; repos: boolean; cap: number; r: number; souleve: number; /** Ce qu'il a déjà usé de sa vie (0 à 1). */ usure: number; /** Coups qui restent dans le chargeur. */ coups?: number; /** Temps avant qu'elle éclate (s) ; absent : elle dort. */ meche?: number; /** Le corps où il est planté, et sa place en lui. */ dans?: { porteur: Porteur; m: THREE.Matrix4 } | null }

const V = (p: P3) => new THREE.Vector3(...p), HAUT = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
/** L'orientation dont l'axe de l'objet va vers `x`, et son côté +y le plus possible vers `y`. */
export function repere(x: THREE.Vector3, y: THREE.Vector3): THREE.Quaternion {
  const a = x.clone().normalize(), b = y.clone().addScaledVector(a, -y.dot(a));
  if (b.lengthSq() < 1e-6) b.set(a.y, -a.x, 0.01).addScaledVector(a, -b.dot(a));
  b.normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b)));
}

export class Choses {
  readonly liste: Chose[] = [];
  tenu: Chose | null = null;
  private arc = new Arc();
  private fArc!: Feuille;
  private etui: Chose;
  /** Le trait que tient l'archer. */
  private trait: Chose | null = null;
  private corde = 0;
  constructor(private ou: THREE.Object3D, pierres: { plis: Pliage; r: number; p: P3; souleve: number }[], places: { couteau: P3; lance: P3; arc: P3 }, traits = 8, private presse?: Presse, /** Sans armes : on ne trouve que des pierres, le reste se fabrique. */ nu = false) {
    for (const { plis, r, p, souleve } of pierres) this.ajouter({ ...PIERRE, masse: 2600 * 2.5 * r ** 3 }, plis, p, 0, r, souleve);
    this.ajouter(COUTEAU, couteau(), places.couteau, 0.7, 0.025); this.ajouter(LANCE, lance(), places.lance, 0.35, 0.03);
    this.fArc = this.ajouter(ARC, this.arc, places.arc, 2.2, 0.03).f;
    this.etui = this.ajouter(ARC, carquois(), [places.arc[0] + 0.5, places.arc[1], places.arc[2] + 0.25], 2.5, 0.06); this.liste.pop();
    for (let i = 0; i < traits; i++) this.ajouter(FLECHE, fleche(), places.arc, 0, 0.012).etat = 'carquois';
    if (nu) for (const c of this.tout) if (c.r <= 0.04 || c === this.etui) c.etat = 'absent';
  }
  private ajouter(o: Objet, plis: Pliage, p: P3, cap: number, r: number, souleve = 0): Chose {
    const c: Chose = { o, f: new Feuille(plis, null, { ou: this.ou, presse: this.presse }), p: V(p), v: new THREE.Vector3(), q: new THREE.Quaternion().setFromAxisAngle(HAUT, cap), etat: 'libre', repos: false, cap, r, souleve, usure: 0, coups: o.tir?.coups };
    this.liste.push(c); return c;
  }
  /** Un objet que l'on vient de fabriquer, dans la main. Un seul arc sert à la fois : le nouveau remplace l'ancien. */
  fabriquer(o: Objet, p: Prise): Chose | null {
    const la: P3 = [p.x, p.y + 1, p.z], meme = (x: Chose) => x.o.nom === o.nom && JSON.stringify(x.o.forme) === JSON.stringify(o.forme);
    if (o.nom === FLECHE.nom) { for (let i = 0; i < 2; i++) { const t = this.liste.find((c) => c.o.nom === o.nom && c.etat === 'absent'); if (t) { t.o = o; t.usure = 0; t.etat = 'carquois'; } } return null; }
    let c = this.liste.find((x) => x.etat === 'absent' && meme(x)) ?? (o.ressort ? this.liste.find((x) => x.o.ressort) : undefined);
    if (c) { c.o = o; c.f.groupe.visible = true; c.usure = 0; c.coups = o.tir?.coups; c.meche = undefined; if (c === this.tenu) this.tenu = null; if (o.ressort) { this.etui.etat = 'libre'; this.arc.regler(o.forme?.sorte === 'arc' ? o.forme : undefined); this.fArc.maj(this.arc, 0, 0); } }
    else c = this.ajouter(o, plierObjet(o), la, 0, 0.025);
    this.prendre(c, p); return c;
  }
  /** Un bâton pris en main, tel quel. */
  empoigner(p: Prise): void { this.fabriquer(BATON, p); }
  ranger(): Chose | null { const c = this.tenu; if (!c || c.r > 0.04) return null; this.rengainer(); c.etat = 'sac'; this.tenu = null; return c; }
  /** Ce que l'on tient vient de heurter : il s'use. Rend l'objet s'il casse. */
  user(c: Chose | null, m: Matiere | 'corps', energie: number): Objet | null {
    if (!c || (c.usure += user(c.o, m, energie)) < 1) return null;
    c.etat = 'absent'; if (this.tenu === c) this.tenu = null; if (this.trait === c) this.trait = null;
    return c.o;
  }
  /** Rien de tout cela n'est là pour lui. */
  private cache(c: Chose): boolean { return c.etat === 'sac' || c.etat === 'absent' || (c === this.etui && !this.tenu?.o.ressort && this.liste.some((x) => x.o.ressort && (x.etat === 'sac' || x.etat === 'absent'))) || (c.etat === 'carquois' && this.cache(this.etui)) || (c.etat === 'dans' && !c.dans!.porteur.la); }
  visible(c: Chose): boolean { return !this.cache(c); }
  get tout(): Chose[] { return [...this.liste, this.etui]; }
  get pierres(): Chose[] { return this.liste.filter((c) => c.r > 0.04); }
  /** Les traits qu'il lui reste dans le dos. */
  get traits(): number { return this.tenu?.o.ressort ? this.liste.filter((c) => c.etat === 'carquois').length + (this.trait ? 1 : 0) : 0; }
  get objet(): Objet | null { return this.tenu?.o ?? null; }
  get main(): Main { return !this.tenu ? null : this.tenu.o.gauche ? 'gauche' : 'droite'; }
  get coup() { return coup(this.objet, this.traits); }
  get visee() { return visee(this.objet, this.traits); }

  /** Ce que la main peut atteindre ; un objet long se prend par n'importe quel bout. Le même objet que celui que l'on tient ne compte pas ; un trait resté dans un corps passe avant ce qui traîne autour. */
  aPortee({ x, y, z }: { x: number; y: number; z: number }): Chose | null {
    let m: Chose | null = null, d = 1.25;
    for (const c of this.liste) {
      if ((c.etat !== 'libre' && c.etat !== 'plante' && !(c.etat === 'dans' && c.dans!.porteur.mort)) || c.v.lengthSq() > 4 || (this.tenu && c.o.nom === this.tenu.o.nom)) continue;
      const u = X.clone().applyQuaternion(c.q), w = new THREE.Vector3(x, Math.min(y + 1.2, Math.max(y, c.p.y)), z).sub(c.p), l = c.o.longueur * 0.45;
      const e = w.addScaledVector(u, -Math.max(-l, Math.min(l, w.dot(u)))).length() * (c.etat === 'dans' ? 0.5 : 1);
      if (e < d) { m = c; d = e; }
    }
    return m;
  }
  prendre(c: Chose, p: Prise): void {
    c.v.set(0, 0, 0); c.dans = null;
    // Un trait rejoint le carquois si l'on tient l'arc.
    if (c.o.nom === FLECHE.nom && this.tenu?.o.ressort) { c.etat = 'carquois'; return; }
    this.lacher(p); c.etat = 'main'; this.tenu = c;
  }
  /** Poser à ses pieds, devant soi. */
  lacher(p: Prise): void {
    const c = this.tenu; if (!c) return;
    c.etat = 'libre'; c.repos = false; c.v.set(0, 0, 0); c.cap = p.cap + (c.o.longueur > 1 ? 1.2 : 0.4); this.tenu = null;
    if (c.o.longueur > 1) { c.p.x = p.x + Math.cos(p.cap) * 0.55; c.p.z = p.z - Math.sin(p.cap) * 0.55; c.p.y = Math.min(c.p.y, p.y + 0.5); }
    if (c.o.ressort) { this.rengainer(); this.etui.p.copy(c.p).add(new THREE.Vector3(Math.cos(p.cap + 0.9) * 0.5, 0, -Math.sin(p.cap + 0.9) * 0.5)); this.etui.cap = c.cap + 0.3; this.etui.repos = false; }
  }
  /** Pose tout ce qu'il ne tient pas à ces places, et le laisse tomber sur le sol. */
  semer(place: (i: number) => P3): void {
    let i = 0;
    for (const c of [...this.liste, this.etui]) if (c.etat === 'libre' || c.etat === 'plante') { c.p.set(...place(i++)); c.v.set(0, 0, 0); c.etat = 'libre'; c.repos = false; }
  }
  /** Le sol a changé de forme : ce qui y était posé s'y repose. */
  reposer(sol: (x: number, z: number) => number): void {
    for (const c of [...this.liste, this.etui]) if (c.etat === 'plante' ? c.p.y < sol(c.p.x, c.p.z) : c.etat === 'libre' && c.repos) { c.etat = 'libre'; c.p.y = sol(c.p.x, c.p.z) + c.r; c.repos = false; }
  }
  private rengainer(): void { if (this.trait) { this.trait.etat = 'carquois'; this.trait = null; } }
  /** Ce que l'on tient, ou le trait sur la corde, part avec cette vitesse. */
  envoyer(v: THREE.Vector3): void {
    const c = this.tenu?.o.ressort ? this.trait ?? this.liste.find((x) => x.etat === 'carquois') ?? null : this.tenu;
    if (!c) return;
    if (c === this.tenu) this.tenu = null; else this.trait = null;
    c.etat = 'libre'; c.repos = false; c.v.copy(v);
    if (c.o.charge) c.meche = c.o.charge.meche;
    if (c.o.pointe > 0.3) c.q.copy(repere(v, HAUT));
  }
  /** D'où part le trait ou la pierre, en ce moment. */
  get bout(): THREE.Vector3 { return (this.trait ?? this.tenu)?.p ?? new THREE.Vector3(); }

  /** Combien la corde est tendue : 1 pour le bras d'un adulte. */
  get tension(): number { return Math.min(1.1, this.corde / CORDE); }
  /** Met ce qu'il porte dans ses mains et sur son dos, après que son corps a pris sa pose. `ou` : du repère du corps au monde. */
  porter(e: Etre, g: Gestes, p: Prise): void {
    const c = this.tenu; if (!c) { this.rengainer(); return; }
    const tourne = new THREE.Quaternion().setFromAxisAngle(HAUT, p.cap), place = new THREE.Vector3(p.x, p.y, p.z);
    const monde = (q: P3) => V(q).applyQuaternion(tourne).add(place), sens = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(tourne);
    const paume = (m: 'l' | 'r') => monde(e.ou(`hand_${m}`, [m === 'l' ? 0.085 : -0.085, -0.045, 0.01]));
    const D = paume('r'), G = paume('l'), main = c.o.gauche ? G : D, os = c.o.gauche ? 'hand_l' : 'hand_r';
    const pouce = monde(e.ou(os, [0, 0, 0.1])).sub(monde(e.ou(os))), w = g.part, vise = doux(w.vise);
    c.p.copy(main);
    if (c.o.ressort) { this.bander(c, g, p, D, G, sens, vise); return; }
    this.rengainer();
    if (c.r > 0.04) return;
    // Un objet long se porte à plat, en équilibre dans la main : le poignet le garde droit pendant que le bras balance.
    const axe = pouce.clone().normalize(), long = c.o.longueur > 1 ? 1 : 0;
    if (long) axe.lerp(sens(1, 0.14, 0.05), 0.92).normalize();
    const a = p.action, k = a && a.nom === 'piquer' ? doux(Math.min(a.t / 0.16, (1 - a.t) / 0.25)) : 0;
    // Une hache se tient par le bas du manche, et son tranchant va devant.
    const f = c.o.forme?.sorte === 'fer' ? c.o.forme : null, pic = c.o.pointe > 0.5 && c.o.masse > 1.2, abat = f ? c.o.geste === 'abattre' || c.o.geste === 'creuser' : pic || c.o.tranchant * c.o.masse > 0.45;
    // Pour piquer, les deux mains la tiennent : elle va de l'une à l'autre, et glisse vers l'avant.
    if (k > 0) { axe.lerp(G.clone().sub(D).normalize(), k).normalize(); c.p.addScaledVector(axe, 0.42 * k); }
    const feu = !!c.o.tir;
    // Une arme à feu se porte le canon vers le bas ; le coup la relève et la ramène.
    if (feu && !vise) axe.lerp(sens(0.86, -0.5, 0.1), 0.9).normalize();
    if (vise > 0) { const h = g.pointe + (feu ? 0.12 * g.secousse : 0); axe.lerp(sens(Math.cos(h), Math.sin(h), 0), vise).normalize(); if (feu) c.p.addScaledVector(axe, -0.06 * g.secousse); }
    c.q.copy(repere(axe, abat ? sens(-1, 0.25, 0) : HAUT)); if (abat && !(f && f.manche < 0.35)) c.p.addScaledVector(axe, 0.24);
  }
  private bander(c: Chose, g: Gestes, p: Prise, D: THREE.Vector3, G: THREE.Vector3, sens: (x: number, y: number, z: number) => THREE.Vector3, vise: number): void {
    const { avance } = g, tire = !!p.vise && p.vise.quoi === 'tirer';
    // Il encoche, puis l'arc se redresse vers la cible ; la corde suit la main droite.
    const tir = G.clone().sub(D).normalize(), leve = vise * doux((avance - 0.12) / 0.2);
    const bas = repere(sens(1, 0.12, 0.1), sens(0, 1, 0.25)), haut = repere(HAUT.clone().add(sens(0, 0, 0.18)), tir.clone().negate());
    c.q.copy(bas).slerp(haut, leve);
    const but = tire && avance > 0.36 ? D.distanceTo(G) : 0;
    // Lâchée, elle reste tendue jusqu'à l'image où le trait part : c'est elle qui le lance.
    this.corde = tire ? Math.max(but, 0) : p.action?.nom === 'tirer' && !p.action.fait ? this.corde : this.corde * 0.4;
    this.arc.tirer(this.corde); this.fArc.maj(this.arc, 0, 0);
    // Le trait : la main droite le prend dans le dos, puis il est sur la corde.
    if (tire && avance > 0.16 && !this.trait) { this.trait = this.liste.find((x) => x.etat === 'carquois') ?? null; if (this.trait) this.trait.etat = 'main'; }
    if (!tire && !(p.action?.nom === 'tirer' && !p.action.fait)) this.rengainer();
    if (this.trait) {
      const t = this.trait, corde = V(this.arc.corde).applyQuaternion(c.q).add(c.p), k = doux((avance - 0.3) / 0.08), talon = D.clone().lerp(corde, k);
      t.q.copy(repere(tir, HAUT)); t.p.copy(talon).addScaledVector(tir, t.o.longueur * 0.47);
    }
  }
  /** Le carquois, en travers du dos, l'ouverture à l'épaule droite. */
  dos(e: Etre, p: Prise): void {
    if (!this.tenu?.o.ressort) return;
    const tourne = new THREE.Quaternion().setFromAxisAngle(HAUT, p.cap), m = (q: P3) => V(e.ou('spine_03', q)).applyQuaternion(tourne);
    const a = m([0.05, -0.1, -0.16]), b = m([-0.13, 0.2, -0.15]);
    this.etui.q.copy(repere(b.clone().sub(a), HAUT)); this.etui.p.copy(a.lerp(b, 0.45)).add(new THREE.Vector3(p.x, p.y, p.z));
  }

  /** Ce que l'on fait quand une charge éclate : la mèche a fini, ou le feu d'une autre l'a prise. */
  eclate: ((x: number, y: number, z: number, energie: number) => void) | null = null;
  /** Le bout du canon de ce qu'il tient. */
  get bouche(): THREE.Vector3 { const c = this.tenu; return c ? X.clone().applyQuaternion(c.q).multiplyScalar(c.o.longueur * 0.68).add(new THREE.Vector3(0, 0.07, 0).applyQuaternion(c.q)).add(c.p) : new THREE.Vector3(); }
  /** Les charges posées ou lancées autour d'un point : (x, y, z, rayon). */
  charges(x: number, y: number, z: number, r: number): Chose[] { return this.liste.filter((c) => c.o.charge && (c.etat === 'libre' || c.etat === 'plante') && Math.hypot(c.p.x - x, c.p.y - y, c.p.z - z) < r); }
  /** Le souffle emporte ce qui est posé là : d'autant plus loin que c'est léger. `recu` : ce qui arrive à cette distance (J/m²). */
  souffler(x: number, y: number, z: number, recu: (d: number) => number): void {
    for (const c of this.liste) {
      if (c.etat !== 'libre' && c.etat !== 'plante') continue;
      const w = new THREE.Vector3(c.p.x - x, c.p.y - y + 0.35, c.p.z - z), d = w.length(), v = Math.min(16, (0.0016 * recu(d)) / (c.o.masse + 0.3));
      if (v > 0.6) { c.etat = 'libre'; c.repos = false; c.v.addScaledVector(w.normalize(), v); }
    }
  }
  /** Elle n'est plus : elle a éclaté dans sa main. */
  perdre(): void { const c = this.tenu; if (c) { c.etat = 'absent'; c.f.groupe.visible = false; this.tenu = null; } }
  /** Ce que l'on fait quand un objet lancé se brise. */
  casse: ((o: Objet) => void) | null = null;
  avancer(dt: number, l: Endroit, arrache = false): void {
    for (const c of this.liste) if (c.meche !== undefined && c.etat !== 'absent' && (c.meche -= dt) <= 0) { c.meche = undefined; c.etat = 'absent'; c.f.groupe.visible = false; if (this.tenu === c) this.tenu = null; this.eclate?.(c.p.x, c.p.y, c.p.z, c.o.charge!.energie); }
    for (const c of [...this.liste, this.etui]) {
      if (c.etat === 'dans') {
        const M = c.dans!.porteur.repere;
        if (M) new THREE.Matrix4().multiplyMatrices(M, c.dans!.m).decompose(c.p, c.q, new THREE.Vector3());
        else { c.etat = 'libre'; c.dans = null; c.repos = false; }
      }
      if (c.etat === 'libre' && !(c === this.etui && this.tenu?.o.ressort)) {
        if (arrache && c.repos && c.r > 0.04) { c.repos = false; c.v.y = 1.1 + 1.6 * c.souleve; }
        if (!c.repos) this.voler(c, dt, l);
      }
      c.f.bas.value = Math.max(Math.min(l.sol(c.p.x, c.p.z), c.p.y + 50), l.eau(c.p.x, c.p.z) ?? -1e4);
    }
    let i = 0;
    for (const c of this.liste) if (c.etat === 'carquois') {
      // Les traits sont rangés la pointe au fond ; on voit leurs plumes.
      const y = new THREE.Vector3(0.12, 0.018 * Math.cos(i * 2.4) * (i % 3), 0.018 * Math.sin(i * 2.4) * (i % 3)).applyQuaternion(this.etui.q); i++;
      c.p.copy(this.etui.p).add(y); c.q.copy(this.etui.q).multiply(new THREE.Quaternion().setFromAxisAngle(HAUT, Math.PI));
      c.f.bas.value = this.etui.f.bas.value;
    }
    for (const c of [...this.liste, this.etui]) { c.f.groupe.position.copy(c.p); c.f.groupe.quaternion.copy(c.q); }
  }
  private voler(c: Chose, dt: number, l: Endroit): void {
    const pointu = c.o.pointe > 0.3, avant = pointu ? c.o.longueur * 0.5 : 0;
    // De tout petits pas : un trait rapide ne traverse rien.
    const n = Math.max(1, Math.ceil(Math.max(dt / 0.01, (c.v.length() * dt) / 0.045)));
    for (let k = 0; k < n; k++) {
      const p: P3 = [c.p.x, c.p.y, c.p.z], v: P3 = [c.v.x, c.v.y, c.v.z], e = l.eau(p[0], p[2]);
      voler(p, v, c.o, dt / n, l.g, e !== null && p[1] < e);
      const s = Math.hypot(...v), u: P3 = s > 1e-6 ? [v[0] / s, v[1] / s, v[2] / s] : [0, -1, 0], vite = pointu && s > 3;
      const b: P3 = vite ? [p[0] + u[0] * avant, p[1] + u[1] * avant, p[2] + u[2] * avant] : [p[0], p[1] - (u[1] < 0 ? c.r * 0.72 : 0), p[2]];
      const m = l.touche(...b);
      if (m) {
        if (s > 1.5) {
          const e = 0.5 * c.o.masse * s * s, x = l.heurte(...b, m, e, c.o);
          // Il entre dans la chair, et suit le corps où qu'il aille.
          if (x && x.porteur.repere) {
            c.p.set(p[0] + u[0] * x.profond, p[1] + u[1] * x.profond, p[2] + u[2] * x.profond); c.q.copy(repere(new THREE.Vector3(...u), HAUT)); c.v.set(0, 0, 0); c.etat = 'dans'; c.usure += user(c.o, m, e);
            c.dans = { porteur: x.porteur, m: x.porteur.repere.clone().invert().multiply(new THREE.Matrix4().compose(c.p, c.q, new THREE.Vector3(1, 1, 1))) }; return;
          }
          const o = this.user(c, m, e); if (o) { this.casse?.(o); return; } }
        const f = vite && m !== 'corps' ? enfonce(c.o, s, m) : 0;
        if (f > 0) { c.p.set(p[0] + u[0] * f, p[1] + u[1] * f, p[2] + u[2] * f); c.q.copy(repere(new THREE.Vector3(...u), HAUT)); c.v.set(0, 0, 0); c.etat = 'plante'; return; }
        const sol = l.sol(p[0], p[2]), dessus = b[1] < sol + 0.02 && p[1] > sol - 0.12;
        if (dessus) {
          // Il retombe sur le sol : il rebondit un peu, puis glisse et s'arrête.
          p[1] = sol + c.r * 0.72; v[1] = v[1] < -0.8 ? -v[1] * 0.3 : 0; const k2 = Math.exp((-6 * dt) / n); v[0] *= k2; v[2] *= k2;
          if (Math.hypot(...v) < 0.06) { c.repos = true; v[0] = v[1] = v[2] = 0; }
        } else { p[0] = c.p.x; p[1] = c.p.y; p[2] = c.p.z; v[0] *= -0.25; v[2] *= -0.25; v[1] *= 0.5; }
      }
      c.p.set(...p); c.v.set(...v);
    }
    const s = c.v.length();
    if (c.r > 0.04) { if (s > 0.1) { c.q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(c.v.z, 0, -c.v.x).normalize(), (s * dt) / (c.r * 3))); } return; }
    const h = c.p.y - l.sol(c.p.x, c.p.z);
    if (pointu && s > 3) { if (h > 0.1) c.cap = Math.atan2(-c.v.z, c.v.x); c.q.copy(repere(c.v, HAUT)); return; }
    // Au sol, il se couche en suivant la pente.
    const [ux, uz, a] = [Math.cos(c.cap), -Math.sin(c.cap), c.o.longueur * 0.45], y = (k: number) => { const q = l.sol(c.p.x + ux * a * k, c.p.z + uz * a * k); return Math.abs(q - c.p.y) < 0.6 ? q : c.p.y; };
    const couche = repere(new THREE.Vector3(ux * 2 * a, y(1) - y(-1), uz * 2 * a), new THREE.Vector3(-uz, 0.15, ux));
    c.q.slerp(couche, c.repos ? 1 : 1 - Math.exp(-dt * 9));
    if (c.repos) c.p.y = Math.max(c.p.y, (y(1) + y(-1)) / 2 + c.r * 0.7);
  }
}
