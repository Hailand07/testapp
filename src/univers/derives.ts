import * as THREE from 'three';
import { TraitsVivants } from '../visualisation/vues';
import { lireCarte } from './pluie';
import { R0 } from './relief';
import type { Univers } from './univers';

/**
 * Les courants marins en traits : de longs fils posés sur la mer, que l'eau emporte. Vus de haut, dans les deux regards.
 * Aucun calcul de loi ici. Un courant va à quelques centimètres par seconde : à cette hauteur, on l'accélère, et on resserre
 * l'écart entre le plus lent et le plus vif, sinon on ne verrait que le Gulf Stream.
 */
const FILS = 420;
const POINTS = 14;
interface Fil { lat: number; lon: number; vie: number; duree: number; trace: Float32Array; n: number }

export class Derives {
  readonly traits = new TraitsVivants(FILS * POINTS);
  private readonly fils: Fil[] = Array.from({ length: FILS }, () => ({ lat: 0, lon: 0, vie: 1, duree: 0, trace: new Float32Array(POINTS * 2), n: 0 }));
  /** Fils visibles à la dernière image, pour mesurer. */
  nombre = 0;

  constructor() {
    this.traits.alpha = 0;
  }

  /** `coule` : le temps de l'eau (s), nul quand l'horloge est arrêtée. */
  maj(coule: number, u: Univers, o: { axiome: number; D: number; lieu: { latitude: number; longitude: number }; placer: (lat: number, lon: number, h: number) => THREE.Vector3 }): void {
    const { D, lieu, placer } = o;
    const loin = Math.log10(D);
    const vu = Math.min(1, Math.max(0, (loin - 5.6) / 0.4)) * Math.min(1, Math.max(0, (8.3 - loin) / 0.5));
    this.traits.alpha = u.pluies ? vu * (0.75 + 0.15 * o.axiome) : 0;
    this.nombre = 0;
    if (!u.pluies || vu < 0.005) return;
    const { est, nord } = u.pluies.marins;
    const etendue = Math.min(1.35, (D * 0.75) / R0);
    const pas = (D * 0.065) / R0;
    this.traits.vider();
    for (const f of this.fils) {
      f.vie += coule;
      if (f.vie >= f.duree) this.naitre(f, u, lieu, etendue);
      if (!f.duree) continue;
      const [e, n] = [lireCarte(est, f.lat, f.lon), lireCarte(nord, f.lat, f.lon)];
      const v = Math.hypot(e, n);
      const k = v > 1e-4 ? (pas * coule * (v / 0.1) ** 0.6) / v : 0;
      const lat = Math.max(-1.5, Math.min(1.5, f.lat + n * k));
      const lon = f.lon + (e * k) / Math.max(0.1, Math.cos(f.lat));
      // Contre une terre, il s'arrête là.
      if (lireCarte(u.pluies.sol, lat, lon) < 0.5) [f.lat, f.lon] = [lat, lon];
      const place = Math.min(POINTS, 1 + Math.floor((f.vie / f.duree) * 2 * POINTS));
      if (place > f.n || f.vie * 2 > f.duree) {
        const du = f.duree / (2 * POINTS);
        if (Math.floor(f.vie / du) !== Math.floor((f.vie - coule) / du)) {
          f.trace.copyWithin(2, 0, 2 * (POINTS - 1));
          f.trace.set([f.lat, f.lon]);
          f.n = Math.min(POINTS, f.n + 1);
        }
      }
      // À la fin de sa vie, sa queue le rattrape.
      const reste = Math.min(f.n, Math.ceil(((f.duree - f.vie) / f.duree) * 3 * POINTS));
      let a = placer(f.lat, f.lon, D * 0.004);
      for (let i = 0; i < reste; i++) {
        const b = placer(f.trace[2 * i], f.trace[2 * i + 1], D * 0.004);
        this.traits.segment(a, b);
        a = b;
      }
      if (reste) this.nombre++;
    }
    this.traits.envoyer();
  }

  /** Un nouveau fil sous le regard, plutôt là où l'eau va vite ; aucun sur terre ni sous la glace. */
  private naitre(f: Fil, u: Univers, lieu: { latitude: number; longitude: number }, etendue: number): void {
    const { est, nord } = u.pluies!.marins;
    const premier = f.duree === 0;
    f.duree = 0;
    f.n = 0;
    for (let t = 0; t < 4; t++) {
      const [r, a] = [etendue * Math.sqrt(Math.random()), Math.random() * 2 * Math.PI];
      const lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(lieu.latitude) * Math.cos(r) + Math.cos(lieu.latitude) * Math.sin(r) * Math.cos(a))));
      const lon = lieu.longitude + Math.atan2(Math.sin(a) * Math.sin(r) * Math.cos(lieu.latitude), Math.cos(r) - Math.sin(lieu.latitude) * Math.sin(lat));
      if (lireCarte(u.pluies!.sol, lat, lon) > 0.3 || u.gelee({ latitude: lat, longitude: lon })) continue;
      if (Math.hypot(lireCarte(est, lat, lon), lireCarte(nord, lat, lon)) < 0.05 * Math.random()) continue;
      [f.lat, f.lon] = [lat, lon];
      f.duree = 4 + Math.random() * 4;
      f.vie = premier ? Math.random() * f.duree * 0.5 : 0;
      f.trace.set([lat, lon]);
      f.n = 1;
      return;
    }
  }
}
