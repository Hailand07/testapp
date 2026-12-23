/**
 * Le feu (VISION §7 bis, survie, étape 3). Aucun affichage ici.
 * Il lui faut trois choses ensemble : de quoi brûler, de l'air, assez de chaleur. Rien ne dit « allumé » ou « éteint » : on compte la chaleur gagnée et perdue, le reste en découle.
 *  - chaud, le bois rend des gaz : ce sont eux qui font la flamme ; il en reste du charbon, qui rougit : la braise ; puis de la cendre ;
 *  - l'eau du bois doit partir d'abord, et elle emporte beaucoup de chaleur : le bois mouillé fume et prend mal ;
 *  - sans assez d'oxygène dans l'air, plus de flamme ; un peu moins encore, plus de braise.
 * Puissances et durées : ordres de grandeur d'un vrai feu de camp, pas une mesure.
 */
const borne = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
const doux = (a: number, b: number, x: number): number => { const t = borne((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** L'air autour : température (°C), vent (m/s), pluie (0 à 1), part d'oxygène (0,21 aujourd'hui). */
export interface Air { T: number; vent: number; pluie: number; o2: number }
/** Combien l'air nourrit la flamme, et la braise (1 : l'air d'aujourd'hui). Une flamme meurt sous 15 % d'oxygène, une braise sous 10 %. */
export const nourritFlamme = (o2: number): number => borne((o2 - 0.15) / 0.06, 0, 2.5);
export const nourritBraise = (o2: number): number => borne((o2 - 0.1) / 0.11, 0, 2.5);

/** Énergie des gaz du bois, du charbon, et pour sécher (J/kg). */
const GAZ = 15e6, CHARBON = 32e6, SECHER = 2.6e6;
/** Un morceau : ce qu'il pesait sec, ce qu'il en reste, son eau (kg). */
export interface Morceau { m0: number; m: number; eau: number }
/** Temps que met un morceau à passer en gaz (s) : une poignée de fibres, une minute ; une branche, un quart d'heure ; une bûche, plus d'une heure. */
const duree = (m0: number): number => (m0 < 0.15 ? 90 : 900 * (m0 / 0.6) ** 0.9);

export class Foyer {
  morceaux: Morceau[] = [];
  /** Charbon rouge et cendre (kg), chaleur du lit (°C). */
  braise = 0; cendre = 0; T = 20;
  /** Puissance des flammes et de tout le feu (W), et eau qui part en fumée blanche (kg/s). */
  flamme = 0; puissance = 0; vapeur = 0;
  /** On souffle dessus : l'air en plus (0 à 1). */
  souffle = 0;
  constructor(readonly x: number, readonly z: number) {}

  ajouter(masse: number, eau: number): void { this.morceaux.push({ m0: masse * (1 - eau), m: masse * (1 - eau), eau: masse * eau }); }
  get bois(): number { return this.morceaux.reduce((s, q) => s + q.m, 0); }
  get eau(): number { return this.morceaux.reduce((s, q) => s + q.eau, 0); }
  get etat(): 'flamme' | 'braise' | 'cendre' { return this.flamme > 700 ? 'flamme' : this.braise > 0.004 && this.T > 170 ? 'braise' : 'cendre'; }
  /** Hauteur des flammes (m) : loi de Heskestad, pour un foyer de trente centimètres. */
  get haut(): number { return this.etat === 'flamme' ? Math.max(0.14, 0.235 * (this.flamme / 1000) ** 0.4 - 0.3) : 0; }

  /** `dt` : secondes à l'horloge du monde. */
  avancer(dt: number, a: Air): void {
    const n = Math.max(1, Math.ceil(dt / 4));
    for (let i = 0; i < Math.min(n, 4000); i++) this.pas(dt / Math.min(n, 4000), a);
  }
  private pas(dt: number, a: Air): void {
    if (dt <= 0) return;
    const chaud = doux(230, 380, this.T), of = nourritFlamme(a.o2), ob = nourritBraise(a.o2);
    // Le vent et le souffle apportent de l'air : la braise en profite, une petite flamme s'y couche et se refroidit.
    const vent = a.vent + 5 * this.souffle, air = 1 + 0.18 * Math.min(8, vent);
    let gaz = 0, vapeur = 0;
    for (const q of this.morceaux) {
      q.eau += (a.pluie * 0.0022 * dt) / this.morceaux.length;
      const part = Math.min(q.eau, q.m0 * 0.0016 * borne((this.T - 80) / 400) * dt); q.eau -= part; vapeur += part;
      const sec = 1 - doux(0.12, 0.4, q.eau / (q.m + q.eau + 1e-6));
      const brule = Math.min(q.m, (q.m0 / duree(q.m0)) * chaud * sec * dt * (0.3 + 0.7 * Math.min(1.6, of)));
      q.m -= brule; gaz += brule;
    }
    this.morceaux = this.morceaux.filter((q) => q.m > 0.002);
    this.braise += 0.2 * gaz;
    const rouge = Math.min(this.braise, (this.braise / 2600) * Math.min(3, air * ob) * doux(120, 420, this.T) * dt);
    this.braise -= rouge; this.cendre += 0.06 * rouge + 0.01 * gaz;
    this.vapeur = vapeur / dt;
    this.flamme = (0.8 * gaz * GAZ * Math.min(1, of)) / dt;
    this.puissance = this.flamme + (rouge * CHARBON) / dt;
    const net = Math.max(0, this.puissance - (vapeur * SECHER) / dt - 2500 * a.pluie);
    // Ce que le feu perd : plus il est petit, plus l'air qui passe le refroidit.
    const perd = 2600 * (1 + (Math.max(0, vent - 1.5) / 9) ** 2 - 0.35 * this.souffle);
    const vers = a.T + (900 * net) / (net + perd);
    this.T += (vers - this.T) * (1 - Math.exp(-dt / (90 + 260 * Math.min(1, this.braise + this.bois / 6))));
  }
}

/** Rayonnement reçu à cette distance (W/m²) : un tiers de la chaleur d'un feu part en lumière et en chaleur rouge ; elle s'étale en s'éloignant. */
export const rayonne = (puissance: number, loin: number): number => (0.3 * puissance) / (4 * Math.PI * Math.max(0.3, loin) ** 2);

/**
 * Frotter deux bois : le travail des bras devient chaleur, l'air et l'eau du bois l'emportent. À 340 °C, la poussière rougit.
 * `eau` : part d'eau du bois ; `force` : ce que donnent les bras (0 à 1). Trop humide ou trop faible : on n'y arrive jamais.
 */
export const ROUGIT = 340;
export const chaleurDuBois = (eau: number, force: number, a: Air): number => a.T + 520 * Math.sqrt(borne(force)) * Math.max(0, 1 - 1.6 * eau) * (1 - 0.3 * a.pluie);
export function frotter(T: number, dt: number, eau: number, force: number, a: Air): number { return T + (chaleurDuBois(eau, force, a) - T) * (1 - Math.exp(-dt / 6.5)); }

/** Ce qui pousse dans une case : l'herbe sèche (kg/m²), la part d'eau qu'elle porte ; un arbre, s'il y en a un. */
export interface Case { kg: number; eau: number; /** Montée du sol vers l'est et vers le sud. */ pente: [number, number]; arbre?: { cle: string; h: number; large: number; conifere: boolean; eau: number } }
/** Au-delà de cette part d'eau, l'herbe ne brûle plus : sécher coûte plus que ce qu'elle donne. */
export const EXTINCTION = 0.3;
/** À quelle vitesse le feu passe d'une touffe à l'autre (m/s). `pousse` : le vent dans ce sens (m/s) ; `monte` : la pente dans ce sens. La flamme penche avec le vent et avec la pente : elle chauffe ce qui est devant. */
export function vitesseDuFront(kg: number, eau: number, pousse: number, monte: number, a: Pick<Air, 'pluie' | 'o2'>): number {
  // Trop clairsemées, les touffes ne se touchent plus : la flamme de l'une ne chauffe pas l'autre.
  if (kg < 0.08) return 0;
  const sec = Math.max(0, 1 - (eau + 0.4 * a.pluie) / EXTINCTION);
  return 0.22 * Math.sqrt(Math.min(1.5, kg / 0.3)) * sec * nourritFlamme(a.o2) * (pousse > 0 ? 1 + 0.55 * pousse : 1 / (1 - 0.3 * pousse)) * Math.exp(2.2 * borne(monte, -0.5, 0.9));
}
/** Côté d'une case (m). */
export const PAS_FEU = 1.5;
/** Combien brûlent à la fois au plus, et jusqu'où du Marcheur (m) : au-delà, on ne le calcule plus, et le front s'y arrête. */
const PLUS = 220, PORTEE = 60;
export interface Brulante { i: number; j: number; x: number; z: number; c: Case; t: number; duree: number; arbre: number }

/** Le feu qui court dans l'herbe. Il avance au temps du corps, comme tout ce qui bouge. */
export class Incendie {
  readonly feu = new Map<string, Brulante>();
  /** Cases déjà brûlées, et chaleur reçue par celles qui vont prendre. */
  private readonly faites = new Set<string>();
  private readonly recu = new Map<string, number>();
  private readonly lues = new Map<string, Case | null>();
  constructor(private lire: (x: number, z: number) => Case | null, private brule: (b: Brulante, arbre: boolean) => void) {}
  get nombre(): number { return this.feu.size; }

  private en(i: number, j: number): Case | null { const k = `${i}/${j}`; let c = this.lues.get(k); if (c === undefined) this.lues.set(k, c = this.lire(i * PAS_FEU, j * PAS_FEU)); return c; }
  /** Met le feu ici, si quelque chose peut y brûler. */
  prendre(x: number, z: number, a: Air): boolean { return this.allumer(Math.round(x / PAS_FEU), Math.round(z / PAS_FEU), a); }
  private allumer(i: number, j: number, a: Air): boolean {
    const k = `${i}/${j}`, c = this.faites.has(k) || this.feu.has(k) ? null : this.en(i, j);
    if (!c || this.feu.size >= PLUS || !vitesseDuFront(c.kg, c.eau, 0, 0, a)) return false;
    this.feu.set(k, { i, j, x: i * PAS_FEU, z: j * PAS_FEU, c, t: 0, duree: 7 + 22 * Math.min(1, c.kg), arbre: 0 });
    return true;
  }
  /** Puissance d'une case (W), et hauteur de sa flamme (m). */
  static puissance(b: Brulante): number { const k = Math.min(1, b.t / 1.5, (b.duree - b.t) / 3); return b.arbre > 0 ? 9e5 * Math.min(1, b.arbre / 4) : Math.max(0, k) * ((b.c.kg * PAS_FEU ** 2 * GAZ) / b.duree); }
  static haut(b: Brulante): number { return Math.max(0.12, 0.17 * (Incendie.puissance(b) / 1000) ** 0.4); }

  avancer(dt: number, a: Air, vent: readonly [number, number], moi: { x: number; z: number }): void {
    if (!this.feu.size) { if (this.lues.size) { this.lues.clear(); this.recu.clear(); this.faites.clear(); } return; }
    let neuves = 14;
    for (const [k, b] of [...this.feu]) {
      b.t += dt;
      const { arbre } = b.c;
      // L'arbre prend quand la flamme du pied dure assez pour sécher ses feuilles ; un conifère, plein de résine, plus vite.
      if (arbre && !b.arbre && b.t > (arbre.conifere ? 3 : 6) * (1 + 6 * arbre.eau) && arbre.eau < 0.45 && Incendie.puissance(b) > 6e4) { b.arbre = 0.01; b.duree = b.t + 16 + 1.2 * arbre.h; }
      if (b.arbre) b.arbre += dt;
      const fini = b.t >= b.duree || (a.pluie > 0.5 && b.t > 3), loin = Math.hypot(b.x - moi.x, b.z - moi.z) > PORTEE;
      if (fini || loin) { this.feu.delete(k); this.faites.add(k); this.brule(b, b.arbre > 0); if (loin) continue; }
      if (b.t < 0.8) continue;
      const R = b.arbre && arbre ? Math.ceil(arbre.large / PAS_FEU) : 1;
      for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) {
        const d = Math.hypot(di, dj);
        if (!d || d > R + 0.5) continue;
        const q = `${b.i + di}/${b.j + dj}`;
        if (this.faites.has(q) || this.feu.has(q) || (!this.lues.has(q) && neuves-- <= 0)) continue;
        const c = this.en(b.i + di, b.j + dj);
        if (!c) continue;
        const v = vitesseDuFront(c.kg, c.eau, (vent[0] * di + vent[1] * dj) / d, (b.c.pente[0] * di + b.c.pente[1] * dj) / d, a) * (b.arbre ? 1.5 : 1);
        const r = (this.recu.get(q) ?? 0) + (v * dt) / (d * PAS_FEU);
        if (r < 1) this.recu.set(q, r); else { this.recu.delete(q); this.allumer(b.i + di, b.j + dj, a); }
      }
    }
  }
  /** Le lieu a changé : ce que l'on savait des cases ne vaut plus. */
  oublier(): void { this.feu.clear(); this.lues.clear(); this.recu.clear(); this.faites.clear(); }
}
