import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Controleur, type Monde } from '../src/marcheur/controleur';
import { accelerationGlissement, G } from '../src/marcheur/lois';
import { aval, energies, forces, MASSE, resultante } from '../src/visualisation/forces';
import { Magnetoscope } from '../src/visualisation/magnetoscope';

const DEG = Math.PI / 180;
const normalePente = (a: number) => new THREE.Vector3(-Math.sin(a * DEG), Math.cos(a * DEG), 0);
const etat = (etat: 'debout' | 'glisse' | 'air', a = 0) => ({ auSol: etat !== 'air', etat, normale: normalePente(a), mu: 0.6 });

describe('forces sur le Marcheur', () => {
  it('debout sur le plat : P et N s’annulent, pas de frottement', () => {
    const l = forces(etat('debout'));
    expect(l.map((f) => f.cle)).toEqual(['P', 'N']);
    expect(l[0].vecteur.y).toBeCloseTo(-MASSE * G, 9);
    expect(resultante(l).length()).toBeCloseTo(0, 9);
  });

  it('debout sur 20° : N = m g cos θ, f = m g sin θ vers le haut, équilibre', () => {
    const l = forces(etat('debout', 20));
    const N = l.find((f) => f.cle === 'N')!;
    const f = l.find((f) => f.cle === 'f')!;
    expect(N.vecteur.length()).toBeCloseTo(MASSE * G * Math.cos(20 * DEG), 6);
    expect(f.vecteur.length()).toBeCloseTo(MASSE * G * Math.sin(20 * DEG), 6);
    expect(f.vecteur.dot(aval(normalePente(20)))).toBeLessThan(0); // vers le haut de la pente
    expect(resultante(l).length()).toBeCloseTo(0, 6);
  });

  it('glisse sur 41° : f = μ N et la somme des forces vaut m a, a = g (sin θ − μ cos θ)', () => {
    const l = forces(etat('glisse', 41));
    const f = l.find((x) => x.cle === 'f')!;
    const N = l.find((x) => x.cle === 'N')!;
    expect(f.vecteur.length()).toBeCloseTo(0.6 * N.vecteur.length(), 6);
    const somme = resultante(l);
    expect(somme.length() / MASSE).toBeCloseTo(accelerationGlissement(41), 6);
    expect(somme.clone().normalize().dot(aval(normalePente(41)))).toBeCloseTo(1, 6);
  });

  it('en l’air : le poids seul', () => {
    const l = forces(etat('air'));
    expect(l.map((f) => f.cle)).toEqual(['P']);
  });
});

describe('énergies', () => {
  it('Ec = ½ m v², Ep = m g h', () => {
    const e = energies(new THREE.Vector3(0, 2, 0), new THREE.Vector3(3, 0, 4));
    expect(e.v).toBe(5);
    expect(e.ec).toBeCloseTo(0.5 * MASSE * 25, 9);
    expect(e.ep).toBeCloseTo(MASSE * G * 2, 9);
    expect(e.em).toBeCloseTo(e.ec + e.ep, 9);
  });

  it('pendant un saut, l’énergie mécanique se conserve (à 1 % près)', () => {
    const plat: Monde = {
      sonder(o, d) {
        if (d.y > -0.99 || o.y < 0) return null;
        return { distance: o.y, point: new THREE.Vector3(o.x, 0, o.z), normale: new THREE.Vector3(0, 1, 0) };
      },
    };
    const c = new Controleur(plat, new THREE.Vector3());
    c.avancer(1 / 120, { x: 0, z: 0, courir: false, sauter: true });
    const em0 = energies(c.position, c.vitesse).em;
    for (let i = 0; i < 40; i++) {
      c.avancer(1 / 120, { x: 0, z: 0, courir: false, sauter: false });
      expect(Math.abs(energies(c.position, c.vitesse).em - em0) / em0).toBeLessThan(0.01);
    }
  });
});

describe('maître du temps', () => {
  it('le magnétoscope rend les instants à l’envers et garde au plus sa capacité', () => {
    const m = new Magnetoscope<number>(3);
    [1, 2, 3, 4].forEach((x) => m.enregistrer(x));
    expect(m.instants).toEqual([2, 3, 4]);
    expect(m.reculer()).toBe(3);
    expect(m.reculer()).toBe(2);
    expect(m.reculer()).toBe(2); // on ne remonte pas avant le premier instant gardé
  });

  it('un instantané du corps le remet exactement où il était', () => {
    const plat: Monde = { sonder: (o) => ({ distance: o.y, point: new THREE.Vector3(o.x, 0, o.z), normale: new THREE.Vector3(0, 1, 0) }) };
    const c = new Controleur(plat, new THREE.Vector3());
    c.avancer(0.5, { x: 1, z: 0, courir: false, sauter: false });
    const s = c.instantane();
    c.avancer(1, { x: 0, z: 1, courir: true, sauter: true });
    c.restaurer(s);
    expect(c.instantane()).toEqual(s);
  });
});
