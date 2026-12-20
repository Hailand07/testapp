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

/** Forme choisie : traits blancs purs, plus épais (comme le reste du monde, sans couleur). */
export const ACCENT = 0xffffff;

interface Traits {
  visibles: LineMaterial;
  cachees: LineMaterial;
  surligne: boolean;
}

const traits = new Map<THREE.Object3D, Traits>();
const resolution = new THREE.Vector2(1, 1);
const couleurTrait = new THREE.Color(0x7d7d7d);
const accent = new THREE.Color(ACCENT);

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
  const a = new LineSegments2(aretes, visibles);
  a.renderOrder = 3;
  const b = new LineSegments2(aretes, cachees);
  b.renderOrder = 4;

  groupe.add(masque, voile, a, b);
  traits.set(groupe, { visibles, cachees, surligne: false });
  return groupe;
}

/** Met une forme en avant (sélection) : arêtes blanches, plus épaisses. */
export function surligner(groupe: THREE.Object3D, actif: boolean): void {
  const t = traits.get(groupe);
  if (!t) return;
  t.surligne = actif;
  t.visibles.color.copy(actif ? accent : couleurTrait);
  t.cachees.color.copy(actif ? accent : couleurTrait);
  t.visibles.linewidth = actif ? 1.8 : FIL_DE_FER.epaisseur;
  t.visibles.opacity = actif ? 1 : FIL_DE_FER.opaciteTrait;
  t.cachees.opacity = actif ? 0.45 : FIL_DE_FER.opaciteCachee;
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
  for (const t of traits.values()) {
    if (t.surligne) continue;
    t.visibles.color.copy(c);
    t.cachees.color.copy(c);
  }
}

/** Les traits épais ont besoin de la taille de l'écran (en pixels CSS : l'épaisseur est donnée en px). */
export function majResolution(largeur: number, hauteur: number): void {
  resolution.set(largeur, hauteur);
  for (const t of traits.values()) {
    t.visibles.resolution.copy(resolution);
    t.cachees.resolution.copy(resolution);
  }
}
