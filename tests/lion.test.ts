import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animal, GAZELLE, lireAnimal, loisVie } from '../src/univers/animal';
import { boite, guerir, litres, loisPlaies, percer, plaie, saigner } from '../src/univers/blessures';
import { CHANCE, Clan, Lion, LIONNE, lireLion } from '../src/univers/lion';
import { Paturage } from '../src/univers/paturage';
import { Troupeau } from '../src/univers/troupeau';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { avance, IMMOBILE, type Milieu } from '../src/univers/marche';
import { altitudesClimat } from '../src/univers/meteo';
import { pleuvoir } from '../src/univers/pluie';
import { R0, Relief } from '../src/univers/relief';
import { airIci, loisSens } from '../src/univers/sens';
import { Homme } from '../src/univers/homme';
import { HUMAIN, Marche } from '../src/univers/marche';
import { Vivant } from '../src/marcheur/humain';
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

const plat: Milieu = { g: 9.81, R: R0, mu: 0.7, muGlace: 0.12, v0: 3, vent: [0, 0], troncs: () => [], sol: () => ({ h: 0, est: 0, nord: 0 }), eau: () => ({ niveau: -1e6, gelee: false, courant: [0, 0] }) };

const PRAIRIE: Lieu = { latitude: 7 * DEG, longitude: 22 * DEG };

/** Une chasse jouée corps contre corps, sans personne pour mener. */
function monde(graine: number, lions: number, de: number, cap = graine * 2.4) {
  u.registre.retablir();
  Object.assign(u, { paturage: new Paturage(), defile: false });
  const t = new Troupeau(PRAIRIE, R0, graine, 12);
  t.plafond = Infinity;
  const c = new Clan(t, R0, graine * 77 + 5);
  c.fonder(avance(PRAIRIE, de * Math.sin(cap), de * Math.cos(cap), R0));
  c.betes = c.betes.slice(0, lions);
  let T = 0;
  const pas = (dt = 0.05) => {
    const pres = [...t.betes, ...c.betes];
    const [l, air, sens] = [loisVie(u), airIci(u, PRAIRIE), loisSens(u)];
    for (const a of pres) {
      const table = a instanceof Lion ? c.lire(u, a, T, null, pres, air, sens) : { ...t.lire(u, a, T, c.pour(a, pres, 15), t.betes).table, eau: null };
      a.avancer(dt, dt, IMMOBILE, { ...plat, vent: air.vent }, table, l);
    }
    c.corps(u, dt, pres);
    T += dt;
  };
  return { t, c, pas };
}
/** Une lionne tient une gazelle à la gorge. */
function prise(graine = 3) {
  const m = monde(graine, 1, 500);
  const [a, b] = [m.c.betes[0], m.t.betes[0]];
  b.vie.age = 3; b.grandir();
  b.marche.poser(avance(a.marche.lieu, 0.8, 0, R0));
  [a.tient, b.tenue] = [b, a];
  return { ...m, a, b };
}
const jour = () => { for (let i = 0; i < 300 && u.hauteurSoleil(PRAIRIE) < 0.5; i++) u.avancer(600); };

describe('les blessures', () => {
  it('½ m v² = force × profondeur : deux fois plus vite, quatre fois plus profond, jamais plus que la pointe', () => {
    expect(percer(50, 2500, 1)).toBeCloseTo(0.02, 12);
    expect(percer(200, 2500, 1) / percer(50, 2500, 1)).toBeCloseTo(4, 12);
    expect(percer(1e6, 2500, 0.04)).toBe(0.04);
  });
  it('le sang coule de moins en moins ; en un pas ou en mille, la perte est la même', () => {
    const l = { chair: 2500, fatal: 0.4, caille: 60 };
    const perte = (n: number) => { const x = { plaies: [plaie('croupe', 0.03)], sang: 1 }; for (let i = 0; i < n; i++) saigner(x, 20, 300 / n, l); return 1 - x.sang; };
    expect(perte(1)).toBeCloseTo(perte(1000), 9);
    expect(perte(1)).toBeGreaterThan(0.02);
    expect(litres(70)).toBeCloseTo(4.9, 9);
    // Sans caillot, la même plaie finit par tuer.
    const x = { plaies: [plaie('croupe', 0.03)], sang: 1 };
    saigner(x, 20, 3600 * 6, { ...l, caille: 1e6 });
    expect(x.sang).toBeLessThan(0.6);
  });
  it('une plaie ralentit, puis se ferme en quelques semaines ; une petite griffure ne tue pas', () => {
    const x = { plaies: [plaie('croupe', 0.05)], sang: 0.8 };
    expect(boite(x.plaies)).toBeCloseTo(0.5, 9);
    guerir(x, 60);
    expect(x.plaies.length).toBe(0);
    expect(x.sang).toBeGreaterThan(0.99);
    const g = new Animal(GAZELLE, PRAIRIE);
    const avant = g.limite(9.81, loisVie(u));
    g.blesser('croupe', 60, 0.04, loisPlaies(u));
    expect(g.limite(9.81, loisVie(u))).toBeLessThan(avant);
    for (let i = 0; i < 600; i++) g.reposer(1 / 86400, loisVie(u));
    expect(g.sang).toBeGreaterThan(0.9);
  });
});

