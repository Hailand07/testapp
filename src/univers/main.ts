import { pressionA } from '../marcheur/chimie';
import { SEVRAGE } from './lignee';
import { Troupeau } from './troupeau';
import { Voisinage } from './voisins';
import { Homme } from './homme';
import { Clan, Lion, lireLion } from './lion';
import type { Lieu } from './univers';
import { airIci, loisSens } from './sens';
import type { Autre } from './sens';
import * as THREE from 'three';
import { poserCommandes } from '../style/commandes';
import { charger } from '../style/squelette';
import { HORLOGE_MAX, lireAnimal, loisVie, type Animal } from './animal';
import { ASTRES, DEG, JOUR } from './astres';
import { Dessin } from './dessin';
import type { Carnet } from './eaux';
import { brancherGestes } from './gestes';
import { eauHerbe } from './paturage';
import { avance, Facettes, HUMAIN, IMMOBILE, Marche, milieuDe, tient, type Ordre } from './marche';
import { altitudesClimat, cleClimat, Meteo, type Passage } from './meteo';
import { ESPECES, entre, type Petit, type Sorte } from './petits';
import { Banc, Criquets, eauPoisson, lirePetit, Ruches } from './peuples';
import { Incarnation } from './incarnation';
import { nombre, Oeil } from './oeil';
import { coupe, nappe } from './sousSol';
import { direction } from './relief';
import { lireGris } from './terrain';
import type { Usure } from './relief';
import { texteAns, texteDebit, texteDistance, texteTemps, Univers } from './univers';
import { arc, D_GLOBE, nomDe, Vue } from './vue';

/** La page de l'univers : le temps passe, les lois agissent, le regard suit. */
const $ = (id: string) => document.getElementById(id)!;
const toile = $('toile') as HTMLCanvasElement;
const u = new Univers();
const vue = new Vue();
const dessin = new Dessin(toile);
u.relief = dessin.terrain.relief;
let jumeau: Univers | null = null;

// --- La pluie et les rivières : recalculées à part quand une loi qui les fait a changé ---
const meteo = new Meteo();
let cartePrete = false;
let aDonner: { gris: Uint8Array; carnet: Carnet } | null = null;
let cleFaite = '';
let cleVue = '';
let depuis = 0;
let altClimat: Float32Array | null = null;
dessin.terrain.quandEaux = (gris, carnet) => {
  u.eaux = dessin.terrain.eaux;
  if (gris && carnet && u.eaux) aDonner = { gris, carnet };
  cartePrete = true;
};
let montre: unknown = null;
function suivreClimat(): void {
  const g = dessin.terrain.relief.globes[0];
  if (cartePrete && g && !u.terreAbsorbee) {
    if (aDonner) meteo.recevoir(aDonner.gris, aDonner.carnet, g.t);
    aDonner = null;
    // Une montagne usée arrête moins de pluie : le climat suit le sol, de loin en loin tant que les millénaires défilent.
    const sol = u.defile ? `~${Math.floor(ageSol / 2e6)}` : String(sols);
    if (sol !== solClimat) [altClimat, solClimat] = [altitudesClimat(dessin.terrain.relief.globe(), g.l, g.h), sol];
    const e = u.entree(altClimat!);
    const cle = `${cleClimat(e)}|${sol}`;
    if (cle !== cleVue) [cleVue, depuis] = [cle, temps];
    // On attend que le doigt se pose : une seule demande par changement.
    if (cle !== cleFaite && (temps - depuis > 0.35 || !cleFaite)) {
      cleFaite = cle;
      meteo.demander(e, (t) => {
        u.pluies = t.pluies;
        // Un sol usé attend son tour pour se montrer : l'eau attend avec lui.
        if (enRoute && t.flots) enRoute.flots = t.flots;
        else u.flots = t.flots;
      });
    }
  }
  if (u.pluies && montre !== u.pluies) {
    montre = u.pluies;
    dessin.terrain.pleuvoir(u.pluies);
    dessin.terrain.flots = u.flots;
  }
}

// --- L'érosion : le sol suit l'horloge des millénaires, calculé à part ---
/** L'âge du sol affiché ou en préparation (ans), et le nombre de sols qu'on a vus. */
let ageSol = 0;
let sols = 0;
let solClimat = '';
let enVol = false;
let enRoute: Passage | null = null;
let mesureEnVol = false;
let mesure: { f: unknown; r: string } = { f: null, r: '' };
/** Le sol ne prend jamais plus de ce retard sur l'horloge (ans) : elle l'attend. */
const RETARD = 2e6;
function suivreErosion(): void {
  if (!u.pluies || !u.flots || u.terreAbsorbee) return;
  const r = u.reglageErosion;
  const du = u.age - ageSol;
  if (!enVol && !dessin.terrain.prepare && (du >= 300 || (du > 0 && !u.defile))) {
    enVol = true;
    ageSol = u.age;
    return meteo.eroder(du, r, (p) => {
      enVol = false;
      if (!p) return;
      enRoute = p;
      poserSol(p.usure, () => {
        [u.flots, u.bilan, enRoute] = [p.flots, p.bilan, null];
        dessin.terrain.flots = u.flots;
      });
    });
  }
  const cle = JSON.stringify(r);
  if (!u.defile && !enVol && !enRoute && !mesureEnVol && (mesure.f !== u.flots || mesure.r !== cle)) {
    mesure = { f: u.flots, r: cle };
    mesureEnVol = true;
    meteo.mesurer(r, (b) => {
      mesureEnVol = false;
      if (b) u.bilan = b;
    });
  }
}
function poserSol(usure: Usure | null, fait: () => void): void {
  dessin.terrain.user(usure, () => {
    sols++;
    fait();
  });
}
/** Rend au sol une forme connue, et à l'horloge l'âge de ce sol. */
function remettreSol(usure: Usure | null, age: number): void {
  if (!ageSol && !u.age && !enVol) return;
  [enVol, enRoute, ageSol, u.age] = [false, null, age, age];
  meteo.remettre(usure);
  poserSol(usure, () => { dessin.terrain.flots = u.flots; });
}
/** Ce que le temps a fait au sol qu'on regarde : dit quand ça se voit. */
let dernierSol = 0;
function surveillerSol(): void {
  const relief = dessin.terrain.relief;
  if (!relief.usure || temps - dernierSol < 1 || vue.foyer !== 'terre') return;
  dernierSol = temps;
  const l = vue.lieu;
  const h = relief.a(l.latitude, l.longitude) - relief.altitude(direction(l.latitude, l.longitude), undefined, null);
  une('sol-', h < -150, 'La montagne s’use.', `Ici, le sol a perdu ${nombre(Math.round(-h / 10) * 10)} m. L’eau l’a emporté, un grain après l’autre.`);
  une('sol+', h > 30 && u.altitude(l) > u.mer, 'La plaine monte.', `Ici, les rivières ont posé ${nombre(Math.round(h))} m de terre venue des montagnes.`);
  une('delta', relief.emergee(u.mer) > (partAujourdhui ??= relief.fige(null).emergee(u.mer)) + 0.008, 'La terre avance sur la mer.', 'La boue des fleuves remplit les bords de mer : les deltas grandissent.');
}
let partAujourdhui: number | null = null;

let choisi: string | null = null;
/** Le temps choisi au geste : multiplie l'allure qui convient à l'échelle. */
let facteur = 1;
let pause = false;
const AN_PAR_S = 3.2e7;
/** Secondes de l'univers par seconde. */
const allureDuTemps = () => (humain() ? (corps!.endormi ? NUIT : MINUTE) : Math.min(vue.allure * facteur, allureMax()));
/** Dans un corps humain, le temps ne se commande plus : une minute par seconde, une demi-heure quand il dort. */
const [MINUTE, NUIT] = [60, 1800];
const humain = () => corps?.etat === 'humain';
/** Autour de la Terre, on peut aller jusqu'à un million d'années par seconde : le temps d'user une montagne. */
const allureMax = () => (surTerre() && u.flots ? 1e6 * AN_PAR_S : Math.max(AN_PAR_S, vue.allure * 20));
const surTerre = () => vue.foyer === 'terre' && vue.D < 6e7 && !u.terreAbsorbee;
/** Quand le temps file près du sol, il saute de jour en jour, à la même heure : sinon le jour et la nuit clignoteraient. */
let enAttente = 0;
function passer(dt: number): number {
  const js = u.jourSolaire;
  if (vue.foyer !== 'terre' || vue.D > 6e7 || allureDuTemps() < 0.4 * JOUR || js > 40 * JOUR) {
    enAttente = 0;
    return dt;
  }
  enAttente += dt;
  const n = Math.floor(enAttente / js);
  enAttente -= n * js;
  return n * js;
}
let temps = 0;
/** Le Marcheur vit sa vie à sa place ; le regard, lui, va où il veut. */
const marcheur = new Marche({ ...vue.lieu }, { ...HUMAIN, taille: 1.8 });
/** Son corps, dès qu'il est chargé ; on le mène, ou il dort. */
let corps: Incarnation | null = null;
const dedans = () => !!corps && corps.etat !== 'esprit';
/** Le regard vole vers lui : il entrera dans son corps en arrivant. */
let veutEntrer = false;
/** Un troupeau l'attend à quelques pas. On mène le Marcheur ou une des gazelles : les gestes sont les mêmes. */
const troupeau = new Troupeau(avance(vue.lieu, 4.5, 2, u.systeme.de('terre').rayon), u.systeme.de('terre').rayon);
/** Un clan de lions, quand on l'appelle : ensuite, il vit ou s'éteint par ses propres prises. */
const clan = new Clan(troupeau, u.systeme.de('terre').rayon);
/** Les troupeaux et les clans d'à côté : ils échangent leurs jeunes avec ceux qu'on suit. */
const voisinage = new Voisinage(troupeau, clan, u.systeme.de('terre').rayon);
/** Celle qu'on suit : une gazelle, ou un lion. */
let gazelle: Animal = troupeau.betes[0];
const fauve = () => (gazelle instanceof Lion ? gazelle : null);
/** « il » ou « elle ». */
const Il = () => (fauve()?.vie.sexe === 'm' ? 'Il' : 'Elle');
const nomBete = () => (!fauve() ? 'la gazelle' : fauve()!.vie.sexe === 'm' ? 'le lion' : 'la lionne');
const maj1 = (t: string) => t[0].toUpperCase() + t.slice(1);
/** Les petits corps : ils ne viennent que si on les appelle. */
const rayon = () => u.systeme.de('terre').rayon;
const peuples = { criquet: new Criquets(rayon()), abeille: new Ruches(rayon()), poisson: new Banc(rayon()) };
/** Celui qu'on suit. */
let petit: Petit | null = null;
const NOMS_P: Record<Sorte, [string, string, string]> = { criquet: ['le criquet', 'un criquet', 'C'], abeille: ['l’abeille', 'une abeille', 'B'], poisson: ['le poisson', 'un poisson', 'O'] };
let incarne: 'marcheur' | 'gazelle' | 'petit' = 'marcheur';
const mene = () => (incarne === 'gazelle' ? gazelle.marche : incarne === 'petit' ? petit!.marche : marcheur);
const meneVu = () => (incarne === 'gazelle' ? dessin.gazelleVue : incarne === 'petit' ? dessin.petitVu : dessin.marcheurVu);
const facettes = new Facettes(dessin.terrain.relief);
void lireGris('roches').then((g) => { u.roches = g; });
/** Le regard l'accompagne seulement si on est allé le retrouver, et jusqu'à ce qu'on reparte explorer. */
let accompagne = false;
let veutSauter = false;
/** Où le doigt le mène, dans l'image. */
let main: { x: number; y: number } | null = null;
/** Assez près pour le mener, et il est dans l'image. */
const aPortee = (): boolean => {
  const m = meneVu();
  return vue.foyer === 'terre' && vue.D < 400 && !!m && m.x > -40 && m.x < innerWidth + 40 && m.y > -40 && m.y < innerHeight + 40;
};

