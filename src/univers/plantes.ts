import { HP, latitudeDe, lireCarte, LP, type Pluies } from './pluie';

/**
 * Ce qui pousse, et où (VISION.md §11, phase 2). Sans affichage. Aucune forêt n'est dessinée : elle sort de la chaîne
 *  Soleil → lumière ; climat → chaleur de la belle saison ; pluie − soif de l'air → eau que la plante peut boire.
 *  - pousse = lumière × rendement × chaleur × eau (kilos de matière sèche par m² et par an) ;
 *  - l'herbe vit un an : elle se contente de peu ;
 *  - l'arbre passe devant l'herbe pour la lumière, mais il doit payer son bois et boire toute l'année. Sinon, l'herbe garde la place.
 * Modèle simplifié : à l'équilibre avec le climat, sans sols différents, ni feu, ni animaux, ni humains.
 */
/** Énergie d'un kilo de plante sèche (J), et part de la lumière qui traverse l'air jusqu'au sol. */
const ENERGIE = 18e6;
const TRAVERSE = 0.5;
const AN = 365.25 * 86400;

export interface Reglage { /** Part de la lumière changée en matière (%). */ photo: number; /** Ce que coûte le bois (kg/m²/an). */ bois: number; gamma: number; mer: number }
export interface Vert {
  /** Matière faite en un an (kg/m²). */
  pousse: number;
  /** Part du sol sous l'herbe, et sous les arbres (0 à 1). */
  herbe: number; arbres: number;
  /** Chaleur de la belle saison ici (K), et eau bue : part de ce que l'air réclame. */
  ete: number; eau: number;
}

const pas = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** La loi, pour un endroit. `lumiere` : moyenne de l'année au-dessus de l'air (W/m²) ; `ete` : au niveau de la mer (K). Son double en GLSL suit. */
export function pousser(lumiere: number, ete: number, eau: number, altitude: number, r: Reglage): Vert {
  const T = ete - (r.gamma * Math.max(0, altitude - r.mer)) / 1000;
  // Rien ne pousse sous 5 °C ; au-delà de 45 °C, la feuille cuit.
  const chaleur = Math.min(1, Math.max(0, (T - 278) / 20)) * (1 - pas(313, 323, T));
  const pousse = ((lumiere * TRAVERSE * AN * r.photo) / 100 / ENERGIE) * chaleur * eau;
  const arbres = pas(0.45 * r.bois, 1.5 * r.bois + 1e-6, pousse) * pas(0.3, 0.62, eau);
  return { pousse, herbe: (1 - Math.exp(-pousse / 0.13)) * (1 - 0.8 * arbres), arbres, ete: T, eau };
}

export const VERT = /* glsl */ `
  uniform sampler2D vivant; uniform float photo; uniform float bois;
  /** pousse, herbe, arbres, chaleur de la belle saison. v : lumière, été, eau. */
  vec4 pousser(vec3 v, float a) {
    float T = v.y - gamma * a / 1000.0;
    float chaleur = clamp((T - 278.0) / 20.0, 0.0, 1.0) * (1.0 - smoothstep(313.0, 323.0, T));
    float p = v.x * ${((TRAVERSE * AN) / 100 / ENERGIE).toExponential(6)} * photo * chaleur * v.z;
    float arbres = smoothstep(0.45 * bois, 1.5 * bois + 1e-6, p) * smoothstep(0.3, 0.62, v.z);
    return vec4(p, (1.0 - exp(-p / 0.13)) * (1.0 - 0.8 * arbres), arbres, T);
  }`;

/** Ce qui pousse en un lieu (radians). `rive` : de 0 à 1, l'eau qu'une rivière proche donne aux racines. */
export function vertA(p: Pluies, latitude: number, longitude: number, altitude: number, r: Reglage, rive = 0): Vert {
  const eau = lireCarte(p.boit, latitude, longitude);
  return pousser(lireCarte(p.soleil, latitude, longitude), lireCarte(p.ete, latitude, longitude), Math.max(eau, 0.9 * rive), altitude, r);
}

/** Part des terres sous les arbres. */
export function boisees(p: Pluies, r: Reglage): number {
  let [s, n] = [0, 0];
  for (let j = 0; j < HP; j++) {
    const c = Math.cos(latitudeDe(j));
    for (let k = j * LP; k < (j + 1) * LP; k++) if (p.sol[k]) {
      s += c * pousser(p.soleil[k], p.ete[k], p.boit[k], p.sommets[k] + r.mer, r).arbres;
      n += c;
    }
  }
  return n ? s / n : 0;
}

/** Un mot pour ce qu'on voit : il décrit, il ne décide de rien. */
export function nommer(v: Vert): string {
  if (v.arbres > 0.55) return v.ete < 290 ? 'forêt de conifères' : v.pousse > 1.2 && v.ete > 297 ? 'forêt tropicale' : 'forêt';
  if (v.arbres > 0.12) return v.ete < 285 ? 'bois clairsemés' : 'savane';
  if (v.eau < 0.2 && v.ete >= 284) return v.herbe > 0.15 ? 'herbe rare' : 'sol nu';
  if (v.herbe > 0.55) return v.ete < 284 ? 'toundra' : 'prairie';
  if (v.herbe > 0.15) return v.ete < 284 ? 'toundra rase' : 'herbe rare';
  return 'sol nu';
}

/** Ce qu'une forme d'arbre doit au climat : 1, en cône (la neige glisse) ; 1, en parasol (peu d'eau : l'ombre à ses pieds la garde). */
export const forme = (v: Vert): { cone: number; parasol: number } => {
  const cone = 1 - pas(288, 292, v.ete);
  return { cone, parasol: (1 - cone) * (1 - pas(0.48, 0.64, v.eau)) };
};
/** Hauteur d'un arbre adulte (m) : plus il gagne, plus il monte chercher la lumière. */
export const hauteurArbre = (v: Vert): number => 4 + 30 * (1 - Math.exp(-v.pousse / 0.9)) * pas(0.2, 0.75, v.eau);

/** Un arbre au fil des ans : graine, jeune plant, adulte, puis il meurt et laisse la place. Part de sa hauteur adulte. */
export function taille(ans: number, phase: number, vie: number): number {
  const a = (((ans / vie + phase) % 1) + 1) % 1;
  return (1 - Math.exp(-5 * a)) * (1 - pas(0.975, 1, a));
}
export const TAILLE = /* glsl */ `float taille(float phase, float vie) { float a = fract(ans / vie + phase); return (1.0 - exp(-5.0 * a)) * (1.0 - smoothstep(0.975, 1.0, a)); }`;
/** Durée d'une vie d'arbre (ans) : lente croissance, longue vie. */
export const dureeVie = (v: Vert, hasard: number): number => (70 + 110 * hasard) * (1 + 0.6 * (1 - pas(284, 298, v.ete)));

