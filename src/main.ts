import * as THREE from 'three';
import { Atelier, chargerScene } from './atelier/atelier';
import { brancherAtelierUI } from './interface/atelierUI';
import { brancherPanneau } from './interface/panneauAmbiance';
import { ambiance, chargerReglages, normaliserHeure, sauverReglages, type ReglagesAmbiance } from './monde/ambiance';
import { sceneExemple } from './monde/formes';
import { dispositionVille } from './monde/ville';
import { CameraLibre } from './rendu/camera';
import { Ciel } from './rendu/ciel';
import { Sol } from './rendu/sol';
import { couleurDesTraits, majResolution, objetVectoriel } from './rendu/vectoriel';

/**
 * AXIOME — étape 2, l'Atelier.
 * Environnement « Fil de fer » de la Flotte, lumière qui suit l'heure,
 * et les formes de l'utilisateur : créer, choisir, déplacer, tourner, étirer, creuser, équations.
 */

const toile = document.getElementById('toile') as HTMLCanvasElement;

const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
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
};
