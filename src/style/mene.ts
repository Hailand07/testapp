import * as THREE from 'three';
import { EN_JOUE, FLOTTE, OUVRAGES, Prise, type Action, type Commandes, type Geste, type Lieu, type Posture } from '../marcheur/prise';
import { POING, allonge, depart, elan, FLECHE, hausse, type Coup, type Matiere, type Objet } from '../marcheur/objets';
import { armeAFeu, balle, CHARGE, fatigue, gerbe, NOMS_ARMES, recul, vitesse, type NomArme } from '../marcheur/tir';
import { Tirs } from '../marcheur/tirs';
import { recu, son } from '../univers/explosion';
import { Fracas } from './fracas';
import { Son } from './son';
import type { Chose, Choses, Endroit } from './choses';
import type { Porteur } from './porteur';
import { Feuille, PLANCHE, type Montree, type Presse } from './feuille';
import { Lisse } from './lisse';
import { clin, Gestes, type Assise, type Libre } from './gestes';
import { ADULTE, APPARENCES, personne, PERSONNES, type Etre, type Personne } from './marcheurs';
import { pictos, type Picto } from './pictos';
import { doux, type P3 } from './pliage';
import { portrait } from './portraits';
import type { Humanite } from './squelette';
import type { Monde } from './tissu';

/**
 * Un corps que l'on mène : ses commandes (clavier, souris, doigts, boutons ronds), ses gestes, ce qu'il tient, et l'œil qui le suit.
 * Rien ici ne connaît le terrain. Le terrain d'essai (`essai.ts`) et le monde (`univers/incarnation.ts`) s'en servent tel quel.
 * Trois états, jamais mélangés : le Marcheur (tout lui est permis), l'esprit (le regard part, le corps s'endort), l'humain (les lois s'appliquent à lui).
 */
/** Où les réglages du joueur sont gardés, sur son appareil. */
export const REGLAGES = 'axiome-prise-en-main-2';
const $ = (id: string) => document.getElementById(id)!;
export const vers = (a: number, b: number, dt: number, v: number) => a + (b - a) * (1 - Math.exp(-dt * v));
const HAUT = new THREE.Vector3(0, 1, 0);
const CALME = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export type Etat = 'marcheur' | 'esprit' | 'humain';

/** Ce que le corps rencontre, et ce que ses gestes font autour de lui : le terrain d'essai et le monde répondent chacun à leur façon. */
export abstract class Mene {
  /** On mène le corps : le clavier, la souris et les doigts lui parlent. */
  actif = false;
  readonly prise = new Prise('marcheur', 1);
  readonly gestes: Gestes;
  etat: Etat = 'marcheur';
  personne: Personne = 'homme';
  /** Première personne, ou troisième. */
  premiere = false;
  regard = { lacet: 0, leve: -0.08 };
  recul = 3.2;
  readonly esprit = new THREE.Vector3();
  readonly groupe = new THREE.Group();
  private corps = new Map<string, { f: Montree; e: Etre }>();
  protected apparence = 0;
  protected mue = 1;
  protected avant: string | null = null;
  protected t = 0;
  protected legere = false;
  protected main = 0;
  abstract readonly choses: Choses;
  protected abstract readonly lieu: Lieu;
  protected abstract readonly endroit: Endroit;
  /** Depuis combien de temps le bouton d'attaque est tenu ; −1 : il ne l'est pas. */
  private presse = -1;
  // --- L'arme à feu : la détente est tenue, un coup est demandé, et le temps avant le prochain (s) ---
  private detente = false; private veut = false; private repos = 0; private tires = 0;
  readonly tirs = new Tirs();
  readonly fracas: Fracas; readonly bruits = new Son();
  /** Part de l'air d'ici qui porte le son (1 : au niveau de la mer ; 0 : le vide). */
  protected get porteSon(): number { return 1; }
  /** Les explosions dont le bruit n'est pas encore arrivé (s, puis force). */
  private ondes: { t: number; force: number; energie: number; d: number }[] = [];
  private serre = 0; /** L'œil ne se rapproche pas quand il vise (comparer deux corps). */ protected fixe = false;
  /** Les armes de l'atelier, là où le lieu en donne. */
  protected porteur: Porteur | null = null;
  private get arme(): boolean { return !!this.porteur?.enMain; }
  private touches = new Set<string>();
  private manche = { id: -1, x: 0, y: 0, dx: 0, dy: 0, t: 0 };
  private vue = { id: -1, x: 0, y: 0, bouge: 0 };
  /** Deux doigts qui se pincent : l'œil s'approche ou s'éloigne, rien d'autre. */
  private pince: { id: number; x: number; y: number } | null = null;
  /** Un appui plus bref qu'une image compte quand même : il attend d'être lu. */
  private bref = false;
  private tenus = { sauter: false, descendre: false, garde: false };
  /** Où est l'œil, dans le repère du corps mené. */
  readonly place = new THREE.Vector3();
  private oeil = new THREE.Vector3();
  protected fondu = 1;
  protected depart = new THREE.Vector3();
  private bouge = false;
  protected picto: (n: Picto) => string;

  // --- La conduite (VISION §7 quinquies) ---
  /** Ce que le joueur règle : la vivacité du regard, et de quel côté de l'épaule l'œil se tient (−1 à 1). */
  readonly reglages = { regard: 1, cote: 1 };
  /** La distance choisie (m) : l'œil y revient toujours. */
  private distance = 3.2; private epauleChoisie = 1;
  /** Tenu en hauteur, l'écran est étroit : l'œil se place dans son dos et plus loin, sinon le manche couvre le corps. */
  private placer(): void { const debout = innerHeight > innerWidth; this.reglages.cote = debout ? 0 : this.epauleChoisie; this.recul = this.distance * (debout ? 1.5 : 1); }
  /** Ce que le joueur a réglé reste sur son appareil, le même partout. */
  private lireReglages(): void {
    const n = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
    try { const m = JSON.parse(localStorage.getItem(REGLAGES) ?? '{}') as Record<string, unknown>; this.reglages.regard = n(m['r-regard'], 0.3, 2, 1); this.distance = n(m['r-loin'], 1.8, 7, 3.2); this.epauleChoisie = n(m['r-cote'], -1, 1, 1); } catch { /* rien de gardé */ }
    this.placer();
  }
  private garderReglages(): void { this.placer(); try { localStorage.setItem(REGLAGES, JSON.stringify({ 'r-regard': this.reglages.regard, 'r-loin': this.distance, 'r-cote': this.epauleChoisie })); } catch { /* tant pis */ } }
  /** Le pouce a passé le bord du manche : il court. Dans le cercle, il ne fait que marcher. */
  private lancee = false; private file = { lacet: 0, leve: 0 };
  /** De la course du pouce à l'allure : rien au centre, un pas de flânerie sur la première moitié, puis le pas vif. */
  private pousseDe(n: number): number { const s = Math.max(0, (n - 0.12) / 0.88); return s <= 0 ? 0 : 0.2 + 0.8 * s ** 1.6; }
  /** Regarder ailleurs sans que le corps se tourne : de combien l'œil s'est écarté (rad, sans repasser par zéro), et où il regardait avant. */
  private libre = { oui: false, ecart: 0, leve: 0 };
  regarderLibre(oui: boolean): void {
    const l = this.libre; if (oui === l.oui) return;
    if (oui) { if (Math.abs(l.ecart) < 0.02) l.leve = this.regard.leve; } else l.ecart = Math.atan2(Math.sin(l.ecart), Math.cos(l.ecart));
    l.oui = oui; $('b-regard').setAttribute('aria-pressed', String(oui));
  }
  /** Vers où va le corps : là où l'on regarde, sauf quand l'œil est libre. */
  protected get route(): number { return this.regard.lacet - this.libre.ecart; }
  /** Où vont sa tête et ses yeux : ils suivent l'œil libre autant qu'un cou le permet, et restent du côté où l'on s'est tourné. */
  protected visage(): { lacet: number; leve: number } {
    const p = this.prise, e = Math.atan2(Math.sin(this.route - p.cap), Math.cos(this.route - p.cap)) + this.libre.ecart;
    return { lacet: p.cap + Math.min(1.3, Math.max(-1.3, e)), leve: this.regard.leve };
  }
  protected dtVue = 0;
  /** L'œil traîne un peu derrière le corps. */
  protected get retard(): boolean { return true; }
  /** Le regard garde un rien de son élan ; l'œil libre, relâché, revient devant. */
  private filer(dt: number): void {
    const f = this.file, L = this.libre, k = 1 - Math.exp(-dt * (L.oui ? 15 : 30)), v = this.regard; let [l, h] = [f.lacet * k, f.leve * k];
    f.lacet -= l; f.leve -= h;
    if (L.oui) {
      // De derrière, l'œil fait le tour sans butée ; par ses yeux, le cou s'arrête, en ralentissant.
      const max = this.premiere ? 2.3 : 1e3; if (this.premiere && l * L.ecart > 0) l *= Math.max(0, 1 - (Math.abs(L.ecart) / max) ** 4);
      const avant = L.ecart; L.ecart = Math.min(max, Math.max(-max, L.ecart + l)); l = L.ecart - avant;
    } else if (L.ecart) {
      const r = Math.abs(L.ecart) < 0.003 ? L.ecart : L.ecart * (1 - Math.exp(-dt * 11)); L.ecart -= r; l -= r; h += (L.leve - v.leve) * (1 - Math.exp(-dt * 11));
    }
    v.lacet += l; v.leve = Math.min(this.premiere ? 1.4 : 1.05, Math.max(this.premiere ? -1.4 : -1.25, v.leve + h));
  }

