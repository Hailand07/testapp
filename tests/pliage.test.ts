import { describe, expect, it } from 'vitest';
import { anneau, melanger, partage, pied, Pliage, plier, type P3 } from '../src/style/pliage';
import { accroupi, assis, baisser, FOULEE, garde, humain, marche, repos, salut, type Allure } from '../src/style/humain';
import { allure4, FOULEES, gazelle, lion, repos4, rugir } from '../src/style/quadrupede';
import { poisson, poseP } from '../src/style/poisson';
import { abeille, abeillePosee, abeilleVol, criquet, criquetMarche, criquetRepos, criquetSaut, FOULEE_C, SAUT } from '../src/style/insectes';

const GENS: Allure = { peau: 0, cheveux: 0, habit: 0, coiffure: 'courte', barbe: true, masse: 60 };
const TEMPS = [0, 0.7, 1.4, 2.1, 2.9, 4.3];
const CYCLES = [0, 0.13, 0.27, 0.41, 0.55, 0.69, 0.83, 0.97];
const ETRES: Record<string, Pliage[]> = {
  humain: [...TEMPS.flatMap((t) => [repos(t), accroupi(t), assis(t), garde(t), salut(t), baisser(t)]), ...CYCLES.flatMap((c) => [marche(c, 0), marche(c, 1)])].map((s) => humain(s, GENS)),
  lion: [...TEMPS.flatMap((t) => [repos4('lion', t), rugir(t)]), ...CYCLES.flatMap((c) => [allure4('lion', c, 0, 1), allure4('lion', c, 1, 1)])].map((q) => lion(q)),
  gazelle: [...TEMPS.map((t) => repos4('gazelle', t)), ...CYCLES.flatMap((c) => [allure4('gazelle', c, 0, 1), allure4('gazelle', c, 1, 1)])].map((q, i) => gazelle(q, i % 3 / 2)),
  criquet: [...TEMPS.flatMap((t) => [criquetRepos(t), criquetSaut(t)]), ...CYCLES.map((c) => criquetMarche(c, 1))].map((q) => criquet(q, 1)),
  abeille: [...TEMPS.flatMap((t) => [abeilleVol(t), abeillePosee(t, t, 0)]), ...CYCLES.map((c) => abeillePosee(c, 1, 1))].map((q) => abeille(q, 1)),
};
const ecart = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Combien de facettes se partagent chaque arête ? 1 : un bord libre. 3 : trois pans collés, un pliage impossible. */
function aretes(p: Pliage): { libres: number; impossibles: number } {
  const m = new Map<string, number>();
  for (const f of p.facettes) for (const [a, b] of [[f.a, f.b], [f.b, f.c], [f.c, f.a]]) { const k = a < b ? `${a},${b}` : `${b},${a}`; m.set(k, (m.get(k) ?? 0) + 1); }
  const n = [...m.values()];
  return { libres: n.filter((x) => x === 1).length, impossibles: n.filter((x) => x > 2).length };
}

describe('le pliage', () => {
  it('un cube a 12 plis : les diagonales de ses faces planes ne se voient pas', () => {
    const p = new Pliage();
    p.tendre([anneau([0, 0, 0], [0, 1, 0], 1, 1, 4), anneau([0, 1.4, 0], [0, 1, 0], 1, 1, 4)], 0);
    expect(p.plis()).toHaveLength(12);
    // Euler : sommets − arêtes + faces = 2.
    expect(p.points.length - p.plis().length + 6).toBe(2);
    // Chaque pli connaît les deux facettes qu'il sépare : c'est ce qui permet de reconnaître la silhouette.
    for (const [a, b, c, d] of p.plis()) expect(new Set([a, b, c, d]).size).toBe(4);
  });

  it('une articulation respecte la longueur des deux os, même pliée ou hors d’atteinte', () => {
    for (const but of [[0.2, 0.3, 0.1], [0, 0.7, 0], [3, 0, 0]] as P3[]) {
      const [g, b] = plier([0, 1, 0], but, 0.4, 0.45, [1, 0, 0]);
      expect(ecart(g, [0, 1, 0])).toBeCloseTo(0.4, 6);
      expect(ecart(g, b)).toBeCloseTo(0.45, 6);
    }
  });

  it('les appuis portent tout le poids, et sans faire basculer le corps', () => {
    const r = partage(0.1, [-0.5, 0.4]);
    expect(r[0] + r[1]).toBeCloseTo(1, 12);
    expect(r[0] * -0.5 + r[1] * 0.4).toBeCloseTo(0.1, 12);
  });
});

