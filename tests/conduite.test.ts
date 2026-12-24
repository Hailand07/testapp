import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { CONDUITE, IMMOBILE, Prise, type Commandes, type Lieu } from '../src/marcheur/prise';
import { Gestes } from '../src/style/gestes';
import type { P3 } from '../src/style/pliage';
import { humanite } from './humanite';

const m = humanite(), { clips } = m.mv;
const plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null };
const DT = 1 / 60, OS = ['ball_l', 'ball_r', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'pelvis', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r'];
/** Un corps mené par la nouvelle conduite : à chaque instant, la place de ses articulations dans le monde. */
function acteur(nom: 'homme' | 'femme' | 'enfant' | 'marcheur' = 'homme') {
  const c = m.corps[nom], p = new Prise(nom === 'marcheur' ? 'marcheur' : 'humain', c.haut / 1.73), g = new Gestes(m.mv, c, nom === 'femme'); let t = 0;
  p.neuf = true; p.courbes = { quart: clips.quart_g.courbe!, demi: clips.demi_g.courbe!, freine: clips.freine_g.courbe!, freineDuree: clips.freine_g.duree };
  const instant = (o: Partial<Commandes> = {}, leve = 0) => {
    p.avancer(DT, { ...IMMOBILE, ...o }, plat); t += DT; g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut });
    c.prendre(g.pose(p, t, { lacet: p.cap, leve }, c.haut));
    const [k, s] = [Math.cos(p.cap), Math.sin(p.cap)];
    return { sol: [p.x, p.y, p.z] as P3, ...Object.fromEntries(OS.map((n) => { const [x, y, z] = c.joint(n); return [n, [p.x + x * k + z * s, p.y + y, p.z - x * s + z * k] as P3]; })) } as Record<string, P3>;
  };
  return { p, c, instant, durer: (s: number, o: Partial<Commandes> = {}) => Array.from({ length: Math.round(s / DT) }, () => instant(o)) };
}

