import type { Sorte } from '../marcheur/sac';
import { nourritBraise } from './feu';

/**
 * Un four, et ce que la chaleur fait des matières (VISION §7 quater, étape 4). Aucun affichage ici.
 * Aucune température n'est écrite d'avance : à chaque instant, on compte la chaleur que donne le feu et celle qui s'en va, le reste en découle.
 *  - ce qui brûle est limité par l'air qui entre : un four tire tout seul un peu, un soufflet bien plus ;
 *  - la chaleur part avec les fumées, à travers les murs, et rayonne par la bouche ;
 *  - une pièce chauffe à son rythme ; mouillée, elle reste à cent degrés, et trop pressée, sa vapeur la fait éclater ;
 *  - dans le charbon, le minerai perd son oxygène : il reste le métal, et des scories.
 * Grandeurs d'un vrai petit four d'argile ; tout suit l'horloge du monde.
 */
export type Combustible = 'bois' | 'charbon' | 'houille';
/** Énergie par kilo d'air (J), air par kilo brûlé (kg), énergie totale par kilo (J). Le bois perd une part de la sienne à chauffer sa propre vapeur. */
const BRULE: Record<Combustible, { parAir: number; air: number }> = { bois: { parAir: 1.8e6, air: 6 }, charbon: { parAir: 2.65e6, air: 11.5 }, houille: { parAir: 2.6e6, air: 10 } };
const CP = 1150, SIGMA = 5.67e-8;
/** `tire` : l'air qu'il aspire seul (kg/s, chaud) ; `pousse` : ce qu'ajoute un soufflet ; `murs` : ce que perdent ses parois (W/K) ; `bouche` : l'ouverture qui rayonne (m²) ; `masse` : la chaleur que gardent ses murs (J/K) ; `place` : combien de pièces. */
export interface Corps { tire: number; pousse: number; murs: number; bouche: number; masse: number; place: number; combustible: number }
export const FOURS: Record<'four' | 'forge', Corps> = {
  four: { tire: 0.0055, pousse: 0.0085, murs: 2.5, bouche: 0.035, masse: 2.2e4, place: 8, combustible: 12 },
  // Ouverte, la forge perd plus ; mais elle est petite, et son soufflet est fort.
  forge: { tire: 0.0035, pousse: 0.0135, murs: 2, bouche: 0.045, masse: 9e3, place: 2, combustible: 6 },
};
export interface Change {
  /** Il faut au moins cette chaleur (°C), pendant ce temps (s). */ a: number; duree: number;
  donne: Partial<Record<Sorte, number>>;
  /** Charbon que prend l'oxygène du minerai (kg). */ charbon?: number;
  /** Eau à chasser d'abord : part de sa masse. */ eau?: number;
  /** Ce qui se passe, en deux phrases. */ dit: [string, string];
}
/** Ce que la chaleur fait de chaque matière. */
export const CHALEUR: Partial<Record<Sorte, Change>> = {
  crue: { a: 600, duree: 1100, donne: { brique: 1 }, eau: 0.1, dit: ['Une brique.', 'Au-dessus de six cents degrés, l’argile perd l’eau de ses cristaux. Plus rien ne la ramollira.'] },
  potcru: { a: 600, duree: 1000, donne: { pot: 1 }, eau: 0.1, dit: ['Un pot de terre cuite.', 'Ses grains se sont soudés : il garde l’eau.'] },
  buche: { a: 330, duree: 1500, donne: { charbon: 2 }, dit: ['Du charbon de bois.', 'Chauffé sans air, le bois perd son eau et ses gaz. Ce qui reste brûle bien plus chaud.'] },
  malachite: { a: 1085, duree: 1300, donne: { cuivre: 1 }, charbon: 0.3, dit: ['Du cuivre.', 'Le charbon a pris l’oxygène de la pierre verte. À 1 085 degrés, le métal coule.'] },
  cassiterite: { a: 1000, duree: 1200, donne: { etain: 2 }, charbon: 0.2, dit: ['De l’étain.', 'Il fond déjà à 232 degrés, mais son minerai ne lâche son oxygène que vers mille.'] },
  hematite: { a: 1150, duree: 2400, donne: { loupe: 1 }, charbon: 0.5, dit: ['Une loupe de fer.', 'Le fer ne fond qu’à 1 538 degrés. Il reste en éponge, pleine de scories : il faut la battre rouge.'] },
  quartz: { a: 1064, duree: 900, donne: { or: 1 }, dit: ['Une goutte d’or.', 'Il n’était lié à rien : il a suffi de le fondre.'] },
  fer: { a: 930, duree: 2600, donne: { acier: 1 }, charbon: 0.12, dit: ['De l’acier.', 'Des heures dans le charbon rouge : un peu de carbone s’est glissé entre les atomes du fer.'] },
};
/** Ce que deviennent deux matières fondues ensemble. */
export interface Fusion { prend: Partial<Record<Sorte, number>>; s: Sorte; n: number; a: number; duree: number; dit: [string, string] }
export const FUSIONS: Fusion[] = [
  // Neuf parts de cuivre, une d'étain.
  { prend: { cuivre: 2, etain: 1 }, s: 'bronze', n: 2, a: 1000, duree: 700, dit: ['Du bronze.', 'Un peu d’étain gêne les atomes du cuivre : ils ne glissent plus. Il est plus dur que les deux.'] },
  // Le sable seul ne fond qu'à 1 700 °C ; la potasse de la cendre l'abaisse de cinq cents degrés.
  { prend: { sable: 1, cendre: 3 }, s: 'verre', n: 3, a: 1150, duree: 1500, dit: ['Du verre.', 'Seul, le sable ne fond qu’à 1 700 degrés. La cendre défait ses liens, et il coule bien plus tôt.'] },
];
const PEUT = FUSIONS.flatMap((f) => Object.keys(f.prend) as Sorte[]);
export const enfourne = (s: Sorte): boolean => !!CHALEUR[s] || PEUT.includes(s);

