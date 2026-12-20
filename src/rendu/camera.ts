import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Caméra libre pour ordinateur.
 * Souris : clic gauche = tourner, clic droit = glisser, molette = avancer/reculer.
 * Clavier (touches physiques, valables en AZERTY comme en QWERTY) :
 *   Z Q S D ou flèches = se déplacer, A / E = descendre / monter, Maj = plus vite,
 *   F = revenir au centre.
 */

const DIRECTIONS: Record<string, [number, number, number]> = {
  KeyW: [0, 0, 1], ArrowUp: [0, 0, 1],
  KeyS: [0, 0, -1], ArrowDown: [0, 0, -1],
  KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0],
  KeyD: [1, 0, 0], ArrowRight: [1, 0, 0],
  KeyQ: [0, -1, 0], KeyE: [0, 1, 0],
};

export class CameraLibre {
  readonly camera: THREE.PerspectiveCamera;
  readonly controles: OrbitControls;
  /** Faux quand le clavier sert au Marcheur. */
  clavier = true;
  private readonly appuyees = new Set<string>();
  private retour: { depuis: THREE.Vector3; vers: THREE.Vector3; cam: THREE.Vector3; t: number } | null = null;

  constructor(element: HTMLElement) {
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
    this.camera.position.set(9, 5.5, 11);
    this.controles = new OrbitControls(this.camera, element);
    this.controles.target.set(0, 0.8, 0);
    this.controles.enableDamping = true;
    this.controles.dampingFactor = 0.08;
    this.controles.minDistance = 1.5;
    this.controles.maxDistance = 400;
    this.controles.maxPolarAngle = Math.PI * 0.495;
    this.controles.zoomToCursor = true;
    this.controles.update();

    addEventListener('keydown', (e) => {
      // Les champs gardent leurs touches, et Ctrl/Cmd + touche est un raccourci, pas un déplacement.
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !this.clavier) return;
      if (e.code === 'KeyF') this.recentrer();
      if (e.code in DIRECTIONS) {
        this.appuyees.add(e.code);
        e.preventDefault();
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.appuyees.add('Shift');
    });
    addEventListener('keyup', (e) => {
      this.appuyees.delete(e.code);
      if (e.code.startsWith('Shift')) this.appuyees.delete('Shift');
    });
    addEventListener('blur', () => this.appuyees.clear());
  }

  get distance(): number {
    return this.camera.position.distanceTo(this.controles.target);
  }

  /** Tourner la vue autour du point regardé (radians), comme un glissement de souris. */
  orbiter(dAzimut: number, dPolaire: number): void {
    const decalage = this.camera.position.clone().sub(this.controles.target);
    const s = new THREE.Spherical().setFromVector3(decalage);
    s.theta -= dAzimut;
    s.phi = Math.min(this.controles.maxPolarAngle, Math.max(0.12, s.phi - dPolaire));
    this.camera.position.copy(this.controles.target).add(new THREE.Vector3().setFromSpherical(s));
    this.camera.lookAt(this.controles.target);
  }

  /** Rapprocher (facteur < 1) ou éloigner (> 1) la vue. */
  zoomer(facteur: number): void {
    const decalage = this.camera.position.clone().sub(this.controles.target);
    const d = Math.min(this.controles.maxDistance, Math.max(this.controles.minDistance, decalage.length() * facteur));
    this.camera.position.copy(this.controles.target).add(decalage.setLength(d));
  }

  recentrer(): void {
    const vers = new THREE.Vector3(0, 0.8, 0);
    const decalage = this.camera.position.clone().sub(this.controles.target);
    this.retour = { depuis: this.controles.target.clone(), vers, cam: decalage, t: 0 };
  }

  redimensionner(largeur: number, hauteur: number): void {
    this.camera.aspect = largeur / hauteur;
    // Écran en hauteur (téléphone) : on élargit le champ vertical pour garder assez de largeur visible.
    const base = 45;
    this.camera.fov = this.camera.aspect >= 1 ? base : Math.min(78, (2 * Math.atan(Math.tan((base * Math.PI) / 360) / Math.sqrt(this.camera.aspect)) * 180) / Math.PI);
    this.camera.updateProjectionMatrix();
  }

  /** Avance la caméra d'une image (dt en secondes). */
  avancer(dt: number): void {
    if (this.retour) {
      const r = this.retour;
      r.t = Math.min(1, r.t + dt * 2.2);
      const k = 1 - (1 - r.t) ** 3;
      this.controles.target.lerpVectors(r.depuis, r.vers, k);
      this.camera.position.copy(this.controles.target).add(r.cam);
      if (r.t >= 1) this.retour = null;
    }

    const v = new THREE.Vector3();
    if (!this.clavier) this.appuyees.clear();
    for (const code of this.appuyees) {
      const d = DIRECTIONS[code];
      if (d) v.add(new THREE.Vector3(...d));
    }
    if (v.lengthSq() > 0) {
      this.retour = null;
      const avant = this.controles.target.clone().sub(this.camera.position).setY(0).normalize();
      const droite = new THREE.Vector3().crossVectors(avant, this.camera.up).normalize();
      const pas = (this.appuyees.has('Shift') ? 3 : 1) * Math.max(2, this.distance * 0.6) * dt;
      const deplacement = new THREE.Vector3()
        .addScaledVector(avant, v.z)
        .addScaledVector(droite, v.x)
        .addScaledVector(this.camera.up, v.y)
        .normalize()
        .multiplyScalar(pas);
      this.camera.position.add(deplacement);
      this.controles.target.add(deplacement);
      if (this.controles.target.y < 0) {
        const remonte = -this.controles.target.y;
        this.controles.target.y += remonte;
        this.camera.position.y += remonte;
      }
    }
    this.controles.update(dt);
  }
}
