import { writeFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solide } from '../outils/prises';
import { Champ } from '../outils/saisie';
import { IMMOBILE, Prise, type Lieu } from '../src/marcheur/prise';
import { Gestes } from '../src/style/gestes';
import type { Etat } from '../src/style/maintien';
import { dureeRecharge, image } from '../src/style/maniement';
import { J } from '../src/style/recharge';
import { humaniteLisse } from './humanite';

/** Le corps lisse et les gestes animés dans Blender (essai) : les mêmes lois que pour les autres. */
const m = humaniteLisse(), plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null }, DT = 1 / 60;
type Nu = Omit<Etat, 'court' | 'marche' | 'ventre' | 'rampe' | 'bas' | 'pas' | 'air'>;
const PRET: Nu = { n: 'pistolet', sortie: 1, joue: 1, mire: 1, garde: 1, secousse: 0, phase: -1, recharge: -1, lacet: 0, leve: 0, yeux: 0 };
const entre = (V: Vector3[], C: Champ) => -Math.min(...V.map((v) => C.lire(v))) * 1000, LARGE: [Vector3, Vector3] = [new Vector3(-0.19, -0.16, -0.09), new Vector3(0.12, 0.13, 0.09)];
const MAIN = (s: string) => new RegExp(`^(hand|thumb_0.|index_0.|middle_0.|ring_0.|pinky_0.)_${s}$`), TRONC = /^(pelvis|spine|neck|head|thigh|calf|clavicle|upperarm)/;

describe.each([['le corps lisse', m.lisses!.homme], ['le barbu', m.autres!.barbu]] as const)('%s', (nom, c) => {
  function porteur(e: Nu) { const p = new Prise('humain', c.haut / 1.73), g = new Gestes(m.mv, c, false); let t = 0; g.arme = e; const pas = () => { p.avancer(DT, IMMOBILE, plat); t += DT; g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut }); c.prendre(g.pose(p, t, { lacet: p.cap, leve: 0 }, c.haut)); }; for (let i = 0; i < 30; i++) pas(); return { pas, T: g.maintien }; }
  const os = Array.from({ length: c.peau }, (_, i) => m.mv.os[c.tenu(i).reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '');
  const patron = c.patron(() => 0), peau = (quoi: RegExp, a: { p: Vector3; q: Quaternion }) => { const P = c.sommets(patron).points, q = a.q.clone().invert(); return P.slice(0, c.peau).filter((_, i) => quoi.test(os[i])).map((x) => new Vector3(...x).sub(a.p).applyQuaternion(q)); };
  it.runIf(nom === 'le corps lisse')('a une peau fine et des creux ombrés, le même squelette et la même taille', () => { expect(c.peau).toBeGreaterThan(10000); expect(c.creux!.length).toBeGreaterThan(c.peau); expect(Math.abs(c.haut - m.corps.homme.haut)).toBeLessThan(0.03); });
  it('dégainer : ni la main, ni le buste, ni les cuisses ne sont traversés ; le coude reste sous l’épaule ; rien ne saute', () => {
    const e: Nu = { ...PRET, sortie: 0, joue: 0, mire: 0, garde: 0 }, a = porteur(e), arme = solide('pistolet', { boite: LARGE }), dit: string[] = [], N = 33; let pire = 0, vite = 0, vg = 0, haut = -9, l = new Vector3(...c.joint('hand_r')), g = new Vector3(...c.joint('hand_l'));
    for (let i = 1; i <= N + 12; i++) {
      e.sortie = Math.min(1, i / N); const x = Math.max(0, (i - 0.6 * N) / 60) * 20; e.joue = e.mire = 1 - (1 + x) * Math.exp(-x); e.garde = 1 - (1 + i / 6) * Math.exp(-i / 6); a.pas();
      const d = e.sortie > 0.32 ? entre(peau(MAIN('r'), a.T), arme) : 0, t = e.sortie > 0.5 ? entre(peau(TRONC, a.T), arme) : 0, w = i >= N ? entre(peau(MAIN('l'), a.T), arme) : 0; pire = Math.max(pire, d, t, w);
      const R = new Vector3(...c.joint('hand_r')), G = new Vector3(...c.joint('hand_l')), E = c.joint('lowerarm_r'), S = c.joint('upperarm_r'); vite = Math.max(vite, R.distanceTo(l) / DT); vg = Math.max(vg, G.distanceTo(g) / DT); l = R; g = G; haut = Math.max(haut, E[1] - S[1]);
      dit.push(`${i} s${e.sortie.toFixed(2)} main ${d.toFixed(1)} tronc ${t.toFixed(1)} gauche ${w.toFixed(1)} coude ${(100 * (E[1] - S[1])).toFixed(0)}cm ${vite.toFixed(1)} ${vg.toFixed(1)}`);
    }
    if (process.env.DIT) writeFileSync(process.env.DIT + `/${c.nom}-degaine.txt`, dit.join('\n'));
    expect(pire, dit.join('\n')).toBeLessThan(4); expect(vite).toBeLessThan(8); expect(vg).toBeLessThan(8); expect(haut).toBeLessThan(0.02);
  });
  it('recharger : la main gauche ne traverse ni l’arme, ni le chargeur ; l’arme reste loin du visage', () => {
    const sans = { garde: (x: string) => x !== 'le chargeur', boite: LARGE }, corps = solide('pistolet', sans), ouvert = solide('pistolet', { ...sans, ouverte: true }), mag = solide('pistolet', { garde: (x) => x === 'le chargeur', boite: LARGE }), dit: string[] = [];
    const e: Nu = { ...PRET, recharge: 0, vide: true }, a = porteur(e), N = Math.round(dureeRecharge('pistolet', true, 8) / DT); let pire = 0, visage = 9;
    for (let i = 0; i <= N; i++) {
      e.recharge = Math.min(0.999, i / N); a.pas(); const j = image('pistolet', e.recharge, true, 8), V = peau(MAIN('l'), a.T), { neuf } = a.T.courte, q = neuf.q.clone().invert(), W = V.map((v) => v.clone().sub(neuf.p).applyQuaternion(q));
      const A = entre(V, j < J.ferme ? ouvert : corps), B = j > J.prend ? entre(W, mag) : 0, t = entre(peau(TRONC, a.T), corps); pire = Math.max(pire, A, B, t); visage = Math.min(visage, ...peau(/^head/, a.T).map((v) => v.clone().sub(new Vector3(-0.07, 0.05, 0)).length()));
      dit.push(`${j.toFixed(1)} arme ${A.toFixed(1)} chargeur ${B.toFixed(1)} tronc ${t.toFixed(1)}`);
    }
    if (process.env.DIT) writeFileSync(process.env.DIT + `/${c.nom}-recharge.txt`, dit.join('\n') + `\nvisage ${visage}`);
    expect(pire, dit.join('\n')).toBeLessThan(4); expect(visage).toBeGreaterThan(0.1);
  }, 90000);
});
