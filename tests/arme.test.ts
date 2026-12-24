import { describe, expect, it } from 'vitest';
import { aire, besoin, centre, juger, jugerArc, largeur, MODELES, nommer, normaliser, objet, simple, tourne, type Arme, type P2 } from '../src/marcheur/arme';
import { coupsPour } from '../src/marcheur/fabrique';
import { coup, HACHE } from '../src/marcheur/objets';

const carre: P2[] = [[0, 0], [2, 0], [2, 1], [0, 1]], [epee, couteau, hache, lance, masse] = MODELES.slice(0, 5).map((f) => f() as Arme), avec = (d: Arme, q: Partial<Arme>) => juger({ ...d, ...q });
describe('le contour', () => {
  it('son aire, son centre, ce qui résiste à tourner : ceux d’un rectangle', () => { expect(aire(carre)).toBeCloseTo(2, 9); expect(centre(carre)).toEqual([1, 0.5]); expect(tourne(carre, [1, 0.5])).toBeCloseTo((2 * (4 + 1)) / 12, 9); expect(tourne(carre, [0, 0])).toBeCloseTo((2 * 5) / 3, 9); expect(largeur(carre, 0, 0.5)).toBeCloseTo(1, 9); });
  it('un contour qui se recoupe est refusé', () => { expect(simple(carre)).toBe(true); expect(simple([[0, 0], [1, 1], [1, 0], [0, 1]])).toBe(false); expect(normaliser({ ...epee, forme: [[0, 0], [0.1, 0.1], [0.1, 0], [0, 0.1]] })).toBeNull(); });
});
describe('ce que vaut une arme vient de sa forme', () => {
  it('chaque exemple tient, et porte le nom de ce qu’il est', () => { for (const f of MODELES) { const d = f(); if (d.sorte === 'arc') expect(jugerArc(d).tient).toBe(true); else { const b = juger(d); expect(b.tient, d.nom + b.dit).toBe(true); expect(nommer(d)).toBe(d.nom); expect(b.fer).toBeLessThanOrEqual(0.5 * besoin(d).lingots); } } });
  it('le geste suit la forme, jamais le nom', () => { expect([epee, couteau, hache, lance, masse].map((d) => coup(objet({ ...d, nom: 'la chose' })))).toEqual(['abattre', 'poignarder', 'abattre', 'piquer', 'abattre']); });
  it('sans fil, une épée ne coupe plus', () => { const b = avec(epee, { fil: epee.fil.map(() => false) }); expect(b.tranchant).toBe(0); expect(juger(epee).tranchant).toBeGreaterThan(0.8); });
  it('une épée pèse un kilo et s’équilibre devant sa garde ; une masse d’armes n’entre pas, une lance entre loin', () => { const b = juger(epee); expect(b.masse).toBeGreaterThan(0.8); expect(b.masse).toBeLessThan(1.5); expect(b.equilibre - epee.manche).toBeGreaterThan(0.05); expect(juger(masse).entre).toBe(0); expect(juger(lance).entre).toBeGreaterThan(juger(hache).entre); });
  it('plus le poids est loin des mains, plus le coup porte ; mais les bras ne donnent pas plus que ce qu’ils ont', () => { expect(avec(hache, { manche: 0.9 }).energie).toBeGreaterThan(juger(hache).energie); expect(avec(hache, { manche: 0.4 }).energie).toBeLessThan(juger(hache).energie); expect(avec(hache, { e: 0.03, manche: 1.5 }).energie).toBeLessThan(105); });
  it('deux fois plus épaisse, une lame résiste quatre fois mieux', () => { expect(avec(couteau, { e: 0.008 }).marge / avec(couteau, { e: 0.004 }).marge).toBeCloseTo(4, 5); });
  it('trop mince, le fer se tord et le bronze se brise ; l’acier trempé tient', () => { const f = avec(epee, { m: 'fer', trempe: false, e: 0.003 }), z = avec(epee, { m: 'bronze', trempe: false, e: 0.0025 }); expect(f.tient).toBe(false); expect(f.dit).toMatch(/tordrait/); expect(z.dit).toMatch(/briserait/); expect(avec(epee, { e: 0.003 }).tient).toBe(true); });
  it('tremper ne change rien au fer sans charbon', () => { expect(avec(epee, { m: 'fer', trempe: true }).marge).toBe(avec(epee, { m: 'fer', trempe: false }).marge); });
  it('un manche trop mince casse', () => { expect(avec(hache, { r: 0.009 }).cede).toBe('manche'); });
  it('une hache abat un arbre, une épée s’y épuise', () => { expect(coupsPour(0.15, objet(hache))).toBeLessThan(coupsPour(0.15, objet(epee))); expect(coupsPour(0.15, objet(hache))).toBeLessThan(1.6 * coupsPour(0.15, HACHE)); });
  it('un fer qui ne touche pas le manche ne sert à rien', () => { expect(avec(couteau, { forme: couteau.forme.map(([x, y]): P2 => [x + 0.3, y]) }).tient).toBe(false); });
});
describe('l’arc est une poutre', () => {
  const arc = { sorte: 'arc', nom: 'l’arc', long: 1.7, large: 0.03, e: 0.018 } as const;
  it('deux fois plus épais, huit fois plus dur', () => { expect(jugerArc({ ...arc, e: 0.018 }).force / jugerArc({ ...arc, e: 0.009 }).force).toBeCloseTo(8, 5); });
  it('trop court pour son épaisseur, il casse ; trop dur, on ne l’ouvre pas', () => { expect(jugerArc({ ...arc, long: 0.9, e: 0.01 }).tient).toBe(false); const d = jugerArc({ ...arc, long: 1.9, large: 0.04, e: 0.024 }); expect(d.recule).toBeLessThan(0.7); expect(d.tient).toBe(true); });
  it('une flèche part entre trente et soixante mètres par seconde', () => { const v = jugerArc(arc).vitesse; expect(v).toBeGreaterThan(30); expect(v).toBeLessThan(60); });
});
describe('ce qui vient d’ailleurs est vérifié', () => {
  it('garde ce qui est bon, borne ou refuse le reste', () => {
    expect(normaliser(JSON.parse(JSON.stringify(epee)))).toEqual(epee); for (const x of [null, 3, {}, { sorte: 'fer' }, { ...epee, m: 'constructor' }, { ...epee, forme: Array(99).fill([0, 0]) }, { ...epee, e: 'x' }, { sorte: 'arc', long: NaN }]) expect(normaliser(x)).toBeNull();
    expect((normaliser({ ...epee, e: 9 }) as Arme).e).toBe(0.03); expect(normaliser({ ...epee, nom: '<img src=x>' })!.nom).toBe('l’arme');
  });
  it('dessiné dans l’autre sens, c’est la même arme', () => { const n = epee.forme.length, r = { ...epee, forme: [...epee.forme].reverse(), fil: epee.fil.map((_, i) => epee.fil[(2 * n - 2 - i) % n]) }; expect(juger(normaliser(r) as Arme).tranchant).toBeCloseTo(juger(epee).tranchant, 9); });
});
