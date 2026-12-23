import { legere } from './profondeur';
import * as THREE from 'three';
import { FEU, LUEUR } from './lueur';
import { HOULE_GLSL, uniformesHoule, Vagues } from './vagues';
import type { V3 } from './astres';
import { BANDES, T_GLACE } from './climat';
import { Eaux, type Moment, type Carnet, type Flots } from './eaux';
import type { Demande } from './ouvrier';
import { VERT } from './plantes';
import { HP, LP, type Pluies } from './pluie';
import { EAU_ICI, Rubans } from './ruban';
import { boule, carreauDe, choisir, cote, facettes, FINESSE, maille, NIVEAUX, noeud, RANGS, tailler, veutFin, type Noeud, type Taille } from './carreaux';
import { TEINTES } from './verdure';
import { TROU, TROU_GLSL } from './trou';
import { CARREAU, decoder, direction, R0, Relief, type Usure } from './relief';
import type { Lieu } from './univers';

/** La Terre en papier plié : taille les carreaux au fil du regard et les habille. Aucun calcul de loi ici. */

export async function lireGris(nom: string): Promise<Uint8Array | null> {
  try {
    const rep = await fetch(`${import.meta.env.BASE_URL}relief/${nom}.png`);
    if (!rep.ok) return null;
    const im = await createImageBitmap(await rep.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas');
    [c.width, c.height] = [im.width, im.height];
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const gris = new Uint8Array(d.length / 4);
    for (let i = 0; i < gris.length; i++) gris[i] = d[i * 4];
    return gris;
  } catch {
    return null;
  }
}
/** Lit les altitudes rangées dans une image grise. */
async function lireImage(nom: string): Promise<Float32Array | null> {
  const gris = await lireGris(nom);
  return gris && decoder(gris, nom === 'globe' ? gris.length / 2 : (CARREAU + 2) ** 2);
}

const glsl = (c: number[]) => `vec3(${c.map((x) => x.toFixed(4)).join(', ')})`;

const SOMMET = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 ici; attribute vec4 dessus; attribute vec3 grille; attribute vec2 avant; uniform float mue;
  uniform vec3 centre; uniform float portee; uniform float naissance; uniform float cote; uniform float echelle;
  uniform float relief; uniform float axiome; uniform float plonge; uniform float gamma; uniform float temperatures[${BANDES}];
  ${EAU_ICI}
  ${HOULE_GLSL}
  uniform vec3 merE; uniform vec3 merN; uniform vec2 ancre;
  flat varying float fOnde; varying float vMont;
  varying vec3 vP; varying vec3 vH; varying vec3 vG; varying float vAlt; varying float vMorph;
  flat varying float fAlt; flat varying float fT; flat varying float fGrain; flat varying vec3 fG;
  float bande(float x) { float u = clamp((x + 1.0) * ${(BANDES / 2).toFixed(1)} - 0.5, 0.0, ${(BANDES - 1.001).toFixed(3)}); int i = int(u); return mix(temperatures[i], temperatures[i + 1], u - float(i)); }
  void main() {
    // Le sol qui s'use passe en douceur de son ancienne hauteur à la nouvelle.
    vec4 ici_ = vec4(ici.xyz, mix(avant.x, ici.w, mue)); vec4 dessus_ = vec4(dessus.xyz, mix(avant.y, dessus.w, mue));
    vec3 di = normalize(ici.xyz + centre);
    float eau = niveauEau(di);
    vec4 loin = modelViewMatrix * vec4(ici.xyz + di * mix(max(ici_.w, eau), ici_.w, max(axiome, plonge)) * relief, 1.0);
    float m = max(naissance, smoothstep(0.88, 0.99, length(loin.xyz) / (portee * echelle)));
    vec4 q = mix(ici_, dessus_, m);
    vMorph = m;
    vG = normalize(q.xyz + centre);
    vAlt = q.w;
    // Habillé, la mer remplit les creux ; en Axiome, on voit son fond.
    // La mer se plie : des houles que les mailles d'ici peuvent montrer.
    fOnde = 0.0;
    // Elle mouille aussi la plage : le ressac la fait monter et redescendre au-delà du rivage.
    if (hauteurMer > 0.02 && eau + 25.0 > q.w) {
      vec2 xy = vec2(dot(q.xyz, merE), dot(q.xyz, merN)) + ancre;
      fOnde = eauQuiBouge(xy, eau - q.w, max(2.4, length(loin.xyz) / echelle / 43.0));
      eau += fOnde;
    }
    vMont = fOnde;
    float h = mix(max(q.w, eau), q.w, max(axiome, plonge)) * relief - grille.z * cote * 0.03;
    vec4 p = modelViewMatrix * vec4(q.xyz + vG * h, 1.0);
    vP = p.xyz;
    vH = mat3(modelViewMatrix) * vG;
    fAlt = q.w; fG = vG;
    fT = bande(vG.y);
    fGrain = fract(sin(dot(grille.xy, vec2(12.9898, 78.233)) + centre.x * 1e-4) * 43758.5453);
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }`.replace('varying float vMorph;', 'varying float vMorph; varying vec2 vUv2; varying float vJupe;').replace('vMorph = m;', 'vMorph = m; vUv2 = grille.xy; vJupe = grille.z;');

const FACETTE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vP; varying vec3 vH; varying vec3 vG; varying float vAlt; varying float vMorph; varying vec2 vUv2; varying float vJupe;
  flat varying float fAlt; flat varying float fT; flat varying float fGrain; flat varying vec3 fG;
  uniform sampler2D climat; uniform sampler2D carte; uniform float parCarte; uniform float relief; uniform float axiome; uniform float plonge; uniform float gamma; uniform float echelle;
  uniform vec3 soleil; uniform float force; uniform vec3 teinte; uniform vec3 horizon; uniform float air; uniform float visibilite; uniform float finesse; uniform float parPixel;
  ${EAU_ICI}
  ${VERT}
  ${HOULE_GLSL}
  flat varying float fOnde; varying float vMont;
  float pentePx(float x) { return length(vec2(dFdx(x), dFdy(x))); }
  /** Un trait là où x passe par un entier ; il s'efface quand ses voisins se serrent. */
  float trait(float x, float px, float serre) { float w = pentePx(x); return w < 1e-7 ? 0.0 : (1.0 - smoothstep(px - 0.5, px + 0.5, abs(fract(x - 0.5) - 0.5) / w)) * (1.0 - smoothstep(serre * 0.4, serre, w)); }
  /** Une courbe de niveau tous les « pas » mètres, le pas s'adaptant à ce qu'on voit. */
  float courbes(float h) {
    // Le pas vient de la distance, pas de la pente : une courbe reste entière d'une facette à l'autre.
    float e = log(max(parPixel * length(vP), 0.0035) * 14.0) / log(10.0);
    float p = pow(10.0, ceil(e)); float k = fract(e);
    if (p > 1000.0) return max(trait(h / 2000.0, finesse, 0.4), trait(h / 1000.0, finesse, 0.3) * smoothstep(4.6, 4.0, e)) * smoothstep(6.4, 5.7, e);
    return max(trait(h / p, finesse, 0.3), trait(h / (p * 0.2), finesse, 0.3) * smoothstep(0.6, 0.3, k));
  }
  ${LUEUR}
  ${TROU_GLSL}
  void main() {
    if (ouvert(vP) > 0.5) discard;
    #include <logdepthbuf_fragment>
    vec3 haut = normalize(vH);
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    if (dot(n, haut) < 0.0) n = -n;
    // La jupe bouche les joints : elle doit passer inaperçue.
    float jupe = step(1e-6, abs(vJupe));
    if (jupe > 0.5) n = haut;
    float alt = vAlt;
    if (parCarte > 0.0) {
      float lod = log2(max(length(fwidth(vG)) * 172.0, 1.0)) + 0.35;
      alt = mix(alt, textureLod(carte, vec2(atan(-vG.z, vG.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(vG.y, -1.0, 1.0)) / 3.14159265), lod).r, parCarte);
    }
    float nappe = niveauEau(normalize(vG));
    float sec = alt - nappe;
    float h = sec - vMont;
    float eau = step(h, 0.0);
    float c = clamp(dot(n, haut), 0.02, 1.0);
    float pente = sqrt(1.0 - c * c) / c / relief;

    // --- Habillé : une couleur par facette. La terre nue d'abord, puis ce qui y pousse. ---
    float a = max(0.0, fAlt - mer);
    // Le climat de l'endroit : pluie et soif de l'air (mm par an). Leur rapport dit si le sol est du sable ou de la terre noire.
    vec2 ou = vec2(atan(-fG.z, fG.x) / 6.2831853 + 0.5, asin(clamp(fG.y, -1.0, 1.0)) / 3.14159265 + 0.5);
    vec4 cl = texture2D(climat, ou);
    // La chaleur d'ici : celle de la latitude, plus ce que les courants marins apportent ou retirent.
    float chaleur = fT + cl.b;
    float T = chaleur - gamma * a / 1000.0;
    float humide = smoothstep(0.08, 0.95, (cl.r + 20.0) / (cl.g + 200.0));
    vec3 chaud = mix(vec3(0.60, 0.44, 0.255), vec3(0.40, 0.275, 0.175), smoothstep(150.0, 2600.0, a));
    chaud = mix(chaud, vec3(0.215, 0.135, 0.085), humide);
    vec3 froid = mix(vec3(0.44, 0.375, 0.27), vec3(0.30, 0.26, 0.21), smoothstep(150.0, 2600.0, a));
    froid = mix(froid, vec3(0.20, 0.16, 0.115), humide);
    vec3 sol = mix(froid, chaud, smoothstep(274.0, 297.0, chaleur));
    // Les plantes : la même loi que pour chaque arbre (plantes.ts), lue par facette.
    vec3 vi = texture2D(vivant, ou).rgb;
    vec4 pl = pousser(vi, a);
    // La plage reste nue : le sel.
    pl.yz *= mix(1.0, smoothstep(0.8, 2.2, alt - mer), step(abs(nappe - mer), 0.01) * (1.0 - parCarte));
    float cone = 1.0 - smoothstep(288.0, 292.0, pl.w);
    float feuille = mix(0.35, 1.0, smoothstep(273.0, 284.0, T));
    vec3 pre = mix(mix(${glsl(TEINTES.seche)}, ${glsl(TEINTES.verte)}, clamp((vi.z - 0.15) / 0.4, 0.0, 1.0)), ${glsl(TEINTES.morte)}, 0.6 * (1.0 - feuille));
    vec3 bois = mix(mix(${glsl(TEINTES.feuillu)}, ${glsl(TEINTES.tropique)}, clamp((pl.w - 294.0) / 6.0, 0.0, 1.0)), ${glsl(TEINTES.morte)}, 0.85 * (1.0 - feuille));
    bois = mix(bois, ${glsl(TEINTES.cone)}, cone) * (0.62 + 0.5 * fGrain);
    // Sous les arbres, de près, des feuilles mortes.
    bois = mix(vec3(0.115, 0.085, 0.045), bois, smoothstep(60.0, 700.0, length(vP) / echelle));
    sol = mix(sol, pre, 0.88 * pl.y);
    sol = mix(sol, bois, 0.94 * pl.z);
    sol = mix(sol, vec3(0.27, 0.255, 0.24), max(smoothstep(0.32, 0.75, pente), 0.75 * smoothstep(2400.0, 4600.0, a)));
    sol = mix(sol, vec3(0.70, 0.735, 0.77), smoothstep(${T_GLACE.toFixed(2)} + 3.0, ${T_GLACE.toFixed(2)} - 1.0, T + 6.0 * smoothstep(0.6, 1.3, pente) + 13.0 * (1.0 - smoothstep(60.0, 420.0, cl.r))));
    // Le sable que le ressac vient de quitter reste sombre.
    sol *= 1.0 - 0.3 * step(0.02, hauteurMer) * smoothstep(1.3, 0.7, sec / max(bord.x, 0.05));
    vec3 mers = mix(vec3(0.115, 0.32, 0.38), vec3(0.022, 0.085, 0.17), smoothstep(0.0, 1.0, sqrt(clamp(-min(h, fAlt - nappe) / 5200.0, 0.0, 1.0))));
    mers = mix(mers, vec3(0.60, 0.655, 0.70), smoothstep(${T_GLACE.toFixed(2)} + 1.5, ${T_GLACE.toFixed(2)} - 1.5, chaleur - gamma * max(0.0, nappe - mer) / 1000.0));
    // Quand on suit un poisson, l'eau est claire : on voit le fond, un peu moins à mesure qu'il descend.
    vec3 base = mix(mix(sol, vec3(0.30, 0.27, 0.19) * (0.8 + 0.4 * fGrain), 0.75 * eau * plonge), mers, eau * mix(1.0, 1.0 - exp(min(h, 0.0) * 0.14), plonge)) * (0.90 + 0.20 * fGrain);
    float blanc = 0.0;
    vec3 nEau = haut;
    if (eau > 0.5 && axiome < 0.99 && plonge < 0.5) {
      vec3 vers = normalize(-vP);
      if (hauteurMer > 0.02) {
        // La mer est pliée comme le sol : une facette, une teinte. On force un peu les pentes, trop douces pour se lire.
        nEau = normalize(haut + (n - haut) * 2.2);
        // L'écume : les crêtes les plus hautes, et tout ce qui se brise au bord. De loin, sa part seulement.
        float z = fOnde / (hauteurMer * 0.25);
        float net = smoothstep(0.35, 0.12, parPixel * length(vP) * 14.0 / max(hauteurMer * 20.0, 1.0));
        blanc = mix(ecume, smoothstep(crete, crete + 0.2, z - 1.3 * (fGrain - 0.22)) * (0.7 + 0.3 * fGrain), net);
        blanc = max(blanc, smoothstep(0.98, 0.6, brisee(-sec)) * smoothstep(0.1, 0.75, fOnde / max(lame(-sec), 0.03) - 0.7 * (fGrain - 0.5)) * net);
      }
      // L'eau rend le ciel, d'autant plus qu'on la regarde de biais.
      base = mix(base, horizon * 0.85, air * (1.0 - smoothstep(-1.0, 1.0, ${T_GLACE.toFixed(2)} - chaleur)) * 0.6 * pow(1.0 - max(dot(nEau, vers), 0.0), 4.0));
      base = mix(base, vec3(0.62, 0.67, 0.70), blanc);
    }
    float l = dot(mix(n, nEau, eau * (1.0 - axiome) * (1.0 - plonge)), soleil);
    float jour = smoothstep(-0.1, 0.12, dot(haut, soleil));
    vec3 vu = base * (0.07 * vec3(0.8, 0.95, 1.25) + 0.21 * jour * vec3(0.8, 0.95, 1.25) + 1.12 * max(l, 0.0) * smoothstep(-0.06, 0.1, dot(haut, soleil)) * force * teinte);
    vu += eclaire(base, vP, n);

    // --- Les traits : plis, courbes de niveau, rivage ---
    vec2 g = vUv2;
    vec2 fin = 1.0 - vMorph * step(0.25, abs(fract(floor(g + 0.5) * 0.5)));
float place = 1.0 - smoothstep(0.07, 0.17, max(pentePx(g.x), pentePx(g.y)));
    // Trop serrés, tous les plis d'un endroit s'effacent ensemble : il reste les courbes de niveau.
    float pli = place * max(trait(g.x, finesse, 1.0) * fin.x, max(trait(g.y, finesse, 1.0) * fin.y, trait(g.x - g.y, finesse, 1.0) * (1.0 - vMorph)));
    float niveau = courbes(alt - (h < 0.0 ? nappe : mer));
    float rive = 1.0 - smoothstep(finesse * 0.7, finesse * 0.7 + 0.8, abs(h) / max(pentePx(h), 1e-6));
    // D'un creux fermé à son voisin, l'eau change de niveau : ce n'est pas un rivage.
    if (fwidth(nappe) > 0.5) rive = 0.0;
    // Une jupe vue par la tranche étire tout à l'infini : pas de trait sur elle.
    if (jupe > 0.5) pli = niveau = rive = 0.0;
    vu = mix(vu, vu * 0.55, 0.45 * pli * (1.0 - eau) + mix(0.12, 0.3, smoothstep(0.02, 0.6, hauteurMer)) * pli * eau);
    vu = mix(vu, vu * 0.5, 0.5 * niveau * (1.0 - eau));
    vu = mix(vu, vu * 0.35, 0.7 * rive);
    vu = mix(vu, horizon, air * (1.0 - exp(-length(vP) / visibilite)));

    // --- Axiome : une surface sombre, et des traits. ---
    vec3 papier = vec3(0.0168, 0.0176, 0.0212);
    vec3 traits = papier * (1.0 + 1.6 * max(0.0, dot(n, normalize(haut + vec3(0.5, 0.2, 0.6)))) * (1.0 - 0.45 * eau));
    float fond = exp(-length(vP) / visibilite * air * 0.9);
    traits = mix(traits, vec3(0.62), fond * clamp(max(rive * 0.95, max(niveau * mix(0.42, 0.16, eau), pli * mix(0.17, 0.07, eau))), 0.0, 1.0));
    gl_FragColor = vec4(mix(vu, traits, axiome), 1.0);
    #include <colorspace_fragment>
  }`;

const vide = () => {
  const t = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
};

interface Piece { objet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; ne: number; vu: number; centre: V3; /** Le sol sur lequel il est taillé, et la mue qu'il suit. */ age: number; mue: number }

const cleDe = (n: Noeud) => `${n.f}/${n.l}/${n.i}/${n.j}`;

function jusquAuBout<T>(g: Generator<void, T>): T {
  for (;;) {
    const x = g.next();
    if (x.done) return x.value;
  }
}

export class Terrain {
  readonly objet = new THREE.Group();
  readonly relief = new Relief(lireImage);
  readonly matiere: THREE.ShaderMaterial;
  /** La même, pour le sol assez loin : ses pixels cachés ne coûtent rien. */
  private readonly deLoin: THREE.ShaderMaterial;
  private readonly racines = Array.from({ length: 6 }, (_, f) => noeud(f, 0, 0, 0));
  private readonly pieces = new Map<string, Piece>();
  private readonly index = new THREE.BufferAttribute(facettes(), 1);
  private readonly grille: THREE.BufferAttribute;
  /** Les chemins de l'eau, une fois chargés, et ce qui y coule. */
  eaux: Eaux | null = null;
  flots: Flots | null = null;
  /** Prévenu quand la carte des eaux arrive (ou manque). */
  quandEaux: (gris: Uint8Array | null, carnet: Carnet | null) => void = () => {};
  private eauxVenues = false;
  readonly vagues = new Vagues();
  readonly rubans: Rubans;
  private visibles: { n: Noeud; p: Piece }[] = [];
  /** Le sol le plus fin est-il dessiné ici ? Avant, un regard au ras du sol passerait dessous. */
  fin(l: Lieu): boolean {
    const { f, i, j } = carreauDe(direction(l.latitude, l.longitude));
    return this.visibles.some(({ n }) => n.l === NIVEAUX && n.f === f && n.i === i && n.j === j);
  }
  private image = 0;
  private ouvrier: Worker | null = null;
  /** Carreaux confiés à l'ouvrier, pas encore revenus. */
  private readonly partis = new Map<string, Noeud>();
  /** Le sol qui vient : l'ouvrier le taille, et tout ce qu'on voit change ensemble quand il est prêt. */
  private age = 0;
  private attend: { usure: Usure | null; fait: () => void; depuis: number; tailles: Map<string, { n: Noeud; t: Taille }>; peintre: Generator<void, THREE.DataTexture>; carte: THREE.DataTexture | null } | null = null;
  private derniereMue = -10;
  private dureeMue = 1;
  /** Numéro de la mue en cours. */
  private mues = 0;
  /** Temps de taille de la dernière image (ms) et carreaux qui manquent encore : pour mesurer. */
  mesure = { taille: 0, manque: 0, carreaux: 0 };

  constructor(private readonly finesse = FINESSE) {
    const g = new Float32Array(RANGS * RANGS * 3);
    for (let b = 0; b < RANGS; b++) for (let a = 0; a < RANGS; a++) {
      const [x, y] = [Math.min(RANGS - 3, Math.max(0, a - 1)), Math.min(RANGS - 3, Math.max(0, b - 1))];
      g.set([x, y, x === a - 1 && y === b - 1 ? 0 : 1], (b * RANGS + a) * 3);
    }
    this.grille = new THREE.BufferAttribute(g, 3);
    this.matiere = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: SOMMET,
      fragmentShader: FACETTE,
      uniforms: {
        centre: { value: new THREE.Vector3() }, portee: { value: 1 }, naissance: { value: 0 }, mue: { value: 1 }, ...uniformesHoule(), cote: { value: 1 }, parCarte: { value: 0 },
        echelle: { value: 1 }, relief: { value: 1 }, mer: { value: 0 }, axiome: { value: 0 }, plonge: { value: 0 }, gamma: { value: 6.5 }, temperatures: { value: new Float32Array(BANDES) },
        carte: { value: null }, climat: { value: null }, vivant: { value: null }, photo: { value: 0.6 }, bois: { value: 0.25 }, nappes: { value: vide() }, lacs: { value: new Float32Array(64).fill(1e5) }, soleil: { value: new THREE.Vector3(1, 0, 0) }, force: { value: 1 }, teinte: { value: new THREE.Color(1, 0.95, 0.86) },
        horizon: { value: new THREE.Color() }, air: { value: 0 }, visibilite: { value: 1 }, finesse: { value: 0.5 }, parPixel: { value: 1 }, ...FEU, ...TROU,
      },
    });
    this.deLoin = legere(SOMMET, FACETTE, this.matiere.uniforms);
    this.rubans = new Rubans(this.matiere.uniforms);
    this.objet.add(this.rubans.objet);
    this.objet.matrixAutoUpdate = false;
    this.embaucher();
    void this.chercherEaux();
    this.relief.charger().then(() => {
      if (!this.relief.pret) return;
      this.poserCarte(jusquAuBout(this.peindreCarte(null)));
    });
  }

  /** La carte des altitudes, pour les grandes facettes vues de loin. Repeinte par petits bouts : l'image ne s'arrête pas. */
  private *peindreCarte(usure: Usure | null): Generator<void, THREE.DataTexture> {
    const { l, h } = this.relief.globes[0];
    const etages: { data: Uint16Array; width: number; height: number }[] = [];
    let t = this.relief.globe(usure);
    yield;
    for (let k = 0, [a, b] = [l, h]; k < 3; k++) {
      const demi = new Uint16Array(a * b);
      for (let i = 0; i < demi.length; i++) {
        demi[i] = THREE.DataUtils.toHalfFloat(t[i]);
        if (i % 40000 === 39999) yield;
      }
      etages.push({ data: demi, width: a, height: b });
      const petit = new Float32Array((a * b) / 4);
      for (let j = 0; j < b / 2; j++) {
        if (j % 40 === 39) yield;
        for (let i = 0; i < a / 2; i++) {
          const q = 2 * j * a + 2 * i;
          petit[(j * a) / 2 + i] = (t[q] + t[q + 1] + t[q + a] + t[q + a + 1]) / 4;
        }
      }
      [t, a, b] = [petit, a / 2, b / 2];
    }
    const carte = new THREE.DataTexture(etages[0].data, l, h, THREE.RedFormat, THREE.HalfFloatType);
    carte.mipmaps = etages;
    carte.magFilter = THREE.LinearFilter;
    carte.minFilter = THREE.LinearMipmapLinearFilter;
    carte.wrapS = THREE.RepeatWrapping;
    carte.needsUpdate = true;
    return carte;
  }
  private poserCarte(carte: THREE.DataTexture): void {
    (this.matiere.uniforms.carte.value as THREE.Texture | null)?.dispose();
    this.matiere.uniforms.carte.value = carte;
  }

  /** Le sol a changé : `fait` est appelé quand il commence à se transformer sous les yeux. */
  user(usure: Usure | null, fait: () => void = () => {}): void {
    this.age++;
    this.attend = { usure, fait, depuis: this.temps, tailles: new Map(), peintre: this.peindreCarte(usure), carte: null };
    this.partis.clear();
    this.ouvrier?.postMessage({ usure } satisfies Demande);
    // Sans ouvrier, la page taille elle-même : elle a besoin du nouveau sol tout de suite.
    if (!this.ouvrier) this.changer();
  }
  /** Un nouveau sol se prépare. */
  get prepare(): boolean {
    return this.attend !== null;
  }
  private changer(): void {
    const a = this.attend!;
    this.attend = null;
    // Une mue dure le temps qu'il a fallu pour la préparer : l'une suit l'autre, et le mouvement ne s'arrête pas.
    this.dureeMue = Math.min(2.5, Math.max(0.6, this.temps - this.derniereMue));
    this.derniereMue = this.temps;
    this.mues++;
    this.relief.user(a.usure, true);
    this.poserCarte(a.carte ?? jusquAuBout(a.peintre));
    for (const { n, t } of a.tailles.values()) this.poser(n, t, this.age);
    a.fait();
  }

  /** Un ouvrier taille les carreaux à part ; s'il est interdit ici, la page les taille elle-même, un peu à chaque image. */
  private embaucher(): void {
    try {
      const o = new Worker(new URL('./ouvrier.ts', import.meta.url), { type: 'module' });
      o.onmessage = ({ data }: MessageEvent<{ cle: string; age: number; taille: Taille }>) => {
        const n = this.partis.get(data.cle);
        if (!n || data.age !== this.age) return;
        this.partis.delete(data.cle);
        if (this.attend && this.pieces.has(data.cle)) this.attend.tailles.set(data.cle, { n, t: data.taille });
        else this.poser(n, data.taille, data.age);
      };
      o.onerror = () => {
        this.ouvrier = null;
        this.partis.clear();
      };
      this.ouvrier = o;
      this.relief.arrivee = (nom, donnees) => this.ouvrier?.postMessage({ nom, donnees } satisfies Demande);
    } catch { /* pas d'ouvrier : on s'en passe */ }
  }

  private async chercherEaux(): Promise<void> {
    try {
      const [gris, carnet] = await Promise.all([lireGris('eaux'), fetch(`${import.meta.env.BASE_URL}relief/eaux.json`).then((r) => r.json() as Promise<Carnet>)]);
      if (!gris) throw new Error('pas de carte des eaux');
      this.eaux = new Eaux(gris, carnet);
      this.relief.creuser = (d, h, lit) => this.eaux!.creuser(d, h, lit);
      this.ouvrier?.postMessage({ gris, carnet } satisfies Demande);
      this.matiere.uniforms.nappes.value = this.peindreLacs(carnet);
      this.quandEaux(gris, carnet);
    } catch {
      this.quandEaux(null, null);
    }
    this.eauxVenues = true;
  }

  /** Quel lac peut couvrir chaque endroit : son numéro, dans une petite carte. */
  private peindreLacs(c: Carnet): THREE.DataTexture {
    const [l, h] = [3600, 1800];
    const t = new Uint8Array(l * h);
    c.lacs.forEach(({ cases }, id) => {
      for (let k = 0; k < cases.length; k += 3) t.fill(id + 1, (cases[k] >> 1) * l + (cases[k + 1] >> 1), (cases[k] >> 1) * l + ((cases[k + 1] + cases[k + 2] - 1) >> 1) + 1);
    });
    const x = new THREE.DataTexture(t, l, h, THREE.RedFormat, THREE.UnsignedByteType);
    x.wrapS = THREE.RepeatWrapping;
    x.needsUpdate = true;
    return x;
  }

  /** Le climat vient d'être recalculé : le sol, les lacs et les rivières le montrent. */
  pleuvoir(p: Pluies): void {
    const u = this.matiere.uniforms;
    this.peindre(u.climat, p.annee, p.soif, p.marins.air);
    this.peindre(u.vivant, p.soleil, p.ete, p.boit);
  }
  private peindre(u: THREE.IUniform, rouge: Float32Array, verte: Float32Array, bleu: Float32Array): void {
    const t = new Float32Array(LP * HP * 4);
    for (let j = 0; j < HP; j++) for (let i = 0; i < LP; i++) {
      const [a, b] = [(j * LP + i) * 4, (HP - 1 - j) * LP + i];
      [t[a], t[a + 1], t[a + 2]] = [rouge[b], verte[b], bleu[b]];
    }
    const demi = Uint16Array.from(t, (x) => THREE.DataUtils.toHalfFloat(Math.min(60000, x)));
    const x = new THREE.DataTexture(demi, LP, HP, THREE.RGBAFormat, THREE.HalfFloatType);
    x.magFilter = x.minFilter = THREE.LinearFilter;
    x.wrapS = THREE.RepeatWrapping;
    x.needsUpdate = true;
    (u.value as THREE.Texture | null)?.dispose();
    u.value = x;
  }

  get pret(): boolean {
    return this.racines.every((n) => this.pieces.has(cleDe(n)));
  }

  private poser(n: Noeud, t: Taille, age = this.age): void {
    [n.haut, n.bas] = [t.haut, t.bas];
    const cle = cleDe(n);
    const vieux = this.pieces.get(cle);
    const temps = this.temps;
    // D'où part la mue de chaque sommet : sa hauteur affichée à l'instant.
    const avant = new Float32Array(RANGS * RANGS * 2);
    const de = vieux?.objet.geometry.attributes;
    const k = vieux ? this.mueDe(vieux) : 1;
    for (let i = 0; i < RANGS * RANGS; i++) {
      avant[2 * i] = de ? de.avant.array[2 * i] * (1 - k) + de.ici.array[4 * i + 3] * k : t.ici[4 * i + 3];
      avant[2 * i + 1] = de ? de.avant.array[2 * i + 1] * (1 - k) + de.dessus.array[4 * i + 3] * k : t.dessus[4 * i + 3];
    }
    if (vieux) {
      this.objet.remove(vieux.objet);
      vieux.objet.geometry.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(this.index);
    geo.setAttribute('grille', this.grille);
    geo.setAttribute('position', new THREE.BufferAttribute(t.ici, 4));
    geo.setAttribute('ici', geo.attributes.position);
    geo.setAttribute('dessus', new THREE.BufferAttribute(t.dessus, 4));
    geo.setAttribute('avant', new THREE.BufferAttribute(avant, 2));
    geo.boundingSphere = new THREE.Sphere();
    const objet = new THREE.Mesh(geo, this.matiere);
    objet.matrixAutoUpdate = false;
    objet.onBeforeRender = () => {
      const u = this.matiere.uniforms;
      u.centre.value.set(...t.centre);
      u.portee.value = n.l ? this.finesse * cote(n.l - 1) : 1e12;
      u.naissance.value = n.l ? 1 - Math.min(1, (this.temps - p.ne) / 0.5) : 0;
      u.mue.value = this.mueDe(p);
      u.cote.value = cote(n.l);
      (u.ancre.value as THREE.Vector2).set(...this.vagues.ici(t.centre));
      u.parCarte.value = Math.min(1, Math.max(0, (Math.log2(maille(n.l) / 12000))));
      objet.material.uniformsNeedUpdate = true;
    };
    const p: Piece = { objet, ne: vieux?.ne ?? temps, vu: this.image, centre: t.centre, age, mue: this.mues };
    this.pieces.set(cle, p);
    objet.visible = false;
    this.objet.add(objet);
  }

  private mueDe(p: Piece): number {
    return p.mue === this.mues ? this.relief.mue : 1;
  }

  private temps = 0;
  /**
   * `oeil` et `cible` dans le repère du globe (m, le rayon étant ramené à R0) ; `axes` : ce repère dans l'image.
   */
  maj(dt: number, oeil: V3, cible: V3, axes: [V3, V3, V3], echelle: number, devant: (c: V3, r: number) => boolean = () => true, budget = 5, moment: Moment | null = null): void {
    if (!this.relief.pret) return;
    this.image++;
    this.temps += dt;
    this.relief.muer(dt / this.dureeMue);
    const { relief, mer, axiome, plonge } = this.matiere.uniforms;
    const ou = boule(relief.value, mer.value, Math.max(axiome.value, plonge.value));
    this.rubans.voile = plonge.value > 0.5;
    const aFaire: Noeud[] = [];
    // Un carreau consulté sert encore, même si ce sont ses fils qu'on voit.
    const pret = (n: Noeud) => {
      const p = this.pieces.get(cleDe(n));
      if (p) p.vu = this.image;
      return !!p;
    };
    const liste = choisir(this.racines, oeil, ou, pret, aFaire, this.finesse);
    for (const { p } of this.visibles) p.objet.visible = false;
    // Ce qui est taillé sur l'ancien sol est à refaire ; tout change ensemble, quand tout est prêt.
    const perimes = liste.filter((n) => this.pieces.get(cleDe(n))!.age !== this.age && !this.attend?.tailles.has(cleDe(n)));
    this.visibles = liste.map((n) => ({ n, p: this.pieces.get(cleDe(n))! }));
    const [X, Y, Z] = axes;
    const placer = (o: THREE.Object3D, c: V3) => {
      // La soustraction se fait en double précision : au sol, un centimètre reste un centimètre.
      const [x, y, z] = [c[0] - cible[0], c[1] - cible[1], c[2] - cible[2]];
      o.matrix.set(
        X[0] * echelle, Y[0] * echelle, Z[0] * echelle, (x * X[0] + y * Y[0] + z * Z[0]) * echelle,
        X[1] * echelle, Y[1] * echelle, Z[1] * echelle, (x * X[1] + y * Y[1] + z * Z[1]) * echelle,
        X[2] * echelle, Y[2] * echelle, Z[2] * echelle, (x * X[2] + y * Y[2] + z * Z[2]) * echelle,
        0, 0, 0, 1,
      );
      o.matrixWorldNeedsUpdate = true;
    };
    const lacs = this.matiere.uniforms.lacs.value as Float32Array;
    if (this.eaux && this.flots) {
      // Une mer plus haute que le seuil d'un creux y entre.
      this.eaux.lacs.forEach((l, i) => { lacs[i] = mer.value > l.trop ? 1e5 : this.flots!.lacs[i]; });
      this.rubans.maj(dt, this.eaux, this.flots, cible, Math.hypot(oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2]), placer, mer.value, (d, terme) => this.relief.altitude(d, 6000, terme ? this.relief.usure : undefined), moment);
    }
    for (const { n, p } of this.visibles) {
      const { c, r } = ou(n);
      const boite = p.objet.geometry.boundingSphere!;
      boite.center.set(c[0] - n.c[0], c[1] - n.c[1], c[2] - n.c[2]);
      boite.radius = r * 1.04;
      p.vu = this.image;
      p.objet.visible = true;
      p.objet.material = Math.hypot(c[0] - oeil[0], c[1] - oeil[1], c[2] - oeil[2]) - r > 20 * maille(n.l) && !(n.l === NIVEAUX && TROU.trouO.value.w > 0) ? this.deLoin : this.matiere;
      placer(p.objet, p.centre);
    }
    // On taille d'abord ce qu'on regarde, du plus grossier au plus fin, sans jamais retenir l'image longtemps.
    // Le sol qui vient n'attend que la fin de la mue en cours, et jamais un carreau qui tarde trop.
    for (const t0 = performance.now(), a = this.attend; a && !a.carte && performance.now() - t0 < Math.min(5, Math.max(2, dt * 100)); ) {
      const x = a.peintre.next();
      if (x.done) a.carte = x.value;
    }
    if (this.attend?.carte && this.relief.mue >= 1 && (!perimes.length || this.temps - this.attend.depuis > 5)) this.changer();
    aFaire.push(...perimes);
    const rang = new Map(aFaire.map((n) => {
      const { c, r } = ou(n);
      return [n, (devant(c, r) ? 0 : 1e12) + n.l * 1e9 + Math.hypot(c[0] - oeil[0], c[1] - oeil[1], c[2] - oeil[2])];
    }));
    aFaire.sort((a, b) => rang.get(a)! - rang.get(b)!);
    const t0 = performance.now();
    let fait = 0;
    for (const n of aFaire) {
      if (veutFin(n.l) && !this.eauxVenues) continue;
      if (veutFin(n.l) && !this.relief.demander(n.latitude, n.longitude, n.r / R0)) continue;
      const cle = cleDe(n);
      if (this.ouvrier) {
        // Peu d'avance : si le regard change, ce qui n'est plus utile n'a pas été demandé.
        if (this.partis.size >= 24) break;
        if (this.partis.has(cle)) continue;
        this.partis.set(cle, n);
        this.ouvrier.postMessage({ cle, age: this.age, f: n.f, l: n.l, i: n.i, j: n.j } satisfies Demande);
        continue;
      }
      if (fait && performance.now() - t0 > budget) break;
      this.poser(n, tailler({ altitude: (d, m) => this.relief.altitude(d, m, this.relief.usure) }, n.f, n.l, n.i, n.j));
      fait++;
    }
    this.mesure = { taille: performance.now() - t0, manque: aFaire.length - fait, carreaux: this.visibles.length };
    if (this.pieces.size > 1800) this.oublier();
  }

  private oublier(): void {
    const vieux = [...this.pieces].filter(([k, p]) => p.vu < this.image - 120 && k.split('/')[1] !== '0').sort((a, b) => a[1].vu - b[1].vu).slice(0, 250);
    for (const [k, p] of vieux) {
      this.objet.remove(p.objet);
      p.objet.geometry.dispose();
      this.pieces.delete(k);
    }
  }
}
