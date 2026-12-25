import { Matrix4, Quaternion, Vector3 } from 'three';
import type { NomDessin } from './arsenal';
import { Courte } from './courte';
import { mouvement, rechargement } from './mecanisme';
import { doux, type P3 } from './pliage';
import type { Corps, Mouvements, Pose } from './squelette';

/**
 * Tenir une arme (VISION §7 quinquies). Les gestes viennent d'animations libres (Quaternius) : au repos, en marche, en courant, en joue, le recul, le rechargement, prendre dans son dos.
 * Ici, on amène seulement les mains là où l'arme se tient, et l'arme là où l'œil la vise. Aucun affichage.
 * Repère : celui de tout ce qui est plié, il regarde vers +x, y vers le haut, z à sa droite ; l'arme aussi (sa paume à l'origine, le canon vers +x).
 */
export interface Tenue {
  longue: boolean;
  /** La paume qui soutient, sous le devant. */ devant: P3;
  /** La hauteur de la ligne de mire, et où l'œil se met sur elle (m, derrière la paume) : dans une lunette, plus près. */ mire: number;
  /** Où la main va prendre et remettre le chargeur ou les cartouches. */ charge: P3;
  /** Le bout du canon, le talon de la crosse. */ bouche: [number, number]; talon: number;
  /** Un chargeur qui sort ; le bouton de la culasse, quand on la tire à la main après chaque coup. */ chargeur: boolean; verrou?: P3;
}
export const TENUES: Record<NomDessin, Tenue> = {
  pistolet: { longue: false, devant: [0.008, -0.03, -0.036], mire: 0.0915, charge: [-0.028, -0.1, 0], bouche: [0.146, 0.069], talon: -0.07, chargeur: true },
  barillet: { longue: false, devant: [0.004, -0.032, -0.036], mire: 0.103, charge: [0.045, 0.03, -0.03], bouche: [0.236, 0.077], talon: -0.07, chargeur: false },
  mitraillette: { longue: true, devant: [0.245, 0.03, 0], mire: 0.111, charge: [0.137, -0.1, 0], bouche: [0.432, 0.072], talon: -0.329, chargeur: true },
  assaut: { longue: true, devant: [0.3, 0.016, 0], mire: 0.121, charge: [0.155, -0.1, 0], bouche: [0.59, 0.068], talon: -0.339, chargeur: true },
  fusil: { longue: true, devant: [0.33, 0.012, 0], mire: 0.098, charge: [0.07, 0.12, -0.02], bouche: [0.75, 0.071], talon: -0.352, chargeur: false, verrou: [0, 0.035, 0.05] },
  precision: { longue: true, devant: [0.3, 0.004, 0], mire: 0.135, charge: [0.117, -0.05, 0], bouche: [0.8, 0.071], talon: -0.342, chargeur: true, verrou: [0, 0.03, 0.06] },
  double: { longue: true, devant: [0.27, 0.012, 0], mire: 0.089, charge: [0.09, 0.1, 0], bouche: [0.7, 0.068], talon: -0.323, chargeur: false },
};
/** Ce que l'arme fait en ce moment, vu du corps. Tout va de 0 à 1. */
export interface Etat {
  n: NomDessin;
  /** Où elle est : 0 rangée, 1 en main. */ sortie: number;
  /** Épaulée ; et l'œil exactement derrière la mire. */ joue: number; mire: number;
  /** Il court, il marche, il est à plat ventre, il rampe, il est baissé. */ court: number; marche: number; ventre: number; rampe: number; bas: number;
  /** Où en est le pas (en cycles), le souffle (en cycles). */ pas: number; air: number;
  /** Le coup qui vient de partir : de quoi l'arme recule ; où en est la culasse (−1 au repos). */ secousse: number; phase: number;
  /** Où en est le rechargement (−1 : il ne recharge pas). */ recharge: number;
  /** Où il vise, par rapport à son corps (rad, vers sa gauche et vers le haut). */ lacet: number; leve: number;
  /** Par ses yeux, l'arme reste haute, au bord de la vue. */ yeux: number;
  /** Une arme courte : 0 pendue au bout du bras, 1 à deux mains devant soi, prête. */ garde?: number;
  /** Une arme courte : depuis combien de temps le coup est parti (s, −1 : il y a longtemps) ; rechargée vide ; combien de cartouches manquent. */ tir?: number; vide?: boolean; manque?: number;
}
/** Les moments du rechargement, lus dans la capture : la main quitte l'arme, prend le chargeur, l'emporte à la ceinture, en ramène un, le pousse, arme la culasse, revient. */
export const RECHARGE = {
  longue: { quitte: 0.1, prend: 0.2, sort: 0.25, entre: 0.55, pousse: 0.62, arme: 0.76, revient: 0.9 },
  courte: { quitte: 0.04, prend: 0, sort: 0.06, entre: 0.5, pousse: 0.6, arme: 0.72, revient: 0.92 },
} as const;
const entre = (x: number, a: number, b: number): number => doux(Math.min(1, Math.max(0, (x - a) / (b - a))));
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/** Du repère des os (gauche, haut, devant) à celui du pliage (devant, haut, droite) : le même tour pour une place et pour une rotation. */
const plier = (v: Vector3): Vector3 => v.set(v.z, v.y, -v.x);
const plierQ = (q: Quaternion): Quaternion => q.set(q.z, q.y, -q.x, q.w), deplierQ = (q: Quaternion): Quaternion => q.set(-q.z, q.y, q.x, q.w);

