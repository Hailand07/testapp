// Rassemble des mouvements humains dans un fichier léger :
//  - captures de vraies personnes (base CMU, usage libre), transposées par captures.mjs : tout ce qu'on fait le plus ;
//  - 100STYLE (CC BY 4.0) et ACCAD (CC BY 3.0), pour les pas face au regard et pour ramper ;
//  - animations de Quaternius (CC0, par le dépôt Mesh2Motion/mesh2motion-app) pour le reste.
// Usage : node outils/mouvements.mjs <mesh2motion-app/static/assets/human> <cmu-mocap/data> <100STYLE .bvh> <ACCAD .bvh>
import { readFileSync, writeFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { transposeur } from './captures.mjs';

const [dossier, racine, styles, ohio] = process.argv.slice(2);
/** nom ici : [fichier, images par seconde, boucle, allure mesurée] */
const CLIPS = {
  bras_croises: ['idle-foldarms', 12, 1], genou: ['kneel', 20, 0], chute: ['freefall', 20, 1],
  brasse: ['swim-fwd', 24, 1], crawl: ['swim-2', 24, 1], surplace: ['swim-idle', 15, 1],
  flotte: ['levitate-idle', 12, 1], file: ['flying-forward', 12, 1], pouvoir_debut: ['spell-simple-enter', 24, 0], pouvoir: ['spell-simple-idle', 12, 1],
  poignarde: ['dagger-stab', 24, 0], pique: ['spear-thrust', 24, 0],
  // Au ras du sol, et la main qui cueille.
  cueille: ['farm-harvest', 20, 0], touche: ['hit-chest', 24, 0],
  refuse: ['reject', 20, 0], perplexe: ['confused', 20, 0], danse: ['dance-simple', 20, 1], applaudit: ['clapping', 24, 1], prie: ['pray', 12, 1],
  // Le feu et le bois : à genoux, les mains au sol ; poser devant soi ; abattre d'un bras.
  a_genoux: ['fixing-kneeling', 20, 0], nourrit: ['farm-plantseed', 20, 0], abat: ['chop-tree', 30, 0], bat: ['hammering', 30, 1],
  // L'arme en main : longue, à l'épaule ou en travers du corps ; courte, à deux mains ; celle que l'on prend dans son dos.
  arme_tient: ['rifle-idle', 12, 1], arme_marche: ['rifle-walk', 20, 1], arme_court: ['rifle-run', 24, 1], arme_tire: ['rifle-fire', 30, 0], arme_recharge: ['rifle-reload', 24, 0],
  poing_pret: ['pistol-idle-aim', 12, 1], poing_joue: ['pistol-idle', 12, 1], poing_recharge: ['pistol-reload-2', 30, 0], arme_sort: ['weapon-draw', 24, 0],
  // Le pistolet, tout le corps : marcher en visant, viser à plat ventre.
  poing_marche: ['pistol-walk', 20, 1], poing_ventre: ['pistol-prone', 12, 1],
  // Sur un siège : s'asseoir, y rester, se relever.
  siege_entre: ['sitting-enter', 24, 0], siege: ['sitting-idle', 12, 1], siege_sort: ['sitting-exit', 24, 0],
};
const DOIGTS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const OS = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'];
const PARENT = { pelvis: null, spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' };
for (const c of ['l', 'r']) {
  for (const [o, p] of [['clavicle', 'spine_03'], ['upperarm', 'clavicle'], ['lowerarm', 'upperarm'], ['hand', 'lowerarm'], ['thigh', 'pelvis'], ['calf', 'thigh'], ['foot', 'calf'], ['ball', 'foot']]) { OS.push(`${o}_${c}`); PARENT[`${o}_${c}`] = p.includes('spine') || p === 'pelvis' ? p : `${p}_${c}`; }
  for (const d of DOIGTS) for (const n of [1, 2, 3]) { OS.push(`${d}_0${n}_${c}`); PARENT[`${d}_0${n}_${c}`] = n > 1 ? `${d}_0${n - 1}_${c}` : `hand_${c}`; }
}
const charger = async (f) => { const b = readFileSync(`${dossier}/${f}`); return new Promise((ok, non) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', ok, non)); };
globalThis.self = globalThis;
const entier = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));

const sk = (await charger('skeleton.glb')).scene;
sk.updateMatrixWorld(true);
const monde = (scene) => {
  const m = {};
  for (const o of OS) { const n = scene.getObjectByName(o); const [p, q, s] = [new Vector3(), new Quaternion(), new Vector3()]; n.matrixWorld.decompose(p, q, s); m[o] = { p, q }; }
  return m;
};
const repos = monde(sk);
const HAUT = repos.pelvis.p.y;
const data = [];
let taille = 0;
const poser = (a) => { const i = taille; for (const v of a) data.push(entier(v)); taille += a.length; return i; };
const clips = {};
/** Garde une suite de poses : rotation de chaque os dans son parent, place du bassin (1 = sa hauteur debout). */
const garder = (nom, images, duree, boucle, meta = {}) => {
  const Q = OS.map(() => []), P = [];
  for (const { q: L, p } of images) { L.forEach((q, k) => { const v = Q[k], s = v.length && v.at(-4) * q.x + v.at(-3) * q.y + v.at(-2) * q.z + v.at(-1) * q.w < 0 ? -1 : 1; v.push(q.x * s, q.y * s, q.z * s, q.w * s); }); P.push(p.x / 2, p.y / 2, p.z / 2); }
  // Une piste qui ne bouge pas ne se garde qu'une fois.
  const os = Q.map((v) => { let e = 0; for (let i = 4; i < v.length; i++) e = Math.max(e, Math.abs(v[i] - v[i % 4])); return e < 0.004 ? -1 - poser(v.slice(0, 4)) : poser(v); });
  clips[nom] = { duree: +duree.toFixed(4), images: images.length, boucle, os, bassin: poser(P), ...meta };
};
const animation = async (f, ips) => {
  const a = (await charger(`animations/${f}.glb`)).animations[0];
  const pistes = a.tracks.map((t) => { const i = t.name.lastIndexOf('.'); return { n: sk.getObjectByName(t.name.slice(0, i)), c: t.name.slice(i + 1), f: t.createInterpolant() }; }).filter((t) => t.n);
  const N = Math.max(2, Math.round(a.duration * ips) + 1);
  return { duree: a.duration, images: Array.from({ length: N }, (_, i) => {
    for (const p of pistes) p.n[p.c].fromArray(p.f.evaluate((i / (N - 1)) * a.duration));
    sk.updateMatrixWorld(true);
    const m = monde(sk);
    return { q: OS.map((o) => (PARENT[o] ? m[PARENT[o]].q.clone().invert().multiply(m[o].q) : m[o].q.clone())), p: m.pelvis.p.clone().divideScalar(HAUT) };
  }) };
};
const main = (await animation('idle-subtle', 12)).images[0].q;
const transposer = transposeur({ racine, styles, ohio, OS, PARENT, repos, doigts: Object.fromEntries(OS.map((o, i) => [o, main[i]])) });
const capture = (nom, o) => { const c = transposer(o); garder(nom, c.images, c.duree, c.boucle, c.meta); return c; };
for (const [nom, [f, ips, boucle]] of Object.entries(CLIPS)) {
  const a = await animation(f, ips);
  // Cette course ne finit pas où elle commence : l'écart se répartit sur tout le tour.
  if (nom === 'arme_court') { const N = a.images.length - 1, [d, e] = [a.images[0], a.images[N]], R = d.q.map((q, k) => q.clone().multiply(e.q[k].clone().invert())), v = d.p.clone().sub(e.p); for (const r of R) if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w); a.images.forEach((im, i) => { im.q.forEach((q, k) => q.premultiply(new Quaternion().slerp(R[k], i / N))); im.p.addScaledVector(v, i / N); }); }
  garder(nom, a.images, a.duree, !!boucle); }


// Les poings fermés : en garde, puis le bras tendu devant.
{ const a = await animation('punch-cross', 30), n = a.images.length - 1; garder('poing', [a.images[0], a.images[Math.round(0.72 * n)]], 1, false); }

// --- Vraies personnes ---
// Dégainer : une personne filmée (« Pulling a Gun »), la main qui va à la hanche et en revient.
capture('degaine', { cmu: '139_05', de: 0.6, a: 1.25, ips: 30 });
capture('repos', { droit: { tout: 1 }, cmu: '77_02', de: 0.5, a: 7, boucle: 1, ips: 15 });
// Marcher et trottiner viennent de la même personne ; la course, d'un vrai sprint, un peu ouvert.
capture('marche', { cmu: '16_31', cycle: [0.9, 1.3], droit: { buste: 2 } });
capture('marche_f', { cmu: '12_01', cycle: [0.9, 1.35], droit: { buste: 1 } });
// Les bras équilibrent les jambes : ils passent devant le corps à chaque pas, au lieu de rester derrière.
capture('petite_course', { cmu: '16_35', cycle: [0.6, 0.85], course: 1, droit: { buste: 6 }, bras: [1.7, 14] });
capture('course', { cmu: '78_12', cycle: [0.42, 0.75], mini: 4, course: 1, ips: 40, droit: { buste: 12, tete: 2 }, ampleur: { thigh: 1.15, calf: 1.05 }, bras: [1.05, 24] });
// Face à ce qu'il regarde, dans toutes les directions : reculer et aller de côté, au pas et en courant (100STYLE). La gauche est la droite vue dans un miroir.
const G = -Math.PI / 2;
capture('pas_b', { cmu: 'Neutral_BW', de: 23.5, a: 26.4, cycle: [0.85, 1.5], cap: Math.PI, sens: 1, droit: { buste: 1 }, ampleur: { thigh: 1.25, calf: 1.1 } });
capture('course_b', { cmu: 'Neutral_BR', de: 10.6, a: 12.6, cycle: [0.45, 0.95], cap: Math.PI, sens: 1, course: 1, droit: { buste: 5 }, ampleur: { thigh: 1.35, calf: 1.15 }, bras: [1.4, 4] });
for (const [c, miroir] of [['d', 0], ['g', 1]]) {
  capture(`pas_${c}`, { cmu: 'Neutral_SW', de: 24.3, a: 27.8, cycle: [0.8, 1.6], cap: G, sens: 1, cote: 1, miroir, droit: { buste: 1 } });
  capture(`course_${c}`, { cmu: 'Neutral_SR', de: 39, a: 41.4, cycle: [0.45, 0.95], cap: G, sens: 1, cote: 1, course: 1, miroir, droit: { buste: 3 } });
}
// Baissé, aux aguets : la même personne, ramassée sur ses jambes, le regard devant. On la descend encore : ses pieds restent où elle les a posés.
const BAS = { sens: 1, baisse: 0.68 };
capture('bas_pas', { cmu: 'Crouched_FW', de: 10.4, a: 14.2, cycle: [0.8, 1.5], ...BAS });
capture('bas_vite', { cmu: 'Crouched_FR', de: 7.8, a: 10.2, cycle: [0.45, 1], ...BAS });
capture('bas_b', { cmu: 'Crouched_BR', de: 62.2, a: 64.2, cycle: [0.45, 1.2], cap: Math.PI, ...BAS });
for (const [c, miroir] of [['d', 0], ['g', 1]]) capture(`bas_${c}`, { cmu: 'Crouched_SR', de: 33.6, a: 36.6, cycle: [0.45, 1.1], cap: G, cote: 1, miroir, ...BAS });
// À l'arrêt, il tient sa garde : un pied devant, l'autre prêt à pousser. Son souffle et ses petits gestes viennent de la même personne, immobile et baissée.
{
  const V = transposer({ cmu: 'Crouched_FR', de: 7.8, a: 10.2, cycle: [0.45, 1], ...BAS }), pose = V.images[Math.round(0.47 * (V.N - 1))];
  const I = transposer({ cmu: 'Crouched_ID', de: 10, a: 19, boucle: 1, ips: 12, ...BAS });
  const m = OS.map((_, i) => { const m = new Quaternion(0, 0, 0, 0); for (const { q } of I.images) { const g = q[i].dot(I.images[0].q[i]) < 0 ? -1 : 1; m.set(m.x + g * q[i].x, m.y + g * q[i].y, m.z + g * q[i].z, m.w + g * q[i].w); } return m.normalize().invert(); });
  garder('bas', I.images.map(({ q }) => ({ q: q.map((x, i) => (/pelvis|thigh|calf|foot|ball/.test(OS[i]) ? pose.q[i].clone() : pose.q[i].clone().multiply(m[i]).multiply(x))), p: pose.p.clone() })), I.duree, true);
}
// À plat ventre : de vraies personnes qui rampent (ACCAD). Un avant-bras se plante et tire, le genou d'en face pousse, le corps roule par-dessus.
const R = { rampe: 1, ips: 24 };
const DEVANT = { cmu: 'Male2_A11_Crawl', de: 4, a: 10.4, cycle: [1.5, 2.3], calme: 0.6, ...R };
capture('rampe', DEVANT);
// De côté, le corps garde sa direction : le même rythme, les mêmes appuis, portés sur le flanc.
capture('rampe_g', { ...DEVANT, lateral: 0.55 }); capture('rampe_d', { ...DEVANT, lateral: -0.55 });
capture('rampe_b', { cmu: 'Male2_A12_CrawlBackwards', de: 1.5, a: 14.5, cycle: [1.5, 3.2], mini: 0.2, cap: Math.PI, calme: 0.6, ...R });
// S'asseoir, s'allonger, s'étendre : trois prises mises bout à bout, là où elles se ressemblent.
const bout = (A, B, n) => {
  const d = A.images.at(-n).p.clone().sub(B.images[0].p).setY(0), k0 = A.images.length - n;
  const images = A.images.slice(0, k0);
  B.images.forEach(({ q, p }, i) => { const P = p.clone().add(d), x = i < n && A.images[k0 + i], k = (i + 1) / (n + 1), f = k * k * (3 - 2 * k); images.push(x ? { q: x.q.map((v, j) => v.clone().slerp(q[j], f)), p: x.p.clone().lerp(P, f) } : { q, p: P }); });
  return { images, duree: A.duree + B.duree - (n - 1) / 30 };
};
// Elle s'y met et s'en relève par les mains, une jambe après l'autre ; allongée, elle tient sur ses avant-bras, le regard devant.
{
  const T = (cmu, de, a, axe, o) => transposer({ cmu, de, a, axe, face: axe === de ? a : de, ...R, ...o });
  // Descendre, c'est une pompe : les mains portent, les coudes plient ; puis elle avance ses avant-bras l'un après l'autre.
  const d = bout(T('Female1_A08_CrouchToLie', 1.68, 3.75, 3.75, { mains: 1, ips: 30 }), T('Female1_A09_LieT2', 2.55, 4.4, 4.4, { mains: 1, ips: 30, vite: 1.4 }), 8);
  const l = T('Female1_A10_LieToCrouch', 0.95, 3.1, 0.95, { mains: 1 }), v = T('Female1_A09_LieT2', 4.4, 7.7, 5, { boucle: 1, ips: 10 });
  // Les mains et les pieds restent où ils sont posés : c'est le bassin qui voyage. On garde ce chemin à part, le corps le parcourt vraiment.
  for (const [n, c, z0] of [['sol', d, d.images[0].p.z], ['sol_haut', l, l.images.at(-1).p.z]]) garder(n, c.images.map(({ q, p }) => ({ q, p: new Vector3(p.x, p.y, 0) })), c.duree, false, { courbe: c.images.map(({ p }) => +(p.z - z0).toFixed(3)) });
  garder('ventre', v.images, v.duree, true);
}
const S0 = transposer({ cmu: '114_16', de: 2.3, a: 4.75, vite: 1.25 });
const S1 = bout(S0, transposer({ siege: [[6, 6.75]], cmu: '114_16', de: 5.35, a: 6.9, vite: 1.25, tour: 6.5 }), 14);
const S2 = transposer({ siege: [], cmu: '114_11', de: 4.3, a: 8.6, vite: 1.5, tour: 9 });
const S3 = transposer({ siege: [], cmu: '140_08', de: 0.3, a: 1.1, vite: 0.6, tour: 5.7 });
const D1 = bout(S1, S2, 16), D2 = bout(D1, S3, 34);
const sit = S1.images.length - 9;
garder('descend', D2.images, D2.duree, false, { assis: +(sit / (D2.images.length - 1)).toFixed(4), recul: +D2.images[sit].p.z.toFixed(4) });
const [A, L] = [D2.images[sit].p.clone().setY(0), D2.images.at(-1).p.clone().setY(0)];
garder('couche', D2.images.slice(-6), 0.2, false);
capture('releve', { siege: [null, [3.2, 4]], cmu: '140_08', de: 0.7, a: 5.75, vite: 1.25, face: 5.75, marques: { assis: 2.95 }, ancres: [[0.7, L], [2.95, A], [5.75, new Vector3()]] });
capture('assis', { siege: [], cmu: '82_05', de: 8, a: 18, boucle: 1, ips: 10, ancres: [[8, A], [18, A]] });
capture('saut', { cmu: '16_04', de: 0.8, a: 2.6, air: 1, ips: 40, droit: { t: 0.3 } });
capture('saut_course', { cmu: '127_21', de: 0.2, a: 1.3, air: 1, lance: 1, ips: 40 });
capture('ramasse', { cmu: '137_27', de: 5.05, a: 7.1, droit: { t: 5.05 } });
capture('lance', { cmu: '113_24', de: 2.2, a: 3.8 });
// Tirer à l'arc : il prend la flèche dans son dos, l'encoche, tend, lâche.
capture('arc', { cmu: '79_86', de: 1, a: 5.1, droit: { t: 0.3 }, face: 1 });
capture('coup_d', { droit: { buste: 6 }, cmu: '143_23', de: 0.9, a: 1.6, ips: 40 });
capture('coup_g', { droit: { buste: 6 }, cmu: '143_23', de: 3.1, a: 3.9, ips: 40 });
capture('garde', { droit: { buste: 6 }, cmu: '143_23', de: 0.95, a: 1.05 });
// Boiter : une vraie démarche blessée à droite, que l'on ne rend pas symétrique, vue dans un miroir (notre plaie est à gauche).
capture('boite', { cmu: '77_19', cycle: [0.8, 2.2], boite: 1, miroir: 1 });
capture('froid', { cmu: '79_68', de: 2.7, a: 7.9, boucle: 1, ips: 20, droit: { t: 0.3 } });
capture('mange', { cmu: '79_15', de: 0.6, a: 6.4, ips: 20 });
// Tailler la pierre : la main droite frappe et coupe contre la gauche (il tranche du pain). Nouer : les deux mains se croisent devant la poitrine.
capture('taille', { cmu: '79_09', de: 0.4, a: 5, ips: 24 });
capture('noue', { cmu: '80_02', de: 0.6, a: 6, ips: 24 });
// Creuser : il lève la masse à deux mains au-dessus de sa tête et l'abat (il fend du bois).
capture('pioche', { cmu: '80_71', de: 5.35, a: 6.5, ips: 40, droit: { t: 5.4 } });
// Pétrir : ses deux mains poussent, tournent et ramènent la pâte devant lui.
capture('petrit', { cmu: '79_14', de: 0.2, a: 5.2, ips: 24, droit: { t: 0.02 } });
// Se retourner sur place : un quart de tour, puis un demi-tour, de chaque côté (l'autre est le même, vu dans un miroir). S'arrêter net en pleine course.
for (const [c, miroir] of [['g', 0], ['d', 1]]) capture(`quart_${c}`, { cmu: '69_17', de: 0.85, a: 2.3, pivote: 1, aplomb: { buste: 1 }, miroir });
for (const [c, miroir] of [['d', 0], ['g', 1]]) capture(`demi_${c}`, { cmu: '36_02', de: 2.8, a: 4.75, pivote: 1, aplomb: { buste: 1 }, miroir });
for (const [c, miroir] of [['g', 0], ['d', 1]]) capture(`freine_${c}`, { cmu: '16_57', de: 0.3, a: 2.1, face: 2.1, arret: 1, miroir });
capture('salue', { cmu: '113_27', droit: {} });
const tete = { os: OS, parent: OS.map((o) => (PARENT[o] ? OS.indexOf(PARENT[o]) : -1)), haut: HAUT, repos: OS.map((o) => [...repos[o].p.toArray(), ...repos[o].q.toArray()].map((v) => +v.toFixed(5))), clips };
let j = JSON.stringify(tete);
j += ' '.repeat((4 - (Buffer.byteLength(j) % 4)) % 4);
const n = Buffer.alloc(4); n.writeUInt32LE(Buffer.byteLength(j));
writeFileSync(new URL('../public/corps/mouvements.bin', import.meta.url), Buffer.concat([n, Buffer.from(j), Buffer.from(Int16Array.from(data).buffer)]));
for (const [k, c] of Object.entries(clips)) console.log(k, c.duree, 's', Object.entries(c).filter(([n]) => ['vitesse', 'phase', 'depart', 'arrivee', 'hauteur', 'assis'].includes(n)).flat().join(' '));
console.log((taille * 2 / 1024).toFixed(0), 'Ko,', Object.keys(clips).length, 'mouvements');
