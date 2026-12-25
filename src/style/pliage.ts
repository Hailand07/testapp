/**
 * Le pliage : tout corps d'Axiome est fait de facettes planes et d'arêtes droites (VISION.md §9).
 * Les facettes portent la couleur ; les arêtes sont les traits. Ce sont les mêmes points : voir « en Axiome »,
 * c'est retirer les facettes et garder les plis. Aucune dépendance au rendu : ce module se teste seul.
 */
export type P3 = [number, number, number];
export type Matiere = 'poil' | 'ecorce' | 'roche';

export interface Facette {
  a: number; b: number; c: number;
  couleur: number;
  matiere?: Matiere;
  /** Nombre de traits de matière dessinés sur la facette. */
  traits?: number;
  /** Les côtés à ne pas tracer, un bit chacun (1 : en face de a, 2 : de b, 4 : de c) : là, la feuille ne plie presque pas. */
  lisse?: number;
  /** Ce qu'elle laisse voir à travers : 1 cache tout. Seules les vignettes le montrent. */
  clair?: number;
  /** Du métal poli : la facette renvoie le ciel et la lampe. */
  brille?: boolean;
}
export interface Teinte { c: number; m?: Matiere; n?: number; clair?: number }
type Choix = number | ((anneau: number, cote: number) => number | Teinte);

