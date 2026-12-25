import * as THREE from 'three';
import type { Metal } from '../marcheur/objets';
import { assembler, DESSINES, ESSENCES, METAUX, type Assemblage, type Bois, type Finition, type NomDessin } from './arsenal';
import { Feuille, U } from './feuille';
import { nuance, Pliage, type P3 } from './pliage';

/** La vitrine des armes (armes.html) : une arme au-dessus d'un établi, que l'on tourne, que l'on ouvre, et dont on interroge chaque pièce. */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const toile = $<HTMLCanvasElement>('toile'), rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, stencil: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.02, 30);
U.soleil.value.set(-0.32, 0.72, 0.62).normalize();
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** L'établi : des planches épaisses. */
const table = (() => { const p = new Pliage(), L = 0.95; for (let i = 0; i < 7; i++) { const z = -0.62 + i * 0.165, a = L - 0.03 * ((i * 3) % 4), r = (x: number): P3[] => [[x, 0, z], [x, 0, z + 0.161], [x, -0.05, z + 0.161], [x, -0.05, z]]; p.tendre([r(-a), r(-a * 0.3 + 0.07 * (i % 3)), r(a)], (j) => nuance(0x8a6a48, 0.9 + 0.05 * ((i * 5 + j * 3) % 4))); } const f = new Feuille(p, null, { ou: scene }); f.groupe.children[1].visible = false; return f; })();

