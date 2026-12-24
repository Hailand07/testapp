// Transpose des captures de vraies personnes (base CMU, fichiers .bvh) sur notre squelette.
// Un os tourne autant que celui de la personne, à partir de la même pose bras écartés ; le bassin va à l'échelle des jambes.
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { lireBvh } from './bvh.mjs';

const SOURCE = { pelvis: 'Hips', spine_01: 'LowerBack', spine_02: 'Spine', spine_03: 'Spine1', neck_01: 'Neck1', head: 'Head' };
const BOUT = {};
for (const [c, C] of [['l', 'Left'], ['r', 'Right']]) {
  Object.assign(SOURCE, { [`clavicle_${c}`]: `${C}Shoulder`, [`upperarm_${c}`]: `${C}Arm`, [`lowerarm_${c}`]: `${C}ForeArm`, [`hand_${c}`]: `${C}Hand`, [`thigh_${c}`]: `${C}UpLeg`, [`calf_${c}`]: `${C}Leg`, [`foot_${c}`]: `${C}Foot`, [`ball_${c}`]: `${C}ToeBase` });
  // La clavicule n'y est pas : la leur part de la colonne, la nôtre du sternum ; les aligner ramenait les épaules en avant.
  // Os dont la direction au repos diffère d'un squelette à l'autre : [bout ici, bout là-bas].
  Object.assign(BOUT, { [`upperarm_${c}`]: [`lowerarm_${c}`, `${C}ForeArm`], [`lowerarm_${c}`]: [`hand_${c}`, `${C}Hand`], [`thigh_${c}`]: [`calf_${c}`, `${C}Leg`], [`calf_${c}`]: [`foot_${c}`, `${C}Foot`] });
}
/** Les mêmes os, dans la base 100STYLE. */
const STYLE = { pelvis: 'Hips', spine_01: 'Chest', spine_02: 'Chest2', spine_03: 'Chest4', neck_01: 'Neck', head: 'Head' }, BOUT_STYLE = {};
for (const [c, C] of [['l', 'Left'], ['r', 'Right']]) {
  Object.assign(STYLE, { [`clavicle_${c}`]: `${C}Collar`, [`upperarm_${c}`]: `${C}Shoulder`, [`lowerarm_${c}`]: `${C}Elbow`, [`hand_${c}`]: `${C}Wrist`, [`thigh_${c}`]: `${C}Hip`, [`calf_${c}`]: `${C}Knee`, [`foot_${c}`]: `${C}Ankle`, [`ball_${c}`]: `${C}Toe` });
  Object.assign(BOUT_STYLE, { [`upperarm_${c}`]: [`lowerarm_${c}`, `${C}Elbow`], [`lowerarm_${c}`]: [`hand_${c}`, `${C}Wrist`], [`thigh_${c}`]: [`calf_${c}`, `${C}Knee`], [`calf_${c}`]: [`foot_${c}`, `${C}Ankle`] });
}
/** Et dans la base de l'université d'Ohio (ACCAD, « Open Motion Project »). */
const OHIO = { ...SOURCE, spine_01: 'ToSpine', spine_02: 'Spine', spine_03: 'Spine1', neck_01: 'Neck' };
const HAUTEUR = new Vector3(0, 1, 0);
const doux = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const lisser = (v, s) => v.map((_, i) => { let [a, n] = [0, 0]; for (let k = -3 * s; k <= 3 * s; k++) { const j = Math.min(v.length - 1, Math.max(0, i + k)), w = Math.exp(-k * k / (2 * s * s)); a += v[j] * w; n += w; } return a / n; });

