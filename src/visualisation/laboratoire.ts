import * as THREE from 'three';
import type { Entree, Monde, SourceRegles } from '../marcheur/controleur';
import { Marcheur } from '../marcheur/marcheur';
import { avancerBille, Bille, RAYON_BILLE } from '../lois/billes';
import { equationDe, hauteurOnde, MODELES, Recueil, sourcesOnde, type Loi, type Variante } from '../lois/lois';
import { TraitsVivants } from './vues';
import { FlechesCorps, forcesBille, mouvementBille, TENUE_REPOS, type ForceAffichee } from './flechesCorps';
import { forces as forcesMarcheur, MASSE } from './forces';

/**
 * Le Laboratoire des lois, dans l'espace (étape 5) :
 *  - les bulles : une loi posée sur une zone, dessinée en dôme de verre (traits atténués), son équation au-dessus ;
 *  - les billes, qu'on lance pour voir les lois agir, avec leur traînée ;
 *  - l'univers parallèle : un double du Marcheur et de chaque bille, en traits atténués,
 *    qui vit la même chose avec une seule loi changée.
 * Tous les traits sont ceux des arêtes des formes (pointillés et fondus permis, jamais de couleur).
 */

const MAX_BILLES = 24;
const COTES_BILLE = 14;
const COTES_DOME = 56;

export interface EtiquetteLabo {
  cle: string;
  texte: string;
  point: THREE.Vector3;
  /** Fondu (les forces qui s'estompent) ; 1 s'il manque. */
  alpha?: number;
  gauche?: boolean;
  rang?: number;
}

/** On écrit le nom des forces sur les dernières billes lancées seulement (les autres gardent leurs flèches). */
const BILLES_ETIQUETEES = 3;

interface Bulle {
  centre: THREE.Vector3;
  rayon: number;
}

export interface EtatLabo {
  billes: number[][];
  paralleles: number[][];
  fantome: unknown;
  temps: number;
}

export class Laboratoire {
  readonly objet = new THREE.Group();
  readonly billes: Bille[] = [];
  /** Les doubles des billes dans l'univers parallèle (même ordre). */
  readonly paralleles: Bille[] = [];
  private readonly traits = new TraitsVivants(5200);
  private readonly fondus = new TraitsVivants(2600);
  fantome: Marcheur | null = null;
  variante: Variante | null = null;
  /** Nom de l'univers parallèle (« Lune »…). */
  nomVariante = '';
  temps = 0;
  etiquettes: EtiquetteLabo[] = [];
  /** Les forces de chaque corps, pendant qu'elles agissent (règle d'AXIOME) ; celles des doubles sont plus pâles. */
  readonly forces = new FlechesCorps(1);
  readonly forcesDoubles = new FlechesCorps(0.42);
  private centres = new Map<string, THREE.Vector3>();
  /** Depuis combien de temps chaque corps est au repos (s) : passé TENUE_REPOS, ses flèches s'estompent. */
  private readonly repos = new Map<string, number>();

  constructor(
    private readonly monde: Monde,
    readonly recueil: Recueil,
    private readonly marcheur: Marcheur,
    private readonly formes: { centreDe(id: string): THREE.Vector3 | null; hautDe(id: string): THREE.Vector3 | null; formes: { id: string; nom: string }[] },
  ) {
    this.objet.name = 'laboratoire';
    this.fondus.alpha = 0.42;
    this.objet.add(this.traits.objet, this.fondus.objet, this.forces.objet, this.forcesDoubles.objet);
    this.recueil.centreDeForme = (id) => this.centres.get(id)?.clone() ?? null;
    this.marcheur.corps.regles = this.regles();
  }

  /** Les lois du lieu, pour un corps de cet univers ou de l'univers parallèle. */
  regles(variante?: Variante): SourceRegles {
    return (p, v) => this.recueil.milieu(p, v, this.temps, variante);
  }