export const plus = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const moins = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const point = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const croix = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norme = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
export const unite = (a: P3): P3 => { const l = norme(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const entre = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Pliage {
  points: P3[] = [];
  facettes: Facette[] = [];
  /** Ce qui arrête un corps : des bouts de bois, et des feuillages (boule de rayon `r`, ou cône de base `r` montant de `h`). */
  bois: { a: P3; b: P3; r: number }[] = [];
  feuilles: { p: P3; r: number; h: number }[] = [];
  /** Le squelette, visible quand on voit « en Axiome ». */
  os: [P3, P3][] = [];
  /** Centre de masse, appuis au sol et masse (kg) : de quoi montrer le poids et la réponse du sol. */
  centre?: P3;
  appuis: P3[] = [];
  masse = 0;
  /** Du corps au repos vers sa pose : de quoi y ranger ses organes. */
  place?: { tronc: (p: P3) => P3; tete: (p: P3) => P3; cou: P3[] };
  /** Part du poids portée par l'air (les ailes), entre 0 et 1. */
  portance = 0;

  point(p: P3): number { return this.points.push(p) - 1; }

  tri(a: number, b: number, c: number, t: number | Teinte): void {
    const k = typeof t === 'number' ? { c: t } : t;
    this.facettes.push({ a, b, c, couleur: k.c, matiere: k.m, traits: k.n, ...(k.clair ? { clair: k.clair } : {}) });
  }

  /** Une facette libre, à partir de ses sommets (3 ou 4). */
  pan(pts: P3[], t: number | Teinte): void {
    const i = pts.map((p) => this.point(p));
    for (let k = 2; k < i.length; k++) this.tri(i[0], i[k - 1], i[k], t);
  }

  /**
   * Une peau pliée tendue entre des anneaux de points. Un anneau d'un seul point ferme la forme en pointe.
   * Les diagonales alternent d'un pan à l'autre : c'est le motif d'une feuille qu'on plie en volume.
   */
  tendre(anneaux: P3[][], couleur: Choix, fermer: [boolean, boolean] = [true, true]): void {
    const t = (i: number, k: number) => (typeof couleur === 'number' ? couleur : couleur(i, k));
    const id = anneaux.map((r) => r.map((p) => this.point(p)));
    for (let i = 0; i < id.length - 1; i++) {
      const [A, B] = [id[i], id[i + 1]];
      const n = Math.max(A.length, B.length);
      for (let k = 0; k < n; k++) {
        const q = (k + 1) % n;
        if (A.length === 1) this.tri(A[0], B[k], B[q], t(i, k));
        else if (B.length === 1) this.tri(A[k], B[0], A[q], t(i, k));
        else if ((i + (k < n / 2 ? k : n - 1 - k)) % 2) { this.tri(A[k], B[k], B[q], t(i, k)); this.tri(A[q], A[k], B[q], t(i, k)); }
        else { this.tri(A[k], B[k], A[q], t(i, k)); this.tri(A[q], B[k], B[q], t(i, k)); }
      }
    }
    for (const [oui, r, i] of [[fermer[0], id[0], 0], [fermer[1], id[id.length - 1], id.length - 2]] as const)
      if (oui) for (let k = 2; k < r.length; k++) this.tri(r[0], r[k - 1], r[k], t(i, 0));
  }

  /** Un membre : une suite d'articulations, chacune avec sa demi-largeur et sa demi-épaisseur. */
  membre(joints: P3[], tailles: [number, number][], couleur: Choix, cotes = 4, os = true): void {
    this.tendre(joints.map((p, i) => anneau(p, moins(joints[Math.min(i + 1, joints.length - 1)], joints[Math.max(i - 1, 0)]), tailles[i][0], tailles[i][1], cotes)), couleur);
    if (os) for (let i = 1; i < joints.length; i++) this.os.push([joints[i - 1], joints[i]]);
  }

  /** Ajoute un autre pliage, déplacé par `ou`. */
  ajouter(p: Pliage, ou: (q: P3) => P3 = (q) => q): this {
    const d = this.points.length;
    for (const q of p.points) this.points.push(ou(q));
    for (const f of p.facettes) this.facettes.push({ ...f, a: f.a + d, b: f.b + d, c: f.c + d });
    for (const [a, b] of p.os) this.os.push([ou(a), ou(b)]);
    return this;
  }

  /** Le même corps vu depuis un autre repère. */
  placer(ou: (q: P3) => P3): this {
    this.points = this.points.map(ou);
    this.os = this.os.map(([a, b]) => [ou(a), ou(b)]);
    this.appuis = this.appuis.map(ou);
    if (this.centre) this.centre = ou(this.centre);
    return this;
  }

  /** Les plis : arêtes libres, ou arêtes entre deux facettes qui ne sont pas dans le même plan. Du plus marqué au plus plat : de loin, on n'en garde que le début. */
  plis(seuil = 0.1): [number, number, number, number][] {
    const m = new Map<string, { e: [number, number]; o: number[] }>();
    for (const f of this.facettes) for (const [a, b, c] of [[f.a, f.b, f.c], [f.b, f.c, f.a], [f.c, f.a, f.b]]) {
      const cle = a < b ? `${a},${b}` : `${b},${a}`;
      const v = m.get(cle);
      if (v) v.o.push(c);
      else m.set(cle, { e: [a, b], o: [c] });
    }
    const r: { e: [number, number, number, number]; f: number }[] = [];
    for (const { e, o } of m.values()) {
      const [a, b] = [this.points[e[0]], this.points[e[1]]];
      let f = 2;
      if (o.length === 2) {
        const u = unite(moins(b, a));
        const haut = (p: P3): P3 => { const d = moins(p, a); return unite(plus(d, u, -point(d, u))); };
        const [p, q] = [haut(this.points[o[0]]), haut(this.points[o[1]])];
        // À plat, les deux facettes partent en sens opposé.
        f = norme(plus(p, q));
        if (f < seuil) continue;
      }
      // Avec les sommets opposés des deux facettes voisines : ils disent si le pli est un contour.
      r.push({ e: [e[0], e[1], o[0], o[1] ?? o[0]], f });
    }
    return r.sort((a, b) => b.f - a.f).map((x) => x.e);
  }
}

/** Un polygone autour d'un axe ; `alt` rentre un sommet sur deux : ce sont des plis en accordéon. */
export function anneau(p: P3, axe: P3, large: number, epais: number, n: number, alt = 1, tour = 0): P3[] {
  const t = unite(axe);
  let c: P3 = [0, 0, 1];
  c = Math.abs(point(c, t)) > 0.95 ? [1, 0, 0] : c;
  c = unite(plus(c, t, -point(c, t)));
  const d = croix(t, c);
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + tour) / n) * Math.PI * 2;
    const k = i % 2 ? alt : 1;
    return plus(plus(p, c, Math.sin(a) * large * k), d, Math.cos(a) * epais * k);
  });
}

