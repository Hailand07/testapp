import { describe, expect, it } from 'vitest';
import { MATIERES, Sac, SORTES, tombe } from '../src/marcheur/sac';

describe('le sac', () => {
  it('se remplit jusqu’à sa place ou jusqu’à la force de son porteur, jamais plus', () => {
    for (const s of SORTES) {
      const a = Sac.pour(70), n = a.mettre(s, 10000);
      expect(n).toBeGreaterThan(3); expect(a.nombre(s)).toBe(n); expect(a.peut(s)).toBe(false);
      expect(a.masse).toBeLessThanOrEqual(35 + 1e-6); expect(a.place).toBeLessThanOrEqual(30 + 1e-6);
      expect(a.plein).toBeGreaterThan(0.9); expect(a.plein).toBeLessThanOrEqual(1);
    }
    // Le bois encombre, la pierre pèse.
    const [b, p] = [Sac.pour(70), Sac.pour(70)]; b.mettre('bois', 99); p.mettre('pierre', 99);
    expect(b.masse).toBeLessThan(b.force / 2); expect(p.place).toBeLessThan(p.volume / 1.5);
  });
  it('un enfant porte moins', () => { const [a, e] = [Sac.pour(70), Sac.pour(25)]; expect(e.mettre('pierre', 99)).toBeLessThan(a.mettre('pierre', 99) / 2); });
  it('ce qui sort n’y est plus ; vide, il ne pèse rien', () => {
    const a = Sac.pour(70); a.mettre('fruit', 2);
    expect(a.sortir('fruit')).toBe(true); expect(a.masse).toBeCloseTo(MATIERES.fruit.masse); expect(a.sortir('bois')).toBe(false);
    a.sortir('fruit'); expect(a.vide).toBe(true); expect(a.masse).toBe(0);
  });
  it('reprendre un autre sac ne perd et n’invente rien', () => {
    const [a, b] = [Sac.pour(70), Sac.pour(70)]; a.mettre('pierre', 30); b.mettre('pierre', 40); b.mettre('fruit', 3);
    const [avant, bp] = [a.nombre('pierre') + b.nombre('pierre'), b.nombre('fruit')]; a.reprendre(b);
    expect(a.nombre('pierre') + b.nombre('pierre')).toBe(avant); expect(a.nombre('fruit') + b.nombre('fruit')).toBe(bp);
  });
});

describe('ce qui tombe des arbres', () => {
  const t = (g: number, conifere = false, h = 10) => tombe(`a${g}`, g, { h, large: 3, conifere });
  it('le même arbre donne toujours la même chose, à son pied', () => {
    expect(t(0.31)).toEqual(t(0.31));
    for (let i = 0; i < 200; i++) for (const q of t(i / 200)) { const d = Math.hypot(q.x, q.z); expect(d).toBeGreaterThan(0.6); expect(d).toBeLessThan(4.5); }
  });
  it('des branches sous beaucoup d’arbres, des fruits sous quelques feuillus adultes, rien sous les pousses', () => {
    const l = Array.from({ length: 400 }, (_, i) => i / 400), ont = (s: string, c = false, h = 10) => l.filter((g) => t(g, c, h).some((q) => q.sorte === s)).length / 400;
    expect(ont('bois')).toBeGreaterThan(0.4); expect(ont('fruit')).toBeGreaterThan(0.1); expect(ont('fruit')).toBeLessThan(0.6);
    expect(ont('fruit', true)).toBe(0); expect(ont('bois', false, 2)).toBe(0);
    const cles = l.flatMap((g) => t(g).map((q) => q.cle)); expect(new Set(cles).size).toBe(cles.length);
  });
});
