import type { Registre } from '../noyau/registre';
import { ASTRES, DEG, JOUR, M_SOLEIL, UA, type V3 } from './astres';
import { Climat, demiJour, equilibre } from './climat';
import { moins, norme, scal, Systeme } from './gravitation';
import { creerRegistre, L_SOLEIL } from './lois';
import type { Eaux, Flots } from './eaux';
import { lireCarte, latitudeDe, LP, HP, SAISONS, type Entree, type Pluies } from './pluie';
import { boisees, nommer, vertA, type Reglage, type Vert } from './plantes';
import { direction, type Relief } from './relief';

/** Un point de la Terre (radians). */
export interface Lieu {
  latitude: number;
  longitude: number;
}

/** Angle de la Terre au départ : temps sidéral de Greenwich, 1er janvier 2000 à 12 h (°). */
const ANGLE_DEPART = 280.4606;

export interface Valeur {
  id: string;
  nom: string;
  texte: string;
  /** La même chose dans le monde réel, si elle est différente. */
  reel: string | null;
}

const fr = (x: number, d = 0) => (Number.isFinite(x) ? x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '∞');
const celsius = (k: number) => `${fr(k - 273.15).replace('-', '−')}\u00a0°C`;

/** Un monde complet : ses astres, la Terre qui tourne, son climat, tirés d'un registre de lois. */
export class Univers {
  readonly systeme = new Systeme();
  readonly climat = new Climat();
  /** Le relief de la Terre, le même pour tous les mondes ; absent, elle est lisse. */
  relief: Pick<Relief, 'a' | 'emergee' | 'version'> | null = null;
  /** Les chemins de l'eau, les mêmes pour tous les mondes. */
  eaux: Eaux | null = null;
  /** La pluie et les rivières sous les lois du moment, une fois calculées (meteo.ts). */
  pluies: Pluies | null = null;
  flots: Flots | null = null;
  /** Angle dont la Terre a tourné (rad). */
  angle = ANGLE_DEPART * DEG;

  constructor(readonly registre: Registre = creerRegistre(), modele: Univers | null = null) {
    registre.quandChange(() => this.appliquer());
    this.appliquer();
    if (modele) {
      this.angle = modele.angle;
      this.systeme.copier(modele.systeme);
      this.climat.T.set(modele.climat.T);
      this.appliquer();
      return;
    }
    // Le climat de départ : trente ans de saisons sur l'orbite actuelle, pour partir d'un état stable.
    for (let j = 0; j < 30 * 73; j++) this.climat.avancer(5 * JOUR, this.reglagesClimat(Math.asin(Math.sin(this.inclinaison) * Math.sin((2 * Math.PI * (j * 5 - 80)) / 365.25))));
  }

  /** Le même monde au même instant, avec les lois réelles : l'univers jumeau, pour comparer. */
  jumeau(): Univers {
    const j = new Univers(creerRegistre(), this);
    j.relief = this.relief;
    [j.eaux, j.pluies, j.flots] = [this.eaux, this.pluies, this.flots];
    return j;
  }

  /** Reprend l'état d'un autre monde (retour au monde réel). */
  reprendre(u: Univers): void {
    this.registre.retablir();
    this.angle = u.angle;
    this.systeme.copier(u.systeme);
    this.climat.T.set(u.climat.T);
    [this.pluies, this.flots] = [u.pluies, u.flots];
    this.appliquer();
  }

  private appliquer(): void {
    this.systeme.G = this.registre.valeur('G');
    for (const a of ASTRES) {
      const c = this.systeme.de(a.id);
      if (!c.absorbe) c.masse = this.registre.valeur(`m_${a.id}`) + c.gagne;
    }
    this.systeme.de('terre').rayon = this.registre.valeur('R');
    this.systeme.accelerer();
  }

  get mer(): number {
    return this.registre.valeur('mer');
  }

  /** Altitude du terrain, fond marin compris, au-dessus de la mer d'aujourd'hui (m). */
  altitude(l: Lieu): number {
    return this.relief?.a(l.latitude, l.longitude) ?? 0;
  }

