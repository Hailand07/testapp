import { CALME } from './tissu';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Prise } from '../marcheur/prise';
import { Essai } from './essai';
import { poserCommandes } from './commandes';
import { BAR, CIEUX, Feuille, matiere, ombre, U } from './feuille';
import { clin, Gestes } from './gestes';
import { ADULTE, APPARENCES, personne, type Etre } from './marcheurs';
import { doux, type P3, type Pliage } from './pliage';
import { charger } from './squelette';

/** La planche du Marcheur, en deux lieux : le rang des cinq apparences, à côté d'un humain ordinaire, et le terrain où l'on prend le corps en main. */
const $ = (id: string) => document.getElementById(id)!;
poserCommandes($('commandes'), {
  pouvoirs: `<button id="b-main" type="button" class="rond"></button><button type="button" class="rond" data-picto="homme" title="Prendre forme humaine" id="b-visages"></button><button type="button" class="rond" data-picto="apparence" title="Changer d'apparence" id="b-rang"></button><button type="button" class="rond" data-picto="fusil" title="Une arme à feu" id="b-fusil"></button><button type="button" class="rond" data-picto="charge" title="Une charge d’orage" id="b-bombe"></button>`,
  aide: `<div class="lumieres"><button type="button" class="rond" data-picto="soleil" title="Jour" data-lum="jour"></button><button type="button" class="rond" data-picto="lune" title="Nuit" data-lum="nuit"></button><button type="button" class="rond" data-picto="axiome" title="Axiome" data-lum="axiome"></button></div>`,
});
const humanite = await charger().catch((e: unknown) => { $('e-phrase').textContent = "Les corps n'ont pas pu être chargés. Vérifie la connexion, puis recharge la page."; throw e; });
const h = (i: number): number => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

const rendu = new THREE.WebGLRenderer({ canvas: $('toile') as HTMLCanvasElement, antialias: true, stencil: true });
rendu.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
const rang = new THREE.Group();
scene.add(rang);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
const orbite = new OrbitControls(camera, rendu.domElement);
Object.assign(orbite, { enableDamping: true, enablePan: false, maxPolarAngle: 1.55, minPolarAngle: 0.5, minDistance: 1.6, maxDistance: 45 });

// --- Le lieu : une plaine pliée qui se répète, des crêtes au loin, la voûte ---
const TUILE = 12;
const plaine = new THREE.Group();
{
  const pts: P3[] = [], fac: Pliage['facettes'] = [];
  const N = 12, pas = TUILE / N;
  const tri = (a: P3, b: P3, c: P3, k: number) => { const i = pts.push(a, b, c) - 3; fac.push({ a: i, b: i + 1, c: i + 2, couleur: k }); };
  const Q = (i: number, j: number): P3 => { const m = ((i % N) + N) % N + (j + 90) * 31; return [(i + (h(m) - 0.5) * 0.6) * pas, 0, (j + (h(m + 0.5) - 0.5) * 0.6) * pas]; };
  for (let i = 0; i < N; i++) for (let j = -44; j < 44; j++) {
    const k = (q: number) => [0xb9a266, 0xaea35c, 0xa29f58, 0xc0a56c][Math.floor(h(i * 53 + j * 7 + q) * 4)];
    tri(Q(i, j), Q(i, j + 1), Q(i + 1, j), k(0)); tri(Q(i + 1, j), Q(i, j + 1), Q(i + 1, j + 1), k(3));
  }
  // Des touffes d'herbe, hors du rang où ils se tiennent.
  for (let q = 0; q < 260; q++) {
    const [x, z] = [h(q + 900) * TUILE, (h(q + 1300) - 0.5) * 40];
    for (let b = 0; b < 4; b++) {
      const a = h(q * 9 + b) * 6.28, r = 0.05, H = 0.1 + 0.2 * h(q * 5 + b);
      tri([x + Math.cos(a) * 0.03 - Math.sin(a) * 0.014, 0, z + Math.sin(a) * 0.03 + Math.cos(a) * 0.014], [x + Math.cos(a) * 0.03 + Math.sin(a) * 0.014, 0, z + Math.sin(a) * 0.03 - Math.cos(a) * 0.014], [x + Math.cos(a) * (0.03 + r), H, z + Math.sin(a) * (0.03 + r)], [0x8c9450, 0xa09a52, 0x7f8c4b][b % 3]);
    }
  }
  const f = new Feuille({ points: pts, facettes: fac } as unknown as Pliage, null, { sol: 1 });
  for (let k = -6; k <= 5; k++) { const c = f.groupe.clone(); c.position.x = k * TUILE; plaine.add(c); }
  rang.add(plaine);
}
{
  const pts: P3[] = [], fac: Pliage['facettes'] = [];
  const tri = (a: P3, b: P3, c: P3, k: number) => { const i = pts.push(a, b, c) - 3; fac.push({ a: i, b: i + 1, c: i + 2, couleur: k }); };
  const N = 54;
  const P = (i: number, r: number, y: number): P3 => { const a = ((i % N) / N) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  const cime = (i: number) => 1.2 + 4.6 * h((i % N) + 40) * (0.5 + 0.5 * Math.sin((i % N) * 0.47));
  for (let i = 0; i < N; i++) {
    const k = [0x8f8668, 0x9a8d6a, 0x857f66][i % 3];
    const [a, b, c, d] = [P(i, 42, -0.2), P(i + 1, 42, -0.2), P(i, 52, cime(i)), P(i + 1, 52, cime(i + 1))];
    tri(a, b, c, k); tri(b, d, c, k);
  }
  new Feuille({ points: pts, facettes: fac } as unknown as Pliage, null, { sol: 1, ou: scene });
}
const voute = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 d; uniform float axiome; uniform float nuit; ${CIEUX} void main() { vec3 v = normalize(d); gl_FragColor = vec4(mix(mix(cielJour(v), cielNuit(v), nuit), vec3(0.0185, 0.0194, 0.0212), axiome), 1.0);\n#include <colorspace_fragment>\n}`,
}));
scene.add(voute);

