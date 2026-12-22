import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { attitude, CORPS, SEGMENTS, squelette } from '../marcheur/pose';
import { anneau, doux, melanger, partage, Pliage, plus, souffle, type P3, type Teinte } from './pliage';
import { arbre, brin, lance, montagne, touffe } from './decor';
import { accroupi, assis, baisser, FOULEE, garde, humain, marche, repos, salut, type Allure } from './humain';
import { allure4, FOULEES, gazelle, lion, repos4, rugir } from './quadrupede';
import { abeille, abeillePosee, abeilleVol, criquet, criquetAvance, criquetMarche, criquetRepos, criquetSaut, FOULEE_A, FOULEE_C } from './insectes';

/**
 * La planche de style : un monde plié. Un seul monde, deux regards qui se fondent l'un dans l'autre :
 * « Axiome » (les plis, les os, les forces, à travers les corps) et « habillé » (les facettes et leur matière).
 */
const $ = (id: string) => document.getElementById(id)!;
let graine = 7;
const alea = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
const PAPIER = new THREE.Color(0x242528);
const TRAIT = new THREE.Color(0xc4c6c8);

/** L'état du regard : `axiome` 1 = que des traits ; `soir` 1 = soleil bas. Tout le reste en découle. */
const regard = { axiome: 0, soir: 0 };
const vise = { axiome: 0, soir: 0 };

const rendu = new THREE.WebGLRenderer({ canvas: $('toile') as HTMLCanvasElement, antialias: true, stencil: true });
rendu.setPixelRatio(Math.min(2, devicePixelRatio));
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
/** Deux lieux : la savane, et le laboratoire où l'on observe un seul être. On construit toujours dans `lieu`. */
const monde = new THREE.Group();
const labo = new THREE.Group();
let lieu = monde;
scene.add(monde, labo);
const brume = new THREE.Fog(0xffffff, 60, 640);
scene.fog = brume;
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 1500);
const orbite = new OrbitControls(camera, rendu.domElement);
Object.assign(orbite, { enableDamping: true, enablePan: false, maxPolarAngle: 1.53, minAzimuthAngle: -1.25, maxAzimuthAngle: 1.25, minDistance: 1, maxDistance: 24 });

const soleil = new THREE.DirectionalLight(0xffffff, 1);
soleil.castShadow = true;
soleil.shadow.mapSize.set(2048, 2048);
Object.assign(soleil.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 160 });
soleil.shadow.bias = -0.0015;
const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
const flammeLum = new THREE.PointLight(0xff8a3c, 0, 9, 1.6);
scene.add(soleil, soleil.target, hemi, flammeLum);

// --- Matière : une facette, une couleur ; seul son angle avec la lumière l'éclaire ou l'assombrit ---
const uAx = { value: 0 };
const uPapier = { value: PAPIER };
const versPapier = (surface: number) => (s: { uniforms: Record<string, unknown>; fragmentShader: string }) => {
  Object.assign(s.uniforms, { uAx, uPapier, uSurface: { value: surface } });
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAx; uniform vec3 uPapier; uniform float uSurface;')
    .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uPapier + uSurface * (0.35 + min(1.4, dot(outgoingLight, vec3(0.8)))), uAx);\n#include <opaque_fragment>');
};
/**
 * Chaque corps a son numéro, inscrit à l'écran là où il est devant tout le reste. En vue Axiome, on ne voit à travers lui
 * que ses propres plis et ses os : le sol et les autres corps restent cachés derrière sa surface. Le sol porte le numéro 0.
 */
let numero = 0;
const numeroter = <T extends THREE.Material>(m: T, n: number, ecrire: boolean): T => Object.assign(m, ecrire
  ? { stencilWrite: true, stencilRef: n, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }
  : { stencilWrite: true, stencilRef: n, stencilFunc: THREE.EqualStencilFunc });
const peinture = (n: number): THREE.MeshLambertMaterial => {
  const m = numeroter(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2 }), n, true);
  m.onBeforeCompile = versPapier(n ? 0.045 : 0);
  m.customProgramCacheKey = () => (n ? 'corps' : 'sol');
  return m;
};
const facettes = peinture(0);
const lueur = numeroter(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), 0, true);
lueur.onBeforeCompile = versPapier(0.03);

/**
 * Les familles de traits : `ax` et `hab` sont leurs opacités dans chaque regard.
 * `serre` : espace à l'écran (px) entre un pli et le suivant, en dessous duquel il s'efface, puis au-dessus duquel il est entier.
 * La silhouette, elle, reste toujours. `loin` : distances (m) où le trait commence à pâlir, puis disparaît.
 */
interface Encre { ax: number; hab: number; px: number; serre?: [number, number]; loin?: [number, number]; cache?: boolean; dessus?: boolean; corps?: number }
const encres: { m: LineMaterial; e: Encre }[] = [];
function encre(e: Encre): LineMaterial {
  const m = new LineMaterial({ linewidth: e.px, transparent: true, fog: true, depthWrite: false, depthTest: !e.dessus });
  // Les traits cachés derrière une facette : on ne dessine que ce qui est derrière, en plus pâle.
  if (e.cache) m.depthFunc = THREE.GreaterDepth;
  if (e.corps) numeroter(m, e.corps, false);
  Object.assign(m.uniforms, { uSerre: { value: new THREE.Vector2(...(e.serre ?? [0, 1])) }, uLoin: { value: new THREE.Vector2(...(e.loin ?? [900, 1500])) } });
  if (e.serre) m.defines.PLIS = '';
  if (e.cache) m.defines.CACHE = '';
  m.vertexShader = m.vertexShader.replace('attribute vec3 instanceStart;', `attribute vec3 instanceStart; attribute vec3 instanceC; attribute vec3 instanceD;
    uniform vec2 uSerre; uniform vec2 uLoin; varying float vTri;`).replace('vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );', `vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );
    float prof = -0.5 * (start.z + end.z);
    vTri = 1.0 - smoothstep(uLoin.x, uLoin.y, prof);
    #ifdef PLIS
      // Les deux facettes de part et d'autre du pli : si l'une nous fait face et l'autre non, c'est un contour.
      vec3 c3 = (modelViewMatrix * vec4(instanceC, 1.0)).xyz - start.xyz;
      vec3 d3 = (modelViewMatrix * vec4(instanceD, 1.0)).xyz - start.xyz;
      vec3 e3 = end.xyz - start.xyz;
      vec3 n1 = cross(e3, c3); vec3 n2 = cross(d3, e3);
      float ech = projectionMatrix[1][1] * resolution.y * 0.5 / max(0.01, prof);
      float ecart = min(length(n1), length(n2)) / max(length(e3), 1e-5) * ech;
      float plein = smoothstep(uSerre.x, uSerre.y, ecart);
      #ifdef CACHE
        vTri *= plein;
      #else
        bool bord = dot(n1, start.xyz) * dot(n2, start.xyz) <= 0.0;
        vTri *= bord ? 0.45 + 0.55 * smoothstep(0.5, 5.0, max(ecart, length(e3) * ech * 0.25)) : plein * 0.6;
      #endif
    #endif`);
  m.fragmentShader = m.fragmentShader.replace('void main() {', 'varying float vTri;\nvoid main() {').replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );', 'gl_FragColor = vec4( diffuseColor.rgb, alpha * vTri );');
  encres.push({ m, e });
  return m;
}
const E = {
  pli: encre({ ax: 0.9, hab: 0.55, px: 1.1, serre: [9, 34] }),
  sol: encre({ ax: 0.4, hab: 0.16, px: 0.9, serre: [6, 30] }),
  loin: encre({ ax: 0.42, hab: 0.3, px: 0.9, serre: [7, 26] }),
  dalle: encre({ ax: 0.22, hab: 0.12, px: 0.9, loin: [7, 22] }),
  herbe: encre({ ax: 0.3, hab: 0.4, px: 0.9, serre: [5, 20], loin: [12, 30] }), brins: encre({ ax: 0.16, hab: 0.4, px: 0.9, loin: [25, 70] }),
  matiere: encre({ ax: 0, hab: 0.28, px: 0.9, loin: [6, 16] }), roche: encre({ ax: 0, hab: 0.32, px: 0.9 }),
  force: encre({ ax: 0.9, hab: 0, px: 1.3, dessus: true, loin: [10, 17] }),
  eau: encre({ ax: 0.6, hab: 0.55, px: 1, loin: [30, 80] }), marcheur: encre({ ax: 0.95, hab: 0.95, px: 1.5 }),
};

