import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { accroupi, humain, marche, repos, type Allure, type Sq } from './humain';
import { APPARENCES, CIEL, marcheur, normale, PAS, PEINTE, teinteSylvestre, type Etat, type Rendu } from './marcheurs';
import { doux, melanger, type P3, type Pliage } from './pliage';

/** La planche du Marcheur : cinq apparences, à côté d'un humain ordinaire. Quatre gestes, trois lumières. */
const $ = (id: string) => document.getElementById(id)!;
const h = (i: number): number => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

const rendu = new THREE.WebGLRenderer({ canvas: $('toile') as HTMLCanvasElement, antialias: true, stencil: true });
rendu.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
const orbite = new OrbitControls(camera, rendu.domElement);
Object.assign(orbite, { enableDamping: true, enablePan: false, maxPolarAngle: 1.55, minPolarAngle: 0.5, minDistance: 1.6, maxDistance: 45 });

// --- La lumière et la matière ---
const U = {
  axiome: { value: 0 }, nuit: { value: 0 }, eveil: { value: 1 },
  soleil: { value: new THREE.Vector3(0.62, 0.62, 0.48).normalize() },
};
/** Le ciel dans une direction : de jour ou de nuit. Le Ciel inversé et la voûte lisent la même loi. */
const CIEUX = /* glsl */ `
  float ha(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float etoiles(vec3 d, float n) {
    vec3 a = abs(d); vec2 uv; float f;
    if (a.x >= a.y && a.x >= a.z) { uv = d.yz / a.x; f = sign(d.x); } else if (a.y >= a.z) { uv = d.xz / a.y; f = 2.0 * sign(d.y); } else { uv = d.xy / a.z; f = 3.0 * sign(d.z); }
    vec2 c = floor(uv * n); vec3 k = vec3(c, f + n);
    vec2 p = 0.2 + 0.6 * vec2(ha(k), ha(k + 7.0));
    float r = length(fract(uv * n) - p) / max(fwidth(uv.x * n) + fwidth(uv.y * n), 1e-5);
    float g = ha(k + 3.0);
    return step(0.55, g) * (0.3 + 0.7 * pow(ha(k + 5.0), 3.0)) * (1.0 - smoothstep(0.25, 0.75 + 0.6 * g, r));
  }
  vec3 cielNuit(vec3 d) {
    float voie = exp(-pow(dot(d, normalize(vec3(0.45, 0.62, -0.64))) * 3.2, 2.0));
    vec3 c = mix(vec3(0.014, 0.019, 0.045), vec3(0.004, 0.006, 0.020), clamp(d.y * 1.6 + 0.2, 0.0, 1.0)) + voie * vec3(0.018, 0.017, 0.032);
    return c + etoiles(d, 24.0) + 0.8 * etoiles(d, 55.0) + (0.25 + voie * 0.6) * etoiles(d, 120.0);
  }
  vec3 cielJour(vec3 d) { return mix(vec3(0.80, 0.80, 0.74), vec3(0.30, 0.52, 0.72), smoothstep(-0.05, 0.55, d.y)); }
`;
const SOMMET = /* glsl */ `
  attribute vec3 bar; attribute vec3 peint; attribute float genre;
  varying vec3 vP; varying vec3 vBar; flat varying vec3 fC; flat varying float fG;
  void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vBar = bar; fC = peint; fG = genre; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRAGMENT = /* glsl */ `
  uniform float axiome; uniform float nuit; uniform float eveil; uniform vec3 soleil; uniform float sol;
  varying vec3 vP; varying vec3 vBar; flat varying vec3 fC; flat varying float fG;
  ${CIEUX}
  void main() {
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    vec3 vue = normalize(vP - cameraPosition);
    vec3 fw = max(fwidth(vBar), 1e-6);
    vec3 e = vBar / fw;
    float trait = 1.0 - smoothstep(0.35, 1.25, min(e.x, min(e.y, e.z)));
    // Un pli trop serré à l'écran s'efface.
    float place = 1.0 - smoothstep(0.10, 0.42, max(fw.x, max(fw.y, fw.z)));
    float pli = trait * place;
    float l = max(0.0, dot(n, soleil));
    vec3 jour = fC * (l * vec3(1.12, 1.04, 0.92) + (0.42 + 0.2 * n.y) * vec3(0.86, 0.94, 1.06));
    vec3 lune = fC * (l * vec3(0.30, 0.36, 0.50) + (0.15 + 0.07 * n.y) * vec3(0.7, 0.85, 1.25));
    vec3 c = mix(jour, lune, nuit);
    vec3 encre = mix(vec3(0.10, 0.08, 0.07), c * 1.9 + 0.01, nuit);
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
      float d = length(vP.xz);
      float brume = sol * smoothstep(14.0, 60.0, d);
      vec3 loin = mix(mix(cielJour(vec3(0.0)), vec3(0.014, 0.019, 0.045), nuit), papier, axiome);
      gl_FragColor = vec4(mix(c, loin, brume), 1.0);
    }
    #include <colorspace_fragment>
  }`;
const matiere = (sol: number, eveil = U.eveil, transparent = false) => new THREE.ShaderMaterial({ vertexShader: SOMMET, fragmentShader: FRAGMENT, uniforms: { ...U, eveil, sol: { value: sol } }, side: THREE.DoubleSide, transparent, depthWrite: !transparent });
/** L'ombre : le même corps, couché sur le sol par la lumière. Une seule couche, même là où les facettes se recouvrent. */
const ombre = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  vertexShader: 'uniform vec3 soleil; void main() { vec4 p = modelMatrix * vec4(position, 1.0); p.xyz -= soleil * (p.y / soleil.y); p.y = 0.012; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: 'uniform float axiome; uniform float nuit; void main() { gl_FragColor = vec4(0.03, 0.03, 0.06, mix(0.34, 0.4, nuit) * (1.0 - axiome)); }',
});

const BAR = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Une feuille affichée : on n'y change que la position de ses facettes. */
class Feuille {
  readonly groupe = new THREE.Group();
  private pos: THREE.BufferAttribute[] = [];
  private lots: number[][] = [];
  readonly eveil = { value: 1 };
  constructor(p: Pliage, private rendus: Rendu[] | null, teinte: (i: number) => number | null = () => null, sol = 0) {
    // Les facettes réduites à leurs traits sont dessinées à part, après les pleines.
    const de = (traits: boolean) => p.facettes.map((_, i) => i).filter((i) => ((rendus?.[i].genre ?? PEINTE) > CIEL) === traits);
    for (const [lot, traits] of [[de(false), false], [de(true), true]] as const) {
      if (!lot.length) continue;
      const g = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(lot.length * 9), 3);
      const [bar, peint, genre] = [new Float32Array(lot.length * 9), new Float32Array(lot.length * 9), new Float32Array(lot.length * 3)];
      const k = new THREE.Color();
      lot.forEach((i, o) => {
        k.set(teinte(i) ?? p.facettes[i].couleur).multiplyScalar(0.95 + 0.1 * h(i));
        bar.set(BAR, o * 9);
        for (let j = 0; j < 3; j++) { peint.set([k.r, k.g, k.b], o * 9 + j * 3); genre[o * 3 + j] = rendus?.[i].genre ?? PEINTE; }
      });
      g.setAttribute('position', pos); g.setAttribute('bar', new THREE.BufferAttribute(bar, 3)); g.setAttribute('peint', new THREE.BufferAttribute(peint, 3)); g.setAttribute('genre', new THREE.BufferAttribute(genre, 1));
      this.pos.push(pos); this.lots.push(lot);
      const m = new THREE.Mesh(g, matiere(sol, this.eveil, traits));
      m.frustumCulled = false; m.renderOrder = traits ? 3 : 1;
      this.groupe.add(m);
      if (!sol && !traits) { const s = new THREE.Mesh(g, ombre); s.frustumCulled = false; s.renderOrder = 2; this.groupe.add(s); }
    }
    this.maj(p, 0, 0);
    scene.add(this.groupe);
  }
  maj(p: Pliage, t: number, dispersion: number): void {
    this.lots.forEach((lot, q) => {
      const X = this.pos[q].array as Float32Array;
      lot.forEach((i, o) => {
        const f = p.facettes[i];
        const v = [p.points[f.a], p.points[f.b], p.points[f.c]] as [P3, P3, P3];
        const r = this.rendus?.[i];
        if (r && (r.retrait || r.pousse)) {
          const n = normale(...v);
          const vif = 1 - dispersion;
          const d = r.pousse * (1 + 0.45 * vif * Math.sin(t * 1.5 + h(i) * 6.28)) + dispersion * 0.1 * h(i + 11);
          const k = 1 - Math.min(0.6, r.retrait + 0.12 * dispersion);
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

// --- Le lieu : une plaine pliée qui se répète, des crêtes au loin, la voûte ---
const TUILE = 12;
const plaine = new THREE.Group();
{
  const pts: P3[] = [], fac: Pliage['facettes'] = [];
  const N = 12, pas = TUILE / N;
  const tri = (a: P3, b: P3, c: P3, k: number) => { const i = pts.push(a, b, c) - 3; fac.push({ a: i, b: i + 1, c: i + 2, couleur: k }); };
  const Q = (i: number, j: number): P3 => { const m = ((i % N) + N) % N + (j + 90) * 31; return [(i + (h(m) - 0.5) * 0.6) * pas, 0, (j + (h(m + 0.5) - 0.5) * 0.6) * pas]; };
  for (let i = 0; i < N; i++) for (let j = -44; j < 44; j++) {
    const k = (q: number) => [0xb9a266, 0xaea35c, 0xa29f58, 0xc0a56c][Math.floor(h(i * 53 + j * 7 + q) * 4)];
    tri(Q(i, j), Q(i, j + 1), Q(i + 1, j), k(0)); tri(Q(i + 1, j), Q(i, j + 1), Q(i + 1, j + 1), k(3));
  }
  // Des touffes d'herbe, hors du rang où ils se tiennent.
  for (let q = 0; q < 260; q++) {
    const [x, z] = [h(q + 900) * TUILE, (h(q + 1300) - 0.5) * 40];
    for (let b = 0; b < 4; b++) {
      const a = h(q * 9 + b) * 6.28, r = 0.05, H = 0.1 + 0.2 * h(q * 5 + b);
      tri([x + Math.cos(a) * 0.03 - Math.sin(a) * 0.014, 0, z + Math.sin(a) * 0.03 + Math.cos(a) * 0.014], [x + Math.cos(a) * 0.03 + Math.sin(a) * 0.014, 0, z + Math.sin(a) * 0.03 - Math.cos(a) * 0.014], [x + Math.cos(a) * (0.03 + r), H, z + Math.sin(a) * (0.03 + r)], [0x8c9450, 0xa09a52, 0x7f8c4b][b % 3]);
    }
  }
  const f = new Feuille({ points: pts, facettes: fac } as unknown as Pliage, null, undefined, 1);
  scene.remove(f.groupe);
  for (let k = -6; k <= 5; k++) { const c = f.groupe.clone(); c.position.x = k * TUILE; plaine.add(c); }
  scene.add(plaine);
}
{
  const pts: P3[] = [], fac: Pliage['facettes'] = [];
  const tri = (a: P3, b: P3, c: P3, k: number) => { const i = pts.push(a, b, c) - 3; fac.push({ a: i, b: i + 1, c: i + 2, couleur: k }); };
  const N = 54;
  const P = (i: number, r: number, y: number): P3 => { const a = ((i % N) / N) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  const cime = (i: number) => 1.2 + 4.6 * h((i % N) + 40) * (0.5 + 0.5 * Math.sin((i % N) * 0.47));
  for (let i = 0; i < N; i++) {
    const k = [0x8f8668, 0x9a8d6a, 0x857f66][i % 3];
    const [a, b, c, d] = [P(i, 42, -0.2), P(i + 1, 42, -0.2), P(i, 52, cime(i)), P(i + 1, 52, cime(i + 1))];
    tri(a, b, c, k); tri(b, d, c, k);
  }
  new Feuille({ points: pts, facettes: fac } as unknown as Pliage, null, undefined, 1);
}
const voute = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 d; uniform float axiome; uniform float nuit; ${CIEUX} void main() { vec3 v = normalize(d); gl_FragColor = vec4(mix(mix(cielJour(v), cielNuit(v), nuit), vec3(0.0185, 0.0194, 0.0212), axiome), 1.0);\n#include <colorspace_fragment>\n}`,
}));
scene.add(voute);

