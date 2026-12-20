import * as THREE from 'three';
import type { Controleur, Monde } from '../marcheur/controleur';
import { estStructure, type Forme } from '../monde/formes';
import type { Recueil } from '../lois/lois';
import { MASSE } from '../visualisation/forces';
import type { Note } from '../visualisation/narrateur';
import { TraitsVivants } from '../visualisation/vues';
import { FlechesCorps, type ForceAffichee } from '../visualisation/flechesCorps';
import { treillisDe } from './modele';
import { Calcul, capacite, MATERIAUX, modeDeRupture, section, taux, type Capacite, type Resultat, type Rupture, type Treillis, type V3 } from './treillis';

/**
 * Le chantier (étape 6) : chaque structure de l'Atelier est calculée à chaque image, sous son poids propre
 * (avec la pesanteur et les poussées du lieu, étape 5), le poids du Marcheur quand il est dessus et la charge ajoutée.
 * Ce qu'on voit, tracé comme les arêtes des formes, sans couleur (choix du fondateur) :
 *  - la déformée, exagérée pour être visible ;
 *  - aux bouts de chaque barre qui travaille, deux pointes : vers l'extérieur, elle est tirée (traction) ;
 *    vers l'intérieur, elle est poussée (compression) ; leur taille suit l'effort ;
 *  - une barre proche de sa limite se fissure (petits zigzags) ; une barre comprimée qui va flamber se courbe ;
 *  - au-delà, elle casse et tombe ; s'il manque un triangle, tout s'effondre.
 */

const NOMS: Record<string, { le: string; nom: string }> = {
  pont: { le: 'Le pont', nom: 'pont' },
  tour: { le: 'La tour', nom: 'tour' },
  charpente: { le: 'La charpente', nom: 'charpente' },
};
const ROLES: Record<string, string> = {
  membrure: 'membrure', diagonale: 'diagonale', montant: 'montant', entretoise: 'entretoise', contreventement: 'contreventement',
};

const kN = (n: number) => {
  const a = Math.abs(n);
  return a >= 1000 ? `${(n / 1000).toFixed(a >= 1e5 ? 0 : 2).replace('.', ',')} kN` : `${Math.round(n)} N`;
};
const pct = (x: number) => `${Math.round(x * 100)} %`;

interface Debris {
  a: THREE.Vector3;
  b: THREE.Vector3;
  va: THREE.Vector3;
  vb: THREE.Vector3;
  pose: [boolean, boolean];
}

export interface Bilan {
  stable: boolean;
  effondree: boolean;
  ruptures: number;
  poidsPropre: number;
  marcheur: number;
  charge: number;
  reactions: number;
  iMax: number;
  Nmax: number;
  tauxMax: number;
  role: string;
  limite: Capacite['limite'];
  exageration: number;
  fleche: number;
}

class Structure {
  t: Treillis;
  positions: V3[] = [];
  appuis: boolean[];
  actives: boolean[];
  caps: Capacite[] = [];
  EA: Float64Array;
  masses: Float64Array;
  calcul!: Calcul;
  resultat: Resultat | null = null;
  effondree = false;
  ruptures = 0;
  delai = 0;
  porte = false;
  bilan: Bilan | null = null;
  /** Taux de travail de chaque barre (dernier calcul). */
  taux: Float64Array;

  constructor(
    readonly forme: Forme,
    readonly signature: string,
    groupe: THREE.Object3D,
  ) {
    this.t = treillisDe(forme)!;
    const m = MATERIAUX[forme.materiau ?? 'bois'];
    const c = forme.dims.section / 100;
    const { A } = section(c);
    groupe.updateMatrixWorld();
    const v = new THREE.Vector3();
    this.positions = this.t.noeuds.map((n) => v.set(...n.p).applyMatrix4(groupe.matrixWorld).toArray() as V3);
    this.appuis = this.t.noeuds.map((n) => n.appui);
    this.actives = this.t.barres.map(() => true);
    this.EA = new Float64Array(this.t.barres.length).fill(m.E * A);
    this.masses = new Float64Array(this.t.noeuds.length);
    this.taux = new Float64Array(this.t.barres.length);
    this.t.barres.forEach((b) => {
      const L = Math.hypot(...([0, 1, 2].map((i) => this.positions[b.b][i] - this.positions[b.a][i]) as V3));
      this.caps.push(capacite(m, c, L));
      // Poids propre : la moitié de la barre sur chaque nœud.
      this.masses[b.a] += (m.rho * A * L) / 2;
      this.masses[b.b] += (m.rho * A * L) / 2;
    });
    this.recalculer();
  }

