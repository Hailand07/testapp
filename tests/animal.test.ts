import { describe, expect, it } from 'vitest';
import { Animal, auRepos, battementsRepos, eauParJour, GAZELLE, herbeParJour, lireAnimal, nourrit, parMetre, parOxygene, RIEN, type LoisVie, type Table } from '../src/univers/animal';
import { IMMOBILE, type Milieu, type Ordre } from '../src/univers/marche';
import { R0 } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';

const LOIS: LoisVie = { feu: 3.4, effort: 10.7, coeur: 241, digere: 8, soif: 0.075 };
const COURSE: Ordre = { est: 0, nord: 1, courir: true, sauter: false };
const PRE: Table = { herbe: 0.9, suc: 1.5, boire: false, T: 293, touffe: { part: 1, kilos: 1, loin: 0, cap: 0 } };
const plat = (plus: Partial<Milieu> = {}): Milieu => ({
  g: 9.81, R: R0, mu: 0.7, muGlace: 0.12, v0: 3, vent: [0, 0], troncs: () => [], sol: () => ({ h: 0, est: 0, nord: 0 }),
  eau: () => ({ niveau: -1e6, gelee: false, courant: [0, 0] }), ...plus,
});
const nee = () => new Animal(GAZELLE, { latitude: 0, longitude: 0 });
const vivre = (a: Animal, s: number, o = IMMOBILE, t: Table = RIEN, m = plat(), l = LOIS, h = 1) => { for (let i = 0; i < s * 30; i++) a.avancer(1 / 30, h / 30, o, m, t, l); return a; };

describe('les lois d’échelle, contre des mesures connues', () => {
  it('humain de 70 kg : environ 80 W au repos ; cheval de 500 kg : un cœur lent ; souris : un cœur très rapide', () => {
    expect(auRepos(70, LOIS)).toBeGreaterThan(70);
    expect(auRepos(70, LOIS)).toBeLessThan(95);
    expect(battementsRepos(500, LOIS)).toBeGreaterThan(35);
    expect(battementsRepos(500, LOIS)).toBeLessThan(60);
    expect(battementsRepos(0.03, LOIS)).toBeGreaterThan(500);
    expect(battementsRepos(20, LOIS)).toBeCloseTo(114, 0);
  });
  it('une gazelle mange 2 à 5 % de son poids par jour et perd autour d’un litre d’eau', () => {
    expect(herbeParJour(20, LOIS)).toBeGreaterThan(0.5);
    expect(herbeParJour(20, LOIS)).toBeLessThan(1);
    expect(eauParJour(20, 303, LOIS)).toBeGreaterThan(0.6);
    expect(eauParJour(20, 303, LOIS)).toBeLessThan(1.5);
  });
  it('une savane porte des centaines de gazelles par km², un désert presque aucune', () => {
    expect(nourrit(0.4, 20, LOIS)).toBeGreaterThan(100);
    expect(nourrit(0.4, 20, LOIS)).toBeLessThan(1000);
    expect(nourrit(0.001, 20, LOIS)).toBeLessThan(2);
  });
});

describe('la gazelle court, s’essouffle et souffle', () => {
  it('pleine course vers 80 km/h, puis l’oxygène la rattrape : elle tient un kilomètre, pas dix', () => {
    const a = nee();
    vivre(a, 10, COURSE);
    expect(a.marche.v[1]).toBeGreaterThan(20);
    vivre(a, 170, COURSE);
    expect(a.marche.v[1]).toBeLessThan(9);
    // Elle garde l'allure que son souffle peut tenir sans fin.
    expect(a.marche.v[1]).toBeGreaterThan(0.95 * (parOxygene(20) - auRepos(20, LOIS)) / parMetre(20, 9.81, LOIS));
    const x = a.marche.lieu.latitude * R0;
    expect(x).toBeGreaterThan(1000);
    expect(x).toBeLessThan(3000);
  });
  it('le cœur accélère à l’effort, reste haut le temps de rembourser, puis se calme', () => {
    const a = vivre(nee(), 5);
    expect(a.coeur).toBeCloseTo(114, 0);
    vivre(a, 30, COURSE);
    expect(a.coeur).toBeGreaterThan(240);
    expect(a.dette).toBeGreaterThan(0);
    vivre(a, 20);
    expect(a.coeur).toBeGreaterThan(130);
    vivre(a, 300);
    expect(a.coeur).toBeLessThan(120);
    expect(a.dette / 7e4).toBeLessThan(0.01);
  });
  it('pesanteur doublée : le mètre coûte le double, elle s’essouffle plus tôt ; au-delà de quatre fois, elle ne court plus', () => {
    expect(parMetre(20, 19.62, LOIS)).toBeCloseTo(2 * parMetre(20, 9.81, LOIS), 6);
    const fait = (g: number) => vivre(nee(), 120, COURSE, RIEN, plat({ g })).marche.lieu.latitude * R0;
    expect(fait(19.62)).toBeLessThan(0.7 * fait(9.81));
    expect(fait(45)).toBeLessThan(1);
  });
  it('elle saute plus haut que l’humain, et ne s’arrête pas net à 80 km/h', () => {
    const a = nee();
    let haut = 0;
    vivre(a, 1);
    a.avancer(1 / 30, 1 / 30, { ...IMMOBILE, sauter: true }, plat(), RIEN, LOIS);
    for (let i = 0; i < 60; i++) { a.avancer(1 / 30, 1 / 30, IMMOBILE, plat(), RIEN, LOIS); haut = Math.max(haut, a.marche.y); }
    expect(haut).toBeCloseTo((3 * GAZELLE.corps.elan) ** 2 / 19.62, 1);
    expect(haut).toBeGreaterThan(0.6);
    expect(haut).toBeLessThan(1);
    const b = vivre(nee(), 12, COURSE);
    vivre(b, 1);
    expect(b.marche.v[1]).toBeGreaterThan(10);
  });
  it('elle s’arrête au bord de l’eau profonde, même lancée', () => {
    const a = nee();
    const m = plat({ sol: (l) => ({ h: Math.min(0, 100 - l.latitude * R0) * 0.2, est: 0, nord: l.latitude * R0 > 100 ? -0.2 : 0 }), eau: () => ({ niveau: -0.5, gelee: false, courant: [0, 0] }) });
    let fond = 0;
    for (let i = 0; i < 900; i++) { a.avancer(1 / 30, 1 / 30, COURSE, m, RIEN, LOIS); fond = Math.max(fond, a.marche.trempe); }
    expect(a.marche.etat).not.toBe('nage');
  });
});

