import * as THREE from 'three';
import type { Commandes, Heurt, Lieu, Posture } from '../marcheur/prise';
import { Cadence } from '../univers/cadence';
import { Choses, type Endroit } from './choses';
import { poserCommandes } from './commandes';
import { CIEUX, Feuille, U } from './feuille';
import type { Personne } from './marcheurs';
import { Mene, vers } from './mene';
import { pictos } from './pictos';
import { nuance, Pliage, type P3 } from './pliage';
import { charger, type Humanite } from './squelette';

/**
 * La page d'essai du personnage (VISION §7 quinquies) : on le mène sur un parcours, ou on regarde chaque mouvement seul, au ralenti et sous tous les angles.
 * Les mouvements regardés ne sont pas une démonstration à part : le même corps reçoit de vrais ordres, écrits d'avance.
 */
const $ = (id: string) => document.getElementById(id)!;
const h = (i: number): number => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

// --- Le parcours : escalier, rampe, blocs de trois hauteurs, piquets, passage bas ---
interface Bloc { x: number; z: number; a: number; b: number; H: number }
const BLOCS: Bloc[] = [
  ...Array.from({ length: 6 }, (_, i) => ({ x: 7 + i * 0.36, z: -5, a: 0.18, b: 1.2, H: 0.17 * (i + 1) })), { x: 10.18, z: -5, a: 1.2, b: 1.2, H: 1.02 },
  { x: 6.5, z: 4.6, a: 0.8, b: 0.8, H: 0.35 }, { x: 8.7, z: 4.9, a: 0.8, b: 0.8, H: 0.6 }, { x: 11, z: 4.5, a: 0.9, b: 0.9, H: 0.95 },
];
const RAMPE = { x0: 11.38, x1: 16.4, z: -5, b: 1.2, H: 1.02 };
const PIQUETS: [number, number][] = Array.from({ length: 6 }, (_, i) => [-4 - i * 2.1, -4.5]);
const PASSAGE = { x: -7, z: 5, a: 1.6, b: 0.9, bas: 1.42 };
const pente = (x: number, z: number): number => (Math.abs(z - RAMPE.z) < RAMPE.b && x > RAMPE.x0 && x < RAMPE.x1 ? RAMPE.H * (1 - (x - RAMPE.x0) / (RAMPE.x1 - RAMPE.x0)) : 0);
/** Loin du parcours, la plaine est nue : c'est là que l'on regarde un mouvement. */
const LOIN = 600;
const heurts: Heurt[] = [...PIQUETS.map(([x, z]) => ({ x, z, X: x, Z: z, r: 0.09 })), ...[-1, 1].map((s) => ({ x: PASSAGE.x - PASSAGE.a, z: PASSAGE.z + s * (PASSAGE.b + 0.12), X: PASSAGE.x + PASSAGE.a, Z: PASSAGE.z + s * (PASSAGE.b + 0.12), r: 0.12 }))];
const lieu: Lieu = {
  g: 9.81, eau: () => null, heurts,
  sol: (x, z) => { let y = pente(x, z); for (const b of BLOCS) if (Math.abs(x - b.x) <= b.a + 0.001 && Math.abs(z - b.z) < b.b) y = Math.max(y, b.H); return y; },
  plafond: (x, z) => (Math.abs(x - PASSAGE.x) < PASSAGE.a && Math.abs(z - PASSAGE.z) < PASSAGE.b + 0.24 ? PASSAGE.bas : Infinity),
};

