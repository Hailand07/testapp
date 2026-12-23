import * as THREE from 'three';
import { interieur, ORGANES, type Interieur, type NomOrgane } from '../style/organes';
import { melanger, Pliage, type P3 } from '../style/pliage';
import { allure4, baisser, gazelle, lion, repos4, type Pose4 } from '../style/quadrupede';
import { TraitsVivants } from '../visualisation/vues';
import type { Animal } from './animal';
import type { Endroit } from './blessures';
import { FACETTE } from './verdure';

/**
 * L'animal plié, posé dans le monde. Aucun calcul de loi ici : `animal.ts` dit où il est, ce qu'il fait et comment battent ses organes.
 * Habillé : ses facettes, éclairées comme les arbres. En Axiome : ses plis, ses os, et à travers eux ses organes ; le cœur est rouge et bat.
 */
const SOMMET = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 bar; attribute vec3 peint;
  varying vec3 vP; varying vec3 vBar; varying vec3 vH; flat varying vec3 fC;
  void main() {
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    p = modelViewMatrix * p;
    vP = p.xyz; vBar = bar; fC = peint;
    vH = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }`;
const remplacer = (s: string, a: string, b: string): string => {
  if (!s.includes(a)) throw new Error('facette : le texte à changer a disparu');
  return s.replace(a, b);
};
/** En Axiome, le corps devient une vitre : il ne reste que ses plis. */
const PEAU = remplacer(remplacer(remplacer(remplacer(FACETTE, 'smoothstep(0.10, 0.28,', 'smoothstep(0.35, 0.9,'), 'fond * 0.42 * pli', 'fond * 0.8 * pli'), 'uniform float axiome;', 'uniform float axiome; uniform float fondu; uniform float vitre; uniform float fin;'),
  'gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);', 'gl_FragColor = vec4(mix(vu, traits, axiome), fondu * mix(1.0, vitre + 0.75 * pli * fin, axiome));');
const ROUGE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vP; varying vec3 vBar; uniform float axiome; uniform float fondu; uniform float finesse;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    vec3 e = vBar / max(fwidth(vBar), 1e-6);
    float pli = 1.0 - smoothstep(finesse * 0.6, finesse * 0.6 + 0.9, min(e.x, min(e.y, e.z)));
    float l = 0.7 + 0.3 * abs(dot(n, normalize(vec3(0.35, 0.75, 0.55))));
    gl_FragColor = vec4(mix(vec3(1.0, 0.012, 0.022) * l, vec3(0.42, 0.0, 0.008), 0.55 * pli), axiome * fondu);
    #include <colorspace_fragment>
  }`;
/** Son ombre : le même corps, couché sur la pente par la lumière du Soleil. */
const SOMMET_OMBRE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 soleilIci; uniform vec2 pente; uniform float bas;
  void main() {
    float t = max(0.0, (position.y - bas - dot(pente, position.xz)) / (soleilIci.y - dot(pente, soleilIci.xz)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position - soleilIci * t + vec3(0.0, 0.025, 0.0), 1.0);
    #include <logdepthbuf_vertex>
  }`;
const OMBRE = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float force;
  void main() {
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(0.0, 0.0, 0.0, force);
  }`;

/** Le sang sur le pelage : sombre, sans éclat. Il ne se voit que là où une loi l'a fait couler. */
const SANG = new THREE.Color(0x5a0d0b).toArray();
/** Où se trouvent les plaies, dans les mesures d'une gazelle au repos (voir `Pliage.place`). */
const PLAIES: Record<Endroit, P3> = { croupe: [-0.27, 0.6, 0.09], flanc: [0.02, 0.56, 0.1], gorge: [0.3, 0.62, 0.05] };

/** Une peau pliée qui bouge : toujours les mêmes facettes, des points qui se déplacent. */
export class Peau {
  readonly geo = new THREE.BufferGeometry();
  private readonly index: number[];
  constructor(p: Pliage) {
    this.index = p.facettes.flatMap((f) => [f.a, f.b, f.c]);
    const n = this.index.length;
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('bar', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => (i % 9 % 4 === 0 ? 1 : 0)), 3));
    const c = new THREE.Color();
    const peint = new Float32Array(n * 3);
    p.facettes.forEach((f, i) => {
      const s = Math.sin(i * 91.7 + 13.1) * 43758.5453;
      c.set(f.couleur).multiplyScalar(0.95 + 0.1 * (s - Math.floor(s)));
      for (let j = 0; j < 3; j++) peint.set([c.r, c.g, c.b], i * 9 + j * 3);
    });
    this.geo.setAttribute('peint', new THREE.BufferAttribute(peint, 3));
    this.maj(p);
  }
  private propre: Float32Array | null = null;
  /** Assombrir quelques facettes, chacune de 0 à 1 ; les autres reprennent leur couleur. */
  tacher(taches: readonly { facette: number; fort: number }[]): void {
    const a = this.geo.attributes.peint as THREE.BufferAttribute;
    const t = a.array as Float32Array;
    this.propre ??= t.slice();
    t.set(this.propre);
    for (const { facette: f, fort } of taches) for (let i = f * 9; i < f * 9 + 9; i++) t[i] += (SANG[i % 3] - t[i]) * fort;
    a.needsUpdate = true;
  }
  maj(p: Pliage): void {
    const a = this.geo.attributes.position as THREE.BufferAttribute;
    const t = a.array as Float32Array;
    for (let i = 0, o = 0; i < this.index.length; i++) { const q = p.points[this.index[i]]; t[o++] = q[0]; t[o++] = q[1]; t[o++] = q[2]; }
    a.needsUpdate = true;
  }
}

