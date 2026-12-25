import { Matrix4, Quaternion, Vector3 } from 'three';
import PRISES from './prises.json';
import { image, type Courte as Nom, type Geste, type Place } from './maniement';
import { degaine, recharge } from './courbes';
import { TENUES, type Etat, type Maintien } from './maintien';
import { doux } from './pliage';
import { chargeurNeuf, inverse, J, mainGauche, mettre, type Mains } from './recharge';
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
/** Où est l'arme (m, depuis le milieu des épaules) quand il la recharge ; et par ses yeux, depuis l'œil. */
const ATELIER: [number, number, number] = [0.3, -0.03, 0.03], HANCHE: [number, number, number] = [0.36, -0.145, 0.07];
/** Sa main gauche en route autour de l'arme : dressée le long d'elle, la paume vers elle, les doigts vers le haut et l'avant ; jamais en travers. */
const DRESSEE = (() => { const F = new Vector3(0.5, 0.86, 0.05).normalize(), B = new Vector3(0, 0, -1).addScaledVector(F, F.z).normalize(), z = F.clone().negate(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(B.clone().cross(z), B, z)); })();
/** Un doigt ouvert, droit. */ const OUVERTS = new Quaternion();
/** Du repère du pliage à celui des os. */
const deplierQ = (q: Quaternion): Quaternion => new Quaternion(-q.z, q.y, q.x, q.w);
/** La posture de combat du manuel (« crouch position ») : de combien le bassin descend (m), les hanches et le buste se penchent, l'épaule gauche s'avance (rad) ; l'angle de son coude droit quand il vise : souple, jamais verrouillé. */
const RAMASSE = { bas: 0.02, hanches: 0.08, buste: 0.2, profil: 0.08, coude: 2.45 };
/** L'arme basse : la même pose, bras abaissés aux épaules (rad), un peu ramenés, les coudes plus près du corps (`coude` : ce qui reste de leur écart), le canon dans l'axe de l'avant-bras. */ const BASSE = { a: 0.62, pres: 0.97, droite: 0.07, canon: 0.42, coude: 0.4 };
/** Vu du dehors, la mire passe un peu sous l'œil (m) : les épaules restent basses. */ export const SOUS = 0.04;
/** Les prises de ce corps : celles de sa peau fine, s'il en a une. */
const trouver = (c: Corps): Record<Nom, Record<string, number[]>> => { const T = PRISES as unknown as Record<string, Record<Nom, Record<string, number[]>>>, g = T[c.nom], f = c.creux ? T[`${c.nom} lisse`] : undefined; return f ? { ...g, ...f } : g; };
type Cote = 'l' | 'r'; const DOIGTS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
/** Les deux mains d'un corps sur une arme : où est chaque paume, et la rotation de chaque phalange dans celle qui la porte ; `tendu` : l'index le long de la carcasse. */
/** Un bras de l'animation, vu du buste : vers où va le poignet, de quel côté est le coude, comment se tient la clavicule. */
interface Bras { v: Vector3; coude: Vector3; K: Quaternion }
interface Tient { l: Place; r: Place; doigts: Quaternion[]; tendu: Quaternion[]; /** La main gauche pendant la recharge d'un pistolet : ses places, et ses doigts. */ gauche?: { ou: Mains<Place>; doigts: Mains<Quaternion[]> } }

