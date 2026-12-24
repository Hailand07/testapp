import { G_REEL } from './astres';

/**
 * Ce qu'il y a sous le sol (VISION §7 quater, étape 3). Aucun affichage ici.
 * Deux échelles : de la surface au centre, une Terre en couches dont la densité est connue par les séismes ; et sous nos pieds, le sol, la roche altérée, la roche.
 * Rien n'est rangé d'avance : un lieu et une profondeur suffisent pour dire la matière, la chaleur, la pression et la pesanteur.
 */

// --- De la surface au centre ---
/** Densité (kg/m³) selon la distance au centre (km) : modèle PREM (Dziewonski et Anderson, 1981), en polynômes de x = r / 6371. */
const PREM: [number, number[]][] = [
  [1221.5, [13088.5, 0, -8838.1]], [3480, [12581.5, -1263.8, -3642.6, -5528.1]], [5701, [7956.5, -6476.1, 5528.3, -3080.7]],
  [5771, [5319.7, -1483.6]], [5971, [11249.4, -8029.8]], [6151, [7108.9, -3804.5]], [6346.6, [2691, 692.4]], [6356, [2900]], [6371, [2600]],
];
export const densite = (part: number): number => { const r = part * 6371, [, p] = PREM.find(([R]) => r <= R) ?? PREM[PREM.length - 1]; return p.reduceRight((s, c) => s * part + c, 0); };
/** Les grandes couches : jusqu'à quelle profondeur (part du rayon), et ce qu'on y trouve. La croûte se mesure à part. */
export const ETAGES = [
  { nom: 'Manteau', jusqua: 2891 / 6371, dit: 'De la roche chaude. Solide, elle coule pourtant, de quelques centimètres par an.' },
  { nom: 'Noyau liquide', jusqua: 5149.5 / 6371, dit: 'Du fer fondu. Ses courants font l’aimant de la Terre.' },
  { nom: 'Graine', jusqua: 1, dit: 'Du fer si pressé qu’il reste solide, aussi chaud que la surface du Soleil.' },
] as const;
/** Chaleur (°C) selon la profondeur (km), pour une surface à 0 °C : 26 °C par km au début, puis la roche qui coule égalise. */
const CHALEUR: [number, number][] = [[0, 0], [10, 250], [35, 620], [100, 1350], [660, 1650], [2700, 2500], [2891, 3700], [5149.5, 5200], [6371, 5500]];
export interface Dedans { /** Densité (kg/m³), pesanteur (m/s²), pression (Pa), chaleur (K). */ densite: number; g: number; P: number; T: number }
export class Interieur {
  private readonly m: Float64Array; private readonly p: Float64Array; private readonly k: number;
  private static readonly N = 1600;
  /** `masse` et `rayon` : ceux de cette Terre-ci. Changée, elle garde les mêmes couches, plus ou moins serrées. */
  constructor(private readonly masse: number, private readonly rayon: number, private readonly G = G_REEL) {
    const N = Interieur.N, d = rayon / N; this.m = new Float64Array(N + 1); this.p = new Float64Array(N + 1);
    for (let i = 1; i <= N; i++) this.m[i] = this.m[i - 1] + 4 * Math.PI * ((i - 0.5) * d) ** 2 * densite((i - 0.5) / N) * d;
    this.k = masse / this.m[N];
    for (let i = N - 1; i >= 0; i--) { const r = (i + 0.5) * d, M = ((this.m[i] + this.m[i + 1]) / 2) * this.k; this.p[i] = this.p[i + 1] + densite((i + 0.5) / N) * this.k * ((G * M) / r ** 2) * d; }
  }
  /** La masse que donnent les couches, avant de l'accorder à celle de cette Terre (kg). */
  get masseDesCouches(): number { return this.m[Interieur.N]; }
  /** `T` : chaleur moyenne à la surface (K). */
  a(profondeur: number, T = 288): Dedans {
    const r = Math.min(this.rayon, Math.max(0, this.rayon - profondeur)), x = r / this.rayon, u = x * Interieur.N, i = Math.min(Interieur.N - 1, Math.floor(u)), f = u - i, km = (1 - x) * 6371;
    const M = r >= this.rayon ? this.masse : (this.m[i] + (this.m[i + 1] - this.m[i]) * (i ? f : f ** 3)) * this.k, j = Math.max(1, CHALEUR.findIndex(([z]) => z >= km)), [[a, A], [b, B]] = [CHALEUR[j - 1], CHALEUR[j]];
    return { densite: densite(x) * this.k, g: r < 1 ? 0 : (this.G * M) / r ** 2, P: this.p[i] + (this.p[i + 1] - this.p[i]) * f, T: T + A + ((B - A) * (km - a)) / (b - a) };
  }
}
/** Épaisseur de la croûte (m) : elle flotte sur le manteau. Une montagne a une racine, un océan une croûte mince. `h` : altitude au-dessus de la mer. */
export const croute = (h: number): number => Math.max(7000, h >= 0 ? 35000 + (h * 2850) / 450 : 35000 + (h * (3300 - 1030)) / 450);

