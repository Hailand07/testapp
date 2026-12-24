import type { Sorte } from './sac';

/**
 * Le laboratoire : une fiole, une flamme, et ce que les matières font entre elles (VISION §7 ter et quater, étape 6). Aucun affichage ici, et aucune recette.
 * On ne sait pas d'avance ce qu'un mélange donne. À chaque instant :
 *  - les charges se compensent : c'est ce qui fixe l'acidité ;
 *  - une pierre se défait tant que l'eau n'en est pas pleine, et se reforme si elle l'est trop ;
 *  - un métal cède ses électrons à qui les tient mieux que lui : c'est leur potentiel, mesuré, qui décide ;
 *  - un gaz que l'eau ne peut plus garder s'en va en bulles ;
 *  - la chaleur reçue chauffe l'eau, puis l'arrache. L'eau bout quand sa vapeur pousse autant que l'air.
 * Rien ne se perd : ce qui manque dans la fiole est dans l'air ou dans le ballon d'à côté. Quantités en moles, masses en grammes, eau en grammes.
 */
export type Ion = 'Na' | 'K' | 'Cu' | 'Fe' | 'Sn' | 'Ca' | 'Cl' | 'A' | 'C';
export type Solide = 'NaCl' | 'CaCO3' | 'malachite' | 'cuivre' | 'fer' | 'etain' | 'or' | 'sable';
export type Gaz = 'CO2' | 'H2' | 'O2' | 'N2';
/** g/mol. `A` : l'acide des fruits, compté par proton (un tiers d'acide citrique). `C` : le carbone dissous, compté en CO₂. */
export const MOLAIRE = { Na: 22.99, K: 39.1, Cu: 63.55, Fe: 55.85, Sn: 118.7, Ca: 40.08, Cl: 35.45, A: 64.04, C: 44.01, NaCl: 58.44, CaCO3: 100.09, malachite: 221.1, cuivre: 63.55, fer: 55.85, etain: 118.7, or: 197, sable: 60.08, CO2: 44.01, H2: 2.016, O2: 32, N2: 28.01, H2O: 18.015, H: 1.008 } as const;
const CHARGE: Partial<Record<Ion, number>> = { Na: 1, K: 1, Cu: 2, Fe: 2, Sn: 2, Ca: 2, Cl: -1 };
/** Constantes à 25 °C : eau, acide du fruit, acide carbonique (deux fois), calcaire ; CO₂ que garde un kilo d'eau sous une atmosphère (mol) ; sel que garde un kilo d'eau (mol). */
const KW = 1e-14, KA = 10 ** -3.13, K1 = 10 ** -6.35, K2 = 10 ** -10.33, KSP = 10 ** -8.48, HENRY = 0.034, SEL_MAX = 6.14;
/** Malachite + 4 H⁺ ⇌ 2 Cu²⁺ + CO₂ + 3 H₂O : [Cu]²·[CO₂] / [H]⁴ à l'équilibre. */
const KMAL = 10 ** 12.9;
/** Ce qu'un métal tient à ses électrons (V), face à l'hydrogène pris pour zéro. */
export const POTENTIEL = { or: 1.5, cuivre: 0.342, H2: 0, etain: -0.138, fer: -0.447 } as const;
const METAL = { cuivre: 'Cu', fer: 'Fe', etain: 'Sn' } as const;
type Actif = keyof typeof METAL;
const CP = 4.186, LV = 2257, R = 8.314;
/** Un litre et demi de verre ; la flamme donne huit cents watts, ses parois en perdent un par degré et demi. */
export const FIOLE = { volume: 1500, eau: 1000, flamme: 800, perd: 1.6 } as const;

/** La température où l'eau bout sous cette pression (°C) : loi de Clausius et Clapeyron. */
export const ebullition = (Pa: number): number => 1 / (1 / 373.15 - (R * Math.log(Pa / 101325)) / (LV * MOLAIRE.H2O)) - 273.15;
/** Ce que pèse l'air au-dessus de cette altitude (Pa) : il pousse d'autant plus que la Terre l'attire. */
export const pressionA = (m: number, g = 9.81): number => 101325 * (g / 9.81) * Math.exp((-m / 8400) * (g / 9.81));
/** Ce que donne une pile : l'écart entre deux métaux, corrigé par ce qu'ils ont déjà dissous (loi de Nernst). */
export const nernst = (E0: number, z: number, c: number, T = 25): number => E0 + ((R * (T + 273.15)) / (z * 96485)) * Math.log(Math.max(1e-6, c));