  /** Niveau de l'eau dont ce lieu dépend (m) : la mer, un lac, ou une rivière qui passe juste là. */
  niveauEau(l: Lieu): number {
    if (!this.eaux || !this.flots) return this.mer;
    return Math.max(this.nappe(l), this.eaux.riviereA(direction(l.latitude, l.longitude), this.flots));
  }
  /** La mer, ou le lac dont ce lieu dépend. */
  private nappe(l: Lieu): number {
    const k = this.eaux?.lacA(l.latitude, l.longitude) ?? -1;
    return k >= 0 && this.flots && this.mer <= this.eaux!.lacs[k].trop ? this.flots.lacs[k] : this.mer;
  }

  /** Les nombres dont dépendent les plantes. */
  get reglagePlantes(): Reglage {
    const v = (c: string) => this.registre.valeur(c);
    return { photo: v('photo'), bois: v('bois'), gamma: v('gamma'), mer: this.mer };
  }

  /** Ce qui pousse ici ; rien sous l'eau, ni tant que la pluie n'est pas connue. `altitude` : si on la connaît déjà. */
  vert(l: Lieu, altitude = this.altitude(l), r = this.reglagePlantes): Vert | null {
    if (!this.pluies || altitude < this.nappe(l)) return null;
    let rive = 0;
    if (this.eaux && this.flots) {
      const q = this.eaux.rive(direction(l.latitude, l.longitude), this.flots);
      if (q.dedans && altitude < q.surface) return null;
      // Les racines trouvent l'eau de la rivière tant que la terre est basse et proche.
      rive = Math.exp(-q.loin / (40 + 5 * Math.sqrt(q.debit))) * Math.min(1, Math.max(0, 1.6 - (altitude - q.surface) / 20));
    }
    return vertA(this.pluies, l.latitude, l.longitude, altitude, r, rive);
  }

  /** Part des terres sous les arbres. */
  get boisees(): number {
    const [p, r] = [this.pluies, this.reglagePlantes];
    if (!p || !this.relief) return NaN;
    const cle = [r.photo, r.bois, r.gamma].join('/');
    if (this.bois.p !== p || this.bois.cle !== cle) this.bois = { p, cle, x: boisees(p, r) };
    return this.bois.x;
  }
  private bois: { p: Pluies | null; cle: string; x: number } = { p: null, cle: '', x: 0 };

  /** La saison en cours, de 0 à SAISONS − 1 (0 : l'hiver du nord). */
  get saison(): number {
    // Longitude du Soleil, comptée depuis l'équinoxe de mars.
    const [x, y] = this.versSoleil;
    const an = Math.atan2(y, x) / (2 * Math.PI) + 16 / 73 + 1;
    return Math.floor((an % 1) * SAISONS) % SAISONS;
  }

  /** Pleut-il ici en ce moment ? De 0 à 1. La loi donne la pluie de la saison ; le moment exact est tiré au sort, par tranches de six heures. */
  pleut(l: Lieu): number {
    if (!this.pluies) return 0;
    const P = lireCarte(this.pluies.saisons[this.saison], l.latitude, l.longitude);
    const part = Math.min(0.75, P / 4500);
    const n = Math.sin(Math.floor(this.systeme.maintenant / 21600) * 12.9898 + Math.round(l.latitude * 20) * 78.233 + Math.round(l.longitude * 20) * 37.719) * 43758.5453;
    return n - Math.floor(n) < part ? Math.min(1, 0.3 + P / 4000) : 0;
  }

  /** Part des terres où il tombe moins du cinquième de ce que l'air réclame, ou moins de 100 mm par an : les pôles aussi sont des déserts. */
  get deserts(): number {
    const p = this.pluies;
    if (!p) return NaN;
    if (this.part.p === p) return this.part.x;
    let [s, n] = [0, 0];
    for (let j = 0; j < HP; j++) {
      const c = Math.cos(latitudeDe(j));
      for (let k = j * LP; k < (j + 1) * LP; k++) if (p.sol[k]) {
        n += c;
        if (p.annee[k] < Math.max(0.2 * p.soif[k], 100)) s += c;
      }
    }
    this.part = { p, x: n ? s / n : 0 };
    return this.part.x;
  }
  private part: { p: Pluies | null; x: number } = { p: null, x: 0 };

