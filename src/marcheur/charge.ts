import type { Assise } from './assise';
import { APPAREILS, ASSISE, BAIES, dedans, ESCALIER, long, murDe, PENTE, surMur, type Appareil, type Maison, type P2, type Vrac } from './maison';

/**
 * La statique d'un bâtiment (VISION §7 ter, étape 5). Aucun affichage ici.
 * Un mur est fait de pans d'un demi-mètre. Chaque pan pèse sur ceux d'en dessous, jusqu'à la semelle, puis jusqu'au sol. Au-dessus d'un vide, la matière ne tient qu'en tirant, ou sur un linteau.
 * Un mur haut et mince se courbe ou bascule : sa hauteur utile compte ce qui le retient en haut (un plancher) et sur les côtés (un mur en retour), selon l'Eurocode 6 (5.5.1.2).
 * Rien ne casse sur commande : on change une charge, une pièce ou le sol, et le calcul décide. Le résultat suivant repart de ce qui reste.
 */
export type P3 = [number, number, number];
export interface Pan { id: number; mur: number; n: number; rang: number; col: number; s0: number; s1: number; y0: number; y1: number; x: number; z: number; u: P2; m: Appareil; e: number; masse: number; /** Les pans d'en dessous et la part qu'ils portent ; et ceux qui le touchent vraiment. */ sous: [number, number][]; droit: [number, number][]; vois: [number, number] }
/** Une solive ou une paire de chevrons, avec sa bande de planches et de terre. */
export interface Poutre { id: number; c: number; a: P3; b: P3; L: number; lin: number; large: number; quoi: 'solive' | 'chevron'; /** Ce qui porte ses bouts : un pan, ou des poutres voisines (chevêtre). */ bouts: [Bout, Bout]; bois: number; planche: number; terre: number }
type Bout = { pan: number } | { poutres: number[] };
export interface Linteau { id: number; baie: number; dessus: number[]; bouts: [number, number]; x: number; y: number; z: number; u: P2; e: number; rondins: number; masse: number }
/** Le pied d'une colonne de pans : sa semelle, et le soubassement qui rattrape la pente. */
export interface Pied { id: number; pan: number; x: number; z: number; u: P2; w: number; e: number; B: number; /** Hauteur de pierre entre la semelle et le plancher du bas. */ haut: number; masse: number }
export interface Corps { quoi: 'pan' | 'poutre' | 'linteau'; id: number; p: P3; v: P3; /** Autour de quel axe horizontal il tourne, de combien, et à quelle vitesse. */ axe: P2; th: number; w: number; pose: boolean; sur: number; gond: { o: P3; h: number; d: number; g: number } | null; masse: number }
export interface Charge { x: number; y: number; z: number; F: number }
export interface Terrain { /** Le sol nu, compté depuis le plancher du bas. */ sol(x: number, z: number): number; /** Ce que porte le sol ici, sous une semelle de largeur `B` enfoncée de `D`, chargée de `q`. */ assise(x: number, z: number, B: number, D: number, q: number): Assise }
export type Mode = 'ecrase' | 'flambe' | 'verse' | 'vide' | 'linteau' | 'poutre' | 'appui' | 'sol';
export interface Mal { mode: Mode; id: number; r: number }
const R = 0.068, W_ROND = (Math.PI * R ** 3) / 4, I_ROND = (Math.PI * R ** 4) / 4, LIN = 8, F_BOIS = 4.5e7, E_BOIS = 1e10, PAS_SOLIVE = 0.5, PLANCHES = 18.7, TERRASSE = 0.12;
export const ROND = R;
const AIR = 1.2;
/** Un terrain plat et dur : pour juger la maison seule. */
export const DUR: Terrain = { sol: () => 0, assise: () => ({ portance: Infinity, m: 'granite', tasse: 0 }) };

export class Batisse {
  readonly pans: Pan[] = []; readonly poutres: Poutre[] = []; readonly linteaux: Linteau[] = []; readonly pieds: Pied[] = []; readonly corps: Corps[] = [];
  /** Ce qui est en place : 1 ; ce qui manque ou est tombé : 0. */
  readonly la: { pan: Uint8Array; poutre: Uint8Array; linteau: Uint8Array; pied: Uint8Array; marche: Uint8Array };
  /** De combien chaque pied est descendu (m), et les pans fendus par un sol qui cède inégalement. */
  readonly enfonce: Float64Array; readonly fendu: Uint8Array; readonly baisse: Float64Array;
  readonly evenements: { quoi: Mode | 'bloc'; p: P3 }[] = [];
  version = 0; tombe = false; debut: Mode | null = null;
  readonly interieur: ReturnType<typeof dedans>;
  private rangs: number[][] = []; private joints: { mur: number; s: number; autre: number; t: number }[] = []; private colonne = new Map<string, number[]>();
  private tas = new Map<string, number>(); private attend = 0; private portances: { q: number; a: Assise }[] = [];
  /** Le dernier effort de chaque pan (part de ce qu'il supporte) : pour le montrer ou l'interroger. */
  effort: Float64Array; charges: Charge[] = []; private chocs: Charge[] = [];

  constructor(readonly d: Maison, readonly t: Terrain = DUR, public g = 9.81, plein = true) {
    this.interieur = dedans(d); this.monterMurs(); this.lier(); this.couvrir(); this.asseoir();
    const N = (n: number) => new Uint8Array(n).fill(plein ? 1 : 0);
    this.la = { pan: N(this.pans.length), poutre: N(this.poutres.length), linteau: N(this.linteaux.length), pied: N(this.pieds.length), marche: N(d.escaliers.length) };
    this.enfonce = new Float64Array(this.pieds.length); this.fendu = new Uint8Array(this.pans.length); this.baisse = new Float64Array(this.pans.length); this.effort = new Float64Array(this.pans.length);
  }

