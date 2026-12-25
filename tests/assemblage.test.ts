import { describe, expect, it } from 'vitest';
import { DEVANT, EFFETS, Montage, SOCLE, SUR } from '../src/marcheur/assemblage';
import type { Metal } from '../src/marcheur/objets';
import { assembler, DESSINES, PILES, type NomDessin } from '../src/style/arsenal';
import { ENVELOPPE, mouvement, rechargement } from '../src/style/mecanisme';

const noms = (n: NomDessin) => assembler(n).pieces.map((p) => p.nom), monter = (n: NomDessin, m: Metal = 'acier') => new Montage(n, noms(n), m);
const ou = (m: Montage, nom: string) => m.noms.indexOf(nom);
describe('l’atelier des armes', () => {
  for (const n of DESSINES) {
    it(`${n} : tout se démonte dans un ordre possible, et se remonte à l’envers`, () => {
      const m = monter(n), o = m.ordre(); expect(o.length).toBe(m.noms.length - 1);
      for (const i of o) expect(m.oter(i), m.noms[i]).toBe(true); expect(m.posee.filter(Boolean).length).toBe(1);
      for (const i of [...o].reverse()) expect(m.remettre(i), m.noms[i]).toBe(true); expect(m.verdict().tire).toBe(true); expect(m.recharger()).toBe(true); expect(m.tirer().part).toBe(true);
    });
    it(`${n} : ses règles ne parlent que de ses pièces, et chacune sert à quelque chose`, () => {
      const L = noms(n); for (const R of [DEVANT[n], SUR[n]]) for (const [a, b] of Object.entries(R)) for (const x of [a, ...b]) expect(L, x).toContain(x);
      for (const [a, b] of Object.entries(SUR[n])) for (const x of b) expect(DEVANT[n][x], `${a} sur ${x}`).toContain(a);
      expect(L).toContain(SOCLE[n]); for (const x of L) expect(EFFETS[x], x).toBeTruthy();
    });
    it(`${n} : au bout d’un coup et d’un rechargement, chaque pièce est revenue`, () => { for (const x of noms(n)) for (const t of [0, 1]) { const a = mouvement(n, x, 1, t), b = mouvement(n, x, 0, t + 1), c = rechargement(n, x, 1), d = rechargement(n, x, 0); for (const [p, q] of [[a, b], [c, d]]) { p.d.forEach((v, i) => expect(v).toBeCloseTo(q.d[i], 6)); expect(p.a).toBeCloseTo(q.a, 6); expect(p.s).toBeCloseTo(q.s, 6); } } });
  }
  it('une pièce coincée derrière une autre ne sort pas, et ne se remet pas non plus', () => {
    const m = monter('assaut'), r = ou(m, 'le ressort'), c = ou(m, 'le couvercle'); expect(m.oter(r)).toBe(false); expect(m.genes(r)).toEqual([c]); m.oter(c); expect(m.oter(r)).toBe(true); m.remettre(c); expect(m.remettre(r)).toBe(false);
    expect(m.oter(ou(m, 'le boîtier'))).toBe(false);
  });
  it('sans ressort : un coup, puis la culasse reste en arrière ; sans détente : rien ; sans hausse : elle tire, mais à côté', () => {
    const m = monter('assaut'); for (const x of ['le couvercle', 'le ressort']) m.oter(ou(m, x)); m.remettre(ou(m, 'le couvercle')); const c = m.tirer(); expect(c).toMatchObject({ part: true, coince: true }); expect(c.souci!.dit).toContain('le ressort'); expect(m.tirer().part).toBe(false);
    const d = monter('fusil'); d.oter(ou(d, 'le pontet')); d.oter(ou(d, 'la détente')); d.remettre(ou(d, 'le pontet')); expect(d.tirer()).toMatchObject({ part: false }); expect(d.verdict().soucis[0].dit).toContain('la détente');
    const v = monter('assaut'); v.oter(ou(v, 'le couvercle')); v.oter(ou(v, 'la hausse')); expect(v.verdict()).toMatchObject({ tire: true, suit: true }); expect(v.verdict().ecart).toBe(4);
  });
  it('sans son ressort, le fusil ne tire pas du tout', () => { const m = monter('fusil'); m.oter(ou(m, 'la culasse')); m.oter(ou(m, 'le ressort')); m.remettre(ou(m, 'la culasse')); expect(m.tirer().part).toBe(false); });
  const vider = (m: Montage, coups: number) => { let enrayee = 0; for (let k = 0; k < coups; k++) { if (m.restent <= 0) m.recharger(); if (m.tirer().coince) { enrayee++; m.recharger(); } } return enrayee; };
  it('la suie enraye une arme jamais ouverte ; sortie et nettoyée, elle repart', () => {
    const m = monter('mitraillette'); expect(vider(m, 150)).toBe(0); expect(vider(m, 400)).toBeGreaterThan(5); expect(m.nettoyer(ou(m, 'la culasse'))).toBe(false);
    m.demonter(99); m.noms.forEach((_, i) => { expect(m.nettoyer(i)).toBe(true); }); m.demonter(0); m.recharger(); expect(vider(m, 100)).toBe(0);
  });
  it('le ressort cède le premier ; changé, l’arme revit', () => {
    const m = monter('assaut'); vider(m, 1600); const r = ou(m, 'le ressort'); expect(m.usure[r]).toBe(1); expect(Math.max(...m.usure.filter((_, i) => i !== r))).toBeLessThan(1); expect(m.verdict().soucis[0].dit).toContain('a cassé');
    m.oter(ou(m, 'le couvercle')); m.oter(r); m.remplacer(r); m.remettre(r); m.remettre(ou(m, 'le couvercle')); expect(m.verdict().suit).toBe(true);
  });
  it('un canon de cuivre s’use bien plus vite qu’un canon d’acier', () => { const [c, a] = (['cuivre', 'acier'] as const).map((x) => { const m = monter('pistolet', x); vider(m, 8); return m.usure[ou(m, 'le canon')]; }); expect(c).toBeGreaterThan(a * 2); });
  it('sans couvercle, elle se salit quatre fois plus vite', () => { const [a, b] = [false, true].map((nue) => { const m = monter('assaut'); if (nue) m.oter(ou(m, 'le couvercle')); m.tirer(); return m.sale[ou(m, 'la culasse')]; }); expect(b / a).toBeCloseTo(4); });
  it('au travers, on voit toujours ce qui bouge dedans', () => { for (const x of ['le ressort', 'la culasse', 'la détente', 'le chien', 'les cartouches']) expect(ENVELOPPE.has(x)).toBe(false); for (const n of Object.keys(PILES) as (keyof typeof PILES)[]) { const f = assembler(n).pieces.find((p) => p.nom === 'les cartouches')!.forme; expect(f.facettes.length % PILES[n].n).toBe(0); } });
});
