import { describe, expect, it } from 'vitest';
import { IMMOBILE, Prise, type Commandes, type Lieu } from '../src/marcheur/prise';
import { Gestes, type Libre } from '../src/style/gestes';
import { pictos, NOMS_PICTOS } from '../src/style/pictos';
import type { P3 } from '../src/style/pliage';
import { humanite } from './humanite';

const m = humanite();
const plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null };
const lac: Lieu = { g: 9.81, sol: () => -4, eau: () => 0 };
const DT = 1 / 60;
const OS = ['ball_l', 'ball_r', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'pelvis'];
/** Un corps que l'on mène sans écran : à chaque instant, la place de ses articulations dans le monde. */
function acteur(nom: 'homme' | 'femme' | 'enfant' | 'marcheur', lieu = plat) {
  const c = m.corps[nom], p = new Prise(nom === 'marcheur' ? 'marcheur' : 'humain', c.haut / 1.73), g = new Gestes(m.mv, c, nom === 'femme');
  let t = 0;
  const instant = (o: Partial<Commandes> = {}, dort = false) => {
    p.avancer(DT, { ...IMMOBILE, ...o }, lieu); t += DT;
    g.avancer(DT, p, { dort, main: false, porte: false, haut: c.haut });
    c.prendre(g.pose(p, t, { lacet: p.cap, leve: 0 }, c.haut));
    const [k, s] = [Math.cos(p.cap), Math.sin(p.cap)];
    return Object.fromEntries(OS.map((n) => { const [x, y, z] = c.joint(n); return [n, [p.x + x * k + z * s, p.y + y, p.z - x * s + z * k] as P3]; }));
  };
  return { p, g, c, instant, durer: (s: number, o: Partial<Commandes> = {}, dort = false) => { let r = instant(o, dort); for (let i = 1; i < s / DT; i++) r = instant(o, dort); return r; } };
}

