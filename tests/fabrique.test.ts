import { describe, expect, it } from 'vitest';
import { assembler, coupsPour, debiter, outil, tailles, user, type Resultat } from '../src/marcheur/fabrique';
import { coup, COUTEAU, HACHE, mord, PIOCHE } from '../src/marcheur/objets';
import { Sac, SORTES, type Sorte } from '../src/marcheur/sac';

const avec = (...s: Sorte[]) => assembler(s, () => 5), fait = (...s: Sorte[]) => avec(...s) as Resultat;
describe('assembler', () => {
  it('deux choses donnent ce que leurs propriétés permettent', () => {
    expect(fait('pierre').donne).toEqual({ eclat: 2, taillant: 1 });
    expect(fait('bois', 'eclat').donne).toEqual({ baton: 1 }); expect(fait('vert', 'taillant').donne).toEqual({ baton: 1 });
    expect(fait('fibre').donne).toEqual({ corde: 1 }); expect(fait('bois').feu).toBe(true);
    expect(fait('eclat', 'corde').outil).toBe('couteau'); expect(fait('vert', 'corde').outil).toBe('arc');
    expect(fait('baton', 'eclat', 'corde').outil).toBe('lance'); expect(fait('corde', 'taillant', 'baton').outil).toBe('hache'); expect(fait('baton', 'eclat', 'fibre').outil).toBe('fleche');
  });
  it('une pierre au bout d’un manche : une pioche, qui ouvre le sol mieux que tout', () => {
    const r = fait('pierre', 'baton', 'corde'); expect(r.outil).toBe('pioche'); expect(avec('pierre', 'baton', 'fibre')).toMatch(/solide/); expect(coup(outil('pioche', 0.9))).toBe('creuser'); expect(coup(HACHE)).toBe('abattre');
    expect(mord(PIOCHE)).toBeGreaterThan(2 * mord(HACHE)); expect(mord(HACHE)).toBeGreaterThan(mord(COUTEAU)); expect(mord(COUTEAU)).toBeGreaterThan(mord(null)); expect(mord(PIOCHE)).toBeLessThanOrEqual(1);
    expect(user(PIOCHE, 'pierre', 60)).toBeGreaterThan(4 * user(PIOCHE, 'terre', 60));
  });
  it('dit ce qui manque', () => {
    expect(avec('baton', 'eclat')).toMatch(/lien/); expect(avec('baton', 'taillant', 'fibre')).toMatch(/corde/); expect(avec('bois', 'corde')).toMatch(/verte/);
  });
  it('ne fait rien de ce qui ne va pas ensemble', () => {
    expect(avec('fruit')).toBeNull(); expect(avec('fruit', 'pierre')).toBeNull(); expect(avec('pierre', 'bois')).toBeNull(); expect(avec('fruit', 'eclat', 'corde')).toBeNull();
    expect(assembler(['pierre'], () => 1)).toBeNull(); expect(assembler([], () => 5)).toBeNull();
  });
  it('ne crée jamais de matière : ce qui sort ne pèse pas plus que ce qui entre', async () => {
    const { MATIERES } = await import('../src/marcheur/sac');
    const kg = (o: Partial<Record<Sorte, number>>) => Object.entries(o).reduce((s, [k, n]) => s + MATIERES[k as Sorte].masse * n!, 0);
    for (const a of SORTES) for (const b of SORTES) for (const c of SORTES) { const r = avec(a, b, c); if (r && typeof r === 'object') { expect(kg(r.donne)).toBeLessThanOrEqual(kg(r.prend) + 1e-9); if (r.outil && r.outil !== 'fleche') expect(outil(r.outil, 1).masse).toBeLessThanOrEqual(kg(r.prend) + 0.3); } }
  });
});
describe('les outils', () => {
  it('une pierre dure coupe mieux et dure plus ; une pierre tendre s’émiette', () => {
    const [d, t] = [outil('hache', 1), outil('hache', 0.2)];
    expect(d.tranchant).toBeGreaterThan(t.tranchant); expect(d.tient!).toBeGreaterThan(2 * t.tient!); expect(tailles(0.2)).toEqual({ eclat: 1 });
  });
  it('la hache s’abat, le couteau poignarde, la lance pique : leurs propriétés le disent', () => {
    expect(coup(outil('hache', 0.8))).toBe('abattre'); expect(coup(outil('couteau', 0.8))).toBe('poignarder'); expect(coup(outil('lance', 0.8))).toBe('piquer');
  });
  it('s’use vite sur la pierre, peu dans la chair ; l’arc ne s’use pas', () => {
    expect(user(HACHE, 'pierre', 60)).toBeGreaterThan(4 * user(HACHE, 'bois', 60)); expect(user(HACHE, 'corps', 60)).toBeLessThan(user(HACHE, 'bois', 60)); expect(user(outil('arc', 1), 'pierre', 60)).toBe(0);
  });
  it('un gros arbre demande plus de coups, et donne plus de bois', () => {
    expect(coupsPour(0.25, HACHE)).toBeGreaterThan(2 * coupsPour(0.08, HACHE)); expect(debiter(0.25, 11).buche).toBeGreaterThan(debiter(0.05, 4).buche);
    // Une bonne hache suffit à plusieurs arbres.
    expect(1 / user(outil('hache', 0.8), 'bois', 60)).toBeGreaterThan(3 * coupsPour(0.2, HACHE));
  });
});
describe('le sac', () => {
  it('échange tout ou rien, et retient la dureté des pierres', () => {
    const s = Sac.pour(70); s.mettre('pierre', 1, 0.2); s.mettre('pierre', 1, 1); expect(s.dur('pierre')).toBeCloseTo(0.6);
    expect(s.changer({ pierre: 3 }, { eclat: 2 })).toBeNull(); expect(s.nombre('pierre')).toBe(2);
    expect(s.changer({ pierre: 2 }, { eclat: 2 }, 0.6)).toEqual([]); expect(s.nombre('eclat')).toBe(2); expect(s.dur('eclat')).toBeCloseTo(0.6);
  });
  it('un objet rangé pèse', () => { const s = Sac.pour(70); expect(s.ranger(HACHE)).toBe(true); expect(s.masse).toBeCloseTo(1.1); });
});
