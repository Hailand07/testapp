import { describe, expect, it } from 'vitest';
import { adapter, debit, ETOFFES, liens, noeud, normaliser, ordre, oter, plancher, pont, tabouret, tendre, vide, type Dessin, type P3 } from '../src/marcheur/forme';
import { avis, LIEN, Tenue } from '../src/marcheur/tenue';

const { r, E, f, lin } = ETOFFES.baton, I = (Math.PI * r ** 4) / 4, W = (Math.PI * r ** 3) / 4;
const chute = (t: Tenue, s: number, c: Parameters<Tenue['avancer']>[1] = []) => { for (let i = 0; i < s * 60; i++) t.avancer(1 / 60, c); };
const poutre = (L: number): Dessin => { const d = vide(); for (const s of [-1, 1]) for (const [x, z] of [[-0.2, 0], [0.2, -0.2], [0.2, 0.2]]) tendre(d, 'buche', [s * L / 2 + x, 0, z], [s * L / 2, 0.4, 0]); tendre(d, 'baton', [-L / 2, 0.4, 0], [L / 2, 0.4, 0]); return d; };

describe('la statique', () => {
  it('une barre posée sur deux appuis casse au moment que donne la résistance du bois : M = F L / 4', () => {
    // Ses liens cèdent d'abord : elle n'est plus qu'appuyée.
    const L = 1, F = (4 * W * f) / L, casse = (k: number) => { const d = poutre(L); tendre(d, 'baton', [0, 0.4, 0], [0, 0.5, 0]); const t = new Tenue(d); for (const b of t.barres) if (b.s.length > 2) b.bouts = ['souple', 'souple']; return !t.tient([{ x: 0, y: 0.4, z: 0, F: F * k }]) && t.evenements.some((e) => e.quoi === 'bois'); };
    expect(casse(0.93)).toBe(false); expect(casse(1.07)).toBe(true);
  });
  it('elle plie comme le dit la loi des poutres : F L³ / 48 E I', () => {
    const d = poutre(1); tendre(d, 'baton', [0, 0.4, 0], [0, 0.5, 0]); const m = noeud(d, [0, 0.4, 0]);
    const t = new Tenue(d); for (const b of t.barres) if (b.s.length > 2) b.bouts = ['souple', 'souple'];
    t.tient(); const y0 = t.ou(m)[1]; t.tient([{ x: 0, y: 0.4, z: 0, F: 100 }]);
    expect((y0 - t.ou(m)[1]) / (100 / (48 * E * I))).toBeCloseTo(1, 1);
  });
  it('un poteau droit flambe à la charge d’Euler', () => {
    const L = 1.4, Pc = (Math.PI ** 2 * E * I) / L ** 2, d = vide(); tendre(d, 'baton', [0, 0, 0], [0, L, 0]);
    // Haubané de quatre cordes : son sommet ne bouge pas.
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tendre(d, 'corde', [0, L, 0], [x, 0, z]);
    const F = (k: number) => new Tenue(d).tient([{ x: 0, y: L, z: 0, F: Pc * k }]);
    expect(F(0.8)).toBe(true); expect(F(1.1)).toBe(false);
  });
  it('une corde tire et ne pousse pas', () => {
    const mat = (cote: number[]) => { const d = vide(); tendre(d, 'baton', [0, 0, 0], [0, 1, 0]); for (const s of cote) for (const z of [-0.6, 0.6]) tendre(d, 'corde', [0, 1, 0], [s, 0, z]); return new Tenue(d).tient([{ x: 0, y: 1, z: 0, F: 50, H: [30, 0] }]); };
    expect(mat([-1, 1])).toBe(true); expect(mat([1])).toBe(false);
  });
  it('un carré sans diagonale travaille surtout par ses liens ; une diagonale le soulage', () => {
    const cadre = (diag: boolean) => { const d = vide(); for (const z of [-0.3, 0.3]) { tendre(d, 'baton', [-0.4, 0, z], [-0.4, 0.9, z]); tendre(d, 'baton', [0.4, 0, z], [0.4, 0.9, z]); tendre(d, 'baton', [-0.4, 0.9, z], [0.4, 0.9, z]); if (diag) tendre(d, 'baton', [-0.4, 0, z], [0.4, 0.9, z]); } for (const x of [-0.4, 0.4]) { tendre(d, 'baton', [x, 0.9, -0.3], [x, 0.9, 0.3]); tendre(d, 'baton', [x, 0, -0.3], [x, 0.9, 0.3]); } const t = new Tenue(d); return t.tient([-0.3, 0.3].flatMap((z) => [-0.4, 0.4].map((x) => ({ x, y: 0.9, z, F: 400, H: [70, 0] as [number, number] })))); };
    expect(cadre(false)).toBe(false); expect(cadre(true)).toBe(true);
  });
  it('un pied ne tire pas sur le sol : chargée au-delà de son appui, elle bascule', () => {
    const d = tabouret(); tendre(d, 'baton', [0.18, 0.44, 0.18], [0.9, 0.44, 0.18]);
    expect(new Tenue(d).tient([{ x: 0.9, y: 0.44, z: 0.18, F: 10 }])).toBe(true);
    const t = new Tenue(d); chute(t, 2.5, [{ x: 0.9, y: 0.44, z: 0.18, F: 90 }]); expect(t.tombe).toBe(true);
  });
});

