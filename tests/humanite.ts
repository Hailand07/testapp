import { readFileSync } from 'node:fs';
import { ouvrir, ouvrirAutre, ouvrirLisses, type Humanite } from '../src/style/squelette';
const lire = (f: string): ArrayBuffer => { const b = readFileSync(new URL(`../public/corps/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
/** Les vrais fichiers, ceux que la page charge. */
export const humanite = (): Humanite => ouvrir(lire('mouvements.bin'), lire('corps.bin'), lire('maniement.bin'));
/** Avec les corps de peau fine, faits dans Blender, et le personnage tout fait. */
export const humaniteLisse = (): Humanite => { const h = humanite(); ouvrirLisses(h, lire('corps-lisse.bin')); ouvrirAutre(h, lire('barbu.bin')); return h; };