/** Une dose de chaque matière, et ce qu'elle apporte. `par` : combien de doses dans un morceau du sac. */
interface Dose { g: number; par: number; nom: string; eau?: number; ions?: Partial<Record<Ion, number>>; solide?: Partial<Record<Solide, number>>; /** Ce que l'on rend au sac quand le morceau est fini. */ reste?: Sorte }
const mol = (g: number, s: keyof typeof MOLAIRE): number => g / MOLAIRE[s];
export const DOSES: Partial<Record<Sorte, Dose>> = {
  plein: { g: 250, par: 8, nom: 'de l’eau', eau: 250, reste: 'pot' },
  // L'eau de mer : trente-cinq grammes de sel par litre.
  mer: { g: 250, par: 8, nom: 'de l’eau de mer', eau: 241.25, ions: { Na: mol(8.75, 'NaCl'), Cl: mol(8.75, 'NaCl') }, reste: 'pot' },
  // Un fruit sauvage, acide : cinq grammes d'acide pour cent d'eau.
  fruit: { g: 105, par: 1, nom: 'le jus d’un fruit', eau: 100, ions: { A: mol(5, 'A') } },
  // La cendre du bois : un dixième de potasse, qui se dissout, et surtout du calcaire.
  cendre: { g: 10, par: 3, nom: 'une pincée de cendre', eau: 0.18, ions: { K: 2 * (1.4 / 138.2), C: 1.4 / 138.2 }, solide: { CaCO3: mol(6, 'CaCO3'), sable: mol(2.6, 'sable') } },
  malachite: { g: 10, par: 200, nom: 'de la malachite en poudre', solide: { malachite: mol(6, 'malachite'), sable: mol(4, 'sable') } },
  sel: { g: 10, par: 3, nom: 'une pincée de sel', solide: { NaCl: mol(10, 'NaCl') } },
  sable: { g: 10, par: 300, nom: 'du sable', solide: { sable: mol(10, 'sable') } },
  fer: { g: 10, par: 50, nom: 'de la limaille de fer', solide: { fer: mol(10, 'fer') } }, acier: { g: 10, par: 50, nom: 'de la limaille d’acier', solide: { fer: mol(10, 'fer') } },
  cuivre: { g: 10, par: 50, nom: 'de la limaille de cuivre', solide: { cuivre: mol(10, 'cuivre') } }, etain: { g: 10, par: 10, nom: 'de l’étain râpé', solide: { etain: mol(10, 'etain') } },
  or: { g: 10, par: 1, nom: 'une goutte d’or', solide: { or: mol(10, 'or') } },
};
export type Fait = 'dissout' | 'cristal' | 'bout' | 'co2' | 'neutre' | 'verdit' | 'pierre' | 'h2' | 'depot' | 'rien' | 'eteint' | 'claque' | 'pile' | 'inerte';
/** Ce que l'on voit, ce qui se passe, et l'équation. */
export const FAITS: Record<Fait, { titre: string; texte: string; equation: string }> = {
  dissout: { titre: 'Le sel disparaît.', texte: 'Il est encore là : l’eau a séparé ses deux moitiés, et les tient à l’écart.', equation: 'NaCl → Na⁺ + Cl⁻' },
  cristal: { titre: 'Des cristaux.', texte: 'L’eau s’en va, le sel reste. Il se range en cubes.', equation: 'Na⁺ + Cl⁻ → NaCl' },
  bout: { titre: 'L’eau bout.', texte: 'Sa vapeur pousse aussi fort que l’air. En altitude, l’air pousse moins : elle bout plus tôt.', equation: 'H₂O liquide → H₂O vapeur' },
  co2: { titre: 'Ça mousse.', texte: 'L’acide défait la pierre : un gaz s’en échappe, plus lourd que l’air. Approche une flamme.', equation: 'CaCO₃ + 2 H⁺ → Ca²⁺ + CO₂ + H₂O' },
  neutre: { titre: 'L’acide s’éteint.', texte: 'L’eau de cendre et l’acide se sont annulés. Il reste de l’eau, et un sel.', equation: 'CO₃²⁻ + 2 H⁺ → H₂O + CO₂' },
  verdit: { titre: 'L’eau bleuit.', texte: 'La pierre verte s’y défait : cette couleur, c’est du cuivre dissous.', equation: 'Cu₂CO₃(OH)₂ + 4 H⁺ → 2 Cu²⁺ + CO₂ + 3 H₂O' },
  pierre: { titre: 'Une pierre renaît.', texte: 'Sans acide, l’eau ne peut plus garder ce cuivre : il redevient de la malachite.', equation: '2 Cu²⁺ + 2 CO₃²⁻ + H₂O → Cu₂CO₃(OH)₂ + CO₂' },
  h2: { titre: 'De fines bulles.', texte: 'Le métal cède ses électrons à l’acide. Ce gaz est le plus léger de tous. Approche une flamme.', equation: 'Fe + 2 H⁺ → Fe²⁺ + H₂' },
  depot: { titre: 'Le fer se couvre de cuivre.', texte: 'Le cuivre tient mieux les électrons : il les prend au fer, et redevient métal. Le fer, lui, se dissout.', equation: 'Fe + Cu²⁺ → Fe²⁺ + Cu' },
  eteint: { titre: 'La flamme meurt.', texte: 'Il n’y a presque plus d’oxygène là-dedans : le gaz de la pierre a pris sa place.', equation: 'CO₂ ne brûle pas' },
  claque: { titre: 'Un claquement !', texte: 'Ce gaz brûle d’un coup, et ne laisse que de l’eau. C’est de l’hydrogène.', equation: '2 H₂ + O₂ → 2 H₂O' },
  rien: { titre: 'La flamme brûle, droite.', texte: 'C’est de l’air ordinaire.', equation: '' },
  pile: { titre: 'Un courant passe.', texte: 'Deux métaux, une eau qui conduit : les électrons courent du fer vers le cuivre.', equation: 'Fe → Fe²⁺ + 2 e⁻' },
  inerte: { titre: 'Rien ne bouge.', texte: 'Ce métal tient trop bien ses électrons : l’acide ne peut pas les lui prendre.', equation: '' },
};
const IONS: Ion[] = ['Na', 'K', 'Cu', 'Fe', 'Sn', 'Ca', 'Cl', 'A', 'C'], SOLIDES: Solide[] = ['NaCl', 'CaCO3', 'malachite', 'cuivre', 'fer', 'etain', 'or', 'sable'], GAZ: Gaz[] = ['CO2', 'H2', 'O2', 'N2'];
const zero = <K extends string>(l: readonly K[]) => Object.fromEntries(l.map((k) => [k, 0])) as Record<K, number>;
const doux = (x: number): number => Math.min(1, Math.max(0, x));