const hasard = (i: number) => { const s = Math.sin(i * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };

function lignes(n: number, m: LineMaterial): LineSegments2 {
  const g = new LineSegmentsGeometry();
  g.setPositions(new Float32Array(n * 6));
  if (m.defines.PLIS !== undefined) {
    const b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 6), 6, 1);
    g.setAttribute('instanceC', new THREE.InterleavedBufferAttribute(b, 3, 0));
    g.setAttribute('instanceD', new THREE.InterleavedBufferAttribute(b, 3, 3));
  }
  const l = new LineSegments2(g, m);
  l.frustumCulled = false;
  l.renderOrder = m.depthTest ? 3 : 9;
  return l;
}
function tracer(l: LineSegments2, f: (t: Float32Array) => void, nom = 'instanceStart'): void {
  const b = (l.geometry.attributes[nom] as THREE.InterleavedBufferAttribute).data;
  f(b.array as Float32Array);
  b.needsUpdate = true;
}

function copier(t: Float32Array, X: Float32Array, index: Uint32Array): void {
  for (let i = 0, o = 0; i < index.length; i++) { const k = index[i] * 3; t[o++] = X[k]; t[o++] = X[k + 1]; t[o++] = X[k + 2]; }
}
/** Un corps affiché : les facettes d'un pliage, ses plis, sa matière, ses os et ses forces. Se remet à jour quand il bouge. */
class Corps {
  groupe = new THREE.Group();
  private pos: THREE.BufferAttribute;
  private plat: Float32Array;
  private iFacettes: Uint32Array;
  private iPlis: Uint32Array;
  private iVoisins: Uint32Array;
  private stries: number[][] = [];
  private lPlis: LineSegments2;
  private lCache?: LineSegments2;
  private lStries?: LineSegments2;
  private lOs?: LineSegments2;
  private lForces?: LineSegments2;
  /** Jusqu'où on voit à travers (m) : au-delà, seuls les traits visibles sont dessinés. */
  portee = 13;
  centre = new THREE.Vector3();

  constructor(p: Pliage, o: { pli?: LineMaterial; transparent?: boolean; mat?: THREE.Material; ombre?: boolean; seuil?: number; vivant?: boolean; grain?: number } = {}) {
    const n = p.facettes.length;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 9), 3);
    const c = new Float32Array(n * 9);
    const k = new THREE.Color();
    p.facettes.forEach((f, i) => {
      k.set(f.couleur).multiplyScalar(1 + ((hasard(i) - 0.5) * (o.grain ?? 0.1)));
      for (let j = 0; j < 3; j++) c.set([k.r, k.g, k.b], i * 9 + j * 3);
      // La matière : des traits couchés dans le plan de la facette, dans le sens du corps. Ils la suivent quand elle bouge.
      for (let j = 0; j < (f.traits ?? 0); j++) {
        const h = (q: number) => hasard(i * 7.3 + j * 3.1 + q);
        if (f.matiere === 'roche') {
          const t = (j + 0.6) / ((f.traits ?? 1) + 0.4);
          this.stries.push([f.a, f.b, f.c, 1 - t, t * 0.94, t * 0.06, 1 - t, t * (0.35 - 0.25 * h(1)), t * (0.65 + 0.25 * h(1))]);
        } else {
          const l = f.matiere === 'ecorce' ? 0.3 + 0.35 * h(1) : 0.12 + 0.12 * h(1);
          const u = l + h(2) * (0.92 - l);
          const v = h(3) * (0.95 - u);
          this.stries.push([f.a, f.b, f.c, u, v, 1 - u - v, u - l, v + l, 1 - u - v]);
        }
      }
    });
    g.setAttribute('position', this.pos);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, o.mat ?? (o.transparent ? peinture(++numero) : facettes));
    m.castShadow = m.receiveShadow = o.ombre ?? true;
    m.frustumCulled = false;
    this.groupe.add(m);
    const plis = p.plis(o.seuil);
    this.plat = new Float32Array(p.points.length * 3);
    this.iFacettes = Uint32Array.from(p.facettes.flatMap((f) => [f.a, f.b, f.c]));
    this.iPlis = Uint32Array.from(plis.flatMap(([a, b]) => [a, b]));
    this.iVoisins = Uint32Array.from(plis.flatMap(([, , c, d]) => [c, d]));
    this.lPlis = lignes(plis.length, o.pli ?? E.pli);
    this.groupe.add(this.lPlis);
    if (o.transparent) {
      this.lCache = new LineSegments2(this.lPlis.geometry, encre({ ax: 0.3, hab: 0, px: 0.9, cache: true, serre: [20, 60], loin: [6, 13], corps: numero }));
      this.lCache.frustumCulled = false;
      this.lCache.renderOrder = 2;
      this.groupe.add(this.lCache);
    }
    if (this.stries.length) this.groupe.add((this.lStries = lignes(this.stries.length, p.facettes.some((f) => f.matiere === 'roche') ? E.roche : E.matiere)));
    if (o.vivant) {
      this.groupe.add((this.lOs = lignes(p.os.length * 5, encre({ ax: 0.8, hab: 0, px: 1.2, dessus: true, loin: [4.5, 9], corps: numero }))));
      this.groupe.add((this.lForces = lignes(3 * 8, E.force)));
    }
    this.maj(p);
    lieu.add(this.groupe);
  }

  maj(p: Pliage): void {
    const P = p.points;
    // Les points à plat, puis de simples copies : c'est la boucle la plus chaude de la page.
    const X = this.plat;
    for (let i = 0, j = 0; i < P.length; i++) { const q = P[i]; X[j++] = q[0]; X[j++] = q[1]; X[j++] = q[2]; }
    copier(this.pos.array as Float32Array, X, this.iFacettes);
    this.pos.needsUpdate = true;
    tracer(this.lPlis, (t) => copier(t, X, this.iPlis));
    if (this.lPlis.geometry.attributes.instanceC) tracer(this.lPlis, (t) => copier(t, X, this.iVoisins), 'instanceC');
    if (this.lStries?.visible) tracer(this.lStries, (t) => {
      let o = 0;
      for (const [x, y, z, u, v, w, q, r, s] of this.stries) {
        const [a, b, c] = [x * 3, y * 3, z * 3];
        for (let j = 0; j < 3; j++) { t[o + j] = X[a + j] * u + X[b + j] * v + X[c + j] * w; t[o + 3 + j] = X[a + j] * q + X[b + j] * r + X[c + j] * s; }
        o += 6;
      }
    });
    if (this.lOs) tracer(this.lOs, (t) => p.os.forEach(([x, y], i) => {
      const r = 0.009;
      const l: P3[] = [plus(y, [-r, 0, 0]), plus(y, [0, r, 0]), plus(y, [r, 0, 0]), plus(y, [0, -r, 0])];
      t.set([...x, ...y, ...l[0], ...l[1], ...l[1], ...l[2], ...l[2], ...l[3], ...l[3], ...l[0]], i * 30);
    }));
    if (this.lForces && p.centre) {
      const s: number[] = [];
      // Longueur ∝ racine cubique du poids, pour qu'une gazelle et un lion tiennent sur la même image.
      const L = 0.155 * Math.cbrt(p.masse);
      fleche(s, p.centre, plus(p.centre, [0, -L, 0]));
      const [x0, z0] = [p.centre[0], p.centre[2]];
      const [u, w] = [this.cap[0], this.cap[1]];
      // En vol : le poids seul, ou l'air poussé par les ailes qui le compense.
      if (p.portance) fleche(s, p.centre, plus(p.centre, [0, L * p.portance, 0]));
      const part = partage(0, p.appuis.map((q) => (q[0] - x0) * u + (q[2] - z0) * w));
      p.appuis.forEach((q, i) => fleche(s, q, plus(q, [0, L * part[i], 0])));
      tracer(this.lForces, (t) => { t.fill(0); t.set(s.slice(0, t.length)); });
    }
    if (p.centre) this.centre.set(...p.centre);
    else if (!this.centre.lengthSq()) this.centre.set(...P[0]);
  }
  /** Direction de l'avant, au sol. */
  cap: [number, number] = [1, 0];

  /** La limite de calcul : près, on voit à travers ; loin, il ne reste que les plis visibles, sans matière. */
  limiter(): void {
    const d = this.centre.distanceTo(camera.position);
    if (this.lCache) this.lCache.visible = regard.axiome > 0.02 && d < this.portee;
    if (this.lOs) this.lOs.visible = regard.axiome > 0.02 && d < this.portee;
    if (this.lForces) this.lForces.visible = regard.axiome > 0.02 && d < 20;
    if (this.lStries) this.lStries.visible = regard.axiome < 0.98 && (d < 16 || this.lStries.material === E.roche);
  }
}
/** Une flèche fine : une hampe et deux traits, qui fait face à l'œil. */
function fleche(s: number[], a: P3, b: P3): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (l < 1e-3) { s.push(...a, ...a, ...a, ...a, ...a, ...a); return; }
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).divideScalar(l);
  const c = v.clone().cross(camera.position.clone().sub(new THREE.Vector3(...b))).normalize();
  const t = Math.min(0.06, l * 0.35);
  const Q = (k: number): P3 => [b[0] - v.x * t + c.x * t * 0.5 * k, b[1] - v.y * t + c.y * t * 0.5 * k, b[2] - v.z * t + c.z * t * 0.5 * k];
  s.push(...a, ...b, ...b, ...Q(1), ...b, ...Q(-1));
}
const corps: Corps[] = [];
const ajouter = (c: Corps) => { corps.push(c); return c; };

