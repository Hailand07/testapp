import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Monde } from '../src/marcheur/controleur';
import { avancerBille, Bille } from '../src/lois/billes';
import { creerLoi, hauteurOnde, Recueil, type Loi } from '../src/lois/lois';
import { ACIER, BASSINS, CYCLOTRON, experienceDe, KEPLER, OMEGA_CYCLOTRON, periodeOrbite, PLANETE, YOUNG } from '../src/experiences/catalogue';
import { decrire, simplifier } from '../src/experiences/description';

const vec = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const rien: Monde = { sonder: () => null };
const loi = (sorte: Loi['sorte'], portee: Loi['portee'], valeurs: Record<string, number>): Loi => ({ ...creerLoi(sorte, portee), valeurs: { ...creerLoi(sorte, portee).valeurs, ...valeurs } });
const vole = (r: Recueil, depart: number[], vitesse: number[], duree: number, chaque?: (b: Bille) => void) => {
  const b = new Bille(vec(depart), vec(vitesse));
  const pas = 1 / 120;
  for (let t = 0; t < duree - 1e-9; t += pas) {
    avancerBille(b, pas, rien, (p, v) => r.milieu(p, v));
    chaque?.(b);
  }
  return b;
};
const recueilExp = (id: string) => {
  const c = experienceDe(id)!.contenu();
  const r = new Recueil(c.lois);
  r.centreDeForme = (fid) => {
    const f = c.formes.find((x) => x.id === fid);
    return f ? new THREE.Vector3(f.position[0], f.position[1] + (f.dims.rayon ?? 0), f.position[2]) : null;
  };
  return r;
};

describe('les lois au-delà de la mécanique', () => {
  it('champ magnétique : un cercle de rayon v / (qB/m), parcouru en 2π m / (qB), à vitesse constante', () => {
    const r = new Recueil([loi('pesanteur', { type: 'univers' }, { g: 0 }), loi('magnetique', { type: 'univers' }, { B: 1.5, qm: 2 })]);
    const w = 3;
    const v = 4.5;
    let zMax = 0;
    let vMin = Infinity;
    let vMax = 0;
    const b = vole(r, [0, 5, 0], [v, 0, 0], (2 * Math.PI) / w, (x) => {
      zMax = Math.max(zMax, x.position.z);
      vMin = Math.min(vMin, x.vitesse.length());
      vMax = Math.max(vMax, x.vitesse.length());
    });
    expect(zMax).toBeCloseTo((2 * v) / w, 1); // diamètre
    expect(b.position.distanceTo(vec([0, 5, 0]))).toBeLessThan(0.05);
    expect(vMax - vMin).toBeLessThan(0.02 * v);
  });

  it('charge électrique : a = k / r², vers l’extérieur (et vers l’intérieur si k < 0)', () => {
    const r = new Recueil([loi('electrique', { type: 'zone', centre: [0, 0, 0], rayon: 20 }, { kq: 50 })]);
    const a1 = r.milieu(vec([2, 0, 0]), new THREE.Vector3()).aBille;
    const a2 = r.milieu(vec([4, 0, 0]), new THREE.Vector3()).aBille;
    expect(a1.x).toBeCloseTo(50 / 4, 9);
    expect(a1.x / a2.x).toBeCloseTo(4, 9);
    const attire = new Recueil([loi('electrique', { type: 'zone', centre: [0, 0, 0], rayon: 20 }, { kq: -50 })]);
    expect(attire.milieu(vec([0, 0, 3]), new THREE.Vector3()).aBille.z).toBeLessThan(0);
  });

  it('les champs et le fluide ne touchent pas le Marcheur (seulement les billes)', () => {
    const r = new Recueil([loi('magnetique', { type: 'univers' }, { B: 5, qm: 10 }), loi('fluide', { type: 'univers' }, { rho: 13600 })]);
    const m = r.milieu(vec([1, 1, 1]), vec([3, 0, 2]));
    expect(m.a.length()).toBe(0);
    expect(m.aBille.length()).toBeGreaterThan(0);
  });

  it('fluide (Archimède) : plus légère que le liquide elle monte, plus lourde elle coule ; vitesse limite', () => {
    const g = 9.81;
    const eau = (rhoBille: number, k = 2) => new Recueil([loi('fluide', { type: 'univers' }, { rho: 1000, rhoBille, k })]);
    // Accélération nette au repos : g (ρ/ρ_b − 1).
    const a = eau(500).milieu(new THREE.Vector3(), new THREE.Vector3());
    expect(a.aBille.y - a.g).toBeCloseTo(g, 9);
    expect(vole(eau(500), [0, 0, 0], [0, 0, 0], 2).position.y).toBeGreaterThan(0);
    // Acier dans l'eau : il coule, et sa vitesse tend vers g (1 − ρ/ρ_b) / k.
    const b = vole(eau(ACIER), [0, 0, 0], [0, 0, 0], 6);
    expect(-b.vitesse.y).toBeCloseTo((g * (1 - 1000 / ACIER)) / 2, 2);
    // Exactement aussi dense que l'eau : elle ne bouge pas.
    expect(Math.abs(vole(eau(1000), [0, 0, 0], [0, 0, 0], 2).position.y)).toBeLessThan(1e-9);
  });

  it('onde : superposition ; deux sources s’ajoutent sur la médiatrice, s’effacent à |r₁ − r₂| = λ/2', () => {
    const l = loi('onde', { type: 'zone', centre: [0, 0, 0], rayon: 8 }, { A: 0.3, lambda: 1.2, f: 0.5, sources: 2, ecart: 3 });
    let maxMilieu = 0;
    let maxNoeud = 0;
    for (let t = 0; t < 2; t += 0.01) {
      maxMilieu = Math.max(maxMilieu, Math.abs(hauteurOnde(l, 0, 4, t)));
      maxNoeud = Math.max(maxNoeud, Math.abs(hauteurOnde(l, 1.2 / 4, 0, t)));
    }
    expect(maxMilieu).toBeCloseTo(0.6, 2);
    expect(maxNoeud).toBeLessThan(1e-9);
    // Une seule source : l'onde se propage à λ f.
    const une = loi('onde', { type: 'zone', centre: [0, 0, 0], rayon: 8 }, { A: 0.3, lambda: 2, f: 0.5, sources: 1 });
    expect(hauteurOnde(une, 3, 0, 1)).toBeCloseTo(hauteurOnde(une, 2, 0, 0), 9);
  });
});

