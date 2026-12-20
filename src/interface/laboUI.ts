import * as THREE from 'three';
import type { Instantane } from '../marcheur/controleur';
import type { Marcheur } from '../marcheur/marcheur';
import { dessinerCourbes, type Echantillon } from '../visualisation/courbes';
import { energies, MASSE } from '../visualisation/forces';
import { Magnetoscope } from '../visualisation/magnetoscope';
import type { OptionsVues, Vues } from '../visualisation/vues';

/**
 * Étape 4, « Voir l'invisible », côté interface :
 *  - montrer ou cacher les forces, la trace, les courbes ;
 *  - le maître du temps : pause (P), ralenti ×¼ (L), retour en arrière tant qu'on appuie (B ou bouton) ;
 *  - les mesures (vitesse, hauteur, énergies) et les étiquettes des forces.
 */

const CLE = 'axiome.vues.v1';
const RALENTI = 0.25;

interface Instant extends Echantillon {
  corps: Instantane;
  trace: number;
}

export interface Options extends OptionsVues {
  courbes: boolean;
}

const nombre = (x: number, d = 1) => x.toFixed(d).replace('.', ',').replace(/^-0(,0+)?$/, '0$1');

export class Labo {
  readonly options: Options;
  private pause = false;
  private ralenti = false;
  private retourBouton = false;
  private retourTouche = false;
  private temps = 0;
  private readonly bande = new Magnetoscope<Instant>(1500);
  private readonly etiquettes = new Map<string, HTMLElement>();
  private readonly $ = (id: string) => document.getElementById(id) as HTMLElement;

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
      }
      this.marcheur.avancer(0, { x: 0, z: 0, courir: false, sauter: false }, camera);
    } else {
      const d = dt * this.echelle;
      this.marcheur.avancer(d, d > 0 ? entree : { ...entree, x: 0, z: 0, sauter: false }, camera);
      if (d > 0) {
        this.temps += d;
        this.vues.suivre(c.position);
        const e = energies(c.position, c.vitesse);
        this.bande.enregistrer({ t: this.temps, v: e.v, h: e.h, corps: c.instantane(), trace: this.vues.longueurTrace });
      }
    }
    this.vues.objet.visible = jeu;
    if (jeu) this.vues.dessiner(c, camera, this.options);
    this.afficher(camera, jeu);
  }

  /** Après « Départ » : on repart d'une bande vierge. */
  oublier(): void {
    this.bande.vider();
    this.vues.effacerTrace();
  }

  private afficher(camera: THREE.Camera, jeu: boolean): void {
    const c = this.marcheur.corps;
    // Étiquettes des forces, posées au bout des flèches.
    const vues = jeu && this.options.forces ? this.vues.etiquettes : [];
    const vus = new Set<string>();
    const boite = this.$('etiquettes');
    for (const e of vues) {
      let el = this.etiquettes.get(e.cle);
      if (!el) {
        el = document.createElement('span');
        el.className = 'etiquette';
        boite.append(el);
        this.etiquettes.set(e.cle, el);
      }
      const p = e.point.clone().project(camera);
      const dedans = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
      el.hidden = !dedans;
      if (!dedans) continue;
      el.textContent = e.texte;
      el.style.transform = `translate(${((p.x + 1) / 2) * innerWidth + 6}px, ${((1 - p.y) / 2) * innerHeight - 8}px)`;
      vus.add(e.cle);
    }
    for (const [cle, el] of this.etiquettes) if (!vus.has(cle)) el.hidden = true;

    if (!jeu) return;
    const e = energies(c.position, c.vitesse);
    const temps = this.recule ? 'Retour en arrière · ' : this.pause ? 'Pause · ' : this.ralenti ? 'Ralenti ×¼ · ' : '';
    this.$('loi-temps').textContent = temps;
    // Les formules (en <i>) se cachent sur petit écran ; les valeurs restent.
    const html =
      `<i>m = ${MASSE} kg · </i>v = ${nombre(e.v)} m/s · h = ${nombre(e.h, 2)} m · Ec<i> = ½ m v²</i> = ${Math.round(e.ec)} J · Ep<i> = m g h</i> = ${Math.round(e.ep)} J · Em = ${Math.round(e.em)} J`;
    const mesures = this.$('loi-mesures');
    if (mesures.innerHTML !== html) mesures.innerHTML = html;
    if (this.options.courbes) dessinerCourbes(this.$('courbes') as HTMLCanvasElement, this.bande.instants);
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
