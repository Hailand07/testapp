import * as THREE from 'three';
import type { Controleur } from '../marcheur/controleur';
import { G, PENTE_LIMITE, accelerationGlissement, vitesseChute } from '../marcheur/lois';
import { aval, energies, forces, MASSE, resultante } from './forces';

/**
 * Le narrateur, façon Alan Becker : à chaque action, il ne montre que ce qui la concerne,
 * puis le laisse s'estomper.
 *  - Immobile un moment : P et N qui s'annulent, puis plus rien.
 *  - Il se met en marche : sa vitesse v, et le frottement qui le pousse (f = m a), puis plus rien quand l'allure est stable.
 *  - Il s'arrête : le frottement qui le freine.
 *  - Une pente : P, N et le frottement qui le retient.
 *  - Il glisse : P, N, f = μ N et la résultante ΣF = m a.
 *  - Il saute, il tombe : v et le poids seul, les énergies qui s'échangent.
 *  - Il atterrit : la vitesse d'arrivée v = √(2 g h).
 * Pur calcul, sans dessin : testé dans tests/narrateur.test.ts.
 */

export type Situation = 'immobile' | 'demarre' | 'marche' | 'freine' | 'pente' | 'bloque' | 'glisse' | 'saut' | 'chute' | 'atterrit';
export type CleFleche = 'P' | 'N' | 'f' | 'v' | 'R';

export interface FlecheNote {
  cle: CleFleche;
  /** Force (N) ou vitesse (m/s) pour v. */
  vecteur: THREE.Vector3;
  depart: 'centre' | 'pieds' | 'poitrine';
  etiquette: string;
}

export interface Note {
  id: Situation;
  titre: string;
  texte: string;
  /** Une ligne de chiffres utiles pour cette action seulement (facultatif). */
  chiffres?: string;
  fleches: FlecheNote[];
}

/** Combien de temps une note reste visible quand la situation ne change plus (s). Infinity : tant qu'elle dure. */
const DUREE: Record<Situation, number> = {
  immobile: 3.5,
  demarre: Infinity,
  marche: 2.5,
  freine: Infinity,
  pente: 4,
  bloque: Infinity,
  glisse: Infinity,
  saut: Infinity,
  chute: Infinity,
  atterrit: 2.4,
};
/** Délai avant d'afficher (évite de parler d'un arrêt d'un instant). */
const DELAI: Partial<Record<Situation, number>> = { immobile: 0.5, marche: 0.2 };
/** Durée minimale d'une situation brève (démarrer, freiner, atterrir), pour avoir le temps de la lire. */
const TENUE: Partial<Record<Situation, number>> = { demarre: 1.4, freine: 1.2, atterrit: 2.4 };

const n1 = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const deg = (x: number) => `${Math.round(x)}°`;
const N = (x: number) => `${Math.round(x)} N`;

export class Narrateur {
  situation: Situation = 'immobile';
  /** Temps passé dans la situation (s). */
  depuis = 0;
  private candidate: Situation = 'immobile';
  private candidateDepuis = 0;
  private vitessePrec: number | null = null;
  private auSolPrec = true;
  /** Accélération le long du mouvement, lissée (m/s²). */
  acceleration = 0;
  private readonly direction = new THREE.Vector3(0, 0, 1);

  /** Avance d'un pas de temps (dt de la simulation : 0 en pause) et rend la note à montrer, ou null. */
  avancer(dt: number, c: Controleur): Note | null {
    const vh = Math.hypot(c.vitesse.x, c.vitesse.z);
    if (dt > 0) {
      if (this.vitessePrec !== null) {
        const a = (vh - this.vitessePrec) / dt;
        this.acceleration += (a - this.acceleration) * (1 - Math.exp(-dt / 0.08));
      }
      this.vitessePrec = vh;
    }
    if (vh > 0.05) this.direction.set(c.vitesse.x, 0, c.vitesse.z).normalize();

    const vue = this.observer(c, vh);
    const atterri = c.auSol && !this.auSolPrec && c.derniereChute > 0.6;
    this.auSolPrec = c.auSol;
    if (dt > 0) this.choisir(atterri ? 'atterrit' : vue, dt);

    if (this.depuis < (DELAI[this.situation] ?? 0)) return null;
    if (this.depuis > DUREE[this.situation]) return null;
    return this.rediger(c, vh);
  }

