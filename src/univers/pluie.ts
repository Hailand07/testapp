import { DEG, JOUR } from './astres';
import { BANDES, Climat, lumiereDuJour, type Reglages } from './climat';
import { couler, freine, type Courants } from './courants';

/**
 * D'où vient la pluie (VISION.md §11, phase 2). Sans affichage. Aucun désert n'est dessiné : ils sortent de la chaîne
 *  Soleil → chaleur → air qui monte ou descend → vents tournés par la rotation → vapeur prise à la mer → pluie.
 *  - l'air chaud monte où le Soleil chauffe le plus, retombe plus loin, sec : d'autant plus près que la Terre tourne vite ;
 *  - en été la terre chauffe plus que la mer : elle attire l'air marin (mousson) ;
 *  - l'air porte d'autant plus de vapeur qu'il est chaud ; refroidi par une montagne, il lâche le reste : pluie devant, sec derrière ;
 *  - l'eau tombée repart en vapeur ou ruisselle : ce qui ruisselle fait les rivières.
 * Modèle simplifié, réglé sur la pluie moyenne du globe et de la vapeur d'aujourd'hui. La mer (courants.ts) lui rend sa chaleur ailleurs qu'où elle l'a prise.
 */
export const LP = 216;
export const HP = 108;
export const SAISONS = 4;
const NP = LP * HP;
const PAS = JOUR / 2;
const FU = 2.5;
/** Les réglages du modèle. Trouvés en comparant la pluie calculée à celle mesurée dans 73 lieux et au débit de six fleuves. */
export const REGLAGES = {
  sommet: 23100, desseche: 0.257, polaire: 0.693, tournoie: 0.806, epais: 2620, suit: 0.886, nord0: 15.2, bute: 0.22, alize: 8.33, ouest: 2.22, tourne: 3.78, tourneLoin: 0.674, appel: 0.796, monteTerre: 0.471, seche: 0.0595, chute: 0.403, monte: 0.221, relief: 0.0537, ombre: 0.316, rend: 0.674, prend: 0.0906, brasse: 0.0283, brasseLoin: 0.0767, plein: 23.7, chaleurTerre: 0.063,
};
const X = REGLAGES;

export interface Entree extends Omit<Reglages, 'declinaison'> {
  /** Températures de départ des bandes (K). */
  T: Float64Array;
  /** Inclinaison (rad), refroidissement (°C/km), niveau de la mer (m), tour (h), rayon (m), pesanteur, vapeur en plus par degré (%). */
  eps: number; gamma: number; mer: number; jour: number; R: number; g: number; vapeur: number;
  /** Part du vent que la mer retient, et eau qui plonge dans la grande boucle (m³/s). */
  prise: number; plonge: number;
  /** Altitudes moyennes des cases, depuis le pôle Nord et 180° ouest. */
  alt: Float32Array;
}
export interface Pluies {
  /** Pluie de chaque saison, puis ruissellement de l'année (mm par an). */
  saisons: Float32Array[];
  annee: Float32Array;
  ruisselle: Float32Array;
  /** Ce que l'air pourrait évaporer (mm par an). */
  soif: Float32Array;
  /** Vents près du sol, vers l'est et vers le nord (m/s). */
  est: Float32Array[]; nord: Float32Array[];
  /** De 0 (large) à 1 (cœur d'un continent). */
  terre: Float32Array;
  /** 1 : terre ferme. */
  sol: Float32Array;
  /** Part du ciel couverte de nuages, saison par saison (0 à 1), et sur toute la Terre. */
  nuages: Float32Array[]; couvert: number;
  /** Ce que chaque saison verse aux rivières, rapporté à la moyenne de l'année : la neige garde l'eau, le dégel la rend. */
  verse: Float32Array[];
  /** Pour les plantes (plantes.ts) : température de la plus belle saison au niveau de la mer (K), part de la soif de l'air que l'eau du sol peut étancher, lumière moyenne de l'année (W/m²), hauteur moyenne au-dessus de la mer (m). */
  ete: Float32Array; boit: Float32Array; soleil: Float32Array; sommets: Float32Array;
  /** Température moyenne de l'année, bande par bande (K). */
  moyennes: Float64Array;
  /** Les courants marins, et l'écart de chaleur qu'ils font. */
  marins: Courants;
  /** Pourquoi il pleut ainsi, en moyenne de l'année : l'air monte (+) ou retombe (−), de combien le vent grimpe (m), part de vapeur qu'il apporte, vapeur qu'il pourrait porter (mm). */
  raisons: Raisons;
}

