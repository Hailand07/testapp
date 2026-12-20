import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { enregistrerTraits, FIL_DE_FER } from './vectoriel';

/**
 * Poignées de l'Atelier, dessinées avec exactement les mêmes traits que les arêtes des formes
 * (même épaisseur, même teinte, aucune surbrillance ni couleur) : déplacer le long d'un axe ou sur le sol, tourner autour
 * d'un axe, étirer le long d'un axe ou en entier. Taille constante à l'écran.
 */

export type ModePoignees = 'translate' | 'rotate' | 'scale';
type Axe = 'x' | 'y' | 'z';
type Prise = Axe | 'sol' | 'tout';

const AXES: Record<Axe, THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};
const RAD = Math.PI / 180;
/** Épaisseur des zones de prise (invisibles) : plus large au doigt qu'à la souris. */
const PRISE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 0.16 : 0.07;

interface Poignee {
  prise: Prise;
  trait: LineMaterial;
  cible: THREE.Mesh;
  objet: THREE.Object3D;
}

/** Segments (paires de points) en une géométrie de traits épais. */
function traits(points: number[]): LineSegmentsGeometry {
  return new LineSegmentsGeometry().setPositions(points);
}

function cercle(axe: Axe, r = 1, n = 72): number[] {
  const p: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    const pt = (t: number) => (axe === 'x' ? [0, Math.cos(t) * r, Math.sin(t) * r] : axe === 'y' ? [Math.cos(t) * r, 0, Math.sin(t) * r] : [Math.cos(t) * r, Math.sin(t) * r, 0]);
    p.push(...pt(a), ...pt(b));
  }
  return p;
}

/** Fait tourner des points définis le long de X vers l'axe voulu. */
function versAxe(points: number[], axe: Axe): number[] {
  const r: number[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i], points[i + 1], points[i + 2]];
    if (axe === 'x') r.push(x, y, z);
    else if (axe === 'y') r.push(y, x, z);
    else r.push(z, y, x);
  }
  return r;
}

function cube(c: [number, number, number], d: number): number[] {
  const [x, y, z] = c;
  const s = [-d, d];
  const p: number[] = [];
  for (const a of s) for (const b of s) {
    p.push(x - d, y + a, z + b, x + d, y + a, z + b);
    p.push(x + a, y - d, z + b, x + a, y + d, z + b);
    p.push(x + a, y + b, z - d, x + a, y + b, z + d);
  }
  return p;
}

export class Poignees {
  readonly racine = new THREE.Group();
  private readonly groupes: Record<ModePoignees, THREE.Group> = {
    translate: new THREE.Group(),
    rotate: new THREE.Group(),
    scale: new THREE.Group(),
  };
  private readonly poignees: Record<ModePoignees, Poignee[]> = { translate: [], rotate: [], scale: [] };
  private readonly materiaux: LineMaterial[] = [];
  private objet: THREE.Object3D | null = null;
  private modeCourant: ModePoignees = 'translate';
  private visibles = new Set<Prise>(['x', 'y', 'z', 'sol', 'tout']);
  private survolee: Poignee | null = null;
  private glissement: {
    p: Poignee;
    depart: THREE.Vector3;
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    echelle: THREE.Vector3;
    plan: THREE.Plane;
    axe: THREE.Vector3;
    ecranDepart: THREE.Vector2;
  } | null = null;
  private readonly lanceur = new THREE.Raycaster();
  private readonly pointeur = new THREE.Vector2();