describe('le lion', () => {
  it('au départ il gagne sur elle ; à pleine course, elle gagne sur lui', () => {
    expect(LIONNE.corps.poussee).toBeGreaterThan(1.5 * GAZELLE.corps.poussee);
    expect(GAZELLE.corps.course).toBeGreaterThan(1.3 * LIONNE.corps.course);
  });
  it('la prise : la même force sur les deux corps, en sens contraire ; sans air, elle meurt en une à quatre minutes', () => {
    jour();
    const { a, b, c, t, pas } = prise();
    let [ecart, s] = [0, 0];
    for (; s < 6000 && !b.mort; s++) {
      pas();
      const [f, g] = [b.marche.tire, a.marche.tire];
      if (f && g) for (const i of [0, 1]) ecart = Math.max(ecart, Math.abs(f[i] * b.espece.corps.masse + g[i] * a.espece.corps.masse));
    }
    expect(ecart).toBeLessThan(1e-6);
    expect(b.mort).toBe('etouffee');
    expect(s * 0.05).toBeGreaterThan(60);
    expect(s * 0.05).toBeLessThan(240);
    // Puis elle mange, et ce qu'elle prend manque à la carcasse.
    const [avant, chair] = [a.panse, b.viande];
    expect(chair).toBeCloseTo(0.6 * b.espece.corps.masse, 6);
    for (let i = 0; i < 2400; i++) pas();
    expect(a.occupation).toBe('mange');
    expect(a.panse - avant).toBeGreaterThan(0.1);
    expect(a.panse - avant).toBeCloseTo(chair - b.viande, 1);
    expect(c.prises).toBe(1);
    expect(t.morts.lion).toBe(1);
  }, 30000);
  it('sans lui, elle respire de nouveau : lâchée, elle vit', () => {
    const { a, b, pas } = prise(4);
    for (let i = 0; i < 600; i++) pas();
    a.lacher();
    a.mourir('faim');
    for (let i = 0; i < 1200; i++) pas();
    expect(b.mort).toBe(null);
    expect(b.tenue).toBe(null);
    expect(b.haleine).toBeGreaterThan(0.5);
  });
  it('jouées corps contre corps, des chasses réussissent et d’autres échouent, sans que rien ne le décide d’avance', () => {
    jour();
    let [prises, n] = [0, 0];
    for (let g = 41; g <= 50; g++, n++) {
      const m = monde(g, 2, 60 + 10 * (g % 5));
      for (let k = 0; k < 5000 && !m.t.betes.some((b) => b.mort); k++) m.pas();
      if (m.t.betes.some((b) => b.mort)) prises++;
      for (const b of [...m.t.betes, ...m.c.betes]) expect(Number.isFinite(b.marche.lieu.longitude + b.haleine + b.energie)).toBe(true);
    }
    expect(prises).toBeGreaterThan(0);
    expect(prises).toBeLessThan(0.7 * n);
    expect(CHANCE).toBeCloseTo(9 / 66, 2);
  }, 60000);
  it('un lion plus rapide change son corps aussitôt ; revenue, la loi le lui rend', () => {
    const { c } = monde(5, 4, 80);
    const [a] = c.betes;
    const v = a.espece.corps.course;
    u.registre.changer('lionVite', 30);
    c.accorder(u);
    expect(a.espece.corps.course).toBeCloseTo(2 * v, 9);
    u.registre.retablir();
    c.accorder(u);
    expect(a.espece.corps.course).toBeCloseTo(v, 9);
  });
});