/** Le pliage de la gazelle a 81 cm à l'épaule ; une gazelle de Thomson, 66. Celui du lion, 1,1 m : un peu moins pour une lionne, un peu plus pour un mâle. */
export type Forme = 'gazelle' | 'lionne' | 'lion';
const TAILLES: Record<Forme, number> = { gazelle: 0.82, lionne: 0.95, lion: 1.08 };
export interface Cadre {
  /** Ses pieds dans l'image, unités de l'image par mètre, fondu de 0 à 1. */
  pied: THREE.Vector3; k: number; f: number; axiome: number;
  /** Vers le Soleil, dans l'image ; lumière du terrain. */
  soleil: P3; lumiere: Record<string, THREE.IUniform>;
  /** Montée du sol vers l'est et vers le nord ; hauteur du sol ou de l'eau sous ses pieds (m). */
  est: number; nord: number; bas: number;
  /** Le temps passe-t-il ? */ vif: boolean;
}

/** Une matière de papier plié : la peau, un organe, une fleur. */
const uniformes = (vitre: number, fin: number): Record<string, THREE.IUniform> => ({ soleil: { value: null }, force: { value: 1 }, teinteSoleil: { value: null }, horizon: { value: null }, air: { value: 0 }, visibilite: { value: 1 }, finesse: { value: 1 }, axiome: { value: 0 }, fondu: { value: 1 }, vitre: { value: vitre }, fin: { value: fin } });
export const papier = (plus: THREE.ShaderMaterialParameters = {}, vitre = 0.08, fin = 1, fragmentShader = PEAU) => new THREE.ShaderMaterial({ vertexShader: SOMMET, fragmentShader, uniforms: uniformes(vitre, fin), side: THREE.DoubleSide, transparent: true, ...plus });
export function eclairerPapier(x: Record<string, THREE.IUniform>, lumiere: Record<string, THREE.IUniform>, fondu: number): void {
  for (const n of ['soleil', 'force', 'horizon', 'air', 'visibilite', 'finesse', 'axiome']) x[n].value = lumiere[n].value;
  x.teinteSoleil.value = lumiere.teinte.value;
  x.fondu.value = fondu;
}

/** Tout corps plié : sa peau, son cœur, ses autres organes, ses os et son ombre. Chaque espèce y ajoute ses poses. */
export class CorpsPlie {
  readonly objet = new THREE.Group();
  protected readonly peau: Peau;
  protected readonly coeur: Peau;
  protected readonly autres: Peau;
  private readonly mailles: THREE.Mesh[] = [];
  private readonly u: Record<string, THREE.IUniform>[] = [];
  private readonly ombre: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  protected readonly interieurs: THREE.Mesh[];
  readonly os = new TraitsVivants(120);
  protected readonly matrice = new THREE.Matrix4();
  /** Faux tant que ce corps n'a pas pris la pose de sa bête : il se plie alors avant d'être montré. */
  plie = false;

