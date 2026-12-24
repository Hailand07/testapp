import { describe, expect, it } from 'vitest';
import { assise, facteurs } from '../src/marcheur/assise';
import { avis, Batisse, DUR, pression, type Terrain } from '../src/marcheur/charge';
import { APPAREILS, autour, copie, couverture, dedans, dresser, MODELES, normaliser, percer, piece, vide, type Appareil, type Maison } from '../src/marcheur/maison';
import { tomber } from '../src/style/mur';
import { Fouille } from '../src/univers/fouille';
import type { Lit } from '../src/univers/sousSol';

const D = Math.PI / 180, g = 9.81, roc: Lit[] = [{ m: 'granite', jusqua: Infinity }];
const mur = (m: Appareil, e: number, L = 6, H = 2.5): Maison => { const d = vide(); d.H = H; dresser(d, { a: [-L / 2, 0], b: [L / 2, 0], n: 0, m, e }); return d; };
const vivre = (b: Batisse, s: number, v = 0) => { for (let i = 0; i < s * 30; i++) b.avancer(1 / 30, pression(v), [0, 1], []); };
const sur = (lits: Lit[], eau = 50, mou = 1): Terrain => ({ sol: () => 0, assise: (_x, _z, B, d, q) => assise(lits, eau, B, d, q, g, mou) });

describe('le sol porte', () => {
  it('les facteurs de portance sont ceux des tables', () => {
    expect(facteurs(0).Nc).toBeCloseTo(5.14, 2); expect(facteurs(0).Nq).toBeCloseTo(1); const f = facteurs(30 * D); expect(f.Nq).toBeCloseTo(18.4, 1); expect(f.Nc).toBeCloseTo(30.1, 1); expect(f.Ng).toBeCloseTo(22.4, 1);
  });
  it('plus large et plus bas, la semelle porte mieux ; sous l’eau, moins', () => {
    const L: Lit[] = [{ m: 'sable', jusqua: 20 }, ...roc], q = 1e5, p = (B: number, d: number, eau = 50) => assise(L, eau, B, d, q, g).portance;
    expect(p(1, 0)).toBeGreaterThan(p(0.5, 0)); expect(p(0.5, 0.6)).toBeGreaterThan(p(0.5, 0) * 2); expect(p(0.5, 0.4, 0)).toBeLessThan(p(0.5, 0.4) * 0.7);
  });
  it('une couche molle cachée dessous commande', () => {
    const L: Lit[] = [{ m: 'gravier', jusqua: 0.8 }, { m: 'argile', jusqua: 10 }, ...roc], a = assise(L, 0.5, 0.6, 0.3, 1e5, g), dur = assise([{ m: 'gravier', jusqua: 10 }, ...roc], 0.5, 0.6, 0.3, 1e5, g);
    expect(a.m).toBe('argile'); expect(a.portance).toBeLessThan(dur.portance); expect(a.tasse).toBeGreaterThan(dur.tasse);
  });
  it('le tassement suit la charge, et la roche ne bouge pas', () => {
    const L: Lit[] = [{ m: 'argile', jusqua: 10 }, ...roc], a = assise(L, 50, 1, 0, 1e5, g).tasse, b = assise(L, 50, 1, 0, 2e5, g).tasse; expect(b / a).toBeCloseTo(2); expect(a).toBeCloseTo((1e5 / 9e6) * Math.log(7), 3); expect(assise(roc, 50, 1, 0, 1e5, g).tasse).toBeLessThan(1e-4);
  });
});

