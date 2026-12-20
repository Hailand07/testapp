import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Monde } from '../src/marcheur/controleur';
import { avancerBille, Bille, RAYON_BILLE } from '../src/lois/billes';
import { creerLoi, normaliserLoi, Recueil } from '../src/lois/lois';
import { normaliserScene, sceneExemple } from '../src/monde/formes';
import { Calcul, capacite, genererPont, MATERIAUX, section, taux } from '../src/batir/treillis';
import { DEFIS, EXPERIENCES, H_CHUTE, K_AIR, PERIODE, PLANETE, PONT_DEFI, TIR_TROU, TROU, V_ORBITE, defiDe, experienceDe, type EtatDefi } from '../src/experiences/catalogue';
import { deballer, emballer, lienDe } from '../src/experiences/partage';
import { chargerRecords } from '../src/experiences/banc';

const vec = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const rien: Monde = { sonder: () => null };
const plat: Monde = {
  sonder(o, d, portee) {
    if (d.y >= -1e-9 || o.y < 0) return null;
    const t = -o.y / d.y;
    if (t > portee) return null;
    return { distance: t, point: o.clone().addScaledVector(d, t).setY(0), normale: new THREE.Vector3(0, 1, 0) };
  },
};

/** Le recueil d'une expérience, avec le centre de ses formes (pour l'attraction). */
function recueilDe(id: string) {
  const c = experienceDe(id)!.contenu();
  const r = new Recueil(c.lois);
  r.centreDeForme = (fid) => {
    const f = c.formes.find((x) => x.id === fid);
    return f ? new THREE.Vector3(f.position[0], f.position[1] + (f.dims.rayon ?? 0), f.position[2]) : null;
  };
  return { r, c, regles: (p: THREE.Vector3, v: THREE.Vector3) => r.milieu(p, v) };
}

describe('partager une scène', () => {
  it('aller-retour : formes et lois identiques', () => {
    const formes = sceneExemple().formes;
    const lois = [{ ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g: 1.62 } }];
    const p = deballer(emballer({ v: 1, formes, lois }))!;
    expect(p.formes.map((f) => [f.type, f.nom, f.dims])).toEqual(formes.map((f) => [f.type, f.nom, f.dims]));
    expect(p.lois[0].valeurs.g).toBe(1.62);
  });

  it('lit un lien complet, et refuse ce qui n’est pas une scène', () => {
    const lien = lienDe('https://exemple.test/axiome/#ancien', { v: 1, formes: sceneExemple().formes, lois: [] });
    expect(lien.startsWith('https://exemple.test/axiome/#s=')).toBe(true);
    expect(deballer(lien)?.formes.length).toBe(sceneExemple().formes.length);
    expect(deballer('bonjour !')).toBeNull();
    expect(deballer('')).toBeNull();
    expect(deballer(btoa('{"v":2,"f":[]}'))).toBeNull();
  });

  it('un code trafiqué ne donne qu’une scène valable (bornes, types inconnus écartés)', () => {
    const brut = { v: 1, f: [{ type: 'cube', dims: { largeur: 1e9 } }, { type: 'virus' }], l: [{ sorte: 'pesanteur', portee: { type: 'univers' }, valeurs: { g: 1e6 } }, { sorte: 'eval' }] };
    const code = btoa(JSON.stringify(brut)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const p = deballer(code)!;
    expect(p.formes.length).toBe(1);
    expect(p.formes[0].dims.largeur).toBe(60);
    expect(p.lois.length).toBe(1);
    expect(p.lois[0].valeurs.g).toBe(30);
  });

  it('les noms accentués passent', () => {
    const formes = normaliserScene({ version: 1, formes: [{ type: 'sphere', nom: 'Planète éloignée' }] }).formes;
    expect(deballer(emballer({ v: 1, formes, lois: [] }))!.formes[0].nom).toBe('Planète éloignée');
  });
});

