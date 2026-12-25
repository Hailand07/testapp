/**
 * Calcule comment chaque corps empoigne chaque arme courte (voir `saisie.ts`) et l'écrit dans src/style/prises.json.
 * Usage : npx rolldown outils/prises.ts --file <dossier>/prises.mjs --platform node && node <dossier>/prises.mjs [corps,corps] [arme,arme]
 * Où vont les mains : les photos et les figures du manuel de tir au pistolet FM 3-23.35 (domaine public). Le reste est trouvé par le contact.
 * À relancer si le dessin d'une arme courte ou une main change (`outils/corps.py`).
 */
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { assembler, NEUVE } from '../src/style/arsenal';
import { glissee } from '../src/style/mecanisme';
import { PUITS, RESTE_DEHORS } from '../src/style/recharge';
import { Gestes } from '../src/style/gestes';
import { ONGLE, ouvrir, ouvrirAutre, ouvrirLisses, type Corps } from '../src/style/squelette';
import { Champ, DOIGTS, facettes, osDe, Saisie, type Cote, type MainPlate, type Pose } from './saisie';

const lire = (f: string): ArrayBuffer => { const b = readFileSync(`public/corps/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const H = ouvrir(lire('mouvements.bin'), lire('corps.bin'), lire('maniement.bin')); ouvrirLisses(H, lire('corps-lisse.bin')); ouvrirAutre(H, lire('barbu.bin'));
/** Tous les corps ; ceux de peau fine sont à part. */
const TOUS: [string, Corps][] = [...Object.values(H.corps).map((c): [string, Corps] => [c.nom, c]), ...Object.values(H.lisses!).map((c): [string, Corps] => [`${c.nom} lisse`, c]), ...Object.values(H.autres!).map((c): [string, Corps] => [`${c.nom} lisse`, c])];
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** La vraie main de ce corps, à plat, le poignet à l'origine. */
export function mainDe(c: Corps, s: Cote): MainPlate {
  const M = new Gestes(H.mv, c).maintien, os = H.mv.os; M.courte.aPlat(c);
  const noms = [`hand_${s}`, ...DOIGTS.flatMap((d) => [1, 2, 3].map((k) => `${d}_0${k}_${s}`))], rang = new Map(noms.map((n, i) => [os.indexOf(n), i])), o = M.place(c, noms[0]), J = noms.map((n) => M.place(c, n).sub(o));
  const p = c.sommets(c.patron(() => 0)), ici = new Map<number, number>(), P: Vector3[] = [], W: [number, number][][] = [];
  for (let i = 0; i < c.peau; i++) { const t = c.tenu(i); if (t.reduce((x, [b, w]) => x + (rang.has(b) ? w : 0), 0) < 0.5) continue; const m = new Map<number, number>(); for (const [b, w] of t) m.set(rang.get(b) ?? 0, (m.get(rang.get(b) ?? 0) ?? 0) + w); ici.set(i, P.length); P.push(V(...p.points[i]).sub(o)); W.push([...m]); }
  const T: MainPlate['T'] = [], ongle: boolean[] = [], N = P.map(() => V(0, 0, 0));
  for (let f = 0; f < c.facettes; f++) { const t = [0, 1, 2].map((k) => ici.get(p.facettes[f] ? [p.facettes[f].a, p.facettes[f].b, p.facettes[f].c][k] : -1)); if (t.some((x) => x === undefined)) continue; const [a, b, d] = t as number[]; T.push([a, b, d]); ongle.push(c.genres[f] === ONGLE); const n = P[b].clone().sub(P[a]).cross(P[d].clone().sub(P[a])); for (const x of [a, b, d]) N[x].add(n); } for (const n of N) n.normalize();
  const bout = DOIGTS.map((_, d) => { const a = J[osDe(d, 2)], u = a.clone().sub(J[osDe(d, 1)]).normalize(); let l = 0; P.forEach((x, i) => { if (W[i].some(([b, w]) => b === osDe(d, 2) && w > 0.5)) l = Math.max(l, x.clone().sub(a).dot(u)); }); return a.clone().addScaledVector(u, l); });
  return { cote: s, P, N, W, T, ongle, J, bout, r: noms.map((n) => c.grosseur(n)) };
}
/** L'arme, solide : ses vraies facettes, sans ce qui est enfermé dedans. `ouverte` : culasse en arrière ; `sauf` : une pièce en moins ; `rien` : seulement elle ; `de` : tout décalé. */
const DEDANS = new Set(['les cartouches', 'le ressort', 'l’axe']);
type Boite = readonly [Vector3, Vector3];
const BOITE: Boite = [V(-0.1, -0.11, -0.075), V(0.12, 0.11, 0.075)], LARGE: Boite = [V(-0.19, -0.16, -0.075), V(0.09, 0.13, 0.075)];
export function solide(n: 'pistolet' | 'barillet', o: { ouverte?: boolean; garde?: (nom: string) => boolean; de?: Vector3; boite?: Boite } = {}): Champ {
  const C = new Champ(...(o.boite ?? BOITE)), z = V(0, 0, 1);
  for (const p of assembler(n, NEUVE).pieces) {
    if (DEDANS.has(p.nom) || (o.garde && !o.garde(p.nom))) continue; const g = o.ouverte ? glissee(p.nom, 1) : null, c = g ? V(g.c[0], g.c[1], 0) : V(0, 0, 0);
    C.ajouter(p.forme.points.map((x) => { const y = V(x[0], x[1], x[2]); if (g) y.sub(c).applyAxisAngle(z, g.axe === 'z' ? g.a : 0).add(c).add(V(...g.d)); if (o.de) y.add(o.de); return y.toArray(); }), facettes(p.forme));
  }
  return C.unir();
}

const LIEUX = {
  pistolet: { fourche: V(-0.045, 0.026, 0), majeur: -0.0215, detente: V(0.0505, 0.013, 0.001), long: V(0.09, 0.037, 0.0118), pouceR: V(0.03, 0.05, -0.021), pouceL: V(0.082, 0.036, -0.02), indexL: V(0.046, -0.02, -0.012), baseL: V(0.022, 0.014, -0.034), piqueR: 0.26, piqueL: 0.5 },
  barillet: { fourche: V(-0.044, 0.038, 0), majeur: -0.024, detente: V(0.0425, 0.011, 0.001), long: V(0.075, 0.034, 0.0105), pouceR: V(0.012, 0.047, -0.019), pouceL: V(0.055, 0.032, -0.02), indexL: V(0.038, -0.023, -0.012), baseL: V(0.008, 0.012, -0.034), piqueR: 0.26, piqueL: 0.5 },
};
const autour = (a: Vector3, x: number) => new Quaternion().setFromAxisAngle(a, x);
/** La main dressée, pouce en haut, paume contre la crosse, les doigts vers l'avant ; `pique` : penchée vers l'avant ; `ouvre` : écartée du canon. */
export const dressee = (s: Cote, pique: number, ouvre = 0): Quaternion => { const g = s === 'r' ? 1 : -1; return autour(V(0, 1, 0), -g * ouvre).multiply(autour(V(0, 0, 1), -pique)).multiply(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(V(0, 1, 0), V(0, 0, g), V(g, 0, 0)))); };
/** Le sommet de la peau le plus proche d'un endroit de la main à plat. */
const peauPres = (M: MainPlate, p: Vector3, ok: (os: number, i: number) => boolean): [number, Vector3] => { let b = 0, d = 9; M.P.forEach((x, i) => { const o = M.W[i].reduce((a, c) => (c[1] > a[1] ? c : a))[0]; if (ok(o, i) && x.distanceTo(p) < d) { d = x.distanceTo(p); b = i; } }); return [M.W[b].reduce((a, c) => (c[1] > a[1] ? c : a))[0], M.P[b].clone()]; };
const pulpe = (S: Saisie, d: number): [number, Vector3] => { const M = S.M, m = M.J[osDe(d, 2)].clone().lerp(M.bout[d], 0.55), v = d ? V(0, -1, 0) : S.volaire; return peauPres(M, m.addScaledVector(v, 0.02), (o) => o === osDe(d, 2)); };

/** On part de trois mains différentes, on garde celle qui tient le mieux. */
const meilleure = <T extends { note: number }>(f: (k: number) => T): T => [0, 1, 2, 3, 4, 5].map(f).reduce((a, b) => (b.note < a.note ? b : a));
/** Une prise déjà trouvée, d'où partent les plus petites mains. */
const BONNE_PLACE = { p: V(-0.088, -0.0295, 0.0247), q: new Quaternion(0.4433, 0.423, 0.5616, 0.556).normalize() }, BONNE = { thumb: [-40, -9, -30, 15, 29], index: [-8, 34, 12, 0], middle: [-14, 44, 54, 24], ring: [-12, 49, 42, 29], pinky: [11, 57, 15, 22] };
const DOIGTS_R: [number, number][] = [2, 3, 4].flatMap((d) => [[osDe(d, 0), 0.5], [osDe(d, 1), 0.8], [osDe(d, 2), 0.8]] as [number, number][]);
export function prises(c: Corps, n: 'pistolet' | 'barillet', arme: Champ) {
  const L = LIEUX[n], R = new Saisie(mainDe(c, 'r')), G = new Saisie(mainDe(c, 'l'));
  const droite = (doigt: 'detente' | 'long', deja?: ReturnType<Saisie['resoudre']>) => {
    const M = R.M, fourche = peauPres(M, M.J[osDe(0, 1)].clone().lerp(M.J[osDe(1, 0)], 0.5).add(V(0.006, 0, 0)), (o) => o < osDe(0, 2)), [ip, pp] = pulpe(R, 1), q = dressee('r', L.piqueR, 0.12);
    const bon = (k: number) => doigt === 'detente' && (k === 1 || k === 2);
    return meilleure((k) => R.resoudre({ champ: arme, depart: q, tourne: bon(k) ? BONNE_PLACE.q : deja && k > 2 ? deja.pose.q[0] : undefined, ou: bon(k) ? BONNE_PLACE.p.clone().add(V(0, 0, 0.008 * (k - 1))) : deja && k > 2 ? deja.pose.p.clone().add(V(0, 0, 0.012 * (k - 3))) : L.fourche.clone().sub(fourche[1].clone().applyQuaternion(q)).add(V(-0.004 - 0.008 * (k % 2), 0, 0.02 + 0.008 * (k >> 1))), plis: doigt === 'detente' ? { ...(k === 3 ? deja?.plis : k > 3 || bon(k) ? BONNE : { thumb: BONNE.thumb }), ...(k > 3 || bon(k) ? {} : { index: [[5, -5, 70, 40], [0, 10, 50, 30], [0, 25, 35, 20]][k % 3] }) } : { index: [[0, 12, 8, 4], [5, 0, 15, 8], [0, 25, 5, 0]][k % 3] },
      touche: [[0, 0.5], ...DOIGTS_R, [osDe(0, 2), 0.4]], serres: [[2, 3], [3, 4]], droite: 14,
      mene: [[fourche[0], fourche[1], L.fourche, [1, 1, 0.8]], [osDe(2, 1), M.J[osDe(2, 1)], V(0, L.majeur, 0), [0, 0.6, 0]], [ip, pp, L[doigt], doigt === 'detente' ? [2, 2, 1.5] : [0.3, 1, 1]], ...(doigt === 'detente' ? [[osDe(1, 2), M.bout[1], L.detente.clone().add(V(0.004, 0, -0.012)), [1, 1, 1]], [osDe(1, 1), M.J[osDe(1, 1)], L.detente.clone().add(V(-0.02, 0.004, 0.031)), [0.4, 0.4, 0.6]]] as [number, Vector3, Vector3, [number, number, number]][] : []), [osDe(0, 2), M.bout[0], L.pouceR.clone().setX(Math.min(L.pouceR.x, L.fourche.x + 0.95 * (M.J[osDe(0, 1)].distanceTo(M.J[osDe(0, 2)]) + M.J[osDe(0, 2)].distanceTo(M.bout[0])))), [1, 0.7, 0.3]]] }));
  };
  const r = droite('detente', droite('long')), peau = R.peau(r.pose), main = new Champ(BOITE[0], BOITE[1]).ajouter(peau.map((p) => p.toArray()), R.M.T, false), M = G.M, q = dressee('l', L.piqueL, 0), plein = arme.avec(main), but = L.indexL, ou = but.clone().add(V(-0.045, 0.004, -0.028)).sub(M.J[osDe(1, 0)].clone().applyQuaternion(q));
  const l = meilleure((k) => { const f = [[0, 35, 55, 30], [0, 60, 45, 25], [0, 20, 40, 20]][k % 3]; return G.resoudre({ champ: plein, depart: q, ou: ou.clone().add(V(0.005 * (k % 3), 0, -0.006 * k)), plis: { index: f, middle: f, ring: f, pinky: f }, touche: [[0, 0.5], ...[1, 2, 3, 4].flatMap((d) => [[osDe(d, 0), 0.5], [osDe(d, 1), 0.8], [osDe(d, 2), 0.8]] as [number, number][]), [osDe(0, 1), 0.3], [osDe(0, 2), 0.6]], serres: [[1, 2], [2, 3], [3, 4]], droite: 14,
    mene: [[osDe(1, 1), M.J[osDe(1, 1)], but, [0.35, 0.6, 0.2]], [osDe(0, 1), M.J[osDe(0, 1)], L.baseL, [0.2, 0.7, 0.2]], [osDe(0, 2), M.bout[0], L.pouceL, [0.5, 0.7, 0.4]]] }); });
  // L'index tendu le long de la carcasse : lui seul bouge, le reste de la main garde sa prise.
  const [ip, pp] = pulpe(R, 1), t = meilleure((k) => R.resoudre({ champ: arme, depart: r.pose.q[0], ou: r.pose.p, plis: { ...r.plis, index: [[0, 12, 8, 4], [5, 0, 15, 8], [0, 25, 5, 0], [12, 10, 5, 0], [14, 25, 5, 0], [14, 0, 5, 0]][k] }, seul: 'index', touche: [], serres: [], mene: [[ip, pp, L.long, [0.3, 1, 1]]] }));
  const note = (S: Saisie, p: Pose, C: Champ) => { const d = S.peau(p).map((x) => C.lire(x)), i = d.indexOf(Math.min(...d)), o = S.M.W[i].reduce((a, b) => (b[1] > a[1] ? b : a))[0]; return `entre de ${(-d[i] * 1000).toFixed(1)} mm (${o ? DOIGTS[Math.floor((o - 1) / 3)] + (((o - 1) % 3) + 1) : 'paume'})`; };
  console.log(c.nom, n, '| droite', note(R, r.pose, arme), JSON.stringify(r.plis), '| tendu', note(R, t.pose, arme), JSON.stringify(t.plis.index), '| gauche', note(G, l.pose, plein), JSON.stringify(l.plis), [r.note, t.note, l.note].map((x) => x.toFixed(0)).join(' '));
  const tout: Record<string, Pose> = { r: r.pose, t: t.pose, l: l.pose }; if (n === 'pistolet') Object.assign(tout, recharge(c, G, R.M.T, peau, note)); return tout;
}
/** Une main vue par ses axes : où pointent les doigts, où regarde son dos (main gauche). */
const tournee = (doigts: Vector3, dos: Vector3): Quaternion => { const F = doigts.clone().normalize(), B = dos.clone().addScaledVector(F, -dos.dot(F)).normalize(), z = F.clone().negate(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(B.clone().cross(z), B, z)); };
/** Les trois autres prises de la main gauche : le chargeur neuf entre les doigts, la paume qui le pousse au fond, la culasse saisie par-dessus. Jamais dans l'arme, ni dans la main droite. */
function recharge(c: Corps, G: Saisie, T: MainPlate['T'], peau: Vector3[], note: (S: Saisie, p: Pose, C: Champ) => string): Record<'c' | 'p' | 's', Pose> {
  const M = G.M, haut = PUITS.clone().multiplyScalar(-RESTE_DEHORS), main = (de = V(0, 0, 0)) => new Champ(...LARGE).ajouter(peau.map((x) => x.clone().add(de).toArray()), T, false), mag = (nom: string) => nom === 'le chargeur';
  const chargeur = solide('pistolet', { boite: LARGE, garde: mag }), autour = solide('pistolet', { boite: LARGE, garde: (x) => !mag(x), de: haut }).avec(main(haut)), tenu = chargeur.avec(autour), ferme = solide('pistolet', { boite: LARGE }).avec(main()), ouvert = solide('pistolet', { boite: LARGE, ouverte: true }).avec(main());
  const pads = (L: number[], w = 0.9): [number, number][] => L.flatMap((d) => [[osDe(d, 2), w], [osDe(d, 1), w * 0.6]] as [number, number][]), majeur = M.J[osDe(2, 0)], f = (k: number) => [[0, 30, 40, 24], [0, 50, 45, 28], [0, 15, 30, 18]][k % 3], quatre = (k: number) => ({ index: k % 2 ? f(k) : [0, 20, 20, 10], middle: f(k), ring: f(k), pinky: f(k) }), poser = (q: Quaternion, ou: Vector3) => ou.clone().sub(majeur.clone().applyQuaternion(q));
  const qC = tournee(V(0.72, 0.5, 0.35), V(-0.35, -0.35, -0.85)), C = meilleure((k) => G.resoudre({ champ: tenu, depart: qC, ou: poser(qC, V(-0.02 + 0.006 * (k % 2), -0.085 - 0.006 * (k >> 1), -0.032)), plis: quatre(k), touche: [...pads([0, 1, 2, 3, 4]), [0, 0.4]], serres: [[2, 3], [3, 4]], droite: 14, mene: [[osDe(1, 2), M.bout[1], V(0.017, -0.036, 0.002), [0.8, 0.8, 0.6]], [osDe(0, 2), M.bout[0], V(-0.014, -0.036, -0.018), [0.4, 0.7, 0.6]]] }));
  const qP = tournee(V(0.86, 0.1, 0.45), V(0.05, -1, -0.15)), creux = V(0, 0, 0).lerp(majeur, 0.62), Q = meilleure((k) => G.resoudre({ champ: ferme, depart: qP, ou: V(-0.026, -0.105 - 0.006 * k, 0).sub(creux.clone().applyQuaternion(qP)), plis: { index: [0, 12, 22, 14], middle: [0, 14, 26, 16], ring: [0, 16, 30, 18], pinky: [0, 18, 32, 20], thumb: [-10, -5, 0, 8, 8] }, touche: [[0, 1]], serres: [[1, 2], [2, 3], [3, 4]], droite: 30, mene: [[0, creux, V(-0.026, -0.1, 0), [1, 0, 1]]] }));
  const x0 = -0.05 - 0.042, qS = tournee(V(0.12, -0.3, 0.95), V(-0.1, 0.95, -0.3)), s = meilleure((k) => G.resoudre({ champ: ouvert, depart: qS, ou: poser(qS, V(x0, 0.1 + 0.005 * (k >> 1), -0.02 - 0.008 * (k % 2))), plis: { ...quatre(k), index: f(k) }, touche: pads([0, 1, 2, 3, 4]), serres: [[1, 2], [2, 3], [3, 4]], droite: 14, mene: [[osDe(2, 2), M.bout[2], V(x0, 0.058, 0.02), [0.7, 0.8, 0.5]], [osDe(0, 2), M.bout[0], V(x0 + 0.005, 0.06, -0.02), [0.4, 0.8, 0.6]]] }));
  console.log(c.nom, 'chargeur', note(G, C.pose, tenu), JSON.stringify(C.plis), '| paume', note(G, Q.pose, ferme), JSON.stringify(Q.plis), '| culasse', note(G, s.pose, ouvert), JSON.stringify(s.plis), [C.note, Q.note, s.note].map((x) => x.toFixed(0)).join(' '));
  return { c: C.pose, p: Q.pose, s: s.pose };
}
type Tout = Record<string, Record<string, Record<string, number[]>>>;
if (process.argv[1]?.includes('prises')) {
  const F = 'src/style/prises.json', [, , corps, armes] = process.argv, r4 = (x: number) => Math.round(x * 1e4) / 1e4, noms = TOUS.map(([n]) => n).filter((n) => !corps || corps === 'tous' || corps.split(',').includes(n)), A = (armes?.split(',') ?? ['pistolet', 'barillet']) as ('pistolet' | 'barillet')[];
  if (process.send) { const tout: Tout = {}; for (const n of A) { const C = solide(n); for (const [nom, c] of TOUS) if (noms.includes(nom)) (tout[nom] ??= {})[n] = Object.fromEntries(Object.entries(prises(c, n, C)).map(([k, p]) => [k, [...p.p.toArray(), ...p.q.flatMap((q) => q.toArray())].map(r4)])); } process.send(tout); }
  // Chaque processeur prend sa part des corps.
  else { const tout: Tout = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : {}, travaux = A.flatMap((a) => noms.map((n) => [n, a])); await Promise.all(Array.from({ length: Math.max(1, cpus().length - 1) }, async () => { for (let t = travaux.shift(); t; t = travaux.shift()) await new Promise<void>((fin, non) => { const e = fork(process.argv[1], t!); e.on('message', (m: Tout) => { for (const [c, x] of Object.entries(m)) Object.assign((tout[c] ??= {}), x); }); e.on('exit', (k) => (k ? non(new Error(String(t))) : fin())); }); })); writeFileSync(F, JSON.stringify(tout) + '\n'); }
}
