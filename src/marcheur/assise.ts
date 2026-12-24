import { estRoche, TERRES, type Lit, type NomTerre } from '../univers/sousSol';

/**
 * Ce qu'un sol porte sous une semelle, et de combien il s'enfonce (VISION §7 ter, étape 5). Aucun affichage ici.
 * Rupture : Prandtl et Terzaghi, facteurs de Vesić (1973). Tassement : chaque couche se serre selon sa raideur, sous une charge qui s'étale d'un pas pour deux de profondeur.
 */
/** Raideur du sol (Pa) : ce qu'il faut presser pour le serrer. Ordres de grandeur. */
const RAIDEUR: Partial<Record<NomTerre, number>> = { humus: 2.5e6, limon: 1.2e7, sable: 3e7, argile: 9e6, gravier: 9e7, alteree: 2e8, glace: 5e9 };
const EAU = 1000;
export const facteurs = (phi: number): { Nc: number; Nq: number; Ng: number } => {
  const t = Math.tan(phi), Nq = Math.exp(Math.PI * t) * Math.tan(Math.PI / 4 + phi / 2) ** 2;
  return { Nq, Nc: t < 1e-6 ? 2 + Math.PI : (Nq - 1) / t, Ng: 2 * (Nq + 1) * t };
};
export interface Assise { /** Ce que le sol porte avant de céder (Pa). */ portance: number; /** La couche qui céderait la première. */ m: NomTerre; /** De combien la semelle descend sous cette charge (m). */ tasse: number }
/** `B`, `D` : largeur et profondeur de la semelle (m) ; `eau` : profondeur de la nappe (m) ; `q` : ce qui appuie (Pa) ; `mou` : ce que la pluie laisse de colle (0 à 1). */
export function assise(lits: readonly Lit[], eau: number, B: number, D: number, q: number, g: number, mou = 1): Assise {
  const E = (m: NomTerre) => RAIDEUR[m] ?? 1e10, large = Math.max(0.05, B), r: Assise = { portance: Infinity, m: lits[lits.length - 1].m, tasse: 0 };
  // Le poids de la terre au-dessus d'une profondeur : il retient celle d'à côté de remonter. Sous l'eau, elle pèse moins.
  const dessus = (z: number) => { let [s, a] = [0, 0]; for (const l of lits) { const b = Math.min(z, l.jusqua), rho = TERRES[l.m].rho, sec = Math.max(0, Math.min(b, eau) - a), noye = Math.max(0, b - Math.max(a, eau)); s += rho * sec + (rho - EAU) * noye; a = b; if (a >= z) break; } return s * g; };
  let haut = 0;
  for (const l of lits) {
    const a = Math.max(D, haut), b = Math.min(l.jusqua, D + 6 * large); haut = l.jusqua; if (b <= a + 1e-6 && l.jusqua < Infinity) continue; if (a > D + 6 * large) break;
    // La charge s'étale en descendant : plus bas, elle appuie moins fort, sur plus large.
    const z = a - D, W = large + z, t = TERRES[l.m], noye = a + W / 2 > eau;
    let p: number;
    if (estRoche(l.m)) p = 5 * t.sigma;
    // Gorgée d'eau, une terre fine n'a pas le temps de la chasser : ses grains ne frottent plus.
    else { const fine = l.m === 'argile' || l.m === 'humus', phi = fine && noye ? 0 : t.phi, c = t.c * mou * (noye ? 0.6 : 1), { Nc, Nq, Ng } = facteurs(phi); p = c * Nc + dessus(a) * Nq + 0.5 * (t.rho - (noye ? EAU : 0)) * g * W * Ng; }
    p *= W / large; if (p < r.portance) { r.portance = p; r.m = l.m; }
    // De a à b : intégrale de q B / (B + z) sur la raideur.
    if (Number.isFinite(b)) r.tasse += ((q * large) / E(l.m)) * Math.log((large + b - D) / W);
  }
  return r;
}
