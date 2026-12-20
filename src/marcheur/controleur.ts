import * as THREE from 'three';
import { accelerationGlissement, G, MU, PENTE_LIMITE, vitesseSaut } from './lois';

/** Ce qui s'applique en un point (étape 5, le Laboratoire des lois). */
export interface Regles {
  g: number;
  mu: number;
  /** Accélération en plus de la pesanteur (vent, attraction, loi écrite), m/s². */
  a: THREE.Vector3;
  /** Ce qui n'agit que sur les billes (étape 8 : champs, fluide). Le Marcheur l'ignore. */
  aBille?: THREE.Vector3;
}
export type SourceRegles = (position: THREE.Vector3, vitesse: THREE.Vector3) => Regles;

/**
 * Le corps du Marcheur : où il est, à quelle vitesse il va, ce qui le porte.
 * Pas de moteur physique ici : des lois simples, lisibles et testées.
 *  - Sur une pente qu'il peut tenir (tan θ ≤ μ), il marche, monte et descend.
 *  - Face à une pente trop raide, il ne peut pas monter : il pousse, sans avancer.
 *  - Posé sur une pente trop raide, il glisse : a = g (sin θ − μ cos θ).
 *  - Dans le vide (trou, bord), il tombe : a = g. Il saute à v = √(2 g h).
 *  - Une marche plus basse que PAS_MAX s'enjambe ; plus haut, c'est un mur.
 * Le monde est vu seulement par des rayons (`Monde.sonder`), ce qui permet de tester
 * le contrôleur sans rien dessiner.
 */

export interface Impact {
  distance: number;
  point: THREE.Vector3;
  /** Normale de la face touchée, tournée vers l'origine du rayon. */
  normale: THREE.Vector3;
}

export interface Monde {
  sonder(origine: THREE.Vector3, direction: THREE.Vector3, portee: number): Impact | null;
}

export interface Entree {
  /** Direction voulue dans le monde (x, z), longueur ≤ 1. */
  x: number;
  z: number;
  courir: boolean;
  sauter: boolean;
}

export interface Instantane {
  p: [number, number, number];
  v: [number, number, number];
  n: [number, number, number];
  cap: number;
  auSol: boolean;
  etat: EtatMarcheur;
  pente: number;
  penteDevant: number;
  vitesseGlisse: number;
  derniereChute: number;
  debutChute: number;
}

export type EtatMarcheur = 'debout' | 'marche' | 'course' | 'bloque' | 'glisse' | 'air';

export const VITESSE_MARCHE = 1.6;
export const VITESSE_COURSE = 4.2;
export const HAUTEUR_SAUT = 1.0;
export const PAS_MAX = 0.45;
export const RAYON = 0.25;
const HAUTEURS_MURS = [PAS_MAX + 0.02, 0.9, 1.3];
const BAS = new THREE.Vector3(0, -1, 0);

const angleDe = (n: THREE.Vector3) => (Math.acos(Math.min(1, Math.abs(n.y))) * 180) / Math.PI;

export class Controleur {
  readonly position = new THREE.Vector3();
  readonly vitesse = new THREE.Vector3();
  /** Normale du sol sous ses pieds (vers le haut). */
  readonly normale = new THREE.Vector3(0, 1, 0);
  /** Direction du regard (radians, 0 = vers +z). */
  cap = Math.PI;
  auSol = false;
  etat: EtatMarcheur = 'air';
  /** Pente sous les pieds (degrés). */
  pente = 0;
  /** Pente qui l'arrête, quand il est bloqué (degrés). */
  penteDevant = 0;
  /** Vitesse le long de la pente quand il glisse (m/s). */
  vitesseGlisse = 0;
  /** Hauteur de la dernière chute (m), et altitude où elle a commencé. */
  derniereChute = 0;
  private debutChute = 0;
  private readonly depart = new THREE.Vector3();
  /** Pesanteur là où il est (m/s²) : 9,81 sur Terre, autre chose dans une bulle ou un univers parallèle. */
  g = G;
  /** Accélération ajoutée par les lois (vent, attraction, loi écrite), là où il est. */
  readonly poussee = new THREE.Vector3();
  /** Les lois du lieu (étape 5) ; sans elles, la Terre et μ = 0,6. */
  regles: SourceRegles | null = null;

  constructor(
    private readonly monde: Monde,
    depart: THREE.Vector3,
    public mu = MU,
  ) {
    this.depart.copy(depart);
    this.reapparaitre();
  }

  get limite(): number {
    return this.mu === MU ? PENTE_LIMITE : (Math.atan(this.mu) * 180) / Math.PI;
  }

  /** Pesanteur apparente : la pesanteur moins la poussée vers le haut. */
  get gApparent(): number {
    return this.g - this.poussee.y;
  }

