import { describe, expect, it } from 'vitest';
import { APPARENCES, marcheur, TRAITS } from '../src/style/marcheurs';

const etats = [
  { marche: 0, pouvoir: 0, sommeil: 0 }, { marche: 1, pouvoir: 0, sommeil: 0 },
  { marche: 0, pouvoir: 1, sommeil: 0 }, { marche: 0, pouvoir: 0, sommeil: 0.5 }, { marche: 0, pouvoir: 0, sommeil: 1 },
];
describe('les apparences du Marcheur', () => {
  for (const a of APPARENCES) it(`${a.titre} : mêmes facettes dans toutes les poses, jamais sous le sol`, () => {
    for (const e of etats) for (const t of [0, 1.7, 6.3]) {
      const p = marcheur(a, t, t * 0.8, e);
      expect(p.facettes.length).toBe(a.rendus.length);
      for (const q of p.points) { expect(q.every(Number.isFinite)).toBe(true); expect(q[1]).toBeGreaterThan(-0.03); }
    }
  });
  it('plus grand qu’un humain debout, couché quand il dort', () => {
    for (const a of APPARENCES) {
      const haut = (s: number) => Math.max(...marcheur(a, 0, 0, { marche: 0, pouvoir: 0, sommeil: s }).points.map((q) => q[1]));
      expect(haut(0)).toBeGreaterThan(1.8);
      expect(haut(1)).toBeLessThan(0.75);
    }
  });
  it('l’Inachevé est fait pour moitié de matière, pour moitié de traits', () => {
    const r = APPARENCES.find((a) => a.nom === 'inacheve')!.rendus;
    const part = r.filter((x) => x.genre === TRAITS).length / r.length;
    expect(part).toBeGreaterThan(0.35);
    expect(part).toBeLessThan(0.65);
  });
});
