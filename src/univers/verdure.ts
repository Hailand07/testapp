import { cleTouffe, hasard, placeDe, SEL_TOUFFE, TOUFFE, touffeLa, tourDe } from './paturage';
import { FEU, LUEUR } from './lueur';
import { BATI, BATI_GLSL, TROU, TROU_GLSL } from './trou';
import { legere } from './profondeur';
import * as THREE from 'three';
import { arbre, brin, sapin } from '../style/decor';
import { Pliage, type P3 } from '../style/pliage';
import type { V3 } from './astres';
import { dureeVie, forme, hauteurArbre, taille, TAILLE, type Reglage, type Vert } from './plantes';
import { direction, PAS, R0 } from './relief';
import type { Univers } from './univers';

/**
 * Les arbres et l'herbe pliés, autour du regard. Aucun calcul de loi ici : `Univers.vert` dit ce qui pousse en chaque point.
 * Chaque place a son arbre, toujours le même (sa graine vient de sa position) ; la loi dit s'il tient, sa hauteur et sa forme.
 * De près, un arbre complet ; plus loin, une feuille pliée en volume ; plus loin encore, un pli pour un bouquet d'arbres.
 */
/** Écart entre deux places (m), et portée du premier cercle. */
const PLACE = 7;
const CERCLE = 130;
const ETAGES = 5;
const DETAIL = 48;
/** Au-delà de cette distance, les arbres se confondent avec le sol, qui en porte la couleur. */
export const D_ARBRES = 3500;
const D_HERBE = 90;
const PORTEE_HERBE = 15;
/** Plus loin, des touffes plus larges et plus espacées, jusqu'à cette distance. */
const LOIN_HERBE = 62;

/** Un arbre proche : sa place vers l'est et vers le nord (m), son bois et ses feuilles dans le repère de son pied (est, haut, sud). */
export interface Arbre { cle: string; /** Il a brûlé : plus de feuilles. */ noir?: boolean; graine: number; conifere: boolean; large: number; e: number; n: number; h: number; bois: { a: P3; b: P3; r: number }[]; feuilles: { p: P3; r: number; h: number }[] }
interface Plante { noir?: boolean; x: number; y: number; z: number; cap: number; h: number; l: number; cone: number; parasol: number; phase: number; vie: number; hasard: number; r: number; v: number; b: number; ne: number; cle?: string }

const lin = (c: number): [number, number, number] => new THREE.Color(c).toArray() as [number, number, number];
const mix = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i] - x) * k) as [number, number, number];
export const TEINTES = { tropique: lin(0x4b6b41), feuillu: lin(0x667c4e), cone: lin(0x43604a), parasol: lin(0x7c8a4c), verte: lin(0x7f9148), seche: lin(0xb9a266), morte: lin(0x806c58) };
const teinteArbre = (v: Vert, f: { cone: number; parasol: number }) => mix(mix(mix(TEINTES.feuillu, TEINTES.tropique, Math.min(1, Math.max(0, (v.ete - 294) / 6))), TEINTES.parasol, f.parasol), TEINTES.cone, f.cone);
const teinteHerbe = (v: Vert) => mix(TEINTES.seche, TEINTES.verte, Math.min(1, Math.max(0, (v.eau - 0.15) / 0.4)));

