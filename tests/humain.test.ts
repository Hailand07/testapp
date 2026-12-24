import { describe, expect, it } from 'vitest';
import { loisVie } from '../src/univers/animal';
import { Univers } from '../src/univers/univers';
import { CHUTE, indices, sensations, Vivant, type Ciel, type Fait, type LoisVie } from '../src/marcheur/humain';

const l: LoisVie = loisVie(new Univers());
const DOUX: Ciel = { T: 293, vent: 1, pluie: 0, soleil: 0, g: 9.81, trempe: 0, tete: false };
const REPOS: Fait = { v: 0, nage: false, dort: false };
/** Fait passer des heures, et rend l'heure de sa mort s'il meurt. */
const passer = (a: Vivant, h: number, c: Partial<Ciel> = {}, o: Partial<Fait> = {}): number => {
  for (let i = 0; i < h * 6; i++) { a.avancer(10, 600, { ...DOUX, ...c }, { ...REPOS, ...o }, l); if (a.mort) return i / 6; }
  return Infinity;
};
const homme = () => new Vivant(70, 0.1), enfant = () => new Vivant(25, 0.1);
const eau = (T: number): Partial<Ciel> => ({ T: 273.15 + T, trempe: 0.9 });

describe('la chaleur', () => {
  it('par temps doux, il reste à 37 °C sans rien faire', () => { const a = homme(); passer(a, 6); expect(a.T).toBeGreaterThan(36.7); expect(a.T).toBeLessThan(37.4); expect(a.frisson).toBeLessThan(0.15); });
  it('le gel fait frissonner ; marcher réchauffe', () => {
    const [a, b] = [homme(), homme()];
    passer(a, 1, { T: 271, vent: 3 }); passer(b, 1, { T: 271, vent: 3 }, { v: 1.4 });
    expect(a.frisson).toBeGreaterThan(0.3); expect(b.frisson).toBeLessThan(a.frisson);
  });
  it('un lit de paille garde la chaleur : par une nuit fraîche, il y dort mieux que par terre', () => {
    const [sol, lit] = [homme(), homme()], nuit = { T: 283, vent: 1 };
    passer(sol, 8, nuit, { dort: true }); passer(lit, 8, nuit, { dort: true, lit: 0.3 });
    expect(lit.mort).toBeNull(); expect(lit.T).toBeGreaterThan(36); expect(lit.T).toBeGreaterThanOrEqual(sol.T); expect(lit.frisson).toBeLessThan(sol.frisson);
  });
  it('l’eau froide tue en quelques heures, bien avant l’air au même degré', () => {
    const h = passer(homme(), 20, eau(5));
    expect(h).toBeGreaterThan(0.7); expect(h).toBeLessThan(6);
    expect(passer(homme(), 8, { T: 278 })).toBe(Infinity);
  });
  it('un enfant se refroidit plus vite', () => { expect(passer(enfant(), 20, eau(5))).toBeLessThan(passer(homme(), 20, eau(5))); });
  it('mouillé et dans le vent, il a plus froid', () => { const [a, b] = [homme(), homme()]; b.mouille = 1; passer(a, 0.5, { T: 280, vent: 5 }); passer(b, 0.5, { T: 280, vent: 5 }); expect(b.frisson).toBeGreaterThan(a.frisson); });
  it('la canicule le fait suer, et la sueur lui coûte de l’eau', () => { const [a, b] = [homme(), homme()]; passer(a, 3, { T: 315, soleil: 1 }, { v: 1.4 }); passer(b, 3); expect(a.sueur).toBeGreaterThan(0.2); expect(a.eau).toBeGreaterThan(5 * b.eau); expect(a.mort).toBe(null); });
});
describe('l’eau, la faim, le sommeil', () => {
  it('sans boire, quelques jours ; sans manger, quelques semaines', () => {
    const j = passer(homme(), 24 * 12) / 24; expect(j).toBeGreaterThan(2.5); expect(j).toBeLessThan(9);
    const a = homme(); let jours = 0;
    while (!a.mort && jours < 120) { passer(a, 16); passer(a, 8, {}, { dort: true }); a.eau = 0; jours++; }
    expect(a.mort).toBe('faim'); expect(jours).toBeGreaterThan(18); expect(jours).toBeLessThan(70);
  });
  it('l’eau douce apaise la soif, l’eau de mer l’aggrave', () => { const a = homme(); a.eau = 2; a.boire(1, false); expect(a.eau).toBe(1); a.boire(1, true); expect(a.eau).toBeGreaterThan(1); });
  it('huit heures de sommeil effacent une journée', () => { const a = homme(); a.veille = 16; passer(a, 8, {}, { dort: true }); expect(a.veille).toBeLessThan(0.5); });
  it('ce qui manque au corps lui ôte de la force', () => { const [a, b] = [homme(), homme()]; b.eau = 5; b.veille = 40; expect(a.force).toBe(1); expect(b.force).toBeLessThan(0.6); });
});
describe('les chutes, le souffle, le sang', () => {
  it('de deux mètres, rien ; de cinq, un os ; de vingt, la mort', () => {
    const de = (h: number) => { const a = homme(); a.tomber(Math.sqrt(2 * 9.81 * h), l); return a; };
    expect(de(2).jambe).toBe(0); expect(de(5).jambe).toBe(1); expect(de(5).plaies.length).toBe(0); expect(de(8).plaies.length).toBe(1); expect(de(8).mort).toBe(null); expect(de(20).mort).toBe('chute');
    expect(CHUTE.fatale).toBeGreaterThan(CHUTE.ouverte);
  });
  it('une fracture ouverte saigne, puis caille', () => { const a = homme(); a.tomber(13, l); a.avancer(60, 0, DOUX, REPOS, l); const s = a.sang; expect(s).toBeLessThan(1); a.avancer(20000, 0, DOUX, REPOS, l); expect(a.sang).toBeLessThan(s); expect(a.mort).toBe(null); });
  it('sous l’eau, il tient une minute ; dehors, il reprend son souffle', () => {
    const a = homme(); for (let i = 0; i < 40; i++) a.avancer(1, 0, { ...DOUX, tete: true }, REPOS, l);
    expect(a.mort).toBe(null); expect(sensations(a, l)).toContain('etouffe'); a.avancer(6, 0, DOUX, REPOS, l); expect(a.air).toBe(1);
    for (let i = 0; i < 70; i++) a.avancer(1, 0, { ...DOUX, tete: true }, REPOS, l);
    expect(a.mort).toBe('noyade');
  });
  it('changer la loi de la soif change la sienne', () => { const [a, b] = [homme(), homme()]; for (const [x, k] of [[a, 1], [b, 3]] as const) x.avancer(1, 36000, DOUX, REPOS, { ...l, soif: l.soif * k }); expect(b.eau).toBeGreaterThan(2.5 * a.eau); });
});

