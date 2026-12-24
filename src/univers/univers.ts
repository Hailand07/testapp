import { ebullition, pressionA } from '../marcheur/chimie';
import { assise, type Assise } from '../marcheur/assise';
import { colonies, jeunesse, poissonsNourris } from './peuples';
import { loisPetits, oxygeneEau } from './petits';
import { airIci, loisSens, porteeVue } from './sens';
import { Atteints, debout, eauHerbe, joursDeRepousse, Paturage } from './paturage';
import { nourritFlamme, vitesseDuFront } from './feu';
import { GAZELLE, herbeParJour, loisVie, nourrit, parMetre } from './animal';
import type { Registre } from '../noyau/registre';
import { ASTRES, DEG, JOUR, M_SOLEIL, UA, type V3 } from './astres';
import { filonsPres, type Filon } from './filons';
import { tenue } from './four';
import { coupe, Interieur, nappe, paroi, rocheIci, TERRES, type Endroit } from './sousSol';
import { Climat, demiJour, equilibre, T_GLACE } from './climat';
import { moins, norme, scal, Systeme } from './gravitation';
import { creerRegistre, L_SOLEIL } from './lois';
import { type Eaux, type Flots, type Moment } from './eaux';
import { etalee, melerMers, mer as merSous, type Mer } from './houle';
import { agitation, couvert, type Air, type Cyclone, cyclones, depuis, humeur, seuilDe, vent } from './souffles';
import { COUVERT, lireCarte, latitudeDe, LP, HP, SAISONS, type Entree, type Pluies } from './pluie';
import { boisees, nommer, vertA, type Reglage, type Vert } from './plantes';
import { direction, HG, LG, R0, type Relief } from './relief';
import type { Bilan, ReglageErosion } from './erosion';
import { allureMarche, VENT_AU_SOL, vitesseCourant } from './marche';

/** Un point de la Terre (radians). */
export interface Lieu {
  latitude: number;
  longitude: number;
}

