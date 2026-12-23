import * as THREE from 'three';
import type { Commandes, Lieu as Place } from '../marcheur/prise';
import { Choses, type Endroit } from '../style/choses';
import { Mene, vers } from '../style/mene';
import { nuance, Pliage, type P3 } from '../style/pliage';
import { APPARENCES } from '../style/marcheurs';
import type { Humanite } from '../style/squelette';
import type { V3 } from './astres';
import { avance, enPente, freinage, HUMAIN, VENT_AU_SOL, type Facette, type Marche, type Milieu, type NomForce } from './marche';
import { PresseDuMonde } from './presse';
import type { Lieu } from './univers';
import type { Vue } from './vue';

/**
 * Le Marcheur dans le monde : le corps et les commandes du terrain d'essai, sur les facettes, dans l'eau et sous la lumière d'Axiome.
 * Il se compte en pas : x vers l'est, z vers le sud, depuis l'endroit où il est né ; sa place exacte sur le globe est celle de `marche`, que les animaux perçoivent.
 */
const h = (i: number): number => { const s = Math.sin(i * 78.233 + 1.3) * 43758.5453; return s - Math.floor(s); };
/** Un mur : plus haut que tout ce qu'il peut franchir. */
const MUR = 1e3;
/** Au-delà, ce qu'il a posé ne se voit plus (m). */
const LOIN = 150;
/** Jusqu'où il peut s'élever en volant (m) : plus haut, on explore en quittant son corps. */
export const PLAFOND = 3000;

function caillou(r: number, graine: number): Pliage {
  const p = new Pliage();
  const g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed().attributes.position;
  for (let i = 0; i < g.count; i += 3) p.pan([0, 1, 2].map((k): P3 => [g.getX(i + k), g.getY(i + k) * 0.75, g.getZ(i + k)]), nuance(0x918b80, 0.85 + 0.3 * h(i + graine)));
  return p;
}

/** Les forces qui agissent sur lui (m/s², est, nord, haut), retrouvées depuis son accélération : leur somme est toujours exactement son mouvement. */
export function forcesDe(a: V3, g: number, milieu: 'sol' | 'air' | 'eau' | 'vol', normale: V3, vent: V3): Partial<Record<NomForce, V3>> {
  const r: V3 = [a[0] - vent[0], a[1] - vent[1], a[2] - vent[2] + g];
  const f: Partial<Record<NomForce, V3>> = { P: [0, 0, -g], vent };
  if (milieu === 'sol') {
    const N = Math.max(0, r[0] * normale[0] + r[1] * normale[1] + r[2] * normale[2]);
    f.N = [normale[0] * N, normale[1] * N, normale[2] * N];
    f.f = [r[0] - f.N[0], r[1] - f.N[1], r[2] - f.N[2]];
  } else if (milieu === 'eau') { f.archimede = [0, 0, r[2]]; f.bras = [r[0], r[1], 0]; }
  else if (milieu === 'vol') f.pouvoir = r;
  else f.vent = [a[0], a[1], a[2] + g];
  return f;
}

export interface Alentour {
  /** Le monde autour de lui, sous les lois du moment. */
  milieu(l: Lieu): Milieu;
  /** Les bêtes proches, vers l'est et vers le nord (m) : ce qu'il lance ne les traverse pas. */
  betes(l: Lieu): { e: number; n: number; y: number; r: number; haut: number }[];
  dire(titre: string, texte: string): void;
  /** Quitter le corps, ouvrir l'œil des lois, changer de regard. */
  quitter(): void; lois(): void; axiome(): void;
}

export class Incarnation extends Mene {
  readonly choses: Choses;
  private readonly papier: PresseDuMonde;
  private m!: Milieu;
  private troncs: { x: number; z: number; r: number }[] = [];
  private betes: { x: number; z: number; y: number; r: number; haut: number }[] = [];
  /** Où il était, en pas et sur le globe : tout se mesure depuis là. */
  private ici = { x: 0, z: 0, l: { latitude: 0, longitude: 0 } as Lieu };
  private vAvant: V3 = [0, 0, 0];
  private milieuAvant = 'sol';
  private seme = false;
  private version = -1;
  private fov = 50;
  private pres = 0;
  private vus = 0;
  private dernier: Vue['corps'] = null;