export interface Raisons { monte: Float32Array; grimpe: Float32Array; humide: Float32Array; plein: Float32Array }

/** Part du ciel couverte sur la vraie Terre, telle que ce modèle la trouve (on mesure 0,6 à 0,67 selon ce qu’on appelle nuage). */
export const COUVERT = 0.58;
/** Le ciel se couvre là où l'air se vide souvent de son eau : `fois`, combien de fois par an il laisse tomber tout ce qu'il peut porter. */
export const couverture = (fois: number): number => fois / (fois + 18);

export const latitudeDe = (j: number): number => (90 - ((j + 0.5) * 180) / HP) * DEG;
/** La mer amortit les saisons, la terre les accentue. */
export const ecartSaison = (terre: number): number => 0.6 + 1.7 * terre;

/** Lit une carte entre ses cases. */
export function lireCarte(c: ArrayLike<number>, latitude: number, longitude: number): number {
  return lire(c, ((longitude / DEG + 180) / 360) * LP - 0.5, ((90 - latitude / DEG) / 180) * HP - 0.5);
}
function lire(c: ArrayLike<number>, x: number, y: number): number {
  y = Math.min(HP - 1, Math.max(0, y));
  const j = Math.min(HP - 2, Math.floor(y));
  const i = Math.floor(x);
  const [u, v] = [x - i, y - j];
  const [a, b] = [((i % LP) + LP) % LP, (((i + 1) % LP) + LP) % LP];
  return (c[j * LP + a] * (1 - u) + c[j * LP + b] * u) * (1 - v) + (c[(j + 1) * LP + a] * (1 - u) + c[(j + 1) * LP + b] * u) * v;
}

/** Étale une carte sur environ `r` cases, sans oublier que les méridiens se resserrent. */
function etaler(c: Float32Array, r: number, tours = 2): Float32Array {
  let a = Float32Array.from(c);
  const b = new Float32Array(NP);
  for (let t = 0; t < tours; t++) {
    for (let j = 0; j < HP; j++) {
      const n = Math.min(LP / 2 - 1, Math.round(r / Math.max(0.05, Math.cos(latitudeDe(j)))));
      let s = 0;
      for (let i = -n; i <= n; i++) s += a[j * LP + ((i + LP) % LP)];
      for (let i = 0; i < LP; i++) {
        b[j * LP + i] = s / (2 * n + 1);
        s += a[j * LP + ((i + n + 1) % LP)] - a[j * LP + ((i - n + LP) % LP)];
      }
    }
    const d = new Float32Array(NP);
    for (let j = 0; j < HP; j++) for (let k = Math.max(0, j - r), m = Math.min(HP - 1, j + r), n = m - k + 1; k <= m; k++) for (let i = 0; i < LP; i++) d[j * LP + i] += b[k * LP + i] / n;
    a = d;
  }
  return a;
}

/** Latitude où l'air monté à l'équateur retombe (rad) : loi de Held et Hou, calée sur 30° aujourd'hui. */
export function largeurCellule(jour: number, R: number, g: number): number {
  const omega = 23.93447 / jour;
  return Math.min(90, Math.max(6, 30 * Math.sqrt(g / 9.82) / (omega * (R / 6.371e6)))) * DEG;
}

