import * as THREE from 'three';
import { indices, sensations, Vivant, type Cause, type Ciel, type LoisVie, type Sensation } from '../marcheur/humain';
import { PAR_PIECE, PLANS, type Batisse } from '../marcheur/atelier';
import { AFFUTABLE, affuter, choix, coupsPour, debiter, idees, outil, tailles, TENDRE, type Cadre, type Resultat } from '../marcheur/fabrique';
import { fiche, ficheObjet } from '../marcheur/fiches';
import { COUP_DE_BRAS, entame, HATE, mord, PIOCHE, POING, type Matiere, type Objet } from '../marcheur/objets';
import type { Animal } from './animal';
import { plaie } from './blessures';
import { atteinte, auSol, boule, couche, effroi, portee, recu } from './explosion';
import { PAR_PIECE as PAR_BARRE, Structures, type Forme } from './structures';
import { ASSIS } from '../style/gestes';
import { Table } from '../style/table';
import { besoin, juger, jugerArc, normaliser, objet as armeDe, type Dessin } from '../marcheur/arme';
import { DOSES, FAITS, FIOLE, type Fait, type Fiole } from '../marcheur/chimie';
import { METAUX } from '../marcheur/metal';
import { Architecte, kilos } from '../style/architecte';
import { Armurier } from '../style/armurier';
import { fiole as fioleVue, type VueFiole } from '../style/fiole';
import { RAISONS, type Mode } from '../marcheur/charge';
import { VRAC, type Vrac } from '../marcheur/maison';
import { Edifices, type Edifice } from './edifices';
import { Ateliers, ENCLUME, maquette, type Ouvrage as Atelier } from './ateliers';
import { Broches } from './broches';
import { depecer, perce, toucher, zoneDe, MORCEAU, type Zone } from './gibier';
import { Homme } from './homme';
import { Lion } from './lion';
import { DUREES, type Commandes, type Geste, type Heurt, type Lieu as Place } from '../marcheur/prise';
import { MATIERES, Sac, type Sorte } from '../marcheur/sac';
import { peindre, Traces, type Mine } from '../style/chair';
import { plierObjet } from '../style/armes';
import { Choses, type Chose, type Endroit, type Porteur } from '../style/choses';
import { dessinCase, Inventaire, type Case, type Vitrine } from '../style/inventaire';
import { Jauges } from '../style/jauges';
import { Mene, vers } from '../style/mene';
import { nuance, Pliage, type P3 } from '../style/pliage';
import { APPARENCES, PERSONNES, type Personne } from '../style/marcheurs';
import type { Picto } from '../style/pictos';
import type { Humanite } from '../style/squelette';
import type { Habit } from '../style/tissu';
import type { V3 } from './astres';
import { avance, enPente, freinage, HUMAIN, VENT_AU_SOL, type Facette, type Marche, type Milieu, type NomForce } from './marche';
import { Bucheron } from './bucheron';
import { Chantiers } from './chantiers';
import type { Pris } from './fouille';
import { chaleurDuBois, frotter, nourritBraise, ROUGIT, type Air, type Case as Sol, type Foyer } from './feu';
import { CHALEUR, type Four } from './four';
import { CENDRE, Feux } from './feux';
import { affleure, CAUSES, estMinerai, type Filon } from './filons';
import { accepte, BOUCHE, brasier, BRULE_COMME, cap, fourVu, humide, LE, veutAir } from './fourneau';
import { PresseDuMonde } from './presse';
import { plier, Recoltes } from './recoltes';
import { estRoche, TERRES, voute, type Lit, type NomTerre } from './sousSol';
import type { Lieu } from './univers';
import type { Arbre } from './verdure';
import type { Vue } from './vue';

/**
 * Le Marcheur dans le monde : le corps et les commandes du terrain d'essai, sur les facettes, dans l'eau et sous la lumière d'Axiome.
 * Il se compte en pas : x vers l'est, z vers le sud, depuis l'endroit où il est né ; sa place exacte sur le globe est celle de `marche`, que les animaux perçoivent.
 */
const h = (i: number): number => { const s = Math.sin(i * 78.233 + 1.3) * 43758.5453; return s - Math.floor(s); };
/** Au-delà, ce qu'il a posé ne se voit plus (m). */
const LOIN = 150;
/** Jusqu'où il peut s'élever en volant (m) : plus haut, on explore en quittant son corps. */
export const PLAFOND = 3000;

function caillou(r: number, graine: number): Pliage {
  const p = new Pliage();
  const g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => [g.getX(i + k), g.getY(i + k) * 0.75, g.getZ(i + k)]), nuance(0x918b80, 0.85 + 0.3 * h(i + graine)));
  return p;
}

/** Les forces qui agissent sur lui (m/s², est, nord, haut), retrouvées depuis son accélération : leur somme est toujours exactement son mouvement. */
export function forcesDe(a: V3, g: number, milieu: 'sol' | 'air' | 'eau' | 'vol', normale: V3, vent: V3): Partial<Record<NomForce, V3>> {
  const r: V3 = [a[0] - vent[0], a[1] - vent[1], a[2] - vent[2] + g];
  const f: Partial<Record<NomForce, V3>> = { P: [0, 0, -g], vent };
  if (milieu === 'sol') {
    const N = Math.max(0, r[0] * normale[0] + r[1] * normale[1] + r[2] * normale[2]);
    f.N = [normale[0] * N, normale[1] * N, normale[2] * N];
    f.f = [r[0] - f.N[0], r[1] - f.N[1], r[2] - f.N[2]];
  } else if (milieu === 'eau') { f.archimede = [0, 0, r[2]]; f.bras = [r[0], r[1], 0]; }
  else if (milieu === 'vol') f.pouvoir = r;
  else f.vent = [a[0], a[1], a[2] + g];
  return f;
}

export interface Alentour {
  /** Le monde autour de lui, sous les lois du moment. */
  milieu(l: Lieu): Milieu;
  /** Les arbres autour de lui, avec leur bois et leurs feuilles. */
  arbres(l: Lieu, loin: number): Arbre[];
  /** De l'herbe haute à ses pieds ? `prendre` : il en arrache une poignée. */
  faucher(l: Lieu, prendre: boolean): boolean;
  /** Les bêtes proches, vers l'est et vers le nord (m) : ce qu'il lance ne les traverse pas. */
  betes(l: Lieu): { a: Animal; e: number; n: number; y: number; r: number; haut: number }[];
  /** Partir ailleurs sur la Terre : le regard s'élève, et l'on montre où. */
  ailleurs(): void;
  dire(titre: string, texte: string): void;
  /** L'air de ce lieu, si l'eau y est salée, et les lois qui font vivre les corps. */
  ciel(l: Lieu): { T: number; pluie: number; salee: boolean; lois: LoisVie; o2: number; /** Pression de l'air (Pa). */ P: number };
  /** Ce qui peut brûler ici ; le feu y est passé ; un arbre abattu ou brûlé ; le même arbre, à coucher. */
  prairie(l: Lieu): Sol | null; bruler(l: Lieu, arbre: string | null): void; abattre(cle: string): void; modele(cle: string, h: number): { plis: Pliage; feuille: number } | null;
  /** Le sol d'avant que l'on creuse, ses couches, et la profondeur de l'eau dessous. */
  brut(l: Lieu): Facette; coupe(l: Lieu): Lit[]; /** Les filons autour, vers l'est et le nord (m). */ filons(l: Lieu): Filon[]; nappe(l: Lieu): number; /** Ce qui colle les grains, en % du réel. */ colle(): number;
  /** Quitter le corps, ouvrir l'œil des lois, changer de regard. */
  quitter(): void; lois(): void; axiome(): void;
}

/** Une bête proche : sa place, vers où elle regarde (sinus et cosinus de son cap), et combien elle est baissée. */
interface Bete { a: Animal; x: number; z: number; y: number; r: number; haut: number; s: number; q: number; bas: number }
/** Masse d'un corps (kg), et ce que chaque vêtement oppose au froid (m²K/W). */
const MASSES = { homme: 70, femme: 58, enfant: 25 } as const;
const LAINE: Partial<Record<Habit, number>> = { pagne: 0.02, drape: 0.09, cape: 0.09, tunique: 0.1, robe: 0.1, corsage: 0.03 };
const MOTS: Record<Sensation, [string, string]> = {
  cuit: ['Le feu te brûle.', 'Recule !'], etouffe: ['Tu étouffes.', 'Il te faut de l’air.'], saigne: ['Tu saignes.', 'Une poignée de fibres serrée sur la plaie arrêterait le sang.'],
  gele: ['Tes doigts ne répondent plus.', 'Sors du vent et de l’eau, marche, ou tu t’endormiras dans le froid.'], brule: ['Ta tête bout.', 'De l’ombre, de l’eau, plus d’effort.'],
  jambe: ['Ta jambe ne te porte plus.', 'Un os met quarante jours à se ressouder.'], desseche: ['La tête te tourne.', 'Il te faut de l’eau douce, vite.'],
  froid: ['Tu as froid.', 'Tu trembles : c’est ton corps qui se chauffe. Marcher réchauffe aussi.'], chaud: ['Tu as trop chaud.', 'Tu sues, et cette eau te manquera.'],
  soif: ['Tu as soif.', 'Cherche une rivière ou un lac.'], sommeil: ['Tu tombes de sommeil.', 'Il te faut un lit : des bâtons, une corde et des fibres.'], faim: ['Tu as faim.', 'Ton corps prend sur ses réserves.'], mouille: ['Tu es trempé.', 'Mouillé, un vêtement ne tient plus chaud.'],
};
const FINS: Record<Cause, string> = { froid: 'Le froid a arrêté son cœur.', chaud: 'Son sang était trop chaud.', soif: 'Il n’avait plus assez d’eau.', faim: 'Il avait tout brûlé.', sang: 'Il s’est vidé de son sang.', noyade: 'L’eau a rempli ses poumons.', feu: 'Le feu avait pris sa peau.', air: 'L’air ne portait plus assez d’oxygène.', chute: 'Rien ne tient à cette vitesse.', souffle: 'L’explosion était trop près.', lion: 'Ses crocs serraient sa gorge : l’air ne passait plus.' };
const DESSINS: Record<Sorte, Picto> = { bois: 'branche', vert: 'vert', buche: 'buche', baton: 'baton', pierre: 'pierre', eclat: 'eclat', taillant: 'taillant', fibre: 'fibre', corde: 'corde', fruit: 'fruit', viande: 'viande', cuite: 'cuite', peau: 'peau', planche: 'planche', polie: 'polie', terre: 'motte', sable: 'sable', argile: 'argile', malachite: 'minerai', cassiterite: 'minerai', hematite: 'minerai', quartz: 'minerai', houille: 'charbon', charbon: 'charbon', crue: 'brique', brique: 'brique', potcru: 'pot', pot: 'pot', plein: 'potplein', cuivre: 'lingot', etain: 'lingot', bronze: 'lingot', fer: 'lingot', or: 'lingot', loupe: 'minerai', orage: 'orage', balle: 'balles', soufflet: 'soufflet', cendre: 'cendre', verre: 'verre', acier: 'lingot', mer: 'potplein', sel: 'sel' };
/** Ce que l'on ramasse d'un tas : la terre reste terre, la roche est faite de pierres. */
const EN_SAC: Partial<Record<NomTerre, Sorte>> = { humus: 'terre', limon: 'terre', sable: 'sable', argile: 'argile' }, EN_TAS: Partial<Record<Sorte, NomTerre>> = { terre: 'limon', sable: 'sable', argile: 'argile' };
const enSac = (m: NomTerre): Sorte => EN_SAC[m] ?? (estMinerai(m) ? m : 'pierre');
/** Ce qu'une main en prend (m³). */
const POIGNEE = (m: NomTerre): number => (EN_SAC[m] ? 0.0018 : estMinerai(m) ? MATIERES[m].masse / TERRES[m].rho : 0.0003);
/** Ce que l'on apprend en entrant dans une couche. */
const COUCHES: Partial<Record<NomTerre, string>> = {
  humus: 'Des feuilles mortes devenues terre : c’est là que tout pousse.', limon: 'Elle tient droite sur deux ou trois mètres. Une galerie d’un mètre de large y tient seule, pas plus.',
  sable: 'Rien ne tient ses grains : une paroi droite s’éboule.', argile: 'Ses grains se collent : elle tient debout, et ne laisse pas passer l’eau.', gravier: 'Une rivière est passée ici.',
  alteree: 'La pluie et le temps l’ont pourrie. La vraie roche est dessous.', glace: 'De la neige, tassée par son propre poids.',
};
/** Ce que peut creuser le Marcheur d'un coup (J), et jusqu'où (m) : la roche ne l'arrête pas. */
/** Ce qu'un adulte apporte et pose en un geste, sur un chantier (kg) : une minute de travail, compté comme le reste du monde. */
const CHARGE = 160;
const POUVOIR = 9e7, LARGE = 0.75;
const LE_METAL = { fer: 'Fer', etain: 'étain', cuivre: 'cuivre', or: 'or' } as const;
/** Ce que les mains tiennent pendant l'ouvrage : gauche, droite. */
const EN_MAINS = (r: Resultat): [Sorte | null, Sorte | null] => { if (r.mains) return r.mains; const l = (Object.keys(r.prend) as Sorte[]); return l[0] === 'pierre' ? ['pierre', 'pierre'] : l.length > 1 ? [l.find((x) => x === 'baton' || x === 'vert') ?? l[0], l.find((x) => x === 'eclat' || x === 'taillant') ?? l[1]] : l[0] === 'fibre' ? ['fibre', null] : ['bois', 'bois']; };
const CALME = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Couché sans bouger, il s'endort (s) ; mort, le Marcheur se relève (s). */
const ENDORT = 5, RELEVE = 5;
/** Hauteur du siège où cette personne s'est vraiment assise, pour un adulte (m). */
const SIEGE = 0.45;
/** Depuis le milieu du lit : où il se tient pour s'y asseoir, où sont ses pieds une fois allongé (m) ; ce que le matelas garde de sa chaleur (m²K/W). */
const BORD = 0.3, CHEVET = [0.74, 0.64], MATELAS = 0.3;

export class Incarnation extends Mene {
  readonly choses: Choses; readonly chantiers: Chantiers; private fin = false; private pluieVue = 0; private solVu = 0; /** Combien la terre l'entoure : ni soleil, ni pluie, ni vent, et la même chaleur jour et nuit. */ private abri = 0; private couches = new Set<string>(); private ditSol = -99; private recu = { kg: 0, haut: 0, t: 0 };
  private readonly papier: PresseDuMonde;
  private m!: Milieu;
  private arbres: (Arbre & { x: number; z: number; y: number })[] = []; private luArbres = -9; private planteA = { x: 1e9, z: 0 };
  private heurts: Heurt[] = [];
  private readonly recoltes: Recoltes;
  private readonly jauges: Jauges;
  private readonly sacs = new Map<Personne, Sac>();
  private choisis: Sorte[] = []; /** L'objet dont on regarde la fiche, et ce que l'on regarde dans un coffre. */ private vu: Chose | null = null; private auCoffre: Sorte | null = null; private genre = 'tout'; /** Entre plusieurs formes possibles, celle que l'on a choisie. */ private forme = ''; private va: { o: Atelier; x: number; z: number; cap: number; t: number } | null = null; private coupA = 0; private readonly inventaire: Inventaire; private readonly aPorteeDeMain = new WeakMap<Sac, (string | null)[]>(); private rapidesLu = '';
  readonly ateliers: Ateliers; private chantier: { o: Atelier; t: number } | null = null; private affute: Chose | null = null; readonly structures: Structures; readonly table: Table; readonly edifices: Edifices; readonly architecte: Architecte; readonly armurier: Armurier; /** Dessinée, elle attend une forge chaude. */ private aForger: Dessin | null = null; private cahier = new Set<Fait>(); private vuLabo: Fait | 'cahier' | null = null; private courant: string | null = null; private labT = 0; private macon: { e: Edifice; t: number } | null = null; private montage: { f: Forme; t: number } | null = null; private assis: { x: number; y: number; z: number; X: number; Z: number; devant: [number, number]; cap: number; haut: number } | null = null; private elan = { vy: 0, F: 0, t: 0 }; private vers2: number | null = null;
  private ouvrage: { r: Resultat; T: number; mains: [Sorte | null, Sorte | null] } | null = null; private chauffe = 0; private combustible: Sorte | null = null;
  readonly feux: Feux; private readonly bucheron: Bucheron; private bruleDit = -99; private vise3: { quoi: 'prendre' | 'tas' | 'fibre' | 'broche' | 'debris' | 'gravat' | 'four' | 'allumer' | 'puiser' | 'cendre' } | null = null; private enBouche: Sorte | null = null; private herbe = false; private sacLu = '';
  private betes: Bete[] = [];
  private readonly suites = new WeakMap<Animal, { couche: number; sang: number; verse: number; x: number; z: number; m: THREE.Matrix4 | null; porteur: Porteur }>();
  /** Lui, tel qu'un lion le trouve. */
  readonly homme: Homme;
  private readonly broches: Broches; private panse = false; private mordA = 0; private guetA = -99;
  /** Où il était, en pas et sur le globe : tout se mesure depuis là. */
  private ici = { x: 0, z: 0, l: { latitude: 0, longitude: 0 } as Lieu };
  private vAvant: V3 = [0, 0, 0];
  private milieuAvant = 'sol';
  private seme = false;
  private version = -1;
  private fov = 50;
  private pres = 0;
  private vus = 0;
  private dernier: Vue['corps'] = null;
  /** Sa vie d'humain ; `null` : c'est le Marcheur. */
  vie: Vivant | null = null;
  private lois!: LoisVie;
  private ciel: { T: number; pluie: number; salee: boolean; o2: number; P: number } = { T: 293, pluie: 0, salee: true, o2: 0.21, P: 101325 };
  private readonly traces: Traces;
  private jour = 0; private couche = 0; private fini = 0; private luA = -9; private dits = new Map<Sensation, number>(); private horloge = 0; private boit = false; private peinte = ''; private expire = 0; private saigneA = 0;

  constructor(humanite: Humanite, toile: HTMLCanvasElement, readonly marche: Marche, private autourDeLui: Alentour) {
    const presse = new PresseDuMonde();
    super(humanite, toile, presse);
    this.papier = presse;
    this.ici.l = marche.lieu;
    this.choses = new Choses(this.groupe, Array.from({ length: 6 }, (_, q) => { const r = 0.055 + 0.035 * h(q + 70); return { plis: caillou(r, q), r, p: [0, 0, 0] as P3, souleve: h(q + 40) }; }), { couteau: [0, 0, 0], lance: [0, 0, 0], arc: [0, 0, 0] }, 12, presse, true);
    this.choses.eclate = (x, y, z, e) => this.eclater(x, y, z, e);
    this.choses.casse = (o) => this.brise(o);
    this.bucheron = new Bucheron(this.groupe, presse);
    this.feux = new Feux(this.groupe, presse, {
      fond: (x, z) => this.fond(x, z), lire: (x, z) => (this.place3.eau(x, z) !== null ? null : this.autourDeLui.prairie(this.la(x, z))),
      brule: (x, z, arbre) => { this.autourDeLui.bruler(this.la(x, z), arbre); if (arbre) this.luArbres = -9; },
      court: () => this.autourDeLui.dire('Le feu gagne l’herbe.', 'Il court avec le vent, et monte les pentes. L’eau et le sol nu l’arrêtent.'),
    });
    this.chantiers = new Chantiers(this.groupe, presse, {
      sol: (l) => this.autourDeLui.brut(l), coupe: (l) => this.autourDeLui.coupe(l), filons: (l) => this.autourDeLui.filons(l), nappe: (l) => this.autourDeLui.nappe(l), R: () => this.m.R,
      tenu: (x, z, y) => { const b = this.edifices?.la.length ? this.edifices.dessus(x, z, y + 0.12) : null; if (b !== null && b > y - 0.35) return true; const s = this.structures; if (!s?.la.length) return false; const d = s.dessus(x, z, y + 0.12); return (d !== null && d > y - 0.35) || s.touche(x, y - 0.1, z, 0.1); },
      tombe: (x, z, y, kg, haut) => { const p = this.prise; if (Math.hypot(x - p.x, z - p.z) < 0.4 && Math.abs(y - p.y) < 1.8 * p.taille) { this.recu.kg += kg; this.recu.haut = Math.max(this.recu.haut, haut); this.recu.t = 0.35; } },
    });
    this.traces = new Traces(this.groupe, presse);
    this.homme = new Homme(marche); this.broches = new Broches(this.groupe, presse); this.ateliers = new Ateliers(this.groupe, presse, (x, z) => this.fond(x, z));
    this.structures = new Structures(this.groupe, presse, (x, z) => this.fond(x, z), (quoi, _p, f) => this.craque(quoi, f));
    this.table = new Table(document.getElementById('v-table')!, (n) => this.picto(n), { fermer: () => this.fermer(), poser: (d) => { this.fermer(); this.structures.montrer(d); this.autourDeLui.dire('Choisis sa place.', 'Tourne-toi, recule : le plan suit ton regard. Le bouton de la main le pose.'); } });
    this.edifices = new Edifices(this.groupe, presse, { fond: (x, z) => this.fond(x, z), coupe: (x, z) => this.autourDeLui.coupe(this.la(x, z)), nappe: (x, z) => this.autourDeLui.nappe(this.la(x, z)) }, (quoi, p, e) => this.cede(quoi, p, e), (_x, _z, _y, kg, haut) => { this.recu.kg += kg; this.recu.haut = Math.max(this.recu.haut, haut); this.recu.t = 0.2; });
    this.architecte = new Architecte(document.getElementById('v-maison')!, (n) => this.picto(n), { fermer: () => this.fermer(), poser: (d) => { this.fermer(); this.structures.cacher(); this.edifices.montrer(d); this.autourDeLui.dire('Choisis sa place.', 'Tourne-toi, recule : le plan suit ton regard. Le bouton de la main le pose.'); } });
    this.armurier = new Armurier(document.getElementById('v-arme')!, (n) => this.picto(n), { fermer: () => this.fermer(), forger: (d) => this.forgerArme(d) });
    try { for (const f of JSON.parse(localStorage.getItem('axiome.cahier') ?? '[]') as unknown[]) if (typeof f === 'string' && Object.hasOwn(FAITS, f)) this.cahier.add(f as Fait); } catch { /* rien d'écrit */ }
    this.inventaire = new Inventaire(document.getElementById('v-sac')!, (n) => this.picto(n), (quoi, cle) => this.toucher(quoi, cle));
    this.recoltes = new Recoltes(this.groupe, presse);
    this.jauges = new Jauges(document.getElementById('jauges')!, document.getElementById('effets-corps')!, (n) => this.picto(n)); this.jauges.fermer();
    this.groupe.visible = false;
    this.etat = 'esprit';
    this.regard.lacet = this.prise.cap = Math.atan2(-Math.cos(marche.cap), Math.sin(marche.cap));
    // Il dort depuis longtemps quand on arrive.
    for (let i = 0; i < 160; i++) this.gestes.avancer(0.05, this.prise, { dort: true, main: false, porte: null, haut: this.etre(this.nomCorps).e.haut });
    this.ecouter(); this.fermer();
    const clic = (id: string, f: () => void) => { const b = document.getElementById(id)!; b.onclick = () => { this.fermer(); f(); b.blur(); }; };
    clic('b-quitter', () => this.quitter()); clic('b-lois', () => this.autourDeLui.lois()); clic('b-axiome', () => this.autourDeLui.axiome()); clic('b-ailleurs', () => this.ailleurs()); clic('b-table', () => this.dessiner()); clic('b-arme', () => this.armer()); clic('b-maison', () => this.architecturer()); clic('b-pioche', () => this.naitrePioche()); clic('b-forge', () => this.naitreAteliers()); const laisser = () => { this.structures.cacher(); this.edifices.cacher(); }; clic('b-laisser', laisser); addEventListener('keydown', (e) => { if (e.code === 'Escape') laisser(); });
    this.ecrire();
  }

