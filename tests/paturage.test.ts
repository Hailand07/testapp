import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animal, choisir, GAZELLE, herbeParJour, loisVie, tableDe } from '../src/univers/animal';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { IMMOBILE, type Milieu } from '../src/univers/marche';
import { altitudesClimat } from '../src/univers/meteo';
import { cleTouffe, debout, duree, joursDeRepousse, Paturage, RAS, repousse, TOUFFE } from '../src/univers/paturage';
import { pleuvoir } from '../src/univers/pluie';
import { lireLieu } from '../src/univers/pourquoi';
import { R0, Relief } from '../src/univers/relief';
import { Univers, type Lieu } from '../src/univers/univers';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const eaux = new Eaux(lireGris('eaux'), JSON.parse(readFileSync('public/relief/eaux.json', 'utf8')));
let u: Univers;
const PRAIRIE: Lieu = { latitude: 7 * DEG, longitude: 22 * DEG };
const plat: Milieu = { g: 9.81, R: R0, mu: 0.7, muGlace: 0.12, v0: 3, vent: [0, 0], troncs: () => [], sol: () => ({ h: 0, est: 0, nord: 0 }), eau: () => ({ niveau: -1e6, gelee: false, courant: [0, 0] }) };
const neuf = () => { (u as { paturage: Paturage }).paturage = new Paturage(); return u.paturage; };
/** Fait passer des jours pour l'herbe seule. */
const laisser = (p: Paturage, jours: number, pas = 5) => { for (let k = 0; k < jours; k += pas) { u.age += pas / 365.25; p.avancer(u, 1e5); } };

beforeAll(async () => {
  await relief.charger();
  const g = relief.globes[0];
  u = new Univers();
  const p = pleuvoir(u.entree(altitudesClimat(g.t, g.l, g.h)));
  Object.assign(u, { pluies: p, relief, eaux, flots: eaux.couler(p) });
}, 60000);

describe('la loi de la repousse', () => {
  it('la solution exacte suit la loi, et deux petits pas valent un grand', () => {
    const [f, v, h] = [0.3, 1e-7, 1];
    expect((repousse(f, v, h * 1000) - f) / 1000).toBeCloseTo(4 * v * f * (1 - f), 10);
    expect(repousse(repousse(f, v, 3e6), v, 4e6)).toBeCloseTo(repousse(f, v, 7e6), 12);
    expect(repousse(0.2, v, duree(0.2, 0.8, v))).toBeCloseTo(0.8, 9);
    expect(repousse(0.4, 0, 1e9)).toBe(0.4);
  });
  it('à cent pour cent, l’herbe ne refait jamais plus que ce que la lumière donne', () => {
    for (const pousse of [0.1, 0.65, 1.5]) for (let f = 0.05; f < 1; f += 0.05) {
      const parAn = (repousse(f, pousse / debout(pousse), 1e-4) - f) / 1e-4;
      expect(parAn * debout(pousse)).toBeLessThanOrEqual(pousse * 1.001);
    }
  });
  it('à moitié broutée elle repousse le plus vite ; rase ou presque haute, lentement', () => {
    const g = (f: number) => repousse(f, 1e-8, 1e5) - f;
    expect(g(0.5)).toBeGreaterThan(g(0.1));
    expect(g(0.5)).toBeGreaterThan(g(0.9));
  });
  it('une prairie rasée met des mois à se refaire ; sans l’élan, jamais', () => {
    const v = u.vert(PRAIRIE)!;
    const j = joursDeRepousse(v, 100);
    expect(j).toBeGreaterThan(60);
    expect(j).toBeLessThan(365);
    expect(joursDeRepousse(v, 200)).toBeCloseTo(j / 2, 6);
    expect(joursDeRepousse(v, 0)).toBe(Infinity);
  });
});

