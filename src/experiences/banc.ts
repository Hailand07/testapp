import * as THREE from 'three';
import type { Forme, Scene } from '../monde/formes';
import type { Loi } from '../lois/lois';
import type { Bille } from '../lois/billes';
import type { Note } from '../visualisation/narrateur';
import { defiDe, experienceDe, type Cadre, type Defi, type Experience, type Verdict } from './catalogue';
import { emballer, deballer, type Paquet } from './partage';

/**
 * Le banc d'essai (étape 7) : il pose la scène d'une expérience ou d'un défi, lance les billes
 * au bon moment, fait lire le récit au narrateur et, pour un défi, vérifie à chaque image.
 * Le temps qui compte est celui de la simulation : la pause et le ralenti s'appliquent aussi aux expériences.
 */

export interface OptionsBanc {
  atelier: { formes: Forme[]; remplacerScene(s: Scene): void; modifier(id: string, maj: Partial<Forme>): void };
  recueil: { lois: Loi[]; remplacer(lois: Loi[]): void };
  laboratoire: { lancer(p: THREE.Vector3, v: THREE.Vector3): void; effacerBilles(): void; readonly billes: Bille[] };
  marcheur: { position: THREE.Vector3; placer(p: THREE.Vector3, cap?: number): void };
  chantier: { compte(id: string): { actives: number; total: number; effondree: boolean } | null; reparer(id: string): void };
  cadrer: (c: Cadre) => void;
  jeu: { actif: boolean; basculer(v?: boolean): void };
  /** Après un changement de lois : mémoire et panneau. */
  loisChangees: () => void;
  stockage: Pick<Storage, 'getItem' | 'setItem'> | null;
}

/** Les réussites aux défis, gardées dans le navigateur. */
export const CLE_DEFIS = 'axiome.defis.v1';
export type Records = Record<string, { reussi: boolean; meilleur?: number }>;

export function chargerRecords(s: Pick<Storage, 'getItem'> | null): Records {
  try {
    const o = JSON.parse(s?.getItem(CLE_DEFIS) ?? '{}');
    if (!o || typeof o !== 'object') return {};
    const r: Records = {};
    for (const [k, v] of Object.entries(o as Record<string, { reussi?: unknown; meilleur?: unknown }>)) {
      if (typeof k !== 'string' || k.length > 40 || !v || typeof v !== 'object') continue;
      r[k] = { reussi: v.reussi === true };
      if (typeof v.meilleur === 'number' && Number.isFinite(v.meilleur)) r[k].meilleur = v.meilleur;
    }
    return r;
  } catch {
    return {};
  }
}

/** Départ habituel du Marcheur (celui de la scène d'exemple). */
const DEPART = new THREE.Vector3(1.2, 0, 3.6);
/** Pendant une expérience, il attend derrière la caméra (« Départ » l'y ramène). */
const COULISSE = new THREE.Vector3(0, 0, 24);
const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

type EnCours =
  | { sorte: 'experience'; e: Experience; t: number; tirs: number; actions: number }
  | { sorte: 'defi'; d: Defi; t: number; bille: Bille | null; verdict: Verdict; annonce: number };

export class Banc {
  courant: EnCours | null = null;
  readonly records: Records;
  /** La scène de l'utilisateur avant la première expérience, pour y revenir. */
  private avant: string | null = null;
  /** Une phrase à part (scène partagée chargée…), avec sa durée restante. */
  private message: (Note & { reste: number }) | null = null;
  /** Appelé quand l'état du défi change (pour le panneau). */
  surChangement: () => void = () => {};

  constructor(private readonly o: OptionsBanc) {
    this.records = chargerRecords(o.stockage);
  }

  /** La scène et les lois de maintenant, en paquet. */
  paquet(): Paquet {
    return { v: 1, formes: structuredClone(this.o.atelier.formes), lois: structuredClone(this.o.recueil.lois) };
  }

  /** Pose un paquet (scène partagée, ou retour à sa scène). */
  poser(p: Paquet): void {
    this.o.laboratoire.effacerBilles();
    this.o.atelier.remplacerScene({ version: 1, formes: p.formes });
    this.o.recueil.remplacer(p.lois);
    this.o.loisChangees();
  }

  /** Garde la scène de l'utilisateur avant de la remplacer (scène décrite, expérience). */
  garderScene(): void {
    this.garderAvant();
  }

  private garderAvant(): void {
    if (this.avant === null) this.avant = emballer(this.paquet());
  }

  get peutRevenir(): boolean {
    return this.avant !== null;
  }

  /** Revient à la scène d'avant les expériences. */
  revenir(): void {
    const p = this.avant ? deballer(this.avant) : null;
    this.arreter();
    if (p) this.poser(p);
    this.avant = null;
    this.surChangement();
  }

  lancerExperience(id: string): void {
    const e = experienceDe(id);
    if (!e) return;
    this.garderAvant();
    const c = e.contenu();
    this.preparer(c.formes, c.lois);
    this.o.marcheur.placer(COULISSE.clone(), Math.PI);
    this.o.cadrer(e.cadre);
    this.courant = { sorte: 'experience', e, t: 0, tirs: 0, actions: 0 };
    this.surChangement();
  }

  /** Rejoue l'expérience ou relance le défi en cours. */
  rejouer(): void {
    const c = this.courant;
    if (!c) return;
    if (c.sorte === 'experience') this.lancerExperience(c.e.id);
    else this.lancerDefi(c.d.id);
  }

  lancerDefi(id: string): void {
    const d = defiDe(id);
    if (!d) return;
    this.garderAvant();
    const c = d.contenu();
    this.preparer(c.formes, c.lois);
    if (d.marcheur) this.o.marcheur.placer(v3(d.marcheur.depart), d.marcheur.cap);
    this.o.cadrer(d.cadre);
    this.courant = { sorte: 'defi', d, t: 0, bille: null, verdict: { etat: 'en-cours', message: d.consigne }, annonce: 6 };
    this.surChangement();
  }

