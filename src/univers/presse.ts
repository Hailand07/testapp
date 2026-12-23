import * as THREE from 'three';
import { CIEUX, type Presse } from '../style/feuille';
import { FEU } from './lueur';
import { legere } from './profondeur';
import { FACETTE } from './verdure';

/**
 * Le papier du Marcheur et de ce qu'il porte, éclairé par le Soleil du monde : la même lumière, le même air et les mêmes plis que les arbres.
 * Son corps, lui, est le Ciel inversé : la nuit au milieu du jour, le jour au milieu de la nuit.
 */
const SOMMET = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 bar; attribute vec3 peint; attribute float genre;
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; varying float vY; flat varying vec3 fC; flat varying float fG;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vP = p.xyz; vBar = bar; fC = peint; fG = genre; vY = position.y;
    vH = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }`;
const changer = (s: string, a: string, b: string): string => {
  if (!s.includes(a)) throw new Error('presse : le texte à changer a disparu');
  return s.replace(a, b);
};
const PIXEL = changer(changer(changer(changer(FACETTE, 'vec3 vu = fC * (', 'vec3 vu = clarte * fC * ('), 'uniform float axiome;', `uniform float axiome; uniform float nuit; uniform float eveil; uniform float pres; uniform float clarte;
  varying float vY; flat varying float fG;
  ${CIEUX}`), 'vec3 n = normalize(', 'if (length(vP) < pres) discard;\n    vec3 n = normalize('), 'gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);', /* glsl */ `
    if (fG > 0.5 && fG < 1.5) {
      vec3 vers = normalize(transpose(mat3(viewMatrix)) * vP);
      vec3 dedans = mix(cielNuit(vers) * 1.1 + 0.8 * etoiles(vers, 75.0), mix(vec3(0.62, 0.74, 0.80), vec3(0.10, 0.27, 0.50), smoothstep(0.0, 2.1, vY)), nuit);
      dedans = mix(mix(vec3(0.03, 0.036, 0.075), vec3(0.42, 0.52, 0.60), nuit), dedans, eveil);
      vu = mix(dedans * (0.9 + 0.22 * l), mix(vec3(0.50, 0.55, 0.72), vec3(0.75, 0.85, 0.92), nuit), pli * mix(0.09, 0.2, nuit));
      traits = mix(vec3(0.013, 0.0136, 0.0148) + 0.012 * l, vec3(0.78), pli * 0.5) + (cielNuit(vers) - 0.03) * eveil * 0.9;
    }
    if (fG > 1.5) {
      // Que des traits : on voit à travers, et ils pâlissent quand il dort.
      if (pli < 0.12) discard;
      gl_FragColor = vec4(mix(vec3(0.10, 0.09, 0.09), vec3(0.85, 0.88, 0.94), max(nuit, axiome)), pli * mix(0.45, 1.0, eveil));
    } else gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);`);
/** L'ombre : le même corps, couché par la lumière sur la pente où il se tient. */
const SOMMET_OMBRE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 versSoleil; uniform vec2 pente; uniform float bas; uniform float zero; uniform float echelle;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    vec3 o = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float t = max(0.0, (p.y - (zero + echelle * bas) - dot(pente, p.xz - o.xz)) / (versSoleil.y - dot(pente, versSoleil.xz)));
    p.xyz += vec3(0.0, 0.02 * echelle, 0.0) - versSoleil * t;
    gl_Position = projectionMatrix * viewMatrix * p;
    #include <logdepthbuf_vertex>
  }`;
const PIXEL_OMBRE = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float force;
  void main() {
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(0.0, 0.0, 0.0, force);
  }`;

/** La terre ouverte : éclairée par la part de ciel que voit chaque facette (`clair`). Au fond d'une galerie, il ne reste que la lueur d'un feu. */
const SOMMET_TERRE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 bar; attribute vec3 peint; attribute float clair;
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; flat varying vec3 fC; flat varying float fJ;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vP = p.xyz; vBar = bar; fC = peint; fJ = clair; vH = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }`;
const PIXEL_TERRE = changer(changer(changer(FACETTE, 'flat varying vec3 fC;', 'flat varying vec3 fC; flat varying float fJ;'), ' + 0.22 * max(dot(-n, soleil), 0.0)', ''),
  'vec3 vu = fC * (', 'vec3 vu = (0.012 + fJ * mix(1.0, fJ, step(0.001, l))) * fC * (');

const COMMUNS = ['soleil', 'force', 'horizon', 'air', 'visibilite', 'finesse', 'axiome'] as const;
export class PresseDuMonde implements Presse {
  private readonly u: Record<string, THREE.IUniform> = {
    ...Object.fromEntries(COMMUNS.map((n) => [n, { value: null }])), teinteSoleil: { value: null }, nuit: { value: 0 }, pres: { value: 0 }, ...FEU,
  };
  private readonly o = { versSoleil: { value: new THREE.Vector3(0, 1, 0) }, pente: { value: new THREE.Vector2() }, zero: { value: 0 }, echelle: { value: 1 }, noir: { value: 0.3 } };
  private readonly ombres: THREE.ShaderMaterial[] = [];
  /** Part du ciel au-dessus de lui : sous terre, son corps s'assombrit avec les parois. */
  readonly clarte = { value: 1 };
  terre(): THREE.ShaderMaterial { return legere(SOMMET_TERRE, PIXEL_TERRE, { ...this.u }); }
  matiere = (_sol: number, eveil: { value: number } = { value: 1 }, transparent = false): THREE.ShaderMaterial => {
    const m = legere(SOMMET, PIXEL, { ...this.u, eveil, clarte: this.clarte });
    m.transparent = transparent;
    return m;
  };
  ombre = (bas: { value: number } = { value: 0 }): THREE.ShaderMaterial => {
    const m = new THREE.ShaderMaterial({
      vertexShader: SOMMET_OMBRE, fragmentShader: PIXEL_OMBRE, uniforms: { ...this.o, force: this.o.noir, bas }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp,
    });
    this.ombres.push(m);
    return m;
  };
  /** `soleil` : vers le Soleil, dans l'image ; `pente` : montée du sol vers l'est et vers le sud ; `zero` : hauteur de l'altitude nulle dans l'image. */
  eclairer(lumiere: Record<string, THREE.IUniform>, o: { soleil: readonly number[]; pente: [number, number]; zero: number; echelle: number; axiome: number; pres: number }): void {
    for (const n of COMMUNS) this.u[n].value = lumiere[n].value;
    this.u.teinteSoleil.value = lumiere.teinte.value;
    const [x, y, z] = o.soleil, t = Math.min(1, Math.max(0, (y + 0.1) / 0.22));
    this.u.nuit.value = 1 - t * t * (3 - 2 * t);
    this.u.pres.value = o.pres;
    this.o.versSoleil.value.set(x, y, z); this.o.pente.value.set(...o.pente); this.o.zero.value = o.zero; this.o.echelle.value = o.echelle;
    const libre = Math.min(y, y - x * o.pente[0] - z * o.pente[1]);
    this.o.noir.value = 0.34 * (1 - o.axiome) * Math.min(1, Math.max(0, (libre - 0.08) * 6));
    for (const m of this.ombres) m.visible = this.o.noir.value > 0.005;
  }
}