export class Maintien {
  /** L'arme dans le repère du corps, telle qu'elle doit se montrer (m). */
  readonly p = new Vector3(); readonly q = new Quaternion();
  /** La paume gauche, et si elle tient le chargeur. */
  readonly gauche = new Vector3(); readonly gaucheQ = new Quaternion(); enMain = false;
  /** Le chargeur, quand il est dans la main gauche. */ readonly chargeur = { p: new Vector3(), q: new Quaternion() };
  /** De combien chaque paume est loin de ce qu'elle doit tenir (m), quand elle le tient. */ readonly ecart = { l: 0, r: 0 };
  /** L'œil qui vise, derrière la mire. */
  readonly oeil = new Vector3();
  private readonly bras: Float32Array; private readonly brasD: Float32Array;
  private a: Pose; private b: Pose; private poignee: Record<'longue' | 'courte', { D: Quaternion; G: Quaternion; buste: Quaternion; tete: Quaternion }>;
  readonly i: Record<string, number>; readonly plierQ = plierQ; readonly courte: Courte;
  constructor(readonly mv: Mouvements, corps: Corps) {
    this.a = mv.pose(); this.b = mv.pose(); this.bras = mv.branche('clavicle_l', 'clavicle_r'); this.brasD = mv.branche('clavicle_r');
    this.i = Object.fromEntries(mv.os.map((o, i) => [o, i]));
    // Comment la main est posée sur l'arme : lu dans la capture, au moment où elle vise droit devant.
    const lire = (clip: string) => { mv.lire(clip, 0, this.a); corps.prendre(this.a); return { D: this.tour(corps, 'hand_r'), G: this.tour(corps, 'hand_l'), buste: this.tour(corps, 'spine_03'), tete: this.tour(corps, 'head') }; };
    this.poignee = { longue: lire('arme_tire'), courte: lire('poing_joue') }; this.courte = new Courte(this);
  }
  /** La rotation d'un os dans le corps, dans le repère du pliage. */
  tour(c: Corps, os: string): Quaternion { const k = this.i[os] * 4, T = c.tourne; return plierQ(new Quaternion(T[k], T[k + 1], T[k + 2], T[k + 3])).normalize(); }
  place(c: Corps, os: string): Vector3 { const k = this.i[os] * 3; return plier(new Vector3(c.ou[k], c.ou[k + 1], c.ou[k + 2])); }
  /** Donne à un os cette rotation dans le corps, en laissant ce qui le porte. `porte` : la rotation de son parent. */
  donner(p: Pose, os: string, porte: Quaternion, q: Quaternion): void { const k = this.i[os] * 4, l = deplierQ(porte.clone().invert().multiply(q)); p.q[k] = l.x; p.q[k + 1] = l.y; p.q[k + 2] = l.z; p.q[k + 3] = l.w; }
  parent(os: string): string { return this.mv.os[this.mv.parent[this.i[os]]]; }
  private paume(c: Corps, m: 'l' | 'r'): Vector3 { return new Vector3(...c.pres(`hand_${m}`, [m === 'l' ? 0.085 : -0.085, -0.045, 0.01])); }