  private observer(c: Controleur, vh: number): Situation {
    if (!c.auSol) return c.vitesse.y > 0 ? 'saut' : 'chute';
    if (c.etat === 'glisse') return 'glisse';
    if (c.etat === 'bloque') return 'bloque';
    if (this.acceleration > 0.6 && vh > 0.05) return 'demarre';
    if (this.acceleration < -0.6) return 'freine';
    if (c.pente > 2) return vh > 0.15 ? 'pente' : 'immobile';
    return vh > 0.15 ? 'marche' : 'immobile';
  }

  private choisir(vue: Situation, dt: number): void {
    const s = this.situation;
    this.depuis += dt;
    if (vue === s) {
      this.candidate = s;
      return;
    }
    // Une action brève garde la parole un moment ; l'air, la glissade, l'atterrissage la prennent tout de suite.
    const urgent = vue === 'saut' || vue === 'chute' || vue === 'glisse' || vue === 'atterrit' || vue === 'bloque';
    if (!urgent && this.depuis < (TENUE[s] ?? 0)) return;
    if (vue !== this.candidate) {
      this.candidate = vue;
      this.candidateDepuis = 0;
    }
    this.candidateDepuis += dt;
    if (urgent || this.candidateDepuis >= 0.12) {
      // Passer de « il démarre » à « il marche » sans répéter : la note de marche commence déjà lue.
      this.situation = vue;
      this.depuis = s === 'demarre' && vue === 'marche' ? DELAI.marche ?? 0 : 0;
    }
  }

