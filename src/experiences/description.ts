import { creerForme, DEFINITIONS, normaliserDims, normaliserScene, type Forme, type TypeForme } from '../monde/formes';
import { creerLoi, normaliserLoi, type Loi, type Portee, type SorteLoi } from '../lois/lois';
import type { CleMateriau } from '../batir/treillis';
import type { Paquet } from './partage';

/**
 * Décrire une scène en français (étape 8) : « un ravin de 6 m avec un pont en balsa, et la pesanteur de la Lune ».
 * Pas d'intelligence artificielle ici : un lecteur de phrases simple, prévisible et testé (tests/description.test.ts).
 * Il reconnaît des formes (et leurs synonymes), des tailles, des matériaux, des positions relatives et des lois ;
 * il dit ce qu'il a compris et ce qu'il a laissé de côté. Tout passe par normaliserScene / normaliserLoi.
 */

export interface Lecture {
  paquet: Paquet;
  /** Une ligne par chose comprise, dans l'ordre. */
  compris: string[];
  /** Les morceaux de phrase qu'il n'a pas su lire. */
  ignores: string[];
}

/** Minuscules, sans accents, apostrophes droites : on compare plus simplement. */
export const simplifier = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/œ/g, 'oe');

const NOMBRES: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20,
};

/** Les noms reconnus, du plus long au plus court (« plan incline » avant « plan »). */
const NOMS: [RegExp, TypeForme, string?][] = [
  [/\bplans? inclines?\b/, 'rampe'],
  [/\bcubes?\b|\bboites?\b|\bblocs?\b|\bcaisses?\b|\bpaves?\b|\bmurs?\b/, 'cube'],
  [/\bpyramides?\b/, 'pyramide'],
  [/\bspheres?\b|\bboules?\b|\bplanetes?\b/, 'sphere'],
  [/\bcylindres?\b|\bcolonnes?\b|\bpoteaux?\b|\bpiliers?\b/, 'cylindre'],
  [/\bcones?\b/, 'cone'],
  [/\brampes?\b|\bpentes?\b/, 'rampe'],
  [/\bescaliers?\b/, 'escalier'],
  [/\bbassins?\b|\bpiscines?\b/, 'trou', 'bassin'],
  [/\btrous?\b|\bfosses?\b|\bravins?\b|\bfaille\b/, 'trou'],
  [/\bponts?\b|\bpasserelles?\b/, 'pont'],
  [/\btours?\b|\bpylones?\b/, 'tour'],
  [/\bcharpentes?\b|\btoits?\b|\btoitures?\b|\bhangars?\b/, 'charpente'],
  [/\bcollines?\b|\bbosses?\b/, 'surface', 'colline'],
  [/\bvallees?\b|\bcuvettes?\b/, 'surface', 'vallee'],
  [/\bsurfaces?\b|\bterrains? ondule/, 'surface'],
];

const EQUATIONS: Record<string, string> = {
  colline: '3 * exp(-(x^2 + z^2) / 8)',
  vallee: '(x^2 + z^2) / 12',
};

/** Le côté horizontal (demi-largeur) et la hauteur d'une forme, pour poser la suivante à côté ou dessus. */
function encombrement(f: Forme): { demi: number; haut: number } {
  const d = f.dims;
  switch (f.type) {
    case 'cube': return { demi: d.largeur / 2, haut: d.hauteur };
    case 'pyramide': return { demi: d.cote / 2, haut: d.hauteur };
    case 'sphere': return { demi: d.rayon, haut: 2 * d.rayon };
    case 'cylindre': case 'cone': return { demi: d.rayon, haut: d.hauteur };
    case 'rampe': case 'escalier': return { demi: d.longueur / 2, haut: d.hauteur };
    case 'trou': return { demi: d.largeur / 2, haut: 0 };
    case 'surface': return { demi: d.etendue / 2, haut: 3 };
    case 'pont': return { demi: d.portee / 2, haut: 0 };
    case 'tour': return { demi: d.base / 2, haut: d.hauteur };
    case 'charpente': return { demi: d.portee / 2, haut: (d.portee / 2) * Math.tan((d.pente * Math.PI) / 180) };
  }
}

const nombre = (t: string) => Number(t.replace(',', '.'));
const fr = (x: number) => (Math.round(x * 100) / 100).toString().replace('.', ',');