// --- Le terrain : une grande feuille froissée, dont le pli le plus bas est la rivière ---
const h2 = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function bruit(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v - 0.5;
}
const pas = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const EAU = -0.1;
/** Les coudes de la rivière : z, x et demi-largeur. Entre deux coudes, elle va tout droit. */
const COUDES: P3[] = [[30, -13, 2.1], [15, -10.4, 1.9], [5, -9.4, 1.7], [-3, -8.3, 1.7], [-9, -4.6, 1.8], [-16, -1.0, 2.0], [-25, -0.6, 2.2], [-36, -6.5, 2.4], [-50, -12, 2.8], [-68, -11, 3.2], [-90, -1, 3.8], [-118, 10, 4.6], [-155, 8, 5.6], [-205, -10, 7], [-280, -16, 9], [-420, -10, 12]];
function lit(z: number): [number, number] {
  let i = 0;
  while (i < COUDES.length - 2 && COUDES[i + 1][0] > z) i++;
  const [a, b] = [COUDES[i], COUDES[i + 1]];
  const t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function relief(x: number, z: number): number {
  const g = (cx: number, cz: number, sx: number, sz: number) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - (z - cz) ** 2 / (2 * sz * sz));
  let y = 0.34 + 0.5 * bruit(x / 9 + 3, z / 9);
  y += g(56, -112, 25, 26) * (38 + 18 * bruit(x / 15, z / 15)) + g(-78, -150, 38, 32) * (28 + 20 * bruit(x / 17, z / 17)) + g(120, -60, 40, 60) * 18;
  return y + pas(100, 300, -z) * 7 * (bruit(x / 40, z / 40) + 0.5);
}
const COLONNES = [-150, -112, -84, -63, -47, -35, -26, -19.5, -14.5, -10.8, -8, -5.8, -4, -2.6];
let triSol: [P3, P3, P3][] = [];
/** Hauteur exacte de la feuille sous un point : les pieds se posent sur les facettes, pas sur une formule. */
function sol(x: number, z: number): number {
  for (const [a, b, c] of triSol) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return a[1] * u + b[1] * v + c[1] * (1 - u - v);
  }
  return relief(x, z);
}
function terrain(): void {
  // Les rangs passent exactement par les coudes : les berges sont des arêtes.
  const rangs: number[] = [];
  for (let i = 0; i < COUDES.length - 1; i++) {
    const [a, b] = [COUDES[i][0], COUDES[i + 1][0]];
    const n = Math.max(1, Math.round((a - b) / (2.6 + Math.max(0, -a) * 0.085)));
    for (let k = 0; k < n; k++) rangs.push(a + ((b - a) * k) / n);
  }
  rangs.push(COUDES[COUDES.length - 1][0]);
  const pts = rangs.map((z, j) => {
    const [cx, l] = lit(z);
    const e = 1 + Math.max(0, -z) * 0.011;
    const cote = (s: number): P3[] => COLONNES.map((c, k): P3 => {
      const jx = (alea() - 0.5) * 0.45 * -(COLONNES[k + 1] ?? -1.9) * 0.32;
      const zz = z + (j && j < rangs.length - 1 ? (alea() - 0.5) * 0.5 * (rangs[j - 1] - z) : 0);
      const x = cx + s * (-c * e + l + jx);
      return [x, Math.max(0.12, relief(x, zz) * pas(0, 7, -c - 1.2)) + 0.06, zz];
    });
    const rive = (s: number): P3 => [cx + s * l, EAU + 0.02, z];
    const fond = (s: number): P3 => [cx + s * l * 0.45, -0.8 - 0.15 * alea(), z];
    return [...cote(-1), rive(-1), fond(-1), fond(1), rive(1), ...cote(1).reverse()];
  });
  const proche = new Pliage();
  const loin = new Pliage();
  const nc = pts[0].length;
  const iBerge = COLONNES.length;
  for (let j = 0; j < pts.length - 1; j++) {
    const p = rangs[j] > -34 ? proche : loin;
    for (let i = 0; i < nc - 1; i++) {
      const q = [pts[j][i], pts[j][i + 1], pts[j + 1][i], pts[j + 1][i + 1]];
      const T = (i + j) % 2 ? [[0, 1, 2], [1, 3, 2]] : [[0, 1, 3], [0, 3, 2]];
      for (const t of T) {
        const [a, b, c] = t.map((k) => q[k]) as [P3, P3, P3];
        const [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
        const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const aire = Math.hypot(N[0], N[1], N[2]);
        const droit = Math.abs(N[1]) / aire;
        // L'eau du sol : beaucoup près de la rivière, moins en montant. C'est elle qui verdit.
        const e = Math.max(0, Math.abs(x - lit(z)[0]) - lit(z)[1]);
        const h = Math.exp(-e / (11 - z * 0.12)) + 0.5 * bruit(x / 9, z / 9) - y * 0.005;
        const lit0 = i >= iBerge - 1 && i <= iBerge + 3;
        let coul: number | Teinte = lit0 ? 0x8a6d4b : h > 0.6 ? 0x7d9150 : h > 0.42 ? 0x94994f : h > 0.24 ? 0xaaa05a : 0xbd9f63;
        if (y > 3 && droit < 0.86) coul = { c: 0x94816c, m: 'roche', n: Math.min(9, Math.round(2 + Math.sqrt(aire) * 0.35)) };
        p.pan([a, b, c], coul);
        if (z > -20 && Math.abs(x) < 26) triSol.push([a, b, c]);
      }
    }
  }
  for (const [p, o] of [[proche, { pli: E.sol }], [loin, { pli: E.sol }]] as const) ajouter(new Corps(souder(p), { ...o, seuil: 0.035, grain: 0.09 })).portee = 1e9;
}
/** Réunit les sommets confondus, pour que deux facettes voisines partagent leur pli. */
function souder(p: Pliage): Pliage {
  const r = new Pliage();
  const m = new Map<string, number>();
  const id = p.points.map((q) => { const c = q.map((v) => v.toFixed(3)).join(); let i = m.get(c); if (i === undefined) m.set(c, (i = r.point(q))); return i; });
  r.facettes = p.facettes.map((f) => ({ ...f, a: id[f.a], b: id[f.b], c: id[f.c] }));
  return r;
}

// --- L'eau : une bande de papier qui ondule, en plans brisés ---
const EAUZ: number[] = [];
for (let z = 30; z > -300; z -= 1.5 + Math.max(0, -z) * 0.05) EAUZ.push(z);
function eau(t: number): Pliage {
  const p = new Pliage();
  p.tendre(EAUZ.map((z, j) => {
    const [x, l] = lit(z);
    const a = 0.035 * (1 + Math.max(0, -z) * 0.02);
    return [-1.12, -0.5, 0.05, 0.55, 1.12].map((u, i): P3 => [x + u * l + (i % 4 ? 0.3 * Math.sin(j * 2.3 + i) : 0), EAU + (i % 4 ? a * Math.sin(t * 1.5 + j * 1.9 + i * 2.1) : 0), z]);
  }), (i, k) => [0x4f8294, 0x5b8f9e, 0x46788b][(i + k * 2) % 3], [false, false]);
  // La bande n'est pas un tube : on retire les pans qui refermeraient l'anneau.
  p.facettes = p.facettes.filter((f) => { const c = [f.a % 5, f.b % 5, f.c % 5]; return !(c.includes(0) && c.includes(4)); });
  return p;
}
/** Le courant : des flèches qui descendent la rivière, plus vite au milieu. */
const COURANT = Array.from({ length: 60 }, () => ({ u: (alea() - 0.5) * 1.7, z: 24 - alea() ** 1.4 * 100 }));
let courant: LineSegments2;
function majCourant(dt: number): void {
  const s: number[] = [];
  for (const c of COURANT) {
    const v = 1.15 - 0.95 * c.u * c.u;
    c.z += dt * 0.9 * v;
    if (c.z > 26) c.z = -80;
    const Q = (z: number): P3 => { const [x, l] = lit(z); return [x + c.u * l, EAU + 0.05, z]; };
    fleche(s, Q(c.z - 1.1 * v * (1 - c.z * 0.012)), Q(c.z));
  }
  tracer(courant, (t) => t.set(s));
}

function herbes(): void {
  const p = new Pliage();
  const s: number[] = [];
  for (let i = 0; i < 1500; i++) {
    const z = 13 - alea() ** 1.5 * 62;
    const x = (alea() - 0.5) * (24 + -z * 1.1);
    const e = Math.abs(x - lit(z)[0]) - lit(z)[1];
    if (e < 0.6 || Math.hypot(x - 3.6, z - 1.6) < 1.9 || (x > 10 && x < 13.6 && z > 3 && z < 6.5)) continue;
    const y = z > -20 ? sol(x, z) : relief(x, z);
    const h = (e < 6 ? 0.34 : 0.2) * (0.6 + alea());
    if (z > -9) for (let b = 0; b < 3; b++) brin(p, [x + (alea() - 0.5) * 0.14, y - 0.01, z + (alea() - 0.5) * 0.14], alea() * 6.28, h * (0.7 + alea() * 0.5), 0.012 + 0.008 * alea(), e < 6 ? 0x7d9150 : 0xb0a05a);
    else for (let b = 0; b < 3; b++) { const d = (alea() - 0.5) * 0.2; s.push(x + d, y, z, x + d * 1.6, y + h, z); }
  }
  ajouter(new Corps(p, { pli: E.herbe, ombre: false }));
  const l = lignes(s.length / 6, E.brins);
  tracer(l, (t) => t.set(s));
  lieu.add(l);
}

// --- Le ciel : lui aussi plié ; sa couleur dépend de l'épaisseur d'air que la lumière traverse ---
const cielM = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uAx, uPapier, soir: { value: 0 } },
  vertexShader: 'attribute vec3 jourC; attribute vec3 soirC; varying vec3 vJ; varying vec3 vS; void main() { vJ = jourC; vS = soirC; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }',
  fragmentShader: 'varying vec3 vJ; varying vec3 vS; uniform float uAx; uniform float soir; uniform vec3 uPapier; void main() { gl_FragColor = vec4(mix(mix(vJ, vS, soir), uPapier, uAx), 1.0);\n#include <colorspace_fragment>\n}',
});
const DIR = { jour: new THREE.Vector3(-0.62, 0.62, 0.42).normalize(), soir: new THREE.Vector3(-0.86, 0.19, -0.2).normalize() };
function ciel(): void {
  const g = new THREE.IcosahedronGeometry(1, 9);
  const P = g.attributes.position;
  const [J, S] = [new Float32Array(P.count * 3), new Float32Array(P.count * 3)];
  const rampe = (cs: number[], h: number) => { const x = Math.min(0.999, Math.max(0, h)) * (cs.length - 1); return new THREE.Color(cs[Math.floor(x)]).lerp(new THREE.Color(cs[Math.floor(x) + 1]), x % 1); };
  for (let i = 0; i < P.count; i += 3) {
    const c = new THREE.Vector3();
    for (let j = 0; j < 3; j++) c.add(new THREE.Vector3().fromBufferAttribute(P, i + j));
    c.normalize();
    const h = c.y * 1.5 + (hasard(i) - 0.5) * 0.07;
    const pres = Math.max(0, c.dot(DIR.soir)) ** 6;
    const j = rampe([0xdbe3dc, 0xb7ced6, 0x94b8cd, 0x7aa4c2], h);
    const s = rampe([0xf0b67a, 0xd99378, 0xa9767f, 0x6d6080, 0x3f466a], h).lerp(new THREE.Color(0xffd08a), pres * 0.6);
    for (let k = 0; k < 3; k++) { J.set([j.r, j.g, j.b], (i + k) * 3); S.set([s.r, s.g, s.b], (i + k) * 3); }
  }
  g.setAttribute('jourC', new THREE.BufferAttribute(J, 3));
  g.setAttribute('soirC', new THREE.BufferAttribute(S, 3));
  const m = new THREE.Mesh(g, cielM);
  m.renderOrder = -9;
  m.frustumCulled = false;
  lieu.add(m);
}
/** Le Soleil : un octogone à pans, là d'où vient vraiment la lumière. */
let astre: Corps;
function majAstre(d: THREE.Vector3): void {
  astre.groupe.position.copy(camera.position).addScaledVector(d, 900);
  astre.groupe.lookAt(camera.position);
}