// --- La parole : un sous-titre, jamais une carte ---
const sous = $('sous');
let finSous = 0;
function dire(titre: string, texte: string, duree = 3 + (titre.length + texte.length) / 16): void {
  const b = document.createElement('b');
  b.textContent = titre;
  sous.replaceChildren(b, texte ? ` ${texte}` : '');
  sous.classList.add('la');
  finSous = temps + duree;
}

/** On apprend en faisant : chaque geste n'est rappelé que tant qu'il n'a pas servi. */
const doigt = matchMedia('(pointer: coarse)').matches;
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const APPRENDRE: [string, string, string][] = [
  ['echelle', 'Plonge.', doigt ? 'Pince l’écran pour changer d’échelle, du système solaire au sol.' : 'Molette : change d’échelle, du système solaire au sol.'],
  ['glisser', 'Explore.', doigt ? 'Glisse le doigt : le sol suit. Pince là où tu veux descendre.' : 'Glisse : le sol suit la souris. La molette descend là où elle pointe, le bouton droit fait tourner la vue.'],
  ['marcheur', 'Ton corps dort.', doigt ? 'Touche le bouton en haut à droite : tu reviens dans le Marcheur, là où tu l’as laissé.' : 'Touche M, ou le bouton en haut à droite : tu reviens dans le Marcheur, là où tu l’as laissé.'],
  ['marcher', 'Tu es le Marcheur.', doigt ? 'Le pouce gauche le mène, l’autre regarde. Pince : l’œil s’éloigne, sans jamais le quitter.' : 'Z Q S D : marcher. Maj : courir. Espace : sauter, encore : voler. Glisse pour regarder, R pour quitter ton corps.'],
  ['gazelle', 'Deviens la gazelle.', doigt ? 'Touche-la, puis pose le doigt sur elle et glisse. Laisse-la sur l’herbe, elle broute ; au bord d’une rivière, elle boit.' : 'Touche G, ou clique sur elle, puis mène-la comme le Marcheur. Laisse-la sur l’herbe, elle broute ; au bord d’une rivière, elle boit.'],
  ['lion', 'Rencontre les lions.', doigt ? 'Garde le doigt sur le sol, puis « Faire venir les lions ici ». Suis une lionne : elle chasse sans toi.' : 'Touche L : tu suis une lionne. Laisse-la, elle chasse sans toi.'],
  ['petits', 'Plus petit encore.', doigt ? 'Garde le doigt sur le sol : fais venir les criquets, les abeilles ou les poissons.' : 'Touche C : un criquet. B : une abeille. O : un poisson. Le regard descend à leur taille.'],
  ['double', 'Va voir.', doigt ? 'Touche deux fois un astre pour y aller.' : 'Double-clic sur un astre pour y aller.'],
  ['long', 'L’œil des lois.', doigt ? 'Garde le doigt sur un astre ou sur le sol : tu vois pourquoi il est ainsi, et tu peux changer ses lois.' : 'Clic droit sur un astre ou sur le sol : tu vois pourquoi il est ainsi, et tu peux changer ses lois.'],
  ['regard', 'Deux regards.', doigt ? 'Glisse deux doigts vers le bas : le monde devient traits, vers le haut il se rhabille.' : 'Touche A : le monde devient traits, puis se rhabille.'],
  ['temps', 'Le temps t’obéit.', doigt ? 'Tourne deux doigts, comme une horloge, pour l’accélérer, jusqu’à user les montagnes.' : 'Maj + molette pour l’accélérer, jusqu’à voir pousser les arbres, puis s’user les montagnes. P pour l’arrêter.'],
];
const appris = new Set<string>();
let prochainConseil = 2;

const oeil = new Oeil($('lois'), $('effets'), u, {
  avantChangement: () => { jumeau ??= u.jumeau(); },
  apresChangement: () => { dits.clear(); },
  venir: (qui) => {
    const l = oeil.lieu ?? vue.lieu;
    oeil.fermer();
    retrouver(qui, l);
  },
  lire: (sujet) => (!u.pluies ? null : sujet in ESPECES ? (petit?.espece.sorte === sujet ? lirePetit(petit, u, peuples[petit.espece.sorte]) : null) : sujet === 'lion' && fauve() ? lireLion(fauve()!, u, clan) : sujet === 'gazelle' && !fauve() ? lireAnimal(gazelle, u, troupeau) : null),
  montrer: (l, t) => dessin.chemin.montrer(l, t, l ? Math.max(u.altitude(l), u.niveauEau(l)) : 0),
  rajeunir: () => {
    remettreSol(null, 0);
    // Au rythme des millénaires, il vieillirait aussitôt.
    if (vue.allure * facteur > AN_PAR_S) facteur = 1;
    dits.clear();
    dire('Le relief d’aujourd’hui.', 'Les montagnes ont repris leur terre, et les rivières leur lit.');
  },
  revenir: () => {
    if (jumeau) {
      const { age, relief } = jumeau;
      const change = u.age !== age;
      u.reprendre(jumeau);
      if (change || ageSol !== age) remettreSol(relief?.usure ?? null, age);
    }
    jumeau = null;
    dits.clear();
    dire('Le monde réel.', 'Les lois et les astres sont revenus comme si de rien n’était.');
  },
});

