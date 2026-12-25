import * as THREE from 'three';
import { Montage } from '../marcheur/assemblage';
import type { Metal } from '../marcheur/objets';
import { gerbe } from '../marcheur/tir';
import { assembler, DESSINES, ESSENCES, METAUX, PILES, Forme, NEUVE, ORAGE_VIF, type Assemblage, type Bois, type Finition, type NomDessin } from './arsenal';
import { Feuille, U } from './feuille';
import { ENVELOPPE, FEU, mouvement, rechargement, REPOS, type Pose } from './mecanisme';
import { nuance, Pliage, type P3 } from './pliage';

/** L'atelier des armes (armes.html) : une arme au-dessus d'un établi, que l'on tourne, que l'on démonte pièce par pièce, que l'on entretient et que l'on essaie. */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const toile = $<HTMLCanvasElement>('toile'), rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, stencil: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.02, 30);
U.soleil.value.set(-0.32, 0.72, 0.62).normalize();
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** L'établi : des planches épaisses. */
const table = (() => { const p = new Pliage(), L = 0.95; for (let i = 0; i < 7; i++) { const z = -0.62 + i * 0.165, a = L - 0.03 * ((i * 3) % 4), r = (x: number): P3[] => [[x, 0, z], [x, 0, z + 0.161], [x, -0.05, z + 0.161], [x, -0.05, z]]; p.tendre([r(-a), r(-a * 0.3 + 0.07 * (i % 3)), r(a)], (j) => nuance(0x8a6a48, 0.9 + 0.05 * ((i * 5 + j * 3) % 4))); } const f = new Feuille(p, null, { ou: scene }); f.groupe.children[1].visible = false; return f; })();

