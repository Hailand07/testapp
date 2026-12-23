import { loisVie, parMetre, type Animal } from './animal';
import { lenteur, MURE, SEVRAGE } from './lignee';
import { Clan, type Lion } from './lion';
import { avance } from './marche';
import { RAS } from './paturage';
import { RAYON, Troupeau } from './troupeau';
import type { Lieu, Univers } from './univers';

/**
 * Les groupes voisins (VISION.md §7.3), sans affichage. Un groupe seul finit toujours par s'éteindre : il suffit d'une mauvaise suite.
 * Autour du troupeau et du clan qu'on suit vivent d'autres troupeaux et d'autres clans : les mêmes êtres, les mêmes lois, un par un.
 * Ils s'échangent de vrais individus. Aucun effectif n'est réglé, et personne n'est créé pour en remplacer un autre.
 */
const AN = 365.25;
const JOUR = 86400;
/** Quatre prés voisins, à moins d'une heure de marche (m) ; quinze clans autour du nôtre : à huit en tout, une soixantaine de lions, le hasard en éteignait encore un monde sur huit. */
const PRES = 4;
const [PRE_MIN, PRE_MAX] = [650, 950];
const CLANS = 15;
/** Au-delà, le troupeau qu'on suit a changé de pays : ses voisins sont ceux de là-bas (m). */
const PAYS = 3000;
/** Bêtes qui partent ensemble vers un pré vide : seule, aucune n'y resterait. */
const BANDE = 6;
/** L'herbe d'à côté doit être plus haute d'au moins cette part pour qu'une affamée la remarque. */
const MIEUX = 0.1;

/** Années sur lesquelles on compte le gibier du territoire. */
const MEMOIRE = 4;

export interface Passage { quoi: 'depart' | 'arrivee'; bete: Animal }

export class Voisinage {
  autres: Troupeau[] = [];
  clans: Clan[] = [];
  readonly evenements: Passage[] = [];
  /** Passages d'un troupeau à l'autre, d'un clan à l'autre, depuis le début. */
  passages = 0;
  /** Gazelles par m² sur le territoire. Il compte cinq cents prés, et ils ne maigrissent pas tous la même année : les années d'un pré valent les prés d'une année. */
  densite = 0;
  private retard = 0;
  private horloge: number | null = null;
  private graine: number;

  constructor(readonly troupeau: Troupeau, readonly clan: Clan, private readonly R: number, graine = 5) {
    this.graine = graine;
    this.brancher(clan);
  }
  private brancher(c: Clan): void { [c.prairies, c.densite] = [() => this.troupeaux, () => this.densite]; }
  private readonly al = (): number => { this.graine = (this.graine * 16807) % 2147483647; return this.graine / 2147483647; };
  private arrive(parJour: number, jours: number): boolean { return this.al() < 1 - Math.exp(-parJour * jours); }

  get troupeaux(): Troupeau[] { return [this.troupeau, ...this.autres]; }
  get betes(): Animal[] { return this.troupeaux.flatMap((t) => t.betes); }
  /** Le troupeau où vit cette bête. */
  chez(a: Animal): Troupeau | null { return this.troupeaux.find((t) => t.betes.includes(a)) ?? null; }
  /** La plus proche qui vit encore, d'ici ou d'à côté. */
  proche(l: Lieu): Animal | null {
    return this.troupeaux.map((t) => t.proche(l)).filter((a) => !!a).sort((a, b) => this.troupeau.loin(a!, l) - this.troupeau.loin(b!, l))[0] ?? null;
  }
  /** On suit une bête d'à côté : son troupeau devient le premier. */
  suivre(u: Univers, a: Animal): void {
    const t = this.chez(a);
    if (t && t !== this.troupeau) this.troupeau.echanger(u, t);
  }

