import * as THREE from 'three';
import type { Entree, Monde, SourceRegles } from '../marcheur/controleur';
import { Marcheur } from '../marcheur/marcheur';
import { avancerBille, Bille, RAYON_BILLE } from '../lois/billes';
import { equationDe, MODELES, Recueil, type Loi, type Variante } from '../lois/lois';
import { TraitsVivants } from './vues';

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
}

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
  private centres = new Map<string, THREE.Vector3>();

  constructor(
    private readonly monde: Monde,
    readonly recueil: Recueil,
    private readonly marcheur: Marcheur,
    private readonly formes: { centreDe(id: string): THREE.Vector3 | null; hautDe(id: string): THREE.Vector3 | null; formes: { id: string; nom: string }[] },
  ) {
    this.objet.name = 'laboratoire';
    this.fondus.alpha = 0.42;
    this.objet.add(this.traits.objet, this.fondus.objet);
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
  dessiner(camera: THREE.Camera, voirTraces: boolean): void {
    const t = this.traits;
    const f = this.fondus;
    t.vider();
    f.vider();
    this.etiquettes = [];
    const droite = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const haut = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

    for (const l of this.recueil.lois) {
      if (!l.active) continue;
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
  }
}

/** Ce qu'on écrit au-dessus d'une bulle ou d'une forme : le nom célèbre s'il y en a un, puis l'équation. */
export function titreLoi(l: Loi): string {
  const repere = MODELES[l.sorte].reperes?.find((r) => Object.entries(r.valeurs).every(([k, v]) => Math.abs(l.valeurs[k] - v) < 1e-6));
  return repere ? `${repere.nom} · ${equationDe(l)}` : equationDe(l);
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
