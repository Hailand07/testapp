import * as THREE from 'three';

/**
 * La profondeur dite par les sommets, plus par chaque pixel : la carte graphique écarte alors un pixel caché avant de le calculer.
 * L'écart avec la méthode exacte vaut (taille de la facette / distance)² / 8 : à réserver aux facettes petites devant leur distance.
 */
const PROFONDEUR = 'gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w)) * logDepthBufFC - 1.0) * gl_Position.w;';
const changer = (s: string, a: string, b: string): string => {
  if (!s.includes(a)) throw new Error(`profondeur : ${a} manque`);
  return s.replace(a, b);
};
export const legere = (sommet: string, pixel: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader: changer(changer(sommet, '#include <logdepthbuf_pars_vertex>', 'uniform float logDepthBufFC;'), '#include <logdepthbuf_vertex>', PROFONDEUR),
  fragmentShader: changer(changer(pixel, '#include <logdepthbuf_pars_fragment>', ''), '#include <logdepthbuf_fragment>', ''),
  uniforms, side: THREE.DoubleSide,
});