describe('le plan', () => {
  it('quatre murs font une pièce ; une baie ne se pose que dans un mur, sans en toucher une autre', () => {
    const d = vide(); expect(piece(d, [0, 0], [4, 3], 0, 'terre', 0.4)).toBe(true); expect(d.murs).toHaveLength(4); expect(dedans(d).aire).toBeGreaterThan(8); expect(autour(d, 2, 1, 0)).toEqual({ x0: 0, x1: 4, z0: 0, z1: 3 });
    const b = { x: 2, z: 3, n: 0, quoi: 'porte' as const, linteau: true }; expect(percer(d, b)).toBe(true); expect(percer(d, { ...b, x: 2.5 })).toBe(false); expect(percer(d, { ...b, z: 1.5 })).toBe(false);
  });
  it('un mur ouvert ne fait pas de pièce', () => { const d = vide(); piece(d, [0, 0], [4, 3], 0, 'terre', 0.4); d.murs.pop(); expect(dedans(d).aire).toBe(0); expect(autour(d, 2, 1, 0)).toBeNull(); });
  it('un plan abîmé ou hostile est refusé', () => {
    for (const f of MODELES) expect(normaliser(JSON.parse(JSON.stringify(f())))).toEqual(f());
    const d = MODELES[0](); for (const x of [null, 3, [], {}, { ...d, H: 1e9 }, { ...d, murs: 'x' }, { ...d, murs: [{ ...d.murs[0], m: 'constructor' }] }, { ...d, murs: [{ ...d.murs[0], a: [NaN, 0] }] }, { ...d, couverts: [{ ...d.couverts[0], n: 1.5 }] }, { ...d, murs: Array(500).fill(d.murs[0]) }]) expect(normaliser(x)).toBeNull();
  });
});

describe('les murs', () => {
  it('ce qui arrive au sol est exactement ce que tout pèse', () => {
    for (const f of MODELES) {
      let F = 0; const d = f(), t: Terrain = { sol: () => 0, assise: (_x, _z, B, _d, q) => { F += q * B; return { portance: Infinity, m: 'granite', tasse: 0 }; } }, b = new Batisse(d, t, g);
      // Largeur de chaque pied : on refait la somme avec elle.
      F = 0; let i = 0; t.assise = (_x, _z, B, _d, q) => { F += q * B * b.pieds[i++].w; return { portance: Infinity, m: 'granite', tasse: 0 }; }; b.equilibre();
      const marches = d.escaliers.length * 28 * d.H; expect(F / g).toBeCloseTo(b.masse - marches, 0);
    }
  });
  it('un mur trop haut s’écrase sous son poids à la hauteur que donne fc / ρ g', () => {
    const b = new Batisse(mur('terre', 0.4), DUR, g), q = APPAREILS.terre; b.equilibre(); expect(Math.max(...b.effort)).toBeGreaterThan((2.5 * q.rho * g) / q.fc * 0.99); expect(Math.max(...b.effort)).toBeLessThan((2.5 * q.rho * g) / q.fc * 1.06);
  });
  it('un mur libre se couche au vent que donne l’équilibre des moments', () => {
    // Sans retour ni plancher : q h² / 2 = ce que le poids et la colle retiennent.
    const e = 0.4, h = 2.5, q = APPAREILS.terre, N = h * e * q.rho * g, max = (N * e) / 2 + (q.ft * e * e) / 6, v = Math.sqrt((2 * max * 2) / (h * h) / 1.2), a = avis(new Batisse(mur('terre', e, 6), DUR, g));
    expect(a.vent / 3.6).toBeGreaterThan(v * 0.75); expect(a.vent / 3.6).toBeLessThan(v * 1.02);
  });
  it('un mur mince ne tient pas ; une pièce fermée le retient', () => {
    const seul = avis(new Batisse(mur('brique', 0.1, 4), DUR, g)), d = vide(); piece(d, [-1.5, -1.5], [1.5, 1.5], 0, 'brique', 0.1); expect(seul.tient).toBe(false); expect(avis(new Batisse(d, DUR, g)).vent).toBeGreaterThan(seul.vent * 1.5);
  });
  it('les exemples tiennent, dans une tempête aussi', () => { for (const f of MODELES) { const a = avis(new Batisse(f(), DUR, g)); expect(a.quoi, f().nom).toMatch(/Tient/); expect(a.vent, f().nom).toBeGreaterThan(110); } });
  it('sans linteau, la pierre tombe dans la porte ; la terre s’y tient', () => {
    const f = (m: Appareil) => { const d = mur(m, 0.45, 5); percer(d, { x: 0, z: 0, n: 0, quoi: 'porte', linteau: false }); return new Batisse(d, DUR, g); };
    const p = f('pierre'); expect(p.equilibre().pire).toMatchObject({ mode: 'vide' }); vivre(p, 4); expect(p.la.pan.reduce((a, b) => a + b, 0)).toBeLessThan(p.pans.length); expect(p.la.pan.reduce((a, b) => a + b, 0)).toBeGreaterThan(p.pans.length * 0.8); expect(f('terre').equilibre().maux).toHaveLength(0);
  });
  it('un toit sans entrait écarte ses murs', () => {
    const d = vide(); piece(d, [-4, -2], [4, 2], 0, 'brique', 0.15); d.couverts.push({ x0: -4, x1: 4, z0: -2, z1: 2, n: 0, quoi: 'pente', entrait: true }); expect(avis(new Batisse(d, DUR, g)).tient).toBe(true);
    const o = copie(d); o.couverts[0].entrait = false; const b = new Batisse(o, DUR, g); expect(avis(b)).toMatchObject({ tient: false, mal: { mode: 'verse' } }); vivre(b, 8); expect(b.debut).toBe('verse'); expect(b.la.poutre.reduce((x, y) => x + y, 0)).toBeLessThan(b.poutres.length);
  });
  it('une solive trop longue rompt à M = q L² / 8', () => {
    const f = (l: number) => { const d = vide(); piece(d, [-l / 2, -6], [l / 2, 6], 0, 'pierre', 0.6); d.couverts.push({ x0: -l / 2, x1: l / 2, z0: -6, z1: 6, n: 0, quoi: 'terrasse', entrait: true }); const b = new Batisse(d, DUR, g); return { r: b.equilibre(0, 0).pire!, q: b.poutres[3].lin * g }; };
    const { q } = f(4), L = Math.sqrt((8 * 4.5e7 * Math.PI * 0.068 ** 3) / 4 / q); expect(f(L * 0.95).r.r).toBeLessThan(1); expect(f(L * 1.05).r).toMatchObject({ mode: 'poutre' });
  });
  it('un plancher sans mur sous un bout est signalé, et tombe', () => { const d = MODELES[0](); d.couverts[0].x1 = 3.5; const b = new Batisse(d, DUR, g); expect(avis(b).mal?.mode).toBe('appui'); vivre(b, 6); expect(b.calme).toBe(true); expect(b.tombe).toBe(true); });
  it('sous une pesanteur dix fois plus forte, la maison de pierre ne tient plus', () => { expect(avis(new Batisse(MODELES[2](), DUR, 98)).tient).toBe(false); });
});