let choix: NomDessin = 'pistolet', arme: Assemblage, M: Montage, feuilles: Feuille[] = [], boites: THREE.Box3[] = [], partie: number[] = [], clair: number[] = [], vieux: number[] = [], seule = -1;
const fin: Finition = { metal: 'acier', bois: 'noyer', usure: 0 };
let [lacet, tangage, zoom, travers, ralenti, essai] = [-0.42, 0.2, 1, false, false, false], cadre: { c: THREE.Vector3; d: number; bas: number; x: number } | null = null;
const jeter = (f: Feuille) => { scene.remove(f.groupe); f.groupe.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); };
/** Ce que l'œil voit de l'état d'une pièce, par crans : on ne la replie que si elle change. */
const cran = (i: number) => Math.round(Math.max(M.sale[i], M.usure[i] * 0.45) * 10) / 10;
/** Prend une arme neuve, ou refait la même dans une autre matière. */
function monter(neuve = false): void {
  feuilles.forEach(jeter); const noms = assembler(choix).pieces.map((p) => p.nom);
  if (neuve || !M) { M = new Montage(choix, noms, fin.metal); partie = noms.map(() => 0); clair = noms.map(() => 1); fin.usure = 0; $<HTMLInputElement>('usure').value = '0'; [phase, recharge, vus] = [-1, -1, []]; } else { const v = M; M = new Montage(choix, noms, fin.metal); for (const k of ['posee', 'usure', 'sale'] as const) (v[k] as unknown[]).forEach((x, i) => { (M[k] as unknown[])[i] = x; }); M.restent = v.restent; M.tires = v.tires; }
  vieux = noms.map((_, i) => cran(i)); arme = assembler(choix, fin, vieux); feuilles = arme.pieces.map((p) => new Feuille(p.forme, null, { ou: scene })); boites = arme.pieces.map((p) => new THREE.Box3().setFromPoints(p.forme.points.map((q) => new THREE.Vector3(...q))));
  const g = $<HTMLInputElement>('ouvre'); g.max = String(noms.length - 1); $('nom').textContent = arme.nom; montrer(seule); dire();
}
/** Les pièces dont l'état a changé se replient, les autres restent. */
function vieillirVues(): void { const L = vieux.map((v, i) => (cran(i) !== v ? i : -1)).filter((i) => i >= 0); if (!L.length) return; for (const i of L) vieux[i] = cran(i); const neuf = assembler(choix, fin, vieux); for (const i of L) { jeter(feuilles[i]); arme.pieces[i] = neuf.pieces[i]; feuilles[i] = new Feuille(neuf.pieces[i].forme, null, { ou: scene }); } eteindre(); }
const eteindre = () => feuilles.forEach((f, k) => f.repeindre((_, c) => { if (seule >= 0 && k !== seule) c.lerp(new THREE.Color(0x4a473d), 0.72); }));
const Maj = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Une pièce choisie garde ses couleurs ; les autres s'éteignent. */
function montrer(i: number): void {
  seule = i; eteindre(); const b = $('piece'); b.hidden = i < 0; if (i < 0) return;
  const p = arme.pieces[i], g = M.genes(i), s = M.supports(i), oter = $<HTMLButtonElement>('p-oter'), en = M.enMain(i), socle = M.socle(i); b.querySelector('h2')!.textContent = p.nom; b.querySelector('p')!.textContent = p.role; b.querySelector('span')!.textContent = `${i + 1} sur ${arme.pieces.length}`;
  b.querySelector('small')!.textContent = socle ? 'Elle porte toutes les autres.' : g.length ? `D’abord, ôter ${M.noms[g[0]]}.` : s.length ? `D’abord, remettre ${M.noms[s[0]]}.` : Maj(p.matiere);
  oter.hidden = socle; oter.textContent = g.length || s.length ? 'Voir ce qui gêne' : M.posee[i] ? 'Ôter' : 'Remettre'; $('j-usure').style.width = `${M.usure[i] * 100}%`; $('j-sale').style.width = `${M.sale[i] * 100}%`;
  $<HTMLButtonElement>('p-nettoyer').disabled = !en || !M.sale[i]; $<HTMLButtonElement>('p-remplacer').disabled = socle || !en || !(M.usure[i] || M.sale[i]);
}
/** L'état de l'arme, en une ligne. */
function dire(): void {
  const v = M.verdict(), hors = M.posee.filter((x) => !x).length; $('dit').textContent = hors ? `${hors} pièce${hors > 1 ? 's' : ''} sur ${M.noms.length} hors de l’arme.` : v.soucis.length ? v.soucis[0].dit : v.ecart > 1.6 ? 'Le canon est fatigué, elle tire large.' : Math.max(...M.sale) > 0.5 ? 'Pleine de suie, elle va s’enrayer.' : `${arme.dit}. Prête.`;
  $<HTMLInputElement>('ouvre').value = String(hors); $('coups').textContent = `${M.restent} coup${M.restent > 1 ? 's' : ''} sur ${M.tir.coups}`; vieillirVues();
}
let souciDe = -1, souciT = 0; function souci(s?: { i: number; dit: string }): void { const b = $('souci'); b.hidden = !s; if (!s) return; b.querySelector('span')!.textContent = s.dit; souciDe = s.i; b.querySelector('button')!.hidden = s.i < 0; souciT = 6; }

