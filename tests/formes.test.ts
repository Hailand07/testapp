import { describe, expect, it } from 'vitest';
import {
  DEFINITIONS, EQUATION_DEFAUT, TYPES, appliquerEchelle, creerForme, dupliquerForme, nomLibre, normaliserDims,
  normaliserScene, penteForme, sceneExemple,
} from '../src/monde/formes';
import { Historique } from '../src/monde/historique';
import { DEG } from '../src/physique/pente';

describe('formes', () => {
  it('crée chaque type avec ses dimensions par défaut', () => {
    for (const t of TYPES) {
      const f = creerForme(t);
      expect(Object.keys(f.dims).sort()).toEqual(DEFINITIONS[t].dimensions.map((d) => d.cle).sort());
    }
    expect(creerForme('surface').equation).toBe(EQUATION_DEFAUT);
  });

  it('donne des noms uniques et lisibles', () => {
    const a = creerForme('cube');
    const b = creerForme('cube', [a]);
    expect(a.nom).toBe('Cube');
    expect(b.nom).toBe('Cube 2');
    expect(nomLibre('cube', [a, b])).toBe('Cube 3');
    expect(a.id).not.toBe(b.id);
  });

  it('borne les dimensions et arrondit le nombre de marches', () => {
    expect(normaliserDims('cube', { largeur: -5, hauteur: 999 })).toEqual({ largeur: 0.1, hauteur: 60, profondeur: 2 });
    expect(normaliserDims('escalier', { marches: 7.6 }).marches).toBe(8);
  });

  it('garde un trou à plat, dans le sol', () => {
    const t = creerForme('trou', [], [1, 5, 2]);
    expect(t.position).toEqual([1, 0, 2]);
    const s = normaliserScene({ formes: [{ type: 'trou', position: [0, 3, 0], rotation: [40, 30, 10] }] });
    expect(s.formes[0].position[1]).toBe(0);
    expect(s.formes[0].rotation).toEqual([0, 30, 0]);
  });

  it('duplique à côté, avec un nouvel identifiant', () => {
    const a = creerForme('rampe');
    const b = dupliquerForme(a, [a]);
    expect(b.id).not.toBe(a.id);
    expect(b.dims).toEqual(a.dims);
    expect(b.position[0]).toBeCloseTo(a.position[0] + 1.5);
  });

  it('calcule les pentes', () => {
    const p = creerForme('pyramide');
    p.dims = { cote: 4, hauteur: 2 };
    expect(penteForme(p)! / DEG).toBeCloseTo(45, 8);
    const r = creerForme('rampe');
    r.dims = { longueur: 4, largeur: 2, hauteur: 4 };
    expect(penteForme(r)! / DEG).toBeCloseTo(45, 8);
    expect(penteForme(creerForme('sphere'))).toBeNull();
  });
});

describe('scène importée', () => {
  it('écarte ce qui est inutilisable et répare le reste', () => {
    const s = normaliserScene({
      formes: [
        { type: 'cube', dims: { largeur: 3 }, position: [1, 2, 3] },
        { type: 'licorne' },
        null,
        { type: 'sphere', id: 'x', position: ['a', 1e9] },
        { type: 'sphere', id: 'x' },
      ],
    });
    expect(s.formes.map((f) => f.type)).toEqual(['cube', 'sphere', 'sphere']);
    expect(s.formes[0].dims.largeur).toBe(3);
    expect(s.formes[1].position).toEqual([0, 500, 0]);
    expect(s.formes[1].id).not.toBe(s.formes[2].id);
  });

  it('accepte n’importe quoi sans planter', () => {
    expect(normaliserScene('du texte').formes).toEqual([]);
    expect(normaliserScene({ formes: 'non' }).formes).toEqual([]);
  });

  it('relit telle quelle une scène qu’elle a produite', () => {
    const s = sceneExemple();
    expect(normaliserScene(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe('historique', () => {
  it('annule et rétablit dans l’ordre', () => {
    const h = new Historique(0);
    h.pousser(1);
    h.pousser(2);
    expect(h.annuler()).toBe(1);
    expect(h.annuler()).toBe(0);
    expect(h.peutAnnuler).toBe(false);
    expect(h.annuler()).toBe(0);
    expect(h.retablir()).toBe(1);
    h.pousser(5);
    expect(h.peutRetablir).toBe(false);
    expect(h.annuler()).toBe(1);
  });

  it('respecte sa limite de taille', () => {
    const h = new Historique(0, 3);
    for (let i = 1; i <= 10; i++) h.pousser(i);
    let n = 0;
    while (h.peutAnnuler) {
      h.annuler();
      n++;
    }
    expect(n).toBe(3);
    expect(h.courant).toBe(7);
  });

  it('remplace sans créer d’étape', () => {
    const h = new Historique('a');
    h.remplacer('b');
    expect(h.peutAnnuler).toBe(false);
    expect(h.courant).toBe('b');
  });
});

describe('étirement', () => {
  it('étire un cube axe par axe', () => {
    const c = creerForme('cube');
    expect(appliquerEchelle(c, [2, 0.5, 1]).dims).toEqual({ largeur: 4, hauteur: 1, profondeur: 2 });
  });

  it('garde une sphère ronde et un cylindre rond', () => {
    const s = creerForme('sphere');
    expect(appliquerEchelle(s, [2, 2, 2]).dims.rayon).toBeCloseTo(2);
    const c = creerForme('cylindre');
    const e = appliquerEchelle(c, [3, 1, 1]);
    expect(e.dims.rayon).toBeCloseTo(0.7 * 2);
    expect(e.dims.hauteur).toBeCloseTo(2.6);
  });

  it('reste dans les bornes', () => {
    const c = creerForme('cube');
    expect(appliquerEchelle(c, [1000, 0, 1]).dims).toEqual({ largeur: 60, hauteur: 0.1, profondeur: 2 });
  });
});