/** Deux os et leur articulation : où est le genou, connaissant la hanche et la cheville ? (loi des cosinus) */
export function articulation(a: P3, c: P3, l1: number, l2: number, sens: 1 | -1): P3 {
  const [dx, dy] = [c[0] - a[0], c[1] - a[1]];
  const d = Math.min(Math.hypot(dx, dy) || 1e-6, (l1 + l2) * 0.999);
  const u = Math.atan2(dy, dx);
  const o = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))) * sens;
  return [a[0] + Math.cos(u + o) * l1, a[1] + Math.sin(u + o) * l1, (a[2] + c[2]) / 2];
}

/** Part du poids portée par chaque appui : elles s'additionnent à 1 et équilibrent le corps d'avant en arrière. */
export function partage(centre: number, appuis: number[]): number[] {
  const n = appuis.length;
  const m = appuis.reduce((s, x) => s + x, 0) / n;
  const v = appuis.reduce((s, x) => s + (x - m) ** 2, 0);
  const r = appuis.map((x) => Math.max(0, 1 / n + (v > 1e-9 ? ((centre - m) * (x - m)) / v : 0)));
  const s = r.reduce((a, b) => a + b, 0);
  return r.map((x) => x / s);
}

/** Éclaircit ou assombrit une couleur. */
export const nuance = (c: number, k: number): number => [16, 8, 0].reduce((s, d) => s | (Math.min(255, Math.round(((c >> d) & 255) * k)) << d), 0);

// --- La peau : une seule feuille par corps. Les membres sont cousus dans des ouvertures du tronc, rien ne dépasse. ---

/** Coud deux boucles de sommets déjà posés, même si elles n'ont pas le même nombre de points. */
export function coudre(p: Pliage, A: number[], B: number[], couleur: (k: number) => number | Teinte, pair = 0): void {
  if (A.length === B.length) {
    const n = A.length;
    for (let k = 0; k < n; k++) {
      const q = (k + 1) % n;
      if ((pair + (k < n / 2 ? k : n - 1 - k)) % 2) { p.tri(A[k], B[k], B[q], couleur(k)); p.tri(A[q], A[k], B[q], couleur(k)); }
      else { p.tri(A[k], B[k], A[q], couleur(k)); p.tri(A[q], B[k], B[q], couleur(k)); }
    }
    return;
  }
  // On avance tour à tour sur la boucle la plus en retard. Ne dépend que des nombres : les facettes restent les mêmes d'une pose à l'autre.
  let [i, j] = [0, 0];
  while (i < A.length || j < B.length) {
    const c = couleur(Math.floor((i / A.length) * Math.max(A.length, B.length)));
    if (j >= B.length || (i < A.length && (i + 1) / A.length <= (j + 1) / B.length)) { p.tri(A[i % A.length], B[j % B.length], A[(i + 1) % A.length], c); i++; }
    else { p.tri(A[i % A.length], B[j % B.length], B[(j + 1) % B.length], c); j++; }
  }
}
export const boucle = (p: Pliage, pts: P3[]): number[] => pts.map((q) => p.point(q));
/** Ferme une boucle : à plat, ou en pointe si un sommet est donné. */
export function fermer(p: Pliage, A: number[], c: number | Teinte, pointe?: P3): void {
  if (pointe) { const s = p.point(pointe); A.forEach((a, k) => p.tri(a, s, A[(k + 1) % A.length], c)); }
  else for (let k = 2; k < A.length; k++) p.tri(A[0], A[k - 1], A[k], c);
}