/** Les mesures d'un morceau de phrase : « de 3 m de haut », « large de 2 m », « de 50 cm »… */
function mesures(c: string): { cle: string | null; valeur: number }[] {
  const r: { cle: string | null; valeur: number }[] = [];
  const re = /(haute?s?|larges?|longue?s?|profonde?s?|epaisse?s?)?\s*(?:de\s+|d'\s*)?(\d+(?:[.,]\d+)?)\s*(m\b|metres?\b|cm\b|centimetres?\b|marches?\b|etages?\b|kn\b)\s*(?:de\s+|d')?\s*(haut(?:eur)?|large(?:ur)?|long(?:ueur)?|portee|rayon|diametre|profondeur|profond|cote|section)?/g;
  for (const m of c.matchAll(re)) {
    let v = nombre(m[2]);
    const unite = m[3];
    if (unite.startsWith('c')) v /= 100;
    const avant = m[1] ?? '';
    const apres = m[4] ?? '';
    let cle: string | null = null;
    if (unite.startsWith('marche')) cle = 'marches';
    else if (unite.startsWith('etage')) cle = 'etages';
    else if (unite === 'kn') cle = 'charge';
    else if (/^haut/.test(avant) || /^haut/.test(apres)) cle = 'hauteur';
    else if (/^larg/.test(avant) || /^larg/.test(apres)) cle = 'largeur';
    else if (/^long/.test(avant) || /^long/.test(apres)) cle = 'longueur';
    else if (/^profond/.test(avant) || /^profond/.test(apres)) cle = 'profondeur';
    else if (apres === 'portee') cle = 'portee';
    else if (apres === 'rayon') cle = 'rayon';
    else if (apres === 'diametre') cle = 'diametre';
    else if (apres === 'cote') cle = 'cote';
    else if (apres === 'section' || /^epais/.test(avant)) cle = 'section';
    if (cle === 'section') v *= 100; // la section est en centimètres
    r.push({ cle, valeur: v });
  }
  // « rayon de 2 m », « portée de 10 m » : le nom avant le nombre.
  for (const m of c.matchAll(/\b(rayon|diametre|portee|hauteur|largeur|longueur|profondeur|cote)\s+(?:de\s+)?(\d+(?:[.,]\d+)?)\s*(m\b|metres?\b|cm\b)?/g)) {
    let v = nombre(m[2]);
    if (m[3]?.startsWith('c')) v /= 100;
    const deja = r.find((x) => x.cle === null && Math.abs(x.valeur - v) < 1e-9);
    if (deja) deja.cle = m[1];
    else r.push({ cle: m[1], valeur: v });
  }
  return r;
}

/** Une mesure sans précision (« un cube de 3 m ») : la dimension principale de chaque forme. */
function appliquerMesure(type: TypeForme, dims: Record<string, number>, cle: string | null, v: number): void {
  const def = new Set(DEFINITIONS[type].dimensions.map((d) => d.cle));
  if (cle === 'diametre') {
    if (def.has('rayon')) dims.rayon = v / 2;
    return;
  }
  if (cle === 'longueur' && !def.has('longueur') && def.has('portee')) cle = 'portee';
  if (cle === 'largeur' && !def.has('largeur') && def.has('base')) cle = 'base';
  if (cle === 'largeur' && !def.has('largeur') && def.has('cote')) cle = 'cote';
  if (cle === 'hauteur' && type === 'sphere') cle = 'diametre';
  if (cle === 'diametre') return appliquerMesure(type, dims, 'diametre', v);
  if (cle && def.has(cle)) {
    dims[cle] = v;
    return;
  }
  if (cle && cle !== 'cote') return;
  switch (type) {
    case 'cube': dims.largeur = dims.hauteur = dims.profondeur = v; break;
    case 'pyramide': dims.hauteur = (v * dims.hauteur) / dims.cote; dims.cote = v; break;
    case 'sphere': dims.rayon = v / 2; break;
    case 'cylindre': case 'cone': case 'tour': dims.hauteur = v; break;
    case 'rampe': case 'escalier': dims.longueur = v; break;
    case 'trou': dims.largeur = dims.longueur = v; break;
    case 'surface': dims.etendue = v; break;
    case 'pont': case 'charpente': dims.portee = v; break;
  }
}

interface Etat {
  formes: Forme[];
  lois: Loi[];
  compris: string[];
}

const PESANTEURS: [RegExp, number, string][] = [
  [/\blune\b/, 1.62, 'de la Lune'],
  [/\bmars\b/, 3.71, 'de Mars'],
  [/\bjupiter\b/, 24.79, 'de Jupiter'],
  [/\bterre\b|\bterrestre\b/, 9.81, 'de la Terre'],
];

