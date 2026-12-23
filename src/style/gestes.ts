import type { Prise } from '../marcheur/prise';
import { ecart } from '../marcheur/prise';
import { accroupi, assis, base, clin, epaule, FOULEE, marche, repos, type Sq } from './humain';
import { doux, melanger, plus, souffle, type P3, type Pliage } from './pliage';

/**
 * Du corps que l'on mène à sa pose : chaque état a la sienne, et l'on passe de l'une à l'autre sans saut.
 * La main 0 est la droite.
 */
const NOMS = ['marche', 'course', 'bas', 'assis', 'couche', 'nage', 'vol', 'air', 'garde', 'main', 'porte'] as const;
type Part = (typeof NOMS)[number];
const vers = (a: number, b: number, dt: number, v: number) => { const x = a + (b - a) * (1 - Math.exp(-dt * v)); return Math.abs(x - b) < 1e-3 ? b : x; };

export class Gestes {
  part = Object.fromEntries(NOMS.map((n) => [n, 0])) as Record<Part, number>;
  /** Sommeil : 0 éveillé, 1 couché. Un corps que l'on quitte s'effondre ; un corps qui se couche fait le même chemin, plus lentement. */
  sommeil = 0;
  /** Bascule vers l'avant (rad) : nager, filer dans l'air. */
  plonge = 0;
  /** Longueur de ses jambes, par rapport à un adulte : elle règle sa foulée. */
  large = 1;
  /** À la première personne, il tient ce qu'il porte plus haut : on le voit. */
  premiere = false;

  avancer(dt: number, p: Prise, o: { dort: boolean; main: boolean; porte: boolean }): void {
    const w = this.part;
    const sol = p.milieu === 'sol';
    const v = p.vitesse;
    const but: Record<Part, number> = {
      marche: sol ? Math.min(1, v / (0.55 * Math.sqrt(p.taille))) : 0,
      course: Math.min(1, Math.max(0, (v / Math.sqrt(p.taille) - 1.7) / 2.2)),
      bas: sol && p.posture === 'accroupi' ? 1 : 0, assis: sol && p.posture === 'assis' && !o.dort ? 1 : 0, couche: p.posture === 'couche' || o.dort ? 1 : 0,
      nage: p.milieu === 'eau' ? 1 : 0, vol: p.milieu === 'vol' ? 1 : 0, air: p.milieu === 'air' ? 1 : 0,
      garde: p.garde ? 1 : 0, main: o.main ? 1 : 0, porte: o.porte ? 1 : 0,
    };
    for (const n of NOMS) w[n] = vers(w[n], but[n], dt, n === 'air' || n === 'garde' ? 12 : n === 'marche' ? 10 : 6);
    this.sommeil = Math.min(1, Math.max(0, this.sommeil + (but.couche ? dt / (o.dort ? 1.5 : 2.2) : -dt / 1.5)));
    const file = Math.min(1, v / 7);
    this.plonge = vers(this.plonge, p.milieu === 'eau' ? 0.45 + 0.95 * Math.min(1, v / 0.8) : p.milieu === 'vol' ? 1.25 * file : 0, dt, 5);
    // Le pas avance de la distance parcourue : le pied posé ne glisse pas.
    const foulee = (FOULEE.marche + (FOULEE.course - FOULEE.marche) * w.course) * this.large * (1 - 0.35 * w.bas);
    p.cycle += (sol ? (Math.sign(p.allure) || 1) * v / foulee : p.milieu === 'eau' ? 0.35 + v * 0.45 : 0) * dt;
  }

