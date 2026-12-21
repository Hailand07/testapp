import * as THREE from 'three';
import { ambiance } from '../monde/ambiance';
import { attitude, CORPS, melanger, REPOS, SEGMENTS, squelette } from '../marcheur/pose';
import { couleurDesTraits, majResolution } from '../rendu/vectoriel';
import { FlechesCorps, type ForceAffichee } from '../visualisation/flechesCorps';
import { TraitsVivants } from '../visualisation/vues';
import { ASTRES, DEG, type V3 } from './astres';
import { BANDES, T_GLACE } from './climat';
import etoiles from './donnees/etoiles.json';
import terres from './donnees/terres.json';
import { moins, norme } from './gravitation';
import type { Univers } from './univers';
import type { Vue } from './vue';

/** L'univers en traits : astres voilés, orbites, côtes, étoiles réelles, sol, ciel et Marcheur. Aucun calcul de loi ici. */

const N_ORBITE = 220;
const TAN = Math.tan((45 / 2) * DEG);
const v3 = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);

/** Terre → repère de l'astre (y : pôle Nord, x : méridien 0). */
const surGlobe = (lat: number, lon: number, r = 1) => new THREE.Vector3(Math.cos(lat) * Math.cos(lon) * r, Math.sin(lat) * r, -Math.cos(lat) * Math.sin(lon) * r);

const LUMIERE = /* glsl */ `
  uniform vec3 soleil; uniform float force; uniform vec3 teinte;
  vec3 eclairer(vec3 base, vec3 n) {
    float c = dot(n, soleil);
    float jour = smoothstep(-0.08, 0.25, c) * (0.35 + 0.65 * max(c, 0.0));
    return base * (0.2 + 1.35 * jour * force * teinte);
  }`;

