/**
 * Ce que l'on récolte et ce que l'on porte (VISION §7 bis, survie, étape 2). Aucun affichage ici.
 * Une matière est une suite de propriétés : sa masse, sa place, son énergie si elle se mange. Le sac n'a pas de cases : il a un volume, et un poids que l'on sent.
 */
export type Sorte = 'bois' | 'vert' | 'buche' | 'baton' | 'pierre' | 'eclat' | 'taillant' | 'fibre' | 'corde' | 'fruit' | 'viande' | 'cuite' | 'peau' | 'planche' | 'polie' | 'terre' | 'sable' | 'argile'
  | 'malachite' | 'cassiterite' | 'hematite' | 'houille' | 'quartz' | 'charbon' | 'crue' | 'brique' | 'potcru' | 'pot' | 'plein' | 'cuivre' | 'etain' | 'bronze' | 'loupe' | 'fer' | 'or' | 'soufflet'
  | 'cendre' | 'verre' | 'acier' | 'mer' | 'sel' | 'orage' | 'balle';
export interface Matiere {
  nom: string; pluriel: string;
  /** Masse (kg) et place (L) d'un morceau. */
  masse: number; volume: number;
  /** Ce qu'il donne quand on le mange : énergie (J), eau (L). Absent : il ne se mange pas. */
  mange?: { energie: number; eau: number; /** Ce qui en reste dans la main. */ reste?: Sorte };
  /** Il brûle, et porte cette part d'eau quand on le ramasse. */
  brule?: { eau: number };
}
export const MATIERES: Record<Sorte, Matiere> = {
  bois: { nom: 'une branche morte', pluriel: 'branches mortes', masse: 0.6, volume: 2.2, brule: { eau: 0 } },
  vert: { nom: 'une branche verte', pluriel: 'branches vertes', masse: 0.8, volume: 2.4, brule: { eau: 0.45 } },
  buche: { nom: 'une bûche', pluriel: 'bûches', masse: 4, volume: 7, brule: { eau: 0.3 } },
  baton: { nom: 'un bâton taillé', pluriel: 'bâtons taillés', masse: 0.45, volume: 1.2, brule: { eau: 0 } },
  pierre: { nom: 'une pierre', pluriel: 'pierres', masse: 0.7, volume: 0.28 },
  eclat: { nom: 'un éclat tranchant', pluriel: 'éclats tranchants', masse: 0.08, volume: 0.04 },
  taillant: { nom: 'une pierre taillée', pluriel: 'pierres taillées', masse: 0.6, volume: 0.25 },
  fibre: { nom: 'une poignée de fibres', pluriel: 'poignées de fibres', masse: 0.05, volume: 0.5, brule: { eau: 0 } },
  corde: { nom: 'une corde', pluriel: 'cordes', masse: 0.1, volume: 0.4 },
  // Un fruit sauvage : petit, de l'eau et un peu de sucre (2,3 MJ par kilo).
  fruit: { nom: 'un fruit', pluriel: 'fruits', masse: 0.12, volume: 0.18, mange: { energie: 2.8e5, eau: 0.1 } },
  // Un demi-kilo de gibier maigre porte 2,5 MJ. Crue, elle se digère mal : le corps n'en garde que six dixièmes ; cuite, presque tout, mais elle a perdu de son eau.
  viande: { nom: 'un morceau de viande crue', pluriel: 'morceaux de viande crue', masse: 0.5, volume: 0.45, mange: { energie: 1.5e6, eau: 0.25 } },
  cuite: { nom: 'un morceau de viande grillée', pluriel: 'morceaux de viande grillée', masse: 0.36, volume: 0.36, mange: { energie: 2.35e6, eau: 0.15 } },
  peau: { nom: 'une peau', pluriel: 'peaux', masse: 1.1, volume: 3 },
  // Un demi-mètre de long, quinze centimètres de large, trois d'épaisseur.
  planche: { nom: 'une planche', pluriel: 'planches', masse: 1.4, volume: 2.3, brule: { eau: 0.2 } },
  polie: { nom: 'une pierre polie', pluriel: 'pierres polies', masse: 0.5, volume: 0.2 },
  // Remuée, la terre prend un quart de place en plus.
  terre: { nom: 'une motte de terre', pluriel: 'mottes de terre', masse: 3, volume: 2.2 },
  sable: { nom: 'une brassée de sable', pluriel: 'brassées de sable', masse: 3, volume: 2.1 },
  argile: { nom: 'une boule d’argile', pluriel: 'boules d’argile', masse: 3, volume: 2 },
  malachite: { nom: 'un minerai de cuivre', pluriel: 'minerais de cuivre', masse: 2, volume: 0.9 },
  cassiterite: { nom: 'un minerai d’étain', pluriel: 'minerais d’étain', masse: 2, volume: 0.8 },
  hematite: { nom: 'un minerai de fer', pluriel: 'minerais de fer', masse: 2, volume: 0.75 },
  houille: { nom: 'un morceau de houille', pluriel: 'morceaux de houille', masse: 0.8, volume: 0.9, brule: { eau: 0.03 } },
  quartz: { nom: 'un quartz doré', pluriel: 'quartz dorés', masse: 1.5, volume: 0.75 },
  charbon: { nom: 'un charbon de bois', pluriel: 'charbons de bois', masse: 0.35, volume: 1.2, brule: { eau: 0.03 } },
  crue: { nom: 'une brique crue', pluriel: 'briques crues', masse: 2.4, volume: 1.4 },
  brique: { nom: 'une brique', pluriel: 'briques', masse: 2, volume: 1.2 },
  potcru: { nom: 'un pot cru', pluriel: 'pots crus', masse: 1.9, volume: 3 },
  pot: { nom: 'un pot vide', pluriel: 'pots vides', masse: 1.6, volume: 3 },
  // Deux litres : de quoi passer une journée loin de l'eau.
  plein: { nom: 'un pot d’eau', pluriel: 'pots d’eau', masse: 3.6, volume: 3, mange: { energie: 0, eau: 2, reste: 'pot' } },
  cuivre: { nom: 'un lingot de cuivre', pluriel: 'lingots de cuivre', masse: 0.5, volume: 0.06 },
  etain: { nom: 'un grain d’étain', pluriel: 'grains d’étain', masse: 0.1, volume: 0.02 },
  bronze: { nom: 'un lingot de bronze', pluriel: 'lingots de bronze', masse: 0.5, volume: 0.06 },
  loupe: { nom: 'une loupe de fer', pluriel: 'loupes de fer', masse: 1, volume: 0.4 },
  fer: { nom: 'un lingot de fer', pluriel: 'lingots de fer', masse: 0.5, volume: 0.07 },
  or: { nom: 'une goutte d’or', pluriel: 'gouttes d’or', masse: 0.01, volume: 0.001 },
  soufflet: { nom: 'un soufflet', pluriel: 'soufflets', masse: 2, volume: 5 },
  // Cinq kilos de bois n'en laissent qu'une poignée.
  cendre: { nom: 'une poignée de cendre', pluriel: 'poignées de cendre', masse: 0.03, volume: 0.06 },
  verre: { nom: 'un morceau de verre', pluriel: 'morceaux de verre', masse: 0.8, volume: 0.35 },
  acier: { nom: 'un lingot d’acier', pluriel: 'lingots d’acier', masse: 0.5, volume: 0.07 },
  mer: { nom: 'un pot d’eau de mer', pluriel: 'pots d’eau de mer', masse: 3.6, volume: 3 },
  // Inventée : elle rend l'énergie de la foudre, et l'on n'en sait rien d'autre.
  orage: { nom: 'une pierre d’orage', pluriel: 'pierres d’orage', masse: 0.6, volume: 0.25 },
  balle: { nom: 'une balle', pluriel: 'balles', masse: 0.02, volume: 0.006 },
  sel: { nom: 'une poignée de sel', pluriel: 'poignées de sel', masse: 0.03, volume: 0.03 },
};
export const SORTES = Object.keys(MATIERES) as Sorte[];