/** Les températures au fil de l'année, une fois le climat posé : [saison][bande]. */
export function saisonsDe(e: Entree): { T: Float64Array[]; moyennes: Float64Array } {
  const c = new Climat(e.T);
  const T = Array.from({ length: SAISONS }, () => new Float64Array(BANDES));
  const moyennes = new Float64Array(BANDES);
  // Un nombre de pas divisible par quatre : sinon une saison en compte un de plus et paraît bien plus chaude.
  const AN = 72;
  for (let a = 0; a < 8; a++) for (let j = 0; j < AN; j++) {
    c.avancer((365.25 / AN) * JOUR, { ...e, declinaison: Math.asin(Math.sin(e.eps) * Math.sin((2 * Math.PI * (j - 16)) / AN)) });
    if (a < 7) continue;
    for (let b = 0; b < BANDES; b++) {
      T[Math.min(SAISONS - 1, Math.floor((j / AN) * SAISONS))][b] += (c.T[b] * SAISONS) / AN;
      moyennes[b] += c.T[b] / AN;
    }
  }
  return { T, moyennes };
}

export function pleuvoir(e: Entree, connues = saisonsDe(e)): Pluies {
  const { T: Ts, moyennes } = connues;
  const masque = new Float32Array(NP);
  for (let k = 0; k < NP; k++) masque[k] = e.alt[k] > e.mer ? 1 : 0;
  const terre = etaler(masque, 3);
  const bande = (T: ArrayLike<number>, j: number) => {
    const u = Math.min(BANDES - 1.001, Math.max(0, ((Math.sin(latitudeDe(j)) + 1) * BANDES) / 2 - 0.5));
    const i = Math.floor(u);
    return T[i] + (T[i + 1] - T[i]) * (u - i);
  };
  const r: Pluies = { saisons: [], annee: new Float32Array(NP), ruisselle: new Float32Array(NP), soif: new Float32Array(NP), est: [], nord: [], terre, sol: masque, moyennes, nuages: [], couvert: 0, verse: [], marins: null!, raisons: { monte: new Float32Array(NP), grimpe: new Float32Array(NP), humide: new Float32Array(NP), plein: new Float32Array(NP) }, ete: new Float32Array(NP), boit: new Float32Array(NP), soleil: new Float32Array(NP), sommets: Float32Array.from(e.alt, (h) => Math.max(0, h - e.mer)) };
  const cellule = largeurCellule(e.jour, e.R, e.g);
  // La chaleur au niveau de la mer, et celle de l'air en route : il garde en partie la température de la mer d'où il vient.
  const chaleurs = (s: number, marin: Float32Array | null) => {
    const [Tmer, Tair] = [new Float32Array(NP), new Float32Array(NP)];
    for (let j = 0; j < HP; j++) {
      const [m, t] = [bande(moyennes, j), bande(Ts[s], j)];
      for (let k = j * LP; k < (j + 1) * LP; k++) {
        const x = m + (marin?.[k] ?? 0);
        Tmer[k] = x + (t - m) * ecartSaison(terre[k]);
        Tair[k] = x + (t - m) * ecartSaison(terre[k] * X.chaleurTerre);
      }
    }
    return { Tmer, Tair };
  };
  // D'abord un monde sans courants : son vent pousse la mer, sa pluie et son soleil font le sel. Puis le vrai, avec la chaleur que la mer déplace.
  const marins = r.marins = courantsDe(e, masque, Float64Array.from({ length: HP }, (_, j) => bande(moyennes, j)), (s) => {
    const { Tmer, Tair } = chaleurs(s, null);
    const w = vents(Tmer, cellule, e.R);
    return { ...w, ...vapeur(e, Tair, masque, w.est, w.nord, w.monte, 40) };
  });
  const Tm = new Float32Array(NP);
  const TS: Float32Array[] = [];
  for (let s = 0; s < SAISONS; s++) {
    const { Tmer, Tair } = chaleurs(s, marins.air);
    const T = new Float32Array(NP);
    for (let k = 0; k < NP; k++) {
      T[k] = Tmer[k] - (e.gamma * Math.max(0, e.alt[k] - e.mer)) / 1000;
      Tm[k] += T[k] / SAISONS;
      r.ete[k] = Math.max(r.ete[k], Tmer[k]);
    }
    const { est, nord, monte } = vents(Tmer, cellule, e.R);
    const { P, plein, grimpe, humide } = vapeur(e, Tair, masque, est, nord, monte);
    const q = r.raisons;
    for (let k = 0; k < NP; k++) {
      q.monte[k] += monte[k] / SAISONS;
      q.grimpe[k] += grimpe[k] / SAISONS;
      q.humide[k] += humide[k] / SAISONS;
      q.plein[k] += plein[k] / SAISONS;
    }
    r.saisons.push(P);
    TS.push(T);
    r.nuages.push(etaler(P.map((x, k) => couverture(x / plein[k])), 1, 1));
    r.est.push(est);
    r.nord.push(nord);
    for (let k = 0; k < NP; k++) {
      r.annee[k] += P[k] / SAISONS;
      // La soif de l'air suit sa chaleur ; en altitude il fait froid, mais le soleil y tape aussi fort : elle baisse trois fois moins vite.
      const chaleur = T[k] + (0.65 * e.gamma * Math.max(0, e.alt[k] - e.mer)) / 1000;
      r.soif[k] += (50 * Math.max(0, chaleur - 263)) / SAISONS;
    }
  }
  for (let k = 0; k < NP; k++) {
    // Loi de Budyko (forme de Fu) : une terre assoiffée rend presque tout à l'air ; une terre fraîche ou noyée laisse couler le reste.
    const [p, x] = [r.annee[k], r.soif[k] / Math.max(1, r.annee[k])];
    const rendue = p * (1 + x - (1 + x ** FU) ** (1 / FU));
    r.boit[k] = r.soif[k] > 1 ? Math.min(1, rendue / r.soif[k]) : 0;
    // Trop froid toute l'année : l'eau reste en glace.
    r.ruisselle[k] = Math.max(0, p - rendue) * Math.min(1, Math.max(0, (Tm[k] - 255) / 8));
  }
  saisonner(r, TS);
  let n = 0;
  for (let j = 0; j < HP; j++) for (let k = j * LP; k < (j + 1) * LP; k++) for (const c of r.nuages) {
    r.couvert += c[k] * Math.cos(latitudeDe(j));
    n += Math.cos(latitudeDe(j));
  }
  r.couvert /= n;
  for (let j = 0; j < HP; j++) {
    let S = 0;
    for (let n = 0; n < 24; n++) S += lumiereDuJour(e.S, latitudeDe(j), Math.asin(Math.sin(e.eps) * Math.sin((n / 12) * Math.PI))) / 24;
    r.soleil.fill(S, j * LP, (j + 1) * LP);
  }
  return r;
}

