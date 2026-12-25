import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solide } from '../outils/prises';
import { Champ } from '../outils/saisie';
import { IMMOBILE, Prise, type Lieu } from '../src/marcheur/prise';
import { Gestes } from '../src/style/gestes';
import { dureeRecharge, image } from '../src/style/maniement';
import type { Etat } from '../src/style/maintien';
import { culasse, dehors, J, PUITS } from '../src/style/recharge';
import { humanite } from './humanite';

/** AXIOME : deux corps ne se traversent pas. La vraie peau de chaque corps, dans sa vraie pose, contre les vraies facettes de l'arme. */
const m = humanite(), plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null }, DT = 1 / 30, CORPS = Object.keys(m.corps);
type Nu = Omit<Etat, 'court' | 'marche' | 'ventre' | 'rampe' | 'bas' | 'pas' | 'air'>;
const EN_JOUE: Omit<Nu, 'n'> = { sortie: 1, joue: 1, mire: 1, garde: 1, secousse: 0, phase: -1, recharge: -1, lacet: 0, leve: 0, yeux: 0 };
function porteur(nom: string, arme: Nu) {
  const c = m.corps[nom], p = new Prise(nom === 'marcheur' ? 'marcheur' : 'humain', c.haut / 1.73), g = new Gestes(m.mv, c, false); let t = 0; g.arme = arme;
  const pas = () => { p.avancer(DT, IMMOBILE, plat); t += DT; g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut }); c.prendre(g.pose(p, t, { lacet: p.cap, leve: 0 }, c.haut)); }; for (let i = 0; i < 30; i++) pas(); return { c, pas, T: g.maintien };
}
const os = (c: (typeof m.corps)[string], i: number) => c.tenu(i).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
/** La peau des doigts et de la paume d'un côté, vue de l'arme. */
function peau(c: (typeof m.corps)[string], s: 'l' | 'r', a: { p: Vector3; q: Quaternion }): Vector3[] {
  const r = m.mv.os.map((o) => new RegExp(`^(hand|thumb_0.|index_0.|middle_0.|ring_0.|pinky_0.)_${s}$`).test(o)), P = c.sommets(c.patron(() => 0)).points, q = a.q.clone().invert(), V: Vector3[] = [];
  for (let i = 0; i < c.peau; i++) if (r[os(c, i)]) V.push(new Vector3(P[i][0], P[i][1], P[i][2]).sub(a.p).applyQuaternion(q)); return V;
}
const entre = (V: Vector3[], C: Champ) => -Math.min(...V.map((v) => C.lire(v))) * 1000;