// --- L'essai : le coup part, la culasse court, l'étui saute, la cible se troue ---
/** Où en est le coup, et le rechargement : de 0 à 1, −1 au repos. */
let phase = -1, recharge = -1, appui = false, avantTir = 0, plein = 1, montee = 0, vus: P3[] = [], monteVers = 0;
const eclat = (() => { const f = new Forme(NEUVE); for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * Math.PI, b = a + 0.28, L = 0.055 + 0.035 * (k % 3); f.tendre([[[0, 0.006 * Math.sin(a), 0.006 * Math.cos(a)], [0, 0.006 * Math.sin(b), 0.006 * Math.cos(b)], [0, 0, 0]], [[L, L * 0.42 * Math.sin(a), L * 0.42 * Math.cos(a)]]], ORAGE_VIF[k % 3]); } return new Feuille(f, null, { ou: scene }); })();
const grain = new Feuille(new Forme(NEUVE).tourner([[-0.05, 0.0004], [0, 0.004], [0.012, 0.0008]], 0, 'orage', { n: 5 }), null, { ou: scene });
const ETUIS = Array.from({ length: 6 }, () => ({ f: new Feuille(new Forme(NEUVE).tourner([[-0.014, 0.005], [0.01, 0.005], [0.014, 0.004]], 0, 'laiton', { n: 6, ame: 0.8 }), null, { ou: scene }), p: new THREE.Vector3(), v: new THREE.Vector3(), t: 9 })); let prochain = 0;
for (const f of [eclat, grain, ...ETUIS.map((e) => e.f)]) f.groupe.visible = false;
const canon = () => Math.max(0, arme.pieces.findIndex((p) => p.nom.includes('canon')));
function bouche(): THREE.Vector3 { const b = boites[canon()]; return new THREE.Vector3(b.max.x, choix === 'barillet' ? 0.077 : choix === 'assaut' ? 0.068 : choix === 'pistolet' ? 0.069 : choix === 'mitraillette' ? 0.072 : choix === 'double' ? 0.068 : 0.071, choix === 'double' ? (avantTir % 2 ? -0.0122 : 0.0122) : 0); }
function tirer(): void {
  if (M.coincee && phase === 0.34) return souci(M.tirer().souci); if (phase >= 0 || recharge >= 0) return; avantTir = M.tires; const c = M.tirer(); plein = c.part ? 1 : 0; phase = 0; if (c.souci) souci(c.souci); else if (c.part) souci();
  if (c.part) { const v = M.verdict(), e = M.tir.ecart * v.ecart; for (const [, y, z] of gerbe({ ...M.tir, ecart: e }, 0, 0, M.tires)) vus.push([0, y * loin(), z * loin()]); vus = vus.slice(-60); trouer(); monteVers = Math.min(2.2, v.recul); }
  dire();
}
function recharger(): void { if (M.coincee) { M.recharger(); souci(); return dire(); } if (recharge >= 0 || phase >= 0) return; if (M.recharger()) { recharge = 0; souci(); } else souci(M.verdict().soucis[0]); dire(); }
/** Entre deux coups : ce que dure vraiment le geste, étiré quand on regarde au ralenti. */
const duree = () => (ralenti ? Math.max(2.2, M.tir.cadence * 4) : Math.max(M.tir.cadence, 0.1));
/** À quelle distance est la cible (m) : l'arme de près tire de près. */
const loin = () => (choix === 'double' ? 10 : 25);
function trouer(): void { $('cible').setAttribute('aria-label', `La cible, à ${loin()} mètres`); const R = [0.5, 0.375, 0.25, 0.125], C = ['#e9dcbb', '#9c4f2c', '#e9dcbb', '#9c4f2c']; $('cible').innerHTML = `<svg viewBox="-56 -56 112 112">${R.map((r, i) => `<circle r="${r * 100}" fill="${C[i]}"/>`).join('')}${vus.map(([, y, z]) => { const k = Math.min(1, 0.54 / (Math.hypot(y, z) || 1)); return `<circle cx="${(-z * k * 100).toFixed(1)}" cy="${(-y * k * 100).toFixed(1)}" r="2.6" fill="#17181c" stroke="#f6f1e6" stroke-width=".7"/>`; }).join('')}</svg>`; }
function vivre(dt: number): void {
  if (souciT > 0 && !M.coincee && (souciT -= dt) <= 0) souci();
  if (phase >= 0) {
    const a = phase, fin = plein ? 1 : 0.2; phase += dt / duree();
    if (plein && a < FEU && phase >= FEU) montee = monteVers; if (plein && a < 0.33 && phase >= 0.33 && !['barillet', 'double'].includes(choix)) ejecter();
    if (M.coincee && plein && phase > 0.34) phase = 0.34; else if (phase >= fin) { phase = -1; if (appui && plein && M.tir.rafale && !M.coincee) tirer(); }
  }
  if (!M.coincee && phase === 0.34) phase = 0.4; if (recharge >= 0 && (recharge += dt / 1.1) >= 1) recharge = -1;
  montee *= Math.exp(-dt * (ralenti ? 2.2 : 13)); const vf = plein > 0 && phase >= FEU && phase < 0.22; eclat.groupe.visible = vf; grain.groupe.visible = plein > 0 && phase >= FEU && phase < 0.6 && !(M.coincee && phase === 0.34); const B = bouche();
  if (vf) { eclat.groupe.position.copy(B); eclat.groupe.scale.setScalar(0.5 + (phase - FEU) * 11); eclat.groupe.rotation.x = avantTir * 1.7; } grain.groupe.position.copy(B).x += (phase - FEU) * 3.5;
  const te = ralenti ? dt / 9 : dt; for (const e of ETUIS) { e.t += te; e.f.groupe.visible = e.t < 1.6; if (!e.f.groupe.visible) continue; const sol = (cadre?.bas ?? -0.2) + 0.006; e.v.y -= 9.8 * te; e.p.addScaledVector(e.v, te); if (e.p.y < sol) { e.p.y = sol; e.v.y *= -0.3; e.v.x *= 0.6; e.v.z *= 0.6; } e.f.groupe.position.copy(e.p); if (e.p.y > sol + 0.002) e.f.groupe.rotation.set(0, e.t * 11, e.t * 17); }
}
function ejecter(): void { const e = ETUIS[prochain++ % ETUIS.length], x = { pistolet: 0.04, mitraillette: 0.115, assaut: 0.12, fusil: 0.06, precision: 0.06, barillet: 0, double: 0 }[choix]; e.t = 0; e.p.set(x, 0.09, 0.02); e.v.set(-0.25, 1.15, 0.75); }

