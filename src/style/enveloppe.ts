import * as THREE from 'three';

/**
 * L'enveloppe : la « peau » calculée autour d'un squelette (VISION.md §9).
 * Chaque os est un cône arrondi ; les os se fondent en douceur en un seul volume, dont on extrait la surface.
 * Un corps n'est donc jamais dessiné à la main : on donne ses os, la forme en découle.
 */
export type P3 = [number, number, number];

export interface Os {
  a: P3;
  b: P3;
  /** Rayon à chaque bout (m). */
  ra: number;
  rb: number;
}

export interface Piece {
  os: Os[];
  couleur: number;
  /** Rayon de fusion entre deux os (m). */
  fonte?: number;
  /** Finesse de la surface (m). */
  maille: number;
  /** Couleur selon l'endroit (robe d'un animal) : zones peintes l'une sur l'autre, calculées au pixel près (GLSL, p = position sur le corps). */
  robe?: [condition: string, couleur: number][];
  /** Relief ajouté à la surface (touffes d'une crinière). */
  relief?: (p: P3) => number;
  /** Ne garde que ce qui est au-dessus (bas d'un vêtement). */
  coupe?: number;
  /** Pièce trop petite pour porter un contour. */
  sansTrait?: boolean;
}

const dist = (o: Os, x: number, y: number, z: number): number => {
  const [ax, ay, az] = o.a;
  const [bx, by, bz] = [o.b[0] - ax, o.b[1] - ay, o.b[2] - az];
  const [px, py, pz] = [x - ax, y - ay, z - az];
  const l = bx * bx + by * by + bz * bz;
  const t = l > 1e-9 ? Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / l)) : 0;
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (o.ra + (o.rb - o.ra) * t);
};

/** Distance à l'ensemble des os, fondus entre eux. */
export function distance(p: Piece, x: number, y: number, z: number): number {
  const k = p.fonte ?? 0.04;
  let d = 1e9;
  for (const o of p.os) {
    const e = dist(o, x, y, z);
    if (d > 1e8) { d = e; continue; }
    const h = Math.max(0, k - Math.abs(d - e)) / k;
    d = Math.min(d, e) - (h * h * k) / 4;
  }
  if (p.relief) d -= p.relief([x, y, z]);
  if (p.coupe !== undefined) d = Math.max(d, p.coupe - y);
  return d;
}

/** Surface d'une pièce (méthode des « surface nets » : un sommet par case traversée). */
export function surface(p: Piece): THREE.BufferGeometry {
  const s = p.maille;
  const min = [1e9, 1e9, 1e9];
  const max = [-1e9, -1e9, -1e9];
  for (const o of p.os) for (const k of [0, 1, 2]) {
    min[k] = Math.min(min[k], o.a[k] - o.ra, o.b[k] - o.rb);
    max[k] = Math.max(max[k], o.a[k] + o.ra, o.b[k] + o.rb);
  }
  const m = 2 * s + (p.fonte ?? 0.04) / 2 + (p.relief ? 0.06 : 0);
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k] + 2 * m) / s) + 1);
  const o = min.map((v) => v - m);
  const [nx, ny, nz] = n;
  const D = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, k)] = distance(p, o[0] + i * s, o[1] + j * s, o[2] + k * s);
  const sommet = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    const v = (a: number) => D[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const [u, w] = [v(a), v(a | bit)];
      if (u < 0 === w < 0) continue;
      const t = u / (u - w);
      x += (a & 1) + (bit === 1 ? t : 0);
      y += ((a >> 1) & 1) + (bit === 2 ? t : 0);
      z += (a >> 2) + (bit === 4 ? t : 0);
      c++;
    }
    if (!c) continue;
    sommet[at(i, j, k)] = pos.length / 3;
    pos.push(o[0] + (i + x / c) * s, o[1] + (j + y / c) * s, o[2] + (k + z / c) * s);
  }
  const carre = (a: number, b: number, c: number, d: number, sens: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (sens) idx.push(a, b, c, a, c, d);
    else idx.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const u = D[at(i, j, k)] < 0;
    const S = (a: number, b: number, c: number) => sommet[at(i - a, j - b, k - c)];
    if (u !== D[at(i + 1, j, k)] < 0) carre(S(0, 1, 1), S(0, 0, 1), S(0, 0, 0), S(0, 1, 0), u);
    if (u !== D[at(i, j + 1, k)] < 0) carre(S(1, 0, 1), S(1, 0, 0), S(0, 0, 0), S(0, 0, 1), u);
    if (u !== D[at(i, j, k + 1)] < 0) carre(S(1, 1, 0), S(0, 1, 0), S(0, 0, 0), S(1, 0, 0), u);
  }
  const N = new Float32Array(pos.length);
  const C = new Float32Array(pos.length);
  const c = new THREE.Color(p.couleur);
  const e = s * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const g = [distance(p, x + e, y, z) - distance(p, x - e, y, z), distance(p, x, y + e, z) - distance(p, x, y - e, z), distance(p, x, y, z + e) - distance(p, x, y, z - e)];
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    N.set([g[0] / l, g[1] / l, g[2] / l], i);
    C.set([c.r, c.g, c.b], i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.setIndex(idx);
  return geo;
}
