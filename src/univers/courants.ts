/**
 * Les courants marins (VISION.md §11, phase 2). Sans affichage. Aucun courant n'est dessiné : ils sortent de la chaîne
 *  vent → la mer est poussée ; rotation → elle tourne en grands anneaux, serrés contre les côtes ouest des océans
 *  (loi de Stommel) ; vent qui chasse l'eau de la côte ou de l'équateur → l'eau froide du fond remonte (loi d'Ekman).
 *  L'eau garde la chaleur du pays d'où elle vient, et l'air l'emporte vers les terres.
 * L'eau froide et salée, plus lourde, plonge et tire derrière elle l'eau chaude de la surface (la grande boucle).
 * Simplifié, et dit comme tel : une moyenne de l'année ; la quantité d'eau qui plonge est donnée, l'endroit est calculé ; cases de 185 km, donc des courants trop larges et trop lents près des côtes.
 */
export const LC = 216;
export const HC = 108;
const N = LC * HC;
const RHO = 1025;
const AIR = 1.22;
/** Réglages du modèle : frein de l'eau (1/s), couche qui bouge et couche brassée (m), temps que l'air met à effacer l'écart de la mer (s), brassage au large et par les marées (m²/s), eau du fond (K). */
export const MARINS = { frein: 3e-6, couche: 250, brassee: 70, oubli: 1.7e7, brasse: 3000, maree: 4e4, fond: 277, prof: 0.35, airMer: 1e5, airTerre: 3e6, airBrasse: 1e6, sel: 60 * 365.25 * 86400, selBrasse: 5000, tranche: 0.05, froide: 275, gelee: 261, fois: 4, precis: 1e-2 };
const X = MARINS;

export interface Vents { est: Float32Array[]; nord: Float32Array[]; /** Force des coups de vent, rangée par rangée (écart type, m/s) : la poussée croît comme V², ils comptent. */ agite: Float64Array }
/** Ce qu'il reste du vent près du sol : plus il est fort, plus la surface le retient (sa prise croît comme V²). */
export const freine = (e: number, n: number): [number, number] => {
  const k = 1 / (1 + Math.hypot(e, n) / 12);
  return [e * k, n * k];
};

/** Part du vent que la mer retient aujourd'hui, et eau qui plonge dans la grande boucle (m³/s). */
export const PRISE = 0.0013;
export const PLONGE = 20e6;

export interface Courants {
  /** Courant de surface, vers l'est et vers le nord (m/s) ; nul sur terre. */
  est: Float32Array; nord: Float32Array;
  /** Écart de la mer aux autres mers de sa latitude (K) ; 0 sur terre. Sa moyenne y est nulle : les courants déplacent la chaleur, ils n'en font pas. */
  eau: Float32Array;
  /** Écart de l'air, sur mer et sur terre (K). */
  air: Float32Array;
  /** L'eau qui plonge, case par case (m³/s). */
  plonge: Float32Array;
}
const latitude = (j: number) => Math.PI / 2 - ((j + 0.5) * Math.PI) / HC;

/**
 * `vents` : près du sol, saison par saison (m/s) ; `terre` : 1 sur la terre ; `T` : température ordinaire de chaque rangée (K) ;
 * `omega` : rotation (rad/s) ; `prise` : part du vent que l'eau retient ;
 * `evapore` : évaporation moins pluie (mm par an) ; `fond` : profondeur (m) ; `plonge` : eau de la grande boucle (m³/s).
 */
