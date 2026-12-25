import { Quaternion, Vector3 } from 'three';

/**
 * Le maniement d'une arme courte, tel qu'il a été animé à la main par DJMaesen (CC BY 4.0) et relevé image par image par `outils/maniement.mjs` : le recul, le rechargement, la main qui quitte l'arme et y revient.
 * Tout est vu de l'arme (x vers la bouche, y en haut, z à droite, en mètres). Aucun affichage ici.
 */
export type Courte = 'pistolet' | 'barillet';
export interface Place { p: Vector3; q: Quaternion }
/** Un instant : l'arme par rapport à sa place au repos, chaque main sur elle, ses pièces qui bougent, et la rotation de chaque phalange dans celle qui la porte. */
export interface Geste { arme: Place; l: Place; r: Place; pieces: [Place, Place]; doigts: Float32Array }
interface Suite { debut: number; images: number; pas: number; temps: Record<string, [number, number]>; prise: Record<'l' | 'r', Record<string, [number, number, number][]>> }

/** D'où leur arme est à la nôtre : la même poignée, à quelques millimètres près. */
const CALE: Record<Courte, [number, number, number]> = { pistolet: [-0.002, -0.004, 0], barillet: [0.011, 0.002, 0] };
/** Notre poignée est un peu plus épaisse, ou plus fine : de combien les mains s'écartent (m) ; où est la détente. */
const EPAIS: Record<Courte, number> = { pistolet: 0.0035, barillet: -0.003 }, DETENTE: Record<Courte, [number, number]> = { pistolet: [0.046, 0.014], barillet: [0.04, 0.008] };
/** Le rechargement : ses morceaux, en images ; à quelle allure il se joue ; pour le barillet, l'aller-retour de la main pour chaque cartouche, et l'instant où elle est au fond de sa chambre. */
const VIDE: [number, number] = [15, 87], RESTE: [number, number] = [99, 150], OUVRE: [number, number] = [15, 50], FERME: [number, number] = [190, 222], CARTOUCHES = [50, 73, 97, 120, 143, 165, 190], AU_FOND = [63, 87, 110, 133, 155, 178], CHASSE = 34, ALLURE: Record<Courte, number> = { pistolet: 1, barillet: 1.2 };
export const morceaux = (n: Courte, vide: boolean, manque: number): [number, number][] => (n === 'pistolet' ? [vide ? VIDE : RESTE] : [OUVRE, [CARTOUCHES[0], CARTOUCHES[Math.max(1, Math.min(6, manque))]], FERME]);
/** Combien de temps il dure (s). */
export const dureeRecharge = (n: Courte, vide: boolean, manque: number): number => morceaux(n, vide, manque).reduce((s, [a, b]) => s + b - a, 0) / 30 / ALLURE[n];
/** À quelle image on en est, `f` allant de 0 à 1. */
export function image(n: Courte, f: number, vide: boolean, manque: number): number {
  const M = morceaux(n, vide, manque); let reste = Math.min(1, Math.max(0, f)) * M.reduce((s, [a, b]) => s + b - a, 0);
  for (const [a, b] of M) { if (reste <= b - a) return a + reste; reste -= b - a; } return M[M.length - 1][1];
}
/** Le barillet pendant le rechargement : les étuis vides sont tombés, tant de cartouches neuves sont dans leurs chambres, une autre est entre ses doigts. */
export const chambres = (i: number): { tombes: boolean; neuves: number; doigts: boolean } => ({ tombes: i >= CHASSE, neuves: AU_FOND.filter((x) => i >= x).length, doigts: AU_FOND.some((x) => i > x - 12 && i < x) });

export class Maniement {
  readonly doigts: string[]; private armes: Record<Courte, Suite>; private D: Int16Array;
  constructor(b: ArrayBuffer) { const n = new DataView(b).getUint32(0, true), t = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { doigts: string[]; armes: Record<Courte, Suite> }; this.doigts = t.doigts; this.armes = t.armes; this.D = new Int16Array(b.slice(4 + n)); }
  /** Où est chaque articulation de chaque doigt (base, deux plis, bout), l'arme tenue à deux mains. */
  prise(n: Courte, s: 'l' | 'r'): Record<string, Vector3[]> { const [x, y] = CALE[n], P = Object.fromEntries(Object.entries(this.armes[n].prise[s]).map(([d, P]) => [d, P.map((v) => new Vector3(v[2] + x, v[1] + y, -v[0] + EPAIS[n] * Math.sign(-v[0])))]));
    // La pulpe de l'index est sur la détente, pas devant.
    if (s === 'r') { const [a, b] = DETENTE[n]; P.index[1].set(a - 0.004, b + 0.008, 0.032); P.index[2].set(a + 0.014, b + 0.004, 0.02); P.index[3].set(a + 0.01, b, -0.006); } return P;
  }
  /** L'instant `i` (en images, entre deux si besoin). */
  lire(n: Courte, i: number): Geste {
    const { debut, images, pas } = this.armes[n], u = Math.min(images - 1.001, Math.max(0, i)), j = Math.floor(u), k = u - j, a = debut + j * pas, D = this.D, v = (c: number) => (D[a + c] + (D[a + pas + c] - D[a + c]) * k) / 32767, [cx, cy, cz] = CALE[n];
    // De leur repère (gauche, haut, devant) au nôtre (devant, haut, droite).
    const place = (c: number, cale: number): Place => ({ p: new Vector3(v(c + 2) + cx * cale, v(c + 1) + cy * cale, -v(c) + cz * cale), q: new Quaternion(v(c + 5), v(c + 4), -v(c + 3), v(c + 6)).normalize() });
    const piece = (c: number): Place => { const x = place(c, 0), o = new Vector3(cx, cy, cz); x.p.add(o).sub(o.clone().applyQuaternion(x.q)); return x; };
    const d = new Float32Array(this.doigts.length * 4), d0 = pas - d.length; for (let c = 0; c < d.length; c++) d[c] = v(d0 + c); for (let c = 0; c < d.length; c += 4) { const l = Math.hypot(d[c], d[c + 1], d[c + 2], d[c + 3]); for (let s = 0; s < 4; s++) d[c + s] /= l; }
    const l = place(7, 1), r = place(14, 1); l.p.z -= EPAIS[n]; r.p.z += EPAIS[n];
    return { arme: place(0, 0), l, r, pieces: [piece(21), piece(28)], doigts: d };
  }
}