/** Cinématique inverse dans l'espace : le milieu du membre se plie vers `pole`. Rend l'articulation et le bout, qui ne peut pas être plus loin que le membre n'est long. */
export function plier(a: P3, c: P3, l1: number, l2: number, pole: P3): [P3, P3] {
  const v = moins(c, a);
  const u = unite(v);
  const d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(norme(v), (l1 + l2) * 0.9985));
  const o = unite(plus(pole, u, -point(pole, u)));
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  return [plus(plus(a, u, l1 * cos), o, l1 * Math.sqrt(Math.max(0, 1 - cos * cos))), plus(a, u, d)];
}

/** Une station le long d'un membre : sur l'os `os`, à la fraction `t`. `l` : demi-largeur (côté), `e` : demi-épaisseur (avant-arrière), `d` : décalage vers l'avant (mollet, coude). `t: 1` est l'articulation. */
export interface Station { os: number; t: number; l: number; e: number; d?: number }
export interface Repere { cote: P3; sens: 1 | -1 }
/** Le côté d'un membre : la normale du plan où il se plie, tournée vers l'extérieur du corps. */
export function charniere(a: P3, b: P3, pole: P3, dehors: P3): P3 {
  const n = croix(moins(b, a), pole);
  const u = norme(n) > 1e-5 ? unite(n) : dehors;
  return point(u, dehors) < 0 ? [-u[0], -u[1], -u[2]] : u;
}
/** L'anneau de `n` points d'une station : 0° devant, 90° dehors, 180° derrière, 270° dedans. */
export function section(c: P3, axe: P3, r: Repere, l: number, e: number, n: number, tour = 0): P3[] {
  const f = croix(r.cote, axe).map((v) => v * r.sens) as P3;
  return Array.from({ length: n }, (_, i) => { const a = ((i + tour) / n) * Math.PI * 2; return plus(plus(c, r.cote, Math.sin(a) * l), f, Math.cos(a) * e); });
}
/**
 * Un membre continu, cousu à la boucle `depart`. À chaque articulation la peau est coupée selon la bissectrice du pli,
 * et les anneaux voisins s'écartent d'autant plus que le membre est plié : rien ne perce, comme un soufflet.
 */
