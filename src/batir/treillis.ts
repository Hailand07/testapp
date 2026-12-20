/**
 * Étape 6 — Bâtir : la statique des treillis, comme en cours de structure.
 * Un treillis est fait de nœuds (articulations) et de barres droites qui ne travaillent qu'en effort normal :
 * tirées (traction, N > 0) ou poussées (compression, N < 0).
 * Calcul par la méthode des déplacements : K u = F, avec pour chaque barre k = E A / L.
 *  - Une barre tirée rompt quand N > f_t A.
 *  - Une barre comprimée s'écrase quand |N| > f_c A, ou flambe avant, quand |N| > F_cr = π² E I / L² (Euler).
 *  - S'il manque un triangle, K n'est plus inversible : la structure est un mécanisme, elle s'effondre.
 * Pur calcul (sans Three.js) : testé dans tests/treillis.test.ts.
 */

export type V3 = [number, number, number];

export interface Noeud {
  p: V3;
  appui: boolean;
}

export type Role = 'membrure' | 'diagonale' | 'montant' | 'entretoise' | 'contreventement';

export interface Barre {
  a: number;
  b: number;
  role: Role;
}

export interface Treillis {
  noeuds: Noeud[];
  barres: Barre[];
  /** Planchers où l'on marche : quatre nœuds (n00, n10, n11, n01), alignés sur x puis z dans le repère local. */
  planchers: [number, number, number, number][];
  /** Nœuds qui reçoivent la charge ajoutée (milieu du pont, haut de la tour, faîtage). */
  pointCharge: number[];
}

export type CleMateriau = 'balsa' | 'bois' | 'acier';

export interface Materiau {
  nom: string;
  /** Module d'Young (Pa). */
  E: number;
  /** Résistance en traction et en compression (Pa). */
  ft: number;
  fc: number;
  /** Masse volumique (kg/m³). */
  rho: number;
}

export const MATERIAUX: Record<CleMateriau, Materiau> = {
  balsa: { nom: 'Balsa (maquette)', E: 3.5e9, ft: 12e6, fc: 8e6, rho: 160 },
  bois: { nom: 'Bois (épicéa)', E: 11e9, ft: 14e6, fc: 21e6, rho: 420 },
  acier: { nom: 'Acier S235', E: 210e9, ft: 235e6, fc: 235e6, rho: 7850 },
};
export const CLES_MATERIAUX = Object.keys(MATERIAUX) as CleMateriau[];

/** Barre pleine de section carrée de côté c (m) : aire et inertie. */
export function section(c: number): { A: number; I: number } {
  return { A: c * c, I: (c * c * c * c) / 12 };
}

const longueur = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

export interface Capacite {
  traction: number;
  compression: number;
  /** Ce qui limite la compression. */
  limite: 'flambement' | 'ecrasement';
  euler: number;
}

/** Ce qu'une barre peut porter (N). */
export function capacite(m: Materiau, c: number, L: number): Capacite {
  const { A, I } = section(c);
  const euler = (Math.PI * Math.PI * m.E * I) / (L * L);
  const ecrase = m.fc * A;
  return { traction: m.ft * A, compression: Math.min(euler, ecrase), limite: euler < ecrase ? 'flambement' : 'ecrasement', euler };
}

// ---------------------------------------------------------------- Générateurs

