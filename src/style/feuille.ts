import * as THREE from 'three';
import { CIEL, METAL, normale, PEINTE, type Rendu } from './marcheurs';
import type { P3, Pliage } from './pliage';

/** Le papier plié à l'écran : une lumière, une encre, trois regards (jour, nuit, Axiome), et l'ombre de chacun sur le sol. */
const h = (i: number): number => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

// --- La lumière et la matière ---
export const U = {
  axiome: { value: 0 }, nuit: { value: 0 }, eveil: { value: 1 },
  /** À la première personne : on n'affiche pas ce qui touche l'œil (m). */
  pres: { value: 0 },
  soleil: { value: new THREE.Vector3(0.62, 0.62, 0.48).normalize() },
};
/** Le ciel dans une direction : de jour ou de nuit. Le Ciel inversé et la voûte lisent la même loi. */
export const CIEUX = /* glsl */ `
  float ha(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float etoiles(vec3 d, float n) {
    vec3 a = abs(d); vec2 uv; float f;
    if (a.x >= a.y && a.x >= a.z) { uv = d.yz / a.x; f = sign(d.x); } else if (a.y >= a.z) { uv = d.xz / a.y; f = 2.0 * sign(d.y); } else { uv = d.xy / a.z; f = 3.0 * sign(d.z); }
    vec2 c = floor(uv * n); vec3 k = vec3(c, f + n);
    vec2 p = 0.2 + 0.6 * vec2(ha(k), ha(k + 7.0));
    float r = length(fract(uv * n) - p) / max(fwidth(uv.x * n) + fwidth(uv.y * n), 1e-5);
    float g = ha(k + 3.0);
    // Trop serrées à l'écran, les étoiles s'effacent au lieu de se mêler.
    float place = 1.0 - smoothstep(0.05, 0.14, max(fwidth(uv.x), fwidth(uv.y)) * n);
    return place * step(0.55, g) * (0.3 + 0.7 * pow(ha(k + 5.0), 3.0)) * (1.0 - smoothstep(0.25, 0.75 + 0.6 * g, r));
  }
  vec3 cielNuit(vec3 d) {
    float voie = exp(-pow(dot(d, normalize(vec3(0.45, 0.62, -0.64))) * 3.2, 2.0));
    vec3 c = mix(vec3(0.014, 0.019, 0.045), vec3(0.004, 0.006, 0.020), clamp(d.y * 1.6 + 0.2, 0.0, 1.0)) + voie * vec3(0.018, 0.017, 0.032);
    return c + etoiles(d, 24.0) + 0.8 * etoiles(d, 55.0) + (0.25 + voie * 0.6) * etoiles(d, 120.0);
  }
  vec3 cielJour(vec3 d) { return mix(vec3(0.80, 0.80, 0.74), vec3(0.30, 0.52, 0.72), smoothstep(-0.05, 0.55, d.y)); }
`;
const SOMMET = /* glsl */ `
#ifdef LISSE
  attribute vec3 peint; attribute float genre; attribute float creux;
  varying vec3 vP; varying vec3 vN; varying vec3 fC; varying float fG; varying float vO;
#ifdef IMAGES
  varying vec2 vU;
#endif
  void main() {
#ifdef IMAGES
    vU = uv;
#endif
    vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(modelMatrix) * normal; fC = peint; fG = genre; vO = creux; gl_Position = projectionMatrix * viewMatrix * p; }
#else
  attribute vec3 bar; attribute vec3 peint; attribute float genre;
  varying vec3 vP; varying vec3 vD; varying vec3 vBar; flat varying vec3 fC; flat varying float fG;
  void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vD = p.xyz - cameraPosition; vBar = bar; fC = peint; fG = genre; gl_Position = projectionMatrix * viewMatrix * p; }
#endif
`;
const FRAGMENT = /* glsl */ `
  uniform float axiome; uniform float nuit; uniform float eveil; uniform vec3 soleil; uniform float sol; uniform float pres; uniform float alpha;
#ifdef LISSE
  varying vec3 vP; varying vec3 vN; varying vec3 fC; varying float fG; varying float vO;
#ifdef IMAGES
  varying vec2 vU; uniform sampler2D carte; uniform sampler2D relief;
#endif
#else
  varying vec3 vP; varying vec3 vD; varying vec3 vBar; flat varying vec3 fC; flat varying float fG;
#endif
  ${CIEUX}
  void main() {
    if (sol < 0.5 && distance(vP, cameraPosition) < pres) discard;
#ifdef LISSE
    vec3 vue = normalize(vP - cameraPosition), n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), teint = fC;
#ifdef IMAGES
    // Sa peau et ses habits sont des images ; le relief des plis et du visage vient d'une seconde image.
    vec4 im = texture2D(carte, vU);
    if (vU.x > 0.6667 && vU.y > 0.5 && im.a < 0.4) discard;
    teint *= im.rgb;
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vU), uy = dFdy(vU);
    vec3 r = texture2D(relief, vU).xyz * 2.0 - 1.0, a = cross(dy, n), b = cross(n, dx), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y;
    float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); n = normalize(T * (k * r.x) + B * (k * r.y) + n * max(r.z, 0.2));
#endif
    // En Axiome, un corps lisse n'a pas de plis : on trace son contour.
    float pli = axiome * smoothstep(0.72, 0.9, 1.0 - abs(dot(n, vue)));
#else
    // Mesurée depuis l'œil : en coordonnées du monde, les petites facettes vues de près tremblaient.
    vec3 teint = fC;
    vec3 n = normalize(cross(dFdx(vD), dFdy(vD)));
    vec3 vue = normalize(vP - cameraPosition);
    vec3 fw = max(fwidth(vBar), 1e-6);
    vec3 e = vBar / fw;
    float trait = 1.0 - smoothstep(0.35, 1.25, min(e.x, min(e.y, e.z)));
    // Un pli trop serré à l'écran s'efface.
    float place = 1.0 - smoothstep(0.10, 0.42, max(fw.x, max(fw.y, fw.z)));
    float pli = trait * place;
#endif
#ifdef LISSE
    // La lumière tourne un peu autour d'une chair, et n'entre pas dans les creux.
    float l = max(0.0, (dot(n, soleil) + 0.18) / 1.18) * mix(0.6, 1.0, vO), o = vO;
#else
    float l = max(0.0, dot(n, soleil)), o = 1.0;
#endif
    vec3 jour = teint * (l * vec3(1.12, 1.04, 0.92) + (0.42 + 0.2 * n.y) * o * vec3(0.86, 0.94, 1.06));
#ifdef LISSE
    if (fG > 0.05) jour += vec3(0.055, 0.052, 0.046) * o * (pow(max(0.0, dot(reflect(vue, n), soleil)), 9.0) + 0.5 * pow(1.0 - abs(dot(n, vue)), 3.0) * (0.6 + 0.4 * n.y));
#endif
    if (fG > 0.2 && fG < 0.5) {
      // Le métal renvoie ce qui l'entoure : le ciel en haut, la table en bas, et la lampe en nappe large.
      vec3 r = reflect(vue, n);
      jour = teint * (0.3 + 0.95 * smoothstep(-0.35, 0.95, r.y) + 0.25 * l) + mix(vec3(1.0), teint, 0.45) * 0.42 * smoothstep(0.55, 1.0, dot(r, soleil));
    }
    vec3 lune = teint * (l * vec3(0.30, 0.36, 0.50) + (0.15 + 0.07 * n.y) * o * vec3(0.7, 0.85, 1.25));
    vec3 c = mix(jour, lune, nuit);
    vec3 encre = mix(min(vec3(0.10, 0.08, 0.07), c * 0.42), c * 1.9 + 0.01, nuit);
    c = mix(c, encre, pli * mix(0.42, 0.22, sol));
    if (fG > 0.5 && fG < 1.5) {
      vec3 dedans = mix(cielNuit(vue) * 1.1 + 0.8 * etoiles(vue, 75.0), mix(vec3(0.62, 0.74, 0.80), vec3(0.10, 0.27, 0.50), smoothstep(0.0, 2.1, vP.y)), nuit);
      dedans = mix(mix(vec3(0.03, 0.036, 0.075), vec3(0.42, 0.52, 0.60), nuit), dedans, eveil);
      // Les facettes prennent à peine la lumière : on devine le corps sans fermer la fenêtre.
      dedans *= 0.9 + 0.22 * l;
      c = mix(dedans, mix(vec3(0.50, 0.55, 0.72), vec3(0.75, 0.85, 0.92), nuit), pli * mix(0.09, 0.2, nuit));
    }
    vec3 papier = vec3(0.0185, 0.0194, 0.0212);
    vec3 ax = mix(papier * (fG > 0.5 && fG < 1.5 ? 0.7 : 1.0) + (1.0 - sol) * 0.012 * l, vec3(0.78), pli * mix(0.5, 0.055, sol));
    if (fG > 0.5 && fG < 1.5) ax += (cielNuit(vue) - 0.03) * eveil * 0.9;
    c = mix(c, ax, axiome);
    if (fG > 1.5) {
      // Que des traits : on voit à travers, et ils pâlissent quand il dort.
      if (pli < 0.12) discard;
      vec3 fonce = mix(vec3(0.10, 0.09, 0.09), vec3(0.85, 0.88, 0.94), max(nuit, axiome));
      gl_FragColor = vec4(fonce, pli * mix(0.45, 1.0, eveil));
    } else {
      float d = distance(vP.xz, cameraPosition.xz);
      float brume = sol * smoothstep(20.0, 68.0, d);
      vec3 loin = mix(mix(cielJour(vec3(0.0)), vec3(0.014, 0.019, 0.045), nuit), papier, axiome);
      gl_FragColor = vec4(mix(c, loin, brume), alpha);
    }
    #include <colorspace_fragment>
  }`;