const V = new THREE.Vector3(), Q = new THREE.Vector3(), AX = { x: new THREE.Vector3(1, 0, 0), z: new THREE.Vector3(0, 0, 1) };
/** Met une pièce où sa pose la veut, plus loin si elle est ôtée. */
function poser(g: THREE.Object3D, p: Pose, d: THREE.Vector3): void { const c = p.axe === 'z' ? V.set(p.c[0], p.c[1], 0) : V.set(0, p.c[0], p.c[1]); g.quaternion.setFromAxisAngle(AX[p.axe], p.a); g.position.copy(c).applyQuaternion(g.quaternion).negate().add(c).add(d); g.position.x += p.d[0] + p.s0 * (1 - p.s); g.position.y += p.d[1]; g.position.z += p.d[2]; g.scale.x = p.s; }
function image(dt: number): void {
  const suivre = (v: number) => 1 - Math.exp(-dt * v); vivre(dt);
  const [L, H] = [innerWidth, innerHeight], tan = Math.tan((camera.fov * Math.PI) / 360); camera.aspect = L / H;
  const vue = new THREE.Vector3(Math.sin(lacet) * Math.cos(tangage), Math.sin(tangage), Math.cos(lacet) * Math.cos(tangage)), droite = new THREE.Vector3(Math.cos(lacet), 0, -Math.sin(lacet)), haut = new THREE.Vector3().crossVectors(vue, droite);
  const Z = [Infinity, -Infinity, Infinity, -Infinity], coins: number[][] = [], tout = new THREE.Box3(), rangs = new Map<string, number>();
  arme.pieces.forEach((p, i) => {
    const but = M.posee[i] ? 0 : 1, rang = rangs.get(p.nom) ?? 0; rangs.set(p.nom, rang + 1); partie[i] += (but - partie[i]) * suivre(8); if (Math.abs(but - partie[i]) < 1e-3) partie[i] = but;
    // Le cadre vise où la pièce va : l'œil recule avant elle, sans à-coup.
    const g = feuilles[i].groupe, d = new THREE.Vector3(...p.ecart).multiplyScalar(partie[i]), b = boites[i].clone().translate(Q.set(...p.ecart).multiplyScalar(but)); tout.union(b);
    const pose = but || partie[i] ? REPOS : phase >= 0 && plein ? mouvement(choix, p.nom, phase, avantTir, rang) : phase >= 0 && p.nom.includes('détente') ? mouvement(choix, p.nom, phase * 5, avantTir) : phase >= 0 && p.nom === 'le chien' ? mouvement(choix, p.nom, Math.min(FEU, phase), avantTir, rang) : recharge >= 0 ? rechargement(choix, p.nom, recharge, M.tires) : mouvement(choix, p.nom, 0, M.tires, rang); if (!but) d.x -= 0.011 * montee; poser(g, pose, d); if (!but) g.position.y += 0.003 * montee;
    if (p.nom === 'les cartouches' && choix in PILES) { const P = PILES[choix as keyof typeof PILES], k = but || M.restent <= 0 && recharge >= 0 ? P.n : Math.min(P.n, M.restent), pas = (p.forme.facettes.length / P.n) * 3; for (const m of feuilles[i].groupe.children) (m as THREE.Mesh).geometry.setDrawRange(0, k * pas); if (!but && recharge < 0) { const u = P.n - k; g.position.x -= u * P.x; g.position.y -= u * P.y; } }
    const vers = travers && !but && ENVELOPPE.has(p.nom) && i !== seule ? 0.17 : 1; clair[i] += (vers - clair[i]) * suivre(7); const t = clair[i] < 0.985, m = feuilles[i].groupe.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; m.material.uniforms.alpha.value = t ? clair[i] : 1; if (m.material.transparent !== t) { m.material.transparent = t; m.material.depthWrite = !t; m.material.needsUpdate = true; m.renderOrder = t ? 3 : 1; }
    for (let s = 0; s < 8; s++) { Q.set(s & 1 ? b.max.x : b.min.x, s & 2 ? b.max.y : b.min.y, s & 4 ? b.max.z : b.min.z); const [x, y] = [Q.dot(droite), Q.dot(haut)]; coins.push([x, y, Q.dot(vue)]); Z[0] = Math.min(Z[0], x); Z[1] = Math.max(Z[1], x); Z[2] = Math.min(Z[2], y); Z[3] = Math.max(Z[3], y); }
  });
  // L'arme tient dans la place que laissent les commandes.
  const bas0 = H < 480, large0 = L > 700, [hautPris, basPris] = bas0 ? [56, 118] : [!large0 && (seule >= 0 || !$('finition').hidden) ? 375 : 96, essai && !large0 ? 290 : 150], libre = Math.max(120, H - hautPris - basPris), gauche = large0 ? (seule >= 0 ? 316 : essai ? (bas0 ? 110 : 150) : 0) : 0, droit = large0 ? (!$('finition').hidden ? 300 : essai ? (bas0 ? 70 : 170) : 0) : 0, large = (L - gauche - droit) / L, x = (droit - gauche) / 2, mx = (Z[0] + Z[1]) / 2, my = (Z[2] + Z[3]) / 2, mz = tout.getCenter(V).dot(vue), d = Math.max(0.3, ...coins.map(([x, y, z]) => z - mz + Math.max(Math.abs(x - mx) / (tan * camera.aspect * 0.93 * large), Math.abs(y - my) / (tan * (libre / H) * 0.96)))), c = droite.clone().multiplyScalar(mx).addScaledVector(haut, my).addScaledVector(vue, mz), bas = tout.min.y - 0.075;
  if (!cadre) cadre = { c, d, bas, x }; else { const k = suivre(5); cadre.c.lerp(c, k); cadre.d += (d - cadre.d) * k; cadre.bas += (bas - cadre.bas) * k; cadre.x += (x - cadre.x) * k; }
  camera.position.copy(cadre.c).addScaledVector(vue, cadre.d / zoom); camera.lookAt(cadre.c); camera.setViewOffset(L, H, cadre.x, (basPris - hautPris) / 2, L, H);
  table.groupe.position.y = cadre.bas; for (const f of [...feuilles, eclat, grain, ...ETUIS.map((e) => e.f)]) f.bas.value = cadre.bas - 0.009;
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
  // Toucher encore la même pièce l'ôte ou la remet : on démonte sans quitter l'arme des yeux.
  if (q >= 0 && q === seule) agir(); else montrer(q);
}
// --- Les commandes ---
const finir = () => { $('finition').hidden = true; $('b-finition').setAttribute('aria-expanded', 'false'); };
$('b-finition').addEventListener('click', () => { const f = $('finition'); f.hidden = !f.hidden; $('b-finition').setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) montrer(-1); });
/** Ôte la pièce choisie, la remet, ou montre celle qui gêne. */
function agir(): void { const i = seule, g = [...M.genes(i), ...M.supports(i)]; if (M.socle(i)) return; if (g.length) return montrer(g[0]); if (M.posee[i]) M.oter(i); else M.remettre(i); if (!M.coincee && phase === 0.34) phase = -1; souci(); montrer(i); dire(); }
$('p-oter').addEventListener('click', agir); $('p-nettoyer').addEventListener('click', () => { M.nettoyer(seule); dire(); montrer(seule); }); $('p-remplacer').addEventListener('click', () => { M.remplacer(seule); dire(); montrer(seule); });
$<HTMLInputElement>('ouvre').addEventListener('input', (e) => { M.demonter(+(e.target as HTMLInputElement).value); phase = -1; souci(); montrer(-1); dire(); });
function mode(m: 'monter' | 'essayer'): void { essai = m === 'essayer'; document.body.dataset.mode = m; $('m-monter').setAttribute('aria-pressed', String(!essai)); $('m-essayer').setAttribute('aria-pressed', String(essai)); appui = false; if (essai) { montrer(-1); trouer(); } finir(); }
$('m-monter').addEventListener('click', () => mode('monter')); $('m-essayer').addEventListener('click', () => mode('essayer'));
const bascule = (id: string, f: () => boolean) => $(id).addEventListener('click', () => $(id).setAttribute('aria-pressed', String(f()))); bascule('b-travers', () => (travers = !travers)); bascule('b-ralenti', () => (ralenti = !ralenti));
const gachette = $('b-tirer'); gachette.addEventListener('pointerdown', (e) => { gachette.setPointerCapture(e.pointerId); appui = true; tirer(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) gachette.addEventListener(n, () => { appui = false; }); gachette.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) tirer(); }); gachette.addEventListener('contextmenu', (e) => e.preventDefault());
$('b-recharger').addEventListener('click', recharger); $('souci').querySelector('button')!.addEventListener('click', () => { const i = souciDe; souci(); mode('monter'); montrer(i); });
addEventListener('keydown', (e) => { if (!essai || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); appui = true; tirer(); } else if (e.key === 'r') recharger(); }); addEventListener('keyup', (e) => { if (e.code === 'Space') appui = false; });
$<HTMLInputElement>('usure').addEventListener('input', (e) => { fin.usure = +(e.target as HTMLInputElement).value; M.vieillir(fin.usure); dire(); });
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
function prendre(n: NomDessin): void { choix = n; seule = -1; zoom = 1; souci(); monter(true); if (essai) trouer(); [...$('liste').children].forEach((b, i) => b.setAttribute('aria-pressed', String(DESSINES[i] === n))); $('liste').children[DESSINES.indexOf(n)].scrollIntoView({ block: 'nearest', inline: 'center' }); }
for (const n of DESSINES) { const b = document.createElement('button'), c = document.createElement('canvas'); b.type = 'button'; b.id = `a-${n}`; b.setAttribute('aria-label', assembler(n).nom); vignette(n, c); b.append(c); b.addEventListener('click', () => prendre(n)); $('liste').append(b); }
prendre('assaut');
let avant = performance.now(); const boucle = (t: number) => { image(Math.min(0.05, Math.max(0, t - avant) / 1000)); avant = t; requestAnimationFrame(boucle); }; requestAnimationFrame(boucle);
(window as unknown as { __armes: unknown }).__armes = { etat: () => ({ choix, ouvert: partie.filter((x) => x === 1).length, seule, nom: seule < 0 ? '' : M.noms[seule], zoom, lacet, pieces: arme.pieces.length, usure: fin.usure, metal: fin.metal, restent: M.restent, tires: M.tires, coincee: M.coincee, phase, trous: vus.length, clair: [...clair], posee: [...M.posee], sale: [...M.sale] }), regarder: (l: number, t: number) => { [lacet, tangage] = [l, t]; }, passer: (s: number) => { for (let i = 0; i < s * 40; i++) image(0.025); }, ou: (i: number) => { const p = boites[i].getCenter(new THREE.Vector3()).add(feuilles[i].groupe.position).project(camera); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; } };