export class Sac {
  readonly contenu = new Map<Sorte, number>();
  /** Les objets rangés : seule leur masse compte ici. */
  readonly outils: { readonly nom: string; readonly masse: number }[] = [];
  /** Dureté moyenne des pierres de chaque sorte (0 à 1). */
  private readonly durs = new Map<Sorte, number>();
  /** `volume` : ce qu'il contient (L) ; `force` : ce que son porteur peut soulever (kg). */
  constructor(readonly volume: number, readonly force: number) {}
  /** Le sac d'un corps de cette masse (kg) : trente litres et la moitié de son poids pour un adulte. */
  static pour(masse: number): Sac { return new Sac((30 * masse) / 70, masse * 0.5); }

  private somme(f: (m: Matiere) => number): number { let s = 0; for (const [q, n] of this.contenu) s += n * f(MATIERES[q]); return s; }
  get masse(): number { return this.somme((m) => m.masse) + this.outils.reduce((s, o) => s + o.masse, 0); }
  get place(): number { return this.somme((m) => m.volume) + this.outils.length; }
  /** Le plus gênant des deux : la place prise, ou le poids (0 à 1). */
  get plein(): number { return Math.min(1, Math.max(this.masse / this.force, this.place / this.volume)); }
  nombre(s: Sorte): number { return this.contenu.get(s) ?? 0; }
  get vide(): boolean { return this.contenu.size === 0; }
  dur(s: Sorte): number { return this.durs.get(s) ?? 0.75; }

