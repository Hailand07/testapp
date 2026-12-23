import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animal, GAZELLE, lireAnimal, loisVie, nourrit, RIEN, type Table } from '../src/univers/animal';
import { corpsDe, croissance, heriter, NEUTRE, risque } from '../src/univers/lignee';
import { Paturage } from '../src/univers/paturage';
import { Troupeau } from '../src/univers/troupeau';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { avance, IMMOBILE, type Milieu } from '../src/univers/marche';
import { altitudesClimat } from '../src/univers/meteo';
import { pleuvoir } from '../src/univers/pluie';
import { R0, Relief } from '../src/univers/relief';
import { sousLHorizon } from '../src/univers/sens';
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
const suite = () => { let x = 5; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
/** Un troupeau seul, `ans` années, cinq jours à la fois ; rend l'effectif tous les ans. */
const vivre = (ans: number, graine = 1, lois: Record<string, number> = {}, l = PRAIRIE) => {
  u.registre.retablir();
  for (const [c, x] of Object.entries(lois)) u.registre.changer(c, x);
  Object.assign(u, { paturage: new Paturage(), defile: true });
  const t = new Troupeau(l, R0, graine); t.plafond = Infinity;
  t.eveille = true;
  t.avancer(u);
  const n: number[] = [];
  const age = u.age;
  for (let k = 0; k < ans * 73; k++) { u.age += 1 / 73; t.avancer(u); if (k % 73 === 72) n.push(t.vivantes.length); }
  u.registre.retablir();
  Object.assign(u, { age, defile: false });
  return { t, n };
};
const moyenne = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

describe('hériter, grandir, vieillir', () => {
  it('un petit tient de ses deux parents, à peu près ; sans écart, exactement', () => {
    const [a, b] = [{ ...NEUTRE, masse: 1.2 }, { ...NEUTRE, masse: 0.8 }];
    expect(heriter(a, b, 0, suite()).masse).toBeCloseTo(1, 12);
    const al = suite();
    const l = Array.from({ length: 4000 }, () => Math.log(heriter(NEUTRE, NEUTRE, 0.05, al).masse));
    expect(moyenne(l)).toBeCloseTo(0, 2);
    expect(Math.sqrt(moyenne(l.map((x) => x * x)))).toBeCloseTo(0.05, 2);
  });
  it('elle naît à 2,6 kg, approche sa taille à un an et demi ; adulte, c’est exactement l’espèce', () => {
    expect(20 * croissance(0)).toBeCloseTo(2.6, 6);
    expect(20 * croissance(1.5)).toBeGreaterThan(19);
    const c = corpsDe(GAZELLE, NEUTRE, Infinity);
    expect(c.corps.masse).toBeCloseTo(20, 9);
    expect(c.corps.course).toBeCloseTo(22, 9);
    // Deux corps semblables : huit fois plus lourd, deux fois plus haut.
    expect(corpsDe(GAZELLE, { ...NEUTRE, masse: 8 / 1 }, Infinity).corps.jambe).toBeCloseTo(2 * GAZELLE.corps.jambe, 9);
  });
  it('Gompertz : le risque double tous les deux ans, et la moitié passe huit à dix ans', () => {
    expect(risque(6, 0.001, 2) / risque(4, 0.001, 2)).toBeCloseTo(2, 2);
    let vit = 1, age = 0;
    while (vit > 0.5) { vit *= 1 - risque(age, 0.01, 2); age += 0.01; }
    expect(age).toBeGreaterThan(8);
    expect(age).toBeLessThan(10.5);
  });
});

describe('le troupeau', () => {
  it('soixante ans sans aide : l’herbe en décide, près de ce que la loi de l’herbe annonce', () => {
    const { t, n } = vivre(60);
    const v = u.vert(PRAIRIE)!;
    const place = nourrit(v.pousse * v.herbe, 20, loisVie(u)) * 0.1;
    expect(Math.min(...n)).toBeGreaterThan(3);
    expect(moyenne(n.slice(5))).toBeGreaterThan(place * 0.35);
    expect(moyenne(n.slice(5))).toBeLessThan(place * 1.3);
    const b = t.bilan();
    expect(b.generation).toBeGreaterThan(8);
    // Personne n'apparaît ni ne disparaît sans raison.
    expect(12 + t.naissances - t.morts.faim - t.morts.soif - t.morts.age).toBe(b.vivantes);
    for (const a of t.vivantes) expect(lireAnimal(a, u, t).causes.every((c) => u.registre.lois.has(c.loi) && !/NaN|Infinity|undefined/.test(c.texte))).toBe(true);
  }, 20000);
  it('sans écart à la naissance, rien ne change jamais ; avec, elles changent', () => {
    expect(vivre(25, 2, { heredite: 0 }).t.bilan().genes).toEqual(NEUTRE);
    // N'importe quel trait : sans mâle le plus lourd toujours vainqueur, la masse ne file plus à elle seule.
    expect(Math.max(...Object.values(vivre(25, 2).t.bilan().genes).map((x) => Math.abs(x - 1)))).toBeGreaterThan(0.01);
  }, 20000);
  it('une herbe qui repousse mal en nourrit moins ; au Sahara, aucune ne reste', () => {
    expect(moyenne(vivre(20, 3, { repousse: 40 }).n.slice(5))).toBeLessThan(0.7 * moyenne(vivre(20, 3).n.slice(5)));
    expect(vivre(1, 1, {}, { latitude: 24 * DEG, longitude: 12 * DEG }).t.vivantes.length).toBe(0);
  }, 20000);
  it('le pré commun baisse pour toutes les touffes, et s’arrête à son bord', () => {
    const p = new Paturage();
    p.domaine = { lieu: PRAIRIE, rayon: 178, reste: 0.4 };
    expect(p.base(PRAIRIE)).toBeCloseTo(0.4, 9);
    expect(p.base(avance(PRAIRIE, 400, 0, R0))).toBe(1);
    expect(p.reste(1, p.base(PRAIRIE))).toBeCloseTo(0.4, 9);
  });
  it('au même rythme que leur corps, on ne vit pas deux fois la même minute', () => {
    const { t } = vivre(0.1);
    const a = t.vivantes[0];
    a.assoiffee = 1.4;
    const avant = [a.energie, a.vie.age];
    // Une minute du monde, déjà vécue par son corps : seul l'âge avance ici.
    u.age += 60 / 86400 / 365.25;
    (t as unknown as { horloge: number }).horloge = u.age * 365.25 + u.systeme.maintenant / 86400 - 60 / 86400;
    t.avancer(u, new Set(t.betes), 60);
    expect(a.energie).toBeCloseTo(avant[0], 3);
    expect(a.assoiffee).toBe(1.4);
    expect(a.vie.age).toBeGreaterThan(avant[1]);
  });
});

describe('ensemble', () => {
  const PRE: Table = { ...RIEN, herbe: 0.9, sens: loisSensDe(), touffe: { part: 1, kilos: 1, loin: 0, cap: 0 } };
  const neuves = () => { u.registre.retablir(); Object.assign(u, { paturage: new Paturage() }); const t = new Troupeau(PRAIRIE, R0, 4, 6); t.plafond = Infinity; for (let i = 0; i < 300 && u.hauteurSoleil(PRAIRIE) < 0.5; i++) u.avancer(600); return t; };
  it('une seule a peur, les autres partent du même côté ; sans la contagion, elles ne savent rien', () => {
    for (const [c, fuient] of [[100, true], [0, false]] as const) {
      const t = neuves();
      u.registre.changer('contagion', c);
      const [a, ...autres] = t.betes;
      a.alarmer(1.1, 1);
      a.avancer(0.05, 0.05, IMMOBILE, plat, PRE, loisVie(u));
      expect(a.besoin).toBe('peur');
      for (const b of autres) { b.marche.cap = Math.atan2(...(([e, n]) => [e, -n] as [number, number])(t.entre(b, a.marche.lieu))); t.ecouter(u, b, t.betes); b.avancer(0.05, 0.05, IMMOBILE, plat, PRE, loisVie(u)); }
      expect(autres.every((b) => (b.besoin === 'peur') === fuient)).toBe(true);
    }
    u.registre.retablir();
  });
  it('menées ailleurs, elles n’emportent pas leur peur', () => {
    const t = neuves();
    for (const a of t.betes) { a.alarmer(1.1, 1); a.avancer(0.05, 0.05, IMMOBILE, plat, PRE, loisVie(u)); }
    expect(t.betes.every((a) => a.besoin === 'peur')).toBe(true);
    const la = avance(PRAIRIE, 5000, 0, R0);
    t.rejoindre(la);
    for (const a of t.betes) { t.ecouter(u, a, t.betes); a.avancer(0.05, 0.05, IMMOBILE, plat, PRE, loisVie(u)); }
    expect(t.betes.some((a) => a.besoin === 'peur')).toBe(false);
    expect(t.betes.every((a) => t.loin(a, la) < 30)).toBe(true);
  });
  it('égarée, elle rejoint les autres ; un petit suit sa mère', () => {
    const t = neuves();
    const [a, b] = t.betes;
    a.marche.poser(avance(PRAIRIE, 80, 0, R0));
    a.panse = a.espece.panse;
    b.vie.age = 0.1; b.vie.mere = a.vie.id; b.grandir(); b.panse = b.espece.panse;
    const [da, db] = [t.loin(a, PRAIRIE), t.loin(b, a.marche.lieu)];
    for (let s = 0; s < 40; s += 0.25) for (const x of [a, b]) { t.ecouter(u, x, t.betes); for (let k = 0; k < 5; k++) x.avancer(0.05, 0.05, IMMOBILE, plat, PRE, loisVie(u)); }
    expect(t.loin(a, PRAIRIE)).toBeLessThan(da - 20);
    expect(t.loin(b, a.marche.lieu)).toBeLessThan(Math.min(20, db));
  });
  it('un homme calme finit par se laisser approcher ; une frayeur efface tout', () => {
    const a = new Animal(GAZELLE, PRAIRIE);
    const percu = (approche: number, loin: number) => ({ par: ['vue' as const], loin, cap: 0, vite: approche, approche });
    const passer = (s: number, p: ReturnType<typeof percu>) => { for (let k = 0; k < s * 10; k++) a.avancer(0.1, 0.1, IMMOBILE, plat, { ...PRE, percu: p }, loisVie(u)); };
    passer(0.5, percu(1.4, 5));
    expect(a.besoin).toBe('peur');
    a.naitre(PRAIRIE);
    passer(200, percu(0, 20));
    expect(a.habitude).toBe(1);
    passer(0.5, percu(1.4, 5));
    expect(a.besoin).not.toBe('peur');
    passer(0.5, percu(6, 5));
    expect([a.besoin, a.habitude < 0.01]).toEqual(['peur', true]);
  });
  it('un tronc sur son chemin : elle passe à côté', () => {
    const a = new Animal(GAZELLE, { latitude: 0, longitude: 0 });
    a.panse = a.espece.panse;
    a.assoiffee = 1.4;
    const tronc: Milieu = { ...plat, troncs: (l) => [{ e: 6 - l.longitude * R0, n: 0.05 - l.latitude * R0, r: 0.25 }].filter((t) => Math.hypot(t.e, t.n) < 6) };
    let touche = 0;
    for (let k = 0; k < 300; k++) { a.avancer(0.05, 0.05, IMMOBILE, tronc, { ...RIEN, sens: PRE.sens, eau: { cap: Math.PI / 2, loin: 100, par: 'odorat' } }, loisVie(u)); if (a.marche.parts.arbre) touche++; }
    expect(a.marche.lieu.longitude * R0).toBeGreaterThan(9);
    expect(touche).toBe(0);
  });
  it('une colline cache ; en terrain plat, rien ne cache', () => {
    const v = new Univers();
    const bosse = (h: number) => Object.assign(v, { relief: { a: (_: number, lo: number) => (Math.abs(lo * R0 - 20) < 5 ? h : 0) } });
    bosse(0);
    expect(sousLHorizon(v, { latitude: 0, longitude: 0 }, 0.9, 40, 0, 1.7)).toBe(false);
    bosse(3);
    expect(sousLHorizon(v, { latitude: 0, longitude: 0 }, 0.9, 40, 0, 1.7)).toBe(true);
  });
});
function loisSensDe() { return { acuite: 0.1, ouie: 25, odorat: 300, peur: 4 }; }