describe('le tabouret et le pont', () => {
  it('le tabouret porte un humain', () => { const a = avis(tabouret()); expect(a.tient, a.quoi).toBe(true); expect(a.porte).toBeGreaterThan(120); expect(a.porte).toBeLessThan(900); });
  it('le pont porte un humain partout', () => { const a = avis(pont()); expect(a.tient, a.quoi).toBe(true); });
  it('sans ses diagonales, le pont cède, et tombe jusqu’à terre', () => {
    const d = pont(); for (let i = d.pieces.length - 1; i >= 0; i--) { const { a, b, c, m } = d.pieces[i], [A, B] = [d.noeuds[a], d.noeuds[b]]; if (c === undefined && m === 'baton' && Math.abs(A[1] - B[1]) > 0.5) oter(d, i); }
    const av = avis(d); expect(av.tient, av.quoi).toBe(false);
    const t = new Tenue(d); chute(t, 6, [{ x: 0, y: 0.34, z: 0, F: 900 }]);
    expect(t.tombe).toBe(true); expect(Math.min(...t.noeuds.map((n) => n.p[1]))).toBeGreaterThan(-0.01);
    expect(t.barres.filter((b) => b.libre && b.m === 'planche').length).toBeGreaterThan(0);
  });
  it('rien ne se crée ni ne se perd en tombant : la longueur de bois est la même', () => {
    const d = pont(), t = new Tenue(d), L = () => t.barres.filter((b) => b.m === 'baton').reduce((s, b) => s + b.L.reduce((a, x) => a + x, 0), 0), avant = L();
    chute(t, 5, [{ x: 0, y: 0.34, z: 0, F: 12000 }]); expect(t.tombe).toBe(true); expect(L()).toBeCloseTo(avant, 6);
    for (const b of t.barres) if (b.libre && b.m !== 'corde') b.L.forEach((l, k) => expect(Math.abs(Math.hypot(...[0, 1, 2].map((c) => t.noeuds[b.s[k]].p[c] - t.noeuds[b.s[k + 1]].p[c])) - l)).toBeLessThan(0.05));
  });
  it('ce qui tombe finit par se calmer', () => { const t = new Tenue(pont()); chute(t, 1, [{ x: 0, y: 0.34, z: 0, F: 12000 }]); chute(t, 9); expect(t.calme).toBe(true); });
  it('seul sur la Lune, un pont trop faible tient peut-être : sa charge pèse six fois moins', () => { const a = avis(tabouret(), undefined, 1.62), b = avis(tabouret()); expect(a.porte / b.porte).toBeGreaterThan(4); });
  it('une barre que l’on coupe suffit parfois', () => { const t = new Tenue(tabouret()); expect(t.frapper([-0.18, 0.05, -0.18], 1.2)).toBe(true); chute(t, 3, [{ x: -0.1, y: 0.48, z: -0.1, F: 750 }]); expect(t.tombe).toBe(true); });
  it('ses pieds rattrapent un terrain penché, mais pas un vide', () => {
    const penche = (x: number) => -0.6 * (x + 0.18), a = avis(adapter(tabouret(), penche), penche); expect(a.tient, a.quoi).toBe(true);
    const b = avis(adapter(pont(), (x) => (x > 0 ? -0.5 : 0)), (x) => (x > 0 ? -0.5 : 0)); expect(b.porte, b.quoi).toBeGreaterThan(70);
    const vide = (x: number) => (x > 0 ? -2 : 0), t = new Tenue(adapter(tabouret(), vide), vide); chute(t, 2); expect(t.tombe).toBe(true);
  });
});