export function couler(vents: Vents, terre: Float32Array, T: Float64Array, omega: number, R: number, prise: number, evapore: Float32Array, fond: Float32Array, plonge = PLONGE): Courants {
  const r: Courants = { est: new Float32Array(N), nord: new Float32Array(N), eau: new Float32Array(N), air: new Float32Array(N), plonge: new Float32Array(N) };
  if (!(prise > 0)) return r;
  const S = vents.est.length;
  const dy = (Math.PI * R) / HC;
  const cos = Float64Array.from({ length: HC }, (_, j) => Math.max(0.03, Math.cos(latitude(j))));
  const bord = (i: number) => (i + LC) % LC;
  // La poussée du vent sur l'eau (m²/s²), moyenne de l'année.
  const [tx, ty] = [new Float64Array(N), new Float64Array(N)];
  for (let s = 0; s < S; s++) for (let k = 0; k < N; k++) {
    const [e, n] = [vents.est[s][k], vents.nord[s][k]];
    const c = (AIR * prise * Math.hypot(e, n, 1.4 * vents.agite[Math.floor(k / LC)])) / RHO / S;
    tx[k] += c * e;
    ty[k] += c * n;
  }
  // Un fil par anneau : ψ, l'eau qui passe entre ce point et la côte (m³/s). Le long d'une terre, ψ ne change pas : l'eau n'y entre pas.
  const pole = terresDuPole(terre);
  const tourne = new Float64Array(N);
  for (let j = 1; j < HC - 1; j++) for (let i = 0; i < LC; i++) {
    const k = j * LC + i;
    tourne[k] = (ty[j * LC + bord(i + 1)] - ty[j * LC + bord(i - 1)]) / (2 * dy * cos[j]) - (tx[k - LC] * cos[j - 1] - tx[k + LC] * cos[j + 1]) / (2 * dy * cos[j]);
  }
  const resoudre = (source: Float64Array | null, sud: number) => {
    const p = new Float64Array(N);
    if (sud) for (let k = 0; k < N; k++) if (pole[k]) p[k] = sud;
    for (let t = 0; t < 160; t++) for (let j = 1; j < HC - 1; j++) {
      const beta = (2 * omega * cos[j]) / R;
      const [dx, a] = [dy * cos[j], X.frein];
      const x2 = a / (dx * dx);
      const [h, b] = [(a * (cos[j] + cos[j - 1])) / (2 * cos[j] * dy * dy), (a * (cos[j] + cos[j + 1])) / (2 * cos[j] * dy * dy)];
      const vagues = beta / dx;
      const d = 2 * x2 + h + b + Math.abs(vagues);
      // D'est en ouest : c'est dans ce sens que la rotation fait voyager les anneaux.
      for (let i = LC - 1; i >= 0; i--) {
        const k = j * LC + i;
        if (terre[k]) continue;
        const e = p[i < LC - 1 ? k + 1 : j * LC];
        const o = p[i ? k - 1 : j * LC + LC - 1];
        p[k] += 1.25 * ((x2 * (e + o) + h * p[k - LC] + b * p[k + LC] + (vagues > 0 ? vagues * e : -vagues * o) - (source ? source[k] : 0)) / d - p[k]);
      }
    }
    return p;
  };
  const p = resoudre(tourne, 0);
  // Autour du pôle Sud, si aucune terre ne barre la route, l'eau fait le tour du monde : sa vitesse vient de la poussée du vent et du frein.
  const j0 = rangeeLibre(terre, tx, pole);
  if (j0 > 0) {
    const q = resoudre(null, 1);
    const tour = (f: Float64Array) => { let s = 0; for (let i = 0; i < LC; i++) s -= (f[(j0 - 1) * LC + i] - f[(j0 + 1) * LC + i]) / (2 * dy); return s; };
    let vent = 0;
    for (let i = 0; i < LC; i++) vent += tx[j0 * LC + i] / X.frein;
    const c = (vent - tour(p)) / (tour(q) || 1);
    for (let k = 0; k < N; k++) p[k] += c * q[k];
  }
  // Transport près de la surface (Ekman) : poussée par le vent, déviée par la rotation.
  const [ex, ey] = [new Float64Array(N), new Float64Array(N)];
  const FREIN = 1.2e-5;
  for (let j = 0; j < HC; j++) {
    const f = 2 * omega * Math.sin(latitude(j));
    const d = f * f + FREIN * FREIN;
    for (let k = j * LC; k < (j + 1) * LC; k++) if (!terre[k]) {
      ex[k] = (FREIN * tx[k] + f * ty[k]) / d;
      ey[k] = (FREIN * ty[k] - f * tx[k]) / d;
    }
  }
  const monte = new Float64Array(N);
  for (let j = 1; j < HC - 1; j++) for (let i = 0; i < LC; i++) {
    const k = j * LC + i;
    if (terre[k]) continue;
    const [e, o] = [j * LC + bord(i + 1), j * LC + bord(i - 1)];
    r.est[k] = -(p[k - LC] - p[k + LC]) / (2 * dy) / X.couche + ex[k] / X.brassee;
    r.nord[k] = (p[e] - p[o]) / (2 * dy * cos[j]) / X.couche + ey[k] / X.brassee;
    // Ce que le vent emporte et que rien ne remplace en surface remonte du fond ; contre une côte, rien ne passe.
    const cote = (a: number, f: Float64Array) => (terre[a] ? 0 : (f[a] + f[k]) / 2);
    monte[k] = (cote(e, ex) - cote(o, ex)) / (dy * cos[j]) + (cote(k - LC, ey) - cote(k + LC, ey)) / dy;
  }
  // Le vent la tient en marche : il brasse l'eau et la fait remonter ailleurs.
  const Q = plonge * Math.min(3, prise / PRISE);
  const b = Q > 0 ? boucler(r, terre, T, evapore, fond, cos, dy, Q, j0) : null;
  const [ce, cn] = [r.est.slice(), r.nord.slice()];
  if (b) for (let k = 0; k < N; k++) {
    // Toute la chaleur de la boucle finit par monter en surface ; son eau, elle, avance sur une grande épaisseur.
    ce[k] += b.est[k] / X.brassee;
    cn[k] += b.nord[k] / X.brassee;
    r.est[k] += b.est[k] / X.couche / 2;
    r.nord[k] += b.nord[k] / X.couche / 2;
  }
  if (b) r.plonge = b.plonge;
  // La chaleur que l'eau porte : elle avance avec le courant, se mêle, reçoit l'eau du fond, et l'air efface peu à peu l'écart.
  const eau = porter(ce, cn, dy, cos, terre, 1 / X.oubli, (k) => (fond[k] < 200 ? X.maree : X.brasse), 1, (j) => T[j], (k, j) => {
    const w = Math.max(0, monte[k]) / X.brassee;
    return [w, w * X.prof * Math.min(0, X.fond - T[j])];
  });
  // Le climat (climat.ts) compte déjà ce que la mer porte de l'équateur aux pôles, latitude par latitude : ici, seulement ce qui
  // distingue une mer de sa voisine. À chaque latitude, ce que l'une gagne, les autres le perdent.
  for (let j = 0; j < HC; j++) {
    let [m, n] = [0, 0];
    for (let k = j * LC; k < (j + 1) * LC; k++) if (!terre[k]) { m += eau[k]; n++; }
    for (let k = j * LC; k < (j + 1) * LC; k++) r.eau[k] = eau[k] = terre[k] ? 0 : eau[k] - m / n;
  }
  // L'air prend l'écart de la mer qu'il survole et l'emporte sur les terres, saison après saison.
  for (let s = 0; s < S; s++) {
    const a = porter(vents.est[s], vents.nord[s], dy, cos, null, 0, () => X.airBrasse, 1, null, (k) => (terre[k] ? [1 / X.airTerre, 0] : [1 / X.airMer, eau[k] / X.airMer]));
    for (let k = 0; k < N; k++) r.air[k] += a[k] / S;
  }
  return r;
}