const SOMMET = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  // genre : 0 tronc et 1 feuillage d'une forme qui se plie selon le climat ; 2 feuillage et 3 bois d'un arbre complet.
  attribute vec3 bar; attribute vec4 modele; attribute vec3 peint;
  attribute vec4 ou; attribute vec4 quoi; attribute vec4 etre; attribute vec3 teinte;
  uniform vec3 est; uniform vec3 haut; uniform vec3 sud; uniform vec3 oeil; uniform vec3 pied; uniform float ecarte; uniform float grandit;
  uniform float ans; uniform float temps; uniform vec2 vent; uniform float feuille; uniform float bord;
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; flat varying vec3 fC;
  ${TROU_GLSL}
  ${BATI_GLSL}
  ${TAILLE}
  // Le profil du feuillage : hauteurs et largeurs de ses plis, rond, en cône ou en parasol.
  vec2 profil(float i) {
    vec2 rond = i < 0.5 ? vec2(0.0, 0.26) : i < 1.5 ? vec2(1.0, 0.50) : i < 2.5 ? vec2(0.70, 0.89) : vec2(0.0, 1.0);
    vec2 cone = i < 0.5 ? vec2(0.0, 0.16) : i < 1.5 ? vec2(1.0, 0.14) : i < 2.5 ? vec2(0.52, 0.55) : vec2(0.0, 1.0);
    vec2 ombre = i < 0.5 ? vec2(0.0, 0.68) : i < 1.5 ? vec2(1.0, 0.82) : i < 2.5 ? vec2(0.66, 0.95) : vec2(0.0, 1.0);
    return mix(mix(rond, ombre, quoi.w), cone, quoi.z);
  }
  void main() {
    float t = etre.y > 0.0 ? taille(etre.x, etre.y) : 0.86;
    t *= grandit * smoothstep(0.0, 0.7, temps - etre.z);
    if (bord > 0.0) t *= 1.0 - smoothstep(bord * 0.7, bord, length(ou.xyz - pied));
    float H = quoi.x * t;
    float L = quoi.y * mix(t, sqrt(t), 0.5);
    // Vu de loin, les arbres s'écartent entre l'œil et le Marcheur. Quand on le mène (ecarte = 0), aucun ne bouge : on les touche, et c'est l'œil qui les contourne.
    if (ecarte > 0.0) {
      vec2 a = vec2(dot(ou.xyz - pied, est), dot(ou.xyz - pied, sud));
      vec2 b = vec2(dot(oeil - pied, est), dot(oeil - pied, sud));
      float k = clamp(dot(a, b) / max(dot(b, b), 1e-3), 0.0, 1.0);
      float s = mix(1.0, smoothstep(L + 0.6, L + 1.4, length(a - b * k)), ecarte);
      // Ce qui est derrière lui ne le cache pas : ces arbres-là restent (repris dans troncs()).
      s = max(s, smoothstep(0.0, 1.5, -dot(a, b) / max(length(b), 1e-3)));
      // Et rien ne se colle à l'œil.
      s *= mix(1.0, smoothstep(L + 1.0, L * 1.4 + 6.0, length(a - b)), ecarte);
      H *= s; L *= s;
    }
    vec3 q;
    float g = modele.w;
    if (g < 0.5) q = vec3(position.xz * 0.022 * H, position.y * (profil(0.0).y + 0.2) * H - 0.08 * H).xzy;
    else if (g < 1.5) {
      vec2 p = profil(modele.z);
      // Aucune feuille n'est pliée deux fois pareil.
      float n = 0.82 + 0.36 * fract(sin(dot(modele.xyz, vec3(12.9, 78.2, 37.7)) + etre.w * 40.0) * 4375.5);
      q = vec3(modele.x * p.x * L * n, (p.y + (n - 1.0) * 0.18 * step(0.5, modele.z) * step(modele.z, 2.5)) * H, modele.y * p.x * L * n);
    } else if (g < 2.5 && quoi.w < -0.5) q = vec3(0.0);
    else q = position * vec3(H, etre.y > 0.0 ? H : H * (1.0 - 0.9 * (etre.x > 1.0 ? etre.x - 1.0 : etre.x)), H);
    float cc = cos(ou.w), ss = sin(ou.w);
    q = vec3(q.x * cc - q.z * ss, q.y, q.x * ss + q.z * cc);
    // Le vent plie ce qui est haut et mince.
    float y = clamp(q.y / max(H, 1e-3), 0.0, 1.0);
    q.xz += vent * y * y * H * (0.6 + 0.4 * sin(temps * 1.6 + etre.w * 6.28 + dot(ou.xz, vec2(0.05, 0.07))));
    // L'herbe s'en va avec la terre qui la portait ; un arbre n'est jamais au-dessus d'un trou.
    if (bord > 0.0) { vec3 pied0 = (modelViewMatrix * vec4(ou.xyz, 1.0)).xyz; if (ouvert(pied0) > 0.5 || couvert(pied0)) t = 0.0; }
    vec4 p = modelViewMatrix * vec4(ou.xyz + est * q.x + haut * q.y + sud * q.z, 1.0);
    vP = p.xyz; vBar = bar; vH = mat3(modelViewMatrix) * haut;
    bool bois = g < 0.5 || g > 2.5;
    float nu = (1.0 - feuille) * (1.0 - quoi.z);
    vec3 vert = mix(teinte, vec3(${TEINTES.morte.map((x) => x.toFixed(4)).join(', ')}), nu * 0.85);
    fC = bois ? peint : vert * (0.82 + 0.36 * fract(peint.x * 7.13 + etre.w * 3.7));
    // Brûlé : le bois est noir, l'herbe n'est plus qu'un chaume.
    if (quoi.w < -0.5 || (etre.y <= 0.0 && etre.x > 1.0)) fC = vec3(0.012, 0.011, 0.0105) * (0.7 + 0.7 * fract(peint.x * 7.13 + etre.w));
    // Une plante réduite à rien ne laisse pas de poussière.
    if (t < 0.01) p = vec4(0.0, 0.0, 1e9, 1.0);
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }`;

export const FACETTE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; flat varying vec3 fC;
  uniform vec3 soleil; uniform float force; uniform vec3 teinteSoleil; uniform vec3 horizon; uniform float air; uniform float visibilite; uniform float finesse; uniform float axiome;
  ${LUEUR}
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    if (dot(n, vP) > 0.0) n = -n;
    vec3 haut = normalize(vH);
    float jour = smoothstep(-0.1, 0.12, dot(haut, soleil));
    float l = max(dot(n, soleil), 0.0) + 0.22 * max(dot(-n, soleil), 0.0);
    vec3 ciel = vec3(0.8, 0.95, 1.25);
    vec3 vu = fC * (0.07 * ciel + (0.16 + 0.10 * dot(n, haut)) * jour * ciel + 1.12 * l * smoothstep(-0.06, 0.1, dot(haut, soleil)) * force * teinteSoleil);
    vu += eclaire(fC, vP, n);
    // Les plis, tracés comme ceux du sol ; trop petits, ils s'effacent.
    vec3 w = fwidth(vBar);
    vec3 e = vBar / max(w, 1e-6);
    float pli = (1.0 - smoothstep(finesse * 0.6, finesse * 0.6 + 0.9, min(e.x, min(e.y, e.z)))) * (1.0 - smoothstep(0.10, 0.28, max(w.x, max(w.y, w.z))));
    vu = mix(vu, vu * 0.55, 0.4 * pli);
    vu = mix(vu, horizon, air * (1.0 - exp(-length(vP) / visibilite)));
    float fond = exp(-length(vP) / visibilite * air * 0.9);
    vec3 traits = vec3(0.0168, 0.0176, 0.0212) * (1.15 + 1.3 * max(0.0, dot(n, normalize(haut + vec3(0.5, 0.2, 0.6)))));
    traits = mix(traits, vec3(0.62), fond * 0.42 * pli);
    gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);
    #include <colorspace_fragment>
  }`;

