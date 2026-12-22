/**
 * La fluidité d'abord : quand l'appareil n'arrive plus à suivre, l'image perd un peu de finesse, jamais de contenu ; dès qu'il respire, elle la retrouve.
 * Sans affichage : reçoit la durée de chaque image, rend la part de finesse à employer.
 */
const PALIERS = [1, 0.84, 0.7, 0.58];
const LOT = 24;
/** Au-delà de 21 ms par image (moins de 48 par seconde), l'œil voit la saccade ; sous 17,6 ms, l'écran est suivi. */
const LENT = 21;
const FLUIDE = 17.6;

export class Cadence {
  private rang = 0;
  private lot: number[] = [];
  private avant = 0;
  private calme = 0;
  private patience = 8000;
  private repos = 0;
  private montee = Infinity;

  get part(): number { return PALIERS[this.rang]; }

  /** `ms` : durée de la dernière image. Vrai si la finesse vient de changer. */
  mesurer(ms: number): boolean {
    // Un onglet qui revient, une page qui se charge : ce n'est pas une cadence.
    if (ms > 250) { this.lot = []; return false; }
    this.montee += ms;
    this.repos -= ms;
    this.lot.push(ms);
    if (this.lot.length < LOT) return false;
    const m = [...this.lot].sort((a, b) => a - b)[LOT >> 1];
    const duree = this.lot.reduce((a, b) => a + b);
    this.lot = [];
    // Moins de pixels n'a rien changé : la lenteur vient d'ailleurs, on rend l'image nette.
    if (this.avant && m > this.avant * 0.95 && m > LENT) {
      [this.avant, this.rang, this.repos] = [0, this.rang - 1, 30000];
      return true;
    }
    this.avant = 0;
    if (m > LENT) {
      this.calme = 0;
      if (this.rang === PALIERS.length - 1 || this.repos > 0) return false;
      // Remonter était trop tôt : on attendra plus longtemps la prochaine fois.
      if (this.montee < 4000) this.patience = Math.min(120000, this.patience * 2);
      this.avant = m;
      this.rang++;
      return true;
    }
    this.calme = m < FLUIDE ? this.calme + duree : 0;
    if (this.rang === 0 || this.calme < this.patience) return false;
    [this.calme, this.montee] = [0, 0];
    this.rang--;
    return true;
  }
}