/**
 * La grande boucle : l'eau froide et salée, plus lourde, plonge ; l'eau chaude de la surface vient la remplacer.
 * Le sel reste quand la mer s'évapore. Là où ça plonge, l'eau salée des tropiques arrive, et ça plonge davantage (Stommel, 1961) :
 * c'est cette boucle qui choisit son océan, pas nous.
 */
function boucler(c: Courants, terre: Float32Array, T: Float64Array, evapore: Float32Array, fond: Float32Array, cos: Float64Array, dy: number, Q: number, ceinture: number) {
  let [m, n] = [0, 0];
  for (let k = 0; k < N; k++) if (!terre[k]) { const w = cos[Math.floor(k / LC)]; m += evapore[k] * w; n += w; }
  m /= n || 1;
  const [est, nord, plonge, phi] = [new Float32Array(N), new Float32Array(N), new Float32Array(N), new Float64Array(N)];
  const [ue, un] = [new Float32Array(N), new Float32Array(N)];
  let sel: Float32Array | undefined;
  // La boucle passe sur mille mètres d'épaisseur : une mer peu profonde lui barre la route.
  const passe = Float32Array.from(fond, (h, k) => (terre[k] || k < LC || k >= N - LC || h < 150 ? 0 : Math.min(1, h / 1000)));
  const large = grandOcean(passe);
  let ocean = 0;
  for (let k = 0; k < N; k++) {
    if (!large[k]) passe[k] = 0;
    else ocean += cos[Math.floor(k / LC)];
  }
  const q = new Float64Array(N);
  const reseau = conduites(passe, cos);
  for (let t = 0; t < X.fois; t++) {
    for (let k = 0; k < N; k++) { ue[k] = c.est[k] + est[k] / X.couche; un[k] = c.nord[k] + nord[k] / X.couche; }
    sel = porter(ue, un, dy, cos, terre, 1 / X.sel, () => X.selBrasse, 1, null, (k) => [0, (35 * (evapore[k] - m)) / 1000 / 3.156e7 / 200], sel, t ? 60 : 200);
    // On juge une mer entière, pas une crique : le sel moyen sur un millier de kilomètres.
    let doux = sel;
    for (let n = 0; n < 12; n++) {
      const a = new Float32Array(N);
      for (let j = 1; j < HC - 1; j++) for (let i = 0; i < LC; i++) {
        const k = j * LC + i;
        if (terre[k]) continue;
        let [v, d] = [doux[k], 1];
        for (const z of [j * LC + ((i + 1) % LC), j * LC + ((i + LC - 1) % LC), k - LC, k + LC]) if (!terre[z]) { v += doux[z]; d++; }
        a[k] = v / d;
      }
      doux = a;
    }
    let [s, haut] = [0, -Infinity];
    // Trop chaude, l'eau flotte ; gelée, elle est à l'abri du froid sous sa glace.
    // Au-delà de la ceinture d'eau qui fait le tour du monde sans rencontrer de terre, l'eau chaude de la surface ne passe pas.
    const froid = (j: number) => (ceinture && j >= ceinture - 2 ? 0 : 1) * Math.min(1, Math.max(0, (X.froide - T[j]) / 4)) * Math.min(1, Math.max(0, (T[j] - X.gelee) / 3));
    for (let k = 0; k < N; k++) if (passe[k] >= 0.5 && froid(Math.floor(k / LC)) > 0) haut = Math.max(haut, doux[k]);
    for (let k = 0; k < N; k++) {
      const j = Math.floor(k / LC);
      plonge[k] = passe[k] < 0.5 ? 0 : froid(j) * Math.exp((doux[k] - haut) / X.tranche) * cos[j];
      s += plonge[k];
    }
    if (!(s > 0)) return null;
    for (let k = 0; k < N; k++) plonge[k] *= Q / s;
    // L'eau va vers là où ça plonge, et remonte lentement partout ailleurs.
    for (let k = 0; k < N; k++) q[k] = passe[k] ? plonge[k] - (Q * cos[Math.floor(k / LC)]) / ocean : 0;
    reseau(phi, q);
    for (let j = 1; j < HC - 1; j++) for (let i = 0; i < LC; i++) {
      const k = j * LC + i;
      if (terre[k]) continue;
      const g = (z: number) => (phi[z] - phi[k]) * Math.min(passe[z], passe[k]);
      est[k] = -(-g(j * LC + ((i + 1) % LC)) + g(j * LC + ((i + LC - 1) % LC))) / 2 / (dy * cos[j]);
      nord[k] = (g(k - LC) - g(k + LC)) / 2 / dy;
    }
  }
  return { est, nord, plonge };
}