  /** Tout l'état du corps, pour revenir en arrière dans le temps. */
  instantane(): Instantane {
    return {
      p: this.position.toArray() as [number, number, number],
      v: this.vitesse.toArray() as [number, number, number],
      n: this.normale.toArray() as [number, number, number],
      cap: this.cap, auSol: this.auSol, etat: this.etat, pente: this.pente,
      penteDevant: this.penteDevant, vitesseGlisse: this.vitesseGlisse,
      derniereChute: this.derniereChute, debutChute: this.debutChute,
    };
  }

  restaurer(s: Instantane): void {
    this.position.fromArray(s.p);
    this.vitesse.fromArray(s.v);
    this.normale.fromArray(s.n);
    this.cap = s.cap;
    this.auSol = s.auSol;
    this.etat = s.etat;
    this.pente = s.pente;
    this.penteDevant = s.penteDevant;
    this.vitesseGlisse = s.vitesseGlisse;
    this.derniereChute = s.derniereChute;
    this.debutChute = s.debutChute;
  }

  /** Change le point de départ (et la direction du regard), puis y revient. Pour les expériences et défis (étape 7). */
  placer(depart: THREE.Vector3, cap = this.cap): void {
    this.depart.copy(depart);
    this.reapparaitre();
    this.cap = cap;
  }

  /** Revient au point de départ, posé sur ce qu'il y a dessous. */
  reapparaitre(): void {
    this.position.copy(this.depart);
    const sous = this.monde.sonder(this.position.clone().setY(this.depart.y + 40), BAS, 120);
    if (sous) this.position.y = sous.point.y;
    this.vitesse.set(0, 0, 0);
    this.normale.set(0, 1, 0);
    this.vitesseGlisse = 0;
    this.auSol = !!sous;
    this.etat = sous ? 'debout' : 'air';
    this.debutChute = this.position.y;
  }

  /** Avance la simulation (dt en secondes), par petits pas réguliers. */
  avancer(dt: number, entree: Entree): void {
    const pas = 1 / 120;
    let reste = Math.min(dt, 0.1);
    while (reste > 1e-6) {
      const h = Math.min(pas, reste);
      this.pas(h, entree);
      reste -= h;
      entree = { ...entree, sauter: false };
    }
    // Tombé dans le vide, ou parti dans le ciel sans pesanteur : il revient au départ.
    if (this.position.y < -60 || this.position.y > 400) this.reapparaitre();
  }

  private sol(x: number, y: number, z: number): Impact | null {
    return this.monde.sonder(new THREE.Vector3(x, y, z), BAS, 200);
  }

