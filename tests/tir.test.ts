import { describe, expect, it } from 'vitest';
import { coup, visee, type Objet } from '../src/marcheur/objets';
import { ARMES, armeAFeu, balle, CHARGE, fatigue, gerbe, NOMS_ARMES, recul, vitesse } from '../src/marcheur/tir';
import { Tirs, type Champ } from '../src/marcheur/tirs';
import { assembler, choix } from '../src/marcheur/fabrique';
import type { Sorte } from '../src/marcheur/sac';
import { atteinte, auSol, boule, couche, effroi, portee, recu, SENT, son } from '../src/univers/explosion';

describe('les armes à feu', () => {
  it('le geste vient des propriétés, pas du nom', () => {
    const truc: Objet = { ...armeAFeu('fusil', 'acier'), nom: 'un truc' };
    expect(coup(truc)).toBe('feu'); expect(visee(truc)).toBeNull(); expect(coup({ ...truc, tir: undefined })).not.toBe('feu');
    // Une charge est ramassée et sans pointe : elle se lance.
    expect(coup(CHARGE)).toBe('lancer');
  });
  it('toute l’énergie devient mouvement, et l’élan se conserve', () => {
    for (const n of NOMS_ARMES) {
      const o = armeAFeu(n, 'acier'), t = o.tir!, v = vitesse(t);
      expect(0.5 * t.masse * v * v).toBeCloseTo(t.energie, 6);
      expect(recul(o, 70) * (70 + o.masse)).toBeCloseTo(t.masse * v, 9);
      expect(balle(t).masse * t.plombs).toBeCloseTo(t.masse, 12);
    }
  });
  it('la gerbe reste dans son cône, et le même coup rend la même', () => {
    const t = armeAFeu('tromblon', 'fer').tir!, g = gerbe(t, 0.2, 1, 4), axe = [Math.cos(1) * Math.cos(0.2), Math.sin(0.2), -Math.sin(1) * Math.cos(0.2)];
    expect(g).toHaveLength(t.plombs); expect(g).toEqual(gerbe(t, 0.2, 1, 4)); expect(g).not.toEqual(gerbe(t, 0.2, 1, 5));
    for (const d of g) { expect(Math.hypot(...d)).toBeCloseTo(1, 9); expect(Math.acos(d[0] * axe[0] + d[1] * axe[1] + d[2] * axe[2])).toBeLessThan(t.ecart * 1.02); }
  });
  it('un métal trop faible se fend bien avant un métal fort', () => {
    const vie = (m: 'bronze' | 'fer' | 'acier') => 1 / fatigue(armeAFeu('fusil', m).tir!);
    expect(vie('bronze')).toBeLessThan(30); expect(vie('acier')).toBeGreaterThan(1000); expect(vie('fer')).toBeGreaterThan(vie('bronze') * 5);
    // Une petite énergie ne fatigue pas ce que la grande fend.
    expect(fatigue(armeAFeu('pistolet', 'bronze').tir!)).toBeLessThan(1e-4); expect(ARMES.fusil.tir.energie).toBeGreaterThan(ARMES.pistolet.tir.energie);
  });
});
describe('une explosion', () => {
  const E = 4e6;
  it('s’étale : la même énergie traverse chaque boule, deux fois plus loin quatre fois moins', () => {
    for (const d of [4, 9, 20]) expect(recu(E, d) * 4 * Math.PI * d * d).toBeCloseTo(E, 3);
    expect(recu(E, 5) / recu(E, 10)).toBeCloseTo(4, 9); expect(recu(E, portee(E))).toBeCloseTo(SENT, 6); expect(boule(8 * E)).toBeCloseTo(2 * boule(E), 9);
  });
  it('sans air, rien ne la porte ; derrière un mur, presque rien n’arrive', () => {
    expect(recu(E, 8, 0)).toBe(0); expect(recu(E, 1, 0)).toBeGreaterThan(0); expect(recu(E, 8, 101325, 0.9)).toBeCloseTo(0.1 * recu(E, 8), 9);
  });
  it('un corps : mort dans le feu, blessé près, indemne loin', () => {
    const a = (d: number) => atteinte(E, recu(E, d), d, 70);
    expect(a(1).mort).toBe(true); expect(a(1).brulure).toBeGreaterThan(0.2); expect(a(6).mort).toBe(false); expect(a(6).plaies.length).toBeGreaterThan(0); expect(a(6).brulure).toBe(0); expect(a(30)).toEqual({ plaies: [], brulure: 0, elan: 0, mort: false });
    expect(a(3).elan).toBeGreaterThan(a(6).elan); expect(atteinte(E, recu(E, 4), 4, 25).elan).toBeGreaterThan(atteinte(E, recu(E, 4), 4, 190).elan);
  });
  it('plus haute, elle creuse moins ; un gros tronc tient là où un jeune arbre tombe', () => {
    expect(auSol(E, 0)).toBe(0.25 * E); expect(auSol(E, 2)).toBeLessThan(0.2 * auSol(E, 0)); expect(couche(recu(E, 6), 0.05)).toBe(true); expect(couche(recu(E, 6), 0.5)).toBe(false);
  });
  it('la peur s’éteint avec la distance ; le son met du temps', () => {
    expect(effroi(2800, 20)).toBeCloseTo(1.2, 9); expect(effroi(2800, 400)).toBeLessThan(0.4); expect(effroi(E, 400)).toBeGreaterThan(effroi(2800, 400)); expect(effroi(E, 50, 0)).toBe(0); expect(son(288)).toBeCloseTo(340, 0);
  });
});

