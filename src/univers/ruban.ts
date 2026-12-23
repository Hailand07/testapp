import * as THREE from 'three';
import type { V3 } from './astres';
import { BANDES, T_GLACE } from './climat';
import { BERGE, demiLargeur, type Eaux, type Flots, type Moment, PLAINE, PLIS } from './eaux';
import { R0 } from './relief';

/**
 * Les rivières : des bandes de papier pliées le long du lit, à leur vraie largeur de près, jamais plus fines qu'un trait de loin.
 * Des traits glissent dessus dans le sens du courant. Aucun calcul de loi ici.
 */
export const EAU_ICI = /* glsl */ `
  uniform sampler2D nappes; uniform float lacs[64]; uniform float mer;
  /** Le niveau de l'eau dans une direction du globe : la mer, ou le lac d'un creux fermé tant que la mer n'y entre pas. */
  float niveauEau(vec3 d) {
    vec2 q = textureLod(nappes, vec2(atan(-d.z, d.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265), 0.0).rg * 255.0;
    int i = int(q.x + 0.5);
    return i == 0 ? mer : (lacs[i - 1] > 9e4 ? mer : lacs[i - 1]);
  }`;

/** Mailles tracées au plus, de loin et de près. */
const MAX = 12000;
const MAX_PRES = 5000;

export class Rubans {
  /** Vu de dessous, le ruban cacherait le fond. */
  voile = false;
  readonly objet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly centre: V3 = [0, 0, 0];
  /** Altitude du sol au centre, quand on a tracé. */
  private hauteur = 0;
  private fait = { D: 0, v: null as Flots | null, c: [0, 0, 0] as V3 };
  /** Le tracé en cours : quelques millisecondes par image, l'ancien reste visible en attendant. */
  private travail: Generator<void> | null = null;
  /** Rivières tracées, pour mesurer. */
  mailles = 0;