// --- Le feu : des langues pliées, plus claires là où il fait plus chaud ---
const FEU: P3 = [3.55, 0, 1.55];
function feu(t: number): Pliage {
  const p = new Pliage();
  const y = FEU[1] + 0.08;
  // Une grande langue et cinq petites autour. Le bas, plus chaud, tire vers le jaune ; la pointe refroidit et rougit.
  const teintes = [[0xfbe3a0, 0xf7d583], [0xf2ab48, 0xe99a37], [0xdc6a2e, 0xc95622]];
  for (let j = 0; j < 6; j++) {
    const a = j * 1.2566 + 0.4;
    const [x, z] = j ? [FEU[0] + Math.cos(a) * 0.13, FEU[2] + Math.sin(a) * 0.13] : [FEU[0], FEU[2]];
    const [r, h] = j ? [0.075, 0.3 + 0.1 * ((j * 3) % 4) / 3] : [0.115, 0.7];
    const v = (k: number) => Math.sin(t * (5 + k + j * 0.7) + k * 2 + j * 1.9);
    const H = h * (1 + 0.14 * v(0));
    const A = (R: number, f: number) => anneau([x + v(1) * 0.03 * f, y + H * f, z + v(2) * 0.03 * f], [0, 1, 0], R * r, R * r, 5, 1, f * 0.8);
    p.tendre([A(0.6, 0), A(1, 0.24), A(0.62, 0.56), [[x + v(3) * 0.05 + (j ? Math.cos(a) * 0.03 : 0), y + H, z + v(4) * 0.04]]], (i, k) => teintes[i][k % 2]);
  }
  return p;
}
function buches(): Pliage {
  const p = new Pliage();
  for (const a of [0.2, 1.4, 2.7, 3.9, 5.2]) p.membre([[FEU[0] + Math.cos(a) * 0.38, FEU[1] + 0.05, FEU[2] + Math.sin(a) * 0.38], [FEU[0] - Math.cos(a) * 0.05, FEU[1] + 0.17, FEU[2] - Math.sin(a) * 0.05]], [[0.05, 0.05], [0.042, 0.042]], (_, k) => ({ c: k % 2 ? 0x5d4330 : 0x4d3727, m: 'ecorce', n: 2 }), 5);
  return p;
}