describe('les touffes', () => {
  it('même place à chaque lecture, autant que la part d’herbe le dit, sans trou au méridien', () => {
    const p = neuf();
    const v = u.vert(PRAIRIE)!;
    const l = p.autour(u, PRAIRIE, 12, v);
    expect(l.map((x) => x.cle)).toEqual(p.autour(u, PRAIRIE, 12, v).map((x) => x.cle));
    expect(l.length / ((Math.PI * 144) / TOUFFE ** 2)).toBeCloseTo(v.herbe, 1);
    expect(new Set(l.map((x) => x.cle)).size).toBe(l.length);
    for (const lo of [0, Math.PI, -Math.PI + 1e-8]) expect(p.autour(u, { latitude: 7 * DEG, longitude: lo }, 6, v).length).toBeGreaterThan(120);
    expect(Number.isSafeInteger(cleTouffe(1.3e7, 6e7))).toBe(true);
  });
  it('on ne prend pas plus que ce qu’elle a, et ce qu’on prend lui manque exactement', () => {
    const p = neuf();
    const t = p.autour(u, PRAIRIE, 2)[0];
    expect(p.brouter(u, t, 0.02)).toBeCloseTo(0.02, 9);
    expect(1 - p.reste(t.cle)).toBeCloseTo(0.02 / (debout(u.vert(t.lieu)!.pousse) * TOUFFE ** 2), 6);
    p.brouter(u, t, 5);
    expect(p.reste(t.cle)).toBeCloseTo(RAS, 6);
    expect(p.brouter(u, t, 5)).toBe(0);
    expect(p.nombre).toBe(1);
  });
  it('un an plus tard, elle est haute et on l’oublie ; qu’on ait regardé ou non', () => {
    const p = neuf();
    const l = p.autour(u, PRAIRIE, 2);
    l.forEach((t) => p.brouter(u, t, 5));
    laisser(p, 40);
    const milieu = p.nombre && p.etat(u, PRAIRIE)!.reste;
    expect(milieu).toBeGreaterThan(RAS);
    expect(milieu).toBeLessThan(0.9);
    laisser(p, 700, 350);
    expect(p.nombre).toBe(0);
  });
  it('si la plante ne sait plus reprendre, le pré reste ras', () => {
    const p = neuf();
    const t = p.autour(u, PRAIRIE, 2)[0];
    u.registre.changer('repousse', 0);
    p.brouter(u, t, 5);
    laisser(p, 300, 50);
    expect(p.reste(t.cle)).toBeCloseTo(RAS, 6);
    u.registre.retablir();
  });
  it('l’œil le dit, avec sa loi', () => {
    const p = neuf();
    expect(lireLieu(u, PRAIRIE)!.causes.some((c) => c.loi === 'repousse')).toBe(false);
    p.autour(u, PRAIRIE, 2).forEach((t) => p.brouter(u, t, 0.05));
    const c = lireLieu(u, PRAIRIE)!.causes.find((x) => x.loi === 'repousse')!;
    expect(c.texte).toMatch(/Broutée, il en reste \d+ %/);
    expect(c.texte).not.toMatch(/NaN|Infinity|∞/);
  });
});

describe('la gazelle et son herbe', () => {
  /** Laissée seule dans la prairie, `h` heures de l'horloge du monde. */
  const paitre = (a: Animal, h: number) => {
    let mange = 0;
    for (let s = 0; s < h * 60; s += 0.25) {
      const t = tableDe(u, a.marche.lieu, a.marche.cap);
      for (let k = 0; k < 5; k++) {
        a.avancer(0.05, 3, IMMOBILE, plat, t, loisVie(u));
        if (t.visee) mange += u.paturage.brouter(u, t.visee, a.bouchee);
        if (t.touffe) t.touffe.kilos -= a.bouchee;
      }
    }
    return mange;
  };
  it('elle va de touffe en touffe : l’herbe perd ce que la panse gagne, et le pré n’est pas rasé au pied', () => {
    const p = neuf();
    const a = new Animal(GAZELLE, PRAIRIE);
    a.panse = 0;
    const mange = paitre(a, 2.5);
    expect(p.nombre).toBeGreaterThan(2);
    expect(mange).toBeGreaterThan(0.25);
    const manque = p.autour(u, a.marche.lieu, 60).reduce((s, t) => s + (1 - p.reste(t.cle)) * debout(u.vert(t.lieu)!.pousse) * TOUFFE ** 2, 0);
    expect(manque).toBeCloseTo(mange, 2);
    expect(mange).toBeLessThan(herbeParJour(20, loisVie(u)));
  });
  it('elle préfère la touffe haute, mais pas au bout du monde ; rien à brouter, rien à viser', () => {
    const t = (e: number, n: number, part: number) => ({ cle: e * 100 + n, lieu: PRAIRIE, part, kilos: part, e, n });
    // Cap 0 : vers le sud.
    expect(choisir([t(0, -0.5, 0.1), t(0, -1.2, 1)], 0)!.touffe.part).toBe(1);
    expect(choisir([t(0, -0.5, 0.7), t(0, -3, 1)], 0)!.touffe.part).toBe(0.7);
    expect(choisir([t(0, -0.5, 0)], 0)).toBeNull();
    expect(choisir([], 0)).toBeNull();
  });
  it('dix gazelles l’une après l’autre sur le même petit pré : il s’épuise, la dernière mange moins', () => {
    const p = neuf();
    // Un pré de trois mètres : dehors, tout est déjà ras.
    p.autour(u, PRAIRIE, 40).filter((t) => Math.hypot(t.e, t.n) > 1.6).forEach((t) => p.brouter(u, t, 5));
    const m = Array.from({ length: 10 }).map(() => { const a = new Animal(GAZELLE, PRAIRIE); a.panse = 0; return paitre(a, 1); });
    expect(m[9]).toBeLessThan(m[0] * 0.5);
  });
});