  /** Appelés au début et à la fin d'un glissement, et à chaque mouvement. */
  surDebut: () => void = () => {};
  surMouvement: () => void = () => {};
  surFin: () => void = () => {};

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly dom: HTMLElement) {
    this.racine.name = 'poignees';
    this.racine.renderOrder = 20;
    this.racine.visible = false;
    for (const g of Object.values(this.groupes)) this.racine.add(g);
    this.construire();
    this.brancher();
  }

  get dragging(): boolean {
    return !!this.glissement;
  }

  /** Une poignée est sous le curseur (le clic lui appartient). */
  get survol(): boolean {
    return !!this.survolee;
  }

  get object(): THREE.Object3D | null {
    return this.objet;
  }

  attach(o: THREE.Object3D): void {
    this.objet = o;
    this.racine.visible = true;
  }

  detach(): void {
    this.objet = null;
    this.racine.visible = false;
    this.survolee = null;
  }

  setMode(m: ModePoignees): void {
    this.modeCourant = m;
    this.majVisibilite();
  }

  /** Choisit les poignées montrées (un trou ne se soulève pas et ne tourne qu'autour de Y). */
  montrer(prises: Prise[]): void {
    this.visibles = new Set(prises);
    this.majVisibilite();
  }

  setResolution(l: number, h: number): void {
    for (const m of this.materiaux) m.resolution.set(l, h);
  }

  /** À chaque image : suivre l'objet et garder une taille constante à l'écran. */
  mettreAJour(): void {
    if (!this.objet) return;
    this.objet.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(this.objet.matrixWorld);
    this.racine.position.copy(p);
    const d = p.distanceTo(this.camera.position);
    this.racine.scale.setScalar(d * Math.tan((this.camera.fov * RAD) / 2) * 0.32);
    // Étirer se fait dans le repère de la forme ; déplacer et tourner dans celui du monde.
    if (this.modeCourant === 'scale') this.racine.quaternion.copy(this.objet.quaternion);
    else this.racine.quaternion.identity();
  }

  // --- Dessin ---

  private ajouter(mode: ModePoignees, prise: Prise, points: number[], cible: THREE.BufferGeometry) {
    const trait = new LineMaterial({ linewidth: FIL_DE_FER.epaisseur, transparent: true, opacity: FIL_DE_FER.opaciteTrait, depthTest: false, depthWrite: false, worldUnits: false });
    this.materiaux.push(trait);
    const ligne = new LineSegments2(traits(points), trait);
    ligne.renderOrder = 20;
    const zone = new THREE.Mesh(cible, new THREE.MeshBasicMaterial({ visible: false }));
    const o = new THREE.Group();
    o.add(ligne, zone);
    this.groupes[mode].add(o);
    this.poignees[mode].push({ prise, trait, cible: zone, objet: o });
  }

  private construire(): void {
    const tige = (l0: number, l1: number) => new THREE.CylinderGeometry(PRISE, PRISE, l1 - l0, 8).rotateZ(-Math.PI / 2).translate((l0 + l1) / 2, 0, 0);
    const tourne = (g: THREE.BufferGeometry, axe: Axe) => (axe === 'y' ? g.rotateZ(Math.PI / 2).scale(-1, 1, 1) : axe === 'z' ? g.rotateY(-Math.PI / 2) : g);

    for (const axe of ['x', 'y', 'z'] as Axe[]) {
      // Déplacer : une tige et une pointe ouverte.
      const fleche = [0.18, 0, 0, 1, 0, 0, 1, 0, 0, 0.88, 0.055, 0, 1, 0, 0, 0.88, -0.055, 0, 1, 0, 0, 0.88, 0, 0.055, 1, 0, 0, 0.88, 0, -0.055];
      this.ajouter('translate', axe, versAxe(fleche, axe), tourne(tige(0.15, 1.05), axe));
      // Tourner : un cercle autour de l'axe.
      this.ajouter('rotate', axe, cercle(axe), new THREE.TorusGeometry(1, PRISE, 6, 48).rotateX(axe === 'y' ? Math.PI / 2 : 0).rotateY(axe === 'x' ? Math.PI / 2 : 0));
      // Étirer : une tige terminée par un petit cube.
      this.ajouter('scale', axe, versAxe([0.18, 0, 0, 0.86, 0, 0, ...cube([0.92, 0, 0], 0.06)], axe), tourne(tige(0.15, 1), axe));
    }
    // Déplacer sur le sol : un petit carré.
    const c = [0.22, 0, 0.22, 0.46, 0, 0.22, 0.46, 0, 0.22, 0.46, 0, 0.46, 0.46, 0, 0.46, 0.22, 0, 0.46, 0.22, 0, 0.46, 0.22, 0, 0.22];
    this.ajouter('translate', 'sol', c, new THREE.BoxGeometry(0.26, 0.04, 0.26).translate(0.34, 0, 0.34));
    // Étirer en entier : un cube au centre.
    this.ajouter('scale', 'tout', cube([0, 0, 0], 0.09), new THREE.BoxGeometry(0.24, 0.24, 0.24));
    // Le centre, pour s'y retrouver.
    this.ajouter('translate', 'tout', [-0.05, 0, 0, 0.05, 0, 0, 0, -0.05, 0, 0, 0.05, 0, 0, 0, -0.05, 0, 0, 0.05], new THREE.SphereGeometry(0.001));
    this.majVisibilite();
    enregistrerTraits(this.racine, this.materiaux);
  }

  private majVisibilite(): void {
    for (const [mode, g] of Object.entries(this.groupes) as [ModePoignees, THREE.Group][]) g.visible = mode === this.modeCourant;
    for (const p of this.poignees[this.modeCourant]) p.objet.visible = this.visibles.has(p.prise) || (p.prise === 'tout' && this.modeCourant === 'translate');
  }

  // --- Souris ---

  private viser(e: PointerEvent): Poignee | null {
    if (!this.objet) return null;
    const r = this.dom.getBoundingClientRect();
    this.pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.lanceur.setFromCamera(this.pointeur, this.camera);
    this.racine.updateMatrixWorld(true);
    const candidates = this.poignees[this.modeCourant].filter((p) => p.objet.visible && p.prise !== 'tout' || (p.prise === 'tout' && this.modeCourant === 'scale' && p.objet.visible));
    const touches = this.lanceur.intersectObjects(candidates.map((p) => p.cible), false);
    return touches.length ? candidates.find((p) => p.cible === touches[0].object) ?? null : null;
  }

  private rayon(e: PointerEvent): THREE.Ray {
    const r = this.dom.getBoundingClientRect();
    this.pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.lanceur.setFromCamera(this.pointeur, this.camera);
    return this.lanceur.ray;
  }

  /** Plan qui contient l'axe et fait au mieux face à la caméra. */
  private planPourAxe(centre: THREE.Vector3, axe: THREE.Vector3): THREE.Plane {
    const vue = this.camera.position.clone().sub(centre).normalize();
    const n = vue.clone().sub(axe.clone().multiplyScalar(vue.dot(axe)));
    if (n.lengthSq() < 1e-6) n.set(0, 1, 0);
    return new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), centre);
  }

  private brancher(): void {
    // En phase de capture : un clic sur une poignée ne doit ni tourner la vue ni changer la sélection.
    this.dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.objet) return;
      const p = this.viser(e);
      if (!p) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      this.dom.setPointerCapture(e.pointerId);
      const o = this.objet;
      const centre = o.position.clone();
      let axe = new THREE.Vector3();
      let plan: THREE.Plane;
      if (p.prise === 'sol') {
        plan = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), centre);
      } else if (p.prise === 'tout') {
        plan = this.planPourAxe(centre, new THREE.Vector3(0, 1, 0));
      } else {
        axe = AXES[p.prise].clone();
        if (this.modeCourant === 'scale') axe.applyQuaternion(o.quaternion);
        plan = this.modeCourant === 'rotate' ? new THREE.Plane().setFromNormalAndCoplanarPoint(axe, centre) : this.planPourAxe(centre, axe);
      }
      const depart = this.rayon(e).intersectPlane(plan, new THREE.Vector3());
      if (!depart) return;
      this.glissement = {
        p, depart, plan, axe,
        position: o.position.clone(),
        quaternion: o.quaternion.clone(),
        echelle: o.scale.clone(),
        ecranDepart: new THREE.Vector2(e.clientX, e.clientY),
      };
      this.surDebut();
    }, { capture: true });

    this.dom.addEventListener('pointermove', (e) => {
      if (!this.glissement) {
        const p = this.viser(e);
        if (p !== this.survolee) {
          this.survolee = p;
          this.dom.style.cursor = p ? 'pointer' : '';
        }
        return;
      }
      const g = this.glissement;
      const o = this.objet;
      if (!o) return;
      const ici = this.rayon(e).intersectPlane(g.plan, new THREE.Vector3());
      if (!ici) return;
      const delta = ici.clone().sub(g.depart);
      if (this.modeCourant === 'translate') {
        const d = g.p.prise === 'sol' ? delta.setY(0) : g.axe.clone().multiplyScalar(delta.dot(g.axe));
        o.position.copy(g.position).add(d);
        o.position.set(pas(o.position.x, 0.1), pas(o.position.y, 0.1), pas(o.position.z, 0.1));
        if (g.p.prise !== 'sol') {
          // Seul l'axe tiré bouge (le pas ne doit pas décaler les autres).
          for (const a of ['x', 'y', 'z'] as Axe[]) if (a !== g.p.prise) o.position[a] = g.position[a];
        } else o.position.y = g.position.y;
      } else if (this.modeCourant === 'rotate') {
        const c = g.position;
        const a = g.depart.clone().sub(c);
        const b = ici.clone().sub(c);
        let angle = Math.atan2(a.clone().cross(b).dot(g.axe), a.dot(b));
        angle = pas(angle / RAD, 5) * RAD;
        o.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(g.axe, angle).multiply(g.quaternion));
      } else {
        if (g.p.prise === 'tout') {
          const k = Math.max(0.05, 1 + (e.clientX - g.ecranDepart.x - (e.clientY - g.ecranDepart.y)) / 200);
          o.scale.copy(g.echelle).multiplyScalar(pas(k, 0.05));
        } else {
          const c = g.position;
          const t0 = g.depart.clone().sub(c).dot(g.axe);
          const t1 = ici.clone().sub(c).dot(g.axe);
          const k = Math.abs(t0) > 1e-4 ? Math.max(0.05, pas(t1 / t0, 0.05)) : 1;
          o.scale.copy(g.echelle);
          o.scale[g.p.prise as Axe] = g.echelle[g.p.prise as Axe] * k;
        }
      }
      this.surMouvement();
    });

    const lacher = (e: PointerEvent) => {
      if (!this.glissement) return;
      this.glissement = null;
      this.survolee = null;
      if (this.dom.hasPointerCapture(e.pointerId)) this.dom.releasePointerCapture(e.pointerId);
      e.stopImmediatePropagation();
      this.surFin();
    };
    this.dom.addEventListener('pointerup', lacher, { capture: true });
    this.dom.addEventListener('pointercancel', lacher, { capture: true });
  }
}

const pas = (v: number, p: number) => Math.round(v / p) * p;
