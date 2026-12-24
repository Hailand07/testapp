/**
 * Ce que l'on entend, fabriqué sur place : aucun fichier de son. Un bruit bref dont l'aigu s'éteint vite, et un grave qui descend.
 * Deux lois : la force faiblit avec la distance, et l'air garde l'aigu pour lui. Sans air, rien ne porte le son.
 */
/** Ce qui arrive à l'oreille (0 à 1). `energie` : J ; `d` : m ; `air` : part de l'air d'ici (0 : le vide). */
export const entendu = (energie: number, d: number, air = 1): number => Math.min(1, (0.9 * Math.cbrt(Math.max(0, energie) / 4e6) ** 0.5 * 25 * Math.sqrt(Math.min(1, Math.max(0, air)))) / Math.max(25, d));
/** L'aigu le plus haut qui reste à cette distance (Hz). */
export const aigu = (d: number): number => 9000 / (1 + Math.max(0, d) / 60);

const CLE = 'axiome.muet';
export class Son {
  private c: AudioContext | null = null; private sortie: AudioNode | null = null; private bruit: AudioBuffer | null = null;
  muet = false;
  constructor() { try { this.muet = localStorage.getItem(CLE) === '1'; } catch { /* pas de mémoire ici */ } }
  basculer(): void { this.muet = !this.muet; try { localStorage.setItem(CLE, this.muet ? '1' : '0'); } catch { /* tant pis */ } }
  /** Le navigateur ne laisse sonner qu'après un geste du joueur. */
  reveiller(): void {
    if (this.muet || typeof AudioContext === 'undefined') return;
    try {
      if (!this.c) {
        const c = this.c = new AudioContext(), doux = c.createDynamicsCompressor(), v = c.createGain(); doux.threshold.value = -14; doux.ratio.value = 8; v.gain.value = 0.55;
        v.connect(doux); doux.connect(c.destination); this.sortie = v;
        const n = c.sampleRate * 2, b = this.bruit = c.createBuffer(1, n, c.sampleRate), l = b.getChannelData(0); for (let i = 0; i < n; i++) l[i] = Math.random() * 2 - 1;
      }
      if (this.c.state === 'suspended') void this.c.resume().catch(() => { /* il se réveillera au prochain geste */ });
    } catch { this.c = null; }
  }
  private pret(): AudioContext | null { return !this.muet && this.c && this.c.state === 'running' ? this.c : null; }
  /** Un souffle de bruit qui s'éteint : `haut` Hz au départ, `bas` à la fin. */
  private souffle(c: AudioContext, force: number, duree: number, haut: number, bas: number, quand = 0): void {
    const t = c.currentTime + quand, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bruit; s.loop = true; f.type = 'lowpass';
    f.frequency.setValueAtTime(haut, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, bas), t + duree); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, force), t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f).connect(g).connect(this.sortie!); s.start(t, Math.random()); s.stop(t + duree + 0.05);
  }
  /** Le coup sourd qui pousse la poitrine. */
  private grave(c: AudioContext, force: number, duree: number, de: number, a: number): void {
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(a, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, force), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + duree); o.connect(g).connect(this.sortie!); o.start(t); o.stop(t + duree + 0.05);
  }
  /** Un coup de feu, dans ses mains. */
  coup(energie: number, air = 1): void {
    const c = this.pret(), v = entendu(energie * 60, 0, air); if (!c || v < 0.004) return; const gros = Math.min(1, energie / 3000);
    this.souffle(c, v, 0.12 + 0.12 * gros, 7500, 500); this.souffle(c, 0.25 * v, 0.5 + 0.7 * gros, 1300, 120, 0.04); this.grave(c, 0.8 * v, 0.13 + 0.1 * gros, 170 - 60 * gros, 45);
  }
  /** Une explosion, quand son bruit arrive. */
  explosion(energie: number, d: number, air = 1): void {
    const c = this.pret(), v = entendu(energie, d, air), h = aigu(d); if (!c || v < 0.004) return;
    this.souffle(c, v, 0.35, h, 200); this.souffle(c, 0.6 * v, 2.4 + Math.min(2, d / 150), Math.min(h, 900), 55, 0.05); this.grave(c, v, 0.9, 85, 26);
  }
  /** Le métal qui s'ouvre et se referme. */
  recharge(air = 1): void { const c = this.pret(); if (!c || air < 0.01) return; this.souffle(c, 0.12, 0.05, 6000, 2500); this.souffle(c, 0.16, 0.06, 4200, 1200, 0.16); }
}
