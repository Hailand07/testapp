import { auRepos, eauParJour, parMetre, type LoisVie as Lois } from '../univers/animal';
import { boite, guerir, plaie, saigner, type LoisPlaies, type Plaie } from '../univers/blessures';

/**
 * Ce qui tient un humain en vie : la chaleur, l'eau, l'énergie, le sommeil, le sang et le souffle (VISION §7 bis). Aucun affichage ici.
 * La vie n'est pas un compteur à part : c'est la distance qui le sépare de la mort la plus proche (`indices`).
 * Deux horloges, comme pour les bêtes : bouger, saigner, boire et retenir son souffle vont au temps du corps ; la faim, la soif, le froid et le sommeil suivent celle du monde.
 * Les lois sont celles des autres corps (métabolisme, effort, soif, chair) : les changer le change aussi.
 */
export type LoisVie = Lois & { plaies: LoisPlaies };
export type Cause = 'froid' | 'chaud' | 'soif' | 'faim' | 'sang' | 'noyade' | 'chute' | 'feu' | 'air' | 'lion' | 'souffle';
export interface Ciel {
  /** Température de l'air (K), vent (m/s), pluie et soleil (0 à 1). */
  T: number; vent: number; pluie: number; soleil: number; g: number;
  /** Part du corps dans l'eau (0 à 1), et si la tête y est aussi. */
  trempe: number; tete: boolean;
  /** Chaleur d'un feu reçue par la peau (W/m²), et part d'oxygène dans l'air (0,21 aujourd'hui). */
  feu?: number; o2?: number;
  /** Des crocs serrent sa gorge. */
  serre?: boolean;
}
/** Ce qu'il fait : vitesse (m/s), s'il nage, s'il dort. */
export interface Fait { v: number; nage: boolean; dort: boolean; /** Ce qu'il porte (kg) : le bouger coûte autant que bouger sa propre masse. */ charge?: number; /** Ce que son lit oppose au froid (m²K/W). */ lit?: number }

const JOUR = 86400, HEURE = 3600;
/** Chaleur du corps (°C) : la bonne ; celle où l'on s'évanouit de froid ; celles que le cœur ne supporte pas. */
export const CHALEUR = { juste: 37, evanoui: 30, froid: 26, delire: 40.5, chaud: 42.5 } as const;
/** Part de sa masse en eau : la soif se sent, la tête tourne, le cœur lâche. */
export const SOIF = { sent: 0.012, tourne: 0.05, fatal: 0.12 } as const;
/** Une journée éveillé, puis il faut dormir ; au bout de trois, on tombe de sommeil (h). */
export const VEILLE = { fatigue: 15, tombe: 72 } as const;
/** On tient une minute sans respirer, moins si l'on nage fort. */
const APNEE = 60;
/** Vitesse d'arrivée au sol (m/s) : une cheville se tord, un os casse, un os sort, plus rien ne tient. */
export const CHUTE = { foulure: 6.6, casse: 9, ouverte: 11, fatale: 16 } as const;
/** Ce que la chair oppose au froid (m²K/W) : le sang quitte la peau, ou y vient. */
const PEAU = { serree: 0.07, ouverte: 0.025 } as const;
const borne = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));

export class Vivant {
  /** Chaleur du cœur (°C). */
  T: number = CHALEUR.juste;
  /** Eau perdue (L), énergie prise sur ses réserves (J), heures depuis qu'il a dormi. */
  eau = 0; manque = 0; veille = 3;
  sang = 1; plaies: Plaie[] = [];
  /** Une jambe blessée : 0 saine, 1 cassée. */
  jambe = 0; /** Un os est sorti. */ os = false;
  /** L'air qu'il lui reste sous l'eau, et l'eau dans ses vêtements (0 à 1). */
  air = 1; mouille = 0;
  /** Ce qu'il fait contre le froid et contre le chaud (0 à 1). */
  frisson = 0; sueur = 0;
  /** Ce que le feu a détruit de sa peau : 0 intacte, 1 mortel. Sa dernière brûlure, à cet instant (0 à 1). */
  brulure = 0; cuit = 0;
  /** Frissonner épuise les muscles : au bout de quelques heures, ils s'arrêtent. */
  private use = 0;
  mort: Cause | null = null;