  // --- Du plan aux pans ---
  private monterMurs(): void {
    const { d } = this, H = Math.round(d.H / ASSISE);
    d.murs.forEach((m, i) => {
      const L = long(m), u: P2 = [(m.b[0] - m.a[0]) / L, (m.b[1] - m.a[1]) / L], bouts = [0, L];
      // Aux angles, un mur va jusqu'au bout et l'autre s'arrête contre lui.
      [m.a, m.b].forEach((P, k) => {
        let plus = 0; d.murs.forEach((o, j) => { if (j === i || o.n !== m.n) return; const q = surMur(o, P[0], P[1]); if (q.d > 0.03) return; const Lo = long(o), v: P2 = [(o.b[0] - o.a[0]) / Lo, (o.b[1] - o.a[1]) / Lo], croise = Math.abs(u[0] * v[1] - u[1] * v[0]); this.joints.push({ mur: i, s: k ? L : 0, autre: j, t: q.s }); if (croise < 0.2) return; const bout = q.s < 0.03 || q.s > Lo - 0.03; if (!bout) this.joints.push({ mur: j, s: q.s, autre: i, t: k ? L : 0 }); plus = bout && i < j ? Math.max(plus, o.e / 2) : -o.e / 2; });
        bouts[k] += k ? plus : -plus;
      });
      const T = d.baies.map((b, j) => ({ b, j })).filter(({ b }) => murDe(d, b) === i).map(({ b, j }) => { const s = surMur(m, b.x, b.z).s, w = BAIES[b.quoi].large / 2; return { j, s0: s - w, s1: s + w, bas: BAIES[b.quoi].bas / ASSISE, haut: BAIES[b.quoi].haut / ASSISE }; }).sort((a, b) => a.s0 - b.s0);
      const coupes = [bouts[0], ...T.flatMap((t) => [t.s0, t.s1]), bouts[1]], S: number[] = [bouts[0]];
      for (let k = 1; k < coupes.length; k++) { const l = coupes[k] - coupes[k - 1], n = Math.max(1, Math.round(l / 0.5)); if (l < 0.02) continue; for (let q = 1; q <= n; q++) S.push(coupes[k - 1] + (l * q) / n); }
      for (let r = 0; r < H; r++) {
        const rang: number[] = [];
        for (let c = 0; c + 1 < S.length; c++) {
          const s = (S[c] + S[c + 1]) / 2; if (T.some((t) => s > t.s0 && s < t.s1 && r >= t.bas && r < t.haut)) continue;
          const id = this.pans.length, y0 = m.n * d.H + r * ASSISE, avant = rang.length ? this.pans[rang[rang.length - 1]] : null, lie = avant?.col === c - 1;
          this.pans.push({ id, mur: i, n: m.n, rang: r, col: c, s0: S[c], s1: S[c + 1], y0, y1: y0 + ASSISE, x: m.a[0] + u[0] * s, z: m.a[1] + u[1] * s, u, m: m.m, e: m.e, masse: (S[c + 1] - S[c]) * ASSISE * m.e * APPAREILS[m.m].rho, sous: [], droit: [], vois: [lie ? avant!.id : -1, -1] }); if (lie) avant!.vois[1] = id;
          rang.push(id); const cle = `${i},${c}`; if (!this.colonne.has(cle)) this.colonne.set(cle, []); this.colonne.get(cle)!.push(id);
        }
        if (rang.length) this.rangs.push(rang);
      }
      for (const t of T) {
        const la = this.pans.filter((p) => p.mur === i), s = (t.s0 + t.s1) / 2, y = m.n * d.H + t.haut * ASSISE, cote = (e: number, k: 's0' | 's1') => la.find((p) => Math.abs(p.y1 - y) < 0.01 && Math.abs(p[k] - e) < 0.01)?.id ?? -1; if (!d.baies[t.j].linteau) continue;
        const n = Math.max(1, Math.round(m.e / (2 * R))); this.linteaux.push({ id: this.linteaux.length, baie: t.j, dessus: la.filter((p) => Math.abs(p.y0 - y) < 0.01 && p.s0 > t.s0 - 0.01 && p.s1 < t.s1 + 0.01).map((p) => p.id), bouts: [cote(t.s0, 's1'), cote(t.s1, 's0')], x: m.a[0] + u[0] * s, y: y + R, z: m.a[1] + u[1] * s, u, e: m.e, rondins: n, masse: n * LIN * (t.s1 - t.s0 + 0.4) });
      }
    });
    this.rangs.sort((a, b) => this.pans[b[0]].y0 - this.pans[a[0]].y0);
  }
  /** Qui porte qui : une charge s'étale un peu d'un pan à l'autre en descendant. */
  private lier(): void {
    const { pans, d } = this, par = new Map<number, Pan[]>(); for (const p of pans) { const k = Math.round(p.y1 / ASSISE); if (!par.has(k)) par.set(k, []); par.get(k)!.push(p); }
    for (const p of pans) for (const q of par.get(Math.round(p.y0 / ASSISE)) ?? []) {
      let [a, b] = [q.s0, q.s1];
      if (q.mur !== p.mur) { const m = d.murs[p.mur], o = d.murs[q.mur], P = (s: number): P2 => [o.a[0] + q.u[0] * s, o.a[1] + q.u[1] * s]; if (q.n === p.n || Math.abs(p.u[0] * q.u[1] - p.u[1] * q.u[0]) > 0.05) continue; const S = [P(q.s0), P(q.s1)].map(([x, z]) => ({ s: (x - m.a[0]) * p.u[0] + (z - m.a[1]) * p.u[1], d: Math.abs((x - m.a[0]) * p.u[1] - (z - m.a[1]) * p.u[0]) })); if (S.some((x) => x.d > 0.15)) continue; [a, b] = [Math.min(S[0].s, S[1].s), Math.max(S[0].s, S[1].s)]; }
      const net = Math.min(b, p.s1) - Math.max(a, p.s0), large = Math.min(b, p.s1 + 0.12) - Math.max(a, p.s0 - 0.12); if (net > 0.01) p.droit.push([q.id, net / (p.s1 - p.s0)]); if (large > 0.01) p.sous.push([q.id, large]);
    }
  }
  /** Les solives et les chevrons, posés sur les murs qu'ils croisent. */
  private couvrir(): void {
    const { d } = this;
    d.couverts.forEach((c, k) => {
      // Les bois vont au plus court.
      const enX = c.x1 - c.x0 <= c.z1 - c.z0, y = (c.n + 1) * d.H, [p0, p1, q0, q1] = enX ? [c.x0, c.x1, c.z0, c.z1] : [c.z0, c.z1, c.x0, c.x1], n = Math.max(1, Math.round((q1 - q0) / PAS_SOLIVE)), w = (q1 - q0) / n, P = (p: number, q: number, h = y - R): P3 => (enX ? [p, h, q] : [q, h, p]);
      const trous = c.quoi === 'plancher' ? d.escaliers.filter((s) => s.n === c.n).map((s) => { const t = tremie(s, d.H); return enX ? [t.x0, t.x1, t.z0, t.z1] : [t.z0, t.z1, t.x0, t.x1]; }) : [], chevetres: { i: number; k: 0 | 1; q: number }[] = [], pleines: { id: number; q: number }[] = [];
      for (let i = 0; i < n; i++) {
        const q = q0 + (i + 0.5) * w, stations = this.appuis(c, enX, q, p0, p1, y), lin = LIN + w * (PLANCHES + (c.quoi === 'terrasse' ? TERRASSE * TERRE : 0));
        const poser = (a: number, b: number, A: Bout, B: Bout): number => { const id = this.poutres.length; this.poutres.push({ id, c: k, a: P(a, q), b: P(b, q), L: b - a, lin, large: w, quoi: 'solive', bouts: [A, B], bois: LIN * (b - a), planche: PLANCHES * w * (b - a), terre: c.quoi === 'terrasse' ? TERRASSE * TERRE * w * (b - a) : 0 }); return id; };
        if (c.quoi === 'pente') { const L = p1 - p0, id = this.poutres.length, bois = LIN * (L / Math.cos(Math.atan(PENTE)) + (c.entrait ? L : 0)), planche = (PLANCHES * w * L) / Math.cos(Math.atan(PENTE)) + (i === 0 || i === n - 1 ? (PLANCHES * L * L * PENTE) / 4 : 0); this.poutres.push({ id, c: k, a: P(p0, q), b: P(p1, q), L, lin: (bois + planche) / L, large: w, quoi: 'chevron', bouts: [{ pan: stations[0].pan }, { pan: stations[stations.length - 1].pan }], bois, planche, terre: 0 }); continue; }
        const t = trous.find((o) => q > o[2] - 0.05 && q < o[3] + 0.05);
        for (let s = 0; s + 1 < stations.length; s++) {
          const [A, B] = [stations[s], stations[s + 1]];
          if (t && t[0] < B.p - 0.02 && t[1] > A.p + 0.02) { if (t[0] > A.p + 0.3) chevetres.push({ i: poser(A.p, t[0], { pan: A.pan }, { poutres: [] }), k: 1, q }); if (t[1] < B.p - 0.3) chevetres.push({ i: poser(t[1], B.p, { poutres: [] }, { pan: B.pan }), k: 0, q }); }
          else pleines.push({ id: poser(A.p, B.p, { pan: A.pan }, { pan: B.pan }), q });
        }
      }
      // Une solive coupée par l'escalier s'accroche à ses voisines entières, ou au mur tout proche.
      for (const e of chevetres) { const p = this.poutres[e.i], X = e.k ? p.b : p.a, avant = pleines.filter((x) => x.q < e.q).sort((a, b) => b.q - a.q)[0], apres = pleines.filter((x) => x.q > e.q).sort((a, b) => a.q - b.q)[0], pres = this.pans.find((o) => Math.abs(o.y1 - y) < 0.01 && Math.hypot(o.x - X[0], o.z - X[2]) < 0.75); p.bouts[e.k] = pres && !(avant && apres) ? { pan: pres.id } : { poutres: [avant, apres].filter(Boolean).map((x) => x.id) }; }
    });
  }
  /** Les murs que croise la ligne d'une solive, et le pan qui la recevra ; aux deux bouts, `-1` s'il n'y a rien. */
  private appuis(c: Maison['couverts'][number], enX: boolean, q: number, p0: number, p1: number, y: number): { p: number; pan: number }[] {
    const r: { p: number; pan: number; d: number }[] = [];
    // À l'angle, la solive s'appuie sur le dernier pan du mur.
    for (const o of this.pans) if (o.n === c.n && Math.abs(o.y1 - y) < 0.01 && Math.abs(enX ? o.u[1] : o.u[0]) > 0.7) {
      const [op, oq] = enX ? [o.x, o.z] : [o.z, o.x], d = Math.max(0, Math.abs(oq - q) - (o.s1 - o.s0) / 2); if (d > 0.5 || op < p0 - 0.3 || op > p1 + 0.3) continue;
      const v = r.find((x) => Math.abs(x.p - op) < 0.3); if (!v) r.push({ p: op, pan: o.id, d }); else if (d < v.d) Object.assign(v, { p: op, pan: o.id, d });
    }
    r.sort((a, b) => a.p - b.p); if (!r.length || r[0].p > p0 + 0.35) r.unshift({ p: p0, pan: -1, d: 0 }); if (r[r.length - 1].p < p1 - 0.35) r.push({ p: p1, pan: -1, d: 0 }); return r;
  }
  /** Chaque colonne du bas reçoit son pied : la semelle suit le terrain, marche par marche. */
  private asseoir(): void {
    const { d, t } = this;
    for (const p of this.pans) if (p.n === 0 && p.rang === 0) { const w = p.s1 - p.s0, l = w / 2, S = [-l, 0, l].flatMap((s) => [-1, 1].map((c) => t.sol(p.x + p.u[0] * s - p.u[1] * c * p.e * 0.5, p.z + p.u[1] * s + p.u[0] * c * p.e * 0.5))), bas = Math.min(0, ...S), B = Math.max(p.e, d.large); this.pieds.push({ id: this.pieds.length, pan: p.id, x: p.x, z: p.z, u: p.u, w, e: p.e, B, haut: -bas, masse: w * (d.fond * B - bas * p.e) * APPAREILS.pierre.rho }); }
  }