  private pas(dt: number, e: Entree): void {
    if (this.regles) {
      const r = this.regles(this.position, this.vitesse);
      this.g = r.g;
      this.mu = r.mu;
      this.poussee.copy(r.a);
    }
    let vyMoyenne = 0;
    const voulu = new THREE.Vector2(e.x, e.z);
    if (voulu.lengthSq() > 1) voulu.normalize();
    const vMax = e.courir ? VITESSE_COURSE : VITESSE_MARCHE;
    voulu.multiplyScalar(vMax);
    // Au sol, une poussée de côté (vent…) le déporte : à l'équilibre, sa vitesse dévie de a / 12.
    if (this.auSol) voulu.add(new THREE.Vector2(this.poussee.x, this.poussee.z).multiplyScalar(1 / 12));

    if (this.auSol) {
      const sous = this.sol(this.position.x, this.position.y + PAS_MAX, this.position.z);
      // Sans pesanteur apparente (ou tiré vers le haut), plus rien ne le tient au sol : il s'envole.
      if (this.gApparent <= 1e-6) {
        this.vitesse.y = Math.max(this.vitesse.y, 0);
        this.decoller();
      } else if (!sous || sous.point.y < this.position.y - 0.05) {
        this.decoller();
      } else {
        this.position.y = sous.point.y;
        this.pente = angleDe(sous.normale);
        this.normale.copy(sous.normale).multiplyScalar(Math.sign(sous.normale.y) || 1);
        if (this.pente > this.limite + 1e-9) {
          // Trop raide pour tenir : il glisse vers le bas de la pente.
          const n = sous.normale;
          const aval = new THREE.Vector2(n.x, n.z);
          if (aval.lengthSq() > 1e-9) aval.normalize();
          this.vitesseGlisse += accelerationGlissement(this.pente, this.mu, this.gApparent) * dt;
          const cos = Math.cos((this.pente * Math.PI) / 180);
          this.vitesse.x = aval.x * this.vitesseGlisse * cos;
          this.vitesse.z = aval.y * this.vitesseGlisse * cos;
          this.etat = 'glisse';
        } else {
          // Il tient : sa vitesse rejoint celle qu'il veut (le frottement freine aussi une glissade finie).
          this.vitesseGlisse = 0;
          const k = 1 - Math.exp(-dt * 12);
          this.vitesse.x += (voulu.x - this.vitesse.x) * k;
          this.vitesse.z += (voulu.y - this.vitesse.z) * k;
          const v = Math.hypot(this.vitesse.x, this.vitesse.z);
          this.etat = v < 0.15 ? 'debout' : v > (VITESSE_MARCHE + VITESSE_COURSE) / 2 ? 'course' : 'marche';
        }
        // Au sol, la vitesse suit la surface : sa part verticale se déduit de la pente.
        const n = sous.normale;
        this.vitesse.y = Math.abs(n.y) > 1e-6 ? -(n.x * this.vitesse.x + n.z * this.vitesse.z) / n.y : 0;
      }
    }

    if (!this.auSol) {
      // En l'air : la pesanteur, et un peu de contrôle.
      // Vitesse moyenne sur le pas : la chute libre est alors exacte (y = y₀ + v₀ t − ½ g t²).
      const ay = this.poussee.y - this.g;
      vyMoyenne = this.vitesse.y + (ay * dt) / 2;
      this.vitesse.y += ay * dt;
      // Un peu de contrôle en l'air, par rapport à la vitesse acquise ; les poussées des lois s'y ajoutent.
      const k = 1 - Math.exp(-dt * 1.5);
      this.vitesse.x += (voulu.x - this.vitesse.x) * k + this.poussee.x * dt;
      this.vitesse.z += (voulu.y - this.vitesse.z) * k + this.poussee.z * dt;
      this.etat = 'air';
    }

    this.arreterAuxMurs(dt);

    const cx = this.position.x + this.vitesse.x * dt;
    const cz = this.position.z + this.vitesse.z * dt;

    if (this.auSol) {
      const devant = this.sol(cx, this.position.y + PAS_MAX, cz);
      if (devant && devant.point.y >= this.position.y - PAS_MAX) {
        const raide = angleDe(devant.normale);
        if (this.etat !== 'glisse' && devant.point.y > this.position.y + 1e-4 && raide > this.limite + 1e-9) {
          // Pente trop raide devant lui : impossible de monter, il pousse sans avancer.
          this.penteDevant = raide;
          this.vitesse.x = 0;
          this.vitesse.z = 0;
          this.etat = 'bloque';
        } else {
          this.position.set(cx, devant.point.y, cz);
        }
      } else {
        // Plus rien sous ses pieds à portée de pas : il tombe (trou, bord d'une forme).
        this.position.x = cx;
        this.position.z = cz;
        this.decoller();
      }
      if (e.sauter && this.auSol && this.etat !== 'glisse') {
        this.vitesse.y = vitesseSaut(HAUTEUR_SAUT);
        this.decoller();
      }
    } else {
      const y = this.position.y + vyMoyenne * dt;
      if (this.vitesse.y <= 0) {
        const sous = this.sol(cx, this.position.y + 0.05, cz);
        if (sous && sous.point.y >= y) {
          this.position.set(cx, sous.point.y, cz);
          this.atterrir(sous);
          return;
        }
      }
      this.position.set(cx, y, cz);
    }

    if (this.etat !== 'bloque' && Math.hypot(this.vitesse.x, this.vitesse.z) > 0.2) {
      this.tournerVers(Math.atan2(this.vitesse.x, this.vitesse.z), dt);
    } else if (voulu.lengthSq() > 0.01) {
      this.tournerVers(Math.atan2(voulu.x, voulu.y), dt);
    }
  }

  private decoller(): void {
    if (!this.auSol) return;
    this.auSol = false;
    this.debutChute = this.position.y;
  }

  private atterrir(sous: Impact): void {
    this.derniereChute = Math.max(0, this.debutChute - this.position.y);
    this.auSol = true;
    this.vitesse.y = 0;
    this.pente = angleDe(sous.normale);
    this.normale.copy(sous.normale).multiplyScalar(Math.sign(sous.normale.y) || 1);
    this.vitesseGlisse = 0;
    this.etat = 'debout';
  }

  /** Les murs (faces presque verticales, ou marches trop hautes) arrêtent la part de vitesse qui y entre. */
  private arreterAuxMurs(dt: number): void {
    for (let essai = 0; essai < 2; essai++) {
      const v = new THREE.Vector3(this.vitesse.x, 0, this.vitesse.z);
      const l = v.length();
      if (l < 1e-6) return;
      const dir = v.clone().divideScalar(l);
      let touche: THREE.Vector3 | null = null;
      for (const h of HAUTEURS_MURS) {
        const o = this.position.clone().setY(this.position.y + h);
        const i = this.monde.sonder(o, dir, RAYON + l * dt);
        if (i && Math.abs(i.normale.y) < 0.6) {
          touche = new THREE.Vector3(i.normale.x, 0, i.normale.z).normalize();
          break;
        }
      }
      if (!touche) return;
      const entrant = v.dot(touche);
      if (entrant >= 0) return;
      this.vitesse.x -= touche.x * entrant;
      this.vitesse.z -= touche.z * entrant;
      if (this.etat === 'glisse') this.vitesseGlisse = 0;
    }
  }

  private tournerVers(cible: number, dt: number): void {
    let d = cible - this.cap;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.cap += d * (1 - Math.exp(-dt * 10));
  }
}
