import { Matrix4, Quaternion, Vector3 } from 'three';
import { image, type Courte as Nom, type Geste } from './maniement';
import { TENUES, type Etat, type Maintien } from './maintien';
import { doux } from './pliage';
import type { Corps, Pose } from './squelette';

/**
 * Tenir une arme courte (VISION §7 quinquies). L'arme va où il vise, où il la garde, où il la recharge ; les deux mains sont sur elle comme dans l'animation relevée, au millimètre ; le corps suit.
 * Le corps : le buste fait face à la cible, les épaules s'avancent avec les bras, et chaque coude se met où le poignet et l'avant-bras forcent le moins.
 */
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const borne = (x: number): number => Math.min(1, Math.max(0, x)), entre = (x: number, a: number, b: number): number => doux(borne((x - a) / (b - a)));
const tourner = (axe: Vector3, a: number): Quaternion => new Quaternion().setFromAxisAngle(axe, a);
/** Un repère dont x suit cet axe, et y va au plus près de cet autre. */
const repere = (x: Vector3, y: Vector3): Quaternion => { const a = x.clone().normalize(), c = a.clone().cross(y).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a, c.clone().cross(a), c)); };
/** L'axe autour duquel plie chaque coude, et la torsion d'une main au repos par rapport à son avant-bras (rad) : lus dans 700 poses de vraies personnes. */
const CHARNIERE = { l: new Vector3(-0.12, -0.99, 0.01), r: new Vector3(0.12, 0.99, 0.01) }, TORSION = { l: -0.35, r: 0.35 };
/** Où est l'arme (m, depuis le milieu des épaules) quand il la garde basse, prête ; quand il la recharge ; et par ses yeux, depuis l'œil. */
const PRETE: [number, number, number] = [0.36, -0.29, 0.02], ATELIER: [number, number, number] = [0.3, -0.03, 0.03], HANCHE: [number, number, number] = [0.36, -0.145, 0.07];
/** Sa paume gauche monte combler la poignée, contre les doigts de la droite, son pouce le long de la carcasse, comme on l'enseigne aux tireurs ; de combien (m). */
const COMBLES: Record<Nom, Vector3> = { pistolet: new Vector3(0.006, 0.013, 0.008), barillet: new Vector3(0.004, 0.02, 0.014) };
type Cote = 'l' | 'r';

