import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEG } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { altitudesClimat } from '../src/univers/meteo';
import { pesees, pleuvoir } from '../src/univers/pluie';
import { direTrajet, lireLieu, trajet, type Trajet } from '../src/univers/pourquoi';
import { Relief } from '../src/univers/relief';
import { Univers, type Lieu } from '../src/univers/univers';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const eaux = new Eaux(lireGris('eaux'), JSON.parse(readFileSync('public/relief/eaux.json', 'utf8')));
let alt: Float32Array;
let u: Univers;
function monde(lois: Record<string, number>): Univers {
  const v = new Univers();
  for (const [c, x] of Object.entries(lois)) v.registre.changer(c, x);
  const p = pleuvoir(v.entree(alt));
  return Object.assign(v, { pluies: p, relief, eaux, flots: eaux.couler(p) });
}
const lieu = (la: number, lo: number): Lieu => ({ latitude: la * DEG, longitude: lo * DEG });
const bout = (t: Trajet) => [t.points[t.points.length - 3] / DEG, t.points[t.points.length - 2] / DEG];

beforeAll(async () => {
  await relief.charger();
  const g = relief.globes[0];
  alt = altitudesClimat(g.t, g.l, g.h);
  u = monde({});
}, 60000);

describe('pourquoi ici est comme ça', () => {
  it('les lieux connus portent leur nom', () => {
    for (const [la, lo, nom] of [[23, 12, 'Désert'], [-24, -69.5, 'Désert'], [39, 83, 'Désert'], [-3, -60.5, 'Forêt tropicale'], [1, 114, 'Forêt tropicale'], [-80, 60, 'Neige et glace'], [40, -40, 'Mer'], [47.7, -87.5, 'Lac']] as const) expect(lireLieu(u, lieu(la, lo))!.nom, `${la} ${lo}`).toBe(nom);
  });

  it('chaque cause renvoie à une loi du registre, et dit quelque chose', () => {
    for (let la = -80; la <= 80; la += 16) for (let lo = -175; lo < 180; lo += 25) {
      const r = lireLieu(u, lieu(la, lo))!;
      expect(r.causes.length).toBeGreaterThan(0);
      for (const c of r.causes) {
        expect(u.registre.lois.has(c.loi), c.loi).toBe(true);
        expect(c.texte).toMatch(/\S.*\.$/);
        expect(c.texte).not.toMatch(/NaN|undefined|Infinity|∞/);
      }
    }
  });

  it('la raison de la pluie vient du calcul : sec au Sahara parce que l’air manque de vapeur ou redescend, sec en Antarctique parce qu’il est froid', () => {
    const plus = (la: number, lo: number) => Object.entries(pesees(u.pluies!, la * DEG, lo * DEG)).sort((a, b) => a[1] - b[1])[0];
    expect(['monte', 'humide']).toContain(plus(23, 12)[0]);
    expect(plus(-80, 60)[0]).toBe('plein');
    for (const x of [plus(23, 12), plus(-80, 60)]) expect(x[1]).toBeLessThan(-0.5);
  });

  it('changer une loi change la réponse : sans rendement de la plante, l’Amazonie est nue ; sous une Terre gelée, elle est de glace', () => {
    expect(lireLieu(monde({ photo: 0 }), lieu(-3, -60.5))!.nom).not.toMatch(/Forêt/);
    const v = monde({});
    v.pluies = { ...v.pluies!, ete: v.pluies!.ete.map((x) => x - 60) };
    expect(lireLieu(v, lieu(-3, -60.5))!.nom).toBe('Neige et glace');
  }, 30000);
});

describe('le chemin d’une goutte', () => {
  it('elle ne remonte jamais', () => {
    for (const [la, lo] of [[46, 7.5], [27.99, 86.93], [-3, -60.5], [39, -99], [55, 48]]) {
      const { points } = trajet(u, lieu(la, lo))!;
      for (let i = 5; i < points.length; i += 3) expect(points[i], `${la} ${lo} ${i / 3}`).toBeLessThanOrEqual(points[i - 3] + 45);
      expect(points[points.length - 1]).toBeLessThan(points[2]);
    }
  });

  it('les vrais bassins : le Mississippi vers le golfe du Mexique, l’Everest vers le Bengale, la Volga dans la Caspienne, le Supérieur par le Saint-Laurent', () => {
    const vers = (la: number, lo: number, fin: Trajet['fin'], la1: number, lo1: number, ecart: number) => {
      const t = trajet(u, lieu(la, lo))!;
      expect(t.fin, `${la} ${lo}`).toBe(fin);
      const [a, o] = bout(t);
      expect(Math.hypot(a - la1, (o - lo1) * Math.cos(la1 * DEG)), `${la} ${lo} → ${a.toFixed(1)} ${o.toFixed(1)}`).toBeLessThan(ecart);
    };
    vers(39, -99, 'mer', 29.2, -90, 3);
    vers(27.99, 86.93, 'mer', 22.5, 89.5, 3);
    vers(55, 48, 'lac', 46, 48.5, 3);
    vers(47.7, -87.5, 'mer', 48, -68, 5);
  });

  it('au désert, l’air la boit en route ; sans pluie du tout, les fleuves aussi s’arrêtent ; la neige, elle, ne coule pas', () => {
    expect(trajet(u, lieu(23, 12))!.fin).toBe('seche');
    const sec = monde({});
    sec.flots = { ...sec.flots!, debit: new Float32Array(eaux.n) };
    expect(trajet(sec, lieu(46, 7.5))!.fin).toBe('seche');
    expect(trajet(u, lieu(-80, 60))).toBeNull();
    expect(direTrajet(null)).toBe('');
    expect(trajet(u, lieu(40, -40))).toBeNull();
  }, 30000);

  it('assez vite pour ne pas arrêter l’image', () => {
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) trajet(u, lieu(45 + i * 0.3, 5 + i));
    expect((performance.now() - t0) / 20).toBeLessThan(150);
  });
});
