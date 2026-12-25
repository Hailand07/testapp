import { Matrix4, Quaternion, Vector3 } from 'three';
import type { NomDessin } from './arsenal';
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
}
/** Les moments du rechargement, lus dans la capture : la main quitte l'arme, prend le chargeur, l'emporte à la ceinture, en ramène un, le pousse, arme la culasse, revient. */
export const RECHARGE = {
  longue: { quitte: 0.1, prend: 0.2, sort: 0.25, entre: 0.55, pousse: 0.62, arme: 0.76, revient: 0.9 },
  courte: { quitte: 0.04, prend: 0, sort: 0.06, entre: 0.5, pousse: 0.6, arme: 0.72, revient: 0.92 },
} as const;
/** Une arme courte dans la main droite : de combien elle est au-dessus et devant le creux de la paume (m) ; et la paume gauche, contre les doigts de la droite. */
const CREUX: P3 = [0.012, 0.012, 0.008], SOUTIEN: P3 = [0.012, -0.024, -0.02], DETENTE = new Vector3(0.046, 0.013, 0);
/** Ce qu'un poignet peut plier (rad). */
const POIGNET = 1.05;
/** À quelle distance de la poignée est un point (m) : un bloc penché, aux bords ronds ; `plus` : l'épaisseur des doigts déjà posés dessus. */
const poignee = (v: Vector3, plus: number): number => { const x = v.x + 0.0125 - plus * 0.45, y = v.y + 0.022, a = x * 0.983 - y * 0.185, b = x * 0.185 + y * 0.983, r = 0.007, q = [Math.abs(a) - 0.0245 - plus * 0.5 + r, Math.abs(b) - 0.07 + r, Math.abs(v.z) - 0.017 - plus + r]; return Math.hypot(...q.map((k) => Math.max(0, k))) + Math.min(0, Math.max(...q)) - r; };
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
  /** Le chargeur, quand il est dans la main gauche. */ readonly chargeur = { p: new Vector3(), q: new Quaternion() }; private lie!: Quaternion;
  /** De combien chaque paume est loin de ce qu'elle doit tenir (m), quand elle le tient. */ readonly ecart = { l: 0, r: 0 };
  /** L'œil qui vise, derrière la mire. */
  readonly oeil = new Vector3();
  private readonly bras: Float32Array; private readonly brasD: Float32Array; private readonly doigtsD: Float32Array; private readonly doigtsG: Float32Array; private readonly index: Float32Array;
  private a: Pose; private b: Pose; private poignee: Record<'longue' | 'courte', { D: Quaternion; G: Quaternion; buste: Quaternion; tete: Quaternion }>;
  private i: Record<string, number>;
  constructor(private mv: Mouvements, corps: Corps) {
    this.a = mv.pose(); this.b = mv.pose(); this.bras = mv.branche('clavicle_l', 'clavicle_r'); this.brasD = mv.branche('clavicle_r'); this.doigtsD = mv.branche(...['thumb', 'index', 'middle', 'ring', 'pinky'].map((d) => `${d}_01_r`)); this.doigtsG = mv.branche(...['thumb', 'index', 'middle', 'ring', 'pinky'].map((d) => `${d}_01_l`)); this.index = mv.branche('index_01_r');
    this.i = Object.fromEntries(mv.os.map((o, i) => [o, i]));
    // Comment la main est posée sur l'arme : lu dans la capture, au moment où elle vise droit devant.
    const lire = (clip: string) => { mv.lire(clip, 0, this.a); corps.prendre(this.a); return { D: this.tour(corps, 'hand_r'), G: this.tour(corps, 'hand_l'), buste: this.tour(corps, 'spine_03'), tete: this.tour(corps, 'head') }; };
    this.poignee = { longue: lire('arme_tire'), courte: lire('poing_joue') };
    // La main gauche est le miroir de la droite, tournée vers l'avant : les pouces se suivent, le talon de la main ferme la poignée.
    const D = this.poignee.courte.D.clone().multiply(this.droit('hand_r')); this.poignee.courte.G = new Quaternion(-D.x, -D.y, D.z, D.w).premultiply(new Quaternion().setFromAxisAngle(Z, -0.4)).multiply(this.droit('hand_l').invert());
    // Comment la main gauche tient le chargeur : comme au moment où elle l'enfonce.
    mv.lire('poing_recharge', RECHARGE.courte.entre, this.a); corps.prendre(this.a); const qL = this.tour(corps, 'hand_l').invert(), qW = this.tour(corps, 'hand_r').multiply(this.poignee.courte.D.clone().invert());
this.lie = qL.multiply(qW);
  }
  /** Les doigts sur une arme courte : chacun se ferme, phalange après phalange, comme se ferme un poing, jusqu'à toucher. `doigt` : l'index sur la détente. */
  private prise!: Pose; private doigt!: Pose; /** De combien chaque doigt manque ce qu'il touche (m). */ serre: Record<string, number> = {};
  private prises = new WeakMap<Corps, { prise: Pose; doigt: Pose; serre: Record<string, number> }>();
  private serrer(c: Corps): void {
    const deja = this.prises.get(c); if (deja) { ({ prise: this.prise, doigt: this.doigt, serre: this.serre } = deja); return; } this.serre = {};
    const { mv } = this, G = this.poignee.courte, ouvert = mv.lire('repos', 0, mv.pose()), ferme = mv.lire('poing', 0, mv.pose()), p = mv.lire('poing_joue', 0, mv.pose()), m = c.haut / 1.75;
    const plier1 = (o: string, t: number) => { const k = this.i[o] * 4, A = new Quaternion(...ouvert.q.subarray(k, k + 4)), B = new Quaternion(...ferme.q.subarray(k, k + 4)), R = A.clone().invert().multiply(B); if (R.w < 0) R.set(-R.x, -R.y, -R.z, -R.w); const a = 2 * Math.acos(Math.min(1, R.w)), n = Math.sqrt(Math.max(1e-9, 1 - R.w * R.w)); A.multiply(new Quaternion().setFromAxisAngle(new Vector3(R.x / n, R.y / n, R.z / n), a * t)).normalize(); p.q.set([A.x, A.y, A.z, A.w], k); };
    // Un point d'un doigt, vu de l'arme que tient cette main.
    const vu = (s: 'l' | 'r', v: Vector3): Vector3 => { const q = this.tour(c, `hand_${s}`).multiply((s === 'r' ? G.D : G.G).clone().invert()), [x, y, z] = s === 'r' ? CREUX.map((k) => -k) : SOUTIEN; return v.sub(this.paume(c, s)).applyQuaternion(q.invert()).divideScalar(m).add(new Vector3(x, y, z)); };
    const bout = (o: string): [Vector3, Vector3] => { const [d, , s] = o.split('_'), A = this.place(c, o), n = +o.split('_')[1], B = n < 3 ? this.place(c, `${d}_0${n + 1}_${s}`) : A.clone().multiplyScalar(2).sub(this.place(c, `${d}_02_${s}`)).lerp(A, 0.2); return [A.clone().lerp(B, 0.5), B]; };
    for (const s of ['r', 'l'] as const) for (const d of s === 'r' ? ['middle', 'ring', 'pinky'] : ['index', 'middle', 'ring', 'pinky']) {
      for (const n of [1, 2, 3]) plier1(`${d}_0${n}_${s}`, -0.25);
      for (const n of [1, 2, 3]) { const o = `${d}_0${n}_${s}`; for (let t = -0.25; t <= 1.25; t += 0.03) { plier1(o, t); c.prendre(p); if (bout(o).some((v) => poignee(vu(s, v), s === 'l' ? 0.017 : 0) < 0.0085)) break; } }
    }
    // Un doigt qui va à un endroit précis : le pouce le long de la carcasse, l'index sur la détente.
    const viser = (s: 'l' | 'r', d: string, but: Vector3): void => {
      const o = [1, 2, 3].map((n) => `${d}_0${n}_${s}`), [u0, u1] = d === 'thumb' ? [-0.8, 1.6] : [-0.4, 1]; let pres = 9, garde = [0, 0, 0];
      const mettre = (u: number, t: number, v: number): void => { plier1(o[0], u); plier1(o[1], t); plier1(o[2], t * 0.7); c.prendre(p); if (!v) return; const q = this.tour(c, `hand_${s}`), z = Z.clone().applyQuaternion(q.clone().multiply((s === 'r' ? G.D : G.G).clone().invert())); this.donner(p, o[0], q, new Quaternion().setFromAxisAngle(z, v).multiply(this.tour(c, o[0]))); c.prendre(p); };
      const essai = (u: number, t: number, v: number): void => { mettre(u, t, v); const e = vu(s, bout(o[2])[1]).distanceTo(but), k = e + 0.003 * Math.abs(u - t) + 0.004 * Math.abs(v); if (k < pres) { pres = k; garde = [u, t, v]; this.serre[`${d}_${s}`] = e; } };
      for (let v = -0.5; v <= 0.5; v += 0.125) for (let u = u0; u <= u1; u += 0.2) for (let t = u0; t <= u1; t += 0.2) essai(u, t, v);
      for (let n = 0, h = 0.1; n < 5; n++, h *= 0.6) for (const [a, b, d] of [[h, 0, 0], [-h, 0, 0], [0, h, 0], [0, -h, 0], [0, 0, h], [0, 0, -h]]) essai(garde[0] + a, garde[1] + b, garde[2] + d);
      mettre(garde[0], garde[1], garde[2]);
    };
    viser('r', 'thumb', new Vector3(0.022, 0.03, -0.022)); viser('l', 'thumb', new Vector3(0.05, 0.026, -0.026));
    viser('r', 'index', new Vector3(0.066, 0.034, 0.02)); this.prise = mv.pose().copier(p); viser('r', 'index', DETENTE); this.doigt = p; this.prises.set(c, { prise: this.prise, doigt: this.doigt, serre: this.serre });
  }
  /** La rotation d'un os dans le corps, dans le repère du pliage. */
  private tour(c: Corps, os: string): Quaternion { const k = this.i[os] * 4, T = c.tourne; return plierQ(new Quaternion(T[k], T[k + 1], T[k + 2], T[k + 3])).normalize(); }
  private place(c: Corps, os: string): Vector3 { const k = this.i[os] * 3; return plier(new Vector3(c.ou[k], c.ou[k + 1], c.ou[k + 2])); }
  /** Donne à un os cette rotation dans le corps, en laissant ce qui le porte. `porte` : la rotation de son parent. */
  private donner(p: Pose, os: string, porte: Quaternion, q: Quaternion): void { const k = this.i[os] * 4, l = deplierQ(porte.clone().invert().multiply(q)); p.q[k] = l.x; p.q[k + 1] = l.y; p.q[k + 2] = l.z; p.q[k + 3] = l.w; }
  private parent(os: string): string { return this.mv.os[this.mv.parent[this.i[os]]]; }
  private paume(c: Corps, m: 'l' | 'r'): Vector3 { return new Vector3(...c.pres(`hand_${m}`, [m === 'l' ? 0.085 : -0.085, -0.045, 0.01])); }

  /** Le haut du corps se tient comme la capture : ses trois vertèbres se partagent le chemin. */
  private redresser(p: Pose, c: Corps, os: string[], but: Quaternion, k: number): void {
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
    if (!TENUES[e.n].longue) { this.poserCourte(r, c, e, ech); return; }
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
  /**
   * Une arme courte. Elle est soudée à la main droite, comme dans la vie : où va la main, elle va.
   * Pendue au bout du bras, ses bras sont ceux de la marche ; prête, en joue, au rechargement, ce sont ceux de la capture ; on ne corrige que les derniers centimètres.
   */
  private poserCourte(r: Pose, c: Corps, e: Etat, ech: number): void {
    this.serrer(c); const { mv, a, b } = this, T = TENUES[e.n], G = this.poignee.courte, m = 1 / ech, u = c.haut / 1.75, creux = (q: Quaternion): Vector3 => new Vector3(...CREUX).multiplyScalar(u).applyQuaternion(q), f = e.recharge, M = RECHARGE.courte;
    const bord = 0.2 - 0.1 * Math.max(e.garde ?? 0, e.joue), charge = f < 0 ? 0 : Math.min(entre(f, 0, bord), 1 - entre(f, 1 - bord, 1)), sort = entre(e.sortie, 0.5, 1), joue = e.joue * (1 - charge), deux = Math.max(e.garde ?? 0, e.joue, charge), k = deux * sort;
    // --- Le haut du corps, tel qu'il a été saisi : prêt (l'arme basse), en joue, au rechargement ---
    // Prête : les bras baissent, le dos reste droit.
    mv.lire('poing_pret', e.air, a); if (e.joue) a.vers(mv.lire('poing_joue', e.air, b), e.joue); if (charge) a.vers(mv.lire('poing_recharge', f, b), charge);
    c.prendre(a); const buste = this.tour(c, 'spine_03'), visage = this.tour(c, 'head'), bras0 = this.place(c, 'hand_r').distanceTo(this.place(c, 'upperarm_r'));
    const debout = (1 - e.marche) * (1 - e.court) * (1 - e.bas) * (1 - e.ventre) * sort * Math.max(e.joue, charge, 0.6 * (e.garde ?? 0)); if (debout > 0) r.vers(a, debout);
    r.vers(a, k, this.bras); const baisse = k * (1 - joue) * (1 - charge); if (baisse > 0) { c.prendre(r); this.donner(r, 'upperarm_r', this.tour(c, 'clavicle_r'), new Quaternion().setFromAxisAngle(Z, -0.62 * baisse).multiply(this.tour(c, 'upperarm_r'))); }
    r.vers(this.prise, sort, this.doigtsD); if (joue) r.vers(this.doigt, sort * entre(joue, 0.8, 1), this.index);
    c.prendre(r); const tete = this.tour(c, 'head');
    const pointe = new Quaternion().setFromAxisAngle(Z, e.leve * 0.55 * joue + 0.03 * e.secousse).premultiply(new Quaternion().setFromAxisAngle(Y, e.lacet * 0.7 * joue));
    this.redresser(r, c, ['spine_01', 'spine_02', 'spine_03'], pointe.multiply(buste), k * (1 - e.ventre) * (joue + (1 - joue) * 0.7)); this.redresser(r, c, ['neck_01', 'head'], tete, 0.999 * sort);
    // Il regarde ce que font ses mains pendant qu'il recharge.
    if (charge) this.redresser(r, c, ['neck_01', 'head'], visage.premultiply(new Quaternion().setFromAxisAngle(Z, -0.22)), 0.85 * charge * (1 - e.ventre));
    const vise = new Quaternion().setFromAxisAngle(Y, e.lacet).multiply(new Quaternion().setFromAxisAngle(Z, e.leve));
    if (joue * sort > 0) {
      c.prendre(r); const cou = vise.clone().multiply(new Quaternion().setFromAxisAngle(Z, -0.34)).multiply(this.droit('neck_01').invert()), port = vise.clone().multiply(new Quaternion().setFromAxisAngle(X, 0.04)).multiply(this.droit('head').invert());
      const qC = this.tour(c, 'neck_01').slerp(cou, joue * sort * (1 - 0.7 * e.ventre)), qT = this.tour(c, 'head').slerp(port, joue * sort); this.donner(r, 'neck_01', this.tour(c, 'spine_03'), qC); this.donner(r, 'head', qC, qT);
    }
    // --- La sortir, la ranger : le bras de quelqu'un qui dégaine, coude en arrière, la main sur la crosse ---
    if (e.sortie < 1) {
      const s = e.sortie, w = Math.min(entre(s, 0, 0.3), 1 - entre(s, 0.52, 0.95));
      c.prendre(mv.lire('degaine', s, b)); const face = X.clone().applyQuaternion(this.tour(c, 'spine_03').multiply(this.droit('spine_03'))), droit = new Quaternion().setFromAxisAngle(Y, Math.atan2(face.z, face.x)), q = ['upperarm_r', 'lowerarm_r', 'hand_r'].map((o) => this.tour(c, o).premultiply(droit)); c.prendre(r); let porte = this.tour(c, 'clavicle_r');
      ['upperarm_r', 'lowerarm_r', 'hand_r'].forEach((o, i) => { const t = this.tour(c, o).slerp(q[i], w); this.donner(r, o, porte, t); porte = t; });
      const [pE, qE] = this.etui(c); this.tendre(r, c, 'r', pE.sub(creux(qE)), qE.clone().multiply(G.D), Math.min(entre(s, 0.1, 0.36), 1 - entre(s, 0.44, 0.72)), 0, POIGNET);
    }
    // --- En joue : la mire devant l'œil droit, le bras aussi tendu que dans la capture ---
    c.prendre(r); const [ox, oy, oz] = c.oeilDroit, O = new Vector3(...c.suivre(this.i.head, ox, oy, oz)), axe = X.clone().applyQuaternion(vise); let loin = 0.5 * u;
    if (joue * sort > 0) {
      const qJ = vise.clone(), pJ = O.clone(); if (e.yeux && e.mire < 1) { const w = e.yeux * (1 - e.mire); pJ.add(new Vector3(0, -0.075, 0.06).multiplyScalar(w * m).applyQuaternion(vise)); qJ.multiply(new Quaternion().setFromAxisAngle(Y, 0.04 * w)).multiply(new Quaternion().setFromAxisAngle(Z, 0.03 * w)); }
      pJ.add(new Vector3(0, -T.mire * m, 0).applyQuaternion(vise));
      pJ.sub(creux(qJ)); const qM = qJ.clone().multiply(G.D), retrait = this.place(c, 'hand_r').sub(this.paume(c, 'r')).applyQuaternion(this.tour(c, 'hand_r').invert()).applyQuaternion(qM), B = pJ.clone().add(retrait).sub(this.place(c, 'upperarm_r')), p = B.dot(axe);
      loin = -p + Math.sqrt(Math.max(0, p * p - B.lengthSq() + bras0 * bras0)); pJ.addScaledVector(axe, loin);
      // Le recul : les mains reculent, le canon se lève, les coudes plient ; puis tout revient.
      if (e.secousse) { pJ.addScaledVector(axe, -0.045 * e.secousse * m).add(new Vector3(0, 0.012 * e.secousse * m, 0)); qJ.multiply(new Quaternion().setFromAxisAngle(Z, 0.2 * e.secousse)); }
      this.tendre(r, c, 'r', pJ, qJ.multiply(G.D), joue * sort, 0, POIGNET);
    }
    // Il recharge devant lui, l'arme sous les yeux ; par ses yeux, on voit ce que font ses mains.
    if (charge * sort > 0) { c.prendre(r); this.tendre(r, c, 'r', this.paume(c, 'r').add(new Vector3(0.11, -0.13, -0.07).lerp(new Vector3(0.2, 0.03, -0.15).add(new Vector3(0.07, 0.05, -0.12).multiplyScalar(Math.min(entre(f, 0.36, 0.64), 1 - entre(f, 0.78, 0.94)))), e.yeux).multiplyScalar(u * charge * (1 - 0.7 * e.ventre))), this.tour(c, 'hand_r'), 1, 0, 0.95); }
    c.prendre(r); this.q.copy(this.tour(c, 'hand_r').multiply(G.D.clone().invert())); this.p.copy(this.paume(c, 'r')).add(creux(this.q));
    if (e.sortie < 0.55) { const [pE, qE] = this.etui(c), w = 1 - entre(e.sortie, 0.38, 0.55); this.p.lerp(pE, w); this.q.slerp(qE, w); }
    // --- La main gauche enveloppe la droite ; au rechargement, elle va à la ceinture et revient avec le chargeur ---
    const dans = (v: P3): Vector3 => new Vector3(...v).multiplyScalar(m).applyQuaternion(this.q).add(this.p); this.enMain = false;
    let tient = entre(deux, 0.45, 1) * entre(e.sortie, 0.8, 1);
    if (f >= 0) {
      tient *= Math.max(1 - entre(f, M.quitte - 0.04, M.quitte + 0.08), entre(f, M.revient - 0.12, M.revient)); this.enMain = T.chargeur && f > 0.25 && f < M.entre;
      // Il prend un chargeur dans la poche de sa ceinture.
      const [pP, qP] = this.poche(c), prend = T.chargeur ? Math.min(entre(f, 0.12, 0.23), 1 - entre(f, 0.27, 0.36)) : Math.min(entre(f, 0.12, 0.23), 1 - entre(f, 0.25, 0.34)); this.tendre(r, c, 'l', pP.add(new Vector3(0, 0.035 * m, 0)), this.tour(c, 'hand_l'), prend, 0, POIGNET); r.vers(this.prise, 0.6 * Math.min(entre(f, 0.2, 0.25), 1 - entre(f, M.entre - 0.04, M.entre + 0.02)), this.doigtsG);
      // Le chargeur se présente sous la poignée, puis glisse dedans, dans son axe ; la paume finit de le pousser.
      const glisse = 0.075 * (1 - entre(f, M.entre - 0.09, M.entre)), pris = Math.min(entre(f, M.entre - 0.22, M.entre - 0.08), 1 - entre(f, M.pousse, M.pousse + 0.12)), sous = (v: P3): P3 => (T.chargeur ? [v[0] - 0.185 * glisse, v[1] - 0.983 * glisse, v[2]] : v);
      if (pris > 0) this.tendre(r, c, 'l', dans(sous(T.charge)), this.tour(c, 'hand_l'), pris, 0, POIGNET);
      // Puis elle coiffe la culasse, doigts en travers, la tire en arrière et la lâche.
      const coiffe = T.chargeur ? Math.min(entre(f, M.pousse + 0.01, M.arme - 0.055), 1 - entre(f, M.arme + 0.02, M.arme + 0.1)) : 0;
      if (coiffe > 0) {
        c.prendre(r); const qL = this.tour(c, 'hand_l'), long = this.place(c, 'middle_01_l').sub(this.place(c, 'hand_l')), large = this.place(c, 'index_01_l').sub(this.place(c, 'pinky_01_l')), pose = (d: Vector3, i: Vector3): Quaternion => new Quaternion().setFromRotationMatrix(repere(d, i));
        const but = pose(new Vector3(0.15, 0.75, 1).applyQuaternion(this.q), new Vector3(-1, 0, 0.25).applyQuaternion(this.q)).multiply(pose(long, large).invert()).multiply(qL);
        this.tendre(r, c, 'l', dans([-0.045 - 0.04 * entre(f, M.arme - 0.06, M.arme + 0.007), 0.078, -0.034]), qL.slerp(but, coiffe), coiffe, 0, POIGNET); r.vers(this.prise, 0.6 * coiffe, this.doigtsG);
      }
      if (this.enMain) {
        // Serré dans la main, il tourne avec elle ; à l'entrée, il prend l'axe de la poignée.
        c.prendre(r); const qL = this.tour(c, 'hand_l'), k = entre(f, M.entre - 0.2, M.entre - 0.08);
        qL.multiply(this.lie); qL.copy(qP.multiply(new Quaternion().setFromAxisAngle(X, Math.PI)).slerp(qL, entre(f, 0.27, 0.36))); const v = this.paume(c, 'l').sub(new Vector3(...T.charge).multiplyScalar(m).applyQuaternion(qL));
        this.chargeur.p.copy(v.lerp(dans(sous([0, 0, 0])), k)).multiplyScalar(ech); this.chargeur.q.copy(qL).slerp(this.q, k);
      }
    }
    this.tendre(r, c, 'l', dans(SOUTIEN), this.q.clone().multiply(G.G), tient, 0, POIGNET); r.vers(this.prise, tient, this.doigtsG);
    c.prendre(r); this.ecart.l = tient > 0.99 ? this.paume(c, 'l').distanceTo(dans(SOUTIEN)) : 0; this.ecart.r = this.paume(c, 'r').add(creux(this.q)).distanceTo(this.p) * +(e.sortie >= 0.55);
    for (const n of ['etui', 'poche'] as const) { const [p, q] = this[n](c); this.ceinture[n].p.copy(p).multiplyScalar(ech); this.ceinture[n].q.copy(q); }
    this.gauche.copy(this.paume(c, 'l')).multiplyScalar(ech); this.gaucheQ.copy(this.tour(c, 'hand_l')); this.oeil.copy(new Vector3(0, T.mire * m, 0).applyQuaternion(this.q).add(this.p)).addScaledVector(X.clone().applyQuaternion(this.q), -loin).multiplyScalar(ech); this.p.multiplyScalar(ech);
  }
  hausser(d: number): void { this.p.y += d; this.gauche.y += d; this.oeil.y += d; this.chargeur.p.y += d; this.ceinture.etui.p.y += d; this.ceinture.poche.p.y += d; }
  /** À sa ceinture : l'étui à droite, là où est l'arme quand elle y est ; la poche à chargeurs à gauche, un peu devant. */
  readonly ceinture = { etui: { p: new Vector3(), q: new Quaternion() }, poche: { p: new Vector3(), q: new Quaternion() } };
  private bassin(c: Corps, ou: P3): [Vector3, Quaternion] { const q = this.tour(c, 'pelvis').multiply(this.droit('pelvis')); return [this.place(c, 'pelvis').add(new Vector3(...ou).multiplyScalar(c.haut / 1.75).applyQuaternion(q)), q]; }
  private etui(c: Corps): [Vector3, Quaternion] { const [p, q] = this.bassin(c, [-0.02, 0.07, 0.192]); return [p, q.multiply(new Quaternion().setFromAxisAngle(X, -0.2)).multiply(new Quaternion().setFromAxisAngle(Z, -Math.PI / 2 - 0.06))]; }
  private poche(c: Corps): [Vector3, Quaternion] { const [p, q] = this.bassin(c, [0.07, 0.06, -0.206]); return [p, q.multiply(new Quaternion().setFromAxisAngle(Y, 0.4)).multiply(new Quaternion().setFromAxisAngle(X, 0.24))]; }
  /** Ce qui remet un os du repos dans l'axe du corps. */
  private droit(os: string): Quaternion { const k = this.i[os] * 4, R = this.mv.repos; return plierQ(new Quaternion(R[k], R[k + 1], R[k + 2], R[k + 3])).invert(); }
}
/** Un repère dont x suit cet axe, et y va au plus près de ce haut. */
const repere = (x: Vector3, y: Vector3): Matrix4 => { const a = x.clone().normalize(), c = a.clone().cross(y).normalize(); return new Matrix4().makeBasis(a, c.clone().cross(a), c); };
