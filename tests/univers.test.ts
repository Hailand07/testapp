import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASTRES, DEG, JOUR, UA } from '../src/univers/astres';
import { Climat, demiJour, equilibre, lumiereDuJour } from '../src/univers/climat';
import { moins, norme, Systeme } from '../src/univers/gravitation';
import { creerRegistre, SIGMA } from '../src/univers/lois';
import { Univers } from '../src/univers/univers';

const distance = (s: Systeme, a: string, b: string) => norme(moins(s.de(a).p, s.de(b).p));

describe('les astres suivent la gravitation', () => {
  // Périodes sidérales connues (jours). Pluton : l'orbite du moment varie, on tolère plus.
  const CONNUES: [string, number, number][] = [
    ['mercure', 87.969, 0.002], ['venus', 224.701, 0.002], ['terre', 365.256, 0.01], ['mars', 686.98, 0.005], ['jupiter', 4332.59, 0.01],
    ['saturne', 10759.2, 0.02], ['uranus', 30688.5, 0.02], ['neptune', 60182, 0.02], ['pluton', 90560, 0.03],
  ];

  it('un tour complet, compté sur le mouvement réel : les neuf planètes à la bonne période', () => {
    const s = new Systeme();
    const suivi = CONNUES.map(([id, T]) => ({ id, T, tour: 0, avant: 0, fin: 0 }));
    const angle = (id: string) => Math.atan2(s.de(id).p[1] - s.de('soleil').p[1], s.de(id).p[0] - s.de('soleil').p[0]);
    for (const x of suivi) x.avant = angle(x.id);
    for (let j = 0; j < 95000 && suivi.some((x) => !x.fin); j += 5) {
      s.avancer(5 * JOUR);
      for (const x of suivi) {
        if (x.fin) continue;
        const a = angle(x.id);
        let d = a - x.avant;
        if (d < -Math.PI) d += 2 * Math.PI;
        if (d > Math.PI) d -= 2 * Math.PI;
        x.avant = a;
        if (x.tour + d >= 2 * Math.PI) x.fin = s.t / JOUR - 5 + (5 * (2 * Math.PI - x.tour)) / d;
        x.tour += d;
      }
    }
    for (const [i, [id, T, tol]] of CONNUES.entries()) expect(Math.abs(suivi[i].fin / T - 1), `${id} : ${suivi[i].fin}`).toBeLessThan(tol);
  }, 60000);

  it('l’énergie se conserve, et la Lune tourne en 27,3 jours', () => {
    const s = new Systeme();
    const E = s.energie();
    s.avancer(200 * JOUR);
    for (let k = 0; k < 20; k++) s.avancer(100 * JOUR);
    expect(Math.abs(s.energie() / E - 1)).toBeLessThan(1e-6);
    expect(s.orbite('lune', 'terre').periode / JOUR).toBeGreaterThan(25);
    expect(s.orbite('lune', 'terre').periode / JOUR).toBeLessThan(30);
  });

  it('Terre à J2000 : près du périhélie, 147,1 millions de km', () => {
    expect(distance(new Systeme(), 'terre', 'soleil') / 1e9).toBeCloseTo(147.1, 0);
  });

  it('l’orbite tracée part de l’astre', () => {
    const s = new Systeme();
    const p = s.tracer('mars', 'soleil', 90)[0];
    expect(norme(moins(p, moins(s.de('mars').p, s.de('soleil').p))) / UA).toBeLessThan(1e-9);
  });

  it('deux astres qui se touchent n’en font qu’un, sans rien perdre de la masse', () => {
    const s = new Systeme();
    const M = s.corps.reduce((t, c) => t + c.masse, 0);
    const [T, L] = [s.de('terre'), s.de('lune')];
    L.p = [T.p[0] + 1e6, T.p[1], T.p[2]];
    s.avancer(JOUR);
    expect(L.absorbe).toBe('terre');
    expect(s.corps.filter((c) => !c.absorbe).reduce((t, c) => t + c.masse, 0) / M).toBeCloseTo(1, 12);
  });
});

