import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

/**
 * Style « Fil de fer » de la Flotte Hailand (packages/ui/src/designs3d.ts du dépôt HailandX_Scorpion) :
 * volumes voilés (opacité 0,55), arêtes grises fines (≈ 0,9 px, opacité 0,75).
 * Ici les volumes sont éclairés (soleil ou lune) : leur teinte de base est un peu plus claire que le #262626
 * de la carte, pour garder le même contraste avec le sol une fois la lumière appliquée.
 * Les arêtes cachées restent visibles, très atténuées : on voit à travers.
 */

export const FIL_DE_FER = {
  volume: 0x4a4a4a,
  opaciteVolume: 0.55,
  epaisseur: 0.9,
  opaciteTrait: 0.75,
  opaciteCachee: 0.16,
} as const;

const traits: { visibles: LineMaterial; cachees: LineMaterial }[] = [];
const resolution = new THREE.Vector2(1, 1);
const couleurTrait = new THREE.Color(0x7d7d7d);

export function objetVectoriel(geo: THREE.BufferGeometry, nom = 'forme', angleAretes = 20): THREE.Group {
  const groupe = new THREE.Group();
  groupe.name = nom;
  const aretes = new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(geo, angleAretes));

  // 1. Le volume écrit la profondeur (pour savoir ce qui est caché) et projette l'ombre, sans dessiner de couleur.
  const masque = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false }));
  masque.castShadow = true;
  masque.renderOrder = 1;

  // 2. Le voile : le volume éclairé, semi-transparent.
  const voile = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: FIL_DE_FER.volume,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: FIL_DE_FER.opaciteVolume,
      depthWrite: false,
    }),
  );
  voile.receiveShadow = true;
  voile.renderOrder = 2;

  // 3. Arêtes visibles, 4. arêtes cachées (seulement derrière une face).
  const visibles = new LineMaterial({
    worldUnits: false,
    linewidth: FIL_DE_FER.epaisseur,
    transparent: true,
    opacity: FIL_DE_FER.opaciteTrait,
  });
  const cachees = new LineMaterial({
    worldUnits: false,
    linewidth: FIL_DE_FER.epaisseur,
    transparent: true,
    opacity: FIL_DE_FER.opaciteCachee,
    depthWrite: false,
    depthFunc: THREE.GreaterDepth,
  });
  for (const m of [visibles, cachees]) {
    m.color.copy(couleurTrait);
    m.resolution.copy(resolution);
  }
  const a = new LineSegments2(aretes, visibles);
  a.renderOrder = 3;
  const b = new LineSegments2(aretes, cachees);
  b.renderOrder = 4;

  groupe.add(masque, voile, a, b);
  traits.push({ visibles, cachees });
  return groupe;
}

/** Couleur des traits, qui suit l'heure (plus clairs la nuit, plus sombres le jour). */
export function couleurDesTraits(c: THREE.Color): void {
  couleurTrait.copy(c);
  for (const t of traits) {
    t.visibles.color.copy(c);
    t.cachees.color.copy(c);
  }
}

/** Les traits épais ont besoin de la taille de l'écran (en pixels CSS : l'épaisseur est donnée en px). */
export function majResolution(largeur: number, hauteur: number): void {
  resolution.set(largeur, hauteur);
  for (const t of traits) {
    t.visibles.resolution.copy(resolution);
    t.cachees.resolution.copy(resolution);
  }
}

/** Pyramide à base carrée posée sur le sol (y = 0). */
export function geometriePyramide(cote: number, hauteur: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(cote / Math.SQRT2, hauteur, 4, 1);
  geo.rotateY(Math.PI / 4); // côtés de la base alignés sur les axes
  geo.translate(0, hauteur / 2, 0);
  return geo;
}