/** Une loi posée partout (ou dans une bulle), avec des valeurs. */
function poserLoi(e: Etat, sorte: SorteLoi, valeurs: Record<string, number>, texte: string, portee: Portee = { type: 'univers' }) {
  const l = creerLoi(sorte, portee);
  l.valeurs = { ...l.valeurs, ...valeurs };
  // Une seule loi de cette sorte partout : la nouvelle remplace l'ancienne.
  if (portee.type === 'univers') e.lois = e.lois.filter((x) => !(x.sorte === sorte && x.portee.type === 'univers'));
  e.lois.push(l);
  e.compris.push(texte);
}

/** Les lois d'un morceau de phrase. Rend vrai si elle en a trouvé une. */
function lireLois(c: string, e: Etat): boolean {
  let trouve = false;
  if (/sans (pesanteur|gravite)|apesanteur|en impesanteur/.test(c)) {
    poserLoi(e, 'pesanteur', { g: 0 }, 'Sans pesanteur (g = 0)');
    trouve = true;
  } else if (/pesanteur|gravite|comme sur|sur (la lune|mars|jupiter)/.test(c)) {
    const g = c.match(/g\s*=\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m\/s/);
    const p = PESANTEURS.find(([re]) => re.test(c));
    if (g) {
      const v = nombre(g[1] ?? g[2]);
      poserLoi(e, 'pesanteur', { g: v }, `Pesanteur g = ${fr(v)} m/s²`);
      trouve = true;
    } else if (p) {
      poserLoi(e, 'pesanteur', { g: p[1] }, `Pesanteur ${p[2]} (g = ${fr(p[1])} m/s²)`);
      trouve = true;
    }
  }
  if (/\bglace\b|\bglacee?s?\b|verglas|glissante?s?\b|patinoire/.test(c)) {
    poserLoi(e, 'frottement', { mu: 0.05 }, 'Sol de glace (μ = 0,05)');
    trouve = true;
  } else if (/caoutchouc|adherente?s?\b|antiderapante?/.test(c)) {
    poserLoi(e, 'frottement', { mu: 1.1 }, 'Sol de caoutchouc (μ = 1,1)');
    trouve = true;
  }
  if (/\bvent\b/.test(c)) {
    const a = /tempete|tres fort/.test(c) ? 12 : /\bfort\b/.test(c) ? 7 : /leger|faible|brise/.test(c) ? 1.5 : 3;
    const cap = /est\b|droite/.test(c) ? 90 : /ouest|gauche/.test(c) ? 270 : /nord|derriere|loin/.test(c) ? 180 : 0;
    const noms: Record<number, string> = { 0: 'vers le sud (vers toi)', 90: 'vers l’est', 180: 'vers le nord', 270: 'vers l’ouest' };
    poserLoi(e, 'vent', { a, cap, monte: 0 }, `Vent de ${fr(a)} m/s² ${noms[cap]}`);
    trouve = true;
  }
  if (/champ magnetique|\baimant/.test(c)) {
    poserLoi(e, 'magnetique', { B: 1, qm: 2 }, 'Champ magnétique vertical (B = 1 T) : les billes tournent');
    trouve = true;
  }
  if (/sous l'eau|dans l'eau|tout(e)? en eau|monde d'eau|ocean/.test(c) && !/bassin|piscine/.test(c)) {
    poserLoi(e, 'fluide', { rho: 1000 }, 'Tout est sous l’eau (les billes de 500 kg/m³ flottent)');
    trouve = true;
  }
  if (/\bondes?\b|\bvagues?\b|\bondule|interferen/.test(c) && !e.lois.some((l) => l.sorte === 'onde')) {
    const deux = /deux sources|interferen/.test(c);
    // Une bulle qui ondule, à côté de ce qui est déjà posé.
    const x = e.formes.length ? Math.max(...e.formes.map((f) => f.position[0] + encombrement(f).demi)) + 6.5 : 0;
    poserLoi(e, 'onde', { sources: deux ? 2 : 1, A: 0.3, lambda: 1.5, f: 0.6, ecart: 3 }, deux ? 'Une onde à deux sources (interférences)' : 'Une onde qui part d’une source', { type: 'zone', centre: [x, 0, 0], rayon: 5 });
    trouve = true;
  }
  return trouve;
}