describe('le sol et la maison', () => {
  it('sur la roche, rien ne bouge ; sur une argile gorgée d’eau, une étroite semelle s’enfonce', () => {
    const d = MODELES[2](); const a = new Batisse(d, sur(roc), g); vivre(a, 5); expect(a.tombe).toBe(false); expect(Math.max(...a.baisse)).toBeLessThan(0.001);
    const mou: Lit[] = [{ m: 'argile', jusqua: 12 }, ...roc], e = copie(d); e.large = 0.4; e.fond = 0; const b = new Batisse(e, sur(mou, 0, 0.8), g); expect(b.equilibre().maux.some((m) => m.mode === 'sol')).toBe(true); vivre(b, 5); expect(Math.max(...b.baisse)).toBeGreaterThan(0.05); expect(b.debut).toBe('sol');
    const l = copie(d); l.large = 1.6; l.fond = 1; expect(new Batisse(l, sur(mou, 0, 0.8), g).equilibre().maux.filter((m) => m.mode === 'sol')).toHaveLength(0);
  });
  it('creuser sous un mur le fait tomber', () => { let trou = false; const t: Terrain = { ...DUR, sol: (x) => (trou && x > 0.6 ? -2 : 0) }, b = new Batisse(MODELES[0](), t, g); vivre(b, 2); expect(b.tombe).toBe(false); trou = true; b.relire(); vivre(b, 8); expect(b.tombe).toBe(true); expect(b.calme).toBe(true); });
  it('sur une pente, un soubassement rattrape le terrain', () => { const b = new Batisse(MODELES[0](), { ...DUR, sol: (x) => 0.2 * (x - 1.7) }, g); expect(Math.max(...b.pieds.map((p) => p.haut))).toBeGreaterThan(0.6); expect(Math.min(...b.pieds.map((p) => p.haut))).toBeLessThan(0.1); });
  it('au pic, un pan se détache ; ce qu’il portait passe au-dessus ou tombe', () => { const b = new Batisse(MODELES[1](), DUR, g), p = b.pans.find((q) => q.rang === 2 && q.mur === 2)!; for (let i = 0; i < 60 && b.la.pan[p.id]; i++) b.frapper(p.x, p.y0 + 0.25, p.z, 3000); expect(b.la.pan[p.id]).toBe(0); vivre(b, 5); expect(b.calme).toBe(true); });
  it('tout finit par se calmer, et rien ne passe sous terre', () => { const b = new Batisse(MODELES[2](), DUR, 400); vivre(b, 25); expect(b.calme).toBe(true); expect(b.corps.length).toBeGreaterThan(40); expect(Math.min(...b.corps.map((c) => c.p[1]))).toBeGreaterThan(-0.1); expect(Math.max(...b.corps.map((c) => Math.hypot(c.p[0], c.p[2])))).toBeLessThan(14); });
  it('on marche au rez-de-chaussée, sur l’escalier et à l’étage', () => { const b = new Batisse(MODELES[2](), DUR, g); expect(b.dessus(0, 1, 0.4)).toBe(0); const s = b.d.escaliers[0]; expect(b.dessus(s.x + 1, s.z, 1.3)!).toBeCloseTo(0.98, 1); expect(b.dessus(0, 1.5, 3)!).toBeGreaterThan(2.4); expect(b.dessus(s.x + 1.8, s.z, 3)!).toBeLessThan(2.2); expect(b.dessus(8, 8, 9)).toBeNull(); });
  it('un mur qui bascule reste d’un seul tenant : chaque pan penche du côté où il tombe', () => {
    const d = vide(); piece(d, [-3, -1], [3, 1], 0, 'pierre', 0.3); const b = new Batisse(d, DUR, g); let vus = 0;
    for (let i = 0; i < 300; i++) {
      b.avancer(1 / 30, pression(70), [0, 1], []);
      for (const c of b.corps) if (c.gond && c.th > 0.3) {
        const n = [-c.axe[1], c.axe[0]], P = tomber({ ...b, corps: [c], pans: b.pans } as unknown as Batisse, () => 0).points, haut = P.filter((q) => q[1] > c.p[1]), m = (k: number) => haut.reduce((s, q) => s + q[k] - c.p[k], 0) / haut.length;
        expect(-(m(0) * n[0] + m(2) * n[1])).toBeGreaterThan(0.03); vus++;
      }
    }
    expect(vus).toBeGreaterThan(20);
  });
});
describe('la table et la matière', () => {
  it('un toit couvre toute la maison si des murs en font le tour, sinon la pièce', () => {
    const d = vide(); piece(d, [-3, -2], [3, 2], 0, 'terre', 0.4); dresser(d, { a: [0, -2], b: [0, 2], n: 0, m: 'terre', e: 0.4 });
    expect(couverture(d, 1, 0, 0)).toEqual({ x0: -3, x1: 3, z0: -2, z1: 2 }); expect(autour(d, 1, 0, 0)).toEqual({ x0: 0, x1: 3, z0: -2, z1: 2 });
    const l = vide(); piece(l, [0, 0], [2, 2], 0, 'terre', 0.4); piece(l, [2, 0], [4, 3], 0, 'terre', 0.4); expect(couverture(l, 1, 1, 0)).toEqual({ x0: 0, x1: 2, z0: 0, z1: 2 });
    expect(couverture(vide(), 0, 0, 0)).toBeNull();
  });
  it('la terre prise à un tas quitte le tas, au kilo près', () => {
    const f = new Fouille({ sol: () => 0, coupe: () => [{ m: 'limon', jusqua: 5 }, ...roc] }); f.verser(0, 0, 0.5, { m: 'limon', V: 2 }); for (let i = 0; i < 90; i++) f.avancer(1 / 30);
    const bon = () => true, a = f.reserve(0, 0, 3, bon), pris = f.puiser(0, 0, 3, 700, bon); expect(a).toBeGreaterThan(2000); expect(pris).toBeCloseTo(700, 0); expect(a - f.reserve(0, 0, 3, bon)).toBeCloseTo(pris, 0);
  });
});