  peut(s: Sorte): boolean { const m = MATIERES[s]; return this.masse + m.masse <= this.force + 1e-9 && this.place + m.volume <= this.volume + 1e-9; }
  /** Rend combien y sont vraiment entrés. */
  mettre(s: Sorte, n = 1, dur = 0.75): number {
    let k = 0;
    while (k < n && this.peut(s)) { const a = this.nombre(s); this.durs.set(s, (this.dur(s) * a + dur) / (a + 1)); this.contenu.set(s, a + 1); k++; }
    return k;
  }
  /** Ranger un objet, s'il ne pèse pas trop. */
  ranger(o: { nom: string; masse: number }): boolean { if (this.masse + o.masse > this.force || this.place + 1 > this.volume) return false; this.outils.push(o); return true; }
  /** Échange ces matières contre d'autres : tout, ou rien si l'une manque. Rend ce qui n'a pas tenu. */
  changer(prend: Partial<Record<Sorte, number>>, donne: Partial<Record<Sorte, number>>, dur = 0.75): Sorte[] | null {
    const de = Object.entries(prend) as [Sorte, number][];
    if (de.some(([s, n]) => this.nombre(s) < n)) return null;
    for (const [s, n] of de) for (let i = 0; i < n; i++) this.sortir(s);
    return (Object.entries(donne) as [Sorte, number][]).flatMap(([s, n]) => Array<Sorte>(n - this.mettre(s, n, dur)).fill(s));
  }
  sortir(s: Sorte): boolean {
    const n = this.nombre(s);
    if (!n) return false;
    if (n === 1) this.contenu.delete(s); else this.contenu.set(s, n - 1);
    return true;
  }
  /** Prend tout ce qui tient dans un autre sac. */
  reprendre(o: Sac): void { for (const [s, n] of [...o.contenu]) { const k = this.mettre(s, n, o.dur(s)); if (k === n) o.contenu.delete(s); else o.contenu.set(s, n - k); } }
}

/** Ce que la terre offre au pied d'un arbre, ou entre les arbres. */
export interface Trouvaille { cle: string; sorte: Sorte; /** Vers l'est, vers le sud (m). */ x: number; z: number; cap: number; /** Pour une pierre : sa dureté (0 à 1). */ dur?: number }
const tire = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/**
 * Ce qui est tombé d'un arbre : un arbre perd ses branches en vieillissant, et porte des fruits s'il est feuillu, et adulte.
 * `cle` est celle de l'arbre : le même arbre donne toujours la même chose, au même endroit.
 */
export function tombe(cle: string, graine: number, o: { h: number; large: number; conifere: boolean }): Trouvaille[] {
  if (o.h < 3) return [];
  const r: Trouvaille[] = [], place = (k: number, s: Sorte): void => {
    const an = tire(graine, k) * 2 * Math.PI, d = 0.7 + tire(graine, k + 0.5) * Math.max(0.6, o.large * 1.1);
    r.push({ cle: `${cle}/${k}`, sorte: s, x: Math.cos(an) * d, z: Math.sin(an) * d, cap: tire(graine, k + 0.7) * 6.28 });
  };
  const branches = Math.floor(tire(graine, 1) * 2.6 * Math.min(1, o.h / 9) + 0.35);
  for (let i = 0; i < branches; i++) place(10 + i, 'bois');
  if (!o.conifere && o.h > 4.5 && tire(graine, 2) < 0.4) { const n = 2 + Math.floor(3 * tire(graine, 3)); for (let i = 0; i < n; i++) place(20 + i, 'fruit'); }
  if (tire(graine, 4) < 0.3) { place(30, 'pierre'); r[r.length - 1].dur = 0.2 + 0.8 * tire(graine, 5); }
  return r;
}