// --- Ce que l'on regarde : des ordres, au fil du temps ---
/** `oeil` : où il tourne la tête sans tourner le corps (rad, vers sa gauche). */
type Ordre = Partial<Commandes> & { posture?: Posture; oeil?: number };
interface Mouvement { nom: string; tour: number; faire: (t: number) => Ordre }
const autour = (t: number, r: number): Ordre => ({ avant: Math.cos(t), droite: Math.sin(t), courir: r > 1 });
const MOUVEMENTS: Mouvement[] = [
  { nom: 'Au repos', tour: 60, faire: () => ({}) },
  { nom: 'Pas lent', tour: 60, faire: () => ({ avant: 0.4 }) },
  { nom: 'Pas vif', tour: 60, faire: () => ({ avant: 1 }) },
  { nom: 'Course', tour: 60, faire: () => ({ avant: 1, courir: true }) },
  { nom: 'Reculer', tour: 60, faire: () => ({ avant: -1 }) },
  { nom: 'Reculer vite', tour: 60, faire: () => ({ avant: -1, courir: true }) },
  { nom: 'De côté', tour: 6, faire: (t) => ({ droite: t < 3 ? 1 : -1 }) },
  { nom: 'De côté vite', tour: 6, faire: (t) => ({ droite: t < 3 ? 1 : -1, courir: true }) },
  { nom: 'Toutes directions', tour: 12, faire: (t) => autour((t * Math.PI) / 6, 1) },
  { nom: 'Regarder derrière', tour: 7, faire: (t) => ({ avant: 1, courir: t > 1, oeil: t > 2 && t < 5 ? 2.6 : 0 }) },
  { nom: 'Reculer puis foncer', tour: 7, faire: (t) => (t < 3 ? { avant: -1, oeil: t > 0.8 ? 1.3 : 0 } : t < 6 ? { avant: 1, courir: true, oeil: 2.6 } : {}) },
  { nom: 'Départ et arrêt', tour: 6, faire: (t) => (t > 0.8 && t < 3.4 ? { avant: 1, courir: true } : {}) },
  { nom: 'Se retourner', tour: 9.6, faire: (t) => ({ lacet: [0, Math.PI / 2, -Math.PI / 2, Math.PI / 2 + 0.01][Math.floor(t / 2.4)] }) },
  { nom: 'Virages', tour: 8, faire: (t) => ({ avant: 1, courir: true, lacet: 1.3 * Math.sin((t * Math.PI) / 2) }) },
  { nom: 'Saut', tour: 2.6, faire: (t) => ({ sauter: t > 0.5 && t < 0.6 }) },
  { nom: 'Saut en course', tour: 3, faire: (t) => ({ avant: 1, courir: true, sauter: t > 2 && t < 2.1 }) },
  { nom: 'Se baisser', tour: 5, faire: (t) => ({ posture: t < 3 ? 'accroupi' : 'debout' }) },
  { nom: 'Baissé, avancer', tour: 60, faire: () => ({ posture: 'accroupi', avant: 1 }) },
  { nom: 'Baissé, tourner', tour: 12, faire: (t) => ({ posture: 'accroupi', ...autour((t * Math.PI) / 6, 1) }) },
  { nom: 'À plat ventre', tour: 60, faire: () => ({ posture: 'ventre' }) },
  { nom: 'Ramper', tour: 60, faire: () => ({ posture: 'ventre', avant: 1 }) },
  { nom: 'Ramper de côté', tour: 60, faire: () => ({ posture: 'ventre', droite: 1 }) },
  { nom: 'Ramper en arrière', tour: 60, faire: () => ({ posture: 'ventre', avant: -1 }) },
];
type Corps = 'marcheur' | Personne;
const CORPS: [Corps, string][] = [['homme', 'Homme'], ['femme', 'Femme'], ['enfant', 'Enfant'], ['marcheur', 'Marcheur']];
type Lumiere = 'jour' | 'nuit' | 'axiome';

