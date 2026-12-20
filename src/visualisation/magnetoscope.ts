/**
 * Le magnétoscope du maître du temps : garde les derniers instants (au plus `capacite`),
 * et les rend à l'envers pour revenir en arrière.
 */
export class Magnetoscope<T> {
  private readonly bande: T[] = [];

  constructor(readonly capacite: number) {}

  get taille(): number {
    return this.bande.length;
  }

  /** Les instants gardés, du plus ancien au plus récent. */
  get instants(): readonly T[] {
    return this.bande;
  }

  enregistrer(instant: T): void {
    this.bande.push(instant);
    if (this.bande.length > this.capacite) this.bande.splice(0, this.bande.length - this.capacite);
  }

  /** Recule d'un instant : rend l'instant précédent (le dernier gardé), ou null s'il n'y a plus rien. */
  reculer(): T | null {
    if (this.bande.length <= 1) return this.bande[0] ?? null;
    this.bande.pop();
    return this.bande[this.bande.length - 1];
  }

  vider(): void {
    this.bande.length = 0;
  }
}