describe('changer une loi change ce qui en découle', () => {
  it('Soleil deux fois moins massif : la Terre s’échappe, puis gèle', () => {
    const u = new Univers();
    const avant = u.climat.moyenne;
    u.registre.changer('m_soleil', u.registre.valeur('m_soleil') / 2);
    expect(u.systeme.orbite('terre').liee).toBe(false);
    u.avancer(4 * 365 * JOUR);
    expect(distance(u.systeme, 'terre', 'soleil') / UA).toBeGreaterThan(5);
    expect(u.climat.moyenne).toBeLessThan(avant - 60);
    expect(u.climat.glace).toBe(1);
  });

  it('G × 2 : on pèse deux fois plus, on saute deux fois moins haut, et l’orbite se resserre', () => {
    const u = new Univers();
    const g = u.g;
    u.registre.changer('G', u.registre.valeur('G') * 2);
    expect(u.g / g).toBeCloseTo(2, 9);
    expect(u.systeme.orbite('terre').a / UA).toBeLessThan(0.7);
  });

  it('axe redressé : plus de saisons, douze heures de jour partout', () => {
    const u = new Univers();
    u.registre.changer('eps', 0);
    for (let k = 0; k < 4; k++) {
      u.avancer(91 * JOUR);
      expect(Math.abs(u.declinaison / DEG)).toBeLessThan(0.01);
    }
    expect(demiJour(60 * DEG, u.declinaison) / Math.PI).toBeCloseTo(0.5, 3);
  });

  it('la chaîne : σ touche la chaleur mais pas l’orbite ; la masse du Soleil touche les deux', () => {
    const r = creerRegistre();
    const s = r.touchees(['sigma']);
    expect([...s].sort()).toEqual(['altitudeIci', 'apportMarin', 'boue', 'boutIci', 'brulerIci', 'coloniesIci', 'courantIci', 'couvertTerre', 'criquetIci', 'crueIci', 'cyclones', 'deserts', 'eau', 'emergee', 'filonIci', 'forets', 'gazellesIci', 'glace', 'ici', 'lionsIci', 'nuagesIci', 'oxygeneIci', 'paroiIci', 'penteIci', 'penteTenue', 'plantesIci', 'plongeIci', 'pluieIci', 'poissonsIci', 'porteIci', 'pousseIci', 'repousseIci', 'riviere', 'temperature', 'usureIci', 'vaguesIci', 'ventIci', 'voitIci']);
    const m = r.touchees(['m_soleil']);
    for (const x of ['annee', 'lumiere', 'temperature', 'glace', 'dureeJour']) expect(m.has(x)).toBe(true);
    expect(m.has('g')).toBe(false);
  });

  it('valeurs bornées, retour au réel, et comparaison avec le jumeau', () => {
    const u = new Univers();
    const jumeau = new Univers();
    const l = { latitude: 0, longitude: 0 };
    expect(u.consequences(l, jumeau).every((c) => c.reel === null)).toBe(true);
    u.registre.changer('m_terre', Infinity);
    expect(u.registre.modifiees).toEqual([]);
    u.registre.changer('m_terre', 1e60);
    expect(u.registre.valeur('m_terre')).toBeCloseTo(5.9722e27, -20);
    expect(u.consequences(l, jumeau).find((c) => c.id === 'g')!.reel).toBe('9,82 m/s²');
    u.registre.retablir();
    expect(u.g).toBeCloseTo(9.82, 2);
  });
});