class Salle extends Mene {
  readonly choses: Choses;
  protected readonly lieu = lieu;
  mode: 'jouer' | 'regarder' = 'jouer';
  surMode: () => void = () => undefined;
  quoi = 1; tM = 0; vitesse = 1;
  /** Où l'œil se place pour un angle demandé, par rapport au corps ; `null` : le joueur tourne autour lui-même. */
  angle: number | null = null;
  constructor(m: Humanite, private camera: THREE.PerspectiveCamera, toile: HTMLCanvasElement, scene: THREE.Scene) {
    super(m, toile);
    this.conduire();
    this.choses = new Choses(this.groupe, [], { couteau: [0, -60, 0], lance: [0, -60, 0], arc: [0, -60, 0] }, 0, undefined, true);
    scene.add(this.groupe);
    this.ecouter();
    this.actif = true;
  }
  /** Changer de corps, d'une mue. */
  incarner(c: Corps): void { if (this.etat === 'humain') this.redevenir(); if (c !== 'marcheur') this.devenir(c); }
  changerDeMode(m: 'jouer' | 'regarder'): void {
    this.mode = m; this.lacher(); this.premiere = false;
    const p = this.prise; p.x = p.z = p.y = 0; if (m === 'regarder') p.x = p.z = LOIN;
    p.vx = p.vy = p.vz = 0; p.posture = 'debout'; p.milieu = 'sol'; p.cap = 0; p.pivot = p.arret = null; this.fondu = 1; this.regard.leve = -0.12;
    this.regarderLibre(false);
    if (m === 'regarder') this.choisir(this.quoi); else this.regard.lacet = 0;
    this.surMode();
  }
  choisir(i: number): void { this.quoi = i; this.tM = 0; const p = this.prise; p.posture = 'debout'; p.pivot = p.arret = null; if (this.angle === null) this.angle = -0.7; }
  surPince: (recul: number) => void = () => undefined;
  protected surRecul(): void { if (this.mode === 'jouer') this.surPince(this.recul); }
  posture(p: Posture): void { if (p !== 'assis' && p !== 'couche') super.posture(p); }
  protected get retard(): boolean { return this.mode === 'jouer'; }
  protected autreApparence(): void { /* une seule ici */ }
  protected commandes(): Commandes {
    if (this.mode === 'jouer') return super.commandes();
    const { posture, oeil: tourne = 0, ...o } = MOUVEMENTS[this.quoi].faire(this.tM), p = this.prise; this.cou = tourne; this.vers0 = o.lacet ?? 0;
    if (posture && p.posture !== posture && p.milieu === 'sol') p.posture = posture; else if (!posture && p.posture !== 'debout' && p.milieu === 'sol') p.posture = 'debout';
    return { avant: 0, droite: 0, lacet: 0, courir: false, sauter: false, descendre: false, garde: false, ...o };
  }
  /** Quand on le regarde, sa tête suit les ordres, pas l'œil qui tourne autour de lui. */
  private cou = 0; private vers0 = 0;
  protected visage(): { lacet: number; leve: number } { const p = this.prise; return this.mode === 'jouer' ? super.visage() : { lacet: p.cap + Math.max(-1.3, Math.min(1.3, Math.atan2(Math.sin(this.vers0 - p.cap), Math.cos(this.vers0 - p.cap)) + this.cou)), leve: 0 }; }
  protected fond(x: number, z: number): number { return pente(x, z); }
  protected vent(): P3 { return [0.5 + 0.4 * Math.sin(this.t * 0.6), 0, 0.3 * Math.sin(this.t * 0.37)]; }
  protected cadrer(oeil: THREE.Vector3, devant: THREE.Vector3, fov: number, pres: number, dt: number): void {
    const C = this.camera; C.position.copy(oeil); C.lookAt(oeil.clone().add(devant)); C.fov = vers(C.fov, fov, this.dtVue || dt, 5); C.near = 0.05; C.updateProjectionMatrix(); U.pres.value = pres;
  }
  protected vivre(): void { this.prise.souffle = 1; }
  protected readonly endroit: Endroit = { g: 9.81, sol: lieu.sol, eau: lieu.eau, touche: (x, y, z) => (y < lieu.sol(x, z) ? 'terre' : null), heurte: () => undefined };
  vivreImage(dt: number): void {
    const regarde = this.mode === 'regarder', d = dt * (regarde ? this.vitesse : 1); this.dtVue = dt;
    if (regarde) {
      this.tM += d; if (this.tM >= MOUVEMENTS[this.quoi].tour) this.tM %= MOUVEMENTS[this.quoi].tour;
      if (this.angle !== null) { const but = this.angle, l = this.regard.lacet; this.regard.lacet += Math.atan2(Math.sin(but - l), Math.cos(but - l)) * (1 - Math.exp(-dt * 6)); }
    }
    this.avancer(d);
  }
  protected tourner(dx: number, dy: number, k: number): void { this.angle = null; super.tourner(dx, dy, k); }
}