  // --- Ce que tout cela demande ---
  /** L'ordre du chantier : les semelles, puis les murs assise par assise, les linteaux, les bois. */
  etapes(): { quoi: 'pied' | 'pan' | 'linteau' | 'poutre' | 'marche'; id: number; kg: Partial<Record<Vrac, number>> }[] {
    const r: ReturnType<Batisse['etapes']> = this.pieds.filter((p) => p.masse > 1).map((p) => ({ quoi: 'pied', id: p.id, kg: { pierre: p.masse } }));
    for (let k = 0; k < this.d.H / ASSISE * 3 + 1; k++) {
      const y = k * ASSISE; for (const l of this.linteaux) if (Math.abs(l.y - R - y) < 0.01) r.push({ quoi: 'linteau', id: l.id, kg: { bois: l.masse } });
      for (const p of this.pans) if (Math.abs(p.y0 - y) < 0.01) r.push({ quoi: 'pan', id: p.id, kg: { [p.m]: p.masse } });
      for (const p of this.poutres) if (Math.abs(p.a[1] + R - y - ASSISE) < 0.01) r.push({ quoi: 'poutre', id: p.id, kg: { bois: p.bois, planche: p.planche, ...(p.terre ? { terre: p.terre } : {}) } });
      this.d.escaliers.forEach((s, id) => { if (Math.abs((s.n + 1) * this.d.H - y - ASSISE) < 0.01) r.push({ quoi: 'marche', id, kg: { planche: 28 * this.d.H } }); });
    }
    return r;
  }
  besoins(): Partial<Record<Vrac, number>> { const r: Partial<Record<Vrac, number>> = {}; for (const e of this.etapes()) for (const [m, k] of Object.entries(e.kg) as [Vrac, number][]) r[m] = (r[m] ?? 0) + k; return r; }
  get masse(): number { return Object.values(this.besoins()).reduce((a, b) => a + b, 0); }