/** Pont en treillis Warren (deux poutres, entretoises et contreventements), tablier en bas, centré en x et z. */
export function genererPont(d: { portee: number; hauteur: number; largeur: number; travees: number }): Treillis {
  const n = Math.max(2, Math.round(d.travees));
  const L = d.portee;
  const h = d.hauteur;
  const w = d.largeur / 2;
  const noeuds: Noeud[] = [];
  const bas: number[][] = [[], []];
  const haut: number[][] = [[], []];
  [-w, w].forEach((z, c) => {
    for (let i = 0; i <= n; i++) {
      bas[c].push(noeuds.length);
      noeuds.push({ p: [-L / 2 + (L * i) / n, 0, z], appui: i === 0 || i === n });
    }
    for (let j = 0; j < n; j++) {
      haut[c].push(noeuds.length);
      noeuds.push({ p: [-L / 2 + (L * (j + 0.5)) / n, h, z], appui: false });
    }
  });
  const barres: Barre[] = [];
  const b = (a: number, c: number, role: Role) => barres.push({ a, b: c, role });
  for (let c = 0; c < 2; c++) {
    for (let i = 0; i < n; i++) b(bas[c][i], bas[c][i + 1], 'membrure');
    for (let j = 0; j < n - 1; j++) b(haut[c][j], haut[c][j + 1], 'membrure');
    for (let j = 0; j < n; j++) {
      b(bas[c][j], haut[c][j], 'diagonale');
      b(haut[c][j], bas[c][j + 1], 'diagonale');
    }
  }
  for (let i = 0; i <= n; i++) b(bas[0][i], bas[1][i], 'entretoise');
  for (let j = 0; j < n; j++) b(haut[0][j], haut[1][j], 'entretoise');
  for (let i = 0; i < n; i++) b(bas[0][i], bas[1][i + 1], 'contreventement');
  for (let j = 0; j < n - 1; j++) b(haut[0][j], haut[1][j + 1], 'contreventement');
  // Portiques d'extrémité : le plan incliné de chaque entrée est triangulé ; sans eux,
  // les deux poutres pourraient se coucher ensemble sur le côté.
  b(haut[0][0], bas[1][0], 'contreventement');
  b(haut[1][n - 1], bas[0][n], 'contreventement');
  const planchers: Treillis['planchers'] = [];
  for (let i = 0; i < n; i++) planchers.push([bas[0][i], bas[0][i + 1], bas[1][i + 1], bas[1][i]]);
  const m = Math.floor(n / 2);
  const pointCharge = n % 2 === 0 ? [bas[0][m], bas[1][m]] : [bas[0][m], bas[0][m + 1], bas[1][m], bas[1][m + 1]];
  return { noeuds, barres, planchers, pointCharge };
}

/** Pylône en treillis : quatre montants qui s'affinent, ceintures, croix de Saint-André sur chaque face. */
export function genererTour(d: { hauteur: number; base: number; etages: number }): Treillis {
  const n = Math.max(1, Math.round(d.etages));
  const noeuds: Noeud[] = [];
  const niveaux: number[][] = [];
  const coins: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k <= n; k++) {
    const demi = (d.base / 2) * (1 - 0.5 * (k / n));
    const y = (d.hauteur * k) / n;
    niveaux.push(coins.map(([sx, sz]) => {
      noeuds.push({ p: [sx * demi, y, sz * demi], appui: k === 0 });
      return noeuds.length - 1;
    }));
  }
  const barres: Barre[] = [];
  const b = (a: number, c: number, role: Role) => barres.push({ a, b: c, role });
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      b(niveaux[k][i], niveaux[k + 1][i], 'montant');
      b(niveaux[k][i], niveaux[k + 1][j], 'diagonale');
      b(niveaux[k][j], niveaux[k + 1][i], 'diagonale');
    }
  }
  for (let k = 1; k <= n; k++) {
    for (let i = 0; i < 4; i++) b(niveaux[k][i], niveaux[k][(i + 1) % 4], 'entretoise');
    b(niveaux[k][0], niveaux[k][2], 'contreventement'); // la ceinture ne se déforme pas en losange
  }
  const t = niveaux[n];
  return { noeuds, barres, planchers: [[t[0], t[1], t[2], t[3]]], pointCharge: [...t] };
}