describe('les balles en vol', () => {
  const plomb = balle(armeAFeu('fusil', 'acier').tir!), v = vitesse(armeAFeu('fusil', 'acier').tir!);
  const champ = (o: Partial<Champ> = {}): Champ => ({ g: 9.81, eau: () => null, touche: (_x, y) => (y < 0 ? 'terre' : null), impact: () => undefined, ...o });
  it('une balle ne traverse pas une planche de dix centimètres, même quand une image dure longtemps', () => {
    for (const dt of [1 / 120, 1 / 30, 1 / 10]) { const t = new Tirs(), ou: number[] = []; t.partir(plomb, [0, 1.5, 0], [v, 0, 0]); for (let i = 0; i < 40; i++) t.avancer(dt, champ({ touche: (x) => (x > 40 && x < 40.1 ? 'bois' : null), impact: (x) => ou.push(x) })); expect(ou).toHaveLength(1); expect(ou[0]).toBeGreaterThan(40); expect(ou[0]).toBeLessThan(40.1); expect(t.la).toHaveLength(0); }
  });
  it('elle tombe comme tout ce qui tombe : ½ g t², et perd de l’énergie dans l’air', () => {
    const t = new Tirs(); let H = 0, E = 0; t.partir(plomb, [0, 1.5, 0], [v, 0, 0]);
    for (let i = 0; i < 90; i++) t.avancer(1 / 60, champ({ touche: (x) => (x > 100 ? 'bois' : null), impact: (_x, y, _z, _m, e) => { H = 1.5 - y; E = e; } }));
    const vide = 0.5 * 9.81 * (100 / v) ** 2; expect(H).toBeGreaterThan(0.95 * vide); expect(H).toBeLessThan(1.6 * vide); expect(E).toBeLessThan(0.5 * plomb.masse * v * v); expect(E).toBeGreaterThan(0.4 * plomb.masse * v * v * 0.5);
  });
});
describe('la pierre d’orage', () => {
  const a = (n: Partial<Record<Sorte, number>>) => (s: Sorte) => n[s] ?? 0, forge = { etabli: false, fend: true, forge: 1150 };
  it('donne des balles avec un métal, une charge avec une corde, et rien sans elle', () => {
    expect(assembler(['orage', 'fer'], a({ orage: 1, fer: 1 }))).toMatchObject({ donne: { balle: 24 }, prend: { orage: 1, fer: 1 } });
    expect(assembler(['orage', 'corde'], a({ orage: 3, corde: 1 }))).toMatchObject({ outil: 'charge', prend: { orage: 3 } }); expect(assembler(['orage', 'corde'], a({ orage: 2, corde: 1 }))).toMatch(/trois/);
  });
  it('une arme demande une forge chaude', () => {
    const n = a({ orage: 1, fer: 9, planche: 1 }), l = choix(['orage', 'fer', 'planche'], n, forge); expect(Array.isArray(l) && l.map((r) => r.outil).sort()).toEqual([...NOMS_ARMES].sort());
    expect(Array.isArray(choix(['orage', 'fer', 'planche'], n))).toBe(false); expect(Array.isArray(choix(['orage', 'fer', 'planche'], n, { ...forge, forge: 300 }))).toBe(false);
  });
});
