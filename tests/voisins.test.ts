import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Animal, GAZELLE, lireAnimal } from '../src/univers/animal';
import { entretien, NEUTRE, tempsDHerbe, vainqueur } from '../src/univers/lignee';
import { Clan, facile, lireLion } from '../src/univers/lion';
import { Paturage } from '../src/univers/paturage';
import { Voisinage } from '../src/univers/voisins';
import { Troupeau } from '../src/univers/troupeau';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { avance } from '../src/univers/marche';
import { altitudesClimat } from '../src/univers/meteo';
import { pleuvoir } from '../src/univers/pluie';
import { R0, Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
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

const PRE = { latitude: 7 * DEG, longitude: 22 * DEG };
const ici = () => { u.registre.retablir(); Object.assign(u, { paturage: new Paturage(), defile: true }); };
function monde(graine: number, lions: boolean) {
  ici();
  const t = new Troupeau(PRE, R0, graine);
  [t.plafond, t.eveille] = [Infinity, true];
  const c = new Clan(t, R0, 11 + graine);
  if (lions) c.fonder(PRE);
  const v = new Voisinage(t, c, R0, 5 + graine);
  v.avancer(u);
  const age = u.age;
  const vivre = (ans: number) => { for (let k = 0; k < ans * 73; k++) { u.age += 1 / 73; v.avancer(u); } };
  return { t, c, v, vivre, fin: () => { Object.assign(u, { age, defile: false }); u.registre.retablir(); } };
}
/** Chaque troupeau, chaque clan : partis de tant, nés, morts, venus, partis. Le compte doit tomber juste. */
function compter(v: Voisinage) {
  for (const t of v.troupeaux) expect(12 + t.naissances + t.arrives - t.partis - t.morts.faim - t.morts.soif - t.morts.age - t.morts.lion - t.morts.homme).toBe(t.vivantes.length);
  for (const c of [v.clan, ...v.clans]) if (c.betes.length + c.naissances) expect(4 + c.naissances + c.venus - c.alles - c.partis - c.morts.faim - c.morts.soif - c.morts.age - c.morts.blessure).toBe(c.vivants.length + c.errants.length);
  const tous = v.betes.map((a) => a.vie.id);
  expect(new Set(tous).size).toBe(tous.length);
  const sommes = (k: 'arrives' | 'partis') => v.troupeaux.reduce((s, t) => s + t[k], 0);
  expect(sommes('arrives')).toBe(sommes('partis'));
}

describe('les voisins', () => {
  it('quatre prés voisins, chacun sa place et son herbe ; et aucun lion tant qu’on n’en appelle pas', () => {
    const { v, vivre, fin } = monde(1, false);
    vivre(2);
    expect(v.autres.length).toBe(4);
    const lieux = v.troupeaux.map((t) => t.pre(u)!.lieu);
    for (const a of lieux) for (const b of lieux) if (a !== b) expect(Math.hypot((a.longitude - b.longitude) * Math.cos(a.latitude), a.latitude - b.latitude) * R0).toBeGreaterThan(300);
    expect(v.clans.length).toBe(0);
    expect(v.clan.betes.length + v.clan.errants.length).toBe(0);
    // L'herbe d'un pré voisin garde la trace de ses bouches.
    expect(u.paturage.base(v.autres[0].pre(u)!.lieu)).toBeCloseTo(v.autres[0].pre(u)!.reste, 6);
    compter(v);
    fin();
  });
  it('à zéro, chacun reste chez soi ; sinon des jeunes mâles s’en vont, jamais celle qu’on suit', () => {
    const m = monde(2, false);
    u.registre.changer('depart', 0);
    m.vivre(5);
    expect(m.v.passages).toBe(0);
    u.registre.changer('depart', 80);
    const suivie = m.t.vivantes[0];
    for (let k = 0; k < 73 * 5; k++) { u.age += 1 / 73; m.v.avancer(u, new Set(), 0, suivie); }
    expect(m.v.passages).toBeGreaterThan(5);
    expect(suivie.mort !== null || m.t.betes.includes(suivie)).toBe(true);
    compter(m.v);
    const x = lireAnimal(m.t.vivantes[0], u, m.t).causes;
    expect(x.some((c) => c.loi === 'voyage')).toBe(true);
    expect(x.every((c) => u.registre.lois.has(c.loi) && !/NaN|undefined/.test(c.texte))).toBe(true);
    m.fin();
  });
  it('un pré vidé se repeuple de ses voisins, sans que personne soit créé', () => {
    const m = monde(3, false);
    m.vivre(8);
    const vide = m.v.autres[1];
    for (const a of vide.vivantes) { a.mourir('faim'); vide.noter(a); }
    let ans = 0;
    while (!vide.vivantes.length && ans < 40) { m.vivre(1); ans++; }
    expect(vide.vivantes.length).toBeGreaterThan(1);
    const s = m.v.troupeaux.reduce((q, t) => q + 12 + t.naissances - t.morts.faim - t.morts.soif - t.morts.age - t.morts.lion - t.morts.homme, 0);
    expect(s).toBe(m.v.betes.filter((a) => !a.mort).length);
    m.fin();
  });
  it('suivre une voisine : les deux troupeaux échangent leur place, personne ne bouge', () => {
    const m = monde(4, false);
    m.vivre(3);
    const a = m.v.autres[2].vivantes[0];
    const [n, lieu, pre] = [m.v.betes.length, a.marche.lieu, m.v.autres[2].pre(u)];
    m.v.suivre(u, a);
    expect(m.t.betes).toContain(a);
    expect(m.v.betes.length).toBe(n);
    expect(a.marche.lieu).toBe(lieu);
    expect(u.paturage.domaine).toBe(pre);
    m.vivre(1);
    compter(m.v);
    // Loin d'ici, ses voisins sont ceux de là-bas.
    const la = avance(PRE, 50000, 0, R0);
    m.t.rejoindre(la);
    u.paturage.domaine = null;
    m.vivre(0.1);
    for (const t of m.v.autres) expect(m.t.loin(t.vivantes[0], la)).toBeLessThan(3000);
    m.fin();
  });
});

describe('le prix des traits, et la course entre deux espèces', () => {
  it('voir plus fin et de longues pattes coûtent ; guetter prend le temps de manger ; le plus fort ne gagne pas toujours', () => {
    expect(entretien(NEUTRE)).toBe(1);
    expect(entretien({ ...NEUTRE, oeil: 1.5 })).toBeGreaterThan(1.04);
    expect(entretien({ ...NEUTRE, pattes: 1.5 })).toBeGreaterThan(1.15);
    expect(tempsDHerbe(NEUTRE)).toBe(1);
    expect(tempsDHerbe({ ...NEUTRE, peur: 2 })).toBeCloseTo(0.75, 9);
    let [s, n] = [7, 0];
    const al = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 4000; k++) if (vainqueur([1, 1.26], (x) => x, al) === 1.26) n++;
    // Un quart plus lourd : deux chances contre une.
    expect(n / 4000).toBeCloseTo(2 / 3, 1);
  });
  it('la chance de prise rend les chasses comptées corps contre corps', () => {
    ici();
    const avec = (g: object) => { const a = new Animal(GAZELLE, PRE); a.vie.age = 3; a.vie.genes = { ...NEUTRE, ...g }; a.grandir(); return facile(a); };
    const base = avec({});
    expect(avec({ oeil: 2.5 }) / base).toBeCloseTo(24.4 / 33.8, 1);
    expect(avec({ pattes: 1.3 }) / base).toBeCloseTo(30.5 / 33.8, 1);
    expect(avec({ peur: 0.4 }) / base).toBeCloseTo(80.6 / 33.8, 0);
    expect(avec({ peur: 1.3 }) / base).toBeCloseTo(1, 1);
    expect(avec({ peur: 2.5 }) / base).toBeLessThan(0.15);
    expect(avec({ masse: 1.8 }) / base).toBeCloseTo(1, 9);
  });
});

