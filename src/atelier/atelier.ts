import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  DEFINITIONS, appliquerEchelle, creerForme, dupliquerForme, normaliserForme, normaliserScene,
  type Forme, type Scene, type TypeForme,
} from '../monde/formes';
import { Historique } from '../monde/historique';
import { construire } from '../rendu/geometries';
import { Poignees } from '../rendu/poignees';
import type { Sol } from '../rendu/sol';
import { liberer, objetVectoriel } from '../rendu/vectoriel';

/**
 * L'Atelier : la scène de l'utilisateur, sa sélection, les poignées de déplacement,
 * de rotation et d'étirement, l'historique et la sauvegarde automatique.
 * La scène (JSON) est la vérité ; les objets 3D en sont le reflet.
 */

export type Mode = 'translate' | 'rotate' | 'scale';

interface Reflet {
  groupe: THREE.Group;
  signature: string;
  message?: string;
}

const CLE_SCENE = 'axiome.scene.v1';
const RAD = Math.PI / 180;

export class Atelier {
  readonly historique: Historique<Scene>;
  readonly racine = new THREE.Group();
  private readonly reflets = new Map<string, Reflet>();
  private readonly poignees: Poignees;
  private readonly ecouteurs = new Set<() => void>();
  private selection: string | null = null;
  private modeCourant: Mode = 'translate';
  private sauvegarde = 0;

  constructor(
    scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly orbite: OrbitControls,
    private readonly sol: Sol,
    private readonly stockage: Pick<Storage, 'getItem' | 'setItem'> | null,
    initiale: Scene,
  ) {
    this.historique = new Historique(initiale);
    this.racine.name = 'atelier';
    scene.add(this.racine);

    // Poignées tracées comme les arêtes (déplacer, tourner, étirer), pas de 10 cm, 5° et 5 %.
    this.poignees = new Poignees(camera, dom);
    scene.add(this.poignees.racine);
    this.poignees.surDebut = () => (this.orbite.enabled = false);
    this.poignees.surMouvement = () => this.suivreGlissement();
    this.poignees.surFin = () => {
      this.orbite.enabled = true;
      this.validerGlissement();
    };

    this.brancherSouris();
    this.synchroniser();
  }

  /** Faux pendant que l'on joue le Marcheur : les clics ne choisissent plus de forme. */
  actif = true;

  // --- Lecture ---

  get formes(): Forme[] {
    return this.historique.courant.formes;
  }

  get selectionnee(): Forme | null {
    return this.formes.find((f) => f.id === this.selection) ?? null;
  }

  get mode(): Mode {
    return this.modeCourant;
  }

  /** Message de construction de la forme (formule invalide…). */
  message(id: string): string | undefined {
    return this.reflets.get(id)?.message;
  }

  surChangement(f: () => void): void {
    this.ecouteurs.add(f);
  }

  // --- Actions ---

  ajouter(type: TypeForme, x: number, z: number): void {
    const f = creerForme(type, this.formes, [arrondi(x), 0, arrondi(z)]);
    this.valider({ version: 1, formes: [...this.formes, f] });
    this.selectionner(f.id);
  }

  modifier(id: string, maj: Partial<Forme>): void {
    const formes = this.formes.map((f) => {
      if (f.id !== id) return f;
      return normaliserForme({ ...f, ...maj, dims: { ...f.dims, ...(maj.dims ?? {}) } }) ?? f;
    });
    this.valider({ version: 1, formes });
  }

  supprimer(id = this.selection): void {
    if (!id) return;
    this.selection = null;
    this.valider({ version: 1, formes: this.formes.filter((f) => f.id !== id) });
  }

  dupliquer(id = this.selection): void {
    const f = this.formes.find((x) => x.id === id);
    if (!f) return;
    const copie = dupliquerForme(f, this.formes);
    this.valider({ version: 1, formes: [...this.formes, copie] });
    this.selectionner(copie.id);
  }

  remplacerScene(s: Scene): void {
    this.selection = null;
    this.valider(normaliserScene(s));
  }