describe('les jauges', () => {
  it('pleines quand tout va bien ; chaque manque vide la sienne, et la vie suit la mort la plus proche', () => {
    const a = homme(), i = indices(a, l);
    expect(i.vie).toBeGreaterThan(0.9); expect(i.eau).toBeGreaterThan(0.75); expect(i.air).toBe(1); expect(i.sens).toBe(0);
    a.eau = 5; expect(indices(a, l).eau).toBeLessThan(0.3); a.eau = 0;
    a.veille = 60; expect(indices(a, l).sommeil).toBeLessThan(0.2); expect(indices(a, l).vie).toBeGreaterThan(0.9); a.veille = 0;
    a.T = 31; expect(indices(a, l).sens).toBe(-1); expect(indices(a, l).chaleur).toBeLessThan(0.5); expect(indices(a, l).vie).toBeLessThan(0.7); a.T = 37;
    a.sang = 0.75; expect(indices(a, l).vie).toBeLessThan(0.55);
  });
  it('à zéro seulement quand il est mort', () => {
    const a = homme(); a.T = 25; expect(indices(a, l).vie).toBeGreaterThan(0);
    a.tomber(30, l); expect(a.mort).toBeTruthy(); expect(indices(a, l).vie).toBe(0);
  });
  it('manger apaise la faim sans faire de réserves ; porter fatigue davantage', () => {
    const a = homme(); a.manque = 1e6; a.manger(3e5, 0.1); expect(a.manque).toBe(7e5); a.manger(1e9, 0); expect(a.manque).toBe(0);
    const [b, c] = [homme(), homme()]; passer(b, 3, {}, { v: 1.4 }); passer(c, 3, {}, { v: 1.4, charge: 30 }); expect(c.manque).toBeGreaterThan(b.manque * 1.15);
  });
});

describe('le feu et l’air sur lui', () => {
  const pres = (kW: number, s: number, c: Partial<Ciel> = {}) => { const a = homme(); for (let i = 0; i < s * 10 && !a.mort; i++) a.avancer(0.1, 6, { ...DOUX, feu: kW * 1000, ...c }, REPOS, l); return a; };
  it('se chauffer ne brûle pas ; dix fois plus près, si', () => { expect(pres(1, 60).brulure).toBe(0); expect(pres(10, 8).brulure).toBeGreaterThan(0.1); });
  it('dans les flammes, moins d’une demi-minute suffit', () => { expect(pres(35, 5).mort).toBeNull(); expect(pres(35, 30).mort).toBe('feu'); });
  it('la brûlure enlève de la vie et de la force', () => { const a = pres(12, 12); expect(indices(a, l).vie).toBeLessThan(0.95); expect(sensations(a, l)[0]).toBe('cuit'); expect(a.force).toBeLessThan(homme().force); });
  it('un feu réchauffe celui qui gèle, et le sèche', () => {
    const [a, b] = [homme(), homme()]; a.mouille = b.mouille = 1; const froid = { T: 270, vent: 2 }; passer(a, 0.5, froid); passer(b, 0.5, { ...froid, feu: 600 });
    expect(a.frisson).toBeGreaterThan(0.2); expect(b.frisson).toBeLessThan(a.frisson / 2); expect(b.mouille).toBeLessThan(a.mouille);
  });
  it('sans oxygène dans l’air, il étouffe ; à 15 %, non', () => { expect(pres(0, 400, { o2: 0.03 }).mort).toBe('air'); expect(pres(0, 400, { o2: 0.15 }).mort).toBeNull(); });
});
