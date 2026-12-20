import { describe, expect, it } from 'vitest';
import { PALETTES, STYLE_DEFAUT, chargerStyle, normaliserStyle, sauverStyle } from '../src/rendu/style';

describe('style', () => {
  it('rend le style par défaut pour une valeur vide ou absurde', () => {
    expect(normaliserStyle(null)).toEqual(STYLE_DEFAUT);
    expect(normaliserStyle('n importe quoi')).toEqual(STYLE_DEFAUT);
  });

  it('borne les valeurs hors limites', () => {
    const s = normaliserStyle({ epaisseur: 99, cachees: -1, voile: 0.5, lueur: Number.NaN, grille: 0.2 });
    expect(s.epaisseur).toBe(4);
    expect(s.cachees).toBe(0);
    expect(s.voile).toBe(0.2);
    expect(s.lueur).toBe(STYLE_DEFAUT.lueur);
    expect(s.grille).toBe(0.2);
  });

  it('refuse une palette inconnue', () => {
    expect(normaliserStyle({ palette: 'violet' }).palette).toBe('blanc');
    expect(normaliserStyle({ palette: 'parType' }).palette).toBe('parType');
  });

  it('donne une couleur différente par forme avec la palette « par forme »', () => {
    const c = PALETTES.parType.couleur;
    const couleurs = new Set([c('pyramide'), c('cube'), c('sphere'), c('cylindre')]);
    expect(couleurs.size).toBe(4);
  });

  it('mémorise et relit un style', () => {
    const memoire = new Map<string, string>();
    const stockage = { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => void memoire.set(k, v) };
    sauverStyle({ ...STYLE_DEFAUT, palette: 'cyan', epaisseur: 2.5 }, stockage);
    expect(chargerStyle(stockage)).toEqual({ ...STYLE_DEFAUT, palette: 'cyan', epaisseur: 2.5 });
  });

  it('survit à un stockage corrompu ou absent', () => {
    expect(chargerStyle({ getItem: () => '{pas du json' })).toEqual(STYLE_DEFAUT);
    expect(chargerStyle(null)).toEqual(STYLE_DEFAUT);
  });
});
