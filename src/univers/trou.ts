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
/** Ce que les bâtiments couvrent : là, plus d'herbe. Pour chacun, son centre et la moitié de ses côtés, puis son cap. */
export const BATIS = 6;
export const BATI = { bati: { value: Array.from({ length: BATIS }, () => new THREE.Vector4(0, 0, 0, 0)) }, batiO: { value: new THREE.Vector3() } , batiC: { value: Array.from({ length: BATIS }, () => new THREE.Vector2(1, 0)) } };
export const BATI_GLSL = /* glsl */ `
  uniform vec4 bati[${BATIS}]; uniform vec2 batiC[${BATIS}]; uniform vec3 batiO;
  bool couvert(vec3 p) {
    if (bati[0].z <= 0.0) return false;
    vec3 w = p - (viewMatrix * vec4(batiO, 1.0)).xyz;
    vec2 q = vec2(dot(w, (viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), dot(w, (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz));
    for (int i = 0; i < ${BATIS}; i++) { vec2 d = q - bati[i].xy, c = batiC[i]; if (abs(d.x * c.x - d.y * c.y) < bati[i].z && abs(d.x * c.y + d.y * c.x) < bati[i].w) return true; }
    return false;
  }`;
