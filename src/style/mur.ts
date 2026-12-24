import { ROND, type Batisse, type Corps, type P3, type Pan, type Poutre } from '../marcheur/charge';
import { ASSISE, ESCALIER, murDe, PENTE, type Appareil, type P2 } from '../marcheur/maison';
import { nuance, Pliage } from './pliage';

/** Un bâtiment plié : ses murs selon leur matière, ses bois, ses planches, et ce qui en tombe. Ne décide de rien : il montre une `Batisse`. */
const h = (i: number, j = 0): number => { const s = Math.sin(i * 91.7 + j * 47.3 + 3.1) * 43758.5453; return s - Math.floor(s); };
const TONS: Record<Appareil, number[]> = { terre: [0xa9774c, 0x9d6d44, 0xb38256], pierre: [0x9a9387, 0x857f75, 0xaaa294, 0x8f8779], brique: [0xa8553a, 0x96492f, 0xb4634a, 0x9f5a3c], bois: [0x8a6240, 0x7a5434, 0x986e49] };
const SCIE = [0xc59a68, 0xb88c5b, 0xd0a775], JOINT = 0xc2a27c, SOL = [0x9b7a55, 0x92724e];
const ton = (m: Appareil, i: number, j = 0): number => nuance(TONS[m][Math.floor(h(i, j) * TONS[m].length)], 0.93 + 0.14 * h(j, i));
type Repere = (s: number, y: number, t: number) => P3;

/** Le parement d'un pan, d'un côté : `t` : à quelle distance du milieu, vers dehors ou dedans. */
function parement(p: Pliage, o: Pan, R: Repere, t: number, y0: number, simple: boolean): void {
  if (simple) { p.pan([R(o.s0, y0, t), R(o.s1, y0, t), R(o.s1, y0 + ASSISE, t), R(o.s0, y0 + ASSISE, t)], ton(o.m, o.col + o.mur * 31, o.rang)); return; }
  const [a, b] = [o.s0, o.s1], q = (s0: number, s1: number, u0: number, u1: number, c: number, x = 0) => p.pan([R(s0, y0 + u0, t + x), R(s1, y0 + u0, t + x), R(s1, y0 + u1, t + x), R(s0, y0 + u1, t + x)], c), rang = Math.round(o.y0 / ASSISE), sens = Math.sign(t);
  if (o.m === 'terre') { const m = (a + b) / 2, c = R(m + 0.1 * (h(o.id) - 0.5), y0 + 0.25, t + sens * 0.018), C = [R(a, y0, t), R(b, y0, t), R(b, y0 + ASSISE, t), R(a, y0 + ASSISE, t)]; for (let k = 0; k < 4; k++) p.pan([C[k], C[(k + 1) % 4], c], nuance(TONS.terre[rang % 3], 0.94 + 0.1 * h(o.id, k))); return; }
  if (o.m === 'bois') { const e = ASSISE / 3; for (let k = 0; k < 3; k++) { const y = y0 + k * e, c = ton('bois', o.mur * 9 + rang * 3 + k, o.col >> 2), G = [R(a, y + e / 2, t + sens * 0.03), R(b, y + e / 2, t + sens * 0.03)]; p.pan([R(a, y, t - sens * 0.03), R(b, y, t - sens * 0.03), G[1], G[0]], nuance(c, 0.86)); p.pan([G[0], G[1], R(b, y + e, t - sens * 0.03), R(a, y + e, t - sens * 0.03)], c); } return; }
  // Des lits croisés : chaque joint tombe au milieu de la pierre d'en dessous.
  // Derrière les pierres en saillie, le mortier : aucun jour ne passe.
  if (o.m === 'pierre') q(a, b, 0, ASSISE, nuance(TONS.pierre[1], 0.72), -sens * 0.004);
  const [n, l] = o.m === 'brique' ? [3, 0.3] : [2, 0.36];
  for (let k = 0; k < n; k++) { const lit = rang * n + k, dec = (lit % 2) * 0.5; for (let i = Math.floor(a / l - dec); i * l + dec * l < b; i++) { const s0 = Math.max(a, (i + dec) * l), s1 = Math.min(b, (i + 1 + dec) * l); if (s1 - s0 < 0.004) continue; q(s0, s1, (k * ASSISE) / n, ((k + 1) * ASSISE) / n, ton(o.m, i + o.mur * 31, lit), o.m === 'pierre' ? sens * 0.022 * h(i, lit) : 0); } }
}
const repere = (b: Batisse, o: Pan): Repere => { const m = b.d.murs[o.mur], [u, w] = o.u; return (s, y, t) => [m.a[0] + u * s - w * t, y, m.a[1] + w * s + u * t]; };
const rondin = (p: Pliage, a: P3, b: P3, r: number, i: number, cotes = 5): void => p.membre([a, b], [[r, r], [r, r]], (_, k) => nuance(TONS.bois[(i + k) % 3], 0.94 + 0.12 * h(i, k)), cotes, false);
function planches(p: Pliage, a: P3, b: P3, l: P3, i: number): void { p.pan([[a[0] - l[0], a[1] - l[1], a[2] - l[2]], [b[0] - l[0], b[1] - l[1], b[2] - l[2]], [b[0] + l[0], b[1] + l[1], b[2] + l[2]], [a[0] + l[0], a[1] + l[1], a[2] + l[2]]], nuance(SCIE[i % 3], 0.92 + 0.14 * h(i, 5))); }