describe('le dessin', () => {
  it('une ligne trop longue se fait en plusieurs morceaux', () => { const d = vide(); expect(tendre(d, 'baton', [0, 1, 0], [3, 1, 0])).toBe(3); expect(d.noeuds.length).toBe(4); });
  it('un plancher amène les barres qui le portent, et refuse un vide trop large', () => { const d = vide(); expect(plancher(d, [0, 0.4, 0], [1, 0.4, 0], [1, 0.4, 0.4], [0, 0.4, 0.4])).toBe(true); expect(d.pieces.filter((p) => p.m === 'baton').length).toBe(2); expect(plancher(d, [0, 1, 0], [1, 1, 0], [1, 1, 0.9], [0, 1, 0.9])).toBe(false); });
  it('ce qu’il faut couper : aucun morceau ne donne plus que sa longueur', () => {
    const d = pont(), { de, besoin } = debit(d), l = new Map<number, number>(); d.pieces.forEach((p, i) => { if (de[i] >= 0) l.set(de[i], (l.get(de[i]) ?? 0) + Math.hypot(...[0, 1, 2].map((k) => d.noeuds[p.a][k] - d.noeuds[p.b][k]))); });
    for (const x of l.values()) expect(x).toBeLessThanOrEqual(ETOFFES.baton.long + 1e-6); expect(besoin.baton).toBe(l.size); expect(besoin.planche).toBeGreaterThan(15); expect(besoin.corde).toBe(Math.ceil(liens(d) / 2)); expect(debit(tabouret()).besoin).toMatchObject({ planche: 3 });
  });
  it('on monte de bas en haut, toutes les pièces', () => { const d = tabouret(), o = ordre(d); expect(new Set(o).size).toBe(d.pieces.length); expect(d.pieces[o[o.length - 1]].m).toBe('planche'); expect(Math.min(...d.pieces[o[0]] ? [d.noeuds[d.pieces[o[0]].a][1], d.noeuds[d.pieces[o[0]].b][1]] : [9])).toBeLessThan(0.2); });
  it('une forme reçue n’est crue qu’après vérification', () => {
    expect(normaliser(JSON.parse(JSON.stringify(pont())))?.pieces.length).toBe(pont().pieces.length);
    for (const x of [null, 3, {}, { noeuds: [[0, 0]], pieces: [] }, { noeuds: [[0, 0, 0], [NaN, 1, 0]], pieces: [{ m: 'baton', a: 0, b: 1 }] }, { noeuds: [[0, 0, 0], [0, 1, 0]], pieces: [{ m: 'constructor', a: 0, b: 1 }] }, { noeuds: [[0, 0, 0], [5, 1, 0]], pieces: [{ m: 'baton', a: 0, b: 1 }] }, { noeuds: [[0, 0, 0] as P3], pieces: [{ m: 'baton', a: 0, b: 7 }] }]) expect(normaliser(x)).toBeNull();
    expect(normaliser({ ...tabouret(), nom: '<img onerror=x>' })!.nom).not.toMatch(/[<>]/);
  });
  it('un lien se défend mieux sur un gros bois', () => expect(LIEN.tourne).toBeGreaterThan(0));
  it('un avis se donne vite', () => { const t = performance.now(); avis(pont()); expect(performance.now() - t).toBeLessThan(1500); expect(lin).toBeGreaterThan(0); });
  it('surchargé, le pont entraîne son plancher : rien ne traverse, rien ne bondit', () => {
    const t = new Tenue(pont()); let F = 3000, y = 0.34, haut = 0, sous = 0;
    while (!t.tombe && F < 9000) { t.avancer(1 / 60, [{ x: -0.35, y, z: 0, F, H: [150, 150] }]); F += 60; }
    expect(t.tombe).toBe(true);
    const debut = Math.max(...t.barres.filter((b) => b.m === 'planche').flatMap((b) => b.s.map((i) => t.ou(i)[1])));
    for (let i = 0; i < 400 && !t.calme; i++) {
      y = Math.max(0.02, y - 0.03); t.avancer(1 / 60, i < 70 ? [{ x: -0.35, y, z: 0, F }] : []);
      for (const b of t.barres) if (b.libre) for (const n of b.s) { const h = t.ou(n)[1]; if (b.m === 'planche') haut = Math.max(haut, h); sous = Math.min(sous, h); }
    }
    expect(t.calme).toBe(true); expect(haut).toBeLessThan(debut + 0.08); expect(sous).toBeGreaterThan(-0.01);
    expect(t.barres.filter((b) => b.m === 'planche').length).toBe(20);
  });
});
