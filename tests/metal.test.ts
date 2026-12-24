import { describe, expect, it } from 'vitest';
import { choix, coupsPour, user } from '../src/marcheur/fabrique';
import { ficheObjet } from '../src/marcheur/fiches';
import { METAUX, modeler, outilMetal, type Forgeable } from '../src/marcheur/metal';
import { entame, HACHE, PIOCHE, type Metal } from '../src/marcheur/objets';
import { MATIERES, type Sorte } from '../src/marcheur/sac';

const plein = () => 5, noms = (l: Sorte[], ou = {}, n: (s: Sorte) => number = plein) => { const r = choix(l, n, { etabli: false, fend: false, ...ou }); return Array.isArray(r) ? r.map((x) => x.nom) : r; };
describe('modeler et battre', () => {
  it('l’argile prend plusieurs formes ; la main choisit', () => { expect(noms(['argile'])).toEqual(['une brique crue', 'un pot cru']); });
  it('des pierres et de l’argile font un four ; des briques et un soufflet, une forge', () => {
    expect(noms(['pierre', 'argile'])).toEqual(['un four']); expect(noms(['brique', 'soufflet'])).toEqual(['une forge']);
    expect(noms(['peau', 'planche', 'corde'], { etabli: true })).toEqual(['un soufflet']); expect(noms(['peau', 'planche', 'corde'])).toMatch(/établi/);
  });
  it('sans forge rouge, le métal ne se bat pas', () => {
    expect(noms(['fer', 'baton'])).toMatch(/forge/); expect(noms(['fer', 'baton'], { forge: 700 })).toMatch(/froide/); expect(noms(['cuivre', 'baton'], { forge: 700 })).toHaveLength(3);
    expect(noms(['loupe'], { forge: 900 })).toMatch(/froide/); expect(noms(['loupe'], { forge: 1100 })).toEqual(['un lingot de fer']);
  });
  it('un seul lingot ne fait qu’une petite tête', () => { expect(noms(['fer', 'baton'], { forge: 1100 }, (s) => (s === 'fer' ? 1 : 5))).toEqual(['une lance de fer']); });
  it('rien ne pèse plus que ce dont c’est fait', () => {
    for (const m of Object.keys(METAUX) as Metal[]) for (const de of [[m, 'baton'], [m, 'corde']] as Sorte[][]) for (const r of modeler(de, plein, { etabli: true, fend: true, forge: 1200 }) as { nom: string; prend: Partial<Record<Sorte, number>>; outil: Forgeable }[]) {
      const avant = Object.entries(r.prend).reduce((t, [s, n]) => t + MATIERES[s as Sorte].masse * n!, 0); expect(outilMetal(r.outil, m).masse, r.nom).toBeLessThanOrEqual(avant + 1e-9);
    }
  });
});
describe('un outil de métal', () => {
  it('le fer entre dans la roche, la pierre s’y brise', () => {
    const fer = outilMetal('pioche', 'fer'), bronze = outilMetal('pioche', 'bronze'); expect(entame(fer, 0.8)).toBeGreaterThan(6 * entame(PIOCHE, 0.8)); expect(entame(bronze, 0.8)).toBeGreaterThan(entame(PIOCHE, 0.8)); expect(entame(PIOCHE, 0.1)).toBe(1);
  });
  it('il dure plus longtemps, et coupe au moins aussi bien', () => {
    const l = (['cuivre', 'bronze', 'fer'] as const).map((m) => outilMetal('hache', m)); expect(user(l[2], 'pierre', 60)).toBeLessThan(user(l[1], 'pierre', 60)); expect(user(l[1], 'pierre', 60)).toBeLessThan(user(l[0], 'pierre', 60)); expect(user(l[0], 'pierre', 60)).toBeLessThan(user(HACHE, 'pierre', 60));
    expect(coupsPour(0.12, l[2])).toBeLessThanOrEqual(coupsPour(0.12, HACHE));
  });
  it('sa fiche se lit', () => { const f = ficheObjet(outilMetal('hache', 'fer'), 0); expect(f.titre).toBe('Hache de fer'); expect(f.texte).toMatch(/roche/); for (const j of f.jauges) expect(j.v).toBeLessThanOrEqual(1); });
});
