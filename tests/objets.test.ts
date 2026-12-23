import { describe, expect, it } from 'vitest';
import { Prise, IMMOBILE, type Lieu } from '../src/marcheur/prise';
import { ARC, coup, COUTEAU, depart, elan, enfonce, FLECHE, hausse, LANCE, PIERRE, visee, voler, type Objet } from '../src/marcheur/objets';
import type { P3 } from '../src/style/pliage';
import { Arc } from '../src/style/armes';

const plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null };
describe('ce que l’on tient décide de ce que l’on fait', () => {
  it('le poing, la pierre, le couteau, la lance, l’arc', () => {
    expect([coup(null), coup(PIERRE), coup(COUTEAU), coup(LANCE), coup(ARC, 3), coup(ARC, 0)]).toEqual(['frapper', 'lancer', 'poignarder', 'piquer', 'tirer', 'frapper']);
    expect([visee(null), visee(COUTEAU), visee(LANCE), visee(ARC, 3), visee(ARC, 0)]).toEqual([null, 'lancer', 'lancer', 'tirer', null]);
  });
  it('un objet jamais vu agit selon ses propriétés, pas selon son nom', () => {
    const os: Objet = { nom: 'un os taillé', masse: 0.3, longueur: 0.35, pointe: 0.8, tranchant: 0.2, ressort: 0, air: 0.01 };
    expect(coup(os)).toBe('poignarder'); expect(coup({ ...os, longueur: 1.8 })).toBe('piquer'); expect(coup({ ...os, pointe: 0 })).toBe('lancer');
  });
});
describe('lancer et tirer', () => {
  it('un objet lourd part moins vite ; un arc deux fois plus tendu envoie deux fois plus vite', () => {
    expect(elan(LANCE)).toBeLessThan(elan(PIERRE)); expect(elan(PIERRE)).toBeGreaterThan(12); expect(elan(PIERRE)).toBeLessThan(22);
    expect(depart(ARC, FLECHE, 1) / depart(ARC, FLECHE, 0.5)).toBeCloseTo(2, 5); expect(depart(ARC, FLECHE, 1)).toBeLessThan(50);
  });
  it('il compense la chute, sur la Terre comme sur la Lune', () => {
    for (const g of [9.81, 1.62]) for (const [loin, haut] of [[6, 0], [12, 1], [15, -1.2]]) {
      const v = 16, { angle, atteint } = hausse(loin, haut, v, g); expect(atteint).toBe(true);
      const t = loin / (v * Math.cos(angle)); expect(v * Math.sin(angle) * t - 0.5 * g * t * t).toBeCloseTo(haut, 6);
    }
    expect(hausse(200, 0, 16, 9.81)).toEqual({ angle: Math.PI / 4, atteint: false });
  });
  it('l’air freine un peu, l’eau beaucoup', () => {
    const apres = (eau: boolean) => { const p: P3 = [0, 0, 0], v: P3 = [40, 0, 0]; for (let i = 0; i < 100; i++) voler(p, v, FLECHE, 0.005, 9.81, eau); return v[0]; };
    expect(apres(false)).toBeGreaterThan(34); expect(apres(false)).toBeLessThan(40); expect(apres(true)).toBeLessThan(4);
  });
  it('une pointe s’enfonce selon son énergie et la matière ; sur la roche, elle rebondit', () => {
    const e = (m: 'terre' | 'bois' | 'paille' | 'pierre') => enfonce(FLECHE, 40, m);
    expect(e('paille')).toBeGreaterThan(e('terre')); expect(e('terre')).toBeGreaterThan(e('bois')); expect(e('bois')).toBeGreaterThan(0.01); expect(e('pierre')).toBe(0);
    expect(enfonce(PIERRE, 40, 'terre')).toBe(0); expect(enfonce(FLECHE, 4, 'bois')).toBe(0);
  });
  it('plus on tire la corde, plus l’arc plie ; la corde garde sa longueur', () => {
    const a = new Arc(), long = () => { const p = a.points.slice(-9), m = (i: number) => [0, 1, 2].map((k) => (p[i][k] + p[i + 1][k] + p[i + 2][k]) / 3); const [x, y, z] = [m(0), m(3), m(6)]; return [Math.hypot(...x.map((v, k) => v - y[k])) + Math.hypot(...y.map((v, k) => v - z[k])), z[0] - x[0]]; };
    a.tirer(0); const [L0, d0] = long(); a.tirer(0.8); const [L1, d1] = long();
    expect(a.corde[1]).toBeCloseTo(0.8, 1); expect(L1).toBeCloseTo(L0, 2); expect(d1).toBeLessThan(d0 - 0.15);
  });
});
describe('viser', () => {
  const passer = (p: Prise, s: number, o = {}) => { const faits: string[] = []; for (let i = 0; i < s * 120; i++) { const f = p.avancer(1 / 120, { ...IMMOBILE, ...o }, plat); if (f) faits.push(f); } return faits; };
  it('tenir arme le bras, lâcher envoie, une seule fois', () => {
    const p = new Prise('humain'); expect(p.viser('lancer')).toBe(true); expect(passer(p, 2)).toEqual([]); expect(p.vise!.pret).toBe(1);
    p.lacher(); expect(passer(p, 2)).toEqual(['lancer']); expect(p.vise).toBeNull();
  });
  it('un appui bref lance aussi : le geste va à son terme', () => { const p = new Prise('humain'); p.viser('tirer'); p.lacher(); expect(passer(p, 1)).toEqual([]); expect(passer(p, 2)).toEqual(['tirer']); });
  it('se protéger ou tomber à l’eau fait renoncer', () => { const p = new Prise('humain'); p.viser('tirer'); passer(p, 1); passer(p, 0.1, { garde: true }); expect(p.vise).toBeNull(); p.lacher(); expect(passer(p, 2)).toEqual([]); });
  it('en visant, il regarde devant lui, marche, mais ne court pas', () => { const p = new Prise('humain'); p.viser('lancer'); passer(p, 2, { droite: 1, courir: true }); expect(Math.abs(p.cap)).toBeLessThan(0.05); expect(p.vitesse).toBeLessThan(1); expect(p.z).toBeGreaterThan(0.8); });
});