  /** `laine` : ce que ses vêtements opposent au froid (m²K/W). */
  constructor(readonly masse: number, readonly laine: number) {}

  /** Tout ce qu'il peut brûler avant de mourir de faim (J) : un dixième de sa masse en graisse, et un peu de ses muscles. */
  get reserve(): number { return this.masse * 4.2e6; }
  /** Part de sa masse perdue en eau. */
  get soif(): number { return this.eau / this.masse; }
  /** Jours de réserves déjà brûlés. */
  jeune(l: LoisVie): number { return this.manque / Math.max(1, 1.6 * auRepos(this.masse, l) * JOUR); }
  get evanoui(): boolean { return this.mort !== null || this.T < CHALEUR.evanoui || this.T > 41.5 || this.soif > 0.1 || this.sang < 0.66 || this.veille > VEILLE.tombe; }

  /** Ce qu'il lui reste de force (0 à 1) : tout ce qui manque au corps s'ajoute. */
  get force(): number {
    const f = (1 - 0.6 * borne((this.soif - 0.02) / 0.08)) * (1 - 0.6 * borne(this.manque / this.reserve)) * (1 - 0.65 * borne((36 - this.T) / 5)) * (1 - 0.6 * borne((this.T - 38.8) / 2.5))
      * (1 - 0.35 * borne((this.veille - 18) / 40)) * (1 - 0.7 * borne((0.92 - this.sang) / 0.25)) * (0.4 + 0.6 * boite(this.plaies)) * (1 - 0.6 * this.brulure);
    return this.evanoui ? 0 : borne(f, 0.15, 1);
  }
  /** Combien sa vue s'éteint (0 à 1). */
  get voile(): number {
    if (this.mort) return 1;
    return borne(Math.max(borne((this.veille - 20) / 45) * 0.6, borne((this.soif - 0.05) / 0.05), borne((33.5 - this.T) / 3.5), borne((this.T - 40) / 1.5), borne((0.85 - this.sang) / 0.19), borne((0.35 - this.air) / 0.35), borne(this.manque / this.reserve - 0.6)), 0, 0.92);
  }

  /** Il touche le sol à cette vitesse (m/s). */
  tomber(v: number, l: LoisVie): void {
    if (this.mort || v < CHUTE.foulure) return;
    this.jambe = Math.max(this.jambe, borne(0.25 + 0.75 * (v - CHUTE.foulure) / (CHUTE.casse - CHUTE.foulure)));
    if (v >= CHUTE.ouverte) { this.os = true; this.plaies.push(plaie('croupe', Math.min(0.09, 0.03 + 0.012 * (v - CHUTE.ouverte)))); }
    if (v >= CHUTE.fatale) { this.sang = Math.min(this.sang, 1 - 0.6 * l.plaies.fatal); this.mort = 'chute'; }
  }
  /** Sang qu'il perd en ce moment (L/s). */
  get coule(): number { return this.plaies.reduce((s, w) => s + w.coule, 0); }
  /** Un lien serré sur ses plaies : presque plus rien ne passe. */
  panser(): void { for (const w of this.plaies) w.coule *= 0.08; }
  /** Une gorgée (L). L'eau de mer en reprend plus qu'elle n'en donne : il faut la dessaler avec la sienne. */
  boire(litres: number, salee: boolean): void { this.eau = Math.max(0, this.eau + (salee ? 0.5 : -1) * litres); }

  /** Un aliment : son énergie (J) et son eau (L). On ne fait pas de réserves au-delà de sa faim. */
  manger(energie: number, eau: number): void { this.manque = Math.max(0, this.manque - energie); this.eau = Math.max(0, this.eau - eau); }