describe('l’équilibre', () => {
  it('soixante ans avec les lions, sans aide : les deux espèces tiennent, et le compte est juste', () => {
    const { v, vivre, fin } = monde(5, true);
    vivre(60);
    const lions = [v.clan, ...v.clans];
    expect(v.clans.length).toBe(15);
    expect(v.betes.filter((a) => !a.mort).length).toBeGreaterThan(40);
    expect(lions.reduce((s, c) => s + c.vivants.length, 0)).toBeGreaterThan(12);
    expect(lions.reduce((s, c) => s + c.venus, 0)).toBe(lions.reduce((s, c) => s + c.alles, 0));
    expect(lions.reduce((s, c) => s + c.venus, 0)).toBeGreaterThan(5);
    compter(v);
    const c = lions.find((x) => x.vivants.length)!;
    expect(lireLion(c.vivants[0], u, c).causes.every((x) => u.registre.lois.has(x.loi) && !/NaN|undefined/.test(x.texte))).toBe(true);
    fin();
  }, 90000);
  // Trop long pour chaque envoi : `GRAINES=1,2 npx vitest run tests/voisins.test.ts` (une minute par graine).
  for (const g of (process.env.GRAINES ?? '').split(',').filter(Boolean)) it(`trois cents ans, graine ${g}`, () => {
    const { v, vivre, fin } = monde(+g, true);
    for (let dix = 0; dix < 30; dix++) {
      vivre(10);
      expect(v.betes.filter((a) => !a.mort).length).toBeGreaterThan(20);
      expect([v.clan, ...v.clans].reduce((s, c) => s + c.vivants.length, 0)).toBeGreaterThan(0);
    }
    compter(v);
    fin();
  }, 400000);
});
