import * as THREE from 'three';
import { brancherPanneau } from './interface/panneauAmbiance';
import { ambiance, chargerReglages, normaliserHeure, sauverReglages, type ReglagesAmbiance } from './monde/ambiance';
import { dispositionVille } from './monde/ville';
import { DEG, angleLimite, anglePyramide, peutGravir } from './physique/pente';
import { CameraLibre } from './rendu/camera';
import { Ciel } from './rendu/ciel';
import { couleurDesTraits, geometriePyramide, majResolution, objetVectoriel } from './rendu/vectoriel';

/**
 * Étape 1 — Le Vide (version « Fil de fer Hailand »).
 * Environnement gris foncé, volumes voilés à arêtes fines, sol sans grille,
 * lumière qui suit l'heure : aube, après-midi, soir, nuit.
 */

const toile = document.getElementById('toile') as HTMLCanvasElement;
const etat = document.getElementById('etat') as HTMLElement;

const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const vue = new CameraLibre(toile);
const ciel = new Ciel(scene);

// --- Sol : anthracite uni, comme le fond de carte de la Flotte (#151515 la nuit), sans grille ---
const sol = new THREE.Mesh(
  new THREE.CircleGeometry(1200, 64).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 1, metalness: 0 }),
);
sol.receiveShadow = true;
scene.add(sol);

// --- Formes témoins au centre (l'atelier pour en créer arrive à l'étape 2) ---
const COTE = 4;
const HAUTEUR = 1.75;
const MU = 0.6; // semelle sur béton

const formes: [THREE.Group, number, number, number][] = [
  [objetVectoriel(geometriePyramide(COTE, HAUTEUR), 'pyramide'), 0, 0, 0],
  [objetVectoriel(new THREE.BoxGeometry(1.6, 1.6, 1.6), 'cube'), 3.4, 0.8, -3],
  [objetVectoriel(new THREE.SphereGeometry(1, 16, 10), 'sphère', 1), -3.6, 1, -2.4],
  [objetVectoriel(new THREE.CylinderGeometry(0.7, 0.7, 2.6, 24, 1), 'cylindre'), -2.2, 1.3, 3.2],
];
for (const [o, x, y, z] of formes) {
  o.position.set(x, y, z);
  scene.add(o);
}

// --- Volumes d'ambiance tout autour ---
for (const b of dispositionVille()) {
  const o = objetVectoriel(new THREE.BoxGeometry(b.largeur, b.hauteur, b.profondeur), 'bloc');
  o.position.set(b.x, b.hauteur / 2, b.z);
  o.rotation.y = b.rotation;
  scene.add(o);
}

// --- La loi des pentes, en direct ---
const angle = anglePyramide(COTE, HAUTEUR);
const fmt = (r: number) => (r / DEG).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
etat.textContent =
  `Pente de la pyramide : ${fmt(angle)}°  ·  limite pour μ = ${MU.toLocaleString('fr-FR')} : ${fmt(angleLimite(MU))}°  →  ` +
  (peutGravir(angle, MU) ? 'le Marcheur peut monter' : 'le Marcheur glisse');

// --- Heure et ambiance ---
let stockage: Storage | null = null;
try {
  stockage = localStorage;
} catch {
  stockage = null;
}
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
};
