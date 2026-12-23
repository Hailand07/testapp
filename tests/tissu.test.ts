import { describe, expect, it } from 'vitest';
import { humanite } from './humanite';
import { PERSONNES, type Personne } from '../src/style/marcheurs';
import { CALME, Etoffe, type Habit, type Monde } from '../src/style/tissu';

const m = humanite();
const poser = (c: Etoffe['corps'], clip: string, f: number) => c.prendre(m.mv.lire(clip, f, m.mv.pose()));
const HABITS: Habit[] = ['pagne', 'corsage', 'drape', 'robe', 'tunique', 'cape', 'manteau'];
describe('les étoffes', () => {
  for (const h of HABITS) for (const q of ['homme', 'femme2', 'enfant'] as Personne[]) it(`${h} sur ${q} : tient en marchant, ne s'étire pas, n'entre pas dans le corps`, () => {
    const c = m.corps[q], e = new Etoffe(h, c, PERSONNES[q].haut / c.haut);
    let [forte, moyenne, dedans, x] = [0, 0, 0, 0], traverse = 0;
    for (let i = 0; i < 150; i++) {
      poser(c, 'marche', (i / 60) * 0.9); x += 1.4 / 60;
      e.avancer(i ? 1 / 60 : 9, 0, { ...CALME, x });
      if (i > 20) { const t = e.tension; forte = Math.max(forte, t.forte); moyenne = Math.max(moyenne, t.moyenne); const d = e.enfonce; dedans = Math.max(dedans, d); if (d > 0.03) traverse++; }
    }
    expect(e.points.flat().every(Number.isFinite)).toBe(true);
    expect(forte).toBeLessThan(1.35); expect(moyenne).toBeLessThan(1.04); // Autour de la peau, on garde une marge d'un à trois centimètres : moins que cela, l'étoffe reste dehors.
    // Un pan passé entre les jambes peut être doublé par l'une d'elles : un seul instant (1 image sur 129), jamais plus.
    expect(traverse).toBeLessThan(2); expect(dedans).toBeLessThan(0.06);
  });

  /** La hauteur moyenne des points du bas, après `n` images dans un monde donné. */
  const ourlet = (h: Habit, monde: Partial<Monde>, n: number, avance = 0) => {
    const c = m.corps.homme, e = new Etoffe(h, c, 1); let x = 0;
    poser(c, 'repos', 0); e.avancer(9, 0, CALME);
    const bas = [...e.points.keys()].sort((a, b) => e.points[a][1] - e.points[b][1]).slice(0, 25), lire = (k: number) => bas.reduce((s, i) => s + e.points[i][k], 0) / 25, y0 = lire(1), x0 = lire(0);
    for (let i = 0; i < n; i++) { x += avance / 60; e.avancer(1 / 60, 0, { ...CALME, ...monde, x }); }
    return { monte: lire(1) - y0, recule: lire(0) - x0 };
  };
  it('la cape pèse, vole en arrière quand on court, et flotte plus haut sous la pesanteur de la Lune', () => {
    expect(Math.abs(ourlet('cape', {}, 120).monte)).toBeLessThan(0.03);
    const terre = ourlet('cape', {}, 60, 6), lune = ourlet('cape', { g: 9.81 / 6 }, 60, 6);
    expect(terre.recule).toBeLessThan(-0.15); expect(lune.monte).toBeGreaterThan(terre.monte + 0.05);
  });
  it('le vent pousse la cape ; un grand saut la remet en place au lieu de l’étirer', () => {
    expect(ourlet('cape', { vent: [0, 0, 0] }, 90).recule).toBeGreaterThan(ourlet('cape', { vent: [-6, 0, 0] }, 90).recule + 0.05);
    const c = m.corps.femme, e = new Etoffe('robe', c, 1); poser(c, 'repos', 0); e.avancer(9, 0, CALME); e.avancer(1 / 60, 0, { ...CALME, x: 50 });
    expect(e.tension.moyenne).toBeLessThan(1.04);
  });
  it('la même coupe habille tous les corps, et le corps ne change pas quand on l’habille', () => {
    for (const q of Object.keys(PERSONNES) as Personne[]) for (const h of PERSONNES[q].habits) {
      const c = m.corps[q], avant = c.p.slice(), e = new Etoffe(h, c, 1); poser(c, 'repos', 0); e.avancer(9, 0, CALME);
      expect(e.points.flat().every((v) => Number.isFinite(v) && Math.abs(v) < 3)).toBe(true); expect(c.p).toEqual(avant);
    }
  });
});