describe('le catalogue', () => {
  it('chaque expérience et chaque défi donne une scène et des lois valables, récit dans l’ordre', () => {
    for (const x of [...EXPERIENCES, ...DEFIS]) {
      const c = x.contenu();
      expect(normaliserScene({ version: 1, formes: c.formes }).formes).toEqual(c.formes);
      for (const l of c.lois) expect(normaliserLoi(l)).toEqual(l);
    }
    for (const e of EXPERIENCES) {
      for (let i = 1; i < e.recit.length; i++) expect(e.recit[i].t).toBeGreaterThan(e.recit[i - 1].t);
      for (const a of e.actions) expect(e.contenu().formes.some((f) => f.nom === a.forme)).toBe(true);
    }
    expect(new Set([...EXPERIENCES, ...DEFIS].map((x) => x.id)).size).toBe(EXPERIENCES.length + DEFIS.length);
  });
});

describe('les expériences suivent les lois connues', () => {
  const lacher = (id: string, depart: number[], vitesse: number[], monde: Monde, duree: number, pas = 1 / 120, chaque?: (b: Bille, t: number) => void) => {
    const { regles } = recueilDe(id);
    const b = new Bille(vec(depart), vec(vitesse));
    let t = 0;
    while (t < duree) {
      avancerBille(b, pas, monde, regles);
      t += pas;
      chaque?.(b, t);
    }
    return b;
  };
  const tempsDeChute = (id: string, x: number) => {
    let touche = Infinity;
    lacher(id, [x, H_CHUTE, 0], [0, 0, 0], plat, 4, 1 / 240, (b, t) => {
      if (touche === Infinity && b.rebonds > 0) touche = t;
    });
    return touche;
  };

  it('chute dans le vide : t = √(2h / g)', () => {
    expect(tempsDeChute('chute', 3)).toBeCloseTo(Math.sqrt((2 * (H_CHUTE - RAYON_BILLE)) / 9.81), 1);
  });

  it('chute dans l’air épais : plus lente, et la vitesse tend vers g / k', () => {
    expect(tempsDeChute('chute', -3)).toBeGreaterThan(tempsDeChute('chute', 3) * 1.4);
    let vMax = 0;
    lacher('chute', [-3, H_CHUTE, 0], [0, 0, 0], rien, 1.5, 1 / 120, (b) => {
      if (b.position.y > 0.3) vMax = Math.max(vMax, -b.vitesse.y);
    });
    expect(vMax).toBeLessThan(9.81 / K_AIR + 0.01);
    expect(vMax).toBeGreaterThan(0.9 * (9.81 / K_AIR));
  });

  it('canon de Newton : à √(k / r), le boulet garde son altitude tout un tour', () => {
    const e = experienceDe('newton')!;
    const tir = e.tirs[2];
    expect(tir.vitesse[0]).toBeCloseTo(V_ORBITE, 9);
    const c = vec(PLANETE.centre);
    const r0 = vec(tir.depart).distanceTo(c);
    let rMin = Infinity;
    let rMax = 0;
    lacher('newton', tir.depart, tir.vitesse, rien, (2 * Math.PI * r0) / V_ORBITE, 1 / 120, (b) => {
      const r = b.position.distanceTo(c);
      rMin = Math.min(rMin, r);
      rMax = Math.max(rMax, r);
    });
    expect(rMin).toBeGreaterThan(r0 * 0.97);
    expect(rMax).toBeLessThan(r0 * 1.03);
  });

  it('canon de Newton : plus lent, il retombe sur la planète', () => {
    const tir = experienceDe('newton')!.tirs[0];
    let rMin = Infinity;
    lacher('newton', tir.depart, tir.vitesse, rien, 1.5, 1 / 120, (b) => (rMin = Math.min(rMin, b.position.distanceTo(vec(PLANETE.centre)))));
    expect(rMin).toBeLessThan(PLANETE.rayon);
  });

  it('oscillateur : écartées de 1 m et 3 m, les billes passent au centre au même instant (T/4)', () => {
    const e = experienceDe('hooke')!;
    const a = lacher('hooke', e.tirs[0].depart, [0, 0, 0], rien, PERIODE / 4);
    const b = lacher('hooke', e.tirs[1].depart, [0, 0, 0], rien, PERIODE / 4);
    expect(Math.abs(a.position.x)).toBeLessThan(0.02);
    expect(Math.abs(b.position.x)).toBeLessThan(0.08);
    // Une période plus tard, chacune est revenue à son départ.
    const c = lacher('hooke', e.tirs[1].depart, [0, 0, 0], rien, PERIODE);
    expect(c.position.x).toBeCloseTo(e.tirs[1].depart[0], 1);
  });

  it('plan incliné : la distance grandit comme t² (rapport 4 entre 1 s et 2 s)', () => {
    // La pente de la rampe (2,5 m pour 10 m), vue par des rayons.
    const pente = Math.atan(0.25);
    const n = new THREE.Vector3(-Math.sin(pente), Math.cos(pente), 0);
    const rampe: Monde = {
      sonder(o, d, portee) {
        const denom = d.dot(n);
        if (denom >= -1e-9) return null;
        const t = -o.dot(n) / denom;
        if (t < 0 || t > portee) return null;
        return { distance: t, point: o.clone().addScaledVector(d, t), normale: n.clone() };
      },
    };
    const depart = new THREE.Vector3(0, RAYON_BILLE / Math.cos(pente), 0);
    const r = new Recueil();
    const b = new Bille(depart, new THREE.Vector3());
    const distances: number[] = [];
    for (let i = 1; i <= 240; i++) {
      avancerBille(b, 1 / 120, rampe, (p, v) => r.milieu(p, v));
      if (i === 120 || i === 240) distances.push(b.position.distanceTo(depart));
    }
    expect(distances[1] / distances[0]).toBeCloseTo(4, 0);
    // a ≈ g (sin θ − c_r cos θ)
    expect((2 * distances[0]) / 1).toBeCloseTo(9.81 * (Math.sin(pente) - 0.04 * Math.cos(pente)), 0);
  });

  it('même pont : en balsa il cède sous 2 kN, en acier il tient', () => {
    const t = genererPont({ portee: 8, hauteur: 1.5, largeur: 1.6, travees: 6 });
    const pire = (m: keyof typeof MATERIAUX) => {
      const c = 0.02;
      const cal = new Calcul(t.noeuds.map((n) => n.p), t.barres, t.barres.map(() => true), t.noeuds.map((n) => n.appui), MATERIAUX[m].E * section(c).A);
      const F = new Float64Array(t.noeuds.length * 3);
      for (const k of t.pointCharge) F[k * 3 + 1] -= 2000 / t.pointCharge.length;
      const N = cal.resoudre(F).N;
      return Math.max(...t.barres.map((b, i) => taux(N[i], capacite(MATERIAUX[m], c, new THREE.Vector3(...t.noeuds[b.a].p).distanceTo(new THREE.Vector3(...t.noeuds[b.b].p))))));
    };
    expect(pire('balsa')).toBeGreaterThan(1);
    expect(pire('acier')).toBeLessThan(0.5);
  });
});

