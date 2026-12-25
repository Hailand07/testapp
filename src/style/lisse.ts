import * as THREE from 'three';
import type { Presse } from './feuille';
import { BLANC, ouvrirAutre, PEAU, type Corps, type Humanite } from './squelette';
import type { P3, Pliage } from './pliage';

/** Les images d'un personnage tout fait : ses couleurs, son relief ; `fond` : ce que l'on voit par le col quand la tête est cachée. */
const IMAGES = new Map<string, { carte: THREE.Texture; relief: THREE.Texture; fond: number }>();
export async function chargerAutre(h: Humanite, nom: string, fond: number, base = './corps/'): Promise<void> {
  const l = new THREE.TextureLoader(), [b, carte, relief] = await Promise.all([fetch(`${base}${nom}.bin`).then((r) => { if (!r.ok) throw new Error(`${nom}.bin : ${r.status}`); return r.arrayBuffer(); }), l.loadAsync(`${base}${nom}.webp`), l.loadAsync(`${base}${nom}-relief.webp`)]);
  carte.colorSpace = THREE.SRGBColorSpace; for (const t of [carte, relief]) { t.flipY = false; t.anisotropy = 4; }
  IMAGES.set(nom, { carte, relief, fond }); ouvrirAutre(h, b);
}

/**
 * Un corps lisse à l'écran : la lumière glisse d'une facette à l'autre au lieu de se casser sur chaque pli. Même usage que `Feuille`.
 * Chaque point porte sa normale, recalculée à chaque image, et l'ombre douce de son creux, calculée une fois dans Blender.
 */
