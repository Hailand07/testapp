import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { brancherPanneau } from './interface/panneauStyle';
import { DEG, angleLimite, anglePyramide, peutGravir } from './physique/pente';
import { CameraLibre } from './rendu/camera';
import { Grille } from './rendu/grille';
import { chargerStyle, sauverStyle, type Style } from './rendu/style';
import { appliquerStyle, geometriePyramide, majResolution, objetVectoriel } from './rendu/vectoriel';

/**
 * Étape 1 — Le Vide.
 * Espace noir infini, grille qui s'efface au loin, caméra libre,
 * et un panneau pour régler le style des traits en direct.
 */

const toile = document.getElementById('toile') as HTMLCanvasElement;
const etat = document.getElementById('etat') as HTMLElement;

const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true });
rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
rendu.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const vue = new CameraLibre(toile);
const grille = new Grille();
scene.add(grille.objet);

// --- Formes témoins (l'atelier pour en créer arrive à l'étape 2) ---
const COTE = 4;
const HAUTEUR = 1.75;
const MU = 0.6; // semelle sur béton

const formes: [THREE.Group, number, number, number][] = [
  [objetVectoriel(geometriePyramide(COTE, HAUTEUR), 'pyramide'), 0, 0, 0],
  [objetVectoriel(new THREE.BoxGeometry(1.6, 1.6, 1.6), 'cube'), 3.4, 0.8, -3],
  [objetVectoriel(new THREE.SphereGeometry(1, 20, 12), 'sphere'), -3.6, 1, -2.4],
  [objetVectoriel(new THREE.CylinderGeometry(0.7, 0.7, 2.6, 24, 1), 'cylindre'), -2.2, 1.3, 3.2],
];
for (const [o, x, y, z] of formes) {
  o.position.set(x, y, z);
  scene.add(o);
}

// --- La loi des pentes, en direct ---
const angle = anglePyramide(COTE, HAUTEUR);
const fmt = (r: number) => (r / DEG).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
etat.textContent =
  `Pente de la pyramide : ${fmt(angle)}°  ·  limite pour μ = ${MU.toLocaleString('fr-FR')} : ${fmt(angleLimite(MU))}°  →  ` +
  (peutGravir(angle, MU) ? 'le Marcheur peut monter' : 'le Marcheur glisse');

// --- Lueur ---
const composition = new EffectComposer(rendu);
composition.addPass(new RenderPass(scene, vue.camera));
const lueur = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.35, 0.12);
composition.addPass(lueur);
composition.addPass(new OutputPass());

// --- Style ---
let stockage: Storage | null = null;
try {
  stockage = localStorage;
} catch {
  stockage = null;
}
const appliquer = (s: Style) => {
  appliquerStyle(s);
  grille.intensite = s.grille;
  lueur.strength = s.lueur;
  lueur.enabled = s.lueur > 0;
};
const initial = chargerStyle(stockage);
appliquer(initial);
brancherPanneau(initial, (s) => {
  appliquer(s);
  sauverStyle(s, stockage);
});

// --- Taille de l'écran ---
function redimensionner() {
  const l = toile.clientWidth;
  const h = toile.clientHeight;
  rendu.setSize(l, h, false);
  composition.setSize(l, h);
  const r = rendu.getPixelRatio();
  majResolution(l * r, h * r);
  vue.redimensionner(l, h);
}
new ResizeObserver(redimensionner).observe(toile);
redimensionner();

// --- Boucle ---
let precedent = performance.now();
function image(maintenant: number) {
  const dt = Math.min(0.05, (maintenant - precedent) / 1000);
  precedent = maintenant;
  vue.avancer(dt);
  grille.suivre(vue.camera, vue.distance);
  composition.render();
  requestAnimationFrame(image);
}
requestAnimationFrame(image);

// Accroche pour les tests de bout en bout : redessine dans la même tâche que la lecture des pixels.
(window as unknown as { __axiome: unknown }).__axiome = {
  redessiner: () => composition.render(),
  camera: vue.camera,
};
