import { DEG } from './astres';
import type { Flots } from './eaux';
import { vitesseCourant } from './marche';
import { nommer } from './plantes';
import { lireCarte, pesees } from './pluie';
import { direction, R0 } from './relief';
import { CAUSES } from './filons';
import { coupe, croute, ETAGES, nappe, paroi, TERRES } from './sousSol';
import type { Lieu, Univers } from './univers';

/**
 * Pourquoi ici est comme ça (VISION.md §11, phase 2, point 7). Sans affichage. On lit un lieu, puis on remonte de cause en cause
 * jusqu'à une loi qu'on peut changer. Rien n'est écrit d'avance pour un lieu : chaque phrase vient d'un nombre calculé,
 * et la raison retenue est celle qui pèse le plus dans la formule même qui a fait ce lieu.
 */
export interface Maillon { /** La loi qui agit. */ loi: string; /** Ce qu'elle fait ici. */ texte: string }
export interface Lecture { nom: string; causes: Maillon[] }

const fr = (x: number, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
const deg = (k: number) => `${fr(k - 273.15)}\u00a0°C`;
const rond = (x: number) => (Math.abs(x) < 10 ? Math.round(x) : +x.toPrecision(2));
const maj = (t: string) => t[0].toUpperCase() + t.slice(1);
/** Lumière moyenne de l'année à l'équateur, à peu près (W/m²) : en dessous, une plante en manque. */
const PLEIN_JOUR = 415;
const SECHE = 0.3;

export function lireLieu(u: Univers, l: Lieu): Lecture | null {
  const p = u.pluies;
  if (!p) return null;
  const h = u.altitude(l);
  const eau = u.niveauEau(l);
  if (h < eau) return eau > u.mer || (u.eaux?.lacA(l.latitude, l.longitude) ?? -1) >= 0 ? eauDouce(u, l, eau - h) : mer(u, l, eau - h);

  const vert = u.vert(l, h);
  const causes: Maillon[] = [];
  if (!vert) return { nom: 'Plage', causes: [{ loi: 'vagues', texte: 'La mer monte jusqu’ici et laisse son sel : rien ne pousse.' }, ...sol(u, l, h), ...sousSol(u, l, h)] };

  const pluie = lireCarte(p.annee, l.latitude, l.longitude);
  const boit = lireCarte(p.boit, l.latitude, l.longitude);
  const froid = Math.min(1, Math.max(0, (vert.ete - 278) / 20));
  const jour = lireCarte(p.soleil, l.latitude, l.longitude) / PLEIN_JOUR;
  const nu = vert.herbe + vert.arbres < 0.15;
  const manqueEau = vert.eau <= froid;
  // Moins du cinquième de ce que l'air réclame, comme dans `deserts` ; au froid, c'est la toundra.
  const desert = manqueEau && vert.eau < 0.2 && vert.ete > 284;
  const nom = vert.ete < 272 ? 'Neige et glace' : desert ? 'Désert' : nu ? 'Sol gelé' : maj(nommer(vert));

  // 1. La plante : ce qui la retient, ou ce qui lui permet de payer son bois.
  const gain = `${fr(vert.pousse, vert.pousse < 0.1 ? 2 : 1)} kg par m² et par an`;
  if (froid <= 0) causes.push({ loi: 'photosynthese', texte: `Trop froid pour une feuille : ${deg(vert.ete)} à la plus belle saison.` });
  else if (vert.arbres > 0.55) causes.push({ loi: 'arbre', texte: `L’arbre gagne ${gain} : assez pour payer son bois.` });
  else if (manqueEau && vert.eau < 0.62) causes.push({ loi: vert.eau < SECHE ? 'photosynthese' : 'arbre', texte: `La plante ne trouve que ${fr(vert.eau * 100)} % de l’eau que l’air lui réclame${desert || nu ? ' : presque rien ne pousse' : ' : trop peu pour une forêt'}.` });
  else causes.push({ loi: 'arbre', texte: `${froid < jour ? `La belle saison n’a que ${deg(vert.ete)}` : 'La lumière est faible'} : ${gain}, trop peu pour ${vert.arbres > 0.12 ? 'que l’arbre tienne partout' : 'payer le bois d’un arbre'}.` });

  // L'herbe a-t-elle été brûlée, ou broutée ?
  const b = u.paturage.etat(u, l), noire = u.paturage.noircie(u, l);
  if (noire) causes.push({ loi: 'combustion', texte: `Le feu est passé. L’herbe est redevenue chaleur, eau et gaz${b ? ` ; ses racines sont vivantes : ${b.jours < 3000 ? `haute dans ${fr(Math.max(2, rond(b.jours)))} jours` : 'elle attend de quoi repousser'}` : ''}.` });
  else if (b && b.reste < 0.88) {
    const suite = b.jours < 3000 ? `À ce rythme, elle sera haute dans ${fr(Math.max(2, rond(b.jours)))} jours.` : b.eau <= 0.05 || b.chaud <= 0.05 ? `Elle attend ${b.chaud <= b.eau ? 'la chaleur' : 'la pluie'} pour repousser.` : 'Elle ne repousse presque pas.';
    causes.push({ loi: 'repousse', texte: `Broutée, il en reste ${fr(b.reste * 100)} %. ${suite}` });
  }

  // 2. L'eau : une rivière proche, ou la pluie et ce qui la fait.
  if (vert.eau > boit + 0.08) causes.push({ loi: 'ecoulement', texte: 'Une rivière toute proche donne à boire aux racines.' });
  causes.push(...pourquoiPleut(u, l, pluie));

  // 3. La chaleur.
  causes.push(...chaleur(u, l, h));
  causes.push(...sol(u, l, h), ...sousSol(u, l, h));
  return { nom, causes };
}

/** Ce qui fait la pluie ici : la raison qui pèse le plus, dans le sens de ce qui tombe. */
function pourquoiPleut(u: Univers, l: Lieu, pluie: number): Maillon[] {
  const x = pesees(u.pluies!, l.latitude, l.longitude);
  const total = x.monte + x.grimpe + x.humide + x.plein;
  const sens = total < 0 ? -1 : 1;
  const [raison, poids] = Object.entries(x).map(([c, v]) => [c, v * sens] as const).sort((a, b) => b[1] - a[1])[0];
  const tombe = `Il tombe ${fr(rond(pluie))} mm d’eau par an`;
  if (Math.abs(total) < 0.15 || poids < 0.1) return [{ loi: 'pluie', texte: `${tombe} : à peu près autant que sur une terre ordinaire.` }];
  const phrases: Record<string, [string, string, string]> = {
    monte: ['vents', 'L’air redescend ici : il se réchauffe et garde son eau.', 'L’air monte ici : il se refroidit et lâche son eau.'],
    grimpe: ['pluie', 'Le vent descend des hauteurs : il a laissé sa pluie de l’autre côté.', 'Le vent grimpe la pente, se refroidit et lâche son eau.'],
    humide: ['pluie', 'Le vent arrive presque sec : la mer est loin, ou il a déjà tout laissé en route.', 'Le vent arrive chargé d’eau.'],
    plein: ['pluie', 'L’air est froid : il porte peu d’eau.', 'L’air est chaud : il porte beaucoup d’eau.'],
  };
  const [loi, moins, plus] = phrases[raison];
  const texte = sens < 0 ? moins : plus;
  if (loi === 'pluie') return [{ loi, texte: `${tombe}. ${texte}` }];
  return [{ loi: 'pluie', texte: `${tombe}.` }, { loi, texte }];
}

function chaleur(u: Univers, l: Lieu, h: number): Maillon[] {
  const r: Maillon[] = [];
  const T = u.temperatureIci(l);
  const perd = (u.registre.valeur('gamma') * Math.max(0, h - u.mer)) / 1000;
  if (perd > 3) r.push({ loi: 'altitude', texte: `En ce moment, il fait ${deg(T)} : à ${fr(rond(h - u.mer))} m de haut, il en manque ${fr(perd)}.` });
  else r.push({ loi: 'chaleur', texte: `En ce moment, il fait ${deg(T)} : le Soleil ${Math.abs(l.latitude) < 25 * DEG ? 'tape presque droit' : Math.abs(l.latitude) > 55 * DEG ? 'rase le sol et chauffe peu' : 'arrive de biais'}.` });
  return [...r, ...apport(u, l)];
}
function apport(u: Univers, l: Lieu): Maillon[] {
  const a = u.apportMarin(l);
  return Math.abs(a) < 0.5 ? [] : [{ loi: 'courants', texte: `Les courants marins ${a > 0 ? 'ajoutent' : 'retirent'} ${fr(Math.abs(a), 1)}\u00a0°C.` }];
}

/** Le sol lui-même : ce qui l'use, ou ce qui le bâtit. */
function sol(u: Univers, l: Lieu, h: number): Maillon[] {
  const pente = u.pente(l) / DEG;
  const x = u.usureIci(l);
  const ou = `${fr(rond(h - u.mer))} m d’altitude, une pente de ${fr(pente)}°`;
  if (Number.isNaN(x)) return [{ loi: 'erosion', texte: `${ou}.` }];
  if (Math.abs(x) < 0.002) return [{ loi: 'erosion', texte: `${ou}. L’eau n’y change presque rien.` }];
  const mm = Math.abs(x) * 1000;
  return [{ loi: x > 0 ? 'erosion' : 'depot', texte: `${ou}. En mille ans, l’eau ${x > 0 ? 'enlève' : 'ajoute'} ici ${mm < 1000 ? `${fr(Math.max(1, mm / 10))} cm` : `${fr(mm / 1000, 1)} m`} de terre.` }];
}

/** Ce qu'on trouverait en creusant : les premiers mètres, puis jusqu'au centre. */
function sousSol(u: Univers, l: Lieu, h: number): Maillon[] {
  const e = u.endroitSol(l), lits = coupe(e), long = (m: number) => (m < 1 ? `${fr(rond(m * 100))} cm` : `${fr(m, m < 10 ? 1 : 0)} m`), eau = Math.min(nappe(e), Math.max(0, h - u.niveauEau(l)));
  const suite = lits.map((q, i) => { const n = TERRES[q.m].nom.toLowerCase(); return Number.isFinite(q.jusqua) ? `${n} jusqu’à ${long(q.jusqua)}` : i ? `puis ${n}` : n; }).join(', ');
  const q = lits.find((x) => x.jusqua > 1) ?? lits[lits.length - 1], t = TERRES[q.m], tient = paroi(t, u.g, u.registre.valeur('colle') / 100), C = croute(h - u.mer), sous = u.interieur.a(C, e.T), fond = u.interieur.a(1e9, e.T), [f] = u.filons(l), porte = u.porteIci(l);
  return [
    { loi: 'tenue', texte: `Sous le sol : ${suite}. Une paroi droite ${tient < 0.15 ? 'n’y tient pas' : tient < 100 ? `y tient ${long(tient)}` : 'y tient toujours'}. L’eau est à ${long(eau)}.` },
    { loi: 'portance', texte: `Une semelle de 60 cm, à 40 cm sous terre, y porte ${porte.portance / 9810 < 200 ? `${fr(porte.portance / 9810, 0)} t par m²` : 'plus de 200 t par m²'}. ${porte.portance < 1.2e5 ? 'C’est peu : un mur lourd demande plus large, ou plus profond.' : 'De quoi tenir un mur de pierre.'}` },
    ...(f ? [{ loi: 'filon', texte: `${TERRES[f.m].nom} : un filon à ${fr(rond(Math.max(1, Math.hypot(f.e, f.n))))} m. ${CAUSES[f.m]}` }] : []),
    { loi: 'interieur', texte: `La croûte fait ${fr(C / 1000)} km : dessous, ${deg(sous.T)}. Puis ${ETAGES.map((x) => x.nom.toLowerCase()).join(', ')} : ${fr(rond(fond.T - 273))} °C au centre.` },
  ];
}

function mer(u: Univers, l: Lieu, fond: number): Lecture {
  const causes: Maillon[] = [{ loi: 'mer', texte: `Le sol est ${fr(rond(fond))} m plus bas que l’eau.` }];
  if (u.gelee(l)) causes.push({ loi: 'chaleur', texte: 'Il fait assez froid pour que l’eau salée gèle.' });
  else {
    const v = u.vagues(l);
    const [e, n] = u.vent(l);
    if (v) causes.push({ loi: 'vagues', texte: `Des vagues de ${fr(v.hauteur, 1)} m. Ici, le vent souffle à ${fr(Math.hypot(e, n) * 3.6)} km/h.` });
    const c = u.courantMarin(l);
    causes.push({ loi: 'courants', texte: `L’eau ${Math.hypot(...c) < 0.005 ? 'ne va presque nulle part' : `avance de ${fr(Math.hypot(...c) * 86.4, 1)} km par jour`}.` });
    const a = u.apportMarin(l);
    causes.push({ loi: 'chaleur', texte: `En ce moment, il fait ${deg(u.temperatureIci(l))}${Math.abs(a) < 0.5 ? '' : `, dont ${a > 0 ? '+' : '−'}\u00a0${fr(Math.abs(a), 1)}\u00a0°C venus avec les courants`}.` });
  }
  return { nom: u.gelee(l) ? 'Mer gelée' : 'Mer', causes };
}

function eauDouce(u: Univers, l: Lieu, fond: number): Lecture {
  const k = u.eaux!.lacA(l.latitude, l.longitude);
  const lac = k >= 0 && u.flots!.lacs[k] > u.altitude(l);
  const profond = `${fr(fond, fond < 10 ? 1 : 0)} m d’eau`;
  const r = u.eaux!.rive(direction(l.latitude, l.longitude), u.flots!, u.moment(l));
  if (lac) {
    const plein = u.flots!.lacs[k] >= u.eaux!.lacs[k].trop - 0.5;
    return { nom: 'Lac', causes: [{ loi: 'ecoulement', texte: `${maj(profond)}. ${plein ? 'Il reçoit plus que l’air ne lui prend : il déborde.' : 'L’air lui prend autant que les rivières lui donnent : il ne déborde pas.'}` }, ...chaleur(u, l, u.altitude(l))] };
  }
  const crue = u.rivierePres(l)?.crue ?? 1;
  return {
    nom: 'Rivière',
    causes: [
      { loi: 'ecoulement', texte: `${maj(profond)}, ${fr(rond(r.debit))} m³/s : toute la pluie tombée en amont et que l’air n’a pas reprise.` },
      { loi: 'crues', texte: crue > 1.25 ? `En cette saison, elle porte ${fr(crue, 1)} fois son débit moyen.` : crue < 0.8 ? `En cette saison, elle est basse : ${fr(crue * 100)} % de son débit moyen.` : 'En cette saison, elle est à peu près à sa moyenne.' },
      ...pourquoiPleut(u, l, lireCarte(u.pluies!.annee, l.latitude, l.longitude)),
    ],
  };
}

/** Le chemin d'une goutte tombée ici. */
export interface Trajet {
  /** Un point tous les trois nombres : latitude, longitude, altitude de l'eau ou du sol (m). */
  points: Float64Array;
  /** Longueur (m), durée (s), et comment il finit. */
  long: number; duree: number; fin: 'mer' | 'lac' | 'seche' | 'creux';
}

/** De tout petits pas près du départ, de plus grands ensuite : on suit la pente jusqu'à une rivière, puis la rivière. */
export function trajet(u: Univers, l: Lieu): Trajet | null {
  const { eaux, flots } = u;
  if (!eaux || !flots) return null;
  // Là où l'été même gèle, la neige ne coule pas.
  if (u.pluies && lireCarte(u.pluies.ete, l.latitude, l.longitude) - (u.registre.valeur('gamma') * Math.max(0, u.altitude(l) - u.mer)) / 1000 < 272) return null;
  const pts: number[] = [];
  const t = { long: 0, duree: 0 };
  let ici = l;
  const aller = (q: Lieu, h: number, v: number) => {
    const d = pts.length ? Math.hypot(q.latitude - ici.latitude, tourLon(q.longitude - ici.longitude) * Math.cos(q.latitude)) * R0 : 0;
    t.long += d;
    t.duree += d / v;
    pts.push(q.latitude, q.longitude, h);
    ici = q;
  };
  const fini = (fin: Trajet['fin']): Trajet => ({ points: Float64Array.from(pts), ...t, fin });
  let h = u.altitude(l);
  aller(l, h, 1);
  // Dans un lac, elle attend de déborder ; s'il ne déborde pas, elle est arrivée.
  const k0 = eaux.lacA(l.latitude, l.longitude);
  const dans = k0 >= 0 && flots.lacs[k0] > h;
  if (dans && (eaux.lacs[k0].sortie < 0 || flots.lacs[k0] < eaux.lacs[k0].trop - 0.5)) return null;
  let n = dans ? eaux.lacs[k0].sortie : -1;
  if (!dans && h < u.mer && u.niveauEau(l) <= u.mer) return null;
  for (let k = 0; k < 260 && n < 0; k++) {
    if (h <= u.mer) return fini('mer');
    const rive = eaux.rive(direction(ici.latitude, ici.longitude), flots);
    const pas = Math.max(3, 0.07 * t.long);
    if (rive.dedans || rive.loin < Math.max(20, pas)) { n = maille(u, ici, flots); break; }
    let bas: Lieu | null = null;
    let hb = h - 0.02;
    // Un creux du terrain : l'eau le remplit et passe par le point le plus bas de son bord, un peu plus loin.
    for (let r = pas; !bas && r < 30000; r *= 1.8) for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const q = { latitude: ici.latitude + (Math.sin(a) * r) / R0, longitude: ici.longitude + (Math.cos(a) * r) / R0 / Math.max(0.05, Math.cos(ici.latitude)) };
      const x = u.altitude(q);
      if (x < hb) [bas, hb] = [q, x];
    }
    if (!bas) { n = maille(u, ici, flots); break; }
    // Sur un versant, l'eau va au pas ; elle court dans les ruisseaux.
    aller(bas, (h = hb), 0.2);
  }
  if (n < 0) n = maille(u, ici, flots);
  if (n < 0) return fini('creux');
  const q = [0, 0, 0];
  /** Le niveau du lac où finit cette rivière, ou celui de la mer : elle s'y perd. */
  const arrivee = (m: number): number => {
    while (eaux.aval[m] >= 0) m = eaux.aval[m];
    return eaux.fin[m] ? Math.max(-9e4, flots.lacs[eaux.fin[m] - 1]) : u.mer;
  };
  let niveau = arrivee(n);
  for (let garde = 0; garde < 60000; garde++) {
    // L'air et le sable l'ont bue avant la fin.
    if (flots.debit[n] < 0.05) return fini('seche');
    const v = eaux.aval[n];
    if (v < 0) {
      const k = eaux.fin[n] - 1;
      if (k < 0) return fini(presDeLaMer(u, ici) ? 'mer' : 'creux');
      const lac = eaux.lacs[k];
      if (lac.sortie < 0 || flots.lacs[k] < lac.trop - 0.5) return fini('lac');
      n = lac.sortie;
      niveau = arrivee(n);
      continue;
    }
    let bout = v;
    while (eaux.aval[bout] >= 0 && flots.surface[bout] < u.mer) bout = eaux.aval[bout];
    if (flots.surface[n] < u.mer && !eaux.fin[bout] && presDeLaMer(u, ici)) return fini('mer');
    for (let i = 1; i <= 8; i++) {
      eaux.point(n, i, q);
      const r = Math.hypot(q[0], q[1], q[2]);
      aller({ latitude: Math.asin(q[1] / r), longitude: Math.atan2(-q[2], q[0]) }, Math.max(niveau, flots.surface[n] + ((flots.surface[v] - flots.surface[n]) * i) / 8), vitesseCourant(flots.debit[n]));
    }
    n = v;
  }
  return fini('creux');
}
const tourLon = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