describe('les expériences au-delà', () => {
  it('Kepler : la lune lointaine (r × 2^⅔) met 2 fois plus longtemps, et revient à sa place', () => {
    expect(periodeOrbite(KEPLER.r2) / periodeOrbite(KEPLER.r1)).toBeCloseTo(2, 9);
    const r = recueilExp('kepler');
    for (const tir of experienceDe('kepler')!.tirs) {
      const rayon = vec(tir.depart).distanceTo(vec(PLANETE.centre));
      const b = vole(r, tir.depart, tir.vitesse, periodeOrbite(rayon));
      expect(b.position.distanceTo(vec(tir.depart))).toBeLessThan(0.06 * rayon);
    }
  });

  it('cyclotron : trois vitesses, trois rayons, et toutes reviennent au même instant', () => {
    const r = recueilExp('cyclotron');
    for (const v of CYCLOTRON.vitesses) {
      let zMax = 0;
      const b = vole(r, CYCLOTRON.centre, [v, 0, 0], (2 * Math.PI) / OMEGA_CYCLOTRON, (x) => (zMax = Math.max(zMax, x.position.z)));
      expect(b.position.distanceTo(vec(CYCLOTRON.centre))).toBeLessThan(0.05);
      expect(zMax).toBeCloseTo((2 * v) / OMEGA_CYCLOTRON, 1);
    }
  });

  it('Archimède : l’acier coule dans l’eau et l’huile, flotte sur le mercure', () => {
    const r = recueilExp('archimede');
    const fin = (x: number) => {
      let yMin = Infinity;
      const b = vole(r, [x, 2.5, 0], [0, 0, 0], 6, (q) => (yMin = Math.min(yMin, q.position.y)));
      return { yMin, y: b.position.y };
    };
    for (const b of BASSINS) {
      const f = fin(b.x);
      // Sur le mercure, elle s'enfonce un peu (elle tombe de 2,5 m), puis remonte flotter à la surface.
      if (b.rho > ACIER) expect(f.yMin > -2.4 && f.y > -1.2).toBe(true);
      else expect(f.yMin).toBeLessThan(-2.6);
    }
  });

  it('Young : la loi d’onde de l’expérience a deux sources écartées comme annoncé', () => {
    const l = experienceDe('young')!.contenu().lois[0];
    expect(l.sorte).toBe('onde');
    expect(l.valeurs).toMatchObject({ sources: 2, ecart: YOUNG.ecart, lambda: YOUNG.lambda });
  });
});