  /** Ouvre (ou ferme, avec null) un univers parallèle où la pesanteur de l'univers vaut g. */
  ouvrirParallele(variante: Variante | null, nom = '', scene?: THREE.Object3D): void {
    this.variante = variante;
    this.nomVariante = nom;
    if (!variante) {
      if (this.fantome) this.fantome.objet.removeFromParent();
      this.fantome = null;
      this.paralleles.length = 0;
      return;
    }
    if (!this.fantome) {
      this.fantome = new Marcheur(this.monde, this.marcheur.corps.position.clone(), true);
      (scene ?? this.objet).add(this.fantome.objet);
    }
    // Le double repart de là où est le Marcheur, au même instant : on compare à partir d'ici.
    this.fantome.corps.restaurer(this.marcheur.corps.instantane());
    this.fantome.corps.regles = this.regles(variante);
    this.paralleles.length = 0;
    for (const b of this.billes) {
      const d = new Bille(b.position, b.vitesse);
      d.restaurer(b.instantane());
      this.paralleles.push(d);
    }
  }

  /** Lance une bille (et son double si un univers parallèle est ouvert). */
  lancer(depart: THREE.Vector3, vitesse: THREE.Vector3): void {
    if (this.billes.length >= MAX_BILLES) {
      this.billes.shift();
      if (this.variante) this.paralleles.shift();
    }
    this.billes.push(new Bille(depart, vitesse));
    if (this.variante) this.paralleles.push(new Bille(depart, vitesse));
  }

  effacerBilles(): void {
    this.billes.length = 0;
    this.paralleles.length = 0;
  }

  /** Avance le temps du laboratoire (d : temps de la simulation, 0 en pause). */
  avancer(d: number, entree: Entree, camera: THREE.Camera, jeu: boolean): void {
    // Les centres des formes ne bougent pas pendant un pas : on les lit une fois par image.
    this.centres.clear();
    for (const l of this.recueil.lois) {
      if (l.portee.type === 'forme' && !this.centres.has(l.portee.forme)) {
        const c = this.formes.centreDe(l.portee.forme);
        if (c) this.centres.set(l.portee.forme, c);
      }
    }
    if (d > 0) {
      this.temps += d;
      const ici = this.regles();
      for (const b of this.billes) avancerBille(b, d, this.monde, ici);
      if (this.variante) {
        const la = this.regles(this.variante);
        for (const b of this.paralleles) avancerBille(b, d, this.monde, la);
      }
      for (let i = this.billes.length - 1; i >= 0; i--) {
        if (this.billes[i].morte && (!this.paralleles[i] || this.paralleles[i].morte)) {
          this.billes.splice(i, 1);
          this.paralleles.splice(i, 1);
        }
      }
    }
    if (this.fantome) {
      this.fantome.objet.visible = jeu;
      this.fantome.avancer(d, d > 0 ? entree : { ...entree, x: 0, z: 0, sauter: false }, camera);
    }
  }

  instantane(): EtatLabo {
    return {
      billes: this.billes.map((b) => b.instantane()),
      paralleles: this.paralleles.map((b) => b.instantane()),
      fantome: this.fantome?.corps.instantane() ?? null,
      temps: this.temps,
    };
  }

  /** Retour en arrière : les billes reviennent où elles étaient (leur traînée aussi). */
  restaurer(e: EtatLabo): void {
    const remettre = (liste: Bille[], etats: number[][]) => {
      liste.length = Math.min(liste.length, etats.length);
      etats.forEach((s, i) => {
        let b = liste[i];
        if (!b) {
          b = new Bille(new THREE.Vector3(), new THREE.Vector3());
          liste[i] = b;
        }
        b.restaurer(s);
        while (b.chemin.length && b.chemin[b.chemin.length - 1].distanceToSquared(b.position) > 0.01) b.chemin.pop();
      });
    };
    remettre(this.billes, e.billes);
    if (this.variante) remettre(this.paralleles, e.paralleles);
    if (this.fantome && e.fantome) this.fantome.corps.restaurer(e.fantome as Parameters<typeof this.fantome.corps.restaurer>[0]);
    this.temps = e.temps;
  }

