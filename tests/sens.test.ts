import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animal, GAZELLE, lireAnimal, loisVie, RIEN, tableDe, type Table } from '../src/univers/animal';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { avance, IMMOBILE, type Milieu } from '../src/univers/marche';
import { altitudesClimat } from '../src/univers/meteo';
import { pleuvoir } from '../src/univers/pluie';
import { R0, Relief } from '../src/univers/relief';
import { capVers, chercherEau, danger, eauDouce, ecart, loisSens, percevoir, porteeOdeur, porteeOuie, porteeVue, sousLeVent, type Air, type Autre } from '../src/univers/sens';
import { Univers, type Lieu } from '../src/univers/univers';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const eaux = new Eaux(lireGris('eaux'), JSON.parse(readFileSync('public/relief/eaux.json', 'utf8')));
let u: Univers;
beforeAll(async () => {
  await relief.charger();
  relief.creuser = (d, h, lit) => eaux.creuser(d, h, lit);
  const g = relief.globes[0];
  u = new Univers();
  const p = pleuvoir(u.entree(altitudesClimat(g.t, g.l, g.h)));
  Object.assign(u, { pluies: p, relief, eaux, flots: eaux.couler(p) });
}, 60000);
const JOUR: Air = { lumiere: 1, arbres: 0, vent: [0, 0] };
const L = { acuite: 0.1, ouie: 25, odorat: 300, peur: 4 };
const homme = (e: number, n: number, v: [number, number] = [0, 0]): Autre => ({ e, n, v, taille: 1.7 });

const plat: Milieu = { g: 9.81, R: R0, mu: 0.7, muGlace: 0.12, v0: 3, vent: [0, 0], troncs: () => [], sol: () => ({ h: 0, est: 0, nord: 0 }), eau: () => ({ niveau: -1e6, gelee: false, courant: [0, 0] }) };

describe('les sens', () => {
  it('la vue : un homme d’un mètre soixante-dix fait un dixième de degré à un kilomètre ; la nuit, la forêt et l’immobilité cachent', () => {
    const d = porteeVue(1.7, true, JOUR, L);
    expect((Math.atan(1.7 / d) / Math.PI) * 180).toBeCloseTo(0.1, 6);
    expect(porteeVue(1.7, true, { ...JOUR, lumiere: 0.1 }, L)).toBeCloseTo(d / 10, 6);
    expect(porteeVue(1.7, true, { ...JOUR, arbres: 1 }, L)).toBeLessThan(40);
    expect(porteeVue(1.7, false, JOUR, L)).toBeLessThan(d / 3);
  });
  it('l’ouïe : deux fois plus vite, deux fois plus loin ; le vent couvre', () => {
    expect(porteeOuie(2, JOUR, L)).toBeCloseTo(2 * porteeOuie(1, JOUR, L), 9);
    expect(porteeOuie(1, { ...JOUR, vent: [5, 0] }, L)).toBeCloseTo(porteeOuie(1, JOUR, L) / 2, 9);
  });
  it('l’odorat : seulement si le vent vient de là ; un vent quatre fois plus fort porte deux fois moins loin', () => {
    expect(sousLeVent(-50, 0, [3, 0])).toBe(true);
    expect(sousLeVent(50, 0, [3, 0])).toBe(false);
    expect(sousLeVent(0, 50, [3, 0])).toBe(false);
    expect(porteeOdeur(1, 4, L)).toBeCloseTo(porteeOdeur(1, 1, L) / 2, 9);
  });
  it('immobile dans son dos, contre le vent, on n’existe pas ; en marchant, elle entend', () => {
    // Cap 0 : elle regarde vers le sud ; l'homme est au nord.
    expect(percevoir(homme(0, 12), 0, false, JOUR, L)).toBeNull();
    expect(percevoir(homme(0, 12, [0, -1.4]), 0, false, JOUR, L)!.par).toEqual(['ouie']);
    expect(percevoir(homme(0, -12), 0, false, JOUR, L)!.par).toEqual(['vue']);
    expect(percevoir(homme(0, 12), 0, false, { ...JOUR, vent: [0, -2] }, L)!.par).toEqual(['odorat']);
  });
  it('la peur mesure un temps : à la même distance, seul celui qui arrive vite est un danger', () => {
    const d = (v: [number, number], loin = 12) => danger(percevoir(homme(0, -loin, v), 0, false, JOUR, L)!, L);
    expect(d([0, 0])).toBe(0);
    expect(d([0, -5])).toBe(0);
    expect(d([0, 1.4])).toBeLessThan(1);
    expect(d([0, 5])).toBeGreaterThan(1);
    expect(d([0, 1.4], 5)).toBeGreaterThan(1);
  });
});

