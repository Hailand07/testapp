import { describe, expect, it } from 'vitest';
import { APPARENCES, personne, PERSONNES, TRAITS, type Etre, type Personne } from '../src/style/marcheurs';
import { humanite } from './humanite';

const m = humanite();
const plier = (e: Etre, clip: string, f: number, sommeil = 0) => e.plier(m.mv.lire(clip, f, m.mv.pose()), f * 5, { pouvoir: f, sommeil });
const tous: [string, () => Etre][] = [...APPARENCES.map((a): [string, () => Etre] => [a.titre, () => a.faire(m)]), ...(Object.keys(PERSONNES) as Personne[]).map((p): [string, () => Etre] => [PERSONNES[p].nom, () => personne(m, p)])];
describe('les corps du Marcheur et des personnes', () => {
  for (const [nom, faire] of tous) it(`${nom} : mêmes facettes dans toutes les poses, jamais sous le sol`, () => {
    const e = faire(), n = e.pliage.facettes.length;
    if (e.rendus) expect(e.rendus.length).toBe(n);
    for (const c of ['repos', 'marche', 'course', 'assis', 'descend', 'releve', 'saut', 'ramasse']) for (const f of [0, 0.3, 0.9]) {
      const p = plier(e, c, f);
      expect(p.facettes.length).toBe(n);
      const utiles = new Set(p.facettes.flatMap((x) => [x.a, x.b, x.c]));
      for (const i of utiles) { expect(p.points[i].every(Number.isFinite)).toBe(true); expect(p.points[i][1]).toBeGreaterThan(-0.001); }
    }
  });
  it('le Marcheur est plus grand qu’un humain debout, couché quand il dort', () => {
    for (const a of APPARENCES) {
      const e = a.faire(m);
      expect(e.haut).toBeGreaterThan(Math.max(...Object.values(PERSONNES).map((p) => p.haut)));
      plier(e, 'repos', 0); expect(e.ou('head')[1]).toBeGreaterThan(1.5);
      plier(e, 'couche', 0, 1); expect(e.ou('head')[1]).toBeLessThan(0.45);
    }
  });
  it('l’Inachevé est fait pour moitié de matière, pour moitié de traits', () => {
    const r = APPARENCES.find((a) => a.nom === 'inacheve')!.faire(m).rendus!;
    const part = r.filter((x) => x.genre === TRAITS).length / r.length;
    expect(part).toBeGreaterThan(0.35); expect(part).toBeLessThan(0.65);
  });
  it('neuf visages différents sur le même dessin : fermés, symétriques, sans facette écrasée', () => {
    const C = (Object.keys(PERSONNES) as Personne[]).map((p) => m.corps[p]), n = C[0].facettes, vus = new Map<string, number>();
    for (let i = 0; i < n; i++) for (let s = 0; s < 3; s++) { const [a, b] = [C[0].tris[i * 3 + s], C[0].tris[i * 3 + ((s + 1) % 3)]], k = a < b ? `${a},${b}` : `${b},${a}`; vus.set(k, (vus.get(k) ?? 0) + 1); }
    // Jamais plus de deux facettes par arête ; les seules arêtes libres bordent les paupières et les globes.
    expect(Math.max(...vus.values())).toBe(2); expect([...vus.values()].filter((v) => v === 1).length).toBeLessThan(80);
    for (const c of C) {
      expect(c.facettes).toBe(n); expect([...c.tris.slice(0, n * 3)]).toEqual([...C[0].tris.slice(0, n * 3)]);
      let g = 0, d = 0;
      for (let i = 0; i < n * 3; i++) { const x = c.p[c.tris[i] * 3]; if (x > 0) g += x; else d -= x; }
      expect(Math.abs(g / d - 1), c.nom).toBeLessThan(0.01);
    }
    for (let i = 1; i < C.length; i++) expect(C[i].p.some((v, k) => Math.abs(v - C[0].p[k]) > 0.01)).toBe(true);
  });
});