  // --- Entrer, quitter ---
  /** Il se réveille, et l'on voit par-dessus son épaule. */
  entrer(regard: { lacet: number; leve: number }): void {
    this.etat = 'marcheur'; this.actif = true;
    // L'œil part de derrière lui, où qu'il ait été la dernière fois.
    const { x, y, z } = this.prise, l = regard.lacet;
    this.place.set(x - Math.cos(l) * 4.6, y + 3.1, z + Math.sin(l) * 4.6); this.depart.copy(this.place); this.fondu = 0;
    this.regard = { lacet: regard.lacet, leve: Math.max(-0.45, Math.min(-0.08, regard.leve)) };
    this.ecrire();
  }
  /** Le regard s'en va ; lui s'endort où il est, ou tombe s'il volait. Dans l'autre sens, c'est au monde d'y ramener le regard. */
  quitter(): void { if (this.etat !== 'humain') this.autourDeLui.quitter(); }
  endormir(): void {
    if (this.etat === 'esprit') return;
    this.etat = 'esprit'; this.lacher(); this.actif = false; this.fermer();
    if (document.pointerLockElement) document.exitPointerLock();
    // Son pouvoir l'arrête, puis le lâche : il tombe droit, là où l'on regarde.
    const p = this.prise;
    if (p.milieu === 'vol') { p.milieu = 'air'; p.vx = p.vz = 0; }
    this.ecrire();
  }
  /** Quand une page s'ouvre par-dessus, il attend. */
  ecouterOu(oui: boolean): void { if (this.etat !== 'esprit' && this.actif !== oui) { this.actif = oui; if (!oui) this.lacher(); } }
  protected ailleurs(): void { this.fermer(); this.autourDeLui.ailleurs(); }
  pesanteur(): void { /* dans le monde, la pesanteur est une loi : elle se change dans l'œil des lois */ }
  protected autreApparence(): void { super.autreApparence(); this.autourDeLui.dire(APPARENCES[this.apparence].titre, ''); }

