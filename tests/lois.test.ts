import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Controleur, HAUTEUR_SAUT, type Entree, type Monde } from '../src/marcheur/controleur';
import { Bille, avancerBille, energieMassique, RAYON_BILLE, RESTITUTION } from '../src/lois/billes';
import { chargerLois, compilerLibre, creerLoi, equationDe, G_TERRE, MU_DEFAUT, normaliserLoi, Recueil, sauverLois, type Loi } from '../src/lois/lois';
import { Narrateur } from '../src/visualisation/narrateur';

const v0 = new THREE.Vector3();
const ici = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Un sol plat y = 0, vu par des rayons dans toutes les directions. */
const plat: Monde = {
  sonder(o, d, portee) {
    if (d.y >= -1e-9 || o.y < 0) return null;
    const t = -o.y / d.y;
    if (t > portee) return null;
    return { distance: t, point: o.clone().addScaledVector(d, t).setY(0), normale: new THREE.Vector3(0, 1, 0) };
  },
};
const rien: Entree = { x: 0, z: 0, courir: false, sauter: false };

describe('le recueil des lois', () => {
  it('sans loi : la Terre, μ = 0,6, aucune poussée', () => {
    const m = new Recueil().milieu(ici(), v0);
    expect(m.g).toBe(G_TERRE);
    expect(m.mu).toBe(MU_DEFAUT);
    expect(m.a.length()).toBe(0);
  });

  it('une bulle « Lune » change g dedans seulement', () => {
    const r = new Recueil([{ ...creerLoi('pesanteur', { type: 'zone', centre: [0, 0, 0], rayon: 4 }), valeurs: { g: 1.62 } }]);
    expect(r.milieu(ici(1, 1, 1), v0).g).toBe(1.62);
    expect(r.milieu(ici(10, 0, 0), v0).g).toBe(G_TERRE);
  });

  it('la plus petite bulle l’emporte sur la grande, et sur l’univers', () => {
    const r = new Recueil([
      { ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g: 3.71 } },
      { ...creerLoi('pesanteur', { type: 'zone', centre: [0, 0, 0], rayon: 10 }), valeurs: { g: 1.62 } },
      { ...creerLoi('pesanteur', { type: 'zone', centre: [0, 0, 0], rayon: 2 }), valeurs: { g: 24.79 } },
    ]);
    expect(r.milieu(ici(0, 0, 0), v0).g).toBe(24.79);
    expect(r.milieu(ici(5, 0, 0), v0).g).toBe(1.62);
    expect(r.milieu(ici(50, 0, 0), v0).g).toBe(3.71);
  });

  it('une loi éteinte ne compte pas', () => {
    const r = new Recueil([{ ...creerLoi('frottement', { type: 'univers' }), valeurs: { mu: 0.05 }, active: false }]);
    expect(r.milieu(ici(), v0).mu).toBe(MU_DEFAUT);
  });

  it('vent : a dans la direction du cap (90° = vers +x)', () => {
    const r = new Recueil([{ ...creerLoi('vent', { type: 'univers' }), valeurs: { a: 3, cap: 90, monte: 0 } }]);
    const a = r.milieu(ici(), v0).a;
    expect(a.x).toBeCloseTo(3, 9);
    expect(a.z).toBeCloseTo(0, 9);
  });

  it('attraction : a = k / r², vers la forme', () => {
    const r = new Recueil([{ ...creerLoi('attraction', { type: 'forme', forme: 'boule' }), valeurs: { k: 80 } }]);
    r.centreDeForme = (id) => (id === 'boule' ? ici(0, 2, 0) : null);
    const a = r.milieu(ici(4, 2, 0), v0).a;
    expect(a.x).toBeCloseTo(-80 / 16, 9);
    expect(a.y).toBeCloseTo(0, 9);
    // Forme disparue : plus rien.
    r.centreDeForme = () => null;
    expect(r.milieu(ici(4, 2, 0), v0).a.length()).toBe(0);
  });

  it('loi écrite : ressort a = −k x, lue sans exécuter de code', () => {
    const r = new Recueil([{ ...creerLoi('libre', { type: 'univers' }), formules: { ax: '-2 * x', ay: '0', az: '-2*z' } }]);
    const a = r.milieu(ici(1.5, 0, -1), v0).a;
    expect(a.x).toBeCloseTo(-3, 9);
    expect(a.z).toBeCloseTo(2, 9);
  });

  it('loi écrite : refuse le code et les variables inconnues', () => {
    expect(compilerLibre({ ax: 'import("x")', ay: '0', az: '0' }).ok).toBe(false);
    const r = compilerLibre({ ax: '0', ay: 'masse * 2', az: '0' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.composante).toBe('ay');
    // Une formule fausse n'ajoute rien (elle ne casse pas la scène).
    const rec = new Recueil([{ ...creerLoi('libre', { type: 'univers' }), formules: { ax: 'cos(', ay: '0', az: '0' } }]);
    expect(rec.milieu(ici(), v0).a.length()).toBe(0);
  });

  it('univers parallèle : seule la pesanteur de l’univers change, les bulles restent', () => {
    const r = new Recueil([{ ...creerLoi('pesanteur', { type: 'zone', centre: [0, 0, 0], rayon: 3 }), valeurs: { g: 24.79 } }]);
    expect(r.milieu(ici(10, 0, 0), v0, 0, { g: 1.62 }).g).toBe(1.62);
    expect(r.milieu(ici(0, 0, 0), v0, 0, { g: 1.62 }).g).toBe(24.79);
  });

  it('équations écrites comme au tableau', () => {
    expect(equationDe({ ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g: 1.62 } })).toBe('g = 1,62 m/s²');
    expect(equationDe({ ...creerLoi('attraction', { type: 'forme', forme: 'a' }), valeurs: { k: 60 } })).toBe('a = 60 / r²');
  });

  it('normalise ce qu’on lui donne (bornes, portées permises, mémoire)', () => {
    const l = normaliserLoi({ sorte: 'pesanteur', portee: { type: 'zone', centre: [0, 0, 0], rayon: 9999 }, valeurs: { g: 500 } })!;
    expect(l.valeurs.g).toBe(30);
    expect(l.portee.type === 'zone' && l.portee.rayon).toBe(60);
    expect(normaliserLoi({ sorte: 'attraction', portee: { type: 'univers' } })).toBeNull();
    expect(normaliserLoi({ sorte: 'magie', portee: { type: 'univers' } })).toBeNull();
    const memoire = new Map<string, string>();
    const st = { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => void memoire.set(k, v) };
    const lois: Loi[] = [creerLoi('vent', { type: 'univers' })];
    sauverLois(lois, st);
    expect(chargerLois(st)).toEqual(lois);
  });
});

