import { describe, expect, it } from 'vitest';
import { coupe, croute, Interieur, nappe, paroi, rocheIci, TERRES, voute, type Endroit } from '../src/univers/sousSol';

const M = 5.972e24, R = 6.371e6;
describe('L’intérieur de la Terre', () => {
  const t = new Interieur(M, R);
  it('retrouve la masse de la Terre par ses seules couches', () => expect(t.masseDesCouches / M).toBeCloseTo(1, 2));
  it('pèse 9,8 m/s² en haut et rien au centre', () => { expect(t.a(0).g).toBeCloseTo(9.82, 1); expect(t.a(R).g).toBe(0); expect(t.a(R - 1000).g).toBeLessThan(0.01); });
  it('presse 136 GPa à la base du manteau, et 364 GPa au centre', () => { expect(t.a(2.891e6).P / 1e9).toBeGreaterThan(131); expect(t.a(2.891e6).P / 1e9).toBeLessThan(141); expect(t.a(R).P / 1e9).toBeGreaterThan(355); expect(t.a(R).P / 1e9).toBeLessThan(373); });
  it('chauffe de 25 à 30 °C au premier kilomètre, et dépasse 5 000 K au centre', () => { const d = t.a(1000).T - t.a(0).T; expect(d).toBeGreaterThan(24); expect(d).toBeLessThan(30); expect(t.a(R).T).toBeGreaterThan(5000); });
  it('une Terre plus lourde presse davantage', () => expect(new Interieur(2 * M, R).a(R).P / t.a(R).P).toBeCloseTo(4, 1));
  it('la croûte : 35 km sous la plaine, le double sous le Tibet, 7 km sous l’océan', () => { expect(croute(0)).toBe(35000); expect(croute(5000) / 1000).toBeGreaterThan(60); expect(croute(-6000)).toBe(7000); });
});
const plaine: Endroit = { code: 9, pluie: 900, soif: 800, T: 285, pente: 0.03, vert: 0.8, plage: false };
describe('Le sol sous les pieds', () => {
  it('va de la terre noire au granite', () => { const l = coupe(plaine).map((x) => x.m); expect(l[0]).toBe('humus'); expect(l).toContain('alteree'); expect(l[l.length - 1]).toBe('granite'); });
  it('un versant raide n’a presque plus de terre', () => { const roc = (p: number) => { const l = coupe({ ...plaine, pente: p }); return l[l.length - 2].jusqua; }; expect(roc(0.9)).toBeLessThan(0.6 * roc(0)); });
  it('un désert de dépôts est du sable ; une plage aussi', () => { expect(coupe({ ...plaine, code: 1, pluie: 50, soif: 2500, vert: 0 })[0].m).toBe('sable'); expect(coupe({ ...plaine, plage: true })[0].m).toBe('sable'); });
  it('l’eau est près sous une plaine humide, loin sous un désert', () => { expect(nappe(plaine)).toBeLessThan(4); expect(nappe({ ...plaine, pluie: 50, soif: 2500 })).toBeGreaterThan(30); });
  it('une paroi de sable cède sous un mètre, l’argile tient plusieurs mètres, le granite des centaines', () => { expect(paroi(TERRES.sable, 9.81)).toBeLessThan(0.6); expect(paroi(TERRES.argile, 9.81)).toBeGreaterThan(5); expect(paroi(TERRES.granite, 9.81)).toBeGreaterThan(500); });
  it('la terre porte une voûte d’un mètre, la roche plus de dix ; sur la Lune, six fois plus large', () => { expect(voute(TERRES.limon, 9.81)).toBeGreaterThan(1); expect(voute(TERRES.limon, 9.81)).toBeLessThan(1.8); expect(voute(TERRES.granite, 9.81)).toBeGreaterThan(12); expect(voute(TERRES.limon, 1.62) / voute(TERRES.limon, 9.81)).toBeCloseTo(6.06, 1); });
  it('la carte se lit au bon endroit, et contourne une case vide', () => { const c = new Uint8Array(720 * 360); c[(90 - 45) * 2 * 720 + (180 + 10) * 2] = 6; const d = Math.PI / 180; expect(rocheIci(c, 44.8 * d, 10.2 * d)).toBe(6); expect(rocheIci(c, 43.8 * d, 10.2 * d)).toBe(6); expect(rocheIci(c, -40 * d, 10 * d)).toBe(0); });
});
