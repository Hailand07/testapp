import type { EtatMarcheur } from './controleur';

/**
 * Le squelette du bonhomme bâton, façon Alan Becker : une tête ronde, un tronc,
 * deux bras et deux jambes qui partent d'un seul point (épaules, bassin).
 * Tout est calculé ici, sans rien dessiner : angles d'une attitude, puis position des articulations.
 * Repère local : y vers le haut, z vers l'avant, x vers sa gauche ; les pieds touchent y = 0.
 */

export const CORPS = {
  cuisse: 0.33,
  tibia: 0.33,
  tronc: 0.44,
  cou: 0.06,
  bras: 0.24,
  avantBras: 0.24,
  tete: 0.135,
} as const;

/** Angles d'une attitude (radians). Jambes et bras : 0 = pendant, positif = vers l'avant. */
export interface Attitude {
  cuisseG: number;
  genouG: number;
  cuisseD: number;
  genouD: number;
  brasG: number;
  coudeG: number;
  brasD: number;
  coudeD: number;
  /** Bras écartés sur le côté (0 = le long du corps). */
  ecartBras: number;
  /** Jambes écartées sur le côté. */
  ecartJambes: number;
  /** Tronc penché vers l'avant (négatif = en arrière). */
  penche: number;
  /** Tête un peu baissée ou levée. */
  regard: number;
}

export type Point = [number, number, number];

export interface Squelette {
  bassin: Point;
  epaules: Point;
  cou: Point;
  tete: Point;
  coudeG: Point;
  mainG: Point;
  coudeD: Point;
  mainD: Point;
  genouG: Point;
  piedG: Point;
  genouD: Point;
  piedD: Point;
}

export const REPOS: Attitude = {
  cuisseG: 0.02, genouG: 0.06, cuisseD: -0.02, genouD: 0.06,
  brasG: 0.05, coudeG: 0.15, brasD: 0.05, coudeD: 0.15,
  ecartBras: 0.16, ecartJambes: 0.07, penche: 0, regard: 0,
};

/**
 * Attitude voulue selon ce qu'il fait.
 * @param phase avancée du pas (radians, un tour = deux pas)
 * @param t temps (s), pour respirer et battre des bras
 * @param vy vitesse verticale (m/s), pour savoir s'il monte ou tombe
 */
export function attitude(etat: EtatMarcheur, phase: number, t: number, vy = 0): Attitude {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  switch (etat) {
    case 'marche':
    case 'course': {
      const court = etat === 'course';
      const a = court ? 0.78 : 0.42;
      const plie = court ? 1.35 : 0.75;
      // Une jambe en l'air (qui avance) plie le genou ; les bras balancent à l'opposé.
      return {
        cuisseG: a * s, genouG: 0.08 + plie * Math.max(0, c),
        cuisseD: -a * s, genouD: 0.08 + plie * Math.max(0, -c),
        brasG: -a * 0.9 * s, coudeG: court ? 1.5 : 0.35,
        brasD: a * 0.9 * s, coudeD: court ? 1.5 : 0.35,
        ecartBras: 0.12, ecartJambes: 0.05,
        penche: court ? 0.2 : 0.05, regard: 0,
      };
    }
    case 'bloque': {
      // Il pousse contre la pente : penché, bras en avant, jambes qui piétinent.
      return {
        cuisseG: 0.5 + 0.15 * s, genouG: 0.7, cuisseD: -0.35 - 0.15 * s, genouD: 0.25,
        brasG: 1.3, coudeG: 0.5, brasD: 1.2, coudeD: 0.5,
        ecartBras: 0.25, ecartJambes: 0.1, penche: 0.45, regard: -0.25,
      };
    }
    case 'glisse': {
      // Il glisse : jambes écartées, bras tendus pour l'équilibre, buste en arrière.
      const tremble = 0.08 * Math.sin(t * 9);
      return {
        cuisseG: 0.35, genouG: 0.45, cuisseD: -0.1, genouD: 0.35,
        brasG: 0.4 + tremble, coudeG: 0.25, brasD: 0.3 - tremble, coudeD: 0.25,
        ecartBras: 1.25, ecartJambes: 0.32, penche: -0.25, regard: 0.15,
      };
    }
    case 'air': {
      if (vy < -3.5) {
        // Il tombe : bras qui battent au-dessus de la tête.
        const b = Math.sin(t * 13);
        return {
          cuisseG: 0.5 + 0.3 * b, genouG: 0.9, cuisseD: 0.1 - 0.3 * b, genouD: 0.6,
          brasG: 2.6 + 0.4 * b, coudeG: 0.4, brasD: 2.6 - 0.4 * b, coudeD: 0.4,
          ecartBras: 0.6, ecartJambes: 0.2, penche: -0.15, regard: 0.3,
        };
      }
      // Saut : genoux repliés, bras levés.
      return {
        cuisseG: 0.9, genouG: 1.4, cuisseD: 0.35, genouD: 1.1,
        brasG: 2.2, coudeG: 0.3, brasD: 1.9, coudeD: 0.3,
        ecartBras: 0.35, ecartJambes: 0.12, penche: 0.1, regard: 0.1,
      };
    }
    default: {
      // Debout : il respire.
      const r = 0.03 * Math.sin(t * 2.1);
      return { ...REPOS, brasG: REPOS.brasG + r, brasD: REPOS.brasD + r, penche: r * 0.5 };
    }
  }
}

