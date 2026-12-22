import { describe, expect, it } from 'vitest';
import { distance, surface, type Piece } from '../src/style/enveloppe';
import { gazelle, humain, lion, DEBOUT } from '../src/style/etres';

describe('l’enveloppe calculée autour des os', () => {
  const boule: Piece = { os: [{ a: [0, 0, 0], b: [0, 0, 0], ra: 1, rb: 1 }], couleur: 0, maille: 0.1 };

  it('un os réduit à un point donne une sphère : volume 4/3 π r³, normales vers l’extérieur', () => {
    const g = surface(boule);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const i = g.index!.array;
    let v = 0;
    for (let k = 0; k < i.length; k += 3) {
      const [a, b, c] = [i[k], i[k + 1], i[k + 2]].map((s) => [p.getX(s), p.getY(s), p.getZ(s)]);
      v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    expect(v / ((4 / 3) * Math.PI)).toBeGreaterThan(0.97);
    expect(v / ((4 / 3) * Math.PI)).toBeLessThan(1.02);
    expect(p.getX(0) * n.getX(0) + p.getY(0) * n.getY(0) + p.getZ(0) * n.getZ(0)).toBeGreaterThan(0.9);
  });

  it('tous les os d’un être sont sous sa peau, et ses pieds touchent le sol', () => {
    for (const e of [lion(), gazelle(), humain(DEBOUT, { peau: 0, cheveux: 0, habit: 0, coiffure: 'courte' })]) {
      const peau = e.pieces[0];
      for (const o of peau.os) expect(distance(peau, ...o.a), e.nom).toBeLessThan(0);
      const g = surface(peau);
      g.computeBoundingBox();
      expect(Math.abs(g.boundingBox!.min.y), e.nom).toBeLessThan(0.02);
    }
  });
});
