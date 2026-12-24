import type { Coup, Metal, Objet } from './objets';

/**
 * Une arme que l'on dessine (VISION §7 ter et quater, étape 6). Aucun affichage ici.
 * Le dessin est un contour et une épaisseur : rien d'autre. Tout le reste se calcule.
 *  - sa masse et son équilibre viennent de sa surface ; son élan, de ce qui pèse loin des mains ;
 *  - une pointe fine perce, un bord mince et aiguisé tranche ; une masse sans l'un ni l'autre écrase ;
 *  - une lame est un levier : ce qui la pousse de côté à la pointe la plie au talon. Deux fois plus épaisse, elle y résiste quatre fois mieux ;
 *  - la part du choc qui ne va pas dans le fer passe dans le manche : il la garde en pliant, ou il casse ;
 *  - un arc est une poutre : son énergie croît avec le cube de son épaisseur, et il rompt quand sa fibre s'allonge trop.
 * Repère : x le long du manche, son bout haut en 0 ; y en travers, le fer d'une hache vers le bas (−y). En mètres.
 */
export type P2 = [number, number];
export interface Arme {
  sorte: 'fer'; nom: string; m: Metal; /** Refroidi d'un coup dans l'eau. */ trempe: boolean;
  /** Le contour du fer, et ses côtés aiguisés : `fil[i]` va du point i au suivant. */ forme: P2[]; fil: boolean[];
  /** Épaisseur du fer (m) ; longueur et rayon du manche (m). */ e: number; manche: number; r: number;
}
export interface Arc { sorte: 'arc'; nom: string; /** Longueur, largeur, épaisseur au milieu (m). */ long: number; large: number; e: number }
export type Dessin = Arme | Arc;
export const BORNES = { e: [0.002, 0.03], manche: [0.08, 2.4], r: [0.009, 0.022], long: [0.8, 2.1], large: [0.012, 0.055], ep: [0.006, 0.034], x: [-0.35, 1.1], y: [-0.4, 0.4], points: 24 } as const;

/** Densité (kg/m³), ce qu'il supporte avant de se déformer (Pa) ; `casse` : au-delà, il rompt au lieu de plier. */
interface Corps { rho: number; tient: number; casse: boolean; fil: number }
export const METAL: Record<Metal, Corps> = {
  cuivre: { rho: 8940, tient: 2.4e8, casse: false, fil: 0.9 }, bronze: { rho: 8800, tient: 3.4e8, casse: true, fil: 1 },
  fer: { rho: 7870, tient: 2.6e8, casse: false, fil: 1 }, acier: { rho: 7850, tient: 4.6e8, casse: false, fil: 1.06 },
};
/** L'acier refroidi d'un coup supporte deux fois plus, mais ne plie plus : il casse. Sans charbon dans le fer, tremper ne change rien. */
const TREMPE: Corps = { ...METAL.acier, tient: 1.1e9, casse: true, fil: 1.12 };
export const corps = (d: Arme): Corps => (d.trempe && d.m === 'acier' ? TREMPE : METAL[d.m]);
const BOIS = { rho: 680, tient: 9e7, raide: 1.1e10 }, VERT = { raide: 1e10, plie: 0.0118, rho: 650 };

// --- La géométrie ---
export const aire = (F: readonly P2[]): number => F.reduce((s, [x, y], i) => { const [u, v] = F[(i + 1) % F.length]; return s + (x * v - u * y) / 2; }, 0);
export function centre(F: readonly P2[]): P2 { const A = aire(F); let [X, Y] = [0, 0]; F.forEach(([x, y], i) => { const [u, v] = F[(i + 1) % F.length], c = x * v - u * y; X += (x + u) * c; Y += (y + v) * c; }); return [X / (6 * A), Y / (6 * A)]; }
/** Ce qui résiste à tourner autour de ce point, par kilo et par mètre carré de surface : ∫ (distance)² dA. */
export function tourne(F: readonly P2[], [a, b]: P2): number { let s = 0; F.forEach((p, i) => { const q = F[(i + 1) % F.length], [x, y, u, v] = [p[0] - a, p[1] - b, q[0] - a, q[1] - b], c = x * v - u * y; s += (c * (x * x + x * u + u * u + y * y + y * v + v * v)) / 12; }); return Math.abs(s); }
/** La largeur du contour coupé à cet endroit : perpendiculairement à x (`k` = 0) ou à y (`k` = 1). */
export function largeur(F: readonly P2[], k: 0 | 1, a: number): number {
  const l: number[] = []; F.forEach((p, i) => { const q = F[(i + 1) % F.length]; if (p[k] > a !== q[k] > a) l.push(p[1 - k] + ((a - p[k]) * (q[1 - k] - p[1 - k])) / (q[k] - p[k])); });
  l.sort((x, y) => x - y); let s = 0; for (let i = 1; i < l.length; i += 2) s += l[i] - l[i - 1]; return s;
}
const croise = (a: P2, b: P2, c: P2, d: P2): boolean => { const o = (p: P2, q: P2, r: P2) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
/** Un contour qui se recoupe ne peut pas être forgé. */
export const simple = (F: readonly P2[]): boolean => F.every((p, i) => F.every((q, j) => j <= i + 1 || (i === 0 && j === F.length - 1) || !croise(p, F[(i + 1) % F.length], q, F[(j + 1) % F.length])));
const angle = (F: readonly P2[], i: number): number => { const n = F.length, [a, b, c] = [F[(i + n - 1) % n], F[i], F[(i + 1) % n]], [u, v] = [[a[0] - b[0], a[1] - b[1]], [c[0] - b[0], c[1] - b[1]]]; return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))); };
const borne = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));

