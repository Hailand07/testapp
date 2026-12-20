import * as THREE from 'three';
import type { Bille } from '../lois/billes';
import type { PartForce, Recueil, Variante } from '../lois/lois';
import { TraitsVivants } from './vues';

/**
 * Règle d'AXIOME (demande du fondateur, 2026-12-20) : pour tout corps, on voit toutes les forces qui s'appliquent
 * sur lui, pendant qu'elles s'appliquent, comme pour le Marcheur.
 * Chaque force est une flèche qui naît en grandissant, suit sa valeur, puis s'estompe quand elle cesse d'agir ;
 * elle part du bord du corps (jamais à travers lui) et porte son nom à son bout.
 * Tracé : exactement les traits des arêtes des formes ; le fondu ne joue que sur l'opacité, jamais de couleur.
 */

/** Une force à dessiner, par kilo du corps (m/s²) : la flèche du poids terrestre fait un peu plus d'un demi-mètre. */
export interface ForceAffichee {
  cle: string;
  nom: string;
  a: THREE.Vector3;
  /** Longueur dessinée par unité (par défaut celle des accélérations ; la vitesse a la sienne). */
  echelle?: number;
}

/** Longueur dessinée par m/s² (le poids sur Terre, 9,81 m/s², fait 0,59 m). */
export const ECHELLE_ACCELERATION = 0.06;
/** Longueur dessinée par m/s pour la vitesse (une bille à 9 m/s : 1,8 m). */
export const ECHELLE_VITESSE_BILLE = 0.2;
/** Au repos depuis ce temps (s), ses flèches s'estompent, comme celles du Marcheur immobile. */
export const TENUE_REPOS = 2.5;
/** Une force plus petite ne se dessine pas (m/s²). */
export const SEUIL_FORCE = 0.05;
const LONGUEUR_MAX = 2.4;
/** Un choc dure un instant : on le montre ce temps-là (s), comme une poussée brève de la surface. */
export const DUREE_CHOC = 0.12;
const DUREE_CONTACT_CHOC = 0.03;
const ECART_RANG = 0.16;

/**
 * Toutes les forces qui agissent sur une bille en ce moment : celles du lieu (poids, vent, champs, fluide…)
 * et celles du contact (réaction de la surface, frottement de roulement, choc d'un rebond).
 * Hors choc, leur somme est l'accélération que la bille subit réellement : testé dans tests/forces-corps.test.ts.
 */
export function forcesBille(b: Bille, recueil: Recueil, temps: number, variante?: Variante): ForceAffichee[] {
  const parts: PartForce[] = [];
  recueil.milieu(b.position, b.vitesse, temps, variante, parts);
  const liste: ForceAffichee[] = parts.map((p) => ({ cle: p.cle, nom: p.nom, a: p.a }));
  if (b.reaction.lengthSq() > 1e-12) liste.push({ cle: 'N', nom: 'N', a: b.reaction.clone() });
  if (b.roulement.lengthSq() > 1e-12) liste.push({ cle: 'f', nom: 'f roulement', a: b.roulement.clone() });
  // Un rebond : c'est la réaction normale N de la surface, très forte et très brève.
  if (b.depuisChoc < DUREE_CHOC) liste.push({ cle: 'choc', nom: 'N', a: b.choc.clone().divideScalar(DUREE_CONTACT_CHOC) });
  return liste.filter((f) => f.a.length() > SEUIL_FORCE);
}

const n1 = (x: number) => x.toFixed(1).replace('.', ',');

/**
 * Ce qui décrit le mouvement, en plus des forces : la vitesse v et l'accélération a = ΣF / m
 * (la somme des forces de la liste, hors choc ; au rebond, la vitesse qui s'inverse le montre).
 */
export function mouvementBille(b: Bille, forces: ForceAffichee[]): ForceAffichee[] {
  const liste: ForceAffichee[] = [];
  const v = b.vitesse.length();
  if (v > 0.08) liste.push({ cle: 'v', nom: `v = ${n1(v)} m/s`, a: b.vitesse.clone(), echelle: ECHELLE_VITESSE_BILLE });
  const a = forces.filter((f) => f.cle !== 'choc').reduce((s, f) => s.add(f.a), new THREE.Vector3());
  if (a.length() > 0.15) liste.push({ cle: 'a', nom: `a = ${n1(a.length())} m/s²`, a });
  return liste;
}