/** Les courants que font ce vent et cette pluie. */
function courantsDe(e: Entree, masque: Float32Array, T: Float64Array, saison: (s: number) => { est: Float32Array; nord: Float32Array; P: Float32Array; pris: Float32Array }): Courants {
  const [est, nord, net] = [[] as Float32Array[], [] as Float32Array[], new Float32Array(NP)];
  for (let s = 0; e.prise > 0 && s < SAISONS; s++) {
    const x = saison(s);
    for (let k = 0; k < NP; k++) {
      [x.est[k], x.nord[k]] = freine(x.est[k], x.nord[k]);
      net[k] += (x.pris[k] - x.P[k]) / SAISONS;
    }
    est.push(x.est);
    nord.push(x.nord);
  }
  // Les coups de vent sont plus forts là où la chaleur change vite d'une latitude à l'autre (souffles.ts).
  const agite = Float64Array.from(T, (_, j) => {
    const [a, b] = [Math.max(0, j - 3), Math.min(HP - 1, j + 3)];
    return 1.7 + (0.8 * Math.abs(T[a] - T[b])) / (((b - a) * Math.PI * 6.371) / HP);
  });
  return couler({ est, nord, agite }, masque, T, (2 * Math.PI) / (e.jour * 3600), e.R, e.prise, net, e.alt.map((h) => e.mer - h), e.plonge);
}