/** Ce qui sort d'un fichier ou de la mémoire n'est qu'une donnée : tout est vérifié, ou refusé. */
export function normaliser(o: unknown): Dessin | null {
  if (!o || typeof o !== 'object') return null; const d = o as Record<string, unknown>, B = BORNES, n = (v: unknown, [a, b]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null), nom = typeof d.nom === 'string' && /^(l’|la |le )[\p{L} ’-]{2,30}$/u.test(d.nom) ? d.nom : null;
  if (d.sorte === 'arc') { const [long, large, e] = [n(d.long, B.long), n(d.large, B.large), n(d.e, B.ep)]; return long && large && e ? { sorte: 'arc', nom: nom ?? 'l’arc', long, large, e } : null; }
  if (d.sorte !== 'fer' || !Array.isArray(d.forme) || d.forme.length < 3 || d.forme.length > B.points || typeof d.m !== 'string' || !Object.hasOwn(METAL, d.m)) return null;
  const F: P2[] = []; for (const p of d.forme as unknown[]) { if (!Array.isArray(p)) return null; const [x, y] = [n(p[0], B.x), n(p[1], B.y)]; if (x === null || y === null) return null; F.push([x, y]); }
  const [e, manche, r] = [n(d.e, B.e), n(d.manche, B.manche), n(d.r, B.r)]; if (!e || !manche || !r || Math.abs(aire(F)) < 1e-5 || !simple(F)) return null;
  const fil = F.map((_, i) => Array.isArray(d.fil) && d.fil[i] === true); if (aire(F) < 0) { F.reverse(); const g = [...fil].reverse(); fil.forEach((_, i) => { fil[i] = g[(i + 1) % g.length]; }); }
  return { sorte: 'fer', nom: nom ?? 'l’arme', m: d.m as Metal, trempe: d.trempe === true, forme: F, fil, e, manche, r };
}
/** Le fer doit tenir au manche : le bout du manche est dans le contour, ou le touche. */
export function tenu(F: readonly P2[]): boolean { return F.some(([x, y], i) => { const [u, v] = F[(i + 1) % F.length], w = Math.hypot(u - x, v - y) || 1e-9; for (const px of [0.004, -0.03, -0.06]) { const t = borne(((px - x) * (u - x) - y * (v - y)) / (w * w)); if (Math.hypot(x + (u - x) * t - px, y + (v - y) * t) < 0.013) return true; } return false; }) || largeur(F, 0, -0.02) > 0 && F.some((p) => p[1] > 0) && F.some((p) => p[1] < 0) && F.some((p) => p[0] < 0); }

