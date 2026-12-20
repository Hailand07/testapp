import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Monde } from '../src/marcheur/controleur';
import { Bille, avancerBille, ROULEMENT } from '../src/lois/billes';
import { creerLoi, G_TERRE, Recueil, type Loi } from '../src/lois/lois';
import { departCorps, DUREE_CHOC, FlechesCorps, forcesBille, ECHELLE_ACCELERATION, mouvementBille } from '../src/visualisation/flechesCorps';

/**
 * Règle d'AXIOME : pour tout corps, toutes les forces qui s'appliquent sur lui se voient, pendant qu'elles s'appliquent.
 * Ici : la liste des forces d'une bille est complète (leur somme est son accélération), et chaque flèche naît puis s'estompe.
 */

const loi = (sorte: Loi['sorte'], portee: Loi['portee'], valeurs: Record<string, number>): Loi => ({ ...creerLoi(sorte, portee), valeurs: { ...creerLoi(sorte, portee).valeurs, ...valeurs } });
const plat: Monde = {
  sonder(o, d, portee) {
    if (d.y >= -1e-9 || o.y < 0) return null;
    const t = -o.y / d.y;
    if (t > portee) return null;
    return { distance: t, point: o.clone().addScaledVector(d, t).setY(0), normale: new THREE.Vector3(0, 1, 0) };
  },
};
const somme = (l: { a: THREE.Vector3 }[]) => l.reduce((s, f) => s.add(f.a), new THREE.Vector3());
const regles = (r: Recueil) => (p: THREE.Vector3, v: THREE.Vector3) => r.milieu(p, v);

describe('les forces d’une bille', () => {
  it('en vol : chaque loi a sa flèche, et leur somme est l’accélération réelle', () => {
    const r = new Recueil([
      loi('vent', { type: 'univers' }, { a: 3, cap: 90, monte: 0 }),
      loi('magnetique', { type: 'univers' }, { B: 1, qm: 2 }),
      loi('fluide', { type: 'univers' }, { rho: 1000, rhoBille: 500, k: 1 }),
    ]);
    const b = new Bille(new THREE.Vector3(0, 5, 0), new THREE.Vector3(1, 0, 2));
    const liste = forcesBille(b, r, 0);
    const noms = liste.map((f) => f.nom);
    expect(noms).toEqual(expect.arrayContaining(['P = m g', 'Vent', 'F = q v × B', 'Π Archimède', 'Traînée']));
    const m = r.milieu(b.position, b.vitesse);
    const vraie = m.a.clone().add(m.aBille).add(new THREE.Vector3(0, -m.g, 0));
    expect(somme(liste).distanceTo(vraie)).toBeLessThan(1e-9);
  });

  it('sans loi, en vol : le poids seul', () => {
    const b = new Bille(new THREE.Vector3(0, 5, 0), new THREE.Vector3(2, 0, 0));
    const liste = forcesBille(b, new Recueil(), 0);
    expect(liste.map((f) => f.cle)).toEqual(['P']);
    expect(liste[0].a.y).toBeCloseTo(-G_TERRE, 9);
  });

  it('posée sur le sol : le poids et la réaction N, égaux et opposés', () => {
    const r = new Recueil();
    const b = new Bille(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3());
    b.contact = true;
    for (let i = 0; i < 30; i++) avancerBille(b, 1 / 60, plat, regles(r));
    const liste = forcesBille(b, r, 0);
    expect(liste.map((f) => f.cle).sort()).toEqual(['N', 'P']);
    expect(somme(liste).length()).toBeLessThan(1e-6);
  });

  it('elle roule : le frottement de roulement s’oppose à sa vitesse (c_r g)', () => {
    const r = new Recueil();
    const b = new Bille(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(3, 0, 0));
    b.contact = true;
    avancerBille(b, 1 / 60, plat, regles(r));
    const f = forcesBille(b, r, 0).find((x) => x.cle === 'f')!;
    expect(f).toBeTruthy();
    expect(f.a.x).toBeLessThan(0);
    expect(f.a.length()).toBeCloseTo(ROULEMENT * G_TERRE, 6);
  });

  it('un rebond : la poussée du choc se montre un instant, puis disparaît', () => {
    const r = new Recueil();
    const b = new Bille(new THREE.Vector3(0, 2, 0), new THREE.Vector3());
    let vu = false;
    for (let i = 0; i < 60 && !vu; i++) {
      avancerBille(b, 1 / 60, plat, regles(r));
      vu = forcesBille(b, r, 0).some((f) => f.cle === 'choc' && f.a.y > 0 && f.nom === 'N');
    }
    // Le choc est la réaction normale N de la surface : forte et brève.
    expect(vu).toBe(true);
    for (let t = 0; t < DUREE_CHOC + 0.05; t += 1 / 60) avancerBille(b, 1 / 60, plat, regles(r));
    expect(forcesBille(b, r, 0).some((f) => f.cle === 'choc')).toBe(false);
  });

  it('dans le mercure, la poussée d’Archimède dépasse le poids (l’acier flotte)', () => {
    const r = new Recueil([loi('fluide', { type: 'univers' }, { rho: 13600, rhoBille: 7800, k: 0 })]);
    const liste = forcesBille(new Bille(new THREE.Vector3(0, -1, 0), new THREE.Vector3()), r, 0);
    const pi = liste.find((f) => f.cle === 'archimede')!;
    const P = liste.find((f) => f.cle === 'P')!;
    expect(pi.a.y).toBeGreaterThan(-P.a.y);
    expect(pi.a.y / -P.a.y).toBeCloseTo(13600 / 7800, 9);
  });

  it('le Marcheur n’est pas changé : sans liste de parts, le milieu reste le même', () => {
    const r = new Recueil([loi('vent', { type: 'univers' }, { a: 3, cap: 0, monte: 1 })]);
    const p = new THREE.Vector3(1, 1, 1);
    const sans = r.milieu(p, new THREE.Vector3());
    const parts: never[] = [];
    const avec = r.milieu(p, new THREE.Vector3(), 0, {}, parts);
    expect(avec.a.equals(sans.a)).toBe(true);
    expect(avec.g).toBe(sans.g);
  });
});

