import * as THREE from 'three';

/**
 * La lumière du feu, partagée par le sol, les plantes, les bêtes et les corps : une seule source à la fois, la plus forte près du regard.
 * `foyer` : sa place dans l'image, et sa force ; `lueur` : la distance où elle ne grandit plus.
 */
export const FEU = { foyer: { value: new THREE.Vector4(0, 0, 0, 0) }, lueur: { value: 1 } };
export const LUEUR = /* glsl */ `
  uniform vec4 foyer; uniform float lueur;
  /** Ce que le feu ajoute à une couleur ; il éclaire surtout ce qui lui fait face. */
  vec3 eclaire(vec3 couleur, vec3 p, vec3 n) {
    if (foyer.w <= 0.0) return vec3(0.0);
    vec3 v = (viewMatrix * vec4(foyer.xyz, 1.0)).xyz - p;
    float d2 = dot(v, v);
    return couleur * vec3(1.0, 0.40, 0.11) * foyer.w / (d2 + lueur * lueur) * (0.22 + 0.78 * max(0.0, dot(n, v / sqrt(d2 + 1e-9))));
  }`;