/** Roulis, cap, hausse. */ const trois = (v: Vector3): Quaternion => tourner(Y, v.y).multiply(tourner(Z, v.z)).multiply(tourner(X, v.x));
export class Courte {
  /** D'où vient ce coude (vu du buste), et combien on y tient (0 à 1). */ private vient: Record<Cote, { v: Vector3; k: number }> = { l: { v: new Vector3(), k: 0 }, r: { v: new Vector3(), k: 0 } };
  /** Ce que montre l'animation en ce moment ; l'image du rechargement, −1 s'il ne recharge pas. */
  geste: Geste; i = -1;
  /** Entre son pouce et son index gauches (m). */ readonly pince = new Vector3();
  /** De combien la ceinture attire sa main gauche, et ce qu'elle tient, hors du geste relevé (m, repère du corps). */ readonly suit = { p: new Vector3() };
  /** Où est le chargeur neuf, vu de l'arme (m) ; l'image du geste, comptée comme si le chargeur était vide. */ readonly neuf: Place = { p: new Vector3(), q: new Quaternion() }; j = -1;
  /** De combien il rapproche l'arme pour que son bras gauche y arrive. */ private pres = -1;
  private naturel: Pose; private a: Pose; private b: Pose; private doigts: Pose; private g: Pose; /** Les bras de l'animation à cet instant, et sa paume droite depuis le milieu des épaules (en bras tendus). */ private modele!: Record<Cote, Bras> & { p: Vector3; buste: Quaternion }; private masque: Record<Cote, Float32Array>; private bras: Record<Cote, Float32Array>; private rang: number[]; /** Tout sauf les bras. */ private tronc: Float32Array;
  constructor(private M: Maintien) {
    const { mv } = M; this.a = mv.pose(); this.b = mv.pose(); this.doigts = mv.pose(); this.g = mv.pose(); this.naturel = mv.lire('repos', 0, mv.pose()); this.geste = mv.maniement.lire('pistolet', 0);
    const D = (s: Cote) => mv.branche(...['thumb', 'index', 'middle', 'ring', 'pinky'].map((d) => `${d}_01_${s}`)); this.masque = { l: D('l'), r: D('r') }; this.bras = { l: mv.branche('clavicle_l'), r: mv.branche('clavicle_r') };
    this.tronc = mv.branche('clavicle_l', 'clavicle_r').map((x) => 1 - x); this.rang = mv.maniement.doigts.map((o) => mv.os.indexOf(o));
  }
  /** Comment ce corps-là empoigne cette arme : calculé une fois. */
  private prises = new WeakMap<Corps, Partial<Record<Nom, Tient>>>();
  prise(c: Corps, n: Nom): Tient {
    const deja = this.prises.get(c) ?? {}; this.prises.set(c, deja); if (deja[n]) return deja[n]!;
    // Calculée d'avance pour chaque corps par `outils/prises.ts` : la vraie peau contre la vraie arme, sans rien traverser.
    const { M } = this, { mv } = M, noms = mv.maniement.doigts, T = trouver(c)[n]; this.aPlat(c);
    type E = { p: Vector3; q: Quaternion[] }; const lire = (k: string): E => { const v = T[k]; return { p: new Vector3(v[0], v[1], v[2]), q: Array.from({ length: 16 }, (_, i) => new Quaternion(...(v.slice(3 + i * 4, 7 + i * 4) as [number, number, number, number])).normalize()) }; }, r = lire('r'), l = lire('l');
    const place = (s: Cote, e: E): Place => ({ p: this.creux(c, s).sub(M.place(c, `hand_${s}`)).applyQuaternion(e.q[0]).add(e.p), q: e.q[0].clone().multiply(M.droit(`hand_${s}`).invert()) });
    const doigts = (droite: E, gauche: E) => noms.map((o) => { const s = o.slice(-1) as Cote, k = +o.slice(-3, -2), d = DOIGTS.indexOf(o.slice(0, -5)), q = (s === 'r' ? droite : gauche).q, tour = (i: number) => (i ? q[d * 3 + i].clone().multiply(M.droit(`${DOIGTS[d]}_0${i}_${s}`).invert()) : q[0].clone().multiply(M.droit(`hand_${s}`).invert())); return deplierQ(tour(k - 1).invert().multiply(tour(k))); });
    const tient: Tient = { l: place('l', l), r: place('r', r), doigts: doigts(r, l), tendu: doigts(lire('t'), l) };
    if (n === 'pistolet') { const [C, P, U] = ['c', 'p', 's'].map(lire), plat: E = { p: l.p, q: l.q.map(() => new Quaternion()) }; tient.gauche = { ou: { arme: tient.l, tient: place('l', C), pousse: place('l', P), culasse: place('l', U), ouverte: { p: tient.l.p, q: DRESSEE.clone().multiply(M.droit('hand_l').invert()) } }, doigts: { arme: tient.doigts, tient: doigts(r, C), pousse: doigts(r, P), culasse: doigts(r, U), ouverte: doigts(r, plat) } }; }
    return (deja[n] = tient);
  }
  /** Ses deux mains à plat, bras en croix : c'est de là que se compte chaque prise. */
  aPlat(c: Corps): void {
    const { M } = this, { mv } = M, p = mv.lire('repos', 0, mv.pose()), un = new Quaternion();
    for (const s of ['l', 'r'] as const) { c.prendre(p); let porte = M.tour(c, `lowerarm_${s}`); porte = this.mettre(p, `hand_${s}`, porte, un); for (const d of DOIGTS) { let q = porte; for (const k of [1, 2, 3]) q = this.mettre(p, `${d}_0${k}_${s}`, q, un); } } c.prendre(p);
  }
  /** Le creux d'une paume, entre le poignet et le majeur. */
  private creux(c: Corps, s: Cote): Vector3 { return this.M.place(c, `hand_${s}`).lerp(this.M.place(c, `middle_01_${s}`), 0.67); }
  /** De combien un os a tourné depuis les bras en croix. */
  private delta(c: Corps, o: string): Quaternion { return this.M.tour(c, o).multiply(this.M.droit(o)); }
  private mettre(p: Pose, o: string, porte: Quaternion, d: Quaternion): Quaternion { const q = d.clone().multiply(this.M.droit(o).invert()); this.M.donner(p, o, porte, q); return q; }

  /** La pose enregistrée d'un tireur, tout le corps : arrêté, en marche, à plat ventre. C'est elle qui dit où vont les épaules et les coudes. */
  private lireModele(c: Corps, e: Etat): void {
    const { M, g, b } = this, { mv } = M; mv.lire('poing_pret', e.air, g); if (e.marche) g.vers(mv.lire('poing_marche', e.pas, b), e.marche); if (e.ventre) g.vers(mv.lire('poing_ventre', e.air, b), e.ventre);
    c.prendre(g); const buste = this.delta(c, 'spine_03'), I = buste.clone().invert(), bras = (s: Cote): Bras => { const S = M.place(c, `upperarm_${s}`), E = M.place(c, `lowerarm_${s}`).sub(S), v = M.place(c, `hand_${s}`).sub(S).normalize(); return { v: v.clone().applyQuaternion(I), coude: E.addScaledVector(v, -E.dot(v)).normalize().applyQuaternion(I), K: I.clone().multiply(M.tour(c, `clavicle_${s}`)) }; };
    this.modele = { l: bras('l'), r: bras('r'), buste, p: this.creux(c, 'r').sub(M.place(c, 'upperarm_l').add(M.place(c, 'upperarm_r')).multiplyScalar(0.5)) };
  }

