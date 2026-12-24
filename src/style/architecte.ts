import { avis, Batisse, pression, tremie, type Avis } from '../marcheur/charge';
import { APPAREILS, autour, BAIES, boite, copie, couverture, dresser, ESCALIER, etages, haut, LIMITES, long, MODELES, murDe, normaliser, percer, piece, surMur, vide, type Appareil, type Couvert, type Maison, type Mur, type P2, type Vrac } from '../marcheur/maison';
import { dresserMaison, tomber } from './mur';
import type { Picto } from './pictos';
import { croix, moins, unite, type P3, type Pliage } from './pliage';
import { image } from './vignette';
import './table.css';

/**
 * La table de l'architecte : on trace en plan, le bâtiment se dresse aussitôt en 3D (VISION §7 ter, étape 5).
 * L'assistant mesure, compte la matière, dit ce qui céderait et jusqu'à quel vent ; il prévient, il n'empêche jamais.
 */
type Outil = 'piece' | 'mur' | 'porte' | 'fenetre' | 'plancher' | 'toit' | 'escalier' | 'gomme';
const NOMS: Record<Outil, string> = { piece: 'Pièce', mur: 'Mur', porte: 'Porte', fenetre: 'Fenêtre', plancher: 'Plancher', toit: 'Toit', escalier: 'Escalier', gomme: 'Effacer' };
const AIDES: Record<Outil, string> = {
  piece: 'Tire d’un angle à l’autre : quatre murs.', mur: 'Tire d’un point à l’autre. Touche un mur : il prend la matière et l’épaisseur choisies.', porte: 'Touche un mur.', fenetre: 'Touche un mur.',
  plancher: 'Touche une pièce, ou tire un rectangle.', toit: 'Touche une pièce. Encore : en pente, en terrasse, sans toit.', escalier: 'Touche une pièce. Touche-le encore pour le tourner.', gomme: 'Touche ce que tu veux ôter.',
};
const TITRES: Record<Vrac, string> = { terre: 'de terre', pierre: 'de pierre', brique: 'de brique', bois: 'de rondins', planche: 'de planches' };
const ETAGES = ['bas', '1er', '2e'], TEINTES: Record<Appareil, string> = { terre: '#a9774c', pierre: '#9a9387', brique: '#a8553a', bois: '#8a6240' };
const PAS = 0.25, CLE = 'axiome.maison', CLAIR = '#f6f1e6', sur = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const dit = (m: number, n = 2) => m.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
export const kilos = (k: number): string => (k < 1000 ? `${Math.round(k / 10) * 10 || Math.round(k)} kg` : `${dit(k / 1000, k < 1e4 ? 1 : 0)} t`);
const CAPS: P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export class Architecte {
  private d: Maison; private avant: Maison[] = [];
  private outil: Outil = 'piece'; private vue: 'plan' | 'volume' = 'plan'; private n = 0; private m: Appareil = 'terre'; private e = APPAREILS.terre.e;
  private a = 0; private i = Math.PI / 2; private va = 0; private vi = Math.PI / 2; private cu = 0; private cv = 0; private k = 60; private vise: { u: number; v: number; k: number } | null = null;
  private trait: { id: number; de: P2; a: P2; X: number; Y: number; bouge: boolean } | null = null;
  private doigts = new Map<number, { x: number; y: number }>(); private glisse = false; private tourne: number | null = null;
  private avis: Avis | null = null; private attend = 0; private sale = true; private volet: 'modeles' | 'reglages' | null = null; private phrase = ''; private toits = true;
  private b: Batisse | null = null; private plis: { cle: string; p: Pliage } | null = null; private essai: { b: Batisse; v: number; fin: number; max: number } | null = null;
  private toile: HTMLCanvasElement; private x: CanvasRenderingContext2D; private L = 0; private H = 0; private zone = { x: 0, y: 0, l: 1, h: 1 };
  /** Ce qu'il a sous la main, en kilos ; `null` : le Marcheur a tout. */
  porte: ((v: Vrac) => number) | null = null; g = 9.81;

  constructor(private ou: HTMLElement, picto: (n: Picto) => string, private o: { poser(d: Maison): void; fermer(): void }) {
    let d: Maison | null = null; try { d = normaliser(JSON.parse(localStorage.getItem(CLE) ?? 'null')); } catch { /* rien de gardé */ }
    this.d = d?.murs.length ? d : MODELES[1](); this.reprendre();
    const b = (attr: string, p: Picto, nom: string) => `<button type="button" ${attr} aria-label="${nom}" title="${nom}">${picto(p)}</button>`;
    const regle = (cle: string, nom: string) => `<div class="regle"><span>${nom}</span>${b(`data-${cle}="-1"`, 'moins', `${nom} : moins`)}<output data-dit="${cle}"></output>${b(`data-${cle}="1"`, 'plus', `${nom} : plus`)}</div>`;
    ou.innerHTML = `<canvas></canvas>
      <div class="outils" role="group" aria-label="Que dessiner">${(Object.keys(NOMS) as Outil[]).map((q) => b(`data-outil="${q}"`, q === 'plancher' ? 'planche' : q === 'piece' ? 'salle' : q, NOMS[q])).join('')}</div>
      <div class="vues" role="group" aria-label="D’où l’on regarde">${b('data-vue="plan"', 'plan', 'En plan')}${b('data-vue="volume"', 'volume', 'En 3D')}<i></i><span class="large">${b('data-etage="-1"', 'moins', 'Descendre d’un étage')}<output data-dit="etage"></output>${b('data-etage="1"', 'plus', 'Monter d’un étage')}</span><i></i>${b('data-volet="reglages"', 'reglages', 'Matière et mesures')}${b('data-annuler', 'annuler', 'Annuler')}${b('data-cadrer', 'cadrer', 'Tout voir')}${b('data-volet="modeles"', 'modeles', 'Partir d’un exemple')}</div>
      <div class="exemples" data-pan="modeles" hidden></div>
      <div class="exemples reglages" data-pan="reglages" hidden><div class="matieres" role="group" aria-label="Matière des murs">${(Object.keys(APPAREILS) as Appareil[]).map((m) => `<button type="button" data-matiere="${m}"><i style="background:${TEINTES[m]}"></i><span>${APPAREILS[m].nom}</span></button>`).join('')}</div>${regle('epais', 'Épaisseur du mur')}${regle('haut', 'Hauteur d’étage')}${regle('semelle', 'Largeur de semelle')}${regle('fond', 'Profondeur de semelle')}<div class="oui"><button type="button" data-bascule="linteau">Linteaux</button><button type="button" data-bascule="entrait">Entraits</button><button type="button" data-bascule="toits">Voir le toit</button></div></div>
      <div class="fiche"><div class="dit"></div><div class="faire"><button type="button" data-essayer>${picto('vent')}<span>Essayer</span></button><button type="button" data-poser data-fait>${picto('pose')}<span>Bâtir ici</span></button></div></div>
      <button type="button" class="rond clore" data-clore aria-label="Fermer la table" title="Fermer la table">${picto('fermer')}</button>`;
    this.toile = ou.querySelector('canvas')!; this.x = this.toile.getContext('2d')!;
    ou.addEventListener('click', (e) => { const q = (e.target as HTMLElement).closest<HTMLElement>('button'); if (q) this.toucher(q.dataset); });
    this.ecouter(); this.ecrire();
  }
  get ouverte(): boolean { return !this.ou.hidden; }
  get dessin(): Maison { return this.d; }
  ouvrir(): void { this.ou.hidden = false; this.essai = null; this.sale = true; this.phrase = ''; this.mesurer(); this.cadrer(true); this.juger(); this.ecrire(); }

  // --- Changer le plan ---
  private reprendre(): void { const m = this.d.murs.find((q) => q.n === this.n) ?? this.d.murs[0]; if (m) { this.m = m.m; this.e = m.e; } this.n = Math.min(this.n, etages(this.d) - 1); }
  private changer(f: (d: Maison) => boolean | void, non = ''): boolean {
    const d = copie(this.d); if (f(d) === false) { this.phrase = non; this.ecrire(); return false; }
    if (d.murs.length > LIMITES.murs || !normaliser(d)) { this.phrase = `Trop grand : ${LIMITES.metres} m de murs au plus.`; this.ecrire(); return false; }
    this.avant.push(this.d); if (this.avant.length > 60) this.avant.shift(); d.nom = 'ta maison'; this.d = d; this.phrase = ''; this.garder(); return true;
  }
  private garder(): void { try { localStorage.setItem(CLE, JSON.stringify(this.d)); } catch { /* la place manque */ } this.sale = true; this.avis = null; this.b = null; this.plis = null; this.attend = 0.25; this.ecrire(); }
  private toucher(q: DOMStringMap): void {
    const pas = (k: string, v: number, p: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round((v + +q[k]! * p) / p) * p)), net = (x: number) => Math.round(x * 100) / 100;
    if ('essayer' in q) { if (this.essai) this.finEssai(); else this.essayer(); return; }
    if (this.essai) this.finEssai();
    if ('poser' in q) { if (this.d.murs.length) this.o.poser(copie(this.d)); return; }
    if ('clore' in q) return this.o.fermer();
    if (q.outil) { this.outil = q.outil as Outil; this.phrase = AIDES[this.outil]; if (this.vue === 'volume') this.regarder('plan'); }
    else if (q.vue) this.regarder(q.vue as 'plan' | 'volume');
    else if (q.etage) this.monter(+q.etage);
    else if ('annuler' in q) { const d = this.avant.pop(); if (d) { this.d = d; this.phrase = ''; this.n = Math.min(this.n, etages(d) - 1); this.garder(); } }
    else if ('cadrer' in q) this.cadrer();
    else if (q.modele) { const d = q.modele === 'vide' ? vide() : MODELES[+q.modele](); this.avant.push(this.d); this.d = d; this.n = 0; this.reprendre(); this.phrase = q.modele === 'vide' ? AIDES[this.outil] : ''; this.garder(); this.cadrer(); }
    else if (q.matiere) { const m = q.matiere as Appareil; this.m = m; this.e = APPAREILS[m].e; this.changer((d) => { for (const w of d.murs) if (w.n === this.n) { w.m = m; w.e = this.e; } }); }
    else if (q.epais) { const A = APPAREILS[this.m]; this.e = net(pas('epais', this.e, 0.05, A.min, A.max)); this.changer((d) => { for (const w of d.murs) if (w.n === this.n && w.m === this.m) w.e = this.e; }); }
    else if (q.haut) this.changer((d) => { d.H = pas('haut', d.H, 0.5, LIMITES.Hmin, LIMITES.Hmax); });
    else if (q.semelle) this.changer((d) => { d.large = net(pas('semelle', d.large, 0.1, 0.2, 1.6)); });
    else if (q.fond) this.changer((d) => { d.fond = net(pas('fond', d.fond, 0.1, 0, 1.5)); });
    else if (q.bascule === 'toits') { this.toits = !this.toits; this.plis = null; this.sale = true; }
    else if (q.bascule === 'linteau') { const v = !this.linteaux; this.changer((d) => { for (const o of d.baies) o.linteau = v; }); }
    else if (q.bascule === 'entrait') { const v = !this.entraits; this.changer((d) => { for (const o of d.couverts) o.entrait = v; }); }
    if (q.volet) this.volet = this.volet === q.volet ? null : (q.volet as 'modeles'); else if (q.modele || q.outil || q.vue || 'cadrer' in q) this.volet = null;
    this.ecrire();
  }
  private get linteaux(): boolean { return this.d.baies.every((o) => o.linteau); }
  private get entraits(): boolean { return this.d.couverts.every((o) => o.entrait); }
  private monter(s: number): void {
    const n = this.n + s; if (n < 0 || n >= LIMITES.etages) return; if (n > etages(this.d) - (this.d.murs.length ? 0 : 1)) { this.phrase = 'Trace d’abord les murs d’ici.'; return; }
    this.n = n; const m = this.d.murs.find((q) => q.n === n); if (m) { this.m = m.m; this.e = m.e; this.phrase = ''; } else this.phrase = 'Étage vide. Touche le plan : les murs du dessous continuent. Ou trace-en d’autres.'; this.plis = null; this.sale = true;
  }
  /** Les murs du dehors montent d'un étage, et le toit avec eux ; dessous, il devient un plancher. */
  private continuer(d: Maison): boolean {
    const n = this.n, b = boite({ ...d, murs: d.murs.filter((m) => m.n === n - 1), couverts: [] }), bord = (p: P2) => Math.min(Math.abs(p[0] - b.x0), Math.abs(p[0] - b.x1), Math.abs(p[1] - b.z0), Math.abs(p[1] - b.z1)) < 0.02, M = d.murs.filter((m) => m.n === n - 1), l = M.filter((m) => bord([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2])); if (!M.length) return false;
    for (const m of l.length > 2 ? l : M) d.murs.push({ ...structuredClone(m), n, m: this.m, e: this.e });
    const dessous = d.couverts.filter((c) => c.n === n - 1); for (const c of dessous) if (c.quoi !== 'plancher') { d.couverts.push({ ...c, n }); c.quoi = 'plancher'; } if (!dessous.length) d.couverts.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, n: n - 1, quoi: 'plancher', entrait: true }); return true;
  }
  /** Un appui sur le plan. */
  private poser1(p: P2, R: number): void {
    const { n, outil: o } = this;
    if (n && !this.d.murs.some((m) => m.n === n) && o !== 'gomme') { this.changer((d) => this.continuer(d)); return; }
    if (o === 'piece') { this.phrase = AIDES.piece; this.ecrire(); return; }
    if (o === 'mur') { const i = this.murPres(p, R); if (i < 0) { this.phrase = AIDES.mur; this.ecrire(); return; } this.changer((d) => { d.murs[i].m = this.m; d.murs[i].e = this.e; }); return; }
    if (o === 'porte' || o === 'fenetre') { const i = this.murPres(p, Math.max(R, 0.5)); if (i < 0) { this.phrase = AIDES.porte; this.ecrire(); return; } const m = this.d.murs[i], L = long(m), s = Math.round(surMur(m, ...p).s / PAS) * PAS; this.changer((d) => percer(d, { x: m.a[0] + ((m.b[0] - m.a[0]) * s) / L, z: m.a[1] + ((m.b[1] - m.a[1]) * s) / L, n, quoi: o, linteau: this.linteaux }), 'Pas la place : il lui faut un mètre de mur libre.'); return; }
    if (o === 'plancher' || o === 'toit') {
      const quoi: Couvert['quoi'] = o === 'plancher' ? 'plancher' : 'pente', deja = this.couvertEn(p);
      if (deja >= 0) { const c = this.d.couverts[deja]; this.changer((d) => { if (o === 'plancher') { if (c.quoi === 'plancher') d.couverts.splice(deja, 1); else d.couverts[deja].quoi = 'plancher'; } else if (c.quoi === 'terrasse') d.couverts.splice(deja, 1); else d.couverts[deja].quoi = c.quoi === 'pente' ? 'terrasse' : 'pente'; }); return; }
      const r = couverture(this.d, p[0], p[1], n); if (!r) { this.phrase = 'Il lui faut des murs tout autour, à angle droit. Sinon, tire un rectangle.'; this.ecrire(); return; }
      this.changer((d) => { d.couverts.push({ ...r, n, quoi, entrait: this.entraits }); }); return;
    }
    if (o === 'escalier') {
      const i = this.escalierEn(p), L = this.d.H / ESCALIER.pente, centre = (x: number, z: number, cap: number) => { const [u, v] = CAPS[cap]; return { x: Math.round((x - (u * L) / 2) / 0.05) * 0.05, z: Math.round((z - (v * L) / 2) / 0.05) * 0.05, n, cap }; };
      if (i >= 0) { const s = this.d.escaliers[i], [u, v] = CAPS[s.cap]; this.changer((d) => { d.escaliers[i] = centre(s.x + (u * L) / 2, s.z + (v * L) / 2, (s.cap + 1) % 4); }); return; }
      const r = autour(this.d, p[0], p[1], n); this.changer((d) => { let [x, z] = p; const cap = r && r.z1 - r.z0 > r.x1 - r.x0 ? 1 : 0; if (r) { const [l, w] = cap ? [ESCALIER.large / 2, L / 2] : [L / 2, ESCALIER.large / 2], q = 0.3, serre = (v: number, a: number, b: number, k: number) => (b - a > 2 * (k + q) ? Math.min(b - k - q, Math.max(a + k + q, v)) : (a + b) / 2); x = serre(x, r.x0, r.x1, l); z = serre(z, r.z0, r.z1, w); } d.escaliers.push(centre(x, z, cap)); }); return;
    }
    this.gommer(p, R);
  }
  private gommer(p: P2, R: number): void {
    const { d, n } = this; let [quoi, i, w]: ['baies' | 'murs', number, number] = ['baies', -1, Math.max(0.5, R)];
    d.baies.forEach((o, k) => { const q = Math.hypot(o.x - p[0], o.z - p[1]); if (o.n === n && q < w) { w = q; i = k; } });
    if (i < 0) { const s = this.escalierEn(p); if (s >= 0) { this.changer((e) => { e.escaliers.splice(s, 1); }); return; } quoi = 'murs'; i = this.murPres(p, R); }
    if (i >= 0) { this.changer((e) => { e[quoi].splice(i, 1); e.baies = e.baies.filter((o) => murDe(e, o) >= 0); }); return; }
    const c = this.couvertEn(p); if (c >= 0) this.changer((e) => { e.couverts.splice(c, 1); });
  }
  private murPres(p: P2, R: number): number { let [r, w] = [-1, R]; this.d.murs.forEach((m, i) => { if (m.n !== this.n) return; const q = Math.max(0, surMur(m, ...p).d - m.e / 2); if (q < w) { w = q; r = i; } }); return r; }
  private couvertEn(p: P2): number { return this.d.couverts.findIndex((c) => c.n === this.n && p[0] > c.x0 && p[0] < c.x1 && p[1] > c.z0 && p[1] < c.z1); }
  private escalierEn(p: P2): number { return this.d.escaliers.findIndex((s) => { if (s.n !== this.n) return false; const r = this.trou(s); return p[0] > r.x0 && p[0] < r.x1 && p[1] > r.z0 && p[1] < r.z1; }); }
  private trou(s: Maison['escaliers'][number]): { x0: number; x1: number; z0: number; z1: number } { const [u, v] = CAPS[s.cap], L = this.d.H / ESCALIER.pente, w = ESCALIER.large / 2, X = [s.x - Math.abs(v) * w, s.x + u * L + Math.abs(v) * w, s.x + Math.abs(v) * w, s.x + u * L - Math.abs(v) * w], Z = [s.z - Math.abs(u) * w, s.z + v * L + Math.abs(u) * w, s.z + Math.abs(u) * w, s.z + v * L - Math.abs(u) * w]; return { x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; }
  /** Le bout d'un trait se lâche. */
  private tirer(de: P2, a: P2): void {
    const { n, m, e, outil: o } = this;
    if (o === 'piece') this.changer((d) => piece(d, de, a, n, m, e), 'Trop petite : un mètre au moins.');
    else if (o === 'mur') this.changer((d) => dresser(d, { a: de, b: a, n, m, e }), 'Trop court.');
    else if (o === 'plancher' || o === 'toit') { const r = { x0: Math.min(de[0], a[0]), x1: Math.max(de[0], a[0]), z0: Math.min(de[1], a[1]), z1: Math.max(de[1], a[1]) }; if (r.x1 - r.x0 < 0.95 || r.z1 - r.z0 < 0.95) { this.phrase = 'Trop petit : un mètre au moins.'; this.ecrire(); } else this.changer((d) => { d.couverts.push({ ...r, n, quoi: o === 'plancher' ? 'plancher' : 'pente', entrait: this.entraits }); }); }
    else this.poser1(a, 0.4);
  }

  // --- La feuille et l'espace ---
  private regarder(v: 'plan' | 'volume'): void { this.vue = v; [this.va, this.vi] = v === 'plan' ? [0, Math.PI / 2] : [0.62, 0.5]; this.cadrer(); }
  private axes(a = this.a, e = this.i): [P3, P3, P3] { const [c, s, C, S] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)]; return [[c, 0, -s], [-s * S, C, -c * S], [s * C, S, c * C]]; }
  private point(p: P3, [r, h, f]: [P3, P3, P3]): P3 { const D = (q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; return [this.mx + (D(r) - this.cu) * this.k, this.my - (D(h) - this.cv) * this.k, D(f)]; }
  private get mx(): number { return this.zone.x + this.zone.l / 2; }
  private get my(): number { return this.zone.y + this.zone.h / 2; }
  private mesurer(): void {
    const { width: L, height: H } = this.ou.getBoundingClientRect(); if (!L) return;
    const [f, v, o] = ['.fiche', '.vues', '.outils'].map((q) => this.ou.querySelector(q)!.getBoundingClientRect()), dpr = Math.min(2, devicePixelRatio || 1), haut_ = L < H && f.top > H * 0.4;
    this.zone = haut_ ? { x: o.right, y: 56, l: L - o.right - 8, h: v.top - 62 } : { x: o.right, y: 8, l: f.left - o.right, h: v.top - 12 };
    if (L !== this.L || H !== this.H) { [this.L, this.H] = [L, H]; this.toile.width = Math.round(L * dpr); this.toile.height = Math.round(H * dpr); this.sale = true; this.cadrer(true); }
  }
  private cadrer(vite = false): void {
    const [r, h] = this.axes(this.va, this.vi), m = boite(this.d), y = this.vue === 'plan' ? 0 : haut(this.d), P: P3[] = [], q = this.vue === 'plan' ? 0.6 : 0.2; for (const x of [m.x0 - q, m.x1 + q]) for (const z of [m.z0 - q, m.z1 + q]) for (const Y of [0, y]) P.push([x, Y, z]);
    const D = (p: P3, w: P3) => p[0] * w[0] + p[1] * w[1] + p[2] * w[2], U = P.map((p) => D(p, r)), V = P.map((p) => D(p, h)), [u0, u1, v0, v1] = [Math.min(...U), Math.max(...U), Math.min(...V), Math.max(...V)];
    this.vise = { u: (u0 + u1) / 2, v: (v0 + v1) / 2, k: Math.max(8, Math.min((this.zone.l - 24) / Math.max(4, (u1 - u0) * 1.12), (this.zone.h - 16) / Math.max(3, (v1 - v0) * 1.1))) };
    if (vite) { this.cu = this.vise.u; this.cv = this.vise.v; this.k = this.vise.k; this.a = this.va; this.i = this.vi; this.vise = null; }
    this.sale = true;
  }
  private lieu(X: number, Y: number): P2 { return [this.cu + (X - this.mx) / this.k, (Y - this.my) / this.k - this.cv]; }
  /** L'aimant : un angle, puis l'alignement d'un mur, puis la grille. Un trait presque droit devient droit. */
  private aimanter(X: number, Y: number, doigt: boolean, de: P2 | null): P2 {
    const [x, z] = this.lieu(X, Y), R = (doigt ? 22 : 12) / this.k, C = LIMITES.cote, M = this.d.murs.filter((m) => m.n === this.n || m.n === this.n - 1), bouts = M.flatMap((m) => [m.a, m.b]);
    let r: P2 | null = null, w = R; for (const q of bouts) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < w) { w = d; r = q; } } if (r) return [...r];
    const net = (v: number, k: 0 | 1) => { let [b, w] = [Math.round(v / PAS) * PAS, R * 0.6]; for (const q of bouts) if (Math.abs(q[k] - v) < w) { w = Math.abs(q[k] - v); b = q[k]; } return Math.min(C, Math.max(-C, b)); }; const p: P2 = [net(x, 0), net(z, 1)];
    if (de && this.outil === 'mur') { const [dx, dz] = [Math.abs(p[0] - de[0]), Math.abs(p[1] - de[1])]; if (dx < 0.14 * dz) p[0] = de[0]; else if (dz < 0.14 * dx) p[1] = de[1]; }
    return p;
  }
  private ecouter(): void {
    const T = this.toile, ou = (e: PointerEvent): P2 => { const r = T.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; T.oncontextmenu = (e) => e.preventDefault();
    T.onpointerdown = (e) => {
      const [X, Y] = ou(e); T.setPointerCapture(e.pointerId); this.doigts.set(e.pointerId, { x: X, y: Y }); this.vise = null; if (this.volet) { this.volet = null; this.ecrire(); } if (this.essai) { this.finEssai(); return; }
      if (this.doigts.size > 1 || e.button) { this.trait = null; this.tourne = null; this.glisse = true; this.sale = true; return; }
      if (this.vue === 'volume') { this.tourne = e.pointerId; return; }
      const p = this.aimanter(X, Y, e.pointerType !== 'mouse', null); this.trait = { id: e.pointerId, de: p, a: p, X, Y, bouge: false }; this.sale = true;
    };
    T.onpointermove = (e) => {
      const [X, Y] = ou(e), q = this.doigts.get(e.pointerId); if (!q) return; const [dx, dy] = [X - q.x, Y - q.y];
      if (this.glisse) {
        const autre = [...this.doigts].find(([i]) => i !== e.pointerId)?.[1], k = autre ? 2 : 1; if (autre) this.zoomer(Math.hypot(X - autre.x, Y - autre.y) / Math.max(1, Math.hypot(q.x - autre.x, q.y - autre.y)), (q.x + autre.x) / 2, (q.y + autre.y) / 2);
        this.cu -= dx / k / this.k; this.cv += dy / k / this.k; this.sale = true;
      } else if (e.pointerId === this.tourne) { this.va = this.a -= dx * 0.009; this.vi = this.i = Math.min(1.5, Math.max(0.03, this.i + dy * 0.008)); this.sale = true; }
      else if (this.trait?.id === e.pointerId) { const t = this.trait; if (Math.hypot(X - t.X, Y - t.Y) > (e.pointerType === 'mouse' ? 5 : 12)) t.bouge = true; if (t.bouge) t.a = this.aimanter(X, Y, e.pointerType !== 'mouse', t.de); this.sale = true; }
      q.x = X; q.y = Y;
    };
    const fin = (e: PointerEvent, oui: boolean) => {
      this.doigts.delete(e.pointerId); if (!this.doigts.size) this.glisse = false; if (this.tourne === e.pointerId) this.tourne = null; const t = this.trait; if (t?.id !== e.pointerId) return; this.trait = null; this.sale = true; if (!oui) return;
      if (t.bouge && (t.a[0] !== t.de[0] || t.a[1] !== t.de[1])) this.tirer(t.de, t.a); else this.poser1(this.lieu(t.X, t.Y), (e.pointerType === 'mouse' ? 10 : 22) / this.k);
    };
    T.onpointerup = (e) => fin(e, true); T.onpointercancel = (e) => fin(e, false); T.onwheel = (e) => { e.preventDefault(); const r = T.getBoundingClientRect(); this.vise = null; this.zoomer(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
  }
  private zoomer(f: number, X: number, Y: number): void { const k = Math.min(400, Math.max(8, this.k * f)), u = this.cu + (X - this.mx) / this.k, v = this.cv - (Y - this.my) / this.k; this.k = k; this.cu = u - (X - this.mx) / k; this.cv = v + (Y - this.my) / k; this.sale = true; }

  // --- L'assistant ---
  private batie(): Batisse { return (this.b ??= new Batisse(this.d, undefined, this.g)); }
  private juger(): void { this.avis = avis(this.batie()); this.sale = true; }
  private essayer(): void { if (!this.d.murs.length) return; this.volet = null; this.regarder('volume'); this.essai = { b: new Batisse(copie(this.d), undefined, this.g), v: 0, fin: 0, max: 0 }; this.ecrire(); }
  private finEssai(): void { this.essai = null; this.plis = null; this.sale = true; this.ecrire(); }
  /** Le vent monte jusqu'à ce que quelque chose cède. */
  private suivre(dt: number): void {
    const e = this.essai!; if (!e.b.tombe) e.v = Math.min(85, e.v + dt * (e.v < 40 ? 11 : 16)); else if (e.b.calme) e.fin += dt; if (!e.b.tombe) e.max = e.v; if (e.v >= 85 && !e.b.tombe) e.fin += dt;
    e.b.avancer(dt, pression(e.b.tombe ? 0 : e.v), [Math.SQRT1_2, -Math.SQRT1_2], []); e.b.evenements.length = 0; this.sale = true; this.ecrire(); if (e.fin > 3.5) this.finEssai();
  }
  private ecrire(): void {
    const { ou, d } = this, v = this.avis, tous = (s: string, f: (b: HTMLElement) => boolean) => ou.querySelectorAll<HTMLElement>(s).forEach((b) => b.setAttribute('aria-pressed', String(f(b)))), ecris = (k: string, t: string) => { ou.querySelector(`[data-dit=${k}]`)!.textContent = t; };
    tous('[data-outil]', (b) => b.dataset.outil === this.outil && this.vue === 'plan'); tous('[data-vue]', (b) => b.dataset.vue === this.vue); tous('[data-matiere]', (b) => b.dataset.matiere === this.m); tous('[data-volet]', (b) => b.dataset.volet === this.volet);
    tous('[data-bascule]', (b) => ({ linteau: this.linteaux, entrait: this.entraits, toits: this.toits })[b.dataset.bascule as 'toits']);
    ecris('etage', ETAGES[this.n]); ecris('epais', `${Math.round(this.e * 100)} cm`); ecris('haut', `${dit(d.H, 1)} m`); ecris('semelle', `${Math.round(d.large * 100)} cm`); ecris('fond', `${Math.round(d.fond * 100)} cm`);
    (ou.querySelector('[data-annuler]') as HTMLButtonElement).disabled = !this.avant.length; ou.querySelectorAll<HTMLElement>('[data-pan]').forEach((p) => { p.hidden = p.dataset.pan !== this.volet; });
    const ex = ou.querySelector<HTMLElement>('[data-pan=modeles]')!; if (this.volet === 'modeles' && !ex.innerHTML) ex.innerHTML = MODELES.map((f, i) => { const q = f(); return `<button type="button" data-modele="${i}" aria-label="${sur(q.nom)}"><img alt="" src="${image(`maison/${i}`, () => dresserMaison(new Batisse(q), 9, true, true))}"><span>${sur(q.nom)}</span></button>`; }).join('') + '<button type="button" data-modele="vide" aria-label="Une feuille blanche"><i></i><span>feuille blanche</span></button>';
    const e = this.essai, dire = ou.querySelector('.dit')!; ou.querySelector('[data-essayer] span')!.textContent = e ? 'Arrêter' : 'Essayer'; (ou.querySelector('[data-poser]') as HTMLButtonElement).disabled = (ou.querySelector('[data-essayer]') as HTMLButtonElement).disabled = !d.murs.length;
    if (e) { const V = Math.round((e.max * 3.6) / 5) * 5; dire.innerHTML = `<h2>Le vent monte</h2><output>${V} km/h</output><p>${e.b.tombe ? (V < 5 ? 'Elle ne tient pas seule.' : 'Elle cède.') : V >= 300 ? 'Elle tient, même dans un cyclone.' : V > 118 ? 'La force d’un ouragan.' : V > 60 ? 'Un vent de tempête.' : 'Elle tient.'}</p>`; return; }
    if (!d.murs.length) { dire.innerHTML = `<h2>Ta maison</h2><p>${this.phrase || AIDES[this.outil]}</p>`; return; }
    const m = boite(d), b = this.batie(), k = Object.entries(b.besoins()) as [Vrac, number][], quoi = v ? v.quoi : 'Je mesure…';
    dire.innerHTML = `<h2>${sur(d.nom[0].toUpperCase() + d.nom.slice(1))}</h2><p>${dit(m.x1 - m.x0, 1)} × ${dit(m.z1 - m.z0, 1)} m, haute de ${dit(haut(d), 1)} m.${b.interieur.aire ? ` ${Math.round(b.interieur.aire)} m² au sol.` : ''}</p>${this.phrase ? `<p>${this.phrase}</p>` : ''}<output${v && !v.tient ? ' data-manque' : ''}>${quoi}</output><ul>${k.map(([q, n]) => { const a = this.porte?.(q); return `<li${a !== undefined && a < n - 1 ? ' data-manque' : ''}><b>${kilos(n)}</b> ${TITRES[q]}${a !== undefined ? ` <small>(${a < 1 ? 'rien' : kilos(Math.min(a, n))} ici)</small>` : ''}</li>`; }).join('')}</ul>`;
  }

  // --- Dessiner ---
  avancer(dt: number): void {
    if (!this.ouverte) return; this.mesurer(); if (this.attend > 0 && !this.trait && (this.attend -= dt) <= 0) { this.juger(); this.ecrire(); } if (this.essai) this.suivre(Math.min(dt, 0.05));
    const k = 1 - Math.exp(-dt * 10); if (Math.abs(this.va - this.a) + Math.abs(this.vi - this.i) > 1e-4) { this.a += (this.va - this.a) * k; this.i += (this.vi - this.i) * k; if (Math.abs(this.va - this.a) + Math.abs(this.vi - this.i) < 4e-3) { this.a = this.va; this.i = this.vi; } this.sale = true; }
    if (this.vise) { const v = this.vise; this.cu += (v.u - this.cu) * k; this.cv += (v.v - this.cv) * k; this.k += (v.k - this.k) * k; if (Math.abs(v.k - this.k) < 0.1 && Math.abs(v.u - this.cu) + Math.abs(v.v - this.cv) < 4e-3) { this.cu = v.u; this.cv = v.v; this.k = v.k; this.vise = null; } this.sale = true; }
    if (this.sale) { this.sale = false; this.peindre(); }
  }
  private peindre(): void {
    const { x, toile } = this, dpr = toile.width / Math.max(1, this.L), A = this.axes(); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, this.L, this.H); x.lineCap = x.lineJoin = 'round'; this.quadriller(A);
    if (this.vue === 'plan' && this.i > 1.45) { this.plan(A); return; }
    const e = this.essai, b = e?.b ?? this.batie(), cle = `${this.n}/${this.toits}/${b.version}/${e ? 1 : 0}`; if (!this.plis || this.plis.cle !== cle) { const top = this.n >= etages(this.d) - 1; this.plis = { cle, p: dresserMaison(b, e || top ? 9 : this.n, e ? true : this.toits && top, true) }; }
    this.facettes(this.plis.p, e && b.corps.length ? tomber(b, (c) => (c.pose ? 1 : 0)) : null, A);
  }
  private quadriller(A: [P3, P3, P3]): void {
    const { x } = this, plan = this.vue === 'plan', m = boite(this.d), C = LIMITES.cote, R = plan ? [-C, C, -C, C] : [Math.floor(m.x0 - 2), Math.ceil(m.x1 + 2), Math.floor(m.z0 - 2), Math.ceil(m.z1 + 2)], pas = plan && this.k > 34 ? 0.5 : 1; x.strokeStyle = CLAIR; x.lineWidth = 1;
    const t = (a: P3, b: P3, f: number) => { const [p, q] = [this.point(a, A), this.point(b, A)]; x.globalAlpha = Math.abs(f - Math.round(f)) < 1e-6 ? 0.13 : 0.05; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); };
    for (let v = R[0]; v <= R[1] + 1e-6; v += pas) t([v, 0, R[2]], [v, 0, R[3]], v); for (let v = R[2]; v <= R[3] + 1e-6; v += pas) t([R[0], 0, v], [R[1], 0, v], v); x.globalAlpha = 1;
  }
  private plan(A: [P3, P3, P3]): void {
    const { x, d, n, k } = this, P = (a: number, b: number): P2 => { const q = this.point([a, 0, b], A); return [q[0], q[1]]; }, ligne = (a: P2, b: P2) => { x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); };
    const coins = (m: Mur, s0: number, s1: number, e = m.e): P2[] => { const L = long(m), u: P2 = [(m.b[0] - m.a[0]) / L, (m.b[1] - m.a[1]) / L], q = (s: number, t: number) => P(m.a[0] + u[0] * s - u[1] * t, m.a[1] + u[1] * s + u[0] * t); return [q(s0, -e / 2), q(s1, -e / 2), q(s1, e / 2), q(s0, e / 2)]; }, tracer = (C: P2[]) => { x.beginPath(); C.forEach((c, i) => (i ? x.lineTo(...c) : x.moveTo(...c))); x.closePath(); };
    // L'étage du dessous, à peine : pour s'aligner.
    x.globalAlpha = 0.2; x.fillStyle = CLAIR; for (const m of d.murs) if (m.n === n - 1) { tracer(coins(m, 0, long(m))); x.fill(); } x.globalAlpha = 1;
    const rect = (c: { x0: number; x1: number; z0: number; z1: number }) => { const [a, b] = [P(c.x0, c.z0), P(c.x1, c.z1)]; return [a[0], a[1], b[0] - a[0], b[1] - a[1]] as const; };
    for (const c of d.couverts) if (c.n === n) {
      const r = rect(c), enX = c.x1 - c.x0 <= c.z1 - c.z0; x.fillStyle = c.quoi === 'terrasse' ? '#9b7a5538' : '#c59a6826'; x.fillRect(...r); x.strokeStyle = '#d0a775'; x.lineWidth = 1; x.globalAlpha = 0.45; const w = enX ? c.z1 - c.z0 : c.x1 - c.x0, N = Math.max(1, Math.round(w / 0.5)); for (let i = 1; i < N; i++) { const q = (w * i) / N; ligne(enX ? P(c.x0, c.z0 + q) : P(c.x0 + q, c.z0), enX ? P(c.x1, c.z0 + q) : P(c.x0 + q, c.z1)); }
      x.globalAlpha = 0.9; if (c.quoi === 'pente') { x.lineWidth = 1.6; ligne(enX ? P((c.x0 + c.x1) / 2, c.z0) : P(c.x0, (c.z0 + c.z1) / 2), enX ? P((c.x0 + c.x1) / 2, c.z1) : P(c.x1, (c.z0 + c.z1) / 2)); } x.globalAlpha = 1;
    }
    x.strokeStyle = CLAIR; x.lineWidth = 1.2; for (const s of d.escaliers) { if (s.n !== n && s.n !== n - 1) continue; const ici = s.n === n; x.globalAlpha = ici ? 0.95 : 0.4; if (!ici) { x.setLineDash([4, 4]); x.strokeRect(...rect(tremie(s, d.H))); x.setLineDash([]); continue; } const L = d.H / ESCALIER.pente, [u, v] = CAPS[s.cap], w = ESCALIER.large / 2, q = (a: number, t: number) => P(s.x + u * a - v * t, s.z + v * a + u * t); x.strokeRect(...rect(this.trou(s))); x.globalAlpha = 0.5; for (let i = 1; i < 12; i++) ligne(q((L * i) / 12, -w), q((L * i) / 12, w)); x.globalAlpha = 0.95; ligne(q(0.15, 0), q(L - 0.15, 0)); ligne(q(L - 0.15, 0), q(L - 0.4, 0.18)); ligne(q(L - 0.15, 0), q(L - 0.4, -0.18)); } x.globalAlpha = 1;
    // Les murs : pleins, d'un seul tenant aux angles.
    const M = d.murs.map((m, i) => ({ m, i })).filter(({ m }) => m.n === n), bout = (m: Mur, p: P2) => (M.some(({ m: o }) => o !== m && surMur(o, ...p).d < 0.03) ? m.e / 2 - 0.005 : 0);
    for (const { m } of M) { x.fillStyle = TEINTES[m.m]; tracer(coins(m, -bout(m, m.a), long(m) + bout(m, m.b))); x.fill(); }
    for (const o of d.baies) if (o.n === n) {
      const i = murDe(d, o), m = d.murs[i]; if (!m) continue; const s = surMur(m, o.x, o.z).s, w = BAIES[o.quoi].large / 2; x.fillStyle = '#14171f'; tracer(coins(m, s - w, s + w, m.e + 2 / k)); x.fill(); x.strokeStyle = CLAIR; x.lineWidth = 1.2; const c = coins(m, s - w, s + w); ligne(c[0], c[3]); ligne(c[1], c[2]);
      if (o.quoi === 'fenetre') { const f = coins(m, s - w, s + w, m.e * 0.3); ligne(f[0], f[1]); ligne(f[3], f[2]); } else { const a = coins(m, s - w, s + w, 0), t = Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]), r = 2 * w * k; x.globalAlpha = 0.6; x.beginPath(); x.moveTo(a[0][0], a[0][1]); x.lineTo(a[0][0] + r * Math.cos(t - Math.PI / 2), a[0][1] + r * Math.sin(t - Math.PI / 2)); x.arc(a[0][0], a[0][1], r, t - Math.PI / 2, t); x.stroke(); x.globalAlpha = 1; }
    }
    // Le mur qui céderait le premier : une fente en travers.
    const mal = this.avis?.mal, b = this.b; if (mal && b && !this.avis!.tient) { const o = mal.mode === 'poutre' || mal.mode === 'appui' ? null : mal.mode === 'linteau' ? b.linteaux[mal.id] : mal.mode === 'sol' ? b.pieds[mal.id] : b.pans[mal.id], q = b.poutres[mal.id], c = o ? P(o.x, o.z) : q ? P((q.a[0] + q.b[0]) / 2, (q.a[2] + q.b[2]) / 2) : null; if (c && (!o || !('n' in o) || o.n === n)) for (const [col, l] of [['#0f1118', 4], [CLAIR, 1.4]] as const) { x.strokeStyle = col; x.lineWidth = l; x.beginPath(); x.moveTo(c[0] + 3, c[1] - 12); x.lineTo(c[0] - 3, c[1] - 4); x.lineTo(c[0] + 3, c[1] + 4); x.lineTo(c[0] - 3, c[1] + 12); x.stroke(); } }
    this.coter(M.map((q) => q.m), P);
    const t = this.trait; if (!t) return; const [p, q] = [P(...t.de), P(...t.a)], rectangle = this.outil === 'piece' || this.outil === 'plancher' || this.outil === 'toit'; if (!t.bouge && !rectangle && this.outil !== 'mur') return;
    x.strokeStyle = CLAIR; x.lineWidth = 1.4; x.setLineDash([5, 4]); if (rectangle) x.strokeRect(p[0], p[1], q[0] - p[0], q[1] - p[1]); else ligne(p, q); x.setLineDash([]); for (const c of [p, q]) { x.beginPath(); x.arc(c[0], c[1], 5, 0, 7); x.stroke(); }
    if (t.bouge) this.mot(rectangle ? `${dit(Math.abs(t.a[0] - t.de[0]))} × ${dit(Math.abs(t.a[1] - t.de[1]))} m` : `${dit(Math.hypot(t.a[0] - t.de[0], t.a[1] - t.de[1]))} m`, q[0], q[1] - 30 < 16 ? q[1] + 40 : q[1] - 30, 14);
  }
  private mot(t: string, X: number, Y: number, corps = 12.5): void { const { x } = this; x.font = `600 ${corps}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#0f1118'; x.lineWidth = 4; x.strokeText(t, X, Y); x.fillStyle = CLAIR; x.fillText(t, X, Y); }
  /** Les cotes, d'axe en axe : une chaîne en bas, une chaîne à gauche. */
  private coter(M: Mur[], P: (a: number, b: number) => P2): void {
    if (!M.length) return; const { x } = this, b = boite({ ...this.d, murs: M, couverts: [] }), unis = (V: number[]) => [...new Set(V.map((v) => Math.round(v * 100) / 100))].sort((a, c) => a - c); x.lineWidth = 1;
    const X = unis(M.flatMap((m) => (Math.abs(m.a[0] - m.b[0]) < 0.01 ? [m.a[0]] : [m.a[0], m.b[0]]))), Z = unis(M.flatMap((m) => (Math.abs(m.a[1] - m.b[1]) < 0.01 ? [m.a[1]] : [m.a[1], m.b[1]])));
    const y = P(0, b.z1)[1] + 24, w = P(b.x0, 0)[0] - 26, trait = (a: P2, c: P2) => { x.globalAlpha = 0.55; x.lineWidth = 1; x.strokeStyle = CLAIR; x.beginPath(); x.moveTo(...a); x.lineTo(...c); x.stroke(); x.globalAlpha = 1; };
    X.forEach((v, i) => { const a = P(v, 0)[0]; trait([a - 3, y + 3], [a + 3, y - 3]); if (!i) return; const p = P(X[i - 1], 0)[0]; trait([p, y], [a, y]); if (a - p > 30) this.mot(dit(v - X[i - 1]), (a + p) / 2, y); });
    Z.forEach((v, i) => { const a = P(0, v)[1]; trait([w - 3, a + 3], [w + 3, a - 3]); if (!i) return; const p = P(0, Z[i - 1])[1]; trait([w, p], [w, a]); if (a - p > 18) this.mot(dit(v - Z[i - 1]), w, (a + p) / 2); });
  }
  private facettes(p: Pliage, q: Pliage | null, A: [P3, P3, P3]): void {
    const { x } = this, l = unite([-0.45, 0.75, 0.5]), L = [0, 1, 2].map((i) => A[0][i] * l[0] + A[1][i] * l[1] + A[2][i] * l[2]) as P3, T: { z: number; c: string; v: P3[] }[] = []; x.lineWidth = 0.8;
    for (const o of q ? [p, q] : [p]) { const V = o.points.map((s) => this.point(s, A)); for (const f of o.facettes) { const n = unite(croix(moins(o.points[f.b], o.points[f.a]), moins(o.points[f.c], o.points[f.a]))), k = n[0] * A[2][0] + n[1] * A[2][1] + n[2] * A[2][2] < 0 ? -1 : 1, jour = 0.5 + 0.7 * Math.max(0, k * (n[0] * L[0] + n[1] * L[1] + n[2] * L[2])), v = [V[f.a], V[f.b], V[f.c]]; T.push({ z: v[0][2] + v[1][2] + v[2][2], v, c: `rgb(${[16, 8, 0].map((d) => Math.min(255, Math.round(((f.couleur >> d) & 255) * jour))).join()})` }); } }
    T.sort((a, b) => a.z - b.z); for (const { c, v: [a, b, d] } of T) { x.fillStyle = x.strokeStyle = c; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(d[0], d[1]); x.closePath(); x.fill(); x.stroke(); }
  }
}
