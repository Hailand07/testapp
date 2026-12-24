import { beforeAll, describe, expect, it } from 'vitest';
import { DEG, type V3 } from '../src/univers/astres';
import { boule, carreauDe, choisir, cote, maille, N, noeud, NIVEAUX, RANGS, sommet, tailler, type Noeud } from '../src/univers/carreaux';
import { detail, direction, R0, Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
import { lire } from './images';

const relief = new Relief(async (nom) => lire(nom));
const a = (lat: number, lon: number, m = 10000) => relief.a(lat * DEG, lon * DEG, m);

beforeAll(async () => {
  await relief.charger();
  relief.demander(0, 0, Math.PI);
  await new Promise((r) => setTimeout(r, 0));
}, 60000);

describe('le vrai relief', () => {
  it('les lieux connus sont à leur altitude', () => {
    expect(relief.demander(0, 0, Math.PI)).toBe(true);
    // Une maille de 5,5 km adoucit les sommets et les fosses : l'Everest (8 849 m) y mesure plus de 6 500 m.
    expect(a(27.99, 86.93)).toBeGreaterThan(6500);
    expect(a(11.35, 142.2)).toBeLessThan(-9500);
    expect(a(31.5, 35.48)).toBeLessThan(-250);
    expect(a(-16.5, -68.15)).toBeGreaterThan(3300);
    expect(Math.abs(a(48.86, 2.35) - 60)).toBeLessThan(60);
    expect(a(-80, 0)).toBeGreaterThan(2000);
    expect(a(30, -45)).toBeLessThan(-2000);
  });

  it('le carreau le plus fin d’un lieu est bien sous ce lieu, sur les six faces', () => {
    for (let k = 0; k < 200; k++) {
      const d = direction(Math.asin(2 * ((k * 0.618) % 1) - 1), k * 2.4);
      const { f, i, j } = carreauDe(d);
      const [p, q, r, t] = [[0, 0], [N, 0], [0, N], [N, N]].map(([x, y]) => sommet(f, NIVEAUX, i * N + x, j * N + y));
      const loin = (z: V3) => Math.hypot(z[0] - d[0], z[1] - d[1], z[2] - d[2]);
      // Un point d'un carré est plus près de chaque coin que la diagonale.
      const diagonale = Math.max(Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]), Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]));
      for (const z of [p, q, r, t]) expect(loin(z)).toBeLessThanOrEqual(diagonale * 1.001);
    }
  });

  it('29 % de terres ; mer plus basse de 120 m : plus de terres, et l’Alaska touche la Sibérie', () => {
    expect(relief.emergee(0)).toBeGreaterThan(0.28);
    expect(relief.emergee(0)).toBeLessThan(0.31);
    expect(relief.emergee(-120)).toBeGreaterThan(relief.emergee(0) + 0.03);
    expect(relief.emergee(70)).toBeLessThan(relief.emergee(0) - 0.02);
    const detroit = Array.from({ length: 30 }, (_, i) => a(66, -170.5 + i / 10));
    expect(Math.min(...detroit)).toBeLessThan(0);
    expect(Math.min(...detroit)).toBeGreaterThan(-120);
  });

  it('la carte fait le tour sans marche : 180°, pôles, bords de carreaux', () => {
    const e = 1e-7;
    for (const [la, lo] of [[10, 180], [-40, 180], [45, 22.5], [22.5, 90], [0, -67.5], [66, 180]]) for (const m of [10000, 100, 1.6]) {
      expect(Math.abs(a(la + e, lo - e, m) - a(la - e, lo + e, m))).toBeLessThan(0.5);
    }
    expect(Math.abs(a(90, 0) - a(89.9999, 170))).toBeLessThan(15);
  });

  it('le détail : toujours le même, presque nul en plaine, fort en montagne', () => {
    expect(detail(1e6, 2e6, 5e6, 1000, 2)).toBe(detail(1e6, 2e6, 5e6, 1000, 2));
    const ampleur = (rug: number) => {
      const h = Array.from({ length: 400 }, (_, i) => detail(1e6 + i * 700, 2e6 - i * 450, 5.9e6, rug, 2));
      return Math.max(...h) - Math.min(...h);
    };
    expect(ampleur(10)).toBeLessThan(20);
    expect(ampleur(3000)).toBeGreaterThan(400);
    expect(ampleur(3000)).toBeLessThan(3000);
  });
});

