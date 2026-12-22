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
}
export interface Teinte { c: number; m?: Matiere; n?: number }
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
  /** Le squelette, visible quand on voit « en Axiome ». */
  os: [P3, P3][] = [];
  /** Centre de masse, appuis au sol et masse (kg) : de quoi montrer le poids et la réponse du sol. */
  centre?: P3;
  appuis: P3[] = [];
  masse = 0;

  point(p: P3): number { return this.points.push(p) - 1; }

  tri(a: number, b: number, c: number, t: number | Teinte): void {
    const k = typeof t === 'number' ? { c: t } : t;
    this.facettes.push({ a, b, c, couleur: k.c, matiere: k.m, traits: k.n });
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
  plis(seuil = 0.1): [number, number][] {
    const m = new Map<string, { e: [number, number]; o: number[] }>();
    for (const f of this.facettes) for (const [a, b, c] of [[f.a, f.b, f.c], [f.b, f.c, f.a], [f.c, f.a, f.b]]) {
      const cle = a < b ? `${a},${b}` : `${b},${a}`;
      const v = m.get(cle);
      if (v) v.o.push(c);
      else m.set(cle, { e: [a, b], o: [c] });
    }
    const r: { e: [number, number]; f: number }[] = [];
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
      r.push({ e, f });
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