let choix: NomDessin = 'pistolet', arme: Assemblage, feuilles: Feuille[] = [], boites: THREE.Box3[] = [], seule = -1;
const fin: Finition = { metal: 'acier', bois: 'noyer', usure: 0 };
let [ouvert, voulu, lacet, tangage, zoom] = [0, 0, -0.42, 0.2, 1], cadre: { c: THREE.Vector3; d: number; bas: number; x: number } | null = null, sorti = 0;
function monter(): void {
  for (const f of feuilles) { scene.remove(f.groupe); f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
  arme = assembler(choix, fin); feuilles = arme.pieces.map((p) => new Feuille(p.forme, null, { ou: scene })); boites = arme.pieces.map((p) => new THREE.Box3().setFromPoints(p.forme.points.map((q) => new THREE.Vector3(...q))));
  $('nom').textContent = arme.nom; $('dit').textContent = `${arme.dit}. ${arme.pieces.length} pièces.`; montrer(seule);
}
/** Une pièce choisie garde ses couleurs ; les autres s'éteignent. */
function montrer(i: number): void {
  seule = i; feuilles.forEach((f, k) => f.repeindre((_, c) => { if (i >= 0 && k !== i) c.lerp(new THREE.Color(0x4a473d), 0.72); }));
  const b = $('piece'); b.hidden = i < 0; if (i < 0) return;
  const p = arme.pieces[i]; b.querySelector('h2')!.textContent = p.nom; b.querySelector('small')!.textContent = p.matiere; b.querySelector('p')!.textContent = p.role; b.querySelector('span')!.textContent = `${i + 1} sur ${arme.pieces.length}`;
}
const V = new THREE.Vector3(), Q = new THREE.Vector3();
/** Où est chaque pièce : les premières ôtées partent les premières, sans à-coup. */
const part = (i: number): number => { const n = arme.pieces.length, d = (0.35 * i) / n, t = Math.max(0, Math.min(1, (ouvert - d) / 0.65)); return t * t * (3 - 2 * t); };
function image(dt: number): void {
  const suivre = (v: number) => 1 - Math.exp(-dt * v); ouvert += (voulu - ouvert) * suivre(9); if (Math.abs(voulu - ouvert) < 1e-4) ouvert = voulu; sorti += ((seule >= 0 ? 1 : 0) - sorti) * suivre(8);
  const [L, H] = [innerWidth, innerHeight], tan = Math.tan((camera.fov * Math.PI) / 360); camera.aspect = L / H;
  const vue = new THREE.Vector3(Math.sin(lacet) * Math.cos(tangage), Math.sin(tangage), Math.cos(lacet) * Math.cos(tangage)), droite = new THREE.Vector3(Math.cos(lacet), 0, -Math.sin(lacet)), haut = new THREE.Vector3().crossVectors(vue, droite);
  const M = [Infinity, -Infinity, Infinity, -Infinity], coins: number[][] = [], tout = new THREE.Box3();
  arme.pieces.forEach((p, i) => { const k = part(i), g = feuilles[i].groupe; g.position.set(...p.ecart).multiplyScalar(k); if (i === seule && k < 0.5) g.position.addScaledVector(V.set(...p.ecart), 0.35 * sorti * (1 - 2 * k)); const b = boites[i].clone().translate(g.position); tout.union(b); for (let s = 0; s < 8; s++) { Q.set(s & 1 ? b.max.x : b.min.x, s & 2 ? b.max.y : b.min.y, s & 4 ? b.max.z : b.min.z); const [x, y] = [Q.dot(droite), Q.dot(haut)]; coins.push([x, y, Q.dot(vue)]); M[0] = Math.min(M[0], x); M[1] = Math.max(M[1], x); M[2] = Math.min(M[2], y); M[3] = Math.max(M[3], y); } });
  // L'arme tient dans la place que laissent les commandes.
  const [hautPris, basPris] = H < 480 ? [56, 72] : [96, 150], libre = Math.max(120, H - hautPris - basPris), gauche = L > 700 && seule >= 0 ? (H < 480 ? 262 : 312) : 0, droit = L > 700 && !$('finition').hidden ? 300 : 0, large = (L - gauche - droit) / L, x = (droit - gauche) / 2, mx = (M[0] + M[1]) / 2, my = (M[2] + M[3]) / 2, mz = tout.getCenter(V).dot(vue), d = Math.max(0.3, ...coins.map(([x, y, z]) => z - mz + Math.max(Math.abs(x - mx) / (tan * camera.aspect * 0.93 * large), Math.abs(y - my) / (tan * (libre / H) * 0.96)))), c = droite.clone().multiplyScalar(mx).addScaledVector(haut, my).addScaledVector(vue, mz), bas = tout.min.y - 0.075;
  if (!cadre) cadre = { c, d, bas, x }; else { const k = suivre(7); cadre.c.lerp(c, k); cadre.d += (d - cadre.d) * k; cadre.bas += (bas - cadre.bas) * k; cadre.x += (x - cadre.x) * k; }
  camera.position.copy(cadre.c).addScaledVector(vue, cadre.d / zoom); camera.lookAt(cadre.c); camera.setViewOffset(L, H, cadre.x, (basPris - hautPris) / 2, L, H);
  table.groupe.position.y = cadre.bas; for (const f of feuilles) f.bas.value = cadre.bas - 0.009;
  rendu.render(scene, camera);
}
const tailler = () => { rendu.setPixelRatio(Math.min(devicePixelRatio, 2)); rendu.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', tailler); tailler();

// --- Les gestes : glisser tourne, pincer approche, toucher interroge ---
const doigts = new Map<number, { x: number; y: number }>(); let bouge = 0, ecartDoigts = 0;
const pincer = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }, regler = (z: number) => { zoom = Math.max(0.7, Math.min(5, z)); };
toile.addEventListener('pointerdown', (e) => { toile.setPointerCapture(e.pointerId); if (!doigts.size) bouge = 0; doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (doigts.size === 2) { ecartDoigts = pincer(); bouge = 99; } finir(); });
toile.addEventListener('pointermove', (e) => { const a = doigts.get(e.pointerId); if (!a) return; const [dx, dy] = [e.clientX - a.x, e.clientY - a.y]; a.x = e.clientX; a.y = e.clientY; if (doigts.size === 2) { const n = pincer(); regler((zoom * n) / (ecartDoigts || n)); ecartDoigts = n; return; } bouge += Math.hypot(dx, dy); if (bouge > 6) { lacet -= dx * 0.008; tangage = Math.max(-0.12, Math.min(1.45, tangage + dy * 0.006)); } });
const lever = (e: PointerEvent) => { const seul = doigts.size === 1 && doigts.delete(e.pointerId); doigts.delete(e.pointerId); if (seul && bouge <= 6 && e.type === 'pointerup') toucher(e.clientX, e.clientY); }; toile.addEventListener('pointerup', lever); toile.addEventListener('pointercancel', lever);
toile.addEventListener('wheel', (e) => { e.preventDefault(); regler(zoom * Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
toile.addEventListener('dblclick', () => { [lacet, tangage, zoom] = [-0.42, 0.2, 1]; });
const rayon = new THREE.Raycaster();
function toucher(x: number, y: number): void {
  rayon.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); let [q, d] = [-1, Infinity];
  feuilles.forEach((f, i) => { const m = f.groupe.children[0] as THREE.Mesh; m.geometry.computeBoundingSphere(); (m.material as THREE.Material).side = THREE.DoubleSide; const t = rayon.intersectObject(m, false)[0]; if (t && t.distance < d) [q, d] = [i, t.distance]; });
  montrer(q === seule ? -1 : q);
}
// --- Les commandes ---
const finir = () => { $('finition').hidden = true; $('b-finition').setAttribute('aria-expanded', 'false'); };
$('b-finition').addEventListener('click', () => { const f = $('finition'); f.hidden = !f.hidden; $('b-finition').setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) montrer(-1); });
$<HTMLInputElement>('ouvre').addEventListener('input', (e) => { voulu = +(e.target as HTMLInputElement).value; });
$<HTMLInputElement>('usure').addEventListener('input', (e) => { fin.usure = +(e.target as HTMLInputElement).value; monter(); });
const pas = (d: number) => montrer((seule + d + arme.pieces.length) % arme.pieces.length); $('p-avant').addEventListener('click', () => pas(-1)); $('p-apres').addEventListener('click', () => pas(1)); $('p-fermer').addEventListener('click', () => montrer(-1));
function teintes<T extends string>(id: string, C: Record<T, number>, noms: Record<T, string>, lire: () => T, mettre: (v: T) => void): void {
  for (const k of Object.keys(C) as T[]) { const b = document.createElement('button'), i = document.createElement('i'); b.type = 'button'; b.id = `t-${k}`; i.style.setProperty('--c', hex(C[k])); b.append(i, noms[k]); b.setAttribute('aria-pressed', String(k === lire())); b.addEventListener('click', () => { mettre(k); for (const x of $(id).children) x.setAttribute('aria-pressed', String(x === b)); monter(); }); $(id).append(b); }
}
teintes<Metal>('metaux', METAUX, { cuivre: 'Cuivre', bronze: 'Bronze', fer: 'Fer', acier: 'Acier' }, () => fin.metal, (v) => { fin.metal = v; });
teintes<Bois>('bois', ESSENCES, { noyer: 'Noyer', hetre: 'Hêtre', ebene: 'Ébène' }, () => fin.bois, (v) => { fin.bois = v; });
/** Le dessin d'une arme, de côté, pour son bouton. */
function vignette(n: NomDessin, c: HTMLCanvasElement): void {
  const T = assembler(n).pieces.flatMap(({ forme: f }) => f.facettes.map((q) => ({ c: q.couleur, P: [q.a, q.b, q.c].map((i) => f.points[i]) }))).filter(({ P }) => P[0][2] + P[1][2] + P[2][2] > -0.002).sort((a, b) => a.P[0][2] + a.P[1][2] + a.P[2][2] - b.P[0][2] - b.P[1][2] - b.P[2][2]);
  const X = T.flatMap((t) => t.P.map((p) => p[0])), Y = T.flatMap((t) => t.P.map((p) => p[1])), [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], [w, H] = (c.width = 300, c.height = 128, [300, 128]), k = Math.min((w - 6) / (x1 - x0), (H - 6) / (y1 - y0)), g = c.getContext('2d')!;
  c.style.objectFit = 'contain'; for (const { c: q, P } of T) { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](w / 2 + (p[0] - (x0 + x1) / 2) * k, H / 2 - (p[1] - (y0 + y1) / 2) * k)); g.closePath(); g.fillStyle = g.strokeStyle = hex(nuance(q, 1.15)); g.fill(); g.stroke(); }
}
function prendre(n: NomDessin): void { choix = n; seule = -1; zoom = 1; monter(); [...$('liste').children].forEach((b, i) => b.setAttribute('aria-pressed', String(DESSINES[i] === n))); $('liste').children[DESSINES.indexOf(n)].scrollIntoView({ block: 'nearest', inline: 'center' }); }
for (const n of DESSINES) { const b = document.createElement('button'), c = document.createElement('canvas'); b.type = 'button'; b.id = `a-${n}`; b.setAttribute('aria-label', assembler(n).nom); vignette(n, c); b.append(c); b.addEventListener('click', () => prendre(n)); $('liste').append(b); }
prendre('assaut');
let avant = performance.now(); const boucle = (t: number) => { image(Math.min(0.05, Math.max(0, t - avant) / 1000)); avant = t; requestAnimationFrame(boucle); }; requestAnimationFrame(boucle);
(window as unknown as { __armes: unknown }).__armes = { etat: () => ({ choix, ouvert, seule, zoom, lacet, pieces: arme.pieces.length, usure: fin.usure, metal: fin.metal }), regarder: (l: number, t: number) => { [lacet, tangage] = [l, t]; }, passer: (s: number) => { for (let i = 0; i < s * 40; i++) image(0.025); }, ou: (i: number) => { const p = boites[i].getCenter(new THREE.Vector3()).add(feuilles[i].groupe.position).project(camera); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; } };
