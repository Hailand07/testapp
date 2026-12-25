/**
 * Le maniement des armes courtes, image par image : où est l'arme, où sont les deux mains sur elle, comment se tient chaque doigt.
 * Usage : node outils/maniement.mjs <dossier des .glb>   (lancer d'abord outils/mouvements.mjs)
 * Écrit public/corps/maniement.bin. Sources : « heavy pistol animated » et « revolver animated » de DJMaesen (Sketchfab, CC BY 4.0) ; seuls les mouvements sont repris, ni les modèles ni les images.
 *
 * Tout est donné dans le repère de l'arme (x à gauche, y en haut, z vers la bouche ; sa paume à l'origine), en mètres : le corps qui la tient peut avoir n'importe quelle taille.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';

const dossier = process.argv[2], ICI = new URL('../public/corps/', import.meta.url).pathname;
/** Leur unité, en mètres : la longueur de la main et celle de l'arme s'accordent. */
const METRE = 0.008, IPS = 30;
const ARMES = {
  pistolet: { fichier: 'b7c78c533ced40cd986c44594b778ed6', base: 'base', pieces: ['slide', 'clip'], temps: { tir: [0, 14], vide: [15, 87], plein: [99, 150], range: [150, 161], sort: [165, 192], calme: [192, 219] } },
  barillet: { fichier: 'a34b6d0ddc774744bc3567d6afc0878f', base: 'base', pieces: ['cylinder', 'ejector'], temps: { tir: [0, 15], vide: [15, 225], range: [225, 235], sort: [235, 270], calme: [270, 295] }, balles: [65, 90, 112, 135, 157, 180] },
};
/** Un .glb : ses nœuds, et ses courbes lues à un instant. */
function ouvrir(f) {
  const b = readFileSync(f), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const lire = (a) => { const A = j.accessors[a], v = j.bufferViews[A.bufferView], k = { SCALAR: 1, VEC3: 3, VEC4: 4 }[A.type], pas = v.byteStride || k * 4, d = (v.byteOffset || 0) + (A.byteOffset || 0); if (A.componentType !== 5126) throw new Error('nombres inattendus'); return { k, n: A.count, v: (i, c) => bin.readFloatLE(d + i * pas + c * 4) }; };
  const N = j.nodes.map((x) => ({ nom: x.name ?? '', enfants: x.children ?? [], p: new Vector3(...(x.translation ?? [0, 0, 0])), q: new Quaternion(...(x.rotation ?? [0, 0, 0, 1])), s: new Vector3(...(x.scale ?? [1, 1, 1])), m: x.matrix ? new Matrix4().fromArray(x.matrix) : null }));
  const pistes = j.animations[0].channels.map((c) => { const s = j.animations[0].samplers[c.sampler]; if ((s.interpolation ?? 'LINEAR') === 'CUBICSPLINE') throw new Error('courbes inattendues'); return { o: N[c.target.node], quoi: c.target.path, t: lire(s.input), v: lire(s.output), net: s.interpolation === 'STEP' }; });
  const poser = (t) => {
    for (const { o, quoi, t: T, v, net } of pistes) {
      let i = 0, h = T.n - 1; while (h - i > 1) { const m = (i + h) >> 1; if (T.v(m, 0) <= t) i = m; else h = m; }
      const u = T.n < 2 || net ? 0 : Math.min(1, Math.max(0, (t - T.v(i, 0)) / (T.v(h, 0) - T.v(i, 0)))), L = (k) => Array.from({ length: v.k }, (_, c) => v.v(k, c));
      if (quoi === 'rotation') o.q.fromArray(L(i)).slerp(new Quaternion().fromArray(L(h)), u); else if (quoi === 'translation') o.p.fromArray(L(i)).lerp(new Vector3().fromArray(L(h)), u); else if (quoi === 'scale') o.s.fromArray(L(i)).lerp(new Vector3().fromArray(L(h)), u);
    }
    const aller = (k, M) => { const o = N[k]; o.w = M.clone().multiply(o.m ?? new Matrix4().compose(o.p, o.q, o.s)); for (const e of o.enfants) aller(e, o.w); };
    for (const r of j.scenes[j.scene ?? 0].nodes) aller(r, new Matrix4());
  };
  return { noeud: (k) => N[k], duree: Math.max(...pistes.map((p) => p.t.v(p.t.n - 1, 0))), poser, trouver: (d) => { const r = N.find((o) => o.nom === d || (o.nom.startsWith(d) && /^_?\d+$/.test(o.nom.slice(d.length)))); if (!r) throw new Error(`pas de ${d}`); return r; } };
}
const m = readFileSync(ICI + 'mouvements.bin'), n0 = m.readUInt32LE(0), Q = JSON.parse(m.subarray(4, 4 + n0));
const I = Object.fromEntries(Q.os.map((o, i) => [o, i])), repos = (o) => new Vector3(...Q.repos[I[o]].slice(0, 3)), reposQ = (o) => new Quaternion(...Q.repos[I[o]].slice(3));
/** Un repère posé sur une main : vers le majeur, et perpendiculaire à la paume. */
const main = (poignet, majeur, index, petit) => { const x = majeur.clone().sub(poignet).normalize(), n = index.clone().sub(poignet).cross(petit.clone().sub(poignet)), y = n.addScaledVector(x, -n.dot(x)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y))); };
const LEURS = { thumb: 'thumb', index: 'point', middle: 'middle', ring: 'ring', pinky: 'pink' }, DOIGTS = Object.keys(LEURS);

