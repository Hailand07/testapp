import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEG, JOUR } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { amplitudes, ecume, hauteurEau, longueurDe, longueurs, mer, TRAVERS } from '../src/univers/houle';
import { altitudesClimat } from '../src/univers/meteo';
import { COUVERT, lireCarte, pleuvoir } from '../src/univers/pluie';
import { Relief } from '../src/univers/relief';
import { agitation, seuilDe, ventCyclone } from '../src/univers/souffles';
import { Univers } from '../src/univers/univers';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const eaux = new Eaux(lireGris('eaux'), JSON.parse(readFileSync('public/relief/eaux.json', 'utf8')));
let alt: Float32Array;
const u = new Univers();
const lieu = (la: number, lo: number) => ({ latitude: la * DEG, longitude: lo * DEG });
function monde(lois: Record<string, number>, rivieres = false): Univers {
  const v = new Univers();
  for (const [c, x] of Object.entries(lois)) v.registre.changer(c, x);
  const pluies = pleuvoir(v.entree(alt));
  return Object.assign(v, { eaux, pluies, flots: rivieres ? eaux.couler(pluies) : u.flots, relief });
}
/** Moyenne sur `n` instants, espacés de trois jours. */
const moyenne = (v: Univers, f: () => number, n = 400) => { let s = 0; for (let i = 0; i < n; i++) { v.ciel = i * 3 * JOUR; s += f() / n; } return s; };

beforeAll(async () => {
  await relief.charger();
  relief.creuser = (d, h) => eaux.creuser(d, h);
  const g = relief.globes[0];
  alt = altitudesClimat(g.t, g.l, g.h);
  const pluies = pleuvoir(u.entree(alt));
  Object.assign(u, { eaux, pluies, flots: eaux.couler(pluies), relief });
}, 60000);

describe('les vagues', () => {
  it('mer formée : 2,5 m et 7 à 8 s sous 10 m/s, dix mètres sous 20 m/s (Pierson et Moskowitz)', () => {
    const m = mer(10, 1e7, 5000, 9.81);
    expect(m.hauteur).toBeCloseTo(2.45, 1);
    expect(m.periode).toBeGreaterThan(7);
    expect(m.periode).toBeLessThan(8);
    expect(mer(20, 1e7, 5000, 9.81).hauteur).toBeCloseTo(9.8, 0);
  });

  it('un lac reste petit : 20 m/s sur 50 km font deux mètres et quelques (JONSWAP)', () => {
    const h = mer(20, 5e4, 300, 9.81).hauteur;
    expect(h).toBeGreaterThan(1.8);
    expect(h).toBeLessThan(2.8);
  });

  it('eau profonde : λ = g T² / 2π ; peu profonde : la vitesse devient √(g h)', () => {
    expect(longueurDe((2 * Math.PI) / 10, 5000, 9.81)).toBeCloseTo((9.81 * 100) / (2 * Math.PI), 0);
    const l = longueurDe((2 * Math.PI) / 300, 40, 9.81);
    expect(l / 300).toBeCloseTo(Math.sqrt(9.81 * 40), 0);
  });

  it('moins de pesanteur, plus hautes vagues ; aucun vent, aucune vague', () => {
    expect(mer(10, 1e8, 5000, 1.62).hauteur / mer(10, 1e8, 5000, 9.81).hauteur).toBeCloseTo(9.81 / 1.62, 1);
    expect(mer(0, 1e7, 5000, 9.81).hauteur).toBe(0);
  });

  it('la mer dessinée a la hauteur calculée : quatre fois l’écart type de l’eau', () => {
    const m = mer(12, 1e7, 5000, 9.81);
    const l = longueurs(m.longueur);
    const a = amplitudes(m, l);
    const k = l.map((x, i) => [(2 * Math.PI * Math.cos(TRAVERS[i])) / x, (2 * Math.PI * Math.sin(TRAVERS[i])) / x] as [number, number]);
    let e = 0;
    const n = 40000;
    for (let i = 0; i < n; i++) e += hauteurEau((i * 97.31) % 9000, (i * 61.7) % 8111, a, k, a.map((_, j) => j)) ** 2 / n;
    expect(4 * Math.sqrt(e) / m.hauteur).toBeCloseTo(1, 1);
  });

  it('écume : un pour cent à 10 m/s, un dixième à 20 m/s ; la mer du Sud est la plus forte, l’équateur le plus calme', () => {
    expect(ecume(10)).toBeCloseTo(0.01, 2);
    expect(ecume(20)).toBeCloseTo(0.105, 2);
    const h = (la: number, lo: number) => moyenne(u, () => u.vagues(lieu(la, lo))!.hauteur, 200);
    expect(h(-52, 90)).toBeGreaterThan(2);
    expect(h(-52, 90)).toBeLessThan(5);
    // Il y arrive de la houle née ailleurs : on y mesure environ deux mètres.
    expect(h(0, -150)).toBeLessThan(2.6);
    expect(h(0, -150)).toBeLessThan(0.7 * h(-52, 90));
  });

  it('pas de vagues sur la terre, ni sur une mer gelée', () => {
    expect(u.vagues(lieu(23, 12))).toBeNull();
    const v = monde({});
    v.climat.T.fill(240);
    expect(v.vagues(lieu(0, -150))).toBeNull();
  });
});

