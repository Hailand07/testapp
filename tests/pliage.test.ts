import { describe, expect, it } from 'vitest';
import { anneau, articulation, partage, Pliage } from '../src/style/pliage';
import { DEBOUT, gazelle, humain, lion, pied } from '../src/style/etres';

describe('le pliage', () => {
  it('un cube a 12 plis : les diagonales de ses faces planes ne se voient pas', () => {
    const p = new Pliage();
    p.tendre([anneau([0, 0, 0], [0, 1, 0], 1, 1, 4), anneau([0, 1.4, 0], [0, 1, 0], 1, 1, 4)], 0);
    expect(p.plis()).toHaveLength(12);
    // Euler : sommets − arêtes + faces = 2.
    expect(p.points.length - p.plis().length + 6).toBe(2);
  });

  it('le genou respecte la longueur des deux os', () => {
    const g = articulation([0, 1, 0], [0.2, 0.3, 0], 0.4, 0.45, 1);
    expect(Math.hypot(g[0], g[1] - 1)).toBeCloseTo(0.4, 9);
    expect(Math.hypot(g[0] - 0.2, g[1] - 0.3)).toBeCloseTo(0.45, 9);
  });

  it('un pied posé ne glisse pas : le corps avance au-dessus de lui', () => {
    const L = 1.1;
    for (const c of [0.05, 0.2, 0.5]) expect(pied(c, 0, L).x + c * L).toBeCloseTo(pied(0.01, 0, L).x + 0.01 * L, 9);
    // Au pas, il reste toujours au moins deux pieds au sol.
    for (let c = 0; c < 1; c += 0.01) expect([0, 1, 2, 3].filter((r) => pied(c, r, L).sol).length).toBeGreaterThanOrEqual(2);
  });

  it('les appuis portent tout le poids, et sans faire basculer le corps', () => {
    const r = partage(0.1, [-0.5, 0.4]);
    expect(r[0] + r[1]).toBeCloseTo(1, 12);
    expect(r[0] * -0.5 + r[1] * 0.4).toBeCloseTo(0.1, 12);
  });

  it('un être garde ses mêmes facettes d’une pose à l’autre, et peu de facettes', () => {
    const vus = [
      [lion({ cycle: 0, foulee: 1, leve: 0.1 }), lion({ cycle: 0.4, foulee: 1, leve: 0.1 }, undefined, 3)],
      [gazelle({ tete: 0, cornes: true, allure: { cycle: 0, foulee: 0, leve: 0 } }), gazelle({ tete: 1, cornes: true, allure: { cycle: 0.3, foulee: 0.5, leve: 0.1 } })],
      [humain(DEBOUT, { peau: 0, cheveux: 0, habit: 0, coiffure: 'courte', masse: 60 }), humain(DEBOUT, { peau: 0, cheveux: 0, habit: 0, coiffure: 'courte', masse: 60 }, 2)],
    ];
    for (const [a, b] of vus) {
      expect(b.facettes.map((f) => [f.a, f.b, f.c])).toEqual(a.facettes.map((f) => [f.a, f.b, f.c]));
      expect(a.facettes.length).toBeLessThan(700);
      expect(Math.min(...a.points.map((p) => p[1]))).toBeGreaterThan(-0.01);
      for (const p of b.points) expect(p.every(Number.isFinite)).toBe(true);
    }
  });
});
