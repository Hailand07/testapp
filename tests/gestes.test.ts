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
    g.avancer(DT, p, { dort, main: false, porte: null, haut: c.haut });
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
  it('il se tient droit, épaules basses et symétriques, sur tous les corps', () => {
    for (const c of Object.values(m.corps)) {
      const n = 40, S: Record<string, P3> = {};
      for (let i = 0; i < n; i++) { c.prendre(m.mv.lire('repos', i / n, m.mv.pose())); for (const o of ['head', 'thigh_l', 'thigh_r', 'neck_01', 'upperarm_l', 'upperarm_r', 'hand_l', 'hand_r', 'foot_l', 'foot_r']) { const q = c.joint(o), s = (S[o] ??= [0, 0, 0]); q.forEach((v, k) => { s[k] += v / n / c.haut; }); } }
      // x : devant ; y : haut ; z : côté. En parts de sa taille. L'aplomb se prend aux hanches : l'os du bassin commence au sacrum, derrière.
      const hanche = S.thigh_l.map((v, k) => (v + S.thigh_r[k]) / 2);
      expect(Math.abs(S.head[0] - hanche[0]), `${c.nom} : tête au-dessus des hanches`).toBeLessThan(0.045);
      // Chacun a son cou : ce qui compte, c'est qu'il ne penche pas plus que son propre corps bien droit.
      expect(Math.abs(S.head[0] - hanche[0] - (c.repos('head')[2] - c.repos('thigh_l')[2]) / c.haut), `${c.nom} : voûté`).toBeLessThan(0.012);
      expect(Math.abs(S.head[2] - hanche[2]), `${c.nom} : penché de côté`).toBeLessThan(0.012);
      for (const [a, b] of [['upperarm_l', 'upperarm_r'], ['hand_l', 'hand_r']]) expect(Math.abs(S[a][1] - S[b][1]), `${c.nom} : ${a}`).toBeLessThan(0.012);
      for (const o of ['upperarm_l', 'upperarm_r']) {
        expect(S.neck_01[1] - S[o][1], `${c.nom} : épaule basse`).toBeGreaterThan(0.015);
        expect(S[o][0] - S.neck_01[0], `${c.nom} : épaule pas ramenée en avant`).toBeLessThan(0.03);
      }
    }
  });
  it('à la course, il court vraiment : plus de 6 m/s en une seconde, et ne boite pas', () => {
    const a = acteur('homme'); for (let i = 0; i < 1 / DT; i++) a.instant({ avant: 1, courir: true });
    expect(a.p.vitesse).toBeGreaterThan(6);
    for (const n of ['marche', 'marche_f', 'petite_course', 'course']) {
      const c = m.corps.homme, pied = (o: string, f: number) => { c.prendre(m.mv.lire(n, f, m.mv.pose())); return c.joint(o); };
      for (let i = 0; i < 8; i++) { const [g, d] = [pied('foot_l', i / 8), pied('foot_r', i / 8 + 0.5)]; expect(Math.hypot(g[0] - d[0], g[1] - d[1], g[2] + d[2]), `${n} ${i}`).toBeLessThan(0.05); }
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
      // Faire demi-tour d'un pas décidé est le plus vif : il pousse fort sur sa jambe, et le reste demeure bien en dessous.
      expect(pire, n).toBeLessThan(18.5);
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
  it('à plat ventre, tout son corps est près du sol, au repos comme en rampant ; il y descend sans à-coup', () => {
    for (const nom of ['homme', 'femme', 'enfant'] as const) {
      const a = acteur(nom), h = a.c.haut / 1.73; a.durer(1); a.p.prendre('ventre');
      let avant = a.instant(), pire = 0;
      for (let i = 0; i < 185; i++) { const r = a.instant(); pire = Math.max(pire, Math.hypot(...[0, 1, 2].map((k) => r.head[k] - avant.head[k]) as P3) / DT); avant = r; }
      expect(pire, nom).toBeLessThan(5);
      expect(a.g.plat).toBeGreaterThan(0.95); expect(avant.pelvis[1]).toBeLessThan(0.35 * h); expect(avant.head[1]).toBeLessThan(0.6 * h);
      const x = a.p.x, r = a.durer(3, { avant: 1 });
      expect(a.p.x - x).toBeGreaterThan(0.9); expect(r.pelvis[1]).toBeLessThan(0.4 * h); expect(r.head[1]).toBeLessThan(0.65 * h);
    }
  });
  it('à la surface, un nageur a la tête près de l’eau et le corps couché', () => {
    const a = acteur('homme', lac); a.p.y = -1.25; const r = a.durer(4, { avant: 1 });
    expect(a.p.milieu).toBe('eau'); expect(Math.abs(r.head[1])).toBeLessThan(0.35); expect(Math.abs(r.head[1] - r.foot_l[1])).toBeLessThan(0.7);
  });
  it('bouger met fin à un geste libre', () => { const a = acteur('homme'); a.g.faire('danse'); a.durer(0.5); expect(a.g.libre).toBe('danse'); a.durer(0.5, { avant: 1 }); expect(a.g.libre).toBeNull(); });
  it('chaque bouton a son dessin', () => { const d = pictos(m); for (const n of NOMS_PICTOS) { expect(d(n)).toMatch(/^<svg/); expect(d(n)).not.toContain('NaN'); } });
  it('les yeux arrivent les premiers, la tête suit, puis ils reviennent au milieu', () => {
    const c = m.corps.femme, p = new Prise('humain', 1), g = new Gestes(m.mv, c, true); let debut = 0;
    for (let i = 0; i < 180; i++) {
      g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut }); g.pose(p, i * DT, { lacet: i > 60 ? 0.8 : 0, leve: 0 }, c.haut);
      if (i === 65) debut = g.oeil[0];
    }
    expect(debut).toBeGreaterThan(0.25); expect(Math.abs(g.oeil[0])).toBeLessThan(0.15);
  });
});

