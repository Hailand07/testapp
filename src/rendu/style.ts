/**
 * Style visuel d'AXIOME, réglable en direct et mémorisé dans le navigateur.
 * Ce module ne dépend pas de Three.js : il est testé seul.
 */

export type TypeForme = 'pyramide' | 'cube' | 'sphere' | 'cylindre' | 'autre';
export type Palette = 'blanc' | 'cyan' | 'ambre' | 'parType';

export interface Style {
  palette: Palette;
  /** Épaisseur des traits, en pixels. */
  epaisseur: number;
  /** Opacité des arêtes cachées (0 à 1). */
  cachees: number;
  /** Opacité du voile des faces (0 à 0,2). */
  voile: number;
  /** Intensité de la lueur (0 à 2). */
  lueur: number;
  /** Intensité de la grille au sol (0 à 1). */
  grille: number;
}

export const STYLE_DEFAUT: Style = {
  palette: 'blanc',
  epaisseur: 1.6,
  cachees: 0.3,
  voile: 0.04,
  lueur: 0.6,
  grille: 0.45,
};

export const BORNES = {
  epaisseur: [0.5, 4],
  cachees: [0, 1],
  voile: [0, 0.2],
  lueur: [0, 2],
  grille: [0, 1],
} as const;

const COULEURS_PAR_TYPE: Record<TypeForme, number> = {
  pyramide: 0xffc46b,
  cube: 0x5ce1ff,
  sphere: 0xff7a9c,
  cylindre: 0x7cf2a6,
  autre: 0xe8f4ff,
};

export const PALETTES: Record<Palette, { nom: string; couleur: (type: TypeForme) => number }> = {
  blanc: { nom: 'Blanc', couleur: () => 0xe8f4ff },
  cyan: { nom: 'Cyan', couleur: () => 0x5ce1ff },
  ambre: { nom: 'Ambre', couleur: () => 0xffc46b },
  parType: { nom: 'Par forme', couleur: (t) => COULEURS_PAR_TYPE[t] },
};

const borner = (v: unknown, [min, max]: readonly [number, number], defaut: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut;

/** Transforme n'importe quelle valeur (par exemple lue dans le stockage) en style valide. */
export function normaliserStyle(x: unknown): Style {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const palette = typeof o.palette === 'string' && o.palette in PALETTES ? (o.palette as Palette) : STYLE_DEFAUT.palette;
  return {
    palette,
    epaisseur: borner(o.epaisseur, BORNES.epaisseur, STYLE_DEFAUT.epaisseur),
    cachees: borner(o.cachees, BORNES.cachees, STYLE_DEFAUT.cachees),
    voile: borner(o.voile, BORNES.voile, STYLE_DEFAUT.voile),
    lueur: borner(o.lueur, BORNES.lueur, STYLE_DEFAUT.lueur),
    grille: borner(o.grille, BORNES.grille, STYLE_DEFAUT.grille),
  };
}

const CLE = 'axiome.style.v1';

export function chargerStyle(stockage: Pick<Storage, 'getItem'> | null): Style {
  try {
    const brut = stockage?.getItem(CLE);
    return normaliserStyle(brut ? JSON.parse(brut) : null);
  } catch {
    return { ...STYLE_DEFAUT };
  }
}

export function sauverStyle(style: Style, stockage: Pick<Storage, 'setItem'> | null): void {
  try {
    stockage?.setItem(CLE, JSON.stringify(style));
  } catch {
    /* stockage indisponible : le style n'est simplement pas mémorisé */
  }
}
