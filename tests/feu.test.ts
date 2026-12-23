import { describe, expect, it } from 'vitest';
import { chaleurDuBois, EXTINCTION, Foyer, frotter, Incendie, rayonne, ROUGIT, vitesseDuFront, type Air, type Brulante, type Case } from '../src/univers/feu';

const AIR: Air = { T: 15, vent: 2, pluie: 0, o2: 0.21 };
/** Un feu qui vient de prendre : une poignée de fibres et deux branches sèches. */
function neuf(n = 2, eau = 0.1): Foyer { const f = new Foyer(0, 0); f.ajouter(0.1, 0.05); for (let i = 0; i < n; i++) f.ajouter(0.6, eau); f.T = 520; f.braise = 0.03; return f; }
const tenir = (f: Foyer, a: Air, max = 86400): number => { let t = 0; while (t < max && f.etat === 'flamme' || t < 60) { f.avancer(20, a); t += 20; } return t; };

describe('frotter deux bois', () => {
  const essai = (eau: number, force: number, a = AIR): number => { let [T, t] = [a.T, 0]; while (T < ROUGIT && t < 120) { T = frotter(T, 0.1, eau, force, a); t += 0.1; } return t; };
  it('sec, il faut une dizaine de secondes ; un peu humide, plus ; trempé, jamais', () => {
    expect(essai(0.08, 1)).toBeGreaterThan(5); expect(essai(0.08, 1)).toBeLessThan(14);
    expect(essai(0.18, 1)).toBeGreaterThan(essai(0.08, 1) * 1.2);
    expect(essai(0.3, 1)).toBeGreaterThanOrEqual(120);
    expect(chaleurDuBois(0.1, 0.3, AIR)).toBeLessThan(ROUGIT);
  });
});
describe('un foyer', () => {
  it('prend, flambe un quart d’heure, laisse des braises, puis de la cendre', () => {
    const f = neuf(); f.avancer(120, AIR);
    expect(f.etat).toBe('flamme'); expect(f.T).toBeGreaterThan(450); expect(f.haut).toBeGreaterThan(0.15); expect(f.haut).toBeLessThan(1.2);
    const t = 120 + tenir(f, AIR);
    expect(t).toBeGreaterThan(8 * 60); expect(t).toBeLessThan(50 * 60);
    expect(f.etat).toBe('braise');
    f.avancer(12 * 3600, AIR); expect(f.etat).toBe('cendre'); expect(f.cendre).toBeGreaterThan(0.001);
  });
  it('rend ce que le bois contenait, pas plus', () => {
    const f = neuf(3); let e = 0; for (let i = 0; i < 6000; i++) { f.avancer(4, AIR); e += f.puissance * 4; }
    expect(e).toBeLessThan(1.9 * 19e6); expect(e).toBeGreaterThan(1.9 * 8e6);
  });
  it('nourri, il repart de ses braises', () => {
    const f = neuf(3); while (f.etat === 'flamme') f.avancer(20, AIR);
    f.souffle = 1; f.ajouter(0.05, 0.05); f.ajouter(0.6, 0.08); f.avancer(300, AIR);
    expect(f.etat).toBe('flamme');
  });
  it('une bûche tient plus d’une heure', () => {
    const f = neuf(3); f.avancer(120, AIR); f.ajouter(4, 0.15);
    expect(tenir(f, AIR)).toBeGreaterThan(3600);
  });
  it('le bois mouillé ne prend pas', () => { const f = neuf(3, 0.45); f.avancer(900, AIR); expect(f.etat).not.toBe('flamme'); });
  it('sous une forte pluie, un petit feu n’est plus que cendre quand il rougirait encore au sec', () => { const [f, g] = [neuf(), neuf()]; f.avancer(1500, { ...AIR, pluie: 1 }); g.avancer(1500, AIR); expect(f.etat).toBe('cendre'); expect(g.etat).toBe('braise'); });
  it('un vent violent souffle une petite flamme ; un vent léger attise', () => {
    const [a, b, c] = [neuf(1), neuf(1), neuf(1)]; a.avancer(400, { ...AIR, vent: 25 }); b.avancer(400, AIR);
    expect(a.T).toBeLessThan(b.T); expect(a.etat).not.toBe('flamme');
    c.avancer(400, { ...AIR, vent: 5 }); expect(c.etat).toBe('flamme');
  });
  it('sans assez d’oxygène il n’y a plus de flamme ; avec plus, il brûle plus vite', () => {
    const [a, b, c] = [neuf(), neuf(), neuf()]; a.avancer(300, { ...AIR, o2: 0.14 }); b.avancer(300, AIR); c.avancer(300, { ...AIR, o2: 0.3 });
    expect(a.etat).not.toBe('flamme'); expect(c.bois).toBeLessThan(b.bois);
  });
  it('sa chaleur diminue comme le carré de la distance', () => { expect(rayonne(20000, 2) / rayonne(20000, 4)).toBeCloseTo(4); expect(rayonne(20000, 1)).toBeGreaterThan(300); });
});
describe('le feu dans l’herbe', () => {
  it('une herbe repoussée peut brûler de nouveau, une herbe brûlée non', () => {
    let kg = 0.3; const i = new Incendie((x, z) => (Math.hypot(x, z) < 1 ? { kg, eau: 0.05, pente: [0, 0] } : null), () => { kg = 0.01; }), moi = { x: 0, z: 0 };
    expect(i.prendre(0, 0, AIR)).toBe(true); for (let k = 0; k < 400; k++) i.avancer(0.1, AIR, [0, 0], moi);
    expect(i.nombre).toBe(0); expect(i.prendre(0, 0, AIR)).toBe(false); i.avancer(0.1, AIR, [0, 0], moi); kg = 0.3; expect(i.prendre(0, 0, AIR)).toBe(true);
  });
  const pre = (o: Partial<Case> = {}, eau: (x: number) => boolean = () => false) => (x: number): Case | null => (eau(x) ? null : { kg: 0.3, eau: 0.06, pente: [0, 0], ...o });
  const courir = (lire: (x: number, z: number) => Case | null, a: Air, vent: [number, number], s: number): Brulante[] => {
    const l: Brulante[] = [], f = new Incendie(lire, (b) => l.push(b)); f.prendre(0, 0, a);
    for (let t = 0; t < s; t += 0.1) f.avancer(0.1, a, vent, { x: 0, z: 0 });
    return [...l, ...f.feu.values()];
  };
  it('court avec le vent, et bien moins contre lui', () => {
    const l = courir(pre(), AIR, [4, 0], 30), [e, o] = [Math.max(...l.map((b) => b.x)), -Math.min(...l.map((b) => b.x))];
    expect(e).toBeGreaterThan(12); expect(e).toBeGreaterThan(3 * o);
  });
  it('ne prend pas dans l’herbe verte, ni sous la pluie, ni sans oxygène', () => {
    expect(courir(pre({ eau: EXTINCTION + 0.01 }), AIR, [3, 0], 20)).toHaveLength(0);
    expect(courir(pre(), { ...AIR, pluie: 1 }, [3, 0], 20)).toHaveLength(0);
    expect(courir(pre(), { ...AIR, o2: 0.14 }, [3, 0], 20)).toHaveLength(0);
  });
  it('s’arrête à l’eau, et s’éteint quand il n’a plus rien', () => {
    const l = courir(pre({}, (x) => x > 6), AIR, [4, 0], 60);
    expect(Math.max(...l.map((b) => b.x))).toBeLessThanOrEqual(6);
  });
  it('monte plus vite qu’il ne descend', () => { expect(vitesseDuFront(0.3, 0.06, 0, 0.4, AIR)).toBeGreaterThan(3 * vitesseDuFront(0.3, 0.06, 0, -0.4, AIR)); });
  it('un sapin sec prend feu, un arbre plein de sève non', () => {
    const f = (eau: number) => courir((x, z) => ({ kg: 0.3, eau: 0.06, pente: [0, 0], ...(x === 3 && z === 0 ? { arbre: { cle: 'a', h: 8, large: 2, conifere: true, eau } } : {}) }), AIR, [2, 0], 40).some((b) => b.arbre > 0);
    expect(f(0.1)).toBe(true); expect(f(0.5)).toBe(false);
  });
  it('ne brûle jamais plus de cases que l’écran n’en montre', () => {
    const f = new Incendie(pre(), () => {}); f.prendre(0, 0, AIR); let m = 0;
    for (let t = 0; t < 60; t += 0.1) { f.avancer(0.1, AIR, [6, 2], { x: 0, z: 0 }); m = Math.max(m, f.nombre); }
    expect(m).toBeLessThanOrEqual(220); expect(m).toBeGreaterThan(40);
  });
});
