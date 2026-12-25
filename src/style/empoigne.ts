import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Courte, Place } from './maniement';

/**
 * Empoigner une arme courte à deux mains. Les paumes se placent comme sur les photos et les figures du manuel de tir au pistolet de l'armée américaine (FM 3-23.35, « fist grip », domaine public) :
 * la droite haute, sa fourche derrière la crosse, le majeur contre le pontet ; la gauche comble l'autre côté, l'index sous le pontet, ses doigts par-dessus ceux de la droite ; les deux pouces à gauche, vers l'avant.
 * Puis chaque doigt se referme, phalange après phalange, jusqu'à toucher : la crosse, ou l'autre main. Rien n'est posé doigt par doigt, et chaque corps a sa prise à lui.
 * Repère de l'arme : x vers la bouche, y en haut, z à droite (m). Aucun affichage.
 */
type P2 = readonly [number, number]; type Cote = 'l' | 'r';
export const DOIGTS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const; type Doigt = (typeof DOIGTS)[number];
/** Une main ouverte, à plat, bras en croix : la base de chaque doigt depuis le poignet, ses trois phalanges, leurs rayons (m). */
export type MainPlate = Record<Doigt, { base: Vector3; os: [Vector3, Vector3, Vector3]; r: [number, number, number] }>;
/** Où est la main (son poignet, sa rotation depuis la main à plat), et la rotation de chaque phalange, dans le repère de l'arme. */
export interface Prise { main: Place; doigts: Record<Doigt, Quaternion[]>; bouts: Record<Doigt, Vector3[]> }

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const autour = (a: Vector3, x: number): Quaternion => new Quaternion().setFromAxisAngle(a, x);
/** Le profil de chaque arme, là où des mains la touchent, et sa demi-épaisseur ; le trou du pontet n'est pas plein. */
const PROFIL: Record<Courte, [P2[], number][]> = {
  pistolet: [[[[-0.047, 0.034], [-0.037, 0.018], [-0.036, -0.005], [-0.052, -0.066], [-0.054, -0.09], [0, -0.09], [0.004, -0.076], [0.019, -0.012], [0.028, 0.0], [0.03, 0.034]], 0.0164], [[[-0.064, 0.04], [0.138, 0.034], [0.138, 0.05], [-0.064, 0.05]], 0.0108], [[[-0.068, 0.05], [0.143, 0.05], [0.143, 0.0845], [-0.068, 0.0845]], 0.0132], [[[0.024, -0.003], [0.036, -0.01], [0.066, -0.01], [0.079, -0.003], [0.074, 0], [0.063, -0.005], [0.039, -0.005], [0.03, 0.003]], 0.0108]],
  barillet: [[[[-0.043, 0.042], [-0.034, 0.012], [-0.035, -0.018], [-0.05, -0.05], [-0.07, -0.076], [-0.07, -0.088], [-0.03, -0.09], [-0.02, -0.08], [-0.01, -0.05], [0, -0.018], [0.004, 0.012], [0.0, 0.044]], 0.0155], [[[-0.046, 0.044], [0.0, 0.0], [0.03, 0.022], [0.074, 0.026], [0.086, 0.036], [0.086, 0.094], [-0.03, 0.094]], 0.0088], [[[0.02, 0.043], [0.071, 0.043], [0.071, 0.084], [0.02, 0.084]], 0.0205], [[[0.012, 0.0], [0.03, -0.013], [0.062, -0.013], [0.074, 0.0], [0.074, 0.026], [0.069, 0.026], [0.068, 0.004], [0.06, -0.008], [0.032, -0.008], [0.018, 0.004]], 0.005]],
};
/** Où va chaque main. `mcp` : la base du majeur droit (de l'index gauche), en x et en y ; `pique` : de combien la main descend vers l'avant ; `ouvre` : de combien elle s'écarte du canon vers l'avant. `sous` : le dessous du pontet. `pouce` : où passe chaque pouce (x, y). */
const POSE: Record<Courte, { sous: number; r: { x: number; devant: number; pique: number; ouvre: number; pouce: [P2, P2] }; l: { x: number; devant: number; pique: number; ouvre: number; pouce: [P2, P2] }; detente: P2; carcasse: P2 }> = {
  pistolet: { sous: -0.01, r: { x: -0.02, devant: 0.018, pique: 0.24, ouvre: 0.14, pouce: [[-0.012, 0.043], [0.026, 0.044]] }, l: { x: 0.004, devant: 0.018, pique: 0.24, ouvre: 0, pouce: [[0.026, 0.026], [0.066, 0.04]] }, detente: [0.05, 0.012], carcasse: [0.09, 0.04] },
  barillet: { sous: -0.013, r: { x: -0.026, devant: 0.002, pique: 0.3, ouvre: 0.14, pouce: [[-0.02, 0.04], [0.008, 0.026]] }, l: { x: -0.004, devant: 0.002, pique: 0.24, ouvre: 0, pouce: [[-0.004, 0.026], [0.03, 0.022]] }, detente: [0.042, 0.008], carcasse: [0.07, 0.034] },
};
/** La distance d'un point à un profil épais (négative : dedans). */
function plaque([L, e]: [P2[], number], p: Vector3): number {
  let d = Infinity, dedans = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
    const [ax, ay] = L[i], [bx, by] = L[j], ex = bx - ax, ey = by - ay, wx = p.x - ax, wy = p.y - ay, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
    if (ay > p.y !== by > p.y && p.x < ((bx - ax) * (p.y - ay)) / (by - ay) + ax) dedans = !dedans;
  }
  // Les arêtes sont arrondies : une main n'y sent pas un angle vif.
  const o = 0.006, u = (dedans ? -d : d) + o, v = Math.abs(p.z) - e + o; return Math.min(Math.max(u, v), 0) + Math.hypot(Math.max(u, 0), Math.max(v, 0)) - o;
}
interface Boudin { a: Vector3; b: Vector3; r: number }
const auBoudin = ({ a, b, r }: Boudin, p: Vector3): number => { const u = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(u) / u.lengthSq())); return p.distanceTo(u.multiplyScalar(t).add(a)) - r; };