describe('décrire une scène en français', () => {
  it('un ravin, un pont en balsa qui le franchit, la pesanteur de la Lune', () => {
    const r = decrire('Un ravin de 6 m avec un pont en balsa, et la pesanteur de la Lune.');
    const [trou, pont] = r.paquet.formes;
    expect(trou.type).toBe('trou');
    expect(trou.dims.largeur).toBe(6);
    expect(pont.type).toBe('pont');
    expect(pont.materiau).toBe('balsa');
    expect(pont.position).toEqual(trou.position);
    expect(pont.dims.portee).toBeGreaterThan(trou.dims.largeur);
    expect(r.paquet.lois[0]).toMatchObject({ sorte: 'pesanteur', valeurs: { g: 1.62 } });
    expect(r.ignores).toEqual([]);
  });

  it('nombres, tailles et unités : « trois cubes de 2 m », « 50 cm de rayon », « 12 marches »', () => {
    const r = decrire('Trois cubes de 2 m, un cylindre de 4 m de haut et 50 cm de rayon, un escalier de 12 marches.');
    const f = r.paquet.formes;
    expect(f.filter((x) => x.type === 'cube').length).toBe(3);
    expect(f.find((x) => x.type === 'cube')!.dims.largeur).toBe(2);
    expect(f.find((x) => x.type === 'cylindre')!.dims).toMatchObject({ hauteur: 4, rayon: 0.5 });
    expect(f.find((x) => x.type === 'escalier')!.dims.marches).toBe(12);
    // Rangés côte à côte, sans se chevaucher.
    const xs = f.map((x) => x.position[0]);
    expect(new Set(xs).size).toBe(xs.length);
  });

  it('positions : « à gauche » se pose à gauche de tout, « dessus » sur la forme d’avant', () => {
    const r = decrire('Deux cubes de 2 m, une pyramide à gauche. Un cylindre de 3 m de haut, une boule dessus.');
    const f = r.paquet.formes;
    const pyr = f.find((x) => x.type === 'pyramide')!;
    expect(pyr.position[0] + pyr.dims.cote / 2).toBeLessThan(-1);
    const cyl = f.find((x) => x.type === 'cylindre')!;
    const boule = f.find((x) => x.type === 'sphere')!;
    expect(boule.position).toEqual([cyl.position[0], 3, cyl.position[2]]);
  });

  it('les lois : sans pesanteur, glace, vent fort vers l’est, champ magnétique, vagues', () => {
    const r = decrire('Sans pesanteur. Un sol glacé, du vent fort vers l’est, un champ magnétique et des vagues de deux sources.');
    const sortes = Object.fromEntries(r.paquet.lois.map((l) => [l.sorte, l.valeurs]));
    expect(sortes.pesanteur.g).toBe(0);
    expect(sortes.frottement.mu).toBe(0.05);
    expect(sortes.vent).toMatchObject({ a: 7, cap: 90 });
    expect(sortes.magnetique.B).toBe(1);
    expect(sortes.onde.sources).toBe(2);
  });

  it('un bassin de mercure : un trou et une bulle de fluide qui en remplit le fond', () => {
    const r = decrire('Un bassin de mercure de 4 m.');
    expect(r.paquet.formes[0]).toMatchObject({ type: 'trou', nom: 'Bassin' });
    const fl = r.paquet.lois.find((l) => l.sorte === 'fluide')!;
    expect(fl.valeurs.rho).toBe(13600);
    expect(fl.portee).toMatchObject({ type: 'zone' });
  });

  it('ce qu’il ne comprend pas, il le dit ; rien n’est exécuté', () => {
    const r = decrire('Une licorne qui danse ; alert(1) ; un cube.');
    expect(r.ignores).toContain('Une licorne qui danse');
    expect(r.paquet.formes.length).toBe(1);
    expect(decrire('').paquet.formes.length).toBe(0);
    expect(simplifier('Sphère Élevée’')).toBe("sphere elevee'");
  });

  it('des tailles folles sont ramenées dans les bornes', () => {
    const f = decrire('Un cube de 9000 m et une tour de 0,001 m.').paquet.formes;
    expect(f[0].dims.largeur).toBe(60);
    expect(f[1].dims.hauteur).toBe(2);
  });
});