describe('le Marcheur obéit aux lois du lieu', () => {
  const sur = (lois: Loi[]) => {
    const r = new Recueil(lois);
    const c = new Controleur(plat, ici());
    c.regles = (p, v) => r.milieu(p, v);
    return c;
  };

  it('sur la Lune, la même poussée des jambes l’envoie 6 fois plus haut : h = v₀² / 2g', () => {
    const c = sur([{ ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g: 1.62 } }]);
    c.avancer(1 / 60, rien);
    c.avancer(1 / 60, { ...rien, sauter: true });
    let max = 0;
    for (let t = 0; t < 6; t += 1 / 60) {
      c.avancer(1 / 60, rien);
      max = Math.max(max, c.position.y);
    }
    expect(max).toBeCloseTo((HAUTEUR_SAUT * G_TERRE) / 1.62, 1);
  });

  it('sur la glace (μ = 0,05), une pente de 10° le fait glisser', () => {
    const t = Math.tan(10 * Math.PI / 180);
    const pente: Monde = {
      sonder(o, d) {
        if (d.y > -0.99) return null;
        const y = o.x * t;
        if (y > o.y) return null;
        return { distance: o.y - y, point: ici(o.x, y, o.z), normale: ici(-Math.sin(10 * Math.PI / 180), Math.cos(10 * Math.PI / 180), 0) };
      },
    };
    const r = new Recueil([{ ...creerLoi('frottement', { type: 'univers' }), valeurs: { mu: 0.05 } }]);
    const c = new Controleur(pente, ici(0, 1, 0));
    c.regles = (p, v) => r.milieu(p, v);
    for (let i = 0; i < 60; i++) c.avancer(1 / 60, rien);
    expect(c.etat).toBe('glisse');
    expect(c.position.x).toBeLessThan(-0.1);
  });

  it('le vent le déporte quand il est en l’air', () => {
    const c = sur([{ ...creerLoi('vent', { type: 'univers' }), valeurs: { a: 5, cap: 90, monte: 0 } }]);
    c.avancer(1 / 60, rien);
    c.avancer(1 / 60, { ...rien, sauter: true });
    for (let i = 0; i < 20; i++) c.avancer(1 / 60, rien);
    expect(c.vitesse.x).toBeGreaterThan(0.5);
  });

  it('le narrateur annonce le changement de pesanteur, une fois', () => {
    const r = new Recueil([]);
    const c = new Controleur(plat, ici());
    c.regles = (p, v) => r.milieu(p, v);
    const n = new Narrateur();
    for (let i = 0; i < 30; i++) {
      c.avancer(1 / 60, rien);
      n.avancer(1 / 60, c);
    }
    r.remplacer([{ ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g: 1.62 } }]);
    c.avancer(1 / 60, rien);
    const note = n.avancer(1 / 60, c);
    expect(note?.id).toBe('loi');
    expect(note?.titre).toContain('1,62');
    expect(note?.texte).toContain('97 N'); // P = 60 × 1,62
    for (let i = 0; i < 300; i++) {
      c.avancer(1 / 60, rien);
      n.avancer(1 / 60, c);
    }
    expect(n.avancer(1 / 60, c)?.id ?? null).not.toBe('loi');
  });
});