  recalculer(): void {
    this.calcul = new Calcul(this.positions, this.t.barres, this.actives, this.appuis, this.EA);
  }

  /** Où est le Marcheur sur un plancher ? Rend les nœuds porteurs et leurs parts, ou null. */
  appui(p: THREE.Vector3, inverse: THREE.Matrix4): { noeuds: number[]; parts: number[] } | null {
    const l = p.clone().applyMatrix4(inverse);
    for (const q of this.t.planchers) {
      const [n00, n10, n11, n01] = q.map((k) => this.t.noeuds[k].p);
      const x0 = Math.min(n00[0], n01[0]);
      const x1 = Math.max(n10[0], n11[0]);
      const z0 = Math.min(n00[2], n10[2]);
      const z1 = Math.max(n01[2], n11[2]);
      if (l.x < x0 - 1e-6 || l.x > x1 + 1e-6 || l.z < z0 - 1e-6 || l.z > z1 + 1e-6) continue;
      const s = (l.x - x0) / Math.max(1e-9, x1 - x0);
      const t = (l.z - z0) / Math.max(1e-9, z1 - z0);
      // Hauteur du plancher en ce point (interpolée) : il faut y être posé.
      const y = (1 - s) * (1 - t) * n00[1] + s * (1 - t) * n10[1] + s * t * n11[1] + (1 - s) * t * n01[1];
      if (Math.abs(l.y - y - 0.03) > 0.2) continue;
      return { noeuds: q, parts: [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t] };
    }
    return null;
  }
}

export class Chantier {
  readonly objet = new THREE.Group();
  private readonly traits = new TraitsVivants(16000);
  private readonly gravats = new TraitsVivants(2400);
  /** Le poids de chaque gravat, tant qu'il tombe (règle d'AXIOME : on voit les forces pendant qu'elles agissent). */
  readonly forcesGravats = new FlechesCorps(1, 700);
  private derniereImage = 0;
  private structures = new Map<string, Structure>();
  private debris: Debris[] = [];
  /** Voir les efforts (pointes, fissures, déformée). */
  efforts = true;
  /** Mode « couper une barre » (dans l'Atelier). */
  couper = false;
  etiquettes: { cle: string; texte: string; point: THREE.Vector3; alpha?: number; gauche?: boolean }[] = [];
  private annonce: (Note & { reste: number }) | null = null;
  private majTexte = 0;

  constructor(
    private readonly atelier: {
      formes: Forme[];
      groupeDe(id: string): THREE.Group | null;
      selectionnee: Forme | null;
    },
    private readonly monde: Monde,
    private readonly corps: Controleur,
    private readonly recueil: Recueil,
  ) {
    this.objet.name = 'chantier';
    this.objet.add(this.traits.objet, this.gravats.objet, this.forcesGravats.objet);
  }

  /** La structure (si c'en est une) et son dernier bilan. */
  bilan(id: string): Bilan | null {
    return this.structures.get(id)?.bilan ?? null;
  }

  /** Barres restantes, total et effondrement d'une structure (pour les défis, étape 7). */
  compte(id: string): { actives: number; total: number; effondree: boolean } | null {
    const s = this.structures.get(id);
    if (!s) return null;
    return { actives: s.actives.filter(Boolean).length, total: s.actives.length, effondree: s.effondree };
  }