/** Referme les deux mains sur cette arme. */
export function empoigner(n: Courte, mains: Record<Cote, MainPlate>): Record<Cote | 'tendu', Prise> {
  const F = PROFIL[n], C = POSE[n]; let plein: Boudin[] = [];
  const loin = (p: Vector3): number => Math.min(...F.map((f) => plaque(f, p)), ...plein.map((b) => auBoudin(b, p)));
  const jeu = (a: Vector3, b: Vector3, r: number): number => { let m = Infinity; for (let k = 1; k <= 5; k++) m = Math.min(m, loin(a.clone().lerp(b, k / 5)) - r); return m; };
  const fermer = (s: Cote, index?: P2): Prise => {
    const M = mains[s], sg = s === 'r' ? 1 : -1, P = C[s], mene = s === 'r' ? 'middle' : 'index';
    // La main à plat : doigts vers l'extérieur, paume vers le bas, pouce devant. Elle se dresse, pouce en haut, paume contre la crosse.
    const debout = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, sg), new Vector3(sg, 0, 0)));
    const q = autour(Y, -sg * P.ouvre).multiply(autour(new Vector3(0, 0, 1), -P.pique)).multiply(debout), haut = X.clone().applyQuaternion(q);
    // Les doigts se serrent les uns contre les autres : chacun part droit, puis se rapproche de son voisin.
    const plie = (d: Doigt, serre: number, T: number[]): Quaternion[] => { const v = M[d].os[0], droit = Math.atan2(v.x, v.z * sg); let a = 0; return T.map((t) => { a += t; return q.clone().multiply(autour(Y, -sg * droit + sg * serre)).multiply(autour(X, sg * a)); }); };
    const chaine = (d: Doigt, w: Vector3, Q: Quaternion[]): Vector3[] => { const o = [M[d].base.clone().applyQuaternion(q).add(w)]; Q.forEach((x, k) => o.push(M[d].os[k].clone().applyQuaternion(x).add(o[k]))); return o; };
    // Le premier doigt sous le pontet, la paume au contact de la crosse, ou des doigts qu'elle recouvre.
    const r0 = M[mene].r[0], w = new Vector3(P.x, C.sous - r0 * 0.9, sg * 0.08).sub(M[mene].base.clone().applyQuaternion(q));
    // Sa première phalange longe le côté et finit juste devant : la deuxième passe devant, la troisième revient de l'autre côté.
    const avance = plie(mene, 0, [0])[0], sous = M[mene].os[0].clone().applyQuaternion(avance); w.y -= sous.y * 0.85; w.x += P.devant + M[mene].r[1] * 0.8 - sous.x - P.x + (s === 'l' ? 1.72 * mains.r.middle.r[1] : 0);
    const paume = (): number => { let m = Infinity; for (const d of ['index', 'middle', 'ring', 'pinky'] as const) { const b = M[d].base.clone().applyQuaternion(q).add(w), t = M[d].base.clone().multiplyScalar(0.55).applyQuaternion(q).add(w); m = Math.min(m, jeu(t, b, M[d].r[0] * 1.05)); } return m; };
    for (let k = 0; k < 60 && paume() > -0.001; k++) w.z -= sg * 0.001; for (let k = 0; k < 40 && paume() < -0.0015; k++) w.z += sg * 0.001;
    const doigts = {} as Prise['doigts'], bouts = {} as Prise['bouts'], pose = (d: Doigt, Q: Quaternion[]) => { doigts[d] = Q; bouts[d] = chaine(d, w, Q); };
    const base = (d: Doigt): number => M[d].base.clone().applyQuaternion(q).dot(haut); let ecart = 0;
    const suite: Doigt[] = s === 'r' ? ['middle', 'ring', 'pinky'] : ['index', 'middle', 'ring', 'pinky'];
    suite.forEach((d, i) => {
      let serre = 0; if (i) { const v = suite[i - 1], trop = base(v) - base(d) + ecart - (M[v].r[1] + M[d].r[1]) * 0.76; serre = Math.min(0.35, Math.max(-0.12, Math.asin(Math.max(-0.9, Math.min(0.9, trop / M[d].os[0].length()))))); ecart = Math.sin(serre) * M[d].os[0].length(); }
      const T = [-0.25, 0, 0], touche = (k: number): boolean => { const c = chaine(d, w, plie(d, serre, T)); return jeu(c[k], c[k + 1], M[d].r[k] * 0.86) <= 0 || (k < 2 && jeu(c[k + 1], c[k + 2], M[d].r[k + 1] * 0.72) <= 0); };
      for (let k = 0; k < 3; k++) { const max = [1.5, 1.85, k === 2 ? Math.min(1.1, 0.35 + 0.6 * T[1]) : 0][k]; while (T[k] < max && !touche(k)) T[k] += 0.02; } pose(d, plie(d, serre, T));
    });
    // Un doigt mené par son bout : le pouce le long de la carcasse, l'index sur la détente ou au-dessus. Ses phalanges gardent leur longueur et ne traversent rien.
    const mener = (d: Doigt, buts: Vector3[], repos: Quaternion[]) => {
      const O = chaine(d, w, repos), L = M[d].os.map((v) => v.length()), R = O.map((v) => v.clone());
      for (let t = 0; t < 60; t++) {
        R[3].lerp(buts[1], 0.5); R[2].lerp(buts[0], 0.25); for (const k of [2, 1, 0]) R[k].sub(R[k + 1]).setLength(L[k]).add(R[k + 1]);
        R[0].copy(O[0]); for (const k of [1, 2, 3]) { const e = loin(R[k]) - M[d].r[k - 1] * 0.86; if (e < 0) { const h = 5e-4, g = new Vector3(loin(R[k].clone().addScaledVector(X, h)), loin(R[k].clone().addScaledVector(Y, h)), loin(R[k].clone().add(new Vector3(0, 0, h)))).subScalar(loin(R[k])); if (g.lengthSq()) R[k].addScaledVector(g.normalize(), -e * 0.7); } R[k].sub(R[k - 1]).setLength(L[k - 1]).add(R[k - 1]); }
      }
      let porte = new Quaternion(); const Q = repos.map((x, k) => { const u = M[d].os[k].clone().applyQuaternion(x).applyQuaternion(porte).normalize(), t = new Quaternion().setFromUnitVectors(u, R[k + 1].clone().sub(R[k]).normalize()).multiply(porte); porte = t; return t.clone().multiply(x); }); pose(d, Q);
    };
    if (s === 'r') { const [x, y] = index!, dedans = index === C.detente; mener('index', dedans ? [new Vector3(x + 0.004, y + 0.004, 0.02), new Vector3(x + 0.002, y, 0.0)] : [new Vector3(x - 0.03, y + 0.002, 0.021), new Vector3(x, y + 0.002, 0.019)], plie('index', 0, [0.1, dedans ? 0.6 : 0.05, dedans ? 0.4 : 0.05])); }
    { const [[ax, ay], [bx, by]] = P.pouce, z = -(s === 'r' ? 0.0225 : 0.0215); mener('thumb', [new Vector3(ax, ay, z), new Vector3(bx, by, z)], [q, q, q].map((x) => x.clone())); }
    return { main: { p: w, q }, doigts, bouts };
  };
  const r = fermer('r', C.detente), tendu = fermer('r', C.carcasse); for (const d of DOIGTS) for (let k = 0; k < 3; k++) if (d !== 'index') plein.push({ a: r.bouts[d][k], b: r.bouts[d][k + 1], r: mains.r[d].r[k] * 0.86 }); for (const d of ['index', 'middle', 'ring', 'pinky'] as const) plein.push({ a: r.main.p, b: r.bouts[d][0], r: mains.r[d].r[0] });
  return { r, tendu, l: fermer('l') };
}