export const matiere = (sol: number, eveil = U.eveil, transparent = false, alpha = 1) => new THREE.ShaderMaterial({ vertexShader: SOMMET, fragmentShader: FRAGMENT, uniforms: { ...U, eveil, sol: { value: sol }, alpha: { value: alpha } }, side: THREE.DoubleSide, transparent, depthWrite: !transparent });
/** L'ombre : le même corps, couché sur le sol par la lumière. Une seule couche, même là où les facettes se recouvrent. */
export const ombre = (bas = { value: 0 }) => new THREE.ShaderMaterial({
  uniforms: { ...U, bas }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  vertexShader: 'uniform vec3 soleil; uniform float bas; void main() { vec4 p = modelMatrix * vec4(position, 1.0); p.xyz -= soleil * (max(0.0, p.y - bas) / soleil.y); p.y = bas + 0.012; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: 'uniform float axiome; uniform float nuit; void main() { gl_FragColor = vec4(0.03, 0.03, 0.06, mix(0.34, 0.4, nuit) * (1.0 - axiome)); }',
});

/** Un corps affiché, plié (`Feuille`) ou lisse (`Lisse`). */
export interface Montree { groupe: THREE.Group; eveil: { value: number }; bas: { value: number }; entier: number; montrer(v: 'entier' | 'sans tete' | 'ombre'): void; repeindre(f: (i: number, c: THREE.Color) => void): void; maj(p: Pliage, t: number, dispersion: number): void }
/** Avec quoi une feuille se montre : la lumière de la planche, ou celle du monde. */
export interface Presse { matiere: typeof matiere; ombre: typeof ombre }
export const PLANCHE: Presse = { matiere, ombre };