describe('le clan', () => {
  const vivre = (ans: number, graine: number, gibier = true) => {
    u.registre.retablir();
    Object.assign(u, { paturage: new Paturage(), defile: true });
    const age = u.age;
    const t = new Troupeau(PRAIRIE, R0, graine);
    t.plafond = Infinity;
    const c = new Clan(t, R0, graine * 31 + 1);
    c.fonder(PRAIRIE);
    if (!gibier) t.betes = [];
    t.eveille = true;
    t.avancer(u);
    const n: number[] = [];
    for (let k = 0; k < ans * 73; k++) { u.age += 1 / 73; if (gibier) t.avancer(u); else c.journees(u, 5, new Set(), 0); if (k % 73 === 72) n.push(c.vivants.length); }
    Object.assign(u, { age, defile: false });
    return { t, c, n };
  };
  it('sans proie, il s’éteint en quelques semaines', () => {
    const { c } = vivre(0.5, 1, false);
    expect(c.vivants.length).toBe(0);
    expect(c.morts.faim).toBe(4);
  });
  it('vingt-cinq ans : les prises fixent sa taille, le troupeau tient, et personne n’apparaît ni ne disparaît', () => {
    const { t, c, n } = vivre(25, 2);
    expect(Math.max(...n)).toBeGreaterThan(4);
    expect(Math.max(...n)).toBeLessThan(60);
    expect(t.vivantes.length).toBeGreaterThan(3);
    expect(t.morts.lion).toBeGreaterThan(5);
    expect(12 + t.naissances - t.morts.faim - t.morts.soif - t.morts.age - t.morts.lion - t.morts.homme).toBe(t.vivantes.length);
    const m = c.morts;
    expect(4 + c.naissances - m.faim - m.soif - m.age - m.blessure - c.partis + c.venus - c.alles).toBe(c.vivants.length + c.errants.length);
    for (const a of c.vivants) {
      const x = lireLion(a, u, c);
      expect(x.causes.every((y) => u.registre.lois.has(y.loi) && !/NaN|Infinity|undefined/.test(y.texte))).toBe(true);
    }
    expect(lireAnimal(t.vivantes[0], u, t).causes.length).toBeGreaterThan(5);
  }, 30000);
});

describe('le lion et l’humain', () => {
  /** Un humain sans défense, immobile ; combien de secondes avant la prise, `Infinity` s'il n'est pas attaqué. */
  function attente(o: { graine?: number; panse?: number; feu?: boolean; lions?: number; fixe?: boolean; max?: number }): number {
    const m = monde(o.graine ?? 1, o.lions ?? 1, 30), h = new Homme(new Marche(PRAIRIE, HUMAIN)), v = new Vivant(65, 0.01);
    for (const a of m.c.betes) { a.panse = (o.panse ?? 0) * a.espece.panse; a.energie = 0.4 * a.espece.reserve; }
    const rien = { e: 0, n: 0, v: [0, 0] as [number, number], taille: 1.7 };
    let T = 0;
    for (; T < (o.max ?? 240); T += 0.05) {
      const [l, air, sens] = [loisVie(u), airIci(u, PRAIRIE), loisSens(u)], pres = [...m.c.betes, h];
      h.suivre(v, !!o.feu);
      const [e, n] = m.t.entre(h, m.c.betes[0].marche.lieu), vers = Math.atan2(e, -n);
      h.marche.cap = o.fixe ? vers : vers + Math.PI;
      for (const a of m.c.betes) { const [x, y] = m.t.entre(a, h.marche.lieu); a.avancer(0.05, 0.05, IMMOBILE, { ...plat, vent: air.vent }, m.c.lire(u, a, T, { ...rien, e: x, n: y }, pres, air, sens), l); }
      m.c.corps(u, 0.05, pres);
      if (h.tenue) return T;
    }
    return Infinity;
  }
  it('affamé, il attaque celui qui lui tourne le dos', () => { jour(); const l = [1, 2, 3, 4].map((graine) => attente({ graine })); expect(l.filter((t) => t < 240).length).toBeGreaterThan(2); });
  it('fixé des yeux, il se fige ; repu, ou près d’un feu, il laisse l’humain', () => {
    jour();
    expect(attente({ fixe: true, max: 90 })).toBe(Infinity);
    expect(attente({ panse: 0.6, max: 90 })).toBe(Infinity);
    expect(attente({ feu: true, max: 90 })).toBe(Infinity);
  });
});

describe('les départs', () => {
  it('un jeune mâle qui aurait deux raisons de partir le même jour ne part qu’une fois', () => {
    const { c } = monde(5, 4, 500);
    for (const [k, age] of [[0, 6], [1, 3.5]] as const) { c.betes[k].vie.sexe = 'm'; c.betes[k].vie.age = age; }
    c.betes = c.betes.slice(0, 2);
    const p = c as unknown as { al: () => number; passages(h: number): void };
    let n = 0; p.al = () => (n++ < 3 ? 0 : 0.999999);
    const tous = [...c.betes]; p.passages(1);
    const la = [...c.betes, ...c.errants];
    expect(new Set(la).size).toBe(la.length); expect(la.length).toBe(tous.length);
  });
});
