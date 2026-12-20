import * as THREE from 'three';
import { Atelier, chargerScene } from './atelier/atelier';
import { brancherAtelierUI } from './interface/atelierUI';
import { brancherPanneau } from './interface/panneauAmbiance';
import { Labo } from './interface/laboUI';
import { brancherMarcheurUI } from './interface/marcheurUI';
import { Vues } from './visualisation/vues';
import { Laboratoire } from './visualisation/laboratoire';
import { brancherLois } from './interface/loisUI';
import { chargerLois, Recueil } from './lois/lois';
import { brancherChantier } from './interface/chantierUI';
import { Chantier } from './batir/chantier';
import { Banc } from './experiences/banc';
import { brancherExperiences } from './interface/experiencesUI';
import { sauverLois } from './lois/lois';
import { brancherTactile, estTactile } from './interface/tactile';
import { Commandes } from './marcheur/commandes';
import { Marcheur, MondeScene } from './marcheur/marcheur';
import { ambiance, chargerReglages, normaliserHeure, sauverReglages, type ReglagesAmbiance } from './monde/ambiance';
import { sceneExemple } from './monde/formes';
import { dispositionVille } from './monde/ville';
import { CameraLibre } from './rendu/camera';
import { Ciel } from './rendu/ciel';
import { Sol } from './rendu/sol';
import { couleurDesTraits, majResolution, objetVectoriel } from './rendu/vectoriel';

/**
 * AXIOME — étape 7, Expériences et défis.
 * Environnement « Fil de fer » de la Flotte, lumière qui suit l'heure, l'Atelier des formes,
 * et un bonhomme bâton qui marche, grimpe ou glisse selon la pente, saute et tombe dans les trous.
 */

const toile = document.getElementById('toile') as HTMLCanvasElement;

const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
// Sur téléphone, une résolution un peu plus basse garde l'image fluide.
rendu.setPixelRatio(Math.min(devicePixelRatio, estTactile() ? 1.5 : 2));
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const vue = new CameraLibre(toile);
const ciel = new Ciel(scene);

// --- Sol : anthracite uni, comme le fond de carte de la Flotte, percé par les trous ---
const sol = new Sol();
scene.add(sol.objet);

// --- Volumes d'ambiance tout autour (décor, non sélectionnables) ---
for (const b of dispositionVille()) {
  const g = new THREE.BoxGeometry(b.largeur, b.hauteur, b.profondeur).translate(0, b.hauteur / 2, 0);
  const o = objetVectoriel(g, { nom: 'bloc' });
  o.position.set(b.x, 0, b.z);
  o.rotation.y = b.rotation;
  scene.add(o);
}

// --- Mémoire du navigateur ---
let stockage: Storage | null = null;
try {
  stockage = localStorage;
} catch {
  stockage = null;
}

// --- Atelier ---
const atelier = new Atelier(scene, vue.camera, toile, vue.controles, sol, stockage, chargerScene(stockage) ?? sceneExemple());
brancherAtelierUI(atelier, () => ({ x: vue.controles.target.x, z: vue.controles.target.z }));

// --- Le Marcheur ---
const monde = new MondeScene(scene, sol.objet);
monde.rafraichir();
const marcheur = new Marcheur(monde, new THREE.Vector3(1.2, 0, 3.6));
scene.add(marcheur.objet);
const vues = new Vues(monde);
scene.add(vues.objet);
const commandes = new Commandes();
brancherTactile(commandes, vue);
const jeu = brancherMarcheurUI(marcheur, (actif) => {
  commandes.actif = actif;
  commandes.vider();
  vue.clavier = !actif;
  // Au doigt, en marchant, la vue a ses propres gestes (indépendants de la manette) : on coupe ceux de la souris.
  vue.controles.enabled = !(actif && document.body.classList.contains('tactile'));
  atelier.actif = !actif;
  if (actif) atelier.selectionner(null);
});

/** En mode Marcheur, la caméra le suit en douceur et garde l'angle choisi à la souris. */
const suivre = (dt: number) => {
  const cible = marcheur.corps.position.clone().add(new THREE.Vector3(0, 0.9, 0));
  const k = 1 - Math.exp(-dt * 6);
  const delta = cible.sub(vue.controles.target).multiplyScalar(k);
  vue.controles.target.add(delta);
  vue.camera.position.add(delta);
  const recul = vue.camera.position.clone().sub(vue.controles.target);
  const d = recul.length();
  if (d > 9) vue.camera.position.copy(vue.controles.target).addScaledVector(recul.normalize(), d + (6 - d) * k);
};

// --- Étape 4 : voir l'invisible (forces, trace, mesures, courbes, maître du temps) ---
const labo = new Labo(marcheur, vues, stockage);

