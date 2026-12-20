import * as THREE from 'three';
import type { Forme } from '../monde/formes';
import { echantillonner, minimum } from '../monde/surface';
import { treillisDe } from '../batir/modele';

/**
 * Géométrie de chaque type de forme, base posée à y = 0, centrée en x et z.
 * Pour les surfaces, on fournit aussi les arêtes (lignes de niveau en x et en z),
 * puisqu'une surface courbe n'a pas d'arêtes vives.
 */

export interface Construction {
  geo: THREE.BufferGeometry;
  /** Arêtes déjà calculées (paires de points) ; sinon elles sont déduites des angles de la géométrie. */
  aretes?: Float32Array;
  /** Angle minimal entre faces pour tracer une arête. */
  angle?: number;
  /** Faces à voir des deux côtés (surface, trou). */
  deuxFaces?: boolean;
  /** Message à montrer (formule invalide, points manquants…). */
  message?: string;
}

export function construire(f: Forme): Construction {
  const v = f.dims;
  switch (f.type) {
    case 'cube':
      return { geo: new THREE.BoxGeometry(v.largeur, v.hauteur, v.profondeur).translate(0, v.hauteur / 2, 0) };
    case 'pyramide': {
      const g = new THREE.ConeGeometry(v.cote / Math.SQRT2, v.hauteur, 4, 1);
      g.rotateY(Math.PI / 4);
      return { geo: g.translate(0, v.hauteur / 2, 0) };
    }
    case 'sphere':
      return { geo: new THREE.SphereGeometry(v.rayon, 16, 10).translate(0, v.rayon, 0), angle: 1 };
    case 'cylindre':
      return { geo: new THREE.CylinderGeometry(v.rayon, v.rayon, v.hauteur, 28, 1).translate(0, v.hauteur / 2, 0) };
    case 'cone':
      return { geo: new THREE.ConeGeometry(v.rayon, v.hauteur, 28, 1).translate(0, v.hauteur / 2, 0) };
    case 'rampe':
      return { geo: profilExtrude([[0, 0], [v.longueur, 0], [v.longueur, v.hauteur]], v.largeur, v.longueur) };
    case 'escalier': {
      const n = v.marches;
      const pts: [number, number][] = [[0, 0], [v.longueur, 0], [v.longueur, v.hauteur]];
      for (let i = n - 1; i >= 0; i--) {
        const x = (v.longueur * i) / n;
        pts.push([x, (v.hauteur * (i + 1)) / n], [x, (v.hauteur * i) / n]);
      }
      pts.pop(); // le dernier point retombe sur l'origine
      return { geo: profilExtrude(pts, v.largeur, v.longueur) };
    }
    case 'trou':
      return { geo: fosse(v.largeur, v.longueur, v.profondeur), deuxFaces: true };
    case 'surface':
      return surface(f);
    case 'pont':
    case 'tour':
    case 'charpente':
      return planchers(f);
  }
}

/** Extrude un profil (x vers l'avant, y vers le haut) sur une largeur, centré. */
function profilExtrude(points: [number, number][], largeur: number, longueur: number): THREE.BufferGeometry {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: largeur, bevelEnabled: false });
  return g.translate(-longueur / 2, 0, -largeur / 2);
}

/** Fosse ouverte vers le haut : quatre parois et un fond, sous le niveau du sol. */
function fosse(l: number, p: number, h: number): THREE.BufferGeometry {
  const x = l / 2;
  const z = p / 2;
  const coins = [
    [-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z],
    [-x, -h, -z], [x, -h, -z], [x, -h, z], [-x, -h, z],
  ];
  const quads = [
    [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], // parois
    [4, 5, 6, 7], // fond
  ];
  const pos: number[] = [];
  for (const [a, b, c, d] of quads) for (const i of [a, b, c, a, c, d]) pos.push(...coins[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function surface(f: Forme): Construction {
  const r = echantillonner(f.equation ?? '', f.dims.etendue, f.dims.precision);
  if (!r.ok) {
    // Formule invalide : on montre un simple carré au sol, et le message.
    const g = new THREE.PlaneGeometry(f.dims.etendue, f.dims.etendue).rotateX(-Math.PI / 2);
    const e = f.dims.etendue / 2;
    return {
      geo: g,
      aretes: new Float32Array([-e, 0, -e, e, 0, -e, e, 0, -e, e, 0, e, e, 0, e, -e, 0, e, -e, 0, e, -e, 0, -e]),
      deuxFaces: true,
      message: r.message,
    };
  }
  const { n, etendue, y } = r.f;
  const bas = minimum(r.f);
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos[k * 3] = -etendue / 2 + (etendue * i) / (n - 1);
      pos[k * 3 + 1] = Number.isNaN(y[k]) ? Number.NaN : y[k] - bas;
      pos[k * 3 + 2] = -etendue / 2 + (etendue * j) / (n - 1);
    }
  }
  // Triangles seulement entre points qui ont une valeur.
  const index: number[] = [];
  const ok = (k: number) => !Number.isNaN(pos[k * 3 + 1]);
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      if (ok(a) && ok(b) && ok(c) && ok(d)) index.push(a, c, b, b, c, d);
    }
  }
  for (let k = 0; k < n * n; k++) if (!ok(k)) pos[k * 3 + 1] = 0;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();

  // Lignes de niveau : environ 24 lignes dans chaque sens, quelle que soit la précision.
  const pas = Math.max(1, Math.round((n - 1) / 24));
  const lignes: number[] = [];
  const segment = (a: number, b: number) => {
    if (ok(a) && ok(b)) lignes.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n - 1; i++) {
      if (j % pas === 0 || j === n - 1) segment(j * n + i, j * n + i + 1);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n - 1; j++) {
      if (i % pas === 0 || i === n - 1) segment(j * n + i, (j + 1) * n + i);
    }
  }

  const avis: string[] = [];
  if (r.f.manquants) avis.push(`${r.f.manquants} points sans valeur réelle (laissés vides)`);
  if (r.f.ecretes) avis.push(`${r.f.ecretes} points trop hauts ou trop bas, limités à ±60 m`);
  return { geo: g, aretes: new Float32Array(lignes), deuxFaces: true, message: avis.join(' · ') || undefined };
}

/**
 * Une structure (étape 6) : seuls ses planchers sont un volume (on y marche, on les choisit d'un clic).
 * Ses barres sont tracées à part, chaque image, avec leurs efforts (src/batir/chantier.ts).
 */
function planchers(f: Forme): Construction {
  const t = treillisDe(f)!;
  const pos: number[] = [];
  const dessus = 0.03; // le tablier, posé juste sur les membrures
  for (const [a, b, c, d] of t.planchers) {
    const p = [a, b, c, d].map((k) => t.noeuds[k].p);
    for (const i of [0, 1, 2, 0, 2, 3]) pos.push(p[i][0], p[i][1] + dessus, p[i][2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return { geo: g, aretes: new Float32Array(6), deuxFaces: true };
}