/** Rapproche une attitude d'une autre (k entre 0 et 1), pour des passages fluides. */
export function melanger(de: Attitude, vers: Attitude, k: number): Attitude {
  const r = { ...de };
  for (const cle of Object.keys(de) as (keyof Attitude)[]) r[cle] = de[cle] + (vers[cle] - de[cle]) * k;
  return r;
}

/** Une articulation au bout d'un segment : angle vers l'avant `a`, écart sur le côté `e`. */
function bout(o: Point, l: number, a: number, e: number, cote: number): Point {
  // Direction « pendante » (vers le bas), tournée vers l'avant de a, puis écartée sur le côté de e.
  const y = -Math.cos(a) * Math.cos(e);
  const z = Math.sin(a) * Math.cos(e);
  const x = Math.sin(e) * cote;
  return [o[0] + x * l, o[1] + y * l, o[2] + z * l];
}

/** Positions des articulations pour une attitude ; le pied le plus bas est posé à y = 0. */
export function squelette(a: Attitude): Squelette {
  const C = CORPS;
  const bassin0: Point = [0, 0, 0];
  const jambe = (cuisse: number, genou: number, cote: number) => {
    const g = bout(bassin0, C.cuisse, cuisse, a.ecartJambes, cote);
    return [g, bout(g, C.tibia, cuisse - genou, a.ecartJambes, cote)] as const;
  };
  const [genouG, piedG] = jambe(a.cuisseG, a.genouG, 1);
  const [genouD, piedD] = jambe(a.cuisseD, a.genouD, -1);
  const leve = -Math.min(piedG[1], piedD[1]);
  const haut = (p: Point): Point => [p[0], p[1] + leve, p[2]];

  const bassin = haut(bassin0);
  const epaules: Point = [0, bassin[1] + Math.cos(a.penche) * C.tronc, Math.sin(a.penche) * C.tronc];
  const cou: Point = [0, epaules[1] + Math.cos(a.penche) * C.cou, epaules[2] + Math.sin(a.penche) * C.cou];
  const dTete = C.tete;
  const tete: Point = [0, cou[1] + Math.cos(a.penche + a.regard * 0.3) * dTete, cou[2] + Math.sin(a.penche + a.regard * 0.3) * dTete];
  const bras = (angle: number, coude: number, cote: number) => {
    const c = bout(epaules, C.bras, angle + a.penche * 0.5, a.ecartBras, cote);
    return [c, bout(c, C.avantBras, angle + coude + a.penche * 0.5, a.ecartBras * 0.8, cote)] as const;
  };
  const [coudeG, mainG] = bras(a.brasG, a.coudeG, 1);
  const [coudeD, mainD] = bras(a.brasD, a.coudeD, -1);
  return {
    bassin, epaules, cou, tete,
    coudeG, mainG, coudeD, mainD,
    genouG: haut(genouG), piedG: haut(piedG), genouD: haut(genouD), piedD: haut(piedD),
  };
}

/** Les traits du bonhomme (paires d'articulations), sans la tête qui est un cercle. */
export const SEGMENTS: [keyof Squelette, keyof Squelette][] = [
  ['bassin', 'epaules'], ['epaules', 'cou'],
  ['epaules', 'coudeG'], ['coudeG', 'mainG'], ['epaules', 'coudeD'], ['coudeD', 'mainD'],
  ['bassin', 'genouG'], ['genouG', 'piedG'], ['bassin', 'genouD'], ['genouD', 'piedD'],
];