function matiereAstre(terre: boolean, carte?: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      soleil: { value: new THREE.Vector3(1, 0, 0) }, force: { value: 1 }, teinte: { value: new THREE.Color(1, 0.95, 0.87) },
      base: { value: new THREE.Color(0x4a4a4a) }, carte: { value: carte ?? null }, temperatures: { value: new Float32Array(BANDES) },
    },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN; varying vec3 vP; varying vec2 vUv;
      void main() { vP = normalize(position); vN = normalize(mat3(modelMatrix) * vP); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vN; varying vec3 vP; varying vec2 vUv; uniform vec3 base; uniform sampler2D carte; uniform float temperatures[${BANDES}];
      ${LUMIERE}
      float temperature(float x) { float u = clamp((x + 1.0) * ${(BANDES / 2).toFixed(1)} - 0.5, 0.0, ${(BANDES - 1.001).toFixed(3)}); float t = temperatures[0];
        for (int i = 0; i < ${BANDES - 1}; i++) t = mix(t, temperatures[i + 1], clamp(u - float(i), 0.0, 1.0)); return t; }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 c = base;
        ${terre ? `float sol = texture2D(carte, vUv).r;
        c = mix(vec3(0.105, 0.115, 0.13), vec3(0.32, 0.315, 0.3), sol);
        float glace = smoothstep(264.65, 261.65, temperature(vP.y));
        c = mix(c, vec3(0.66, 0.68, 0.7), glace * 0.85);` : ''}
        gl_FragColor = vec4(eclairer(c, normalize(vN)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Terres en clair, mers en sombre, à partir des contours réels. */
function carteDesTerres(): { texture: THREE.CanvasTexture; terre: (lat: number, lon: number) => boolean } {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.beginPath();
  for (const a of terres as number[][]) {
    for (let i = 0; i < a.length; i += 2) {
      const [x, y] = [((a[i] / 10 + 180) / 360) * c.width, ((90 - a[i + 1] / 10) / 180) * c.height];
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  }
  g.fill('evenodd');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const texture = new THREE.CanvasTexture(c);
  texture.anisotropy = 4;
  texture.wrapS = THREE.RepeatWrapping;
  const terre = (lat: number, lon: number) => {
    const x = Math.floor((((lon / DEG + 540) % 360) / 360) * c.width) % c.width;
    const y = Math.min(c.height - 1, Math.max(0, Math.floor(((90 - lat / DEG) / 180) * c.height)));
    return d[(y * c.width + x) * 4] > 127;
  };
  return { texture, terre };
}

interface AstreDessine {
  id: string;
  groupe: THREE.Group;
  matiere: THREE.ShaderMaterial | null;
  traits: TraitsVivants;
}

export interface Projete {
  id: string;
  x: number;
  y: number;
  /** Rayon à l'écran (px). */
  rayon: number;
  devant: boolean;
}

export class Dessin {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.05, 1e14);
  readonly rendu: THREE.WebGLRenderer;
  readonly terre: (lat: number, lon: number) => boolean;
  private readonly astres: AstreDessine[] = [];
  private readonly orbites = new TraitsVivants(11 * N_ORBITE);
  private readonly orbitesReelles = new TraitsVivants(11 * N_ORBITE);
  private readonly orbiteLune = new TraitsVivants(N_ORBITE);
  private readonly reperes = new TraitsVivants(11 * 20);
  private readonly ciel: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly etoiles: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly sol: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bonhomme = new TraitsVivants(SEGMENTS.length + 28);
  private readonly ombre = new TraitsVivants(SEGMENTS.length + 28);
  private readonly fleches = new FlechesCorps(1, 60);
  projetes: Projete[] = [];
  /** Le ciel est clair : les textes passent en sombre. */
  jour = false;
  etiquettes: { cle: string; texte: string; point: THREE.Vector3; alpha: number; gauche: boolean; rang?: number }[] = [];
  private pose = { ...REPOS };
  private largeur = 1;
  private hauteur = 1;

  constructor(toile: HTMLCanvasElement) {
    this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.rendu.setPixelRatio(Math.min(2, devicePixelRatio));
    const { texture, terre } = carteDesTerres();
    this.terre = terre;

    this.ciel = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, depthTest: false,
        uniforms: { zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, air: { value: 0 }, bas: { value: 0 } },
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vD; uniform vec3 zenith; uniform vec3 horizon; uniform float air; uniform float bas;
          void main() { float h = normalize(vD).y + bas; vec3 vide = vec3(0.0085, 0.0092, 0.0115);
            vec3 c = mix(horizon, zenith, smoothstep(0.0, 0.55, h)); gl_FragColor = vec4(mix(vide, c, air * smoothstep(-0.12, 0.0, h)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.ciel.renderOrder = -10;
    this.ciel.frustumCulled = false;
    this.scene.add(this.ciel);

    this.etoiles = this.faireEtoiles();
    this.scene.add(this.etoiles);

    const sphere = new THREE.SphereGeometry(1, 96, 64);
    for (const a of ASTRES) {
      const groupe = new THREE.Group();
      let matiere: THREE.ShaderMaterial | null = null;
      if (a.id === 'soleil') groupe.add(new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xf6ead6 })));
      else {
        matiere = matiereAstre(a.id === 'terre', texture);
        const c = 0.12 + 0.3 * a.albedo;
        (matiere.uniforms.base.value as THREE.Color).setRGB(c, c, c * 1.01);
        groupe.add(new THREE.Mesh(sphere, matiere));
      }
      const traits = this.traitsAstre(a.id);
      groupe.add(traits.objet);
      this.scene.add(groupe);
      this.astres.push({ id: a.id, groupe, matiere, traits });
    }

    this.sol = this.faireSol();
    this.scene.add(this.sol, this.orbites.objet, this.orbitesReelles.objet, this.orbiteLune.objet, this.reperes.objet, this.bonhomme.objet, this.ombre.objet, this.fleches.objet);
    this.redimensionner();
  }

  /** Les traits d'un astre : les côtes pour la Terre, l'équateur et quelques cercles ailleurs, les anneaux de Saturne. */
  private traitsAstre(id: string): TraitsVivants {
    if (id === 'terre') {
      const cotes = terres as number[][];
      const t = new TraitsVivants(cotes.reduce((n, a) => n + a.length / 2, 0));
      for (const a of cotes) for (let i = 2; i < a.length; i += 2) {
        // Les bords de la carte (180°, pôle Sud) ne sont pas des côtes.
        if ((Math.abs(a[i]) >= 1799 && Math.abs(a[i - 2]) >= 1799) || (a[i + 1] <= -899 && a[i - 1] <= -899)) continue;
        t.segment(surGlobe((a[i - 1] / 10) * DEG, (a[i - 2] / 10) * DEG, 1.0008), surGlobe((a[i + 1] / 10) * DEG, (a[i] / 10) * DEG, 1.0008));
      }
      t.envoyer();
      return t;
    }
    const t = new TraitsVivants(9 * 72);
    const cercle = (f: (u: number) => THREE.Vector3) => {
      for (let i = 0; i < 72; i++) t.segment(f((i / 72) * 2 * Math.PI), f(((i + 1) / 72) * 2 * Math.PI));
    };
    for (const lat of [-45, 0, 45]) cercle((u) => surGlobe(lat * DEG, u, 1.002));
    for (const lon of [0, 60, 120]) cercle((u) => surGlobe(u, lon * DEG, 1.002));
    // Anneaux de Saturne : bords intérieur et extérieur des anneaux B et A.
    if (id === 'saturne') for (const r of [1.58, 2.02, 2.35]) cercle((u) => surGlobe(0, u, r));
    t.envoyer();
    return t;
  }

  private faireEtoiles(): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const liste = etoiles as number[][];
    const p = new Float32Array(liste.length * 3);
    const m = new Float32Array(liste.length);
    const e = 23.4393 * DEG;
    liste.forEach(([ra, dec, mag], i) => {
      const [x, y, z] = [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)];
      p.set([x, y * Math.cos(e) + z * Math.sin(e), -y * Math.sin(e) + z * Math.cos(e)], i * 3);
      m[i] = mag;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('mag', new THREE.BufferAttribute(m, 1));
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      // Additif et non « transparent » : elles passent ainsi avant les astres et le sol, qui les cachent.
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      uniforms: { clarte: { value: 1 }, px: { value: 1 }, repere: { value: new THREE.Matrix3() } },
      vertexShader: `attribute float mag; uniform float px; uniform mat3 repere; varying float vA;
        void main() { gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(repere * position, 1.0); vA = clamp(pow(10.0, -0.16 * (mag - 1.0)), 0.12, 1.0); gl_PointSize = px * clamp(3.0 - 0.42 * mag, 1.1, 3.4); }`,
      fragmentShader: 'uniform float clarte; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.86, 0.87, 0.9), vA * clarte * smoothstep(0.5, 0.25, d)); }',
    }));
    pts.frustumCulled = false;
    pts.renderOrder = -9;
    return pts;
  }

  /** Le sol autour du lieu : une calotte dont les anneaux s'écartent, du pied jusqu'à l'horizon. */
  private faireSol(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const [A, B] = [64, 64];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(((A + 1) * B + 1) * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(((A + 1) * B + 1) * 3), 3));
    geo.setAttribute('terre', new THREE.BufferAttribute(new Float32Array((A + 1) * B + 1), 1));
    const idx: number[] = [];
    for (let j = 0; j < B; j++) idx.push(0, 1 + j, 1 + ((j + 1) % B));
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
      const [a, b] = [1 + i * B + j, 1 + i * B + ((j + 1) % B)];
      idx.push(a, a + B, b, b, a + B, b + B);
    }
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        soleil: { value: new THREE.Vector3(0, 1, 0) }, force: { value: 1 }, teinte: { value: new THREE.Color(1, 0.95, 0.87) }, base: { value: new THREE.Color(0.32, 0.315, 0.3) },
        horizon: { value: new THREE.Color() }, air: { value: 0 }, visibilite: { value: 1 }, gele: { value: 0 },
      },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vN; varying float vD; varying float vT; attribute float terre;
        void main() { vN = normal; vT = terre; vec4 p = modelViewMatrix * vec4(position, 1.0); vD = length(p.xyz); gl_Position = projectionMatrix * p;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vN; varying float vD; varying float vT; uniform vec3 base; uniform float gele; uniform vec3 horizon; uniform float air; uniform float visibilite;
        ${LUMIERE}
        void main() {
          #include <logdepthbuf_fragment>
          vec3 c = eclairer(mix(mix(vec3(0.105, 0.115, 0.13), base, vT), vec3(0.6, 0.62, 0.64), gele), normalize(vN));
          gl_FragColor = vec4(mix(c, horizon, air * (1.0 - exp(-vD / visibilite))), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false;
    return m;
  }

  redimensionner(): void {
    this.largeur = innerWidth;
    this.hauteur = innerHeight;
    this.rendu.setSize(this.largeur, this.hauteur, false);
    this.camera.aspect = this.largeur / this.hauteur;
    this.camera.updateProjectionMatrix();
    majResolution(this.largeur, this.hauteur);
  }

  private cercle(t: TraitsVivants, c: THREE.Vector3, r: number, n: number): void {
    const x = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const y = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const p = (i: number) => c.clone().addScaledVector(x, Math.cos((i / n) * 2 * Math.PI) * r).addScaledVector(y, Math.sin((i / n) * 2 * Math.PI) * r);
    for (let i = 0; i < n; i++) t.segment(p(i), p(i + 1));
  }

  dessiner(dt: number, u: Univers, vue: Vue, o: { jumeau: Univers | null; choisi: string | null; saut: { y: number; vy: number; pousse: boolean }; temps: number }): void {
    const cam = this.camera;
    cam.position.set(...vue.camera);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const s = u.systeme;
    const D = vue.D;
    const pSoleil = s.position(s.de('soleil'));
    const M = new THREE.Matrix4();

    // --- Les astres, à l'échelle vraie ---
    const auSol = vue.foyer === 'terre' && D < 1.5e5;
    this.projetes = [];
    this.reperes.vider();
    for (const a of this.astres) {
      const c = s.de(a.id);
      a.groupe.visible = !c.absorbe && !(auSol && a.id === 'terre');
      if (c.absorbe) continue;
      const pos = s.position(c);
      const p = v3(vue.versImage(pos));
      const r = c.rayon * vue.echelle;
      const loin = p.distanceTo(cam.position);
      const px = (r / (loin * TAN)) * (this.hauteur / 2);
      const e = p.clone().project(cam);
      const devant = p.clone().applyMatrix4(cam.matrixWorldInverse).z < 0;
      this.projetes.push({ id: a.id, x: ((e.x + 1) / 2) * this.largeur, y: ((1 - e.y) / 2) * this.hauteur, rayon: px, devant });
      // Trop petit pour se voir : un cercle fin de taille fixe dit où il est.
      if (px < 4 && devant && !auSol && (a.id !== 'lune' || D < 3e10)) this.cercle(this.reperes, p, (loin * TAN * 4.5) / (this.hauteur / 2), 18);
      if (!a.groupe.visible) continue;
      // Pour un astre minuscule, ses traits se confondraient : seul le volume reste.
      a.traits.objet.visible = px > 7;
      a.groupe.position.copy(p);
      a.groupe.scale.setScalar(r);
      const f = ASTRES.find((x) => x.id === a.id)!;
      const incl = a.id === 'terre' ? u.inclinaison : f.inclinaison * DEG;
      const ang = a.id === 'terre' ? u.angle : (s.maintenant / (f.rotation * 3600)) * 2 * Math.PI;
      const [ca, sa, ci, si] = [Math.cos(ang % (2 * Math.PI)), Math.sin(ang % (2 * Math.PI)), Math.cos(incl), Math.sin(incl)];
      const X = v3(vue.tournerVers([ca, sa * ci, -sa * si]));
      const Y = v3(vue.tournerVers([0, si, ci]));
      a.groupe.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, X.clone().cross(Y)));
      if (a.matiere) {
        const vs = moins(pSoleil, pos);
        (a.matiere.uniforms.soleil.value as THREE.Vector3).copy(v3(vue.tournerVers(vs))).normalize();
        if (a.id === 'terre') {
          (a.matiere.uniforms.temperatures.value as Float32Array).set(u.climat.T);
          a.matiere.uniforms.force.value = Math.min(1.5, Math.sqrt(u.lumiere / 1361));
        }
      }
    }
    this.reperes.envoyer();

    // --- Les orbites, tirées du mouvement de l'instant ; en pâle, celles du monde réel si une loi a changé ---
    const tracer = (t: TraitsVivants, w: Univers, ids: string[], autour: string) => {
      t.vider();
      const ancre = u.systeme.position(u.systeme.de(autour));
      for (const id of ids) {
        if (w.systeme.de(id).absorbe || w.systeme.de(autour).absorbe) continue;
        const pts = w.systeme.tracer(id, autour, N_ORBITE).map((q) => v3(vue.versImage([q[0] + ancre[0], q[1] + ancre[1], q[2] + ancre[2]])));
        for (let i = 1; i < pts.length; i++) t.segment(pts[i - 1], pts[i]);
      }
      t.envoyer();
    };
    const planetes = ASTRES.filter((a) => a.orbite && !a.autour).map((a) => a.id);
    const fondu = Math.min(1, Math.max(0, (Math.log10(D) - 9.4) / 0.9));
    this.orbites.alpha = fondu;
    if (fondu > 0.005) tracer(this.orbites, u, planetes, 'soleil');
    this.orbitesReelles.alpha = o.jumeau ? fondu * 0.35 : 0;
    if (o.jumeau && fondu > 0.005) tracer(this.orbitesReelles, o.jumeau, planetes, 'soleil');
    const fLune = Math.min(1, Math.max(0, (Math.log10(D) - 7.6) / 0.6)) * Math.min(1, Math.max(0, (10.6 - Math.log10(D)) / 0.5));
    this.orbiteLune.alpha = fLune;
    if (fLune > 0.005) tracer(this.orbiteLune, u, ['lune'], 'terre');

    // --- Le ciel : l'air de la Terre, éclairé par le Soleil, s'efface en montant ---
    const surTerre = vue.foyer === 'terre' && !u.terreAbsorbee;
    const altitude = surTerre ? Math.max(0, D * Math.sin(Math.asin(Math.min(1, vue.camera[1] / (D * vue.echelle))))) : Infinity;
    const air = surTerre && D < 3e6 ? Math.exp(-altitude / 45000) : 0;
    const h = surTerre ? u.hauteurSoleil(vue.lieu) / DEG : -90;
    const amb = ambiance(heureDuCiel(h, estMatin(u, vue)));
    const eclat = Math.min(1.35, Math.sqrt(u.lumiere / 1361));
    const cu = this.ciel.material.uniforms;
    (cu.zenith.value as THREE.Color).setRGB(...amb.zenith, THREE.SRGBColorSpace).multiplyScalar(eclat);
    (cu.horizon.value as THREE.Color).setRGB(...amb.horizon, THREE.SRGBColorSpace).multiplyScalar(eclat);
    cu.air.value = air;
    // L'horizon descend quand on monte : cos(angle) = R / (R + altitude).
    const R = s.de('terre').rayon;
    cu.bas.value = surTerre && Number.isFinite(altitude) ? Math.sin(Math.acos(R / (R + altitude))) : 0;
    this.jour = air > 0.5 && (amb.horizon[0] + amb.horizon[1] + amb.horizon[2]) * eclat > 1.35;
    const eu = this.etoiles.material.uniforms;
    eu.clarte.value = 1 - air * (1 - amb.etoiles);
    eu.px.value = this.rendu.getPixelRatio();
    const [rx, ry, rz] = vue.repere;
    (eu.repere.value as THREE.Matrix3).set(...rx, ...ry, ...rz);
    couleurDesTraits(new THREE.Color(0x8c8c8c).lerp(new THREE.Color().setRGB(...amb.trait, THREE.SRGBColorSpace), air));

    // --- Le sol et le Marcheur ---
    this.sol.visible = auSol && !u.terreAbsorbee;
    if (this.sol.visible) this.poserSol(u, vue, altitude, air, amb.horizon, eclat);
    this.etiquettes = [];
    // Sur la mer, personne : sauf si elle a gelé, et alors on marche dessus.
    const fMarcheur = this.sol.visible && this.tient(u, vue) ? Math.min(1, Math.max(0, (400 - D) / 200)) : 0;
    this.poserMarcheur(dt, fMarcheur, u, vue, o);

    // --- Règle d'AXIOME : les forces de l'astre choisi, au moment où on le regarde ---
    if (o.choisi && !auSol && o.choisi !== 'soleil' && !s.de(o.choisi).absorbe) this.forcesAstre(o.choisi, u, vue);
    this.fleches.dessiner(dt, cam, true);
    for (const e of this.fleches.etiquettes) this.etiquettes.push({ ...e, point: e.point.clone().multiplyScalar(this.fleches.objet.scale.x) });

    this.rendu.render(this.scene, cam);
  }

  /** Peut-on se tenir debout ici ? Sur la terre, ou sur la mer gelée. */
  tient(u: Univers, vue: Vue): boolean {
    return this.terre(vue.lieu.latitude, vue.lieu.longitude) || u.climat.a(vue.lieu.latitude) < T_GLACE;
  }

  private forcesAstre(id: string, u: Univers, vue: Vue): void {
    const s = u.systeme;
    const c = s.de(id);
    const p = v3(vue.versImage(s.position(c)));
    const loin = p.distanceTo(this.camera.position);
    // L'outil des flèches travaille en mètres autour d'un corps d'un mètre : on l'agrandit à la taille de la vue.
    const U = loin * TAN * 0.34;
    this.fleches.objet.scale.setScalar(U);
    const centre = ASTRES.find((a) => a.id === id)?.autour ?? 'soleil';
    const autre = s.de(centre);
    if (autre.absorbe) return;
    const f = (nom: string, cle: string, v: V3): ForceAffichee => ({ cle, nom, a: v3(vue.tournerVers(v)).normalize(), echelle: 1 });
    const d = norme(moins(autre.p, c.p));
    const N = (s.G * c.masse * autre.masse) / d ** 2;
    const v = moins(c.v, autre.v);
    const liste = [f(`F = ${N.toExponential(1).replace('.', ',').replace(/e\+?(-?\d+)/, (_, e: string) => ` × 10${exposant(e)}`)} N`, 'F', moins(autre.p, c.p)), f(`v = ${(norme(v) / 1000).toFixed(1).replace('.', ',')} km/s`, 'v', v)];
    this.fleches.corps(id, p.divideScalar(U), Math.max((c.rayon * vue.echelle) / U, 0.06), liste, { etiqueter: true });
  }

  private poserSol(u: Univers, vue: Vue, altitude: number, air: number, horizon: readonly number[], eclat: number): void {
    const R = u.systeme.de('terre').rayon;
    const [A, B] = [64, 64];
    const pos = this.sol.geometry.attributes.position as THREE.BufferAttribute;
    const nor = this.sol.geometry.attributes.normal as THREE.BufferAttribute;
    // Jusqu'un peu après l'horizon : distance √(2 R h), au moins 6 km.
    const loin = Math.min(R * 1.2, 1.6 * Math.sqrt(2 * R * Math.max(altitude, 1)) + 6000);
    const pres = Math.max(0.5, vue.D * 0.02);
    const [Y] = [vue.tournerVers(u.verticale(vue.lieu))];
    // Tant que le regard descend vers le sol, la cible n'y est pas encore tout à fait : on part du vrai point du lieu.
    const t = u.systeme.position(u.systeme.de('terre'));
    const n = u.verticale(vue.lieu);
    const o = vue.versImage([t[0] + n[0] * R, t[1] + n[1] * R, t[2] + n[2] * R]);
    const up = v3(Y);
    const ex = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize();
    const ez = new THREE.Vector3().crossVectors(ex, up);
    const sol = this.sol.geometry.attributes.terre as THREE.BufferAttribute;
    const [rx, ry, rz] = vue.repere;
    const estTerre = (x: number, y: number, z: number) => {
      const l = u.lieuSous([0, 1, 2].map((k) => x * rx[k] + y * ry[k] + z * rz[k]) as V3);
      return this.terre(l.latitude, l.longitude) ? 1 : 0;
    };
    sol.setX(0, estTerre(up.x, up.y, up.z));
    pos.setXYZ(0, ...o);
    nor.setXYZ(0, up.x, up.y, up.z);
    for (let i = 0; i <= A; i++) {
      const angle = (pres * (loin / pres) ** (i / A)) / R;
      const r = R * Math.sin(angle) * vue.echelle;
      const bas = 2 * R * Math.sin(angle / 2) ** 2 * vue.echelle;
      for (let j = 0; j < B; j++) {
        const [c, q] = [Math.cos((j / B) * 2 * Math.PI), Math.sin((j / B) * 2 * Math.PI)];
        const k = 1 + i * B + j;
        pos.setXYZ(k, o[0] + (ex.x * c + ez.x * q) * r - up.x * bas, o[1] + (ex.y * c + ez.y * q) * r - up.y * bas, o[2] + (ex.z * c + ez.z * q) * r - up.z * bas);
        const [sa, ca] = [Math.sin(angle), Math.cos(angle)];
        const [nx, ny, nz] = [(ex.x * c + ez.x * q) * sa + up.x * ca, (ex.y * c + ez.y * q) * sa + up.y * ca, (ex.z * c + ez.z * q) * sa + up.z * ca];
        nor.setXYZ(k, nx, ny, nz);
        sol.setX(k, estTerre(nx, ny, nz));
      }
    }
    pos.needsUpdate = nor.needsUpdate = sol.needsUpdate = true;
    const su = this.sol.material.uniforms;
    (su.soleil.value as THREE.Vector3).copy(v3(vue.tournerVers(u.versSoleil)));
    su.force.value = Math.min(1.5, Math.sqrt(u.lumiere / 1361));
    su.gele.value = u.climat.a(vue.lieu.latitude) < T_GLACE ? 1 : 0;
    (su.horizon.value as THREE.Color).setRGB(...(horizon as V3), THREE.SRGBColorSpace).multiplyScalar(eclat);
    su.air.value = air;
    // On voit plus loin quand on prend de la hauteur : l'air se raréfie.
    su.visibilite.value = (22000 + altitude * 9) * vue.echelle;
  }

  private poserMarcheur(dt: number, f: number, u: Univers, vue: Vue, o: { saut: { y: number; vy: number; pousse: boolean }; temps: number }): void {
    this.bonhomme.alpha = f;
    this.ombre.alpha = 0;
    if (f <= 0) return;
    const { vy, pousse } = o.saut;
    const y = o.saut.y - vue.suivi;
    const sol = -vue.suivi;
    this.fleches.objet.scale.setScalar(1);
    this.pose = melanger(this.pose, attitude(o.saut.y > 0.01 ? 'air' : 'debout', 0, o.temps, vy), 1 - Math.exp(-dt * 10));
    const q = squelette(this.pose);
    const k = vue.echelle;
    // Il fait face à la caméra, de trois quarts.
    const cap = Math.atan2(vue.camera[0], vue.camera[2]) + 0.55;
    const [c, s] = [Math.cos(cap), Math.sin(cap)];
    const P = (p: readonly number[]) => new THREE.Vector3((p[0] * c + p[2] * s) * k, (p[1] + y) * k, (-p[0] * s + p[2] * c) * k);
    this.bonhomme.vider();
    for (const [a, b] of SEGMENTS) this.bonhomme.segment(P(q[a]), P(q[b]));
    this.cercle(this.bonhomme, P(q.tete), CORPS.tete * k, 24);
    this.bonhomme.envoyer();
    // Son ombre : la même silhouette, projetée au sol par la lumière du Soleil.
    const L = vue.tournerVers(u.versSoleil);
    if (L[1] > 0.06) {
      this.ombre.alpha = f * 0.4;
      this.ombre.vider();
      const O = (p: THREE.Vector3) => new THREE.Vector3(p.x - (L[0] / L[1]) * (p.y - sol), sol + 0.006 * k, p.z - (L[2] / L[1]) * (p.y - sol));
      for (const [a, b] of SEGMENTS) this.ombre.segment(O(P(q[a])), O(P(q[b])));
      const t = P(q.tete);
      const X = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const r = (i: number) => O(t.clone().addScaledVector(X, Math.cos((i / 24) * 2 * Math.PI) * CORPS.tete * k).add(new THREE.Vector3(0, Math.sin((i / 24) * 2 * Math.PI) * CORPS.tete * k, 0)));
      for (let i = 0; i < 24; i++) this.ombre.segment(r(i), r(i + 1));
      this.ombre.envoyer();
    }
    if (o.saut.y > 0.001 || pousse) {
      const g = u.g;
      const forces: ForceAffichee[] = [{ cle: 'P', nom: `P = m g, g = ${g.toFixed(1).replace('.', ',')} m/s²`, a: new THREE.Vector3(0, -g, 0), echelle: 0.06 * k }];
      if (Math.abs(vy) > 0.15) forces.push({ cle: 'v', nom: `v = ${Math.abs(vy).toFixed(1).replace('.', ',')} m/s`, a: new THREE.Vector3(0, vy, 0), echelle: 0.25 * k });
      this.fleches.corps('marcheur', new THREE.Vector3(0, (0.72 + y) * k, 0), 0.34 * k, forces, { etiqueter: true, sol });
    }
  }
}

const exposant = (e: string) => [...e].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])).join('');

/** Le Soleil monte-t-il ? (il est à l'est du lieu) */
function estMatin(u: Univers, vue: Vue): boolean {
  return vue.tournerVers(u.versSoleil)[0] > 0;
}

/** Les couleurs du ciel (choisies avec le fondateur, façon Sky) se lisent ici selon la hauteur réelle du Soleil. */
export function heureDuCiel(hauteur: number, matin: boolean): number {
  const H = [-90, -18, -4, 3, 25, 90];
  const T = matin ? [0, 5, 6.2, 6.7, 9.5, 12] : [24, 21, 19.3, 18.2, 16, 12.5];
  const x = Math.min(90, Math.max(-90, hauteur));
  for (let i = 1; i < H.length; i++) if (x <= H[i]) return (T[i - 1] + ((T[i] - T[i - 1]) * (x - H[i - 1])) / (H[i] - H[i - 1])) % 24;
  return 12;
}