/** Les formes d'un morceau de phrase. Rend vrai si elle en a trouvé une. */
function lireFormes(c: string, e: Etat): boolean {
  // Chaque nom de forme trouvé, à sa place dans la phrase.
  const trouves: { i: number; type: TypeForme; variante?: string; fin: number }[] = [];
  for (const [re, type, variante] of NOMS) {
    const g = new RegExp(re.source, 'g');
    for (const m of c.matchAll(g)) {
      const i = m.index ?? 0;
      if (trouves.some((t) => i >= t.i && i < t.fin)) continue;
      // « tour » dans « autour », « pente » douce qualifiant une rampe déjà nommée : on ne garde que les mots entiers (\b).
      trouves.push({ i, type, variante, fin: i + m[0].length });
    }
  }
  trouves.sort((a, b) => a.i - b.i);
  if (trouves.length === 0) return false;
  trouves.forEach((t, k) => {
    // Le morceau qui décrit cette forme : de son nom au nom suivant.
    const debut = k === 0 ? 0 : trouves[k - 1].fin;
    const bout = c.slice(debut, k + 1 < trouves.length ? trouves[k + 1].i : c.length);
    const avant = c.slice(Math.max(debut, t.i - 24), t.i);
    const nb = avant.match(/(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt)\s+(?:grande?s?\s+|petite?s?\s+|hautes?\s+|gros(?:se)?s?\s+)?$/);
    const n = Math.min(12, nb ? (NOMBRES[nb[1]] ?? Number(nb[1])) || 1 : 1);
    for (let q = 0; q < n; q++) creer(t.type, t.variante, bout, e, q > 0);
  });
  return true;
}

function creer(type: TypeForme, variante: string | undefined, c: string, e: Etat, copie: boolean): void {
  const f = creerForme(type, e.formes);
  const dims = { ...f.dims };
  const echelle = /\bgeante?s?\b|immense/.test(c) ? 3 : /\bgrande?s?\b|\bgros(se)?\b|\bhaute?s?\b(?!\s*de)/.test(c) ? 1.8 : /\bpetite?s?\b|\bminuscule/.test(c) ? 0.5 : 1;
  if (echelle !== 1) {
    for (const d of DEFINITIONS[type].dimensions) if (d.unite === 'm') dims[d.cle] *= echelle;
  }
  for (const m of mesures(c)) appliquerMesure(type, dims, m.cle, m.valeur);
  if (variante && EQUATIONS[variante]) f.equation = EQUATIONS[variante];
  const mat = c.match(/\ben (acier|bois|balsa|metal|fer)\b/);
  if (f.materiau && mat) f.materiau = ({ acier: 'acier', metal: 'acier', fer: 'acier', bois: 'bois', balsa: 'balsa' } as Record<string, CleMateriau>)[mat[1]];
  // Un pont sans longueur dite franchit le dernier trou : un peu plus long que lui, posé dessus.
  const dernierTrou = [...e.formes].reverse().find((x) => x.type === 'trou');
  const longueurDite = mesures(c).some((m) => m.cle === null || m.cle === 'longueur' || m.cle === 'portee');
  if (type === 'pont' && dernierTrou && !e.formes.some((x) => x.type === 'pont' && x.position[0] === dernierTrou.position[0] && x.position[2] === dernierTrou.position[2])) {
    if (!longueurDite) dims.portee = dernierTrou.dims.largeur + 1.6;
    f.dims = normaliserDims(type, dims);
    f.position = [...dernierTrou.position];
  } else {
    f.dims = normaliserDims(type, dims);
    f.position = placer(f, c, e, copie);
  }
  if (f.type === 'trou') f.position[1] = 0;
  if (variante === 'bassin') f.nom = /piscine/.test(c) ? 'Piscine' : 'Bassin';
  e.formes.push(f);
  e.compris.push(resume(f));
  // Un bassin : un trou rempli d'eau (une bulle de fluide qui en épouse le fond).
  if (variante === 'bassin') {
    const r = Math.min(f.dims.largeur, f.dims.longueur, f.dims.profondeur * 2) / 2;
    const rho = /mercure/.test(c) ? 13600 : /huile/.test(c) ? 900 : 1000;
    poserLoi(e, 'fluide', { rho }, `… rempli ${rho === 13600 ? 'de mercure' : rho === 900 ? 'd’huile' : 'd’eau'} (ρ = ${fr(rho)} kg/m³)`, { type: 'zone', centre: [f.position[0], -r, f.position[2]], rayon: r });
  }
}

