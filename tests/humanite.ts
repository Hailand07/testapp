import { readFileSync } from 'node:fs';
import { ouvrir, type Humanite } from '../src/style/squelette';
const lire = (f: string): ArrayBuffer => { const b = readFileSync(new URL(`../public/corps/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
/** Les vrais fichiers, ceux que la page charge. */
export const humanite = (): Humanite => ouvrir(lire('mouvements.bin'), lire('corps.bin'), lire('maniement.bin'));