/** Pose un corps immobile : tourné, mis à l'échelle, les pieds sur la feuille. */
function repere(x: number, z: number, cap: number, k = 1, dy = 0): (q: P3) => P3 {
  const [c, s, y] = [Math.cos(cap), Math.sin(cap), sol(x, z) + dy];
  return ([a, b, d]) => [x + (a * c + d * s) * k, y + b * k, z + (-a * s + d * c) * k];
}
/** Le sol vu depuis ce corps : chaque pied trouve la hauteur de la facette où il se pose. */
const solDe = (x: number, z: number, cap: number, k = 1) => { const r = repere(x, z, cap, k); const y0 = sol(x, z); return (a: number, d: number) => { const q = r([a, 0, d]); return (sol(q[0], q[2]) - y0) / k; }; };

interface Vivant { c: Corps; f: (t: number) => Pliage }
const vivants: Vivant[] = [];
function vivre(f: (t: number) => Pliage, cap = 0): Corps {
  const c = ajouter(new Corps(f(0), { vivant: true, transparent: true }));
  c.cap = [Math.cos(cap), -Math.sin(cap)];
  vivants.push({ c, f });
  return c;
}
const poser = (faire: (t: number, s: (x: number, z: number) => number) => Pliage, x: number, z: number, cap: number, k = 1, dy = 0) => {
  const [r, s] = [repere(x, z, cap, k, dy), solDe(x, z, cap, k)];
  return vivre((t) => faire(t + x * 3, s).placer(r), cap);
};

/** Une ronde : l'animal suit son chemin, et son corps se plie le long de la courbe. Avancer = la foulée × la cadence. */
class Ronde {
  private t: { s: number; a: number }[] = [];
  long = 0;
  constructor(private c: [number, number], private rx: number, private rz: number, private s0: number) {
    let q = this.p(0);
    for (let i = 0; i <= 360; i++) { const a = (i / 360) * Math.PI * 2; const n = this.p(a); this.long += Math.hypot(n[0] - q[0], n[1] - q[1]); this.t.push({ s: this.long, a }); q = n; }
  }
  private p(a: number): [number, number] { return [this.c[0] - Math.cos(a) * this.rx, this.c[1] + Math.sin(a) * this.rz]; }
  /** Point à la distance `s` le long du chemin, décalé de `d` sur le côté. */
  en(s: number, d: number): [number, number] {
    s = (((s + this.s0) % this.long) + this.long) % this.long;
    let i = 1;
    while (this.t[i].s < s) i++;
    const [u, v] = [this.t[i - 1], this.t[i]];
    const a = u.a + ((v.a - u.a) * (s - u.s)) / (v.s - u.s);
    const [x, z] = this.p(a);
    const [tx, tz] = [Math.sin(a) * this.rx, Math.cos(a) * this.rz];
    const l = Math.hypot(tx, tz);
    return [x - (tz / l) * d, z + (tx / l) * d];
  }
}
function marcher(r: Ronde, vitesse: number, foulee: number, k: number, f: (cycle: number, sol: (x: number, z: number) => number, t: number) => Pliage): Corps {
  let c: Corps | undefined;
  const g = (t: number): Pliage => {
    const s = vitesse * t;
    const o = r.en(s, 0);
    const y0 = sol(...o);
    const q = r.en(s + 0.1, 0);
    if (c) c.cap = [(q[0] - o[0]) / 0.1, (q[1] - o[1]) / 0.1];
    return f(s / (foulee * k), (x, z) => (sol(...r.en(s + x * k, z * k)) - y0) / k, t).placer(([x, y, z]) => { const w = r.en(s + x * k, z * k); return [w[0], y0 + y * k, w[1]]; });
  };
  c = vivre(g);
  return c;
}

// --- Le Marcheur reste un bonhomme bâton : il est déjà un pur vecteur ---
let tete: LineSegments2;
function poserMarcheur(): void {
  const M: P3 = [6.35, 0, 1.9];
  const s = squelette(attitude('marche', 0.9, 0));
  const pts = SEGMENTS.flatMap(([a, b]) => [...s[a], ...s[b]]);
  const l = lignes(pts.length / 6, E.marcheur);
  tracer(l, (t) => t.set(pts));
  const c: number[] = [];
  for (let i = 0; i < 28; i++) for (const k of [i, i + 1]) c.push(Math.cos((k / 28) * 6.2832) * CORPS.tete, Math.sin((k / 28) * 6.2832) * CORPS.tete, 0);
  tete = lignes(28, E.marcheur);
  tracer(tete, (t) => t.set(c));
  l.position.set(M[0], sol(M[0], M[2]), M[2]);
  l.rotation.y = -1.1;
  tete.position.set(...s.tete).applyEuler(l.rotation).add(l.position);
  lieu.add(l, tete);
}

const PEAU = [0x7a4f36, 0x8a5b3d, 0x68422f, 0x966544];
const GENS: Record<string, Allure> = {
  chasseur: { peau: PEAU[0], cheveux: 0x2a211d, habit: 0xa67a4c, coiffure: 'courte', barbe: true, epauleNue: true, carrure: 1.06, masse: 64 },
  mere: { peau: PEAU[1], cheveux: 0x2f231d, habit: 0xb58a5c, coiffure: 'longue', carrure: 0.92, masse: 56 },
  ancien: { peau: PEAU[2], cheveux: 0xb9b2a6, habit: 0x86684b, coiffure: 'courte', barbe: true, epauleNue: true, masse: 55 },
  marcheuse: { peau: PEAU[0], cheveux: 0x2a211d, habit: 0x9d6b45, coiffure: 'boule', carrure: 0.92, masse: 55 },
  enfant: { peau: PEAU[3], cheveux: 0x2f231d, habit: 0xc29a68, coiffure: 'boule', carrure: 0.9, masse: 60 },
};