describe('au repos', () => {
  const tete = (s: number) => { const a = acteur('homme'); a.durer(1); const L: P3[] = []; for (let i = 0; i < s / DT; i++) L.push(a.instant().head); return L; };
  const allure = (A: P3, B: P3) => Math.hypot(...A.map((v, k) => v - B[k])) / DT;
  it('il se tient tranquille : la tête bouge à peine, et ne se hâte jamais', () => {
    const L = tete(90), v = L.slice(1).map((q, i) => allure(q, L[i])).sort((x, y) => x - y);
    expect(v[Math.floor(v.length / 2)]).toBeLessThan(0.02);
    expect(v.at(-1)!).toBeLessThan(0.16);
    // Il n'est pas figé pour autant.
    expect(v[Math.floor(v.length * 0.1)]).toBeGreaterThan(0.0005);
    expect(Math.max(...L.map((q) => q[2])) - Math.min(...L.map((q) => q[2]))).toBeGreaterThan(0.04);
  });
  it('en changeant d’appui, ses pieds restent où ils sont', () => {
    const a = acteur('homme'); a.durer(1);
    const p = a.instant(); let e = 0;
    for (let i = 0; i < 80 / DT; i++) { const q = a.instant(); for (const o of ['foot_l', 'foot_r']) e = Math.max(e, Math.hypot(q[o][0] - p[o][0], q[o][1] - p[o][1], q[o][2] - p[o][2])); }
    expect(e).toBeLessThan(0.035);
  });
  it('essoufflé, il respire plus vite et plus fort', () => {
    const souffles = (s: number) => { const a = acteur('homme'); a.durer(1); a.p.souffle = s; let n = 0, avant = 0, dy = 0; for (let i = 0; i < 6 / DT; i++) { a.p.souffle = s; a.instant(); const y = a.c.joint('spine_03')[0], d = y - avant; if (i > 1 && d > 0 !== dy > 0) n++; avant = y; dy = d; } return n; };
    expect(souffles(0.05)).toBeGreaterThan(souffles(1) * 1.8);
  });
});
describe('ce que font les mains', () => {
  it('l’arme à feu épaulée, l’autre main est dessous, pour tous les corps', () => {
    for (const nom of ['homme', 'femme', 'enfant', 'marcheur'] as const) for (const pointe of [0, 0.35, -0.4]) for (const [longue, appui] of [[true, 0.4], [true, 0.28], [false, 0]] as const) {
      const c = m.corps[nom], p = new Prise('humain', c.haut / 1.73), g = new Gestes(m.mv, c), k = nom === 'enfant' ? 0.75 : 1;
      p.viser('feu'); g.pointe = pointe; g.longue = longue; g.appui = appui * k;
      for (let i = 0; i < 60; i++) { p.avancer(DT, IMMOBILE, plat); g.avancer(DT, p, { dort: false, main: false, porte: 'droite', haut: c.haut }); c.prendre(g.pose(p, i * DT, { lacet: 0, leve: pointe }, c.haut)); }
      const D = c.pres('hand_r', [-0.085, -0.045, 0.01]), G = c.pres('hand_l', [0.085, -0.045, 0.01]), a = longue ? appui * k : 0.035, u = longue ? 0.012 : -0.035;
      const but = [D[0] + Math.cos(pointe) * a - Math.sin(pointe) * u, D[1] + Math.sin(pointe) * a + Math.cos(pointe) * u, D[2] - (longue ? 0 : 0.04)];
      expect(Math.hypot(G[0] - but[0], G[1] - but[1], G[2] - but[2]), `${nom} ${pointe} ${appui}`).toBeLessThan(0.05); expect(D[0]).toBeGreaterThan(longue ? 0 : 0.3 * k);
    }
  });
  it('à pleine corde, la flèche est dans l’axe de la visée, pour tous les corps', () => {
    for (const nom of ['homme', 'femme', 'enfant', 'marcheur'] as const) for (const pointe of [0, 0.35]) {
      const c = m.corps[nom], p = new Prise('humain', c.haut / 1.73), g = new Gestes(m.mv, c);
      p.viser('tirer'); g.pointe = pointe;
      for (let i = 0; i < 150; i++) { p.avancer(DT, IMMOBILE, plat); g.avancer(DT, p, { dort: false, main: false, porte: 'gauche', haut: c.haut }); c.prendre(g.pose(p, i * DT, { lacet: 0, leve: 0 }, c.haut)); }
      const [D, G] = [c.pres('hand_r', [-0.085, -0.045, 0.01]), c.pres('hand_l', [0.085, -0.045, 0.01])], d = G.map((v, k) => v - D[k]);
      expect(Math.abs(Math.atan2(d[2], d[0])), `${nom} : de côté`).toBeLessThan(0.08);
      expect(Math.abs(Math.atan2(d[1], Math.hypot(d[0], d[2])) - pointe), `${nom} : en hauteur`).toBeLessThan(0.1);
      expect(Math.hypot(...d) / c.haut).toBeGreaterThan(0.35);
    }
  });
});