/** L'eau qui file dans un réseau de passes plus ou moins larges, de là où elle entre à là où elle sort (gradient conjugué). */
function conduites(passe: Float32Array, cos: Float64Array): (phi: Float64Array, q: Float64Array) => void {
  const [est, sud, d] = [new Float64Array(N), new Float64Array(N), new Float64Array(N).fill(1e-9)];
  for (let j = 1; j < HC - 1; j++) for (let i = 0; i < LC; i++) {
    const [k, e] = [j * LC + i, j * LC + ((i + 1) % LC)];
    est[k] = Math.min(passe[k], passe[e]) / cos[j];
    if (j < HC - 2) sud[k] = (Math.min(passe[k], passe[k + LC]) * (cos[j] + cos[j + 1])) / 2;
    d[k] += est[k] + sud[k];
    d[e] += est[k];
    d[k + LC] += sud[k];
  }
  const fois = (x: Float64Array, y: Float64Array) => {
    for (let k = 0; k < N; k++) y[k] = d[k] * x[k];
    for (let j = 1; j < HC - 1; j++) {
      const a = j * LC;
      let avant = est[a + LC - 1] * x[a + LC - 1];
      for (let k = a; k < a + LC; k++) {
        const e = k < a + LC - 1 ? k + 1 : a;
        y[k] -= est[k] * x[e] + avant + sud[k] * x[k + LC] + sud[k - LC] * x[k - LC];
        avant = est[k] * x[k];
      }
    }
  };
  // Un réseau voisin, facile à résoudre, qui guide la recherche (factorisation incomplète) : dix fois moins de tours.
  const f = new Float64Array(N);
  for (let k = LC; k < N - LC; k++) {
    if (d[k] < 1e-6) continue;
    let v = d[k] * 1.0005;
    const o = k % LC && f[k - 1] ? k - 1 : -1;
    if (o >= 0) v -= (est[o] * (est[o] + 0.98 * sud[o])) * f[o];
    if (f[k - LC]) v -= (sud[k - LC] * (sud[k - LC] + 0.98 * ((k + 1) % LC ? est[k - LC] : 0))) * f[k - LC];
    f[k] = 1 / Math.max(v, 1e-3 * d[k]);
  }
  const guider = (r: Float64Array, z: Float64Array) => {
    for (let k = LC; k < N - LC; k++) if (f[k]) z[k] = f[k] * (r[k] + (k % LC ? est[k - 1] * z[k - 1] : 0) + sud[k - LC] * z[k - LC]);
    for (let k = N - LC - 1; k >= LC; k--) if (f[k]) z[k] += f[k] * (((k + 1) % LC ? est[k] * z[k + 1] : 0) + sud[k] * z[k + LC]);
  };
  const [r, p, y, z] = [new Float64Array(N), new Float64Array(N), new Float64Array(N), new Float64Array(N)];
  const produit = (a: Float64Array, b: Float64Array) => { let s = 0; for (let k = 0; k < N; k++) s += a[k] * b[k]; return s; };
  return (phi, q) => {
    guider(q, z);
    const but = produit(q, z) * X.precis ** 2;
    fois(phi, y);
    for (let k = 0; k < N; k++) r[k] = f[k] ? q[k] - y[k] : 0;
    guider(r, z);
    p.set(z);
    let e = produit(r, z);
    for (let t = 0; t < 400 && e > but; t++) {
      fois(p, y);
      const a = e / produit(p, y);
      for (let k = 0; k < N; k++) { phi[k] += a * p[k]; r[k] -= a * y[k]; }
      guider(r, z);
      const e0 = e;
      e = produit(r, z);
      for (let k = 0; k < N; k++) p[k] = z[k] + (e / e0) * p[k];
    }
  };
}