// --- Le lieu ---
U.soleil.value.set(-0.5, 0.68, 0.54).normalize();
const scene = new THREE.Scene();
const TUILE = 12, plaine = new THREE.Group(), loin = new THREE.Group(); scene.add(plaine, loin);
class Tas extends Pliage { triangle(a: P3, b: P3, c: P3, k: number): void { const i = this.points.length; this.points.push(a, b, c); this.tri(i, i + 1, i + 2, k); } }
{
  const t = new Tas(), N = 10, pas = TUILE / N, mod = (i: number) => ((i % N) + N) % N;
  const Q = (i: number, j: number): P3 => { const m = mod(i) + mod(j) * 31; return [(i + (h(m) - 0.5) * 0.6) * pas, 0, (j + (h(m + 0.5) - 0.5) * 0.6) * pas]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const k = (q: number) => [0xb9a266, 0xaea35c, 0xa9a05b, 0xc0a56c][Math.floor(h(i * 53 + j * 7 + q) * 4)];
    t.triangle(Q(i, j), Q(i, j + 1), Q(i + 1, j), k(0)); t.triangle(Q(i + 1, j), Q(i, j + 1), Q(i + 1, j + 1), k(3));
  }
  for (let q = 0; q < 46; q++) for (let b = 0; b < 3; b++) {
    const [x, z] = [h(q + 900) * TUILE, h(q + 1300) * TUILE], a = h(q * 9 + b) * 6.28, H = 0.07 + 0.13 * h(q * 5 + b), [c, s] = [Math.cos(a), Math.sin(a)];
    t.triangle([x + c * 0.03 - s * 0.012, 0, z + s * 0.03 + c * 0.012], [x + c * 0.03 + s * 0.012, 0, z + s * 0.03 - c * 0.012], [x + c * 0.08, H, z + s * 0.08], [0x8c9450, 0xa09a52, 0x7f8c4b][b]);
  }
  const f = new Feuille(t, null, { sol: 1 }); f.maj(t, 0, 0);
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) { const c = f.groupe.clone(); c.position.set(i * TUILE, 0, j * TUILE); plaine.add(c); }
}
{
  const t = new Tas(), N = 54, P = (i: number, r: number, y: number): P3 => { const a = ((i % N) / N) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  const cime = (i: number) => 1.6 + 5.4 * h((i % N) + 40) * (0.5 + 0.5 * Math.sin((i % N) * 0.47));
  for (let i = 0; i < N; i++) { const k = [0x8f8668, 0x9a8d6a, 0x857f66][i % 3], [a, b, c, d] = [P(i, 35, -0.2), P(i + 1, 35, -0.2), P(i, 47, cime(i)), P(i + 1, 47, cime(i + 1))]; t.triangle(a, b, c, k); t.triangle(b, d, c, k); }
  const f = new Feuille(t, null, { sol: 1, ou: loin }); f.maj(t, 0, 0);
}
const voute = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 d; uniform float axiome; uniform float nuit; ${CIEUX} void main() { vec3 v = normalize(d); gl_FragColor = vec4(mix(mix(cielJour(v), cielNuit(v), nuit), vec3(0.0185, 0.0194, 0.0212), axiome), 1.0);\n#include <colorspace_fragment>\n}`,
}));
scene.add(voute);
{
  const t = new Pliage(), boite = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, k: number, g: number, y2 = y1) => {
    const [a, b, c, d]: P3[] = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [A, B, C, D]: P3[] = [[x0, y1, z0], [x1, y2, z0], [x1, y2, z1], [x0, y1, z1]];
    [[A, D, C, B], [a, A, B, b], [b, B, C, c], [c, C, D, d], [d, D, A, a], [a, b, c, d]].forEach((f, i) => t.pan(f as P3[], nuance(k, 0.9 + 0.2 * h(g + i))));
  };
  BLOCS.forEach((b, i) => boite(b.x - b.a, b.x + b.a, b.z - b.b, b.z + b.b, 0, b.H, i < 7 ? 0xc9c0ab : 0xa9866a, i * 7));
  boite(RAMPE.x0, RAMPE.x1, RAMPE.z - RAMPE.b, RAMPE.z + RAMPE.b, 0, RAMPE.H, 0xc9c0ab, 77, 0.004);
  PIQUETS.forEach(([x, z], i) => boite(x - 0.06, x + 0.06, z - 0.06, z + 0.06, 0, 1.5, 0x8b5f41, 100 + i * 3));
  for (const s of [-1, 1]) boite(PASSAGE.x - PASSAGE.a, PASSAGE.x + PASSAGE.a, PASSAGE.z + s * (PASSAGE.b + 0.12) - 0.12, PASSAGE.z + s * (PASSAGE.b + 0.12) + 0.12, 0, PASSAGE.bas, 0xa9866a, 130 + s);
  boite(PASSAGE.x - PASSAGE.a - 0.1, PASSAGE.x + PASSAGE.a + 0.1, PASSAGE.z - PASSAGE.b - 0.34, PASSAGE.z + PASSAGE.b + 0.34, PASSAGE.bas, PASSAGE.bas + 0.16, 0xc9c0ab, 150);
  const f = new Feuille(t, null, { ou: scene }); f.maj(t, 0, 0);
}

