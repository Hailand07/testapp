/**
 * Le registre des lois d'AXIOME (VISION.md §3) : une seule source pour calculer, afficher et modifier.
 *  - une constante appartient à une loi (G, σ…) ou décrit un fait de départ (la masse du Soleil…) : elle se modifie ;
 *  - une conséquence se calcule : elle ne se règle jamais, et dit de quoi elle dépend (pour remonter la chaîne).
 */
export type Etage = 1 | 2 | 3 | 4;

export interface Constante {
  cle: string;
  nom: string;
  unite: string;
  reelle: number;
  min: number;
  max: number;
  genre: 'loi' | 'fait';
  /** « rapport » : on la multiplie ou la divise ; « ajout » : on lui ajoute (angles, parts, exposants). */
  reglage: 'rapport' | 'ajout';
}

export interface Loi {
  id: string;
  etage: Etage;
  nom: string;
  /** L'équation ; {cle} est remplacé par la valeur, modifiable sur place. */
  equation: string;
  note: string;
}

export interface Consequence {
  id: string;
  etage: Etage;
  nom: string;
  /** Constantes ou autres conséquences dont elle dépend directement. */
  causes: string[];
  /** La loi qui la produit. */
  loi: string;
}

export class Registre {
  private readonly valeurs = new Map<string, number>();
  private readonly ecoutes: ((cle: string) => void)[] = [];
  readonly constantes: ReadonlyMap<string, Constante>;
  readonly lois: ReadonlyMap<string, Loi>;
  readonly consequences: ReadonlyMap<string, Consequence>;

  constructor(constantes: Constante[], lois: Loi[], consequences: Consequence[]) {
    this.constantes = new Map(constantes.map((c) => [c.cle, c]));
    this.lois = new Map(lois.map((l) => [l.id, l]));
    this.consequences = new Map(consequences.map((c) => [c.id, c]));
    for (const l of lois) for (const [, cle] of l.equation.matchAll(/\{(\w+)\}/g)) if (!this.constantes.has(cle)) throw new Error(`Loi ${l.id} : constante inconnue ${cle}`);
    for (const c of consequences) {
      if (!this.lois.has(c.loi)) throw new Error(`Conséquence ${c.id} : loi inconnue ${c.loi}`);
      for (const x of c.causes) {
        const amont = this.consequences.get(x);
        if (!amont && !this.constantes.has(x)) throw new Error(`Conséquence ${c.id} : cause inconnue ${x}`);
        if (amont && amont.etage > c.etage) throw new Error(`Conséquence ${c.id} : dépend d'un étage supérieur (${x})`);
      }
    }
  }

  private constante(cle: string): Constante {
    const c = this.constantes.get(cle);
    if (!c) throw new Error(`Constante inconnue : ${cle}`);
    return c;
  }

  valeur(cle: string): number {
    return this.valeurs.get(cle) ?? this.constante(cle).reelle;
  }

  /** Change une constante (bornée) ; tout près de la valeur réelle, elle s'y remet. */
  changer(cle: string, v: number): number {
    const c = this.constante(cle);
    if (!Number.isFinite(v)) return this.valeur(cle);
    let x = Math.min(c.max, Math.max(c.min, v));
    const proche = c.reglage === 'rapport' ? Math.abs(x / c.reelle - 1) < 0.015 : Math.abs(x - c.reelle) < (c.max - c.min) * 0.004;
    if (proche) x = c.reelle;
    if (x === this.valeur(cle)) return x;
    if (x === c.reelle) this.valeurs.delete(cle);
    else this.valeurs.set(cle, x);
    for (const f of this.ecoutes) f(cle);
    return x;
  }

  retablir(): void {
    const cles = [...this.valeurs.keys()];
    this.valeurs.clear();
    for (const c of cles) for (const f of this.ecoutes) f(c);
  }

  get modifiees(): string[] {
    return [...this.valeurs.keys()];
  }

  quandChange(f: (cle: string) => void): void {
    this.ecoutes.push(f);
  }

  /** Tout ce qui change, directement ou non, quand on touche ces constantes. */
  touchees(cles: string[]): Set<string> {
    const vues = new Set<string>();
    let encore = true;
    while (encore) {
      encore = false;
      for (const c of this.consequences.values())
        if (!vues.has(c.id) && c.causes.some((x) => cles.includes(x) || vues.has(x))) {
          vues.add(c.id);
          encore = true;
        }
    }
    return vues;
  }
}