// --- Les êtres ---
const ECART = 1.5;
const place = (i: number) => -(i - 2) * ECART + (i < 0 ? 0.1 : 0);
const etres = APPARENCES.map((a, i) => {
  const f = new Feuille(marcheur(a, 0, 0, { marche: 0, pouvoir: 0, sommeil: 0 }), a.rendus, a.nom === 'sylvestre' ? teinteSylvestre : undefined);
  f.groupe.position.z = place(i);
  return { a, f, i };
});
const ALLURE: Allure = { peau: 0x7a4d33, cheveux: 0x241b17, habit: 0xb5803f, coiffure: 'boule', masse: 58, epauleNue: true };
const temoin = new Feuille(humain(repos(0), ALLURE), null);
/** Les pierres que son geste soulève. */
const pierres = Array.from({ length: 7 }, (_, q) => {
  const g = new THREE.IcosahedronGeometry(0.05 + 0.07 * h(q + 70), 0).toNonIndexed();
  const n = g.attributes.position.count;
  const x = g.attributes.position.array as Float32Array;
  for (let i = 0; i < x.length; i += 3) x[i + 1] *= 0.7;
  const peint = new Float32Array(n * 3).fill(0), bar = new Float32Array(n * 3);
  const k = new THREE.Color(0x918b80);
  for (let i = 0; i < n; i++) { peint.set([k.r, k.g, k.b], i * 3); bar.set(BAR.slice((i % 3) * 3, (i % 3) * 3 + 3), i * 3); }
  g.setAttribute('peint', new THREE.BufferAttribute(peint, 3)); g.setAttribute('bar', new THREE.BufferAttribute(bar, 3)); g.setAttribute('genre', new THREE.BufferAttribute(new Float32Array(n), 1));
  const m = new THREE.Mesh(g, matiere(0));
  const s = new THREE.Mesh(g, ombre); s.renderOrder = 2; m.renderOrder = 1; m.add(s);
  scene.add(m);
  return { m, x: 0.55 + 0.6 * h(q + 80), z: (q - 3) * 0.28 + (h(q + 90) - 0.5) * 0.2, y: 0.5 + 1.1 * h(q + 60) };
});

