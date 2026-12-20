import { describe, expect, it } from 'vitest';
import { compilerExpression } from '../src/monde/equation';
import { echantillonner, minimum, penteMaxSurface } from '../src/monde/surface';
import { DEG } from '../src/physique/pente';

describe('lecture des équations', () => {
  it('calcule une formule correcte', () => {
    const r = compilerExpression('sin(x) * cos(z)', ['x', 'z']);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.f(Math.PI / 2, 0)).toBeCloseTo(1, 10);
  });

  it('comprend l’écriture française et les constantes', () => {
    const r = compilerExpression('0,5 × x² + pi', ['x', 'z']);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.f(2, 0)).toBeCloseTo(2 + Math.PI, 10);
  });

  it('refuse une variable inconnue avec un message clair', () => {
    const r = compilerExpression('x + y', ['x', 'z']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Variable inconnue : y/);
  });

  it('refuse les affectations, les fonctions dangereuses et le code', () => {
    for (const s of ['a = 3', 'f(x) = x', 'import({})', 'evaluate("1")', 'x.constructor', '[1, 2]', 'alert(1)']) {
      expect(compilerExpression(s, ['x', 'z']).ok, s).toBe(false);
    }
  });

  it('signale une formule illisible ou vide', () => {
    expect(compilerExpression('sin(x', ['x']).ok).toBe(false);
    expect(compilerExpression('   ', ['x']).ok).toBe(false);
  });

  it('rend NaN là où la formule n’a pas de valeur réelle', () => {
    const r = compilerExpression('log(x)', ['x', 'z']);
    expect(r.ok).toBe(true);
    if (r.ok) expect(Number.isNaN(r.f(-1, 0))).toBe(true);
  });
});

describe('surfaces', () => {
  it('échantillonne un plan incliné et mesure sa pente', () => {
    const r = echantillonner('x', 10, 11);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.f.y.length).toBe(121);
    expect(r.f.y[0]).toBeCloseTo(-5);
    expect(penteMaxSurface(r.f) / DEG).toBeCloseTo(45, 6);
    expect(minimum(r.f)).toBeCloseTo(-5);
  });

  it('compte les points sans valeur et écrête les hauteurs extrêmes', () => {
    const r = echantillonner('sqrt(x) + 1000 * (z > 4)', 10, 11);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.f.manquants).toBe(55);
    expect(r.f.ecretes).toBeGreaterThan(0);
  });
});