function bois(p: Pliage, b: Batisse, o: Poutre, seul = false): void {
  const { a, b: B, L } = o, u: P2 = [(B[0] - a[0]) / L, (B[2] - a[2]) / L], l: P3 = [(-u[1] * o.large) / 2, 0, (u[0] * o.large) / 2], c = b.d.couverts[o.c], P = (s: number, y: number): P3 => [a[0] + u[0] * s, a[1] + y, a[2] + u[1] * s];
  if (o.quoi === 'solive') {
    const deb = c.quoi === 'terrasse' ? 0.18 : 0.1, [d0, d1] = ['pan' in o.bouts[0] ? deb : 0, 'pan' in o.bouts[1] ? deb : 0], n = Math.max(1, Math.round(L / 0.8)), Y = ROND + 0.03, f = Math.min(0.12, (5 * o.lin * b.g * L ** 4) / (384 * 1e10 * ((Math.PI * ROND ** 4) / 4))), creux = (s: number) => -f * Math.sin((Math.PI * Math.min(L, Math.max(0, s))) / L);
    p.membre([P(-d0, 0), P(L / 2, creux(L / 2)), P(L + d1, 0)], [[ROND, ROND], [ROND, ROND], [ROND, ROND]], (_, k) => nuance(TONS.bois[(o.id + k) % 3], 0.95 + 0.1 * h(o.id, k)), 5, false);
    for (let k = 0; k < n; k++) { const s = (q: number) => -d0 * 0.9 + ((L + 0.9 * (d0 + d1)) * q) / n; planches(p, P(s(k), Y + creux(s(k))), P(s(k + 1), Y + creux(s(k + 1))), l, o.id * 7 + k); }
    if (o.terre) { const y = Y + 0.12, q = (x: P3, y1: P3, z: P3, w: P3, k: number) => p.pan([x, y1, z, w], nuance(SOL[k % 2], 0.95 + 0.1 * h(o.id, k))), [s0, s1] = [-d0 * 0.9, L + d1 * 0.9], K = (s: number, t: number, y1: number): P3 => { const v = P(s, y1); return [v[0] + l[0] * t, v[1], v[2] + l[2] * t]; }; q(K(s0, -1, y), K(L / 2, -1, y), K(L / 2, 1, y), K(s0, 1, y), 0); q(K(L / 2, -1, y), K(s1, -1, y), K(s1, 1, y), K(L / 2, 1, y), 1); for (const s of [s0, s1]) q(K(s, -1, Y), K(s, 1, Y), K(s, 1, y), K(s, -1, y), 2); if (seul || bord(b, o, -1)) q(K(s0, -1, Y), K(s1, -1, Y), K(s1, -1, y), K(s0, -1, y), 3); if (seul || bord(b, o, 1)) q(K(s0, 1, Y), K(s1, 1, Y), K(s1, 1, y), K(s0, 1, y), 3); }
    return;
  }
  const H = (L / 2) * PENTE, D = 0.3, F = P(L / 2, H + ROND), bas = [P(-D, -D * PENTE + ROND), P(L + D, -D * PENTE + ROND)];
  bas.forEach((q, k) => { rondin(p, q, F, 0.055, o.id * 3 + k); for (let i = 0; i < 4; i++) { const m = (t: number): P3 => [q[0] + (F[0] - q[0]) * t, q[1] + (F[1] - q[1]) * t + 0.075 + (i % 2) * 0.012, q[2] + (F[2] - q[2]) * t]; planches(p, m(i / 4 - (i ? 0.03 : 0)), m((i + 1) / 4), l, o.id * 5 + i + k * 2); } });
  if (c.entrait) rondin(p, P(-0.05, 0), P(L + 0.05, 0), ROND, o.id);
  // Les pignons : des planches debout, du mur au faîte.
  for (const t of [-1, 1]) if (bord(b, o, t)) { const n = Math.max(2, Math.round(L / 0.6)), K = (s: number, y: number): P3 => { const v = P(s, y - ROND); return [v[0] + l[0] * t * 0.96, v[1], v[2] + l[2] * t * 0.96]; }, y = (s: number) => Math.max(0, H - Math.abs(s - L / 2) * PENTE) + 2 * ROND + 0.07; for (let i = 0; i < n; i++) { const [s0, s1] = [(L * i) / n, (L * (i + 1)) / n], m = L / 2; p.pan(s0 < m - 0.01 && s1 > m + 0.01 ? [K(s0, 0), K(s1, 0), K(s1, y(s1)), K(m, y(m)), K(s0, y(s0))] : [K(s0, 0), K(s1, 0), K(s1, y(s1)), K(s0, y(s0))], nuance(SCIE[i % 3], 0.9 + 0.12 * h(i, o.id))); } }
}
/** Est-ce la première ou la dernière bande de son toit ? */
function bord(b: Batisse, o: Poutre, t: number): boolean { const c = b.d.couverts[o.c], enX = Math.abs(o.b[0] - o.a[0]) > Math.abs(o.b[2] - o.a[2]), q = enX ? o.a[2] : o.a[0], sens = enX ? t : -t, lim = enX ? (sens > 0 ? c.z1 : c.z0) : sens > 0 ? c.x1 : c.x0; return Math.abs(q - lim) < o.large; }