export class Lisse {
  readonly groupe = new THREE.Group();
  readonly eveil = { value: 1 }; readonly bas = { value: 0 };
  entier = 1;
  /** Pour chaque point affiché, celui du pliage ; pour chaque point du pliage, ses facettes. */
  private de: Uint32Array; private tris: Uint32Array; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private peint: THREE.BufferAttribute;
  private N: Float32Array; private corps: number; private ordre: Uint32Array; private vus: THREE.Mesh; private bases: Float32Array; private ici: number[][];
  private bouchon: { m: THREE.Mesh; bord: [number, number][]; a: THREE.BufferAttribute } | null = null;
  /** L'étoffe affinée : chaque point ajouté est une moyenne de points du pliage (qui, de combien). */
  private fin: { qui: Uint32Array; poids: Float32Array; n0: number } | null = null; private Q: P3[] = [];
  constructor(p0: Pliage, c: Corps, o: { ou?: THREE.Object3D; presse: Presse; tete: boolean[] }) {
    const p = this.affiner(p0, c.p.length / 3, o), F = p.facettes, peau = c.oeil0, P = p.points.length, k = new THREE.Color(), cles = new Map<string, number>(), de: number[] = [], teinte: number[][] = [], ombre: number[] = [], ici: number[][] = [], im = c.images, lit: number[] = [], sorte: number[] = [];
    // La tête en dernier : pour la cacher, on s'arrête avant elle.
    this.ordre = Uint32Array.from(F.map((_, i) => i).sort((a, b) => +o.tete[a] - +o.tete[b] || a - b)); this.corps = o.tete.filter((x) => !x).length * 3;
    const index = new Uint32Array(F.length * 3);
    this.ordre.forEach((i, r) => {
      const f = F[i]; k.set(f.couleur);
      [f.a, f.b, f.c].forEach((s, j) => {
        // Sur la peau, les teintes se fondent d'un point à l'autre ; ailleurs (yeux, cheveux, étoffe) la limite reste nette.
        const cle = im ? `${s},${im[i * 6 + j * 2]},${im[i * 6 + j * 2 + 1]}` : s < peau ? `${s}` : `${s},${f.couleur}`; let q = cles.get(cle);
        if (q === undefined) { q = de.length; cles.set(cle, q); de.push(s); teinte.push([0, 0, 0, 0]); ombre.push(c.creux && s < c.creux.length ? c.creux[s] / 255 : 1); ici.push([]); if (im) { lit.push(im[i * 6 + j * 2] / 65535, im[i * 6 + j * 2 + 1] / 65535); sorte.push(c.genres[i] === PEAU || c.genres[i] === BLANC ? 0.1 : 0); } }
        const t = teinte[q]; t[0] += k.r; t[1] += k.g; t[2] += k.b; t[3]++; index[r * 3 + j] = q; ici[q].push(i);
      });
    });
    this.de = Uint32Array.from(de); this.ici = ici; this.tris = new Uint32Array(F.flatMap((f) => [f.a, f.b, f.c])); this.N = new Float32Array(P * 3);
    const n = de.length, g = new THREE.BufferGeometry(), A = (t: number) => new THREE.BufferAttribute(new Float32Array(n * t), t);
    this.pos = A(3); this.nor = A(3); this.peint = A(3); this.bases = new Float32Array(teinte.flatMap((t) => [t[0] / t[3], t[1] / t[3], t[2] / t[3]])); (this.peint.array as Float32Array).set(this.bases);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('peint', this.peint); g.setAttribute('creux', new THREE.BufferAttribute(Float32Array.from(ombre), 1));
    // Ce qui est de la peau ou de l'œil prend un léger éclat ; l'étoffe et les cheveux, non.
    g.setAttribute('genre', new THREE.BufferAttribute(im ? Float32Array.from(sorte) : Float32Array.from(de, (s) => (s < c.peau ? 0.1 : 0)), 1));
    const I = im ? IMAGES.get(c.nom) : undefined; if (I) g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(lit), 2));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = o.presse.matiere(0, this.eveil); m.defines = I ? { LISSE: 1, IMAGES: 1 } : { LISSE: 1 }; if (I) Object.assign(m.uniforms, { carte: { value: I.carte }, relief: { value: I.relief } });
    this.vus = new THREE.Mesh(g.clone(), m); for (const a in g.attributes) this.vus.geometry.setAttribute(a, g.getAttribute(a)); this.vus.geometry.setIndex(g.index);
    const s = new THREE.Mesh(g, o.presse.ombre(this.bas)); this.vus.renderOrder = 1; s.renderOrder = 2;
    for (const x of [this.vus, s]) { x.frustumCulled = false; this.groupe.add(x); }
    this.fermer(p, o.tete, o.presse, I?.fond); this.maj(p0); o.ou?.add(this.groupe);
  }
  /** L'étoffe se courbe entre ses fils (subdivision de Loop, celle des surfaces lisses de Blender). Le corps, déjà fin, ne change pas. */
  private affiner(p: Pliage, nus: number, o: { tete: boolean[] }): { points: P3[]; facettes: { a: number; b: number; c: number; couleur: number }[] } {
    const E: Map<number, number>[] = p.points.map((_, i) => new Map([[i, 1]])); let F = p.facettes.map((f, i) => ({ a: f.a, b: f.b, c: f.c, couleur: f.couleur, tete: o.tete[i] })); const n0 = p.points.length;
    const meler = (l: [number, number][], de: Map<number, number>[]): Map<number, number> => { const r = new Map<number, number>(); for (const [i, w] of l) for (const [j, x] of de[i]) r.set(j, (r.get(j) ?? 0) + x * w); return r; };
    const corps = F.filter((f) => f.a < nus); let drap = F.filter((f) => f.a >= nus);
    let S = E;
    for (let tour = 0; tour < 2 && drap.length; tour++) {
      const cotes = new Map<string, { a: number; b: number; en: number[] }>(), voisins = new Map<number, Set<number>>(), bords = new Map<number, number[]>();
      const cle = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
      for (const f of drap) for (const [a, b, c] of [[f.a, f.b, f.c], [f.b, f.c, f.a], [f.c, f.a, f.b]]) { const k = cle(a, b), e = cotes.get(k); if (e) e.en.push(c); else cotes.set(k, { a, b, en: [c] }); for (const [x, y] of [[a, b], [b, a]]) { const v = voisins.get(x); if (v) v.add(y); else voisins.set(x, new Set([y])); } }
      for (const { a, b, en } of cotes.values()) if (en.length < 2) for (const [x, y] of [[a, b], [b, a]]) { const l = bords.get(x); if (l) l.push(y); else bords.set(x, [y]); }
      const N = S.slice(0), ou = new Map<string, number>(), nouveau = new Map<number, number>();
      for (const [i, v] of voisins) { const b = bords.get(i), n = v.size, w = n === 3 ? 3 / 16 : 3 / (8 * n); nouveau.set(i, N.length); N.push(b ? (b.length === 2 && n > 2 ? meler([[i, 0.75], [b[0], 0.125], [b[1], 0.125]], S) : S[i]) : meler([[i, 1 - n * w], ...[...v].map((j): [number, number] => [j, w])], S)); }
      for (const [k, { a, b, en }] of cotes) { ou.set(k, N.length); N.push(en.length === 2 ? meler([[a, 0.375], [b, 0.375], [en[0], 0.125], [en[1], 0.125]], S) : meler([[a, 0.5], [b, 0.5]], S)); }
      drap = drap.flatMap((f) => { const [A, B, C] = [f.a, f.b, f.c].map((i) => nouveau.get(i)!), [x, y, z] = [ou.get(cle(f.a, f.b))!, ou.get(cle(f.b, f.c))!, ou.get(cle(f.c, f.a))!], t = (a: number, b: number, c: number) => ({ ...f, a, b, c }); return [t(A, x, z), t(x, B, y), t(z, y, C), t(x, y, z)]; });
      S = N;
    }
    F = [...corps, ...drap]; o.tete = F.map((f) => f.tete); this.dela = [...p.facettes.map((_, i) => i).filter((i) => p.facettes[i].a < nus), ...p.facettes.flatMap((f, i) => (f.a >= nus ? Array(drap.length / Math.max(1, p.facettes.length - corps.length)).fill(i) as number[] : []))];
    const plus = S.slice(n0), max = 24, qui = new Uint32Array(plus.length * max), poids = new Float32Array(plus.length * max);
    plus.forEach((m, i) => { const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, max), s = l.reduce((x, y) => x + y[1], 0); l.forEach(([j, w], k) => { qui[i * max + k] = j; poids[i * max + k] = w / s; }); });
    this.fin = { qui, poids, n0 }; this.Q = [...p.points, ...plus.map((): P3 => [0, 0, 0])]; this.placer(p.points);
    return { points: this.Q, facettes: F };
  }
  /** De chaque facette affichée, celle du pliage. */ private dela: number[] = [];
  private placer(P: P3[]): void {
    const { qui, poids, n0 } = this.fin!, Q = this.Q, max = 24; for (let i = 0; i < n0; i++) Q[i] = P[i];
    for (let i = n0, k = 0; i < Q.length; i++, k += max) { let x = 0, y = 0, z = 0; for (let j = k; j < k + max && poids[j]; j++) { const a = P[qui[j]], w = poids[j]; x += a[0] * w; y += a[1] * w; z += a[2] * w; } const q = Q[i]; q[0] = x; q[1] = y; q[2] = z; }
  }
  /** Là où la tête manque, le col est fermé. */
  private fermer(p: { facettes: { a: number; b: number; c: number; couleur: number }[] }, tete: boolean[], presse: Presse, fond?: number): void {
    const vu = new Map<string, number>(), bord: [number, number][] = [];
    p.facettes.forEach((f, i) => { for (const [a, b] of [[f.a, f.b], [f.b, f.c], [f.c, f.a]]) { const k = a < b ? `${a},${b}` : `${b},${a}`, c = vu.get(k); if (c === undefined) vu.set(k, i); else if (tete[i] !== tete[c]) bord.push([a, b]); } });
    if (!bord.length) return;
    const n = bord.length * 3, g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(n * 3), 3), k = new THREE.Color(fond ?? p.facettes.find((_, i) => !tete[i])!.couleur);
    g.setAttribute('position', a); g.setAttribute('bar', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('peint', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3)); g.setAttribute('genre', new THREE.BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.Mesh(g, presse.matiere(0, this.eveil)); m.frustumCulled = false; m.visible = false; m.renderOrder = 1; this.groupe.add(m); this.bouchon = { m, bord, a };
  }
  montrer(v: 'entier' | 'sans tete' | 'ombre'): void { this.vus.visible = v !== 'ombre'; this.vus.geometry.setDrawRange(0, v === 'sans tete' ? this.corps : Infinity); if (this.bouchon) this.bouchon.m.visible = v === 'sans tete'; }
  /** Repeint : `f` change la couleur d'origine de la facette `i` ; un point prend la moyenne des siennes. */
  repeindre(f: (i: number, c: THREE.Color) => void): void {
    const c = new THREE.Color(), X = this.peint.array as Float32Array, B = this.bases;
    for (let q = 0; q < this.ici.length; q++) { let [r, v, b] = [0, 0, 0]; for (const i of this.ici[q]) { f(this.dela[i], c.fromArray(B, q * 3)); r += c.r; v += c.g; b += c.b; } const n = this.ici[q].length; X[q * 3] = r / n; X[q * 3 + 1] = v / n; X[q * 3 + 2] = b / n; }
    this.peint.needsUpdate = true;
  }
  maj(p: Pliage, _t = 0, _d = 0): void {
    this.placer(p.points);
    const { tris: T, N, de, entier: k, Q } = this, X = this.pos.array as Float32Array, M = this.nor.array as Float32Array;
    N.fill(0);
    for (let i = 0; i < T.length; i += 3) {
      const a = Q[T[i]], b = Q[T[i + 1]], c = Q[T[i + 2]], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2], nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
      for (let s = 0; s < 3; s++) { const j = T[i + s] * 3; N[j] += nx; N[j + 1] += ny; N[j + 2] += nz; }
    }
    // Une mue : le corps se resserre sur son axe, puis se rouvre.
    for (let q = 0; q < de.length; q++) { const s = de[q], a = Q[s], j = q * 3, n = s * 3, l = 1 / (Math.hypot(N[n], N[n + 1], N[n + 2]) || 1); X[j] = a[0] * k; X[j + 1] = a[1]; X[j + 2] = a[2] * k; M[j] = N[n] * l; M[j + 1] = N[n + 1] * l; M[j + 2] = N[n + 2] * l; }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
    if (this.bouchon?.m.visible) {
      const { bord, a } = this.bouchon, B = a.array as Float32Array, o = [0, 0, 0]; for (const [i] of bord) for (let s = 0; s < 3; s++) o[s] += Q[i][s] / bord.length;
      bord.forEach(([i, j], r) => { B.set(Q[i], r * 9); B.set(Q[j], r * 9 + 3); B.set(o, r * 9 + 6); }); a.needsUpdate = true;
    }
  }
}