  private rediger(c: Controleur, vh: number): Note {
    const liste = forces(c);
    const P = liste.find((f) => f.cle === 'P')!;
    const Nf = liste.find((f) => f.cle === 'N');
    const ff = liste.find((f) => f.cle === 'f');
    const fl = (cle: CleFleche, vecteur: THREE.Vector3, depart: FlecheNote['depart'], etiquette: string): FlecheNote => ({ cle, vecteur, depart, etiquette });
    const flP = fl('P', P.vecteur, 'centre', `P = ${N(P.vecteur.length())}`);
    const flN = Nf && fl('N', Nf.vecteur, 'pieds', `N = ${N(Nf.vecteur.length())}`);
    const v = c.vitesse.clone();
    // Une flèche presque nulle n'apprend rien : on la laisse s'estomper.
    const flv = (): FlecheNote[] => (v.length() < 0.08 ? [] : [fl('v', v.clone(), 'poitrine', `v = ${n1(v.length())} m/s`)]);
    const flf = (vecteur: THREE.Vector3, etiquette: string): FlecheNote[] => (vecteur.length() < 8 ? [] : [fl('f', vecteur, 'pieds', etiquette)]);
    const e = energies(c.position, c.vitesse);
    const energie = `Ec = ½ m v² = ${Math.round(e.ec)} J · Ep = m g h = ${Math.round(e.ep)} J · Em = ${Math.round(e.em)} J`;
    const mu = n1(c.mu);
    const tan = (a: number) => n1(Math.tan((a * Math.PI) / 180), 2);

    switch (this.situation) {
      case 'immobile': {
        if (c.pente > 2 && ff && flN) {
          return {
            id: 'immobile', titre: `À l'arrêt sur ${deg(c.pente)}`,
            texte: `Le frottement f le retient : P + N + f = 0, rien ne bouge.`,
            chiffres: `tan ${deg(c.pente)} = ${tan(c.pente)} ≤ μ = ${mu}`,
            fleches: [flP, flN, fl('f', ff.vecteur, 'pieds', `f = ${N(ff.vecteur.length())}`)],
          };
        }
        return {
          id: 'immobile', titre: 'Immobile',
          texte: 'Le poids P et la réaction du sol N sont égaux et opposés : ils s’annulent, ΣF = 0.',
          fleches: flN ? [flP, flN] : [flP],
        };
      }
      case 'demarre': {
        const a = Math.max(0, this.acceleration);
        const f = MASSE * a;
        return {
          id: 'demarre', titre: 'Il se met en marche',
          texte: `Sa position change, sa vitesse augmente. Ses pieds poussent le sol vers l’arrière ; le sol le pousse vers l’avant : f = m a.`,
          chiffres: `v = ${n1(vh)} m/s · a = ${n1(a)} m/s² · f = ${N(f)}`,
          fleches: [...flv(), ...flf(this.direction.clone().multiplyScalar(f), `f = ${N(f)}`)],
        };
      }
      case 'marche':
        return {
          id: 'marche', titre: c.etat === 'course' ? 'Il court' : 'Il marche',
          texte: 'Allure constante : plus d’accélération, donc plus de force nette (ΣF = 0).',
          chiffres: `v = Δx / Δt = ${n1(vh)} m/s`,
          fleches: flv(),
        };
      case 'freine': {
        const a = Math.max(0, -this.acceleration);
        const f = MASSE * a;
        return {
          id: 'freine', titre: 'Il s’arrête',
          texte: 'Le frottement agit à l’envers du mouvement : il le freine jusqu’à l’arrêt.',
          chiffres: `v = ${n1(vh)} m/s · a = −${n1(a)} m/s² · f = m a = ${N(f)}`,
          fleches: [...flv(), ...flf(this.direction.clone().multiplyScalar(-f), `f = ${N(f)}`)],
        };
      }
      case 'pente':
        return {
          id: 'pente', titre: `Il monte une pente de ${deg(c.pente)}`,
          texte: `Le frottement le retient : tant que tan θ ≤ μ, il ne glisse pas.`,
          chiffres: `tan ${deg(c.pente)} = ${tan(c.pente)} ≤ μ = ${mu} · f = m g sin θ = ${N(ff?.vecteur.length() ?? 0)}`,
          fleches: [flP, ...(flN ? [flN] : []), ...(ff ? [fl('f', ff.vecteur, 'pieds', `f = ${N(ff.vecteur.length())}`)] : [])],
        };
      case 'bloque':
        return {
          id: 'bloque', titre: `Trop raide : ${deg(c.penteDevant)}`,
          texte: `Le frottement ne peut pas dépasser μ N : au-delà de ${deg(PENTE_LIMITE)}, il ne le retient plus. Il ne peut pas monter.`,
          chiffres: `tan ${deg(c.penteDevant)} = ${tan(c.penteDevant)} > μ = ${mu}`,
          fleches: [],
        };
      case 'glisse': {
        const R = resultante(liste);
        const a = accelerationGlissement(c.pente, c.mu);
        return {
          id: 'glisse', titre: `Il glisse sur ${deg(c.pente)}`,
          texte: `Le frottement f = μ N ne suffit plus : il reste une force nette ΣF = m a vers le bas de la pente.`,
          chiffres: `a = g (sin θ − μ cos θ) = ${n1(a)} m/s² · v = ${n1(c.vitesseGlisse)} m/s`,
          fleches: [
            flP, ...(flN ? [flN] : []),
            ...(ff ? [fl('f', ff.vecteur, 'pieds', `f = μ N = ${N(ff.vecteur.length())}`)] : []),
            fl('R', R.lengthSq() > 1 ? R : aval(c.normale).multiplyScalar(1), 'centre', `ΣF = ${N(R.length())}`),
          ],
        };
      }
      case 'saut':
        return {
          id: 'saut', titre: 'Il saute',
          texte: 'En l’air, seul le poids agit : il le ralentit en montant. Son énergie de mouvement devient de la hauteur.',
          chiffres: energie,
          fleches: [flP, ...flv()],
        };
      case 'chute':
        return {
          id: 'chute', titre: 'Chute libre',
          texte: `Seul le poids agit : il accélère de g = ${n1(G, 2)} m/s². La hauteur redevient de la vitesse.`,
          chiffres: energie,
          fleches: [flP, ...flv()],
        };
      case 'atterrit':
        return {
          id: 'atterrit', titre: `Chute de ${n1(c.derniereChute)} m`,
          texte: 'Le sol l’arrête net : sa réaction N reprend le poids.',
          chiffres: `vitesse à l’arrivée v = √(2 g h) = ${n1(vitesseChute(c.derniereChute))} m/s`,
          fleches: flN ? [flP, flN] : [flP],
        };
    }
  }
}