// --- Le laboratoire : un seul être, sur un sol qui défile sous lui à la vitesse exacte de ses pas ---
interface Mouvement { nom: string; pose: (t: number) => unknown; avance?: (t: number) => number }
interface Sujet { nom: string; faire: (pose: never, t: number) => Pliage; de: P3; vers: P3; m: Record<string, Mouvement>; c?: Corps }
const V = { marche: 1.3, course: 3.6, lion: 1.0, galop: 7.2, criquet: 0.26, abeille: 0.2 };
const quatre = (q: 'lion' | 'gazelle', v: 0 | 1, vitesse: number): Mouvement => ({ nom: v ? 'Galop' : 'Marche', pose: (t) => allure4(q, (t * vitesse) / FOULEES[q][v ? 'course' : 'marche'], v, t), avance: (t) => t * vitesse });
const SUJETS: Record<string, Sujet> = {
  humain: { nom: 'Humain', faire: (p, t) => humain(p, GENS.chasseur) || t, de: [1.4, 1.25, 3.0], vers: [0, 0.88, 0], m: {
    repos: { nom: 'Repos', pose: (t) => repos(t, 1.06) },
    marche: { nom: 'Marche', pose: (t) => marche((t * V.marche) / FOULEE.marche, 0, 1.06), avance: (t) => t * V.marche },
    course: { nom: 'Course', pose: (t) => marche((t * V.course) / FOULEE.course, 1, 1.06), avance: (t) => t * V.course },
    baisser: { nom: 'S’accroupir', pose: baisser },
  } },
  femme: { nom: 'Humaine', faire: (p) => humain(p, GENS.mere), de: [1.4, 1.25, 3.0], vers: [0, 0.86, 0], m: {
    repos: { nom: 'Repos', pose: (t) => repos(t, 0.92) },
    marche: { nom: 'Marche', pose: (t) => marche((t * V.marche) / FOULEE.marche, 0, 0.92), avance: (t) => t * V.marche },
    course: { nom: 'Course', pose: (t) => marche((t * V.course) / FOULEE.course, 1, 0.92), avance: (t) => t * V.course },
    assis: { nom: 'Assise', pose: assis },
  } },
  lion: { nom: 'Lion', faire: (p) => lion(p), de: [1.4, 1.05, 3.3], vers: [0.1, 0.68, 0], m: {
    repos: { nom: 'Repos', pose: (t) => repos4('lion', t) }, marche: quatre('lion', 0, V.lion), course: quatre('lion', 1, V.galop), rugir: { nom: 'Rugir', pose: rugir },
  } },
  criquet: { nom: 'Criquet', faire: (p, t) => criquet(p, t), de: [0.8, 0.8, 1.9], vers: [0, 0.4, 0], m: {
    repos: { nom: 'Repos', pose: criquetRepos }, marche: { nom: 'Marche', pose: (t) => criquetMarche((t * V.criquet) / FOULEE_C, t), avance: (t) => t * V.criquet }, saut: { nom: 'Saut', pose: criquetSaut, avance: criquetAvance },
  } },
  abeille: { nom: 'Abeille', faire: (p, t) => abeille(p, t), de: [0.8, 0.8, 1.9], vers: [-0.05, 0.42, 0], m: {
    vol: { nom: 'Vol', pose: abeilleVol }, marche: { nom: 'Marche', pose: (t) => abeillePosee((t * V.abeille) / FOULEE_A, t, 1), avance: (t) => t * V.abeille }, toilette: { nom: 'Toilette', pose: (t) => abeillePosee(0, t, 0) },
  } },
};
let sujet = SUJETS.humain;
let mouvement = 'repos';
let tMouv = 0;
let ralenti = 1;
/** La pose au moment du changement : on passe en douceur de l'ancien mouvement au nouveau. */
let passage: { pose: unknown; k: number } | null = null;
let poseLa: unknown;
let tapis: Corps;
const MAILLE = 1.2;
let defile = 0;
function construireLabo(): void {
  lieu = labo;
  const p = new Pliage();
  const n = 30;
  const c = [0xa9a077, 0xb3a880, 0xa0986e, 0xaca27a];
  const id = Array.from({ length: 2 * n + 1 }, (_, i) => Array.from({ length: 2 * n + 1 }, (_, j) => p.point([(i - n + (j % 2 ? 0.5 : 0)) * MAILLE, 0, (j - n) * MAILLE])));
  for (let i = 0; i < 2 * n; i++) for (let j = 0; j < 2 * n; j++) {
    const [a, b, d, e] = [id[i][j], id[i + 1][j], id[i][j + 1], id[i + 1][j + 1]];
    if (j % 2) { p.tri(a, d, e, c[(i + j) % 4 >> 0]); p.tri(a, e, b, c[(i + j * 3 + 2) % 4]); } else { p.tri(a, d, b, c[(i + j) % 4]); p.tri(b, d, e, c[(i + j * 3 + 1) % 4]); }
  }
  tapis = new Corps(p, { pli: E.dalle, seuil: -1, grain: 0 });
  for (const s of Object.values(SUJETS)) {
    s.c = new Corps(s.faire(Object.values(s.m)[0].pose(0) as never, 0), { vivant: true, transparent: true });
    s.c.groupe.visible = false;
  }
  labo.visible = false;
  lieu = monde;
}
function choisirSujet(nom: string): void {
  if (sujet.c) sujet.c.groupe.visible = false;
  sujet = SUJETS[nom];
  sujet.c!.groupe.visible = true;
  passage = null;
  poseLa = undefined;
  $('mouvements').innerHTML = Object.entries(sujet.m).map(([k, m]) => `<button data-v="${k}">${m.nom}</button>`).join('') + '<button data-ralenti aria-pressed="false">Ralenti</button>';
  $('mouvements').querySelector('[data-ralenti]')!.setAttribute('aria-pressed', String(ralenti < 1));
  mouvement = Object.keys(sujet.m)[0];
  tMouv = 0;
  choisir('mouvements', mouvement);
}
function bouger(nom: string): void {
  if (poseLa) passage = { pose: poseLa, k: 0 };
  mouvement = nom;
  tMouv = 0;
  choisir('mouvements', nom);
}
function vivreLabo(dt: number, t: number): void {
  const m = sujet.m[mouvement];
  const a0 = m.avance?.(tMouv) ?? 0;
  tMouv += dt;
  let v = (m.avance?.(tMouv) ?? 0) - a0;
  poseLa = m.pose(tMouv);
  if (passage) {
    passage.k += dt / 0.45;
    if (passage.k >= 1) passage = null;
    else { poseLa = melanger(passage.pose, poseLa, doux(passage.k)); v *= doux(passage.k); }
  }
  defile = (defile + v) % (4 * MAILLE);
  tapis.groupe.position.x = -defile;
  sujet.c!.maj(sujet.faire(poseLa as never, t));
}
const auLabo = () => labo.visible;
function aller(ou: string): void {
  labo.visible = ou === 'labo';
  monde.visible = !labo.visible;
  document.body.dataset.lieu = ou;
  choisir('lieux', ou);
  dire(document.body.dataset.style!);
  if (labo.visible) choisirSujet('humain');
  regarder(labo.visible ? 'humain' : 'paysage', true);
}