  /** Reconstruit une structure intacte. */
  reparer(id: string): void {
    this.structures.delete(id);
    this.debris = [];
    this.forcesGravats.vider();
  }

  /** Retire une barre (coupée à la main). */
  retirer(id: string, i: number): void {
    const s = this.structures.get(id);
    if (!s || !s.actives[i]) return;
    this.rompre(s, i, null);
  }

  /** Une image : calcul, ruptures, gravats (d : temps de la simulation, 0 en pause). */
  avancer(d: number): void {
    const vus = new Set<string>();
    for (const f of this.atelier.formes) {
      if (!estStructure(f.type)) continue;
      const g = this.atelier.groupeDe(f.id);
      if (!g) continue;
      vus.add(f.id);
      const sig = JSON.stringify([f.dims, f.materiau, f.position, f.rotation]);
      let s = this.structures.get(f.id);
      if (!s || s.signature !== sig) {
        s = new Structure(f, sig, g);
        this.structures.set(f.id, s);
      }
      this.calculer(s, g, d);
      // Un tablier effondré ne porte plus : le Marcheur et les billes tombent.
      g.visible = !s.effondree;
      g.traverse((o) => {
        if (o.userData.selectionnable) o.visible = !s.effondree;
      });
    }
    for (const id of this.structures.keys()) if (!vus.has(id)) this.structures.delete(id);
    if (d > 0) this.tomber(d);
    if (this.annonce && d > 0) {
      this.annonce.reste -= d;
      if (this.annonce.reste <= 0) this.annonce = null;
    }
  }

  private calculer(s: Structure, g: THREE.Object3D, d: number): void {
    const nn = s.t.noeuds.length;
    if (s.effondree) {
      s.bilan = { ...(s.bilan ?? vide()), effondree: true, stable: false, ruptures: s.ruptures };
      return;
    }
    if (!s.calcul.stable) {
      this.effondrer(s);
      return;
    }
    const F = new Float64Array(nn * 3);
    // Le lieu (étape 5) : pesanteur et poussées prises au centre de la structure.
    const centre = new THREE.Vector3();
    s.positions.forEach((p) => centre.add(new THREE.Vector3(...p)));
    centre.divideScalar(nn);
    const lieu = this.recueil.milieu(centre, new THREE.Vector3());
    let poidsPropre = 0;
    for (let k = 0; k < nn; k++) {
      F[k * 3] += s.masses[k] * lieu.a.x;
      F[k * 3 + 1] += s.masses[k] * (lieu.a.y - lieu.g);
      F[k * 3 + 2] += s.masses[k] * lieu.a.z;
      poidsPropre += s.masses[k] * lieu.g;
    }
    // Le Marcheur, s'il est posé sur un plancher : son poids se partage entre les nœuds voisins.
    const c = this.corps;
    const appui = c.auSol ? s.appui(c.position, g.matrixWorld.clone().invert()) : null;
    const avant = s.porte;
    s.porte = !!appui;
    const Pm = MASSE * c.gApparent;
    if (appui) appui.noeuds.forEach((k, i) => (F[k * 3 + 1] -= Pm * appui.parts[i]));
    const charge = s.forme.dims.charge * 1000;
    for (const k of s.t.pointCharge) F[k * 3 + 1] -= charge / s.t.pointCharge.length;

    const r = (s.resultat = s.calcul.resoudre(F));
    let iMax = -1;
    let tMax = 0;
    let Nmax = 0;
    s.t.barres.forEach((_, i) => {
      if (!s.actives[i]) return;
      s.taux[i] = taux(r.N[i], s.caps[i]);
      if (s.taux[i] > tMax) {
        tMax = s.taux[i];
        iMax = i;
      }
      Nmax = Math.max(Nmax, Math.abs(r.N[i]));
    });
    let reactions = 0;
    let umax = 0;
    for (let k = 0; k < nn; k++) {
      if (s.appuis[k]) reactions += r.reactions[k * 3 + 1];
      umax = Math.max(umax, Math.hypot(r.u[k * 3], r.u[k * 3 + 1], r.u[k * 3 + 2]));
    }
    const taille = Math.max(s.forme.dims.portee ?? 0, s.forme.dims.hauteur ?? 0, 2);
    s.bilan = {
      stable: true, effondree: false, ruptures: s.ruptures,
      poidsPropre, marcheur: appui ? Pm : 0, charge, reactions,
      iMax, Nmax: iMax >= 0 ? r.N[iMax] : 0, tauxMax: tMax,
      role: iMax >= 0 ? ROLES[s.t.barres[iMax].role] : '', limite: iMax >= 0 ? s.caps[iMax].limite : 'flambement',
      exageration: umax > 1e-9 ? Math.min(3000, Math.max(1, (0.012 * taille) / umax)) : 1,
      fleche: umax,
    };
    void Nmax;

    if (s.porte && !avant && tMax <= 1) {
      const n = NOMS[s.forme.type];
      this.annoncer({
        id: 'loi', titre: `${n.le} porte son poids`,
        texte: `Son poids (${kN(Pm)}) descend de barre en barre jusqu’aux appuis, qui le renvoient : ΣR = ΣP. Les pointes vers l’extérieur : barre tirée ; vers l’intérieur : barre poussée.`,
        fleches: [],
      }, 4.5, s);
    }
    // Au-delà de sa limite, la barre la plus chargée casse ; les autres reprennent son effort (un instant après, pour qu'on le voie).
    s.delai -= d;
    if (tMax > 1 && s.delai <= 0 && d > 0) this.rompre(s, iMax, modeDeRupture(r.N[iMax], s.caps[iMax]));
  }