  pose(p: Prise, t: number, regard: { lacet: number; leve: number }): Sq {
    const w = this.part;
    let s = repos(t);
    if (w.marche) s = melanger(s, w.course ? melanger(marche(p.cycle, 0), marche(p.cycle, 1), w.course) : marche(p.cycle, 0), w.marche);
    if (w.bas) {
      // Immobile, il s'accroupit sur ses talons ; en marche, il avance les genoux pliés.
      const m = marche(p.cycle, 0);
      const a = accroupi(t);
      a.mains = [[0.17, 0.42, 0.17], [0.17, 0.42, -0.17]]; a.coudes = [[-0.6, -0.4, 1], [-0.6, -0.4, -1]];
      const d: P3 = [0.13, -0.33, 0];
      m.bassin = plus(m.bassin, [-0.05, -0.27, 0]); m.poitrine = plus(m.poitrine, d); m.tete = plus(m.tete, [0.24, -0.38, 0]);
      m.mains = [plus(m.mains[0], d), plus(m.mains[1], d)];
      s = melanger(s, melanger(a, m, w.marche), doux(w.bas));
    }
    if (w.assis) {
      const a = assis(t);
      a.mains = [[0.24, 0.29, 0.19], [0.24, 0.29, -0.19]]; a.coudes = [[-0.5, -1, 0.5], [-0.5, -1, -0.5]]; a.paumes = [-1.4, -1.4]; a.doigts = [0.45, 0.45];
      s = melanger(s, a, doux(w.assis));
    }
    if (w.air) {
      const m = base();
      const u = Math.max(-1, Math.min(1, p.vy / 3));
      m.bassin = [0, 0.93, 0]; m.poitrine = [0.05, 1.27, 0]; m.tete = [0.1, 1.57, 0];
      m.chevilles = [[0.14, 0.3 - 0.06 * u, 0.1], [-0.2, 0.2 + 0.06 * u, -0.1]]; m.pas = [-0.35, -0.8]; m.orteils = [-0.35, -0.6];
      m.mains = [[0.18, 1.12 - 0.12 * u, 0.42], [0.12, 1.16 - 0.12 * u, -0.44]]; m.coudes = [[-0.7, -0.6, 0.4], [-0.7, -0.6, -0.4]];
      s = melanger(s, m, w.air);
    }
    if (w.nage) {
      const m = base();
      m.poitrine = [0.01, 1.28, 0]; m.tete = [0.04, 1.59, 0]; m.leveT = 0.75 * Math.min(1, this.plonge);
      for (const i of [0, 1]) {
        const c = i ? -1 : 1;
        const a = Math.PI * 2 * (p.cycle + i * 0.5);
        const e = epaule(m, 1, i);
        // Le bras passe devant, tire l'eau, puis revient.
        m.mains[i] = plus(e, [0.42 * Math.sin(a) + 0.06, -0.44 * Math.cos(a), 0.07 * c]);
        m.coudes[i] = [-0.3, -0.2, c];
        const b = 0.15 * Math.sin(Math.PI * 2 * p.cycle * 3 + i * Math.PI);
        m.chevilles[i] = [b, 0.09, 0.075 * c]; m.pas[i] = -1.1; m.orteils[i] = -1.1; m.doigts[i] = 0.05;
      }
      m.lacetP = 0.3 * Math.sin(Math.PI * 2 * p.cycle);
      s = melanger(s, m, w.nage);
    }
    if (w.vol) {
      const m = base();
      const k = Math.min(1, this.plonge);
      const o = 0.02 * souffle(t * 1.1, 4);
      m.bassin = [0, 0.95, 0]; m.poitrine = [0.01, 1.29, 0]; m.tete = [0.045, 1.6, 0]; m.leveT = 0.7 * k;
      m.chevilles = [[0.04 - 0.05 * k + o, 0.1, 0.07], [-0.1 - o, 0.17 - 0.06 * k, -0.07]]; m.pas = [-0.9, -1.1]; m.orteils = [-0.9, -1.1];
      m.mains = [[-0.05 - 0.12 * k, 0.86 + o, 0.36 - 0.12 * k], [-0.05 - 0.12 * k, 0.86 - o, -0.36 + 0.12 * k]]; m.coudes = [[-1, 0, 0.3], [-1, 0, -0.3]];
      s = melanger(s, m, w.vol);
    }
    // Les genoux encaissent l'arrivée au sol.
    if (p.amorti > 0.01) { const d = 0.26 * p.amorti; s.bassin = plus(s.bassin, [-0.5 * d, -d, 0]); s.poitrine = plus(s.poitrine, [0.25 * d, -1.05 * d, 0]); s.tete = plus(s.tete, [0.5 * d, -1.1 * d, 0]); s.mains = [plus(s.mains[0], [0, -d, 0]), plus(s.mains[1], [0, -d, 0])]; }

    // --- Ce que font les bras, par-dessus ---
    const main = (i: 0 | 1, d: P3, coude: P3, k: number, doigts: number, paume = 0): void => {
      s.mains[i] = melanger(s.mains[i], plus(s.poitrine, d), k); s.coudes[i] = melanger(s.coudes[i], coude, k);
      s.doigts[i] = melanger(s.doigts[i], doigts, k); s.paumes[i] = melanger(s.paumes[i], paume, k);
    };
    if (w.porte) main(0, this.premiere ? [0.42, 0.07, 0.2] : [0.24, -0.16, 0.2], [-0.5, -1, 0.3], w.porte * (1 - w.nage), 0.7);
    if (w.garde) {
      s.bassin = plus(s.bassin, [-0.05 * w.garde, -0.07 * w.garde, 0]); s.poitrine = plus(s.poitrine, [-0.03 * w.garde, -0.07 * w.garde, 0]); s.tete = plus(s.tete, [0, -0.09 * w.garde, 0]);
      main(0, [0.3, 0.27, 0.06], [0.25, -1, 0.5], w.garde, 0.9, -0.5); main(1, [0.34, 0.2, -0.07], [0.25, -1, -0.5], w.garde, 0.9, -0.5);
    }
    if (w.main) main(0, [0.2, 0.52 + 0.015 * souffle(t, 3), 0.27], [0.2, -0.6, 1], doux(w.main), 0.05, -1.2);
    if (p.action) {
      const f = p.action.t;
      if (p.action.nom === 'frapper' || p.action.nom === 'lancer') {
        const haut = p.action.nom === 'lancer' ? 0.32 : 0;
        const k = Math.min(1, f / 0.15, (1 - f) / 0.35);
        const arme = doux(f / 0.3) * (1 - doux((f - 0.3) / 0.18));
        const part = doux((f - 0.3) / 0.18);
        s.lacetP += k * (-0.45 * arme + 0.55 * part);
        const d: P3 = [-0.12 * arme + 0.52 * part + 0.05, 0.02 + haut * (1 - 0.5 * part) + 0.03 * arme, 0.26 - 0.22 * part];
        main(0, d, [-0.6, -0.5 + haut, 1], k, p.action.nom === 'lancer' ? 0.7 * (1 - part) : 1);
        s.poitrine = plus(s.poitrine, [0.07 * part * k, 0, 0]); s.tete = plus(s.tete, [0.08 * part * k, 0, 0]);
      } else {
        const k = doux(Math.min(f, 1 - f) / 0.42);
        const b = accroupi(t);
        b.mains[0] = [0.4, 0.14, 0.12]; b.coudes[0] = [-0.4, 0.2, 1]; b.poitrine = [0.1, 0.55, 0]; b.tete = [0.27, 0.79, 0]; b.leveT = -0.4; b.doigts[0] = 0.6;
        s = melanger(s, b, k);
      }
    }
    // Le visage va vers ce que l'on regarde, autant que le cou le permet.
    const libre = (1 - this.sommeil) * (p.action && p.action.nom !== 'frapper' && p.action.nom !== 'lancer' ? 0.2 : 1);
    s.lacetT = melanger(s.lacetT, Math.max(-1.1, Math.min(1.1, ecart(p.cap, regard.lacet))), 0.85 * libre);
    s.leveT = melanger(s.leveT, s.leveT + Math.max(-0.6, Math.min(0.6, regard.leve)), libre * (1 - w.nage));
    s.yeux = clin(t);
    if (this.sommeil > 0) {
      s = melanger(s, accroupi(t), 0.55 * Math.sin(Math.PI * Math.min(1, this.sommeil * 1.15)));
      if (this.sommeil > 0.5) { const l = repos(0); l.lacetT = 0.4; s = melanger(s, l, doux(this.sommeil * 2 - 1)); }
      s.yeux *= 1 - doux(this.sommeil * 2);
    }
    return s;
  }
  /** Bascule le corps vers l'avant autour de ses hanches, pour nager ou filer. */
  basculer(p: Pliage, taille: number): Pliage {
    if (Math.abs(this.plonge) < 0.01) return p;
    const [c, q] = [Math.cos(this.plonge), Math.sin(this.plonge)];
    const h = 1.15 * taille;
    // À la nage, le dos et la tête affleurent.
    const leve = h + 0.13 * taille * this.part.nage;
    return p.placer(([x, y, z]) => [x * c + (y - h) * q, leve - x * q + (y - h) * c, z]);
  }
}
