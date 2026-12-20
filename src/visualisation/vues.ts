import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Controleur, Monde } from '../marcheur/controleur';
import { G } from '../marcheur/lois';
import { enregistrerTraits, FIL_DE_FER, materiauxTraits } from '../rendu/vectoriel';
import type { CleFleche, Note } from './narrateur';

/**
 * Voir l'invisible : flèches des forces (celles dont parle le narrateur, qui se dessinent puis s'estompent),
 * trace du chemin, trajectoire prévue pendant un saut.
 * Tout est tracé avec les mêmes traits que les arêtes des formes (aucune couleur, aucun trait épaissi) ;
 * les forces se distinguent par leur étiquette, la trajectoire prévue par ses pointillés.
 */

/** Longueur dessinée par newton : le poids (≈ 590 N) fait environ 1 m. */
export const ECHELLE_FORCE = 1 / 600;
/** Longueur dessinée par m/s pour la flèche de vitesse. */
export const ECHELLE_VITESSE = 0.45;
const HAUTEUR_CENTRE = 0.72;
const HAUTEUR_POITRINE = 1.0;
const POINTS_TRACE = 2400;

export interface OptionsVues {
  forces: boolean;
  trace: boolean;
}

/** Des segments qui changent à chaque image, dans une seule géométrie. */
class TraitsVivants {
  readonly objet = new THREE.Group();
  private readonly geo = new LineSegmentsGeometry();
  private readonly donnees: Float32Array;
  private n = 0;
  private readonly visibles: LineMaterial;
  private readonly cachees: LineMaterial;

  constructor(private readonly capacite: number) {
    this.donnees = new Float32Array(capacite * 6);
    this.geo.setPositions(this.donnees);
    const { visibles, cachees } = materiauxTraits();
    this.visibles = visibles;
    this.cachees = cachees;
    const a = new LineSegments2(this.geo, visibles);
    a.renderOrder = 5;
    const b = new LineSegments2(this.geo, cachees);
    b.renderOrder = 6;
    for (const l of [a, b]) l.frustumCulled = false;
    this.objet.add(a, b);
    enregistrerTraits(this.objet, [visibles, cachees]);
  }

  vider(): void {
    this.n = 0;
  }

  /** Fondu : 0 = invisible, 1 = comme les arêtes des formes. */
  set alpha(a: number) {
    this.visibles.opacity = FIL_DE_FER.opaciteTrait * a;
    this.cachees.opacity = FIL_DE_FER.opaciteCachee * a;
    this.objet.visible = a > 0.005;
  }

  segment(a: THREE.Vector3, b: THREE.Vector3): void {
    if (this.n >= this.capacite) return;
    this.donnees.set([a.x, a.y, a.z, b.x, b.y, b.z], this.n * 6);
    this.n++;
  }

  envoyer(): void {
    const attr = this.geo.attributes.instanceStart as THREE.InterleavedBufferAttribute;
    (attr.data.array as Float32Array).set(this.donnees);
    attr.data.needsUpdate = true;
    this.geo.instanceCount = this.n;
  }
}

export interface Etiquette {
  cle: CleFleche;
  texte: string;
  /** Point du monde où poser l'étiquette (le bout de la flèche). */
  point: THREE.Vector3;
  /** Fondu de 0 à 1. */
  alpha: number;
}

/** Une flèche qui se dessine en grandissant, suit sa valeur en douceur, puis s'estompe. */
class FlecheVivante {
  readonly traits = new TraitsVivants(3);
  alpha = 0;
  private readonly affiche = new THREE.Vector3();
  private readonly depart = new THREE.Vector3();
  etiquette = '';

  avancer(dt: number, cible: { vecteur: THREE.Vector3; depart: THREE.Vector3; etiquette: string } | null, vue: THREE.Vector3): void {
    if (cible) {
      if (this.alpha < 0.02) {
        // Elle naît : elle part de zéro et grandit jusqu'à sa valeur.
        this.affiche.set(0, 0, 0);
        this.depart.copy(cible.depart);
      }
      this.alpha = Math.min(1, this.alpha + dt / 0.25);
      this.affiche.lerp(cible.vecteur, 1 - Math.exp(-dt * 9));
      this.depart.lerp(cible.depart, 1 - Math.exp(-dt * 30));
      this.etiquette = cible.etiquette;
    } else {
      this.alpha = Math.max(0, this.alpha - dt / 0.6);
    }
    this.traits.alpha = this.alpha;
    this.traits.vider();
    if (this.alpha > 0) fleche(this.traits, this.depart, this.depart.clone().add(this.affiche), vue);
    this.traits.envoyer();
  }

  get bout(): THREE.Vector3 {
    return this.depart.clone().add(this.affiche);
  }
}

