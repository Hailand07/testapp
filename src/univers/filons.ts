import { estRoche, type Lit, type NomTerre } from './sousSol';

/**
 * Où dorment les minerais (VISION §7 quater, étape 4). Aucun affichage ici.
 * Aucun n'est là par hasard : une eau très chaude, sous un ancien volcan, dissout le cuivre et le laisse dans les fissures ; l'étain et l'or restent au bord des granites ; le fer s'est déposé dans des mers sans oxygène ; la houille est une forêt de marais enfouie.
 * La roche vient de la vraie carte mondiale (`sousSol.ts`) ; la place exacte de chaque filon est calculée : ce ne sont pas de vraies mines.
 */
export type Minerai = 'malachite' | 'cassiterite' | 'hematite' | 'houille' | 'quartz' | 'orage';
export const MINERAIS: readonly Minerai[] = ['malachite', 'cassiterite', 'hematite', 'houille', 'quartz', 'orage'];
/** Ce que chaque roche peut porter, et avec quelle chance dans une parcelle. */
const PORTE: Record<number, [Minerai, number][]> = {
  2: [['malachite', 0.34], ['hematite', 0.12], ['orage', 0.1]], 3: [['houille', 0.3], ['hematite', 0.16]], 4: [['malachite', 0.24], ['hematite', 0.26]], 5: [['houille', 0.3], ['malachite', 0.1]], 6: [['malachite', 0.16], ['hematite', 0.18]],
  7: [['malachite', 0.36], ['quartz', 0.1], ['orage', 0.1]], 8: [['hematite', 0.34], ['quartz', 0.08], ['malachite', 0.1]], 9: [['cassiterite', 0.28], ['quartz', 0.12], ['malachite', 0.12]], 10: [['malachite', 0.38], ['quartz', 0.1], ['orage', 0.1]], 12: [['malachite', 0.26], ['orage', 0.12]], 13: [['cassiterite', 0.24], ['malachite', 0.12], ['quartz', 0.1]],
};
export const CAUSES: Record<Minerai, string> = {
  malachite: 'Un ancien volcan chauffait l’eau de ces roches. Elle a dissous leur cuivre, et l’a laissé dans les fissures.',
  cassiterite: 'Ce granite a refroidi lentement. Le dernier liquide, chargé d’étain, a rempli ses fentes.',
  hematite: 'Ce fer rouillé vient de mers très anciennes, avant que l’air ait son oxygène.',
  houille: 'Une forêt de marais, enfouie sans air. Des millions d’années l’ont changée en charbon.',
  quartz: 'De l’eau très chaude est montée par cette fente. En refroidissant, elle a laissé du quartz, et un peu d’or.',
  // Cette pierre n'existe pas : c'est la seule matière inventée d'AXIOME.
  orage: 'La foudre frappe ces vieux volcans depuis toujours. Cette pierre, qui n’existe qu’ici, en a gardé l’énergie.',
};
export interface Filon {
  cle: string; m: Minerai;
  /** Son milieu, vers l'est et vers le nord de l'endroit d'où l'on regarde (m). */ e: number; n: number;
  /** Vers où il s'allonge (rad), sa demi-longueur, son épaisseur (m). */ cap: number; long: number; epais: number;
  /** Une couche posée à plat, à cette profondeur (m) ; sinon une lame dressée. */ couche: number | null;
  /** De combien il s'écarte par mètre descendu, et jusqu'où il descend (m). */ penche: number; fond: number;
  graine: number;
}
const D = Math.PI / 180;
/** Une parcelle : cent mètres de côté, un filon au plus. */
const PAS = 100;
const tire = (a: number, b: number, q: number): number => { const s = Math.sin(a * 127.1 + b * 311.7 + q * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Les filons à moins de `rayon` mètres. `roche` : le code de la carte, à une latitude et une longitude (rad). */
export function filonsPres(latitude: number, longitude: number, rayon: number, R: number, roche: (latitude: number, longitude: number) => number): Filon[] {
  const r: Filon[] = [], j0 = Math.floor((latitude * R) / PAS), N = Math.ceil(rayon / PAS) + 1;
  for (let j = j0 - N; j <= j0 + N; j++) {
    const lat = ((j + 0.5) * PAS) / R; if (Math.abs(lat) > 89.5 * D) continue;
    // Chaque rang a un nombre entier de parcelles : elles se rejoignent en faisant le tour de la Terre.
    const tour = Math.max(8, Math.round((2 * Math.PI * Math.cos(lat) * R) / PAS)), pas = (2 * Math.PI) / tour, i0 = Math.floor(longitude / pas);
    for (let i = i0 - N; i <= i0 + N; i++) {
      const I = ((i % tour) + tour) % tour, q = (k: number) => tire(I % 8191, j % 8191, k), sort = q(1); if (sort > 0.62) continue;
      const la = lat + ((q(2) - 0.5) * 0.7 * PAS) / R, lo = (i + 0.5 + (q(3) - 0.5) * 0.7) * pas, e = (lo - longitude) * Math.cos(latitude) * R, n = (la - latitude) * R; if (Math.hypot(e, n) > rayon) continue;
      let s = sort; const m = PORTE[roche(la, lo)]?.find(([, p]) => (s -= p) < 0)?.[0]; if (!m) continue;
      const couche = m === 'houille' ? 1.6 + 3 * q(4) : null;
      r.push({ cle: `${I}/${j}`, m, e, n, cap: q(5) * Math.PI, long: couche === null ? 9 + 14 * q(6) : 16 + 12 * q(6), epais: m === 'quartz' ? 0.3 + 0.25 * q(7) : 0.45 + 0.5 * q(7), couche, penche: (q(8) - 0.5) * 0.9, fond: 8 + 16 * q(9), graine: q(10) * 1000 });
    }
  }
  return r.sort((a, b) => Math.hypot(a.e, a.n) - Math.hypot(b.e, b.n));
}
/** Entre quelles profondeurs le filon passe sous ce point (est et nord depuis son milieu, m) ; `null` : il passe à côté. */
export function passe(f: Filon, e: number, n: number): [number, number] | null {
  const [c, s] = [Math.cos(f.cap), Math.sin(f.cap)], u = e * c + n * s, v = -e * s + n * c;
  if (f.couche !== null) { const d = Math.hypot(u, v) / f.long; if (d > 1) return null; const m = f.couche + 0.35 * Math.sin(u * 0.23 + f.graine) + 0.12 * v * f.penche, E = f.epais * Math.sqrt(1 - d * d); return E < 0.12 ? null : [Math.max(0.3, m), Math.max(0.3, m) + E]; }
  const E = f.epais * Math.sqrt(Math.max(0, 1 - (u / f.long) ** 2)) * (1 + 0.3 * Math.sin(u * 1.1 + f.graine)); if (E < 0.1) return null;
  const ecart = v - 0.5 * Math.sin(u * 0.35 + f.graine), k = Math.abs(f.penche) < 0.05 ? 0.05 : f.penche, [a, b] = [(ecart - E / 2) / k, (ecart + E / 2) / k].sort((x, y) => x - y);
  const [haut, bas] = [Math.max(0, a), Math.min(f.fond, b)]; return bas - haut < 0.1 ? null : [haut, bas];
}
/** Les couches d'ici, filons compris. Au-dessus de la roche, la terre les cache : seuls des morceaux roulés affleurent. */
export function percer(lits: readonly Lit[], la: readonly { f: Filon; e: number; n: number }[]): readonly Lit[] {
  let r = lits;
  for (const { f, e, n } of la) {
    const p = passe(f, e, n); if (!p) continue;
    const l: Lit[] = []; let z = 0;
    for (const q of r) {
      const [a, b] = [Math.max(z, p[0]), Math.min(q.jusqua, p[1])];
      if ((q.m === 'alteree' || estRoche(q.m)) && b - a > 0.05) { if (a - z > 0.02) l.push({ m: q.m, jusqua: a }); l.push({ m: f.m, jusqua: b }); if (q.jusqua - b > 0.02) l.push(q); else l[l.length - 1].jusqua = q.jusqua; } else l.push(q);
      z = q.jusqua;
    }
    r = l;
  }
  return r;
}
/** Les morceaux que la pluie a dégagés, au-dessus du filon : c'est à eux qu'on le reconnaît. Est et nord depuis son milieu (m). */
export function affleure(f: Filon): { cle: string; e: number; n: number; cap: number }[] {
  const N = 4 + Math.floor(4 * tire(f.graine, 3, 1)), [c, s] = [Math.cos(f.cap), Math.sin(f.cap)];
  return Array.from({ length: N }, (_, i) => { const u = ((i + 0.5) / N - 0.5) * 1.3 * f.long + 1.5 * (tire(f.graine, i, 2) - 0.5), v = 0.5 * Math.sin(u * 0.35 + f.graine) + 2.2 * (tire(f.graine, i, 4) - 0.5); return { cle: `filon/${f.cle}/${i}`, e: u * c - v * s, n: u * s + v * c, cap: 6.28 * tire(f.graine, i, 5) }; });
}
export const estMinerai = (m: NomTerre): m is Minerai => (MINERAIS as readonly string[]).includes(m);
