import * as THREE from 'three';
import { DEG, angleLimite, anglePyramide, peutGravir } from './physique/pente';
import { geometriePyramide, objetVectoriel } from './rendu/vectoriel';

/**
 * Étape 0 — fondations.
 * Une scène témoin qui vérifie toute la chaîne : rendu vectoriel transparent,
 * et une première loi physique testée (la pente) affichée en direct.
 */

const toile = document.getElementById('toile') as HTMLCanvasElement;
const etat = document.getElementById('etat') as HTMLElement;

const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true });
rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
rendu.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

// Pyramide témoin
const COTE = 4;
const HAUTEUR = 1.75;
const MU = 0.6; // semelle sur béton
const pyramide = objetVectoriel(geometriePyramide(COTE, HAUTEUR));
scene.add(pyramide);

// Un cube derrière, pour montrer les arêtes cachées à travers la pyramide
const cube = objetVectoriel(new THREE.BoxGeometry(1.4, 1.4, 1.4));
cube.position.set(1.6, 0.7, -2.2);
scene.add(cube);

// Sol : simple croix d'axes discrète (la vraie grille arrive à l'étape 1)
const sol = new THREE.LineSegments(
  new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-8, 0, 0), new THREE.Vector3(8, 0, 0),
    new THREE.Vector3(0, 0, -8), new THREE.Vector3(0, 0, 8),
  ]),
  new THREE.LineBasicMaterial({ color: 0x3a4652 }),
);
scene.add(sol);

// La loi, en direct
const angle = anglePyramide(COTE, HAUTEUR);
const limite = angleLimite(MU);
const fmt = (r: number) => (r / DEG).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
etat.textContent =
  `Pente de la pyramide : ${fmt(angle)}°  ·  limite pour μ = ${MU.toLocaleString('fr-FR')} : ${fmt(limite)}°  →  ` +
  (peutGravir(angle, MU) ? 'le Marcheur peut monter' : 'le Marcheur glisse');

function redimensionner() {
  const l = toile.clientWidth;
  const h = toile.clientHeight;
  rendu.setSize(l, h, false);
  camera.aspect = l / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(redimensionner).observe(toile);
redimensionner();

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
let t = 0;
let precedent = performance.now();
function image(maintenant: number) {
  const dt = Math.min(0.05, (maintenant - precedent) / 1000);
  precedent = maintenant;
  if (!calme) t += dt * 0.15;
  camera.position.set(Math.sin(t) * 9, 4.2, Math.cos(t) * 9);
  camera.lookAt(0, 0.8, 0);
  rendu.render(scene, camera);
  requestAnimationFrame(image);
}
requestAnimationFrame(image);

// Accroche pour les tests de bout en bout : redessine dans la même tâche que la lecture des pixels.
(window as unknown as { __axiome: unknown }).__axiome = { redessiner: () => rendu.render(scene, camera) };

