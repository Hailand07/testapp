import { describe, expect, it } from 'vitest';
import { Calcul, capacite, genererCharpente, genererPont, genererTour, MATERIAUX, modeDeRupture, section, taux, type Barre, type Treillis, type V3 } from '../src/batir/treillis';

const EA = 1e8;

/** Charge verticale P (N, vers le bas) répartie sur des nœuds. */
function charge(nn: number, noeuds: number[], P: number): Float64Array {
  const F = new Float64Array(nn * 3);
  for (const k of noeuds) F[k * 3 + 1] -= P / noeuds.length;
  return F;
}
const calculer = (t: Treillis, sans: number[] = []) =>
  new Calcul(t.noeuds.map((n) => n.p), t.barres, t.barres.map((_, i) => !sans.includes(i)), t.noeuds.map((n) => n.appui), EA);

describe('statique d’un treillis', () => {
  it('deux barres en chevron : N = −P / (2 sin α) dans chacune', () => {
    // Un triangle plan, maintenu hors de son plan par deux barres d'appui.
    const a = 30 * Math.PI / 180;
    const positions: V3[] = [[-1, 0, 0], [1, 0, 0], [0, Math.tan(a), 0], [0, Math.tan(a), 1]];
    const barres: Barre[] = [{ a: 0, b: 2, role: 'diagonale' }, { a: 1, b: 2, role: 'diagonale' }, { a: 3, b: 2, role: 'entretoise' }];
    const c = new Calcul(positions, barres, [true, true, true], [true, true, false, true], EA);
    expect(c.stable).toBe(true);
    const P = 1000;
    const r = c.resoudre(charge(4, [2], P));
    expect(r.N[0]).toBeCloseTo(-P / (2 * Math.sin(a)), 6);
    expect(r.N[1]).toBeCloseTo(-P / (2 * Math.sin(a)), 6);
    expect(r.N[2]).toBeCloseTo(0, 6);
    // Les appuis renvoient la charge : ΣR = P.
    expect(r.reactions[1] + r.reactions[4]).toBeCloseTo(P, 6);
  });

  it('pont Warren : stable, et la somme des réactions vaut la charge', () => {
    const t = genererPont({ portee: 8, hauteur: 1.5, largeur: 1.6, travees: 6 });
    const c = calculer(t);
    expect(c.stable).toBe(true);
    const P = 10000;
    const r = c.resoudre(charge(t.noeuds.length, t.pointCharge, P));
    let somme = 0;
    t.noeuds.forEach((n, k) => n.appui && (somme += r.reactions[k * 3 + 1]));
    expect(somme).toBeCloseTo(P, 3);
  });

  it('pont chargé au milieu : membrure haute comprimée, basse tendue, |N| ≈ M / h', () => {
    const d = { portee: 8, hauteur: 1.5, largeur: 1.6, travees: 6 };
    const t = genererPont(d);
    const r = calculer(t).resoudre(charge(t.noeuds.length, t.pointCharge, 10000));
    let hautMin = 0;
    let basMax = 0;
    t.barres.forEach((b, i) => {
      if (b.role !== 'membrure') return;
      const y = t.noeuds[b.a].p[1];
      if (y > 0) hautMin = Math.min(hautMin, r.N[i]);
      else basMax = Math.max(basMax, r.N[i]);
    });
    expect(hautMin).toBeLessThan(0);
    expect(basMax).toBeGreaterThan(0);
    // Moment au milieu M = P L / 4, partagé entre deux poutres : N ≈ M / (2 h) dans la membrure la plus chargée.
    const attendu = (10000 * d.portee) / 4 / (2 * d.hauteur);
    expect(-hautMin).toBeGreaterThan(attendu * 0.85);
    expect(-hautMin).toBeLessThan(attendu * 1.15);
  });

  it('sans une diagonale, l’autre poutre reprend l’effort ; sans la même diagonale des deux côtés, c’est un mécanisme', () => {
    const t = genererPont({ portee: 8, hauteur: 1.5, largeur: 1.6, travees: 6 });
    const diag = t.barres.map((b, i) => (b.role === 'diagonale' ? i : -1)).filter((i) => i >= 0);
    const moitie = diag.length / 2;
    const seule = calculer(t, [diag[2]]);
    expect(seule.stable).toBe(true);
    // L'effort de la diagonale manquante passe par les autres barres : la jumelle, de l'autre côté, travaille plus.
    const F = charge(t.noeuds.length, t.pointCharge, 10000);
    expect(Math.abs(seule.resoudre(F).N[diag[2 + moitie]])).toBeGreaterThan(Math.abs(calculer(t).resoudre(F).N[diag[2 + moitie]]) * 1.3);
    expect(calculer(t, [diag[2], diag[2 + moitie]]).stable).toBe(false);
  });

  it('tour et charpente : stables, réactions = charge', () => {
    for (const t of [genererTour({ hauteur: 8, base: 3, etages: 6 }), genererCharpente({ portee: 6, pente: 30, longueur: 6, fermes: 4, travees: 4 })]) {
      const c = calculer(t);
      expect(c.stable).toBe(true);
      const r = c.resoudre(charge(t.noeuds.length, t.pointCharge, 5000));
      let somme = 0;
      t.noeuds.forEach((n, k) => n.appui && (somme += r.reactions[k * 3 + 1]));
      expect(somme).toBeCloseTo(5000, 3);
    }
  });

  it('les planchers sont des rectangles de nœuds existants', () => {
    const t = genererPont({ portee: 8, hauteur: 1.5, largeur: 1.6, travees: 6 });
    expect(t.planchers.length).toBe(6);
    for (const q of t.planchers) for (const k of q) expect(t.noeuds[k]).toBeDefined();
  });
});