// --- Sous nos pieds ---
export interface Terre {
  nom: string; /** Au milieu d'une phrase. */ de: string;
  /** Masse d'un mètre cube en place (kg), et place que prend le même tas une fois remué. */
  rho: number; foison: number;
  /** Ce qui tient ses grains ensemble (Pa), et la pente où ils glissent (rad). */
  c: number; phi: number;
  /** Énergie pour en détacher un mètre cube (J), avec un bon pic. */
  e: number;
  /** Ce qu'elle supporte quand on l'étire (Pa) : 0 si elle s'émiette. */
  sigma: number;
  /** De 0 (molle) à 1 (la plus dure). */
  dur: number; couleur: number;
}
const D = Math.PI / 180;
const roche = (nom: string, de: string, rho: number, e: number, sigma: number, dur: number, couleur: number): Terre => ({ nom, de, rho, foison: 1.5, c: sigma * 2.5, phi: 40 * D, e: e * 1e6, sigma: sigma * 1, dur, couleur });
export const TERRES = {
  humus: { nom: 'Terre noire', de: 'de terre noire', rho: 1350, foison: 1.25, c: 9e3, phi: 30 * D, e: 0.9e5, sigma: 0, dur: 0.05, couleur: 0x3b2a1c },
  limon: { nom: 'Terre', de: 'de terre', rho: 1700, foison: 1.25, c: 1.1e4, phi: 30 * D, e: 1.3e5, sigma: 0, dur: 0.08, couleur: 0x7a5433 },
  sable: { nom: 'Sable', de: 'de sable', rho: 1600, foison: 1.12, c: 900, phi: 33 * D, e: 0.6e5, sigma: 0, dur: 0.05, couleur: 0xc9a566 },
  argile: { nom: 'Argile', de: 'd’argile', rho: 1900, foison: 1.3, c: 3e4, phi: 22 * D, e: 2.6e5, sigma: 0, dur: 0.1, couleur: 0x9a5b3c },
  gravier: { nom: 'Gravier', de: 'de gravier', rho: 1900, foison: 1.15, c: 2e3, phi: 38 * D, e: 2.2e5, sigma: 0, dur: 0.25, couleur: 0x8d8372 },
  alteree: { nom: 'Roche altérée', de: 'de roche altérée', rho: 2200, foison: 1.35, c: 6e4, phi: 35 * D, e: 1.1e6, sigma: 0, dur: 0.35, couleur: 0x8a765c },
  glace: { nom: 'Glace', de: 'de glace', rho: 917, foison: 1.4, c: 5e5, phi: 30 * D, e: 2e6, sigma: 1e6, dur: 0.2, couleur: 0xb9d3de },
  sel: roche('Sel et gypse', 'de sel et de gypse', 2200, 6, 1.5e6, 0.35, 0xcfc4b6),
  tuf: roche('Tuf', 'de tuf', 1800, 5, 1e6, 0.4, 0xa49a86),
  schiste: roche('Schiste', 'de schiste', 2550, 12, 3e6, 0.5, 0x5b5f63),
  calcaire: roche('Calcaire', 'de calcaire', 2600, 15, 5e6, 0.55, 0xbdb39a),
  gres: roche('Grès', 'de grès', 2400, 14, 4e6, 0.65, 0xb0855a),
  andesite: roche('Andésite', 'd’andésite', 2650, 28, 9e6, 0.75, 0x6e6a68),
  gneiss: roche('Gneiss', 'de gneiss', 2750, 30, 9e6, 0.8, 0x8b8580),
  basalte: roche('Basalte', 'de basalte', 2950, 35, 1.2e7, 0.8, 0x3f4144),
  granite: roche('Granite', 'de granite', 2650, 32, 9e6, 0.85, 0x9c8f88),
  gabbro: roche('Gabbro', 'de gabbro', 3000, 36, 1.2e7, 0.82, 0x4c4f4e),
  // Les minerais (`filons.ts`) : la fissure qui les porte est déjà à demi pourrie, un bon pic y entre.
  malachite: roche('Minerai de cuivre', 'de minerai de cuivre', 3000, 3, 2e6, 0.4, 0x2f8f6b),
  cassiterite: roche('Minerai d’étain', 'de minerai d’étain', 3200, 3.4, 2e6, 0.45, 0x2b2622),
  hematite: roche('Minerai de fer', 'de minerai de fer', 3600, 3.6, 2.5e6, 0.45, 0x8a2f22),
  orage: roche('Pierre d’orage', 'de pierre d’orage', 2400, 3, 1.5e6, 0.4, 0x4a55a4),
  houille: roche('Houille', 'de houille', 1350, 1.6, 8e5, 0.2, 0x17181b),
  quartz: roche('Quartz doré', 'de quartz doré', 2650, 4, 3e6, 0.45, 0xd9cfa8),
} satisfies Record<string, Terre>;
export type NomTerre = keyof typeof TERRES;
export const ORDRE = Object.keys(TERRES) as NomTerre[];
export const estRoche = (t: NomTerre): boolean => TERRES[t].sigma > 0;
/** Les codes de la carte mondiale (GLiM) : la roche de chaque région. 1 : des dépôts meubles ; 11 : de l'eau ; 15 : inconnue ; 16 : la glace. */
const ROCHES: Record<number, NomTerre> = { 1: 'schiste', 2: 'basalte', 3: 'gres', 4: 'gabbro', 5: 'schiste', 6: 'calcaire', 7: 'andesite', 8: 'gneiss', 9: 'granite', 10: 'andesite', 12: 'tuf', 13: 'granite', 14: 'sel' };