describe('la nouvelle conduite', () => {
  it('l’allure suit la poussée : pas lent, pas vif, et jamais la course sans la demander', () => {
    for (const [n, v] of [[0.3, 0.3], [0.6, 0.6], [1, 1]]) { const a = acteur(); a.durer(3, { avant: n }); expect(a.p.vitesse).toBeCloseTo(CONDUITE.marche[0] * v * Math.sqrt(a.p.taille), 1); }
    const a = acteur(); a.durer(0.5, { avant: 1, courir: true }); expect(a.p.vitesse).toBeGreaterThan(4); a.durer(1, { avant: 1, courir: true }); expect(a.p.vitesse).toBeGreaterThan(5.8);
  });
  it('dans toutes les directions, son corps reste face au regard : il recule et va de côté sans se retourner', () => {
    for (const d of [Math.PI, Math.PI / 2, -Math.PI / 2, 2.4]) {
      const a = acteur(); a.durer(1.5, { avant: Math.cos(d), droite: Math.sin(d) });
      expect(Math.abs(a.p.cap)).toBeLessThan(0.05); expect(a.p.x * Math.cos(d) + a.p.z * Math.sin(d)).toBeGreaterThan(1); expect(Math.abs(-a.p.x * Math.sin(d) + a.p.z * Math.cos(d))).toBeLessThan(0.05);
    }
  });
  it('à reculons vers l’avant, d’un coup : il repart en moins d’une seconde', () => {
    const a = acteur(); a.durer(2, { avant: -1, courir: true }); expect(a.p.allure).toBeLessThan(-1.2); a.durer(0.8, { avant: 1, courir: true }); expect(a.p.allure).toBeGreaterThan(4);
  });
  it('aucun pas n’est joué en accéléré : à reculons, de côté et baissé, la cadence reste celle de la personne filmée', () => {
    const cadence = (n: string) => 1 / clips[n].duree;
    for (const nom of ['homme', 'femme', 'enfant'] as const) for (const [o, vif, bas] of [[{ avant: -1 }, 'course_b', false], [{ avant: -1, courir: true }, 'course_b', false], [{ droite: 1 }, 'course_d', false], [{ avant: 1 }, 'bas_vite', true], [{ avant: 1, courir: true }, 'bas_vite', true], [{ avant: -1 }, 'bas_b', true], [{ avant: -1, courir: true }, 'bas_b', true], [{ droite: 1, courir: true }, 'bas_d', true]] as const) {
      const a = acteur(nom); if (bas) a.p.prendre('accroupi'); a.durer(2, o); const c = a.p.cycle; a.durer(2, o);
      // Un corps plus petit fait des pas plus rapides, comme la racine de sa taille.
      expect(Math.abs(a.p.cycle - c) / 2 * Math.sqrt(a.p.taille), `${nom} ${JSON.stringify(o)} ${bas}`).toBeLessThan(cadence(vif) * 1.15);
    }
  });
  it('à reculons, de biais comme tout droit : aucune direction ne le fait courir en arrière', () => {
    for (const nom of ['homme', 'enfant'] as const) for (const bas of [false, true]) for (const courir of [false, true]) for (let g = 105; g <= 255; g += 15) {
      const d = (g * Math.PI) / 180, o = { avant: Math.cos(d), droite: Math.sin(d), courir }, a = acteur(nom); if (bas) a.p.prendre('accroupi'); a.durer(2, o); const c = a.p.cycle, dit = `${nom} ${g}° ${bas} ${courir}`; a.durer(2, o);
      expect(Math.abs(a.p.cycle - c) / 2 * Math.sqrt(a.p.taille), dit).toBeLessThan(1.15 / clips[bas ? 'bas_b' : 'course_b'].duree); if (g >= 120 && g <= 240) expect(a.p.vitesse, dit).toBeLessThan(1.4);
    }
  });
  it('baissé, il regarde devant lui, et sa tête suit la vue de haut en bas', () => {
    for (const o of [{}, { avant: 1 }, { avant: -1 }, { droite: 1 }, { avant: 1, courir: true }]) {
      const hausse = (leve: number) => { const a = acteur(); a.p.prendre('accroupi'); a.durer(1.5, o); let s = 0; for (let i = 0; i < 90; i++) { a.instant(o, leve); const [x, y] = [a.c.pres('head', [0, 0, 0]), a.c.pres('head', [0, 0, 0.1])], v = [0, 1, 2].map((k) => y[k] - x[k]); if (i >= 45) s += Math.atan2(v[1], Math.hypot(v[0], v[2])) / 45; } return s; };
      const [bas, droit, haut] = [-0.6, -0.12, 0.5].map(hausse), dit = JSON.stringify(o);
      expect(Math.abs(droit), dit).toBeLessThan(0.21); expect(haut - droit, dit).toBeGreaterThan(0.2); expect(droit - bas, dit).toBeGreaterThan(0.2);
    }
  });
  it('baissé, demander la course presse un peu le pas et ne le relève pas ; à reculons aussi', () => {
    for (const bas of [true, false]) { const a = acteur(); if (bas) a.p.prendre('accroupi'); const o = { avant: bas ? 1 : -1 }; a.durer(2, o); const v = a.p.vitesse; a.durer(2, { ...o, courir: true }); expect(a.p.posture).toBe(bas ? 'accroupi' : 'debout'); expect(a.p.vitesse).toBeGreaterThan(v * 1.2); expect(a.p.vitesse).toBeLessThan(v * 1.6); }
  });
  it('en courant, chaque main passe devant la poitrine puis derrière le dos, à l’inverse du pied du même côté', () => {
    const a = acteur(); a.durer(3, { avant: 1, courir: true }); const L = a.durer(1.3, { avant: 1, courir: true });
    for (const c of ['l', 'r']) { const d = L.map((r) => r[`hand_${c}`][0] - r.pelvis[0]), p = L.map((r) => r[`foot_${c}`][0] - r.pelvis[0]), m = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length, [u, v] = [m(d), m(p)];
      expect(Math.max(...d)).toBeGreaterThan(0.35); expect(Math.min(...d)).toBeLessThan(0.05); expect(d.reduce((s, x, i) => s + (x - u) * (p[i] - v), 0)).toBeLessThan(0); }
  });
  it('immobile, la tête suit d’abord ; au-delà, les pieds se retournent du bon côté ; en marchant, il suit tout de suite', () => {
    const a = acteur(); a.durer(1, { lacet: 0.7 }); expect(a.p.cap).toBe(0);
    for (const s of [1, -1]) { const b = acteur(); b.instant({ lacet: 1.5 * s }); expect(b.p.pivot).not.toBeNull(); b.durer(1, { lacet: 1.5 * s }); expect(b.p.cap).toBeCloseTo(1.5 * s, 1); }
    const c = acteur(); c.durer(1, { avant: 1 }); c.durer(0.35, { avant: 1, lacet: 1 }); expect(c.p.cap).toBeGreaterThan(0.85);
  });
  it('lancé, il freine en moins de deux secondes et de quatre mètres', () => {
    const a = acteur(); a.durer(3, { avant: 1, courir: true }); const x = a.p.x; a.durer(0.7); expect(a.p.arret).not.toBeNull(); a.durer(1.5); expect(a.p.vitesse).toBeLessThan(0.05); expect(a.p.x - x).toBeLessThan(4);
  });
  it('le pied posé ne glisse pas, au pas lent, au pas vif, en course et baissé', () => {
    for (const nom of ['homme', 'femme', 'enfant'] as const) for (const o of [{ avant: 0.5 }, { avant: 1 }, { avant: 1, courir: true }, { avant: 1, bas: true }, { avant: 0.4, bas: true }, { avant: -1 }, { avant: -1, bas: true }, { droite: 1 }, { droite: -1 }, { droite: 1, bas: true }]) {
      const a = acteur(nom); if ('bas' in o) a.p.prendre('accroupi'); a.durer(3, o); const L = a.durer(2.5, o);
      // Seul compte le pied qui touche : en courant, il y a des instants où aucun ne porte.
      const ras = Math.min(...L.flatMap((r) => [r.ball_l[1], r.ball_r[1]])) + 0.012, v = L.slice(1).flatMap((r, i) => ['ball_l', 'ball_r'].filter((q) => r[q][1] < ras && L[i][q][1] < ras).map((q) => Math.hypot(r[q][0] - L[i][q][0], r[q][2] - L[i][q][2]) / DT)).sort((x, y) => x - y);
      expect(v[v.length >> 1], `${nom} ${JSON.stringify(o)}`).toBeLessThan(Math.max(0.12, a.p.vitesse * ('bas' in o || 'droite' in o ? 0.26 : 0.1)));
    }
  });
  // Quitter le sol est un vrai choc pour tout le corps : on regarde les gestes, pas l'envol.
  it('rien ne saute d’une image à l’autre : départ, arrêt, demi-tour, virage, saut lancé, se baisser', () => {
    for (const nom of ['homme', 'enfant', 'marcheur'] as const) {
      const a = acteur(nom), L = [...a.durer(0.5), ...a.durer(1.5, { avant: 1 }), ...a.durer(2, { avant: 1, courir: true }), ...a.durer(0.1, { avant: 1, courir: true, sauter: true }), ...a.durer(1.5, { avant: 1, courir: true }), ...a.durer(2.2), ...a.durer(1.5, { avant: -1 }), ...a.durer(0.8, { avant: 1, courir: true }), ...a.durer(0.8, { droite: 1, courir: true }), ...a.durer(0.8, { droite: -1 }), ...a.durer(0.4), ...a.durer(1.2, { lacet: 2 }), ...a.durer(0.6, { lacet: 2 })];
      a.p.prendre('accroupi'); L.push(...a.durer(1.5), ...a.durer(1, { avant: 1 }), ...a.durer(0.7, { droite: 1 }), ...a.durer(0.7, { avant: -1 }));
      let pire = 0, ou = ''; L.slice(2).forEach((r, i) => { for (const o of OS) { const d = Math.hypot(...[0, 1, 2].map((k) => r[o][k] - 2 * L[i + 1][o][k] + L[i][o][k] - (k === 1 ? r.sol[1] - 2 * L[i + 1].sol[1] + L[i].sol[1] : 0))); if (d > pire) { pire = d; ou = `${nom} ${o} à ${(i * DT).toFixed(2)} s`; } } });
      expect(pire, ou).toBeLessThan(0.1);
    }
  });
  it('en sautant dans sa course, le corps reste au-dessus de sa place', () => {
    const a = acteur(); a.durer(2.5, { avant: 1, courir: true });
    for (let i = 0; i < 80; i++) { const r = a.instant({ avant: 1, courir: true, sauter: i < 5 }); expect(Math.hypot(r.pelvis[0] - a.p.x, r.pelvis[2] - a.p.z)).toBeLessThan(0.35); }
  });
  const allonge = (nom: 'homme' | 'femme' | 'enfant' | 'marcheur') => { const a = acteur(nom); a.durer(0.5); a.p.prendre('ventre'); a.durer(3.5); return a; };
  const plan = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[2] - b[2]) / DT;
  it('à plat ventre, ce sont ses mains et ses genoux qui le tirent : l’appui tient sa place, et le corps passe par-dessus', () => {
    for (const nom of ['homme', 'femme', 'enfant', 'marcheur'] as const) for (const o of [{ avant: 1 }, { avant: -1 }, { droite: 1 }, { droite: -1 }]) {
      const a = allonge(nom); a.durer(3, o); const R = a.durer(5, o), dit = `${nom} ${JSON.stringify(o)}`, mains = [0, 0]; let tenu = 0, [lent, vif] = [9, 0];
      for (let i = 1; i < R.length; i++) {
        const [g, d] = ['hand_l', 'hand_r'].map((n) => plan(R[i][n], R[i - 1][n])), v = plan(R[i].pelvis, R[i - 1].pelvis);
        if (Math.min(g, d) < 0.17) tenu++; if (g < 0.17) mains[0]++; if (d < 0.17) mains[1]++; lent = Math.min(lent, v); vif = Math.max(vif, v);
        for (const n of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) expect(R[i][n][1], `${dit} ${n}`).toBeGreaterThan(0.005);
      }
      expect(tenu / R.length, dit).toBeGreaterThan(0.85); for (const n of mains) expect(n / R.length, dit).toBeGreaterThan(0.35);
      // Il avance par poussées, jamais d'un glissement régulier.
      expect(vif / Math.max(lent, 0.01), dit).toBeGreaterThan(1.6); expect(Math.max(...R.map((r) => r.head[1])), dit).toBeLessThan(0.6 * a.p.taille);
    }
  });
  it('à plat ventre, il va de tous côtés sans changer de direction ; à l’arrêt, il pivote sur place vers ce qu’il regarde', () => {
    for (const d of [0, 1, Math.PI / 2, -Math.PI / 2, 2.6, Math.PI]) {
      const a = allonge('homme'), o = { avant: Math.cos(d), droite: Math.sin(d) }; a.durer(1.5, o); const { x, z } = a.p; a.durer(3, o); const [dx, dz] = [a.p.x - x, a.p.z - z];
      expect(Math.abs(a.p.cap), `${d}`).toBeLessThan(0.02); expect(Math.atan2(dz, dx) - (d > 3 ? Math.sign(dz) * Math.PI : d), `${d}`).toBeCloseTo(0, 1); expect(Math.hypot(dx, dz), `${d}`).toBeGreaterThan(0.75);
    }
    const a = allonge('homme'), c = a.p.cycle; a.durer(4, { lacet: 2 }); expect(a.p.cap).toBeCloseTo(2, 0); expect(a.p.cycle - c).toBeGreaterThan(0.3); expect(a.p.vitesse).toBeLessThan(0.01);
  });
  it('à plat ventre, rien de brusque : il part et change de sens en douceur, et ses membres ne claquent pas', () => {
    for (const nom of ['homme', 'femme', 'enfant', 'marcheur'] as const) {
      const a = allonge(nom); let v = 0, q = a.instant();
      for (const o of [{ avant: 1 }, { droite: 1 }, { droite: -1 }, { avant: -1 }, { avant: 0.7, droite: 0.7 }, {}]) for (let i = 0; i < 100; i++) {
        const r = a.instant(o); expect(Math.abs(a.p.vitesse - v) / DT, `${nom} élan`).toBeLessThan(1.6); v = a.p.vitesse;
        for (const n of ['hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'pelvis', 'head']) expect(Math.hypot(...[0, 1, 2].map((k) => r[n][k] - q[n][k])) / DT, `${nom} ${JSON.stringify(o)} ${i} ${n}`).toBeLessThan(n === 'pelvis' || n === 'head' ? 1.2 : 3.3);
        q = r;
      }
    }
  });
  it('au ras du sol, le genou et le coude plient dans leur sens, et l’omoplate suit le bras', () => {
    const { mv, corps } = humanite(), c = corps.homme, J = (o: string) => { const [x, y, z] = c.joint(o); return new Vector3(-z, y, x); };
    for (const n of ['rampe', 'rampe_b', 'rampe_g', 'rampe_d', 'ventre']) for (let i = 0; i < 48; i++) {
      const p = mv.lire(n, i / 48, mv.pose()), Q: Quaternion[] = []; c.prendre(p); mv.os.forEach((_, k) => { const q = new Quaternion().fromArray(p.q, k * 4), m = mv.parent[k]; Q[k] = m < 0 ? q : Q[m].clone().multiply(q); });
      for (const s of ['l', 'r']) for (const [h, g, b, max] of [['thigh', 'calf', 'foot', 0.7], ['upperarm', 'lowerarm', 'hand', 1.35]] as const) {
        const [A, B, C] = [h, g, b].map((o) => J(`${o}_${s}`)), pli = B.clone().sub(A).normalize().cross(C.sub(B).normalize()), dit = `${n} ${i} ${g}_${s}`; expect(B.y, dit).toBeGreaterThan(0.04);
        if (pli.length() > 0.4) expect(pli.normalize().angleTo(new Vector3(1, 0, 0).applyQuaternion(Q[mv.os.indexOf(`${h}_${s}`)])), dit).toBeLessThan(max);
      }
    }
  });
  it('à plat ventre, la cadence reste celle de la personne filmée, et le regard porte devant', () => {
    for (const nom of ['homme', 'femme', 'enfant'] as const) for (const [o, n] of [[{ avant: 1 }, 'rampe'], [{ avant: -1 }, 'rampe_b'], [{ droite: 1 }, 'rampe_d'], [{ droite: -1 }, 'rampe_g'], [{}, '']] as const) {
      const a = allonge(nom); a.durer(2, o); const c = a.p.cycle; let s = 0; for (let i = 0; i < 180; i++) { a.instant(o); const [x, y] = [a.c.pres('head', [0, 0, 0]), a.c.pres('head', [0, 0, 0.1])]; s += Math.atan2(y[1] - x[1], Math.hypot(y[0] - x[0], y[2] - x[2])) / 180; }
      expect(Math.abs(s), `${nom} ${n}`).toBeLessThan(0.35); if (n) expect((a.p.cycle - c) / 3 * clips[n].duree * Math.sqrt(a.p.taille), `${nom} ${n}`).toBeLessThan(1.65);
    }
  });
  it('il se couche et se relève par ses mains, sans à-coup : une fois posées, elles ne bougent plus', () => {
    for (const nom of ['homme', 'femme', 'enfant'] as const) for (const leve of [false, true]) {
      const a = leve ? allonge(nom) : acteur(nom); if (!leve) a.durer(0.5); a.p.prendre('ventre'); let q = a.instant(), pose = 0;
      for (let i = 0; i < 210; i++) { const r = a.instant(); for (const n of ['pelvis', 'head']) expect(Math.hypot(...[0, 1, 2].map((k) => r[n][k] - q[n][k]) as P3) / DT, `${nom} ${leve} ${n}`).toBeLessThan(4); if (r.hand_l[1] < 0.08 && r.pelvis[1] > 0.3 * a.p.taille && plan(r.hand_l, q.hand_l) < 0.2) pose++; q = r; }
      expect(pose * DT, `${nom} ${leve}`).toBeGreaterThan(0.3);
    }
  });
});
