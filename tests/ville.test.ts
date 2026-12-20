import { describe, expect, it } from 'vitest';
import { dispositionVille } from '../src/monde/ville';

describe('volumes d’ambiance', () => {
  it('donne toujours la même ville pour la même graine', () => {
    expect(dispositionVille(3)).toEqual(dispositionVille(3));
    expect(dispositionVille(3)).not.toEqual(dispositionVille(4));
  });

  it('laisse libre la zone centrale (là où démarre la caméra) et ne fait pas se chevaucher les blocs', () => {
    const blocs = dispositionVille(7, 80, 22);
    expect(blocs.length).toBeGreaterThan(40);
    for (const b of blocs) {
      const r = Math.hypot(b.largeur, b.profondeur) / 2;
      expect(Math.hypot(b.x, b.z) - r).toBeGreaterThanOrEqual(22);
    }
    for (let i = 0; i < blocs.length; i++) {
      for (let j = i + 1; j < blocs.length; j++) {
        const a = blocs[i];
        const b = blocs[j];
        const ra = Math.hypot(a.largeur, a.profondeur) / 2;
        const rb = Math.hypot(b.largeur, b.profondeur) / 2;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(ra + rb);
      }
    }
  });
});