/** Où part la flèche : horizontale, du bord du corps dans sa direction ; verticale, à côté du corps (vers le haut à gauche, vers le bas à droite). */
export function departCorps(centre: THREE.Vector3, rayon: number, vecteur: THREE.Vector3, droite: THREE.Vector3, sol = -Infinity, rang = 0): THREE.Vector3 {
  const l = vecteur.length();
  const horiz = Math.hypot(vecteur.x, vecteur.z);
  if (l > 1e-6 && horiz / l > 0.6) {
    // Plusieurs flèches presque parallèles (la force et l'accélération qu'elle donne…) se rangent côte à côte.
    const u = new THREE.Vector3(vecteur.x / horiz, 0, vecteur.z / horiz);
    return centre.clone().addScaledVector(u, rayon + 0.05).addScaledVector(new THREE.Vector3(-u.z, 0, u.x), rang * ECART_RANG);
  }
  const monte = vecteur.y >= 0;
  // Plusieurs flèches verticales du même côté (N et Archimède…) se rangent côte à côte, sans se couvrir.
  const d = centre.clone().addScaledVector(droite, (monte ? -1 : 1) * (rayon + 0.08 + rang * ECART_RANG));
  // Vers le bas : elle s'arrête juste au-dessus du sol au lieu de s'y enfoncer. Vers le haut : elle part du sol s'il est là.
  if (Number.isFinite(sol)) d.y = monte ? Math.max(sol, Math.min(d.y, centre.y - rayon)) : Math.max(d.y, sol + l + 0.03);
  return d;
}

interface Vivante {
  affiche: THREE.Vector3;
  direction: THREE.Vector3;
  alpha: number;
  nom: string;
  vue: boolean;
  depart: THREE.Vector3;
}

export interface EtiquetteForce {
  cle: string;
  texte: string;
  point: THREE.Vector3;
  alpha: number;
  gauche: boolean;
  /** Rang parmi les flèches rangées côte à côte : l'étiquette descend d'une ligne par rang, pour ne pas en couvrir une autre. */
  rang?: number;
}

/** Les fondus sont rangés par paliers d'opacité : quelques tracés seulement, quel que soit le nombre de flèches. */
const PALIERS = 6;

export class FlechesCorps {
  readonly objet = new THREE.Group();
  private readonly paliers: TraitsVivants[] = [];
  private readonly vivantes = new Map<string, Vivante>();
  etiquettes: EtiquetteForce[] = [];

  /** @param opacite 1 pour les corps de cet univers ; moins pour un double (même trait, plus pâle). */
  constructor(private readonly opacite = 1, capacite = 900) {
    this.objet.name = 'forces des corps';
    for (let i = 0; i < PALIERS; i++) {
      const t = new TraitsVivants(capacite);
      t.alpha = (this.opacite * (i + 1)) / PALIERS;
      this.paliers.push(t);
      this.objet.add(t.objet);
    }
  }

  get nombre(): number {
    let n = 0;
    for (const v of this.vivantes.values()) if (v.alpha > 0.02) n++;
    return n;
  }

  /** Les flèches vivantes (pour les tests de bout en bout). */
  liste(): { cle: string; nom: string; alpha: number; longueur: number }[] {
    return [...this.vivantes].map(([cle, v]) => ({ cle, nom: v.nom, alpha: v.alpha, longueur: v.affiche.length() }));
  }

  private corpsVus: { id: string; centre: THREE.Vector3; rayon: number; sol: number; etiqueter: boolean; forces: ForceAffichee[] }[] = [];

  /** Ce qui agit en ce moment sur un corps (appelé à chaque image pour chaque corps). */
  corps(id: string, centre: THREE.Vector3, rayon: number, forces: ForceAffichee[], o: { sol?: number; etiqueter?: boolean } = {}): void {
    this.corpsVus.push({ id, centre: centre.clone(), rayon, sol: o.sol ?? -Infinity, etiqueter: !!o.etiqueter, forces });
  }