describe('le vent et les tempêtes', () => {
  it('le tirage est continu, moyen nul, écart type 1 ; son seuil laisse passer la part voulue', () => {
    let [s, e, n] = [0, 0, 0];
    for (let i = 0; i < 20000; i++) {
      const x = agitation(lieu((i % 160) - 80, (i * 7.3) % 360), i * 3e5, 1e6, 2 * JOUR, 3);
      s += x / 20000;
      e += (x * x) / 20000;
      if (x > seuilDe(0.2)) n += 1 / 20000;
    }
    expect(Math.abs(s)).toBeLessThan(0.05);
    expect(e).toBeCloseTo(1, 1);
    expect(n).toBeCloseTo(0.2, 1);
    expect(Math.abs(agitation(lieu(10, 20), 1e6, 1e6, 2 * JOUR, 3) - agitation(lieu(10.001, 20), 1e6 + 60, 1e6, 2 * JOUR, 3))).toBeLessThan(0.02);
  });

  it('vents près du sol : ceux qu’on mesure, à peu près', () => {
    const V = (la: number, lo: number) => moyenne(u, () => Math.hypot(...u.vent(lieu(la, lo))));
    for (const [la, lo, min, max] of [[-52, 90, 8, 13], [50, -30, 7, 12], [15, -40, 6, 11], [0, -150, 2, 7], [48.8, 2, 3, 8]] as const) {
      expect(V(la, lo), `${la} ${lo}`).toBeGreaterThan(min);
      expect(V(la, lo), `${la} ${lo}`).toBeLessThan(max);
    }
  });

  it('cyclones : quelques-uns à la fois, jamais sur l’équateur, tournant dans un sens au nord et dans l’autre au sud', () => {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      u.ciel = i * 2.3 * JOUR;
      for (const c of u.cyclones) {
        n += 1 / 400;
        expect(Math.abs(c.latitude) / DEG).toBeGreaterThan(5);
        expect(c.sens).toBe(Math.sign(c.latitude));
        expect(c.force).toBeLessThan(95);
      }
    }
    // Environ 85 par an, neuf jours chacun : deux à la fois.
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThan(4);
    expect(ventCyclone(60, 0)).toBe(0);
    expect(ventCyclone(60, 45000)).toBeCloseTo(60, 5);
    expect(ventCyclone(60, 3e5)).toBeLessThan(25);
  });

  it('mer plus froide ou Terre qui ne tourne presque plus : pas de cyclone ; seuil plus bas : davantage', () => {
    const nb = (v: Univers) => moyenne(v, () => v.cyclones.length, 120);
    const reel = nb(monde({}));
    expect(nb(monde({ cyclone: 35 }))).toBe(0);
    expect(nb(monde({ jour: 600 }))).toBe(0);
    expect(nb(monde({ cyclone: 23 }))).toBeGreaterThan(reel * 1.5);
  }, 30000);
});