  /** Les bulles, les billes, leurs traînées ; les étiquettes à poser par l'interface. */
  dessiner(camera: THREE.Camera, voirTraces: boolean, dt = 1 / 60, voirForces = true): void {
    const t = this.traits;
    const f = this.fondus;
    t.vider();
    f.vider();
    this.etiquettes = [];
    const droite = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const haut = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

    for (const l of this.recueil.lois) {
      if (!l.active) continue;
      // Étape 8 : ce qu'on ne voit pas d'habitude se trace (lignes de champ, surface de l'onde), toujours du même trait.
      if (l.sorte === 'onde') onde(t, l, this.temps);
      else if (l.sorte === 'magnetique' && l.portee.type === 'zone') lignesB(f, l);
      else if (l.sorte === 'electrique') {
        const c = l.portee.type === 'zone' ? new THREE.Vector3(...l.portee.centre) : l.portee.type === 'forme' ? this.formes.centreDe(l.portee.forme) : null;
        if (c) lignesE(f, c, l.portee.type === 'zone' ? l.portee.rayon : 4, l.valeurs.kq);
      }
      if (l.portee.type === 'zone') {
        const b: Bulle = { centre: new THREE.Vector3(...l.portee.centre), rayon: l.portee.rayon };
        dome(f, b);
        // L'étiquette se pose sur le bord du dôme, en haut à droite vu de la caméra : on la lit sans qu'elle cache le centre.
        const cote = droite.clone().setY(0).normalize();
        this.etiquettes.push({ cle: l.id, texte: titreLoi(l), point: b.centre.clone().addScaledVector(cote, b.rayon * 0.78).add(new THREE.Vector3(0, b.rayon * 0.62, 0)) });
      } else if (l.portee.type === 'forme') {
        const h = this.formes.hautDe(l.portee.forme);
        if (h) this.etiquettes.push({ cle: l.id, texte: titreLoi(l), point: h.add(new THREE.Vector3(0, 0.35, 0)) });
      }
    }

    const dessinerBille = (cible: TraitsVivants, b: Bille) => {
      const c = b.position;
      const point = (i: number) => {
        const a = (i / COTES_BILLE) * Math.PI * 2;
        return c.clone().addScaledVector(droite, Math.cos(a) * RAYON_BILLE).addScaledVector(haut, Math.sin(a) * RAYON_BILLE);
      };
      for (let i = 0; i < COTES_BILLE; i++) cible.segment(point(i), point(i + 1));
      if (voirTraces) for (let i = 1; i < b.chemin.length; i++) cible.segment(b.chemin[i - 1], b.chemin[i]);
    };
    for (const b of this.billes) dessinerBille(t, b);
    for (const b of this.paralleles) dessinerBille(f, b);
    t.envoyer();
    f.envoyer();

    if (this.fantome?.objet.visible) {
      const tete = this.fantome.corps.position.clone().add(new THREE.Vector3(0, 2.05, 0));
      this.etiquettes.push({ cle: 'fantome', texte: `Univers parallèle · ${this.nomVariante}`, point: tete });
    }
    this.dessinerForces(camera, dt, voirForces);
  }