describe('les billes', () => {
  const terre = new Recueil();
  const regles = (p: THREE.Vector3, v: THREE.Vector3) => terre.milieu(p, v);

  it('chute libre : l’énergie ½ v² + g h se conserve avant le choc', () => {
    const b = new Bille(ici(0, 10, 0), ici(2, 0, 0));
    const e0 = energieMassique(b, G_TERRE);
    for (let i = 0; i < 40; i++) avancerBille(b, 1 / 60, plat, regles);
    expect(b.rebonds).toBe(0);
    expect(energieMassique(b, G_TERRE)).toBeCloseTo(e0, 6);
  });

  it('rebond : la vitesse repart multipliée par e', () => {
    const b = new Bille(ici(0, 3, 0), v0.clone());
    const vImpact = Math.sqrt(2 * G_TERRE * (3 - RAYON_BILLE));
    let vMax = 0;
    let rebondi = false;
    for (let i = 0; i < 240 && !rebondi; i++) {
      avancerBille(b, 1 / 120, plat, regles);
      if (b.rebonds > 0) {
        rebondi = true;
        vMax = b.vitesse.y;
      }
    }
    expect(rebondi).toBe(true);
    expect(vMax).toBeCloseTo(RESTITUTION * vImpact, 0);
  });

  it('elle finit par se poser et rouler, puis s’arrête (frottement de roulement)', () => {
    const b = new Bille(ici(0, 1, 0), ici(3, 0, 0));
    for (let i = 0; i < 60 * 20; i++) avancerBille(b, 1 / 60, plat, regles);
    expect(b.position.y).toBeCloseTo(RAYON_BILLE, 2);
    expect(b.vitesse.length()).toBeLessThan(0.05);
  });

  it('sans pesanteur, elle file tout droit', () => {
    const vide = new Recueil([{ ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g: 0 } }]);
    const b = new Bille(ici(0, 5, 0), ici(1, 0, 0));
    for (let i = 0; i < 60; i++) avancerBille(b, 1 / 60, plat, (p, v) => vide.milieu(p, v));
    expect(b.position.y).toBeCloseTo(5, 9);
    expect(b.position.x).toBeCloseTo(1, 6);
  });
});