  /** La main gauche est-elle encore, ou de nouveau, à sa place sur l'arme (0 à 1) ? */
  private pose(n: Nom, i: number): number { const { mv } = this.M; return 1 - entre(mv.maniement.lire(n, i).l.p.distanceTo(mv.maniement.lire(n, 0).l.p), 0, 0.06); }

  /** Amène cette main ici. L'épaule s'avance et monte avec le bras ; le coude tourne autour de la ligne épaule-poignet jusqu'à soulager le poignet. `souple` : la main cède si son poignet plierait trop (0 à 1). `suit` : de combien l'épaule et le coude sont ceux de l'animation. Rend ce qui manque (m). */
  tendre(p: Pose, c: Corps, s: Cote, ou: Vector3, q: Quaternion, souple = 0, suit = 0, libre = souple): number {
    const { M } = this, sg = s === 'r' ? 1 : -1, [K, H, B, W] = [`clavicle_${s}`, `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`]; c.prendre(p);
    const S0 = M.place(c, H), E0 = M.place(c, B), W0 = M.place(c, W), a = S0.distanceTo(E0), b = E0.distanceTo(W0), dH = this.delta(c, H), dB = this.delta(c, B), qW0 = M.tour(c, W);
    // Ce qui ne change pas avec la pose : la direction de chaque os, la paume dans la main.
    const uH = E0.clone().sub(S0).normalize().applyQuaternion(dH.invert()), uB = W0.clone().sub(E0).normalize().applyQuaternion(dB.invert()), paume = this.creux(c, s).sub(W0).applyQuaternion(qW0.clone().invert()), poignet = ou.clone().sub(paume.clone().applyQuaternion(q));
    const buste = this.delta(c, 'spine_03'), t = poignet.clone().sub(S0).applyQuaternion(buste.clone().invert()).divideScalar(a + b), avance = 0.4 * entre(t.x, 0.2, 1.05) + 0.12 * entre(-t.z * sg, 0, 0.6), monte = 0.2 * entre(t.y, -0.3, 0.7);
    const k0 = M.i[K] * 4, N = this.naturel.q, repos = new Quaternion(-0, 0, 0, 1); { const l = M.plierQ(new Quaternion(N[k0], N[k0 + 1], N[k0 + 2], N[k0 + 3])); repos.copy(M.tour(c, 'spine_03')).multiply(l); }
    const A = this.modele[s], qK = buste.clone().multiply(tourner(Y, sg * avance)).multiply(tourner(X, -sg * monte)).multiply(buste.clone().invert()).multiply(repos);
    if (suit) qK.slerp(buste.clone().multiply(tourner(X, -sg * 0.4 * borne(Math.asin(borne(t.y / t.length())) - Math.asin(A.v.y)))).multiply(A.K), suit);
    M.donner(p, K, M.tour(c, M.parent(K)), qK); c.prendre(p);
    const S = M.place(c, H), vers = poignet.clone().sub(S), D = vers.length(), d = Math.min((a + b) * 0.992, Math.max(Math.abs(a - b) + 0.03, D)); vers.normalize(); const fin = S.clone().addScaledVector(vers, d);
    // Le coude est quelque part sur un cercle : en bas, un peu dehors, sauf si la main en décide autrement.
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)), centre = S.clone().addScaledVector(vers, x), bas = new Vector3(-0.15, -1, 0.5 * sg).applyQuaternion(buste), e1 = bas.addScaledVector(vers, -bas.dot(vers)).normalize(), e2 = vers.clone().cross(e1);
    const dW = q.clone().multiply(M.droit(W)), long = paume.clone().applyQuaternion(q).normalize(), dos = M.place(c, 'spine_02'), dehors = Z.clone().multiplyScalar(sg).applyQuaternion(buste);
    const plan = (C: number, Sn: number) => { const E = centre.clone().addScaledVector(e1, h * C).addScaledVector(e2, h * Sn), U = E.clone().sub(S).normalize(), F = fin.clone().sub(E).normalize(), n = e1.clone().multiplyScalar(-C).addScaledVector(e2, -Sn).addScaledVector(U, 0); n.crossVectors(U, n).normalize(); const av = repere(F, n).multiply(repere(uB, CHARNIERE[s]).invert()), r = av.clone().invert().multiply(dW); if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w); return { E, U, F, n, av, tors: 2 * Math.atan2(r.x * uB.x + r.y * uB.y + r.z * uB.z, r.w) }; };
    let C = 0, Sn = 0; for (let k = 0; k < 24; k++) {
      const an = (k / 24) * 2 * Math.PI, co = Math.cos(an), si = Math.sin(an), { E, F, tors } = plan(co, si), be = long.angleTo(F), v = E.sub(dos), lat = v.dot(dehors);
      // Une main en route n'impose pas son poignet au coude : il reste bas, comme on laisse pendre un bras.
      const force = (be / 0.75) ** 2 / (1 + 3 * libre) + ((tors - TORSION[s]) / 1.15) ** 2 / (1 + 3 * libre) + (1.6 + 1.6 * libre) * (1 - co) + 40 * Math.max(0, 0.15 - lat) ** 2 * 10 * entre(0.16 - Math.abs(v.dot(X.clone().applyQuaternion(buste))), 0, 0.1), w = Math.exp(-4 * force); C += w * co; Sn += w * si;
    }
    const l = Math.hypot(C, Sn); if (l > 1e-30) { C /= l; Sn /= l; } else { C = 1; Sn = 0; }
    if (suit) { const co = A.coude.clone().applyQuaternion(buste).applyQuaternion(new Quaternion().setFromUnitVectors(A.v.clone().applyQuaternion(buste), vers)), x = co.dot(e1), y = co.dot(e2), n = Math.hypot(x, y) || 1; C += (x / n - C) * suit; Sn += (y / n - Sn) * suit; const m = Math.hypot(C, Sn) || 1; C /= m; Sn /= m; }
    if (this.vient[s].k) { const { v, k } = this.vient[s], co = v.clone().applyQuaternion(buste), x = co.dot(e1), y = co.dot(e2), n = Math.hypot(x, y) || 1; C += (x / n - C) * k; Sn += (y / n - Sn) * k; const m = Math.hypot(C, Sn) || 1; C /= m; Sn /= m; }
    if (souple) { const { F } = plan(C, Sn), be = long.angleTo(F) - 0.7; if (be > 0) return this.tendre(p, c, s, ou, new Quaternion().setFromAxisAngle(long.clone().cross(F).normalize(), be * souple).multiply(q), 0, suit, libre); }
    const { U, F, n, av, tors } = plan(C, Sn), qH = this.mettre(p, H, M.tour(c, K), repere(U, n).multiply(repere(uH, CHARNIERE[s]).invert()));
    // L'avant-bras prend un quart de la torsion ; ses deux os croisés en prennent la moitié du reste (voir `Corps`).
    const qB = this.mettre(p, B, qH, tourner(F, 0.25 * tors).multiply(av)); M.donner(p, W, qB, q); return Math.max(0, D - d);
  }

  /** Se ramasser sur ses appuis : le bassin descend et bascule en avant, les pieds ne bougent pas, les genoux plient dans le sens où ils pliaient. */
  private ramasser(r: Pose, c: Corps, bas: number, penche: number): void {
    const { M } = this; c.prendre(r); const bassin = this.M.mv.os[this.M.mv.parent[M.i.spine_01]], pied = (['l', 'r'] as const).map((s) => ({ s, p: M.place(c, `foot_${s}`), q: M.tour(c, `foot_${s}`), g: M.place(c, `calf_${s}`), h: M.place(c, `thigh_${s}`), qT: M.tour(c, `thigh_${s}`), qC: M.tour(c, `calf_${s}`) }));
    r.b[1] -= bas / c.bassin; r.b[2] -= (0.35 * bas) / c.bassin; const porte = M.mv.parent[M.i[bassin]] < 0 ? new Quaternion() : M.tour(c, M.parent(bassin)); M.donner(r, bassin, porte, tourner(Z, -penche).multiply(M.tour(c, bassin))); c.prendre(r); const qB = M.tour(c, bassin);
    for (const { s, p, q, g, h, qT, qC } of pied) {
      const H = M.place(c, `thigh_${s}`), a = g.distanceTo(h), b = p.distanceTo(g), v = p.clone().sub(H), d = Math.min((a + b) * 0.999, v.length()); v.normalize(); const ligne = p.clone().sub(h).normalize(), genou = g.clone().sub(h); genou.addScaledVector(ligne, -genou.dot(ligne)).add(X.clone().applyQuaternion(q.clone().multiply(M.droit(`foot_${s}`))).setY(0).normalize().multiplyScalar(0.03)); genou.addScaledVector(v, -genou.dot(v)).normalize();
      const x = (a * a - b * b + d * d) / (2 * d), G = H.clone().addScaledVector(v, x).addScaledVector(genou, Math.sqrt(Math.max(0, a * a - x * x))), t = new Quaternion().setFromUnitVectors(g.clone().sub(h).normalize(), G.clone().sub(H).normalize()).multiply(qT), m = new Quaternion().setFromUnitVectors(p.clone().sub(g).normalize(), p.clone().sub(G).normalize()).multiply(qC);
      M.donner(r, `thigh_${s}`, qB, t); M.donner(r, `calf_${s}`, t, m); M.donner(r, `foot_${s}`, m, q);
    }
  }

  /** Le buste se penche et tourne d'autant ; ses trois vertèbres se le partagent. */
  private courber(r: Pose, c: Corps, v: Vector3): void { const { M } = this, q = trois(v.divideScalar(3)); for (const o of ['spine_01', 'spine_02', 'spine_03']) { c.prendre(r); M.donner(r, o, M.tour(c, M.parent(o)), q.clone().multiply(M.tour(c, o))); } }

  poser(r: Pose, c: Corps, e: Etat, ech: number): void {
    const { M, a, b } = this, { mv } = M, n = e.n as Nom, T = TENUES[n], m = 1 / ech, u = c.haut / 1.75, f = e.recharge, V = (v: readonly number[], k: number) => new Vector3(v[0], v[1], v[2]).multiplyScalar(k);
    const charge = f < 0 ? 0 : Math.min(entre(f, 0, 0.14), 1 - entre(f, 0.88, 1)), rampe = e.ventre * e.rampe, B = c.creux && n === 'pistolet' && e.sortie < 1 ? degaine(e.sortie) : null, sort = B ? entre(e.sortie, 0.3, 0.95) : entre(e.sortie, 0.5, 1), joue = e.joue * (1 - rampe), deux = Math.max(e.garde ?? 0, joue, f < 0 ? 0 : 1) * (1 - rampe) * (1 - e.court * (1 - Math.max(joue, charge))), k = deux * sort, yeux = e.yeux;
    if (this.pres < 0) this.pres = c.images ? 0.02 * u : 0;
    this.i = f < 0 ? -1 : image(n, f, e.vide ?? true, e.manque ?? 6); this.j = this.i < 0 || n !== 'pistolet' ? -1 : e.vide ?? true ? this.i : this.i - 84; const tir = e.tir ?? -1, G = (this.geste = mv.maniement.lire(n, this.i >= 0 ? this.i : 0)), R = tir >= 0 && tir < 0.5 && this.i < 0 ? mv.maniement.lire(n, tir * 30).arme : G.arme;
    const plus = c.creux && this.j >= 0 ? recharge(this.j) : null, calme = (1 - e.ventre) * (1 - 0.7 * e.court);
    // --- Les jambes de quelqu'un qui tire, le buste face à la cible, un peu penché vers elle ---
    this.lireModele(c, e); mv.lire('poing_pret', e.air, a); c.prendre(r); const tete = M.tour(c, 'head'), debout = (1 - e.marche) * (1 - e.court) * (1 - e.bas) * (1 - e.ventre) * sort * Math.max(joue, charge, 0.75 * (e.garde ?? 0)); M.evase = 0.035 * debout; if (debout > 0) { r.vers(a, debout, this.tronc); if (RAMASSE.bas) this.ramasser(r, c, RAMASSE.bas * u * debout, RAMASSE.hanches * debout); }
    const face = tourner(Y, e.lacet * 0.75 * Math.max(joue, charge) - RAMASSE.profil * joue * (1 - e.ventre)).multiply(tourner(Z, -0.1 - (RAMASSE.buste - 0.1) * joue + 0.45 * e.leve * joue - 0.05 * charge)).multiply(M.droit('spine_03').invert());
    M.redresser(r, c, ['spine_01', 'spine_02', 'spine_03'], face, k * (1 - e.ventre) * (0.75 + 0.25 * Math.max(joue, charge)));
    // Le buste accompagne le bras, la tête reste sur la cible.
    for (const x of [B, plus]) if (x) { const k = calme * (x === plus ? charge : 1); if (e.marche < 0.5 && e.bas < 0.5) this.ramasser(r, c, x.bas * u * k * (1 - e.marche), 0); this.courber(r, c, x.buste.clone().multiplyScalar(k)); }
    M.redresser(r, c, ['neck_01', 'head'], tete, 0.999 * (B ? Math.max(sort, calme) : sort));
    const vise = tourner(Y, e.lacet).multiply(tourner(Z, e.leve));
    if (joue * sort > 0) {
      c.prendre(r); const cou = vise.clone().multiply(tourner(Z, -0.44)).multiply(M.droit('neck_01').invert()), port = vise.clone().multiply(tourner(X, 0.03)).multiply(tourner(Z, -0.04)).multiply(M.droit('head').invert());
      const qC = M.tour(c, 'neck_01').slerp(cou, joue * sort * (1 - 0.7 * e.ventre)), qT = M.tour(c, 'head').slerp(port, joue * sort); M.donner(r, 'neck_01', M.tour(c, 'spine_03'), qC); M.donner(r, 'head', qC, qT);
    }
    // Il regarde ce que font ses mains pendant qu'il recharge.
    if (charge && yeux < 1) M.redresser(r, c, ['neck_01', 'head'], tourner(Y, e.lacet * 0.75 + (plus?.tete.y ?? 0)).multiply(tourner(Z, -0.38 + (plus?.tete.z ?? 0))).multiply(M.droit('head').invert()), 0.85 * charge * (1 - e.ventre) * (1 - yeux));
    // --- La sortir, la ranger : le bras de quelqu'un qui dégaine, coude en arrière, la main sur la crosse ---
    const H = this.prise(c, n), G0 = mv.maniement.lire(n, 0), pose = this.i < 0 ? 1 : this.pose(n, this.i);
    // La droite garde sa prise ; la gauche la quitte et y revient en suivant le geste relevé.
    const dansMain = (s: Cote): Place => (s === 'r' ? { p: H.r.p.clone().add(G.r.p).sub(G0.r.p), q: G.r.q.clone().multiply(G0.r.q.clone().invert()).multiply(H.r.q) } : { p: G.l.p.clone().lerp(H.l.p, pose), q: G.l.q.clone().slerp(H.l.q, pose) }), D = dansMain('r'), tenue = (): [Vector3, Quaternion] => { const q = M.tour(c, 'hand_r').multiply(D.q.clone().invert()); return [this.creux(c, 'r').sub(D.p.clone().multiplyScalar(m).applyQuaternion(q)), q]; };
    if (e.sortie < 1 && !B) {
      const s = e.sortie, w = Math.min(entre(s, 0, 0.3), 1 - entre(s, 0.52, 0.95));
      c.prendre(mv.lire('degaine', s, b)); const devant = X.clone().applyQuaternion(this.delta(c, 'spine_03')), droit = tourner(Y, Math.atan2(devant.z, devant.x)), q = ['upperarm_r', 'lowerarm_r', 'hand_r'].map((o) => M.tour(c, o).premultiply(droit)); c.prendre(r); let porte = M.tour(c, 'clavicle_r');
      ['upperarm_r', 'lowerarm_r', 'hand_r'].forEach((o, i) => { const t = M.tour(c, o).slerp(q[i], w); M.donner(r, o, porte, t); porte = t; });
      const [pE, qE] = M.etui(c), g = Math.min(entre(s, 0.1, 0.36), 1 - entre(s, 0.44, 0.72)); if (g > 0) { a.copier(r); this.tendre(a, c, 'r', pE.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(qE)), qE.clone().multiply(D.q), 0, 0, 0.15); r.vers(a, g, this.bras.r); }
    }
    // --- Où est l'arme : basse et prête, devant l'œil, ou devant lui pour la recharger ---
    c.prendre(r); const [ox, oy, oz] = c.oeilDroit, O = new Vector3(...c.suivre(M.i.head, ox, oy, oz)), milieu = M.place(c, 'upperarm_l').add(M.place(c, 'upperarm_r')).multiplyScalar(0.5), cap = tourner(Y, e.lacet * 0.75 * Math.max(joue, charge));
    // Couché, il n'y a pas d'arme basse : elle reste devant lui, à peine sous la ligne de mire.
    const haute = Math.max(joue, 0.92 * e.ventre * (1 - rampe)), suit = BASSE.coude + (1 - BASSE.coude) * haute; let loin = 0.5 * u; const bas = cap.clone().multiply(tourner(Z, -BASSE.a)), P = milieu.clone().add(this.modele.p.clone().multiplyScalar(BASSE.pres).add(new Vector3(0, 0, BASSE.droite * u)).applyQuaternion(bas)), Q = cap.clone().multiply(tourner(Z, -BASSE.canon));
    if (k > 0) {
      const pA = O.clone().add(new Vector3(0, -T.mire * m - SOUS * u * (1 - yeux), 0).applyQuaternion(vise)), qA = vise.clone(), axe = X.clone().applyQuaternion(vise);
      // Le coude souple : la distance se règle sur l'épaule telle qu'elle est une fois le bras levé, pas avant.
      const bA = M.place(c, 'upperarm_r').distanceTo(M.place(c, 'lowerarm_r')), bB = M.place(c, 'lowerarm_r').distanceTo(M.place(c, 'hand_r')), L = Math.sqrt(bA * bA + bB * bB - 2 * bA * bB * Math.cos(RAMASSE.coude + 0.05 * e.ventre)), depuis = M.place(c, 'hand_r').sub(this.creux(c, 'r')).applyQuaternion(M.tour(c, 'hand_r').invert()).applyQuaternion(qA.clone().multiply(D.q)).add(D.p.clone().multiplyScalar(m).applyQuaternion(qA)).add(pA);
      let S = M.place(c, 'upperarm_r'); if (haute > 0) for (let tour = 0; tour < 3; tour++) {
        const v = depuis.clone().sub(S), pr = v.dot(axe); loin = -pr + Math.sqrt(Math.max(0, pr * pr - v.lengthSq() + L * L)) - this.pres; if (tour === 2) break;
        a.copier(r); this.tendre(a, c, 'r', pA.clone().addScaledVector(axe, loin).add(D.p.clone().multiplyScalar(m).applyQuaternion(qA)), qA.clone().multiply(D.q), 0, 1); c.prendre(a); S = M.place(c, 'upperarm_r');
      }
      c.prendre(r); pA.addScaledVector(axe, loin);
      const parYeux = yeux * (1 - e.mire); if (parYeux > 0) { pA.lerp(O.clone().add(V(HANCHE, m).applyQuaternion(vise)), parYeux); qA.multiply(tourner(Y, 0.035 * parYeux)).multiply(tourner(Z, 0.03 * parYeux)); }
      P.lerp(pA, haute); Q.slerp(qA, haute);
      if (charge) { const pC = milieu.clone().add(V(ATELIER, u).applyQuaternion(cap)), qC = cap.clone().multiply(tourner(Z, 0.17)); if (e.ventre) { pC.lerp(pA.clone().addScaledVector(axe, -0.14 * u), e.ventre); } pC.lerp(O.clone().add(V([0.37, -0.13, 0.05], m).applyQuaternion(vise)), yeux); qC.slerp(vise, yeux); P.lerp(pC, charge); Q.slerp(qC, charge); if (plus) { const x = charge * (1 - 0.65 * Math.max(yeux, e.ventre)); P.add(plus.p.multiplyScalar(x * m).applyQuaternion(Q)); Q.multiply(trois(plus.q.multiplyScalar(x))); } }
      // Ce que fait l'arme elle-même : le recul, ou les gestes du rechargement.
      const vif = this.i < 0 ? 1 - 0.55 * e.mire * yeux : 1; P.add(R.p.clone().multiplyScalar(m * vif).applyQuaternion(Q)); Q.multiply(new Quaternion().slerp(R.q, vif));
      a.copier(r); this.tendre(a, c, 'r', P.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(Q)), Q.clone().multiply(D.q), Math.max(n === 'barillet' ? 0.7 : 0, 0.4 * e.ventre) * charge * (1 - yeux), suit * (1 - 0.5 * charge)); r.vers(a, k, this.bras.r);
    }
    const fini = B ? entre(e.sortie, 0.62, 0.98) : 1; let geste = 1;
    if (B) {
      // Dégainer : l'arme suit sa courbe, de l'étui à la poitrine, puis rejoint la visée ; la main va la chercher, le coude droit derrière.
      c.prendre(r); const [pE, qE] = M.etui(c), dans = entre(e.sortie, 0.4, 0.66), centre = M.place(c, 'upperarm_l').add(M.place(c, 'upperarm_r')).multiplyScalar(0.5), pW = B.etui.p.clone().multiplyScalar(u).applyQuaternion(qE).add(pE).lerp(B.arme.p.clone().multiplyScalar(u).add(new Vector3(0.5, 0, 1).multiplyScalar(c.large * (1 - fini))).applyQuaternion(cap).add(centre), dans), qW = qE.multiply(B.etui.q).slerp(cap.clone().multiply(B.arme.q), dans);
      P.copy(pW.lerp(P, fini)); Q.copy(qW.slerp(Q, fini));
      const ou = P.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(Q)), q = Q.clone().multiply(D.q), x = B.approche; if (x < 1) { ou.lerp(this.creux(c, 'r'), 1 - x).add(new Vector3(-0.02, 0.05, 0.06).multiplyScalar(u * 4 * x * (1 - x))); q.slerp(M.tour(c, 'hand_r'), 1 - x); }
      geste = entre(x, 0, 0.35) * (1 - fini + fini * k); this.vient.r = { v: B.coude.r, k: 1 - fini }; a.copier(r); this.tendre(a, c, 'r', ou, q, 0, suit * fini, 0.5); this.vient.r.k = 0; r.vers(a, geste, this.bras.r);
    }
    // Les doigts, tels que relevés ; hors de la visée, l'index est tendu le long de la carcasse, jamais sur la détente.
    const N = this.j >= 0 ? H.gauche : undefined; let mg: ReturnType<typeof mainGauche> | null = null;
    if (N) {
      // La poche, vue de l'arme : le chargeur y attend la tête en bas. Par ses yeux, ou couché, il le prend hors de vue, plus près.
      c.prendre(r); const [pA, qA] = tenue(), A: Place = { p: pA, q: qA }, [pP, qP] = M.poche(c), I = mettre(inverse(A), { p: pP.add(new Vector3(-0.026 * m, -0.043 * m, 0).applyQuaternion(qP)), q: qP.multiply(tourner(Z, 0.178 - Math.PI)) }), w = 1 - (1 - yeux) * (1 - e.ventre) * (1 - 0.65 * e.bas); I.p.divideScalar(m);
      const poche: Place = { p: I.p.lerp(new Vector3(-0.16, -0.27, -0.12), w), q: I.q.slerp(tourner(Z, -0.5).multiply(tourner(X, 0.3)), w) }; mg = mainGauche(this.j, e.vide ?? true, poche, N.ou); const x = chargeurNeuf(this.j, poche); this.neuf.p.copy(x.p); this.neuf.q.copy(x.q);
    }
    const d = this.doigts, loge = 1 - entre(joue, 0.8, 1) * +(this.i < 0); this.rang.forEach((o, i) => { const g = mv.maniement.doigts[i].endsWith('l'), x = g ? mg && N ? N.doigts[mg.a][i].clone().slerp(N.doigts[mg.b][i], mg.k).slerp(N.doigts.ouverte[i], mg.ouvre * (mv.maniement.doigts[i].startsWith('thumb') ? (mg.a === 'tient' && mg.b === 'pousse' ? 0.8 : 0.25) : 0.8)) : new Quaternion(...(G.doigts.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number])).slerp(H.doigts[i], pose) : H.doigts[i].clone().slerp(H.tendu[i], loge); if (!g && this.i < 0 && loge > 0 && loge < 1 && mv.maniement.doigts[i].startsWith('index_0')) { const de = 1 - loge, base = mv.maniement.doigts[i].startsWith('index_01'); x.copy(H.tendu[i]).slerp(H.doigts[i], base ? entre(de, 0, 0.55) : entre(de, 0.45, 1)); if (base) x.premultiply(tourner(Z, -0.22 * Math.sin(Math.PI * de))); } /* L'index s'écarte de la carcasse, puis se plie sur la détente : il contourne le pontet. */ if (B) x.slerp(OUVERTS, g ? 0.6 * (1 - entre(B.rejoint, 0.55, 1)) : 0.75 * B.ouverts); d.q[o * 4] = x.x; d.q[o * 4 + 1] = x.y; d.q[o * 4 + 2] = x.z; d.q[o * 4 + 3] = x.w; }); r.vers(d, B ? entre(e.sortie, 0, 0.12) : sort, this.masque.r);
    c.prendre(r); const [p, q] = tenue(); M.p.copy(p); M.q.copy(q); if (B) { if (B.approche < 1) { const [pE, qE] = M.etui(c); M.p.copy(pE); M.q.copy(qE); } } else if (e.sortie < 0.55) { const [pE, qE] = M.etui(c), w = 1 - entre(e.sortie, 0.38, 0.55); M.p.lerp(pE, w); M.q.slerp(qE, w); }
    // --- La main gauche : par-dessus les doigts de la droite, ou là où le rechargement l'emmène ---
    const leve = B ? B.leve * (1 - e.court) * (1 - e.ventre) : 0, tient = Math.max(leve, entre(deux, 0.2, 1) * entre(e.sortie, 0.75, 1)), I = mg ? { p: mg.ou.p.clone(), q: mg.ou.q } : dansMain('l'), ou = I.p.multiplyScalar(m).applyQuaternion(M.q).add(M.p), qG = M.q.clone().multiply(I.q); let manque = 0, souple = 0; this.suit.p.set(0, 0, 0);
    // Au plus loin de l'arme, elle est à sa ceinture : elle y range et y prend le chargeur, ou la cartouche.
    if (mg) { const v = (a: number, b: number) => Math.min(entre(this.j, a, a + 2.5), 1 - entre(this.j, b - 2.5, b)); souple = Math.max(0.95 * Math.min(entre(this.j, J.part, J.part + 3), 1 - entre(this.j, 40, J.sous)), 0.95 * ((e.vide ?? true) ? Math.max(v(J.quitte, J.culasse), v(J.lacheCulasse, 85)) : v(J.quitte, J.finReste))); } else if (this.i >= 0 && yeux < 1) { const w = entre(G.l.p.length(), ...([0.15, 0.29]) as [number, number]) * (1 - yeux) * (1 - e.ventre) * (1 - 0.65 * e.bas); souple = w; if (w > 0) { const [pP] = M.poche(c), la = pP.add(new Vector3(0.02, 0.075, -0.035).multiplyScalar(u)).sub(ou).multiplyScalar(w); ou.add(la); this.suit.p.copy(la).multiplyScalar(ech); } }
    // Dégainer : elle attend devant la poitrine, déjà tournée comme il faut, et l'arme vient à elle.
    if (B && leve) { const attend = 1 - B.rejoint, centre = M.place(c, 'upperarm_l').add(M.place(c, 'upperarm_r')).multiplyScalar(0.5); ou.lerp(B.gauche.clone().multiplyScalar(u).applyQuaternion(cap).add(centre), attend); qG.slerp(cap.clone().multiply(H.l.q), attend); this.vient.l = { v: B.coude.l, k: 1 - fini }; }
    // Elle y va par le plus court, devant lui : c'est la main que l'on mène, pas chaque os.
    if (tient > 0 && tient < 1) { const ici = this.creux(c, 'l'), x = X.clone().applyQuaternion(this.delta(c, 'spine_03')); ou.lerp(ici, 1 - tient).addScaledVector(x, 0.06 * u * Math.sin(Math.PI * tient)); qG.slerp(M.tour(c, 'hand_l'), 1 - tient); souple = Math.max(souple, 1 - tient); }
    souple = Math.max(souple, 0.9 * e.ventre * Math.max(charge, entre(Math.abs(e.lacet), 0.05, 0.4))); if (tient > 0) { a.copier(r); manque = this.tendre(a, c, 'l', ou, qG, souple, suit * (1 - charge)); this.vient.l.k = 0; r.vers(a, entre(tient, 0, 0.3), this.bras.l); r.vers(d, tient, this.masque.l); }
    // Bras trop courts pour cette arme : il la tient un peu plus près, jusqu'à ce que la main gauche l'atteigne vraiment.
    if (tient > 0.99 && joue > 0.99 && this.i < 0) this.pres = Math.min(0.12 * u, Math.max(0, this.pres + (manque > 1e-4 ? 0.6 * manque : -2e-4)));
    c.prendre(r); M.ecart.l = tient > 0.99 && this.i < 0 ? Math.max(manque, this.creux(c, 'l').distanceTo(ou)) : 0; M.ecart.r = k > 0.99 ? this.creux(c, 'r').distanceTo(P.clone().add(D.p.clone().multiplyScalar(m).applyQuaternion(Q))) : 0;
    // Le chargeur qu'il tient suit sa vraie main ; sous le puits, il est déjà dans l'axe.
    if (N && this.j >= J.touche - 1 && this.j < J.tient) { const vrai = mettre(mettre(inverse({ p: M.p, q: M.q }), { p: this.creux(c, 'l'), q: M.tour(c, 'hand_l') }), { p: new Vector3(), q: new Quaternion() }); vrai.p.divideScalar(m); const x = mettre(vrai, inverse(N.ou.tient)), w = Math.min(entre(this.j, J.touche - 1, J.prend + 1), 1 - entre(this.j, J.sous - 3, J.sous)); this.neuf.p.lerp(x.p, w); this.neuf.q.slerp(x.q, w); }
    this.pince.copy(M.place(c, 'thumb_03_l').add(M.place(c, 'index_03_l')).multiplyScalar(0.5 * ech));
    M.poserCeinture(c, ech); M.oeil.copy(new Vector3(0, T.mire * m, 0).applyQuaternion(M.q).add(M.p)).addScaledVector(X.clone().applyQuaternion(M.q), -loin); /* Pendant qu'il dégaine, son œil reste dans sa tête. */ if (B) M.oeil.lerp(O, 1 - fini); M.oeil.multiplyScalar(ech); M.p.multiplyScalar(ech); M.gauche.copy(this.creux(c, 'l')).multiplyScalar(ech); M.gaucheQ.copy(M.tour(c, 'hand_l'));
  }
}
