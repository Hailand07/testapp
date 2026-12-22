import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { attitude, CORPS, SEGMENTS, squelette } from '../marcheur/pose';
import { surface, type P3 } from './enveloppe';
import { abeille, ACCROUPI, arbre, ASSIS, criquet, DEBOUT, gazelle, humain, LANCE, lion, touffe, type Allure, type Etre } from './etres';

/** La planche de style : une même scène, trois écritures. Sert à choisir avec le fondateur, pas à jouer. */
const $ = (id: string) => document.getElementById(id)!;
let graine = 7;
const alea = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;

// --- Les trois styles ---
interface Style {
  trait: number; traitA: number; sol: number; ciel: number[]; brume: number; soleil: number; force: number; ambiance: number; cielAmb: number; solAmb: number; dir: P3; feu: number; clair: boolean; texte: string;
}
const STYLES: Record<string, Style> = {
  trait: { trait: 0xb9bbbd, traitA: 0.8, sol: 0x242528, ciel: [0x242528], brume: 0x242528, soleil: 0xffffff, force: 0, ambiance: 1, cielAmb: 0xffffff, solAmb: 0xffffff, dir: [-0.5, 0.6, 0.45], feu: 0, clair: false, texte: 'Trait seul. La forme se lit par les contours, les courbes de niveau et les hachures. Aucune couleur.' },
  aplats: { trait: 0x2b2623, traitA: 0.85, sol: 0, ciel: [0x7fa9c4, 0x93b7cc, 0xa9c5d2, 0xbfd2d6, 0xd3ddd6], brume: 0xc3d2d2, soleil: 0xfff3dc, force: 1.75, ambiance: 1.25, cielAmb: 0xd6e6f2, solAmb: 0x9c8a6c, dir: [-0.62, 0.62, 0.42], feu: 0.9, clair: true, texte: 'Trait et aplats. Chaque couleur a sa cause : la chlorophylle, l’eau, la terre, l’air qui diffuse le bleu.' },
  soir: { trait: 0x1c1621, traitA: 0.85, sol: 0, ciel: [0x3d4468, 0x5f5a7c, 0x8c6d83, 0xbd8580, 0xdf9f78, 0xefb97c], brume: 0xb98a86, soleil: 0xffa866, force: 1.45, ambiance: 1.0, cielAmb: 0x8c8cb8, solAmb: 0x7a5a5c, dir: [-0.86, 0.17, -0.2], feu: 6, clair: true, texte: 'Trait, aplats et lumière du soir. Le soleil bas traverse plus d’air : il ne reste que l’orange. Les ombres s’allongent, le feu éclaire.' },
};
let style = STYLES.aplats;

const rendu = new THREE.WebGLRenderer({ canvas: $('toile') as HTMLCanvasElement, antialias: true });
rendu.setPixelRatio(Math.min(2, devicePixelRatio));
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 60, 620);
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 1500);
const orbite = new OrbitControls(camera, rendu.domElement);
orbite.enableDamping = true;
orbite.enablePan = false;
orbite.maxPolarAngle = 1.53;
// Le décor n’existe que devant : on tourne largement autour, sans passer derrière lui.
orbite.minAzimuthAngle = -1.25;
orbite.maxAzimuthAngle = 1.25;

const soleil = new THREE.DirectionalLight(0xffffff, 1);
soleil.castShadow = true;
soleil.shadow.mapSize.set(2048, 2048);
Object.assign(soleil.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 160 });
soleil.shadow.bias = -0.0006;
soleil.shadow.normalBias = 0.03;
const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
const flammeLum = new THREE.PointLight(0xff8a3c, 0, 9, 1.6);
scene.add(soleil, soleil.target, hemi, flammeLum);

