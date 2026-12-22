import * as THREE from 'three';
import { TraitsVivants } from '../visualisation/vues';
import type { V3 } from './astres';
import { amplitudes, auBord, BRISE, hauteurEau, longueurs, ONDES, ressac, TRAVERS, type Mer } from './houle';
import { R0 } from './relief';
import { seuilDe } from './souffles';
import type { Lieu, Univers } from './univers';

/**
 * La mer qui bouge : donne à la carte graphique les huit houles du moment (houle.ts), pour plier la surface du terrain,
 * et trace en Axiome leur profil. Aucun calcul de loi ici.
 */
export const HOULE_GLSL = /* glsl */ `
  uniform vec4 houle[${ONDES}]; uniform float hauteurMer; uniform float ecume; uniform float crete; uniform vec3 bord;
  /** Hauteur de l'eau (m) : la somme des houles que des plis de « maille » mètres peuvent montrer. */
  float onde(vec2 p, float maille) {
    float h = 0.0;
    for (int i = 0; i < ${ONDES}; i++) {
      float l = 6.2831853 / max(length(houle[i].xy), 1e-6);
      float v = smoothstep(2.6, 5.0, l / maille);
      if (v > 0.0) h += v * houle[i].z * sin(dot(houle[i].xy, p) - houle[i].w);
    }
    return h;
  }
  /** Près du bord, une vague trop haute se brise. */
  float brisee(float fond) { return clamp(${BRISE.toFixed(2)} * fond / max(hauteurMer, 0.01), 0.0, 1.0); }
  /** Hauteur d'une lame au bord : ce que le fond lui laisse, ou le ressac sur la plage. */
  float lame(float fond) { return max(bord.x, 0.5 * min(hauteurMer, ${BRISE.toFixed(2)} * max(fond, 0.0))); }
  /** L'eau au-dessus d'un fond donné : la houle au large, puis des lames rangées le long du rivage (houle.ts, auBord). */
  float eauQuiBouge(vec2 p, float fond, float maille) {
    float b = brisee(max(fond, 0.0)); b *= b;
    float s = sin(bord.y + bord.z * sqrt(max(fond, 0.0)) + 1.4 * sin(0.021 * p.x + 0.017 * p.y) + 0.9 * sin(0.011 * p.y - 0.029 * p.x));
    return lame(fond) * s * (1.0 - b) + (b > 0.0 ? onde(p, maille) * b : 0.0);
  }`;

export const uniformesHoule = (): Record<string, THREE.IUniform> => ({
  houle: { value: Array.from({ length: ONDES }, () => new THREE.Vector4()) }, hauteurMer: { value: 0 }, ecume: { value: 0 }, crete: { value: 9 }, bord: { value: new THREE.Vector3() },
  merE: { value: new THREE.Vector3(1, 0, 0) }, merN: { value: new THREE.Vector3(0, 0, 1) }, ancre: { value: new THREE.Vector2() },
});

