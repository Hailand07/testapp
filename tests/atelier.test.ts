import { describe, expect, it } from 'vitest';
import { Chantier, PLANS } from '../src/marcheur/atelier';
import { affuter, assembler, idees, outil, user, type Resultat } from '../src/marcheur/fabrique';
import { fiche, ficheObjet } from '../src/marcheur/fiches';
import { depart, FLECHE } from '../src/marcheur/objets';
import { MATIERES, Sac, SORTES, type Sorte } from '../src/marcheur/sac';

const ICI = { etabli: true, fend: true }, LOIN = { etabli: false, fend: true };
const avec = (ou: typeof ICI, ...s: Sorte[]) => assembler(s, () => 9, ou), fait = (...s: Sorte[]) => avec(ICI, ...s) as Resultat;
describe('bâtir', () => {
  it('trois matières ouvrent le chantier d’un établi ; des fibres ne le tiendraient pas', () => {
    expect(fait('buche', 'baton', 'corde').batisse).toBe('etabli'); expect(avec(LOIN, 'buche', 'baton', 'corde')).toMatchObject({ batisse: 'etabli' });
    expect(avec(LOIN, 'buche', 'baton', 'fibre')).toMatch(/corde/); expect(fait('planche', 'corde').batisse).toBe('coffre');
  });
  it('les pièces passent du sac au chantier, en plusieurs voyages, sans rien perdre', () => {
    const c = new Chantier('etabli'), sac = Sac.pour(70); sac.mettre('baton', 2); sac.mettre('buche', 1);
    const kg = () => sac.masse + [...c.mis].reduce((s, [q, n]) => s + n * MATIERES[q].masse, 0), avant = kg();
    while (c.poser(sac)); expect(sac.vide).toBe(true); expect(kg()).toBeCloseTo(avant); expect(c.fini).toBe(false); expect(c.manque).toEqual([['baton', 2], ['corde', 2], ['buche', 2]]);
    sac.mettre('baton', 5); sac.mettre('corde', 2); sac.mettre('buche', 2); while (c.poser(sac)); expect(c.fini).toBe(true); expect(sac.nombre('baton')).toBe(3); expect(c.poser(sac)).toBeNull();
  });
  it('aucun plan ne demande plus que ce qu’un corps porte en trois voyages', () => { for (const p of Object.values(PLANS)) { const v = p.besoin.reduce((s, [q, n]) => s + n * MATIERES[q].volume, 0); expect(v).toBeLessThan(3 * Sac.pour(45).volume); } });
});
describe('ce que l’établi permet', () => {
  it('fendre et polir ne se font que là, et la raison est dite ailleurs', () => {
    expect(fait('buche', 'taillant').donne).toEqual({ planche: 2 }); expect(avec(LOIN, 'buche', 'taillant')).toMatch(/établi/);
    expect(fait('taillant', 'pierre').donne).toEqual({ polie: 1 }); expect(avec(LOIN, 'taillant', 'pierre')).toMatch(/établi/);
    expect(avec(ICI, 'buche', 'eclat')).toMatch(/lourde/); expect(fait('buche').donne).toEqual({ planche: 2 }); expect(avec({ etabli: true, fend: false }, 'buche')).toMatch(/lame/);
  });
  it('ne crée jamais de matière', () => {
    const kg = (o: Partial<Record<Sorte, number>>) => Object.entries(o).reduce((s, [k, n]) => s + MATIERES[k as Sorte].masse * n!, 0);
    for (const a of SORTES) for (const b of SORTES) for (const c of SORTES) { const r = avec(ICI, a, b, c); if (r && typeof r === 'object') expect(kg(r.donne)).toBeLessThanOrEqual(kg(r.prend) + 1e-9); }
  });
  it('un manche calé tient plus longtemps, une pierre polie encore plus ; l’arc pousse plus fort', () => {
    const u = (o: ReturnType<typeof outil>) => user(o, 'bois', 60), n = outil('hache', 0.7), c = outil('hache', 0.7, { cale: true }), p = outil('hache', 0.7, { cale: true, polie: true });
    expect(u(c)).toBeLessThan(u(n)); expect(u(p)).toBeLessThan(u(c)); expect(p.tranchant).toBeGreaterThan(c.tranchant);
    expect(depart(outil('arc', 1, { cale: true }), FLECHE, 1)).toBeGreaterThan(depart(outil('arc', 1), FLECHE, 1));
  });
  it('affûter rend le fil, mais la lame s’en va peu à peu', () => {
    let o = outil('couteau', 0.8), total = 0; const neuf = o.tient!;
    for (let i = 0; i < 30; i++) { total += o.tient! * 0.7; o = affuter(o, 1).o; } expect(o.tient!).toBeLessThan(neuf * 0.02); expect(total).toBeLessThan(neuf * 8);
  });
});
describe('proposer', () => {
  it('ne propose que ce qui est vraiment possible avec ce sac', () => {
    const s = Sac.pour(70); s.mettre('pierre', 2); s.mettre('fibre', 1); s.mettre('bois', 1);
    const l = idees([...s.contenu.keys()], (x) => s.nombre(x), LOIN); expect(l.map((x) => x.r.nom)).toEqual(['tailler la pierre']);
    s.mettre('eclat', 1); expect(idees([...s.contenu.keys()], (x) => s.nombre(x), LOIN, 'bois').map((x) => x.r.nom)).toEqual(['tailler un bâton']);
  });
  it('des bâtons, une corde et des fibres font un lit ; il tient dans un sac, en un ou deux voyages', () => {
    expect(assembler(['baton', 'corde', 'fibre'], () => 9, LOIN)).toMatchObject({ batisse: 'lit' });
    const s = Sac.pour(70), c = new Chantier('lit'); expect(PLANS.lit.haut).toBeLessThan(0.45); expect(PLANS.lit.long).toBeGreaterThan(1.8);
    for (let voyage = 0; voyage < 2; voyage++) { for (const [m, n] of c.manque) s.mettre(m, n); while (c.poser(s)); }
    expect(c.fini).toBe(true);
  });
  it('chaque matière a sa fiche, tirée de ses propriétés', () => {
    for (const s of SORTES) { const f = fiche(s); expect(f.texte.length).toBeGreaterThan(15); expect(f.jauges.length).toBeGreaterThan(0); for (const j of f.jauges) { expect(j.v).toBeGreaterThanOrEqual(0); expect(j.v).toBeLessThanOrEqual(1); } }
    const o = ficheObjet(outil('hache', 0.8), 0.25); expect(o.jauges.find((j) => j.nom === 'État')!.v).toBeCloseTo(0.75);
  });
});