/** Tout ce qui est debout. `coupe` : ne montrer que jusqu'à cet étage ; `simple` : sans les joints, pour la table. */
export function dresserMaison(b: Batisse, coupe = 9, toits = true, simple = false): Pliage {
  const p = new Pliage(), { la } = b;
  // Sous un toit, le jour n'entre que par les baies : le côté du dedans est à l'ombre.
  const couvert = !simple && b.poutres.some((o) => la.poutre[o.id]), fond = (o: Pan, c: number) => { const [x, z] = [o.x - o.u[1] * c * (o.e / 2 + 0.3), o.z + o.u[0] * c * (o.e / 2 + 0.3)]; return couvert && b.dans(x, z) && b.sousToit(x, z, o.y0) ? 0.6 : 1; }, assombrir = (de: number, k: number) => { if (k < 1) for (let i = de; i < p.facettes.length; i++) p.facettes[i].couleur = nuance(p.facettes[i].couleur, k); };
  for (const o of b.pans) if (la.pan[o.id] && o.n <= coupe) {
    const R = repere(b, o), y = o.y0 - b.baisse[o.id], e = o.e / 2, au = (r: number) => b.pans[o.id] && b.pans.some((q) => q.mur === o.mur && q.col === o.col && q.rang === o.rang + r && la.pan[q.id]);
    for (const c of [1, -1]) { const de = p.facettes.length; parement(p, o, R, c * e, y, simple); assombrir(de, fond(o, c)); }
    const c = o.m === 'brique' || o.m === 'pierre' ? JOINT : TONS[o.m][1], bout = (s: number, v: number) => { if (v < 0 || !la.pan[v] || Math.abs(b.baisse[v] - b.baisse[o.id]) > 0.004) for (let k = 0; k < 2; k++) p.pan([R(s, y + k * 0.25, -e), R(s, y + k * 0.25, e), R(s, y + (k + 1) * 0.25, e), R(s, y + (k + 1) * 0.25, -e)], ton(o.m, o.id, k)); };
    bout(o.s0, o.vois[0]); bout(o.s1, o.vois[1]);
    if (!au(1)) p.pan([R(o.s0, y + ASSISE, -e), R(o.s1, y + ASSISE, -e), R(o.s1, y + ASSISE, e), R(o.s0, y + ASSISE, e)], nuance(c, 1.04)); if (o.rang && !au(-1)) p.pan([R(o.s0, y, -e), R(o.s1, y, -e), R(o.s1, y, e), R(o.s0, y, e)], nuance(c, 0.8));
  }
  for (const f of b.pieds) if (la.pied[f.id]) {
    // La semelle affleure ; le soubassement monte jusqu'au plancher.
    const y1 = 0.004 - b.baisse[f.pan], y0 = -f.haut - 0.25, w = f.w / 2 + 0.01, P = (s: number, y: number, t: number): P3 => [f.x + f.u[0] * s - f.u[1] * t, y, f.z + f.u[1] * s + f.u[0] * t], e = f.e / 2 + 0.05, n = Math.max(1, Math.round((y1 - y0) / 0.3));
    for (const t of [-e, e]) for (let k = 0; k < n; k++) p.pan([P(-w, y0 + ((y1 - y0) * k) / n, t), P(w, y0 + ((y1 - y0) * k) / n, t), P(w, y0 + ((y1 - y0) * (k + 1)) / n, t), P(-w, y0 + ((y1 - y0) * (k + 1)) / n, t)], ton('pierre', f.id, k)); for (const s of [-w, w]) p.pan([P(s, y0, -e), P(s, y0, e), P(s, y1, e), P(s, y1, -e)], ton('pierre', f.id, 9));
    p.pan([P(-w, y1, -e), P(w, y1, -e), P(w, y1, e), P(-w, y1, e)], ton('pierre', f.id, 5)); if (f.haut < 0.25) p.pan([P(-w, 0.02 - f.haut, -f.B / 2), P(w, 0.02 - f.haut, -f.B / 2), P(w, 0.02 - f.haut, f.B / 2), P(-w, 0.02 - f.haut, f.B / 2)], ton('pierre', f.id, 7));
  }
  for (const l of b.linteaux) if (la.linteau[l.id] && b.d.baies[l.baie].n <= coupe) for (let k = 0; k < l.rondins; k++) { const t = (k - (l.rondins - 1) / 2) * 2 * ROND, y = l.y - 0.01 - (b.baisse[l.dessus[0]] ?? 0), Q = (s: number): P3 => [l.x + l.u[0] * s - l.u[1] * t, y, l.z + l.u[1] * s + l.u[0] * t]; rondin(p, Q(-0.7), Q(0.7), ROND * 1.05, l.id * 5 + k); }
  for (const o of b.poutres) if (la.poutre[o.id] && (b.d.couverts[o.c].n < coupe || (toits && b.d.couverts[o.c].n === coupe))) bois(p, b, o);
  b.d.escaliers.forEach((s, i) => { if (la.marche[i] && s.n <= coupe) marches(p, s, b.d.H); });
  if (b.pieds.some((f) => la.pied[f.id])) { const de = p.facettes.length; sol(p, b); if (couvert) for (let i = de; i < p.facettes.length; i++) { const f = p.facettes[i], q = p.points[f.a], r = p.points[f.c]; if (b.sousToit((q[0] + r[0]) / 2, (q[2] + r[2]) / 2, 1)) f.couleur = nuance(f.couleur, 0.62); } }
  return p;
}
function marches(p: Pliage, s: Batisse['d']['escaliers'][number], H: number): void {
  const n = Math.round(H / 0.2), L = H / ESCALIER.pente, [u, v] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as P2[])[s.cap], w = ESCALIER.large / 2, y0 = s.n * H + 0.02, P = (a: number, y: number, t: number): P3 => [s.x + u * a - v * t, y0 + y, s.z + v * a + u * t];
  for (let k = 0; k < n; k++) { const [a, c, y] = [(L * k) / n, (L * (k + 1)) / n, (H * (k + 1)) / n], q = nuance(SCIE[k % 3], 0.94 + 0.1 * h(k, 3)); p.pan([P(a - 0.02, y, -w), P(c, y, -w), P(c, y, w), P(a - 0.02, y, w)], q); p.pan([P(a, y - H / n, -w), P(a, y - H / n, w), P(a, y, w), P(a, y, -w)], nuance(q, 0.86)); }
  for (const t of [-w, w]) for (let k = 0; k < 4; k++) { const [a, c] = [(L * k) / 4, (L * (k + 1)) / 4]; p.pan([P(a, Math.max(0, (a * H) / L - 0.18), t), P(c, (c * H) / L - 0.18, t), P(c, (c * H) / L + 0.02, t), P(a, (a * H) / L + 0.02, t)], ton('bois', k, t > 0 ? 1 : 2)); }
}
/** Le sol aplani entre les murs, et les marches devant les portes. */
function sol(p: Pliage, b: Batisse): void {
  const q = b.interieur; for (let j = 0; j < q.p; j++) for (let i = 0; i < q.l; i++) { if (!q.la[j * q.l + i]) continue; let k = i; while (k < q.l && q.la[j * q.l + k] && k - i < 5) k++; const [a, c, d, e] = [q.x0 + i * q.pas, q.x0 + k * q.pas, q.z0 + j * q.pas, q.z0 + (j + 1) * q.pas]; p.pan([[a, 0.012, d], [c, 0.012, d], [c, 0.012, e], [a, 0.012, e]], nuance(SOL[(i + j) % 2], 0.95 + 0.1 * h(i, j))); i = k - 1; }
  b.d.baies.forEach((o, i) => {
    if (o.quoi !== 'porte' || o.n) return; const m = b.d.murs[murDe(b.d, o)]; if (!m) return; const L = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), u: P2 = [(m.b[0] - m.a[0]) / L, (m.b[1] - m.a[1]) / L], c = b.dans(o.x - u[1] * (m.e / 2 + 0.3), o.z + u[0] * (m.e / 2 + 0.3)) ? -1 : 1;
    for (let k = 1; k < 9; k++) { const P = (s: number, t: number, y: number): P3 => [o.x + u[0] * s - u[1] * c * (m.e / 2 + t), y, o.z + u[1] * s + u[0] * c * (m.e / 2 + t)], M = P(0, k * 0.32 + 0.16, 0), y = b.seuil(i, M[0], M[2]); if (y === null) break; const [t0, t1, y1] = [k * 0.32, (k + 1) * 0.32, y - 0.5]; p.pan([P(-0.55, t0, y), P(0.55, t0, y), P(0.55, t1, y), P(-0.55, t1, y)], ton('pierre', k, i)); p.pan([P(-0.55, t1, y1), P(0.55, t1, y1), P(0.55, t1, y), P(-0.55, t1, y)], ton('pierre', k, i + 3)); for (const s of [-0.55, 0.55]) p.pan([P(s, t0, y1), P(s, t1, y1), P(s, t1, y), P(s, t0, y)], ton('pierre', k, i + 5)); }
  });
}
/** Ce qui est tombé ou qui tombe. Un pan se brise en trois en touchant le sol : `casse` va de 0 à 1. */
export function tomber(b: Batisse, casse: (c: Corps) => number): Pliage {
  const p = new Pliage();
  for (const c of b.corps) {
    const [ax, az] = c.axe, [C, S] = [Math.cos(c.th), -Math.sin(c.th)], tour = (v: P3): P3 => { const d = v[0] * ax + v[2] * az, k: P3 = [-az * v[1], az * v[0] - ax * v[2], ax * v[1]]; return [c.p[0] + v[0] * C + k[0] * S + ax * d * (1 - C), c.p[1] + v[1] * C + k[1] * S, c.p[2] + v[2] * C + k[2] * S + az * d * (1 - C)]; };
    if (c.quoi === 'poutre') { const o = b.poutres[c.id], q = new Pliage(); bois(q, b, o, true); const m: P3 = [(o.a[0] + o.b[0]) / 2, o.a[1], (o.a[2] + o.b[2]) / 2]; p.ajouter(q, (v) => tour([v[0] - m[0], v[1] - m[1], v[2] - m[2]])); continue; }
    if (c.quoi === 'linteau') { const l = b.linteaux[c.id]; rondin(p, tour([-0.7 * l.u[0], 0, -0.7 * l.u[1]]), tour([0.7 * l.u[0], 0, 0.7 * l.u[1]]), ROND * 1.4, c.id); continue; }
    const o = b.pans[c.id], w = (o.s1 - o.s0) / 2, k = casse(c), [u, v] = o.u;
    for (let i = 0; i < 3; i++) {
      const s0 = -w + (2 * w * i) / 3, s1 = s0 + (2 * w) / 3, m = (s0 + s1) / 2, e = o.e / 2, a = k * (h(c.id, i) - 0.5) * 1.8, g = 1 - 0.18 * k, d: P3 = [k * 0.35 * (h(c.id, i + 4) - 0.5), -k * 0.07 * h(c.id, i + 7), k * 0.35 * (h(c.id, i + 9) - 0.5)];
      const V = (s: number, y: number, t: number): P3 => { const [q, r] = [(s - m) * g, y * g], [x, z] = [m + q * Math.cos(a) - r * Math.sin(a), q * Math.sin(a) + r * Math.cos(a)], n = tour([u * x - v * t * g, z, v * x + u * t * g]); return [n[0] + d[0], n[1] + d[1], n[2] + d[2]]; };
      const Q = [V(s0, -0.25, -e), V(s1, -0.25, -e), V(s1, 0.25, -e), V(s0, 0.25, -e), V(s0, -0.25, e), V(s1, -0.25, e), V(s1, 0.25, e), V(s0, 0.25, e)]; [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]].forEach((f, j) => p.pan(f.map((x) => Q[x]), ton(o.m, c.id * 3 + i, j)));
    }
  }
  return p;
}