const RANGEES = 40;
const PLIS = 46;
const LOIN = 60000;
const sc = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Vagues {
  readonly traits = new TraitsVivants(RANGEES * PLIS);
  /** L'état de la mer là où on regarde ; rien s'il n'y a pas d'eau libre. */
  mer: Mer | null = null;
  /** Le repère où l'on compte les vagues : un point fixe du globe, l'est et le nord. */
  private A: V3 = [R0, 0, 0];
  private E: V3 = [0, 0, -1];
  private N: V3 = [0, 1, 0];
  private cap = 0;
  private l: number[] = longueurs(50);
  private k: [number, number][] = this.l.map(() => [0, 0]);
  private readonly phase = new Array<number>(ONDES).fill(0);
  private readonly a = new Array<number>(ONDES).fill(0);
  private part = 0;
  private attente = 0;
  private vers: [number, number] = [1, 0];
  private pose = false;
  /** Le rivage : pente de la plage, ressac (m), phase et serrage des lames. */
  private plage = 0.02;
  readonly bord: [number, number, number] = [0, 0, 0];
  private fonds = { cle: '', t: new Float32Array(17 * 17), age: 9 };

  constructor() {
    this.traits.alpha = 0;
  }

  /** `dt` : temps vrai ; `coule` : temps de la mer (0 en pause). `k` : agrandissement du globe. */
  maj(dt: number, coule: number, u: Univers, lieu: Lieu, D: number, cible: V3, x: Record<string, THREE.IUniform>, axes: [V3, V3, V3], echelle: number, k: number, axiome: number): void {
    const visible = D < LOIN && !!u.pluies && !!u.relief;
    this.attente -= dt;
    if (visible && this.attente <= 0) {
      this.attente = 0.35;
      this.mer = u.vagues(lieu, Math.min(9000, Math.max(300, D * 1.6)));
      if (this.mer?.hauteur) this.vers = this.mer.cap === undefined ? u.vent(lieu) : [Math.cos(this.mer.cap), Math.sin(this.mer.cap)];
      if (D < 9000) this.sonder(u, lieu, D);
    }
    const m = visible ? this.mer : null;
    if (m?.hauteur) {
      const cap = Math.atan2(this.vers[1], this.vers[0]);
      const ecart = Math.abs(Math.atan2(Math.sin(cap - this.cap), Math.cos(cap - this.cap)));
      const d: V3 = [cible[0] - this.A[0], cible[1] - this.A[1], cible[2] - this.A[2]];
      const r = (Math.max(6, m.longueur) * 1.9) / this.l[ONDES - 1];
      // Le repère a vieilli : la mer s'apaise un instant, puis repart du bon côté.
      const vieux = !this.pose || Math.hypot(...d) > 22000 || r > 2.2 || r < 0.45 || ecart > 1;
      if (vieux && this.part < 0.02) this.ancrer(cible, m, cap, k);
      this.part += ((vieux ? 0 : 1) - this.part) * (1 - Math.exp(-dt * (vieux ? 6 : 1.6)));
      if (vieux && this.part < 0.03) this.part = 0;
    } else this.part *= Math.exp(-dt * 2);
    const but = m?.hauteur ? amplitudes(m, this.l) : this.a.map(() => 0);
    const doux = 1 - Math.exp(-dt * 1.2);
    let e = 0;
    for (let i = 0; i < ONDES; i++) {
      this.a[i] += (but[i] - this.a[i]) * doux;
      const a = this.a[i] * this.part;
      e += (a * a) / 2;
      // ω² = g k : les longues vont plus vite.
      this.phase[i] = (this.phase[i] + Math.sqrt((u.g * 2 * Math.PI) / this.l[i]) * coule) % (2 * Math.PI);
      (x.houle.value as THREE.Vector4[])[i].set(this.k[i][0], this.k[i][1], a, this.phase[i]);
    }
    const H = 4 * Math.sqrt(e);
    x.hauteurMer.value = H;
    // Au bord : une lame par houle principale. Vues de loin, elles se desserrent, sinon les plis ne pourraient pas les montrer.
    const w = (2 * Math.PI) / Math.max(1, m?.periode ?? 8);
    this.bord[0] = m?.hauteur ? ressac({ hauteur: H, longueur: m.longueur }, this.plage) : 0;
    this.bord[1] = (this.bord[1] + w * coule) % (2 * Math.PI);
    this.bord[2] += (Math.min((2 * w) / (this.plage * Math.sqrt(u.g)), 2.2 / Math.sqrt(this.plage * Math.max(2.4, D / 43))) - this.bord[2]) * doux;
    (x.bord.value as THREE.Vector3).set(...this.bord);
    x.ecume.value = (m?.ecume ?? 0) * this.part;
    x.crete.value = seuilDe(m?.ecume ?? 0);
    (x.merE.value as THREE.Vector3).set(...this.E);
    (x.merN.value as THREE.Vector3).set(...this.N);
    this.tracer(u, D, cible, axes, echelle, k, axiome, dt);
  }

  /** La pente du fond autour du rivage qu'on regarde. */
  private sonder(u: Univers, l: Lieu, D: number): void {
    const r = Math.min(400, Math.max(60, D * 0.5));
    const h0 = u.altitude(l) - u.mer;
    let [s, n] = [0, 0];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const h = u.altitude({ latitude: l.latitude + (Math.sin(a) * r) / R0, longitude: l.longitude + (Math.cos(a) * r) / R0 / Math.max(0.05, Math.cos(l.latitude)) }) - u.mer;
      if (Math.min(Math.abs(h), Math.abs(h0)) < 25) { s += Math.abs(h - h0) / r; n++; }
    }
    this.plage += ((n ? Math.min(0.12, Math.max(0.008, s / n)) : 0.02) - this.plage) * 0.3;
  }

  private ancrer(cible: V3, m: Mer, cap: number, k: number): void {
    this.pose = true;
    const n = Math.hypot(...cible);
    this.A = cible.map((v) => (v / n) * R0) as V3;
    const h = cible.map((v) => v / n) as V3;
    const q = Math.hypot(h[0], h[2]) || 1e-9;
    this.E = [h[2] / q, 0, -h[0] / q];
    this.N = [h[1] * this.E[2] - h[2] * this.E[1], h[2] * this.E[0] - h[0] * this.E[2], h[0] * this.E[1] - h[1] * this.E[0]];
    this.cap = cap;
    this.l = longueurs(m.longueur);
    this.k = this.l.map((l, i) => {
      const w = (2 * Math.PI * k) / l;
      return [w * Math.cos(cap + TRAVERS[i]), w * Math.sin(cap + TRAVERS[i])];
    });
    this.a.fill(0);
  }

  /** Où se trouve un point du globe (m), dans le repère des vagues. */
  ici(c: V3): [number, number] {
    const d: V3 = [c[0] - this.A[0], c[1] - this.A[1], c[2] - this.A[2]];
    return [sc(d, this.E), sc(d, this.N)];
  }

  /** En Axiome : la surface en coupes, rangée après rangée. Le fond se voit à travers. */
  private tracer(u: Univers, D: number, cible: V3, [X, Y, Z]: [V3, V3, V3], echelle: number, k: number, axiome: number, dt: number): void {
    const f = this.pose ? axiome * Math.min(1, Math.max(0, (9000 - D) / 5000)) * Math.min(1, this.part * 1.5) : 0;
    this.traits.alpha = f * 0.8;
    if (f < 0.01) return;
    this.traits.vider();
    const pas = 2 ** Math.round(Math.log2(Math.max(0.25, D * 0.05)));
    const [cx, cy] = this.ici(cible);
    // Les coupes suivent le vent ; elles restent en place quand le regard bouge.
    const [c, s] = [Math.cos(this.cap), Math.sin(this.cap)];
    const [px, py] = [Math.round((cx * c + cy * s) / (pas * 4)) * pas * 4, Math.round((-cx * s + cy * c) / (pas * 4)) * pas * 4];
    const L = (pas * PLIS) / 2;
    const F = this.fonds;
    const cle = `${pas}/${px}/${py}`;
    const vers = (a: number, b: number): V3 => {
      const [x, y] = [a * c - b * s, a * s + b * c];
      return [0, 1, 2].map((i) => this.A[i] + this.E[i] * x + this.N[i] * y) as V3;
    };
    const lieu = (p: V3): Lieu => ({ latitude: Math.asin(p[1] / Math.hypot(...p)), longitude: Math.atan2(-p[2], p[0]) });
    const niveau = u.niveauEau(lieu(vers(px, py)));
    F.age += dt;
    if (F.cle !== cle || F.age > 2) {
      [F.cle, F.age] = [cle, 0];
      for (let j = 0; j < 17; j++) for (let i = 0; i < 17; i++) {
        const l = lieu(vers(px + (i / 8 - 1) * L, py + (j / 8 - 1) * L));
        F.t[j * 17 + i] = u.niveauEau(l) - u.altitude(l);
      }
    }
    const fond = (i: number, j: number) => {
      const [x, y] = [Math.min(15.999, (i / PLIS) * 16), Math.min(15.999, (j / RANGEES) * 16)];
      const [a, b] = [Math.floor(x), Math.floor(y)];
      const [p, q] = [x - a, y - b];
      const t = F.t;
      return (t[b * 17 + a] * (1 - p) + t[b * 17 + a + 1] * p) * (1 - q) + (t[b * 17 + a + 17] * (1 - p) + t[b * 17 + a + 18] * p) * q;
    };
    const H = 4 * Math.sqrt(this.a.reduce((e, a) => e + (a * this.part) ** 2 / 2, 0));
    const am = this.a.map((a, i) => (this.l[i] / k > 2.6 * pas ? a * this.part : 0));
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let j = 0; j <= RANGEES - 1; j++) {
      let suite = false;
      const b = py + ((j + 0.5) / RANGEES - 0.5) * 2 * L;
      for (let i = 0; i <= PLIS; i++) {
        const a = px + (i / PLIS - 0.5) * 2 * L;
        const d = fond(i, j + 0.5);
        const [x, y] = [a * c - b * s, a * s + b * c];
        const eau = d < -this.bord[0] ? -1e9 : auBord(d > 0 ? hauteurEau(x, y, am, this.k, this.phase) : 0, d, x, y, H, this.bord);
        // Elle s'arrête là où la plage dépasse.
        if (d + eau <= 0) { suite = false; continue; }
        const g = vers(a, b);
        const n = Math.hypot(...g);
        const r = R0 + (niveau + eau) / k;
        const v: V3 = [(g[0] / n) * r - cible[0], (g[1] / n) * r - cible[1], (g[2] / n) * r - cible[2]];
        q.set((v[0] * X[0] + v[1] * Y[0] + v[2] * Z[0]) * echelle, (v[0] * X[1] + v[1] * Y[1] + v[2] * Z[1]) * echelle, (v[0] * X[2] + v[1] * Y[2] + v[2] * Z[2]) * echelle);
        if (suite) this.traits.segment(p, q);
        p.copy(q);
        suite = true;
      }
    }
    this.traits.envoyer();
  }
}
