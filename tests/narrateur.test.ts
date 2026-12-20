import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Controleur, type Entree, type Monde } from '../src/marcheur/controleur';
import { forcesPermanentes, Narrateur, type Note } from '../src/visualisation/narrateur';

const DEG = Math.PI / 180;
const plat: Monde = {
  sonder(o, d) {
    if (d.y > -0.99 || o.y < 0) return null;
    return { distance: o.y, point: new THREE.Vector3(o.x, 0, o.z), normale: new THREE.Vector3(0, 1, 0) };
  },
};
const pente41: Monde = {
  sonder(o, d) {
    if (d.y > -0.99) return null;
    const y = o.x * Math.tan(41 * DEG);
    if (y > o.y) return null;
    return { distance: o.y - y, point: new THREE.Vector3(o.x, y, o.z), normale: new THREE.Vector3(-Math.sin(41 * DEG), Math.cos(41 * DEG), 0) };
  },
};
const rien: Entree = { x: 0, z: 0, courir: false, sauter: false };

/** Simule et rend la suite des notes vues (une par pas de 1/60 s). */
function jouer(c: Controleur, n: Narrateur, secondes: number, e: Entree): (Note | null)[] {
  const notes: (Note | null)[] = [];
  for (let t = 0; t < secondes; t += 1 / 60) {
    c.avancer(1 / 60, e);
    notes.push(n.avancer(1 / 60, c));
    e = { ...e, sauter: false };
  }
  return notes;
}
const cles = (note: Note | null | undefined) => note?.fleches.map((f) => f.cle).sort().join('') ?? '';

describe('le narrateur ne montre que ce qui concerne l’action', () => {
  it('immobile : P et N apparaissent, puis s’estompent', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    const n = new Narrateur();
    const notes = jouer(c, n, 6, rien);
    expect(notes[10]).toBeNull(); // pas tout de suite
    expect(cles(notes[60])).toBe('NP');
    expect(notes[60]!.id).toBe('immobile');
    expect(notes[notes.length - 1]).toBeNull(); // puis plus rien
  });

  it('il se met en marche : v et le frottement vers l’avant, puis seulement v, puis plus rien', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    const n = new Narrateur();
    jouer(c, n, 5, rien);
    const notes = jouer(c, n, 6, { ...rien, z: 1 });
    const demarre = notes.find((x) => x?.id === 'demarre')!;
    expect(cles(demarre)).toBe('fv');
    expect(demarre.fleches.find((f) => f.cle === 'f')!.vecteur.z).toBeGreaterThan(0);
    expect(notes.some((x) => x?.id === 'marche' && cles(x) === 'v')).toBe(true);
    expect(notes[notes.length - 1]).toBeNull();
  });

  it('il s’arrête : le frottement agit à l’envers du mouvement', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    const n = new Narrateur();
    jouer(c, n, 3, { ...rien, z: 1 });
    const notes = jouer(c, n, 1.5, rien);
    const freine = notes.find((x) => x?.id === 'freine')!;
    expect(freine.fleches.find((f) => f.cle === 'f')!.vecteur.z).toBeLessThan(0);
  });

  it('saut : le poids seul et la vitesse, avec les énergies', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    const n = new Narrateur();
    jouer(c, n, 1, rien);
    const notes = jouer(c, n, 0.9, { ...rien, sauter: true });
    const saut = notes.find((x) => x?.id === 'saut')!;
    expect(cles(saut)).toBe('Pv');
    expect(saut.chiffres).toMatch(/Em = \d+ J/);
    expect(notes.some((x) => x?.id === 'chute')).toBe(true);
  });

  it('glissade : P, N, f = μ N et la résultante ΣF', () => {
    const c = new Controleur(pente41, new THREE.Vector3());
    const n = new Narrateur();
    const notes = jouer(c, n, 0.5, rien);
    const g = notes.find((x) => x?.id === 'glisse')!;
    expect(cles(g)).toBe('NPRf');
  });
});

describe('règle d’AXIOME : toutes les forces du Marcheur, en permanence', () => {
  const avance = (c: Controleur, s: number, e: Entree = rien) => {
    for (let t = 0; t < s; t += 1 / 60) c.avancer(1 / 60, e);
  };
  const noms = (c: Controleur) => forcesPermanentes(c).map((f) => f.cle).sort().join('');

  it('debout : P et N, longtemps après que le narrateur s’est tu', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    avance(c, 20);
    expect(noms(c)).toBe('NP');
    const [N, P] = ['N', 'P'].map((k) => forcesPermanentes(c).find((f) => f.cle === k)!);
    expect(N.vecteur.clone().add(P.vecteur).length()).toBeLessThan(1);
  });

  it('en l’air : le poids seul', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    avance(c, 0.5);
    c.avancer(1 / 60, { ...rien, sauter: true });
    avance(c, 0.15);
    expect(c.auSol).toBe(false);
    expect(noms(c)).toBe('P');
  });

  it('sur une pente trop raide : P, N et le frottement', () => {
    const c = new Controleur(pente41, new THREE.Vector3(2, 2 * Math.tan(41 * DEG), 0));
    avance(c, 1);
    expect(noms(c)).toBe('NPf');
  });

  it('dans le vent : la poussée F des lois du lieu s’ajoute', () => {
    const c = new Controleur(plat, new THREE.Vector3());
    c.regles = () => ({ g: 9.81, mu: 0.6, a: new THREE.Vector3(3, 0, 0) });
    avance(c, 1);
    expect(noms(c)).toContain('F');
    expect(forcesPermanentes(c).find((f) => f.cle === 'F')!.etiquette).toBe('F = 180 N');
  });
});