// --- Les êtres ---
const ECART = 1.5;
const place = (i: number) => -(i - 2) * ECART + (i < 0 ? 0.1 : 0);
/** Chacun a ses gestes, tirés des mêmes mouvements que sur le terrain. */
const poser = (e: Etre, femme = false) => ({ e, f: new Feuille(e.pliage, e.rendus, { ou: rang }), g: new Gestes(humanite.mv, e.corps, femme), p: new Prise('marcheur', e.haut / ADULTE) });
const etres = APPARENCES.map((a, i) => {
  const c = poser(a.faire(humanite));
  c.f.groupe.position.z = place(i);
  return { ...c, i };
});
const temoin = poser(personne(humanite, 'femme'), true);
/** Les pierres que son geste soulève. */
const pierres = Array.from({ length: 7 }, (_, q) => {
  const g = new THREE.IcosahedronGeometry(0.05 + 0.07 * h(q + 70), 0).toNonIndexed();
  const n = g.attributes.position.count;
  const x = g.attributes.position.array as Float32Array;
  for (let i = 0; i < x.length; i += 3) x[i + 1] *= 0.7;
  const peint = new Float32Array(n * 3).fill(0), bar = new Float32Array(n * 3);
  const k = new THREE.Color(0x918b80);
  for (let i = 0; i < n; i++) { peint.set([k.r, k.g, k.b], i * 3); bar.set(BAR.slice((i % 3) * 3, (i % 3) * 3 + 3), i * 3); }
  g.setAttribute('peint', new THREE.BufferAttribute(peint, 3)); g.setAttribute('bar', new THREE.BufferAttribute(bar, 3)); g.setAttribute('genre', new THREE.BufferAttribute(new Float32Array(n), 1));
  const m = new THREE.Mesh(g, matiere(0));
  const s = new THREE.Mesh(g, ombre()); s.renderOrder = 2; m.renderOrder = 1; m.add(s);
  rang.add(m);
  return { m, x: 0.55 + 0.6 * h(q + 80), z: (q - 3) * 0.28 + (h(q + 90) - 0.5) * 0.2, y: 0.5 + 1.1 * h(q + 60) };
});