  // --- L'équilibre, à cet instant ---
  /** `vent` : pression du vent (Pa) ; `foule` : ce que l'on pose sur les planchers (kg/m²). Rend tout ce qui dépasse sa résistance, le pire d'abord. */
  equilibre(vent = 0, foule = 0, charges: readonly Charge[] = this.charges): { maux: Mal[]; pire: Mal | null } {
    const { pans, poutres, la, g } = this, N = new Float64Array(pans.length), maux: Mal[] = [], poussee = new Float64Array(pans.length), retenus = new Uint8Array(pans.length); this.effort.fill(0);
    let pire: Mal | null = null; const mal = (mode: Mode, id: number, r: number) => { const m = { mode, id, r }; if (r > 1) maux.push(m); if (!pire || r > pire.r) pire = m; };
    for (const p of pans) if (la.pan[p.id]) N[p.id] = p.masse * g;
    // Les bois : ceux que l'escalier coupe d'abord, puis ceux qui les portent.
    const plus = new Map<number, { t: number; F: number }[]>(), points = charges.map((q) => ({ q, id: this.solive(q.x, q.z, q.y)?.id ?? -1 }));
    for (const p of [...poutres].sort((a, b) => Number('pan' in a.bouts[0] && 'pan' in a.bouts[1]) - Number('pan' in b.bouts[0] && 'pan' in b.bouts[1]))) {
      if (!la.poutre[p.id]) continue;
      const marche = this.d.couverts[p.c].quoi !== 'pente', q = p.lin * g + (marche ? foule * g * p.large : 0), P = [...(plus.get(p.id) ?? []), ...points.filter((o) => o.id === p.id).map((o) => ({ t: this.lelong(p, o.q.x, o.q.z), F: o.q.F }))];
      const Q = q * p.L, Rb = Q / 2 + P.reduce((s, o) => s + o.F * o.t, 0), Ra = Q + P.reduce((s, o) => s + o.F, 0) - Rb;
      if (p.quoi === 'solive') { let M = (q * p.L ** 2) / 8; for (const o of P) M += o.F * p.L * o.t * (1 - o.t); mal('poutre', p.id, M / (F_BOIS * W_ROND)); }
      // Deux chevrons s'appuient l'un sur l'autre : leurs pieds poussent les murs dehors, sauf si l'entrait les relie.
      else { const T = Q / (4 * PENTE); if (this.d.couverts[p.c].entrait) mal('poutre', p.id, T / (F_BOIS * 0.6 * Math.PI * R * R)); else for (const b of p.bouts) if ('pan' in b && b.pan >= 0) poussee[b.pan] += T; }
      ([[p.bouts[0], Ra], [p.bouts[1], Rb]] as const).forEach(([b, F]) => {
        if ('pan' in b) { if (b.pan < 0 || !la.pan[b.pan]) mal('appui', p.id, 50); else { N[b.pan] += F; if (p.quoi === 'solive' || this.d.couverts[p.c].entrait) retenus[b.pan] = 1; } }
        else { const V = b.poutres.filter((i) => la.poutre[i]); if (!V.length) mal('appui', p.id, 50); const X = b === p.bouts[0] ? p.a : p.b; for (const i of V) { if (!plus.has(i)) plus.set(i, []); plus.get(i)!.push({ t: this.lelong(poutres[i], X[0], X[2]), F: F / V.length }); } }
      });
    }
    // Les murs, d'en haut vers le bas.
    const porte = (p: Pan) => (p.n === 0 && p.rang === 0 ? this.pied(p.id) : p.droit.reduce((s, [i, k]) => s + (la.pan[i] ? k : 0), 0)) >= 0.45;
    for (const rang of this.rangs) {
      const V = rang.filter((i) => la.pan[i]), tient = new Map(V.map((i) => [i, porte(pans[i])])), /** Au-dessus d'un vide, leur charge est déjà partie sur les côtés. */ passe = new Set<number>();
      for (let k = 0; k < V.length; k++) {
        if (tient.get(V[k])) continue; const run = [V[k]]; while (pans[run[run.length - 1]].vois[1] === V[k + 1] && V[k + 1] !== undefined && !tient.get(V[k + 1])) run.push(V[++k]); for (const i of run) passe.add(i);
        const [g0, d0] = [pans[run[0]].vois[0], pans[run[run.length - 1]].vois[1]], ok = (i: number) => i >= 0 && !!la.pan[i], F = run.reduce((s, i) => s + N[i], 0), L = run.reduce((s, i) => s + pans[i].s1 - pans[i].s0, 0);
        const l = this.linteaux.find((x) => la.linteau[x.id] && run.every((i) => x.dessus.includes(i)));
        if (l) { if (l.bouts.some((b) => !ok(b))) mal('linteau', l.id, 50); else { mal('linteau', l.id, ((F + l.masse * g) * L) / 8 / (F_BOIS * W_ROND * l.rondins)); for (const b of l.bouts) N[b] += (F + l.masse * g) / 2; continue; } }
        const [G, D] = [ok(g0), ok(d0)], h = Math.min(...run.map((i) => this.audessus(i))), q = APPAREILS[pans[run[0]].m], ft = q.ft * (run.some((i) => this.fendu[i]) ? 0.2 : 1), M = G && D ? (F * L) / 8 : (F * L) / 2;
        mal('vide', run[0], G || D ? M / ((ft * pans[run[0]].e * h * h) / 6) : 60); if (G) N[g0] += D ? F / 2 : F; if (D) N[d0] += G ? F / 2 : F;
        for (const i of run) this.effort[i] = 1;
      }
      for (const i of V) {
        if (passe.has(i)) continue; const p = pans[i], q = APPAREILS[p.m], w = p.s1 - p.s0, r = N[i] / (w * p.e * q.fc); this.effort[i] = Math.max(this.effort[i], r); mal('ecrase', i, r);
        if (p.rang === 0) this.debout(p, N[i], vent, poussee, retenus, mal);
        const S = p.sous.filter(([j]) => la.pan[j]), T = S.reduce((s, [, k]) => s + k, 0); for (const [j, k] of S) N[j] += (N[i] * k) / T;
      }
    }
    for (const p of this.pieds) if (la.pan[p.pan] && la.pied[p.id]) { const q = (N[p.pan] + p.masse * g) / (p.w * p.B), a = this.porter(p, q); this.portances[p.id] = { q, a }; mal('sol', p.id, q / a.portance); }
    maux.sort((a, b) => b.r - a.r); return { maux, pire };
  }
  /** Un mur debout : écrasé, courbé, ou couché par ce qui le pousse. */
  private debout(p: Pan, N: number, vent: number, poussee: Float64Array, retenus: Uint8Array, mal: (m: Mode, i: number, r: number) => void): void {
    const q = APPAREILS[p.m], w = p.s1 - p.s0; let [h, tenu, T, i] = [0, false, 0, p.id];
    // Jusqu'où monte-t-il sans être retenu ? Un plancher le tient ; sinon l'étage du dessus s'ajoute.
    for (let k = 0; k < 40; k++) { h += ASSISE; const o = this.pans[i]; T += poussee[i]; if (retenus[i] || (Math.abs(o.y1 / this.d.H - Math.round(o.y1 / this.d.H)) < 1e-6 && this.longe(o))) { tenu = true; break; } const s = this.pans.find((x) => this.la.pan[x.id] && Math.abs(x.y0 - o.y1) < 0.01 && x.droit.some(([j]) => j === i)); if (!s) break; i = s.id; }
    let hef = tenu ? h : 2 * h; const base = hef, [a, b] = this.retours(p);
    if (a < 30 * p.e && b < 30 * p.e) hef /= 1 + (hef / Math.max(0.3, a + b)) ** 2; else { const l = Math.min(a, b); if (l < 15 * p.e) hef /= 1 + (hef / (3 * Math.max(0.15, l))) ** 2; }
    const par = N / w, M = (vent * hef * hef) / 8 + (T / w) * h * (tenu ? 0 : (hef / base) ** 2), ft = q.ft * (this.fendu[p.id] ? 0.2 : 1), exc = 0.05 * p.e + Math.max(0, M - (ft * p.e * p.e) / 6) / Math.max(1, par), utile = Math.max(0, 1 - (2 * exc) / p.e);
    // Ce qui reste de l'épaisseur travaille seul : la charge critique d'Euler sur cette part.
    const cap = Math.min(q.fc * p.e * utile, (Math.PI ** 2 * q.E * (p.e * utile) ** 3) / (12 * hef * hef)), r = par / Math.max(1e-6, cap), mode: Mode = exc > 0.12 * p.e ? 'verse' : 'flambe'; if (utile <= 0) mal('verse', p.id, 1 + (2 * exc) / p.e); else mal(mode, p.id, r);
  }
  /** Le bord d'un plancher court-il le long de ce pan, à sa hauteur ? */
  private longe(o: Pan): boolean { return this.poutres.some((p) => this.la.poutre[p.id] && Math.abs(p.a[1] + R - o.y1) < 0.05 && (p.quoi === 'solive' || this.d.couverts[p.c].entrait) && Math.min(...[p.a, p.b, [(p.a[0] + p.b[0]) / 2, 0, (p.a[2] + p.b[2]) / 2] as P3].map((x) => Math.hypot(x[0] - o.x, x[2] - o.z))) < 0.5 + p.L / 4 && this.contre(p, o) < 0.5); }
  private contre(p: Poutre, o: Pan): number { const t = this.lelong(p, o.x, o.z); return Math.hypot(p.a[0] + (p.b[0] - p.a[0]) * t - o.x, p.a[2] + (p.b[2] - p.a[2]) * t - o.z); }
  /** À quelle distance, de chaque côté, un mur en retour encore debout le retient. */
  private retours(p: Pan): [number, number] {
    const s = (p.s0 + p.s1) / 2; let [a, b] = [Infinity, Infinity];
    for (const j of this.joints) if (j.mur === p.mur) { const o = this.d.murs[j.autre], L = long(o), v: P2 = [(o.b[0] - o.a[0]) / L, (o.b[1] - o.a[1]) / L]; if (Math.abs(p.u[0] * v[1] - p.u[1] * v[0]) < 0.3) continue; const vit = this.pans.some((x) => x.mur === j.autre && this.la.pan[x.id] && x.rang >= 2 && Math.abs((x.s0 + x.s1) / 2 - j.t) < 0.9); if (!vit) continue; if (j.s <= s) a = Math.min(a, s - j.s); else b = Math.min(b, j.s - s); }
    return [a, b];
  }
  private audessus(i: number): number { let h = 0, o: number | undefined = i; for (let k = 0; k < 20 && o !== undefined; k++) { h += ASSISE; const p: Pan = this.pans[o]; o = this.colonne.get(`${p.mur},${p.col}`)?.find((x) => this.la.pan[x] && this.pans[x].rang === p.rang + 1); } return h; }
  private pied(pan: number): number { const p = this.pieds.find((q) => q.pan === pan); return p && this.la.pied[p.id] && this.t.sol(p.x, p.z) > -p.haut - this.d.fond - 0.1 - this.enfonce[p.id] ? 1 : 0; }
  private porter(p: Pied, q: number): Assise { const v = this.portances[p.id]; return v && Math.abs(v.q - q) < 0.02 * q ? v.a : this.t.assise(p.x, p.z, p.B, this.d.fond + this.enfonce[p.id], q); }
  /** Le sol a changé, ou la pluie l'a amolli. */
  relire(): void { this.portances = []; this.attend = 0; }
  /** Ce que le sol porte sous le pied le plus chargé : pour le dire. */
  get auSol(): { q: number; a: Assise } | null { let r: { q: number; a: Assise } | null = null; for (const v of this.portances) if (v && (!r || v.q / v.a.portance > r.q / r.a.portance)) r = v; return r; }

