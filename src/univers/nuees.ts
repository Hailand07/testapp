import * as THREE from 'three';
import type { V3 } from './astres';
import { direction, R0 } from './relief';
import { MUR } from './souffles';
import type { Univers } from './univers';

/**
 * Les nuages : des volumes de papier plié, posés là où le ciel est couvert (souffles.ts), à la taille qui convient au regard.
 * Vus de l'espace, un pli couvre cent cinquante kilomètres ; vus du sol, un seul. Un cyclone a ses propres plis, enroulés autour de l'œil.
 * Aucun calcul de loi ici.
 */
const MAX = 11000;
const PETIT = 1100;
const GRAND = 175000;
const ALTITUDE = 1500;

const SOMMET = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 bar; attribute vec4 ou; attribute vec4 etre;
  uniform vec3 oeil; uniform vec3 pied; uniform vec3 glisse; uniform float ecarte; uniform float grandit; uniform float passe; uniform float plat; uniform float haut0;
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; flat varying float fG;
  float ha(float n) { return fract(sin(n * 78.233 + etre.w * 412.7) * 4375.5453); }
  void main() {
    vec3 h = normalize(ou.xyz);
    vec3 est = normalize(vec3(h.z, 0.0, -h.x) + vec3(1e-6, 0.0, 0.0)); vec3 nord = cross(h, est);
    float t = mix(etre.x, etre.y, passe) * grandit;
    // Aucun n'est plié comme son voisin.
    float n = 0.8 + 0.4 * ha(position.x * 3.0 + position.z * 7.0 + position.y);
    float c = cos(ou.w), s = sin(ou.w);
    vec2 q = position.xz * vec2(1.15, 0.85) * t * n;
    q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    float y = position.y * t * plat * (0.75 + 0.5 * ha(position.y * 5.0 + position.x));
    vec3 base = etre.z * ou.xyz - pied + glisse;
    vec3 p0 = base + h * haut0;
    if (ecarte > 0.0) {
      // Entre l'œil et ce qu'on regarde, les nuages s'ouvrent ; et rien ne se colle à l'œil.
      vec3 b = oeil - pied;
      float k = clamp(dot(p0, b) / max(dot(b, b), 1.0), 0.0, 1.0);
      float f = smoothstep(t * 1.1, t * 1.9, length(p0 - b * k));
      q *= mix(1.0, f, ecarte); y *= mix(1.0, f, ecarte); t *= mix(1.0, f, ecarte);
    }
    vec4 p = modelViewMatrix * vec4(p0 + est * q.x + nord * q.y + h * y, 1.0);
    vP = p.xyz; vBar = bar; vH = mat3(modelViewMatrix) * h; fG = ha(position.x + 2.0 * position.z + 11.0 * position.y);
    gl_Position = projectionMatrix * p;
    if (t < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const FACETTE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; flat varying float fG;
  uniform vec3 soleil; uniform float force; uniform vec3 teinteSoleil; uniform vec3 horizon; uniform float air; uniform float visibilite; uniform float finesse; uniform float axiome; uniform float sombre; uniform float portee;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    if (dot(n, vP) > 0.0) n = -n;
    vec3 haut = normalize(vH);
    vec3 w = fwidth(vBar);
    vec3 e = vBar / max(w, 1e-6);
    float pli = (1.0 - smoothstep(finesse * 0.6, finesse * 0.6 + 0.9, min(e.x, min(e.y, e.z)))) * (1.0 - smoothstep(0.10, 0.28, max(w.x, max(w.y, w.z))));
    // En Axiome, on voit à travers : il ne reste que les plis.
    float net = exp(-length(vP) / portee);
    if (axiome > 0.5 && pli * net < 0.3) discard;
    float jour = smoothstep(-0.1, 0.12, dot(haut, soleil));
    vec3 ciel = vec3(0.86, 0.95, 1.12);
    float dessous = 0.5 + 0.5 * dot(n, haut);
    // Le soleil traverse un peu le papier.
    float l = max(dot(n, soleil), 0.0) + 0.16 * (1.0 - max(dot(n, soleil), 0.0));
    vec3 vu = vec3(0.74, 0.75, 0.77) * (0.90 + 0.14 * fG) * (0.05 * ciel + (0.12 + 0.22 * dessous) * jour * ciel + 0.72 * l * l * smoothstep(-0.06, 0.1, dot(haut, soleil)) * force * teinteSoleil);
    vu *= mix(1.0, mix(0.45, 0.9, dessous), sombre);
    vu = mix(vu, vu * 0.8, 0.35 * pli);
    vu = mix(vu, horizon, air * (1.0 - exp(-length(vP) / visibilite)));
    vec3 traits = vec3(0.30) * net;
    gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);
    #include <colorspace_fragment>
  }`;

/** Un nuage : un socle plat à six pans, une épaule, un sommet. Rayon et hauteur : 1. */
function pliage(): THREE.InstancedBufferGeometry {
  const p: number[] = [];
  const socle: number[] = [];
  const A = (i: number, r: number, y: number, t = 0) => [Math.cos(((i + t) * Math.PI) / 3) * r, y, Math.sin(((i + t) * Math.PI) / 3) * r];
  for (let i = 0; i < 6; i++) {
    const [a, b, c, d] = [A(i, 1, 0), A((i + 1) % 6, 1, 0), A(i, 0.72, 0.62, 0.5), A((i + 1) % 6, 0.72, 0.62, 0.5)];
    p.push(...a, ...c, ...b, ...b, ...c, ...d, ...c, 0, 1, 0, ...d);
    socle.push(...a, ...b, 0, -0.05, 0);
  }
  // Le dessous en dernier : vu de l'espace, on ne le dessine pas.
  p.push(...socle);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('bar', new THREE.Float32BufferAttribute(Array.from({ length: p.length }, (_, i) => (i % 9 === 0 || i % 9 === 4 || i % 9 === 8 ? 1 : 0)), 3));
  g.setAttribute('ou', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('etre', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

const tirer = (a: number, b: number, c: number): number => {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

export interface Regard { D: number; oeil: V3; cible: V3; axes: [V3, V3, V3]; echelle: number; k: number; lieu: { latitude: number; longitude: number }; lumiere: Record<string, THREE.IUniform>; relief: number; sombre: number; /** Secondes de vent depuis la dernière image. */ souffle: number; /** De 0 à 1 : on interroge le sol, les nuages se replient pour le laisser voir. */ ouvre: number }

/** Une couche de nuages d'une certaine taille ; il y en a deux, pour passer de l'une à l'autre sans saut. */
class Couche {
  readonly objet: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  L = 0;
  part = 0;
  n = 0;
  private tailles = new Map<number, number>();
  private travail: Generator<void> | null = null;
  private age = 9;
  private passe = 1;
  private prets = 0;
  /** De combien le vent a porté toute la couche (m, vers l'est et vers le nord). */
  private porte: [number, number] = [0, 0];

  constructor() {
    const m = new THREE.ShaderMaterial({
      vertexShader: SOMMET, fragmentShader: FACETTE, side: THREE.DoubleSide,
      uniforms: {
        oeil: { value: new THREE.Vector3() }, pied: { value: new THREE.Vector3() }, glisse: { value: new THREE.Vector3() }, ecarte: { value: 0 }, grandit: { value: 0 }, passe: { value: 1 }, plat: { value: 0.3 }, haut0: { value: 0 }, sombre: { value: 0 }, portee: { value: 1 },
        soleil: { value: null }, force: { value: 1 }, teinteSoleil: { value: null }, horizon: { value: null }, air: { value: 0 }, visibilite: { value: 1 }, finesse: { value: 1 }, axiome: { value: 0 },
      },
    });
    this.objet = new THREE.Mesh(pliage(), m);
    this.objet.frustumCulled = false;
    this.objet.matrixAutoUpdate = false;
    this.objet.visible = false;
  }

  commencer(L: number): void {
    this.L = L;
    this.objet.geometry.setDrawRange(0, L > 40000 ? 54 : 72);
    this.tailles.clear();
    this.travail = null;
    this.age = 9;
    this.prets = 0;
    this.objet.geometry.instanceCount = this.n = 0;
  }
  get pret(): boolean { return this.prets > 0; }

  maj(dt: number, u: Univers, r: Regard, budget: number): void {
    this.age += dt;
    this.passe = Math.min(1, this.passe + dt / 1.2);
    if (this.L < 20000) {
      const [e, n] = u.vent(r.lieu);
      this.porte = [this.porte[0] + e * 1.4 * r.souffle, this.porte[1] + n * 1.4 * r.souffle];
    }
    if (!this.travail && (this.age > 1.4 || !this.prets)) { this.travail = this.semer(u, r); this.age = 0; }
    for (const t0 = performance.now(); this.travail && performance.now() - t0 < budget; ) if (this.travail.next().done) this.travail = null;
    this.regler(r);
  }

  private *semer(u: Univers, r: Regard): Generator<void> {
    const L = this.L;
    const porte: [number, number] = [...this.porte];
    const la0 = r.lieu.latitude - porte[1] / R0;
    const lo0 = r.lieu.longitude - porte[0] / (R0 * Math.max(0.05, Math.cos(la0)));
    // Jusqu'où : l'horizon, ou assez loin pour remplir l'image.
    const loin = L > 60000 ? 1.52 * R0 : 30 * L;
    const [ou, etre, noms] = [new Float32Array(MAX * 4), new Float32Array(MAX * 4), new Map<number, number>()];
    const tours = L > 30000 ? u.cyclones : [];
    let k = 0;
    const m = Math.ceil(loin / L);
    const j0 = Math.round((la0 * R0) / L);
    const [ca, sa] = [Math.cos(la0), Math.sin(la0)];
    let vus = 0;
    const poser = (la: number, lo: number, taille: number, cle: number, cap: number, hasard: number) => {
      const [x, y, z] = [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
      ou.set([x, y, z, cap], k * 4);
      etre.set([this.tailles.get(cle) ?? 0, taille, R0, hasard], k * 4);
      noms.set(cle, taille);
      k++;
    };
    for (let j = j0 - m; j <= j0 + m; j++) {
      const la = (j * L) / R0;
      if (Math.abs(la) > Math.PI / 2 - 0.3 * (L / R0)) continue;
      const tour = Math.max(1, Math.round((2 * Math.PI * R0 * Math.cos(la)) / L));
      const mi = Math.min(Math.floor(tour / 2), Math.ceil(m / 1));
      const i0 = Math.round((lo0 / (2 * Math.PI)) * tour);
      for (let i = i0 - mi; i < i0 + mi + (2 * mi === tour ? 0 : 1); i++) {
        if (k >= MAX - 700) break;
        const im = ((i % tour) + tour) % tour;
        const h = tirer(im, j, L);
        const lat = la + ((tirer(im, j, L + 1) - 0.5) * 0.8 * L) / R0;
        const lon = ((im + (tirer(im, j, L + 2) - 0.5) * 0.8) / tour) * 2 * Math.PI;
        const cos = Math.sin(lat) * sa + Math.cos(lat) * ca * Math.cos(lon - lo0);
        if (cos < Math.cos(loin / R0)) continue;
        if (++vus % 48 === 0) yield;
        // Là où il est vraiment, une fois porté par le vent.
        const l = { latitude: Math.max(-1.55, Math.min(1.55, lat + porte[1] / R0)), longitude: lon + porte[0] / (R0 * Math.max(0.05, Math.cos(lat))) };
        let pres = false;
        for (const t of tours) if (Math.hypot((l.latitude - t.latitude), Math.atan2(Math.sin(l.longitude - t.longitude), Math.cos(l.longitude - t.longitude)) * Math.cos(l.latitude)) * R0 < 6.5e5 * Math.min(1, t.force / 40)) pres = true;
        const cv = pres ? 0 : u.nuages(l);
        const cle = (j + 200000) * 400000 + im;
        const taille = cv > 0.08 + 0.75 * h ? L * (0.26 + 0.44 * cv) * (0.6 + 0.9 * tirer(im, j, L + 4)) * Math.min(1, (cv - 0.08 - 0.75 * h) / 0.2 + 0.2) : 0;
        if (taille || this.tailles.get(cle)) poser(lat, lon, taille, cle, h * 40, tirer(im, j, L + 3));
      }
    }
    // Les cyclones : deux bras qui s'enroulent, des plis serrés près du mur, plus lâches au bord.
    for (const [q, t] of tours.entries()) {
      const f = Math.min(1, t.force / 40);
      for (let i = 0; i < 110 && k < MAX; i++) {
        const x = i / 110;
        const rr = MUR * 0.75 * Math.exp(x * 2.9) * (0.92 + 0.16 * tirer(i, 7, 1));
        const a = t.sens * (-1.9 * Math.log(rr / MUR + 0.2) + (i % 2) * Math.PI + 0.35 * (tirer(i, 3, 2) - 0.5) - t.age * 2.2e-5 * -1);
        const la = t.latitude + (rr * Math.sin(a)) / R0;
        const lo = t.longitude + (rr * Math.cos(a)) / (R0 * Math.max(0.1, Math.cos(la)));
        poser(la, lo, f * (26000 + rr * 0.17) * (0.8 + 0.4 * tirer(i, 5, 3)), -(q * 200 + i + 1), a, tirer(i, 9, 4));
        if (i % 40 === 0) yield;
      }
    }
    const g = this.objet.geometry;
    for (const [nom, t] of [['ou', ou], ['etre', etre]] as const) {
      const a = g.getAttribute(nom) as THREE.InstancedBufferAttribute;
      (a.array as Float32Array).set(t.subarray(0, k * 4));
      a.clearUpdateRanges();
      a.addUpdateRange(0, k * 4);
      a.needsUpdate = true;
    }
    g.instanceCount = this.n = k;
    this.tailles = noms;
    this.passe = this.prets ? 0 : 1;
    this.prets++;
  }

  private regler(r: Regard): void {
    const x = this.objet.material.uniforms;
    const { cible, oeil, axes: [X, Y, Z], echelle: e, lumiere } = r;
    const n = Math.hypot(...cible) || 1;
    // Le sommet est compté depuis le point regardé : au sol, un mètre reste un mètre.
    (x.pied.value as THREE.Vector3).set(...cible);
    (x.oeil.value as THREE.Vector3).set(...oeil);
    const h = direction(r.lieu.latitude, r.lieu.longitude);
    const q = Math.hypot(h[0], h[2]) || 1e-9;
    const E: V3 = [h[2] / q, 0, -h[0] / q];
    const N: V3 = [h[1] * E[2] - h[2] * E[1], h[2] * E[0] - h[0] * E[2], h[0] * E[1] - h[1] * E[0]];
    const [de, dn] = this.porte;
    (x.glisse.value as THREE.Vector3).set(E[0] * de + N[0] * dn, E[1] * de + N[1] * dn, E[2] * de + N[2] * dn);
    const pres = Math.min(1, Math.max(0, (2.2e5 - r.D) / 1e5));
    x.ecarte.value = pres;
    const loinAxiome = Math.min(1, Math.max(0, (r.D - 3e4) / 5e4));
    x.grandit.value = Math.min(1, this.part) * (1 - Math.max(0, lumiere.axiome.value) * loinAxiome) * (1 - r.ouvre);
    x.passe.value = this.passe;
    x.plat.value = this.L < 5000 ? 0.42 : Math.max(0.2, 0.42 * (5000 / this.L) ** 0.45);
    x.haut0.value = Math.max(ALTITUDE * r.relief, n - R0 + 900 * r.relief) + this.L * 0.03;
    x.sombre.value = r.sombre;
    x.portee.value = (9000 + r.D * 2) * e;
    for (const k of ['soleil', 'force', 'horizon', 'air', 'visibilite', 'finesse', 'axiome']) x[k].value = lumiere[k].value;
    x.teinteSoleil.value = lumiere.teinte.value;
    this.objet.matrix.set(X[0] * e, Y[0] * e, Z[0] * e, 0, X[1] * e, Y[1] * e, Z[1] * e, 0, X[2] * e, Y[2] * e, Z[2] * e, 0, 0, 0, 0, 1);
    this.objet.matrixWorldNeedsUpdate = true;
    this.objet.visible = this.n > 0 && x.grandit.value > 0.01;
  }
}

export class Nuees {
  readonly objet = new THREE.Group();
  private readonly couches = [new Couche(), new Couche()];
  private active = 0;

  constructor() {
    this.objet.add(...this.couches.map((c) => c.objet));
  }
  get nombre(): number {
    return this.couches[this.active].n;
  }

  maj(dt: number, u: Univers, r: Regard): void {
    this.objet.visible = !!u.pluies && r.D < 4e8;
    if (!this.objet.visible) return;
    const veut = Math.log2(Math.min(GRAND, Math.max(PETIT, r.D * 0.05)) / PETIT);
    let c = this.couches[this.active];
    // On ne change de taille que si l'écart est net : sinon on hésiterait à la frontière.
    if (!c.L || Math.abs(Math.log2(c.L / PETIT) - veut) > 0.75) {
      const autre = this.couches[1 - this.active];
      if (!c.L || autre.part < 0.05) {
        this.active = 1 - this.active;
        c = this.couches[this.active];
        c.commencer(Math.round(PETIT * 2 ** (Math.round(veut))));
      }
    }
    for (const [i, x] of this.couches.entries()) {
      if (!x.L) continue;
      const vise = i === this.active || !c.pret ? 1 : 0;
      if (x.pret) x.part += (vise - x.part) * (1 - Math.exp(-dt * 3));
      if (i === this.active || x.part > 0.04) x.maj(dt, u, r, i === this.active ? Math.max(3, dt * 120) : 1);
      else { x.part = 0; x.objet.visible = false; }
    }
  }
}