  constructor(protected humanite: Humanite, protected toile: HTMLCanvasElement, private presseDe: Presse = PLANCHE) {
    this.picto = pictos(humanite);
    const { clips } = humanite.mv; this.prise.courbes = { quart: clips.quart_g.courbe!, demi: clips.demi_g.courbe!, freine: clips.freine_g.courbe!, freineDuree: clips.freine_g.duree };
    this.gestes = new Gestes(humanite.mv, humanite.corps.marcheur); this.fracas = new Fracas(this.groupe);
  }

  // --- Ce que chaque lieu décide ---
  /** Le sol seul, sans les murs. */
  protected abstract fond(x: number, z: number): number;
  protected abstract vent(x: number, z: number): P3;
  /** L'œil : sa place, sa direction, son ouverture (degrés), et la distance en deçà de laquelle rien ne se montre (m). */
  protected abstract cadrer(oeil: THREE.Vector3, devant: THREE.Vector3, fov: number, pres: number, dt: number): void;
  /** Quelqu'un est assez près pour comprendre un geste. */
  protected get voisin(): boolean { return false; }
  protected saluer(): void { /* personne ne répond */ }
  protected coupPorte(_ux: number, _uz: number): void { /* rien d'autre ne bouge */ }
  protected dire(_titre: string, _phrase: string): void { /* le lieu n'a pas de cartouche */ }
  protected vivre(_dt: number): void { /* rien d'autre ne vit ici */ }
  protected bouger(_dt: number, _c: Commandes): void { /* l'esprit bouge ailleurs */ }
  /** Allongé, le corps suit la pente ; `k` : 0 debout, 1 couché. */
  protected coucher(_corps: THREE.Object3D, _k: number): void { /* le terrain d'essai est presque plat */ }
  /** Le regard tourne autant de fois moins vite que l'image est grossie. */
  private get grossi(): number { const M = this.porteur; return M?.arme ? (M.lunette > 0.5 ? 0.22 : 1 - 0.35 * M.mire) : 1; }
  protected mener(c: Commandes): Commandes { return c; }
  /** Un humain redevient-il le Marcheur ici et maintenant ? Sur le terrain d'essai, toujours ; dans le monde, en dormant ou en mourant. */
  protected get libere(): boolean { return true; }
  /** Il ne se commande plus : évanoui, ou mort. */
  protected get inerte(): boolean { return false; }
  /** Il se baisse pour autre chose que l'objet posé là. */
  protected get voulu(): boolean { return false; }
  /** Un geste qui n'est pas un coup vient d'avoir son effet. */
  protected agi(_a: Geste): void { /* rien à prendre ici */ }
  /** Son sac s'ouvre : on y lit ce qu'il porte. */
  protected ouvrirSac(): void { /* pas de sac ici */ }
  /** Le Marcheur, une arme à feu en main : les quatre sont à portée de doigt. */
  protected rapide(i: number): void { if (this.etat === 'marcheur' && this.choses.objet?.tir && NOMS_ARMES[i]) this.naitreArme(NOMS_ARMES[i]); }
  private choixLu = '';
  /** La place des armes sert aussi aux choses de l'humain : on la lui rend. */
  protected rendreRapides(): void { /* ici, personne d'autre ne s'en sert */ }
  private montrerChoix(): void {
    const tir = this.etat === 'marcheur' && !this.inerte && !!this.choses.objet?.tir, lu = tir ? this.choses.objet!.nom : ''; if (lu === this.choixLu) return;
    this.choixLu = lu; const ou = $('rapides'); ou.hidden = !tir; ou.innerHTML = '';
    if (!tir) return this.rendreRapides();
    NOMS_ARMES.forEach((q, i) => { const o = armeAFeu(q, 'acier'), b = document.createElement('button'); b.type = 'button'; b.className = 'rond'; b.title = `${o.nom[0].toUpperCase()}${o.nom.slice(1)} (${i + 1})`; b.setAttribute('aria-label', o.nom); b.setAttribute('aria-pressed', String(o.nom === lu)); b.innerHTML = this.picto(this.pictoDe(o)); b.onclick = () => { this.rapide(i); b.blur(); }; ou.append(b); });
  }
  /** Un choc secoue l'œil un instant (0 à 1). */
  protected heurtee = 0;
  /** Il a un sac. */
  protected get sacVu(): boolean { return false; }
  /** Ce que rencontre l'œil : 0 rien, 1 une branche au-delà de laquelle on voit, 2 ce qui cache. */
  /** L'œil dans la lunette : tout s'éteint, puis le rond s'ouvre. */
  private rond(k: number): void { const e = $('lunette'); e.hidden = k <= 0; if (k > 0) { e.style.opacity = String(Math.min(1, 2 * k)); e.style.setProperty('--ouvre', String(Math.max(0, 2 * k - 1))); } }
  protected bouche(x: number, y: number, z: number): 0 | 1 | 2 | 3 { return this.lieu.sol(x, z) - this.prise.y > 500 && y < this.prise.y + 6 ? 1 : 0; }
  /** Ce que le lieu offre quand rien n'est à prendre : boire, par exemple. */
  protected get offre(): { picto: Picto; nom: string; /** Passe avant un objet à terre. */ avant?: boolean; faire: () => void } | null { return null; }