describe('sa tête choisit', () => {
  const PRE: Table = { ...RIEN, herbe: 0.9, suc: 0, sens: L, touffe: { part: 1, kilos: 1, loin: 0, cap: 0 } };
  /** Un homme part de `loin` mètres au sud et marche vers elle, tout droit, à `v` m/s pendant `s` secondes. */
  const approcher = (loin: number, v: number, s: number, lois = L) => {
    const a = new Animal(GAZELLE, { latitude: 0, longitude: 0 });
    let [n, pire, coeur, fuite] = [-loin, 0, 0, false];
    for (let t = 0; t < s; t += 0.05) {
      n += v * 0.05;
      const g = a.marche.lieu;
      a.avancer(0.05, 0.05, IMMOBILE, plat, { ...PRE, sens: lois, percu: percevoir(homme(-g.longitude * R0, n - g.latitude * R0, [0, v]), a.marche.cap, a.occupation === 'broute', JOUR, lois) }, loisVie(u));
      [pire, coeur, fuite] = [Math.max(pire, a.frayeur), Math.max(coeur, a.coeur), fuite || a.besoin === 'peur'];
    }
    return { a, pire, coeur, fuite, ecart: Math.hypot(a.marche.lieu.longitude * R0, n - a.marche.lieu.latitude * R0) };
  };
  it('un homme arrêté : elle broute ; il marche : elle se fige ; il court : elle fuit, le cœur emballé', () => {
    const calme = approcher(15, 0, 6);
    expect([calme.a.besoin, calme.a.occupation, calme.fuite]).toEqual(['faim', 'broute', false]);
    const garde = approcher(20, 1.4, 5);
    expect([garde.a.besoin, garde.fuite]).toEqual(['garde', false]);
    expect(garde.coeur).toBeGreaterThan(calme.coeur + 10);
    const fuit = approcher(30, 5, 8);
    expect(fuit.fuite).toBe(true);
    expect(fuit.ecart).toBeGreaterThan(20);
    expect(fuit.a.marche.lieu.latitude).toBeGreaterThan(0);
  });
  it('sans la loi de la peur, on la touche ; laissée tranquille, elle finit par se calmer et reprendre', () => {
    expect(approcher(30, 5, 5, { ...L, peur: 0 }).fuite).toBe(false);
    const { a } = approcher(30, 5, 6);
    for (let t = 0; t < 90; t += 0.05) a.avancer(0.05, 0.05, IMMOBILE, plat, PRE, loisVie(u));
    expect([a.frayeur < 0.1, a.besoin]).toEqual([true, 'faim']);
  });
  it('le besoin le plus pressant l’emporte, sans hésiter d’une image à l’autre', () => {
    const a = new Animal(GAZELLE, { latitude: 0, longitude: 0 });
    const t: Table = { ...PRE, eau: { cap: Math.PI / 2, loin: 100, par: 'odorat' } };
    a.panse = 0;
    a.assoiffee = 0.5;
    const suite: string[] = [];
    const passer = (s: number) => { for (let k = 0; k < s * 20; k++) { a.avancer(0.05, 0.05, IMMOBILE, plat, t, loisVie(u)); if (suite[suite.length - 1] !== a.besoin) suite.push(a.besoin); } };
    passer(4);
    expect(a.besoin).toBe('faim');
    a.assoiffee = 1.2;
    passer(10);
    expect(a.besoin).toBe('soif');
    expect(a.marche.lieu.longitude * R0).toBeGreaterThan(5);
    expect(suite).toEqual(['rien', 'faim', 'soif']);
  });
});

describe('l’eau, dans le vrai monde', () => {
  /** Un lieu à `loin` mètres d'une rivière, vers l'est. */
  const pres = (loin: number): Lieu => {
    for (let la = 5; la < 12; la += 0.13) for (let lo = 16; lo < 30; lo += 0.13) {
      const l = { latitude: la * DEG, longitude: lo * DEG };
      const r = u.riviere(l);
      if (!r || Math.hypot(r.e, r.n) < 200) continue;
      const d = Math.hypot(r.e, r.n);
      const q = avance(l, r.e * (1 - loin / d), r.n * (1 - loin / d), R0);
      if (u.niveauEau(q) < u.altitude(q)) return q;
    }
    throw new Error('aucune rivière');
  };
  it('la rive est là où elle est dite', () => {
    const q = pres(80);
    const x = eauDouce(u, q)!;
    expect(Math.hypot(x.e, x.n)).toBeCloseTo(80, -1);
    const d = Math.hypot(x.e, x.n);
    const rive = u.riviere(avance(q, (x.e * (d + 2)) / d, (x.n * (d + 2)) / d, R0))!;
    expect(Math.hypot(rive.e, rive.n)).toBeLessThan(2.01);
  });
  it('elle la sent si le vent en vient, s’en souvient sinon, et descend en dernier recours', () => {
    const q = pres(1500);
    const x = eauDouce(u, q)!;
    const d = Math.hypot(x.e, x.n);
    const vers = (k: number): Air => ({ lumiere: 1, arbres: 0, vent: [(-k * x.e) / d, (-k * x.n) / d] });
    expect(chercherEau(u, q, null, vers(1), L)).toMatchObject({ par: 'odorat' });
    expect(chercherEau(u, q, avance(q, 300, 0, R0), vers(-1), L)).toMatchObject({ par: 'souvenir' });
    const pente = chercherEau(u, q, null, vers(-1), L)!;
    expect(pente.par).toBe('pente');
    expect(u.altitude(avance(q, 150 * Math.sin(pente.cap), -150 * Math.cos(pente.cap), R0))).toBeLessThan(u.altitude(q));
  });
  it('assoiffée à quatre-vingts mètres, elle y va seule et boit', () => {
    const q = pres(80);
    const a = new Animal(GAZELLE, q);
    a.assoiffee = 1.3;
    for (let s = 0; s < 240 && a.occupation !== 'boit'; s += 0.25) {
      const t = tableDe(u, a.marche.lieu, a.marche.cap, null, a);
      for (let k = 0; k < 5; k++) a.avancer(0.05, 0.05, IMMOBILE, plat, t, loisVie(u));
      if (s === 5) expect(lireAnimal(a, u).nom).toBe('Gazelle, elle cherche l’eau');
    }
    expect(a.occupation).toBe('boit');
    expect(a.souvenir).not.toBeNull();
    for (const c of lireAnimal(a, u).causes) { expect(c.texte).not.toMatch(/NaN|Infinity|undefined/); expect(u.registre.lois.has(c.loi), c.loi).toBe(true); }
  });
  it('les bases : un cap et son écart', () => {
    expect(capVers(1, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(ecart(-3, 3)).toBeCloseTo(2 * Math.PI - 6, 9);
    expect(loisSens(u)).toEqual(L);
  });
});