  /**
   * Les forces de chaque corps pendant qu'il se passe quelque chose (il bouge, il rebondit, une force change),
   * avec sa vitesse v et son accélération a ; au repos, comme le Marcheur immobile, elles s'estompent après un moment.
   */
  private dessinerForces(camera: THREE.Camera, dt: number, voir: boolean): void {
    const vus = new Set<string>();
    const tenue = (id: string, bouge: boolean, liste: ForceAffichee[]): ForceAffichee[] => {
      vus.add(id);
      const r = bouge ? 0 : (this.repos.get(id) ?? 0) + dt;
      this.repos.set(id, r);
      return r > TENUE_REPOS ? [] : liste;
    };
    const vecteurs = (b: Bille, variante?: Variante) => {
      const f = forcesBille(b, this.recueil, this.temps, variante);
      return [...f, ...mouvementBille(b, f)];
    };
    const bouge = (b: Bille) => b.vitesse.length() > 0.08 || b.depuisChoc < 0.3;
    const n = this.billes.length;
    this.billes.forEach((b, i) => {
      if (b.morte) return;
      const id = `b${b.id}`;
      this.forces.corps(id, b.position, RAYON_BILLE, tenue(id, bouge(b), vecteurs(b)), {
        sol: b.contact ? b.position.y - RAYON_BILLE : undefined,
        etiqueter: i >= n - BILLES_ETIQUETEES,
      });
    });
    if (this.variante) {
      for (const b of this.paralleles) {
        if (b.morte) continue;
        const id = `p${b.id}`;
        this.forcesDoubles.corps(id, b.position, RAYON_BILLE, tenue(id, bouge(b), vecteurs(b, this.variante)), {
          sol: b.contact ? b.position.y - RAYON_BILLE : undefined,
        });
      }
    }
    if (this.fantome?.objet.visible) {
      const c = this.fantome.corps;
      const liste: ForceAffichee[] = forcesMarcheur(c).map((f) => ({ cle: f.cle, nom: `${f.cle} (${this.nomVariante})`, a: f.vecteur.clone().divideScalar(MASSE) }));
      if (c.poussee.lengthSq() > 1e-6) liste.push({ cle: 'F', nom: `F (${this.nomVariante})`, a: c.poussee.clone() });
      this.forcesDoubles.corps('fantome', c.position.clone().add(new THREE.Vector3(0, 0.72, 0)), 0.3, tenue('fantome', c.vitesse.length() > 0.15 || !c.auSol, liste), {
        sol: c.auSol ? c.position.y : undefined,
        etiqueter: true,
      });
    }
    for (const id of this.repos.keys()) if (!vus.has(id)) this.repos.delete(id);
    this.forces.dessiner(dt, camera, voir);
    this.forcesDoubles.dessiner(dt, camera, voir);
    this.etiquettes.push(...this.forces.etiquettes, ...this.forcesDoubles.etiquettes);
  }
}

/** Ce qu'on écrit au-dessus d'une bulle ou d'une forme : le nom célèbre s'il y en a un, puis l'équation. */
export function titreLoi(l: Loi): string {
  const repere = MODELES[l.sorte].reperes?.find((r) => Object.entries(r.valeurs).every(([k, v]) => Math.abs(l.valeurs[k] - v) < 1e-6));
  return repere ? `${repere.nom} · ${equationDe(l)}` : equationDe(l);
}

/** La surface de l'onde : un quadrillage dont chaque point monte et descend (h = Σ A sin(k r − ω t)). */
function onde(t: TraitsVivants, l: Loi, temps: number): void {
  if (l.portee.type !== 'zone') return;
  const [cx, cy, cz] = l.portee.centre;
  const r = l.portee.rayon;
  const n = 22;
  const m = 36;
  const point = (x: number, z: number) => new THREE.Vector3(x, cy + hauteurOnde(l, x, z, temps), z);
  for (let i = 1; i < n; i++) {
    const u = -r + (2 * r * i) / n;
    const demi = Math.sqrt(Math.max(0, r * r - u * u));
    for (let j = 0; j < m; j++) {
      const a = -demi + (2 * demi * j) / m;
      const b = -demi + (2 * demi * (j + 1)) / m;
      t.segment(point(cx + u, cz + a), point(cx + u, cz + b));
      t.segment(point(cx + a, cz + u), point(cx + b, cz + u));
    }
  }
  // Les sources : un petit cercle sur chacune.
  for (const [sx, sz] of sourcesOnde(l)) {
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2;
      const a1 = ((k + 1) / 12) * Math.PI * 2;
      t.segment(point(sx + Math.cos(a0) * 0.12, sz + Math.sin(a0) * 0.12), point(sx + Math.cos(a1) * 0.12, sz + Math.sin(a1) * 0.12));
    }
  }
}