/** Le plus grand océan d'un seul tenant : une mer fermée ne prend pas part à la boucle. */
function grandOcean(passe: Float32Array): Uint8Array {
  const no = new Uint16Array(N);
  let [mieux, plus, n] = [0, 0, 0];
  for (let k0 = 0; k0 < N; k0++) {
    if (!passe[k0] || no[k0]) continue;
    const pile = [k0];
    no[k0] = ++n;
    let t = 0;
    while (pile.length) {
      const k = pile.pop()!;
      t++;
      const i = k % LC;
      for (const z of [i ? k - 1 : k + LC - 1, i < LC - 1 ? k + 1 : k - LC + 1, k - LC, k + LC]) if (passe[z] && !no[z]) { no[z] = n; pile.push(z); }
    }
    if (t > plus) [mieux, plus] = [n, t];
  }
  return Uint8Array.from(no, (x) => (x && x === mieux ? 1 : 0));
}

/** Un écart de chaleur porté par un flot, à l'équilibre. `propre` rend, pour une case : ce qui l'efface (1/s), ce qui l'ajoute (K/s). */
export function porter(u: ArrayLike<number>, v: ArrayLike<number>, dy: number, cos: Float64Array, mur: Float32Array | null, oubli: number, brasse: (k: number) => number, sur: number, fond: ((j: number) => number) | null, propre: (k: number, j: number) => [number, number], a: Float32Array = new Float32Array(N), tours = 60): Float32Array {
  const c = new Float32Array(5 * N);
  const q = new Float32Array(N);
  for (let j = 0; j < HC; j++) for (let i = 0; i < LC; i++) {
    const k = j * LC + i;
    if (mur?.[k]) continue;
    const dx = dy * Math.max(0.12, cos[j]);
    const voisins = [j * LC + ((i + 1) % LC), j * LC + ((i + LC - 1) % LC), j ? k - LC : -1, j < HC - 1 ? k + LC : -1];
    const vient = [Math.max(0, -u[k]) / dx, Math.max(0, u[k]) / dx, Math.max(0, -v[k]) / dy, Math.max(0, v[k]) / dy];
    const [perd, gagne] = propre(k, j);
    let d = oubli + perd;
    const melange = brasse(k);
    q[k] = gagne;
    for (let n = 0; n < 4; n++) {
      const b = voisins[n];
      if (b < 0 || mur?.[b]) continue;
      const x = vient[n] + melange / (n < 2 ? dx * dx : dy * dy);
      c[5 * k + n] = x;
      d += x;
      // L'eau qui arrive d'une latitude plus chaude apporte sa chaleur.
      if (fond && n > 1) q[k] += vient[n] * (fond(j + (n === 2 ? -1 : 1)) - fond(j));
    }
    c[5 * k + 4] = sur / d;
  }
  for (let t = 0; t < tours; t++) for (let m = 0; m < HC; m++) {
    // Un tour dans un sens, un tour dans l'autre : la chaleur suit le flot où qu'il aille.
    const arriere = t % 2 === 1;
    const j = arriere ? HC - 1 - m : m;
    const debut = j * LC;
    for (let n = 0; n < LC; n++) {
      const i = arriere ? LC - 1 - n : n;
      const k = debut + i;
      const o = 5 * k;
      if (!c[o + 4]) continue;
      let v = q[k] + c[o] * a[i < LC - 1 ? k + 1 : debut] + c[o + 1] * a[i ? k - 1 : debut + LC - 1];
      if (j) v += c[o + 2] * a[k - LC];
      if (j < HC - 1) v += c[o + 3] * a[k + LC];
      a[k] = c[o + 4] * v;
    }
  }
  return a;
}