const blocs = [], tete = { ips: IPS, doigts: ['l', 'r'].flatMap((c) => DOIGTS.flatMap((d) => [1, 2, 3].map((k) => `${d}_0${k}_${c}`))), armes: {} }; let debut = 0;
for (const [nom, A] of Object.entries(ARMES)) {
  const G = ouvrir(`${dossier}/${A.fichier}.glb`), base = G.trouver(A.base), images = Math.round(G.duree * IPS) + 1, D = [];
  const lieu = (o) => new Vector3().setFromMatrixPosition(o.w), rot = (o) => new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(o.w));
  G.poser(0); const b0 = lieu(base), q0 = rot(base), pieces0 = {};
  // Le bout d'un doigt est l'enfant de sa dernière phalange.
  const bout = (d, c) => { const N = G.trouver(`${c}_${LEURS[d]}3`); return N.enfants[0]; };
  const avant = {}, prise = {}; const serrer = (cle, q) => { const p = avant[cle]; if (p && p.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); avant[cle] = q.clone(); return [q.x, q.y, q.z, q.w]; };
  for (let i = 0; i < images; i++) {
    G.poser(Math.min(G.duree, i / IPS)); const qA = rot(base).multiply(q0.clone().invert()), pA = lieu(base), dans = (v) => v.clone().sub(pA).applyQuaternion(qA.clone().invert()).multiplyScalar(METRE);
    const L = [...pA.clone().sub(b0).multiplyScalar(METRE).toArray(), ...serrer('arme', qA.clone())], doigts = [];
    for (const [c, C] of [['l', 'L'], ['r', 'R']]) {
      const P = (o) => dans(lieu(G.trouver(o))), w = P(`${C}_wrist`), k = P(`${C}_middle1`), F = main(w, k, P(`${C}_point1`), P(`${C}_pink1`)), f = main(repos(`hand_${c}`), repos(`middle_01_${c}`), repos(`index_01_${c}`), repos(`pinky_01_${c}`)), R = F.clone().multiply(f.clone().invert());
      // Entre le poignet et le majeur : le creux de la paume, le même point pour une petite et une grande main.
      L.push(...w.clone().lerp(k, 0.6).toArray(), ...serrer(`main${c}`, R.clone().multiply(reposQ(`hand_${c}`))));
      for (const d of DOIGTS) {
        const S = [1, 2, 3].map((x) => P(`${C}_${LEURS[d]}${x}`)); { const o = bout(d, C); S.push(dans(new Vector3().setFromMatrixPosition(G.noeud(o).w))); }
        // La prise elle-même : où est chaque articulation de chaque doigt, l'arme tenue à deux mains.
        if (!i) (prise[c] ??= {})[d] = S.map((v) => v.toArray().map((x) => +x.toFixed(4)));
        let porte = R.clone(), porteT = R.clone().multiply(reposQ(`hand_${c}`));
        for (let x = 1; x <= 3; x++) {
          const o = `${d}_0${x}_${c}`, suivant = x < 3 ? repos(`${d}_0${x + 1}_${c}`).sub(repos(o)) : repos(o).sub(repos(`${d}_02_${c}`)), veut = S[x].clone().sub(S[x - 1]).normalize(), a = suivant.normalize().applyQuaternion(porte);
          porte = new Quaternion().setFromUnitVectors(a, veut).multiply(porte); const T = porte.clone().multiply(reposQ(o)); doigts.push(...serrer(o, porteT.clone().invert().multiply(T).normalize())); porteT = T;
        }
      }
    }
    for (const p of A.pieces) { const o = G.trouver(p), q = qA.clone().invert().multiply(rot(o)), v = dans(lieu(o)); if (!i) pieces0[p] = { q: q.clone(), v: v.clone() }; const r = q.multiply(pieces0[p].q.clone().invert()), d = v.clone().sub(pieces0[p].v.clone().applyQuaternion(r)); L.push(...d.toArray(), ...serrer(p, r)); }
    D.push(...L, ...doigts); if (!i) tete.armes[nom] = { debut, images, pas: L.length + doigts.length, pieces: A.pieces, prise, temps: A.temps, ...(A.balles ? { balles: A.balles } : {}) };
  }
  const t = Int16Array.from(D, (x) => { if (Math.abs(x) >= 1.0001) throw new Error(`${nom} : ${x}`); return Math.round(Math.max(-1, Math.min(1, x)) * 32767); }); blocs.push(Buffer.from(t.buffer)); debut += t.length; console.log(nom, images, 'images');
}
let j = JSON.stringify(tete); while (j.length % 4) j += ' '; const h = Buffer.alloc(4); h.writeUInt32LE(j.length); writeFileSync(ICI + 'maniement.bin', Buffer.concat([h, Buffer.from(j), ...blocs])); console.log(Math.round((j.length + debut * 2) / 1024), 'Ko');
