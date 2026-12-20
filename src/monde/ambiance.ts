/**
 * Ambiance d'AXIOME selon l'heure : couleur du ciel, lumière du soleil ou de la lune,
 * brume, couleur des traits, étoiles. Les heures clés sont interpolées en boucle
 * sur 24 h, pour que le passage de l'aube au soir et à la nuit soit continu.
 * Ce module ne dépend pas de Three.js : il est testé seul.
 */

export type RVB = [number, number, number];
export type Moment = 'aube' | 'apresMidi' | 'soir' | 'nuit';

export const MOMENTS: Record<Moment, { nom: string; heure: number }> = {
  aube: { nom: 'Aube', heure: 6.75 },
  apresMidi: { nom: 'Après-midi', heure: 15 },
  soir: { nom: 'Soir', heure: 18.25 },
  nuit: { nom: 'Nuit', heure: 23 },
};

interface Cle {
  h: number;
  zenith: RVB;
  horizon: RVB;
  astre: RVB;
  intensite: number;
  ambiant: RVB;
  ambiantInt: number;
  brume: number;
  trait: RVB;
  etoiles: number;
  poussiere: number;
}

// Couleurs en sRGB (0 à 1). La nuit garde un fond gris foncé, comme la Flotte Hailand.
const NUIT: Omit<Cle, 'h'> = {
  zenith: [0.06, 0.065, 0.08], horizon: [0.11, 0.115, 0.13], astre: [0.62, 0.7, 0.92], intensite: 0.55,
  ambiant: [0.5, 0.55, 0.68], ambiantInt: 0.5, brume: 0.02, trait: [0.49, 0.49, 0.5], etoiles: 1, poussiere: 0.7,
};
const CLES: Cle[] = [
  { h: 0, ...NUIT },
  { h: 5, zenith: [0.08, 0.085, 0.13], horizon: [0.26, 0.22, 0.3], astre: [0.62, 0.62, 0.85], intensite: 0.3,
    ambiant: [0.55, 0.5, 0.66], ambiantInt: 0.5, brume: 0.022, trait: [0.48, 0.47, 0.52], etoiles: 0.6, poussiere: 0.8 },
  { h: 6.6, zenith: [0.36, 0.45, 0.66], horizon: [0.98, 0.66, 0.54], astre: [1, 0.66, 0.48], intensite: 1.6,
    ambiant: [0.85, 0.66, 0.7], ambiantInt: 0.65, brume: 0.02, trait: [0.47, 0.44, 0.44], etoiles: 0, poussiere: 1 },
  { h: 9.5, zenith: [0.4, 0.6, 0.86], horizon: [0.84, 0.86, 0.88], astre: [1, 0.94, 0.84], intensite: 2.6,
    ambiant: [0.72, 0.8, 0.92], ambiantInt: 0.85, brume: 0.012, trait: [0.38, 0.38, 0.38], etoiles: 0, poussiere: 0.35 },
  { h: 15, zenith: [0.38, 0.57, 0.84], horizon: [0.9, 0.85, 0.77], astre: [1, 0.9, 0.76], intensite: 2.7,
    ambiant: [0.82, 0.8, 0.76], ambiantInt: 0.85, brume: 0.012, trait: [0.4, 0.39, 0.38], etoiles: 0, poussiere: 0.4 },
  { h: 18.1, zenith: [0.3, 0.33, 0.55], horizon: [1, 0.56, 0.34], astre: [1, 0.55, 0.28], intensite: 2,
    ambiant: [0.88, 0.58, 0.52], ambiantInt: 0.6, brume: 0.02, trait: [0.47, 0.44, 0.42], etoiles: 0, poussiere: 1 },
  { h: 19.4, zenith: [0.12, 0.12, 0.24], horizon: [0.5, 0.32, 0.4], astre: [0.66, 0.6, 0.85], intensite: 0.35,
    ambiant: [0.55, 0.48, 0.66], ambiantInt: 0.5, brume: 0.022, trait: [0.47, 0.46, 0.52], etoiles: 0.4, poussiere: 0.9 },
  { h: 21, ...NUIT },
  { h: 24, ...NUIT },
];

export interface Ambiance {
  heure: number;
  zenith: RVB;
  horizon: RVB;
  /** Couleur de l'astre qui éclaire (soleil le jour, lune la nuit). */
  astre: RVB;
  /** Intensité de la lumière directe, déjà atténuée quand l'astre touche l'horizon. */
  intensite: number;
  ambiant: RVB;
  ambiantInt: number;
  brume: number;
  trait: RVB;
  etoiles: number;
  poussiere: number;
  /** Direction vers l'astre qui éclaire (vecteur unitaire, y vers le haut). */
  direction: [number, number, number];
  eclaire: 'soleil' | 'lune';
}