export interface Piece { s: Sorte; masse: number; T: number; /** Eau qui lui reste (kg). */ eau: number; /** Où en est ce qui la change (0 à 1). */ fait: number; etat: 'chauffe' | 'pret' | 'eclate' }
/** Une pièce trop chaude pour la vapeur qu'elle retient (W de trop par kilo). */
const ECLATE = 600, VAPEUR = 2.4e6, C_PIECE = 900;

export class Four {
  readonly corps: Corps;
  charge: Piece[] = [];
  /** Ce qui reste à brûler (kg), et l'eau qu'il porte. */
  readonly feu: Record<Combustible, number> = { bois: 0, charbon: 0, houille: 0 };
  T: number; allume = false; /** L'air que l'on pousse (0 à 1). */ souffle = 0;
  /** Puissance (W), et ce qui est parti en scories et en fumée (kg). */
  puissance = 0; scories = 0; parti = 0; /** Ce que le bois et le charbon ont laissé (kg). */ cendre = 0;
  constructor(readonly quoi: 'four' | 'forge', T = 15) { this.corps = FOURS[quoi]; this.T = T; }
  get combustible(): number { return this.feu.bois + this.feu.charbon + this.feu.houille; }
  get place(): number { return this.corps.place - this.charge.length; }
  get prets(): Piece[] { return this.charge.filter((p) => p.etat !== 'chauffe'); }
  /** Il attend de l'air : la chaleur qu'il lui faut encore, pour ce qu'il contient (°C) ; 0 : elle suffit. */
  get vise(): number { return this.charge.reduce((s, p) => (p.etat === 'chauffe' ? Math.max(s, this.change(p)?.a ?? 0) : s), 0); }

  mettre(s: Sorte, masse: number): boolean {
    if (!this.place || !enfourne(s)) return false;
    this.charge.push({ s, masse, T: 15, eau: masse * (CHALEUR[s]?.eau ?? 0), fait: 0, etat: 'chauffe' }); return true;
  }
  nourrir(q: Combustible, kg: number): boolean { if (this.combustible + kg > this.corps.combustible + 1e-9) return false; this.feu[q] += kg; return true; }
  /** Les pièces qui, réunies, vont fondre ensemble. */
  private fusion(): { f: Fusion; l: Piece[] } | null { for (const f of FUSIONS) { const l = (Object.entries(f.prend) as [Sorte, number][]).map(([s, n]) => this.charge.filter((p) => p.s === s && p.etat === 'chauffe').slice(0, n)); if (l.every((q, i) => q.length === Object.values(f.prend)[i])) return { f, l: l.flat() }; } return null; }
  private change(p: Piece): { a: number; duree: number } | null { const u = this.fusion(); return CHALEUR[p.s] ?? (u?.l.includes(p) ? u.f : null); }

