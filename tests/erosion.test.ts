import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEG } from '../src/univers/astres';
import { Eaux, type Flots } from '../src/univers/eaux';
import { Erosion, type ReglageErosion } from '../src/univers/erosion';
import { altitudesClimat, Calculs, type Passage, type Temps } from '../src/univers/meteo';
import { pleuvoir, type Pluies } from '../src/univers/pluie';
import { direction, HG, LG, Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const carnet = JSON.parse(readFileSync('public/relief/eaux.json', 'utf8'));
const eaux = new Eaux(lireGris('eaux'), carnet);
const u = new Univers();
let e: Erosion;
let p: Pluies;
let f: Flots;
let globe: Float32Array;
const c = (lat: number, lon: number) => Math.floor((90 - lat) * 3) * LG + Math.floor((lon + 180) * 3);
const taux = (lat: number, lon: number, r: ReglageErosion = u.reglageErosion) => e.mesurer(r, f).taux[c(lat, lon)];
/** L'état après des années, à partir d'aujourd'hui. */
function apres(ans: number, r = u.reglageErosion) {
  e.reprendre(null);
  return e.passer(ans, r, f);
}

beforeAll(async () => {
  await relief.charger();
  globe = relief.globes[0].t;
  p = pleuvoir(u.entree(altitudesClimat(globe, LG, HG)));
  f = eaux.couler(p);
  e = new Erosion(globe, eaux);
  e.pleuvoir(p, f);
}, 60000);

describe('l’érosion d’aujourd’hui', () => {
  it('les rivières portent à la mer 10 à 25 milliards de tonnes de terre par an (mesuré : 15 à 20)', () => {
    const b = e.mesurer(u.reglageErosion, f).boue / 1e9;
    expect(b).toBeGreaterThan(10);
    expect(b).toBeLessThan(25);
  });
  it('l’Himalaya et les Alpes s’usent de quelques dixièmes de mm par an ; le Sahara, le Tibet et Paris presque pas', () => {
    for (const [la, lo] of [[28, 86.9], [46, 8]]) {
      expect(taux(la, lo)).toBeGreaterThan(0.2);
      expect(taux(la, lo)).toBeLessThan(2);
    }
    for (const [la, lo] of [[23, 10], [33, 86], [48.8, 2.3]]) expect(Math.abs(taux(la, lo))).toBeLessThan(0.05);
  });
  it('mesurer ne change rien', () => {
    e.reprendre(null);
    e.mesurer(u.reglageErosion, f);
    expect(e.etat.use.every((x) => x === 0) && e.etat.vallee.every((x) => x === 0)).toBe(true);
  });
});

describe('les lois', () => {
  it('rien ne se perd : ce qui manque en haut se retrouve en bas', () => {
    const b = apres(1e6);
    const bouge = b.boue / 2.65 * 0.17 * 1e6;
    expect(Math.abs(e.solde()) / bouge).toBeLessThan(1e-3);
  });
  it('sans pluie, rien ne s’use', () => {
    const sec = new Erosion(globe, eaux);
    sec.pleuvoir({ ...p, ruisselle: new Float32Array(p.ruisselle.length) }, { ...f, debit: new Float32Array(eaux.n) });
    sec.passer(1e6, u.reglageErosion, f);
    expect(sec.etat.use.every((x) => x === 0) && sec.etat.vallee.every((x) => x === 0)).toBe(true);
  });
  it('usure × 2 : deux fois plus de boue ; pesanteur × 2 : de même', () => {
    const r = u.reglageErosion;
    const b = e.mesurer(r, f).boue;
    for (const q of [{ ...r, usure: r.usure * 2 }, { ...r, g: r.g * 2 }]) {
      const x = e.mesurer(q, f).boue / b;
      expect(x).toBeGreaterThan(1.7);
      expect(x).toBeLessThan(2.3);
    }
  });
  it('si la croûte ne remontait pas, les montagnes baisseraient environ six fois plus vite', () => {
    apres(2e5);
    const a = globe[c(28, 86.9)] - e.moyenne(c(28, 86.9));
    apres(2e5, { ...u.reglageErosion, remonte: 0 });
    const x = (globe[c(28, 86.9)] - e.moyenne(c(28, 86.9))) / a;
    expect(x).toBeGreaterThan(5);
    expect(x).toBeLessThan(6.5);
  });
});

describe('dix millions d’années', () => {
  let passage: Passage;
  beforeAll(() => {
    const k = new Calculs();
    k.repondre({ gris: lireGris('eaux'), carnet });
    k.repondre({ globe });
    const t = k.repondre({ n: 1, entree: u.entree(altitudesClimat(globe, LG, HG)) }) as { temps: Temps };
    expect(t.temps.flots!.surface).toEqual(f.surface);
    passage = (k.repondre({ n: 1, ans: 1e7, reglage: u.reglageErosion }) as { passage: Passage }).passage;
  }, 60000);

  it('les montagnes baissent, la mer recule devant les deltas, et rien ne dépasse le bon sens', () => {
    const g = relief.globe(passage.usure);
    expect(g[c(28, 86.9)]).toBeLessThan(globe[c(28, 86.9)] - 500);
    expect(g[c(28, 86.9)]).toBeGreaterThan(2500);
    expect(globe[c(21, 90)]).toBeLessThan(0);
    expect(g[c(21, 90)]).toBeGreaterThan(-1);
    expect(g.every((h) => h > -11500 && h < 7000)).toBe(true);
    const part = relief.fige(passage.usure).emergee(0) - relief.fige(null).emergee(0);
    expect(part).toBeGreaterThan(0.01);
    expect(part).toBeLessThan(0.06);
  });
  it('l’eau descend toujours', () => {
    const s = passage.flots.surface;
    let monte = 0;
    for (let i = 0; i < eaux.n; i++) if (eaux.aval[i] >= 0 && s[eaux.aval[i]] > s[i]) monte++;
    expect(monte).toBe(0);
  });
  it('le sol change en douceur, revient exactement à aujourd’hui, et l’univers jumeau garde le sien', () => {
    const d = direction(46 * DEG, 8 * DEG);
    const avant = relief.altitude(d);
    const jumeau = relief.fige();
    relief.user(passage.usure, true);
    expect(relief.altitude(d)).toBe(avant);
    relief.muer(0.5);
    const milieu = relief.altitude(d);
    relief.muer(1);
    const fin = relief.altitude(d);
    expect(fin).toBeLessThan(avant - 50);
    expect(milieu).toBeCloseTo((avant + fin) / 2, 6);
    expect(jumeau.a(46 * DEG, 8 * DEG)).toBe(avant);
    relief.user(null);
    expect(relief.altitude(d)).toBe(avant);
  });
  it('le sol n’a pas de marche entre deux régions', () => {
    const h = (x: number) => relief.altitude(direction(46 * DEG, x * DEG), 10, passage.usure) - relief.altitude(direction(46 * DEG, x * DEG), 10, null);
    let saut = 0;
    for (let k = 0; k < 4000; k++) saut = Math.max(saut, Math.abs(h(8 + (k + 1) * 1e-4) - h(8 + k * 1e-4)));
    // Onze mètres de sol entre deux points : l'usure n'y ajoute jamais une falaise.
    expect(saut).toBeLessThan(11);
  });
});

describe('le temps d’un bloc', () => {
  it('vieillir ne bouge pas les astres, ne change pas un climat stable, et une vieille Terre retrouve sa saison', () => {
    const v = new Univers();
    v.avancer(6 * 365.25 * 86400);
    const [m, T] = [v.systeme.maintenant, v.climat.moyenne];
    for (let k = 0; k < 20; k++) v.vieillir(1e5, 0.3);
    expect(v.systeme.maintenant).toBe(m);
    expect(v.ans).toBeCloseTo(2e6 + 6, 3);
    expect(Math.abs(v.climat.moyenne - T)).toBeLessThan(0.3);
  });
});