// --- Ce qu'on touche ---
const auSol = () => vue.foyer === 'terre' && vue.D < 1.5e5;
/** Le doigt est-il sur le Marcheur ou sur la gazelle, ou sur le cercle qui dit où ils sont ? Le plus proche l'emporte. */
let sousDoigt: Animal = gazelle;
/** Passer d'une bête à l'autre, sans déplacer le regard. */
function suivre(a: Animal): void {
  if (a === gazelle) return;
  if (a instanceof Lion !== !!fauve()) laissee[fauve() ? 'lion' : 'gazelle'] = gazelle;
  [gazelle, accompagne] = [a, false];
}
let petitSous: Petit | null = null;
const corpsSous = (x: number, y: number): 'marcheur' | 'gazelle' | 'petit' | null => {
  const loin = (m: { x: number; y: number; r: number } | null) => { const d = m ? Math.hypot(m.x - x, m.y - y) : Infinity; return m && d < Math.max(26, m.r) ? d : Infinity; };
  let [m, g] = [loin(dessin.marcheurVu), loin(dessin.gazelleVue)];
  sousDoigt = gazelle;
  // De loin, le cercle du troupeau suffit ; de près, chaque bête se touche.
  if (vue.D < 400) for (const v of dessin.gazellesVues) if (loin(v) < g) [g, sousDoigt] = [loin(v), v.bete];
  // Un petit corps ne se touche que s'il se voit vraiment.
  let p = Infinity;
  petitSous = null;
  for (const v of dessin.petitsVus) if (v.r > 3 && loin(v) < p) [p, petitSous] = [loin(v), v.bete];
  if (p < Infinity && p <= Math.min(m, g)) return 'petit';
  return m === Infinity && g === Infinity ? null : g < m ? 'gazelle' : 'marcheur';
};
/** Il quitte son corps, qui s'endort où il est ; le regard redevient celui qui explore. */
function sortir(): void {
  if (!corps || !dedans()) return;
  const { lacet } = corps.regard;
  corps.endormir();
  vue.tenu = false;
  vue.sortir(lacet);
  appris.add('marcher');
  sous.classList.remove('la');
}
/** Le regard est arrivé près de lui : il se réveille. Si l'on est parti explorer en route, on le laisse dormir. */
function entrer(): void {
  if (!veutEntrer || !corps || vue.enRoute || vue.enVoyage) return;
  if (vue.foyer !== 'terre' || vue.D > 12 || arc(vue.lieu, marcheur.lieu) * rayon() > 6) { if (vue.D < D_GLOBE) veutEntrer = false; return; }
  veutEntrer = false;
  corps.entrer(vue.regardLibre);
  vue.tenu = true;
  sous.classList.remove('la');
  prochainConseil = temps + 1.5;
}
function devenir(qui: 'marcheur' | 'gazelle' | 'petit'): void {
  if (qui === incarne) return;
  incarne = qui;
  accompagne = veutEntrer = false;
  if (qui !== 'marcheur') sortir();
  if (qui === 'gazelle') appris.add(fauve() ? 'lion' : 'gazelle');
}
/** Descendre à la taille d'un petit corps ; `ici` : les siens viennent là. */
function rejoindrePetit(s: Sorte, ici: Lieu | null): void {
  if (u.terreAbsorbee || !u.pluies) return;
  if (ici && (vue.foyer !== 'terre' || vue.D >= D_GLOBE)) return dire('Où les poser ?', 'Va d’abord sur la Terre, là où tu veux les voir.');
  const p = peuples[s];
  if (ici || !p.centre || !p.nombre) {
    // Les premiers arrivent près du troupeau ; les poissons, dans l'eau la plus proche.
    const pre = ici ?? avance(troupeau.proche(gazelle.marche.lieu)?.marche.lieu ?? gazelle.marche.lieu, 6, -4, rayon());
    const l = s === 'poisson' ? eauPoisson(u, pre) : pre;
    if (!l) return dire('Pas d’eau.', 'Aucune rivière ni aucun lac assez profond à moins de deux cent cinquante kilomètres.');
    if (s !== 'poisson' && (!tient(u, l) || !u.vert(l))) return dire('La mer.', 'Ils ont besoin d’une terre où poser leurs pattes. Va au-dessus d’un pré.');
    if (p.centre && p.nombre) p.deplacer(l); else p.fonder(l);
    if (petit?.espece.sorte === s) petit = null;
  }
  const deja = petit?.espece.sorte === s && !petit.mort ? petit : null;
  const c = deja?.marche.lieu ?? p.corps.find((a) => !a.mort)?.marche.lieu ?? p.centre!;
  if (!deja) {
    p.peupler(u, c, 6, s === 'criquet' ? 2 : 4, null);
    petit = p.corps.find((a) => !a.mort) ?? null;
  }
  if (!petit) return dire('Personne.', s === 'abeille' ? 'La colonie est trop petite pour en laisser sortir.' : 'Aucun adulte en ce moment. Laisse passer quelques semaines.');
  choisi = null;
  devenir('petit');
  appris.add('petits');
  accompagne = true;
  petitsLus = -1;
  cadrerPetit();
  const km = Math.hypot(...entre(vue.lieu, petit.marche.lieu, rayon())) / 1000;
  if (s === 'poisson' && km > 1) dire('Vers l’eau.', `La première eau assez profonde pour lui est à ${nombre(Math.round(km))} km d’ici.`);
  aDescendre = vue.petit?.pret ? -1 : temps;
  if (vue.petit) vue.petit.attend = aDescendre >= 0;
  vue.voler(petit.marche.lieu, DE_PRES[s], u);
}
/** D'où on les regarde (m). */
const DE_PRES: Record<Sorte, number> = { criquet: 0.3, abeille: 0.14, poisson: 1.3 };
let petitsLus = -1;
/** Le regard peut descendre jusqu'à lui tant qu'il est là, devant. */
/** Depuis quand le regard attend le sol fin pour descendre près d'un petit corps (s) ; −1 : il n'attend pas. */
let aDescendre = -1;
function cadrerPetit(): void {
  const m = petit?.marche;
  const la = m && incarne === 'petit' && vue.foyer === 'terre' && (accompagne || Math.hypot(...entre(vue.lieu, m.lieu, rayon())) < 3 * vue.D + 1);
  vue.petit = la ? { y: (Number.isNaN(m.y) ? u.altitude(m.lieu) : m.y) + 0.5 * m.corps.taille, min: 3.2 * petit!.espece.long, eau: petit!.espece.sorte === 'poisson', pret: dessin.terrain.fin(m.lieu), attend: aDescendre >= 0 } : null;
  // Le sol fin vient d'arriver : le regard, qui attendait plus haut, finit de descendre.
  if (aDescendre < 0 || vue.enRoute) return;
  if (vue.petit?.pret || !vue.petit || vue.D > 40 || temps - aDescendre > 15) {
    aDescendre = -1;
    if (vue.petit?.pret && accompagne && vue.D < 40) vue.voler(m!.lieu, DE_PRES[petit!.espece.sorte], u);
  }
}
/** Celle qu'on suivait avant de passer à l'autre espèce. */
let laissee: { gazelle: Animal | null; lion: Animal | null } = { gazelle: null, lion: null };
function changer(vers: 'gazelle' | 'lion', ici: Lieu | null): boolean {
  if ((vers === 'lion') === !!fauve()) return true;
  laissee[fauve() ? 'lion' : 'gazelle'] = gazelle;
  if (vers === 'gazelle') {
    const x = laissee.gazelle;
    gazelle = x && !x.mort && voisinage.chez(x) ? x : voisinage.proche(gazelle.marche.lieu) ?? x ?? troupeau.betes[0] ?? gazelle;
    if (fauve()) { troupeau.fonder(gazelle.marche.lieu, 12, null); gazelle = troupeau.betes[0]; }
  } else {
    // Personne ne les a encore vus : ils arrivent, à deux cents mètres du troupeau, sous le vent.
    if (!clan.vivants.length) {
      const l = ici ?? placeLions();
      if (!l) return false;
      clan.fonder(l);
    }
    const x = laissee.lion;
    gazelle = x && !x.mort && clan.betes.includes(x as Lion) ? x : clan.vivants[0];
  }
  accompagne = false;
  presLues = -1;
  return true;
}
/** Sous le vent du troupeau, là où l'on tient debout. */
function placeLions(): Lieu | null {
  const g = troupeau.proche(gazelle.marche.lieu)?.marche.lieu ?? gazelle.marche.lieu;
  const [e, n] = airIci(u, g).vent;
  const cap = Math.atan2(n, e);
  for (let k = 0; k < 24; k++) {
    const c = cap + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.27;
    const l = avance(g, 130 * Math.cos(c), 130 * Math.sin(c), u.systeme.de('terre').rayon);
    if (tient(u, l)) return l;
  }
  return null;
}
function retrouver(qui: 'marcheur' | 'gazelle' | 'lion' | 'bete' | Sorte, ici: { latitude: number; longitude: number } | null = null): void {
  // Un humain ne quitte pas son corps : il faut d'abord dormir, ou mourir.
  if (humain()) return dire('Tu es humain.', 'Couche-toi et dors : tu redeviendras le Marcheur.');
  if (qui === 'criquet' || qui === 'abeille' || qui === 'poisson') return rejoindrePetit(qui, ici);
  if (u.terreAbsorbee) return;
  if (qui === 'gazelle' || qui === 'lion') {
    if (ici && (vue.foyer !== 'terre' || vue.D >= D_GLOBE)) return dire('Où les poser ?', 'Va d’abord sur la Terre, là où tu veux les voir.');
    if (ici && !tient(u, ici)) return dire('La mer.', 'Personne ne tient debout ici. Sauf si elle gèle.');
    if (!changer(qui, ici)) return dire('Pas de terre ferme.', 'Les lions n’ont nulle part où se tenir près du troupeau.');
    // Un clan éteint ne revient que si on l'appelle.
    if (qui === 'lion' && gazelle.mort && !clan.vivants.length) { const l = ici ?? placeLions(); if (l) { clan.fonder(l); gazelle = clan.betes[0]; } }
  }
  choisitLieu = false;
  if (qui !== 'marcheur') qui = 'gazelle';
  if (qui === 'marcheur') appris.add(qui);
  if (ici) {
    if (vue.foyer !== 'terre' || vue.D >= D_GLOBE) return dire('Où le poser ?', 'Va d’abord sur la Terre, là où tu veux le voir.');
    if (qui !== 'marcheur' && !tient(u, ici)) return dire('La mer.', 'Personne ne tient debout ici. Sauf si elle gèle.');
    if (qui === 'gazelle' && fauve()) {
      if (gazelle.mort) gazelle = clan.vivants[0] ?? gazelle;
      fauve()!.lacher();
      gazelle.marche.poser(ici);
      clan.rejoindre(ici, fauve());
      presLues = -1;
    }
    else if (qui === 'gazelle') {
      // Le même troupeau se déplace ; s'il est éteint, ou si elle est morte, d'autres arrivent.
      if (gazelle.mort || !troupeau.vivantes.length) troupeau.fonder(ici, 12, gazelle);
      else { gazelle.marche.poser(ici); troupeau.rejoindre(ici, gazelle); }
      [presLues, u.paturage.domaine] = [-1, null];
    }
    else marcheur.poser(ici);
  }
  choisi = null;
  devenir(qui);
  accompagne = true;
  const { lieu } = mene();
  const D = qui === 'marcheur' ? 7 : fauve() ? 8 : 5;
  if (qui === 'marcheur') {
    if (dedans() && !ici) return;
    veutEntrer = true;
    if (ici) sortir();
  }
  vue.voler(lieu, ici ? Math.min(vue.D, D) : D, u);
  if (qui === 'gazelle' && gazelle.mort && !ici) gazelle = remplacante();
  if (qui === 'gazelle' && gazelle.mort) return fauve() ? dire('Le clan s’est éteint.', '') : dire('Elle est morte.', doigt ? 'Garde le doigt sur un pré pour en faire venir une autre.' : 'Maj + G, au-dessus d’un pré : une autre vient.');
  if (!ici && qui !== 'marcheur' && !tient(u, lieu)) dire(`${qui === 'gazelle' ? Il() : 'Il'} flotte.`, 'L’eau est montée là. Va vers la terre ferme.');
}
/** Un pouvoir du Marcheur : le regard s'élève au-dessus du globe, et l'endroit que l'on touche devient le sien. */
let choisitLieu = false;
const fr0 = (x: number) => Math.abs(((x + 540) % 360) - 180).toFixed(0);
function partir(): void {
  if (humain() || u.terreAbsorbee) return;
  sortir();
  [choisitLieu, veutEntrer, accompagne] = [true, false, false];
  vue.voler(vue.lieu, u.systeme.de('terre').rayon * 2.6, u);
  dire('Où aller ?', doigt ? 'Touche la Terre : tu y seras. Écarte deux doigts pour choisir de plus près. Touche le cercle des gazelles pour arriver à côté d’elles.' : 'Clique sur la Terre : tu y seras. La molette rapproche. Clique sur le cercle des gazelles pour arriver à côté d’elles.', 12);
}
function arriver(x: number, y: number): boolean {
  const bete = corpsSous(x, y) === 'gazelle';
  let l = bete ? sousDoigt.marche.lieu : lieuSous(x, y);
  if (!l) return false;
  if (bete) {
    // Sous le vent, assez loin pour n'être ni vu ni senti.
    const g = l, [e, n] = airIci(u, g).vent, c0 = Math.atan2(n, e);
    l = [0, 0.4, -0.4, 0.9, -0.9, 1.6, -1.6, 2.4, -2.4, 3.1].map((k) => avance(g, 55 * Math.cos(c0 + k), 55 * Math.sin(c0 + k), rayon())).find((q) => tient(u, q)) ?? g;
  }
  choisitLieu = false;
  if (vue.D > D_GLOBE * 0.99) vue.D = D_GLOBE * 0.99;
  retrouver('marcheur', l);
  const [la, lo] = [l.latitude / DEG, l.longitude / DEG];
  dire(`${fr0(la)}° ${la >= 0 ? 'nord' : 'sud'}, ${fr0(lo)}° ${lo >= 0 ? 'est' : 'ouest'}.`, bete ? 'Le troupeau est à une cinquantaine de mètres, contre le vent : il ne te sent pas.' : 'Tu y seras dans un instant.');
  return true;
}
function astreSous(x: number, y: number): string | null {
  if (auSol()) return null;
  let r: string | null = null;
  let meilleur = Infinity;
  for (const p of dessin.projetes) {
    if (!p.devant) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d > Math.max(p.rayon, 26)) continue;
    // À égalité, la Terre et les grands astres passent avant leurs voisins.
    const score = d - (p.id === vue.foyer ? 12 : 0) + (p.id === 'lune' && p.rayon < 4 ? 14 : 0);
    if (score < meilleur) [meilleur, r] = [score, p.id];
  }
  return r;
}