describe('les nuages', () => {
  it('le ciel est couvert un peu plus d’une fois sur deux ; clair au Sahara, chargé sur la mer du Sud', () => {
    expect(u.pluies!.couvert).toBeCloseTo(COUVERT, 1);
    const c = (la: number, lo: number) => moyenne(u, () => u.nuages(lieu(la, lo)), 200);
    expect(c(23, 12)).toBeLessThan(0.3);
    expect(c(-52, 90)).toBeGreaterThan(0.55);
  });

  it('la Terre renvoie 30 % de la lumière, nuages compris ; des nuages qui renvoient plus la refroidissent', () => {
    expect(u.renvoi).toBeCloseTo(0.3, 2);
    const v = monde({ nuage: 60 });
    expect(v.temperatureVisee).toBeLessThan(u.temperatureVisee - 10);
  });

  it('il pleut sous un ciel couvert', () => {
    for (let i = 0; i < 300; i++) {
      u.ciel = i * JOUR;
      const l = lieu((i * 13) % 60, (i * 37) % 360);
      if (u.pleut(l) > 0) expect(u.nuages(l)).toBeGreaterThanOrEqual(0.89);
    }
  });

  it('même instant, mêmes lois : l’univers jumeau a le même temps', () => {
    const j = u.jumeau();
    expect(j.vent(lieu(40, -30))).toEqual(u.vent(lieu(40, -30)));
  });
});

describe('les crues', () => {
  const crue = (la: number, lo: number, v = u) => { const i = eaux.pres(la * DEG, lo * DEG, 60000, v.flots!.debit); return [...v.flots!.crues.slice(4 * i, 4 * i + 4)]; };

  it('sur l’année, une rivière verse sa moyenne', () => {
    for (const [la, lo] of [[25.4, 83], [-3.1, -60], [61, 69]]) expect(crue(la, lo).reduce((a, b) => a + b) / 4).toBeCloseTo(1, 3);
  });

  it('le Mékong gonfle en été (mousson), l’Ob et la Léna au dégel', () => {
    for (const [la, lo] of [[16, 105], [61, 69], [66, 124]]) {
      const c = crue(la, lo);
      expect(c.indexOf(Math.max(...c)), `${la} ${lo} ${c}`).toBe(2);
      expect(Math.max(...c)).toBeGreaterThan(1.6);
    }
  });

  it('sans saisons, plus de grandes crues', () => {
    const v = monde({ eps: 0 }, true);
    expect(Math.max(...crue(16, 105, v))).toBeLessThan(1.35);
  });

  it('en crue, l’eau monte et s’élargit ; à sec, elle rentre dans son lit', () => {
    const f = u.flots!;
    const i = eaux.pres(16 * DEG, 105 * DEG, 60000, f.debit);
    const P = [0, 0, 0];
    eaux.point(i, 2, P);
    const n = Math.hypot(...P);
    const d = P.map((x) => x / n) as [number, number, number];
    const niveau = (s: number) => eaux.rive(d, f, { poids: [0, 1, 2, 3].map((k) => (k === s ? 1 : 0)), annee: 1 });
    expect(niveau(2).surface).toBeGreaterThan(niveau(0).surface + 0.5);
    expect(niveau(2).debit / niveau(0).debit).toBeGreaterThan(3);
    expect(lireCarte(u.pluies!.verse[2], 16 * DEG, 105 * DEG)).toBeGreaterThan(1);
  });
});