/** Quand l'eau arrive aux rivières : la pluie tout de suite, la neige au dégel, moins ce que la saison réclame ; une part passe par le sol et coule toute l'année. */
function saisonner(r: Pluies, T: Float32Array[]): void {
  r.verse = T.map(() => new Float32Array(NP));
  const x = new Float32Array(SAISONS);
  for (let k = 0; k < NP; k++) {
    let [neige, s] = [0, 0];
    // Deux années de suite : la neige de l'automne attend le printemps d'après.
    for (let n = 0; n < 2 * SAISONS; n++) {
      const i = n % SAISONS;
      const gel = Math.min(1, Math.max(0, (275 - T[i][k]) / 5));
      const fond = neige * (1 - gel);
      neige += r.saisons[i][k] * gel - fond;
      x[i] = Math.max(0, r.saisons[i][k] * (1 - gel) + fond - r.boit[k] * 50 * Math.max(0, T[i][k] - 263));
    }
    for (const v of x) s += v / SAISONS;
    for (let i = 0; i < SAISONS; i++) r.verse[i][k] = s > 1 ? 0.45 + (0.55 * x[i]) / s : 1;
  }
}

/** Les vents près du sol : anneaux qui montent et descendent, tournés par la rotation, plus l'appel des terres chaudes. */
function vents(T: Float32Array, cellule: number, R: number): { est: Float32Array; nord: Float32Array; monte: Float32Array } {
  const [est, nord, monte] = [new Float32Array(NP), new Float32Array(NP), new Float32Array(NP)];
  const lisse = etaler(T, 4);
  // L'air monte où il fait le plus chaud, longitude par longitude ; la terre le tire plus loin que la mer.
  const chaud = new Float32Array(LP);
  for (let i = 0; i < LP; i++) {
    let [s, n] = [0, 0];
    let max = -Infinity;
    for (let j = 0; j < HP; j++) max = Math.max(max, lisse[j * LP + i]);
    for (let j = 0; j < HP; j++) {
      const w = Math.exp((lisse[j * LP + i] - max) / 1.2) * Math.cos(latitudeDe(j));
      s += w * latitudeDe(j);
      n += w;
    }
    chaud[i] = s / n;
  }
  for (let i = 0; i < LP; i++) {
    let c = 0;
    for (let k = -14; k <= 14; k++) c += chaud[(i + k + LP) % LP] / 29;
    c = Math.max(-X.bute * cellule, Math.min(X.bute * cellule, c * X.suit + X.nord0 * DEG));
    for (let j = 0; j < HP; j++) {
      const la = latitudeDe(j);
      const k = j * LP + i;
      // Rang dans les anneaux : 0 où l'air monte, 1 où il retombe, 2 où il remonte…
      const x = Math.abs(la - c * Math.exp(-((la / cellule) ** 2) * 0.4)) / cellule;
      const cote = la > c ? 1 : -1;
      // Au-delà du deuxième anneau, l'air est froid et l'anneau faible.
      const faible = x > 2 ? X.polaire : 1;
      // Près des pôles, plus de place pour souffler.
      const fort = Math.sin(Math.PI * x) * faible * Math.min(1, Math.cos(la) * 3);
      const tourne = Math.min(1, Math.abs(la) / (8 * DEG)) * Math.sign(la);
      monte[k] = x > 2 ? 1 - (1 - Math.cos(Math.PI * x)) * faible : Math.cos(Math.PI * x);
      nord[k] = -cote * fort * (x < 1 ? X.alize : X.ouest);
      // Dévié vers la droite au nord de l'équateur, vers la gauche au sud.
      est[k] = nord[k] * tourne * (x < 1 ? X.tourne : X.tourneLoin) - (x < 1 ? 1 : 0);
    }
  }
  const zonal = new Float32Array(HP);
  for (let j = 0; j < HP; j++) for (let i = 0; i < LP; i++) zonal[j] += lisse[j * LP + i] / LP;
  const pas = ((Math.PI * R) / HP) / 1e6;
  for (let j = 1; j < HP - 1; j++) for (let i = 0; i < LP; i++) {
    const k = j * LP + i;
    const a = (jj: number, ii: number) => lisse[jj * LP + ((ii + LP) % LP)] - zonal[jj];
    const ex = (a(j, i + 2) - a(j, i - 2)) / (4 * pas * Math.max(0.2, Math.cos(latitudeDe(j))));
    const ny = (a(j - 1, i) - a(j + 1, i)) / (2 * pas);
    const f = X.appel;
    // Vers la terre chaude, et en tournant autour d'elle : air marin sur sa côte est, air sec sur sa côte ouest.
    const w = X.tournoie * Math.sign(latitudeDe(j)) * Math.min(1, Math.abs(latitudeDe(j)) / (15 * DEG));
    est[k] += Math.max(-7, Math.min(7, ex * f + ny * w));
    nord[k] += Math.max(-7, Math.min(7, ny * f - ex * w));
    monte[k] = Math.max(-1.2, Math.min(1.2, monte[k] + Math.max(-0.6, Math.min(0.9, a(j, i) * X.monteTerre))));
  }
  return { est, nord, monte };
}