/** Un point de l'écran, de −1 à 1. */
const versEcran = (x: number, y: number): [number, number] => [(x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2];
/** Le lieu de la Terre sous le doigt, si on la voit d'assez près. */
const lieuSous = (x: number, y: number) => vue.lieuVu(u, ...versEcran(x, y), innerWidth / innerHeight);

/** Le lieu qu'on interroge : celui du doigt, sinon celui qu'on regarde. */
const lieuTouche = (x: number, y: number) => (vue.foyer !== 'terre' || !vue.explore || u.terreAbsorbee ? null : lieuSous(x, y) ?? vue.lieu);
const angle = (rad: number, plus: string, moins: string) => `${Math.abs(rad / DEG).toFixed(0)}° ${rad >= 0 ? plus : moins}`;
/** « Tchad » → « Lac Tchad » ; « mer Morte » se dit telle quelle. */
const nomDuLac = (n: string) => (/^(mer|Grand) /i.test(n) ? n[0].toUpperCase() + n.slice(1) : `Lac ${n}`);
function direLieu(l: { latitude: number; longitude: number }): void {
  const eau = u.niveauEau(l);
  const sous = u.altitude(l) < eau;
  const h = Math.round(u.altitude(l) - (sous ? eau : u.mer));
  const lac = u.eaux?.lacA(l.latitude, l.longitude) ?? -1;
  const nom = eau <= u.mer && lac < 0 ? 'Mer' : lac >= 0 && u.eaux!.lacs[lac].trop >= u.mer && u.flots?.lacs[lac] === eau ? nomDuLac(u.eaux!.lacs[lac].nom) : 'Rivière';
  const quoi = sous ? `${nom}, ${(-h).toLocaleString('fr-FR')} m de profondeur` : `Terre ferme, ${h.toLocaleString('fr-FR')} m d’altitude`;
  const q = sous ? 0 : u.debitPres(l, 30000);
  dire(`${angle(l.latitude, 'nord', 'sud')}, ${angle(l.longitude, 'est', 'ouest')}.`, `${quoi}, ${(u.temperatureIci(l) - 273.15).toFixed(0)} °C en moyenne${u.pluies ? `, ${u.texte('pluieIci', l)} de pluie` : ''}${!sous && u.pluies ? `, ${u.texte('plantesIci', l)}` : ''}${q >= 20 ? `. Une rivière proche : ${texteDebit(q)}` : ''}.`);
}

function sauter(): void {
  if ((mene().auSol || incarne === 'petit') && !pause) veutSauter = true;
}

/** Ce qu'on demande au Marcheur : le doigt ou les touches parlent dans l'image, lui comprend est et nord. */
function ordre(): Ordre {
  let [x, y, courir] = [0, 0, false];
  const t = touches.direction();
  const m = meneVu();
  if (incarne === 'marcheur') {
    veutSauter = false;
    if (t && !dedans() && vue.foyer === 'terre' && temps > finSous) dire('Le Marcheur dort.', 'Touche M pour revenir dans son corps.');
    return IMMOBILE;
  }
  if (t) {
    if (!aPortee()) {
      if (vue.foyer === 'terre' && temps > finSous && incarne === 'petit') dire(`${maj1(NOMS_P[petit!.espece.sorte][0])} est loin.`, `Touche ${NOMS_P[petit!.espece.sorte][2]}, puis mène-${petit!.espece.sorte === 'abeille' ? 'la' : 'le'}.`);
      else if (vue.foyer === 'terre' && temps > finSous) dire(incarne === 'gazelle' ? `${maj1(nomBete())} est loin.` : 'Le Marcheur est loin.', incarne === 'gazelle' ? `Touche ${fauve() ? 'L' : 'G'} pour ${Il() === 'Il' ? 'le retrouver, puis mène-le' : 'la retrouver, puis mène-la'}.` : 'Touche M pour le retrouver, puis mène-le.');
      return IMMOBILE;
    }
    const l = Math.hypot(t.x, t.y);
    [x, y, courir] = [t.x / l, t.y / l, t.courir];
  } else if (main && m) {
    // Le sol est vu de biais : un petit écart vers le haut de l'image est un grand pas vers le fond.
    const biais = Math.max(0.35, vue.camera[1] / Math.hypot(...vue.camera));
    const [dx, dy] = [main.x - m.x, (m.y - main.y) / biais];
    const l = Math.hypot(dx, dy);
    if (l > 24) [x, y, courir] = [(dx / l) * Math.min(1, l / 80), (dy / l) * Math.min(1, l / 80), l > 170];
  }
  const sauter = veutSauter;
  veutSauter = false;
  if (x || y) appris.add('marcher');
  const [c, s] = [Math.cos(vue.azimut), Math.sin(vue.azimut)];
  return { est: x * c - y * s, nord: x * s + y * c, courir, sauter };
}

/** Il vit au temps du corps, pas à celui des astres. */
/** Le relief vient de s'affiner sous un corps, ou on vient de l'y poser : il se repose dessus, il n'en tombe pas. Même temps arrêté. */
function reposer(m: Marche, vu: number): number {
  const v = dessin.terrain.relief.version;
  if (m.auSol && (v !== vu || Number.isNaN(m.y))) {
    m.y = NaN;
    m.avancer(0, IMMOBILE, milieuDe(u, facettes, m.lieu, () => []));
  }
  return v;
}
function marcher(dt: number): void {
  if (u.terreAbsorbee || !dessin.terrain.pret) return;
  const demande = ordre();
  vivreGazelle(dt, incarne === 'gazelle' ? demande : IMMOBILE);
  vivrePetits(dt, incarne === 'petit' ? demande : IMMOBILE);
  if (!corps) return;
  // Plus de Terre, plus de corps à mener : le regard reste libre.
  if (u.terreAbsorbee) { veutEntrer = false; sortir(); return; }
  entrer();
  corps.ecouterOu(!oeil.sujet);
  // Le temps du monde peut s'arrêter : le sien continue. C'est lui qui change les règles.
  const pres = vue.foyer === 'terre' && vue.D < 400 && arc(vue.lieu, marcheur.lieu) * rayon() < 500;
  // Ni le temps, ni le regard des lois n'appartiennent à un humain.
  if (humain()) { [pause, facteur] = [false, 1]; if (vue.regard > 0.5) vue.regarder(0); }
  corps.vivreIci(dt, dessin.terrain.relief.version, dessin.terrain.fin(marcheur.lieu), pres, pause ? 0 : dt * allureDuTemps());
  vue.corps = corps.oeilDuCorps;
  if (dedans()) {
    vue.lieu = { ...marcheur.lieu };
    vue.D = Math.min(990, Math.max(7, corps.altitudeOeil * 1.5));
    if (corps.prise.vitesse > 2) appris.add('marcher');
  }
  une('marche:vol', marcheur.etat === 'air' && corps.prise.milieu === 'vol', 'Il vole.', 'Rien ne le porte que lui : ce pouvoir est une force, égale à son poids.');
  une('marche:eau', corps.prise.milieu === 'eau', 'Il plonge.', 'L’eau le pousse vers le haut autant que pèse celle dont il prend la place.');
}

/** La gazelle : son corps, puis ce qui le fait vivre. */
/** Celles qui vivent en entier : près du regard. */
let pres: Animal[] = [];
let presLues = -1;
/** Où était celle qu'on suit, à l'image d'avant. */
let suivie = { bete: gazelle, lieu: gazelle.marche.lieu };
const versions = new WeakMap<Animal, number>();
/** Corps entiers au plus, et jusqu'où (m). */
const CORPS = 22;
const PORTEE = 160;
const LIONS = 400;
/** Le Marcheur, tel qu'il se trouve autour d'elle. */
function pourElle(bete: Animal): Autre | null {
  const [a, b, R] = [bete.marche.lieu, marcheur.lieu, u.systeme.de('terre').rayon];
  const dl = b.longitude - a.longitude;
  const [e, n] = [(dl - 2 * Math.PI * Math.round(dl / (2 * Math.PI))) * Math.cos(a.latitude) * R, (b.latitude - a.latitude) * R];
  return Math.hypot(e, n) < 3000 ? { e, n, v: [marcheur.v[0], marcheur.v[1]], taille: corps && dedans() ? corps.prise.haut : 1.7, tapi: !!corps && dedans() && /accroupi|ventre/.test(corps.prise.posture) } : null;
}
/** Les feux qu'une bête peut voir ou sentir d'où elle est. */
function feuxPour(bete: Animal): Autre[] {
  if (!corps?.feux.actif) return [];
  const [e, n] = entre(marcheur.lieu, bete.marche.lieu, rayon());
  return Math.hypot(e, n) < 200 ? corps.feux.pour(corps.prise.x + e, corps.prise.z - n) : [];
}
function choisirPres(ici: boolean): void {
  if (!ici) return void (pres = [gazelle]);
  const l = voisinage.betes.map((a) => ({ a, d: a === gazelle ? 0 : troupeau.loin(a, vue.lieu) })).filter((x) => x.d < PORTEE);
  pres = l.sort((x, y) => x.d - y.d).slice(0, CORPS).map((x) => x.a);
  // Une chasse se joue de loin : les lions gardent leur corps plus longtemps, et ce qu'ils tiennent avec eux.
  const f = clan.betes.map((a) => ({ a, d: a === gazelle ? 0 : troupeau.loin(a, vue.lieu) })).filter((x) => x.d < LIONS).sort((x, y) => x.d - y.d).slice(0, 8);
  for (const { a } of f) for (const x of [a, a.tient, a.proie && a.proie.loin < 60 ? a.proie.bete : null]) if (x && !(x instanceof Homme) && !pres.includes(x)) pres.push(x);
}
function vivreGazelle(dt: number, o: Ordre): void {
  if (!u.pluies) return;
  const ici = vue.foyer === 'terre' && vue.D < 2000;
  if (ici) troupeau.eveille = true;
  // Si elle vit dans un pré voisin, son troupeau devient celui qu'on suit.
  if (!fauve()) voisinage.suivre(u, gazelle);
  if (temps - presLues > 0.5 || presLues < 0 || pres[0] !== gazelle && !pres.includes(gazelle)) [presLues] = [temps, choisirPres(ici)];
  // Posée ailleurs d'un coup, elle ne laisse pas les siens derrière elle.
  if (suivie.bete === gazelle && !fauve() && troupeau.loin(gazelle, suivie.lieu) > 100) { troupeau.rejoindre(gazelle.marche.lieu, gazelle); presLues = -1; }
  suivie = { bete: gazelle, lieu: gazelle.marche.lieu };
  for (const a of pres) if (ici || a === gazelle) versions.set(a, reposer(a.marche, versions.get(a) ?? -1));
  if (pause) return;
  // De loin, ou quand le temps file, elles vivent par journées : leur corps ne suit alors que le début.
  const monde = dt * allureDuTemps();
  const entier = ici && !u.defile;
  const incarnation = corps, vecu = entier ? Math.min(monde, HORLOGE_MAX * dt) : 0;
  const [air, sens] = [clan.betes.length && entier ? airIci(u, gazelle.marche.lieu) : null, loisSens(u)];
  if (air) clan.accorder(u);
  // Un humain est un corps parmi les autres : le lion qui a faim le voit aussi.
  const moi = incarnation?.vie ? incarnation.homme : null, chair = moi && !moi.mort ? [...pres, moi] : pres;
  if (entier) for (const a of pres) {
    const homme = pourElle(a), feux = feuxPour(a);
    const table = a instanceof Lion ? { ...clan.lire(u, a, temps, feux[0] ?? homme, chair, air!, sens), visee: null } : (voisinage.chez(a) ?? troupeau).lire(u, a, temps, air || feux.length ? [...(homme ? [homme] : []), ...feux, ...clan.pour(a, pres, u.registre.valeur('lionVite'))] : homme, pres).table;
    const avant = a.marche.lieu;
    const petit = a.vie.age * 365.25 < SEVRAGE;
    // Tant qu'il tète, un petit ne broute pas : sa mère le nourrit.
    a.avancer(dt, vecu, a === gazelle ? o : IMMOBILE, milieuDe(u, facettes, avant, (l) => dessin.verdure.troncs(l, u.ansPlantes)), petit ? { ...table, touffe: null, herbe: 0 } : table, loisVie(u));
    if (petit && !a.mort) [a.energie, a.assoiffee] = [Math.max(a.energie, 0.5 * a.espece.reserve), 0];
    // Ce qu'elle mange manque à la touffe.
    if (table.visee && a.bouchee > 0) {
      u.paturage.brouter(u, table.visee, a.bouchee);
      table.touffe!.kilos -= a.bouchee;
    }
    if (accompagne && incarne === 'gazelle' && a === gazelle) vue.porter(avant, a.marche.lieu);
  }
  else if (!fauve()) troupeau.lire(u, gazelle, temps, null, []);
  if (air) clan.corps(u, dt, chair);
  clan.suivi = fauve();
  voisinage.avancer(u, new Set(entier ? pres : []), vecu, fauve() ? null : gazelle);
  direTroupeau(ici);
  direClan(ici);
  if ((!ici && !gazelle.mort) || fauve() || incarne === 'petit') return;
  const m = gazelle.marche;
  une('gazelle:broute', gazelle.occupation === 'broute', 'Elle broute.', 'La lumière gardée par l’herbe devient son énergie.');
  une('gazelle:touffe', !!troupeau.suivis.get(gazelle)?.table.visee && u.paturage.nombre - u.paturage.brulees.size > 3, 'L’herbe raccourcit.', 'Ce qu’elle mange manque aux autres. La lumière et la pluie la referont.');
  const p = gazelle.percu;
  une('gazelle:garde', gazelle.besoin === 'garde' && !!p, !p ? '' : p.elan ? 'Elle a vu un lion.' : p.par.includes('vue') ? 'Elle t’a vu.' : p.par.includes('ouie') ? 'Elle t’a entendu.' : 'Le vent lui a porté ton odeur.', p?.elan ? 'Elle se fige et le surveille : tant qu’il reste loin, elle court plus vite que lui.' : 'Elle se fige et te surveille. Arrête-toi : sa peur retombe.');
  une('troupeau:alerte', gazelle.besoin === 'peur' && !p, 'La peur se voit.', 'Une autre a fui, elle part aussi, sans savoir pourquoi.');
  une('gazelle:fuit', gazelle.besoin === 'peur' && !!p && !p.elan, 'Elle fuit.', 'Tu arrivais trop vite : elle garde toujours quelques secondes d’avance.');
  une('gazelle:soif', gazelle.besoin === 'soif' && gazelle.occupation !== 'boit' && !!gazelle.eau, 'Elle a soif.', gazelle.eau ? { vue: 'Elle voit l’eau et y va.', odorat: 'Le vent lui apporte l’odeur de l’eau.', souvenir: 'Elle retourne là où elle a bu.', pente: 'Elle ne sent pas d’eau : elle descend, l’eau descend aussi.' }[gazelle.eau.par] : '');
  une('gazelle:boit', gazelle.occupation === 'boit', 'Elle boit.', 'Elle rend à son sang l’eau que son souffle et sa peau ont perdue.');
  une('gazelle:souffle', gazelle.haleine < 0.25, 'Elle s’essouffle.', 'Ses muscles brûlent plus d’oxygène que son cœur n’en porte : il faut ralentir.');
  une('gazelle:eau', m.devantEau, 'Trop profond.', 'Elle s’arrête au bord.');
  une('gazelle:mort', !!gazelle.mort && incarne === 'gazelle', 'La gazelle est morte.', gazelle.mort === 'age' ? 'Son corps était usé. Les siens continuent.' : gazelle.mort === 'etouffee' || gazelle.mort === 'lion' ? 'Un lion serrait sa gorge : l’oxygène n’arrivait plus. Sa chair devient l’énergie du clan.' : gazelle.mort === 'choc' ? 'Un choc a brisé son crâne.' : gazelle.mort === 'sang' ? 'Elle avait perdu trop de sang.' : gazelle.mort === 'faim' ? 'Elle n’avait plus rien à brûler : son cœur s’est arrêté.' : 'Elle avait perdu trop d’eau : son cœur s’est arrêté.');
}

/** Les petits corps : quelques-uns en entier près du regard, tous les autres par journées. */
const PRES: Record<Sorte, [combien: number, portee: number, loin: number]> = { criquet: [10, 3, 180], abeille: [9, 9, 1500], poisson: [14, 5, 60] };
const versionsP = new WeakMap<Petit, { v: number; h: number }>();
/** Le sol s'affine ou s'use sous eux : ceux qui volent gardent leur hauteur au-dessus de lui. */
function recaler(a: Petit): void {
  const [vu, m] = [versionsP.get(a), a.marche];
  const v = reposer(m, vu?.v ?? -1);
  if (vu?.v === v && m.auSol) return;
  const h = facettes.sol(m.lieu, rayon()).h;
  if (vu && vu.v !== v && !m.auSol && a.espece.sorte !== 'poisson') m.y += h - vu.h;
  versionsP.set(a, { v, h });
}
function vivrePetits(dt: number, o: Ordre): void {
  if (!u.pluies) return;
  const ici = vue.foyer === 'terre' && vue.D < 60;
  const relire = temps - petitsLus > 0.4 || petitsLus < 0;
  if (relire) petitsLus = temps;
  const monde = dt * allureDuTemps();
  const milieu = (l: Lieu) => milieuDe(u, facettes, l, (x) => dessin.verdure.troncs(x, u.ansPlantes));
  // Ce qui est assez grand pour leur faire peur.
  const gros = ici ? [{ lieu: marcheur.lieu, v: marcheur.v, taille: 1.7 }, ...pres.filter((a) => !a.mort).map((a) => ({ lieu: a.marche.lieu, v: a.marche.v, taille: 1 * a.echelle }))] : [];
  for (const p of Object.values(peuples)) {
    if (!p.centre) continue;
    const suivi = petit?.espece.sorte === p.sorte ? petit : null;
    const [combien, portee, loin] = PRES[p.sorte];
    const d = Math.hypot(...entre(vue.lieu, p.centre, rayon()));
    if (relire) {
      p.peupler(u, vue.lieu, ici && d < loin && !u.defile ? combien : 0, portee, suivi);
      if (p instanceof Ruches) { if (ici && d < loin) { p.fleurir(u, vue.lieu, 0.4); for (const f of p.fleurs) f.sol = facettes.sol(f.lieu, rayon()).h; } else p.fleurs = []; }
    }
    for (const a of p.corps) recaler(a);
    if (pause) continue;
    const avant = suivi?.marche.lieu;
    // Tant que le sol fin n'est pas là, son lit ou son pré n'a pas encore sa vraie forme : il attend.
    if (ici && !u.defile && !(suivi && aDescendre >= 0)) p.bouger(u, dt, Math.min(monde, HORLOGE_MAX * dt), milieu, gros, incarne === 'petit' ? suivi : null, o, temps);
    if (avant && accompagne && incarne === 'petit') vue.porter(avant, suivi!.marche.lieu);
    p.avancer(u);
    direPeuple(p);
  }
  // Celui qu'on suivait est mort, et on ne le menait pas : un des siens prend sa place.
  if (petit?.mort && petit.mortDepuis > 6 && (incarne !== 'petit' || !ici)) petit = peuples[petit.espece.sorte].corps.find((a) => !a.mort) ?? petit;
  cadrerPetit();
}
function direPeuple(p: Criquets | Ruches | Banc): void {
  const e = p.evenements.splice(0);
  if (vue.foyer !== 'terre' || vue.D > 6e6) return;
  const a = incarne === 'petit' && petit?.espece.sorte === p.sorte ? petit : null;
  if (p instanceof Criquets) {
    une('criquet:mange', a?.occupation === 'mange', 'Il mange.', 'Seul, il ne prend presque rien. À cent mille, ils mangent autant que le troupeau.');
    une('criquet:saute', !!a && a.besoin === 'peur', 'Il saute.', 'Ses pattes se détendent d’un coup, puis ses ailes prennent le relais.');
    une('criquet:nuee', e.includes('nuee'), 'La nuée part.', 'Trop serrés, ils ont changé : ils s’envolent tous vers une autre herbe.');
    une('criquet:fin', !p.nombre, 'Plus aucun criquet.', 'Pas un œuf n’attend sous la terre.');
  } else if (p instanceof Ruches) {
    une('abeille:vol', !!a?.vole, 'Elle vole.', 'Ses ailes poussent l’air vers le bas ; l’air la pousse vers le haut, exactement de son poids.');
    une('abeille:boit', a?.occupation === 'mange', 'Une fleur.', 'Elle prend le nectar, et emporte le pollen vers la fleur suivante : une graine pourra naître.');
    une('abeille:nid', a?.besoin === 'nid' && p.fleurs.length > 0, 'Elle rentre.', 'Son jabot est plein : au nid, elle le donnera, et dira aux autres où aller.');
    une('abeille:essaim', e.includes('essaim'), 'Un essaim part.', 'Le nid est trop étroit : la moitié s’en va chercher un autre arbre creux.');
    une('abeille:fin', !p.nombre, 'Plus aucune abeille.', 'Les arbres qui avaient besoin d’elles ne feront plus de graines. Laisse passer un siècle.');
    une('abeille:bosquet', p.bosquet < 0.8, 'Les arbres se font rares.', 'Les vieux meurent, aucun jeune ne les remplace. L’herbe prend leur lumière.');
  } else {
    une('poisson:banc', !!a && a.besoin === 'banc', 'Il rejoint son banc.', 'Chacun reste près des autres, sans les toucher, et va du même côté. Personne ne commande.');
    une('poisson:sec', a?.besoin === 'eau', 'Il étouffe.', 'Ses branchies collent dans l’air. Remets-le à l’eau.');
    une('poisson:fin', !p.nombre, 'Plus aucun poisson.', 'Les algues vont tout recouvrir.');
  }
  une(`${p.sorte}:mort`, !!a?.mort, `${maj1(NOMS_P[p.sorte][0])} est ${p.sorte === 'abeille' ? 'morte' : 'mort'}.`, a?.mort === 'air' ? 'L’oxygène a manqué.' : 'Plus rien à brûler.');
}

/** Une des siennes, quand elle meurt. */
const remplacante = (): Animal => (fauve() ? [...clan.vivants].sort((a, b) => troupeau.loin(a, gazelle.marche.lieu) - troupeau.loin(b, gazelle.marche.lieu))[0] : voisinage.proche(gazelle.marche.lieu)) ?? gazelle;

/** Le clan qu'on suivait s'est éteint : ses terres attendent. */
let clanVide = false;
/** Ce qui arrive aux lions, dit une fois. */
function direClan(ici: boolean): void {
  const e = clan.evenements.splice(0);
  if (vue.foyer === 'terre' && clanVide && clan.vivants.length) une('clan:retour', true, 'Des lions s’installent.', 'Ils viennent d’un clan voisin : ici, la place était libre.');
  clanVide = !clan.vivants.length && clan.naissances > 0;
  if (!clan.betes.length || vue.foyer !== 'terre' || vue.D > 6e6) return;
  const a = fauve();
  if (ici && a) {
    const p = a.proie;
    une('lion:affut', a.tapi && !!p, `${Il()} est à l’affût.`, 'Dans l’herbe, sous le vent : rien à voir, rien à sentir.');
    une('lion:fige', a.tapi && !!p?.mefiante, `${Il()} se fige.`, a.proie?.bete instanceof Homme ? 'L’humain regarde vers elle. Rien ne bouge : rien à voir.' : 'La proie a levé la tête. Rien ne bouge : rien à voir.');
    une('lion:charge', a.besoin === 'chasse' && Math.hypot(...a.marche.v) > 6, 'La charge.', a.proie?.bete instanceof Homme ? 'Un humain court bien moins vite qu’elle.' : 'Elle part plus fort que la gazelle, mais la gazelle court plus vite : tout se joue en trois secondes.');
    une('lion:rate', a.besoin === 'souffle' && !a.tient, 'Manqué.', 'Le lion a un petit cœur pour sa taille : il ne tient pas deux cents mètres.');
    une('lion:mange', a.occupation === 'mange', `${Il()} mange.`, 'La lumière, puis l’herbe, puis la gazelle : la même énergie change de corps.');
    une('lion:dort', a.couche && temps > 20, `${Il()} se couche.`, 'Un lion se repose vingt heures par jour : courir coûte cher.');
    une('lion:mort', !!a.mort, a.vie.sexe === 'm' ? 'Le lion est mort.' : 'La lionne est morte.', a.mort === 'faim' ? 'Sans proie, son corps s’est brûlé lui-même.' : a.mort === 'sang' || a.mort === 'choc' ? 'Sa blessure était trop profonde.' : 'Son corps était usé.');
  }
  if (ici) {
    une('lion:prise', e.some((x) => x.quoi === 'prise'), 'Prise à la gorge.', 'L’air ne passe plus : son sang vide ses réserves d’oxygène. Elle se débat.');
    une('lion:corne', e.some((x) => x.quoi === 'corne'), 'Un coup de corne.', 'La proie n’est pas sans défense : la plaie saigne, puis se ferme.');
  }
  une('clan:petits', e.some((x) => x.quoi === 'naissance'), 'Des lionceaux sont nés.', 'Leur mère devra prendre plus de proies qu’avant.');
  une('clan:fin', !clan.vivants.length, 'Le clan s’est éteint.', 'Trop peu de prises, trop de bouches. Le troupeau, lui, ne craint plus que l’herbe rase.');
}

/** Ce qui arrive au troupeau, dit une fois ; et si celle qu'on suivait meurt sans qu'on la mène, une des siennes prend sa place. */
function direTroupeau(ici: boolean): void {
  const b = troupeau.evenements.splice(0);
  const passe = voisinage.evenements.splice(0);
  const x = troupeau.bilan();
  if (gazelle.mort && (incarne !== 'gazelle' || !ici)) gazelle = remplacante();
  if (vue.foyer !== 'terre' || vue.D > 6e6) return;
  une('troupeau:petit', b.some((e) => e.quoi === 'naissance'), 'Un petit est né.', 'Il ressemble à ses parents, pas tout à fait.');
  une('troupeau:faim', troupeau.morts.faim > 2 && (u.paturage.domaine?.reste ?? 1) < 0.5, 'Elles sont trop nombreuses pour leur pré.', 'L’herbe ne suit plus : les plus maigres meurent, et l’herbe revient.');
  une('voisins:depart', passe.some((e) => e.quoi === 'depart' && e.bete.vie.sexe === 'm'), 'Un jeune mâle s’en va.', 'Il quitte les siens pour un troupeau voisin.');
  une('voisins:arrivee', passe.some((e) => e.quoi === 'arrivee'), 'Une autre arrive.', 'Elle vient d’un pré voisin. Ses petits mêleront deux lignées.');
  const legere = (1 - x.genes.masse) * 100;
  une('troupeau:heritage', x.generation >= 6 && Math.abs(legere) > 4, `${x.generation} générations.`, `Elles sont devenues ${Math.abs(legere).toFixed(0)} % plus ${legere > 0 ? 'légères' : 'lourdes'}. Personne ne l’a décidé : celles-là ont eu plus de petits.`);
  une('troupeau:fin', !x.vivantes, 'Le troupeau s’est éteint.', doigt ? 'Garde le doigt sur un pré pour en faire venir un autre.' : 'Maj + G, au-dessus d’un pré : un autre vient.');
}

const touches = brancherGestes(toile, {
  libre: () => !dedans() || !!oeil.sujet,
  toucher(x, y) {
    if (oeil.sujet) return this.fermer();
    if (dedans()) return;
    if (choisitLieu && vue.foyer === 'terre') { if (!vue.enRoute) arriver(x, y); return; }
    const corps = corpsSous(x, y);
    if (corps === 'marcheur' && vue.D < 400) return retrouver('marcheur');
    if (corps === 'petit') {
      const autre = petitSous !== petit;
      if (autre) [petit, accompagne] = [petitSous, false];
      if (incarne !== 'petit' || autre) {
        devenir('petit');
        return dire(`Tu es ${NOMS_P[petit!.espece.sorte][1]}.`, (doigt ? 'Pose le doigt dessus et glisse. ' : 'Z Q S D, ou prends son corps à la souris. ') + 'Laisse faire, et son instinct reprend.');
      }
      if (petit!.mort) return dire(petit!.espece.sorte === 'abeille' ? 'Elle est morte.' : 'Il est mort.', '');
      return sauter();
    }
    if (corps) {
      if (vue.D < 400) {
        const autre = corps === 'gazelle' && sousDoigt !== gazelle;
        if (autre) suivre(sousDoigt);
        if (corps !== incarne || autre) {
          devenir(corps);
          return dire(`Tu es ${nomBete()}.`, gazelle.mort ? `Mais ${Il().toLowerCase()} est mort${Il() === 'Il' ? '' : 'e'}.` : fauve() ? (doigt ? 'Pose le doigt dessus et glisse. ' : 'Z Q S D, ou prends son corps à la souris. ') + 'Approche sans être vu, sous le vent ; ou laisse faire son instinct.' : 'Mène-la : elle marche, court, saute. Laisse-la, elle broute.');
        }
        if (corps === 'gazelle' && gazelle.mort) return dire(Il() === 'Il' ? 'Il est mort.' : 'Elle est morte.', 'Son cœur ne bat plus.');
        if (!tient(u, mene().lieu)) return dire(`${corps === 'gazelle' ? Il() : 'Il'} flotte.`, 'Sans sol sous les pieds, on ne saute pas.');
        return sauter();
      }
      if (corps === 'gazelle') return dire(`${maj1(nomBete())}.`, doigt ? 'Touche deux fois pour la rejoindre.' : 'Double-clic pour la rejoindre.');
      return dire('Le Marcheur.', doigt ? 'Il dort ici. Touche deux fois pour revenir en lui.' : 'Il dort ici. Double-clic pour revenir en lui.');
    }
    // Toucher dit ce qu'il y a là, sans jamais déplacer le regard.
    if (auSol()) {
      const l = lieuSous(x, y);
      return l ? direLieu(l) : undefined;
    }
    const id = astreSous(x, y);
    choisi = id === choisi ? null : id;
    if (id === 'terre' && vue.foyer === 'terre') {
      const l = lieuSous(x, y);
      if (l && vue.explore) {
        choisi = null;
        return direLieu(l);
      }
    }
    if (choisi) presenter(choisi);
  },
  double(x, y) {
    if (dedans() || choisitLieu || veutEntrer) return;
    appris.add('double');
    const corps = corpsSous(x, y);
    if (corps === 'petit') { petit = petitSous; return rejoindrePetit(petit!.espece.sorte, null); }
    if (corps === 'gazelle') suivre(sousDoigt);
    if (corps && vue.D > 30) return retrouver(corps === 'gazelle' ? 'bete' : corps);
    const id = astreSous(x, y);
    const R = (i: string) => u.systeme.de(i).rayon;
    if (vue.foyer === 'terre' && (id === 'terre' || auSol())) {
      const l = lieuSous(x, y);
      if (vue.D > 60 && l) return vue.voler(l, 7, u);
      return vue.voler(vue.lieu, R('terre') * 3.4, u);
    }
    choisi = null;
    if (id) return vue.aller(id, id === 'soleil' && vue.foyer === 'soleil' && vue.D < 1e11 ? 8e11 : R(id) * 4.5, u);
    vue.aller('soleil', vue.D < 3e12 ? 8e11 : 1.2e13, u);
  },
  appuiLong(x, y) {
    if (dedans()) return;
    appris.add('long');
    if (corpsSous(x, y) === 'petit') { if (petitSous !== petit) [petit, accompagne] = [petitSous, false]; return ouvrirPetit(); }
    if (vue.D < 400 && corpsSous(x, y) === 'gazelle') {
      suivre(sousDoigt);
      return ouvrirGazelle();
    }
    const id = astreSous(x, y);
    choisi = auSol() ? null : id ?? vue.foyer;
    oeil.ouvrir(auSol() ? 'sol' : choisi!, auSol() || choisi === 'terre' ? lieuTouche(x, y) : null);
    sous.classList.remove('la');
  },
  glisser(dx, dy, x, y) {
    if (dedans()) return;
    if (vue.trainer(u, ...versEcran(x - dx, y - dy), ...versEcran(x, y), innerWidth / innerHeight)) {
      appris.add('glisser');
      accompagne = false;
    }
    else vue.tourner(dx, dy);
  },
  saisir: (x, y) => vue.saisir(u, ...versEcran(x, y), innerWidth / innerHeight),
  lancer(vx, vy, tourne) {
    if (!calme) vue.lancer((vx / innerWidth) * 2, (-vy / innerHeight) * 2, innerWidth / innerHeight, tourne ? false : undefined);
  },
  marcheur: (ici) => retrouver('marcheur', ici ? vue.lieu : null),
  gazelle: (ici) => retrouver('gazelle', ici ? vue.lieu : null),
  lion: (ici) => retrouver('lion', ici ? vue.lieu : null),
  petit: (qui, ici) => retrouver(qui, ici ? vue.lieu : null),
  prendre(x, y) {
    const corps = corpsSous(x, y);
    if (!corps || corps === 'marcheur' || oeil.sujet || vue.foyer !== 'terre' || vue.D >= 400 || (corps === 'gazelle' && sousDoigt.mort)) return false;
    if (corps === 'petit') { if (petitSous!.mort) return false; if (petitSous !== petit) [petit, accompagne] = [petitSous, false]; }
    if (corps === 'gazelle' && sousDoigt !== gazelle) suivre(sousDoigt);
    devenir(corps);
    return true;
  },
  mener: (ou) => { main = ou; },
  sauter,
  espace() {
    if (pause || incarne === 'marcheur' || !aPortee()) this.pause();
    else sauter();
  },
  orbite: (dx, dy) => { if (!dedans()) vue.tourner(dx, dy); },
  echelle(k, x, y) {
    if (dedans()) return;
    veutEntrer = false;
    appris.add('echelle');
    // On plonge vers ce qu'on montre : un autre astre, ou un endroit précis de la Terre.
    const id = k < 1 && !auSol() && !(vue.explore && lieuSous(x, y)) ? astreSous(x, y) : null;
    if (id) vue.viser(id, u);
    vue.zoomerVers(k, u, ...versEcran(x, y), innerWidth / innerHeight);
  },
  temps(k) {
    appris.add('temps');
    pause = false;
    // Au sol, on peut aller jusqu'à un an par seconde : le temps de voir une graine devenir arbre.
    // Au-delà, le même geste compte double : il y a loin jusqu'au million.
    const haut = vue.allure * facteur >= AN_PAR_S;
    facteur = Math.min(allureMax() / vue.allure, Math.max(1 / 60, facteur * (haut ? k * k : k)));
  },
  regard(d) {
    appris.add('regard');
    vue.regarder(vue.regard + d);
  },
  basculer() {
    appris.add('regard');
    vue.regarder(vue.regard > 0.5 ? 0 : 1);
  },
  pause: () => { pause = !pause; },
  oeil() {
    appris.add('long');
    if (oeil.sujet) this.fermer();
    else if (incarne === 'gazelle' && accompagne && aPortee()) ouvrirGazelle();
    else if (incarne === 'petit' && accompagne && aPortee()) ouvrirPetit();
    else oeil.ouvrir(auSol() ? 'sol' : choisi ?? vue.foyer, vue.foyer === 'terre' && vue.explore && (choisi ?? 'terre') === 'terre' && !u.terreAbsorbee ? vue.lieu : null);
  },
  fermer() {
    oeil.fermer();
    choisi = null;
  },
});

function ouvrirPetit(): void {
  choisi = null;
  oeil.ouvrir(petit!.espece.sorte);
  sous.classList.remove('la');
}
function ouvrirGazelle(): void {
  choisi = null;
  oeil.ouvrir(fauve() ? 'lion' : 'gazelle');
  sous.classList.remove('la');
}

function presenter(id: string): void {
  if (id === 'soleil') return dire('Soleil.', 'Il tient 99,8 % de la masse du système : tout tourne autour de lui.');
  const autour = ASTRES.find((a) => a.id === id)!.autour ?? 'soleil';
  const o = u.systeme.orbite(id, autour);
  dire(`${nomDe(id)}.`, o.liee ? `Un tour en ${o.periode < 1000 * JOUR ? `${Math.round(o.periode / JOUR)} jours` : `${(o.periode / JOUR / 365.25).toFixed(1).replace('.', ',')} ans`}. La force F la courbe sans cesse vers ${autour === 'soleil' ? 'le Soleil' : 'la Terre'}, la vitesse v l’empêche d’y tomber.` : 'Plus rien ne la retient : elle s’en va.');
}

// --- Ce qui arrive : dit une fois, quand ça arrive ---
const dits = new Set<string>();
function une(cle: string, si: boolean, titre: string, texte: string): void {
  if (humain() || !si || dits.has(cle)) return;
  dits.add(cle);
  dire(titre, texte, 7);
}
function surveiller(): void {
  surveillerSol();
  for (const c of u.systeme.corps) une(`fin:${c.id}`, !!c.absorbe, `${nomDe(c.id)} n’existe plus.`, `Sa matière a rejoint ${nomDe(c.absorbe ?? '')}.`);
  if (!jumeau || u.terreAbsorbee) return;
  une('libre', !u.systeme.orbite('terre').liee, 'La Terre s’échappe.', 'Le Soleil ne l’attire plus assez pour la retenir.');
  une('lune', !u.systeme.de('lune').absorbe && !u.systeme.orbite('lune', 'terre').liee, 'La Lune s’en va.', 'La Terre ne la retient plus.');
  une('gel', u.climat.glace >= 0.99, 'Tout a gelé.', 'La glace renvoie la lumière, donc il fait encore plus froid.');
  une('fonte', u.climat.glace === 0, 'Plus aucune glace.', 'Même les pôles ont fondu.');
  if (u.pluies && jumeau.pluies && u.pluies !== jumeau.pluies) {
    const [a, b] = [u.deserts, jumeau.deserts];
    une('sec', a > b + 0.12, 'Les déserts avancent.', 'L’air laisse moins d’eau sur les terres : les rivières baissent.');
    const [f, g] = [u.boisees, jumeau.boisees];
    une('foret-', f < g - 0.08, 'Les forêts reculent.', 'Les arbres ne gagnent plus de quoi payer leur bois : l’herbe ou le sol nu prend leur place.');
    une('foret+', f > g + 0.08, 'Les forêts avancent.', 'Les arbres gagnent assez pour tenir là où il n’y avait que de l’herbe.');
    une('mouille', a < b - 0.08, 'Les déserts reculent.', 'Il pleut là où il ne pleuvait pas : des rivières reviennent.');
  }
  if (u.pluies && jumeau.pluies !== u.pluies) une('cyclones', u.cyclones.length > jumeau.cyclones.length + 4, 'Les cyclones se multiplient.', 'La mer est assez chaude presque partout sous les tropiques, et plus loin.');
  une('ebullition', u.climat.moyenne > 373.15, 'Les océans bouent.', 'Il n’y a plus d’eau liquide : plus de vie possible.');
}

// --- Les noms des astres et des forces ---
const noms = new Map<string, HTMLElement>();
function ecrireNoms(): void {
  const vus = new Set<string>();
  const mettre = (cle: string, texte: string, x: number, y: number, alpha: number, gauche = false) => {
    let e = noms.get(cle);
    if (!e) {
      e = document.createElement('span');
      $('noms').append(e);
      noms.set(cle, e);
    }
    vus.add(cle);
    if (e.textContent !== texte) e.textContent = texte;
    e.style.opacity = String(alpha);
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${gauche ? ' translateX(-100%)' : ''}`;
  };
  const places: { x: number; y: number; l: number }[] = [];
  const libre = (x: number, y: number, l: number) => !places.some((q) => x < q.x + q.l && q.x < x + l && Math.abs(q.y - y) < 17);
  const v = new THREE.Vector3();
  // Les forces d'abord ; deux étiquettes qui se couvriraient se rangent l'une sous l'autre.
  for (const e of dessin.etiquettes) {
    v.copy(e.point).project(dessin.camera);
    if (v.z > 1) continue;
    const x = ((v.x + 1) / 2) * innerWidth + (e.gauche ? -8 : 8);
    let y = ((1 - v.y) / 2) * innerHeight - 9;
    const l = e.texte.length * 7;
    const x0 = e.gauche ? x - l : x;
    while (!libre(x0, y, l)) y += 6;
    places.push({ x: x0, y, l });
    mettre(e.cle, e.texte, x, y, e.alpha, e.gauche);
  }
  const rang = (id: string) => (id === choisi ? 0 : id === 'soleil' ? 1 : id === 'terre' ? 2 : id === 'lune' ? 99 : 3 + ASTRES.findIndex((a) => a.id === id));
  const m = dessin.marcheurVu;
  if (m && !dedans() && vue.D >= 400 && libre(m.x + 12, m.y - 9, 62)) {
    places.push({ x: m.x + 12, y: m.y - 9, l: 62 });
    mettre('le-marcheur', 'Marcheur', m.x + 12, m.y - 9, 0.85);
  }
  const z = dessin.gazelleVue;
  if (z && vue.D >= 400 && libre(z.x + 12, z.y - 9, 58)) {
    places.push({ x: z.x + 12, y: z.y - 9, l: 58 });
    mettre('la-gazelle', !fauve() ? 'Gazelle' : fauve()!.vie.sexe === 'm' ? 'Lion' : 'Lionne', z.x + 12, z.y - 9, 0.85);
  }
  if (!auSol()) for (const p of [...dessin.projetes].sort((a, b) => rang(a.id) - rang(b.id))) {
    if (!p.devant || p.rayon > 90 || (p.id === 'lune' && vue.D > 1.5e10) || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) continue;
    // Deux noms ne se couvrent jamais : le moins important s'efface, il revient en s'approchant.
    const [x, y, l] = [p.x + Math.max(8, p.rayon + 6), p.y - 9, nomDe(p.id).length * 7.5];
    if (!libre(x, y, l)) continue;
    places.push({ x, y, l });
    mettre(p.id, nomDe(p.id), x, y, 0.85);
  }
  for (const [cle, e] of noms) if (!vus.has(cle)) {
    e.remove();
    noms.delete(cle);
  }
}

const allureTexte = (a: number) => {
  if (pause) return 'temps arrêté';
  if (a < 45) return a < 1.5 ? 'temps réel' : `1 s = ${Math.round(a)} s`;
  if (a < 5400) return `1 s = ${Math.round(a / 60)} min`;
  if (a < 1.5 * JOUR) return `1 s = ${Math.round(a / 3600)} h`;
  if (a < 330 * JOUR) return `1 s = ${Math.round(a / JOUR)} jours`;
  return `1 s = ${texteAns(+(a / JOUR / 365.25).toPrecision(2))}`;
};
let dernierTexte = -1;
function ecrireTemps(allure: number): void {
  if (temps - dernierTexte < 0.15) return;
  dernierTexte = temps;
  const pres = vue.foyer === 'terre' && vue.D < 3e7 && !u.terreAbsorbee;
  const h = u.heureSolaire(vue.lieu);
  const heure = `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  $('temps').textContent = `${texteTemps(u.systeme.maintenant, u.age)}${pres ? `, ${heure}` : ''} · ${allureTexte(allure)}`;
  $('ou').textContent = `${nomDe(vue.foyer)}, vu${vue.foyer === 'soleil' ? '' : 'e'} de ${texteDistance(vue.D)}${vue.foyer === 'terre' && vue.D < 5e8 && vue.exageration > 1.05 ? ` · relief × ${nombre(+vue.exageration.toPrecision(2))}` : ''}`;
}

function avancer(dt: number): void {
  temps += dt;
  if (!pause) {
    // Plus vite qu'un an par seconde, le temps saute d'année en année, à la même date : astres et saisons ne clignotent pas.
    u.defile = allureDuTemps() > 1.01 * AN_PAR_S && surTerre();
    if (u.defile) u.vieillir(Math.max(0, Math.min((dt * allureDuTemps()) / (365.25 * JOUR), ageSol + RETARD - u.age)), dt);
    const t = u.defile ? 0 : passer(dt * allureDuTemps());
    // Le temps qu'il fait suit l'horloge jusqu'à huit heures par seconde : plus vite, les tempêtes ne feraient que clignoter.
    const ciel = dt * Math.min(allureDuTemps(), 28800);
    u.avancer(t, ciel);
    jumeau?.avancer(t, ciel);
  }
  else u.defile = false;
  marcher(dt);
  u.paturage.avancer(u);
  vue.placer(dt, u);
  suivreClimat();
  suivreErosion();
  surveiller();
}

function dessiner(dt: number): void {
  dessin.dessiner(dt, u, vue, { jumeau, choisi, marcheur, corps, gazelle, troupeau: pres, choix: oeil.sujet, temps, allure: pause ? 0 : allureDuTemps(), petits: Object.values(peuples).flatMap((p) => p.corps), petit, fleurs: peuples.abeille.fleurs, nid: peuples.abeille.colonies.length && peuples.abeille.centre && surTerre() && vue.D < 60 ? { ...peuples.abeille.centre, sol: facettes.sol(peuples.abeille.centre, rayon()).h } : null });
  document.body.classList.toggle('jour', dessin.jour);
  ecrireNoms();
  ecrireTemps(allureDuTemps());
  oeil.suivre(temps, vue.lieu, jumeau);
  // Quand on suit une bête et qu'on ne la voit plus, un mot discret permet d'y revenir.
  const m = meneVu();
  const mot = incarne === 'petit' ? `Retrouver ${NOMS_P[petit!.espece.sorte][0]}` : `Retrouver ${nomBete()}`;
  if ($('retour').textContent !== mot) $('retour').textContent = mot;
  const vu = m && m.x > 0 && m.x < innerWidth && m.y > 0 && m.y < innerHeight;
  $('retour').hidden = incarne === 'marcheur' || vue.foyer !== 'terre' || !vue.explore || u.terreAbsorbee || !!vu;
  // On ne voit de boutons que dans un corps ; dehors, un seul : revenir.
  document.body.classList.toggle('mene', dedans());
  document.body.classList.toggle('perdu', u.terreAbsorbee);
  if (temps > finSous) sous.classList.remove('la');
  if (temps > prochainConseil && temps > finSous && !oeil.sujet && !humain()) {
    const c = APPRENDRE.find(([cle]) => !appris.has(cle) && (cle !== 'glisser' || vue.explore) && (cle !== 'marcher' || dedans()) && (!dedans() || cle === 'marcher') && (cle !== 'gazelle' || (vue.D < 60 && !!dessin.gazelleVue && !fauve())) && (cle !== 'lion' || (vue.D < 400 && appris.has('gazelle'))) && (cle !== 'petits' || (vue.D < 400 && appris.has('lion'))) && (cle !== 'marcheur' || (vue.explore && arc(vue.lieu, marcheur.lieu) > 1e-5)));
    if (c) dire(c[1], c[2], 6);
    prochainConseil = temps + 13;
  }
}

$('retour').onclick = () => retrouver(incarne === 'petit' ? petit!.espece.sorte : 'bete');
// --- Le corps du Marcheur : il arrive pendant qu'on regarde l'espace ---
poserCommandes($('commandes'), {
  pouvoirs: `<button id="b-main" type="button" hidden></button><button id="b-ailleurs" type="button" class="rond" data-picto="globe" title="Aller ailleurs sur la Terre"></button><button id="b-table" type="button" class="rond" data-picto="equerre" title="Dessiner une construction"></button><button id="b-maison" type="button" class="rond" data-picto="maison" title="Dessiner un bâtiment"></button><button id="b-arme" type="button" class="rond" data-picto="armurerie" title="Dessiner une arme"></button><button id="b-fusil" type="button" class="rond" data-picto="fusil" title="Faire naître une arme à feu"></button><button id="b-bombe" type="button" class="rond" data-picto="charge" title="Faire naître une charge d’orage"></button><button id="b-pioche" type="button" class="rond" data-picto="pioche" title="Faire naître une pioche"></button><button id="b-forge" type="button" class="rond" data-picto="forge" title="Faire naître les ateliers"></button><button id="b-visages" type="button" class="rond" data-picto="homme" title="Prendre forme humaine"></button><button id="b-lois" type="button" class="rond" data-picto="oeil" title="L'œil des lois"></button><button id="b-axiome" type="button" class="rond" data-picto="axiome" title="Voir en traits"></button><button id="b-rang" type="button" class="rond" data-picto="apparence" title="Changer d'apparence"></button>`,
  touches: '<b class="souris">T</b><span class="souris">pouvoirs, œil des lois</span><b class="souris">J</b><span class="souris">aller ailleurs sur la Terre</span><b class="souris">K</b><span class="souris">dessiner une construction (en humain : à l’établi)</span><b class="souris">U</b><span class="souris">dessiner un bâtiment</span><b class="souris">H</b><span class="souris">dessiner une arme</span><b class="souris">G, L, O</b><span class="souris">suivre une gazelle, un lion, un poisson</span>',
});
charger().then((h) => {
  corps = new Incarnation(h, toile, marcheur, {
    brut: (l) => facettes.brut(l, rayon()), coupe: (l) => coupe(u.endroitSol(l)), filons: (l) => u.filons(l), nappe: (l) => { const h = facettes.brut(l, rayon()).h, e = u.niveauEau(l); return Math.min(nappe(u.endroitSol(l)), e < h ? h - e : 0); },
    colle: () => u.registre.valeur('colle'),
    milieu: (l) => milieuDe(u, facettes, l, (x) => dessin.verdure.troncs(x, u.ansPlantes)),
    arbres: (l, loin) => dessin.verdure.arbres(l, u.ansPlantes, loin),
    faucher: (l, prendre) => {
      const t = u.pluies ? u.paturage.autour(u, l, 0.95).sort((a, b) => b.kilos - a.kilos)[0] : undefined;
      if (!t || t.kilos < 0.03) return false;
      if (prendre) u.paturage.brouter(u, t, 0.05);
      return true;
    },
    betes: (l) => pres.flatMap((a) => {
      const [e, n] = entre(l, a.marche.lieu, rayon());
      const { taille: T } = a.espece.corps;
      return Math.hypot(e, n) < 150 && !Number.isNaN(a.marche.y) ? [{ a, e, n, y: a.marche.y, r: 0.53 * T, haut: (a.mort ? 0.4 : 1.44) * T }] : [];
    }),
    dire: (titre, texte) => dire(titre, texte),
    ciel: (l) => ({ T: u.temperatureIci(l), pluie: u.pluies ? u.pleut(l) : 0, salee: u.niveauEau(l) <= u.mer, lois: loisVie(u), o2: u.registre.valeur('oxygene') / 100, P: pressionA(Math.max(0, u.altitude(l) - u.mer), u.g) }),
    prairie: (l) => {
      const v = u.pluies ? u.vert(l) : null;
      if (!v || u.niveauEau(l) > u.altitude(l)) return null;
      const kg = u.paturage.autour(u, l, 1.1, v).reduce((s, t) => s + t.kilos, 0) / (Math.PI * 1.1 * 1.1), d = 3, a = (e: number, n: number) => u.altitude(avance(l, e, n, rayon())), eau = eauHerbe(u, l, v);
      const x = dessin.verdure.arbres(l, u.ansPlantes, 0.8)[0];
      return { kg, eau, pente: [(a(d, 0) - a(-d, 0)) / (2 * d), (a(0, -d) - a(0, d)) / (2 * d)], ...(x && !x.noir ? { arbre: { cle: x.cle, h: x.h, large: x.large, conifere: x.conifere, eau: 0.06 + 0.9 * eau } } : {}) };
    },
    bruler: (l, arbre) => { u.paturage.bruler(u, l, 1.1); if (arbre) u.atteints.noter(arbre, 'brule', u.ansPlantes); },
    abattre: (cle) => u.atteints.noter(cle, 'coupe', u.ansPlantes),
    modele: (cle, h) => dessin.verdure.modele(cle, h),
    ailleurs: partir,
    quitter: () => { if (dedans()) sortir(); else retrouver('marcheur'); },
    lois: () => { oeil.ouvrir('sol', { ...marcheur.lieu }); appris.add('long'); sous.classList.remove('la'); },
    axiome: () => { vue.regarder(vue.regard > 0.5 ? 0 : 1); appris.add('regard'); },
  });
  facettes.creuse = corps.chantiers.creuse;
  document.body.classList.add('corps');
}).catch(() => dire('Le Marcheur n’a pas pu venir.', 'Vérifie la connexion, puis recharge la page.'));
addEventListener('resize', () => dessin.redimensionner());
let avant = performance.now();
dessin.rendu.setAnimationLoop((t: number) => {
  const dt = Math.min(0.1, Math.max(0, (t - avant) / 1000));
  if (document.visibilityState === 'visible') dessin.suivre(t - avant);
  avant = t;
  avancer(dt);
  dessiner(dt);
});

declare global {
  interface Window { __univers: unknown }
}
window.__univers = { get corps() { return corps; }, u, vue, dessin, oeil, marcheur, troupeau, clan, voisinage, peuples, get gazelle() { return gazelle; }, get petit() { return petit; }, etat: () => ({ incarne, accompagne, choisi, facteur, pause, jumeau: !!jumeau }), jumeau: () => jumeau, avancer, erosion: () => ({ ageSol, enVol, enRoute: !!enRoute, prepare: dessin.terrain.prepare }) };