/** Charpente : fermes triangulées (type Pratt) reliées par des pannes, contreventées dans les pans et en long. */
export function genererCharpente(d: { portee: number; pente: number; longueur: number; fermes: number; travees: number }): Treillis {
  const n = Math.max(2, 2 * Math.ceil(Math.round(d.travees) / 2));
  const m = Math.max(2, Math.round(d.fermes));
  const L = d.portee;
  const t = Math.tan((d.pente * Math.PI) / 180);
  const noeuds: Noeud[] = [];
  const bas: number[][] = [];
  const haut: number[][] = []; // haut[k][i], i = 1..n−1 ; aux extrémités, l'arbalétrier part du nœud bas
  const barres: Barre[] = [];
  const b = (a: number, c: number, role: Role) => barres.push({ a, b: c, role });
  for (let k = 0; k < m; k++) {
    const z = -d.longueur / 2 + (d.longueur * k) / (m - 1);
    bas.push([]);
    haut.push([]);
    for (let i = 0; i <= n; i++) {
      bas[k].push(noeuds.length);
      noeuds.push({ p: [-L / 2 + (L * i) / n, 0, z], appui: i === 0 || i === n });
    }
    for (let i = 0; i <= n; i++) {
      if (i === 0 || i === n) {
        haut[k].push(bas[k][i]);
        continue;
      }
      const x = -L / 2 + (L * i) / n;
      haut[k].push(noeuds.length);
      noeuds.push({ p: [x, (L / 2 - Math.abs(x)) * t, z], appui: false });
    }
    for (let i = 0; i < n; i++) {
      b(bas[k][i], bas[k][i + 1], 'membrure'); // entrait
      b(haut[k][i], haut[k][i + 1], 'membrure'); // arbalétriers
    }
    for (let i = 1; i < n; i++) b(bas[k][i], haut[k][i], 'montant');
    // Diagonales vers le faîtage (Pratt) : tendues sous charge de toiture.
    for (let i = 1; i < n / 2; i++) b(haut[k][i], bas[k][i + 1], 'diagonale');
    for (let i = n / 2 + 1; i < n; i++) b(haut[k][i], bas[k][i - 1], 'diagonale');
  }
  for (let k = 0; k < m - 1; k++) {
    for (let i = 0; i <= n; i++) {
      if (i > 0 && i < n) b(haut[k][i], haut[k + 1][i], 'entretoise'); // pannes
      b(bas[k][i], bas[k + 1][i], 'entretoise');
    }
    for (let i = 0; i < n; i++) {
      b(haut[k][i], haut[k + 1][i + 1], 'contreventement'); // dans les pans de toiture
      b(bas[k][i], bas[k + 1][i + 1], 'contreventement'); // au niveau des entraits
    }
    // Palées en long : sans elles, les fermes basculeraient toutes ensemble autour de leurs appuis.
    for (let i = 1; i < n; i++) b(haut[k][i], bas[k + 1][i], 'contreventement');
  }
  const planchers: Treillis['planchers'] = [];
  for (let k = 0; k < m - 1; k++) for (let i = 0; i < n; i++) planchers.push([haut[k][i], haut[k][i + 1], haut[k + 1][i + 1], haut[k + 1][i]]);
  return { noeuds, barres, planchers, pointCharge: haut.map((h) => h[n / 2]) };
}

// ---------------------------------------------------------------- Calcul

export interface Resultat {
  /** Déplacements des nœuds (m), 3 par nœud. */
  u: Float64Array;
  /** Effort normal de chaque barre (N) : > 0 traction, < 0 compression ; 0 pour une barre absente. */
  N: Float64Array;
  /** Réactions aux appuis (N), 3 par nœud (nulles ailleurs). */
  reactions: Float64Array;
}

/**
 * La raideur d'un treillis, assemblée et factorisée une fois (Cholesky) pour un état donné
 * (positions, barres présentes) ; chaque nouvelle charge ne coûte ensuite qu'une descente-remontée.
 */
export class Calcul {
  /** Vrai si la structure tient : pas de mécanisme. */
  readonly stable: boolean;
  private readonly libres: number[] = [];
  private readonly indice: Int32Array;
  private readonly L: Float64Array; // facteur de Cholesky (triangle inférieur, plein)
  private readonly n: number;
  private readonly longueurs: Float64Array;
  private readonly raideurs: Float64Array;