const BAR = [1, 0, 0, 0, 1, 0, 0, 0, 1];
type Forme = { position: number[]; modele: number[]; peint: number[] };
/** La feuille qui se plie selon le climat : un tronc à trois pans, un feuillage à six. */
function souple(): Forme {
  const f: Forme = { position: [], modele: [], peint: [] };
  const bois = lin(0x6b5138);
  const N = 6;
  const tri = (...s: [number[], number[]][]) => { const c = Math.random(); for (const [p, m] of s) { f.position.push(...p); f.modele.push(...m); f.peint.push(...(m[3] ? [c, c, c] : bois)); } };
  const T = (i: number, y: number): [number[], number[]] => [[Math.cos((i * 2 * Math.PI) / 3), y, Math.sin((i * 2 * Math.PI) / 3)], [0, 0, 0, 0]];
  for (let i = 0; i < 3; i++) { tri(T(i, 0), T(i, 1), T(i + 1, 0)); tri(T(i + 1, 0), T(i, 1), T(i + 1, 1)); }
  const F = (i: number, a: number): [number[], number[]] => { const an = (((i % N) + (a === 2 ? 0.5 : 0)) * 2 * Math.PI) / N; return [[0, 0, 0], [a % 3 ? Math.cos(an) : 0, a % 3 ? Math.sin(an) : 0, a, 1]]; };
  for (let i = 0; i < N; i++) { tri(F(i, 0), F(i, 1), F(i + 1, 1)); tri(F(i, 1), F(i, 2), F(i + 1, 1)); tri(F(i + 1, 1), F(i, 2), F(i + 1, 2)); tri(F(i, 2), F(i, 3), F(i + 1, 2)); }
  return f;
}
/** Un pliage du style (decor.ts), ramené à une hauteur de 1. */
function complet(p: Pliage): Forme {
  const f: Forme = { position: [], modele: [], peint: [] };
  const H = Math.max(...p.points.map((q) => q[1]));
  for (const t of p.facettes) {
    const bois = t.matiere === 'ecorce';
    const c = Math.random();
    for (const i of [t.a, t.b, t.c]) {
      f.position.push(...p.points[i].map((x) => x / H));
      f.modele.push(0, 0, 0, bois ? 3 : 2);
      f.peint.push(...(bois ? lin(t.couleur) : [c, c, c]));
    }
  }
  return f;
}

class Peuple {
  readonly objet: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  n = 0;
  private readonly t: [string, number, Float32Array][];
  constructor(f: Forme, m: THREE.ShaderMaterial, max: number) {
    const g = new THREE.InstancedBufferGeometry();
    const N = f.position.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(f.position, 3));
    g.setAttribute('modele', new THREE.Float32BufferAttribute(f.modele, 4));
    g.setAttribute('peint', new THREE.Float32BufferAttribute(f.peint, 3));
    g.setAttribute('bar', new THREE.Float32BufferAttribute(Array.from({ length: N * 3 }, (_, i) => BAR[i % 9]), 3));
    this.t = ([['ou', 4], ['quoi', 4], ['etre', 4], ['teinte', 3]] as [string, number][]).map(([c, k]) => {
      const t = new Float32Array(max * k);
      g.setAttribute(c, new THREE.InstancedBufferAttribute(t, k).setUsage(THREE.DynamicDrawUsage));
      return [c, k, t];
    });
    g.instanceCount = 0;
    this.max = max;
    this.objet = new THREE.Mesh(g, m);
    this.objet.frustumCulled = false;
    this.objet.matrixAutoUpdate = false;
    this.objet.visible = false;
  }
  private readonly max: number;
  /** Pour l'herbe, la première case d'« etre » dit ce qui lui manque : la part broutée. */
  couper(part: (i: number) => number): void {
    const t = this.t[2][2];
    for (let i = 0; i < this.n; i++) t[i * 4] = part(i);
    const a = this.objet.geometry.getAttribute('etre') as THREE.InstancedBufferAttribute;
    a.clearUpdateRanges();
    a.addUpdateRange(0, this.n * 4);
    a.needsUpdate = true;
  }
  remplir(l: Plante[], c: V3): void {
    this.n = Math.min(this.max, l.length);
    const [ou, quoi, etre, teinte] = this.t.map((x) => x[2]);
    for (let i = 0; i < this.n; i++) {
      const p = l[i];
      ou.set([p.x - c[0], p.y - c[1], p.z - c[2], p.cap], i * 4);
      quoi.set([p.h, p.l, p.cone, p.noir ? -1 : p.parasol], i * 4);
      etre.set([p.phase, p.vie, p.ne, p.hasard], i * 4);
      teinte.set([p.r, p.v, p.b], i * 3);
    }
    for (const [nom, k] of this.t) {
      const a = this.objet.geometry.getAttribute(nom) as THREE.InstancedBufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * k);
      a.needsUpdate = true;
    }
    this.objet.geometry.instanceCount = this.n;
  }
}