  constructor(humanite: Humanite, toile: HTMLCanvasElement, readonly marche: Marche, private autourDeLui: Alentour) {
    const presse = new PresseDuMonde();
    super(humanite, toile, presse);
    this.papier = presse;
    this.ici.l = marche.lieu;
    this.choses = new Choses(this.groupe, Array.from({ length: 6 }, (_, q) => { const r = 0.055 + 0.035 * h(q + 70); return { plis: caillou(r, q), r, p: [0, 0, 0] as P3, souleve: h(q + 40) }; }), { couteau: [0, 0, 0], lance: [0, 0, 0], arc: [0, 0, 0] }, 8, presse);
    this.groupe.visible = false;
    this.etat = 'esprit';
    this.regard.lacet = this.prise.cap = Math.atan2(-Math.cos(marche.cap), Math.sin(marche.cap));
    // Il dort depuis longtemps quand on arrive.
    for (let i = 0; i < 160; i++) this.gestes.avancer(0.05, this.prise, { dort: true, main: false, porte: null, haut: this.etre(this.nomCorps).e.haut });
    this.ecouter(); this.fermer();
    const clic = (id: string, f: () => void) => { const b = document.getElementById(id)!; b.onclick = () => { this.fermer(); f(); b.blur(); }; };
    clic('b-quitter', () => this.quitter()); clic('b-lois', () => this.autourDeLui.lois()); clic('b-axiome', () => this.autourDeLui.axiome());
    this.ecrire();
  }

  // --- Entrer, quitter ---
  /** Il se réveille, et l'on voit par-dessus son épaule. */
  entrer(regard: { lacet: number; leve: number }): void {
    this.etat = 'marcheur'; this.actif = true;
    // L'œil part de derrière lui, où qu'il ait été la dernière fois.
    const { x, y, z } = this.prise, l = regard.lacet;
    this.place.set(x - Math.cos(l) * 4.6, y + 3.1, z + Math.sin(l) * 4.6); this.depart.copy(this.place); this.fondu = 0;
    this.regard = { lacet: regard.lacet, leve: Math.max(-0.45, Math.min(-0.08, regard.leve)) };
    this.ecrire();
  }
  /** Le regard s'en va ; lui s'endort où il est, ou tombe s'il volait. Dans l'autre sens, c'est au monde d'y ramener le regard. */
  quitter(): void { this.autourDeLui.quitter(); }
  endormir(): void {
    if (this.etat === 'esprit') return;
    this.etat = 'esprit'; this.lacher(); this.actif = false; this.fermer();
    if (document.pointerLockElement) document.exitPointerLock();
    // Son pouvoir l'arrête, puis le lâche : il tombe droit, là où l'on regarde.
    const p = this.prise;
    if (p.milieu === 'vol') { p.milieu = 'air'; p.vx = p.vz = 0; }
    this.ecrire();
  }
  /** Quand une page s'ouvre par-dessus, il attend. */
  ecouterOu(oui: boolean): void { if (this.etat !== 'esprit' && this.actif !== oui) { this.actif = oui; if (!oui) this.lacher(); } }
  pesanteur(): void { /* dans le monde, la pesanteur est une loi : elle se change dans l'œil des lois */ }
  protected autreApparence(): void { super.autreApparence(); this.autourDeLui.dire(APPARENCES[this.apparence].titre, ''); }