// --- La page ---
poserCommandes($('commandes'), { pouvoirs: '<button id="b-main" type="button" class="rond"></button><button id="b-visages" type="button" class="rond"></button><button id="b-rang" type="button" class="rond"></button>' });
const humanite = await charger().catch((e: unknown) => { $('allure').textContent = "Le corps n'a pas pu être chargé. Recharge la page."; throw e; });
const toile = $('toile') as HTMLCanvasElement;
const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, stencil: true });
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 400);
const salle = new Salle(humanite, camera, toile, scene);
let lumiere: Lumiere = 'jour', corps: Corps = 'homme';
salle.incarner(corps);
$('b-regler').innerHTML = pictos(humanite)('menu');

const marques: (() => void)[] = [];
const groupe = <V,>(id: string, l: [V, string][], lire: () => V, poser: (v: V) => void, classe = ''): void => l.forEach(([v, nom]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = nom; b.className = classe; b.onclick = () => { poser(v); marquer(); b.blur(); };
  marques.push(() => b.setAttribute('aria-pressed', String(lire() === v))); $(id).append(b);
});
const marquer = (): void => marques.forEach((f) => f());
groupe('liste', MOUVEMENTS.map((m, i) => [i, m.nom]), () => salle.quoi, (i) => salle.choisir(i), 'puce');
groupe('angles', [[Math.PI, 'Face'], [-Math.PI / 2, 'Profil'], [0, 'Dos']], () => salle.angle ?? 99, (a) => { salle.angle = a; });
groupe('corps', CORPS, () => corps, (c) => { corps = c; salle.incarner(c); });
groupe('vues', [[false, 'Derrière lui'], [true, 'Par ses yeux']], () => salle.premiere, (v) => { if (v !== salle.premiere) salle.changerVue(); });
groupe('lumieres', [['jour', 'Jour'], ['nuit', 'Nuit'], ['axiome', 'Axiome']], () => lumiere, (l) => { lumiere = l as Lumiere; });
document.querySelectorAll<HTMLElement>('[data-mode-de]').forEach((b) => {
  const m = b.dataset.modeDe as 'jouer' | 'regarder';
  marques.push(() => b.setAttribute('aria-pressed', String(salle.mode === m)));
  b.onclick = () => { document.body.dataset.mode = m; salle.changerDeMode(m); marquer(); b.blur(); };
});
const regler = (v: boolean) => { $('reglages').hidden = !v; if (v) $('aide').classList.add('parti'); $('b-regler').setAttribute('aria-expanded', String(v)); };
$('b-regler').onclick = () => { regler($('reglages').hidden); $('b-regler').blur(); };
toile.addEventListener('pointerdown', () => regler(false));
/** Les réglages du joueur restent d'une visite à l'autre, sur son appareil. */
const CLE = 'axiome-prise-en-main-2', champs = ['r-regard', 'r-loin', 'r-cote'].map((id) => $(id) as HTMLInputElement);
try { const m = JSON.parse(localStorage.getItem(CLE) ?? '{}') as Record<string, unknown>; for (const c of champs) { const v = m[c.id]; if (typeof v === 'boolean') c.checked = v; else if (typeof v === 'number') c.value = String(v); } } catch { /* rien de gardé */ }
const appliquer = (): void => {
  // Tenu en hauteur, l'écran est étroit : l'œil se place dans son dos et plus loin, sinon le manche couvre le corps.
  const debout = innerHeight > innerWidth;
  const [a, b, c] = champs; Object.assign(salle.reglages, { regard: +a.value, cote: salle.mode === 'jouer' && !debout ? +c.value : 0 }); salle.recul = salle.mode === 'jouer' ? +b.value * (debout ? 1.5 : 1) : 5.2;
  try { localStorage.setItem(CLE, JSON.stringify(Object.fromEntries(champs.map((x) => [x.id, x.type === 'checkbox' ? x.checked : +x.value])))); } catch { /* tant pis */ }
};
// Rapprocher ou éloigner l'œil avec deux doigts ou la molette, c'est régler la distance : elle reste.
salle.surPince = (r) => { champs[1].value = String(r / (innerHeight > innerWidth ? 1.5 : 1)); appliquer(); };
champs.forEach((c) => { c.oninput = appliquer; }); salle.surMode = appliquer; addEventListener('resize', appliquer); appliquer();
$('r-temps').oninput = () => { salle.vitesse = +($('r-temps') as HTMLInputElement).value / 100; $('o-temps').textContent = `Vitesse ${Math.round(salle.vitesse * 100)} %`; };
marquer(); $('aide').hidden = false;

