import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { enregistrerTraits, materiauxTraits } from '../rendu/vectoriel';
import { Controleur, type Entree, type Impact, type Monde } from './controleur';
import { attitude, CORPS, melanger, REPOS, SEGMENTS, squelette, type Attitude, type Point } from './pose';

/**
 * Le Marcheur à l'écran : un bonhomme bâton tracé avec les mêmes traits que les formes
 * (même épaisseur, même teinte, visible en atténué derrière les volumes), et une ombre douce.
 */

const COTES_TETE = 28;

/** Le monde vu par les rayons : le sol et tous les volumes (formes et décor). */
export class MondeScene implements Monde {
  private readonly rayon = new THREE.Raycaster();
  private cibles: THREE.Object3D[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly sol: THREE.Object3D,
  ) {}

  /** À appeler une fois par image : les formes ont pu changer. */
  rafraichir(): void {
    this.scene.updateMatrixWorld();
    const c: THREE.Object3D[] = [this.sol];
    this.scene.traverse((o) => {
      if (o.userData.selectionnable && o.visible) c.push(o);
    });
    this.cibles = c;
  }

  sonder(origine: THREE.Vector3, direction: THREE.Vector3, portee: number): Impact | null {
    this.rayon.set(origine, direction);
    this.rayon.far = portee;
    const i = this.rayon.intersectObjects(this.cibles, false)[0];
    if (!i || !i.face) return null;
    const n = i.face.normal.clone().transformDirection(i.object.matrixWorld);
    if (n.dot(direction) > 0) n.negate();
    return { distance: i.distance, point: i.point.clone(), normale: n };
  }
}

export class Marcheur {
  readonly objet = new THREE.Group();
  readonly corps: Controleur;
  private readonly geo = new LineSegmentsGeometry();
  private readonly points = new Float32Array((SEGMENTS.length + COTES_TETE) * 6);
  private readonly ombres: THREE.Mesh[] = [];
  private readonly teteOmbre: THREE.Mesh;
  private attitudeCourante: Attitude = { ...REPOS };
  private phase = 0;
  private temps = 0;

  /**
   * @param fantome son double d'un univers parallèle : mêmes traits, atténués, sans ombre.
   */
  constructor(monde: Monde, depart: THREE.Vector3, fantome = false) {
    this.objet.name = fantome ? 'fantome' : 'marcheur';
    this.corps = new Controleur(monde, depart);

    this.geo.setPositions(this.points);
    const { visibles, cachees } = materiauxTraits();
    const a = new LineSegments2(this.geo, visibles);
    a.renderOrder = 3;
    const b = new LineSegments2(this.geo, cachees);
    b.renderOrder = 4;
    for (const l of [a, b]) l.frustumCulled = false;
    this.objet.add(a, b);
    enregistrerTraits(this.objet, [visibles, cachees]);
    if (fantome) {
      visibles.opacity *= 0.42;
      cachees.opacity *= 0.42;
    }

    // Des volumes invisibles qui ne servent qu'à projeter son ombre.
    const invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const membre = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
    for (let i = 0; i < SEGMENTS.length; i++) {
      const m = new THREE.Mesh(membre, invisible);
      m.castShadow = !fantome;
      this.ombres.push(m);
      this.objet.add(m);
    }
    this.teteOmbre = new THREE.Mesh(new THREE.SphereGeometry(CORPS.tete, 12, 8), invisible);
    this.teteOmbre.castShadow = !fantome;
    this.objet.add(this.teteOmbre);
  }

  /** Une image : la physique, puis l'attitude, puis les traits. */
  avancer(dt: number, entree: Entree, camera: THREE.Camera): void {
    const c = this.corps;
    c.avancer(dt, entree);
    this.temps += dt;

    // Le pas avance avec la distance parcourue : les pieds ne patinent pas.
    const v = Math.hypot(c.vitesse.x, c.vitesse.z);
    const foulee = c.etat === 'course' ? 1.7 : 1.15;
    if (c.etat === 'marche' || c.etat === 'course') this.phase += ((v * dt) / foulee) * Math.PI * 2;
    else if (c.etat === 'bloque') this.phase += dt * 7;

    const voulue = attitude(c.etat, this.phase, this.temps, c.vitesse.y);
    this.attitudeCourante = melanger(this.attitudeCourante, voulue, 1 - Math.exp(-dt * (c.etat === 'marche' || c.etat === 'course' ? 22 : 9)));
    this.dessiner(camera);
  }

  private dessiner(camera: THREE.Camera): void {
    const s = squelette(this.attitudeCourante);
    const cap = this.corps.cap;
    const cs = Math.cos(cap);
    const sn = Math.sin(cap);
    const p = this.corps.position;
    // Repère local (x à sa gauche, z devant) → monde.
    const monde = (q: Point): THREE.Vector3 =>
      new THREE.Vector3(p.x + q[0] * cs + q[2] * sn, p.y + q[1], p.z - q[0] * sn + q[2] * cs);

    let k = 0;
    const segment = (u: THREE.Vector3, w: THREE.Vector3) => {
      this.points.set([u.x, u.y, u.z, w.x, w.y, w.z], k);
      k += 6;
    };
    SEGMENTS.forEach(([de, vers], i) => {
      const u = monde(s[de]);
      const w = monde(s[vers]);
      segment(u, w);
      const m = this.ombres[i];
      const d = w.clone().sub(u);
      m.position.copy(u).addScaledVector(d, 0.5);
      m.scale.set(1, Math.max(1e-3, d.length()), 1);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    });

    // La tête : un cercle tourné vers la caméra.
    const centre = monde(s.tete);
    this.teteOmbre.position.copy(centre);
    const droite = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const haut = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const surCercle = (i: number) => {
      const a = (i / COTES_TETE) * Math.PI * 2;
      return centre.clone().addScaledVector(droite, Math.cos(a) * CORPS.tete).addScaledVector(haut, Math.sin(a) * CORPS.tete);
    };
    for (let i = 0; i < COTES_TETE; i++) segment(surCercle(i), surCercle(i + 1));

    const attr = this.geo.attributes.instanceStart as THREE.InterleavedBufferAttribute;
    (attr.data.array as Float32Array).set(this.points);
    attr.data.needsUpdate = true;
  }
}