  // --- La forme humaine : plus aucun pouvoir, et un corps qui peut mourir ---
  devenir(q: Personne): void {
    if (this.etat !== 'marcheur') return;
    super.devenir(q);
    const { forme, habits, nom } = PERSONNES[q];
    this.vie = new Vivant(MASSES[forme], habits.reduce((s, x) => s + (LAINE[x] ?? 0), 0));
    this.luA = -9; this.couche = this.fini = 0; this.boit = false; this.peinte = ''; this.dits.clear(); this.parle = this.t;
    this.autourDeLui.dire(`${nom}.`, 'Tu n’as plus aucun pouvoir. Tu redeviendras le Marcheur en dormant dans un lit, ou en mourant.');
  }
  redevenir(): void {
    if (this.etat !== 'humain' || !this.libere) return;
    super.redevenir();
    this.vie = null; this.boit = false; this.gestes.frisson = this.gestes.lourd = this.gestes.boiterie = 0; this.gestes.serre = false; this.jauges.fermer(); this.recoltes.porter(null, this.etre(this.nomCorps).e, this.groupe, null, 0); this.ouvrage = null; this.chantier = null; this.montage = null; this.assis = null; if (this.lit) this.prise.posture = 'debout'; this.affute = null; document.getElementById('rapides')!.hidden = true; this.rapidesLu = ''; this.recoltes.travailler(null, this.etre(this.nomCorps).e, this.groupe); this.recoltes.mordre(null, this.etre(this.nomCorps).e, this.groupe); this.fermer(); this.traces.fracture(null, [0, 0, 0]); document.getElementById('voile')!.style.opacity = '0';
    this.autourDeLui.dire('Le Marcheur.', 'Tout t’est de nouveau permis.');
  }
  /** Il dort vraiment : il s'est couché, et il ne bouge plus. */
  /** Le lit où il est, ou vers lequel il marche. */
  private lit: { o: Atelier; va: boolean; pres: boolean; t: number; cote: 1 | -1; y: number } | null = null;
  get endormi(): boolean { return !!this.vie && !this.vie.mort && (this.vie.evanoui || this.couche > ENDORT); }
  protected get libere(): boolean { return this.endormi || !!this.vie?.mort; }
  protected get inerte(): boolean { return !!this.vie?.evanoui; }
  /** De l'eau à ses pieds, devant lui, ou tout autour. */
  private get eauPres(): boolean {
    const p = this.prise;
    return [0, 0.5, 1].some((d) => { const [x, z] = [p.x + Math.cos(p.cap) * d, p.z - Math.sin(p.cap) * d], e = this.place3.eau(x, z); return e !== null && Math.abs(e - p.y) < 1.6; });
  }
  private aBoire = false;
  /** Le sac de la personne qu'il est : elle le garde quand il redevient le Marcheur. */
  get sac(): Sac { let s = this.sacs.get(this.personne); if (!s) this.sacs.set(this.personne, s = Sac.pour(MASSES[PERSONNES[this.personne].forme])); return s; }
  protected get sacVu(): boolean { return !!this.vie && !this.vie.mort && !this.inerte; }
  protected get offre(): { picto: Picto; nom: string; avant?: boolean; faire: () => void } | null {
    const v = this.vie, p = this.prise, S = this.structures;
    if ((S.fantome || this.edifices.fantome) && !p.action && p.milieu !== 'eau' && !this.homme.tenue && !v?.mort) return { avant: true, picto: 'pose', nom: 'Bâtir ici', faire: () => (S.fantome ? this.fonderForme() : this.fonderMaison()) };
    const site = p.milieu === 'sol' && !p.action && this.edifices.la.length ? this.edifices.aFinir(p.x, p.z) : null; if (!v && site && this.etat === 'marcheur') return { avant: true, picto: 'maison', nom: `Finir ${site.plan.nom}`, faire: () => { this.edifices.achever(site); this.autourDeLui.dire('C’est bâti.', 'L’échafaudage s’en va : elle ne tient plus que par elle-même.'); } };
    if (!v && this.etat === 'marcheur' && p.milieu === 'sol' && !this.assis) { const s = this.siege(); if (s) return s; }
    if (!v || v.mort || p.action || p.vise || this.homme.tenue || this.lit) return null;
    const boire = this.aBoire && !this.boit && v.eau >= 0.05 && !(this.choses.tenu && v.soif < 0.004);
    const eau = () => ({ picto: 'goutte' as const, nom: this.ciel.salee ? 'Boire l’eau de mer' : 'Boire', faire: () => { this.boit = true; if (p.milieu === 'sol') this.posture('assis', 'prie'); } });
    if (boire && v.soif > 0.012) return eau();
    if (p.milieu === 'sol') {
      const lien = v.coule > 3e-5 && (['fibre', 'corde'] as const).find((s) => this.sac.nombre(s) > 0);
      if (lien) return { avant: true, picto: 'panse', nom: 'Serrer la plaie', faire: () => { if (p.agir('nouer')) { this.panse = true; this.combustible = lien; } } };
      const b = this.broches.pret(p.x, p.z);
      if (b) return { avant: true, picto: 'cuite', nom: b.m.etat === 'cuit' ? 'Prendre la viande grillée' : 'Ôter la viande brûlée', faire: () => { if (p.agir('cueillir')) this.vise3 = { quoi: 'broche' }; } };
      const f = this.feux.aPortee(p.x, p.z);
      if (f && f.etat !== 'cendre' && this.sac.nombre('viande') && this.broches.peut(f.x, f.z)) return { avant: true, picto: 'cuite', nom: 'Cuire la viande', faire: () => { if (p.agir('nourrir')) this.combustible = 'viande'; } };
      const at = this.ateliers.aPortee(p.x, p.z);
      if (at && !at.c.fini && at.c.suivante(this.sac)) return { avant: true, picto: at.c.quoi, nom: `Continuer ${LE[at.c.quoi]}`, faire: () => this.batir(at) };
      const four = this.offreFour(); if (four) return four;
      const arme = this.offreArme(); if (arme) return arme;
      const fo = S.aFinir(p.x, p.z);
      if (fo && S.peut(fo, this.sac)) return { avant: true, picto: 'equerre', nom: `Continuer ${fo.plan.nom}`, faire: () => this.batirForme(fo) };
      if (site && this.apporter(site, true) > 0) return { avant: true, picto: 'maison', nom: `Continuer ${site.plan.nom}`, faire: () => this.maconner(site) };
      const c = f && this.aBruler(f);
      if (f && c) return { avant: true, picto: 'flamme', nom: `Nourrir le feu : ${MATIERES[c].nom}`, faire: () => { if (p.agir('nourrir')) this.combustible = c; } };
      if (f && f.etat === 'braise' && f.bois > 0.05) return { avant: true, picto: 'souffle', nom: 'Souffler sur la braise', faire: () => { p.agir('souffler'); } };
      const t = this.recoltes.aPortee(p.x, p.z);
      if (t) return { picto: DESSINS[t.sorte], nom: `Prendre ${MATIERES[t.sorte].nom}`, faire: () => { if (this.tient(t.sorte) && p.agir('ramasser')) this.vise3 = { quoi: 'prendre' }; } };
      if (this.feux.cendres(p.x, p.z)) return { picto: 'cendre', nom: 'Prendre la cendre', faire: () => { if (this.tient('cendre') && p.agir('ramasser')) this.vise3 = { quoi: 'cendre' }; } };
      const debris = S.debris(p.x, p.z);
      if (debris) return { picto: DESSINS[debris.sorte], nom: `Prendre ${MATIERES[debris.sorte].nom}`, faire: () => { if (this.tient(debris.sorte) && p.agir('ramasser')) this.vise3 = { quoi: 'debris' }; } };
      const gravat = this.edifices.la.length ? this.edifices.debris(p.x, p.z) : null;
      if (gravat) return { picto: DESSINS[gravat.sorte], nom: `Prendre ${MATIERES[gravat.sorte].nom}`, faire: () => { if (this.tient(gravat.sorte) && p.agir('ramasser')) this.vise3 = { quoi: 'gravat' }; } };
      const mort = this.depouille();
      // D'abord le trait resté dans ce corps, puis sa chair, puis les pierres autour.
      if (mort) return { avant: this.choses.aPortee(p)?.etat !== 'dans', picto: this.lame() ? 'viande' : 'eclat', nom: this.lame() ? 'Dépecer' : 'Il faut une lame', faire: () => { if (this.lame()) p.agir('depecer'); else this.autourDeLui.dire('Il faut une lame.', 'La peau est trop solide pour des mains. Deux pierres frappées donnent un éclat tranchant.'); } };
      const o = this.recoltes.sacLaisse(p.x, p.z);
      if (o) return { picto: 'sac', nom: 'Reprendre ce que contient ce sac', faire: () => { this.sac.reprendre(o); this.recoltes.vider(o); if (!o.vide) this.autourDeLui.dire('Ton sac est plein.', 'Le reste est encore là.'); } };
    }
    if (boire && !(this.ciel.salee && this.sac.nombre('pot'))) return eau();
    if (this.aBoire && p.milieu === 'sol' && this.sac.nombre('pot')) return { picto: 'potplein', nom: this.ciel.salee ? 'Remplir le pot d’eau de mer' : 'Remplir le pot', faire: () => { if (p.agir('ramasser')) this.vise3 = { quoi: 'puiser' }; } };
    const fini = p.milieu === 'sol' ? S.aFinir(p.x, p.z) : null;
    if (fini) return { picto: 'equerre', nom: `Il manque ${this.lister(S.manque(fini))}`, faire: () => this.autourDeLui.dire(`Il manque ${this.lister(S.manque(fini))}.`, 'Rapporte-les ici : elles se poseront à leur place.') };
    if (site) { const m = this.reclame(site); return { picto: 'maison', nom: `Il manque ${m}`, faire: () => this.autourDeLui.dire(`Il manque ${m}.`, 'Garde-les sur toi, dans un coffre tout près, ou creuse à côté : la terre et les pierres remuées servent aussi.') }; }
    const siege = p.milieu === 'sol' && !this.assis ? this.siege() : null; if (siege) return siege;
    const tas = p.milieu === 'sol' ? this.tas(true) : null; if (tas) return { picto: DESSINS[tas], nom: `Prendre ${MATIERES[tas].nom}`, faire: () => { if (this.tient(tas) && p.agir('ramasser')) this.vise3 = { quoi: 'tas' }; } };
    const la = p.milieu === 'sol' ? this.ateliers.aPortee(p.x, p.z) : null;
    // Un caillou de plus ne vaut pas l'ouvrage devant soi ; un outil ou une flèche à terre, si.
    const devant = (this.choses.aPortee(p)?.r ?? 1) > 0.04;
    if (la && !la.c.fini) return { avant: devant, picto: la.c.quoi, nom: `Il manque ${this.manque(la)}`, faire: () => this.autourDeLui.dire(`Il manque ${this.manque(la)}.`, 'Rapporte-les ici : elles se poseront à leur place.') };
    if (la?.c.quoi === 'lit') return { avant: true, picto: 'lit', nom: 'Dormir', faire: () => { this.lit = { o: la, va: true, pres: false, t: 0, cote: this.ateliers.cote(la, p.x, p.z), y: 0 }; } };
    if (la) return { avant: devant, picto: la.c.quoi, nom: la.coffre ? 'Ouvrir le coffre' : la.four ? `Voir ${LE[la.c.quoi]}` : la.fiole ? 'Faire une expérience' : la.c.quoi === 'armurerie' ? 'Dessiner une arme' : 'Travailler à l’établi', faire: () => { if (la.c.quoi === 'armurerie') return this.armer(); document.getElementById('b-sac')!.click(); if (la.coffre || la.four || la.fiole) { this.genre = la.coffre ? 'coffre' : la.fiole ? 'labo' : 'four'; this.dessinerSac(); } } };
    if (this.herbe && p.milieu === 'sol' && p.posture === 'accroupi') return { picto: 'fibre', nom: 'Arracher des fibres', faire: () => { if (this.tient('fibre') && p.agir('cueillir')) this.vise3 = { quoi: 'fibre' }; } };
    return null;
  }
  // --- Le four et la forge ---
  /** L'ouvrage qui a un feu, sous ses mains. */
  private get fourneau(): Atelier | null { const { x, z } = this.prise, a = this.ateliers.aPortee(x, z); return a?.four ? a : this.ateliers.aPortee(x, z, 'forge') ?? this.ateliers.aPortee(x, z, 'four'); }
  private feuVoisin(o: Atelier): boolean { return this.feux.foyers.some((f) => f.etat !== 'cendre' && f.T > 350 && Math.hypot(f.x - o.x, f.z - o.z) < 7) || this.ateliers.la.some((a) => a !== o && a.four?.allume && a.four.T > 350 && Math.hypot(a.x - o.x, a.z - o.z) < 7); }
  /** Le geste que ce feu attend le plus. */
  private offreFour(): { picto: Picto; nom: string; avant?: boolean; faire: () => void } | null {
    const o = this.fourneau, f = o?.four, p = this.prise; if (!o || !f) return null;
    if (f.prets.length) { const s = f.prets[0].s; return { avant: true, picto: DESSINS[s], nom: `Sortir ce qui est prêt`, faire: () => { if (p.agir('cueillir')) { this.vise3 = { quoi: 'four' }; this.faceA(o); } } }; }
    if (!f.allume && f.combustible > 0.05) return { avant: true, picto: 'flamme', nom: `Allumer ${LE[f.quoi]}`, faire: () => this.allumer() };
    if (veutAir(f)) return { avant: true, picto: this.aSoufflet(o) ? 'soufflet' : 'souffle', nom: this.aSoufflet(o) ? 'Actionner le soufflet' : 'Souffler sur le feu', faire: () => this.pomper() };
    return null;
  }
  private aSoufflet(o: Atelier): boolean { return o.c.quoi === 'forge' || this.sac.nombre('soufflet') > 0; }
  private faceA(o: Atelier): void { this.vers2 = Math.atan2(this.prise.z - o.z, o.x - this.prise.x); }
  /** Prendre du feu tout près ; sinon, le faire naître en frottant deux bois. */
  private allumer(): void {
    const o = this.fourneau; if (!o?.four) return; this.fermer();
    if (nourritBraise(this.air.o2) <= 0) return this.autourDeLui.dire('Rien ne brûle ici.', 'Il n’y a plus assez d’oxygène dans l’air.');
    if (this.feuVoisin(o)) { if (this.prise.agir('nourrir')) { this.vise3 = { quoi: 'allumer' }; this.combustible = 'bois'; this.faceA(o); } return; }
    const r = choix(['bois'], (x) => this.sac.nombre(x)); const feu = Array.isArray(r) ? r.find((x) => x.feu) : null;
    if (feu) { this.assembler(feu); this.faceA(o); } else this.autourDeLui.dire('Il te faut une flamme.', 'Fais un feu tout près. Ou frotte deux bois secs, avec une poignée de fibres.');
  }
  private pomper(): void {
    const o = this.fourneau, p = this.prise; if (!o?.four) return; this.fermer();
    if (!this.aSoufflet(o)) { if (p.agir('souffler')) this.faceA(o); return; }
    const forge = o.c.quoi === 'forge'; if (!forge && this.ateliers.cote(o, p.x, p.z) < 0) return this.autourDeLui.dire('Passe devant.', 'L’air doit entrer par sa bouche.');
    if (p.agir('pomper')) this.aller(o, forge ? -0.92 - 0.44 * p.taille : 0, forge ? 0 : 1.08 + 0.32 * p.taille, forge ? 0 : Math.PI / 2);
  }
  /** Se placer où le geste porte. `cap` : dans le repère de l'ouvrage. */
  private aller(o: Atelier, x: number, z: number, c: number): void { const [X, , Z] = this.ateliers.point(o, x, 0, z); this.va = { o, x: X, z: Z, cap: o.cap + c, t: 0 }; this.vers2 = null; }
  /** Ce que contient le four, et l'air qu'on lui donne ; le métal que l'on bat. */
  private chauffer(dt: number, monde: number): void {
    const p = this.prise, A = this.ateliers, a = p.action?.nom, air = this.air, v = this.va, fx = this.feux;
    if (v) {
      if (a !== 'pomper' && a !== 'forger') { this.va = null; v.o.bat = -1; }
      else {
        const [dx, dz] = [v.x - p.x, v.z - p.z], d = Math.hypot(dx, dz), k = Math.min(d, 1.1 * dt) / (d || 1), c = v.cap - p.cap; v.t += dt;
        if (v.t < 2.5) { p.x += dx * k; p.z += dz * k; } p.cap += Math.atan2(Math.sin(c), Math.cos(c)) * Math.min(1, 5 * dt);
        if (a === 'pomper' && p.action!.t * DUREES.pomper > 1.2) {
          const f = v.o.four!; v.o.bat = Math.max(0, v.o.bat) + dt * 5.2 * (0.6 + 0.4 * p.force); f.souffle += (Math.min(1, 0.45 + 0.55 * p.force) - f.souffle) * Math.min(1, dt * 1.5);
          if (this.vie) this.vie.manque += 260 * dt; p.souffle = Math.max(0.2, p.souffle - dt / 60);
          if (!f.allume || f.prets.length) { p.action = null; if (!f.allume) this.autourDeLui.dire('Le feu est mort.', 'Il n’avait plus rien à brûler.'); }
        }
      }
    }
    fx.choc.chaud = 0;
    if (a === 'forger' && v) {
      const s = p.action!.t * DUREES.forger, n = Math.floor(s / 0.96 - 0.38), [x, y, z] = A.point(v.o, ENCLUME.x, ENCLUME.y, 0.12 * A.cote(v.o, p.x, p.z)); Object.assign(fx.choc, { x, y, z, chaud: 1 });
      if (n > this.coupA && s > 1) { fx.choc.force = 1; if (!CALME) this.heurtee = Math.max(this.heurtee, 0.1); if (this.vie) this.vie.manque += 700; } this.coupA = n;
    }
    fx.brasiers = [];
    for (const o of A.la) {
      const f = o.four; if (!f) continue; const avant = f.prets.length, brulait = f.allume;
      if (o.bat < 0) f.souffle = Math.max(0, f.souffle - dt / 6);
      f.avancer(monde, { T: air.T, o2: air.o2 }); const b = brasier(o, (q, x, y, z) => A.point(q, x, y, z)); if (b) fx.brasiers.push(b);
      if (!this.vie || Math.hypot(o.x - p.x, o.z - p.z) > 12) continue;
      if (f.prets.length && !avant) this.autourDeLui.dire('C’est prêt.', f.prets.every((q) => q.etat === 'eclate') ? 'Mais quelque chose a éclaté.' : `Le four est à ${Math.round(f.T / 10) * 10} degrés.`);
      else if (brulait && !f.allume && f.vise) this.autourDeLui.dire('Le feu est mort.', 'Il n’avait plus rien à brûler.');
    }
  }
  private sortir(tout: boolean): void {
    const f = this.fourneau?.four; if (!f) return; let dit: [string, string] | null = null; const [x, z] = this.devantSoi(0.5);
    for (const q of [...(tout ? f.prets : f.charge)]) { const r = f.sortir(q, (s) => MATIERES[s].masse); dit = !dit || !Object.keys(r.donne).length ? r.dit : dit; for (const [s, n] of Object.entries(r.donne) as [Sorte, number][]) for (let i = this.sac.mettre(s, n); i < n; i++) { this.recoltes.poser(s, x, z); this.luArbres = -9; } }
    let c = 0; while (f.cendre >= CENDRE && this.sac.mettre('cendre')) { f.cendre -= CENDRE; c++; }
    if (dit) this.autourDeLui.dire(...dit); else if (c) this.autourDeLui.dire('De la cendre.', 'Avec du sable et un four bien chaud, elle fait du verre.');
  }
  private garnir(s: Sorte, feu: boolean): void {
    const f = this.fourneau?.four, q = BRULE_COMME[s]; if (!f) return; let n = 0;
    while (this.sac.nombre(s) && (feu ? !!q && f.nourrir(q, MATIERES[s].masse) : accepte(f, s) && f.mettre(s, MATIERES[s].masse))) { this.sac.sortir(s); n++; if (feu && n >= 6) break; }
    if (!n) this.autourDeLui.dire('Il est plein.', '');
  }
  /** Une bête morte à ses pieds, avec de la chair à prendre. */
  private depouille(): Animal | null {
    const p = this.prise; let [r, d]: [Animal | null, number] = [null, 1.7];
    for (const b of this.betes) if (b.a.mort && b.a.viande >= MORCEAU) { const w = Math.hypot(b.x - p.x, b.z - p.z) - 0.3 * b.a.espece.corps.taille; if (w < d) [r, d] = [b.a, w]; }
    return r;
  }
  /** De quoi couper : en main, ou dans le sac. */
  private lame(): boolean { return (this.choses.objet?.tranchant ?? 0) > 0.5 || this.sac.nombre('eclat') > 0 || this.sac.nombre('taillant') > 0 || this.sac.outils.some((o) => (o as Objet).tranchant > 0.5); }
  /** Ce que l'on donnerait au feu : ce que l'on a choisi, sinon ce qui prend le mieux. Un feu bien garni ne demande rien. */
  private aBruler(f: Foyer): Sorte | null {
    const c = this.choisis.find((s) => MATIERES[s].brule && this.sac.nombre(s)); if (c) return c;
    if (f.bois > (f.etat === 'flamme' ? 3.2 : 0.5)) return null;
    return (f.etat === 'flamme' ? (['bois', 'buche', 'vert'] as const) : (['fibre', 'bois'] as const)).find((s) => this.sac.nombre(s) > 0) ?? null;
  }
  /** Part d'eau du bois sec qu'il porte : l'air du lieu, la pluie, et ce qu'il a trempé avec lui. */
  private get eauDuBois(): number { return 0.08 + 0.05 * this.ciel.pluie + 0.3 * Math.max(0, (this.vie?.mouille ?? 0) - 0.15); }
  private get air(): Air { const [we, wn] = this.m.vent; return { T: this.ciel.T - 273.15 + 5 * Math.max(-1, Math.min(1, this.jour * 2)), vent: Math.hypot(we, wn) * VENT_AU_SOL, pluie: this.ciel.pluie, o2: this.ciel.o2 }; }
  private tient(s: Sorte): boolean {
    if (this.sac.peut(s)) return true;
    const { sac } = this;
    if (sac.masse + MATIERES[s].masse > sac.force) this.autourDeLui.dire('C’est trop lourd.', 'Tu portes déjà la moitié de ton poids.'); else this.autourDeLui.dire('Ton sac est plein.', 'Pose quelque chose d’abord.');
    return false;
  }
  /** Où il travaille : un établi sous ses mains, et de quoi fendre. */
  private get cadre(): Cadre {
    const lourd = (o: { masse: number }) => (o as Objet).tranchant * o.masse > 0.45, t = this.choses.objet, forge = this.ateliers.aPortee(this.prise.x, this.prise.z, 'forge');
    return { etabli: !!this.ateliers.aPortee(this.prise.x, this.prise.z, 'etabli'), fend: (!!t && lourd(t)) || this.sac.outils.some(lourd), ...(forge?.four ? { forge: Math.floor(forge.four.T / 25) * 25 } : {}) };
  }
  private manque(a: Atelier): string { return this.lister(a.c.manque); }
  private lister(l: [Sorte, number][]): string { return l.map(([s, n]) => (n > 1 ? `${n} ${MATIERES[s].pluriel}` : MATIERES[s].nom)).join(', ').replace(/, ([^,]*)$/, ' et $1'); }
  /** Ouvre un chantier devant lui, là où le sol le permet. */
  private fonder(b: Batisse): Atelier | null {
    const p = this.prise, { dire } = this.autourDeLui, [x, z] = this.devantSoi(PLANS[b].large / 2 + 0.56), cap = p.cap - Math.PI / 2;
    const non = this.place3.eau(x, z) !== null ? 'Pas dans l’eau.' : this.arbres.some((a) => Math.hypot(a.x - x, a.z - z) < 0.6 + a.bois[0].r) ? 'Un arbre prend la place.' : this.feux.foyers.some((f) => f.etat !== 'cendre' && Math.hypot(f.x - x, f.z - z) < 1.1) ? 'Trop près du feu.' : this.ateliers.refus(b, x, z, cap);
    if (non) { dire(non, 'Cherche un endroit plus plat et dégagé.'); return null; }
    const o = this.ateliers.ouvrir(b, x, z, cap); if (this.vie) this.batir(o); return o;
  }
  private batir(o: Atelier): void { if (this.prise.agir('monter')) { this.chantier = { o, t: -1.1 }; this.vers2 = Math.atan2(this.prise.z - o.z, o.x - this.prise.x); this.fermer(); } }
  /** Une pièce après l'autre, de ses mains à leur place, tant qu'il en porte. */
  private monter(dt: number): void {
    const p = this.prise, k = this.chantier; if (!k) return;
    if (p.action?.nom !== 'monter') { this.chantier = null; if (!k.o.c.fini && k.o.c.mis.size === 0) this.ateliers.la.splice(this.ateliers.la.indexOf(k.o), 1); return; }
    if ((k.t += dt * (0.5 + 0.5 * this.vie!.force)) < PAR_PIECE) return;
    k.t = 0;
    const { f, e } = this.etre(this.personne), main = new THREE.Vector3(...e.ou('hand_r', [-0.085, -0.045, 0.01])).applyQuaternion(f.groupe.quaternion).add(f.groupe.position);
    const s = this.ateliers.poser(k.o, this.sac, main), { dire } = this.autourDeLui;
    if (s && k.o.c.suivante(this.sac)) return;
    // Il se relève.
    p.action.t = 1 - 0.45 / DUREES.monter; this.chantier = null;
    if (k.o.c.fini) dire(`${LE[k.o.c.quoi][0].toUpperCase()}${LE[k.o.c.quoi].slice(1)} est prêt${k.o.c.quoi === 'forge' || k.o.c.quoi === 'armurerie' ? 'e' : ''}.`, k.o.c.plan.permet); else dire(`Il manque ${this.manque(k.o)}.`, 'Rapporte-les ici : elles se poseront à leur place.');
  }
  // --- Le laboratoire ---
  private get labo(): Atelier | null { return this.ateliers.aPortee(this.prise.x, this.prise.z, 'laboratoire'); }
  /** Ce qu'il peut verser : ce qu'il porte, et ce qu'il a déjà entamé. */
  private dosesDe(o: Atelier): [Sorte, number][] { return (Object.keys(DOSES) as Sorte[]).map((s): [Sorte, number] => [s, (o.doses.get(s) ?? 0) + this.sac.nombre(s) * DOSES[s]!.par]).filter(([, n]) => n > 0); }
  private verserDose(s: Sorte): void {
    const o = this.labo, f = o?.fiole, d = DOSES[s]; if (!o || !f || !d) return;
    if (!f.peut(s)) { this.autourDeLui.dire('La fiole est pleine.', 'Fais bouillir, ou vide-la.'); return this.dessinerSac(); }
    if (!o.doses.get(s)) { if (!this.sac.sortir(s)) return; o.doses.set(s, d.par); if (d.reste && !this.sac.mettre(d.reste)) this.recoltes.poser(d.reste, ...this.devantSoi(0.5)); }
    f.verser(s); o.doses.set(s, o.doses.get(s)! - 1); if (this.labT - this.litA > 3.5) this.vuLabo = null; this.courant = null; this.dessinerSac();
  }
  /** Ce que l'on voit d'un coup se lit l'un après l'autre. */
  private faits: Fait[] = []; private litA = -9;
  private noter(f: Fait): void { this.litA = this.labT; this.vuLabo = f; this.courant = null; if (!this.cahier.has(f)) { this.cahier.add(f); try { localStorage.setItem('axiome.cahier', JSON.stringify([...this.cahier])); } catch { /* la place manque */ } } }
  private lames(o: Atelier): ['cuivre' | 'etain' | 'fer' | 'or', 'cuivre' | 'etain' | 'fer' | 'or'] | null { const a = (s: Sorte) => this.sac.nombre(s) + (o.doses.get(s) ?? 0) > 0, l = (['fer', 'etain', 'cuivre', 'or'] as const).filter((m) => a(m) || (m === 'fer' && a('acier'))); return l.length > 1 ? [l[0], l[l.length - 1]] : null; }
  private experience(q: string): void {
    const o = this.labo, f = o?.fiole, { dire } = this.autourDeLui; if (!o || !f) return;
    if (q === 'feu') { if (f.chauffe) f.chauffe = false; else if (this.air.o2 < 0.15) dire('Rien ne brûle ici.', 'Il n’y a plus assez d’oxygène dans l’air.'); else if (this.bruler(o)) f.chauffe = true; else dire('Il te faut du charbon.', 'Ou du bois sec : la flamme de la fiole brûle comme les autres.'); }
    else if (q === 'flamme') this.noter(f.flamme());
    else if (q === 'courant') { const l = this.lames(o), v = l && f.tension(...l); if (l && v) { this.noter('pile'); this.courant = `${LE_METAL[l[0]]} et ${LE_METAL[l[1]]} : ${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} volt`; } else dire('Aucun courant.', 'Cette eau ne porte pas assez d’ions. Verse du sel, ou un acide.'); }
    else if (q === 'recueillir') {
      let n = 0; const sel = f.gratter(1000 * MATIERES.sel.masse); for (let i = 0; i < sel; i++) if (!this.sac.mettre('sel')) this.recoltes.poser('sel', ...this.devantSoi(0.5)); while (f.recu >= 2000 && this.sac.nombre('pot')) { this.sac.sortir('pot'); if (!this.sac.mettre('plein')) this.recoltes.poser('plein', ...this.devantSoi(0.5)); f.recu -= 2000; n++; }
      dire(sel && n ? 'Du sel, et de l’eau douce.' : sel ? 'Du sel.' : 'De l’eau douce.', sel ? 'Il était là depuis le début, invisible dans l’eau.' : 'La vapeur n’emporte pas le sel : ce qui retombe est pur.');
    } else if (q === 'cahier') this.vuLabo = this.vuLabo === 'cahier' ? null : 'cahier';
    else if (q === 'vider') { f.vider(); this.vuLabo = null; this.faits = []; this.courant = null; }
    this.dessinerSac();
  }
  /** De quoi tenir la flamme : un morceau de charbon, sinon du bois. Un tiers de sa chaleur va à la fiole. */
  private bruler(o: Atelier): boolean {
    if (o.gaz > 0) return true; const s = (['charbon', 'houille', 'bois', 'buche'] as const).find((q) => this.sac.nombre(q)); if (!s || !this.sac.sortir(s)) return false;
    o.gaz = MATIERES[s].masse * (s === 'bois' || s === 'buche' ? 1.6e7 : 3e7) * 0.33; return true;
  }
  /** Les fioles vivent à l'horloge du monde, comme les fours. */
  private distiller(dt: number, monde: number): void {
    this.labT += dt; if (this.faits.length && this.labT - this.litA > 3.5 && this.vuLabo !== 'cahier') this.noter(this.faits.shift()!);
    for (const o of this.ateliers.la) {
      const f = o.fiole; if (!f) continue; const p = this.prise, d = Math.hypot(o.x - p.x, o.z - p.z), b = f.brule, avant = o.vie.verre; f.avancer(monde, { T: this.air.T, P: this.ciel.P, o2: this.air.o2 }); o.gaz -= f.brule - b;
      if (f.chauffe && o.gaz <= 0) { o.gaz = 0; if (!(this.vie && d < 3 && this.bruler(o))) { f.chauffe = false; if (this.vie && d < 6) this.autourDeLui.dire('La flamme meurt.', 'Elle n’a plus rien à brûler.'); } }
      if (f.vus.length) { const l = f.vus.splice(0); if (this.vie && d < 3) this.faits.push(...l); }
      if (d > 12) continue; const v = this.vueFiole(f), neuf = !avant || ['niveau', 'couleur', 'fond', 'teinte'].some((k) => Math.abs(v[k as 'niveau'] - avant[k as 'niveau']) > (k === 'niveau' || k === 'fond' ? 0.02 : 0)) || (avant.flamme > 0) !== (v.flamme > 0) || (Math.round(12 * Math.min(1, avant.bulles + avant.bout)) !== Math.round(12 * Math.min(1, v.bulles + v.bout)));
      if (neuf || v.flamme || v.bulles + v.bout > 0.04) this.ateliers.montrer(o, neuf ? v : { ...avant!, t: v.t }, neuf);
    }
  }
  private vueFiole(f: Fiole): VueFiole {
    const S = f.solides, l: [number, number][] = [[S.malachite * 221, 0x2f9a70], [S.NaCl * 58, 0xf3efe6], [S.CaCO3 * 100 + S.sable * 60, 0xb9b0a0], [S.cuivre * 63.5, 0xc4703f], [S.fer * 55.8, 0x6d747c], [S.etain * 118, 0xbfc3c6], [S.or * 197, 0xe2b23c]], g = l.reduce((s, [m]) => s + m, 0), r = (v: number, k: number) => Math.round(v * k) / k;
    return { niveau: r(f.eau > 3 ? f.eau / FIOLE.eau : 0, 100), couleur: f.couleur, fond: r(Math.min(1, g / 60), 50), teinte: g ? l.reduce((a, b) => (b[0] > a[0] ? b : a))[1] : 0xb0a890, bulles: Math.min(1, f.bulles * 900), bout: Math.min(1, f.vapeur * 3.2), flamme: f.chauffe ? 1 : 0, t: this.labT };
  }
  // --- L'armurerie ---
  protected armer(): void {
    if (this.etat === 'esprit' || (this.vie && (this.vie.mort || this.inerte))) return;
    if (this.vie && !this.ateliers.aPortee(this.prise.x, this.prise.z, 'armurerie')) return this.autourDeLui.dire('Il te faut une armurerie.', 'Une table, un râtelier, une pierre à aiguiser. Choisis des planches et une pierre polie.');
    this.fermer(); this.lacher(); if (document.pointerLockElement) document.exitPointerLock(); this.armurier.porte = this.vie ? (s) => this.sac.nombre(s) : null; this.armurier.ouvrir();
  }
  private prix(d: Dessin): Partial<Record<Sorte, number>> { if (d.sorte === 'arc') return { vert: 1, corde: 1 }; const { lingots, bois } = besoin(d); return { [d.m]: lingots, [bois]: 1, ...(d.trempe ? { [this.sac.nombre('mer') && !this.sac.nombre('plein') ? 'mer' : 'plein']: 1 } : {}) }; }
  private forgerArme(d: Dessin): void {
    const { dire } = this.autourDeLui, p = this.prise; this.fermer(); if (!this.vie) { this.recevoir(d); return; }
    const prix = this.prix(d), manque = (Object.entries(prix) as [Sorte, number][]).filter(([s, n]) => this.sac.nombre(s) < n); if (manque.length) { this.aForger = d; return dire(`Il manque ${this.lister(manque.map(([s, n]) => [s, n - this.sac.nombre(s)]))}.`, 'Ton dessin est gardé.'); }
    if (d.sorte === 'arc') { this.assembler({ nom: d.nom, prend: prix, donne: {}, geste: 'tailler', mains: ['vert', 'eclat'], dessin: d, pourquoi: '' }); return; }
    const f = this.ateliers.aPortee(p.x, p.z, 'forge'), mou = METAUX[d.m].mou; this.aForger = d;
    if (!f?.four || f.four.T < mou) return dire(f ? 'La forge est trop froide.' : 'Porte ton dessin à la forge.', `Il lui faut ${mou.toLocaleString('fr-FR')} degrés. Là, tu pourras la battre.`);
    this.assembler({ nom: d.nom, prend: prix, donne: d.trempe ? { pot: 1 } : {}, geste: 'forger', mains: [null, 'pierre'], metal: d.m, dessin: d, pourquoi: '' });
  }
  /** Son dessin l'attend, la forge est chaude, tout est là. */
  private offreArme(): { picto: Picto; nom: string; avant?: boolean; faire: () => void } | null {
    const d = this.aForger, f = d?.sorte === 'fer' ? this.ateliers.aPortee(this.prise.x, this.prise.z, 'forge') : null; if (!d || d.sorte !== 'fer' || !f?.four || f.four.T < METAUX[d.m].mou) return null;
    return (Object.entries(this.prix(d)) as [Sorte, number][]).every(([s, n]) => this.sac.nombre(s) >= n) ? { avant: true, picto: 'armurerie', nom: `Forger ${d.nom}`, faire: () => this.forgerArme(d) } : null;
  }
  /** Elle est faite : dans sa main, avec ce qu'elle vaut. */
  private recevoir(q: Dessin): void {
    const d = normaliser(q), { dire } = this.autourDeLui; if (!d) return; this.aForger = null; const o = armeDe(d);
    if (d.sorte === 'arc') { const b = jugerArc(d); if (b.fibre > 1) { this.recoltes.poser('bois', ...this.devantSoi(0.5)); this.luArbres = -9; return dire('Il casse en se tendant.', b.dit); } }
    // Deux dessins différents ne portent pas le même nom.
    const memes = (n: string) => this.choses.liste.some((c) => c.etat !== 'absent' && c.o.nom === n && JSON.stringify(c.o.forme) !== JSON.stringify(d)), nom = o.nom; for (let i = 2; memes(o.nom); i++) o.nom = `${nom} (${i})`;
    this.degager(); const c = this.choses.fabriquer(o, this.prise); this.dejaPris(); if (c && this.vie) this.retenir(`o:${o.nom}`); if (!this.vie) this.fermer();
    if (d.sorte === 'arc') dire('L’arc.', jugerArc(d).dit); else { const b = juger(d); dire(`${o.nom[0].toUpperCase()}${o.nom.slice(1)}.`, `${b.masse.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg. ${b.dit}`); }
  }
  // --- Les formes libres : le plan, le montage, la chute ---
  protected get occupe(): boolean { return this.table.ouverte || this.architecte.ouverte || this.armurier.ouverte; }
  protected dessiner(): void {
    if (this.etat === 'esprit' || (this.vie && (this.vie.mort || this.inerte))) return;
    if (this.vie && !this.cadre.etabli) return this.autourDeLui.dire('Il te faut un établi.', 'On trace, on mesure et on coupe sur sa table. Bâtis-en un : quatre bâtons, deux cordes, trois bûches.');
    this.fermer(); this.lacher(); this.structures.cacher(); this.edifices.cacher(); if (document.pointerLockElement) document.exitPointerLock();
    this.table.porte = this.vie ? (s) => this.sac.nombre(s) : null; this.table.g = this.m.g; this.table.ouvrir();
  }
  private fonderForme(): void {
    const S = this.structures, { dire } = this.autourDeLui, o = S.fantome; if (!o) return;
    const arbre = this.arbres.some((a) => o.plan.noeuds.some((p) => { const [c, s] = [Math.cos(o.cap), Math.sin(o.cap)]; return Math.hypot(a.x - o.x - p[0] * c - p[2] * s, a.z - o.z + p[0] * s - p[2] * c) < a.bois[0].r + 0.05; })), non = arbre ? 'Un arbre prend la place.' : S.refus();
    if (non) return dire(non, 'Tourne-toi un peu, ou recule.');
    const a = o.avis, f = S.poser(!this.vie, this.m.g)!;
    if (a && !a.tient) dire('Cela risque de céder.', a.quoi); else if (!this.vie) dire('C’est bâti.', a?.quoi ?? '');
    if (this.vie) { if (S.peut(f, this.sac)) { if (!a || a.tient) dire('', ''); this.batirForme(f); } else dire('Le plan est tracé.', `Il faut ${this.lister(S.manque(f))}. Apporte-les ici.`); }
  }
  private batirForme(f: Forme): void { if (this.prise.agir('monter')) { this.montage = { f, t: -1.2 }; this.vers2 = Math.atan2(this.prise.z - f.z, f.x - this.prise.x); this.fermer(); } }
  private monterForme(dt: number): void {
    const p = this.prise, k = this.montage; if (!k) return;
    if (p.action?.nom !== 'monter') { this.montage = null; return; }
    if ((k.t += dt * (0.5 + 0.5 * this.vie!.force)) < PAR_BARRE) return;
    k.t = 0; const S = this.structures, { f, e } = this.etre(this.personne), { dire } = this.autourDeLui;
    if (S.monter(k.f, this.sac, new THREE.Vector3(...e.ou('hand_r', [-0.085, -0.045, 0.01])).applyQuaternion(f.groupe.quaternion).add(f.groupe.position)) && S.peut(k.f, this.sac)) return;
    p.action.t = 1 - 0.45 / DUREES.monter; this.montage = null;
    if (k.f.fini) dire('La dernière pièce est liée.', 'Tu ôtes les étais : tout ne tient plus que par soi-même.'); else dire(`Il manque ${this.lister(S.manque(k.f))}.`, 'Des étais tiennent l’ouvrage en attendant.');
  }
  // --- Les bâtiments ---
  protected architecturer(): void {
    if (this.etat === 'esprit' || (this.vie && (this.vie.mort || this.inerte))) return;
    if (this.vie && !this.cadre.etabli) return this.autourDeLui.dire('Il te faut un établi.', 'On trace et on mesure sur sa table. Bâtis-en un : quatre bâtons, deux cordes, trois bûches.');
    this.fermer(); this.lacher(); this.structures.cacher(); this.edifices.cacher(); if (document.pointerLockElement) document.exitPointerLock();
    const { x, z } = this.prise; this.architecte.porte = this.vie ? (v) => this.sacsProches().reduce((s, q) => s + VRAC[v].reduce((t, k) => t + q.nombre(k) * MATIERES[k].masse, 0), 0) + this.puiser(x, z, v, 1e5, false, true) : null; this.architecte.g = this.m.g; this.architecte.ouvrir();
  }
  private sacsProches(): Sac[] { const { x, z } = this.prise; return [this.sac, ...this.ateliers.la.flatMap((a) => (a.coffre && a.c.fini && Math.hypot(a.x - x, a.z - z) < 14 ? [a.coffre] : []))]; }
  /** De la terre ou des pierres déjà sorties du sol, à quelques pas. `compter` : tout ce qu'il y a, sans y toucher. */
  private puiser(x: number, z: number, v: Vrac, kg: number, essai: boolean, compter = false): number { if (v !== 'terre' && v !== 'pierre') return 0; const bon = (m: NomTerre) => { const s = enSac(m); return v === 'terre' ? s === 'terre' || s === 'argile' : s === 'pierre'; }; return compter ? this.chantiers.reserve(x, z, 9, bon) : this.chantiers.puiser(x, z, 9, kg, bon, essai); }
  private apporter(e: Edifice, essai = false): number { const { x, z } = this.prise; return this.edifices.apporter(e, this.sacsProches(), CHARGE * this.prise.taille ** 3 * (0.4 + 0.6 * this.prise.force), (v, kg) => this.puiser(x, z, v, kg, essai), essai); }
  private reclame(e: Edifice): string { const m = Object.entries(this.edifices.manque(e)) as [Vrac, number][]; return m.map(([v, k]) => `${kilos(k)} ${({ terre: 'de terre', pierre: 'de pierre', brique: 'de brique', bois: 'de bûches', planche: 'de planches' })[v]}`).join(', ').replace(/, ([^,]*)$/, ' et $1') || 'peu de chose'; }
  private fonderMaison(): void {
    const E = this.edifices, { dire } = this.autourDeLui, o = E.fantome; if (!o) return; if (!this.fin) return dire('Attends un instant.', 'Le sol se dessine encore.');
    const non = E.refus([...this.arbres.map((a) => ({ x: a.x, z: a.z, r: a.bois[0]?.r ?? 0.1 })), ...this.ateliers.la.map((a) => ({ x: a.x, z: a.z, r: 0.8 })), ...this.structures.la.map((f) => ({ x: f.x, z: f.z, r: 0.6 })), ...this.feux.foyers.map((f) => ({ x: f.x, z: f.z, r: 0.5 }))], (x, z) => this.place3.eau(x, z) !== null);
    if (non) return dire(non, 'Tourne-toi un peu, ou recule.');
    const a = o.avis, e = E.poser(!this.vie, this.m.g)!; if (this.vie) { dire('Le chantier est tracé.', `Il faut ${this.reclame(e)}.${a && !a.tient ? ` Attention : ${a.quoi}` : ''}`); return; }
    if (a && !a.tient) dire('Cela risque de céder.', a.quoi); else dire('C’est bâti.', a?.quoi ?? '');
  }
  private maconner(e: Edifice): void { if (this.prise.agir('monter')) { this.macon = { e, t: -1.2 }; this.fermer(); } }
  private monterMaison(dt: number): void {
    const p = this.prise, k = this.macon; if (!k) return; if (p.action?.nom !== 'monter') { this.macon = null; return; }
    if ((k.t += dt) < PAR_BARRE) return; k.t = 0; const pris = this.apporter(k.e), E = this.edifices; E.monter(k.e); if (this.vie) this.vie.manque += 5 * 9.81 * pris;
    if (!k.e.fini && pris > 0.5 && this.apporter(k.e, true) > 0) return; p.action.t = 1 - 0.45 / DUREES.monter; this.macon = null; const { dire } = this.autourDeLui;
    if (k.e.fini) dire('C’est bâti.', 'L’échafaudage s’en va : elle ne tient plus que par elle-même.'); else dire(`Il manque ${this.reclame(k.e)}.`, 'L’échafaudage tient l’ouvrage en attendant.');
  }
  /** Ce qui tombe juste après une explosion tombe à cause d'elle. */
  private soufflee = -99; private get parLeSouffle(): boolean { return this.t - this.soufflee < 4; }
  private cede(quoi: Mode | 'bloc', [x, y, z]: P3, e: Edifice): void {
    const p = this.prise, d = Math.hypot(x - p.x, z - p.z); if (!CALME) this.heurtee = Math.max(this.heurtee, Math.min(0.5, 0.6 / (1.5 + d)));
    if (quoi === 'bloc') { if (d < 25) this.chantiers.eclats(x, y, z, 'limon', 1); return; } if (e.dit) return; e.dit = true; if (this.parLeSouffle) return this.autourDeLui.dire('Le souffle l’a ouvert.', 'Le mur a cédé sous l’explosion. Ce qu’il portait suit, s’il n’a plus d’appui.'); this.autourDeLui.dire(quoi === 'sol' ? 'Le sol s’enfonce.' : 'Ça cède !', RAISONS[quoi]);
  }
  /** Le toit et les murs : le temps qu'il y fait, ce qu'ils portent, ce qui en tombe. */
  private loger(dt: number): void {
    const E = this.edifices, p = this.prise; this.architecte.avancer(dt); this.armurier.avancer(dt);
    if (E.fantome) { if (this.etat === 'esprit' || this.vie?.mort) E.cacher(); else E.viser(p.x, p.z, this.regard.lacet, p.vitesse > 0.1, this.m.g); }
    if (!E.la.length) { this.sousToit = 0; return; } if (!this.chantiers.la.length) this.pluieVue += (this.ciel.pluie - this.pluieVue) * Math.min(1, dt / 40); const [we, wn] = this.m.vent, m = this.vie ? this.vie.masse + this.sac.masse : 70; E.mou = 1 - 0.45 * this.pluieVue;
    E.avancer(dt, p.x, p.y, p.z, [we * VENT_AU_SOL, -wn * VENT_AU_SOL], 1.2, this.m.g, p.milieu === 'sol' ? [{ x: p.x, y: p.y + 1.2, z: p.z, F: m * this.m.g }] : []);
    const v = this.chantiers.la.reduce((s, c) => s + c.f.version, 0); if (v !== this.solVu2) { this.solVu2 = v; E.relire(); }
    if (this.t - this.luAbri > 0.3) { this.luAbri = this.t; this.sousToit = E.abri(p.x, p.y + 1.6 * p.taille, p.z); } this.abri = Math.max(this.abri, this.sousToit); if (this.sousToit > 0.01) this.papier.clarte.value = Math.min(this.papier.clarte.value, 1 - 0.4 * this.sousToit);
  }
  private solVu2 = 0; private luAbri = -9; private sousToit = 0;
  /** Ce qui cède se dit une fois, puis se voit. */
  private craque(quoi: 'bois' | 'lien' | 'tombe', f: Forme): void {
    if (quoi === 'tombe' && !CALME) { const p = this.prise, d = Math.hypot(f.x - p.x, f.z - p.z); this.heurtee = Math.max(this.heurtee, Math.min(0.5, 0.9 / (1.5 + d))); }
    if (f.dit || quoi === 'lien') return;
    f.dit = true; if (this.parLeSouffle) return this.autourDeLui.dire('Le souffle l’a brisé.', 'L’explosion a rompu ce qui le tenait.'); this.autourDeLui.dire(quoi === 'bois' ? 'Une pièce a rompu.' : 'Tout se dérobe.', quoi === 'bois' ? 'Sa charge passe aux voisines : tiendront-elles ?' : 'Plus rien n’empêche l’ouvrage de se coucher. Des barres en biais l’auraient retenu.');
  }
  private siege(): { picto: Picto; nom: string; faire: () => void } | null {
    const p = this.prise; if (p.posture !== 'debout' || p.vitesse > 0.6) return null;
    const s = this.structures.siege(p.x, p.y, p.z, p.taille); if (!s) return null;
    return { picto: 'siege', nom: 'S’asseoir', faire: () => {
      const { haut } = this.etre(this.nomCorps).e, r = this.gestes.recul(haut) - 0.07 * p.taille; this.assis = { x: s.x, y: s.y, z: s.z, X: s.x + s.dx * r, Z: s.z + s.dz * r, devant: [s.x + s.dx * Math.max(r, 0.42), s.z + s.dz * Math.max(r, 0.42)], cap: Math.atan2(-s.dz, s.dx), haut: Math.max(-0.05, s.y - p.y - SIEGE * p.taille) }; this.gestes.assise = 'siege'; p.posture = 'assis';
    } };
  }
  // --- Le lit ---
  /** Où seront ses hanches, le long du lit, pour que sa tête tombe sur l'oreiller. */
  private hanches(): number { return CHEVET[0] - CHEVET[1] * this.prise.taille; }
  /** Où il se tient avant de s'asseoir : contre le bord, assez loin pour que ses hanches y tombent. */
  private bord(): number { return BORD + this.gestes.assisLoin(this.etre(this.nomCorps).e.haut); }
  /** Il vient au bord du lit, s'assoit, puis pivote en s'allongeant ; au réveil, le même chemin à l'envers. */
  private border(dt: number): void {
    const L = this.lit, p = this.prise, g = this.gestes; if (!L) return;
    if (this.etat === 'esprit' || this.vie?.mort || p.milieu !== 'sol' || this.homme.tenue || !this.ateliers.la.includes(L.o)) { this.lit = null; return; }
    const dehors = L.o.cap - L.cote * Math.PI / 2; L.t += dt;
    if (L.va) {
      const [x, , z] = this.ateliers.point(L.o, this.hanches(), 0, L.cote * this.bord()), d = Math.hypot(x - p.x, z - p.z), c = dehors - p.cap;
      // S'il n'y arrive pas (un mur, un arbre), il renonce.
      if (L.t > 14) { this.lit = null; this.autourDeLui.dire('Le lit est hors d’atteinte.', 'Il faut pouvoir en atteindre le bord.'); return; }
      if (d < 0.16 && Math.abs(Math.atan2(Math.sin(c), Math.cos(c))) < 0.12 && !p.pivot) { L.va = false; p.posture = 'couche'; this.ecrire(); }
      return;
    }
    // Assis au bord, il pivote autour de ses hanches à mesure qu'il s'allonge.
    const q = Math.min(1, Math.max(0, (ASSIS - g.leve) / (0.8 * ASSIS))), w = q * q * (3 - 2 * q), { e, f } = this.etre(this.nomCorps), b = e.ou('pelvis'), v = new THREE.Vector3(...b).applyQuaternion(f.groupe.quaternion);
    const but = dehors - L.cote * w * Math.PI / 2, c = but - p.cap, k = 1 - Math.exp(-14 * dt); p.cap += Math.atan2(Math.sin(c), Math.cos(c)) * k; p.vx = p.vz = 0;
    if (g.leve <= ASSIS + 0.02) { const [x, , z] = this.ateliers.point(L.o, this.hanches(), 0, L.cote * BORD * (1 - w)); p.x += (x - v.x - p.x) * k; p.z += (z - v.z - p.z) * k; }
    // Le matelas le porte dès que ses hanches le touchent.
    L.y = Math.max(0, L.o.y + PLANS.lit.haut - 0.03 - p.y - b[1]);
    if (p.posture !== 'couche' && g.leve > 0.98) { this.lit = null; this.ecrire(); }
  }
  protected get souleve(): number { if (this.lit && !this.lit.va) return this.lit.y; return this.assis ? this.assis.haut * this.gestes.chaise ** 2 : 0; }
  /** Ce qui appuie sur les formes, et ce qu'elles lui font. */
  private porter(dt: number): void {
    const p = this.prise, S = this.structures, a = this.assis, m = (this.vie ? this.vie.masse + this.sac.masse : 70), E = this.elan;
    if (a) {
      if (p.posture !== 'assis') [a.X, a.Z] = a.devant;
      const k = 1 - Math.exp(-7 * dt), c = a.cap - p.cap; p.x += (a.X - p.x) * k; p.z += (a.Z - p.z) * k; p.cap += Math.atan2(Math.sin(c), Math.cos(c)) * k;
      if (p.posture !== 'assis') { if (this.gestes.chaise < 0.02) this.assis = null; }
      else if (this.gestes.assise !== 'siege') this.assis = null;
      else { const y = S.dessus(a.x, a.z, a.y + 0.15); if (y === null || y < a.y - 0.09) { this.assis = null; this.gestes.choir(); this.heurtee = 0.4; this.autourDeLui.dire('Ton siège cède sous toi.', ''); } }
    }
    // Se recevoir, c'est peser bien plus que son poids un instant.
    if (p.milieu === 'sol' && E.vy < -0.5) { E.F = (m * -E.vy) / 0.14; E.t = 0.2; } E.vy = p.milieu === 'air' ? p.vy : 0; E.t -= dt;
    const F = m * this.m.g * (1 + 0.25 * Math.min(1, p.vitesse / 1.4) + 0.5 * Math.max(0, p.vitesse - 1.6) / 4) + (E.t > 0 ? E.F : 0), H = 0.04 * m * this.m.g;
    S.avancer(dt, p.x, p.z, this.etat === 'esprit' && p.milieu !== 'sol' ? this.appuis : a && this.gestes.chaise > 0.6 ? [{ x: a.x, y: a.y, z: a.z, F, H: [H, H] }] : p.milieu === 'sol' ? [{ x: p.x, y: p.y, z: p.z, F, H: [H, H] }, ...this.appuis] : this.appuis);
    if (S.fantome) { if (this.etat === 'esprit' || this.vie?.mort) S.cacher(); else S.viser(p.x, p.z, this.regard.lacet, p.vitesse > 0.1, this.m.g); }
    const b = document.getElementById('b-laisser')!, la = !S.fantome && !this.edifices.fantome; if (b.hidden !== la) b.hidden = la;
    this.table.avancer(dt);
  }
  /** Assembler ce que l'on a choisi : ses mains font le geste, et la chose est là quand il finit. */
  private assembler(r: Resultat): void {
    const p = this.prise, { dire } = this.autourDeLui;
    if (p.milieu !== 'sol') return;
    if (r.geste === 'forger' && p.taille < 0.85) return dire('Tu es encore petit.', 'L’enclume est à hauteur d’adulte, et le marteau pèse trop pour toi.');
    if (r.batisse) { this.fonder(r.batisse); return; }
    if (r.feu && !this.fourAAllumer) {
      if (!this.sac.nombre('fibre')) return dire('Il te faut des fibres sèches.', 'Sans elles, la braise n’a rien où prendre. Accroupis-toi dans l’herbe haute.');
      const [x, z] = this.devantSoi(0.55);
      if (this.place3.eau(x, z) !== null) return dire('Pas dans l’eau.', '');
      if (this.feux.risque(x, z)) dire('L’herbe est sèche ici.', 'Un feu pourrait y courir. Arrache-la autour, ou cherche un sol nu.');
    }
    if (r.feu && !this.sac.nombre('fibre')) return dire('Il te faut des fibres sèches.', 'Sans elles, la braise n’a rien où prendre. Accroupis-toi dans l’herbe haute.');
    if (!p.agir(r.geste)) return;
    this.chauffe = this.air.T; this.panse = false; this.affute = null; this.versEtabli(); this.ouvrage = { r, T: 0, mains: EN_MAINS(r) }; this.fermer(); this.coupA = 0;
    const f = r.geste === 'forger' ? this.ateliers.aPortee(p.x, p.z, 'forge') : null; if (f) { const c = this.ateliers.cote(f, p.x, p.z); this.aller(f, ENCLUME.x, 0.6 * c, (c * Math.PI) / 2); }
  }
  private get fourAAllumer(): Four | null { const f = this.fourneau?.four; return f && !f.allume && f.combustible > 0.05 ? f : null; }
  private versEtabli(): void { const p = this.prise, e = this.ateliers.aPortee(p.x, p.z, 'etabli'); this.vers2 = e ? Math.atan2(p.z - e.z, e.x - p.x) : null; }
  private devantSoi(d: number): [number, number] { const p = this.prise; return [p.x + Math.cos(p.cap) * d, p.z - Math.sin(p.cap) * d]; }
  private finirOuvrage(): void {
    const o = this.ouvrage, p = this.prise, { dire } = this.autourDeLui; this.ouvrage = null;
    if (!o) return;
    const { r } = o, pierre = (Object.keys(r.prend) as Sorte[]).find((s) => s === 'pierre' || s === 'eclat' || s === 'taillant' || s === 'polie'), q = pierre ? this.sac.dur(pierre) : 0.75;
    const donne = r.prend.pierre && !r.outil ? tailles(q) : r.donne, reste = this.sac.changer(r.prend, donne, q);
    if (!reste) return;
    const [x, z] = this.devantSoi(0.5);
    for (const s of reste) this.recoltes.poser(s, x, z, q);
    if (reste.length) this.luArbres = -9;
    if (r.dessin) { this.recevoir(r.dessin); return; }
    if (r.outil) {
      const cale = this.cadre.etabli, t = outil(r.outil, q, { cale, polie: !!r.prend.polie, metal: r.metal });
      if (r.outil !== 'fleche') this.degager();
      const c = this.choses.fabriquer(t, p); if (c && t.tir) c.coups = 0; this.dejaPris(); if (r.outil !== 'fleche') this.retenir(`o:${t.nom}`);
    }
    if (r.prend.pierre && !r.outil && q < TENDRE) dire('La pierre s’émiette.', 'Elle est trop tendre. Une pierre plus dure tranche mieux, et tient plus longtemps.');
    else {
      const premier = (Object.keys(donne) as Sorte[]).pop(), dit = r.outil || !premier ? r.nom : (donne[premier]! > 1 ? `${donne[premier]} ${MATIERES[premier].pluriel}` : MATIERES[premier].nom);
      dire(dit[0].toUpperCase() + dit.slice(1) + '.', r.outil && r.outil !== 'fleche' && !r.metal && this.cadre.etabli ? (/^une /.test(r.nom) ? 'Ajustée sur l’établi, elle tiendra plus longtemps.' : 'Ajusté sur l’établi, il tiendra plus longtemps.') : r.pourquoi);
    }
  }
  /** Libère la main : ce qu'elle tient va dans le sac, ou à ses pieds. */
  private degager(): void {
    const c = this.choses.tenu; if (!c) return;
    if (c.r <= 0.04 && this.sac.ranger(c.o)) this.choses.ranger(); else this.choses.lacher(this.prise);
  }
  /** Le sac ne garde que ce qui y est vraiment. */
  private dejaPris(): void { const l = this.choses.liste.filter((c) => c.etat === 'sac').map((c) => c.o); for (let i = this.sac.outils.length - 1; i >= 0; i--) if (!l.includes(this.sac.outils[i] as Objet)) this.sac.outils.splice(i, 1); }
  // --- Les armes à feu et les explosions ---
  protected vider(): void { this.degager(); }
  protected annoncer(titre: string, texte: string): void { this.autourDeLui.dire(titre, texte); }
  protected munitions(prend: number): number { if (!this.vie) return prend || 1; const n = this.sac.nombre('balle'); if (!prend) return n; const k = Math.min(n, prend); for (let i = 0; i < k; i++) this.sac.sortir('balle'); return k; }
  protected sansBalle(): void { this.autourDeLui.dire('Plus de balles.', 'Une pierre d’orage et un lingot de métal en donnent vingt-quatre.'); }
  protected fendu(o: Objet): void { this.autourDeLui.dire('Le canon a éclaté.', o.tir!.energie > 0.6 * o.tir!.limite ? 'Ce métal ne supportait pas une telle énergie. Il fallait du fer, ou de l’acier.' : 'Trop de coups l’avaient fatigué.'); this.dejaPris(); }
  protected detonner(energie: number): void { this.effrayer(this.prise.x, this.prise.z, energie); }
  /** Le bruit fait fuir ce qui l'entend, à l'opposé. */
  private effrayer(x: number, z: number, energie: number): void {
    const P = this.autourDeLui.ciel(this.marche.lieu).P;
    for (const b of this.betes) if (!b.a.mort) { const f = effroi(energie, Math.hypot(b.x - x, b.z - z), P); if (f > 0.15) b.a.alarmer(f, Math.atan2(b.x - x, b.z - z)); }
  }
  protected impact(x: number, y: number, z: number, m: Matiere | 'corps', energie: number, o: Objet, vers: P3): void {
    super.impact(x, y, z, m, energie, o, vers);
    if (m === 'bois') { if (!this.structures.frapper(x, y, z, energie / 2500)) this.edifices.frapper(x, y, z, energie); }
  }
  /** Tout ce qu'une explosion rencontre reçoit sa part, selon sa distance et ce qui l'abrite : le sol, les murs, les arbres, les bêtes, lui. */
  eclater(x: number, y: number, z: number, energie: number): void {
    super.eclater(x, y, z, energie);
    const p = this.prise, ciel = this.autourDeLui.ciel(this.marche.lieu), loin = portee(energie), sol = this.fond(x, z);
    // Ce qui la sépare d'un point : de la terre ou un mur arrêtent presque tout.
    const Y = Math.max(y, sol + 0.25), abri = (X: number, H: number, Z: number): number => { let a = 0; for (let k = 1; k < 8; k++) { const u = k / 8, [q, h2, w] = [x + (X - x) * u, Y + (H - Y) * u, z + (Z - z) * u]; if (h2 < this.fond(q, w) - 0.05 || (this.edifices.la.length && this.edifices.touche(q, h2, w))) a += 0.45; } return Math.min(0.95, a); };
    const a = (X: number, H: number, Z: number) => recu(energie, Math.hypot(X - x, H - Y, Z - z), ciel.P, abri(X, H, Z)), nu = (X: number, H: number, Z: number) => recu(energie, Math.hypot(X - x, H - Y, Z - z), ciel.P);
    this.effrayer(x, z, energie);
    for (const b of this.betes) {
      const H = b.y + 0.5 * b.haut, q = a(b.x, H, b.z); if (b.a.mort) continue;
      const M = b.a.espece.corps.masse, e = atteinte(energie, q, Math.hypot(b.x - x, H - Y, b.z - z), M); if (!e.plaies.length && !e.mort) continue;
      b.a.plaies.push(...e.plaies); b.a.encaisser(q, e.plaies[0]?.profond ?? 0); this.traces.verser(b.x, this.fond(b.x, b.z), b.z, [0, 1, 0], 0.02, 0.09); if (e.mort) b.a.mourir('choc');
    }
    if (this.vie && !this.vie.mort) {
      const H = p.y + 0.9 * p.taille, d = Math.hypot(p.x - x, H - Y, p.z - z), e = atteinte(energie, a(p.x, H, p.z), d, this.vie.masse);
      if (e.elan > 0) {
        this.vie.plaies.push(...e.plaies); this.vie.brulure = Math.min(1, this.vie.brulure + e.brulure); this.vie.cuit = Math.max(this.vie.cuit, e.brulure);
        const w = Math.hypot(p.x - x, p.z - z) || 1; p.vx += ((p.x - x) / w) * e.elan; p.vz += ((p.z - z) / w) * e.elan;
        if (e.elan > 1.2) this.gestes.encaisser(); if (e.mort) this.vie.mort = 'souffle';
        else if (e.plaies.length) this.autourDeLui.dire('L’explosion t’a touché.', 'Plus loin, ou derrière un mur, elle ne t’aurait rien fait.');
      }
    }
    for (const t of [...this.arbres]) { const r = t.bois[0]?.r ?? 0, d = Math.hypot(t.x - x, t.z - z); if (d < loin && couche(nu(t.x, t.y + 1, t.z), r)) this.coucherArbre(t, r, { x: (t.x - x) / (d || 1), z: (t.z - z) / (d || 1) }); }
    // Un mur ne s'abrite pas lui-même : il prend tout ce qui lui fait face.
    this.soufflee = this.t; this.structures.souffler(nu); this.edifices.souffler(nu); this.trouer(x, sol, z, auSol(energie, y - sol));
    const R = boule(energie); for (let i = 0; i < 9; i++) { const w = i * 2.4, d = i ? R * (0.35 + 0.08 * i) : 0; this.feux.incendie.prendre(x + Math.cos(w) * d, z + Math.sin(w) * d, this.air); }
  }
  /** Le cratère : la terre soulevée retombe en couronne autour du trou, au kilo près. */
  private trouer(x: number, y: number, z: number, energie: number): void {
    if (energie < 2e4 || this.refus(x, y - 0.05, z)) return;
    const k = this.chantiers.fouille(x, z, this.la(x, z)), pris = k.f.creuser(x - k.X, y - 0.05, z - k.Z, energie, 1.3); if (!pris.length) return;
    const V = pris.reduce((s, q) => s + q.V, 0), R = Math.cbrt((3 * V) / (2 * Math.PI));
    for (let i = 0; i < 5; i++) { const w = i * 1.257; this.chantiers.eclats(x, y + 0.3, z, pris[0].m, 8, [2.2 * Math.cos(w), 2.2 * Math.sin(w)]); }
    // Par petites pelletées, serrées au bord et rares plus loin : versée d'un coup, elle ferait des tours.
    for (const q of pris) { const n = Math.min(400, Math.max(9, Math.ceil(q.V / 0.004))); for (let i = 0; i < n; i++) { const w = i * 2.39996, d = R * (1.15 + 0.95 * ((i + 0.5) / n) ** 1.5), [X, Z] = [x + Math.cos(w) * d, z + Math.sin(w) * d], f = this.chantiers.fouille(X, Z, this.la(X, Z)); f.f.verser(X - f.X, Z - f.Z, y + 1.5, { m: q.m, V: q.V / n }); } }
  }
  protected brise(o: Objet): void {
    if (this.vie) this.autourDeLui.dire(`${o.nom[0].toUpperCase()}${o.nom.slice(1)} s’est brisé${/^(la|une) /.test(o.nom) ? 'e' : ''}.`, o.matiere ? 'Le métal, lui, se refond et se rebat.' : 'Chaque choc l’usait. Une pierre plus dure aurait tenu plus longtemps.');
    if (o.matiere && this.vie) { const [x, z] = this.devantSoi(0.45); for (let i = 0; i < (o.forme ? besoin(o.forme).lingots : /hache|pioche/.test(o.nom) ? 2 : 1); i++) this.recoltes.poser(o.matiere, x + 0.1 * i, z); this.luArbres = -9; }
    // Le manche, lui, resert.
    if ((o.forme ? o.forme.sorte === 'fer' && o.forme.manche > 0.3 : o.longueur > 0.5 && o.longueur !== 0.86) && this.vie) { const [x, z] = this.devantSoi(0.5); this.recoltes.poser('baton', x, z); this.luArbres = -9; }
    this.dejaPris();
  }
  /** Frotter chauffe le bois ; rougi, on le pose dans les fibres et l'on souffle : le feu prend. */
  private travailler(dt: number): void {
    const p = this.prise, v = this.vie!, a = p.action?.nom, o = this.ouvrage;
    if (!o) return;
    if (a !== o.r.geste && !(o.r.feu && a === 'souffler') && a !== undefined || !p.action && !p.milieu) { this.ouvrage = null; return; }
    if (!p.action) { if (o.r.feu && this.chauffe < ROUGIT) this.autourDeLui.dire('Le bois refroidit.', 'Il faut frotter sans s’arrêter.'); this.ouvrage = null; return; }
    if (!o.r.feu || a !== 'frotter') return;
    o.T += dt;
    const force = v.force * Math.min(1, p.taille), air = this.air;
    this.chauffe = frotter(this.chauffe, dt, this.eauDuBois, force, air); p.souffle = Math.max(0.12, p.souffle - dt / 28);
    v.manque += 350 * dt;
    if (this.chauffe >= ROUGIT && nourritBraise(air.o2) > 0) { p.action = null; p.agir('souffler'); this.autourDeLui.dire('La poussière rougit.', 'Il la pose dans les fibres, et souffle : l’air nourrit la braise.'); return; }
    if (o.T > 9 && (chaleurDuBois(this.eauDuBois, force, air) < ROUGIT + 4 || nourritBraise(air.o2) <= 0)) {
      p.action = null; this.ouvrage = null;
      if (nourritBraise(air.o2) <= 0) this.autourDeLui.dire('Rien ne rougit.', 'Il n’y a plus assez d’oxygène dans l’air.');
      else if (chaleurDuBois(0.08, force, { ...air, pluie: 0 }) >= ROUGIT + 4) this.autourDeLui.dire('Ce bois est trop humide.', 'Toute la chaleur part à sécher son eau. Sèche-toi, ou attends la fin de la pluie.');
      else this.autourDeLui.dire('Tes bras n’ont plus la force.', 'Mange, bois, dors, puis recommence.');
    }
  }
  // --- Creuser ---
  private get appuis() { return this.chantiers.la.length ? this.chantiers.la.flatMap((c) => c.f.appuis.map((q) => ({ x: q.x + c.X, y: (this.structures.dessus(q.x + c.X, q.z + c.Z, q.y + 0.12) ?? q.y - 0.05), z: q.z + c.Z, F: q.F }))) : []; }
  private naitrePioche(): void {
    if (this.etat !== 'marcheur') return; if (this.choses.coup === 'creuser') { this.choses.ranger(); return; }
    this.degager(); this.choses.fabriquer({ ...PIOCHE, tient: undefined }, this.prise); this.luArbres = -9;
    const f = this.autourDeLui.filons(this.marche.lieu)[0]; this.autourDeLui.dire('Une pioche.', `Dans ta main, elle ouvre même la roche. ${f ? `${TERRES[f.m].nom} : ${cap(f.e, f.n)}.` : 'Aucun filon ici.'}`);
  }
  /** Les ateliers naissent l'un après l'autre, prêts à servir : de quoi tout essayer sans des heures de récolte. */
  private naitreAteliers(): void {
    if (this.etat !== 'marcheur' || this.prise.milieu !== 'sol') return;
    const A = this.ateliers, p = this.prise, { dire } = this.autourDeLui, b = (['etabli', 'four', 'forge', 'coffre', 'laboratoire', 'armurerie', 'lit'] as const).find((q) => !A.la.some((o) => o.c.quoi === q && Math.hypot(o.x - p.x, o.z - p.z) < 14));
    if (!b) return dire('Tout est là.', 'Prends forme humaine, et approche-toi.');
    const o = this.fonder(b); if (!o) return; for (const [s, n] of o.c.plan.besoin) o.c.mis.set(s, n); A.achever(o);
    if (o.coffre) for (const [s, n] of [['malachite', 3], ['cassiterite', 2], ['hematite', 2], ['quartz', 1], ['charbon', 40], ['argile', 4], ['crue', 3], ['bois', 8], ['fibre', 4], ['baton', 4], ['corde', 2], ['soufflet', 1], ['sable', 4], ['cendre', 12], ['fer', 4], ['acier', 3], ['fruit', 4], ['mer', 1], ['plein', 2], ['cuivre', 1], ['orage', 8], ['balle', 24], ['planche', 3]] as [Sorte, number][]) o.coffre.contenu.set(s, n);
    dire(`${LE[b][0].toUpperCase()}${LE[b].slice(1)}.`, o.coffre ? 'Il contient des minerais, du charbon, des pierres d’orage, de quoi faire du feu.' : o.c.plan.permet);
  }
  private plein(x: number, y: number, z: number): boolean { return (this.chantiers.solide(x, y, z) ?? y < this.facette(x, z).h) || this.edifices.touche(x, y, z); }
  /** Où le pic va frapper : là où il regarde ; sinon la partie la plus proche de la paroi devant lui ; sinon le sol à ses pieds. */
  private viserSol(loin: number): [number, number, number] | null {
    const p = this.prise, T = p.taille, [ux, uz] = [Math.cos(p.cap), -Math.sin(p.cap)], v = this.regard.leve + (this.premiere ? 0 : 0.2), oeil = p.y + (p.posture === 'accroupi' ? 0.95 : 1.5) * T;
    let r: [number, number, number] | null = null, mieux = loin;
    if (v > -0.5) for (let h = 0.2; h < (v > 0.45 ? 2.3 : 1.85) * T; h += 0.18) for (const c of [0, -0.28, 0.28]) {
      const ecart = 0.12 * Math.abs(h - (1 + v * 1.4) * T) + (c ? 0.05 : 0);
      for (let d = 0.2; d + ecart < mieux && d < 1.25 * T; d += 0.06) { const [x, y, z] = [p.x + ux * d + uz * c, p.y + h, p.z + uz * d - ux * c]; if (this.plein(x, y, z)) { mieux = d + ecart; r = [x, y, z]; break; } }
    }
    if (r) return r;
    const V = Math.min(v, -0.35), [a, b] = [Math.cos(V), Math.sin(V)];
    for (let d = 0.3; d < loin * 1.5; d += 0.05) { const [x, y, z] = [p.x + ux * a * d, oeil + b * d, p.z + uz * a * d]; if (Math.hypot(x - p.x, z - p.z) > 0.95 * T) break; if (this.plein(x, y, z)) return [x, y, z]; }
    const [x, z] = this.devantSoi(0.72 * T), y = this.fond(x, z); return Math.abs(y - p.y) < 1.3 ? [x, y - 0.02, z] : null;
  }
  protected creuser(o: Objet): void {
    const p = this.prise, fort = !this.vie, c = this.viserSol(fort ? 1.9 : 1.6); if (!c) return;
    if (this.cogner(...c, fort ? POUVOIR : COUP_DE_BRAS * HATE * mord(o) * (0.4 + 0.6 * p.force) * 3)) { if (this.vie) { this.vie.manque += 900; p.souffle = Math.max(0.15, p.souffle - 0.035); const brise = this.choses.user(this.choses.tenu, 'pierre', 20); if (brise) this.brise(brise); } return; }
    const t = this.ouvrir(...c, fort ? POUVOIR : COUP_DE_BRAS * HATE * mord(o) * (0.4 + 0.6 * p.force), fort ? LARGE : 0.5);
    if (!t) return; const dure = Math.max(...t.map((q) => TERRES[q.m].dur));
    if (this.vie) { this.vie.manque += 900; p.souffle = Math.max(0.15, p.souffle - 0.035); const brise = this.choses.user(this.choses.tenu, dure > 0.3 ? 'pierre' : 'terre', dure > 0.3 ? 90 * dure ** 2 : 60); if (brise) this.brise(brise); }
    if (!CALME && dure > 0.45) this.heurtee = Math.max(this.heurtee, 0.25);
  }
  /** Le pic dans un mur : il faut le desceller. */
  private cogner(x: number, y: number, z: number, energie: number): boolean { if (!this.edifices.la.length || !this.edifices.touche(x, y, z, 0.02)) return false; const v = this.edifices.frapper(x, y, z, energie); if (!v) return false; this.chantiers.eclats(x, y, z, v === 'terre' ? 'limon' : v === 'brique' ? 'argile' : 'alteree', 5, [-Math.cos(this.prise.cap), Math.sin(this.prise.cap)]); return true; }
  private refus(x: number, y: number, z: number): [string, string] | null {
    if (!this.fin) return ['Attends un instant.', 'Le sol se dessine encore.'];
    if (this.facette(x, z).h > y + 1.6) return null;
    if (this.arbres.some((a) => Math.hypot(a.x - x, a.z - z) < 0.75 + 1.5 * (a.bois[0]?.r ?? 0))) return ['Des racines tiennent la terre.', 'Écarte-toi de l’arbre, ou abats-le.'];
    if (this.ateliers.la.some((a) => Math.hypot(a.x - x, a.z - z) < 1) || this.structures.la.some((f) => f.plan.noeuds.some((n) => { const [c, s] = [Math.cos(f.cap), Math.sin(f.cap)]; return n[1] < 0.3 && Math.hypot(f.x + n[0] * c + n[2] * s - x, f.z - n[0] * s + n[2] * c - z) < 0.35 && Math.abs(f.y - y) < 1.5; }))) return ['Un ouvrage repose ici.', 'Creuser dessous le ferait tomber.'];
    const l = this.la(x, z), e = this.m.eau(l); return this.chantiers.sol(x, z, y) === null && e.niveau > this.autourDeLui.brut(l).h ? (e.gelee ? ['Sous toi, il n’y a que de l’eau gelée.', ''] : ['Pas dans l’eau.', 'La boue reviendrait aussitôt.']) : null;
  }
  /** Détache la terre d'un point, et la jette plus loin. Rend ce qui est parti. */
  private ouvrir(x: number, y: number, z: number, energie: number, max: number): Pris[] | null {
    const p = this.prise, { dire } = this.autourDeLui, non = this.refus(x, y, z); if (non) { if (this.t - this.ditSol > 4) { this.ditSol = this.t; dire(...non); } return null; }
    const k = this.chantiers.fouille(x, z, this.la(x, z)), touche = k.f.solide(x - k.X, y, z - k.Z), pris = k.f.creuser(x - k.X, y, z - k.Z, this.vie && touche ? energie * entame(this.choses.objet, TERRES[touche].dur) : energie, max); if (!pris.length) return null;
    const [{ m }] = pris, t = TERRES[m], V = pris.reduce((s, q) => s + q.V, 0); this.chantiers.eclats(x, y + 0.05, z, m, Math.min(14, 3 + Math.round(V * 700)), [-Math.cos(p.cap) * 0.6, Math.sin(p.cap) * 0.6]);
    if (this.vie) { const [a, b] = this.jeter(x, z); for (const q of pris) this.verser(a, b, q); }
    // Chaque couche se présente une fois.
    if (!this.couches.has(m)) { this.couches.add(m); this.ditSol = this.t; dire(`${t.nom}.`, COUCHES[m] ?? (estMinerai(m) ? CAUSES[m] : this.vie ? 'De la roche. Une pierre au bout d’un bâton n’y laisse qu’une marque, et s’y brise.' : 'De la roche : on y taille une salle sans qu’elle tombe.')); }
    else if (this.vie && estRoche(m) && !this.choses.objet?.matiere && this.t - this.ditSol > 9) { this.ditSol = this.t; dire('La roche résiste.', 'Elle est presque aussi dure que ta pierre. Il faudra du métal, ou une charge d’orage.'); }
    return pris;
  }
  /** Où jeter ce que l'on sort : dehors si l'on peut, derrière soi sinon. */
  private jeter(cx: number, cz: number): [number, number] {
    const p = this.prise; let r: [number, number] = this.devantSoi(-0.95), mieux = Infinity;
    for (const a of [Math.PI, 2.4, -2.4, 1.8, -1.8]) for (const d of [1.5, 2.1, 2.8]) {
      const w = p.cap + a, [x, z] = [p.x + Math.cos(w) * d, p.z - Math.sin(w) * d], y = this.chantiers.sol(x, z, p.y + 1.7 * p.taille) ?? this.facette(x, z).h, H = Math.max(p.y + 1.2, y + 0.25);
      if (y > p.y + 1.75 * p.taille || Math.hypot(x - cx, z - cz) < 1.2 || !this.peutVerser(x, z) || [0.35, 0.7, 1].some((k) => this.plein(p.x + (x - p.x) * k, p.y + 1.2 + (H - p.y - 1.2) * k, p.z + (z - p.z) * k))) continue;
      const cout = -0.8 * Math.max(-1.5, y - p.y) + 0.15 * d + 0.12 * Math.abs(Math.abs(a) - Math.PI); if (cout < mieux) [mieux, r] = [cout, [x, z]];
    }
    return r;
  }
  private peutVerser(x: number, z: number): boolean { return this.fin && !this.arbres.some((a) => Math.hypot(a.x - x, a.z - z) < 0.6) && !this.ateliers.la.some((a) => Math.hypot(a.x - x, a.z - z) < 1.3) && this.structures.dessus(x, z, this.prise.y + 1) === null && this.edifices.dessus(x, z, this.prise.y + 1) === null && this.place3.eau(x, z) === null && !this.feux.foyers.some((f) => Math.hypot(f.x - x, f.z - z) < 0.8); }
  private verser(x: number, z: number, q: Pris): void { const k = this.chantiers.fouille(x, z, this.la(x, z)); k.f.verser(x - k.X, z - k.Z, this.prise.y + 1.7 * this.prise.taille, q); }
  /** Une brassée de terre remuée sous sa main. */
  private tas(essai: boolean): Sorte | null {
    const p = this.prise; for (const d of [0.55, 0.85, 0.25]) { const [x, z] = this.devantSoi(d), k = this.chantiers.en(x, z); if (!k) continue; const m = k.f.ramasser(x - k.X, z - k.Z, p.y + 0.9, 0.0003, true), V = m && POIGNEE(m); if (!m || !V || k.f.ramasser(x - k.X, z - k.Z, p.y + 0.9, V, true) !== m) continue; if (!essai) k.f.ramasser(x - k.X, z - k.Z, p.y + 0.9, V); return enSac(m); }
    return null;
  }
  private fouiller(dt: number): void {
    const p = this.prise, { dire } = this.autourDeLui; this.pluieVue += ((this.vie ? this.ciel.pluie : 0) - this.pluieVue) * Math.min(1, dt / 40);
    this.chantiers.avancer(dt, p.x, p.z, this.marche.lieu, this.m.g, (this.autourDeLui.colle() / 100) * (1 - 0.45 * this.pluieVue)); this.abri = 1 - Math.min(1, 1.25 * this.chantiers.jour(p.x, p.y + 1.2 * p.taille, p.z));
    this.papier.clarte.value = vers(this.papier.clarte.value, Math.max(0.05, Math.min(1, 1.25 * this.chantiers.jour(p.x, p.y + 1.1 * p.taille, p.z))), dt, 5);
    if (this.structures.la.length) { const v = this.chantiers.la.reduce((s, c) => s + c.f.version, 0); if (v !== this.solVu) { this.solVu = v; this.structures.relire(); } }
    for (const c of this.chantiers.la) for (const e of c.f.evenements.splice(0)) {
      const d = Math.hypot(e.x + c.X - p.x, e.z + c.Z - p.z); if (d > 14) continue; this.chantiers.eclats(e.x + c.X, e.y, e.z + c.Z, e.m, e.quoi === 'effrite' ? 1 : 2);
      if (e.quoi === 'effrite') { if (e.y > p.y + 1 && d < 3 && this.t - this.ditSol > 5) { this.ditSol = this.t; dire('Le plafond s’effrite.', 'Recule ! Trop large, il ne tient plus : il lui faudrait des étais.'); } continue; }
      if (!CALME) this.heurtee = Math.max(this.heurtee, Math.min(0.5, 0.8 / (1.5 + d)));
      if (this.t - this.ditSol > 2.5) { this.ditSol = this.t; const w = voute(TERRES[e.m], this.m.g).toLocaleString('fr-FR', { maximumFractionDigits: 1 }); if (e.quoi === 'voute') dire('La voûte tombe.', `Ici, elle ne porte que sur ${w} m de large. Plus étroit, ou étayé, elle tiendrait.`); else dire('La paroi s’éboule.', 'Trop haute pour ce qui la tient. En pente, elle resterait.'); }
    }
    // Ce qui lui tombe dessus.
    if (this.recu.t > 0 && (this.recu.t -= dt) <= 0) { const { kg, haut } = this.recu; this.recu = { kg: 0, haut: 0, t: 0 }; if (kg > 8 && this.vie && !this.vie.mort) { this.gestes.encaisser(); this.heurtee = 0.8; this.vie.tomber(Math.sqrt(2 * this.m.g * (haut + 1)) * Math.min(1.1, 0.55 + kg / 160), this.lois); } }
  }
  protected tronc(loin: number): [number, number, number] | null {
    const p = this.prise; let [r, mieux]: [[number, number, number] | null, number] = [null, Infinity];
    for (const a of this.arbres) {
      const t = a.bois[0], d = Math.hypot(a.x - p.x, a.z - p.z), face = ((a.x - p.x) * Math.cos(p.cap) - (a.z - p.z) * Math.sin(p.cap)) / (d || 1);
      if (d - t.r > loin || d - t.r > mieux || face < 0.8) continue;
      mieux = d - t.r; const k = Math.max(0, d - t.r * 0.95) / (d || 1); r = [p.x + (a.x - p.x) * k, a.y + Math.min(0.9, 0.3 * a.h), p.z + (a.z - p.z) * k];
    }
    return this.structures.devant(p.x, p.y, p.z, p.cap, Math.min(loin, mieux)) ?? r;
  }
  private abattu(x: number, y: number, z: number): void {
    const o = this.choses.objet, p = this.prise; if (!o || !this.vie) return;
    let m: (typeof this.arbres)[number] | null = null, R = 0, d = 0.6;
    for (const a of this.arbres) { const t = a.bois[0], w = Math.hypot(a.x - x, a.z - z) - t.r; if (w < d) { m = a; R = t.r; d = w; } }
    if (!m) return;
    const a = m, r = Math.max(0.03, R);
    if (!this.bucheron.frapper(a.cle, coupsPour(r, o), { x: a.x, y, z: a.z, r }, p)) return;
    const s = Math.hypot(a.x - p.x, a.z - p.z) || 1;
    this.coucherArbre(a, r, { x: (a.x - p.x) / s, z: (a.z - p.z) / s });
    this.autourDeLui.dire('L’arbre tombe.', 'Son bois est vert : il porte encore son eau, et brûlera mal tant qu’il n’aura pas séché.');
  }
  private coucherArbre(a: Arbre & { x: number; y: number; z: number }, R: number, sens: { x: number; z: number }): void {
    const r = Math.max(0.03, R), plis = this.autourDeLui.modele(a.cle, a.h);
    const pente = (this.fond(a.x + sens.x * a.h * 0.6, a.z + sens.z * a.h * 0.6) - a.y) / (a.h * 0.6), la = { x: a.x, y: a.y, z: a.z, r, h: a.h };
    this.autourDeLui.abattre(a.cle); this.luArbres = -9;
    const fini = () => { const { buche, vert } = debiter(r, a.h); for (let i = 0; i < buche + vert; i++) { const k = a.h * (i < buche ? 0.12 + (0.45 * i) / Math.max(1, buche) : 0.6 + 0.3 * h(i)); this.recoltes.poser(i < buche ? 'buche' : 'vert', a.x + sens.x * k, a.z + sens.z * k); } this.luArbres = -9; };
    if (plis) this.bucheron.tomber(a.cle, plis, la, sens, pente, fini); else fini();
  }
  protected get voulu(): boolean { return this.vise3?.quoi === 'tas' && this.tas(true) !== null; }
  protected agi(a: Geste): void {
    const p = this.prise, v = this.vie;
    if (!v) return;
    if (a === 'nouer' && this.panse) {
      this.panse = false; const s = this.combustible; this.combustible = null;
      if (s && this.sac.sortir(s)) { v.panser(); this.autourDeLui.dire('Le sang s’arrête.', 'Serrée, la plaie peut se fermer. Il faudra des jours pour refaire ce sang.'); }
      this.dessinerSac(); return;
    }
    if (this.vise3?.quoi === 'four') { this.vise3 = null; this.sortir(true); this.dessinerSac(); return; }
    if (this.vise3?.quoi === 'allumer') { this.vise3 = null; this.combustible = null; const f = this.fourAAllumer; if (f) { f.allume = true; this.autourDeLui.dire('Le feu a pris.', f.quoi === 'forge' ? 'Donne-lui de l’air : le soufflet est à gauche.' : 'Ses murs gardent la chaleur : il va monter bien plus haut qu’un feu ouvert.'); } return; }
    if (this.vise3?.quoi === 'cendre') { this.vise3 = null; const f = this.feux.cendres(p.x, p.z); let n = 0; while (f && f.cendre >= CENDRE && this.sac.mettre('cendre')) { f.cendre -= CENDRE; n++; } if (n) this.autourDeLui.dire(n > 1 ? `${n} poignées de cendre.` : 'Une poignée de cendre.', 'Avec du sable et un four bien chaud, elle fait du verre.'); this.dessinerSac(); return; }
    if (this.vise3?.quoi === 'puiser') { this.vise3 = null; let n = 0; const { sac } = this; while (sac.nombre('pot') && sac.masse + 2 <= sac.force) { sac.sortir('pot'); sac.mettre(this.ciel.salee ? 'mer' : 'plein'); n++; } if (n && this.ciel.salee) this.autourDeLui.dire('De l’eau de mer.', 'Elle te donnerait soif. Mais au laboratoire, l’eau et le sel se séparent.'); else this.autourDeLui.dire(n ? 'Deux litres d’eau.' : 'C’est trop lourd.', n ? 'De quoi tenir une journée loin de la rivière.' : 'Tu portes déjà la moitié de ton poids.'); this.dessinerSac(); return; }
    if (a === 'pomper') return;
    if (a === 'depecer') {
      const q = this.depouille(); if (!q) return;
      const { viande, peau } = depecer(q), n = this.sac.mettre('viande', viande), [x, z] = this.devantSoi(0.4);
      for (let i = n; i < viande; i++) this.recoltes.poser('viande', x, z);
      if (peau) for (const s of ['peau', 'corde'] as const) if (!this.sac.mettre(s)) this.recoltes.poser(s, x, z);
      if (n < viande) { this.luArbres = -9; this.autourDeLui.dire('Ton sac est plein.', 'Le reste est à terre.'); }
      else if (peau) this.autourDeLui.dire('De la viande, une peau, un tendon.', 'Crue, la viande nourrit peu. Le tendon sèche en lien solide.');
      this.traces.verser(x, this.fond(x, z), z, [0, 1, 0], 0.12); this.dessinerSac(); return;
    }
    if (this.vise3?.quoi === 'broche') {
      this.vise3 = null; const b = this.broches.pret(p.x, p.z);
      if (b) {
        this.broches.oter(b);
        if (b.m.etat === 'cuit') { if (!this.sac.mettre('cuite')) { const [x, z] = this.devantSoi(0.5); this.recoltes.poser('cuite', x, z); this.luArbres = -9; } this.autourDeLui.dire('Elle est cuite.', 'La chaleur a défait ses fibres : ton corps en tirera presque deux fois plus.'); }
        else this.autourDeLui.dire('Il ne reste que du charbon.', 'Sèche, la viande a brûlé comme du bois.');
        this.dessinerSac();
      }
      return;
    }
    if (a === 'monter') return;
    if (this.vise3?.quoi === 'tas') { this.vise3 = null; for (let i = 0; i < 3; i++) { const s = this.tas(true); if (!s || !this.sac.peut(s)) break; this.tas(false); this.sac.mettre(s); } this.dessinerSac(); return; }
    if (this.vise3?.quoi === 'gravat') { this.vise3 = null; const q = this.edifices.debris(p.x, p.z); if (q && this.sac.mettre(q.sorte)) this.edifices.prendre(q); this.dessinerSac(); return; }
    if (this.vise3?.quoi === 'debris') { this.vise3 = null; const q = this.structures.debris(p.x, p.z); if (q && this.sac.mettre(q.sorte)) this.structures.prendre(q); this.dessinerSac(); return; }
    if (a === 'tailler' && this.affute) {
      const c = this.affute; this.affute = null; const n = affuter(c.o, c.usure), i = this.sac.outils.indexOf(c.o); c.o = n.o; c.usure = n.usure; if (i >= 0) this.sac.outils[i] = n.o;
      this.autourDeLui.dire('Son fil est revenu.', 'Mais il reste moins de pierre : un jour, il faudra la changer.'); this.sacLu = ''; this.dessinerSac(); return;
    }
    if (a === 'tailler' || a === 'nouer' || a === 'petrir' || a === 'forger') { this.finirOuvrage(); this.dessinerSac(); return; }
    if (a === 'souffler') {
      const f = this.feux.aPortee(p.x, p.z);
      if (this.ouvrage?.r.feu) {
        this.ouvrage = null; const four = this.fourAAllumer;
        if (four && this.sac.changer({ bois: 2, fibre: 1 }, {})) { four.nourrir('bois', 2 * MATIERES.bois.masse); four.allume = true; this.autourDeLui.dire('Le feu a pris.', 'Ses murs gardent la chaleur : il va monter bien plus haut qu’un feu ouvert.'); }
        else if (!four && this.sac.changer({ bois: 2, fibre: 1 }, {})) { const [x, z] = this.devantSoi(0.55), b = { masse: MATIERES.bois.masse, eau: this.eauDuBois }; this.feux.allumer(x, z, [b, b]); this.autourDeLui.dire('Le feu a pris.', 'Il lui faut du bois, de l’air et de la chaleur. Donne-lui des branches, garde-le de la pluie.'); }
      } else if (this.fourneau?.four?.allume) { const q = this.fourneau.four; q.souffle = Math.max(q.souffle, BOUCHE); p.souffle = Math.max(0.15, p.souffle - 0.12); } else if (f) f.souffle = 1;
      this.dessinerSac(); return;
    }
    if (a === 'nourrir') { const f = this.feux.aPortee(p.x, p.z), s = this.combustible; this.combustible = null; if (f && s === 'viande') { if (this.sac.sortir(s)) this.broches.poser(f.x, f.z, Math.atan2(p.z - f.z, p.x - f.x), this.fond(f.x, f.z), MATIERES.viande.masse, this.air.T); } else if (f && s && this.sac.sortir(s)) f.ajouter(MATIERES[s].masse, Math.max(MATIERES[s].brule!.eau, this.eauDuBois)); this.dessinerSac(); return; }
    if (a === 'manger' && this.enBouche) {
      // Une petite faim, une poignée ; il s'arrête quand il n'a plus faim.
      const { mange } = MATIERES[this.enBouche];
      for (let i = 0; i * MATIERES[this.enBouche].volume < 0.85 && mange && (i === 0 || v.manque > 0) && this.sac.sortir(this.enBouche); i++) { v.manger(mange.energie, mange.eau); if (mange.reste) { this.sac.mettre(mange.reste); break; } }
      this.enBouche = null;
    } else if (this.vise3?.quoi === 'fibre') { if (this.autourDeLui.faucher(this.marche.lieu, true)) this.sac.mettre('fibre'); }
    else if (this.vise3) { const t = this.recoltes.aPortee(p.x, p.z); if (t && this.sac.mettre(t.sorte, 1, t.dur)) { this.recoltes.prendre(t, this.horloge); this.luArbres = Math.min(this.luArbres, this.t - 0.4); } }
    this.vise3 = null; this.dessinerSac();
  }
  // --- Le sac ouvert ---
  private get rangs(): Chose[] { return this.choses.liste.filter((x) => x.etat === 'sac'); }
  private get coffre(): Sac | null { return this.ateliers.aPortee(this.prise.x, this.prise.z, 'coffre')?.coffre ?? null; }
  /** Ce que l'on fait de ce que l'on a choisi. */
  private user(quoi: string): void {
    const p = this.prise, s = this.choisis[this.choisis.length - 1], { sac, vu } = this;
    if (quoi === 'ranger') { const c = this.choses.tenu; if (c && sac.ranger(c.o)) { this.choses.ranger(); this.vu = null; } else if (c) this.autourDeLui.dire('Ton sac est plein.', 'Pose quelque chose d’abord.'); return this.dessinerSac(); }
    if (quoi.startsWith('assembler')) { const r = choix(this.choisis, (x) => sac.nombre(x), this.cadre); if (Array.isArray(r)) this.assembler(r[+quoi.slice(10) || 0]); return; }
    if (quoi.startsWith('labo-')) return this.experience(quoi.slice(5));
    if (quoi === 'allumer') return this.allumer();
    if (quoi === 'souffler') return this.pomper();
    if (quoi === 'sortir' || quoi === 'vider') { this.sortir(quoi === 'sortir'); return this.dessinerSac(); }
    if (s && (quoi === 'enfourner' || quoi === 'nourrir')) { this.garnir(s, quoi === 'nourrir'); return this.dessinerSac(); }
    if (quoi === 'affuter') { const c = vu ?? this.choses.tenu; if (c && p.agir('tailler')) { this.ouvrage = null; this.affute = c; this.versEtabli(); this.fermer(); } return; }
    if (quoi === 'main' && vu) return this.sortirOutil(vu);
    if (quoi === 'reprendre') { const c = this.coffre, q = this.auCoffre; if (c && q) { const n = c.nombre(q), k = sac.mettre(q, n, c.dur(q)); for (let i = 0; i < k; i++) c.sortir(q); if (k < n) this.autourDeLui.dire('Ton sac est plein.', 'Le reste attend dans le coffre.'); if (!c.nombre(q)) this.auCoffre = null; } return this.dessinerSac(); }
    if (!s || !sac.nombre(s)) return;
    if (quoi === 'deposer') { const c = this.coffre; if (c) { const n = sac.nombre(s), k = c.mettre(s, n, sac.dur(s)); for (let i = 0; i < k; i++) sac.sortir(s); if (k < n) this.autourDeLui.dire('Le coffre est plein.', ''); } return this.dessinerSac(); }
    if (quoi === 'manger') return this.manger(s);
    if (quoi === 'main') this.empoigner(s);
    else if (EN_TAS[s]) { const [x, z] = this.devantSoi(0.75); if (this.peutVerser(x, z) && sac.sortir(s)) this.verser(x, z, { m: EN_TAS[s]!, V: MATIERES[s].masse / TERRES[EN_TAS[s]!].rho }); }
    else { const dur = sac.dur(s); if (sac.sortir(s)) { this.recoltes.poser(s, ...this.devantSoi(0.6), dur); this.luArbres = -9; } }
    this.dessinerSac();
  }
  private manger(s: Sorte): void { if (this.prise.milieu === 'sol' && this.prise.agir('manger')) { this.enBouche = s; this.fermer(); } }
  private empoigner(s: Sorte): void {
    const p = this.prise;
    if (s === 'baton') { if (this.sac.sortir(s)) { this.degager(); this.choses.empoigner(p); this.fermer(); } return; }
    const c = this.choses.pierres.filter((x) => x.etat === 'libre').sort((a, b) => Math.hypot(b.p.x - p.x, b.p.z - p.z) - Math.hypot(a.p.x - p.x, a.p.z - p.z))[0];
    if (c && this.sac.sortir(s)) { this.degager(); this.choses.prendre(c, p); this.fermer(); }
  }
  /** Reprend en main un objet rangé. */
  private sortirOutil(c: Chose): void { if (c.etat !== 'sac') return; this.degager(); this.choses.prendre(c, this.prise); this.dejaPris(); this.vu = null; this.fermer(); }
  /** Les quatre places à portée de main : une matière, ou `o:` et le nom d'un objet. */
  private get mains4(): (string | null)[] { let l = this.aPorteeDeMain.get(this.sac); if (!l) this.aPorteeDeMain.set(this.sac, l = [null, null, null, null]); return l; }
  private retenir(cle: string): void { const l = this.mains4, i = l.indexOf(null); if (!l.includes(cle) && i >= 0) l[i] = cle; }
  protected rendreRapides(): void { this.rapidesLu = '?'; }
  protected get porteSon(): number { return this.autourDeLui.ciel(this.marche.lieu).P / 101325; }
  protected rapide(i: number): void {
    if (this.etat === 'marcheur') return super.rapide(i);
    const cle = this.mains4[i], p = this.prise; if (!this.vie || this.vie.mort || this.inerte || !cle || p.action || p.vise || this.homme.tenue) return;
    if (cle.startsWith('o:')) {
      const t = this.choses.tenu; if (t && `o:${t.o.nom}` === cle) return this.user('ranger');
      const c = this.rangs.find((x) => `o:${x.o.nom}` === cle); if (c) this.sortirOutil(c); return;
    }
    const s = cle as Sorte; if (!this.sac.nombre(s)) return;
    if (MATIERES[s].mange) this.manger(s); else this.empoigner(s);
  }
  private toucher(quoi: string, cle: string): void {
    if (quoi === 'verser') return this.verserDose(cle as Sorte);
    if (quoi === 'genre' && cle === 'arme') return this.armer(); if (quoi === 'genre' && cle === 'table') return this.dessiner(); if (quoi === 'genre' && cle === 'maison') return this.architecturer();
    if (quoi === 'idee' && this.genre === 'four') { const [k, q] = cle.split(':'); this.garnir(q as Sorte, k === 'feu'); return this.dessinerSac(); }
    if (quoi === 'genre') { this.genre = cle; this.vuLabo = null; this.courant = null; this.forme = ''; this.choisis = []; this.vu = null; this.auCoffre = null; }
    else if (quoi === 'sorte') { const s = cle as Sorte; this.vu = null; this.choisis = this.choisis.includes(s) ? this.choisis.filter((x) => x !== s) : [...this.choisis.slice(-2), s]; }
    else if (quoi === 'garde') this.auCoffre = this.auCoffre === cle ? null : cle as Sorte;
    else if (quoi === 'outil') { const c = cle === 'tenu' ? this.choses.tenu : this.rangs[+cle]; this.choisis = []; this.vu = this.vu === c ? null : c; }
    else if (quoi === 'idee') { this.vu = null; const [de, nom] = cle.split('#'); this.choisis = de.split('+') as Sorte[]; this.forme = nom ?? ''; }
    else if (quoi === 'faire') return this.user(cle);
    else {
      const l = this.mains4, i = +cle, s = this.choisis.length === 1 ? this.choisis[0] : null, k = this.vu ? `o:${this.vu.o.nom}` : s;
      if (!k) return this.rapide(i);
      if (s && !MATIERES[s].mange && s !== 'pierre' && s !== 'baton') this.autourDeLui.dire('Cela s’assemble, mais ne sert pas seul.', '');
      else if (l[i] === k) l[i] = null; else { l.forEach((x, n) => { if (x === k) l[n] = null; }); l[i] = k; }
    }
    this.dessinerSac();
  }
  private caseDe(cle: string | null): Case | null {
    if (!cle) return null;
    if (cle.startsWith('o:')) { const t = this.choses.tenu, tenu = !!t && `o:${t.o.nom}` === cle, c = tenu ? t : this.rangs.find((x) => `o:${x.o.nom}` === cle); return c ? { cle, nom: c.o.nom, plis: () => plierObjet(c.o), attr: '', choisi: tenu } : null; }
    const s = cle as Sorte, n = this.sac.nombre(s); return n ? { cle: s, nom: MATIERES[s].nom, plis: () => plier(s), n, attr: '' } : null;
  }
  private genres(coffre: Sac | null, four: Four | null): Vitrine['genres'] { return [{ cle: 'tout', picto: 'sac', nom: 'Tout' }, { cle: 'matiere', picto: 'branche', nom: 'Matières' }, { cle: 'outil', picto: 'hache', nom: 'Outils' }, { cle: 'manger', picto: 'fruit', nom: 'À manger' }, ...(coffre ? [{ cle: 'coffre', picto: 'coffre' as const, nom: 'Le coffre' }] : []), ...(four ? [{ cle: 'four', picto: four.quoi, nom: four.quoi === 'four' ? 'Le four' : 'La forge' }] : []), ...(this.labo ? [{ cle: 'labo', picto: 'laboratoire' as const, nom: 'Le laboratoire' }] : []), ...(this.ateliers.aPortee(this.prise.x, this.prise.z, 'armurerie') ? [{ cle: 'arme', picto: 'armurerie' as const, nom: 'Dessiner une arme' }] : []), ...(this.cadre.etabli ? [{ cle: 'table', picto: 'equerre' as const, nom: 'Dessiner une construction' }, { cle: 'maison', picto: 'maison' as const, nom: 'Dessiner un bâtiment' }] : [])]; }
  /** Le laboratoire ouvert : ce que l'on peut verser, la fiole vivante, et ce que l'on vient de voir. */
  private dessinerLabo(o: Atelier): void {
    const f = o.fiole!, { sac } = this, fr = (v: number, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), vu = this.vuLabo, fait = vu && vu !== 'cahier' ? FAITS[vu] : null, pH = f.pH, eau = f.eau > 3, sel = f.selSec >= 1000 * MATIERES.sel.masse * 0.999 && !f.chauffe, douce = f.recu >= 2000 && sac.nombre('pot') > 0;
    const faire: Vitrine['faire'] = [{ quoi: 'labo-feu', picto: 'flamme', nom: f.chauffe ? 'Éteindre' : 'Chauffer', fait: f.chauffe }, { quoi: 'labo-flamme', picto: 'allumette', nom: 'Approcher une flamme' }];
    if (sel || douce) faire.push({ quoi: 'labo-recueillir', picto: 'ramasse', nom: 'Recueillir' }); if (eau && this.lames(o)) faire.push({ quoi: 'labo-courant', picto: 'courant', nom: 'Plonger deux métaux' });
    if (!f.vide) faire.push({ quoi: 'labo-vider', picto: 'vider', nom: 'Vider' }); if (this.cahier.size) faire.push({ quoi: 'labo-cahier', picto: 'cahier', nom: 'Le cahier' });
    const lignes = [...this.cahier].filter((k) => FAITS[k].equation), K = Object.keys(FAITS).filter((k) => FAITS[k as Fait].equation).length;
    this.inventaire.montrer({
      genres: this.genres(this.coffre, this.fourneau?.four ?? null), genre: 'labo', vides: 0, idees: [],
      cases: this.dosesDe(o).map(([s, n]) => ({ cle: s, nom: `Verser ${DOSES[s]!.nom}`, plis: () => plier(s), n: Math.min(n, 99), attr: `data-verser="${s}"` })),
      fiche: vu === 'cahier' ? { titre: `Le cahier : ${lignes.length} sur ${K}`, texte: '', liste: lignes.map((k): [string, string] => [FAITS[k].titre, FAITS[k].equation]), jauges: [], cle: 'labo', plis: () => fioleVue(this.vueFiole(f), true) } : {
        titre: fait?.titre ?? (f.vide ? 'Une fiole vide' : 'La fiole'), texte: fait?.texte ?? (f.vide ? 'Touche une matière : une dose y tombe. Mélange, chauffe, et regarde.' : ''), cle: 'labo', plis: () => fioleVue(this.vueFiole(f), true), vif: () => fioleVue(this.vueFiole(f), true),
        jauges: [{ nom: 'Liquide', v: f.eau / FIOLE.eau, dit: eau ? `${fr(Math.round(f.eau / 10) * 10)} mL` : 'à sec' }, { nom: 'Chaleur', v: f.T / 110, dit: `${fr(f.T)} °C` }, { nom: 'Acidité', v: eau ? 1 - pH / 14 : 0, dit: eau ? `pH ${fr(pH, 1)}` : '–' }, ...(f.recu > 1 ? [{ nom: 'Distillée', v: f.recu / 2000, dit: `${fr(f.recu / 1000, 1)} L` }] : [])],
      },
      ample: true, phrase: vu === 'cahier' ? (lignes.length ? '' : 'Rien encore.') : this.courant ?? fait?.equation ?? '', faire, rapides: this.mains4.map((x) => this.caseDe(x)), charge: { part: sac.plein, dit: `${fr(sac.masse, 1)} kg, ${fr(sac.place, 1)} L sur ${fr(sac.volume, 1)}` },
    });
  }
  private dessinerSac(): void {
    const v = document.getElementById('v-sac')!, { sac } = this, tenu = this.choses.tenu, rangs = this.rangs;
    this.dessinerRapides(!v.hidden);
    if (v.hidden) { this.sacLu = ''; return; }
    const coffre = this.coffre, cadre = this.cadre; const ouF = this.fourneau, four = ouF?.four ?? null; if ((!coffre && this.genre === 'coffre') || (!four && this.genre === 'four') || (this.genre === 'labo' && !this.labo)) this.genre = 'tout';
    if (this.genre === 'labo') { this.sacLu = ''; return this.dessinerLabo(this.labo!); }
    this.choisis = this.choisis.filter((s) => sac.nombre(s)); if (this.vu && this.vu.etat !== 'sac' && this.vu !== tenu) this.vu = null;
    if (this.auCoffre && !coffre?.nombre(this.auCoffre)) this.auCoffre = null;
    const usure = (c: Chose) => Math.round(c.usure * 50);
    const lu = JSON.stringify([[...sac.contenu], this.choisis, rangs.map((x) => [x.o.nom, usure(x)]), tenu && [tenu.o.nom, usure(tenu)], this.vu?.o.nom, cadre, this.genre, coffre && [...coffre.contenu], this.auCoffre, this.mains4, this.forme, four && [Math.round(four.T / 10), four.allume, four.combustible.toFixed(1), humide(four), four.charge.map((q) => [q.s, q.etat, Math.round(q.fait * 100)])]]);
    if (lu === this.sacLu) return;
    this.sacLu = lu;
    const { genre } = this, dansCoffre = genre === 'coffre' && !!coffre, dansFour = genre === 'four' && !!four, mange = (s: Sorte) => !!MATIERES[s].mange, nom = (s: Sorte, n: number) => (n > 1 ? `${n} ${MATIERES[s].pluriel}` : MATIERES[s].nom.replace(/^une? /, ''));
    const matiere = (s: Sorte, n: number, d: string, choisi: boolean): Case => ({ cle: s, nom: nom(s, n), plis: () => plier(s), n, attr: `${d}="${s}"`, choisi });
    const objet = (c: Chose, d: string): Case => ({ cle: `o:${c.o.nom}`, nom: c.o.nom, plis: () => plierObjet(c.o), attr: `data-outil="${d}"`, choisi: this.vu === c, tenu: c === tenu, etat: c.o.tient ? 1 - c.usure : undefined });
    const paquet = (l: Sorte[]) => [...new Set(l)].map((q): [Sorte, number] => [q, l.filter((x) => x === q).length]);
    const cases = dansFour ? paquet(four.charge.map((q) => (q.etat === 'pret' ? (Object.keys(CHALEUR[q.s]?.donne ?? { [q.s]: 1 }) as Sorte[])[0] : q.s))).map(([s, n]) => matiere(s, n, 'data-charge', false)) : dansCoffre ? [...coffre.contenu].map(([s, n]) => matiere(s, n, 'data-garde', this.auCoffre === s))
      : [...(genre === 'tout' || genre === 'outil' ? [...(tenu && tenu.r <= 0.04 ? [objet(tenu, 'tenu')] : []), ...rangs.map((c, i) => objet(c, String(i)))] : []), ...(genre === 'outil' ? [] : [...sac.contenu].filter(([s]) => genre === 'tout' || mange(s) === (genre === 'manger')).map(([s, n]) => matiere(s, n, 'data-sorte', this.choisis.includes(s))))];
    const cs = dansCoffre || dansFour ? [] : this.choisis, c = cs.length === 1 ? cs[0] : null, lit = (x: Sorte) => sac.nombre(x), r0 = dansCoffre || dansFour ? null : choix(cs, lit, cadre), tous = Array.isArray(r0) ? r0 : [], r = tous.find((x) => x.nom === this.forme) ?? tous[0] ?? null, vu = dansCoffre || dansFour || cs.length ? null : this.vu ?? (tenu && tenu.r <= 0.04 ? tenu : null);
    const maj = (t: string) => t[0].toUpperCase() + t.slice(1), sorteDe = (q: Resultat) => (Object.keys(q.donne) as Sorte[]).pop();
    const plisDe = (q: Resultat): Pliage => (q.batisse ? maquette(q.batisse) : q.outil ? plierObjet(outil(q.outil, 0.75, { metal: q.metal })) : plier(sorteDe(q) ?? 'bois'));
    const dessin = (q: Resultat): Picto => (q.batisse ? q.batisse : q.feu ? 'flamme' : q.outil ? ({ couteau: 'couteau', lance: 'epieu', hache: 'hache', pioche: 'pioche', arc: 'arc', fleche: 'fleche', charge: 'charge', pistolet: 'pistolet', fusil: 'fusil', mitraillette: 'mitraillette', tromblon: 'tromblon' } as const)[q.outil] : DESSINS[sorteDe(q)!]);
    let fiche_: Vitrine['fiche'] = null;
    if (dansFour) fiche_ = { ...fourVu(four), cle: `m:${four.quoi}`, plis: () => maquette(four.quoi) };
    else if (dansCoffre) { const q = this.auCoffre; if (q) fiche_ = { ...fiche(q), cle: q, plis: () => plier(q) }; }
    else if (r && cs.length > 1) {
      const s = sorteDe(r), pierre = (Object.keys(r.prend) as Sorte[]).find((x) => x === 'eclat' || x === 'taillant' || x === 'polie');
      const jauges = r.batisse ? PLANS[r.batisse].besoin.map(([q, n]) => ({ nom: maj(MATIERES[q].pluriel.split(' ')[0]), v: Math.min(1, lit(q) / n), dit: `${Math.min(n, lit(q))} / ${n}` })) : r.outil ? ficheObjet(outil(r.outil, pierre ? sac.dur(pierre) : 0.75, { cale: cadre.etabli, polie: !!r.prend.polie, metal: r.metal }), 0).jauges : s ? fiche(s).jauges : [];
      fiche_ = { titre: maj(r.nom.replace(/^(une?|des) /, '')), texte: r.pourquoi, jauges, cle: `r:${r.nom}`, plis: () => plisDe(r) };
    } else if (cs.length) { const q = cs[cs.length - 1]; fiche_ = { ...fiche(q), cle: q, plis: () => plier(q) }; }
    else if (vu) fiche_ = { ...ficheObjet(vu.o, vu.usure), cle: `o:${vu.o.nom}`, plis: () => plierObjet(vu.o) };
    const faire: Vitrine['faire'] = [];
    for (const q of tous) faire.push({ quoi: q === tous[0] ? 'assembler' : `assembler:${tous.indexOf(q)}`, picto: dessin(q), nom: maj(q.nom), fait: q === r });
    if (dansFour) {
      if (four.prets.length) faire.push({ quoi: 'sortir', picto: 'ramasse', nom: 'Sortir ce qui est prêt', fait: true });
      if (!four.allume && four.combustible > 0.05) faire.push({ quoi: 'allumer', picto: 'flamme', nom: 'Allumer', fait: !four.prets.length });
      if (four.allume) faire.push({ quoi: 'souffler', picto: this.aSoufflet(ouF!) ? 'soufflet' : 'souffle', nom: this.aSoufflet(ouF!) ? 'Actionner le soufflet' : 'Souffler', fait: veutAir(four) });
      if (four.charge.length > four.prets.length) faire.push({ quoi: 'vider', picto: 'sac', nom: 'Tout reprendre' });
    }
    if (dansCoffre && this.auCoffre) faire.push({ quoi: 'reprendre', picto: 'sac', nom: 'Reprendre', fait: true });
    if (c) {
      if (mange(c)) faire.push({ quoi: 'manger', picto: 'mange', nom: MATIERES[c].mange!.energie ? 'Manger' : 'Boire' });
      if (four && accepte(four, c)) faire.push({ quoi: 'enfourner', picto: 'four', nom: 'Mettre au four' });
      if (four && BRULE_COMME[c]) faire.push({ quoi: 'nourrir', picto: 'flamme', nom: `Donner au feu ${four.quoi === 'four' ? 'du four' : 'de la forge'}` });
      if (c === 'pierre' || c === 'baton') faire.push({ quoi: 'main', picto: c === 'pierre' ? 'lance' : 'pique', nom: 'Prendre en main' });
      if (coffre) faire.push({ quoi: 'deposer', picto: 'coffre', nom: 'Mettre au coffre' });
      faire.push({ quoi: 'poser', picto: 'pose', nom: 'Poser' });
    }
    if (vu) {
      faire.push(vu === tenu ? { quoi: 'ranger', picto: 'ranger', nom: `Ranger ${vu.o.nom}` } : { quoi: 'main', picto: 'ramasse', nom: `Prendre ${vu.o.nom} en main`, fait: true });
      if (cadre.etabli && vu.o.tranchant > 0.3 && vu.usure > AFFUTABLE && lit('pierre')) faire.push({ quoi: 'affuter', picto: 'affute', nom: 'Affûter' });
    }
    const phrase = typeof r0 === 'string' ? r0 : cs.length > 1 && !r ? 'Rien ne se passe entre elles.' : dansFour ? '' : dansCoffre ? (coffre.vide ? 'Le coffre est vide.' : this.auCoffre ? '' : 'Choisis ce que tu reprends.')
      : cs.length || vu ? (vu && vu.o.tranchant > 0.3 && vu.usure > 0.5 ? (cadre.etabli ? (lit('pierre') ? '' : 'Il te faut une pierre pour l’affûter.') : 'Elle s’ébrèche : un établi et une pierre l’affûteraient.') : '') : !cases.length ? 'Rien encore.' : cadre.etabli ? 'À l’établi, tu peux aussi fendre, ajuster et polir.' : 'Choisis une chose, ou deux, ou trois.';
    const garnit = dansFour ? [...sac.contenu.keys()].flatMap((q) => [...(accepte(four, q) ? [['cuire', q] as const] : []), ...(BRULE_COMME[q] && four.combustible + MATIERES[q].masse <= four.corps.combustible && !(q === 'buche' && four.quoi === 'four') ? [['feu', q] as const] : [])]).slice(0, 8) : [];
    const formes = dansCoffre || dansFour ? [] : idees([...sac.contenu.keys()], lit, cadre, c);
    const pense = dansCoffre || dansFour || (r && cs.length > 1) ? [] : formes.filter((x) => x.r.nom !== r?.nom).slice(0, 6), K = coffre && dansCoffre ? coffre : sac, k1 = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    this.inventaire.montrer({
      genres: this.genres(coffre, four),
      genre, cases, vides: Math.max(0, 15 - cases.length), fiche: fiche_, phrase, faire,
      idees: dansFour ? garnit.map(([k, q]) => ({ nom: `${k === 'feu' ? 'Donner au feu' : 'Mettre au four'} : ${MATIERES[q].pluriel}`, cle: `${k}:${q}`, plis: () => plier(q) })) : pense.map(({ de, r: q }) => ({ nom: maj(q.nom), cle: de.join('+') + (formes.filter((x) => x.de.join() === de.join()).length > 1 ? `#${q.nom}` : ''), plis: () => (q.feu ? new Pliage().ajouter(plier('bois', 1)).ajouter(plier('bois', 2), ([x, y, z]) => [x * 0.5 - z, y + 0.05, z * 0.5 + x]) : plisDe(q)) })),
      rapides: this.mains4.map((x) => this.caseDe(x)),
      charge: { part: K.plein, dit: `${k1(K.masse)} kg, ${k1(K.place)} L sur ${k1(K.volume)}` },
    });
  }
  /** Sur la vue, sans ouvrir le sac : seulement les places garnies. */
  private dessinerRapides(sac: boolean): void {
    const ou = document.getElementById('rapides')!, l = this.vie && !this.vie.mort && !this.inerte && !sac ? this.mains4.map((x) => this.caseDe(x)) : [], lu = JSON.stringify(l);
    if (lu === this.rapidesLu) return;
    this.rapidesLu = lu; ou.hidden = !l.some(Boolean);
    ou.innerHTML = l.map((c, i) => (c ? `<button type="button" class="rond" data-place="${i}" aria-pressed="${!!c.choisi}" aria-label="${c.choisi ? 'Ranger' : 'Prendre'} ${c.nom.replace(/"/g, '&quot;')}" title="${c.nom.replace(/"/g, '&quot;')} (${i + 1})">${dessinCase(c)}</button>` : '')).join('');
    ou.querySelectorAll<HTMLElement>('[data-place]').forEach((b) => { b.onclick = () => { this.rapide(+b.dataset.place!); b.blur(); }; });
  }
  protected ouvrirSac(): void { this.sacLu = ''; this.inventaire.oublier(); this.choisis = []; this.vu = null; this.auCoffre = null; this.genre = 'tout'; this.dessinerSac(); }
  /** Les jauges, et ce que son corps ressent sur les bords de la vue. */
  private montrerVie(a: Vivant, dt: number): void {
    const choc = this.jauges.maj(dt, indices(a, this.lois), { souffle: a.mort ? 1 : this.prise.souffle, dort: this.endormi, calme: CALME });
    if (choc) { this.gestes.encaisser(); if (!CALME) this.heurtee = Math.min(1, 0.4 + choc); }
    this.dessinerSac(); this.inventaire.avancer(dt, CALME);
  }
  /** Son corps vit un instant ; `monde` : secondes passées à l'horloge du monde. */
  private vivreHumain(dt: number, monde: number): void {
    const a = this.vie!, p = this.prise, { dire, ciel } = this.autourDeLui;
    this.horloge += monde;
    if (this.t - this.luA > 0.5) { this.luA = this.t; const c = ciel(this.marche.lieu); this.ciel = c; this.lois = c.lois; this.aBoire = this.eauPres; }
    const eau = this.place3.eau(p.x, p.z), haut = 1.73 * p.taille, fond = eau === null ? 0 : Math.min(1, Math.max(0, (eau - p.y) / haut));
    // Couché dans dix centimètres d'eau, on respire encore ; évanoui dans plus profond, non.
    const tete = eau !== null && (p.milieu === 'eau' ? p.y < eau - haut * 0.95 || a.evanoui : eau - p.y > (this.gestes.sommeil > 0.5 ? 0.25 : p.haut * 0.9));
    if (p.choc > 0) { a.tomber(p.choc, this.lois); p.choc = 0; }
    const v = Math.hypot(p.vitesse, p.milieu === 'eau' ? p.vy : 0), [we, wn] = this.m.vent;
    const dehors = 1 - this.abri, c: Ciel = { T: this.ciel.T + 5 * dehors * Math.max(-1, Math.min(1, this.jour * 2)), vent: Math.hypot(we, wn) * VENT_AU_SOL * dehors, pluie: this.ciel.pluie * dehors, o2: this.ciel.o2, feu: this.feux.actif ? Math.max(this.feux.recu(p.x, p.y + 0.5, p.z), 0.9 * this.feux.recu(p.x, p.y + 0.1, p.z)) : 0, soleil: dehors * Math.max(0, this.jour) * (1 - this.ciel.pluie), g: this.m.g, trempe: p.milieu === 'eau' ? 0.85 : fond, tete, serre: !!this.homme.tenue };
    this.lutter(a, dt);
    a.avancer(dt, monde, c, { v, nage: p.milieu === 'eau', dort: this.endormi, charge: this.sac.masse, lit: this.lit && !this.lit.va ? MATELAS : 0 }, this.lois);
    p.force = a.force; p.jambe = a.jambe; p.charge = this.sac.masse / a.masse;
    this.montrerVie(a, dt);
    if (!p.action) this.vise3 = null; this.travailler(dt); this.monter(dt); this.monterForme(dt); this.monterMaison(dt);
    if (this.vers2 !== null) { if (!p.action) this.vers2 = null; else { const c = this.vers2 - p.cap; p.cap += Math.atan2(Math.sin(c), Math.cos(c)) * Math.min(1, 5 * dt); } }
    if (this.homme.tenue) this.couche = 0;
    if (a.cuit > 0.03 && !a.mort && this.t - this.bruleDit > 8) { this.bruleDit = this.t; dire(...MOTS.cuit); }
    // --- Dormir : couché, sans bouger ; on se réveille reposé, ou parce que le corps appelle ---
    this.couche = p.posture === 'couche' && p.milieu === 'sol' && !this.homme.tenue ? this.couche + dt : 0;
    if (this.couche > ENDORT && this.couche - dt <= ENDORT) dire('Tu t’endors.', 'La nuit file. Bouge pour te réveiller, ou redeviens le Marcheur, en haut à droite.');
    if (this.couche > ENDORT + 15 && !a.evanoui) {
      const appel = a.veille <= 0 && (!this.lit || this.jour > 0.04 || this.couche > ENDORT + 32) ? ['Bien dormi.', this.jour > 0.04 ? 'Le soleil est levé, et tes forces sont revenues.' : 'Tes forces sont revenues.'] : a.T < 35.2 ? ['Le froid te réveille.', ''] : a.soif > 0.045 ? ['La soif te réveille.', ''] : tete ? ['L’eau te réveille.', ''] : null;
      if (appel) { p.posture = 'debout'; this.couche = 0; dire(appel[0], appel[1]); }
    }
    // --- Boire : à genoux, une gorgée après l'autre ---
    if (this.boit) {
      const aGenoux = p.milieu === 'eau' || (p.posture === 'assis' && this.gestes.assise === 'prie');
      if (!aGenoux || !this.aBoire || a.evanoui) this.boit = false;
      else if (p.milieu === 'eau' || this.gestes.part.assis > 0.6) {
        a.boire(0.22 * dt, this.ciel.salee);
        if (this.ciel.salee && a.eau > 0.5) { this.boit = false; dire('Elle est salée.', 'Pour s’en débarrasser, ton corps perd plus d’eau qu’il n’en gagne.'); }
        else if (a.eau <= 0) { this.boit = false; dire('Ta soif est passée.', ''); }
        if (!this.boit && p.milieu === 'sol') p.posture = 'debout';
      }
    }
    // --- Ce que l'on voit de lui ---
    const g = this.gestes, vif = 1 - g.sommeil;
    g.frisson = vers(g.frisson, a.mort ? 0 : a.frisson * (this.endormi ? 0.4 : 1), dt, 2);
    g.lourd = vers(g.lourd, a.mort ? 0 : Math.max(0, Math.min(1, Math.max((a.veille - 14) / 20, (0.75 - a.force) / 0.5))), dt, 1);
    // Il a froid et n'a rien d'autre à faire : il se recroqueville et souffle dans ses mains.
    g.serre = !a.mort && a.frisson > 0.3 && !g.libre && !p.vise; g.boiterie = a.mort ? 0 : a.jambe;
    this.expire -= dt * (p.souffle < 0.6 ? 2.2 : 1);
    if (this.expire < 0 && !a.mort && !tete) {
      if (this.expire < -1.1) this.expire = 3.1;
      else if (c.T < 281 && Math.random() < dt * 9) {
        const { f, e } = this.etre(this.nomCorps), q = f.groupe.quaternion;
        this.traces.souffler(new THREE.Vector3(...e.ou('head', [0, 0.03, 0.11])).applyQuaternion(q).add(f.groupe.position), new THREE.Vector3(Math.cos(p.cap), 0, -Math.sin(p.cap)).multiplyScalar(vif));
      }
    }
    this.saigner(a, dt);
    document.getElementById('voile')!.style.opacity = String(Math.round(100 * Math.max(a.voile, this.couche > ENDORT ? 0.35 : 0)) / 100);
    // --- Le narrateur parle à la place du corps, une fois, puis se tait quelques heures ---
    if (a.mort) {
      if (!this.fini) { this.fermer(); dire('Tu es mort.', FINS[a.mort]); }
      if ((this.fini += dt) > RELEVE) this.renaitre();
      return;
    }
    if (this.endormi) return;
    const s = sensations(a, this.lois).find((x) => x !== 'cuit' && !(this.aBoire && (x === 'soif' || x === 'desseche')) && this.horloge - (this.dits.get(x) ?? -1e9) > 4 * 3600);
    if (s && this.t - this.parle > 7) { this.parle = this.t; this.dits.set(s, this.horloge); dire(MOTS[s][0], MOTS[s][1]); }
  }
  private parle = -9;
  /** Les plaies se voient où elles sont. On ne montre pas celles d'un enfant. */
  private get montre(): boolean { return PERSONNES[this.personne].forme !== 'enfant'; }
  private mine(a: Vivant): Mine {
    const k = (x: number) => Math.round(20 * Math.max(0, Math.min(1, x))) / 20, sang: Record<string, number> = {}, perdu = (1 - a.sang) * 8;
    if (this.montre && a.os) { sang.calf_l = k(0.45 + perdu); sang.foot_l = k(0.1 + perdu); sang.ball_l = k(perdu); }
    if (this.montre) for (const w of a.plaies) {
      // D'abord la plaie seule ; ce qu'il perd descend ensuite sur lui.
      const f = Math.min(0.4, 6 * w.profond) + perdu * 0.8, bas = perdu * 0.9;
      if (w.ou === 'gorge') { sang.neck_01 = k(f); sang.spine_03 = k(bas); sang.upperarm_r = k(bas - 0.2); }
      else if (w.ou === 'flanc') { sang.spine_02 = k(f); sang.lowerarm_r = k(bas); }
      else if (!a.os) { sang.thigh_r = k(f); sang.calf_r = k(bas); }
    }
    if (this.montre && a.mort === 'chute') Object.assign(sang, { calf_l: 0.8, thigh_l: 0.35, spine_03: 0.4, head: 0.3, neck_01: 0.5, lowerarm_r: 0.5, hand_r: 0.5 });
    return { pale: k(Math.max((0.97 - a.sang) * 4, a.soif * 8, a.mort ? 0.8 : 0)), bleu: k(Math.max((36.2 - a.T) / 4, 1 - a.air, a.mort === 'noyade' ? 1 : 0)), rouge: k(Math.max(a.sueur, (a.T - 38) / 2)), mouille: k(a.mouille), cuit: this.montre ? k(a.brulure) : 0, sang };
  }
  private saigner(a: Vivant, dt: number): void {
    const { f, e } = this.etre(this.personne), p = this.prise, m = this.mine(a), cle = JSON.stringify(m);
    // Repeindre un corps entier coûte : seulement quand quelque chose a changé, et la mue finie.
    if (cle !== this.peinte && this.mue >= 1) { this.peinte = cle; peindre(f, e, m); }
    if (!this.montre) return;
    const jambe = e.ou('calf_l', [0, 0, 0]);
    this.traces.fracture(a.os && this.mue >= 1 ? f.groupe : null, jambe);
    const coule = a.coule * dt + (a.mort === 'chute' && this.fini < RELEVE ? 0.3 * dt : 0);
    if (coule > 0 && p.milieu === 'sol' && this.place3.eau(p.x, p.z) === null) {
      this.saigneA += coule;
      if (this.saigneA > 2e-4) {
        const w = new THREE.Vector3(...(a.mort === 'chute' || (!a.os && a.plaies.some((q) => q.ou !== 'croupe')) ? e.ou('spine_03') : jambe)).applyQuaternion(f.groupe.quaternion).add(f.groupe.position), [n0, n1, n2] = this.marche.normale;
        this.traces.verser(w.x, this.fond(w.x, w.z), w.z, [n0, n2, -n1], this.saigneA); this.saigneA = 0;
      }
    }
  }
  /** Le corps reste ; le Marcheur se relève à sa place. */
  private renaitre(): void {
    const a = this.vie!, { f, e } = this.etre(this.personne);
    if (this.montre) { this.traces.fracture(null, [0, 0, 0]); this.traces.laisser(f, e, this.mine(a)); }
    this.recoltes.laisser(this.sac, this.prise.x, this.fond(this.prise.x, this.prise.z), this.prise.z); this.sacs.delete(this.personne);
    this.redevenir();
    this.avant = this.montre ? null : this.avant;
    this.prise.posture = 'debout'; if (this.prise.milieu === 'eau') this.gestes.leve = 1;
  }

