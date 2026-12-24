import { describe, expect, it } from 'vitest';
import { affleure, CAUSES, filonsPres, MINERAIS, passe, percer, type Filon, type Minerai } from '../src/univers/filons';
import { coupe, TERRES, type Endroit } from '../src/univers/sousSol';

const R = 6.371e6, D = Math.PI / 180, sol = (code: number): Endroit => ({ code, pluie: 700, soif: 800, T: 290, pente: 0.02, vert: 0.6, plage: false });
const ici = (code: number, rayon = 600, la = 0.3, lo = 0.4) => filonsPres(la, lo, rayon, R, () => code);
const compte = (l: Filon[]) => l.reduce((s, f) => ({ ...s, [f.m]: (s[f.m] ?? 0) + 1 }), {} as Partial<Record<Minerai, number>>);
describe('les filons', () => {
  it('chaque roche porte ce qu’elle peut porter', () => {
    expect(Object.keys(compte(ici(9)))).toContain('cassiterite'); expect(compte(ici(9)).houille).toBeUndefined(); expect(compte(ici(10)).malachite).toBeGreaterThan(5);
    expect(compte(ici(5)).houille).toBeGreaterThan(3); expect(compte(ici(8)).hematite).toBeGreaterThan(5); expect(ici(1)).toHaveLength(0); expect(ici(16)).toHaveLength(0); expect(ici(14)).toHaveLength(0);
    for (const m of MINERAIS) expect(CAUSES[m].length).toBeGreaterThan(20);
  });
  it('ils restent à leur place, d’où qu’on les regarde', () => {
    const a = ici(10, 300), b = filonsPres(0.3 + 80 / R, 0.4 - 50 / (R * Math.cos(0.3)), 300, R, () => 10); let n = 0;
    for (const f of a) { const g = b.find((x) => x.cle === f.cle); if (!g) continue; n++; expect(g.m).toBe(f.m); expect(g.n).toBeCloseTo(f.n - 80, 1); expect(Math.abs(g.e - f.e - 50)).toBeLessThan(0.3); } expect(n).toBeGreaterThan(5);
  });
  it('et font le tour de la Terre sans couture', () => { const a = filonsPres(10 * D, Math.PI - 1e-6, 300, R, () => 10).map((f) => f.cle).sort(), b = filonsPres(10 * D, -Math.PI - 1e-6, 300, R, () => 10).map((f) => f.cle).sort(); expect(a).toEqual(b); expect(a.length).toBeGreaterThan(3); });
  it('un filon traverse la roche, jamais la terre ; la masse des couches reste entière', () => {
    const lits = coupe(sol(10)), roc = lits.find((q) => q.m === 'alteree')!, terre = lits[lits.indexOf(roc) - 1].jusqua; let vu = 0;
    for (const f of ici(10)) if (f.m === 'malachite') for (let e = -20; e <= 20; e += 0.7) for (let n = -20; n <= 20; n += 0.7) {
      const p = percer(lits, [{ f, e, n }]); let z = 0; for (const q of p) { expect(q.jusqua).toBeGreaterThan(z); if (q.m === 'malachite') { vu++; expect(z).toBeGreaterThanOrEqual(terre - 1e-9); } z = q.jusqua; } expect(z).toBe(Infinity);
    }
    expect(vu).toBeGreaterThan(100);
  });
  it('des morceaux au sol le trahissent, à deux pas de lui', () => { for (const f of ici(10)) for (const q of affleure(f)) { let d = Infinity; for (let a = -4; a <= 4; a += 0.25) for (let b = -4; b <= 4; b += 0.25) if (passe(f, q.e + a, q.n + b)) d = Math.min(d, Math.hypot(a, b)); expect(d).toBeLessThan(4); } });
  it('un minerai se casse mieux que la roche autour', () => { for (const m of MINERAIS) expect(TERRES[m].e).toBeLessThan(0.4 * TERRES.schiste.e); });
});