export interface Scene { D: number; oeil: V3; cible: V3; axes: [V3, V3, V3]; echelle: number; /** Uniformes du terrain : même lumière, même air. */ lumiere: Record<string, THREE.IUniform>; feuille: number; k: number; /** On mène un corps (0 à 1) : son œil est parmi les arbres. */ dedans?: number }

/** Un brin vu de plus de quinze mètres : la même silhouette, pliée en deux au lieu de sept facettes. */
function brinLoin(p: Pliage, o: [number, number, number], an: number, h: number, l: number): void {
  const [x, z] = [Math.cos(an), Math.sin(an)];
  const Q = (d: number, y: number, k: number) => p.point([o[0] + x * d - z * k, o[1] + y, o[2] + z * d + x * k]);
  const [a, b, c, d] = [Q(0, 0, -l), Q(0, 0, l), Q(h * 0.4, h, 0), Q(h * 0.12 + l * 0.5, h * 0.62, l * 0.6)];
  p.tri(a, d, c, 0x7f9148);
  p.tri(a, b, d, 0x7f9148);
}

export class Verdure {
  readonly objet = new THREE.Group();
  private readonly m: THREE.ShaderMaterial;
  private readonly mh: THREE.ShaderMaterial;
  /** Arbres complets : deux ronds, deux parasols, deux cônes. */
  private readonly complets: Peuple[];
  private readonly souples: Peuple;
  private readonly herbes: Peuple;
  private readonly herbesLoin: Peuple;
  private readonly centre: V3 = [0, 0, 0];
  private readonly centreH: V3 = [0, 0, 0];
  private places = new Map<string, Plante | null>();
  private fait = { c: [0, 0, 0] as V3, k0: -1, cle: '', v: null as unknown };
  private faitH = { c: [0, 0, 0] as V3, cle: '', v: null as unknown };
  private travail: Generator<void> | null = null;
  private travailH: Generator<void> | null = null;
  private temps = 0;

  constructor() {
    const uniforms = () => ({
      est: { value: new THREE.Vector3() }, haut: { value: new THREE.Vector3() }, sud: { value: new THREE.Vector3() }, oeil: { value: new THREE.Vector3() }, pied: { value: new THREE.Vector3() }, ecarte: { value: 0 }, grandit: { value: 1 },
      ans: { value: 0 }, temps: { value: 0 }, vent: { value: new THREE.Vector2() }, feuille: { value: 1 }, bord: { value: 0 },
      soleil: { value: null }, force: { value: 1 }, teinteSoleil: { value: null }, horizon: { value: null }, air: { value: 0 }, visibilite: { value: 1 }, finesse: { value: 1 }, axiome: { value: 0 }, ...FEU, ...TROU, ...BATI,
    });
    const matiere = () => new THREE.ShaderMaterial({ vertexShader: SOMMET, fragmentShader: FACETTE, uniforms: uniforms(), side: THREE.DoubleSide });
    this.m = matiere();
    this.mh = legere(SOMMET, FACETTE, uniforms());
    let graine = 7;
    const tirage = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    this.complets = [arbre(1, false, tirage, 0.021), arbre(1, false, tirage, 0.021), arbre(1, true, tirage, 0.026), arbre(1, true, tirage, 0.026), sapin(tirage), sapin(tirage)].map((p) => {
      const H = Math.max(...p.points.map((q) => q[1])), un = (q: P3): P3 => [q[0] / H, q[1] / H, q[2] / H];
      this.corps.push({ bois: p.bois.map((b) => ({ a: un(b.a), b: un(b.b), r: b.r / H })), feuilles: p.feuilles.map((f) => ({ p: un(f.p), r: f.r / H, h: f.h / H })) });
      this.plis.push(p);
      return new Peuple(complet(p), this.m, 260);
    });
    this.souples = new Peuple(souple(), legere(SOMMET, FACETTE, this.m.uniforms), 9000);
    const touffe = new Pliage();
    for (let i = 0; i < 6; i++) brin(touffe, [Math.cos(i * 1.35) * 0.16, -0.03, Math.sin(i * 1.35) * 0.16], i * 1.35, 0.7 + 0.12 * ((i * 7) % 4), 0.05, 0x7f9148);
    this.herbes = new Peuple(complet(touffe), this.mh, 1400);
    const loin = new Pliage();
    for (let i = 0; i < 6; i++) brinLoin(loin, [Math.cos(i * 1.35) * 0.16, -0.03, Math.sin(i * 1.35) * 0.16], i * 1.35, 0.7 + 0.12 * ((i * 7) % 4), 0.05);
    this.herbesLoin = new Peuple(complet(loin), this.mh, 1800);
    // Dessinées avant le sol : ce qu'elles cachent de lui n'est pas calculé.
    for (const x of [...this.complets, this.souples, this.herbes, this.herbesLoin]) x.objet.renderOrder = -1;
    this.objet.add(...this.complets.map((c) => c.objet), this.souples.objet, this.herbes.objet, this.herbesLoin.objet);
  }