  annuler(): void {
    this.historique.annuler();
    this.apresHistorique();
  }

  retablir(): void {
    this.historique.retablir();
    this.apresHistorique();
  }

  selectionner(id: string | null): void {
    this.selection = id && this.reflets.has(id) ? id : null;
    if (this.selection) {
      this.poignees.attach(this.reflets.get(this.selection)!.groupe);
      this.reglerPoignees();
    } else {
      this.poignees.detach();
    }
    this.prevenir();
  }

  changerMode(m: Mode): void {
    this.modeCourant = m;
    this.poignees.setMode(m);
    this.reglerPoignees();
    this.prevenir();
  }

  /** À chaque image : les poignées suivent la forme et gardent leur taille à l'écran. */
  avancer(): void {
    this.poignees.mettreAJour();
  }

  redimensionner(largeur: number, hauteur: number): void {
    this.poignees.setResolution(largeur, hauteur);
  }

  exporter(): string {
    return JSON.stringify(this.historique.courant, null, 1);
  }

  // --- Interne ---

  private valider(s: Scene): void {
    this.historique.pousser(s);
    this.apresHistorique();
  }

  private apresHistorique(): void {
    this.synchroniser();
    if (this.selection && !this.reflets.has(this.selection)) this.selection = null;
    this.selectionner(this.selection);
    this.sauvegarder();
  }

  private sauvegarder(): void {
    clearTimeout(this.sauvegarde);
    this.sauvegarde = window.setTimeout(() => {
      try {
        this.stockage?.setItem(CLE_SCENE, JSON.stringify(this.historique.courant));
      } catch {
        /* stockage plein ou indisponible */
      }
    }, 300);
  }

  private prevenir(): void {
    for (const f of this.ecouteurs) f();
  }

  /** Aligne les objets 3D sur la scène : crée, reconstruit ou retire ce qui a changé. */
  private synchroniser(): void {
    const vus = new Set<string>();
    for (const f of this.formes) {
      vus.add(f.id);
      const signature = JSON.stringify([f.type, f.dims, f.equation]);
      let r = this.reflets.get(f.id);
      if (!r || r.signature !== signature) {
        if (r) {
          if (this.poignees.object === r.groupe) this.poignees.detach();
          this.racine.remove(r.groupe);
          liberer(r.groupe);
        }
        const c = construire(f);
        const groupe = objetVectoriel(c.geo, { nom: f.nom, angle: c.angle, aretes: c.aretes, deuxFaces: c.deuxFaces });
        groupe.userData.id = f.id;
        this.racine.add(groupe);
        r = { groupe, signature, message: c.message };
        this.reflets.set(f.id, r);
      }
      r.groupe.position.set(...f.position);
      r.groupe.rotation.set(f.rotation[0] * RAD, f.rotation[1] * RAD, f.rotation[2] * RAD);
      r.groupe.scale.set(1, 1, 1);
      r.groupe.name = f.nom;
    }
    for (const [id, r] of this.reflets) {
      if (vus.has(id)) continue;
      if (this.poignees.object === r.groupe) this.poignees.detach();
      this.racine.remove(r.groupe);
      liberer(r.groupe);
      this.reflets.delete(id);
    }
    this.sol.percer(this.formes.filter((f) => f.type === 'trou'));
  }

  private reglerPoignees(): void {
    const f = this.selectionnee;
    const plat = f ? !DEFINITIONS[f.type].tourne : false;
    if (!plat) this.poignees.montrer(['x', 'y', 'z', 'sol', 'tout']);
    else if (this.modeCourant === 'translate') this.poignees.montrer(['x', 'z', 'sol']);
    else if (this.modeCourant === 'rotate') this.poignees.montrer(['y']);
    else this.poignees.montrer(['x', 'y', 'z', 'tout']);
  }

  private suivreGlissement(): void {
    // Pendant le glissement, les objets 3D bougent seuls ; on ne crée l'étape qu'au lâcher.
    this.prevenir();
  }

