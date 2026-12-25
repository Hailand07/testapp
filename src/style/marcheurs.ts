import { BLANC, BORD, BOUCHE, CAPE, CEINTURE, CHEVEUX, CIL, CREUX, GALON, IRIS, LEVRES, LINGE_BAS, LINGE_HAUT, NARINE, ONGLE, PARURE, PEAU, PUPILLE, REFLET, SOURCIL, TISSU, type Corps, type Humanite, type Pose } from './squelette';
import { CALME, Etoffe, type Habit, type Monde } from './tissu';
import { croix, entre, moins, nuance, Pliage, plus, souffle, unite, type P3 } from './pliage';

/**
 * Cinq apparences possibles du Marcheur (VISION §7 bis), et les personnes ordinaires. Toutes ont les os et les gestes d'un humain ; aucune apparence n'a sa matière.
 * Aucun affichage ici : une apparence rend des facettes, et dit pour chacune comment la montrer.
 */
export type Nom = 'ciel' | 'inacheve' | 'eclats' | 'astrolabe' | 'sylvestre';
/** Comment montrer une facette : peinte, ouverte sur le ciel, ou réduite à ses traits. */
export const PEINTE = 0, METAL = 0.3, CIEL = 1, TRAITS = 2;
/** `retrait` : la facette rétrécit autour de son centre ; `pousse` : elle s'écarte du corps (m). */
export interface Rendu { genre: number; retrait: number; pousse: number }
/** Ce qu'il fait, de 0 à 1. */
export interface Etat { pouvoir: number; sommeil: number }