  // --- Les planchers sous les pas ---
  private lelong(p: Poutre, x: number, z: number): number { const [u, w] = [p.b[0] - p.a[0], p.b[2] - p.a[2]]; return Math.min(1, Math.max(0, ((x - p.a[0]) * u + (z - p.a[2]) * w) / (u * u + w * w || 1))); }
  /** La solive sous ce point, à portée de `y`. */
  solive(x: number, z: number, y: number): Poutre | null {
    let r: Poutre | null = null; for (const p of this.poutres) if (this.la.poutre[p.id] && p.quoi === 'solive' && p.a[1] < y + 0.35 && (!r || p.a[1] > r.a[1])) { const enX = Math.abs(p.b[0] - p.a[0]) > Math.abs(p.b[2] - p.a[2]), [s, t] = enX ? [x, z] : [z, x], [a, b, q] = enX ? [p.a[0], p.b[0], p.a[2]] : [p.a[2], p.b[2], p.a[0]]; if (s > Math.min(a, b) - 0.15 && s < Math.max(a, b) + 0.15 && Math.abs(t - q) <= p.large / 2 + 0.01) r = p; } return r;
  }
  /** La hauteur du plancher, de l'escalier ou du sol aplani sous ce point, jusqu'à `y` ; `null` : rien. */
  dessus(x: number, z: number, y: number): number | null {
    let r: number | null = null; const met = (h: number) => { if (h <= y && (r === null || h > r)) r = h; };
    this.d.escaliers.forEach((s, i) => { if (!this.la.marche[i]) return; const { a, t } = surMarche(s, x, z), L = this.d.H / ESCALIER.pente; if (Math.abs(t) < ESCALIER.large / 2 && a > -0.1 && a < L + 0.15) met(s.n * this.d.H + Math.min(this.d.H, Math.max(0, a) * ESCALIER.pente) + 0.03); });
    for (const p of this.poutres) if (this.la.poutre[p.id] && p.quoi === 'solive') { const h = p.a[1] + R + 0.03 + (p.terre ? TERRASSE : 0); if (h <= y && (r === null || h > r) && this.solive(x, z, p.a[1])?.id === p.id) met(h); }
    if (this.dans(x, z)) met(0); else for (const [i, b] of this.d.baies.entries()) if (b.quoi === 'porte' && b.n === 0) { const h = this.seuil(i, x, z); if (h !== null) met(h); }
    return r;
  }
  /** Ce point est-il entre les murs du bas ? */
  dans(x: number, z: number): boolean { const q = this.interieur, i = Math.floor((x - q.x0) / q.pas), j = Math.floor((z - q.z0) / q.pas); return i >= 0 && j >= 0 && i < q.l && j < q.p && q.la[j * q.l + i] >= 1 && this.pieds.some((p) => this.la.pied[p.id]); }
  /** Des marches de terre et de pierre devant une porte au-dessus du terrain. */
  seuil(baie: number, x: number, z: number): number | null {
    const b = this.d.baies[baie], m = this.d.murs[murDe(this.d, b)]; if (!m) return null; const L = long(m), u: P2 = [(m.b[0] - m.a[0]) / L, (m.b[1] - m.a[1]) / L], n: P2 = [-u[1], u[0]], c = this.dans(b.x + n[0] * (m.e / 2 + 0.3), b.z + n[1] * (m.e / 2 + 0.3)) ? -1 : 1;
    const [dx, dz] = [x - b.x, z - b.z], s = dx * u[0] + dz * u[1], t = (dx * n[0] + dz * n[1]) * c - m.e / 2; if (Math.abs(s) > 0.55 || t < -m.e || t > 3) return null;
    const h = Math.min(0, -Math.floor(Math.max(0, t) / 0.32) * 0.2); return h > this.t.sol(x, z) ? h : null;
  }