  get nombre(): { arbres: number; herbes: number } {
    return { arbres: this.souples.n + this.complets.reduce((s, c) => s + c.n, 0), herbes: this.herbes.n + this.herbesLoin.n };
  }

  maj(dt: number, u: Univers, s: Scene): void {
    this.temps += dt;
    this.regard = s;
    const { D, cible } = s;
    this.objet.visible = D < D_ARBRES && !!u.pluies && !!u.relief;
    if (!this.objet.visible) return;
    const r = u.reglagePlantes;
    const sol = u.relief!.pose ?? u.relief!.version;
    const loin = (a: V3) => Math.hypot(a[0] - cible[0], a[1] - cible[1], a[2] - cible[2]);
    const k0 = Math.min(ETAGES - 1, Math.max(0, Math.floor(Math.log2(D / CERCLE))));
    const f = this.fait;
    // Quand les millénaires défilent, le sol change sans cesse : les plantes en place le suivent, on ne replante qu'en se déplaçant.
    const suivi = (x: { c: V3; cle: string }, assez: boolean) => (u.defile && !assez && x.cle ? x.cle.split('|')[1] : String(sol));
    const bouge = f.k0 !== k0 || loin(f.c) > (k0 ? 0.12 * CERCLE * 2 ** k0 : 10);
    const lois = Object.values(r).join('/');
    const cle = `${lois}|${suivi(f, bouge)}`;
    const v = u.defile && !bouge && f.v ? f.v : u.flots;
    if (f.cle !== cle || f.v !== v || bouge) {
      if (f.cle !== cle || f.v !== v || this.places.size > 60000) this.places.clear();
      // On finit le tracé en cours avant d'en ouvrir un autre : pendant un glissé, il suit par bonds.
      if (!this.travail || f.cle !== cle || f.v !== v) {
        this.fait = { c: [...cible], k0, cle, v };
        this.travail = this.planter(u, r, [...cible], k0);
      }
    }
    if (this.boisLu !== u.atteints.version) this.garnir(u);
    const g = this.faitH;
    const bougeH = loin(g.c) > 2;
    const cleH = `${lois}|${suivi(g, bougeH)}`;
    const vH = u.defile && !bougeH && g.v ? g.v : u.flots;
    if (D < D_HERBE && !this.travailH && (g.cle !== cleH || g.v !== vH || bougeH)) {
      this.faitH = { c: [...cible], cle: cleH, v: vH };
      this.travailH = this.semer(u, r, [...cible]);
    }
    const t0 = performance.now();
    while (this.travailH && performance.now() - t0 < 3) if (this.travailH.next().done) this.travailH = null;
    while (this.travail && performance.now() - t0 < Math.min(8, Math.max(5, dt * 200))) if (this.travail.next().done) this.travail = null;
    const [c, h] = [surLeSol(u, this.centre, this.hauteur), surLeSol(u, this.centreH, this.hauteurH)];
    this.regler(this.m, u, s, c);
    this.regler(this.mh, u, s, h);
    this.m.uniforms.grandit.value = Math.min(1, Math.max(0, (D_ARBRES - D) / 900));
    this.mh.uniforms.grandit.value = Math.min(1, Math.max(0, (D_HERBE - D) / 35)) * (0.55 + 0.45 * s.feuille);
    this.mh.uniforms.bord.value = LOIN_HERBE;
    this.mh.uniforms.ecarte.value = 0;
    this.placer([...this.complets, this.souples], c, s);
    this.placer([this.herbes, this.herbesLoin], h, s);
    if (this.herbeLue !== u.paturage.version) {
      this.herbeLue = u.paturage.version;
      const base = u.paturage.base(this.lieuH);
      this.herbes.couper((i) => manque(u, this.cles[i], base));
      this.herbesLoin.couper(() => 1 - base);
    }
    for (const x of [this.herbes, this.herbesLoin]) x.objet.visible = x.n > 0 && D < D_HERBE;
  }

