/**
 * Annuler / rétablir : on garde des instantanés de la scène.
 * Générique et sans dépendance : testé seul.
 */
export class Historique<T> {
  private passe: T[] = [];
  private futur: T[] = [];

  constructor(private present: T, private readonly limite = 200) {}

  get courant(): T {
    return this.present;
  }

  get peutAnnuler(): boolean {
    return this.passe.length > 0;
  }

  get peutRetablir(): boolean {
    return this.futur.length > 0;
  }

  /** Enregistre un nouvel état (efface ce qui pouvait être rétabli). */
  pousser(etat: T): void {
    this.passe.push(this.present);
    if (this.passe.length > this.limite) this.passe.shift();
    this.present = etat;
    this.futur = [];
  }

  /** Remplace l'état courant sans créer d'étape (pendant un glissement par exemple). */
  remplacer(etat: T): void {
    this.present = etat;
  }

  annuler(): T {
    const p = this.passe.pop();
    if (p !== undefined) {
      this.futur.push(this.present);
      this.present = p;
    }
    return this.present;
  }

  retablir(): T {
    const f = this.futur.pop();
    if (f !== undefined) {
      this.passe.push(this.present);
      this.present = f;
    }
    return this.present;
  }
}
