import { BLANC, CEINTURE, CHEVEUX, IRIS, LEVRES, PARURE, PEAU, SOURCIL, TISSU, BORD, type Corps, type Humanite, type Pose } from './squelette';
import { croix, entre, moins, nuance, Pliage, plus, souffle, unite, type P3 } from './pliage';

/**
 * Cinq apparences possibles du Marcheur (VISION §7 bis), et les personnes ordinaires. Toutes ont les os et les gestes d'un humain ; aucune apparence n'a sa matière.
 * Aucun affichage ici : une apparence rend des facettes, et dit pour chacune comment la montrer.
 */
export type Nom = 'ciel' | 'inacheve' | 'eclats' | 'astrolabe' | 'sylvestre';
/** Comment montrer une facette : peinte, ouverte sur le ciel, ou réduite à ses traits. */
export const PEINTE = 0, CIEL = 1, TRAITS = 2;
/** `retrait` : la facette rétrécit autour de son centre ; `pousse` : elle s'écarte du corps (m). */
export interface Rendu { genre: number; retrait: number; pousse: number }
/** Ce qu'il fait, de 0 à 1. */
export interface Etat { pouvoir: number; sommeil: number }

const h = (i: number): number => { const s = Math.sin(i * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
/** La normale d'une facette : elle ne sert qu'à l'écarter. */
export const normale = (a: P3, b: P3, c: P3): P3 => unite(croix(moins(b, a), moins(c, a)));

/** Les couleurs d'une personne, matière par matière. */
export interface Teintes { peau: number; cheveux: number; habit: number; bord: number }
export const couleurDe = (t: Teintes) => (genre: number): number => ({
  [PEAU]: t.peau, [LEVRES]: nuance(t.peau, 0.62), [BLANC]: 0xd9cfbf, [IRIS]: 0x1b1310, [SOURCIL]: t.cheveux, [CHEVEUX]: t.cheveux, [TISSU]: t.habit, [BORD]: t.bord, [CEINTURE]: nuance(t.bord, 0.7), [PARURE]: 0xe4d3a8,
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
  /** De combien le corps a été remonté pour poser sur le sol. */
  private monte = 0;
  constructor(readonly corps: Corps, readonly haut: number, couleur: (genre: number, i: number) => number, private o: { greffe?: Greffe; animer?: (g: Greffe, t: number, e: Etat) => void; garde?: (i: number) => boolean } = {}) {
    this.k = haut / corps.haut;
    this.pliage = corps.patron((i) => couleur(corps.genres[i], i), o.greffe, o.garde);
  }
  /** Rien ne passe sous le sol quand `sol` est vrai : le corps s'y pose. */
  plier(pose: Pose, t: number, e: Etat, yeux = 1, sol = true): Pliage {
    const { corps: c, pliage: p, o, k } = this;
    c.prendre(pose); c.yeux = yeux;
    if (o.greffe) o.animer?.(o.greffe, t, e);
    c.sommets(p, k, o.greffe && { points: o.greffe.points, os: o.greffe.tenus });
    this.monte = 0;
    if (sol) {
      let bas = 0;
      const n = p.points.length - (o.greffe?.points.length ?? 0);
      for (let i = 0; i < n; i++) if (p.points[i][1] < bas) bas = p.points[i][1];
      this.monte = -bas;
      if (bas < 0) for (const q of p.points) q[1] = Math.max(0.004, q[1] - bas);
      else if (o.greffe) for (let i = n; i < p.points.length; i++) if (p.points[i][1] < 0.004) p.points[i][1] = 0.004;
    }
    return p;
  }
  /** Un point du corps, à sa taille : la paume droite, l'œil… */
  ou(os: string, avance: P3 = [0, 0, 0]): P3 {
    const j = this.corps.repos(os);
    const q = this.corps.suivre(this.corps.mv.os.indexOf(os), j[0] + avance[0], j[1] + avance[1], j[2] + avance[2]);
    return [q[0] * this.k, q[1] * this.k + this.monte, q[2] * this.k];
  }
}

const milieu = (p: Pliage, i: number): P3 => { const f = p.facettes[i]; return [0, 1, 2].map((k) => (p.points[f.a][k] + p.points[f.b][k] + p.points[f.c][k]) / 3) as P3; };
/** Le corps debout sert de patron : chaque facette garde son numéro d'une pose à l'autre. */
const patron = (e: Etre, f: (c: P3, i: number) => Rendu): void => {
  const p = e.plier(e.corps.mv.lire('ramasse', 0, e.corps.mv.pose()), 0, { pouvoir: 0, sommeil: 0 });
  e.rendus = p.facettes.map((_, i) => f(milieu(p, i), i));
};

/** Un manteau, et au-dessus des épaules un cristal que des anneaux entourent. */
function astrolabe(c: Corps): { greffe: Greffe; animer: (g: Greffe, t: number, e: Etat) => void } {
  const g = new Greffe();
  const s = c.haut / 1.73;
  const os = (n: string) => c.mv.os.indexOf(n);
  const n = 15, T = c.repos('spine_03');
  // Le manteau : une feuille plissée, ouverte devant ; elle suit le dos, puis les jambes.
  const rang = (y: number, l: number, r: number, plis: number): P3[] => Array.from({ length: n }, (_, j) => {
    const a = ((j / (n - 1)) * 1.24 + 0.38) * Math.PI;
    const k = 1 + (j % 2 ? -plis : plis);
    return [Math.sin(a) * l * k * s, y * s, T[2] + (Math.cos(a) * r * k + 0.02) * s];
  });
  const R = [rang(1.5, 0.085, 0.085, 0), rang(1.455, 0.2, 0.125, 0.03), rang(1.33, 0.27, 0.18, 0.04), rang(0.95, 0.31, 0.185, 0.09), rang(0.52, 0.36, 0.2, 0.13), rang(0.05, 0.42, 0.24, 0.18)];
  const id = R.map((r) => r.map((q) => g.point(q)));
  for (let i = 0; i < id.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const k = nuance(0xe9e2d2, [1, 0.93][j % 2]);
    g.tri(id[i][j], id[i + 1][j], id[i][j + 1], k); g.tri(id[i][j + 1], id[i + 1][j], id[i + 1][j + 1], k);
  }
  g.tenir(([x, y]) => {
    const b = Math.min(1, Math.max(0, (1.05 - y / s) / 0.6)) * 0.62;
    const l = Math.min(1, Math.max(0, 0.5 + x / (0.3 * s)));
    const haut = Math.min(1, Math.max(0, (y / s - 0.9) / 0.35));
    return [[os('spine_03'), haut * (1 - b)], [os('pelvis'), (1 - haut) * (1 - b)], [os('thigh_l'), b * l], [os('thigh_r'), b * (1 - l)]].filter(([, w]) => w > 0) as [number, number][];
  });
  const repos = g.points.map((q) => [...q] as P3);
  const H = c.repos('head');
  const O: P3 = [H[0], H[1] + 0.07 * s, H[2] + 0.02 * s];
  const cristal = g.points.length;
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
    for (let i = 0; i < cristal; i++) { const y = repos[i][1] / s; g.points[i][2] = repos[i][2] + 0.014 * Math.sin(t * 1.6 + (i % n) * 0.9 + y * 3) * (1 - dort) * (1.5 - y) * s; }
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
    const e = new Etre(m.corps.homme, 1.92, couleurDe(HOMME));
    // La frontière passe en biais ; ses facettes se détachent avant de disparaître.
    patron(e, (c, i) => {
      const d = -c[2] + (c[1] - 1.15) * 0.14 + (h(i) - 0.5) * 0.045;
      return d > 0.012 ? { genre: TRAITS, retrait: 0, pousse: 0 } : d > -0.03 ? { genre: PEINTE, retrait: 0.22, pousse: 0.012 + 0.03 * h(i + 5) } : plein;
    });
    return e;
  } },
  { nom: 'eclats', titre: 'Les Éclats', phrase: "Des morceaux de papier blanc que rien n'attache. Ils respirent, et s'éparpillent quand il dort.", faire: (m) => {
    const e = new Etre(m.corps.marcheur, 2.02, () => 0xf3efe6);
    patron(e, (c, i) => ({ genre: PEINTE, retrait: 0.13 + 0.12 * h(i), pousse: 0.008 + 0.045 * h(i + 9) ** 3 + (c[1] > 1.45 && c[0] < 0 ? 0.05 * h(i + 3) ** 2 : 0) }));
    return e;
  } },
  { nom: 'astrolabe', titre: "L'Astrolabe", phrase: "Pas de visage : un cristal et des anneaux qui tournent comme des astres. Ils s'ouvrent quand il agit.", faire: (m) => {
    const c = m.corps.marcheur, tete = c.mv.os.indexOf('head');
    const e = new Etre(c, 2, () => 0x2c2d33, { ...astrolabe(c), garde: (i) => c.porteur[i] !== tete });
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

export type Personne = 'homme' | 'femme' | 'enfant';
export const PERSONNES: Record<Personne, { nom: string; haut: number; teintes: Teintes }> = {
  homme: { nom: 'Homme', haut: 1.8, teintes: HOMME },
  femme: { nom: 'Femme', haut: 1.68, teintes: { peau: 0x84523a, cheveux: 0x241a16, habit: 0xb98243, bord: 0x7c3f27 } },
  enfant: { nom: 'Enfant', haut: 1.24, teintes: { peau: 0x7f4e34, cheveux: 0x2a1f19, habit: 0xa3763f, bord: 0x5f4a2c } },
};
export const personne = (m: Humanite, p: Personne, teintes = PERSONNES[p].teintes, haut = PERSONNES[p].haut): Etre => new Etre(m.corps[p], haut, couleurDe(teintes));
/** Taille de référence d'un adulte (m) : `Prise.taille` vaut 1 pour elle. */
export const ADULTE = 1.73;