export function membre(p: Pliage, depart: number[] | null, J: P3[], st: Station[], r: Repere, couleur: (station: number, k: number) => number | Teinte, n: number, tour = 0): number[] {
  const dir = J.slice(1).map((q, i) => unite(moins(q, J[i])));
  const long = J.slice(1).map((q, i) => norme(moins(q, J[i])));
  const demi = dir.slice(1).map((d, i) => Math.acos(Math.min(1, Math.max(-1, point(d, dir[i])))) / 2);
  let avant = depart;
  st.forEach((s, i) => {
    let q: number[];
    if (s.t === 1 && s.os < dir.length - 1) {
      const axe = unite(plus(dir[s.os], dir[s.os + 1]));
      const f = croix(r.cote, axe).map((v) => v * r.sens) as P3;
      q = boucle(p, section(plus(J[s.os + 1], f, s.d ?? 0), axe, r, s.l, s.e * Math.min(1.3, 1 / Math.cos(Math.min(1.2, demi[s.os]))), n, tour));
    } else {
      const g = (k: number) => (k < 0 || k >= demi.length ? 0 : Math.min(0.42, (s.e * Math.tan(Math.min(1.25, demi[k])) * 0.95) / long[s.os]));
      const t = Math.min(1 - g(s.os), Math.max(g(s.os - 1), s.t));
      const f = croix(r.cote, dir[s.os]).map((v) => v * r.sens) as P3;
      q = boucle(p, section(plus(plus(J[s.os], dir[s.os], long[s.os] * t), f, s.d ?? 0), dir[s.os], r, s.l, s.e, n, tour));
    }
    if (avant) coudre(p, avant, q, (k) => couleur(i, k), i);
    else fermer(p, q, couleur(0, 0));
    avant = q;
  });
  for (let i = 1; i < J.length; i++) p.os.push([J[i - 1], J[i]]);
  return avant!;
}
/** Un pied ou une main : des coupes données dans le plan (avant a, haut u), par leur bord avant, leur bord arrière et leur largeur. */
export function semelle(p: Pliage, depart: number[], o: P3, a: P3, u: P3, r: Repere, coupes: [number, number, number, number, number, P3?][], couleur: (i: number, k: number) => number | Teinte, tour = 0): number[] {
  const n = depart.length;
  let av = depart;
  coupes.forEach(([fx, fy, bx, by, l, a2], i) => {
    const Q = (x: number, y: number): P3 => plus(plus(o, a, Math.min(x, 0.12)), u, y).map((v, k) => v + (a2 ?? a)[k] * Math.max(0, x - 0.12)) as P3;
    const [f, b] = [Q(fx, fy), Q(bx, by)];
    const [c, d] = [entre(f, b, 0.5), moins(f, b)];
    const q = boucle(p, Array.from({ length: n }, (_, k) => { const an = ((k + tour) / n) * Math.PI * 2; return plus(plus(c, d, Math.cos(an) / 2), r.cote, Math.sin(an) * l); }));
    coudre(p, av, q, (k) => couleur(i, k), i);
    av = q;
  });
  fermer(p, av, couleur(coupes.length - 1, 0));
  return av;
}
/** Un losange posé sur la peau, entre deux anneaux : un œil. (u, v) situe le centre dans le pan. */
export function losange(p: Pliage, A: number[], B: number[], k: number, u: number, v: number, du: number, dv: number, dehors: number, c: number): void {
  const q = (k + 1) % A.length;
  const P = (s: number, t: number): P3 => entre(entre(p.points[A[k]], p.points[A[q]], t), entre(p.points[B[k]], p.points[B[q]], t), s);
  const m = unite(croix(moins(P(1, v), P(0, v)), moins(P(u, 1), P(u, 0))));
  p.pan([P(u - du, v), P(u, v - dv), P(u + du, v), P(u, v + dv)].map((x) => plus(x, m, dehors)), c);
}
/** Passe d'une pose à une autre, nombre par nombre. */
export function melanger<T>(a: T, b: T, t: number): T {
  if (typeof a === 'number') return (a + ((b as unknown as number) - a) * t) as unknown as T;
  if (Array.isArray(a)) return a.map((v, i) => melanger(v, (b as unknown[])[i], t)) as unknown as T;
  if (a && typeof a === 'object') return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, melanger(v, (b as Record<string, unknown>)[k], t)])) as T;
  return t < 0.5 ? a : b;
}
export const doux = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** Un mouvement lent qui ne se répète pas à l'œil : trois ondes sans rapport simple entre elles. Entre −1 et 1. */
export const souffle = (t: number, i = 0): number => (Math.sin(t + i * 1.7) + Math.sin(t * 1.618 + i * 4.1) * 0.7 + Math.sin(t * 0.527 + i * 2.3) * 0.8) / 2.5;

/** Où est un pied dans son pas ? Au sol il recule exactement à la vitesse du corps : il ne glisse pas. `f` : fraction de l'appui ou du vol. */
export function pied(cycle: number, decalage: number, foulee: number, appui: number): { x: number; f: number; sol: boolean } {
  const c = (((cycle - decalage) % 1) + 1) % 1;
  if (c < appui) return { x: foulee * (appui / 2 - c), f: c / appui, sol: true };
  const f = (c - appui) / (1 - appui);
  return { x: foulee * appui * (doux(f) - 0.5), f, sol: false };
}
