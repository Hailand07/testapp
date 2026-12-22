import { beforeAll, describe, expect, it } from 'vitest';
import { DEG } from '../src/univers/astres';
import { altitudesClimat } from '../src/univers/meteo';
import { HP, latitudeDe, lireCarte, LP, pleuvoir, saisonsDe, type Pluies } from '../src/univers/pluie';
import { auBord, melerMers, mer, ressac } from '../src/univers/houle';
import { Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
import { lire } from './images';

const relief = new Relief(async (nom) => lire(nom));
const u = new Univers();
let alt: Float32Array;
let p: Pluies;
const monde = (lois: Record<string, number>): Pluies => {
  const v = new Univers();
  for (const [c, x] of Object.entries(lois)) v.registre.changer(c, x);
  return pleuvoir(v.entree(alt));
};
const a = (c: Float32Array, la: number, lo: number) => lireCarte(c, la * DEG, lo * DEG);
const courant = (la: number, lo: number, q = p) => [a(q.marins.est, la, lo), a(q.marins.nord, la, lo)];

beforeAll(async () => {
  await relief.charger();
  const g = relief.globes[0];
  alt = altitudesClimat(g.t, g.l, g.h);
  p = pleuvoir(u.entree(alt));
  Object.assign(u, { pluies: p, relief });
}, 60000);

describe('les courants marins sortent du vent et de la rotation', () => {
  it('le Gulf Stream et le Kuroshio filent vers le nord-est, le courant des Aiguilles vers le sud', () => {
    for (const [la, lo] of [[33, -76], [31, 133]]) {
      const [e, n] = courant(la, lo);
      expect(e, `${la} ${lo}`).toBeGreaterThan(0.02);
      expect(n, `${la} ${lo}`).toBeGreaterThan(0.02);
    }
    expect(courant(-31, 32)[1]).toBeLessThan(-0.02);
  });

  it('la rotation les serre contre l’est des continents : le bord ouest de l’Atlantique est bien plus vif que son bord est', () => {
    const v = (la: number, lo: number) => Math.hypot(...courant(la, lo));
    expect(v(33, -76)).toBeGreaterThan(3 * v(33, -14));
  });

  it('eau froide devant le Pérou, la Californie et la Namibie ; chaude devant le Japon et au large de l’Europe', () => {
    for (const [la, lo] of [[-14, -78], [35, -124], [-24, 12]]) expect(a(p.marins.eau, la, lo), `${la} ${lo}`).toBeLessThan(-1);
    for (const [la, lo] of [[33, 137], [50, -25], [56, -12]]) expect(a(p.marins.eau, la, lo), `${la} ${lo}`).toBeGreaterThan(1);
  });

  it('l’eau plonge au nord de l’Atlantique, pas dans le Pacifique : c’est le sel qui choisit', () => {
    let [atl, pac, tout] = [0, 0, 0];
    for (let k = 0; k < LP * HP; k++) {
      const [la, lo] = [latitudeDe(Math.floor(k / LP)) / DEG, (((k % LP) + 0.5) / LP) * 360 - 180];
      tout += p.marins.plonge[k];
      if (la > 45 && lo > -70 && lo < 40) atl += p.marins.plonge[k];
      if (la > 40 && (lo < -110 || lo > 130)) pac += p.marins.plonge[k];
    }
    expect(tout / 1e6).toBeCloseTo(20, 3);
    expect(atl / tout).toBeGreaterThan(0.6);
    expect(pac / tout).toBeLessThan(0.1);
  });

  it('l’Europe y gagne : l’Irlande est plus douce que Vancouver, à la même latitude ; sans la boucle, bien moins', () => {
    const ecart = (q: Pluies) => a(q.marins.air, 52, -8) - a(q.marins.air, 50, -123);
    expect(ecart(p)).toBeGreaterThan(2);
    expect(ecart(monde({ plonge: 0 }))).toBeLessThan(ecart(p) - 2);
  });

  it('les courants déplacent la chaleur, ils n’en font pas : à chaque latitude, la mer garde sa moyenne', () => {
    for (let j = 0; j < HP; j += 5) {
      let [s, n] = [0, 0];
      for (let k = j * LP; k < (j + 1) * LP; k++) if (!p.sol[k]) { s += p.marins.eau[k]; n++; }
      if (n) expect(Math.abs(s / n)).toBeLessThan(1e-4);
    }
  });

  it('si la mer ne retient plus le vent, plus aucun courant', () => {
    const e = { ...u.entree(alt), prise: 0 };
    const q = pleuvoir(e, saisonsDe(e));
    expect(q.marins.est.every((x) => x === 0) && q.marins.air.every((x) => x === 0) && q.marins.plonge.every((x) => x === 0)).toBe(true);
  });

  it('rien de fou aux extrêmes', () => {
    for (const lois of [{ jour: 1000 }, { prise: 1 }, { mer: 3000 }, { mer: -3000 }, { tau: 0 }, { plonge: 60, prise: 1 }] as Record<string, number>[]) {
      const m = monde(lois).marins;
      for (const c of [m.est, m.nord]) expect(c.every((x) => Math.abs(x) < 20), JSON.stringify(lois)).toBe(true);
      expect(m.air.every((x) => Math.abs(x) < 40), JSON.stringify(lois)).toBe(true);
    }
  }, 60000);

  it('un corps qui flotte est emporté ; sur la terre, pas de courant marin', () => {
    expect(Math.hypot(...u.courantMarin({ latitude: 33 * DEG, longitude: -76 * DEG }))).toBeGreaterThan(0.03);
    expect(u.courantMarin({ latitude: 48.8 * DEG, longitude: 2 * DEG })).toEqual([0, 0]);
  });
});

describe('la mer bouge jusqu’au bord', () => {
  it('ressac : un mètre et plus d’amplitude par grosse mer, quelques centimètres sur un lac (Stockdon)', () => {
    const m = mer(10, 1e7, 5000, 9.81);
    expect(2 * ressac(m, 0.05)).toBeGreaterThan(0.4);
    expect(2 * ressac(m, 0.05)).toBeLessThan(2);
    expect(ressac(mer(4, 2000, 30, 9.81), 0.05)).toBeLessThan(0.05);
  });

  it('au rivage même, l’eau monte et redescend ; au large, c’est la houle ; entre les deux, pas de marche', () => {
    const bord = (phase: number): [number, number, number] => [0.4, phase, 8];
    const au = (fond: number) => { const l = Array.from({ length: 60 }, (_, i) => auBord(0, fond, 0, 0, 2, bord(i / 5))); return Math.max(...l) - Math.min(...l); };
    expect(au(0)).toBeGreaterThan(0.7);
    expect(au(-0.2)).toBeGreaterThan(0.7);
    expect(auBord(1.3, 50, 0, 0, 2, bord(1))).toBeCloseTo(1.3, 9);
    for (let f = -1; f < 6; f += 0.01) expect(Math.abs(auBord(0.5, f + 0.001, 0, 0, 2, bord(1)) - auBord(0.5, f, 0, 0, 2, bord(1)))).toBeLessThan(0.15);
  });

  it('la houle du large arrive même quand le vent d’ici est faible ou souffle de la terre', () => {
    const [ici, loin] = [{ ...mer(3, 1000, 30, 9.81), cap: 0 }, { ...mer(12, 8e5, 4000, 9.81), cap: 2 }];
    expect(melerMers(ici, loin).hauteur).toBeGreaterThan(2);
    // Deux mers du même côté n'en font qu'une.
    expect(melerMers(loin, loin).hauteur).toBeCloseTo(loin.hauteur, 9);
    let s = 0;
    // Devant le Pérou, le vent vient de la terre : la mer y était presque plate.
    for (let i = 0; i < 40; i++) { u.ciel = i * 9 * 86400; s += u.vagues({ latitude: -14 * DEG, longitude: -76.6 * DEG }, 30000)!.hauteur / 40; }
    expect(s).toBeGreaterThan(0.4);
    expect(s).toBeLessThan(4);
  });
});
