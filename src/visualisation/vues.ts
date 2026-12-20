import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Controleur, Monde, SourceRegles } from '../marcheur/controleur';
import { G } from '../marcheur/lois';
import { enregistrerTraits, FIL_DE_FER, materiauxTraits } from '../rendu/vectoriel';
import { forcesPermanentes, type CleFleche, type Note } from './narrateur';

/**
 * Voir l'invisible : flèches des forces (toutes celles qui agissent, en permanence ; elles se dessinent quand une force
 * commence et s'estompent quand elle cesse ; le narrateur y ajoute la vitesse et la résultante dont il parle),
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
export class TraitsVivants {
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
  /** La flèche finit à gauche du corps (vu de la caméra) : l'étiquette s'écrit vers la gauche, sans traverser le corps. */
  gauche?: boolean;
}

type Ancre = 'centre' | 'pieds' | 'poitrine';
/** Écart entre le corps et le départ d'une flèche (m) : elle part de son contour, jamais à travers lui. */
const ECART_AVANT = 0.3;
const ECART_COTE = 0.34;

/**
 * Où faire partir une flèche pour qu'elle ne traverse pas le bonhomme :
 *  - plutôt horizontale (vitesse, frottement, résultante) : depuis le bord du corps, dans sa direction ;
 *  - plutôt verticale (poids, réaction) : à côté du corps, P d'un côté et N de l'autre, vus depuis la caméra.
 */
export function departHorsCorps(cle: CleFleche, ancre: THREE.Vector3, vecteur: THREE.Vector3, droite: THREE.Vector3, sol = -Infinity): THREE.Vector3 {
  const l = vecteur.length();
  const horiz = Math.hypot(vecteur.x, vecteur.z);
  if (l > 1e-6 && horiz / l > 0.6) return ancre.clone().add(new THREE.Vector3(vecteur.x / horiz, 0, vecteur.z / horiz).multiplyScalar(ECART_AVANT));
  const cote = cle === 'N' ? -1 : 1;
  const d = ancre.clone().addScaledVector(droite, cote * ECART_COTE);
  // Le poids, dessiné à côté du corps, s'arrête juste au-dessus du sol au lieu de s'y enfoncer.
  if (cle === 'P' && vecteur.y < 0 && Number.isFinite(sol)) d.y = Math.max(d.y, sol + l + 0.04);
  return d;
}

/** Une flèche qui se dessine en grandissant, suit sa valeur en douceur, puis s'estompe ; elle colle au corps. */
class FlecheVivante {
  readonly traits = new TraitsVivants(3);
  alpha = 0;
  private readonly affiche = new THREE.Vector3();
  private readonly depart = new THREE.Vector3();
  private ancre: Ancre = 'centre';
  private direction = new THREE.Vector3(0, 1, 0);
  etiquette = '';

  constructor(private readonly cle: CleFleche) {}

  avancer(
    dt: number,
    cible: { vecteur: THREE.Vector3; ancre: Ancre; etiquette: string } | null,
    points: Record<Ancre, THREE.Vector3>,
    droite: THREE.Vector3,
    vue: THREE.Vector3,
  ): void {
    if (cible) {
      // Elle naît : elle part de zéro et grandit jusqu'à sa valeur.
      if (this.alpha < 0.02) this.affiche.set(0, 0, 0);
      this.alpha = Math.min(1, this.alpha + dt / 0.25);
      this.affiche.lerp(cible.vecteur, 1 - Math.exp(-dt * 9));
      this.ancre = cible.ancre;
      if (cible.vecteur.lengthSq() > 1e-8) this.direction.copy(cible.vecteur);
      this.etiquette = cible.etiquette;
    } else {
      this.alpha = Math.max(0, this.alpha - dt / 0.6);
    }
    // Le départ est recalculé à chaque image depuis le corps : la flèche ne traîne jamais derrière lui.
    const sens = this.affiche.lengthSq() > 1e-6 ? this.affiche : this.direction;
    this.depart.copy(departHorsCorps(this.cle, points[this.ancre], sens.clone().setLength(Math.max(this.affiche.length(), 1e-3)), droite, points.pieds.y));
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

  /** Les lois du lieu (étape 5), pour prévoir la trajectoire. */
  regles: SourceRegles | null = null;

  constructor(private readonly monde: Monde) {
    this.objet.name = 'visualisation';
    this.objet.add(this.traits.objet);
    for (const cle of ['P', 'N', 'f', 'v', 'R', 'F'] as CleFleche[]) {
      const f = new FlecheVivante(cle);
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
    const droite = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    const points: Record<Ancre, THREE.Vector3> = {
      pieds: c.position.clone(),
      centre: c.position.clone().add(new THREE.Vector3(0, HAUTEUR_CENTRE, 0)),
      poitrine: c.position.clone().add(new THREE.Vector3(0, HAUTEUR_POITRINE, 0)),
    };
    this.etiquettes = [];
    // Toutes ses forces, tout le temps (règle d'AXIOME) ; le narrateur précise ou ajoute ce dont il parle.
    const permanentes = o.forces ? forcesPermanentes(c) : [];
    for (const [cle, f] of this.fleches) {
      const n = o.forces ? note?.fleches.find((x) => x.cle === cle) ?? permanentes.find((x) => x.cle === cle) : undefined;
      const cible = n && {
        vecteur: n.vecteur.clone().multiplyScalar(cle === 'v' ? ECHELLE_VITESSE : ECHELLE_FORCE),
        ancre: n.depart,
        etiquette: n.etiquette,
      };
      f.avancer(dt, cible ?? null, points, droite, vue);
      if (f.alpha > 0.02) {
        const bout = f.bout;
        this.etiquettes.push({ cle, texte: f.etiquette, point: bout, alpha: f.alpha, gauche: bout.clone().sub(points.centre).dot(droite) < -0.05 });
      }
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
      // La pesanteur du lieu et les poussées des lois (vent, attraction…) courbent la trajectoire prévue.
      if (this.regles) {
        const r = this.regles(p, v);
        v.addScaledVector(r.a, dt);
        v.y -= r.g * dt;
      } else v.y -= G * dt;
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