export class Courte {
  /** Ce que montre l'animation en ce moment ; l'image du rechargement, −1 s'il ne recharge pas. */
  geste: Geste; i = -1;
  /** Entre son pouce et son index gauches (m). */ readonly pince = new Vector3();
  /** De combien la ceinture attire sa main gauche, et ce qu'elle tient, hors du geste relevé (m, repère du corps). */ readonly suit = { p: new Vector3() };
  private naturel: Pose; private a: Pose; private b: Pose; private doigts: Pose; private masque: Record<Cote, Float32Array>; private bras: Record<Cote, Float32Array>; private index: Float32Array; private rang: number[];
  constructor(private M: Maintien) {
    const { mv } = M; this.a = mv.pose(); this.b = mv.pose(); this.doigts = mv.pose(); this.naturel = mv.lire('repos', 0, mv.pose()); this.geste = mv.maniement.lire('pistolet', 0);
    const D = (s: Cote) => mv.branche(...['thumb', 'index', 'middle', 'ring', 'pinky'].map((d) => `${d}_01_${s}`)); this.masque = { l: D('l'), r: D('r') }; this.bras = { l: mv.branche('clavicle_l'), r: mv.branche('clavicle_r') }; this.index = mv.branche('index_01_r');
    this.rang = mv.maniement.doigts.map((o) => mv.os.indexOf(o));
  }
  /** Ce qu'il faut ajouter à chaque phalange pour que ces doigts-là, plus longs ou plus courts, touchent l'arme aux mêmes endroits. */
  private cales = new WeakMap<Corps, Partial<Record<Nom, Record<Cote, Quaternion[]>>>>();
  private caler(c: Corps, n: Nom, m: number): Record<Cote, Quaternion[]> {
    const deja = this.cales.get(c) ?? {}; this.cales.set(c, deja); if (deja[n]) return deja[n]!;
    const { M } = this, { mv } = M, G = mv.maniement.lire(n, 0), p = mv.lire('repos', 0, mv.pose()), noms = mv.maniement.doigts, lu = (i: number) => new Quaternion(...(G.doigts.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number])); this.rang.forEach((o, i) => { for (let s = 0; s < 4; s++) p.q[o * 4 + s] = G.doigts[i * 4 + s]; });
    const r = (s: Cote): Quaternion[] => {
      c.prendre(p); const q = M.tour(c, `hand_${s}`).multiply(G[s].q.clone().invert()), o0 = this.creux(c, s).sub((s === 'l' ? G.l.p.clone().add(COMBLES[n]) : G.r.p.clone()).multiplyScalar(m).applyQuaternion(q)), but = mv.maniement.prise(n, s); if (s === 'l') for (const v of but.thumb) v.add(COMBLES[n]);
      for (const d of Object.keys(but)) {
        // Ses trois phalanges gardent leur longueur : la chaîne part de sa main, finit où le bout doit toucher, et passe au plus près des plis relevés.
        c.prendre(p); const O = [1, 2, 3].map((k) => M.place(c, `${d}_0${k}_${s}`)), L = [O[0].distanceTo(O[1]), O[1].distanceTo(O[2]), O[1].distanceTo(O[2]) * 0.9], but4 = but[d].map((v) => v.clone().multiplyScalar(m).applyQuaternion(q).add(o0)), P = [O[0], but4[1], but4[2], but4[3]].map((v) => v.clone());
        for (let tour = 0; tour < 12; tour++) { P[3].copy(but4[3]); for (const k of [2, 1]) P[k].sub(P[k + 1]).setLength(L[k]).add(P[k + 1]); P[0].copy(O[0]); for (const k of [1, 2, 3]) P[k].sub(P[k - 1]).setLength(L[k - 1]).add(P[k - 1]); }
        for (const k of [1, 2, 3]) { c.prendre(p); const o = `${d}_0${k}_${s}`, A = M.place(c, o), B = k < 3 ? M.place(c, `${d}_0${k + 1}_${s}`) : A.clone().multiplyScalar(2).sub(M.place(c, `${d}_02_${s}`)); M.donner(p, o, M.tour(c, M.parent(o)), new Quaternion().setFromUnitVectors(B.sub(A).normalize(), P[k].clone().sub(P[k - 1]).normalize()).multiply(M.tour(c, o))); }
      }
      return noms.map((o, i) => { if (!o.endsWith(s)) return new Quaternion(); const k = M.i[o] * 4; return lu(i).invert().multiply(new Quaternion(p.q[k], p.q[k + 1], p.q[k + 2], p.q[k + 3])); });
    };
    return (deja[n] = { r: r('r'), l: r('l') });
  }
  /** Le creux d'une paume, entre le poignet et le majeur. */
  private creux(c: Corps, s: Cote): Vector3 { return this.M.place(c, `hand_${s}`).lerp(this.M.place(c, `middle_01_${s}`), 0.6); }
  /** De combien un os a tourné depuis les bras en croix. */
  private delta(c: Corps, o: string): Quaternion { return this.M.tour(c, o).multiply(this.M.droit(o)); }
  private mettre(p: Pose, o: string, porte: Quaternion, d: Quaternion): Quaternion { const q = d.clone().multiply(this.M.droit(o).invert()); this.M.donner(p, o, porte, q); return q; }

  /** La main gauche est-elle encore, ou de nouveau, à sa place sur l'arme (0 à 1) ? */
  private pose(n: Nom, i: number): number { const { mv } = this.M; return 1 - entre(mv.maniement.lire(n, i).l.p.distanceTo(mv.maniement.lire(n, 0).l.p), 0, 0.06); }

  /** Amène cette main ici. L'épaule s'avance et monte avec le bras ; le coude tourne autour de la ligne épaule-poignet jusqu'à soulager le poignet. `souple` : la main cède si son poignet plierait trop (0 à 1). Rend ce qui manque (m). */
  tendre(p: Pose, c: Corps, s: Cote, ou: Vector3, q: Quaternion, souple = 0): number {
    const { M } = this, sg = s === 'r' ? 1 : -1, [K, H, B, W] = [`clavicle_${s}`, `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`]; c.prendre(p);
    const S0 = M.place(c, H), E0 = M.place(c, B), W0 = M.place(c, W), a = S0.distanceTo(E0), b = E0.distanceTo(W0), dH = this.delta(c, H), dB = this.delta(c, B), qW0 = M.tour(c, W);
    // Ce qui ne change pas avec la pose : la direction de chaque os, la paume dans la main.
    const uH = E0.clone().sub(S0).normalize().applyQuaternion(dH.invert()), uB = W0.clone().sub(E0).normalize().applyQuaternion(dB.invert()), paume = this.creux(c, s).sub(W0).applyQuaternion(qW0.clone().invert()), poignet = ou.clone().sub(paume.clone().applyQuaternion(q));
    const buste = this.delta(c, 'spine_03'), t = poignet.clone().sub(S0).applyQuaternion(buste.clone().invert()).divideScalar(a + b), avance = 0.4 * entre(t.x, 0.2, 1.05) + 0.12 * entre(-t.z * sg, 0, 0.6), monte = 0.2 * entre(t.y, -0.3, 0.7);
    const k0 = M.i[K] * 4, N = this.naturel.q, repos = new Quaternion(-0, 0, 0, 1); { const l = M.plierQ(new Quaternion(N[k0], N[k0 + 1], N[k0 + 2], N[k0 + 3])); repos.copy(M.tour(c, 'spine_03')).multiply(l); }
    M.donner(p, K, M.tour(c, M.parent(K)), buste.clone().multiply(tourner(Y, sg * avance)).multiply(tourner(X, -sg * monte)).multiply(buste.clone().invert()).multiply(repos)); c.prendre(p);
    const S = M.place(c, H), vers = poignet.clone().sub(S), D = vers.length(), d = Math.min((a + b) * 0.992, Math.max(Math.abs(a - b) + 0.03, D)); vers.normalize(); const fin = S.clone().addScaledVector(vers, d);
    // Le coude est quelque part sur un cercle : en bas, un peu dehors, sauf si la main en décide autrement.
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)), centre = S.clone().addScaledVector(vers, x), bas = new Vector3(-0.15, -1, 0.5 * sg).applyQuaternion(buste), e1 = bas.addScaledVector(vers, -bas.dot(vers)).normalize(), e2 = vers.clone().cross(e1);
    const dW = q.clone().multiply(M.droit(W)), long = paume.clone().applyQuaternion(q).normalize(), dos = M.place(c, 'spine_02'), dehors = Z.clone().multiplyScalar(sg).applyQuaternion(buste);
    const plan = (C: number, Sn: number) => { const E = centre.clone().addScaledVector(e1, h * C).addScaledVector(e2, h * Sn), U = E.clone().sub(S).normalize(), F = fin.clone().sub(E).normalize(), n = e1.clone().multiplyScalar(-C).addScaledVector(e2, -Sn).addScaledVector(U, 0); n.crossVectors(U, n).normalize(); const av = repere(F, n).multiply(repere(uB, CHARNIERE[s]).invert()), r = av.clone().invert().multiply(dW); if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w); return { E, U, F, n, av, tors: 2 * Math.atan2(r.x * uB.x + r.y * uB.y + r.z * uB.z, r.w) }; };
    let C = 0, Sn = 0; for (let k = 0; k < 24; k++) {
      const an = (k / 24) * 2 * Math.PI, co = Math.cos(an), si = Math.sin(an), { E, F, tors } = plan(co, si), be = long.angleTo(F), v = E.sub(dos), lat = v.dot(dehors);
      const force = (be / 0.75) ** 2 + ((tors - TORSION[s]) / 1.15) ** 2 + 1.6 * (1 - co) + 40 * Math.max(0, 0.15 - lat) ** 2 * 10 * entre(0.16 - Math.abs(v.dot(X.clone().applyQuaternion(buste))), 0, 0.1), w = Math.exp(-4 * force); C += w * co; Sn += w * si;
    }
    const l = Math.hypot(C, Sn); if (l > 1e-30) { C /= l; Sn /= l; } else { C = 1; Sn = 0; }
    if (souple) { const { F } = plan(C, Sn), be = long.angleTo(F) - 0.7; if (be > 0) return this.tendre(p, c, s, ou, new Quaternion().setFromAxisAngle(long.clone().cross(F).normalize(), be * souple).multiply(q)); }
    const { U, F, n, av, tors } = plan(C, Sn), qH = this.mettre(p, H, M.tour(c, K), repere(U, n).multiply(repere(uH, CHARNIERE[s]).invert()));
    // L'avant-bras prend un quart de la torsion ; ses deux os croisés en prennent la moitié du reste (voir `Corps`).
    const qB = this.mettre(p, B, qH, tourner(F, 0.25 * tors).multiply(av)); M.donner(p, W, qB, q); return Math.max(0, D - d);
  }

  poser(r: Pose, c: Corps, e: Etat, ech: number): void {
    const { M, a, b } = this, { mv } = M, n = e.n as Nom, T = TENUES[n], m = 1 / ech, u = c.haut / 1.75, f = e.recharge, V = (v: readonly number[], k: number) => new Vector3(v[0], v[1], v[2]).multiplyScalar(k);
    const charge = f < 0 ? 0 : Math.min(entre(f, 0, 0.14), 1 - entre(f, 0.88, 1)), rampe = e.ventre * e.rampe, sort = entre(e.sortie, 0.5, 1), joue = e.joue * (1 - rampe), deux = Math.max(e.garde ?? 0, joue, f < 0 ? 0 : 1) * (1 - rampe) * (1 - e.court * (1 - Math.max(joue, charge))), k = deux * sort, yeux = e.yeux;
    this.i = f < 0 ? -1 : image(n, f, e.vide ?? true, e.manque ?? 6); const tir = e.tir ?? -1, G = (this.geste = mv.maniement.lire(n, this.i >= 0 ? this.i : 0)), R = tir >= 0 && tir < 0.5 && this.i < 0 ? mv.maniement.lire(n, tir * 30).arme : G.arme;
    // --- Les jambes de quelqu'un qui tire, le buste face à la cible, un peu penché vers elle ---
    mv.lire('poing_joue', e.air, a); c.prendre(r); const tete = M.tour(c, 'head'), debout = (1 - e.marche) * (1 - e.court) * (1 - e.bas) * (1 - e.ventre) * sort * Math.max(joue, charge, 0.75 * (e.garde ?? 0)); if (debout > 0) r.vers(a, debout);
    const face = tourner(Y, e.lacet * 0.75 * Math.max(joue, charge)).multiply(tourner(Z, -0.1 - 0.06 * joue + 0.45 * e.leve * joue - 0.05 * charge)).multiply(M.droit('spine_03').invert());
    M.redresser(r, c, ['spine_01', 'spine_02', 'spine_03'], face, k * (1 - e.ventre) * (0.75 + 0.25 * Math.max(joue, charge)));
    M.redresser(r, c, ['neck_01', 'head'], tete, 0.999 * sort);
    const vise = tourner(Y, e.lacet).multiply(tourner(Z, e.leve));
    if (joue * sort > 0) {
      c.prendre(r); const cou = vise.clone().multiply(tourner(Z, -0.32)).multiply(M.droit('neck_01').invert()), port = vise.clone().multiply(tourner(X, 0.03)).multiply(tourner(Z, -0.04)).multiply(M.droit('head').invert());
      const qC = M.tour(c, 'neck_01').slerp(cou, joue * sort * (1 - 0.7 * e.ventre)), qT = M.tour(c, 'head').slerp(port, joue * sort); M.donner(r, 'neck_01', M.tour(c, 'spine_03'), qC); M.donner(r, 'head', qC, qT);
    }
    // Il regarde ce que font ses mains pendant qu'il recharge.
    if (charge && yeux < 1) M.redresser(r, c, ['neck_01', 'head'], tourner(Y, e.lacet * 0.75).multiply(tourner(Z, -0.38)).multiply(M.droit('head').invert()), 0.85 * charge * (1 - e.ventre) * (1 - yeux));
    // --- La sortir, la ranger : le bras de quelqu'un qui dégaine, coude en arrière, la main sur la crosse ---
    const dansMain = (s: Cote): { p: Vector3; q: Quaternion } => ({ p: G[s].p.clone(), q: G[s].q.clone() }), D = dansMain('r'), tenue = (): [Vector3, Quaternion] => { const q = M.tour(c, 'hand_r').multiply(D.q.clone().invert()); return [this.creux(c, 'r').sub(D.p.clone().multiplyScalar(m).applyQuaternion(q)), q]; };
    if (e.sortie < 1) {
      const s = e.sortie, w = Math.min(entre(s, 0, 0.3), 1 - entre(s, 0.52, 0.95));
      c.prendre(mv.lire('degaine', s, b)); const devant = X.clone().applyQuaternion(this.delta(c, 'spine_03')), droit = tourner(Y, Math.atan2(devant.z, devant.x)), q = ['upperarm_r', 'lowerarm_r', 'hand_r'].map((o) => M.tour(c, o).premultiply(droit)); c.prendre(r); let porte = M.tour(c, 'clavicle_r');
      ['upperarm_r', 'lowerarm_r', 'hand_r'].forEach((o, i) => { const t = M.tour(c, o).slerp(q[i], w); M.donner(r, o, porte, t); porte = t; });
      const [pE, qE] = M.etui(c), g = Math.min(entre(s, 0.1, 0.36), 1 - entre(s, 0.44, 0.72)); if (g > 0) { a.copier(r); this.tendre(a, c, 'r', pE.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(qE)), qE.clone().multiply(D.q)); r.vers(a, g, this.bras.r); }
    }
    // --- Où est l'arme : basse et prête, devant l'œil, ou devant lui pour la recharger ---
    c.prendre(r); const [ox, oy, oz] = c.oeilDroit, O = new Vector3(...c.suivre(M.i.head, ox, oy, oz)), milieu = M.place(c, 'upperarm_l').add(M.place(c, 'upperarm_r')).multiplyScalar(0.5), cap = tourner(Y, e.lacet * 0.75 * Math.max(joue, charge));
    let loin = 0.5 * u; const P = milieu.clone().add(V(PRETE, u).applyQuaternion(cap)), Q = cap.clone().multiply(tourner(Z, -0.72));
    if (k > 0) {
      const pA = O.clone().add(new Vector3(0, -T.mire * m, 0).applyQuaternion(vise)), qA = vise.clone(), axe = X.clone().applyQuaternion(vise);
      // Bras presque tendus, mais pas verrouillés.
      const S = M.place(c, 'upperarm_r'), L = 0.95 * (S.distanceTo(M.place(c, 'lowerarm_r')) + M.place(c, 'lowerarm_r').distanceTo(M.place(c, 'hand_r'))), poignet = M.place(c, 'hand_r').sub(this.creux(c, 'r')).applyQuaternion(M.tour(c, 'hand_r').invert()).applyQuaternion(qA.clone().multiply(D.q)).add(D.p.clone().multiplyScalar(m).applyQuaternion(qA)).add(pA).sub(S), pr = poignet.dot(axe);
      loin = -pr + Math.sqrt(Math.max(0, pr * pr - poignet.lengthSq() + L * L)) + 0.02 * u * (1 - e.ventre); pA.addScaledVector(axe, loin);
      const parYeux = yeux * (1 - e.mire); if (parYeux > 0) { pA.lerp(O.clone().add(V(HANCHE, m).applyQuaternion(vise)), parYeux); qA.multiply(tourner(Y, 0.035 * parYeux)).multiply(tourner(Z, 0.03 * parYeux)); }
      P.lerp(pA, joue); Q.slerp(qA, joue);
      if (charge) { const pC = milieu.clone().add(V(ATELIER, u).applyQuaternion(cap)), qC = cap.clone().multiply(tourner(Z, 0.12)); if (e.ventre) { pC.lerp(pA.clone().addScaledVector(axe, -0.14 * u), e.ventre); } pC.lerp(O.clone().add(V([0.37, -0.13, 0.05], m).applyQuaternion(vise)), yeux); qC.slerp(vise, yeux); P.lerp(pC, charge); Q.slerp(qC, charge); }
      // Ce que fait l'arme elle-même : le recul, ou les gestes du rechargement.
      const vif = this.i < 0 ? 1 - 0.55 * e.mire * yeux : 1; P.add(R.p.clone().multiplyScalar(m * vif).applyQuaternion(Q)); Q.multiply(new Quaternion().slerp(R.q, vif));
      a.copier(r); this.tendre(a, c, 'r', P.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(Q)), Q.clone().multiply(D.q)); r.vers(a, k, this.bras.r);
    }
    // Les doigts, tels que relevés ; hors de la visée, l'index est tendu le long de la carcasse, jamais sur la détente.
    const d = this.doigts, cales = this.caler(c, n, m), pose = this.i < 0 ? 1 : this.pose(n, this.i); this.rang.forEach((o, i) => { const g = mv.maniement.doigts[i].endsWith('l'), x = new Quaternion(...(G.doigts.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number])).multiply(new Quaternion().slerp(cales[g ? 'l' : 'r'][i], g ? pose : 1)); d.q[o * 4] = x.x; d.q[o * 4 + 1] = x.y; d.q[o * 4 + 2] = x.z; d.q[o * 4 + 3] = x.w; }); r.vers(d, sort, this.masque.r); const loge = sort * (1 - entre(joue, 0.8, 1) * +(this.i < 0)); if (loge > 0) r.vers(this.naturel, 0.75 * loge, this.index);
    c.prendre(r); const [p, q] = tenue(); M.p.copy(p); M.q.copy(q); if (e.sortie < 0.55) { const [pE, qE] = M.etui(c), w = 1 - entre(e.sortie, 0.38, 0.55); M.p.lerp(pE, w); M.q.slerp(qE, w); }
    // --- La main gauche : par-dessus les doigts de la droite, ou là où le rechargement l'emmène ---
    const tient = entre(deux, 0.4, 1) * entre(e.sortie, 0.75, 1), I = dansMain('l'), ou = I.p.addScaledVector(COMBLES[n], pose).multiplyScalar(m).applyQuaternion(M.q).add(M.p), qG = M.q.clone().multiply(I.q); let manque = 0, souple = 0; this.suit.p.set(0, 0, 0);
    // Au plus loin de l'arme, elle est à sa ceinture : elle y range et y prend le chargeur, ou la cartouche.
    if (this.i >= 0 && yeux < 1) { const w = entre(G.l.p.length(), ...(n === 'pistolet' ? [0.2, 0.41] : [0.15, 0.29]) as [number, number]) * (1 - yeux) * (1 - e.ventre) * (1 - 0.65 * e.bas); souple = w; if (w > 0) { const [pP] = M.poche(c), la = pP.add(new Vector3(0.02, 0.075, -0.035).multiplyScalar(u)).sub(ou).multiplyScalar(w); ou.add(la); this.suit.p.copy(la).multiplyScalar(ech); } }
    if (tient > 0) { a.copier(r); manque = this.tendre(a, c, 'l', ou, qG, souple); r.vers(a, tient, this.bras.l); r.vers(d, tient, this.masque.l); }
    c.prendre(r); M.ecart.l = tient > 0.99 && this.i < 0 ? Math.max(manque, this.creux(c, 'l').distanceTo(ou)) : 0; M.ecart.r = k > 0.99 ? this.creux(c, 'r').distanceTo(P.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(Q))) : 0;
    this.pince.copy(M.place(c, 'thumb_03_l').add(M.place(c, 'index_03_l')).multiplyScalar(0.5 * ech));
    M.poserCeinture(c, ech); M.oeil.copy(new Vector3(0, T.mire * m, 0).applyQuaternion(M.q).add(M.p)).addScaledVector(X.clone().applyQuaternion(M.q), -loin).multiplyScalar(ech); M.p.multiplyScalar(ech); M.gauche.copy(this.creux(c, 'l')).multiplyScalar(ech); M.gaucheQ.copy(M.tour(c, 'hand_l'));
  }
}
