import { describe, expect, it } from 'vitest';
import { MATIERES, type Sorte } from '../src/marcheur/sac';
import { CHALEUR, Four, tenue } from '../src/univers/four';

const dehors = { T: 20, o2: 0.21 }, kg = (s: Sorte) => MATIERES[s].masse;
/** Un four garni, allumé, que l'on nourrit pendant tant de minutes. */
function cuire(l: Sorte[], q: 'bois' | 'charbon', souffle: (min: number) => number, minutes: number, T = 20): Four {
  const f = new Four('four', T); for (const s of l) f.mettre(s, kg(s)); f.nourrir(q, 3); f.allume = true;
  for (let m = 0; m < minutes; m++) { if (f.combustible < 2) f.nourrir(q, 2); f.souffle = souffle(m); f.avancer(60, dehors); }
  return f;
}
const sorti = (f: Four) => f.charge.map((p) => p.etat);
describe('la chaleur d’un four', () => {
  it('au bois, de quoi cuire l’argile ; le cuivre demande du charbon et un soufflet ; le fer ne fond jamais', () => {
    const [bois, boisS, charbon, charbonS] = [tenue('four', 'bois', 0), tenue('four', 'bois', 1), tenue('four', 'charbon', 0), tenue('four', 'charbon', 1)];
    expect(bois).toBeGreaterThan(700); expect(bois).toBeLessThan(950); expect(boisS).toBeLessThan(1085);
    expect(charbon).toBeGreaterThan(900); expect(charbon).toBeLessThan(1064); expect(charbonS).toBeGreaterThan(1200); expect(charbonS).toBeLessThan(1400);
    expect(tenue('forge', 'charbon', 1)).toBeGreaterThan(1100); expect(tenue('forge', 'charbon', 1)).toBeLessThan(1538);
  });
  it('plus d’oxygène, plus chaud ; sous dix pour cent, il s’éteint', () => { expect(tenue('four', 'charbon', 1, 0.3)).toBeGreaterThan(tenue('four', 'charbon', 1) + 80); expect(tenue('four', 'charbon', 1, 0.09)).toBeLessThan(60); });
  it('sans rien à brûler, il refroidit', () => { const f = new Four('four'); f.nourrir('bois', 1); f.allume = true; f.avancer(3600, dehors); const T = f.T; f.avancer(7200, dehors); expect(f.allume).toBe(false); expect(f.T).toBeLessThan(T); expect(f.T).toBeLessThan(200); });
});
describe('ce qu’elle change', () => {
  it('des briques crues cuisent au bois en montant doucement ; pressées, elles éclatent', () => {
    expect(sorti(cuire(['crue', 'crue', 'potcru'], 'bois', () => 0, 90))).toEqual(['pret', 'pret', 'pret']);
    expect(sorti(cuire(['crue'], 'charbon', () => 1, 60))).toEqual(['eclate']); expect(sorti(cuire(['crue'], 'bois', () => 0, 60, 800))).toEqual(['eclate']);
  });
  it('une bûche enfermée devient du charbon', () => { expect(sorti(cuire(['buche'], 'bois', () => 0, 80))).toEqual(['pret']); });
  it('la malachite donne du cuivre au charbon et au soufflet, jamais au bois', () => {
    expect(sorti(cuire(['malachite'], 'charbon', () => 1, 80))).toEqual(['pret']); expect(sorti(cuire(['malachite'], 'charbon', () => 0, 200))).toEqual(['chauffe']); expect(sorti(cuire(['malachite'], 'bois', () => 1, 200))).toEqual(['chauffe']);
  });
  it('l’hématite donne une éponge de fer, pas du métal liquide', () => { const f = cuire(['hematite'], 'charbon', () => 1, 110); expect(sorti(f)).toEqual(['pret']); expect(f.sortir(f.charge[0], kg).donne).toEqual({ loupe: 1 }); });
  it('cuivre et étain fondus ensemble font du bronze, à neuf parts pour une', () => { const f = cuire(['cuivre', 'cuivre', 'etain'], 'charbon', () => 1, 60); expect(f.charge.map((p) => p.s)).toEqual(['bronze', 'bronze']); expect(f.charge.reduce((s, p) => s + p.masse, 0)).toBeCloseTo(1.1); expect(cuire(['cuivre', 'cuivre'], 'charbon', () => 1, 60).charge.map((p) => p.s)).toEqual(['cuivre', 'cuivre']); });
  it('rien ne se crée : ce qui sort ne pèse jamais plus que ce qui est entré', () => {
    for (const [s, r] of Object.entries(CHALEUR)) expect(Object.entries(r!.donne).reduce((t, [q, n]) => t + kg(q as Sorte) * n!, 0), s).toBeLessThanOrEqual(kg(s as Sorte) * (1 - (r!.eau ?? 0)) + 1e-9);
    const f = new Four('four'); f.mettre('malachite', 2); f.mettre('crue', 2.4); f.nourrir('charbon', 8); f.allume = true; for (let i = 0; i < 70; i++) { f.souffle = i > 30 ? 1 : 0; f.avancer(60, dehors); }
    const la = f.charge.reduce((t, p) => t + p.masse, 0) + f.combustible + f.parti; expect(la).toBeCloseTo(12.4, 6);
  });
});