  /** Les colonnes de pans d'un mur, d'un bout à l'autre. */
  pansDe(mur: number): number[][] { return (this.colonnesDe[mur] ??= [...this.colonne].filter(([k]) => +k.split(',')[0] === mur).map(([, v]) => v).sort((a, b) => this.pans[a[0]].s0 - this.pans[b[0]].s0)); }
  private colonnesDe: number[][][] = [];
  /** Un mur ou un plancher occupe-t-il ce point, à `marge` près ? */
  plein(x: number, y: number, z: number, marge = 0): boolean {
    for (const p of this.pans) if (this.la.pan[p.id] && y > p.y0 - marge && y < p.y1 + marge) { const [dx, dz] = [x - p.x, z - p.z]; if (Math.abs(dx * p.u[1] - dz * p.u[0]) < p.e / 2 + marge && Math.abs(dx * p.u[0] + dz * p.u[1]) < (p.s1 - p.s0) / 2 + marge) return true; }
    for (const p of this.poutres) if (this.la.poutre[p.id]) { const t = this.lelong(p, x, z), d = Math.hypot(p.a[0] + (p.b[0] - p.a[0]) * t - x, p.a[2] + (p.b[2] - p.a[2]) * t - z); if (d > p.large / 2 + marge) continue; const h = p.quoi === 'chevron' ? Math.min(t, 1 - t) * p.L * PENTE : 0; if (y > p.a[1] + h - R - marge && y < p.a[1] + h + 0.22 + marge) return true; }
    return false;
  }
  /** Un toit ou un plancher au-dessus de ce point ? */
  sousToit(x: number, z: number, y: number): boolean { return this.poutres.some((p) => { if (!this.la.poutre[p.id] || p.a[1] < y - 0.2) return false; const t = this.lelong(p, x, z); return Math.hypot(p.a[0] + (p.b[0] - p.a[0]) * t - x, p.a[2] + (p.b[2] - p.a[2]) * t - z) < p.large / 2 + 0.02; }); }
  /** Le haut des gravats sous ce point, s'il y en a. */
  gravats(x: number, z: number): number | null { return this.tas.has(this.cle(x, z)) ? this.monceau(x, z) : null; }
  get monceaux(): [number, number, number][] { return [...this.tas.keys()].map((k) => { const [i, j] = k.split(',').map(Number), [x, z] = [(i + 0.5) * 0.5, (j + 0.5) * 0.5]; return [x, z, this.monceau(x, z)]; }); }
  /** On emporte ce qui est à terre. */
  ramasser(c: Corps): void { const i = this.corps.indexOf(c); if (i < 0) return; this.corps.splice(i, 1); if (c.quoi !== 'pan') return; const p = this.pans[c.id], k = this.cle(c.p[0], c.p[2]), h = (this.tas.get(k) ?? 0) - ((p.s1 - p.s0) * ASSISE * p.e * 0.8) / 0.25; if (h > 0.02) this.tas.set(k, h); else this.tas.delete(k); }