  /** Ce qu'il faut pour calculer le climat de ces lois. `alt` : altitudes moyennes des cases. */
  entree(alt: Float32Array): Entree {
    const v = (c: string) => this.registre.valeur(c);
    const o = this.systeme.orbite('terre');
    const L = L_SOLEIL * (this.systeme.de('soleil').masse / M_SOLEIL) ** v('p');
    // La lumière d'une année entière : pas celle du jour, que l'orbite fait un peu varier.
    const S = o.liee ? L / (4 * Math.PI * o.a * o.a * Math.sqrt(Math.max(0.05, 1 - o.e * o.e))) : this.lumiere;
    return { T: Float64Array.from(this.climat.T), S, albedo: v('A'), serre: v('tau'), sigma: v('sigma'), eps: this.inclinaison, gamma: v('gamma'), mer: this.mer, jour: v('jour'), R: v('R'), g: this.g, vapeur: v('vapeur'), alt };
  }

  /** Température moyenne du moment en un lieu : celle de sa latitude, moins ce que l'altitude enlève (K). */
  temperatureIci(l: Lieu): number {
    return Math.max(3, this.climat.a(l.latitude) - (this.registre.valeur('gamma') * Math.max(0, this.altitude(l) - this.mer)) / 1000);
  }

  get inclinaison(): number {
    return this.registre.valeur('eps') * DEG;
  }

  /** Le pôle Nord, dans le repère de l'écliptique. */
  get pole(): V3 {
    return [0, Math.sin(this.inclinaison), Math.cos(this.inclinaison)];
  }

  /** De la Terre vers le Soleil (unitaire). */
  get versSoleil(): V3 {
    const d = moins(this.systeme.position(this.systeme.de('soleil')), this.systeme.position(this.systeme.de('terre')));
    const n = norme(d) || 1;
    return [d[0] / n, d[1] / n, d[2] / n];
  }

  get declinaison(): number {
    return Math.asin(Math.min(1, Math.max(-1, scal(this.pole, this.versSoleil))));
  }

  /** Lumière reçue par la Terre, face au Soleil (W/m²). */
  get lumiere(): number {
    const s = this.systeme.de('soleil');
    const d = Math.max(s.rayon, norme(moins(s.p, this.systeme.de('terre').p)));
    const L = L_SOLEIL * (s.masse / M_SOLEIL) ** this.registre.valeur('p');
    return L / (4 * Math.PI * d * d);
  }

  private reglagesClimat(declinaison: number) {
    const r = this.registre;
    return { S: this.lumiere, declinaison, albedo: r.valeur('A'), serre: r.valeur('tau'), sigma: r.valeur('sigma') };
  }

  /** Fait passer le temps (s) : les astres, la rotation, puis le climat, dans l'ordre de la chaîne. */
  avancer(dt: number): void {
    let reste = dt;
    while (reste > 0) {
      const h = Math.min(reste, JOUR);
      this.systeme.avancer(h);
      this.angle = (this.angle + (2 * Math.PI * h) / (this.registre.valeur('jour') * 3600)) % (2 * Math.PI);
      if (!this.systeme.de('terre').absorbe) this.climat.avancer(h, this.reglagesClimat(this.declinaison));
      reste -= h;
    }
  }

  get terreAbsorbee(): boolean {
    return this.systeme.de('terre').absorbe !== null;
  }

  /** Axes du globe (méridien 0, pôle Nord, 90° ouest) dans le repère de l'écliptique. */
  get axesTerre(): [V3, V3, V3] {
    const [ca, sa, ci, si] = [Math.cos(this.angle), Math.sin(this.angle), Math.cos(this.inclinaison), Math.sin(this.inclinaison)];
    return [[ca, sa * ci, -sa * si], [0, si, ci], [sa, -ca * ci, ca * si]];
  }