  /** `dt` : secondes à l'horloge du monde ; `air` : °C dehors, et part d'oxygène. */
  avancer(dt: number, air: { T: number; o2: number }): void { const n = Math.min(2000, Math.max(1, Math.ceil(dt / 5))); for (let i = 0; i < n; i++) this.pas(dt / n, air); }
  private pas(dt: number, { T: dehors, o2 }: { T: number; o2: number }): void {
    const { corps: c, feu } = this, total = this.combustible, k = nourritBraise(o2);
    if (this.allume && (total < 1e-4 || k <= 0)) this.allume = false;
    let P = 0; const chaud = this.T - dehors;
    const air = this.allume ? c.tire * (0.35 + 0.65 * Math.sqrt(Math.max(0, chaud) / 1000)) + c.pousse * this.souffle : 0;
    if (this.allume) for (const q of Object.keys(BRULE) as Combustible[]) {
      const kg = Math.min(feu[q], ((air * k * dt) / BRULE[q].air) * (feu[q] / total)); feu[q] -= kg; if (feu[q] < 1e-4) feu[q] = 0; this.parti += kg; if (q !== 'houille') { const c = kg * (q === 'bois' ? 0.012 : 0.03); this.cendre += c; this.parti -= c; } P += (kg * BRULE[q].air * BRULE[q].parAir) / dt;
    }
    this.puissance = P;
    const K = this.T + 273, perd = air * CP * chaud + c.murs * chaud + SIGMA * c.bouche * (this.allume ? 1 : 0.35) * (K ** 4 - (dehors + 273) ** 4);
    this.T = Math.max(dehors, this.T + ((P - perd) * dt) / c.masse);
    for (const p of this.charge) {
      const tau = 700 * (p.masse / 2) ** 0.6, W = ((this.T - p.T) * p.masse * C_PIECE) / tau; p.T += (W * dt) / (p.masse * C_PIECE);
      if (p.eau > 0.01 * p.masse && p.T > 100) {
        const trop = ((p.T - 100) * p.masse * C_PIECE) / dt; p.T = 100;
        if (trop / p.masse > ECLATE && p.etat === 'chauffe') { p.etat = 'eclate'; p.eau = 0; }
        const part = Math.min(p.eau, (trop * dt) / VAPEUR); p.eau -= part; this.parti += part; p.masse -= part;
      }
      if (p.etat !== 'chauffe') continue;
      const r = CHALEUR[p.s]; if (!r) continue;
      // Sans charbon autour de lui, le minerai garde son oxygène.
      if (p.T >= r.a && (!r.charbon || feu.charbon > 0)) {
        const d = Math.min(1 - p.fait, dt / r.duree); p.fait += d;
        if (r.charbon) { const kg = Math.min(feu.charbon, d * r.charbon); feu.charbon -= kg; this.parti += kg; }
        if (p.fait >= 1 - 1e-9) p.etat = 'pret';
      }
    }
    const u = this.fusion(); if (u && u.l.every((p) => p.T >= u.f.a)) { const { f, l } = u; for (const p of l) p.fait += dt / f.duree; if (l.every((p) => p.fait >= 1)) { for (const p of l) this.charge.splice(this.charge.indexOf(p), 1); for (let i = 0; i < f.n; i++) this.charge.push({ s: f.s, masse: l.reduce((s, p) => s + p.masse, 0) / f.n, T: this.T, eau: 0, fait: 1, etat: 'pret' }); } }
  }
  /** Sort une pièce : ce qu'elle est devenue. Ce qui n'est pas prêt ressort tel quel. */
  sortir(p: Piece, masse: (s: Sorte) => number): { donne: Partial<Record<Sorte, number>>; dit: [string, string] } {
    this.charge.splice(this.charge.indexOf(p), 1);
    if (p.etat === 'eclate') { this.scories += p.masse; return { donne: {}, dit: ['Elle a éclaté.', 'L’eau qu’elle gardait est devenue vapeur trop vite. Chauffe doucement au début, sans souffler.'] }; }
    const u = FUSIONS.find((q) => q.s === p.s); if (u) { this.scories += Math.max(0, p.masse - masse(p.s)); return { donne: { [p.s]: 1 }, dit: u.dit }; }
    const r = CHALEUR[p.s]; if (!r || p.etat !== 'pret') return { donne: { [p.s]: 1 }, dit: ['Elle n’était pas prête.', ''] };
    this.scories += Math.max(0, p.masse - Object.entries(r.donne).reduce((s, [q, n]) => s + masse(q as Sorte) * n!, 0)); return { donne: r.donne, dit: r.dit };
  }
  /** Ce que l'on verrait à l'œil nu : du rouge sombre à 550 °C, au blanc jaune à 1 200 °C (0 à 1). */
  get rouge(): number { return Math.min(1, Math.max(0, (this.T - 480) / 720)); }
}
/** La chaleur où il se tient, une fois réglé, sans rien à cuire. */
export function tenue(quoi: 'four' | 'forge', q: Combustible, souffle: number, o2 = 0.21, T = 15): number {
  const f = new Four(quoi, T); f.allume = true; f.T = 600; f.souffle = souffle;
  for (let i = 0; i < 240 && (i < 1 || f.allume); i++) { f.feu[q] = 5; f.avancer(120, { T, o2 }); }
  return f.allume ? f.T : T;
}