// --- Matières : deux tons francs (éclairé, ombre), jamais de dégradé ---
const tons = new THREE.DataTexture(new Uint8Array([0, 0, 255, 255]), 4, 1, THREE.RedFormat);
tons.minFilter = tons.magFilter = THREE.NearestFilter;
tons.needsUpdate = true;
const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: tons });
/** La matière d'une robe : ses zones, chacune en aplat au bord net. */
function robe(zones: [string, number][]): THREE.MeshToonMaterial {
  const m = toon.clone();
  const v = (c: number) => { const k = new THREE.Color(c); return `vec3(${[k.r, k.g, k.b].map((x) => x.toFixed(5)).join(', ')})`; };
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCorps;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCorps = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCorps;').replace('#include <color_fragment>', `#include <color_fragment>\nvec3 p = vCorps;\n${zones.map(([c, k]) => `if (${c}) diffuseColor.rgb = ${v(k)};`).join('\n')}`);
  };
  m.customProgramCacheKey = () => JSON.stringify(zones);
  return m;
}
const uni = new THREE.MeshBasicMaterial({ color: 0x242528 });
const contour = new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true,
  uniforms: { taille: { value: new THREE.Vector2(1, 1) }, couleur: { value: new THREE.Color() }, brume: { value: new THREE.Color() }, a: { value: 1 }, px: { value: 1.15 } },
  vertexShader: `uniform vec2 taille; uniform float px; varying float vD;
    void main() { vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = mat3(projectionMatrix * modelViewMatrix) * normal; p.xy += normalize(n.xy + 1e-6) * px * 2.0 / taille * p.w; p.z += 0.00002 * p.w; vD = p.w; gl_Position = p; }`,
  fragmentShader: `uniform vec3 couleur; uniform vec3 brume; uniform float a; varying float vD;
    void main() { gl_FragColor = vec4(mix(couleur, brume, clamp((vD - 60.0) / 560.0, 0.0, 1.0)), 1.0); 
    #include <colorspace_fragment>
    }`,
});
contour.transparent = false;

const lignes: LineMaterial[] = [];
function traits(points: number[], o: { alpha?: number; px?: number; couleur?: number; devant?: boolean } = {}): LineSegments2 {
  const g = new LineSegmentsGeometry();
  g.setPositions(points);
  const m = new LineMaterial({ linewidth: o.px ?? 1.1, transparent: true, fog: true, depthTest: !o.devant });
  m.userData = { alpha: o.alpha ?? 1, couleur: o.couleur };
  lignes.push(m);
  const l = new LineSegments2(g, m);
  l.frustumCulled = false;
  l.renderOrder = o.devant ? 9 : 3;
  return l;
}

const pleins: THREE.Mesh[] = [];
const squelettes: THREE.Object3D[] = [];
const cacheRobe = new Map<Etre, THREE.Material[]>();
const cacheGeo = new Map<Etre, THREE.BufferGeometry[]>();
function poser(e: Etre, x: number, z: number, cap: number, k = 1, dy = 0): THREE.Group {
  let geos = cacheGeo.get(e);
  if (!geos) cacheGeo.set(e, (geos = e.pieces.map(surface)));
  if (!cacheRobe.has(e)) cacheRobe.set(e, e.pieces.map((p) => (p.robe ? robe(p.robe) : toon)));
  const g = new THREE.Group();
  geos.forEach((geo, i) => {
    const m = new THREE.Mesh(geo, toon);
    m.castShadow = m.receiveShadow = true;
    // Les yeux et le museau restent à l'encre, même en trait seul.
    m.userData.toon = cacheRobe.get(e)![i];
    m.userData.encre = !!e.pieces[i].sansTrait;
    pleins.push(m);
    g.add(m);
    if (!e.pieces[i].sansTrait) g.add(new THREE.Mesh(geo, contour));
  });
  if (e.nom !== 'Arbre') {
    const s = traits(e.os.flatMap((o) => [...o.a, ...o.b]), { devant: true, px: 1.6, couleur: 0xf3ece0 });
    const art = traits(e.os.flatMap((o) => { const r = 0.011 / k ** 0.5; const [X, Y, Z] = o.b; return [X - r, Y, Z, X, Y + r, Z, X, Y + r, Z, X + r, Y, Z, X + r, Y, Z, X, Y - r, Z, X, Y - r, Z, X - r, Y, Z]; }), { devant: true, couleur: 0xf3ece0 });
    s.visible = art.visible = false;
    squelettes.push(s, art);
    g.add(s, art);
  }
  g.position.set(x, hauteur(x, z) + dy, z);
  g.rotation.y = cap;
  g.scale.setScalar(k);
  scene.add(g);
  return g;
}

