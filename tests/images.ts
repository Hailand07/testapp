import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { CARREAU, decoder } from '../src/univers/relief';

/** Lit une image grise de 8 bits (les nôtres), sans navigateur. */
export function lireGris(nom: string): Uint8Array {
  const f = readFileSync(`public/relief/${nom}.png`);
  const [l, h] = [f.readUInt32BE(16), f.readUInt32BE(20)];
  const morceaux: Buffer[] = [];
  for (let p = 8; p < f.length; p += f.readUInt32BE(p) + 12) if (f.toString('latin1', p + 4, p + 8) === 'IDAT') morceaux.push(f.subarray(p + 8, p + 8 + f.readUInt32BE(p)));
  const b = inflateSync(Buffer.concat(morceaux));
  const g = new Uint8Array(l * h);
  for (let y = 0; y < h; y++) {
    const t = b[y * (l + 1)];
    for (let x = 0; x < l; x++) {
      const [a, u, c] = [x ? g[y * l + x - 1] : 0, y ? g[(y - 1) * l + x] : 0, x && y ? g[(y - 1) * l + x - 1] : 0];
      const [pa, pb, pc] = [Math.abs(u - c), Math.abs(a - c), Math.abs(a + u - 2 * c)];
      g[y * l + x] = b[y * (l + 1) + 1 + x] + [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][t];
    }
  }
  return g;
}
export function lire(nom: string): Float32Array {
  const g = lireGris(nom);
  return decoder(g, nom === 'globe' ? g.length / 2 : (CARREAU + 2) ** 2);
}
