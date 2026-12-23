import * as THREE from 'three';

/** Lu par le sol et par l'herbe : où est le trou, dans l'image. */
export const TROU = { trou: { value: null as THREE.DataTexture | null }, trouO: { value: new THREE.Vector4(0, 0, 0, 0) } };
export const TROU_GLSL = /* glsl */ `
  uniform sampler2D trou; uniform vec4 trouO;
  /** 1 là où le sol a été ouvert. */
  float ouvert(vec3 p) {
    if (trouO.w <= 0.0) return 0.0;
    vec3 w = p - (viewMatrix * vec4(trouO.xyz, 1.0)).xyz;
    vec2 q = vec2(dot(w, (viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), dot(w, (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz)) * trouO.w;
    return q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ? 0.0 : step(0.5, texture2D(trou, q).r);
  }`;