export class Fiole {
  /** Eau (g), température (°C). */
  eau = 0; T: number;
  readonly ions = zero(IONS); readonly solides = zero(SOLIDES); readonly gaz = zero(GAZ);
  /** Ce qui est parti dans l'air (g), et l'eau pure recueillie dans le ballon d'à côté (g). */
  parti = 0; recu = 0;
  chauffe = false; /** Ce qui vient de se voir, dans l'ordre. */ readonly vus: Fait[] = [];
  /** Moles de gaz qui montent par seconde ; eau qui bout (g/s). */ bulles = 0; vapeur = 0;
  /** Énergie prise au feu (J). */ brule = 0;
  private pris = new Map<Fait, number>();
  constructor(public air = { T: 15, P: 101325, o2: 0.21 }) { this.T = air.T; this.aerer(); }
  private aerer(): void { for (const g of GAZ) this.gaz[g] = 0; const n = this.creux; this.gaz.O2 = n * this.air.o2; this.gaz.N2 = n * (1 - this.air.o2); }
  /** Moles de gaz qui tiennent au-dessus du liquide. */
  private get creux(): number { return (this.air.P * Math.max(100, FIOLE.volume - this.eau) * 1e-6) / (R * (this.T + 273.15)); }
  get kilo(): number { return Math.max(1e-6, this.eau / 1000); }
  /** Masse de tout ce que contient la fiole (g), sans son air. */
  get masse(): number { return this.eau + IONS.reduce((s, i) => s + this.ions[i] * MOLAIRE[i], 0) + SOLIDES.reduce((s, i) => s + this.solides[i] * MOLAIRE[i], 0) + this.proton * MOLAIRE.H; }
  /** Les protons (en plus ou en moins) qui accompagnent ces ions : l'oxygène d'une pierre est compté comme de l'eau moins deux protons. */
  private get proton(): number { let q = 0; for (const i of IONS) q += (CHARGE[i] ?? 0) * this.ions[i]; return -q; }
  get vide(): boolean { return this.masse < 0.5; }
  peut(s: Sorte): boolean { const d = DOSES[s]; return !!d && this.eau + (d.eau ?? 0) <= FIOLE.eau + 1; }
  /** Une dose tombe dans la fiole ; elle est à la chaleur de l'air. */
  verser(s: Sorte): boolean {
    const d = DOSES[s]; if (!d || !this.peut(s)) return false; const e = d.eau ?? 0;
    this.pris.clear(); this.T = (this.T * (this.eau + 60) + this.air.T * e) / (this.eau + 60 + e); this.eau += e;
    for (const [i, n] of Object.entries(d.ions ?? {}) as [Ion, number][]) this.ions[i] += n; for (const [i, n] of Object.entries(d.solide ?? {}) as [Solide, number][]) this.solides[i] += n; return true;
  }
  /** Part de l'acide carbonique resté CO₂, puis chargé une fois, deux fois ; part de l'acide du fruit qui a perdu son proton. */
  private parts(h: number): [number, number, number, number] { const d = h * h + K1 * h + K1 * K2; return [(h * h) / d, (K1 * h) / d, (K1 * K2) / d, KA / (KA + h)]; }
  /** L'acidité : la seule qui annule toutes les charges. On la cherche en coupant l'intervalle en deux. */
  get pH(): number {
    if (this.eau < 1) return 7; const k = this.kilo, c = (i: Ion) => this.ions[i] / k; let [a, b] = [0, 14]; const fixe = c('Na') + c('K') + 2 * (c('Cu') + c('Fe') + c('Sn') + c('Ca')) - c('Cl');
    for (let i = 0; i < 44; i++) { const m = (a + b) / 2, h = 10 ** -m, [, b1, b2, al] = this.parts(h); if (h + fixe - KW / h - c('C') * (b1 + 2 * b2) - c('A') * al > 0) a = m; else b = m; }
    return (a + b) / 2;
  }
  /** Tout ce qui est dissous (mol par kilo d'eau) : c'est ce qui retarde l'ébullition et conduit le courant. */
  get dissous(): number { return IONS.reduce((s, i) => s + this.ions[i], 0) / this.kilo; }
  get bout(): number { return ebullition(this.air.P) + 0.512 * Math.min(14, this.dissous); }
  part(g: Gaz): number { const n = GAZ.reduce((s, q) => s + this.gaz[q], 0); return n ? this.gaz[g] / n : 0; }
  private voir(f: Fait, combien: number, seuil: number): void { const a = this.pris.get(f) ?? 0, n = a + combien; this.pris.set(f, n); if (a < seuil && n >= seuil) this.vus.push(f); }
  /** On pourra le revoir. */
  private oublier(...l: Fait[]): void { for (const f of l) this.pris.delete(f); }