  constructor(
    private readonly positions: V3[],
    private readonly barres: Barre[],
    private readonly actives: boolean[],
    private readonly appuis: boolean[],
    EA: number | Float64Array,
  ) {
    const nn = positions.length;
    // Un nœud qu'aucune barre ne tient plus n'est pas compté (il est tombé avec ses barres).
    const relie = new Array<boolean>(nn).fill(false);
    barres.forEach((b, i) => {
      if (actives[i]) relie[b.a] = relie[b.b] = true;
    });
    this.indice = new Int32Array(nn * 3).fill(-1);
    for (let k = 0; k < nn; k++) {
      if (appuis[k] || !relie[k]) continue;
      for (let c = 0; c < 3; c++) {
        this.indice[k * 3 + c] = this.libres.length;
        this.libres.push(k * 3 + c);
      }
    }
    const n = (this.n = this.libres.length);
    const K = new Float64Array(n * n);
    this.longueurs = new Float64Array(barres.length);
    this.raideurs = new Float64Array(barres.length);
    barres.forEach((b, i) => {
      const pa = positions[b.a];
      const pb = positions[b.b];
      const l = longueur(pa, pb);
      this.longueurs[i] = l;
      if (!actives[i] || l < 1e-9) return;
      const k = (typeof EA === 'number' ? EA : EA[i]) / l;
      this.raideurs[i] = k;
      const e = [(pb[0] - pa[0]) / l, (pb[1] - pa[1]) / l, (pb[2] - pa[2]) / l];
      const ddl = [b.a * 3, b.a * 3 + 1, b.a * 3 + 2, b.b * 3, b.b * 3 + 1, b.b * 3 + 2];
      for (let r = 0; r < 6; r++) {
        const ir = this.indice[ddl[r]];
        if (ir < 0) continue;
        const sr = (r < 3 ? -1 : 1) * e[r % 3];
        for (let s = 0; s < 6; s++) {
          const is = this.indice[ddl[s]];
          if (is < 0) continue;
          const ss = (s < 3 ? -1 : 1) * e[s % 3];
          K[ir * n + is] += k * sr * ss;
        }
      }
    });
    // Cholesky : K = L Lᵀ. Un pivot presque nul trahit un mécanisme.
    let maxDiag = 0;
    for (let i = 0; i < n; i++) maxDiag = Math.max(maxDiag, K[i * n + i]);
    const L = (this.L = new Float64Array(n * n));
    let stable = true;
    for (let j = 0; j < n && stable; j++) {
      let s = K[j * n + j];
      for (let k = 0; k < j; k++) s -= L[j * n + k] * L[j * n + k];
      if (s <= maxDiag * 1e-10) {
        stable = false;
        break;
      }
      const d = Math.sqrt(s);
      L[j * n + j] = d;
      for (let i = j + 1; i < n; i++) {
        let t = K[i * n + j];
        for (let k = 0; k < j; k++) t -= L[i * n + k] * L[j * n + k];
        L[i * n + j] = t / d;
      }
    }
    this.stable = stable;
  }

  /** Longueur d'une barre (m). */
  longueur(i: number): number {
    return this.longueurs[i];
  }

  /** Déplacements, efforts et réactions sous les charges F (N, 3 par nœud). */
  resoudre(F: Float64Array): Resultat {
    const nn = this.positions.length;
    const u = new Float64Array(nn * 3);
    const N = new Float64Array(this.barres.length);
    const reactions = new Float64Array(nn * 3);
    if (!this.stable) return { u, N, reactions };
    const n = this.n;
    const L = this.L;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = F[this.libres[i]];
      for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k];
      y[i] = s / L[i * n + i];
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i];
      for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k];
      x[i] = s / L[i * n + i];
    }
    for (let i = 0; i < n; i++) u[this.libres[i]] = x[i];
    // Effort normal : N = (E A / L) e · (u_b − u_a) ; puis l'équilibre de chaque appui donne sa réaction.
    this.barres.forEach((b, i) => {
      if (!this.actives[i]) return;
      const pa = this.positions[b.a];
      const pb = this.positions[b.b];
      const l = this.longueurs[i];
      let allonge = 0;
      for (let c = 0; c < 3; c++) allonge += ((pb[c] - pa[c]) / l) * (u[b.b * 3 + c] - u[b.a * 3 + c]);
      N[i] = this.raideurs[i] * allonge;
      for (let c = 0; c < 3; c++) {
        const e = (pb[c] - pa[c]) / l;
        // La barre tire le nœud a vers b (N > 0) et b vers a.
        if (this.appuis[b.a]) reactions[b.a * 3 + c] -= N[i] * e;
        if (this.appuis[b.b]) reactions[b.b * 3 + c] += N[i] * e;
      }
    });
    for (let k = 0; k < nn; k++) if (this.appuis[k]) for (let c = 0; c < 3; c++) reactions[k * 3 + c] -= F[k * 3 + c];
    return { u, N, reactions };
  }
}

/** Taux de travail d'une barre : |N| rapporté à ce qu'elle peut porter (1 = limite). */
export function taux(N: number, cap: Capacite): number {
  return N >= 0 ? N / cap.traction : -N / cap.compression;
}

/** Comment une barre casse. */
export type Rupture = 'traction' | 'flambement' | 'ecrasement';
export function modeDeRupture(N: number, cap: Capacite): Rupture {
  return N >= 0 ? 'traction' : cap.limite;
}
