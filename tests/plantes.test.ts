import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEG, JOUR } from '../src/univers/astres';
import { Eaux } from '../src/univers/eaux';
import { altitudesClimat } from '../src/univers/meteo';
import { pousser, taille, type Reglage, type Vert } from '../src/univers/plantes';
import { pleuvoir } from '../src/univers/pluie';
import { Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
import { arc, Vue } from '../src/univers/vue';
import { lire, lireGris } from './images';

const relief = new Relief(async (nom) => lire(nom));
const eaux = new Eaux(lireGris('eaux'), JSON.parse(readFileSync('public/relief/eaux.json', 'utf8')));
let alt: Float32Array;
let u: Univers;
function monde(lois: Record<string, number>): Univers {
  const v = new Univers();
  for (const [c, x] of Object.entries(lois)) v.registre.changer(c, x);
  // Le climat prend le temps de suivre ses lois.
  for (let j = 0; j < 73 * 15 && Object.keys(lois).length; j++) v.avancer(5 * JOUR);
  const p = pleuvoir(v.entree(alt));
  Object.assign(v, { eaux, relief, pluies: p, flots: eaux.couler(p) });
  return v;
}
const lieu = (la: number, lo: number) => ({ latitude: la * DEG, longitude: lo * DEG });
const vert = (la: number, lo: number, h = Math.max(1, relief.a(la * DEG, lo * DEG, 20000)), w = u) => w.vert(lieu(la, lo), h) as Vert;

beforeAll(async () => {
  await relief.charger();
  const g = relief.globes[0];
  alt = altitudesClimat(g.t, g.l, g.h);
  u = monde({});
}, 60000);

describe('les plantes viennent des lois', () => {
  const R: Reglage = { photo: 0.6, bois: 0.25, gamma: 6.5, mer: 0 };

  it('sans lumière, sans eau ou sans chaleur, rien ne pousse', () => {
    expect(pousser(0, 298, 0.8, 0, R).pousse).toBe(0);
    expect(pousser(400, 298, 0, 0, R).pousse).toBe(0);
    expect(pousser(400, 277, 0.8, 0, R).pousse).toBe(0);
    expect(pousser(400, 298, 0.8, 0, R).pousse).toBeGreaterThan(1);
  });

  it('forêt en Amazonie, au Congo, à Bornéo et en France ; ni au Sahara, ni en Antarctique, ni au Groenland', () => {
    for (const [la, lo] of [[-3, -60], [-1, 22], [1, 114], [48, 2]]) expect(vert(la, lo).arbres, `${la} ${lo}`).toBeGreaterThan(0.6);
    for (const [la, lo] of [[23, 10], [28, 28], [-80, 0], [72, -40]]) expect(vert(la, lo).arbres, `${la} ${lo}`).toBeLessThan(0.05);
  });

  it('une forêt tropicale fait environ 2 kg de matière par m² et par an, à un facteur deux près', () => {
    expect(vert(-3, -60).pousse).toBeGreaterThan(1);
    expect(vert(-3, -60).pousse).toBeLessThan(4);
  });

  it('entre 25 et 50 % des terres sont boisées (sans les humains ; 31 % aujourd’hui avec eux)', () => {
    expect(u.boisees).toBeGreaterThan(0.25);
    expect(u.boisees).toBeLessThan(0.5);
  });

  it('la forêt s’arrête d’elle-même en montagne : vers 2 000 m dans les Alpes, bien plus haut à l’équateur', () => {
    const limite = (la: number, lo: number) => { let h = 300; while (h < 7000 && vert(la, lo, h).arbres > 0.3) h += 50; return h; };
    expect(limite(46.5, 8)).toBeGreaterThan(1500);
    expect(limite(46.5, 8)).toBeLessThan(2800);
    expect(limite(0, 37)).toBeGreaterThan(2900);
    expect(limite(0, 37)).toBeLessThan(4600);
  });

  it('si la plante garde moins de lumière, ou si le bois coûte plus cher, la forêt recule', () => {
    const avant = u.boisees;
    u.registre.changer('photo', 0.1);
    expect(u.boisees).toBeLessThan(avant * 0.5);
    u.registre.changer('photo', 0.6);
    u.registre.changer('bois', 1);
    expect(u.boisees).toBeLessThan(avant * 0.6);
    u.registre.retablir();
    expect(u.boisees).toBe(avant);
  });

  it('sans effet de serre, plus une forêt', () => {
    expect(monde({ tau: 0 }).boisees).toBeLessThan(0.02);
  }, 30000);

  it('une graine devient arbre, puis laisse la place', () => {
    const t = Array.from({ length: 100 }, (_, i) => taille(i, 0, 100));
    expect(t[0]).toBe(0);
    for (let i = 1; i < 97; i++) expect(t[i]).toBeGreaterThan(t[i - 1]);
    expect(taille(99.99, 0, 100)).toBeLessThan(0.01);
  });
});

describe('explorer', () => {
  const ouvrir = (D: number) => {
    const v = new Vue();
    [v.foyer, v.D, v.lieu] = ['terre', D, lieu(45, 7)];
    for (let i = 0; i < 80; i++) v.placer(0.1, u);
    return v;
  };

  it('on zoome là où pointe la souris : le lieu visé ne bouge pas de l’écran', () => {
    for (const D of [1e7, 1e6, 2e4, 900]) {
      const v = ouvrir(D);
      const vise = v.lieuVu(u, 0.4, -0.3, 1.7)!;
      const depart = { ...v.lieu };
      for (let i = 0; i < 6; i++) v.zoomerVers(0.85, u, 0.4, -0.3, 1.7);
      expect(v.D).toBeCloseTo(D * 0.85 ** 6, 3);
      expect(arc(v.lieu, depart), `${D}`).toBeGreaterThan(0);
      // À quelques pixels près (l'image fait 2 × TAN × D de haut).
      expect((arc(v.lieuVu(u, 0.4, -0.3, 1.7)!, vise) * 6.371e6) / v.D, `${D}`).toBeLessThan(0.03);
    }
  });

  it('d’aussi loin que tout le globe, on arrive bien au lieu visé', () => {
    const v = ouvrir(3e7);
    const vise = v.lieuVu(u, 0.1, 0.1, 1.7)!;
    for (let i = 0; i < 40; i++) { v.zoomerVers(0.82, u, 0.1, 0.1, 1.7); v.placer(0.03, u); }
    expect(v.D).toBeLessThan(2e4);
    expect(arc(v.lieu, vise)).toBeLessThan(0.02);
  });

  it('on glisse : le sol suit le doigt, dans les quatre sens', () => {
    for (const [dx, dy] of [[0.2, 0], [-0.2, 0], [0, 0.15], [0, -0.15]]) {
      const v = ouvrir(5e4);
      const pris = v.lieuVu(u, 0, 0, 1.7)!;
      v.saisir(u, 0, 0, 1.7);
      for (let i = 0; i < 10; i++) expect(v.trainer(u, (dx * i) / 10, (dy * i) / 10, (dx * (i + 1)) / 10, (dy * (i + 1)) / 10, 1.7)).toBe(true);
      expect((arc(v.lieuVu(u, dx, dy, 1.7)!, pris) * 6.371e6) / v.D).toBeLessThan(0.05);
    }
  });

  it('au ras du sol aussi on se déplace, sans tourner autour de rien', () => {
    const v = ouvrir(7);
    const [depart, azimut] = [{ ...v.lieu }, v.azimut];
    v.saisir(u, 0, -0.4, 1.7);
    for (let i = 0; i < 40; i++) v.trainer(u, 0, -0.4, 0.05, -0.4, 1.7);
    expect(arc(v.lieu, depart) * 6.371e6).toBeGreaterThan(5);
    expect(v.azimut).toBeCloseTo(azimut, 3);
  });

  it('le globe tourne sans jamais se bloquer : par-dessus le pôle, et tout autour', () => {
    const v = ouvrir(2e7);
    let [haut, bas] = [-9, 9];
    // Toujours le même geste vers le bas : on monte au nord, on passe le pôle, on redescend de l'autre côté.
    for (let i = 0; i < 400; i++) {
      const avant = { ...v.lieu };
      v.saisir(u, 0, 0, 1.7);
      expect(v.trainer(u, 0, 0.03, 0, -0.03, 1.7)).toBe(true);
      expect(arc(avant, v.lieu), `pas ${i}`).toBeGreaterThan(0.005);
      haut = Math.max(haut, v.lieu.latitude);
      bas = Math.min(bas, v.lieu.latitude);
    }
    expect(haut).toBeGreaterThan(1.5);
    expect(bas).toBeLessThan(-1.5);
  });

  it('lâché en mouvement, le globe continue un peu, puis s’arrête', () => {
    const v = ouvrir(2e7);
    const depart = { ...v.lieu };
    v.saisir(u, 0, 0, 1.7);
    v.lancer(1, 0, 1.7);
    for (let i = 0; i < 100; i++) v.placer(0.03, u);
    const fin = { ...v.lieu };
    expect(arc(depart, fin)).toBeGreaterThan(0.1);
    for (let i = 0; i < 100; i++) v.placer(0.03, u);
    expect(arc(v.lieu, fin)).toBeLessThan(1e-3);
  });

  it('s’envoler vers un lieu : on s’y pose exactement, à la distance voulue', () => {
    const v = ouvrir(500);
    let max = 0;
    v.voler(lieu(-33, 151), 7, u);
    for (let i = 0; i < 300; i++) { v.placer(0.03, u); max = Math.max(max, v.D); }
    expect(arc(v.lieu, lieu(-33, 151))).toBeLessThan(1e-9);
    expect(v.D).toBeCloseTo(7, 6);
    expect(max).toBeGreaterThan(5e6);
  });

  it('viser un astre ne fait pas sauter l’image ; en s’approchant, il vient au milieu', () => {
    const v = new Vue();
    v.placer(0, u);
    const avant = v.cible;
    v.viser('mars', u);
    v.placer(0, u);
    expect(Math.hypot(...v.cible.map((x, i) => x - avant[i]))).toBeLessThan(1e3);
    for (let i = 0; i < 60; i++) { v.zoomer(0.75, u); v.placer(0.016, u); }
    const p = u.systeme.position(u.systeme.de('mars'));
    expect(Math.hypot(...v.cible.map((x, i) => x - p[i]))).toBeLessThan(v.D * 0.01);
  });
});