  /** Le haut du corps se tient comme la capture : ses trois vertèbres se partagent le chemin. */
  redresser(p: Pose, c: Corps, os: string[], but: Quaternion, k: number): void {
    if (k <= 0) return; c.prendre(p); const de = this.tour(c, os[os.length - 1]), R = but.clone().multiply(de.clone().invert()); if (R.w < 0) R.set(-R.x, -R.y, -R.z, -R.w);
    const part = new Quaternion().slerp(R, k / os.length);
    for (const o of os) { c.prendre(p); this.donner(p, o, this.tour(c, this.parent(o)), part.clone().multiply(this.tour(c, o))); }
  }
  /** La main va à cette place et prend cette rotation : le coude garde le plan que lui donne la capture. */
  private tendre(p: Pose, c: Corps, m: 'l' | 'r', ou: Vector3, tourne: Quaternion, k: number, coude = 0, limite = 0, passe = 2): void {
    if (k <= 0) return; c.prendre(p);
    const [H, B, M] = [`upperarm_${m}`, `lowerarm_${m}`, `hand_${m}`], qM0 = this.tour(c, M), qM = qM0.clone().slerp(tourne, k), paume = this.paume(c, m), poignet = this.place(c, M);
    // De la paume au poignet, dans la main tournée.
    const bras = paume.clone().sub(poignet).applyQuaternion(qM0.clone().invert()), but = paume.clone().lerp(ou, k).sub(bras.applyQuaternion(qM));
    const S = this.place(c, H), E = this.place(c, B), a = S.distanceTo(E), b = E.distanceTo(poignet), vers = but.clone().sub(S), d = Math.min((a + b) * 0.995, Math.max(Math.abs(a - b) + 0.02, vers.length())); vers.normalize();
    // Où va le coude : sur le cercle permis, au plus près d'où il était, ou vers le bas.
    const cote = E.clone().sub(S); if (coude) cote.lerp(new Vector3(0.05, -1, m === 'r' ? 0.45 : -0.35).multiplyScalar(a), coude * k); cote.addScaledVector(vers, -cote.dot(vers)); if (cote.lengthSq() < 1e-6) cote.set(0, -1, 0).addScaledVector(vers, vers.y); cote.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)), E2 = S.clone().addScaledVector(vers, x).addScaledVector(cote, h), M2 = S.clone().addScaledVector(vers, d);
    const qH = new Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), E2.clone().sub(S).normalize()).multiply(this.tour(c, H));
    const qB0 = this.tour(c, B), R1 = qH.clone().multiply(this.tour(c, H).invert()), av = poignet.clone().sub(E).applyQuaternion(R1).normalize(), qB = new Quaternion().setFromUnitVectors(av, M2.clone().sub(E2).normalize()).multiply(R1).multiply(qB0);
    if (limite) {
      // Un poignet ne plie pas plus que ça : la main cède, et le bras se replace pour elle.
      const main = this.place(c, `middle_01_${m}`).sub(poignet).applyQuaternion(qM0.clone().invert()).applyQuaternion(qM).normalize(), bras2 = M2.clone().sub(E2).normalize(), an = main.angleTo(bras2);
      if (an > limite) { const N = main.clone().cross(bras2).normalize(), q = new Quaternion().setFromAxisAngle(N, an - limite).multiply(qM); this.donner(p, H, this.tour(c, this.parent(H)), qH); this.donner(p, B, qH, qB); this.donner(p, M, qB, q); this.tendre(p, c, m, but.clone().add(paume.clone().sub(poignet).applyQuaternion(qM0.clone().invert()).applyQuaternion(q)), q, 1, 0, passe ? limite : 0, passe - 1); return; }
    }
    this.donner(p, H, this.tour(c, this.parent(H)), qH); this.donner(p, B, qH, qB); this.donner(p, M, qB, qM);
  }

  /** Met l'arme dans ses mains. `r` : la pose du corps, déjà choisie ; `ech` : combien de mètres vaut un mètre de ce corps. */
  poser(r: Pose, c: Corps, e: Etat, ech = 1): void {
    if (!TENUES[e.n].longue) { this.courte.poser(r, c, e, ech); return; }
    const { mv, a, b } = this, T = TENUES[e.n], long = T.longue, G = this.poignee[long ? 'longue' : 'courte'], m = 1 / ech;
    const sort = entre(e.sortie, long ? 0.62 : 0.35, 1), f = e.recharge, charge = f < 0 ? 0 : Math.min(entre(f, 0, 0.12), 1 - entre(f, 0.86, 1)), rampe = e.ventre * e.rampe;
    const court = e.court * (1 - e.joue) * (1 - charge), joue = e.joue * (1 - charge * (long ? 0.95 : 0.8)) * (1 - rampe);
    // --- Les gestes, tels qu'ils ont été saisis ---
    if (long) { mv.lire('arme_tient', e.air, a); if (e.marche) a.vers(mv.lire('arme_marche', e.pas, b), e.marche); } 
    if (joue) a.vers(mv.lire('arme_tire', 0, b), joue);
    if (long && court) a.vers(mv.lire('arme_court', e.pas, b), court);
    if (charge) a.vers(mv.lire('arme_recharge', f, b), charge);
    c.prendre(a); const buste = this.tour(c, 'spine_03');
    // À l'arrêt et debout, il prend aussi l'appui des jambes.
    const debout = (1 - e.marche) * (1 - e.court) * (1 - e.bas) * (1 - e.ventre) * sort;
    if (debout > 0) r.vers(a, debout);
    const libre = long ? 1 : 1 - court, pris = sort * libre * (1 - rampe);
    if (pris > 0) r.vers(a, pris, this.bras);
    // --- Prendre dans son dos : la main droite passe par-dessus l'épaule ---
    const leve = long ? Math.min(entre(e.sortie, 0, 0.14), 1 - entre(e.sortie, 0.62, 1)) : 0;
    if (leve > 0) r.vers(mv.lire('arme_sort', 0.08 + 0.75 * e.sortie, b), leve, this.brasD);
    c.prendre(r); const tete = this.tour(c, 'head');
    // Le buste fait face à ce qu'il vise, et se penche avec le canon.
    const penche = new Quaternion().setFromAxisAngle(Z, e.leve * 0.6).premultiply(new Quaternion().setFromAxisAngle(Y, e.lacet * 0.7)), pointe = new Quaternion().slerp(penche, joue);
    this.redresser(r, c, ['spine_01', 'spine_02', 'spine_03'], pointe.multiply(buste), sort * (1 - e.ventre) * (joue + (1 - joue) * (court ? 0.55 : 0.8) * libre));
    // Le buste redressé n'emporte pas le visage : il garde son horizon.
    this.redresser(r, c, ['neck_01', 'head'], tete, 0.999 * sort);
    // En joue, le cou s'avance et se penche vers la crosse, la joue s'y pose, l'œil vient à la mire.
    const vise = new Quaternion().setFromAxisAngle(Y, e.lacet).multiply(new Quaternion().setFromAxisAngle(Z, e.leve)), regard = joue * sort;
    if (regard > 0) {
      c.prendre(r); const cou = vise.clone().multiply(new Quaternion().setFromAxisAngle(Z, long ? -0.62 : -0.3)).multiply(new Quaternion().setFromAxisAngle(X, long ? 0.4 : 0.05)).multiply(this.droit('neck_01').invert()), port = vise.clone().multiply(new Quaternion().setFromAxisAngle(X, long ? 0.16 : 0.03)).multiply(this.droit('head').invert());
      const qC = this.tour(c, 'neck_01').slerp(cou, regard * (1 - 0.7 * e.ventre)), qT = this.tour(c, 'head').slerp(port, regard); this.donner(r, 'neck_01', this.tour(c, 'spine_03'), qC); this.donner(r, 'head', qC, qT);
      // L'épaule droite monte recevoir la crosse.
      if (long) this.donner(r, 'clavicle_r', this.tour(c, 'spine_03'), new Quaternion().setFromAxisAngle(X, -0.24 * regard).multiply(this.tour(c, 'clavicle_r')));
    }
    c.prendre(r);

    // --- Où est l'arme ---
    // Tenue librement, elle suit la main droite, comme la capture la pose dans sa paume.
    const D = this.paume(c, 'r'), qLibre = this.tour(c, 'hand_r').multiply(G.D.clone().invert()), pLibre = D.clone();
    if (!long) {
      // Courte et au repos, elle se garde devant soi, à deux mains, le canon vers le sol.
      const bas = this.place(c, 'spine_03').add(new Vector3(0.3, -0.13, 0.03).multiplyScalar(c.haut / 1.75)), k = (1 - court) * (1 - charge) * sort * (1 - e.ventre); pLibre.lerp(bas, k); qLibre.slerp(new Quaternion().setFromAxisAngle(Z, -0.75), k);
    }
    if (rampe) { qLibre.slerp(new Quaternion().setFromAxisAngle(Y, 0.25).multiply(new Quaternion().setFromAxisAngle(X, 1.35)), rampe); pLibre.y = Math.max(pLibre.y, 0.05 * m); }
    // Épaulée : la mire devant l'œil droit, la crosse au creux de l'épaule, le canon là où il regarde.
    const [ox, oy, oz] = c.oeilDroit, O = new Vector3(...c.suivre(this.i.head, ox, oy, oz)), axe = X.clone().applyQuaternion(vise), S = this.place(c, 'upperarm_r'), epaule = S.clone().sub(O).dot(axe);
    const loin = long ? epaule + 0.085 * (c.haut / 1.75) - T.talon * m : epaule + 0.47 * (c.haut / 1.75);
    const enJoue = O.clone().addScaledVector(axe, loin).add(new Vector3(0, -T.mire * m, 0).applyQuaternion(vise)), qJoue = vise.clone();
    if (e.yeux && e.mire < 1) {
      // Par ses yeux, sans viser, elle attend au bord de la vue, un peu basse et à droite.
      const w = e.yeux * (1 - e.mire); enJoue.add(new Vector3(0.05, -0.075, 0.075).multiplyScalar(w * m).applyQuaternion(vise)); qJoue.multiply(new Quaternion().setFromAxisAngle(Y, 0.05 * w)).multiply(new Quaternion().setFromAxisAngle(Z, 0.03 * w));
    }
    // Le recul : elle rentre dans l'épaule et se relève ; le corps la ramène.
    if (e.secousse) { enJoue.addScaledVector(axe, -(long ? 0.035 : 0.05) * e.secousse * m); qJoue.multiply(new Quaternion().setFromAxisAngle(Z, (long ? 0.035 : 0.16) * e.secousse)); }
    this.p.copy(pLibre).lerp(enJoue, joue); this.q.copy(qLibre).slerp(qJoue, joue);
    // La crosse reste devant l'épaule : une arme plus longue que celle de la capture avance d'autant, au lieu d'entrer dans le corps.
    if (long && joue < 1) { const d = new Vector3(1, 0, 0).applyQuaternion(this.tour(c, 'spine_03').multiply(this.droit('spine_03'))), a = X.clone().applyQuaternion(this.q), talon = a.clone().multiplyScalar(T.talon * m).add(this.p), manque = Math.max(0, 0.07 - talon.sub(S).dot(d)) * (1 - joue) * (1 - rampe) * sort; this.p.addScaledVector(a, Math.min(0.14, manque / Math.max(0.5, a.dot(d)))); }
    // Rangée : une longue en travers du dos, une courte à la hanche.
    if (e.sortie < 1) {
      const os = long ? 'spine_03' : 'pelvis', q0 = this.tour(c, os).multiply(this.droit(os)), [pR, qR] = long
        ? [new Vector3(-0.17, 0.02, 0.03), new Quaternion().setFromRotationMatrix(repere(new Vector3(0.06, -0.86, -0.5), new Vector3(-0.05, 0.5, -0.86)))]
        : [new Vector3(0.0, -0.03, 0.2), new Quaternion().setFromAxisAngle(Z, -Math.PI / 2 - 0.1)];
      const la = this.place(c, os).add(pR.multiplyScalar(c.haut / 1.75).applyQuaternion(q0)), k = long ? entre(e.sortie, 0.16, 0.42) : entre(e.sortie, 0.4, 0.75);
      this.p.lerpVectors(la, this.p.clone(), k); this.q.copy(q0.multiply(qR).slerp(this.q, k));
      // Il passe la main par-dessus l'épaule, prend la crosse, tire, et sa paume glisse jusqu'à la poignée.
      if (long) this.tendre(r, c, 'r', new Vector3(T.talon * m * 0.72 * (1 - k), 0.02 * (1 - k), 0).applyQuaternion(this.q).add(this.p), this.q.clone().multiply(G.D).slerp(this.tour(c, 'hand_r'), 1 - k), entre(e.sortie, 0.02, 0.15));
      if (!long) { const w = Math.min(entre(e.sortie, 0, 0.35), 1); this.tendre(r, c, 'r', this.p, this.q.clone().multiply(G.D), w * (1 - sort)); }
    }

    // --- Les mains vont à l'arme ---
    const dans = (v: P3): Vector3 => new Vector3(...v).multiplyScalar(m).applyQuaternion(this.q).add(this.p);
    let main = new Vector3(), tire = 0;
    if (T.verrou && e.phase >= 0) {
      // La culasse se tire à la main : la droite quitte la poignée, la gauche et l'épaule tiennent l'arme.
      tire = Math.min(entre(e.phase, 0.18, 0.32), 1 - entre(e.phase, 0.9, 1)); const w = mouvement(e.n, 'la culasse', e.phase), [x, y, z] = T.verrou, A = w.a, cy = w.c[0], [C, s] = [Math.cos(A), Math.sin(A)]; main.set(x + w.d[0], cy + (y - cy) * C - z * s, (y - cy) * s + z * C);
    }
    main.multiplyScalar(tire);
    const coude = Math.max(joue * 0.75, e.ventre * (1 - e.rampe));
    const tenirD = sort * Math.max(joue, long ? 1 - rampe : (1 - court) * (1 - charge), e.ventre * (1 - e.rampe));
    this.tendre(r, c, 'r', dans(main.toArray() as P3), this.q.clone().multiply(new Quaternion().setFromAxisAngle(X, 0.5 * tire)).multiply(G.D), Math.max(tenirD, tire), coude);
    // La gauche : sous le devant ; au chargeur quand il sort et quand il entre ; ailleurs, la capture la mène.
    const M = RECHARGE[long ? 'longue' : 'courte'], qG = this.q.clone().multiply(G.G);
    let tient = sort * libre * (1 - rampe); this.enMain = false;
    if (f >= 0) {
      tient *= Math.max(1 - entre(f, M.quitte - 0.04, M.quitte + 0.06), entre(f, M.revient - 0.12, M.revient));
      const pris2 = Math.max(M.prend ? Math.min(entre(f, M.quitte, M.prend), 1 - entre(f, M.sort, M.sort + 0.07)) : 0, Math.min(entre(f, M.entre - 0.16, M.entre), 1 - entre(f, M.pousse, M.pousse + 0.06)));
      if (pris2 > 0) { const w = T.chargeur ? [0, 0, 0] : rechargement(e.n, 'les cartouches', f).d; this.tendre(r, c, 'l', dans([T.charge[0], T.charge[1] + w[1] * 0.3, T.charge[2] - 0.012]), this.tour(c, 'hand_l'), pris2); }
      // L'arme à verrou garde sa culasse ouverte pendant qu'on la nourrit : la droite reste sur la poignée.
      this.enMain = T.chargeur && f > (M.prend ? M.sort : M.entre - 0.24) && f < M.entre;
    }
    // Trop loin pour son bras, couché surtout : la main tient plus près d'elle, toujours sous le bois.
    c.prendre(r); const SG = this.place(c, 'upperarm_l'), EG = this.place(c, 'lowerarm_l'), portee = 0.97 * (SG.distanceTo(EG) + EG.distanceTo(this.place(c, 'hand_l'))), tenir = [...T.devant] as P3;
    const passe = (x: number): boolean => { const d = dans([x, T.devant[1], T.devant[2]]).sub(this.paume(c, 'l').sub(this.place(c, 'hand_l')).applyQuaternion(this.tour(c, 'hand_l').invert()).applyQuaternion(qG)); return d.distanceTo(SG) <= portee; };
    if (long && !passe(tenir[0])) { let x0 = 0.12, x1 = tenir[0]; for (let k = 0; k < 8; k++) { const x = (x0 + x1) / 2; if (passe(x)) x0 = x; else x1 = x; } tenir[0] = x0; }
    this.tendre(r, c, 'l', dans(tenir), qG, tient, coude);
    c.prendre(r); this.ecart.l = tient > 0.99 ? this.paume(c, 'l').distanceTo(dans(tenir)) : 0; this.ecart.r = tenirD > 0.99 && !tire ? this.paume(c, 'r').distanceTo(this.p) : 0;
    this.gauche.copy(this.paume(c, 'l')).multiplyScalar(ech); this.gaucheQ.copy(this.tour(c, 'hand_l')); this.oeil.copy(new Vector3(0, T.mire * m, 0).applyQuaternion(this.q).add(this.p)).addScaledVector(X.clone().applyQuaternion(this.q), -loin); this.oeil.multiplyScalar(ech); this.p.multiplyScalar(ech);
  }
  poserCeinture(c: Corps, ech: number): void { for (const n of ['etui', 'poche'] as const) { const [p, q] = this[n](c); this.ceinture[n].p.copy(p).multiplyScalar(ech); this.ceinture[n].q.copy(q); } }
  hausser(d: number): void { this.p.y += d; this.gauche.y += d; this.oeil.y += d; this.chargeur.p.y += d; this.ceinture.etui.p.y += d; this.ceinture.poche.p.y += d; }
  /** À sa ceinture : l'étui à droite, là où est l'arme quand elle y est ; la poche à chargeurs à gauche, un peu devant. */
  readonly ceinture = { etui: { p: new Vector3(), q: new Quaternion() }, poche: { p: new Vector3(), q: new Quaternion() } };
  /** Une robe longue s'évase quand les genoux plient : de combien elle repousse ce qui pend à la ceinture (m). */ evase = 0;
  private bassin(c: Corps, ou: P3): [Vector3, Quaternion] { const q = this.tour(c, 'pelvis').multiply(this.droit('pelvis')); return [this.place(c, 'pelvis').add(new Vector3(ou[0], ou[1], ou[2] + (c.nom.startsWith('femme') ? Math.sign(ou[2]) * this.evase : 0)).multiplyScalar(c.haut / 1.75).applyQuaternion(q)), q]; }
  etui(c: Corps): [Vector3, Quaternion] { const [p, q] = this.bassin(c, [-0.02, 0.07, 0.192 + c.large]); return [p, q.multiply(new Quaternion().setFromAxisAngle(X, -0.2)).multiply(new Quaternion().setFromAxisAngle(Z, -Math.PI / 2 - 0.06))]; }
  /** La poche est couchée vers l'arrière, comme sur un vrai ceinturon : la main y descend sans casser le poignet. */
  poche(c: Corps): [Vector3, Quaternion] { const [p, q] = this.bassin(c, [0.125, 0.06, -0.175 - c.large]); return [p, q.multiply(new Quaternion().setFromAxisAngle(Y, 0.75)).multiply(new Quaternion().setFromAxisAngle(X, 0.24)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.55))]; }
  /** Ce qui remet un os du repos dans l'axe du corps. */
  droit(os: string): Quaternion { const k = this.i[os] * 4, R = this.mv.repos; return plierQ(new Quaternion(R[k], R[k + 1], R[k + 2], R[k + 3])).invert(); }
}
/** Un repère dont x suit cet axe, et y va au plus près de ce haut. */
const repere = (x: Vector3, y: Vector3): Matrix4 => { const a = x.clone().normalize(), c = a.clone().cross(y).normalize(); return new Matrix4().makeBasis(a, c.clone().cross(a), c); };
