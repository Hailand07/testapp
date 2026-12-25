import { describe, expect, it } from 'vitest';
import { assembler, DESSINES } from '../src/style/arsenal';

const surface = (p: { points: number[][]; facettes: { a: number; b: number; c: number }[] }) => p.facettes.map(({ a, b, c }) => { const [u, v] = [b, c].map((i) => p.points[i].map((x, k) => x - p.points[a][k])); return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; });
describe('les armes, pièce par pièce', () => {
  for (const n of DESSINES) it(`${n} : du bois, du métal, de la pierre d’orage, et des pièces bien pliées`, () => {
    const { pieces } = assembler(n); expect(pieces.length).toBeGreaterThanOrEqual(8);
    for (const m of ['bois', 'métal', 'pierre d’orage']) expect(pieces.some((p) => p.matiere === m), m).toBe(true);
    for (const { nom, role, forme } of pieces) { expect(role.length, nom).toBeGreaterThan(15); expect(forme.points.flat().every(Number.isFinite), nom).toBe(true); expect(surface(forme).filter((s) => !(s > 0)).length, nom).toBe(0); }
  });
  it('une plaque percée laisse son trou vide : on voit à travers le pontet', () => {
    const p = assembler('assaut').pieces.find((x) => x.nom === 'le pontet')!.forme, X = p.points.map((q) => q[0]), Y = p.points.map((q) => q[1]), [x, y] = [(Math.min(...X) + Math.max(...X)) / 2, Math.min(...Y) + 0.55 * (Math.max(...Y) - Math.min(...Y))];
    const dedans = p.facettes.some(({ a, b, c }) => { const P = [a, b, c].map((i) => p.points[i]), s = [0, 1, 2].map((i) => { const [u, v] = [P[i], P[(i + 1) % 3]]; return (v[0] - u[0]) * (y - u[1]) - (v[1] - u[1]) * (x - u[0]); }); return s.every((k) => k > 0) || s.every((k) => k < 0); }); expect(dedans).toBe(false);
  });
  it('ouverte, chaque pièce est partie de son côté ; une seule reste en place', () => {
    for (const n of DESSINES) { const P = assembler(n).pieces, E = P.map((p) => p.ecart.join()); P.forEach((p, i) => { const j = E.indexOf(E[i]); expect(P[j].nom, n).toBe(p.nom); }); expect(E.filter((e) => e === '0,0,0').length, n).toBe(1); }
  });
  it('sans entretien, le métal rouille et ne brille plus ; le fer plus que l’acier ; la pierre d’orage, jamais', () => {
    const eclat = (metal: 'fer' | 'acier', usure: number, m = 'métal') => assembler('fusil', { metal, bois: 'noyer', usure }).pieces.filter((p) => p.matiere === m).flatMap((p) => p.forme.facettes);
    const part = (F: { brille?: boolean }[]) => F.filter((f) => f.brille).length / F.length; expect(part(eclat('acier', 0))).toBeGreaterThan(0.9); expect(part(eclat('fer', 0.5))).toBeLessThan(part(eclat('acier', 0.5))); expect(part(eclat('acier', 0.5))).toBeLessThan(part(eclat('acier', 0)));
    expect(eclat('fer', 1, 'pierre d’orage').map((f) => f.couleur)).toEqual(eclat('fer', 0, 'pierre d’orage').map((f) => f.couleur));
  });
});