  /** `dt` : secondes à l'horloge du monde. */
  avancer(dt: number, air = this.air): void { this.air = air; const n = Math.min(400, Math.max(1, Math.ceil(dt / 0.5))); this.bulles = this.vapeur = 0; for (let i = 0; i < n; i++) this.pas(dt / n); this.bulles /= dt || 1; this.vapeur /= dt || 1; }
  private pas(dt: number): void {
    const { ions: I, solides: S, gaz: G } = this, k = this.kilo, chaud = 2 ** ((this.T - 25) / 10);
    // --- La chaleur, puis l'eau qui s'en va.
    const C = CP * this.eau + 60, W = (this.chauffe ? FIOLE.flamme : 0) - FIOLE.perd * (this.T - this.air.T); if (this.chauffe) this.brule += FIOLE.flamme * dt; this.T = Math.max(this.air.T < this.T ? this.air.T : this.T, this.T + (W * dt) / C);
    const Tb = this.bout; if (this.eau > 2 && this.T > Tb) { const g = Math.min(this.eau - 2, ((this.T - Tb) * C) / LV); this.T = Tb; this.eau -= g; this.recu += g; this.vapeur += g; this.voir('bout', g, 0.5); }
    if (this.eau <= 2.01) this.T = Math.min(this.T, 260);
    if (this.eau < 1) { this.aerien(0); return; }
    const pH = this.pH, h = 10 ** -pH, [a0] = this.parts(h);
    // --- Le sel : l'eau en garde six moles par kilo, pas plus.
    const sel = Math.min(I.Na, I.Cl), plein = SEL_MAX * k;
    if (sel < plein && S.NaCl > 0) { const n = Math.min(S.NaCl, (plein - sel) * doux(0.12 * chaud * dt)); S.NaCl -= n; I.Na += n; I.Cl += n; this.voir('dissout', n, 0.03); }
    else if (sel > plein) { const n = sel - plein; S.NaCl += n; I.Na -= n; I.Cl -= n; this.voir('cristal', n, 0.02); }
    // --- Les pierres : elles se défont tant que l'eau n'en est pas pleine.
    const co2 = (I.C * a0) / k, co3 = (I.C / k) * this.parts(h)[2], ca = I.Ca / k, cu = I.Cu / k;
    const omega = (ca * co3) / KSP;
    if (omega < 1 && S.CaCO3 > 0) { const n = Math.min(S.CaCO3, S.CaCO3 ** 0.67 * 0.02 * doux(h * 400) * (1 - omega) * chaud * dt); S.CaCO3 -= n; I.Ca += n; I.C += n; this.eauLibre(n); this.voir('co2', n, 0.002); }
    else if (omega > 3) { const n = Math.min(I.Ca, I.C, 0.02 * Math.min(ca, co3 + 1e-4) * k * dt); S.CaCO3 += n; I.Ca -= n; I.C -= n; this.eauLibre(-n); }
    const om = (cu * cu * Math.max(co2, 1e-5)) / (KMAL * h ** 4);
    if (om < 1 && S.malachite > 0) { const n = Math.min(S.malachite, S.malachite ** 0.67 * 0.02 * doux(h * 400) * (1 - om) * chaud * dt); S.malachite -= n; I.Cu += 2 * n; I.C += n; this.eauLibre(3 * n); this.voir('verdit', n, 0.0015); this.oublier('pierre'); }
    else if (om > 3 && I.Cu > 1e-6 && I.C > 1e-6) { const n = Math.min(I.Cu / 2, I.C, 0.05 * I.Cu * dt); S.malachite += n; I.Cu -= 2 * n; I.C -= n; this.eauLibre(-3 * n); this.voir('pierre', n, 0.001); this.oublier('verdit'); }
    // --- Les métaux : qui tient le moins ses électrons les perd. Le cuivre dissous passe avant l'acide.
    const E = { Cu: nernst(POTENTIEL.cuivre, 2, cu, this.T), Sn: nernst(POTENTIEL.etain, 2, I.Sn / k, this.T), H: -0.0592 * pH };
    for (const m of ['fer', 'etain', 'cuivre'] as Actif[]) {
      if (S[m] <= 1e-9) continue; const e = nernst(POTENTIEL[m], 2, I[METAL[m]] / k, this.T), surface = S[m] ** 0.67;
      if (m !== 'cuivre' && I.Cu > 1e-7 && E.Cu > e) { const n = Math.min(S[m], I.Cu, surface * 0.25 * cu * (E.Cu - e) * chaud * dt); S[m] -= n; I[METAL[m]] += n; I.Cu -= n; S.cuivre += n; this.voir('depot', n, 0.001); }
      if (m === 'fer' && I.Sn > 1e-7 && E.Sn > e) { const n = Math.min(S.fer, I.Sn, surface * 0.25 * (I.Sn / k) * (E.Sn - e) * chaud * dt); S.fer -= n; I.Fe += n; I.Sn -= n; S.etain += n; }
      // L'étain laisse à peine naître l'hydrogène à sa surface : il attend.
      if (E.H > e + 0.02 && h > 1e-6) { const n = Math.min(S[m], surface * (m === 'fer' ? 0.0022 : 0.0001) * doux(h * 250) * (E.H - e) * 3 * chaud * dt, 0.4 * h * k + 0.002 * I.A * dt); S[m] -= n; I[METAL[m]] += n; G.H2 += n; this.bulles += n; this.voir('h2', n, 0.0012); }
      else if (m === 'cuivre' && pH < 4 && S.fer < 1e-9 && S.etain < 1e-9) this.voir('inerte', dt, 40);
    }
    // --- Ce que l'eau ne garde plus.
    const trop = co2 - HENRY * Math.max(0.02, this.part('CO2')) * 2 ** (-(this.T - 25) / 28); let n = 0;
    if (trop > 0) { n = Math.min(I.C, trop * k * doux(0.35 * dt)); I.C -= n; G.CO2 += n; this.bulles += n; if (pH > 5) this.voir('neutre', S.CaCO3 + S.malachite > 1e-4 ? 0 : n, 0.004); }
    this.aerien(dt);
  }
  /** L'eau que la pierre prend ou rend en se formant (mol). */
  private eauLibre(n: number): void { this.eau += n * MOLAIRE.H2O; }
  /** Le gaz de trop déborde par le col ; l'air y rentre lentement, plus vite sur un gaz léger. */
  private aerien(dt: number): void {
    const G = this.gaz, total = GAZ.reduce((s, g) => s + G[g], 0), tient = this.creux;
    if (total > tient) for (const g of GAZ) { const q = G[g] * (1 - tient / total); G[g] -= q; if (g === 'CO2' || g === 'H2') this.parti += q * MOLAIRE[g]; } else { G.O2 += (tient - total) * this.air.o2; G.N2 += (tient - total) * (1 - this.air.o2); }
    const f = doux(dt / 1500); for (const [g, v] of [['CO2', 1], ['H2', 3]] as const) { const q = G[g] * doux(f * v); G[g] -= q; this.parti += q * MOLAIRE[g]; G.O2 += q * this.air.o2; G.N2 += q * (1 - this.air.o2); }
  }
  /** Une flamme au col de la fiole : ce qu'elle fait dit quel gaz s'y trouve. */
  flamme(): Fait {
    const o2 = this.part('O2'), h2 = this.part('H2');
    if (h2 > 0.04 && o2 > 0.05) { const n = Math.min(this.gaz.H2, 2 * this.gaz.O2); this.gaz.H2 -= n; this.gaz.O2 -= n / 2; this.eau += n * MOLAIRE.H2O; this.aerien(0); this.pris.delete('h2'); return 'claque'; }
    return o2 < 0.16 ? 'eteint' : 'rien';
  }
  /** La tension entre deux lames plongées dans cette eau (V) ; elle ne conduit que si elle porte des ions. `null` : rien à mesurer. */
  tension(a: 'cuivre' | 'etain' | 'fer' | 'or', b: 'cuivre' | 'etain' | 'fer' | 'or'): number | null {
    if (this.eau < 50 || this.dissous < 0.005 || a === b) return null;
    // Sans ion de cuivre autour d'elle, la lame de cuivre ne fait que passer les électrons à l'acide, ou à l'oxygène de l'air.
    const k = this.kilo, E = (m: typeof a) => (m === 'or' || (m === 'cuivre' && this.ions.Cu / k < 1e-5) ? Math.max(-0.0592 * this.pH, 0.05) : nernst(POTENTIEL[m], 2, this.ions[METAL[m as Actif]] / k, this.T));
    return Math.abs(E(a) - E(b));
  }
  /** Le sel sec que l'on peut gratter (g). */
  get selSec(): number { return this.solides.NaCl * MOLAIRE.NaCl; }
  /** Rend combien de poignées de sel on en tire. */
  gratter(g: number): number { const n = Math.floor(this.selSec / g + 1e-6); this.solides.NaCl -= (n * g) / MOLAIRE.NaCl; return n; }
  vider(): void { for (const i of IONS) this.ions[i] = 0; for (const s of SOLIDES) this.solides[s] = 0; this.eau = 0; this.T = this.air.T; this.chauffe = false; this.pris.clear(); this.vus.length = 0; this.aerer(); }
  /** La couleur du liquide : l'eau, le bleu du cuivre, le vert pâle du fer. */
  get couleur(): number {
    const k = this.kilo, cu = doux((this.ions.Cu / k) * 9), fe = doux((this.ions.Fe / k) * 5) * 0.5, jus = doux((this.ions.A / k) * 1.4) * 0.35;
    const m = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t); return m(m(m([0x9c, 0xc4, 0xd2], [0xd8, 0xc0, 0x78], jus), [0x9a, 0xb8, 0x7c], fe), [0x1f, 0x7f, 0xc4], cu).reduce((s, x) => (s << 8) | Math.round(x), 0);
  }
}
