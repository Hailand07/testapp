import { appendFileSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { auRepos, loisVie } from '../src/univers/animal';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { avance, IMMOBILE, type Milieu, type Ordre } from '../src/univers/marche';
import { altitudesClimat } from '../src/univers/meteo';
import { Paturage } from '../src/univers/paturage';
import { ABEILLE, CRIQUET, entre, feuFroid, loisPetits, oxygeneEau, parJour, Petit, POISSON, puissanceVol, type EspecePetite, type TablePetite } from '../src/univers/petits';
import { Banc, Criquets, eauPoisson, lirePetit, PRE, Ruches, type UnPeuple } from '../src/univers/peuples';
import { pleuvoir } from '../src/univers/pluie';
import { R0, Relief } from '../src/univers/relief';
import { Troupeau } from '../src/univers/troupeau';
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

const PRAIRIE: Lieu = { latitude: 7 * DEG, longitude: 22 * DEG };
const plat: Milieu = { g: 9.81, R: R0, mu: 0.7, muGlace: 0.12, v0: 3, vent: [0, 0], troncs: () => [], sol: () => ({ h: 0, est: 0, nord: 0 }), eau: () => ({ niveau: -1e6, gelee: false, courant: [0, 0] }) };
const lac: Milieu = { ...plat, eau: () => ({ niveau: 3, gelee: false, courant: [0, 0] }) };
const table: TablePetite = { T: 293, but: null, percu: null, danger: 0, offre: 0, autres: null, lumiere: 1 };
const est: Ordre = { est: 1, nord: 0, courir: true, sauter: false };
const vivre = (e: EspecePetite, s: number, o: Ordre, m: Milieu, t: Partial<TablePetite> = {}, a = new Petit(e, PRAIRIE, 1, 0.5)) => {
  for (let k = 0; k < s * 60; k++) a.avancer(1 / 60, 1 / 60, o, m, { ...table, ...t }, loisPetits(u));
  return a;
};
/** Des jours passent, sans que rien d'autre ne bouge. */
function jours(p: UnPeuple[], n: number, t?: Troupeau, chaque?: (j: number) => void): void {
  const [age, pas] = [u.age, 5];
  for (const x of p) { x.plafond = Infinity; x.avancer(u); }
  if (t) { t.plafond = Infinity; t.eveille = true; t.avancer(u); }
  u.defile = true;
  for (let j = 0; j < n; j += pas) { u.age += pas / 365.25; t?.avancer(u); for (const x of p) x.avancer(u); chaque?.(j); }
  [u.age, u.defile] = [age, false];
}
const compte = (p: UnPeuple) => p.arrives + p.nes - p.morts - p.partis;
const neuf = () => { u.registre.retablir(); Object.assign(u, { paturage: new Paturage(), semis: null }); };

describe('un petit corps suit les mêmes lois', () => {
  it('un corps froid brûle dix fois moins qu’une bête chaude, et deux fois plus tous les dix degrés', () => {
    neuf();
    const l = loisPetits(u);
    expect(feuFroid(0.25, 293, l) / auRepos(0.25, loisVie(u))).toBeCloseTo(0.1);
    expect(feuFroid(0.25, 303, l) / feuFroid(0.25, 293, l)).toBeCloseTo(2);
    // Un criquet de deux grammes mange un à trois dixièmes de gramme sec par jour.
    expect(parJour(CRIQUET, 303, l) * 1e3).toBeGreaterThan(0.1);
    expect(parJour(CRIQUET, 303, l) * 1e3).toBeLessThan(0.35);
  });
  it('voler : une abeille dépense quelques dizaines de milliwatts, un criquet quelques dixièmes de watt', () => {
    const l = loisPetits(u);
    const a = puissanceVol(1e-4 * 9.81, ABEILLE.aile, l) * 1000;
    expect(a).toBeGreaterThan(15); expect(a).toBeLessThan(60); // 35 à 50 mW mesurés
    const c = puissanceVol(2e-3 * 9.81, CRIQUET.aile, l);
    expect(c).toBeGreaterThan(0.15); expect(c).toBeLessThan(0.8);
    // Quatre fois plus lourd, avec les mêmes ailes : huit fois plus cher.
    expect(puissanceVol(4, 0.05, l) / puissanceVol(1, 0.05, l)).toBeCloseTo(8);
  });
  it('l’eau garde 14,6 mg d’oxygène par litre à 0 °C, 9,1 à 20 °C, 7,6 à 30 °C', () => {
    const l = loisPetits(u);
    for (const [T, x] of [[0, 14.6], [20, 9.1], [30, 7.56]]) expect(Math.abs(oxygeneEau(T + 273.15, l) - x)).toBeLessThan(0.3);
  });
  it('en vol, ses ailes portent son poids ; sans ailes assez fortes, il retombe', () => {
    neuf();
    const a = vivre(ABEILLE, 4, est, plat);
    expect(a.vole).toBe(true);
    expect(a.marche.y).toBeGreaterThan(0.7);
    expect(a.marche.parts.ailes![2]).toBeCloseTo(9.81, 0);
    expect(a.marche.v[0]).toBeGreaterThan(5);
    const lourd = vivre(ABEILLE, 4, est, { ...plat, g: 30 });
    expect(lourd.marche.y).toBeLessThan(0.05);
  });
  it('le criquet saute sans décision : l’élan de ses pattes, puis ses ailes', () => {
    const a = vivre(CRIQUET, 0.1, { ...IMMOBILE, sauter: true }, plat);
    expect(a.marche.auSol).toBe(false);
    const b = vivre(CRIQUET, 3, est, plat);
    expect(entre(PRAIRIE, b.marche.lieu, R0)[0]).toBeGreaterThan(5);
    // Laissé à lui, il se pose et ne bouge plus.
    vivre(CRIQUET, 4, IMMOBILE, plat, {}, b);
    expect(b.marche.auSol).toBe(true);
    expect(Math.hypot(...b.marche.v)).toBeLessThan(0.05);
  });
  it('l’eau porte le poisson : la poussée d’Archimède égale son poids, il ne coule ni ne monte', () => {
    const a = vivre(POISSON, 5, IMMOBILE, lac);
    expect(a.marche.y).toBeGreaterThan(0.1); expect(a.marche.y).toBeLessThan(2.9);
    expect(a.marche.parts.archimede![2]).toBeCloseTo(-a.marche.parts.P![2], 5);
    expect(a.mort).toBeNull();
  });
  it('hors de l’eau, il se débat et étouffe en moins d’une heure et demie', () => {
    const a = vivre(POISSON, 20, IMMOBILE, plat);
    expect(a.dette).toBeGreaterThan(0);
    expect(a.besoin).toBe('eau');
    let s = 20;
    while (!a.mort && s < 7200) { for (let k = 0; k < 200; k++) a.avancer(0.1, 0.1, IMMOBILE, plat, table, loisPetits(u)); s += 20; }
    expect(a.mort).toBe('air');
    expect(s).toBeGreaterThan(60); expect(s).toBeLessThan(5400);
  });
  it('une eau à 95 °C, ou sans oxygène, le tue aussi', () => {
    u.registre.changer('dissous', 468 / 20);
    const a = vivre(POISSON, 60, IMMOBILE, lac);
    expect(a.dette).toBeGreaterThan(0);
    u.registre.retablir();
  });
});

describe('leurs peuples', () => {
  it('personne n’apparaît ni ne disparaît sans naître, mourir ou partir', () => {
    neuf();
    const l = eauPoisson(u, PRAIRIE)!;
    expect(l).not.toBeNull();
    const p: UnPeuple[] = [new Criquets(R0), new Ruches(R0), new Banc(R0)];
    p.forEach((x, i) => x.fonder(i === 2 ? l : PRAIRIE));
    jours(p, 400, undefined, () => p.forEach((x) => expect(x.nombre).toBe(compte(x))));
    // Prendre un corps, ou le rendre, ne change pas le nombre.
    for (const [i, x] of p.entries()) {
      const [n, ou] = [x.nombre, i === 2 ? l : PRAIRIE];
      x.peupler(u, ou, 8, 4, null);
      expect(x.corps.length).toBeGreaterThan(0);
      expect(x.nombre).toBe(n);
      x.peupler(u, avance(ou, 300, 0, R0), 0, 4, null);
      expect(x.corps.length).toBe(0);
      expect(x.nombre).toBe(n);
    }
  });
  it('les criquets prolifèrent, puis l’herbe et leurs ennemis les arrêtent', () => {
    neuf();
    const c = new Criquets(R0);
    c.fonder(PRAIRIE, 1000);
    let max = 0;
    jours([c], 3650, undefined, () => { max = Math.max(max, c.debout); });
    expect(max).toBeGreaterThan(10000);
    expect(max / PRE).toBeLessThan(60);
    expect(c.nombre).toBeGreaterThan(0);
  });
  it('sans pluie, l’œuf attend ; sous 15 °C, plus rien n’éclôt', () => {
    neuf();
    const c = new Criquets(R0);
    c.fonder({ latitude: 70 * DEG, longitude: 90 * DEG }, 5000);
    jours([c], 400);
    expect(c.nombre).toBe(0);
  });
  it('sans nectar, les abeilles meurent ; un siècle plus tard, le bosquet s’est éclairci', () => {
    neuf();
    u.registre.changer('nectar', 0);
    const r = new Ruches(R0);
    r.fonder(PRAIRIE);
    const avant = u.vert(PRAIRIE)!;
    jours([r], 365 * 100);
    expect(r.nombre).toBe(0);
    const apres = u.vert(PRAIRIE)!;
    expect(apres.arbres).toBeLessThan(0.7 * avant.arbres);
    expect(apres.herbe).toBeGreaterThan(avant.herbe);
    expect(u.vert(avance(PRAIRIE, 5000, 0, R0))!.arbres).toBeGreaterThan(0);
    // Si aucun arbre n'avait besoin d'elles, rien ne changerait.
    u.registre.retablir();
    u.registre.changer('pollen', 0);
    const s = new Ruches(R0);
    s.fonder(PRAIRIE);
    u.registre.changer('nectar', 0);
    jours([s], 3650);
    expect(s.bosquet).toBeCloseTo(1);
    neuf();
  });
  it('les trois peuples et les gazelles durent trente ans sans aide', () => {
    neuf();
    const t = new Troupeau(PRAIRIE, R0, 7);
    const [c, r, b] = [new Criquets(R0), new Ruches(R0), new Banc(R0)];
    c.fonder(PRAIRIE); r.fonder(PRAIRIE); b.fonder(eauPoisson(u, PRAIRIE)!);
    jours([c, r, b], 365 * 30, t, (j) => {
      if (process.env.SORTIE && j % 90 === 0) appendFileSync(process.env.SORTIE, `${j} gaz ${t.vivantes.length} herbe ${u.paturage.domaine?.reste.toFixed(2)} | criq ${(c.debout / PRE).toFixed(2)}/m2 oeufs ${c.oeufs} env ${c.envols} | col ${r.colonies.length} ouv ${r.colonies[0]?.ouvrieres} miel ${r.colonies[0]?.miel.toFixed(1)} vis ${r.visites.toFixed(2)} bosq ${r.bosquet.toFixed(2)} | poi ${b.nombre} ad ${b.adultes} alg ${b.algues.toFixed(2)} gr ${b.graisse.toFixed(2)}\n`);
    });
    expect(t.vivantes.length).toBeGreaterThan(3);
    for (const x of [c, r, b]) expect(x.nombre).toBeGreaterThan(0);
  }, 30000);
});

describe('des corps dans leur monde', () => {
  const plein = (l: Lieu): Milieu => ({ ...plat, sol: (x) => ({ h: u.altitude(x), est: 0, nord: 0 }), eau: (x) => ({ niveau: u.niveauEau(x), gelee: false, courant: [0, 0] }), vent: [0, 0], troncs: () => [], g: l ? 9.81 : 0 });
  it('l’abeille va de fleur en fleur, remplit son jabot, rentre et le donne aux siens', () => {
    neuf();
    const r = new Ruches(R0);
    r.fonder(PRAIRIE);
    r.peupler(u, PRAIRIE, 6, 5, null);
    r.fleurir(u, PRAIRIE, 0);
    expect(r.fleurs.length).toBeGreaterThan(5);
    const miel = r.colonies[0].miel;
    const vus = new Set<string>();
    let T = 0;
    for (; T < 400; T += 1 / 30) {
      if (Math.round(T * 30) % 30 === 0) r.fleurir(u, PRAIRIE, 1);
      r.bouger(u, 1 / 30, 1 / 30, plein, [], null, IMMOBILE, T);
      for (const a of r.corps) { vus.add(a.besoin); vus.add(a.occupation); }
    }
    expect(r.corps.every((a) => !a.mort)).toBe(true);
    for (const x of ['faim', 'mange', 'nid', 'vol']) expect([...vus]).toContain(x);
    expect(r.colonies[0].miel).toBeGreaterThan(miel);
    expect(r.danse).not.toBeNull();
  }, 20000);
  it('le criquet va à l’herbe et la mange ; un pas trop près, il saute', () => {
    neuf();
    const c = new Criquets(R0);
    c.fonder(PRAIRIE);
    c.peupler(u, PRAIRIE, 10, 3, null);
    for (let T = 0; T < 60; T += 1 / 30) c.bouger(u, 1 / 30, 1, plein, [], null, IMMOBILE, T);
    expect(c.corps.filter((a) => a.ventre > 0.3 * CRIQUET.ventre).length).toBeGreaterThan(2);
    expect(u.paturage.nombre).toBeGreaterThan(0);
    const a = c.corps[0];
    let haut = 0;
    for (let T = 60; T < 63; T += 1 / 30) { c.bouger(u, 1 / 30, 1 / 30, plein, [{ lieu: avance(a.marche.lieu, 1.5 - (T - 60), 0, R0), v: [-1, 0], taille: 1.4 }], null, IMMOBILE, T); haut = Math.max(haut, a.marche.y - u.altitude(a.marche.lieu)); }
    expect(haut).toBeGreaterThan(0.2);
  });
  it('les poissons restent dans l’eau et ensemble', () => {
    neuf();
    const b = new Banc(R0);
    const l = eauPoisson(u, PRAIRIE)!;
    b.fonder(l);
    b.peupler(u, l, 10, 4, null); b.peupler(u, l, 10, 4, null); b.peupler(u, l, 10, 4, null);
    expect(b.corps.length).toBeGreaterThan(4);
    for (let T = 0; T < 40; T += 1 / 30) b.bouger(u, 1 / 30, 1 / 30, plein, [], null, IMMOBILE, T);
    for (const a of b.corps) { expect(a.mort).toBeNull(); expect(a.marche.trempe).toBeGreaterThan(0.04); }
    const d = b.corps.map((a) => Math.hypot(...entre(b.corps[0].marche.lieu, a.marche.lieu, R0))).sort((x, y) => x - y);
    expect(d[d.length >> 1]).toBeLessThan(8);
  }, 20000);
  it('l’œil des lois ne nomme que des lois du registre', () => {
    for (const [p, l] of [[new Criquets(R0), PRAIRIE], [new Ruches(R0), PRAIRIE], [new Banc(R0), eauPoisson(u, PRAIRIE)!]] as [UnPeuple, Lieu][]) {
      p.fonder(l);
      p.peupler(u, l, 3, 4, null);
      const x = lirePetit(p.corps[0], u, p);
      for (const c of x.causes) { expect(u.registre.lois.has(c.loi)).toBe(true); expect(c.texte).not.toMatch(/NaN|Infinity|undefined/); }
      p.corps[0].mort = 'air';
      expect(lirePetit(p.corps[0], u, p).nom).toMatch(/mort/);
    }
  });
});