/** Une flèche : un trait et une pointe ouverte, tournée vers la caméra. */
function fleche(t: TraitsVivants, a: THREE.Vector3, b: THREE.Vector3, vue: THREE.Vector3): void {
  const d = b.clone().sub(a);
  const l = d.length();
  if (l < 0.02) return;
  d.divideScalar(l);
  let cote = new THREE.Vector3().crossVectors(d, vue);
  if (cote.lengthSq() < 1e-6) cote = new THREE.Vector3(1, 0, 0);
  cote.normalize();
  const pointe = Math.min(0.13, l * 0.35);
  const base = b.clone().addScaledVector(d, -pointe);
  t.segment(a, b);
  t.segment(b, base.clone().addScaledVector(cote, pointe * 0.45));
  t.segment(b, base.clone().addScaledVector(cote, -pointe * 0.45));
}

export class Vues {
  readonly objet = new THREE.Group();
  private readonly traits = new TraitsVivants(POINTS_TRACE + 400);
  private readonly trace: THREE.Vector3[] = [];
  private readonly fleches = new Map<CleFleche, FlecheVivante>();
  etiquettes: Etiquette[] = [];

  constructor(private readonly monde: Monde) {
    this.objet.name = 'visualisation';
    this.objet.add(this.traits.objet);
    for (const cle of ['P', 'N', 'f', 'v', 'R'] as CleFleche[]) {
      const f = new FlecheVivante();
      this.fleches.set(cle, f);
      this.objet.add(f.traits.objet);
    }
  }

  get longueurTrace(): number {
    return this.trace.length;
  }

  /** Après un retour arrière : la trace revient où elle en était. */
  couperTrace(longueur: number): void {
    this.trace.length = Math.min(this.trace.length, longueur);
  }

  effacerTrace(): void {
    this.trace.length = 0;
  }

  /** Ajoute un point à la trace quand il a assez bougé. */
  suivre(position: THREE.Vector3): void {
    const dernier = this.trace[this.trace.length - 1];
    if (dernier && dernier.distanceToSquared(position) < 0.06 * 0.06) return;
    this.trace.push(position.clone());
    if (this.trace.length > POINTS_TRACE) this.trace.splice(0, this.trace.length - POINTS_TRACE);
  }

  /**
   * @param dt temps réel (s) : les fondus continuent même en pause
   * @param note ce dont parle le narrateur (null : rien à montrer)
   */
  dessiner(dt: number, c: Controleur, camera: THREE.Camera, o: OptionsVues, note: Note | null): void {
    const t = this.traits;
    t.vider();
    if (o.trace) {
      for (let i = 1; i < this.trace.length; i++) {
        const a = this.trace[i - 1];
        const b = this.trace[i];
        if (a.distanceToSquared(b) < 2.25) t.segment(a, b); // un saut de plus de 1,5 m est un retour au départ
      }
      if (!c.auSol) this.trajectoire(c);
    }
    t.envoyer();

    const vue = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
    const points = {
      pieds: c.position.clone(),
      centre: c.position.clone().add(new THREE.Vector3(0, HAUTEUR_CENTRE, 0)),
      poitrine: c.position.clone().add(new THREE.Vector3(0, HAUTEUR_POITRINE, 0)),
    };
    this.etiquettes = [];
    for (const [cle, f] of this.fleches) {
      const n = o.forces ? note?.fleches.find((x) => x.cle === cle) : undefined;
      const cible = n && {
        vecteur: n.vecteur.clone().multiplyScalar(cle === 'v' ? ECHELLE_VITESSE : ECHELLE_FORCE),
        depart: points[n.depart],
        etiquette: n.etiquette,
      };
      f.avancer(dt, cible ?? null, vue);
      if (f.alpha > 0.02) this.etiquettes.push({ cle, texte: f.etiquette, point: f.bout, alpha: f.alpha });
    }
  }

  /** Trajectoire prévue (pointillés) : la parabole de la chute libre jusqu'au premier obstacle sous elle. */
  private trajectoire(c: Controleur): void {
    const p = c.position.clone();
    const v = c.vitesse.clone();
    const dt = 1 / 30;
    const bas = new THREE.Vector3(0, -1, 0);
    for (let i = 0; i < 120; i++) {
      const suivant = p.clone().addScaledVector(v, dt);
      v.y -= G * dt;
      // Le sol sous le point suivant : on s'arrête dès que la parabole passe dessous.
      const sol = this.monde.sonder(new THREE.Vector3(suivant.x, p.y + 0.05, suivant.z), bas, 200);
      if (sol && sol.point.y >= suivant.y) {
        if (i % 2 === 0) this.traits.segment(p, suivant.setY(sol.point.y));
        return;
      }
      if (i % 2 === 0) this.traits.segment(p, suivant);
      p.copy(suivant);
    }
  }
}
