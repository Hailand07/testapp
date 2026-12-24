import type { Sac, Sorte } from './sac';

/**
 * Ce que l'on bâtit pièce par pièce (VISION §7 ter). Aucun affichage ici.
 * Un atelier n'ouvre pas une liste : il permet des gestes que les mains nues ne permettent pas (`fabrique.ts`). On apporte les matières en autant de voyages qu'il faut.
 */
export type Batisse = 'lit' | 'etabli' | 'coffre' | 'four' | 'forge' | 'laboratoire' | 'armurerie';
export interface Plan {
  nom: string;
  /** Les pièces, dans l'ordre où l'on aime les poser. */
  besoin: readonly (readonly [Sorte, number])[];
  /** Longueur, profondeur, hauteur (m). */
  long: number; large: number; haut: number;
  /** Ce que ses pieds rattrapent d'une pente (m). */
  pente: number;
  /** Ce qu'il change, en une phrase. */
  permet: string;
  /** Ce qu'il garde (L), s'il garde quelque chose. */
  volume?: number;
}
export const PLANS: Record<Batisse, Plan> = {
  lit: { nom: 'un lit', besoin: [['baton', 6], ['corde', 2], ['fibre', 6]], long: 2, large: 0.86, haut: 0.3, pente: 0.3, permet: 'Couché dessus, tu dors jusqu’au matin. La terre froide ne prend plus ta chaleur.' },
  etabli: { nom: 'un établi', besoin: [['baton', 4], ['corde', 2], ['buche', 3]], long: 1.02, large: 0.5, haut: 0.82, pente: 0.4, permet: 'Il tient la pièce à ta place : tes deux mains fendent, percent et polissent.' },
  coffre: { nom: 'un coffre', besoin: [['planche', 10], ['corde', 2]], long: 0.52, large: 0.34, haut: 0.36, pente: 0.12, permet: 'Il garde ce que ton dos ne peut pas porter.', volume: 50 },
  four: { nom: 'un four', besoin: [['pierre', 8], ['argile', 4]], long: 0.84, large: 0.84, haut: 1.02, pente: 0.3, permet: 'Ses murs gardent la chaleur. Il cuit l’argile, fait du charbon, et fond ce qui peut fondre.' },
  forge: { nom: 'une forge', besoin: [['brique', 8], ['argile', 1], ['soufflet', 1], ['buche', 1], ['pierre', 2]], long: 1.6, large: 0.6, haut: 0.98, pente: 0.3, permet: 'Un feu, un soufflet, une enclume : le métal rouge se laisse battre.' },
  laboratoire: { nom: 'un laboratoire', besoin: [['baton', 4], ['corde', 2], ['planche', 4], ['verre', 3], ['pot', 1]], long: 1.2, large: 0.56, haut: 0.88, pente: 0.4, permet: 'Du verre laisse voir ce que l’eau, la chaleur et les pierres font entre elles.' },
  armurerie: { nom: 'une armurerie', besoin: [['buche', 2], ['planche', 6], ['baton', 4], ['corde', 2], ['polie', 1]], long: 1.5, large: 0.56, haut: 0.86, pente: 0.3, permet: 'On y dessine une arme à sa vraie taille. Ce qu’elle vaudra vient de sa forme.' },
};
/** Une pièce posée toutes les tant de secondes, pour un adulte en forme. */
export const PAR_PIECE = 1.5;

export class Chantier {
  readonly plan: Plan;
  readonly mis = new Map<Sorte, number>();
  constructor(readonly quoi: Batisse) { this.plan = PLANS[quoi]; }
  a(s: Sorte): number { return this.mis.get(s) ?? 0; }
  get manque(): [Sorte, number][] { return this.plan.besoin.map(([s, n]): [Sorte, number] => [s, n - this.a(s)]).filter(([, n]) => n > 0); }
  get fini(): boolean { return this.manque.length === 0; }
  /** La pièce suivante que ce sac peut donner. */
  suivante(sac: Sac): Sorte | null { return this.manque.find(([s]) => sac.nombre(s) > 0)?.[0] ?? null; }
  /** Une pièce passe du sac au chantier. */
  poser(sac: Sac): Sorte | null { const s = this.suivante(sac); if (s && sac.sortir(s)) { this.mis.set(s, this.a(s) + 1); return s; } return null; }
}
