import { describe, expect, it } from 'vitest';
import type { V3 } from '../src/univers/astres';
import { forcesDe } from '../src/univers/incarnation';
import { Univers } from '../src/univers/univers';
import { TAN, Vue } from '../src/univers/vue';

const somme = (f: Partial<Record<string, V3>>): V3 => Object.values(f).reduce<V3>((s, v) => [s[0] + v![0], s[1] + v![1], s[2] + v![2]], [0, 0, 0]);

describe('les forces du Marcheur que l’on mène', () => {
  const pente: V3 = [-0.3 / Math.hypot(0.3, 1), 0, 1 / Math.hypot(0.3, 1)];
  it('leur somme est exactement son accélération, au sol, dans l’eau, en vol et en chute', () => {
    for (const milieu of ['sol', 'eau', 'vol', 'air'] as const) {
      const a: V3 = [1.2, -0.7, milieu === 'air' ? -9.4 : 0.4];
      const s = somme(forcesDe(a, 9.81, milieu, pente, [0.1, 0.05, 0]));
      for (const i of [0, 1, 2]) expect(s[i], milieu).toBeCloseTo(a[i], 9);
    }
  });
  it('arrêté sur une pente, le sol le porte et le frottement le retient', () => {
    const f = forcesDe([0, 0, 0], 9.81, 'sol', pente, [0, 0, 0]);
    expect(Math.hypot(...f.N!)).toBeCloseTo(9.81 * pente[2], 6);
    expect(Math.hypot(...f.f!)).toBeCloseTo(9.81 * -pente[0], 6);
  });
  it('en vol immobile, son pouvoir égale son poids', () => {
    expect(forcesDe([0, 0, 0], 1.62, 'vol', [0, 0, 1], [0, 0, 0]).pouvoir).toEqual([0, 0, 1.62]);
  });
});

describe('entrer dans son corps et le quitter', () => {
  const u = new Univers(), vue = new Vue();
  vue.foyer = 'terre'; vue.D = 7; vue.lieu = { latitude: 0.4, longitude: 0.17 };
  for (let i = 0; i < 200; i++) vue.placer(1 / 60, u);
  vue.corps = { lieu: vue.lieu, y: vue.altitude, oeil: [-3, 1.9, 0.5], devant: [1, 0, 0], fov: 50, recul: 3, plonge: false };
  const oeil = (): V3 => { const c = u.systeme.position(u.systeme.de('terre')), n = u.verticale(vue.lieu), R = u.systeme.de('terre').rayon + vue.altitude; const p = vue.versImage([0, 1, 2].map((i) => c[i] + n[i] * R) as V3); return [0, 1, 2].map((i) => vue.camera[i] - p[i]) as V3; };
  it('l’œil glisse jusqu’au sien sans saut, puis revient au regard libre', () => {
    const libre = oeil();
    let avant = libre, saut = 0;
    const suivre = (n: number) => { for (let i = 0; i < n; i++) { vue.placer(1 / 60, u); const o = oeil(); saut = Math.max(saut, Math.hypot(o[0] - avant[0], o[1] - avant[1], o[2] - avant[2])); avant = o; } };
    vue.tenu = true; suivre(90);
    expect(vue.dedans).toBe(1);
    [-3, 1.9, 0.5].forEach((x, i) => expect(avant[i]).toBeCloseTo(x, 2));
    expect(vue.tan).toBeCloseTo(Math.tan((25 * Math.PI) / 180), 6);
    vue.tenu = false; suivre(90);
    expect(vue.dedans).toBe(0);
    libre.forEach((x, i) => expect(avant[i]).toBeCloseTo(x, 1));
    expect(vue.tan).toBe(TAN);
    expect(saut).toBeLessThan(0.4);
  });
});