export function transposeur({ racine, styles, ohio, OS, PARENT, repos, doigts }) {
  const HAUT = repos.pelvis.p.y;
  const K = OS.map((o) => OS.indexOf(PARENT[o]));
  const local = OS.map((o, i) => (K[i] < 0 ? null : repos[o].p.clone().sub(repos[OS[K[i]]].p).applyQuaternion(repos[OS[K[i]]].q.clone().invert())));
  // Le corps d'homme, pour savoir où est vraiment son point le plus bas (semelle, cuisse, dos).
  const b = readFileSync(new URL('../public/corps/corps.bin', import.meta.url));
  const n0 = b.readUInt32LE(0), { commun, gens } = JSON.parse(b.subarray(4, 4 + n0)), def = gens.find((d) => d.nom === 'homme'), d0 = 4 + n0;
  // Sa peau est au repos bras à demi baissés : `pli` ramène à la pose bras en croix du squelette.
  const pli = def.os.map((x) => new Quaternion(...x.slice(3)));
  const pts = [], mains = { l: [], r: [] }, siege = [];
  for (let i = 0; i < commun.sommets; i++) {
    const os = [...b.subarray(d0 + commun.o + i * 4, d0 + commun.o + i * 4 + 4)], w = [...b.subarray(d0 + commun.w + i * 4, d0 + commun.w + i * 4 + 4)];
    const nom = OS[os[0]] ?? (os[0] < OS.length + 2 ? 'upperarm' : 'lowerarm');
    const v = new Vector3(...[0, 2, 4].map((k) => (b.readInt16LE(d0 + def.p + i * 6 + k) * 2) / 32767));
    const point = os.map((o, k) => [o, w[k] / 255, o < OS.length ? v.clone().sub(new Vector3(...def.os[o].slice(0, 3))).applyQuaternion(pli[o]).applyQuaternion(repos[OS[o]].q.clone().invert()) : null]).filter((x) => x[1] > 0 && x[2]);
    const somme = point.reduce((s, x) => s + x[1], 0); if (!somme) continue; for (const x of point) x[1] /= somme;
    if (!/arm|hand|thumb|index|middle|ring|pinky/.test(nom)) pts.push(point); else if (!/arm/.test(nom)) mains[nom.at(-1)].push(point);
    if (/pelvis|thigh/.test(nom)) siege.push(point);
  }
  const bassinCorps = def.os[0][1];
  const lien = OS.map((_, i) => (K[i] < 0 ? null : new Vector3(...def.os[i].slice(0, 3)).sub(new Vector3(...def.os[K[i]].slice(0, 3))).applyQuaternion(pli[K[i]]).applyQuaternion(repos[OS[K[i]]].q.clone().invert())));
  /** Place de chaque os (en mètres) pour une pose donnée. */
  const places = ({ q, p }) => { const O = []; OS.forEach((_, i) => { O[i] = K[i] < 0 ? p.clone().multiplyScalar(bassinCorps) : lien[i].clone().applyQuaternion(q[K[i]]).add(O[K[i]]); }); return O; };
  /** Point le plus bas du corps, ou d'une de ses parties (en hauteurs de bassin). */
  const plusBas = (x, points = pts) => {
    const O = places(x), { q } = x;
    let m = 9;
    for (const v of points) { let y = 0; for (const [o, w, e] of v) y += w * (O[o].y + e.clone().applyQuaternion(q[o]).y); m = Math.min(m, y); }
    return m / bassinCorps;
  };
  /** Plie un membre (hanche, genou, cheville ; épaule, coude, poignet) pour que son bout monte de `dy`, sans changer le sens du pli. */
  const plier = (x, noms, dy) => {
    const O = places(x), [i, j, k] = noms.map((n) => OS.indexOf(n)), [a, b, c] = [O[i], O[j], O[k]];
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), but = c.clone(); but.y += dy;
    const u = but.clone().sub(a), d = Math.min(u.length(), (l1 + l2) * 0.999); u.normalize();
    const n = b.clone().sub(a), dir = c.clone().sub(a).normalize(); n.addScaledVector(dir, -n.dot(dir)); n.addScaledVector(u, -n.dot(u)).normalize();
    const x1 = (l1 * l1 - l2 * l2 + d * d) / (2 * d), B = a.clone().addScaledVector(u, x1).addScaledVector(n, Math.sqrt(Math.max(0, l1 * l1 - x1 * x1))), C = a.clone().addScaledVector(u, d);
    const tourner = (o, v0, v1) => { x.q[o] = new Quaternion().setFromUnitVectors(v0.normalize(), v1.normalize()).multiply(x.q[o]); };
    tourner(i, b.clone().sub(a), B.clone().sub(a)); tourner(j, c.clone().sub(b), C.sub(B));
  };
  /** Notre corps est plus mince que la personne filmée : assis, on pose vraiment le bassin par terre ; pieds et mains restent au sol. */
  const asseoir = (X, ips, part) => {
    const y = lisser(X.map((x) => plusBas(x, siege)), Math.max(1, Math.round(0.06 * ips)));
    X.forEach((x, i) => {
      const e = Math.max(0, y[i]) * part(i / (X.length - 1));
      x.p.y -= e;
      if (e > 0.001) for (const c of ['l', 'r']) plier(x, [`thigh_${c}`, `calf_${c}`, `foot_${c}`], e * bassinCorps);
    });
    for (const c of ['l', 'r']) {
      const m = lisser(X.map((x) => Math.max(0, -plusBas(x, mains[c]))), Math.max(1, Math.round(0.1 * ips)));
      X.forEach((x, i) => { if (m[i] > 0.001) plier(x, [`upperarm_${c}`, `lowerarm_${c}`, `hand_${c}`], m[i] * bassinCorps); });
    }
  };
  /** Met le bout d'un membre à la place `but`, son coude (ou son genou) à la hauteur `y` : au ras du sol, il n'y a que deux façons de plier, on garde la plus proche de la sienne. */
  const poserMembre = (x, noms, but, y, pli, dehors) => {
    const O = places(x), [i, j, k] = noms.map((n) => OS.indexOf(n)), [a, b, c] = [O[i], O[j], O[k]], bout = x.q[k].clone();
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), u = but.clone().sub(a), d = Math.min(u.length(), (l1 + l2) * 0.998); u.normalize();
    const x1 = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x1 * x1)), m = a.clone().addScaledVector(u, x1);
    let n = pli ? pli.clone() : b.clone().sub(m); n.addScaledVector(u, -n.dot(u)).normalize();
    if (y !== undefined && h > 1e-4) {
      // Le cercle où peut être le coude : e1 à plat, e2 vers le haut. `dehors` : de quel côté du bras il reste, pour ne pas sauter de l'un à l'autre.
      const e1 = new Vector3(u.z, 0, -u.x).normalize(), e2 = u.clone().cross(e1); if (e2.y < 0) e2.negate();
      const s = Math.max(-1, Math.min(1, (y - m.y) / (h * Math.max(e2.y, 1e-3)))), t = Math.sqrt(1 - s * s), g = dehors ? Math.sign(e1.x * dehors) || 1 : n.dot(e1) < 0 ? -1 : 1;
      n = e1.multiplyScalar(g * t).addScaledVector(e2, s);
    }
    const B = m.addScaledVector(n, h), C = a.clone().addScaledVector(u, d), tourner = (o, v0, v1) => { x.q[o] = new Quaternion().setFromUnitVectors(v0.normalize(), v1.normalize()).multiply(x.q[o]); };
    tourner(i, b.clone().sub(a), B.clone().sub(a)); tourner(j, c.clone().sub(b), C.sub(B)); x.q[k] = bout;
  };
  /** Pose d'abord le coude (ou le genou) là où il porte, puis le bout du membre : l'épaule passe par-dessus, comme sur la personne filmée. */
  const appuyer = (x, noms, milieu, bout, f, [bas, haut]) => {
    const O = places(x), [i, j, k] = noms.map((n) => OS.indexOf(n)), [a, b, c] = [O[i], O[j], O[k]], q = x.q[k].clone(), l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    const M = b.clone().lerp(milieu, f), plat = Math.hypot(M.x - a.x, M.z - a.z), y = a.y - Math.sqrt(Math.max(0, l1 * l1 - plat * plat)); M.y += (Math.max(bas, Math.min(haut, y)) - M.y) * f;
    const B = a.clone().add(M.sub(a).setLength(l1)), C = B.clone().add(bout.clone().sub(B).setLength(l2)), tourner = (o, v0, v1) => { x.q[o] = new Quaternion().setFromUnitVectors(v0.normalize(), v1.normalize()).multiply(x.q[o]); };
    tourner(i, b.clone().sub(a), B.clone().sub(a)); tourner(j, c.clone().sub(b), C.sub(B)); x.q[k] = q;
  };
  const MEMBRES = [['bras_l', 'upperarm_l', 'lowerarm_l', 'hand_l'], ['bras_r', 'upperarm_r', 'lowerarm_r', 'hand_r'], ['jambe_l', 'thigh_l', 'calf_l', 'foot_l'], ['jambe_r', 'thigh_r', 'calf_r', 'foot_r']];
  /** Épaisseur du corps sous l'os (m) : coude, poignet, genou, cheville. */
  const SOUS = { bras: [0.05, 0.035], jambe: [0.06, 0.05] };
  /**
   * Au ras du sol, ce sont les avant-bras et les genoux qui portent. La capture dit quand chacun est planté ;
   * nos bras n'ont pas tout à fait la longueur des siens : on ramène chaque appui à sa place, et le corps avance au-dessus.
   */
  const planter = (X, V, cap, ips, meta, o) => {
    const N = X.length, dx = Math.sin(cap) * V, dz = Math.cos(cap) * V, tour = V > 0;
    meta.appuis = {};
    for (const [nom, ...noms] of MEMBRES) {
      const bras = nom.startsWith('bras'), [yj, yk] = SOUS[bras ? 'bras' : 'jambe'], [, J, K_] = noms.map((n) => OS.indexOf(n)), cote = nom.endsWith('_l') ? 1 : -1;
      // Pour une jambe, c'est le genou qui pousse ; pour un bras, tout l'avant-bras.
      const suivi = X.map((x, i) => { const p = places(x)[bras ? K_ : J].clone(); p.x += dx * i; p.z += dz * i; return p; });
      const vit = suivi.map((_, i) => { const n = N - 1, u = tour ? [(i + n - 1) % n, (i + 1) % n] : [Math.max(0, i - 1), Math.min(n, i + 1)], [p, q] = u.map((k) => suivi[k].clone()); let e = u[1] - u[0]; if (tour && e < 0) { q.x += dx * n; q.z += dz * n; e += n; } return Math.hypot(q.x - p.x, q.z - p.z) / Math.max(1, e) * ips; });
      const [v0, v1] = bras ? [0.35, 0.8] : [0.45, 0.9], P0 = X.map((x) => places(x)), bas = (y, a) => 1 - doux((y - a) / 0.12), w = lisser(vit.map((v, i) => (1 - doux((v - v0) / (v1 - v0))) * bas(P0[i][bras ? K_ : J].y, 0.11)), 1), wj = w.map((v, i) => (o.mains ? 0 : v) * bas(P0[i][J].y, 0.15)); meta.appuis[nom] = w.map((v) => +v.toFixed(2));
      // Chaque appui a une place fixe au sol : la moyenne de ce que la personne a fait, prise et quittée en douceur.
      const fixer = (de) => {
        const n = tour ? N - 1 : N, d = X.map(() => new Vector3()), force = new Array(N).fill(0), pose = w.map((v) => v > 0.5), la = (j) => { const h = ((j % n) + n) % n, t = Math.floor(j / n), p = de[tour ? h : Math.min(N - 1, Math.max(0, j))].clone(); if (tour) { p.x += dx * n * t; p.z += dz * n * t; } return p; };
        let i0 = 0; if (tour) while (i0 < n && pose[i0]) i0++;
        for (let k = 0; k < n; k++) {
          const i = i0 + k; if (!pose[i % n] || (k && pose[(i - 1) % n])) continue;
          let fin = i; while (fin + 1 < i0 + n && pose[(fin + 1) % n]) fin++;
          const m = new Vector3(); for (let j = i; j <= fin; j++) m.add(la(j)); m.multiplyScalar(1 / (fin - i + 1));
          for (let j = i - 5; j <= fin + 5; j++) { if (!tour && (j < 0 || j >= N)) continue; const h = ((j % n) + n) % n, f = 1 - doux(Math.max(0, i - j, j - fin) / 6); if (f > force[h]) { force[h] = f; d[h] = m.clone().sub(la(j)).setY(0); } }
        }
        if (tour) { d[N - 1] = d[0].clone(); force[N - 1] = force[0]; }
        return { d, force };
      };
      const monde = (o) => X.map((x, i) => { const p = P0[i][o].clone(); p.x += dx * i; p.z += dz * i; return p; }), A = fixer(monde(J)), B = fixer(monde(K_));
      // Bras presque tendu, on ne sait plus de quel côté est le coude : on suit ce qu'il fait juste avant et juste après.
      const plis = P0.map((O) => { const a = O[OS.indexOf(noms[0])], u = O[K_].clone().sub(a).normalize(), n = O[J].clone().sub(a); return n.addScaledVector(u, -n.dot(u)); }), axes = ['x', 'y', 'z'].map((k) => lisser(plis.map((v) => v[k]), 4)), pli = (i) => new Vector3(axes[0][i], axes[1][i], axes[2][i]);
      X.forEach((x, i) => {
        const O = places(x), but = O[K_].clone().addScaledVector(B.d[i], B.force[i]);
        if (bras) { but.y = yk + (Math.max(yk, but.y) - yk) * (1 - w[i]); const y = Math.max(yj, O[J].y); poserMembre(x, noms, but, o.mains ? undefined : yj + (y - yj) * (1 - wj[i]), o.mains ? pli(i) : undefined, o.cycle ? cote : 0); if (wj[i] > 0.01) appuyer(x, noms, O[J].clone().addScaledVector(A.d[i], A.force[i]), but, wj[i], [yj, 0.14]); }
        else { but.y = Math.max(yk, but.y); poserMembre(x, noms, but, O[J].y < yj ? yj : undefined, undefined, o.cycle ? cote : 0); if (o.cycle && A.force[i] > 0.01) appuyer(x, noms, O[J].clone().addScaledVector(A.d[i], A.force[i]), but, A.force[i], [yj, 0.16]); }
      });
      if (tour) X[N - 1].q = X[0].q.map((q) => q.clone());
    }
  };
  /**
   * Ramper de côté sans se tourner : la personne filmée garde son rythme et ses appuis, mais chaque avant-bras et chaque genou
   * se porte sur le flanc au lieu d'aller devant. `k` : longueur de ce pas-là par rapport au sien ; positif vers la gauche.
   */
  const enTravers = (X, k) => {
    const N = X.length, P = X.map((x) => places(x)), moy = (o) => P.slice(1).reduce((s, O) => s.add(O[o]), new Vector3()).multiplyScalar(1 / (N - 1)), b = moy(0);
    const M = MEMBRES.map(([nom, ...noms]) => { const [, j, c] = noms.map((n) => OS.indexOf(n)), s = nom.endsWith('_l') ? 1 : -1, [mj, mc] = [moy(j), moy(c)], [zj, zc] = [mj.z, mc.z]; if (nom.startsWith('jambe')) { mj.z += (b.z - 0.4 - mj.z) * 0.45; mc.z += (b.z - 0.8 - mc.z) * 0.45; mj.x += (s * 0.19 - mj.x) * 0.4; mc.x += (s * 0.2 - mc.x) * 0.4; } else { mj.x += s * 0.06; mc.x += s * 0.07; mc.z += 0.04; } return { noms, j, c, mj, mc, zj, zc }; });
    X.forEach((x, i) => {
      const z = x.p.z * bassinCorps - b.z; x.p.z = b.z / bassinCorps; x.p.x += k * z / bassinCorps;
      for (const { noms, j, c, mj, mc, zj, zc } of M) {
        const J = new Vector3(mj.x + k * (P[i][j].z - zj), P[i][j].y, mj.z), C = new Vector3(mc.x + k * (P[i][c].z - zc), P[i][c].y, mc.z), a = places(x)[OS.indexOf(noms[0])];
        poserMembre(x, noms, C, undefined, J.clone().sub(a.lerp(C, 0.5)));
      }
    });
  };
  /** Poser et lever un appui se fait en douceur : chaque membre est la moyenne de l'image d'avant, de celle-ci et de celle d'après. */
  const fondreMembres = (X, membres = MEMBRES) => {
    const n = X.length - 1, k = [[-2, 1], [-1, 4], [0, 6], [1, 4], [2, 1]];
    for (const [, ...noms] of membres) for (const o of noms.slice(0, 2)) { const i = OS.indexOf(o), Q = X.map((_, t) => moyenne(k.flatMap(([d, w]) => Array(w).fill(X[(((t + d) % n) + n) % n].q[i])))); X.forEach((x, t) => { x.q[i] = Q[t]; }); }
  };
  /**
   * Un coude et un genou ne plient que dans un sens. Quand on déplace un appui, tout le membre doit tourner avec le pli :
   * sinon l'épaule se pince et le genou se tord. Le bras tourne à l'épaule, la jambe à la hanche.
   */
  const charnieres = (X, tour) => {
    const N = X.length, n = tour ? N - 1 : N, axe = (os, w) => w.clone().applyQuaternion(DROIT[os].clone().multiply(repos[os].q).invert());
    const fondre = (v) => v.map((_, i) => { let [a, s] = [0, 0]; for (let d = -6; d <= 6; d++) { const h = tour ? (((i + d) % n) + n) % n : Math.min(N - 1, Math.max(0, i + d)), w = Math.exp(-d * d / 12.5); a += v[h] * w; s += w; } return a / s; });
    for (const [nom, ...noms] of MEMBRES) {
      const bras = nom.startsWith('bras'), c = nom.endsWith('_l') ? 1 : -1, [i, j, k] = noms.map((o) => OS.indexOf(o));
      // Debout, bras pendants, le genou plie vers l'arrière et le coude vers l'avant, un peu en dedans.
      const pli = bras ? new Vector3(-Math.cos(0.45), 0, -c * Math.sin(0.45)) : new Vector3(1, 0, 0), H = [axe(noms[0], pli), axe(noms[1], pli)];
      const lire = X.map((x) => { const O = places(x), u = O[j].clone().sub(O[i]).normalize(), v = O[k].clone().sub(O[j]).normalize(), m = u.clone().cross(v), s = m.length(); return { u, v, m: m.normalize(), s }; });
      const angle = (h, m, a) => { const p = h.clone().addScaledVector(a, -h.dot(a)).normalize(); return Math.atan2(p.clone().cross(m).dot(a), p.dot(m)); };
      const fait = X.map((x) => [i, j].map((o) => x.q[o].clone()));
      [[i, 'u', 0.12], [j, 'v', bras ? 1.1 : 0.2]].forEach(([o, a, jeu], r) => {
        const A = X.map((x, t) => angle(H[r].clone().applyQuaternion(fait[t][r]), lire[t].m, lire[t][a])), P = lire.map(({ s }) => s * s + 1e-4);
        // Moyenne d'angles, pesée par le pli : un membre tendu garde le sens de celui d'avant et d'après.
        const S = fondre(A.map((x, t) => Math.sin(x) * P[t])), C = fondre(A.map((x, t) => Math.cos(x) * P[t]));
        X.forEach((x, t) => { const f = Math.atan2(S[t], C[t]), g = Math.sign(f) * Math.max(0, Math.abs(f) - jeu); x.q[o].premultiply(new Quaternion().setFromAxisAngle(lire[t][a], g)); });
      });
    }
  };
  /**
   * L'omoplate suit le bras : passé 30°, elle fait un tiers du chemin (rythme de l'épaule d'une vraie personne).
   * La clavicule filmée ne le dit pas : sans cela, le bras tendu devant sort du buste et la peau se pince.
   */
  const omoplates = (X) => {
    for (const c of ['l', 'r']) {
      const [t, k, i, j] = ['spine_03', `clavicle_${c}`, `upperarm_${c}`, `lowerarm_${c}`].map((o) => OS.indexOf(o)), droit = (o) => DROIT[o].clone().multiply(repos[o].q);
      const u0 = lien[j].clone().applyQuaternion(droit(`upperarm_${c}`)).normalize();
      for (const x of X) {
        const buste = x.q[t].clone().multiply(droit('spine_03').invert()), O = places(x), u = O[j].clone().sub(O[i]).normalize().applyQuaternion(buste.clone().invert());
        const a = u0.angleTo(u), n = u0.clone().cross(u); if (n.length() < 1e-3) continue;
        // Au-delà d'un demi-tour, l'axe hésite : la part retombe en douceur.
        const f = Math.min(0.6, Math.max(0, a - 0.5) * 0.36) * Math.min(1, n.length() / 0.3);
        x.q[k] = buste.multiply(new Quaternion().setFromAxisAngle(n.normalize(), f)).multiply(droit(`clavicle_${c}`));
      }
    }
  };
  // --- Une seule façon de se tenir droit, pour tous les mouvements ---
  const NEUTRE = new Quaternion(), DEG = Math.PI / 180;
  const rot = (x, y, z) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), y * DEG).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), x * DEG)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z * DEG));
  /** Debout, à l'aise : dos et tête droits, bras qui pendent, coudes à peine pliés, pieds sous les hanches. */
  const DROIT = {};
  for (const n of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r', 'ball_l', 'ball_r']) DROIT[n] = rot(0, 0, 0);
  for (const [c, s] of [['l', 1], ['r', -1]]) {
    DROIT[`upperarm_${c}`] = rot(2, 0, -82.5 * s); DROIT[`lowerarm_${c}`] = rot(-13, -6 * s, -86 * s); DROIT[`hand_${c}`] = rot(-15, -4 * s, -86 * s);
    DROIT[`thigh_${c}`] = rot(-1, 0, 2.5 * s); DROIT[`calf_${c}`] = rot(2, 0, 1.5 * s); DROIT[`foot_${c}`] = DROIT[`ball_${c}`] = rot(0, 9 * s, 0);
  }
  let correction = {}; const biais = {};
  const moyenne = (L) => { const m = L[0].clone(); for (const q of L.slice(1)) { const g = m.dot(q) < 0 ? -1 : 1; m.set(m.x + q.x * g, m.y + q.y * g, m.z + q.z * g, m.w + q.w * g); } return m.normalize(); };
  /** Ce qu'une pose devient dans un miroir. */
  const refleter = (x) => ({ p: new Vector3(-x.p.x, x.p.y, x.p.z), q: OS.map((n, i) => { const j = OS.indexOf(n.replace(/_([lr])$/, (_, c) => (c === 'l' ? '_r' : '_l'))); if (!x.q[j]) return null; const d = x.q[j].clone().multiply(repos[OS[j]].q.clone().invert()); return new Quaternion(d.x, -d.y, -d.z, d.w).multiply(repos[n].q); }) });
  /** Redresse un mouvement : sa posture moyenne (ou celle de la pose `debout`, prise quand la personne se tient simplement) devient celle de référence, penchée de `buste` degrés ; ce qui bouge autour reste. */
  const redresser = (X, { debout, buste = 0, tete = 0, tout }) => {
    const cible = { pelvis: buste * 0.6, spine_01: buste, spine_02: buste, spine_03: buste, neck_01: buste * 0.6 + tete + 5, head: tete + 6, clavicle_l: buste, clavicle_r: buste };
    for (const n of tout ? Object.keys(DROIT) : Object.keys(cible)) {
      const k = OS.indexOf(n), but = rot(cible[n] ?? 0, 0, 0).multiply(DROIT[n]).multiply(repos[n].q);
      const m = debout ? debout.q[k].clone() : moyenne(X.map((x) => x.q[k]));
      const inv = m.clone().invert();
      // Un cycle garde ses oscillations dans le monde ; un geste, qui se tourne et se couche, les garde dans l'os.
      const c = inv.clone().multiply(but);
      for (const x of X) x.q[k] = !debout ? x.q[k].clone().multiply(inv).multiply(but) : x.q[k].multiply(c);
    }
  };
  const fichiers = {};
  /** Une pose de la capture, dans notre squelette : rotations du monde et place du bassin. */
  const capture = (id) => (fichiers[id] ??= (() => {
    // Une base de noms (« Neutral_BW ») est de 100STYLE ; un numéro, de CMU.
    // Et « Male2_… », « Female1_… », d'ACCAD.
    const accad = /^(Male|Female)\d/.test(id), autre = !accad && /^[A-Z]/.test(id), SOURCE_ = accad ? OHIO : autre ? STYLE : SOURCE, BOUT_ = autre ? BOUT_STYLE : BOUT, corr = accad ? {} : autre ? biais : correction;
    const c = lireBvh(accad ? `${ohio}/${id}.bvh` : autre ? `${styles}/${id}.bvh` : `${racine}/${id.split('_')[0].padStart(3, '0')}/${id}.bvh`);
    const T = autre || accad ? c.neutre() : c.image(0), o = c.ou;
    const jambe = (P, h, g, t) => P[h].distanceTo(P[g]) + P[g].distanceTo(P[t]);
    const ech = (repos.thigh_l.p.distanceTo(repos.calf_l.p) + repos.calf_l.p.distanceTo(repos.foot_l.p)) / jambe(T.P, o[SOURCE_.thigh_l], o[SOURCE_.calf_l], o[SOURCE_.foot_l]) / HAUT;
    const base = {};
    // Chez ACCAD, la pose de construction n'est pas celle d'un corps droit : on part de la même personne, simplement debout.
    if (accad) {
      const D = lireBvh(`${ohio}/${id.startsWith('Male2') ? 'Male2_A1' : 'Female1_A01'}_Stand.bvh`), { P, Q } = D.image(30), d = D.ou, g = P[d.LeftUpLeg].clone().sub(P[d.RightUpLeg]), face = new Quaternion().setFromAxisAngle(HAUTEUR, Math.atan2(-g.z, g.x));
      for (const [n, s] of Object.entries(SOURCE_)) {
        const q = face.clone().multiply(DROIT[n]).multiply(repos[n].q), y = n.startsWith('hand') ? n.replace('hand', 'lowerarm') : n, x = BOUT_[y];
        // Le membre a exactement la direction du sien ; sa torsion est celle de quelqu'un qui se tient droit.
        if (x) { const nous = repos[x[0]].p.clone().sub(repos[y].p).applyQuaternion(face.clone().multiply(DROIT[y])); q.premultiply(new Quaternion().setFromUnitVectors(nous.normalize(), P[d[x[1]]].clone().sub(P[d[SOURCE_[y]]]).normalize())); }
        base[n] = Q[d[s]].clone().invert().multiply(q);
      }
    } else for (const [n, s] of Object.entries(SOURCE_)) {
      const q = repos[n].q.clone();
      const x = BOUT_[n] ?? BOUT_[n.replace('hand', 'lowerarm')];
      if (x) { const y = n.startsWith('hand') ? n.replace('hand', 'lowerarm') : n; q.premultiply(new Quaternion().setFromUnitVectors(repos[x[0]].p.clone().sub(repos[y].p).normalize(), T.P[o[x[1]]].clone().sub(T.P[o[SOURCE_[y]]]).normalize())); }
      base[n] = T.Q[o[s]].clone().invert().multiply(q);
    }
    const lire = (f) => { if (accad && f % 1 && f > 1 && f < c.images - 1) return meler(lire(Math.floor(f)), lire(Math.ceil(f)), f % 1); const { P, Q } = c.image(Math.round(Math.min(c.images - 1, Math.max(1, f)))); return { q: OS.map((n) => (SOURCE_[n] ? Q[o[SOURCE_[n]]].clone().multiply(base[n]).multiply(corr[n] ?? NEUTRE) : null)), p: P[0].clone().multiplyScalar(ech) }; };
    /** Autour de l'instant `t`, une moyenne courte : le tremblement des marqueurs disparaît. */
    const a = (t) => {
      const f = t / c.dt, R = lire(accad ? f : Math.round(f));
      const q = R.q.map((x) => x && x.clone()), p = R.p.clone();
      let s = 1;
      for (const k of accad ? [-1, 1] : autre ? [-2, -1, 1, 2] : [-4, -2, 2, 4]) { const w = accad ? 0.4 : Math.abs(k) === (autre ? 1 : 2) ? 0.7 : 0.25, X = lire(accad ? f + k : Math.round(f + k)); s += w; X.q.forEach((y, i) => { if (y) { const g = q[i].dot(y) < 0 ? -w : w; q[i].set(q[i].x + y.x * g, q[i].y + y.y * g, q[i].z + y.z * g, q[i].w + y.w * g); } }); p.addScaledVector(X.p, w); }
      q.forEach((x) => x && x.normalize());
      return { q, p: p.multiplyScalar(1 / s) };
    };
    return { a, duree: c.duree };
  })());
  const tourner = (x, an) => { const r = new Quaternion().setFromAxisAngle(HAUTEUR, an); x.q.forEach((q) => q && q.premultiply(r)); x.p.applyQuaternion(r); return x; };
  const devant = (x) => { const v = new Vector3(0, 0, 1).applyQuaternion(x.q[0].clone().multiply(repos.pelvis.q.clone().invert())); return Math.atan2(v.x, v.z); };
  const meler = (A, B, k) => ({ q: A.q.map((q, i) => q && q.clone().slerp(B.q[i], k)), p: A.p.clone().lerp(B.p, k) });

  /**
   * de, a : instants gardés ; vite : combien de fois plus vite ; cycle : [durée mini, maxi] d'une foulée à refermer ;
   * tour : instant où se lit son orientation, s'il n'est pas debout ; boucle : se referme sur elle-même ; face : instant où il regarde droit devant ; air : contient un saut ; ancre : place du bassin à certains instants.
   */
  // Le biais commun à toutes les captures (bras, clavicules), lu sur des personnes simplement debout.
  {
    const poses = [['77_02', 2], ['139_02', 3], ['82_08', 1], ['16_01', 0.2], ['140_06', 0.6]].map(([id, s]) => { const x = capture(id).a(s); return tourner(x, -devant(x)); });
    for (const n of ['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']) correction[n] = moyenne(poses.map((x) => x.q[OS.indexOf(n)])).invert().multiply(DROIT[n]).multiply(repos[n].q);
    for (const k of Object.keys(fichiers)) delete fichiers[k];
    if (styles) {
      const debout = [12, 14, 16, 18, 20, 22].map((t) => { const x = capture('Neutral_ID').a(t); return tourner(x, -devant(x)); });
      for (const n of ['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']) biais[n] = moyenne(debout.map((x) => x.q[OS.indexOf(n)])).invert().multiply(DROIT[n]).multiply(repos[n].q);
      delete fichiers.Neutral_ID;
    }
  }
  transposer.capture = capture; transposer.tourner = tourner; transposer.devant = devant;
  return transposer;
  function transposer(o) {
    const c = capture(o.cmu), ips = o.ips ?? 30, vite = o.vite ?? 1;
    let { de = 0.05, a = c.duree - 0.05 } = o, sens = 0, trajet = null;
    const ecart = (A, B) => A.q.reduce((s, q, i) => s + (q ? 1 - Math.abs(q.dot(B.q[i])) : 0) * (/thigh|calf|foot/.test(OS[i]) ? 3 : 1), 0);
    if (o.cycle) {
      const P = []; for (let t = de; t <= a; t += 1 / 60) P.push(c.a(t));
      let m = 1e9, [i0, i1] = [0, 0];
      for (let i = 0; i < P.length; i++) for (let j = i + Math.round(o.cycle[0] * 60); j < P.length && j <= i + o.cycle[1] * 60; j++) { if (Math.hypot(P[j].p.x - P[i].p.x, P[j].p.z - P[i].p.z) * bassinCorps * 60 / (j - i) < (o.mini ?? 0.3)) continue; let e = ecart(P[i], P[j]); if (i && j + 1 < P.length) e += ecart(P[i - 1], P[j - 1]) + ecart(P[i + 1], P[j + 1]); else e = 1e9; if (e < m) { m = e; [i0, i1] = [i, j]; } }
      [de, a] = [de + i0 / 60, de + i1 / 60]; trajet = P[i1].p.clone().sub(P[i0].p).setY(0);
      sens = Math.atan2(trajet.x, trajet.z) - (o.cap ?? 0);
    } else if (o.axe !== undefined) {
      // Couché, le bassin ne regarde plus devant : c'est la colonne qui dit où il va.
      const O = places((({ q, p }) => ({ q: q.map((v, i) => v ?? q[K[i]] ?? q[OS.indexOf('hand_l')]), p }))(c.a(o.axe))), v = O[OS.indexOf('neck_01')].clone().sub(O[0]); sens = Math.atan2(v.x, v.z);
    } else sens = devant(c.a(o.tour ?? o.face ?? de));
    const D = (a - de) / vite, N = Math.max(2, Math.round(D * ips) + 1);
    const fondu = o.cycle ? 0.22 : o.boucle ? Math.min(0.4, 1.2 / D) : 0;
    let X = Array.from({ length: N }, (_, i) => {
      const f = i / (N - 1), t = de + f * (a - de), x = c.a(t);
      if (trajet) x.p.addScaledVector(trajet, -f);
      // La fin rejoint le début : on y mêle peu à peu ce qui précède le début.
      if (fondu && f > 1 - fondu) { const y = c.a(t - (a - de)); if (trajet) y.p.addScaledVector(trajet, 1 - f); if (t - (a - de) > 0.03) return meler(x, y, doux((f - 1 + fondu) / fondu)); }
      return x;
    });
    if (fondu) X[N - 1] = { q: X[0].q.map((q) => q && q.clone()), p: X[0].p.clone() };
    const o0 = (o.cycle ? X.reduce((s, x) => s.add(x.p), new Vector3()).multiplyScalar(1 / N) : X[Math.round(((o.face ?? de) - de) / (a - de) * (N - 1))].p.clone()).setY(0);
    X.forEach((x) => { x.p.sub(o0); tourner(x, -sens); });
    // Les os que la capture ne connaît pas (les doigts) gardent une main au repos.
    X.forEach((x) => { OS.forEach((n, i) => { if (!x.q[i]) x.q[i] = x.q[K[i]].clone().multiply(doigts[n]); }); });
    if (o.cycle && !o.boite && !o.cote) {
      // Une foulée vaut l'autre : on moyenne chaque pas avec le reflet du suivant. Personne ne boite, la tête reste au milieu.
      const n = N - 1, R = X.map(refleter);
      let [m, d] = [1e9, 0]; for (let k = Math.round(n * 0.4); k <= n * 0.6; k++) { let e = 0; for (let i = 0; i < n; i++) e += ecart(X[i], R[(i + k) % n]); if (e < m) { m = e; d = k; } }
      const en = (L, f) => { const u = ((f % n) + n) % n, i = Math.floor(u); return meler(L[i], L[(i + 1) % n], u - i); };
      // Les deux moitiés prennent la même durée.
      const temps = (i) => (i <= n / 2 ? i * 2 * d / n : d + (i - n / 2) * 2 * (n - d) / n);
      const Y = X.map((_, i) => en(X, temps(i)));
      X = Y.map((y, i) => meler(y, refleter(en(Y, i + n / 2)), 0.5));
      X[n] = { q: X[0].q.map((q) => q.clone()), p: X[0].p.clone() };
    }
    // Vu dans un miroir : ce que faisait la droite, la gauche le fait.
    if (o.miroir) X = X.map(refleter);
    // Le même geste, plus ample : chaque membre s'écarte davantage de sa position moyenne.
    for (const [os, k] of Object.entries(o.ampleur ?? {})) for (const n of [`${os}_l`, `${os}_r`]) {
      const i = OS.indexOf(n), m = moyenne(X.map((x) => x.q[i])), inv = m.clone().invert();
      for (const x of X) { const d = x.q[i].clone().multiply(inv); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const v = new Vector3(d.x, d.y, d.z), an = 2 * Math.atan2(v.length(), d.w); if (an > 1e-4) x.q[i].copy(new Quaternion().setFromAxisAngle(v.normalize(), an * k).multiply(m)); }
    }
    // Les bras : [combien de fois plus ample, de combien ils passent devant (degrés)]. Tout le bras suit l'épaule, le coude garde son pli.
    if (o.bras) for (const c of ['l', 'r']) {
      const i = OS.indexOf(`upperarm_${c}`), m = moyenne(X.map((x) => x.q[i])), inv = m.clone().invert(), [k, devant] = o.bras, avance = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -devant * Math.PI / 180);
      const suite = OS.map((n, j) => { let q = j; while (q >= 0 && q !== i) q = K[q]; return q === i ? j : -1; }).filter((j) => j >= 0);
      for (const x of X) { const d = x.q[i].clone().multiply(inv); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const v = new Vector3(d.x, d.y, d.z), an = 2 * Math.atan2(v.length(), d.w), plus = avance.clone(); if (an > 1e-4) plus.multiply(new Quaternion().setFromAxisAngle(v.normalize(), an * (k - 1))); for (const j of suite) x.q[j].premultiply(plus); }
    }
    if (o.droit) redresser(X, { ...o.droit, debout: o.droit.t === undefined ? null : ((x) => tourner(x, -devant(x)))(c.a(o.droit.t)) });
    // Au ras du sol, le buste roule moins et les gestes se fondent : chaque os est la moyenne de ce qu'il fait juste avant et juste après.
    if (o.calme) {
      const n = N - 1, k = [-3, -2, -1, 0, 1, 2, 3].map((d) => [d, Math.exp(-d * d / (2 * 1.6 * 1.6))]);
      const Y = X.map((_, i) => ({ q: OS.map((_, j) => moyenne(k.flatMap(([d, w]) => Array(Math.max(1, Math.round(w * 8))).fill(X[(((i + d) % n) + n) % n].q[j])))), p: k.reduce((s, [d, w]) => s.addScaledVector(X[(((i + d) % n) + n) % n].p, w), new Vector3()).multiplyScalar(1 / k.reduce((s, x) => s + x[1], 0)) }));
      X = Y; X[n] = { q: X[0].q.map((q) => q.clone()), p: X[0].p.clone() };
      for (const o_ of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r']) { const j = OS.indexOf(o_), m = moyenne(X.map((x) => x.q[j])); for (const x of X) x.q[j] = m.clone().slerp(x.q[j], o.calme); }
      const m = X.reduce((s, x) => s.add(x.p), new Vector3()).multiplyScalar(1 / N); X.forEach((x) => { x.p.x = m.x + (x.p.x - m.x) * o.calme; x.p.z = m.z + (x.p.z - m.z) * o.calme; });
    }
    const meta = {};
    // --- Le sol ---
    const bas = X.map((x) => plusBas(x)), tri = [...bas].sort((x, y) => x - y), sol = tri[Math.floor(N * 0.06)];
    if (o.air || o.course) {
      const vol = bas.map((y) => y - sol > (o.air ? 0.035 : 9));
      if (o.air) {
        let [m, i0, i1] = [0, 0, 0]; for (let i = 0, s = -1; i <= N; i++) { if (i < N && vol[i]) { if (s < 0) s = i; } else if (s >= 0) { if (i - s > m) { m = i - s; [i0, i1] = [s, i]; } s = -1; } }
        i0 = Math.max(0, i0 - 1); i1 = Math.min(N - 1, i1);
        const [t0, T] = [i0 / ips * vite, (i1 - i0) / ips * vite], G = 9.81 / (bassinCorps);
        const [e0, e1] = [bas[i0], bas[i1]];
        X.forEach((x, i) => { if (i > i0 && i < i1) { const t = i / ips * vite - t0; x.p.y -= G / 2 * t * (T - t) + e0 + (e1 - e0) * t / T; } else x.p.y -= Math.min(bas[i], sol + 0.03) ; });
        meta.depart = +(i0 / (N - 1)).toFixed(4); meta.arrivee = +(i1 / (N - 1)).toFixed(4); meta.hauteur = +(G * T * T / 8 * bassinCorps).toFixed(3);
      } else X.forEach((x) => { x.p.y -= sol; });
    } else { const s = lisser(bas, Math.max(1, Math.round(0.06 * ips))); X.forEach((x, i) => { x.p.y -= s[i]; }); }
    if (o.rampe) {
      const V = o.cycle ? trajet.length() * bassinCorps / (N - 1) : 0;
      if (o.calme) { const m = X.reduce((s, x) => s + x.p.y, 0) / N; X.forEach((x) => { x.p.y = m + (x.p.y - m) * o.calme; }); }
      omoplates(X);
      if (o.lateral) { enTravers(X, o.lateral); omoplates(X); }
      planter(X, V * Math.abs(o.lateral ?? 1), o.lateral ? Math.sign(o.lateral) * Math.PI / 2 : o.cap ?? 0, ips, meta, o);
      // L'épaule a bougé : aucun coude ni genou ne doit s'enfoncer pour autant.
      const hors = () => { for (const [nom, ...noms] of MEMBRES) { const [, j, k] = noms.map((n) => OS.indexOf(n)), [y, z] = SOUS[nom.startsWith('bras') ? 'bras' : 'jambe']; for (const x of X) for (let t = 0; t < 2; t++) { const O = places(x); if (O[j].y < y - 1e-3 || O[k].y < z - 1e-3) poserMembre(x, noms, O[k].clone().setY(Math.max(z, O[k].y)), Math.max(y, O[j].y), undefined, o.lateral ? (nom.endsWith('_l') ? 1 : -1) : 0); } } };
      hors();
      if (o.cycle) {
        if (o.lateral) for (let t = 0; t < 4; t++) fondreMembres(X, MEMBRES.slice(2));
        fondreMembres(X); hors(); fondreMembres(X);
        for (const [nom, ...noms] of MEMBRES) for (const x of X) { const k = OS.indexOf(noms[2]), C = places(x)[k], y = SOUS[nom.startsWith('bras') ? 'bras' : 'jambe'][1]; if (C.y < y) poserMembre(x, noms, C.clone().setY(y)); }
      }
      charnieres(X, !!o.cycle);
    }
    // Se baisser davantage : le bassin descend, les pieds restent où la personne les a posés, les genoux plient.
    if (o.baisse) { const y = X.map((x) => x.p.y), m = y.reduce((a, b) => a + b, 0) / N; X.forEach((x) => { const d = x.p.y - (o.baisse + (x.p.y - m) * 0.45); x.p.y -= d; for (const c of ['l', 'r']) plier(x, [`thigh_${c}`, `calf_${c}`, `foot_${c}`], d * bassinCorps); }); }
    // `siege` : [début, fin] de la descente sur le sol, puis de la remontée (l'un ou l'autre peut manquer).
    if (o.siege) { const [v, w] = o.siege, k = (z, t) => (z ? doux(Math.min(1, Math.max(0, (t - z[0]) / (z[1] - z[0])))) : null); asseoir(X, ips, (f) => { const t = de + f * (a - de); return (k(v, t) ?? 1) * (1 - (k(w, t) ?? 0)); }); }
    // --- Passer par des lieux donnés : s'asseoir et se relever se font au même endroit ---
    const an = (t) => Math.round((t - de) / (a - de) * (N - 1));
    if (o.ancres) {
      const A = o.ancres.map(([t, lieu]) => { const i = an(t); return [i, new Vector3(lieu.x - X[i].p.x, 0, lieu.z - X[i].p.z)]; });
      X.forEach((x, i) => { let k = 0; while (k < A.length - 2 && i > A[k + 1][0]) k++; const f = doux((i - A[k][0]) / (A[k + 1][0] - A[k][0])); x.p.add(A[k][1].clone().lerp(A[k + 1][1], f)); });
    }
    for (const [n, t] of Object.entries(o.marques ?? {})) meta[n] = +(an(t) / (N - 1)).toFixed(4);
    const place = (t) => X[an(t)].p.clone();
    // Le talon gauche le plus en avant : pour accorder deux allures.
    if (o.cycle) {
      const vers = (o.miroir ? -1 : 1) * (o.cap ?? 0), [vx, vz] = o.sens ? [Math.sin(vers), Math.cos(vers)] : [0, 1];
      // L'allure est celle du sol sous le pied posé : c'est d'elle que dépend qu'il ne glisse pas.
      const plante = (x, c) => { let p = x.p.clone().multiplyScalar(bassinCorps); for (const n of ['thigh', 'calf', 'foot', 'ball']) { const i = OS.indexOf(`${n}_${c}`); p.add(lien[i].clone().applyQuaternion(x.q[K[i]])); } return p; };
      // Le bassin rattrape ce que le pied posé glisserait : l'avance devient régulière, sans toucher aux jambes.
      if (o.sens) for (let tour = 0; tour < 4; tour++) {
        const T = X.map((x) => ['l', 'r'].map((c) => plante(x, c))), bas = Math.min(...T.flat().map((p) => p.y)), n = N - 1, pas = [], poids = [];
        for (let i = 0; i < n; i++) { let [s, w] = [0, 0]; for (const k of [0, 1]) { const e = Math.exp(-(T[i][k].y + T[i + 1][k].y - 2 * bas) / 0.02); w += e; s += e * ((T[i][k].z - T[i + 1][k].z) * vz + (T[i][k].x - T[i + 1][k].x) * vx); } pas.push(s / Math.max(w, 1e-9)); poids.push(Math.min(1, w)); }
        const V = pas.reduce((q, d, i) => q + d * poids[i], 0) / poids.reduce((q, w) => q + w, 0), Z = [0]; pas.forEach((d, i) => Z.push(Z[i] + (d - V) * poids[i]));
        const m = Z.reduce((q, z) => q + z, 0) / (n + 1); X.forEach((x, i) => { const d = (Z[i] - m) / bassinCorps; x.p.x += d * vx; x.p.z += d * vz; });
      }
      const T = X.map((x) => ['l', 'r'].map((c) => plante(x, c))), ras = Math.min(...T.flat().map((p) => p.y)) + 0.014, v = [];
      for (let i = 1; i < N; i++) for (const k of [0, 1]) if (T[i][k].y < ras && T[i - 1][k].y < ras) v.push(((T[i - 1][k].z - T[i][k].z) * vz + (T[i - 1][k].x - T[i][k].x) * vx) * (N - 1) / D / bassinCorps);
      v.sort((x, y) => x - y); meta.vitesse = o.rampe ? +(trajet.length() * Math.abs(o.lateral ?? 1) / D).toFixed(4) : +v[v.length >> 1].toFixed(4);
      const pied = (x) => { let p = x.p.clone(); for (const n of ['thigh_l', 'calf_l', 'foot_l']) { const i = OS.indexOf(n); p.add(local[i].clone().multiplyScalar(1 / HAUT).applyQuaternion(x.q[K[i]])); } return p.z * vz + p.x * vx; };
      let [m, j] = [-9, 0]; X.forEach((x, i) => { const z = pied(x); if (i < N - 1 && z > m) { m = z; j = i; } }); meta.phase = +(j / (N - 1)).toFixed(4);
      // Au ras du sol, toutes les directions s'accordent sur l'appui de l'avant-bras gauche.
      if (o.rampe) { const [s, c] = meta.appuis.bras_l.slice(1).reduce(([s, c], w, i) => { const t = 2 * Math.PI * (i + 1) / (N - 1); return [s + w * Math.sin(t), c + w * Math.cos(t)]; }, [0, 0]); meta.phase = +((Math.atan2(s, c) / (2 * Math.PI) + 1) % 1).toFixed(4); }
    }
    // Pivoter ou s'arrêter : le clip garde la pose, vue de face et sur place ; à côté, de combien le corps a tourné (part du tour, 0 à 1) ou à quelle allure il va encore.
    if (o.pivote) {
      const L = X.map(devant); for (let i = 1; i < N; i++) { while (L[i] - L[i - 1] > Math.PI) L[i] -= 2 * Math.PI; while (L[i] - L[i - 1] < -Math.PI) L[i] += 2 * Math.PI; }
      const l = lisser(L, Math.max(1, Math.round(0.1 * ips))), T = l[N - 1] - l[0];
      X.forEach((x, i) => tourner(x, -l[i])); if (o.aplomb) redresser(X, o.aplomb); meta.angle = +T.toFixed(4); meta.courbe = l.map((v) => +((v - l[0]) / T).toFixed(4));
    }
    if (o.arret) {
      const z = lisser(X.map((x) => x.p.z), Math.max(1, Math.round(0.07 * ips))), v = z.map((_, i) => Math.max(0, (z[Math.min(N - 1, i + 1)] - z[Math.max(0, i - 1)]) / ((Math.min(N - 1, i + 1) - Math.max(0, i - 1)) / (N - 1) * D)));
      meta.courbe = v.map((x) => +(x).toFixed(3));
    }
    // Un saut lancé : le corps reste au-dessus de sa place, c'est l'élan qui l'emmène ; sans cela il partait deux mètres devant lui-même.
    if (o.pivote || o.arret || o.lance) { const lent = ['x', 'z'].map((k) => lisser(X.map((x) => x.p[k]), Math.round(0.35 * ips))); X.forEach((x, i) => { x.p.x -= lent[0][i]; x.p.z -= lent[1][i]; }); }
    return { duree: D, N, boucle: !!(o.boucle || o.cycle), meta, place, devant: (t) => devant(X[an(t)]), images: X.map((x) => ({ q: x.q.map((q, i) => (K[i] < 0 ? q.clone() : x.q[K[i]].clone().invert().multiply(q))), p: x.p })) };
  };
}