/** Les terres qui touchent le pôle Sud. */
function terresDuPole(terre: Float32Array): Uint8Array {
  const vu = new Uint8Array(N);
  const pile: number[] = [];
  const voir = (k: number) => { if (terre[k] && !vu[k]) { vu[k] = 1; pile.push(k); } };
  for (let i = 0; i < LC; i++) voir((HC - 1) * LC + i);
  while (pile.length) {
    const k = pile.pop()!;
    const [j, i] = [Math.floor(k / LC), k % LC];
    voir(j * LC + ((i + 1) % LC));
    voir(j * LC + ((i + LC - 1) % LC));
    if (j) voir(k - LC);
    if (j < HC - 1) voir(k + LC);
  }
  return vu;
}
/** La rangée du Sud où l'eau peut faire le tour du monde et où le vent pousse le plus ; 0 s'il n'y en a pas. */
function rangeeLibre(terre: Float32Array, tx: Float64Array, pole: Uint8Array): number {
  if (!pole.some((x) => x)) return 0;
  let [ou, fort] = [0, 0];
  for (let j = Math.floor(HC / 2); j < HC - 1; j++) {
    let [s, libre] = [0, true];
    for (let i = 0; i < LC; i++) { s += Math.abs(tx[j * LC + i]); if (terre[j * LC + i]) libre = false; }
    if (libre && s > fort) [ou, fort] = [j, s];
  }
  return ou;
}
