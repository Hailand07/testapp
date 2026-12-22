import { beforeAll, describe, expect, it } from 'vitest';
import { DEG } from '../src/univers/astres';
import { Facettes, IMMOBILE, JAMBE, Marche, allureMarche, enPente, milieuDe, PROFOND, TAILLE_CORPS, vitesseCourant, type Milieu, type Ordre } from '../src/univers/marche';
import { R0, Relief } from '../src/univers/relief';
import { Univers } from '../src/univers/univers';
import { lire } from './images';

const G = 9.81;
const NORD: Ordre = { est: 0, nord: 1, courir: false, sauter: false };
/** Un sol plan qui monte vers le nord, sec, sans vent. Hauteur 0 à l'équateur. */
const milieu = (tan = 0, plus: Partial<Milieu> = {}): Milieu => ({
  g: G, R: R0, mu: 0.7, muGlace: 0.12, v0: 3, vent: [0, 0], troncs: () => [],
  sol: (l) => ({ h: l.latitude * R0 * tan, est: 0, nord: tan }),
  eau: () => ({ niveau: -1e6, gelee: false, courant: [0, 0] }), ...plus,
});
const ici = () => new Marche({ latitude: 0, longitude: 0 });
const vivre = (m: Marche, s: number, o: Ordre, w: Milieu, voir?: () => void) => { for (let i = 0; i < Math.round(s * 60); i++) { m.avancer(1 / 60, o, w); voir?.(); } };
const nord = (m: Marche) => m.lieu.latitude * R0;
const norme = (v: number[]) => Math.hypot(...v);

