// Lit une capture de mouvement (fichier .bvh) : le squelette, puis la place et la rotation de chaque os à chaque image.
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';

const AXE = { X: new Vector3(1, 0, 0), Y: new Vector3(0, 1, 0), Z: new Vector3(0, 0, 1) };
export function lireBvh(chemin) {
  const t = readFileSync(chemin, 'latin1');
  const k = t.indexOf('MOTION');
  const os = [], pile = [];
  let n = 0, o = null;
  for (const l of t.slice(0, k).split(/[\r\n]+/)) {
    const m = l.trim().split(/\s+/);
    if (m[0] === 'ROOT' || m[0] === 'JOINT') { o = { nom: m[1], parent: pile.findLast((x) => x >= 0) ?? -1, ecart: new Vector3(), canaux: [], debut: 0 }; os.push(o); }
    else if (m[0] === 'End') o = { fin: true, ecart: new Vector3() };
    else if (m[0] === '{') pile.push(o.fin ? -1 : os.length - 1);
    else if (m[0] === '}') pile.pop();
    else if (m[0] === 'OFFSET') o.ecart.set(+m[1], +m[2], +m[3]);
    else if (m[0] === 'CHANNELS') { o.canaux = m.slice(2); o.debut = n; n += +m[1]; }
  }
  const suite = t.slice(k);
  const images = +suite.match(/Frames:\s*(\d+)/)[1], dt = +suite.match(/Frame Time:\s*([\d.]+)/)[1];
  const v = Float32Array.from(suite.slice(suite.indexOf('\n', suite.indexOf('Frame Time')) + 1).trim().split(/\s+/), Number);
  const ou = Object.fromEntries(os.map((x, i) => [x.nom, i]));
  /** Place (P) et rotation (Q) de chaque os dans le monde, à l'image `f`. */
  const image = (f, zero = false) => {
    const [P, Q] = [[], []];
    os.forEach((x, i) => {
      const q = new Quaternion(), d = new Vector3();
      x.canaux.forEach((c, j) => { const a = zero ? 0 : v[f * n + x.debut + j]; if (c.endsWith('position')) d[c[0].toLowerCase()] = a; else q.multiply(new Quaternion().setFromAxisAngle(AXE[c[0]], a * Math.PI / 180)); });
      if (x.parent < 0) { P[i] = d.add(x.ecart); Q[i] = q; } else { P[i] = x.ecart.clone().applyQuaternion(Q[x.parent]).add(P[x.parent]); Q[i] = Q[x.parent].clone().multiply(q); }
    });
    return { P, Q };
  };
  /** La pose de construction : aucun os tourné. */
  const neutre = () => image(0, true);
  return { os, ou, images, dt, image, neutre, duree: images * dt };
}
