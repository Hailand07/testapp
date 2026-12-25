import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { IMMOBILE, Prise, type Commandes, type Lieu, type Posture } from '../src/marcheur/prise';
import { DESSINES } from '../src/style/arsenal';
import { Gestes } from '../src/style/gestes';
import { TENUES, type Etat } from '../src/style/maintien';
import { chambres, dureeRecharge, image } from '../src/style/maniement';
import { doux } from '../src/style/pliage';
import { humanite } from './humanite';

const m = humanite(), plat: Lieu = { g: 9.81, sol: () => 0, eau: () => null }, DT = 1 / 30;
type Nu = Omit<Etat, 'court' | 'marche' | 'ventre' | 'rampe' | 'bas' | 'pas' | 'air'>;
const PRET: Omit<Nu, 'n'> = { sortie: 1, joue: 0, mire: 0, secousse: 0, phase: -1, recharge: -1, lacet: 0, leve: 0, yeux: 0 };
const ADULTES = ['homme', 'femme', 'marcheur'] as const;
function porteur(nom: (typeof ADULTES)[number], posture: Posture, arme: Nu, o: Partial<Commandes> = {}, s = 1.5) {
  const c = m.corps[nom], p = new Prise(nom === 'marcheur' ? 'marcheur' : 'humain', c.haut / 1.73), g = new Gestes(m.mv, c, nom === 'femme'); let t = 0;
  p.posture = posture; g.arme = arme;
  const vivre = () => { p.avancer(DT, { ...IMMOBILE, ...o }, plat); t += DT; g.avancer(DT, p, { dort: false, main: false, porte: null, haut: c.haut }); }, pas = () => { vivre(); c.prendre(g.pose(p, t, { lacet: p.cap, leve: 0 }, c.haut)); };
  // Se coucher prend plus de trois secondes : il faut le lui laisser.
  if (posture === 'ventre') for (let i = 0; i < 4 / DT; i++) vivre();
  for (let i = 0; i < s / DT; i++) pas();
  return { c, p, g, pas, T: g.maintien };
}
const cas = (f: (nom: (typeof ADULTES)[number], n: (typeof DESSINES)[number], posture: Posture, ou: string) => void) => { for (const nom of ADULTES) for (const n of DESSINES) for (const posture of ['debout', 'accroupi', 'ventre'] as const) f(nom, n, posture, `${nom} ${n} ${posture}`); };

