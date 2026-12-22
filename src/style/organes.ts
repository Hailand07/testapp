import { anneau, Pliage, plus, type P3 } from './pliage';

/**
 * Les organes d'un quadrupède, pliés comme le reste, rangés dans le corps au repos puis portés par sa pose (`Pliage.place`).
 * Leur place et leur taille suivent l'anatomie d'un petit ruminant : cœur entre les pattes avant, poumons autour, panse à gauche, foie à droite.
 * Sans affichage. Seul le cœur a une couleur (décision du fondateur) : le rouge montre un organe, jamais un signal.
 */
export type NomOrgane = 'coeur' | 'poumons' | 'foie' | 'panse' | 'intestin' | 'reins' | 'cerveau';
export const ORGANES: Record<NomOrgane, string> = { coeur: 'cœur', poumons: 'poumons', foie: 'foie', panse: 'panse', intestin: 'intestin', reins: 'reins', cerveau: 'cerveau' };
/** `battement`, `souffle` : où en est le cycle (en tours). `panse` : part remplie. */
export interface Vif { battement: number; souffle: number; panse: number; /** Le cœur bat-il encore ? */ vit: number }
export interface Interieur { coeur: Pliage; autres: Pliage; vaisseaux: [P3, P3][]; centres: Record<NomOrgane, P3> }

/** Le cœur se serre pendant un tiers du cycle, puis se remplit ; ses deux petites poches du haut juste avant lui. Entre 0 et 1. */
export function serre(tour: number): { bas: number; haut: number } {
  const x = ((tour % 1) + 1) % 1;
  return { bas: x < 0.36 ? Math.sin((Math.PI * x) / 0.36) : 0, haut: x > 0.82 ? Math.sin((Math.PI * (x - 0.82)) / 0.18) : 0 };
}

const ROUGE = 0xe0141c;
const PEAU = 0x8f9196;
/** Une forme ronde pliée le long d'un axe : `profil` donne la largeur de chaque anneau. */
function rond(p: Pliage, a: P3, b: P3, large: number, epais: number, profil: number[], cotes: number, c: number): void {
  const axe: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const n = profil.length + 1;
  p.tendre([[a], ...profil.map((k, i) => anneau(plus(a, axe, (i + 0.7) / (n - 0.6)), axe, large * k, epais * k, cotes, 1, (i % 2) * 0.5)), [b]], c);
}

export function interieur(corps: Pliage, v: Vif): Interieur {
  const { tronc, tete, cou } = corps.place!;
  const s = serre(v.battement);
  const [bas, haut] = [s.bas * v.vit, s.haut * v.vit];
  // --- Le cœur : une pointe tournée vers le bas et l'arrière, deux petites poches, le départ de l'aorte ---
  const coeur = new Pliage();
  const k = 1 - 0.2 * bas;
  const base: P3 = [0.218, 0.655, -0.004];
  const pointe: P3 = [0.178 + 0.006 * bas, 0.553 + 0.012 * bas, -0.012];
  rond(coeur, base, pointe, 0.04 * k, 0.045 * k, [0.72, 1, 0.92, 0.55], 7, ROUGE);
  const o = 1 - 0.24 * haut;
  rond(coeur, [0.246, 0.668, -0.024], [0.212, 0.632, -0.036], 0.017 * o, 0.017 * o, [0.9, 0.9], 5, ROUGE);
  rond(coeur, [0.246, 0.664, 0.02], [0.206, 0.63, 0.03], 0.018 * o, 0.018 * o, [0.9, 0.9], 5, ROUGE);
  const crosse: P3[] = [[0.214, 0.645, -0.002], [0.222, 0.69, 0], [0.205, 0.718, 0], [0.17, 0.727, 0]];
  const onde = 1 + 0.18 * bas;
  coeur.membre(crosse, crosse.map((_, i) => [0.0115 * onde * (1 - i * 0.09), 0.0115 * onde * (1 - i * 0.09)]), ROUGE, 5, false);

  // --- Les autres ---
  const autres = new Pliage();
  const air = 1 + 0.07 * Math.sin(2 * Math.PI * v.souffle);
  for (const z of [1, -1]) {
    rond(autres, [0.315, 0.67, 0.034 * z], [-0.03, 0.725, 0.052 * z], 0.031 * air, 0.062 * air, [0.55, 0.85, 1, 0.95, 0.6], 6, PEAU);
    rond(autres, [-0.17, 0.752, 0.032 * z], [-0.225, 0.748, 0.032 * z], 0.013, 0.017, [1, 1], 5, PEAU);
  }
  rond(autres, [0.045, 0.655, 0.03], [-0.075, 0.625, 0.05], 0.034, 0.052, [0.8, 1, 0.65], 6, PEAU);
  const q = 0.72 + 0.34 * v.panse;
  rond(autres, [0.02, 0.63, -0.03], [-0.27, 0.655, -0.028], 0.056 * q, 0.092 * q, [0.7, 1, 1, 0.75], 7, PEAU);
  const anse: P3[] = Array.from({ length: 9 }, (_, i) => [-0.115 - 0.021 * i, 0.625 + (i % 2 ? 0.034 : -0.034), 0.042 + (i % 2 ? 0.012 : -0.006)]);
  autres.membre(anse, anse.map(() => [0.0115, 0.0115]), PEAU, 4, false);
  for (const x of [coeur, autres]) x.placer(tronc);
  const crane = new Pliage();
  rond(crane, [-0.03, 0.012, 0], [0.05, 0.016, 0], 0.024, 0.024, [0.85, 1, 0.7], 6, PEAU);
  autres.ajouter(crane, tete);

  // --- Les gros vaisseaux : l'aorte le long du dos, la carotide jusqu'au cerveau, la trachée jusqu'aux poumons ---
  const vaisseaux: [P3, P3][] = [];
  const suivre = (l: P3[]) => { for (let i = 1; i < l.length; i++) vaisseaux.push([l[i - 1], l[i]]); };
  suivre([[0.17, 0.727, 0], [0.02, 0.742, 0], [-0.16, 0.742, 0], [-0.27, 0.72, 0]].map((x) => tronc(x as P3)));
  for (const z of [1, -1]) suivre([[-0.27, 0.72, 0], [-0.29, 0.66, 0.05 * z]].map((x) => tronc(x as P3)));
  suivre([tronc([0.222, 0.69, 0]), tronc([0.31, 0.705, 0]), ...cou, tete([0, 0.005, 0])]);
  suivre([tronc([0.17, 0.695, 0.03]), tronc([0.25, 0.69, 0]), tronc([0.33, 0.665, 0]), ...cou.map((x) => plus(x, [0.006, -0.018, 0])), tete([0.09, -0.02, 0])]);
  suivre([tronc([0.25, 0.69, 0]), tronc([0.17, 0.695, -0.03])]);
  return {
    coeur, autres, vaisseaux,
    centres: { coeur: tronc([0.2, 0.605, -0.01]), poumons: tronc([0.12, 0.75, 0.05]), foie: tronc([-0.015, 0.64, 0.05]), panse: tronc([-0.12, 0.6, -0.05]), intestin: tronc([-0.25, 0.6, 0.04]), reins: tronc([-0.2, 0.765, 0]), cerveau: tete([0.01, 0.03, 0]) },
  };
}