  // --- Le temps : ce qui cède, ce qui tombe ---
  get calme(): boolean { return this.corps.every((c) => c.pose); }
  avancer(dt: number, vent: number, sens: P2, charges: Charge[]): void {
    this.charges = [...charges, ...this.corps.filter((c) => c.pose && c.sur >= 0).map((c) => ({ x: c.p[0], y: c.p[1], z: c.p[2], F: c.masse * this.g }))];
    if ((this.attend -= dt) <= 0) {
      this.attend = this.tombe ? 0.07 : 0.25; const { maux } = this.equilibre(vent, 0, [...this.charges, ...this.chocs]); this.chocs = [];
      const pire = maux.find((m) => m.mode !== 'sol') ?? null;
      for (const m of maux) if (m.mode === 'sol') { this.enfonce[m.id] = Math.min(0.9, this.enfonce[m.id] + 0.006 * Math.min(5, m.r)); this.portances.length = 0; this.version++; if (!this.debut) this.arriver('sol', this.pans[this.pieds[m.id].pan]); }
      this.tasser(); if (pire) this.rompre(pire, sens, maux);
    }
    this.choir(dt);
  }
  /** Le sol s'enfonce sous chaque pied ; là où deux voisins ne descendent pas pareil, le mur se fend. */
  private tasser(): void {
    const D = new Float64Array(this.pans.length); for (const p of this.pieds) { const v = this.portances[p.id]; D[p.pan] = this.enfonce[p.id] + (v ? v.a.tasse : 0); }
    for (let k = this.rangs.length - 1; k >= 0; k--) for (const i of this.rangs[k]) { const p = this.pans[i], S = p.sous.filter(([j]) => this.la.pan[j]), T = S.reduce((s, [, w]) => s + w, 0); if (T) D[i] = S.reduce((s, [j, w]) => s + (D[j] * w) / T, 0); else if (p.rang || p.n) D[i] = Math.max(0, ...p.vois.filter((j) => j >= 0).map((j) => D[j])); }
    // Skempton et MacDonald : un mur se fend au-delà d'un trois-centième, sa structure souffre au-delà d'un cent-cinquantième.
    let bouge = false; for (const p of this.pans) { const v = p.vois[1]; if (v >= 0 && this.la.pan[p.id] && this.la.pan[v] && Math.abs(D[v] - D[p.id]) / ((this.pans[v].s1 + this.pans[v].s0 - p.s0 - p.s1) / 2) > 1 / 150) { if (!this.fendu[p.id]) bouge = true; this.fendu[p.id] = this.fendu[v] = 1; } if (Math.abs(D[p.id] - this.baisse[p.id]) > 5e-4) { this.baisse[p.id] = D[p.id]; bouge = true; } }
    if (bouge) this.version++;
  }
  private arriver(quoi: Mode | 'bloc', p: { x: number; z: number; y0: number }): void { if (quoi !== 'bloc') this.debut ??= quoi; this.evenements.push({ quoi, p: [p.x, p.y0, p.z] }); }
  private rompre(m: Mal, sens: P2, maux: Mal[]): void {
    this.tombe = true; this.version++;
    if (m.mode === 'poutre' || m.mode === 'appui') { this.arriver(m.mode, { x: this.poutres[m.id].a[0], z: this.poutres[m.id].a[2], y0: this.poutres[m.id].a[1] }); this.lacherPoutre(m.id); return; }
    if (m.mode === 'linteau') { const l = this.linteaux[m.id]; this.la.linteau[m.id] = 0; this.arriver('linteau', { x: l.x, z: l.z, y0: l.y }); this.lacher('linteau', m.id, [l.x, l.y, l.z], l.masse, l.u); return; }
    const p = this.pans[m.id]; this.arriver(m.mode, p);
    if (m.mode === 'vide') { for (const i of [p.id, ...maux.filter((x) => x.mode === 'vide' && x.id !== p.id).map((x) => x.id)]) { let k = i; while (k >= 0 && this.la.pan[k] && this.effort[k] >= 1) { this.lacherPan(k); k = this.pans[k].vois[1]; } } return; }
    if (m.mode === 'ecrase') { this.lacherPan(p.id); return; }
    // Il bascule d'une pièce autour de son pied, avec tout ce qui cède autour et tout ce qu'il porte.
    const cede = new Set(maux.filter((x) => (x.mode === 'verse' || x.mode === 'flambe') && this.pans[x.id].mur === p.mur).map((x) => x.id)); cede.add(p.id);
    const n: P2 = [-p.u[1], p.u[0]], vers = this.versOu(p, sens, n), pris: number[] = []; for (const o of this.pans) if (this.la.pan[o.id] && o.y0 >= p.y0 - 0.01 && [...cede].some((i) => this.audessusDe(this.pans[i], o))) pris.push(o.id);
    for (const i of pris) { const o = this.pans[i]; this.lacherPan(i); const c = this.corps[this.corps.length - 1], h = (o.y0 + o.y1) / 2 - p.y0; c.axe = [p.u[0] * -vers, p.u[1] * -vers]; c.w = 0.12; c.gond = { o: [o.x + (n[0] * vers * o.e) / 2, p.y0, o.z + (n[1] * vers * o.e) / 2], h, d: -o.e / 2, g: 1.5 * this.g / Math.max(1, ...pris.map((j) => this.pans[j].y1 - p.y0)) }; }
  }
  private audessusDe(p: Pan, o: Pan): boolean { if (Math.abs(p.u[0] * o.u[1] - p.u[1] * o.u[0]) > 0.05) return false; const [dx, dz] = [o.x - p.x, o.z - p.z]; return Math.abs(dx * p.u[1] - dz * p.u[0]) < 0.2 && Math.abs(dx * p.u[0] + dz * p.u[1]) < (p.s1 - p.s0) / 2 + 0.05; }
  /** De quel côté il se couche : dehors si le toit le pousse, sinon avec le vent. */
  private versOu(p: Pan, sens: P2, n: P2): 1 | -1 { const v = sens[0] * n[0] + sens[1] * n[1]; if (this.d.couverts.some((c) => c.quoi === 'pente' && !c.entrait) || Math.abs(v) < 0.15) return this.dans(p.x + n[0] * (p.e / 2 + 0.3), p.z + n[1] * (p.e / 2 + 0.3)) ? -1 : 1; return v > 0 ? 1 : -1; }
  private lacher(quoi: Corps['quoi'], id: number, p: P3, masse: number, u: P2): void { const h = Math.sin(id * 12.9898 + 4.1) * 43758.5453, a = h - Math.floor(h); this.corps.push({ quoi, id, p, v: [(a - 0.5) * 0.25, 0, (0.5 - a) * 0.25], axe: u, th: 0, w: (a - 0.5) * 1.2, pose: false, sur: -1, gond: null, masse }); }
  private lacherPan(i: number): void { if (!this.la.pan[i]) return; const p = this.pans[i]; this.la.pan[i] = 0; this.lacher('pan', i, [p.x, (p.y0 + p.y1) / 2 - this.baisse[i], p.z], p.masse, p.u); }
  private lacherPoutre(i: number): void {
    const p = this.poutres[i]; if (!this.la.poutre[i]) return; this.la.poutre[i] = 0; const u: P2 = [(p.b[0] - p.a[0]) / p.L, (p.b[2] - p.a[2]) / p.L]; this.lacher('poutre', i, [(p.a[0] + p.b[0]) / 2, p.a[1], (p.a[2] + p.b[2]) / 2], p.lin * p.L, u);
    for (const c of this.corps) if (c.sur === i) { c.sur = -1; c.pose = false; }
    this.d.escaliers.forEach((s, k) => { if (s.n === this.d.couverts[p.c].n && !this.poutres.some((q) => q.c === p.c && this.la.poutre[q.id])) this.la.marche[k] = 0; });
  }
  /** Un coup : il en faut assez pour détacher le pan. Rend le pan touché, ou `null`. */
  frapper(x: number, y: number, z: number, energie: number): Pan | null {
    for (const p of this.pans) if (this.la.pan[p.id] && y > p.y0 - 0.05 && y < p.y1 + 0.05) { const [dx, dz] = [x - p.x, z - p.z]; if (Math.abs(dx * p.u[0] + dz * p.u[1]) < (p.s1 - p.s0) / 2 + 0.04 && Math.abs(dx * p.u[1] - dz * p.u[0]) < p.e / 2 + 0.12) { const e = (this.coups.get(p.id) ?? 0) + energie; this.coups.set(p.id, e); if (e > COUP[p.m] * (p.s1 - p.s0) * ASSISE * p.e) { this.tombe = true; this.version++; this.lacherPan(p.id); this.attend = 0.1; } return p; } }
    return null;
  }
  private coups = new Map<number, number>();
  private cle = (x: number, z: number): string => `${Math.floor(x / 0.5)},${Math.floor(z / 0.5)}`;
  /** La hauteur de ce qui est déjà par terre. */
  monceau(x: number, z: number): number { return (this.dans(x, z) ? Math.max(0, this.t.sol(x, z)) : this.t.sol(x, z)) + (this.tas.get(this.cle(x, z)) ?? 0); }
  private choir(dt: number): void {
    for (const c of this.corps) {
      if (c.pose) continue;
      if (c.gond) {
        const o = c.gond, d = Math.abs(c.th); c.w += o.g * Math.sin(d + 0.03) * dt; c.th += c.w * dt; const a = c.th, n: P2 = [-c.axe[1], c.axe[0]], [C, S] = [Math.cos(a), Math.sin(a)];
        // Autour de son pied : la hauteur devient distance.
        const loin = o.h * S + o.d * C, y = o.h * C - o.d * S; c.p = [o.o[0] - n[0] * loin, o.o[1] + y, o.o[2] - n[1] * loin];
        if (a > 1.05 || c.p[1] - 0.15 < this.monceau(c.p[0], c.p[2])) { c.v = [-n[0] * c.w * y, -c.w * loin, -n[1] * c.w * y]; c.gond = null; }
        continue;
      }
      const y0 = c.p[1]; c.v[1] -= this.g * dt; for (let k = 0; k < 3; k++) c.p[k] += c.v[k] * dt; c.th += c.w * dt;
      // Un plancher sur son chemin prend le choc : il l'arrête, ou il cède.
      const s = c.v[1] < 0 ? this.solive(c.p[0], c.p[2], c.p[1]) : null;
      if (s && y0 > s.a[1] + 0.1 && c.p[1] <= s.a[1] + 0.26) { this.chocs.push({ x: c.p[0], y: s.a[1], z: c.p[2], F: (c.masse * -c.v[1]) / 0.06 }); this.attend = 0; c.p[1] = s.a[1] + 0.26; c.v = [0, 0, 0]; c.pose = true; c.sur = s.id; continue; }
      const h = this.monceau(c.p[0], c.p[2]), r = c.quoi === 'pan' ? 0.16 : 0.08;
      if (c.p[1] - r <= h) {
        const v = -c.v[1]; c.p[1] = h + r; if (v > 1.2) this.evenements.push({ quoi: 'bloc', p: [...c.p] });
        if (v > Math.max(1.5, 2 * this.g * dt)) { c.v = [c.v[0] * 0.35, v * 0.12, c.v[2] * 0.35]; c.w *= 0.4; } else { c.pose = true; if (c.quoi === 'pan') { const p = this.pans[c.id], k = this.cle(c.p[0], c.p[2]); this.tas.set(k, Math.min(1.6, (this.tas.get(k) ?? 0) + ((p.s1 - p.s0) * ASSISE * p.e * 0.8) / 0.25)); } }
      }
    }
  }
}
/** Énergie pour détacher un mètre cube de mur (J), au pic. */
const COUP: Record<Appareil, number> = { terre: 2.5e5, pierre: 5e5, brique: 6e5, bois: 1.5e6 };
const TERRE = APPAREILS.terre.rho;
const CAPS: P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Le long d'un escalier (`a`, depuis sa première marche) et en travers (`t`). */
export const surMarche = (s: { x: number; z: number; cap: number }, x: number, z: number): { a: number; t: number } => { const [u, w] = CAPS[s.cap], [dx, dz] = [x - s.x, z - s.z]; return { a: dx * u + dz * w, t: -dx * w + dz * u }; };
/** Le trou qu'un escalier demande dans le plancher : la place de la tête. */
export function tremie(s: { x: number; z: number; cap: number }, H: number): { x0: number; x1: number; z0: number; z1: number } {
  const L = H / ESCALIER.pente, a = Math.max(0, L - 2.1), b = L + 0.02, w = ESCALIER.large / 2 + 0.03, [u, v] = CAPS[s.cap], X = [a, b].flatMap((q) => [-w, w].map((t) => s.x + u * q - v * t)), Z = [a, b].flatMap((q) => [-w, w].map((t) => s.z + v * q + u * t));
  return { x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) };
}

