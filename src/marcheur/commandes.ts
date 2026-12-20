import * as THREE from 'three';
import type { Entree } from './controleur';

/**
 * Le clavier du Marcheur (touches physiques, AZERTY comme QWERTY) :
 * Z Q S D ou flèches pour marcher (par rapport à la caméra), Maj pour courir,
 * Espace pour sauter, R pour revenir au départ.
 * Sur téléphone, la manette tactile remplit `manette` et les boutons appellent sauter() / demanderRetour().
 */

const AVANT = ['KeyW', 'ArrowUp'];
const ARRIERE = ['KeyS', 'ArrowDown'];
const GAUCHE = ['KeyA', 'ArrowLeft'];
const DROITE = ['KeyD', 'ArrowRight'];

export class Commandes {
  actif = false;
  private readonly appuyees = new Set<string>();
  private saut = false;
  private retour = false;
  /** Manette tactile : dr à droite, av vers l'avant, entre −1 et 1. */
  readonly manette = { dr: 0, av: 0 };

  constructor() {
    addEventListener('keydown', (e) => {
      if (!this.actif) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') {
        if (!e.repeat) this.saut = true;
        e.preventDefault();
      } else if (e.code === 'KeyR') this.retour = true;
      this.appuyees.add(e.code.startsWith('Shift') ? 'Shift' : e.code);
    });
    addEventListener('keyup', (e) => this.appuyees.delete(e.code.startsWith('Shift') ? 'Shift' : e.code));
    addEventListener('blur', () => this.appuyees.clear());
  }

  sauter(): void {
    if (this.actif) this.saut = true;
  }

  demanderRetour(): void {
    if (this.actif) this.retour = true;
  }

  /** Demande de retour au départ (une seule fois par appui). */
  prendreRetour(): boolean {
    const r = this.retour;
    this.retour = false;
    return r;
  }

  /** L'entrée du moment, avec « avant » = la direction où regarde la caméra. */
  lire(camera: THREE.Camera, cible: THREE.Vector3): Entree {
    const a = (codes: string[]) => (this.actif && codes.some((c) => this.appuyees.has(c)) ? 1 : 0);
    const m = this.actif ? this.manette : { dr: 0, av: 0 };
    const av = a(AVANT) - a(ARRIERE) + m.av;
    const dr = a(DROITE) - a(GAUCHE) + m.dr;
    const pousse = Math.hypot(m.dr, m.av);
    const avant = cible.clone().sub(camera.position).setY(0);
    if (avant.lengthSq() < 1e-9) avant.set(0, 0, -1);
    avant.normalize();
    const droite = new THREE.Vector3(-avant.z, 0, avant.x);
    const d = avant.multiplyScalar(av).add(droite.multiplyScalar(dr));
    if (d.lengthSq() > 1) d.normalize();
    const sauter = this.saut;
    this.saut = false;
    return { x: d.x, z: d.z, courir: this.actif && (this.appuyees.has('Shift') || pousse > 0.92), sauter: this.actif && sauter };
  }

  vider(): void {
    this.appuyees.clear();
    this.manette.dr = 0;
    this.manette.av = 0;
    this.saut = false;
  }
}
