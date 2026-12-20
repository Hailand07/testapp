import { describe, expect, it } from 'vitest';
import {
  MOMENTS, REGLAGES_DEFAUT, ambiance, chargerReglages, directionSoleil, formatHeure,
  normaliserHeure, normaliserReglages, sauverReglages,
} from '../src/monde/ambiance';

describe('heure', () => {
  it('se ramène dans [0, 24)', () => {
    expect(normaliserHeure(25.5)).toBe(1.5);
    expect(normaliserHeure(-1)).toBe(23);
    expect(normaliserHeure(24)).toBe(0);
  });

  it('se lit en français', () => {
    expect(formatHeure(17.5)).toBe('17 h 30');
    expect(formatHeure(6.75)).toBe('6 h 45');
    expect(formatHeure(23.999)).toBe('0 h 00');
  });
});

describe('course du soleil', () => {
  it('est sous l’horizon la nuit et au-dessus l’après-midi', () => {
    expect(directionSoleil(2)[1]).toBeLessThan(0);
    expect(directionSoleil(15)[1]).toBeGreaterThan(0.3);
  });

  it('est au plus haut vers midi et demi', () => {
    const y = (h: number) => directionSoleil(h)[1];
    expect(y(12.5)).toBeGreaterThan(y(10));
    expect(y(12.5)).toBeGreaterThan(y(15));
  });

  it('donne une direction de longueur 1', () => {
    for (const h of [0, 6, 12, 18]) expect(Math.hypot(...directionSoleil(h))).toBeCloseTo(1, 10);
  });
});

describe('ambiance', () => {
  it('éclaire par le soleil le jour et par la lune la nuit', () => {
    expect(ambiance(MOMENTS.apresMidi.heure).eclaire).toBe('soleil');
    expect(ambiance(MOMENTS.nuit.heure).eclaire).toBe('lune');
  });

  it('est plus lumineuse l’après-midi que la nuit, avec des étoiles seulement la nuit', () => {
    const jour = ambiance(MOMENTS.apresMidi.heure);
    const nuit = ambiance(MOMENTS.nuit.heure);
    expect(jour.intensite).toBeGreaterThan(nuit.intensite * 3);
    expect(jour.etoiles).toBe(0);
    expect(nuit.etoiles).toBe(1);
  });

  it('a un horizon chaud à l’aube et au soir', () => {
    for (const m of [MOMENTS.aube, MOMENTS.soir]) {
      const [r, , b] = ambiance(m.heure).horizon;
      expect(r).toBeGreaterThan(b + 0.2);
    }
  });

  it('garde un fond gris foncé la nuit, pas un noir pur', () => {
    const z = ambiance(MOMENTS.nuit.heure).zenith;
    expect(Math.min(...z)).toBeGreaterThan(0.04);
    expect(Math.max(...z)).toBeLessThan(0.15);
  });

  it('est continue : pas de saut entre deux minutes voisines, minuit compris', () => {
    for (let h = 0; h < 24; h += 1 / 60) {
      const a = ambiance(h);
      const b = ambiance(h + 1 / 60);
      expect(Math.abs(a.horizon[0] - b.horizon[0])).toBeLessThan(0.02);
      expect(Math.abs(a.intensite - b.intensite)).toBeLessThan(0.1);
    }
  });
});

describe('réglages mémorisés', () => {
  it('corrige les valeurs invalides', () => {
    expect(normaliserReglages(null)).toEqual(REGLAGES_DEFAUT);
    expect(normaliserReglages({ heure: 30, passe: 'oui' })).toEqual({ heure: 6, passe: false });
  });

  it('se sauvent et se relisent, et survivent à un stockage corrompu', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    sauverReglages({ heure: 7, passe: true }, s);
    expect(chargerReglages(s)).toEqual({ heure: 7, passe: true });
    expect(chargerReglages({ getItem: () => '{oups' })).toEqual(REGLAGES_DEFAUT);
  });
});
