import * as THREE from 'three';
import { BAR } from '../style/feuille';
import { FEU } from './lueur';
import { legere } from './profondeur';

/**
 * Le feu en papier plié : des langues à facettes, des papiers de fumée qui montent, des étincelles, et le noir qui reste au sol.
 * Aucune loi ici : `feu.ts` donne les hauteurs, les places et les puissances. Une seule feuille par genre, répétée : peu de travail pour la carte graphique.
 */
const SOMMET = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 bar; attribute vec2 pli; attribute vec4 ou; attribute vec4 forme;
  uniform float temps; uniform vec2 vent; uniform float jour;
  varying vec3 vBar; flat varying vec3 fC; flat varying float fG;
  void main() {
    vBar = bar; fG = forme.w;
    float c = cos(ou.w), s = sin(ou.w), g = forme.w;
    vec3 q = position;
    vec3 p = ou.xyz;
    if (g < 0.5) {
      // Une langue : elle s'étire, se tord et se couche dans le vent ; sa pointe bouge plus que son pied.
      float ph = forme.z * 6.2832, y = q.y, H = forme.x * (0.84 + 0.2 * sin(temps * 7.3 + ph * 3.0) + 0.1 * sin(temps * 12.9 + ph * 7.0));
      q.xz *= forme.y * (1.0 + 0.12 * sin(temps * 9.0 + ph + y * 5.0));
      q = vec3(q.x * c - q.z * s, y * H, q.x * s + q.z * c);
      q.xz += H * y * (vec2(sin(temps * 5.1 + ph + y * 3.4), cos(temps * 4.3 + ph * 2.0 + y * 3.0)) * 0.13 + vent * y * 0.16);
      vec3 vive = mix(vec3(1.0, 0.70, 0.20), vec3(1.0, 0.33, 0.045), smoothstep(0.08, 0.42, pli.x));
      vive = mix(vive, vec3(0.62, 0.08, 0.015), smoothstep(0.5, 0.95, pli.x));
      fC = vive * (0.82 + 0.36 * fract(pli.y * 7.7 + forme.z * 3.1 + floor(temps * 6.0 + ph) * 0.31));
    } else if (g < 1.5) {
      // Un papier de fumée : il monte, grandit, puis se replie sur lui-même.
      float vie = fract(temps * 0.21 + forme.z), H = forme.x;
      float t = forme.y * (0.35 + 1.1 * vie) * smoothstep(0.0, 0.12, vie) * (1.0 - smoothstep(0.62, 1.0, vie));
      float a = temps * 0.8 + forme.z * 40.0;
      // Chiffonné, plat, jamais deux fois le même.
      q *= vec3(1.0 + 0.5 * fract(forme.z * 17.0), 0.22 + 0.25 * fract(forme.z * 29.0), 0.7 + 0.4 * fract(forme.z * 41.0)) * t;
      q = vec3(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a), q.z); q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
      p += vec3(sin(forme.z * 51.0 + vie * 4.0) * 0.16, vie, cos(forme.z * 37.0 + vie * 3.1) * 0.16) * vec3(1.0 + vie, H, 1.0 + vie);
      p.xz += vent * vie * H * 0.32;
      fC = mix(vec3(0.02, 0.021, 0.026), vec3(0.34, 0.33, 0.32), jour) * (0.75 + 0.5 * fract(pli.y * 5.3 + forme.z));
    } else if (g < 2.5) {
      // Le sol noirci, couché sur la pente.
      q = vec3(q.x * c - q.z * s, 0.0, q.x * s + q.z * c) * forme.y; q.y = 0.015 + forme.x * q.x + forme.z * q.z;
      fC = mix(vec3(0.004), vec3(0.020, 0.018, 0.017), jour) * (0.7 + 0.6 * pli.y);
    } else if (g < 3.5) {
      // Une étincelle.
      float vie = fract(temps * 0.62 + forme.z), H = forme.x * 2.1;
      q *= forme.y * (1.0 - vie);
      p += vec3(sin(forme.z * 90.0 + vie * 9.0) * 0.22 * (0.3 + vie), vie * H, cos(forme.z * 70.0 + vie * 7.0) * 0.22 * (0.3 + vie));
      p.xz += vent * vie * H * 0.25;
      fC = mix(vec3(1.0, 0.62, 0.16), vec3(0.8, 0.12, 0.02), vie);
    } else if (g > 4.5) {
      // Un éclat d'explosion : blanc, puis jaune, puis rouge ; refroidi, c'est un papier de fumée.
      q *= vec3(1.0, 0.5 + 0.45 * fract(forme.z * 29.0), 0.75 + 0.4 * fract(forme.z * 41.0)) * forme.y;
      q = vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z); q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
      vec3 noir = mix(vec3(0.012, 0.012, 0.014), vec3(0.19, 0.175, 0.165), jour) * (0.7 + 0.6 * fract(pli.y * 5.3 + forme.z));
      vec3 feu = mix(vec3(0.75, 0.07, 0.012), vec3(1.0, 0.42, 0.06), smoothstep(0.1, 0.5, forme.x)); feu = mix(feu, vec3(1.0, 0.9, 0.62), smoothstep(0.55, 0.95, forme.x));
      fC = mix(noir, feu * (0.8 + 0.4 * fract(pli.y * 7.7 + forme.z)), smoothstep(0.0, 0.12, forme.x));
    } else {
      // La braise : elle rougit par vagues.
      q = vec3(q.x * c - q.z * s, 0.0, q.x * s + q.z * c) * forme.y; q.y = 0.05 * (0.5 - pli.y);
      fC = mix(vec3(0.03, 0.02, 0.018), vec3(1.0, 0.24, 0.03), clamp(forme.x * (0.62 + 0.38 * sin(temps * 1.9 + pli.y * 19.0 + forme.z * 6.0)), 0.0, 1.0));
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q, 1.0);
    #include <logdepthbuf_vertex>
  }`;
const PIXEL = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vBar; flat varying vec3 fC; flat varying float fG;
  uniform float axiome; uniform float finesse;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 w = fwidth(vBar), e = vBar / max(w, 1e-6);
    float pli = 1.0 - smoothstep(finesse * 0.6, finesse * 0.6 + 0.9, min(e.x, min(e.y, e.z)));
    vec3 vu = mix(fC, fC * 0.6, 0.35 * pli);
    // En Axiome : le papier s'efface, il reste ses plis.
    vec3 traits = vec3(0.016, 0.017, 0.021) + 0.62 * pli * (fG > 0.5 && fG < 1.5 ? 0.3 : 0.8);
    gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);
    #include <colorspace_fragment>
  }`;

