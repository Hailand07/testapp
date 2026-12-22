import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEG } from '../src/univers/astres';
import { A_SEC, demiLargeur, Eaux, type Flots, PLIS } from '../src/univers/eaux';
import { altitudesClimat } from '../src/univers/meteo';
import { largeurCellule, lireCarte, pleuvoir, type Pluies } from '../src/univers/pluie';
import { direction, R0, Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const eaux = new Eaux(lireGris('eaux'), JSON.parse(readFileSync('public/relief/eaux.json', 'utf8')));
let alt: Float32Array;
let p: Pluies;
let f: Flots;
const u = new Univers();
/** Refait le climat avec des lois changées. */
function monde(lois: Record<string, number>): { p: Pluies; f: Flots; u: Univers } {
  const v = new Univers();
  for (const [c, x] of Object.entries(lois)) v.registre.changer(c, x);
  const q = pleuvoir(v.entree(alt));
  const g = eaux.couler(q);
  Object.assign(v, { eaux, pluies: q, flots: g, relief });
  return { p: q, f: g, u: v };
}
const pluie = (lat: number, lon: number, q = p) => lireCarte(q.annee, lat * DEG, lon * DEG);
const debit = (lat: number, lon: number, g = f) => g.debit[eaux.pres(lat * DEG, lon * DEG, 60000, g.debit)] ?? 0;
const lac = (nom: string, g = f) => g.lacs[eaux.lacs.findIndex((l) => l.nom === nom)];

beforeAll(async () => {
  await relief.charger();
  const g = relief.globes[0];
  alt = altitudesClimat(g.t, g.l, g.h);
  ({ p, f } = monde({}));
  Object.assign(u, { eaux, pluies: p, flots: f, relief });
}, 60000);

describe('la pluie vient des lois', () => {
  it('le Sahara, le Taklamakan et l’Atacama sont secs ; l’Amazonie, le Congo et Bornéo trempés ; l’Europe entre les deux', () => {
    for (const [lat, lon] of [[23, 12], [39, 83], [-24, -69.5]]) expect(pluie(lat, lon), `${lat} ${lon}`).toBeLessThan(260);
    // Faiblesse connue : l'Arabie reçoit ici trois à quatre fois trop d'eau (100 mm mesurés).
    expect(pluie(24, 46)).toBeLessThan(450);
    for (const [lat, lon] of [[-3, -60], [-1, 22], [1, 114]]) expect(pluie(lat, lon), `${lat} ${lon}`).toBeGreaterThan(1300);
    expect(pluie(48.8, 2)).toBeGreaterThan(400);
    expect(pluie(48.8, 2)).toBeLessThan(1300);
  });

  it('il tombe environ un mètre d’eau par an en moyenne sur le globe, comme on le mesure', () => {
    let [s, n] = [0, 0];
    for (let la = -89; la < 90; la += 2) for (let lo = -180; lo < 180; lo += 4) {
      s += Math.cos(la * DEG) * pluie(la, lo);
      n += Math.cos(la * DEG);
    }
    expect(s / n).toBeGreaterThan(750);
    expect(s / n).toBeLessThan(1300);
  });

  it('une Terre qui tourne deux fois plus vite : l’air retombe plus près de l’équateur', () => {
    expect(largeurCellule(23.93447, R0, 9.82) / DEG).toBeCloseTo(30, 0);
    expect(largeurCellule(12, R0, 9.82) / DEG).toBeLessThan(16);
    const sud = monde({ jour: 12 });
    // La bande sèche descend : elle quitte la Libye pour le Sahel.
    expect(pluie(25, 15, sud.p)).toBeGreaterThan(pluie(25, 15) * 1.3);
  });

  it('sans air qui porte plus d’eau en chauffant, ou sur une Terre gelée, la pluie change ; rien de fou aux extrêmes', () => {
    const froid = monde({ tau: 0 });
    // Un tiers des terres environ est désertique, pôles compris ; bien plus si tout gèle.
    expect(u.deserts).toBeGreaterThan(0.2);
    expect(u.deserts).toBeLessThan(0.42);
    expect(froid.u.deserts).toBeGreaterThan(u.deserts + 0.3);
    expect(pluie(-3, -60, froid.p)).toBeLessThan(pluie(-3, -60) * 0.5);
    for (const lois of [{ tau: 6 }, { jour: 1000 }, { mer: 3000 }, { mer: -3000 }, { vapeur: 20 }, { eps: 90 }] as Record<string, number>[]) {
      const m = monde(lois);
      expect(m.p.annee.every((x) => Number.isFinite(x) && x >= 0), JSON.stringify(lois)).toBe(true);
      expect(m.f.debit.every((x) => Number.isFinite(x) && x >= 0), JSON.stringify(lois)).toBe(true);
    }
  }, 60000);
});

describe('l’eau descend toujours', () => {
  it('à chaque maille de chaque rivière, l’eau est plus basse en aval', () => {
    let montees = 0;
    for (let i = 0; i < eaux.n; i++) if (eaux.aval[i] >= 0 && f.surface[eaux.aval[i]] > f.surface[i] + 1e-3) montees++;
    expect(montees).toBe(0);
  });

  it('les grands bassins ont leur vraie taille (à un quart près)', () => {
    for (const [nom, lat, lon, km2] of [['Amazone', -1.9, -55.5, 4.7e6], ['Congo', -4.3, 15.3, 3.5e6], ['Mississippi', 32.3, -90.9, 2.96e6], ['Danube', 45.2, 28.7, 0.8e6], ['Rhin', 51.8, 6.1, 0.16e6], ['Nil', 24, 32.9, 2.9e6]] as const) {
      const a = eaux.bassin[eaux.pres(lat * DEG, lon * DEG, 60000, eaux.bassin)];
      expect(a / km2, nom).toBeGreaterThan(0.75);
      expect(a / km2, nom).toBeLessThan(1.25);
    }
  });

  it('les grands fleuves ont le bon ordre de grandeur (à un facteur quatre près : le modèle est simple)', () => {
    for (const [nom, lat, lon, q] of [['Amazone', -1.9, -55.5, 170000], ['Congo', -4.3, 15.3, 41000], ['Mississippi', 32.3, -90.9, 17000], ['Danube', 45.2, 28.7, 6500], ['Rhin', 51.8, 6.1, 2200], ['Léna', 70.7, 127.5, 17000]] as const) {
      expect(debit(lat, lon) / q, nom).toBeGreaterThan(1 / 4);
      expect(debit(lat, lon) / q, nom).toBeLessThan(4);
    }
  });

  it('la mer Caspienne trouve seule son niveau : ce que la Volga lui apporte, le soleil le reprend', () => {
    // Mesuré : −28 m.
    expect(Math.abs(lac('mer Caspienne') + 28)).toBeLessThan(20);
  });

  it('le lac Supérieur déborde vers la mer ; la mer Morte reste loin sous son seuil', () => {
    expect(lac('Supérieur')).toBeGreaterThan(170);
    expect(lac('mer Morte')).toBeLessThan(-150);
    // Une mer plus haute n'entre pas dans un creux dont le bord dépasse encore.
    expect(u.niveauEau({ latitude: 31.5 * DEG, longitude: 35.48 * DEG })).toBeLessThan(-150);
  });

  it('la rivière coule dans une vallée : le sol y est plus bas que l’eau, et la rive au-dessus', () => {
    relief.demander(50.4 * DEG, 7.6 * DEG, 0.01);
    const i = eaux.pres(50.4 * DEG, 7.6 * DEG, 60000, f.debit);
    const r = [0, 0, 0];
    eaux.point(i, PLIS / 2, r);
    const n = Math.hypot(...r);
    const d = [r[0] / n, r[1] / n, r[2] / n] as [number, number, number];
    const eau = eaux.riviereA(d, f);
    expect(eau).toBeGreaterThan(A_SEC);
    expect(eaux.creuser(d, 150)).toBeLessThan(eau);
    const [la, lo] = [Math.asin(d[1]), Math.atan2(-d[2], d[0])];
    const large = (demiLargeur(f.debit[i]) * 6) / R0;
    const rives = [[large, 0], [-large, 0], [0, large * 1.5], [0, -large * 1.5]].map(([a, b]) => eaux.creuser(direction(la + a, lo + b), 150));
    expect(Math.max(...rives)).toBeGreaterThan(eau);
  });

  it('sans pluie, les rivières s’assèchent mais les vallées restent', () => {
    const sec = eaux.couler({ ...p, annee: new Float32Array(p.annee.length), ruisselle: new Float32Array(p.annee.length) });
    expect(Math.max(...sec.debit.subarray(0, 1000))).toBe(0);
    expect(lac('Tchad', sec)).toBe(A_SEC);
  });
});