/** Ce qu'il fait, dit en deux mots, avec son allure. */
const dire = (): string => {
  const p = salle.prise, v = p.vitesse;
  const a = v > 0.15 ? Math.abs(Math.atan2(p.vx * Math.sin(p.cap) + p.vz * Math.cos(p.cap), p.allure)) : 0;
  const quoi = p.milieu === 'air' ? 'En l’air' : p.milieu === 'vol' ? 'Il vole' : p.pivot ? 'Il se retourne' : p.arret ? 'Il freine' : p.posture === 'ventre' ? 'À plat ventre' : p.posture === 'accroupi' ? 'Baissé' : a > 2.1 ? 'Il recule' : a > 1 ? 'De côté' : v < 0.15 ? 'Debout' : v < 1.05 ? 'Pas lent' : v < 2 ? 'Pas vif' : v < 4.2 ? 'Petite course' : 'Course';
  return `${quoi}, ${v.toFixed(1).replace('.', ',')} m/s`;
};
const cadence = new Cadence();
let taille = '';
function dessiner(dt: number): void {
  U.nuit.value = vers(U.nuit.value, lumiere === 'nuit' ? 1 : 0, dt, 5); U.axiome.value = vers(U.axiome.value, lumiere === 'axiome' ? 1 : 0, dt, 5);
  const r = Math.min(2, devicePixelRatio) * cadence.part, cle = `${innerWidth} ${innerHeight} ${r}`;
  if (cle !== taille) { taille = cle; rendu.setPixelRatio(r); rendu.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  // Le panneau couvre le bas : le corps remonte d'autant.
  const bas = salle.mode === 'regarder' ? $('regarder').offsetHeight * 0.5 : 0; if (bas) camera.setViewOffset(innerWidth, innerHeight, 0, bas, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
  salle.vivreImage(dt);
  const p = salle.prise; plaine.position.set(Math.round(p.x / TUILE) * TUILE, 0, Math.round(p.z / TUILE) * TUILE); loin.position.set(p.x, 0, p.z); voute.position.copy(camera.position);
  document.body.toggleAttribute('data-bas', p.posture !== 'debout'); if (p.vitesse > 1) $('aide').classList.add('parti');
  const d = dire(); if ($('allure').textContent !== d) $('allure').textContent = d;
  rendu.render(scene, camera);
}
let avant = 0;
function image(t: number): void { const ms = t - avant; avant = t; if (ms < 250) cadence.mesurer(ms); dessiner(Math.min(0.05, ms / 1000)); requestAnimationFrame(image); }
requestAnimationFrame((t) => { avant = t; image(t); });
Object.assign(window, { __personnage: { salle, dessiner } });
