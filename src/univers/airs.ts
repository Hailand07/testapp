import * as THREE from 'three';
import { TraitsVivants } from '../visualisation/vues';
import { lireCarte } from './pluie';
import { R0 } from './relief';
import type { Univers } from './univers';

/**
 * Le vent et la pluie en traits. En Axiome, de haut : des traits portés par le vent, et d'autres qui tombent là où il pleut.
 * Au sol, dans les deux regards : la pluie, quand il pleut ici. Aucun calcul de loi ici.
 */
const N = 900;
const GOUTTES = 260;
interface Brin { lat: number; lon: number; vie: number; duree: number; pluie: number; e: number; n: number }

export class Airs {
  readonly vents = new TraitsVivants(N);
  readonly pluie = new TraitsVivants(GOUTTES);
  readonly objet = new THREE.Group();
  private readonly brins: Brin[] = Array.from({ length: N }, () => ({ lat: 0, lon: 0, vie: 1, duree: 0, pluie: 0, e: 0, n: 0 }));
  private readonly gouttes = Array.from({ length: GOUTTES }, () => [Math.random(), Math.random(), Math.random()]);
  private force = 0;

  constructor() {
    this.objet.add(this.vents.objet, this.pluie.objet);
    this.vents.alpha = this.pluie.alpha = 0;
  }

  /** `placer` rend le point de l'image d'un lieu et d'une hauteur (m). */
  maj(dt: number, u: Univers, o: { axiome: number; D: number; /** Le temps file : les averses se confondent, on n'en montre plus. */ calme: boolean; echelle: number; lieu: { latitude: number; longitude: number }; placer: (lat: number, lon: number, h: number) => THREE.Vector3; sol: number }): void {
    const { D, axiome, lieu } = o;
    const haut = axiome * Math.min(1, Math.max(0, (Math.log10(D) - 5) / 0.5)) * Math.min(1, Math.max(0, (8.3 - Math.log10(D)) / 0.5));
    this.vents.alpha = u.pluies ? haut * 0.85 : 0;
    if (u.pluies && haut > 0.005) this.souffler(dt, u, o);
    // Au sol : il pleut, ou pas.
    const cible = D < 3000 && u.pluies && !o.calme ? u.pleut(lieu) : 0;
    this.force += (cible - this.force) * (1 - Math.exp(-dt * 1.5));
    this.pluie.alpha = Math.min(1, this.force * 1.6) * 0.55 * Math.min(1, Math.max(0, (3000 - D) / 1500));
    if (this.force > 0.01 && D < 3000) this.tomber(dt, u, o);
  }

  private souffler(dt: number, u: Univers, { D, lieu, placer }: Parameters<Airs['maj']>[2]): void {
    const p = u.pluies!;
    const s = u.saison;
    const etendue = Math.min(1.35, (D * 0.75) / R0);
    this.vents.vider();
    for (const b of this.brins) {
      b.vie += dt;
      if (b.vie >= b.duree) {
        // Un nouveau trait, quelque part sous le regard.
        const [r, a] = [etendue * Math.sqrt(Math.random()), Math.random() * 2 * Math.PI];
        b.lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(lieu.latitude) * Math.cos(r) + Math.cos(lieu.latitude) * Math.sin(r) * Math.cos(a))));
        b.lon = lieu.longitude + Math.atan2(Math.sin(a) * Math.sin(r) * Math.cos(lieu.latitude), Math.cos(r) - Math.sin(lieu.latitude) * Math.sin(b.lat));
        b.vie = b.duree ? 0 : Math.random() * 2;
        b.duree = 1.4 + Math.random() * 1.6;
        const P = lireCarte(p.saisons[s], b.lat, b.lon);
        [b.e, b.n] = u.vent({ latitude: b.lat, longitude: b.lon });
        b.pluie = Math.random() * 3200 < P && Math.random() < 0.65 ? 1 : 0;
      }
      const f = Math.sin(Math.PI * Math.min(1, b.vie / b.duree));
      if (b.pluie) {
        // La pluie : un trait court qui tombe.
        const h = D * 0.03 * (1 - ((b.vie * 1.3) % 1));
        this.vents.segment(placer(b.lat, b.lon, h), placer(b.lat, b.lon, h + D * 0.008 * f));
        continue;
      }
      // Le vent change en chemin : autour d'un cyclone, le trait tourne.
      if (Math.random() < 0.1) [b.e, b.n] = u.vent({ latitude: b.lat, longitude: b.lon });
      const { e, n } = b;
      const k = (D * 0.009) / R0;
      const c = Math.max(0.1, Math.cos(b.lat));
      b.lat = Math.max(-1.55, Math.min(1.55, b.lat + n * k * dt));
      b.lon += (e * k * dt) / c;
      this.vents.segment(placer(b.lat, b.lon, D * 0.012), placer(b.lat - n * k * 0.75 * f, b.lon - (e * k * 0.75 * f) / c, D * 0.012));
    }
    this.vents.envoyer();
  }

  private tomber(dt: number, u: Univers, o: Parameters<Airs['maj']>[2]): void {
    const { D, echelle, lieu, sol } = o;
    const neige = u.temperatureIci(lieu) < 273.15;
    const [e, n] = u.vent(lieu);
    // Une boîte autour du regard ; la goutte penche avec le vent.
    const L = Math.max(14, D * 1.8);
    const v = neige ? 1.6 : 9;
    const long = (neige ? 0.02 : 0.055) * L * 0.6;
    const [px, pz] = [e / v, -n / v];
    this.pluie.vider();
    const nb = Math.round(GOUTTES * Math.min(1, 0.35 + this.force));
    for (const [i, g] of this.gouttes.entries()) {
      if (i >= nb) break;
      g[1] -= (dt * v * Math.max(1, L / 20) ** 0.8) / L;
      if (g[1] < 0) [g[0], g[1], g[2]] = [Math.random(), g[1] + 1, Math.random()];
      const y = g[1] * L;
      const a = new THREE.Vector3((g[0] - 0.5) * L + px * y, y + sol, (g[2] - 0.5) * L + pz * y);
      this.pluie.segment(a.clone().multiplyScalar(echelle), a.add(new THREE.Vector3(px * long, long, pz * long)).multiplyScalar(echelle));
    }
    this.pluie.envoyer();
  }
}