/** Hauteur au-dessus de la mer que le ressac sale (m). */
export const PLAGE = 1.5;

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
  /** Le relief de la Terre ; absent, elle est lisse. */
  relief: (Pick<Relief, 'a' | 'emergee' | 'version'> & Partial<Pick<Relief, 'pose' | 'terme' | 'fige' | 'usure'>>) | null = null;
  /** Les années qui ont passé d'un bloc, sans suivre chaque jour des astres : l'âge du sol. */
  age = 0;
  /** Les millénaires défilent-ils ? */
  defile = false;
  /** Ce que l'érosion prend et pose en ce moment (erosion.ts). */
  bilan: Bilan | null = null;
  /** Les années vécues par les plantes pendant que le reste défile : assez lentes pour qu'on les voie. */
  private seve = 0;
  private repos = 0;
  /** Les chemins de l'eau, les mêmes pour tous les mondes. */
  eaux: Eaux | null = null;
  /** La pluie et les rivières sous les lois du moment, une fois calculées (meteo.ts). */
  pluies: Pluies | null = null;
  flots: Flots | null = null;
  /** L'horloge du temps qu'il fait. Quand les années défilent, elle suit de loin : sinon les tempêtes ne feraient que clignoter. */
  ciel = 0;
  /** L'herbe broutée, et sa repousse. */
  readonly paturage = new Paturage();
  /** Les arbres abattus ou brûlés. */
  readonly atteints = new Atteints();
  /** Angle dont la Terre a tourné (rad). */
  angle = ANGLE_DEPART * DEG;

  constructor(readonly registre: Registre = creerRegistre(), modele: Univers | null = null) {
    registre.quandChange(() => this.appliquer());
    this.appliquer();
    if (modele) {
      this.angle = modele.angle;
      this.ciel = modele.ciel;
      this.pluies = modele.pluies;
      [this.age, this.seve, this.bilan] = [modele.age, modele.seve, modele.bilan];
      this.systeme.copier(modele.systeme);
      this.climat.T.set(modele.climat.T);
      this.appliquer();
      return;
    }
    // Le climat de départ : trente ans de saisons sur l'orbite actuelle, pour partir d'un état stable.
    for (let j = 0; j < 30 * 73; j++) this.climat.avancer(5 * JOUR, this.reglagesClimat(Math.asin(Math.sin(this.inclinaison) * Math.sin((2 * Math.PI * (j * 5 - 80)) / 365.25)), this.lumiereAnnee));
  }

  /** Le même monde au même instant, avec les lois réelles : l'univers jumeau, pour comparer. Son sol ne s'use plus : c'est celui d'avant le changement. */
  jumeau(): Univers {
    const j = new Univers(creerRegistre(), this);
    j.relief = this.relief?.fige?.() ?? this.relief;
    [j.eaux, j.pluies, j.flots] = [this.eaux, this.pluies, this.flots];
    return j;
  }

  /** Reprend l'état d'un autre monde (retour au monde réel). */
  reprendre(u: Univers): void {
    this.registre.retablir();
    this.angle = u.angle;
    this.ciel = u.ciel;
    this.systeme.copier(u.systeme);
    this.climat.T.set(u.climat.T);
    [this.pluies, this.flots] = [u.pluies, u.flots];
    [this.age, this.seve, this.bilan] = [u.age, u.seve, u.bilan];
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
    return Math.max(this.nappe(l), this.eaux.riviereA(direction(l.latitude, l.longitude), this.flots, this.moment(l)));
  }
  /** Le courant de la rivière ou de la mer ici, vers l'est et vers le nord (m/s) ; nul sur la terre. */
  courant(l: Lieu): [number, number] {
    if (!this.eaux || !this.flots) return [0, 0];
    const r = this.eaux.rive(direction(l.latitude, l.longitude), this.flots, this.moment(l));
    if (!r.dedans || r.surface <= this.nappe(l)) return this.courantMarin(l);
    const [sa, ca, so, co] = [Math.sin(l.latitude), Math.cos(l.latitude), Math.sin(l.longitude), Math.cos(l.longitude)];
    const [x, y, z] = r.sens;
    const [e, n] = [-so * x - co * z, -sa * co * x + ca * y + sa * so * z];
    const v = vitesseCourant(r.debit) / (Math.hypot(e, n) || 1);
    return [e * v, n * v];
  }
  /** La rivière la plus proche, à quelques kilomètres près : vers l'est et vers le nord jusqu'à sa rive (m), et son débit. Nul si elle est gelée. */
  riviere(l: Lieu): { e: number; n: number; debit: number } | null {
    if (!this.eaux || !this.flots) return null;
    const r = this.eaux.rive(direction(l.latitude, l.longitude), this.flots, this.moment(l));
    if (!(r.debit > 0) || this.gelee(l)) return null;
    const [sa, ca, so, co] = [Math.sin(l.latitude), Math.cos(l.latitude), Math.sin(l.longitude), Math.cos(l.longitude)];
    const [x, y, z] = r.vers;
    const [e, n] = [-so * x - co * z, -sa * co * x + ca * y + sa * so * z];
    // Déjà dans le lit, à sec sur sa berge : l'eau est vers le milieu.
    const d = Math.max(1e-6, Math.hypot(e, n));
    const k = Math.max(r.loin, Math.min(d, 2)) / d;
    return { e: e * k, n: n * k, debit: r.debit };
  }
  /** La rivière la plus proche à moins de `rayon` mètres, même loin. */
  riviereLoin(l: Lieu, rayon: number, moins = 0.4): Lieu | null {
    if (!this.eaux || !this.flots || this.gelee(l)) return null;
    const { debit } = this.flots;
    const i = this.eaux.proche(l.latitude, l.longitude, rayon, (n) => debit[n] >= moins);
    if (i < 0) return null;
    const p = [0, 0, 0];
    this.eaux.point(i, 0, p);
    return { latitude: Math.asin(Math.min(1, Math.max(-1, p[1] / R0))), longitude: Math.atan2(-p[2], p[0]) };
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

  /** Les nombres dont dépend l'érosion. */
  get reglageErosion(): ReglageErosion {
    return { usure: this.registre.valeur('usure'), remonte: this.registre.valeur('remonte') / 100, g: this.g, mer: this.mer };
  }
  /** Ce que le sol perd (+) ou gagne (−) ici, en mm par an ; NaN tant qu'on ne sait pas. */
  usureIci(l: Lieu): number {
    if (!this.bilan) return NaN;
    const j = Math.min(HG - 1, Math.max(0, Math.floor((0.5 - l.latitude / Math.PI) * HG)));
    const i = Math.floor((l.longitude / (2 * Math.PI) + 0.5) * LG);
    return this.bilan.taux[j * LG + (((i % LG) + LG) % LG)];
  }
  /** Années écoulées, en tout. */
  get ans(): number {
    return this.systeme.maintenant / (365.25 * JOUR) + this.age;
  }
  get ansPlantes(): number {
    return this.systeme.maintenant / (365.25 * JOUR) + this.seve;
  }

  /** Ce que les fleurs visitées ont laissé d'arbres autour d'un nid d'abeilles (`peuples.ts`). */
  semis: { lieu: Lieu; rayon: number; part: number } | null = null;

  /** Ce qui pousse ici ; rien sous l'eau, ni tant que la pluie n'est pas connue. `altitude` : si on la connaît déjà. */
  vert(l: Lieu, altitude = this.altitude(l), r = this.reglagePlantes): Vert | null {
    const nappe = this.nappe(l);
    // Sur la plage, le ressac apporte le sel : rien n'y pousse.
    if (!this.pluies || altitude < nappe + (nappe === this.mer ? PLAGE : 0)) return null;
    let rive = 0;
    if (this.eaux && this.flots) {
      const q = this.eaux.rive(direction(l.latitude, l.longitude), this.flots);
      if (q.dedans && altitude < q.surface) return null;
      // Les racines trouvent l'eau de la rivière tant que la terre est basse et proche.
      rive = Math.exp(-q.loin / (40 + 5 * Math.sqrt(q.debit))) * Math.min(1, Math.max(0, 1.6 - (altitude - q.surface) / 20));
    }
    const v = vertA(this.pluies, l.latitude, l.longitude, altitude, r, rive);
    // Là où l'on suit les abeilles, le bosquet vaut ce que valent leurs visites ; l'herbe prend la lumière que les arbres laissent.
    const s = this.semis;
    if (!s || s.part > 0.995 || Math.hypot((l.longitude - s.lieu.longitude) * Math.cos(l.latitude), l.latitude - s.lieu.latitude) * R0 > s.rayon) return v;
    const arbres = v.arbres * s.part;
    return { ...v, arbres, herbe: (v.herbe * (1 - 0.8 * arbres)) / (1 - 0.8 * v.arbres) };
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

  /** Où en est l'année, de 0 à 1 (0 : début de l'hiver du nord). */
  private get annee(): number {
    // Longitude du Soleil, comptée depuis l'équinoxe de mars.
    const [x, y] = this.versSoleil;
    return (Math.atan2(y, x) / (2 * Math.PI) + 16 / 73 + 1) % 1;
  }
  /** Le moment, pour les rivières : d'une saison à l'autre sans à-coup, et une année n'est pas l'autre. */
  moment(l: Lieu): Moment {
    const x = this.annee * SAISONS - 0.5 + SAISONS;
    const [i, t] = [Math.floor(x) % SAISONS, x % 1];
    const poids = [0, 0, 0, 0];
    poids[i] = 1 - t;
    poids[(i + 1) % SAISONS] = t;
    return { poids, annee: Math.exp(0.3 * agitation(l, this.systeme.maintenant, 1.5e6, 200 * JOUR, 9)) };
  }

  /** La saison en cours, de 0 à SAISONS − 1 (0 : l'hiver du nord). */
  get saison(): number {
    return Math.floor(this.annee * SAISONS) % SAISONS;
  }

  /** Pleut-il ici en ce moment ? De 0 à 1. La loi donne la pluie de la saison ; il pleut sous les nuages les plus épais, et sous un cyclone. */
  pleut(l: Lieu): number {
    if (!this.pluies) return 0;
    const P = lireCarte(this.pluies.saisons[this.saison], l.latitude, l.longitude);
    const part = Math.min(0.75, P / 4500);
    for (const c of this.cyclones) if (depuis(c, l).r < 3e5) return 1;
    return Math.min(1, 0.3 + P / 4000) * Math.min(1, Math.max(0, (humeur(l, this.ciel) - seuilDe(part)) / 0.15));
  }

  private air(): Air {
    return { pluies: this.pluies!, climat: this.climat, saison: this.saison, maintenant: this.ciel, seuil: this.registre.valeur('cyclone') + 273.15, jour: this.registre.valeur('jour') };
  }
  /** Les cyclones de l'instant, recalculés toutes les vingt minutes de leur horloge. */
  get cyclones(): Cyclone[] {
    if (!this.pluies) return [];
    const cle = `${Math.floor(this.ciel / 1200)}/${this.registre.valeur('cyclone')}/${this.registre.valeur('jour')}`;
    if (this.tours.p !== this.pluies || this.tours.cle !== cle) this.tours = { p: this.pluies, cle, l: cyclones(this.air()) };
    return this.tours.l;
  }
  private tours: { p: Pluies | null; cle: string; l: Cyclone[] } = { p: null, cle: '', l: [] };

  /** Le vent à cet instant, vers l'est et vers le nord (m/s). */
  vent(l: Lieu): [number, number] {
    return this.pluies ? vent(this.air(), this.cyclones, l) : [0, 0];
  }
  /** Part du ciel couverte à cet instant (0 à 1). */
  nuages(l: Lieu): number {
    if (!this.pluies) return 0;
    const c = couvert(this.air(), this.cyclones, l);
    return c < 0.9 && this.pleut(l) > 0 ? 0.9 : c;
  }

  /** L'eau où des vagues peuvent se lever : ce lieu, ou la plus proche à moins de `portee` mètres ; rien si elle est loin ou gelée. */
  private eauPres(l: Lieu, portee: number): Lieu | null {
    const R = this.systeme.de('terre').rayon;
    for (const r of [0, 0.15, 0.4, 1]) for (let i = 0; i < (r ? 8 : 1); i++) {
      const [dn, de] = [(Math.sin((i * Math.PI) / 4) * r * portee) / R, (Math.cos((i * Math.PI) / 4) * r * portee) / R];
      const q = { latitude: l.latitude + dn, longitude: l.longitude + de / Math.max(0.05, Math.cos(l.latitude)) };
      if (this.nappe(q) - this.altitude(q) > 1) return this.gelee(q) ? null : q;
    }
    return null;
  }
  /** L'état de la mer ou du lac, ici ou tout près : le vent du moment, et le chemin qu'il a couru sur l'eau. */
  vagues(l: Lieu, portee = 0): Mer | null {
    const q = this.pluies && this.eauPres(l, portee);
    if (!q) return null;
    const [e, n] = this.vent(q);
    const V = Math.hypot(e, n);
    const R = this.systeme.de('terre').rayon;
    // On remonte le vent tant qu’on est sur l’eau ; une tempête ne souffle guère sur plus de huit cents kilomètres.
    let course = 0;
    for (let pas = 400; course < 8e5; pas *= 1.35) {
      const d = (course + pas) / R;
      const p = { latitude: Math.max(-1.55, Math.min(1.55, q.latitude - (n / V) * d)), longitude: q.longitude - ((e / V) * d) / Math.max(0.05, Math.cos(q.latitude)) };
      if (this.altitude(p) > this.nappe(p)) break;
      course += pas;
    }
    // La mer du large borne le fond : près du bord, c'est le dessin qui brise les vagues.
    const fond = Math.max(20, this.nappe(q) - this.altitude(q));
    const ici = merSous(V, V < 0.5 ? 0 : Math.max(400, course), fond, this.g, this.registre.valeur('houle'));
    return melerMers({ ...ici, cap: Math.atan2(n, e) }, this.houleDuLarge(q, fond));
  }
  /** La houle venue de loin : on regarde dans douze directions, jusqu'à quatre mille kilomètres, quelle mer le vent lève et envoie par ici. */
  private houleDuLarge(q: Lieu, fond: number): Mer {
    const R = this.systeme.de('terre').rayon;
    let forte: Mer = merSous(0, 0, 0, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      // Le chemin est-il libre ? Une île l'arrête, faute de savoir la contourner.
      for (let d = 4000; d < 4e6; d = Math.max(d * 1.6, d + 3e4)) {
        const p = { latitude: q.latitude + (Math.sin(a) * d) / R, longitude: q.longitude + ((Math.cos(a) * d) / R) / Math.max(0.1, Math.cos(q.latitude)) };
        if (Math.abs(p.latitude) > 1.4 || this.altitude(p) > this.mer || this.gelee(p)) break;
        // Il faut de la place pour lever une vraie houle.
        if (d < 3e5) continue;
        const [e, n] = this.vent(p);
        const V = Math.hypot(e, n);
        const vers = V > 0.5 ? -(e * Math.cos(a) + n * Math.sin(a)) / V : 0;
        if (vers > 0.3) {
          const m = merSous(V, Math.min(8e5, d), 4000, this.g, this.registre.valeur('houle'));
          const h = m.hauteur * vers * etalee(d);
          if (h > forte.hauteur) forte = { ...m, hauteur: Math.min(h, 0.55 * fond), ecume: 0, cap: a + Math.PI };
        }
      }
    }
    return forte;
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
    return { T: Float64Array.from(this.climat.T), S: this.lumiereAnnee, albedo: Math.round(this.renvoi * 100) / 100, serre: v('tau'), sigma: v('sigma'), eps: this.inclinaison, gamma: v('gamma'), mer: this.mer, jour: v('jour'), R: v('R'), g: this.g, vapeur: v('vapeur'), prise: v('prise'), plonge: v('plonge') * 1e6, alt };
  }

  /** La carte mondiale des roches, une fois lue. */
  roches: Uint8Array | null = null;
  /** Ce qui fait le sol d'ici : la roche de la carte, et ce que le climat et la pente en ont fait. */
  /** Ce que le sol porte sous un mur ordinaire : semelle de 60 cm, à 40 cm de profondeur. */
  porteIci(l: Lieu): Assise { const e = this.endroitSol(l); return assise(coupe(e), nappe(e), 0.6, 0.4, 5e4, this.g, this.registre.valeur('colle') / 100); }
  endroitSol(l: Lieu): Endroit {
    const p = this.pluies, h = this.altitude(l), v = this.vert(l, h), eau = this.niveauEau(l);
    return { code: rocheIci(this.roches, l.latitude, l.longitude), pluie: p ? lireCarte(p.annee, l.latitude, l.longitude) : 700, soif: p ? lireCarte(p.soif, l.latitude, l.longitude) : 800, T: this.temperatureIci(l), pente: Math.tan(this.pente(l)), vert: v ? Math.min(1, v.herbe + v.arbres) : 0, plage: h < eau + 2.5 && h >= eau };
  }
  private chaudLu: { o2: number; dit: string } | null = null;
  /** Jusqu'où monte un four de terre, au charbon et au soufflet, dans cet air. */
  private fourLu(o2: number): string { if (this.chaudLu?.o2 !== o2) { const T = tenue('four', 'charbon', 1, o2); this.chaudLu = { o2, dit: T < 100 ? 'rien ne brûle' : `${fr(rond(T))} °C` }; } return this.chaudLu.dit; }
  private filonsLu: { a: number; o: number; R: number; l: Filon[] } | null = null;
  /** Les filons à moins de cent soixante mètres, vers l'est et le nord d'ici (m), du plus proche au plus lointain. */
  filons(l: Lieu): Filon[] {
    const R = this.systeme.de('terre').rayon, f = this.filonsLu, k = Math.cos(l.latitude) * R, ecart = f && f.R === R ? [(l.longitude - f.o) * k, (l.latitude - f.a) * R] : [1e9, 0];
    if (Math.hypot(...ecart) > 40) { const n = filonsPres(l.latitude, l.longitude, 200, R, (latitude, longitude) => rocheIci(this.roches, latitude, longitude)); this.filonsLu = { a: l.latitude, o: l.longitude, R, l: n }; return n; }
    return f!.l.map((q) => ({ ...q, e: q.e - ecart[0], n: q.n - ecart[1] })).sort((a, b) => Math.hypot(a.e, a.n) - Math.hypot(b.e, b.n));
  }
  private dedansLu: { cle: string; t: Interieur } | null = null;
  /** La Terre de la surface au centre, sous les lois du moment. */
  get interieur(): Interieur {
    const t = this.systeme.de('terre'), cle = `${t.masse}/${t.rayon}/${this.systeme.G}`;
    if (this.dedansLu?.cle !== cle) this.dedansLu = { cle, t: new Interieur(t.masse, t.rayon, this.systeme.G) };
    return this.dedansLu!.t;
  }

  /** Pente du terrain ici, prise sur dix mètres (rad). */
  pente(l: Lieu): number {
    const d = 5 / this.systeme.de('terre').rayon;
    const h = (n: number, e: number) => this.altitude({ latitude: l.latitude + n * d, longitude: l.longitude + (e * d) / Math.max(0.01, Math.cos(l.latitude)) });
    return Math.atan(Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / 10);
  }

  /** Ce que les courants marins ajoutent à la chaleur d'ici, ou lui retirent (K). */
  apportMarin(l: Lieu): number {
    return this.pluies ? lireCarte(this.pluies.marins.air, l.latitude, l.longitude) : 0;
  }
  /** Température du moment au niveau de la mer (K). */
  chaleurMer(l: Lieu): number {
    return this.climat.a(l.latitude) + this.apportMarin(l);
  }
  /** La mer, ici, est-elle prise par la glace ? */
  gelee(l: Lieu): boolean {
    return this.chaleurMer(l) < T_GLACE;
  }
  /** Le courant marin ici, vers l'est et vers le nord (m/s) ; nul sur terre et sous la glace. */
  courantMarin(l: Lieu): [number, number] {
    if (!this.pluies || this.gelee(l) || this.nappe(l) !== this.mer || this.altitude(l) >= this.mer) return [0, 0];
    const { est, nord } = this.pluies.marins;
    return [lireCarte(est, l.latitude, l.longitude), lireCarte(nord, l.latitude, l.longitude)];
  }

  /** Température moyenne du moment en un lieu : celle de sa latitude et de ses courants, moins ce que l'altitude enlève (K). */
  temperatureIci(l: Lieu): number {
    return Math.max(3, this.chaleurMer(l) - (this.registre.valeur('gamma') * Math.max(0, this.altitude(l) - this.mer)) / 1000);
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

  /** Part de la lumière renvoyée : le sol et l'air, plus les nuages. */
  get renvoi(): number {
    return Math.min(0.95, this.registre.valeur('A') + (this.registre.valeur('nuage') / 100) * (this.pluies?.couvert ?? COUVERT));
  }

  /** La lumière moyenne d'une année entière : pas celle du jour, que l'orbite fait un peu varier. */
  private get lumiereAnnee(): number {
    const o = this.systeme.orbite('terre');
    const L = L_SOLEIL * (this.systeme.de('soleil').masse / M_SOLEIL) ** this.registre.valeur('p');
    return o.liee ? L / (4 * Math.PI * o.a * o.a * Math.sqrt(Math.max(0.05, 1 - o.e * o.e))) : this.lumiere;
  }

  private reglagesClimat(declinaison: number, S = this.lumiere) {
    const r = this.registre;
    return { S, declinaison, albedo: this.renvoi, serre: r.valeur('tau'), sigma: r.valeur('sigma') };
  }

  /** Fait passer le temps (s) : les astres, la rotation, puis le climat, dans l'ordre de la chaîne. */
  avancer(dt: number, ciel = dt): void {
    this.ciel += ciel;
    let reste = dt;
    while (reste > 0) {
      const h = Math.min(reste, JOUR);
      this.systeme.avancer(h);
      this.angle = (this.angle + (2 * Math.PI * h) / (this.registre.valeur('jour') * 3600)) % (2 * Math.PI);
      if (!this.systeme.de('terre').absorbe) this.climat.avancer(h, this.reglagesClimat(this.declinaison));
      reste -= h;
    }
  }

  /** Fait passer des années d'un bloc, en `dt` secondes : les astres reviennent à la même place, le climat a tout le temps de trouver son équilibre. */
  vieillir(ans: number, dt: number): void {
    this.age += ans;
    this.seve += Math.min(ans, 3 * dt);
    this.repos += dt;
    if (this.repos < 0.25 || this.terreAbsorbee) return;
    this.repos = 0;
    const [x, y] = this.versSoleil;
    const o = this.systeme.orbite('terre');
    const an = o.liee ? Math.min(o.periode, 800 * JOUR) : 365 * JOUR;
    const S = this.lumiereAnnee;
    for (let k = 1; k <= 73; k++) this.climat.avancer(an / 73, this.reglagesClimat(Math.asin(Math.sin(this.inclinaison) * Math.sin(Math.atan2(y, x) + (2 * Math.PI * k) / 73)), S));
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
    const vent = this.pluies ? this.vent(l) : null;
    const mer = this.vagues(l);
    const debit = this.rivierePres(l);
    const tours = this.cyclones;
    const js = this.jourSolaire;
    const vert = this.vert(l, h);
    const vie = loisVie(this);
    const rase = vert ? joursDeRepousse(vert, this.registre.valeur('repousse')) : Infinity;
    const mange = herbeParJour(GAZELLE.corps.masse, vie);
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
      allure: this.g > 4 * 9.81 ? 'cloué au sol' : `${fr(allureMarche(this.g) * 3.6, 1)} km/h`,
      penteTenue: `${fr(Math.atan(this.registre.valeur(h < eau && this.gelee(l) ? 'muGlace' : 'mu')) / DEG)}°`,
      porteIci: (() => { const a = this.porteIci(l), t = a.portance / 9810; return `${t < 200 ? `${fr(t, 0)} t par m²` : 'plus de 200 t par m²'} (${TERRES[a.m].nom.toLowerCase()})`; })(),
      paroiIci: (() => { const c = coupe(this.endroitSol(l)), q = c.find((x) => x.jusqua > 1) ?? c[c.length - 1], t = TERRES[q.m], h = paroi(t, this.g, this.registre.valeur('colle') / 100); return `${h < 100 ? `${fr(h, h < 10 ? 1 : 0)} m` : 'plus de 100 m'} (${t.nom.toLowerCase()})`; })(),
      auCentre: `${fr(this.interieur.a(1e9).P / 1e9)} milliards de pascals`,
      penteIci: `${fr(this.pente(l) / DEG)}°`,
      hauteurSaut: `${fr(((v0 * v0) / (2 * this.g)) * 100)} cm`,
      temperature: Math.abs(vers - moy) > 4 ? `${celsius(moy)}, en route vers ${celsius(vers)}` : celsius(moy),
      apportMarin: this.pluies ? texteApport(this.apportMarin(l)) : '…',
      courantIci: !this.pluies ? '…' : alt >= 0 ? 'pas de mer ici' : this.gelee(l) ? 'la mer est gelée' : texteCourant(...this.courantMarin(l)),
      plongeIci: this.pluies ? this.textePlonge() : '…',
      altitudeIci: alt < 0 ? `sous ${fr(-alt)} m d’eau` : `${fr(alt)} m`,
      ventIci: vent ? texteVent(vent[0], vent[1]) : '…',
      pluieIci: this.pluies ? `${fr(rond(lireCarte(this.pluies.annee, l.latitude, l.longitude)))} mm par an` : '…',
      deserts: this.pluies ? `${fr(this.deserts * 100)} %` : '…',
      riviere: texteDebit(debit ? debit.q : this.eaux && this.flots ? 0 : NaN),
      crueIci: !debit ? (this.flots ? 'pas de rivière ici' : '…') : texteCrue(debit.crue, debit.deborde),
      nuagesIci: this.pluies ? texteCiel(this.nuages(l), this.pleut(l), ici) : '…',
      couvertTerre: this.pluies ? `${fr(this.pluies.couvert * 100)} %` : '…',
      vaguesIci: !this.pluies ? '…' : !mer ? 'pas d’eau libre ici' : mer.hauteur < 0.05 ? 'aucune' : `${fr(mer.hauteur, 1)} m, une toutes les ${fr(mer.periode)} s`,
      cyclones: !this.pluies ? '…' : tours.length ? `${tours.length}, jusqu’à ${fr(Math.max(...tours.map((c) => c.force)) * 3.6)} km/h` : 'aucun',
      emergee: `${fr((this.relief?.emergee(this.mer) ?? 0.29) * 100)} %`,
      usureIci: texteUsure(this.usureIci(l)),
      boue: this.bilan ? texteBoue(this.bilan.boue / 1e9) : '…',
      ici: celsius(ici),
      pousseIci: vert ? `${fr(vert.pousse, 1)} kg/m² par an` : !this.pluies ? '…' : h < eau ? 'rien : c’est de l’eau' : 'rien : trop de sel',
      plantesIci: vert ? nommer(vert) : this.pluies ? 'aucune' : '…',
      repousseIci: !vert || vert.herbe < 0.05 ? 'pas d’herbe ici' : rase < 5000 ? `${fr(rond(rase))} jours` : 'jamais',
      feuGazelle: Number.isFinite(mange) ? `${fr(mange, 1)} kg par jour` : 'aucune ne suffit',
      coutGazelle: `${fr(parMetre(GAZELLE.corps.masse, this.g, vie))} kJ`,
      voitIci: this.pluies ? `${fr(rond(porteeVue(1.7, true, airIci(this, l), loisSens(this))))} m` : '…',
      gazellesIci: !this.pluies ? '…' : `${fr(rond(vert ? nourrit(vert.pousse * vert.herbe, GAZELLE.corps.masse, vie) : 0))} par km²`,
      // Dix tonnes de proies portent environ 90 kg de chasseurs (Carbone et Gittleman, 2002) ; plus si la chair rend plus, moins si vivre coûte plus.
      criquetIci: this.temperatureIci(l) < 288 ? 'jamais, trop froid' : `${fr(jeunesse(this, l))} jours`,
      coloniesIci: !this.pluies ? '…' : `${fr(rond(colonies(this, l, vert)))} colonies par km²`,
      filonIci: (() => { const [f] = this.filons(l); return f && !(this.niveauEau(l) > this.altitude(l)) ? `${TERRES[f.m].nom.toLowerCase()}, à ${fr(rond(Math.max(1, Math.hypot(f.e, f.n))))} m` : 'aucun tout près'; })(),
      fourIci: this.fourLu(this.registre.valeur('oxygene') / 100),
      boutIci: `${fr(ebullition(pressionA(Math.max(0, this.altitude(l) - this.mer), this.g)), 0)} °C`,
      flammeIci: texteFlamme(this.registre.valeur('oxygene') / 100),
      brulerIci: !this.pluies ? '…' : !vert || vert.herbe < 0.05 ? 'pas d’herbe ici' : texteFront(vitesseDuFront(debout(vert.pousse) * vert.herbe * this.paturage.base(l), eauHerbe(this, l, vert), Math.hypot(...this.vent(l)) * VENT_AU_SOL, 0, { pluie: this.pleut(l), o2: this.registre.valeur('oxygene') / 100 })),
      oxygeneIci: `${fr(oxygeneEau(this.temperatureIci(l), loisPetits(this)), 1)} mg par litre`,
      poissonsIci: !this.pluies ? '…' : `${fr(rond(poissonsNourris(this, l)))} kg par hectare`,
      lionsIci: !this.pluies ? '…' : `${fr(rond(vert ? (100 * nourrit(vert.pousse * vert.herbe, GAZELLE.corps.masse, vie) * GAZELLE.corps.masse * 0.009 * (vie.viande! / 6) * (3.4 / vie.feu)) / 140 : 0))} pour 100 km²`,
      forets: this.pluies ? `${fr(this.boisees * 100)} %` : '…',
      glace: `${fr(this.climat.glace * 100)} %`,
      eau: ici < 273.15 ? 'gelée' : ici > 373.15 ? 'partie en vapeur' : 'liquide',
    };
  }

  /** Où l'eau de la grande boucle plonge surtout. */
  private textePlonge(): string {
    const q = this.pluies!.marins.plonge;
    // On cherche là où elle se presse, sur quelques cases alentour.
    let [ou, plus] = [-1, 0];
    for (let j = 2; j < HP - 2; j++) for (let i = 0; i < LP; i++) {
      let s = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) s += q[(j + b) * LP + ((i + a + LP) % LP)];
      if (s > plus) [ou, plus] = [j * LP + i, s];
    }
    if (ou < 0) return 'nulle part';
    const [la, lo] = [latitudeDe(Math.floor(ou / LP)) / DEG, ((ou % LP) + 0.5) * (360 / LP) - 180];
    return `vers ${fr(Math.abs(la))}° ${la < 0 ? 'sud' : 'nord'}, ${fr(Math.abs(lo))}° ${lo < 0 ? 'ouest' : 'est'}`;
  }

  /** Débit de la plus grosse rivière à moins de 100 km (m³/s) ; NaN tant qu'on ne sait pas. */
  debitPres(l: Lieu, rayon = 100000): number {
    if (!this.eaux || !this.flots) return NaN;
    const i = this.eaux.pres(l.latitude, l.longitude, rayon, this.flots.debit);
    return i < 0 ? 0 : this.flots.debit[i];
  }

  /** La plus grosse rivière à moins de 100 km : débit moyen, et ce qu'elle fait en ce moment. */
  rivierePres(l: Lieu): { q: number; crue: number; deborde: boolean } | null {
    if (!this.eaux || !this.flots) return null;
    const i = this.eaux.pres(l.latitude, l.longitude, 100000, this.flots.debit);
    if (i < 0 || this.flots.debit[i] < 1) return null;
    const crue = this.eaux.crue(i, this.flots, this.moment(l));
    return { q: this.flots.debit[i], crue, deborde: crue > 1.6 };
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
const texteFlamme = (o2: number): string => { const k = nourritFlamme(o2); return k <= 0 ? 'jamais : l’air ne porte pas assez d’oxygène' : `${fr(rond(15 / (0.3 + 0.7 * Math.min(1.6, k))))} minutes`; };
const texteFront = (v: number): string => (v <= 0.005 ? 'ne court pas : elle est trop humide, ou l’air trop pauvre' : `court à ${fr(v, 1)} m/s`);
const texteApport = (x: number): string => (Math.abs(x) < 0.05 ? 'rien' : `${x > 0 ? '+' : '−'} ${fr(Math.abs(x), 1)}\u00a0°C`);
function texteCourant(e: number, n: number): string {
  const v = Math.hypot(e, n) * 100;
  return v < 0.5 ? 'presque nul' : `${fr(v)} cm/s ${VERS[(Math.round((Math.atan2(e, n) / (2 * Math.PI)) * 8) + 8) % 8]}`;
}
const VERS = ['vers le nord', 'vers le nord-est', 'vers l’est', 'vers le sud-est', 'vers le sud', 'vers le sud-ouest', 'vers l’ouest', 'vers le nord-ouest'];
const texteCrue = (x: number, deborde: boolean): string => (deborde ? `en crue, débit × ${fr(x, 1)}` : x < 0.6 ? `basse, débit × ${fr(x, 1)}` : `ordinaire, débit × ${fr(x, 1)}`);
const texteCiel = (c: number, pleut: number, T: number): string => `${c < 0.12 ? 'ciel dégagé' : c < 0.45 ? 'quelques nuages' : c < 0.85 ? 'nuageux' : 'ciel couvert'}${pleut > 0 ? (T < 273.15 ? ', il neige' : ', il pleut') : ''}`;
function texteVent(e: number, n: number): string {
  const v = Math.hypot(e, n);
  if (v < 0.5) return 'presque aucun';
  // Un vent porte le nom de l'endroit d'où il vient.
  const d = ['du sud', 'du sud-ouest', 'd’ouest', 'du nord-ouest', 'du nord', 'du nord-est', 'd’est', 'du sud-est'][((Math.round(Math.atan2(e, n) / (Math.PI / 4)) % 8) + 8) % 8];
  return `${d}, ${fr(v * 3.6)} km/h`;
}

function texteUsure(x: number): string {
  if (Number.isNaN(x)) return '…';
  const v = Math.abs(x);
  if (v < 0.002) return 'ne bouge presque pas';
  return `${x > 0 ? 's’use' : 'gagne'} de ${v < 100 ? `${fr(v, v < 0.1 ? 3 : v < 10 ? 2 : 0)} mm` : `${fr(v / 1000, 1)} m`} par an`;
}
const texteBoue = (gt: number): string => (gt < 0.05 ? 'presque rien' : `${gt < 10 ? fr(gt, 1) : fr(rond(gt))} milliard${gt >= 2 ? 's' : ''} de tonnes par an`);

/** Des années, en clair. */
export const texteAns = (an: number): string => (an >= 1e6 ? `${fr(an / 1e6, an < 1e7 ? 2 : 1)} million${an >= 2e6 ? 's' : ''} d’années` : `${fr(an)} an${an >= 2 ? 's' : ''}`);
/** Le temps écoulé, en clair ; `age` : les années passées d'un bloc. */
export function texteTemps(s: number, age = 0): string {
  if (age > 0) return texteAns(Math.floor(s / JOUR / 365.25 + age));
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