describe('le Marcheur marche', () => {
  it('sur le plat : son allure vient de la pesanteur, environ 4,6 km/h sur Terre, plus lente sur la Lune', () => {
    const m = ici();
    vivre(m, 2, NORD, milieu());
    expect(m.v[1]).toBeCloseTo(0.5 * Math.sqrt(G * JAMBE), 1);
    expect(m.etat).toBe('marche');
    expect(allureMarche(1.62) / allureMarche(G)).toBeCloseTo(Math.sqrt(1.62 / G), 6);
    vivre(m, 2, { ...NORD, courir: true }, milieu());
    expect(m.v[1]).toBeCloseTo(4.2, 1);
    expect(m.etat).toBe('course');
    vivre(m, 2, IMMOBILE, milieu());
    expect(norme(m.v)).toBeLessThan(0.05);
    expect(m.etat).toBe('debout');
  });

  it('en montée il ralentit, comme les randonneurs', () => {
    expect(enPente(0)).toBeCloseTo(1, 9);
    expect(enPente(0.3)).toBeLessThan(0.4);
    const m = ici();
    vivre(m, 3, NORD, milieu(0.3));
    expect(m.v[1]).toBeCloseTo(allureMarche(G) * enPente(0.3), 1);
    expect(m.y).toBeCloseTo(nord(m) * 0.3, 6);
  });

  it('il tient tant que tan θ ≤ μ ; au-delà il glisse, avec a = g (sin θ − μ cos θ)', () => {
    const tenu = ici();
    vivre(tenu, 5, IMMOBILE, milieu(0.68));
    expect(Math.abs(nord(tenu))).toBeLessThan(0.02);
    const m = ici();
    const t = Math.atan(1);
    vivre(m, 1, IMMOBILE, milieu(1));
    expect(norme(m.a)).toBeCloseTo(G * (Math.sin(t) - 0.7 * Math.cos(t)), 0);
    expect(nord(m)).toBeLessThan(-0.5);
    vivre(m, 1, IMMOBILE, milieu(1));
    expect(m.etat).toBe('glisse');
  });

  it('il ne monte pas ce qui est trop raide, et la glace ne retient presque rien', () => {
    const m = ici();
    vivre(m, 3, NORD, milieu(1.1));
    expect(nord(m)).toBeLessThan(0.3);
    const lac = milieu(0, { sol: () => ({ h: -30, est: 0, nord: 0 }), eau: () => ({ niveau: 0, gelee: true, courant: [0, 0] }) });
    const g = ici();
    g.avancer(1 / 60, IMMOBILE, lac);
    expect(g.y).toBe(0);
    g.v = [0, 3, 0];
    vivre(g, 1, IMMOBILE, lac);
    expect(g.v[1]).toBeCloseTo(3 - 0.12 * G, 0);
    expect(g.v[1]).toBeGreaterThan(1.5);
  });

  it('il saute à v0² / 2g : 46 cm sur Terre, 2,8 m sur la Lune', () => {
    for (const g of [G, 1.62]) {
      const m = ici();
      const w = milieu(0, { g });
      m.avancer(1 / 60, { ...IMMOBILE, sauter: true }, w);
      expect(m.auSol).toBe(false);
      let haut = 0;
      vivre(m, 5, IMMOBILE, w, () => { haut = Math.max(haut, m.y); });
      expect(haut / (9 / 2 / g)).toBeGreaterThan(0.96);
      expect(haut / (9 / 2 / g)).toBeLessThan(1.01);
      expect(m.auSol).toBe(true);
      expect(m.y).toBeCloseTo(0, 6);
    }
  });

  it('au bord d’une falaise il tombe en chute libre et arrive à √(2 g h)', () => {
    const m = ici();
    const w = milieu(0, { sol: (l) => ({ h: l.latitude * R0 > 2 ? -20 : 0, est: 0, nord: 0 }) });
    vivre(m, 6, NORD, w);
    expect(m.chute.hauteur).toBeCloseTo(20, 0);
    expect(m.chute.vitesse / Math.sqrt(2 * G * 20)).toBeGreaterThan(0.93);
    expect(m.chute.vitesse / Math.sqrt(2 * G * 20)).toBeLessThanOrEqual(1.001);
    expect(m.y).toBeCloseTo(-20, 6);
  });

  it('les flèches disent vrai : la somme de ses forces est son accélération, sur le sol comme en l’air', () => {
    const m = ici();
    for (const [w, o] of [[milieu(0.3), NORD], [milieu(1.2), IMMOBILE], [milieu(0, { vent: [30, 0] }), { ...NORD, sauter: true }], [milieu(0, { eau: () => ({ niveau: 0.6, gelee: false, courant: [1, 0] }) }), NORD]] as [Milieu, Ordre][]) {
      for (let i = 0; i < 40; i++) {
        const avant = [...m.v];
        const sol = m.auSol;
        m.avancer(1 / 120, o, w);
        const s = [0, 1, 2].map((k) => Object.values(m.parts).reduce((t, p) => t + p[k], 0));
        for (let k = 0; k < 3; k++) expect(s[k]).toBeCloseTo(m.a[k], 6);
        // En vol, cette somme change vraiment sa vitesse d'autant.
        if (!sol && !m.auSol) for (let k = 0; k < 3; k++) expect((m.v[k] - avant[k]) * 120).toBeCloseTo(m.a[k], 3);
      }
    }
  });

  it('il passe l’eau peu profonde, plus lentement, et s’arrête devant l’eau profonde', () => {
    const w = milieu(-0.1, { eau: () => ({ niveau: 0, gelee: false, courant: [0, 0] }) });
    const m = ici();
    let arret = false;
    vivre(m, 60, NORD, w, () => { arret ||= m.devantEau; });
    expect(arret).toBe(true);
    expect(m.trempe).toBeGreaterThan(PROFOND - 0.2);
    expect(m.trempe).toBeLessThan(PROFOND + 0.1);
    expect(m.auSol).toBe(true);
  });

  it('si l’eau monte, il flotte, tête dehors ; une rivière l’emporte alors à la vitesse du courant', () => {
    const m = ici();
    m.avancer(1 / 60, IMMOBILE, milieu());
    vivre(m, 25, IMMOBILE, milieu(0, { eau: () => ({ niveau: 8, gelee: false, courant: [vitesseCourant(1000), 0] }) }));
    expect(m.etat).toBe('nage');
    expect(m.y + TAILLE_CORPS).toBeGreaterThan(8);
    expect(m.y + TAILLE_CORPS).toBeLessThan(8.3);
    expect(m.v[0]).toBeCloseTo(vitesseCourant(1000), 1);
  });

  it('un cyclone l’emporte, une brise non ; un tronc l’arrête', () => {
    const pousse = (v: number) => { const m = ici(); vivre(m, 3, IMMOBILE, milieu(0, { vent: [v, 0] })); return m.lieu.longitude * R0; };
    expect(pousse(12)).toBeLessThan(0.02);
    expect(pousse(70)).toBeGreaterThan(1);
    const m = ici();
    vivre(m, 5, NORD, milieu(0, { troncs: (l) => [{ e: 0 - l.longitude * R0, n: 3 - l.latitude * R0, r: 0.2 }] }));
    expect(nord(m)).toBeGreaterThan(2.4);
    expect(nord(m)).toBeLessThan(2.7);
  });

  it('sans frottement il ne part pas ; à cinq fois la pesanteur non plus', () => {
    for (const w of [milieu(0, { mu: 0 }), milieu(0, { g: 5 * G })]) {
      const m = ici();
      vivre(m, 3, NORD, w);
      expect(Math.abs(nord(m))).toBeLessThan(0.01);
    }
  });

  it('il franchit la ligne de changement de date et le pôle, tout droit', () => {
    const d = new Marche({ latitude: 0, longitude: Math.PI - 1e-7 });
    vivre(d, 3, { ...IMMOBILE, est: 1 }, milieu());
    expect(d.lieu.longitude).toBeLessThan(-3);
    const p = new Marche({ latitude: Math.PI / 2 - 4 / R0, longitude: 0 });
    // Il part vers l'est à 4 m du pôle, lancé, sans rien retenir : une ligne droite s'éloigne du pôle.
    const w = milieu(0, { mu: 0, sol: () => ({ h: 0, est: 0, nord: 0 }) });
    p.avancer(1e-3, IMMOBILE, w);
    p.v = [2, 0, 0];
    vivre(p, 3, IMMOBILE, w);
    expect((Math.PI / 2 - p.lieu.latitude) * R0).toBeCloseTo(Math.hypot(4, 6), 0);
  });
});