  /** Les touffes proches, dans l'ordre où elles sont dessinées, et l'état de l'herbe qu'elles montrent. */
  private cles: number[] = [];
  private herbeLue = 0;
  private lieuH = { latitude: 0, longitude: 0 };
  private proches: Plante[] = [];
  /** De quel modèle d'arbre complet est chaque plante proche, et de quoi ces modèles sont faits (hauteur 1). */
  private modeles: number[] = [];
  private corps: Pick<Pliage, 'bois' | 'feuilles'>[] = [];
  private readonly plis: Pliage[] = [];
  private pres: Plante[][] = []; private boisLu = 0;
  /** Les arbres complets, sauf ceux qui sont tombés ; ceux qui ont brûlé sont noirs et nus. */
  private garnir(u: Univers): void {
    this.boisLu = u.atteints.version;
    const l = this.pres.map((x) => x.filter((p) => u.atteints.de(p.cle ?? '', u.ansPlantes) !== 'coupe').map((p) => ({ ...p, noir: u.atteints.de(p.cle ?? '', u.ansPlantes) === 'brule' })));
    this.proches = l.flat(); this.modeles = l.flatMap((x, i) => x.map(() => i));
    l.forEach((x, i) => this.complets[i].remplir(x, this.centre));
  }
  /** Le même arbre, en une feuille que l'on peut coucher : ses plis à sa taille, tournés comme lui, et la couleur de ses feuilles. */
  modele(cle: string, h: number): { plis: Pliage; feuille: number } | null {
    const i = this.proches.findIndex((p) => p.cle === cle); if (i < 0) return null;
    const p = this.proches[i], m = this.plis[this.modeles[i]], H = Math.max(...m.points.map((q) => q[1])), [c, s] = [Math.cos(p.cap), Math.sin(p.cap)], q = new Pliage();
    q.points = m.points.map(([x, y, z]): P3 => [((x * c - z * s) * h) / H, (y * h) / H, ((x * s + z * c) * h) / H]); q.facettes = m.facettes;
    return { plis: q, feuille: new THREE.Color(...mix([p.r, p.v, p.b], TEINTES.morte, 0.85 * (1 - (this.m.uniforms.feuille.value as number)) * (1 - p.cone))).getHex() };
  }
  /** Altitude du sol au centre, quand on a planté. */
  private hauteur = 0;
  private hauteurH = 0;
  private regard: Pick<Scene, 'oeil' | 'cible' | 'D' | 'dedans'> | null = null;
  /** Les troncs à moins de six mètres d'un lieu, tels qu'on les voit : vers l'est, vers le nord, rayon (m). Un arbre qui s'est écarté du regard ne gêne pas. */
  troncs(l: { latitude: number; longitude: number }, ans: number): { e: number; n: number; r: number }[] {
    const s = this.regard;
    if (!s || !this.objet.visible) return [];
    const d = direction(l.latitude, l.longitude);
    const [sa, ca, so, co] = [Math.sin(l.latitude), Math.cos(l.latitude), Math.sin(l.longitude), Math.cos(l.longitude)];
    const local = (x: number, y: number, z: number): [number, number] => [-so * x - co * z, -sa * co * x + ca * y + sa * so * z];
    const w = Math.min(1, Math.max(0, (160 - s.D) / 60)) * (1 - (s.dedans ?? 0));
    const lisse = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const r: { e: number; n: number; r: number }[] = [];
    for (const p of this.proches) {
      const R = Math.hypot(p.x, p.y, p.z);
      const [e, n] = local(p.x - d[0] * R, p.y - d[1] * R, p.z - d[2] * R);
      if (e * e + n * n > 36) continue;
      const t = p.vie > 0 ? taille(ans, p.phase, p.vie) : 0.86;
      const L = p.l * (t + (Math.sqrt(t) - t) * 0.5);
      const a = local(p.x - s.cible[0], p.y - s.cible[1], p.z - s.cible[2]);
      const b = local(s.oeil[0] - s.cible[0], s.oeil[1] - s.cible[1], s.oeil[2] - s.cible[2]);
      const [ab, lb] = [a[0] * b[0] + a[1] * b[1], Math.hypot(...b) || 1e-3];
      const k = Math.min(1, Math.max(0, ab / lb / lb));
      let vu = 1 + (lisse(L + 0.6, L + 1.4, Math.hypot(a[0] - b[0] * k, a[1] - b[1] * k)) - 1) * w;
      vu = Math.max(vu, lisse(0, 1.5, -ab / lb));
      if (vu * t < 0.15) continue;
      r.push({ e, n, r: 0.023 * p.h * t * vu });
    }
    return r;
  }

  /** Les arbres à moins de `loin` mètres, avec leur vrai bois et leurs feuilles : tout ce que l'on voit d'eux arrête un corps, une pierre et l'œil. */
  arbres(l: { latitude: number; longitude: number }, ans: number, loin: number): Arbre[] {
    if (!this.regard || !this.objet.visible) return [];
    const d = direction(l.latitude, l.longitude);
    const [sa, ca, so, co] = [Math.sin(l.latitude), Math.cos(l.latitude), Math.sin(l.longitude), Math.cos(l.longitude)];
    const r: Arbre[] = [];
    this.proches.forEach((p, i) => {
      const R = Math.hypot(p.x, p.y, p.z), [x, y, z] = [p.x - d[0] * R, p.y - d[1] * R, p.z - d[2] * R];
      const e = -so * x - co * z, n = -sa * co * x + ca * y + sa * so * z;
      if (e * e + n * n > loin * loin) return;
      const h = p.h * (p.vie > 0 ? taille(ans, p.phase, p.vie) : 0.86);
      if (h < 0.3) return;
      const [cc, ss] = [Math.cos(p.cap), Math.sin(p.cap)], m = this.corps[this.modeles[i]];
      const la = ([a, b, c]: P3): P3 => [(a * cc - c * ss) * h, b * h, (a * ss + c * cc) * h];
      r.push({ cle: p.cle ?? '', noir: p.noir, graine: p.hasard, conifere: p.cone > 0.5, large: 0.3 * h, e, n, h, bois: m.bois.map((b) => ({ a: la(b.a), b: la(b.b), r: b.r * h })), feuilles: (p.noir ? [] : m.feuilles).map((f) => ({ p: la(f.p), r: f.r * h, h: f.h * h })) });
    });
    return r;
  }