// --- Ce que vaut une arme ---
export interface Bilan {
  /** Masse du fer, masse totale (kg) ; où elle s'équilibre, depuis le bas du manche (m) ; longueur totale (m). */
  fer: number; masse: number; equilibre: number; longueur: number;
  /** Le geste qu'elle demande ; l'énergie d'un coup (J), la vitesse de ce qui frappe (m/s) ; jusqu'où il entre dans la chair (m). */
  geste: Coup; energie: number; vitesse: number; entre: number;
  pointe: number; tranchant: number; large: number;
  /** Ce que supporte son point le plus faible, à côté de ce qu'un coup lui demande : sous 1, elle cède. */
  marge: number; /** Ce que son poids met en bout de manche : une hache fend le bois, une épée l'entaille. */ fend: number; cede: 'lame' | 'manche' | null; coups: number;
  dit: string; tient: boolean;
}
/** Le travail des bras dans un coup (J), ce qu'ils pèsent eux-mêmes à lancer (kg·m²), et leur longueur (m). */
const BRAS = { travail: 105, inertie: 0.85, long: 0.55 };
/** Un poignet qui se tord, et ce que la longueur y ajoute (N·m, N) ; la force que la chair oppose à une griffe (N). */
const TORD = 15, FOUETTE = 25, CHAIR = 2500;
const degres = (a: number) => (a * 180) / Math.PI;
/** Une lame tenue par un bout, poussée de côté par l'autre : ce qu'elle supporte au talon (N·m). */
function plie(F: readonly P2[], k: 0 | 1, de: number, a: number, e: number, { tient }: Corps): number {
  const n = 40, h = (a - de) / n; let r = Infinity; for (let i = 0; i < n; i++) { const s = de + (i + 0.5) * h; r = Math.min(r, ((tient * Math.max(1e-4, largeur(F, k, s)) * e * e) / 6) * (Math.abs(a - de) / Math.abs(a - s))); } return r;
}
export function juger(d: Arme): Bilan {
  const F = d.forme, M = corps(d), n = F.length, [xs, ys] = [F.map((p) => p[0]), F.map((p) => p[1])], [x1, y0, y1] = [Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fer = Math.abs(aire(F)) * d.e * 0.86 * M.rho, bois = Math.PI * d.r ** 2 * d.manche * BOIS.rho, masse = fer + bois, [cx] = centre(F), equilibre = (fer * (d.manche + cx) + (bois * d.manche) / 2) / masse, longueur = d.manche + Math.max(0, x1);
  // Les mains : au bas du manche ; l'épaule est à une longueur de bras derrière elles.
  const main = Math.min(0.12, d.manche / 2), O: P2 = [-d.manche + main - BRAS.long, 0], I = fer / Math.abs(aire(F)) * tourne(F, O) + bois * ((d.manche / 2 - main + BRAS.long) ** 2 + d.manche ** 2 / 12);
  const swing = (BRAS.travail * I) / (I + BRAS.inertie);
  // Ce qui est devant : une pointe, vue comme l'angle du contour et son épaisseur. Un fil de chaque côté l'affine.
  const effile = (i: number) => borne(1.42 - degres(angle(F, i)) / 105 - d.e * 14), devant = xs.indexOf(x1), bas = ys.indexOf(-Math.max(-y0, y1)) >= 0 ? ys.indexOf(-Math.max(-y0, y1)) : ys.indexOf(y1);
  const saillie = (i: number) => (Math.abs(F[i][1]) < 0.35 * Math.max(0.03, F[i][0]) || Math.abs(F[i][1]) < 0.03 ? 1 : 0), pointe = x1 > 0.05 ? effile(devant) * saillie(devant) : 0, pic = Math.abs(F[bas][1]) > 0.07 ? effile(bas) : 0;
  // Le fil : du côté où l'on frappe, tout ce qui est aiguisé. Mince, il coupe mieux.
  let fil = 0, loin = 0; for (let i = 0; i < n; i++) if (d.fil[i]) { const [a, b] = [F[i], F[(i + 1) % n]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), vers = (b[0] - a[0]) / (l || 1); if (vers > 0.2) { fil += l * vers; loin = Math.max(loin, a[0], b[0]); } }
  const biseau = degres(2 * Math.atan(d.e / 2 / Math.min(0.03, Math.max(0.006, Math.abs(aire(F)) / Math.max(0.03, x1 - Math.min(...xs)) / 2)))), aigu = borne(1.18 - biseau / 72) * M.fil, tranchant = fil > 0.02 ? borne(aigu, 0, 1.12) : 0;
  const court = d.manche < 0.35 && longueur < 0.55, geste: Coup = pic > 0.45 && !tranchant && fer > 0.35 && d.manche > 0.45 ? 'creuser' : longueur > 1.25 && pointe > 0.45 ? 'piquer' : tranchant > 0.3 && !court ? 'abattre' : pointe > 0.45 || tranchant > 0.3 ? 'poignarder' : 'abattre';
  const estoc = geste === 'piquer' || geste === 'poignarder', energie = estoc ? 60 : swing, R = O[0], bout = estoc ? 0 : Math.hypot((fil ? Math.min(loin, x1) : cx) - R, 0), vitesse = estoc ? Math.sqrt((2 * 60) / (masse + 2.4)) : Math.sqrt((2 * swing) / I) * bout;
  // Ce qui entre : la section qui écarte la chair.
  const w = estoc ? largeur(F, 0, x1 - Math.min(0.05, x1 * 0.6)) : geste === 'creuser' ? largeur(F, 1, F[bas][1] * 0.8) : Math.min(0.14, fil), large = borne((estoc || geste === 'creuser' ? 2 : 0.95) * Math.sqrt(Math.max(1e-6, w * d.e)), 0.006, 0.12), perce = geste === 'creuser' ? pic : estoc ? Math.max(pointe, 0.8 * tranchant) : tranchant;
  const entre = perce > 0.3 ? Math.min(estoc ? Math.max(0.05, x1) : Math.max(0.05, -y0 + y1), (energie * perce) / (CHAIR * (large / 0.04) ** 2)) : 0;
  const enFil = x1 > Math.max(-y0, y1), va = enFil ? x1 : Math.abs(F[bas][1]), lame = plie(F, enFil ? 0 : 1, enFil ? 0.002 : Math.sign(F[bas][1]) * d.r, (enFil ? x1 : F[bas][1]) * 0.97, d.e, M) / (TORD + FOUETTE * va);
  // Un manche garde V·σ²/18E ; il reçoit la part du choc que le poids de l'arme ne met pas dans le fer.
  const gM = (Math.PI * d.r ** 2 * d.manche * BOIS.tient ** 2) / (18 * BOIS.raide), recoit = estoc ? 0.05 * energie : energie * borne((bois / masse) * 0.8 + 0.06), manche = d.manche < 0.3 ? 9 : gM / recoit;
  const marge = Math.min(lame, manche), cede = marge >= 1 ? null : lame < manche ? 'lame' : 'manche', tient = tenu(F), endure = { cuivre: 1.8, bronze: 3.6, fer: 7, acier: d.trempe ? 14 : 10 }[d.m], coups = !tient ? 0 : marge < 1 ? Math.max(1, Math.round(3 * marge)) : Math.round(55 * endure * Math.min(2.2, marge) * (tranchant ? borne(biseau / 14, 0.35, 1.3) : 1.4));
  const dit = !tient ? 'Le fer ne touche pas le manche.' : cede === 'manche' ? 'Le manche casserait : plus épais, ou un fer plus lourd devant.' : cede === 'lame' ? (M.casse ? 'La lame se briserait au premier choc. Plus d’épaisseur, ou plus courte.' : 'La lame se tordrait au premier choc. Plus d’épaisseur, ou plus courte.') : masse > 5 ? 'Trop lourde : tes bras la lèveraient à peine.' : !perce && geste === 'abattre' ? 'Rien n’entre, tout s’écrase : elle brise les os.' : marge < 1.4 ? 'Elle tient, de justesse.' : 'Elle tient.';
  return { fer, masse, equilibre, longueur, geste, energie, vitesse, entre, pointe: geste === 'creuser' ? pic : pointe, tranchant, large, marge, fend: borne((equilibre / longueur - 0.35) / 0.4, 0.2, 1.15), cede, coups, dit, tient: tient && !cede && masse <= 5 };
}
export interface BilanArc { /** Force pour l'ouvrir tout à fait (N), ce que l'on recule vraiment (m), énergie rendue (J), vitesse d'une flèche (m/s), portée (m) ; allongement de la fibre à côté de ce qu'elle supporte. */ force: number; recule: number; energie: number; vitesse: number; portee: number; fibre: number; masse: number; dit: string; tient: boolean }
/** Ce qu'un bras d'adulte tire (N), et jusqu'où (m). */
const TIRE = 290, OUVRE = 0.8;
/** Deux branches tenues au milieu, pliées par la corde. Doubler l'épaisseur rend l'arc huit fois plus dur. */
export function jugerArc(d: Arc): BilanArc {
  const l = (d.long - 0.1) / 2, EI = (VERT.raide * d.large * d.e ** 3) / 12, K = (2 * EI) / l ** 3, suit = 0.44, k = 2 * K * suit ** 2, force = k * OUVRE, recule = Math.min(OUVRE, TIRE / k), energie = 0.5 * k * recule ** 2;
  // Une branche ne se courbe pas plus qu'un quart de tour : trop courte, elle ne suit plus la main.
  const court = (suit * OUVRE) / l > 0.85, fibre = ((d.e / 2) * 2 * suit * recule) / l ** 2 / VERT.plie, masse = VERT.rho * d.long * d.large * d.e * 0.72 + 0.03, vitesse = Math.sqrt((2 * 0.75 * energie) / (0.045 + 0.06 * masse)), portee = (vitesse ** 2 / 9.81) * 0.8;
  const dit = fibre > 1 ? 'Il casserait : sa fibre s’étire trop. Plus long, ou plus mince.' : court ? 'Trop court : ses branches ne suivraient pas ta main.' : force > TIRE * 1.02 ? 'Trop dur pour un bras : tu ne l’ouvrirais pas en entier.' : energie < 12 ? 'Trop mou : la flèche tomberait à tes pieds.' : fibre > 0.88 ? 'Il tient, de justesse.' : 'Il plie, et il revient.';
  return { force, recule, energie, vitesse, portee, fibre, masse, dit, tient: fibre <= 1 && !court };
}

// --- De la feuille à la main ---
const de: Record<Metal, string> = { cuivre: 'de cuivre', bronze: 'de bronze', fer: 'de fer', acier: 'd’acier' };
/** Ce qu'il faut : des lingots d'un demi-kilo, et du bois pour le manche. */
export function besoin(d: Dessin): { lingots: number; bois: 'corde' | 'baton'; } { return d.sorte === 'arc' ? { lingots: 0, bois: 'corde' } : { lingots: Math.max(1, Math.ceil(juger(d).fer / 0.5 - 1e-6)), bois: d.manche > 0.3 ? 'baton' : 'corde' }; }
/** Comment on l'appelle : cela vient de ce qu'elle est, jamais l'inverse. */
export function nommer(d: Arme, b = juger(d)): string {
  const enFil = Math.max(...d.forme.map((p) => p[0])) > 0.12;
  return b.geste === 'creuser' ? 'la pioche' : b.geste === 'piquer' ? 'la lance' : b.geste === 'poignarder' ? (b.longueur > 0.42 ? 'la dague' : 'le couteau') : b.tranchant ? (enFil && d.manche < 0.45 ? 'l’épée' : enFil ? 'le fauchard' : 'la hache') : 'la masse';
}
export function objet(d: Dessin): Objet {
  if (d.sorte === 'arc') { const b = jugerArc(d); return { nom: d.nom, masse: b.masse, longueur: d.long, pointe: 0, tranchant: 0, ressort: (b.vitesse ** 2 * 0.045) / 1.5, air: 0.03, gauche: true, forme: d }; }
  const b = juger(d); return { nom: `${d.nom} ${de[d.m]}`, masse: b.masse, longueur: b.longueur, pointe: b.pointe, tranchant: Math.min(1, b.tranchant), large: b.large, ressort: 0, air: b.longueur > 1.2 ? 0.004 : 0.012, tient: Math.max(1, b.coups), matiere: d.m, dur: { cuivre: 0.6, bronze: 0.78, fer: 0.95, acier: d.trempe ? 1 : 0.97 }[d.m], geste: b.geste, fend: b.fend, frappe: b.energie, forme: d };
}

// --- Des exemples, à transformer ---
const fer = (nom: string, m: Metal, e: number, manche: number, r: number, l: [number, number, boolean?][], trempe = false): Arme => normaliser({ sorte: 'fer', nom, m, e, manche, r, trempe, forme: l.map(([x, y]) => [x, y]), fil: l.map((p) => !!p[2]) }) as Arme;
export const MODELES: (() => Dessin)[] = [
  () => fer('l’épée', 'acier', 0.006, 0.16, 0.013, [[-0.05, -0.012], [0, -0.012], [0, -0.055], [0.02, -0.055], [0.025, -0.024, true], [0.55, -0.018, true], [0.7, 0, true], [0.55, 0.018, true], [0.025, 0.024], [0.02, 0.055], [0, 0.055], [0, 0.012], [-0.05, 0.012]], true),
  () => fer('le couteau', 'fer', 0.004, 0.12, 0.012, [[-0.04, -0.01], [0, -0.01], [0.005, -0.018, true], [0.13, -0.016, true], [0.2, 0.01], [0.005, 0.014], [0, 0.01], [-0.04, 0.01]]),
  () => fer('la hache', 'fer', 0.014, 0.75, 0.017, [[-0.075, 0.03], [-0.07, -0.03], [-0.1, -0.13, true], [-0.03, -0.145, true], [0.035, -0.13], [0, -0.03], [0, 0.03]]),
  () => fer('la lance', 'bronze', 0.006, 1.8, 0.014, [[-0.07, -0.011], [0, -0.011], [0.05, -0.028, true], [0.22, 0, true], [0.05, 0.028], [0, 0.011], [-0.07, 0.011]]),
  () => fer('la masse', 'fer', 0.03, 0.6, 0.017, [[-0.08, -0.04], [-0.01, -0.045], [0.02, -0.02], [0.02, 0.02], [-0.01, 0.045], [-0.08, 0.04]]),
  () => ({ sorte: 'arc', nom: 'l’arc', long: 1.7, large: 0.032, e: 0.0185 }),
];