  // --- Le monde, compté depuis ses pieds ---
  private la(x: number, z: number): Lieu { return avance(this.ici.l, x - this.ici.x, this.ici.z - z, this.m.R); }
  private facette(x: number, z: number): Facette {
    const l = this.la(x, z), f = this.m.sol(l), e = this.m.eau(l);
    return e.gelee && e.niveau > f.h ? { h: e.niveau, est: 0, nord: 0 } : f;
  }
  protected fond(x: number, z: number): number { return this.facette(x, z).h; }
  private readonly place3: Place = (() => {
    const moi = this;
    return {
      get g() { return moi.m.g; },
      sol: (x: number, z: number) => {
        const y = this.fond(x, z);
        return this.troncs.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + 0.2) ? y + MUR : y;
      },
      eau: (x: number, z: number) => { const l = this.la(x, z), e = this.m.eau(l); return e.gelee || e.niveau <= this.m.sol(l).h ? null : e.niveau; },
    };
  })();
  protected get lieu(): Place { return this.place3; }
  protected readonly endroit: Endroit = (() => {
    const moi = this;
    return {
      get g() { return moi.m.g; }, sol: (x: number, z: number) => this.fond(x, z), eau: this.place3.eau,
      touche: (x: number, y: number, z: number) => {
        const s = this.fond(x, z);
        if (y < s) return 'terre' as const;
        if (y < s + 5) for (const t of this.troncs) if (Math.hypot(x - t.x, z - t.z) < t.r) return 'bois' as const;
        for (const b of this.betes) if (y > b.y && y < b.y + b.haut && Math.hypot(x - b.x, z - b.z) < b.r) return 'corps' as const;
        return null;
      },
      heurte: () => { /* les arbres du monde ne tremblent pas encore */ },
    };
  })();
  protected vent(): P3 { const [e, n] = this.m.vent; return [e * VENT_AU_SOL, 0, -n * VENT_AU_SOL]; }
  protected coucher(corps: THREE.Object3D, k: number): void {
    if (k <= 0 || !this.marche.auSol) return;
    const [e, n, y] = this.marche.normale;
    corps.quaternion.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(e, y, -n)), k));
  }
  /** Monter ralentit, et l'on ne s'élève pas au-dessus du plafond. */
  protected mener(c: Commandes): Commandes {
    const p = this.prise, n = Math.hypot(c.avant, c.droite);
    if (p.milieu === 'vol' && p.y > this.fond(p.x, p.z) + PLAFOND) return { ...c, sauter: false };
    if (p.milieu !== 'sol' || n < 0.05) return c;
    const [co, si] = [Math.cos(c.lacet), Math.sin(c.lacet)], f = this.facette(p.x, p.z);
    const k = enPente(((c.avant * co + c.droite * si) * f.est + (c.avant * si - c.droite * co) * f.nord) / n);
    return { ...c, avant: c.avant * Math.min(1, k), droite: c.droite * Math.min(1, k) };
  }
  protected cadrer(_oeil: THREE.Vector3, _devant: THREE.Vector3, fov: number, pres: number, dt: number): void { this.fov = vers(this.fov, fov, dt, 7); this.pres = pres; }

  /** `version` : celle du relief ; `fin` : le sol fin est arrivé sous lui ; `vu` : quelqu'un le regarde d'assez près. */
  vivreIci(dt: number, version: number, fin: boolean, vu: boolean): void {
    const p = this.prise, m = this.marche;
    this.m = this.autourDeLui.milieu(m.lieu);
    // On l'a posé ailleurs : ce qu'il a laissé reste là-bas.
    if (m.lieu !== this.ici.l || Number.isNaN(m.y)) {
      const l = this.ici.l, R = this.m.R, d = m.lieu.longitude - l.longitude;
      p.x += (d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) * Math.cos(l.latitude) * R; p.z -= (m.lieu.latitude - l.latitude) * R;
      this.ici = { x: p.x, z: p.z, l: m.lieu };
      p.vx = p.vy = p.vz = 0; p.milieu = 'sol'; p.y = this.appui();
      this.version = version;
    } else if (version !== this.version) {
      // Le relief s'est affiné, ou s'est usé : il se repose dessus, il n'en tombe pas.
      this.version = version;
      if (p.milieu === 'sol') p.y = this.appui(); else p.y = Math.max(p.y, this.fond(p.x, p.z));
      if (this.seme) this.choses.reposer((x, z) => this.fond(x, z));
    }
    if (fin && !this.seme) {
      this.seme = true;
      this.choses.semer((i) => { const a = i * 2.1 + 0.6, r = 1.1 + 0.28 * i, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return [x, this.fond(x, z) + 0.12, z]; });
    }
    this.vus = vu ? 0 : this.vus + dt;
    const calme = this.etat === 'esprit' && p.milieu === 'sol' && this.gestes.sommeil > 0.99;
    if (!calme || this.vus < 0.5) {
      this.troncs = this.m.troncs(m.lieu).map((t) => ({ x: p.x + t.e, z: p.z - t.n, r: t.r }));
      this.betes = this.autourDeLui.betes(m.lieu).map((b) => ({ x: p.x + b.e, z: p.z - b.n, y: b.y, r: b.r, haut: b.haut }));
      // Un arbre a poussé sur lui, ou on l'a posé contre un tronc : il s'en écarte.
      for (const t of this.troncs) { const [x, z] = [p.x - t.x, p.z - t.z], d = Math.hypot(x, z); if (d < t.r + 0.21) { const k = (t.r + 0.23) / Math.max(d, 1e-3); p.x = t.x + (d > 1e-3 ? x * k : t.r + 0.23); p.z = t.z + z * k; } }
      this.avancer(dt);
      this.suivre(dt);
    }
    this.montrerCorps();
  }
  /** Ce qui le porte : la terre, la glace, ou l'eau elle-même. */
  private appui(): number { const { x, z } = this.prise; return Math.max(this.fond(x, z), this.place3.eau(x, z) ?? -1e9); }
  private montrerCorps(): void {
    const { x, z } = this.prise;
    for (const c of this.choses.tout) c.f.groupe.visible = this.seme && Math.hypot(c.p.x - x, c.p.z - z) < LOIN;
  }

  /** Sa place sur le globe, sa vitesse et ses forces : ce que perçoivent les bêtes, et ce que l'on dessine. */
  private suivre(dt: number): void {
    const p = this.prise, m = this.marche;
    if (p.x !== this.ici.x || p.z !== this.ici.z) { m.lieu = this.la(p.x, p.z); this.ici = { x: p.x, z: p.z, l: m.lieu }; }
    m.y = p.y; m.cap = Math.atan2(Math.cos(p.cap), -Math.sin(p.cap));
    m.v = [p.vx, -p.vz, p.vy];
    m.auSol = p.milieu === 'sol';
    m.etat = p.milieu === 'eau' ? 'nage' : p.milieu !== 'sol' ? 'air' : p.vitesse < 0.12 ? 'debout' : p.vitesse > 2.6 ? 'course' : 'marche';
    const eau = this.place3.eau(p.x, p.z);
    m.trempe = eau === null ? 0 : Math.max(0, eau - p.y);
    const f = eau !== null && p.y > eau - 0.05 ? { est: 0, nord: 0 } : this.facette(p.x, p.z), q = Math.hypot(f.est, f.nord, 1);
    m.normale = [-f.est / q, -f.nord / q, 1 / q];
    if (dt <= 0) return;
    const a: V3 = [(m.v[0] - this.vAvant[0]) / dt, (m.v[1] - this.vAvant[1]) / dt, m.auSol ? 0 : (m.v[2] - this.vAvant[2]) / dt];
    // L'instant où il quitte ou touche le sol est un choc, pas une force qui dure.
    if (p.milieu !== this.milieuAvant) a[2] = p.milieu === 'air' ? -this.m.g : 0;
    this.vAvant = [...m.v]; this.milieuAvant = p.milieu;
    const [we, wn] = [this.m.vent[0] * VENT_AU_SOL - m.v[0], this.m.vent[1] * VENT_AU_SOL - m.v[1]], k = p.milieu === 'eau' ? 0 : freinage(HUMAIN, 1.2) * Math.hypot(we, wn);
    m.a = a; m.parts = forcesDe(a, this.m.g, p.milieu, m.normale, [we * k, wn * k, 0]);
  }

  /** Ce que l'œil du monde doit savoir pour se mettre à sa place. */
  get oeilDuCorps(): Vue['corps'] {
    // Il dort : l'œil part de là où il était, il ne tombe pas avec lui.
    if (this.etat === 'esprit') return this.dernier;
    const { place: o, prise: p } = this, d = this.devant(), eau = this.place3.eau(o.x, o.z);
    return this.dernier = { lieu: this.marche.lieu, y: p.y, oeil: [o.x - p.x, o.y - p.y, o.z - p.z], devant: [d.x, d.y, d.z], fov: this.fov, recul: this.premiere ? 1.5 : Math.max(1.5, this.recul), plonge: eau !== null && o.y < eau };
  }
  /** Hauteur de l'œil au-dessus du sol ou de l'eau (m). */
  get altitudeOeil(): number { const { x, y, z } = this.place; return y - Math.max(this.fond(x, z), this.place3.eau(x, z) ?? -1e9); }

  /** `pied` : ses pieds dans l'image ; `k` : unités de l'image par mètre. */
  montrer(pied: THREE.Vector3, k: number, axiome: number, soleil: readonly number[], lumiere: Record<string, THREE.IUniform>): void {
    const p = this.prise, n = this.marche.normale;
    this.groupe.scale.setScalar(k);
    this.groupe.position.set(pied.x - p.x * k, pied.y - p.y * k, pied.z - p.z * k);
    this.papier.eclairer(lumiere, { soleil, pente: [-n[0] / n[2], n[1] / n[2]], zero: this.groupe.position.y, echelle: k, axiome, pres: this.pres * k });
  }
}