describe('résistance des barres', () => {
  it('Euler : F_cr = π² E I / L²', () => {
    const m = MATERIAUX.balsa;
    const c = 0.01;
    const cap = capacite(m, c, 1.3);
    expect(cap.euler).toBeCloseTo((Math.PI ** 2 * m.E * section(c).I) / 1.3 ** 2, 9);
    expect(cap.limite).toBe('flambement'); // une baguette de balsa flambe bien avant de s'écraser
    expect(cap.traction).toBeCloseTo(m.ft * 1e-4, 9);
  });

  it('une barre courte et épaisse s’écrase au lieu de flamber', () => {
    expect(capacite(MATERIAUX.acier, 0.2, 0.5).limite).toBe('ecrasement');
  });

  it('taux de travail et mode de rupture', () => {
    const cap = capacite(MATERIAUX.bois, 0.08, 1.6);
    expect(taux(cap.traction, cap)).toBeCloseTo(1, 9);
    expect(taux(-cap.compression / 2, cap)).toBeCloseTo(0.5, 9);
    expect(modeDeRupture(10, cap)).toBe('traction');
    expect(modeDeRupture(-10, cap)).toBe(cap.limite);
  });

  it('un pont de balsa ne porte pas le Marcheur ; le même en bois, si', () => {
    const t = genererPont({ portee: 8, hauteur: 1.5, largeur: 1.6, travees: 6 });
    const P = 60 * 9.81;
    const verdict = (m: typeof MATERIAUX.bois, c: number) => {
      const calc = new Calcul(t.noeuds.map((n) => n.p), t.barres, t.barres.map(() => true), t.noeuds.map((n) => n.appui), m.E * section(c).A);
      const r = calc.resoudre(charge(t.noeuds.length, t.pointCharge, P));
      return Math.max(...t.barres.map((_, i) => taux(r.N[i], capacite(m, c, calc.longueur(i)))));
    };
    expect(verdict(MATERIAUX.balsa, 0.01)).toBeGreaterThan(1);
    expect(verdict(MATERIAUX.bois, 0.08)).toBeLessThan(0.2);
  });
});