// --- Ce que l'on regarde ---
type Geste = 'debout' | 'marche' | 'pouvoir' | 'sommeil';
type Lumiere = 'jour' | 'nuit' | 'axiome';
let choix = 0, geste: Geste = 'debout', lumiere: Lumiere = 'jour';
const etat = { marche: 0, pouvoir: 0 };
let temps = 0, chemin = 0, approche = 0;
const GESTES: [Geste, string][] = [['debout', 'Debout'], ['marche', 'Il marche'], ['pouvoir', 'Son pouvoir'], ['sommeil', "Il s'endort"]];
const LUMIERES: [Lumiere, string][] = [['jour', 'Jour'], ['nuit', 'Nuit'], ['axiome', 'Axiome']];
const boutons = <T,>(id: string, l: [T, string][], lire: () => T, poser: (v: T) => void): void => {
  for (const [v, nom] of l) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = nom;
    b.onclick = () => { poser(v); ecrire(); };
    marques.push(() => b.setAttribute('aria-pressed', String(lire() === v)));
    $(id).append(b);
  }
};
const marques: (() => void)[] = [];
boutons('qui', [[-1, 'Tous'], ...APPARENCES.map((a, i): [number, string] => [i, `${i + 1}. ${a.titre}`])], () => choix, (v) => { choix = v; cadrer(); });
boutons('gestes', GESTES, () => geste, (v) => { geste = v; });
boutons('lumieres', LUMIERES, () => lumiere, (v) => { lumiere = v; });
const noms = ['Un humain', ...APPARENCES.map((a, i) => `${i + 1}. ${a.titre}`)].map((t) => { const s = document.createElement('span'); s.textContent = t; $('noms').append(s); return s; });
function ecrire(): void {
  marques.forEach((f) => f());
  document.body.dataset.lumiere = lumiere;
  document.body.dataset.vue = choix < 0 ? 'tous' : 'un';
  essai.lumiere(lumiere);
  if (essai.actif) return;
  const a = APPARENCES[choix];
  $('titre').textContent = a ? a.titre : 'Le Marcheur';
  $('phrase').textContent = a ? a.phrase : "Cinq apparences possibles, à côté d'un humain ordinaire. Touche un corps pour t'en approcher.";
}
/** Passer du rang au terrain, et retour. L'apparence choisie dans le rang est celle que l'on mène. */
const essai = new Essai(scene, humanite, camera, rendu.domElement, { rang: () => aller(false), lumiere: (l) => { lumiere = l; ecrire(); }, nuit: U.nuit });
function aller(jouer: boolean): void {
  rang.visible = !jouer; orbite.enabled = !jouer;
  document.body.dataset.lieu = jouer ? 'essai' : 'rang';
  if (jouer) essai.entrer(Math.max(0, choix)); else { essai.sortir(); choix = -1; camera.fov = 32; camera.near = 0.1; U.pres.value = 0; }
  taille(); ecrire();
}
$('jouer').onclick = () => aller(true);
const cible = new THREE.Vector3(), oeil = new THREE.Vector3();
let vole = 1;
/** Part de la hauteur que les boutons laissent libre : le monde se cadre dedans. */
let libre = 1;
/** Se placer devant le rang, ou devant un seul : assez loin pour que tout tienne, quelle que soit la forme de l'écran. */
function cadrer(net = false): void {
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const [l, H] = choix < 0 ? [4.75, 1.6] : [1.5, 1.5];
  const d = Math.max(l / (tan * camera.aspect), H / (tan * libre)) + 0.8;
  cible.set(0, choix < 0 ? 0.95 : 0.98, choix < 0 ? 0.65 : place(choix) + 0.42);
  oeil.copy(cible).add(choix < 0 ? new THREE.Vector3(d, d * 0.12, 0) : new THREE.Vector3(d * 0.86, d * 0.16, -d * 0.48));
  vole = 0;
  if (net) { camera.position.copy(oeil); orbite.target.copy(cible); vole = 1; }
}
function taille(): void {
  const [w, H] = [innerWidth, innerHeight];
  rendu.setSize(w, H, false);
  camera.aspect = w / H;
  if (essai.actif) { camera.clearViewOffset(); camera.updateProjectionMatrix(); return; }
  const pris = document.querySelector('nav')!.offsetHeight + 24;
  libre = 1 - pris / H;
  camera.setViewOffset(w, H, 0, pris * 0.42, w, H);
  cadrer(true);
}
addEventListener('resize', taille);
orbite.addEventListener('start', () => { vole = 1; });
// Toucher un corps sans glisser : s'en approcher. Toucher ailleurs : revenir au rang.
let appui = [0, 0];
rendu.domElement.addEventListener('pointerdown', (e) => { appui = [e.clientX, e.clientY]; });
rendu.domElement.addEventListener('pointerup', (e) => {
  if (essai.actif) return;
  if (Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) > 6) return;
  const rayon = new THREE.Raycaster();
  rayon.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const p = new THREE.Vector3();
  const boite = new THREE.Box3();
  const touche = etres.filter(({ f }) => f.groupe.visible && rayon.ray.intersectBox(boite.set(new THREE.Vector3(-0.5, 0, f.groupe.position.z - 0.45), new THREE.Vector3(0.5, 2.3, f.groupe.position.z + 0.45)), p));
  const v = touche.length ? touche[0].i : -1;
  if (v !== choix) { choix = v; cadrer(); ecrire(); }
});