// --- Étape 5 : le Laboratoire des lois (lois posées sur l'univers, une bulle ou une forme ; billes ; univers parallèle) ---
const laboratoire = new Laboratoire(monde, new Recueil(chargerLois(stockage)), marcheur, atelier);
scene.add(laboratoire.objet);
labo.laboratoire = laboratoire;
vues.regles = laboratoire.regles();
const lancerBille = () => {
  const c = marcheur.corps;
  if (jeu.actif) {
    // Il la lance devant lui, à hauteur d'épaule.
    const devant = new THREE.Vector3(Math.sin(c.cap), 0, Math.cos(c.cap));
    laboratoire.lancer(c.position.clone().add(new THREE.Vector3(0, 1.35, 0)).addScaledVector(devant, 0.35), devant.multiplyScalar(5.5).setY(3.2).add(c.vitesse));
  } else {
    // Depuis la caméra, droit devant.
    const dir = new THREE.Vector3();
    vue.camera.getWorldDirection(dir);
    laboratoire.lancer(vue.camera.position.clone().addScaledVector(dir, 0.8), dir.multiplyScalar(9));
  }
};
// --- Étape 6 : Bâtir (ponts, tours, charpentes en treillis : efforts, rupture, effondrement) ---
const chantier = new Chantier(atelier, monde, marcheur.corps, laboratoire.recueil);
scene.add(chantier.objet);
labo.apres.push((d) => {
  chantier.avancer(d);
  chantier.dessiner(vue.camera, labo.options.forces);
});
labo.notesExternes.push(() => chantier.note());
labo.etiquettesExternes.push(() => chantier.etiquettes);
brancherChantier(chantier, atelier, toile, vue.camera, stockage);

const lois = brancherLois(laboratoire, {
  stockage,
  ouPoser: () =>
    jeu.actif ? marcheur.corps.position.clone() : new THREE.Vector3(vue.controles.target.x, 0, vue.controles.target.z),
  formes: () => atelier.formes.map((f) => ({ id: f.id, nom: f.nom, type: f.type })),
  formeChoisie: () => atelier.selectionnee?.id ?? null,
  surChangementFormes: (f) => atelier.surChangement(f),
  lancer: lancerBille,
  scene,
});

// --- Étape 7 : expériences célèbres, défis, partage de scènes ---
const banc = new Banc({
  atelier,
  recueil: laboratoire.recueil,
  laboratoire,
  marcheur: marcheur.corps,
  chantier,
  jeu,
  stockage,
  cadrer: (c) => {
    vue.controles.target.set(...c.cible);
    vue.camera.position.set(...c.camera);
    vue.camera.lookAt(vue.controles.target);
  },
  loisChangees: () => {
    sauverLois(laboratoire.recueil.lois, stockage);
    lois.rafraichir();
  },
});
labo.apres.push((d) => banc.avancer(d));
labo.notesExternes.unshift(() => banc.note());
labo.recitHorsJeu = () => banc.note() !== null;
const experiences = brancherExperiences(banc, { fermerSurEssai: () => document.body.classList.contains('tactile') || innerWidth < 900 });
// Une scène reçue par lien (#s=…) : on l'ouvre, puis on retire le code de l'adresse.
if (location.hash.startsWith('#s=') && experiences.ouvrirLien(location.hash)) {
  history.replaceState(null, '', location.pathname + location.search);
}

// --- Heure et ambiance ---
let reglages: ReglagesAmbiance = chargerReglages(stockage);
const panneau = brancherPanneau(reglages, (r) => {
  reglages = r;
  sauverReglages(r, stockage);
});

const couleurTrait = new THREE.Color();
const appliquerHeure = () => {
  const a = ambiance(reglages.heure);
  ciel.appliquer(a, vue.controles.target);
  couleurDesTraits(couleurTrait.setRGB(a.trait[0], a.trait[1], a.trait[2], THREE.SRGBColorSpace));
};

// --- Taille de l'écran ---
function redimensionner() {
  const l = toile.clientWidth;
  const h = toile.clientHeight;
  rendu.setSize(l, h, false);
  majResolution(l, h);
  atelier.redimensionner(l, h);
  vue.redimensionner(l, h);
}
new ResizeObserver(redimensionner).observe(toile);
redimensionner();

// --- Boucle ---
const HEURES_PAR_SECONDE = 24 / 360; // une journée en 6 minutes
let precedent = performance.now();
let derniereSauvegarde = 0;
function image(maintenant: number) {
  const dt = Math.min(0.05, (maintenant - precedent) / 1000);
  precedent = maintenant;
  if (reglages.passe) {
    reglages = { ...reglages, heure: normaliserHeure(reglages.heure + dt * HEURES_PAR_SECONDE) };
    panneau.afficher(reglages);
    if (maintenant - derniereSauvegarde > 2000) {
      sauverReglages(reglages, stockage);
      derniereSauvegarde = maintenant;
    }
  }
  monde.rafraichir();
  if (commandes.prendreRetour()) {
    marcheur.corps.reapparaitre();
    laboratoire.fantome?.corps.restaurer(marcheur.corps.instantane());
    labo.oublier();
  }
  labo.avancer(dt, commandes.lire(vue.camera, vue.controles.target), vue.camera, jeu.actif);
  if (jeu.actif) suivre(dt);
  vue.avancer(dt);
  atelier.avancer();
  appliquerHeure();
  ciel.avancer(dt, vue.camera);
  rendu.render(scene, vue.camera);
  requestAnimationFrame(image);
}
requestAnimationFrame(image);

// Accroche pour les tests de bout en bout : redessine dans la même tâche que la lecture des pixels.
(window as unknown as { __axiome: unknown }).__axiome = {
  redessiner: () => rendu.render(scene, vue.camera),
  camera: vue.camera,
  scene,
  atelier,
  marcheur,
  commandes,
  labo,
  vues,
  laboratoire,
  lois,
  chantier,
  vue,
  banc,
  exemple: () => atelier.remplacerScene(sceneExemple()),
};
