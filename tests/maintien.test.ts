import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { IMMOBILE, Prise, type Commandes, type Lieu, type Posture } from '../src/marcheur/prise';
import { DESSINES } from '../src/style/arsenal';
import { Gestes } from '../src/style/gestes';
import { TENUES, type Etat } from '../src/style/maintien';
import { humanite } from './humanite';

const m = humanite(), plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null }, DT = 1 / 30;
type Nu = Omit<Etat, 'court' | 'marche' | 'ventre' | 'rampe' | 'bas' | 'pas' | 'air'>;
const PRET: Omit<Nu, 'n'> = { sortie: 1, joue: 0, mire: 0, secousse: 0, phase: -1, recharge: -1, lacet: 0, leve: 0, yeux: 0 };
const ADULTES = ['homme', 'femme', 'marcheur'] as const;
function porteur(nom: (typeof ADULTES)[number], posture: Posture, arme: Nu, o: Partial<Commandes> = {}, s = 1.5) {
  const c = m.corps[nom], p = new Prise(nom === 'marcheur' ? 'marcheur' : 'humain', c.haut / 1.73), g = new Gestes(m.mv, c, nom === 'femme'); let t = 0;
  p.posture = posture; g.arme = arme;
  const pas = () => { p.avancer(DT, { ...IMMOBILE, ...o }, plat); t += DT; g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut }); c.prendre(g.pose(p, t, { lacet: p.cap, leve: 0 }, c.haut)); };
  for (let i = 0; i < s / DT; i++) pas();
  return { c, p, g, pas, T: g.maintien };
}
const cas = (f: (nom: (typeof ADULTES)[number], n: (typeof DESSINES)[number], posture: Posture, ou: string) => void) => { for (const nom of ADULTES) for (const n of DESSINES) for (const posture of ['debout', 'accroupi', 'ventre'] as const) f(nom, n, posture, `${nom} ${n} ${posture}`); };

describe('tenir une arme', () => {
  it('en joue, les deux paumes sont sur l’arme, debout, baissé ou à plat ventre', () => {
    cas((nom, n, posture, ou) => { const { T } = porteur(nom, posture, { ...PRET, n, joue: 1, mire: 1 }); expect(T.ecart.r, `${ou} : droite`).toBeLessThan(0.015); expect(T.ecart.l, `${ou} : gauche`).toBeLessThan(0.03); });
  });
  it('la mire passe devant l’œil droit, et le canon va où il regarde', () => {
    cas((nom, n, posture, ou) => {
      for (const leve of [-0.3, 0, 0.35]) {
        const { T, c } = porteur(nom, posture, { ...PRET, n, joue: 1, mire: 1, leve: posture === 'ventre' ? leve / 3 : leve }), axe = new Vector3(1, 0, 0).applyQuaternion(T.q), l = posture === 'ventre' ? leve / 3 : leve;
        expect(Math.asin(axe.y), ou).toBeCloseTo(l, 3); expect(Math.abs(axe.z), ou).toBeLessThan(1e-3);
        const [ox, oy, oz] = c.oeilDroit, oeil = new Vector3(...c.suivre(m.mv.os.indexOf('head'), ox, oy, oz)); expect(oeil.distanceTo(T.oeil), `${ou} : l'œil`).toBeLessThan(0.02);
      }
    });
  });
  it('au repos, en marchant, en courant, la main droite tient la poignée et l’arme ne saute pas', () => {
    for (const n of ['assaut', 'pistolet', 'precision'] as const) for (const o of [{}, { avant: 1 }, { avant: 1, courir: true }]) {
      const a = porteur('homme', 'debout', { ...PRET, n }, o, 3); let avant = a.T.p.clone(), pire = 0;
      for (let i = 0; i < 60; i++) { a.pas(); expect(new Vector3(...a.c.pres('hand_r', [-0.085, -0.045, 0.01])).distanceTo(a.T.p), `${n} ${JSON.stringify(o)}`).toBeLessThan(0.05); pire = Math.max(pire, a.T.p.distanceTo(avant) / DT); avant = a.T.p.clone(); }
      /* En sprint, le bras qui tient un pistolet balance : elle va avec lui. */ expect(pire, `${n} ${JSON.stringify(o)}`).toBeLessThan(n === 'pistolet' && 'courir' in o ? 7 : 3);
    }
  });
  it('rien n’est brusque : ni la sortir, ni l’épauler, ni la recharger', () => {
    for (const n of ['assaut', 'pistolet', 'fusil'] as const) for (const [quoi, duree] of [['sortie', TENUES[n].longue ? 1.15 : 0.55], ['joue', 0.25], ['recharge', TENUES[n].longue ? 2.6 : 2.1]] as const) {
      const e: Nu = { ...PRET, n, [quoi]: 0 }, a = porteur('homme', 'debout', e), main = () => new Vector3(...a.c.joint('hand_l')); let p = a.T.p.clone(), l = main(), pire = 0, pireL = 0; const N = Math.round(duree / DT);
      for (let i = 1; i <= N; i++) { e[quoi] = i / N; a.pas(); pire = Math.max(pire, a.T.p.distanceTo(p) / DT); pireL = Math.max(pireL, main().distanceTo(l) / DT); p = a.T.p.clone(); l = main(); }
      expect(pire, `${n} ${quoi}`).toBeLessThan(6); expect(pireL, `${n} ${quoi} : main gauche`).toBeLessThan(6);
    }
  });
  it('rangée, une longue est dans son dos, une courte à sa hanche', () => {
    for (const n of DESSINES) { const { T, c } = porteur('homme', 'debout', { ...PRET, n, sortie: 0 }), dos = c.joint('spine_03'), hanche = c.joint('pelvis'); if (TENUES[n].longue) expect(T.p.x, n).toBeLessThan(dos[0] - 0.08); else { expect(Math.abs(T.p.y - hanche[1]), n).toBeLessThan(0.15); expect(T.p.z, n).toBeGreaterThan(0.12); } }
  });
});
