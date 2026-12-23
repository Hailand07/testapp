import * as THREE from 'three';
import { ambiance } from '../monde/ambiance';
import type { EtatMarcheur } from '../marcheur/controleur';
import { attitude, CORPS, melanger, REPOS, SEGMENTS, squelette } from '../marcheur/pose';
import { couleurDesTraits, majResolution } from '../rendu/vectoriel';
import { FlechesCorps, type ForceAffichee } from '../visualisation/flechesCorps';
import { TraitsVivants } from '../visualisation/vues';
import { ASTRES, DEG, type V3 } from './astres';
import etoiles from './donnees/etoiles.json';
import { moins, norme } from './gravitation';
import { Airs } from './airs';
import type { Animal } from './animal';
import { BeteDessinee, type Forme } from './animaux';
import { Lion } from './lion';
import { Cadence } from './cadence';
import { Chemin } from './chemin';
import { Derives } from './derives';
import type { Marche, NomForce } from './marche';
import { R0 } from './relief';
import { entre, type Petit, type Sorte } from './petits';
import { Alentours, PetitDessine } from './petitsDessines';
import type { Fleur } from './peuples';
import { Terrain } from './terrain';
import type { Lieu, Univers } from './univers';
import { Nuees } from './nuees';
import { Verdure } from './verdure';
import { TAN, type Vue } from './vue';

/** L'univers en traits : astres voilés, orbites, côtes, étoiles réelles, sol, ciel et Marcheur. Aucun calcul de loi ici. */