/** Ramène une heure quelconque dans [0, 24). */
export function normaliserHeure(h: number): number {
  if (!Number.isFinite(h)) return MOMENTS.soir.heure;
  return ((h % 24) + 24) % 24;
}

/** "17 h 30" */
export function formatHeure(h: number): string {
  const m = Math.round(normaliserHeure(h) * 60) % (24 * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Midi solaire et décalage qui place le lever vers 6 h 15 et le coucher vers 18 h 45. */
const MIDI = 12.5;
const DECALAGE = 0.065;

/**
 * Direction d'un astre sur un cercle continu de 24 h (pas de saut à minuit ni au lever).
 * `phase` = 0 pour le soleil, π pour la lune (à l'opposé).
 */
function directionAstre(h: number, phase: number): [number, number, number] {
  const p = ((normaliserHeure(h) - MIDI) / 24) * Math.PI * 2 + phase;
  const x = -Math.sin(p); // se lève à l'est (+x), se couche à l'ouest (−x)
  const y = Math.cos(p) + DECALAGE;
  const z = -0.45;
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}

export function directionSoleil(h: number): [number, number, number] {
  return directionAstre(h, 0);
}

const melange = (a: RVB, b: RVB, k: number): RVB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lisse = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function ambiance(heureBrute: number): Ambiance {
  const heure = normaliserHeure(heureBrute);
  let i = 0;
  while (i < CLES.length - 2 && CLES[i + 1].h <= heure) i++;
  const a = CLES[i];
  const b = CLES[i + 1];
  const k0 = (heure - a.h) / (b.h - a.h);
  const k = k0 * k0 * (3 - 2 * k0); // transitions douces
  const n = (x: number, y: number) => x + (y - x) * k;

  const soleil = directionSoleil(heure);
  const lune = directionAstre(heure, Math.PI);
  const eclaire = soleil[1] > 0 ? 'soleil' : 'lune';
  const direction = eclaire === 'soleil' ? soleil : lune;

  return {
    heure,
    zenith: melange(a.zenith, b.zenith, k),
    horizon: melange(a.horizon, b.horizon, k),
    astre: melange(a.astre, b.astre, k),
    // Le soleil s'éteint en touchant l'horizon ; la lune ne prend le relais qu'une fois le soleil bien couché.
    intensite:
      n(a.intensite, b.intensite) *
      (eclaire === 'soleil' ? lisse(0, 0.12, soleil[1]) : lisse(0, 0.12, -soleil[1]) * lisse(0, 0.12, lune[1])),
    ambiant: melange(a.ambiant, b.ambiant, k),
    ambiantInt: n(a.ambiantInt, b.ambiantInt),
    brume: n(a.brume, b.brume),
    trait: melange(a.trait, b.trait, k),
    etoiles: n(a.etoiles, b.etoiles),
    poussiere: n(a.poussiere, b.poussiere),
    direction,
    eclaire,
  };
}

// --- Mémoire des réglages (confort d'un seul navigateur) ---

export interface ReglagesAmbiance {
  heure: number;
  /** Le temps s'écoule tout seul. */
  passe: boolean;
}

export const REGLAGES_DEFAUT: ReglagesAmbiance = { heure: MOMENTS.soir.heure, passe: false };
const CLE_STOCKAGE = 'axiome.ambiance.v1';

export function normaliserReglages(x: unknown): ReglagesAmbiance {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return {
    heure: typeof o.heure === 'number' && Number.isFinite(o.heure) ? normaliserHeure(o.heure) : REGLAGES_DEFAUT.heure,
    passe: typeof o.passe === 'boolean' ? o.passe : REGLAGES_DEFAUT.passe,
  };
}

export function chargerReglages(stockage: Pick<Storage, 'getItem'> | null): ReglagesAmbiance {
  try {
    const brut = stockage?.getItem(CLE_STOCKAGE);
    return normaliserReglages(brut ? JSON.parse(brut) : null);
  } catch {
    return { ...REGLAGES_DEFAUT };
  }
}

export function sauverReglages(r: ReglagesAmbiance, stockage: Pick<Storage, 'setItem'> | null): void {
  try {
    stockage?.setItem(CLE_STOCKAGE, JSON.stringify(r));
  } catch {
    /* stockage indisponible */
  }
}