  // --- Les arbres : leur vrai bois, leurs vraies feuilles ---
  private lireArbres(): void {
    const p = this.prise;
    if (this.t - this.luArbres < 0.5 && Math.hypot(p.x - this.planteA.x, p.z - this.planteA.z) < 3) return;
    this.luArbres = this.t; this.planteA = { x: p.x, z: p.z };
    this.arbres = this.autourDeLui.arbres(this.marche.lieu, 40).map((a) => { const x = p.x + a.e, z = p.z - a.n; return { ...a, x, z, y: this.fond(x, z) }; });
    if (this.vie) { this.recoltes.regarder(p.x, p.z, this.arbres, (x, z) => this.fond(x, z), this.place3.eau, this.horloge, this.eclatsDeFilon()); this.herbe = p.posture === 'accroupi' && this.autourDeLui.faucher(this.marche.lieu, false); }
    else { const l = this.etat === 'esprit' ? [] : this.eclatsDeFilon(); if (l.length || this.recoltes.la.length) this.recoltes.regarder(p.x, p.z, [], (x, z) => this.fond(x, z), this.place3.eau, this.horloge, l); }
  }
  /** Les morceaux de minerai que la pluie a dégagés, au-dessus des filons. */
  private eclatsDeFilon() { const p = this.prise; return this.autourDeLui.filons(this.marche.lieu).flatMap((f) => affleure(f).map((a) => ({ cle: a.cle, sorte: f.m, x: p.x + f.e + a.e, z: p.z - f.n - a.n, cap: a.cap, dur: TERRES[f.m].dur }))); }
  /** Ce qui est à sa hauteur : plus haut, il passe dessous ; plus bas que son genou, il enjambe. */
  private obstacles(): Heurt[] {
    const p = this.prise, r: Heurt[] = [], bas = p.y + (p.posture === 'ventre' ? 0.12 : 0.3) * p.taille, haut = p.y + p.haut;
    const rond = (x: number, z: number, R: number, mou = false) => { if (R > 0.01) r.push({ x, z, X: x, Z: z, r: R, mou }); };
    for (const a of this.arbres) {
      if (Math.hypot(a.x - p.x, a.z - p.z) > 2.5 + 0.55 * a.h) continue;
      const [b0, h0] = [bas - a.y, haut - a.y];
      for (const { a: A, b: B, r: R } of a.bois) {
        const [y0, y1] = [Math.min(A[1], B[1]) - R, Math.max(A[1], B[1]) + R];
        if (y1 < b0 || y0 > h0) continue;
        const dy = B[1] - A[1], k = (y: number) => (Math.abs(dy) < 1e-3 ? 0 : Math.min(1, Math.max(0, (y - A[1]) / dy))), [u, v] = Math.abs(dy) < 1e-3 ? [0, 1] : [k(b0), k(h0)];
        r.push({ x: a.x + A[0] + (B[0] - A[0]) * u, z: a.z + A[2] + (B[2] - A[2]) * u, X: a.x + A[0] + (B[0] - A[0]) * v, Z: a.z + A[2] + (B[2] - A[2]) * v, r: R, mou: R < 0.015 });
      }
      for (const { p: [x, y, z], r: R, h: H } of a.feuilles) {
        if (H > 0) {
          // La jupe d'un sapin : le bout des branches plie, leur milieu arrête.
          const y0 = Math.max(b0, y); if (y0 > h0 || y0 > y + H) continue;
          const large = R * (1 - (y0 - y) / H); rond(a.x + x, a.z + z, large * 0.55); rond(a.x + x, a.z + z, large, true);
        } else { const d = Math.max(0, b0 - y, y - h0); if (d < R) rond(a.x + x, a.z + z, Math.sqrt(R * R - d * d) * 0.9, true); }
      }
    }
    for (const b of this.betes) if (b.haut > 0.35 && b.y + b.haut > bas && b.y < haut) rond(b.x, b.z, b.r);
    r.push(...this.chantiers.parois(p.x, p.z, p.y + 0.45 * p.taille, haut));
    r.push(...this.ateliers.heurts(bas, haut, this.lit?.pres || (this.lit && !this.lit.va) ? this.lit.o : null)); if (!this.assis) r.push(...this.structures.heurts(p.y + 0.4 * p.taille, haut, p.x, p.z)); if (this.edifices.la.length) r.push(...this.edifices.heurts(p.y + 0.5 * p.taille, haut, p.x, p.z));
    return r;
  }
  /** Ce point est-il dans du bois (à `marge` près) ? 0 non, 1 une branche fine, 2 un vrai tronc ; `feuilles` : elles comptent aussi. */
  private auBois(x: number, y: number, z: number, marge: number, feuilles = false): 0 | 1 | 2 {
    let r: 0 | 1 | 2 = 0;
    for (const a of this.arbres) {
      const [dx, dy, dz] = [x - a.x, y - a.y, z - a.z];
      if (dx * dx + dz * dz > (0.5 * a.h + 0.3) ** 2 || dy > a.h + 0.5) continue;
      for (const { a: A, b: B, r: R } of a.bois) {
        const [ux, uy, uz] = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], k = Math.min(1, Math.max(0, ((dx - A[0]) * ux + (dy - A[1]) * uy + (dz - A[2]) * uz) / (ux * ux + uy * uy + uz * uz)));
        if ((dx - A[0] - ux * k) ** 2 + (dy - A[1] - uy * k) ** 2 + (dz - A[2] - uz * k) ** 2 < (R + marge) ** 2) { if (R > 0.12) return 2; r = 1; }
      }
      if (feuilles) for (const { p: q, r: R, h: H } of a.feuilles) {
        const l = Math.hypot(dx - q[0], dz - q[2]), v = dy - q[1];
        if (H > 0 ? v > -marge && v < H && l < R * (1 - Math.max(0, v) / H) + marge : Math.hypot(l, v) < R + marge) return 2;
      }
    }
    return r;
  }
  protected bouche(x: number, y: number, z: number): 0 | 1 | 2 | 3 {
    if (this.chantiers.la.length && [0, 1, 2, 3, 4].some((k) => this.chantiers.solide(x + (k === 1 ? 0.12 : k === 2 ? -0.12 : 0), y + (k === 0 ? 0.1 : -0.1), z + (k === 3 ? 0.12 : k === 4 ? -0.12 : 0)))) return 3;
    if (this.edifices.la.length && this.edifices.touche(x, y, z, 0.13)) return 3;
    const b = this.auBois(x, y, z, 0.16, true);
    return b || (this.ateliers.touche(x, y, z, 0.15) ? 1 : 0) || (this.betes.some((q) => y > q.y && y < q.y + q.haut + 0.1 && Math.hypot(x - q.x, z - q.z) < q.r + 0.15) ? 1 : 0);
  }

  // --- Le monde, compté depuis ses pieds ---
  private la(x: number, z: number): Lieu { return avance(this.ici.l, x - this.ici.x, this.ici.z - z, this.m.R); }
  private facette(x: number, z: number): Facette {
    const l = this.la(x, z), f = this.m.sol(l), e = this.m.eau(l);
    return e.gelee && e.niveau > f.h ? { h: e.niveau, est: 0, nord: 0 } : f;
  }
  protected fond(x: number, z: number): number { return this.chantiers.sol(x, z, this.prise.y + 0.5 * this.prise.taille) ?? this.facette(x, z).h; }
  private readonly place3: Place = (() => {
    const moi = this;
    return {
      get g() { return moi.m.g; },
      sol: (x: number, z: number) => {
        let y = this.fond(x, z); const p = this.prise;
        // Enseveli, il reste où il est : la terre ne le hisse pas au jour.
        if (y - p.y > 1.1 && Math.abs(x - p.x) + Math.abs(z - p.z) < 0.02 && this.chantiers.sol(x, z, p.y) !== null) y = p.y;
        const d = this.assis ? null : this.structures.dessus(x, z, this.prise.y + 0.5), b = this.edifices.la.length ? this.edifices.dessus(x, z, this.prise.y + 0.5) : null; return Math.max(y, d ?? y, b ?? y); },
      plafond: (x: number, z: number) => this.chantiers.plafond(x, z, this.prise.y + 0.5 * this.prise.taille),
      get heurts() { return moi.heurts; },
      eau: (x: number, z: number) => { if (this.chantiers.sol(x, z, this.prise.y) !== null) return this.chantiers.eau(x, z, this.prise.y); const l = this.la(x, z), e = this.m.eau(l); return e.gelee || e.niveau <= this.m.sol(l).h ? null : e.niveau; },
    };
  })();
  protected get lieu(): Place { return this.place3; }
  protected readonly endroit: Endroit = (() => {
    const moi = this;
    return {
      get g() { return moi.m.g; }, sol: (x: number, z: number) => this.fond(x, z), eau: this.place3.eau,
      touche: (x: number, y: number, z: number) => {
        const s = this.fond(x, z);
        if (y < s) return 'terre' as const;
        if (y < s + 40 && (this.auBois(x, y, z, 0) > 0 || this.ateliers.touche(x, y, z) || this.structures.touche(x, y, z) || this.edifices.touche(x, y, z))) return 'bois' as const;
        if (this.quiEst(x, y, z)) return 'corps' as const;
        return null;
      },
      heurte: (x: number, y: number, z: number, m: string, energie: number, o: Objet) => { if (m === 'terre' && this.prise.action) this.ouvrir(x, y, z, energie * HATE * mord(o === POING ? null : o), 0.3); if (m === 'corps') return this.blesser(x, y, z, energie, o); if (m === 'bois' && this.prise.action?.nom === 'abattre' && !this.cogner(x, y, z, energie * HATE) && !this.structures.frapper(x, y, z, 0.6)) this.abattu(x, y, z); },
    };
  })();
  /** La bête que touche ce point, et où. */
  private quiEst(x: number, y: number, z: number, marge = 0): { b: Bete; zone: Zone } | null {
    for (const b of this.betes) {
      const [dx, dz] = [x - b.x, z - b.z]; if (dx * dx + dz * dz > (1.5 * b.a.espece.corps.taille) ** 2) continue;
      const zone = zoneDe(b.a, dx * b.s + dz * b.q, y - b.y, -dx * b.q + dz * b.s, marge, b.bas); if (zone) return { b, zone };
    }
    return null;
  }
  private blesser(x: number, y: number, z: number, energie: number, o: Objet): { porteur: Porteur; profond: number } | void {
    const t = this.quiEst(x, y, z, 0.04), p = this.prise; if (!t) return;
    const { a } = t.b, vive = !a.mort, lion = a instanceof Lion, r = toucher(a, t.zone, o === POING ? null : o, energie, Math.atan2(t.b.x - p.x, t.b.z - p.z), this.autourDeLui.ciel(this.marche.lieu).lois.plaies);
    if (vive) {
      const elle = !lion || a.vie.sexe === 'f', [Il, e] = elle ? ['Elle', 'e'] : ['Il', ''];
      if (r.profond > 0.01) this.traces.verser(x, this.fond(x, z), z, [0, 1, 0], 0.01, 0.06);
      if (r.mort) this.autourDeLui.dire(`${Il} tombe.`, 'Le choc a brisé son crâne.');
      else if (r.profond > 0.03) this.autourDeLui.dire(r.zone === 'poitrine' ? 'Touché' + e + ' derrière l’épaule.' : `${Il} est blessé${e}.`, lion ? 'Un lion blessé est plus dangereux encore, ou s’enfuit.' : r.zone === 'poitrine' ? 'Suis le sang : elle n’ira pas loin.' : 'Suis son sang. Elle s’arrêtera quand elle se croira loin.');
      else if (r.profond > 0) this.autourDeLui.dire('À peine une éraflure.', 'La pointe n’avait pas assez d’élan.');
    }
    if (o !== POING && perce(o) && r.profond > 0.025) return { porteur: this.suite(a).porteur, profond: r.profond };
  }
  /** Ce que l'on retient d'une bête : comment elle est couchée, ce qu'elle a versé, ce qui est planté en elle. */
  private suite(a: Animal) {
    let s = this.suites.get(a);
    if (!s) {
      const moi = this, repere = (): THREE.Matrix4 | null => {
        const b = moi.betes.find((q) => q.a === a), t = moi.suites.get(a)!;
        if (!b) return a.mort && t.m && Math.hypot(t.m.elements[12] - moi.prise.x, t.m.elements[14] - moi.prise.z) < 50 ? null : t.m;
        const w = 1.5 * t.couche, [c, q] = [Math.cos(w), Math.sin(w)], X = new THREE.Vector3(b.s, 0, b.q), Y0 = new THREE.Vector3(0, 1, 0), Z0 = new THREE.Vector3(-b.q, 0, b.s);
        const Y = Y0.clone().multiplyScalar(c).addScaledVector(Z0, q), Z = Z0.clone().multiplyScalar(c).addScaledVector(Y0, -q);
        return t.m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(new THREE.Vector3(b.x, b.y, b.z).addScaledVector(Y0, 0.08 * t.couche).addScaledVector(Z0, -0.7 * a.espece.corps.taille * q));
      };
      s = { couche: 0, sang: 0, verse: 0, x: 0, z: 0, m: null, porteur: { get repere() { return repere(); }, get la() { return moi.betes.some((q) => q.a === a); }, get mort() { return !!a.mort; } } };
      this.suites.set(a, s);
    }
    return s;
  }
  /** Les bêtes blessées laissent leur sang derrière elles : c'est lui que l'on suit. Morte, elle se vide où elle est tombée. */
  private pister(dt: number): void {
    for (const b of this.betes) {
      if (!b.a.plaies.length && !b.a.mort) continue;
      const s = this.suite(b.a); if (b.a.mort) s.couche += (1 - s.couche) * (1 - Math.exp(-2.2 * dt));
      const coule = b.a.mort ? (b.a.plaies.some((w) => w.coule > 0) && s.verse < 0.02 * b.a.espece.corps.masse ? 0.03 : 0) : b.a.plaies.reduce((t, w) => t + w.coule, 0);
      if (coule <= 0) continue;
      s.sang += coule * dt;
      if (s.sang < 0.0012 || (Math.hypot(b.x - s.x, b.z - s.z) < 1.3 && s.sang < 0.01) || this.place3.eau(b.x, b.z) !== null) continue;
      this.traces.verser(b.x, this.fond(b.x, b.z), b.z, [0, 1, 0], s.sang, 0.055); s.verse += s.sang; s.sang = 0; [s.x, s.z] = [b.x, b.z];
    }
  }
  protected proie(loin: number): [number, number, number] | null {
    const p = this.prise; let [r, mieux]: [[number, number, number] | null, number] = [null, loin];
    for (const b of this.betes) {
      const T = b.a.espece.corps.taille; if (b.a.mort || Math.abs(b.y - p.y) > 1.6) continue;
      const [dx, dz] = [p.x - b.x, p.z - b.z], k = Math.max(-0.4 * T, Math.min(0.45 * T, dx * b.s + dz * b.q)), [X, Z] = [b.x + b.s * k, b.z + b.q * k], d = Math.hypot(X - p.x, Z - p.z), face = ((X - p.x) * Math.cos(p.cap) - (Z - p.z) * Math.sin(p.cap)) / (d || 1);
      if (d - b.a.espece.corps.largeur > mieux || (face < 0.55 && d > 0.5)) continue;
      mieux = d - b.a.espece.corps.largeur; r = [X, b.y + T * 0.74 * (1 - 0.45 * b.bas), Z];
    }
    return r;
  }
  /** Un lion le tient : il ne marche plus, ses crocs entrent, l'air manque. Un coup assez fort le fait lâcher. */
  private lutter(a: Vivant, dt: number): void {
    const p = this.prise, h = this.homme, { dire } = this.autourDeLui;
    h.suivre(this.montre ? a : null, this.feux.foyers.some((f) => f.etat === 'flamme' && Math.hypot(f.x - p.x, f.z - p.z) < 7));
    if (!h.tenue) {
      this.mordA = 0;
      const l = this.betes.find((b) => b.a instanceof Lion && !b.a.mort && b.a.besoin === 'chasse' && b.a.proie?.bete === h && Math.hypot(b.x - p.x, b.z - p.z) < 45);
      if (l && !this.endormi && this.t - this.guetA > 45) { this.guetA = this.t; dire('Un lion t’a choisi.', 'Ne lui tourne pas le dos. Un feu le tient au loin.'); }
      return;
    }
    if (this.mordA === 0) dire('Un lion te tient à la gorge.', 'Frappe-le ! Une lame le fera lâcher.');
    // Son élan l'emporte ; ses pieds freinent.
    const [te, tn] = h.marche.tire ?? [0, 0]; p.vx = (p.vx + te * dt) * Math.exp(-2.5 * dt); p.vz = (p.vz - tn * dt) * Math.exp(-2.5 * dt); if (p.posture === 'assis') p.posture = 'debout';
    const n = Math.floor(this.mordA / 1.7); this.mordA += dt;
    if (Math.floor(this.mordA / 1.7) > n || n === 0 && this.mordA === dt) { a.plaies.push(plaie('gorge', 0.03, 2)); this.gestes.encaisser(); if (!CALME) this.heurtee = 0.7; }
  }
  protected vent(): P3 { const [e, n] = this.m.vent; return [e * VENT_AU_SOL, 0, -n * VENT_AU_SOL]; }
  protected coucher(corps: THREE.Object3D, k: number): void {
    // Un lit est de niveau, même sur une pente.
    if (k <= 0 || this.lit || !this.marche.auSol) return;
    const [e, n, y] = this.marche.normale;
    corps.quaternion.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(e, y, -n)), k));
  }
  /** Monter ralentit, et l'on ne s'élève pas au-dessus du plafond. */
  protected mener(c: Commandes): Commandes {
    if (this.lit?.va) {
      // Toucher au manche, c'est changer d'avis.
      if (c.avant || c.droite || c.sauter) this.lit = null;
      else { 
        // Il marche vers le bord du lit en contournant ses bouts, regarde où il va, puis lui tourne le dos.
        const { x, z } = this.prise, { o, cote } = this.lit, loin = this.bord(), [a, b] = this.ateliers.dedans(o, x, z), droit = (this.lit.pres = b * cote > loin - 0.2), but = [droit ? this.hanches() : a, cote * loin];
        const [X, , Z] = this.ateliers.point(o, but[0], 0, but[1]), [dx, dz] = [X - x, Z - z], d = Math.hypot(dx, dz), la = droit && d < 0.14, v = la || !d ? 0 : Math.min(0.75, 0.3 + d) / d;
        const lacet = la ? o.cap - cote * Math.PI / 2 : d > 0.45 ? Math.atan2(-dz, dx) : this.prise.cap, [co, si] = [Math.cos(lacet), Math.sin(lacet)]; c = { ...c, courir: false, lacet, avant: (dx * co - dz * si) * v, droite: (dx * si + dz * co) * v };
      }
    } else if (this.lit) c = { ...c, lacet: this.prise.cap };
    // Pris à la gorge, son corps fait face à ce qui le tient, où que regarde l'œil : ses coups portent.
    const lion = this.homme.tenue && this.betes.find((b) => b.a === this.homme.tenue);
    if (lion) c = { ...c, lacet: Math.atan2(this.prise.z - lion.z, lion.x - this.prise.x) };
    const p = this.prise, n = Math.hypot(c.avant, c.droite);
    if (p.milieu === 'vol' && p.y > this.fond(p.x, p.z) + PLAFOND) return { ...c, sauter: false };
    if (p.milieu !== 'sol' || n < 0.05 || this.perche) return c;
    const [co, si] = [Math.cos(c.lacet), Math.sin(c.lacet)], f = this.facette(p.x, p.z);
    // Dans une fouille, la pente n'est qu'un pas à descendre ou à monter : elle ne l'arrête pas.
    const k = Math.max(this.chantiers.sol(this.prise.x, this.prise.z, this.prise.y) === null ? 0 : 0.5, enPente(((c.avant * co + c.droite * si) * f.est + (c.avant * si - c.droite * co) * f.nord) / n));
    return { ...c, avant: c.avant * Math.min(1, k), droite: c.droite * Math.min(1, k) };
  }
  protected cadrer(_oeil: THREE.Vector3, _devant: THREE.Vector3, fov: number, pres: number, dt: number): void { this.fov = vers(this.fov, fov, dt, 7); this.pres = pres; }

  /** `version` : celle du relief ; `fin` : le sol fin est arrivé sous lui ; `vu` : quelqu'un le regarde d'assez près. */
  vivreIci(dt: number, version: number, fin: boolean, vu: boolean, monde = 0): void {
    const p = this.prise, m = this.marche;
    this.m = this.autourDeLui.milieu(m.lieu); this.fin = fin;
    // On l'a posé ailleurs : ce qu'il a laissé reste là-bas.
    if (m.lieu !== this.ici.l || Number.isNaN(m.y)) {
      const l = this.ici.l, R = this.m.R, d = m.lieu.longitude - l.longitude;
      p.x += (d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) * Math.cos(l.latitude) * R; p.z -= (m.lieu.latitude - l.latitude) * R;
      this.ici = { x: p.x, z: p.z, l: m.lieu };
      p.vx = p.vy = p.vz = 0; p.milieu = 'sol'; p.y = this.appui();
      this.version = version;
    } else if (version !== this.version) {
      // Le relief s'est affiné, ou s'est usé : il se repose dessus, il n'en tombe pas.
      this.version = version; if (this.chantiers.la.length) this.chantiers.relire(m.lieu, fin); this.structures.reposer(); this.edifices.reposer(this.m.g);
      if (p.milieu === 'sol') p.y = this.appui(); else p.y = Math.max(p.y, this.fond(p.x, p.z));
      if (this.seme) this.choses.reposer((x, z) => this.fond(x, z));
      this.traces.reposer((x, z) => this.fond(x, z)); this.ateliers.reposer();
    }
    if (fin && !this.seme) {
      this.seme = true;
      this.choses.semer((i) => { const a = i * 2.1 + 0.6, r = 1.1 + 0.28 * i, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return [x, this.fond(x, z) + 0.12, z]; });
    }
    this.vus = vu ? 0 : this.vus + dt;
    const calme = this.etat === 'esprit' && p.milieu === 'sol' && this.gestes.sommeil > 0.99;
    if (!calme || this.vus < 0.5) {
      this.lireArbres();
      this.betes = this.autourDeLui.betes(m.lieu).map((b) => { const l = b.a as Animal & { tapi?: boolean; couche?: boolean }; return { ...b, x: p.x + b.e, z: p.z - b.n, s: Math.sin(b.a.marche.cap), q: Math.cos(b.a.marche.cap), bas: l.couche ? 1 : l.tapi ? 0.5 : 0 }; });
      if (!this.vie) this.homme.suivre(null, false);
      this.pister(dt);
      this.heurts = this.obstacles();
      this.border(dt);
      this.avancer(dt);
      this.suivre(dt);
      if (this.vie) {
        this.vivreHumain(dt, monde);
        if (this.vie && this.mue >= 0.5) {
          const { f, e } = this.etre(this.personne), pose = this.gestes.leve < 0.35 ? { x: p.x + Math.sin(p.cap) * 0.75, y: 0, z: p.z + Math.cos(p.cap) * 0.75, cap: p.cap } : null;
          if (pose) pose.y = this.fond(pose.x, pose.z);
          this.recoltes.porter(this.sac, e, f.groupe, pose, f.bas.value, PERSONNES[this.personne].habits.includes('cape') ? 0.12 : PERSONNES[this.personne].habits.includes('drape') ? 0.04 : 0);
          this.recoltes.travailler(this.ouvrage && p.action && p.action.t > (p.action.nom === 'frotter' ? 0.02 : 0.08) && p.action.nom !== 'souffler' ? this.ouvrage.mains : this.chantier && p.action && p.action.t * DUREES.monter > 1 ? [null, this.chantier.o.c.suivante(this.sac)] : this.macon && p.action && p.action.t * DUREES.monter > 1 ? [null, VRAC[this.edifices.suivante(this.macon.e) ?? 'terre'][0]] : this.montage && p.action && p.action.t * DUREES.monter > 1 ? [null, this.structures.suivante(this.montage.f)] : this.affute && p.action?.nom === 'tailler' ? [null, 'pierre'] : p.action?.nom === 'depecer' && !this.choses.tenu ? [null, 'eclat'] : p.action?.nom === 'nourrir' && this.combustible ? [null, this.combustible] : null, e, f.groupe, this.ouvrage?.r.feu ? { y: this.fond(...this.devantSoi(0.45)) } : null);
          this.recoltes.mordre(p.action?.nom === 'manger' && !p.action.fait && p.action.t > 0.12 ? this.enBouche : null, e, f.groupe);
        }
      }
    }
    this.chauffer(dt, monde); this.distiller(dt, monde);
    if (this.feux.actif) {
      if (!this.vie && this.t - this.luA > 0.5) { this.luA = this.t; this.ciel = this.autourDeLui.ciel(m.lieu); }
      const [we, wn] = this.m.vent; this.feux.avancer(dt, monde, this.air, [we * VENT_AU_SOL, -wn * VENT_AU_SOL], p);
    }
    if (this.chantiers.la.length) this.fouiller(dt); else { this.papier.clarte.value = 1; this.abri = 0; }
    this.ateliers.avancer(dt, p.x, p.z); this.porter(dt); this.loger(dt);
    if (this.broches.la.length) this.broches.avancer(monde, this.air.T, (x, y, z) => this.feux.recu(x, y, z), p.x, p.z);
    const choc = this.bucheron.avancer(dt, this.m.g, p);
    if (choc && !CALME) { const d = Math.hypot(choc.x - p.x, choc.z - p.z); this.heurtee = Math.min(0.8, (choc.haut * 0.5) / (3 + d)); }
    this.traces.avancer(dt, monde, p.x, p.z, LOIN);
    this.montrerCorps();
  }
  /** Il est sur un plancher : la pente du terrain n'y compte plus. */
  private get perche(): boolean { const { x, y, z } = this.prise; return y > this.fond(x, z) + 0.02 && ((this.structures.la.length > 0 && this.structures.dessus(x, z, y + 0.1) !== null) || (this.edifices.la.length > 0 && this.edifices.dessus(x, z, y + 0.1) !== null)); }
  /** Ce qui le porte : la terre, la glace, ou l'eau elle-même. */
  private appui(): number { const { x, z } = this.prise; return Math.max(this.place3.sol(x, z), this.place3.eau(x, z) ?? -1e9); }
  private montrerCorps(): void {
    const { x, z } = this.prise;
    for (const c of this.choses.tout) c.f.groupe.visible = this.seme && this.choses.visible(c) && Math.hypot(c.p.x - x, c.p.z - z) < LOIN;
  }

  /** Sa place sur le globe, sa vitesse et ses forces : ce que perçoivent les bêtes, et ce que l'on dessine. */
  private suivre(dt: number): void {
    const p = this.prise, m = this.marche;
    if (p.x !== this.ici.x || p.z !== this.ici.z) { m.lieu = this.la(p.x, p.z); this.ici = { x: p.x, z: p.z, l: m.lieu }; }
    m.y = p.y; m.cap = Math.atan2(Math.cos(p.cap), -Math.sin(p.cap));
    m.v = [p.vx, -p.vz, p.vy];
    m.auSol = p.milieu === 'sol';
    m.etat = p.milieu === 'eau' ? 'nage' : p.milieu !== 'sol' ? 'air' : p.vitesse < 0.12 ? 'debout' : p.vitesse > 2.6 ? 'course' : 'marche';
    const eau = this.place3.eau(p.x, p.z);
    m.trempe = eau === null ? 0 : Math.max(0, eau - p.y);
    const f = (eau !== null && p.y > eau - 0.05) || this.perche ? { est: 0, nord: 0 } : this.facette(p.x, p.z), q = Math.hypot(f.est, f.nord, 1);
    m.normale = [-f.est / q, -f.nord / q, 1 / q];
    if (dt <= 0) return;
    const a: V3 = [(m.v[0] - this.vAvant[0]) / dt, (m.v[1] - this.vAvant[1]) / dt, m.auSol ? 0 : (m.v[2] - this.vAvant[2]) / dt];
    // L'instant où il quitte ou touche le sol est un choc, pas une force qui dure.
    if (p.milieu !== this.milieuAvant) a[2] = p.milieu === 'air' ? -this.m.g : 0;
    this.vAvant = [...m.v]; this.milieuAvant = p.milieu;
    const [we, wn] = [this.m.vent[0] * VENT_AU_SOL - m.v[0], this.m.vent[1] * VENT_AU_SOL - m.v[1]], k = p.milieu === 'eau' ? 0 : freinage(HUMAIN, 1.2) * Math.hypot(we, wn);
    m.a = a; m.parts = forcesDe(a, this.m.g, p.milieu, m.normale, [we * k, wn * k, 0]);
  }

  /** Ce que l'œil du monde doit savoir pour se mettre à sa place. */
  get oeilDuCorps(): Vue['corps'] {
    // Il dort : l'œil part de là où il était, il ne tombe pas avec lui.
    if (this.etat === 'esprit') return this.dernier;
    const { place: o, prise: p } = this, d = this.devant(), eau = this.place3.eau(o.x, o.z);
    return this.dernier = { lieu: this.marche.lieu, y: p.y, oeil: [o.x - p.x, o.y - p.y, o.z - p.z], devant: [d.x, d.y, d.z], fov: this.fov, recul: this.premiere ? 1.5 : Math.max(1.5, this.recul), plonge: eau !== null && o.y < eau };
  }
  /** Hauteur de l'œil au-dessus du sol ou de l'eau (m). */
  get altitudeOeil(): number { const { x, y, z } = this.place; return y - Math.max(this.fond(x, z), this.place3.eau(x, z) ?? -1e9); }

  private tFeu = 0;
  /** `pied` : ses pieds dans l'image ; `k` : unités de l'image par mètre. */
  montrer(pied: THREE.Vector3, k: number, axiome: number, soleil: readonly number[], lumiere: Record<string, THREE.IUniform>): void {
    const p = this.prise, n = this.marche.normale;
    this.jour = soleil[1];
    this.groupe.scale.setScalar(k);
    this.groupe.position.set(pied.x - p.x * k, pied.y - p.y * k, pied.z - p.z * k);
    this.chantiers.montrer(this.groupe.position, k, false); this.edifices.couvrir(this.groupe.position, k);
    this.feux.eclair = this.fracas.eclair; this.feux.montrer(Math.min(0.1, Math.max(0, this.t - this.tFeu)), Math.min(1, Math.max(0, (soleil[1] + 0.1) / 0.25)), p, { axiome, finesse: lumiere.finesse.value as number }); this.tFeu = this.t;
    this.fracas.montrer(0, [p.x, p.y, p.z], [this.place.x, this.place.y, this.place.z], this.tirs.la, { jour: Math.min(1, Math.max(0, (soleil[1] + 0.1) / 0.25)), axiome, finesse: lumiere.finesse.value as number });
    this.feux.eclairer(this.groupe.position, k, this.t);
    this.papier.eclairer(lumiere, { soleil, pente: [-n[0] / n[2], n[1] / n[2]], zero: this.groupe.position.y, echelle: k, axiome, pres: this.pres * k });
  }
}