  private placer(l: Peuple[], c: V3, { cible, axes: [X, Y, Z], echelle: e }: Scene): void {
    const [x, y, z] = [c[0] - cible[0], c[1] - cible[1], c[2] - cible[2]];
    for (const p of l) {
      p.objet.visible = p.n > 0;
      p.objet.matrix.set(
        X[0] * e, Y[0] * e, Z[0] * e, (x * X[0] + y * Y[0] + z * Z[0]) * e,
        X[1] * e, Y[1] * e, Z[1] * e, (x * X[1] + y * Y[1] + z * Z[1]) * e,
        X[2] * e, Y[2] * e, Z[2] * e, (x * X[2] + y * Y[2] + z * Z[2]) * e,
        0, 0, 0, 1,
      );
      p.objet.matrixWorldNeedsUpdate = true;
    }
  }

  private regler(m: THREE.ShaderMaterial, u: Univers, { D, oeil, cible, lumiere, feuille }: Scene, c: V3): void {
    const n = Math.hypot(...cible) || 1;
    const h = cible.map((v) => v / n) as V3;
    const q = Math.hypot(h[0], h[2]) || 1e-9;
    const est: V3 = [h[2] / q, 0, -h[0] / q];
    const x = m.uniforms;
    (x.haut.value as THREE.Vector3).set(...h);
    (x.est.value as THREE.Vector3).set(...est);
    (x.sud.value as THREE.Vector3).set(est[1] * h[2] - est[2] * h[1], est[2] * h[0] - est[0] * h[2], est[0] * h[1] - est[1] * h[0]);
    (x.oeil.value as THREE.Vector3).set(oeil[0] - c[0], oeil[1] - c[1], oeil[2] - c[2]);
    (x.pied.value as THREE.Vector3).set(cible[0] - c[0], cible[1] - c[1], cible[2] - c[2]);
    x.ecarte.value = Math.min(1, Math.max(0, (160 - D) / 60)) * (1 - (this.regard?.dedans ?? 0));
    // Les ans, comptés depuis une borne ronde : assez précis pour voir pousser.
    x.ans.value = u.ansPlantes;
    x.temps.value = this.temps;
    x.feuille.value = feuille;
    const lieu = { latitude: Math.asin(h[1]), longitude: Math.atan2(-h[2], h[0]) };
    const [e, no] = u.vent(lieu);
    (x.vent.value as THREE.Vector2).set(e, -no).multiplyScalar(CALME ? 0 : m === this.mh ? 0.045 : 0.009);
    for (const k of ['soleil', 'force', 'horizon', 'air', 'visibilite', 'finesse', 'axiome']) x[k].value = lumiere[k].value;
    x.teinteSoleil.value = lumiere.teinte.value;
  }

  /** Les places d'une grille de pas `s` autour d'un point : leur rang, puis leur position tirée au sort dans leur case. */
  private *cases(c: V3, s: number, dedans: number, dehors: number, sel: number): Generator<{ d: V3; loin: number; j: number; i: number }> {
    const n = Math.hypot(...c);
    const [la0, lo0] = [Math.asin(c[1] / n), Math.atan2(-c[2], c[0])];
    const m = Math.ceil(dehors / s);
    const j0 = Math.round((la0 * R0) / s);
    for (let j = j0 - m; j <= j0 + m; j++) {
      const tour = tourDe(j, s);
      const i0 = Math.round((lo0 / (2 * Math.PI)) * tour);
      for (let i = i0 - m; i <= i0 + m; i++) {
        const [x, y] = [(i - i0) * s, (j - j0) * s];
        const loin = Math.hypot(x, y);
        if (loin >= dehors || loin < dedans) continue;
        const rang = ((i % tour) + tour) % tour;
        const p = placeDe(j, rang, tour, s, sel);
        yield { d: direction(p.latitude, p.longitude), loin, j, i: rang };
      }
    }
  }

  private *planter(u: Univers, r: Reglage, c: V3, k0: number): Generator<void> {
    const hc = auTerme(u, lieuDe(c));
    const pres: Plante[][] = this.complets.map(() => []);
    const reste: Plante[] = [];
    let n = 0;
    for (let k = k0; k < ETAGES; k++) {
      const s = PLACE * 2 ** k;
      for (const { d, loin, j, i } of this.cases(c, s, k === k0 ? 0 : CERCLE * 2 ** (k - 1), CERCLE * 2 ** k, k * 7)) {
        if (++n % 24 === 0) yield;
        const cle = `${k}/${j}/${i}`;
        let p = this.places.get(cle);
        if (p === undefined) {
          p = this.arbreEn(u, r, d, k, s, i, j);
          this.places.set(cle, p);
        }
        if (!p) continue;
        if (k === 0 && loin < DETAIL) pres[(p.cone > 0.5 ? 4 : p.parasol > 0.5 ? 2 : 0) + (p.hasard > 0.5 ? 1 : 0)].push(p);
        else reste.push(p);
      }
    }
    this.centre.splice(0, 3, ...c);
    this.hauteur = hc;
    this.pres = pres; this.garnir(u);
    this.souples.remplir(reste, c);
  }