describe('les corps et leurs mouvements', () => {
  it('chaque mouvement est complet, et ceux qui se répètent se referment', () => {
    for (const [nom, k] of Object.entries(m.mv.clips)) {
      const c = m.corps.homme, lire = (f: number) => { c.prendre(m.mv.lire(nom, f, m.mv.pose())); return OS.map((o) => c.joint(o)); };
      const [a, b] = [lire(0), lire(0.999)];
      for (const q of a.flat()) expect(Number.isFinite(q)).toBe(true);
      if (k.boucle) a.forEach((q, i) => expect(Math.hypot(q[0] - b[i][0], q[1] - b[i][1], q[2] - b[i][2]), `${nom} ${OS[i]}`).toBeLessThan(0.12));
    }
  });
  it('le pied posé ne glisse pas, qu’il marche, coure ou recule', () => {
    for (const nom of ['homme', 'femme', 'enfant'] as const) for (const o of [{ avant: 1 }, { avant: 1, courir: true }, { avant: -1 }]) {
      const a = acteur(nom); a.durer(3, o);
      const suite = Array.from({ length: 150 }, () => a.instant(o));
      // À chaque instant de la marche, un des deux pieds porte : il ne bouge pas. En course, au moins un tiers du temps.
      const v = suite.slice(1).map((r, i) => Math.min(...['ball_l', 'ball_r'].map((q) => Math.hypot(r[q][0] - suite[i][q][0], r[q][2] - suite[i][q][2]) / DT))).sort((x, y) => x - y);
      const moitie = 'courir' in o ? v.slice(0, 50) : v;
      expect(moitie.reduce((x, y) => x + y, 0) / moitie.length, `${nom} ${JSON.stringify(o)}`).toBeLessThan(a.p.vitesse * 0.15);
    }
  });
  it('un corps a du poids : aucune partie ne part ni ne s’arrête d’un coup', () => {
    // Accélération de la tête et du bassin (m/s²), lissée sur trois images : une personne qui marche, s’arrête, se retourne ou s’assied reste loin d’un choc.
    const a = acteur('homme'); a.durer(1);
    const L: Record<string, P3>[] = [];
    const suivre = (s: number, o: Partial<Commandes> = {}) => { for (let i = 0; i < s / DT; i++) L.push(a.instant(o)); };
    suivre(0.2); suivre(1.5, { avant: 1 }); suivre(1); suivre(1.5, { avant: 1, lacet: Math.PI }); suivre(1); a.p.prendre('assis'); suivre(4); a.p.posture = 'debout'; suivre(4);
    for (const n of ['head', 'pelvis']) {
      let pire = 0;
      for (let i = 6; i < L.length - 6; i++) pire = Math.max(pire, Math.hypot(...[0, 1, 2].map((k) => (L[i + 6][n][k] - 2 * L[i][n][k] + L[i - 6][n][k]) / (6 * DT) ** 2)));
      expect(pire, n).toBeLessThan(13);
    }
  });
  it('sauter : il plie d’abord les genoux, s’étend en l’air, puis amortit', () => {
    const a = acteur('homme'); a.durer(1); const debout = a.instant().pelvis[1];
    let [creux, sommet, apres] = [9, 0, 9]; a.instant({ sauter: true });
    for (let i = 0; i < 100; i++) { const r = a.instant(), h = r.pelvis[1] - a.p.y; if (a.p.appel > 0) creux = Math.min(creux, h); else if (a.p.milieu === 'air') sommet = Math.max(sommet, r.pelvis[1]); else apres = Math.min(apres, h); }
    expect(creux).toBeLessThan(debout - 0.06); expect(sommet).toBeGreaterThan(debout + 0.3); expect(apres).toBeLessThan(debout - 0.05);
  });
  it('passer d’un geste à l’autre ne saute jamais', () => {
    const a = acteur('homme');
    a.durer(1);
    let avant = a.instant(), pire = 0;
    const suivre = (s: number, o: Partial<Commandes> = {}, dort = false) => { for (let i = 0; i < s / DT; i++) { const r = a.instant(o, dort); for (const n of ['head', 'pelvis']) pire = Math.max(pire, Math.hypot(...r[n].map((x, k) => x - avant[n][k])) / DT); avant = r; } };
    suivre(1, { avant: 1 }); suivre(1); suivre(1.5, { avant: 1, courir: true }); suivre(1);
    for (const x of ['assis', 'couche', 'accroupi'] as const) { a.p.prendre(x); suivre(6.5); a.p.posture = 'debout'; suivre(5); }
    a.g.assise = 'prie'; a.p.prendre('assis'); suivre(2); a.p.posture = 'debout'; suivre(2);
    for (const l of ['salue', 'danse', 'bras_croises'] as Libre[]) { a.g.faire(l); suivre(1.5); }
    suivre(6.5, {}, true); suivre(5);
    a.p.agir('frapper'); suivre(1); a.p.agir('ramasser'); suivre(2);
    // Une tête qui tombe ou qui court ne dépasse pas ces vitesses (m/s).
    expect(pire).toBeLessThan(9);
  });
  it('assis, couché, accroupi, endormi : la tête est à la hauteur que l’on attend', () => {
    const tete = (f: (a: ReturnType<typeof acteur>) => ReturnType<ReturnType<typeof acteur>['instant']>) => { const a = acteur('homme'); a.durer(0.5); return f(a).head[1]; };
    const poser = (x: 'assis' | 'couche' | 'accroupi') => tete((a) => { a.p.prendre(x); return a.durer(6.5); });
    expect(tete((a) => a.durer(1))).toBeGreaterThan(1.5);
    expect(poser('accroupi')).toBeLessThan(1.25); expect(poser('assis')).toBeLessThan(0.95); expect(poser('couche')).toBeLessThan(0.4);
    expect(tete((a) => a.durer(6.5, {}, true))).toBeLessThan(0.4);
    expect(tete((a) => { a.durer(6.5, {}, true); return a.durer(5); })).toBeGreaterThan(1.5);
  });
  it('à la surface, un nageur a la tête près de l’eau et le corps couché', () => {
    const a = acteur('homme', lac); a.p.y = -1.25; const r = a.durer(4, { avant: 1 });
    expect(a.p.milieu).toBe('eau'); expect(Math.abs(r.head[1])).toBeLessThan(0.35); expect(Math.abs(r.head[1] - r.foot_l[1])).toBeLessThan(0.7);
  });
  it('bouger met fin à un geste libre', () => { const a = acteur('homme'); a.g.faire('danse'); a.durer(0.5); expect(a.g.libre).toBe('danse'); a.durer(0.5, { avant: 1 }); expect(a.g.libre).toBeNull(); });
  it('chaque bouton a son dessin', () => { const d = pictos(m); for (const n of NOMS_PICTOS) { expect(d(n)).toMatch(/^<svg/); expect(d(n)).not.toContain('NaN'); } });
});