  /** Fin de l'image : les forces présentes grandissent, les absentes s'estompent ; tout est tracé. */
  dessiner(dt: number, camera: THREE.Camera, visible = true): void {
    const vue = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
    const droite = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    for (const v of this.vivantes.values()) v.vue = false;
    const lieux = new Map<string, { centre: THREE.Vector3; rayon: number; sol: number; etiqueter: boolean }>();
    for (const c of this.corpsVus) {
      lieux.set(c.id, c);
      if (!visible) continue;
      for (const f of c.forces) {
        const cle = `${c.id}|${f.cle}`;
        let v = this.vivantes.get(cle);
        if (!v) {
          v = { affiche: new THREE.Vector3(), direction: new THREE.Vector3(0, 1, 0), alpha: 0, nom: f.nom, vue: false, depart: new THREE.Vector3() };
          this.vivantes.set(cle, v);
        }
        const cible = f.a.clone().multiplyScalar(f.echelle ?? ECHELLE_ACCELERATION);
        if (cible.length() > LONGUEUR_MAX) cible.setLength(LONGUEUR_MAX);
        // Elle naît : elle part de zéro et grandit jusqu'à sa valeur, en 0,25 s.
        if (v.alpha < 0.02) v.affiche.set(0, 0, 0);
        v.alpha = Math.min(1, v.alpha + dt / 0.25);
        v.affiche.lerp(cible, 1 - Math.exp(-dt * 9));
        if (cible.lengthSq() > 1e-8) v.direction.copy(cible);
        v.nom = f.nom;
        v.vue = true;
      }
    }
    for (const t of this.paliers) t.vider();
    this.etiquettes = [];
    const rangs = new Map<string, number>();
    const horizontales = new Map<string, THREE.Vector3[]>();
    for (const [cle, v] of this.vivantes) {
      const lieu = lieux.get(cle.slice(0, cle.indexOf('|')));
      // Elle a cessé d'agir (ou son corps a disparu) : elle s'estompe en 0,6 s.
      if (!v.vue) v.alpha = Math.max(0, v.alpha - dt / 0.6);
      if (v.alpha <= 0 || !lieu) {
        this.vivantes.delete(cle);
        continue;
      }
      const sens = v.affiche.lengthSq() > 1e-6 ? v.affiche : v.direction;
      const vecteur = sens.clone().setLength(Math.max(v.affiche.length(), 1e-3));
      let rang = 0;
      const corps = cle.slice(0, cle.indexOf('|'));
      if (Math.hypot(vecteur.x, vecteur.z) / vecteur.length() <= 0.6) {
        const cote = `${corps}|${vecteur.y >= 0 ? 'haut' : 'bas'}`;
        rang = rangs.get(cote) ?? 0;
        rangs.set(cote, rang + 1);
      } else {
        const u = vecteur.clone().setY(0).normalize();
        const deja = horizontales.get(corps) ?? [];
        rang = deja.filter((d) => d.dot(u) > Math.cos((20 * Math.PI) / 180)).length;
        deja.push(u);
        horizontales.set(corps, deja);
      }
      v.depart.copy(departCorps(lieu.centre, lieu.rayon, vecteur, droite, lieu.sol, rang));
      const bout = v.depart.clone().add(v.affiche);
      const palier = this.paliers[Math.min(PALIERS - 1, Math.max(0, Math.round(v.alpha * PALIERS) - 1))];
      fleche(palier, v.depart, bout, vue);
      if (lieu.etiqueter && v.alpha > 0.02 && v.affiche.length() > 0.03) {
        this.etiquettes.push({ cle: `force:${cle}`, texte: v.nom, point: bout, alpha: v.alpha * this.opacite, gauche: bout.clone().sub(lieu.centre).dot(droite) < -0.02, rang });
      }
    }
    for (const t of this.paliers) t.envoyer();
    this.corpsVus = [];
  }

  vider(): void {
    this.vivantes.clear();
    this.corpsVus = [];
    for (const t of this.paliers) {
      t.vider();
      t.envoyer();
    }
    this.etiquettes = [];
  }
}

/** Une flèche : un trait et une pointe ouverte, tournée vers la caméra (comme celles du Marcheur). */
function fleche(t: TraitsVivants, a: THREE.Vector3, b: THREE.Vector3, vue: THREE.Vector3): void {
  const d = b.clone().sub(a);
  const l = d.length();
  if (l < 0.02) return;
  d.divideScalar(l);
  let cote = new THREE.Vector3().crossVectors(d, vue);
  if (cote.lengthSq() < 1e-6) cote = new THREE.Vector3(1, 0, 0);
  cote.normalize();
  const pointe = Math.min(0.11, l * 0.35);
  const base = b.clone().addScaledVector(d, -pointe);
  t.segment(a, b);
  t.segment(b, base.clone().addScaledVector(cote, pointe * 0.45));
  t.segment(b, base.clone().addScaledVector(cote, -pointe * 0.45));
}