  private pre(u: Univers, c: Lieu, k: number, pris: Lieu[]): Lieu | null {
    for (let essai = 0; essai < 12; essai++) {
      const [cap, d] = [((k + 0.5 + (this.al() - 0.5) * (essai < 4 ? 0.5 : 4)) * 2 * Math.PI) / PRES, PRE_MIN + (PRE_MAX - PRE_MIN) * this.al()];
      const l = avance(c, d * Math.sin(cap), d * Math.cos(cap), this.R);
      if ((u.vert(l)?.herbe ?? 0) > 0.05 && u.niveauEau(l) < u.altitude(l) && pris.every((p) => this.ecart(p, l) > 2.3 * RAYON)) return l;
    }
    return null;
  }
  private ecart(a: Lieu, b: Lieu): number {
    const dl = b.longitude - a.longitude;
    return Math.hypot((dl - 2 * Math.PI * Math.round(dl / (2 * Math.PI))) * Math.cos(a.latitude), b.latitude - a.latitude) * this.R;
  }
  /** Personne ne les a encore vus : ils étaient là. Si le troupeau change de pays, ils le suivent. */
  private situer(u: Univers): void {
    const c = this.troupeau.pre(u)?.lieu;
    if (!c) return;
    const lieux = () => [c, ...this.autres.map((t) => t.pre(u)?.lieu).filter((l) => !!l)] as Lieu[];
    if (!this.autres.length) {
      if (this.horloge !== null) return;
      const pris = [c];
      for (let k = 0; k < PRES; k++) {
        const l = this.pre(u, c, k, pris);
        if (!l) continue;
        pris.push(l);
        const t = new Troupeau(l, this.R, 1 + Math.floor(1e6 * this.al()), 12, 1e6 * (k + 1), true);
        [t.eveille, t.pas, t.plafond] = [true, 1, this.troupeau.plafond / 4];
        t.poserPre(u, { lieu: l, rayon: RAYON, reste: 1 });
        this.autres.push(t);
      }
      return;
    }
    this.autres.forEach((t, k) => {
      const p = t.pre(u);
      const d = p ? this.ecart(c, p.lieu) : Infinity;
      if (d < PAYS && d > 1.5 * RAYON) return;
      const l = this.pre(u, c, k, lieux().filter((x) => x !== p?.lieu));
      if (!l) return;
      t.rejoindre(l);
      t.poserPre(u, { lieu: l, rayon: RAYON, reste: 1 });
    });
  }

  /** Le temps du monde a passé, pour tous. `garde` : la bête qu'on suit ne s'en va pas. */
  avancer(u: Univers, pres: ReadonlySet<Animal> = new Set(), corps = 0, garde: Animal | null = null): void {
    if (!this.densite) this.compter(Infinity);
    this.troupeau.avancer(u, pres, corps);
    if (!u.pluies || !this.troupeau.eveille) return;
    this.situer(u);
    const maintenant = u.age * AN + u.systeme.maintenant / JOUR;
    const dt = this.horloge === null ? 0 : Math.min(3660, maintenant - this.horloge);
    if (this.horloge !== null && dt < 0.02) return void (dt < 0 && (this.horloge = maintenant));
    this.horloge = maintenant;
    for (const t of this.autres) { t.avancer(u, pres, corps); t.evenements.length = 0; }
    u.paturage.autres = this.autres.map((t) => t.pre(u)).filter((p) => !!p);
    if (dt <= 0) return;
    this.compter(dt);
    const part = u.registre.valeur('depart') / 100;
    if (part > 0) this.troupeauxEchangent(u, dt, part, pres, garde);
    this.clansVivent(u, dt, part, pres);
  }

  private compter(jours: number): void {
    const ici = this.troupeaux.reduce((s, t) => s + t.vivantes.length, 0) / (this.troupeaux.length * Math.PI * RAYON * RAYON);
    this.densite += (ici - this.densite) * (1 - Math.exp(-jours / (MEMOIRE * AN)));
  }