const vers = (a: number, b: number, dt: number, v: number) => a + (b - a) * (1 - Math.exp(-dt * v));
const VITESSE = 1.15;
function eclairer(dt: number): void {
  U.nuit.value = vers(U.nuit.value, lumiere === 'nuit' ? 1 : 0, dt, 5);
  U.axiome.value = vers(U.axiome.value, lumiere === 'axiome' ? 1 : 0, dt, 5);
}
function avancer(dt: number): void {
  temps += dt;
  etat.marche = vers(etat.marche, geste === 'marche' ? 1 : 0, dt, 4);
  etat.pouvoir = vers(etat.pouvoir, geste === 'pouvoir' ? 1 : 0, dt, 3);
  for (const k of ['marche', 'pouvoir'] as const) if (etat[k] < 1e-3) etat[k] = 0;
  eclairer(dt);
  chemin += dt * VITESSE * etat.marche;
  plaine.position.x = -(chemin % TUILE);

  const dort = geste === 'sommeil';
  for (const { e, f, g, p, i } of etres) {
    f.groupe.visible = choix < 0 || choix === i;
    p.vx = VITESSE * etat.marche;
    g.avancer(dt, p, { dort, main: geste === 'pouvoir', porte: null, haut: e.haut });
    if (!f.groupe.visible) continue;
    e.monde = { ...CALME, x: chemin };
    f.maj(e.plier(g.pose(p, temps + i * 3.7, { lacet: 0, leve: 0 }, e.haut), temps + i * 3.7, { pouvoir: g.part.main, sommeil: g.sommeil }, g.sommeil > 0.5 ? 0 : clin(temps + i * 5), true, g.oeil), temps, g.sommeil);
    f.eveil.value = 1 - g.sommeil;
  }
  // L'humaine : elle marche avec lui, regarde la main levée, et s'agenouille près du corps tombé, avec un temps de retard.
  const vu = etres[Math.max(0, choix)].g;
  approche = vers(approche, vu.sommeil > 0.9 ? 1 : 0, dt, 1.4);
  const { e, f, g, p } = temoin;
  p.vx = VITESSE * etat.marche; p.posture = approche > 0.5 ? 'accroupi' : 'debout';
  g.avancer(dt, p, { dort: false, main: false, porte: null, haut: e.haut });
  e.monde = { ...CALME, x: chemin };
  const vise = Math.max(etat.pouvoir, vu.sommeil);
  f.maj(e.plier(g.pose(p, temps + 20, { lacet: 0.8 * vise, leve: etat.pouvoir * 0.2 - vu.sommeil * 0.4 }, e.haut), temps, { pouvoir: 0, sommeil: 0 }, clin(temps), true, g.oeil), temps, 0);
  f.groupe.position.z = choix < 0 ? place(-1) : place(choix) + 1.05 - 0.1 * doux(approche);
  f.groupe.position.x = choix < 0 ? 0 : -0.75 * doux(approche);
  f.groupe.rotation.y = choix < 0 ? 0 : doux(approche) * 1.2;
  pierres.forEach(({ m, x, z, y }, q) => {
    const k = doux(etat.pouvoir * 1.25 - 0.25 * h(q + 5));
    m.position.set(x, 0.04 + k * (y + 0.04 * Math.sin(temps * 1.1 + q)), (choix < 0 ? z * 4.4 : place(choix) - 0.95 + z * 0.45));
    m.rotation.set(k * temps * 0.25 * (h(q) - 0.5), q + k * temps * 0.3, 0);
    m.visible = etat.marche < 0.02;
  });
}
const v3 = new THREE.Vector3();
function dessiner(dt: number): void {
  if (vole < 1) { const k = 1 - Math.exp(-dt * 5); camera.position.lerp(oeil, k); orbite.target.lerp(cible, k); if (camera.position.distanceTo(oeil) < 0.01) vole = 1; }
  orbite.update();
  voute.position.copy(camera.position);
  noms.forEach((n, i) => {
    n.hidden = choix >= 0;
    v3.set(0.35, -0.05, place(i - 1)).project(camera);
    n.style.left = `${(v3.x * 0.5 + 0.5) * innerWidth}px`; n.style.top = `${(0.5 - v3.y * 0.5) * innerHeight + 6}px`;
  });
  rendu.render(scene, camera);
}
let avant = performance.now();
function image(m: number): void {
  const dt = Math.max(0, Math.min(0.05, (m - avant) / 1000));
  avant = m;
  if (essai.actif) { eclairer(dt); essai.avancer(dt); voute.position.copy(camera.position); rendu.render(scene, camera); }
  else { avancer(dt); dessiner(dt); }
  requestAnimationFrame(image);
}
aller(true);
requestAnimationFrame(image);
Object.assign(window, { __planche: { essai, avancer: (s: number) => {
  for (let i = 0; i < s * 20; i++) { if (essai.actif) { eclairer(0.05); essai.avancer(0.05); } else avancer(0.05); }
  if (essai.actif) { voute.position.copy(camera.position); rendu.render(scene, camera); return; }
  vole = 1; camera.position.copy(oeil); orbite.target.copy(cible); dessiner(0.05);
} } });
