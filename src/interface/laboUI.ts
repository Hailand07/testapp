import * as THREE from 'three';
import type { Instantane } from '../marcheur/controleur';
import type { Marcheur } from '../marcheur/marcheur';
import { dessinerCourbes, type Echantillon } from '../visualisation/courbes';
import { energies } from '../visualisation/forces';
import { Narrateur, type Note } from '../visualisation/narrateur';
import { Magnetoscope } from '../visualisation/magnetoscope';
import type { OptionsVues, Vues } from '../visualisation/vues';
import type { EtatLabo, Laboratoire } from '../visualisation/laboratoire';

/**
 * Étape 4, « Voir l'invisible », côté interface :
 *  - montrer ou cacher les forces, la trace, les courbes ;
 *  - le maître du temps : pause (P), ralenti ×¼ (L), retour en arrière tant qu'on appuie (B ou bouton) ;
 *  - le narrateur : à chaque action, seulement les forces et les chiffres qui la concernent, qui s'estompent ensuite.
 */

const CLE = 'axiome.vues.v1';
const RALENTI = 0.25;

interface Instant extends Echantillon {
  corps: Instantane;
  trace: number;
  /** Billes et univers parallèle (étape 5). */
  labo?: EtatLabo;
}

export interface Options extends OptionsVues {
  courbes: boolean;
}


export class Labo {
  readonly options: Options;
  private pause = false;
  private ralenti = false;
  private retourBouton = false;
  private retourTouche = false;
  private temps = 0;
  private readonly bande = new Magnetoscope<Instant>(1500);
  private readonly etiquettes = new Map<string, HTMLElement>();
  private readonly narrateur = new Narrateur();
  private note: Note | null = null;
  private noteAffichee = '';
  private noteDepuis = 0;
  private tempsLecture = 0;
  private readonly $ = (id: string) => document.getElementById(id) as HTMLElement;
  /** Le Laboratoire des lois (étape 5) : il vit au même temps que le Marcheur (pause, ralenti, retour). */
  laboratoire: Laboratoire | null = null;
  /** D'autres mondes au même temps (étape 6, le chantier) : appelés après le Marcheur avec le pas de la simulation. */
  readonly apres: ((d: number) => void)[] = [];
  /** Notes prioritaires sur celles du narrateur (rupture, effondrement…). */
  readonly notesExternes: (() => Note | null)[] = [];
  /** Hors du mode Marcheur, le bandeau du narrateur parle quand même si ceci est vrai (expériences, défis : étape 7). */
  recitHorsJeu: () => boolean = () => false;
  private recitAffiche = false;
  readonly etiquettesExternes: (() => { cle: string; texte: string; point: THREE.Vector3; alpha?: number; gauche?: boolean; rang?: number }[])[] = [];