  // --- Changer d'état ---
  protected lacher(): void { this.touches.clear(); this.bref = false; this.tenus = { sauter: false, descendre: false, garde: false }; this.vue.id = -1; this.pince = null; this.presse = -1; this.detente = this.veut = false; this.prise.renoncer(); this.rendreManche(); if (this.libre.oui) this.regarderLibre(false); }
  protected get nomCorps(): string { return this.prise.forme === 'humain' ? this.personne : APPARENCES[this.apparence].nom; }
  /** Une mue : l'ancien corps se replie facette par facette, le nouveau se déplie à la même place. */
  protected muer(avant: string): void {
    const { e } = this.etre(this.nomCorps);
    this.prise.taille = e.haut / ADULTE;
    if (avant !== this.nomCorps) { this.avant = avant; this.mue = 0; }
  }
  vetir(i: number): void { const a = this.nomCorps; this.apparence = i; this.muer(a); this.ecrire(); }
  devenir(p: Personne): void {
    if (this.etat !== 'marcheur') return;
    const a = this.nomCorps;
    this.personne = p; this.etat = 'humain'; this.legere = false;
    this.prise.changer('humain', PERSONNES[p].haut / ADULTE);
    this.muer(a); this.ecrire();
  }
  redevenir(): void {
    if (this.etat !== 'humain' || !this.libere) return;
    const a = this.nomCorps;
    this.etat = 'marcheur'; this.prise.changer('marcheur', 1); this.muer(a); this.ecrire();
  }
  /** Quitter le corps : le regard part, le corps s'effondre. Y revenir le réveille. */
  quitter(): void {
    if (this.etat === 'humain') return;
    this.depart.copy(this.place); this.fondu = 0;
    if (this.etat === 'esprit') { this.etat = 'marcheur'; this.penche = this.leveAvant; }
    else { this.etat = 'esprit'; this.partir(); if (this.prise.milieu === 'vol') this.prise.milieu = 'air'; }
    this.ecrire();
  }
  /** Le regard s'élève en arrière du corps : la première chose qu'il voit, c'est lui qui tombe. */
  private partir(): void {
    const { lacet: l } = this.regard;
    this.esprit.set(this.prise.x - Math.cos(l) * 4.6, this.prise.y + 3.1, this.prise.z + Math.sin(l) * 4.6);
    this.leveAvant = this.regard.leve;
    this.penche = -0.48;
  }
  private penche: number | null = null;
  private leveAvant = 0;
  pesanteur(): void { if (this.etat !== 'marcheur') return; this.legere = !this.legere; this.main = 1.6; this.ecrire(); }
  /** S'asseoir et s'allonger ne sont pas des boutons : un siège, de l'eau à boire ou un lit les demandent. */
  posture(p: Posture, assise: Assise = 'prie'): void {
    if (this.etat === 'esprit' || this.inerte) return;
    if (p === 'assis') this.gestes.assise = assise;
    this.prise.prendre(p); this.ecrire();
  }
  private lever(): void { this.prise.posture = 'debout'; this.ecrire(); }
  /** Il ne touche pas le sol : on monte et on descend au lieu de sauter et de s'asseoir. */
  private get flotte(): boolean { return this.etat === 'esprit' || this.prise.milieu === 'eau' || this.prise.milieu === 'vol'; }
  /** Un geste pour les autres : ceux qui le voient de près répondent à un salut. */
  geste(l: Libre): void {
    if (this.etat === 'esprit' || this.inerte || this.prise.milieu !== 'sol') return;
    this.prise.posture = 'debout';
    this.gestes.faire(l);
    if (l === 'salue') this.saluer();
  }
  changerVue(): void { this.premiere = !this.premiere; this.depart.copy(this.place); this.fondu = 0; this.ecrire(); }
  /** Le bouton « agir » : prendre ce qui est à portée ; sinon, poser ce que l'on tient. */
  prendreOuPoser(): void {
    if (this.etat === 'esprit' || this.inerte) return;
    const { offre } = this;
    if (offre?.avant) offre.faire();
    else if (this.choses.aPortee(this.prise)) this.prise.agir('ramasser');
    else if (offre) offre.faire();
    else if (this.choses.tenu) this.prise.agir('poser');
  }
  /** Le bouton d'attaque s'enfonce : ce qui se lance ou se tire se vise tout de suite ; le reste attend de voir si l'on tient l'appui. */
  appuyer(doigt = false): void {
    if (this.etat === 'esprit' || this.inerte || this.presse >= 0) return;
    if (this.arme) { this.porteur!.appuyer(); return; }
    const { coup } = this.choses;
    // Une arme à feu : à la souris, le coup part tout de suite ; au doigt, tenir vise et lâcher tire.
    if (coup === 'feu') { this.detente = true; this.veut = !doigt || !!this.choses.objet!.tir!.rafale; return; }
    if (coup === 'lancer' || coup === 'tirer') this.prise.viser(coup); else this.presse = 0;
  }
  relever(): void {
    if (this.porteur?.detente) { this.porteur.relacher(); return; }
    if (this.detente) { this.detente = false; if (!this.choses.objet?.tir?.rafale && this.auDoigt) this.veut = true; this.auDoigt = false; return; }
    if (this.presse >= 0) { this.presse = -1; if (!this.enchaine) this.prise.agir(this.choses.coup); this.enchaine = false; } else this.prise.lacher();
  }
  /** Le clic droit : viser avec une arme, se protéger sans. */
  private garder(oui: boolean): void { if (this.arme) { this.porteur!.epaule = oui; this.tenus.garde = false; } else this.tenus.garde = oui; }
  private enchaine = false; private auDoigt = false;
  /** Il vise avec une arme à feu : le bouton qui protège, avec elle, met en joue. */
  private get epaule(): boolean { return this.choses.coup === 'feu' && (this.tenus.garde || this.touches.has('KeyQ')); }
  private tenirArme(dt: number): void {
    if (this.porteur?.occupe) return;
    this.repos = Math.max(0, this.repos - dt);
    const c = this.choses.tenu, t = c?.o.tir, p = this.prise;
    if (!c || !t || this.etat === 'esprit' || this.inerte || p.milieu === 'eau') { this.detente = this.veut = false; if (p.vise?.quoi === 'feu') p.renoncer(); return; }
    this.gestes.longue = c.o.longueur > 0.5; this.gestes.appui = 0.38 * c.o.longueur;
    const joue = this.epaule || this.detente || this.veut;
    if (joue && !p.vise) p.viser('feu');
    if (!joue && p.vise?.quoi === 'feu') { p.vise = null; p.joue = EN_JOUE; }
    if (p.vise?.quoi === 'feu' && p.vise.pret >= 1 && this.repos <= 0 && (this.veut || (t.rafale && this.detente))) this.tirer(c);
  }
  /** Le coup part : autant d'élan vers l'arrière que vers l'avant, et le canon s'use de ce qu'il a contenu. */
  private tirer(c: Chose): void {
    const t = c.o.tir!, p = this.prise; this.veut = false;
    if (!c.coups) { this.detente = false; this.recharger(); return; }
    const { angle, cap, v } = this.tir(), de = this.choses.bouche, d: P3 = [Math.cos(cap) * Math.cos(angle), Math.sin(angle), -Math.sin(cap) * Math.cos(angle)];
    c.coups--; this.repos = t.cadence; this.tires++; p.joue = EN_JOUE;
    c.usure += fatigue(t);
    if (c.usure >= 1) { this.choses.perdre(); this.detente = false; p.renoncer(); const l = 0.6 * c.o.longueur; this.eclater(de.x - d[0] * l, de.y - d[1] * l, de.z - d[2] * l, t.energie * 12); this.fendu(c.o); return; }
    // La bouche touche presque un mur : la balle part d'un peu plus en arrière, sans quoi elle naîtrait dedans.
    const dans = this.endroit.touche(de.x, de.y, de.z) !== null, o: P3 = dans ? [de.x - d[0] * c.o.longueur, de.y - d[1] * c.o.longueur, de.z - d[2] * c.o.longueur] : [de.x, de.y, de.z];
    const plomb = balle(t); for (const g of gerbe(t, angle, cap, this.tires)) this.tirs.partir(plomb, o, [g[0] * v, g[1] * v, g[2] * v]);
    this.fracas.coup([de.x, de.y, de.z], d, Math.cbrt(t.energie / 500)); this.bruits.coup(t.energie, this.porteSon);
    const r = recul(c.o, 70 * p.taille ** 3) * (this.etat === 'marcheur' ? 0.4 : 1);
    this.gestes.reculer(Math.min(1, 0.25 + 5 * r)); this.regard.leve = Math.min(1.45, this.regard.leve + 0.22 * r); this.regard.lacet += 0.12 * r * Math.sin(this.tires * 2.7);
    p.vx -= d[0] * r; p.vz -= d[2] * r; this.detonner(t.energie);
  }
  /** Remettre des coups dans l'arme. */
  recharger(): void {
    if (this.arme) { this.porteur!.recharger(); return; }
    const c = this.choses.tenu, t = c?.o.tir, p = this.prise; if (!c || !t || (c.coups ?? 0) >= t.coups || p.action || this.etat === 'esprit' || this.inerte) return;
    if (this.munitions(0) <= 0) { this.sansBalle(); return; }
    p.renoncer(); p.agir('recharger');
  }
  /** Combien de coups on peut encore y mettre ; `prend` : on les prend vraiment. Le Marcheur n'en manque jamais. */
  protected munitions(prend: number): number { return prend || 1; }
  protected sansBalle(): void { /* ici, on n'en manque pas */ }
  protected fendu(_o: Objet): void { this.dire('Le canon a éclaté.', 'Son métal ne supportait pas cette énergie.'); }
  /** Un coup de feu s'entend de loin. */
  protected detonner(_energie: number): void { /* personne ne l'entend */ }
  /** Une balle arrive. */
  protected impact(x: number, y: number, z: number, m: Matiere | 'corps', energie: number, o: Objet, vers: P3): void {
    for (const q of this.choses.charges(x, y, z, 0.3)) q.meche = 0;
    if (m !== 'corps') this.fracas.eclat([x, y, z], vers, m, Math.min(1, energie / 2500));
    this.endroit.heurte(x, y, z, m, energie, o);
  }
  /** Une explosion : ce qu'elle fait partout pareil. Chaque lieu y ajoute ce qu'il contient. */
  eclater(x: number, y: number, z: number, energie: number): void {
    const p = this.prise, d = Math.hypot(p.x - x, p.y + 1 - y, p.z - z);
    this.fracas.explosion([x, y, z], energie);
    this.choses.souffler(x, y, z, (l) => recu(energie, l));
    for (const c of this.choses.charges(x, y, z, 1.4 * Math.cbrt(energie / 4e6) * 2)) c.meche = Math.min(c.meche ?? 9, 0.06 + 0.03 * Math.hypot(c.p.x - x, c.p.z - z));
    // On la voit d'abord ; le choc arrive avec le son.
    this.ondes.push({ t: d / son(288), force: Math.min(1, (2.6 * Math.cbrt(energie / 4e6)) / (1 + 0.25 * d)), energie, d });
    this.ecrire();
  }
  /** Ses pouvoirs : une arme naît dans sa main, une autre à chaque appel ; une charge à lancer. */
  naitreArme(voulue?: NomArme): void {
    if (this.etat !== 'marcheur' || (voulue && this.choses.objet?.nom === armeAFeu(voulue, 'acier').nom)) return;
    const n = NOMS_ARMES.findIndex((q) => this.choses.objet?.tir && this.choses.objet.nom === armeAFeu(q, 'acier').nom), q: NomArme = voulue ?? NOMS_ARMES[(n + 1) % NOMS_ARMES.length], o = armeAFeu(q, 'acier');
    this.prise.renoncer(); if (n >= 0) this.choses.perdre(); else this.vider(); this.choses.fabriquer(o, this.prise); this.ecrire();
    this.annoncer(`${o.nom[0].toUpperCase()}${o.nom.slice(1)}.`, voulue ? '' : 'Les quatre armes sont en haut de l’écran : touche celle que tu veux.');
  }
  naitreCharge(): void {
    if (this.etat !== 'marcheur') return;
    this.prise.renoncer(); this.vider(); this.choses.fabriquer({ ...CHARGE }, this.prise); this.ecrire();
    this.annoncer('Une charge d’orage.', 'Tiens l’appui pour viser, lâche pour la lancer. Sa mèche brûle deux secondes et demie.');
  }
  /** Libère la main. */
  protected vider(): void { if (this.choses.tenu) this.choses.lacher(this.prise); }
  protected annoncer(titre: string, texte: string): void { this.dire(titre, texte); }
  private tenirAppui(dt: number): void {
    if (this.presse < 0) return;
    this.presse += dt;
    // Creuser est un long travail : l'appui tenu enchaîne les coups.
    if (this.choses.coup === 'creuser') { if (!this.prise.action && this.prise.agir('creuser')) this.enchaine = true; return; }
    const v = this.choses.visee;
    if (this.presse > 0.28 && v) { this.presse = -1; this.prise.viser(v); }
  }

  /** Une autre des apparences du Marcheur. */
  protected autreApparence(): void { this.vetir((this.apparence + 1) % APPARENCES.length); }

