import { describe, expect, it } from 'vitest';
import { AIRE, C, Fouille } from '../src/univers/fouille';
import { TERRES, type NomTerre } from '../src/univers/sousSol';

const uni = (m: NomTerre, o: Partial<ConstructorParameters<typeof Fouille>[0]> = {}, sol = (_x: number, _z: number) => 0) => new Fouille({ sol, coupe: () => [{ m, jusqua: 40 }, { m: 'granite', jusqua: Infinity }], ...o });
const laisser = (f: Fouille, s: number) => { for (let t = 0; t < s; t += 1 / 30) f.avancer(1 / 30); };
/** Une salle d'une largeur donnée, haute d'un mètre et demi, sous six mètres de terre. */
const salle = (f: Fouille, large: number, y = -8) => { for (let x = 0; x < 6; x += 0.2) for (let z = 0; z < large - 1e-6; z += 0.2) for (let h = 0; h < 1.5; h += 0.1) f.enlever(x + 0.1, y + h, z + 0.1, 0.17); };

describe('Creuser', () => {
  it('ôte ce que l’énergie paie, pas plus', () => { const f = uni('limon'), E = 1600, V = f.creuser(0.1, -0.05, 0.1, E).reduce((s, p) => s + p.V, 0); expect((V * TERRES.limon.e) / E).toBeGreaterThan(0.97); expect((V * TERRES.limon.e) / E).toBeLessThan(1.01); });
  it('le même coup ôte deux cents fois moins de granite que de terre', () => { const a = uni('limon').creuser(0.1, -0.05, 0.1, 1600)[0].V, b = uni('granite').creuser(0.1, -0.05, 0.1, 1600)[0].V; expect(a / b).toBeGreaterThan(200); });
  it('la masse se retrouve toute dans le tas', () => {
    const f = uni('limon'); f.verser(3, 0, 5, { m: 'limon', V: 0 }); for (let i = -30; i < 40; i++) for (let j = -30; j < 30; j++) f.col(i, j);
    const m = f.masse(-20); for (let k = 0; k < 12; k++) for (const p of f.creuser(0.1, -0.05 * k, 0.1, 1600)) f.verser(2, 0, 5, p); laisser(f, 4);
    expect(f.masse(-20) / m).toBeCloseTo(1, 6);
  });
  it('le trou se voit, et le sol d’à côté n’a pas bougé', () => { const f = uni('argile'); f.enlever(0, 0, 0, 0.6); expect(f.sol(0, 0)).toBeLessThan(-0.5); expect(f.sol(2, 0)).toBeCloseTo(0, 6); expect(f.ici(0, 0)).toBe(true); expect(f.ici(3, 0)).toBe(false); });
  it('dans une galerie, on marche sur son sol et sa voûte est au-dessus', () => { const f = uni('argile'); for (let x = 0; x < 3; x += 0.2) f.enlever(x, -5, 0, 0.6); expect(f.sol(1.5, 0, -5)).toBeCloseTo(-5.6, 0); expect(f.plafond(1.5, 0, -5)).toBeCloseTo(-4.4, 0); expect(f.sol(1.5, 0)).toBeCloseTo(0, 6); });
});
describe('Ce qui tient, ce qui tombe', () => {
  it('un tas de sable prend la pente de son talus', () => {
    const f = uni('gravier'); for (let k = 0; k < 20; k++) { f.verser(0, 0, 9, { m: 'sable', V: 0.05 }); laisser(f, 0.3); } laisser(f, 4);
    const pente = (f.sol(0.2, 0) - f.sol(1, 0)) / 0.8; expect(pente).toBeGreaterThan(0.4); expect(pente).toBeLessThan(0.8); expect(f.calme).toBe(true);
    let V = 0; for (const c of f.colonnes.values()) V += Math.max(0, c.l[c.l.length - 1].h) * AIRE; expect(V).toBeCloseTo(1.12, 2);
  });
  const fosse = (m: NomTerre, p: number) => { const f = uni(m); for (let x = -0.8; x < 0.9; x += C) for (let z = -0.8; z < 0.9; z += C) for (let y = 0; y > -p; y -= 0.1) f.enlever(x, y, z, 0.16); laisser(f, 8); return f; };
  it('les bords d’une fosse de sable s’éboulent', () => { const f = fosse('sable', 1.4); expect(f.sol(1.5, 0)).toBeLessThan(-0.15); });
  it('la même fosse tient dans la terre', () => { const f = fosse('limon', 1.4); expect(f.sol(1.5, 0)).toBeCloseTo(0, 6); });
  it('la terre porte une galerie d’un mètre', () => { const f = uni('limon'); salle(f, 1); laisser(f, 6); expect(f.plafond(3, 0.5, -7.5)).toBeLessThan(-6); });
  it('à trois mètres de large, elle prévient, puis tombe', () => {
    const f = uni('limon'), tombes: number[] = []; const o = uni('limon', { tombe: (_x, _z, _y, kg) => { tombes.push(kg); } }); salle(f, 3); f.avancer(0.2); f.avancer(0.2); f.avancer(0.2); expect(f.evenements.some((e) => e.quoi === 'effrite')).toBe(true); expect(f.evenements.some((e) => e.quoi === 'voute')).toBe(false);
    salle(o, 3); const haut = o.plafond(3, 1.5, -7.5); laisser(o, 14); expect(tombes.reduce((a, b) => a + b, 0)).toBeGreaterThan(500); expect(o.sol(3, 1.5, -6.6)).toBeGreaterThan(-7.6); expect(haut).toBeLessThan(-6);
  });
  it('dans le granite, elle tient', () => { const f = uni('granite'); salle(f, 3); laisser(f, 6); expect(f.evenements.length).toBe(0); });
  it('des étais la retiennent, et portent son poids', () => {
    const f = uni('limon', { tenu: (_x, z) => z > 1 && z < 2 }); salle(f, 3); laisser(f, 8);
    expect(f.evenements.some((e) => e.quoi === 'voute' && Math.abs(e.z - 1.5) < 0.4)).toBe(false); expect(f.evenements.some((e) => e.quoi === 'voute')).toBe(false); const F = f.appuis.reduce((a, b) => a + b.F, 0) / 9.81 / 6; expect(F).toBeGreaterThan(300); expect(F).toBeLessThan(20000);
  });
  it('sur une Lune, la même salle tient', () => { const f = uni('limon'); f.g = 1.62; salle(f, 3); laisser(f, 6); expect(f.evenements.length).toBe(0); });
  it('sous la nappe, l’eau monte dans le trou jusqu’à son niveau', () => { const f = uni('argile'); f.nappe = -0.4; f.enlever(0, 0, 0, 0.6); laisser(f, 5); expect(f.eau!).toBeLessThan(-0.45); laisser(f, 30); expect(f.eau).toBeCloseTo(-0.4, 2); });
});