// --- Ce que l'on regarde ---
type Geste = 'debout' | 'marche' | 'pouvoir' | 'sommeil';
type Lumiere = 'jour' | 'nuit' | 'axiome';
let choix = -1, geste: Geste = 'debout', lumiere: Lumiere = 'jour';
const etat: Etat = { marche: 0, pouvoir: 0, sommeil: 0 };
let chute = 0, temps = 0, chemin = 0, approche = 0;
const GESTES: [Geste, string][] = [['debout', 'Debout'], ['marche', 'Il marche'], ['pouvoir', 'Son pouvoir'], ['sommeil', "Il s'endort"]];
const LUMIERES: [Lumiere, string][] = [['jour', 'Jour'], ['nuit', 'Nuit'], ['axiome', 'Axiome']];
const boutons = <T,>(id: string, l: [T, string][], lire: () => T, poser: (v: T) => void): void => {
  for (const [v, nom] of l) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = nom;
    b.onclick = () => { poser(v); ecrire(); };
    marques.push(() => b.setAttribute('aria-pressed', String(lire() === v)));
    $(id).append(b);
  }
};
const marques: (() => void)[] = [];
boutons('qui', [[-1, 'Tous'], ...APPARENCES.map((a, i): [number, string] => [i, `${i + 1}. ${a.titre}`])], () => choix, (v) => { choix = v; cadrer(); });
boutons('gestes', GESTES, () => geste, (v) => { geste = v; });
boutons('lumieres', LUMIERES, () => lumiere, (v) => { lumiere = v; });
const noms = ['Un humain', ...APPARENCES.map((a, i) => `${i + 1}. ${a.titre}`)].map((t) => { const s = document.createElement('span'); s.textContent = t; $('noms').append(s); return s; });
function ecrire(): void {
  marques.forEach((f) => f());
  document.body.dataset.lumiere = lumiere;
  document.body.dataset.vue = choix < 0 ? 'tous' : 'un';
  const a = APPARENCES[choix];
  $('titre').textContent = a ? a.titre : 'Le Marcheur';
  $('phrase').textContent = a ? a.phrase : "Cinq apparences possibles, à côté d'un humain ordinaire. Touche un corps pour t'en approcher.";
}
const cible = new THREE.Vector3(), oeil = new THREE.Vector3();
let vole = 1;
/** Part de la hauteur que les boutons laissent libre : le monde se cadre dedans. */
let libre = 1;
/** Se placer devant le rang, ou devant un seul : assez loin pour que tout tienne, quelle que soit la forme de l'écran. */
function cadrer(net = false): void {
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const [l, H] = choix < 0 ? [4.75, 1.6] : [1.5, 1.5];
  const d = Math.max(l / (tan * camera.aspect), H / (tan * libre)) + 0.8;
  cible.set(0, choix < 0 ? 0.95 : 0.98, choix < 0 ? 0.65 : place(choix) + 0.42);
  oeil.copy(cible).add(choix < 0 ? new THREE.Vector3(d, d * 0.12, 0) : new THREE.Vector3(d * 0.86, d * 0.16, -d * 0.48));
  vole = 0;
  if (net) { camera.position.copy(oeil); orbite.target.copy(cible); vole = 1; }
}
function taille(): void {
  const [w, H] = [innerWidth, innerHeight];
  rendu.setSize(w, H, false);
  camera.aspect = w / H;
  const pris = document.querySelector('nav')!.offsetHeight + 24;
  libre = 1 - pris / H;
  camera.setViewOffset(w, H, 0, pris * 0.42, w, H);
  cadrer(true);
}
addEventListener('resize', taille);
orbite.addEventListener('start', () => { vole = 1; });
// Toucher un corps sans glisser : s'en approcher. Toucher ailleurs : revenir au rang.
let appui = [0, 0];
rendu.domElement.addEventListener('pointerdown', (e) => { appui = [e.clientX, e.clientY]; });
rendu.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) > 6) return;
  const rayon = new THREE.Raycaster();
  rayon.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const p = new THREE.Vector3();
  const boite = new THREE.Box3();
  const touche = etres.filter(({ f }) => f.groupe.visible && rayon.ray.intersectBox(boite.set(new THREE.Vector3(-0.5, 0, f.groupe.position.z - 0.45), new THREE.Vector3(0.5, 2.3, f.groupe.position.z + 0.45)), p));
  const v = touche.length ? touche[0].i : -1;
  if (v !== choix) { choix = v; cadrer(); ecrire(); }
});