describe('les êtres', () => {
  for (const [nom, poses] of Object.entries(ETRES)) {
    it(`${nom} : une même feuille dans toutes ses poses`, () => {
      const ref = poses[0].facettes.map((f) => [f.a, f.b, f.c]).join(';');
      const os = poses[0].os.length;
      for (const p of poses) {
        expect(p.facettes.map((f) => [f.a, f.b, f.c]).join(';')).toBe(ref);
        expect(p.os).toHaveLength(os);
        expect(p.points.every((v) => v.every(Number.isFinite))).toBe(true);
        expect(Math.min(...p.points.map((v) => v[1]))).toBeGreaterThan(-0.05);
      }
      expect(poses[0].facettes.length).toBeLessThan(1700);
    });
  }

  it('poisson : une même feuille quand il ondule, et sa queue bat plus que sa tête', () => {
    const poses = [...CYCLES.map((c) => poisson(poseP(c, 1, c))), poisson({ ...poseP(0, 0, 0), pli: 1 })];
    const ref = poses[0].facettes.map((f) => [f.a, f.b, f.c]).join(';');
    for (const p of poses) {
      expect(p.facettes.map((f) => [f.a, f.b, f.c]).join(';')).toBe(ref);
      expect(p.points.every((v) => v.every(Number.isFinite))).toBe(true);
    }
    expect(aretes(poses[0]).impossibles).toBe(0);
    const bat = (i: number) => { const x = CYCLES.map((_, k) => poses[k].points[i]); return Math.max(...x.map((q) => ecart(q, x[0]))); };
    const [avant, arriere] = [1, -1].map((s) => poses[0].points.reduce((m, q, i, t) => (s * q[0] > s * t[m][0] ? i : m), 0));
    expect(bat(arriere)).toBeGreaterThan(4 * bat(avant));
  });

  it('la peau est cousue : aux articulations, aucun bord libre', () => {
    const attendus: Record<string, number> = {
      humain: 40 + 10 + 8 + 6 + 6, // les deux ourlets du pagne, le bord de la barbe, les yeux, les oreilles, les pouces
      gazelle: 8, // les yeux
    };
    for (const [nom, [p]] of Object.entries(ETRES)) {
      const { libres, impossibles } = aretes(p);
      expect(impossibles, nom).toBe(0);
      if (attendus[nom]) expect(libres, nom).toBe(attendus[nom]);
    }
  });

  it('un pied posé ne glisse pas : le corps avance au-dessus de lui', () => {
    for (const c of [0.05, 0.2, 0.5]) expect(pied(c, 0, 1.1, 0.6).x + c * 1.1).toBeCloseTo(pied(0.01, 0, 1.1, 0.6).x + 0.01 * 1.1, 9);
    // Humain, pied à plat : la cheville recule d'exactement ce dont le corps avance.
    expect(marche(0.15, 0).chevilles[0][0] - marche(0.28, 0).chevilles[0][0]).toBeCloseTo(0.13 * FOULEE.marche, 9);
    // Quadrupèdes et criquet : toute patte posée fait de même.
    for (let c = 0; c < 1; c += 0.02) {
      for (const v of [0, 1] as const) {
        const [a, b] = [allure4('lion', c, v, 0), allure4('lion', c + 0.01, v, 0)];
        a.pieds.forEach((q, g) => { if (a.charge[g] && b.charge[g]) expect(q[0] - b.pieds[g][0]).toBeCloseTo(0.01 * FOULEES.lion[v ? 'course' : 'marche'], 9); });
      }
      const [a, b] = [criquetMarche(c, 0), criquetMarche(c + 0.01, 0)];
      a.pattes.forEach((q, i) => { if (!q[1] && !b.pattes[i][1]) expect(q[0] - b.pattes[i][0]).toBeCloseTo(0.01 * FOULEE_C, 9); });
    }
  });

  it('les jambes sont assez longues pour leur foulée', () => {
    for (const v of [0, 1] as const) for (let c = 0; c < 1; c += 0.01) {
      const p = humain(marche(c, v), GENS);
      const s = marche(c, v);
      s.chevilles.forEach((q) => expect(Math.min(...p.os.flat().map((o) => ecart(o, q))), `${v ? 'course' : 'marche'} ${c.toFixed(2)}`).toBeLessThan(0.012));
    }
  });

  it('à l’arrêt sur ses appuis, au galop un temps de vol, et le criquet toujours sur un trépied', () => {
    const posees = (v: 0 | 1) => CYCLES.concat([0.04, 0.2, 0.34, 0.48, 0.62, 0.76, 0.9]).map((c) => allure4('lion', c, v, 0).charge.filter((x) => x > 0).length);
    expect(Math.min(...posees(0))).toBeGreaterThanOrEqual(2);
    expect(Math.min(...posees(1))).toBe(0);
    for (let c = 0; c < 1; c += 0.02) expect(criquetMarche(c, 0).pattes.filter((q) => q[1] === 0).length).toBeGreaterThanOrEqual(3);
  });

  it('le saut du criquet suit une parabole : l’accélération est la même tout le long du vol', () => {
    const y = (t: number) => criquetSaut(t).corps[1];
    const acc = [0.45, 0.55, 0.65].map((f) => { const t = f * SAUT.duree; const h = 0.05; return (y(t + h) - 2 * y(t) + y(t - h)) / h ** 2; });
    expect(acc[1]).toBeCloseTo(acc[0], 6);
    expect(acc[2]).toBeCloseTo(acc[0], 6);
    expect(acc[0]).toBeLessThan(0);
  });

  it('passer d’un mouvement à l’autre part bien de l’un et arrive bien à l’autre', () => {
    const [a, b] = [repos(1), marche(0.3, 1)];
    expect(melanger(a, b, 0)).toEqual(a);
    const m = melanger(a, b, 1);
    expect(m.bassin[1]).toBeCloseTo(b.bassin[1], 12);
    expect(m.mains[1][2]).toBeCloseTo(b.mains[1][2], 12);
  });
});
