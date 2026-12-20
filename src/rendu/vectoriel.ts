import * as THREE from 'three';

/**
 * Style vectoriel d'AXIOME : un objet = ses arêtes lumineuses.
 * - arêtes visibles : trait plein ;
 * - arêtes cachées : pointillés atténués (on « voit à travers ») ;
 * - faces : un voile presque invisible qui donne le volume.
 */
export interface StyleVectoriel {
  couleur: number;
  opaciteCachee: number;
  opaciteVoile: number;
}

export const STYLE_DEFAUT: StyleVectoriel = {
  couleur: 0xe8f4ff,
  opaciteCachee: 0.28,
  opaciteVoile: 0.035,
};

export function objetVectoriel(geo: THREE.BufferGeometry, style: StyleVectoriel = STYLE_DEFAUT): THREE.Group {
  const groupe = new THREE.Group();
  const aretes = new THREE.EdgesGeometry(geo, 15);

  // 1. Le volume remplit le tampon de profondeur sans rien dessiner : il sert à savoir ce qui est caché.
  const masque = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false }));
  masque.renderOrder = 0;

  // 2. Le voile : une très légère teinte des faces.
  const voile = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: style.couleur,
      transparent: true,
      opacity: style.opaciteVoile,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  voile.renderOrder = 1;

  // 3. Arêtes visibles.
  const visibles = new THREE.LineSegments(aretes, new THREE.LineBasicMaterial({ color: style.couleur }));
  visibles.renderOrder = 2;

  // 4. Arêtes cachées, en pointillés, dessinées seulement là où quelque chose est devant.
  const cachees = new THREE.LineSegments(
    aretes,
    new THREE.LineDashedMaterial({
      color: style.couleur,
      dashSize: 0.12,
      gapSize: 0.1,
      transparent: true,
      opacity: style.opaciteCachee,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    }),
  );
  cachees.computeLineDistances();
  cachees.renderOrder = 3;

  groupe.add(masque, voile, visibles, cachees);
  return groupe;
}

/** Pyramide à base carrée posée sur le sol (y = 0). */
export function geometriePyramide(cote: number, hauteur: number): THREE.BufferGeometry {
  const r = cote / Math.SQRT2; // rayon du cercle circonscrit à la base
  const geo = new THREE.ConeGeometry(r, hauteur, 4, 1);
  geo.rotateY(Math.PI / 4); // côtés de la base alignés sur les axes
  geo.translate(0, hauteur / 2, 0);
  return geo;
}