// --- L'assistant ---
export interface Avis { tient: boolean; quoi: string; /** Vent (km/h) qui coucherait un mur ; au-delà de 300, on ne compte plus. */ vent: number; mal: Mal | null }
/** Ce qui vient de céder, et ce qui l'aurait retenu. */
export const RAISONS: Record<Mode, string> = {
  ecrase: 'Un mur s’écrase sous son poids. Plus épais, ou d’une matière plus dure, il tiendrait.', flambe: 'Un mur est trop haut pour son épaisseur : il se courbe. Épaissis-le, ou retiens-le par un mur en retour.',
  verse: 'Un mur se couche. Il lui faut plus d’épaisseur, un mur en retour ou un plancher ; et un entrait si le toit le pousse.', vide: 'Rien ne porte une partie du mur. Il lui faut un linteau, ou un mur dessous.',
  linteau: 'Un linteau rompt.', poutre: 'Une poutre du plancher ou du toit rompt : elle va trop loin d’un mur à l’autre.', appui: 'Une poutre n’a rien sous un bout. Un toit et un plancher vont d’un mur à l’autre.', sol: 'Le sol cède sous les murs. Élargis la semelle, ou descends-la.',
};
/** Ce que dirait un maçon : tient-elle, et jusqu'à quel vent ? */
export function avis(b: Batisse): Avis {
  if (!b.pans.length) return { tient: true, quoi: '', vent: 0, mal: null };
  const { pire } = b.equilibre(0, 150, []); if (pire && pire.r > 1) return { tient: false, quoi: RAISONS[pire.mode], vent: 0, mal: pire };
  let [a, c] = [0, 85]; const cede = (v: number) => (b.equilibre(pression(v), 0, []).pire?.r ?? 0) > 1;
  if (cede(c)) for (let k = 0; k < 8; k++) { const m = (a + c) / 2; if (cede(m)) c = m; else a = m; } else a = 85;
  const vent = Math.round((a * 3.6) / 5) * 5; b.equilibre(0, 0, []);
  return { tient: vent >= 60, quoi: vent >= 300 ? 'Tient, même dans un cyclone.' : vent < 60 ? `Un vent de ${vent} km/h la coucherait.` : `Tient jusqu’à un vent de ${vent} km/h.`, vent, mal: vent < 60 ? pire : null };
}
/** Pression du vent (Pa) à cette vitesse (m/s). */
export const pression = (v: number, rho = AIR): number => 0.5 * rho * v * v;
/** De combien une solive plie en son milieu (m). */
export const fleche = (p: Poutre, g: number): number => (5 * p.lin * g * p.L ** 4) / (384 * E_BOIS * I_ROND);