const h = (i: number): number => { const s = Math.sin(i * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
/** La normale d'une facette : elle ne sert qu'à l'écarter. */
export const normale = (a: P3, b: P3, c: P3): P3 => unite(croix(moins(b, a), moins(c, a)));

/** Une couleur entre deux. */
const fondre = (a: number, b: number, k: number): number => [16, 8, 0].reduce((r, s) => r | (Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s), 0);
/** Les couleurs d'une personne, matière par matière. */
export interface Teintes { peau: number; cheveux: number; habit: number; bord: number; iris?: number; cape?: number; /** Le linge toujours porté sous les habits : un bandeau de poitrine, ou une chemise entière. */ dessous?: 'bandeau' | 'chemise' }
export const couleurDe = (t: Teintes) => (genre: number): number => ({
  [PEAU]: t.peau, [ONGLE]: fondre(nuance(t.peau, 1.12), 0xe9b9a4, 0.38), [LEVRES]: fondre(nuance(t.peau, 0.8), 0x7d3230, 0.42), [BLANC]: 0xe2dacb, [IRIS]: t.iris ?? 0x3a2314, [PUPILLE]: 0x0b0806, [REFLET]: 0xffffff,
  [SOURCIL]: fondre(t.cheveux, t.peau, 0.3), [CIL]: fondre(t.peau, 0x140c08, 0.6), [NARINE]: nuance(t.peau, 0.3), [BOUCHE]: fondre(nuance(t.peau, 0.35), 0x3a1412, 0.5), [CREUX]: nuance(t.peau, 0.84),
  [LINGE_BAS]: nuance(t.bord, 0.8), [LINGE_HAUT]: t.dessous ? nuance(t.bord, 0.8) : t.peau, [CHEVEUX]: t.cheveux, [TISSU]: t.habit, [BORD]: t.bord, [CEINTURE]: nuance(t.bord, 0.7), [PARURE]: 0xe4d3a8, [CAPE]: t.cape ?? t.bord, [GALON]: nuance(t.cape ?? t.bord, 0.62),
}[genre] ?? t.peau);

/** Ce que l'on ajoute à un corps (manteau, ramure, anneaux) : des points au repos, bras en croix, chacun tenu par quelques os. */
class Greffe extends Pliage {
  tenus: [number, number][][] = [];
  tenir(prise: (p: P3, i: number) => [number, number][]): void { for (let i = this.tenus.length; i < this.points.length; i++) this.tenus.push(prise(this.points[i], i)); }
}

/** Un corps prêt à être montré : on lui donne une pose, il rend ses facettes, toujours dans le même ordre. */
export class Etre {
  readonly pliage: Pliage;
  rendus: Rendu[] | null = null;
  private k: number;
  /** Combien de points avant les étoffes. */
  private nus: number;
  /** De combien le corps a été remonté pour poser sur le sol. */
  /** De combien il est remonté pour que ses pieds se posent sur le sol. */ monte = 0;
  /** Les étoffes qu'il porte ; leurs points suivent ceux du corps. */
  private etoffes: Etoffe[];
  /** Où il est et ce qui l'entoure : l'étoffe y prend son élan, le vent, l'eau. */
  monde: Monde = CALME;
  private avant: number | null = null;
  /** Pour chaque facette : fait-elle partie de la tête ? Par ses propres yeux, on ne la voit pas. */
  readonly tete: boolean[];
  constructor(readonly corps: Corps, readonly haut: number, couleur: (genre: number, i: number) => number, private o: { greffe?: Greffe; animer?: (g: Greffe, t: number, e: Etat) => void; garde?: (i: number) => boolean; habits?: Habit[] } = {}) {
    this.k = haut / corps.haut;
    this.pliage = corps.patron((i) => couleur(corps.genres[i], i), o.greffe, o.garde);
    this.etoffes = [];
    for (const x of o.habits ?? []) this.etoffes.push(new Etoffe(x, corps, this.k, [...this.etoffes]));
    const p = this.pliage;
    for (const e of this.etoffes) { const n = p.points.length; p.points.push(...e.points); for (const f of e.facettes) p.facettes.push({ a: f.a + n, b: f.b + n, c: f.c + n, couleur: couleur(f.genre, -1), lisse: f.lisse }); }
    this.nus = p.points.length - this.etoffes.reduce((s, e) => s + e.points.length, 0);
    const n = corps.p.length / 3, H = corps.mv.os.map((o) => o === 'head' || o === 'neck_01'), haute = p.points.map((_, i) => (i >= this.nus ? 0 : (i < n ? corps.tenu(i) : o.greffe?.tenus[i - n] ?? []).reduce((s, [k, w]) => s + (H[k] ? w : 0), 0)) > 0.5);
    this.tete = p.facettes.map((f) => haute[f.a] && haute[f.b] && haute[f.c]);
  }
  /** Rien ne passe sous le sol quand `sol` est vrai : le corps s'y pose. */
  plier(pose: Pose, t: number, e: Etat, yeux = 1, sol = true, regard: [number, number] = [0, 0]): Pliage {
    const { corps: c, pliage: p, o, k } = this;
    c.prendre(pose); c.yeux = yeux; c.regard = regard;
    if (o.greffe) o.animer?.(o.greffe, t, e);
    c.sommets(p, k, o.greffe && { points: o.greffe.points, os: o.greffe.tenus });
    this.monte = 0;
    if (sol) {
      let bas = 0;
      const n = this.nus - (o.greffe?.points.length ?? 0);
      for (let i = 0; i < n; i++) if (p.points[i][1] < bas) bas = p.points[i][1];
      this.monte = -bas;
      if (bas < 0) for (let i = 0; i < this.nus; i++) p.points[i][1] = Math.max(0.004, p.points[i][1] - bas);
      else if (o.greffe) for (let i = n; i < this.nus; i++) if (p.points[i][1] < 0.004) p.points[i][1] = 0.004;
    }
    // Les points des étoffes sont ceux du pliage : elles les déplacent elles-mêmes.
    const dt = this.avant === null ? 9 : t - this.avant; this.avant = t;
    for (const x of this.etoffes) x.avancer(dt, this.monte, this.monde);
    return p;
  }
  /** Un point du corps, à sa taille : la paume droite, l'œil… */
  ou(os: string, avance: P3 = [0, 0, 0]): P3 {
    const q = this.corps.pres(os, avance);
    return [q[0] * this.k, q[1] * this.k + this.monte, q[2] * this.k];
  }
}

const milieu = (p: Pliage, i: number): P3 => { const f = p.facettes[i]; return [0, 1, 2].map((k) => (p.points[f.a][k] + p.points[f.b][k] + p.points[f.c][k]) / 3) as P3; };
/** Le corps debout sert de patron : chaque facette garde son numéro d'une pose à l'autre. */
const patron = (e: Etre, f: (c: P3, i: number, grand: number) => Rendu): void => {
  const p = e.plier(e.corps.mv.lire('repos', 0, e.corps.mv.pose()), 0, { pouvoir: 0, sommeil: 0 });
  // `grand` : 1 pour une facette ordinaire, bien moins pour celles d'un visage ; elles s'écartent à leur mesure.
  e.rendus = p.facettes.map(({ a, b, c }, i) => f(milieu(p, i), i, Math.min(1.2, Math.sqrt(Math.hypot(...croix(moins(p.points[b], p.points[a]), moins(p.points[c], p.points[a])))) / 0.05)));
};

/** Un manteau, et au-dessus des épaules un cristal que des anneaux entourent. */
function astrolabe(c: Corps): { greffe: Greffe; animer: (g: Greffe, t: number, e: Etat) => void } {
  const g = new Greffe();
  const s = c.haut / 1.73;
  const os = (n: string) => c.mv.os.indexOf(n);
  const H = c.repos('head');
  const O: P3 = [H[0], H[1] + 0.07 * s, H[2] + 0.02 * s];
  const eq = Array.from({ length: 5 }, () => g.point([0, 0, 0]));
  const [bas, haut] = [g.point([0, 0, 0]), g.point([0, 0, 0])];
  eq.forEach((a, j) => { const b = eq[(j + 1) % 5]; g.tri(bas, a, b, nuance(0xf6f1e4, 0.86)); g.tri(a, haut, b, 0xf6f1e4); });
  const N = 12;
  for (let q = 0; q < 3; q++) {
    const B = Array.from({ length: N }, () => [g.point([0, 0, 0]), g.point([0, 0, 0])]);
    B.forEach(([x, y], j) => { const [z, w] = B[(j + 1) % N]; g.tri(x, y, z, 0xc8a45c); g.tri(y, w, z, 0xc8a45c); });
  }
  g.tenir(() => [[os('head'), 1]]);
  const poser = (i: number, x: number, y: number, z: number) => { const p = g.points[i]; p[0] = O[0] + x * s; p[1] = O[1] + y * s; p[2] = O[2] + z * s; };
  return { greffe: g, animer: (_, t, e) => {
    const dort = e.sommeil;
    const v = t * 0.5 * (1 - dort), m = 0.012 * souffle(t * 0.8) * (1 - dort);
    eq.forEach((a, j) => poser(a, Math.cos(v + j * 1.2566) * 0.078, 0.02 + m, Math.sin(v + j * 1.2566) * 0.078));
    poser(bas, 0, -0.1 + m, 0); poser(haut, 0, 0.15 + m, 0);
    // Les anneaux s'ouvrent quand il use d'un pouvoir et se referment quand il dort.
    [0.17, 0.215, 0.26].forEach((r0, q) => {
      const r = r0 * (1 + 0.45 * e.pouvoir) * (1 - 0.45 * dort);
      const [a, b] = [t * (0.35 + 0.17 * q) * (1 - dort) + q * 1.1, 0.5 + q * 0.95];
      for (let j = 0; j < N; j++) for (const w of [0, 1]) {
        const an = (j / N) * Math.PI * 2;
        const [x, y, z] = [Math.cos(an) * r, w * 0.016 - 0.008, Math.sin(an) * r];
        const [y1, z1] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)];
        poser(haut + 1 + q * N * 2 + j * 2 + w, x * Math.cos(a) + z1 * Math.sin(a), 0.02 + y1, -x * Math.sin(a) + z1 * Math.cos(a));
      }
    });
  } };
}