/** La maille de rivière où l'eau arrive : la plus proche qui ne soit pas plus haute. */
function maille(u: Univers, l: Lieu, flots: Flots): number {
  const e = u.eaux!;
  const h = u.altitude(l) + 30;
  const n = e.proche(l.latitude, l.longitude, 120000, (i) => flots.surface[i] <= h);
  // Aucune plus bas : ce creux-là se remplit, puis déborde vers la rivière la plus proche.
  return n >= 0 ? n : e.proche(l.latitude, l.longitude, 120000, () => true);
}
/** La mer est-elle à moins d'une quinzaine de kilomètres ? Les données s'arrêtent parfois juste avant. */
function presDeLaMer(u: Univers, l: Lieu): boolean {
  for (const r of [0, 4000, 9000, 15000]) for (let i = 0; i < (r ? 12 : 1); i++) {
    const a = (i * Math.PI) / 6;
    const q = { latitude: l.latitude + (Math.sin(a) * r) / R0, longitude: l.longitude + (Math.cos(a) * r) / R0 / Math.max(0.05, Math.cos(l.latitude)) };
    if (u.altitude(q) < u.mer && u.eaux!.lacA(q.latitude, q.longitude) < 0) return true;
  }
  return false;
}

export function direTrajet(t: Trajet | null): string {
  if (!t || t.long < 1) return '';
  const long = t.long < 1000 ? `${fr(rond(t.long))} m` : `${fr(rond(t.long / 1000))} km`;
  const j = t.duree / 86400;
  const temps = j < 1 ? 'en moins d’un jour' : `en ${fr(rond(j))} jour${j >= 1.5 ? 's' : ''} environ`;
  return `Une goutte tombée ici descend ${long}, ${temps}, ${{ mer: 'jusqu’à la mer', lac: 'jusqu’à un lac sans sortie', seche: 'puis l’air et le sol la reprennent', creux: 'jusqu’au fond d’un creux' }[t.fin]}.`;
}