  /** Direction (écliptique) de la verticale d'un lieu. */
  verticale(l: Lieu): V3 {
    const a = this.angle + l.longitude;
    const [c, s, e] = [Math.cos(l.latitude), Math.sin(l.latitude), this.inclinaison];
    const [x, y] = [c * Math.cos(a), c * Math.sin(a)];
    // Équateur → écliptique, l'axe penché de e autour du point vernal.
    return [x, y * Math.cos(e) + s * Math.sin(e), -y * Math.sin(e) + s * Math.cos(e)];
  }

  /** Hauteur du Soleil au-dessus de l'horizon d'un lieu (rad). */
  hauteurSoleil(l: Lieu): number {
    return Math.asin(Math.min(1, Math.max(-1, scal(this.verticale(l), this.versSoleil))));
  }

  /** L'heure au soleil en un lieu (12 : le Soleil passe au plus haut). */
  heureSolaire(l: Lieu): number {
    const [x, y, z] = this.versSoleil;
    const e = this.inclinaison;
    const h = this.angle + l.longitude - Math.atan2(y * Math.cos(e) - z * Math.sin(e), x);
    return ((((h / (2 * Math.PI)) * 24 + 12) % 24) + 24) % 24;
  }

  /** Le lieu de la Terre sous une direction donnée (écliptique). */
  lieuSous([x, y, z]: V3): Lieu {
    const e = this.inclinaison;
    const n = Math.hypot(x, y, z) || 1;
    const [ye, ze] = [y * Math.cos(e) - z * Math.sin(e), y * Math.sin(e) + z * Math.cos(e)];
    const lon = Math.atan2(ye, x) - this.angle;
    return { latitude: Math.asin(Math.min(1, Math.max(-1, ze / n))), longitude: Math.atan2(Math.sin(lon), Math.cos(lon)) };
  }

  get g(): number {
    const t = this.systeme.de('terre');
    return (this.systeme.G * t.masse) / t.rayon ** 2;
  }

  /** Vers quelle température moyenne la Terre va, si l'orbite reste celle-ci (K). */
  get temperatureVisee(): number {
    return equilibre(this.reglagesClimat(0));
  }

  /** Jour solaire (s) : la Terre doit rattraper le chemin fait sur son orbite. */
  get jourSolaire(): number {
    const w = 1 / (this.registre.valeur('jour') * 3600) - 1 / this.systeme.orbite('terre').periode;
    return w === 0 ? Infinity : 1 / Math.abs(w);
  }

  private textes(l: Lieu): Record<string, string> {
    const s = this.systeme;
    const o = s.orbite('terre');
    const dL = norme(moins(s.de('lune').p, s.de('terre').p)) / 1000;
    const ici = this.temperatureIci(l);
    const eau = this.niveauEau(l);
    const h = this.altitude(l);
    const alt = h < eau ? h - eau : h - this.mer;
    const vent = this.pluies ? [lireCarte(this.pluies.est[this.saison], l.latitude, l.longitude), lireCarte(this.pluies.nord[this.saison], l.latitude, l.longitude)] : null;
    const js = this.jourSolaire;
    const vert = this.vert(l, h);
    const v0 = this.registre.valeur('v0');
    const vers = this.temperatureVisee;
    const moy = this.climat.moyenne;
    return {
      orbite: `${fr(norme(moins(s.de('terre').p, s.de('soleil').p)) / 1e9)} millions de km`,
      annee: o.liee ? (o.periode > 1000 * JOUR ? `${fr(o.periode / JOUR / 365.25, 1)} de nos ans` : `${fr(o.periode / JOUR, 1)} jours`) : 'aucune : la Terre s’échappe',
      lune: s.de('lune').absorbe ? 'plus de Lune' : !s.orbite('lune', 'terre').liee ? 'perdue' : `${fr(Math.round(dL / 1000) * 1000)} km`,
      lumiere: `${fr(this.lumiere)} W/m²`,
      jourSolaire: Number.isFinite(js) ? `${fr(js / 3600, 1)} h` : 'jamais : un midi sans fin',
      dureeJour: `${fr((demiJour(l.latitude, this.declinaison) / Math.PI) * (js / 3600), 1)} h de lumière`,
      g: `${fr(this.g, 2)} m/s²`,
      hauteurSaut: `${fr(((v0 * v0) / (2 * this.g)) * 100)} cm`,
      temperature: Math.abs(vers - moy) > 4 ? `${celsius(moy)}, en route vers ${celsius(vers)}` : celsius(moy),
      altitudeIci: alt < 0 ? `sous ${fr(-alt)} m d’eau` : `${fr(alt)} m`,
      ventIci: vent ? texteVent(vent[0], vent[1]) : '…',
      pluieIci: this.pluies ? `${fr(rond(lireCarte(this.pluies.annee, l.latitude, l.longitude)))} mm par an` : '…',
      deserts: this.pluies ? `${fr(this.deserts * 100)} %` : '…',
      riviere: texteDebit(this.debitPres(l)),
      emergee: `${fr((this.relief?.emergee(this.mer) ?? 0.29) * 100)} %`,
      ici: celsius(ici),
      pousseIci: vert ? `${fr(vert.pousse, 1)} kg/m² par an` : this.pluies ? 'rien : c’est de l’eau' : '…',
      plantesIci: vert ? nommer(vert) : this.pluies ? 'aucune' : '…',
      forets: this.pluies ? `${fr(this.boisees * 100)} %` : '…',
      glace: `${fr(this.climat.glace * 100)} %`,
      eau: ici < 273.15 ? 'gelée' : ici > 373.15 ? 'partie en vapeur' : 'liquide',
    };
  }