  constructor(
    private readonly marcheur: Marcheur,
    private readonly vues: Vues,
    private readonly stockage: Pick<Storage, 'getItem' | 'setItem'> | null,
  ) {
    this.options = { forces: true, trace: true, courbes: false, ...this.lire() };
    for (const cle of ['forces', 'trace', 'courbes'] as const) {
      const b = this.$(`v-${cle}`);
      b.setAttribute('aria-pressed', String(this.options[cle]));
      b.addEventListener('click', () => {
        this.options[cle] = !this.options[cle];
        b.setAttribute('aria-pressed', String(this.options[cle]));
        this.sauver();
        this.majCourbes();
      });
    }
    this.$('t-pause').addEventListener('click', () => this.basculerPause());
    this.$('t-ralenti').addEventListener('click', () => this.basculerRalenti());
    const retour = this.$('t-retour');
    retour.addEventListener('pointerdown', (e) => {
      this.retourBouton = true;
      retour.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) retour.addEventListener(ev, () => (this.retourBouton = false));

    addEventListener('keydown', (e) => {
      if (!document.body.classList.contains('jeu')) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyP' && !e.repeat) this.basculerPause();
      else if (e.code === 'KeyL' && !e.repeat) this.basculerRalenti();
      else if (e.code === 'KeyB') this.retourTouche = true;
    });
    addEventListener('keyup', (e) => {
      if (e.code === 'KeyB') this.retourTouche = false;
    });
    addEventListener('blur', () => (this.retourTouche = this.retourBouton = false));
    this.majCourbes();
  }

  /** Vrai pendant le retour en arrière. */
  get recule(): boolean {
    return this.retourBouton || this.retourTouche;
  }

  /** Facteur appliqué au temps qui passe pour le Marcheur. */
  get echelle(): number {
    return this.pause ? 0 : this.ralenti ? RALENTI : 1;
  }

  /** Une image : avance (ou recule) le temps du Marcheur, puis dessine forces, trace et mesures. */
  avancer(dt: number, entree: Parameters<Marcheur['avancer']>[1], camera: THREE.Camera, jeu: boolean): void {
    const c = this.marcheur.corps;
    if (this.recule) {
      // Deux pas en arrière par image : le film repasse à l'envers, un peu plus vite.
      let i: Instant | null = null;
      for (let k = 0; k < 2; k++) i = this.bande.reculer() ?? i;
      if (i) {
        c.restaurer(i.corps);
        this.temps = i.t;
        this.vues.couperTrace(i.trace);
        if (i.labo) this.laboratoire?.restaurer(i.labo);
      }
      this.marcheur.avancer(0, { x: 0, z: 0, courir: false, sauter: false }, camera);
      this.laboratoire?.avancer(0, entree, camera, jeu);
      for (const f of this.apres) f(0);
      this.note = this.narrateur.avancer(0, c);
    } else {
      const d = dt * this.echelle;
      this.marcheur.avancer(d, d > 0 ? entree : { ...entree, x: 0, z: 0, sauter: false }, camera);
      this.laboratoire?.avancer(d, entree, camera, jeu);
      for (const f of this.apres) f(d);
      if (d > 0) {
        this.temps += d;
        this.vues.suivre(c.position);
        const e = energies(c.position, c.vitesse);
        this.bande.enregistrer({ t: this.temps, v: e.v, h: e.h, corps: c.instantane(), trace: this.vues.longueurTrace, labo: this.laboratoire?.instantane() });
      }
      this.note = this.narrateur.avancer(d, c);
    }
    for (const f of this.notesExternes) {
      const n = f();
      if (n) {
        this.note = n;
        break;
      }
    }
    this.vues.objet.visible = jeu;
    if (jeu) this.vues.dessiner(dt, c, camera, this.options, this.note);
    this.laboratoire?.dessiner(camera, this.options.trace, dt, this.options.forces);
    this.afficher(camera, jeu);
  }

  /** Après « Départ » : on repart d'une bande vierge. */
  oublier(): void {
    this.bande.vider();
    this.vues.effacerTrace();
  }

  private afficher(camera: THREE.Camera, jeu: boolean): void {

    // Étiquettes des forces, posées au bout des flèches.
    const vues: { cle: string; texte: string; point: THREE.Vector3; alpha: number; gauche?: boolean; rang?: number }[] = [
      ...(jeu && this.options.forces ? this.vues.etiquettes : []),
      ...(this.laboratoire?.etiquettes ?? []).map((e) => ({ ...e, alpha: e.alpha ?? 1 })),
      ...this.etiquettesExternes.flatMap((f) => f()).map((e) => ({ ...e, alpha: e.alpha ?? 1 })),
    ];
    const vus = new Set<string>();
    const boite = this.$('etiquettes');
    for (const e of vues) {
      let el = this.etiquettes.get(e.cle);
      if (!el) {
        el = document.createElement('span');
        el.className = e.cle.length > 1 && !e.cle.startsWith('force:') ? 'etiquette etiquette-loi' : 'etiquette';
        boite.append(el);
        this.etiquettes.set(e.cle, el);
      }
      const p = e.point.clone().project(camera);
      const dedans = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
      el.hidden = !dedans;
      if (!dedans) continue;
      if (el.textContent !== e.texte) el.textContent = e.texte;
      el.style.opacity = String(e.alpha);
      const x = ((p.x + 1) / 2) * innerWidth;
      const y = ((1 - p.y) / 2) * innerHeight - 8 + (e.rang ?? 0) * 15;
      el.style.transform = e.gauche ? `translate(${x - 6}px, ${y}px) translateX(-100%)` : `translate(${x + 6}px, ${y}px)`;
      vus.add(e.cle);
    }
    for (const [cle, el] of this.etiquettes) if (!vus.has(cle)) el.hidden = true;

    if (!jeu) {
      const r = this.recitHorsJeu();
      const bandeau = this.$('loi');
      if (r) {
        bandeau.hidden = false;
        this.$('loi-temps').textContent = '';
        this.raconter(false);
      } else if (this.recitAffiche) bandeau.hidden = true;
      if (r !== this.recitAffiche) document.body.classList.toggle('recit', r);
      this.recitAffiche = r;
      return;
    }
    if (this.recitAffiche) document.body.classList.remove('recit');
    this.recitAffiche = false;
    const temps = this.recule ? 'Retour en arrière' : this.pause ? 'Pause' : this.ralenti ? 'Ralenti ×¼' : '';
    this.$('loi-temps').textContent = temps;
    this.raconter(temps !== '');
    if (this.options.courbes) dessinerCourbes(this.$('courbes') as HTMLCanvasElement, this.bande.instants);
  }

  /** Le bandeau ne parle que de l'action du moment ; il apparaît et s'efface en fondu. */
  private raconter(tempsAffiche: boolean): void {
    const bandeau = this.$('loi');
    const n = this.note;
    const visible = !!n || tempsAffiche;
    bandeau.classList.toggle('muet', !visible);
    if (!n) return;
    const cle = n.id + n.titre;
    if (cle !== this.noteAffichee) {
      // Nouvelle action : le texte change et le bandeau se ranime doucement.
      this.noteAffichee = cle;
      this.$('loi-titre').textContent = n.titre;
      this.$('loi-texte').textContent = n.texte;
      // Le temps de lire (environ 45 ms par lettre), puis le texte se replie : seul le titre reste.
      this.noteDepuis = performance.now();
      this.tempsLecture = Math.min(9000, 2500 + 45 * (n.texte.length + (n.chiffres?.length ?? 0)));
      bandeau.classList.remove('nouveau');
      void bandeau.offsetWidth;
      bandeau.classList.add('nouveau');
    }
    bandeau.classList.toggle('replie', performance.now() - this.noteDepuis > this.tempsLecture);
    const chiffres = n.chiffres ?? '';
    const el = this.$('loi-mesures');
    if (el.textContent !== chiffres) el.textContent = chiffres;
  }

  private basculerPause(): void {
    this.pause = !this.pause;
    this.$('t-pause').setAttribute('aria-pressed', String(this.pause));
    this.$('t-pause').textContent = this.pause ? 'Reprendre' : 'Pause';
  }

  private basculerRalenti(): void {
    this.ralenti = !this.ralenti;
    this.$('t-ralenti').setAttribute('aria-pressed', String(this.ralenti));
  }

  private majCourbes(): void {
    document.body.classList.toggle('courbes', this.options.courbes);
  }

  private lire(): Partial<Options> {
    try {
      const o = JSON.parse(this.stockage?.getItem(CLE) ?? '{}') as Partial<Options>;
      const r: Partial<Options> = {};
      for (const k of ['forces', 'trace', 'courbes'] as const) if (typeof o[k] === 'boolean') r[k] = o[k];
      return r;
    } catch {
      return {};
    }
  }

  private sauver(): void {
    try {
      this.stockage?.setItem(CLE, JSON.stringify(this.options));
    } catch {
      /* mémoire pleine ou interdite : tant pis */
    }
  }
}