/** Une ramure à la place des cheveux, dont les feuilles bougent. */
function ramure(c: Corps): { greffe: Greffe; animer: (g: Greffe, t: number) => void } {
  const g = new Greffe();
  const s = c.haut / 1.73, [hx, hy, hz] = c.repos('head');
  const H = (x: number, y: number, z: number): P3 => [hx + z * s, hy + (y + 0.055) * s, hz + (x + 0.02) * s];
  const feuilles: number[] = [];
  for (const z of [1, -1]) {
    const bois: [P3[], number][] = [
      [[H(-0.01, 0.08, 0.045 * z), H(-0.05, 0.2, 0.13 * z), H(-0.03, 0.34, 0.2 * z), H(0.02, 0.5, 0.21 * z)], 0.02],
      [[H(-0.05, 0.2, 0.13 * z), H(0.05, 0.27, 0.17 * z), H(0.09, 0.37, 0.16 * z)], 0.013],
      [[H(-0.03, 0.34, 0.2 * z), H(-0.07, 0.42, 0.29 * z), H(-0.05, 0.53, 0.33 * z)], 0.012],
      [[H(-0.04, 0.27, 0.165 * z), H(-0.02, 0.29, 0.27 * z), H(0.02, 0.36, 0.33 * z)], 0.01],
    ];
    for (const [J, r] of bois) g.membre(J, J.map((_, i): [number, number] => { const k = r * (1 - i / J.length) + 0.003; return [k, k]; }), (i) => nuance(0x5b4632, 1 + 0.12 * (i % 2)), 4, false);
    bois.forEach(([J], b) => {
      for (let q = 0; q < 5; q++) {
        const o = entre(J[J.length - 2], J[J.length - 1], 0.25 + q * 0.19);
        const a = q * 2.4 + b;
        const d: P3 = [Math.sin(a) * 0.05, 0.022, Math.cos(a) * 0.05], w: P3 = [Math.cos(a) * 0.017, 0.006, -Math.sin(a) * 0.017];
        const m = plus(o, d, 0.5);
        feuilles.push(g.points.length + 1, g.points.length + 2, g.points.length + 3);
        g.pan([o, plus(m, w), plus(o, d), plus(m, w, -1)], nuance(0x7d9150, 0.85 + 0.1 * (q % 4)));
      }
    });
  }
  const tete = c.mv.os.indexOf('head');
  g.tenir(() => [[tete, 1]]);
  const repos = feuilles.map((i) => g.points[i][1]);
  return { greffe: g, animer: (_, t) => feuilles.forEach((i, k) => { g.points[i][1] = repos[k] + 0.016 * souffle(t * 0.9, Math.floor(k / 3)); }) };
}

