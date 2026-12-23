import { Animal, GAZELLE, type Espece } from './animal';
import { percer, plaie, type Endroit, type LoisPlaies } from './blessures';
import { HUMAIN, type Marche } from './marche';
import type { Vivant } from '../marcheur/humain';

/**
 * L'humain, tel qu'un lion le trouve : un corps parmi les autres (VISION §7 bis, survie, étape 4). Sans affichage.
 * Il n'a ni instinct ni vie à lui ici : sa place est celle du corps que l'on mène, sa vie est celle de `marcheur/humain.ts`. Ce que le lion lui fait y est écrit.
 */
const ESPECE: Espece = { ...GAZELLE, nom: 'Humain', corps: { ...HUMAIN } };
export class Homme extends Animal {
  private vivant: Vivant | null = null;
  /** Un feu tout près : aucun lion n'approche. */
  feu = false;
  constructor(marche: Marche) {
    super(ESPECE, marche.lieu);
    Object.assign(this, { marche, cornes: false });
  }
  /** Le corps d'aujourd'hui ; `null` : ce n'est plus un humain, il n'y a plus de proie. */
  suivre(v: Vivant | null, feu: boolean): boolean {
    [this.vivant, this.feu] = [v, feu];
    this.mort = v && !v.mort ? null : 'lion';
    if (this.mort) this.tenue = null;
    if (v) this.espece.corps.masse = v.masse;
    return !this.mort;
  }
  /** Un humain court moins vite qu'aucune gazelle : 6 m/s, quand il va bien. */
  limite(): number { return 6.2 * (this.vivant?.force ?? 1); }
  alarmer(): void { /* sa peur est celle du joueur */ }
  blesser(ou: Endroit, energie: number, longueur: number, l: LoisPlaies): number {
    const p = percer(energie, l.chair, longueur);
    if (p > 0.002) this.vivant?.plaies.push(plaie(ou, p, ou === 'gorge' ? 2 : 3));
    return p;
  }
}
