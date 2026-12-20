import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { Controleur, Monde } from '../marcheur/controleur';
import { G } from '../marcheur/lois';
import { enregistrerTraits, materiauxTraits } from '../rendu/vectoriel';
import { forces, type CleForce } from './forces';

/**
 * Voir l'invisible : flèches des forces, trace du chemin, trajectoire prévue pendant un saut.
 * Tout est tracé avec les mêmes traits que les arêtes des formes (aucune couleur, aucun trait épaissi) ;
 * les forces se distinguent par leur étiquette, la trajectoire prévue par ses pointillés.
 */

/** Longueur dessinée par newton : le poids (≈ 590 N) fait environ 1 m. */
export const ECHELLE_FORCE = 1 / 600;
const HAUTEUR_CENTRE = 0.72;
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

  constructor(private readonly capacite: number) {
    this.donnees = new Float32Array(capacite * 6);
    this.geo.setPositions(this.donnees);
    const { visibles, cachees } = materiauxTraits();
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
  cle: CleForce;
  texte: string;
  /** Point du monde où poser l'étiquette (le bout de la flèche). */
  point: THREE.Vector3;
}

export class Vues {
  readonly objet = new THREE.Group();
  private readonly traits = new TraitsVivants(POINTS_TRACE + 400);
  private readonly trace: THREE.Vector3[] = [];
  etiquettes: Etiquette[] = [];

  constructor(private readonly monde: Monde) {
    this.objet.name = 'visualisation';
    this.objet.add(this.traits.objet);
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

  dessiner(c: Controleur, camera: THREE.Camera, o: OptionsVues): void {
    const t = this.traits;
    t.vider();
    this.etiquettes = [];

    if (o.trace) {
      for (let i = 1; i < this.trace.length; i++) {
        const a = this.trace[i - 1];
        const b = this.trace[i];
        if (a.distanceToSquared(b) < 2.25) t.segment(a, b); // un saut de plus de 1,5 m est un retour au départ
      }
      if (!c.auSol) this.trajectoire(c);
    }

    if (o.forces) {
      const vue = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
      const pieds = c.position.clone();
      const centre = c.position.clone().add(new THREE.Vector3(0, HAUTEUR_CENTRE, 0));
      for (const f of forces(c)) {
        const depart = f.application === 'centre' ? centre : pieds;
        const bout = depart.clone().addScaledVector(f.vecteur, ECHELLE_FORCE);
        this.fleche(depart, bout, vue);
        this.etiquettes.push({ cle: f.cle, texte: `${f.cle} = ${Math.round(f.vecteur.length())} N`, point: bout });
      }
    }
    t.envoyer();
  }

  /** Une flèche : un trait et une pointe ouverte, tournée vers la caméra. */
  private fleche(a: THREE.Vector3, b: THREE.Vector3, vue: THREE.Vector3): void {
    const d = b.clone().sub(a);
    const l = d.length();
    if (l < 0.02) return;
    d.divideScalar(l);
    let cote = new THREE.Vector3().crossVectors(d, vue);
    if (cote.lengthSq() < 1e-6) cote = new THREE.Vector3(1, 0, 0);
    cote.normalize();
    const pointe = Math.min(0.13, l * 0.35);
    const base = b.clone().addScaledVector(d, -pointe);
    this.traits.segment(a, b);
    this.traits.segment(b, base.clone().addScaledVector(cote, pointe * 0.45));
    this.traits.segment(b, base.clone().addScaledVector(cote, -pointe * 0.45));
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
