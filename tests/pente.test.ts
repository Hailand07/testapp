import { describe, expect, it } from 'vitest';
import { DEG, angleLimite, anglePyramide, peutGravir } from '../src/physique/pente';

describe('loi des pentes (tan θ ≤ μ)', () => {
  it('donne 45° pour μ = 1', () => {
    expect(angleLimite(1) / DEG).toBeCloseTo(45, 10);
  });

  it('donne environ 31° pour μ = 0,6 (semelle sur béton)', () => {
    expect(angleLimite(0.6) / DEG).toBeCloseTo(30.96, 2);
  });

  it('sans frottement, seule une surface plate est praticable', () => {
    expect(peutGravir(0, 0)).toBe(true);
    expect(peutGravir(1 * DEG, 0)).toBe(false);
  });

  it('accepte la pente pile à la limite et refuse juste au-dessus', () => {
    const lim = angleLimite(0.6);
    expect(peutGravir(lim, 0.6)).toBe(true);
    expect(peutGravir(lim + 0.001, 0.6)).toBe(false);
  });

  it('refuse les valeurs absurdes', () => {
    expect(() => angleLimite(-0.1)).toThrow(RangeError);
    expect(() => peutGravir(Math.PI / 2, 1)).toThrow(RangeError);
    expect(() => anglePyramide(0, 1)).toThrow(RangeError);
  });
});

describe('géométrie de la pyramide', () => {
  it('une pyramide de côté 4 et de hauteur 2 a des faces à 45°', () => {
    expect(anglePyramide(4, 2) / DEG).toBeCloseTo(45, 10);
  });
});