  constructor(peau: Pliage, coeur: Pliage, autres: Pliage) {
    [this.peau, this.coeur, this.autres] = [new Peau(peau), new Peau(coeur), new Peau(autres)];
    const matiere = (...x: Parameters<typeof papier>) => { const m = papier(...x); this.u.push(m.uniforms); return m; };
    // Le cœur d'abord, les autres organes, puis la peau : seule la face tournée vers l'œil se dessine, et ce qu'elle contient se voit au travers.
    const poser = (g: Peau, m: THREE.Material, ordre: number) => {
      const x = new THREE.Mesh(g.geo, m);
      x.renderOrder = ordre;
      x.frustumCulled = x.matrixAutoUpdate = false;
      this.mailles.push(x);
      this.objet.add(x);
      return x;
    };
    this.interieurs = [poser(this.coeur, matiere({}, 0.08, 1, ROUGE), 1), poser(this.autres, matiere({ depthWrite: false }, 0.03, 0.55), 2)];
    poser(this.peau, matiere({ colorWrite: false }), 3);
    poser(this.peau, matiere({ depthWrite: false }), 4);
    // Là où deux facettes jettent leur ombre au même endroit, elle ne compte qu'une fois.
    this.ombre = poser(this.peau, new THREE.ShaderMaterial({
      vertexShader: SOMMET_OMBRE, fragmentShader: OMBRE, uniforms: { soleilIci: { value: new THREE.Vector3(0, 1, 0) }, pente: { value: new THREE.Vector2() }, bas: { value: 0 }, force: { value: 0.3 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp,
    }), 0) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    // Ses os se tracent avant la peau : elle ne les cache pas.
    this.os.objet.children.forEach((x) => { x.renderOrder = 2; });
    this.objet.add(this.os.objet);
    this.objet.visible = false;
  }
  /** Un point du corps, dans l'image. */
  place = (p: P3): THREE.Vector3 => new THREE.Vector3(...p).applyMatrix4(this.matrice);
  protected poser(): void { for (const x of this.mailles) { x.matrix.copy(this.matrice); x.matrixWorldNeedsUpdate = true; } }
  protected tracerOs(l: [P3, P3][]): void {
    this.os.vider();
    for (const [a, b] of l) this.os.segment(this.place(a), this.place(b));
    this.os.envoyer();
  }
  protected eclairer(c: Cadre): void { for (const x of this.u) eclairerPapier(x, c.lumiere, c.f); }
  /** `s`, `q` : sinus et cosinus de son cap ; `monte`, `cote` : la pente sous lui, devant et à droite. */
  protected ombrager(c: Cadre, s: number, q: number, monte: number, cote: number, si = true): void {
    const L = new THREE.Vector3(...c.soleil);
    const ici = [L.x * s + L.z * q, L.y, -L.x * q + L.z * s];
    const x = this.ombre.material.uniforms;
    this.ombre.visible = si && c.axiome < 0.98 && L.y > 0.08 && L.y - ici[0] * monte - ici[2] * cote > 0.08;
    (x.soleilIci.value as THREE.Vector3).set(ici[0], ici[1], ici[2]);
    (x.pente.value as THREE.Vector2).set(monte, cote);
    x.bas.value = c.bas;
    x.force.value = 0.34 * c.f * (1 - c.axiome) * Math.min(1, (L.y - 0.08) * 6);
  }
}

export class BeteDessinee extends CorpsPlie {
  /** Ce qu'elle perçoit, en Axiome. */
  readonly sens = new TraitsVivants(4);
  percues: { cle: string; texte: string; point: THREE.Vector3 }[] = [];
  private pose: Pose4;
  private cou = 0.9;
  private phase = 0;
  private t = 0;
  private couchee = 0;
  private dedans: Interieur;

  /** Un seul plan pour les quadrupèdes : seuls changent la peau et les mesures. */
  private readonly espece: 'gazelle' | 'lion';
  private get peauPliee(): Pliage { return this.forme === 'gazelle' ? gazelle(this.pose, this.cou) : lion(this.pose, this.forme === 'lion'); }

  constructor(readonly forme: Forme = 'gazelle') {
    const espece = forme === 'gazelle' ? 'gazelle' : 'lion';
    const pose = repos4(espece, 0);
    const p = forme === 'gazelle' ? gazelle(pose, 0.9) : lion(pose, forme === 'lion');
    const dedans = interieur(p, { battement: 0, souffle: 0, panse: 0.5, vit: 1 });
    super(p, dedans.coeur, dedans.autres);
    [this.espece, this.pose, this.dedans] = [espece, pose, dedans];
    this.objet.add(this.sens.objet);
  }

  /** `plier` : refaire ses plis, ou seulement la remettre à sa place. */
  maj(dt: number, a: Animal, cadre: Cadre, plier = true): void {
    // Tout ce qui suit se compte dans les mesures du pliage.
    const taille = TAILLES[this.forme] * a.echelle;
    const fauve = this.espece === 'lion';
    const l = a as unknown as { tapi?: boolean; couche?: boolean; tient?: unknown };
    const c = { ...cadre, k: cadre.k * taille, bas: cadre.bas / taille };
    this.objet.visible = c.f > 0.01;
    if (!this.objet.visible) return;
    if (!plier && this.plie) {
      this.matrice.setPosition(c.pied);
      this.poser();
      return;
    }
    this.plie = true;
    const m = a.marche;
    const pas = c.vif ? dt : 0;
    this.t += pas;
    const vite = Math.hypot(m.v[0], m.v[1]) / taille;
    // Le corps regarde vers `cap` : x devant, y en haut, z à droite.
    const [s, q] = [Math.sin(m.cap), Math.cos(m.cap)];
    const penche = (x: number) => Math.min(0.9, Math.max(-0.9, x));
    const [monte, cote] = m.auSol ? [penche(c.est * s - c.nord * q), penche(-c.est * q - c.nord * s)] : [0, 0];
    const sol = (x: number, z: number) => monte * x + cote * z;
    // --- L'allure : la foulée s'allonge avec la vitesse, au rythme que permettent ses pattes ---
    const court = m.etat === 'course' || m.etat === 'glisse';
    const foulee = fauve ? (court ? Math.max(2.4, vite / 2.9) : 1.12) : court ? Math.max(1.7, vite / 3.2) : 0.72;
    let voulue: Pose4;
    let cou = 0.9;
    if (a.mort) [voulue, cou] = [repos4(this.espece, 0), 0.35];
    else if (!m.auSol && m.etat !== 'nage') {
      // En l'air : les pattes se rassemblent, le corps suit sa trajectoire.
      voulue = { ...allure4(this.espece, 0.42, 1, this.t), tangage: Math.max(-0.35, Math.min(0.35, m.v[2] * 0.06)) };
      cou = 0.95;
    } else if (m.etat === 'marche' || court || m.etat === 'nage') {
      this.phase += (Math.max(vite, m.etat === 'nage' ? 0.9 : 0) * pas) / foulee;
      voulue = allure4(this.espece, this.phase, court ? 1 : 0, this.t, sol, foulee);
      cou = court ? 0.72 : a.occupation === 'broute' ? 0.12 : 0.9 + 0.04 * Math.sin(this.phase * 12.6);
    } else {
      voulue = repos4(this.espece, this.t, sol);
      // Elle broute, puis lève la tête un moment.
      if (a.occupation === 'broute') cou = a.basse ? 0.04 : 0.94;
      else if (a.occupation === 'boit' || a.occupation === 'mange') cou = 0.02 + (a.occupation === 'mange' ? 0.1 * Math.max(0, Math.sin(this.t * 2.6)) : 0);
      else cou = 0.94 + 0.04 * Math.sin(this.t * 0.5);
    }
    if (l.tient) cou = 0.12 + 0.06 * Math.sin(this.t * 7);
    if (a.tenue) { cou = 0.45 + 0.25 * Math.sin(this.t * 6); voulue.tete = [0, 0, 0.5 * Math.sin(this.t * 4.3), 0]; }
    if (fauve && !a.mort) {
      if (l.couche) voulue = baisser(voulue, 1);
      else if (l.tapi) { voulue = baisser(voulue, 0.5); cou = Math.min(cou, 0.7); }
    }
    // La tête se tourne vers ce qu'elle perçoit ; les oreilles aussi, si le bruit vient de derrière.
    const vers = a.regard();
    if (vers !== null) {
      cou = Math.max(cou, 0.98);
      voulue.tete = [0, 0, 1.15 * Math.tanh(vers), 0.05];
      if (a.percu!.par.includes('ouie')) voulue.oreilles = Math.abs(vers) > 1.6 ? [1, 1] : [0, 0];
    }
    if (!a.mort) {
      voulue.tangage += monte * 0.85;
      voulue.souffle = Math.sin(2 * Math.PI * a.souffle) * (1 + 0.8 * Math.min(1, a.souffles / 80));
    }
    this.pose = melanger(this.pose, voulue, 1 - Math.exp(-dt * (m.etat === 'marche' || court ? 22 : 9)));
    this.cou += (cou - this.cou) * (1 - Math.exp(-dt * 4));
    if (fauve) {
      // Son cou est court : pour baisser la tête, c'est l'épaule qui descend.
      const b = 0.94 - this.cou;
      this.pose = { ...this.pose, tete: [this.pose.tete[0] * 0.5 + 0.1 * b, -0.36 * b, this.pose.tete[2] * 0.6, -0.55 * b], tangage: this.pose.tangage };
    }
    this.couchee += ((a.mort ? 1 : 0) - this.couchee) * (a.mort ? 1 - Math.exp(-dt * 2.2) : 1);

    // --- Sa place dans l'image ; morte, elle est couchée sur le flanc ---
    const w = this.couchee * 1.5;
    const [cw, sw] = [Math.cos(w), Math.sin(w)];
    const X = new THREE.Vector3(s, 0, q);
    const [Y0, Z0] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(-q, 0, s)];
    const Y = Y0.clone().multiplyScalar(cw).addScaledVector(Z0, sw);
    const Z = Z0.clone().multiplyScalar(cw).addScaledVector(Y0, -sw);
    const o = c.pied.clone().addScaledVector(Y0, 0.1 * this.couchee * c.k).addScaledVector(Z0, -0.6 * sw * c.k);
    this.matrice.makeBasis(X.multiplyScalar(c.k), Y.multiplyScalar(c.k), Z.multiplyScalar(c.k)).setPosition(o);
    this.poser();

    // --- Ses plis ---
    const p = this.peauPliee;
    this.peau.maj(p);
    this.blesser(a, p);
    const voit = c.axiome > 0.02;
    for (const x of this.interieurs) x.visible = voit;
    if (voit) {
      this.dedans = interieur(p, { battement: a.battement, souffle: a.souffle, panse: a.panse / a.espece.panse, vit: Math.min(1, a.coeur / 40) });
      this.coeur.maj(this.dedans.coeur);
      this.autres.maj(this.dedans.autres);
      this.tracerOs([...p.os, ...this.dedans.vaisseaux]);
    }
    // En Axiome, un trait va d'elle à ce qu'elle perçoit : la lumière, le bruit ou l'odeur qui lui parvient.
    this.sens.vider();
    this.percues = [];
    const file = (cap: number, loin: number, haut: number, texte: string) => {
      const d = Math.min(loin, 14) * cadre.k;
      const de = this.place((p.place as { tete: (v: P3) => P3 }).tete([0.03, 0.02, 0]));
      const a2 = c.pied.clone().add(new THREE.Vector3(Math.sin(cap) * d, haut * cadre.k, Math.cos(cap) * d));
      this.sens.segment(de, a2);
      this.percues.push({ cle: `sens:${texte}`, texte, point: de.clone().lerp(a2, Math.min(0.5, (1.2 * cadre.k) / Math.max(1e-9, d))).add(new THREE.Vector3(0, 0.22 * cadre.k, 0)) });
    };
    if (voit && !a.mort) {
      if (a.percu && vers !== null) file(a.percu.cap, a.percu.loin, 1.2, a.percu.par.map((x) => ({ vue: fauve ? 'le voit' : 'elle le voit', ouie: 'l’entend', odorat: 'le sent' })[x]).join(', '));
      const proie = (a as unknown as { proie?: { loin: number; e: number; n: number } | null }).proie;
      if (fauve && proie && a.besoin === 'chasse') file(Math.atan2(proie.e, -proie.n), proie.loin, 0.6, 'sa proie');
      if (a.eau && a.besoin === 'soif' && a.occupation !== 'boit') file(a.eau.cap, a.eau.loin, 0.1, { vue: 'elle voit l’eau', odorat: 'elle sent l’eau', souvenir: 'elle se souvient', pente: 'elle descend' }[a.eau.par]);
    }
    this.sens.envoyer();
    this.sens.alpha = voit ? c.axiome * c.f : 0;
    this.os.alpha = voit ? c.axiome * c.f : 0;
    this.eclairer(c);
    // --- Son ombre ---
    this.ombrager(c, s, q, monte, cote, this.couchee < 0.5);
  }

  private signe = '';
  /** Ses plaies : une facette chacune, d'autant plus sombre que la plaie est profonde. */
  private blesser(a: Animal, p: Pliage): void {
    const l = a.plaies.filter((x) => x.coule > 0 || x.profond > 0.02).slice(-4), perdu = Math.min(1, (1 - a.sang) / 0.4);
    /** Ce que l'on a déjà pris de ce corps : il s'ouvre par le ventre. */
    const pris = a.mort ? Math.min(1, Math.max(a.ouvert ? 0.12 : 0, 1 - a.viande / (0.6 * a.espece.corps.masse))) : 0;
    const signe = l.map((x) => x.ou + Math.round(x.profond * 400)).join() + `/${Math.round(perdu * 6)}/${Math.round(pris * 10)}`;
    if (signe === this.signe) return;
    this.signe = signe;
    const prises = new Set<number>();
    const milieux = l.length || pris > 0.05 ? p.facettes.map((f) => [0, 1, 2].map((j) => (p.points[f.a][j] + p.points[f.b][j] + p.points[f.c][j]) / 3)) : [];
    const taches = l.map((x, i) => {
      const [X, Y, Z] = PLAIES[x.ou];
      const o = p.place!.tronc([X, Y, i % 2 ? -Z : Z]);
      let [mieux, facette] = [Infinity, 0];
      milieux.forEach((m, k) => {
        const d = Math.hypot(m[0] - o[0], m[1] - o[1], m[2] - o[2]);
        if (d < mieux && !prises.has(k)) [mieux, facette] = [d, k];
      });
      prises.add(facette);
      return { facette, fort: Math.min(0.95, 0.35 + x.profond / 0.04) };
    });
    // Le sang descend : les facettes sous la plaie, d'autant plus bas qu'il en a perdu.
    for (const t of [...taches]) {
      const m = milieux[t.facette];
      if (l[taches.indexOf(t)]?.coule === 0) continue;
      milieux.forEach((q, k) => { if (!prises.has(k) && q[1] < m[1] && q[1] > m[1] - 0.6 * perdu && Math.abs(q[0] - m[0]) < 0.07 + 0.05 * perdu && q[2] * m[2] > -1e-3) { prises.add(k); taches.push({ facette: k, fort: 0.85 }); } });
    }
    if (pris > 0.05) {
      const o = p.place!.tronc([0, 0.45, 0]);
      milieux.map((q, k) => ({ k, d: Math.hypot((q[0] - o[0]) * 0.8, q[1] - o[1], q[2] - o[2]) })).sort((x, y) => x.d - y.d).slice(0, Math.round(milieux.length * 0.5 * pris)).forEach(({ k }) => { if (!prises.has(k)) { prises.add(k); taches.push({ facette: k, fort: 0.95 }); } });
    }
    this.peau.tacher(taches);
  }

  /** Le nom de chaque organe, là où il est. */
  noms(a: Animal): { cle: string; texte: string; point: THREE.Vector3 }[] {
    return (Object.keys(ORGANES) as NomOrgane[]).map((n) => ({
      cle: `organe:${n}`, point: this.place(this.dedans.centres[n]),
      texte: n === 'panse' && this.espece === 'lion' ? 'estomac' : n === 'coeur' ? `${ORGANES[n]}, ${Math.round(a.coeur)} par minute` : ORGANES[n],
    }));
  }
}