type T3 = [number, number, number];
/** Des triangles : leur pliure, la hauteur de leur milieu et un tirage. */
function feuille(tris: T3[][]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), n = tris.length * 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.setAttribute('bar', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => BAR[i % 9]), 3));
  g.setAttribute('pli', new THREE.Float32BufferAttribute(tris.flatMap((t, i) => { const y = (t[0][1] + t[1][1] + t[2][1]) / 3, a = Math.sin(i * 12.9 + 4) * 43758.5, r = a - Math.floor(a); return [y, r, y, r, y, r]; }), 2));
  return g;
}
function langue(): T3[][] {
  const N = 4, rang = (y: number, r: number, t: number): T3[] => Array.from({ length: N }, (_, k) => { const a = (k / N) * 2 * Math.PI + t; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const R = [rang(0, 0.55, 0), rang(0.24, 1, 0.5), rang(0.58, 0.62, 1.1)], T: T3[][] = [];
  for (let i = 0; i < 2; i++) for (let k = 0; k < N; k++) { const [a, b, c, d] = [R[i][k], R[i][(k + 1) % N], R[i + 1][k], R[i + 1][(k + 1) % N]]; T.push([a, c, b], [b, c, d]); }
  for (let k = 0; k < N; k++) T.push([R[2][k], [0.08, 1, 0.05], R[2][(k + 1) % N]]);
  return T;
}
function rond(n: number): T3[][] {
  const P = Array.from({ length: n }, (_, k): T3 => { const a = (k / n) * 2 * Math.PI, r = 0.8 + 0.35 * Math.abs(Math.sin(k * 5.3 + 1)); return [Math.cos(a) * r, 0, Math.sin(a) * r]; });
  return P.map((p, k) => [[0, 0, 0], P[(k + 1) % n], p]);
}
function papier(): T3[][] {
  const a = new THREE.OctahedronGeometry(1, 0).attributes.position;
  return Array.from({ length: a.count / 3 }, (_, i) => [0, 1, 2].map((k): T3 => [a.getX(i * 3 + k), a.getY(i * 3 + k), a.getZ(i * 3 + k)]));
}
class Lot {
  readonly objet: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private n = 0;
  private readonly ou: THREE.InstancedBufferAttribute; private readonly forme: THREE.InstancedBufferAttribute;
  constructor(tris: T3[][], m: THREE.ShaderMaterial, private max: number, ordre: number, private ici: THREE.Vector3) {
    const g = feuille(tris);
    this.ou = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.forme = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ou', this.ou); g.setAttribute('forme', this.forme);
    this.objet = new THREE.Mesh(g, m); this.objet.frustumCulled = false; this.objet.renderOrder = ordre;
  }
  vider(): void { this.n = 0; }
  mettre(x: number, y: number, z: number, cap: number, a: number, b: number, c: number, genre: number): void {
    if (this.n >= this.max) return;
    const { x: X, y: Y, z: Z } = this.ici; this.ou.setXYZW(this.n, x - X, y - Y, z - Z, cap); this.forme.setXYZW(this.n, a, b, c, genre); this.n++;
  }
  finir(): void {
    this.objet.visible = this.n > 0; this.objet.geometry.instanceCount = this.n;
    for (const a of [this.ou, this.forme]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
}
/** Combien de langues, de papiers et de taches au plus. */
export const PLUS = { langues: 700, papiers: 260, taches: 700 } as const;
export class Flammes {
  readonly langues: Lot; readonly papiers: Lot; readonly taches: Lot;
  private readonly u = { temps: { value: 0 }, vent: { value: new THREE.Vector2() }, jour: { value: 1 }, axiome: { value: 0 }, finesse: { value: 1 } };
  private readonly traits: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly groupe = new THREE.Group();
  /** Le lieu se compte en millions de mètres : trop pour la carte graphique. Tout est donc mesuré depuis ici. */
  readonly ici = this.groupe.position;
  constructor(ou: THREE.Object3D) {
    const m = legere(SOMMET, PIXEL, this.u), { ici } = this;
    this.langues = new Lot(langue(), m, PLUS.langues, 1, ici); this.papiers = new Lot(papier(), m, PLUS.papiers, 1, ici); this.taches = new Lot(rond(7), m, PLUS.taches, 0, ici);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(56 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.traits = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })); this.traits.frustumCulled = false; this.traits.renderOrder = 3;
    this.groupe.add(this.langues.objet, this.papiers.objet, this.taches.objet, this.traits); ou.add(this.groupe);
  }
  /** En Axiome : l'air froid arrive au ras du sol, l'air chaud monte. Des traits courts qui avancent, rien de plus. */
  courants(f: { x: number; y: number; z: number; force: number } | null): void {
    const a = this.u.axiome.value, t = this.u.temps.value, p = this.traits.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.traits.visible = !!f && a > 0.02;
    if (!f || !this.traits.visible) return;
    this.traits.material.opacity = 0.55 * a; f = { ...f, x: f.x - this.ici.x, y: f.y - this.ici.y, z: f.z - this.ici.z };
    for (let i = 0; i < 56; i++) {
      const s = Math.sin(i * 37.7) * 43758.5, h = s - Math.floor(s), vie = (t * (i < 28 ? 0.45 : 0.6) + h) % 1, an = i * 2.399, l = Math.sin(Math.PI * vie);
      if (i < 28) { const r = 1.5 - 1.25 * vie, q = r + 0.22 * l; p.setXYZ(i * 2, f.x + Math.cos(an) * q, f.y + 0.05 + 0.03 * (i % 4), f.z + Math.sin(an) * q); p.setXYZ(i * 2 + 1, f.x + Math.cos(an) * r, f.y + 0.05 + 0.03 * (i % 4), f.z + Math.sin(an) * r); }
      else { const H = 1.2 + 1.6 * f.force, r = 0.08 + 0.3 * vie, y = f.y + 0.3 + H * vie, b = an + vie * 1.6; p.setXYZ(i * 2, f.x + Math.cos(b) * r, y, f.z + Math.sin(b) * r); p.setXYZ(i * 2 + 1, f.x + Math.cos(b + 0.1) * (r + 0.02), y + 0.26 * l, f.z + Math.sin(b + 0.1) * (r + 0.02)); }
    }
    p.needsUpdate = true;
  }
  montrer(dt: number, vent: readonly [number, number], jour: number, lumiere: { axiome: number; finesse: number }): void {
    this.u.temps.value = (this.u.temps.value + dt) % 3600; this.u.vent.value.set(...vent); this.u.jour.value = jour; this.u.axiome.value = lumiere.axiome; this.u.finesse.value = lumiere.finesse;
  }
}
export { FEU };