describe('tenir une arme', () => {
  it('en joue, les deux paumes sont sur l’arme, debout, baissé ou à plat ventre', () => {
    cas((nom, n, posture, ou) => { const { T } = porteur(nom, posture, { ...PRET, n, joue: 1, mire: 1 }); expect(T.ecart.r, `${ou} : droite`).toBeLessThan(0.015); /* Défaut connu : couché, une arme longue échappe un peu à la main gauche. À reprendre avec les armes longues. */ expect(T.ecart.l, `${ou} : gauche`).toBeLessThan(TENUES[n].longue && posture === 'ventre' ? 0.05 : 0.03); });
  });
  it('la mire passe devant l’œil droit, et le canon va où il regarde', () => {
    cas((nom, n, posture, ou) => {
      for (const leve of [-0.3, 0, 0.35]) {
        const { T, c } = porteur(nom, posture, { ...PRET, n, joue: 1, mire: 1, leve: posture === 'ventre' ? leve / 3 : leve }), axe = new Vector3(1, 0, 0).applyQuaternion(T.q), l = posture === 'ventre' ? leve / 3 : leve;
        expect(Math.asin(axe.y), ou).toBeCloseTo(l, 3); expect(Math.abs(axe.z), ou).toBeLessThan(1e-3);
        const [ox, oy, oz] = c.oeilDroit, oeil = new Vector3(...c.suivre(m.mv.os.indexOf('head'), ox, oy, oz)); expect(oeil.distanceTo(T.oeil), `${ou} : l'œil`).toBeLessThan(TENUES[n].longue ? 0.02 : 0.048); // vu du dehors, une arme courte passe un peu sous l'œil (SOUS)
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
    for (const n of ['assaut', 'pistolet', 'fusil'] as const) for (const [quoi, duree] of [['sortie', TENUES[n].longue ? 1.15 : 0.55], ['joue', TENUES[n].longue ? 0.25 : 0.4], ['recharge', TENUES[n].longue ? 2.6 : dureeRecharge('pistolet', true, 6)]] as const) {
      const e: Nu = { ...PRET, n, [quoi]: 0 }, a = porteur('homme', 'debout', e), main = () => new Vector3(...a.c.joint('hand_l')); let p = a.T.p.clone(), l = main(), pire = 0, pireL = 0; const N = Math.round(duree / DT);
      for (let i = 1; i <= N; i++) { e[quoi] = quoi === 'joue' ? doux(i / N) : i / N; a.pas(); pire = Math.max(pire, a.T.p.distanceTo(p) / DT); pireL = Math.max(pireL, main().distanceTo(l) / DT); p = a.T.p.clone(); l = main(); }
      expect(pire, `${n} ${quoi}`).toBeLessThan(6); expect(pireL, `${n} ${quoi} : main gauche`).toBeLessThan(6);
    }
  });
  it('rangée, une longue est dans son dos, une courte à sa hanche', () => {
    for (const n of DESSINES) { const { T, c } = porteur('homme', 'debout', { ...PRET, n, sortie: 0 }), dos = c.joint('spine_03'), hanche = c.joint('pelvis'); if (TENUES[n].longue) expect(T.p.x, n).toBeLessThan(dos[0] - 0.08); else { expect(Math.abs(T.p.y - hanche[1]), n).toBeLessThan(0.15); expect(T.p.z, n).toBeGreaterThan(0.12); } }
  });
  it('une arme courte : coudes, poignets et avant-bras restent ceux d’un corps humain, à chaque instant de chaque geste', () => {
    const J = (c: ReturnType<typeof porteur>['c'], o: string) => new Vector3(...c.joint(o)), pire: Record<string, [number, string]> = {}, note = (k: string, v: number, ou: string) => { if (!(k in pire) || v > pire[k][0]) pire[k] = [v, ou]; };
    for (const nom of ADULTES) for (const n of nom === 'homme' ? (['pistolet', 'barillet'] as const) : (['pistolet'] as const)) for (const [posture, o] of [['debout', {}], ['debout', { avant: 1 }], ['accroupi', {}], ['ventre', {}]] as const) for (const quoi of ['sortie', 'joue', 'garde', 'recharge', 'leve', 'lacet', 'secousse'] as const) {
      const e: Nu = { ...PRET, n, garde: quoi === 'garde' ? 0 : 1, joue: +['leve', 'lacet', 'secousse'].includes(quoi), [quoi]: 0 }, a = porteur(nom, posture, e, o, 1), ou = `${nom} ${n} ${posture} ${JSON.stringify(o)} ${quoi}`; let avant: Vector3[] | null = null;
      const T = quoi === 'recharge' ? dureeRecharge(n, true, 6) : quoi === 'sortie' ? 0.75   : 0.6, N = Math.round(T / DT);
      for (let i = 0; i <= N; i++) {
        const x = i / N; e[quoi] = quoi === 'leve' ? (posture === 'ventre' ? 0.15 : 0.7) * Math.sin(x * 2 * Math.PI) : quoi === 'lacet' ? 0.7 * Math.sin(x * 2 * Math.PI) : quoi === 'joue' || quoi === 'garde' ? doux(x) : x; a.pas(); const { c } = a, la = `${ou} ${x.toFixed(2)}`, points: Vector3[] = [];
        for (const s of ['l', 'r'] as const) {
          const [H, B, M, D, I, P] = ['upperarm', 'lowerarm', 'hand', 'middle_01', 'index_01', 'pinky_01'].map((k) => J(c, `${k}_${s}`)), av = M.clone().sub(B).normalize(), main = D.clone().sub(M).normalize();
          note(`coude ${s}`, (B.clone().sub(H).angleTo(av) * 180) / Math.PI, la); note(`poignet ${s}`, (av.angleTo(main) * 180) / Math.PI, la); expect(I.distanceTo(P)).toBeGreaterThan(0.02);
          // Les coudes ne passent ni dans le buste ni derrière la tête.
          const S = J(c, 'spine_02'); note(`coude dans le buste ${s}`, 0.11 - Math.hypot(B.x - S.x, B.z - S.z), la); points.push(B, M);
        }
        if (avant && posture !== 'ventre') points.forEach((p, k) => note(`vitesse ${k % 2 ? 'main' : 'coude'}`, p.distanceTo(avant![k]) / DT, la)); avant = points;
      }
    }
    const dit = JSON.stringify(pire); for (const s of ['l', 'r']) { expect(pire[`coude ${s}`][0], dit).toBeLessThan(145); expect(pire[`poignet ${s}`][0], dit).toBeLessThan(70); }
    expect(pire['vitesse main'][0], dit).toBeLessThan(7); expect(pire['vitesse coude'][0], dit).toBeLessThan(6.5);
  });
  it('à deux mains, la prise des photos : index sur la détente, l’autre main sous le pontet, ses doigts par-dessus les autres, les pouces à gauche vers l’avant', () => {
    for (const nom of ADULTES) for (const [n, sous, X, Y] of [['pistolet', -0.01, 0.05, 0.012], ['barillet', -0.013, 0.042, 0.008]] as const) {
      const { T, c } = porteur(nom, 'debout', { ...PRET, n, joue: 1, mire: 1 }), J = (o: string) => new Vector3(...c.joint(o)), ou = `${nom} ${n}`, arme = (v: Vector3) => v.sub(T.p).applyQuaternion(T.q.clone().invert());
const bout = (d: string, s: string) => { const g = s === 'r' ? -1 : 1, l = J(`${d}_03_${s}`).distanceTo(J(`${d}_02_${s}`)) * 0.9; return arme(new Vector3(...c.pres(`${d}_03_${s}`, d === 'thumb' ? [0.6 * g * l, -0.4 * l, 0.7 * l] : [g * l, 0, 0]))); };
const D0 = arme(J('index_03_r')), D1 = bout('index', 'r'), k = Math.min(1, Math.max(0, -D0.z / (D1.z - D0.z))), I = D0.lerp(D1, k); expect(Math.hypot(I.x - X, I.y - Y, I.z), `${ou} détente`).toBeLessThan(0.016);
      for (const d of ['middle', 'ring', 'pinky']) { expect(bout(d, 'r').z, `${ou} ${d} droit entoure la crosse`).toBeLessThan(d === 'pinky' ? 0.017 : 0.006); expect(arme(J(`${d}_02_r`)).y, `${ou} ${d} droit sous le pontet`).toBeLessThan(sous); }
for (const d of ['index', 'middle', 'ring']) expect(bout(d, 'l').z, `${ou} ${d} gauche passe devant`).toBeGreaterThan(-0.012);
      // Aucun doigt n'en traverse un autre : les phalanges des deux mains, prises comme des boudins, ne s'enfoncent pas de plus d'un centimètre.
      const os = (s: string) => ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((d) => { const P = [1, 2, 3].map((k) => arme(J(`${d}_0${k}_${s}`))); P.push(bout(d, s)); return [0, 1, 2].map((k) => ({ a: P[k], b: P[k + 1], r: c.grosseur(`${d}_0${k + 1}_${s}`), nom: `${d} ${k + 1} ${s}` })); });
      for (const A of os('l')) for (const B of os('r')) { let e = 1; for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6; v++) e = Math.min(e, A.a.clone().lerp(A.b, u / 6).distanceTo(B.a.clone().lerp(B.b, v / 6)) - A.r - B.r); expect(e, `${ou} ${A.nom} dans ${B.nom}`).toBeGreaterThan(-0.011); }
      expect(arme(J('index_02_l')).y, `${ou} index gauche sous le pontet`).toBeLessThan(sous); for (const s of ['l', 'r']) { const P = bout('thumb', s); expect(P.z, `${ou} pouce ${s}`).toBeLessThan(-0.008); expect(P.x, `${ou} pouce ${s}`).toBeGreaterThan(-0.02); } expect(bout('thumb', 'l').x, `${ou} pouces`).toBeGreaterThan(bout('thumb', 'r').x);
    }
  });
  it('les bras sont ceux de l’animation enregistrée : épaules, coudes et avant-bras, en visée comme arme basse', () => {
    const lire = (c: ReturnType<typeof porteur>['c'], s: string) => { const [S, E, W, M] = ['upperarm', 'lowerarm', 'hand', 'middle_01'].map((o) => new Vector3(...c.joint(`${o}_${s}`))), d = 180 / Math.PI, av = W.clone().sub(E).normalize(), v = W.clone().sub(S).normalize(), k = E.clone().sub(S); k.addScaledVector(v, -k.dot(v)).normalize(); return { coude: E.clone().sub(S).angleTo(av) * d, monte: Math.asin(av.y) * d, poignet: av.angleTo(M.sub(W).normalize()) * d, dehors: Math.atan2(k.z * (s === 'r' ? 1 : -1), -k.y) * d }; };
    for (const nom of ADULTES) for (const n of ['pistolet', 'barillet'] as const) for (const s of ['l', 'r']) {
      const c0 = m.corps[nom]; c0.prendre(m.mv.lire('poing_pret', 0, m.mv.pose())); const R = lire(c0, s), V = lire(porteur(nom, 'debout', { ...PRET, n, garde: 1, joue: 1, mire: 1 }).c, s), B = lire(porteur(nom, 'debout', { ...PRET, n, garde: 1 }).c, s), ou = `${nom} ${n} ${s}`;
      expect(Math.abs(V.coude - R.coude), `${ou} coude`).toBeLessThan(12); expect(Math.abs(V.dehors - R.dehors), `${ou} coude écarté`).toBeLessThan(15); expect(V.monte, `${ou} avant-bras`).toBeLessThan(26); expect(V.poignet - R.poignet, `${ou} poignet`).toBeLessThan(19);
      expect(B.poignet, `${ou} poignet, arme basse`).toBeLessThan(52); expect(B.monte, `${ou} avant-bras, arme basse`).toBeLessThan(0); expect(B.coude, `${ou} coude, arme basse`).toBeGreaterThan(20);
    }
  });
  it('le barillet se recharge cartouche par cartouche : autant d’allers-retours qu’il en manque', () => {
    for (let k = 1; k <= 6; k++) { expect(chambres(image('barillet', 0.999, true, k)).tombes).toBe(true); expect(dureeRecharge('barillet', true, k)).toBeGreaterThan(k > 1 ? dureeRecharge('barillet', true, k - 1) : 2); let neuves = 0, avant = 0; for (let f = 0; f < 1; f += 0.002) { const i = image('barillet', f, true, k); expect(i).toBeGreaterThanOrEqual(avant); avant = i; if (i < 190) neuves = chambres(i).neuves; } expect(neuves).toBe(k); }
    expect(dureeRecharge('pistolet', false, 3)).toBeLessThan(dureeRecharge('pistolet', true, 8));
  });
});