  private validerGlissement(): void {
    const f = this.selectionnee;
    const r = f && this.reflets.get(f.id);
    if (!f || !r) return;
    const g = r.groupe;
    let maj: Forme = {
      ...f,
      position: [arrondi(g.position.x), arrondi(g.position.y), arrondi(g.position.z)],
      rotation: [deg(g.rotation.x), deg(g.rotation.y), deg(g.rotation.z)],
    };
    const s = g.scale;
    if (Math.abs(s.x - 1) + Math.abs(s.y - 1) + Math.abs(s.z - 1) > 1e-4) maj = appliquerEchelle(maj, [s.x, s.y, s.z]);
    const propre = normaliserForme(maj) ?? f;
    this.valider({ version: 1, formes: this.formes.map((x) => (x.id === f.id ? propre : x)) });
  }

  /** Lecture de la forme sous le curseur pendant un glissement (pour l'inspecteur). */
  /** L'objet 3D d'une forme (pour les structures : placer leurs barres, cacher un tablier effondré). */
  groupeDe(id: string): THREE.Group | null {
    return this.reflets.get(id)?.groupe ?? null;
  }

  /** Centre de la forme dans l'espace (milieu de sa boîte), pour une loi posée sur elle. */
  centreDe(id: string): THREE.Vector3 | null {
    const r = this.reflets.get(id);
    if (!r) return null;
    return new THREE.Box3().setFromObject(r.groupe).getCenter(new THREE.Vector3());
  }

  /** Haut de la forme (pour y poser une étiquette). */
  hautDe(id: string): THREE.Vector3 | null {
    const r = this.reflets.get(id);
    if (!r) return null;
    const b = new THREE.Box3().setFromObject(r.groupe);
    return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
  }

  formeEnDirect(): Forme | null {
    const f = this.selectionnee;
    const r = f && this.reflets.get(f.id);
    if (!f || !r || !this.poignees.dragging) return f;
    const g = r.groupe;
    const base: Forme = {
      ...f,
      position: [arrondi(g.position.x), arrondi(g.position.y), arrondi(g.position.z)],
      rotation: [deg(g.rotation.x), deg(g.rotation.y), deg(g.rotation.z)],
    };
    return this.modeCourant === 'scale' ? appliquerEchelle(base, [g.scale.x, g.scale.y, g.scale.z]) : base;
  }

  private brancherSouris(): void {
    const lanceur = new THREE.Raycaster();
    const pointeur = new THREE.Vector2();
    let depart: { x: number; y: number } | null = null;
    this.dom.addEventListener('pointerdown', (e) => {
      depart = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    });
    this.dom.addEventListener('pointerup', (e) => {
      if (!depart || this.poignees.dragging || !this.actif) return;
      const bouge = Math.hypot(e.clientX - depart.x, e.clientY - depart.y);
      depart = null;
      if (bouge > 5) return; // c'était un glissement de caméra
      if (this.poignees.survol) return; // clic sur une poignée
      const rect = this.dom.getBoundingClientRect();
      pointeur.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      lanceur.setFromCamera(pointeur, this.camera);
      const cibles: THREE.Object3D[] = [];
      this.racine.traverse((o) => o.userData.selectionnable && cibles.push(o));
      const touche = lanceur.intersectObjects(cibles, false)[0];
      let id: string | null = null;
      for (let o: THREE.Object3D | null = touche?.object ?? null; o; o = o.parent) {
        if (typeof o.userData.id === 'string') {
          id = o.userData.id;
          break;
        }
      }
      this.selectionner(id);
    });
  }
}

export function chargerScene(stockage: Pick<Storage, 'getItem'> | null): Scene | null {
  try {
    const brut = stockage?.getItem(CLE_SCENE);
    return brut ? normaliserScene(JSON.parse(brut)) : null;
  } catch {
    return null;
  }
}

const arrondi = (v: number) => Math.round(v * 100) / 100;
const deg = (r: number) => Math.round((r / RAD) * 10) / 10;
