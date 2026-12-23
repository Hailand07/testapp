import { describe, expect, it } from 'vitest';
import { Atteints } from '../src/univers/paturage';
import { bascule } from '../src/univers/bucheron';

describe('l’arbre abattu', () => {
  const chute = (h: number, g: number) => { let [a, v, t] = [0.05, 0, 0]; while (a < Math.PI / 2 && t < 60) { v += bascule(a, h, g) * 0.005; a += v * 0.005; t += 0.005; } return { t, v }; };
  it('il arrive au sol à la vitesse d’un pendule renversé : v² = 3 g cos θ₀ / h', () => { expect(chute(12, 9.81).v ** 2).toBeCloseTo((3 * 9.81 * Math.cos(0.05)) / 12, 1); });
  it('plus haut, ou sous une pesanteur plus faible, il met plus de temps', () => { expect(chute(24, 9.81).t).toBeGreaterThan(chute(12, 9.81).t); expect(chute(12, 1.62).t).toBeGreaterThan(2 * chute(12, 9.81).t); });
  it('trente ans plus tard, un autre a pris sa place', () => { const a = new Atteints(); a.noter('x', 'coupe', 5); expect(a.de('x', 20)).toBe('coupe'); expect(a.de('x', 36)).toBeNull(); expect(a.de('y', 5)).toBeNull(); });
});
