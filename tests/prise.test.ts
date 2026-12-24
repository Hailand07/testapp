import { describe, expect, it } from 'vitest';
import { CONDUITE, FLOTTE, IMMOBILE, Prise, SAUT, type Commandes, type Lieu } from '../src/marcheur/prise';

const plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null };
const lac: Lieu = { g: 9.81, sol: (x) => (x > 2 ? -4 : 0), eau: (x) => (x > 2 ? -0.1 : null) };
const mener = (p: Prise, s: number, c: Partial<Commandes>, l = plat, dt = 1 / 120, vu?: () => void) => { for (let i = 0; i < s / dt; i++) { p.avancer(dt, { ...IMMOBILE, ...c }, l); vu?.(); } };

describe('la prise en main', () => {
  it('avance vers le regard, va de côté et recule sans se retourner', () => {
    const p = new Prise('humain');
    mener(p, 3, { avant: 1, lacet: Math.PI / 2 });
    // Il prend le virage en marchant : un peu d'élan vers l'avant, puis tout droit.
    expect(p.z).toBeLessThan(-2.6); expect(Math.abs(p.x)).toBeLessThan(0.3);
    expect(p.vitesse).toBeCloseTo(CONDUITE.marche[0], 2);
    const q = new Prise('humain');
    mener(q, 2, { droite: 1 });
    expect(q.z).toBeGreaterThan(1); expect(Math.abs(q.cap)).toBeLessThan(0.02);
    const r = new Prise('humain');
    mener(r, 1, { avant: -1 });
    expect(r.x).toBeLessThan(-0.6); expect(r.cap).toBeCloseTo(0, 5); expect(r.allure).toBeLessThan(0);
  });
  it('un humain affaibli va moins vite ; sur une jambe cassée, il se traîne et ne court plus ; le Marcheur ne s’en soucie pas', () => {
    const v = (f: 'humain' | 'marcheur', force: number, jambe: number, courir = false) => { const p = new Prise(f); p.force = force; p.jambe = jambe; mener(p, 3, { avant: 1, courir }); return p.vitesse; };
    expect(v('humain', 0.4, 0)).toBeLessThan(0.7 * v('humain', 1, 0)); expect(v('humain', 1, 1, true)).toBeLessThan(0.55); expect(v('marcheur', 0.4, 1)).toBeCloseTo(CONDUITE.marche[0], 2);
  });
  it('dit à quelle vitesse il touche le sol', () => {
    const p = new Prise('humain'); p.y = 5; p.milieu = 'air'; mener(p, 2, {}, plat, 1 / 1000);
    expect(p.choc).toBeCloseTo(Math.sqrt(2 * 9.81 * 5), 1);
  });
  it('en diagonale, il ne va pas plus vite', () => {
    const p = new Prise('humain'); mener(p, 2, { avant: 1, droite: 1 });
    expect(p.vitesse).toBeCloseTo(CONDUITE.marche[0], 2);
  });
  it('saute à v²/2g : six fois plus haut sur la Lune', () => {
    const haut = (g: number) => { const p = new Prise('humain'); let h = 0; mener(p, 0.05, { sauter: true }, { ...plat, g }, 1 / 2000); mener(p, 6, {}, { ...plat, g }, 1 / 2000, () => { h = Math.max(h, p.y); }); expect(p.milieu).toBe('sol'); return h; };
    expect(haut(9.81)).toBeCloseTo(SAUT.humain, 2);
    expect(haut(9.81 / 6) / haut(9.81)).toBeCloseTo(6, 1);
  });
  it('il a du poids : il met du temps à partir, à s’arrêter, à se retourner', () => {
    const p = new Prise('humain'); mener(p, 0.2, { avant: 1 }); expect(p.vitesse).toBeLessThan(CONDUITE.marche[0] * 0.6);
    mener(p, 1, { avant: 1 }); mener(p, 0.15, {}); expect(p.vitesse).toBeGreaterThan(0.4); mener(p, 0.4, {}); expect(p.vitesse).toBe(0);
    mener(p, 0.12, { avant: 1, lacet: Math.PI }); expect(Math.abs(p.cap)).toBeLessThan(Math.PI / 2); mener(p, 1.2, { avant: 1, lacet: Math.PI }); expect(Math.cos(p.cap)).toBeLessThan(-0.99);
  });
  it('l’humain s’essouffle en courant ; le Marcheur jamais', () => {
    const [h, m] = [new Prise('humain'), new Prise('marcheur')];
    mener(h, 26, { avant: 1, courir: true }); mener(m, 60, { avant: 1, courir: true });
    expect(h.vitesse).toBeLessThan(2); expect(m.vitesse).toBeCloseTo(CONDUITE.course[0], 2);
  });
  it('un second appui fait voler le Marcheur, pas l’humain', () => {
    for (const [f, m] of [['marcheur', 'vol'], ['humain', 'air']] as const) {
      const p = new Prise(f);
      // Pendant l'élan, ou déjà en l'air : le second appui compte dans les deux cas.
      mener(p, 0.1, { sauter: true }); mener(p, 0.05, {}); mener(p, 0.25, { sauter: true });
      expect(p.milieu).toBe(m);
      const q = new Prise(f); mener(q, 0.1, { sauter: true }); mener(q, 0.3, {}); mener(q, 0.05, { sauter: true });
      expect(q.milieu).toBe(m);
    }
  });
  it('le Marcheur marche sur l’eau et y plonge s’il veut ; l’humain nage', () => {
    const m = new Prise('marcheur'); mener(m, 4, { avant: 1 }, lac);
    expect(m.x).toBeGreaterThan(4); expect(m.y).toBeCloseTo(-0.1, 2); expect(m.milieu).toBe('sol');
    mener(m, 1, { descendre: true }, lac);
    expect(m.milieu).toBe('eau'); expect(m.y).toBeLessThan(-0.7);
    const h = new Prise('humain'); mener(h, 6, { avant: 1 }, lac);
    expect(h.milieu).toBe('eau'); expect(h.y).toBeCloseTo(-0.1 - FLOTTE, 1);
  });
  it('un tronc arrête, se contourne si on ne le vise pas en plein ; les feuilles laissent passer en freinant', () => {
    const bois = (z: number, r = 0.3, mou = false): Lieu => ({ ...plat, heurts: [{ x: 3, z, X: 3, Z: z, r, mou }] });
    const p = new Prise('humain'); let pres = 9;
    mener(p, 6, { avant: 1, courir: true }, bois(0), 1 / 60, () => { pres = Math.min(pres, Math.hypot(p.x - 3, p.z)); });
    expect(pres).toBeGreaterThan(0.3 + 0.15); expect(p.x).toBeLessThan(3);
    const q = new Prise('humain'); pres = 9;
    mener(q, 6, { avant: 1 }, bois(0.25), 1 / 60, () => { pres = Math.min(pres, Math.hypot(q.x - 3, q.z - 0.25)); });
    expect(pres).toBeGreaterThan(0.3 + 0.15); expect(q.x).toBeGreaterThan(4);
    const [f, l] = [new Prise('humain'), new Prise('humain')];
    mener(f, 4, { avant: 1 }, bois(0, 1.5, true)); mener(l, 4, { avant: 1 });
    expect(f.x).toBeGreaterThan(2); expect(f.x).toBeLessThan(l.x - 0.3);
  });
  it('à plat ventre il rampe ; chargé, il ralentit, saute moins haut et finit par ne plus courir', () => {
    const p = new Prise('humain'); p.prendre('ventre'); mener(p, 3, { avant: 1 });
    expect(p.posture).toBe('ventre'); expect(p.vitesse).toBeCloseTo(CONDUITE.rampe[0], 2); expect(p.haut).toBeLessThan(0.6);
    const v = (charge: number, courir = true) => { const a = new Prise('humain'); a.charge = charge; mener(a, 3, { avant: 1, courir }); return a.vitesse; };
    expect(v(0.2)).toBeLessThan(v(0)); expect(v(0.45)).toBeLessThan(CONDUITE.marche[0] + 0.01);
  });
  it('un mur arrête, une marche se monte', () => {
    const mur = (h: number): Lieu => ({ ...plat, sol: (x) => (x > 1 ? h : 0) });
    const p = new Prise('humain'); mener(p, 3, { avant: 1 }, mur(1)); expect(p.x).toBeLessThanOrEqual(1);
    const q = new Prise('humain'); mener(q, 3, { avant: 1 }, mur(0.3)); expect(q.x).toBeGreaterThan(2); expect(q.y).toBeCloseTo(0.3, 2);
  });
  it('bouger relève ; une action a son effet une seule fois', () => {
    const p = new Prise('humain'); p.prendre('assis'); mener(p, 0.1, { avant: 1 }); expect(p.posture).toBe('debout');
    p.agir('frapper'); let n = 0;
    for (let i = 0; i < 200; i++) if (p.avancer(0.01, IMMOBILE, plat) === 'frapper') n++;
    expect(n).toBe(1); expect(p.action).toBeNull();
  });
  it('redevenir humain en plein vol, c’est tomber', () => {
    const p = new Prise('marcheur'); p.y = 5; p.milieu = 'vol'; p.changer('humain', 1); mener(p, 2, {});
    expect(p.y).toBe(0);
  });
});
