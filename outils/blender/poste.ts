/**
 * Prépare le poste d'animation : le corps habillé, debout, ses os, l'étui, la poche et le pistolet, lus par `gestes.py`.
 * Usage : npx rolldown outils/blender/poste.ts --file <dossier>/poste.mjs --platform node && node <dossier>/poste.mjs <dossier>/poste.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { assembler, NEUVE } from '../../src/style/arsenal';
import { personne } from '../../src/style/marcheurs';
import { Gestes } from '../../src/style/gestes';
import { ouvrir, ouvrirLisses } from '../../src/style/squelette';

const lire = (f: string): ArrayBuffer => { const b = readFileSync(`public/corps/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const H = ouvrir(lire('mouvements.bin'), lire('corps.bin'), lire('maniement.bin')); ouvrirLisses(H, lire('corps-lisse.bin'));
const e = personne(H, 'homme', undefined, undefined, undefined, true), c = e.corps, mv = H.mv, M = new Gestes(mv, c).maintien, p = mv.lire('repos', 0, mv.pose()), r5 = (x: number) => Math.round(x * 1e5) / 1e5;
const place = ([v, q]: [Vector3, Quaternion]) => ({ p: v.toArray().map(r5), q: q.toArray().map(r5) });
c.prendre(p); const os = mv.os.map((o, i) => ({ nom: o, de: mv.parent[i], p: M.place(c, o).toArray().map(r5) })), etui = place(M.etui(c)), poche = place(M.poche(c));
e.plier(p, 0, { pouvoir: 0, sommeil: 0 }, 1, false);
const paume = (s: 'l' | 'r') => M.place(c, `hand_${s}`).lerp(M.place(c, `middle_01_${s}`), 0.67).toArray().map(r5), P = e.pliage;
const pistolet = assembler('pistolet', NEUVE).pieces.map((x) => ({ nom: x.nom, points: x.forme.points.map((q) => q.map(r5)), facettes: x.forme.facettes.map((f) => [f.a, f.b, f.c]), couleur: x.forme.facettes[0]?.couleur ?? 0x888888 }));
writeFileSync(process.argv[2], JSON.stringify({ haut: c.haut, os, etui, poche, paume: { l: paume('l'), r: paume('r') }, points: P.points.map((x) => x.map(r5)), facettes: P.facettes.map((f) => [f.a, f.b, f.c, f.couleur]), peau: c.peau, tenus: Array.from({ length: c.peau }, (_, i) => c.tenu(i)), pistolet }));
console.log(P.points.length, 'points,', P.facettes.length, 'facettes,', pistolet.length, 'pièces');