const vers = (a: number, b: number, dt: number, v: number) => a + (b - a) * (1 - Math.exp(-dt * v));
const VITESSE = 1.15;
function avancer(dt: number): void {
  temps += dt;
  etat.marche = vers(etat.marche, geste === 'marche' ? 1 : 0, dt, 4);
  etat.pouvoir = vers(etat.pouvoir, geste === 'pouvoir' ? 1 : 0, dt, 3);
  for (const k of ['marche', 'pouvoir'] as const) if (etat[k] < 1e-3) etat[k] = 0;
  chute = Math.min(1, Math.max(0, chute + (geste === 'sommeil' ? dt / 2 : -dt / 1.6)));
  etat.sommeil = chute;
  U.nuit.value = vers(U.nuit.value, lumiere === 'nuit' ? 1 : 0, dt, 5);
  U.axiome.value = vers(U.axiome.value, lumiere === 'axiome' ? 1 : 0, dt, 5);
  chemin += dt * VITESSE * etat.marche;
  plaine.position.x = -(chemin % TUILE);

  for (const { a, f, i } of etres) {
    f.groupe.visible = choix < 0 || choix === i;
    if (!f.groupe.visible) continue;
    f.maj(marcheur(a, temps + i * 3.7, chemin / (PAS * a.large) + i * 0.31, etat), temps, etat.sommeil);
    // Il tombe un peu de travers : on voit tout son long.
    f.groupe.rotation.y = (choix < 0 ? -0.55 : -0.35) * doux((etat.sommeil - 0.3) / 0.7);
    f.groupe.position.x = 0.95 * doux((etat.sommeil - 0.3) / 0.7);
    f.eveil.value = 1 - etat.sommeil;
  }
  // L'humain : il marche avec lui, regarde la main levée, et s'accroupit près du corps tombé, avec un temps de retard.
  approche = vers(approche, chute > 0.9 ? 1 : 0, dt, 1.4);
  let s: Sq = repos(temps + 20, 1);
  if (etat.marche) s = melanger(s, marche(chemin / PAS, 0), etat.marche);
  s.lacetT = melanger(s.lacetT, 0.95, Math.max(etat.pouvoir, chute));
  s.leveT = melanger(s.leveT, etat.pouvoir * 0.25 - chute * 0.25, Math.max(etat.pouvoir, chute));
  if (approche > 0.001) { const q = accroupi(temps); q.lacetT = choix < 0 ? -0.6 : -0.1; q.leveT = -0.3; s = melanger(s, q, doux(approche)); }
  temoin.maj(humain(s, ALLURE), temps, 0);
  temoin.groupe.position.z = choix < 0 ? place(-1) : place(choix) + 1.05 - 0.4 * doux(approche);
  temoin.groupe.rotation.y = choix < 0 ? 0 : doux(approche) * 1.35;
  temoin.groupe.position.x = choix < 0 ? 0 : -0.55 * doux(approche);
  pierres.forEach(({ m, x, z, y }, q) => {
    const k = doux(etat.pouvoir * 1.25 - 0.25 * h(q + 5));
    m.position.set(x, 0.04 + k * (y + 0.04 * Math.sin(temps * 1.1 + q)), (choix < 0 ? z * 4.4 : place(choix) - 0.95 + z * 0.45));
    m.rotation.set(k * temps * 0.25 * (h(q) - 0.5), q + k * temps * 0.3, 0);
    m.visible = etat.marche < 0.02;
  });
}
const v3 = new THREE.Vector3();
function dessiner(dt: number): void {
  if (vole < 1) { const k = 1 - Math.exp(-dt * 5); camera.position.lerp(oeil, k); orbite.target.lerp(cible, k); if (camera.position.distanceTo(oeil) < 0.01) vole = 1; }
  orbite.update();
  voute.position.copy(camera.position);
  noms.forEach((n, i) => {
    n.hidden = choix >= 0;
    v3.set(0.35, -0.05, place(i - 1)).project(camera);
    n.style.left = `${(v3.x * 0.5 + 0.5) * innerWidth}px`; n.style.top = `${(0.5 - v3.y * 0.5) * innerHeight + 6}px`;
  });
  rendu.render(scene, camera);
}
let avant = performance.now();
function image(m: number): void {
  const dt = Math.min(0.05, (m - avant) / 1000);
  avant = m;
  avancer(dt); dessiner(dt);
  requestAnimationFrame(image);
}
ecrire(); taille();
requestAnimationFrame(image);
Object.assign(window, { __planche: { avancer: (s: number) => { for (let i = 0; i < s * 20; i++) avancer(0.05); vole = 1; camera.position.copy(oeil); orbite.target.copy(cible); dessiner(0.05); } } });
