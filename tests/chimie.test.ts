import { describe, expect, it } from 'vitest';
import { ebullition, Fiole, pressionA, type Fait } from '../src/marcheur/chimie';
import type { Sorte } from '../src/marcheur/sac';

const pose = (...l: Sorte[]) => { const f = new Fiole(); for (const s of l) if (!f.verser(s)) throw new Error(s); return f; };
const laisser = (f: Fiole, s: number) => { for (let t = 0; t < s; t += 10) f.avancer(10); return f; };
const vu = (f: Fiole, q: Fait) => f.vus.includes(q);
describe('l’acidité vient des charges', () => {
  it('eau pure 7 ; jus acide vers 2,5 ; eau de cendre au-dessus de 10', () => {
    expect(pose('plein').pH).toBeCloseTo(7, 2);
    const acide = new Fiole(); acide.eau = 1000; acide.ions.A = 0.1; expect(acide.pH).toBeCloseTo(2.08, 1);
    const base = new Fiole(); base.eau = 1000; base.ions.K = 0.2; base.ions.C = 0.1; expect(base.pH).toBeCloseTo(11.65, 1);
    expect(pose('plein', 'cendre').pH).toBeGreaterThan(10); expect(pose('plein', 'sel').pH).toBeCloseTo(7, 1);
  });
});
describe('l’eau et le sel', () => {
  it('elle bout à 100 °C au niveau de la mer, à 86 au sommet du mont Blanc', () => { expect(ebullition(101325)).toBeCloseTo(100, 3); expect(ebullition(pressionA(4808))).toBeGreaterThan(82); expect(ebullition(pressionA(4808))).toBeLessThan(87); });
  it('salée, elle bout un peu plus tard', () => { const f = pose('mer', 'mer'); f.chauffe = true; laisser(f, 600); expect(f.T).toBeGreaterThan(100.4); expect(f.T).toBeLessThan(102); expect(vu(f, 'bout')).toBe(true); });
  it('un litre d’eau de mer donne de l’eau pure d’un côté, trente-cinq grammes de sel de l’autre', () => {
    const f = pose('mer', 'mer', 'mer', 'mer'), m = f.masse; f.chauffe = true; laisser(f, 4200); expect(vu(f, 'cristal')).toBe(true); expect(f.recu).toBeGreaterThan(950); expect(f.selSec).toBeGreaterThan(33); expect(f.selSec).toBeLessThan(35.1);
    expect(f.masse + f.recu).toBeCloseTo(m, 3); expect(f.gratter(30)).toBe(1);
  });
  it('un kilo d’eau ne garde que 359 grammes de sel', () => { const f = new Fiole(); f.eau = 1000; f.solides.NaCl = 10; laisser(f, 900); expect(f.ions.Na * 58.44).toBeCloseTo(359, 0); });
});
describe('les pierres et les acides', () => {
  it('la cendre mousse dans le jus : le gaz éteint la flamme, et la masse est gardée', () => {
    const f = pose('fruit', 'fruit', 'cendre', 'cendre'), m = f.masse, avant = f.flamme(); laisser(f, 200); expect(avant).toBe('rien'); expect(vu(f, 'co2')).toBe(true); expect(f.flamme()).toBe('eteint');
    expect(f.masse + f.parti + f.gaz.CO2 * 44.01).toBeCloseTo(m, 1); expect(f.pH).toBeGreaterThan(2.8);
  });
  it('dans l’eau pure, la malachite ne bouge pas ; dans l’acide, elle bleuit l’eau ; la cendre la fait renaître', () => {
    const eau = laisser(pose('plein', 'malachite'), 300); expect(eau.ions.Cu).toBeLessThan(1e-4);
    const f = laisser(pose('fruit', 'fruit', 'malachite'), 900); expect(vu(f, 'verdit')).toBe(true); expect(f.ions.Cu).toBeGreaterThan(0.02); expect(f.masse + f.parti + f.gaz.CO2 * 44.01).toBeCloseTo(200 + 10 + 10, 0);
    const cu = f.ions.Cu; for (let i = 0; i < 9; i++) f.verser('cendre'); laisser(f, 900); expect(f.ions.Cu).toBeLessThan(cu * 0.3); expect(vu(f, 'pierre')).toBe(true);
  });
});
describe('les métaux et leurs électrons', () => {
  it('le fer prend la place du cuivre dissous, mole pour mole ; l’inverse n’arrive jamais', () => {
    const f = laisser(pose('fruit', 'fruit', 'malachite'), 900), cu = f.ions.Cu + 2 * f.solides.malachite; f.verser('fer'); laisser(f, 1200); expect(vu(f, 'depot')).toBe(true); expect(f.solides.cuivre).toBeGreaterThan(0.5 * cu); expect(f.solides.cuivre + f.ions.Cu + 2 * f.solides.malachite).toBeCloseTo(cu, 6);
    const g = pose('fruit', 'cuivre'); g.ions.Fe = 0.05; laisser(g, 1200); expect(g.solides.fer).toBe(0);
  });
  it('l’acide tire de l’hydrogène du fer, jamais du cuivre ni de l’or', () => {
    const f = laisser(pose('fruit', 'fruit', 'fer'), 600); expect(vu(f, 'h2')).toBe(true); expect(f.flamme()).toBe('claque'); expect(f.part('H2')).toBeLessThan(0.05);
    for (const s of ['cuivre', 'or'] as const) { const q = laisser(pose('fruit', 'fruit', s), 600); expect(q.gaz.H2).toBe(0); expect(q.flamme()).toBe('rien'); }
  });
  it('fer et cuivre dans leurs sels : 0,78 volt ; dans l’eau pure, rien', () => {
    const f = new Fiole(); f.T = 25; f.eau = 1000; f.ions.Cu = 1; f.ions.Fe = 1; f.ions.Cl = 4; expect(f.tension('cuivre', 'fer')).toBeCloseTo(0.789, 2); expect(pose('plein').tension('cuivre', 'fer')).toBeNull();
    const citron = pose('fruit'); citron.ions.Fe = 0.001; expect(citron.tension('cuivre', 'fer')).toBeGreaterThan(0.4); expect(citron.tension('cuivre', 'fer')).toBeLessThan(1);
  });
});
