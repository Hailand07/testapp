import * as THREE from 'three';
import type { Forme } from '../monde/formes';

/**
 * Le sol : un grand disque anthracite uni, percé par les trous de la scène.
 * On le reconstruit seulement quand un trou change.
 */

const RAYON = 1200;

export class Sol {
  readonly objet: THREE.Mesh;
  private signature = '';

  constructor() {
    this.objet = new THREE.Mesh(
      new THREE.CircleGeometry(RAYON, 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 1, metalness: 0 }),
    );
    this.objet.receiveShadow = true;
    this.objet.name = 'sol';
  }

  /** Perce le sol à l'emplacement des trous. */
  percer(trous: Forme[]): void {
    const sig = JSON.stringify(trous.map((t) => [t.position[0], t.position[2], t.rotation[1], t.dims.largeur, t.dims.longueur]));
    if (sig === this.signature) return;
    this.signature = sig;

    const forme = new THREE.Shape();
    forme.absarc(0, 0, RAYON, 0, Math.PI * 2, false);
    for (const t of trous) {
      const a = (t.rotation[1] * Math.PI) / 180;
      const hx = t.dims.largeur / 2;
      const hz = t.dims.longueur / 2;
      const coins = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => {
        // Rotation autour de Y, puis passage au repère du plan (x, -z) car la forme est couchée.
        const wx = t.position[0] + x * Math.cos(a) + z * Math.sin(a);
        const wz = t.position[2] - x * Math.sin(a) + z * Math.cos(a);
        return new THREE.Vector2(wx, -wz);
      });
      forme.holes.push(new THREE.Path(coins.reverse()));
    }
    const g = new THREE.ShapeGeometry(forme, 64).rotateX(-Math.PI / 2);
    this.objet.geometry.dispose();
    this.objet.geometry = g;
  }
}
