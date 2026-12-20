import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { PALETTES, STYLE_DEFAUT, type Style, type TypeForme } from './style';

/**
 * Rendu vectoriel : un objet = ses arêtes lumineuses.
 * - arêtes visibles : trait plein ;
 * - arêtes cachées : pointillés atténués, dessinés seulement derrière une face (on « voit à travers ») ;
 * - faces : un voile presque invisible qui donne le volume.
 * Tous les objets sont enregistrés pour que le style change en direct.
 */

interface Materiaux {
  type: TypeForme;
  visibles: LineMaterial;
  cachees: LineMaterial;
  voile: THREE.MeshBasicMaterial;
}

const registre: Materiaux[] = [];
let styleCourant: Style = { ...STYLE_DEFAUT };
const resolution = new THREE.Vector2(1, 1);

export function objetVectoriel(geo: THREE.BufferGeometry, type: TypeForme = 'autre'): THREE.Group {
  const groupe = new THREE.Group();
  groupe.name = type;
  const aretes = new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(geo, 15));

  // 1. Le volume remplit le tampon de profondeur sans rien dessiner : il sert à savoir ce qui est caché.
  const masque = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false }));
  masque.renderOrder = 1;

  // 2. Le voile des faces.
  const voile = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const maille = new THREE.Mesh(geo, voile);
  maille.renderOrder = 2;

  // 3. Arêtes visibles.
  const visibles = new LineMaterial({ worldUnits: false });
  const traitsVisibles = new LineSegments2(aretes, visibles);
  traitsVisibles.renderOrder = 3;

  // 4. Arêtes cachées, en pointillés.
  const cachees = new LineMaterial({
    worldUnits: false,
    dashed: true,
    dashSize: 0.12,
    gapSize: 0.1,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.GreaterDepth,
  });
  const traitsCaches = new LineSegments2(aretes, cachees);
  traitsCaches.computeLineDistances();
  traitsCaches.renderOrder = 4;

  groupe.add(masque, maille, traitsVisibles, traitsCaches);
  const m: Materiaux = { type, visibles, cachees, voile };
  registre.push(m);
  styler(m);
  return groupe;
}

function styler(m: Materiaux): void {
  const s = styleCourant;
  const couleur = PALETTES[s.palette].couleur(m.type);
  for (const l of [m.visibles, m.cachees]) {
    l.color.setHex(couleur);
    l.linewidth = s.epaisseur;
    l.resolution.copy(resolution);
  }
  m.cachees.opacity = s.cachees;
  m.cachees.visible = s.cachees > 0;
  m.cachees.linewidth = Math.max(0.5, s.epaisseur * 0.8);
  m.voile.color.setHex(couleur);
  m.voile.opacity = s.voile;
  m.voile.visible = s.voile > 0;
}

export function appliquerStyle(style: Style): void {
  styleCourant = style;
  registre.forEach(styler);
}

/** Les traits épais ont besoin de connaître la taille de l'écran. */
export function majResolution(largeur: number, hauteur: number): void {
  resolution.set(largeur, hauteur);
  for (const m of registre) {
    m.visibles.resolution.copy(resolution);
    m.cachees.resolution.copy(resolution);
  }
}

/** Pyramide à base carrée posée sur le sol (y = 0). */
export function geometriePyramide(cote: number, hauteur: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(cote / Math.SQRT2, hauteur, 4, 1);
  geo.rotateY(Math.PI / 4); // côtés de la base alignés sur les axes
  geo.translate(0, hauteur / 2, 0);
  return geo;
}