/** La vapeur prise à la mer, portée par le vent, et la pluie qu'elle laisse (mm par an), une fois l'équilibre atteint. */
function vapeur(e: Entree, T: Float32Array, ferme: Float32Array, est: Float32Array, nord: Float32Array, monte: Float32Array, TOURS = 64): { P: Float32Array; plein: Float32Array; pris: Float32Array; grimpe: Float32Array; humide: Float32Array } {
  const [plein, dx, dy, grimpe] = [new Float32Array(NP), new Float32Array(NP), new Float32Array(NP), new Float32Array(NP)];
  const sol = e.alt.map((h) => Math.max(0, h - e.mer));
  const m = (Math.PI * e.R) / HP;
  for (let j = 0; j < HP; j++) for (let i = 0; i < LP; i++) {
    const k = j * LP + i;
    // Ce que l'air peut porter (mm d'eau) : 7 % de plus par degré, aujourd'hui.
    plein[k] = Math.min(4000, X.plein * (1 + e.vapeur / 100) ** (Math.min(420, T[k]) - 288));
    dx[k] = (est[k] * PAS) / (m * Math.max(0.12, Math.cos(latitudeDe(j))));
    dy[k] = (-nord[k] * PAS) / m;
  }
  // De combien de mètres le vent doit monter ici (ou descendre).
  for (let j = 0; j < HP; j++) for (let i = 0; i < LP; i++) {
    const k = j * LP + i;
    const l = 1.2 / Math.max(0.6, Math.hypot(dx[k], dy[k]));
    grimpe[k] = sol[k] - lire(sol, i - dx[k] * l, j - dy[k] * l);
  }
  let q = plein.map((x) => x * 0.6);
  let q2 = new Float32Array(NP);
  const P = new Float32Array(NP);
  /** Ce que la mer donne à l'air (mm par an) : le sel, lui, reste. */
  const pris = new Float32Array(NP);
  const humide = new Float32Array(NP);
  const FIN = 14;
  for (let t = 0; t < TOURS; t++) {
    for (let j = 0; j < HP; j++) {
      const [hautJ, basJ] = [Math.max(0, j - 1) * LP, Math.min(HP - 1, j + 1) * LP];
      const brasse = X.brasse + X.brasseLoin * Math.min(1, Math.abs(latitudeDe(j)) / (45 * DEG));
      for (let i = 0; i < LP; i++) {
        const k = j * LP + i;
        let v = lire(q, i - dx[k], j - dy[k]);
        // Les tempêtes brassent l'air, surtout loin de l'équateur.
        v += brasse * ((q[hautJ + i] + q[basJ + i] + q[j * LP + ((i + 1) % LP)] + q[j * LP + ((i + LP - 1) % LP)]) / 4 - q[k]);
        const c = plein[k];
        const trop = Math.max(0, v - 0.92 * c);
        const h = Math.min(1, v / c);
        // L'air qui grimpe se refroidit et lâche son eau ; celui qui redescend se réchauffe et la garde.
        const chute = v * lacher(h, monte[k], grimpe[k], sol[k]);
        const p = Math.min(v, trop + chute);
        v -= p;
        const monteAir = ferme[k] ? X.rend * p : Math.max(0, 0.86 * c - v) * X.prend;
        v += monteAir;
        q2[k] = Math.max(0, v);
        if (t >= TOURS - FIN) {
          humide[k] += h / FIN;
          P[k] += (p / FIN) * 2 * 365.25;
          pris[k] += (monteAir / FIN) * 2 * 365.25;
        }
      }
    }
    [q, q2] = [q2, q];
  }
  return { P, plein, pris, grimpe, humide };
}

