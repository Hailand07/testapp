import type { Vert } from './plantes';
import { lireCarte } from './pluie';
import { R0 } from './relief';
import type { Lieu, Univers } from './univers';

/**
 * L'herbe qui s'use et repousse (VISION.md §11, phase 3), sans affichage. Ce qu'une bête mange manque aux autres : tout équilibre en dépend.
 *  - Chaque touffe tient une réserve : la même place et le même tirage que la touffe qu'on voit.
 *  - Broutée, elle repousse à partir des feuilles qui restent et vers la place qui manque. Au mieux, elle refait ce que la lumière donne ici, pas plus :
 *    d(reste)/dt = élan × (pousse du moment / herbe haute) × 4 × reste × (1 − reste).
 *  - Trop sec ou trop froid en ce moment : elle attend.
 * On ne garde que les touffes entamées ; toutes les autres sont hautes. Chacune a sa propre horloge : rien à rejouer quand un an passe d'un coup.
 */
export const TOUFFE = 0.8;
/** Sous la dent, il reste toujours le pied de la touffe. Ordre de grandeur, choisi en essayant 8, 15 et 20 % sur 300 ans : à comparer à une mesure. */
export const RAS = 0.15;
const AN = 365.25 * 86400;
const MAX = 12000;

/** Un tirage qui ne dépend que de la place. */
export function hasard(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** Combien de places tient un tour de la Terre, sur la rangée `j` d'une grille de pas `s`. */
export const tourDe = (j: number, s: number): number => Math.max(1, Math.floor((2 * Math.PI * R0 * Math.cos((j * s) / R0)) / s));
/** Où est la plante de la case (`j`, `rang`), tirée au sort dans sa case. */
export const placeDe = (j: number, rang: number, tour: number, s: number, sel: number): Lieu => ({
  latitude: ((j + (hasard(rang, j, sel) - 0.5) * 0.8) * s) / R0,
  longitude: ((rang + (hasard(rang, j, sel + 1) - 0.5) * 0.8) / tour) * 2 * Math.PI,
});
/** Tirages des touffes : leur place, puis « y en a-t-il une ? ». */
export const SEL_TOUFFE = 30;
export const touffeLa = (rang: number, j: number, herbe: number): boolean => hasard(rang, j, 33) < herbe;
export const cleTouffe = (j: number, rang: number): number => (j + 2e7) * 1e8 + rang;

/** Herbe sèche debout quand personne n'y touche (kg/m²) : la hauteur même des touffes qu'on voit. */
export const debout = (pousse: number): number => 0.4 * (1 - Math.exp(-pousse / 0.5));

/** Ce qui reste après `t` secondes. `vite` : élan × pousse du moment / herbe haute (par seconde). Solution exacte de la loi. */
export function repousse(reste: number, vite: number, t: number): number {
  if (vite <= 0 || t <= 0 || reste >= 1) return reste;
  return 1 / (1 + (1 / reste - 1) * Math.exp(-Math.min(700, 4 * vite * t)));
}
/** Temps (s) pour aller de `de` à `a`. */
export const duree = (de: number, a: number, vite: number): number => (vite > 0 ? Math.max(0, Math.log((a * (1 - de)) / (de * (1 - a))) / (4 * vite)) : Infinity);

/** Ce que l'endroit permet en ce moment, comparé à sa moyenne de l'année : assez chaud, assez de pluie. */
export function elanDuMoment(u: Univers, l: Lieu, v: Vert): { chaud: number; eau: number } {
  const p = u.pluies!;
  const an = lireCarte(p.annee, l.latitude, l.longitude);
  return {
    chaud: Math.min(1, Math.max(0, (u.temperatureIci(l) - 278) / Math.max(1, Math.min(20, v.ete - 278)))),
    eau: an > 1 ? Math.min(1.6, lireCarte(p.saisons[u.saison], l.latitude, l.longitude) / an) : 0,
  };
}

/** Part d'eau dans l'herbe debout : gorgée à la saison des pluies, de la paille à la saison sèche. C'est elle qui décide si le feu court. */
export function eauHerbe(u: Univers, l: Lieu, v: Vert): number { return u.pluies ? 0.05 + 0.42 * Math.min(1, v.eau * elanDuMoment(u, l, v).eau) : 0.5; }

/** Ce qui est arrivé aux arbres : abattus ou brûlés. Trente ans plus tard, un autre a pris la place. */
export class Atteints {
  private readonly l = new Map<string, { quoi: 'coupe' | 'brule'; an: number }>();
  version = 0;
  de(cle: string, ans: number): 'coupe' | 'brule' | null { const x = this.l.get(cle); return x && Math.abs(ans - x.an) < 30 ? x.quoi : null; }
  noter(cle: string, quoi: 'coupe' | 'brule', ans: number): void { this.l.set(cle, { quoi, an: ans }); this.version++; }
}

/** Une touffe à portée. */
export interface Touffe { cle: number; lieu: Lieu; /** Part encore haute, au-dessus du ras (0 à 1), et ce qu'elle offre (kg). */ part: number; kilos: number; /** Vers l'est, vers le nord (m). */ e: number; n: number }
/** Le pré que tond un troupeau. */
export interface Pre { lieu: Lieu; rayon: number; reste: number }
interface Entamee { reste: number; t: number; lieu: Lieu }

export class Paturage {
  private readonly entamees = new Map<number, Entamee>();
  /** Change quand l'herbe a changé : l'affichage sait qu'il doit la relire. */
  version = 0;
  private derive = 0;
  private tour: Iterator<[number, Entamee]> | null = null;

  /** Les touffes que le feu a noircies : elles redeviennent vertes en repoussant. */
  readonly brulees = new Set<number>();
  /** Le feu passe : il ne laisse que le pied des touffes. */
  bruler(u: Univers, l: Lieu, loin: number): void {
    for (const t of this.autour(u, l, loin)) { this.brouter(u, t, 1e3); this.brulees.add(t.cle); }
    this.version++;
  }
  noircie(u: Univers, l: Lieu): boolean { return this.brulees.size > 0 && this.autour(u, l, 1.6).some((t) => this.brulees.has(t.cle)); }
  get nombre(): number { return this.entamees.size; }
  /** Le pré que tond un troupeau : ses touffes ont toutes baissé ensemble, sauf celles qu'une bête vient d'entamer. */
  domaine: Pre | null = null;
  /** Ceux des troupeaux voisins (voisins.ts). */
  autres: Pre[] = [];
  /** Ce qui reste d'une touffe que personne n'a entamée ici ; le pré s'arrête en douceur. */
  base(l: Lieu): number {
    let r = this.domaine ? this.sous(l, this.domaine) : 1;
    for (const d of this.autres) r = Math.min(r, this.sous(l, d));
    return r;
  }
  private sous(l: Lieu, d: Pre): number {
    const dl = l.longitude - d.lieu.longitude;
    const r = Math.hypot((dl - 2 * Math.PI * Math.round(dl / (2 * Math.PI))) * Math.cos(l.latitude), l.latitude - d.lieu.latitude) * R0;
    return 1 - (1 - d.reste) * Math.min(1, Math.max(0, (d.rayon * 1.15 - r) / (d.rayon * 0.3)));
  }
  reste(cle: number, base = 1): number { return Math.min(base, this.entamees.get(cle)?.reste ?? 1); }

  private horloge(u: Univers): number { return u.age * AN + u.systeme.maintenant; }
  private vite(u: Univers, l: Lieu, v: Vert, dt: number): number {
    // Sur une longue durée, toutes les saisons sont passées : c'est la moyenne de l'année qui compte.
    let moment = 1;
    if (dt < AN / 8) { const x = elanDuMoment(u, l, v); moment = x.chaud * x.eau; }
    return (u.registre.valeur('repousse') / 100) * moment * (v.pousse / Math.max(1e-6, debout(v.pousse)) / AN);
  }

  /** Le temps passe : quelques touffes à la fois, chacune rattrape son propre retard. */
  avancer(u: Univers, combien = 40): void {
    if (!this.entamees.size || !u.pluies) return;
    const maintenant = this.horloge(u);
    for (let k = Math.min(combien, this.entamees.size); k > 0; k--) {
      let x = this.tour?.next();
      if (!x || x.done) x = (this.tour = this.entamees.entries()).next();
      if (x.done) return;
      this.rattraper(u, x.value[0], x.value[1], maintenant);
    }
    if (this.derive > 0.05) [this.derive, this.version] = [0, this.version + 1];
  }
  private rattraper(u: Univers, cle: number, e: Entamee, maintenant: number): void {
    const dt = maintenant - e.t;
    if (dt === 0) return;
    e.t = maintenant;
    const v = dt > 0 ? u.vert(e.lieu) : null;
    if (!v || v.pousse <= 0) return;
    const r = repousse(e.reste, this.vite(u, e.lieu, v, dt), dt);
    this.derive += r - e.reste;
    e.reste = r;
    if (r > 0.35) this.brulees.delete(cle);
    if (r > this.base(e.lieu) - 0.01) { this.entamees.delete(cle); this.brulees.delete(cle); this.version++; }
  }

  /** Une bête prend `kilos` d'herbe sèche à cette touffe ; rend ce qu'elle a vraiment pris. */
  brouter(u: Univers, t: Touffe, kilos: number): number {
    const v = kilos > 0 ? u.vert(t.lieu) : null;
    if (!v) return 0;
    const maintenant = this.horloge(u);
    let e = this.entamees.get(t.cle);
    if (e) this.rattraper(u, t.cle, e, maintenant);
    const plein = debout(v.pousse) * TOUFFE * TOUFFE;
    const pris = Math.min(kilos, Math.max(0, (e?.reste ?? this.base(t.lieu)) - RAS) * plein);
    if (!(pris > 0)) return 0;
    if (!e || !this.entamees.has(t.cle)) {
      if (this.entamees.size >= MAX) this.oublier();
      e = { reste: e?.reste ?? this.base(t.lieu), t: maintenant, lieu: t.lieu };
      this.entamees.set(t.cle, e);
    }
    e.reste -= pris / plein;
    this.derive += pris / plein;
    return pris;
  }
  /** Trop de touffes entamées : celles qui sont presque refaites comptent pour hautes. */
  private oublier(): void {
    [...this.entamees].sort((a, b) => b[1].reste - a[1].reste).slice(0, MAX / 10).forEach(([c]) => { this.entamees.delete(c); this.brulees.delete(c); });
    this.tour = null;
  }

  /** Les touffes à moins de `loin` mètres. */
  autour(u: Univers, l: Lieu, loin: number, v = u.vert(l)): Touffe[] {
    if (!v || v.herbe <= 0.01) return [];
    const r: Touffe[] = [];
    const j0 = Math.round((l.latitude * R0) / TOUFFE);
    const m = Math.ceil(loin / TOUFFE) + 1;
    const plein = debout(v.pousse) * TOUFFE * TOUFFE;
    const base = this.base(l);
    for (let j = j0 - m; j <= j0 + m; j++) {
      const tour = tourDe(j, TOUFFE);
      const i0 = Math.round((l.longitude / (2 * Math.PI)) * tour);
      for (let i = i0 - m; i <= i0 + m; i++) {
        const rang = ((i % tour) + tour) % tour;
        if (!touffeLa(rang, j, v.herbe)) continue;
        const lieu = placeDe(j, rang, tour, TOUFFE, SEL_TOUFFE);
        const dl = lieu.longitude - l.longitude;
        const [e, n] = [(dl - 2 * Math.PI * Math.round(dl / (2 * Math.PI))) * Math.cos(l.latitude) * R0, (lieu.latitude - l.latitude) * R0];
        if (Math.hypot(e, n) > loin) continue;
        const cle = cleTouffe(j, rang);
        const haut = Math.max(0, this.reste(cle, base) - RAS);
        r.push({ cle, lieu, part: haut / (1 - RAS), kilos: haut * plein, e, n });
      }
    }
    return r;
  }

  /** L'état de l'herbe ici : ce qu'il en reste, et les jours qu'il lui faut pour redevenir haute, au rythme du moment. */
  etat(u: Univers, l: Lieu): { reste: number; jours: number; chaud: number; eau: number } | null {
    const v = u.vert(l);
    const t = v && this.autour(u, l, 2, v);
    if (!v || !t?.length) return null;
    const reste = t.reduce((s, x) => s + this.reste(x.cle, this.base(l)), 0) / t.length;
    return { reste, jours: duree(reste, 0.9, this.vite(u, l, v, 0)) / 86400, ...elanDuMoment(u, l, v) };
  }
}

/** Jours pour qu'une herbe rasée redevienne haute, sur une année moyenne. */
export const joursDeRepousse = (v: Vert, elan: number): number => duree(RAS, 0.9, ((elan / 100) * v.pousse) / Math.max(1e-6, debout(v.pousse)) / AN) / 86400;
