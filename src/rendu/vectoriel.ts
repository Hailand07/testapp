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

/**
 * Tous les traits du monde (formes, poignées, Marcheur) ont la même épaisseur, la même opacité et la même teinte,
 * qui suit l'heure : aucune surbrillance, aucune couleur (choix du fondateur, façon Alan Becker).
 */
const traits = new Map<THREE.Object3D, LineMaterial[]>();
const resolution = new THREE.Vector2(1, 1);
const couleurTrait = new THREE.Color(0x7d7d7d);

export interface OptionsVectoriel {
  nom?: string;
  /** Angle minimal entre faces pour tracer une arête (degrés). */
  angle?: number;
  /** Arêtes fournies directement (paires de points). */
  aretes?: Float32Array;
  deuxFaces?: boolean;
  /** Le volume projette une ombre. */
  ombre?: boolean;
}

export function objetVectoriel(geo: THREE.BufferGeometry, o: OptionsVectoriel = {}): THREE.Group {
  const groupe = new THREE.Group();
  groupe.name = o.nom ?? 'forme';
  const aretes = new LineSegmentsGeometry();
  if (o.aretes) aretes.setPositions(o.aretes);
  else aretes.fromEdgesGeometry(new THREE.EdgesGeometry(geo, o.angle ?? 20));
  const cote = o.deuxFaces ? THREE.DoubleSide : THREE.FrontSide;

  // 1. Le volume écrit la profondeur (pour savoir ce qui est caché) et projette l'ombre, sans dessiner de couleur.
  const masque = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, side: cote }));
  masque.castShadow = o.ombre ?? true;
  masque.renderOrder = 1;
  masque.userData.selectionnable = true;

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
      side: cote,
    }),
  );
  voile.receiveShadow = true;
  voile.renderOrder = 2;

  // 3. Arêtes visibles, 4. arêtes cachées (seulement derrière une face).
  const { visibles, cachees } = materiauxTraits();
  const a = new LineSegments2(aretes, visibles);
  a.renderOrder = 3;
  const b = new LineSegments2(aretes, cachees);
  b.renderOrder = 4;

  groupe.add(masque, voile, a, b);
  traits.set(groupe, [visibles, cachees]);
  return groupe;
}

/** Met une forme en avant (sélection) : arêtes blanches, plus épaisses. */
/** Matériaux de traits visibles et cachés au style commun (pour le Marcheur, les poignées…). */
export function materiauxTraits(): { visibles: LineMaterial; cachees: LineMaterial } {
  const visibles = new LineMaterial({ worldUnits: false, linewidth: FIL_DE_FER.epaisseur, transparent: true, opacity: FIL_DE_FER.opaciteTrait });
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
  return { visibles, cachees };
}

/** Inscrit des matériaux de traits : ils suivront la teinte de l'heure et la taille de l'écran. */
export function enregistrerTraits(cle: THREE.Object3D, materiaux: LineMaterial[]): void {
  for (const m of materiaux) {
    m.color.copy(couleurTrait);
    m.resolution.copy(resolution);
  }
  traits.set(cle, materiaux);
}

/** Libère la mémoire graphique d'une forme retirée de la scène. */
export function liberer(groupe: THREE.Object3D): void {
  traits.delete(groupe);
  const geos = new Set<{ dispose(): void }>();
  groupe.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
  geos.forEach((g) => g.dispose());
}

/** Couleur des traits, qui suit l'heure (plus clairs la nuit, plus sombres le jour). */
export function couleurDesTraits(c: THREE.Color): void {
  if (c.equals(couleurTrait)) return;
  couleurTrait.copy(c);
  for (const liste of traits.values()) for (const m of liste) m.color.copy(c);
}

/** Les traits épais ont besoin de la taille de l'écran (en pixels CSS : l'épaisseur est donnée en px). */
export function majResolution(largeur: number, hauteur: number): void {
  resolution.set(largeur, hauteur);
  for (const liste of traits.values()) for (const m of liste) m.resolution.copy(resolution);
}