  /** `corps` : secondes vécues par ses gestes ; `monde` : secondes de l'horloge du monde. */
  avancer(corps: number, monde: number, c: Ciel, o: Fait, l: LoisVie): void {
    if (this.mort) return;
    // Une brûlure est une dose : la chaleur au-delà de ce que le sang emporte, multipliée par le temps (dose thermique, (kW/m²)^4/3 · s ; mille tue).
    const kW = (c.feu ?? 0) / 1000 * (1 - c.trempe) * (1 - 0.5 * this.mouille); this.cuit = borne((kW - 2) / 10);
    if (kW > 2) this.brulure = Math.min(1, this.brulure + (kW ** (4 / 3) * corps) / 1000);
    if (this.brulure >= 1) { this.mort = 'feu'; return; }
    const o2 = c.o2 ?? 0.21;
    if (c.serre) { this.air -= corps / 20; if (this.air <= 0) { this.mort = 'lion'; return; } }
    else
    if (!c.tete && o2 < 0.1) { this.air -= (corps / APNEE) * (1 - o2 / 0.1); if (this.air <= 0) { this.mort = 'air'; return; } }
    else this.air = c.tete ? this.air - (corps / APNEE) * (o.nage && o.v > 0.5 ? 1.6 : 1) : Math.min(1, this.air + corps / 6);
    if (this.air <= 0) { this.mort = 'noyade'; return; }
    saigner(this, this.masse, corps, l.plaies);
    if (this.sang < 1 - l.plaies.fatal) { this.mort = 'sang'; return; }
    // Le bilan se refait à chaque minute : une nuit qui file ne le fausse pas.
    const n = Math.max(1, Math.ceil(monde / 60));
    for (let i = 0; i < n && !this.mort; i++) this.minute(monde / n, c, o, l);
  }
  private minute(dt: number, c: Ciel, o: Fait, l: LoisVie): void {
    if (dt <= 0) return;
    const m = this.masse, repos = auRepos(m, l) * (o.dort ? 0.9 : 1.2), air = c.T - 273.15;
    // Nager coûte quatre fois plus que marcher la même distance.
    const effort = o.v * parMetre(m, c.g, l) * (1 + (o.charge ?? 0) / m) * (o.nage ? 4 : 1);
    // --- L'eau dans les vêtements : la pluie et le bain mouillent, l'air sec et chaud reprend ---
    if (c.trempe > 0) this.mouille = Math.max(this.mouille, c.trempe);
    this.mouille = borne(this.mouille + dt * (c.pluie * 0.8 / HEURE - (c.pluie > 0.1 ? 0 : (0.25 + (c.feu ?? 0) / 250 + 0.03 * Math.max(0, air) + 0.1 * c.vent) / (2 * HEURE))));
    // --- La chaleur : ce qu'il produit contre ce que l'air et l'eau emportent ---
    const surface = 0.1 * m ** (2 / 3);
    const dehors = 1 / (4 + 8.3 * Math.max(0.1, c.vent + 0.5 * o.v) ** 0.6), habit = this.laine * (1 - 0.75 * this.mouille) + (o.lit ?? 0);
    const perd = (peau: number): number => surface * (this.T - air) * ((1 - c.trempe) / (peau + habit + dehors) + c.trempe / (peau + 0.005));
    const gagne = repos + 0.8 * effort + 45 * surface * c.soleil * (1 - c.trempe) + 0.3 * surface * Math.min(1500, c.feu ?? 0) * (1 - c.trempe), masseChaude = 3500 * m;
    const [mini, maxi] = [perd(PEAU.serree), perd(PEAU.ouverte)].sort((a, b) => a - b);
    // Il cherche à revenir à 37 °C en une demi-heure ; la peau suffit le plus souvent.
    const veut = gagne - ((CHALEUR.juste - this.T) * masseChaude) / (HEURE / 2);
    let net: number, [frisson, sueur] = [0, 0];
    if (veut < mini) {
      const plein = 4 * auRepos(m, l) * borne((this.T - 29.5) / 3) * (1 - 0.8 * this.use);
      frisson = Math.min(plein, mini - veut);
      net = gagne + frisson - mini;
      this.frisson = borne(frisson / (4 * auRepos(m, l)));
    } else if (veut > maxi) {
      // Un litre de sueur qui sèche emporte 2,4 MJ ; un corps qui manque d'eau n'en donne plus.
      sueur = Math.min(veut - maxi, 580 * surface * borne((0.1 - this.soif) / 0.05)) * (1 - c.trempe);
      net = gagne - maxi - sueur;
      this.frisson = 0;
    } else { net = gagne - veut; this.frisson = 0; }
    this.sueur = borne(sueur / (300 * surface));
    this.use = borne(this.use + dt * (this.frisson / (5 * HEURE) - (this.frisson > 0.05 ? 0 : 1 / (6 * HEURE))));
    this.T += (net * dt) / masseChaude;
    // --- L'eau, l'énergie, le sommeil, la chair ---
    // Une peau brûlée laisse fuir l'eau du corps.
    this.eau += (eauParJour(m, c.T, l) * (1 + 5 * this.brulure) * dt) / JOUR + (sueur * dt) / 2.4e6;
    this.manque += (repos + effort + frisson) * dt;
    this.veille = Math.max(0, this.veille + (dt / HEURE) * (o.dort ? -2 : 1));
    guerir(this, dt / JOUR); if (!this.plaies.length) this.os = false; this.brulure = Math.max(0, this.brulure - dt / (30 * JOUR));
    this.jambe = Math.max(0, this.jambe - dt / (40 * JOUR));
    this.mort = this.T < CHALEUR.froid ? 'froid' : this.T > CHALEUR.chaud ? 'chaud' : this.soif > SOIF.fatal ? 'soif' : this.manque > this.reserve ? 'faim' : null;
  }
}