describe('le mouvement d’une bille : vitesse et accélération', () => {
  it('en vol : v suit la vitesse, a = g vers le bas (la somme des forces)', () => {
    const r = new Recueil();
    const b = new Bille(new THREE.Vector3(0, 5, 0), new THREE.Vector3(3, 4, 0));
    const m = mouvementBille(b, forcesBille(b, r, 0));
    const v = m.find((x) => x.cle === 'v')!;
    const a = m.find((x) => x.cle === 'a')!;
    expect(v.nom).toBe('v = 5,0 m/s');
    expect(v.a.equals(b.vitesse)).toBe(true);
    expect(a.a.y).toBeCloseTo(-G_TERRE, 9);
    expect(a.nom).toBe('a = 9,8 m/s²');
  });

  it('dans le vent : a penche, c’est la somme du poids et du vent', () => {
    const r = new Recueil([loi('vent', { type: 'univers' }, { a: 3, cap: 90, monte: 0 })]);
    const b = new Bille(new THREE.Vector3(0, 5, 0), new THREE.Vector3(1, 0, 0));
    const a = mouvementBille(b, forcesBille(b, r, 0)).find((x) => x.cle === 'a')!;
    expect(a.a.x).toBeCloseTo(3, 9);
    expect(a.a.y).toBeCloseTo(-G_TERRE, 9);
  });

  it('posée, immobile : ni vitesse ni accélération (P et N s’annulent)', () => {
    const r = new Recueil();
    const b = new Bille(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3());
    b.contact = true;
    for (let i = 0; i < 30; i++) avancerBille(b, 1 / 60, plat, regles(r));
    expect(mouvementBille(b, forcesBille(b, r, 0))).toEqual([]);
  });
});

describe('les flèches des corps', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  it('une force naît en grandissant, puis s’estompe quand elle cesse d’agir', () => {
    const f = new FlechesCorps();
    const P = [{ cle: 'P', nom: 'P = m g', a: new THREE.Vector3(0, -9.81, 0) }];
    for (let i = 0; i < 6; i++) {
      f.corps('b1', new THREE.Vector3(0, 3, 0), 0.12, P, { etiqueter: true });
      f.dessiner(1 / 60, camera);
    }
    const debut = f.liste()[0];
    expect(debut.alpha).toBeGreaterThan(0.2);
    expect(debut.longueur).toBeLessThan(9.81 * ECHELLE_ACCELERATION);
    expect(f.etiquettes[0]?.texte).toBe('P = m g');
    for (let i = 0; i < 60; i++) {
      f.corps('b1', new THREE.Vector3(0, 3, 0), 0.12, P);
      f.dessiner(1 / 60, camera);
    }
    expect(f.liste()[0].alpha).toBe(1);
    expect(f.liste()[0].longueur).toBeCloseTo(9.81 * ECHELLE_ACCELERATION, 2);
    // Elle cesse d'agir (la bille est posée sur une surface qui la porte… ou le corps disparaît) : fondu en 0,6 s.
    for (let i = 0; i < 18; i++) {
      f.corps('b1', new THREE.Vector3(0, 3, 0), 0.12, []);
      f.dessiner(1 / 60, camera);
    }
    expect(f.liste()[0].alpha).toBeGreaterThan(0.3);
    expect(f.liste()[0].alpha).toBeLessThan(0.8);
    for (let i = 0; i < 30; i++) {
      f.corps('b1', new THREE.Vector3(0, 3, 0), 0.12, []);
      f.dessiner(1 / 60, camera);
    }
    expect(f.nombre).toBe(0);
  });

  it('les flèches partent du bord du corps, et le poids ne s’enfonce pas dans le sol', () => {
    const droite = new THREE.Vector3(1, 0, 0);
    const c = new THREE.Vector3(0, 0.12, 0);
    const h = departCorps(c, 0.12, new THREE.Vector3(0.5, 0, 0), droite);
    expect(h.distanceTo(c)).toBeGreaterThan(0.12);
    const P = new THREE.Vector3(0, -0.59, 0);
    const d = departCorps(c, 0.12, P, droite, 0);
    expect(d.y + P.y).toBeGreaterThan(0);
    expect(Math.abs(d.x)).toBeGreaterThan(0.12);
    const N = departCorps(c, 0.12, new THREE.Vector3(0, 0.59, 0), droite, 0);
    expect(N.y).toBeCloseTo(0, 9);
    expect(N.x).toBeLessThan(0);
  });
});