  private arbreEn(u: Univers, r: Reglage, d: V3, k: number, s: number, i: number, j: number): Plante | null {
    const q = hasard(i, j, 90 + k);
    const l = { latitude: Math.asin(d[1]), longitude: Math.atan2(-d[2], d[0]) };
    const alt = auTerme(u, l, Math.max(PAS, s / 7));
    const v = u.vert(l, alt, r);
    // La loi donne la part du sol sous les arbres ; la graine de cette place dit si elle en est.
    if (!v || q >= v.arbres * 0.96) return null;
    const f = forme(v);
    const g = hasard(i, j, 70 + k);
    const h = hauteurArbre(v) * (0.75 + 0.5 * g);
    const large = h * (0.27 * (1 - f.parasol - f.cone) + 0.42 * f.parasol + 0.16 * f.cone);
    const t = teinteArbre(v, f);
    // Un bouquet couvre sa case : serré en forêt, à peine plus large qu'un arbre dans la savane.
    const l2 = k ? Math.max(large, large + (s * 0.62 - large) * v.arbres ** 1.5) : large;
    const R = R0 + alt - (k ? 0.04 * h : 0);
    return { x: d[0] * R, y: d[1] * R, z: d[2] * R, cap: g * 6.28, h, l: l2, cone: f.cone, parasol: f.parasol, phase: hasard(i, j, 50), vie: k ? 0 : dureeVie(v, g), hasard: g, r: t[0], v: t[1], b: t[2], ne: this.temps, cle: `${k}/${j}/${i}` };
  }

  private *semer(u: Univers, r: Reglage, c: V3): Generator<void> {
    const hc = auTerme(u, lieuDe(c));
    const touffes: [Plante[], Plante[]] = [[], []];
    const cles: number[] = [];
    let n = 0;
    for (const [s, dedans, dehors, k] of [[TOUFFE, 0, PORTEE_HERBE, 1], [TOUFFE * 3.4, PORTEE_HERBE, LOIN_HERBE, 1.5]]) for (const { d, j, i } of this.cases(c, s, dedans, dehors, SEL_TOUFFE)) {
      if (++n % 24 === 0) yield;
      const la = { latitude: Math.asin(d[1]), longitude: Math.atan2(-d[2], d[0]) };
      const alt = auTerme(u, la);
      const v = u.vert(la, alt, r);
      if (!v || !touffeLa(i, j, v.herbe)) continue;
      // Broutée, elle est plus courte ; de loin, on ne distingue plus une touffe d'une autre.
      if (k === 1) cles.push(cleTouffe(j, i));
      const t = teinteHerbe(v);
      const g = hasard(i, j, 34);
      const h = (0.12 + 0.75 * (1 - Math.exp(-v.pousse / 0.5))) * (0.6 + 0.8 * g) * (1 - 0.45 * v.arbres) * k;
      const R = R0 + alt;
      touffes[k === 1 ? 0 : 1].push({ x: d[0] * R, y: d[1] * R, z: d[2] * R, cap: g * 6.28, h, l: h, cone: 0, parasol: 0, phase: 0, vie: 0, hasard: g, r: t[0], v: t[1], b: t[2], ne: -1 });
    }
    this.centreH.splice(0, 3, ...c);
    this.hauteurH = hc;
    this.lieuH = lieuDe(c);
    const base = u.paturage.base(this.lieuH);
    touffes[0].forEach((t, i) => { t.phase = manque(u, cles[i], base); });
    for (const t of touffes[1]) t.phase = 1 - base;
    [this.cles, this.herbeLue] = [cles, u.paturage.version];
    this.herbes.remplir(touffes[0], c);
    this.herbesLoin.remplir(touffes[1], c);
  }
}
/** Ce qui manque à une touffe (0 à 1) ; au-delà de 1, elle a brûlé. */
const manque = (u: Univers, cle: number, base: number): number => { const r = 1 - u.paturage.reste(cle, base); return u.paturage.brulees.has(cle) ? 1.001 + r : r; };
const lieuDe = (c: V3) => ({ latitude: Math.asin(c[1] / (Math.hypot(...c) || 1)), longitude: Math.atan2(-c[2], c[0]) });
/** On plante sur le sol tel qu'il sera à la fin de sa mue. */
function auTerme(u: Univers, { latitude, longitude }: { latitude: number; longitude: number }, maille = PAS): number {
  const s = u.relief!;
  return s.terme ? s.terme(latitude, longitude, maille) : s.a(latitude, longitude, maille);
}
/** Le sol a bougé depuis qu'on a planté là : tout le bosquet monte ou descend avec lui. */
function surLeSol(u: Univers, c: V3, h: number): V3 {
  const l = lieuDe(c);
  const k = 1 + (u.relief!.a(l.latitude, l.longitude) - h) / (Math.hypot(...c) || 1);
  return [c[0] * k, c[1] * k, c[2] * k];
}
const CALME = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