export interface Apparence { nom: Nom; titre: string; phrase: string; faire: (m: Humanite) => Etre }
const plein: Rendu = { genre: PEINTE, retrait: 0, pousse: 0 };
export const HOMME: Teintes = { peau: 0x7a4a30, cheveux: 0x2b201a, habit: 0xa8703c, bord: 0x6d4526 };
export const APPARENCES: Apparence[] = [
  { nom: 'ciel', titre: 'Le Ciel inversé', phrase: 'Un corps ouvert sur le ciel. Le jour, on voit la nuit à travers lui ; la nuit, on y voit le jour.', faire: (m) => {
    const e = new Etre(m.corps.marcheur, 1.98, () => 0x0d1224);
    patron(e, () => ({ genre: CIEL, retrait: 0, pousse: 0 }));
    return e;
  } },
  { nom: 'inacheve', titre: "L'Inachevé", phrase: "Une moitié d'homme, une moitié de traits : la matière d'un côté, les lois de l'autre.", faire: (m) => {
    const e = new Etre(m.corps.homme, 1.92, couleurDe(HOMME), { habits: ['pagne', 'drape'] });
    // La frontière passe en biais ; ses facettes se détachent avant de disparaître.
    patron(e, (c, i, grand) => {
      const d = -c[2] + (c[1] - 1.15) * 0.14 + (h(i) - 0.5) * 0.045 * grand;
      return d > 0.012 ? { genre: TRAITS, retrait: 0, pousse: 0 } : d > -0.03 * grand ? { genre: PEINTE, retrait: 0.2, pousse: (0.012 + 0.03 * h(i + 5)) * grand } : plein;
    });
    return e;
  } },
  { nom: 'eclats', titre: 'Les Éclats', phrase: "Des morceaux de papier blanc que rien n'attache. Ils respirent, et s'éparpillent quand il dort.", faire: (m) => {
    const e = new Etre(m.corps.marcheur, 2.02, () => 0xf3efe6);
    patron(e, (c, i, grand) => ({ genre: PEINTE, retrait: 0.07 + 0.09 * h(i), pousse: grand * (0.006 + 0.04 * h(i + 9) ** 4 + (c[1] > 1.45 && c[0] < 0 ? 0.05 * h(i + 3) ** 2 : 0)) }));
    return e;
  } },
  { nom: 'astrolabe', titre: "L'Astrolabe", phrase: "Pas de visage : un cristal et des anneaux qui tournent comme des astres. Ils s'ouvrent quand il agit.", faire: (m) => {
    const c = m.corps.marcheur, tete = c.mv.os.indexOf('head');
    const e = new Etre(c, 2, (q) => (q === CAPE ? 0xe9e2d2 : q === GALON ? 0xc8a45c : 0x2c2d33), { ...astrolabe(c), garde: (i) => c.porteur[i] !== tete, habits: ['manteau'] });
    patron(e, () => plein);
    return e;
  } },
  { nom: 'sylvestre', titre: 'Le Sylvestre', phrase: "Mi-homme, mi-monde : la pierre aux pieds, l'écorce, la mousse, et une ramure sur la tête.", faire: (m) => {
    const c = m.corps.marcheur, e = new Etre(c, 1.96, () => 0x6d563f, ramure(c));
    // Les couleurs montent du sol vers le ciel.
    patron(e, ([x, y, z], i) => {
      if (i < c.genres.length) {
        const b = y / 1.13 + (h(i) - 0.5) * 0.12, main = Math.abs(z) > 0.2;
        e.pliage.facettes[i].couleur = b < 0.2 ? nuance(0x8d8a84, 0.9 + 0.2 * h(i + 2)) : b < 0.95 || main ? nuance(0x6a5138, 0.85 + 0.3 * h(i + 2))
          : b < 1.44 ? nuance(x < 0 || h(i + 7) > 0.35 ? 0x6f8248 : 0x6a5138, 0.85 + 0.3 * h(i + 2)) : nuance(0xd9cdb4, 0.92 + 0.12 * h(i + 2));
      }
      return plein;
    });
    return e;
  } },
];

