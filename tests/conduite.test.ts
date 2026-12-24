import { describe, expect, it } from 'vitest';
import { CONDUITE, IMMOBILE, Prise, type Commandes, type Lieu } from '../src/marcheur/prise';
import { Gestes } from '../src/style/gestes';
import type { P3 } from '../src/style/pliage';
import { humanite } from './humanite';

const m = humanite(), { clips } = m.mv;
const plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null };
const DT = 1 / 60, OS = ['ball_l', 'ball_r', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'pelvis'];
/** Un corps mené par la nouvelle conduite : à chaque instant, la place de ses articulations dans le monde. */
function acteur(nom: 'homme' | 'femme' | 'enfant' | 'marcheur' = 'homme') {
  const c = m.corps[nom], p = new Prise(nom === 'marcheur' ? 'marcheur' : 'humain', c.haut / 1.73), g = new Gestes(m.mv, c, nom === 'femme'); let t = 0;
  p.neuf = true; p.courbes = { quart: clips.quart_g.courbe!, demi: clips.demi_g.courbe!, freine: clips.freine_g.courbe!, freineDuree: clips.freine_g.duree };
  const instant = (o: Partial<Commandes> = {}) => {
    p.avancer(DT, { ...IMMOBILE, ...o }, plat); t += DT; g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut });
    c.prendre(g.pose(p, t, { lacet: p.cap, leve: 0 }, c.haut));
    const [k, s] = [Math.cos(p.cap), Math.sin(p.cap)];
    return { sol: [p.x, p.y, p.z] as P3, ...Object.fromEntries(OS.map((n) => { const [x, y, z] = c.joint(n); return [n, [p.x + x * k + z * s, p.y + y, p.z - x * s + z * k] as P3]; })) } as Record<string, P3>;
  };
  return { p, c, instant, durer: (s: number, o: Partial<Commandes> = {}) => Array.from({ length: Math.round(s / DT) }, () => instant(o)) };
}

describe('la nouvelle conduite', () => {
  it('l’allure suit la poussée : pas lent, pas vif, et jamais la course sans la demander', () => {
    for (const [n, v] of [[0.3, 0.3], [0.6, 0.6], [1, 1]]) { const a = acteur(); a.durer(3, { avant: n }); expect(a.p.vitesse).toBeCloseTo(CONDUITE.marche * v * Math.sqrt(a.p.taille), 1); }
    const a = acteur(); a.durer(0.6, { avant: 1, courir: true }); expect(a.p.vitesse).toBeLessThan(4); a.durer(2, { avant: 1, courir: true }); expect(a.p.vitesse).toBeGreaterThan(5.8);
  });
  it('tirer le manche vers soi : il se retourne et vient, il ne recule pas', () => {
    const a = acteur(); a.durer(0.3); a.instant({ avant: -1 }); expect(a.p.pivot?.demi).toBe(true);
    a.durer(2, { avant: -1 }); expect(Math.cos(a.p.cap)).toBeLessThan(-0.99); expect(a.p.allure).toBeGreaterThan(1.5); expect(a.p.x).toBeLessThan(-0.5);
    // Par ses yeux, au contraire, il recule sans se retourner.
    const b = acteur(); b.durer(1, { avant: -1, face: true }); expect(Math.abs(b.p.cap)).toBeLessThan(0.05); expect(b.p.allure).toBeLessThan(-0.5);
  });
  it('un quart de tour de chaque côté finit où l’on voulait', () => {
    for (const s of [1, -1]) { const a = acteur(); a.durer(0.3); a.durer(2, { droite: s }); expect(Math.sin(a.p.cap)).toBeCloseTo(-s, 1); }
  });
  it('lancé, il freine en moins de deux secondes et de quatre mètres', () => {
    const a = acteur(); a.durer(3, { avant: 1, courir: true }); const x = a.p.x; a.durer(0.7); expect(a.p.arret).not.toBeNull(); a.durer(1.5); expect(a.p.vitesse).toBeLessThan(0.05); expect(a.p.x - x).toBeLessThan(4);
  });
  it('le pied posé ne glisse pas, au pas lent, au pas vif, en course et baissé', () => {
    for (const nom of ['homme', 'femme', 'enfant'] as const) for (const o of [{ avant: 0.5 }, { avant: 1 }, { avant: 1, courir: true }, { avant: 1, bas: true }]) {
      const a = acteur(nom); if ('bas' in o) a.p.prendre('accroupi'); a.durer(3, o); const L = a.durer(2.5, o);
      const v = L.slice(1).map((r, i) => Math.min(...['ball_l', 'ball_r'].map((q) => Math.hypot(r[q][0] - L[i][q][0], r[q][2] - L[i][q][2]) / DT))).sort((x, y) => x - y), u = 'courir' in o ? v.slice(0, 50) : v;
      expect(u.reduce((x, y) => x + y, 0) / u.length, `${nom} ${JSON.stringify(o)}`).toBeLessThan(Math.max(0.12, a.p.vitesse * 0.17));
    }
  });
  // Quitter le sol est un vrai choc pour tout le corps : on regarde les gestes, pas l'envol.
  it('rien ne saute d’une image à l’autre : départ, arrêt, demi-tour, virage, saut lancé, se baisser', () => {
    for (const nom of ['homme', 'enfant', 'marcheur'] as const) {
      const a = acteur(nom), L = [...a.durer(0.5), ...a.durer(1.5, { avant: 1 }), ...a.durer(2, { avant: 1, courir: true }), ...a.durer(0.1, { avant: 1, courir: true, sauter: true }), ...a.durer(1.5, { avant: 1, courir: true }), ...a.durer(2.2), ...a.durer(1.5, { avant: -1 }), ...a.durer(0.4), ...a.durer(1.2, { droite: 1 }), ...a.durer(0.6)];
      a.p.prendre('accroupi'); L.push(...a.durer(1.5), ...a.durer(1, { avant: 1 }));
      let pire = 0, ou = ''; L.slice(2).forEach((r, i) => { for (const o of OS) { const d = Math.hypot(...[0, 1, 2].map((k) => r[o][k] - 2 * L[i + 1][o][k] + L[i][o][k] - (k === 1 ? r.sol[1] - 2 * L[i + 1].sol[1] + L[i].sol[1] : 0))); if (d > pire) { pire = d; ou = `${nom} ${o} à ${(i * DT).toFixed(2)} s`; } } });
      expect(pire, ou).toBeLessThan(0.09);
    }
  });
  it('en sautant dans sa course, le corps reste au-dessus de sa place', () => {
    const a = acteur(); a.durer(2.5, { avant: 1, courir: true });
    for (let i = 0; i < 80; i++) { const r = a.instant({ avant: 1, courir: true, sauter: i < 5 }); expect(Math.hypot(r.pelvis[0] - a.p.x, r.pelvis[2] - a.p.z)).toBeLessThan(0.35); }
  });
});