/** Lignes d'un champ magnétique vertical : des verticales fléchées (vers le haut si B > 0). */
function lignesB(t: TraitsVivants, l: Loi): void {
  if (l.portee.type !== 'zone') return;
  const c = new THREE.Vector3(...l.portee.centre);
  const r = l.portee.rayon;
  const sens = Math.sign(l.valeurs.B) || 1;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const x = c.x + i * r * 0.45;
      const z = c.z + j * r * 0.45;
      const demi = Math.sqrt(Math.max(0, r * r - (x - c.x) ** 2 - (z - c.z) ** 2)) * 0.9;
      const bas = new THREE.Vector3(x, c.y - demi, z);
      const haut = new THREE.Vector3(x, c.y + demi, z);
      t.segment(bas, haut);
      const pointe = (sens > 0 ? haut : bas).clone().addScaledVector(new THREE.Vector3(0, 1, 0), -sens * demi * 0.4);
      const e = 0.12;
      t.segment(pointe, pointe.clone().add(new THREE.Vector3(e, -sens * e * 1.4, 0)));
      t.segment(pointe, pointe.clone().add(new THREE.Vector3(-e, -sens * e * 1.4, 0)));
    }
  }
}

/** Lignes du champ d'une charge : des rayons fléchés, vers l'extérieur si elle repousse. */
function lignesE(t: TraitsVivants, c: THREE.Vector3, r: number, kq: number): void {
  const sens = Math.sign(kq) || 1;
  const dirs: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dirs.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    if (i % 2 === 0) dirs.push(new THREE.Vector3(Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6));
  }
  dirs.push(new THREE.Vector3(0, 1, 0));
  for (const d of dirs) {
    const a = c.clone().addScaledVector(d, 0.35);
    const b = c.clone().addScaledVector(d, r * 0.85);
    t.segment(a, b);
    const m = c.clone().addScaledVector(d, r * 0.55);
    const recul = d.clone().multiplyScalar(-sens * 0.16);
    const cote = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(0.1);
    t.segment(m, m.clone().add(recul).add(cote));
    t.segment(m, m.clone().add(recul).sub(cote));
  }
}

/** Un dôme de verre (traits atténués) : le cercle au sol, deux arcs qui se croisent au sommet, un parallèle à mi-hauteur. */
function dome(t: TraitsVivants, b: Bulle): void {
  const { centre: c, rayon: r } = b;
  const arc = (f: (u: number) => THREE.Vector3, n: number) => {
    for (let i = 0; i < n; i++) t.segment(f(i / n), f((i + 1) / n));
  };
  arc((u) => c.clone().add(new THREE.Vector3(Math.cos(u * Math.PI * 2) * r, 0, Math.sin(u * Math.PI * 2) * r)), COTES_DOME);
  const h = Math.sin(Math.PI / 4);
  arc((u) => c.clone().add(new THREE.Vector3(Math.cos(u * Math.PI * 2) * r * h, r * h, Math.sin(u * Math.PI * 2) * r * h)), Math.round(COTES_DOME * 0.7));
  arc((u) => c.clone().add(new THREE.Vector3(Math.cos(u * Math.PI) * r, Math.sin(u * Math.PI) * r, 0)), Math.round(COTES_DOME / 2));
  arc((u) => c.clone().add(new THREE.Vector3(0, Math.sin(u * Math.PI) * r, Math.cos(u * Math.PI) * r)), Math.round(COTES_DOME / 2));
}