let leLion: Corps;
let eauC: Corps;
let feuC: Corps;
async function construire(): Promise<void> {
  const etapes: [string, () => void][] = [
    ['Le relief', () => {
      ciel();
      const a = new Pliage();
      a.tendre([[[0, 0, 0]], anneau([0, 0, 0], [0, 0, 1], 42, 42, 8, 1, 0.5)], (_, k) => (k % 2 ? 0xffe9c0 : 0xfff3d6), [true, false]);
      astre = new Corps(a, { mat: lueur, ombre: false, pli: E.loin });
      terrain();
      const m = new Pliage();
      for (const [x, z, h, r] of [[-250, -300, 95, 120], [-165, -345, 130, 120], [-95, -400, 118, 110], [-40, -350, 150, 105], [35, -430, 135, 125], [95, -370, 105, 95], [160, -330, 120, 110], [245, -290, 90, 120], [330, -230, 80, 110], [-340, -220, 85, 120]]) m.ajouter(montagne([x, -6, z], h, r, alea));
      ajouter(new Corps(m, { pli: E.loin, ombre: false }));
      eauC = ajouter(new Corps(eau(0), { pli: E.sol, ombre: false, grain: 0.05 }));
      courant = lignes(COURANT.length * 3, E.eau);
      lieu.add(courant);
      majCourant(0);
      herbes();
    }],
    ['Les arbres', () => {
      const planter = (x: number, z: number, h: number, parasol: boolean) => {
        const y = z > -20 && Math.abs(x) < 26 ? sol(x, z) : relief(x, z) - 0.3;
        return arbre(h, parasol, alea).placer(([a, b, c]) => [x + a, y + b, z + c]);
      };
      for (const [x, z, h, s] of [[7.6, -7.5, 5.4, true], [-12.6, -12, 6.2, false], [-14.8, -3, 4.6, false]] as const) ajouter(new Corps(planter(x, z, h, s), { transparent: true })).centre.set(x, 2, z);
      const plantes: [number, number][] = [];
      const bois = new Pliage();
      for (let i = 0; i < 1500 && plantes.length < 46; i++) {
        const z = -20 - alea() * 130;
        const x = (alea() - 0.5) * (40 - z * 1.25);
        const [lx, ll] = lit(z);
        const e = Math.abs(x - lx) - ll;
        const y = relief(x, z);
        const pente = Math.hypot(relief(x + 1, z) - y, relief(x, z + 1) - y);
        // Un arbre pousse où il trouve de l'eau et où la pente le tient.
        if (e < 3 || y > 20 || pente > 0.42 || alea() > 0.12 + 0.9 * Math.exp(-e / 13) || plantes.some(([a, b]) => Math.hypot(a - x, b - z) < 6.5)) continue;
        plantes.push([x, z]);
        bois.ajouter(planter(x, z, 3.6 + alea() * 3, e >= 13));
      }
      ajouter(new Corps(bois, { pli: E.loin }));
    }],
    ['Les animaux', () => {
      const F = FOULEES;
      leLion = marcher(new Ronde([-2.3, 3.3], 2.75, 1.7, 1.9), 0.95, F.lion.marche, 1, (cycle, s, t) => lion(allure4('lion', cycle, 0, t, s)));
      const paitre = (t: number, i: number) => 0.06 + 0.9 * doux(souffle(t * 0.25, i) * 3 + 0.4);
      poser((t, s) => gazelle(repos4('gazelle', t, s), 0.02 + 0.03 * Math.sin(t * 0.8)), -5.6, -3.1, 2.75);
      poser((t, s) => gazelle(repos4('gazelle', t, s), 0.96 + 0.05 * Math.sin(t * 0.5)), -1.5, -2.9, 3.5);
      poser((t, s) => gazelle(repos4('gazelle', t * 1.3, s), 0.85 + 0.12 * Math.sin(t * 0.7), false), -0.75, -1.9, 2.9, 0.6);
      poser((t, s) => gazelle(repos4('gazelle', t, s), paitre(t, 2)), 1.2, -7.2, 2.6);
      marcher(new Ronde([4.2, -6.2], 3, 1.6, 2), 0.75, F.gazelle.marche, 1, (cycle, s, t) => gazelle(allure4('gazelle', cycle, 0, t, s), 0.9 + 0.04 * Math.sin(cycle * 12.6)));
      poser((t) => criquet(criquetRepos(t), t), 11.1, 5.4, 0.35, 0.55);
      poser((t) => abeille(abeilleVol(t), t), 12.02, 5.35, 2.75, 0.5, 0.16);
      const T = new Pliage();
      T.ajouter(touffe(true), repere(11.62, 5.1, 0.3, 0.62));
      for (const [x, z, k] of [[12.5, 4.6, 0.8], [10.5, 4.5, 0.75], [11.3, 3.9, 0.7], [12.1, 3.4, 0.9], [13.2, 3.9, 0.8]]) T.ajouter(touffe(false), repere(x, z, x * 5, k));
      ajouter(new Corps(T, { transparent: true })).centre.set(11.6, 0.5, 5);
    }],
    ['Les humains', () => {
      FEU[1] = sol(FEU[0], FEU[2]);
      ajouter(new Corps(buches(), { transparent: true }));
      feuC = ajouter(new Corps(feu(0), { mat: lueur, ombre: false }));
      flammeLum.position.set(FEU[0], FEU[1] + 0.6, FEU[2]);
      poser((t, s) => humain(garde(t, s), GENS.chasseur), 2.15, 0.5, -0.35);
      ajouter(new Corps(lance().placer(repere(2.15, 0.5, -0.35)), { transparent: true }));
      poser((t) => humain(accroupi(t), GENS.mere), 2.72, 1.75, 0.18);
      poser((t) => humain(assis(t), GENS.ancien), 4.55, 1.35, 3.0);
      poser((t, s) => humain(salut(t, s), GENS.enfant), 5.35, 1.15, 3.35, 0.64);
      marcher(new Ronde([4.3, -2.6], 3.4, 1.1, 3), 1.2, FOULEE.marche, 0.97, (cycle, s) => humain(marche(cycle, 0, 0.94, s), GENS.marcheuse));
      poserMarcheur();
    }],
  ];
  etapes.push(['Le laboratoire', construireLabo]);
  for (const [nom, f] of etapes) {
    $('attente').textContent = `${nom}…`;
    await new Promise((r) => setTimeout(r, 20));
    f();
  }
  $('attente').remove();
}

/** Applique l'état du regard : tout est un fondu entre le papier sombre et le monde habillé. */
const D = new THREE.Vector3();
function eclairer(t: number): void {
  const { axiome: a, soir: s } = regard;
  const L = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), s);
  uAx.value = a;
  cielM.uniforms.soir.value = s;
  brume.color.copy(auLabo() ? L(0xcfd3c6, 0xb98a78) : L(0xc6d5d6, 0xc08f86)).lerp(PAPIER, a);
  [brume.near, brume.far] = auLabo() ? [7, 26] : [60, 640];
  scene.background = brume.color;
  soleil.color.copy(L(0xfff1d8, 0xffa463));
  soleil.intensity = 2.7 + (auLabo() ? -0.5 : 0.9) * s;
  D.copy(DIR.jour).lerp(DIR.soir, s).normalize();
  if (auLabo()) D.set(Math.abs(D.x) * 0.6, D.y, Math.abs(D.z) + 0.45).normalize();
  soleil.position.copy(D).multiplyScalar(70);
  // Au laboratoire, l'ombre est resserrée autour du sujet : elle gagne en netteté.
  const o = auLabo() ? 5 : 26;
  if (soleil.shadow.camera.right !== o) { Object.assign(soleil.shadow.camera, { left: -o, right: o, top: o * 0.85, bottom: -o * 0.85 }); soleil.shadow.camera.updateProjectionMatrix(); }
  soleil.castShadow = a < 0.98;
  hemi.color.copy(L(0xcfe0ee, 0x8d8cbc));
  hemi.groundColor.copy(L(0xb3a283, 0x94707a));
  hemi.intensity = 1.7 + 0.35 * s;
  majAstre(D);
  flammeLum.intensity = auLabo() ? 0 : (0.8 + 6 * s) * (1 - a) * (1 + 0.08 * Math.sin(t * 11) + 0.05 * Math.sin(t * 23));
  // L'encre est sombre sur les couleurs, claire sur le papier. Elle bascule vite, au milieu du fondu.
  const c = L(0x2b2623, 0x1c1621).lerp(TRAIT, pas(0.4, 0.62, a));
  for (const { m, e } of encres) {
    m.color.copy(c);
    m.opacity = e.hab + (e.ax - e.hab) * a;
    m.visible = m.opacity > 0.005;
  }
}