const N_ORBITE = 220;
const unitaire = (v: V3): V3 => { const n = norme(v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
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

function matiereAstre(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { soleil: { value: new THREE.Vector3(1, 0, 0) }, force: { value: 1 }, teinte: { value: new THREE.Color(1, 0.95, 0.87) }, base: { value: new THREE.Color(0x4a4a4a) } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN;
      void main() { vN = normalize(mat3(modelMatrix) * position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vN; uniform vec3 base;
      ${LUMIERE}
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(eclairer(base, normalize(vN)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const FIN = () => Math.min(2, devicePixelRatio);
/** De loin, la même boule en moins de facettes : `px`, son rayon à l'écran à partir duquel il faut la suivante. */
const BOULES = [[96, 64, 120], [40, 26, 20], [14, 10, 0]].map(([l, h, px]) => ({ px, geo: new THREE.SphereGeometry(1, l, h) }));

interface AstreDessine {
  id: string;
  boule: THREE.Mesh;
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
  readonly terrain = new Terrain(matchMedia('(pointer: coarse)').matches ? 1.5 : undefined);
  private readonly astres: AstreDessine[] = [];
  private readonly orbites = new TraitsVivants(11 * N_ORBITE);
  private readonly orbitesReelles = new TraitsVivants(11 * N_ORBITE);
  private readonly orbiteLune = new TraitsVivants(N_ORBITE);
  private readonly reperes = new TraitsVivants(12 * 20);
  private readonly ciel: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly etoiles: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bonhomme = new TraitsVivants(SEGMENTS.length + 28);
  private readonly ombre = new TraitsVivants(SEGMENTS.length + 28);
  private readonly fleches = new FlechesCorps(1, 60);
  /** Les flèches des petits corps : le même outil, réduit à leur taille. */
  private readonly flechesDe: Record<Sorte, FlechesCorps> = { criquet: new FlechesCorps(1, 200), abeille: new FlechesCorps(1, 200), poisson: new FlechesCorps(1, 200) };
  private readonly alentours = new Alentours();
  /** Où est, à l'écran, le petit corps qu'on suit. */
  petitVu: { x: number; y: number; r: number } | null = null;
  private plonge = 0;
  private readonly airs = new Airs();
  readonly derives = new Derives();
  readonly chemin = new Chemin(matchMedia('(prefers-reduced-motion: reduce)').matches);
  readonly verdure = new Verdure();
  readonly nuees = new Nuees();
  /** Ce que les nuages retiennent de lumière là où on regarde (0 à 1). */
  private voile = 0;
  private readonly calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  projetes: Projete[] = [];
  /** Où est le Marcheur à l'écran, et sa taille (px) ; null s'il est caché ou trop loin. */
  marcheurVu: { x: number; y: number; r: number } | null = null;
  gazelleVue: { x: number; y: number; r: number } | null = null;
  /** Le corps de celle qu'on suit. */
  gazelle = new BeteDessinee();
  /** Le ciel est clair : les textes passent en sombre. */
  jour = false;
  etiquettes: { cle: string; texte: string; point: THREE.Vector3; alpha: number; gauche: boolean; rang?: number }[] = [];
  private pose = { ...REPOS };
  private largeur = 1;
  private hauteur = 1;

  constructor(toile: HTMLCanvasElement) {
    this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, logarithmicDepthBuffer: true, stencil: true, powerPreference: 'high-performance' });
    this.rendu.setPixelRatio(FIN());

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

    const sphere = BOULES[2].geo;
    for (const a of ASTRES) {
      const groupe = new THREE.Group();
      let matiere: THREE.ShaderMaterial | null = null;
      let boule: THREE.Mesh;
      if (a.id === 'soleil') groupe.add(boule = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xf6ead6 })));
      else {
        matiere = matiereAstre();
        const c = 0.12 + 0.3 * a.albedo;
        (matiere.uniforms.base.value as THREE.Color).setRGB(c, c, c * 1.01);
        groupe.add(boule = new THREE.Mesh(sphere, matiere));
      }
      const traits = this.traitsAstre(a.id);
      groupe.add(traits.objet);
      this.scene.add(groupe);
      this.astres.push({ id: a.id, boule, groupe, matiere, traits });
    }

    this.scene.add(this.terrain.objet, this.verdure.objet, this.nuees.objet, this.terrain.vagues.traits.objet, this.orbites.objet, this.orbitesReelles.objet, this.orbiteLune.objet, this.reperes.objet, this.bonhomme.objet, this.ombre.objet, this.gazelle.objet, this.fleches.objet, ...Object.values(this.flechesDe).map((x) => x.objet), this.alentours.objet, this.airs.objet, this.derives.traits.objet, this.chemin.traits.objet);
    this.redimensionner();
  }

  /** Les traits d'un astre : les côtes pour la Terre, l'équateur et quelques cercles ailleurs, les anneaux de Saturne. */
  private traitsAstre(id: string): TraitsVivants {
    // La Terre n'en a pas besoin : son relief et ses rivages la dessinent.
    if (id === 'terre') return new TraitsVivants(1);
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

  private readonly cadence = new Cadence();
  /** La durée (ms) de la dernière image : si l'appareil peine, l'image perd un peu de finesse. */
  suivre(ms: number): void {
    if (this.cadence.mesurer(ms)) this.rendu.setPixelRatio(FIN() * this.cadence.part);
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

  dessiner(dt: number, u: Univers, vue: Vue, o: { jumeau: Univers | null; choisi: string | null; marcheur: Marche; gazelle: Animal; /** Les bêtes proches, elle comprise. */ troupeau: readonly Animal[]; /** Ce qu'explique l'œil des lois. */ choix: string | null; temps: number; allure: number; petits: readonly Petit[]; petit: Petit | null; fleurs: readonly Fleur[]; nid: (Lieu & { sol: number }) | null }): void {
    const cam = this.camera;
    const pres = Math.min(0.05, vue.D * vue.echelle * 0.12);
    if (cam.near !== pres) { cam.near = pres; cam.updateProjectionMatrix(); }
    this.plonge += ((vue.petit?.eau && vue.pres > 0.3 ? 1 : 0) - this.plonge) * (1 - Math.exp(-dt * 6));
    this.terrain.matiere.uniforms.plonge.value = this.plonge < 0.01 ? 0 : this.plonge;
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
    this.terrain.objet.visible = this.verdure.objet.visible = this.nuees.objet.visible = false;
    this.terrain.vagues.traits.alpha = 0;
    for (const a of this.astres) {
      const c = s.de(a.id);
      a.groupe.visible = !c.absorbe;
      if (c.absorbe) continue;
      const pos = s.position(c);
      const p = v3(vue.versImage(pos));
      const r = c.rayon * vue.echelle;
      const loin = p.distanceTo(cam.position);
      const px = (r / (loin * TAN)) * (this.hauteur / 2);
      const e = p.clone().project(cam);
      const devant = p.clone().applyMatrix4(cam.matrixWorldInverse).z < 0;
      // Derrière la Terre : on ne le voit pas, son nom non plus.
      const pt = v3(vue.versImage(s.position(s.de('terre')))).sub(cam.position);
      const versLui = p.clone().sub(cam.position).normalize();
      const passe = pt.dot(versLui);
      const cache = a.id !== 'terre' && !s.de('terre').absorbe && passe > 0 && passe < loin && Math.sqrt(Math.max(0, pt.lengthSq() - passe * passe)) < s.de('terre').rayon * vue.echelle;
      this.projetes.push({ id: a.id, x: ((e.x + 1) / 2) * this.largeur, y: ((1 - e.y) / 2) * this.hauteur, rayon: px, devant: devant && !cache });
      // Trop petit pour se voir : un cercle fin de taille fixe dit où il est.
      if (px < 4 && devant && !cache && !auSol && (a.id !== 'lune' || D < 3e10)) this.cercle(this.reperes, p, (loin * TAN * 4.5) / (this.hauteur / 2), 18);
      if (a.id === 'terre') {
        // Dès qu'elle est assez grande pour se voir, la Terre est son relief ; plus petite, une simple boule.
        const relief = this.terrain.pret && px > 3;
        this.terrain.objet.visible = relief;
        a.groupe.visible = !relief && !auSol;
        this.poserTerre(dt, u, vue, pos, o);
      }
      // Plus petit qu'un quart de pixel, il ne laisse rien à l'image.
      if (px < 0.25) a.groupe.visible = false;
      if (!a.groupe.visible) continue;
      a.boule.geometry = BOULES.find((b) => px >= b.px)!.geo;
      // Pour un astre minuscule, ses traits se confondraient : seul le volume reste.
      a.traits.objet.visible = px > 7;
      a.groupe.position.copy(p);
      a.groupe.scale.setScalar(r);
      const f = ASTRES.find((x) => x.id === a.id)!;
      const incl = f.inclinaison * DEG;
      const ang = (s.maintenant / (f.rotation * 3600)) * 2 * Math.PI;
      const [ca, sa, ci, si] = [Math.cos(ang % (2 * Math.PI)), Math.sin(ang % (2 * Math.PI)), Math.cos(incl), Math.sin(incl)];
      const X = v3(vue.tournerVers([ca, sa * ci, -sa * si]));
      const Y = v3(vue.tournerVers([0, si, ci]));
      a.groupe.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, X.clone().cross(Y)));
      if (a.matiere) {
        const vs = moins(pSoleil, pos);
        (a.matiere.uniforms.soleil.value as THREE.Vector3).copy(v3(vue.tournerVers(vs))).normalize();
      }
    }
    this.marcheurVu = this.situer(u, vue, o.marcheur, this.pied);
    this.gazelleVue = this.situer(u, vue, o.gazelle.marche, this.piedGazelle);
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
    const sousCiel = surTerre ? 1 - vue.axiome : 0;
    const altitude = surTerre ? Math.max(0, D * Math.sin(Math.asin(Math.min(1, vue.camera[1] / (D * vue.echelle))))) : Infinity;
    const air = surTerre && D < 3e6 ? Math.exp(-altitude / 45000) : 0;
    const h = surTerre ? u.hauteurSoleil(vue.lieu) / DEG : -90;
    const amb = ambiance(heureDuCiel(h, estMatin(u, vue)));
    // Sous un ciel couvert, le jour baisse et le bleu s'en va ; sous une tempête, davantage.
    const couvre = surTerre && D < 3e5 ? Math.max(0, u.nuages(vue.lieu) - 0.45) * 1.5 * Math.min(1, (3e5 - D) / 2.5e5) : 0;
    this.voile += (Math.min(1, couvre) * (1 + 0.15 * Math.min(1, Math.hypot(...u.vent(vue.lieu)) / 30)) - this.voile) * (1 - Math.exp(-dt * 0.8));
    const gris = (c: readonly number[]): [number, number, number] => {
      const m = (0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]) * (1 - 0.3 * this.voile);
      return c.map((x) => x + (m - x) * 0.75 * Math.min(1, this.voile)) as [number, number, number];
    };
    [amb.zenith, amb.horizon] = [gris(amb.zenith), gris(amb.horizon)];
    const eclat = Math.min(1.35, Math.sqrt(u.lumiere / 1361));
    const cu = this.ciel.material.uniforms;
    (cu.zenith.value as THREE.Color).setRGB(...amb.zenith, THREE.SRGBColorSpace).multiplyScalar(eclat);
    (cu.horizon.value as THREE.Color).setRGB(...amb.horizon, THREE.SRGBColorSpace).multiplyScalar(eclat);
    cu.air.value = air * sousCiel;
    // L'horizon descend quand on monte : cos(angle) = R / (R + altitude).
    const R = s.de('terre').rayon;
    const dessusMer = altitude + Math.max(0, (vue.altitude || 0) - u.mer);
    cu.bas.value = surTerre ? Math.sin(Math.acos(R / (R + dessusMer))) : 0;
    this.jour = air * sousCiel > 0.5 && (amb.horizon[0] + amb.horizon[1] + amb.horizon[2]) * eclat > 1.35;
    const eu = this.etoiles.material.uniforms;
    eu.clarte.value = 1 - air * sousCiel * (1 - amb.etoiles);
    eu.px.value = this.rendu.getPixelRatio();
    const [rx, ry, rz] = vue.repere;
    (eu.repere.value as THREE.Matrix3).set(...rx, ...ry, ...rz);
    // Au milieu des traits du sol, le Marcheur reste le plus clair.
    const encre = this.jour && auSol ? new THREE.Color(0x26272b) : new THREE.Color().setRGB(...amb.trait, THREE.SRGBColorSpace);
    couleurDesTraits(new THREE.Color(0x8c8c8c).lerp(new THREE.Color(0xf2f2f2), auSol ? vue.axiome : 0).lerp(encre, air * sousCiel));

    // --- Le sol et le Marcheur ---
    const tu = this.terrain.matiere.uniforms;
    (tu.horizon.value as THREE.Color).setRGB(...amb.horizon, THREE.SRGBColorSpace).multiplyScalar(eclat);
    tu.air.value = air;
    // On voit plus loin quand on prend de la hauteur : l'air se raréfie.
    tu.visibilite.value = Number.isFinite(dessusMer) ? (70000 + dessusMer * 9) * vue.echelle : 1;
    // L'œil sous l'eau : on ne voit qu'à une dizaine de mètres, dans le vert et le bleu.
    this.sousEau = 0;
    if (this.plonge > 0.01) {
      const niveau = (u.niveauEau(vue.lieu) - (vue.altitude || 0) - vue.suivi) * vue.echelle;
      this.sousEau = this.plonge * (cam.position.y < niveau ? 1 : 0);
      if (this.sousEau > 0.5) {
        const jour = Math.max(0.05, Math.min(1, (h + 6) / 30)) * eclat;
        (tu.horizon.value as THREE.Color).setRGB(0.075, 0.2, 0.205).multiplyScalar(jour * (1 - 0.4 * this.voile));
        tu.air.value = 1;
        tu.visibilite.value = 11 * vue.echelle;
        for (const c of [cu.zenith, cu.horizon]) (c.value as THREE.Color).copy(tu.horizon.value as THREE.Color).multiplyScalar(c === cu.zenith ? 2.1 : 1);
        this.jour = false;
      }
    }
    this.etiquettes = [];
    // Sur la mer, personne : sauf si elle a gelé, et alors on marche dessus.
    const fMarcheur = this.marcheurVu ? Math.min(1, Math.max(0, (400 - this.camera.position.distanceTo(this.pied) / vue.echelle) / 200)) : 0;
    this.poserMarcheur(dt, fMarcheur, u, vue, o);
    this.poserTroupeau(dt, u, vue, o);
    this.poserPetits(dt, u, vue, o);

    // --- Le vent et la pluie ---
    if (!(surTerre && D < 3e8)) this.derives.traits.alpha = this.chemin.traits.alpha = 0;
    this.airs.objet.visible = surTerre && D < 3e8;
    if (this.airs.objet.visible) {
      const pT = s.position(s.de('terre'));
      const placer = (latitude: number, longitude: number, hauteur: number) => {
        const v = u.verticale({ latitude, longitude });
        const r = R + hauteur;
        return v3(vue.versImage([pT[0] + v[0] * r, pT[1] + v[1] * r, pT[2] + v[2] * r]));
      };
      this.derives.maj(this.calme ? 0 : dt * Math.min(1, o.allure), u, { axiome: vue.axiome, D, lieu: vue.lieu, placer });
      this.chemin.maj(dt, { D, oeil: cam.position, camera: cam, exageration: vue.exageration, vue: vue.lieu, placer });
      this.airs.maj(dt, u, {
        axiome: vue.axiome, D, calme: o.allure > 10800, echelle: vue.echelle, lieu: vue.lieu, sol: -vue.suivi,
        placer,
      });
    }

    // --- Règle d'AXIOME : les forces de l'astre choisi, au moment où on le regarde ---
    if (o.choisi && !auSol && o.choisi !== 'soleil' && !s.de(o.choisi).absorbe) this.forcesAstre(o.choisi, u, vue);
    for (const f of [this.fleches, ...Object.values(this.flechesDe)]) {
      f.dessiner(dt, cam, true);
      for (const e of f.etiquettes) this.etiquettes.push({ ...e, point: e.point.clone().multiplyScalar(f.objet.scale.x) });
    }

    this.rendu.render(this.scene, cam);
  }

  /** Ses pieds dans l'image. */
  private sousEau = 0;
  private readonly pied = new THREE.Vector3();
  private readonly piedGazelle = new THREE.Vector3();
  /** Un corps reste où il est, quel que soit le regard. De loin, un cercle fin dit où le retrouver. */
  private situer(u: Univers, vue: Vue, m: Marche, p: THREE.Vector3, cercle = true): { x: number; y: number; r: number } | null {
    const l = m.lieu;
    if (vue.foyer !== 'terre' || !vue.explore || u.terreAbsorbee) return null;
    const n = u.verticale(l);
    const T = u.systeme.position(u.systeme.de('terre'));
    const R = u.systeme.de('terre').rayon + (Number.isNaN(m.y) ? u.altitude(l) : m.y) * vue.exageration;
    p.set(...vue.versImage([T[0] + n[0] * R, T[1] + n[1] * R, T[2] + n[2] * R]));
    const versOeil = this.camera.position.clone().sub(p);
    const loin = versOeil.length();
    // De l'autre côté du globe, on ne le voit pas.
    if (v3(vue.tournerVers(n)).dot(versOeil) < 0 || p.clone().applyMatrix4(this.camera.matrixWorldInverse).z > 0) return null;
    const demi = m.corps.taille * 0.6;
    const e = p.clone().add(new THREE.Vector3(0, demi * vue.echelle, 0)).project(this.camera);
    const r = (((demi + Math.min(0.25, 2 * demi)) * vue.echelle) / (loin * TAN)) * (this.hauteur / 2);
    const vu = { x: ((e.x + 1) / 2) * this.largeur, y: ((1 - e.y) / 2) * this.hauteur, r };
    const deja = p === this.pied ? null : this.marcheurVu;
    if (cercle && loin / vue.echelle > 300 && !(deja && Math.hypot(deja.x - vu.x, deja.y - vu.y) < 16)) this.cercle(this.reperes, p, (loin * TAN * 6) / (this.hauteur / 2), 18);
    return vu;
  }

  /** La Terre pliée : on lui dit d'où on la regarde, dans son propre repère. */
  private poserTerre(dt: number, u: Univers, vue: Vue, centre: V3, o: { allure: number }): void {
    const t = this.terrain;
    const k = u.systeme.de('terre').rayon / R0;
    const axes = u.axesTerre;
    const dansLeGlobe = (p: V3): V3 => {
      const d = moins(p, centre);
      return axes.map((a) => (a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / k) as V3;
    };
    const m = t.matiere.uniforms;
    // Une montagne garde sa hauteur en mètres même si le rayon de la Terre change.
    m.relief.value = vue.exageration / k;
    m.mer.value = u.mer;
    m.axiome.value = vue.axiome;
    m.gamma.value = u.registre.valeur('gamma');
    m.photo.value = u.registre.valeur('photo');
    m.bois.value = u.registre.valeur('bois');
    m.echelle.value = vue.echelle * k;
    m.force.value = Math.min(1.5, Math.sqrt(u.lumiere / 1361)) * (1 - 0.5 * this.voile);
    m.parPixel.value = (2 * TAN) / this.hauteur / (vue.echelle * k);
    m.finesse.value = this.rendu.getPixelRatio() * 0.55;
    (m.temperatures.value as Float32Array).set(u.climat.T);
    (m.soleil.value as THREE.Vector3).set(...vue.tournerVers(u.versSoleil)).transformDirection(this.camera.matrixWorldInverse);
    const [oeil, cible] = [dansLeGlobe(vue.depuisImage(vue.camera)), dansLeGlobe(vue.cible)];
    // Ce qui est devant l'œil passe d'abord : un cône un peu plus large que l'image.
    const vers = unitaire(moins(cible, oeil));
    const ouvert = Math.atan(TAN * Math.hypot(1, this.camera.aspect)) + 0.1;
    const devant = (c: V3, r: number) => {
      const v = moins(c, oeil);
      const d = norme(v);
      return d < r || Math.acos(Math.min(1, (v[0] * vers[0] + v[1] * vers[1] + v[2] * vers[2]) / d)) - Math.asin(r / d) < ouvert;
    };
    t.maj(dt, oeil, cible, axes.map((a) => vue.tournerVers(a)) as [V3, V3, V3], vue.echelle * k, devant, undefined, u.eaux ? u.moment(vue.lieu) : null);
    const versImage = axes.map((a) => vue.tournerVers(a)) as [V3, V3, V3];
    t.vagues.maj(dt, this.calme ? 0 : dt * Math.min(3, o.allure), u, vue.lieu, vue.D, cible, m, versImage, vue.echelle * k, k, vue.axiome);
    this.nuees.maj(dt, u, { D: vue.D, oeil, cible, axes: versImage, echelle: vue.echelle * k, k, lieu: vue.lieu, lumiere: m, relief: m.relief.value as number, sombre: this.voile, souffle: this.calme ? 0 : dt * Math.min(40, o.allure), ouvre: this.chemin.fondu });
    // En hiver, les feuilles tombent et l'herbe jaunit : la chaleur du moment, à cet endroit.
    const feuille = Math.min(1, Math.max(0.1, (u.temperatureIci(vue.lieu) - 273) / 11));
    this.verdure.maj(dt, u, { D: vue.D, oeil, cible, axes: axes.map((a) => vue.tournerVers(a)) as [V3, V3, V3], echelle: vue.echelle * k, lumiere: m, feuille, k });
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

  private phase = 0;
  private readonly forcesDe = new Map<string, Agit>();

  private poserMarcheur(dt: number, f: number, u: Univers, vue: Vue, o: { marcheur: Marche; temps: number; allure: number }): void {
    this.bonhomme.alpha = f;
    this.ombre.alpha = 0;
    if (f <= 0) return;
    const m = o.marcheur;
    const pied = this.pied;
    const k = vue.echelle;
    this.fleches.objet.scale.setScalar(1);
    // Le pas avance avec le chemin parcouru : les pieds ne patinent pas.
    const vite = Math.hypot(m.v[0], m.v[1]);
    const etat: EtatMarcheur = m.etat === 'nage' ? 'air' : m.etat;
    if (etat === 'marche' || etat === 'course') this.phase += ((vite * dt * (o.allure ? 1 : 0)) / (etat === 'course' ? 1.7 : 1.15)) * Math.PI * 2;
    const voulue = attitude(etat, this.phase, o.temps, m.etat === 'nage' ? -9 : m.v[2]);
    this.pose = melanger(this.pose, voulue, 1 - Math.exp(-dt * (etat === 'marche' || etat === 'course' ? 20 : 10)));
    const q = squelette(this.pose);
    const [c, s] = [Math.cos(m.cap), Math.sin(m.cap)];
    const P = (p: readonly number[]) => new THREE.Vector3((p[0] * c + p[2] * s) * k, p[1] * k, (-p[0] * s + p[2] * c) * k).add(pied);
    this.bonhomme.vider();
    for (const [a, b] of SEGMENTS) this.bonhomme.segment(P(q[a]), P(q[b]));
    this.cercle(this.bonhomme, P(q.tete), CORPS.tete * k, 24);
    this.bonhomme.envoyer();

    // Son ombre : la même silhouette, projetée sur la pente par la lumière du Soleil.
    const L = vue.tournerVers(u.versSoleil);
    const sol = Math.max(u.niveauEau(m.lieu), m.auSol ? m.y : u.altitude(m.lieu));
    const bas = pied.y - (m.y - sol) * k;
    const [px, pz] = sol > m.y + 0.02 ? [0, 0] : [-m.normale[0] / m.normale[2], m.normale[1] / m.normale[2]];
    const versPente = L[1] - px * L[0] - pz * L[2];
    if (L[1] > 0.06 && versPente > 0.05) {
      this.ombre.alpha = f * 0.4;
      this.ombre.vider();
      const O = (p: THREE.Vector3) => {
        const t = Math.max(0, (p.y - bas - px * (p.x - pied.x) - pz * (p.z - pied.z)) / versPente);
        return new THREE.Vector3(p.x - L[0] * t, p.y - L[1] * t + 0.02 * k, p.z - L[2] * t);
      };
      for (const [a, b] of SEGMENTS) this.ombre.segment(O(P(q[a])), O(P(q[b])));
      const t = P(q.tete);
      const X = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const r = (i: number) => O(t.clone().addScaledVector(X, Math.cos((i / 24) * 2 * Math.PI) * CORPS.tete * k).add(new THREE.Vector3(0, Math.sin((i / 24) * 2 * Math.PI) * CORPS.tete * k, 0)));
      for (let i = 0; i < 24; i++) this.ombre.segment(r(i), r(i + 1));
      this.ombre.envoyer();
    }
    if (o.allure) this.forcesCorps('marcheur', dt, m, k, pied, 0.72 * k, 0.34 * k);
  }

  /** Chaque bête garde son corps plié tant qu'on la voit : sa pose suit la précédente. */
  private readonly corpsDe = new Map<Animal, { corps: BeteDessinee; pied: THREE.Vector3; attente: number; vu: { x: number; y: number; r: number } | null }>();
  private readonly libres: BeteDessinee[] = [];
  /** Où sont les bêtes dessinées, à l'écran, sauf celle qu'on suit. */
  get gazellesVues(): { bete: Animal; x: number; y: number; r: number }[] {
    return [...this.corpsDe].flatMap(([bete, x]) => (x.vu && x.corps !== this.gazelle ? [{ bete, ...x.vu }] : []));
  }
  private prendre(forme: Forme): BeteDessinee {
    const k = this.libres.findIndex((x) => x.forme === forme);
    const corps = k < 0 ? new BeteDessinee(forme) : this.libres.splice(k, 1)[0];
    if (!corps.objet.parent) this.scene.add(corps.objet);
    return corps;
  }
  private poserTroupeau(dt: number, u: Univers, vue: Vue, o: { gazelle: Animal; troupeau: readonly Animal[]; choix: string | null; allure: number }): void {
    const garde = new Set(o.troupeau).add(o.gazelle);
    for (const [a, x] of this.corpsDe) if (!garde.has(a) || x.corps.forme !== formeDe(a)) {
      x.corps.objet.visible = x.corps.plie = false;
      this.libres.push(x.corps);
      this.corpsDe.delete(a);
      this.forcesDe.delete(`bete${a.vie.id}`);
    }
    for (const a of garde) {
      let x = this.corpsDe.get(a);
      if (!x) this.corpsDe.set(a, (x = { corps: this.prendre(formeDe(a)), pied: new THREE.Vector3(), attente: 0, vu: null }));
      const suivie = a === o.gazelle;
      if (suivie) [this.gazelle, x.vu] = [x.corps, this.gazelleVue];
      else x.vu = this.situer(u, vue, a.marche, x.pied);
      if (suivie) x.pied.copy(this.piedGazelle);
      x.attente += dt;
      // Plus loin, ses plis se refont moins souvent : l'œil ne le voit pas.
      const loin = suivie ? 0 : this.camera.position.distanceTo(x.pied) / vue.echelle;
      const pli = x.attente > (loin < 25 ? 0 : loin < 60 ? 0.045 : 0.1);
      this.poserGazelle(x.attente, u, vue, o, a, x.corps, x.pied, !!x.vu, suivie ? 'gazelle' : `bete${a.vie.id}`, pli, loin);
      if (pli) x.attente = 0;
    }
  }
  private poserGazelle(dt: number, u: Univers, vue: Vue, o: { gazelle: Animal; choix: string | null; allure: number }, a: Animal, corps: BeteDessinee, p: THREE.Vector3, vu: boolean, cle: string, pli = true, loin = 0): void {
    const [m, k] = [a.marche, vue.echelle];
    const f = vu ? Math.min(1, Math.max(0, (400 - this.camera.position.distanceTo(p) / k) / 200)) : 0;
    if (f <= 0) return void (corps.objet.visible = false);
    const y = Number.isNaN(m.y) ? u.altitude(m.lieu) : m.y;
    const sol = Math.max(u.niveauEau(m.lieu), m.auSol ? y : u.altitude(m.lieu));
    corps.maj(dt, a, {
      pied: p, k, f, axiome: vue.axiome, soleil: vue.tournerVers(u.versSoleil), lumiere: this.terrain.matiere.uniforms,
      est: -m.normale[0] / m.normale[2], nord: -m.normale[1] / m.normale[2], bas: sol - y, vif: o.allure > 0,
    }, pli);
    const t = a.echelle * (a instanceof Lion ? 1.65 : 1);
    // Toutes ont leurs flèches ; les noms ne se lisent que sur les plus proches.
    if (o.allure && loin < 45 && pli) this.forcesCorps(cle, dt, m, k, p, 0.51 * k * t, 0.46 * k * t, loin < 12);
    if (a !== o.gazelle) return;
    if (vue.axiome > 0.5 && vue.D < 40) for (const n of corps.percues) this.etiquettes.push({ ...n, alpha: vue.axiome, gauche: false });
    // L'œil des lois ouvert sur elle, en Axiome : chaque organe dit son nom.
    if ((o.choix === 'gazelle' || o.choix === 'lion') && vue.axiome > 0.5 && vue.D < 14) for (const n of corps.noms(a)) this.etiquettes.push({ ...n, alpha: vue.axiome, gauche: false });
  }

  // --- Les petits corps ---
  private readonly petitsDe = new Map<Petit, { corps: PetitDessine; pied: THREE.Vector3; attente: number; vu: { x: number; y: number; r: number } | null }>();
  private readonly petitsLibres: PetitDessine[] = [];
  get petitsVus(): { bete: Petit; x: number; y: number; r: number }[] { return [...this.petitsDe].flatMap(([bete, x]) => (x.vu ? [{ bete, ...x.vu }] : [])); }
  petitDessine(a: Petit): PetitDessine | undefined { return this.petitsDe.get(a)?.corps; }
  private lieuImage(u: Univers, vue: Vue, l: Lieu, y: number): THREE.Vector3 {
    const [n, T] = [u.verticale(l), u.systeme.position(u.systeme.de('terre'))];
    const R = u.systeme.de('terre').rayon + y * vue.exageration;
    return v3(vue.versImage([T[0] + n[0] * R, T[1] + n[1] * R, T[2] + n[2] * R]));
  }
  private poserPetits(dt: number, u: Univers, vue: Vue, o: { petits: readonly Petit[]; petit: Petit | null; fleurs: readonly Fleur[]; nid: (Lieu & { sol: number }) | null; choix: string | null; allure: number; temps: number }): void {
    const k = vue.echelle;
    const garde = new Set(o.petits);
    for (const [a, x] of this.petitsDe) if (!garde.has(a)) {
      x.corps.objet.visible = x.corps.plie = false;
      this.petitsLibres.push(x.corps);
      this.petitsDe.delete(a);
      this.forcesDe.delete(`petit${a.id}${a.espece.sorte}`);
    }
    for (const s of Object.keys(this.flechesDe) as Sorte[]) this.flechesDe[s].objet.scale.setScalar(1);
    this.petitVu = null;
    for (const a of garde) {
      const s = a.espece.sorte;
      let x = this.petitsDe.get(a);
      if (!x) {
        const i = this.petitsLibres.findIndex((y) => y.sorte === s);
        const corps = i < 0 ? new PetitDessine(s) : this.petitsLibres.splice(i, 1)[0];
        if (!corps.objet.parent) this.scene.add(corps.objet);
        this.petitsDe.set(a, (x = { corps, pied: new THREE.Vector3(), attente: 0, vu: null }));
      }
      const m = a.marche;
      x.vu = this.situer(u, vue, m, x.pied, a === o.petit);
      if (a === o.petit) this.petitVu = x.vu;
      const loin = this.camera.position.distanceTo(x.pied) / k;
      // Il s'efface avant de n'être plus qu'un point.
      const f = x.vu ? Math.min(1, Math.max(0, 1.5 - loin / (220 * a.espece.long))) * Math.min(1, a.vecu * 1.5) : 0;
      if (f <= 0) { x.corps.objet.visible = false; continue; }
      x.attente += dt;
      const pli = a === o.petit || !x.corps.plie || x.attente > (loin < 30 * a.espece.long ? 0 : 0.045);
      const y = Number.isNaN(m.y) ? u.altitude(m.lieu) : m.y;
      const sol = m.auSol ? y : s === 'poisson' ? u.altitude(m.lieu) : Math.max(u.niveauEau(m.lieu), u.altitude(m.lieu));
      x.corps.maj(x.attente, a, {
        pied: x.pied, k, f, axiome: vue.axiome, soleil: vue.tournerVers(u.versSoleil), lumiere: this.terrain.matiere.uniforms,
        est: -m.normale[0] / m.normale[2], nord: -m.normale[1] / m.normale[2], bas: sol - y, vif: o.allure > 0,
      }, pli);
      const U = a.espece.long * k;
      const g = this.flechesDe[s];
      g.objet.scale.setScalar(U);
      if (o.allure && loin < 60 * a.espece.long && pli) this.forcesCorps(`petit${a.id}${s}`, x.attente, m, 1, x.pied.clone().divideScalar(U), (0.5 * m.corps.taille) / a.espece.long, 0.4, a === o.petit, g);
      if (pli) x.attente = 0;
      if (a === o.petit && o.choix === s && vue.axiome > 0.5) for (const n of x.corps.noms(a)) this.etiquettes.push({ ...n, alpha: vue.axiome, gauche: false });
    }
    // --- Ce qui les entoure ---
    const terre = vue.foyer === 'terre' && vue.explore && !u.terreAbsorbee && vue.D < 60;
    const R = u.systeme.de('terre').rayon;
    const pose = (l: Lieu, sol = u.altitude(l)) => this.lieuImage(u, vue, l, sol);
    this.alentours.maj({
      k, lumiere: this.terrain.matiere.uniforms,
      fleurs: terre ? o.fleurs.map((f) => ({ p: pose(f.lieu, f.sol), h: f.h, cap: f.cle % 6.28 })) : [],
      nid: terre && o.nid && Math.hypot(...entre(vue.lieu, o.nid, R)) < 200 ? pose(o.nid, o.nid.sol) : null,
      eau: terre && this.plonge > 0.01 ? { p: this.lieuImage(u, vue, vue.lieu, u.niveauEau(vue.lieu)), e: vue.lieu.longitude * Math.cos(vue.lieu.latitude) * R, n: vue.lieu.latitude * R, f: this.plonge * (1 - 0.7 * vue.axiome), houle: (e, n) => 0.012 * (Math.sin(e * 2.1 + o.temps * 1.7) + Math.sin(n * 2.7 - o.temps * 1.3 + e * 0.8)) } : null,
    });
  }

  /** Toutes les forces d'un corps, au moment où elles agissent. Un pas régulier sur le plat ne montre que la vitesse ; au repos, tout s'efface. */
  private forcesCorps(qui: string, dt: number, m: Marche, k: number, pied: THREE.Vector3, centre: number, rayon: number, etiqueter = true, fleches = this.fleches): void {
    let agit = this.forcesDe.get(qui);
    if (!agit) this.forcesDe.set(qui, (agit = new Agit()));
    const image = (x: readonly number[]) => new THREE.Vector3(x[0], x[2], -x[1]);
    const lisse = 1 - Math.exp(-dt * 7);
    for (const cle of new Set([...agit.forces.keys(), ...Object.keys(m.parts)])) {
      const vers = image(m.parts[cle as NomForce] ?? [0, 0, 0]);
      const x = agit.forces.get(cle);
      if (x) x.lerp(vers, lisse);
      else agit.forces.set(cle, vers);
    }
    const vite = Math.hypot(...m.v);
    const long = (c: string) => agit!.forces.get(c)?.length() ?? 0;
    agit.repos = m.auSol && vite < 0.1 ? agit.repos + dt : 0;
    // Ce qui sort de l'ordinaire : partir, freiner, une vraie pente, l'eau, un grand vent, un tronc, le vide.
    const special = !m.auSol || long('f') > 1.9 || long('arbre') > 0.3 || long('vent') > 0.4 || long('prise') > 0.2 || m.trempe > 0.1 || m.etat === 'glisse';
    agit.calme = special ? 0 : agit.calme + dt;
    if (agit.repos > 2.5 && long('prise') < 0.2) return;
    const n1 = (x: number) => x.toFixed(1).replace('.', ',');
    const NOMS: Record<NomForce, string> = { P: `P = m g, g = ${n1(long('P'))} m/s²`, N: 'N', f: 'f', vent: 'vent', archimede: 'Archimède', eau: 'eau', arbre: 'N tronc', bras: 'f', prise: 'prise', ailes: 'ailes', nageoires: 'nageoires' };
    const liste: ForceAffichee[] = [];
    if (agit.calme < 0.8) for (const [cle, a] of agit.forces) if (a.length() > (cle === 'P' || cle === 'N' ? 0.05 : 0.25)) liste.push({ cle, nom: NOMS[cle as NomForce], a: a.clone(), echelle: 0.06 * k });
    // Une flèche de vitesse garde une longueur lisible, même à 80 km/h.
    if (vite > 0.15) liste.push({ cle: 'v', nom: `v = ${n1(vite)} m/s`, a: image(m.v), echelle: (0.25 * k) / Math.max(1, vite / 6) });
    fleches.corps(qui, new THREE.Vector3(0, centre, 0).add(pied), rayon, liste, { etiqueter, sol: m.auSol ? pied.y : undefined });
  }
}

/** Un jeune mâle n'a pas encore sa crinière. */
const formeDe = (a: Animal): Forme => (!(a instanceof Lion) ? 'gazelle' : a.vie.sexe === 'm' && a.vie.age > 2.5 ? 'lion' : 'lionne');

/** Depuis quand un corps est au repos, et depuis quand ses forces ont changé (s) : elles se montrent quand elles agissent, puis s'effacent. */
class Agit { repos = 0; calme = 0; readonly forces = new Map<string, THREE.Vector3>(); }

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