describe('les défis', () => {
  const base = (): EtatDefi => ({ lois: 0, bille: null, marcheur: [0, 0, 0], formes: defiDe('trou')!.contenu().formes, structures: {} });

  it('trou : une seule loi, et la bille doit tomber dans le trou', () => {
    const v = defiDe('trou')!.verifier;
    expect(v({ ...base(), lois: 2 }).etat).toBe('interdit');
    expect(v({ ...base(), lois: 1, bille: [TROU.x, -0.5, 0] }).etat).toBe('reussi');
    expect(v({ ...base(), lois: 1, bille: [TROU.x + 3, -0.5, 0] }).etat).toBe('en-cours');
    expect(v({ ...base(), lois: 1, bille: [TROU.x, 0.12, 0] }).etat).toBe('en-cours');
    // Déplacer le mur n'est pas permis.
    const formes = base().formes.map((f) => (f.nom === 'Mur' ? { ...f, position: [0, 0, 8] as [number, number, number] } : f));
    expect(v({ ...base(), formes, lois: 1 }).etat).toBe('interdit');
  });

  it('trou : le défi a une solution (la Lune), et sans loi la bille bute sur le mur', () => {
    const vol = (g: number) => {
      const r = new Recueil(g === 9.81 ? [] : [{ ...creerLoi('pesanteur', { type: 'univers' }), valeurs: { g } }]);
      const b = new Bille(vec(TIR_TROU.depart), vec(TIR_TROU.vitesse));
      let hauteurAuMur = 0;
      for (let i = 0; i < 120 * 8 && b.rebonds === 0 && !b.contact; i++) {
        const x0 = b.position.x;
        avancerBille(b, 1 / 120, plat, (p, v) => r.milieu(p, v));
        if (x0 < 0 && b.position.x >= 0) hauteurAuMur = b.position.y;
      }
      return { hauteurAuMur, atterrit: b.position.x };
    };
    expect(vol(9.81).hauteurAuMur).toBeLessThan(2.2);
    const lune = vol(1.62);
    expect(lune.hauteurAuMur).toBeGreaterThan(2.2 + RAYON_BILLE);
    expect(Math.abs(lune.atterrit - TROU.x)).toBeLessThan(TROU.demiX);
  });

  it('pont : intact, il porte le Marcheur ; la réussite compte les barres', () => {
    const d = defiDe('pont')!;
    const formes = d.contenu().formes;
    const pont = formes.find((f) => f.type === 'pont')!;
    const etat = (marcheur: [number, number, number], s = { actives: 90, total: 96, effondree: false }): EtatDefi => ({ lois: 0, bille: null, marcheur, formes, structures: { [pont.id]: s } });
    expect(d.verifier(etat([0, 0, 0])).etat).toBe('en-cours');
    const v = d.verifier(etat([PONT_DEFI.arrivee + 0.3, 0, 0]));
    expect(v.etat).toBe('reussi');
    expect(v.score).toBe(90);
    expect(d.verifier(etat([PONT_DEFI.arrivee + 0.3, 0, 0], { actives: 40, total: 96, effondree: true })).etat).toBe('en-cours');
    const triche = formes.map((f) => (f.id === pont.id ? { ...f, materiau: 'acier' as const } : f));
    expect(d.verifier({ ...etat([0, 0, 0]), formes: triche }).etat).toBe('interdit');

    // Le pont intact porte le Marcheur (60 kg) au milieu, avec de la marge.
    const t = genererPont({ portee: 10, hauteur: pont.dims.hauteur, largeur: pont.dims.largeur, travees: 8 });
    const c = PONT_DEFI.section / 100;
    const m = MATERIAUX.balsa;
    const cal = new Calcul(t.noeuds.map((n) => n.p), t.barres, t.barres.map(() => true), t.noeuds.map((n) => n.appui), m.E * section(c).A);
    const F = new Float64Array(t.noeuds.length * 3);
    for (const k of t.pointCharge) F[k * 3 + 1] -= (60 * 9.81) / t.pointCharge.length;
    const N = cal.resoudre(F).N;
    const pire = Math.max(...t.barres.map((b, i) => taux(N[i], capacite(m, c, new THREE.Vector3(...t.noeuds[b.a].p).distanceTo(new THREE.Vector3(...t.noeuds[b.b].p))))));
    expect(pire).toBeLessThan(0.6);
  });

  it('les records lus dans la mémoire sont vérifiés', () => {
    const s = { getItem: () => JSON.stringify({ pont: { reussi: true, meilleur: 61 }, trou: { reussi: 'oui' }, x: null }) };
    expect(chargerRecords(s)).toEqual({ pont: { reussi: true, meilleur: 61 }, trou: { reussi: false } });
    expect(chargerRecords({ getItem: () => '{pas du json' })).toEqual({});
  });
});