describe('deux corps ne se traversent pas', () => {
  it('la distance à un solide est juste, dedans comme dehors, même fait de deux morceaux accolés', () => {
    const boite = (x0: number, x1: number) => { const P = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1 ? x1 : x0, k & 2 ? 0.02 : -0.02, k & 4 ? 0.02 : -0.02]), F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]; return [P, F.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]])] as const; };
    const C = new Champ(new Vector3(-0.05, -0.05, -0.05), new Vector3(0.05, 0.05, 0.05)).ajouter(...boite(-0.02, 0)).ajouter(...boite(0, 0.02)).unir();
    expect(C.lire(new Vector3(0.03, 0, 0))).toBeCloseTo(0.01, 3); expect(C.lire(new Vector3(0, 0.026, 0))).toBeCloseTo(0.006, 3); expect(C.lire(new Vector3(0, 0, 0))).toBeLessThan(-0.017); expect(C.lire(new Vector3(0, 0.015, 0))).toBeCloseTo(-0.005, 2);
  });
  for (const n of ['pistolet', 'barillet'] as const) it(`${n} : aucune main n'entre dans l'arme de plus de 3 mm, pour tous les corps, et chacune la touche`, () => {
    const arme = solide(n), dit: string[] = []; let pire = 0;
    for (const nom of CORPS) for (const joue of [1, 0]) { const { c, T } = porteur(nom, { ...EN_JOUE, n, joue }); for (const s of ['l', 'r'] as const) { const V = peau(c, s, T), e = entre(V, arme); pire = Math.max(pire, e); dit.push(`${nom} ${joue} ${s} ${e.toFixed(1)}`); expect(V.filter((v) => arme.lire(v) < 0.002).length, `${nom} ${s} la touche`).toBeGreaterThan(s === 'r' ? 12 : 2); } }
    expect(pire, dit.join(' | ')).toBeLessThan(3);
  });
  it('chaque articulation reste dans ses amplitudes humaines', () => {
    for (const nom of CORPS) for (const n of ['pistolet', 'barillet'] as const) {
      const { c } = porteur(nom, { ...EN_JOUE, n }), p = (o: string) => new Vector3(...c.joint(o));
      for (const s of ['l', 'r']) for (const d of ['index', 'middle', 'ring', 'pinky']) { const [W, A, B, C] = [`hand_${s}`, `${d}_01_${s}`, `${d}_02_${s}`, `${d}_03_${s}`].map(p), a = A.clone().sub(W), b = B.clone().sub(A), e = C.clone().sub(B); expect(a.angleTo(b), `${nom} ${n} ${d} ${s}`).toBeLessThan(1.75); expect(b.angleTo(e), `${nom} ${n} ${d} ${s}`).toBeLessThan(1.95); }
    }
  });
  it('pendant la recharge, la main gauche ne traverse ni l’arme, ni le chargeur ; elle les touche quand elle les mène', () => {
    const corps = solide('pistolet', { garde: (x) => x !== 'le chargeur', boite: [new Vector3(-0.19, -0.16, -0.09), new Vector3(0.12, 0.13, 0.09)] }), ouvert = solide('pistolet', { ouverte: true, garde: (x) => x !== 'le chargeur', boite: [new Vector3(-0.19, -0.16, -0.09), new Vector3(0.12, 0.13, 0.09)] }), mag = solide('pistolet', { garde: (x) => x === 'le chargeur', boite: [new Vector3(-0.19, -0.16, -0.09), new Vector3(0.12, 0.13, 0.09)] }), dit: string[] = []; let pire = 0;
    for (const nom of ['homme', 'femme', 'marcheur']) { const e: Nu = { ...EN_JOUE, n: 'pistolet', recharge: 0, vide: true }, a = porteur(nom, e), N = Math.round(dureeRecharge('pistolet', true, 8) / DT);
      for (let i = 0; i <= N; i++) { e.recharge = Math.min(0.999, i / N); a.pas(); const j = image('pistolet', e.recharge, true, 8), V = peau(a.c, 'l', a.T), { neuf } = a.T.courte, q = neuf.q.clone().invert(), W = V.map((v) => v.clone().sub(neuf.p).applyQuaternion(q)), tient = (j > J.prend && j < J.tient) || (j > J.pousse && j < J.quitte), tire = j > J.tire && j < J.lacheCulasse, A = entre(V, j < J.ferme ? ouvert : corps), B = j > J.prend /* avant, il est encore dans le cuir */ ? entre(W, mag) : 0; pire = Math.max(pire, A, B); if (Math.max(A, B) > 2) dit.push(`${nom} ${j.toFixed(1)} arme ${A.toFixed(1)} chargeur ${B.toFixed(1)}`);
        if (tient) expect(W.filter((v) => mag.lire(v) < 0.005).length, `${nom} tient le chargeur ${j}`).toBeGreaterThan(0); if (tire) expect(V.filter((v) => ouvert.lire(v) < 0.005).length, `${nom} tient la culasse ${j}`).toBeGreaterThan(2); } }
    expect(pire, dit.join(' | ')).toBeLessThan(4);
  }, 90000);
  it('le chargeur neuf entre dans l’axe du puits et ne recule jamais ; la culasse reste ouverte jusqu’à ce que la main la lâche', () => {
    let d = 9; for (let j = J.sous; j < J.fin; j += 0.25) { expect(dehors(j)).toBeLessThanOrEqual(d); d = dehors(j); } expect(d).toBe(0); expect(PUITS.y).toBeLessThan(-0.95); expect(culasse(J.tire)).toBe(1); expect(culasse(J.lacheCulasse)).toBeCloseTo(1.07, 3); expect(culasse(J.ferme)).toBe(0);
  });
});