  // --- Les mains du joueur ---
  protected ecouter(): void {
    const auto = (f: () => void) => (e: Event) => { e.preventDefault(); f(); (e.currentTarget as HTMLElement).blur(); };
    const clic = (id: string, f: () => void) => { $(id).onclick = auto(f); };
    clic('b-vue', () => this.changerVue()); clic('b-prendre', () => this.prendreOuPoser()); clic('b-recharger', () => this.recharger()); clic('b-son', () => { this.bruits.basculer(); this.bruits.reveiller(); this.ecrire(); });
    for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => this.bruits.reveiller(), { passive: true });
    for (const [id, f] of [['b-fusil', () => this.naitreArme()], ['b-bombe', () => this.naitreCharge()]] as const) if (document.getElementById(id)) clic(id, () => { this.fermer(); f(); });
    clic('b-quitter', () => this.quitter()); clic('b-main', () => { this.pesanteur(); this.fermer(); }); clic('b-redevenir', () => this.redevenir());
    clic('b-rang', () => { this.fermer(); this.autreApparence(); });
    const volet = (b: string, v: string) => clic(b, () => { const x = $(v).hidden; this.fermer(); $(v).hidden = !x; $(b).setAttribute('aria-expanded', String(x)); });
    volet('b-posture', 'v-posture'); volet('b-pouvoirs', 'v-pouvoirs'); volet('b-aide', 'v-aide'); volet('b-menu', 'v-menu'); volet('b-sac', 'v-sac'); $('b-sac').addEventListener('click', () => this.ouvrirSac());
    clic('b-visages', () => { this.fermer(); $('v-visages').hidden = false; this.dessinerVisages(); });
    clic('b-oeil', () => this.changerVue());
    clic('b-poses', () => $('b-posture').click());
    clic('b-ramper', () => { if (this.prise.posture === 'ventre') this.lever(); else this.posture('ventre'); }); volet('b-reglages', 'v-reglages');
    // Au doigt, l'écran reste libre : l'aide ne s'ouvre que si on la demande.
    if (matchMedia('(pointer: coarse)').matches) this.fermer();
    clic('b-courir', () => { this.vite = !this.vite; this.ecrire(); });
    document.querySelectorAll<HTMLElement>('[data-fermer]').forEach((b) => { b.onclick = auto(() => this.fermer()); });
    // La vivacité du regard, la distance de l'œil, son épaule.
    this.lireReglages(); addEventListener('resize', () => this.placer());
    const champs = [['m-regard', () => this.reglages.regard, (v: number) => { this.reglages.regard = v; }], ['m-loin', () => this.distance, (v: number) => { this.distance = v; }], ['m-cote', () => this.epauleChoisie, (v: number) => { this.epauleChoisie = v; }]] as const;
    this.montrerReglages = () => { for (const [id, lire] of champs) ($(id) as HTMLInputElement).value = String(lire()); }; this.montrerReglages();
    for (const [id, , poser] of champs) $(id).oninput = () => { poser(+($(id) as HTMLInputElement).value); this.garderReglages(); };
    document.querySelectorAll<HTMLElement>('[data-geste]').forEach((b) => { b.onclick = auto(() => { this.geste(b.dataset.geste as Libre); this.fermer(); }); });
    for (const [q, { nom }] of Object.entries(PERSONNES)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rond'; b.dataset.personne = q; b.title = nom; b.setAttribute('aria-label', nom);
      $('v-visages').insertBefore(b, $('v-visages').querySelector('[data-fermer]'));
    }
    document.querySelectorAll<HTMLElement>('[data-personne]').forEach((b) => { b.onclick = auto(() => { this.devenir(b.dataset.personne as Personne); this.fermer(); }); });
    // Chaque bouton rond porte son dessin ; son nom reste pour qui ne voit pas l'écran, et au survol.
    document.querySelectorAll<HTMLElement>('[data-picto]').forEach((b) => { b.insertAdjacentHTML('afterbegin', this.picto(b.dataset.picto as Picto)); if (b.title) b.setAttribute('aria-label', b.title); });
    document.querySelectorAll<HTMLElement>('.roue').forEach((v) => {
      const l = [...v.querySelectorAll<HTMLElement>('button:not([data-fermer]):not([hidden])')], dit = v.querySelector<HTMLElement>('output')!;
      // Plus il y a de pouvoirs, plus la roue est large : ses ronds ne se touchent jamais.
      v.style.setProperty('--R', `${Math.max(108, (l.length * 62) / (2 * Math.PI))}px`);
      l.forEach((b, i) => { b.style.setProperty('--a', `${(i / l.length) * 360 - 90}deg`); b.onpointerenter = b.onfocus = () => { dit.textContent = b.getAttribute('aria-label'); }; b.onpointerleave = b.onblur = () => { dit.textContent = ''; }; });
    });
    for (const [id, k] of [['b-sauter', 'sauter'], ['b-garde', 'garde']] as const) {
      const b = $(id);
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (k === 'garde' && this.arme) { this.porteur!.epaule = !this.porteur!.epaule; return; } this.tenus[k] = true; if (k === 'sauter') this.bref = true; };
      b.onpointerup = b.onpointercancel = () => { this.tenus[k] = false; };
      b.oncontextmenu = (e) => e.preventDefault();
    }
    // S'accroupir d'un appui ; dans l'eau et en l'air, le même bouton fait descendre.
    {
      const b = $('b-baisser');
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (this.flotte) this.tenus.descendre = true; else if (this.prise.posture === 'accroupi') this.lever(); else this.posture('accroupi'); };
      b.onpointerup = b.onpointercancel = () => { this.tenus.descendre = false; };
      b.oncontextmenu = (e) => e.preventDefault();
    }
    // Regarder autour : tant que le doigt tient le bouton, il tourne l'œil et laisse le corps aller où il va.
    {
      const b = $('b-regard'); let [x, y] = [0, 0];
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); [x, y] = [e.clientX, e.clientY]; this.regarderLibre(true); };
      b.onpointermove = (e) => { if (!b.hasPointerCapture(e.pointerId)) return; this.tourner(e.clientX - x, e.clientY - y, 0.026); [x, y] = [e.clientX, e.clientY]; };
      b.onpointerup = b.onpointercancel = () => this.regarderLibre(false);
      b.oncontextmenu = (e) => e.preventDefault();
    }
    // Attaquer : le pouce qui tient l'appui vise aussi, en glissant.
    {
      const b = $('b-frapper'); let [x, y] = [0, 0];
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); [x, y] = [e.clientX, e.clientY]; this.appuyer(this.auDoigt = e.pointerType !== 'mouse'); };
      b.onpointermove = (e) => { if (!b.hasPointerCapture(e.pointerId)) return; this.tourner(e.clientX - x, e.clientY - y, this.prise.vise ? 0.0036 : 0.0065); [x, y] = [e.clientX, e.clientY]; };
      b.onpointerup = () => this.relever();
      b.onpointercancel = () => { this.porteur?.relacher(); this.presse = -1; this.detente = this.veut = false; this.prise.renoncer(); };
      b.oncontextmenu = (e) => e.preventDefault();
    }
    addEventListener('keydown', (e) => {
      if (this.actif && e.code === 'AltLeft') { e.preventDefault(); this.regarderLibre(true); return; }
      if (!this.actif || e.ctrlKey || e.metaKey || (e.altKey && !this.libre.oui)) return;
      if (this.occupe) { if (e.code === 'Escape') this.fermer(); return; }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) {
        const f: Record<string, () => void> = {
          KeyV: () => this.changerVue(), KeyE: () => this.prendreOuPoser(), KeyF: () => this.appuyer(), KeyY: () => this.recharger(), KeyR: () => (this.arme ? this.recharger() : this.quitter()), KeyG: () => this.pesanteur(), KeyJ: () => { if (this.etat === 'marcheur') this.ailleurs(); }, KeyK: () => this.dessiner(), KeyU: () => this.architecturer(), KeyH: () => this.armer(),
          KeyI: () => { if (this.sacVu) $('b-sac').click(); }, KeyN: () => this.posture('ventre'), Digit1: () => this.rapide(0), Digit2: () => this.rapide(1), Digit3: () => this.rapide(2), Digit4: () => this.rapide(3), Digit5: () => this.rapide(4), Digit6: () => this.rapide(5), Digit7: () => this.rapide(6), Digit8: () => this.rapide(7), KeyP: () => { if (this.etat !== 'esprit') $('b-posture').click(); }, KeyT: () => { if (this.etat === 'humain') this.redevenir(); else $('b-pouvoirs').click(); }, Escape: () => this.fermer(),
        };
        f[e.code]?.();
      }
      if (e.code === 'KeyQ' && this.arme) this.garder(true);
      this.touches.add(e.code);
    });
    addEventListener('keyup', (e) => { if (e.code === 'AltLeft' && this.libre.oui) { e.preventDefault(); this.regarderLibre(false); } if (this.actif && e.code === 'KeyF' && this.touches.has('KeyF')) this.relever(); if (e.code === 'KeyQ' && this.arme) this.garder(false); this.touches.delete(e.code); });
    addEventListener('blur', () => this.lacher());
    const T = this.toile;
    T.addEventListener('contextmenu', (e) => { if (this.actif) e.preventDefault(); });
    T.addEventListener('pointerdown', (e) => {
      if (!this.actif) return;
      this.fermer();
      if (e.pointerType === 'mouse') {
        // Souris capturée : elle tourne la vue sans bouton, le clic agit. Sinon, on glisse pour regarder.
        if (document.pointerLockElement === T) { if (e.button === 0) this.appuyer(); if (e.button === 2) this.garder(true); }
        else { this.vue = { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: 0 }; T.setPointerCapture(e.pointerId); if (e.button === 2) this.garder(true); }
        return;
      }
      T.setPointerCapture(e.pointerId);
      // La distance choisie ne bouge que si on la change exprès, deux doigts à droite, le manche au repos.
      if (this.vue.id >= 0 && !this.pince) { if (this.manche.id < 0 && e.clientX >= innerWidth * 0.45) { this.pince = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; } }
      if (e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.3 && this.manche.id < 0) {
        // Le manche attend toujours au même endroit ; si le pouce se pose à côté, il vient sous lui.
        const m = $('manche'), b = m.getBoundingClientRect();
        let [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
        if (Math.hypot(e.clientX - x, e.clientY - y) > b.width * 0.55) { [x, y] = [e.clientX, e.clientY]; m.style.left = `${x - b.width / 2}px`; m.style.top = `${y - b.height / 2}px`; m.style.bottom = 'auto'; }
        this.manche = { id: e.pointerId, x, y, dx: 0, dy: 0, t: performance.now() }; this.manier(e);
      } else if (this.vue.id < 0) this.vue = { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: 0 };
    });
    T.addEventListener('pointermove', (e) => {
      if (!this.actif) return;
      if (document.pointerLockElement === T) { this.tourner(e.movementX, e.movementY, 0.0024); return; }
      if (this.pince && (e.pointerId === this.pince.id || e.pointerId === this.vue.id)) {
        const [a, b] = [this.vue, this.pince], avant = Math.hypot(a.x - b.x, a.y - b.y), d = e.pointerId === b.id ? b : a;
        d.x = e.clientX; d.y = e.clientY;
        this.reculer(avant / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)));
      } else if (e.pointerId === this.manche.id) {
        this.manier(e);
      } else if (e.pointerId === this.vue.id) {
        this.tourner(e.clientX - this.vue.x, e.clientY - this.vue.y, e.pointerType === 'mouse' ? 0.005 : 0.0065);
        this.vue.bouge += Math.abs(e.clientX - this.vue.x) + Math.abs(e.clientY - this.vue.y);
        this.vue.x = e.clientX; this.vue.y = e.clientY;
      }
    });
    const fin = (e: PointerEvent) => {
      if (!this.actif) return;
      if (e.button === 2) this.garder(false);
      if (e.button === 0 && e.pointerType === 'mouse' && document.pointerLockElement === T) { this.relever(); return; }
      if (e.pointerId === this.manche.id) this.rendreManche();
      if (this.pince && (e.pointerId === this.pince.id || e.pointerId === this.vue.id)) {
        // Le doigt qui reste continue de regarder.
        const { id, x, y } = e.pointerId === this.vue.id ? this.pince : this.vue;
        this.pince = null; this.vue = { id, x, y, bouge: 9 }; return;
      }
      if (e.pointerId === this.vue.id) {
        this.vue.id = -1;
        // Un clic sans glisser confie la souris au regard ; Échap la rend.
        if (e.type === 'pointerup' && e.pointerType === 'mouse' && e.button === 0 && this.vue.bouge < 6) void Promise.resolve(T.requestPointerLock?.()).catch(() => undefined);
      }
    };
    T.addEventListener('pointerup', fin); T.addEventListener('pointercancel', fin);
    T.addEventListener('wheel', (e) => { if (!this.actif) return; e.preventDefault(); this.reculer(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  }
  protected fermer(): void { for (const v of ['v-posture', 'v-pouvoirs', 'v-visages', 'v-aide', 'v-menu', 'v-reglages', 'v-sac', 'v-table', 'v-maison', 'v-arme']) $(v).hidden = true; for (const b of ['b-posture', 'b-pouvoirs', 'b-aide', 'b-menu', 'b-reglages', 'b-sac']) $(b).setAttribute('aria-expanded', 'false'); }
  private vite = false;
  /** L'œil s'écarte ou s'approche du corps, sans jamais le quitter. */
  private reculer(k: number): void { this.surRecul(Math.min(9, Math.max(1.8, this.recul * k))); }
  /** Rapprocher ou éloigner l'œil, c'est régler la distance : elle reste. */
  protected surRecul(r: number): void { this.distance = Math.min(7, Math.max(1.8, r / (innerHeight > innerWidth ? 1.5 : 1))); this.garderReglages(); this.montrerReglages(); }
  private montrerReglages: () => void = () => undefined;
  /** Les portraits se dessinent quand on les demande, un par image : rien ne se fige. */
  private dessinerVisages(): void {
    const b = document.querySelector<HTMLElement>('[data-personne]:not(:has(canvas))');
    if (!b) return;
    b.append(portrait(this.humanite, b.dataset.personne as Personne));
    setTimeout(() => this.dessinerVisages());
  }
  private manier(e: PointerEvent): void {
    const R = 62, [dx, dy] = [(e.clientX - this.manche.x) / R, (e.clientY - this.manche.y) / R], l = Math.max(1, Math.hypot(dx, dy));
    this.manche.dx = dx / l; this.manche.dy = dy / l;
    // Passer le bord fait courir, tout de suite ; revenir dedans fait marcher. Entre les deux, une marge : un pouce qui tremble ne change rien.
    const n = Math.hypot(dx, dy); if (n > 1.34) this.lancee = true; else if (n < 1.12) this.lancee = false; $('manche').classList.toggle('lancee', this.lancee);
    this.pousser();
  }
  private rendreManche(): void { this.manche.id = -1; this.manche.dx = this.manche.dy = 0; this.lancee = false; $('manche').classList.remove('lancee'); $('manche').removeAttribute('style'); this.pousser(); }
  private pousser(): void {
    const { dx, dy } = this.manche, R = this.lancee ? 74 : 46;
    ($('manche').firstElementChild as HTMLElement).style.transform = `translate(${dx * R}px, ${dy * R}px)`;
    $('manche').classList.toggle('fond', Math.hypot(dx, dy) > 0.93);
  }
  protected tourner(dx: number, dy: number, k: number): void {
    this.penche = null;
    // Un petit geste ajuste, un grand geste balaie.
    // L'œil libre : un petit glissé fait le demi-tour, toujours au même rapport, pour que rien ne saccade.
    if (this.libre.oui) { const g = Math.max(k, 0.014) * this.reglages.regard; this.file.lacet -= dx * g; this.file.leve -= dy * g * 0.35; return; }
    const g = k * this.grossi * this.reglages.regard * (0.55 + 0.35 * Math.min(1, Math.hypot(dx, dy) / 16)); this.file.lacet -= dx * g; this.file.leve -= dy * g * 0.8;
  }
  protected devant(): THREE.Vector3 { const { lacet: l, leve: v } = this.regard; return new THREE.Vector3(Math.cos(l) * Math.cos(v), Math.sin(v), -Math.sin(l) * Math.cos(v)); }
  protected commandes(): Commandes {
    const k = (...c: string[]) => (c.some((x) => this.touches.has(x)) ? 1 : 0);
    const n = Math.hypot(this.manche.dx, this.manche.dy);
    const [x, z] = [k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown')], l = Math.hypot(x, z), q = n > 0 ? this.pousseDe(n) / n : 0;
    return {
      avant: l ? z / l : -this.manche.dy * q, droite: l ? x / l : this.manche.dx * q, lacet: this.route, courir: !!k('ShiftLeft', 'ShiftRight') || this.lancee || (this.vite && (l > 0 || n > 0.3)),
      sauter: !!k('Space') || this.tenus.sauter || this.bref, descendre: !!k('KeyC') || this.tenus.descendre, garde: !this.arme && !this.epaule && (!!k('KeyQ') || this.tenus.garde),
    };
  }

  /** Ce que l'écran propose : seulement ce qui a un sens maintenant. */
  private affiche = '';
  protected ecrire(): void {
    const p = this.prise;
    const esprit = this.etat === 'esprit';
    const haut = this.flotte, { choses } = this, pres = esprit ? null : choses.aPortee(p), nom = choses.objet?.nom ?? '', { coup } = choses;
    const a = APPARENCES[this.apparence];
    const s = JSON.stringify([this.etat, this.nomCorps, p.posture, p.milieu, nom, choses.traits, pres?.o.nom, this.legere, this.premiere, p.essouffle, this.vite, this.voisin, !!p.vise, p.joue > 0, choses.tenu?.coups, this.bruits.muet, this.libere, this.inerte, this.sacVu, this.offre?.nom, this.arme, this.porteur?.arme?.M.restent, this.porteur?.epaule, (this.porteur?.recharge ?? -1) >= 0]);
    if (s === this.affiche) return;
    this.affiche = s;
    const voir = (id: string, v: boolean) => { $(id).hidden = !v; };
    this.dire(esprit ? 'Hors du corps' : this.etat === 'humain' ? PERSONNES[this.personne].nom : a.titre,
      esprit ? "Ton regard est libre. Le Marcheur dort là où tu l'as laissé."
      : nom && !haut ? (p.vise ? 'Glisse pour viser, lâche pour envoyer.' : { frapper: choses.objet!.ressort ? 'Plus de flèches : ramasse celles que tu as tirées.' : 'Un appui : il frappe.', poignarder: 'Un appui : il poignarde. Tiens l\'appui : il vise, puis lance.', piquer: 'Un appui : il pique. Tiens l\'appui : il vise, puis lance.', lancer: 'Tiens l\'appui pour viser, lâche pour lancer.', creuser: 'Tiens l\'appui : il creuse là où tu regardes.', abattre: 'Un appui : il abat sa hache. Tiens l\'appui : il vise, puis lance.', tirer: 'Tiens l\'appui : il tend l\'arc. Lâche : la flèche part.', feu: choses.tenu?.coups ? 'Tiens l\'appui pour viser ; il tire en rafale, ou quand tu lâches.' : 'Plus de coups : recharge.' }[coup])
      : this.etat === 'humain' ? (p.essouffle ? 'À bout de souffle : plus moyen de courir.' : p.milieu === 'eau' ? "L'eau le porte : un humain y nage." : 'Un humain ordinaire : il s\'essouffle, nage, et saute bas.')
        : p.milieu === 'vol' ? 'Il vole. Deux appuis rapides sur Sauter : il retombe.' : this.legere ? 'La pesanteur de la Lune, partout.' : p.milieu === 'air' ? 'Encore Sauter : il vole.' : 'Tout lui est permis : voler, marcher sur l\'eau, changer la pesanteur.');
    /** Un bouton change de dessin quand il change d'effet. */
    const dessin = (id: string, n: Picto, t: string, touche = '') => { const b = $(id); if (b.dataset.dessin !== n) { b.dataset.dessin = n; b.innerHTML = this.picto(n); } b.setAttribute('aria-label', t); b.title = touche ? `${t} (${touche})` : t; };
    const eau = p.milieu === 'eau', assis = p.posture !== 'debout';
    dessin('b-sauter', haut ? 'monter' : p.milieu === 'air' && this.etat === 'marcheur' ? 'vol' : assis ? 'debout' : 'saut', haut ? 'Monter' : p.milieu === 'air' && this.etat === 'marcheur' ? 'Voler' : assis ? 'Se lever' : 'Sauter');
    dessin('b-baisser', haut ? 'descendre' : p.posture === 'accroupi' ? 'debout' : 'accroupi', haut ? (eau ? 'Plonger' : 'Descendre') : p.posture === 'accroupi' ? 'Se relever' : "S'accroupir", 'C');
    dessin('b-ramper', p.posture === 'ventre' ? 'debout' : 'rampe', p.posture === 'ventre' ? 'Se relever' : 'Se mettre à plat ventre', 'N'); dessin('b-sac', 'sac', 'Le sac', 'I');
    const [d, t] = this.arme ? ['feu', 'Tirer'] as const : ({ frapper: ['frappe', 'Frapper'], poignarder: ['poignarde', 'Poignarder'], piquer: ['pique', 'Piquer'], abattre: ['hache', 'Abattre la hache'], creuser: ['pioche', 'Creuser'], lancer: ['lance', 'Lancer'], tirer: ['tire', 'Tirer'], feu: ['feu', 'Tirer'] } as const)[coup];
    if (p.vise && p.vise.quoi === 'lancer' && coup !== 'lancer') dessin('b-frapper', coup === 'piquer' ? 'javelot' : 'lance', 'Lancer'); else if (coup === 'abattre' && choses.objet?.forme) dessin('b-frapper', this.pictoDe(choses.objet), 'Abattre', 'F'); else dessin('b-frapper', d, t, 'F');
    const quoi = pres?.o.nom ?? '', objet = pres?.o.forme || pres?.o.tir || pres?.o.charge ? this.pictoDe(pres.o) : quoi.includes('pierre') ? 'pierre' : quoi.includes('couteau') ? 'couteau' : quoi.includes('lance') ? 'epieu' : quoi.includes('arc') ? 'arc' : quoi.includes('pioche') ? 'pioche' : quoi.includes('hache') ? 'hache' : quoi.includes('bâton') ? 'baton' : 'fleche';
    const { offre } = this;
    if (offre && (!pres || offre.avant)) dessin('b-prendre', offre.picto, offre.nom, 'E'); else dessin('b-prendre', pres ? objet : 'pose', pres ? `Prendre ${quoi}` : `Poser ${nom}`, 'E');
    const mienne = this.arme ? this.porteur!.arme!.M : null, arme = mienne?.tir ?? choses.objet?.tir, reste = arme ? (mienne ? mienne.restent : choses.tenu!.coups ?? 0) / arme.coups : 1;
    $('b-garde').setAttribute('aria-pressed', String(!!this.porteur?.epaule && this.arme));
    this.montrerChoix();
    // Ce qui reste dans l'arme : un arc autour du bouton, jamais un chiffre.
    $('b-frapper').classList.toggle('charge', !!arme); $('b-frapper').style.setProperty('--reste', String(reste));
    dessin('b-recharger', 'recharge', 'Recharger', mienne ? 'R' : 'Y'); voir('b-recharger', !!arme && (!!mienne || reste < 1) && !esprit && !this.inerte);
    dessin('b-garde', arme ? 'vise' : 'garde', arme ? 'Mettre en joue' : 'Se protéger'); dessin('b-courir', 'court', 'Courir');
    dessin('b-quitter', esprit ? 'reveil' : 'dort', esprit ? 'Revenir dans le corps' : 'Quitter le corps', 'R'); dessin('b-main', this.legere ? 'terre' : 'lune', this.legere ? 'Pesanteur de la Terre' : 'Pesanteur de la Lune');
    dessin('b-vue', this.premiere ? 'epaule' : 'oeil', this.premiere ? '3e personne' : '1re personne', 'V');
    dessin('b-oeil', this.premiere ? 'epaule' : 'oeil', this.premiere ? 'Voir de derrière' : 'Voir par ses yeux', 'V'); for (const b of ['b-regard', 'b-oeil']) voir(b, !esprit && !this.inerte);
    dessin('b-posture', 'salue', 'Les gestes', 'P'); dessin('b-reglages', 'reglages', 'Régler la vue'); dessin('b-pouvoirs', 'pouvoir', 'Pouvoirs', 'T'); dessin('b-redevenir', 'apparence', 'Redevenir le Marcheur', 'T'); dessin('b-aide', 'aide', 'Aide'); dessin('b-menu', 'menu', 'Vue, réglages et aide'); dessin('b-poses', 'salue', 'Les gestes', 'P');
    $('b-courir').setAttribute('aria-pressed', String(this.vite)); $('b-courir').classList.toggle('las', p.essouffle);
    voir('b-prendre', !esprit && !this.inerte && !p.vise && (!!nom || !!pres || !!offre)); voir('b-poses', !esprit && !this.inerte && !haut);
    voir('b-ramper', !haut && !this.inerte); voir('b-sac', this.sacVu);
    for (const b of ['b-frapper', 'b-garde', 'b-posture', 'b-vue', 'b-courir']) voir(b, !esprit && !this.inerte);
    voir('b-pouvoirs', this.etat === 'marcheur'); voir('b-redevenir', this.etat === 'humain' && this.libere); voir('b-quitter', this.etat !== 'humain');
    dessin('b-son', this.bruits.muet ? 'muet' : 'son', this.bruits.muet ? 'Remettre le son' : 'Couper le son'); voir('viseur', (this.premiere || !!p.vise || p.joue > 0) && !esprit && !(this.arme && this.porteur!.epaule && (this.premiere || this.porteur!.arme!.n === 'precision')));
  }

  // --- Le temps qui passe ---
  avancer(dt: number): void {
    this.t += dt;
    const p = this.prise;
    this.filer(this.dtVue || dt);
    const c = this.commandes(); this.bref = false;
    const esprit = this.etat === 'esprit';
    if (!this.bouge && (c.avant || c.droite)) { this.bouge = true; this.fermer(); }
    this.main = Math.max(0, this.main - dt);
    if (this.penche !== null) { this.regard.leve = vers(this.regard.leve, this.penche, dt, 4); if (Math.abs(this.regard.leve - this.penche) < 0.01) this.penche = null; }
    if (esprit) this.bouger(dt, c);
    const dort = esprit || this.inerte;
    const reveil = !dort && this.gestes.retenu;
    const ordre: Commandes = dort || reveil ? { avant: 0, droite: 0, lacet: p.cap, courir: false, sauter: false, descendre: this.inerte && p.milieu === 'eau', garde: false } : this.mener(c);
    // Bouger réveille d'abord : il se relève, puis il marche.
    if (reveil && (c.avant || c.droite || c.sauter) && (p.posture === 'couche' || (p.posture === 'assis' && p.action?.nom !== 'manger'))) p.posture = 'debout';
    this.tenirAppui(dt); this.tenirArme(dt);
    if (!this.porteur?.occupe && (p.vise || p.joue > 0)) this.gestes.pointe = this.tir().angle;
    // De petits pas de calcul : une image lente ne change pas la hauteur d'un saut.
    const n = Math.max(1, Math.ceil(dt / 0.0085));
    for (let i = 0; i < n; i++) { const f = p.avancer(dt / n, ordre, this.lieu); if (f) this.effet(f); }
    this.gestes.premiere = this.premiere;
    this.gestes.avancer(dt, p, { dort, main: this.main > 0, porte: this.choses.main, haut: this.etre(this.nomCorps).e.haut, presse: !!(c.avant || c.droite) });
    this.corpsMene(dt);
    this.choses.avancer(dt, this.endroit, this.main > 1.1 && this.legere);
    if (this.tirs.la.length) this.tirs.avancer(dt, { g: this.lieu.g, eau: this.lieu.eau, touche: this.endroit.touche, impact: (...q) => this.impact(...q) });
    this.fracas.avancer(dt, this.vent(p.x, p.z));
    for (let i = this.ondes.length - 1; i >= 0; i--) if ((this.ondes[i].t -= dt) <= 0) { this.bruits.explosion(this.ondes[i].energie, this.ondes[i].d, this.porteSon); if (!CALME) this.heurtee = Math.max(this.heurtee, this.ondes[i].force); this.ondes.splice(i, 1); }
    this.vivre(dt);
    this.regarder(dt);
    this.ecrire();
  }

  /** Le pic entre dans le sol, là où il regarde. */
  protected creuser(_o: Objet): void { /* le terrain d'essai est dur */ }
  /** Ce que la hache vise, s'il y a un tronc devant : un point de son bois. */
  protected tronc(_loin: number): [number, number, number] | null { return null; }
  /** La bête que son coup atteint, s'il y en a une devant : un point de son corps. */
  protected proie(_loin: number): [number, number, number] | null { return null; }
  /** Une page de travail est ouverte par-dessus : le clavier ne mène plus le corps. */
  protected get occupe(): boolean { return false; }
  /** La table de dessin. */
  protected architecturer(): void { /* ni de bâtiments */ }
  /** Une arme dessinée se montre selon ce qu'elle est. */
  protected pictoDe(o: Objet): Picto { if (o.tir) return o.longueur < 0.5 ? 'pistolet' : o.tir.rafale ? 'mitraillette' : o.tir.plombs > 1 ? 'tromblon' : 'fusil'; if (o.charge) return 'charge'; const f = o.forme; return !f ? 'couteau' : f.sorte === 'arc' ? 'arc' : o.geste === 'creuser' ? 'pioche' : o.geste === 'piquer' ? 'epieu' : o.geste === 'poignarder' ? 'couteau' : !o.tranchant ? 'masse' : f.manche < 0.45 ? 'armurerie' : 'hache'; }
  protected armer(): void { /* ni d'armes */ }
  protected dessiner(): void { /* le terrain d'essai n'en a pas */ }
  /** Ce qui soulève ses pieds du sol : un siège plus haut que ses genoux (m). */
  protected get souleve(): number { return 0; }
  /** Partir ailleurs, d'un pouvoir. */
  protected ailleurs(): void { /* le terrain d'essai n'a pas d'ailleurs */ }
  /** Un objet vient de casser. */
  protected brise(_o: Objet): void { /* on n'en dit rien ici */ }
  private effet(a: Action): void {
    const p = this.prise;
    if (a === 'ramasser') { const c = this.voulu ? null : this.choses.aPortee(p); if (c) this.choses.prendre(c, p); else this.agi(a); }
    else if (a === 'poser') this.choses.lacher(p);
    else if (a === 'recharger') { const c = this.choses.tenu; if (c?.o.tir) { const n = c.o.tir.coups - (c.coups ?? 0); c.coups = (c.coups ?? 0) + (n > 0 ? this.munitions(n) : 0); this.bruits.recharge(this.porteSon); } }
    else if (a === 'cueillir' || a === 'manger' || OUVRAGES.includes(a)) this.agi(a as Geste);
    else if (a === 'lancer' || a === 'tirer') {
      const { angle, cap, v } = this.tir();
      this.choses.envoyer(new THREE.Vector3(Math.cos(cap) * Math.cos(angle), Math.sin(angle), -Math.sin(cap) * Math.cos(angle)).multiplyScalar(v));
    } else if (a === 'creuser') this.creuser(this.choses.objet ?? POING);
    else {
      // Un coup porte jusqu'où va ce que l'on tient.
      const L = allonge(this.choses.objet, a as Coup) * p.taille, [ux, uz] = [Math.cos(p.cap), -Math.sin(p.cap)];
      const proie = this.proie(L), tronc = proie ?? (a === 'abattre' ? this.tronc(L) : null);
      for (let d = 0.35; d <= L; d += 0.08) {
        const [x, y, z] = tronc ?? [p.x + ux * d, p.y + 1.15 * p.taille, p.z + uz * d], m = proie ? 'corps' : tronc ? 'bois' : this.endroit.touche(x, y, z);
        if (m) { this.endroit.heurte(x, y, z, m, this.etat === 'marcheur' ? Math.max(160, 2 * (this.choses.objet?.frappe ?? 0)) : (this.choses.objet?.frappe ?? 60) * (0.4 + 0.6 * p.force), this.choses.objet ?? POING); const o = this.choses.user(this.choses.tenu, m, 60); if (o) this.brise(o); break; }
      }
      this.coupPorte(ux, uz);
      // Le poing pousse les pierres qu'il rencontre.
      if (a === 'frapper') for (const q of this.choses.pierres) if (q.etat === 'libre' && Math.hypot(q.p.x - p.x - ux * 0.6, q.p.z - p.z - uz * 0.6) < 0.5 && Math.abs(q.p.y - p.y - 1) < 0.6) { q.repos = false; q.v.set(ux * 5, 1.5, uz * 5); }
    }
  }
  /** Où tombe le centre de l'écran, puis l'angle et la vitesse pour y envoyer ce que l'on tient. */
  protected tir(): { angle: number; cap: number; v: number } {
    const d = this.devant(), but = this.place.clone(), { x, y, z } = this.prise;
    let k = Math.max(0, d.x * (x - but.x) + d.y * (y + 1.4 - but.y) + d.z * (z - but.z)) + 0.8;
    const o = but.clone();
    // Une balle va loin : le pas s'allonge avec la distance.
    const mienne = this.porteur?.occupe ? this.porteur.arme : null, feu = mienne ? mienne.M.tir : this.choses.objet?.tir; for (const L = feu ? 320 : 90; k < L; k += feu ? 0.12 + 0.004 * k : 0.12) { but.copy(o).addScaledVector(d, k); if (this.endroit.touche(but.x, but.y, but.z)) break; }
    const de = mienne ? mienne.bouche : feu ? this.choses.bouche : this.choses.bout, arme = this.choses.objet, loin = Math.hypot(but.x - de.x, but.z - de.z);
    if (feu) { const v = vitesse(feu); return { angle: hausse(loin, but.y - de.y, v, this.lieu.g).angle, cap: Math.atan2(-(but.z - de.z), but.x - de.x), v }; }
    const force = this.etat === 'marcheur' ? 2.4 : 1;
    const plein = !arme ? 0 : arme.ressort ? depart(arme, FLECHE, Math.max(this.choses.tension, Math.min(1, this.prise.taille) * 0.9)) : elan(arme, this.prise.taille, force);
    return { angle: hausse(loin, but.y - de.y, plein, this.lieu.g).angle, cap: Math.atan2(-(but.z - de.z), but.x - de.x), v: arme?.ressort ? depart(arme, FLECHE, this.choses.tension) : plein };
  }

  /** Montrer les corps lisses, quand ils existent (essai). */ lisse = false; /** Un personnage tout fait à la place du sien (essai). */ autre: string | null = null; /** Le montrer en papier plié. */ plie = false;
  protected etre(nom: string): { f: Montree; e: Etre } {
    const autre = this.autre ? this.humanite.autres?.[this.autre] : undefined, cle = autre ? autre.nom + (this.plie ? ' plié' : '') : this.lisse && this.humanite.lisses?.[nom] ? `${nom} lisse` : nom; let c = this.corps.get(cle);
    if (!c) {
      const a = APPARENCES.find((x) => x.nom === nom);
      const e = a ? a.faire(this.humanite) : personne(this.humanite, nom as Personne, undefined, undefined, undefined, autre ?? cle !== nom, this.plie);
      c = { f: e.corps.creux && !(autre && this.plie) ? new Lisse(e.pliage, e.corps, { ou: this.groupe, presse: this.presseDe, tete: e.tete }) : new Feuille(e.pliage, e.rendus, { ou: this.groupe, presse: this.presseDe, tete: e.tete }), e };
      this.corps.set(cle, c);
    }
    return c;
  }
  /** Ce qui agit sur les étoffes à cet endroit : la pesanteur, le vent, l'eau. */
  protected autour(x: number, y: number, z: number, cap: number): Monde { return { x, y, z, cap, g: this.lieu.g, vent: this.vent(x, z), eau: this.lieu.eau(x, z) }; }
  /** La place de ses yeux, dans son repère. */
  private yeux: P3 = [0, 1.6, 0];
  protected corpsMene(dt: number): void {
    const p = this.prise, g = this.gestes;
    this.mue = Math.min(1, this.mue + dt / 0.9);
    const lance = this.mue < 0.5 && this.avant ? this.avant : this.nomCorps;
    const { f, e } = this.etre(lance);
    for (const [, c] of this.corps) c.f.groupe.visible = c.f === f;
    g.vetir(e.corps, PERSONNES[lance as Personne]?.forme === 'femme');
    e.monde = this.autour(p.x, p.y, p.z, p.cap);
    f.entier = Math.max(0.02, doux(Math.abs(this.mue - 0.5) * 2));
    f.maj(e.plier(g.pose(p, this.t, this.visage(), e.haut), this.t, { pouvoir: g.part.main, sommeil: g.sommeil }, g.sommeil > 0.5 ? 0 : clin(this.t) * (1 - 0.55 * g.lourd), p.milieu === 'sol', g.oeil), this.t, g.sommeil);
    // Le corps se pose sur ses pieds : ce qu'il tient monte avec lui.
    if (g.arme) g.maintien.hausser(e.monte);
    this.yeux = e.ou('head', [0, 0.075, 0]);
    f.eveil.value = 1 - g.sommeil;
    f.groupe.quaternion.setFromAxisAngle(HAUT, p.cap); this.coucher(f.groupe, 1 - Math.min(1, Math.max(g.part.bouge, g.leve)));
    f.groupe.position.set(p.x, p.y + this.souleve, p.z);
    const eau = this.lieu.eau(p.x, p.z);
    f.bas.value = Math.min(p.y, Math.max(this.fond(p.x, p.z), eau ?? -1e4));
    this.choses.porter(e, g, p); this.choses.dos(e, p);
  }

  private tete = new THREE.Vector3(0, 1.6, 0); private crane = new THREE.Vector3(0, 1.6, 0);
  /** Ce que l'on montre de lui : par ses yeux, un corps sans tête ; et rien du tout quand l'œil traverse le corps pour passer d'une vue à l'autre. Son ombre, elle, reste entière. */
  private devoiler(oeil: THREE.Vector3, premiere: boolean, esprit: boolean): void {
    const p = this.prise, { f } = this.etre(this.mue < 0.5 && this.avant ? this.avant : this.nomCorps), dedans = !esprit && Math.hypot(oeil.x - p.x, oeil.z - p.z) < 0.55 * p.taille && oeil.y < p.y + 2.1 * p.taille;
    const yeux = premiere && (this.fondu >= 1 || (this.porteur?.lunette ?? 0) > 0.5); f.montrer(yeux ? 'sans tete' : dedans || premiere && this.fondu > 0.85 ? 'ombre' : 'entier');
  }
  private hauteur = 1.5; private loin = 3.6;
  /** L'œil : il suit le corps, mais ne tourne que si on le demande. */
  private ecart = 0;
  /** Il est lancé (0 à 1) : la vue s'ouvre et prend du champ. */
  private lance = 0;
  /** La place qu'a l'œil sur le côté (0 : une paroi le serre, 1 : libre). */
  private large = 1;
  protected regarder(dt: number): void {
    const p = this.prise;
    const d = this.devant();
    this.fondu = Math.min(1, this.fondu + dt / 0.38);
    const elan = this.lance = vers(this.lance, p.court && p.vitesse > 3 ? 1 : 0, dt, 4), rase = p.posture === 'ventre' && p.milieu === 'sol', bas = p.posture === 'accroupi' && p.milieu === 'sol';
    const esprit = this.etat === 'esprit';
    const premiere = this.premiere && !esprit;
    const vise = new THREE.Vector3();
    const H = p.taille;
    const feu = p.vise?.quoi === 'feu' || p.joue > 0; this.ecart = vers(this.ecart, feu && this.gestes.longue ? 1 : 0, dt, 5);
    this.serre = vers(this.serre, this.fixe ? 0 : p.vise || (p.action && (p.action.nom === 'tirer' || p.action.nom === 'lancer') && p.action.t < 0.7) ? 1 : 0, dt, 6);
    if (esprit) vise.copy(this.esprit);
    else if (premiere) {
      // L'œil est dans la tête, où que le geste la mène ; le balancement du pas est adouci, pour ne pas donner le mal de mer.
      const o = new THREE.Vector3(...this.yeux);
      {
        // La tête porte l'œil, mais l'œil ne tremble pas avec elle : il suit le corps qui tourne sans retard, et le pas ne se sent que d'un léger balancement, le même à chaque foulée.
        if (this.fondu < 0.1) this.crane.copy(o); else this.crane.lerp(o, 1 - Math.exp(-dt * (rase || bas ? 8 : 5)));
        const a = CALME || p.milieu !== 'sol' ? 0 : (0.007 + 0.017 * elan) * Math.min(1, p.vitesse / 1.2) * H, c = p.cycle * 2 * Math.PI, l = this.regard.lacet, penche = (0.07 + 0.05 * Math.min(1, Math.max(0, -this.regard.leve))) * H;
        this.tete.copy(this.crane).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.cap);
        // Les yeux sont devant la tête, du côté où elle regarde ; en les baissant, elle s'avance : on voit sa poitrine et ses pieds de l'extérieur.
        this.tete.x += Math.cos(l) * penche + Math.sin(l) * a * 0.7 * Math.sin(c); this.tete.z += -Math.sin(l) * penche + Math.cos(l) * a * 0.7 * Math.sin(c); this.tete.y += a * Math.cos(2 * c) - 0.13 * p.amorti * H;
      }
      const but = new THREE.Vector3(p.x, p.y, p.z).add(this.tete).addScaledVector(d, 0.02), k0 = new THREE.Vector3(p.x, but.y, p.z);
      // Dans une galerie étroite, la tête se penche ; l'œil, lui, ne traverse pas la terre.
      for (let k = 0; k < 8 && this.bouche(k0.x, k0.y, k0.z) === 3; k++) k0.y -= 0.1;
      vise.copy(k0); but.y = k0.y; for (let k = 1; k <= 6; k++) { const q = k0.clone().lerp(but, k / 6); if (this.bouche(q.x, q.y, q.z) === 3) break; vise.copy(q); }
    } else {
      // L'œil s'accroche à la hauteur des épaules, celle de la posture : la tête peut bouger, l'image reste ferme.
      this.hauteur = vers(this.hauteur, p.posture === 'assis' || p.posture === 'couche' ? Math.max(0.4, this.yeux[1] * 0.92) : (rase ? 0.55 : bas ? 1.12 : 1.55) * H, dt, 7);
      const c = new THREE.Vector3(p.x, p.y + this.hauteur, p.z);
      // À la surface, l'œil reste hors de l'eau ; il plonge avec celui qui plonge.
      const nappe = p.milieu === 'eau' ? this.lieu.eau(p.x, p.z) : null;
      if (nappe !== null && p.y > nappe - FLOTTE * p.taille - 0.35) c.y = Math.max(c.y, nappe + 0.6);
      this.oeil.y = vers(this.oeil.y, c.y, dt, 12);
      // L'œil suit avec un léger retard : on sent les départs et les arrêts. Un grand saut (une autre place) ne traîne pas.
      const traine = this.retard && Math.hypot(c.x - this.oeil.x, c.z - this.oeil.z) < 2.5 ? 1 - Math.exp(-dt * (18 - 7 * elan)) : 1;
      this.oeil.x += (c.x - this.oeil.x) * traine; this.oeil.z += (c.z - this.oeil.z) * traine;
      // Un peu par-dessus l'épaule : on voit où l'on va. Le sol arrête le recul.
      const l = this.regard.lacet;
      const but = (this.recul + (Math.min(this.recul, 1.9) - this.recul) * this.serre) * (0.7 + 0.3 * H)
        // Lancé, il prend un peu de champ ; baissé, l'œil se rapproche ; en levant les yeux, il descend et vient plus près au lieu de racler le sol.
        * (1 + 0.1 * elan) * (bas ? 0.9 : 1) * (1 - 0.38 * Math.min(1, Math.max(0, this.regard.leve)));
      // Sur un écran étroit, l'œil s'écarte moins : le corps reste toujours dans l'image.
      const cote = new THREE.Vector3(Math.sin(l), 0, Math.cos(l)).multiplyScalar(Math.min(0.55 - 0.1 * elan + 0.2 * this.serre + 0.24 * this.ecart, (0.26 + (this.porteur?.occupe ? 0.04 * this.serre : 0)) * but * (innerWidth / innerHeight)) * Math.max(this.reglages.cote, this.porteur?.occupe ? this.serre : 0) * (0.5 + 0.5 * Math.cos(Math.min(Math.PI, Math.abs(this.libre.ecart) * 1.6))));
      // Une arme longue s'épaule : l'œil s'écarte et se lève, et la voit de trois quarts.
      cote.y = 0.26 * this.ecart;
      // L'œil recule tant que rien ne le sépare du corps : ni le sol, ni un arbre. Devant un obstacle il s'approche vite ; la voie libre, il repart doucement.
      // En levant les yeux, l'œil ne descend jamais sous la taille : il regarde par-dessus l'épaule, pas d'en dessous.
      const plancher = this.oeil.y - 0.24 * this.hauteur;
      const a = (r: number) => { vise.copy(this.oeil).addScaledVector(cote, Math.min(1, r / 0.9)).addScaledVector(d, -r); if (vise.y < plancher) vise.y = plancher; return vise; };
      // Dans un passage étroit, il se range derrière le corps plutôt que dans la paroi.
      let place = 1; while (place > 0.05 && this.bouche(this.oeil.x + 0.5 * place * cote.x - 0.45 * d.x, this.oeil.y - 0.45 * d.y, this.oeil.z + 0.5 * place * cote.z - 0.45 * d.z) === 3) place -= 0.25;
      this.large = place < this.large ? place : vers(this.large, place, dt, 3); cote.multiplyScalar(Math.max(0, this.large));
      // Le dos contre une paroi, il vient jusque dans la tête : jamais dans la terre.
      let r = 0.45, dehors = false; for (; r > 0; r = Math.max(0, r - 0.15)) { a(r); if (this.bouche(vise.x, vise.y, vise.z) !== 3) break; }
      for (let k = 0.3; k <= but + 0.1; k += 0.1) {
        const q = Math.min(k, but); a(q);
        const s = this.lieu.sol(vise.x, vise.z);
        if (vise.y <= Math.max(s - p.y > 500 ? this.fond(vise.x, vise.z) : s, nappe !== null && p.y < nappe - 1.6 ? -1e4 : this.lieu.eau(vise.x, vise.z) ?? -1e4) + 0.18) { if (k > 0.6) break; continue; }
        const b = this.bouche(vise.x, vise.y, vise.z);
        // De la terre : l'œil ne passe pas au travers.
        if (b === 3) break;
        // Son corps est déjà dans les feuilles : elles ne comptent qu'une fois qu'on en est sorti.
        // Ni se glisser à côté d'un tronc qui le cacherait.
        if (dehors && k > 0.6 && this.bouche(vise.x - 0.65 * cote.x, vise.y, vise.z - 0.65 * cote.z) === 2) break;
        if (b === 2) { if (dehors || k > 1.4) break; } else { dehors = true; if (b === 0) r = q; }
      }
      this.loin = this.fondu < 0.05 ? r : vers(this.loin, r, dt, r < this.loin ? 16 : 3.2);
      a(this.loin);
    }
    if (this.heurtee > 0) { const s = this.heurtee ** 2 * 0.07; vise.x += s * Math.sin(this.t * 71); vise.y += s * Math.sin(this.t * 83 + 1); vise.z += s * Math.sin(this.t * 64 + 2); this.heurtee = Math.max(0, this.heurtee - dt * 2.4); }
    if (this.fondu < 1) vise.lerpVectors(this.depart, vise, doux(this.fondu));
    // Viser par ses yeux : l'œil se met derrière la mire. Dans une lunette, on y passe de partout.
    const M = this.porteur, dedans = !!M?.arme && M.lunette > 0.5, mire = M?.arme && (premiere || dedans) ? (dedans ? 1 : doux(M.mire)) : 0;
    if (mire) vise.lerp(M!.oeil, mire);
    if (M) { this.rond(M.lunette); M.arme?.montrer(!dedans); }
    this.place.copy(vise);
    const fov = dedans ? 11 : (premiere ? 70 : 53) + 9 * elan - (premiere ? (M?.arme ? 24 * mire : 14 * this.serre) : 8 * this.serre);
    this.cadrer(vise, d, fov, premiere || dedans ? (0.1 - 0.065 * mire) * H : 0, dedans ? 9 : dt);
    this.devoiler(vise, premiere || dedans, esprit); if (dedans) this.etre(this.nomCorps).f.montrer('ombre');
  }
}