export const BAR = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Une feuille affichée : on n'y change que la position de ses facettes. */
export class Feuille {
  readonly groupe = new THREE.Group();
  private pos: THREE.BufferAttribute[] = [];
  private lots: number[][] = [];
  private peints: { a: THREE.BufferAttribute; de: Float32Array }[] = [];
  readonly eveil = { value: 1 };
  /** Hauteur du sol où tombe son ombre. */
  readonly bas = { value: 0 };
  /** 1 : entière ; 0 : chaque facette s'est repliée sur elle-même. */
  entier = 1;
  constructor(p: Pliage, private rendus: Rendu[] | null, o: { teinte?: (i: number) => number | null; sol?: number; ou?: THREE.Object3D; alpha?: number; presse?: Presse; /** Les facettes de la tête, que l'on sait cacher. */ tete?: boolean[] } = {}) {
    const { teinte = () => null, sol = 0, presse = PLANCHE } = o;
    // Les facettes réduites à leurs traits sont dessinées à part, après les pleines.
    const de = (traits: boolean) => p.facettes.map((_, i) => i).filter((i) => ((rendus?.[i].genre ?? PEINTE) > CIEL) === traits);
    for (const [lot, traits] of [[de(false), false], [de(true), true]] as const) {
      if (!lot.length) continue;
      // La tête en dernier : pour la cacher, on s'arrête avant elle.
      const { tete } = o, corps = tete ? lot.filter((i) => !tete[i]).length : lot.length; if (tete) lot.sort((a, b) => +tete[a] - +tete[b]);
      const g = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(lot.length * 9), 3);
      const [bar, peint, genre] = [new Float32Array(lot.length * 9), new Float32Array(lot.length * 9), new Float32Array(lot.length * 3)];
      const k = new THREE.Color();
      lot.forEach((i, o) => {
        k.set(teinte(i) ?? p.facettes[i].couleur).multiplyScalar(0.95 + 0.1 * h(i));
        bar.set(BAR, o * 9);
        const doux = p.facettes[i].lisse ?? 0;
        for (let j = 0; j < 3; j++) if (doux & (1 << j)) for (let s = 0; s < 3; s++) bar[o * 9 + s * 3 + j] = 1;
        for (let j = 0; j < 3; j++) { peint.set([k.r, k.g, k.b], o * 9 + j * 3); genre[o * 3 + j] = rendus?.[i].genre ?? (p.facettes[i].brille ? METAL : PEINTE); }
      });
      g.setAttribute('position', pos); g.setAttribute('bar', new THREE.BufferAttribute(bar, 3)); g.setAttribute('peint', new THREE.BufferAttribute(peint, 3)); g.setAttribute('genre', new THREE.BufferAttribute(genre, 1));
      this.pos.push(pos); this.lots.push(lot); this.peints.push({ a: g.getAttribute('peint') as THREE.BufferAttribute, de: peint.slice() });
      // Le corps et son ombre partagent les mêmes points, mais l'ombre garde toujours sa tête.
      let vu = g; if (tete) { vu = new THREE.BufferGeometry(); for (const n in g.attributes) vu.setAttribute(n, g.getAttribute(n)); }
      const m = new THREE.Mesh(vu, presse.matiere(sol, this.eveil, traits || o.alpha !== undefined, o.alpha)); this.vus.push({ m, corps: corps * 3 });
      m.frustumCulled = false; m.renderOrder = traits ? 3 : 1;
      this.groupe.add(m);
      if (!sol && !traits) { const s = new THREE.Mesh(g, presse.ombre(this.bas)); s.frustumCulled = false; s.renderOrder = 2; this.groupe.add(s); }
    }
    if (o.tete) this.boucher(p, o.tete, presse);
    this.maj(p, 0, 0);
    o.ou?.add(this.groupe);
  }
  private vus: { m: THREE.Mesh; corps: number }[] = [];
  /** Entier, sans la tête (par ses propres yeux), ou rien que son ombre. */
  montrer(v: 'entier' | 'sans tete' | 'ombre'): void {
    for (const { m, corps } of this.vus) { m.visible = v !== 'ombre'; m.geometry.setDrawRange(0, v === 'sans tete' ? corps : Infinity); }
    if (this.col) this.col.m.visible = v === 'sans tete';
  }
  /** Là où la tête manque, le col est fermé : on ne voit jamais l'intérieur du corps. */
  private col: { m: THREE.Mesh; bords: [number, number][]; a: THREE.BufferAttribute } | null = null;
  private boucher(p: Pliage, tete: boolean[], presse: Presse): void {
    const cote = new Map<string, [number, number, number]>(), bords: [number, number][] = []; let peau = 0;
    p.facettes.forEach((f, i) => { for (const [a, b] of [[f.a, f.b], [f.b, f.c], [f.c, f.a]]) { const k = a < b ? `${a},${b}` : `${b},${a}`, c = cote.get(k); if (!c) cote.set(k, [a, b, i]); else if (tete[i] !== tete[c[2]]) { bords.push([a, b]); peau = tete[i] ? c[2] : i; } } });
    if (!bords.length) return;
    const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(bords.length * 9), 3), k = new THREE.Color(p.facettes[peau].couleur), n = bords.length * 3;
    g.setAttribute('position', a); g.setAttribute('bar', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('peint', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3)); g.setAttribute('genre', new THREE.BufferAttribute(new Float32Array(n).fill(Math.min(CIEL, this.rendus?.[peau].genre ?? PEINTE)), 1));
    const m = new THREE.Mesh(g, presse.matiere(0, this.eveil)); m.frustumCulled = false; m.renderOrder = 1; m.visible = false; this.groupe.add(m); this.col = { m, bords, a };
  }
  /** Repeint les facettes : `f` change la couleur d'origine de la facette `i`. */
  repeindre(f: (i: number, c: THREE.Color) => void): void {
    const c = new THREE.Color();
    this.lots.forEach((lot, q) => {
      const { a, de } = this.peints[q];
      lot.forEach((i, o) => { f(i, c.fromArray(de, o * 9)); for (let j = 0; j < 3; j++) c.toArray(a.array, o * 9 + j * 3); });
      a.needsUpdate = true;
    });
  }
  maj(p: Pliage, t: number, dispersion: number): void {
    if (this.col?.m.visible) {
      const { bords, a } = this.col, c = [0, 0, 0], X = a.array as Float32Array; for (const [i] of bords) for (let s = 0; s < 3; s++) c[s] += p.points[i][s] / bords.length;
      bords.forEach(([i, j], o) => { X.set(p.points[i], o * 9); X.set(p.points[j], o * 9 + 3); X.set(c, o * 9 + 6); }); a.needsUpdate = true;
    }
    this.lots.forEach((lot, q) => {
      const X = this.pos[q].array as Float32Array;
      lot.forEach((i, o) => {
        const f = p.facettes[i];
        const v = [p.points[f.a], p.points[f.b], p.points[f.c]] as [P3, P3, P3];
        const r = this.rendus?.[i];
        if (this.entier < 1 || (r && (r.retrait || r.pousse))) {
          const { retrait = 0, pousse = 0 } = r ?? {};
          const n = normale(...v);
          const vif = 1 - dispersion;
          const d = pousse * (1 + 0.45 * vif * Math.sin(t * 1.5 + h(i) * 6.28)) + dispersion * 0.1 * h(i + 11);
          const k = this.entier * (1 - Math.min(0.6, retrait + 0.12 * dispersion));
          for (let j = 0; j < 3; j++) {
            const c = (v[0][j] + v[1][j] + v[2][j]) / 3 + n[j] * d;
            for (let s = 0; s < 3; s++) X[o * 9 + s * 3 + j] = Math.max(j === 1 ? 0.006 : -1e9, c + (v[s][j] - (v[0][j] + v[1][j] + v[2][j]) / 3) * k);
          }
        } else for (let s = 0; s < 3; s++) X.set(v[s], o * 9 + s * 3);
      });
      this.pos[q].needsUpdate = true;
    });
  }
}