// --- Le terrain : bosses larges et fines superposées, et une rivière qui a creusé son lit ---
const h2 = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function bruit(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * t * (t * (t * 6 - 15) + 10));
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v - 0.5;
}
const pas = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lit = (z: number) => { const d = -z; return -9.5 + 9 * pas(4, 24, d) - 13 * pas(26, 62, d) + 30 * pas(60, 130, d) - 26 * pas(130, 250, d); };
const largeur = (z: number) => 1.7 + 0.012 * Math.max(0, -z);
function hauteur(x: number, z: number): number {
  const d = Math.hypot(x, z);
  const g = (cx: number, cz: number, sx: number, sz: number) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - (z - cz) ** 2 / (2 * sz * sz));
  let y = 0.35 + 0.7 * bruit(x / 14 + 3, z / 14) + 0.16 * bruit(x / 3.1, z / 3.1);
  y += g(52, -112, 26, 24) * (34 + 16 * bruit(x / 17, z / 17)) + g(-72, -150, 38, 30) * (24 + 14 * bruit(x / 19, z / 19));
  let m = 0;
  if (d > 230) {
    let [a, f] = [1, 1 / 130];
    for (let i = 0; i < 5; i++) { m += a * (0.5 - Math.abs(bruit(x * f + 9, z * f + 4)) * 2 * 0.9); a *= 0.5; f *= 2.05; }
    m = Math.max(0, m) * 118 * pas(230, 430, d);
  }
  y += m;
  const e = Math.abs(x - lit(z));
  const L = largeur(z);
  return d > 300 ? y : -0.75 + (y + 0.75) * pas(L * 0.55, L + 3.2 + d * 0.03, e);
}
const EAU = -0.1;
const pente = (x: number, z: number, e = 0.6): [number, number] => [(hauteur(x + e, z) - hauteur(x - e, z)) / (2 * e), (hauteur(x, z + e) - hauteur(x, z - e)) / (2 * e)];