/** Où poser une forme : au centre, à côté de la précédente, dessus… */
function placer(f: Forme, c: string, e: Etat, copie: boolean): [number, number, number] {
  const prec = e.formes[e.formes.length - 1];
  const moi = encombrement(f);
  if (!prec || /au (centre|milieu)/.test(c)) return [0, 0, 0];
  const lui = encombrement(prec);
  const ecart = c.match(/a (\d+(?:[.,]\d+)?)\s*m(?:etres?)?\b/);
  const marge = ecart ? nombre(ecart[1]) : 1.5;
  const [x, y, z] = prec.position;
  if (!copie && /(au-dessus|dessus|sur (le|la|ce|cette)\b)/.test(c) && prec.type !== 'trou') return [x, y + lui.haut, z];
  // À gauche, à droite, devant, derrière : à côté de tout ce qui est déjà posé, pour ne rien chevaucher.
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const g of e.formes) {
    const d = encombrement(g).demi;
    b.x0 = Math.min(b.x0, g.position[0] - d);
    b.x1 = Math.max(b.x1, g.position[0] + d);
    b.z0 = Math.min(b.z0, g.position[2] - d);
    b.z1 = Math.max(b.z1, g.position[2] + d);
  }
  const milieuX = (b.x0 + b.x1) / 2;
  if (!copie && /derriere/.test(c)) return [milieuX, 0, b.z0 - moi.demi - marge];
  if (!copie && /devant/.test(c)) return [milieuX, 0, b.z1 + moi.demi + marge];
  if (!copie && /a gauche/.test(c)) return [b.x0 - moi.demi - marge, 0, z];
  if (!copie && /a droite/.test(c)) return [b.x1 + moi.demi + marge, 0, z];
  return [x + lui.demi + moi.demi + marge, 0, z];
}

function resume(f: Forme): string {
  const d = f.dims;
  const m = (x: number) => `${fr(x)} m`;
  const mat = f.materiau ? ` en ${f.materiau}` : '';
  switch (f.type) {
    case 'cube': return `Cube ${fr(d.largeur)} × ${fr(d.hauteur)} × ${fr(d.profondeur)} m`;
    case 'pyramide': return `Pyramide, base ${m(d.cote)}, hauteur ${m(d.hauteur)}`;
    case 'sphere': return `Sphère de rayon ${m(d.rayon)}`;
    case 'cylindre': return `Cylindre, rayon ${m(d.rayon)}, hauteur ${m(d.hauteur)}`;
    case 'cone': return `Cône, rayon ${m(d.rayon)}, hauteur ${m(d.hauteur)}`;
    case 'rampe': return `Rampe de ${m(d.longueur)}, ${m(d.hauteur)} de haut`;
    case 'escalier': return `Escalier de ${d.marches} marches, ${m(d.hauteur)} de haut`;
    case 'trou': return `${f.nom === 'Bassin' || f.nom === 'Piscine' ? f.nom : 'Trou'} ${fr(d.largeur)} × ${fr(d.longueur)} m, ${m(d.profondeur)} de profondeur`;
    case 'surface': return `Surface y = ${f.equation}`;
    case 'pont': return `Pont${mat} de ${m(d.portee)}, barres de ${fr(d.section)} cm${d.charge ? `, ${fr(d.charge)} kN au milieu` : ''}`;
    case 'tour': return `Tour${mat} de ${m(d.hauteur)}`;
    case 'charpente': return `Charpente${mat} de ${m(d.portee)}, pente ${fr(d.pente)}°`;
  }
}

/** Lit une description et rend la scène (formes et lois) avec ce qui a été compris. */
export function decrire(texte: string): Lecture {
  const e: Etat = { formes: [], lois: [], compris: [] };
  const ignores: string[] = [];
  const brut = texte.slice(0, 2000);
  // On découpe en morceaux (phrases, virgules, « et », « puis », « avec ») en gardant le texte d'origine pour le dire.
  const morceaux = brut.split(/(?<!\d)[.](?!\d)|[;!?\n]+|(?<!\d),|,(?!\d)|\bpuis\b|\bensuite\b|\bavec\b|\bet\b(?=\s+(?:un|une|des|deux|trois|quatre|cinq|six|la|le|les|du|sans|tout)\b)/i);
  for (const brutM of morceaux) {
    const m = brutM.trim();
    if (!m) continue;
    const c = simplifier(m);
    const loi = lireLois(c, e);
    const forme = lireFormes(c, e);
    if (!loi && !forme && /[a-z]{3,}/.test(c) && !/^(il y a|je veux|mets?|ajoute|construis|fais|cree|une scene|scene)\b.{0,12}$/.test(c)) ignores.push(m);
  }
  const formes = normaliserScene({ version: 1, formes: e.formes }).formes;
  const lois = e.lois.map(normaliserLoi).filter((l): l is Loi => !!l);
  return { paquet: { v: 1, formes, lois }, compris: e.compris, ignores };
}