describe('le globe plié', () => {
  it('deux carreaux voisins partagent exactement leur bord, et la feuille du dessus prolonge celle du dessous', () => {
    const [p, q] = [tailler(relief, 2, 7, 40, 61), tailler(relief, 2, 7, 41, 61)];
    const lire4 = (t: typeof p, tab: Float32Array, i: number, j: number) => {
      const k = ((j + 1) * RANGS + i + 1) * 4;
      return [tab[k] + t.centre[0], tab[k + 1] + t.centre[1], tab[k + 2] + t.centre[2], tab[k + 3]];
    };
    for (let j = 0; j <= N; j++) for (const t of ['ici', 'dessus'] as const) {
      const [x, y] = [lire4(p, p[t], N, j), lire4(q, q[t], 0, j)];
      for (let c = 0; c < 4; c++) expect(Math.abs(x[c] - y[c])).toBeLessThan(0.05);
    }
    const parent = tailler(relief, 2, 6, 20, 30);
    const [x, y] = [lire4(p, p.dessus, 4, 6), lire4(parent, parent.ici, 2, N / 2 + 3)];
    for (let c = 0; c < 4; c++) expect(Math.abs(x[c] - y[c])).toBeLessThan(0.05);
  });

  it('les six faces se rejoignent sans trou', () => {
    const bords = new Set<string>();
    const cle = (p: V3) => p.map((c) => c.toFixed(9).replace('-0.000000000', '0.000000000')).join();
    const compte = new Map<string, number>();
    for (let f = 0; f < 6; f++) for (let i = 0; i <= N; i++) for (const [u, v] of [[i, 0], [i, N], [0, i], [N, i]]) {
      const k = `${f}:${cle(sommet(f, 0, u, v))}`;
      if (bords.has(k)) continue;
      bords.add(k);
      const c = cle(sommet(f, 0, u, v));
      compte.set(c, (compte.get(c) ?? 0) + 1);
    }
    expect([...compte.values()].every((n) => n >= 2)).toBe(true);
  });

  it('au sol, des plis d’un mètre et demi sous les pieds ; de loin, quelques grandes feuilles', () => {
    const vu = (h: number) => {
      const d = direction(0.8, 0.13);
      const oeil = d.map((x) => x * (R0 + h)) as V3;
      return { oeil, l: choisir(Array.from({ length: 6 }, (_, f) => noeud(f, 0, 0, 0)), oeil, boule(1, 0, 0), () => true, []) };
    };
    const loin = vu(3e7).l;
    expect(loin.length).toBeLessThan(40);
    const { oeil, l } = vu(2);
    const d = (n: Noeud) => Math.hypot(n.c[0] - oeil[0], n.c[1] - oeil[1], n.c[2] - oeil[2]);
    const pres = l.reduce((x, y) => (d(y) < d(x) ? y : x));
    expect(pres.l).toBe(NIVEAUX);
    expect(maille(pres.l)).toBeLessThan(2);
    expect(l.length).toBeLessThan(900);
    // Aucun carreau ne garde des plis trop grands pour sa distance.
    for (const n of l) if (n.l < NIVEAUX) expect(d(n) + 1).toBeGreaterThan(cote(n.l));
  });
});

describe('les lois et le relief', () => {
  const u = new Univers();
  u.relief = relief;
  const everest = { latitude: 27.99 * DEG, longitude: 86.93 * DEG };
  it('plus on monte, plus il fait froid : 6,5 °C par kilomètre, et la loi se change', () => {
    const bas = u.climat.a(everest.latitude);
    expect(bas - u.temperatureIci(everest)).toBeCloseTo((6.5 * u.altitude(everest)) / 1000, 5);
    u.registre.changer('gamma', 0);
    expect(u.temperatureIci(everest)).toBeCloseTo(bas, 6);
    u.registre.retablir();
  });
  it('le niveau de la mer change l’altitude, la terre ferme et la chaleur ici, pas l’orbite', () => {
    const t = u.registre.touchees(['mer']);
    expect([...t].sort()).toEqual(['altitudeIci', 'apportMarin', 'boue', 'boutIci', 'brulerIci', 'coloniesIci', 'courantIci', 'couvertTerre', 'criquetIci', 'crueIci', 'cyclones', 'deserts', 'eau', 'emergee', 'filonIci', 'forets', 'gazellesIci', 'ici', 'lionsIci', 'nuagesIci', 'oxygeneIci', 'paroiIci', 'penteIci', 'penteTenue', 'plantesIci', 'plongeIci', 'pluieIci', 'poissonsIci', 'porteIci', 'pousseIci', 'repousseIci', 'riviere', 'usureIci', 'vaguesIci', 'voitIci']);
    const dit = (l: { latitude: number; longitude: number }) => u.consequences(l, null).find((c) => c.id === 'altitudeIci')!.texte;
    expect(dit(everest)).toMatch(/^\S.* m$/);
    expect(dit({ latitude: 0.5, longitude: -0.8 })).toMatch(/^sous /);
  });
});