/** Part de sa vapeur que l'air laisse tomber, selon ce qu'il en a, s'il monte ou retombe, de combien il grimpe, et la hauteur du sol. */
function lacher(h: number, monte: number, grimpe: number, sol: number): number {
  const pente = grimpe > 0 ? X.relief * (1 - Math.exp(-grimpe / X.epais)) * h : 0;
  return pente + X.chute * Math.max(0, h - X.seche - X.desseche * Math.max(0, -monte)) * Math.exp(X.monte * monte - sol / X.sommet + (X.ombre * Math.min(0, grimpe)) / 500);
}

/**
 * Ce qui fait la pluie d'un lieu : on part d'une terre moyenne et on lui donne, une à une, les raisons d'ici, dans la même formule.
 * Rend le logarithme du changement de pluie dû à chacune : négatif, elle assèche ; positif, elle mouille.
 */
export function pesees(p: Pluies, latitude: number, longitude: number): Record<keyof Raisons, number> {
  const m = moyenneTerres(p);
  const ici = { monte: 0, grimpe: 0, humide: 0, plein: 0 };
  for (const c of RAISONS) ici[c] = lireCarte(p.raisons[c], latitude, longitude);
  const pluie = (r: typeof ici) => r.humide * r.plein * lacher(r.humide, r.monte, r.grimpe, 0) + 0.02;
  const base = Math.log(pluie(m));
  const x = { ...ici };
  for (const c of RAISONS) x[c] = Math.log(pluie({ ...m, [c]: ici[c] })) - base;
  return x;
}
const RAISONS = ['monte', 'grimpe', 'humide', 'plein'] as const;
const connues = new WeakMap<Pluies, Record<keyof Raisons, number>>();
function moyenneTerres(p: Pluies): Record<keyof Raisons, number> {
  let m = connues.get(p);
  if (m) return m;
  m = { monte: 0, grimpe: 0, humide: 0, plein: 0 };
  let n = 0;
  for (let k = 0; k < NP; k++) if (p.sol[k]) {
    const c = Math.cos(latitudeDe(Math.floor(k / LP)));
    n += c;
    for (const x of RAISONS) m[x] += c * p.raisons[x][k];
  }
  for (const x of RAISONS) m[x] /= n || 1;
  connues.set(p, m);
  return m;
}