  private preparer(formes: Forme[], lois: Loi[]): void {
    // La caméra se pose sur l'expérience : on quitte le mode Marcheur (le défi du pont y revient à l'essai).
    if (this.o.jeu.actif) this.o.jeu.basculer(false);
    this.o.laboratoire.effacerBilles();
    this.o.atelier.remplacerScene({ version: 1, formes });
    for (const f of this.o.atelier.formes) this.o.chantier.reparer(f.id);
    this.o.recueil.remplacer(lois);
    this.o.loisChangees();
  }

  /** « Essayer » pendant un défi : tirer la bille, ou faire partir le Marcheur. */
  essayer(): void {
    const c = this.courant;
    if (c?.sorte !== 'defi') return;
    const d = c.d;
    if (d.essai === 'tir' && d.tir) {
      this.o.laboratoire.effacerBilles();
      this.o.laboratoire.lancer(v3(d.tir.depart), v3(d.tir.vitesse));
      c.bille = this.o.laboratoire.billes[this.o.laboratoire.billes.length - 1] ?? null;
    } else if (d.marcheur) {
      this.o.marcheur.placer(v3(d.marcheur.depart), d.marcheur.cap);
      if (!this.o.jeu.actif) this.o.jeu.basculer(true);
    }
    if (c.verdict.etat === 'reussi') c.verdict = { etat: 'en-cours', message: '' };
    c.annonce = 0;
  }

  arreter(): void {
    if (this.courant) this.o.marcheur.placer(DEPART.clone(), Math.PI);
    this.courant = null;
    this.surChangement();
  }

  /** Une phrase du narrateur qui ne dépend pas d'une expérience. */
  dire(titre: string, texte: string, duree = 5): void {
    this.message = { id: 'loi', titre, texte, fleches: [], reste: duree };
  }

  /** Une image (d : temps de la simulation, 0 en pause). */
  avancer(d: number): void {
    if (this.message) {
      this.message.reste -= Math.max(d, 1 / 60);
      if (this.message.reste <= 0) this.message = null;
    }
    const c = this.courant;
    if (!c) return;
    c.t += d;
    if (c.sorte === 'experience') {
      const e = c.e;
      while (c.tirs < e.tirs.length && e.tirs[c.tirs].t <= c.t) {
        const tir = e.tirs[c.tirs++];
        this.o.laboratoire.lancer(v3(tir.depart), v3(tir.vitesse));
      }
      while (c.actions < e.actions.length && e.actions[c.actions].t <= c.t) {
        const a = e.actions[c.actions++];
        const f = this.o.atelier.formes.find((x) => x.nom === a.forme);
        if (f) this.o.atelier.modifier(f.id, { dims: { ...f.dims, ...a.dims } });
      }
      return;
    }
    if (c.annonce > 0) c.annonce -= d;
    const avant = c.verdict;
    const structures: Record<string, { actives: number; total: number; effondree: boolean }> = {};
    for (const f of this.o.atelier.formes) {
      const n = this.o.chantier.compte(f.id);
      if (n) structures[f.id] = n;
    }
    const b = c.bille && this.o.laboratoire.billes.includes(c.bille) ? c.bille : null;
    const v = c.d.verifier({
      lois: this.o.recueil.lois.filter((l) => l.active).length,
      bille: b ? (b.position.toArray() as [number, number, number]) : null,
      marcheur: this.o.marcheur.position.toArray() as [number, number, number],
      formes: this.o.atelier.formes,
      structures,
    });
    // Une réussite reste affichée jusqu'au prochain essai.
    if (avant.etat === 'reussi' && v.etat !== 'interdit') return;
    c.verdict = v;
    if (v.etat === 'reussi') this.reussir(c.d, v);
    if (v.etat !== avant.etat || v.message !== avant.message) this.surChangement();
  }

  private reussir(d: Defi, v: Verdict): void {
    const r = (this.records[d.id] ??= { reussi: false });
    r.reussi = true;
    if (v.score !== undefined && (r.meilleur === undefined || v.score < r.meilleur)) r.meilleur = v.score;
    try {
      this.o.stockage?.setItem(CLE_DEFIS, JSON.stringify(this.records));
    } catch {
      /* mémoire pleine ou interdite : la réussite vaut pour cette visite */
    }
  }

  /** Ce que dit le narrateur en ce moment (ou rien). */
  note(): Note | null {
    if (this.message) return this.message;
    const c = this.courant;
    if (!c) return null;
    if (c.sorte === 'experience') {
      const r = c.e.recit;
      let i = -1;
      for (let k = 0; k < r.length; k++) if (r[k].t <= c.t) i = k;
      if (i < 0) return null;
      // La dernière phrase reste 9 s, puis le narrateur se tait.
      if (i === r.length - 1 && c.t > r[i].t + 9) return null;
      return { id: 'loi', titre: r[i].titre, texte: r[i].texte, chiffres: r[i].chiffres, fleches: [] };
    }
    const v = c.verdict;
    if (v.etat === 'reussi') {
      const m = this.records[c.d.id]?.meilleur;
      return { id: 'loi', titre: 'Défi réussi', texte: v.message, chiffres: m !== undefined && c.d.score ? `meilleur : ${m} ${c.d.score}` : undefined, fleches: [] };
    }
    if (v.etat === 'interdit') return { id: 'loi', titre: 'Hors des règles', texte: v.message, fleches: [] };
    if (c.annonce > 0) return { id: 'loi', titre: c.d.nom, texte: c.d.consigne, fleches: [] };
    return null;
  }
}