/** Des personnes, chacune son visage, son teint et sa taille. `forme` : ce qu'elle est, pour sa manière de bouger et de se vêtir. */
export type Forme = 'homme' | 'femme' | 'enfant';
export type Personne = Forme | 'homme2' | 'homme3' | 'homme4' | 'femme2' | 'femme3' | 'femme4';
export const PERSONNES: Record<Personne, { forme: Forme; nom: string; haut: number; teintes: Teintes; habits: Habit[] }> = {
  homme: { forme: 'homme', nom: 'Homme au drapé', haut: 1.8, habits: ['pagne', 'drape'], teintes: HOMME },
  homme2: { forme: 'homme', nom: 'Homme à la cape', haut: 1.72, habits: ['pagne', 'cape'], teintes: { peau: 0xb98258, cheveux: 0x17120f, habit: 0x5d6b62, bord: 0x37423f, cape: 0x8d8168, iris: 0x2e1b10 } },
  homme3: { forme: 'homme', nom: 'Vieil homme', haut: 1.73, habits: ['tunique', 'cape'], teintes: { peau: 0x6b422c, cheveux: 0xb9b2a6, habit: 0x8c4a32, bord: 0x57301f, cape: 0x4d5a63 } },
  homme4: { forme: 'homme', nom: 'Homme barbu', haut: 1.77, habits: ['tunique'], teintes: { peau: 0xc69270, cheveux: 0x4a2f1e, habit: 0x7a7f55, bord: 0x4c4c33, iris: 0x5a6b52 } },
  femme: { forme: 'femme', nom: 'Femme aux tresses', haut: 1.68, habits: ['robe'], teintes: { peau: 0x84523a, cheveux: 0x241a16, habit: 0xb98243, bord: 0x7c3f27, dessous: 'bandeau' } },
  femme2: { forme: 'femme', nom: 'Femme au drapé', haut: 1.7, habits: ['pagne', 'corsage', 'drape'], teintes: { peau: 0x97633f, cheveux: 0x2c1c14, habit: 0x3f6a6b, bord: 0x28484c, dessous: 'bandeau' } },
  femme3: { forme: 'femme', nom: 'Femme aux cheveux longs', haut: 1.61, habits: ['robe', 'cape'], teintes: { peau: 0xcf9f77, cheveux: 0x14100e, habit: 0xa5573f, bord: 0x6b3227, cape: 0x3e5a55, iris: 0x2c1a10, dessous: 'bandeau' } },
  femme4: { forme: 'femme', nom: 'Vieille femme', haut: 1.6, habits: ['robe'], teintes: { peau: 0xa3714f, cheveux: 0xc9c2b6, habit: 0x6d5a78, bord: 0x44384d, dessous: 'bandeau' } },
  enfant: { forme: 'enfant', nom: 'Enfant', haut: 1.24, habits: ['tunique'], teintes: { peau: 0x7f4e34, cheveux: 0x2a1f19, habit: 0xa3763f, bord: 0x5f4a2c, dessous: 'chemise' } },
};
export const personne = (m: Humanite, p: Personne, teintes = PERSONNES[p].teintes, haut = PERSONNES[p].haut, habits = PERSONNES[p].habits, lisse: boolean | Corps = false, plie = false): Etre => {
  // Un personnage tout fait vient habillé : ses images donnent toutes ses couleurs. Plié, il n'en garde qu'une par facette, et ses mèches détourées tombent.
  if (typeof lisse === 'object') { const t = lisse.teintes!; return plie ? new Etre(lisse, haut, (_, i) => (t[i * 3] << 16) | (t[i * 3 + 1] << 8) | t[i * 3 + 2], { garde: (i) => lisse.genres[i] !== CHEVEUX }) : new Etre(lisse, haut, () => 0xffffff); }
  const c = (lisse ? m.lisses?.[p] : undefined) ?? m.corps[p], k = couleurDe(teintes), buste = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map((o) => c.mv.os.indexOf(o));
  return new Etre(c, haut, (g, i) => k(g === PEAU && teintes.dessous === 'chemise' && buste.includes(c.porteur[i]) ? LINGE_HAUT : g), { habits });
};
/** Taille de référence d'un adulte (m) : `Prise.taille` vaut 1 pour elle. */
export const ADULTE = 1.73;