function terrain(): void {
  const [A, R] = [520, 330];
  const pos = new Float32Array((A + 1) * (R + 1) * 3);
  const humide = new Float32Array((A + 1) * (R + 1));
  const [cx, cz] = [0, 27];
  for (let j = 0; j <= R; j++) {
    const r = 1.2 * (760 / 1.2) ** (j / R);
    for (let i = 0; i <= A; i++) {
      const an = -Math.PI / 2 + ((i / A) - 0.5) * 2.7;
      const [x, z] = [cx + Math.cos(an) * r, cz + Math.sin(an) * r];
      const k = j * (A + 1) + i;
      const y = hauteur(x, z);
      pos.set([x, y, z], k * 3);
      // L'eau du sol : beaucoup près de la rivière, moins en montant.
      humide[k] = Math.exp(-Math.abs(x - lit(z)) / (15 + 0.12 * r)) + 0.55 * bruit(x / 11, z / 11) - y * 0.004;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('humide', new THREE.BufferAttribute(humide, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.MeshToonMaterial({ gradientMap: tons });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, solU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float humide; varying float vH; varying vec3 vM; varying float vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = humide; vM = position; vP = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vH; varying vec3 vM; varying float vP; uniform vec3 encre; uniform float encreA; uniform vec3 uniC; uniform float couleurs;
      float niveau(float pas) { float f = vM.y / pas; float w = fwidth(f); float d = abs(fract(f - 0.5) - 0.5) / max(w, 1e-5); return (1.0 - smoothstep(0.25, 1.15, d)) * (1.0 - smoothstep(0.16, 0.42, w)); }`)
      .replace('#include <color_fragment>', `
        vec3 c = vec3(0.60, 0.46, 0.25);
        c = mix(c, vec3(0.46, 0.43, 0.19), step(0.22, vH));
        c = mix(c, vec3(0.30, 0.36, 0.15), step(0.55, vH));
        c = mix(c, vec3(0.50, 0.37, 0.24), step(vM.y, 0.12) * step(-0.12, vM.y) * step(-40.0, vM.z));
        c = mix(c, vec3(0.40, 0.33, 0.27), step(vP, 0.80) * step(6.0, vM.y));
        c = mix(c, vec3(0.86, 0.88, 0.90), step(62.0 + 16.0 * (1.0 - vP), vM.y));
        diffuseColor.rgb = c;`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(uniC, outgoingLight, couleurs);
        float n = max(max(niveau(0.5) * (1.0 - smoothstep(25.0, 60.0, length(vViewPosition))) * 0.42, niveau(4.0) * 0.55), niveau(20.0) * 0.8);
        outgoingLight = mix(outgoingLight, encre, n * encreA);
        #include <opaque_fragment>`);
  };
  const sol = new THREE.Mesh(geo, m);
  sol.receiveShadow = true;
  scene.add(sol);
}
const solU = { encre: { value: new THREE.Color() }, encreA: { value: 0.6 }, uniC: { value: new THREE.Color() }, couleurs: { value: 1 } };

const eauM = new THREE.MeshToonMaterial({ color: 0x5c8a99, gradientMap: tons });
function eau(): void {
  const p: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= 200; i++) {
    const z = 26 - (i / 200) ** 1.6 * 313;
    const l = largeur(z) + 3 + -z * 0.02;
    p.push(lit(z) - l, EAU, z, lit(z) + l, EAU, z);
    if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, eauM);
  m.receiveShadow = true;
  scene.add(m);
}
/** Le courant : des traits qui descendent la rivière, plus rapides au milieu. */
const COURANT = Array.from({ length: 95 }, () => ({ u: (alea() - 0.5) * 1.75, z: 11 - alea() ** 1.5 * 100, l: 0.5 + alea() * 1.6 }));
let courant: LineSegments2;
function majCourant(dt: number): void {
  const pts: number[] = [];
  for (const c of COURANT) {
    c.z += dt * 0.9 * (1.15 - Math.abs(c.u) * 0.7);
    if (c.z > 12) c.z = -90;
    const l = c.l * (1 - c.z * 0.02);
    const X = (z: number) => lit(z) + c.u * largeur(z) + 0.05 * Math.sin(z * 2.2 + c.u * 9);
    for (let i = 0; i < 4; i++) { const [a, b] = [c.z - (l * i) / 4, c.z - (l * (i + 1)) / 4]; pts.push(X(a), EAU + 0.012, a, X(b), EAU + 0.012, b); }
  }
  const g = courant.geometry as LineSegmentsGeometry;
  const at = g.attributes.instanceStart as THREE.InterleavedBufferAttribute | undefined;
  if (at) { (at.data.array as Float32Array).set(pts); at.data.needsUpdate = true; } else g.setPositions(pts);
}

function hachuresEtHerbe(): void {
  // Hachures : dans le sens de la pente, là où elle est forte, comme sur une carte dessinée.
  const p: number[] = [];
  for (let i = 0; i < 15000; i++) {
    const an = (alea() - 0.5) * 1.5;
    const r = 60 + alea() ** 1.4 * 520;
    const [x, z] = [Math.sin(an) * r, 14 - Math.cos(an) * r];
    const [gx, gz] = pente(x, z, 1.2);
    const g = Math.hypot(gx, gz);
    // Seulement le versant à l'ombre (soleil à gauche).
    if (g < 0.42 || gx > -0.12 || alea() > (g - 0.35) * 1.5) continue;
    const l = (0.012 * r + 0.6) * (0.6 + alea());
    let [a, b] = [x, z];
    for (let s = 0; s < 3; s++) {
      const [qx, qz] = pente(a, b, 1.2);
      const q = Math.hypot(qx, qz) || 1;
      const [c, d] = [a - (qx / q) * (l / 3), b - (qz / q) * (l / 3)];
      const e = 0.05 + r * 0.0009;
      p.push(a, hauteur(a, b) + e, b, c, hauteur(c, d) + e, d);
      [a, b] = [c, d];
    }
  }
  scene.add(traits(p, { alpha: 0.5, px: 0.9 }));
  const q: number[] = [];
  for (let i = 0; i < 1500; i++) {
    const z = 10 - alea() ** 1.5 * 60;
    const x = (alea() - 0.5) * (22 + -z * 1.1);
    const y = hauteur(x, z);
    if (y < 0.02 || Math.hypot(x - 3.6, z - 1.6) < 1.9) continue;
    const pres = Math.abs(x - lit(z)) < 6;
    const h = (pres ? 0.34 : 0.2) * (0.6 + alea());
    for (let b = 0; b < 4; b++) {
      const [ox, vx] = [(alea() - 0.5) * 0.12, (alea() - 0.35) * 0.16];
      q.push(x + ox, y, z, x + ox + vx * 0.35, y + h * 0.6, z, x + ox + vx * 0.35, y + h * 0.6, z, x + ox + vx, y + h, z);
    }
  }
  scene.add(traits(q, { alpha: 0.6, px: 0.9 }));
}

// --- Le ciel : des bandes franches, comme des papiers découpés ---
const cielM = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false,
  uniforms: { c: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, n: { value: 1 }, soleil: { value: new THREE.Vector3() }, astre: { value: new THREE.Color() }, vu: { value: 0 } },
  vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 v; uniform vec3 c[6]; uniform float n; uniform vec3 soleil; uniform vec3 astre; uniform float vu;
    void main() { vec3 d = normalize(v); float h = d.y + 0.012 * sin(atan(d.x, d.z) * 7.0) + 0.006 * sin(atan(d.x, d.z) * 17.0); float k = n - 1.0 - clamp(floor(h / 0.068), 0.0, n - 1.0);
      vec3 o = c[0]; for (int i = 1; i < 6; i++) o = mix(o, c[i], step(float(i) - 0.5, k)); float a = acos(clamp(dot(d, soleil), -1.0, 1.0));
      o = mix(o, astre, vu * (1.0 - smoothstep(0.048, 0.0495, a))); gl_FragColor = vec4(o, 1.0);
      #include <colorspace_fragment>
    }`,
});
const ciel = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), cielM);
ciel.renderOrder = -9;
ciel.frustumCulled = false;
scene.add(ciel);

// --- Le feu : sa couleur vient de sa chaleur ---
const flammes: { m: THREE.Mesh; f: number }[] = [];
const FEU: P3 = [3.55, 0, 1.55];
function feu(): void {
  const y = hauteur(FEU[0], FEU[2]);
  const buche = (a: number): Etre => ({ nom: 'Arbre', os: [], pieces: [{ os: [{ a: [Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.34], b: [-Math.cos(a) * 0.05, 0.17, -Math.sin(a) * 0.05], ra: 0.05, rb: 0.042 }], couleur: 0x4d3727, maille: 0.014 }] });
  for (const a of [0.2, 1.4, 2.7, 3.9, 5.2]) poser(buche(a), FEU[0], FEU[2], 0);
  const forme = (l: number, h: number) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(l, 0, l * 1.05, h * 0.42, l * 0.28, h * 0.66); s.bezierCurveTo(l * 0.1, h * 0.76, l * 0.12, h * 0.9, 0.02, h); s.bezierCurveTo(-l * 0.1, h * 0.8, -l * 0.95, h * 0.55, -l * 0.92, h * 0.26); s.bezierCurveTo(-l * 0.9, 0.02, -l * 0.4, 0, 0, 0); return s; };
  for (const [l, h, c, z] of [[0.2, 0.68, 0xd9622b, 0], [0.135, 0.46, 0xefa03c, 0.02], [0.075, 0.27, 0xfbe3a0, 0.04]] as const) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(forme(l, h), 14), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false }));
    m.position.set(FEU[0], y + 0.09, FEU[2] + z);
    m.userData.feu = c;
    scene.add(m);
    flammes.push({ m, f: 5 + l * 20 });
  }
  flammeLum.position.set(FEU[0], y + 0.6, FEU[2]);
}

// --- Le Marcheur, lui, reste un bonhomme bâton : ce n'est pas un être de la nature ---
let marcheur: LineSegments2;
let tete: LineSegments2;
const MARCHEUR: P3 = [6.35, 0, 1.9];
function poserMarcheur(): void {
  const s = squelette(attitude('marche', 0.9, 0));
  marcheur = traits(SEGMENTS.flatMap(([a, b]) => [...s[a], ...s[b]]), { px: 1.5 });
  const c: number[] = [];
  for (let i = 0; i < 28; i++) for (const k of [i, i + 1]) c.push(Math.cos((k / 28) * 6.2832) * CORPS.tete, Math.sin((k / 28) * 6.2832) * CORPS.tete, 0);
  tete = traits(c, { px: 1.5 });
  const y = hauteur(MARCHEUR[0], MARCHEUR[2]);
  marcheur.position.set(MARCHEUR[0], y, MARCHEUR[2]);
  marcheur.rotation.y = -1.1;
  tete.position.set(...s.tete).applyEuler(marcheur.rotation).add(marcheur.position);
  scene.add(marcheur, tete);
}

// --- Les vues ---
const VUES: Record<string, { de: P3; vers: P3; texte: string }> = {
  paysage: { de: [0.6, 2.7, 12.6], vers: [0.1, 1.55, 0], texte: '' },
  humains: { de: [3.6, 1.8, 8.3], vers: [3.75, 1.12, 1.4], texte: 'Des corps pleins, de la peau, des cheveux, des vêtements de peau, un âge. Le bonhomme bâton, à droite, c’est toi, le Marcheur.' },
  lion: { de: [-2.6, 1.35, 7.4], vers: [-3.3, 0.74, 3.2], texte: 'Le poids se lit sur la forme : poitrail large, pattes épaisses, démarche lourde.' },
  gazelles: { de: [-1.4, 1.25, 1.7], vers: [-1.95, 0.55, -2.4], texte: 'Des os fins pour courir. Le petit est le même corps, en plus jeune : pas encore de cornes.' },
  insectes: { de: [11.5, 1.2, 7.6], vers: [11.5, 0.93, 5.2], texte: 'Vus de très près, un criquet et une abeille, avec les mêmes traits que le reste.' },
};

const PEAU = [0x6d4630, 0x7d5237, 0x5e3b29, 0x8a5c3e];
const gens: Record<string, Allure> = {
  chasseur: { peau: PEAU[0], cheveux: 0x1f1815, habit: 0xa67a4c, coiffure: 'courte', barbe: true, ourlet: 0.66, carrure: 1.08 },
  mere: { peau: PEAU[1], cheveux: 0x241a16, habit: 0xb58a5c, coiffure: 'longue', carrure: 0.92 },
  ancien: { peau: PEAU[2], cheveux: 0xb9b2a6, habit: 0x7c5f45, coiffure: 'courte', barbe: true },
  enfant: { peau: PEAU[3], cheveux: 0x241a16, habit: 0xc29a68, coiffure: 'boule', ourlet: 0.6, carrure: 0.9 },
};

async function construire(): Promise<void> {
  const etapes: [string, () => void][] = [
    ['Le relief', () => { terrain(); eau(); courant = traits(new Array<number>(COURANT.length * 24).fill(0), { alpha: 0.75, px: 1 }); scene.add(courant); majCourant(0); hachuresEtHerbe(); }],
    ['Les arbres', () => {
      poser(arbre(5.4, true, alea), 7.6, -7.5, 0.4);
      const [p, q] = [arbre(5, true, alea), arbre(6, false, alea)];
      poser(q, -11.5, -13, 1);
      const plantes: [number, number][] = [];
      for (let i = 0, n = 0; i < 1500 && n < 48; i++) {
        const z = -20 - alea() * 130;
        const x = (alea() - 0.5) * (40 - z * 1.25);
        const e = Math.abs(x - lit(z));
        const y = hauteur(x, z);
        const [gx, gz] = pente(x, z);
        // Un arbre pousse où il trouve de l'eau et où la pente le tient.
        if (e < largeur(z) + 3.5 || y > 22 || Math.hypot(gx, gz) > 0.42 || alea() > 0.12 + 0.9 * Math.exp(-e / 13)) continue;
        if (plantes.some(([a, b]) => Math.hypot(a - x, b - z) < 6.5)) continue;
        plantes.push([x, z]);
        poser(e < 13 ? q : p, x, z, alea() * 6, 0.6 + alea() * 0.7);
        n++;
      }
    }],
    ['Les animaux', () => {
      poser(lion(), -3.55, 3.2, 0.25);
      poser(gazelle('boit'), -2.75, -2.3, 2.7);
      const g = gazelle();
      poser(g, -1.45, -2.9, 3.5);
      poser(gazelle('haute', false), -0.75, -1.9, 2.9, 0.6);
      poser(g, 1.7, -8.5, 0.6);
      poser(g, 0.4, -10, 2.6);
      poser(criquet(), 11.1, 5.4, 0.35, 0.55);
      poser(abeille(), 12.02, 5.35, 2.75, 0.42, 0.46);
      const [f, t] = [touffe(true), touffe(false)];
      poser(f, 11.62, 5.1, 0.3, 0.62);
      for (const [x, z, k] of [[12.5, 4.6, 0.8], [10.5, 4.5, 0.75], [11.3, 3.9, 0.7], [12.1, 3.4, 0.9], [13.2, 3.9, 0.8]]) poser(t, x, z, x * 5, k);
    }],
    ['Les humains', () => {
      feu();
      const ch = poser(humain(LANCE, gens.chasseur), 2.15, 0.5, -0.35);
      const lance: Etre = { nom: 'Arbre', os: [], pieces: [{ os: [{ a: [0.33, 0.04, 0.29], b: [0.31, 2.02, 0.29], ra: 0.014, rb: 0.012 }], couleur: 0x8a6a48, maille: 0.0085 }, { os: [{ a: [0.31, 2.02, 0.29], b: [0.31, 2.2, 0.29], ra: 0.034, rb: 0.004 }], couleur: 0x8d9091, maille: 0.0085 }] };
      const l = poser(lance, 0, 0, 0);
      l.position.set(0, 0, 0);
      ch.add(l);
      poser(humain(ACCROUPI, gens.mere), 2.75, 1.75, 0.18);
      poser(humain(ASSIS, gens.ancien), 4.5, 1.35, 3.0);
      poser(humain({ ...DEBOUT, coudes: [[0.1, 1.13, 0.25], [-0.02, 1.08, -0.26]], mains: [[0.33, 1.16, 0.2], [0.1, 0.88, -0.26]] }, gens.enfant), 5.35, 1.15, 3.35, 0.64);
      poserMarcheur();
    }],
  ];
  for (const [nom, f] of etapes) {
    $('attente').textContent = `${nom}…`;
    await new Promise((r) => setTimeout(r, 20));
    f();
  }
  $('attente').remove();
}

function appliquer(nom: string): void {
  style = STYLES[nom];
  const plat = nom === 'trait';
  uni.color.set(style.sol);
  for (const m of pleins) m.material = plat && !m.userData.encre ? uni : plat ? encreM : m.userData.toon;
  encreM.color.set(style.trait);
  for (const f of flammes) (f.m.material as THREE.MeshBasicMaterial).color.set(plat ? style.sol : f.m.userData.feu);
  if (plat && flammes[0]) (flammes[1].m.material as THREE.MeshBasicMaterial).color.set(0x55575a), (flammes[2].m.material as THREE.MeshBasicMaterial).color.set(0x9a9c9e);
  eauM.color.set(nom === 'soir' ? 0x8a7f97 : 0x4f8294);
  contour.uniforms.couleur.value.set(style.trait);
  contour.uniforms.brume.value.set(style.brume);
  (scene.fog as THREE.Fog).color.set(style.brume);
  for (const m of lignes) { m.color.set(m.userData.couleur ?? style.trait); m.opacity = style.traitA * m.userData.alpha; }
  solU.encre.value.set(style.trait);
  solU.encreA.value = plat ? 0.75 : 0.6;
  solU.uniC.value.set(style.sol);
  solU.couleurs.value = plat ? 0 : 1;
  eauPlate(plat);
  soleil.color.set(style.soleil);
  soleil.intensity = style.force;
  soleil.position.set(...style.dir).normalize().multiplyScalar(70);
  soleil.castShadow = !plat;
  hemi.color.set(style.cielAmb);
  hemi.groundColor.set(style.solAmb);
  hemi.intensity = style.ambiance;
  const u = cielM.uniforms;
  u.n.value = style.ciel.length;
  (u.c.value as THREE.Color[]).forEach((c, i) => c.set(style.ciel[Math.min(i, style.ciel.length - 1)]));
  // Le disque est là d'où vient la lumière : on le trouve en tournant la vue.
  (u.soleil.value as THREE.Vector3).set(...style.dir).normalize();
  (u.astre.value as THREE.Color).set(nom === 'soir' ? 0xffe2b0 : 0xfff8e6);
  u.vu.value = plat ? 0 : 1;
  document.body.dataset.style = nom;
  choisir('styles', nom);
  legende();
}
const encreM = new THREE.MeshBasicMaterial();
/** En trait seul, l'eau prend exactement la teinte du papier. */
function eauPlate(oui: boolean): void {
  eauM.emissive.set(oui ? style.sol : 0x000000);
  if (oui) eauM.color.set(0x000000);
}

let vue = 'paysage';
let vol: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; d: THREE.Vector3; t: number } | null = null;
function regarder(nom: string, vite = false): void {
  vue = nom;
  const v = VUES[nom];
  const vers = new THREE.Vector3(...v.vers);
  const de = new THREE.Vector3(...v.de);
  // Écran étroit : on recule pour garder tout le sujet.
  const recul = Math.max(1, 1.45 / camera.aspect);
  de.sub(vers).multiplyScalar(recul).add(vers);
  vol = { a: camera.position.clone(), b: de, c: orbite.target.clone(), d: vers, t: vite || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0 };
  choisir('vues', nom);
  legende();
}
const legende = () => { $('legende').textContent = vue === 'paysage' ? style.texte : VUES[vue].texte; };
const choisir = (g: string, nom: string) => document.querySelectorAll<HTMLElement>(`#${g} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === nom)));

function redimensionner(): void {
  rendu.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  contour.uniforms.taille.value.set(innerWidth, innerHeight);
  for (const m of lignes) m.resolution.set(innerWidth, innerHeight);
}

$('styles').onclick = (e) => { const v = (e.target as HTMLElement).dataset.v; if (v) appliquer(v); };
$('vues').onclick = (e) => { const v = (e.target as HTMLElement).dataset.v; if (v) regarder(v); };
$('os').onclick = () => montrerOs(!squelettes[0]?.visible);
function montrerOs(oui: boolean): void {
  for (const s of squelettes) s.visible = oui;
  $('os').setAttribute('aria-pressed', String(oui));
}
orbite.addEventListener('start', () => { vol = null; });

void construire().then(() => {
  redimensionner();
  addEventListener('resize', () => { redimensionner(); regarder(vue, true); });
  appliquer('aplats');
  regarder('paysage', true);
  let avant = performance.now();
  rendu.setAnimationLoop((t: number) => {
    const dt = Math.min(0.05, Math.max(0, (t - avant) / 1000));
    avant = t;
    if (vol) {
      vol.t = Math.min(1, vol.t + dt / 1.3);
      const k = vol.t * vol.t * (3 - 2 * vol.t);
      camera.position.lerpVectors(vol.a, vol.b, k);
      orbite.target.lerpVectors(vol.c, vol.d, k);
      if (vol.t >= 1) vol = null;
    }
    orbite.minDistance = 1;
    orbite.maxDistance = 24;
    orbite.update();
    camera.position.y = Math.max(camera.position.y, hauteur(camera.position.x, camera.position.z) + 0.25);
    majCourant(dt);
    for (const { m, f } of flammes) { m.scale.set(1 + 0.05 * Math.sin(t * 0.001 * f * 1.7), 1 + 0.09 * Math.sin(t * 0.001 * f), 1); m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); }
    tete.quaternion.copy(camera.quaternion);
    flammeLum.intensity = style.feu * (1 + 0.08 * Math.sin(t * 0.011) + 0.05 * Math.sin(t * 0.023));
    rendu.render(scene, camera);
  });
  (window as unknown as { __planche: unknown }).__planche = { appliquer, regarder, montrerOs, rendu, camera, orbite };
});