  private annoncer(n: Note, duree: number, s?: Structure): void {
    this.annonce = { ...n, reste: duree };
    if (s) this.chiffresDe = s;
  }
  private chiffresDe: Structure | null = null;

  private rompre(s: Structure, i: number, mode: Rupture | null): void {
    const N = s.resultat?.N[i] ?? 0;
    const cap = s.caps[i];
    s.actives[i] = false;
    s.ruptures += 1;
    s.delai = 0.18;
    const b = s.t.barres[i];
    const a = new THREE.Vector3(...s.positions[b.a]);
    const c = new THREE.Vector3(...s.positions[b.b]);
    const milieu = a.clone().add(c).multiplyScalar(0.5);
    // Elle casse en deux morceaux qui tombent.
    const elan = () => new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.6, (Math.random() - 0.5) * 0.8);
    const e1 = elan();
    const e2 = elan();
    this.debris.push({ a: a.clone(), b: milieu.clone(), va: e1.clone(), vb: e1.clone().add(elan().multiplyScalar(0.5)), pose: [false, false] });
    this.debris.push({ a: milieu.clone(), b: c.clone(), va: e2.clone().add(elan().multiplyScalar(0.5)), vb: e2.clone(), pose: [false, false] });
    s.recalculer();
    const n = NOMS[s.forme.type];
    if (mode === null) {
      this.annoncer({ id: 'loi', titre: 'Une barre retirée', texte: s.calcul.stable ? 'Les autres barres reprennent son effort : la structure est redondante (hyperstatique).' : 'Il manque un triangle : plus rien ne tient cette partie.', fleches: [] }, 4, s);
    } else if (mode === 'traction') {
      this.annoncer({ id: 'loi', titre: 'Rupture en traction', texte: `Une ${ROLES[b.role]} tirée à ${kN(N)} a dépassé sa résistance f A = ${kN(cap.traction)}. Les autres barres reprennent son effort…`, fleches: [] }, 4.5, s);
    } else if (mode === 'flambement') {
      this.annoncer({ id: 'loi', titre: 'Rupture par flambement', texte: `Une ${ROLES[b.role]} comprimée à ${kN(-N)} a dépassé sa charge critique F = π² E I / L² = ${kN(cap.euler)} : elle s’est courbée, puis a cédé.`, fleches: [] }, 4.5, s);
    } else {
      this.annoncer({ id: 'loi', titre: 'Écrasement', texte: `Une ${ROLES[b.role]} comprimée à ${kN(-N)} s’est écrasée (f A = ${kN(cap.compression)}).`, fleches: [] }, 4.5, s);
    }
    void n;
  }

  private effondrer(s: Structure): void {
    s.effondree = true;
    s.t.barres.forEach((b, i) => {
      if (!s.actives[i]) return;
      s.actives[i] = false;
      const v = new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3);
      this.debris.push({ a: new THREE.Vector3(...s.positions[b.a]), b: new THREE.Vector3(...s.positions[b.b]), va: v.clone(), vb: v.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)), pose: [false, false] });
    });
    if (this.debris.length > 1200) this.debris.splice(0, this.debris.length - 1200);
    const n = NOMS[s.forme.type];
    this.annoncer({ id: 'loi', titre: 'Effondrement', texte: `${n.le} n’est plus triangulé${n.le.startsWith('La') ? 'e' : ''} : c’est un mécanisme, plus rien ne retient ses nœuds. Tout tombe. (Réparer : dans l’Atelier, choisis la structure.)`, fleches: [] }, 6, s);
    s.bilan = { ...(s.bilan ?? vide()), effondree: true, stable: false, ruptures: s.ruptures };
  }

  /** Les gravats tombent jusqu'au sol (pesanteur du lieu). */
  private tomber(d: number): void {
    const bas = new THREE.Vector3(0, -1, 0);
    for (const x of this.debris) {
      for (const [k, p, v] of [[0, x.a, x.va], [1, x.b, x.vb]] as const) {
        if (x.pose[k]) continue;
        const g = this.recueil.milieu(p, v).g;
        const y0 = p.y;
        v.y -= g * d;
        p.addScaledVector(v, d);
        const sol = this.monde.sonder(new THREE.Vector3(p.x, y0 + 0.05, p.z), bas, 200);
        if (sol && sol.point.y >= p.y) {
          p.y = sol.point.y + 0.02;
          v.set(0, 0, 0);
          x.pose[k] = true;
        } else if (p.y < -60) {
          x.pose[k] = true;
        }
      }
    }
  }

  /** La note du moment (rupture, effondrement, « il porte son poids »), pour le bandeau. */
  note(): Note | null {
    const a = this.annonce;
    if (!a) return null;
    const s = this.chiffresDe;
    const b = s?.bilan;
    const chiffres = b && b.stable && b.iMax >= 0
      ? `barre la plus chargée : ${b.role}, ${kN(Math.abs(b.Nmax))} (${b.Nmax >= 0 ? 'traction' : 'compression'}) · ${pct(b.tauxMax)} de ce qu’elle peut porter`
      : undefined;
    return { id: a.id, titre: a.titre, texte: a.texte, chiffres, fleches: [] };
  }

  /** Une barre de la structure choisie sous le pointeur (écran), pour la couper. */
  barreSous(id: string, x: number, y: number, camera: THREE.Camera, largeur: number, hauteur: number): number | null {
    const s = this.structures.get(id);
    if (!s || s.effondree) return null;
    let meilleur: number | null = null;
    let dMin = 16;
    const ecran = (p: V3) => {
      const v = new THREE.Vector3(...p).project(camera);
      return { x: ((v.x + 1) / 2) * largeur, y: ((1 - v.y) / 2) * hauteur, z: v.z };
    };
    s.t.barres.forEach((b, i) => {
      if (!s.actives[i]) return;
      const a = ecran(s.positions[b.a]);
      const c = ecran(s.positions[b.b]);
      if (a.z > 1 || c.z > 1) return;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
      const dd = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
      if (dd < dMin) {
        dMin = dd;
        meilleur = i;
      }
    });
    return meilleur;
  }

  /** Barres (déformées), pointes d'effort, fissures, flambement, gravats ; une étiquette par structure. */
  dessiner(camera: THREE.Camera, voirForces = true): void {
    const t = this.traits;
    t.vider();
    this.etiquettes = [];
    const vue = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
    for (const [id, s] of this.structures) {
      if (s.effondree) continue;
      const r = s.resultat;
      const b0 = s.bilan;
      const k = this.efforts && b0 ? b0.exageration : 0;
      const pos = s.positions.map((p, n) => new THREE.Vector3(p[0] + (r ? r.u[n * 3] * k : 0), p[1] + (r ? r.u[n * 3 + 1] * k : 0), p[2] + (r ? r.u[n * 3 + 2] * k : 0)));
      const Nmax = b0 && r ? Math.max(1, ...s.t.barres.map((_, i) => (s.actives[i] ? Math.abs(r.N[i]) : 0))) : 1;
      s.t.barres.forEach((b, i) => {
        if (!s.actives[i]) return;
        const a = pos[b.a];
        const c = pos[b.b];
        const N = r?.N[i] ?? 0;
        const tx = s.taux[i];
        const L = a.distanceTo(c);
        const e = c.clone().sub(a).divideScalar(Math.max(1e-9, L));
        let cote = new THREE.Vector3().crossVectors(e, vue);
        if (cote.lengthSq() < 1e-6) cote = new THREE.Vector3(1, 0, 0);
        cote.normalize();
        // Une barre comprimée qui approche de son flambement se courbe.
        const courbe = this.efforts && N < 0 && s.caps[i].limite === 'flambement' && tx > 0.5 ? L * 0.05 * ((tx - 0.5) / 0.5) ** 2 : 0;
        if (courbe > 1e-4) {
          const pli = new THREE.Vector3().crossVectors(e, Math.abs(e.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
          let prec = a;
          for (let j = 1; j <= 8; j++) {
            const q = a.clone().addScaledVector(e, (L * j) / 8).addScaledVector(pli, Math.sin((Math.PI * j) / 8) * courbe);
            t.segment(prec, q);
            prec = q;
          }
        } else t.segment(a, c);
        if (!this.efforts || !r) return;
        // Pointes d'effort : vers l'extérieur, tirée ; vers l'intérieur, poussée.
        const part = Math.abs(N) / Nmax;
        if (part > 0.12 && Math.abs(N) > 2) {
          const taillePointe = Math.min(L * 0.18, 0.05 + 0.12 * part);
          const pointe = (q: THREE.Vector3, dir: THREE.Vector3) => {
            const base = q.clone().addScaledVector(dir, -taillePointe);
            t.segment(q, base.clone().addScaledVector(cote, taillePointe * 0.5));
            t.segment(q, base.clone().addScaledVector(cote, -taillePointe * 0.5));
          };
          const marge = L * 0.1;
          if (N > 0) {
            pointe(a.clone().addScaledVector(e, marge), e.clone().negate());
            pointe(c.clone().addScaledVector(e, -marge), e);
          } else {
            pointe(a.clone().addScaledVector(e, marge + taillePointe), e);
            pointe(c.clone().addScaledVector(e, -marge - taillePointe), e.clone().negate());
          }
        }
        // Fissures : une barre au-delà de 70 % de ce qu'elle peut porter se marque de zigzags, de plus en plus nombreux.
        if (tx > 0.7) {
          const nb = tx > 0.95 ? 3 : tx > 0.85 ? 2 : 1;
          for (let z = 0; z < nb; z++) {
            const m = a.clone().addScaledVector(e, L * (0.5 + (z - (nb - 1) / 2) * 0.12));
            const h = Math.min(0.06, L * 0.05);
            const p1 = m.clone().addScaledVector(e, -h * 0.6).addScaledVector(cote, h);
            const p2 = m.clone().addScaledVector(cote, -h * 0.3);
            const p3 = m.clone().addScaledVector(e, h * 0.6).addScaledVector(cote, h * 0.4);
            const p4 = m.clone().addScaledVector(e, h * 0.9).addScaledVector(cote, -h);
            t.segment(p1, p2);
            t.segment(p2, p3);
            t.segment(p3, p4);
          }
        }
      });
      if (this.efforts && b0 && b0.iMax >= 0 && Math.abs(b0.Nmax) > 1) {
        const b = s.t.barres[b0.iMax];
        const m = pos[b.a].clone().add(pos[b.b]).multiplyScalar(0.5);
        this.etiquettes.push({ cle: `barre-${id}`, texte: `${b0.Nmax >= 0 ? '+' : '−'}${kN(Math.abs(b0.Nmax))} · ${pct(b0.tauxMax)}`, point: m });
      }
    }
    t.envoyer();
    const g = this.gravats;
    g.vider();
    for (const x of this.debris) g.segment(x.a, x.b);
    g.envoyer();

    // Un gravat qui tombe ne subit que son poids : une flèche P par morceau (les 200 derniers), nommée sur un seul.
    const maintenant = performance.now();
    const dt = this.derniereImage ? Math.min(0.1, (maintenant - this.derniereImage) / 1000) : 1 / 60;
    this.derniereImage = maintenant;
    let nomme = false;
    const debut = Math.max(0, this.debris.length - 200);
    for (let i = debut; i < this.debris.length; i++) {
      const x = this.debris[i];
      if (x.pose[0] && x.pose[1]) continue;
      const m = x.a.clone().add(x.b).multiplyScalar(0.5);
      const P: ForceAffichee = { cle: 'P', nom: 'P = m g', a: new THREE.Vector3(0, -this.recueil.milieu(m, x.va).g, 0) };
      this.forcesGravats.corps(`g${i}`, m, 0.05, [P], { etiqueter: !nomme });
      nomme = true;
    }
    this.forcesGravats.dessiner(dt, camera, voirForces);
    for (const e of this.forcesGravats.etiquettes) this.etiquettes.push(e);
  }

  /** Le texte du panneau de la structure choisie (au plus quelques fois par seconde). */
  texte(id: string, maintenant: number): string | null {
    if (maintenant - this.majTexte < 200) return null;
    this.majTexte = maintenant;
    const b = this.bilan(id);
    if (!b) return '';
    if (b.effondree) return `<b>Effondrée</b> : il manquait un triangle (mécanisme) après ${b.ruptures} barre${b.ruptures > 1 ? 's' : ''} perdue${b.ruptures > 1 ? 's' : ''}. « Réparer » la reconstruit.`;
    const lignes = [
      `<b>${b.ruptures ? `Debout, ${b.ruptures} barre${b.ruptures > 1 ? 's' : ''} en moins` : 'Stable'}</b> · porte ${kN(b.poidsPropre + b.marcheur + b.charge)} (poids propre ${kN(b.poidsPropre)}${b.marcheur ? `, Marcheur ${kN(b.marcheur)}` : ''}${b.charge ? `, charge ${kN(b.charge)}` : ''})`,
      `Appuis : ΣR = ${kN(b.reactions)}`,
    ];
    if (b.iMax >= 0) {
      lignes.push(`Barre la plus chargée : ${b.role}, ${kN(Math.abs(b.Nmax))} en ${b.Nmax >= 0 ? 'traction' : 'compression'} · ${pct(b.tauxMax)} de sa limite${b.Nmax < 0 ? ` (${b.limite === 'flambement' ? 'flambement' : 'écrasement'})` : ''}`);
    }
    lignes.push(`Flèche réelle ${b.fleche < 0.01 ? `${(b.fleche * 1000).toFixed(2).replace('.', ',')} mm` : `${(b.fleche * 100).toFixed(1).replace('.', ',')} cm`} · déformée dessinée ×${Math.round(b.exageration)}`);
    return lignes.join('<br>');
  }
}

function vide(): Bilan {
  return { stable: false, effondree: false, ruptures: 0, poidsPropre: 0, marcheur: 0, charge: 0, reactions: 0, iMax: -1, Nmax: 0, tauxMax: 0, role: '', limite: 'flambement', exageration: 1, fleche: 0 };
}