  constructor(u: Record<string, THREE.IUniform>) {
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      uniforms: { ...u, temps: { value: 0 }, poids: { value: new THREE.Vector4(0.25, 0.25, 0.25, 0.25) }, annee: { value: 1 } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 cote; attribute vec4 eau; attribute float grain; attribute vec4 crue; attribute float lit; uniform vec4 poids; uniform float annee;
        uniform vec3 centreRuban; uniform float relief; uniform float axiome; uniform float parPixel; uniform float gamma; uniform float temperatures[${BANDES}];
        uniform sampler2D climat;
        ${EAU_ICI}
        float berge(float w) { return (w < lit ? ${BERGE} : ${PLAINE}) * (w - lit); }
        varying float vTravers; varying float vLong; varying float vPx; varying float vForce; varying vec3 vP; varying vec3 vH; varying float vSous; varying float vT;
        void main() {
          vec3 h = normalize(position + centreRuban);
          // En crue, elle s'élargit et monte ; au-delà de son lit, elle s'étale sur la plaine.
          float large = eau.x * sqrt(max(0.0, dot(crue, poids) * annee));
          float haute = eau.w + berge(large) - berge(eau.x);
          // Près de la mer, même basse, elle ne descend pas sous elle : elle traverse le delta jusqu'au bord.
          if (eau.w > mer) haute = max(haute, mer + 0.4);
          vec4 q = modelViewMatrix * vec4(position + h * haute * relief, 1.0);
          float k = length(mat3(modelViewMatrix) * h);
          float px = parPixel * length(q.xyz);
          // Jamais plus fine qu'un trait : plus une rivière est grosse, plus son trait l'est.
          float mince = (0.75 + 0.4 * eau.z) * px;
          float w = max(large * 1.3, mince);
          vTravers = eau.y; vPx = w / px; vForce = min(1.0, eau.z);
          vec4 p = modelViewMatrix * vec4(position + cote * eau.y * w + h * haute * relief, 1.0);
          vH = mat3(modelViewMatrix) * h / k;
          vSous = haute - niveauEau(h);
          float u = clamp((h.y + 1.0) * ${(BANDES / 2).toFixed(1)} - 0.5, 0.0, ${(BANDES - 1.001).toFixed(3)}); int i = int(u);
          vT = mix(temperatures[i], temperatures[i + 1], u - float(i)) + textureLod(climat, vec2(atan(-h.z, h.x) / 6.2831853 + 0.5, asin(clamp(h.y, -1.0, 1.0)) / 3.14159265 + 0.5), 0.0).b - gamma * max(0.0, eau.w - mer) / 1000.0;
          // De loin le sol est taillé gros : la rivière passe un peu devant lui.
          p.xyz *= 1.0 - 0.001 - 0.0035 * smoothstep(0.5, 2.0, px) - 0.011 * smoothstep(0.02, 0.09, px / max(eau.x, 0.5));
          vP = p.xyz;
          vLong = grain;
          gl_Position = projectionMatrix * p;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying float vTravers; varying float vLong; varying float vPx; varying float vForce; varying vec3 vP; varying vec3 vH; varying float vSous; varying float vT;
        uniform float axiome; uniform vec3 soleil; uniform float force; uniform vec3 teinte; uniform vec3 horizon; uniform float air; uniform float visibilite; uniform float finesse; uniform float temps; uniform float parPixel;
        void main() {
          #include <logdepthbuf_fragment>
          // Sous un lac ou sous la mer, plus de rivière.
          if (vSous < 0.0) discard;
          float bord = smoothstep(1.0, 1.0 - min(0.8, 0.6 / vPx), abs(vTravers));
          vec3 haut = normalize(vH);
          float jour = smoothstep(-0.1, 0.12, dot(haut, soleil));
          float gel = smoothstep(${T_GLACE.toFixed(2)} + 1.0, ${T_GLACE.toFixed(2)} - 1.0, vT);
          // Le courant : des traits de papier clair qui descendent.
          float par = parPixel * length(vP);
          float e = log2(par * 90.0); float L = exp2(ceil(e));
          float voies = floor(clamp(vPx / 9.0, 0.0, 5.0));
          float v = vTravers * 0.5 + 0.5;
          float voie = voies < 1.0 ? 0.0 : floor(v * voies);
          float s = fract(vLong / L + fract(voie * 0.618) + temps * 0.35);
          float trait = voies < 1.0 ? 1.0 : 1.0 - smoothstep(finesse * 0.4, finesse * 0.4 + 0.9, abs(fract(v * voies) - 0.5) / voies * 2.0 * vPx);
          float file = trait * smoothstep(0.0, 0.08, s) * smoothstep(0.5, 0.2, s) * (1.0 - gel);
          vec3 base = mix(vec3(0.055, 0.20, 0.285), vec3(0.60, 0.655, 0.70), gel);
          vec3 vu = base * (0.07 * vec3(0.8, 0.95, 1.25) + 0.21 * jour * vec3(0.8, 0.95, 1.25) + 1.12 * max(dot(haut, soleil), 0.0) * jour * force * teinte);
          vu = mix(vu, vu * 2.4 + 0.02, file * (voies < 1.0 ? 0.2 : 0.75));
          vu = mix(vu, horizon, air * (1.0 - exp(-length(vP) / visibilite)));
          float fond = exp(-length(vP) / visibilite * air * 0.9);
          vec3 traits = mix(vec3(0.0168, 0.0176, 0.0212), vec3(0.62), fond * (voies < 1.0 ? 0.3 + 0.7 * file : max(file, 0.75 * (1.0 - smoothstep(0.0, 1.6, (1.0 - abs(vTravers)) * vPx)))));
          gl_FragColor = vec4(mix(vu, traits, axiome), bord * mix(mix(0.75, 1.0, vForce), 1.0, step(1.0, voies)));
          #include <colorspace_fragment>
        }`,
    });
    this.objet = new THREE.Mesh(new THREE.BufferGeometry(), m);
    this.objet.matrixAutoUpdate = false;
    this.objet.frustumCulled = false;
    this.objet.renderOrder = 2;
    this.objet.visible = false;
    m.uniforms.centreRuban = { value: new THREE.Vector3() };
  }

  /** `oeil` et `cible` dans le repère du globe (m) ; `poser` rend la matrice d'un point du globe. */
  maj(dt: number, eaux: Eaux, flots: Flots, cible: V3, D: number, poser: (o: THREE.Object3D, centre: V3) => void, mer: number, sol: (d: V3, terme: boolean) => number, moment: Moment | null = null): void {
    if (moment) {
      this.objet.material.uniforms.poids.value.set(...moment.poids);
      this.objet.material.uniforms.annee.value = moment.annee;
    }
    this.objet.material.uniforms.temps.value = (this.objet.material.uniforms.temps.value - dt) % 1000;
    const f = this.fait;
    const bouge = Math.hypot(cible[0] - f.c[0], cible[1] - f.c[1], cible[2] - f.c[2]);
    const portee = Math.min(1.45 * R0, Math.max(60000, D * (D < 3e5 ? 3 : 1.4)));
    if (!this.travail && (f.v !== flots || D > f.D * 1.35 || D < f.D / 1.35 || bouge > portee * 0.22)) {
      this.fait = { D, v: flots, c: cible };
      this.travail = this.construire(eaux, flots, cible, portee * 1.25, D, mer, sol);
    }
    for (const t0 = performance.now(); this.travail && performance.now() - t0 < Math.min(7, Math.max(4, dt * 200)); ) if (this.travail.next().done) this.travail = null;
    // Le sol bouge encore, ou a bougé depuis le tracé : la rivière reste posée dessus.
    const [cx, cy, cz] = this.centre;
    const n = Math.hypot(cx, cy, cz);
    const k = n ? 1 + (sol([cx / n, cy / n, cz / n], false) - this.hauteur) / n : 1;
    poser(this.objet, [cx * k, cy * k, cz * k]);
    this.objet.visible = this.mailles > 0 && !this.voile;
  }

  private *construire(e: Eaux, flots: Flots, cible: V3, portee: number, D: number, mer: number, sol: (d: V3, terme: boolean) => number): Generator<void> {
    const { p, aval } = e;
    const q = flots.debit;
    const n0 = Math.hypot(...cible) || 1;
    const c = cible.map((x) => (x / n0) * R0) as V3;
    const hc = sol(cible.map((x) => x / n0) as V3, true);
    // Les plus grosses d'abord : on compte par ordre de grandeur, puis on fixe le seuil.
    const pris: number[] = [];
    const rangs = new Uint32Array(160);
    const rang = (x: number) => Math.min(159, Math.max(0, Math.floor(Math.log2(x) * 6 + 12)));
    for (let i = 0; i < e.n; i++) {
      if (i % 16384 === 0) yield;
      if (q[i] < 0.4 || aval[i] < 0) continue;
      const [x, y, z] = [p[3 * i] - c[0], p[3 * i + 1] - c[1], p[3 * i + 2] - c[2]];
      if (x * x + y * y + z * z > portee * portee) continue;
      pris.push(i);
      rangs[rang(q[i])]++;
    }
    let seuil = 159;
    for (let s = rangs[159]; seuil > 0 && s + rangs[seuil - 1] < (D < 6e5 ? MAX_PRES : MAX); ) s += rangs[--seuil];
    const liste = pris.filter((i) => rang(q[i]) >= seuil);
    /** Un lit plus creux que la mer, mais au milieu des terres : l'eau y est au moins à son niveau. */
    const niveau = (i: number) => (flots.surface[i] > mer || sol([p[3 * i] / R0, p[3 * i + 1] / R0, p[3 * i + 2] / R0], true) < mer ? flots.surface[i] : mer + 0.5);
    const plis = D < 6e5 ? PLIS : D < 4e6 ? 2 : 1;
    const N = liste.length * plis * 4;
    const [pos, cote, eau, grain] = [new Float32Array(N * 3), new Float32Array(N * 3), new Float32Array(N * 4), new Float32Array(N)];
    const [crue, lit] = [new Float32Array(N * 4), new Float32Array(N)];
    const index = new Uint32Array(liste.length * plis * 6);
    const [a, b, d, g] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
    /** Le travers du courant en un point : celui de la moyenne des deux plis voisins, pour qu'ils se joignent. */
    const travers = (i: number, k: number, r: number[]) => {
      const pas = PLIS / plis;
      if (k === 0 && aval[i + 1] === i && i + 1 < e.n) e.point(i + 1, PLIS - pas, d);
      else e.point(i, Math.max(0, k - pas), d);
      if (k === PLIS && aval[aval[i]] >= 0) e.point(aval[i], pas, g);
      else e.point(i, Math.min(PLIS, k + pas), g);
      const [x, y, z] = [g[0] - d[0], g[1] - d[1], g[2] - d[2]];
      e.point(i, k, d);
      const t = [y * d[2] - z * d[1], z * d[0] - x * d[2], x * d[1] - y * d[0]];
      const l = Math.hypot(t[0], t[1], t[2]) || 1;
      r[0] = t[0] / l; r[1] = t[1] / l; r[2] = t[2] / l;
    };
    const plusGros = Math.log2(2 ** ((seuil - 12) / 6) + 1);
    const tour = D > 1e5 ? 2 ** 23 : 2 ** 17;
    let v = 0;
    let o = 0;
    const t = [0, 0, 0];
    for (const i of liste) {
      if (o % 1536 === 0) yield;
      const j = aval[i];
      const [hi, hj] = [niveau(i), niveau(j)];
      const [wi, wj] = [demiLargeur(q[i]), Math.min(demiLargeur(q[j]), demiLargeur(q[i]) * 1.25)];
      // Le chemin, compté depuis une borne : assez précis pour des traits d'un mètre.
      const borne = Math.floor(e.chemin[j] / tour) * tour;
      const gros = Math.min(2.2, Math.max(0.15, (Math.log2(q[i] + 1) - plusGros) / 5));
      for (let k = 0; k < plis; k++) {
        for (const x of [k, k + 1]) {
          const K = (x * PLIS) / plis;
          const u = x / plis;
          e.point(i, K, a);
          travers(i, K, t);
          b[0] = a[0]; b[1] = a[1]; b[2] = a[2];
          for (const cc of [-1, 1]) {
            pos.set([b[0] - c[0], b[1] - c[1], b[2] - c[2]], v * 3);
            cote.set(t, v * 3);
            eau.set([wi + (wj - wi) * u, cc, gros, hi + (hj - hi) * u + 0.05], v * 4);
            for (let s = 0; s < 4; s++) crue[v * 4 + s] = flots.crues[4 * i + s] * (1 - u) + flots.crues[4 * j + s] * u;
            lit[v] = e.creux(i) * (1 - u) + e.creux(j) * u;
            grain[v] = e.chemin[i] - borne + (e.chemin[j] - e.chemin[i]) * u;
            v++;
          }
        }
        index.set([v - 4, v - 3, v - 2, v - 3, v - 1, v - 2], o);
        o += 6;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('cote', new THREE.BufferAttribute(cote, 3));
    geo.setAttribute('eau', new THREE.BufferAttribute(eau, 4));
    geo.setAttribute('crue', new THREE.BufferAttribute(crue, 4));
    geo.setAttribute('lit', new THREE.BufferAttribute(lit, 1));
    geo.setAttribute('grain', new THREE.BufferAttribute(grain, 1));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.mailles = liste.length;
    this.centre.splice(0, 3, ...c);
    this.hauteur = hc;
    this.objet.geometry.dispose();
    this.objet.geometry = geo;
    (this.objet.material.uniforms.centreRuban.value as THREE.Vector3).set(...c);
  }
}
