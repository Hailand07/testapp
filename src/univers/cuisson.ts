/**
 * Cuire (VISION §7 bis, survie, étape 4). Aucun affichage ici.
 * Un morceau de viande près d'un feu reçoit sa chaleur et en rend à l'air. À soixante degrés ses protéines se défont : elle est cuite.
 * Tant qu'il lui reste de l'eau, elle ne dépasse pas cent degrés ; sèche, elle noircit. Tout suit l'horloge du monde.
 */
const CHALEUR = 3400, SURFACE = 0.03, REND = 14, VAPEUR = 2.4e6;
export class Morceau {
  /** Chaleur (°C), eau (L), cuisson et charbon (0 à 1). */
  T: number; eau: number; cuit = 0; noir = 0;
  constructor(readonly masse: number, T = 15) { this.T = T; this.eau = masse * 0.65; }
  get etat(): 'cru' | 'cuit' | 'noir' { return this.noir > 0.5 ? 'noir' : this.cuit >= 1 ? 'cuit' : 'cru'; }
  /** `monde` : secondes ; `recu` : chaleur du feu (W/m²) ; `air` : °C. */
  avancer(monde: number, recu: number, air: number): void {
    const n = Math.max(1, Math.ceil(monde / 20)), dt = monde / n;
    for (let i = 0; i < n; i++) {
      const W = SURFACE * (0.8 * recu - REND * (this.T - air)), C = CHALEUR * (0.35 * this.masse + this.eau);
      this.T += (W * dt) / C;
      if (this.T > 100 && this.eau > 0.02 * this.masse) { this.eau = Math.max(0, this.eau - ((this.T - 100) * C) / VAPEUR); this.T = 100; }
      if (this.T > 60) this.cuit = Math.min(1, this.cuit + (dt * Math.min(3, (this.T - 55) / 12)) / 700);
      if (this.T > 160) this.noir = Math.min(1, this.noir + dt / 400);
    }
  }
}