/** La carte des roches : 720 × 360 cases d'un demi-degré, le nord en haut. */
export function rocheIci(carte: Uint8Array | null, latitude: number, longitude: number): number {
  if (!carte) return 0;
  const lire = (a: number, o: number) => { const j = Math.min(359, Math.max(0, Math.floor((90 - a) * 2))), i = ((Math.floor((o + 180) * 2) % 720) + 720) % 720; return carte[j * 720 + i]; };
  const [a, o] = [latitude / D, longitude / D], c = lire(a, o);
  if (c && c !== 11 && c !== 15) return c;
  // Un lac ou une case vide : la roche la plus proche.
  for (let r = 1; r < 7; r++) for (let q = 0; q < 8 * r; q++) { const t = (q / (8 * r)) * 2 * Math.PI, k = lire(a + 0.5 * r * Math.sin(t), o + 0.5 * r * Math.cos(t)); if (k && k !== 11 && k !== 15) return k; }
  return 0;
}
/** Ce qui fait un sol : la roche, la pluie (mm/an), ce que l'air réclame (mm/an), la chaleur (K), la pente (tangente), les plantes (0 à 1), et la plage. */
export interface Endroit { code: number; pluie: number; soif: number; T: number; pente: number; vert: number; plage: boolean }
export interface Lit { m: NomTerre; /** Profondeur de son fond (m). */ jusqua: number }
const borne = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
/** Les couches d'ici, de haut en bas ; la dernière descend jusqu'au bout de la croûte. */
export function coupe(o: Endroit): Lit[] {
  const r: Lit[] = [], humide = borne((o.pluie + 20) / (o.soif + 200)), chaud = borne((o.T - 268) / 30), garde = Math.exp(-2.6 * o.pente); let z = 0;
  const lit = (m: NomTerre, e: number) => { if (e < 0.04) return; z += e; r.push({ m, jusqua: z }); };
  if (o.code === 16) return [{ m: 'glace', jusqua: 1500 }, { m: 'gneiss', jusqua: Infinity }];
  const dessous = ROCHES[o.code] ?? 'granite';
  if (o.plage) lit('sable', 5);
  // Les feuilles mortes font la terre noire ; il lui faut des plantes, et une pente qui la garde.
  else lit('humus', 0.35 * o.vert * garde);
  if (o.code === 1) {
    // Des dépôts : ce que l'eau et le vent ont laissé, couche sur couche.
    if (humide < 0.3) { lit('sable', 9); lit('gravier', 2.5); lit('sable', 14); lit('argile', 6); }
    else { lit('limon', 1.6); lit(chaud > 0.7 ? 'argile' : 'limon', 2.2); lit('sable', 1.8); lit('argile', 4); lit('gravier', 3); lit('argile', 9); }
  } else {
    // La roche pourrit sous la pluie et la chaleur ; sur une pente, la terre part à mesure.
    if (humide < 0.3 && o.pente < 0.12) lit('sable', 0.7); else lit(chaud > 0.75 && humide > 0.6 ? 'argile' : 'limon', (0.25 + 1.5 * humide * (0.4 + 0.6 * chaud)) * garde);
    lit('alteree', (0.5 + 7 * humide * chaud ** 1.5) * (0.35 + 0.65 * garde));
  }
  r.push({ m: dessous, jusqua: Infinity });
  return r;
}
/** Profondeur de l'eau sous le sol (m) : près de la surface là où il pleut plus que l'air ne boit, très loin dans un désert, et plus bas sous une pente. */
export const nappe = (o: Endroit): number => (o.plage ? 1.2 : 1.5 + 45 * (1 - borne(o.pluie / Math.max(1, o.soif))) ** 2 + 25 * Math.min(1, o.pente * 2));
/** Au-dessus de quelle hauteur une paroi droite cède (m) : ce qui tient ses grains contre son poids. */
export const paroi = (t: Terre, g: number, mou = 1): number => ((4 * t.c * mou) / (t.rho * Math.max(g, 1e-3))) * Math.tan(Math.PI / 4 + t.phi / 2);
/** La plus large voûte qui tient toute seule (m) : la terre s'arc-boute sur sa cohésion ; la roche plie comme une poutre d'un mètre d'épais. */
export const voute = (t: Terre, g: number, mou = 1): number => (t.sigma ? Math.sqrt((4 * t.sigma) / (3 * t.rho * Math.max(g, 1e-3))) : (2 * t.c * mou) / (t.rho * Math.max(g, 1e-3)));