describe('la gazelle mange, boit, et peut mourir', () => {
  const jours = (a: Animal, n: number, t: Table, l = LOIS) => { for (let i = 0; i < n * 1440 && !a.mort; i++) a.avancer(1, 60, IMMOBILE, plat(), t, l); return a; };
  it('sur l’herbe, laissée seule, elle broute et se maintient ; une herbe fraîche suffit presque à boire', () => {
    const a = jours(nee(), 12, PRE);
    expect(a.mort).toBeNull();
    expect(a.energie).toBeGreaterThan(0.5 * GAZELLE.reserve);
  });
  it('sans herbe ni eau, elle meurt de soif en quelques jours ; avec de l’eau seule, de faim, plus tard', () => {
    const t = (a: Animal, table: Table) => { let n = 0; while (!a.mort && n < 100) { jours(a, 0.25, table); n += 0.25; } return n; };
    const [s, f] = [nee(), nee()];
    const ns = t(s, RIEN);
    const nf = t(f, { ...RIEN, boire: true });
    expect(s.mort).toBe('soif');
    expect(f.mort).toBe('faim');
    expect(ns).toBeGreaterThan(2);
    expect(ns).toBeLessThan(8);
    expect(nf).toBeGreaterThan(ns);
    vivre(s, 10);
    expect(s.coeur).toBe(0);
    const y = s.marche.lieu.latitude;
    vivre(s, 2, COURSE);
    expect(s.marche.lieu.latitude).toBe(y);
    s.naitre({ latitude: 0.1, longitude: 0 });
    expect([s.mort, s.coeur > 100]).toEqual([null, true]);
  });
  it('si l’herbe ne nourrit plus (loi changée), elle meurt de faim dans l’abondance', () => {
    const a = jours(nee(), 60, { ...PRE, boire: true }, { ...LOIS, digere: 0 });
    expect(a.mort).toBe('faim');
  });
  it('assoiffée au bord de l’eau, elle boit jusqu’à ne plus avoir soif, puis s’arrête', () => {
    const a = nee();
    a.assoiffee = 1.5;
    vivre(a, 10, IMMOBILE, { ...RIEN, boire: true });
    expect(a.occupation).toBe('boit');
    vivre(a, 40, IMMOBILE, { ...RIEN, boire: true });
    expect(a.assoiffee).toBeLessThan(0.05);
    expect(a.occupation).toBe('repos');
  });
  it('la course se paie : énergie et eau baissent plus vite', () => {
    const [a, b] = [vivre(nee(), 60), vivre(nee(), 60, COURSE)];
    expect(b.energie).toBeLessThan(a.energie);
    expect(b.assoiffee).toBeGreaterThan(a.assoiffee);
  });
});

it('l’œil explique la gazelle : chaque cause a sa loi', () => {
  const u = new Univers();
  const a = vivre(nee(), 3);
  const r = lireAnimal(a, u);
  expect(r.causes.length).toBeGreaterThan(4);
  for (const c of r.causes) {
    expect(u.registre.lois.has(c.loi), c.loi).toBe(true);
    expect(c.texte).not.toMatch(/NaN|undefined|Infinity|∞/);
  }
  a.mort = 'soif';
  expect(lireAnimal(a, u).nom).toContain('morte');
});
