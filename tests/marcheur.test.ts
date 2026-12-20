import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Controleur, VITESSE_MARCHE, type Entree, type Monde } from '../src/marcheur/controleur';
import { accelerationGlissement, G, PENTE_LIMITE, vitesseChute, vitesseSaut } from '../src/marcheur/lois';
import { attitude, CORPS, REPOS, squelette } from '../src/marcheur/pose';

const DEG = Math.PI / 180;

/** Un monde fait d'un relief y = h(x, z) (les rayons vers le bas seulement). */
function relief(h: (x: number, z: number) => number, n: (x: number, z: number) => THREE.Vector3): Monde {
  return {
    sonder(o, d) {
      if (d.y > -0.99) return null;
      const y = h(o.x, o.z);
      if (y > o.y) return null;
      return { distance: o.y - y, point: new THREE.Vector3(o.x, y, o.z), normale: n(o.x, o.z) };
    },
  };
}
const plat = relief(() => 0, () => new THREE.Vector3(0, 1, 0));
/** Plan incliné d'angle a (degrés) qui monte vers +x à partir de x = x0. */
const pente = (a: number, x0?: number) => {
  const t = Math.tan(a * DEG);
  return relief(
    (x) => (x0 === undefined ? x * t : Math.max(0, (x - x0) * t)),
    (x) => (x0 === undefined || x > x0 ? new THREE.Vector3(-Math.sin(a * DEG), Math.cos(a * DEG), 0) : new THREE.Vector3(0, 1, 0)),
  );
};
const rien: Entree = { x: 0, z: 0, courir: false, sauter: false };
const simuler = (c: Controleur, secondes: number, e: Entree) => {
  for (let t = 0; t < secondes; t += 1 / 60) c.avancer(1 / 60, e);
};

describe('lois du Marcheur', () => {
  it('limite de glissement : arctan(0,6) ≈ 31°', () => {
    expect(PENTE_LIMITE).toBeCloseTo(30.96, 2);
  });
  it('glissade : a = g (sin θ − μ cos θ), nulle sous la limite', () => {
    expect(accelerationGlissement(20)).toBe(0);
    expect(accelerationGlissement(41.2)).toBeCloseTo(G * (Math.sin(41.2 * DEG) - 0.6 * Math.cos(41.2 * DEG)), 9);
    expect(accelerationGlissement(90, 0.6)).toBeCloseTo(G, 9);
  });
  it('saut et chute : v = √(2 g h)', () => {
    expect(vitesseSaut(1)).toBeCloseTo(4.429, 3);
    expect(vitesseChute(2)).toBeCloseTo(6.264, 3);
  });
});

describe('contrôleur du Marcheur', () => {
  it('sur le plat, il marche à sa vitesse et reste au sol', () => {
    const c = new Controleur(plat, new THREE.Vector3(0, 0, 0));
    simuler(c, 2, { ...rien, z: 1 });
    expect(c.auSol).toBe(true);
    expect(c.position.y).toBe(0);
    expect(c.vitesse.z).toBeCloseTo(VITESSE_MARCHE, 2);
    expect(c.etat).toBe('marche');
  });

  it('il monte une pente de 20° (tan 20° ≤ 0,6)', () => {
    const c = new Controleur(pente(20), new THREE.Vector3(0, 0, 0));
    simuler(c, 2, { ...rien, x: 1 });
    expect(c.position.y).toBeGreaterThan(0.8);
    expect(c.etat).toBe('marche');
  });

  it('il bute sur une pente de 41° et ne monte pas', () => {
    const c = new Controleur(pente(41, 1), new THREE.Vector3(0, 0, 0));
    simuler(c, 3, { ...rien, x: 1 });
    expect(c.etat).toBe('bloque');
    expect(c.penteDevant).toBeCloseTo(41, 5);
    expect(c.position.x).toBeLessThan(1.05);
    expect(c.position.y).toBeLessThan(0.05);
  });

  it('posé sur 41°, il glisse avec a = g (sin θ − μ cos θ)', () => {
    const c = new Controleur(pente(41), new THREE.Vector3(0, 0, 0));
    simuler(c, 1, rien);
    expect(c.etat).toBe('glisse');
    expect(c.vitesseGlisse).toBeCloseTo(accelerationGlissement(41) * 1, 1);
    expect(c.vitesse.x).toBeLessThan(0); // vers le bas de la pente
    expect(c.vitesse.length()).toBeCloseTo(c.vitesseGlisse, 6); // la vitesse suit la pente (part verticale comprise)
    expect(c.vitesse.y).toBeLessThan(0);
  });

  it('il saute à 1 m de haut', () => {
    const c = new Controleur(plat, new THREE.Vector3(0, 0, 0));
    let haut = 0;
    c.avancer(1 / 120, { ...rien, sauter: true });
    for (let i = 0; i < 240; i++) {
      c.avancer(1 / 120, rien);
      haut = Math.max(haut, c.position.y);
    }
    expect(haut).toBeCloseTo(1, 1);
    expect(c.auSol).toBe(true);
  });

  it('il tombe dans un trou de 2 m et touche le fond', () => {
    const trou = relief((x) => (x > 1 && x < 4 ? -2 : 0), () => new THREE.Vector3(0, 1, 0));
    const c = new Controleur(trou, new THREE.Vector3(0, 0, 0));
    simuler(c, 0.9, { ...rien, x: 1 });
    simuler(c, 1.5, rien);
    expect(c.position.y).toBeCloseTo(-2, 5);
    expect(c.auSol).toBe(true);
    expect(c.derniereChute).toBeCloseTo(2, 5);
  });

  it('une marche de 30 cm s’enjambe', () => {
    const marche = relief((x) => (x > 1 ? 0.3 : 0), () => new THREE.Vector3(0, 1, 0));
    const c = new Controleur(marche, new THREE.Vector3(0, 0, 0));
    simuler(c, 1.5, { ...rien, x: 1 });
    expect(c.position.y).toBeCloseTo(0.3, 5);
    expect(c.position.x).toBeGreaterThan(1.5);
  });
});

describe('squelette du bonhomme', () => {
  it('debout, ses pieds touchent le sol et il mesure environ 1,35 m', () => {
    const s = squelette(REPOS);
    expect(Math.min(s.piedG[1], s.piedD[1])).toBeCloseTo(0, 9);
    const sommet = s.tete[1] + CORPS.tete;
    expect(sommet).toBeGreaterThan(1.25);
    expect(sommet).toBeLessThan(1.45);
  });
  it('en marchant, toujours un pied au sol et les bras opposés aux jambes', () => {
    for (let p = 0; p < Math.PI * 2; p += 0.3) {
      const a = attitude('marche', p, 0);
      const s = squelette(a);
      expect(Math.min(s.piedG[1], s.piedD[1])).toBeCloseTo(0, 9);
      expect(Math.sign(a.brasG) || 0).toBe(-Math.sign(a.cuisseG) || 0);
    }
  });
});