  private troupeauxEchangent(u: Univers, dt: number, part: number, pres: ReadonlySet<Animal>, garde: Animal | null): void {
    const l = loisVie(u);
    // Le départ se fait en un an, à l'âge adulte.
    const jeune = -Math.log(1 - Math.min(0.99, part)) / AN;
    for (const t of this.troupeaux) for (const a of t.vivantes) {
      if (a === garde || pres.has(a) || !t.betes.includes(a) || a.vie.age * AN < SEVRAGE * lenteur(a.vie.genes)) continue;
      const age = a.vie.age / lenteur(a.vie.genes);
      const partir = a.vie.sexe === 'm' && age > MURE && age < MURE + 1 ? jeune : 0;
      const ici = t.pre(u)?.reste ?? 0;
      const faim = a.energie < 0.45 * a.espece.reserve && this.troupeaux.some((x) => x !== t && (x.pre(u)?.reste ?? 0) > ici + MIEUX) ? part / 20 : 0;
      if (!(partir + faim) || !this.arrive(partir + faim, dt)) continue;
      // L'herbe haute attire, et moins il y a de bouches, mieux c'est.
      const choix = this.troupeaux.filter((x) => x !== t && x.pre(u)).map((x) => ({ x, w: Math.max(0, x.pre(u)!.reste - RAS) / (12 + x.vivantes.length) }));
      const total = choix.reduce((s, c) => s + c.w, 0);
      let r = this.al() * total;
      const vers = total > 0 ? choix.find((c) => (r -= c.w) <= 0)?.x : null;
      if (!vers) continue;
      const libres = t.vivantes.filter((b) => b !== a && b !== garde && !pres.has(b) && b.vie.age > MURE);
      const bande = [a];
      if (!vers.vivantes.length) {
        // Un pré vide : les plus maigres partent avec elle, et au moins un mâle et une femelle, ou personne.
        for (const s of ['m', 'f'] as const) if (a.vie.sexe !== s) { const b = libres.find((x) => x.vie.sexe === s); if (b) bande.push(b); }
        if (bande.length < 2) continue;
        for (const b of libres.sort((x, y) => x.energie - y.energie)) if (bande.length < Math.min(BANDE, t.vivantes.length / 2) && !bande.includes(b) && b.vie.sexe === 'f') bande.push(b);
      }
      // Un petit qui tète suit sa mère.
      for (const b of [...bande]) for (const p of t.vivantes) if (p.vie.mere === b.vie.id && p.vie.age * AN < SEVRAGE * lenteur(p.vie.genes) && p !== garde && !pres.has(p)) bande.push(p);
      const la = vers.pre(u)!.lieu;
      for (const b of bande) {
        b.energie -= this.ecart(b.marche.lieu, la) * parMetre(b.espece.corps.masse, u.g, l);
        t.betes.splice(t.betes.indexOf(b), 1);
        vers.betes.push(b);
        b.marche.poser(avance(la, 30 * (this.al() - 0.5), 30 * (this.al() - 0.5), this.R));
        Object.assign(b, { frayeur: 0, percu: null, besoin: 'rien', libre: 0, eau: null, souvenir: null, groupe: null, voisines: [] });
        t.partis++;
        vers.arrives++;
        this.passages++;
        if (t === this.troupeau) this.evenements.push({ quoi: 'depart', bete: b });
        if (vers === this.troupeau) this.evenements.push({ quoi: 'arrivee', bete: b });
      }
    }
  }

  private clansVivent(u: Univers, dt: number, part: number, pres: ReadonlySet<Animal>): void {
    // Tant qu'on n'a appelé aucun lion, il n'y en a nulle part.
    if (!this.clans.length) {
      const l = this.clan.vivants[0]?.marche.lieu;
      if (!l) return;
      for (let k = 0; k < CLANS; k++) {
        const c = new Clan(this.troupeau, this.R, 1 + Math.floor(1e6 * this.al()), true, 1e6 * (k + 1));
        this.brancher(c);
        const cap = (2 * Math.PI * k) / CLANS;
        c.fonder(avance(l, 8000 * Math.sin(cap), 8000 * Math.cos(cap), this.R));
        this.clans.push(c);
      }
    }
    const fin = performance.now() + this.troupeau.plafond / 4;
    // Le temps qu'on n'a pas pu calculer cette fois attend l'image suivante.
    this.retard = Math.min(3660, this.retard + dt);
    while (this.retard > 0) {
      const h = Math.min(1, this.retard);
      this.retard -= h;
      for (const c of this.clans) { c.journees(u, h, pres, 0); c.evenements.length = 0; }
      if (performance.now() > fin) break;
    }
    // Un clan suivi qui s'est éteint reste ouvert à ceux qui passent.
    if (!(part > 0)) return;
    const tous = [this.clan, ...this.clans];
    for (const c of tous) for (const a of [...c.errants] as Lion[]) {
      if (!this.arrive(part / 60, dt)) continue;
      const vers = tous[Math.floor(this.al() * tous.length)];
      if (vers === c) continue;
      c.errants.splice(c.errants.indexOf(a), 1);
      vers.errants.push(a);
      c.alles++;
      vers.venus++;
      this.passages++;
    }
  }
}
