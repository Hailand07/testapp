import { describe, expect, it } from 'vitest';
import { assembler } from '../src/marcheur/fabrique';
import { Vivant } from '../src/marcheur/humain';
import { FLECHE, PIERRE } from '../src/marcheur/objets';
import { MATIERES } from '../src/marcheur/sac';
import { Animal, GAZELLE } from '../src/univers/animal';
import { loisPlaies, saigner } from '../src/univers/blessures';
import { Morceau } from '../src/univers/cuisson';
import { depecer, toucher, zoneDe } from '../src/univers/gibier';
import { Homme } from '../src/univers/homme';
import { Lion, LIONNE } from '../src/univers/lion';
import { HUMAIN, Marche } from '../src/univers/marche';
import { Univers } from '../src/univers/univers';

const u = new Univers(), l = loisPlaies(u), ici = { latitude: 0.12, longitude: 0.38 };
const T = 0.66;
/** Ce que porte une flèche partie d'un arc bien tendu, à vingt-six mètres par seconde (J). */
const TRAIT = 0.5 * FLECHE.masse * 26 ** 2;
/** Combien de secondes une blessure laisse à vivre, au plus `max`. */
const survie = (a: Animal, max: number): number => { for (let t = 0; t < max; t++) { saigner(a, a.espece.corps.masse, 1, l); if (a.sang < 1 - l.fatal) return t; } return Infinity; };

describe('toucher une bête', () => {
  it('chaque hauteur du corps est un endroit, et l’on passe entre les pattes', () => {
    const a = new Animal(GAZELLE, ici), t = a.espece.corps.taille;
    expect(t).toBeCloseTo(T, 0);
    expect(zoneDe(a, 0.3 * t, 0.74 * t, 0)).toBe('poitrine');
    expect(zoneDe(a, -0.4 * t, 0.74 * t, 0)).toBe('croupe');
    expect(zoneDe(a, 0, 0.74 * t, 0)).toBe('flanc');
    expect(zoneDe(a, 0.84 * t, 1.16 * t, 0)).toBe('tete');
    expect(zoneDe(a, 0, 0.12 * t, 0)).toBeNull();
    expect(zoneDe(a, 0, 1.6 * t, 0)).toBeNull();
  });
  it('une flèche derrière l’épaule la couche en moins de quelques minutes, dans la croupe elle laisse fuir longtemps', () => {
    const [a, b] = [new Animal(GAZELLE, ici), new Animal(GAZELLE, ici)];
    const x = toucher(a, 'poitrine', FLECHE, TRAIT, 0, l), y = toucher(b, 'croupe', FLECHE, TRAIT, 0, l);
    expect(x.profond).toBeGreaterThan(0.05); expect(x.mort).toBe(false);
    const [s1, s2] = [survie(a, 20000), survie(b, 20000)];
    expect(s1).toBeGreaterThan(20); expect(s1).toBeLessThan(900);
    expect(s2).toBeGreaterThan(3 * s1);
    expect(y.profond).toBeCloseTo(x.profond, 5);
  });
  it('sans élan, elle n’entre presque pas ; un caillou meurtrit sans ouvrir', () => {
    const a = new Animal(GAZELLE, ici);
    expect(toucher(a, 'flanc', FLECHE, 0.5, 0, l).profond).toBeLessThan(0.02);
    expect(toucher(a, 'flanc', PIERRE, 40, 0, l).profond).toBe(0);
    expect(a.plaies.at(-1)!.coule).toBe(0); expect(a.mort).toBeNull();
  });
  it('une pierre à la tête tue une gazelle, pas un lion', () => {
    const [a, b] = [new Animal(GAZELLE, ici), new Lion(LIONNE, ici)];
    expect(toucher(a, 'tete', PIERRE, 90, 0, l).mort).toBe(true); expect(a.mort).toBe('choc');
    expect(toucher(b, 'tete', PIERRE, 90, 0, l).mort).toBe(false);
  });
  it('un lion lâche ce qu’il tient quand la lame entre', () => {
    const b = new Lion(LIONNE, ici), a = new Animal(GAZELLE, ici);
    b.tient = a; a.tenue = b;
    toucher(b, 'flanc', FLECHE, 30, 0, l);
    expect(b.tient).toBeNull(); expect(a.tenue).toBeNull();
  });
});

describe('dépecer et cuire', () => {
  it('la viande prise manque au corps, la peau ne vient qu’une fois, et il finit', () => {
    const a = new Animal(GAZELLE, ici); a.mourir('sang');
    const tout = a.viande, v = [depecer(a), depecer(a)];
    expect(v[0]).toEqual({ viande: 3, peau: true }); expect(v[1]).toEqual({ viande: 3, peau: false });
    expect(a.viande).toBeCloseTo(tout - 3, 6);
    let n = 6; for (let i = 0; i < 99; i++) n += depecer(a).viande;
    expect(n * 0.5).toBeLessThanOrEqual(tout); expect(a.viande).toBeLessThan(0.5);
  });
  it('un morceau au feu cuit en moins d’une heure ; oublié, il noircit ; loin du feu, il reste cru', () => {
    const [m, loin] = [new Morceau(0.5), new Morceau(0.5)];
    let t = 0; while (m.etat === 'cru' && t < 7200) { m.avancer(10, 5000, 20); t += 10; }
    expect(t).toBeGreaterThan(240); expect(t).toBeLessThan(3600);
    expect(m.T).toBeLessThanOrEqual(100);
    let k = 0; while (m.etat !== 'noir' && k < 20000) { m.avancer(10, 5000, 20); k += 10; }
    expect(k).toBeGreaterThan(300); expect(k).toBeLessThan(20000);
    loin.avancer(7200, 20, 20); expect(loin.etat).toBe('cru');
  });
  it('cuite, elle nourrit plus que crue ; une peau coupée en lanières devient un lien', () => {
    expect(MATIERES.cuite.mange!.energie).toBeGreaterThan(1.4 * MATIERES.viande.mange!.energie);
    expect(assembler(['eclat', 'peau'], () => 1)).toMatchObject({ prend: { peau: 1 }, donne: { corde: 3 } });
  });
});

describe('l’humain est une proie', () => {
  const vivant = () => new Vivant(65, 0.01);
  it('les griffes entrent dans sa vie à lui ; mort ou redevenu Marcheur, il n’est plus rien pour elles', () => {
    const h = new Homme(new Marche(ici, HUMAIN)), v = vivant();
    expect(h.suivre(v, false)).toBe(true);
    expect(h.blesser('croupe', 150, 0.05, l)).toBeGreaterThan(0.02);
    expect(v.plaies.length).toBe(1); expect(h.plaies.length).toBe(0);
    h.tenue = new Lion(LIONNE, ici); expect(h.suivre(null, false)).toBe(false); expect(h.tenue).toBeNull();
  });
  it('un lien serré arrête le sang', () => {
    const v = vivant(); v.plaies.push({ ou: 'flanc', profond: 0.05, coule: 0.002 });
    const c = v.coule; v.panser(); expect(v.coule).toBeLessThan(0.1 * c);
  });
});