  /** Débit de la plus grosse rivière à moins de 100 km (m³/s) ; NaN tant qu'on ne sait pas. */
  debitPres(l: Lieu, rayon = 100000): number {
    if (!this.eaux || !this.flots) return NaN;
    const i = this.eaux.pres(l.latitude, l.longitude, rayon, this.flots.debit);
    return i < 0 ? 0 : this.flots.debit[i];
  }

  /** Une seule conséquence, en clair. */
  texte(id: string, l: Lieu): string {
    return this.textes(l)[id];
  }

  /** Les conséquences sur la Terre, comparées au monde réel (l'univers jumeau, au même instant). */
  consequences(l: Lieu, jumeau: Univers | null): Valeur[] {
    const ici = this.textes(l);
    const la = jumeau?.textes(l);
    return [...this.registre.consequences.values()].map((c) => ({ id: c.id, nom: c.nom, texte: ici[c.id], reel: la && la[c.id] !== ici[c.id] ? la[c.id] : null }));
  }
}

/** Deux chiffres suffisent : le modèle n'en sait pas plus. */
const rond = (x: number): number => (x < 10 ? Math.round(x) : +x.toPrecision(2));
export const texteDebit = (q: number): string => (Number.isNaN(q) ? '…' : q < 1 ? 'aucune, ou à sec' : `${fr(rond(q))} m³/s`);
function texteVent(e: number, n: number): string {
  const v = Math.hypot(e, n);
  if (v < 0.5) return 'presque aucun';
  // Un vent porte le nom de l'endroit d'où il vient.
  const d = ['du sud', 'du sud-ouest', 'd’ouest', 'du nord-ouest', 'du nord', 'du nord-est', 'd’est', 'du sud-est'][((Math.round(Math.atan2(e, n) / (Math.PI / 4)) % 8) + 8) % 8];
  return `${d}, ${fr(v * 3.6)} km/h`;
}

/** Le temps écoulé, en clair. */
export function texteTemps(s: number): string {
  const j = Math.floor(s / JOUR);
  const an = Math.floor(j / 365.25);
  return an > 0 ? `${an} an${an > 1 ? 's' : ''} et ${Math.floor(j - an * 365.25)} jours` : `${j} jour${j > 1 ? 's' : ''}`;
}

/** Une distance, en clair. */
export function texteDistance(m: number): string {
  if (m >= 0.1 * UA) return `${fr(m / UA, 1)} UA`;
  if (m >= 1e9) return `${fr(m / 1e9, 1)} millions de km`;
  if (m >= 1e4) return `${fr(m / 1000)} km`;
  if (m >= 1000) return `${fr(m / 1000, 1)} km`;
  return `${fr(m, m < 10 ? 1 : 0)} m`;
}