describe('sur le vrai relief', () => {
  const u = new Univers();
  const relief = new Relief(async (nom) => lire(nom));
  const f = new Facettes(relief);
  beforeAll(async () => {
    u.relief = relief;
    await relief.charger();
    relief.demander(0, 0, Math.PI);
    await new Promise((r) => setTimeout(r, 0));
  }, 60000);

  it('la facette passe tout près du relief, et sa pente est la sienne', () => {
    for (const [lat, lon] of [[-2.99, 35.35], [46, 7.6], [27.9, 86.9], [-33, -70], [89.9, 12], [10, 179.99], [35.2, 45.1], [-35.3, -44.9]]) {
      const l = { latitude: lat * DEG, longitude: lon * DEG };
      const s = f.sol(l);
      expect(Math.abs(s.h - relief.a(l.latitude, l.longitude))).toBeLessThan(1.2);
      const e = 0.02;
      const n = f.sol({ latitude: l.latitude + e / R0, longitude: l.longitude });
      if (Math.abs(n.nord - s.nord) < 1e-6 && Math.abs(n.est - s.est) < 1e-6) expect((n.h - s.h) / e).toBeCloseTo(s.nord, 2);
    }
  });

  it('il marche deux minutes en Tanzanie sans jamais passer sous le sol', () => {
    const m = new Marche({ latitude: -2.99 * DEG, longitude: 35.35 * DEG });
    const d = { ...m.lieu };
    for (let i = 0; i < 3600; i++) {
      m.avancer(1 / 30, { est: 1, nord: 0.3, courir: false, sauter: false }, milieuDe(u, f, m.lieu, () => []));
      if (i % 60 === 0) expect(m.y - f.sol(m.lieu).h).toBeGreaterThan(-0.01);
    }
    expect((m.lieu.longitude - d.longitude) * R0).toBeGreaterThan(60);
  });
});
