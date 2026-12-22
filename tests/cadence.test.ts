import { describe, expect, it } from 'vitest';
import { Cadence } from '../src/univers/cadence';

/** Un appareil : tant de millisecondes fixes, tant pour les pixels ; l'écran, lui, n'affiche pas plus vite que 60 fois par seconde. */
const jouer = (c: Cadence, s: number, fixe: number, pixels: number) => { let n = 0; for (let t = 0; t < s * 1000;) { const ms = Math.max(16.7, fixe + pixels * c.part ** 2); t += ms; if (c.mesurer(ms)) n++; } return n; };

describe('la finesse suit ce que l’appareil peut faire', () => {
  it('un appareil à l’aise garde toute sa finesse', () => {
    const c = new Cadence();
    expect(jouer(c, 60, 4, 8)).toBe(0);
    expect(c.part).toBe(1);
  });
  it('trop de pixels : elle baisse jusqu’à redevenir fluide, puis se stabilise', () => {
    const c = new Cadence();
    jouer(c, 10, 5, 26);
    expect(5 + 26 * c.part ** 2).toBeLessThan(21);
    // Elle réessaie, de moins en moins souvent : pas de va-et-vient.
    expect(jouer(c, 120, 5, 26)).toBeLessThan(12);
  });
  it('l’appareil respire : la netteté revient', () => {
    const c = new Cadence();
    jouer(c, 10, 5, 26);
    jouer(c, 60, 4, 6);
    expect(c.part).toBe(1);
  });
  it('si les pixels n’y sont pour rien, l’image reste nette', () => {
    const c = new Cadence();
    jouer(c, 20, 45, 0.5);
    expect(c.part).toBe(1);
  });
  it('un onglet qui revient ne compte pas', () => {
    const c = new Cadence();
    for (let i = 0; i < 60; i++) c.mesurer(900);
    expect(c.part).toBe(1);
  });
});