/** Ce qu'il sent, du plus pressant au moins pressant : le narrateur le dit une fois, puis se tait. */
export type Sensation = 'cuit' | 'etouffe' | 'saigne' | 'gele' | 'brule' | 'jambe' | 'desseche' | 'froid' | 'chaud' | 'soif' | 'sommeil' | 'faim' | 'mouille';
export function sensations(a: Vivant, l: LoisVie): Sensation[] {
  const r: Sensation[] = [];
  const si = (s: Sensation, v: boolean): void => { if (v) r.push(s); };
  si('cuit', a.cuit > 0.03); si('etouffe', a.air < 0.5); si('saigne', a.sang < 0.97 && a.plaies.some((p) => p.coule > 1e-5));
  si('gele', a.T < 34); si('brule', a.T > 39.5); si('jambe', a.jambe > 0.2); si('desseche', a.soif > SOIF.tourne);
  si('froid', a.frisson > 0.15 && a.T >= 34); si('chaud', a.sueur > 0.45); si('soif', a.soif > SOIF.sent && a.soif <= SOIF.tourne);
  si('sommeil', a.veille > VEILLE.fatigue); si('faim', a.jeune(l) > 0.35); si('mouille', a.mouille > 0.7);
  return r;
}

/** Ce que montrent les jauges, de 1 (tout va bien) à 0 (la mort, ou l'évanouissement). */
export interface Indices { vie: number; eau: number; faim: number; sommeil: number; chaleur: number; air: number; /** −1 : il a froid ; 1 : il a chaud. */ sens: number }
export function indices(a: Vivant, l: LoisVie): Indices {
  const jours = a.reserve / Math.max(1, 1.6 * auRepos(a.masse, l) * JOUR);
  // Chaque façon de mourir a sa distance ; la vie est la plus courte. Une jambe cassée en retire un tiers.
  const loin = Math.min(1 - a.brulure, 1 - (1 - a.sang) / l.plaies.fatal, (a.T - CHALEUR.froid) / (36 - CHALEUR.froid), (CHALEUR.chaud - a.T) / (CHALEUR.chaud - 38.8), 1 - (a.soif - SOIF.tourne) / (SOIF.fatal - SOIF.tourne), 1.15 - a.manque / a.reserve, a.air / 0.4);
  return {
    vie: a.mort ? 0 : borne(borne(loin) * (1 - 0.33 * a.jambe), 0.01),
    // On sent les premiers manques bien avant qu'ils tuent : le début de la jauge descend plus vite que la fin.
    eau: 1 - borne(a.soif / 0.1) ** 0.6, faim: 1 - borne(a.jeune(l) / jours) ** 0.4, sommeil: 1 - borne(a.veille / VEILLE.tombe) ** 0.8,
    chaleur: a.T < CHALEUR.juste ? Math.min(1 - borne((CHALEUR.juste - a.T - 0.3) / 6.7), 1 - 0.4 * a.frisson) : Math.min(1 - borne((a.T - CHALEUR.juste - 0.4) / 4), 1 - 0.3 * a.sueur),
    air: a.air, sens: a.T < 36.6 || a.frisson > 0.05 ? -1 : a.T > 37.5 || a.sueur > 0.2 ? 1 : 0,
  };
}
