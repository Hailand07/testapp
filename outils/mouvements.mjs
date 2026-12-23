// Recopie des mouvements humains (Quaternius, CC0, par le dépôt Mesh2Motion/mesh2motion-app) dans un fichier léger.
// Usage : node outils/mouvements.mjs <mesh2motion-app/static/assets/human>
import { readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const dossier = process.argv[2];
/** nom ici : [fichier, images par seconde, boucle, allure mesurée] */
const CLIPS = {
  repos: ['idle-subtle', 12, 1], bras_croises: ['idle-foldarms', 12, 1],
  marche: ['walk-relaxed', 24, 1, 1], marche_f: ['walk-female', 24, 1, 1], petite_course: ['jog', 30, 1, 1], course: ['sprint', 30, 1, 1], course_f: ['run-female', 30, 1, 1],
  recule: ['walk-backwards', 24, 1, -1], gauche: ['strafe-left', 24, 1, 2], droite: ['strafe-right', 24, 1, -2], 
  accroupi: ['crouch-idle', 12, 1], marche_accroupi: ['crouch-walk', 24, 1, 1],
  assis: ['sit-ground-idle', 12, 1], tailleur: ['meditate', 12, 1], couche: ['sleeping', 10, 1], releve: ['laytoidle', 24, 0], genou: ['kneel', 20, 0], 
  saut: ['jump-start', 30, 0], en_air: ['jump-air', 15, 1], arrivee: ['jump-land', 30, 0], saut_course: ['jump-running', 20, 1], chute: ['freefall', 20, 1],
  ramasse: ['pick-up', 24, 0], lance: ['overhandthrow', 30, 0], coup_d: ['punch-cross', 30, 0], coup_g: ['punch-jab', 30, 0], garde: ['fighting-idle', 12, 1], 
  brasse: ['swim-fwd', 24, 1], crawl: ['swim-2', 24, 1], surplace: ['swim-idle', 15, 1],
  flotte: ['levitate-idle', 12, 1], file: ['flying-forward', 12, 1], pouvoir_debut: ['spell-simple-enter', 24, 0], pouvoir: ['spell-simple-idle', 12, 1],
  tombe: ['death-d', 24, 0], refuse: ['reject', 20, 0], perplexe: ['confused', 20, 0], salue: ['greeting', 24, 0], danse: ['dance-simple', 20, 1], applaudit: ['clapping', 24, 1], prie: ['pray', 12, 1],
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
for (const [nom, [f, ips, boucle, allure]] of Object.entries(CLIPS)) {
  const g = await charger(`animations/${f}.glb`);
  const a = g.animations[0];
  const pistes = a.tracks.map((t) => { const i = t.name.lastIndexOf('.'); return { n: sk.getObjectByName(t.name.slice(0, i)), c: t.name.slice(i + 1), f: t.createInterpolant() }; }).filter((t) => t.n);
  const N = Math.max(2, Math.round(a.duration * ips) + 1);
  const Q = OS.map(() => []), P = [], pieds = [];
  for (let i = 0; i < N; i++) {
    const t = (i / (N - 1)) * a.duration;
    for (const p of pistes) p.n[p.c].fromArray(p.f.evaluate(t));
    sk.updateMatrixWorld(true);
    const m = monde(sk);
    OS.forEach((o, k) => {
      const q = PARENT[o] ? m[PARENT[o]].q.clone().invert().multiply(m[o].q) : m[o].q.clone();
      const v = Q[k];
      if (i && v[v.length - 4] * q.x + v[v.length - 3] * q.y + v[v.length - 2] * q.z + v[v.length - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      v.push(q.x, q.y, q.z, q.w);
    });
    const b = m.pelvis.p;
    P.push(b.x / HAUT / 2, b.y / HAUT / 2, b.z / HAUT / 2);
    pieds.push([m.ball_l.p.clone(), m.ball_r.p.clone()]);
  }
  // Une piste qui ne bouge pas ne se garde qu'une fois.
  const os = Q.map((v) => { let e = 0; for (let i = 4; i < v.length; i++) e = Math.max(e, Math.abs(v[i] - v[i % 4])); return e < 0.004 ? -1 - poser(v.slice(0, 4)) : poser(v); });
  const c = { duree: +a.duration.toFixed(4), images: N, boucle: !!boucle, os, bassin: poser(P) };
  if (allure) {
    // Vitesse du sol sous le pied posé : ce qu'il faut avancer pour qu'il ne glisse pas.
    const v = [], axe = Math.abs(allure) === 2 ? 'x' : 'z';
    const bas = Math.min(...pieds.flat().map((p) => p.y));
    for (let i = 1; i < N; i++) for (const k of [0, 1]) if (pieds[i][k].y < bas + 0.025 && pieds[i - 1][k].y < bas + 0.025) v.push(-(pieds[i][k][axe] - pieds[i - 1][k][axe]) * (N - 1) / a.duration);
    v.sort((x, y) => x - y);
    c.vitesse = +(v[Math.floor(v.length / 2)] / HAUT).toFixed(4);
  }
  // Instant du talon gauche : pour accorder deux allures avant de les mêler.
  if (allure) { let [m, j] = [-9, 0]; pieds.forEach(([l], i) => { if (i < N - 1 && l.z > m) { m = l.z; j = i; } }); c.phase = +(j / (N - 1)).toFixed(4); }
  clips[nom] = c;
}
const tete = { os: OS, parent: OS.map((o) => (PARENT[o] ? OS.indexOf(PARENT[o]) : -1)), haut: HAUT, repos: OS.map((o) => [...repos[o].p.toArray(), ...repos[o].q.toArray()].map((v) => +v.toFixed(5))), clips };
let j = JSON.stringify(tete);
j += ' '.repeat((4 - (Buffer.byteLength(j) % 4)) % 4);
const n = Buffer.alloc(4); n.writeUInt32LE(Buffer.byteLength(j));
writeFileSync(new URL('../public/corps/mouvements.bin', import.meta.url), Buffer.concat([n, Buffer.from(j), Buffer.from(Int16Array.from(data).buffer)]));
for (const [k, c] of Object.entries(clips)) if (c.vitesse) console.log(k, c.duree, 's', c.vitesse, 'phase', c.phase);
console.log((taille * 2 / 1024).toFixed(0), 'Ko,', Object.keys(clips).length, 'mouvements');
void Matrix4;