describe('la Terre réelle', () => {
  it('1er janvier 2000 à midi (UT) : le Soleil est au plus haut près de Greenwich, au sud (−23°)', () => {
    const u = new Univers();
    expect(u.declinaison / DEG).toBeCloseTo(-23.03, 1);
    let meilleur = 0, haut = -9;
    for (let lon = -180; lon < 180; lon += 0.5) {
      const h = u.hauteurSoleil({ latitude: 0, longitude: lon * DEG });
      if (h > haut) [haut, meilleur] = [h, lon];
    }
    expect(Math.abs(meilleur)).toBeLessThan(1.5);
  });

  it('jour solaire de 24 h ; solstice de juin : soleil de minuit au nord', () => {
    const u = new Univers();
    expect(u.jourSolaire / 3600).toBeCloseTo(24, 1);
    u.avancer(172 * JOUR);
    expect(u.declinaison / DEG).toBeGreaterThan(23.3);
    expect(demiJour(70 * DEG, u.declinaison)).toBeCloseTo(Math.PI, 9);
    expect(demiJour(-70 * DEG, u.declinaison)).toBe(0);
  });

  it('climat : 15 °C en moyenne, chaud à l’équateur, gelé aux pôles, et stable vingt ans', () => {
    const u = new Univers();
    for (let k = 0; k < 20; k++) u.avancer(365.25 * JOUR);
    const T = (lat: number) => u.climat.a(lat * DEG) - 273.15;
    expect(u.climat.moyenne - 273.15).toBeGreaterThan(12);
    expect(u.climat.moyenne - 273.15).toBeLessThan(18);
    expect(T(0)).toBeGreaterThan(22);
    expect(T(0)).toBeLessThan(33);
    expect(T(80)).toBeLessThan(-10);
    expect(u.climat.glace).toBeGreaterThan(0.02);
    expect(u.climat.glace).toBeLessThan(0.25);
  });

  it('sans effet de serre : −18 °C, la valeur classique ; la lumière moyenne vaut S / 4', () => {
    expect(equilibre({ S: 1361, albedo: 0.3, serre: 0, sigma: SIGMA }) - 273.15).toBeCloseTo(-18.6, 0);
    let s = 0;
    const n = 400;
    for (let i = 0; i < n; i++) s += lumiereDuJour(1361, Math.asin(-1 + (2 * (i + 0.5)) / n), 0.3) / n;
    expect(s / (1361 / 4)).toBeCloseTo(1, 3);
  });

  it('lois extrêmes : jamais de valeur folle', () => {
    for (const [cle, v] of [['m_soleil', 1e40], ['sigma', 1], ['sigma', 1e-20], ['tau', 99], ['jour', 1e9], ['G', 1]] as const) {
      const u = new Univers();
      u.registre.changer(cle, v);
      for (let k = 0; k < 30; k++) u.avancer(20 * JOUR);
      expect(Number.isFinite(u.climat.moyenne), cle).toBe(true);
      expect(u.systeme.corps.every((c) => c.p.every(Number.isFinite)), cle).toBe(true);
    }
    expect(new Climat().T.length).toBeGreaterThan(0);
    expect(ASTRES.length).toBe(11);
  });
});

describe('les étages', () => {
  it('le noyau et les calculs de l’univers n’importent aucun affichage', () => {
    const calculs = ['astres.ts', 'gravitation.ts', 'climat.ts', 'lois.ts', 'univers.ts', 'relief.ts', 'carreaux.ts', 'ouvrier.ts', 'pluie.ts', 'plantes.ts', 'houle.ts', 'souffles.ts', 'marche.ts', 'animal.ts', 'paturage.ts', 'sens.ts', 'lignee.ts', 'troupeau.ts', 'voisins.ts', 'blessures.ts', 'lion.ts', 'petits.ts', 'peuples.ts', 'cadence.ts', 'erosion.ts', 'eaux.ts', 'courants.ts', 'pourquoi.ts', 'meteo.ts', 'ouvrierMeteo.ts'].map((f) => `src/univers/${f}`);
    for (const f of [...readdirSync('src/noyau').map((x) => `src/noyau/${x}`), ...calculs]) expect(readFileSync(f, 'utf8')).not.toMatch(/from '(three|.*rendu|.*interface)/);
  });
});