const TEXTES: Record<string, string> = {
  axiome: 'Que des traits : les plis de chaque corps, vus à travers, avec leurs os, leur poids et la réponse du sol. Plus loin, il ne reste que les plis visibles.',
  jour: 'Le même monde habillé. Chaque facette a une seule couleur\u00a0; son angle avec le Soleil la rend claire ou sombre.',
  soir: 'Le Soleil est bas : sa lumière traverse plus d’air, il n’en reste que l’orange. Les ombres s’allongent, le feu éclaire.',
};
const VUES: Record<string, { de: P3; vers: P3 }> = {
  paysage: { de: [0.6, 2.7, 12.6], vers: [0.1, 1.55, 0] },
  humains: { de: [3.6, 1.8, 8.3], vers: [3.75, 1.12, 1.4] },
  lion: { de: [0.5, 1.0, 4.4], vers: [0, 0.68, 0] },
  gazelles: { de: [-1.6, 1.35, 2.6], vers: [-1.6, 0.7, -2.8] },
  insectes: { de: [11.5, 1.2, 7.6], vers: [11.5, 1.04, 5.2] },
};
let vue = 'paysage';
const suivi = new THREE.Vector3();
let vol: { a: THREE.Vector3; c: THREE.Vector3; t: number } | null = null;
const immobile = matchMedia('(prefers-reduced-motion: reduce)').matches;
function but(): { de: THREE.Vector3; vers: THREE.Vector3 } {
  const v = auLabo() ? sujet : VUES[vue];
  const [de, vers] = [new THREE.Vector3(...v.de), new THREE.Vector3(...v.vers)];
  // Écran étroit : on recule pour garder tout le sujet.
  de.sub(vers).multiplyScalar(Math.max(1, 1.45 / camera.aspect)).add(vers);
  // Écran bas (téléphone couché) : les boutons couvrent le bas de l'image ; on recule et on remonte le sujet.
  if (auLabo() && innerHeight < 500) { const h = de.distanceTo(vers) * 0.1; de.sub(vers).multiplyScalar(1.22).add(vers); de.y -= h; vers.y -= h; }
  if (vue === 'lion' && !auLabo()) for (const q of [de, vers]) { q.x += leLion.centre.x; q.z += leLion.centre.z; }
  return { de, vers };
}
const choisir = (g: string, nom: string) => document.querySelectorAll<HTMLElement>(`#${g} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === nom)));
function regarder(nom: string, vite = false): void {
  vue = nom;
  document.body.dataset.vue = nom;
  suivi.copy(leLion.centre);
  vol = { a: camera.position.clone(), c: orbite.target.clone(), t: vite || immobile ? 1 : 0 };
  choisir(auLabo() ? 'sujets' : 'vues', nom);
}
function appliquer(nom: string, vite = false): void {
  if (nom === 'axiome') vise.axiome = 1;
  else Object.assign(vise, { axiome: 0, soir: nom === 'soir' ? 1 : 0 });
  if (vite || immobile) Object.assign(regard, vise);
  dire(nom);
}
function dire(nom: string): void {
  choisir('styles', nom);
  $('legende').textContent = auLabo() ? 'Un être à la fois. Le sol défile à la vitesse exacte de ses pas. Glisser pour tourner autour, pincer pour s’approcher.' : TEXTES[nom];
  document.body.dataset.style = nom;
}

function redimensionner(): void {
  rendu.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  for (const { m } of encres) m.resolution.set(innerWidth, innerHeight);
}
const curseur = $('fondu') as HTMLInputElement;
$('styles').onclick = (e) => { const v = (e.target as HTMLElement).dataset.v; if (v) appliquer(v); };
$('vues').onclick = (e) => { const v = (e.target as HTMLElement).dataset.v; if (v) regarder(v); };
$('lieux').onclick = (e) => { const v = (e.target as HTMLElement).dataset.v; if (v) aller(v); };
$('sujets').onclick = (e) => { const v = (e.target as HTMLElement).dataset.v; if (v) { choisirSujet(v); regarder(v); } };
$('mouvements').onclick = (e) => {
  const b = e.target as HTMLElement;
  if (b.dataset.v) bouger(b.dataset.v);
  else if ('ralenti' in b.dataset) { ralenti = ralenti < 1 ? 1 : 0.25; b.setAttribute('aria-pressed', String(ralenti < 1)); }
};
curseur.oninput = () => {
  regard.axiome = vise.axiome = Number(curseur.value) / 100;
  dire(vise.axiome > 0.5 ? 'axiome' : vise.soir > 0.5 ? 'soir' : 'jour');
};
orbite.addEventListener('start', () => { vol = null; });

void construire().then(() => {
  redimensionner();
  addEventListener('resize', () => { redimensionner(); regarder(vue, true); });
  appliquer('jour', true);
  aller('savane');
  let avant = performance.now();
  let t = 0;
  let calcul = 0;
  let image = 0;
  const champ = new THREE.Frustum();
  rendu.setAnimationLoop((ms: number) => {
    const dt = Math.min(0.05, Math.max(0, (ms - avant) / 1000));
    avant = ms;
    if (!immobile) t += dt;
    for (const k of ['axiome', 'soir'] as const) { const d = vise[k] - regard[k]; regard[k] += Math.sign(d) * Math.min(Math.abs(d), dt / 1.4); }
    if (document.activeElement !== curseur) curseur.value = String(Math.round(regard.axiome * 100));
    const c0 = performance.now();
    if (auLabo()) vivreLabo((immobile ? 0 : dt) * ralenti, t);
    else {
      image++;
      // On ne recalcule que ce qui est à l'écran, et une image sur deux ou trois au-delà de 7 et 14 m.
      champ.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      vivants.forEach(({ c, f }, i) => {
        const d = c.centre.distanceTo(camera.position);
        const pasDe = d < 7 ? 1 : d < 14 ? 2 : 3;
        if (d < 40 && (i + image) % pasDe === 0 && (c === leLion || champ.intersectsSphere(new THREE.Sphere(c.centre, 1.8)))) c.maj(f(t));
      });
      eauC.maj(eau(t));
      feuC.maj(feu(t));
      majCourant(immobile ? 0 : dt);
    }
    calcul += (performance.now() - c0 - calcul) * 0.05;
    if (vol) {
      vol.t = Math.min(1, vol.t + dt / 1.3);
      const k = vol.t * vol.t * (3 - 2 * vol.t);
      const b = but();
      camera.position.lerpVectors(vol.a, b.de, k);
      orbite.target.lerpVectors(vol.c, b.vers, k);
      if (vol.t >= 1) vol = null;
    } else if (vue === 'lion' && !auLabo()) {
      const d = leLion.centre.clone().sub(suivi).setY(0);
      camera.position.add(d);
      orbite.target.add(d);
    }
    suivi.copy(leLion.centre);
    orbite.update();
    camera.position.y = Math.max(camera.position.y, (auLabo() ? 0 : sol(camera.position.x, camera.position.z) + 0.15) + 0.1);
    eclairer(t);
    if (auLabo()) { sujet.c!.limiter(); tapis.limiter(); } else for (const c of corps) c.limiter();
    tete.quaternion.copy(camera.quaternion);
    rendu.render(scene, camera);
  });
  (window as unknown as { __planche: unknown }).__planche = { appliquer, regarder, aller, choisirSujet, bouger, regard, temps: (x: number) => { tMouv = x; ralenti = 0; }, vise, camera, orbite, mesure: () => ({ calcul, triangles: rendu.info.render.triangles, appels: rendu.info.render.calls }) };
});
